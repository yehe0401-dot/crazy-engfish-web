// English Ore Mining & Sunlight Test Fish Farm Modal UI.
// Supports case-insensitive trimmed English word input with synonyms, zero wrong-answer penalty,
// single-click protection, and resource-conserving Fish Farm breeding/harvesting.

import { S, events } from "../state/gameState.js";
import { audio } from "../audio/audioManager.js";
import { saveGame } from "../state/saveLoad.js";
import { FISH_BY_ID } from "../data/fishData.js";
import { getBagCapacity } from "../economy/economy.js";
import {
  getMinePrompt,
  submitMineWord,
  settleFishFarm,
  harvestFishFarm,
  depositFishToFarm,
} from "../systems/islandAutonomy.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);

export class MiningAndFarmModal {
  constructor() {
    this.overlay = $("mine-farm-modal");
    this.titleEl = $("mfm-title");
    this.bodyEl = $("mfm-body");
    this.active = false;

    $("mfm-close")?.addEventListener("click", () => {
      audio.play("click");
      this.close();
    });
  }

  close() {
    if (!this.overlay) return;
    this.active = false;
    this.overlay.classList.add("hidden");
  }

  openMine(mineId) {
    if (!this.overlay || !this.bodyEl) return;
    this.active = true;
    this.overlay.classList.remove("hidden");
    const info = getMinePrompt(S, mineId);
    if (!info) return;

    this.titleEl.textContent = `⛏️ ${info.def.name}（${info.oreType.name}）`;
    const regenHrs = Math.round((info.def.regenIntervalMs || 0) / 3600000);
    const lenHint = info.prompt.word.length;

    this.bodyEl.innerHTML = `
      <div class="mfm-stat-row">
        <span>矿石类型：<b>${info.oreType.name}</b></span>
        <span>用途：<b>${info.oreType.purpose}</b></span>
      </div>
      <div class="mfm-stat-row">
        <span>当前储量：<b id="mfm-rem">${info.state.remaining} / ${info.def.capacity}</b></span>
        <span>恢复周期：<b>每 ${regenHrs} 小时 +${info.def.harvestAmount}</b></span>
      </div>
      <div class="mfm-clue-box">
        <div class="mfm-clue-label">英语采矿线索（拼写完整英文单词即可开采 +${Math.min(info.def.harvestAmount, info.state.remaining)} 矿石）：</div>
        <div class="mfm-clue-zh">【${info.prompt.meaningZh}】 <small>（${lenHint} 个字母${info.prompt.synonyms?.length ? " · 接受常见同义词" : ""}）</small></div>
      </div>
      <form id="mfm-mine-form" class="mfm-form">
        <input id="mfm-word-input" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="输入对应英文单词（不区分大小写）" ${info.state.remaining <= 0 ? "disabled" : ""} />
        <button id="mfm-submit-btn" class="btn btn-primary" type="submit" ${info.state.remaining <= 0 ? "disabled" : ""}>${info.state.remaining <= 0 ? "矿脉恢复中" : "⛏️ 确认开采"}</button>
      </form>
      <div id="mfm-feedback" class="mfm-feedback"></div>
    `;

    const input = $("mfm-word-input");
    const fb = $("mfm-feedback");
    if (input && info.state.remaining > 0) setTimeout(() => input.focus(), 40);

    $("mfm-mine-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const res = submitMineWord(S, mineId, input?.value || "");
      if (res.ok) {
        audio.play("buy");
        audio.speakEnglish(res.matchedWord);
        events.emit("materials");
        events.emit("toast", { msg: `⛏️ 开采成功！获得 ${res.oreType.name} +${res.amount}`, kind: "gold" });
        saveGame();
        this.openMine(mineId);
      } else if (res.reason === "wrong_word") {
        audio.play("error");
        fb.textContent = "❌ 拼写不太对哦，不扣除任何资源！可以查字典后再试一次。";
        fb.className = "mfm-feedback is-err";
      } else if (res.reason === "empty") {
        fb.textContent = "⏳ 当前矿脉已采空，请等待随时间自动恢复。";
      }
    });
  }

  openFishFarm(islandId = "harbor_0") {
    if (!this.overlay || !this.bodyEl) return;
    this.active = true;
    this.overlay.classList.remove("hidden");
    const farm = settleFishFarm(S, islandId);
    if (!farm) return;
    const sp = FISH_BY_ID[farm.speciesId];
    const inBagSame = (S.inventory || []).filter((f) => f?.speciesId === farm.speciesId).length;

    this.titleEl.textContent = `🐟 ${farm.name}`;
    this.bodyEl.innerHTML = `
      <div class="mfm-clue-box">
        <div class="mfm-clue-label">自动繁育生态说明（零饲料负担 · 不因离线灭绝 · 资源守恒）：</div>
        <div class="mfm-clue-zh">培育鱼种：<b>${sp?.name || farm.speciesId}</b> · 关联词：<b>${farm.word}</b></div>
      </div>
      <div class="mfm-stat-row">
        <span>当前种鱼群：<b>${farm.breedingStock} / ${farm.capacity}</b>（最低保留 ${farm.minimumBroodStock}）</span>
        <span>待收获鱼舱：<b>${farm.pendingHarvest} / ${farm.storageCapacity}</b></span>
      </div>
      <div class="mfm-stat-row">
        <span>自然繁育速率：<b>+${farm.reproductionPerDay} / 天</b></span>
        <span>可捕转存速率：<b>+${farm.harvestPerDay} / 天</b></span>
      </div>
      <div class="mfm-actions">
        <button id="mfm-harvest-btn" class="btn btn-primary" type="button" ${farm.pendingHarvest <= 0 ? "disabled" : ""}>🎣 收获特产鱼 (+${farm.pendingHarvest})</button>
        <button id="mfm-deposit-btn" class="btn" type="button" ${inBagSame <= 0 || farm.breedingStock >= farm.capacity ? "disabled" : ""}>➕ 投入背包同种鱼扩大种群（现有 ${inBagSame}）</button>
      </div>
      <div id="mfm-feedback" class="mfm-feedback"></div>
    `;

    $("mfm-harvest-btn")?.addEventListener("click", () => {
      const res = harvestFishFarm(S, islandId, Date.now(), getBagCapacity());
      if (res.harvested > 0) {
        audio.play("catch");
        events.emit("inventory");
        events.emit("toast", { msg: `🐟 成功收获 ${res.harvested} 条【${sp?.name || farm.speciesId}】放入鱼篓！`, kind: "gold" });
        saveGame();
        this.openFishFarm(islandId);
      } else {
        audio.play("error");
        $("mfm-feedback").textContent = res.reason === "bag_full" ? "⚠️ 随身鱼篓已满，请先出售或存仓！" : "暂无可收获的鱼。";
      }
    });

    $("mfm-deposit-btn")?.addEventListener("click", () => {
      const res = depositFishToFarm(S, islandId, 1);
      if (res.deposited > 0) {
        audio.play("buy");
        events.emit("inventory");
        events.emit("toast", { msg: `🌿 已投入 1 条种鱼，当前种鱼群 ${res.farm.breedingStock}/${res.farm.capacity}！`, kind: "success" });
        saveGame();
        this.openFishFarm(islandId);
      }
    });
  }
}
