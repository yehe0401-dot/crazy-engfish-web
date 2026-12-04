// Starry Pilgrimage GPU-Instanced Oil-Painted Grass Sea & Slender Van Gogh Flame Cypresses
// Attached to the 6 original NPC-populated SAFE_ZONES islands (Sunlight Island + 5 original harbors).
// Fixes sampleSunlightTerrainHeight().y extraction & uses real high-res impasto textures from assets/painterly/.

import * as THREE from "three";
import { SAFE_ZONES } from "../data/vesselData.js";
import { sampleSunlightTerrainHeight } from "./sunlightTerrainV2.js";
import {
  getOilBrushTexture,
  getOilGrassTuftTexture,
  getOilCypressFrondTexture,
} from "./painterlyStyle.js";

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

function createCrossedGrassGeo() {
  const planes = 3;
  const positions = [];
  const uvs = [];
  const indices = [];
  let vOff = 0;

  for (let p = 0; p < planes; p++) {
    const ang = (p / planes) * Math.PI;
    const cosA = Math.cos(ang), sinA = Math.sin(ang);
    const hw = 0.64;
    const rows = [
      { y: 0.0, v: 0.0, w: hw, bend: 0.0 },
      { y: 0.5, v: 0.5, w: hw * 1.12, bend: 0.12 },
      { y: 1.0, v: 1.0, w: hw * 1.24, bend: 0.28 },
    ];
    const nx = -sinA, nz = cosA;
    for (const r of rows) {
      positions.push(-cosA * r.w + nx * r.bend, r.y, -sinA * r.w + nz * r.bend);
      uvs.push(0, r.v);
      positions.push(cosA * r.w + nx * r.bend, r.y, sinA * r.w + nz * r.bend);
      uvs.push(1, r.v);
    }
    indices.push(vOff, vOff + 1, vOff + 2, vOff + 1, vOff + 3, vOff + 2);
    indices.push(vOff + 2, vOff + 3, vOff + 4, vOff + 3, vOff + 5, vOff + 4);
    vOff += 6;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

function createCurvedFrondGeo() {
  const g = new THREE.PlaneGeometry(1.0, 1.0, 4, 6);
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
      uDayFactor: { value: 0.25 },
      uSunDir: { value: new THREE.Vector3(0.46, 0.56, -0.69).normalize() },
      uCamPos: { value: new THREE.Vector3() },
      uFogColor: { value: new THREE.Color(0x0c2046) },
      uFogDensity: { value: 0.0022 },
    };

    this.islandGroups = [];
    this._baseGrassGeo = createCrossedGrassGeo();
    this._baseFrondGeo = createCurvedFrondGeo();
    this._cypressBarkMat = new THREE.MeshStandardMaterial({
      map: getOilBrushTexture("wood", [2, 4]),
      color: 0x627380,
      roughness: 0.94,
    });
    this._cypressCoreMat = new THREE.MeshStandardMaterial({
      map: getOilBrushTexture("foliage", [2, 2]),
      color: 0x204754,
      roughness: 0.92,
    });
    this._cypressFrondMat = this._createCypressFrondMaterial();
    this._grassMats = [0, 1, 2, 3].map((v) => this._createGrassMaterial(v));

    this._buildOriginalIslands();
  }

  _createGrassMaterial(variant) {
    const isGold = variant === 3;
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: getOilGrassTuftTexture(variant) },
        uTime: this.uniforms.uTime,
        uSunDir: this.uniforms.uSunDir,
        uCamPos: this.uniforms.uCamPos,
        uFogColor: this.uniforms.uFogColor,
        uFogDensity: this.uniforms.uFogDensity,
        uGoldBoost: { value: isGold ? 0.72 : (variant === 1 ? 0.05 : 0.02) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute vec3 aMeta;
        uniform float uTime;
        uniform vec3 uCamPos;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vWaveCrest;
        varying float vTipGold;

        void main() {
          vUv = uv;
          vColor = aColor;
          vTipGold = aMeta.z;

          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vec4 worldOrigin = modelMatrix * vec4(instOrigin, 1.0);
          float dCam = length(worldOrigin.xz - uCamPos.xz);
          float vis = 1.0 - smoothstep(105.0, 138.0, dCam);

          vec4 wp = modelMatrix * instanceMatrix * vec4(position * vis, 1.0);
          float phase = worldOrigin.x * 0.16 + worldOrigin.z * 0.11 - uTime * 1.80 + aMeta.x;
          float wave = sin(phase) * 0.65 + sin(phase * 0.45 + worldOrigin.z * 0.09) * 0.35;
          float bend = uv.y * uv.y * 0.48 * vis;
          wp.x += (0.28 + aMeta.y + wave * 0.52) * bend;
          wp.z += (-0.16 + wave * 0.28) * bend;
          wp.y -= abs(wave) * 0.06 * bend;

          vWorldPos = wp.xyz;
          vWaveCrest = wave * 0.5 + 0.5;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uGoldBoost;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vWaveCrest;
        varying float vTipGold;

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.38) discard;

          // Exact Starry Pilgrimage V2 rich cobalt/ultramarine/teal/gold grass sea shading!
          float rootAO = mix(0.20, 1.22, smoothstep(0.0, 0.78, vUv.y));
          vec3 col = tex.rgb * vColor * rootAO;

          float tipMask = smoothstep(0.42, 0.98, vUv.y);
          float crestSheen = (0.34 + 0.66 * vWaveCrest) * tipMask;
          col += vec3(0.08, 0.28, 0.58) * crestSheen * 0.72;

          vec3 goldTint = vec3(1.05, 0.82, 0.26);
          float goldAmt = tipMask * (uGoldBoost + vTipGold * 0.32) * (0.52 + 0.48 * vWaveCrest);
          col = mix(col, goldTint * (0.86 + 0.28 * tex.r), clamp(goldAmt, 0.0, 0.90));

          float camDist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }

  _createCypressFrondMaterial() {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: getOilCypressFrondTexture() },
        uTime: this.uniforms.uTime,
        uSunDir: this.uniforms.uSunDir,
        uFogColor: this.uniforms.uFogColor,
        uFogDensity: this.uniforms.uFogDensity,
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float tip = uv.y * uv.y;
          float sway = sin(uTime * 1.50 + wp.x * 0.36 + wp.z * 0.30 + wp.y * 0.42);
          wp.x += sway * 0.14 * tip;
          wp.z += cos(uTime * 1.18 + wp.z * 0.32) * 0.08 * tip;
          vWorldPos = wp.xyz;
          vWorldNorm = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.42) discard;

          vec3 n = normalize(vWorldNorm);
          if (!gl_FrontFacing) n = -n;
          vec3 vDir = normalize(cameraPosition - vWorldPos);
          float ndl = dot(n, normalize(uSunDir)) * 0.5 + 0.5;
          float shade = mix(0.45, 1.22, smoothstep(0.18, 0.88, ndl));
          vec3 col = tex.rgb * vec3(0.78, 1.04, 1.10) * shade;

          float rim = pow(1.0 - max(0.0, dot(n, vDir)), 2.0);
          float litSide = smoothstep(0.15, 0.88, ndl);
          col += vec3(1.0, 0.82, 0.30) * rim * litSide * (0.35 + 0.65 * vUv.y) * 0.65;
          col += vec3(0.08, 0.34, 0.58) * rim * (1.0 - litSide) * 0.26;

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }

  _buildVanGoghCypress(parent, lx, ly, lz, height, radScale, seed) {
    const rng = mulberry32(seed);
    const tree = new THREE.Group();
    tree.position.set(lx, ly - 0.28, lz);

    const trunkH = height * 0.70;
    const trunkGeo = new THREE.CylinderGeometry(0.12 * radScale, 0.30 * radScale, trunkH, 8);
    const trunk = new THREE.Mesh(trunkGeo, this._cypressBarkMat);
    trunk.position.y = trunkH * 0.5;
    tree.add(trunk);

    const corePts = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      const r = Math.sin(Math.pow(u, 0.62) * Math.PI) * 0.60 * radScale * (1 - 0.35 * u);
      corePts.push(new THREE.Vector2(Math.max(0.02, r), u * height * 0.84));
    }
    const core = new THREE.Mesh(new THREE.LatheGeometry(corePts, 9), this._cypressCoreMat);
    core.position.y = height * 0.15;
    tree.add(core);

    const frondCount = this.quality === "low" ? 26 : 42;
    for (let i = 0; i < frondCount; i++) {
      const t = i / (frondCount - 1);
      const ang = i * 2.39996 + rng() * 0.35;
      const env = Math.sin(Math.pow(t, 0.58) * Math.PI * 0.96) * (1.08 - 0.42 * t);
      const radOut = (0.14 + 0.54 * env) * radScale;
      const fW = (1.12 + 0.84 * env) * radScale;
      const fH = (1.82 + 1.32 * (1 - t * 0.45)) * (height / 10.5);

      const frond = new THREE.Mesh(this._baseFrondGeo, this._cypressFrondMat);
      frond.position.set(Math.cos(ang) * radOut, height * (0.12 + t * 0.76), Math.sin(ang) * radOut);
      frond.scale.set(fW, fH, fW);
      frond.rotation.order = "YXZ";
      frond.rotation.y = -ang + Math.PI * 0.5 + (rng() - 0.5) * 0.55;
      frond.rotation.x = 0.24 * (1 - t * 0.75) + (rng() - 0.5) * 0.16;
      frond.rotation.z = (rng() - 0.5) * 0.24;
      tree.add(frond);
    }

    for (let k = 0; k < 3; k++) {
      const plume = new THREE.Mesh(this._baseFrondGeo, this._cypressFrondMat);
      plume.position.set(0, height * 0.84, 0);
      plume.scale.set(0.86 * radScale, height * 0.24, 0.86 * radScale);
      plume.rotation.y = (k / 3) * Math.PI;
      tree.add(plume);
    }

    parent.add(tree);
  }

  _buildOriginalIslands() {
    const isLow = this.quality === "low";
    const palettes = [
      [0x0c2866, 0x0e3a6e, 0x114975, 0x153675], // Understory deep blue-teal
      [0x1445a8, 0x185ca3, 0x1d75a6, 0x2666bd, 0x1b52ab], // Mid-sea cobalt & ultramarine
      [0x12409c, 0x1a609c, 0x2278a8, 0x2a69b8], // Lush mid-short
      [0x22548f, 0x346d91, 0x527d82, 0x668273], // Golden-tipped tall highlights
    ];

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
      const baseCount = isSunlight ? (isLow ? 7500 : 16000) : (isLow ? 1000 : 2200);
      const layerFracs = [0.28, 0.44, 0.20, 0.08];
      const grassMeshes = [];

      const dummy = new THREE.Object3D();
      const col = new THREE.Color();

      for (let li = 0; li < 4; li++) {
        const target = Math.max(60, Math.floor(baseCount * layerFracs[li]));
        const geom = this._baseGrassGeo.clone();
        const colors = new Float32Array(target * 3);
        const metas = new Float32Array(target * 3);
        const inst = new THREE.InstancedMesh(geom, this._grassMats[li], target);
        inst.frustumCulled = false;

        let placed = 0;
        let tries = 0;
        while (placed < target && tries < target * 6) {
          tries++;
          const a = rng() * Math.PI * 2;
          const rr = Math.sqrt(rng()) * r * 0.90;
          const lx = Math.cos(a) * rr;
          const lz = Math.sin(a) * rr;

          let ly = 0.95;
          if (isSunlight) {
            // Keep stone stair corridor & exact building footprints clean, blanket ALL meadows right in front of camera!
            if (Math.abs(lx) < 3.4 && lz > 6.0 && lz < 21.0) continue; // front stairs
            if (Math.hypot(lx + 11.2, lz - 0.5) < 5.6) continue; // workshop house
            if (Math.hypot(lx - 11.4, lz - 1.2) < 5.6) continue; // tavern house
            if (Math.hypot(lx, lz + 15.5) < 4.5) continue;       // lighthouse tower base
            const sample = sampleSunlightTerrainHeight(lx, lz);
            if (!sample || !sample.valid || !Number.isFinite(sample.y)) continue;
            if (sample.surfaceType === "stairs" || sample.surfaceType === "trail") continue;
            if (sample.y < 1.15) continue; // keep sandy beach clean, blanket green L2/L3 meadows densely!
            ly = sample.y;
          } else {
            if (rr < r * 0.20) continue;
            ly = 0.72 + Math.max(0, 1 - rr / r) * 1.45;
          }

          const hMin = li === 0 ? 0.34 : li === 1 ? 0.66 : li === 2 ? 0.48 : 1.02;
          const hMax = li === 0 ? 0.56 : li === 1 ? 1.12 : li === 2 ? 0.84 : 1.48;
          const hScale = hMin + rng() * (hMax - hMin);
          const wScale = 0.78 + rng() * 0.52;

          dummy.position.set(lx, ly - 0.04, lz);
          dummy.rotation.set((rng() - 0.5) * 0.16, rng() * Math.PI * 2, (rng() - 0.5) * 0.16);
          dummy.scale.set(wScale, hScale, wScale);
          dummy.updateMatrix();
          inst.setMatrixAt(placed, dummy.matrix);

          const pal = palettes[li];
          col.setHex(pal[Math.floor(rng() * pal.length)]);
          col.multiplyScalar(0.84 + rng() * 0.36);
          colors[placed * 3] = col.r;
          colors[placed * 3 + 1] = col.g;
          colors[placed * 3 + 2] = col.b;

          metas[placed * 3] = rng() * Math.PI * 2;
          metas[placed * 3 + 1] = (rng() - 0.35) * 0.24;
          metas[placed * 3 + 2] = li === 3 ? (0.78 + rng() * 0.22) : (rng() < 0.10 ? 0.32 : 0.0);
          placed++;
        }

        inst.count = placed;
        geom.setAttribute("aColor", new THREE.InstancedBufferAttribute(colors, 3));
        geom.setAttribute("aMeta", new THREE.InstancedBufferAttribute(metas, 3));
        inst.instanceMatrix.needsUpdate = true;
        grp.add(inst);
        grassMeshes.push(inst);
      }

      // 14 dramatic slender Van Gogh flame cypresses framing Sunlight Island (clearly visible on title screen & exploration!)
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
            [-r * 0.42,  r * 0.32, 8.8, 0.86],
          ];

      for (let ci = 0; ci < cypressSpots.length; ci++) {
        const [lx, lz, ch, cr] = cypressSpots[ci];
        let ly = 1.2;
        if (isSunlight) {
          const sample = sampleSunlightTerrainHeight(lx, lz);
          if (!sample || !sample.valid || !Number.isFinite(sample.y)) continue;
          ly = sample.y;
        } else {
          ly = 0.85 + Math.max(0, 1 - Math.hypot(lx, lz) / r) * 1.35;
        }
        this._buildVanGoghCypress(grp, lx, ly, lz, ch, cr, 3200 + zIdx * 40 + ci);
      }

      this.islandGroups.push({ zone, cx, cz, radius: r, group: grp, grassMeshes });
    }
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
        entry.group.visible = dist < (entry.radius + 200);
      }
    }
  }

  setQuality(quality) {
    this.quality = quality;
  }
}
