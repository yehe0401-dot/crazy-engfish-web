// Unified English Learning Content Center (数据与逻辑分离，支持按需加载与万级扩展)
// Shared by Tavern (渔人茶馆), Beach Treasure (沙滩寻宝), Drift Bottle (漂流瓶) & Sea Monster (海怪).

import { S } from "../state/gameState.js";
import { saveGame } from "../state/saveLoad.js";

const MANIFEST_URL = "./assets/data/english_content_manifest.json";
const UNSAFE_RE = /\b(porn|nsfw|suicide|kill\s+yourself|slur|fuck|shit|bitch|bastard)\b/i;

export const JOKE_CATEGORY_LABELS = {
  all: "全部主题",
  ocean: "海洋航海",
  tavern: "海滨酒馆",
  beach_treasure: "沙滩寻宝",
  sea_monster: "海怪奇遇",
  animals: "可爱动物",
  food: "美食点心",
  school: "校园生活",
  daily_life: "日常趣事",
  weather: "天气自然",
};

export const JOKE_LEVELS = ["all", "A1", "A2", "B1"];

export function ensureEnglishProgress() {
  if (!S.englishLearning || typeof S.englishLearning !== "object") {
    S.englishLearning = {};
  }
  const el = S.englishLearning;
  if (!Array.isArray(el.seenJokes)) el.seenJokes = [];
  if (!Array.isArray(el.favoriteJokes)) el.favoriteJokes = [];
  if (!Array.isArray(el.revealedJokes)) el.revealedJokes = [];
  if (!el.treasures || typeof el.treasures !== "object") el.treasures = {};
  if (!el.dugSpots || typeof el.dugSpots !== "object") el.dugSpots = {};
  if (typeof el.totalStudied !== "number") el.totalStudied = el.revealedJokes.length;
  return el;
}

function isFamilySafeJoke(j) {
  if (!j || !j.id || !j.question_en || !j.answer_en) return false;
  const text = `${j.question_en} ${j.answer_en} ${j.question_zh || ""} ${j.answer_zh || ""}`;
  return !UNSAFE_RE.test(text);
}

class EnglishContentHub {
  constructor() {
    this.manifest = null;
    this.jokes = [];
    this.jokeById = new Map();
    this.loadedPacks = new Set();
    this.loadingPromise = null;
  }

  /** Lazy-load manifest & initial joke pack on demand (zero main-bundle code bloat). */
  async ensureLoaded() {
    if (this.jokes.length > 0) return this.jokes;
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = (async () => {
      try {
        const mRes = await fetch(MANIFEST_URL);
        if (mRes.ok) this.manifest = await mRes.json();
      } catch {
        this.manifest = null;
      }
      const packs = this.manifest?.packs?.filter((p) => p.type === "jokes") || [
        { id: "jokes_vol1", path: "./assets/data/english_jokes_vol1.json" },
      ];
      for (const pack of packs) {
        await this.loadPack(pack);
      }
      return this.jokes;
    })().finally(() => {
      this.loadingPromise = null;
    });
    return this.loadingPromise;
  }

  async loadPack(pack) {
    if (!pack?.path || this.loadedPacks.has(pack.id)) return;
    try {
      const res = await fetch(pack.path);
      if (!res.ok) return;
      const payload = await res.json();
      const list = Array.isArray(payload?.jokes) ? payload.jokes : [];
      for (const item of list) {
        if (!isFamilySafeJoke(item) || this.jokeById.has(item.id)) continue;
        const normalized = {
          id: item.id,
          category: item.category || "ocean",
          level: item.level || "A2",
          keyword: item.keyword || "",
          question_en: item.question_en,
          answer_en: item.answer_en,
          question_zh: item.question_zh || "",
          answer_zh: item.answer_zh || "",
          explanation_zh: item.explanation_zh || "",
          packId: pack.id,
          safetyStatus: "approved_all_ages",
        };
        this.jokeById.set(normalized.id, normalized);
        this.jokes.push(normalized);
      }
      this.loadedPacks.add(pack.id);
    } catch {
      /* gracefully degrade if offline and uncached */
    }
  }

  getFiltered({ category = "all", level = "all", favoritesOnly = false } = {}) {
    const el = ensureEnglishProgress();
    const favSet = new Set(el.favoriteJokes);
    return this.jokes.filter((j) => {
      if (category !== "all" && j.category !== category) return false;
      if (level !== "all" && j.level !== level) return false;
      if (favoritesOnly && !favSet.has(j.id)) return false;
      return true;
    });
  }

  /**
   * Draw a random joke avoiding previously seen ones until the pool cycles.
   * Shared entry point for Tavern, Beach Treasure, Drift Bottle & Sea Monster!
   */
  drawJoke({ category = "all", level = "all", favoritesOnly = false, excludeId = null } = {}) {
    const el = ensureEnglishProgress();
    let pool = this.getFiltered({ category, level, favoritesOnly });
    if (!pool.length && category !== "all") {
      pool = this.getFiltered({ category: "all", level, favoritesOnly });
    }
    if (!pool.length) return null;

    const seenSet = new Set(el.seenJokes);
    let fresh = pool.filter((j) => !seenSet.has(j.id) && j.id !== excludeId);
    if (!fresh.length) {
      // Pool exhausted: clear seen flags only for this pool so players can cycle smoothly
      const poolIds = new Set(pool.map((j) => j.id));
      el.seenJokes = el.seenJokes.filter((id) => !poolIds.has(id));
      fresh = pool.filter((j) => j.id !== excludeId);
      if (!fresh.length) fresh = pool;
    }

    const picked = fresh[Math.floor(Math.random() * fresh.length)];
    if (picked && !el.seenJokes.includes(picked.id)) {
      el.seenJokes.push(picked.id);
      saveGame();
    }
    return picked;
  }

  markRevealed(jokeId) {
    if (!jokeId) return;
    const el = ensureEnglishProgress();
    if (!el.revealedJokes.includes(jokeId)) {
      el.revealedJokes.push(jokeId);
      el.totalStudied = el.revealedJokes.length;
      saveGame();
    }
  }

  isFavorite(jokeId) {
    return ensureEnglishProgress().favoriteJokes.includes(jokeId);
  }

  toggleFavorite(jokeId) {
    if (!jokeId) return false;
    const el = ensureEnglishProgress();
    const idx = el.favoriteJokes.indexOf(jokeId);
    if (idx >= 0) {
      el.favoriteJokes.splice(idx, 1);
      saveGame();
      return false;
    }
    el.favoriteJokes.push(jokeId);
    saveGame();
    return true;
  }

  getStats() {
    const el = ensureEnglishProgress();
    return {
      total: this.jokes.length,
      studied: el.revealedJokes.length,
      favorites: el.favoriteJokes.length,
      treasures: Object.keys(el.treasures).length,
    };
  }
}

export const englishHub = new EnglishContentHub();
