// OCEAN_RENDERER_V5 — Stylized Cartoon Ocean (Wind Waker HD + Breath of the Wild)
// Preserves 100% of authoritative Surf V3 CPU/GPU shared wave equations & world-space shoreline mask.
// Replaces photorealistic GGX/dense-normal shading with clean saturated depth palettes,
// readable stylized wave bands, soft highlights, limited Fresnel, hand-painted foam & blue horizon blend.

import * as THREE from "three";

export const WAVE_ORIGIN = Object.freeze({ x: 0, z: -54 });

export const OCEAN_PALETTES = Object.freeze([
  {
    id: "emerald_shallows",
    name: "Emerald Shallows",
    shallowColor: 0x9be8d4,
    middleColor: 0x46c9c0,
    deepColor: 0x087daf,
    crestColor: 0xa7edee,
    foamColor: 0xf2fff9,
    horizonColor: 0x95cddd,
    nightTint: 0x336c99,
    causticsIntensity: 0.16,
    crestFoamIntensity: 0.42,
  },
  {
    id: "azure_ocean",
    name: "Azure Ocean",
    shallowColor: 0x67cde9,
    middleColor: 0x269fd6,
    deepColor: 0x125b9e,
    crestColor: 0x8ed8ed,
    foamColor: 0xe9faff,
    horizonColor: 0x81bdd9,
    nightTint: 0x294e88,
    causticsIntensity: 0.10,
    crestFoamIntensity: 0.50,
  },
  {
    id: "far_ocean",
    name: "Far Ocean",
    shallowColor: 0x77bfd9,
    middleColor: 0x317faf,
    deepColor: 0x173a70,
    crestColor: 0x83c7e7,
    foamColor: 0xd9f0ff,
    horizonColor: 0x6a9cba,
    nightTint: 0x213d77,
    causticsIntensity: 0.05,
    crestFoamIntensity: 0.58,
  },
  {
    id: "abyss",
    name: "Abyss",
    shallowColor: 0x83c5eb,
    middleColor: 0x4167ac,
    deepColor: 0x14234d,
    crestColor: 0x729ce5,
    foamColor: 0xd0e7ff,
    horizonColor: 0x344f82,
    nightTint: 0x182b60,
    causticsIntensity: 0.02,
    crestFoamIntensity: 0.62,
  },
]);

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Shared CPU/GPU Ocean Wave Field Sampler (SURF_GAMEPLAY_V3 — FROZEN PHYSICS).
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
  varying float vVisualCrestQuality;
  varying float vFogDepth;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float t = uTime;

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

    // Authoritative physical wave displacement (100% identical to Surf V3 CPU!)
    float rawY = (wall1 * 1.18 + wall2 * 0.5 + chop) * uWaveScale;
    wp.y += rawY * farFade;

    float slopeX = (dWall1dP * domDir.x * 1.18 + dWall2dP * (-0.045) * 0.5 + dChop * 0.1) * uWaveScale * farFade;
    float slopeZ = (dWall1dP * domDir.y * 1.18 + dWall2dP * 0.996 * 0.5 + dChop * 0.28) * uWaveScale * farFade;
    vNormal = normalize(vec3(-slopeX, 1.0, -slopeZ));

    vCrest = clamp((rawY / max(0.35, uWaveScale * 1.75)) * 0.5 + 0.44, 0.0, 1.0);
    float slopeAlongDir = abs(slopeX * domDir.x + slopeZ * domDir.y);
    float nearFlatTop = 1.0 - smoothstep(0.05, 0.26, slopeAlongDir);
    float convexPeak = smoothstep(0.68, 0.97, s1);
    vVisualCrestQuality = clamp(nearFlatTop * convexPeak, 0.0, 1.0);

    vWorldPos = wp.xyz;

    vec4 mvPos = viewMatrix * wp;
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;
}

function buildFragmentShader(profile = "standard") {
  // V5 NORMAL_DETAIL: low = 0 texture layers, standard = 1 gentle layer, ultra = 2 gentle layers
  const normalLayers = profile === "ultra" ? 2 : profile === "low" ? 0 : 1;
  const useCaustics = profile !== "low";

  return /* glsl */ `
  #define OCEAN_NORMAL_LAYERS ${normalLayers}
  #define OCEAN_USE_CAUSTICS ${useCaustics ? 1 : 0}

  uniform float uTime;
  uniform float uWaveScale;
  uniform float uDebugMode;
  uniform vec3 uShallowColor;
  uniform vec3 uMiddleColor;
  uniform vec3 uDeepColor;
  uniform vec3 uCrestColor;
  uniform vec3 uFoamColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uNightTint;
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
  varying float vVisualCrestQuality;
  varying float vFogDepth;

  mat2 oceanRot(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  vec3 stylizedWaterColor(float depthM, vec3 shallowCol, vec3 middleCol, vec3 deepCol) {
    float nearBlend = smoothstep(0.0, 6.0, depthM);
    float deepBlend = smoothstep(6.0, 22.0, depthM);
    vec3 col = mix(shallowCol, middleCol, nearBlend);
    return mix(col, deepCol, deepBlend);
  }

  vec3 stylizedWaveShade(vec3 waterColor, vec3 geometricNormal, vec3 lightDir, float crestQ, vec3 crestCol) {
    vec3 N = normalize(geometricNormal);
    vec3 L = normalize(lightDir);
    float facing = dot(N, L) * 0.5 + 0.5;
    float shade = mix(0.72, 1.12, smoothstep(0.15, 0.85, facing));
    vec3 col = waterColor * shade;
    float crestTint = smoothstep(0.55, 0.95, crestQ);
    return mix(col, crestCol, crestTint * 0.32);
  }

  vec3 stylizedNormal(vec2 wp, float time, vec3 geoN, float distFade) {
    vec3 N = normalize(geoN);
    vec2 perturb = vec2(0.0);

    #if OCEAN_NORMAL_LAYERS == 0
      // Soft procedural broad ripples on low quality (0 normal texture fetches)
      perturb.x = sin(wp.x * 0.14 + time * 0.7) * 0.04;
      perturb.y = cos(wp.y * 0.14 - time * 0.6) * 0.04;
    #endif

    #if OCEAN_NORMAL_LAYERS >= 1
      vec3 n1 = texture2D(uOceanNormal, wp * 0.045 + vec2(0.012, -0.008) * time).xyz * 2.0 - 1.0;
      perturb += n1.xy * 0.08;
    #endif

    #if OCEAN_NORMAL_LAYERS >= 2
      vec3 n2 = texture2D(uOceanNormal, oceanRot(0.61) * wp * 0.12 + vec2(-0.014, 0.011) * time).xyz * 2.0 - 1.0;
      perturb += n2.xy * 0.035;
    #endif

    perturb *= distFade;
    vec3 T = normalize(vec3(1.0, 0.0, 0.0) - N * N.x);
    vec3 B = normalize(cross(N, T));
    return normalize(N + T * perturb.x + B * perturb.y);
  }

  float stylizedFresnel(vec3 N, vec3 V) {
    float nv = clamp(dot(normalize(N), normalize(V)), 0.0, 1.0);
    return pow(1.0 - nv, 3.0);
  }

  float stylizedHighlight(vec3 N, vec3 V, vec3 L) {
    vec3 H = normalize(V + L);
    float nh = max(dot(normalize(N), H), 0.0);
    return smoothstep(0.91, 0.995, nh);
  }

  // Hand-painted soft stylized foam mask (procedural soft wave lobes + subtle A002 silhouette)
  float cartoonFoamShape(vec2 wp, float time) {
    float lobeA = sin(wp.x * 0.24 + sin(wp.y * 0.19 + time * 0.85)) * 0.5 + 0.5;
    float lobeB = cos(wp.y * 0.28 - cos(wp.x * 0.21 - time * 0.72)) * 0.5 + 0.5;
    float texMask = texture2D(uOceanFoam, oceanRot(0.55) * wp * 0.11 + vec2(0.015, -0.011) * time).r;
    float softMix = lobeA * 0.45 + lobeB * 0.30 + texMask * 0.25;
    return smoothstep(0.46, 0.78, softMix);
  }

  void main() {
    vec2 wp = vWorldPos.xz;
    float camDist = length(cameraPosition - vWorldPos);

    // 1. World-space coastline & seabed depth lookup (attached to real islands!)
    vec2 maskUV = (wp - (uShoreOrigin - vec2(uShoreSize * 0.5))) / max(uShoreSize, 1.0);
    float inMask = step(0.01, maskUV.x) * step(maskUV.x, 0.99) * step(0.01, maskUV.y) * step(maskUV.y, 0.99);
    vec4 shoreData = texture2D(uShoreMask, clamp(maskUV, 0.0, 1.0));
    float shoreDist = mix(28.0, shoreData.r * 28.0, inMask * shoreData.a);
    float depthM = mix(24.0, shoreData.g * 24.0, inMask * shoreData.a);

    // 2. Clean stylized palette water body color (zero gray-white sand washout!)
    vec3 baseWater = stylizedWaterColor(depthM, uShallowColor, uMiddleColor, uDeepColor);

    // Nighttime deep moonlit blue tint (never brown or muddy!)
    vec3 nightBase = mix(uDeepColor * 0.55, uNightTint, 0.55);
    baseWater = mix(nightBase, baseWater, mix(0.28, 1.0, uDayFactor));

    // Subtle underwater caustics strictly in shallow turquoise water during daytime
    #if OCEAN_USE_CAUSTICS
      float caustDepth = smoothstep(0.15, 0.8, depthM) * (1.0 - smoothstep(2.5, 8.5, depthM));
      float c1 = texture2D(uOceanCaustics, wp * 0.16 + vec2(0.02, 0.014) * uTime).r;
      float c2 = texture2D(uOceanCaustics, wp * 0.23 + vec2(-0.015, 0.018) * uTime).r;
      float caust = min(c1, c2) * caustDepth * uDayFactor * uCausticsIntensity;
      baseWater += vec3(0.32, 0.45, 0.42) * caust;
    #endif

    // 3. Readable stylized wave shading (trough / face / crest color bands)
    float distFade = 1.0 - smoothstep(70.0, 280.0, camDist);
    vec3 N = stylizedNormal(wp, uTime, vNormal, distFade);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vWorldPos);

    vec3 activeCrestCol = mix(uCrestColor * 0.42, uCrestColor, uDayFactor);
    vec3 col = stylizedWaveShade(baseWater, N, L, vCrest, activeCrestCol);

    // 4. Limited soft Fresnel sky tint (max 0.22 so water stays rich blue, never a pale mirror!)
    float fres = stylizedFresnel(N, V);
    vec3 softHorizon = mix(uNightTint * 0.85, uHorizonColor, uDayFactor);
    col = mix(col, softHorizon, fres * 0.22);

    // 5. Soft stylized sunlight / silver-blue moonlight highlights (zero GGX harsh noise!)
    float hi = stylizedHighlight(N, V, L);
    vec3 hiCol = mix(vec3(0.65, 0.82, 1.0), uSunColor, uDayFactor);
    float hiStr = mix(0.20, 0.16, uDayFactor);
    col += hiCol * hi * hiStr;

    // 6. Hand-painted stylized shoreline foam + sparse broad crest foam
    float animShore = 0.72 + 0.28 * sin(uTime * 1.4 + wp.x * 0.09 + wp.y * 0.07);
    float shoreW = mix(0.35, 1.8, animShore);
    float shoreCore = (1.0 - smoothstep(0.05, shoreW * 0.55, shoreDist)) * inMask * shoreData.a;
    float shoreSoft = (1.0 - smoothstep(shoreW * 0.4, shoreW * 1.35, shoreDist)) * inMask * shoreData.a;
    float foamPattern = cartoonFoamShape(wp, uTime);
    float shoreFoam = clamp(shoreCore * 0.92 + shoreSoft * foamPattern * 0.65, 0.0, 0.95);

    // Wave crest foam strictly on real breaking crests (zero foam across wave faces!)
    float crestGate = smoothstep(0.85, 0.97, vCrest) * vVisualCrestQuality * smoothstep(0.35, 1.4, uWaveScale);
    float crestFoam = crestGate * foamPattern * uCrestFoamIntensity * (1.0 - smoothstep(130.0, 360.0, camDist));
    crestFoam = clamp(crestFoam, 0.0, 0.60);

    float totalFoam = clamp(shoreFoam + crestFoam, 0.0, 0.94);
    vec3 litFoam = uFoamColor * mix(0.58, 1.0, uDayFactor);
    col = mix(col, litFoam, totalFoam);

    // Subtle local harbor lantern glow
    float harborLight = uHarborLight.z > 0.01
      ? 1.0 - smoothstep(6.0, uHarborLight.z, length(wp - uHarborLight.xy)) : 0.0;
    col += vec3(0.06, 0.12, 0.11) * harborLight * mix(1.0, 0.2, uDayFactor);

    // 7. Soft blue atmospheric horizon blend (no hard white horizon band!)
    float fogT = clamp(1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth * 0.75), 0.0, 0.82);
    vec3 oceanFogCol = mix(softHorizon, uFogColor, 0.35);
    col = mix(col, oceanFogCol, fogT);

    // Diagnostic render modes (0=FINAL, 1=BASE, 2=GEO_N, 3=DETAIL_N, 4=CREST, 5=FOAM, 6=REFL, 7=NIGHT, 8=DEPTH)
    if (uDebugMode > 0.5) {
      int dm = int(uDebugMode + 0.5);
      if (dm == 1) col = baseWater;
      else if (dm == 2) col = normalize(vNormal) * 0.5 + 0.5;
      else if (dm == 3) col = N * 0.5 + 0.5;
      else if (dm == 4) col = vec3(crestGate);
      else if (dm == 5) col = vec3(totalFoam);
      else if (dm == 6) col = softHorizon * fres * 0.22 + hiCol * hi * hiStr;
      else if (dm == 7) col = nightBase;
      else if (dm == 8) col = vec3(depthM / 24.0, shoreDist / 28.0, 1.0 - smoothstep(0.0, 6.0, depthM));
    }

    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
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
    this.debugMode = 0;
    this.params = {
      color: OCEAN_PALETTES[0].shallowColor,
      deepColor: OCEAN_PALETTES[0].deepColor,
      foamColor: OCEAN_PALETTES[0].foamColor,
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
      crest: new THREE.Color(OCEAN_PALETTES[0].crestColor),
      foam: new THREE.Color(OCEAN_PALETTES[0].foamColor),
      horizon: new THREE.Color(OCEAN_PALETTES[0].horizonColor),
      nightTint: new THREE.Color(OCEAN_PALETTES[0].nightTint),
      causticsIntensity: OCEAN_PALETTES[0].causticsIntensity,
      crestFoamIntensity: OCEAN_PALETTES[0].crestFoamIntensity,
    };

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
        uDebugMode: { value: this.debugMode },
        uShallowColor: { value: cp.shallow.clone() },
        uMiddleColor: { value: cp.middle.clone() },
        uDeepColor: { value: cp.deep.clone() },
        uCrestColor: { value: cp.crest.clone() },
        uFoamColor: { value: cp.foam.clone() },
        uHorizonColor: { value: cp.horizon.clone() },
        uNightTint: { value: cp.nightTint.clone() },
        uCausticsIntensity: { value: cp.causticsIntensity },
        uCrestFoamIntensity: { value: cp.crestFoamIntensity },
        uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.2).normalize() },
        uSunColor: { value: new THREE.Color(0xfff5dc) },
        uFogColor: { value: new THREE.Color(0x8ecbe0) },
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

  setDebugMode(mode = 0) {
    this.debugMode = Number(mode) || 0;
    if (this.material?.uniforms?.uDebugMode) {
      this.material.uniforms.uDebugMode.value = this.debugMode;
    }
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
    const base = OCEAN_PALETTES[this.regionIndex] || OCEAN_PALETTES[0];
    this.targetPalette = { ...base };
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
    cp.crest.lerp(tmp.setHex(t.crestColor), alpha);
    cp.foam.lerp(tmp.setHex(t.foamColor), alpha);
    cp.horizon.lerp(tmp.setHex(t.horizonColor), alpha);
    cp.nightTint.lerp(tmp.setHex(t.nightTint), alpha);
    cp.causticsIntensity += (t.causticsIntensity - cp.causticsIntensity) * alpha;
    cp.crestFoamIntensity += (t.crestFoamIntensity - cp.crestFoamIntensity) * alpha;

    u.uShallowColor.value.copy(cp.shallow);
    u.uMiddleColor.value.copy(cp.middle);
    u.uDeepColor.value.copy(cp.deep);
    u.uCrestColor.value.copy(cp.crest);
    u.uFoamColor.value.copy(cp.foam);
    u.uHorizonColor.value.copy(cp.horizon);
    u.uNightTint.value.copy(cp.nightTint);
    u.uCausticsIntensity.value = cp.causticsIntensity;
    u.uCrestFoamIntensity.value = cp.crestFoamIntensity;
  }

  setSkyColors(horizonColor) {
    // Keep water horizon synchronized softly without letting pure-white sky overwrite regional blue
    if (!this.material || !horizonColor) return;
    this.material.uniforms.uHorizonColor.value.copy(this.currentPalette.horizon).lerp(horizonColor, 0.25);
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
