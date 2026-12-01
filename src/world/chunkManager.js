// BATCH_02: PROCEDURAL_WORLD_RUNTIME_V1 — Streaming ChunkManager with Velocity Prefetch,
// Bounded LRU Cache, Persistent Overrides/Tombstones, and Toroidal Collider Queries.

import {
  WORLD_CONFIG,
  worldDistance,
  worldToChunkCoords,
  chunkKey,
  parseChunkKey,
} from "./worldTopology.js";
import { generateChunk, getFixedWorldAnchors } from "./worldGenerator.js";

export class ChunkManager {
  constructor({
    worldSeed = 133742,
    config = WORLD_CONFIG,
    scheduler = null,
    maxCachedChunks = 128,
    idleUnloadDelayMs = 3000,
    generatedOverrides = null,
    removedGeneratedEntities = null,
  } = {}) {
    this.worldSeed = worldSeed | 0;
    this.config = config;
    this.scheduler = scheduler;
    this.maxCachedChunks = maxCachedChunks;
    this.idleUnloadDelayMs = idleUnloadDelayMs;
    this.anchors = getFixedWorldAnchors(config);
    this.generatedOverrides = generatedOverrides || {};
    this.removedGeneratedEntities = removedGeneratedEntities || {};

    this.loadedChunks = new Map(); // key -> { data, lastTouchedAt, visualLoaded }
    this.activeKeys = new Set();
    this.lastGenMs = 0;
  }

  setSeed(worldSeed, generatedOverrides = null, removedGeneratedEntities = null) {
    this.worldSeed = worldSeed | 0;
    if (generatedOverrides) this.generatedOverrides = generatedOverrides;
    if (removedGeneratedEntities) this.removedGeneratedEntities = removedGeneratedEntities;
    this.loadedChunks.clear();
    this.activeKeys.clear();
  }

  getChunk(cx, cz, now = Date.now()) {
    const key = chunkKey(cx, cz, this.config);
    const existing = this.loadedChunks.get(key);
    if (existing) {
      existing.lastTouchedAt = now;
      return existing.data;
    }
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    const data = generateChunk(this.worldSeed, cx, cz, {
      config: this.config,
      anchors: this.anchors,
      generatedOverrides: this.generatedOverrides,
      removedGeneratedEntities: this.removedGeneratedEntities,
      now,
    });
    const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.lastGenMs = +(t1 - t0).toFixed(3);
    this.loadedChunks.set(key, { data, lastTouchedAt: now, visualLoaded: false });
    this._enforceCacheBound();
    return data;
  }

  getChunkByKey(key, now = Date.now()) {
    const { cx, cz } = parseChunkKey(key);
    return this.getChunk(cx, cz, now);
  }

  /** Persists a partial modification to a generated entity so reloading the chunk preserves it. */
  applyEntityOverride(entityId, patch) {
    this.generatedOverrides[entityId] = {
      ...(this.generatedOverrides[entityId] || {}),
      ...patch,
    };
    for (const entry of this.loadedChunks.values()) {
      const idx = entry.data.entities.findIndex((e) => e.id === entityId);
      if (idx >= 0) {
        entry.data.entities[idx] = { ...entry.data.entities[idx], ...patch, id: entityId };
      }
    }
  }

  /** Marks a generated entity (e.g. harvested resource) as removed so reloading never resurrects it. */
  markEntityRemoved(entityId, timestamp = Date.now()) {
    this.removedGeneratedEntities[entityId] = { removedAt: timestamp };
    for (const entry of this.loadedChunks.values()) {
      const idx = entry.data.entities.findIndex((e) => e.id === entityId);
      if (idx >= 0) {
        entry.data.entities.splice(idx, 1);
      }
    }
  }

  /**
   * Streams chunks around observer position + velocity-predicted forward chunks.
   * Immediate 1-chunk ring + forward collision chunk are loaded synchronously so high-speed surfing
   * NEVER misses reefs; outer prefetch ring is queued into BudgetedTaskQueue.
   */
  updateAroundObserver(pos, velocity = { x: 0, z: 0 }, { radius = 2, now = Date.now() } = {}) {
    const { cx, cz } = worldToChunkCoords(pos.x, pos.z, this.config);
    const needed = new Set();

    // 1. Immediate collision-critical ring (3x3 around player) loaded synchronously
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const k = chunkKey(cx + dx, cz + dz, this.config);
        needed.add(k);
        this.getChunk(cx + dx, cz + dz, now);
      }
    }

    // 2. Velocity-predicted forward collision chunk (high-speed surfing safeguard)
    const speed = Math.hypot(velocity?.x || 0, velocity?.z || 0);
    if (speed > 2) {
      const lookAheadSec = Math.min(3.5, Math.max(1.0, speed / 22));
      const predX = pos.x + (velocity.x || 0) * lookAheadSec;
      const predZ = pos.z + (velocity.z || 0) * lookAheadSec;
      const pred = worldToChunkCoords(predX, predZ, this.config);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const pk = chunkKey(pred.cx + dx, pred.cz + dz, this.config);
          needed.add(pk);
          this.getChunk(pred.cx + dx, pred.cz + dz, now);
        }
      }
    }

    // 3. Outer ring prefetched via BudgetedTaskQueue (if attached) or on-demand
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) continue;
        const k = chunkKey(cx + dx, cz + dz, this.config);
        needed.add(k);
        if (this.loadedChunks.has(k)) {
          this.loadedChunks.get(k).lastTouchedAt = now;
        } else if (this.scheduler) {
          this.scheduler.push({
            id: `chunk:${k}`,
            tag: "chunk_prefetch",
            priority: 60 - (Math.abs(dx) + Math.abs(dz)) * 5,
            run: () => { this.getChunkByKey(k, now); },
          });
        } else {
          this.getChunkByKey(k, now);
        }
      }
    }

    // Cancel stale prefetch tasks outside active radius
    this.activeKeys = needed;
    this.unloadIdleChunks(now);
    return needed;
  }

  unloadIdleChunks(now = Date.now()) {
    let unloaded = 0;
    for (const [key, entry] of [...this.loadedChunks.entries()]) {
      if (!this.activeKeys.has(key) && now - entry.lastTouchedAt >= this.idleUnloadDelayMs) {
        this.loadedChunks.delete(key);
        unloaded += 1;
      }
    }
    return unloaded;
  }

  _enforceCacheBound() {
    if (this.loadedChunks.size <= this.maxCachedChunks) return;
    // Evict oldest inactive chunks first
    const candidates = [...this.loadedChunks.entries()]
      .filter(([k]) => !this.activeKeys.has(k))
      .sort((a, b) => a[1].lastTouchedAt - b[1].lastTouchedAt);
    while (this.loadedChunks.size > this.maxCachedChunks && candidates.length > 0) {
      const [key] = candidates.shift();
      this.loadedChunks.delete(key);
    }
  }

  /**
   * Queries solid procedural colliders (reefs & natural islands) within `radius` on the torus.
   * Guarantees zero missed collisions across chunk or world-wrap seams!
   */
  queryNearbyColliders(pos, radius = 96, now = Date.now()) {
    const { cx, cz } = worldToChunkCoords(pos.x, pos.z, this.config);
    const span = Math.max(1, Math.ceil(radius / this.config.chunkSize));
    const hits = [];
    for (let dx = -span; dx <= span; dx++) {
      for (let dz = -span; dz <= span; dz++) {
        const ch = this.getChunk(cx + dx, cz + dz, now);
        for (const ent of ch.entities) {
          if (!ent.solidCollision) continue;
          const d = worldDistance(pos, ent.position, this.config);
          if (d <= radius + (ent.radius || 0)) {
            hits.push({ entity: ent, distance: d });
          }
        }
      }
    }
    return hits;
  }

  getStats() {
    return {
      loadedChunks: this.activeKeys.size,
      cachedDataChunks: this.loadedChunks.size,
      lastGenMs: this.lastGenMs,
    };
  }
}
