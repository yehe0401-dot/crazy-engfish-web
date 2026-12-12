// Towering Coastline-Wide Linear Wave Walls (Interstellar / Wind Waker Storm feel!)
// Optimized zero-loop stylized fragment foam shader for silky-smooth WebGL FPS.

import * as THREE from "three";

import { WORLD_SIZE, worldDelta } from "./worldTopology.js";

export const WAVE_ORIGIN = Object.freeze({ x: 0, z: -54 });

const TWO_PI = Math.PI * 2;
const TORUS_K_UNIT = TWO_PI / WORLD_SIZE;

// WORLD_WRAP_V1: Exact integer torus harmonics over WORLD_SIZE (60000m)
// so CPU physics and GPU vertex/fragment shaders are C-infinity periodic across +/-30000m seams
// with zero antipode wave clash and zero boundary height/direction pop.
const WAVE1_NX = 12;
const WAVE1_NZ = 630;
const WAVE1_KX = WAVE1_NX * TORUS_K_UNIT;
const WAVE1_KZ = WAVE1_NZ * TORUS_K_UNIT;
const WAVE1_K = Math.hypot(WAVE1_KX, WAVE1_KZ);
const WAVE1_DIR_X = WAVE1_KX / WAVE1_K;
const WAVE1_DIR_Z = WAVE1_KZ / WAVE1_K;
const WAVE1_OMEGA = 0.62;

// Secondary cross-swell with an East-Northeast (+X, -Z) return component
// so players turning back toward Sunlight Island can carve diagonally with usable wave faces.
const WAVE2_NX = 573;
const WAVE2_NZ = -430;
const WAVE2_KX = WAVE2_NX * TORUS_K_UNIT;
const WAVE2_KZ = WAVE2_NZ * TORUS_K_UNIT;
const WAVE2_K = Math.hypot(WAVE2_KX, WAVE2_KZ);
const WAVE2_DIR_X = WAVE2_KX / WAVE2_K;
const WAVE2_DIR_Z = WAVE2_KZ / WAVE2_K;
const WAVE2_OMEGA = 0.78;

// Tertiary surface chop (exact torus periodic)
const WAVE3_NX = 955;
const WAVE3_NZ = 2674;
const WAVE3_KX = WAVE3_NX * TORUS_K_UNIT;
const WAVE3_KZ = WAVE3_NZ * TORUS_K_UNIT;
const WAVE3_OMEGA = 1.35;

function fract(v) {
  return v - Math.floor(v);
}

/**
 * Shared CPU/GPU Ocean Wave Field Sampler (WORLD_WRAP_V1 Toroidal Dual-Swell).
 * Replaces the legacy outward-radial field (which clashed 180 deg at the +/-30000m torus seam)
 * with exact integer-harmonic toroidal waves:
 * - Primary trade-wind swell (~+0.019, +0.9998) flows seamlessly around the 60km torus
 *   with zero seam discontinuity and matches Sunlight Island coastal practice waves.
 * - Secondary cross-swell (~+0.80, -0.60) provides a diagonal return swell for carving back.
 */
const ABYSS_BLEND_START = 2300;
const ABYSS_BLEND_END = 2900;
const MAX_MONSTER_DISTURBANCES = 3;

// Deterministic Moon Abyss current-swell harmonics (fixed on 60km torus; feels organic/random, actually fixed unless disturbed by sea monsters)
const ABYSS_WARP_A_NX = 17;
const ABYSS_WARP_A_NZ = -13;
const ABYSS_WARP_B_NX = 11;
const ABYSS_WARP_B_NZ = 19;
const ABYSS_SW1_NX = 412;
const ABYSS_SW1_NZ = 528;
const ABYSS_SW1_KX = ABYSS_SW1_NX * TORUS_K_UNIT;
const ABYSS_SW1_KZ = ABYSS_SW1_NZ * TORUS_K_UNIT;
const ABYSS_SW2_NX = -590;
const ABYSS_SW2_NZ = 340;
const ABYSS_SW2_KX = ABYSS_SW2_NX * TORUS_K_UNIT;
const ABYSS_SW2_KZ = ABYSS_SW2_NZ * TORUS_K_UNIT;

let _activeDisturbances = [];

export function setGlobalWaveDisturbances(list) {
  if (!Array.isArray(list)) {
    _activeDisturbances = [];
    return;
  }
  _activeDisturbances = list.slice(0, MAX_MONSTER_DISTURBANCES).map((d) => ({
    x: Number(d.x) || 0,
    z: Number(d.z) || 0,
    radius: Math.max(1, Number(d.radius) || 350),
    intensity: Math.max(0, Number(d.intensity) || 0),
    swirlDir: (Number(d.swirlDir) || 1) >= 0 ? 1 : -1,
    phaseSeed: Number(d.phaseSeed) || 0,
  }));
}

export function getGlobalWaveDisturbances() {
  return _activeDisturbances;
}

function smoothstep(edge0, edge1, x) {
  const v = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return v * v * (3 - 2 * v);
}

/**
 * Shared CPU/GPU Ocean Wave Field Sampler (WORLD_WRAP_V1 + Moon Abyss Current + Sea Monster Distortion).
 * - Shallow/mid seas: coherent periodic dual-swell across 60km torus (zero boundary clash)
 * - Moon Abyss (r >= 2600m): transitions into fixed toroidal domain-warped current swells
 *   (feels organic/random, actually deterministic & learnable on saved routes unless a sea monster arrives)
 * - Active sea monsters distort nearby wave height (surge up to ~2.1x) and scramble wave direction
 */
export function sampleWaveField(wx, wz, t, waveScale, disturbances = _activeDisturbances) {
  const scale = Math.max(0, Number(waveScale) || 0);
  const ux = fract(wx / WORLD_SIZE);
  const uz = fract(wz / WORLD_SIZE);

  // Torus distance from Sunlight Island origin for smooth Moon Abyss current transition
  const ox = worldDelta(WAVE_ORIGIN.x, wx);
  const oz = worldDelta(WAVE_ORIGIN.z, wz);
  const distFromOrigin = Math.hypot(ox, oz);
  const abyssBlend = smoothstep(ABYSS_BLEND_START, ABYSS_BLEND_END, distFromOrigin);

  // Fixed toroidal domain-warp in Moon Abyss (creates organic current feel while remaining 100% deterministic)
  const warpPhiA = TWO_PI * fract(ABYSS_WARP_A_NX * ux + ABYSS_WARP_A_NZ * uz);
  const warpPhiB = TWO_PI * fract(ABYSS_WARP_B_NX * ux + ABYSS_WARP_B_NZ * uz);
  const warpPhase = abyssBlend * (1.65 * Math.sin(warpPhiA) + 1.25 * Math.cos(warpPhiB));

  // Component 1 (dominant toroidal trade-wind swell)
  const p1 = TWO_PI * fract(WAVE1_NX * ux + WAVE1_NZ * uz) + warpPhase * 0.65 - t * WAVE1_OMEGA;
  const s1 = Math.sin(p1) * 0.5 + 0.5;
  const c1 = Math.cos(p1);
  const wall1 = Math.pow(s1, 2.35) * 2.2 - 0.72;
  const dWall1dP = 2.35 * Math.pow(Math.max(s1, 0.0001), 1.35) * (0.5 * c1) * 2.2;

  // Component 2 (secondary diagonal cross-swell for carving & return routes)
  const p2 = TWO_PI * fract(WAVE2_NX * ux + WAVE2_NZ * uz) - warpPhase * 0.45 - t * WAVE2_OMEGA;
  const s2 = Math.sin(p2) * 0.5 + 0.5;
  const c2 = Math.cos(p2);
  const wall2 = Math.pow(s2, 2.0) * 0.85 - 0.3;
  const dWall2dP = 2.0 * s2 * (0.5 * c2) * 0.85;

  // Component 3 (surface chop)
  const p3 = TWO_PI * fract(WAVE3_NX * ux + WAVE3_NZ * uz) - t * WAVE3_OMEGA;
  const chop = Math.sin(p3) * 0.09;
  const dChopdP = Math.cos(p3) * 0.09;

  // Moon Abyss fixed multi-directional current swells (blended in smoothly past 2300m-2900m)
  let abyssHeight = 0;
  let abyssGradX = 0;
  let abyssGradZ = 0;
  let abyssVel = 0;
  if (abyssBlend > 0.0001) {
    const ap1 = TWO_PI * fract(ABYSS_SW1_NX * ux + ABYSS_SW1_NZ * uz) + warpPhase - t * 0.54;
    const ap2 = TWO_PI * fract(ABYSS_SW2_NX * ux + ABYSS_SW2_NZ * uz) - warpPhase * 0.85 - t * 0.71;
    const aH1 = Math.sin(ap1) * 0.95;
    const aH2 = Math.cos(ap2) * 0.72;
    abyssHeight = (aH1 + aH2) * abyssBlend;
    abyssGradX = (Math.cos(ap1) * 0.95 * ABYSS_SW1_KX - Math.sin(ap2) * 0.72 * ABYSS_SW2_KX) * abyssBlend;
    abyssGradZ = (Math.cos(ap1) * 0.95 * ABYSS_SW1_KZ - Math.sin(ap2) * 0.72 * ABYSS_SW2_KZ) * abyssBlend;
    abyssVel = (-Math.cos(ap1) * 0.95 * 0.54 + Math.sin(ap2) * 0.72 * 0.71) * abyssBlend;
  }

  // Sea monster real-time disturbance (height surge + direction scrambling)
  let disturbStrength = 0;
  let disturbRotAngle = 0;
  let disturbExtraY = 0;
  let disturbGradX = 0;
  let disturbGradZ = 0;
  if (disturbances && disturbances.length) {
    for (let i = 0; i < disturbances.length && i < MAX_MONSTER_DISTURBANCES; i++) {
      const m = disturbances[i];
      if (!m || m.intensity <= 0.001) continue;
      const mdx = worldDelta(m.x, wx);
      const mdz = worldDelta(m.z, wz);
      const md = Math.hypot(mdx, mdz);
      if (md >= m.radius) continue;
      const wFactor = smoothstep(m.radius, m.radius * 0.15, md) * m.intensity;
      disturbStrength = Math.min(1.5, disturbStrength + wFactor);
      const swirl = (m.swirlDir || 1);
      disturbRotAngle += wFactor * (1.85 * swirl + 0.65 * Math.sin(t * 0.45 + (m.phaseSeed || 0)));
      const chaosPhase = md * 0.095 - t * 1.45 + (m.phaseSeed || 0);
      const chaosWave = Math.sin(chaosPhase) * 1.25 * wFactor;
      disturbExtraY += chaosWave;
      if (md > 0.01) {
        const dChaos = Math.cos(chaosPhase) * 0.095 * 1.25 * wFactor;
        disturbGradX += dChaos * (mdx / md);
        disturbGradZ += dChaos * (mdz / md);
      }
    }
  }

  const heightGain = 1.0 + Math.min(1.25, disturbStrength * 0.95);
  const baseHeight = wall1 * (1.18 - abyssBlend * 0.28) + wall2 * 0.5 + chop + abyssHeight;
  const height = (baseHeight * heightGain + disturbExtraY) * scale;

  const g1 = dWall1dP * (1.18 - abyssBlend * 0.28) * heightGain * scale;
  const g2 = dWall2dP * 0.5 * heightGain * scale;
  const g3 = dChopdP * heightGain * scale;

  const rawGradX = g1 * WAVE1_KX + g2 * WAVE2_KX + g3 * WAVE3_KX + abyssGradX * heightGain * scale + disturbGradX * scale;
  const rawGradZ = g1 * WAVE1_KZ + g2 * WAVE2_KZ + g3 * WAVE3_KZ + abyssGradZ * heightGain * scale + disturbGradZ * scale;

  // Apply directional rotation when inside a sea monster disturbance zone (and subtle fixed current angle in Moon Abyss)
  const totalRot = abyssBlend * 0.45 * Math.sin(warpPhiA) + disturbRotAngle;
  const cosR = Math.cos(totalRot);
  const sinR = Math.sin(totalRot);
  const dirX = WAVE1_DIR_X * cosR - WAVE1_DIR_Z * sinR;
  const dirZ = WAVE1_DIR_X * sinR + WAVE1_DIR_Z * cosR;
  const gradientX = rawGradX * cosR - rawGradZ * sinR;
  const gradientZ = rawGradX * sinR + rawGradZ * cosR;

  const verticalVelocity = (
    (-dWall1dP * WAVE1_OMEGA * (1.18 - abyssBlend * 0.28)
    - dWall2dP * WAVE2_OMEGA * 0.5
    - dChopdP * WAVE3_OMEGA
    + abyssVel) * heightGain
  ) * scale;

  const amplitude = scale * 1.65 * heightGain;
  const phaseSpeed = WAVE1_OMEGA / WAVE1_K;

  const slopeAlongDir = gradientX * dirX + gradientZ * dirZ;
  const crestScore = scale > 0.01
    ? Math.max(0, Math.min(1, s1 * s1 * (1 - Math.min(1, Math.abs(slopeAlongDir) / 0.22))))
    : 0;
  const faceQuality = scale > 0.01
    ? Math.max(0, Math.min(1, 0.35 + 0.65 * Math.min(1, Math.hypot(gradientX, gradientZ) / Math.max(0.08, scale * 0.22))))
    : 0;

  return {
    height,
    gradientX,
    gradientZ,
    verticalVelocity,
    directionX: dirX,
    directionZ: dirZ,
    secondaryDirectionX: WAVE2_DIR_X,
    secondaryDirectionZ: WAVE2_DIR_Z,
    abyssBlend,
    disturbance: disturbStrength,
    amplitude,
    phaseSpeed,
    crestScore,
    faceQuality,
  };
}

export function sampleWaveHeight(wx, wz, t, waveScale) {
  return sampleWaveField(wx, wz, t, waveScale).height;
}

export function createWaveFieldSampler(getWaveScaleFn) {
  return {
    sample(x, z, time) {
      const ws = typeof getWaveScaleFn === "function" ? getWaveScaleFn(x, z) : Number(getWaveScaleFn || 0);
      return sampleWaveField(x, z, time, ws);
    },
  };
}

// 1x1 white fallback (R = 1 -> 28m from shore = open sea) so an unbound sampler never renders black.
let _fallbackShorelineTex = null;
function getFallbackShorelineTexture() {
  if (_fallbackShorelineTex) return _fallbackShorelineTex;
  _fallbackShorelineTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  _fallbackShorelineTex.needsUpdate = true;
  _fallbackShorelineTex.userData.shared = true;
  return _fallbackShorelineTex;
}

const VERT = /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  uniform vec2 uVesselPos;
  uniform vec4 uMonsterDisturb[3];
  uniform vec4 uMonsterMeta[3];
  uniform int uMonsterCount;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vFogDepth;
  varying float vDisturb;

  const float TWO_PI = 6.28318530718;
  const float WORLD_SIZE = 60000.0;
  const float HALF_WORLD = 30000.0;
  const float TORUS_K_UNIT = 6.28318530718 / 60000.0;

  vec2 torusDelta(vec2 fromP, vec2 toP) {
    return mod(toP - fromP + HALF_WORLD, WORLD_SIZE) - HALF_WORLD;
  }

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float t = uTime;

    float d = length(wp.xz - uVesselPos);
    float mask = 1.0 - smoothstep(105.0, 145.0, d);

    vec2 u = fract(wp.xz / WORLD_SIZE);
    float distFromOrigin = length(torusDelta(vec2(0.0, -54.0), wp.xz));
    float abyssBlend = smoothstep(2300.0, 2900.0, distFromOrigin);

    float warpPhiA = TWO_PI * fract(17.0 * u.x - 13.0 * u.y);
    float warpPhiB = TWO_PI * fract(11.0 * u.x + 19.0 * u.y);
    float warpPhase = abyssBlend * (1.65 * sin(warpPhiA) + 1.25 * cos(warpPhiB));

    // Component 1: primary toroidal trade-wind swell (nx=12, nz=630)
    float p1 = TWO_PI * fract(12.0 * u.x + 630.0 * u.y) + warpPhase * 0.65 - t * 0.62;
    float s1 = sin(p1) * 0.5 + 0.5;
    float c1 = cos(p1);
    float wall1 = pow(s1, 2.35) * 2.2 - 0.72;
    float dWall1dP = 2.35 * pow(max(s1, 0.0001), 1.35) * (0.5 * c1) * 2.2;
    float k1x = 12.0 * TORUS_K_UNIT;
    float k1z = 630.0 * TORUS_K_UNIT;

    // Component 2: secondary diagonal return cross-swell (nx=573, nz=-430)
    float p2 = TWO_PI * fract(573.0 * u.x - 430.0 * u.y) - warpPhase * 0.45 - t * 0.78;
    float s2 = sin(p2) * 0.5 + 0.5;
    float c2 = cos(p2);
    float wall2 = pow(s2, 2.0) * 0.85 - 0.3;
    float dWall2dP = 2.0 * s2 * (0.5 * c2) * 0.85;
    float k2x = 573.0 * TORUS_K_UNIT;
    float k2z = -430.0 * TORUS_K_UNIT;

    // Component 3: periodic surface chop (nx=955, nz=2674)
    float p3 = TWO_PI * fract(955.0 * u.x + 2674.0 * u.y) - t * 1.35;
    float chop = sin(p3) * 0.09;
    float dChopdP = cos(p3) * 0.09;
    float k3x = 955.0 * TORUS_K_UNIT;
    float k3z = 2674.0 * TORUS_K_UNIT;

    // Moon Abyss fixed current swells
    float ap1 = TWO_PI * fract(412.0 * u.x + 528.0 * u.y) + warpPhase - t * 0.54;
    float ap2 = TWO_PI * fract(-590.0 * u.x + 340.0 * u.y) - warpPhase * 0.85 - t * 0.71;
    float abyssH = (sin(ap1) * 0.95 + cos(ap2) * 0.72) * abyssBlend;
    float abyssGX = (cos(ap1) * 0.95 * (412.0 * TORUS_K_UNIT) - sin(ap2) * 0.72 * (-590.0 * TORUS_K_UNIT)) * abyssBlend;
    float abyssGZ = (cos(ap1) * 0.95 * (528.0 * TORUS_K_UNIT) - sin(ap2) * 0.72 * (340.0 * TORUS_K_UNIT)) * abyssBlend;

    // Sea monster real-time disturbance
    float disturbStrength = 0.0;
    float disturbRot = 0.0;
    float disturbExtraY = 0.0;
    float disturbGX = 0.0;
    float disturbGZ = 0.0;
    for (int i = 0; i < 3; i++) {
      if (i >= uMonsterCount) break;
      vec4 md = uMonsterDisturb[i];
      vec4 mm = uMonsterMeta[i];
      if (md.w <= 0.001) continue;
      vec2 relM = torusDelta(md.xy, wp.xz);
      float distM = length(relM);
      if (distM < md.z) {
        float wf = smoothstep(md.z, md.z * 0.15, distM) * md.w;
        disturbStrength = min(1.5, disturbStrength + wf);
        disturbRot += wf * (1.85 * mm.x + 0.65 * sin(t * 0.45 + mm.y));
        float cp = distM * 0.095 - t * 1.45 + mm.y;
        disturbExtraY += sin(cp) * 1.25 * wf;
        if (distM > 0.01) {
          float dcp = cos(cp) * 0.095 * 1.25 * wf;
          disturbGX += dcp * (relM.x / distM);
          disturbGZ += dcp * (relM.y / distM);
        }
      }
    }

    float heightGain = 1.0 + min(1.25, disturbStrength * 0.95);
    float w1Weight = 1.18 - abyssBlend * 0.28;
    float rawY = ((wall1 * w1Weight + wall2 * 0.5 + chop + abyssH) * heightGain + disturbExtraY) * uWaveScale;
    float totalRot = abyssBlend * 0.45 * sin(warpPhiA) + disturbRot;
    float cosR = cos(totalRot);
    float sinR = sin(totalRot);

    float baseCurlX = (c1 * 0.028 + c2 * 0.44) * uWaveScale * 0.52 * heightGain;
    float baseCurlZ = (c1 * 1.45 - c2 * 0.33) * uWaveScale * 0.52 * heightGain;
    float curlX = baseCurlX * cosR - baseCurlZ * sinR;
    float curlZ = baseCurlX * sinR + baseCurlZ * cosR;

    wp.y += rawY * mask;
    wp.x += curlX * mask;
    wp.z += curlZ * mask;

    float rawSX = ((dWall1dP * k1x * w1Weight + dWall2dP * k2x * 0.5 + dChopdP * k3x + abyssGX) * heightGain + disturbGX) * uWaveScale * mask;
    float rawSZ = ((dWall1dP * k1z * w1Weight + dWall2dP * k2z * 0.5 + dChopdP * k3z + abyssGZ) * heightGain + disturbGZ) * uWaveScale * mask;
    float slopeX = rawSX * cosR - rawSZ * sinR;
    float slopeZ = rawSX * sinR + rawSZ * cosR;
    vNormal = normalize(vec3(-slopeX, 1.0, -slopeZ));

    vCrest = clamp((rawY / max(0.4, uWaveScale * 1.65)) * 0.5 + 0.42, 0.0, 1.0);
    vDisturb = clamp(disturbStrength, 0.0, 1.0);
    vWorldPos = wp.xyz;

    vec4 mvPos = viewMatrix * wp;
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uDayFactor;
  uniform float uFoamScale;
  uniform vec3 uHarborLight;
  uniform vec2 uVesselPos;
  // VISUAL_P0-2: World-space shoreline/bathymetry mask (R = shoreDist / 28m, G = seabed depth / 24m)
  uniform sampler2D uShorelineMask;
  uniform vec4 uShorelineRect; // (originX, originZ, sizeMeters, hasMask)

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vFogDepth;
  varying float vDisturb;

  // Smooth hash & 2D value-noise with analytical derivatives (100% organic liquid ripples, ZERO waffle grid or zebra lines!)
  float oHash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
    return fract(p.x * p.y);
  }

  // Returns vec3(value, dVal/dx, dVal/dy) with smooth C2 quintic interpolation
  vec3 oNoiseGrad(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);

    float a = oHash(i);
    float b = oHash(i + vec2(1.0, 0.0));
    float c = oHash(i + vec2(0.0, 1.0));
    float d = oHash(i + vec2(1.0, 1.0));

    float k0 = a;
    float k1 = b - a;
    float k2 = c - a;
    float k3 = a - b - c + d;

    float val = k0 + k1 * u.x + k2 * u.y + k3 * u.x * u.y;
    vec2 grad = du * vec2(k1 + k3 * u.y, k2 + k3 * u.x);
    return vec3(val, grad);
  }

  // Multi-scale domain-warped organic liquid water ripples (silky at eye-level & clean from 320m aerial view!)
  vec3 sampleMicroRipples(vec2 p, float t, float detailFade) {
    // Rotated coordinates prevent axis-aligned patterns
    vec2 p1 = vec2(p.x * 0.86 - p.y * 0.51, p.x * 0.51 + p.y * 0.86) * 0.14 + vec2(t * 0.24, -t * 0.17);
    vec2 p2 = vec2(p.x * 0.42 + p.y * 0.91, -p.x * 0.91 + p.y * 0.42) * 0.34 + vec2(-t * 0.32, t * 0.28);
    vec2 p3 = vec2(p.x * 0.77 - p.y * 0.64, p.x * 0.64 + p.y * 0.77) * 0.78 + vec2(t * 0.46, t * 0.35);

    vec3 n1 = oNoiseGrad(p1);
    vec3 n2 = oNoiseGrad(p2 + n1.yz * 0.42);
    vec3 n3 = oNoiseGrad(p3 - n2.yz * 0.28);

    // Combine broad liquid swells (visible even from distance) + crisp sunlit capillary shimmer (near)
    float midFade = 1.0 - smoothstep(260.0, 1450.0, vFogDepth);
    vec2 grad = (n1.yz * 0.09 * midFade) + (n2.yz * 0.065 + n3.yz * 0.042) * detailFade;
    float glintVal = clamp(n2.x * 0.52 + n3.x * 0.48, 0.0, 1.0);
    return vec3(grad.x, grad.y, glintVal);
  }

  // Soft organic shoreline breakup noise (gentle lacy beach swash, zero open-sea lines)
  float shoreOrganicNoise(vec2 p, float t) {
    vec3 nA = oNoiseGrad(p * 0.22 + vec2(t * 0.14, -t * 0.11));
    vec3 nB = oNoiseGrad(p * 0.51 - vec2(t * 0.18, t * 0.15) + nA.yz * 0.35);
    return clamp(nA.x * 0.58 + nB.x * 0.42, 0.0, 1.0);
  }

  // Loop-free shallow sunlight caustics over golden sandy shoals
  float shallowCaustics(vec2 p, float t) {
    float a = sin(p.x * 1.45 + t * 0.95 + sin(p.y * 1.15 - t * 0.55));
    float b = sin(p.y * 1.65 - t * 0.82 + sin(p.x * 0.98 + t * 0.62));
    float c = sin((p.x - p.y) * 1.10 + t * 0.72);
    float v = abs(a + b + c) / 3.0;
    return pow(clamp(1.0 - v, 0.0, 1.0), 5.5);
  }

  void main() {
    vec2 wp = vWorldPos.xz;
    vec2 rel = wp - uVesselPos;
    float dist = length(rel);
    vec3 baseN = normalize(vNormal);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // VISUAL_P3-1 / OCEAN_DIVING_V1: underside (diver looking up). Snell's window = sky refracted
    // through a ~48.6 deg cone toward the sun; outside the cone total internal reflection (deep teal).
    if (!gl_FrontFacing) {
      vec3 Ru = -V;
      float cosI = clamp(dot(Ru, baseN), 0.0, 1.0);
      vec3 Tr = refract(Ru, -baseN, 1.333);
      float win = smoothstep(0.625, 0.70, cosI);
      float rim = smoothstep(0.58, 0.655, cosI) * (1.0 - smoothstep(0.665, 0.75, cosI));
      float dayU = mix(0.28, 1.0, uDayFactor);
      vec3 skyU = mix(vec3(0.30, 0.72, 0.96), vec3(0.78, 0.96, 1.0), smoothstep(0.72, 1.0, cosI));
      skyU = mix(vec3(0.05, 0.13, 0.27), skyU, uDayFactor);
      float sunD = dot(Tr, Tr) > 1e-4 ? max(dot(normalize(Tr), L), 0.0) : 0.0;
      skyU += uSunColor * (pow(sunD, 70.0) * 2.4 + pow(sunD, 7.0) * 0.32) * dayU;
      vec3 tirU = uFogColor * 0.6 + uShallowColor * 0.06;
      float rip = shoreOrganicNoise(wp * 0.45, uTime * 1.1);
      vec3 colU = mix(tirU, skyU, win);
      colU += vec3(0.55, 0.92, 1.0) * rim * 0.6 * dayU;
      colU += vec3(0.62, 0.95, 1.0) * rip * (0.06 + 0.16 * win) * dayU;
      float fogU = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
      gl_FragColor = vec4(mix(colU, uFogColor, clamp(fogU, 0.0, 1.0)), 1.0);
      return;
    }

    // 1. Silky Micro-Wave Normal Perturbation (organic value-noise gradient -> ZERO horizontal zebra stripes or waffle grid!)
    float detailFade = 1.0 - smoothstep(140.0, 920.0, vFogDepth);
    vec3 micro = sampleMicroRipples(wp * (0.9 + 0.1 * uFoamScale), uTime, detailFade);
    // Soften coarse parallel swell normal tilt in calm bays so water stays glassy and organic
    float swellNormW = clamp(uWaveScale * 1.15, 0.16, 1.0);
    vec3 calmBaseN = normalize(mix(vec3(0.0, 1.0, 0.0), baseN, swellNormW));
    vec3 N = normalize(vec3(calmBaseN.x - micro.x * 1.35, calmBaseN.y, calmBaseN.z - micro.y * 1.35));

    // 2. Real Coast-Attached Zelda Bathymetry Gradient (Crystal Sand-Aqua -> Turquoise -> Cerulean -> Deep Sapphire)
    float shoreDist = 28.0;
    float seabedDepth = 24.0;
    float maskW = 0.0;
    if (uShorelineRect.w > 0.5) {
      vec2 muv = (wp - uShorelineRect.xy) / uShorelineRect.z + 0.5;
      vec2 edge = min(muv, 1.0 - muv);
      maskW = smoothstep(0.0, 0.12, min(edge.x, edge.y));
      vec4 m = texture2D(uShorelineMask, clamp(muv, 0.002, 0.998));
      shoreDist = mix(28.0, m.r * 28.0, maskW);
      seabedDepth = mix(24.0, m.g * 24.0, maskW);
    }

    float shoreEdge = maskW * (1.0 - smoothstep(0.0, 3.6, shoreDist));
    float shallowBand = uShorelineRect.w > 0.5
      ? clamp(max(shoreDist / 22.0, seabedDepth / 8.5), 0.0, 1.0)
      : clamp((dist - 12.0) / 140.0, 0.0, 1.0);
    float deepBand = uShorelineRect.w > 0.5
      ? clamp(seabedDepth / 20.0, 0.0, 1.0)
      : clamp((dist - 40.0) / 360.0, 0.0, 1.0);

    vec3 sandGlassCol = mix(uShallowColor, vec3(0.45, 0.88, 0.82), 0.45);
    vec3 midCerulean = mix(uShallowColor, uDeepColor, 0.54) * vec3(0.92, 1.02, 1.08);
    vec3 waterCol = mix(uShallowColor, midCerulean, smoothstep(0.0, 1.0, shallowBand));
    waterCol = mix(waterCol, uDeepColor, smoothstep(0.16, 1.0, deepBand));
    waterCol = mix(waterCol, sandGlassCol, shoreEdge * 0.55 * uDayFactor);

    // Subtle organic wave-body depth modulation & emerald-cyan subsurface scattering through sunlit crests
    waterCol *= mix(0.93, 1.06, smoothstep(0.15, 0.88, vCrest));
    float sunBack = pow(max(dot(V, -L), 0.0), 3.0) * 0.55 + 0.45;
    float sss = smoothstep(0.46, 0.92, vCrest) * sunBack * clamp(0.12 + uWaveScale * 0.30, 0.0, 0.68);
    waterCol += vec3(0.05, 0.42, 0.52) * sss * mix(0.18, 1.0, uDayFactor);

    // Soft diffuse sunlight lift across liquid wave slopes
    float ndotl = clamp(dot(N, L) * 0.32 + 0.72, 0.62, 1.08);
    waterCol *= ndotl;

    // 3. Crystal-Clear Shallow Seabed Sunlight Caustics (only in clear shallow coastal water < 12m!)
    float causticW = maskW * (1.0 - smoothstep(3.5, 13.0, shoreDist)) * (1.0 - smoothstep(3.5, 8.5, seabedDepth)) * smoothstep(0.25, 0.65, uDayFactor);
    if (causticW > 0.001) {
      float caus = shallowCaustics(wp * 0.40 + micro.xy * 1.6, uTime);
      waterCol += vec3(0.46, 0.84, 0.78) * caus * causticW * 0.34;
    }

    // 4. Physical Schlick Fresnel Sky Reflection (balanced so jewel-blue depth reads cleanly at low eye level!)
    float ndotv = clamp(dot(V, N), 0.0, 1.0);
    float fresnel = 0.025 + 0.975 * pow(1.0 - ndotv, 4.6);
    vec3 reflDir = reflect(-V, N);
    float reflElev = clamp(reflDir.y, 0.0, 1.0);
    vec3 skyZenith = mix(vec3(0.06, 0.14, 0.30), vec3(0.14, 0.50, 0.88), uDayFactor);
    vec3 skyHorizon = mix(uFogColor * 0.80, mix(uFogColor, vec3(0.76, 0.92, 0.99), 0.25), uDayFactor);
    vec3 skyRefl = mix(skyHorizon, skyZenith, smoothstep(0.0, 0.55, reflElev));
    waterCol = mix(waterCol, skyRefl, clamp(fresnel * 0.48, 0.0, 0.54));

    // 5. Soft Coast-Hugging Shoreline Swash Foam ONLY (ZERO cheap open-sea white-line grid!)
    float foam = 0.0;
    // Only subtle natural storm whitecaps in genuinely rough outer seas (uWaveScale > 0.85) or sea monster surge
    if (uWaveScale > 0.85 || vDisturb > 0.05) {
      float organicCrest = shoreOrganicNoise(wp * 0.22, uTime * 0.9);
      float stormFoam = smoothstep(0.78, 0.95, vCrest + (organicCrest - 0.5) * 0.16) * clamp((uWaveScale - 0.85) * 0.42, 0.0, 0.65);
      foam = max(foam, stormFoam + vDisturb * 0.22 * smoothstep(0.45, 0.88, vCrest));
    }

    // Gentle, soft shore-hugging swash ribbons where turquoise water laps golden beaches & harbor quays (0..5.4m)
    float shoreBand = maskW * (1.0 - smoothstep(0.3, 5.4, shoreDist));
    if (shoreBand > 0.001) {
      float n1 = shoreOrganicNoise(wp * 0.28, uTime * 0.55);
      float n2 = shoreOrganicNoise(wp * 0.62 + vec2(4.7, -2.3), uTime * 0.72);
      float breath = sin(uTime * 1.1 + n1 * 2.4) * 0.42;
      float contactLip = 1.0 - smoothstep(0.12, 1.45, shoreDist + (n1 - 0.5) * 0.95 - breath * 0.35);
      float swashPhaseA = shoreDist * 1.15 + uTime * 1.2 + n1 * 1.6;
      float swashPhaseB = shoreDist * 0.82 + uTime * 0.88 + 2.3 - n2 * 1.3;
      float swashA = smoothstep(0.74, 0.96, sin(swashPhaseA)) * (1.0 - smoothstep(1.2, 4.2, shoreDist));
      float swashB = smoothstep(0.78, 0.98, sin(swashPhaseB)) * (1.0 - smoothstep(1.8, 5.2, shoreDist));
      float breakup = smoothstep(0.24, 0.74, n1 * 0.58 + n2 * 0.42);
      float shoreFoam = clamp(contactLip * 0.80 + (swashA * 0.50 + swashB * 0.34) * breakup, 0.0, 0.84);
      foam = max(foam, shoreFoam * shoreBand);
    }

    // 6. Sunlit Golden Shimmer & Dancing Diamond Glints (阳光碎金波光!)
    vec3 H = normalize(L + V);
    float ndoth = max(dot(N, H), 0.0);
    float broadSheen = pow(ndoth, 46.0) * 0.46;
    float tightGlint = pow(ndoth, 240.0) * 1.85;
    float diamondSparkle = smoothstep(0.92, 0.992, ndoth) * smoothstep(0.42, 0.88, micro.z) * 1.95 * (0.25 + 0.75 * detailFade);
    vec3 glintTint = mix(vec3(0.78, 0.90, 1.0), uSunColor * vec3(1.08, 0.96, 0.74), uDayFactor);
    vec3 sunGlitter = glintTint * (broadSheen + tightGlint + diamondSparkle) * (1.0 - foam * 0.78);

    // 7. Day/Night modulation, subtle harbor glow & soft foam composite
    float nightFactor = 1.0 - uDayFactor;
    float lanternPool = 1.0 - smoothstep(18.0, 92.0, dist);
    float lightMod = mix(mix(0.42, 1.02, lanternPool), 1.04, uDayFactor);
    vec3 col = waterCol * lightMod;
    col += vec3(0.20, 0.16, 0.09) * lanternPool * nightFactor * (0.55 + vCrest * 0.45);
    col = mix(col, uFoamColor * mix(mix(0.48, 0.96, lanternPool), 0.98, uDayFactor), foam * 0.86);

    float harborLight = uHarborLight.z > 0.01
      ? 1.0 - smoothstep(10.0, uHarborLight.z, length(wp - uHarborLight.xy)) : 0.0;
    col += vec3(0.14, 0.24, 0.22) * harborLight * mix(0.85, 0.22, uDayFactor);
    col += sunGlitter * mix(0.42 + lanternPool * 0.35, 0.96, uDayFactor);

    // 8. Far-Horizon Rayleigh Atmospheric Scattering Blue Haze + Warm Sun-Side Mie Horizon Glow!
    float expFog = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    float horizonScatter = smoothstep(420.0, 2950.0, vFogDepth) * 0.88;
    float fogFactor = clamp(max(expFog, horizonScatter), 0.0, 1.0);
    vec3 viewRay = normalize(vWorldPos - cameraPosition);
    float sunAz = pow(max(dot(normalize(vec2(viewRay.x, viewRay.z) + vec2(1e-4)), normalize(vec2(L.x, L.z) + vec2(1e-4))), 0.0), 4.0);
    vec3 horizonHaze = mix(uFogColor, vec3(0.68, 0.89, 0.99), 0.28 * uDayFactor);
    horizonHaze += uSunColor * vec3(1.0, 0.82, 0.56) * sunAz * 0.16 * uDayFactor;
    col = mix(col, horizonHaze, fogFactor);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class WaterSurface {
  constructor(scene, quality = "high") {
    this.scene = scene;
    this.quality = quality;
    this.time = 0;
    this.waveScale = 0.2;
    this.shorelineTexture = null;
    this.shorelineRect = new THREE.Vector4(0, -54, 440, 0);
    this.params = {
      color: 0x24bdd1,
      deepColor: 0x0b639c,
      foamColor: 0xf4ffff,
      distortion: 1.4,
      foamScale: 1.0,
      timeScale: 0.95,
    };
    this.group = new THREE.Group();
    scene.add(this.group);
    this.material = null;
    this.paletteTargets = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
    this.paletteTimeLeft = 0;
    this.build();
  }

  build() {
    while (this.group.children.length) {
      const ch = this.group.children[0];
      this.group.remove(ch);
      ch.geometry?.dispose();
    }
    this.material?.dispose();

    const material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      // VISUAL_P3-1: double-sided so divers see the wavy surface dome + Snell's window from below
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: this.time },
        uWaveScale: { value: this.waveScale },
        uShallowColor: { value: new THREE.Color(this.params.color) },
        uDeepColor: { value: new THREE.Color(this.params.deepColor) },
        uFoamColor: { value: new THREE.Color(this.params.foamColor) },
        uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.2).normalize() },
        uSunColor: { value: new THREE.Color(0xfff5dc) },
        uFogColor: { value: new THREE.Color(0x9be2ea) },
        uFogDensity: { value: 0.0012 },
        uDayFactor: { value: 1.0 },
        uHarborLight: { value: new THREE.Vector3() },
        uFoamScale: { value: 1.0 },
        uVesselPos: { value: new THREE.Vector2(0, 0) },
        uMonsterDisturb: { value: [new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0)] },
        uMonsterMeta: { value: [new THREE.Vector4(1, 0, 0, 0), new THREE.Vector4(1, 0, 0, 0), new THREE.Vector4(1, 0, 0, 0)] },
        uMonsterCount: { value: 0 },
        uShorelineMask: { value: this.shorelineTexture || getFallbackShorelineTexture() },
        uShorelineRect: { value: this.shorelineRect ? this.shorelineRect.clone() : new THREE.Vector4(0, -54, 440, 0) },
      },
    });
    this.material = material;

    // RISK-008 fix (PERFECT_03): Exact zero-overlap inner plane + square-hole outer ocean skirt.
    // Inner plane spans [-150, 150] x [-150, 150]; outer skirt consists of 4 non-overlapping bands
    // stitched directly along |x| = 150 and |z| = 150 out to 3400m -> zero Z-fighting, boundless horizon!
    const segs = this.quality === "high" ? 84 : 60;
    const innerHalf = 150;
    const outerExtent = 3400;
    const innerGeo = new THREE.PlaneGeometry(innerHalf * 2, innerHalf * 2, segs, segs);
    const innerMesh = new THREE.Mesh(innerGeo, material);
    innerMesh.rotation.x = -Math.PI / 2;
    innerMesh.name = "ocean_inner_grid";
    this.group.add(innerMesh);

    const outerGroup = new THREE.Group();
    outerGroup.name = "ocean_outer_skirt";
    const bandDepth = outerExtent - innerHalf;
    const totalSpan = outerExtent * 2;
    const bandSegs = 24;

    // North & South full-width outer bands: |z| in [150, 2400], x in [-2400, 2400]
    const nsGeo = new THREE.PlaneGeometry(totalSpan, bandDepth, bandSegs, 4);
    for (const sign of [-1, 1]) {
      const m = new THREE.Mesh(nsGeo, material);
      m.rotation.x = -Math.PI / 2;
      m.position.z = sign * (innerHalf + bandDepth * 0.5);
      outerGroup.add(m);
    }

    // West & East inner-span outer bands: |x| in [150, 2400], z in [-150, 150] (strictly disjoint from N/S & inner!)
    const ewGeo = new THREE.PlaneGeometry(bandDepth, innerHalf * 2, 4, bandSegs);
    for (const sign of [-1, 1]) {
      const m = new THREE.Mesh(ewGeo, material);
      m.rotation.x = -Math.PI / 2;
      m.position.x = sign * (innerHalf + bandDepth * 0.5);
      outerGroup.add(m);
    }
    this.innerHalfSize = innerHalf;
    this.outerExtent = outerExtent;
    this.group.add(outerGroup);
  }

  setParams(p, blendPalette = false) {
    this.params = { ...this.params, ...p };
    const [shallow, deep, foam] = this.paletteTargets;
    shallow.setHex(this.params.color);
    if (this.params.deepColor == null) {
      deep.copy(shallow).multiplyScalar(0.45);
    } else {
      deep.setHex(this.params.deepColor);
    }
    foam.setHex(this.params.foamColor ?? 0xf4ffff);

    this.paletteTimeLeft = blendPalette ? 1.8 : 0;
    if (!blendPalette) this.blendPalette(1);
    this.material.uniforms.uFoamScale.value = this.params.foamScale ?? 1.0;
  }

  blendPalette(alpha) {
    const u = this.material.uniforms;
    u.uShallowColor.value.lerp(this.paletteTargets[0], alpha);
    u.uDeepColor.value.lerp(this.paletteTargets[1], alpha);
    u.uFoamColor.value.lerp(this.paletteTargets[2], alpha);
  }

  setSun(direction, color) {
    const u = this.material.uniforms;
    u.uSunDir.value.copy(direction).normalize();
    u.uSunColor.value.copy(color);
    if (this.scene.fog) {
      u.uFogColor.value.copy(this.scene.fog.color);
      u.uFogDensity.value = this.scene.fog.density;
    }
  }

  setDayFactor(f) {
    if (this.material) this.material.uniforms.uDayFactor.value = f;
  }

  setWaveHeight(scale) {
    this.waveScale = scale;
    if (this.material) this.material.uniforms.uWaveScale.value = scale;
  }

  setHarborLight(light) {
    this.material.uniforms.uHarborLight.value.set(light?.x ?? 0, light?.z ?? 0, light?.radius ?? 0);
  }

  setWaveDisturbances(list) {
    setGlobalWaveDisturbances(list);
    if (!this.material?.uniforms?.uMonsterDisturb) return;
    const arr = getGlobalWaveDisturbances();
    const uDist = this.material.uniforms.uMonsterDisturb.value;
    const uMeta = this.material.uniforms.uMonsterMeta.value;
    this.material.uniforms.uMonsterCount.value = arr.length;
    for (let i = 0; i < MAX_MONSTER_DISTURBANCES; i++) {
      const m = arr[i];
      if (m) {
        uDist[i].set(m.x, m.z, m.radius, m.intensity);
        uMeta[i].set(m.swirlDir, m.phaseSeed, 0, 0);
      } else {
        uDist[i].set(0, 0, 1, 0);
        uMeta[i].set(1, 0, 0, 0);
      }
    }
  }

  setVesselCenter(x, z) {
    this.group.position.x = x;
    this.group.position.z = z;
    if (this.material) this.material.uniforms.uVesselPos.value.set(x, z);
  }

  update(dt, paletteDt = dt) {
    this.time += dt * (this.params.timeScale ?? 0.95);
    this.material.uniforms.uTime.value = this.time;
    if (this.paletteTimeLeft > 0) {
      this.paletteTimeLeft = Math.max(0, this.paletteTimeLeft - paletteDt);
      this.blendPalette(this.paletteTimeLeft > 0 ? 1 - Math.exp(-3.7 * paletteDt) : 1);
    }
  }

  // Compatibility shims for callers introduced after SURF_GAMEPLAY_V3 (no-op on original ocean shader)
  setDebugMode() {}
  setRegionPalette() {}
  setSkyColors() {}

  /**
   * VISUAL_P0-2: Binds the world-space ShorelineMaskManager texture so shallows, swash foam and
   * caustics stay attached to real coastlines. Pass a null texture to fall back to open-sea shading.
   */
  setShorelineMask(texture, originX = 0, originZ = -54, size = 440) {
    const hasMask = Boolean(texture) && Number(size) > 0;
    this.shorelineTexture = hasMask ? texture : null;
    if (!this.shorelineRect) this.shorelineRect = new THREE.Vector4();
    this.shorelineRect.set(Number(originX) || 0, Number(originZ) || 0, hasMask ? Number(size) : 440, hasMask ? 1 : 0);
    const u = this.material?.uniforms;
    if (!u?.uShorelineMask) return;
    u.uShorelineMask.value = this.shorelineTexture || getFallbackShorelineTexture();
    u.uShorelineRect.value.copy(this.shorelineRect);
  }

  setQuality(quality) {
    if (quality === this.quality) return;
    this.quality = quality;
    this.build();
    this.setParams(this.params);
    this.setWaveHeight(this.waveScale);
  }
}
