// Painterly Zelda (Breath of the Wild / Ghibli) Sky Dome + Drifting Fluffy Toon Clouds
// + Sun disc, stars, and warm/crisp day-night lighting rig.

import * as THREE from "three";
import { lerp, clamp, smoothstep01, degToRad, randRange } from "../utils/utils.js";
import { STYLIZED_TIME, tickStylizedTime, updateStylizedLighting } from "./stylizedMaterials.js";

// VISUAL_P2-3: Web "high" only — per-sea-zone ACES exposure multiplier + colour temperature
// (+ warm / - cool). Applied on top of the zone atmosphere; neutral when disabled or in WeChat.
const WEB_ZONE_GRADE = Object.freeze({
  shallow_cove: { exposure: 1.04, temp: 0.35 },
  coral_reef: { exposure: 1.02, temp: 0.15 },
  storm_sea: { exposure: 0.97, temp: -0.3 },
  ancient_abyss: { exposure: 0.95, temp: -0.5 },
});
const SUN_GLOW_DIST = 3200;

function makeSunGlowTexture() {
  if (typeof document === "undefined" || typeof document.createElement !== "function") return null;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.08, "rgba(255,250,230,0.85)");
  g.addColorStop(0.25, "rgba(255,226,170,0.32)");
  g.addColorStop(0.55, "rgba(255,200,140,0.09)");
  g.addColorStop(1, "rgba(255,190,130,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  return tex;
}

// ZELDA_REBOOT_V2: Solid sculptural Ghibli / Wind-Waker cumulus clouds (depthWrite=true -> ZERO translucent bubble overlap!)
const CLOUD_VERT = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying float vLocalY;
  void main() {
    // Organic fluffy cumulus billow displacement along vertex normal
    vec3 p = position;
    float billow = sin(p.x * 3.1 + aPhase * 12.0) * cos(p.z * 2.9 - aPhase * 8.0) * 0.14
                 + sin(p.y * 4.2 + p.x * 2.5) * 0.08;
    p += normal * billow;
    // Gently flatten cloud belly like real Wind Waker / BotW cumulus!
    if (p.y < 0.0) p.y *= 0.52;
    vec4 local = instanceMatrix * vec4(p, 1.0);
    float t = uTime * 0.045 + aPhase * 6.2831;
    local.xyz += vec3(sin(t) * 3.2, sin(t * 1.4) * 0.8, cos(t * 0.8) * 2.2);
    vec4 world = modelMatrix * local;
    vPosW = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    vLocalY = p.y;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const CLOUD_FRAG = /* glsl */ `
  uniform vec3 uLitColor;
  uniform vec3 uShadeColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uHorizonColor;
  uniform float uOpacity;
  uniform float uDayFactor;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying float vLocalY;
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 toCam = normalize(cameraPosition - vPosW);
    vec3 s = normalize(uSunDir);
    // Crisp creamy Ghibli two-tone cel cloud lighting (solid white crown, soft sky-blue belly)
    float litRaw = clamp(0.45 * dot(n, s) + 0.55 * n.y + 0.30, 0.0, 1.0);
    float lit = mix(smoothstep(0.18, 0.78, litRaw), smoothstep(0.32, 0.52, litRaw), 0.35);
    lit *= smoothstep(-0.55, 0.25, vLocalY + n.y * 0.22);
    vec3 col = mix(uShadeColor, uLitColor, lit);
    // Crisp sunlit silver-cream rim glow
    float ndv = clamp(dot(n, toCam), 0.0, 1.0);
    float rim = pow(1.0 - ndv, 2.8);
    float towardSun = pow(max(dot(-toCam, s), 0.0), 4.0);
    col += uSunColor * rim * (0.18 + 1.15 * towardSun) * uDayFactor;
    // Softly blend distant low clouds into the sky horizon (no hard silhouette pop)
    vec3 viewDir = normalize(vPosW - cameraPosition);
    float horFade = smoothstep(0.02, 0.17, viewDir.y);
    col = mix(uHorizonColor, col, horFade * clamp(uOpacity * 1.08, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uMoonDir;
  uniform float uDayFactor;
  uniform float uTime;
  uniform float uCloudiness;
  uniform vec3 uUnderColor;
  uniform float uUnderwater;

  varying vec3 vWorldDir;

  // VISUAL_P1-2: cheap value noise for high-altitude cirrus streaks
  float skyHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float skyNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = skyHash(i);
    float b = skyHash(i + vec2(1.0, 0.0));
    float c = skyHash(i + vec2(0.0, 1.0));
    float d = skyHash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);

    // Painterly 3-stop vertical sky gradient
    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
    col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));

    vec3 sDir = normalize(uSunDir);

    // ---- Horizon sun-side warm haze scattering (Ghibli golden mist) ----
    vec2 hDir = normalize(dir.xz + vec2(1e-4));
    vec2 hSun = normalize(sDir.xz + vec2(1e-4));
    float azimuthToSun = max(dot(hDir, hSun), 0.0);
    float horizonBand = 1.0 - smoothstep(0.0, 0.24, h);
    float lowSun = 0.35 + 0.65 * (1.0 - smoothstep(0.08, 0.7, sDir.y));
    col += uSunColor * vec3(1.0, 0.74, 0.48) * horizonBand * pow(azimuthToSun, 5.0) * 0.32 * lowSun * uDayFactor;

    // ---- High-altitude procedural cirrus streaks (slow drift) ----
    vec2 cuv = dir.xz / (dir.y + 0.18);
    vec2 suv = vec2(cuv.x * 0.9 + cuv.y * 0.35, cuv.y * 0.9 - cuv.x * 0.35) * vec2(1.1, 5.2);
    suv += vec2(uTime * 0.012, uTime * 0.003);
    float streak = skyNoise(suv) * 0.65 + skyNoise(suv * 2.3 + 7.1) * 0.35;
    float cirrus = smoothstep(0.56, 0.86, streak);
    cirrus *= smoothstep(0.1, 0.32, h) * (1.0 - smoothstep(0.72, 0.95, h));
    cirrus *= 0.32 * (1.0 - uCloudiness * 0.5);
    vec3 cirrusCol = mix(vec3(0.42, 0.52, 0.72), mix(vec3(1.0), uSunColor, 0.35), uDayFactor);
    col = mix(col, cirrusCol, cirrus * (0.35 + 0.65 * uDayFactor));

    // ---- Daytime Radiant Golden Sun ----
    float sunDot = max(dot(dir, sDir), 0.0);
    float sunHalo = pow(sunDot, 10.0) * 0.42 * uDayFactor;
    float sunRing = smoothstep(0.992, 0.996, sunDot) * 0.45 * uDayFactor;
    float sunDisc = smoothstep(0.9962, 0.9974, sunDot) * uDayFactor;
    col += uSunColor * (sunHalo + sunRing) + vec3(1.0, 0.98, 0.88) * sunDisc * 1.45;

    // ---- Starry Night Luminous Full Moon (with subtle craters + silver halo!) ----
    float nightFactor = 1.0 - uDayFactor;
    vec3 mDir = normalize(uMoonDir);
    float moonDot = max(dot(dir, mDir), 0.0);
    float moonHalo = pow(moonDot, 14.0) * 0.38 * nightFactor;
    float moonGlow = pow(moonDot, 90.0) * 0.55 * nightFactor;
    float moonDisc = smoothstep(0.9958, 0.9968, moonDot) * nightFactor;
    // Subtle painterly moon craters on the disc
    float crater = 0.86 + 0.14 * sin(dir.x * 95.0 + dir.y * 60.0) * cos(dir.z * 85.0 - dir.y * 75.0);
    vec3 moonCol = vec3(0.94, 0.96, 1.0) * crater;
    col += vec3(0.55, 0.72, 0.98) * (moonHalo + moonGlow);
    col = mix(col, moonCol * 1.15, clamp(moonDisc, 0.0, 1.0));

    // OCEAN_DIVING_V1: underwater the dome dissolves into the teal water haze
    col = mix(col, uUnderColor, uUnderwater);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class SkySystem {
  constructor(scene, renderer, sunLight, hemiLight, ambient, water) {
    this.scene = scene;
    this.renderer = renderer;
    this.sunLight = sunLight;
    this.hemiLight = hemiLight;
    this.ambient = ambient;
    this.water = water;

    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x2d8be8) },
        uMidColor: { value: new THREE.Color(0x6ec7f7) },
        uHorizonColor: { value: new THREE.Color(0xcff6f5) },
        uSunDir: { value: new THREE.Vector3(0.25, 0.52, -0.82).normalize() },
        uSunColor: { value: new THREE.Color(0xfff4d2) },
        uMoonDir: { value: new THREE.Vector3(-0.22, 0.44, -0.87).normalize() },
        uDayFactor: { value: 1 },
        uTime: STYLIZED_TIME,
        uCloudiness: { value: 0 },
        uUnderColor: { value: new THREE.Color(0x1f8f9a) },
        uUnderwater: { value: 0 },
      },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(3200, 32, 20), this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -3;
    scene.add(this.sky);

    this.sunDir = new THREE.Vector3(0.25, 0.52, -0.82).normalize();
    this.moonDir = new THREE.Vector3(-0.22, 0.44, -0.87).normalize();
    this.sunColor = new THREE.Color(0xffffff);
    this.dayFactor = 1;

    this.stars = this.buildStars();
    scene.add(this.stars);

    this.clouds = this.buildClouds();
    scene.add(this.clouds);

    this._fogDay = new THREE.Color();
    this._fogNight = new THREE.Color();
    this._fogMix = new THREE.Color();
    this._zoneHemiSky = new THREE.Color(0xa4ebff);
    this._zoneHemiGnd = new THREE.Color(0x4ca687);
    this._zoneSunTint = new THREE.Color(0xfff8e6);
    this._zoneFogDay = new THREE.Color(0xbaf3f7);
    this._zoneFogNight = new THREE.Color(0x102542);
    this._zoneTargetColor = new THREE.Color();
    this._zoneFogDensity = 0.00108;
    this._zoneExposure = 1.08;
    this._zoneInitialized = false;
    this._duskTint = new THREE.Color(0xffa96b);
    this._hemiSkyNight = new THREE.Color(0x21365e);
    this._hemiGndNight = new THREE.Color(0x101c28);
    this._sunWarm = new THREE.Color(0xffb563);
    this._sunWhite = new THREE.Color(0xfff6e0);
    this._moonBlue = new THREE.Color(0x98c2ff);

    this._topDay = new THREE.Color(0x1b79e6);
    this._topNight = new THREE.Color(0x09132b);
    this._midDay = new THREE.Color(0x5ec6ff);
    this._midNight = new THREE.Color(0x13244a);
    this._horDay = new THREE.Color(0xdff9ff);
    this._horDusk = new THREE.Color(0xffc288);
    this._horNight = new THREE.Color(0x1b3054);
    this._cloudDay = new THREE.Color(0xffffff);
    this._cloudDusk = new THREE.Color(0xffd9b3);
    this._cloudNight = new THREE.Color(0x2d4368);
    this._cloudShadeDay = new THREE.Color(0xa6d2f5);
    this._cloudShadeDusk = new THREE.Color(0xb298cc);
    this._cloudShadeNight = new THREE.Color(0x18243e);
    this._tmpColor = new THREE.Color();

    // VISUAL_P0-3: follow-shadow scratch vectors (zero per-frame allocation)
    this._shadowFocus = new THREE.Vector3(0, 0, -54);
    this._shadowDir = new THREE.Vector3();
    this._shadowUp = new THREE.Vector3();
    this._shadowRight = new THREE.Vector3();
    this._shadowSnapped = new THREE.Vector3();

    // VISUAL_P2-3: Web high-quality atmosphere state (sun glow sprites are created lazily, never in WeChat)
    this.sunGlow = null;
    this._gradeExposure = 1;
    this._gradeTemp = 0;
    this._gradeWarm = new THREE.Color(0xffd29a);
    this._gradeCool = new THREE.Color(0xc9ddff);
    this._gradeHemiWarm = new THREE.Color(0xffe6c4);
    this._gradeHemiCool = new THREE.Color(0xb8d2ff);

    // OCEAN_DIVING_V1: underwater atmosphere targets (applied after update(), idempotent per frame)
    this.underwaterBlend = 0;
    this._lightDir = this.sunDir;
    this._uwFogDay = new THREE.Color(0x1f9aa6);
    this._uwFogNight = new THREE.Color(0x06263a);
    this._uwFog = new THREE.Color();
    this._uwHemiSky = new THREE.Color(0x7fe6ff);
    this._uwHemiGnd = new THREE.Color(0x1d6f7a);
  }

  /**
   * OCEAN_DIVING_V1: blends teal underwater fog, dims direct sun and boosts a cyan hemisphere light.
   * Call every frame AFTER update() (update() re-derives fog/lights from scratch, so this is idempotent).
   */
  applyUnderwater(blend = 0) {
    const b = clamp(Number(blend) || 0, 0, 1);
    this.underwaterBlend = b;
    this.skyMat.uniforms.uUnderwater.value = b;
    if (b <= 0.001) return;
    const df = this.dayFactor;
    this._uwFog.copy(this._uwFogNight).lerp(this._uwFogDay, df);
    this.skyMat.uniforms.uUnderColor.value.copy(this._uwFog);
    this.scene.fog.color.lerp(this._uwFog, b);
    this.scene.fog.density = lerp(this.scene.fog.density, lerp(0.052, 0.036, df), b);
    this.sunLight.intensity *= lerp(1, 0.42, b);
    this.hemiLight.color.lerp(this._uwHemiSky, b * 0.85);
    this.hemiLight.groundColor.lerp(this._uwHemiGnd, b * 0.85);
    this.hemiLight.intensity *= lerp(1, 1.45, b);
    this.renderer.toneMappingExposure *= lerp(1, 0.96, b);
    if (this.sunGlow) {
      this.sunGlow.halo.visible = this.sunGlow.halo.visible && b < 0.5;
      this.sunGlow.core.visible = this.sunGlow.core.visible && b < 0.5;
    }
    // Re-sync the ocean shader fog uniforms with the underwater haze
    this.water.setSun(this._lightDir, this.sunColor);
  }

  /** True when Web "high" quality atmosphere polish is active (set by core.setQuality, never in WeChat). */
  isWebHighAtmosphere() {
    return this.scene?.userData?.webHighAtmosphere === true;
  }

  _ensureSunGlow() {
    if (this.sunGlow) return this.sunGlow;
    const tex = makeSunGlowTexture();
    if (!tex) return null;
    const mk = (opacity) => new THREE.SpriteMaterial({
      map: tex,
      color: 0xfff1d0,
      transparent: true,
      opacity,
      depthWrite: false,
      depthTest: true, // islands / ships / terrain occlude the glow naturally
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const halo = new THREE.Sprite(mk(0));
    const core = new THREE.Sprite(mk(0));
    halo.renderOrder = -2;
    core.renderOrder = -2;
    halo.frustumCulled = false;
    core.frustumCulled = false;
    halo.visible = false;
    core.visible = false;
    this.scene.add(halo, core);
    this.sunGlow = { halo, core, tex };
    return this.sunGlow;
  }

  /** Lightweight additive sun glow: 2 camera-facing sprites (2 tiny draw calls, no full-screen pass). */
  _updateSunGlow(enabled, df, cloud) {
    if (!enabled && !this.sunGlow) return;
    const glow = enabled ? this._ensureSunGlow() : this.sunGlow;
    if (!glow) return;
    const elevK = smoothstep01(clamp((this.sunDir.y + 0.04) / 0.18, 0, 1));
    const strength = enabled ? df * elevK * (1 - clamp(cloud, 0, 1) * 0.75) : 0;
    const on = strength > 0.01;
    glow.halo.visible = on;
    glow.core.visible = on;
    if (!on) return;
    const lowSun = 1 - smoothstep01(clamp((this.sunDir.y - 0.08) / 0.6, 0, 1));
    const sx = this.sky.position.x + this.sunDir.x * SUN_GLOW_DIST;
    const sy = this.sky.position.y + this.sunDir.y * SUN_GLOW_DIST;
    const sz = this.sky.position.z + this.sunDir.z * SUN_GLOW_DIST;
    glow.halo.position.set(sx, sy, sz);
    glow.core.position.set(sx, sy, sz);
    const haloSize = lerp(560, 860, lowSun);
    glow.halo.scale.set(haloSize, haloSize, 1);
    glow.core.scale.set(170, 170, 1);
    glow.halo.material.color.copy(this.sunColor).lerp(this._sunWarm, lowSun * 0.5);
    glow.core.material.color.copy(this.sunColor);
    glow.halo.material.opacity = 0.42 * strength;
    glow.core.material.opacity = 0.55 * strength;
  }

  /** Smoothly blends per-sea-zone grading targets (neutral when disabled). Zero allocation. */
  _updateWebGrade(enabled, zone, dt) {
    const g = enabled ? WEB_ZONE_GRADE[zone?.id] : null;
    const k = 1 - Math.exp(-1.6 * Math.max(0, dt || 0));
    this._gradeExposure = lerp(this._gradeExposure, g ? g.exposure : 1, k);
    this._gradeTemp = lerp(this._gradeTemp, g ? g.temp : 0, k);
  }

  buildStars() {
    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.94);
      const r = 3400;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) + 40;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xdff0ff,
      size: 2.8,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    const points = new THREE.Points(geo, mat);
    points.renderOrder = -2;
    return points;
  }

  /**
   * VISUAL_P1-2: Fluffy Ghibli / Wind Waker cloud clusters ringing the upper sky.
   * Previously ~110 separate puff meshes; now ONE InstancedMesh (1 draw call) with a two-tone
   * lit cloud ShaderMaterial (warm lit tops, sky-blue / dusk-violet bellies, silver lining,
   * horizon dissolve and slow GPU drift).
   */
  buildClouds() {
    const group = new THREE.Group();
    this.cloudMat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      transparent: false,
      depthWrite: true,
      fog: false,
      uniforms: {
        uTime: STYLIZED_TIME,
        uLitColor: { value: new THREE.Color(0xffffff) },
        uShadeColor: { value: new THREE.Color(0xaed7fa) },
        uSunDir: { value: new THREE.Vector3(0.25, 0.52, -0.82).normalize() },
        uSunColor: { value: new THREE.Color(0xfff4d2) },
        uHorizonColor: { value: new THREE.Color(0xdff9ff) },
        uOpacity: { value: 0.94 },
        uDayFactor: { value: 1 },
      },
    });

    // Sculpted layered Ghibli / Wind-Waker cumulus banks (broad flat base + tall puffy crown, ZERO soap-bubble rows!)
    const matrices = [];
    const phases = [];
    const cluster = new THREE.Object3D();
    const puff = new THREE.Object3D();
    cluster.add(puff);
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2 + randRange(-0.14, 0.14);
      const radius = randRange(540, 1120);
      const y = randRange(165, 310);
      cluster.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
      cluster.rotation.set(0, 0, 0);
      cluster.lookAt(0, y, 0);
      const puffs = 5 + Math.floor(Math.random() * 3);
      const clusterPhase = Math.random();
      for (let p = 0; p < puffs; p++) {
        const u = (p / (puffs - 1)) * 2 - 1; // -1..1 across bank
        const arch = 1 - u * u;
        const s = randRange(22, 36) * (0.68 + arch * 0.52);
        puff.position.set(u * 58 + randRange(-8, 8), arch * 18 + randRange(-3, 5), randRange(-14, 14));
        puff.scale.set(s * randRange(1.15, 1.48), s * randRange(0.75, 1.05), s * randRange(0.85, 1.15));
        cluster.updateMatrixWorld(true);
        matrices.push(puff.matrixWorld.clone());
        phases.push(clusterPhase + p * 0.037);
      }
    }

    const puffGeo = new THREE.IcosahedronGeometry(1, 2);
    puffGeo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(new Float32Array(phases), 1));
    const inst = new THREE.InstancedMesh(puffGeo, this.cloudMat, matrices.length);
    matrices.forEach((m, idx) => inst.setMatrixAt(idx, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false; // sky-locked, always around the camera
    inst.renderOrder = -1;
    group.add(inst);
    this.cloudMesh = inst;
    return group;
  }

  setCenter(x, z) {
    this.sky.position.set(x, 0, z);
    this.stars.position.set(x, 0, z);
    this.clouds.position.set(x, 0, z);
  }

  /**
   * VISUAL_P0-3: Shadow camera follows the player / vessel.
   * halfExtent: ~42m on land (crisper), ~65m at sea (wider coverage).
   */
  updateShadowFocus(focusX, focusZ, halfExtent = 48, focusY = 0) {
    if (Number.isFinite(focusX) && Number.isFinite(focusZ)) {
      this._shadowFocus.set(focusX, Number.isFinite(focusY) ? focusY : 0, focusZ);
    }
    const ext = Math.max(8, Number(halfExtent) || 48);
    const cam = this.sunLight?.shadow?.camera;
    if (cam && Math.abs(cam.right - ext) > 0.01) {
      cam.left = -ext;
      cam.right = ext;
      cam.top = ext;
      cam.bottom = -ext;
      cam.updateProjectionMatrix();
    }
  }

  /** Places target + light around the focus, snapping the focus to whole shadow texels in light space. */
  _applyShadowFocus(dir) {
    const light = this.sunLight;
    const d = this._shadowDir.copy(dir).normalize();
    const cam = light.shadow?.camera;
    const mapSize = light.shadow?.mapSize?.x || 1024;
    const texel = cam ? (cam.right - cam.left) / mapSize : 0;
    const f = this._shadowFocus;
    if (texel > 0) {
      // Same basis the DirectionalLightShadow camera builds via lookAt(target) with up = +Y
      this._shadowUp.set(0, 1, 0);
      if (Math.abs(d.y) > 0.999) this._shadowUp.set(0, 0, 1);
      const right = this._shadowRight.crossVectors(this._shadowUp, d).normalize();
      const up = this._shadowUp.crossVectors(d, right).normalize();
      const r = Math.round(f.dot(right) / texel) * texel;
      const u = Math.round(f.dot(up) / texel) * texel;
      const fwd = f.dot(d);
      this._shadowSnapped.copy(right).multiplyScalar(r).addScaledVector(up, u).addScaledVector(d, fwd);
    } else {
      this._shadowSnapped.copy(f);
    }
    light.target.position.copy(this._shadowSnapped);
    light.target.updateMatrixWorld();
    light.position.copy(this._shadowSnapped).addScaledVector(d, 110);
  }

  update(hours, cloud, loc, forcedDayFactor = null, zone = null, dt = 1 / 60) {
    // Smoothly blend active sea-zone atmosphere (no boundary color popping, zero per-frame allocations)
    const atm = zone?.atmosphere;
    const zFog = zone?.fog || loc.fog;
    const blendK = this._zoneInitialized ? 1 - Math.exp(-3.7 * dt) : 1;
    this._zoneInitialized = true;
    this._zoneHemiSky.lerp(this._zoneTargetColor.setHex(atm?.hemiSky ?? 0xa4ebff), blendK);
    this._zoneHemiGnd.lerp(this._zoneTargetColor.setHex(atm?.hemiGnd ?? 0x4ca687), blendK);
    this._zoneSunTint.lerp(this._zoneTargetColor.setHex(atm?.sunTint ?? 0xfff8e6), blendK);
    this._zoneFogDay.lerp(this._zoneTargetColor.setHex(zFog?.day ?? loc.fog.day), blendK);
    this._zoneFogNight.lerp(this._zoneTargetColor.setHex(zFog?.night ?? 0x0e1f3a), blendK);
    this._zoneFogDensity = lerp(this._zoneFogDensity, zFog?.density ?? loc.fog.density, blendK);
    this._zoneExposure = lerp(this._zoneExposure, atm?.exposure ?? 1.08, blendK);
    const elevDeg = Math.sin(((hours - 6) / 12) * Math.PI) * 52;
    const isDay = hours >= 6 && hours < 19;

    const targetDay = forcedDayFactor !== null ? clamp(forcedDayFactor, 0, 1) : isDay ? 1 : 0;
    this.dayFactor = lerp(this.dayFactor, targetDay, 0.08);
    const df = this.dayFactor;

    // Sculptural Mediterranean 3/4 Southeast morning sunlight (~34 deg elevation):
    // casts crisp topographic relief shadows across valleys/cliffs AND paints golden sun-glitter over the southern sea!
    const sunElev = degToRad(forcedDayFactor !== null ? 34 : 22 + Math.sin(clamp((hours - 7) / 10.5, 0, 1) * Math.PI) * 30);
    const sunAz = degToRad(forcedDayFactor !== null ? 146 : 128 + clamp((hours - 7) / 10.5, 0, 1) * 76);
    this.sunDir.set(
      Math.sin(sunAz) * Math.cos(sunElev),
      Math.sin(sunElev),
      -Math.cos(sunAz) * Math.cos(sunElev)
    ).normalize();

    // Position the Full Moon prominently over the forward deep-sea horizon as the sea darkens (Zones 3 & 4)!
    const moonElev = degToRad(26);
    const moonAz = degToRad(14);
    this.moonDir.set(
      Math.sin(moonAz) * Math.cos(moonElev),
      Math.sin(moonElev),
      -Math.cos(moonAz) * Math.cos(moonElev)
    ).normalize();

    // Subtle atmospheric twilight warmth right at the transition between bright Coral Sea and dark Storm Sea
    const horizonWarmth = forcedDayFactor !== null
      ? Math.sin(df * Math.PI) * 0.45
      : clamp(1 - Math.abs(elevDeg) / 22, 0, 1) * df;

    // Update painterly sky colors
    const u = this.skyMat.uniforms;
    u.uSunDir.value.copy(this.sunDir);
    u.uMoonDir.value.copy(this.moonDir);
    u.uDayFactor.value = df;
    u.uTopColor.value.copy(this._topNight).lerp(this._topDay, df);
    u.uMidColor.value.copy(this._midNight).lerp(this._midDay, df);
    u.uHorizonColor.value.copy(this._horNight).lerp(this._horDay, df);
    u.uHorizonColor.value.lerp(this._horDusk, horizonWarmth * 0.55);
    if (cloud > 0.01) {
      u.uTopColor.value.lerp(this._fogMix, cloud * 0.28);
      u.uMidColor.value.lerp(this._fogMix, cloud * 0.35);
    }

    // Drifting clouds: two-tone lit tint (warm tops, sky-blue / dusk-violet bellies) + gentle rotation
    this.clouds.rotation.y += 0.00018;
    const cu = this.cloudMat.uniforms;
    this._tmpColor.copy(this._cloudNight).lerp(this._cloudDay, df);
    this._tmpColor.lerp(this._cloudDusk, horizonWarmth * 0.55);
    cu.uLitColor.value.copy(this._tmpColor);
    cu.uShadeColor.value.copy(this._cloudShadeNight).lerp(this._cloudShadeDay, df);
    cu.uShadeColor.value.lerp(this._cloudShadeDusk, horizonWarmth * 0.6);
    cu.uOpacity.value = lerp(0.55, 0.96, clamp(0.45 + cloud * 0.55, 0, 1)) * lerp(0.45, 1.0, df);
    cu.uDayFactor.value = df;
    if (cu.uHorizonColor) cu.uHorizonColor.value.copy(u.uHorizonColor.value);
    u.uCloudiness.value = clamp(cloud, 0, 1);

    // Directional sun/moon light: crisp creamy Zelda sunshine (never gloomy or over-orange!)
    if (df > 0.5) {
      this.sunColor.copy(this._sunWhite).lerp(this._zoneSunTint, 0.45).lerp(this._sunWarm, clamp(horizonWarmth * 0.55 + 0.08, 0, 0.55));
      this.sunLight.color.copy(this.sunColor);
      this.sunLight.intensity = lerp(0.65, 1.98, df) * (1 - cloud * 0.22);
      this._applyShadowFocus(this.sunDir);
    } else {
      this.sunColor.copy(this._moonBlue).lerp(this._zoneSunTint, 0.25);
      this.sunLight.color.copy(this.sunColor);
      this.sunLight.intensity = 0.72 * (1 - cloud * 0.2);
      this._applyShadowFocus(this.moonDir);
    }
    // VISUAL_P2-3: Web high — per-sea-zone colour temperature (warm shallows / cool storm & abyss)
    const webHigh = this.isWebHighAtmosphere();
    this._updateWebGrade(webHigh, zone, dt);
    if (Math.abs(this._gradeTemp) > 0.002) {
      const tempAmt = Math.min(0.3, Math.abs(this._gradeTemp) * 0.3);
      this.sunColor.lerp(this._gradeTemp > 0 ? this._gradeWarm : this._gradeCool, tempAmt);
      this.sunLight.color.copy(this.sunColor);
    }
    u.uSunColor.value.copy(this.sunColor);
    const lightDir = df > 0.5 ? this.sunDir : this.moonDir;
    this._lightDir = lightDir;
    this.cloudMat.uniforms.uSunDir.value.copy(lightDir);
    this.cloudMat.uniforms.uSunColor.value.copy(this.sunColor);

    // VISUAL_P1-1: drive the unified stylized lighting + dim the baked sky IBL at night
    tickStylizedTime(dt);
    updateStylizedLighting(lightDir, df);
    if (this.scene.environment && "environmentIntensity" in this.scene) {
      const base = this.scene.userData.envBaseIntensity ?? 0.5;
      this.scene.environmentIntensity = base * lerp(0.22, 1.0, df) * (1 - cloud * 0.2);
    }

    // Hemisphere & ambient fill: airy sky-blue zenith + lush meadow-green ground bounce (Zelda BotW clarity!)
    this.hemiLight.color.copy(this._hemiSkyNight).lerp(this._zoneHemiSky, df).lerp(this._tmpColor.setHex(0xa8e6ff), 0.35 * df);
    this.hemiLight.groundColor.copy(this._hemiGndNight).lerp(this._zoneHemiGnd, df).lerp(this._tmpColor.setHex(0x6fb86e), 0.45 * df);
    this.hemiLight.intensity = lerp(0.45, 0.96, df) * (1 - cloud * 0.14);
    if (Math.abs(this._gradeTemp) > 0.002) {
      this.hemiLight.color.lerp(this._gradeTemp > 0 ? this._gradeHemiWarm : this._gradeHemiCool, Math.min(0.14, Math.abs(this._gradeTemp) * 0.14) * df);
    }
    this.ambient.color.setHex(df > 0.5 ? 0xd2edff : 0x2a3b5e);
    this.ambient.intensity = lerp(0.18, 0.36, df);

    // Fog: smoothly blended per sea zone + day/night + weather
    this._fogDay.copy(this._zoneFogDay);
    this._fogNight.copy(this._zoneFogNight);
    this._fogMix.copy(this._fogNight).lerp(this._fogDay, df);
    if (df > 0.5) this._fogMix.lerp(this._duskTint, horizonWarmth * 0.35);
    this.scene.fog.color.copy(this._fogMix);
    this.scene.fog.density = this._zoneFogDensity * lerp(2.0, 1.0, df) * (1 + cloud * 0.2);

    this.renderer.toneMappingExposure = lerp(0.92, this._zoneExposure, df) * this._gradeExposure;
    this.stars.material.opacity = (1 - df) * (1 - cloud * 0.7) * 0.98;
    this._updateSunGlow(webHigh, df, cloud);

    // Sync water specular reflections to active Sun or Full Moon!
    this.water.setDayFactor?.(df);
    this.water.setSun(df > 0.5 ? this.sunDir : this.moonDir, this.sunColor);
  }
}
