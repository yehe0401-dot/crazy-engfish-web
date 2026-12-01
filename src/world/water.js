// Towering Coastline-Wide Linear Wave Walls (Interstellar / Wind Waker Storm feel!)
// Optimized zero-loop stylized fragment foam shader for silky-smooth WebGL FPS.

import * as THREE from "three";

export const WAVE_ORIGIN = Object.freeze({ x: 0, z: -54 });

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Shared CPU/GPU Ocean Wave Field Sampler (SURF_GAMEPLAY_V3).
 * Near Sunlight Island (r < 70m), coherent coastal linear waves propagate along (+0.02, +1.0)
 * for natural beach practice; beyond r = 180m, primary swell smoothly transitions to an
 * outward radial wave field centered at Sunlight Island (0, -54), blended with a secondary
 * cross-swell so returning sailors always have usable diagonal faces.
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

  // Component 1 (dominant swell): linear coastal (+0.02, +1) blended with outward radial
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

  // Component 2 (secondary cross-wave for carving & return routes)
  const k2 = 0.115;
  const omega2 = 0.82;
  const p2 = (wz * 0.996 - wx * 0.045) * k2 - t * omega2;
  const s2 = Math.sin(p2) * 0.5 + 0.5;
  const c2 = Math.cos(p2);
  const wall2 = Math.pow(s2, 2.0) * 0.85 - 0.3;
  const dWall2dP = 2.0 * s2 * (0.5 * c2) * 0.85;

  // Component 3 (surface chop)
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

  // Local crest & face quality indicators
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

const VERT = /* glsl */ `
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

    float d = length(wp.xz - uVesselPos);
    float mask = 1.0 - smoothstep(105.0, 145.0, d);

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
    float dWall1dZ = dWall1dP * domDir.y;
    float dWall1dX = dWall1dP * domDir.x;

    float k2 = 0.115;
    float p2 = (wp.z * 0.996 - wp.x * 0.045) * k2 - t * 0.82;
    float s2 = sin(p2) * 0.5 + 0.5;
    float c2 = cos(p2);
    float wall2 = pow(s2, 2.0) * 0.85 - 0.3;
    float dWall2dZ = 2.0 * s2 * (0.5 * c2) * 0.85 * k2;

    float p3 = wp.z * 0.28 + wp.x * 0.1 - t * 1.35;
    float chop = sin(p3) * 0.09;

    float rawY = (wall1 * 1.18 + wall2 * 0.5 + chop) * uWaveScale;
    float curlZ = (c1 * 1.45 + c2 * 0.55) * uWaveScale * 0.52;

    wp.y += rawY * mask;
    wp.z += curlZ * mask;

    float slopeZ = (dWall1dZ * 1.18 + dWall2dZ * 0.5) * uWaveScale * mask;
    float slopeX = (dWall1dX * 1.18 - dWall2dZ * 0.045) * uWaveScale * mask;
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

    float foamNoise = sin(wp.x * 0.45 + uTime * 0.9) * cos(wp.y * 0.42 - uTime * 1.1) * 0.5 + 0.5;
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
