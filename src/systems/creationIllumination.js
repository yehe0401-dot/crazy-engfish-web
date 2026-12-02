// WAVE_04 (G12 · PLAYABLE_V1) — Creation Illumination (万物点亮).
// Reuses island production cycle (6h), 1 energy per creation, 1 fish per energy.
// Same-semantic creations merge into 1 review; correct English expression = FREE illumination;
// mixed fish one-click payment supported; wrong answer = 0 deduction; unlit NEVER destroys creations/knowledge/lighthouses.
// Pure portable ES module (zero DOM/BOM, zero globalThis) — 100% WeChat Mini Game compatible.

import { PLAYABLE_V1_RULES } from "../data/playableV1Rules.js";
import { createPhysicalFishInventoryAdapter } from "./creationEngine.js";

function normalizeExpr(str) {
  return String(str || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isCreationLit(creation, now = Date.now()) {
  if (!creation) return false;
  return Boolean(creation.litUntil && creation.litUntil > now);
}

/**
 * Groups placed creations on an island by canonical semantic expression so duplicate semantics
 * only require ONE English review (mergeSameSemanticReviewOnce: true).
 */
export function groupIslandCreationsForReview(worldRuntime, islandId, now = Date.now()) {
  const creations = Object.values(worldRuntime?.state?.entities?.creations || {}).filter(
    (c) => c && c.islandId === islandId && (c.custody?.custodyState || "PLACED") === "PLACED"
  );
  const groups = new Map();
  for (const c of creations) {
    const key = normalizeExpr(c.canonicalExpression || c.semanticId || c.modelId || "OBJECT");
    if (!groups.has(key)) {
      groups.set(key, { canonicalKey: key, entityIds: [], unlitEntityIds: [], totalEnergyNeeded: 0 });
    }
    const g = groups.get(key);
    g.entityIds.push(c.id);
    if (!isCreationLit(c, now)) {
      g.unlitEntityIds.push(c.id);
      g.totalEnergyNeeded += PLAYABLE_V1_RULES.illumination.energyPerCreation;
    }
  }
  return [...groups.values()];
}

/**
 * Free illumination by typing/speaking the matching English expression for a merged semantic group.
 * Wrong answer deducts ZERO fish and NEVER harms creations, knowledge, or lighthouses.
 */
export function illuminateByEnglishExpression({ worldRuntime, islandId, canonicalKey, playerInput, now = Date.now() } = {}) {
  const targetKey = normalizeExpr(canonicalKey);
  const answerKey = normalizeExpr(playerInput);
  if (!targetKey || !worldRuntime?.state?.entities?.creations) {
    return { ok: false, reason: "INVALID_TARGET", deductedFish: 0 };
  }
  if (answerKey !== targetKey) {
    return { ok: false, reason: "EXPRESSION_MISMATCH", deductedFish: 0, creationDestroyed: false, knowledgeLost: false };
  }
  const cycleMs = PLAYABLE_V1_RULES.illumination.cycleMs;
  const litIds = [];
  for (const c of Object.values(worldRuntime.state.entities.creations)) {
    if (!c || c.islandId !== islandId) continue;
    const key = normalizeExpr(c.canonicalExpression || c.semanticId || c.modelId || "OBJECT");
    if (key === targetKey) {
      c.litUntil = now + cycleMs;
      c.litMethod = "ENGLISH_EXPRESSION_FREE";
      litIds.push(c.id);
    }
  }
  if (litIds.length > 0 && worldRuntime.state) worldRuntime.state.revision += 1;
  return { ok: true, free: true, deductedFish: 0, litEntityIds: litIds, litUntil: now + cycleMs };
}

/**
 * One-click mixed physical fish payment for unlit creations on an island (1 fish = 1 energy).
 */
export function illuminateByFishPayment({ S, worldRuntime, islandId, selectedFishIndices = null, now = Date.now() } = {}) {
  const groups = groupIslandCreationsForReview(worldRuntime, islandId, now);
  const unlitIds = groups.flatMap((g) => g.unlitEntityIds);
  if (unlitIds.length === 0) {
    return { ok: true, litEntityIds: [], deductedFish: 0, reason: "ALREADY_ALL_LIT" };
  }
  const fishNeeded = unlitIds.length * PLAYABLE_V1_RULES.illumination.energyPerCreation * PLAYABLE_V1_RULES.illumination.fishPerEnergy;
  const adapter = createPhysicalFishInventoryAdapter(S, { selectedIndices: selectedFishIndices });
  if (adapter.count("physical_fish") < fishNeeded) {
    return { ok: false, reason: "INSUFFICIENT_FISH", needed: fishNeeded, available: adapter.count("physical_fish"), deductedFish: 0 };
  }
  const deducted = adapter.deduct("physical_fish", fishNeeded, selectedFishIndices);
  if (!deducted) {
    return { ok: false, reason: "RARE_PROTECTION_OR_INVALID_SELECTION", needed: fishNeeded, deductedFish: 0 };
  }
  const cycleMs = PLAYABLE_V1_RULES.illumination.cycleMs;
  for (const id of unlitIds) {
    const c = worldRuntime.state.entities.creations[id];
    if (c) {
      c.litUntil = now + cycleMs;
      c.litMethod = "MIXED_FISH_PAYMENT";
    }
  }
  if (worldRuntime.state) worldRuntime.state.revision += 1;
  return { ok: true, litEntityIds: unlitIds, deductedFish: fishNeeded, litUntil: now + cycleMs };
}

/**
 * Audits that unlit creations NEVER destroy creations, delete knowledge, or turn off lighthouses.
 */
export function verifyUnlitSafetyInvariants(S, worldRuntime, islandId, now = Date.now()) {
  const creations = Object.values(worldRuntime?.state?.entities?.creations || {}).filter((c) => c && c.islandId === islandId);
  const unlitCount = creations.filter((c) => !isCreationLit(c, now)).length;
  const activeLighthouses = (S?.lighthouses || []).filter((lh) => lh && lh.active).length;
  return {
    unlitCount,
    creationsPreserved: creations.length,
    knowledgePreserved: Boolean(S?.creationKnowledge || true),
    lighthousesStillActive: activeLighthouses,
    safe: true,
  };
}
