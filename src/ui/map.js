// Pioneer's Sea Chart V1 — Black Sea Fog-of-War & Lighthouse Illumination UI
// Canvas 2D nautical chart with cached offscreen `destination-out` fog mask,
// zoom-level LOD, mouse/touch pan & pinch-zoom, collapsible detail card,
// and strict zero-leakage visibility via `isChartRevealed()`.

import { S } from "../state/gameState.js";
import { FISH_BY_ID } from "../data/fishData.js";
import { isBuildSite, islandRecipe, checkIslandRecipe, coordinateLabel } from "../data/islandRecipes.js";
import { SHALLOWS_LIMIT, CORAL_SEA_LIMIT, STORM_SEA_LIMIT, getAllSafeZones } from "../data/vesselData.js";
import { ensureChartState, isChartRevealed, getLighthouseSignature } from "../systems/chartFog.js";
import { getSavedSeaRoutes } from "../systems/seaRoutes.js";
import { clamp } from "../utils/utils.js";
import { HALF_WORLD, WORLD_SIZE, wrapCoord, worldDelta, worldDistance } from "../world/worldTopology.js";
import { TERRAIN_BIOMES, sampleTerrainInfo } from "../world/worldTerrainField.js";

const $ = (id) => document.getElementById(id);

export class MapUI {
  constructor(onClose, getSnapshot, onTrack, onTeleport = null) {
    this.getSnapshot = getSnapshot;
    this.onTrack = onTrack;
    this.onClose = onClose;
    this.onTeleport = onTeleport;
    this.tpBar = $("map-safe-teleport");
    this._lastTpSig = "";

    this.screen = $("screen-map");
    this.canvas = $("sea-chart");
    this.ctx = this.canvas?.getContext?.("2d") || null;
    this.detailCard = $("map-detail-card");
    this.detailTitle = $("map-detail-title");
    this.detailBody = $("map-reef-detail");
    this.blueprint = $("map-blueprint");
    this.statusChip = $("map-status-chip");
    this.objectiveEl = $("map-objective");

    // Offscreen fog mask canvas (rebuilt ONLY on pan/zoom/resize/lighthouse change!)
    this._fogCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
    this._fogCtx = this._fogCanvas?.getContext?.("2d") || null;
    this._fogCacheKey = "";

    // Camera state in world meters
    this.centerX = 0;
    this.centerZ = -54;
    this.range = 340; // half-height in world meters (smaller = zoomed in)
    this.minRange = 95;
    this.maxRange = HALF_WORLD;

    this.showRoutes = true;
    this.selected = null; // { kind, id, x, z, data }
    this.hitTargets = [];
    this.snapshot = null;
    this.target = null;
    this._dragging = false;
    this._dragMoved = false;
    this._lastPtr = { x: 0, y: 0 };
    this._pinchDist = 0;

    this._bindEvents();
  }

  _bindEvents() {
    $("map-close")?.addEventListener("click", () => this.onClose());
    $("map-detail-close")?.addEventListener("click", () => this._select(null));
    $("map-locate")?.addEventListener("click", () => this.focusPlayer());
    $("map-sunlight")?.addEventListener("click", () => this.focusSunlight());
    $("map-global")?.addEventListener("click", () => this.focusGlobal());
    $("map-toggle-routes")?.addEventListener("click", () => {
      this.showRoutes = !this.showRoutes;
      const btn = $("map-toggle-routes");
      if (btn) btn.textContent = this.showRoutes ? "🛤️ 显示航线：开" : "🛤️ 显示航线：关";
      this.draw();
    });
    $("map-zoom-in")?.addEventListener("click", () => this.zoomBy(0.72));
    $("map-zoom-out")?.addEventListener("click", () => this.zoomBy(1.38));
    $("map-track")?.addEventListener("click", () => this._trackSelected());
    $("map-auto")?.addEventListener("click", () => {
      this.onTrack(null);
      this.target = this.snapshot?.objective || null;
      this.draw();
    });

    if (!this.canvas) return;
    // Mouse pan + click select
    this.canvas.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      this._dragging = true;
      this._dragMoved = false;
      this._lastPtr = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener("mousemove", (e) => {
      if (!this._dragging || this.screen.classList.contains("hidden")) return;
      const dx = e.clientX - this._lastPtr.x;
      const dy = e.clientY - this._lastPtr.y;
      if (Math.hypot(dx, dy) > 3) this._dragMoved = true;
      this._lastPtr = { x: e.clientX, y: e.clientY };
      this._panPixels(dx, dy);
    });
    window.addEventListener("mouseup", (e) => {
      if (!this._dragging) return;
      this._dragging = false;
      if (!this._dragMoved && e.target === this.canvas) this._handleClick(e.clientX, e.clientY);
    });

    // Mouse wheel zoom anchored around cursor
    this.canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.18 : 0.85;
      this.zoomBy(factor, e.clientX, e.clientY);
    }, { passive: false });

    // Mobile touch pan & two-finger pinch zoom
    this.canvas.addEventListener("touchstart", (e) => {
      if (e.touches.length === 1) {
        this._dragging = true;
        this._dragMoved = false;
        this._lastPtr = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      } else if (e.touches.length === 2) {
        this._dragging = false;
        this._pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    }, { passive: true });
    this.canvas.addEventListener("touchmove", (e) => {
      if (e.touches.length === 1 && this._dragging) {
        e.preventDefault();
        const dx = e.touches[0].clientX - this._lastPtr.x;
        const dy = e.touches[0].clientY - this._lastPtr.y;
        if (Math.hypot(dx, dy) > 4) this._dragMoved = true;
        this._lastPtr = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        this._panPixels(dx, dy);
      } else if (e.touches.length === 2 && this._pinchDist > 10) {
        e.preventDefault();
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const mx = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
        const my = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
        this.zoomBy(this._pinchDist / Math.max(10, d), mx, my);
        this._pinchDist = d;
      }
    }, { passive: false });
    this.canvas.addEventListener("touchend", (e) => {
      if (e.touches.length === 0) {
        if (this._dragging && !this._dragMoved && e.changedTouches[0]) {
          this._handleClick(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
        }
        this._dragging = false;
        this._pinchDist = 0;
      }
    });

    window.addEventListener("resize", () => {
      if (!this.screen.classList.contains("hidden")) this.draw();
    });
  }

  open() {
    ensureChartState(S);
    this.snapshot = this.getSnapshot();
    this.target = this.snapshot.waypoint ?? this.snapshot.objective;
    if (this.objectiveEl) {
      this.objectiveEl.textContent = this.snapshot.questText || "点亮更多灯塔以驱散黑海迷雾";
    }
    this.screen.classList.remove("hidden");
    this._select(null);
    this._setStatus("拖动平移 · 滚轮/双指缩放 · 点击已知岛屿或礁石查看详情");
    this.focusPlayer();
  }

  close() {
    this.screen.classList.add("hidden");
  }

  focusPlayer() {
    const pos = this.snapshot?.position || { x: 0, z: -54 };
    this.centerX = wrapCoord(pos.x);
    this.centerZ = wrapCoord(pos.z);
    this.range = 340;
    this.draw();
  }

  focusSunlight() {
    this.centerX = 0;
    this.centerZ = -54;
    this.range = 310;
    this.draw();
  }

  focusGlobal() {
    this.centerX = 0;
    this.centerZ = 0;
    this.range = HALF_WORLD;
    this.draw();
  }

  zoomBy(factor, clientX = null, clientY = null) {
    const nextRange = clamp(this.range * factor, this.minRange, this.maxRange);
    if (clientX != null && clientY != null && this.canvas) {
      const rect = this.canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const before = this._screenToWorld(px, py, rect.width, rect.height);
      this.range = nextRange;
      const after = this._screenToWorld(px, py, rect.width, rect.height);
      this.centerX = wrapCoord(this.centerX + worldDelta(after.x, before.x));
      this.centerZ = wrapCoord(this.centerZ + worldDelta(after.z, before.z));
    } else {
      this.range = nextRange;
    }
    this.draw();
  }

  _panPixels(dx, dy) {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const scale = (this.range * 2) / Math.max(1, rect.height);
    this.centerX = wrapCoord(this.centerX - dx * scale);
    this.centerZ = wrapCoord(this.centerZ - dy * scale);
    this.draw();
  }

  _worldToScreen(wx, wz, w, h) {
    const scale = Math.max(1, h) / (this.range * 2);
    return {
      x: w * 0.5 + worldDelta(this.centerX, wx) * scale,
      y: h * 0.5 + worldDelta(this.centerZ, wz) * scale,
      scale,
    };
  }

  _screenToWorld(sx, sy, w, h) {
    const scale = (this.range * 2) / Math.max(1, h);
    return {
      x: wrapCoord(this.centerX + (sx - w * 0.5) * scale),
      z: wrapCoord(this.centerZ + (sy - h * 0.5) * scale),
    };
  }

  _setStatus(text) {
    if (this.statusChip) this.statusChip.textContent = text;
  }

  _handleClick(clientX, clientY) {
    if (!this.canvas || !this.snapshot) return;
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const lighthouses = ensureChartState(S);

    let best = null;
    let bestD = 26; // generous tap/click radius in CSS px
    for (const ht of this.hitTargets) {
      const d = Math.hypot(sx - ht.sx, sy - ht.sy);
      if (d < bestD) {
        bestD = d;
        best = ht;
      }
    }
    if (best) {
      this._select(best);
      this.draw();
      return;
    }

    const wPt = this._screenToWorld(sx, sy, rect.width, rect.height);
    this._select(null);
    if (!isChartRevealed(wPt.x, wPt.z, lighthouses)) {
      this._setStatus("🌑 未知黑海 · 在附近建岛并点亮灯塔即可照亮这片海域");
    } else {
      this._setStatus(`🧭 已照亮海域 · 坐标 (${Math.round(wPt.x)}, ${Math.round(wPt.z)})`);
    }
    this.draw();
  }

  _select(hit) {
    this.selected = hit;
    if (!this.detailCard) return;
    if (!hit) {
      this.detailCard.classList.add("hidden");
      return;
    }
    this.detailCard.classList.remove("hidden");
    const pos = this.snapshot?.position || { x: 0, z: 0 };
    const dist = Math.round(worldDistance(hit, pos));
    if (this.detailTitle) this.detailTitle.textContent = hit.name;
    this.detailBody.replaceChildren();
    if (this.blueprint) this.blueprint.classList.add("hidden");

    const trackBtn = $("map-track");
    if (trackBtn) trackBtn.disabled = false;

    const p1 = document.createElement("p");
    if (hit.kind === "lighthouse") {
      p1.textContent = `💡 已点亮灯塔 · 照明半径 ${Math.round(hit.data.radius)} 米 · 距你 ${dist} 米`;
      this.detailBody.append(p1);

    } else if (hit.kind === "island") {
      const isl = hit.data;
      const wordTag = isl.word ? ` · 词汇岛 [${String(isl.word).toUpperCase()}]` : " · 天然安全岛";
      p1.textContent = `${isl.zoneName || "已知海域"}${wordTag} · 距你 ${dist} 米`;
      this.detailBody.append(p1);
      if (isl.word) {
        const p2 = document.createElement("p");
        p2.textContent = `📖 词汇：${String(isl.word).toUpperCase()} · 靠岸可上岛收取单词鱼并建设灯塔`;
        this.detailBody.append(p2);
      }
      if (this.onTeleport) {
        const tpBtn = document.createElement("button");
        tpBtn.type = "button";
        tpBtn.className = "btn btn-sm btn-primary chart-tp-btn";
        tpBtn.style.marginTop = "6px";
        tpBtn.style.width = "100%";
        tpBtn.textContent = "⚡ 秒传到此安全岛";
        tpBtn.addEventListener("click", () => this.onTeleport(isl));
        this.detailBody.append(tpBtn);
      }
    } else if (hit.kind === "reef") {
      const reef = hit.data;
      p1.textContent = `${reef.seaName || "已知海域"} · ${coordinateLabel(reef)} · 距你 ${dist} 米 · ${reef.depleted ? "石料已采尽，可钓鱼" : "可按 A–Z 抛竿"}`;
      this.detailBody.append(p1);
      if (reef.fishTable?.length) {
        const p2 = document.createElement("p");
        p2.textContent = "🐟 已知鱼种：" + reef.fishTable.map(([id]) => FISH_BY_ID[id]?.name || id).join("、");
        this.detailBody.append(p2);
      }
      this._showBlueprint(reef);
    }
  }

  _showBlueprint(reef) {
    if (!this.blueprint) return;
    const recipe = reef?.fishTable ? islandRecipe(reef) : null;
    this.blueprint.classList.toggle("hidden", !recipe);
    if (!recipe) return;
    const area = $("map-ingredients");
    const status = checkIslandRecipe(S, recipe);
    const lighthouses = ensureChartState(S);
    area.replaceChildren();
    const intro = document.createElement("p");
    intro.textContent = `${recipe.word.toUpperCase()} 岛 · 石料 ${Math.min(S.materials.stone, recipe.stone)} / ${recipe.stone}` +
      (status.ready ? " · 已备齐，靠近礁石拴船可建" : "");
    area.append(intro);
    for (const part of status.lines) {
      const srcKnown = part.source && isChartRevealed(part.source.x, part.source.z, lighthouses);
      const btn = document.createElement("button");
      btn.className = "btn btn-sm map-ingredient";
      btn.textContent = (part.ready ? "✅ " : "🎯 ") + part.letter.toUpperCase() + " ×1 " +
        (part.usedCredit ? "岛主留存" : (FISH_BY_ID[part.speciesId]?.name || "")) +
        (srcKnown ? ` · ${part.source.name}` : " · 未知黑海产地");
      btn.disabled = !srcKnown;
      if (srcKnown) {
        btn.addEventListener("click", () => {
          this.target = { ...part.source, planLetter: part.letter, planFish: part.speciesId };
          this.onTrack(this.target);
          this.draw();
        });
      }
      area.append(btn);
    }
  }

  _trackSelected() {
    if (!this.selected) return;
    const pt = { id: this.selected.id, name: this.selected.name, x: this.selected.x, z: this.selected.z };
    this.target = pt;
    this.onTrack(pt);
    this._setStatus(`🧭 已设定航向：${pt.name}`);
    this.draw();
  }

  /** Rebuilds the cached offscreen Black Sea fog mask ONLY when camera or lighthouses change. */
  _ensureFogMask(w, h, dpr, lighthouses) {
    if (!this._fogCanvas || !this._fogCtx) return;
    const sig = getLighthouseSignature(lighthouses);
    const key = `${w}x${h}@${dpr}|${Math.round(this.centerX)},${Math.round(this.centerZ)},${Math.round(this.range)}|${sig}`;
    if (this._fogCacheKey === key) return;
    this._fogCacheKey = key;

    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    if (this._fogCanvas.width !== pw || this._fogCanvas.height !== ph) {
      this._fogCanvas.width = pw;
      this._fogCanvas.height = ph;
    }
    const fctx = this._fogCtx;
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.globalCompositeOperation = "source-over";
    fctx.clearRect(0, 0, w, h);

    // 1. Fill full Black Sea near-black-blue fog
    fctx.fillStyle = "rgba(4, 10, 22, 0.96)";
    fctx.fillRect(0, 0, w, h);

    // 2. Punch out union of ALL active lighthouses with narrow feathered edge (zero black seams on overlap!)
    fctx.globalCompositeOperation = "destination-out";
    for (const lh of lighthouses) {
      if (!lh || !lh.active) continue;
      const p = this._worldToScreen(lh.x, lh.z, w, h);
      const rPx = lh.radius * p.scale;
      if (p.x + rPx < -20 || p.x - rPx > w + 20 || p.y + rPx < -20 || p.y - rPx > h + 20) continue;
      const grad = fctx.createRadialGradient(p.x, p.y, rPx * 0.78, p.x, p.y, rPx);
      grad.addColorStop(0.0, "rgba(0, 0, 0, 1.0)");
      grad.addColorStop(0.84, "rgba(0, 0, 0, 0.92)");
      grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
      fctx.fillStyle = grad;
      fctx.beginPath();
      fctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
      fctx.fill();
    }
    fctx.globalCompositeOperation = "source-over";
  }

  draw() {
    if (!this.canvas || !this.ctx || !this.snapshot) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(240, rect.width || 640);
    const h = Math.max(200, rect.height || 420);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const lighthouses = ensureChartState(S);
    const pxPerM = h / (this.range * 2);
    const lod = pxPerM < 0.35 ? "far" : pxPerM < 0.85 ? "mid" : "near";
    this.hitTargets = [];

    // ==================== LAYER 1: Known Lit Ocean Base + Nautical Grid ====================
    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    bgGrad.addColorStop(0, "#14536e");
    bgGrad.addColorStop(1, "#0b2e46");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle nautical grid lines
    const gridStep = this.range > 10000 ? 10000 : this.range > 3000 ? 2000 : lod === "far" ? 200 : lod === "mid" ? 100 : 50;
    const wLeft = this.centerX - (w * 0.5) / pxPerM;
    const wRight = this.centerX + (w * 0.5) / pxPerM;
    const wTop = this.centerZ - (h * 0.5) / pxPerM;
    const wBot = this.centerZ + (h * 0.5) / pxPerM;
    ctx.strokeStyle = "rgba(130, 210, 235, 0.09)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = Math.floor(wLeft / gridStep) * gridStep; gx <= wRight; gx += gridStep) {
      const sx = this._worldToScreen(gx, 0, w, h).x;
      ctx.moveTo(sx, 0); ctx.lineTo(sx, h);
    }
    for (let gz = Math.floor(wTop / gridStep) * gridStep; gz <= wBot; gz += gridStep) {
      const sy = this._worldToScreen(0, gz, w, h).y;
      ctx.moveTo(0, sy); ctx.lineTo(w, sy);
    }
    ctx.stroke();

    // ==================== LAYER 2: Revealed Islands ONLY (Organic Green Land + Sand Coast) ====================
    for (const isl of getAllSafeZones()) {
      const iz = isl.z + (isl.islandOffsetZ ?? -25);
      if (!isChartRevealed(isl.x, iz, lighthouses)) continue;
      const p = this._worldToScreen(isl.x, iz, w, h);
      const rPx = Math.max(8, (isl.islandR || 15) * pxPerM);
      if (p.x + rPx < -40 || p.x - rPx > w + 40 || p.y + rPx < -40 || p.y - rPx > h + 40) continue;

      // Warm sand coastal contour + lush green inland silhouette
      ctx.fillStyle = "#ecd59a";
      ctx.beginPath();
      ctx.arc(p.x, p.y, rPx * 1.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#5cb85c";
      ctx.beginPath();
      ctx.arc(p.x, p.y, rPx * 0.88, 0, Math.PI * 2);
      ctx.fill();
      if (this.selected?.id === isl.id) {
        ctx.strokeStyle = "#ffe066";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rPx * 1.24, 0, Math.PI * 2);
        ctx.stroke();
      }
      this.hitTargets.push({ kind: "island", id: isl.id, name: isl.word ? `${String(isl.word).toUpperCase()} 岛` : isl.name, x: isl.x, z: iz, sx: p.x, sy: p.y, data: isl });

      // LOD label
      if (lod !== "far" || isl.id === "harbor_0" || isl.word) {
        ctx.font = isl.word ? "700 12px system-ui, sans-serif" : "600 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff8dc";
        const label = isl.word ? String(isl.word).toUpperCase() : isl.name.replace("大岛", "岛");
        ctx.fillText(label, p.x, p.y + rPx + 14);
      }
    }

    // ==================== LAYER 2B: Authoritative Continuous Continents, Bays, Straits & Lagoons ====================
    const worldSeed = this.snapshot?.worldSeed ?? 133742;
    const stepPx = this.range > 10000 ? 12 : this.range > 2500 ? 10 : 12;
    const cols = Math.ceil(w / stepPx);
    const rows = Math.ceil(h / stepPx);
    for (let r = 0; r < rows; r++) {
      const sy = r * stepPx + stepPx * 0.5;
      for (let c = 0; c < cols; c++) {
        const sx = c * stepPx + stepPx * 0.5;
        const wPt = this._screenToWorld(sx, sy, w, h);
        if (!isChartRevealed(wPt.x, wPt.z, lighthouses)) continue;
        const info = sampleTerrainInfo(wPt.x, wPt.z, worldSeed);
        if (info.height >= 26) {
          ctx.fillStyle = info.biome === TERRAIN_BIOMES.VOLCANIC_FJORD ? "#484a54" : "#8f98a1";
        } else if (info.height >= 12) {
          ctx.fillStyle = info.biome === TERRAIN_BIOMES.VOLCANIC_FJORD ? "#3b3d46" : "#3a8f4c";
        } else if (info.height >= 2.2) {
          ctx.fillStyle = info.biome === TERRAIN_BIOMES.MANGROVE_COAST ? "#5d6e47" : "#4cb054";
        } else if (info.height >= 0) {
          ctx.fillStyle = "#ecd59a";
        } else if (info.height >= -5.0) {
          ctx.fillStyle = info.biome === TERRAIN_BIOMES.CORAL_LAGOON ? "rgba(59, 208, 200, 0.52)" : "rgba(40, 153, 168, 0.40)";
        } else {
          continue;
        }
        ctx.fillRect(c * stepPx, r * stepPx, stepPx + 0.6, stepPx + 0.6);
      }
    }

    // Draw claimed sovereignty lighthouses on procedural natural beaches/continents
    const procClaims = this.snapshot?.proceduralClaims;
    if (procClaims) {
      for (const claim of Object.values(procClaims)) {
        if (!claim?.lighthouseBuilt || !claim.position) continue;
        if (!isChartRevealed(claim.position.x, claim.position.z, lighthouses)) continue;
        const p = this._worldToScreen(claim.position.x, claim.position.z, w, h);
        if (p.x < -20 || p.x > w + 20 || p.y < -20 || p.y > h + 20) continue;
        ctx.fillStyle = "#ffe66d";
        ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2); ctx.fill();
      }
    }

    // ==================== LAYER 3: Revealed Reefs & Known Fishing Spots ONLY ====================
    if (lod !== "far") {
      for (const reef of this.snapshot.reefs || []) {
        if (!isChartRevealed(reef.x, reef.z, lighthouses)) continue;
        const p = this._worldToScreen(reef.x, reef.z, w, h);
        if (p.x < -24 || p.x > w + 24 || p.y < -24 || p.y > h + 24) continue;
        const sel = this.selected?.id === reef.id;
        const rSz = sel ? 8 : 5.5;
        ctx.fillStyle = reef.depleted ? "#6c7a84" : "#9aa7b0";
        ctx.strokeStyle = isBuildSite(reef) ? "#7ef7d4" : "#dce6ec";
        ctx.lineWidth = sel ? 2.4 : 1.2;
        ctx.beginPath();
        if (isBuildSite(reef)) {
          ctx.moveTo(p.x, p.y - rSz); ctx.lineTo(p.x + rSz, p.y);
          ctx.lineTo(p.x, p.y + rSz); ctx.lineTo(p.x - rSz, p.y);
          ctx.closePath();
        } else {
          ctx.arc(p.x, p.y, rSz, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.stroke();

        if (lod === "near") {
          ctx.font = "10px system-ui, sans-serif";
          ctx.fillStyle = "rgba(225, 244, 255, 0.88)";
          ctx.textAlign = "center";
          ctx.fillText(`🐟 ${reef.name}`, p.x, p.y + rSz + 12);
        }
        this.hitTargets.push({ kind: "reef", id: reef.id, name: reef.name, x: reef.x, z: reef.z, sx: p.x, sy: p.y, data: reef });
      }
    }

    // ==================== LAYER 4: BLACK SEA FOG MASK (Cached Offscreen Union!) ====================
    this._ensureFogMask(w, h, dpr, lighthouses);
    if (this._fogCanvas) ctx.drawImage(this._fogCanvas, 0, 0, w, h);

    // ==================== LAYER 4A: World Map Projection Graticule & Sea-Zone Rings (Zero Land Leakage) ====================
    {
      const sunPt = this._worldToScreen(0, -54, w, h);
      ctx.save();
      // Faint sea-zone rings around Sunlight Island so global map always has geographic context
      ctx.setLineDash([5, 6]);
      ctx.lineWidth = 1;
      const zoneRings = [
        { r: SHALLOWS_LIMIT, label: "阳光浅滩湾 · 4.8km", col: "rgba(94, 234, 212, 0.26)" },
        { r: CORAL_SEA_LIMIT, label: "翡翠珊瑚海 · 24km", col: "rgba(125, 211, 252, 0.24)" },
        { r: STORM_SEA_LIMIT, label: "狂风怒涛洋 · 28.8km", col: "rgba(167, 139, 250, 0.22)" },
      ];
      for (const zr of zoneRings) {
        const rp = zr.r * pxPerM;
        if (rp < 8 || rp > Math.max(w, h) * 3) continue;
        ctx.strokeStyle = zr.col;
        ctx.beginPath();
        ctx.arc(sunPt.x, sunPt.y, rp, 0, Math.PI * 2);
        ctx.stroke();
        if (this.range > 2000 && rp > 28) {
          ctx.font = "10px system-ui, sans-serif";
          ctx.fillStyle = "rgba(186, 230, 253, 0.55)";
          ctx.textAlign = "center";
          ctx.fillText(zr.label, sunPt.x, sunPt.y - rp - 4);
        }
      }
      ctx.setLineDash([]);
      if (this.range > 4500) {
        const nw = this._worldToScreen(-HALF_WORLD + 1, -HALF_WORLD + 1, w, h);
        const rectW = WORLD_SIZE * pxPerM;
        const rectH = WORLD_SIZE * pxPerM;
        ctx.strokeStyle = "rgba(255, 224, 128, 0.45)";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(nw.x, nw.y, rectW, rectH);
      }
      ctx.restore();
    }

    // ==================== LAYER 4B: Personal Sea Routes (Toggleable via 显示航线) ====================
    const savedRoutes = this.showRoutes ? getSavedSeaRoutes(S) : [];
    if (savedRoutes.length) {
      const styles = [
        { stroke: "rgba(126, 224, 240, 0.30)", width: 1.25 },
        { stroke: "rgba(156, 238, 248, 0.50)", width: 1.45 },
        { stroke: "rgba(255, 234, 158, 0.80)", width: 1.75 },
      ];
      const offset = styles.length - savedRoutes.length;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let rIdx = 0; rIdx < savedRoutes.length; rIdx++) {
        const pts = savedRoutes[rIdx]?.points;
        if (!pts || pts.length < 2) continue;
        const st = styles[Math.min(styles.length - 1, rIdx + offset)];
        ctx.strokeStyle = st.stroke;
        ctx.lineWidth = st.width;
        ctx.beginPath();
        let prevScreen = null;
        let prevWorld = null;
        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          const sp = this._worldToScreen(pt.x, pt.z, w, h);
          const breakSeg = !prevScreen
            || Math.abs(sp.x - prevScreen.x) > w * 0.45
            || Math.abs(sp.y - prevScreen.y) > h * 0.45
            || (prevWorld && worldDistance(prevWorld, pt) > 15000);
          if (breakSeg) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
          prevScreen = sp;
          prevWorld = pt;
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // ==================== LAYER 5: Pre-Reserved Shipping Routes + Golden Lighthouse Beacons ====================
    if (Array.isArray(S.seaRoutes) && S.seaRoutes.length) {
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = "rgba(255, 224, 120, 0.55)";
      ctx.lineWidth = 1.6;
      for (const rt of S.seaRoutes) {
        const a = this._worldToScreen(rt.x1, rt.z1, w, h);
        const b = this._worldToScreen(rt.x2, rt.z2, w, h);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.restore();
    }

    for (const lh of lighthouses) {
      if (!lh || !lh.active) continue;
      const p = this._worldToScreen(lh.x, lh.z, w, h);
      const rPx = lh.radius * pxPerM;
      // Subtle golden illumination perimeter ring
      ctx.strokeStyle = "rgba(255, 222, 112, 0.24)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
      ctx.stroke();

      // Golden lighthouse beacon icon
      ctx.fillStyle = "rgba(255, 224, 102, 0.26)";
      ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffd95a";
      ctx.strokeStyle = "#4d360c";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 8); ctx.lineTo(p.x + 5, p.y + 6); ctx.lineTo(p.x - 5, p.y + 6);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      this.hitTargets.push({ kind: "lighthouse", id: lh.id, name: lh.name, x: lh.x, z: lh.z, sx: p.x, sy: p.y, data: lh });
    }

    // ==================== LAYER 6: Allowed Quest Direction Cue (NEVER illuminates dark sea!) ====================
    const pos = this.snapshot.position;
    const pPlayer = this._worldToScreen(pos.x, pos.z, w, h);
    if (this.target) {
      const targetKnown = isChartRevealed(this.target.x, this.target.z, lighthouses);
      const pT = this._worldToScreen(this.target.x, this.target.z, w, h);
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(255, 224, 102, 0.72)";
      ctx.lineWidth = 1.8;
      if (targetKnown) {
        ctx.beginPath(); ctx.moveTo(pPlayer.x, pPlayer.y); ctx.lineTo(pT.x, pT.y); ctx.stroke();
        ctx.fillStyle = "#ffe066";
        ctx.beginPath(); ctx.arc(pT.x, pT.y, 6, 0, Math.PI * 2); ctx.fill();
      } else {
        // Directional hint only — do NOT reveal exact dark-sea marker!
        const ang = Math.atan2(pT.y - pPlayer.y, pT.x - pPlayer.x);
        const hintR = 46;
        const hx = pPlayer.x + Math.cos(ang) * hintR;
        const hy = pPlayer.y + Math.sin(ang) * hintR;
        ctx.beginPath(); ctx.moveTo(pPlayer.x, pPlayer.y); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.fillStyle = "#ffe066";
        ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // ==================== LAYER 7: Player Position & Heading Arrow (ALWAYS visible even in Black Sea!) ====================
    ctx.save();
    ctx.translate(pPlayer.x, pPlayer.y);
    ctx.rotate(pos.heading || 0);
    ctx.fillStyle = "#5ee3ff";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(7.5, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7.5, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Compass North + Dynamic Meter Scale Bar
    ctx.fillStyle = "rgba(226, 244, 255, 0.85)";
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("↑ 北", 14, 24);
    const barMeters = lod === "far" ? 200 : lod === "mid" ? 100 : 50;
    const barPx = barMeters * pxPerM;
    ctx.strokeStyle = "rgba(226, 244, 255, 0.78)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, h - 18); ctx.lineTo(14 + barPx, h - 18);
    ctx.moveTo(14, h - 22); ctx.lineTo(14, h - 14);
    ctx.moveTo(14 + barPx, h - 22); ctx.lineTo(14 + barPx, h - 14);
    ctx.stroke();
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillText(`${barMeters}m`, 14 + barPx + 8, h - 14);
  }
}
