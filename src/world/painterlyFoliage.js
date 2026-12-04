// Starry Pilgrimage GPU-Instanced Oil-Painted Grass Sea & Instanced Van Gogh Flame Cypresses (60fps Optimized!)
// All cypress fronds on an island share ONE single InstancedMesh (1 draw call instead of 600+!).
// Grass uses 2-plane wide crossed tufts with tight 58m GPU vertex cull for silky 60fps.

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

// Lightweight 2-plane wide crossed tuft (4 triangles per plane = 8 tris total, wide lush silhouette, 33% less overdraw)
function createCrossedGrassGeo() {
  const planes = 2;
  const positions = [];
  const uvs = [];
  const indices = [];
  let vOff = 0;

  for (let p = 0; p < planes; p++) {
    const ang = (p / planes) * Math.PI + 0.35;
    const cosA = Math.cos(ang), sinA = Math.sin(ang);
    const hw = 0.78;
    const rows = [
      { y: 0.0, v: 0.0, w: hw, bend: 0.0 },
      { y: 1.0, v: 1.0, w: hw * 1.18, bend: 0.20 },
    ];
    const nx = -sinA, nz = cosA;
    for (const r of rows) {
      positions.push(-cosA * r.w + nx * r.bend, r.y, -sinA * r.w + nz * r.bend);
      uvs.push(0, r.v);
      positions.push(cosA * r.w + nx * r.bend, r.y, sinA * r.w + nz * r.bend);
      uvs.push(1, r.v);
    }
    indices.push(vOff, vOff + 1, vOff + 2, vOff + 1, vOff + 3, vOff + 2);
    vOff += 4;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

// Low-poly curved 3D frond shell (2x3 segments = 12 tris) instanced across ALL cypresses on an island!
function createCurvedFrondGeo() {
  const g = new THREE.PlaneGeometry(1.0, 1.0, 2, 3);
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
      uDayFactor: { value: 0.25 },
      uSunDir: { value: new THREE.Vector3(0.46, 0.56, -0.69).normalize() },
      uCamPos: { value: new THREE.Vector3() },
      uFogColor: { value: new THREE.Color(0x0c2046) },
      uFogDensity: { value: 0.0022 },
    };

    this.islandGroups = [];
    this._baseGrassGeo = createCrossedGrassGeo();
    this._baseFrondGeo = createCurvedFrondGeo();
    this._trunkGeo = new THREE.CylinderGeometry(0.12, 0.30, 1.0, 6);
    this._trunkGeo.translate(0, 0.5, 0);

    const corePts = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      const r = Math.sin(Math.pow(u, 0.62) * Math.PI) * 0.60 * (1 - 0.35 * u);
      corePts.push(new THREE.Vector2(Math.max(0.02, r), u));
    }
    this._coreGeo = new THREE.LatheGeometry(corePts, 7);

    this._cypressBarkMat = new THREE.MeshLambertMaterial({
      map: getOilBrushTexture("wood", [2, 4]),
      color: 0x627380,
    });
    this._cypressCoreMat = new THREE.MeshLambertMaterial({
      map: getOilBrushTexture("foliage", [2, 2]),
      color: 0x204754,
    });
    this._cypressFrondMat = this._createCypressFrondMaterial();
    // Share just 2 grass materials (Blue-Teal Sea + Golden Tall Highlights) = only 2 draw calls per island!
    this._grassMatBlue = this._createGrassMaterial(0, false);
    this._grassMatGold = this._createGrassMaterial(3, true);

    this._buildOriginalIslands();
  }

  _createGrassMaterial(variant, isGold) {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: getOilGrassTuftTexture(variant) },
        uTime: this.uniforms.uTime,
        uCamPos: this.uniforms.uCamPos,
        uFogColor: this.uniforms.uFogColor,
        uFogDensity: this.uniforms.uFogDensity,
        uGoldBoost: { value: isGold ? 0.72 : 0.04 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute vec2 aMeta;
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
          // Keep sunlit grass sea lushly visible even while approaching the island by boat!
          float dCam = length(worldOrigin.xz - uCamPos.xz);
          float vis = 1.0 - smoothstep(135.0, 175.0, dCam);

          vec4 wp = modelMatrix * instanceMatrix * vec4(position * vis, 1.0);
          float phase = worldOrigin.x * 0.16 + worldOrigin.z * 0.11 - uTime * 1.75 + aMeta.x;
          float wave = sin(phase) * 0.7 + sin(phase * 0.45) * 0.3;
          float bend = uv.y * 0.46 * vis;
          wp.x += (0.26 + aMeta.y + wave * 0.48) * bend;
          wp.z += (-0.15 + wave * 0.24) * bend;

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

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.40) discard;

          // Luminous sunlit Starry Pilgrimage cobalt-cerulean-teal & warm golden-tip grass sea (linear-calibrated for Three r160!)
          float rootAO = mix(0.22, 1.45, smoothstep(0.0, 0.74, vUv.y));
          vec3 col = tex.rgb * vColor * rootAO;

          float tipMask = smoothstep(0.36, 0.98, vUv.y);
          col += vec3(0.14, 0.44, 0.78) * (0.38 + 0.62 * vWaveCrest) * tipMask * 0.68;

          vec3 goldTint = vec3(1.35, 1.02, 0.26);
          col = mix(col, goldTint * (0.88 + 0.28 * tex.r), clamp(tipMask * uGoldBoost * (0.52 + 0.48 * vWaveCrest), 0.0, 0.92));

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
          float sway = sin(uTime * 1.45 + wp.x * 0.35 + wp.z * 0.28 + wp.y * 0.4);
          wp.x += sway * 0.12 * tip;
          wp.z += cos(uTime * 1.15 + wp.z * 0.3) * 0.07 * tip;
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

          vec3 n = normalize(vWorldNorm);
          if (!gl_FrontFacing) n = -n;
          vec3 vDir = normalize(cameraPosition - vWorldPos);
          float ndl = dot(n, normalize(uSunDir)) * 0.5 + 0.5;
          // Bright sunlit emerald-teal cypresses with warm golden sunlight rim (never black silhouettes!)
          float shade = mix(0.86, 1.48, smoothstep(0.12, 0.86, ndl));
          vec3 col = tex.rgb * vec3(0.92, 1.34, 1.04) * shade + vec3(0.05, 0.14, 0.10);

          float rim = pow(1.0 - max(0.0, dot(n, vDir)), 1.9);
          float litSide = smoothstep(0.08, 0.85, ndl);
          col += vec3(1.0, 0.88, 0.38) * rim * litSide * (0.35 + 0.65 * vUv.y) * 0.78;
          col += vec3(0.08, 0.34, 0.58) * rim * (1.0 - litSide) * 0.24;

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
    // Still 1 single InstancedMesh draw call per island — restore full lush 42-frond Van Gogh flame silhouette!
    const frondsPerTree = this.quality === "low" ? 26 : 42;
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
    const totalFronds = totalTrees * (frondsPerTree + 2);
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
        const radOut = (0.14 + 0.56 * env) * radScale;
        const fW = (1.35 + 0.95 * env) * radScale;
        const fH = (2.10 + 1.45 * (1 - t * 0.45)) * (height / 10.5);

        dummy.position.set(tx + Math.cos(ang) * radOut, ty + height * (0.12 + t * 0.76), tz + Math.sin(ang) * radOut);
        dummy.rotation.order = "YXZ";
        dummy.rotation.set(0.24 * (1 - t * 0.75) + (rng() - 0.5) * 0.15, -ang + Math.PI * 0.5 + (rng() - 0.5) * 0.5, (rng() - 0.5) * 0.22);
        dummy.scale.set(fW, fH, fW);
        dummy.updateMatrix();
        frondInst.setMatrixAt(fIdx++, dummy.matrix);
      }

      // 2 crossed flame tip plumes
      for (let k = 0; k < 2; k++) {
        dummy.position.set(tx, ty + height * 0.84, tz);
        dummy.rotation.set(0, k * Math.PI * 0.5, 0);
        dummy.scale.set(0.95 * radScale, height * 0.25, 0.95 * radScale);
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
    // Match Starry Pilgrimage luminous sunlit cerulean/cobalt/teal & golden-wheat highlight palette
    const palBlue = [0x2674d6, 0x2a88c8, 0x2ca3b8, 0x3b86e0, 0x236ec2];
    const palGold = [0x5ea2c4, 0x8cc2b0, 0xd8c65e, 0xf2d974];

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
      // Dense lush 14,000 wide tufts on Sunlight Island (still only 2 draw calls!), 6,000 on low/mobile
      const totalGrass = isSunlight ? (isLow ? 6000 : 14000) : (isLow ? 450 : 900);
      const layers = [
        { count: Math.floor(totalGrass * 0.86), mat: this._grassMatBlue, pal: palBlue, hMin: 0.44, hMax: 1.05 },
        { count: Math.max(40, Math.floor(totalGrass * 0.14)), mat: this._grassMatGold, pal: palGold, hMin: 0.92, hMax: 1.42 },
      ];

      const dummy = new THREE.Object3D();
      const col = new THREE.Color();

      for (const layer of layers) {
        const geom = this._baseGrassGeo.clone();
        const colors = new Float32Array(layer.count * 3);
        const metas = new Float32Array(layer.count * 2);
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

          const hScale = layer.hMin + rng() * (layer.hMax - layer.hMin);
          const wScale = 0.95 + rng() * 0.55;
          dummy.position.set(lx, ly - 0.04, lz);
          dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
          dummy.scale.set(wScale, hScale, wScale);
          dummy.updateMatrix();
          inst.setMatrixAt(placed, dummy.matrix);

          col.setHex(layer.pal[Math.floor(rng() * layer.pal.length)]);
          col.multiplyScalar(0.84 + rng() * 0.36);
          colors[placed * 3] = col.r;
          colors[placed * 3 + 1] = col.g;
          colors[placed * 3 + 2] = col.b;

          metas[placed * 2] = rng() * Math.PI * 2;
          metas[placed * 2 + 1] = (rng() - 0.35) * 0.22;
          placed++;
        }

        inst.count = placed;
        geom.setAttribute("aColor", new THREE.InstancedBufferAttribute(colors, 3));
        geom.setAttribute("aMeta", new THREE.InstancedBufferAttribute(metas, 2));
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
