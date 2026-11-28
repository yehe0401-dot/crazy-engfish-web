// Vessel Expansion / Shipyard UI (木筏扩建 -> 大轮船进化工坊)

import { S, events } from "../state/gameState.js";
import { VESSEL_STAGES, MATERIAL_LABELS } from "../data/vesselData.js";
import {
  VESSEL_UPGRADE_DEFS,
  ensureVesselUpgrades,
  getVesselUpgradeCost,
  getVesselMaxHp,
  buyVesselUpgrade,
} from "../economy/economy.js";
import { audio } from "../audio/audioManager.js";
import { saveGame } from "../state/saveLoad.js";
import { formatMoney } from "../utils/utils.js";

const $ = (id) => document.getElementById(id);

export class VesselUI {
  constructor(onClose, onUpgraded) {
    this.onClose = onClose;
    this.onUpgraded = onUpgraded;
    this.screen = $("screen-vessel");
    this.content = $("vessel-content");
    this.matBar = $("vessel-mats");
    $("vessel-close").addEventListener("click", () => {
      audio.play("click");
      this.onClose();
    });
  }

  open() {
    this.screen.classList.remove("hidden");
    audio.playNpcVoice("shipwright", 0);
    this.render();
  }

  close() {
    this.screen.classList.add("hidden");
  }

  canAfford(cost) {
    const mats = S.materials || { wood: 0, rope: 0, part: 0 };
    return (
      mats.wood >= cost.wood &&
      mats.rope >= cost.rope &&
      mats.part >= cost.part &&
      S.profile.money >= cost.money
    );
  }

  upgradeTo(stageObj) {
    if (!S.world?.onIsland) {
      audio.play("error");
      events.emit("toast", { msg: "需跳上安全岛后才能建造/升级船只！", kind: "warn" });
      return;
    }
    if (stageObj.stage !== S.vessel.stage + 1) return;
    if (!this.canAfford(stageObj.cost)) {
      audio.play("error");
      events.emit("toast", { msg: "材料或金币不足，继续捕鱼卖鱼并出海打捞物资吧！", kind: "warn" });
      return;
    }
    S.materials.wood -= stageObj.cost.wood;
    S.materials.rope -= stageObj.cost.rope;
    S.materials.part -= stageObj.cost.part;
    S.profile.money -= stageObj.cost.money;
    S.vessel.stage = stageObj.stage;

    audio.play("legendary");
    events.emit("money", { money: S.profile.money, delta: -stageObj.cost.money });
    events.emit("materials");
    events.emit("toast", { msg: `🎉 船只进化成功！【${stageObj.name}】扬帆起航！`, kind: "gold" });
    this.onUpgraded(stageObj.stage);
    saveGame();
    this.render();
  }

  render() {
    const mats = S.materials || { wood: 0, rope: 0, part: 0, barrel: 0, stone: 0 };
    const onIslandNow = Boolean(S.world?.onIsland);
    this.matBar.innerHTML = `
      <span>🪵 浮木 <b>${mats.wood}</b></span>
      <span>🪨 石料 <b>${mats.stone || 0}</b></span>
      <span>🧵 绳索 <b>${mats.rope}</b></span>
      <span>⚙️ 零件 <b>${mats.part}</b></span>
      <span>🛢️ 木桶 <b>${mats.barrel || 0}</b></span>
      <span style="color:var(--gold)">${formatMoney(S.profile.money)}</span>
    `;

    this.content.innerHTML = "";
    const curStage = S.vessel?.stage ?? 0;
    const curObj = VESSEL_STAGES[curStage] || VESSEL_STAGES[0];
    const maxHpNow = getVesselMaxHp(curStage);
    const curHp = Math.round(S.vessel?.hp ?? maxHpNow);

    if (!onIslandNow) {
      const islandWarn = document.createElement("div");
      islandWarn.className = "shop-item locked";
      islandWarn.innerHTML = `<div class="shop-item-info"><div class="shop-item-name">🏝️ 需登上安全岛才能造船、强化改装或使用木桶修船</div><div class="shop-item-blurb">请将船靠在岛屿金色码头，然后跳上码头登岛，海上拾取的木桶与物资只能在岛上进行建造、维修或出售！</div></div>`;
      this.content.appendChild(islandWarn);
    }

    // Infinite Gold-Coin Vessel Upgrades (速度 / 耐久 / 装鱼量 无限升级!)
    const upgState = ensureVesselUpgrades();
    const upgTitle = document.createElement("div");
    upgTitle.className = "bag-sec-title";
    upgTitle.style.margin = "4px 0 8px";
    upgTitle.style.color = "#ffd859";
    upgTitle.textContent = "⚡ 船只无限强化改装（花金币无限升级速度 / 耐久 / 载鱼量，全船型通用继承！）";
    this.content.appendChild(upgTitle);

    for (const def of VESSEL_UPGRADE_DEFS) {
      const lv = upgState[def.key] || 0;
      const cost = getVesselUpgradeCost(def.key);
      const canBuy = onIslandNow && S.profile.money >= cost;
      const row = document.createElement("div");
      row.className = "shop-item";
      row.innerHTML = `
        <div class="shop-item-info">
          <div class="shop-item-name">${def.icon} ${def.name} <span class="tier-badge">Lv.${lv}</span></div>
          <div class="shop-item-blurb">${def.desc}</div>
        </div>
        <div class="shop-item-action"></div>
      `;
      const btn = document.createElement("button");
      btn.className = "btn btn-buy";
      btn.textContent = !onIslandNow ? "需登岛强化" : `强化 ${formatMoney(cost)}`;
      btn.disabled = !canBuy;
      btn.addEventListener("click", () => {
        const res = buyVesselUpgrade(def.key);
        if (res.ok) {
          audio.play("buy");
          events.emit("toast", { msg: `⚡ 【${def.name}】升级至 Lv.${res.level}！`, kind: "gold" });
          this.render();
        }
      });
      row.querySelector(".shop-item-action").appendChild(btn);
      this.content.appendChild(row);
    }

    const stageHead = document.createElement("div");
    stageHead.className = "bag-sec-title";
    stageHead.style.margin = "14px 0 8px";
    stageHead.textContent = "🚢 船型进阶图纸（冲浪板 → 终极蒸汽大邮轮）";
    this.content.appendChild(stageHead);

    // Hull repair banner when damaged (only usable ON a Safe Island, using 1 ocean barrel or 2 wood!)
    if (curHp < maxHpNow) {
      const repairRow = document.createElement("div");
      repairRow.className = "shop-item equipped";
      const hasBarrel = (mats.barrel || 0) >= 1;
      const canRepair = onIslandNow && (hasBarrel || (mats.wood ?? 0) >= 2);
      repairRow.innerHTML = `
        <div class="shop-item-info">
          <div class="shop-item-name">🔧 船体维修 <span class="tier-badge">耐久 ${curHp} / ${maxHpNow}</span></div>
          <div class="shop-item-stats">在安全岛消耗 🛢️ 1 海上木桶（或 🪵 2 浮木），将撞击损耗的船体耐久完全修复！</div>
        </div>
        <div class="shop-item-action"></div>
      `;
      const btn = document.createElement("button");
      btn.className = "btn btn-buy";
      btn.textContent = !onIslandNow ? "需登岛维修" : hasBarrel ? "用木桶修复 (🛢️1)" : "用浮木修复 (🪵2)";
      btn.disabled = !canRepair;
      btn.addEventListener("click", () => {
        if (!S.world?.onIsland) return;
        if ((S.materials?.barrel || 0) >= 1) S.materials.barrel -= 1;
        else if ((S.materials?.wood ?? 0) >= 2) S.materials.wood -= 2;
        else return;
        S.vessel.hp = maxHpNow;
        audio.play("buy");
        events.emit("materials");
        events.emit("toast", { msg: `🔧 船体已在岛上修复至满耐久 (${maxHpNow}/${maxHpNow})！`, kind: "success" });
        saveGame();
        this.render();
      });
      repairRow.querySelector(".shop-item-action").appendChild(btn);
      this.content.appendChild(repairRow);
    }

    for (const v of VESSEL_STAGES) {
      const isCurrent = v.stage === curStage;
      const isBuilt = v.stage < curStage;
      const isNext = v.stage === curStage + 1;
      const afford = this.canAfford(v.cost);

      const costBits = [];
      if (v.cost.wood > 0) costBits.push(`<span class="${mats.wood >= v.cost.wood ? "ok" : "bad"}">${MATERIAL_LABELS.wood.icon}${v.cost.wood}</span>`);
      if (v.cost.rope > 0) costBits.push(`<span class="${mats.rope >= v.cost.rope ? "ok" : "bad"}">${MATERIAL_LABELS.rope.icon}${v.cost.rope}</span>`);
      if (v.cost.part > 0) costBits.push(`<span class="${mats.part >= v.cost.part ? "ok" : "bad"}">${MATERIAL_LABELS.part.icon}${v.cost.part}</span>`);
      if (v.cost.money > 0) costBits.push(`<span class="${S.profile.money >= v.cost.money ? "ok" : "bad"}">${formatMoney(v.cost.money)}</span>`);

      const row = document.createElement("div");
      row.className = `shop-item${isCurrent ? " equipped" : ""}${v.stage > curStage + 1 ? " locked" : ""}`;
      row.innerHTML = `
        <div class="shop-item-info">
          <div class="shop-item-name">
            阶段 ${v.stage + 1} · ${v.name}
            <span class="tier-badge">${v.deckLabel}</span>
          </div>
          <div class="shop-item-stats">
            耐久 <span class="stat-up">${v.maxHp} HP</span> · 航速 <span class="stat-up">${v.speed} m/s</span> · 载鱼量 <span class="stat-up">${v.bagCapacity ?? 10} 条</span> · 船员位 <span class="stat-up">${v.crewSlots ?? 0} 人</span>
          </div>
          <div class="shop-item-blurb">${v.desc}</div>
          ${costBits.length && !isBuilt && !isCurrent ? `<div class="vessel-cost-row">🔨 建造材料与资金：${costBits.join(" · ")}</div>` : ""}
        </div>
        <div class="shop-item-action"></div>
      `;

      const action = row.querySelector(".shop-item-action");
      if (isCurrent) {
        action.innerHTML = `<span class="equipped-tag">当前座驾</span>`;
      } else if (isBuilt) {
        action.innerHTML = `<span class="lock-note" style="color:var(--ok)">✓ 已超越</span>`;
      } else if (isNext) {
        const btn = document.createElement("button");
        btn.className = "btn btn-buy";
        btn.textContent = !onIslandNow ? "需登岛建造" : afford ? "建造并换船" : "材料或金币不足";
        btn.disabled = !onIslandNow || !afford;
        btn.addEventListener("click", () => this.upgradeTo(v));
        action.appendChild(btn);
      } else {
        action.innerHTML = `<span class="lock-note">需先完成上一阶段</span>`;
      }
      this.content.appendChild(row);
    }
  }
}
