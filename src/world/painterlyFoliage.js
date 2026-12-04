// Streaming LOD GPU-Instanced Oil-Painted Grass Sea & Slender Van Gogh Flame Cypresses
// Attached exclusively to the original NPC-populated SAFE_ZONES islands (Sunlight Island + 5 original harbors).
// Zero open-ocean GPU overhead; auto-scales instance count for desktop vs mobile.

import * as THREE from "three";
import { SAFE_ZONES } from "../data/vesselData.js";
import { sampleSunlightTerrainHeight } from "./sunlightTerrainV2.js";
import { getOilBrushTexture, getOilGrassTuftTexture, getOilCypressFrondTexture } from "./painterlyStyle.js";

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
    const hw = 0.54;
    const rows = [
      { y: 0.0, v: 0.0, w: hw, bend: 0.0 },
      { y: 0.5, v: 0.5, w: hw * 1.10, bend: 0.10 },
      { y: 1.0, v: 1.0, w: hw * 1.20, bend: 0.24 },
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
  const g = new THREE.PlaneGeometry(1.0, 1.0, 3, 5);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i) + 0.5;
    const cupZ = (0.25 - x * x) * 0.34 + Math.sin(y * Math.PI) * 0.14;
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
      uSunDir: { value: new THREE.Vector3(0.3, 0.6, -0.7).normalize() },
      uCamPos: { value: new THREE.Vector3() },
      uFogColor: { value: new THREE.Color(0x9be2ea) },
      uFogDensity: { value: 0.0014 },
    };

    this.islandGroups = []; // { zone, cx, cz, radius, group, grassMeshes }
    this._baseGrassGeo = createCrossedGrassGeo();
    this._baseFrondGeo = createCurvedFrondGeo();
    this._cypressBarkMat = new THREE.MeshStandardMaterial({
      map: getOilBrushTexture("wood"),
      color: 0x4d5d6b,
      roughness: 0.94,
    });
    this._cypressCoreMat = new THREE.MeshStandardMaterial({
      map: getOilBrushTexture("ground"),
      color: 0x1b424c,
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
        uDayFactor: this.uniforms.uDayFactor,
        uSunDir: this.uniforms.uSunDir,
        uCamPos: this.uniforms.uCamPos,
        uFogColor: this.uniforms.uFogColor,
        uFogDensity: this.uniforms.uFogDensity,
        uGoldBoost: { value: isGold ? 0.66 : 0.06 },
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

        void main() {
          vUv = uv;
          vColor = aColor;
          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vec4 worldOrigin = modelMatrix * vec4(instOrigin, 1.0);
          // Smooth GPU LOD cull beyond 95m so distant islands stay ultra-fast
          float dCam = length(worldOrigin.xz - uCamPos.xz);
          float vis = 1.0 - smoothstep(78.0, 102.0, dCam);

          vec4 wp = modelMatrix * instanceMatrix * vec4(position * vis, 1.0);
          float phase = worldOrigin.x * 0.16 + worldOrigin.z * 0.12 - uTime * 1.85 + aMeta.x;
          float wave = sin(phase) * 0.65 + sin(phase * 0.45 + worldOrigin.z * 0.08) * 0.35;
          float bend = uv.y * uv.y * 0.44 * vis;
          wp.x += (0.22 + aMeta.y + wave * 0.45) * bend;
          wp.z += (-0.14 + wave * 0.25) * bend;
          wp.y -= abs(wave) * 0.05 * bend;

          vWorldPos = wp.xyz;
          vWaveCrest = wave * 0.5 + 0.5;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uDayFactor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uGoldBoost;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vWaveCrest;

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.38) discard;

          float rootAO = mix(0.24, 1.14, smoothstep(0.0, 0.76, vUv.y));
          // Daylight Monet/Van Gogh emerald-cobalt <-> Night Starry Pilgrimage ultramarine-teal
          vec3 nightTint = vec3(0.26, 0.52, 0.96);
          vec3 dayTint = vec3(0.55, 0.96, 0.76);
          vec3 season = mix(nightTint, dayTint, uDayFactor);
          vec3 col = tex.rgb * vColor * season * rootAO;

          float tipMask = smoothstep(0.42, 0.98, vUv.y);
          float crest = (0.35 + 0.65 * vWaveCrest) * tipMask;
          col += mix(vec3(0.08, 0.28, 0.58), vec3(0.20, 0.42, 0.22), uDayFactor) * crest * 0.52;

          vec3 goldTip = mix(vec3(1.0, 0.80, 0.26), vec3(1.0, 0.88, 0.42), uDayFactor);
          col = mix(col, goldTip, clamp(tipMask * uGoldBoost * (0.55 + 0.45 * vWaveCrest), 0.0, 0.85));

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
        uDayFactor: this.uniforms.uDayFactor,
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
          float sway = sin(uTime * 1.45 + wp.x * 0.35 + wp.z * 0.28 + wp.y * 0.4);
          wp.x += sway * 0.12 * tip;
          wp.z += cos(uTime * 1.15 + wp.z * 0.3) * 0.07 * tip;
          vWorldPos = wp.xyz;
          vWorldNorm = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uDayFactor;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.40) discard;

          vec3 n = normalize(vWorldNorm);
          if (!gl_FrontFacing) n = -n;
          vec3 vDir = normalize(cameraPosition - vWorldPos);
          float ndl = dot(n, normalize(uSunDir)) * 0.5 + 0.5;
          float shade = mix(0.46, 1.20, smoothstep(0.18, 0.88, ndl));
          vec3 tint = mix(vec3(0.72, 1.00, 1.12), vec3(0.92, 1.12, 0.94), uDayFactor);
          vec3 col = tex.rgb * tint * shade;

          float rim = pow(1.0 - max(0.0, dot(n, vDir)), 2.1);
          float litSide = smoothstep(0.15, 0.88, ndl);
          col += vec3(1.0, 0.82, 0.32) * rim * litSide * (0.35 + 0.65 * vUv.y) * 0.55;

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
    tree.position.set(lx, ly - 0.25, lz);

    const trunkH = height * 0.68;
    const trunkGeo = new THREE.CylinderGeometry(0.12 * radScale, 0.30 * radScale, trunkH, 7);
    const trunk = new THREE.Mesh(trunkGeo, this._cypressBarkMat);
    trunk.position.y = trunkH * 0.5;
    tree.add(trunk);

    // Slender flame core
    const corePts = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const r = Math.sin(Math.pow(u, 0.62) * Math.PI) * 0.54 * radScale * (1 - 0.35 * u);
      corePts.push(new THREE.Vector2(Math.max(0.02, r), u * height * 0.82));
    }
    const core = new THREE.Mesh(new THREE.LatheGeometry(corePts, 8), this._cypressCoreMat);
    core.position.y = height * 0.15;
    tree.add(core);

    const frondCount = this.quality === "low" ? 18 : 28;
    for (let i = 0; i < frondCount; i++) {
      const t = i / (frondCount - 1);
      const ang = i * 2.39996 + rng() * 0.35;
      const env = Math.sin(Math.pow(t, 0.58) * Math.PI * 0.96) * (1.06 - 0.40 * t);
      const radOut = (0.12 + 0.48 * env) * radScale;
      const fW = (1.05 + 0.78 * env) * radScale;
      const fH = (1.65 + 1.15 * (1 - t * 0.45)) * (height / 10.0);

      const frond = new THREE.Mesh(this._baseFrondGeo, this._cypressFrondMat);
      frond.position.set(Math.cos(ang) * radOut, height * (0.12 + t * 0.76), Math.sin(ang) * radOut);
      frond.scale.set(fW, fH, fW);
      frond.rotation.order = "YXZ";
      frond.rotation.y = -ang + Math.PI * 0.5 + (rng() - 0.5) * 0.5;
      frond.rotation.x = 0.22 * (1 - t * 0.7) + (rng() - 0.5) * 0.15;
      tree.add(frond);
    }

    parent.add(tree);
  }

  _buildOriginalIslands() {
    const isLow = this.quality === "low";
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
      const baseCount = isSunlight ? (isLow ? 2800 : 6200) : (isLow ? 650 : 1400);
      const layerFracs = [0.32, 0.44, 0.16, 0.08]; // short, mid, lush, golden highlight
      const grassMeshes = [];

      const dummy = new THREE.Object3D();
      const col = new THREE.Color();

      for (let li = 0; li < 4; li++) {
        const target = Math.max(40, Math.floor(baseCount * layerFracs[li]));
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
          const rr = Math.sqrt(rng()) * r * 0.88;
          const lx = Math.cos(a) * rr;
          const lz = Math.sin(a) * rr;

          let ly = 0.95;
          if (isSunlight) {
            // Keep main harbor central plaza & building footprints clean, enrich grass on meadows & cliffs!
            if (Math.hypot(lx, lz - 10) < 9.5) continue;
            if (Math.hypot(lx + 10.5, lz - 1) < 6.8) continue; // workshop
            if (Math.hypot(lx - 11.0, lz - 2) < 6.8) continue; // tavern
            if (Math.hypot(lx, lz + 13.5) < 7.5) continue;     // lighthouse/peak plaza
            ly = sampleSunlightTerrainHeight(lx, lz);
            if (!Number.isFinite(ly) || ly < 0.78) continue;
          } else {
            if (rr < r * 0.24) continue;
            ly = 0.72 + Math.max(0, 1 - rr / r) * 1.45;
          }

          const hMin = li === 0 ? 0.28 : li === 1 ? 0.56 : li === 2 ? 0.42 : 0.85;
          const hMax = li === 0 ? 0.48 : li === 1 ? 0.92 : li === 2 ? 0.72 : 1.25;
          const hScale = hMin + rng() * (hMax - hMin);
          const wScale = 0.72 + rng() * 0.48;

          dummy.position.set(lx, ly - 0.04, lz);
          dummy.rotation.set((rng() - 0.5) * 0.16, rng() * Math.PI * 2, (rng() - 0.5) * 0.16);
          dummy.scale.set(wScale, hScale, wScale);
          dummy.updateMatrix();
          inst.setMatrixAt(placed, dummy.matrix);

          const lum = 0.78 + rng() * 0.38;
          col.setRGB(0.62 * lum, 0.86 * lum, 0.96 * lum);
          colors[placed * 3] = col.r;
          colors[placed * 3 + 1] = col.g;
          colors[placed * 3 + 2] = col.b;

          metas[placed * 3] = rng() * Math.PI * 2;
          metas[placed * 3 + 1] = (rng() - 0.35) * 0.22;
          metas[placed * 3 + 2] = li === 3 ? 1.0 : 0.0;
          placed++;
        }

        inst.count = placed;
        geom.setAttribute("aColor", new THREE.InstancedBufferAttribute(colors, 3));
        geom.setAttribute("aMeta", new THREE.InstancedBufferAttribute(metas, 3));
        inst.instanceMatrix.needsUpdate = true;
        grp.add(inst);
        grassMeshes.push(inst);
      }

      // Add slender Van Gogh flame cypresses framing the hills & perimeter of each original island
      const cypressSpots = isSunlight
        ? [
            [-22, -8, 10.5, 0.95], [22, -6, 11.2, 1.0], [-18, -22, 11.8, 1.05],
            [18, -20, 10.8, 0.96], [-26, 8, 9.2, 0.88], [25, 10, 9.6, 0.90],
            [-8, -28, 12.2, 1.04], [9, -27, 11.4, 0.98],
          ]
        : [
            [-r * 0.56, -r * 0.35, 8.8, 0.86],
            [r * 0.54, -r * 0.40, 9.4, 0.90],
            [0, -r * 0.62, 10.2, 0.95],
          ];

      for (let ci = 0; ci < cypressSpots.length; ci++) {
        const [lx, lz, ch, cr] = cypressSpots[ci];
        const ly = isSunlight ? sampleSunlightTerrainHeight(lx, lz) : (0.85 + Math.max(0, 1 - Math.hypot(lx, lz) / r) * 1.35);
        if (!Number.isFinite(ly) || ly < 0.6) continue;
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

    // Stream-toggle entire island foliage groups by distance so open-ocean sailing has ZERO overhead
    if (camPos) {
      for (let i = 0; i < this.islandGroups.length; i++) {
        const entry = this.islandGroups[i];
        const dist = Math.hypot(camPos.x - entry.cx, camPos.z - entry.cz);
        entry.group.visible = dist < (entry.radius + 175);
      }
    }
  }

  setQuality(quality) {
    this.quality = quality;
  }
}
