// BATCH_06: CHARACTER_TOUR_AND_ISLAND_GUARDIAN_V1 — Part C:
// Island Guardian Challenge State Machine (3 Surf Waves + 3 Ordered Word Fishing Challenges),
// Atomic Deduplicated Island Development Rights & Dragon Clue Settlement,
// Non-Blocking Final Dragon Access Gate (zero invisible walls, legacy victory preserved),
// and Lightweight Shared-Asset Coiled Guardian Visual Builder.

import * as THREE from "three";
import { getGuardianConfig } from "../data/islandGuardianConfig.js";
import { SharedAssetRegistry } from "../world/sharedAssetRegistry.js";

export const GUARDIAN_STATES = Object.freeze({
  UNDISCOVERED: "UNDISCOVERED",
  DISCOVERED: "DISCOVERED",
  READY: "READY",
  SURF_COMBAT: "SURF_COMBAT",
  WORD_FISHING: "WORD_FISHING",
  CLEARED: "CLEARED",
  FAILED: "FAILED",
});

export function ensureGuardianStore(worldRuntime) {
  const st = worldRuntime?.state;
  if (!st) return null;
  if (!st.metadata || typeof st.metadata !== "object") st.metadata = {};
  if (!st.metadata.guardians || typeof st.metadata.guardians !== "object") st.metadata.guardians = {};
  if (!st.metadata.dragonClues || typeof st.metadata.dragonClues !== "object") st.metadata.dragonClues = {};
  if (!st.metadata.islandOwnership || typeof st.metadata.islandOwnership !== "object") st.metadata.islandOwnership = {};
  return st.metadata;
}

export function ensureGuardianProgress(guardianId, worldRuntime) {
  const cfg = getGuardianConfig(guardianId);
  if (!cfg) return null;
  const meta = ensureGuardianStore(worldRuntime);
  if (!meta.guardians[guardianId]) {
    meta.guardians[guardianId] = {
      guardianId: cfg.id,
      islandId: cfg.targetIslandId,
      discovered: false,
      state: GUARDIAN_STATES.UNDISCOVERED,
      attemptId: null,
      completedWaves: 0,
      activeWaveIndex: null,
      activeEnemyIds: [],
      defeatedEnemyIds: [],
      wordProgress: {}, // wordId -> nextLetterIndex
      completedWordChallengeIds: [],
      islandRightsGranted: false,
      dragonClueGranted: false,
      hostileGuardActive: true,
      creatureAlive: true,
      completionEventId: null,
      clearedAt: null,
      revision: 0,
    };
  }
  return meta.guardians[guardianId];
}

/** Discovers the guardian organically during sailing WITHOUT forcing combat. */
export function discoverGuardian(guardianId, worldRuntime, now = Date.now()) {
  const progress = ensureGuardianProgress(guardianId, worldRuntime);
  if (!progress) return { ok: false, reason: "UNKNOWN_GUARDIAN" };
  if (!progress.discovered) {
    progress.discovered = true;
    if (progress.state === GUARDIAN_STATES.UNDISCOVERED) {
      progress.state = GUARDIAN_STATES.DISCOVERED;
    }
    progress.discoveredAt = now;
    progress.revision += 1;
  }
  return { ok: true, progress };
}

/** Starts or retries the 3-wave surf combat phase (uses existing surf & hostile fish systems). */
export function startGuardianChallenge(guardianId, authority, worldRuntime, now = Date.now()) {
  const actor = authority?.getAuthenticatedActor?.();
  if (!actor || !actor.id) return { ok: false, reason: "UNAUTHORIZED" };
  const cfg = getGuardianConfig(guardianId);
  const progress = ensureGuardianProgress(guardianId, worldRuntime);
  if (!cfg || !progress) return { ok: false, reason: "UNKNOWN_GUARDIAN" };
  if (progress.state === GUARDIAN_STATES.CLEARED) {
    return { ok: false, reason: "ALREADY_CLEARED", progress };
  }

  const attemptId = `g_att_${guardianId}_${now}_${progress.revision + 1}`;
  const wave1 = cfg.hostileFishWaves[0];
  progress.discovered = true;
  progress.state = GUARDIAN_STATES.SURF_COMBAT;
  progress.attemptId = attemptId;
  progress.completedWaves = 0;
  progress.activeWaveIndex = 1;
  progress.activeEnemyIds = Array.from({ length: wave1.enemyCount }, (_, i) => `${attemptId}_w1_e${i + 1}`);
  progress.defeatedEnemyIds = [];
  progress.wordProgress = Object.fromEntries(cfg.wordChallengeIds.map((id) => [id, 0]));
  progress.completedWordChallengeIds = [];
  progress.revision += 1;
  worldRuntime.state.revision += 1;
  return { ok: true, progress };
}

/** Settles an individual hostile fish defeat in the active wave (deduped, strictly 3 waves max). */
export function settleGuardianEnemyDefeat(guardianId, defeatEvent, worldRuntime) {
  const cfg = getGuardianConfig(guardianId);
  const progress = ensureGuardianProgress(guardianId, worldRuntime);
  if (!cfg || !progress) return { ok: false, reason: "UNKNOWN_GUARDIAN" };
  if (progress.state !== GUARDIAN_STATES.SURF_COMBAT) {
    return { ok: false, reason: "INVALID_CHALLENGE_STATE" };
  }
  if (!defeatEvent || defeatEvent.attemptId !== progress.attemptId) {
    return { ok: false, reason: "ATTEMPT_MISMATCH" };
  }

  const dedupKey = defeatEvent.eventId ? `gcombat:${defeatEvent.eventId}` : null;
  if (dedupKey && worldRuntime.state.eventLedger[dedupKey]) {
    return { ok: true, duplicate: true, progress };
  }

  const enemyId = defeatEvent.enemyId;
  if (!progress.activeEnemyIds.includes(enemyId)) {
    return { ok: false, reason: "ENEMY_NOT_IN_ACTIVE_WAVE" };
  }
  if (progress.defeatedEnemyIds.includes(enemyId)) {
    return { ok: true, duplicate: true, progress };
  }

  progress.defeatedEnemyIds.push(enemyId);
  const remaining = progress.activeEnemyIds.filter((id) => !progress.defeatedEnemyIds.includes(id));

  if (remaining.length === 0) {
    progress.completedWaves += 1;
    if (progress.completedWaves < cfg.requiredHostileFishWaves) {
      const nextWave = cfg.hostileFishWaves[progress.completedWaves];
      progress.activeWaveIndex = nextWave.waveIndex;
      progress.activeEnemyIds = Array.from(
        { length: nextWave.enemyCount },
        (_, i) => `${progress.attemptId}_w${nextWave.waveIndex}_e${i + 1}`
      );
    } else {
      // Strictly 3 waves -> transition directly to WORD_FISHING (never spawn a 4th wave!)
      progress.activeWaveIndex = null;
      progress.activeEnemyIds = [];
      progress.state = GUARDIAN_STATES.WORD_FISHING;
    }
  }

  progress.revision += 1;
  worldRuntime.state.revision += 1;
  if (dedupKey) worldRuntime.state.eventLedger[dedupKey] = { enemyId, completedWaves: progress.completedWaves, state: progress.state };
  return { ok: true, duplicate: false, progress };
}

/**
 * Settles a real caught target letter for one of the 3 guardian word fishing challenges.
 * Cannot be bypassed by existing vocabulary knowledge or #boss+evething!
 * Repeated letters (e.g. P, P in APPLE) require corresponding separate real catches.
 */
export function settleGuardianLetterCatch(guardianId, catchEvent, worldRuntime) {
  const cfg = getGuardianConfig(guardianId);
  const progress = ensureGuardianProgress(guardianId, worldRuntime);
  if (!cfg || !progress) return { ok: false, reason: "UNKNOWN_GUARDIAN" };

  // Early eventId deduplication so replayed catch events never double-advance or fail after state transitions
  const dedupKey = catchEvent?.eventId ? `gword:${catchEvent.eventId}` : null;
  if (dedupKey && worldRuntime?.state?.eventLedger?.[dedupKey]) {
    return { ok: true, duplicate: true, progress };
  }

  if (progress.state !== GUARDIAN_STATES.WORD_FISHING) {
    return { ok: false, reason: "INVALID_WORD_PHASE" };
  }
  if (progress.completedWaves !== 3) {
    return { ok: false, reason: "COMBAT_INCOMPLETE" };
  }
  if (!catchEvent || catchEvent.attemptId !== progress.attemptId) {
    return { ok: false, reason: "ATTEMPT_MISMATCH" };
  }
  if (!catchEvent.fromRealFishingCatch) {
    return { ok: false, reason: "REAL_FISHING_CATCH_REQUIRED" };
  }

  const wDef = cfg.wordChallenges.find((w) => w.id === catchEvent.wordChallengeId);
  if (!wDef) return { ok: false, reason: "UNKNOWN_WORD_CHALLENGE" };
  if (progress.completedWordChallengeIds.includes(wDef.id)) {
    return { ok: true, duplicate: true, progress };
  }

  const idx = progress.wordProgress[wDef.id] || 0;
  const expectedLetter = wDef.letters[idx];
  const caughtLetter = String(catchEvent.letter || "").toUpperCase();
  if (caughtLetter !== expectedLetter) {
    return { ok: false, reason: "WRONG_LETTER", expectedLetter, caughtLetter };
  }

  progress.wordProgress[wDef.id] = idx + 1;
  let wordCompleted = false;
  if (progress.wordProgress[wDef.id] >= wDef.letters.length) {
    progress.completedWordChallengeIds.push(wDef.id);
    wordCompleted = true;
  }

  progress.revision += 1;
  worldRuntime.state.revision += 1;
  if (dedupKey) worldRuntime.state.eventLedger[dedupKey] = { wordId: wDef.id, nextIndex: progress.wordProgress[wDef.id], wordCompleted };
  return { ok: true, duplicate: false, wordCompleted, progress };
}

/**
 * Authoritative bridge invoked by unified fishing settlement (fight:landed).
 * Rejects unverified client-forged payloads; advances the current uncompleted word challenge in order.
 */
export function consumeRealCatchEvent(guardianId, committedEvent, worldRuntime, authority = null) {
  if (!committedEvent || committedEvent.committed !== true) {
    return { ok: false, reason: "UNVERIFIED_CATCH" };
  }
  if (authority && typeof authority.isVerifiedCommittedCatch === "function" && !authority.isVerifiedCommittedCatch(committedEvent)) {
    return { ok: false, reason: "UNVERIFIED_CATCH" };
  }
  const cfg = getGuardianConfig(guardianId);
  const progress = ensureGuardianProgress(guardianId, worldRuntime);
  if (!cfg || !progress) return { ok: false, reason: "UNKNOWN_GUARDIAN" };

  const dedupKey = committedEvent.eventId ? `gword:${committedEvent.eventId}` : null;
  if (dedupKey && worldRuntime?.state?.eventLedger?.[dedupKey]) {
    return { ok: true, duplicate: true, progress };
  }

  const activeWord = committedEvent.wordChallengeId
    ? cfg.wordChallenges.find((w) => w.id === committedEvent.wordChallengeId)
    : cfg.wordChallenges.find((w) => !progress.completedWordChallengeIds.includes(w.id));
  if (!activeWord) {
    return { ok: false, reason: "ALL_WORDS_ALREADY_COMPLETED" };
  }

  return settleGuardianLetterCatch(
    guardianId,
    {
      eventId: committedEvent.eventId,
      attemptId: committedEvent.guardianAttemptId || committedEvent.attemptId || progress.attemptId,
      wordChallengeId: activeWord.id,
      letter: committedEvent.letter,
      fromRealFishingCatch: true,
    },
    worldRuntime
  );
}

/** Exact victory predicate: 3 surf waves + 3 distinct registered word challenges (NO extra attack!). */
export function canCompleteGuardian(progress, registeredWordChallengeIds) {
  if (!progress || progress.completedWaves !== 3) return false;
  if (!Array.isArray(registeredWordChallengeIds) || registeredWordChallengeIds.length !== 3) return false;
  if (new Set(registeredWordChallengeIds).size !== 3) return false;
  const completed = new Set(progress.completedWordChallengeIds || []);
  return registeredWordChallengeIds.every((id) => completed.has(id));
}

/** Atomic, deduplicated victory transaction granting island development rights + dragon clue once. */
export function completeGuardianChallenge({ guardianId, eventId, now = Date.now() }, authority, worldRuntime, S = null) {
  const actor = authority?.getAuthenticatedActor?.();
  if (!actor || !actor.id) return { ok: false, reason: "UNAUTHORIZED" };
  const cfg = getGuardianConfig(guardianId);
  const progress = ensureGuardianProgress(guardianId, worldRuntime);
  if (!cfg || !progress) return { ok: false, reason: "UNKNOWN_GUARDIAN" };

  const dedupKey = eventId ? `gwin:${eventId}` : null;
  if (dedupKey && worldRuntime.state.eventLedger[dedupKey]) {
    return { ok: true, duplicate: true, result: worldRuntime.state.eventLedger[dedupKey] };
  }
  if (progress.state === GUARDIAN_STATES.CLEARED) {
    return { ok: true, duplicate: true, reason: "ALREADY_CLEARED", progress };
  }
  if (!canCompleteGuardian(progress, cfg.wordChallengeIds)) {
    return { ok: false, reason: "CHALLENGE_INCOMPLETE" };
  }

  const meta = ensureGuardianStore(worldRuntime);
  const existingOwner = meta.islandOwnership[cfg.targetIslandId];
  if (existingOwner && existingOwner !== actor.id) {
    return { ok: false, reason: "ISLAND_ALREADY_OWNED_BY_OTHER" };
  }

  // Grant island development rights once
  meta.islandOwnership[cfg.targetIslandId] = actor.id;
  if (S) {
    if (!S.islands || typeof S.islands !== "object") S.islands = { owned: ["harbor_0"] };
    if (!Array.isArray(S.islands.owned)) S.islands.owned = ["harbor_0"];
    if (!S.islands.owned.includes(cfg.targetIslandId)) S.islands.owned.push(cfg.targetIslandId);
  }

  // Grant dragon clue referencing real BATCH_02 world anchor (NEVER reveals chart fog!)
  const clue = {
    clueId: `clue_${cfg.id}_${actor.id}`,
    sourceGuardianId: cfg.id,
    discoveredAt: now,
    holderPlayerId: actor.id,
    targetRegionId: cfg.dragonTargetRegionId,
    targetAnchor: { ...cfg.dragonAnchor },
    authorizedChallengeId: "FINAL_ABYSSAL_DRAGON",
    grantedByEventId: eventId || `gwin_${now}`,
  };
  meta.dragonClues[actor.id] = clue;

  // Preserve creature identity (do NOT force creature death), lift hostile guard restriction
  progress.state = GUARDIAN_STATES.CLEARED;
  progress.islandRightsGranted = true;
  progress.dragonClueGranted = true;
  progress.hostileGuardActive = false;
  progress.creatureAlive = true;
  progress.completionEventId = clue.grantedByEventId;
  progress.clearedAt = now;
  progress.revision += 1;
  worldRuntime.state.revision += 1;

  const result = {
    guardianId: cfg.id,
    islandId: cfg.targetIslandId,
    ownerId: actor.id,
    clue,
  };
  if (dedupKey) worldRuntime.state.eventLedger[dedupKey] = result;
  return { ok: true, duplicate: false, result, progress };
}

/** Handles capsize/rescue failure or voluntary exit cleanly so player can retry without corrupt state. */
export function failOrExitGuardianChallenge(guardianId, reason = "CAPSIZE_RESCUE", worldRuntime) {
  const progress = ensureGuardianProgress(guardianId, worldRuntime);
  if (!progress) return { ok: false, reason: "UNKNOWN_GUARDIAN" };
  if (progress.state === GUARDIAN_STATES.CLEARED) return { ok: false, reason: "ALREADY_CLEARED" };
  progress.state = GUARDIAN_STATES.FAILED;
  progress.activeEnemyIds = [];
  progress.activeWaveIndex = null;
  progress.lastFailReason = reason;
  progress.revision += 1;
  worldRuntime.state.revision += 1;
  return { ok: true, progress };
}

/**
 * Final Abyssal Dragon challenge access gate.
 * - Players may freely sail into and observe the dragon region at any time (NO invisible walls/teleport).
 * - Legacy saves that already legally cleared the dragon retain access.
 * - New/uncleared saves require BOTH guardian victory AND a valid dragon clue.
 */
export function canEnterFinalDragonChallenge(S, worldRuntime, actorId = "local_player") {
  if (S?.boss?.ramDefeated || S?.boss?.finalVictory) {
    return { ok: true, legacyCleared: true };
  }
  const meta = ensureGuardianStore(worldRuntime);
  const clearedGuardian = Object.values(meta?.guardians || {}).some(
    (g) => g && g.state === GUARDIAN_STATES.CLEARED && g.dragonClueGranted
  );
  const clue = meta?.dragonClues?.[actorId];
  const hasValidClue = Boolean(clue && clue.sourceGuardianId && clue.authorizedChallengeId === "FINAL_ABYSSAL_DRAGON");

  if (!clearedGuardian || !hasValidClue) {
    return {
      ok: false,
      reason: "DRAGON_CLUE_REQUIRED",
      messageZh: "你已经抵达深渊龙域，但尚未获得守岛海怪的恶龙线索，暂时无法开启最终恶龙挑战（可继续自由探索此海域）。",
    };
  }
  return { ok: true, clue };
}

/** Lightweight coiled sea monster visual built with SharedAssetRegistry (LOD friendly, zero heavy physics). */
export function buildCoiledGuardianMesh(assetRegistry, guardianId = "ISLAND_GUARDIAN_001") {
  const cfg = getGuardianConfig(guardianId);
  const reg = assetRegistry || new SharedAssetRegistry();
  const group = new THREE.Group();
  group.name = `guardian_${guardianId}`;

  const bodyGeo = reg.acquire(
    SharedAssetRegistry.makeKey("guardian_coil_geo", 0, "torus"),
    () => new THREE.TorusGeometry(26, 2.2, 8, 28, Math.PI * 1.65),
    "geometry"
  );
  const bodyMat = reg.acquire(
    SharedAssetRegistry.makeKey("guardian_coil_mat", 0, "deep_teal"),
    () => new THREE.MeshLambertMaterial({ color: 0x1b6d7c }),
    "material"
  );
  const coil = new THREE.Mesh(bodyGeo, bodyMat);
  coil.rotation.x = Math.PI / 2;
  coil.position.y = 1.4;
  group.add(coil);

  if (cfg?.position) {
    group.position.set(cfg.position.x, cfg.position.y, cfg.position.z);
  }
  return group;
}
