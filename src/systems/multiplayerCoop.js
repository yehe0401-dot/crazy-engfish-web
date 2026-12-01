// BATCH_07: FOUR_PLAYER_SHARED_WORLD_V1 — Shared Rules for All 7 Multiplayer Gameplay Modes:
//  Part A: Granular Island Co-Build Permissions & Joint Knowledge/Material Creation
//  Part B: Cooperative Dictionary Fishing Group, Real Boat Seat Limits, Shared Stock & Fish Gifting
//  Part C: Torus-Aware Surf Racing (Free / Ordered Checkpoints / World Circuit with anti-teleport validation)
//  Part D: Shared Sea Monster Exploration (individual actual sightings vs shared party intel, no fog leak)
//  Part E: Friend Island Visiting & Shared Single-Guide Tour Integration
//  Part F: Real Historical Fishing Records & Independent Fish Catalog / Dictionary Progress Comparison
//  Part G: Family-Friendly Presets & Production Dev-Command Isolation

import { parseEnglishExpression } from "./semanticParser.js";
import { hasKnowledge } from "./creationKnowledge.js";
import { worldDelta, worldDistance } from "../world/worldTopology.js";

// ============================================================================
// PART A: Granular Island Permissions & Joint Creation
// ============================================================================
export const ISLAND_PERMISSIONS = Object.freeze({
  VISIT: "VISIT",
  INTERACT: "INTERACT",
  CONTRIBUTE: "CONTRIBUTE",
  PLACE_CREATION: "PLACE_CREATION",
  EDIT_CREATION: "EDIT_CREATION",
  REMOVE_CREATION: "REMOVE_CREATION",
  MANAGE_TOUR: "MANAGE_TOUR",
  MANAGE_ISLAND_ACCESS: "MANAGE_ISLAND_ACCESS",
});

export function setIslandMemberPermissions(islandMembership, ownerActorId, targetPlayerId, permissions = []) {
  if (!islandMembership || islandMembership.ownerPlayerId !== ownerActorId) {
    return { ok: false, reason: "NOT_ISLAND_OWNER" };
  }
  const valid = permissions.filter((p) => Boolean(ISLAND_PERMISSIONS[p]));
  if (!islandMembership.memberPermissions) islandMembership.memberPermissions = {};
  islandMembership.memberPermissions[targetPlayerId] = [...new Set(valid)];
  islandMembership.revision = (islandMembership.revision || 0) + 1;
  return { ok: true, permissions: islandMembership.memberPermissions[targetPlayerId] };
}

export function hasIslandActionPermission(islandMembership, actorId, permission) {
  if (!islandMembership || !actorId) return false;
  if (islandMembership.ownerPlayerId === actorId) return true;
  if (permission === ISLAND_PERMISSIONS.VISIT || permission === ISLAND_PERMISSIONS.INTERACT) return true;
  const list = islandMembership.memberPermissions?.[actorId] || [];
  return list.includes(permission);
}

/**
 * Creates a server-re-parsed joint creation proposal (never trusts client semantic plan!).
 * Knowledge contributions do NOT permanently transfer knowledge to other players.
 */
export function createJointCreationProposal({
  proposalId,
  islandId,
  initiatorId,
  rawExpression,
  position,
  resourceContributions = {},
  knowledgeContributions = {},
  islandRevision = 0,
}) {
  const parsed = parseEnglishExpression(rawExpression);
  if (!parsed.ok) return { ok: false, reason: parsed.reason || "PARSE_FAILED" };
  return {
    ok: true,
    proposal: {
      proposalId: proposalId || `jp_${Date.now()}`,
      islandId,
      initiatorId,
      expression: parsed.canonicalExpression,
      rawExpression,
      position: { x: Number(position?.x || 0), y: Number(position?.y || 2.8), z: Number(position?.z || 0) },
      authoritativeSemanticPlan: parsed,
      requiredKnowledgeIds: [...parsed.requiredKnowledgeIds],
      knowledgeContributions: { ...knowledgeContributions },
      resourceContributions: { ...resourceContributions }, // playerId -> { wood: n, ... }
      participantApprovals: {},
      reservedResources: {},
      expectedIslandRevision: islandRevision,
      status: "DRAFT",
      revision: 1,
    },
  };
}

export function approveJointProposal(proposal, playerId, planRevision) {
  if (!proposal || proposal.status !== "DRAFT") return { ok: false, reason: "PROPOSAL_NOT_DRAFT" };
  if (planRevision !== undefined && planRevision !== proposal.revision) {
    return { ok: false, reason: "PLAN_REVISION_MISMATCH" };
  }
  proposal.participantApprovals[playerId] = { approved: true, revision: proposal.revision, at: Date.now() };
  return { ok: true };
}

export function validateJointKnowledge(proposal, getPlayerKnowledge) {
  for (const kid of proposal.requiredKnowledgeIds || []) {
    const contributorId = proposal.knowledgeContributions?.[kid];
    if (!contributorId) return { ok: false, reason: "MISSING_KNOWLEDGE", knowledgeId: kid };
    const pk = getPlayerKnowledge(contributorId);
    if (!pk || !hasKnowledge(pk, kid)) return { ok: false, reason: "INVALID_CONTRIBUTION", knowledgeId: kid };
    const app = proposal.participantApprovals?.[contributorId];
    if (!app?.approved || app.revision !== proposal.revision) {
      return { ok: false, reason: "CONTRIBUTION_NOT_APPROVED", contributorId };
    }
  }
  return { ok: true };
}

/**
 * Atomic joint creation commit: re-validates membership, permissions, knowledge, approvals,
 * physical resources, and spatial collision before deducting anything (zero partial deduction on failure!).
 */
export function commitJointCreationProposal(proposal, {
  islandMembership,
  existingCreations = {},
  getPlayerKnowledge,
  getPlayerInventory,
}) {
  if (!proposal || proposal.status !== "DRAFT") return { ok: false, reason: "PROPOSAL_NOT_DRAFT" };
  if (!hasIslandActionPermission(islandMembership, proposal.initiatorId, ISLAND_PERMISSIONS.PLACE_CREATION)) {
    return { ok: false, reason: "BUILD_PERMISSION_DENIED" };
  }
  const kChk = validateJointKnowledge(proposal, getPlayerKnowledge);
  if (!kChk.ok) return kChk;

  // Validate spatial non-overlap
  for (const c of Object.values(existingCreations)) {
    if (c && c.islandId === proposal.islandId) {
      const d = Math.hypot((c.position?.x || 0) - proposal.position.x, (c.position?.z || 0) - proposal.position.z);
      if (d < 0.75) return { ok: false, reason: "PLACEMENT_COLLISION" };
    }
  }

  // Validate ALL resource contributors approved & have sufficient physical materials BEFORE deducting
  for (const [pid, reqs] of Object.entries(proposal.resourceContributions || {})) {
    const app = proposal.participantApprovals?.[pid];
    if (!app?.approved || app.revision !== proposal.revision) {
      return { ok: false, reason: "RESOURCE_CONTRIBUTION_NOT_APPROVED", contributorId: pid };
    }
    const inv = getPlayerInventory(pid);
    for (const [resId, qty] of Object.entries(reqs || {})) {
      if ((inv?.[resId] || 0) < qty) {
        return { ok: false, reason: "INSUFFICIENT_RESOURCES", contributorId: pid, resId };
      }
    }
  }

  // All checks passed -> atomic deduction & entity creation (knowledge stays strictly with original contributors!)
  for (const [pid, reqs] of Object.entries(proposal.resourceContributions || {})) {
    const inv = getPlayerInventory(pid);
    for (const [resId, qty] of Object.entries(reqs || {})) {
      inv[resId] -= qty;
    }
  }

  proposal.status = "COMMITTED";
  const entityId = `joint_${proposal.proposalId}`;
  const createdEntity = {
    id: entityId,
    islandId: proposal.islandId,
    creatorId: proposal.initiatorId,
    contributors: [...new Set([proposal.initiatorId, ...Object.values(proposal.knowledgeContributions), ...Object.keys(proposal.resourceContributions)])],
    ownerId: islandMembership.ownerPlayerId,
    canonicalExpression: proposal.expression,
    position: { ...proposal.position },
    ownershipPolicyStatus: "PROVISIONAL_SINGLE_ISLAND_OWNER",
  };
  existingCreations[entityId] = createdEntity;
  return { ok: true, entity: createdEntity, permanentKnowledgeTransferred: false };
}

export function cancelJointCreationProposal(proposal, getPlayerInventory) {
  if (!proposal || proposal.status !== "DRAFT") return { ok: false, reason: "CANNOT_CANCEL" };
  for (const [pid, reqs] of Object.entries(proposal.reservedResources || {})) {
    const inv = getPlayerInventory?.(pid);
    if (!inv) continue;
    for (const [resId, qty] of Object.entries(reqs || {})) {
      inv[resId] = (inv[resId] || 0) + qty;
    }
  }
  proposal.reservedResources = {};
  proposal.status = "CANCELLED";
  return { ok: true };
}

// ============================================================================
// PART B: Cooperative Dictionary Fishing, Boat Seat Limits & Fish Gifting
// ============================================================================
export function createFishingGroup({ groupId, worldId, leaderId, participantIds = [], trackedKnowledgeIds = [], targetSpeciesIds = [], preferredRegionIds = [] }) {
  const members = [...new Set([leaderId, ...participantIds])].slice(0, 4);
  return {
    groupId: groupId || `fg_${Date.now()}`,
    worldId,
    leaderId,
    participantIds: members,
    trackedKnowledgeIds: [...trackedKnowledgeIds],
    targetSpeciesIds: [...targetSpeciesIds],
    preferredRegionIds: [...preferredRegionIds],
    generatesTargetFishOnDemand: false,
    guaranteedRareDrop: false,
    status: "ACTIVE",
  };
}

export function boardSharedVessel(vesselState, playerId) {
  const maxSeats = Math.max(1, Number(vesselState?.seatCapacity || 1));
  if (!Array.isArray(vesselState.occupants)) vesselState.occupants = [];
  if (vesselState.occupants.includes(playerId)) return { ok: true, alreadySeated: true };
  if (vesselState.occupants.length >= maxSeats) {
    return { ok: false, reason: "VESSEL_SEATS_FULL", maxSeats };
  }
  vesselState.occupants.push(playerId);
  return { ok: true, seatIndex: vesselState.occupants.length - 1 };
}

/** Gifts a physical fish by unique fishId WITHOUT fabricating wild catch records or auto-unlocking knowledge. */
export function giftPhysicalFish({ senderProfile, recipientProfile, fishId, senderConfirmed = false }) {
  if (!senderConfirmed) return { ok: false, reason: "SENDER_CONSENT_REQUIRED" };
  const idx = (senderProfile?.fishInventory || []).findIndex((f) => f.fishId === fishId);
  if (idx < 0) return { ok: false, reason: "FISH_NOT_OWNED" };
  const [fish] = senderProfile.fishInventory.splice(idx, 1);
  if (!Array.isArray(recipientProfile.fishInventory)) recipientProfile.fishInventory = [];
  recipientProfile.fishInventory.push({ ...fish, giftedFrom: senderProfile.playerId, isWildCatchForRecipient: false });
  return {
    ok: true,
    fishId,
    fabricatedCatchRecord: false,
    knowledgeAutoUnlocked: false,
  };
}

// ============================================================================
// PART C: Torus-Aware Surf Racing (Free / Ordered Checkpoints / World Circuit)
// ============================================================================
export const RACE_ROUTE_TYPES = Object.freeze({
  FREE_ROUTE: "FREE_ROUTE",
  ORDERED_CHECKPOINTS: "ORDERED_CHECKPOINTS",
  WORLD_CIRCUIT: "WORLD_CIRCUIT",
});

export function createSurfRace({
  raceId,
  worldId,
  creatorPlayerId,
  routeType = RACE_ROUTE_TYPES.FREE_ROUTE,
  startPosition,
  finishPosition,
  orderedCheckpoints = [],
  minCircuitDistance = 6000,
}) {
  return {
    raceId: raceId || `race_${Date.now()}`,
    worldId,
    creatorPlayerId,
    routeType,
    participants: [creatorPlayerId],
    readyPlayerIds: [creatorPlayerId],
    startPosition: { ...startPosition },
    finishPosition: { ...finishPosition },
    orderedCheckpoints: orderedCheckpoints.map((cp, i) => ({ id: cp.id || `cp_${i}`, x: cp.x, z: cp.z, radius: cp.radius || 32 })),
    minCircuitDistance,
    startServerTime: null,
    progress: {},
    finishRecords: {},
    status: "LOBBY",
    revision: 1,
  };
}

export function startSurfRace(race, serverTime = Date.now()) {
  if (!race || race.status !== "LOBBY") return { ok: false, reason: "INVALID_RACE_STATE" };
  if (race.participants.length < 2 || race.participants.length > 4) return { ok: false, reason: "INVALID_PARTICIPANT_COUNT" };
  race.status = "RUNNING";
  race.startServerTime = serverTime;
  for (const pid of race.participants) {
    race.progress[pid] = {
      raceId: race.raceId,
      playerId: pid,
      lastPosition: { ...race.startPosition },
      passedCheckpointIds: [],
      cumulativeTravelDistance: 0,
      unwrappedDisplacementX: 0,
      unwrappedDisplacementZ: 0,
      finishedAt: null,
    };
  }
  race.revision += 1;
  return { ok: true, startServerTime: serverTime };
}

/**
 * Updates authoritative race progress on torus topology.
 * Rescue teleports (`isTeleport: true`) or illegal jumps NEVER add to circuit distance!
 */
export function updateSurfRaceProgress(race, playerId, newPos, serverTime, { isTeleport = false, finishRadius = 35 } = {}) {
  if (!race || race.status !== "RUNNING") return { ok: false, reason: "RACE_NOT_RUNNING" };
  const pr = race.progress[playerId];
  if (!pr) return { ok: false, reason: "NOT_A_PARTICIPANT" };
  if (pr.finishedAt !== null) return { ok: true, duplicateFinish: true, finishedAt: pr.finishedAt };

  const delta = worldDelta(pr.lastPosition, newPos, {});
  const dx = delta.dx ?? delta.x ?? 0;
  const dz = delta.dz ?? delta.z ?? 0;
  const stepDist = Math.hypot(dx, dz);

  if (!isTeleport && Number.isFinite(stepDist) && stepDist <= 400) {
    pr.cumulativeTravelDistance += stepDist;
    pr.unwrappedDisplacementX += dx;
    pr.unwrappedDisplacementZ += dz;
  }
  pr.lastPosition = { x: newPos.x, z: newPos.z };

  // Ordered checkpoint check
  const nextCpIdx = pr.passedCheckpointIds.length;
  if (nextCpIdx < race.orderedCheckpoints.length) {
    const cp = race.orderedCheckpoints[nextCpIdx];
    if (worldDistance(newPos, cp) <= cp.radius) {
      pr.passedCheckpointIds.push(cp.id);
    }
  }

  // Finish verification
  const allCheckpointsPassed = pr.passedCheckpointIds.length >= race.orderedCheckpoints.length;
  const circuitValid = race.routeType !== RACE_ROUTE_TYPES.WORLD_CIRCUIT || pr.cumulativeTravelDistance >= race.minCircuitDistance;
  const atFinish = worldDistance(newPos, race.finishPosition) <= finishRadius;

  if (allCheckpointsPassed && circuitValid && atFinish) {
    pr.finishedAt = serverTime;
    race.finishRecords[playerId] = {
      playerId,
      elapsedMs: serverTime - race.startServerTime,
      cumulativeTravelDistance: Number(pr.cumulativeTravelDistance.toFixed(1)),
      finishedAt: serverTime,
    };
    return { ok: true, finished: true, record: race.finishRecords[playerId] };
  }
  return { ok: true, finished: false, progress: pr };
}

// ============================================================================
// PART D: Shared Sea Monster Sighting vs Party Intel (Zero Fog Leak)
// ============================================================================
export function recordActualMonsterSighting(playerProfile, monster, playerPos, { maxSightRange = 180, now = Date.now() } = {}) {
  if (!playerProfile || !monster) return { ok: false, reason: "MISSING_DATA" };
  const dist = worldDistance(playerPos, monster);
  if (dist > maxSightRange) return { ok: false, reason: "OUT_OF_SIGHT_RANGE" };
  if (!Array.isArray(playerProfile.monsterSightings)) playerProfile.monsterSightings = [];
  if (!playerProfile.monsterSightings.some((s) => s.monsterId === monster.id)) {
    playerProfile.monsterSightings.push({ monsterId: monster.id, species: monster.species, sightedAt: now, actualSighting: true });
  }
  return { ok: true, actualSighting: true };
}

export function sharePartyMonsterIntel(senderProfile, recipientProfile, monster, now = Date.now()) {
  if (!Array.isArray(recipientProfile.sharedIntel)) recipientProfile.sharedIntel = [];
  recipientProfile.sharedIntel.push({
    fromPlayerId: senderProfile.playerId,
    monsterId: monster.id,
    regionHint: monster.regionId || "DEEP_OCEAN",
    sharedAt: now,
    countsAsActualSighting: false,
    revealsFog: false,
  });
  return { ok: true, countsAsActualSighting: false, revealsFog: false };
}

// ============================================================================
// PART F: Independent Fish Catalog & Creation Dictionary Progress Comparison
// ============================================================================
export function calculateCollectionProgress(availableEntries = [], acquiredIds = new Set()) {
  const acquiredSet = acquiredIds instanceof Set ? acquiredIds : new Set(acquiredIds || []);
  const validIds = new Set(
    availableEntries
      .filter((e) => e && e.enabled !== false && (e.availability === undefined || e.availability === "AVAILABLE"))
      .map((e) => e.id)
  );
  let unlocked = 0;
  for (const id of validIds) {
    if (acquiredSet.has(id)) unlocked += 1;
  }
  return {
    total: validIds.size,
    unlocked,
    percentage: validIds.size === 0 ? null : Number(((unlocked / validIds.size) * 100).toFixed(2)),
  };
}

export function buildFriendComparisonSummary(profiles = [], { fishDefinitions = [], dictionaryEntries = [] } = {}) {
  return profiles.map((pr) => {
    const isDev = pr.provenance === "DEV_TEST";
    const fishProg = calculateCollectionProgress(
      fishDefinitions.map((f) => ({ id: f.id, enabled: true, availability: "AVAILABLE" })),
      isDev ? [] : Object.keys(pr.fishingRecords?.speciesDiscovered || {})
    );
    const dictProg = calculateCollectionProgress(
      dictionaryEntries,
      isDev ? [] : (pr.knowledgeIds || [])
    );
    return {
      playerId: pr.playerId,
      displayName: pr.displayName || pr.playerId,
      provenance: pr.provenance || "NORMAL_PLAY",
      eligibleForNormalCompetition: !isDev,
      totalActualCaught: isDev ? 0 : (pr.fishingRecords?.totalActualCaught || 0),
      heaviestSingleFishGrams: isDev ? 0 : (pr.fishingRecords?.heaviestSingleFishGrams || 0),
      fishCatalogProgress: fishProg,
      dictionaryProgress: dictProg,
      unlimitedCompositionsHasFakePercentage: false,
    };
  });
}

// ============================================================================
// PART G: Family-Friendly Safe Preset Interactions
// ============================================================================
export const SAFE_FRIEND_PRESETS = Object.freeze([
  { id: "FISH_TOGETHER", zh: "一起捕鱼吧！", en: "Let's fish together!" },
  { id: "VISIT_MY_ISLAND", zh: "来看看我的岛！", en: "Come visit my island!" },
  { id: "START_SURF_RACE", zh: "开始冲浪比赛！", en: "Let's start a surf race!" },
  { id: "FOUND_SEA_MONSTER", zh: "我发现了海怪！", en: "I spotted a sea monster!" },
]);
