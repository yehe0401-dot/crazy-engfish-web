// Reusable Interactive English Joke Theater UI (3 选 1 猜答案 → 揭晓笑点与英语知识点)
// Shared by Tavern (渔人茶馆), Beach Treasure (沙滩寻宝), Drift Bottle & Sea Monster.

import { englishHub, JOKE_CATEGORY_LABELS, JOKE_LEVELS, ensureEnglishProgress } from "../data/englishHub.js";
import { S, events } from "../state/gameState.js";
import { saveGame } from "../state/saveLoad.js";
import { audio } from "../audio/audioManager.js";

function buildChoices(joke) {
  const pool = englishHub.jokes.filter((x) => x.id !== joke.id && x.answer_en !== joke.answer_en);
  const sameCat = pool.filter((x) => x.category === joke.category);
  const distractors = [];
  const src = sameCat.length >= 2 ? sameCat : pool;
  const copy = [...src];
  while (distractors.length < 2 && copy.length > 0) {
    const idx = Math.floor(Math.random() * copy.length);
    distractors.push(copy.splice(idx, 1)[0]);
  }
  const options = [
    { id: joke.id, en: joke.answer_en, zh: joke.answer_zh, correct: true },
    ...distractors.map((d) => ({ id: d.id, en: d.answer_en, zh: d.answer_zh, correct: false })),
  ];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

export function mountJokeTheater(container, opts = {}) {
  const state = {
    category: opts.defaultCategory || "all",
    level: opts.defaultLevel || "all",
    favoritesOnly: false,
    joke: opts.initialJoke || null,
    choices: [],
    pickedId: null,
    pickedCorrect: null,
    revealed: false,
    showZhHint: false,
    compact: Boolean(opts.compact),
    showFilters: opts.showFilters !== false,
    title: opts.title || "✦ 英语笑话猜猜乐（先选答案，再看笑点）",
  };

  const resetJoke = (nextJoke) => {
    state.joke = nextJoke;
    state.choices = nextJoke ? buildChoices(nextJoke) : [];
    state.pickedId = null;
    state.pickedCorrect = null;
    state.revealed = false;
    state.showZhHint = false;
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
        resetJoke(englishHub.drawJoke({
          category: state.category,
          level: state.level,
          favoritesOnly: state.favoritesOnly,
        }));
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
          resetJoke(englishHub.drawJoke({
            category: state.category,
            level: state.level,
            favoritesOnly: state.favoritesOnly,
          }));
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
        resetJoke(englishHub.drawJoke({
          category: state.category,
          level: state.level,
          favoritesOnly: state.favoritesOnly,
        }));
        render();
      });
      filters.append(favBtn);
      root.append(filters);
    }

    if (!state.joke) {
      const empty = document.createElement("p");
      empty.className = "joke-empty";
      empty.textContent = state.favoritesOnly
        ? "收藏夹里还没有笑话，先去猜几条并点「⭐ 收藏」吧！"
        : "正在加载英语笑话库…";
      root.append(empty);
      return;
    }

    const j = state.joke;
    const fav = englishHub.isFavorite(j.id);
    if (!state.choices.length) state.choices = buildChoices(j);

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

    // 3-Choice Multiple-Choice Guessing Options!
    const choiceList = document.createElement("div");
    choiceList.className = "joke-choices";
    const letters = ["A", "B", "C"];
    state.choices.forEach((opt, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      let cls = "btn joke-choice-btn";
      if (state.revealed) {
        if (opt.correct) cls += " is-correct";
        else if (state.pickedId === opt.id) cls += " is-wrong";
      }
      btn.className = cls;
      btn.disabled = state.revealed;
      btn.innerHTML = `<span class="joke-opt-letter">${letters[idx]}</span><span class="joke-opt-text">${opt.en}${state.showZhHint || state.revealed ? `<small>${opt.zh}</small>` : ""}</span>`;
      btn.addEventListener("click", () => {
        if (state.revealed) return;
        state.pickedId = opt.id;
        state.pickedCorrect = opt.correct;
        state.revealed = true;
        const el = ensureEnglishProgress();
        const firstTime = !el.revealedJokes.includes(j.id);
        englishHub.markRevealed(j.id);
        if (opt.correct) {
          audio.play("catch");
          if (firstTime) {
            S.profile.money += 15;
            S.stats.earned += 15;
            events.emit("money", { money: S.profile.money, delta: 15 });
            saveGame();
          }
        } else {
          audio.play("plip");
        }
        audio.speakEnglish(j.answer_en, 0.9);
        render();
      });
      choiceList.append(btn);
    });
    card.append(choiceList);

    if (state.revealed) {
      const ans = document.createElement("div");
      ans.className = "joke-answer-box";
      const verdictLine = state.pickedCorrect === true
        ? `<div class="joke-verdict ok">🎉 猜对啦！获得科普鼓励 🪙 +15 金币！</div>`
        : state.pickedCorrect === false
          ? `<div class="joke-verdict">😄 差一点就猜中啦！一起来看看真正笑点：</div>`
          : "";
      ans.innerHTML = `
        ${verdictLine}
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
      addBtn("🔊 朗读问题", () => {
        audio.speakEnglish(j.question_en, 0.9);
      }, "btn fantasy-btn-gold");

      if (!state.showZhHint) {
        addBtn("👀 显示中文提示", () => {
          state.showZhHint = true;
          render();
        });
      }

      addBtn("跳过直接看答案", () => {
        state.revealed = true;
        englishHub.markRevealed(j.id);
        audio.speakEnglish(j.answer_en, 0.9);
        render();
      });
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
        resetJoke(englishHub.drawJoke({
          category: state.category,
          level: state.level,
          favoritesOnly: state.favoritesOnly,
          excludeId: j.id,
        }));
        audio.play("click");
        render();
      });
    }

    root.append(controls);
  };

  englishHub.ensureLoaded().then(() => {
    if (!state.joke) {
      resetJoke(englishHub.drawJoke({
        category: state.category,
        level: state.level,
        favoritesOnly: state.favoritesOnly,
      }));
    }
    render();
  });

  render();
  return { root, rerender: render };
}
