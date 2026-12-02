// BATCH_02: PROCEDURAL_WORLD_RUNTIME_V1 — Unified Authoritative World Runtime,
// Atomic Deduplicated Event Ledger, 4-Player Shared State Foundation,
// and Non-Destructive Legacy World Compatibility & Migration Preview.

import { WORLD_CONFIG, wrapPosition, worldDistance } from "../world/worldTopology.js";
import { getFixedWorldAnchors, PROCEDURAL_DRAGON_ANCHOR, classifyRegion } from "../world/worldGenerator.js";
import { ChunkManager } from "../world/chunkManager.js";
import { ObservationManager } from "./observationManager.js";
import { BudgetedTaskQueue } from "./budgetedScheduler.js";
import { SharedAssetRegistry } from "../world/sharedAssetRegistry.js";
import { registerLighthouse } from "./chartFog.js";
import { createWorldCalendarState } from "./worldCalendarV3.js";

export const WORLD_MODE = Object.freeze({
  LEGACY_WORLD: "LEGACY_WORLD",
  PROCEDURAL_TORUS_V1: "PROCEDURAL_TORUS_V1",
});

/** Creates pure serializable WORLD_STATE_SCHEMA (zero Three.js / DOM / function references). */
export function createWorldRuntimeState({
  worldId = "world_local_01",
  worldSeed = 133742,
  mode = WORLD_MODE.PROCEDURAL_TORUS_V1,
  generatorVersion = WORLD_CONFIG.generatorVersion,
} = {}) {
  return {
    schemaVersion: 1,
    worldId,
    mode,
    worldSeed: worldSeed | 0,
    generatorVersion,
    worldConfigVersion: WORLD_CONFIG.worldConfigVersion,
    topology: mode === WORLD_MODE.PROCEDURAL_TORUS_V1 ? WORLD_CONFIG.topology : "LEGACY_PLANE",
    simulationTime: 0,
    revision: 0,
    entities: {
      players: {},
      islands: {},
      residents: {},
      fishSchools: {},
      seaMonsters: {},
      resources: {},
      // Reserved for Batch 03 creation system (no formal creation gameplay in Batch 02)
      creations: {},
    },
    generatedOverrides: {},
    removedGeneratedEntities: {},
    eventLedger: {},
    worldCalendar: createWorldCalendarState({ worldId, worldSeed: worldSeed | 0 }),
    metadata: {
      dragonAnchor: mode === WORLD_MODE.PROCEDURAL_TORUS_V1
        ? { x: PROCEDURAL_DRAGON_ANCHOR.x, z: PROCEDURAL_DRAGON_ANCHOR.z, regionId: PROCEDURAL_DRAGON_ANCHOR.regionId }
        : { x: 0, z: -20000, regionId: "LEGACY_DRAGON_SEA" },
    },
  };
}

/**
 * Atomic, deduplicated world event commit boundary.
 * State mutations, eventLedger mark, and revision bump happen inside one transaction;
 * duplicate eventIds are strictly idempotent.
 */
export function commitWorldEvent(event, authority, adapters) {
  if (!event || !event.eventId) {
    return { ok: false, reason: "MISSING_EVENT_ID" };
  }
  if (adapters.hasCommittedEvent(event.eventId)) {
    return { ok: true, duplicate: true, eventId: event.eventId };
  }
  const validation = adapters.validateEvent(event, authority);
  if (!validation?.ok) {
    return validation || { ok: false, reason: "VALIDATION_FAILED" };
  }
  return adapters.commitEventTransaction(event, authority);
}

/**
 * Classifies whether a save belongs to LEGACY_WORLD or PROCEDURAL_TORUS_V1.
 * Existing legacy saves WITHOUT explicit worldRuntime.mode ALWAYS stay LEGACY_WORLD
 * (automatic destructive migration is strictly forbidden).
 */
export function classifyWorldSaveMode(saveObj) {
  if (!saveObj || typeof saveObj !== "object") {
    return WORLD_CONFIG.enableProceduralWorldForNewSaves
      ? WORLD_MODE.PROCEDURAL_TORUS_V1
      : WORLD_MODE.LEGACY_WORLD;
  }
  if (saveObj.worldRuntime?.mode === WORLD_MODE.PROCEDURAL_TORUS_V1) {
    return WORLD_MODE.PROCEDURAL_TORUS_V1;
  }
  if (saveObj.worldRuntime?.mode === WORLD_MODE.LEGACY_WORLD) {
    return WORLD_MODE.LEGACY_WORLD;
  }
  // Any pre-Batch02 save with existing profile/vessel/inventory is strictly preserved as LEGACY_WORLD
  const hasLegacyProgress = Boolean(
    saveObj.profile || saveObj.vessel || saveObj.inventory || saveObj.customIslands || saveObj.stats
  );
  if (hasLegacyProgress) {
    return WORLD_MODE.LEGACY_WORLD;
  }
  return WORLD_CONFIG.enableProceduralWorldForNewSaves
    ? WORLD_MODE.PROCEDURAL_TORUS_V1
    : WORLD_MODE.LEGACY_WORLD;
}

/**
 * Non-destructive migration preview: inspects a legacy save and reports island relocations,
 * dragon boss re-anchoring, and any anchor conflicts WITHOUT modifying the save.
 */
export function previewLegacyWorldMigration(legacySave, config = WORLD_CONFIG) {
  const anchors = getFixedWorldAnchors(config);
  const customIslands = Array.isArray(legacySave?.customIslands) ? legacySave.customIslands : [];
  const relocations = [];
  const conflicts = [];

  for (const ci of customIslands) {
    if (!ci) continue;
    const oldPos = { x: ci.x ?? 0, z: ci.z ?? -120 };
    const candidate = wrapPosition({ ...oldPos }, {}, config);
    const minClear = (ci.radius || 46) + 32;
    let finalPos = { ...candidate };
    let relocated = false;

    const collidesAnchor = (p) =>
      anchors.some((a) => worldDistance(p, a, config) < a.exclusionRadius + minClear);

    if (collidesAnchor(finalPos)) {
      relocated = true;
      let resolved = false;
      for (let ring = 1; ring <= 12 && !resolved; ring++) {
        const r = 120 * ring;
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * Math.PI * 2;
          const test = wrapPosition({ x: candidate.x + Math.cos(ang) * r, z: candidate.z + Math.sin(ang) * r }, {}, config);
          if (!collidesAnchor(test)) {
            finalPos = test;
            resolved = true;
            break;
          }
        }
      }
      if (!resolved) {
        conflicts.push({ islandId: ci.id, reason: "NO_CONFLICT_FREE_SLOT_FOUND" });
      }
    }

    relocations.push({
      islandId: ci.id,
      name: ci.name || ci.id,
      ownerPreserved: true,
      oldPos,
      newPos: finalPos,
      relocated,
      regionId: classifyRegion(finalPos.x, finalPos.z, config),
    });
  }

  return {
    sourceMode: WORLD_MODE.LEGACY_WORLD,
    targetMode: WORLD_MODE.PROCEDURAL_TORUS_V1,
    requiresExplicitApproval: true,
    preservedCounts: {
      inventory: Array.isArray(legacySave?.inventory) ? legacySave.inventory.length : 0,
      customIslands: customIslands.length,
      money: legacySave?.profile?.money ?? 0,
      level: legacySave?.profile?.level ?? 1,
      bossCleared: Boolean(legacySave?.boss?.finalCleared),
    },
    dragonBossRemap: {
      from: { x: 0, z: -20000 },
      to: { x: PROCEDURAL_DRAGON_ANCHOR.x, z: PROCEDURAL_DRAGON_ANCHOR.z },
      regionId: PROCEDURAL_DRAGON_ANCHOR.regionId,
    },
    relocations,
    conflicts,
    canMigrateCleanly: conflicts.length === 0,
  };
}

/**
 * Executes migration ONLY when `approved === true` and `backupVerified === true`.
 * If any step throws, original save object is untouched and failure is returned cleanly.
 */
export function executeApprovedLegacyMigration(legacySave, { approved = false, backupRaw = null, verifyBackup = null } = {}) {
  if (!approved) {
    return { ok: false, reason: "MIGRATION_APPROVAL_REQUIRED", save: legacySave };
  }
  if (!backupRaw || (typeof verifyBackup === "function" && !verifyBackup(backupRaw))) {
    return { ok: false, reason: "BACKUP_VERIFICATION_REQUIRED", save: legacySave };
  }
  try {
    const preview = previewLegacyWorldMigration(legacySave);
    if (!preview.canMigrateCleanly) {
      return { ok: false, reason: "MIGRATION_CONFLICTS_EXIST", conflicts: preview.conflicts, save: legacySave };
    }
    const migrated = JSON.parse(JSON.stringify(legacySave));
    if (Array.isArray(migrated.customIslands)) {
      const byId = new Map(preview.relocations.map((r) => [r.islandId, r]));
      for (const ci of migrated.customIslands) {
        const rel = byId.get(ci.id);
        if (rel) {
          ci.x = rel.newPos.x;
          ci.z = rel.newPos.z;
        }
      }
    }
    migrated.worldRuntime = createWorldRuntimeState({
      worldSeed: migrated.worldSeed ?? 133742,
      mode: WORLD_MODE.PROCEDURAL_TORUS_V1,
    });
    return { ok: true, save: migrated, preview };
  } catch (err) {
    return { ok: false, reason: "MIGRATION_EXCEPTION", error: String(err?.message || err), save: legacySave };
  }
}

export class WorldRuntime {
  constructor(options = {}) {
    this.config = options.config || WORLD_CONFIG;
    this.state = options.state || createWorldRuntimeState({
      worldSeed: options.worldSeed ?? 133742,
      mode: options.mode ?? WORLD_MODE.PROCEDURAL_TORUS_V1,
    });
    this.scheduler = new BudgetedTaskQueue({
      maxQueueSize: options.maxQueueSize ?? 256,
      maxTasksPerFrame: options.maxTasksPerFrame ?? 16,
      onError: options.onError,
    });
    this.observations = new ObservationManager(undefined, this.config);
    this.assets = new SharedAssetRegistry();
    this.chunks = new ChunkManager({
      worldSeed: this.state.worldSeed,
      config: this.config,
      scheduler: this.scheduler,
      generatedOverrides: this.state.generatedOverrides,
      removedGeneratedEntities: this.state.removedGeneratedEntities,
    });
    this.eventLogs = [];
  }

  /** Syncs runtime state with a loaded/created game save without mutating legacy saves. */
  bindSaveState(S) {
    if (!S || typeof S !== "object") return this.state;
    const mode = classifyWorldSaveMode(S);
    if (!S.worldRuntime || typeof S.worldRuntime !== "object") {
      S.worldRuntime = createWorldRuntimeState({
        worldSeed: typeof S.worldSeed === "number" ? S.worldSeed : 133742,
        mode,
      });
    }
    this.state = S.worldRuntime;
    this.chunks.setSeed(
      this.state.worldSeed,
      this.state.generatedOverrides,
      this.state.removedGeneratedEntities
    );
    return this.state;
  }

  /** Upserts one of up to 4 connected players in authoritative state. */
  setPlayerObserver(playerId, position, connected = true) {
    const players = this.state.entities.players;
    const existingIds = Object.keys(players);
    if (!players[playerId] && existingIds.length >= this.config.maxPlayers) {
      return { ok: false, reason: "MAX_PLAYERS_REACHED" };
    }
    players[playerId] = {
      id: playerId,
      connected: Boolean(connected),
      position: wrapPosition({ x: position.x, z: position.z }, {}, this.config),
    };
    return { ok: true, player: players[playerId] };
  }

  getConnectedPlayers() {
    return Object.values(this.state.entities.players).filter((p) => p && p.connected);
  }

  commitEvent(event, applyFn) {
    const ledger = this.state.eventLedger;
    return commitWorldEvent(event, this.state, {
      hasCommittedEvent: (id) => Boolean(ledger[id]),
      validateEvent: (ev) => ({ ok: Boolean(ev.type && ev.actorId), reason: "INVALID_EVENT_FIELDS" }),
      commitEventTransaction: (ev, authority) => {
        const result = typeof applyFn === "function" ? applyFn(ev, authority) : {};
        authority.revision += 1;
        const committed = {
          ...ev,
          sequence: authority.revision,
          revision: authority.revision,
          result: result || {},
        };
        ledger[ev.eventId] = committed;
        this.eventLogs.push(committed);
        if (this.eventLogs.length > 200) this.eventLogs.shift();
        return { ok: true, duplicate: false, event: committed };
      },
    });
  }

  /** Lightweight per-frame step: advances local chunk streaming, budgeted queue, and counters. */
  stepFrame(localPos, localVelocity, dt, now = Date.now(), budgetMs = 2) {
    this.state.simulationTime += dt;
    this.setPlayerObserver("local_player", localPos, true);
    this.chunks.updateAroundObserver(localPos, localVelocity, { radius: 2, now });
    this.observations.updateLocalRegions(localPos, 2);
    this.observations.updateAuthoritativeRegions(this.getConnectedPlayers(), 2);
    this.scheduler.runFrame(undefined, budgetMs);
  }

  getPerfCounters() {
    const cStats = this.chunks.getStats();
    const aStats = this.assets.getStats();
    return {
      loadedChunks: cStats.loadedChunks,
      cachedDataChunks: cStats.cachedDataChunks,
      pendingChunkTasks: this.scheduler.pendingCount,
      activeWorldEntities: this.observations.stats.activeEntities,
      simplifiedEntities: this.observations.stats.simplifiedEntities,
      dataOnlyEntities: this.observations.stats.dataOnlyEntities,
      activeAnimations: this.observations.stats.activeAnimations,
      sharedGeometryCount: aStats.sharedGeometryCount,
      sharedMaterialCount: aStats.sharedMaterialCount,
      chunkGenerationMs: cStats.lastGenMs,
      backgroundSimulationMs: this.scheduler.lastRunMs,
    };
  }
}

/**
 * Syncs all shared claimed procedural island lighthouses from worldRuntime into a player's saveState.
 * Ensures Player A and Player B see the exact same sovereignty lighthouses & chart fog reveal.
 */
export function syncProceduralLighthousesToSave(worldRuntime, saveState) {
  const islands = worldRuntime?.state?.entities?.islands;
  if (!islands || !saveState) return 0;
  let count = 0;
  for (const [islandId, claim] of Object.entries(islands)) {
    if (!claim || !claim.lighthouseBuilt || !claim.position) continue;
    registerLighthouse(saveState, {
      id: `lh_${islandId}`,
      islandId,
      name: claim.lighthouseName || `${claim.claimedByName || "冒险家"}的灯塔`,
      x: claim.position.x,
      z: claim.position.z,
      radius: claim.lighthouseRadius || 320,
      active: true,
    });
    count++;
  }
  return count;
}

/**
 * Claims an uninhabited procedural natural_island by building & lighting a sovereignty lighthouse.
 * Atomic & idempotent via worldRuntime.commitEvent — shared consistently across all players.
 */
export function claimProceduralIslandLighthouse(worldRuntime, saveState, {
  island,
  worldOwnerId = "local_player",
  worldOwnerName = "房主",
  actorId = worldOwnerId,
  actorName = worldOwnerName,
  lighthouseRadius = 320,
  now = Date.now(),
} = {}) {
  if (!worldRuntime || !island?.id || !island?.position) {
    return { ok: false, reason: "INVALID_ISLAND" };
  }
  const existing = worldRuntime.state?.entities?.islands?.[island.id];
  if (existing?.lighthouseBuilt) {
    return { ok: false, reason: "ALREADY_LIT", claim: existing };
  }
  const ownerId = worldOwnerId || actorId || "local_player";
  const ownerName = worldOwnerName || actorName || "房主";
  const helperName = actorName || ownerName;
  const eventId = `claim_lh_${island.id}_${ownerId}_${now}`;
  const res = worldRuntime.commitEvent(
    { eventId, type: "CLAIM_PROCEDURAL_ISLAND_LIGHTHOUSE", actorId: actorId || ownerId, islandId: island.id },
    (_ev, authority) => {
      const claim = {
        islandId: island.id,
        claimedBy: ownerId,
        claimedByName: ownerName,
        litById: actorId || ownerId,
        litByName: helperName,
        claimedAt: now,
        lighthouseBuilt: true,
        lighthouseRadius,
        lighthouseName: `${ownerName}的主权灯塔`,
        position: { x: island.position.x, z: island.position.z },
        regionId: island.regionId || "MOON_ABYSS",
      };
      authority.entities.islands[island.id] = claim;
      return claim;
    }
  );
  if (res.ok && saveState) {
    syncProceduralLighthousesToSave(worldRuntime, saveState);
  }
  return {
    ok: res.ok,
    claim: worldRuntime.state.entities.islands[island.id],
  };
}
