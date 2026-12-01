// BATCH_02: PROCEDURAL_WORLD_RUNTIME_V1 — Reference-Counted Shared Asset Registry.
// Shares geometries, materials, and textures across chunks/entities, prevents premature disposal,
// deduplicates concurrent async loads, and supports clean disposal of unused resources.

export class SharedAssetRegistry {
  constructor() {
    this.entries = new Map();
    this._inflight = new Map();
    this.disposedTotal = 0;
  }

  static makeKey(assetId, lod = 0, materialVariant = "default") {
    return `${assetId}|lod${lod}|${materialVariant}`;
  }

  acquire(key, createResource, kind = "generic") {
    let entry = this.entries.get(key);
    if (!entry) {
      entry = {
        key,
        kind,
        resource: createResource(),
        references: 0,
        lastReleasedAt: 0,
      };
      this.entries.set(key, entry);
    }
    entry.references += 1;
    return entry.resource;
  }

  /**
   * Deduplicates concurrent async loads for the same key and tracks refcount cleanly.
   */
  async acquireAsync(key, loadResourceFn, kind = "generic", signal = null) {
    const existing = this.entries.get(key);
    if (existing) {
      existing.references += 1;
      return existing.resource;
    }
    let promise = this._inflight.get(key);
    if (!promise) {
      promise = Promise.resolve()
        .then(() => loadResourceFn())
        .finally(() => this._inflight.delete(key));
      this._inflight.set(key, promise);
    }
    const resource = await promise;
    if (signal?.aborted) {
      return null;
    }
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { key, kind, resource, references: 0, lastReleasedAt: 0 };
      this.entries.set(key, entry);
    }
    entry.references += 1;
    return entry.resource;
  }

  release(key, now = Date.now()) {
    const entry = this.entries.get(key);
    if (!entry) return;
    if (entry.references <= 0) {
      throw new Error(`ASSET_REFERENCE_UNDERFLOW:${key}`);
    }
    entry.references -= 1;
    if (entry.references === 0) {
      entry.lastReleasedAt = now;
    }
  }

  getRefCount(key) {
    return this.entries.get(key)?.references ?? 0;
  }

  /**
   * Disposes a single resource ONLY when its reference count is strictly 0.
   * Never disposes an actively shared resource!
   */
  disposeUnused(key) {
    const entry = this.entries.get(key);
    if (!entry || entry.references !== 0) {
      return false;
    }
    const res = entry.resource;
    if (res && typeof res.disposeOwnedResources === "function") {
      res.disposeOwnedResources();
    } else if (res && typeof res.dispose === "function") {
      res.dispose();
    }
    this.entries.delete(key);
    this.disposedTotal += 1;
    return true;
  }

  disposeIdleUnused(now = Date.now(), minIdleMs = 0) {
    let count = 0;
    for (const [key, entry] of [...this.entries.entries()]) {
      if (entry.references === 0 && now - entry.lastReleasedAt >= minIdleMs) {
        if (this.disposeUnused(key)) count += 1;
      }
    }
    return count;
  }

  getStats() {
    let sharedGeometryCount = 0;
    let sharedMaterialCount = 0;
    let sharedTextureCount = 0;
    let totalRefs = 0;
    for (const entry of this.entries.values()) {
      totalRefs += entry.references;
      if (entry.kind === "geometry") sharedGeometryCount += 1;
      else if (entry.kind === "material") sharedMaterialCount += 1;
      else if (entry.kind === "texture") sharedTextureCount += 1;
    }
    return {
      totalEntries: this.entries.size,
      totalRefs,
      sharedGeometryCount,
      sharedMaterialCount,
      sharedTextureCount,
      disposedTotal: this.disposedTotal,
    };
  }
}
