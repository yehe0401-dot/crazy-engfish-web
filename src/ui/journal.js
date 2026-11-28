// Hyrule Fish Compendium (海拉鲁鱼类图鉴):
// - 36 species with silhouettes, filters (status / location / rarity)
// - Progress bar & claimable Milestone rewards (Rupees + Angler Titles)
// - Click any discovered species for a detailed Compendium modal with Crown badges

import { S, events } from "../state/gameState.js";
import { FISH_SPECIES, RARITIES, TIME_LABELS, getSizeCrown } from "../data/fishData.js";
import { LOCATIONS, LOCATION_BY_ID } from "../data/locationData.js";
import { CONFIG } from "../data/config.js";
import { audio } from "../audio/audioManager.js";
import { saveGame } from "../state/saveLoad.js";
import { formatLength, formatWeight, formatMoney } from "../utils/utils.js";
import { fishSVG } from "./fishSvg.js";

const $ = (id) => document.getElementById(id);

export const MILESTONES = [
  { count: 6, reward: 120, title: "浅滩摸鱼新人" },
  { count: 12, reward: 350, title: "珊瑚海垂钓达人" },
  { count: 20, reward: 800, title: "怒涛洋老船长" },
  { count: 30, reward: 1800, title: "深渊驭浪猎手" },
  { count: 36, reward: 5000, title: "疯狂摸鱼传奇王" },
  { count: 50, reward: 9000, title: "半海博物学家" },
  { count: 75, reward: 18000, title: "远海鱼类学者" },
  { count: 100, reward: 36000, title: "第一海域全图鉴" },
];

export class JournalUI {
  constructor(onClose) {
    this.onClose = onClose;
    this.screen = $("screen-journal");
    this.grid = $("journal-grid");
    this.stats = $("journal-stats");
    this.filterStatus = "all"; // all | caught | uncaught
    this.filterLoc = "all";
    this.filterRarity = "all";
    this.detailEl = null;

    $("journal-close").addEventListener("click", () => {
      audio.play("click");
      this.closeDetail();
      this.onClose();
    });
  }

  open() {
    this.screen.classList.remove("hidden");
    this.render();
  }

  close() {
    this.closeDetail();
    this.screen.classList.add("hidden");
  }

  closeDetail() {
    if (this.detailEl) {
      this.detailEl.remove();
      this.detailEl = null;
    }
  }

  getTitle(discovered) {
    let t = "旅途初启的垂钓者";
    for (const m of MILESTONES) {
      if (discovered >= m.count) t = m.title;
    }
    return t;
  }

  claimMilestone(m) {
    if (!S.milestonesClaimed) S.milestonesClaimed = [];
    if (S.milestonesClaimed.includes(m.count) || Object.keys(S.journal).length < m.count) return;
    S.milestonesClaimed.push(m.count);
    S.profile.money += m.reward;
    S.stats.earned += m.reward;
    audio.play("legendary");
    events.emit("money", { money: S.profile.money, delta: m.reward });
    events.emit("toast", { msg: `图鉴里程碑达成！获得 ${formatMoney(m.reward)} · 称号「${m.title}」`, kind: "gold" });
    saveGame();
    this.render();
  }

  render() {
    const discovered = Object.keys(S.journal).length;
    const total = FISH_SPECIES.length;
    const pct = Math.round((discovered / total) * 100);
    const crowns = Object.values(S.journal).reduce(
      (acc, e) => acc + (e.crowns?.large ? 1 : 0) + (e.crowns?.small ? 1 : 0),
      0
    );

    let header = `已收录 ${discovered} / ${total} 种 (${pct}%) · 皇冠 ${crowns} · 称号「${this.getTitle(discovered)}」`;
    if (S.stats.bestSpecies) {
      const sp = FISH_SPECIES.find((f) => f.id === S.stats.bestSpecies);
      if (sp) header += ` · 最大纪录：${sp.name} ${formatLength(S.stats.bestSize)}`;
    }
    this.stats.textContent = header;

    this.grid.innerHTML = "";

    // 1. Compendium Progress & Milestones Bar
    const topBar = document.createElement("div");
    topBar.className = "compendium-summary";
    const claimed = S.milestonesClaimed || [];
    const msHtml = MILESTONES.map((m) => {
      const reached = discovered >= m.count;
      const done = claimed.includes(m.count);
      const cls = done ? "ms-chip claimed" : reached ? "ms-chip ready" : "ms-chip";
      const label = done ? `✓ ${m.count}种` : reached ? `领取 ${formatMoney(m.reward)}` : `${m.count}种 · ${formatMoney(m.reward)}`;
      return `<button class="${cls}" data-ms="${m.count}" ${done || !reached ? "disabled" : ""} title="${m.title}">${label}</button>`;
    }).join("");

    topBar.innerHTML = `
      <div class="comp-progress-row">
        <span class="comp-progress-label">图鉴完成度</span>
        <div class="comp-progress-track"><div class="comp-progress-fill" style="width:${pct}%"></div></div>
        <span class="comp-progress-num">${discovered}/${total}</span>
      </div>
      <div class="comp-milestones">
        <span class="ms-title">收集里程碑</span>
        <div class="ms-list">${msHtml}</div>
      </div>
    `;
    topBar.querySelectorAll(".ms-chip.ready").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cnt = Number(btn.dataset.ms);
        const m = MILESTONES.find((x) => x.count === cnt);
        if (m) this.claimMilestone(m);
      });
    });
    this.grid.appendChild(topBar);

    // 2. Filter Bar (Status + Location + Rarity)
    const filterBar = document.createElement("div");
    filterBar.className = "comp-filters";
    filterBar.innerHTML = `
      <div class="filter-group" data-group="status">
        <button class="f-btn${this.filterStatus === "all" ? " active" : ""}" data-val="all">全部 (${total})</button>
        <button class="f-btn${this.filterStatus === "caught" ? " active" : ""}" data-val="caught">已收录 (${discovered})</button>
        <button class="f-btn${this.filterStatus === "uncaught" ? " active" : ""}" data-val="uncaught">未收录 (${total - discovered})</button>
      </div>
      <div class="filter-group" data-group="loc">
        <button class="f-btn${this.filterLoc === "all" ? " active" : ""}" data-val="all">全水域</button>
        ${LOCATIONS.map((l) => `<button class="f-btn${this.filterLoc === l.id ? " active" : ""}" data-val="${l.id}">${l.name}</button>`).join("")}
      </div>
      <div class="filter-group" data-group="rarity">
        <button class="f-btn${this.filterRarity === "all" ? " active" : ""}" data-val="all">全稀有度</button>
        ${Object.values(RARITIES).map((r) => `<button class="f-btn${this.filterRarity === r.id ? " active" : ""}" data-val="${r.id}" style="--rc:${r.color}">${r.label}</button>`).join("")}
      </div>
    `;
    filterBar.querySelectorAll(".filter-group").forEach((grp) => {
      grp.addEventListener("click", (e) => {
        const btn = e.target.closest(".f-btn");
        if (!btn) return;
        audio.play("click");
        const g = grp.dataset.group;
        if (g === "status") this.filterStatus = btn.dataset.val;
        else if (g === "loc") this.filterLoc = btn.dataset.val;
        else if (g === "rarity") this.filterRarity = btn.dataset.val;
        this.render();
      });
    });
    this.grid.appendChild(filterBar);

    // 3. Filtered Species List
    const filtered = FISH_SPECIES.filter((sp) => {
      const caught = Boolean(S.journal[sp.id]);
      if (this.filterStatus === "caught" && !caught) return false;
      if (this.filterStatus === "uncaught" && caught) return false;
      if (this.filterLoc !== "all" && !sp.locations.includes(this.filterLoc)) return false;
      if (this.filterRarity !== "all" && sp.rarity !== this.filterRarity) return false;
      return true;
    });

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "shop-empty";
      empty.textContent = "当前筛选条件下暂无鱼类，切换筛选或去新的水域探索吧！";
      this.grid.appendChild(empty);
      return;
    }

    const byRarity = Object.values(RARITIES).sort((a, b) => a.order - b.order);
    for (const rarity of byRarity) {
      const species = filtered.filter((f) => f.rarity === rarity.id);
      if (!species.length) continue;

      const section = document.createElement("div");
      section.className = "rarity-section";
      const head = document.createElement("div");
      head.className = "rarity-head";
      head.style.color = rarity.color;
      const caughtInRarity = species.filter((s) => S.journal[s.id]).length;
      head.textContent = `${rarity.label} · ${rarity.en} (${caughtInRarity}/${species.length})`;
      section.appendChild(head);

      const grid = document.createElement("div");
      grid.className = "journal-grid";

      for (const sp of species) {
        const idxNo = String(FISH_SPECIES.indexOf(sp) + 1).padStart(2, "0");
        const entry = S.journal[sp.id];
        const card = document.createElement("div");
        card.className = `journal-card${entry ? " unlocked" : " locked"}`;
        card.style.setProperty("--rc", rarity.color);

        if (entry) {
          const crownLarge = entry.crowns?.large || getSizeCrown(sp, entry.bestSize) === "large";
          const crownSmall = entry.crowns?.small;
          const crownHtml = `${crownLarge ? '<span class="crown-badge gold" title="大金冠">👑</span>' : ""}${crownSmall ? '<span class="crown-badge silver" title="小金冠">✦</span>' : ""}`;
          card.innerHTML = `
            <div class="jc-top">
              <span class="jc-num">#${idxNo}</span>
              <span class="jc-crowns">${crownHtml}</span>
            </div>
            ${fishSVG(sp.look)}
            <div class="jc-name" style="color:${rarity.color}">${sp.name}</div>
            <div class="jc-meta">
              钓获 <span class="jc-count">×${entry.count}</span> · 纪录 ${formatLength(entry.bestSize)}
            </div>
            <div class="jc-hint">${sp.desc}</div>
          `;
          card.addEventListener("click", () => {
            audio.play("click");
            this.openDetail(sp, entry, idxNo, rarity);
          });
        } else {
          const locs = sp.locations.map((l) => LOCATION_BY_ID[l]?.name ?? l).join(" / ");
          const times = sp.time.length >= 2 ? "全天（白日/星夜）" : sp.time.map((t) => TIME_LABELS[t] ?? t).join("·");
          const zones = sp.zones.map((z) => CONFIG.zones.labels[z]).join("·");
          card.innerHTML = `
            <div class="jc-top"><span class="jc-num">#${idxNo}</span></div>
            ${fishSVG(sp.look)}
            <div class="jc-name">？？？</div>
            <div class="jc-hint">出没：${locs}<br/>${times} · ${zones}</div>
          `;
        }
        grid.appendChild(card);
      }
      section.appendChild(grid);
      this.grid.appendChild(section);
    }
  }

  openDetail(sp, entry, idxNo, rarity) {
    this.closeDetail();
    const locs = sp.locations.map((l) => LOCATION_BY_ID[l]?.name ?? l).join(" / ");
    const times = sp.time.length >= 2 ? "全天（白日/星夜）" : sp.time.map((t) => TIME_LABELS[t] ?? t).join(" / ");
    const zones = sp.zones.map((z) => CONFIG.zones.labels[z]).join(" / ");
    const firstDate = entry.first ? new Date(entry.first).toLocaleDateString("zh-CN") : "—";
    const crownLarge = entry.crowns?.large || getSizeCrown(sp, entry.bestSize) === "large";

    const overlay = document.createElement("div");
    overlay.className = "comp-detail-overlay";
    overlay.innerHTML = `
      <div class="comp-detail-card" style="--rc:${rarity.color}">
        <div class="cd-head">
          <span class="cd-num">海洋图鉴 No.${idxNo}</span>
          <span class="cd-rarity" style="color:${rarity.color}">${rarity.label} · ${"★".repeat(rarity.stars)}</span>
        </div>
        <div class="cd-title">${sp.name}</div>
        <div class="cd-en">${sp.en || ""}</div>
        <div class="cd-art">${fishSVG(sp.look)}</div>
        <p class="cd-desc">${sp.desc}</p>
        <div class="cd-stats">
          <div><span>历史最大体长</span><b>${formatLength(entry.bestSize)} ${crownLarge ? "👑" : ""}</b></div>
          <div><span>历史最重纪录</span><b>${formatWeight(entry.bestWeight)}</b></div>
          <div><span>累计钓获次数</span><b>${entry.count} 次</b></div>
          <div><span>首次收录日期</span><b>${firstDate}</b></div>
          <div><span>出没水域</span><b>${locs}</b></div>
          <div><span>活跃时段 / 水层</span><b>${times} · ${zones}</b></div>
        </div>
        <button class="btn btn-primary cd-close">返回图鉴</button>
      </div>
    `;
    overlay.querySelector(".cd-close").addEventListener("click", () => {
      audio.play("click");
      this.closeDetail();
    });
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) this.closeDetail();
    });
    this.screen.appendChild(overlay);
    this.detailEl = overlay;
  }
}
