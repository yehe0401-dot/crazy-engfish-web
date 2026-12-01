import { FIXED_REEFS, STARTER_REEF, ISLAND_QUEST_REEF_ID, reefProfile } from "./reefFishing.js";
import { ISLAND_BUILD_STONE } from "./vesselData.js";
import { FISH_BY_ID } from "./fishData.js";
import { SEA_WORDS } from "./seaWords.js";

const sources = [STARTER_REEF, ...FIXED_REEFS.filter(reef => !reef.buildable && reef.id !== ISLAND_QUEST_REEF_ID)].map(reefProfile);
const wordBanks = Object.fromEntries(Object.entries(SEA_WORDS).map(([sea, words]) =>
  [sea, words.filter(word => word !== "cat" && word.length >= 3 && word.length <= 4)]));
const profiles = new Map(sources.map(reef => [reef.id, reef]));
const CAT_RECIPE = [
  { letter: "c", reefId: "sunlit-1" },
  { letter: "a", reefId: STARTER_REEF.id },
  { letter: "t", reefId: "sunlit-3" },
];

function keyNumber(id) {
  let n = 0;
  for (const char of id) n = (Math.imul(n, 31) + char.charCodeAt(0)) >>> 0;
  return n;
}

function ingredient(source, letter, i = 0) {
  const bank = source.fishTable.filter(([id]) => FISH_BY_ID[id].rarity === "common" && FISH_BY_ID[id].zones.includes("shallow"));
  const [speciesId] = (bank.length ? bank : source.fishTable)[i % (bank.length || source.fishTable.length)];
  return { source, letter, speciesId };
}

export function isBuildSite(reef) {
  return Boolean(reef?.fishTable && reef.id !== STARTER_REEF.id && !reef.reserve);
}

export function islandRecipe(reef) {
  if (!isBuildSite(reef)) return null;
  if (reef.id === ISLAND_QUEST_REEF_ID) {
    return {
      word: "cat", stone: ISLAND_BUILD_STONE, quest: true,
      ingredients: CAT_RECIPE.map(({ letter, reefId }) => ({
        ...ingredient(profiles.get(reefId), letter),
        credit: letter === "a",
      })),
    };
  }
  const nearby = sources.filter(source => source.sea === reef.sea);
  if (!nearby.length) return null;
  const seed = keyNumber(reef.id);
  const words = wordBanks[reef.sea] ?? wordBanks.coral_reef;
  const word = words[seed % words.length];
  return {
    word, stone: ISLAND_BUILD_STONE, quest: false,
    ingredients: [...word].map((letter, i) => ingredient(nearby[(seed + i) % nearby.length], letter, seed + i)),
  };
}

export function checkIslandRecipe(state, recipe) {
  if (!recipe) return null;
  const ids = new Set();
  const lines = recipe.ingredients.map(part => {
    const credit = part.credit && state.adventure.catCredit;
    const item = credit ? -1 : state.inventory.findIndex((fish, i) =>
      !ids.has(i) && fish.letter === part.letter && fish.reefId === part.source.id &&
      fish.speciesId === part.speciesId);
    if (item >= 0) ids.add(item);
    return { ...part, ready: Boolean(credit || item >= 0), usedCredit: Boolean(credit) };
  });
  const allowed = !recipe.quest || (!state.adventure.cat.islandId && ["build", "complete"].includes(state.islandQuest.stage));
  const ready = allowed && state.materials.stone >= recipe.stone && lines.every(line => line.ready);
  return { lines, ready, allowed, ids };
}

export function needsCatIngredient(state) {
  const recipe = islandRecipe(reefProfile(FIXED_REEFS.find(reef => reef.id === ISLAND_QUEST_REEF_ID)));
  return checkIslandRecipe(state, recipe).lines.find(line => !line.ready);
}

const THEME_ISLAND_WORDS = Object.freeze({
  apple: { word: "apple", themeLabel: "苹果主题岛", stone: ISLAND_BUILD_STONE },
  coral: { word: "coral", themeLabel: "珊瑚主题岛", stone: ISLAND_BUILD_STONE },
});

/**
 * Builds a curated theme island recipe (e.g., APPLE island requiring 5 real letter fish A-P-P-L-E,
 * including two separate physical 'p' fish per GAME_DESIGN_MASTER §3.3).
 */
export function buildThemeIslandRecipe(themeWord = "apple", reef = null) {
  const key = String(themeWord || "apple").trim().toLowerCase();
  const def = THEME_ISLAND_WORDS[key] || { word: key, themeLabel: `${key.toUpperCase()} 主题岛`, stone: ISLAND_BUILD_STONE };
  const pool = reef?.sea ? sources.filter((s) => s.sea === reef.sea) : sources;
  const activePool = pool.length ? pool : sources;
  const seed = keyNumber(reef?.id || `theme_${def.word}`);
  return {
    word: def.word,
    themeLabel: def.themeLabel,
    stone: def.stone,
    quest: false,
    isThemeIsland: true,
    ingredients: [...def.word].map((letter, i) => ingredient(activePool[(seed + i) % activePool.length], letter, seed + i)),
  };
}

export function coordinateLabel(point) {
  return "X " + Math.round(point.x) + " / Z " + Math.round(point.z);
}
