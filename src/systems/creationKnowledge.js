// BATCH_03: ENGLISH_CREATION_ENGINE_V1 — Permanent Player Creation Knowledge Permissions,
// Missing-Knowledge Tracking, and Canonical Composition Discovery Records.
// Strictly separate from physical fish inventory: selling a fish NEVER erases learned knowledge,
// and viewing the dictionary or typing a word NEVER grants knowledge!

import { DICTIONARY_BY_ID, getKnowledgeRewardsForFish } from "../data/creationDictionary.js";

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
  const entry = DICTIONARY_BY_ID[knowledgeId];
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

export function grantCreationKnowledgeFromCatch(S, speciesId, { eventId = null, now = Date.now() } = {}) {
  if (!S || !speciesId) return { granted: [], alreadyKnown: [] };
  const ck = ensureCreationKnowledgeState(S);
  const rewardIds = getKnowledgeRewardsForFish(speciesId);
  if (!rewardIds.includes("FISH")) rewardIds.unshift("FISH");
  const granted = [];
  const alreadyKnown = [];
  for (const kid of rewardIds) {
    const res = grantKnowledge(ck, kid, {
      source: KNOWLEDGE_SOURCE.FISHING,
      eventId: eventId || `catch_${speciesId}_${now}`,
      now,
    });
    if (res.ok && !res.alreadyOwned) granted.push(kid);
    else if (res.alreadyOwned) alreadyKnown.push(kid);
  }
  return { granted, alreadyKnown };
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
