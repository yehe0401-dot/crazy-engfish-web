// Sunlight Island V3 — Source-Level Stylized Geometry & InstancedMesh Environment
// - Continuous shore geometry (inland -> beach -> intertidal -> submerged seabed, ZERO grey skirt!)
// - Shoreline-matched animated foam strip
// - Multi-ring faceted polyhedron cliffs driven by shared CLIFF_DESCRIPTORS (unified render + physics!)
// - Continuous curved path ribbons (createPathRibbonGeometry) + beveled stone staircases
// - InstancedMesh wood-plank pier, radial beveled stone plaza, fences, pebbles & 5-petal flowers
// - Sculpted boat hull skiff, hooped barrels, slatted crates, catenary ropes, starfish, fan shells & stylized palms

import * as THREE from "three";
import { clamp, lerp } from "../utils/utils.js";
import {
  SUNLIGHT_PALETTE,
  getSunlightMaterials,
  sampleShoreRadius,
  createIslandShoreGeometry,
  createShoreFoamGeometry,
  getFacetedCliffContour,
  createFacetedCliffGeometry,
  samplePathRibbonData,
  createPathRibbonGeometry,
  createContinuousStairsGeometry,
  createHullGeometry,
  createWoodPlankGeometry,
  createStoneTileGeometry,
  createBeveledBoxGeometry,
  createStarfishGeometry,
  createShellGeometry,
  createLeafGeometry,
  createFlowerGeometry,
  createRopeGeometry,
  createFacetedRockGeometry,
} from "./stylizedGeometry.js";
import { buildHoopedBarrel, buildSlattedCrate } from "./sunlightBuildingsV2.js";
import { STYLIZED_TIME } from "./stylizedMaterials.js";

export const L1_Y = 0.95;
export const PIER_Y = 1.30;
export const L2_Y = 2.80;
export const L3_Y = 6.60;
export const PEAK_Y = 8.40;
export const CRAG_Y = 9.20;

const FRONT_STAIRS = { x: 0, w: 5.8, z0: 39.2, y0: PIER_Y, z1: 30.6, y1: L2_Y + 0.035 };
const REAR_STAIRS = { x: 0, w: 5.2, z0: 5.2, y0: L2_Y, z1: -4.6, y1: L3_Y };
const PEAK_RAMP_WIDTH = 3.2;
const PEAK_RAMP = [
  { x: 0.0, y: L3_Y, z: -5.2 },
  { x: 4.8, y: 7.15, z: -7.2 },
  { x: 9.2, y: 7.80, z: -9.4 },
  { x: 12.0, y: PEAK_Y, z: -12.0 },
];
const EAST_SLOPE = { x0: 26.5, z0: 26.0, y0: 0.55, x1: 19.5, z1: 18.0, y1: L2_Y, w: 5.8 };
const BACK_RAMP = { x0: -14.8, z0: -22.0, y0: L2_Y, x1: -14.5, z1: -39.5, y1: 1.60, w: 4.6 };

/** 04. Shared Terrain Descriptors — both 3D cliff meshes and sampleSunlightTerrainHeight read this single source of truth! */
export const CLIFF_DESCRIPTORS = [
  { id: "cliff_lighthouse", x: -11.8, z: -14.8, rx: 6.8, rz: 6.2, baseY: L2_Y, topY: L3_Y, rotY: 0.14, seed: 1.7, walkable: true },
  { id: "cliff_landing",    x: -3.2,  z: -9.6,  rx: 7.4, rz: 5.4, baseY: L2_Y, topY: L3_Y, rotY: 0.0,  seed: 2.6, walkable: true },
  { id: "cliff_crag",       x: 4.8,   z: -18.2, rx: 4.8, rz: 4.6, baseY: L2_Y, topY: CRAG_Y, rotY: 0.22, seed: 4.1, walkable: false },
  { id: "cliff_pavilion",   x: 12.2,  z: -14.8, rx: 6.0, rz: 5.8, baseY: L2_Y, topY: PEAK_Y, rotY: -0.16, seed: 5.3, walkable: true },
];

// Precompute EXACT rendered cliff top polygons & cached CatmullRomCurve3 path samples (100% render == physics!)
const CLIFF_POLYGONS = CLIFF_DESCRIPTORS.map((cd) => ({
  ...cd,
  poly: getFacetedCliffContour(cd.rx, cd.rz, cd.seed, 10, 1.03),
}));
const EAST_SLOPE_PTS = [
  { x: 26.5, y: 0.58, z: 26.0 },
  { x: 23.0, y: 1.65, z: 22.0 },
  { x: 19.5, y: L2_Y, z: 18.0 },
];
const BACK_RAMP_PTS = [
  { x: -14.8, y: L2_Y, z: -22.0 },
  { x: -14.6, y: 2.2,  z: -30.5 },
  { x: -14.5, y: 1.60, z: -39.5 },
];
const CACHED_PATHS = [
  { id: "trail_peak",  width: PEAK_RAMP_WIDTH, tier: 2, surface: "trail", samples: samplePathRibbonData(PEAK_RAMP, PEAK_RAMP_WIDTH, 22) },
  { id: "ramp_east",   width: 5.8,             tier: 1, surface: "ramp",  samples: samplePathRibbonData(EAST_SLOPE_PTS, 5.8, 12) },
  { id: "ramp_back",   width: 4.6,             tier: 0, surface: "ramp",  samples: samplePathRibbonData(BACK_RAMP_PTS, 4.6, 14) },
];

function pointInPoly2D(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, zi = poly[i].z;
    const xj = poly[j].x, zj = poly[j].z;
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL8 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const ORB = new THREE.SphereGeometry(0.5, 8, 6);

/** Lightweight InstancedMesh batch collector for high-frequency static props (Section 18). */
class InstanceBatcher {
  constructor() {
    this.buckets = new Map();
  }
  add(key, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, colorHex = 0xffffff) {
    if (!this.buckets.has(key)) this.buckets.set(key, { geo, mat, items: [] });
    this.buckets.get(key).items.push({ x, y, z, sx, sy, sz, rx, ry, rz, colorHex });
  }
  flush(parent) {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (const [key, { geo, mat, items }] of this.buckets.entries()) {
      if (!items.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      im.name = `instanced_${key}`;
      im.castShadow = key !== "plaza_tiles" && key !== "flowers" && key !== "flower_centers" && key !== "painterly_grass" && key !== "wildflower_specks" && key !== "shrub_puffs";
      im.receiveShadow = true;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(it.rx, it.ry, it.rz);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        col.setHex(it.colorHex);
        im.setColorAt(i, col);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      parent.add(im);
    }
  }
}

function makeMidPlateauGeo(rx, rz, height, segs = 32, seed = 2.0) {
  const geo = new THREE.CylinderGeometry(rx, rx + 2.4, height, segs, 3, false);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const P = SUNLIGHT_PALETTE;
  const cMain = new THREE.Color(P.grassMain);
  const cLight = new THREE.Color(P.grassLight);
  const cDark = new THREE.Color(P.grassDark);
  const cCliff = new THREE.Color(P.cliffMain);
  const cCliffD = new THREE.Color(P.cliffDark);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    if (r > 0.01) {
      const n = 1 + 0.055 * Math.sin(a * 3 + seed) + 0.03 * Math.cos(a * 5 - seed * 1.2);
      const nx = x * n;
      let nz = z * n * (rz / rx);
      // A4 fix: recess southern grass rim behind FRONT_STAIRS top landing (worldZ <= 30.85) so zero grass triangles poke through the top step!
      if (Math.abs(nx) <= 4.4 && nz > 27.0) {
        nz = Math.min(nz, 28.75);
      }
      pos.setX(i, nx);
      pos.setZ(i, nz);
    }
    if (y > height * 0.42) {
      const patch = Math.sin(x * 0.16 + seed) * Math.cos(z * 0.15 - seed);
      tmp.copy(patch > 0.18 ? cLight : patch < -0.25 ? cDark : cMain);
    } else {
      tmp.copy(Math.sin(a * 6 + seed) > 0 ? cCliff : cCliffD);
    }
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/** 17. Beveled Stone Staircase with subtle step shading and slope-matched retaining walls. */
function buildBeveledStairs(parent, st, steps, mats, occluders = null) {
  // TASK 06: Single unified watertight continuous stepped geometry (zero overlapping boxes, zero Z-fighting/shadow acne!)
  const stairsMesh = new THREE.Mesh(
    createContinuousStairsGeometry(st.w, steps, st.z0, st.y0, st.z1, st.y1),
    mats.stoneLight
  );
  stairsMesh.position.x = st.x;
  stairsMesh.castShadow = true;
  stairsMesh.receiveShadow = true;
  parent.add(stairsMesh);
  if (occluders) occluders.push(stairsMesh);

  const wallGeo = createBeveledBoxGeometry(1.0, 1.0, 1.0, 0.03);
  const totalLen = Math.hypot(st.z1 - st.z0, st.y1 - st.y0);
  const pitch = Math.atan2(st.y1 - st.y0, Math.abs(st.z1 - st.z0));
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(wallGeo, mats.stoneDark);
    wall.position.set(st.x + s * (st.w * 0.5 + 0.32), (st.y0 + st.y1) * 0.5 + 0.16, (st.z0 + st.z1) * 0.5);
    wall.rotation.x = pitch;
    wall.scale.set(0.56, 0.82, totalLen + 0.12);
    wall.castShadow = true;
    wall.receiveShadow = true;
    parent.add(wall);
    if (occluders) occluders.push(wall);
  }
}

/** 11. Vintage timber-and-iron bracket street lamp with peaked cap & diagonal brace. */
function buildBracketLamp(parent, x, y, z, yaw, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const plinth = new THREE.Mesh(CYL8, mats.stone);
  plinth.position.y = 0.22;
  plinth.scale.set(0.52, 0.44, 0.52);
  const post = new THREE.Mesh(BOX, mats.woodDark);
  post.position.y = 1.65;
  post.scale.set(0.18, 2.7, 0.18);
  post.castShadow = true;
  const arm = new THREE.Mesh(BOX, mats.woodDark);
  arm.position.set(0.42, 2.88, 0);
  arm.scale.set(0.92, 0.12, 0.12);
  const brace = new THREE.Mesh(BOX, mats.woodDark);
  brace.position.set(0.24, 2.66, 0);
  brace.rotation.z = 0.72;
  brace.scale.set(0.55, 0.08, 0.08);
  const cap = new THREE.Mesh(CYL8, mats.roofBlueDark);
  cap.position.set(0.76, 2.76, 0);
  cap.scale.set(0.46, 0.16, 0.46);
  const glow = new THREE.Mesh(BOX, mats.glow);
  glow.position.set(0.76, 2.46, 0);
  glow.scale.set(0.32, 0.42, 0.32);
  const base = new THREE.Mesh(CYL8, mats.woodDark);
  base.position.set(0.76, 2.22, 0);
  base.scale.set(0.38, 0.08, 0.38);
  g.add(plinth, post, arm, brace, cap, glow, base);
  parent.add(g);
}

/** 09.3 Warm-wood pitched-roof Notice Board with colorful pinned notes. */
function buildWarmNoticeBoard(parent, x, y, z, ry, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  for (const sx of [-1.05, 1.05]) {
    const leg = new THREE.Mesh(BOX, mats.woodDark);
    leg.position.set(sx, 1.15, 0);
    leg.scale.set(0.2, 2.3, 0.2);
    leg.castShadow = true;
    g.add(leg);
  }
  const frame = new THREE.Mesh(BOX, mats.woodMain);
  frame.position.set(0, 1.48, -0.02);
  frame.scale.set(2.42, 1.48, 0.12);
  const board = new THREE.Mesh(BOX, mats.woodLight);
  board.position.set(0, 1.48, 0);
  board.scale.set(2.25, 1.32, 0.14);
  const roof = new THREE.Mesh(BOX, mats.roofBlue);
  roof.position.set(0, 2.32, 0.04);
  roof.rotation.x = 0.18;
  roof.scale.set(2.75, 0.18, 0.82);
  roof.castShadow = true;
  g.add(frame, board, roof);
  const noteColors = [mats.trimWhite, mats.flowerYellow, mats.flowerPink, mats.trimWhite];
  [[-0.65, 1.68], [0.05, 1.72], [0.68, 1.62], [-0.28, 1.18]].forEach(([nx, ny], i) => {
    const n = new THREE.Mesh(BOX, noteColors[i]);
    n.position.set(nx, ny, 0.085);
    n.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.06;
    n.scale.set(0.42, 0.46, 0.03);
    g.add(n);
  });
  parent.add(g);
}

/** 08. Irregular multi-lobe Low-Poly Round-Canopy Tree with 3-shade foliage. */
function buildRoundTree(parent, x, y, z, s, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  const trunk = new THREE.Mesh(CYL8, mats.woodMain);
  trunk.position.y = 1.25;
  trunk.rotation.z = 0.06;
  trunk.scale.set(0.54, 2.55, 0.54);
  trunk.castShadow = true;
  const rockGeo = createFacetedRockGeometry(1);
  const c1 = new THREE.Mesh(rockGeo, mats.leafDark);
  c1.position.set(0, 2.8, 0);
  c1.scale.set(1.45, 1.15, 1.45);
  c1.castShadow = true;
  const c2 = new THREE.Mesh(rockGeo, mats.leafMain);
  c2.position.set(0.68, 3.22, 0.42);
  c2.scale.set(1.05, 0.9, 1.05);
  const c3 = new THREE.Mesh(rockGeo, mats.leafLight);
  c3.position.set(-0.66, 3.08, -0.35);
  c3.scale.set(0.95, 0.85, 0.95);
  g.add(trunk, c1, c2, c3);
  parent.add(g);
}

/** 08. Stylized Low-Poly Palm Tree with warm curved trunk & arched leaf fronds (zero grey PBR issues!). */
function buildStylizedPalm(parent, x, y, z, h, rotY, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const segs = 6;
  const segH = h / segs;
  let cx = 0, cy = 0;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const lean = 0.14 + t * 0.24;
    const rad = lerp(0.46, 0.24, t);
    const seg = new THREE.Mesh(CYL8, i % 2 === 0 ? mats.woodMain : mats.woodDark);
    seg.position.set(cx + Math.sin(lean) * segH * 0.5, cy + segH * 0.5, 0);
    seg.rotation.z = -lean;
    seg.scale.set(rad, segH * 1.08, rad);
    seg.castShadow = true;
    g.add(seg);
    cx += Math.sin(lean) * segH * 0.88;
    cy += Math.cos(lean) * segH * 0.94;
  }
  const leafGeo = createLeafGeometry(2.75, 1.08);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const frond = new THREE.Mesh(leafGeo, i % 2 === 0 ? mats.leafMain : mats.leafLight);
    frond.position.set(cx, cy + 0.12, 0);
    frond.rotation.y = a;
    frond.rotation.x = 0.22 + (i % 2) * 0.12;
    frond.castShadow = true;
    g.add(frond);
  }
  parent.add(g);
}

/** 07. Real Sculpted Blue-and-White Fishing Skiff (pointed bow, curved gunwales, flat transom, cabin & flag!). */
function buildDockedSkiff(parent, x, y, z, ry, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  const hull = new THREE.Mesh(createHullGeometry(4.8, 2.25, 0.95), mats.roofBlue);
  hull.castShadow = true;
  hull.receiveShadow = true;
  const gunwale = new THREE.Mesh(createHullGeometry(4.92, 2.34, 0.16), mats.trimWhite);
  gunwale.position.y = 0.86;
  const stripe = new THREE.Mesh(createHullGeometry(4.86, 2.29, 0.14), mats.coralRed);
  stripe.position.y = 0.16;
  const cabin = new THREE.Mesh(BOX, mats.trimWhite);
  cabin.position.set(0, 1.48, -0.45);
  cabin.scale.set(1.48, 1.1, 1.65);
  cabin.castShadow = true;
  const win = new THREE.Mesh(BOX, mats.windowDark);
  win.position.set(0, 1.62, 0.40);
  win.scale.set(1.05, 0.45, 0.06);
  const cRoof = new THREE.Mesh(BOX, mats.roofBlue);
  cRoof.position.set(0, 2.08, -0.45);
  cRoof.scale.set(1.68, 0.16, 1.88);
  const mast = new THREE.Mesh(BOX, mats.woodDark);
  mast.position.set(0, 2.48, -0.95);
  mast.scale.set(0.08, 0.78, 0.08);
  const flag = new THREE.Mesh(BOX, mats.coralRed);
  flag.position.set(0.28, 2.66, -0.95);
  flag.scale.set(0.55, 0.3, 0.05);
  g.add(hull, stripe, gunwale, cabin, win, cRoof, mast, flag);
  parent.add(g);
}

export function buildSunlightTerrainV2(islandGrp, ir = 42.0) {
  const mats = getSunlightMaterials();
  const P = SUNLIGHT_PALETTE;
  const root = new THREE.Group();
  root.name = "sunlight_terrain_v3";
  const batch = new InstanceBatcher();

  // ==================== 02. CONTINUOUS SHORE & SHORELINE-MATCHED FOAM (ZERO GREY SKIRT!) ====================
  const shoreMesh = new THREE.Mesh(createIslandShoreGeometry(ir, 1.4, 48), mats.vertexSmooth);
  shoreMesh.name = "terrain_shore_continuous";
  shoreMesh.receiveShadow = true;
  root.add(shoreMesh);

  const shoreFoam = new THREE.Mesh(createShoreFoamGeometry(ir, 1.4, 56), mats.shoreFoam);
  shoreFoam.name = "terrain_shore_foam";
  shoreFoam.renderOrder = 2;
  root.add(shoreFoam);
  root.userData.shoreFoam = shoreFoam;

  // ==================== L2: MID-LAYER VILLAGE PLATEAU (y = 2.80m) ====================
  const midCliff = new THREE.Mesh(makeMidPlateauGeo(29.5, 29.5, 1.95, 32, 2.0), mats.vertexTerrain);
  midCliff.position.set(0, 1.825, 2.0);
  midCliff.receiveShadow = true;
  root.add(midCliff);

  // ==================== 09.1 INSTANCED RADIAL BEVELED COBBLESTONE PLAZA ====================
  const tileGeo = createStoneTileGeometry();
  const tileShades = [P.flowerWhite, P.roadWarm, P.stoneLight];
  // Outer stone rings of radial beveled tiles around the Fish Fountain (x=0, z=13.5)
  const rings = [
    { r: 3.85, count: 16, w: 1.32, d: 1.15 },
    { r: 5.15, count: 22, w: 1.32, d: 1.15 },
    { r: 6.45, count: 28, w: 1.30, d: 1.15 },
    { r: 7.70, count: 34, w: 1.25, d: 1.10 },
  ];
  rings.forEach((rg, rIdx) => {
    for (let i = 0; i < rg.count; i++) {
      const a = ((i + (rIdx % 2) * 0.5) / rg.count) * Math.PI * 2;
      batch.add(
        "plaza_tiles", tileGeo, mats.stoneInstanced,
        Math.cos(a) * rg.r, L2_Y + 0.02, 13.5 + Math.sin(a) * rg.r,
        rg.w, 1.0, rg.d, 0, -a, 0,
        tileShades[(i + rIdx) % 3]
      );
    }
  });

  const occluders = [];
  // ==================== 03. TRUE MULTI-RING FACETED POLYHEDRON CLIFFS ====================
  for (const cd of CLIFF_DESCRIPTORS) {
    const cliff = new THREE.Mesh(
      createFacetedCliffGeometry(cd.rx, cd.topY - cd.baseY, cd.rz, cd.seed, 10),
      mats.vertexTerrain
    );
    cliff.name = cd.id;
    cliff.position.set(cd.x, cd.baseY, cd.z);
    cliff.rotation.y = cd.rotY;
    cliff.castShadow = true;
    cliff.receiveShadow = true;
    root.add(cliff);
    occluders.push(cliff);
  }

  // ==================== 02 & 17. SEPARATE THIN PAVING (0.20m) + CLOSED RETAINING EMBANKMENT ====================
  const mountainPaving = new THREE.Mesh(
    createPathRibbonGeometry(PEAK_RAMP, PEAK_RAMP_WIDTH, { segments: 22, thickness: 0.20, colorA: P.roadWarm, colorB: P.stoneLight }),
    mats.vertexSmooth
  );
  mountainPaving.name = "mountain_road_paving";
  mountainPaving.receiveShadow = true;
  const mountainSupport = new THREE.Mesh(
    createPathRibbonGeometry(PEAK_RAMP, PEAK_RAMP_WIDTH - 0.14, { segments: 22, bottomY: L2_Y - 0.12, skirtExpand: 0.55, colorA: P.cliffMain, colorB: P.cliffDark }),
    mats.vertexTerrain
  );
  mountainSupport.name = "mountain_road_embankment";
  mountainSupport.position.y = -0.18;
  mountainSupport.castShadow = true;
  mountainSupport.receiveShadow = true;
  root.add(mountainSupport, mountainPaving);
  occluders.push(mountainSupport);

  // Curved village approach paths (smooth continuous ribbons connecting stairs -> plaza -> buildings)
  const mainRibbon = new THREE.Mesh(
    createPathRibbonGeometry(
      [{ x: 0, y: L2_Y, z: 31.2 }, { x: 0, y: L2_Y, z: 24.5 }, { x: 0, y: L2_Y, z: 20.8 }],
      5.2, { segments: 12, thickness: 0.14 }
    ),
    mats.vertexSmooth
  );
  const rearRibbon = new THREE.Mesh(
    createPathRibbonGeometry(
      [{ x: 0, y: L2_Y, z: 6.2 }, { x: 0, y: L2_Y, z: 4.8 }],
      4.8, { segments: 6, thickness: 0.14 }
    ),
    mats.vertexSmooth
  );
  const westPath = new THREE.Mesh(
    createPathRibbonGeometry(
      [{ x: -6.8, y: L2_Y, z: 15.2 }, { x: -10.4, y: L2_Y, z: 16.4 }, { x: -13.8, y: L2_Y, z: 16.0 }],
      3.4, { segments: 12, thickness: 0.14 }
    ),
    mats.vertexSmooth
  );
  const eastPath = new THREE.Mesh(
    createPathRibbonGeometry(
      [{ x: 6.8, y: L2_Y, z: 15.2 }, { x: 10.4, y: L2_Y, z: 16.4 }, { x: 13.8, y: L2_Y, z: 16.0 }],
      3.4, { segments: 12, thickness: 0.14 }
    ),
    mats.vertexSmooth
  );
  for (const r of [mainRibbon, rearRibbon, westPath, eastPath]) { r.receiveShadow = true; root.add(r); }

  // 2 Blue Pennant Trail-Marker Flags along the mountain climb
  for (const [fx, fy, fz] of [[2.8, 6.85, -6.2], [9.6, 7.95, -9.8]]) {
    const pole = new THREE.Mesh(BOX, mats.woodDark);
    pole.position.set(fx, fy + 0.95, fz);
    pole.scale.set(0.14, 1.9, 0.14);
    const banner = new THREE.Mesh(BOX, mats.roofBlue);
    banner.position.set(fx + 0.38, fy + 1.55, fz);
    banner.scale.set(0.72, 0.92, 0.08);
    const emblem = new THREE.Mesh(BOX, mats.trimWhite);
    emblem.position.set(fx + 0.38, fy + 1.58, fz + 0.05);
    emblem.scale.set(0.26, 0.34, 0.04);
    root.add(pole, banner, emblem);
  }

  buildBeveledStairs(root, FRONT_STAIRS, 9, mats, occluders);
  buildBeveledStairs(root, REAR_STAIRS, 14, mats, occluders);

  // Southeast sand slope & North back-pier ramp
  const sRamp = new THREE.Mesh(
    createPathRibbonGeometry(
      [{ x: 26.5, y: 0.58, z: 26.0 }, { x: 23.0, y: 1.65, z: 22.0 }, { x: 19.5, y: L2_Y, z: 18.0 }],
      5.8, { segments: 12, thickness: 0.45, colorA: P.sand, colorB: P.sandWet }
    ),
    mats.vertexSmooth
  );
  const bRamp = new THREE.Mesh(
    createPathRibbonGeometry(
      [{ x: -14.8, y: L2_Y, z: -22.0 }, { x: -14.6, y: 2.2, z: -30.5 }, { x: -14.5, y: 1.60, z: -39.5 }],
      4.6, { segments: 14, thickness: 0.35, colorA: P.stoneLight, colorB: P.stone }
    ),
    mats.vertexSmooth
  );
  root.add(sRamp, bRamp);

  // ==================== 07 & 11. INSTANCED WOOD-PLANK T-DOCK, PILINGS, STALL, CRATES, BARREL, SKIFF & ROPES ====================
  const plankGeo = createWoodPlankGeometry();
  const woodShades = [P.woodLight, P.woodMain, P.woodDark];
  // Cross T-boardwalk planks (x=-6.8..+9.8, z=39.2..42.9) with real plank seams & subtle shade variation!
  for (let x = -6.6; x <= 9.6; x += 0.44) {
    const shade = woodShades[Math.abs(Math.round(x * 7)) % 3];
    const lenVar = 3.9 + ((Math.round(x * 5) % 3) - 1) * 0.12;
    batch.add("dock_planks", plankGeo, mats.woodInstanced, x, PIER_Y - 0.05, 41.0, lenVar, 1.0, 1.0, 0, Math.PI / 2, 0, shade);
  }
  // Main south pier plank overlay (z=43.0..49.2)
  for (let z = 43.1; z <= 49.1; z += 0.44) {
    const shade = woodShades[Math.abs(Math.round(z * 5)) % 3];
    batch.add("dock_planks", plankGeo, mats.woodInstanced, 0, PIER_Y + 0.06, z, 5.5, 1.0, 1.0, 0, 0, 0, shade);
  }
  // Octagonal pier pilings with beveled caps
  for (const [px, pz] of [[-6.4, 42.9], [-2.7, 42.9], [2.7, 42.9], [6.4, 42.9], [9.5, 42.9], [-2.7, 49.0], [2.7, 49.0]]) {
    batch.add("pilings", CYL8, mats.woodInstanced, px, 0.55, pz, 0.46, 2.35, 0.46, 0, 0, 0, P.woodDark);
  }

  // Striped dock stall on right wing (zero overlap with Island Owner!)
  const stall = new THREE.Group();
  stall.position.set(4.6, PIER_Y, 40.8);
  for (const [px, pz] of [[-1.05, -0.68], [1.05, -0.68], [-1.05, 0.68], [1.05, 0.68]]) {
    const p = new THREE.Mesh(BOX, mats.woodDark);
    p.position.set(px, 0.95, pz);
    p.scale.set(0.16, 1.9, 0.16);
    p.castShadow = true;
    stall.add(p);
  }
  const counter = new THREE.Mesh(BOX, mats.woodLight);
  counter.position.set(0, 0.45, 0);
  counter.scale.set(2.15, 0.85, 1.32);
  stall.add(counter);
  for (let i = 0; i < 6; i++) {
    const aw = new THREE.Mesh(BOX, i % 2 === 0 ? mats.roofBlue : mats.trimWhite);
    aw.position.set(-1.05 + i * 0.42, 1.95, 0);
    aw.scale.set(0.41, 0.14, 1.82);
    aw.rotation.x = 0.14;
    aw.castShadow = true;
    stall.add(aw);
  }
  root.add(stall);

  // Hooped rod barrel + 3 rods + real slatted cargo crates beside stall!
  buildHoopedBarrel(root, 6.7, PIER_Y, 40.6, 1.0);
  for (let i = 0; i < 3; i++) {
    const rod = new THREE.Mesh(CYL8, mats.woodLight);
    rod.position.set(6.6 + i * 0.12, PIER_Y + 1.38, 40.55 + (i - 1) * 0.08);
    rod.rotation.z = -0.15 + i * 0.14;
    rod.scale.set(0.06, 2.3, 0.06);
    root.add(rod);
  }
  buildSlattedCrate(root, 7.55, PIER_Y, 41.2, 0.78, 0.12);
  buildSlattedCrate(root, 7.50, PIER_Y + 0.78, 41.15, 0.56, 0.45);

  // Timber lantern crane with diagonal brace + hanging framed lantern + Sculpted Docked Skiff underneath!
  const crane = new THREE.Group();
  crane.position.set(8.6, PIER_Y, 41.8);
  const cPost = new THREE.Mesh(BOX, mats.woodDark);
  cPost.position.set(0, 1.85, 0);
  cPost.scale.set(0.28, 3.7, 0.28);
  cPost.castShadow = true;
  const cArm = new THREE.Mesh(BOX, mats.woodDark);
  cArm.position.set(1.05, 3.45, 0);
  cArm.scale.set(2.3, 0.24, 0.24);
  const cBrace = new THREE.Mesh(BOX, mats.woodDark);
  cBrace.position.set(0.62, 2.95, 0);
  cBrace.rotation.z = 0.78;
  cBrace.scale.set(1.45, 0.16, 0.16);
  const cCap = new THREE.Mesh(CYL8, mats.roofBlueDark);
  cCap.position.set(1.95, 3.12, 0);
  cCap.scale.set(0.52, 0.18, 0.52);
  const cLamp = new THREE.Mesh(BOX, mats.glow);
  cLamp.position.set(1.95, 2.8, 0);
  cLamp.scale.set(0.36, 0.48, 0.36);
  crane.add(cPost, cArm, cBrace, cCap, cLamp);
  root.add(crane);
  buildDockedSkiff(root, 12.6, 0.18, 43.6, -0.42, mats);

  // Segmented red-and-white life buoy hanging on main pier side
  const buoyGrp = new THREE.Group();
  buoyGrp.position.set(2.85, PIER_Y - 0.12, 45.2);
  buoyGrp.rotation.y = Math.PI / 2;
  buoyGrp.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 8, 16), mats.coralRed));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.04, 6, 10), mats.trimWhite);
    band.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0);
    band.rotation.z = a;
    buoyGrp.add(band);
  }
  root.add(buoyGrp);

  // Natural Catenary Drooping Beach Rope Fence connecting left T-boardwalk to Front Stairs!
  const ropePosts = [
    new THREE.Vector3(-12.5, L1_Y + 0.78, 38.6),
    new THREE.Vector3(-10.3, L1_Y + 0.78, 39.0),
    new THREE.Vector3(-8.1, L1_Y + 0.78, 38.7),
    new THREE.Vector3(-5.9, L1_Y + 0.78, 39.1),
  ];
  for (let i = 0; i < ropePosts.length; i++) {
    const pt = ropePosts[i];
    batch.add("fence_posts", CYL8, mats.woodInstanced, pt.x, L1_Y + 0.5, pt.z, 0.24, 1.08, 0.24, 0, 0, 0, P.woodDark);
    if (i < ropePosts.length - 1) {
      const rope = new THREE.Mesh(createRopeGeometry(pt, ropePosts[i + 1], 0.26, 0.045), mats.rope);
      root.add(rope);
    }
  }

  // Clustered Faceted Coastal Boulders (InstancedMesh!) + Real 5-Pointed Starfish & Ribbed Fan Shells
  const rockGeo0 = createFacetedRockGeometry(0);
  const rockClusters = [
    [-22.5, 32.5, 1.85], [-31.5, 21.0, 2.0], [24.5, 31.5, 1.75],
    [32.5, 19.5, 1.9], [-27.0, -23.0, 2.1], [25.0, -22.0, 2.0],
  ];
  const terrainColliders = [];
  for (const [rx, rz, sc] of rockClusters) {
    terrainColliders.push({ ox: rx, oz: rz, r: 1.55 * sc, minY: L1_Y - 0.8, maxY: L1_Y + 3.5 });
    terrainColliders.push({ ox: rx + 1.4 * sc, oz: rz + 0.7 * sc, r: 0.95 * sc, minY: L1_Y - 0.8, maxY: L1_Y + 2.5 });
    batch.add("rocks", rockGeo0, mats.stoneInstanced, rx, L1_Y + 0.3 * sc, rz, 1.5 * sc, 1.0 * sc, 1.4 * sc, 0, rx, 0, P.stone);
    batch.add("rocks", rockGeo0, mats.stoneInstanced, rx + 1.4 * sc, L1_Y + 0.14 * sc, rz + 0.7 * sc, 0.92 * sc, 0.68 * sc, 0.88 * sc, 0, rz, 0, P.stoneDark);
    batch.add("rocks", rockGeo0, mats.stoneInstanced, rx - 1.15 * sc, L1_Y + 0.12 * sc, rz + 0.85 * sc, 0.72 * sc, 0.52 * sc, 0.76 * sc, 0, rx + rz, 0, P.stoneLight);
    batch.add("rocks", rockGeo0, mats.stoneInstanced, rx + 0.55 * sc, L1_Y - 0.04, rz + 1.45 * sc, 0.4 * sc, 0.28 * sc, 0.4 * sc, 0, 0.7, 0, P.stone);
  }

  const starGeo = createStarfishGeometry(0.36);
  const shellGeo = createShellGeometry(0.28);
  for (const [sx, sz, isStar] of [[-14.5, 36.2, true], [-16.2, 34.8, false], [17.5, 35.5, true], [19.0, 34.0, false], [-9.2, 39.8, false], [15.4, 37.2, true]]) {
    const item = new THREE.Mesh(isStar ? starGeo : shellGeo, isStar ? mats.coralRed : mats.trimWhite);
    item.position.set(sx, L1_Y + 0.04, sz);
    item.rotation.y = sx * 0.7;
    root.add(item);
  }

  // ==================== 09.3 & 11. NOTICE BOARD, BRACKET LAMPS, MAILBOX, INSTANCED FENCES & BENCHES ====================
  buildWarmNoticeBoard(root, -6.6, L2_Y, 22.8, 0.26, mats);
  const mbPost = new THREE.Mesh(BOX, mats.woodDark);
  mbPost.position.set(7.4, L2_Y + 0.55, 19.5);
  mbPost.scale.set(0.16, 1.1, 0.16);
  const mbBox = new THREE.Mesh(BOX, mats.coralRed);
  mbBox.position.set(7.4, L2_Y + 1.18, 19.5);
  mbBox.scale.set(0.45, 0.36, 0.62);
  root.add(mbPost, mbBox);

  buildBracketLamp(root, -4.4, L2_Y, 25.5, 0, mats);
  buildBracketLamp(root, 4.4, L2_Y, 25.5, Math.PI, mats);
  buildBracketLamp(root, -6.5, L2_Y, 8.6, 0, mats);
  buildBracketLamp(root, 6.5, L2_Y, 8.6, Math.PI, mats);

  const fenceRuns = [
    [-13.0, 29.0, -3.5, 29.0], [3.5, 29.0, 13.0, 29.0],
    [-22.5, 23.0, -15.0, 28.0], [15.0, 28.0, 22.5, 23.0],
  ];
  for (const [x1, z1, x2, z2] of fenceRuns) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const yaw = Math.atan2(x2 - x1, z2 - z1);
    batch.add("fence_rails", BOX, mats.woodInstanced, (x1 + x2) * 0.5, L2_Y + 0.58, (z1 + z2) * 0.5, 0.14, 0.14, len, 0, yaw, 0, P.woodMain);
    for (let k = 0; k <= 3; k++) {
      const f = k / 3;
      batch.add("fence_posts", CYL8, mats.woodInstanced, lerp(x1, x2, f), L2_Y + 0.42, lerp(z1, z2, f), 0.24, 0.88, 0.24, 0, 0, 0, P.woodDark);
    }
  }
  for (const [bx, bz, ry] of [[6.6, 13.5, -Math.PI / 2], [-6.6, 13.5, Math.PI / 2]]) {
    const seat = new THREE.Mesh(BOX, mats.woodLight);
    seat.position.set(bx, L2_Y + 0.48, bz);
    seat.rotation.y = ry;
    seat.scale.set(2.2, 0.14, 0.62);
    seat.castShadow = true;
    const back = new THREE.Mesh(BOX, mats.woodMain);
    back.position.set(bx + (bx > 0 ? 0.25 : -0.25), L2_Y + 0.86, bz);
    back.rotation.y = ry;
    back.scale.set(2.2, 0.55, 0.12);
    root.add(seat, back);
  }

  // ==================== 08 & 16 & 18. 3-LAYER CLUSTERED VEGETATION (INSTANCED FLOWERS + ROUND TREES + STYLIZED PALMS) ====================
  // Layer 1A: 6 Stylized Low-Poly Coastal & Village Palms (warm curved trunks + arched green fronds!)
  const palmSpots = [
    [24.5, L2_Y, -6.0, 6.2, 0.5], [-25.5, L2_Y, -4.5, 6.0, 2.1],
    [25.5, L2_Y, 17.5, 5.6, 3.8], [-25.5, L2_Y, 18.0, 5.8, 1.1],
    [-33.5, L1_Y, 24.5, 5.4, 4.9], [33.5, L1_Y, 23.5, 5.5, 2.7],
  ];
  for (const [px, py, pz, ph, rot] of palmSpots) buildStylizedPalm(root, px, py, pz, ph, rot, mats);

  // Layer 1B: 7 Multi-Lobe Round-Canopy Trees
  const roundTrees = [
    [-22.5, L2_Y, 4.5, 1.35], [-18.5, L2_Y, -3.5, 1.15],
    [22.5, L2_Y, 5.0, 1.3], [19.5, L2_Y, -3.0, 1.1],
    [-6.2, L3_Y, -10.5, 1.05], [-16.5, L3_Y, -17.5, 1.2],
    [16.8, PEAK_Y, -16.2, 1.0],
  ];
  for (const [tx, ty, tz, ts] of roundTrees) buildRoundTree(root, tx, ty, tz, ts, mats);

  // Layer 2 & 3: Soft Multi-Puff Storybook Bushes + Glowing Wildflowers (zero spiky polyhedron rocks!)
  const softBushPuffGeo = new THREE.SphereGeometry(0.46, 12, 9);
  const flGeo = createFlowerGeometry(0.24);
  const flColors = [P.coralRed, P.flowerYellow, P.flowerPink, P.flowerWhite];
  const luminousFlowerMat = new THREE.MeshLambertMaterial({
    color: 0xfff8e6,
    emissive: 0xffe09a,
    emissiveIntensity: 0.42,
  });
  const clusters = [
    [-4.8, 28.0, true], [-8.8, 27.6, true], [4.8, 28.0, true], [8.8, 27.6, true],
    [-4.6, 22.4, false], [-8.6, 21.8, true], [6.4, 21.6, false], [9.2, 20.4, true],
    [-8.6, 17.8, false], [8.6, 17.8, false], [-8.8, 8.8, true], [8.8, 8.8, true],
    [-4.4, 4.2, true], [4.4, 4.2, true], [-6.2, -5.8, true], [7.8, -7.2, true],
    [-19.5, 19.5, true], [19.5, 19.5, true],
  ];
  clusters.forEach(([cx, cz, shrub], i) => {
    const h = sampleSunlightTerrainHeight(cx, cz);
    if (shrub) {
      // Multi-layered soft fluffy storybook bush mound (olive base -> sunlit chartreuse crown)
      batch.add("shrub_puffs", softBushPuffGeo, mats.leafInstanced, cx, h.y + 0.30, cz, 1.38, 0.92, 1.32, 0, i, 0, P.leafDark);
      batch.add("shrub_puffs", softBushPuffGeo, mats.leafInstanced, cx + 0.48, h.y + 0.24, cz + 0.26, 1.02, 0.78, 0.98, 0, i + 1, 0, P.leafMain);
      batch.add("shrub_puffs", softBushPuffGeo, mats.leafInstanced, cx - 0.36, h.y + 0.26, cz - 0.18, 0.92, 0.74, 0.94, 0, i + 2, 0, P.leafMain);
      batch.add("shrub_puffs", softBushPuffGeo, mats.leafInstanced, cx + 0.08, h.y + 0.56, cz + 0.06, 0.88, 0.68, 0.86, 0, i + 3, 0, 0x9ed158);
    }
    for (let k = 0; k < 5; k++) {
      const a = i + k * 1.25;
      const r = shrub ? 0.42 + (k % 2) * 0.32 : 0.26 + (k % 2) * 0.36;
      const fx = cx + Math.cos(a) * r;
      const fy = h.y + (shrub ? 0.62 + (k % 2) * 0.16 : 0.14);
      const fz = cz + Math.sin(a) * r;
      if (k % 2 === 0) {
        batch.add("wildflower_specks", ORB, luminousFlowerMat, fx, fy + 0.08, fz, 0.17, 0.14, 0.17, 0, 0, 0, 0xfff8e6);
      } else {
        batch.add("flowers", flGeo, mats.flowerInstanced, fx, fy, fz, 1, 1, 1, 0, a, 0, flColors[(i + k) % 4]);
        batch.add("flower_centers", ORB, mats.flowerInstanced, fx, fy + 0.05, fz, 0.12, 0.08, 0.12, 0, 0, 0, P.flowerYellow);
      }
    }
  });

  // Lush Curved Sunlit Meadow Grass Tufts & Glowing White Wildflower Clusters (Blender 5.3 foreground style)
  const grassBladeGeo = (() => {
    const pos = [];
    const nor = [];
    const blades = [
      [0, 0, 0, 0.15, 0.62, 0.10],
      [-0.16, 0, 0.10, 0.13, 0.52, -0.14],
      [0.16, 0, -0.08, 0.13, 0.56, 0.14],
      [0.04, 0, 0.18, 0.12, 0.46, -0.11],
      [-0.08, 0, -0.16, 0.12, 0.49, 0.12],
      [0.19, 0, 0.12, 0.10, 0.40, 0.15],
      [-0.19, 0, -0.06, 0.10, 0.42, -0.15],
    ];
    for (let bi = 0; bi < blades.length; bi++) {
      const [bx, by, bz, bw, bh, lean] = blades[bi];
      const ang = bi * 0.92;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const x0 = bx - bw * 0.5 * ca, z0 = bz - bw * 0.5 * sa;
      const x1 = bx + bw * 0.5 * ca, z1 = bz + bw * 0.5 * sa;
      const xt = bx + lean * ca, zt = bz + lean * sa;
      pos.push(x0, by, z0, x1, by, z1, xt, by + bh, zt);
      nor.push(0, 0.88, 0.47, 0, 0.88, 0.47, 0, 0.98, 0.20);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.computeBoundingSphere();
    return g;
  })();
  const grassTones = [0x92cb54, 0xb0df6c, 0x7cb64b, 0xcce472];
  for (let gi = 0; gi < 220; gi++) {
    const a = gi * 2.39996;
    const rad = 6.2 + Math.sqrt((gi + 0.5) / 220) * 25.0;
    const gx = Math.cos(a) * rad;
    const gz = Math.sin(a) * rad + 6.5;
    if (Math.hypot(gx, gz - 14.5) < 7.8) continue;
    if (Math.abs(gx) < 3.4 && gz > 23.0) continue;
    const gh = sampleSunlightTerrainHeight(gx, gz);
    if (!gh.valid || gh.y < L2_Y - 0.15) continue;
    const sc = 0.85 + ((gi * 17) % 10) * 0.06;
    batch.add("painterly_grass", grassBladeGeo, mats.leafInstanced, gx, gh.y - 0.03, gz, sc, sc, sc, 0, a, 0, grassTones[gi % grassTones.length]);
    if (gi % 4 === 0) {
      batch.add("wildflower_specks", ORB, luminousFlowerMat, gx + Math.cos(a) * 0.14, gh.y + 0.42 * sc, gz + Math.sin(a) * 0.14, 0.15, 0.12, 0.15, 0, 0, 0, 0xfff8e6);
      batch.add("wildflower_specks", ORB, luminousFlowerMat, gx - Math.sin(a) * 0.16, gh.y + 0.34 * sc, gz + Math.cos(a) * 0.12, 0.12, 0.10, 0.12, 0, 0, 0, 0xffefbe);
    }
  }
  // Extra dense sunlit grass & glowing white wildflowers hugging the coral-pink foreground stone wall!
  for (let wi = 0; wi < 28; wi++) {
    const side = wi < 14 ? -1 : 1;
    const u = (wi % 14) / 13;
    const gx = side * (3.5 + u * 6.0) + Math.sin(wi * 3.1) * 0.35;
    const gz = 28.4 + Math.cos(wi * 2.3) * 0.75;
    const gh = sampleSunlightTerrainHeight(gx, gz);
    if (!gh.valid) continue;
    const sc = 0.95 + (wi % 4) * 0.12;
    batch.add("painterly_grass", grassBladeGeo, mats.leafInstanced, gx, gh.y - 0.02, gz, sc, sc, sc, 0, wi * 0.9, 0, grassTones[wi % grassTones.length]);
    if (wi % 2 === 0) {
      batch.add("wildflower_specks", ORB, luminousFlowerMat, gx + 0.12, gh.y + 0.48 * sc, gz - 0.08, 0.16, 0.13, 0.16, 0, 0, 0, 0xfff9ea);
    }
  }

  // Solid colliders for fences, rope fence, notice board, mailbox, lamps, benches, trees, shrubs & stair walls
  for (let i = 0; i < ropePosts.length - 1; i++) {
    const a = ropePosts[i], b = ropePosts[i + 1];
    const rLen = Math.hypot(b.x - a.x, b.z - a.z);
    const rYaw = Math.atan2(b.x - a.x, b.z - a.z);
    terrainColliders.push({
      ox: (a.x + b.x) * 0.5,
      oz: (a.z + b.z) * 0.5,
      rotY: Math.abs(rYaw) < 1e-4 ? 1e-4 : rYaw,
      minX: -0.22,
      maxX: 0.22,
      minZ: -rLen * 0.5 - 0.14,
      maxZ: rLen * 0.5 + 0.14,
      minY: L1_Y - 0.5,
      maxY: L1_Y + 1.8,
    });
  }
  for (const [x1, z1, x2, z2] of fenceRuns) {
    const fLen = Math.hypot(x2 - x1, z2 - z1);
    const fYaw = Math.atan2(x2 - x1, z2 - z1);
    if (Math.abs(z2 - z1) < 0.05) {
      terrainColliders.push({
        minX: Math.min(x1, x2) - 0.18,
        maxX: Math.max(x1, x2) + 0.18,
        minZ: z1 - 0.22,
        maxZ: z1 + 0.22,
        minY: L2_Y - 0.4,
        maxY: L2_Y + 1.6,
      });
    } else {
      terrainColliders.push({
        ox: (x1 + x2) * 0.5,
        oz: (z1 + z2) * 0.5,
        rotY: Math.abs(fYaw) < 1e-4 ? 1e-4 : fYaw,
        minX: -0.22,
        maxX: 0.22,
        minZ: -fLen * 0.5 - 0.16,
        maxZ: fLen * 0.5 + 0.16,
        minY: L2_Y - 0.4,
        maxY: L2_Y + 1.6,
      });
    }
  }
  // Notice board & mailbox
  terrainColliders.push({ ox: -6.6, oz: 22.8, rotY: 0.26, minX: -1.15, maxX: 1.15, minZ: -0.35, maxZ: 0.35, minY: L2_Y - 0.4, maxY: L2_Y + 2.8 });
  terrainColliders.push({ ox: 7.4, oz: 19.5, r: 0.38, minY: L2_Y - 0.4, maxY: L2_Y + 1.8 });
  // Bracket lamps
  for (const [lx, lz] of [[-4.4, 25.5], [4.4, 25.5], [-6.5, 8.6], [6.5, 8.6]]) {
    terrainColliders.push({ ox: lx, oz: lz, r: 0.32, minY: L2_Y - 0.4, maxY: L2_Y + 3.6 });
  }
  // Plaza benches
  for (const [bx, bz] of [[6.6, 13.5], [-6.6, 13.5]]) {
    terrainColliders.push({ minX: bx - 0.45, maxX: bx + 0.45, minZ: bz - 1.15, maxZ: bz + 1.15, minY: L2_Y - 0.4, maxY: L2_Y + 1.5 });
  }
  // Palm trunks & round tree trunks
  for (const [px, py, pz] of palmSpots) {
    terrainColliders.push({ ox: px, oz: pz, r: 0.48, minY: py - 0.6, maxY: py + 5.0 });
  }
  for (const [tx, ty, tz, ts] of roundTrees) {
    terrainColliders.push({ ox: tx, oz: tz, r: 0.46 * ts, minY: ty - 0.6, maxY: ty + 4.0 });
  }
  // Shrubs
  for (const [cx, cz, shrub] of clusters) {
    if (!shrub) continue;
    const sh = sampleSunlightTerrainHeight(cx, cz);
    terrainColliders.push({ ox: cx, oz: cz, r: 0.68, minY: sh.y - 0.4, maxY: sh.y + 1.3 });
  }
  // Staircase side retaining walls (prevent sideways clipping into/under stairs)
  for (const st of [FRONT_STAIRS, REAR_STAIRS]) {
    const zMin = Math.min(st.z0, st.z1);
    const zMax = Math.max(st.z0, st.z1);
    const yMin = Math.min(st.y0, st.y1) - 0.4;
    const yMax = Math.max(st.y0, st.y1) + 1.5;
    const hw = st.w * 0.5;
    terrainColliders.push({ minX: st.x - hw - 0.38, maxX: st.x - hw + 0.04, minZ: zMin, maxZ: zMax, minY: yMin, maxY: yMax });
    terrainColliders.push({ minX: st.x + hw - 0.04, maxX: st.x + hw + 0.38, minZ: zMin, maxZ: zMax, minY: yMin, maxY: yMax });
  }

  // Flush ALL InstancedMeshes into the scene in minimal draw calls!
  // Clean Big-Block Coral-Pink Storybook Stone Wall (solid hand-chiseled stone volumes, zero noisy mini-brick texture!)
  const wallBlockGeo = createBeveledBoxGeometry(1.18, 0.68, 0.54, 0.10);
  const wallPalette = [0xf4a698, 0xec9286, 0xf8bbb0, 0xe88a80];
  const wallCoords = [
    [-8.6, 28.6, 0.14], [-7.4, 28.8, -0.06], [-6.2, 28.9, 0.09], [-5.0, 29.0, -0.05], [-3.8, 29.1, 0.07],
    [3.8, 29.1, -0.08], [5.0, 29.0, 0.05], [6.2, 28.9, -0.07], [7.4, 28.8, 0.09], [8.6, 28.6, -0.12],
  ];
  for (let wi = 0; wi < wallCoords.length; wi++) {
    const [wx, wz, wr] = wallCoords[wi];
    const wh = sampleSunlightTerrainHeight(wx, wz);
    const wy = (wh.valid ? wh.y : L2_Y) + 0.28 + ((wi % 3) - 1) * 0.04;
    batch.add(
      "coral_wall",
      wallBlockGeo,
      mats.coralStoneWall || mats.stoneInstanced,
      wx, wy, wz,
      0.94 + (wi % 3) * 0.09,
      0.86 + ((wi * 5) % 3) * 0.11,
      0.95 + (wi % 2) * 0.10,
      ((wi % 2) - 0.5) * 0.04,
      wr,
      (((wi * 3) % 3) - 1) * 0.03,
      wallPalette[wi % wallPalette.length]
    );
  }

  batch.flush(root);

  // Golden-Hour Floating Sun Motes (1 GPU-animated Points draw call, zero per-frame CPU work, WeChat-safe)
  const moteCount = 140;
  const motePos = new Float32Array(moteCount * 3);
  const motePhase = new Float32Array(moteCount);
  for (let mi = 0; mi < moteCount; mi++) {
    const ma = mi * 2.39996;
    const mr = 2.0 + Math.sqrt((mi + 0.5) / moteCount) * 26.0;
    motePos[mi * 3] = Math.cos(ma) * mr;
    motePos[mi * 3 + 1] = L2_Y + 0.8 + ((mi * 37) % 100) / 100 * 6.2;
    motePos[mi * 3 + 2] = Math.sin(ma) * mr + 12.0;
    motePhase[mi] = (mi * 0.6180339) % 1;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute("aPhase", new THREE.BufferAttribute(motePhase, 1));
  const moteMat = new THREE.ShaderMaterial({
    uniforms: { uTime: STYLIZED_TIME },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float ph = aPhase * 6.28318;
        p.x += sin(uTime * 0.45 + ph) * 0.55;
        p.y += sin(uTime * 0.62 + ph * 1.7) * 0.38;
        p.z += cos(uTime * 0.38 + ph * 1.3) * 0.55;
        vAlpha = 0.32 + 0.52 * (0.5 + 0.5 * sin(uTime * 1.4 + ph * 2.1));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((3.2 + aPhase * 4.2) * (28.0 / max(2.0, -mv.z)), 1.5, 9.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(vec3(1.0, 0.92, 0.68), glow * glow * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sunMotes = new THREE.Points(moteGeo, moteMat);
  sunMotes.name = "sunlight_golden_motes";
  sunMotes.frustumCulled = false;
  root.add(sunMotes);

  root.userData.occluders = occluders;
  root.userData.colliders = terrainColliders;

  islandGrp.add(root);
  return root;
}

/**
 * 04. Unified Terrain Height Sampler sharing exact CLIFF_DESCRIPTORS, rotated footprints,
 * PEAK_RAMP_WIDTH (3.2m), and shoreline contour (sampleShoreRadius)!
 */
/**
 * TASK 03 & 04: Real polygon & cached CatmullRomCurve3 ground sampler with step-height reachability.
 * Prevents snapping from L2 up to L3 cliffs and physically rejects non-walkable steep crags!
 */
export function sampleGround({ x, z, currentY = null, maxStepUp = 1.15, maxStepDown = 5.0, playerRadius = 0.42 } = {}) {
  const candidates = [];
  const push = (y, tier, walkable, surfaceId, surfaceType) => candidates.push({ y, tier, walkable, surfaceId, surfaceType });

  // 1. Front Pier + T-Boardwalk + Boarding Ramp + Back Pier (strictly matches visual planks: |x|<=2.75, z<=49.1!)
  if (Math.abs(x) <= 2.75 && z >= 39.0 && z <= 49.1) push(PIER_Y + 0.15, 0, true, "front_pier", "pier");
  if (x >= -7.2 && x <= 10.2 && z >= 38.8 && z <= 43.4) push(PIER_Y + 0.04, 0, true, "t_boardwalk", "pier");
  if (x >= 5.0 && x <= 11.4 && z >= 38.2 && z <= 48.0) push(1.53, 0, true, "boarding_ramp", "pier");
  if (x >= -19.6 && x <= -9.4 && z <= -37.5 && z >= -49.5) push(1.60, 0, true, "back_pier", "pier");

  // 2. Front & Rear Stone Staircases (exact visual half-width minus player radius margin)
  if (Math.abs(x - FRONT_STAIRS.x) <= FRONT_STAIRS.w * 0.5 && z >= FRONT_STAIRS.z1 - 0.3 && z <= FRONT_STAIRS.z0 + 0.3) {
    const t = clamp((FRONT_STAIRS.z0 - z) / (FRONT_STAIRS.z0 - FRONT_STAIRS.z1), 0, 1);
    push(lerp(FRONT_STAIRS.y0, FRONT_STAIRS.y1, t), 1, true, "front_stairs", "stairs");
  }
  if (Math.abs(x - REAR_STAIRS.x) <= REAR_STAIRS.w * 0.5 && z >= REAR_STAIRS.z1 - 0.4 && z <= REAR_STAIRS.z0 + 0.3) {
    const t = clamp((REAR_STAIRS.z0 - z) / (REAR_STAIRS.z0 - REAR_STAIRS.z1), 0, 1);
    push(lerp(REAR_STAIRS.y0, REAR_STAIRS.y1, t), 2, true, "rear_stairs", "stairs");
  }

  // 3. Cached CatmullRomCurve3 Paths (exact visual half-width minus player edge margin!)
  for (const path of CACHED_PATHS) {
    const pts = path.samples;
    const effHalfW = Math.max(0.55, path.width * 0.5 - playerRadius * 0.45);
    let bestD = Infinity, bestY = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i].center, b = pts[i + 1].center;
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / len2, 0, 1);
      const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
      if (d <= effHalfW && d < bestD) {
        bestD = d;
        bestY = lerp(a.y, b.y, t);
      }
    }
    if (bestD < Infinity) push(bestY, path.tier, true, path.id, path.surface);
  }

  // 4. Real Polygon Point-in-Polygon check against rendered CLIFF_POLYGONS (zero ellipse approximation!)
  for (const cp of CLIFF_POLYGONS) {
    const cosR = Math.cos(cp.rotY), sinR = Math.sin(cp.rotY);
    const dx = x - cp.x, dz = z - cp.z;
    const lx = dx * cosR - dz * sinR;
    const lz = dx * sinR + dz * cosR;
    if (pointInPoly2D(lx, lz, cp.poly)) {
      push(cp.topY, 2, cp.walkable, cp.id, cp.walkable ? "summit" : "steep_crag");
    }
  }

  // 5. L2 Village Plateau (matching perturbed contour) — SOLID outer cliff rim (prevents walking into hollow island!)
  const midAngle = Math.atan2(z - 2.0, x);
  const midR = 29.5 * (1 + 0.055 * Math.sin(midAngle * 3 + 2.0) + 0.03 * Math.cos(midAngle * 5 - 2.4));
  const midDist = Math.hypot(x, z - 2.0);
  const insideMidPlateau = midDist <= midR;
  const insideAnyCliff = candidates.some((c) => c.tier === 2 && (c.surfaceType === "summit" || c.surfaceType === "steep_crag"));
  // Only push L2 plateau if not hidden underneath a solid L3 cliff when player is below cliff top
  if (insideMidPlateau && (!insideAnyCliff || typeof currentY !== "number" || currentY >= L3_Y - 0.8)) {
    push(L2_Y, 1, true, "l2_plaza", "plaza");
  }

  // 6. L1 Beach vs Ocean (matching exact sampleShoreRadius!)
  // Strictly exclude L1 beach underneath the solid L2 mid-plateau so players/NPCs NEVER walk into the hollow island!
  const shoreAngle = Math.atan2(z, x);
  const shoreR = sampleShoreRadius(shoreAngle, 42.0, 1.4);
  const dist = Math.hypot(x, z);
  const onStairOrRamp = candidates.some((c) => c.surfaceType === "stairs" || c.surfaceType === "ramp");
  if (!insideMidPlateau || onStairOrRamp) {
    if (dist <= shoreR * 0.96) push(L1_Y, 0, true, "l1_beach", "beach");
    else if (dist <= shoreR * 1.03) push(lerp(L1_Y, 0.12, (dist - shoreR * 0.96) / (shoreR * 0.07)), 0, true, "l1_intertidal", "intertidal");
  }

  if (!candidates.length) {
    return { valid: false, y: 0.0, walkable: false, tier: -1, surfaceId: "ocean", surfaceType: "ocean" };
  }

  // If no currentY provided (static prop placement), pick highest candidate
  if (typeof currentY !== "number") {
    candidates.sort((a, b) => b.y - a.y);
    const top = candidates[0];
    return { valid: top.walkable, ...top };
  }

  // Check if a non-walkable steep crag blocks this spot at player's height
  const blockingCrag = candidates.find((c) => !c.walkable && currentY < c.y + 0.5 && currentY >= L2_Y - 0.5);
  if (blockingCrag) {
    return { valid: false, y: blockingCrag.y, walkable: false, tier: 2, surfaceId: blockingCrag.surfaceId, surfaceType: "steep_crag" };
  }

  // Filter strictly to reachable surfaces within [currentY - maxStepDown, currentY + maxStepUp]
  // Prevents snapping from L2 (2.80m) onto L3 cliffs (6.60m) when walking past a cliff wall!
  const reachable = candidates.filter((c) => c.walkable && c.y <= currentY + maxStepUp && c.y >= currentY - maxStepDown);
  if (!reachable.length) {
    return { valid: false, y: currentY, walkable: false, tier: -1, surfaceId: "cliff_wall", surfaceType: "steep_cliff" };
  }
  // Prefer highest reachable surface (smoothly steps up stairs/trails!)
  reachable.sort((a, b) => b.y - a.y);
  return { valid: true, ...reachable[0] };
}

export function sampleSunlightTerrainHeight(localX, localZ, currentY = null) {
  const res = sampleGround({ x: localX, z: localZ, currentY });
  return { y: res.y, tier: res.tier, onRamp: res.surfaceType === "stairs" || res.surfaceType === "trail" || res.surfaceType === "ramp", valid: res.valid, surfaceId: res.surfaceId, surfaceType: res.surfaceType };
}
