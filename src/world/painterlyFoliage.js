// 1:1 Starry Pilgrimage V2 Painterly Grass Sea & Instanced Van Gogh Flame Cypresses (Three.js r160 Linear-Calibrated)
// - Exact 3-row curved grass geometry (hw=0.58, graceful quadratic wind curve) across all 4 grass_tuft_0..3.png textures
// - Exact Starry Pilgrimage deep Prussian-teal + warm golden rim cypresses (44 fronds in 1 single InstancedMesh draw call!)

import * as THREE from "three";
import { SAFE_ZONES } from "../data/vesselData.js";
import { getSunlitIslandHeight, getSunlitPathDist, getSunlitPathCenterX, getSunlitIslandNormDist } from "./sunlitOilIsland.js";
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

// 1:1 Starry Pilgrimage gracefully curved 3-row crossed grass tuft (2 planes x 3 rows = 8 tris, smooth S-curve bend!)
function createCrossedGrassGeo() {
  const planes = 2;
  const positions = [];
  const uvs = [];
  const indices = [];
  let vOff = 0;

  for (let p = 0; p < planes; p++) {
    const ang = (p / planes) * Math.PI + 0.42;
    const cosA = Math.cos(ang), sinA = Math.sin(ang);
    const hw = 0.58;
    const rows = [
      { y: 0.0, v: 0.0, w: hw,        bend: 0.0 },
      { y: 0.5, v: 0.5, w: hw * 1.10, bend: 0.11 },
      { y: 1.0, v: 1.0, w: hw * 1.20, bend: 0.26 },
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
    this._baseGrassGeo = createCrossedGrassGeo();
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
      color: 0x4b5c68,
    });
    this._cypressCoreMat = new THREE.MeshLambertMaterial({
      map: getOilBrushTexture("foliage", [2, 2]),
      color: 0x163844,
    });
    this._cypressFrondMat = this._createCypressFrondMaterial();
    // 4 distinct Starry Pilgrimage grass tuft materials (4 draw calls total per island!)
    this._grassMats = [
      this._createGrassMaterial(0, 0.01, 0.26), // Layer 1: Understory deep blue-teal
      this._createGrassMaterial(1, 0.04, 0.48), // Layer 2: Mid-sea cobalt & ultramarine
      this._createGrassMaterial(2, 0.05, 0.40), // Layer 3: Lush mid-short fill
      this._createGrassMaterial(3, 0.74, 0.62), // Layer 4: Golden-tipped tall highlights
    ];

    this._buildOriginalIslands();
  }

  _createGrassMaterial(variant, goldBoost, windStrength) {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: getOilGrassTuftTexture(variant) },
        uTime: this.uniforms.uTime,
        uCamPos: this.uniforms.uCamPos,
        uFogColor: this.uniforms.uFogColor,
        uFogDensity: this.uniforms.uFogDensity,
        uStaffPos: this.uniforms.uStaffPos,
        uGoldBoost: { value: goldBoost },
        uWindStrength: { value: windStrength },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute vec3 aMeta;
        uniform float uTime;
        uniform vec3 uCamPos;
        uniform float uWindStrength;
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
          float vis = 1.0 - smoothstep(135.0, 175.0, dCam);

          vec4 wp = modelMatrix * instanceMatrix * vec4(position * vis, 1.0);
          // 1:1 Starry Pilgrimage continuous quadratic wind wave field
          float phase = worldOrigin.x * 0.16 + worldOrigin.z * 0.11 - uTime * 1.75 + aMeta.x;
          float wave = sin(phase) * 0.65 + sin(phase * 0.45 + worldOrigin.z * 0.09) * 0.35;
          float micro = sin(uTime * 3.4 + aMeta.x * 6.0) * 0.12;
          float bend = uv.y * uv.y * uWindStrength * vis;

          wp.x += (0.28 + aMeta.y + wave * 0.52 + micro) * bend;
          wp.z += (-0.16 + wave * 0.28) * bend;
          wp.y -= abs(wave) * 0.055 * bend;

          vWorldPos = wp.xyz;
          vWaveCrest = wave * 0.5 + 0.5;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uStaffPos;
        uniform float uGoldBoost;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vWaveCrest;
        varying float vTipGold;

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.38) discard;

          // 1:1 Starry Pilgrimage linear-calibrated shading: deep Prussian roots -> rich cobalt/ultramarine -> warm sunlit gold tips
          float rootAO = mix(0.14, 1.18, smoothstep(0.0, 0.78, vUv.y));
          vec3 col = tex.rgb * vColor * rootAO;

          float tipMask = smoothstep(0.42, 0.98, vUv.y);
          float crestSheen = (0.32 + 0.68 * vWaveCrest) * tipMask;
          col += vec3(0.05, 0.22, 0.56) * crestSheen * 0.65;

          // Calm, cohesive Van Gogh blue meadow canvas with selective warm gold ONLY on ridge/path strokes
          vec3 goldTint = vec3(1.10, 0.82, 0.22);
          float goldAmt = tipMask * (uGoldBoost * 0.72 + vTipGold * 0.20) * (0.45 + 0.55 * vWaveCrest);
          col = mix(col, goldTint * (0.84 + 0.24 * tex.r), clamp(goldAmt, 0.0, 0.82));

          // Warm golden candlelight radiated by the Pilgrim's glowing 8-pointed star staff!
          float staffDist = length(vWorldPos - uStaffPos);
          float staffGlow = 1.0 / (1.0 + 0.12 * staffDist * staffDist);
          col += vec3(1.15, 0.78, 0.24) * staffGlow * (0.30 + 0.70 * vUv.y) * 0.65;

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
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          float tip = uv.y * uv.y;
          float sway = sin(uTime * 1.50 + wp.x * 0.36 + wp.z * 0.30 + wp.y * 0.42);
          wp.x += sway * 0.13 * tip;
          wp.z += cos(uTime * 1.18 + wp.z * 0.32) * 0.07 * tip;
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
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.42) discard;

          // 1:1 Starry Pilgrimage Van Gogh cypress shading (deep Prussian-teal shadows, NO pastel washout, crisp golden rim!)
          vec3 n = normalize(vWorldNorm);
          if (!gl_FrontFacing) n = -n;
          vec3 vDir = normalize(cameraPosition - vWorldPos);
          float ndl = dot(n, normalize(uSunDir)) * 0.5 + 0.5;
          float shade = mix(0.24, 1.08, smoothstep(0.16, 0.88, ndl));
          vec3 col = tex.rgb * vec3(0.72, 1.02, 1.08) * shade;

          float rim = pow(1.0 - max(0.0, dot(n, vDir)), 2.0);
          float litSide = smoothstep(0.14, 0.88, ndl);
          col += vec3(1.12, 0.82, 0.24) * rim * litSide * (0.35 + 0.65 * vUv.y) * 0.70;
          col += vec3(0.05, 0.28, 0.56) * rim * (1.0 - litSide) * 0.26;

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
    const frondsPerTree = this.quality === "low" ? 28 : 44;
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
    // 1:1 Starry Pilgrimage V2 royal ultramarine, cobalt, teal & golden highlight palettes!
    const layerConfigs = [
      { frac: 0.26, hMin: 0.28, hMax: 0.48, wMin: 0.70, wMax: 1.06, pal: [0x0f3278, 0x12447a, 0x165480, 0x183c82], goldMode: false },
      { frac: 0.44, hMin: 0.56, hMax: 0.98, wMin: 0.74, wMax: 1.16, pal: [0x184fb8, 0x1c65ad, 0x227eb0, 0x2a6ec4, 0x1f5bb3], goldMode: false },
      { frac: 0.20, hMin: 0.38, hMax: 0.74, wMin: 0.70, wMax: 1.10, pal: [0x1649a8, 0x1e6aa8, 0x2682b0, 0x2f70bd], goldMode: false },
      { frac: 0.06, hMin: 0.88, hMax: 1.32, wMin: 0.66, wMax: 1.02, pal: [0x265890, 0x3b7294, 0x568286, 0x6c8876], goldMode: true },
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
      const totalGrass = isSunlight ? (isLow ? 7500 : 16500) : (isLow ? 450 : 950);
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();

      for (let li = 0; li < 4; li++) {
        const cfg = layerConfigs[li];
        const target = Math.max(40, Math.floor(totalGrass * cfg.frac));
        const geom = this._baseGrassGeo.clone();
        const colors = new Float32Array(target * 3);
        const metas = new Float32Array(target * 3);
        const inst = new THREE.InstancedMesh(geom, this._grassMats[li], target);
        inst.frustumCulled = false;

        let placed = 0;
        let tries = 0;
        while (placed < target && tries < target * 7) {
          tries++;
          const a = rng() * Math.PI * 2;
          const rr = Math.sqrt(rng()) * r * 0.90;
          const lx = Math.cos(a) * rr;
          const lz = Math.sin(a) * rr;

          let ly = 0.95;
          if (isSunlight) {
            if (getSunlitIslandNormDist(lx, lz) > 0.88) continue;
            if (Math.hypot(lx - getSunlitPathCenterX(-19.5), lz + 19.5) < 5.8) continue;
            if (lz > -19.0 && lz < 24.5 && getSunlitPathDist(lx, lz) < 1.05) continue;
            ly = getSunlitIslandHeight(lx, lz);
            if (!Number.isFinite(ly) || ly < 0.72) continue;
          } else {
            if (rr < r * 0.20) continue;
            ly = 0.72 + Math.max(0, 1 - rr / r) * 1.45;
          }

          const hScale = cfg.hMin + rng() * (cfg.hMax - cfg.hMin);
          const wScale = cfg.wMin + rng() * (cfg.wMax - cfg.wMin);
          dummy.position.set(lx, ly - 0.04, lz);
          dummy.rotation.set((rng() - 0.5) * 0.16, rng() * Math.PI * 2, (rng() - 0.5) * 0.16);
          dummy.scale.set(wScale, hScale, wScale);
          dummy.updateMatrix();
          inst.setMatrixAt(placed, dummy.matrix);

          col.setHex(cfg.pal[Math.floor(rng() * cfg.pal.length)]);
          col.multiplyScalar(0.84 + rng() * 0.34);
          colors[placed * 3] = col.r;
          colors[placed * 3 + 1] = col.g;
          colors[placed * 3 + 2] = col.b;

          metas[placed * 3] = rng() * Math.PI * 2;
          metas[placed * 3 + 1] = (rng() - 0.35) * 0.24;
          // Concentrate golden strokes near stone path edges & sunlit hill crests for cohesive composition
          const nearPath = isSunlight && getSunlitPathDist(lx, lz) < 3.6;
          metas[placed * 3 + 2] = cfg.goldMode ? (nearPath ? 0.90 : 0.62) : (nearPath && rng() < 0.18 ? 0.28 : 0.0);
          placed++;
        }

        inst.count = placed;
        geom.setAttribute("aColor", new THREE.InstancedBufferAttribute(colors, 3));
        geom.setAttribute("aMeta", new THREE.InstancedBufferAttribute(metas, 3));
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
