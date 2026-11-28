// Towering Coastline-Wide Linear Wave Walls (Interstellar / Wind Waker Storm feel!)
// Instead of choppy blobs, unbroken horizon-wide wave walls roll relentlessly from the deep
// horizon (-Z) straight toward the coastline (+Z) with thick white breaking crests!

import * as THREE from "three";

/**
 * Exact shared CPU/GPU linear coastline wave-wall height function.
 * All primary wave trains align along +Z so they form massive, oppressive horizon-wide walls!
 */
export function sampleWaveHeight(wx, wz, t, waveScale) {
  // 1. Massive, Slow, Majestic Horizon-Wide Wave Wall (L ~95m, slow heavy ~10s period!)
  const p1 = (wz * 1.0 + wx * 0.02) * 0.066 - t * 0.62;
  const s1 = Math.sin(p1) * 0.5 + 0.5;
  const wall1 = Math.pow(s1, 2.35) * 2.2 - 0.72;

  // 2. Secondary Parallel Swell (L ~54m, slow rhythmic wave-after-wave pace)
  const p2 = (wz * 0.996 - wx * 0.045) * 0.115 - t * 0.82;
  const s2 = Math.sin(p2) * 0.5 + 0.5;
  const wall2 = Math.pow(s2, 2.0) * 0.85 - 0.3;

  // 3. Gentle surface chop
  const chop = Math.sin(wz * 0.28 + wx * 0.1 - t * 1.35) * 0.09;

  return (wall1 * 1.18 + wall2 * 0.5 + chop) * waveScale;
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

    // 1. Massive, Slow, Majestic Coastline-Wide Wave Wall (sweeping straight from -Z -> +Z)
    float k1 = 0.066;
    float p1 = (wp.z + wp.x * 0.02) * k1 - t * 0.62;
    float s1 = sin(p1) * 0.5 + 0.5;
    float c1 = cos(p1);
    float wall1 = pow(s1, 2.35) * 2.2 - 0.72;
    float dWall1dZ = 2.35 * pow(max(s1, 0.0001), 1.35) * (0.5 * c1) * 2.2 * k1;

    // 2. Secondary Parallel Wave Wall
    float k2 = 0.115;
    float p2 = (wp.z * 0.996 - wp.x * 0.045) * k2 - t * 0.82;
    float s2 = sin(p2) * 0.5 + 0.5;
    float c2 = cos(p2);
    float wall2 = pow(s2, 2.0) * 0.85 - 0.3;
    float dWall2dZ = 2.0 * s2 * (0.5 * c2) * 0.85 * k2;

    // 3. Gentle surface chop
    float p3 = wp.z * 0.28 + wp.x * 0.1 - t * 1.35;
    float chop = sin(p3) * 0.09;

    float rawY = (wall1 * 1.18 + wall2 * 0.5 + chop) * uWaveScale;
    float curlZ = (c1 * 1.45 + c2 * 0.55) * uWaveScale * 0.52;

    wp.y += rawY * mask;
    wp.z += curlZ * mask;

    float slopeZ = (dWall1dZ * 1.18 + dWall2dZ * 0.5) * uWaveScale * mask;
    float slopeX = (dWall1dZ * 0.024 - dWall2dZ * 0.025) * uWaveScale * mask;
    vNormal = normalize(vec3(-slopeX, 1.0, -slopeZ));

    // Crest factor 0 (deep trough) -> 1 (towering whitecap ridge)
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

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  vec2 voronoi(vec2 x, float speed) {
    vec2 n = floor(x);
    vec2 f = fract(x);
    float md1 = 8.0;
    float md2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = vec2(hash(n + g), hash(n + g + vec2(17.3, 41.7)));
        o = 0.5 + 0.4 * sin(uTime * speed + 6.2831 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < md1) { md2 = md1; md1 = d; }
        else if (d < md2) { md2 = d; }
      }
    }
    return vec2(sqrt(md1), sqrt(md2) - sqrt(md1));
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

    // Dramatic dark abyssal troughs vs luminous backlit wave wall crests!
    vec3 waterCol = mix(baseCol * 0.42, baseCol * 1.28, smoothstep(0.12, 0.85, vCrest));
    float sss = smoothstep(0.55, 0.92, vCrest) * clamp(uWaveScale * 0.35, 0.0, 0.85);
    waterCol += vec3(0.08, 0.48, 0.58) * sss;

    // Directional lighting on the steep oncoming wave walls
    float ndotl = clamp(dot(N, L) * 0.6 + 0.48, 0.32, 1.18);
    waterCol *= ndotl;

    // Stylized Wind Waker foam webbing
    vec2 uv1 = wp * (0.11 * uFoamScale) + vec2(0.0, uTime * 0.22);
    float edge1 = voronoi(uv1, 0.7).y;
    float web = (1.0 - smoothstep(0.02, 0.056, edge1)) * (1.0 - smoothstep(35.0, 185.0, dist)) * 0.36;

    // Thick, continuous HORIZONTAL breaking white-foam line along the top of every wave wall!
    float foamNoise = voronoi(wp * 0.22 + vec2(0.0, -uTime * 0.45), 1.1).x;
    float ridgeFoam = smoothstep(0.64, 0.88, vCrest + (foamNoise - 0.4) * 0.14) * clamp((uWaveScale - 0.35) * 0.65, 0.0, 0.96);
    float foam = clamp(web + ridgeFoam, 0.0, 0.96);

    // Moon / Sun glints along the sloped wave wall
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 46.0);
    float sparkle = step(0.45, spec) * 0.55 + step(0.78, spec) * 0.65;

    float fresnel = pow(1.0 - max(dot(V, N), 0.0), 3.0);
    waterCol = mix(waterCol, mix(uFogColor, uShallowColor, 0.25), fresnel * 0.35);

    float nightFactor = 1.0 - uDayFactor;
    // Expanded warm ship lantern pool (~80m) + clear moonlit ocean visibility!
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

    // 300m x 300m high-res grid so huge horizon-wide wave walls are visible far ahead!
    const segs = this.quality === "high" ? 180 : 104;
    const innerGeo = new THREE.PlaneGeometry(300, 300, segs, segs);
    const innerMesh = new THREE.Mesh(innerGeo, material);
    innerMesh.rotation.x = -Math.PI / 2;
    this.group.add(innerMesh);

    const outerGeo = new THREE.RingGeometry(142, 2400, 64, 4);
    const outerMesh = new THREE.Mesh(outerGeo, material);
    outerMesh.rotation.x = -Math.PI / 2;
    outerMesh.position.y = -0.02;
    this.group.add(outerMesh);
  }

  setParams(p) {
    this.params = { ...this.params, ...p };
    const u = this.material.uniforms;
    u.uShallowColor.value.setHex(this.params.color);
    const deepHex = this.params.deepColor ?? new THREE.Color(this.params.color).multiplyScalar(0.45).getHex();
    u.uDeepColor.value.setHex(deepHex);
    u.uFoamColor.value.setHex(this.params.foamColor ?? 0xf4ffff);
    u.uFoamScale.value = this.params.foamScale ?? 1.0;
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

  update(dt) {
    this.time += dt * (this.params.timeScale ?? 0.95);
    this.material.uniforms.uTime.value = this.time;
  }

  setQuality(quality) {
    if (quality === this.quality) return;
    this.quality = quality;
    this.build();
    this.setParams(this.params);
    this.setWaveHeight(this.waveScale);
  }
}
