// 《疯狂捉英鱼 / Crazy EngFish》Central Continent V3 — GPU Instanced Lush Flora,
// Swaying Emerald Grass Sea, Golden Wheat Sea, Dense Mediterranean Forest & Horizon Sea Vista!
//
// Performance & Art Architecture:
// - 14,000+ swaying Zelda emerald grass tufts in ONE single InstancedMesh (1 draw call!)
// - 10,500+ swaying golden sunlit wheat stalks blanketing Pastoral Farmland in ONE InstancedMesh (1 draw call!)
// - 420+ lush broadleaf trees, cypresses, palms, blooming bushes & wildflower clusters batched into GPU InstancedMesh
//   using the real Wave 1B CC0 GLB geometries (~8 draw calls TOTAL for the ENTIRE island forest!)
// - Distant scenic horizon castle-islet & gentle sailboat out on the southern sea (matching Shot 01: 出生·面向大海!)

import * as THREE from "three";
import { registerContinentModule } from "./continentHub.js";
import { CONTINENT_DISTRICT_BY_ID } from "../data/centralContinentLayout.js";
import { STYLIZED_TIME } from "../world/stylizedMaterials.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Creates a 2-crossed-blade wide grass or wheat tuft geometry (6 triangles per tuft, lush from every angle!). */
function createCrossedTuftGeometry({ width = 0.62, height = 0.72, curve = 0.14 } = {}) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const blades = 2;
  let vi = 0;
  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * Math.PI + (b * 0.19);
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const hw = width * 0.5;
    const hMid = height * 0.52;
    const bend = curve * (b % 2 === 0 ? 1 : -0.8);
    // 5 verts per tapered blade: base-L, base-R, mid-L, mid-R, tip
    const pts = [
      [-hw * c, -0.06, -hw * s, 0, 0],
      [hw * c, -0.06, hw * s, 1, 0],
      [-hw * 0.62 * c + bend * s, hMid, -hw * 0.62 * s - bend * c, 0.15, 0.55],
      [hw * 0.62 * c + bend * s, hMid, hw * 0.62 * s - bend * c, 0.85, 0.55],
      [bend * 1.9 * s, height, -bend * 1.9 * c, 0.5, 1.0],
    ];
    for (const p of pts) {
      positions.push(p[0], p[1], p[2]);
      uvs.push(p[3], p[4]);
    }
    indices.push(vi, vi + 1, vi + 3, vi, vi + 3, vi + 2, vi + 2, vi + 3, vi + 4);
    vi += 5;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createWindFoliageMaterial({ baseHex, tipHex, windAmp = 0.24, windSpeed = 2.2, maxDist = 170 }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: STYLIZED_TIME,
      uBaseColor: { value: new THREE.Color(baseHex) },
      uTipColor: { value: new THREE.Color(tipHex) },
      uFogColor: { value: new THREE.Color(0xbceef7) },
      uFogDensity: { value: 0.00058 },
      uWindAmp: { value: windAmp },
      uWindSpeed: { value: windSpeed },
      uMaxDist: { value: maxDist },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWindAmp;
      uniform float uWindSpeed;
      uniform float uMaxDist;
      varying float vTip;
      varying vec3 vInstColor;
      varying float vFogDepth;
      varying float vFade;
      void main() {
        vTip = uv.y;
        #ifdef USE_INSTANCING_COLOR
          vInstColor = instanceColor;
        #else
          vInstColor = vec3(1.0);
        #endif
        vec4 worldBase = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float camDist = length(cameraPosition.xz - worldBase.xz);
        vFade = 1.0 - smoothstep(uMaxDist * 0.72, uMaxDist, camDist);

        vec3 p = position;
        float swayPhase = worldBase.x * 0.14 + worldBase.z * 0.11 + uTime * uWindSpeed;
        float gust = sin(swayPhase) * 0.72 + sin(swayPhase * 1.9 + 1.3) * 0.28;
        float bend = uv.y * uv.y * uWindAmp * vFade;
        p.x += gust * bend;
        p.z += cos(swayPhase * 0.85) * bend * 0.65;
        p *= max(0.001, vFade);

        vec4 worldPos = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uTipColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying float vTip;
      varying vec3 vInstColor;
      varying float vFogDepth;
      varying float vFade;
      void main() {
        if (vFade < 0.04) discard;
        vec3 col = mix(uBaseColor, uTipColor, smoothstep(0.08, 0.96, vTip)) * vInstColor;
        // Subtle sunlit tip glow like Breath of the Wild & Studio Ghibli meadows
        col += vec3(0.08, 0.09, 0.02) * pow(vTip, 2.2);
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Extracts all sub-meshes from a loaded Wave 1B GLB template and renders N world placements
 * split into 4 spatial quadrants (SW/SE/NW/NE) with real bounding spheres & `frustumCulled = true`
 * so Three.js automatically skips 65–100% of out-of-view forest/foliage triangles!
 */
export function mountGlbAsInstancedBatch(parent, glbRoot, placements, { castShadow = false, receiveShadow = true, tintColor = null, splitQuadrants = true } = {}) {
  if (!glbRoot || !placements.length) return [];
  glbRoot.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(glbRoot.matrixWorld).invert();
  const subMeshes = [];
  glbRoot.traverse((obj) => {
    if (obj.isMesh && obj.geometry && obj.material) {
      const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
      subMeshes.push({ geometry: obj.geometry, material: obj.material, relMat });
    }
  });
  if (!subMeshes.length) return [];

  // Partition into a tight 3x3 spatial grid (each cell ~145m x 110m, small boundingSphere!)
  // so Three.js cleanly frustum-culls 100% of out-of-view forest & buildings behind the camera!
  let buckets;
  if (splitQuadrants && placements.length >= 9) {
    const cellMap = new Map();
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const gx = p.x < -80 ? 0 : p.x > 80 ? 2 : 1;
      const gz = p.z < -250 ? 0 : p.z > -140 ? 2 : 1;
      const key = gx * 3 + gz;
      let list = cellMap.get(key);
      if (!list) { list = []; cellMap.set(key, list); }
      list.push(p);
    }
    buckets = [...cellMap.values()];
  } else {
    buckets = [placements];
  }

  const created = [];
  const mPlace = new THREE.Matrix4();
  const mFinal = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  for (let s = 0; s < subMeshes.length; s++) {
    const sm = subMeshes[s];
    let mat = sm.material;
    if (tintColor && !Array.isArray(mat) && mat.color) {
      mat = mat.clone();
      mat.color.lerp(tintColor, 0.35);
    }
    for (let b = 0; b < buckets.length; b++) {
      const list = buckets[b];
      if (!list.length) continue;
      const inst = new THREE.InstancedMesh(sm.geometry, mat, list.length);
      inst.castShadow = castShadow;
      inst.receiveShadow = receiveShadow;
      inst.frustumCulled = true;

      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        pos.set(p.x, p.y, p.z);
        q.setFromAxisAngle(up, p.rotY || 0);
        const sy = p.scaleY ?? p.scale ?? 1;
        const sxz = p.scale ?? 1;
        scl.set(sxz, sy, sxz);
        mPlace.compose(pos, q, scl);
        mFinal.multiplyMatrices(mPlace, sm.relMat);
        inst.setMatrixAt(i, mFinal);
        const pad = 10 * sxz;
        if (p.x - pad < minX) minX = p.x - pad;
        if (p.x + pad > maxX) maxX = p.x + pad;
        if (p.y - 2 < minY) minY = p.y - 2;
        if (p.y + 18 * sy > maxY) maxY = p.y + 18 * sy;
        if (p.z - pad < minZ) minZ = p.z - pad;
        if (p.z + pad > maxZ) maxZ = p.z + pad;
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.boundingBox = new THREE.Box3(new THREE.Vector3(minX, minY, minZ), new THREE.Vector3(maxX, maxY, maxZ));
      inst.boundingSphere = new THREE.Sphere();
      inst.boundingBox.getBoundingSphere(inst.boundingSphere);
      parent.add(inst);
      created.push(inst);
    }
  }
  return created;
}

/** Distant Horizon Scenic Castle-Islet & Sailboat (Shot 01: 出生·面向大海 picturesque background!). */
function buildHorizonSeaVista(group) {
  const vista = new THREE.Group();
  vista.name = "horizon_sea_vista";

  // Distant turquoise-mist castle island at z = +295 (framed right ahead of spawn looking South!)
  const islGroup = new THREE.Group();
  islGroup.position.set(16, -0.5, 295);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8ea388, roughness: 0.92 });
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xe6cf93, roughness: 0.92 });
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xf0eadc, roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xd05336, roughness: 0.7 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(28, 36, 4.5, 16), sandMat);
  base.position.y = 1.5;
  const hill = new THREE.Mesh(new THREE.ConeGeometry(26, 22, 14), rockMat);
  hill.position.set(0, 12, 0);
  const keep = new THREE.Mesh(new THREE.BoxGeometry(10, 11, 9), towerMat);
  keep.position.set(0, 23, 0);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 12, 10), towerMat);
  spire.position.set(-4.2, 27, 1.5);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(3.4, 7.5, 10), roofMat);
  cone.position.set(-4.2, 36.5, 1.5);
  const cone2 = new THREE.Mesh(new THREE.ConeGeometry(4.2, 7.0, 8), roofMat);
  cone2.position.set(3.2, 32, -1.2);
  islGroup.add(base, hill, keep, spire, cone, cone2);
  vista.add(islGroup);

  // Second gentle green twin sea-islet to the southwest horizon
  const isl2 = new THREE.Group();
  isl2.position.set(-195, -0.5, 245);
  const h2 = new THREE.Mesh(new THREE.ConeGeometry(32, 18, 12), rockMat);
  h2.position.y = 8;
  isl2.add(h2);
  vista.add(isl2);

  // Drifting scenic white-sailed schooner out on the bay (visible straight ahead from spawn!)
  const boat = new THREE.Group();
  boat.position.set(42, 0.2, 92);
  boat.rotation.y = -0.65;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.6, 8.2), new THREE.MeshStandardMaterial({ color: 0x7b4e2b, roughness: 0.82 }));
  hull.position.y = 0.6;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 9.5, 6), new THREE.MeshStandardMaterial({ color: 0x5c391f, roughness: 0.85 }));
  mast.position.set(0, 5.4, 0);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 6.8), new THREE.MeshStandardMaterial({ color: 0xfdf8ec, side: THREE.DoubleSide, roughness: 0.72 }));
  sail.position.set(0.3, 6.2, 0.2);
  sail.rotation.y = Math.PI * 0.5;
  boat.add(hull, mast, sail);
  vista.add(boat);

  group.add(vista);
  return { vista, boat };
}

export function createContinentFoliage(ctx) {
  const group = new THREE.Group();
  group.name = "central_continent_v3_foliage";

  const quality = ctx.quality || "high";
  const rng = mulberry32(20261213);
  const D_FARM = CONTINENT_DISTRICT_BY_ID.pastoral_farmland;
  const D_MARKET = CONTINENT_DISTRICT_BY_ID.medieval_market;
  const D_TOWN = CONTINENT_DISTRICT_BY_ID.mediterranean_town;
  const D_VALLEY = CONTINENT_DISTRICT_BY_ID.forest_valley;
  const D_CASTLE = CONTINENT_DISTRICT_BY_ID.mountaintop_castle;
  const D_LIGHTHOUSE = CONTINENT_DISTRICT_BY_ID.cliff_lighthouse;
  const D_WINDMILL = CONTINENT_DISTRICT_BY_ID.windmill_workshop;

  // Helper: partition large foliage fields into 4 frustum-culled spatial quadrants (SW/SE/NW/NE)
  // so out-of-view grass/wheat is skipped 100% by Three.js before hitting the GPU!
  const mountQuadrantFoliage = (namePrefix, geo, mat, entries) => {
    const buckets = [[], [], [], []];
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const qIdx = (e.x >= 0 ? 1 : 0) + (e.z >= -180 ? 2 : 0);
      buckets[qIdx].push(e);
    }
    const meshes = [];
    for (let b = 0; b < 4; b++) {
      const list = buckets[b];
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.name = `${namePrefix}_q${b}`;
      im.frustumCulled = true;
      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        im.setMatrixAt(i, e.matrix);
        im.setColorAt(i, e.color);
        if (e.x - 1.5 < minX) minX = e.x - 1.5;
        if (e.x + 1.5 > maxX) maxX = e.x + 1.5;
        if (e.y - 0.5 < minY) minY = e.y - 0.5;
        if (e.y + 2.2 > maxY) maxY = e.y + 2.2;
        if (e.z - 1.5 < minZ) minZ = e.z - 1.5;
        if (e.z + 1.5 > maxZ) maxZ = e.z + 1.5;
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.boundingBox = new THREE.Box3(new THREE.Vector3(minX, minY, minZ), new THREE.Vector3(maxX, maxY, maxZ));
      im.boundingSphere = new THREE.Sphere();
      im.boundingBox.getBoundingSphere(im.boundingSphere);
      group.add(im);
      meshes.push(im);
    }
    return meshes;
  };

  // =========================================================================
  // 1. SWAYING EMERALD ZELDA GRASS SEA (8,500 wider lush tufts -> 4 frustum-culled quadrants!)
  // =========================================================================
  const grassTarget = quality === "low" ? 4000 : 8500;
  const grassGeo = createCrossedTuftGeometry({ width: 1.24, height: 0.70, curve: 0.17 });
  const grassMat = createWindFoliageMaterial({
    baseHex: 0x459930,
    tipHex: 0x9ce84c,
    windAmp: 0.22,
    windSpeed: 2.35,
    maxDist: quality === "low" ? 95 : 140,
  });

  const grassEntries = [];
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  let tries = 0;
  while (grassEntries.length < grassTarget && tries < grassTarget * 5) {
    tries++;
    const wx = -245 + rng() * 500;
    const wz = -365 + rng() * 330;
    const info = ctx.sampleSurfaceInfo(wx, wz);
    if (!info.walkable || info.y < 2.2 || info.slope > 0.72) continue;
    if (info.roadMask > 0.22 || info.plazaMask > 0.32 || info.streamMask > 0.18 || info.farmMask > 0.25) continue;
    if (info.beachMask > 0.55) continue;

    dummy.position.set(wx, info.y - 0.06, wz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const sc = 0.78 + rng() * 0.80;
    dummy.scale.set(sc, sc * (0.85 + rng() * 0.45), sc);
    dummy.updateMatrix();

    const hueShift = (rng() - 0.5) * 0.14;
    cTmp.setRGB(0.92 + hueShift, 1.0 + hueShift * 0.4, 0.88);
    grassEntries.push({ x: wx, y: info.y, z: wz, matrix: dummy.matrix.clone(), color: cTmp.clone() });
  }
  const grassMeshes = mountQuadrantFoliage("continent_emerald_grass_sea", grassGeo, grassMat, grassEntries);

  // =========================================================================
  // 2. SWAYING GOLDEN SUNLIT WHEAT SEA IN PASTORAL FARMLAND (4,800 wider stalks -> frustum-culled!)
  // =========================================================================
  const wheatTarget = quality === "low" ? 2400 : 4800;
  const wheatGeo = createCrossedTuftGeometry({ width: 0.80, height: 1.22, curve: 0.20 });
  const wheatMat = createWindFoliageMaterial({
    baseHex: 0xb6811d,
    tipHex: 0xffe266,
    windAmp: 0.34,
    windSpeed: 2.05,
    maxDist: quality === "low" ? 130 : 210,
  });

  const wheatEntries = [];
  tries = 0;
  while (wheatEntries.length < wheatTarget && tries < wheatTarget * 4) {
    tries++;
    const wx = D_FARM.center.x - 68 + rng() * 136;
    const wz = D_FARM.center.z - 58 + rng() * 114;
    if (Math.hypot(wx - (-146), wz - (-152)) < 11) continue;
    if (Math.hypot(wx - (-118), wz - (-172)) < 10) continue;
    const info = ctx.sampleSurfaceInfo(wx, wz);
    if (!info.walkable || info.y < 6.0 || info.slope > 0.62) continue;
    if (info.roadMask > 0.16 || info.plazaMask > 0.2) continue;
    const distFarm = Math.hypot((wx - D_FARM.center.x) / 68, (wz - D_FARM.center.z) / 56);
    if (distFarm > 1.0) continue;

    dummy.position.set(wx, info.y - 0.05, wz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const sc = 0.88 + rng() * 0.56;
    dummy.scale.set(sc, sc * (0.9 + rng() * 0.35), sc);
    dummy.updateMatrix();

    const g = 0.90 + rng() * 0.22;
    cTmp.setRGB(g * 1.05, g * 0.98, g * 0.82);
    wheatEntries.push({ x: wx, y: info.y, z: wz, matrix: dummy.matrix.clone(), color: cTmp.clone() });
  }
  const wheatMeshes = mountQuadrantFoliage("continent_golden_wheat_sea", wheatGeo, wheatMat, wheatEntries);

  // =========================================================================
  // 3. GPU-INSTANCED DENSE MEDITERRANEAN FOREST, PALMS, BUSHES & WILDFLOWERS
  //    Uses real Wave 1B CC0 GLB geometries in ~8 GPU InstancedMesh Draw Calls!
  // =========================================================================
  const broadleafSpots = [];
  const cypressSpots = [];
  const palmSpots = [];
  const bushSpots = [];
  const flowerSpots = [];

  const isClearOfBuildingsAndSpawn = (wx, wz) => {
    // Keep spawn sea vista, main cobblestone plazas, castle courtyard & lighthouse tip unobstructed
    if (Math.hypot(wx - 0, wz - (-54)) < 15) return false;
    if (Math.hypot(wx - D_MARKET.center.x, wz - D_MARKET.center.z) < 26) return false;
    if (Math.hypot(wx - D_CASTLE.center.x, wz - D_CASTLE.center.z) < 25) return false;
    if (Math.hypot(wx - D_LIGHTHOUSE.center.x, wz - D_LIGHTHOUSE.center.z) < 12) return false;
    if (Math.hypot(wx - D_WINDMILL.center.x, wz - D_WINDMILL.center.z) < 13) return false;
    if (wx > 22 && wx < 170 && wz > -96 && wz < -20) return false; // Keep shipyard & harbor bay clear
    return true;
  };

  // A. Dense Lush Broadleaf Trees (~145 fuller-crown trees at 590 tris each, 3x3 frustum-culled!)
  const treeTarget = quality === "low" ? 90 : 145;
  tries = 0;
  while (broadleafSpots.length < treeTarget && tries < treeTarget * 12) {
    tries++;
    let wx, wz;
    if (rng() < 0.48) {
      wx = D_VALLEY.center.x - 68 + rng() * 145;
      wz = D_VALLEY.center.z - 98 + rng() * 178;
    } else if (rng() < 0.76) {
      // Mountain slopes & shoulders richly framing the Fairytale Castle!
      const ang = rng() * Math.PI * 2;
      const rad = 26 + rng() * 82;
      wx = D_CASTLE.center.x + Math.cos(ang) * rad * 1.38;
      wz = D_CASTLE.center.z + Math.sin(ang) * rad * 0.88;
    } else {
      wx = -225 + rng() * 465;
      wz = -325 + rng() * 255;
    }
    if (!isClearOfBuildingsAndSpawn(wx, wz)) continue;
    const info = ctx.sampleSurfaceInfo(wx, wz);
    if (!info.walkable || info.y < 2.8 || info.slope > 0.92) continue;
    if (info.roadMask > 0.14 || info.plazaMask > 0.34 || info.streamMask > 0.14 || info.farmMask > 0.36) continue;
    if (Math.hypot((wx - D_TOWN.center.x) / 52, (wz - D_TOWN.center.z) / 36) < 0.80 && rng() < 0.84) continue;

    let tooClose = false;
    for (let k = Math.max(0, broadleafSpots.length - 45); k < broadleafSpots.length; k++) {
      if (Math.hypot(broadleafSpots[k].x - wx, broadleafSpots[k].z - wz) < 6.8) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    broadleafSpots.push({
      x: wx,
      y: info.y - 0.24,
      z: wz,
      rotY: rng() * Math.PI * 2,
      scale: 1.45 + rng() * 0.82,
    });
  }

  // B. Tall Mediterranean Cypresses (~56 iconic spires — 3x3 frustum-culled!)
  const cypressTarget = quality === "low" ? 36 : 56;
  tries = 0;
  while (cypressSpots.length < cypressTarget && tries < cypressTarget * 12) {
    tries++;
    const wx = -230 + rng() * 475;
    const wz = -335 + rng() * 265;
    if (!isClearOfBuildingsAndSpawn(wx, wz)) continue;
    const info = ctx.sampleSurfaceInfo(wx, wz);
    if (!info.walkable || info.y < 3.5 || info.slope > 0.90) continue;
    if (info.roadMask > 0.16 || info.plazaMask > 0.45 || info.streamMask > 0.16 || info.farmMask > 0.45) continue;
    cypressSpots.push({
      x: wx,
      y: info.y - 0.18,
      z: wz,
      rotY: rng() * Math.PI * 2,
      scale: 1.22 + rng() * 0.68,
    });
  }

  // C. Warm Beach Coconut Palms (~42 palms curving gracefully along Sunny Grand Beach & Harbor promontory!)
  const palmTarget = 42;
  tries = 0;
  while (palmSpots.length < palmTarget && tries < 600) {
    tries++;
    const wx = -195 + rng() * 245;
    const wz = -92 + rng() * 54;
    if (Math.hypot(wx - 0, wz - (-54)) < 13) continue; // Keep exact spawn viewpoint open!
    if (wx > 20 && wx < 84 && wz > -90) continue; // Keep shipyard slipway open
    const info = ctx.sampleSurfaceInfo(wx, wz);
    if (!info.walkable || info.y < 1.2 || info.y > 6.5 || info.slope > 0.55) continue;
    if (info.roadMask > 0.18 || info.plazaMask > 0.35) continue;
    let close = false;
    for (const p of palmSpots) {
      if (Math.hypot(p.x - wx, p.z - wz) < 6.8) { close = true; break; }
    }
    if (close) continue;
    palmSpots.push({
      x: wx,
      y: info.y - 0.12,
      z: wz,
      rotY: rng() * Math.PI * 2,
      scale: 0.90 + rng() * 0.52,
    });
  }

  // D. Blooming Flower Bushes (~110 at 280 tris) & Vibrant Wildflower Clusters (~52 accent beds)
  for (let i = 0; i < 600 && bushSpots.length < (quality === "low" ? 70 : 110); i++) {
    const wx = -225 + rng() * 460;
    const wz = -315 + rng() * 265;
    if (!isClearOfBuildingsAndSpawn(wx, wz)) continue;
    const info = ctx.sampleSurfaceInfo(wx, wz);
    if (!info.walkable || info.y < 1.7 || info.slope > 0.75) continue;
    if (info.roadMask > 0.22 || info.streamMask > 0.18 || info.farmMask > 0.35) continue;
    bushSpots.push({
      x: wx,
      y: info.y - 0.08,
      z: wz,
      rotY: rng() * Math.PI * 2,
      scale: 0.85 + rng() * 0.68,
    });
  }
  for (let i = 0; i < 500 && flowerSpots.length < (quality === "low" ? 32 : 52); i++) {
    const wx = -215 + rng() * 445;
    const wz = -300 + rng() * 250;
    if (!isClearOfBuildingsAndSpawn(wx, wz)) continue;
    const info = ctx.sampleSurfaceInfo(wx, wz);
    if (!info.walkable || info.y < 1.8 || info.slope > 0.72) continue;
    if (info.roadMask > 0.20 || info.plazaMask > 0.38 || info.streamMask > 0.18) continue;
    flowerSpots.push({
      x: wx,
      y: info.y - 0.05,
      z: wz,
      rotY: rng() * Math.PI * 2,
      scale: 1.05 + rng() * 0.75,
    });
  }

  // Load each of the 5 unique Wave 1B foliage templates ONCE and batch into GPU InstancedMesh!
  let disposed = false;
  const instancedBatches = [];
  const loadBatch = (assetId, spots, opts) => {
    if (!ctx.loadAsset || !spots.length) return;
    ctx.loadAsset(assetId, { preservePivot: true, castShadow: Boolean(opts?.castShadow) }).then((tpl) => {
      if (disposed || !tpl || !group.parent) return;
      const created = mountGlbAsInstancedBatch(group, tpl, spots, opts);
      instancedBatches.push(...created);
    }).catch(() => {});
  };

  loadBatch("nature/broadleaf_tree", broadleafSpots, { castShadow: false, receiveShadow: true, tintColor: new THREE.Color(0x58c442) });
  loadBatch("nature/mediterranean_cypress", cypressSpots, { castShadow: false, receiveShadow: true });
  loadBatch("nature/island_palm_tree", palmSpots, { castShadow: false, receiveShadow: true });
  loadBatch("nature/lush_bush_flowers", bushSpots, { castShadow: false, receiveShadow: true });
  loadBatch("nature/wildflower_cluster", flowerSpots, { castShadow: false, receiveShadow: false });

  // Distant scenic horizon castle-islet & white-sailed boat out on southern bay (Shot 01!)
  const horizonVista = buildHorizonSeaVista(group);

  let animT = 0;
  function update(dt) {
    animT += Math.min(dt || 0, 0.05);
    let sc = group.parent;
    while (sc && !sc.isScene) sc = sc.parent;
    if (sc?.fog) {
      grassMat.uniforms.uFogColor.value.copy(sc.fog.color);
      grassMat.uniforms.uFogDensity.value = sc.fog.density;
      wheatMat.uniforms.uFogColor.value.copy(sc.fog.color);
      wheatMat.uniforms.uFogDensity.value = sc.fog.density;
    }
    if (horizonVista?.boat) {
      horizonVista.boat.position.x = 42 + Math.sin(animT * 0.14) * 14;
      horizonVista.boat.position.y = 0.18 + Math.sin(animT * 1.4) * 0.18;
      horizonVista.boat.rotation.z = Math.sin(animT * 1.1) * 0.04;
    }
  }

  function dispose() {
    disposed = true;
    grassGeo.dispose();
    grassMat.dispose();
    wheatGeo.dispose();
    wheatMat.dispose();
    for (const im of [...grassMeshes, ...wheatMeshes, ...instancedBatches]) {
      if (im.parent) im.parent.remove(im);
      im.dispose?.();
    }
    if (group.parent) group.parent.remove(group);
  }

  return {
    id: "continentFoliage",
    group,
    colliders: [],
    occluders: [],
    walkableSurfaces: [],
    interactables: [],
    update,
    dispose,
    getStats: () => ({
      grassTufts: grassEntries.length,
      wheatStalks: wheatEntries.length,
      broadleafTrees: broadleafSpots.length,
      cypresses: cypressSpots.length,
      palms: palmSpots.length,
      bushes: bushSpots.length,
      flowers: flowerSpots.length,
    }),
  };
}

registerContinentModule("continentFoliage", createContinentFoliage);
