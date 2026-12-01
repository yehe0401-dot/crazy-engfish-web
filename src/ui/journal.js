// All-Species Fish Knowledge Codex V1 (全鱼种知识图鉴):
import { getAuthenticCaughtSpeciesCount, getAchievementsSummary } from "../systems/epicAchievements.js";
// - Retains all 100 species silhouettes, crowns, filters & Milestones
// - Adds per-species English vocabulary puzzle discovery (A-Z letters), golden highlight animation,
//   completed word pronunciation via existing Web Speech API, and spoiler-free puzzle tracking.

import { S, events } from "../state/gameState.js";
import { FISH_SPECIES, FISH_BY_ID, RARITIES, TIME_LABELS, getSizeCrown } from "../data/fishData.js";
import { LOCATIONS, LOCATION_BY_ID } from "../data/locationData.js";
import { CONFIG } from "../data/config.js";
import { audio } from "../audio/audioManager.js";
import { saveGame } from "../state/saveLoad.js";
import { formatLength, formatWeight, formatMoney } from "../utils/utils.js";
import { fishSVG } from "./fishSvg.js";
import {
  ensureFishKnowledgeState,
  getSpeciesKnowledgeProgress,
  getGlobalKnowledgeSummary,
  setTrackedKnowledgeWord,
} from "../systems/fishKnowledge.js";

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

const CAPTAIN_TUTORIAL_LINES = [
  "每一种鱼都藏着不同的英语单词。",
  "当你钓起一种新的字母属性鱼，就能点亮图鉴里所有对应的字母。",
  "如果不知道完整的单词，可以自己查字典，再回来寻找缺少的字母。",
  "试试看，你能不能完成一个属于自己的单词拼图？",
];

function renderMaskedWordHtml(word, masked, highlightLetter = null) {
  const hi = highlightLetter ? String(highlightLetter).toUpperCase() : null;
  const wChars = [...word];
  const mChars = [...masked];
  return mChars
    .map((ch, idx) => {
      if (ch === "*") {
        return `<span class="kf-ch kf-ch-hidden">*</span>`;
      }
      const isNew = hi && /[a-z]/i.test(wChars[idx]) && wChars[idx].toUpperCase() === hi;
      return `<span class="kf-ch ${isNew ? "kf-ch-new" : "kf-ch-lit"}">${ch}</span>`;
    })
    .join("");
}

export class JournalUI {
  constructor(onClose) {
    this.onClose = onClose;
    this.screen = $("screen-journal");
    this.grid = $("journal-grid");
    this.stats = $("journal-stats");
    this.filterStatus = "all"; // all | caught | uncaught | completed
    this.filterLoc = "all";
    this.filterRarity = "all";
    this.detailEl = null;

    $("journal-close").addEventListener("click", () => {
      audio.play("click");
      this.closeDetail();
      this.onClose();
    });
  }

  open(opts = {}) {
    ensureFishKnowledgeState(S);
    this.screen.classList.remove("hidden");
    this.render();
    if (opts.speciesId) {
      this.openSpeciesById(opts.speciesId, opts);
    }
  }

  openSpeciesById(speciesId, opts = {}) {
    const sp = FISH_BY_ID[speciesId];
    if (!sp) return false;
    ensureFishKnowledgeState(S);
    const entry = S.journal[sp.id] || {
      count: 1,
      bestSize: sp.size[0],
      bestWeight: sp.weight[0],
      first: Date.now(),
      crowns: { large: false, small: false },
    };
    const idxNo = String(FISH_SPECIES.indexOf(sp) + 1).padStart(2, "0");
    const rarity = RARITIES[sp.rarity] || RARITIES.common;
    this.openDetail(sp, entry, idxNo, rarity, opts);
    return true;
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
    if (S.milestonesClaimed.includes(m.count) || getAuthenticCaughtSpeciesCount(S) < m.count) return;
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
    ensureFishKnowledgeState(S);
    const discovered = getAuthenticCaughtSpeciesCount(S);
    const total = FISH_SPECIES.length;
    const pct = Math.round((discovered / total) * 100);
    const summary = getGlobalKnowledgeSummary(S);
    const wordPct = summary.totalWords ? Math.round((summary.completedWords / summary.totalWords) * 100) : 0;
    const crowns = Object.values(S.journal).reduce(
      (acc, e) => acc + (e.crowns?.large ? 1 : 0) + (e.crowns?.small ? 1 : 0),
      0
    );

    this.stats.textContent = `鱼种 ${discovered}/${total} (${pct}%) · 词汇 ${summary.completedWords}/${summary.totalWords} (${wordPct}%) · 皇冠 ${crowns} · 「${this.getTitle(discovered)}」`;
    this.grid.innerHTML = "";

    // 0. First-open brief feature intro (for legacy or new saves once)
    if (S.knowledgeMeta && !S.knowledgeMeta.introSeen) {
      const intro = document.createElement("div");
      intro.className = "kf-intro-banner";
      intro.innerHTML = `
        <div class="kf-intro-text">
          <strong>📖 全鱼种英语知识图鉴已开启</strong>
          <span>每种鱼都藏着专属英语单词。捕获带 A–Z 字母属性的鱼，会自动点亮该鱼种全部词库中对应的字母；系统不公布答案，遇到未知单词可查字典后再定向捕获！</span>
        </div>
        <button class="btn btn-sm kf-intro-dismiss">知道了</button>
      `;
      intro.querySelector(".kf-intro-dismiss").addEventListener("click", () => {
        audio.play("click");
        S.knowledgeMeta.introSeen = true;
        saveGame();
        intro.remove();
      });
      this.grid.appendChild(intro);
    }

    // 1. Compendium Progress (Species + Knowledge Vocabulary) & Milestones Bar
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
        <span class="comp-progress-label">鱼种收录</span>
        <div class="comp-progress-track"><div class="comp-progress-fill" style="width:${pct}%"></div></div>
        <span class="comp-progress-num">${discovered}/${total}</span>
      </div>
      <div class="comp-progress-row">
        <span class="comp-progress-label">知识词汇</span>
        <div class="comp-progress-track"><div class="comp-progress-fill kf-fill-word" style="width:${wordPct}%"></div></div>
        <span class="comp-progress-num">${summary.completedWords}/${summary.totalWords}</span>
      </div>
      <div class="kf-global-metrics">
        <span>🔤 累计发现字母属性 <b>${summary.totalLetterDiscoveries}</b></span>
        <span>✨ 已点亮知识碎片 <b>${summary.litPositions}/${summary.totalPositions}</b></span>
        <span>🏆 已完结鱼种图鉴 <b>${summary.completedSpecies}/${total}</b></span>
      </div>
      <div class="comp-milestones">
        <span class="ms-title">收集里程碑</span>
        <div class="ms-list">${msHtml}</div>
      <div class="comp-milestones" style="margin-top:8px">${getAchievementsSummary(S).map((a) => `<span class="ms-chip ${a.unlocked ? "claimed" : ""}" title="${a.desc}">${a.unlocked ? "🏆" : "🔒"} ${a.title} (${a.progress}/${a.target})</span>`).join("")}</div>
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
        <button class="f-btn${this.filterStatus === "caught" ? " active" : ""}" data-val="caught">已发现 (${discovered})</button>
        <button class="f-btn${this.filterStatus === "uncaught" ? " active" : ""}" data-val="uncaught">未发现 (${total - discovered})</button>
        <button class="f-btn${this.filterStatus === "completed" ? " active" : ""}" data-val="completed">词库完结 (${summary.completedSpecies})</button>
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
      if (this.filterStatus === "completed") {
        const prog = getSpeciesKnowledgeProgress(S, sp.id);
        if (!prog.isSpeciesComplete) return false;
      }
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
        const prog = getSpeciesKnowledgeProgress(S, sp.id);
        const card = document.createElement("div");
        card.className = `journal-card${entry ? " unlocked" : " locked"}${prog.isSpeciesComplete ? " kf-complete" : ""}`;
        card.style.setProperty("--rc", rarity.color);

        if (entry) {
          const crownLarge = entry.crowns?.large || getSizeCrown(sp, entry.bestSize) === "large";
          const crownSmall = entry.crowns?.small;
          const crownHtml = `${crownLarge ? '<span class="crown-badge gold" title="大金冠">👑</span>' : ""}${crownSmall ? '<span class="crown-badge silver" title="小金冠">✦</span>' : ""}${prog.isSpeciesComplete ? '<span class="kf-done-badge" title="知识图鉴已完结">📖✓</span>' : ""}`;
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
            <div class="jc-vocab-bar">
              <span>词汇 ${prog.completedWords}/${prog.totalWords}</span>
              <span>字母 ${prog.discoveredLetterCount}</span>
            </div>
          `;
          card.addEventListener("click", () => {
            audio.play("click");
            this.openDetail(sp, entry, idxNo, rarity);
          });
        } else {
          // Undiscovered species: stay hidden silhouette, NEVER expose its English vocabulary!
          const locs = sp.locations.map((l) => LOCATION_BY_ID[l]?.name ?? l).join(" / ");
          const zones = sp.zones.map((z) => CONFIG.zones.labels[z]).join("·");
          card.innerHTML = `
            <div class="jc-top"><span class="jc-num">#${idxNo}</span></div>
            ${fishSVG(sp.look)}
            <div class="jc-name">？？？</div>
            <div class="jc-hint">出没：${locs}<br/>水层：${zones} · 待探索</div>
          `;
        }
        grid.appendChild(card);
      }
      section.appendChild(grid);
      this.grid.appendChild(section);
    }
  }

  openDetail(sp, entry, idxNo, rarity, opts = {}) {
    this.closeDetail();
    ensureFishKnowledgeState(S);
    const prog = getSpeciesKnowledgeProgress(S, sp.id);
    const locs = sp.locations.map((l) => LOCATION_BY_ID[l]?.name ?? l).join(" / ");
    const times = sp.time.length >= 2 ? "全天（白日/星夜）" : sp.time.map((t) => TIME_LABELS[t] ?? t).join(" / ");
    const zones = sp.zones.map((z) => CONFIG.zones.labels[z]).join(" / ");
    const crownLarge = entry.crowns?.large || getSizeCrown(sp, entry.bestSize) === "large";
    const highlightLetter = opts.highlightLetter ? String(opts.highlightLetter).toUpperCase() : null;
    const isCaptainTutorial = Boolean(opts.captainTutorial);

    const lettersHtml = prog.discoveredLetters.length
      ? prog.discoveredLetters
          .map((l) => `<span class="kf-letter-chip${highlightLetter === l ? " is-new" : ""}">${l}</span>`)
          .join("")
      : `<span class="kf-letter-empty">尚未发现字母属性，钓起带 A–Z 字母的${sp.name}即可点亮！</span>`;

    const tracked = S.trackedKnowledgeWord;
    const wordsHtml = prog.words
      .map((w) => {
        const isTracked = tracked && tracked.speciesId === sp.id && tracked.wordId === w.id;
        const puzzleHtml = renderMaskedWordHtml(w.word, w.masked, highlightLetter);
        return `
          <div class="kf-word-row${w.isComplete ? " is-complete" : ""}${isTracked ? " is-tracked" : ""}">
            <div class="kf-word-main">
              <span class="kf-word-zh">【${w.meaningZh}】</span>
              <span class="kf-word-puzzle">${puzzleHtml}</span>
              ${w.isComplete ? '<span class="kf-word-check" title="已完成">✓</span>' : ""}
            </div>
            <div class="kf-word-actions">
              ${w.isComplete ? `<button class="btn btn-sm kf-speak-btn" data-word="${w.word}" title="播放英语发音">🔊</button>` : ""}
              <button class="btn btn-sm kf-track-btn${isTracked ? " active" : ""}" data-wid="${w.id}">${isTracked ? "取消追踪" : "📌 追踪"}</button>
            </div>
          </div>
        `;
      })
      .join("");

    const tutorialHtml = isCaptainTutorial
      ? `
        <div class="kf-captain-box">
          <div class="kf-captain-title">⚓ 船长教学 · 鱼类知识图鉴</div>
          ${CAPTAIN_TUTORIAL_LINES.map((line) => `<p>「${line}」</p>`).join("")}
        </div>
      `
      : "";

    const fragPct = prog.totalPositions ? Math.round((prog.litPositions / prog.totalPositions) * 100) : 0;

    const overlay = document.createElement("div");
    overlay.className = "comp-detail-overlay";
    overlay.innerHTML = `
      <div class="comp-detail-card kf-detail-card" style="--rc:${rarity.color}">
        <div class="cd-head">
          <span class="cd-num">知识图鉴 No.${idxNo}</span>
          <span class="cd-rarity" style="color:${rarity.color}">${rarity.label} · ${"★".repeat(rarity.stars)}</span>
        </div>
        ${tutorialHtml}
        <div class="kf-detail-top">
          <div class="cd-art kf-art">${fishSVG(sp.look)}</div>
          <div class="kf-detail-info">
            <div class="cd-title">${sp.name}${prog.isSpeciesComplete ? ' <span class="kf-done-badge">✓ 完结</span>' : ""}</div>
            <div class="cd-en">${sp.en || ""}</div>
            <div class="kf-habitat">栖息地：${locs} · ${times} · ${zones}</div>
            <div class="kf-mini-stats">最大 ${formatLength(entry.bestSize)}${crownLarge ? " 👑" : ""} · 最重 ${formatWeight(entry.bestWeight)} · 钓获 ×${entry.count}</div>
          </div>
        </div>

        <div class="kf-section">
          <div class="kf-sec-head">
            <span>已发现字母属性（A–Z）</span>
            <b>${prog.discoveredLetterCount} 个</b>
          </div>
          <div class="kf-letter-list">${lettersHtml}</div>
        </div>

        <div class="kf-section">
          <div class="kf-sec-head">
            <span>专属英语词汇拼图</span>
            <b>完整 ${prog.completedWords}/${prog.totalWords} · 碎片 ${prog.litPositions}/${prog.totalPositions} (${fragPct}%)</b>
          </div>
          <div class="kf-clue-note">仅显示中文线索与已发现字母，遇到未知单词可查字典后再回海里定向捕获对应字母鱼！</div>
          <div class="kf-word-list">${wordsHtml}</div>
        </div>

        <button class="btn btn-primary cd-close">${isCaptainTutorial ? "关闭图鉴，继续自由钓鱼" : "返回图鉴"}</button>
      </div>
    `;

    overlay.querySelectorAll(".kf-speak-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        audio.speakEnglish(btn.dataset.word);
      });
    });

    overlay.querySelectorAll(".kf-track-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        audio.play("click");
        const wid = btn.dataset.wid;
        const already = S.trackedKnowledgeWord && S.trackedKnowledgeWord.speciesId === sp.id && S.trackedKnowledgeWord.wordId === wid;
        if (already) {
          setTrackedKnowledgeWord(S, null, null);
          events.emit("toast", { msg: "已取消词汇拼图追踪", kind: "info" });
        } else {
          setTrackedKnowledgeWord(S, sp.id, wid);
          events.emit("toast", { msg: `已追踪【${sp.name}】的词汇拼图！`, kind: "gold" });
        }
        saveGame();
        events.emit("knowledge:track");
        this.openDetail(sp, entry, idxNo, rarity, { ...opts, highlightLetter: null });
      });
    });

    overlay.querySelector(".cd-close").addEventListener("click", () => {
      audio.play("click");
      this.closeDetail();
      if (isCaptainTutorial) {
        this.onClose();
      }
    });
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) {
        audio.play("click");
        this.closeDetail();
        if (isCaptainTutorial) {
          this.onClose();
        }
      }
    });

    this.screen.appendChild(overlay);
    this.detailEl = overlay;
  }
}
