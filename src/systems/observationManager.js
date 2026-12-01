// BATCH_02: PROCEDURAL_WORLD_RUNTIME_V1 — Observation-Driven Runtime Modes & 4-Player Union.
// Separates authoritative multi-observer simulation regions from each client's local render region.
// Includes reserved `shouldAnimateCreation` interface for Batch 03 without implementing creation gameplay.

import { WORLD_CONFIG, worldDistanceSquared, worldToChunkCoords, chunkKey } from "../world/worldTopology.js";

export const RUNTIME_MODE = Object.freeze({
  ACTIVE: "ACTIVE",
  SIMPLIFIED: "SIMPLIFIED",
  DATA_ONLY: "DATA_ONLY",
});

export const OBSERVATION_CONFIG = Object.freeze({
  activeEnterDistance: 80,
  activeExitDistance: 105,
  simplifiedEnterDistance: 200,
  simplifiedExitDistance: 240,
  observerRefreshMs: 250,
  idleChunkUnloadDelayMs: 3000,
  useHysteresis: true,
});

export function evaluateObservationMode(distanceSquared, previousMode = RUNTIME_MODE.DATA_ONLY, config = OBSERVATION_CONFIG) {
  const activeRadius =
    config.useHysteresis && previousMode === RUNTIME_MODE.ACTIVE
      ? config.activeExitDistance
      : config.activeEnterDistance;

  if (distanceSquared <= activeRadius * activeRadius) {
    return RUNTIME_MODE.ACTIVE;
  }

  const simplifiedRadius =
    config.useHysteresis && previousMode !== RUNTIME_MODE.DATA_ONLY
      ? config.simplifiedExitDistance
      : config.simplifiedEnterDistance;

  if (distanceSquared <= simplifiedRadius * simplifiedRadius) {
    return RUNTIME_MODE.SIMPLIFIED;
  }

  return RUNTIME_MODE.DATA_ONLY;
}

/**
 * Reserved animation gate for future Batch 03 creation instances.
 * Pausing distant animation never deletes logical state; re-entering restores state from simulationTime.
 */
export function shouldAnimateCreation(entity, context = {}) {
  if (!context.hasLocalObserver) return false;
  if (!context.visualResourceReady) return false;
  if (context.runtimeMode === RUNTIME_MODE.DATA_ONLY) return false;

  const behavior = entity?.behavior;
  if (!behavior || behavior.mode === "STATIC") return false;
  if (behavior.mode === "INTERACTION") {
    return (context.now || 0) < (behavior.activeUntil || 0);
  }
  if (behavior.mode === "CONDITIONAL") {
    return context.conditionSatisfied === true;
  }
  if (behavior.mode === "PERMANENT") {
    return Boolean(context.animationBudgetAvailable);
  }
  return false;
}

/**
 * Computes authoritative chunk region union for up to 4 connected players.
 * Each client still renders ONLY its own local observation neighborhood.
 */
export function getAuthoritativeObservationRegions(players, queryRegions, outSet = new Set()) {
  outSet.clear();
  if (!Array.isArray(players)) return outSet;
  let counted = 0;
  for (const player of players) {
    if (!player || !player.connected || !player.position) continue;
    if (counted >= WORLD_CONFIG.maxPlayers) break;
    counted += 1;
    for (const regionId of queryRegions(player.position)) {
      outSet.add(regionId);
    }
  }
  return outSet;
}

export class ObservationManager {
  constructor(config = OBSERVATION_CONFIG, worldConfig = WORLD_CONFIG) {
    this.config = config;
    this.worldConfig = worldConfig;
    this.entityModes = new Map();
    this._authoritativeRegions = new Set();
    this._localRegions = new Set();
    this._lastPlayerChunks = new Map();
    this._lastRefreshAt = -Infinity;
    this.stats = {
      activeEntities: 0,
      simplifiedEntities: 0,
      dataOnlyEntities: 0,
      activeAnimations: 0,
    };
  }

  getChunkNeighborhood(pos, radiusChunks = 2) {
    const { cx, cz } = worldToChunkCoords(pos.x, pos.z, this.worldConfig);
    const out = [];
    for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
      for (let dz = -radiusChunks; dz <= radiusChunks; dz++) {
        out.push(chunkKey(cx + dx, cz + dz, this.worldConfig));
      }
    }
    return out;
  }

  /**
   * Updates authoritative union across connected players (only recomputes when a player changes chunk
   * or force=true, avoiding per-frame Set rebuilds).
   */
  updateAuthoritativeRegions(players, radiusChunks = 2, force = false) {
    let changed = force || this._lastPlayerChunks.size !== players.filter((p) => p?.connected).length;
    if (!changed) {
      for (const p of players) {
        if (!p?.connected || !p.position) continue;
        const { cx, cz } = worldToChunkCoords(p.position.x, p.position.z, this.worldConfig);
        const ck = `${cx}:${cz}`;
        if (this._lastPlayerChunks.get(p.id) !== ck) {
          changed = true;
          break;
        }
      }
    }
    if (!changed) return this._authoritativeRegions;

    this._lastPlayerChunks.clear();
    for (const p of players) {
      if (!p?.connected || !p.position) continue;
      const { cx, cz } = worldToChunkCoords(p.position.x, p.position.z, this.worldConfig);
      this._lastPlayerChunks.set(p.id, `${cx}:${cz}`);
    }
    return getAuthoritativeObservationRegions(
      players,
      (pos) => this.getChunkNeighborhood(pos, radiusChunks),
      this._authoritativeRegions
    );
  }

  /** Updates ONLY the local client's render neighborhood around localPlayerPos. */
  updateLocalRegions(localPlayerPos, radiusChunks = 2) {
    this._localRegions.clear();
    if (!localPlayerPos) return this._localRegions;
    for (const k of this.getChunkNeighborhood(localPlayerPos, radiusChunks)) {
      this._localRegions.add(k);
    }
    return this._localRegions;
  }

  /** Evaluates & caches runtime mode for an entity relative to a single local observer (or nearest of observers). */
  evaluateEntity(entityId, entityPos, observers, now = 0) {
    let minD2 = Infinity;
    if (Array.isArray(observers)) {
      for (const obs of observers) {
        if (!obs) continue;
        const d2 = worldDistanceSquared(entityPos, obs, this.worldConfig);
        if (d2 < minD2) minD2 = d2;
      }
    } else if (observers) {
      minD2 = worldDistanceSquared(entityPos, observers, this.worldConfig);
    }
    const prev = this.entityModes.get(entityId) ?? RUNTIME_MODE.DATA_ONLY;
    const next = evaluateObservationMode(minD2, prev, this.config);
    this.entityModes.set(entityId, next);
    this._lastRefreshAt = now;
    return next;
  }

  recomputeStats(entities, localObserverPos, now = 0, animationBudget = 16) {
    let active = 0;
    let simplified = 0;
    let dataOnly = 0;
    let anims = 0;
    for (const ent of entities) {
      if (!ent || !ent.position) continue;
      const mode = this.evaluateEntity(ent.id, ent.position, localObserverPos, now);
      if (mode === RUNTIME_MODE.ACTIVE) active += 1;
      else if (mode === RUNTIME_MODE.SIMPLIFIED) simplified += 1;
      else dataOnly += 1;

      if (shouldAnimateCreation(ent, {
        hasLocalObserver: Boolean(localObserverPos),
        visualResourceReady: ent.visualReady !== false,
        runtimeMode: mode,
        now,
        conditionSatisfied: Boolean(ent.conditionSatisfied),
        animationBudgetAvailable: anims < animationBudget,
      })) {
        anims += 1;
      }
    }
    this.stats.activeEntities = active;
    this.stats.simplifiedEntities = simplified;
    this.stats.dataOnlyEntities = dataOnly;
    this.stats.activeAnimations = anims;
    return { ...this.stats };
  }
}
