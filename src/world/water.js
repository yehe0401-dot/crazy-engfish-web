// Towering Coastline-Wide Linear Wave Walls (Interstellar / Wind Waker Storm feel!)
// Optimized zero-loop stylized fragment foam shader for silky-smooth WebGL FPS.

import * as THREE from "three";

import { WORLD_SIZE } from "./worldTopology.js";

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
export function sampleWaveField(wx, wz, t, waveScale) {
  const scale = Math.max(0, Number(waveScale) || 0);
  const ux = fract(wx / WORLD_SIZE);
  const uz = fract(wz / WORLD_SIZE);

  // Component 1 (dominant toroidal trade-wind swell)
  const p1 = TWO_PI * fract(WAVE1_NX * ux + WAVE1_NZ * uz) - t * WAVE1_OMEGA;
  const s1 = Math.sin(p1) * 0.5 + 0.5;
  const c1 = Math.cos(p1);
  const wall1 = Math.pow(s1, 2.35) * 2.2 - 0.72;
  const dWall1dP = 2.35 * Math.pow(Math.max(s1, 0.0001), 1.35) * (0.5 * c1) * 2.2;

  // Component 2 (secondary diagonal cross-swell for carving & return routes)
  const p2 = TWO_PI * fract(WAVE2_NX * ux + WAVE2_NZ * uz) - t * WAVE2_OMEGA;
  const s2 = Math.sin(p2) * 0.5 + 0.5;
  const c2 = Math.cos(p2);
  const wall2 = Math.pow(s2, 2.0) * 0.85 - 0.3;
  const dWall2dP = 2.0 * s2 * (0.5 * c2) * 0.85;

  // Component 3 (surface chop)
  const p3 = TWO_PI * fract(WAVE3_NX * ux + WAVE3_NZ * uz) - t * WAVE3_OMEGA;
  const chop = Math.sin(p3) * 0.09;
  const dChopdP = Math.cos(p3) * 0.09;

  const height = (wall1 * 1.18 + wall2 * 0.5 + chop) * scale;

  const g1 = dWall1dP * 1.18 * scale;
  const g2 = dWall2dP * 0.5 * scale;
  const g3 = dChopdP * scale;

  const gradientX = g1 * WAVE1_KX + g2 * WAVE2_KX + g3 * WAVE3_KX;
  const gradientZ = g1 * WAVE1_KZ + g2 * WAVE2_KZ + g3 * WAVE3_KZ;

  const verticalVelocity = (
    -dWall1dP * WAVE1_OMEGA * 1.18
    - dWall2dP * WAVE2_OMEGA * 0.5
    - dChopdP * WAVE3_OMEGA
  ) * scale;

  const amplitude = scale * 1.65;
  const phaseSpeed = WAVE1_OMEGA / WAVE1_K;

  // Local crest & face quality indicators
  const slopeAlongDir = gradientX * WAVE1_DIR_X + gradientZ * WAVE1_DIR_Z;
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
    directionX: WAVE1_DIR_X,
    directionZ: WAVE1_DIR_Z,
    secondaryDirectionX: WAVE2_DIR_X,
    secondaryDirectionZ: WAVE2_DIR_Z,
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

const VERT = /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  uniform vec2 uVesselPos;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vFogDepth;

  const float TWO_PI = 6.28318530718;
  const float WORLD_SIZE = 60000.0;
  const float TORUS_K_UNIT = 6.28318530718 / 60000.0;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float t = uTime;

    float d = length(wp.xz - uVesselPos);
    float mask = 1.0 - smoothstep(105.0, 145.0, d);

    vec2 u = fract(wp.xz / WORLD_SIZE);

    // Component 1: primary toroidal trade-wind swell (nx=12, nz=630)
    float p1 = TWO_PI * fract(12.0 * u.x + 630.0 * u.y) - t * 0.62;
    float s1 = sin(p1) * 0.5 + 0.5;
    float c1 = cos(p1);
    float wall1 = pow(s1, 2.35) * 2.2 - 0.72;
    float dWall1dP = 2.35 * pow(max(s1, 0.0001), 1.35) * (0.5 * c1) * 2.2;
    float k1x = 12.0 * TORUS_K_UNIT;
    float k1z = 630.0 * TORUS_K_UNIT;

    // Component 2: secondary diagonal return cross-swell (nx=573, nz=-430)
    float p2 = TWO_PI * fract(573.0 * u.x - 430.0 * u.y) - t * 0.78;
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

    float rawY = (wall1 * 1.18 + wall2 * 0.5 + chop) * uWaveScale;
    float curlX = (c1 * 0.028 + c2 * 0.44) * uWaveScale * 0.52;
    float curlZ = (c1 * 1.45 - c2 * 0.33) * uWaveScale * 0.52;

    wp.y += rawY * mask;
    wp.x += curlX * mask;
    wp.z += curlZ * mask;

    float slopeX = (dWall1dP * k1x * 1.18 + dWall2dP * k2x * 0.5 + dChopdP * k3x) * uWaveScale * mask;
    float slopeZ = (dWall1dP * k1z * 1.18 + dWall2dP * k2z * 0.5 + dChopdP * k3z) * uWaveScale * mask;
    vNormal = normalize(vec3(-slopeX, 1.0, -slopeZ));

    vCrest = clamp((rawY / max(0.4, uWaveScale * 1.65)) * 0.5 + 0.42, 0.0, 1.0);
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

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vFogDepth;

  // Fast loop-free stylized Wind Waker foam interference pattern
  float fastFoamWeb(vec2 p, float t) {
    float a = sin(p.x * 2.1 + sin(p.y * 1.6 + t * 0.7));
    float b = sin(p.y * 2.3 - cos(p.x * 1.5 - t * 0.55));
    float c = sin((p.x + p.y) * 1.45 + t * 0.45);
    return abs(a + b * 0.75 + c * 0.45);
  }

  void main() {
    vec2 wp = vWorldPos.xz;
    vec2 rel = wp - uVesselPos;
    float dist = length(rel);
    vec3 N = normalize(vNormal);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vWorldPos);

    float depthT = clamp((dist - 8.0) / 110.0, 0.0, 1.0);
    vec3 baseCol = mix(uShallowColor, uDeepColor, smoothstep(0.0, 1.0, depthT));

    vec3 waterCol = mix(baseCol * 0.42, baseCol * 1.28, smoothstep(0.12, 0.85, vCrest));
    float sss = smoothstep(0.55, 0.92, vCrest) * clamp(uWaveScale * 0.35, 0.0, 0.85);
    waterCol += vec3(0.08, 0.48, 0.58) * sss;

    float ndotl = clamp(dot(N, L) * 0.6 + 0.48, 0.32, 1.18);
    waterCol *= ndotl;

    // Stylized Wind Waker foam webbing (zero-loop, ~10x faster than dual Voronoi)
    vec2 uv1 = wp * (0.28 * uFoamScale) + vec2(0.0, uTime * 0.32);
    float edge1 = fastFoamWeb(uv1, uTime);
    float web = (1.0 - smoothstep(0.04, 0.18, edge1)) * (1.0 - smoothstep(35.0, 165.0, dist)) * 0.34;

    vec2 uFrag = fract(wp / 60000.0);
    float foamNoise = sin(6.28318530718 * fract(4297.0 * uFrag.x) + uTime * 0.9) * cos(6.28318530718 * fract(4011.0 * uFrag.y) - uTime * 1.1) * 0.5 + 0.5;
    float ridgeFoam = smoothstep(0.64, 0.88, vCrest + (foamNoise - 0.4) * 0.14) * clamp((uWaveScale - 0.35) * 0.65, 0.0, 0.96);
    float foam = clamp(web + ridgeFoam, 0.0, 0.96);

    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 46.0);
    float sparkle = step(0.45, spec) * 0.55 + step(0.78, spec) * 0.65;

    float fresnel = pow(1.0 - max(dot(V, N), 0.0), 3.0);
    waterCol = mix(waterCol, mix(uFogColor, uShallowColor, 0.25), fresnel * 0.35);

    float nightFactor = 1.0 - uDayFactor;
    float lanternPool = 1.0 - smoothstep(18.0, 82.0, dist);
    float nightVis = mix(0.38, 1.04, lanternPool);

    float lightMod = mix(nightVis, 1.08, uDayFactor);
    vec3 col = waterCol * lightMod;
    col += vec3(0.22, 0.18, 0.09) * lanternPool * nightFactor * (0.65 + vCrest * 0.6);
    col = mix(col, uFoamColor * mix(mix(0.45, 0.98, lanternPool), 1.0, uDayFactor), foam);
    float harborLight = uHarborLight.z > 0.01
      ? 1.0 - smoothstep(8.0, uHarborLight.z, length(wp - uHarborLight.xy)) : 0.0;
    col += vec3(0.18, 0.28, 0.25) * harborLight * mix(1.0, 0.32, uDayFactor);
    col += uSunColor * sparkle * mix(0.38 + lanternPool * 0.45, 0.95, uDayFactor);

    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class WaterSurface {
  constructor(scene, quality = "high") {
    this.scene = scene;
    this.quality = quality;
    this.time = 0;
    this.waveScale = 0.2;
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
      },
    });
    this.material = material;

    // RISK-008 fix (PERFECT_03): Exact zero-overlap inner plane + square-hole outer ocean skirt.
    // Inner plane spans [-150, 150] x [-150, 150]; outer skirt consists of 4 non-overlapping bands
    // stitched directly along |x| = 150 and |z| = 150 out to 2400m -> zero Z-fighting, zero gap!
    const segs = this.quality === "high" ? 84 : 60;
    const innerHalf = 150;
    const outerExtent = 2400;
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
  setShorelineMask() {}
  setSkyColors() {}

  setQuality(quality) {
    if (quality === this.quality) return;
    this.quality = quality;
    this.build();
    this.setParams(this.params);
    this.setWaveHeight(this.waveScale);
  }
}
