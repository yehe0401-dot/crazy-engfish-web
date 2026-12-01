// SEA_MONSTER_FISHING_REFACTOR_V1:
// Shared Fishing Adapter bridging Sea Monsters & Island Guardian Challenges
// into the SINGLE existing ReelFight + Phase.REELING + Authoritative Settlement core.
// Zero duplicate fishing state machines, tension calculators, or HUDs.

import { ensureSeaMonsterState } from "../data/seaMonsters.js";
import { consumeRealCatchEvent, GUARDIAN_STATES } from "./islandGuardianChallenge.js";

const COMMITTED_CATCH_SYMBOL = Symbol("COMMITTED_FISHING_CATCH_AUTHORITY");

/**
 * Converts a capturable SEA_MONSTERS spec into a standard ReelFight-compatible fish profile.
 * Difficulty scales purely via data parameters (difficulty, strength, heft, stamina, surgeEvery).
 */
export function createSeaMonsterFishProfile(spec, { encounterId = null, anchorPos = null } = {}) {
  if (!spec || !spec.id) return null;
  const speedFactor = Number(spec.barSpeed || 0.8);
  const wordLen = String(spec.word || "FISH").length;
  const difficulty = Math.min(0.95, Math.max(0.45, 0.35 + speedFactor * 0.45 + wordLen * 0.02));
  const strength = +(0.65 + speedFactor * 0.55).toFixed(2);
  const heft = +(1.1 + wordLen * 0.12).toFixed(2);
  const stamina = Math.round(14 + wordLen * 2.2 + speedFactor * 6);
  const surgeMin = Math.max(2.0, +(4.2 - speedFactor * 1.4).toFixed(2));
  const surgeMax = Math.max(surgeMin + 1.2, +(6.4 - speedFactor * 1.6).toFixed(2));

  return {
    id: `monster_catch_${spec.id}_${Date.now()}`,
    speciesId: `sea_monster_${spec.monsterType || "creature"}`,
    creatureId: spec.id,
    encounterId: encounterId || `enc_${spec.id}_${Date.now()}`,
    name: spec.name,
    enName: spec.enName || spec.name,
    modelId: spec.monsterType || "crab",
    rarity: "mythic",
    sizeCm: 320 + wordLen * 35,
    weightKg: +(120 + wordLen * 28 + speedFactor * 45).toFixed(1),
    letter: String(spec.word || "M")[0].toUpperCase(),
    isSeaMonster: true,
    useExternalVisual: true,
    allowFishNursery: false,
    spec,
    anchorPos: anchorPos ? { x: anchorPos.x, y: anchorPos.y || 0, z: anchorPos.z } : { x: spec.position?.x || 0, y: 0, z: spec.position?.z || 0 },
    fight: {
      difficulty,
      strength,
      heft,
      stamina,
      surgeEvery: [surgeMin, surgeMax],
    },
    rewardPolicyId: `monster_reward_${spec.id}`,
  };
}

/**
 * Constructs an authoritative COMMITTED_CATCH_EVENT inside fight:landed settlement.
 * Clients cannot forge the internal authority symbol.
 */
export function createCommittedCatchEvent(fish, {
  actorId = "local_player",
  fishingSessionId = null,
  encounterId = null,
  guardianAttemptId = null,
  eventId = null,
} = {}) {
  if (!fish) return null;
  const id = eventId || `catch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return {
    eventId: id,
    actorId,
    fishingSessionId: fishingSessionId || `fsess_${Date.now()}`,
    encounterId: encounterId || fish.encounterId || null,
    guardianAttemptId: guardianAttemptId || null,
    speciesId: fish.speciesId || "unknown",
    letter: String(fish.letter || fish.reefCatch?.letter || "").toUpperCase(),
    committed: true,
    fromRealFishingCatch: true,
    [COMMITTED_CATCH_SYMBOL]: true,
  };
}

export function isVerifiedCommittedCatchEvent(event) {
  return Boolean(event && event.committed === true && event[COMMITTED_CATCH_SYMBOL] === true);
}

/**
 * Routes a verified committed fishing catch into any active Island Guardian WORD_FISHING challenge.
 */
export function dispatchCommittedCatchToGuardians(committedEvent, worldRuntime, authority = null) {
  if (!isVerifiedCommittedCatchEvent(committedEvent)) {
    return { ok: false, reason: "UNVERIFIED_CATCH" };
  }
  const guardians = worldRuntime?.state?.metadata?.guardians;
  if (!guardians || typeof guardians !== "object") {
    return { ok: true, consumed: false };
  }
  const auth = authority || { isVerifiedCommittedCatch: isVerifiedCommittedCatchEvent };
  for (const [guardianId, prog] of Object.entries(guardians)) {
    if (!prog || prog.state !== GUARDIAN_STATES.WORD_FISHING) continue;
    const res = consumeRealCatchEvent(guardianId, { ...committedEvent, attemptId: prog.attemptId }, worldRuntime, auth);
    if (res.ok || res.reason === "WRONG_LETTER") {
      return { ...res, guardianId, consumed: Boolean(res.ok && !res.duplicate) };
    }
  }
  return { ok: true, consumed: false };
}

/**
 * Atomic, deduplicated reward settlement for capturable sea monsters caught via ReelFight.
 * Preserves S.seaMonsterRecords, prevents duplicate payouts, and keeps monsters out of fish nurseries.
 */
export function settleSeaMonsterFishingCatch(S, fish, worldRuntime = null, { eventId = null, seaMonsterWorld = null, now = Date.now() } = {}) {
  if (!S || !fish || !fish.isSeaMonster || !fish.spec) {
    return { ok: false, reason: "INVALID_SEA_MONSTER_FISH" };
  }
  const spec = fish.spec;
  const dedupId = eventId || fish.encounterId || `sm_catch_${spec.id}_${now}`;
  const dedupKey = `sm_fishing:${dedupId}`;
  const ledger = worldRuntime?.state?.eventLedger || (S._seaMonsterEventLedger ??= {});
  if (ledger[dedupKey]) {
    return { ok: true, duplicate: true, result: ledger[dedupKey] };
  }

  const records = ensureSeaMonsterState(S);
  const rec = records[spec.id] || { id: spec.id, firstCleared: false, clearCount: 0, lastClearedAt: 0 };
  const isFirst = !rec.firstCleared;
  const reward = isFirst ? (spec.firstReward || {}) : (spec.repeatReward || {});

  if (reward.gold) S.money = (S.money || 0) + reward.gold;
  if (reward.stone) S.materials.stone = (S.materials.stone || 0) + reward.stone;
  if (reward.bedrock) S.materials.bedrock = (S.materials.bedrock || 0) + reward.bedrock;

  rec.firstCleared = true;
  rec.clearCount = (rec.clearCount || 0) + 1;
  rec.lastClearedAt = now;
  records[spec.id] = rec;

  if (seaMonsterWorld?.onBossDefeated) {
    seaMonsterWorld.onBossDefeated(spec.id);
  } else if (seaMonsterWorld?.restoreEcologyState) {
    seaMonsterWorld.restoreEcologyState(spec.id);
  }

  const result = {
    creatureId: spec.id,
    name: spec.name,
    isFirst,
    reward: { ...reward },
    clearCount: rec.clearCount,
    eventId: dedupId,
  };
  ledger[dedupKey] = result;
  if (worldRuntime?.state) worldRuntime.state.revision = (worldRuntime.state.revision || 0) + 1;
  return { ok: true, duplicate: false, result };
}

/**
 * Restores legal sea monster ecology state when line snaps or monster escapes during ReelFight.
 */
export function settleSeaMonsterFishingFailure(fish, reason = "ESCAPED", { seaMonsterWorld = null } = {}) {
  if (!fish?.isSeaMonster) return { ok: false, reason: "NOT_SEA_MONSTER" };
  const cid = fish.creatureId || fish.spec?.id;
  if (cid && seaMonsterWorld?.restoreEcologyState) {
    seaMonsterWorld.restoreEcologyState(cid);
  }
  return { ok: true, creatureId: cid, restored: true, reason };
}
