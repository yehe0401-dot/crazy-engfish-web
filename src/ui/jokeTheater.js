// Reusable Interactive English Joke Theater UI (先猜答案，再揭晓笑点与英语知识点)
// Shared by Tavern (渔人茶馆), Beach Treasure (沙滩寻宝), Drift Bottle & Sea Monster.

import { englishHub, JOKE_CATEGORY_LABELS, JOKE_LEVELS } from "../data/englishHub.js";
import { audio } from "../audio/audioManager.js";

export function mountJokeTheater(container, opts = {}) {
  const state = {
    category: opts.defaultCategory || "all",
    level: opts.defaultLevel || "all",
    favoritesOnly: false,
    joke: opts.initialJoke || null,
    revealed: false,
    showZhHint: false,
    compact: Boolean(opts.compact),
    showFilters: opts.showFilters !== false,
    title: opts.title || "✦ 英语笑话挑战（先猜答案，再揭晓笑点）",
  };

  const root = document.createElement("div");
  root.className = "joke-theater" + (state.compact ? " joke-compact" : "");
  container.append(root);

  const render = () => {
    root.replaceChildren();
    const stats = englishHub.getStats();

    const head = document.createElement("div");
    head.className = "joke-head";
    head.innerHTML = `
      <span class="joke-title">${state.title}</span>
      <span class="joke-progress">已学 <b>${stats.studied}</b> / ${stats.total || 100} · ⭐ ${stats.favorites}</span>
    `;
    root.append(head);

    if (state.showFilters) {
      const filters = document.createElement("div");
      filters.className = "joke-filters";

      const catSelect = document.createElement("select");
      catSelect.className = "joke-select";
      catSelect.setAttribute("aria-label", "选择笑话主题");
      for (const [key, label] of Object.entries(JOKE_CATEGORY_LABELS)) {
        const opt = document.createElement("option");
        opt.value = key;
        opt.textContent = label;
        if (key === state.category) opt.selected = true;
        catSelect.append(opt);
      }
      catSelect.addEventListener("change", () => {
        state.category = catSelect.value;
        state.joke = englishHub.drawJoke({
          category: state.category,
          level: state.level,
          favoritesOnly: state.favoritesOnly,
        });
        state.revealed = false;
        state.showZhHint = false;
        render();
      });
      filters.append(catSelect);

      for (const lv of JOKE_LEVELS) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-sm joke-chip" + (state.level === lv ? " active" : "");
        btn.textContent = lv === "all" ? "全部难度" : lv;
        btn.addEventListener("click", () => {
          state.level = lv;
          state.joke = englishHub.drawJoke({
            category: state.category,
            level: state.level,
            favoritesOnly: state.favoritesOnly,
          });
          state.revealed = false;
          state.showZhHint = false;
          render();
        });
        filters.append(btn);
      }

      const favBtn = document.createElement("button");
      favBtn.type = "button";
      favBtn.className = "btn btn-sm joke-chip" + (state.favoritesOnly ? " active" : "");
      favBtn.textContent = state.favoritesOnly ? "⭐ 已筛收藏" : "☆ 收藏夹";
      favBtn.addEventListener("click", () => {
        state.favoritesOnly = !state.favoritesOnly;
        state.joke = englishHub.drawJoke({
          category: state.category,
          level: state.level,
          favoritesOnly: state.favoritesOnly,
        });
        state.revealed = false;
        state.showZhHint = false;
        render();
      });
      filters.append(favBtn);
      root.append(filters);
    }

    if (!state.joke) {
      const empty = document.createElement("p");
      empty.className = "joke-empty";
      empty.textContent = state.favoritesOnly
        ? "收藏夹里还没有笑话，先去听几条并点「⭐ 收藏」吧！"
        : "正在加载英语笑话库…";
      root.append(empty);
      return;
    }

    const j = state.joke;
    const fav = englishHub.isFavorite(j.id);

    const card = document.createElement("div");
    card.className = "joke-card";
    card.innerHTML = `
      <div class="joke-meta">
        <span class="fantasy-word-chip">${j.id}</span>
        <span class="joke-tag">${j.level}</span>
        <span class="joke-tag">${JOKE_CATEGORY_LABELS[j.category] || j.category}</span>
        ${j.keyword ? `<span class="joke-tag joke-kw">🔑 ${j.keyword}</span>` : ""}
      </div>
      <div class="joke-q-en">${j.question_en}</div>
      ${state.showZhHint || state.revealed ? `<div class="joke-q-zh">${j.question_zh}</div>` : ""}
    `;
    root.append(card);

    if (state.revealed) {
      const ans = document.createElement("div");
      ans.className = "joke-answer-box";
      ans.innerHTML = `
        <div class="joke-a-en">💡 ${j.answer_en}</div>
        <div class="joke-a-zh">${j.answer_zh}</div>
        <div class="joke-explain"><b>笑点与词义解析：</b>${j.explanation_zh}</div>
      `;
      card.append(ans);
    }

    const controls = document.createElement("div");
    controls.className = "joke-controls";

    const addBtn = (label, onClick, cls = "btn fantasy-btn-ghost") => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      b.textContent = label;
      b.addEventListener("click", onClick);
      controls.append(b);
      return b;
    };

    if (!state.revealed) {
      addBtn("✨ 我猜好了，揭晓答案", () => {
        state.revealed = true;
        englishHub.markRevealed(j.id);
        audio.play("catch");
        audio.speakEnglish(j.answer_en, 0.9);
        render();
      }, "btn fantasy-btn-gold");

      addBtn("🔊 朗读问题", () => {
        audio.speakEnglish(j.question_en, 0.9);
      });

      if (!state.showZhHint) {
        addBtn("👀 问题中文提示", () => {
          state.showZhHint = true;
          render();
        });
      }
    } else {
      addBtn("🔊 重播完整英文", () => {
        audio.speakEnglish(`${j.question_en} ... ${j.answer_en}`, 0.9);
      }, "btn fantasy-btn-gold");

      addBtn(fav ? "⭐ 已收藏" : "☆ 收藏这条", () => {
        englishHub.toggleFavorite(j.id);
        audio.play("click");
        render();
      });

      addBtn("🎲 下一条笑话", () => {
        state.joke = englishHub.drawJoke({
          category: state.category,
          level: state.level,
          favoritesOnly: state.favoritesOnly,
          excludeId: j.id,
        });
        state.revealed = false;
        state.showZhHint = false;
        audio.play("click");
        render();
      });
    }

    root.append(controls);
  };

  // Load pack lazily if needed, then pick initial joke
  englishHub.ensureLoaded().then(() => {
    if (!state.joke) {
      state.joke = englishHub.drawJoke({
        category: state.category,
        level: state.level,
        favoritesOnly: state.favoritesOnly,
      });
    }
    render();
  });

  render();
  return { root, rerender: render };
}
