// BATCH_01 BASELINE_STABILITY_V1 — Lightweight Zero-Allocation Performance Monitor.
// Uses a fixed Float32Array(600) ring buffer (zero per-frame heap allocations).
// Unavailable browser/GPU metrics strictly return null (never fabricated).

const BUFFER_SIZE = 600;
const MAX_VALID_FRAME_MS = 500;

export class PerformanceMonitor {
  constructor(bufferSize = BUFFER_SIZE) {
    this.bufferSize = bufferSize;
    this.frameTimes = new Float32Array(bufferSize);
    this._scratch = new Float32Array(bufferSize);
    this.writeIndex = 0;
    this.sampleCount = 0;
    this.lastTimestamp = null;
    this.hudEnabled = false;
    this._hudEl = null;
    this._lastHudRenderMs = 0;
  }

  /** Resets frame delta baseline (call on visibilitychange resume to prevent tab-switch spikes). */
  resetFrameClock() {
    this.lastTimestamp = null;
  }

  /**
   * Records a frame timestamp (ms). Zero heap allocations per call.
   * Returns the recorded frame delta in ms, or null if skipped (first frame / post-reset / tab gap).
   */
  recordFrame(now) {
    const ts = typeof now === "number" ? now : (typeof performance !== "undefined" ? performance.now() : Date.now());
    if (this.lastTimestamp === null) {
      this.lastTimestamp = ts;
      return null;
    }
    const delta = ts - this.lastTimestamp;
    this.lastTimestamp = ts;
    if (!(delta > 0) || delta > MAX_VALID_FRAME_MS) {
      return null;
    }
    this.frameTimes[this.writeIndex] = delta;
    this.writeIndex = (this.writeIndex + 1) % this.bufferSize;
    if (this.sampleCount < this.bufferSize) {
      this.sampleCount += 1;
    }
    return delta;
  }

  /**
   * Computes real metrics from recorded samples + Three.js renderer.info + runtime counters.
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

    return {
      sampleCount: n,
      avgFps,
      avgFrameMs,
      p95FrameMs,
      p99FrameMs,
      maxFrameMs,
      drawCalls,
      triangles,
      geometries,
      textures,
      jsHeapUsedMB,
      counters: runtimeCounters
        ? {
            activeResidents: typeof runtimeCounters.activeResidents === "number" ? runtimeCounters.activeResidents : null,
            activeFishSchools: typeof runtimeCounters.activeFishSchools === "number" ? runtimeCounters.activeFishSchools : null,
            activeSeaMonsters: typeof runtimeCounters.activeSeaMonsters === "number" ? runtimeCounters.activeSeaMonsters : null,
            activeBuildingColliders: typeof runtimeCounters.activeBuildingColliders === "number" ? runtimeCounters.activeBuildingColliders : null,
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
      `PERF (F9) | FPS: ${fmt(r.avgFps)} | Avg: ${fmt(r.avgFrameMs, "ms")} | P95: ${fmt(r.p95FrameMs, "ms")} | P99: ${fmt(r.p99FrameMs, "ms")}\n` +
      `Draws: ${fmt(r.drawCalls)} | Tris: ${fmt(r.triangles)} | Geo: ${fmt(r.geometries)} | Tex: ${fmt(r.textures)} | Heap: ${fmt(r.jsHeapUsedMB, "MB")}\n` +
      `Entities: Res=${fmt(c?.activeResidents)} Schools=${fmt(c?.activeFishSchools)} Boss=${fmt(c?.activeSeaMonsters)} Colliders=${fmt(c?.activeBuildingColliders)}`;
  }
}
