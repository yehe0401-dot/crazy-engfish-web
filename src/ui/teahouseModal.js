// Teahouse Information Network Modal (OCEAN_ECOLOGY_V1)
// 4 Tabs: 今日情报 | 我的见闻 | 岛民今日见闻 | 已购买情报
// - Purchase selected active report for exactly 3 eligible ordinary fish (letter shown before confirm)
// - Submit authentic player or resident sightings (deduplicated per ecologyEventId, 98.9%/1.0%/0.1% gift odds)
// - Precious observations allow choosing 1 gift fish OR 1 free precious intel (never both)
// - Purchased intel reopens free and NEVER clears Black Sea chart fog

import { S, events } from "../state/gameState.js";
import { audio } from "../audio/audioManager.js";
import { saveGame } from "../state/saveLoad.js";
import { FISH_BY_ID } from "../data/fishData.js";
import { getBagCapacity, grantTeahouseGiftFish } from "../economy/economy.js";
import { getTeahouseMonsterDirectionRumors, getLastPatrolTime } from "../systems/seaMonsterPatrol.js";
import {
  CREATURE_ECOLOGY_BY_ID,
  OWNER_DIALOGUE,
  ensureOceanEcologyState,
  ensureInventoryItemIds,
  canPayWithFish,
  validateTradeableObservation,
  classifyIntelValue,
  submitObservationToTeahouse,
  purchaseTeahouseReport,
  getSubmissionKey,
} from "../systems/oceanEcology.js";

const SEA_LABELS = { lake: "阳光浅海", coral: "翡翠珊瑚海", storm: "狂风怒涛洋", abyss: "月影无尽渊" };

function fmtTime(ts) {
  const sec = Math.max(0, Math.floor((Date.now() - (ts || Date.now())) / 1000));
  if (sec < 60) return `${sec}秒前`;
  if (sec < 3600) return `${Math.floor(sec / 60)}分钟前`;
  return `${Math.floor(sec / 3600)}小时前`;
}

function dirFromSunlight(pos) {
  const dx = (pos?.x || 0) - 0;
  const dz = (pos?.z || 0) - (-54);
  const ang = Math.atan2(dx, -dz);
  const dirs = ["正北", "东北", "正东", "东南", "正南", "西南", "正西", "西北"];
  const idx = ((Math.round((ang / (Math.PI * 2)) * 8) % 8) + 8) % 8;
  return { dirZh: dirs[idx], distM: Math.round(Math.hypot(dx, dz)) };
}

export class TeahouseModal {
  constructor() {
    this.active = false;
    this.tab = "offers"; // offers | my_logs | resident_logs | purchased
    this.islandId = "harbor_0";
    this.selectedFishIds = new Set();
    this.overlay = this._ensureDom();
  }

  _ensureDom() {
    if (typeof document === "undefined") return null;
    let el = document.getElementById("teahouse-modal");
    if (el) return el;
    el = document.createElement("div");
    el.id = "teahouse-modal";
    el.className = "mfm-overlay hidden";
    el.innerHTML = `
      <div class="mfm-card" style="max-width:560px;width:92vw">
        <div class="mfm-head">
          <h3 id="thm-title">🍵 阳光茶馆 · 海洋情报网</h3>
          <button id="thm-close" class="btn btn-sm" type="button">关闭 (B)</button>
        </div>
        <div id="thm-quote" style="font-size:12px;opacity:.85;margin-bottom:8px;padding:6px 10px;border-radius:8px;background:rgba(255,255,255,.06)"></div>
        <div id="thm-tabs" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px"></div>
        <div id="thm-body" style="max-height:360px;overflow:auto"></div>
      </div>
    `;
    document.body.appendChild(el);
    el.querySelector("#thm-close")?.addEventListener("click", () => this.close());
    el.addEventListener("click", (e) => {
      if (e.target === el) this.close();
    });
    return el;
  }

  open(islandId = "harbor_0", tab = null) {
    if (!this.overlay) return;
    this.islandId = islandId;
    if (tab) this.tab = tab;
    this.active = true;
    this.selectedFishIds.clear();
    this.overlay.classList.remove("hidden");
    this.render();
  }

  close() {
    if (!this.overlay) return;
    this.active = false;
    this.overlay.classList.add("hidden");
  }

  render(feedbackMsg = "") {
    if (!this.overlay) return;
    const now = Date.now();
    const eco = ensureOceanEcologyState(S, now);
    ensureInventoryItemIds(S);

    const quoteEl = this.overlay.querySelector("#thm-quote");
    if (quoteEl) {
      quoteEl.textContent = feedbackMsg || `老板：「${OWNER_DIALOGUE.greeting}」（赠鱼概率：本地普通 98.9% / 进阶 1.0% / 稀有 0.1%）`;
    }

    const tabsEl = this.overlay.querySelector("#thm-tabs");
    const tabs = [
      ["offers", "今日情报"],
      ["my_logs", "我的见闻"],
      ["resident_logs", "岛民今日见闻"],
      ["purchased", "已购买情报"],
    ];
    tabsEl.innerHTML = tabs
      .map(([id, lbl]) => `<button class="btn btn-sm ${this.tab === id ? "btn-primary" : ""}" data-tab="${id}" type="button">${lbl}</button>`)
      .join("");
    tabsEl.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        audio.play("click");
        this.tab = b.dataset.tab;
        this.render();
      });
    });

    const body = this.overlay.querySelector("#thm-body");
    if (this.tab === "offers") this._renderOffers(body, eco, now);
    else if (this.tab === "my_logs") this._renderObservations(body, eco, now, "player");
    else if (this.tab === "resident_logs") this._renderObservations(body, eco, now, "resident");
    else this._renderPurchased(body, eco);
  }

  _renderOffers(body, eco, now) {
    const reports = Object.values(eco.teahouseReports).filter((r) => r.islandId === this.islandId);
    const monsterRumors = getTeahouseMonsterDirectionRumors(getLastPatrolTime() || (now / 1000));
    const monsterRumorHtml = `<div style="margin-bottom:10px;padding:8px 10px;border-radius:8px;background:rgba(56,189,248,.10);border:1px solid rgba(125,211,252,.22)">
      <div style="font-size:12px;font-weight:700;color:#7dd3fc;margin-bottom:4px">🌊 渔民海况闲谈（海怪动向 · 仅报大致方向）</div>
      ${monsterRumors.map((rm) => `<div style="font-size:12px;opacity:.92;line-height:1.45;margin-top:3px">• ${rm.text}</div>`).join("")}
    </div>`;
    const eligibleFish = (S.inventory || []).filter((f) => canPayWithFish(f, FISH_BY_ID));

    const fishPickerHtml = eligibleFish.length < 3
      ? `<div style="font-size:12px;color:#fbbf24;margin-bottom:8px">当前背包可用普通鱼：${eligibleFish.length} / 3 条（冠军鱼、稀有鱼与任务鱼已自动保护）</div>`
      : `<div style="margin-bottom:10px;padding:8px;border-radius:8px;background:rgba(255,255,255,.05)">
          <div style="font-size:12px;margin-bottom:6px">选择 <b>3 条普通鱼</b> 作为情报费（已选 ${this.selectedFishIds.size}/3）：</div>
          <div style="display:flex;flex-wrap:wrap;gap:4px">
            ${eligibleFish.slice(0, 18).map((f) => {
              const sp = FISH_BY_ID[f.speciesId];
              const sel = this.selectedFishIds.has(f.uid);
              const ch = f.letter ? `[${String(f.letter).toUpperCase()}]` : "";
              return `<button type="button" class="btn btn-sm thm-fish-btn ${sel ? "btn-primary" : ""}" data-uid="${f.uid}">${sp?.name || f.speciesId}${ch}</button>`;
            }).join("")}
          </div>
        </div>`;

    if (!reports.length) {
      body.innerHTML = `${monsterRumorHtml}${fishPickerHtml}<p style="opacity:.78;font-size:13px">${OWNER_DIALOGUE.noIntel}</p>`;
    } else {
      const rows = reports.map((r) => {
        const obs = eco.observationRegistry[r.latestObservationId];
        const val = validateTradeableObservation({ observation: obs, world: eco, now });
        const def = CREATURE_ECOLOGY_BY_ID[r.targetId];
        const owned = Boolean(S.oceanObservations?.acquiredIntel?.[r.id]);
        const seaName = SEA_LABELS[def?.seaId] || "未知海域";
        const resLabel = def?.resource?.kind === "fish_school" ? "伴生鱼群" : def?.resource?.kind === "mineral" ? "伴生矿脉" : "海域资源";
        return `
          <div style="padding:8px 10px;border-radius:8px;background:rgba(255,255,255,.05);margin-bottom:8px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <b>${def?.name || r.targetId}</b>
              <span style="font-size:12px;color:${val.valid ? "#34d399" : "#94a3b8"}">${owned ? "已购(免费再看)" : val.valid ? "今日有效" : "已过期"}</span>
            </div>
            <div style="font-size:12px;opacity:.82;margin:4px 0">关联资源：${resLabel} · 大致海域：${seaName} · 最近目击：${fmtTime(r.latestObservedAt)}</div>
            <button type="button" class="btn btn-sm thm-buy-btn ${owned ? "" : "btn-primary"}" data-rid="${r.id}" ${!owned && (!val.valid || this.selectedFishIds.size !== 3) ? "disabled" : ""}>
              ${owned ? "📖 免费查看坐标" : "🐟 支付 3 条普通鱼购买"}
            </button>
          </div>
        `;
      }).join("");
      body.innerHTML = monsterRumorHtml + fishPickerHtml + rows;
    }

    body.querySelectorAll(".thm-fish-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.dataset.uid;
        if (this.selectedFishIds.has(uid)) this.selectedFishIds.delete(uid);
        else if (this.selectedFishIds.size < 3) this.selectedFishIds.add(uid);
        this.render();
      });
    });

    body.querySelectorAll(".thm-buy-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = purchaseTeahouseReport(S, {
          reportId: btn.dataset.rid,
          selectedFishIds: [...this.selectedFishIds],
          islandId: this.islandId,
          now: Date.now(),
        });
        if (res.ok) {
          audio.play("buy");
          this.selectedFishIds.clear();
          events.emit("inventory");
          saveGame();
          this.tab = "purchased";
          this.render(res.alreadyOwned ? "已打开你购买过的情报（免费复查）。" : "✅ 已支付 3 条普通鱼，情报已收录至「已购买情报」（不驱散黑海迷雾）。");
        } else {
          audio.play("error");
          this.render(`⚠️ ${res.message || "无法购买该情报"}`);
        }
      });
    });
  }

  _renderObservations(body, eco, now, sourceType) {
    const list = Object.values(eco.observationRegistry)
      .filter((o) => o.source === sourceType)
      .sort((a, b) => (b.observedAt || 0) - (a.observedAt || 0))
      .slice(0, 20);

    if (!list.length) {
      body.innerHTML = `<p style="opacity:.78;font-size:13px">${sourceType === "player" ? "出海亲眼遇到海怪或稀有鱼群后，会自动记录真实见闻。" : "岛民们出海沿途目击真实海洋生物后会带回见闻。"}</p>`;
      return;
    }

    body.innerHTML = list.map((o) => {
      const def = CREATURE_ECOLOGY_BY_ID[o.targetId];
      const val = validateTradeableObservation({ observation: o, world: eco, now });
      const tier = val.valid ? classifyIntelValue({ observation: o, event: val.event }) : "INVALID";
      const subKey = getSubmissionKey(o);
      const alreadySub = Boolean(S.oceanObservations?.submittedEventIds?.[subKey]);
      const { dirZh, distM } = dirFromSunlight(o.position);
      return `
        <div style="padding:8px 10px;border-radius:8px;background:rgba(255,255,255,.05);margin-bottom:8px">
          <div style="display:flex;justify-content:space-between">
            <b>${def?.name || o.targetId} ${tier === "PRECIOUS" ? "🌟珍贵" : ""}</b>
            <span style="font-size:12px;opacity:.75">${fmtTime(o.observedAt)} · ${dirZh} ${distM}m</span>
          </div>
          <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">
            ${alreadySub
              ? `<span style="font-size:12px;color:#94a3b8">✓ 已提交过同事件（保留历史记录，不重复发奖）</span>`
              : !val.valid
                ? `<span style="font-size:12px;color:#94a3b8">历史见闻（已过今日时效）</span>`
                : `<button type="button" class="btn btn-sm btn-primary thm-sub-btn" data-oid="${o.id}">🐟 提交换 1 条随机赠鱼</button>`}
          </div>
        </div>
      `;
    }).join("");

    body.querySelectorAll(".thm-sub-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = submitObservationToTeahouse(S, {
          observationId: btn.dataset.oid,
          islandId: this.islandId,
          rewardChoice: "RANDOM_FISH",
          now: Date.now(),
          grantGiftFn: (g) => grantTeahouseGiftFish(g, { skipSave: true }),
          maxBagCap: getBagCapacity(),
        });
        if (res.ok) {
          audio.play("catch");
          events.emit("inventory");
          saveGame();
          this.render(`🎁 ${res.message} 获得赠鱼：【${res.gift?.name || res.gift?.speciesId}】`);
        } else {
          audio.play("error");
          saveGame();
          this.render(`⚠️ ${res.message}`);
        }
      });
    });
  }

  _renderPurchased(body, eco) {
    const owned = Object.values(S.oceanObservations?.acquiredIntel || {}).sort((a, b) => (b.acquiredAt || 0) - (a.acquiredAt || 0));
    if (!owned.length) {
      body.innerHTML = `<p style="opacity:.78;font-size:13px">尚未购买任何情报。可在「今日情报」中用 3 条普通鱼交换。</p>`;
      return;
    }
    body.innerHTML = owned.map((it) => {
      const def = CREATURE_ECOLOGY_BY_ID[it.targetId];
      const { dirZh, distM } = dirFromSunlight(it.position);
      return `
        <div style="padding:8px 10px;border-radius:8px;background:rgba(56,189,248,.1);border:1px solid rgba(56,189,248,.28);margin-bottom:8px">
          <div><b>🧭 ${def?.name || it.targetId}</b></div>
          <div style="font-size:12px;margin-top:4px">
            最后目击坐标：(${Math.round(it.position.x)}, ${Math.round(it.position.z)}) · 参考岛屿：阳光岛<br/>
            方向与距离：${dirZh}约 ${distM} 米 · 预计搜索范围：半径 80 米<br/>
            目击时间：${fmtTime(it.observedAt)}（情报仅作航向参考，不直接驱散黑海迷雾）
          </div>
        </div>
      `;
    }).join("");
  }
}
