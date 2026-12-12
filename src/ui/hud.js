// Localized Chinese HUD + Top-Right Safe-Zone Radar Minimap + Key-B Backpack Panel for Hyrule Angler.

import { reefById } from "../data/adventure.js";
import { islandRecipe, checkIslandRecipe } from "../data/islandRecipes.js";
import { LETTERS } from "../data/letters.js";
import { S, events, Phase } from "../state/gameState.js";
import {
  xpToNext,
  getEquipped,
  inventoryValue,
  getBagCapacity,
  getSafeCargoCapacity,
  getCargoOverload,
  getActiveSkin,
  canBoardCrew,
  ensureProfileProgress,
  buyStatPoint,
  STAT_POINT_PRICE,
  STAT_POINT_BATCH_LIMIT,
  isStatPointBatch,
  allocateStatPoint,
  resetStatPoints,
  collectIslandVault,
  getVesselMaxHp,
  getMaxCrewSlots,
} from "../economy/economy.js";
import { FISH_BY_ID, RARITIES } from "../data/fishData.js";
import { GEAR } from "../data/gearData.js";
import {
  VESSEL_STAGES,
  SAFE_ZONES,
  PLAYER_ATTR_DEFS,
  CAPTAIN_ATTRIBUTE_BONUSES,
  CUSTOM_ISLAND_COST,
  getCustomIslandEngineering,
  REEF_STONE_LIMIT,
  ISLAND_REEF,
  hasMatureGuardFish,
  getVoyageZone,
} from "../data/vesselData.js";
import { formatCrewSkillBadges, formatSharedCrewTalents, hireRecruitToShip } from "./crewUI.js";
import { formatMoney, clamp } from "../utils/utils.js";
import { audio } from "../audio/audioManager.js";

const $ = (id) => document.getElementById(id);

const formatBonusNumber = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const readPointAmount = (input) => /^[0-9]{1,3}$/.test(input.value) ? Number(input.value) : 0;

function formatCaptainBonuses(attr, points) {
  const labels = attr.bonuses.map((key) => {
    const { label, rate, unit } = CAPTAIN_ATTRIBUTE_BONUSES[key];
    const total = points * rate * (unit === "%" ? 100 : 1);
    return `${label} +${formatBonusNumber.format(total)}${unit}`;
  });
  if (attr.key === "hull") {
    const damagePercent = 100 / (1 + points * CAPTAIN_ATTRIBUTE_BONUSES.armor.rate);
    labels.push(`受撞礁伤害为基础的 ${formatBonusNumber.format(damagePercent)}%`);
  }
  return labels.join(" · ");
}

const ACTIVE_FISHING_PROMPTS = {
  [Phase.CHARGING]: "松开 <b>E</b> 抛竿 · <b>R</b> 取消",
  [Phase.FLYING]: "鱼钩飞向大海… 按 <b>R</b> 收竿",
  [Phase.WAITING]: "静候鱼儿咬钩… 按 <b>R</b> 收竿",
  [Phase.BITE]: "鱼儿咬钩了！按 <b>E</b> 或左键提竿 · <b>R</b> 收竿",
  [Phase.REELING]: "按住 <b>E / 左键</b> 收线 · <b>R</b> 收竿",
};

const TOUCH_FISHING_PROMPTS = {
  [Phase.CHARGING]: "松开「钓鱼」抛竿 · 点击「收竿」取消",
  [Phase.FLYING]: "鱼钩飞向大海… 点击「收竿」取消",
  [Phase.WAITING]: "静候鱼儿咬钩… 点击「收竿」取消",
  [Phase.BITE]: "鱼儿咬钩了！点击「提竿」起鱼",
  [Phase.REELING]: "按住「收线」按钮拉鱼",
};

export class HUD {
  constructor() {
    this.root = $("hud");
    this.safeBadge = $("hud-safe-badge");
    this.loc = $("hud-loc");
    this.vesselSub = $("hud-vessel");
    this.hpFill = $("hud-hpfill");
    this.hpText = $("hud-hptext");
    this.raidChip = $("hud-raid");
    this.moorTip = $("hud-moor-tip");
    this.camHint = $("hud-cam-hint");
    this._moorTipTimer = null;

    this.dragonBeacon = $("hud-dragon-beacon");

    document.getElementById("bag-tabs").addEventListener("click", (e) => {
      const tab = e.target.closest("[data-bag-tab]");
      if (tab) this.selectBagTab(tab.dataset.bagTab);
    });

    // Backpack (Key B) elements
    this.bagScreen = $("screen-bag");
    this.bagMoney = $("bag-money");
    this.bagLevel = $("bag-level");
    this.bagXpFill = $("bag-xpfill");
    this.bagXpText = $("bag-xptext");
    this.bagVesselInfo = $("bag-vessel-info");
    this.bagAppearance = $("bag-appearance");
    this.bagCrewTalents = $("bag-crew-talents");
    this.bagAttrsBox = $("bag-attrs-box");
    this.bagSafeInfo = $("bag-safe-info");
    this.recruitScreen = $("screen-recruit");
    this.recruitDetail = $("recruit-detail");
    this.bagIslandCtrl = $("bag-island-ctrl");
    this.bagMats = $("bag-mats");
    this.bagRod = $("bag-rod");
    this.bagLine = $("bag-line");
    this.bagFishList = $("bag-fish-list");
    this.bagLetterSummary = $("bag-letter-summary");
    this.bagCatchValue = $("bag-catch-value");
    this.sailBtn = $("btn-sail");
    this.skinBtn = $("btn-skin");

    this.helmWrap = $("helm-wrap");
    this.prompt = $("hud-prompt");
    this.zone = $("hud-zone");
    this.powerWrap = $("power-wrap");
    this.powerFill = $("power-fill");
    this.powerGoal = $("power-goal");
    this.powerLabel = document.querySelector(".power-label");
    this.reelWrap = $("reel-wrap");
    this.fightName = $("fight-name");
    this.fightStars = $("fight-stars");
    this.surgeBanner = $("surge-banner");
    this.tensionFill = $("tension-fill");
    this.progressFill = $("progress-fill");
    this.bite = $("bite-indicator");
    this.bossWrap = $("boss-bar-wrap");
    this.bossTitle = $("boss-bar-title");
    this.bossFill = $("boss-bar-fill");
    this.bossSub = $("boss-bar-sub");
    this.finalBanner = $("final-boss-banner");
    this.toasts = $("toasts");
    this.vignette = $("vignette");
    this.buttons = [$("btn-map"), $("btn-shop"), $("btn-journal"), $("btn-vessel"), $("btn-sail"), $("btn-crew")].filter(Boolean);

    this._sailing = false;
    this._onIsland = false;
    this._lastSafeZone = null;
    this.bindEvents();
  }

  bindEvents() {
    events.on("money", () => this.updateMoney());
    events.on("xp", () => this.updateXp());
    events.on("levelup", ({ level, unlocks }) => {
      this.toast(`垂钓等级提升至 Lv.${level}！`, "gold");
      for (const u of unlocks) this.toast(u, "success");
    });
    events.on("journal:new", () => this.toast("新鱼种已登录海洋鱼类图鉴！", "success"));
    events.on("inventory", () => this.updateBag());
    events.on("materials", () => this.updateMaterials());
    events.on("gear", () => this.updateGear());
    events.on("toast", ({ msg, kind }) => this.toast(msg, kind));
    events.on("phase", ({ to }) => {
      const isTouchUi = Boolean(document.body?.classList?.contains("mobile-touch-on") || document.getElementById("mob-controls")?.classList?.contains("active"));
      const promptHtml = (isTouchUi ? TOUCH_FISHING_PROMPTS[to] : ACTIVE_FISHING_PROMPTS[to]) ?? "";
      this.setPrompt(promptHtml);
      this.prompt?.classList.toggle("urgent", to === Phase.BITE);
      const depthEl = document.getElementById("hud-depth");
      if (depthEl) depthEl.classList.toggle("hidden-during-reel", to === Phase.REELING || to === Phase.CATCH);
      const idleOrBag = to === Phase.IDLE || to === Phase.BAG;
      for (const b of this.buttons) b.disabled = !idleOrBag;
      if (to === Phase.IDLE || to === Phase.BAG) this.setZone(null);
      if (to !== Phase.CHARGING) this.showPower(false);
      if (to !== Phase.REELING) this.showReel(false);
      if (to !== Phase.BITE) this.positionBite(null);
    });
  }

  show() {
    this.root.classList.remove("hidden");
    this.refreshAll();
  }

  hide() {
    this.root.classList.add("hidden");
    this.vignette.classList.remove("tension-danger");
  }

  refreshAll() {
    this.updateMoney();
    this.updateXp();
    this.updateMaterials();
    this.updateGear();
    this.updateBag();
    this.updateLocation();
  }

  updateMaterials() {
    const m = S.materials || { wood: 0, rope: 0, part: 0, barrel: 0, stone: 0 };
    if (this.bagMats) {
      this.bagMats.textContent = `🪵 浮木 ${m.wood} · 🪨 石料 ${m.stone || 0} · 🧵 绳索 ${m.rope} · ⚙️ 零件 ${m.part} · 🛢️ 木桶 ${m.barrel || 0}`;
    }
  }

  updateLocation() {
    this.updateVoyage(S.vessel?.distance ?? 0, S.vessel?.stage ?? 0, Boolean(this._sailing), this._lastSafeZone);
  }

  updateVoyage(distance, stageIdx, sailing, safeZone = null, onIsland = false, curSpeed = 0, atDock = null, nearRock = null) {
    this._sailing = sailing;
    this._onIsland = onIsland;
    this._lastSafeZone = safeZone;
    this._lastDock = atDock;
    this._lastRock = nearRock;
    const z = getVoyageZone(distance);
    const v = VESSEL_STAGES[stageIdx] || VESSEL_STAGES[0];
    const locText = this.inDragonArena ? "深渊龙巢" : `${z.name} · ${Math.round(distance)}m`;
    if (this.loc && this.loc.textContent !== locText) this.loc.textContent = locText;
    if (this.vesselSub) {
      if (onIsland) {
        this.vesselSub.textContent = "🏝️ 已上岛";
      } else if (!sailing && nearRock) {
        this.vesselSub.textContent = "🪨 礁石拴船(长按E钓鱼)";
      } else if (!sailing && safeZone) {
        this.vesselSub.textContent = "⚓ 已拴船 · 跳跃上岸";
      } else if (stageIdx === 0 && sailing && curSpeed > 15.5) {
        this.vesselSub.textContent = `🏄 踏浪 ${Math.round(curSpeed)} m/s`;
      } else {
        this.vesselSub.textContent = v.name;
      }
    }
    if (this.safeBadge) {
      const occ = nearRock?.occupiedBy;
      const touch = document.body.classList.contains("mobile-ui");
      if (this.inDragonArena) {
        this.safeBadge.textContent = "🐉 恶龙战场";
        this.safeBadge.className = "safe-badge danger";
      } else if (!onIsland && safeZone?.isCustom) {
        this.safeBadge.textContent = hasMatureGuardFish(safeZone) ? "🐟 善鱼护港"
          : safeZone.breakwater ? "🪨 围礁港湾" : "⚓ 开拓前哨";
        this.safeBadge.className = "safe-badge safe";
      } else if (onIsland && safeZone) {
        this.safeBadge.textContent = safeZone.id === "harbor_0" ? "🏝️ 出生岛 · 岸边可钓鱼"
          : safeZone.isCustom ? "🏰 我的自建安全岛" : "🏝️ 安全岛(卖鱼/换装/雇员)";
        this.safeBadge.className = "safe-badge safe";
      } else if (occ) {
        this.safeBadge.textContent = `🚫 礁石被占(${occ.catches}/${occ.capacity})`;
        this.safeBadge.className = "safe-badge danger";
      } else if (!sailing && nearRock) {
        this.safeBadge.textContent = nearRock.label + " · " + (touch ? "已拴船" : "长按 E 钓鱼");
        this.safeBadge.className = "safe-badge safe";
      } else if (nearRock) {
        this.safeBadge.textContent = touch ? "🪨 靠近礁石" : "🪨 靠近礁石(F拴船钓鱼)";
        this.safeBadge.className = "safe-badge safe";
      } else if (!sailing && safeZone) {
        this.safeBadge.textContent = touch ? "⚓ 已拴船" : "⚓ 已拴船 · 空格上岸";
        this.safeBadge.className = "safe-badge safe";
      } else if (atDock) {
        this.safeBadge.textContent = touch ? "⚓ 已靠码头" : "⚓ 码头旁 · F 拴船 / 空格跳";
        this.safeBadge.className = "safe-badge safe";
      } else if (safeZone) {
        this.safeBadge.textContent = "⚓ 安全湾(不可钓鱼)";
        this.safeBadge.className = "safe-badge safe";
      } else {
        this.safeBadge.textContent = "🌊 危险海域";
        this.safeBadge.className = "safe-badge danger";
      }
    }
    if (this.camHint) {
      this.camHint.textContent = sailing
        ? "🖱️ 右键环顾 · 空格跳跃 · Shift 冲刺"
        : nearRock
          ? (nearRock.tutorial ? "🎣 长按 E 抛竿 · R 收竿" : "🎣 长按 E 抛竿 · R 收竿 · Q 采石")
          : onIsland && safeZone?.id === "harbor_0"
            ? "🌊 按 G 下水/下潜 · 空格跳跃 · E 钓鱼"
            : "🌊 按 G 下水/下潜 · 空格跳跃";
    }
    const touchControls = document.body.classList.contains("mobile-ui");
    if (this.sailBtn) {
      if (touchControls) {
        this.sailBtn.textContent = sailing ? "⚓ 拴船" : "⛵ 解缆出航";
      } else if (!sailing) {
        this.sailBtn.textContent = "⛵ 解缆出航 (F)";
      } else if (atDock) {
        this.sailBtn.textContent = `⚓ 在【${atDock.name}】码头拴船 (F)`;
      } else if (nearRock) {
        this.sailBtn.textContent = "🪨 在海礁石头旁拴船钓鱼 (F)";
      } else {
        this.sailBtn.textContent = "⚓ 靠码头(登岛)或靠青环海礁(钓鱼)按 F 拴船";
      }
    }
    if (this.skinBtn) {
      this.skinBtn.disabled = false;
      this.skinBtn.textContent = `🐾 切换外观 (${getActiveSkin().name.replace("（精模）", "")})`;
    }
  }

  updateWaterTravel(swimming, onIsland, moored) {
    if (swimming) {
      if (this.vesselSub) this.vesselSub.textContent = "🏊 游泳中";
      if (this.camHint) this.camHint.textContent = "往船边或岸边游动即可爬上去";
    } else if (onIsland && this.vesselSub) {
      this.vesselSub.textContent = moored ? "🏝️ 岛上 · 船已拴住" : "🏝️ 岛上 · 船在漂流";
    }
  }

  showMoorTip(msg, durationMs = 2600) {
    if (!this.moorTip) return;
    this.moorTip.textContent = msg;
    this.moorTip.classList.remove("hidden");
    clearTimeout(this._moorTipTimer);
    this._moorTipTimer = setTimeout(() => {
      this.moorTip?.classList.add("hidden");
    }, durationMs);
  }

  updateMoney() {
    if (this.bagMoney) this.bagMoney.textContent = formatMoney(S.profile.money);
  }

  updateXp() {
    const next = xpToNext(S.profile.level);
    if (this.bagLevel) this.bagLevel.textContent = `Lv ${S.profile.level}`;
    if (this.bagXpFill) this.bagXpFill.style.width = `${clamp((S.profile.xp / next) * 100, 0, 100)}%`;
    if (this.bagXpText) this.bagXpText.textContent = `${S.profile.xp} / ${next} XP`;
  }

  updateGear() {
    const eq = getEquipped();
    if (this.bagRod) this.bagRod.querySelector(".gear-name").textContent = eq.rod.name;
    if (this.bagLine) this.bagLine.querySelector(".gear-name").textContent = `${eq.line.name}（最深 ${eq.line.maxDepthM}m）`;
  }

  updateBag() {
    if (!this.bagFishList) return;
    const inv = S.inventory || [];
    const counts = new Map();
    for (const fish of inv) {
      if (/^[a-z]$/.test(fish.letter ?? "")) counts.set(fish.letter, (counts.get(fish.letter) ?? 0) + 1);
    }
    const owned = [...counts].sort().map(([letter, count]) => letter.toUpperCase() + " ×" + count).join(" · ");
    this.bagLetterSummary.replaceChildren();
    const summary = document.createElement("p");
    summary.textContent = owned ? "鱼篓字母 · " + owned : "鱼篓暂无已记录的字母";
    this.bagLetterSummary.append(summary);
    const sources = Object.entries(S.reefLetterFish).filter(([, entry]) => Object.values(entry.counts).some(count => count > 0));
    if (sources.length) {
      const list = document.createElement("details");
      const title = document.createElement("summary");
      title.textContent = "按礁石查看任务字母";
      list.append(title);
      for (const [id, entry] of sources) {
        const row = document.createElement("p");
        const amounts = Object.entries(entry.counts).filter(([, amount]) => amount > 0).sort()
          .map(([letter, amount]) => letter.toUpperCase() + " ×" + amount).join(" · ");
        row.textContent = (reefById(id)?.name ?? "外海礁 " + id.replace("reef:", "")) + " · " + amounts;
        list.append(row);
      }
      this.bagLetterSummary.append(list);
    }
    this.bagCatchValue.textContent = inv.length ? formatMoney(inventoryValue()) + " · 渔货商店出售" : "";
    if (!inv.length) {
      this.bagFishList.innerHTML = `<div style="padding:8px 2px;opacity:.7">鱼篓空空如也 — 出海靠近青色光环的【海礁石头】按 F 拴船即可第一人称钓鱼，回安全岛卖鱼！</div>`;
      return;
    }
    this.bagFishList.innerHTML = inv
      .map((f) => {
        const sp = FISH_BY_ID[f.speciesId];
        const name = sp?.name || f.name || "海洋鱼";
        const rar = RARITIES[sp?.rarity || f.rarity] || RARITIES.common;
        const pct = f.sharePct ?? 50;
        const tag = f.crewName ? ` <span style="opacity:.75;font-size:.74rem">[船员${pct}%分成]</span>` : "";
        const letter = /^[a-z]$/.test(f.letter ?? "") ? ` <b class="bag-fish-letter">${f.letter.toUpperCase()}</b>` : "";
        return `<div class="bag-fish-item">
          <span><b style="color:${rar.color}">${name}</b>${letter}${tag} · ${f.sizeCm}cm · ${f.weightKg}kg</span>
          <span class="bag-fish-val">${formatMoney(f.value)}</span>
        </div>`;
      })
      .join("");
  }

  showRecruit(recruit, onHire, onDuel = null) {
    const rod = GEAR.rods[recruit.rodIdx] || GEAR.rods[0];
    const line = GEAR.lines[recruit.lineIdx] || GEAR.lines[0];
    const capacity = getMaxCrewSlots(S.vessel.stage, [...(S.crew || []), recruit]);
    const crewCount = (S.crew || []).length;
    const canBoard = canBoardCrew(recruit);
    const canHire = canBoard && S.profile.money >= recruit.cost;
    const hireLabel = !canBoard ? "船员席位不足" : canHire
      ? "雇佣 " + formatMoney(recruit.cost)
      : "金币不足 · " + formatMoney(recruit.cost);

    this.recruitDetail.innerHTML = `
      <div class="recruit-name">${recruit.name} <span class="tier-badge">Lv.${recruit.level}</span></div>
      <dl class="recruit-stats">
        <div><dt>分成</dt><dd>${recruit.sharePct}%</dd></div>
        <div><dt>钓速</dt><dd>${recruit.speedPct}%</dd></div>
        <div><dt>幸运</dt><dd>+${recruit.luckPct}%</dd></div>
        <div><dt>登船后席位</dt><dd>${crewCount + 1}/${capacity}</dd></div>
      </dl>
      <p class="bag-info-line">${rod.name} · ${line.name}（${line.maxDepthM}m）</p>
      <div class="recruit-skills">${formatCrewSkillBadges(recruit.skills)}</div>
      <button id="recruit-hire" class="btn btn-buy" type="button" ${canHire ? "" : "disabled"}>${hireLabel}</button>
      ${onDuel ? `<button id="recruit-duel" class="btn btn-primary" type="button" style="width:100%;margin-top:8px">🎣 发起钓鱼 PK</button>` : ""}
    `;
    this.recruitDetail.querySelector("#recruit-hire").addEventListener("click", () => {
      hireRecruitToShip(recruit, onHire);
    });
    if (onDuel) {
      this.recruitDetail.querySelector("#recruit-duel")?.addEventListener("click", () => onDuel());
    }
    this.recruitScreen.classList.remove("hidden");
  }

  hideRecruit() {
    this.recruitScreen.classList.add("hidden");
    this.recruitDetail.replaceChildren();
  }

  selectBagTab(name) {
    const grid = this.bagScreen.querySelector(".bag-grid");
    grid.dataset.bagView = name;
    grid.scrollTop = 0;
    for (const button of this.bagScreen.querySelectorAll("[data-bag-tab]")) {
      button.setAttribute("aria-pressed", String(button.dataset.bagTab === name));
    }
  }

  /** Renders the backpack and any available island actions. */
  renderBag(safeZone, isSailing, onIsland = false, nearRock = null, islandHooks = null) {
    this.updateMoney();
    this.updateXp();
    this.updateMaterials();
    this.updateGear();
    this.updateBag();
    const st = VESSEL_STAGES[S.vessel?.stage ?? 0] || VESSEL_STAGES[0];
    const maxHp = getVesselMaxHp();
    const hp = Math.round(S.vessel?.hp ?? maxHp);
    const cap = getBagCapacity();
    if (this.bagVesselInfo) {
      const crewN = (S.crew || []).length;
      const maxCrew = getMaxCrewSlots();
      const bagN = (S.inventory || []).length;
      const titleBadge = S.boss?.finalCleared ? "👑 弑龙海皇 · " : S.boss?.ramDefeated ? "🐉 屠龙勇士 · " : "";
      const safeCap = getSafeCargoCapacity();
      const overload = getCargoOverload();
      const overloadText = overload > 0 ? `（⚠️ 超载 +${overload}）` : "";
      this.bagVesselInfo.textContent = `${titleBadge}座驾：${st.name} · 耐久 ${hp}/${maxHp} · 安全载货 ${bagN}/${safeCap}条${overloadText} · 船员 ${crewN}/${maxCrew}人`;
    }
    if (this.bagAppearance) {
      this.bagAppearance.textContent = `🐾 外观：${getActiveSkin().name}`;
    }
    if (this.bagCrewTalents) {
      const talents = formatSharedCrewTalents(S.crew || []);
      const crewSlotsAvail = Math.max(0, (st.fishingSlots ?? 1));
      const canCrewRound = (S.crew || []).length > 0 && (crewSlotsAvail >= 2 || st.openSeaFishing);
      this.bagCrewTalents.innerHTML = `${talents ? `全船共享天赋 · ${talents}` : "暂无在船船员天赋"}${canCrewRound ? ' <button id="bag-crew-round-btn" class="btn btn-sm" type="button" style="margin-left:6px">🎣 仅船员下竿</button>' : ""}`;
      document.getElementById("bag-crew-round-btn")?.addEventListener("click", () => {
        if (islandHooks?.onStartCrewRound?.()) {
          document.getElementById("screen-bag")?.classList.add("hidden");
          islandHooks?.onCloseBag?.();
        }
      });
    }
    if (this.bagAttrsBox) {
      ensureProfileProgress();
      const pts = S.profile.statPoints || 0;
      const attrs = S.profile.attrs || {};
      const totalSpent = Object.values(attrs).reduce((a, b) => a + (b || 0), 0);
      this.bagAttrsBox.innerHTML = `
        <div class="bag-sec-head">
          <span class="bag-sec-title">📈 船长属性</span>
          <span style="font-size:.82rem;font-weight:800;color:${pts > 0 ? "#ffd859" : "#9db5c7"}">可用属性点：${pts}</span>
        </div>
        <div class="bag-sec-head">
          <form class="attr-amount-form" id="buy-stat-form">
            <input class="attr-amount" id="buy-stat-amount" type="text" inputmode="numeric" maxlength="3" value="1" aria-label="购买点数" />
            <button id="btn-buy-stat-point" class="btn btn-buy btn-sm" type="submit"></button>
          </form>
          <button id="btn-reset-attrs" class="btn btn-sm" type="button" ${totalSpent > 0 ? "" : "disabled"}>🔄 洗点重置</button>
        </div>
        <p class="attr-note">单次 1–${STAT_POINT_BATCH_LIMIT} 点。下方仅显示属性点加成，抗浪和抗撞强度按点数累加后折算。</p>
        <div class="attr-list">
          ${PLAYER_ATTR_DEFS.map((attr) => `
            <div class="attr-row" data-attr-row="${attr.key}">
              <div class="attr-details">
                <div><b>${attr.icon} ${attr.name}</b> <span class="attr-level">Lv.${attrs[attr.key]}</span></div>
                <div class="attr-total">累计 · ${formatCaptainBonuses(attr, attrs[attr.key])}</div>
                <div class="attr-preview"></div>
              </div>
              <form class="attr-amount-form">
                <input class="attr-amount" type="text" inputmode="numeric" maxlength="3" value="1" aria-label="${attr.name}加点数量" />
                <button class="btn btn-buy btn-sm attr-plus-btn" type="submit" data-attr="${attr.key}"></button>
              </form>
            </div>`).join("")}
        </div>
      `;
      const render = () => this.renderBag(safeZone, isSailing, onIsland, nearRock, islandHooks);
      const buyForm = this.bagAttrsBox.querySelector("#buy-stat-form");
      const buyInput = buyForm.querySelector("input");
      const buyButton = buyForm.querySelector("button");
      const updatePurchase = () => {
        const amount = readPointAmount(buyInput);
        const valid = isStatPointBatch(amount);
        const cost = amount * STAT_POINT_PRICE;
        buyButton.textContent = valid ? `购买 ${amount} 点 · ${formatMoney(cost)}` : "输入 1–999 点";
        buyButton.disabled = !valid || S.profile.money < cost;
      };
      buyInput.addEventListener("input", updatePurchase);
      updatePurchase();
      buyForm.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!buyStatPoint(readPointAmount(buyInput))) return;
        audio.play("buy");
        render();
      });
      for (const attr of PLAYER_ATTR_DEFS) {
        const row = this.bagAttrsBox.querySelector(`[data-attr-row="${attr.key}"]`);
        const form = row.querySelector("form");
        const input = form.querySelector("input");
        const button = form.querySelector("button");
        const preview = row.querySelector(".attr-preview");
        const update = () => {
          const amount = readPointAmount(input);
          const valid = isStatPointBatch(amount);
          const next = attrs[attr.key] + amount;
          button.textContent = valid ? `加 ${amount} 点` : "加点";
          button.disabled = !valid || amount > pts;
          preview.textContent = valid
            ? `加点后 Lv.${next} · ${formatCaptainBonuses(attr, next)}${amount > pts ? "（点数不足）" : ""}`
            : "请输入 1–999 的整数";
        };
        input.addEventListener("input", update);
        update();
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          if (allocateStatPoint(attr.key, readPointAmount(input))) render();
        });
      }
      this.bagAttrsBox.querySelector("#btn-reset-attrs").addEventListener("click", () => {
        if (resetStatPoints() > 0) {
          this.toast("🔄 已免费重置全部属性点，可重新自由加点！", "info");
          this.renderBag(safeZone, isSailing, onIsland, nearRock, islandHooks);
        }
      });
    }
    if (this.bagSafeInfo) {
      if (onIsland && safeZone) {
        this.bagSafeInfo.textContent = `当前位置：【${safeZone.name}】安全岛（${safeZone.id === "harbor_0" ? "岸边可钓鱼 · " : ""}可卖鱼/造船/雇佣船员）`;
      } else if (nearRock) {
        this.bagSafeInfo.textContent = `当前位置：海礁石头钓点（${isSailing ? "按 F 拴船即可钓鱼" : "已拴船 · 长按 E 进入第一人称钓鱼"}）`;
      } else if (safeZone) {
        this.bagSafeInfo.textContent = `当前位置：【${safeZone.name}】避风湾（${isSailing ? "靠码头按 F 拴船" : "已拴船 · 跳上岸后卖鱼或换装"}）`;
      } else {
        const z = getVoyageZone(S.vessel?.distance ?? 0);
        this.bagSafeInfo.textContent = `当前位置：${z.name}（航程 ${Math.round(S.vessel?.distance ?? 0)}m · 找青环海礁拴船钓鱼，或找绿岛登岛补给）`;
      }
    }

    // Custom Safe Island Builder (when moored at a Sea Rock) OR Owner Vault Panel (when on a Custom Safe Island)!
    if (this.bagIslandCtrl) {
      if (!isSailing && nearRock && !nearRock.tutorial && !nearRock.occupiedBy) {
        const mats = S.materials || { wood: 0, stone: 0, rope: 0 };
        const recipe = islandRecipe(nearRock.reefProfile);
        const status = checkIslandRecipe(S, recipe);
        const canBuild = status?.ready;
        const buildHint = !recipe ? "固定渔场，可钓鱼和采石。"
          : !status.allowed ? "先完成岛主的委托。"
          : recipe.word + " 岛 · " + status.lines.map(part => part.letter.toUpperCase() + (part.ready ? "✓" : " 未备")).join(" / ")
            + "。按 M 查看指定鱼种和产地。";
        this.bagIslandCtrl.classList.remove("hidden");
        this.bagIslandCtrl.innerHTML = `
          <div class="bag-sec-head">
            <span class="bag-sec-title" style="color:#ffd859">${nearRock.label} · 采石与建岛</span>
            <button id="bag-mine-stone-btn" class="btn btn-sm" ${nearRock.depleted ? "disabled" : ""}>⛏️ 采集海礁石料 (Q)</button>
          </div>
          <div class="bag-info-line">${buildHint}${nearRock.depleted ? " 礁石已采尽。" : ""}</div>
          <div class="bag-info-line">礁石剩余 ${Math.max(0, REEF_STONE_LIMIT - (S.reefStoneMined[nearRock.reefProfile?.id] ?? 0))} / ${REEF_STONE_LIMIT} 石料</div>
          ${recipe ? `<div class="bag-info-line">石料 ${mats.stone || 0} / ${recipe.stone}</div>` : ""}
          <div style="margin-top:8px;text-align:right">
            ${recipe ? `<button id="bag-build-island-btn" class="btn btn-buy btn-sm" ${canBuild ? "" : "disabled"}>打下基岩并建岛</button>` : ""}
          </div>
        `;
        document.getElementById("bag-mine-stone-btn")?.addEventListener("click", () => {
          islandHooks?.onMineStone?.();
          this.renderBag(safeZone, isSailing, onIsland, nearRock, islandHooks);
        });
        document.getElementById("bag-build-island-btn")?.addEventListener("click", () => {
          islandHooks?.onBuildIsland?.(nearRock);
        });
      } else if (onIsland && safeZone?.isCustom) {
        const stCount = (safeZone.stationedCrew || []).length;
        const vault = Math.floor(safeZone.vaultMoney || 0);
        const mature = hasMatureGuardFish(safeZone);
        const plan = getCustomIslandEngineering(safeZone);
        const reefStatus = !safeZone.breakwater ? "未筑围礁，有恶鱼袭击 · 基岩耐久 " + (safeZone.siege?.integrity ?? 100) + "/100"
          : !safeZone.guardFryReadyAt ? "围礁已削弱入港的风浪"
          : mature ? "善鱼群已长成，沿围礁驱赶小型恶鱼、拖慢巨鱼"
          : "善鱼苗正在围礁底部生长，约 20 秒后开始巡游";
        this.bagIslandCtrl.classList.remove("hidden");
        this.bagIslandCtrl.innerHTML = `
          <div class="bag-sec-head">
            <span class="bag-sec-title" style="color:#ffd859">🏰 我的自建安全岛：${safeZone.name}</span>
            <span style="color:#62f5a8;font-size:.82rem">驻岛船员 ${stCount}/${CUSTOM_ISLAND_COST.maxStationedCrew}</span>
          </div>
          <div class="bag-info-line">${reefStatus} · 设计浪峰以上留有余量</div>
          ${!safeZone.breakwater && safeZone.siege?.remaining > 0 ? '<div class="bag-info-line">当前袭击还有 ' + safeZone.siege.remaining + ' 条恶鱼</div>' : ""}
          ${safeZone.siege?.integrity === 0 ? '<div class="bag-info-line">基岩受损，驻岛产出暂停。筑围礁可恢复。</div>' : ""}
          <div class="bag-sec-head" style="flex-wrap:wrap;gap:6px">
            ${safeZone.breakwater ? "" : `<button id="bag-build-breakwater" class="btn btn-buy btn-sm" ${(S.materials.stone || 0) < plan.breakwaterCost ? "disabled" : ""}>筑围礁 · ${plan.breakwaterCost} 石料</button>`}
            ${safeZone.breakwater && !safeZone.guardFryReadyAt ? `<button id="bag-stock-fry" class="btn btn-buy btn-sm" ${S.profile.money < ISLAND_REEF.fryPrice ? "disabled" : ""}>投放善鱼苗 · ${ISLAND_REEF.fryPrice} 金币</button>` : ""}
            ${safeZone.bedrockProtected ? "" : `<button id="bag-build-bedrock" class="btn btn-buy btn-sm" ${((S.materials.bedrock || 0) >= 1 || (S.materials.stone || 0) >= 12) ? "" : "disabled"}>🛡️ 加固基岩 · 1基岩/12石</button>`}
            ${safeZone.lighthouseBuilt ? "" : `<button id="bag-build-lighthouse" class="btn btn-buy btn-sm" ${(S.materials.stone || 0) >= 10 ? "" : "disabled"}>🗼 建灯塔驱雾 · 10 石料</button>`}
            <button id="bag-harvest-crops" class="btn btn-buy btn-sm">🍎 收获作物创收</button>
            <button id="bag-start-island-tour" class="btn btn-buy btn-sm">🧭 指定岛主并开启导览</button>
            <button id="bag-open-illumination" class="btn btn-buy btn-sm">✨ 万物点亮</button>
          </div>
          <div class="bag-info-line">驻岛船员持续钓鱼为岛主创收，且外来访客钓鱼船靠泊时也会上缴靠泊分成！按 <b>H</b> 可派驻或召回船员。</div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
            <span style="font-weight:700;color:#ffd859">岛主金库：${formatMoney(vault)}</span>
            <button id="bag-claim-vault-btn" class="btn btn-buy btn-sm" ${vault > 0 ? "" : "disabled"}>💰 领取岛主收益</button>
          </div>
        `;
        for (const [button, action] of [["bag-build-breakwater", "breakwater"], ["bag-stock-fry", "fry"], ["bag-build-bedrock", "bedrock"], ["bag-build-lighthouse", "lighthouse"], ["bag-harvest-crops", "harvest_crops"], ["bag-start-island-tour", "start_tour"], ["bag-open-illumination", "open_illumination"]]) {
          document.getElementById(button)?.addEventListener("click", () => {
            islandHooks?.onImproveIsland?.(safeZone, action);
            this.renderBag(safeZone, isSailing, onIsland, nearRock, islandHooks);
          });
        }
        document.getElementById("bag-claim-vault-btn")?.addEventListener("click", () => {
          const got = collectIslandVault(safeZone);
          if (got > 0) {
            events.emit("toast", { msg: `💰 已领取【${safeZone.name}】岛主收益 ${formatMoney(got)}！`, kind: "gold" });
            this.renderBag(safeZone, isSailing, onIsland, nearRock, islandHooks);
          }
        });
      } else {
        this.bagIslandCtrl.classList.add("hidden");
        this.bagIslandCtrl.innerHTML = "";
      }
    }

    this.updateVoyage(S.vessel?.distance ?? 0, S.vessel?.stage ?? 0, isSailing, safeZone, onIsland, 0, this._lastDock, nearRock);
  }

  /** Draws the live circular Zelda Sheikah Radar Minimap in the top-right corner! */
  updateDragonBeacon(x, z, dragon, inArena) {
    const show = dragon && !S.boss?.ramDefeated && (inArena || Math.hypot(x, z) >= 1500);
    this.dragonBeacon.classList.toggle("hidden", !show);
    if (!show) return;
    const dx = dragon.x - x;
    const dz = dragon.z - z;
    const distance = Math.hypot(dx, dz);
    const directions = ["东", "东南", "南", "西南", "西", "西北", "北", "东北"];
    const direction = directions[(Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) + 8) % 8];
    const range = distance >= 1000 ? (distance / 1000).toFixed(1) + " km" : Math.round(distance) + " m";
    const label = (inArena ? "🐉 恶龙" : "🐉 龙巢入口") + " · " + direction + " · " + range;
    if (this.dragonBeacon.textContent !== label) this.dragonBeacon.textContent = label;
  }

  updateHelm(visible) {
    if (this.helmWrap) this.helmWrap.classList.add("hidden");
    this.root.classList.toggle("sailing-clean", Boolean(visible));
    if (visible && this.toasts.children.length) this.toasts.innerHTML = "";
  }

  updateHullHp(hp, maxHp) {
    if (!this.hpFill || !this.hpText) return;
    const cur = Math.max(0, Math.round(hp));
    const max = Math.max(1, Math.round(maxHp));
    const pct = clamp((cur / max) * 100, 0, 100);
    this.hpFill.style.width = `${pct}%`;
    this.hpFill.classList.toggle("low", pct <= 35);
    this.hpText.textContent = `${cur}/${max}`;
  }

  updateNightRaid(showRaid, count, charging, threat, attractedCount) {
    if (!this.raidChip) return;
    const visible = showRaid && count > 0 && threat;
    this.raidChip.classList.toggle("hidden", !visible);
    if (!visible) return;
    this.raidChip.classList.toggle("incoming", charging);
    const overflow = attractedCount > 12 ? ` · 吸引 ${attractedCount} 条，分批追击` : "";
    const label = `🦈 附近 ${count} 条恶鱼 · ${threat.name}${charging ? "冲锋中" : ""}${overflow}`;
    if (this.raidChip.textContent !== label) this.raidChip.textContent = label;
  }

  updateStability() {}

  setClock() {}

  setPrompt(html) {
    if (!this.prompt) return;
    const next = html || "";
    if (this._lastPromptHtml === next) return;
    this._lastPromptHtml = next;
    this.prompt.innerHTML = next;
    this.prompt.classList.toggle("hidden", !next);
  }

  setZone(text) {
    if (!this.zone) return;
    if (!text) {
      this.zone.classList.add("hidden");
    } else {
      this.zone.textContent = text;
      this.zone.classList.remove("hidden");
    }
  }

  showPower(visible) {
    this.powerWrap.classList.toggle("hidden", !visible);
  }

  setPower({ ratio, distance, depth, index, goal, layerLabel, layerColor, powerRatio }) {
    const fillRatio = typeof powerRatio === "number" ? powerRatio : ratio;
    this.powerFill.style.width = (fillRatio * 100) + "%";
    if (layerColor) {
      this.powerFill.style.background = layerColor;
    }
    if (goal !== this.meterGoal) {
      const goalIndex = goal ? LETTERS.indexOf(goal) : -1;
      this.powerGoal.classList.toggle("hidden", goalIndex < 0);
      if (goalIndex >= 0) this.powerGoal.style.left = (goalIndex / LETTERS.length * 100) + "%";
      this.meterGoal = goal;
    }
    const layerTag = layerLabel ? ` · 【${layerLabel}】` : "";
    const text = LETTERS[index].toUpperCase() + layerTag + " · 抛钩 " + Math.round(distance) + " 米 · 下潜 " + depth + " 米";
    if (this.powerLabel.textContent !== text) this.powerLabel.textContent = text;
  }

  updateBossBar({ show = false, title = "", sub = "", ratio = 1, kind = "boss" } = {}) {
    if (!this.bossWrap) return;
    this.bossWrap.classList.toggle("hidden", !show);
    if (!show) return;
    this.bossWrap.classList.toggle("escape", kind === "escape");
    if (this.bossTitle) this.bossTitle.textContent = title;
    if (this.bossSub) this.bossSub.textContent = sub;
    if (this.bossFill) this.bossFill.style.width = `${clamp(ratio * 100, 0, 100)}%`;
  }

  showFinalBossBanner(show, alreadyCleared = false) {
    if (!this.finalBanner) return;
    this.finalBanner.classList.toggle("hidden", !show);
    const btn = document.getElementById("btn-start-final-boss");
    if (btn) {
      const title = alreadyCleared ? "🔁 重温最终关卡：垂钓恶龙" : "⚔️ 开启最终关卡：垂钓恶龙";
      btn.textContent = document.body.classList.contains("mobile-ui") ? title : `${title} (K)`;
    }
  }

  showReel(visible, fish = null) {
    this.reelWrap.classList.toggle("hidden", !visible);
    this.reelWrap.classList.toggle("dragon-boss", Boolean(visible && fish?.isDragonBoss));
    if (visible && fish) {
      this.fightName.textContent = fish.isDragonBoss
        ? "🐉 最终关卡【第一阶段】· 超长拉锯垂钓深渊恶龙！"
        : "水下传来强烈拉力…";
      const stars = Math.min(6, Math.max(1, fish.stars || Math.round((fish.fight?.difficulty || 4) / 2)));
      this.fightStars.textContent = "★".repeat(stars) + "☆".repeat(Math.max(0, 5 - stars));
      this.surgeBanner.classList.add("hidden");
      this.tensionFill.style.width = "16%";
      this.progressFill.style.width = "10%";
    }
    if (!visible) this.vignette.classList.remove("tension-danger");
  }

  updateFight({ tension, progress, surge, landing }) {
    if (landing) {
      this.reelWrap.classList.add("hidden");
      this.vignette.classList.remove("tension-danger");
      this.setPrompt("拉上来了！");
      return;
    }
    this.tensionFill.style.width = `${tension}%`;
    this.progressFill.style.width = `${progress}%`;
    this.vignette.classList.toggle("tension-danger", tension > 75);
    if (surge === "telegraph") {
      this.surgeBanner.textContent = "鱼儿即将暴走… 准备松手！";
      this.surgeBanner.classList.remove("hidden");
      this.surgeBanner.classList.add("telegraph");
    } else if (surge === "active") {
      this.surgeBanner.textContent = "暴走冲刺 — 立即松开收线！";
      this.surgeBanner.classList.remove("hidden", "telegraph");
    } else {
      this.surgeBanner.classList.add("hidden");
    }
  }

  positionBite(screenPos) {
    if (!screenPos) {
      this.bite.classList.add("hidden");
      return;
    }
    this.bite.classList.remove("hidden");
    this.bite.style.left = `${screenPos.x}px`;
    this.bite.style.top = `${screenPos.y}px`;
  }

  toast(msg, kind = "info") {
    if (this._sailing) return;
    const el = document.createElement("div");
    el.className = `toast${kind && kind !== "info" ? ` toast-${kind}` : ""}`;
    el.textContent = msg;
    this.toasts.appendChild(el);
    setTimeout(() => el.remove(), 2600);
    while (this.toasts.children.length > 2) this.toasts.firstChild.remove();
  }

  shake() {
    const app = document.getElementById("app");
    app.classList.remove("shake");
    void app.offsetWidth;
    app.classList.add("shake");
  }
}
