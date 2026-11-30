// OCEAN_RENDERER_V4 — Unified CPU/GPU Shared Wave Field, World-Space Bathymetry,
// Multi-Scale Normal Maps, Fresnel Reflection, Continuous GGX Specular,
// Animated Shoreline & Crest Foam, Shallow Caustics & 4 Regional Ocean Palettes.

import * as THREE from "three";

export const WAVE_ORIGIN = Object.freeze({ x: 0, z: -54 });

export const OCEAN_PALETTES = Object.freeze([
  {
    id: "emerald_shallows",
    name: "Emerald Shallows",
    shallowColor: 0x9ce2cc,
    middleColor: 0x3ebbc2,
    deepColor: 0x1d8aa6,
    foamColor: 0xf3fff9,
    sandColor: 0xeed49c,
    horizonColor: 0xcce8e8,
    zenithColor: 0x79b9e3,
    roughness: 0.19,
    absorption: [0.18, 0.075, 0.035],
    causticsIntensity: 0.24,
    crestFoamIntensity: 0.30,
  },
  {
    id: "azure_ocean",
    name: "Azure Ocean",
    shallowColor: 0x82cbd7,
    middleColor: 0x358eae,
    deepColor: 0x236c9a,
    foamColor: 0xdcecf0,
    sandColor: 0xdec89a,
    horizonColor: 0xc0dce8,
    zenithColor: 0x6199cf,
    roughness: 0.23,
    absorption: [0.22, 0.095, 0.045],
    causticsIntensity: 0.14,
    crestFoamIntensity: 0.48,
  },
  {
    id: "far_ocean",
    name: "Far Ocean",
    shallowColor: 0x4a94ab,
    middleColor: 0x285d80,
    deepColor: 0x153d60,
    foamColor: 0xcbdde5,
    sandColor: 0x9aa4a0,
    horizonColor: 0xa1bdc9,
    zenithColor: 0x527a9f,
    roughness: 0.28,
    absorption: [0.27, 0.12, 0.06],
    causticsIntensity: 0.06,
    crestFoamIntensity: 0.68,
  },
  {
    id: "abyss",
    name: "Abyss",
    shallowColor: 0x536c7f,
    middleColor: 0x294758,
    deepColor: 0x152936,
    foamColor: 0xb6ccd3,
    sandColor: 0x5a6870,
    horizonColor: 0x768a9a,
    zenithColor: 0x344b65,
    roughness: 0.32,
    absorption: [0.34, 0.18, 0.11],
    causticsIntensity: 0.02,
    crestFoamIntensity: 0.85,
  },
]);

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Shared CPU/GPU Ocean Wave Field Sampler (SURF_GAMEPLAY_V3 + OCEAN_RENDERER_V4).
 * Exact same mathematical surface is evaluated in both CPU and GPU vertex shader
 * with ZERO GPU-only horizontal displacement (FIX_002) -> <0.01m contact parity!
 */
export function sampleWaveField(wx, wz, t, waveScale) {
  const scale = Math.max(0, Number(waveScale) || 0);
  const rx = wx - WAVE_ORIGIN.x;
  const rz = wz - WAVE_ORIGIN.z;
  const r = Math.hypot(rx, rz);
  const radBlend = smoothstep(70, 180, r);
  const invR = r > 0.001 ? 1 / r : 0;
  const rdx = r > 0.001 ? rx * invR : 0.02;
  const rdz = r > 0.001 ? rz * invR : 1.0;

  const k1 = 0.066;
  const omega1 = 0.62;
  const linProj1 = wz * 1.0 + wx * 0.02;
  const proj1 = linProj1 * (1 - radBlend) + r * radBlend;
  const p1 = proj1 * k1 - t * omega1;
  const s1 = Math.sin(p1) * 0.5 + 0.5;
  const c1 = Math.cos(p1);
  const wall1 = Math.pow(s1, 2.35) * 2.2 - 0.72;
  const dWall1dP = 2.35 * Math.pow(Math.max(s1, 0.0001), 1.35) * (0.5 * c1) * 2.2;

  const dir1RawX = 0.02 * (1 - radBlend) + rdx * radBlend;
  const dir1RawZ = 1.0 * (1 - radBlend) + rdz * radBlend;
  const dir1Len = Math.hypot(dir1RawX, dir1RawZ) || 1;
  const dir1X = dir1RawX / dir1Len;
  const dir1Z = dir1RawZ / dir1Len;

  const k2 = 0.115;
  const omega2 = 0.82;
  const p2 = (wz * 0.996 - wx * 0.045) * k2 - t * omega2;
  const s2 = Math.sin(p2) * 0.5 + 0.5;
  const c2 = Math.cos(p2);
  const wall2 = Math.pow(s2, 2.0) * 0.85 - 0.3;
  const dWall2dP = 2.0 * s2 * (0.5 * c2) * 0.85;

  const p3 = wz * 0.28 + wx * 0.1 - t * 1.35;
  const chop = Math.sin(p3) * 0.09;
  const dChopdP = Math.cos(p3) * 0.09;

  const height = (wall1 * 1.18 + wall2 * 0.5 + chop) * scale;

  const g1 = dWall1dP * k1 * 1.18 * scale;
  const g2 = dWall2dP * k2 * 0.5 * scale;
  const g3 = dChopdP * scale;

  const gradientX = g1 * dir1X + g2 * (-0.045) + g3 * 0.1;
  const gradientZ = g1 * dir1Z + g2 * 0.996 + g3 * 0.28;

  const verticalVelocity = (
    -dWall1dP * omega1 * 1.18
    - dWall2dP * omega2 * 0.5
    - dChopdP * 1.35
  ) * scale;

  const amplitude = scale * 1.65;
  const phaseSpeed = omega1 / k1;
  const slopeAlongDir = gradientX * dir1X + gradientZ * dir1Z;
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
    directionX: dir1X,
    directionZ: dir1Z,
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

function makeFallbackTexture(r, g, b, a = 255) {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function configureOceanTexture(tex) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if ("colorSpace" in tex && THREE.NoColorSpace !== undefined) {
    tex.colorSpace = THREE.NoColorSpace;
  }
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

function buildVertexShader() {
  return /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  uniform vec2 uVesselPos;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vFogDepth;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float t = uTime;

    // Preserve exact physical wave height in interactive range (no vessel-distance distortion inside 280m!)
    float d = length(wp.xz - uVesselPos);
    float farFade = 1.0 - smoothstep(280.0, 520.0, d);

    vec2 waveRel = wp.xz - vec2(0.0, -54.0);
    float waveR = length(waveRel);
    float radBlend = smoothstep(70.0, 180.0, waveR);
    vec2 radDir = waveR > 0.001 ? waveRel / waveR : vec2(0.02, 1.0);
    vec2 domDir = normalize(mix(vec2(0.02, 1.0), radDir, radBlend));

    float k1 = 0.066;
    float linProj1 = wp.z + wp.x * 0.02;
    float p1 = mix(linProj1, waveR, radBlend) * k1 - t * 0.62;
    float s1 = sin(p1) * 0.5 + 0.5;
    float c1 = cos(p1);
    float wall1 = pow(s1, 2.35) * 2.2 - 0.72;
    float dWall1dP = 2.35 * pow(max(s1, 0.0001), 1.35) * (0.5 * c1) * 2.2 * k1;

    float k2 = 0.115;
    float p2 = (wp.z * 0.996 - wp.x * 0.045) * k2 - t * 0.82;
    float s2 = sin(p2) * 0.5 + 0.5;
    float c2 = cos(p2);
    float wall2 = pow(s2, 2.0) * 0.85 - 0.3;
    float dWall2dP = 2.0 * s2 * (0.5 * c2) * 0.85 * k2;

    float p3 = wp.z * 0.28 + wp.x * 0.1 - t * 1.35;
    float chop = sin(p3) * 0.09;
    float dChop = cos(p3) * 0.09;

    // FIX_002: Pure vertical displacement matching CPU sampleWaveField identically (zero horizontal curlZ mismatch!)
    float rawY = (wall1 * 1.18 + wall2 * 0.5 + chop) * uWaveScale;
    wp.y += rawY * farFade;

    float slopeX = (dWall1dP * domDir.x * 1.18 + dWall2dP * (-0.045) * 0.5 + dChop * 0.1) * uWaveScale * farFade;
    float slopeZ = (dWall1dP * domDir.y * 1.18 + dWall2dP * 0.996 * 0.5 + dChop * 0.28) * uWaveScale * farFade;
    vNormal = normalize(vec3(-slopeX, 1.0, -slopeZ));

    vCrest = clamp((rawY / max(0.35, uWaveScale * 1.65)) * 0.5 + 0.45, 0.0, 1.0);
    vWorldPos = wp.xyz;

    vec4 mvPos = viewMatrix * wp;
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;
}

function buildFragmentShader(profile = "standard") {
  const normalLayers = profile === "ultra" ? 3 : profile === "low" ? 1 : 2;
  const useGGX = profile !== "low";
  const useCaustics = profile !== "low";

  return /* glsl */ `
  #define OCEAN_NORMAL_LAYERS ${normalLayers}
  #define OCEAN_USE_GGX ${useGGX ? 1 : 0}
  #define OCEAN_USE_CAUSTICS ${useCaustics ? 1 : 0}

  const float OCEAN_PI = 3.14159265359;

  uniform float uTime;
  uniform float uWaveScale;
  uniform vec3 uShallowColor;
  uniform vec3 uMiddleColor;
  uniform vec3 uDeepColor;
  uniform vec3 uSandColor;
  uniform vec3 uFoamColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uZenithColor;
  uniform vec3 uAbsorption;
  uniform float uRoughness;
  uniform float uCausticsIntensity;
  uniform float uCrestFoamIntensity;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uDayFactor;
  uniform vec3 uHarborLight;
  uniform vec2 uVesselPos;

  uniform sampler2D uOceanNormal;
  uniform sampler2D uOceanFoam;
  uniform sampler2D uOceanCaustics;
  uniform sampler2D uShoreMask;
  uniform vec2 uShoreOrigin;
  uniform float uShoreSize;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vFogDepth;

  vec3 decodeOceanNormal(vec2 uv) {
    return normalize(texture2D(uOceanNormal, uv).xyz * 2.0 - 1.0);
  }

  vec3 oceanDetailNormal(vec2 worldXZ, float time, vec3 geometricNormal, float distFade) {
    vec2 uv1 = worldXZ * 0.08 + vec2(0.018, -0.011) * time;
    vec3 n1 = decodeOceanNormal(uv1);
    vec2 perturb = n1.xy * 0.30;

    #if OCEAN_NORMAL_LAYERS >= 2
      vec2 uv2 = worldXZ * 0.24 + vec2(-0.021, 0.016) * time;
      vec3 n2 = decodeOceanNormal(uv2);
      perturb += n2.xy * 0.22;
    #endif

    #if OCEAN_NORMAL_LAYERS >= 3
      vec2 uv3 = worldXZ * 0.72 + vec2(0.037, 0.029) * time;
      vec3 n3 = decodeOceanNormal(uv3);
      perturb += n3.xy * 0.12;
    #endif

    perturb *= distFade;

    vec3 N = normalize(geometricNormal);
    vec3 T = normalize(vec3(1.0, 0.0, 0.0) - N * N.x);
    vec3 B = normalize(cross(N, T));
    return normalize(N + T * perturb.x + B * perturb.y);
  }

  vec3 fresnelSchlickOcean(float cosTheta, vec3 F0) {
    float f = pow(1.0 - clamp(cosTheta, 0.0, 1.0), 5.0);
    return F0 + (1.0 - F0) * f;
  }

  float distributionGGXOcean(float NdotH, float roughness) {
    float a = roughness * roughness;
    float a2 = a * a;
    float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
    return a2 / max(OCEAN_PI * d * d, 0.00001);
  }

  float geometrySchlickOcean(float NdotV, float roughness) {
    float r = roughness + 1.0;
    float k = (r * r) / 8.0;
    return NdotV / max(NdotV * (1.0 - k) + k, 0.00001);
  }

  vec3 oceanSunSpecular(vec3 N, vec3 V, vec3 L, vec3 sunColor, float roughness) {
    vec3 H = normalize(V + L);
    float NV = max(dot(N, V), 0.001);
    float NL = max(dot(N, L), 0.0);
    float NH = max(dot(N, H), 0.0);
    float VH = max(dot(V, H), 0.0);
    #if OCEAN_USE_GGX
      vec3 F = fresnelSchlickOcean(VH, vec3(0.02));
      float D = distributionGGXOcean(NH, roughness);
      float G = geometrySchlickOcean(NV, roughness) * geometrySchlickOcean(NL, roughness);
      vec3 spec = (D * G * F) / max(4.0 * NV * NL, 0.001);
      return spec * sunColor * NL;
    #else
      float s = pow(NH, 42.0) * 0.55;
      return sunColor * s * NL;
    #endif
  }

  vec3 sampleOceanSky(vec3 reflDir) {
    float up = clamp(reflDir.y, 0.0, 1.0);
    vec3 daySky = mix(uHorizonColor, uZenithColor, pow(up, 0.65));
    vec3 nightSky = mix(vec3(0.06, 0.11, 0.19), vec3(0.02, 0.04, 0.09), pow(up, 0.7));
    return mix(nightSky, daySky, uDayFactor);
  }

  void main() {
    vec2 wp = vWorldPos.xz;
    float camDist = length(cameraPosition - vWorldPos);
    float vesselDist = length(wp - uVesselPos);

    // 1. World-space coastline & seabed depth lookup (FIX_001: never follows vessel!)
    vec2 maskUV = (wp - (uShoreOrigin - vec2(uShoreSize * 0.5))) / max(uShoreSize, 1.0);
    float inMask = step(0.01, maskUV.x) * step(maskUV.x, 0.99) * step(0.01, maskUV.y) * step(maskUV.y, 0.99);
    vec4 shoreData = texture2D(uShoreMask, clamp(maskUV, 0.0, 1.0));
    float shoreDist = mix(28.0, shoreData.r * 28.0, inMask * shoreData.a);
    float depthM = mix(24.0, shoreData.g * 24.0, inMask * shoreData.a);

    // 2. Layered micro-normal with distance fade to prevent horizon shimmer
    float normalFade = 1.0 - smoothstep(60.0, 320.0, camDist);
    vec3 N = oceanDetailNormal(wp, uTime, vNormal, normalFade);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // 3. Depth-based water absorption (Beer-Lambert) + turquoise shallow shelf
    float shallowFactor = 1.0 - smoothstep(0.4, 12.0, depthM);
    vec3 bodyCol = mix(uDeepColor, uMiddleColor, smoothstep(0.0, 1.0, 1.0 - smoothstep(5.0, 22.0, depthM)));
    bodyCol = mix(bodyCol, uShallowColor, shallowFactor * 0.78);
    vec3 transmittance = exp(-uAbsorption * max(depthM, 0.0));
    vec3 seabedCol = uSandColor;

    // 4. Shallow underwater caustics (A003: shallow seabed ONLY, faded at night)
    #if OCEAN_USE_CAUSTICS
      float caustDepthMask = smoothstep(0.15, 0.9, depthM) * (1.0 - smoothstep(3.5, 11.0, depthM));
      float cA = texture2D(uOceanCaustics, wp * 0.22 + vec2(0.026, 0.017) * uTime).r;
      float cB = texture2D(uOceanCaustics, wp * 0.31 + vec2(-0.018, 0.022) * uTime).r;
      float caust = min(cA, cB) * caustDepthMask * uDayFactor * uCausticsIntensity * 2.2;
      seabedCol += uSunColor * caust;
    #endif

    vec3 waterCol = seabedCol * transmittance + bodyCol * (1.0 - transmittance);

    // 5. Crest subsurface translucency
    float sss = smoothstep(0.54, 0.94, vCrest) * clamp(uWaveScale * 0.38, 0.0, 0.85) * uDayFactor;
    waterCol += vec3(0.06, 0.42, 0.48) * sss;

    float ndotl = clamp(dot(N, L) * 0.55 + 0.52, 0.34, 1.15);
    waterCol *= ndotl;

    // 6. Fresnel procedural sky reflection + continuous GGX sun highlight (FIX_004)
    vec3 R = reflect(-V, N);
    vec3 skyRefl = sampleOceanSky(R);
    vec3 F = fresnelSchlickOcean(max(dot(N, V), 0.0), vec3(0.02));
    vec3 col = mix(waterCol, skyRefl, clamp(F.r * 0.92, 0.04, 0.88));

    float nightFactor = 1.0 - uDayFactor;
    float lanternPool = 1.0 - smoothstep(18.0, 82.0, vesselDist);
    float nightVis = mix(0.36, 1.0, lanternPool);
    col *= mix(nightVis, 1.05, uDayFactor);
    col += vec3(0.20, 0.16, 0.08) * lanternPool * nightFactor * (0.55 + vCrest * 0.55);

    vec3 spec = oceanSunSpecular(N, V, L, uSunColor, uRoughness);
    col += spec * mix(0.45 + lanternPool * 0.35, 1.15, uDayFactor);

    // 7. Separate Shoreline Foam & High-Wave Crest Foam (FIX_005: zero global foam grid!)
    float foamA = texture2D(uOceanFoam, wp * 0.24 + vec2(0.024, -0.018) * uTime).r;
    float foamB = texture2D(uOceanFoam, wp * 0.52 - vec2(0.015, 0.021) * uTime).r;
    float foamTex = smoothstep(0.18, 0.82, foamA * 0.72 + foamB * 0.28);

    float animWidth = 1.15 + 0.35 * sin(uTime * 1.35 + wp.x * 0.08);
    float shoreBand = (1.0 - smoothstep(0.1, animWidth + 1.8, shoreDist)) * inMask * shoreData.a;
    float shoreFoam = shoreBand * (0.38 + 0.62 * foamTex);

    float crestMask = smoothstep(0.66, 0.90, vCrest) * clamp((uWaveScale - 0.32) * 0.72, 0.0, 1.0);
    float crestFoam = crestMask * foamTex * uCrestFoamIntensity * (1.0 - smoothstep(120.0, 360.0, camDist));

    float totalFoam = clamp(shoreFoam + crestFoam, 0.0, 0.94);
    vec3 litFoam = uFoamColor * mix(mix(0.42, 0.92, lanternPool), 1.0, uDayFactor);
    col = mix(col, litFoam, totalFoam);

    // Preserve harbor lantern glow
    float harborLight = uHarborLight.z > 0.01
      ? 1.0 - smoothstep(8.0, uHarborLight.z, length(wp - uHarborLight.xy)) : 0.0;
    col += vec3(0.16, 0.26, 0.23) * harborLight * mix(1.0, 0.28, uDayFactor);

    // 8. Atmospheric fog & horizon blend
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;
}

export class WaterSurface {
  constructor(scene, quality = "standard") {
    this.scene = scene;
    this.quality = quality === "high" ? "standard" : quality;
    this.time = 0;
    this.waveScale = 0.25;
    this.regionIndex = 0;
    this.params = {
      color: OCEAN_PALETTES[0].shallowColor,
      deepColor: OCEAN_PALETTES[0].deepColor,
      foamColor: OCEAN_PALETTES[0].foamColor,
      foamScale: 1.0,
      timeScale: 0.95,
    };

    this.group = new THREE.Group();
    scene.add(this.group);
    this.material = null;
    this.paletteTimeLeft = 0;
    this.targetPalette = { ...OCEAN_PALETTES[0] };
    this.currentPalette = {
      shallow: new THREE.Color(OCEAN_PALETTES[0].shallowColor),
      middle: new THREE.Color(OCEAN_PALETTES[0].middleColor),
      deep: new THREE.Color(OCEAN_PALETTES[0].deepColor),
      sand: new THREE.Color(OCEAN_PALETTES[0].sandColor),
      foam: new THREE.Color(OCEAN_PALETTES[0].foamColor),
      horizon: new THREE.Color(OCEAN_PALETTES[0].horizonColor),
      zenith: new THREE.Color(OCEAN_PALETTES[0].zenithColor),
      absorption: new THREE.Vector3(...OCEAN_PALETTES[0].absorption),
      roughness: OCEAN_PALETTES[0].roughness,
      causticsIntensity: OCEAN_PALETTES[0].causticsIntensity,
      crestFoamIntensity: OCEAN_PALETTES[0].crestFoamIntensity,
    };

    // Shared ocean textures (instant 1x1 linear fallback until PNGs load)
    this.normalTex = makeFallbackTexture(128, 128, 255, 255);
    this.foamTex = makeFallbackTexture(0, 0, 0, 255);
    this.causticsTex = makeFallbackTexture(0, 0, 0, 255);
    this.shoreMaskTex = makeFallbackTexture(255, 255, 255, 0);
    this.shoreOrigin = new THREE.Vector2(0, -54);
    this.shoreSize = 440;

    this._loadOceanTextures();
    this.build();
  }

  _loadOceanTextures() {
    if (typeof THREE.TextureLoader !== "function") return;
    const loader = new THREE.TextureLoader();
    const bind = (url, prop, uniformName) => {
      try {
        loader.load(url, (tex) => {
          configureOceanTexture(tex);
          this[prop] = tex;
          if (this.material?.uniforms?.[uniformName]) {
            this.material.uniforms[uniformName].value = tex;
          }
        });
      } catch {}
    };
    bind("assets/ocean/ocean_normal.png", "normalTex", "uOceanNormal");
    bind("assets/ocean/ocean_foam.png", "foamTex", "uOceanFoam");
    bind("assets/ocean/ocean_caustics.png", "causticsTex", "uOceanCaustics");
  }

  build() {
    while (this.group.children.length) {
      const ch = this.group.children[0];
      this.group.remove(ch);
      ch.geometry?.dispose();
    }
    this.material?.dispose();

    const cp = this.currentPalette;
    const material = new THREE.ShaderMaterial({
      vertexShader: buildVertexShader(),
      fragmentShader: buildFragmentShader(this.quality),
      uniforms: {
        uTime: { value: this.time },
        uWaveScale: { value: this.waveScale },
        uShallowColor: { value: cp.shallow.clone() },
        uMiddleColor: { value: cp.middle.clone() },
        uDeepColor: { value: cp.deep.clone() },
        uSandColor: { value: cp.sand.clone() },
        uFoamColor: { value: cp.foam.clone() },
        uHorizonColor: { value: cp.horizon.clone() },
        uZenithColor: { value: cp.zenith.clone() },
        uAbsorption: { value: cp.absorption.clone() },
        uRoughness: { value: cp.roughness },
        uCausticsIntensity: { value: cp.causticsIntensity },
        uCrestFoamIntensity: { value: cp.crestFoamIntensity },
        uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.2).normalize() },
        uSunColor: { value: new THREE.Color(0xfff5dc) },
        uFogColor: { value: new THREE.Color(0x9be2ea) },
        uFogDensity: { value: 0.0012 },
        uDayFactor: { value: 1.0 },
        uHarborLight: { value: new THREE.Vector3() },
        uVesselPos: { value: new THREE.Vector2(0, 0) },
        uOceanNormal: { value: this.normalTex },
        uOceanFoam: { value: this.foamTex },
        uOceanCaustics: { value: this.causticsTex },
        uShoreMask: { value: this.shoreMaskTex },
        uShoreOrigin: { value: this.shoreOrigin.clone() },
        uShoreSize: { value: this.shoreSize },
      },
    });
    this.material = material;

    // Nested LOD water meshes (NEAR 160m high-density + MIDDLE 540m ring + FAR 2400m atmospheric skirt)
    const nearSegs = this.quality === "ultra" ? 96 : this.quality === "low" ? 56 : 80;
    const nearGeo = new THREE.PlaneGeometry(180, 180, nearSegs, nearSegs);
    const nearMesh = new THREE.Mesh(nearGeo, material);
    nearMesh.rotation.x = -Math.PI / 2;
    this.group.add(nearMesh);

    const midGeo = new THREE.RingGeometry(88, 520, 64, 16);
    const midMesh = new THREE.Mesh(midGeo, material);
    midMesh.rotation.x = -Math.PI / 2;
    midMesh.position.y = -0.01;
    this.group.add(midMesh);

    const farGeo = new THREE.RingGeometry(515, 2400, 48, 4);
    const farMesh = new THREE.Mesh(farGeo, material);
    farMesh.rotation.x = -Math.PI / 2;
    farMesh.position.y = -0.02;
    this.group.add(farMesh);
  }

  setShorelineMask(texture, originX, originZ, size) {
    this.shoreMaskTex = texture;
    this.shoreOrigin.set(originX, originZ);
    this.shoreSize = size;
    if (this.material) {
      this.material.uniforms.uShoreMask.value = texture;
      this.material.uniforms.uShoreOrigin.value.set(originX, originZ);
      this.material.uniforms.uShoreSize.value = size;
    }
  }

  setRegionPalette(index, blend = true) {
    const idx = Math.max(0, Math.min(OCEAN_PALETTES.length - 1, index | 0));
    this.regionIndex = idx;
    this.targetPalette = OCEAN_PALETTES[idx];
    this.paletteTimeLeft = blend ? 2.5 : 0;
    if (!blend) this.blendPalette(1);
  }

  setParams(p, blendPalette = false) {
    this.params = { ...this.params, ...p };
    // Map legacy locId / sea color to nearest V4 regional palette while preserving custom tint
    const idx = p?.regionIndex ?? (p?.deepColor === 0x0b639c ? 0 : this.regionIndex);
    const base = OCEAN_PALETTES[idx] || OCEAN_PALETTES[0];
    this.targetPalette = {
      ...base,
      ...(p?.color ? { shallowColor: p.color } : {}),
      ...(p?.deepColor ? { deepColor: p.deepColor } : {}),
      ...(p?.foamColor ? { foamColor: p.foamColor } : {}),
    };
    this.paletteTimeLeft = blendPalette ? 2.5 : 0;
    if (!blendPalette) this.blendPalette(1);
  }

  blendPalette(alpha) {
    const u = this.material?.uniforms;
    if (!u) return;
    const t = this.targetPalette;
    const cp = this.currentPalette;
    const tmp = new THREE.Color();

    cp.shallow.lerp(tmp.setHex(t.shallowColor), alpha);
    cp.middle.lerp(tmp.setHex(t.middleColor), alpha);
    cp.deep.lerp(tmp.setHex(t.deepColor), alpha);
    cp.sand.lerp(tmp.setHex(t.sandColor), alpha);
    cp.foam.lerp(tmp.setHex(t.foamColor), alpha);
    cp.horizon.lerp(tmp.setHex(t.horizonColor), alpha);
    cp.zenith.lerp(tmp.setHex(t.zenithColor), alpha);
    cp.absorption.lerp(new THREE.Vector3(...t.absorption), alpha);
    cp.roughness += (t.roughness - cp.roughness) * alpha;
    cp.causticsIntensity += (t.causticsIntensity - cp.causticsIntensity) * alpha;
    cp.crestFoamIntensity += (t.crestFoamIntensity - cp.crestFoamIntensity) * alpha;

    u.uShallowColor.value.copy(cp.shallow);
    u.uMiddleColor.value.copy(cp.middle);
    u.uDeepColor.value.copy(cp.deep);
    u.uSandColor.value.copy(cp.sand);
    u.uFoamColor.value.copy(cp.foam);
    u.uHorizonColor.value.copy(cp.horizon);
    u.uZenithColor.value.copy(cp.zenith);
    u.uAbsorption.value.copy(cp.absorption);
    u.uRoughness.value = cp.roughness;
    u.uCausticsIntensity.value = cp.causticsIntensity;
    u.uCrestFoamIntensity.value = cp.crestFoamIntensity;
  }

  setSkyColors(horizonColor, zenithColor) {
    if (!this.material) return;
    if (horizonColor) this.material.uniforms.uHorizonColor.value.copy(horizonColor);
    if (zenithColor) this.material.uniforms.uZenithColor.value.copy(zenithColor);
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
    // Snap near grid center to cell spacing (2.25m) to prevent vertex swimming!
    const snap = 2.25;
    this.group.position.x = Math.round(x / snap) * snap;
    this.group.position.z = Math.round(z / snap) * snap;
    if (this.material) this.material.uniforms.uVesselPos.value.set(x, z);
  }

  update(dt, paletteDt = dt) {
    this.time += dt * (this.params.timeScale ?? 0.95);
    this.material.uniforms.uTime.value = this.time;
    if (this.paletteTimeLeft > 0) {
      this.paletteTimeLeft = Math.max(0, this.paletteTimeLeft - paletteDt);
      this.blendPalette(this.paletteTimeLeft > 0 ? 1 - Math.exp(-2.4 * paletteDt) : 1);
    }
  }

  setQuality(quality) {
    const mapped = quality === "high" ? "standard" : quality === "low" || quality === "ultra" ? quality : "standard";
    if (mapped === this.quality) return;
    this.quality = mapped;
    this.build();
    this.blendPalette(1);
    this.setWaveHeight(this.waveScale);
  }
}
