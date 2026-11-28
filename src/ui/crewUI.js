// Safe-Island Crew Hiring & Management UI (岛上船员招募与管理):
// - Walk up beside any NPC on a Safe Island and press B to inspect random stats/skills & hire, OR press H for full roster!
// - Random Catch Share (10%–100%), Fishing Speed, Rare Luck, and Random Special Skills (Unsinkable, Keep Loot on Sink, Lifeboat, etc.)!
// - Crew auto-fish, auto-level up, auto-upgrade rod & line, AND unlock new random skills every 3 levels!

import { S, events } from "../state/gameState.js";
import {
  VESSEL_STAGES,
  CREW_SKILL_BY_ID,
  CUSTOM_ISLAND_COST,
  getCrewGearTier,
  crewCatchesToNext,
  rollCrewProfile,
} from "../data/vesselData.js";
import { canBoardCrew, collectIslandVault, getMaxCrewSlots } from "../economy/economy.js";
import { GEAR } from "../data/gearData.js";
import { ANIMAL_SKINS } from "../player/playerController.js";
import { audio } from "../audio/audioManager.js";
import { saveGame } from "../state/saveLoad.js";
import { formatMoney } from "../utils/utils.js";

const $ = (id) => document.getElementById(id);

export function formatCrewSkillBadges(skillIds = []) {
  if (!skillIds || !skillIds.length) return `<span style="opacity:.65">暂无特殊技能（升至 3 的倍数级解锁）</span>`;
  return skillIds
    .map((id) => {
      const sk = CREW_SKILL_BY_ID[id];
      if (!sk) return "";
      const col = sk.rarity === "legendary" ? "#ffd859" : sk.rarity === "epic" ? "#d58bff" : "#62f0ff";
      return `<div style="margin-top:3px;font-size:.8rem;color:${col}"><b>${sk.icon} ${sk.name}</b>：<span style="color:#d8edf8">${sk.desc}</span></div>`;
    })
    .join("");
}

export function formatSharedCrewTalents(crew) {
  const ids = new Set(crew.flatMap(member => member.skills || []));
  return [...ids].map(id => CREW_SKILL_BY_ID[id]).filter(Boolean)
    .map(skill => `${skill.icon} ${skill.name}`).join(" · ");
}

export function hireRecruitToShip(recruit, onSuccess) {
  if (!S.world?.onIsland) {
    audio.play("error");
    events.emit("toast", { msg: "需登上安全岛才能雇佣船员！", kind: "warn" });
    return false;
  }
  if (!recruit || recruit.hired) return false;
  if (!Array.isArray(S.crew)) S.crew = [];
  const maxSlots = getMaxCrewSlots();
  if (!canBoardCrew(recruit)) {
    audio.play("error");
    events.emit("toast", { msg: `当前船员席位已满（${S.crew.length}/${maxSlots}），升级更大船只或招募带【👥结伴带人】天赋的船员可继续扩位！`, kind: "warn" });
    return false;
  }
  if (S.profile.money < recruit.cost) {
    audio.play("error");
    events.emit("toast", { msg: "金币不足，多捕鱼卖鱼再来招募吧！", kind: "warn" });
    return false;
  }
  S.profile.money -= recruit.cost;
  recruit.hired = true;
  S.crew.push({
    id: recruit.id,
    name: recruit.name,
    skinIdx: recruit.skinIdx,
    level: recruit.level,
    catches: 0,
    rodIdx: recruit.rodIdx,
    lineIdx: recruit.lineIdx,
    sharePct: recruit.sharePct ?? 50,
    speedPct: recruit.speedPct ?? 100,
    luckPct: recruit.luckPct ?? 0,
    skills: [...(recruit.skills || [])],
  });
  audio.play("buy");
  events.emit("money", { money: S.profile.money, delta: -recruit.cost });
  events.emit("toast", { msg: `🎉 成功雇佣 Lv.${recruit.level}【${recruit.name}】（分成 ${recruit.sharePct}%）登船！`, kind: "gold" });
  saveGame();
  onSuccess?.(recruit);
  return true;
}

export class CrewUI {
  constructor(onClose, onCrewChanged, oceanLife = null) {
    this.onClose = onClose;
    this.onCrewChanged = onCrewChanged;
    this.oceanLife = oceanLife;
    this.screen = $("screen-crew");
    this.content = $("crew-content");
    this.summary = $("crew-summary");
    this.recruitsByIsland = new Map();
    $("crew-close")?.addEventListener("click", () => {
      audio.play("click");
      this.onClose();
    });
  }

  _getRecruitsForIsland(sz) {
    if (!sz) return [];
    if (this.oceanLife) {
      const live = this.oceanLife.getIslandRecruits(sz.id);
      if (live.length) return live;
    }
    if (!this.recruitsByIsland.has(sz.id)) {
      this._rollRecruits(sz);
    }
    return this.recruitsByIsland.get(sz.id) || [];
  }

  _rollRecruits(sz) {
    if (this.oceanLife) {
      this.oceanLife.refreshIslandRecruits(sz);
      return;
    }
    const list = [];
    for (let i = 0; i < 3; i++) {
      const skinIdx = Math.floor(Math.random() * ANIMAL_SKINS.length);
      list.push(rollCrewProfile(sz, skinIdx, ANIMAL_SKINS[skinIdx]?.name));
    }
    this.recruitsByIsland.set(sz.id, list);
  }

  open(activeIsland = null) {
    this.activeIsland = activeIsland;
    this.screen?.classList.remove("hidden");
    audio.playNpcVoice("angler", 1);
    this.render();
  }

  close() {
    this.screen?.classList.add("hidden");
  }

  hire(recruit) {
    hireRecruitToShip(recruit, (r) => {
      this.oceanLife?.markNpcHired(r.id);
      this.onCrewChanged?.();
      this.render();
    });
  }

  dismiss(idx) {
    if (!Array.isArray(S.crew) || !S.crew[idx]) return;
    const removed = S.crew.splice(idx, 1)[0];
    audio.play("click");
    events.emit("toast", { msg: `已解雇船员【${removed.name}】`, kind: "info" });
    saveGame();
    this.onCrewChanged?.();
    this.render();
  }

  stationOnCustomIsland(crewIdx) {
    const island = this.activeIsland;
    if (!S.world?.onIsland || !island?.isCustom) return;
    if (!Array.isArray(island.stationedCrew)) island.stationedCrew = [];
    const maxCap = CUSTOM_ISLAND_COST.maxStationedCrew ?? 6;
    if (island.stationedCrew.length >= maxCap) {
      audio.play("error");
      events.emit("toast", { msg: `每座自建安全岛最多派驻 ${maxCap} 位船员！`, kind: "warn" });
      return;
    }
    const member = S.crew.splice(crewIdx, 1)[0];
    if (!member) return;
    island.stationedCrew.push(member);
    audio.play("buy");
    events.emit("toast", { msg: `🏝️ 已将【${member.name}】派驻到【${island.name}】，将持续为岛主创收！`, kind: "gold" });
    this.oceanLife?.syncCustomIslandCrewVisuals(island);
    saveGame();
    this.onCrewChanged?.();
    this.render();
  }

  recallFromCustomIsland(stIdx) {
    const island = this.activeIsland;
    if (!S.world?.onIsland || !island?.isCustom || !Array.isArray(island.stationedCrew)) return;
    const member = island.stationedCrew[stIdx];
    if (!member) return;
    const maxSlots = getMaxCrewSlots();
    if (!canBoardCrew(member)) {
      audio.play("error");
      events.emit("toast", { msg: `当前船只席位已满（${maxSlots}人），无法召回上船！`, kind: "warn" });
      return;
    }
    island.stationedCrew.splice(stIdx, 1);
    S.crew.push(member);
    audio.play("click");
    events.emit("toast", { msg: `⛵ 已召回船员【${member.name}】重新登船！`, kind: "success" });
    this.oceanLife?.syncCustomIslandCrewVisuals(island);
    saveGame();
    this.onCrewChanged?.();
    this.render();
  }

  render() {
    if (!this.content) return;
    if (!Array.isArray(S.crew)) S.crew = [];
    const stageObj = VESSEL_STAGES[S.vessel?.stage ?? 0] || VESSEL_STAGES[0];
    const maxSlots = getMaxCrewSlots();
    const onIslandNow = Boolean(S.world?.onIsland && this.activeIsland);

    if (this.summary) {
      this.summary.innerHTML = `船员席位：<b>${S.crew.length} / ${maxSlots}</b>（${stageObj.name}） · <span style="color:var(--gold)">${formatMoney(S.profile.money)}</span>`;
    }

    this.content.innerHTML = "";

    // 1. Current Crew on Board
    const curTitle = document.createElement("div");
    curTitle.className = "bag-sec-title";
    curTitle.style.marginBottom = "8px";
    curTitle.textContent = `⚓ 当前在船船员（天赋共享给全船，升级可解锁新天赋）`;
    this.content.appendChild(curTitle);

    if (maxSlots === 0 && S.crew.length === 0) {
      const tip = document.createElement("div");
      tip.className = "shop-item locked";
      tip.innerHTML = `<div class="shop-item-info"><div class="shop-item-name">🏄 冲浪板基础席位 0 人</div><div class="shop-item-blurb">可直接雇佣拥有「结伴带人」的船员，或造更大的船增加基础席位。</div></div>`;
      this.content.appendChild(tip);
    } else if (S.crew.length === 0) {
      const empty = document.createElement("div");
      empty.className = "shop-item";
      empty.innerHTML = `<div class="shop-item-info"><div class="shop-item-blurb">船上还没有雇佣船员。登上安全岛后，直接走到岛上 NPC 身边按 <kbd>B</kbd> 即可查看其随机分成（10%–100%）与特殊技能并雇佣！</div></div>`;
      this.content.appendChild(empty);
    } else {
      S.crew.forEach((m, idx) => {
        const rod = GEAR.rods[m.rodIdx] || GEAR.rods[0];
        const line = GEAR.lines[m.lineIdx] || GEAR.lines[0];
        const need = crewCatchesToNext(m.level);
        const share = m.sharePct ?? 50;
        const shareCol = share >= 80 ? "#ffd859" : share >= 50 ? "#62f0ff" : "#a8bfce";
        const row = document.createElement("div");
        row.className = "shop-item equipped";
        row.innerHTML = `
          <div class="shop-item-info">
            <div class="shop-item-name">${m.name} <span class="tier-badge">Lv.${m.level}</span> <span style="color:${shareCol};font-size:.82rem;margin-left:6px">分成 ${share}%</span></div>
            <div class="shop-item-stats">
              装备：<span class="stat-up">${rod.name}</span> · <span class="stat-up">${line.name}(${line.maxDepthM}m)</span> · 钓速 ${m.speedPct ?? 100}% · 幸运 +${m.luckPct ?? 0}%
            </div>
            ${formatCrewSkillBadges(m.skills)}
            <div class="shop-item-blurb" style="margin-top:4px">本级进度：${m.catches} / ${need} 条（每升至 3/6/9/12 级自动习得 1 个全新随机特殊技能）</div>
          </div>
          <div class="shop-item-action"></div>
        `;
        const actionBox = row.querySelector(".shop-item-action");
        if (onIslandNow && this.activeIsland?.isCustom) {
          const stBtn = document.createElement("button");
          stBtn.className = "btn btn-buy btn-sm";
          stBtn.style.marginBottom = "4px";
          stBtn.textContent = "🏝️ 派驻本岛";
          stBtn.addEventListener("click", () => this.stationOnCustomIsland(idx));
          actionBox.appendChild(stBtn);
        }
        const btn = document.createElement("button");
        btn.className = "btn btn-danger-ghost";
        btn.textContent = "解雇";
        btn.addEventListener("click", () => this.dismiss(idx));
        actionBox.appendChild(btn);
        this.content.appendChild(row);
      });
    }

    // 1.5 Custom Safe Island Stationed Crew & Owner Revenue Vault!
    if (onIslandNow && this.activeIsland?.isCustom) {
      const ci = this.activeIsland;
      const stList = Array.isArray(ci.stationedCrew) ? ci.stationedCrew : [];
      const vault = Math.floor(ci.vaultMoney || 0);
      const stHead = document.createElement("div");
      stHead.className = "bag-sec-head";
      stHead.style.margin = "14px 0 8px";
      stHead.innerHTML = `<span class="bag-sec-title" style="color:#ffd859">🏰 【${ci.name}】驻岛船员 (${stList.length}/${CUSTOM_ISLAND_COST.maxStationedCrew}) · 岛主金库 ${formatMoney(vault)}</span>`;
      const claimBtn = document.createElement("button");
      claimBtn.className = "btn btn-buy btn-sm";
      claimBtn.textContent = vault > 0 ? `💰 领取岛主收益 (${formatMoney(vault)})` : "金库暂空";
      claimBtn.disabled = vault <= 0;
      claimBtn.addEventListener("click", () => {
        const got = collectIslandVault(ci);
        if (got > 0) {
          audio.play("buy");
          events.emit("toast", { msg: `💰 已领取【${ci.name}】岛主分成收益 ${formatMoney(got)}！`, kind: "gold" });
          this.render();
        }
      });
      stHead.appendChild(claimBtn);
      this.content.appendChild(stHead);

      if (!stList.length) {
        const emptySt = document.createElement("div");
        emptySt.className = "shop-item";
        emptySt.innerHTML = `<div class="shop-item-info"><div class="shop-item-blurb">尚未派驻船员。点击上方船员的「🏝️ 派驻本岛」，船员将在本岛自动钓鱼并持续向岛主上缴分成收益（哪怕你去别处航行也会持续创收，且永不随沉船丢失！）。</div></div>`;
        this.content.appendChild(emptySt);
      } else {
        stList.forEach((m, stIdx) => {
          const rod = GEAR.rods[m.rodIdx] || GEAR.rods[0];
          const line = GEAR.lines[m.lineIdx] || GEAR.lines[0];
          const row = document.createElement("div");
          row.className = "shop-item equipped";
          row.innerHTML = `
            <div class="shop-item-info">
              <div class="shop-item-name">🏝️ ${m.name} <span class="tier-badge">Lv.${m.level}</span> <span style="color:#ffd859;font-size:.82rem;margin-left:6px">上缴分成 ${m.sharePct ?? 50}%</span></div>
              <div class="shop-item-stats">装备：${rod.name} · ${line.name} · 驻岛持续创收中（安全免沉船）</div>
              ${formatCrewSkillBadges(m.skills)}
            </div>
            <div class="shop-item-action"></div>
          `;
          const recBtn = document.createElement("button");
          recBtn.className = "btn btn-sm";
          recBtn.textContent = "⛵ 召回上船";
          recBtn.disabled = !canBoardCrew(m);
          recBtn.addEventListener("click", () => this.recallFromCustomIsland(stIdx));
          row.querySelector(".shop-item-action").appendChild(recBtn);
          this.content.appendChild(row);
        });
      }
    }

    // 2. Island Recruits Notice (MUST physically walk beside an NPC on the island and press B to inspect & hire!)
    const recHead = document.createElement("div");
    recHead.className = "bag-sec-head";
    recHead.style.margin = "14px 0 8px";
    recHead.innerHTML = `<span class="bag-sec-title">🏝️ ${
      onIslandNow ? `【${this.activeIsland.name}】岛上现场招募` : "岛上现场招募说明"
    }</span>`;
    if (onIslandNow) {
      const refBtn = document.createElement("button");
      refBtn.className = "btn btn-sm";
      refBtn.textContent = "🔄 刷新岛上 NPC 人选";
      refBtn.addEventListener("click", () => {
        audio.play("click");
        this._rollRecruits(this.activeIsland);
        events.emit("toast", { msg: "🔄 岛上的待雇船员已刷新！快走近他们按 B 查看新属性！", kind: "info" });
        this.render();
      });
      recHead.appendChild(refBtn);
    }
    this.content.appendChild(recHead);

    const recruits = onIslandNow ? this._getRecruitsForIsland(this.activeIsland).filter((r) => !r.hired) : [];
    const guide = document.createElement("div");
    guide.className = "shop-item";
    guide.innerHTML = onIslandNow
      ? `<div class="shop-item-info">
          <div class="shop-item-name">🚶 岛上当前有 ${recruits.length} 位待雇船员（头顶金色菱形标记）</div>
          <div class="shop-item-blurb">需亲自<b>走到岛上 NPC 身边并按 <kbd>B</kbd></b>，才能查看该船员的随机分成（10%–100%）、钓速、幸运与特殊技能（绝不沉船、沉船保产、救生领航等）并决定是否雇佣！</div>
        </div>`
      : `<div class="shop-item-info">
          <div class="shop-item-name">🏝️ 需跳上安全岛的码头后现场招募</div>
          <div class="shop-item-blurb">登岛后走到头顶金色标记的 NPC 身边按 <kbd>B</kbd> 即可查看隐藏属性与特殊技能并雇佣！越深海域的岛屿 NPC 初始等级越高。</div>
        </div>`;
    this.content.appendChild(guide);
  }
}
