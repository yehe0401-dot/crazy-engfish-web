// OCEAN_RENDERER_V6 — Wind Waker Cartoon Wave Ocean
// Five clean layers:
// 1. Authoritative Physical Wave Geometry (100% Surf V3 frozen CPU/GPU parity)
// 2. Clean Saturated Cartoon Blue Water Body (world-space depth palette)
// 3. Independent Broad White Wave Network (assets/ocean/ocean_cartoon_wave.png, visible even in calm water!)
// 4. Separate Shoreline Foam + Sparse Local Breaking Crest Foam
// 5. Crisp Cartoon Vessel & Surfboard Wakes (in effects.js)

import * as THREE from "three";

export const WAVE_ORIGIN = Object.freeze({ x: 0, z: -54 });

export const OCEAN_PALETTES = Object.freeze([
  {
    id: "emerald_shallows",
    name: "Emerald Shallows",
    shallowColor: 0x62d7c8,
    middleColor: 0x13a8cb,
    deepColor: 0x087bb9,
    crestColor: 0x75cbe5,
    foamColor: 0xe5faff,
    horizonColor: 0x88d4e8,
    nightTint: 0x185182,
    crestFoamIntensity: 0.48,
  },
  {
    id: "azure_ocean",
    name: "Azure Ocean",
    shallowColor: 0x219fce,
    middleColor: 0x0878bc,
    deepColor: 0x0868ad,
    crestColor: 0x58b7e5,
    foamColor: 0xe4faff,
    horizonColor: 0x74b8dc,
    nightTint: 0x163d78,
    crestFoamIntensity: 0.55,
  },
  {
    id: "far_ocean",
    name: "Far Ocean",
    shallowColor: 0x297fb7,
    middleColor: 0x155caa,
    deepColor: 0x10468e,
    crestColor: 0x64b0dd,
    foamColor: 0xd4eeff,
    horizonColor: 0x6399c3,
    nightTint: 0x142f68,
    crestFoamIntensity: 0.62,
  },
  {
    id: "abyss",
    name: "Abyss",
    shallowColor: 0x395caa,
    middleColor: 0x24468d,
    deepColor: 0x152e68,
    crestColor: 0x81b1ed,
    foamColor: 0xbad9ff,
    horizonColor: 0x385a91,
    nightTint: 0x142450,
    crestFoamIntensity: 0.68,
  },
]);

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Authoritative Shared CPU/GPU Wave Field Sampler (SURF_GAMEPLAY_V3 — FROZEN).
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

function configureCartoonWaveTexture(tex) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if ("colorSpace" in tex && THREE.NoColorSpace !== undefined) {
    tex.colorSpace = THREE.NoColorSpace;
  }
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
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

    // Authoritative physical wave displacement (100% Surf V3 parity!)
    float rawY = (wall1 * 1.18 + wall2 * 0.5 + chop) * uWaveScale;
    wp.y += rawY * farFade;

    float slopeX = (dWall1dP * domDir.x * 1.18 + dWall2dP * (-0.045) * 0.5 + dChop * 0.1) * uWaveScale * farFade;
    float slopeZ = (dWall1dP * domDir.y * 1.18 + dWall2dP * 0.996 * 0.5 + dChop * 0.28) * uWaveScale * farFade;
    vNormal = normalize(vec3(-slopeX, 1.0, -slopeZ));

    vCrest = clamp((rawY / max(0.35, uWaveScale * 1.75)) * 0.5 + 0.44, 0.0, 1.0);
    float slopeAlongDir = abs(slopeX * domDir.x + slopeZ * domDir.y);
    float nearFlatTop = 1.0 - smoothstep(0.05, 0.25, slopeAlongDir);
    float convexPeak = smoothstep(0.70, 0.98, s1);
    vVisualCrestQuality = clamp(nearFlatTop * convexPeak, 0.0, 1.0);

    vWorldPos = wp.xyz;

    vec4 mvPos = viewMatrix * wp;
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;
}

function buildFragmentShader() {
  return /* glsl */ `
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
  uniform float uCrestFoamIntensity;
  uniform vec3 uSunDir;
  uniform float uDayFactor;
  uniform vec3 uHarborLight;
  uniform vec2 uVesselPos;

  uniform sampler2D uCartoonWaveTexture;
  uniform float uCartoonWaveTileSize;
  uniform float uCartoonWaveReady;
  uniform sampler2D uShoreMask;
  uniform vec2 uShoreOrigin;
  uniform float uShoreSize;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vVisualCrestQuality;
  varying float vFogDepth;

  // Independent broad white Wind Waker wave network (visible even when uWaveScale == 0!)
  float cartoonWaveMask(vec2 worldXZ, float time) {
    vec2 uv = worldXZ / max(1.0, uCartoonWaveTileSize);
    uv += vec2(0.009, -0.013) * time;
    vec2 warp = vec2(
      sin(uv.y * 6.28318 + time * 0.65),
      cos(uv.x * 6.28318 - time * 0.51)
    ) * 0.018;

    if (uCartoonWaveReady > 0.5) {
      return texture2D(uCartoonWaveTexture, uv + warp).r;
    }
    // Crisp procedural fallback so sea is NEVER a blank blue plane while loading
    vec2 p = (uv + warp) * 6.28318 * 2.0;
    float w = abs(sin(p.x + sin(p.y * 0.8)) + cos(p.y - cos(p.x * 0.75)));
    return 1.0 - smoothstep(0.08, 0.22, w);
  }

  vec3 cartoonWaterBody(
    float depthM,
    vec3 shallowCol,
    vec3 middleCol,
    vec3 deepCol,
    vec3 geometricNormal,
    vec3 lightDir
  ) {
    vec3 body = mix(shallowCol, middleCol, smoothstep(0.0, 5.0, depthM));
    body = mix(body, deepCol, smoothstep(5.0, 18.0, depthM));

    float facing = dot(normalize(geometricNormal), normalize(lightDir)) * 0.5 + 0.5;
    float shade = mix(0.87, 1.06, facing);
    return body * shade;
  }

  void main() {
    vec2 wp = vWorldPos.xz;

    // 1. World-space coastline & seabed depth lookup (attached to real islands!)
    vec2 maskUV = (wp - (uShoreOrigin - vec2(uShoreSize * 0.5))) / max(uShoreSize, 1.0);
    float inMask = step(0.01, maskUV.x) * step(maskUV.x, 0.99) * step(0.01, maskUV.y) * step(maskUV.y, 0.99);
    vec4 shoreData = texture2D(uShoreMask, clamp(maskUV, 0.0, 1.0));
    float shoreDist = mix(28.0, shoreData.r * 28.0, inMask * shoreData.a);
    float depthM = mix(24.0, shoreData.g * 24.0, inMask * shoreData.a);

    // 2. Clean saturated cartoon blue water body
    vec3 col = cartoonWaterBody(depthM, uShallowColor, uMiddleColor, uDeepColor, vNormal, uSunDir);

    // Nighttime stays distinctly deep cartoon blue (never brown/gray!)
    vec3 nightCol = mix(col * 0.38, uNightTint, 0.45);
    col = mix(nightCol, col, uDayFactor);

    // 3. Independent broad white surface wave pattern (NOT multiplied by vCrest or uWaveScale!)
    float whiteWave = cartoonWaveMask(wp, uTime);
    vec3 lineColor = mix(uFoamColor * 0.42, uFoamColor, uDayFactor);
    col = mix(col, lineColor, whiteWave * 0.94);

    // 4. Separate real shoreline foam (animated soft white coastal rim)
    float shoreWave = 0.72 + 0.28 * sin(uTime * 1.45 + wp.x * 0.09 + wp.y * 0.07);
    float shoreW = mix(0.45, 2.0, shoreWave);
    float shoreFoam = (1.0 - smoothstep(0.08, shoreW, shoreDist)) * inMask * shoreData.a;
    col = mix(col, lineColor, clamp(shoreFoam * 0.95, 0.0, 1.0));

    // 5. Separate sparse local breaking crest foam on large waves
    float crestGate = smoothstep(0.86, 0.98, vCrest) * vVisualCrestQuality * smoothstep(0.45, 1.5, uWaveScale);
    float crestFoam = crestGate * uCrestFoamIntensity * (0.45 + 0.55 * whiteWave);
    col = mix(col, lineColor, clamp(crestFoam, 0.0, 0.80));

    // Subtle local harbor lantern glow
    float harborLight = uHarborLight.z > 0.01
      ? 1.0 - smoothstep(6.0, uHarborLight.z, length(wp - uHarborLight.xy)) : 0.0;
    col += vec3(0.05, 0.11, 0.10) * harborLight * mix(1.0, 0.18, uDayFactor);

    // Gentle distant blue atmosphere matching sky horizon
    float fogT = smoothstep(250.0, 1800.0, max(vFogDepth, 0.0));
    vec3 horizonCol = mix(uNightTint * 0.85, uHorizonColor, uDayFactor);
    col = mix(col, horizonCol, fogT * 0.75);

    // Diagnostic render modes (0=FINAL, 1=BODY, 2=GEO_N, 4=CREST_FOAM, 5=WHITE_WAVE, 8=DEPTH)
    if (uDebugMode > 0.5) {
      int dm = int(uDebugMode + 0.5);
      if (dm == 1) col = cartoonWaterBody(depthM, uShallowColor, uMiddleColor, uDeepColor, vNormal, uSunDir);
      else if (dm == 2) col = normalize(vNormal) * 0.5 + 0.5;
      else if (dm == 4) col = vec3(crestFoam);
      else if (dm == 5) col = vec3(whiteWave);
      else if (dm == 8) col = vec3(depthM / 24.0, shoreDist / 28.0, 1.0 - smoothstep(0.0, 5.0, depthM));
    }

    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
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
    this.cartoonWaveTileSize = 48.0;
    this.cartoonWaveReady = 0.0;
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
      crestFoamIntensity: OCEAN_PALETTES[0].crestFoamIntensity,
    };

    this.cartoonWaveTex = makeFallbackTexture(0, 0, 0, 255);
    this.shoreMaskTex = makeFallbackTexture(255, 255, 255, 0);
    this.shoreOrigin = new THREE.Vector2(0, -54);
    this.shoreSize = 440;

    this._loadOceanTextures();
    this.build();
  }

  _loadOceanTextures() {
    if (typeof THREE.TextureLoader !== "function") return;
    const loader = new THREE.TextureLoader();
    try {
      loader.load(
        "assets/ocean/ocean_cartoon_wave.png",
        (tex) => {
          configureCartoonWaveTexture(tex);
          this.cartoonWaveTex = tex;
          this.cartoonWaveReady = 1.0;
          if (this.material?.uniforms) {
            this.material.uniforms.uCartoonWaveTexture.value = tex;
            this.material.uniforms.uCartoonWaveReady.value = 1.0;
          }
        },
        undefined,
        (err) => {
          console.error("[WaterSurface] Failed to load assets/ocean/ocean_cartoon_wave.png:", err);
        }
      );
    } catch (err) {
      console.error("[WaterSurface] TextureLoader error:", err);
    }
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
      fragmentShader: buildFragmentShader(),
      // toneMapped: false preserves vibrant Wind Waker cartoon blues cleanly under ACES global renderer!
      toneMapped: false,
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
        uCrestFoamIntensity: { value: cp.crestFoamIntensity },
        uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.2).normalize() },
        uDayFactor: { value: 1.0 },
        uHarborLight: { value: new THREE.Vector3() },
        uVesselPos: { value: new THREE.Vector2(0, 0) },
        uCartoonWaveTexture: { value: this.cartoonWaveTex },
        uCartoonWaveTileSize: { value: this.cartoonWaveTileSize },
        uCartoonWaveReady: { value: this.cartoonWaveReady },
        uShoreMask: { value: this.shoreMaskTex },
        uShoreOrigin: { value: this.shoreOrigin.clone() },
        uShoreSize: { value: this.shoreSize },
      },
    });
    this.material = material;

    // Seamless nested water LOD meshes with identical Y=0 plane & clean overlap
    const nearSegs = this.quality === "ultra" ? 96 : this.quality === "low" ? 56 : 80;
    const nearGeo = new THREE.PlaneGeometry(180, 180, nearSegs, nearSegs);
    const nearMesh = new THREE.Mesh(nearGeo, material);
    nearMesh.rotation.x = -Math.PI / 2;
    this.group.add(nearMesh);

    const midGeo = new THREE.RingGeometry(89, 520, 64, 16);
    const midMesh = new THREE.Mesh(midGeo, material);
    midMesh.rotation.x = -Math.PI / 2;
    midMesh.position.y = -0.02;
    this.group.add(midMesh);

    const farGeo = new THREE.RingGeometry(518, 2400, 48, 4);
    const farMesh = new THREE.Mesh(farGeo, material);
    farMesh.rotation.x = -Math.PI / 2;
    farMesh.position.y = -0.04;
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
    cp.crestFoamIntensity += (t.crestFoamIntensity - cp.crestFoamIntensity) * alpha;

    u.uShallowColor.value.copy(cp.shallow);
    u.uMiddleColor.value.copy(cp.middle);
    u.uDeepColor.value.copy(cp.deep);
    u.uCrestColor.value.copy(cp.crest);
    u.uFoamColor.value.copy(cp.foam);
    u.uHorizonColor.value.copy(cp.horizon);
    u.uNightTint.value.copy(cp.nightTint);
    u.uCrestFoamIntensity.value = cp.crestFoamIntensity;
  }

  setSkyColors(horizonColor) {
    if (!this.material || !horizonColor) return;
    this.material.uniforms.uHorizonColor.value.copy(this.currentPalette.horizon).lerp(horizonColor, 0.2);
  }

  setSun(direction) {
    if (!this.material) return;
    this.material.uniforms.uSunDir.value.copy(direction).normalize();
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
