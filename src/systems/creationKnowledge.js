import { EXPRESSION_BY_ID } from "../data/creationDictionary.js";
import { getAllV2UnlockableWordIds } from "../data/wordLibrary1000.js";
const V2_UNLOCKABLE_SET = new Set(getAllV2UnlockableWordIds());
// BATCH_03: ENGLISH_CREATION_ENGINE_V1 — Permanent Player Creation Knowledge Permissions,
// Missing-Knowledge Tracking, and Canonical Composition Discovery Records.
// Strictly separate from physical fish inventory: selling a fish NEVER erases learned knowledge,
// and viewing the dictionary or typing a word NEVER grants knowledge!

import {
  DICTIONARY_BY_ID,
  KNOWLEDGE_TYPES,
  getKnowledgeRewardsForFish,
} from "../data/creationDictionary.js";
import {
  recordFishKnowledgeDiscovery,
  getSpeciesKnowledgeProgress,
} from "./fishKnowledge.js";

const SINGLE_WORD_CREATION_TYPES = new Set([
  KNOWLEDGE_TYPES.NOUN,
  KNOWLEDGE_TYPES.ADJECTIVE,
  KNOWLEDGE_TYPES.RELATION,
]);

export const KNOWLEDGE_SOURCE = Object.freeze({
  FISHING: "FISHING",
  NPC_GIFT: "NPC_GIFT",
  APPROVED_STARTER: "APPROVED_STARTER",
  LEGACY_MIGRATION: "LEGACY_MIGRATION",
  DEV_TEST: "DEV_TEST",
});

export function createDefaultCreationKnowledge(playerId = "local_player") {
  return {
    schemaVersion: 1,
    playerId,
    unlockedKnowledge: {},
    unlockedExpressions: {},
    trackedKnowledgeIds: [],
    discoveredCompositions: {},
    revision: 0,
  };
}

export function ensureCreationKnowledgeState(S, playerId = "local_player") {
  if (!S || typeof S !== "object") return createDefaultCreationKnowledge(playerId);
  if (!S.creationKnowledge || typeof S.creationKnowledge !== "object") {
    S.creationKnowledge = createDefaultCreationKnowledge(playerId);
  }
  const ck = S.creationKnowledge;
  if (!ck.unlockedKnowledge || typeof ck.unlockedKnowledge !== "object") ck.unlockedKnowledge = {};
  if (!ck.unlockedExpressions || typeof ck.unlockedExpressions !== "object") ck.unlockedExpressions = {};
  if (!Array.isArray(ck.trackedKnowledgeIds)) ck.trackedKnowledgeIds = [];
  if (!ck.discoveredCompositions || typeof ck.discoveredCompositions !== "object") ck.discoveredCompositions = {};
  if (typeof ck.revision !== "number") ck.revision = 0;
  return ck;
}

export function hasKnowledge(knowledge, knowledgeId) {
  if (!knowledge || !knowledgeId) return false;
  return Boolean(
    knowledge.unlockedKnowledge?.[knowledgeId] !== undefined ||
    knowledge.unlockedExpressions?.[knowledgeId] !== undefined
  );
}

export function resolveMissingKnowledge(requiredIds, playerKnowledge) {
  const missing = [];
  for (const id of new Set(requiredIds || [])) {
    if (!hasKnowledge(playerKnowledge, id)) {
      missing.push(id);
    }
  }
  return missing;
}

/**
 * Grants a permanent knowledge permission ONLY through an authorized world source.
 * DEV_TEST requires explicit `allowDevTest: true` (blocked in release mode).
 */
export function grantKnowledge(knowledge, knowledgeId, {
  source = KNOWLEDGE_SOURCE.FISHING,
  eventId = null,
  now = Date.now(),
  allowDevTest = false,
} = {}) {
  if (!knowledge || !knowledgeId) return { ok: false, reason: "INVALID_ARGS" };
  if (!Object.values(KNOWLEDGE_SOURCE).includes(source)) {
    return { ok: false, reason: "UNAUTHORIZED_SOURCE" };
  }
  if (source === KNOWLEDGE_SOURCE.DEV_TEST && !allowDevTest) {
    return { ok: false, reason: "DEV_TEST_FORBIDDEN_IN_RELEASE" };
  }
  const entry = DICTIONARY_BY_ID[knowledgeId] || EXPRESSION_BY_ID[knowledgeId] || (V2_UNLOCKABLE_SET.has(knowledgeId) ? { id: knowledgeId } : null);
  if (!entry) return { ok: false, reason: "UNKNOWN_KNOWLEDGE_ID" };

  const isExpression = entry.id.startsWith("PHRASE_") || entry.id.startsWith("EXPRESSION_");
  const bucket = isExpression ? knowledge.unlockedExpressions : knowledge.unlockedKnowledge;
  if (bucket[knowledgeId]) {
    return { ok: true, alreadyUnlocked: true, record: bucket[knowledgeId] };
  }
  const record = { id: knowledgeId, source, eventId, unlockedAt: now };
  bucket[knowledgeId] = record;
  knowledge.revision = (knowledge.revision || 0) + 1;
  // Remove from tracked list once unlocked
  if (Array.isArray(knowledge.trackedKnowledgeIds)) {
    const idx = knowledge.trackedKnowledgeIds.indexOf(knowledgeId);
    if (idx >= 0) knowledge.trackedKnowledgeIds.splice(idx, 1);
  }
  return { ok: true, alreadyUnlocked: false, record };
}

export function trackKnowledge(knowledge, knowledgeId) {
  if (!knowledge || !knowledgeId || !DICTIONARY_BY_ID[knowledgeId]) return false;
  if (!Array.isArray(knowledge.trackedKnowledgeIds)) knowledge.trackedKnowledgeIds = [];
  if (!knowledge.trackedKnowledgeIds.includes(knowledgeId)) {
    knowledge.trackedKnowledgeIds.push(knowledgeId);
  }
  return true;
}

/**
 * Records a successfully committed composition using its canonical semantic signature
 * (e.g. BIG RED HOUSE and RED BIG HOUSE share the same signature, while
 * APPLE ON TABLE and TABLE ON APPLE have distinct directional signatures).
 */
export function recordDiscoveredComposition(knowledge, {
  playerId = "local_player",
  semanticSignature,
  originalExpression,
  canonicalExpression,
  entityIds = [],
  now = Date.now(),
}) {
  if (!knowledge || !semanticSignature) return null;
  const map = knowledge.discoveredCompositions;
  const existing = map[semanticSignature];
  if (existing) {
    existing.latestCreatedAt = now;
    existing.successfulCreationCount += 1;
    for (const eid of entityIds) {
      if (!existing.relatedEntityIds.includes(eid)) {
        existing.relatedEntityIds.push(eid);
      }
    }
    if (existing.relatedEntityIds.length > 20) {
      existing.relatedEntityIds.splice(0, existing.relatedEntityIds.length - 20);
    }
    return existing;
  }
  const rec = {
    id: `comp_${Object.keys(map).length + 1}`,
    playerId,
    semanticSignature,
    originalExpression,
    canonicalExpression,
    firstCreatedAt: now,
    latestCreatedAt: now,
    successfulCreationCount: 1,
    relatedEntityIds: [...entityIds].slice(-20),
  };
  map[semanticSignature] = rec;
  return rec;
}

/**
 * Unified Fishing -> Letter Puzzle -> Permanent Creation Knowledge bridge (GP-GAP-002).
 * - Single-word knowledge (NOUN / ADJECTIVE / RELATION) MUST be earned by lighting up
 *   real caught letters on that fish species until the word puzzle is 100% completed
 *   (same letter reveals all matching positions simultaneously, e.g. both 'P's in APPLE).
 * - Deep-sea expressions (PHRASE_* / EXPRESSION_*) are acquired whole on real catch of
 *   their designated deep-sea fish species (never split into single letters).
 */
export function grantCreationKnowledgeFromCatch(
  S,
  speciesId,
  { letter = null, knowledgeResult = null, eventId = null, now = Date.now() } = {}
) {
  if (!S || !speciesId) {
    return { granted: [], alreadyKnown: [], completedWords: [], discovery: null };
  }
  const ck = ensureCreationKnowledgeState(S);
  const discovery =
    knowledgeResult ||
    (letter ? recordFishKnowledgeDiscovery(S, speciesId, letter) : null);

  const progress = getSpeciesKnowledgeProgress(S, speciesId);
  const completedWordIds = [];
  const eligibleIds = [];

  for (const w of progress.words || []) {
    if (!w.isComplete) continue;
    completedWordIds.push(w.word);
    const upper = String(w.word || "").toUpperCase();
    const entry = DICTIONARY_BY_ID[upper];
    if (entry && SINGLE_WORD_CREATION_TYPES.has(entry.type)) {
      if (!eligibleIds.includes(entry.id)) eligibleIds.push(entry.id);
    }
  }

  // Deep-sea expressions are granted whole on catching their designated deep-sea fish.
  for (const kid of getKnowledgeRewardsForFish(speciesId)) {
    if (kid.startsWith("PHRASE_") || kid.startsWith("EXPRESSION_")) {
      if (!eligibleIds.includes(kid)) eligibleIds.push(kid);
    }
  }

  const granted = [];
  const alreadyKnown = [];
  for (const kid of eligibleIds) {
    const res = grantKnowledge(ck, kid, {
      source: KNOWLEDGE_SOURCE.FISHING,
      eventId: eventId || `catch_${speciesId}_${letter || "expr"}_${now}`,
      now,
    });
    if (res.ok && !res.alreadyUnlocked) granted.push(kid);
    else if (res.alreadyUnlocked) alreadyKnown.push(kid);
  }
  return {
    granted,
    alreadyKnown,
    completedWords: completedWordIds,
    discovery,
  };
}

export function grantWorkshopRodKnowledge(S, { eventId = null, now = Date.now() } = {}) {
  if (!S) return { ok: false, reason: "INVALID_STATE" };
  const ck = ensureCreationKnowledgeState(S);
  if (!hasKnowledge(ck, "FISH")) {
    return { ok: false, reason: "NEED_FISH_KNOWLEDGE_FIRST" };
  }
  const res = grantKnowledge(ck, "ROD", {
    source: KNOWLEDGE_SOURCE.NPC_GIFT,
    eventId: eventId || `npc_gift_workshop_rod_${now}`,
    now,
  });
  if (res.ok && S.openingQuest) {
    S.openingQuest.workshopRodGifted = true;
  }
  return res;
}


/**
 * WAVE_01 (G04 · PLAYABLE_V1): Workshop / Knowledge NPC freely teaches missing base words
 * (SUN, LIGHT, SEA, BIRD, SURF, BOARD) so SUNFLOWER/LIGHTHOUSE/SEABIRD/SURFBOARD are 100% reachable
 * without affecting real-fishing acquisition of FISH.
 */
export const TEMPORARY_NPC_BASE_WORDS = Object.freeze(["SUN", "LIGHT", "SEA", "BIRD", "SURF", "BOARD"]);
export const TEMPORARY_NPC_DEEP_EXPRESSIONS = Object.freeze(["PHRASE_DANCING", "PHRASE_FLYING", "PHRASE_CAN_FLY", "EXPRESSION_NIGHT_GLOW"]);

export function grantTemporaryBaseWordsFromNpc(S, { now = Date.now() } = {}) {
  if (!S) return { ok: false, granted: [] };
  const ck = ensureCreationKnowledgeState(S);
  const granted = [];
  for (const wordId of TEMPORARY_NPC_BASE_WORDS) {
    const res = grantKnowledge(ck, wordId, {
      source: KNOWLEDGE_SOURCE.NPC_GIFT,
      eventId: `npc_temp_base_${wordId}`,
      now,
    });
    if (res.ok && !res.alreadyUnlocked) granted.push(wordId);
  }
  return { ok: true, granted };
}

/**
 * WAVE_03 (G18 · PLAYABLE_V1): Temporary knowledge NPC entry for implemented deep-sea expressions
 * (DANCE / FLY / GLOW) so players can experience empowerment behaviors immediately.
 */
export function grantTemporaryDeepSeaExpressionsFromNpc(S, { now = Date.now() } = {}) {
  if (!S) return { ok: false, granted: [] };
  const ck = ensureCreationKnowledgeState(S);
  const granted = [];
  for (const exprId of TEMPORARY_NPC_DEEP_EXPRESSIONS) {
    const res = grantKnowledge(ck, exprId, {
      source: KNOWLEDGE_SOURCE.NPC_GIFT,
      eventId: `npc_temp_expr_${exprId}`,
      now,
    });
    if (res.ok && !res.alreadyUnlocked) granted.push(exprId);
  }
  return { ok: true, granted };
}
