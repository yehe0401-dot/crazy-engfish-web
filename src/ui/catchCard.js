// Celebratory Zelda-style Catch Card: species, crown badge, size, weight, Rupees & flavor lore.

import { FISH_BY_ID, RARITIES, getSizeCrown } from "../data/fishData.js";
import { audio } from "../audio/audioManager.js";
import { formatMoney, formatLength, formatWeight, randRange } from "../utils/utils.js";
import { fishSVG } from "./fishSvg.js";

const CONFETTI_COLORS = ["#4ee6ff", "#ffd15c", "#6be396", "#c794ff", "#ff8da3"];

export class CatchCard {
  constructor() {
    this.root = document.getElementById("catch-root");
    this.active = false;
    this.onDone = null;
    this.keyHandler = (e) => {
      if (!this.active) return;
      if (e.code === "Space" || e.code === "Enter" || e.code === "Escape") {
        e.preventDefault();
        this.dismiss();
      }
    };
    window.addEventListener("keydown", this.keyHandler);
  }

  show(fish, flags, onDone) {
    this.active = true;
    this.onDone = onDone;
    const sp = FISH_BY_ID[fish.speciesId];
    const rarity = RARITIES[fish.rarity];
    const crown = getSizeCrown(sp, fish.sizeCm);

    const overlay = document.createElement("div");
    overlay.className = flags.duel ? "catch-overlay duel-catch" : "catch-overlay";

    let ribbon = "";
    if (flags.isNew) ribbon = `<div class="catch-ribbon">新鱼种！已登录海洋图鉴</div>`;
    else if (crown === "large") ribbon = `<div class="catch-ribbon record">👑 大金冠巨物！</div>`;
    else if (flags.isRecord) ribbon = `<div class="catch-ribbon record">刷新体长纪录！</div>`;
    const crewCatch = flags.doubleCatch ? '<div class="catch-salvage">🍀 船员双倍拖网 · 本次收入 2 条鱼</div>' : '';

    const s = flags.salvage;
    const salvageBits = [];
    if (s?.wood) salvageBits.push(`🪵 浮木 +${s.wood}`);
    if (s?.stone) salvageBits.push(`🪨 石料 +${s.stone}`);
    if (s?.rope) salvageBits.push(`🧵 绳索 +${s.rope}`);
    if (s?.part) salvageBits.push(`⚙️ 零件 +${s.part}`);
    const salvageHtml = salvageBits.length
      ? `<div class="catch-salvage">顺带打捞：${salvageBits.join(" · ")}</div>`
      : "";

    overlay.innerHTML = `
      <div class="catch-card" style="--rarity:${rarity.color}">
        ${ribbon}
        <div class="catch-rarity">${rarity.label} · ${"★".repeat(rarity.stars)}</div>
        <div class="catch-name">${sp.name}</div>
        <div class="catch-en">${sp.en || ""}</div>
        ${fishSVG(sp.look)}
        <div class="catch-desc">${sp.desc}</div>
        <div class="catch-stats">
          <div class="catch-stat"><span class="cs-label">体长</span><span class="cs-value">${formatLength(fish.sizeCm)}${crown === "large" ? " 👑" : ""}</span></div>
          <div class="catch-stat"><span class="cs-label">重量</span><span class="cs-value">${formatWeight(fish.weightKg)}</span></div>
        </div>
        <div class="catch-value">估价 ${formatMoney(fish.value)}</div>
        ${fish.letter ? '<div class="catch-salvage">字母属性 · ' + fish.letter.toUpperCase() + ' +1</div>' : ""}
        ${crewCatch}
        ${salvageHtml}
        <div class="catch-xp">+${flags.xpGained} 经验${flags.isNew ? "（图鉴首获双倍！）" : ""}</div>
        <button class="btn btn-primary btn-big">${flags.hold ? "确认比赛称重" : "收入鱼篓"}</button>
      </div>
    `;

    overlay.querySelector("button").addEventListener("click", () => this.dismiss());
    let backdropPressed = false;
    overlay.addEventListener("pointerdown", (e) => {
      backdropPressed = e.target === overlay;
    });
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay && backdropPressed) this.dismiss();
    });

    this.root.appendChild(overlay);
    this.overlay = overlay;

    audio.play(fish.rarity === "legendary" ? "legendary" : "catch");
    if (flags.isNew || flags.isRecord || crown || RARITIES[fish.rarity].order >= 3) {
      this.confetti(overlay.querySelector(".catch-card"));
    }
  }

  confetti(cardEl) {
    for (let i = 0; i < 28; i++) {
      const bit = document.createElement("span");
      bit.className = "confetti-bit";
      bit.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      bit.style.left = `${randRange(18, 82)}%`;
      bit.style.top = "30%";
      bit.style.setProperty("--cx", `${randRange(-170, 170)}px`);
      bit.style.setProperty("--cy", `${randRange(60, 280)}px`);
      bit.style.animationDelay = `${randRange(0, 0.25)}s`;
      cardEl.appendChild(bit);
    }
  }

  dismiss() {
    if (!this.active) return;
    this.active = false;
    audio.play("click");
    this.overlay?.remove();
    this.overlay = null;
    const cb = this.onDone;
    this.onDone = null;
    cb?.();
  }
}
