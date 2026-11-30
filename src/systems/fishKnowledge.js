// Pure, DOM-free core engine for the All-Species Fish Knowledge Codex V1.
// - Per-species independent A-Z letter discovery (max 26 letters per species).
// - Dynamic word puzzle calculation (never duplicates per-word letter states in saves).
// - Permanent knowledge progress separated from inventory/selling/island building.
// - Zero-leakage tracking (never reveals hidden letters or unlit fog coordinates).

import { FISH_SPECIES, FISH_BY_ID } from "../data/fishData.js";
import { LOCATION_BY_ID } from "../data/locationData.js";
import { getSpeciesVocabulary } from "../data/fishKnowledgeVocab.js";
import { isChartRevealed } from "./chartFog.js";

const LETTER_RE = /^[A-Z]$/;

// Approximate representative world points for the 4 sea regions to check lighthouse illumination
// without ever exposing raw coordinates to the player.
const REGION_PROBE_POINTS = {
  lake: { x: 0, z: -54 },
  river: { x: -240, z: -260 },
  pier: { x: 240, z: -380 },
  ocean: { x: 0, z: -620 },
};

export function normalizeLetter(letter) {
  if (!letter || typeof letter !== "string") return null;
  const up = letter.trim().toUpperCase();
  return LETTER_RE.test(up) ? up : null;
}

/**
 * Dynamically masks undiscovered letters with "*" while preserving all occurrences
 * of any discovered letter (case-insensitive) and non-alphabetic characters.
 */
export function revealWord(word, discoveredLetters = []) {
  const discovered = new Set(
    (discoveredLetters || []).map((l) => String(l).toUpperCase())
  );
  return [...String(word || "")].map((ch) => {
    if (!/[a-z]/i.test(ch)) return ch;
    return discovered.has(ch.toUpperCase()) ? ch : "*";
  }).join("");
}

/**
 * Ensures S.fishKnowledge, S.trackedKnowledgeWord, and S.knowledgeMeta exist.
 * For legacy saves, safely migrates letters ONLY from real fish actually present in
 * S.inventory or S.fishVault (never invents or guesses historical letters).
 */
export function ensureFishKnowledgeState(state) {
  if (!state || typeof state !== "object") return {};
  if (!state.fishKnowledge || typeof state.fishKnowledge !== "object") {
    state.fishKnowledge = {};
  }
  if (!state.knowledgeMeta || typeof state.knowledgeMeta !== "object") {
    state.knowledgeMeta = { introSeen: false, tutorialOpened: false };
  }
  if (state.trackedKnowledgeWord === undefined) {
    state.trackedKnowledgeWord = null;
  }

  // Normalize existing entries to unique sorted A-Z arrays (<= 26 chars each).
  for (const [speciesId, rec] of Object.entries(state.fishKnowledge)) {
    const letters = Array.isArray(rec?.discoveredLetters) ? rec.discoveredLetters : [];
    const set = new Set();
    for (const l of letters) {
      const n = normalizeLetter(l);
      if (n) set.add(n);
    }
    state.fishKnowledge[speciesId] = {
      discoveredLetters: [...set].sort(),
    };
  }

  // Safe migration from actual fish currently held in inventory or vault.
  const bags = [
    ...(Array.isArray(state.inventory) ? state.inventory : []),
    ...(Array.isArray(state.fishVault) ? state.fishVault : []),
  ];
  for (const item of bags) {
    if (!item || !item.speciesId || !FISH_BY_ID[item.speciesId]) continue;
    const n = normalizeLetter(item.letter);
    if (!n) continue;
    if (!state.fishKnowledge[item.speciesId]) {
      state.fishKnowledge[item.speciesId] = { discoveredLetters: [n] };
    } else if (!state.fishKnowledge[item.speciesId].discoveredLetters.includes(n)) {
      state.fishKnowledge[item.speciesId].discoveredLetters.push(n);
      state.fishKnowledge[item.speciesId].discoveredLetters.sort();
    }
  }

  return state.fishKnowledge;
}

export function getDiscoveredLetters(state, speciesId) {
  const rec = state?.fishKnowledge?.[speciesId];
  return Array.isArray(rec?.discoveredLetters) ? rec.discoveredLetters : [];
}

/**
 * Computes live progress for a single species from its discoveredLetters.
 * Distinguishes:
 *   A. discoveredLetterCount
 *   B. litPositions / totalPositions
 *   C. completedWords / totalWords
 */
export function getSpeciesKnowledgeProgress(state, speciesId) {
  const vocab = getSpeciesVocabulary(speciesId);
  const discoveredLetters = getDiscoveredLetters(state, speciesId);
  const discoveredSet = new Set(discoveredLetters);

  let litPositions = 0;
  let totalPositions = 0;
  let completedWords = 0;

  const words = vocab.map((entry) => {
    const chars = [...entry.word];
    let wordLetters = 0;
    let wordLit = 0;
    const maskedChars = chars.map((ch) => {
      if (!/[a-z]/i.test(ch)) return ch;
      wordLetters += 1;
      if (discoveredSet.has(ch.toUpperCase())) {
        wordLit += 1;
        return ch;
      }
      return "*";
    });
    const isComplete = wordLetters > 0 && wordLit === wordLetters;
    totalPositions += wordLetters;
    litPositions += wordLit;
    if (isComplete) completedWords += 1;
    return {
      id: entry.id,
      word: entry.word,
      meaningZh: entry.meaningZh,
      category: entry.category,
      masked: maskedChars.join(""),
      isComplete,
      litCount: wordLit,
      totalLetters: wordLetters,
    };
  });

  const totalWords = words.length;
  return {
    speciesId,
    discoveredLetters,
    discoveredLetterCount: discoveredLetters.length, // Metric A
    litPositions,                                    // Metric B
    totalPositions,
    completedWords,                                  // Metric C
    totalWords,
    isSpeciesComplete: totalWords > 0 && completedWords === totalWords,
    words,
  };
}

/**
 * Computes global codex progress across all FISH_SPECIES.
 * Call on-demand in UI rendering, never per frame.
 */
export function getGlobalKnowledgeSummary(state) {
  let discoveredSpecies = 0;
  let completedSpecies = 0;
  let totalWords = 0;
  let completedWords = 0;
  let totalPositions = 0;
  let litPositions = 0;
  let totalLetterDiscoveries = 0;

  for (const sp of FISH_SPECIES) {
    const hasCaught = Boolean(state?.journal?.[sp.id] || state?.fishKnowledge?.[sp.id]?.discoveredLetters?.length);
    if (hasCaught) discoveredSpecies += 1;
    const prog = getSpeciesKnowledgeProgress(state, sp.id);
    totalWords += prog.totalWords;
    completedWords += prog.completedWords;
    totalPositions += prog.totalPositions;
    litPositions += prog.litPositions;
    totalLetterDiscoveries += prog.discoveredLetterCount;
    if (prog.isSpeciesComplete) completedSpecies += 1;
  }

  return {
    totalSpecies: FISH_SPECIES.length,
    discoveredSpecies,
    completedSpecies,
    totalWords,
    completedWords,
    totalPositions,
    litPositions,
    totalLetterDiscoveries,
  };
}

/**
 * Records a fish catch's letter attribute for a single species (O(1) species lookup).
 * - Independent per species: never touches any other species.
 * - Duplicate letter on the same species returns { discovered: false, isRepeat: true }.
 * - Never consumes fish; progress remains permanently even if fish are sold/used.
 */
export function recordFishKnowledgeDiscovery(state, speciesId, rawLetter) {
  const letter = normalizeLetter(rawLetter);
  if (!state || !speciesId || !letter || !FISH_BY_ID[speciesId]) {
    return { discovered: false, isRepeat: false, speciesId, letter: null, litCount: 0, changedWords: [], completedWords: [] };
  }
  const fk = ensureFishKnowledgeState(state);
  if (!fk[speciesId]) {
    fk[speciesId] = { discoveredLetters: [] };
  }
  const list = fk[speciesId].discoveredLetters;
  if (list.includes(letter)) {
    return { discovered: false, isRepeat: true, speciesId, letter, litCount: 0, changedWords: [], completedWords: [] };
  }

  const prevSet = new Set(list);
  list.push(letter);
  list.sort();
  const nextSet = new Set(list);

  const vocab = getSpeciesVocabulary(speciesId);
  let litCount = 0;
  const changedWords = [];
  const completedWords = [];

  for (const entry of vocab) {
    const chars = [...entry.word];
    const newlyLitIndices = [];
    let allPrevLit = true;
    let allNextLit = true;

    chars.forEach((ch, idx) => {
      if (!/[a-z]/i.test(ch)) return;
      const up = ch.toUpperCase();
      const wasLit = prevSet.has(up);
      const isLit = nextSet.has(up);
      if (!wasLit) allPrevLit = false;
      if (!isLit) allNextLit = false;
      if (!wasLit && isLit) {
        newlyLitIndices.push(idx);
        litCount += 1;
      }
    });

    if (newlyLitIndices.length > 0) {
      const masked = revealWord(entry.word, list);
      const newlyCompleted = !allPrevLit && allNextLit;
      const item = {
        id: entry.id,
        word: entry.word,
        meaningZh: entry.meaningZh,
        masked,
        newlyLitIndices,
        newlyCompleted,
      };
      changedWords.push(item);
      if (newlyCompleted) completedWords.push(item);
    }
  }

  return {
    discovered: true,
    isRepeat: false,
    speciesId,
    letter,
    litCount,
    changedWords,
    completedWords,
  };
}

/** Sets or clears the player's actively tracked vocabulary puzzle (no hidden letters leaked). */
export function setTrackedKnowledgeWord(state, speciesId, wordId) {
  if (!state) return null;
  if (!speciesId || !wordId) {
    state.trackedKnowledgeWord = null;
    return null;
  }
  const vocab = getSpeciesVocabulary(speciesId);
  const entry = vocab.find((v) => v.id === wordId);
  if (!entry) return null;
  state.trackedKnowledgeWord = { speciesId, wordId: entry.id };
  return state.trackedKnowledgeWord;
}

/**
 * Returns fog-safe, spoiler-free tracking info for the HUD / Codex.
 * - Only exposes: species name, Chinese meaning, masked puzzle, and known habitat name.
 * - Never reveals missing letters and never reveals exact coordinates in unlit fog regions.
 */
export function getTrackedKnowledgeInfo(state) {
  const tracked = state?.trackedKnowledgeWord;
  if (!tracked || !tracked.speciesId || !tracked.wordId) return null;
  const sp = FISH_BY_ID[tracked.speciesId];
  if (!sp) return null;
  const prog = getSpeciesKnowledgeProgress(state, sp.id);
  const w = prog.words.find((item) => item.id === tracked.wordId);
  if (!w) return null;

  const lighthouses = Array.isArray(state?.lighthouses) ? state.lighthouses : [];
  const knownLocs = [];
  let hasUnlit = false;
  for (const locId of sp.locations || []) {
    const probe = REGION_PROBE_POINTS[locId];
    const revealed = locId === "lake" || (probe && isChartRevealed(probe.x, probe.z, lighthouses));
    if (revealed) {
      knownLocs.push(LOCATION_BY_ID[locId]?.name || locId);
    } else {
      hasUnlit = true;
    }
  }
  let habitatHint = knownLocs.join(" / ");
  if (!habitatHint) {
    habitatHint = "未知迷雾海域（需点亮灯塔探索）";
  } else if (hasUnlit) {
    habitatHint += " · 及未知迷雾海域";
  }

  return {
    speciesId: sp.id,
    speciesName: sp.name,
    wordId: w.id,
    meaningZh: w.meaningZh,
    masked: w.masked,
    isComplete: w.isComplete,
    habitatHint,
  };
}
