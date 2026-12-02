// WAVE_04 (G20 · PLAYABLE_V1) — Authorized Friend Fish Stealing with Semantic Quiz & Anti-Negative Floor.
// Max 3 fish/visit, host keeps >= 1 fish floor, max 1 claim per batch per visitor,
// requires host authorization & semantic quiz pass, atomic pond deduction with concurrent dedup.
// Pure portable ES module (zero DOM/BOM, zero globalThis) — 100% WeChat Mini Game compatible.

import { PLAYABLE_V1_RULES } from "../data/playableV1Rules.js";
import { FISH_BY_ID } from "../data/fishData.js";

function normWord(w) {
  return String(w || "").trim().toUpperCase();
}

export function attemptFriendFishSteal({
  eventId,
  batchId,
  visitorId,
  hostState,
  visitorState,
  islandId = "harbor_0",
  bucketKey = null,
  authorized = false,
  quizExpectedWord = "",
  quizAnswer = "",
  requestedCount = PLAYABLE_V1_RULES.friendSteal.maxFishPerVisit,
  worldRuntime = null,
  now = Date.now(),
} = {}) {
  const cfg = PLAYABLE_V1_RULES.friendSteal;
  if (!eventId || !batchId || !visitorId || !hostState || !visitorState) {
    return { ok: false, reason: "INVALID_REQUEST", stolenCount: 0 };
  }
  if (cfg.authorizationRequired && !authorized) {
    return { ok: false, reason: "AUTHORIZATION_REQUIRED", stolenCount: 0 };
  }

  const ledger = worldRuntime?.state?.eventLedger || (hostState._stealLedger ??= {});
  const evKey = `steal_ev:${eventId}`;
  if (ledger[evKey]) {
    return { ok: true, duplicate: true, ...ledger[evKey] };
  }
  const batchVisitorKey = `steal_bv:${batchId}:${visitorId}`;
  if (ledger[batchVisitorKey]) {
    return { ok: false, reason: "ALREADY_CLAIMED_BATCH", stolenCount: 0 };
  }

  if (cfg.semanticQuizRequired && (!normWord(quizExpectedWord) || normWord(quizAnswer) !== normWord(quizExpectedWord))) {
    return { ok: false, reason: "QUIZ_FAILED", stolenCount: 0 };
  }

  const pond = hostState.fishPonds?.[islandId];
  if (!pond || !pond.buckets) {
    return { ok: false, reason: "NO_HOST_POND", stolenCount: 0 };
  }

  const key = bucketKey || Object.keys(pond.buckets).find((k) => {
    const b = pond.buckets[k];
    return b && ((b.pendingHarvest || 0) + (b.stock || 0)) > cfg.hostMinimumFloorFish;
  });
  const bucket = key ? pond.buckets[key] : null;
  if (!bucket) {
    return { ok: false, reason: "HOST_FLOOR_PROTECTED", stolenCount: 0 };
  }

  const totalAvailable = Math.max(0, (bucket.pendingHarvest || 0) + (bucket.stock || 0));
  const maxStealable = Math.max(0, totalAvailable - cfg.hostMinimumFloorFish);
  const take = Math.min(cfg.maxFishPerVisit, Math.max(0, Math.floor(requestedCount)), maxStealable);
  if (take <= 0) {
    return { ok: false, reason: "HOST_FLOOR_PROTECTED", stolenCount: 0 };
  }

  // Deduct from pendingHarvest first, then stock, strictly keeping total >= hostMinimumFloorFish (never negative!)
  let remaining = take;
  const fromPending = Math.min(bucket.pendingHarvest || 0, remaining);
  bucket.pendingHarvest = Math.max(0, (bucket.pendingHarvest || 0) - fromPending);
  remaining -= fromPending;
  if (remaining > 0) {
    bucket.stock = Math.max(cfg.hostMinimumFloorFish, (bucket.stock || 0) - remaining);
  }

  if (!Array.isArray(visitorState.inventory)) visitorState.inventory = [];
  const sp = FISH_BY_ID[bucket.speciesId];
  for (let i = 0; i < take; i++) {
    visitorState.inventory.push({
      speciesId: bucket.speciesId,
      sizeCm: sp?.sizeCm ? Math.round((sp.sizeCm[0] + sp.sizeCm[1]) * 0.45) : 28,
      weightKg: sp?.weightMidKg ?? 0.7,
      value: sp?.baseValue ?? 20,
      letter: bucket.letter || "F",
      fromSteal: true,
      fromHostIsland: islandId,
    });
  }

  const out = {
    ok: true,
    duplicate: false,
    stolenCount: take,
    hostRemainingTotal: (bucket.pendingHarvest || 0) + (bucket.stock || 0),
    bucketKey: key,
    timestamp: now,
  };
  ledger[evKey] = out;
  ledger[batchVisitorKey] = now;
  if (worldRuntime?.state) worldRuntime.state.revision += 1;
  return out;
}
