// BATCH_01 + BATCH_02 — Unified Lightweight Zero-Allocation Performance Monitor.
// Uses a fixed Float32Array(600) ring buffer (zero per-frame heap allocations).
// Counts real foreground long frames (>50ms, >100ms, >500ms) honestly without hiding stutters.
// Unavailable browser/GPU metrics strictly return null (never fabricated).

const BUFFER_SIZE = 600;
const TAB_SLEEP_GUARD_MS = 10_000;

export class PerformanceMonitor {
  constructor(bufferSize = BUFFER_SIZE) {
    this.bufferSize = bufferSize;
    this.frameTimes = new Float32Array(bufferSize);
    this._scratch = new Float32Array(bufferSize);
    this.writeIndex = 0;
    this.sampleCount = 0;
    this.lastTimestamp = null;
    this.slowFramesOver50Ms = 0;
    this.slowFramesOver100Ms = 0;
    this.slowFramesOver500Ms = 0;
    this.hudEnabled = false;
    this._hudEl = null;
    this._lastHudRenderMs = 0;
  }

  /** Resets frame delta baseline on visibilitychange so background tab sleep never poisons stats. */
  resetFrameClock() {
    this.lastTimestamp = null;
  }

  /**
   * Records a real foreground frame timestamp (ms). Zero heap allocations per call.
   * Real foreground long frames (>50ms / >100ms / >500ms) are recorded & counted honestly.
   */
  recordFrame(now) {
    const ts = typeof now === "number" ? now : (typeof performance !== "undefined" ? performance.now() : Date.now());
    if (this.lastTimestamp === null) {
      this.lastTimestamp = ts;
      return null;
    }
    const delta = ts - this.lastTimestamp;
    this.lastTimestamp = ts;
    if (!(delta > 0) || delta > TAB_SLEEP_GUARD_MS) {
      return null;
    }
    if (delta > 50) this.slowFramesOver50Ms += 1;
    if (delta > 100) this.slowFramesOver100Ms += 1;
    if (delta > 500) this.slowFramesOver500Ms += 1;

    this.frameTimes[this.writeIndex] = delta;
    this.writeIndex = (this.writeIndex + 1) % this.bufferSize;
    if (this.sampleCount < this.bufferSize) {
      this.sampleCount += 1;
    }
    return delta;
  }

  /**
   * Computes real metrics from recorded samples + Three.js renderer.info + runtime/world counters.
   * Unavailable metrics strictly return null.
   */
  getReport(renderer = null, runtimeCounters = null) {
    const n = this.sampleCount;
    let avgFrameMs = null;
    let avgFps = null;
    let p95FrameMs = null;
    let p99FrameMs = null;
    let maxFrameMs = null;

    if (n > 0) {
      let sum = 0;
      let maxV = 0;
      for (let i = 0; i < n; i++) {
        const v = this.frameTimes[i];
        this._scratch[i] = v;
        sum += v;
        if (v > maxV) maxV = v;
      }
      const view = this._scratch.subarray(0, n);
      view.sort();
      avgFrameMs = +(sum / n).toFixed(2);
      avgFps = avgFrameMs > 0 ? +(1000 / avgFrameMs).toFixed(1) : null;
      p95FrameMs = +view[Math.min(n - 1, Math.floor(n * 0.95))].toFixed(2);
      p99FrameMs = +view[Math.min(n - 1, Math.floor(n * 0.99))].toFixed(2);
      maxFrameMs = +maxV.toFixed(2);
    }

    const rInfo = renderer?.info || null;
    const drawCalls = typeof rInfo?.render?.calls === "number" ? rInfo.render.calls : null;
    const triangles = typeof rInfo?.render?.triangles === "number" ? rInfo.render.triangles : null;
    const geometries = typeof rInfo?.memory?.geometries === "number" ? rInfo.memory.geometries : null;
    const textures = typeof rInfo?.memory?.textures === "number" ? rInfo.memory.textures : null;

    let jsHeapUsedMB = null;
    if (typeof performance !== "undefined" && performance.memory && typeof performance.memory.usedJSHeapSize === "number") {
      jsHeapUsedMB = +(performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2);
    }

    const num = (v) => (typeof v === "number" ? v : null);
    const rc = runtimeCounters || {};

    return {
      sampleCount: n,
      avgFps,
      avgFrameMs,
      p95FrameMs,
      p99FrameMs,
      frameTimeP95: p95FrameMs,
      frameTimeP99: p99FrameMs,
      maxFrameMs,
      slowFramesOver50Ms: this.slowFramesOver50Ms,
      slowFramesOver100Ms: this.slowFramesOver100Ms,
      slowFramesOver500Ms: this.slowFramesOver500Ms,
      drawCalls,
      triangles,
      geometries,
      textures,
      jsHeapUsedMB,
      counters: runtimeCounters
        ? {
            loadedChunks: num(rc.loadedChunks),
            cachedDataChunks: num(rc.cachedDataChunks),
            pendingChunkTasks: num(rc.pendingChunkTasks),
            activeWorldEntities: num(rc.activeWorldEntities),
            simplifiedEntities: num(rc.simplifiedEntities),
            dataOnlyEntities: num(rc.dataOnlyEntities),
            activeAnimations: num(rc.activeAnimations),
            sharedGeometryCount: num(rc.sharedGeometryCount),
            sharedMaterialCount: num(rc.sharedMaterialCount),
            activeResidents: num(rc.activeResidents),
            dataOnlyResidents: num(rc.dataOnlyResidents),
            activeFishSchools: num(rc.activeFishSchools),
            activeSeaMonsters: num(rc.activeSeaMonsters),
            activeBuildingColliders: num(rc.activeBuildingColliders),
            backgroundSimulationMs: num(rc.backgroundSimulationMs),
            chunkGenerationMs: num(rc.chunkGenerationMs),
            chunkUploadMs: num(rc.chunkUploadMs),
          }
        : null,
    };
  }

  toggleHud() {
    this.hudEnabled = !this.hudEnabled;
    if (typeof document === "undefined") return this.hudEnabled;
    if (this.hudEnabled) {
      if (!this._hudEl) {
        const el = document.createElement("div");
        el.id = "perf-debug-hud";
        el.style.cssText = [
          "position:fixed",
          "left:10px",
          "bottom:10px",
          "z-index:9999",
          "padding:8px 10px",
          "border-radius:8px",
          "background:rgba(10,20,34,0.82)",
          "color:#d8f3ff",
          "font:11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace",
          "pointer-events:none",
          "white-space:pre",
          "border:1px solid rgba(120,210,255,0.35)",
        ].join(";");
        document.body.appendChild(el);
        this._hudEl = el;
      }
      this._hudEl.style.display = "block";
      this._lastHudRenderMs = 0;
    } else if (this._hudEl) {
      this._hudEl.style.display = "none";
    }
    return this.hudEnabled;
  }

  updateHud(now, renderer = null, runtimeCounters = null) {
    if (!this.hudEnabled || !this._hudEl) return;
    if (now - this._lastHudRenderMs < 500) return;
    this._lastHudRenderMs = now;
    const r = this.getReport(renderer, runtimeCounters);
    const fmt = (v, suffix = "") => (v === null || v === undefined ? "N/A" : `${v}${suffix}`);
    const c = r.counters;
    this._hudEl.textContent =
      `PERF (F9) | FPS: ${fmt(r.avgFps)} | Avg: ${fmt(r.avgFrameMs, "ms")} | P95: ${fmt(r.p95FrameMs, "ms")} | P99: ${fmt(r.p99FrameMs, "ms")} | >50/100/500ms: ${r.slowFramesOver50Ms}/${r.slowFramesOver100Ms}/${r.slowFramesOver500Ms}\n` +
      `Draws: ${fmt(r.drawCalls)} | Tris: ${fmt(r.triangles)} | Geo: ${fmt(r.geometries)} | Tex: ${fmt(r.textures)} | Heap: ${fmt(r.jsHeapUsedMB, "MB")}\n` +
      `Chunks: Load=${fmt(c?.loadedChunks)} Cache=${fmt(c?.cachedDataChunks)} Queue=${fmt(c?.pendingChunkTasks)} Gen=${fmt(c?.chunkGenerationMs, "ms")} | Anim=${fmt(c?.activeAnimations)}\n` +
      `Entities: Res=${fmt(c?.activeResidents)} Schools=${fmt(c?.activeFishSchools)} Boss=${fmt(c?.activeSeaMonsters)} Colliders=${fmt(c?.activeBuildingColliders)}`;
  }
}
