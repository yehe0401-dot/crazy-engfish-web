// 《疯狂捉英鱼 / Crazy EngFish》Central Continent V2 — Wave 2A · Batch 2
// Sunny Grand Beach (`sunny_beach`) + Deep-Water Harbor (`deep_harbor`) + Working Grand Shipyard (`shipyard`)
//
// Strict Compliance:
// - Registers cleanly via `registerContinentModule("harborShipyard", ...)` (zero edits to continentTerrain.js / water.js).
// - Uses `ctx.loadAsset(...)` for all Wave 1B CC0 Meshopt+WebP GLBs (bottom_center grounded, zero primitive stand-ins).
// - Preserves unobstructed South-Southeast open-sea vista from player spawn `(0, 1.85, -54)`.
// - Provides authentic walkable top decks (`walkableSurfaces`) + edge blockers (`colliders`) for every stone pier & wooden jetty.
// - Runs a visible 4-stage shipbuilding state machine on both `SHIPYARD_SLIPWAYS` with B-key wood donation / inspection
//   and full Wave 3 NPC ship-purchase & expedition-departure hooks.

import * as THREE from "three";
import { clamp, lerp } from "../utils/utils.js";
import {
  CONTINENT_PLAYER_SPAWN,
  CONTINENT_DISTRICT_BY_ID,
  HARBOR_BERTHS,
  SHIPYARD_SLIPWAYS,
  continentWorldToLocal,
} from "../data/centralContinentLayout.js";
import { registerContinentModule } from "./continentHub.js";

// =========================================================================
// 1. SHIPYARD 4-STAGE STATE MACHINE CONSTANTS & SHARED METADATA
// =========================================================================

export const SHIPYARD_STAGES = Object.freeze([
  Object.freeze({
    id: "timber_prep",
    index: 0,
    labelZh: "运木备料",
    en: "Timber Prep",
    durationSec: 28,
    accentHex: "#f59e0b",
    summaryZh: "木料推车与吊架正往船台搬运橡木龙骨料与防水桐油桶。",
  }),
  Object.freeze({
    id: "keel_frame",
    index: 1,
    labelZh: "搭龙骨骨架",
    en: "Keel & Rib Frame",
    durationSec: 34,
    accentHex: "#fb923c",
    summaryZh: "龙骨主梁与船肋骨架已架设在滑道墩架上，正在紧固铆接。",
  }),
  Object.freeze({
    id: "planking_sails",
    index: 2,
    labelZh: "装船板与船帆",
    en: "Planking & Sails",
    durationSec: 34,
    accentHex: "#38bdf8",
    summaryZh: "外舷船板封密完成，正在竖立桅杆、拉紧索具并升挂白帆。",
  }),
  Object.freeze({
    id: "launch_to_sea",
    index: 3,
    labelZh: "沿滑道下水入海",
    en: "Slipway Launch",
    durationSec: 18,
    accentHex: "#34d399",
    summaryZh: "新船正沿倾斜滑道顺势滑入深水港湾，激起浪花准备试航！",
  }),
]);

// Wave 1B GLB anchor constants from assets/hq/central_continent/manifest.json
const STONE_PIER_DECK_Y_LOCAL = 2.2;
const WOODEN_JETTY_DECK_Y_LOCAL = 2.4;
const SAILING_SHIP_WATERLINE_Y = 1.25;
const FISHING_BOAT_WATERLINE_Y = 0.42;

// =========================================================================
// 2. SPATIAL & COLLIDER CONVERSION HELPERS
// =========================================================================

/**
 * Converts a WORLD-space AABB collider into harbor_0 local coordinates
 * so `oceanFish.js` (`+ sz.x, + sz.z + iz`) reconstructs exact WORLD coordinates.
 */
function makeLocalBoxCollider(minX, maxX, minZ, maxZ, minY, maxY, tag = "") {
  const a = continentWorldToLocal(minX, minZ);
  const b = continentWorldToLocal(maxX, maxZ);
  return {
    minX: Math.min(a.x, b.x),
    maxX: Math.max(a.x, b.x),
    minZ: Math.min(a.z, b.z),
    maxZ: Math.max(a.z, b.z),
    minY,
    maxY,
    tag,
  };
}

/**
 * Converts a WORLD-space cylindrical collider into harbor_0 local coordinates.
 */
function makeLocalCircleCollider(wx, wz, r, minY, maxY, tag = "") {
  const loc = continentWorldToLocal(wx, wz);
  return {
    ox: loc.x,
    oz: loc.z,
    r,
    minY,
    maxY,
    tag,
  };
}

/**
 * Converts a WORLD-space rotated OBB collider into harbor_0 local coordinates.
 */
function makeLocalObbCollider(wx, wz, rotY, halfW, halfD, minY, maxY, tag = "") {
  const loc = continentWorldToLocal(wx, wz);
  return {
    ox: loc.x,
    oz: loc.z,
    rotY,
    minX: -halfW,
    maxX: halfW,
    minZ: -halfD,
    maxZ: halfD,
    minY,
    maxY,
    tag,
  };
}

/**
 * Finds the nearest shoreline Z (`coastSD ~= 0`) along a fixed X scanline.
 */
function findShoreZAtX(ctx, wx, minZ = -155, maxZ = 20) {
  for (let z = minZ; z <= maxZ; z += 1.0) {
    if (ctx.sampleCoastSignedDist(wx, z) >= 0) return z;
  }
  return -60;
}

/**
 * Samples reliable ground elevation for prop grounding (`bottom_center` anchor).
 */
function sampleGroundY(ctx, wx, wz, fallbackY = 1.8) {
  const h = ctx.sampleHeight(wx, wz);
  if (h && Number.isFinite(h.y)) return h.y;
  const info = ctx.sampleSurfaceInfo?.(wx, wz);
  if (info && Number.isFinite(info.y)) return info.y;
  return fallbackY;
}

// =========================================================================
// 3. SPECIALIZED HAND-CRAFTED ACCENTS (SURFBOARDS, SHELLS, SIGN SPRITES)
//    (Zero box/cylinder stand-ins; real sculpted spline geometry & canvas UI)
// =========================================================================

/** Sculpted smooth teardrop surfboard geometry (curved profile + beveled rails + skeg fin). */
function createSculptedSurfboardMesh(primaryHex, stripeHex) {
  const boardGrp = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, -1.02);
  shape.bezierCurveTo(0.24, -0.96, 0.34, -0.35, 0.31, 0.25);
  shape.bezierCurveTo(0.27, 0.72, 0.14, 0.98, 0, 1.08);
  shape.bezierCurveTo(-0.14, 0.98, -0.27, 0.72, -0.31, 0.25);
  shape.bezierCurveTo(-0.34, -0.35, -0.24, -0.96, 0, -1.02);

  const deckGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.024,
    bevelSegments: 3,
    curveSegments: 16,
  });
  deckGeo.center();
  const deckMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.32,
    metalness: 0.06,
  });
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  boardGrp.add(deckMesh);

  // Sculpted center racing stripe inlaid slightly proud of the fiberglass deck
  const stripeShape = new THREE.Shape();
  stripeShape.moveTo(-0.045, -0.92);
  stripeShape.lineTo(0.045, -0.92);
  stripeShape.lineTo(0.032, 0.94);
  stripeShape.lineTo(-0.032, 0.94);
  stripeShape.closePath();
  const stripeGeo = new THREE.ExtrudeGeometry(stripeShape, {
    depth: 0.098,
    bevelEnabled: false,
  });
  stripeGeo.center();
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeHex,
    roughness: 0.35,
    metalness: 0.04,
  });
  const stripeMesh = new THREE.Mesh(stripeGeo, stripeMat);
  boardGrp.add(stripeMesh);

  // Curved dolphin skeg fin on the underside tail
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.quadraticCurveTo(0.14, -0.02, 0.22, -0.18);
  finShape.quadraticCurveTo(0.09, -0.2, 0.01, -0.16);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  finGeo.center();
  const finMesh = new THREE.Mesh(finGeo, stripeMat);
  finMesh.rotation.y = Math.PI * 0.5;
  finMesh.position.set(0, -0.72, -0.11);
  boardGrp.add(finMesh);

  return boardGrp;
}

/** Sculpted fluted scallop + spiral conch cluster for Sunny Beach shell gathering spots. */
function createBeachShellCluster(seed = 0) {
  const cluster = new THREE.Group();

  // Shared pearlescent scallop fan geometry (corrugated radial ribs!)
  const ribCount = 9;
  const fanShape = new THREE.Shape();
  fanShape.moveTo(0, 0);
  for (let i = 0; i <= ribCount; i++) {
    const a = -0.92 + (i / ribCount) * 1.84;
    const r = 0.24 + (i % 2 === 0 ? 0.03 : -0.012);
    fanShape.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  fanShape.closePath();
  const scallopGeo = new THREE.ExtrudeGeometry(fanShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.014,
    bevelSegments: 3,
  });
  scallopGeo.rotateX(-Math.PI * 0.5);

  // Sculpted spiral conch via LatheGeometry
  const conchPts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const r = Math.sin(t * Math.PI) * (0.11 - t * 0.04) * (1 + 0.16 * Math.sin(t * Math.PI * 6));
    conchPts.push(new THREE.Vector2(Math.max(0.004, r), t * 0.34));
  }
  const conchGeo = new THREE.LatheGeometry(conchPts, 14);
  conchGeo.rotateZ(Math.PI * 0.48);

  const shellPalette = [0xffe7d6, 0xffd1b8, 0xf7e9ff, 0xfff5d6];
  const matA = new THREE.MeshStandardMaterial({
    color: shellPalette[Math.abs(Math.round(seed * 3)) % shellPalette.length],
    roughness: 0.28,
    metalness: 0.12,
    emissive: 0x3b2b1a,
    emissiveIntensity: 0.18,
  });
  const matB = new THREE.MeshStandardMaterial({
    color: shellPalette[(Math.abs(Math.round(seed * 5)) + 1) % shellPalette.length],
    roughness: 0.26,
    metalness: 0.14,
    emissive: 0x332418,
    emissiveIntensity: 0.16,
  });

  const s1 = new THREE.Mesh(scallopGeo, matA);
  s1.position.set(-0.22, 0.04, 0.06);
  s1.rotation.set(0.12, seed * 1.7, -0.08);
  s1.castShadow = true;
  cluster.add(s1);

  const s2 = new THREE.Mesh(scallopGeo, matB);
  s2.scale.setScalar(0.78);
  s2.position.set(0.24, 0.035, -0.14);
  s2.rotation.set(-0.08, seed * 2.4 + 1.8, 0.14);
  s2.castShadow = true;
  cluster.add(s2);

  const conch = new THREE.Mesh(conchGeo, matB);
  conch.position.set(0.04, 0.08, 0.18);
  conch.rotation.y = seed * 3.1 + 0.6;
  conch.castShadow = true;
  cluster.add(conch);

  // Subtle sunlit pearl glint ring hugging the sand so players spot collectible shells effortlessly
  const glintRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.62, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  glintRing.rotation.x = -Math.PI * 0.5;
  glintRing.position.y = 0.05;
  cluster.add(glintRing);
  cluster.userData.glintRing = glintRing;

  return cluster;
}

/** Creates a crisp floating Simplified Chinese world-space canvas placard sprite (headless Node safe). */
function createWorldSignSprite(title, subtitle = "", accentHex = "#38bdf8", widthM = 4.6, heightM = 1.55) {
  if (typeof document === "undefined") {
    const stub = new THREE.Object3D();
    stub.userData.updateText = () => {};
    return stub;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 176;
  const ctx2d = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const draw = (nextTitle, nextSub = "", nextAccent = accentHex, progressRatio = null) => {
    if (!ctx2d) return;
    ctx2d.clearRect(0, 0, canvas.width, canvas.height);

    // Rounded Mediterranean dark-navy parchment plaque with warm gold border
    const r = 24;
    const x = 10, y = 10, w = canvas.width - 20, h = canvas.height - 20;
    ctx2d.beginPath();
    ctx2d.moveTo(x + r, y);
    ctx2d.lineTo(x + w - r, y);
    ctx2d.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx2d.lineTo(x + w, y + h - r);
    ctx2d.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx2d.lineTo(x + r, y + h);
    ctx2d.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx2d.lineTo(x, y + r);
    ctx2d.quadraticCurveTo(x, y, x + r, y);
    ctx2d.closePath();

    ctx2d.fillStyle = "rgba(14, 30, 48, 0.84)";
    ctx2d.fill();
    ctx2d.lineWidth = 5;
    ctx2d.strokeStyle = nextAccent;
    ctx2d.stroke();

    ctx2d.textAlign = "center";
    ctx2d.textBaseline = "middle";
    ctx2d.fillStyle = "#fff8e7";
    ctx2d.font = "bold 36px 'Microsoft YaHei', 'PingFang SC', sans-serif";
    ctx2d.fillText(nextTitle, canvas.width * 0.5, progressRatio !== null ? 54 : 68);

    if (nextSub) {
      ctx2d.fillStyle = "#bae6fd";
      ctx2d.font = "600 24px 'Microsoft YaHei', 'PingFang SC', sans-serif";
      ctx2d.fillText(nextSub, canvas.width * 0.5, progressRatio !== null ? 96 : 118);
    }

    if (typeof progressRatio === "number") {
      const bx = 46, by = 124, bw = canvas.width - 92, bh = 20;
      ctx2d.fillStyle = "rgba(255,255,255,0.16)";
      ctx2d.fillRect(bx, by, bw, bh);
      ctx2d.fillStyle = nextAccent;
      ctx2d.fillRect(bx, by, Math.max(4, bw * clamp(progressRatio, 0, 1)), bh);
    }

    tex.needsUpdate = true;
  };

  draw(title, subtitle, accentHex, null);

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(widthM, heightM, 1);
  sprite.userData.updateText = draw;
  sprite.userData.texture = tex;
  return sprite;
}

/** Creates a soft warm lantern halo sprite for street lamps (0 extra PointLights -> 60 FPS safe). */
function createLanternGlowSprite() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(255, 240, 180, 0.95)");
    grad.addColorStop(0.42, "rgba(255, 196, 92, 0.45)");
    grad.addColorStop(1, "rgba(255, 160, 48, 0.0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.35,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.55, 1.55, 1);
  return sp;
}

/** Subtle wave-ring / sawdust sparkle VFX helper using shared lightweight meshes. */
function createWorkSparkRing(colorHex = 0xfde68a, innerR = 0.65, outerR = 1.05) {
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 28), mat);
  mesh.rotation.x = -Math.PI * 0.5;
  return mesh;
}

// =========================================================================
// 4. WAVE 2A MODULE FACTORY: SUNNY BEACH + DEEP HARBOR + WORKING SHIPYARD
// =========================================================================

export function createHarborShipyardModule(ctx) {
  const root = new THREE.Group();
  root.name = "continent_module_harbor_shipyard";

  const beachGroup = new THREE.Group();
  beachGroup.name = "district_sunny_beach";
  const harborGroup = new THREE.Group();
  harborGroup.name = "district_deep_harbor";
  const shipyardGroup = new THREE.Group();
  shipyardGroup.name = "district_grand_shipyard";
  root.add(beachGroup, harborGroup, shipyardGroup);

  const colliders = [];
  const occluders = [];
  const walkableSurfaces = [];
  const interactables = [];

  const animatedBoats = [];
  const lanternGlowSprites = [];
  const shellSpots = [];
  const slipwayControllers = [];
  const launchListeners = new Set();
  const readyVessels = [];
  const npcOrders = new Map();
  let nextOrderSeq = 1;
  let disposed = false;
  let elapsedTime = 0;
  let volunteerCooldown = 0;

  // Deduplicate in-flight GLB loads per (assetId, opts) so each Wave 1B CC0 GLB
  // is fetched & Meshopt-decoded EXACTLY ONCE, then cloned cleanly (sharing GPU geometries/textures).
  const assetTemplatePromises = new Map();
  const loadSharedAsset = (assetId, loadOpts = {}) => {
    const key = `${assetId}|${JSON.stringify(loadOpts)}`;
    let promise = assetTemplatePromises.get(key);
    if (!promise) {
      promise = Promise.resolve(ctx.loadAsset(assetId, loadOpts)).catch(() => null);
      assetTemplatePromises.set(key, promise);
    }
    return promise.then((tpl) => (tpl ? tpl.clone(true) : null));
  };

  // Shared GLB mount helper: loads CC0 Wave 1B GLB asynchronously, applies bottom_center grounding,
  // records occluders, and invokes optional customization callback.
  const placeAsset = (parent, assetId, spec, onLoaded = null) => {
    const holder = new THREE.Group();
    holder.name = spec.name || `asset_${assetId.replace(/\//g, "_")}`;
    const y = Number.isFinite(spec.y) ? spec.y : sampleGroundY(ctx, spec.x, spec.z);
    holder.position.set(spec.x, y + (spec.yOffset || 0), spec.z);
    holder.rotation.set(spec.rx || 0, spec.ry || 0, spec.rz || 0);
    if (Array.isArray(spec.scale)) {
      holder.scale.set(spec.scale[0], spec.scale[1], spec.scale[2]);
    } else if (typeof spec.scale === "number") {
      holder.scale.setScalar(spec.scale);
    }
    parent.add(holder);

    loadSharedAsset(assetId, spec.loadOpts || {}).then((model) => {
      if (disposed || !model) return;
      holder.add(model);
      if (spec.occluder !== false) {
        occluders.push(model);
      }
      if (typeof onLoaded === "function") {
        onLoaded(model, holder);
      }
    }).catch(() => {});

    return holder;
  };

  // Helper to attach a glowing Mediterranean street lamp with cylindrical pole collider
  const placeStreetLamp = (parent, wx, wz, ry = 0, fixedY = null, addCollider = true) => {
    const y = fixedY !== null ? fixedY : sampleGroundY(ctx, wx, wz);
    const holder = placeAsset(parent, "props/street_lamp", {
      x: wx,
      y,
      z: wz,
      ry,
      name: `street_lamp_${Math.round(wx)}_${Math.round(wz)}`,
      occluder: false,
    });
    const glow = createLanternGlowSprite();
    if (glow) {
      glow.position.set(0, 2.78, 0.25);
      holder.add(glow);
      lanternGlowSprites.push(glow);
    }
    if (addCollider) {
      colliders.push(makeLocalCircleCollider(wx, wz, 0.34, y - 0.3, y + 3.4, "street_lamp"));
    }
    return holder;
  };

  // Helper to place a sittable CC0 wooden bench (`props/wooden_bench`)
  const benchSeats = [];
  const placeBench = (parent, wx, wz, ry = 0, label = "海滨木长椅", fixedY = null) => {
    const y = fixedY !== null ? fixedY : sampleGroundY(ctx, wx, wz);
    placeAsset(parent, "props/wooden_bench", {
      x: wx,
      y,
      z: wz,
      ry,
      name: `bench_${Math.round(wx)}_${Math.round(wz)}`,
      occluder: false,
    });
    colliders.push(makeLocalObbCollider(wx, wz, ry, 0.78, 0.34, y - 0.2, y + 0.9, "wooden_bench"));
    // Seat facing direction matches +Z rotated by ry (Three.js frontAxis = +Z -> playerController yaw = -ry + PI)
    const seatWorld = {
      id: `bench_${Math.round(wx)}_${Math.round(wz)}`,
      label,
      x: wx,
      y: y + 0.44,
      z: wz,
      yaw: Math.PI - ry,
    };
    benchSeats.push(seatWorld);
    interactables.push({
      id: `interact_${seatWorld.id}`,
      kind: "seat",
      priority: 615,
      position: { x: wx, y, z: wz },
      radius: 2.4,
      actionable: true,
      getPrompt: () => `🪑 【${label}】按 <b>B</b> 坐下看海小憩`,
      onInteract: ({ player, audio, hud }) => {
        if (!player) return false;
        if (player.isSitting) {
          player.standUp();
          hud?.toast?.("🧍 已起身", "info");
          return true;
        }
        player.sitDown(seatWorld);
        audio?.play?.("click");
        hud?.toast?.(`🪑 已坐下（${label}）· 移动或按 B 起身`, "gold");
        return true;
      },
    });
  };

  // =========================================================================
  // 5. DISTRICT 1 — SUNNY GRAND BEACH (`sunny_beach`)
  //    Spawn (0, 1.85, -54) faces South-Southeast (yaw = PI - 0.16).
  //    Keep spawn sightline corridor x in [-16, +26], z in [-62, -24] 100% OPEN!
  // =========================================================================

  const beachGatheringSpots = [];

  // 5A. Beach Parasol & Wooden Bench leisure clusters sweeping westward along the golden beach
  const parasolPlacements = [
    { x: -34, z: -42, ry: 0.35, tilt: 0.04, bench: true, label: "阳光沙滩长椅" },
    { x: -74, z: -36, ry: -0.22, tilt: -0.04, bench: true, label: "冲浪湾观海长椅" },
    { x: -102, z: -39, ry: 0.48, tilt: 0.03, bench: false },
    { x: -144, z: -44, ry: -0.15, tilt: -0.05, bench: true, label: "金沙垂钓长椅" },
    { x: -186, z: -49, ry: 0.25, tilt: 0.04, bench: false },
    { x: -242, z: -56, ry: -0.32, tilt: -0.03, bench: true, label: "大沙滩中央长椅" },
    { x: -286, z: -54, ry: 0.18, tilt: 0.05, bench: false },
    { x: -332, z: -50, ry: -0.28, tilt: -0.04, bench: true, label: "西湾日落长椅" },
    { x: -376, z: -44, ry: 0.42, tilt: 0.03, bench: false },
    { x: -414, z: -34, ry: -0.18, tilt: -0.04, bench: true, label: "海岬椰风长椅" },
  ];

  for (const p of parasolPlacements) {
    const py = sampleGroundY(ctx, p.x, p.z);
    placeAsset(beachGroup, "props/beach_parasol", {
      x: p.x,
      y: py - 0.04,
      z: p.z,
      rx: p.tilt,
      ry: p.ry,
      scale: 1.08,
      name: `beach_parasol_${Math.round(p.x)}`,
      occluder: false,
    });
    colliders.push(makeLocalCircleCollider(p.x, p.z, 0.28, py - 0.2, py + 2.6, "beach_parasol"));
    beachGatheringSpots.push({ kind: "parasol", x: p.x, y: py, z: p.z });

    if (p.bench) {
      const bx = p.x + 2.55;
      const bz = p.z - 0.55;
      placeBench(beachGroup, bx, bz, 0.08, p.label);
    }
  }

  // Two tasteful promenade flanking benches WELL outside the central spawn corridor
  placeBench(beachGroup, -22, -55, 0.24, "迎宾海滨西长椅");
  placeBench(beachGroup, 30, -68, -0.32, "海湾观港东长椅");
  placeStreetLamp(beachGroup, -20, -58, 0.22);
  placeStreetLamp(beachGroup, 26, -70, -0.35);

  // 5B. Island Palm Tree groves along upper sand berm & cove shoulders (zero obstruction of spawn sea vista!)
  const palmSpecs = [
    { x: -29, z: -56, ry: 0.8, s: 1.05 },
    { x: -45, z: -60, ry: 2.1, s: 0.94 },
    { x: -64, z: -58, ry: 4.3, s: 1.12 },
    { x: -92, z: -56, ry: 1.2, s: 1.02 },
    { x: -128, z: -64, ry: 3.4, s: 1.15 },
    { x: -168, z: -68, ry: 5.1, s: 0.96 },
    { x: -206, z: -74, ry: 0.4, s: 1.18 },
    { x: -258, z: -78, ry: 2.7, s: 1.04 },
    { x: -305, z: -74, ry: 4.9, s: 1.12 },
    { x: -352, z: -68, ry: 1.8, s: 0.92 },
    { x: -392, z: -58, ry: 3.9, s: 1.08 },
    { x: -428, z: -48, ry: 5.5, s: 1.14 },
    // East beach-to-harbor coastal framing palms (clear of harbor road!)
    { x: 38, z: -84, ry: 2.4, s: 1.06 },
    { x: 54, z: -102, ry: 4.6, s: 0.98 },
  ];

  for (const pm of palmSpecs) {
    const y = sampleGroundY(ctx, pm.x, pm.z);
    placeAsset(beachGroup, "nature/island_palm_tree", {
      x: pm.x,
      y: y - 0.12,
      z: pm.z,
      ry: pm.ry,
      scale: pm.s,
      name: `beach_palm_${Math.round(pm.x)}`,
    });
    colliders.push(makeLocalCircleCollider(pm.x, pm.z, 0.56 * pm.s, y - 0.4, y + 6.5, "palm_trunk"));
  }

  // Soft dune greenery accents behind the palms
  const duneFlora = [
    { id: "nature/lush_bush_flowers", x: -34, z: -62, ry: 0.5, s: 1.05 },
    { id: "nature/wildflower_cluster", x: -48, z: -56, ry: 1.4, s: 1.15 },
    { id: "nature/lush_bush_flowers", x: -134, z: -66, ry: 2.3, s: 1.12 },
    { id: "nature/wildflower_cluster", x: -252, z: -74, ry: 0.9, s: 1.2 },
    { id: "nature/lush_bush_flowers", x: -362, z: -64, ry: 3.7, s: 1.08 },
    { id: "nature/wildflower_cluster", x: 35, z: -82, ry: 1.1, s: 1.1 },
  ];
  for (const fl of duneFlora) {
    const y = sampleGroundY(ctx, fl.x, fl.z);
    placeAsset(beachGroup, fl.id, { x: fl.x, y: y - 0.05, z: fl.z, ry: fl.ry, scale: fl.s, occluder: false });
  }

  // 5C. Coastal Cliff Rocks (`nature/coastal_cliff_rock_a`) & Sea Reef Boulders (`nature/sea_reef_boulder`)
  //     Framing the western beach headland, scenic beach coves, and eastern harbor entrance rocks.
  const coastalRocks = [
    { id: "nature/coastal_cliff_rock_a", x: -468, z: -26, ry: 0.42, s: 1.15, r: 4.8 },
    { id: "nature/coastal_cliff_rock_a", x: -492, z: -56, ry: 1.65, s: 1.28, r: 5.4 },
    { id: "nature/coastal_cliff_rock_a", x: -364, z: -88, ry: -0.35, s: 0.95, r: 4.1 },
    { id: "nature/coastal_cliff_rock_a", x: 42, z: -58, ry: -0.82, s: 0.72, r: 3.1 },
    { id: "nature/sea_reef_boulder", x: -446, z: -4, ry: 0.9, s: 1.1, r: 2.1 },
    { id: "nature/sea_reef_boulder", x: -396, z: -14, ry: 2.2, s: 0.95, r: 1.85 },
    { id: "nature/sea_reef_boulder", x: -292, z: -24, ry: 0.3, s: 0.88, r: 1.7 },
    { id: "nature/sea_reef_boulder", x: -164, z: -18, ry: 1.7, s: 0.82, r: 1.6 },
    { id: "nature/sea_reef_boulder", x: -82, z: -14, ry: 3.1, s: 0.78, r: 1.5 },
    { id: "nature/sea_reef_boulder", x: 32, z: -48, ry: 0.55, s: 0.82, r: 1.6 },
  ];
  for (const rk of coastalRocks) {
    const y = sampleGroundY(ctx, rk.x, rk.z, 0.15);
    placeAsset(beachGroup, rk.id, {
      x: rk.x,
      y: y - 0.35,
      z: rk.z,
      ry: rk.ry,
      scale: rk.s,
      name: `coastal_rock_${Math.round(rk.x)}`,
    });
    if (y > 0.05) {
      colliders.push(makeLocalCircleCollider(rk.x, rk.z, rk.r, y - 0.8, y + 5.8 * rk.s, "coastal_rock"));
    }
  }

  // 5D. Beach Surfboard Rack & Surf Club (`沙滩冲浪板架` at (-54, -44), clear of spawn vista!)
  {
    const sx = -54;
    const sz = -44;
    const sy = sampleGroundY(ctx, sx, sz);
    const surfClub = new THREE.Group();
    surfClub.name = "sunny_beach_surfboard_rack";
    surfClub.position.set(sx, sy, sz);
    surfClub.rotation.y = 0.16;
    beachGroup.add(surfClub);

    // CC0 Surf Pavilion awning behind the rack
    placeAsset(beachGroup, "town/market_canvas_stall_blue", {
      x: sx - 4.4,
      y: sampleGroundY(ctx, sx - 4.4, sz - 3.0) - 0.04,
      z: sz - 3.0,
      ry: 0.24,
      scale: 1.05,
      name: "surf_club_pavilion",
    });
    colliders.push(makeLocalObbCollider(sx - 4.4, sz - 3.0, 0.24, 1.65, 1.75, sy - 0.2, sy + 3.1, "surf_pavilion"));

    // CC0 weathered wooden fence frame serving as the real timber surfboard rack rail
    placeAsset(beachGroup, "props/wooden_fence", {
      x: sx,
      y: sy - 0.05,
      z: sz - 0.36,
      ry: 0.16,
      scale: 1.15,
      name: "surf_rack_back_rail",
      occluder: false,
    });
    placeAsset(beachGroup, "props/wooden_fence", {
      x: sx,
      y: sy - 0.18,
      z: sz + 0.38,
      ry: 0.16,
      scale: [1.15, 0.62, 1.0],
      name: "surf_rack_front_bar",
      occluder: false,
    });

    // 4 sculpted smooth fiberglass surfboards resting upright at natural angles in the rack
    const boardColors = [
      [0x14b8a6, 0xfef08a],
      [0xf97316, 0xfffbeb],
      [0x2563eb, 0x7dd3fc],
      [0xec4899, 0xfef9c3],
    ];
    boardColors.forEach(([mainCol, stripeCol], idx) => {
      const board = createSculptedSurfboardMesh(mainCol, stripeCol);
      board.position.set(-1.12 + idx * 0.74, 1.06, 0.04);
      board.rotation.set(-0.22, (idx % 2 === 0 ? 0.09 : -0.07), (idx - 1.5) * 0.04);
      surfClub.add(board);
    });

    const surfSign = createWorldSignSprite("🏄 阳光冲浪板架", "按 B 查看浪况 · 按 G 下水冲浪", "#38bdf8", 3.9, 1.32);
    surfSign.position.set(0, 2.95, 0);
    surfClub.add(surfSign);

    colliders.push(makeLocalObbCollider(sx, sz, 0.16, 1.75, 0.58, sy - 0.2, sy + 2.2, "surfboard_rack"));
    beachGatheringSpots.push({ kind: "surf_rack", x: sx, y: sy, z: sz });

    interactables.push({
      id: "sunny_beach_surf_rack",
      kind: "surf_rack",
      priority: 625,
      position: { x: sx, y: sy, z: sz },
      radius: 4.2,
      actionable: true,
      getPrompt: () => "🏄 【阳光沙滩冲浪板架】按 <b>B</b> 查海湾浪况 / 换好心情 · 按 <b>G</b> 下水冲浪",
      onInteract: ({ audio, hud }) => {
        audio?.play?.("click");
        hud?.toast?.("🏄 阳光海湾微风顺浪（浪高 0.4m 极佳）！朝南走入浅滩或按 G 即可畅游冲浪！", "gold");
        return true;
      },
    });
  }

  // 5E. Beach Shell Collection Points (`贝壳采集点`, 8 shoreline clusters along the golden curve)
  const shellCoordList = [
    { id: "shell_spot_01", x: -18, z: -29, name: "浅湾珍珠贝" },
    { id: "shell_spot_02", x: -62, z: -22, name: "珊瑚扇贝" },
    { id: "shell_spot_03", x: -112, z: -25, name: "彩纹海螺" },
    { id: "shell_spot_04", x: -168, z: -34, name: "阳光金贝" },
    { id: "shell_spot_05", x: -226, z: -41, name: "月光白螺" },
    { id: "shell_spot_06", x: -284, z: -36, name: "潮汐青贝" },
    { id: "shell_spot_07", x: -346, z: -32, name: "玫瑰海螺" },
    { id: "shell_spot_08", x: -402, z: -20, name: "海岬星贝" },
  ];

  shellCoordList.forEach((sp, idx) => {
    const shoreZ = findShoreZAtX(ctx, sp.x, -85, 10);
    const wz = Math.min(sp.z, shoreZ - 4.5);
    const wy = sampleGroundY(ctx, sp.x, wz, 0.55);
    const mesh = createBeachShellCluster(idx + 1.3);
    mesh.position.set(sp.x, wy + 0.02, wz);
    beachGroup.add(mesh);

    const spotState = {
      id: sp.id,
      name: sp.name,
      x: sp.x,
      y: wy,
      z: wz,
      mesh,
      collected: false,
      respawnTimer: 0,
      rewardCoins: 20 + (idx % 3) * 5,
    };
    shellSpots.push(spotState);
    beachGatheringSpots.push({ kind: "shell_spot", x: sp.x, y: wy, z: wz });

    interactables.push({
      id: sp.id,
      kind: "beach_shell",
      priority: 635,
      position: { x: sp.x, y: wy, z: wz },
      radius: 3.1,
      actionable: true,
      isEnabled: () => !spotState.collected,
      getPrompt: () => `🐚 【贝壳采集点 · ${sp.name}】按 <b>B</b> 拾取贝壳（+${spotState.rewardCoins} 金币）`,
      onInteract: ({ state, audio, hud, saveGame }) => {
        if (spotState.collected) return false;
        spotState.collected = true;
        spotState.respawnTimer = 45;
        spotState.mesh.visible = false;
        if (state) {
          state.coins = (state.coins || 0) + spotState.rewardCoins;
          state.beachShellsCollected = (state.beachShellsCollected || 0) + 1;
        }
        audio?.play?.("buy");
        const total = state?.beachShellsCollected ?? 1;
        hud?.toast?.(`🐚 拾取【${sp.name}】！+${spotState.rewardCoins} 金币（海滩已收集 ${total} 枚）`, "gold");
        saveGame?.();
        return true;
      },
    });
  });

  // 5F. Beach Fishing Prompt Zones (`沙滩钓鱼提示区`, 3 curated shoreline spots)
  const fishingZones = [
    { id: "beach_fish_zone_east", x: -24, label: "迎宾沙滩垂钓区", tip: "浅湾阳光清澈，面朝东南按住 E 即可抛竿钓起近岸热带鱼！" },
    { id: "beach_fish_zone_mid", x: -115, label: "金沙海湾垂钓区", tip: "沙洲水流通透，适合新手练习精准抛竿与海滩夜钓！" },
    { id: "beach_fish_zone_west", x: -225, label: "阳光大沙滩主钓点", tip: "宽阔海湾视野极佳，盘山滑板道的终点也正好汇聚于此！" },
  ];

  for (const fz of fishingZones) {
    const shoreZ = findShoreZAtX(ctx, fz.x, -95, 10);
    const wz = shoreZ - 6.8;
    const wy = sampleGroundY(ctx, fz.x, wz, 0.85);

    // Bait crate & tackle barrel + warm shore lamp
    placeAsset(beachGroup, "town/cargo_crates_barrels", {
      x: fz.x + 2.1,
      y: sampleGroundY(ctx, fz.x + 2.1, wz - 0.8) - 0.04,
      z: wz - 0.8,
      ry: 0.45,
      scale: 0.96,
      occluder: false,
    });
    colliders.push(makeLocalCircleCollider(fz.x + 2.1, wz - 0.8, 0.92, wy - 0.2, wy + 1.1, "fishing_crates"));
    placeStreetLamp(beachGroup, fz.x - 2.3, wz - 1.1, 0.12);

    // Subtle shoreline fishing zone ring & floating title sprite
    const ring = createWorkSparkRing(0x38bdf8, 1.8, 2.25);
    ring.position.set(fz.x, wy + 0.06, wz + 1.1);
    beachGroup.add(ring);

    const sign = createWorldSignSprite(`🎣 ${fz.label}`, "面朝大海按住 E 抛竿垂钓", "#38bdf8", 4.1, 1.32);
    sign.position.set(fz.x, wy + 2.65, wz - 0.8);
    beachGroup.add(sign);

    beachGatheringSpots.push({ kind: "beach_fishing", x: fz.x, y: wy, z: wz });

    interactables.push({
      id: fz.id,
      kind: "beach_fishing_zone",
      priority: 520,
      position: { x: fz.x, y: wy, z: wz + 0.5 },
      radius: 7.5,
      actionable: true,
      getPrompt: () => `🎣 【${fz.label}】面朝大海按住 <b>E</b> / 左键甩竿垂钓 · 按 <b>B</b> 查看钓点提示`,
      onInteract: ({ audio, hud }) => {
        audio?.play?.("click");
        hud?.toast?.(`🎣 ${fz.label}：${fz.tip}`, "success");
        return true;
      },
    });
  }

  // =========================================================================
  // 6. DISTRICT 2 — DEEP-WATER HARBOR (`deep_harbor`)
  //    Aligned strictly to all 4 `HARBOR_BERTHS` from `centralContinentLayout.js`,
  //    with walkable top decks (`walkableSurfaces`), edge curb blockers (`colliders`),
  //    moored ships & boats, harbor lamps, cargo clusters & embarkation points!
  // =========================================================================

  const berthMap = Object.fromEntries(HARBOR_BERTHS.map((b) => [b.id, b]));

  /**
   * Adds a walkable deck slab + optional edge guard blockers along water sides.
   * `openSides` marks which edges stay open for shore entry, T-head junctions, or branch jetties.
   */
  const addWalkablePierDeck = ({
    id,
    minX,
    maxX,
    minZ,
    maxZ,
    topY,
    surfaceType = "pier",
    guardSides = { west: true, east: true, north: false, south: true },
    westGaps = [],
    eastGaps = [],
    northGaps = [],
    southGaps = [],
  }) => {
    walkableSurfaces.push({
      id,
      minX,
      maxX,
      minZ,
      maxZ,
      topY,
      surfaceType,
    });

    const curbThick = 0.42;
    const minY = topY - 0.45;
    const maxY = topY + 1.55;

    // Helper to split a side rail around open junction gaps
    const pushSegmentedZRail = (railMinX, railMaxX, gaps, sideTag) => {
      const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
      let cursor = minZ;
      for (const [g0, g1] of sorted) {
        if (g0 > cursor + 0.25) {
          colliders.push(makeLocalBoxCollider(railMinX, railMaxX, cursor, g0, minY, maxY, `${id}_${sideTag}`));
        }
        cursor = Math.max(cursor, g1);
      }
      if (maxZ > cursor + 0.25) {
        colliders.push(makeLocalBoxCollider(railMinX, railMaxX, cursor, maxZ, minY, maxY, `${id}_${sideTag}`));
      }
    };

    const pushSegmentedXRail = (railMinZ, railMaxZ, gaps, sideTag) => {
      const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
      let cursor = minX;
      for (const [g0, g1] of sorted) {
        if (g0 > cursor + 0.25) {
          colliders.push(makeLocalBoxCollider(cursor, g0, railMinZ, railMaxZ, minY, maxY, `${id}_${sideTag}`));
        }
        cursor = Math.max(cursor, g1);
      }
      if (maxX > cursor + 0.25) {
        colliders.push(makeLocalBoxCollider(cursor, maxX, railMinZ, railMaxZ, minY, maxY, `${id}_${sideTag}`));
      }
    };

    if (guardSides.west) pushSegmentedZRail(minX - curbThick, minX - 0.04, westGaps, "edge_w");
    if (guardSides.east) pushSegmentedZRail(maxX + 0.04, maxX + curbThick, eastGaps, "edge_e");
    if (guardSides.north) pushSegmentedXRail(minZ - curbThick, minZ - 0.04, northGaps, "edge_n");
    if (guardSides.south) pushSegmentedXRail(maxZ + 0.04, maxZ + curbThick, southGaps, "edge_s");
  };

  /** Places a moored vessel bobbing naturally at waterlineY. */
  const placeMooredVessel = (assetId, { x, z, heading, waterlineY, scale = 1.0, phase = 0, name }) => {
    const holder = placeAsset(harborGroup, assetId, {
      x,
      y: -waterlineY * scale,
      z,
      ry: heading,
      scale,
      name,
    });
    animatedBoats.push({
      holder,
      baseY: -waterlineY * scale,
      baseRy: heading,
      phase,
      ampY: assetId.includes("sailing_ship") ? 0.14 : 0.1,
      ampRoll: assetId.includes("sailing_ship") ? 0.022 : 0.036,
      ampPitch: assetId.includes("sailing_ship") ? 0.015 : 0.024,
    });
    return holder;
  };

  /** Registers an interactive berth embarkation & vessel-summon control point at the seaward tip of a pier. */
  const registerBerthInteractable = (berth, tipX, tipY, tipZ, descZh) => {
    if (!berth) return;
    const sign = createWorldSignSprite(`⚓ ${berth.label}`, "按 B 靠泊登船出海 · 按 G 下水", "#34d399", 4.2, 1.32);
    sign.position.set(tipX, tipY + 2.85, tipZ);
    harborGroup.add(sign);

    interactables.push({
      id: `berth_embark_${berth.id}`,
      kind: "harbor_berth",
      priority: 640,
      position: { x: tipX, y: tipY, z: tipZ },
      radius: 4.5,
      actionable: true,
      getPrompt: () => `⛵ 【${berth.label}】按 <b>B</b> 登船出航（${descZh}）· 按 <b>G</b> 跃入深水港`,
      onInteract: ({ state, vessel, audio, hud, embarkAtBerth, saveGame }) => {
        audio?.play?.("whoosh");
        if (typeof embarkAtBerth === "function") {
          embarkAtBerth(berth);
          hud?.toast?.(`⛵ 已从【${berth.label}】登船启航！扬帆驶向蔚蓝大海吧！`, "gold");
          return true;
        }
        if (state?.vessel && vessel) {
          state.vessel.x = berth.position.x;
          state.vessel.z = berth.position.z;
          state.vessel.heading = berth.heading;
          state.vessel.moored = false;
          vessel.setWorldTransform?.(berth.position.x, berth.position.z, berth.heading);
          saveGame?.();
        }
        hud?.toast?.(`⛵ 船只已停靠【${berth.label}】！按 G 下水或直接起航。`, "gold");
        return true;
      },
    });
  };

  // --- 6A. Starter Beach Wooden Jetty (adjacent to `berth_starter_beach` at (3.2, -6.2), clear of spawn sightline!) ---
  {
    const x = 11.4;
    const deckY = 1.66;
    const baseModelY = deckY - WOODEN_JETTY_DECK_Y_LOCAL;
    for (const segZ of [-38.2, -26.2, -14.2]) {
      placeAsset(harborGroup, "harbor/wooden_jetty", {
        x,
        y: baseModelY,
        z: segZ,
        ry: 0,
        name: `starter_jetty_${Math.round(segZ)}`,
      });
    }
    addWalkablePierDeck({
      id: "pier_starter_beach",
      minX: x - 1.62,
      maxX: x + 1.62,
      minZ: -44.6,
      maxZ: -8.0,
      topY: deckY,
      guardSides: { west: true, east: true, north: false, south: true },
    });
    // Cozy local fishing boat moored cleanly on the east side (leaving (3.2, -6.2) & (0, -5.5) open for player!)
    placeMooredVessel("harbor/harbor_fishing_boat", {
      x: x + 4.4,
      z: -16.0,
      heading: Math.PI - 0.1,
      waterlineY: FISHING_BOAT_WATERLINE_Y,
      phase: 0.4,
      name: "starter_jetty_fishing_boat",
    });
    placeStreetLamp(harborGroup, x + 1.25, -42.2, -Math.PI * 0.5, deckY, false);
    registerBerthInteractable(berthMap.berth_starter_beach, x, deckY, -10.5, "近岸轻舟泊位");
  }

  // --- 6B. Deep Harbor West Main Stone Pier (`berth_harbor_west_quay` at (88, -22)) ---
  {
    const x = 88.0;
    const deckY = 1.95;
    const stoneModelY = deckY - STONE_PIER_DECK_Y_LOCAL;
    const jettyModelY = deckY - WOODEN_JETTY_DECK_Y_LOCAL;

    for (const segZ of [-94.0, -82.4, -70.8, -59.2, -47.6, -36.0]) {
      placeAsset(harborGroup, "harbor/mediterranean_stone_pier", {
        x,
        y: stoneModelY,
        z: segZ,
        ry: 0,
        name: `west_stone_pier_${Math.round(segZ)}`,
      });
    }
    // East timber boarding finger jutting from the West Main Pier for side-mooring boats
    placeAsset(harborGroup, "harbor/wooden_jetty", {
      x: x + 8.6,
      y: jettyModelY,
      z: -48.0,
      ry: Math.PI * 0.5,
      name: "west_pier_east_finger",
    });

    addWalkablePierDeck({
      id: "pier_harbor_west_main",
      minX: x - 2.95,
      maxX: x + 2.95,
      minZ: -100.8,
      maxZ: -30.0,
      topY: deckY,
      guardSides: { west: true, east: true, north: false, south: true },
      eastGaps: [[-49.8, -46.2]],
    });
    addWalkablePierDeck({
      id: "pier_harbor_west_finger",
      minX: x + 2.6,
      maxX: x + 14.6,
      minZ: -49.65,
      maxZ: -46.35,
      topY: deckY,
      guardSides: { west: false, east: true, north: true, south: true },
    });

    // Pier lighting & neatly stacked cargo crates (leaving wide 4m center promenade completely clear!)
    placeStreetLamp(harborGroup, x - 2.45, -88.0, Math.PI * 0.5, deckY, false);
    placeStreetLamp(harborGroup, x + 2.45, -65.0, -Math.PI * 0.5, deckY, false);
    placeStreetLamp(harborGroup, x - 2.45, -36.0, Math.PI * 0.5, deckY, false);

    for (const [cx, cz, ry] of [
      [x - 2.1, -76.5, 0.2],
      [x + 2.0, -56.5, -0.35],
    ]) {
      placeAsset(harborGroup, "town/cargo_crates_barrels", {
        x: cx,
        y: deckY,
        z: cz,
        ry,
        scale: 0.92,
        occluder: false,
      });
      colliders.push(makeLocalCircleCollider(cx, cz, 0.9, deckY - 0.2, deckY + 1.1, "pier_cargo"));
    }

    // Moored harbor fishing boats flanking the West Main Pier (leaving (88, -22) clear for player vessel!)
    placeMooredVessel("harbor/harbor_fishing_boat", {
      x: x - 6.2,
      z: -52.0,
      heading: Math.PI + 0.08,
      waterlineY: FISHING_BOAT_WATERLINE_Y,
      phase: 1.2,
      name: "west_pier_boat_w",
    });
    placeMooredVessel("harbor/harbor_fishing_boat", {
      x: x + 9.4,
      z: -39.5,
      heading: Math.PI - 0.14,
      waterlineY: FISHING_BOAT_WATERLINE_Y,
      phase: 2.3,
      name: "west_pier_boat_e",
    });

    registerBerthInteractable(berthMap.berth_harbor_west_quay, x, deckY, -32.2, "主港停泊/出海");
  }

  // --- 6C. Deep Harbor Center Grand Trade Stone Pier (`berth_harbor_center_trade` at (165, -38)) ---
  {
    const x = 165.0;
    const deckY = 1.95;
    const stoneModelY = deckY - STONE_PIER_DECK_Y_LOCAL;

    // 7 modular stone pier segments from harbor plaza straight into deep basin
    for (const segZ of [-120.0, -108.4, -96.8, -85.2, -73.6, -62.0, -50.4]) {
      placeAsset(harborGroup, "harbor/mediterranean_stone_pier", {
        x,
        y: stoneModelY,
        z: segZ,
        ry: 0,
        name: `center_trade_pier_${Math.round(segZ)}`,
      });
    }
    // Majestic Mediterranean T-Head Trade Quay wings
    placeAsset(harborGroup, "harbor/mediterranean_stone_pier", {
      x: x - 8.8,
      y: stoneModelY,
      z: -48.5,
      ry: Math.PI * 0.5,
      name: "center_trade_thead_west",
    });
    placeAsset(harborGroup, "harbor/mediterranean_stone_pier", {
      x: x + 8.8,
      y: stoneModelY,
      z: -48.5,
      ry: Math.PI * 0.5,
      name: "center_trade_thead_east",
    });

    // Main pier stem walkable top surface (gaps left cleanly at T-head wing junctions!)
    addWalkablePierDeck({
      id: "pier_harbor_center_stem",
      minX: x - 2.95,
      maxX: x + 2.95,
      minZ: -126.8,
      maxZ: -44.4,
      topY: deckY,
      guardSides: { west: true, east: true, north: false, south: true },
      westGaps: [[-51.6, -45.4]],
      eastGaps: [[-51.6, -45.4]],
    });
    // West T-head wing deck
    addWalkablePierDeck({
      id: "pier_harbor_center_wing_w",
      minX: x - 14.6,
      maxX: x - 2.75,
      minZ: -51.45,
      maxZ: -45.55,
      topY: deckY,
      guardSides: { west: true, east: false, north: true, south: true },
    });
    // East T-head wing deck
    addWalkablePierDeck({
      id: "pier_harbor_center_wing_e",
      minX: x + 2.75,
      maxX: x + 14.6,
      minZ: -51.45,
      maxZ: -45.55,
      topY: deckY,
      guardSides: { west: false, east: true, north: true, south: true },
    });

    // Lanterns, cargo barrels/crates & harbor customs awning along the grand trade pier
    for (const [lx, lz, lry] of [
      [x - 2.45, -114.0, Math.PI * 0.5],
      [x + 2.45, -90.0, -Math.PI * 0.5],
      [x - 2.45, -66.0, Math.PI * 0.5],
      [x - 12.6, -48.5, 0],
      [x + 12.6, -48.5, Math.PI],
    ]) {
      placeStreetLamp(harborGroup, lx, lz, lry, deckY, false);
    }

    for (const [cx, cz, ry] of [
      [x + 2.05, -104.0, 0.15],
      [x - 2.05, -80.5, -0.25],
      [x - 10.5, -50.2, 0.4],
      [x + 10.2, -50.1, -0.3],
    ]) {
      placeAsset(harborGroup, "town/cargo_crates_barrels", {
        x: cx,
        y: deckY,
        z: cz,
        ry,
        scale: 0.96,
        occluder: false,
      });
      colliders.push(makeLocalCircleCollider(cx, cz, 0.92, deckY - 0.2, deckY + 1.15, "trade_pier_cargo"));
    }

    // Hero Medieval Sailing Ship moored majestically alongside the east trade berth!
    placeMooredVessel("harbor/medieval_sailing_ship", {
      x: x + 15.6,
      z: -34.0,
      heading: Math.PI - 0.15,
      waterlineY: SAILING_SHIP_WATERLINE_Y,
      scale: 1.04,
      phase: 0.7,
      name: "harbor_grand_trade_sailing_ship",
    });
    // Agile coastal fishing boat moored on the west inner basin
    placeMooredVessel("harbor/harbor_fishing_boat", {
      x: x - 9.4,
      z: -68.0,
      heading: Math.PI + 0.12,
      waterlineY: FISHING_BOAT_WATERLINE_Y,
      phase: 2.1,
      name: "harbor_center_fishing_boat",
    });

    registerBerthInteractable(berthMap.berth_harbor_center_trade, x, deckY, -46.8, "商船贸易泊位");
  }

  // --- 6D. Deep Harbor East Expedition Pier (`berth_harbor_east_expedition` at (248, -26)) ---
  {
    const x = 248.0;
    const deckY = 2.02;
    const stoneModelY = deckY - STONE_PIER_DECK_Y_LOCAL;
    const jettyModelY = deckY - WOODEN_JETTY_DECK_Y_LOCAL;

    // 3 heavy stone approach bays anchored cleanly into the east quay road
    for (const segZ of [-123.0, -111.4, -99.8]) {
      placeAsset(harborGroup, "harbor/mediterranean_stone_pier", {
        x,
        y: stoneModelY,
        z: segZ,
        ry: 0,
        name: `east_exp_stone_${Math.round(segZ)}`,
      });
    }
    // 6 seamless timber jetty extensions reaching deep expedition water
    for (const segZ of [-88.2, -76.2, -64.2, -52.2, -40.2, -28.2]) {
      placeAsset(harborGroup, "harbor/wooden_jetty", {
        x,
        y: jettyModelY,
        z: segZ,
        ry: 0,
        name: `east_exp_jetty_${Math.round(segZ)}`,
      });
    }

    // Walkable stone approach deck + narrower timber jetty extension (open junction between them!)
    addWalkablePierDeck({
      id: "pier_harbor_east_stone",
      minX: x - 2.95,
      maxX: x + 2.95,
      minZ: -129.8,
      maxZ: -93.8,
      topY: deckY,
      guardSides: { west: true, east: true, north: false, south: true },
      southGaps: [[x - 1.65, x + 1.65]],
    });
    addWalkablePierDeck({
      id: "pier_harbor_east_jetty",
      minX: x - 1.62,
      maxX: x + 1.62,
      minZ: -94.2,
      maxZ: -22.2,
      topY: deckY,
      guardSides: { west: true, east: true, north: false, south: true },
    });

    placeStreetLamp(harborGroup, x - 2.4, -116.0, Math.PI * 0.5, deckY, false);
    placeStreetLamp(harborGroup, x + 2.4, -98.0, -Math.PI * 0.5, deckY, false);
    placeStreetLamp(harborGroup, x - 1.35, -64.0, Math.PI * 0.5, deckY, false);
    placeStreetLamp(harborGroup, x + 1.35, -34.0, -Math.PI * 0.5, deckY, false);

    placeAsset(harborGroup, "town/cargo_crates_barrels", {
      x: x + 2.0,
      y: deckY,
      z: -106.0,
      ry: -0.22,
      scale: 0.94,
      occluder: false,
    });
    colliders.push(makeLocalCircleCollider(x + 2.0, -106.0, 0.9, deckY - 0.2, deckY + 1.1, "east_pier_cargo"));

    // Expedition Medieval Sailing Ship moored on the east side awaiting Wave 3 outward voyages!
    placeMooredVessel("harbor/medieval_sailing_ship", {
      x: x + 7.4,
      z: -42.0,
      heading: Math.PI + 0.18,
      waterlineY: SAILING_SHIP_WATERLINE_Y,
      scale: 0.98,
      phase: 1.9,
      name: "harbor_east_expedition_sailing_ship",
    });

    registerBerthInteractable(berthMap.berth_harbor_east_expedition, x, deckY, -25.0, "远航拓荒泊位");
  }

  // --- 6E. Deep Harbor Waterfront Promenade (connecting all 3 main piers along `road_harbor_to_shipyard`) ---
  {
    const promenadeLamps = [
      [62, -100, -0.35],
      [114, -114, -0.2],
      [142, -124, -0.1],
      [194, -135, 0.08],
      [224, -134, 0.12],
      [278, -126, 0.22],
    ];
    for (const [lx, lz, ry] of promenadeLamps) {
      placeStreetLamp(harborGroup, lx, lz, ry);
    }

    // Harbor Customs Pavilion & waterfront benches overlooking the ships
    const customX = 148;
    const customZ = -132;
    const customY = sampleGroundY(ctx, customX, customZ);
    placeAsset(harborGroup, "town/market_canvas_stall_blue", {
      x: customX,
      y: customY - 0.04,
      z: customZ,
      ry: 0.08,
      scale: 1.12,
      name: "harbor_customs_awning",
    });
    colliders.push(makeLocalObbCollider(customX, customZ, 0.08, 1.75, 1.85, customY - 0.2, customY + 3.2, "harbor_customs"));

    placeBench(harborGroup, 102, -108, -0.15, "深水港西岸观船长椅");
    placeBench(harborGroup, 182, -133, 0.12, "深水港贸易长椅");
    placeBench(harborGroup, 266, -125, 0.2, "远航码头候船长椅");

    // Waterfront cargo staging & handcart
    const quayCargoSpots = [
      [76, -101, 0.3],
      [154, -129, -0.25],
      [176, -130, 0.42],
      [238, -133, -0.18],
    ];
    for (const [cx, cz, ry] of quayCargoSpots) {
      const cy = sampleGroundY(ctx, cx, cz);
      placeAsset(harborGroup, "town/cargo_crates_barrels", { x: cx, y: cy - 0.03, z: cz, ry, scale: 1.02, occluder: false });
      colliders.push(makeLocalCircleCollider(cx, cz, 0.96, cy - 0.2, cy + 1.15, "quay_cargo"));
    }

    const cartY = sampleGroundY(ctx, 136, -126);
    placeAsset(harborGroup, "props/wooden_cart", { x: 136, y: cartY - 0.03, z: -126, ry: 1.1, scale: 1.0, occluder: false });
    colliders.push(makeLocalCircleCollider(136, -126, 1.1, cartY - 0.2, cartY + 1.9, "harbor_cart"));

    // Coastal palms framing the harbor terrace pockets
    for (const [px, pz, ry, s] of [
      [70, -112, 1.2, 1.02],
      [124, -128, 3.6, 1.08],
      [206, -144, 0.7, 1.04],
      [272, -136, 4.4, 0.96],
    ]) {
      const py = sampleGroundY(ctx, px, pz);
      placeAsset(harborGroup, "nature/island_palm_tree", { x: px, y: py - 0.1, z: pz, ry, scale: s });
      colliders.push(makeLocalCircleCollider(px, pz, 0.56 * s, py - 0.4, py + 6.5, "harbor_palm"));
    }
  }

  // =========================================================================
  // 7. DISTRICT 3 — WORKING GRAND SHIPYARD (`shipyard`, `SHIPYARD_SLIPWAYS`)
  //    Staged 4-phase visible shipbuilding state machine:
  //      0. timber_prep (运木备料)
  //      1. keel_frame (搭龙骨骨架)
  //      2. planking_sails (装船板与船帆)
  //      3. launch_to_sea (沿滑道下水入海)
  //    Includes player B-key wood donation / volunteer assist / inspection
  //    AND full Wave 3 NPC buy-ship & expedition launch API!
  // =========================================================================

  /** Extracts named CC0 sub-meshes from `harbor/shipyard_slipway_keel` for lumber piles & crane rigs. */
  const cloneSubtreeByMatch = (sourceModel, pattern) => {
    const out = new THREE.Group();
    sourceModel.traverse((obj) => {
      if (obj.isMesh && pattern.test(obj.name)) {
        const cloned = obj.clone();
        out.add(cloned);
      }
    });
    return out;
  };

  /** Sets visibility & vertical build progress of a ship's real GLB hull / rigging / sails sub-nodes. */
  const applyShipBuildVisuals = (shipRoot, shipClass, stageIndex, progress) => {
    if (!shipRoot) return;
    if (stageIndex === 0) {
      // Stage 0: Timber Prep — ship keel not laid yet
      shipRoot.visible = false;
      return;
    }
    shipRoot.visible = true;

    shipRoot.traverse((obj) => {
      if (!obj.isMesh && !obj.name) return;
      const n = String(obj.name || "").toLowerCase();
      const isSails = n.includes("sail") || n.includes("plane.072") || n.includes("cube.005");
      const isRigging = n.includes("rigging");
      const isHull = n.includes("hull") || n.includes("boat") || n.includes("baseb");

      if (stageIndex === 1) {
        // Stage 1: Keel & Rib Frame — only hull emerges smoothly from the keel blocks!
        if (isSails || isRigging) {
          obj.visible = false;
        } else if (isHull) {
          obj.visible = true;
        }
      } else if (stageIndex === 2) {
        // Stage 2: Planking & Sails — full hull -> rigging rises (0..45%) -> sails unfurl (45..100%)
        if (isHull) obj.visible = true;
        else if (isRigging) obj.visible = progress >= 0.12;
        else if (isSails) obj.visible = progress >= 0.42;
      } else {
        // Stage 3: Launch — complete vessel ready for open sea!
        obj.visible = true;
      }
    });

    if (stageIndex === 1) {
      const grow = lerp(0.32, 0.96, progress);
      shipRoot.scale.set(lerp(0.84, 1.0, progress), grow, lerp(0.88, 1.0, progress));
    } else if (stageIndex === 2) {
      shipRoot.scale.set(1, 1, 1);
      // Animate sail unfurling scale on the sails node smoothly
      shipRoot.traverse((obj) => {
        const n = String(obj.name || "").toLowerCase();
        if (n.includes("sail")) {
          const sailT = clamp((progress - 0.42) / 0.55, 0.05, 1.0);
          obj.scale.y = sailT;
        }
      });
    } else {
      shipRoot.scale.set(1, 1, 1);
      shipRoot.traverse((obj) => {
        const n = String(obj.name || "").toLowerCase();
        if (n.includes("sail")) obj.scale.y = 1.0;
      });
    }
  };

  /** Builds a single animated slipway controller aligned to a `SHIPYARD_SLIPWAYS` entry. */
  const buildSlipwayController = (slipway, config) => {
    const dx = slipway.waterEntry.x - slipway.keelStart.x;
    const dz = slipway.waterEntry.z - slipway.keelStart.z;
    const slipLen = Math.hypot(dx, dz) || 1;
    const dirX = dx / slipLen;
    const dirZ = dz / slipLen;
    // Perpendicular right vector (east-southeast side of slipway for spectator/control boardwalk)
    const rightX = dirZ;
    const rightZ = -dirX;

    const slipGroup = new THREE.Group();
    slipGroup.name = `shipyard_${slipway.id}`;
    shipyardGroup.add(slipGroup);

    const cradleScale = config.cradleScale ?? 1.0;
    const shipAssetId = config.shipClass === "sailing_ship"
      ? "harbor/medieval_sailing_ship"
      : "harbor/harbor_fishing_boat";
    const shipWaterlineY = config.shipClass === "sailing_ship"
      ? SAILING_SHIP_WATERLINE_Y
      : FISHING_BOAT_WATERLINE_Y;
    const shipScale = config.shipScale ?? 1.0;

    // 1. Place modular CC0 `harbor/shipyard_slipway_keel` cradles down the graded incline!
    const cradleFractions = config.cradleFractions || [0.10, 0.32, 0.54];
    const lumberStackNodes = [];
    let hoistGantryNode = null;

    cradleFractions.forEach((frac, idx) => {
      const px = lerp(slipway.keelStart.x, slipway.waterEntry.x, frac);
      const pz = lerp(slipway.keelStart.z, slipway.waterEntry.z, frac);
      const py = sampleGroundY(ctx, px, pz, lerp(slipway.keelStart.y, 0.4, frac));
      const pitch = 0.028; // gentle seaward slipway pitch

      placeAsset(slipGroup, "harbor/shipyard_slipway_keel", {
        x: px,
        y: py - 0.12,
        z: pz,
        rx: pitch,
        ry: slipway.heading,
        scale: idx === 0 ? cradleScale : cradleScale * 0.94,
        name: `${slipway.id}_keel_bay_${idx}`,
      }, (loadedModel) => {
        // Track lumber piles & crane scaffolding on the primary drydock bay for live stage visuals
        loadedModel.traverse((child) => {
          if (idx === 0 && /lumber/i.test(child.name)) {
            lumberStackNodes.push(child);
          }
          if (idx === 0 && /scaf/i.test(child.name)) {
            hoistGantryNode = child;
          }
          // On lower launchway rails (idx > 0), keep keel tracks clean without extra tall scaffolds blocking launch!
          if (idx > 0 && /scaf|barrel|crate/i.test(child.name)) {
            child.visible = false;
          }
        });
      });

      // Solid OBB collider around the primary drydock structure (keeping spectator side open!)
      if (idx === 0) {
        colliders.push(
          makeLocalObbCollider(
            px,
            pz,
            slipway.heading,
            3.6 * cradleScale,
            6.2 * cradleScale,
            py - 0.3,
            py + 4.4,
            `${slipway.id}_drydock`
          )
        );
      }
    });

    // 2. Shuttling Timber Cart (`props/wooden_cart`) running alongside the drydock during Timber Prep & Keel stages
    const cartStartX = slipway.keelStart.x + rightX * (slipway.width * 0.56) - dirX * 12.0;
    const cartStartZ = slipway.keelStart.z + rightZ * (slipway.width * 0.56) - dirZ * 12.0;
    const cartEndX = slipway.keelStart.x + rightX * (slipway.width * 0.56) + dirX * 8.0;
    const cartEndZ = slipway.keelStart.z + rightZ * (slipway.width * 0.56) + dirZ * 8.0;
    const timberCartHolder = placeAsset(slipGroup, "props/wooden_cart", {
      x: cartStartX,
      y: sampleGroundY(ctx, cartStartX, cartStartZ, 2.2),
      z: cartStartZ,
      ry: slipway.heading,
      scale: 1.05,
      name: `${slipway.id}_timber_cart`,
      occluder: false,
    });

    // 3. Dedicated Active Ship Holder (progressively built -> slides down slipway -> splashes into deep bay!)
    const activeShipHolder = new THREE.Group();
    activeShipHolder.name = `${slipway.id}_active_ship`;
    const buildPosX = lerp(slipway.keelStart.x, slipway.waterEntry.x, 0.14);
    const buildPosZ = lerp(slipway.keelStart.z, slipway.waterEntry.z, 0.14);
    const buildBaseY = sampleGroundY(ctx, buildPosX, buildPosZ, 2.0) + 0.52;
    activeShipHolder.position.set(buildPosX, buildBaseY, buildPosZ);
    activeShipHolder.rotation.set(0.028, slipway.heading, 0);
    slipGroup.add(activeShipHolder);

    let activeShipModel = null;
    loadSharedAsset(shipAssetId, { scale: shipScale }).then((model) => {
      if (disposed || !model) return;
      activeShipModel = model;
      activeShipHolder.add(model);
      occluders.push(model);
      applyShipBuildVisuals(activeShipModel, config.shipClass, ctrl.stageIndex, ctrl.progress);
    }).catch(() => {});

    // 4. Water-entry splash ring & drydock work pulse ring
    const splashRing = createWorkSparkRing(0xe0f2fe, 1.4, 3.6);
    splashRing.position.set(slipway.waterEntry.x, 0.14, slipway.waterEntry.z);
    splashRing.visible = false;
    slipGroup.add(splashRing);

    const workRing = createWorkSparkRing(0xf59e0b, 1.8, 2.4);
    workRing.position.set(buildPosX, buildBaseY - 0.42, buildPosZ);
    slipGroup.add(workRing);

    // 5. Control Podium / Spectator Station on the dry flank of the slipway
    const ctrlX = slipway.keelStart.x + rightX * (slipway.width * 0.62) + dirX * 4.5;
    const ctrlZ = slipway.keelStart.z + rightZ * (slipway.width * 0.62) + dirZ * 4.5;
    const ctrlY = sampleGroundY(ctx, ctrlX, ctrlZ, 2.15);

    placeAsset(slipGroup, "town/cargo_crates_barrels", {
      x: ctrlX + rightX * 1.4,
      y: sampleGroundY(ctx, ctrlX + rightX * 1.4, ctrlZ + rightZ * 1.4, ctrlY) - 0.03,
      z: ctrlZ + rightZ * 1.4,
      ry: slipway.heading + 0.35,
      scale: 1.0,
      occluder: false,
    });
    placeStreetLamp(slipGroup, ctrlX + rightX * 2.1, ctrlZ + rightZ * 2.1 - 1.2, slipway.heading - Math.PI * 0.5);

    const statusSprite = createWorldSignSprite(
      `⚓ ${slipway.label}`,
      `${SHIPYARD_STAGES[config.initialStage].labelZh} · ${Math.round(config.initialProgress * 100)}%`,
      SHIPYARD_STAGES[config.initialStage].accentHex,
      5.4,
      1.85
    );
    statusSprite.position.set(buildPosX, buildBaseY + 6.4, buildPosZ);
    slipGroup.add(statusSprite);

    const ctrl = {
      id: slipway.id,
      label: slipway.label,
      slipway,
      shipClass: config.shipClass,
      shipClassZh: config.shipClass === "sailing_ship" ? "远洋中世纪帆船" : "港湾轻快渔帆",
      stageIndex: config.initialStage,
      progress: config.initialProgress,
      launchedCount: 0,
      timberDonated: 0,
      reservedOrderId: null,
      launchSplashPulse: 0,
      _lastSignBucket: -1,
      _shipHolder: activeShipHolder,
      _splashRing: splashRing,
      _workRing: workRing,
      _cartHolder: timberCartHolder,
      _statusSprite: statusSprite,

      getStage() {
        return SHIPYARD_STAGES[this.stageIndex];
      },

      refreshSign(force = false) {
        const pct = Math.round(this.progress * 100);
        const bucket = this.stageIndex * 200 + Math.floor(pct / 5);
        if (!force && bucket === this._lastSignBucket) return;
        this._lastSignBucket = bucket;
        const st = this.getStage();
        const extra = this.reservedOrderId ? " · NPC已订购" : "";
        this._statusSprite.userData.updateText?.(
          `⚓ ${this.label} (${this.shipClassZh})`,
          `${st.labelZh} ${pct}%${extra}`,
          st.accentHex,
          this.progress
        );
      },

      advanceProgress(deltaRatio, { triggeredByPlayer = false } = {}) {
        const st = this.getStage();
        this.progress += deltaRatio;
        let transitioned = false;
        let launched = false;

        if (this.progress >= 1.0) {
          this.progress = 0;
          if (this.stageIndex < SHIPYARD_STAGES.length - 1) {
            this.stageIndex += 1;
            transitioned = true;
            if (this.stageIndex === 3) {
              this.launchSplashPulse = 1.0;
            }
          } else {
            // Finished sliding into harbor water -> record launched vessel for Wave 3 & start next keel!
            launched = true;
            this.launchedCount += 1;
            const vesselRecord = {
              vesselId: `${this.id}_ship_${this.launchedCount}`,
              slipwayId: this.id,
              shipClass: this.shipClass,
              shipClassZh: this.shipClassZh,
              launchedAtSec: Number(elapsedTime.toFixed(2)),
              berthPosition: { ...slipway.launchTarget },
              heading: slipway.heading,
              status: this.reservedOrderId ? "assigned_to_npc" : "awaiting_buyer",
              orderId: this.reservedOrderId || null,
            };
            readyVessels.push(vesselRecord);
            if (readyVessels.length > 16) readyVessels.shift();

            if (this.reservedOrderId && npcOrders.has(this.reservedOrderId)) {
              const ord = npcOrders.get(this.reservedOrderId);
              ord.status = "launched_ready";
              ord.vessel = vesselRecord;
              this.reservedOrderId = null;
            }

            for (const cb of launchListeners) {
              try {
                cb(vesselRecord, this.getSnapshot());
              } catch (err) {
                console.warn("[HarborShipyard] onShipLaunched listener error:", err);
              }
            }
            this.stageIndex = 0;
            transitioned = true;
          }
        }

        applyShipBuildVisuals(activeShipModel, this.shipClass, this.stageIndex, this.progress);
        this.refreshSign(transitioned || triggeredByPlayer);
        return { transitioned, launched, stage: this.getStage(), progress: this.progress };
      },

      update(dt) {
        const st = this.getStage();
        const speedMult = this.reservedOrderId ? 1.45 : 1.0;
        this.advanceProgress((dt * speedMult) / st.durationSec);

        // 1. Update active ship transform along slipway
        if (this.stageIndex < 3) {
          activeShipHolder.position.set(buildPosX, buildBaseY, buildPosZ);
          const settlePitch = this.stageIndex === 2 ? 0.028 + Math.sin(elapsedTime * 1.4) * 0.004 : 0.028;
          activeShipHolder.rotation.set(settlePitch, slipway.heading, 0);
          splashRing.visible = false;
        } else {
          // Stage 3: Launch down the slipway into deep harbor water!
          const p = this.progress;
          if (p < 0.58) {
            // Sliding smoothly down the greased timber slipway (`t: 0.14 -> 1.0`) with realistic acceleration!
            const u = clamp(p / 0.58, 0, 1);
            const eased = u * u * (2.2 - 1.2 * u);
            const slideT = lerp(0.14, 1.0, eased);
            const sx = lerp(slipway.keelStart.x, slipway.waterEntry.x, slideT);
            const sz = lerp(slipway.keelStart.z, slipway.waterEntry.z, slideT);
            const deckLineY = lerp(buildBaseY, -shipWaterlineY * shipScale, Math.pow(u, 1.35));
            const bowDip = Math.sin(u * Math.PI) * 0.085;
            activeShipHolder.position.set(sx, deckLineY, sz);
            activeShipHolder.rotation.set(0.032 + bowDip, slipway.heading, Math.sin(elapsedTime * 6) * 0.014);

            // Water splash shock-ring erupts right as the stern hits sea level!
            splashRing.visible = u > 0.52;
            if (splashRing.visible) {
              const sT = clamp((u - 0.52) / 0.48, 0, 1);
              splashRing.scale.setScalar(0.65 + sT * 2.4);
              splashRing.material.opacity = (1 - sT * 0.8) * 0.72;
            }
          } else {
            // Floating free & gliding gracefully out to the harbor launch target buoy!
            const u = clamp((p - 0.58) / 0.42, 0, 1);
            const smoothU = 1 - Math.pow(1 - u, 2.2);
            const gx = lerp(slipway.waterEntry.x, slipway.launchTarget.x, smoothU);
            const gz = lerp(slipway.waterEntry.z, slipway.launchTarget.z, smoothU);
            const bobY = -shipWaterlineY * shipScale + Math.sin(elapsedTime * 2.4 + slipway.heading) * 0.14;
            const settleRoll = Math.sin(elapsedTime * 1.9) * 0.032 * (1 - u * 0.4);
            activeShipHolder.position.set(gx, bobY, gz);
            activeShipHolder.rotation.set(Math.cos(elapsedTime * 2.1) * 0.02, slipway.heading, settleRoll);

            splashRing.visible = u < 0.35;
            if (splashRing.visible) {
              const fade = 1 - u / 0.35;
              splashRing.scale.setScalar(3.05 + u * 1.4);
              splashRing.material.opacity = fade * 0.42;
            }
          }
        }

        // 2. Animate lumber cart shuttling during timber_prep & keel_frame
        const cartActive = this.stageIndex <= 1;
        const cartPhase = cartActive ? (Math.sin(elapsedTime * 0.48 + config.initialStage) * 0.5 + 0.5) : 0.08;
        const cx = lerp(cartStartX, cartEndX, cartPhase);
        const cz = lerp(cartStartZ, cartEndZ, cartPhase);
        timberCartHolder.position.set(cx, sampleGroundY(ctx, cx, cz, 2.2), cz);

        // 3. Scale CC0 lumber stacks visibly based on stock levels
        const lumberFactor = this.stageIndex === 0
          ? lerp(0.55, 1.25, this.progress)
          : this.stageIndex === 1
            ? lerp(1.18, 0.65, this.progress)
            : 0.52;
        for (const lNode of lumberStackNodes) {
          lNode.scale.y = lumberFactor;
        }
        if (hoistGantryNode) {
          hoistGantryNode.rotation.z = this.stageIndex <= 2 ? Math.sin(elapsedTime * 1.15) * 0.012 : 0;
        }

        // 4. Subtle animated work ring pulse at drydock
        workRing.visible = this.stageIndex <= 2;
        if (workRing.visible) {
          const pulse = 0.92 + Math.sin(elapsedTime * 3.1) * 0.1;
          workRing.scale.setScalar(pulse);
          workRing.material.color.set(st.accentHex);
          workRing.material.opacity = 0.28 + Math.sin(elapsedTime * 3.1) * 0.12;
        }
      },

      getSnapshot() {
        const st = this.getStage();
        return {
          id: this.id,
          label: this.label,
          shipClass: this.shipClass,
          shipClassZh: this.shipClassZh,
          stageId: st.id,
          stageIndex: st.index,
          stageLabelZh: st.labelZh,
          progress: Number(this.progress.toFixed(3)),
          progressPercent: Math.round(this.progress * 100),
          launchedCount: this.launchedCount,
          timberDonated: this.timberDonated,
          reservedOrderId: this.reservedOrderId,
          keelStart: { ...slipway.keelStart },
          waterEntry: { ...slipway.waterEntry },
          launchTarget: { ...slipway.launchTarget },
        };
      },
    };

    ctrl.refreshSign(true);
    slipwayControllers.push(ctrl);

    // Register B-key interaction at this slipway's inspection / timber donation podium!
    interactables.push({
      id: `shipyard_ctrl_${slipway.id}`,
      kind: "shipyard_slipway",
      priority: 650,
      position: { x: ctrlX, y: ctrlY, z: ctrlZ },
      radius: 6.2,
      actionable: true,
      getPrompt: (state) => {
        const st = ctrl.getStage();
        const pct = Math.round(ctrl.progress * 100);
        const wood = state?.materials?.wood ?? 0;
        if (st.index === 3) {
          return `🎉 【${slipway.label}】${ctrl.shipClassZh}正在下水入海 (${pct}%) · 按 <b>B</b> 欢呼围观`;
        }
        return wood > 0
          ? `🔨 【${slipway.label}】${st.labelZh} (${pct}%) · 按 <b>B</b> 捐赠 1 木材加速造船（当前木材 ${wood}）`
          : `🔨 【${slipway.label}】${st.labelZh} (${pct}%) · 按 <b>B</b> 协助搬木加速 / 查看造船详情`;
      },
      onInteract: ({ state, audio, hud, saveGame }) => {
        const st = ctrl.getStage();
        if (st.index === 3) {
          audio?.play?.("click");
          hud?.toast?.(`🎉 【${slipway.label}】新造${ctrl.shipClassZh}正顺着滑道入海试航！累计已下水 ${ctrl.launchedCount} 艘！`, "gold");
          return true;
        }
        const wood = state?.materials?.wood ?? 0;
        if (wood >= 1 && state?.materials) {
          state.materials.wood = Math.max(0, wood - 1);
          state.coins = (state.coins || 0) + 25;
          ctrl.timberDonated += 1;
          const res = ctrl.advanceProgress(0.45, { triggeredByPlayer: true });
          audio?.play?.("buy");
          const nextPct = Math.round(res.progress * 100);
          hud?.toast?.(
            `🪵 已向【${slipway.label}】捐赠 1 份木材！工匠津贴 +25 金币 · 推进至【${res.stage.labelZh}】(${nextPct}%)`,
            "gold"
          );
          saveGame?.();
          return true;
        }

        // Player has 0 wood: still rewarding! Volunteer-haul timber from yard (with short cooldown) & inspect progress!
        if (volunteerCooldown <= 0) {
          volunteerCooldown = 6.0;
          const res = ctrl.advanceProgress(0.18, { triggeredByPlayer: true });
          audio?.play?.("hook");
          hud?.toast?.(
            `🪵 协助船厂搬运橡木料！进度 +18% → 【${res.stage.labelZh}】(${Math.round(res.progress * 100)}%)（携带木材可按 B 捐赠加速）`,
            "success"
          );
          return true;
        }
        audio?.play?.("click");
        hud?.toast?.(`📋 【${slipway.label}】${st.labelZh} (${Math.round(ctrl.progress * 100)}%)：${st.summaryZh}`, "info");
        return true;
      },
    });

    return ctrl;
  };

  // Mount both authoritative slipways with staggered initial stages so players see live crafting AND a quick ship launch!
  if (SHIPYARD_SLIPWAYS[0]) {
    buildSlipwayController(SHIPYARD_SLIPWAYS[0], {
      shipClass: "sailing_ship",
      cradleScale: 1.05,
      shipScale: 0.96,
      cradleFractions: [0.10, 0.34, 0.56],
      initialStage: 1, // Starts at 搭龙骨骨架 38%
      initialProgress: 0.38,
    });
  }
  if (SHIPYARD_SLIPWAYS[1]) {
    buildSlipwayController(SHIPYARD_SLIPWAYS[1], {
      shipClass: "fishing_boat",
      cradleScale: 0.88,
      shipScale: 1.04,
      cradleFractions: [0.12, 0.38],
      initialStage: 2, // Starts at 装船板与船帆 58% -> launches into harbor soon!
      initialProgress: 0.58,
    });
  }

  // 7B. Shipyard Timber Yard, Crane Staging, Shipwright Blueprint Pavilion & Spectator Benches
  {
    const officeX = 366;
    const officeZ = -148;
    const officeY = sampleGroundY(ctx, officeX, officeZ, 2.25);

    // Master Shipwright Blueprint Pavilion (CC0 `town/market_canvas_stall_blue`)
    placeAsset(shipyardGroup, "town/market_canvas_stall_blue", {
      x: officeX,
      y: officeY - 0.04,
      z: officeZ,
      ry: -0.52,
      scale: 1.18,
      name: "shipyard_master_pavilion",
    });
    colliders.push(makeLocalObbCollider(officeX, officeZ, -0.52, 1.85, 1.95, officeY - 0.2, officeY + 3.4, "shipyard_pavilion"));

    const yardSign = createWorldSignSprite("🏗️ 中央大陆造船厂", "运木备料 → 搭龙骨 → 装帆 → 下水入海", "#f59e0b", 5.2, 1.65);
    yardSign.position.set(officeX, officeY + 4.35, officeZ);
    shipyardGroup.add(yardSign);

    // Cloned CC0 timber stacks & gantry crane frames in the East Timber Yard (zero primitive boxes!)
    const timberYardSpots = [
      { x: 396, z: -136, ry: -0.45, s: 0.92 },
      { x: 406, z: -128, ry: 0.22, s: 0.85 },
      { x: 342, z: -138, ry: -0.68, s: 0.88 },
    ];
    loadSharedAsset("harbor/shipyard_slipway_keel").then((template) => {
      if (disposed || !template) return;
      for (const ty of timberYardSpots) {
        const y = sampleGroundY(ctx, ty.x, ty.z, 2.2);
        const pile = cloneSubtreeByMatch(template, /lumber|crate|barrel/i);
        pile.position.set(ty.x, y - 0.06, ty.z);
        pile.rotation.y = ty.ry;
        pile.scale.setScalar(ty.s);
        shipyardGroup.add(pile);
        occluders.push(pile);
        colliders.push(makeLocalCircleCollider(ty.x, ty.z, 2.3 * ty.s, y - 0.3, y + 2.4, "timber_pile"));
      }
      // Dedicated Shipyard Overhead Timber Hoist Crane Rig overlooking the timber staging lane
      const craneX = 376;
      const craneZ = -132;
      const craneY = sampleGroundY(ctx, craneX, craneZ, 2.2);
      const crane = cloneSubtreeByMatch(template, /scaf/i);
      crane.position.set(craneX, craneY - 0.08, craneZ);
      crane.rotation.y = -0.58;
      crane.scale.setScalar(1.06);
      shipyardGroup.add(crane);
      occluders.push(crane);
      colliders.push(makeLocalObbCollider(craneX, craneZ, -0.58, 2.8, 2.2, craneY - 0.2, craneY + 4.2, "shipyard_crane"));
    }).catch(() => {});

    // Cargo barrels, supply crates, yard perimeter fences, street lamps & spectator benches
    for (const [cx, cz, ry] of [
      [352, -142, 0.3],
      [378, -144, -0.4],
      [390, -146, 0.65],
    ]) {
      const y = sampleGroundY(ctx, cx, cz, 2.2);
      placeAsset(shipyardGroup, "town/cargo_crates_barrels", { x: cx, y: y - 0.03, z: cz, ry, occluder: false });
      colliders.push(makeLocalCircleCollider(cx, cz, 0.94, y - 0.2, y + 1.15, "shipyard_crates"));
    }
    placeAsset(shipyardGroup, "props/farm_supply_crates", {
      x: 360,
      y: sampleGroundY(ctx, 360, -144, 2.2) - 0.02,
      z: -144,
      ry: 0.4,
      occluder: false,
    });

    // Timber yard decorative fences framing the north back edge
    for (const [fx, fz, fry] of [
      [350, -158, 0.08],
      [358, -159, 0.05],
      [376, -158, -0.12],
      [386, -156, -0.18],
      [396, -152, -0.35],
    ]) {
      const fy = sampleGroundY(ctx, fx, fz, 2.3);
      placeAsset(shipyardGroup, "props/wooden_fence", { x: fx, y: fy - 0.05, z: fz, ry: fry, scale: 1.05, occluder: false });
      colliders.push(makeLocalObbCollider(fx, fz, fry, 1.55, 0.28, fy - 0.2, fy + 1.3, "shipyard_fence"));
    }

    // Spectator benches facing the slipways so players/NPCs can watch ships slide into the sea!
    placeBench(shipyardGroup, 346, -118, -0.58, "1号滑道观礼长椅");
    placeBench(shipyardGroup, 378, -120, -0.52, "造船厂观海长椅");

    // Warm shipyard work lanterns
    placeStreetLamp(shipyardGroup, 356, -146, -0.4);
    placeStreetLamp(shipyardGroup, 384, -142, -0.55);
    placeStreetLamp(shipyardGroup, 336, -112, -0.62);

    // Interactive Shipyard Timber Staging Pile (lets player gather 1 scrap yard plank or inspect yard status)
    const pileX = 396;
    const pileZ = -136;
    const pileY = sampleGroundY(ctx, pileX, pileZ, 2.2);
    interactables.push({
      id: "shipyard_timber_yard_pile",
      kind: "shipyard_timber_yard",
      priority: 620,
      position: { x: pileX, y: pileY, z: pileZ },
      radius: 4.6,
      actionable: true,
      getPrompt: () => "🪵 【造船厂木材堆场】按 <b>B</b> 领取 1 份备用造船木料支援滑道",
      onInteract: ({ state, audio, hud, saveGame }) => {
        if (volunteerCooldown > 0) {
          audio?.play?.("click");
          hud?.toast?.(`🪵 木工正在清点新木料，请 ${Math.ceil(volunteerCooldown)} 秒后再来领取。`, "info");
          return true;
        }
        volunteerCooldown = 12.0;
        if (state) {
          if (!state.materials) state.materials = { wood: 0, rope: 0, part: 0, barrel: 0, stone: 0 };
          state.materials.wood = (state.materials.wood || 0) + 1;
        }
        audio?.play?.("hook");
        hud?.toast?.(`🪵 从堆场扛起 1 份造船橡木料（当前木材：${state?.materials?.wood ?? 1}），快去滑道按 B 捐赠加速吧！`, "gold");
        saveGame?.();
        return true;
      },
    });
  }

  // =========================================================================
  // 8. WAVE 3 EXPEDITION & NPC BUY-SHIP PUBLIC INTERFACE
  // =========================================================================

  /**
   * Reserves an already-launched vessel or accelerates a slipway for a Wave 3 NPC ship purchase.
   */
  function requestNpcShipPurchase({
    npcId = "npc_captain",
    npcName = "开拓船长",
    slipwayId = null,
    shipClass = "sailing_ship",
    destination = null,
  } = {}) {
    const orderId = `ship_order_${nextOrderSeq++}`;
    // 1. Check if a freshly launched vessel matching shipClass is already floating & awaiting a buyer
    const readyIdx = readyVessels.findIndex(
      (v) => v.status === "awaiting_buyer" && (!shipClass || v.shipClass === shipClass)
    );
    if (readyIdx >= 0) {
      const vesselRec = readyVessels[readyIdx];
      vesselRec.status = "assigned_to_npc";
      vesselRec.orderId = orderId;
      const order = {
        orderId,
        npcId,
        npcName,
        shipClass: vesselRec.shipClass,
        destination,
        status: "launched_ready",
        vessel: vesselRec,
        berth: berthMap.berth_harbor_east_expedition || HARBOR_BERTHS[HARBOR_BERTHS.length - 1],
      };
      npcOrders.set(orderId, order);
      return { ok: true, ...order };
    }

    // 2. Otherwise assign an unreserved slipway to prioritize building this NPC's vessel
    const targetSlip = slipwayControllers.find((s) => (slipwayId ? s.id === slipwayId : s.shipClass === shipClass && !s.reservedOrderId))
      || slipwayControllers.find((s) => !s.reservedOrderId)
      || slipwayControllers[0];

    if (!targetSlip) {
      return { ok: false, reason: "no_slipway_available" };
    }
    targetSlip.reservedOrderId = orderId;
    targetSlip.refreshSign(true);
    const order = {
      orderId,
      npcId,
      npcName,
      slipwayId: targetSlip.id,
      shipClass: targetSlip.shipClass,
      destination,
      status: "building",
      vessel: null,
      berth: berthMap.berth_harbor_east_expedition || HARBOR_BERTHS[HARBOR_BERTHS.length - 1],
    };
    npcOrders.set(orderId, order);
    return { ok: true, ...order };
  }

  /**
   * Dispatches a purchased NPC ship from the Deep Harbor / Shipyard launch point out toward an archipelago destination.
   */
  function dispatchNpcExpeditionShip(orderId, { targetPos = null, onArrived = null } = {}) {
    const order = npcOrders.get(orderId);
    if (!order) return { ok: false, reason: "order_not_found" };
    order.status = "departed";
    if (order.vessel) {
      order.vessel.status = "sailing_expedition";
      order.vessel.destination = targetPos || order.destination || { x: 260, z: 220 };
    }
    if (typeof onArrived === "function") {
      order.onArrived = onArrived;
    }
    return {
      ok: true,
      orderId,
      departureBerth: order.berth,
      vessel: order.vessel,
      destination: order.vessel?.destination || targetPos,
    };
  }

  function getShipyardStatus() {
    return {
      districtId: "shipyard",
      slipways: slipwayControllers.map((c) => c.getSnapshot()),
      readyVessels: readyVessels.map((v) => ({ ...v })),
      activeNpcOrders: Array.from(npcOrders.values()).map((o) => ({
        orderId: o.orderId,
        npcId: o.npcId,
        npcName: o.npcName,
        status: o.status,
        slipwayId: o.slipwayId || o.vessel?.slipwayId || null,
        shipClass: o.shipClass,
      })),
    };
  }

  function onShipLaunched(callback) {
    if (typeof callback !== "function") return () => {};
    launchListeners.add(callback);
    return () => launchListeners.delete(callback);
  }

  // =========================================================================
  // 9. PER-FRAME UPDATE & CLEANUP
  // =========================================================================

  function update(dt, frameContext = {}) {
    if (disposed) return;
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.1);
    elapsedTime += safeDt;
    if (volunteerCooldown > 0) volunteerCooldown = Math.max(0, volunteerCooldown - safeDt);

    // 1. Gentle Mediterranean harbor wave bobbing on all moored vessels
    for (let i = 0; i < animatedBoats.length; i++) {
      const b = animatedBoats[i];
      const t = elapsedTime * 1.45 + b.phase;
      b.holder.position.y = b.baseY + Math.sin(t) * b.ampY;
      b.holder.rotation.z = Math.sin(t * 0.85 + 0.6) * b.ampRoll;
      b.holder.rotation.x = Math.cos(t * 0.72) * b.ampPitch;
    }

    // 2. Beach shell glint & respawn timers
    for (let i = 0; i < shellSpots.length; i++) {
      const sp = shellSpots[i];
      if (sp.collected) {
        sp.respawnTimer -= safeDt;
        if (sp.respawnTimer <= 0) {
          sp.collected = false;
          sp.mesh.visible = true;
        }
      } else if (sp.mesh.userData.glintRing) {
        const pulse = 0.85 + Math.sin(elapsedTime * 3.0 + i) * 0.18;
        sp.mesh.userData.glintRing.scale.setScalar(pulse);
        sp.mesh.userData.glintRing.material.opacity = 0.34 + Math.sin(elapsedTime * 3.0 + i) * 0.2;
      }
    }

    // 3. Dusk/Night warm lantern glow intensity driven by game clock hours
    const hours = typeof frameContext.hours === "number" ? frameContext.hours : 12;
    const nightWeight = hours >= 18.5 || hours <= 6.2 ? 0.92 : (hours >= 17.0 || hours <= 7.4 ? 0.56 : 0.24);
    for (let i = 0; i < lanternGlowSprites.length; i++) {
      const sp = lanternGlowSprites[i];
      sp.material.opacity = nightWeight + Math.sin(elapsedTime * 3.4 + i * 1.3) * 0.06;
    }

    // 4. Advance both working shipyard slipway state machines
    for (let i = 0; i < slipwayControllers.length; i++) {
      slipwayControllers[i].update(safeDt);
    }
  }

  function dispose() {
    disposed = true;
    launchListeners.clear();
    if (root.parent) root.parent.remove(root);
  }

  return {
    id: "harborShipyard",
    group: root,
    colliders,
    occluders,
    walkableSurfaces,
    interactables,
    seats: benchSeats,
    update,
    dispose,
    // Public Wave 3 & QA introspection hooks
    getShipyardStatus,
    requestNpcShipPurchase,
    dispatchNpcExpeditionShip,
    onShipLaunched,
    getHarborBerths: () => HARBOR_BERTHS.map((b) => ({ ...b, position: { ...b.position } })),
    getBeachGatheringSpots: () => beachGatheringSpots.map((s) => ({ ...s })),
    getSpawnSightlineCheck: () => ({
      spawn: { ...CONTINENT_PLAYER_SPAWN },
      districts: [
        CONTINENT_DISTRICT_BY_ID.sunny_beach?.id,
        CONTINENT_DISTRICT_BY_ID.deep_harbor?.id,
        CONTINENT_DISTRICT_BY_ID.shipyard?.id,
      ],
      walkableDeckCount: walkableSurfaces.length,
      colliderCount: colliders.length,
      interactableCount: interactables.length,
    }),
    donateTimberToSlipway: (slipwayId, deltaRatio = 0.45) => {
      const target = slipwayControllers.find((s) => s.id === slipwayId) || slipwayControllers[0];
      return target ? target.advanceProgress(deltaRatio, { triggeredByPlayer: true }) : null;
    },
  };
}

// Self-register into CentralContinentHub slot #1 ("harborShipyard") upon module import!
registerContinentModule("harborShipyard", createHarborShipyardModule);
