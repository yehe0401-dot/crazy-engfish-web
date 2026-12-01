// SPEED_LINES_AND_BOOST_FEEDBACK_V1
// Lightweight screen-space speed lines, dynamic FOV, wind audio & wake boost feedback
// for both Surfboard and Boat. Zero heavy post-processing or fullscreen motion blur.
// Shared across Web (DOM Canvas overlay) and WeChat Mini Game (direct Canvas2D draw).

export const SPEED_FEEDBACK_CONFIG = {
  enabled: true,

  useScreenSpaceSpeedLines: true,
  useHeavyPostProcessMotionBlur: false,

  enableFovBoost: true,
  enableWindAudioBoost: true,
  enableWakeBoost: true,

  speedThresholdStart: 0.70,
  speedThresholdStrong: 0.85,
  speedThresholdMax: 1.00,

  surf: {
    lineCountMin: 8,
    lineCountMax: 14,
    alphaMin: 0.08,
    alphaMax: 0.28,
    lengthMin: 0.08,
    lengthMax: 0.22,
    widthMin: 1,
    widthMax: 3,
    color: "rgba(255,255,255,0.9)",
    fovBase: 60,
    fovMax: 68,
  },

  boat: {
    lineCountMin: 6,
    lineCountMax: 10,
    alphaMin: 0.06,
    alphaMax: 0.22,
    lengthMin: 0.06,
    lengthMax: 0.18,
    widthMin: 1,
    widthMax: 3,
    color: "rgba(220,245,255,0.85)",
    fovBase: 60,
    fovMax: 65,
  },
};

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

export function getSpeed01(currentSpeed, maxSpeed) {
  if (!maxSpeed || maxSpeed <= 0) return 0;
  return Math.max(0, Math.min(1.2, (currentSpeed || 0) / maxSpeed));
}

export function getBoostFactor(speed01, config = SPEED_FEEDBACK_CONFIG) {
  if (!config.enabled || speed01 < config.speedThresholdStart) return 0;
  const denom = Math.max(1e-4, config.speedThresholdMax - config.speedThresholdStart);
  return clamp01((speed01 - config.speedThresholdStart) / denom);
}

/**
 * Pure computation of visual speed feedback state for surf or boat.
 * extraBurst affects ONLY visual/audio presentation (never alters physical speed).
 */
export function computeSpeedFeedback(mode, ctx = {}, config = SPEED_FEEDBACK_CONFIG) {
  const profile = mode === "surf" ? config.surf : config.boat;
  if (!config.enabled || ctx.stalled || ctx.crashed || ctx.capsized) {
    return {
      mode,
      visible: false,
      boost: 0,
      speed01: 0,
      lineCount: 0,
      alpha: 0,
      lengthRatio: 0,
      lineWidth: profile.widthMin,
      targetFov: profile.fovBase,
      wakeBoost: 0,
      windBoost: 0,
    };
  }
  const speed01 = getSpeed01(ctx.currentSpeed || 0, ctx.maxSpeed || 1);
  const baseBoost = getBoostFactor(speed01, config);
  const extraBurst = mode === "surf"
    ? (ctx.perfectJumpBurst || 0) + (ctx.comboBurst || 0) + (ctx.trickLandingBurst || 0)
    : (ctx.dashBurst || 0) + (ctx.tailwindBurst || 0);
  const boost = clamp01(baseBoost + extraBurst);
  const visible = Boolean(config.useScreenSpaceSpeedLines && boost > 0.005);

  const webDetailScale = ctx.highDetail ? 1.15 : 1.0;
  const lineCount = visible
    ? Math.round(lerpNum(profile.lineCountMin, profile.lineCountMax, boost) * webDetailScale)
    : 0;

  return {
    mode,
    visible,
    boost,
    speed01,
    lineCount,
    alpha: visible ? lerpNum(profile.alphaMin, profile.alphaMax, boost) : 0,
    lengthRatio: visible ? lerpNum(profile.lengthMin, profile.lengthMax, boost) : 0,
    lineWidth: visible ? lerpNum(profile.widthMin, profile.widthMax, boost) : profile.widthMin,
    color: profile.color,
    targetFov: config.enableFovBoost ? lerpNum(profile.fovBase, profile.fovMax, boost) : profile.fovBase,
    wakeBoost: config.enableWakeBoost ? boost : 0,
    windBoost: config.enableWindAudioBoost ? (mode === "boat" ? boost * 0.8 : boost) : 0,
  };
}

/**
 * Zero-allocation Canvas2D screen-space edge/corner speed line renderer.
 * Draws radial streaks strictly along left/right edges and 4 corners pulling backward.
 * Works identically on Web Overlay Canvas and WeChat Mini Game HUD Canvas.
 */
export function drawSpeedLines2D(ctx, width, height, state, timeSec = 0) {
  if (!ctx || !state || !state.visible || state.lineCount <= 0 || state.alpha <= 0) return;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const diag = Math.hypot(cx, cy);
  const streakLen = diag * state.lengthRatio;

  ctx.save();
  ctx.strokeStyle = state.color || "rgba(255,255,255,0.9)";
  ctx.lineWidth = state.lineWidth || 1.5;
  ctx.lineCap = "round";
  ctx.globalAlpha = state.alpha;

  const n = state.lineCount;
  for (let i = 0; i < n; i++) {
    // Distribute lines predominantly along left & right edges and 4 corners
    const side = i % 2 === 0 ? 0 : Math.PI; // left or right fan
    const spread = (((i * 7) % n) / Math.max(1, n) - 0.5) * 1.55; // +/- ~44 deg around horizontal edges
    const angle = side + spread;
    const phase = (timeSec * (2.6 + (i % 3) * 0.7) + i * 0.37) % 1;
    const outerR = diag * (0.76 + phase * 0.28);
    const innerR = Math.max(diag * 0.52, outerR - streakLen * (0.75 + (i % 4) * 0.14));

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(cx + cosA * innerR, cy + sinA * innerR);
    ctx.lineTo(cx + cosA * outerR, cy + sinA * outerR);
    ctx.stroke();
  }
  ctx.restore();
}

/** Web DOM lightweight Canvas overlay controller (pointer-events: none, zero WebGL post-processing). */
export class SpeedLinesOverlay {
  constructor(config = SPEED_FEEDBACK_CONFIG) {
    this.config = config;
    this.mode = "surf";
    this.intensity = 0;
    this.visible = false;
    this.time = 0;
    this.canvas = null;
    this.ctx = null;

    if (typeof document !== "undefined") {
      const c = document.createElement("canvas");
      c.id = "speed-lines-overlay";
      c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:12;display:none;";
      document.body.appendChild(c);
      this.canvas = c;
      this.ctx = c.getContext("2d");
      this._resize();
      if (typeof window !== "undefined") {
        window.addEventListener("resize", () => this._resize());
        window.__SPEED_FEEDBACK__ = {
          config: this.config,
          setEnabled: (v) => { this.config.enabled = Boolean(v); if (!v) this.setVisible(false); },
          setFovBoost: (v) => { this.config.enableFovBoost = Boolean(v); },
          getState: () => ({ mode: this.mode, intensity: this.intensity, visible: this.visible, enabled: this.config.enabled }),
        };
      }
    }
  }

  _resize() {
    if (!this.canvas || typeof window === "undefined") return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
    if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setMode(mode) {
    this.mode = mode === "boat" ? "boat" : "surf";
  }

  setIntensity(v) {
    this.intensity = clamp01(v || 0);
  }

  setVisible(on) {
    this.visible = Boolean(on && this.config.enabled && this.config.useScreenSpaceSpeedLines);
    if (this.canvas) this.canvas.style.display = this.visible ? "block" : "none";
  }

  render(dt, stateOverride = null) {
    this.time += Math.min(dt || 0.016, 0.05);
    if (!this.ctx || !this.canvas) return;
    const w = typeof window !== "undefined" ? window.innerWidth : this.canvas.width;
    const h = typeof window !== "undefined" ? window.innerHeight : this.canvas.height;
    this.ctx.clearRect(0, 0, w, h);
    if (!this.visible || this.intensity <= 0.005) return;
    const st = stateOverride || computeSpeedFeedback(this.mode, {
      currentSpeed: this.config.speedThresholdStart + this.intensity * (this.config.speedThresholdMax - this.config.speedThresholdStart),
      maxSpeed: 1,
      highDetail: true,
    }, this.config);
    drawSpeedLines2D(this.ctx, w, h, st, this.time);
  }
}

export function updateSurfSpeedFeedback(ctx) {
  const st = computeSpeedFeedback("surf", ctx, SPEED_FEEDBACK_CONFIG);
  ctx.speedLines?.setMode?.("surf");
  ctx.speedLines?.setIntensity?.(st.boost);
  ctx.speedLines?.setVisible?.(st.visible);
  if (SPEED_FEEDBACK_CONFIG.enableFovBoost && ctx.camera?.setDynamicFov) {
    ctx.camera.setDynamicFov(st.targetFov);
  }
  if (SPEED_FEEDBACK_CONFIG.enableWakeBoost && ctx.wakeFx?.setBoost) {
    ctx.wakeFx.setBoost(st.wakeBoost);
  }
  if (SPEED_FEEDBACK_CONFIG.enableWindAudioBoost && ctx.audio?.setWindBoost) {
    ctx.audio.setWindBoost(st.windBoost);
  }
  return st;
}

export function updateBoatSpeedFeedback(ctx) {
  const st = computeSpeedFeedback("boat", ctx, SPEED_FEEDBACK_CONFIG);
  ctx.speedLines?.setMode?.("boat");
  ctx.speedLines?.setIntensity?.(st.boost);
  ctx.speedLines?.setVisible?.(st.visible);
  if (SPEED_FEEDBACK_CONFIG.enableFovBoost && ctx.camera?.setDynamicFov) {
    ctx.camera.setDynamicFov(st.targetFov);
  }
  if (SPEED_FEEDBACK_CONFIG.enableWakeBoost && ctx.wakeFx?.setBoost) {
    ctx.wakeFx.setBoost(st.wakeBoost);
  }
  if (SPEED_FEEDBACK_CONFIG.enableWindAudioBoost && ctx.audio?.setWindBoost) {
    ctx.audio.setWindBoost(st.windBoost);
  }
  return st;
}
