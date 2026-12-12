// 《疯狂捉英鱼 / Crazy EngFish》 — Link's Awakening × Animal Crossing Cohesive Toy-Diorama Flora (V4)
// 100% Unified Blender 5.3 Glossy Sculpted Nintendo Trees, Apple Orchard, Toy Palms,
// Plump Berry Bushes, Pastel Daisy/Tulip Patches & Smooth Mossy Boulders (ZERO spiky green grass triangles!).

import * as THREE from "three";
import { registerContinentModule } from "./continentHub.js";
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

/**
 * Extracts all sub-meshes from a loaded GLB template and renders N world placements
 * cleanly into GPU InstancedMesh batches with real bounding spheres & frustum culling!
 */
export function mountGlbAsInstancedBatch(parent, glbRoot, placements, { castShadow = true, receiveShadow = true, tintColor = null, splitQuadrants = false } = {}) {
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

  let buckets;
  if (splitQuadrants && placements.length >= 10) {
    const cellMap = new Map();
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const gx = p.x < -16 ? 0 : p.x > 16 ? 2 : 1;
      const gz = p.z < -95 ? 0 : p.z > -66 ? 2 : 1;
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
      mat.color.lerp(tintColor, 0.25);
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
        const pad = 6 * sxz;
        if (p.x - pad < minX) minX = p.x - pad;
        if (p.x + pad > maxX) maxX = p.x + pad;
        if (p.y - 2 < minY) minY = p.y - 2;
        if (p.y + 12 * sy > maxY) maxY = p.y + 12 * sy;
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

/** Tiny swaying golden miniature wheat patch strictly inside the West Orchard Windmill garden! */
function buildMiniWheatPlot(ctx, group) {
  const rng = mulberry32(88421);
  const positions = [-0.14, 0, 0, 0.14, 0, 0, 0, 0.72, 0.08, 0, 0, -0.14, 0, 0, 0.14, 0.08, 0.72, 0];
  const uvs = [0, 0, 1, 0, 0.5, 1, 0, 0, 1, 0, 0.5, 1];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex([0, 1, 2, 3, 4, 5]);
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: STYLIZED_TIME },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying float vTip;
      void main() {
        vTip = uv.y;
        vec4 wb = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 p = position;
        float sway = sin(wb.x * 0.45 + wb.z * 0.45 + uTime * 2.3) * 0.16 * uv.y * uv.y;
        p.x += sway;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vTip;
      void main() {
        vec3 col = mix(vec3(0.76, 0.54, 0.14), vec3(1.0, 0.88, 0.36), smoothstep(0.1, 0.95, vTip));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const entries = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 1600 && entries.length < 950; i++) {
    const wx = -44 + rng() * 16;
    const wz = -93 + rng() * 11;
    const info = ctx.sampleSurfaceInfo(wx, wz);
    if (!info.walkable || info.roadMask > 0.18 || info.y < 4.4) continue;
    dummy.position.set(wx, info.y - 0.04, wz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const sc = 0.85 + rng() * 0.45;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    entries.push(dummy.matrix.clone());
  }
  const inst = new THREE.InstancedMesh(geo, mat, entries.length);
  inst.name = "diorama_mini_wheat";
  for (let i = 0; i < entries.length; i++) inst.setMatrixAt(i, entries[i]);
  inst.instanceMatrix.needsUpdate = true;
  inst.boundingBox = new THREE.Box3(new THREE.Vector3(-46, 4, -95), new THREE.Vector3(-26, 8, -80));
  inst.boundingSphere = new THREE.Sphere();
  inst.boundingBox.getBoundingSphere(inst.boundingSphere);
  inst.frustumCulled = true;
  group.add(inst);
  return { inst, geo, mat };
}

export function createContinentFoliage(ctx) {
  const group = new THREE.Group();
  group.name = "diorama_v4_flora";
  const rng = mulberry32(20261214);

  const groundY = (x, z) => {
    const info = ctx.sampleSurfaceInfo(x, z);
    return Number.isFinite(info?.y) ? info.y : 2.2;
  };

  // Curated hero clearing zones (keep cottages, plaza, roads, fountain, pier, windmill, bridge & spawn super crisp!)
  const BUILDINGS_CLEAR = [
    [0, -54, 5.2], [0, -58.5, 4.2], [0, -74, 8.8],
    [-8.5, -63, 4.2], [8.5, -63, 4.2],
    [-14.5, -70, 5.6], [14.5, -70, 5.6],
    [-12.5, -83, 5.6], [12.5, -83, 5.6],
    [-23.5, -60, 5.6], [22.5, -58, 5.6],
    [-22, -93, 5.6], [22, -95, 5.6],
    [-36, -80, 6.2], [0, -114, 9.5],
    [42, -58, 5.8], [29, -76, 6.2], [29, -101, 6.0],
  ];
  const isClear = (wx, wz, extraPad = 0) => {
    for (let i = 0; i < BUILDINGS_CLEAR.length; i++) {
      const [bx, bz, br] = BUILDINGS_CLEAR[i];
      if (Math.hypot(wx - bx, wz - bz) < br + extraPad) return false;
    }
    return true;
  };

  // 1. Hand-placed & curated Fluffy Round Nintendo Trees framing the village square, cottages, bridge & castle!
  const roundTrees = [
    // Immediate Village Frame (visible in first & plaza shots!)
    [-19.5, -67, 1.05], [-21.5, -75, 1.12], [-18.5, -86, 1.02],
    [19.5, -67, 1.08], [20.5, -84, 1.05], [18.0, -90, 0.96],
    [-8.5, -91, 1.08], [8.5, -91, 1.12], [-14.0, -96, 1.04], [14.0, -96, 1.06],
    // East Emerald Brook & Waterfall Grove
    [35.5, -70, 1.12], [37.0, -79, 1.16], [36.0, -88, 1.10], [34.5, -97, 1.18],
    [23.0, -88, 1.02], [22.5, -103, 1.10], [37.5, -104, 1.12], [43.0, -84, 1.08],
    // North Castle Hilltop Lush Crown
    [-16.5, -106, 1.15], [16.5, -106, 1.15], [-19.0, -116, 1.18], [19.0, -116, 1.18],
    [-12.0, -124, 1.12], [12.0, -124, 1.12], [0.0, -128, 1.20], [-26.0, -105, 1.08],
    // West Perimeter behind Orchard
    [-46.0, -74, 1.12], [-48.0, -84, 1.16], [-44.0, -94, 1.12], [-34.0, -101, 1.14],
    [-27.0, -68, 0.98], [-32.0, -64, 1.05],
  ].map(([x, z, sc]) => ({ x, y: groundY(x, z) - 0.14, z, rotY: rng() * Math.PI * 2, scale: sc }));

  // 2. Glossy Red Apple Orchard Trees (West Windmill Terrace + cozy village garden accents!)
  const appleTrees = [
    [-28.5, -84, 0.98], [-30.0, -92, 1.02], [-42.5, -78, 1.05], [-43.0, -88, 1.00],
    [-38.5, -95, 1.04], [-31.0, -72, 0.96], [-41.5, -69, 0.98],
    [-18.0, -77, 0.92], [18.0, -77, 0.92], [-7.5, -86, 0.88], [7.5, -86, 0.88],
  ].map(([x, z, sc]) => ({ x, y: groundY(x, z) - 0.14, z, rotY: rng() * Math.PI * 2, scale: sc }));

  // 3. Leaning Toy Coconut Palms curving along Sunny Toy Beach & Candy Lighthouse Cape!
  const palmTrees = [
    [-12.5, -51, 0.92, 0.4], [-18.5, -50, 1.02, -0.5], [-25.0, -52, 0.96, 1.1],
    [-7.8, -48.5, 0.86, 0.9], [6.5, -50.5, 0.90, -0.8], [15.5, -52.0, 0.98, 2.2],
    [29.5, -54.0, 0.95, 1.5], [35.5, -51.5, 1.02, -0.4], [47.5, -55.0, 0.96, 0.6],
    [46.0, -64.0, 0.92, 2.5], [-31.0, -58.0, 0.94, 1.8],
  ].map(([x, z, sc, ry]) => ({ x, y: groundY(x, z) - 0.12, z, rotY: ry, scale: sc }));

  // 4. Plump Blooming Berry Bushes hugging cottage corners, market stalls, fountain & garden lanes!
  const bushSpots = [
    // Immediate Village Entry & Plaza Frame (lush coziness on frame 1!)
    [-4.8, -58.5, 1.05], [4.8, -58.5, 1.05], [-11.5, -61.0, 0.96], [11.5, -61.0, 0.96],
    [-11.2, -67.5, 0.92], [11.2, -67.5, 0.92], [-10.8, -73.0, 1.0], [10.8, -73.0, 1.0],
    [-9.5, -79.5, 0.96], [9.5, -79.5, 0.96], [-16.5, -65.5, 1.04], [16.5, -65.5, 1.04],
    [-17.2, -73.5, 0.98], [17.2, -73.5, 0.98], [-15.8, -81.0, 0.96], [15.8, -81.0, 0.96],
    [-5.5, -86.5, 0.92], [5.5, -86.5, 0.92], [25.0, -72.5, 1.02], [33.5, -72.5, 1.02],
    [25.0, -80.5, 1.02], [33.5, -80.5, 1.02], [-27.0, -76.5, 1.02], [-33.0, -84.0, 0.98],
    [37.0, -58.0, 1.02], [45.0, -61.5, 0.98], [-6.5, -108.0, 1.1], [6.5, -108.0, 1.1],
  ].map(([x, z, sc]) => ({ x, y: groundY(x, z) - 0.08, z, rotY: rng() * Math.PI * 2, scale: sc }));

  // Scatter 30 more organic blooming bushes along green edges
  for (let i = 0; i < 320 && bushSpots.length < 56; i++) {
    const wx = -48 + rng() * 98;
    const wz = -124 + rng() * 74;
    if (!isClear(wx, wz, 0.4)) continue;
    const info = ctx.sampleSurfaceInfo(wx, wz);
    if (!info.walkable || info.y < 2.1 || info.slope > 0.65) continue;
    if (info.roadMask > 0.14 || info.plazaMask > 0.25 || info.streamMask > 0.14 || info.beachMask > 0.45) continue;
    bushSpots.push({ x: wx, y: info.y - 0.08, z: wz, rotY: rng() * Math.PI * 2, scale: 0.78 + rng() * 0.42 });
  }

  // 5. Cute Pastel Daisy & Tulip Flower Patches dotting the emerald lawn & cottage paths!
  const flowerSpots = [
    [-4.2, -55.8, 1.15], [4.2, -55.8, 1.15], [-6.2, -60.2, 1.10], [6.2, -60.2, 1.10],
    [-8.5, -67.5, 1.08], [8.5, -67.5, 1.08], [-9.2, -75.5, 1.12], [9.2, -75.5, 1.12],
    [-6.0, -82.0, 1.05], [6.0, -82.0, 1.05], [-13.5, -63.0, 1.05], [13.5, -63.0, 1.05],
    [-19.5, -63.5, 1.08], [19.5, -63.5, 1.08], [23.5, -76.0, 1.15], [34.0, -76.0, 1.15],
    [-31.5, -77.0, 1.12], [-39.5, -82.0, 1.10], [38.5, -62.0, 1.10], [-4.5, -106.5, 1.15], [4.5, -106.5, 1.15],
  ].map(([x, z, sc]) => ({ x, y: groundY(x, z) - 0.04, z, rotY: rng() * Math.PI * 2, scale: sc }));

  for (let i = 0; i < 360 && flowerSpots.length < 62; i++) {
    const wx = -46 + rng() * 94;
    const wz = -120 + rng() * 68;
    if (!isClear(wx, wz, 0.2)) continue;
    const info = ctx.sampleSurfaceInfo(wx, wz);
    if (!info.walkable || info.y < 2.1 || info.slope > 0.58) continue;
    if (info.roadMask > 0.16 || info.plazaMask > 0.28 || info.streamMask > 0.15 || info.beachMask > 0.5) continue;
    flowerSpots.push({ x: wx, y: info.y - 0.04, z: wz, rotY: rng() * Math.PI * 2, scale: 0.85 + rng() * 0.45 });
  }

  // 6. Smooth Rounded Mossy Coastal Toy Boulders framing shoreline, waterfall pool & cliffs!
  const rockSpots = [
    [-21.0, -47.0, 1.15], [-29.0, -49.0, 1.35], [-11.0, -44.0, 0.78], [5.2, -45.5, 0.72],
    [29.5, -49.5, 1.18], [36.5, -47.5, 1.35], [47.5, -51.0, 1.45], [50.5, -61.0, 1.38],
    [25.5, -98.5, 1.15], [33.0, -98.5, 1.22], [25.0, -90.0, 0.85], [33.5, -86.0, 0.92],
    [-46.0, -68.0, 1.25], [-49.0, -92.0, 1.32], [-14.0, -122.0, 1.28], [14.0, -122.0, 1.28],
  ].map(([x, z, sc]) => ({ x, y: groundY(x, z) - 0.18, z, rotY: rng() * Math.PI * 2, scale: sc }));

  let disposed = false;
  const instancedBatches = [];
  const loadBatch = (dioramaId, spots, opts) => {
    if (!ctx.loadDioramaAsset || !spots.length) return;
    ctx.loadDioramaAsset(dioramaId, { castShadow: Boolean(opts?.castShadow) }).then((tpl) => {
      if (disposed || !tpl || !group.parent) return;
      const created = mountGlbAsInstancedBatch(group, tpl, spots, opts);
      instancedBatches.push(...created);
    }).catch(() => {});
  };

  loadBatch("tree_fluffy_round", roundTrees, { castShadow: true, receiveShadow: true, splitQuadrants: true });
  loadBatch("tree_fruit_apple", appleTrees, { castShadow: true, receiveShadow: true, splitQuadrants: false });
  loadBatch("tree_palm_toy", palmTrees, { castShadow: true, receiveShadow: true, splitQuadrants: false });
  loadBatch("bush_berry_flower", bushSpots, { castShadow: false, receiveShadow: true, splitQuadrants: true });
  loadBatch("flower_patch_toy", flowerSpots, { castShadow: false, receiveShadow: true, splitQuadrants: true });
  loadBatch("rock_mossy_toy", rockSpots, { castShadow: false, receiveShadow: true, splitQuadrants: false });

  const wheat = buildMiniWheatPlot(ctx, group);

  function update() {}

  function dispose() {
    disposed = true;
    wheat.geo.dispose();
    wheat.mat.dispose();
    if (wheat.inst.parent) wheat.inst.parent.remove(wheat.inst);
    wheat.inst.dispose?.();
    for (const im of instancedBatches) {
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
      grassTufts: 0,
      wheatStalks: wheat.inst.count,
      broadleafTrees: roundTrees.length,
      appleTrees: appleTrees.length,
      palms: palmTrees.length,
      bushes: bushSpots.length,
      flowers: flowerSpots.length,
      rocks: rockSpots.length,
    }),
  };
}

registerContinentModule("continentFoliage", createContinentFoliage);
