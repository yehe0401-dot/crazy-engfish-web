// VAN_GOGH_ART_REFINEMENT_V3 — Stage A & C:
// Segmented 3D Curved Blade Clumps (sampleBlade), Continuous Spatial Flow Direction Field,
// Low-Frequency Color-Block Palette (silver-blue / cobalt / ocean-blue / moon-white),
// 3-Layer Ground Cover (L0 oil ground + L1 short grass + L2 5-segment curved clumps),
// and CYPRESS_PALETTE Unified Van Gogh Cypresses. Zero alpha-card spikes, 100% InstancedMesh!

import * as THREE from "three";
import { SAFE_ZONES } from "../data/vesselData.js";
import {
  getSunlitIslandHeight,
  getSunlitPathDist,
  getSunlitPathCenterX,
  getSunlitIslandNormDist,
} from "./sunlitOilIsland.js";
import { getOilBrushTexture, getOilCypressFrondTexture } from "./painterlyStyle.js";

// Character actual world height reference (Pilgrim rig ~2.25m)
const CHARACTER_HEIGHT_H = 2.25;

export const ART_GRASS_CONFIG = Object.freeze({
  heightScale: 0.55,
  widthScale: 0.40,
  heightRatioMin: 0.08,
  heightRatioMax: 0.28,
  heroGrassHeightMin: 0.28,
  heroGrassHeightMax: 0.45,
  bladeWidthHeightRatio: 0.045,
  bladeSegments: 5,
  bladesPerClump: 9,
  bendMin: 0.12,
  bendMax: 0.38,
  directionCoherence: 0.85,
  localAngleVariance: 0.35,
  windStrength: 0.12,
  windSpeed: 0.65,
});

export const GRASS_PALETTE = Object.freeze({
  deepBlue: "#294D80",
  cobaltBlue: "#416FA7",
  oceanBlue: "#6495BF",
  silverBlue: "#9DBDD3",
  moonWhite: "#E4E3CE",
  warmWhite: "#F2E4BC",
});

export const GRASS_COLOR_WEIGHT = Object.freeze({
  deepBlue: 0.10,
  cobaltBlue: 0.25,
  oceanBlue: 0.25,
  silverBlue: 0.20,
  moonWhite: 0.15,
  warmWhite: 0.05,
});

export const GRASS_MATERIAL_CONFIG = Object.freeze({
  roughness: 0.92,
  metalness: 0.0,
  specularStrength: 0.12,
  translucencyStrength: 0.18,
  brushVariation: 0.10,
});

export const GROUND_COVER_CONFIG = Object.freeze({
  baseBrushTexture: true,
  shortGrassCoverage: true,
  geometryGrassCoverage: true,
  shortGrassHeightRatio: 0.065,
  bareGroundTarget: 0.08,
});

export const CYPRESS_PALETTE = Object.freeze({
  shadow: "#183747",
  middle: "#315D68",
  highlight: "#70959D",
});

export const GRASS_LOD = Object.freeze([
  Object.freeze({ maxDistance: 18, bladeSegments: 5, densityFactor: 1.0 }),
  Object.freeze({ maxDistance: 55, bladeSegments: 2, densityFactor: 0.45 }),
  Object.freeze({ maxDistance: 135, bladeSegments: 1, densityFactor: 0.15 }),
]);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2D(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x, z, octaves = 3) {
  let v = 0, amp = 0.5, freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    v += amp * noise2D(x * freq, z * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

export function getGrassDirection(x, z, random01) {
  const flow = noise2D(x * 0.035, z * 0.035);
  const baseAngle = flow * Math.PI * 2.0;
  const localVariation = (random01 - 0.5) * (ART_GRASS_CONFIG.localAngleVariance * 2.0);
  return baseAngle + localVariation;
}

export function sampleBlade(t, height, width, bend) {
  const y = t * height;
  const x = bend * height * t * t;
  const halfWidth = width * 0.5 * Math.pow(Math.max(0, 1.0 - t), 0.85);
  return {
    left: [x - halfWidth, y, 0],
    right: [x + halfWidth, y, 0],
  };
}

/**
 * Builds a real 3D segmented curved grass clump BufferGeometry (bladesPerClump x bladeSegments)
 * with graceful tapering tips, coherent lean direction, slight twist & smooth vertex normals.
 */
function createSegmentedClumpGeometry(bladesPerClump = 9, segments = 5, widthBoost = 1.0, seed = 404) {
  const rng = mulberry32(seed);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vOffset = 0;

  for (let b = 0; b < bladesPerClump; b++) {
    const hRel = 0.72 + rng() * 0.42;
    const wRel = Math.max(0.055, ART_GRASS_CONFIG.bladeWidthHeightRatio * 1.45 * widthBoost) * (0.85 + rng() * 0.30);
    const bend = ART_GRASS_CONFIG.bendMin + rng() * (ART_GRASS_CONFIG.bendMax - ART_GRASS_CONFIG.bendMin);
    // Coherent primary flow (+X) with small organic fan spread (NO radial spiky balls!)
    const yaw = (rng() - 0.5) * 0.65;
    const twist = (rng() - 0.5) * 0.32;
    const ox = (rng() - 0.5) * 0.34;
    const oz = (rng() - 0.5) * 0.34;

    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);

    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const sample = sampleBlade(t, hRel, wRel, bend);
      const tw = twist * t;
      const cosT = Math.cos(tw), sinT = Math.sin(tw);

      // Smooth upward-biased normal (prevents harsh metallic glare on thin blades)
      const nLocalX = -Math.min(0.65, bend * t * 1.1);
      const nLocalY = 0.88;
      const nLocalZ = 0.35;
      const nLen = Math.hypot(nLocalX, nLocalY, nLocalZ);
      const nx = (nLocalX * cosY - nLocalZ * sinY) / nLen;
      const ny = nLocalY / nLen;
      const nz = (nLocalX * sinY + nLocalZ * cosY) / nLen;

      for (const side of [sample.left, sample.right]) {
        const lx = side[0];
        const ly = side[1];
        const lz = (side === sample.left ? -1 : 1) * (wRel * 0.5 * sinT);
        const rx = lx * cosY - lz * sinY + ox;
        const rz = lx * sinY + lz * cosY + oz;
        positions.push(rx, ly, rz);
        normals.push(nx, ny, nz);
        uvs.push(side === sample.left ? 0 : 1, t);
      }
    }

    for (let s = 0; s < segments; s++) {
      const r0 = vOffset + s * 2;
      const r1 = r0 + 2;
      indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
    }
    vOffset += (segments + 1) * 2;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

// Low-frequency spatial noise color selector strictly obeying GRASS_COLOR_WEIGHT
const PALETTE_STOPS = [
  { threshold: 0.10, base: new THREE.Color(GRASS_PALETTE.deepBlue), tip: new THREE.Color(GRASS_PALETTE.cobaltBlue) },
  { threshold: 0.35, base: new THREE.Color(GRASS_PALETTE.cobaltBlue), tip: new THREE.Color(GRASS_PALETTE.oceanBlue) },
  { threshold: 0.60, base: new THREE.Color(GRASS_PALETTE.oceanBlue), tip: new THREE.Color(GRASS_PALETTE.silverBlue) },
  { threshold: 0.80, base: new THREE.Color(GRASS_PALETTE.silverBlue), tip: new THREE.Color(GRASS_PALETTE.moonWhite) },
  { threshold: 0.95, base: new THREE.Color(GRASS_PALETTE.silverBlue), tip: new THREE.Color(GRASS_PALETTE.moonWhite) },
  { threshold: 1.01, base: new THREE.Color(GRASS_PALETTE.moonWhite), tip: new THREE.Color(GRASS_PALETTE.warmWhite) },
];

function sampleColorBlock(x, z, nearPath, outBase, outTip) {
  // Smooth low-frequency Van Gogh color patches (zero salt-and-pepper noise!)
  let v = fbm2D(x * 0.042 + 4.3, z * 0.042 - 7.1, 3);
  // Gently lift luminance along the winding stone path & crests
  if (nearPath) v = Math.min(0.99, v + 0.16);
  // Stretch distribution smoothly across [0, 1]
  v = Math.max(0, Math.min(0.999, (v - 0.18) / 0.64));
  for (let i = 0; i < PALETTE_STOPS.length; i++) {
    if (v <= PALETTE_STOPS[i].threshold) {
      outBase.copy(PALETTE_STOPS[i].base);
      outTip.copy(PALETTE_STOPS[i].tip);
      return;
    }
  }
  outBase.copy(PALETTE_STOPS[2].base);
  outTip.copy(PALETTE_STOPS[2].tip);
}

function createCurvedFrondGeo() {
  const g = new THREE.PlaneGeometry(1.0, 1.0, 2, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i) + 0.5;
    const cupZ = (0.25 - x * x) * 0.35 + Math.sin(y * Math.PI) * 0.14;
    p.setXYZ(i, x * (1.0 - y * 0.22), y, cupZ);
  }
  g.computeVertexNormals();
  return g;
}

export class PainterlyIslandFoliage {
  constructor(scene, quality = "high") {
    this.scene = scene;
    this.quality = quality;
    this.group = new THREE.Group();
    this.group.name = "painterly_island_foliage";
    this.scene?.add?.(this.group);

    this.uniforms = {
      uTime: { value: 0 },
      uDayFactor: { value: 1.0 },
      uSunDir: { value: new THREE.Vector3(0.46, 0.56, -0.69).normalize() },
      uCamPos: { value: new THREE.Vector3() },
      uFogColor: { value: new THREE.Color(0x8ad9f5) },
      uFogDensity: { value: 0.0014 },
      uStaffPos: { value: new THREE.Vector3(0, -999, 0) },
    };

    this.islandGroups = [];

    // Real 3D segmented curved grass clump geometries (L2 high-detail 5-seg, L1 short coverage 2-seg)
    this._clumpGeoL2 = createSegmentedClumpGeometry(ART_GRASS_CONFIG.bladesPerClump, ART_GRASS_CONFIG.bladeSegments, 1.0, 404);
    this._clumpGeoL1 = createSegmentedClumpGeometry(7, 2, 1.85, 707);

    this._baseFrondGeo = createCurvedFrondGeo();
    this._trunkGeo = new THREE.CylinderGeometry(0.11, 0.28, 1.0, 6);
    this._trunkGeo.translate(0, 0.5, 0);

    const corePts = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const r = Math.sin(Math.pow(u, 0.62) * Math.PI) * 0.58 * (1 - 0.35 * u);
      corePts.push(new THREE.Vector2(Math.max(0.02, r), u));
    }
    this._coreGeo = new THREE.LatheGeometry(corePts, 8);

    this._cypressBarkMat = new THREE.MeshLambertMaterial({
      map: getOilBrushTexture("wood", [2, 4]),
      color: 0x3b4f5e,
    });
    this._cypressCoreMat = new THREE.MeshLambertMaterial({
      map: getOilBrushTexture("foliage", [2, 2]),
      color: new THREE.Color(CYPRESS_PALETTE.shadow),
    });

    this._cypressFrondMat = this._createCypressFrondMaterial();
    this._grassMatL2 = this._createSegmentedGrassMaterial(135.0, 175.0);
    this._grassMatL1 = this._createSegmentedGrassMaterial(95.0, 140.0);

    this._buildOriginalIslands();
  }

  _createSegmentedGrassMaterial(fadeStart, fadeEnd) {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uTime: this.uniforms.uTime,
        uSunDir: this.uniforms.uSunDir,
        uCamPos: this.uniforms.uCamPos,
        uFogColor: this.uniforms.uFogColor,
        uFogDensity: this.uniforms.uFogDensity,
        uStaffPos: this.uniforms.uStaffPos,
        uWindStrength: { value: ART_GRASS_CONFIG.windStrength },
        uWindSpeed: { value: ART_GRASS_CONFIG.windSpeed },
        uFadeStart: { value: fadeStart },
        uFadeEnd: { value: fadeEnd },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aBaseColor;
        attribute vec3 aTipColor;
        attribute vec2 aPhase;
        uniform float uTime;
        uniform vec3 uCamPos;
        uniform float uWindStrength;
        uniform float uWindSpeed;
        uniform float uFadeStart;
        uniform float uFadeEnd;

        varying vec3 vBaseColor;
        varying vec3 vTipColor;
        varying float vBladeH;
        varying float vBladeU;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        varying float vWave;

        void main() {
          vBaseColor = aBaseColor;
          vTipColor = aTipColor;
          vBladeH = uv.y;
          vBladeU = uv.x;

          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vec4 worldOrigin = modelMatrix * vec4(instOrigin, 1.0);
          float dCam = length(worldOrigin.xz - uCamPos.xz);
          float vis = 1.0 - smoothstep(uFadeStart, uFadeEnd, dCam);

          vec4 wp = modelMatrix * instanceMatrix * vec4(position * vis, 1.0);
          float phase = worldOrigin.x * 0.14 + worldOrigin.z * 0.10 - uTime * (uWindSpeed * 2.2) + aPhase.x;
          float wave = sin(phase) * 0.65 + sin(phase * 0.45 + worldOrigin.z * 0.08) * 0.35;
          float bend = uv.y * uv.y * uWindStrength * 2.4 * vis;

          wp.x += (0.18 + wave * 0.55) * bend;
          wp.z += (-0.10 + wave * 0.28) * bend;

          vWorldPos = wp.xyz;
          vWorldNorm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vWave = wave * 0.5 + 0.5;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uStaffPos;

        varying vec3 vBaseColor;
        varying vec3 vTipColor;
        varying float vBladeH;
        varying float vBladeU;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        varying float vWave;

        void main() {
          // Exact spec root-to-tip local height gradient: mix(baseColor * 0.65, tipColor, pow(bladeHeight01, 0.8))
          vec3 bladeColor = mix(vBaseColor * 0.65, vTipColor, pow(clamp(vBladeH, 0.0, 1.0), 0.8));

          // Matte longitudinal oil-brush variation (zero metallic/plastic glare!)
          float brush = sin(vBladeU * 6.2831 + vBladeH * 3.0) * 0.05 + sin(vWorldPos.x * 1.4 + vWorldPos.z * 1.1) * 0.05;
          bladeColor *= (1.0 + brush);

          // Soft directional diffuse + subtle backlight translucency (0.18) + lifted cool shadow floor
          vec3 n = normalize(vWorldNorm);
          if (!gl_FrontFacing) n = -n;
          vec3 lDir = normalize(uSunDir);
          vec3 vDir = normalize(cameraPosition - vWorldPos);
          float ndl = dot(n, lDir) * 0.5 + 0.5;
          float diffuse = mix(0.62, 1.12, smoothstep(0.10, 0.90, ndl));
          float translucency = pow(max(0.0, dot(vDir, -lDir)), 2.4) * 0.18 * vBladeH;
          vec3 col = bladeColor * (diffuse + translucency);

          // Controlled local warm golden kiss ONLY right next to the Pilgrim's staff (CHARACTER_LIGHT_CONFIG)
          float staffDist = length(vWorldPos - uStaffPos);
          float staffAtten = 1.0 / (1.0 + 0.32 * staffDist * staffDist);
          col += vec3(0.95, 0.72, 0.24) * staffAtten * (0.25 + 0.75 * vBladeH) * 0.26;

          // Distance fog
          float camDist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }

  _createCypressFrondMaterial() {
    const cShadow = new THREE.Color(CYPRESS_PALETTE.shadow);
    const cMid = new THREE.Color(CYPRESS_PALETTE.middle);
    const cHigh = new THREE.Color(CYPRESS_PALETTE.highlight);

    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: getOilCypressFrondTexture() },
        uTime: this.uniforms.uTime,
        uSunDir: this.uniforms.uSunDir,
        uFogColor: this.uniforms.uFogColor,
        uFogDensity: this.uniforms.uFogDensity,
        uColShadow: { value: cShadow },
        uColMid: { value: cMid },
        uColHigh: { value: cHigh },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          float tip = uv.y * uv.y;
          float sway = sin(uTime * 1.15 + wp.x * 0.35 + wp.z * 0.28 + wp.y * 0.35);
          wp.x += sway * 0.10 * tip;
          wp.z += cos(uTime * 0.92 + wp.z * 0.30) * 0.06 * tip;
          vWorldPos = wp.xyz;
          vWorldNorm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uColShadow;
        uniform vec3 uColMid;
        uniform vec3 uColHigh;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.42) discard;

          // Stage C CYPRESS_PALETTE unification: lifted teal-indigo shadow (#183747), mid (#315D68), low-sat highlight (#70959D)
          float texLum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
          vec3 n = normalize(vWorldNorm);
          if (!gl_FrontFacing) n = -n;
          vec3 vDir = normalize(cameraPosition - vWorldPos);
          float ndl = dot(n, normalize(uSunDir)) * 0.5 + 0.5;
          float tone = clamp(texLum * 0.65 + ndl * 0.55 + vUv.y * 0.18 - 0.12, 0.0, 1.0);

          vec3 col = mix(uColShadow, uColMid, smoothstep(0.0, 0.55, tone));
          col = mix(col, uColHigh, smoothstep(0.50, 1.0, tone));

          // Soft low-saturation cool moonlight rim (never pure black shadows, never garish neon!)
          float rim = pow(1.0 - max(0.0, dot(n, vDir)), 2.2);
          col += uColHigh * rim * (0.25 + 0.55 * vUv.y) * 0.32;

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }

  _buildInstancedCypresses(parent, specs, isSunlight, islandR, seedBase) {
    const frondsPerTree = this.quality === "low" ? 26 : 40;
    const validTrees = [];
    for (let i = 0; i < specs.length; i++) {
      const [lx, lz, ch, cr] = specs[i];
      let ly = 1.2;
      if (isSunlight) {
        ly = getSunlitIslandHeight(lx, lz);
        if (!Number.isFinite(ly) || ly < 0.8) continue;
      } else {
        ly = 0.85 + Math.max(0, 1 - Math.hypot(lx, lz) / islandR) * 1.35;
      }
      validTrees.push([lx, ly - 0.28, lz, ch, cr, seedBase + i * 17]);
    }
    if (!validTrees.length) return;

    const totalTrees = validTrees.length;
    const totalFronds = totalTrees * (frondsPerTree + 3);
    const trunkInst = new THREE.InstancedMesh(this._trunkGeo, this._cypressBarkMat, totalTrees);
    const coreInst = new THREE.InstancedMesh(this._coreGeo, this._cypressCoreMat, totalTrees);
    const frondInst = new THREE.InstancedMesh(this._baseFrondGeo, this._cypressFrondMat, totalFronds);
    trunkInst.frustumCulled = false;
    coreInst.frustumCulled = false;
    frondInst.frustumCulled = false;

    const dummy = new THREE.Object3D();
    let fIdx = 0;

    for (let ti = 0; ti < totalTrees; ti++) {
      const [tx, ty, tz, height, radScale, seed] = validTrees[ti];
      const rng = mulberry32(seed);

      dummy.position.set(tx, ty, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(radScale, height * 0.70, radScale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(ti, dummy.matrix);

      dummy.position.set(tx, ty + height * 0.15, tz);
      dummy.scale.set(radScale, height * 0.84, radScale);
      dummy.updateMatrix();
      coreInst.setMatrixAt(ti, dummy.matrix);

      for (let i = 0; i < frondsPerTree; i++) {
        const t = i / (frondsPerTree - 1);
        const ang = i * 2.39996 + rng() * 0.35;
        const env = Math.sin(Math.pow(t, 0.58) * Math.PI * 0.96) * (1.08 - 0.42 * t);
        const radOut = (0.14 + 0.54 * env) * radScale;
        const fW = (1.12 + 0.84 * env) * radScale;
        const fH = (1.82 + 1.32 * (1 - t * 0.45)) * (height / 10.5);

        dummy.position.set(tx + Math.cos(ang) * radOut, ty + height * (0.12 + t * 0.76), tz + Math.sin(ang) * radOut);
        dummy.rotation.order = "YXZ";
        dummy.rotation.set(0.24 * (1 - t * 0.75) + (rng() - 0.5) * 0.15, -ang + Math.PI * 0.5 + (rng() - 0.5) * 0.55, (rng() - 0.5) * 0.24);
        dummy.scale.set(fW, fH, fW);
        dummy.updateMatrix();
        frondInst.setMatrixAt(fIdx++, dummy.matrix);
      }

      for (let k = 0; k < 3; k++) {
        dummy.position.set(tx, ty + height * 0.84, tz);
        dummy.rotation.set(0, (k / 3) * Math.PI, 0);
        dummy.scale.set(0.86 * radScale, height * 0.24, 0.86 * radScale);
        dummy.updateMatrix();
        frondInst.setMatrixAt(fIdx++, dummy.matrix);
      }
    }

    trunkInst.instanceMatrix.needsUpdate = true;
    coreInst.instanceMatrix.needsUpdate = true;
    frondInst.instanceMatrix.needsUpdate = true;
    parent.add(trunkInst, coreInst, frondInst);
  }

  _buildOriginalIslands() {
    const isLow = this.quality === "low";
    const dummy = new THREE.Object3D();
    const baseCol = new THREE.Color();
    const tipCol = new THREE.Color();

    for (let zIdx = 0; zIdx < SAFE_ZONES.length; zIdx++) {
      const zone = SAFE_ZONES[zIdx];
      const cx = zone.x;
      const cz = zone.z + (zone.islandOffsetZ ?? -30);
      const r = zone.islandR || 16;
      const isSunlight = zone.id === "harbor_0";

      const grp = new THREE.Group();
      grp.position.set(cx, 0, cz);
      this.group.add(grp);

      const rng = mulberry32(9100 + zIdx * 131);

      // L2 (segmented curved hero/ordinary clumps) + L1 (low short-grass coverage layer eliminating bare patches)
      const layers = [
        {
          geo: this._clumpGeoL2,
          mat: this._grassMatL2,
          count: isSunlight ? (isLow ? 4200 : 8800) : (isLow ? 360 : 720),
          hMin: CHARACTER_HEIGHT_H * ART_GRASS_CONFIG.heightRatioMin,
          hMax: CHARACTER_HEIGHT_H * ART_GRASS_CONFIG.heightRatioMax,
          heroMax: CHARACTER_HEIGHT_H * ART_GRASS_CONFIG.heroGrassHeightMax,
          wScale: 1.0,
        },
        {
          geo: this._clumpGeoL1,
          mat: this._grassMatL1,
          count: isSunlight ? (isLow ? 2200 : 4600) : (isLow ? 180 : 360),
          hMin: CHARACTER_HEIGHT_H * 0.06,
          hMax: CHARACTER_HEIGHT_H * 0.14,
          heroMax: CHARACTER_HEIGHT_H * 0.16,
          wScale: 1.45,
        },
      ];

      for (const layer of layers) {
        const geom = layer.geo.clone();
        const baseColors = new Float32Array(layer.count * 3);
        const tipColors = new Float32Array(layer.count * 3);
        const phases = new Float32Array(layer.count * 2);
        const inst = new THREE.InstancedMesh(geom, layer.mat, layer.count);
        inst.frustumCulled = false;

        let placed = 0;
        let tries = 0;
        while (placed < layer.count && tries < layer.count * 6) {
          tries++;
          const a = rng() * Math.PI * 2;
          const rr = Math.sqrt(rng()) * r * 0.90;
          const lx = Math.cos(a) * rr;
          const lz = Math.sin(a) * rr;

          let ly = 0.95;
          let nearPath = false;
          if (isSunlight) {
            if (getSunlitIslandNormDist(lx, lz) > 0.89) continue;
            if (Math.hypot(lx - getSunlitPathCenterX(-19.5), lz + 19.5) < 5.7) continue;
            const pd = getSunlitPathDist(lx, lz);
            if (lz > -19.0 && lz < 24.5 && pd < 1.08) continue;
            nearPath = pd >= 1.08 && pd < 3.4;
            ly = getSunlitIslandHeight(lx, lz);
            if (!Number.isFinite(ly) || ly < 0.72) continue;
          } else {
            if (rr < r * 0.20) continue;
            ly = 0.72 + Math.max(0, 1 - rr / r) * 1.45;
          }

          // Continuous spatial flow direction field (swirling painterly brushstrokes!)
          const dirAngle = getGrassDirection(lx, lz, rng());
          // Selective hero height ONLY along path edges & hill crests (ordinary grass never blocks player!)
          const isHero = nearPath && rng() < 0.25;
          const hScale = isHero
            ? (layer.hMax + rng() * (layer.heroMax - layer.hMax))
            : (layer.hMin + rng() * (layer.hMax - layer.hMin));
          const wScale = layer.wScale * (0.85 + rng() * 0.35);

          dummy.position.set(lx, ly - 0.03, lz);
          dummy.rotation.set(0, dirAngle, 0);
          dummy.scale.set(wScale, hScale, wScale);
          dummy.updateMatrix();
          inst.setMatrixAt(placed, dummy.matrix);

          sampleColorBlock(lx, lz, nearPath, baseCol, tipCol);
          const jitter = 0.92 + rng() * 0.16;
          baseColors[placed * 3] = baseCol.r * jitter;
          baseColors[placed * 3 + 1] = baseCol.g * jitter;
          baseColors[placed * 3 + 2] = baseCol.b * jitter;

          tipColors[placed * 3] = tipCol.r * jitter;
          tipColors[placed * 3 + 1] = tipCol.g * jitter;
          tipColors[placed * 3 + 2] = tipCol.b * jitter;

          phases[placed * 2] = rng() * Math.PI * 2;
          phases[placed * 2 + 1] = rng();
          placed++;
        }

        inst.count = placed;
        geom.setAttribute("aBaseColor", new THREE.InstancedBufferAttribute(baseColors, 3));
        geom.setAttribute("aTipColor", new THREE.InstancedBufferAttribute(tipColors, 3));
        geom.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 2));
        inst.instanceMatrix.needsUpdate = true;
        grp.add(inst);
      }

      const cypressSpots = isSunlight
        ? [
            [-17.5,  9.5, 11.4, 1.02], [ 17.8,  9.2, 10.8, 0.96],
            [ -5.8,  4.2,  9.2, 0.88], [  6.2,  4.6,  9.8, 0.92],
            [-21.5, -2.5, 12.6, 1.08], [ 21.8, -2.0, 12.2, 1.05],
            [-14.5, -12.5, 13.0, 1.10], [ 14.8, -12.0, 12.4, 1.06],
            [ -8.2, -19.5, 13.6, 1.12], [  8.6, -19.2, 12.8, 1.08],
            [-24.0,  4.5, 10.2, 0.94], [ 24.2,  5.0, 10.4, 0.95],
            [-19.0, -18.0, 11.8, 1.00], [ 19.5, -17.5, 11.6, 0.98],
          ]
        : [
            [-r * 0.56, -r * 0.35, 9.6, 0.92],
            [ r * 0.54, -r * 0.40, 10.2, 0.96],
            [ 0,        -r * 0.62, 11.4, 1.02],
          ];

      this._buildInstancedCypresses(grp, cypressSpots, isSunlight, r, 3200 + zIdx * 40);
      this.islandGroups.push({ zone, cx, cz, radius: r, group: grp });
    }
  }

  setStaffPos(pos) {
    if (pos) this.uniforms.uStaffPos.value.copy(pos);
  }

  update(time, camPos, dayFactor, sunDir, fogColor, fogDensity) {
    this.uniforms.uTime.value = time;
    this.uniforms.uDayFactor.value = dayFactor;
    if (sunDir) this.uniforms.uSunDir.value.copy(sunDir).normalize();
    if (camPos) this.uniforms.uCamPos.value.copy(camPos);
    if (fogColor) this.uniforms.uFogColor.value.copy(fogColor);
    if (typeof fogDensity === "number") this.uniforms.uFogDensity.value = fogDensity;

    if (camPos) {
      for (let i = 0; i < this.islandGroups.length; i++) {
        const entry = this.islandGroups[i];
        const dist = Math.hypot(camPos.x - entry.cx, camPos.z - entry.cz);
        entry.group.visible = dist < (entry.radius + 210);
      }
    }
  }

  setQuality(quality) {
    this.quality = quality;
  }
}
