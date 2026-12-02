// Hyrule Tackle Shop: 4 gear categories + Sell Catch Bag tab.

import { S, events } from "../state/gameState.js";
import { GEAR, GEAR_CATS, gearStatLines } from "../data/gearData.js";
import { FISH_BY_ID, RARITIES } from "../data/fishData.js";
import * as economy from "../economy/economy.js";
import { audio } from "../audio/audioManager.js";
import { formatMoney, formatLength, formatWeight } from "../utils/utils.js";
import { fishSVG } from "./fishSvg.js";

const $ = (id) => document.getElementById(id);

export class ShopUI {
  constructor(onClose, canTrade) {
    this.onClose = onClose;
    this.canTrade = canTrade;
    this.screen = $("screen-shop");
    this.tabsEl = $("shop-tabs");
    this.contentEl = $("shop-content");
    this.moneyEl = $("shop-money");
    this.tab = "rods";
    $("shop-close").addEventListener("click", () => {
      audio.play("click");
      this.onClose();
    });
    events.on("money", () => {
      if (!this.screen.classList.contains("hidden")) this.render();
    });
  }

  open(tab = "rods") {
    this.tab = tab;
    this.screen.classList.remove("hidden");
    audio.playNpcVoice("merchant", tab === "sell" ? 1 : 0);
    this.render();
  }

  close() {
    this.screen.classList.add("hidden");
  }

  render() {
    this.moneyEl.textContent = formatMoney(S.profile.money);
    this.renderTabs();
    if (this.tab === "sell") this.renderSell();
    else this.renderGear(this.tab);
  }

  renderTabs() {
    this.tabsEl.innerHTML = "";
    const tabs = [...GEAR_CATS.map((c) => ({ key: c.key, label: c.label })), { key: "sell", label: `出售渔获 (${S.inventory.length})` }];
    for (const t of tabs) {
      const btn = document.createElement("button");
      btn.className = `tab-btn${this.tab === t.key ? " active" : ""}`;
      btn.textContent = t.label;
      btn.addEventListener("click", () => {
        audio.play("click");
        this.tab = t.key;
        this.render();
      });
      this.tabsEl.appendChild(btn);
    }
  }

  renderGear(catKey) {
    this.contentEl.innerHTML = "";
    const equippedIdx = S.gear.equipped[catKey];
    GEAR[catKey].forEach((item, idx) => {
      const owned = S.gear.owned[catKey].includes(idx);
      const equipped = equippedIdx === idx;
      const levelOk = true; // CORE-COMPLETION-02: no player level gate
      const afford = S.profile.money >= item.price;

      const row = document.createElement("div");
      row.className = `shop-item${equipped ? " equipped" : ""}${!owned && !levelOk ? " locked" : ""}`;

      const stats = gearStatLines(catKey, item)
        .map((s) => `<span class="${idx > equippedIdx ? "stat-up" : ""}">${s}</span>`)
        .join(" · ");

      row.innerHTML = `
        <div class="shop-item-info">
          <div class="shop-item-name">${item.name} <span class="tier-badge">T${item.tier}</span></div>
          <div class="shop-item-stats">${stats}</div>
          <div class="shop-item-blurb">${item.blurb}</div>
        </div>
        <div class="shop-item-action"></div>
      `;

      const action = row.querySelector(".shop-item-action");
      if (equipped) {
        action.innerHTML = `<span class="equipped-tag">已装备</span>`;
      } else if (owned) {
        const btn = document.createElement("button");
        btn.className = "btn";
        btn.textContent = "装备";
        btn.addEventListener("click", () => {
          audio.play("click");
          economy.equipGear(catKey, idx);
          this.render();
        });
        action.appendChild(btn);
      } else {
        const btn = document.createElement("button");
        btn.className = "btn btn-buy";
        btn.textContent = `购买 ${formatMoney(item.price)}`;
        btn.disabled = !levelOk || !afford;
        btn.addEventListener("click", () => {
          const res = economy.buyGear(catKey, idx);
          if (res.ok) {
            audio.play("buy");
            events.emit("toast", { msg: `已购买并装备：${item.name}`, kind: "success" });
          } else {
            audio.play("error");
            events.emit("toast", { msg: res.reason, kind: "warn" });
          }
          this.render();
        });
        action.appendChild(btn);
        if (!levelOk) {
          const note = document.createElement("span");
          note.className = "lock-note";
          note.textContent = `需达到 Lv.${item.level}`;
          action.appendChild(note);
        }
      }
      this.contentEl.appendChild(row);
    });
  }

  renderSell() {
    this.contentEl.innerHTML = "";
    const onIslandNow = this.canTrade();
    if (!onIslandNow) {
      const warn = document.createElement("div");
      warn.className = "shop-item locked";
      warn.innerHTML = `<div class="shop-item-info"><div class="shop-item-name">到安全岛的渔货商店卖鱼</div></div>`;
      this.contentEl.appendChild(warn);
    }

    const barrelCount = S.materials?.barrel ?? 0;
    if (barrelCount > 0) {
      const bRow = document.createElement("div");
      bRow.className = "sell-row";
      bRow.innerHTML = `
        <div class="fish-mini" style="display:grid;place-items:center;font-size:1.4rem">🛢️</div>
        <span class="sell-name" style="color:#ffdf73">海上木桶 × ${barrelCount}</span>
        <span class="sell-meta">海浪拾取物资（可在岛上修船或出售）</span>
        <span class="sell-value">${formatMoney(barrelCount * economy.BARREL_SELL_PRICE)}</span>
      `;
      const bBtn = document.createElement("button");
      bBtn.className = "btn btn-buy";
      bBtn.textContent = onIslandNow ? "出售全部木桶" : "需上岛";
      bBtn.disabled = !onIslandNow;
      bBtn.addEventListener("click", () => {
        if (!this.canTrade()) return;
        const earned = economy.sellBarrelsOnIsland();
        if (earned > 0) {
          audio.play("sell");
          events.emit("toast", { msg: `已在岛上出售全部木桶，获得 ${formatMoney(earned)}`, kind: "success" });
          this.render();
        }
      });
      bRow.appendChild(bBtn);
      this.contentEl.appendChild(bRow);
    }

    if (S.inventory.length === 0) {
      if (barrelCount === 0) {
        this.contentEl.innerHTML += `<div class="shop-empty">你的鱼篓目前空空如也。<br/>快去安全岛钓几条好鱼或出海撞杀海怪吧！</div>`;
      }
      return;
    }

    S.inventory.forEach((fish, idx) => {
      const sp = FISH_BY_ID[fish.speciesId];
      if (!sp) return;
      const rarity = RARITIES[sp.rarity];
      const row = document.createElement("div");
      row.className = "sell-row";
      row.innerHTML = `
        <div class="fish-mini">${fishSVG(sp.look)}</div>
        <span class="sell-name" style="color:${rarity.color}">${sp.name}</span>
        <span class="sell-meta">${formatLength(fish.sizeCm)} · ${formatWeight(fish.weightKg)}</span>
        <span class="sell-value">${formatMoney(fish.value)}</span>
      `;
      const btn = document.createElement("button");
      btn.className = "btn";
      btn.textContent = onIslandNow ? "出售" : "需上岛";
      btn.disabled = !onIslandNow;
      btn.addEventListener("click", () => {
        if (!this.canTrade()) return;
        audio.play("sell");
        economy.sellFishAt(idx);
        this.render();
      });
      row.appendChild(btn);
      this.contentEl.appendChild(row);
    });

    const footer = document.createElement("div");
    footer.className = "sell-footer";
    footer.innerHTML = `<span class="sell-total">总计：<span style="color:var(--gold)">${formatMoney(economy.inventoryValue())}</span></span>`;
    const sellAllBtn = document.createElement("button");
    sellAllBtn.className = "btn btn-buy";
    sellAllBtn.textContent = onIslandNow ? "全部出售" : "需登上安全岛卖鱼";
    sellAllBtn.disabled = !onIslandNow;
    sellAllBtn.addEventListener("click", () => {
      if (!this.canTrade()) return;
      const total = economy.sellAll();
      audio.play("sell");
      events.emit("toast", { msg: `已在岛上鱼市出售全部渔获，获得 ${formatMoney(total)}`, kind: "success" });
      this.render();
    });
    footer.appendChild(sellAllBtn);
    this.contentEl.appendChild(footer);
  }
}
