// Painterly Zelda (Breath of the Wild / Ghibli) Sky Dome + Drifting Fluffy Toon Clouds
// + Sun disc, stars, and warm/crisp day-night lighting rig.

import * as THREE from "three";
import { lerp, clamp, smoothstep01, degToRad, randRange } from "../utils/utils.js";
import { getOilSunlitSkyTexture } from "./painterlyStyle.js";

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform sampler2D uSkyMap;
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uMoonDir;
  uniform float uDayFactor;
  uniform float uTime;

  varying vec3 vWorldDir;

  void main() {
    vec3 d = normalize(vWorldDir);
    // Exact Starry Pilgrimage equirectangular panoramic Van Gogh Starry Night sky dome!
    float lon = atan(d.x, -d.z);
    float u = fract(lon / 6.2831853 + 0.5 + 0.14);
    float elev = asin(clamp(d.y, -0.2, 1.0));
    float v = clamp(elev / 1.44, 0.0, 0.985);

    vec2 swirlOff = vec2(
      sin(v * 7.5 + uTime * 0.12) * 0.0032,
      cos(u * 12.566 - uTime * 0.10) * 0.0022
    ) * smoothstep(0.05, 0.45, v);

    vec3 skyCol = texture2D(uSkyMap, vec2(fract(u + swirlOff.x), clamp(v + swirlOff.y, 0.01, 0.99))).rgb;

    // Twinkling golden Van Gogh starry highlights
    float goldMask = smoothstep(0.54, 0.90, skyCol.r * 0.65 + skyCol.g * 0.35 - skyCol.b * 0.45);
    float twinkle = 0.92 + 0.18 * sin(uTime * 2.1 + u * 47.0 + v * 31.0);
    skyCol += vec3(0.40, 0.28, 0.08) * goldMask * twinkle;

    // Radiant golden moon halo
    vec3 mDir = normalize(uMoonDir);
    float moonDot = max(0.0, dot(d, mDir));
    float moonHalo = pow(moonDot, 14.0) * 0.34 + pow(moonDot, 84.0) * 0.52;
    skyCol += vec3(1.0, 0.84, 0.40) * moonHalo;

    // Bright sunlit azure sky horizon blend (eliminates any horizon seam)
    float horizonMist = 1.0 - smoothstep(0.0, 0.18, d.y);
    vec3 mistCol = vec3(0.54, 0.84, 0.96);
    vec3 finalCol = mix(skyCol * 1.08, mistCol, smoothstep(0.0, 1.0, horizonMist));

    gl_FragColor = vec4(finalCol, 1.0);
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
        uSkyMap: { value: getOilSunlitSkyTexture() },
        uTopColor: { value: new THREE.Color(0x2d8be8) },
        uMidColor: { value: new THREE.Color(0x6ec7f7) },
        uHorizonColor: { value: new THREE.Color(0xcff6f5) },
        uSunDir: { value: new THREE.Vector3(0.25, 0.52, -0.82).normalize() },
        uSunColor: { value: new THREE.Color(0xfff4d2) },
        uMoonDir: { value: new THREE.Vector3(-0.22, 0.44, -0.87).normalize() },
        uDayFactor: { value: 1 },
        uTime: { value: 0 },
      },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 20), this.skyMat);
    this.sky.renderOrder = -3;
    scene.add(this.sky);

    this.sunDir = new THREE.Vector3(0.25, 0.52, -0.82).normalize();
    this.moonDir = new THREE.Vector3(-0.22, 0.44, -0.87).normalize();
    this.sunColor = new THREE.Color(0xffffff);
    this.dayFactor = 1;

    this.stars = this.buildStars();
    scene.add(this.stars);

    this.clouds = this.buildClouds();
    // Hide flat low-poly white cartoon clouds so the real Van Gogh Starry Night sky dome shines cleanly
    this.clouds.visible = false;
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

    this._topDay = new THREE.Color(0x2783e6);
    this._topNight = new THREE.Color(0x09132b);
    this._midDay = new THREE.Color(0x6dc7f7);
    this._midNight = new THREE.Color(0x13244a);
    this._horDay = new THREE.Color(0xcbf4f2);
    this._horDusk = new THREE.Color(0xffba78);
    this._horNight = new THREE.Color(0x1b3054);
    this._cloudDay = new THREE.Color(0xfffcf5);
    this._cloudDusk = new THREE.Color(0xffd2a6);
    this._cloudNight = new THREE.Color(0x2d4368);
    this._tmpColor = new THREE.Color();
  }

  buildStars() {
    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.94);
      const r = 2000;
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

  /** Fluffy Ghibli / Wind Waker style puffy cloud clusters ringing the upper sky. */
  buildClouds() {
    const group = new THREE.Group();
    this.cloudMat = new THREE.MeshBasicMaterial({
      color: 0xfffcf5,
      transparent: true,
      opacity: 0.88,
      fog: false,
    });
    const puffGeo = new THREE.IcosahedronGeometry(1, 1);

    for (let i = 0; i < 24; i++) {
      const cluster = new THREE.Group();
      const angle = (i / 24) * Math.PI * 2 + randRange(-0.12, 0.12);
      const radius = randRange(420, 980);
      const y = randRange(135, 290);
      cluster.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
      cluster.lookAt(0, y, 0);

      const puffs = 3 + Math.floor(Math.random() * 4);
      for (let p = 0; p < puffs; p++) {
        const s = randRange(18, 42);
        const m = new THREE.Mesh(puffGeo, this.cloudMat);
        m.position.set((p - (puffs - 1) / 2) * s * 0.85, randRange(-6, 12), randRange(-10, 10));
        m.scale.set(s * randRange(1.1, 1.6), s * randRange(0.55, 0.85), s * randRange(0.7, 1.0));
        cluster.add(m);
      }
      group.add(cluster);
    }
    return group;
  }

  setCenter(x, z) {
    this.sky.position.set(x, 0, z);
    this.stars.position.set(x, 0, z);
    this.clouds.position.set(x, 0, z);
  }

  update(hours, cloud, loc, forcedDayFactor = null, zone = null, dt = 1 / 60) {
    // Smoothly blend active sea-zone atmosphere (no boundary color popping, zero per-frame allocations)
    const atm = zone?.atmosphere;
    const zFog = zone?.fog || loc.fog;
    const blendK = this._zoneInitialized ? 1 - Math.exp(-3.7 * dt) : 1;
    this._zoneInitialized = true;
    // ART_LIGHTING_CONFIG unified cool-blue fill & lifted bounce
    this._zoneHemiSky.lerp(this._zoneTargetColor.setHex(0x789bcb), blendK);
    this._zoneHemiGnd.lerp(this._zoneTargetColor.setHex(0x344d78), blendK);
    this._zoneSunTint.lerp(this._zoneTargetColor.setHex(0xb5d1f3), blendK);
    // Bright sunlit daytime azure atmosphere
    this._zoneFogDay.lerp(this._zoneTargetColor.setHex(0x8ad9f5), blendK);
    this._zoneFogNight.lerp(this._zoneTargetColor.setHex(zFog?.night ?? 0x0e1f3a), blendK);
    this._zoneFogDensity = lerp(this._zoneFogDensity, zFog?.density ?? loc.fog.density, blendK);
    this._zoneExposure = lerp(this._zoneExposure, atm?.exposure ?? 1.08, blendK);
    const elevDeg = Math.sin(((hours - 6) / 12) * Math.PI) * 52;
    const isDay = hours >= 6 && hours < 19;

    const targetDay = forcedDayFactor !== null ? clamp(forcedDayFactor, 0, 1) : isDay ? 1 : 0;
    this.dayFactor = lerp(this.dayFactor, targetDay, 0.08);
    const df = this.dayFactor;

    // Position the Sun high & radiant over the forward ocean in the bright daytime zones (Zones 1 & 2)
    const sunElev = degToRad(forcedDayFactor !== null ? 36 : 20 + Math.sin(clamp((hours - 7) / 10.5, 0, 1) * Math.PI) * 28);
    const sunAz = degToRad(forcedDayFactor !== null ? -14 : -38 + clamp((hours - 7) / 10.5, 0, 1) * 76);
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
    u.uTime.value += dt;
    u.uTopColor.value.copy(this._topNight).lerp(this._topDay, df);
    u.uMidColor.value.copy(this._midNight).lerp(this._midDay, df);
    u.uHorizonColor.value.copy(this._horNight).lerp(this._horDay, df);
    u.uHorizonColor.value.lerp(this._horDusk, horizonWarmth * 0.55);
    if (cloud > 0.01) {
      u.uTopColor.value.lerp(this._fogMix, cloud * 0.28);
      u.uMidColor.value.lerp(this._fogMix, cloud * 0.35);
    }

    // Drifting clouds tint + gentle rotation
    this.clouds.rotation.y += 0.00018;
    this._tmpColor.copy(this._cloudNight).lerp(this._cloudDay, df);
    this._tmpColor.lerp(this._cloudDusk, horizonWarmth * 0.55);
    this.cloudMat.color.copy(this._tmpColor);
    this.cloudMat.opacity = lerp(0.55, 0.92, clamp(0.45 + cloud * 0.55, 0, 1)) * lerp(0.45, 1.0, df);

    // Directional sun/moon light blended with sea-zone warm/cool tint
    if (df > 0.5) {
      this.sunColor.copy(this._sunWhite).lerp(this._zoneSunTint, 0.55).lerp(this._sunWarm, horizonWarmth);
      this.sunLight.color.copy(this.sunColor);
      this.sunLight.intensity = lerp(0.45, 2.35, df) * (1 - cloud * 0.25);
      this.sunLight.position.copy(this.sunDir).multiplyScalar(120);
    } else {
      this.sunColor.copy(this._moonBlue).lerp(this._zoneSunTint, 0.25);
      this.sunLight.color.copy(this.sunColor);
      this.sunLight.intensity = 0.72 * (1 - cloud * 0.2);
      this.sunLight.position.copy(this.moonDir).multiplyScalar(120);
    }
    u.uSunColor.value.copy(this.sunColor);

    // Hemisphere light synthesizes day/night + active sea-zone cool/warm contrast
    this.hemiLight.color.copy(this._hemiSkyNight).lerp(this._zoneHemiSky, df);
    this.hemiLight.groundColor.copy(this._hemiGndNight).lerp(this._zoneHemiGnd, df);
    this.hemiLight.intensity = lerp(0.52, 1.02, df) * (1 - cloud * 0.15);
    this.ambient.intensity = lerp(0.22, 0.3, df);

    // Fog: smoothly blended per sea zone + day/night + weather
    this._fogDay.copy(this._zoneFogDay);
    this._fogNight.copy(this._zoneFogNight);
    this._fogMix.copy(this._fogNight).lerp(this._fogDay, df);
    if (df > 0.5) this._fogMix.lerp(this._duskTint, horizonWarmth * 0.35);
    this.scene.fog.color.copy(this._fogMix);
    this.scene.fog.density = this._zoneFogDensity * lerp(2.0, 1.0, df) * (1 + cloud * 0.2);

    this.renderer.toneMappingExposure = lerp(0.92, this._zoneExposure, df);
    this.stars.material.opacity = (1 - df) * (1 - cloud * 0.7) * 0.98;

    // Sync water specular reflections to active Sun or Full Moon!
    this.water.setDayFactor?.(df);
    this.water.setSun(df > 0.5 ? this.sunDir : this.moonDir, this.sunColor);
  }
}
