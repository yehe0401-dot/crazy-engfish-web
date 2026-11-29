// Towering Coastline-Wide Linear Wave Walls (Interstellar / Wind Waker Storm feel!)
// Optimized zero-loop stylized fragment foam shader for silky-smooth WebGL FPS.

import * as THREE from "three";

export function sampleWaveHeight(wx, wz, t, waveScale) {
  const p1 = (wz * 1.0 + wx * 0.02) * 0.066 - t * 0.62;
  const s1 = Math.sin(p1) * 0.5 + 0.5;
  const wall1 = Math.pow(s1, 2.35) * 2.2 - 0.72;

  const p2 = (wz * 0.996 - wx * 0.045) * 0.115 - t * 0.82;
  const s2 = Math.sin(p2) * 0.5 + 0.5;
  const wall2 = Math.pow(s2, 2.0) * 0.85 - 0.3;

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

    float k1 = 0.066;
    float p1 = (wp.z + wp.x * 0.02) * k1 - t * 0.62;
    float s1 = sin(p1) * 0.5 + 0.5;
    float c1 = cos(p1);
    float wall1 = pow(s1, 2.35) * 2.2 - 0.72;
    float dWall1dZ = 2.35 * pow(max(s1, 0.0001), 1.35) * (0.5 * c1) * 2.2 * k1;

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
    float slopeX = (dWall1dZ * 0.024 - dWall2dZ * 0.025) * uWaveScale * mask;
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

    // Optimized grid density: smooth wave walls with ~60% fewer vertices
    const segs = this.quality === "high" ? 112 : 72;
    const innerGeo = new THREE.PlaneGeometry(300, 300, segs, segs);
    const innerMesh = new THREE.Mesh(innerGeo, material);
    innerMesh.rotation.x = -Math.PI / 2;
    this.group.add(innerMesh);

    const outerGeo = new THREE.RingGeometry(142, 2400, 48, 3);
    const outerMesh = new THREE.Mesh(outerGeo, material);
    outerMesh.rotation.x = -Math.PI / 2;
    outerMesh.position.y = -0.02;
    this.group.add(outerMesh);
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

  setQuality(quality) {
    if (quality === this.quality) return;
    this.quality = quality;
    this.build();
    this.setParams(this.params);
    this.setWaveHeight(this.waveScale);
  }
}
