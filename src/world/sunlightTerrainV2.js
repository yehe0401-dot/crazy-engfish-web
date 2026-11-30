// Sunlight Island V2 — Step 3: Composition-Driven Environmental Polish
// Task 1: Pier spawn sightline framing (front stairs -> fountain -> unobstructed Lighthouse left + Pavilion right)
// Task 2: Angular faceted warm-sandstone cliffs (4 primary blocks + secondary ledges) + visible winding switchback trail + blue trail flags
// Task 3: Vintage bracket street lamps, warm-wood roofed notice board, red village mailbox & plaza benches
// Task 4: Zero-clipping lantern crane, docked blue-white skiff, rod barrel + cargo crates, beach rope fence, clustered rocks & starfish/shells
// Task 5: 3-Layer clustered vegetation (round-canopy trees + shrubs + concentrated red/yellow/pink/white flower clusters)
// Task 6: 100% shared geometries & materials (zero external textures, ultra-low draw/memory footprint)

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { clamp, lerp } from "../utils/utils.js";

export const L1_Y = 0.95;
export const PIER_Y = 1.30;
export const L2_Y = 2.80;
export const L3_Y = 6.60;
export const PEAK_Y = 8.40;

const FRONT_STAIRS = { x: 0, w: 5.8, z0: 39.2, y0: PIER_Y, z1: 30.8, y1: L2_Y };
const REAR_STAIRS = { x: 0, w: 5.2, z0: 5.2, y0: L2_Y, z1: -4.6, y1: L3_Y };
const PEAK_RAMP = [
  { x: 0.0, y: L3_Y, z: -5.2 },
  { x: 4.8, y: 7.15, z: -7.2 },
  { x: 9.2, y: 7.80, z: -9.4 },
  { x: 12.0, y: PEAK_Y, z: -12.0 },
];
const EAST_SLOPE = { x0: 26.5, z0: 26.0, y0: 0.55, x1: 19.5, z1: 18.0, y1: L2_Y, w: 6.0 };
const BACK_RAMP = { x0: -14.8, z0: -22.0, y0: L2_Y, x1: -14.5, z1: -39.5, y1: 1.60, w: 4.8 };

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const ORB = new THREE.SphereGeometry(0.5, 8, 6);
const ROCK_GEO = new THREE.DodecahedronGeometry(1, 0);

function makeTierGeo(topR, botR, height, segs, seed, wobble, topHex, sideHex) {
  const geo = new THREE.CylinderGeometry(topR, botR, height, segs, 3, false);
  const pos = geo.attributes.position;
  const colors = topHex != null ? new Float32Array(pos.count * 3) : null;
  const cTop = topHex != null ? new THREE.Color(topHex) : null;
  const cWarm = topHex != null ? new THREE.Color(topHex).offsetHSL(0.02, 0.05, 0.04) : null;
  const cSide = sideHex != null ? new THREE.Color(sideHex) : null;
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    if (r > 0.01) {
      const n = 1 + wobble * Math.sin(a * 3 + seed) + wobble * 0.45 * Math.cos(a * 5 - seed * 1.3);
      pos.setX(i, x * n);
      pos.setZ(i, z * n);
    }
    if (colors) {
      if (y > height * 0.42) {
        const p = Math.sin(x * 0.16 + seed) * Math.cos(z * 0.15 - seed);
        cTmp.copy(p > 0.15 ? cWarm : cTop);
      } else {
        cTmp.copy(cSide || cTop);
      }
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }
  }
  if (colors) geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Angular faceted warm-sandstone cliff block (primary block + secondary terrace bevel + grass cap)
 * Eliminates smooth "tuna can" cylinders on the High Layer!
 */
function buildBlockyCliff(parent, x, baseY, z, w, h, d, mats, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  g.rotation.y = rotY;
  // Lower wide rock footing (primary mass)
  const lower = new THREE.Mesh(BOX, mats.cliffDark);
  lower.position.set(0, h * 0.34, 0);
  lower.scale.set(w * 1.12, h * 0.68, d * 1.12);
  g.add(lower);
  // Upper faceted sandstone cliff core
  const upper = new THREE.Mesh(BOX, mats.cliffMain);
  upper.position.set(0, h * 0.72, 0);
  upper.scale.set(w, h * 0.52, d);
  g.add(upper);
  // Secondary angular rock buttresses on corners for rich Zelda cliff silhouette
  for (const [bx, bz, bw, bh, bd] of [
    [-w * 0.44, d * 0.38, w * 0.36, h * 0.62, d * 0.36],
    [w * 0.42, d * 0.36, w * 0.34, h * 0.74, d * 0.34],
    [-w * 0.38, -d * 0.40, w * 0.38, h * 0.56, d * 0.36],
  ]) {
    const buttress = new THREE.Mesh(BOX, mats.cliffLight);
    buttress.position.set(bx, bh * 0.5, bz);
    buttress.scale.set(bw, bh, bd);
    buttress.rotation.y = 0.25;
    g.add(buttress);
  }
  // Lush green grass cap overhanging slightly like concept art
  const cap = new THREE.Mesh(BOX, mats.grassCap);
  cap.position.set(0, h - 0.14, 0);
  cap.scale.set(w * 1.04, 0.36, d * 1.04);
  g.add(cap);
  parent.add(g);
  return g;
}

function buildStraightStairs(parent, st, steps, treadMat, wallMat) {
  const dz = (st.z1 - st.z0) / steps;
  const dy = (st.y1 - st.y0) / steps;
  for (let i = 0; i < steps; i++) {
    const yTop = st.y0 + dy * (i + 1);
    const zMid = st.z0 + dz * (i + 0.5);
    const stepH = yTop - st.y0 + 0.45;
    const tread = new THREE.Mesh(BOX, treadMat);
    tread.position.set(st.x, st.y0 + stepH * 0.5 - 0.45, zMid);
    tread.scale.set(st.w, stepH, Math.abs(dz) + 0.22);
    parent.add(tread);
  }
  const totalLen = Math.hypot(st.z1 - st.z0, st.y1 - st.y0);
  const pitch = Math.atan2(st.y1 - st.y0, Math.abs(st.z1 - st.z0));
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(BOX, wallMat);
    wall.position.set(st.x + s * (st.w * 0.5 + 0.34), (st.y0 + st.y1) * 0.5 + 0.22, (st.z0 + st.z1) * 0.5);
    wall.rotation.x = pitch;
    wall.scale.set(0.62, 0.92, totalLen + 0.45);
    parent.add(wall);
  }
}

/** Task 3: Vintage timber-and-iron bracket street lamp (replaces plain straight sticks). */
function buildBracketLamp(parent, x, y, z, yaw, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const plinth = new THREE.Mesh(BOX, mats.wall);
  plinth.position.y = 0.22;
  plinth.scale.set(0.46, 0.44, 0.46);
  const post = new THREE.Mesh(BOX, mats.woodDark);
  post.position.y = 1.65;
  post.scale.set(0.18, 2.7, 0.18);
  const arm = new THREE.Mesh(BOX, mats.woodDark);
  arm.position.set(0.42, 2.88, 0);
  arm.scale.set(0.92, 0.12, 0.12);
  const brace = new THREE.Mesh(BOX, mats.woodDark);
  brace.position.set(0.24, 2.66, 0);
  brace.rotation.z = 0.72;
  brace.scale.set(0.55, 0.08, 0.08);
  const cap = new THREE.Mesh(BOX, mats.blue);
  cap.position.set(0.76, 2.74, 0);
  cap.scale.set(0.42, 0.14, 0.42);
  const glow = new THREE.Mesh(BOX, mats.glow);
  glow.position.set(0.76, 2.46, 0);
  glow.scale.set(0.32, 0.42, 0.32);
  g.add(plinth, post, arm, brace, cap, glow);
  parent.add(g);
}

/** Task 3: Warm-wood pitched-roof Notice Board with colorful pinned notes. */
function buildWarmNoticeBoard(parent, x, y, z, ry, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  for (const sx of [-1.05, 1.05]) {
    const leg = new THREE.Mesh(BOX, mats.woodDark);
    leg.position.set(sx, 1.15, 0);
    leg.scale.set(0.2, 2.3, 0.2);
    g.add(leg);
  }
  const board = new THREE.Mesh(BOX, mats.woodLight);
  board.position.set(0, 1.48, 0);
  board.scale.set(2.25, 1.32, 0.14);
  const frame = new THREE.Mesh(BOX, mats.wood);
  frame.position.set(0, 1.48, -0.02);
  frame.scale.set(2.42, 1.48, 0.12);
  const roof = new THREE.Mesh(BOX, mats.blue);
  roof.position.set(0, 2.32, 0.04);
  roof.rotation.x = 0.18;
  roof.scale.set(2.75, 0.18, 0.82);
  g.add(frame, board, roof);
  // 4 colorful pinned parchment/poster notes
  const noteColors = [mats.white, mats.flwYellow, mats.flwPink, mats.white];
  [[-0.65, 1.68], [0.05, 1.72], [0.68, 1.62], [-0.28, 1.18]].forEach(([nx, ny], i) => {
    const n = new THREE.Mesh(BOX, noteColors[i]);
    n.position.set(nx, ny, 0.085);
    n.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.06;
    n.scale.set(0.42, 0.46, 0.03);
    g.add(n);
  });
  parent.add(g);
  return g;
}

/** Task 5 Layer 1: Shared-geometry fluffy round-canopy tree (pairs with coastal palms). */
function buildRoundTree(parent, x, y, z, s, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  const trunk = new THREE.Mesh(CYL, mats.wood);
  trunk.position.y = 1.25;
  trunk.scale.set(0.55, 2.5, 0.55);
  const c1 = new THREE.Mesh(ORB, mats.treeDark);
  c1.position.set(0, 2.85, 0);
  c1.scale.set(2.6, 2.0, 2.6);
  const c2 = new THREE.Mesh(ORB, mats.treeLight);
  c2.position.set(0.65, 3.25, 0.45);
  c2.scale.set(1.85, 1.55, 1.85);
  const c3 = new THREE.Mesh(ORB, mats.treeMid);
  c3.position.set(-0.68, 3.05, -0.35);
  c3.scale.set(1.75, 1.45, 1.75);
  g.add(trunk, c1, c2, c3);
  parent.add(g);
}

/** Task 5 Layer 2 & 3: Clustered shrub + multi-color flowers (red/yellow/pink/white). */
function buildFlowerCluster(parent, x, y, z, seed, mats, withShrub = true) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (withShrub) {
    const b1 = new THREE.Mesh(ORB, mats.bush);
    b1.position.set(0, 0.34, 0);
    b1.scale.set(1.45, 0.88, 1.35);
    const b2 = new THREE.Mesh(ORB, mats.treeLight);
    b2.position.set(0.55, 0.24, 0.32);
    b2.scale.set(0.95, 0.65, 0.95);
    g.add(b1, b2);
  }
  const fMats = [mats.flwRed, mats.flwYellow, mats.flwPink, mats.white];
  for (let i = 0; i < 4; i++) {
    const a = seed + i * 1.57;
    const r = withShrub ? 0.35 + (i % 2) * 0.28 : 0.25 + (i % 2) * 0.32;
    const fl = new THREE.Mesh(ORB, fMats[(seed + i) % 4]);
    fl.position.set(Math.cos(a) * r, withShrub ? 0.68 + (i % 2) * 0.12 : 0.18, Math.sin(a) * r);
    fl.scale.setScalar(0.28);
    g.add(fl);
  }
  parent.add(g);
}

/** Task 4: Clustered coastal rock formation (1 large + 2 medium + 3 pebbles). */
function buildRockCluster(parent, x, y, z, scale, mat) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const pieces = [
    [0, 0.35, 0, 1.55, 1.05, 1.45, 0.2],
    [1.35, 0.18, 0.65, 0.95, 0.72, 0.9, 1.1],
    [-1.15, 0.15, 0.85, 0.78, 0.58, 0.82, 2.3],
    [0.55, -0.05, 1.45, 0.42, 0.3, 0.42, 0.8],
    [-0.65, -0.05, 1.55, 0.35, 0.26, 0.38, 1.9],
  ];
  for (const [px, py, pz, sx, sy, sz, ry] of pieces) {
    const r = new THREE.Mesh(ROCK_GEO, mat);
    r.position.set(px * scale, py * scale, pz * scale);
    r.scale.set(sx * scale, sy * scale, sz * scale);
    r.rotation.y = ry;
    g.add(r);
  }
  parent.add(g);
}

/** Task 4: Charming blue-and-white wooden fishing skiff docked beneath the lantern crane. */
function buildDockedSkiff(parent, x, y, z, ry, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  const hull = new THREE.Mesh(BOX, mats.blue);
  hull.position.y = 0.25;
  hull.scale.set(2.3, 0.85, 4.6);
  const stripe = new THREE.Mesh(BOX, mats.red);
  stripe.position.y = 0.02;
  stripe.scale.set(2.36, 0.16, 4.66);
  const deck = new THREE.Mesh(BOX, mats.white);
  deck.position.y = 0.72;
  deck.scale.set(2.2, 0.16, 4.4);
  const cabin = new THREE.Mesh(BOX, mats.white);
  cabin.position.set(0, 1.35, -0.45);
  cabin.scale.set(1.55, 1.15, 1.75);
  const cRoof = new THREE.Mesh(BOX, mats.blue);
  cRoof.position.set(0, 1.98, -0.45);
  cRoof.scale.set(1.72, 0.16, 1.95);
  const flag = new THREE.Mesh(BOX, mats.red);
  flag.position.set(0.28, 2.55, -0.95);
  flag.scale.set(0.55, 0.32, 0.06);
  const mast = new THREE.Mesh(BOX, mats.woodDark);
  mast.position.set(0, 2.38, -0.95);
  mast.scale.set(0.08, 0.75, 0.08);
  g.add(hull, stripe, deck, cabin, cRoof, mast, flag);
  parent.add(g);
}

export function buildSunlightTerrainV2(islandGrp, ir = 42.0) {
  const grad = getToonGradient();
  const root = new THREE.Group();
  root.name = "sunlight_terrain_v2";
  const t = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: grad });

  const mats = {
    seabed: t(0x526470),
    sand: t(0xf3dea1),
    grassVtx: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad }),
    grassCap: t(0x6ec95f),
    cliffMain: t(0xb28355),
    cliffLight: t(0xc7996b),
    cliffDark: t(0x946840),
    rockGrey: t(0x8a959e),
    road: t(0xeadcc0),
    step: t(0xd1cabd),
    wall: t(0xa2a7ab),
    wood: t(0x8a5b36),
    woodDark: t(0x5a3a22),
    woodLight: t(0xc7925b),
    blue: t(0x2b6fb8),
    white: t(0xfaf6eb),
    red: t(0xe04f43),
    treeDark: t(0x3c9145),
    treeMid: t(0x4ea84f),
    treeLight: t(0x67bf5a),
    bush: t(0x4ba64e),
    flwRed: t(0xe85858),
    flwYellow: t(0xffd54f),
    flwPink: t(0xff84a8),
    starfish: t(0xf47b52),
    rope: t(0xd8c196),
    glow: new THREE.MeshBasicMaterial({ color: 0xffe68a }),
  };

  // ==================== L1: Low Layer Beach & Seabed (0 - 0.95m) ====================
  const seabed = new THREE.Mesh(makeTierGeo(ir + 1.5, ir + 8.5, 20.5, 28, 1.2, 0.10), mats.seabed);
  seabed.position.y = -9.4;
  root.add(seabed);

  const beach = new THREE.Mesh(makeTierGeo(ir - 0.5, ir + 1.8, 1.3, 28, 1.4, 0.09), mats.sand);
  beach.position.y = 0.30;
  root.add(beach);

  // ==================== L2: Mid-Layer Village Plateau (y = 2.80m) ====================
  const midCliff = new THREE.Mesh(
    makeTierGeo(29.5, 32.0, 1.95, 30, 2.0, 0.06, 0x6bc85e, 0xa4794f),
    mats.grassVtx
  );
  midCliff.position.set(0, 1.825, 2.0);
  root.add(midCliff);

  // Central Flagstone Plaza Pad at (0, 2.80, 13.5)
  const plazaRing = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.9, 0.14, 24), mats.wall);
  plazaRing.position.set(0, L2_Y - 0.02, 13.5);
  const plazaFloor = new THREE.Mesh(new THREE.CylinderGeometry(7.9, 8.0, 0.16, 24), mats.road);
  plazaFloor.position.set(0, L2_Y - 0.015, 13.5);
  root.add(plazaRing, plazaFloor);

  // ==================== TASK 2: Blocky Faceted High-Layer Cliffs (4 primary terraced rock blocks!) ====================
  // Block 1: Left Lighthouse Mesa (shifted left to x=-11.8 so Lighthouse clears top quest bar cleanly!)
  buildBlockyCliff(root, -11.8, L2_Y, -14.8, 11.8, L3_Y - L2_Y, 11.2, mats, 0.12);
  // Block 2: Central Stair Landing Terrace catching the 14-step rear stairs
  buildBlockyCliff(root, -0.5, L2_Y, -8.8, 11.2, L3_Y - L2_Y, 7.6, mats, -0.05);
  // Block 3: Center-Right Tall Dramatic Sandstone Crag (rises to 9.4m iconic silhouette!)
  buildBlockyCliff(root, 4.2, L2_Y, -16.8, 9.2, 6.6, 8.6, mats, 0.18);
  // Block 4: Right Lookout Pavilion Peak (y = 8.40m!)
  buildBlockyCliff(root, 12.2, L2_Y, -14.8, 10.6, PEAK_Y - L2_Y, 10.2, mats, -0.14);

  // Visible Winding Switchback Mountain Trail hugging the front-right cliff edge + 2 Blue Trail Flags!
  for (let i = 0; i < PEAK_RAMP.length - 1; i++) {
    const a = PEAK_RAMP[i], b = PEAK_RAMP[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, Math.hypot(dx, dz));
    const seg = new THREE.Mesh(BOX, mats.road);
    seg.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 - 0.08, (a.z + b.z) * 0.5);
    seg.rotation.set(pitch, yaw, 0, "YXZ");
    seg.scale.set(3.2, 0.42, len + 0.65);
    // Stone retaining wall beneath outer edge of switchback road
    const support = new THREE.Mesh(BOX, mats.cliffDark);
    support.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 - 1.4, (a.z + b.z) * 0.5 + 0.5);
    support.rotation.y = yaw;
    support.scale.set(3.5, 2.4, len + 0.4);
    root.add(support, seg);
  }
  // 2 Blue Pennant Trail-Marker Flags along the mountain climb!
  for (const [fx, fy, fz] of [[2.8, 6.85, -6.2], [9.6, 7.95, -9.8]]) {
    const pole = new THREE.Mesh(BOX, mats.woodDark);
    pole.position.set(fx, fy + 0.95, fz);
    pole.scale.set(0.14, 1.9, 0.14);
    const banner = new THREE.Mesh(BOX, mats.blue);
    banner.position.set(fx + 0.38, fy + 1.55, fz);
    banner.scale.set(0.72, 0.92, 0.08);
    const emblem = new THREE.Mesh(BOX, mats.white);
    emblem.position.set(fx + 0.38, fy + 1.58, fz + 0.05);
    emblem.scale.set(0.26, 0.34, 0.04);
    root.add(pole, banner, emblem);
  }

  // ==================== PROUD CENTRAL STONE STAIRCASES & L2 WALKWAYS ====================
  buildStraightStairs(root, FRONT_STAIRS, 9, mats.step, mats.wall);
  buildStraightStairs(root, REAR_STAIRS, 14, mats.step, mats.wall);

  const mainAve = new THREE.Mesh(BOX, mats.road);
  mainAve.position.set(0, L2_Y + 0.02, 25.0);
  mainAve.scale.set(5.4, 0.1, 13.0);
  const rearAve = new THREE.Mesh(BOX, mats.road);
  rearAve.position.set(0, L2_Y + 0.02, 6.2);
  rearAve.scale.set(4.8, 0.1, 4.5);
  root.add(mainAve, rearAve);
  for (const s of [-1, 1]) {
    const sidePath = new THREE.Mesh(BOX, mats.road);
    sidePath.position.set(s * 10.6, L2_Y + 0.02, 16.0);
    sidePath.scale.set(9.8, 0.1, 3.6);
    sidePath.rotation.y = s * 0.16;
    root.add(sidePath);
  }
  // Southeast sand slope & North back-pier ramp
  const sRamp = new THREE.Mesh(BOX, mats.sand);
  sRamp.position.set(23.0, 1.68, 22.0);
  sRamp.rotation.set(0.18, -0.58, 0);
  sRamp.scale.set(6.0, 0.55, 11.5);
  const bRamp = new THREE.Mesh(BOX, mats.step);
  bRamp.position.set(-14.6, 2.2, -30.5);
  bRamp.rotation.x = -0.09;
  bRamp.scale.set(4.8, 0.45, 17.5);
  root.add(sRamp, bRamp);

  // ==================== TASK 4: HARBOR & COASTLINE NARRATIVE DETAILS ====================
  const dockGrp = new THREE.Group();
  const crossDeck = new THREE.Mesh(BOX, mats.wood);
  crossDeck.position.set(1.5, PIER_Y - 0.14, 41.0);
  crossDeck.scale.set(16.8, 0.34, 4.2);
  dockGrp.add(crossDeck);
  for (const px of [-6.2, -2.5, 2.5, 6.2, 9.2]) {
    const pile = new THREE.Mesh(BOX, mats.woodDark);
    pile.position.set(px, 0.45, 42.8);
    pile.scale.set(0.38, 2.1, 0.38);
    dockGrp.add(pile);
  }
  // Striped dock stall (right wing, clear of Island Owner & main stairs!)
  const stall = new THREE.Group();
  stall.position.set(4.6, PIER_Y, 40.8);
  for (const [px, pz] of [[-1.05, -0.68], [1.05, -0.68], [-1.05, 0.68], [1.05, 0.68]]) {
    const p = new THREE.Mesh(BOX, mats.woodDark);
    p.position.set(px, 0.95, pz);
    p.scale.set(0.16, 1.9, 0.16);
    stall.add(p);
  }
  const counter = new THREE.Mesh(BOX, mats.woodLight);
  counter.position.set(0, 0.45, 0);
  counter.scale.set(2.15, 0.85, 1.32);
  stall.add(counter);
  for (let i = 0; i < 6; i++) {
    const aw = new THREE.Mesh(BOX, i % 2 === 0 ? mats.blue : mats.white);
    aw.position.set(-1.05 + i * 0.42, 1.95, 0);
    aw.scale.set(0.41, 0.14, 1.82);
    aw.rotation.x = 0.14;
    stall.add(aw);
  }
  dockGrp.add(stall);

  // Rod Barrel (鱼竿桶 with 3 angled rods) + Stacked Wooden Cargo Crates beside dock stall!
  const rodBarrel = new THREE.Mesh(CYL, mats.wood);
  rodBarrel.position.set(6.7, PIER_Y + 0.45, 40.6);
  rodBarrel.scale.set(0.62, 0.9, 0.62);
  dockGrp.add(rodBarrel);
  for (let i = 0; i < 3; i++) {
    const rod = new THREE.Mesh(CYL, mats.woodLight);
    rod.position.set(6.6 + i * 0.12, PIER_Y + 1.35, 40.55 + (i - 1) * 0.08);
    rod.rotation.z = -0.15 + i * 0.14;
    rod.scale.set(0.06, 2.3, 0.06);
    dockGrp.add(rod);
  }
  const crate1 = new THREE.Mesh(BOX, mats.woodLight);
  crate1.position.set(7.5, PIER_Y + 0.36, 41.2);
  crate1.scale.set(0.76, 0.72, 0.76);
  const crate2 = new THREE.Mesh(BOX, mats.wood);
  crate2.position.set(7.45, PIER_Y + 0.98, 41.15);
  crate2.rotation.y = 0.35;
  crate2.scale.set(0.56, 0.52, 0.56);
  dockGrp.add(crate1, crate2);

  // Timber lantern crane on right dock edge (100% clear of beach rocks!) + Docked Blue-White Skiff right underneath!
  const crane = new THREE.Group();
  crane.position.set(8.6, PIER_Y, 41.8);
  const cPost = new THREE.Mesh(BOX, mats.woodDark);
  cPost.position.set(0, 1.85, 0);
  cPost.scale.set(0.28, 3.7, 0.28);
  const cArm = new THREE.Mesh(BOX, mats.woodDark);
  cArm.position.set(1.05, 3.45, 0);
  cArm.scale.set(2.3, 0.24, 0.24);
  const cLamp = new THREE.Mesh(BOX, mats.glow);
  cLamp.position.set(1.95, 2.8, 0);
  cLamp.scale.set(0.38, 0.52, 0.38);
  crane.add(cPost, cArm, cLamp);
  dockGrp.add(crane);
  buildDockedSkiff(dockGrp, 12.2, 0.22, 43.2, -0.45, mats);

  // Red life buoy hanging on main pier side
  const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.14, 8, 16), mats.red);
  buoy.position.set(2.85, PIER_Y - 0.15, 45.2);
  buoy.rotation.y = Math.PI / 2;
  dockGrp.add(buoy);
  root.add(dockGrp);

  // Rustic Beach Timber-Post & Rope Fence connecting left T-boardwalk to Front Stairs
  for (let i = 0; i < 4; i++) {
    const px = -12.5 + i * 2.2;
    const pz = 38.6 + Math.sin(i * 0.5) * 0.4;
    const p = new THREE.Mesh(CYL, mats.woodDark);
    p.position.set(px, L1_Y + 0.5, pz);
    p.scale.set(0.22, 1.05, 0.22);
    root.add(p);
    if (i < 3) {
      const rope = new THREE.Mesh(BOX, mats.rope);
      rope.position.set(px + 1.1, L1_Y + 0.72, pz);
      rope.scale.set(2.2, 0.08, 0.08);
      root.add(rope);
    }
  }

  // Clustered Coastal Boulder Groups (far clear of lantern crane!) + Starfish & Seashells on L1 Beach
  buildRockCluster(root, -22.5, L1_Y, 32.5, 1.85, mats.rockGrey);
  buildRockCluster(root, -31.5, L1_Y, 21.0, 2.0, mats.rockGrey);
  buildRockCluster(root, 24.5, L1_Y, 31.5, 1.75, mats.rockGrey);
  buildRockCluster(root, 32.5, L1_Y, 19.5, 1.9, mats.rockGrey);
  buildRockCluster(root, -27.0, L1_Y, -23.0, 2.1, mats.rockGrey);
  buildRockCluster(root, 25.0, L1_Y, -22.0, 2.0, mats.rockGrey);

  for (const [sx, sz, isStar] of [[-14.5, 36.2, true], [-16.2, 34.8, false], [17.5, 35.5, true], [19.0, 34.0, false], [-9.2, 39.8, false]]) {
    const item = new THREE.Mesh(isStar ? BOX : ORB, isStar ? mats.starfish : mats.white);
    item.position.set(sx, L1_Y + 0.06, sz);
    item.rotation.y = sx;
    item.scale.set(isStar ? 0.45 : 0.32, 0.1, isStar ? 0.45 : 0.28);
    root.add(item);
  }

  // ==================== TASK 3: WARM NOTICE BOARD, BRACKET LAMPS, RED MAILBOX, FENCES & BENCHES ====================
  buildWarmNoticeBoard(root, -6.6, L2_Y, 22.8, 0.26, mats);
  // Cute Red Village Mailbox beside Fishing Shop plaza path (concept-art detail!)
  const mbPost = new THREE.Mesh(BOX, mats.woodDark);
  mbPost.position.set(7.4, L2_Y + 0.55, 19.5);
  mbPost.scale.set(0.16, 1.1, 0.16);
  const mbBox = new THREE.Mesh(BOX, mats.red);
  mbBox.position.set(7.4, L2_Y + 1.18, 19.5);
  mbBox.scale.set(0.45, 0.36, 0.62);
  root.add(mbPost, mbBox);

  // 4 Vintage Bracket Street Lamps framing the plaza & stairs
  buildBracketLamp(root, -4.4, L2_Y, 25.5, 0, mats);
  buildBracketLamp(root, 4.4, L2_Y, 25.5, Math.PI, mats);
  buildBracketLamp(root, -6.5, L2_Y, 8.6, 0, mats);
  buildBracketLamp(root, 6.5, L2_Y, 8.6, Math.PI, mats);

  // Wooden Plaza Fences & Benches
  const fenceRuns = [
    [-13.0, 29.0, -3.5, 29.0], [3.5, 29.0, 13.0, 29.0],
    [-22.5, 23.0, -15.0, 28.0], [15.0, 28.0, 22.5, 23.0],
  ];
  for (const [x1, z1, x2, z2] of fenceRuns) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const yaw = Math.atan2(x2 - x1, z2 - z1);
    const rail = new THREE.Mesh(BOX, mats.wood);
    rail.position.set((x1 + x2) * 0.5, L2_Y + 0.58, (z1 + z2) * 0.5);
    rail.rotation.y = yaw;
    rail.scale.set(0.14, 0.14, len);
    root.add(rail);
    for (let k = 0; k <= 3; k++) {
      const f = k / 3;
      const post = new THREE.Mesh(BOX, mats.woodDark);
      post.position.set(lerp(x1, x2, f), L2_Y + 0.42, lerp(z1, z2, f));
      post.scale.set(0.22, 0.85, 0.22);
      root.add(post);
    }
  }
  for (const [bx, bz, ry] of [[6.6, 13.5, -Math.PI / 2], [-6.6, 13.5, Math.PI / 2]]) {
    const seat = new THREE.Mesh(BOX, mats.woodLight);
    seat.position.set(bx, L2_Y + 0.48, bz);
    seat.rotation.y = ry;
    seat.scale.set(2.2, 0.14, 0.62);
    const back = new THREE.Mesh(BOX, mats.wood);
    back.position.set(bx + (bx > 0 ? 0.25 : -0.25), L2_Y + 0.86, bz);
    back.rotation.y = ry;
    back.scale.set(2.2, 0.55, 0.12);
    root.add(seat, back);
  }

  // ==================== TASK 5: 3-LAYER CLUSTERED VEGETATION SYSTEM ====================
  // Layer 1: 7 Fluffy Round-Canopy Trees (clustered behind buildings, foothills & mountain flanks!)
  const roundTrees = [
    [-22.5, L2_Y, 4.5, 1.35], [-18.5, L2_Y, -3.5, 1.15],
    [22.5, L2_Y, 5.0, 1.3], [19.5, L2_Y, -3.0, 1.1],
    [-6.2, L3_Y, -10.5, 1.05], [-16.5, L3_Y, -17.5, 1.2],
    [16.8, PEAK_Y, -16.2, 1.0],
  ];
  for (const [tx, ty, tz, ts] of roundTrees) buildRoundTree(root, tx, ty, tz, ts, mats);

  // Layer 2 & 3: Concentrated Shrub + Mixed Flower Clusters (around stairs, fountain, notice board, fences & entrances!)
  const clusters = [
    [-4.8, 28.0, true], [-8.8, 27.6, true], [4.8, 28.0, true], [8.8, 27.6, true],
    [-4.6, 22.4, false], [-8.6, 21.8, true], [6.4, 21.6, false], [9.2, 20.4, true],
    [-8.6, 17.8, false], [8.6, 17.8, false], [-8.8, 8.8, true], [8.8, 8.8, true],
    [-4.4, 4.2, true], [4.4, 4.2, true], [-6.2, -5.8, true], [7.8, -7.2, true],
    [-19.5, 19.5, true], [19.5, 19.5, true],
  ];
  clusters.forEach(([cx, cz, shrub], i) => {
    const h = sampleSunlightTerrainHeight(cx, cz);
    buildFlowerCluster(root, cx, h.y, cz, i, mats, shrub);
  });

  islandGrp.add(root);
  return root;
}

export function sampleSunlightTerrainHeight(localX, localZ) {
  // 1. Front Pier + T-Boardwalk + Boarding Ramp + Back Pier
  if (Math.abs(localX) <= 3.6 && localZ >= 39.0 && localZ <= 51.0) return { y: PIER_Y + 0.15, tier: 0, onRamp: false };
  if (localX >= -7.2 && localX <= 10.2 && localZ >= 38.8 && localZ <= 43.4) return { y: PIER_Y + 0.04, tier: 0, onRamp: false };
  if (localX >= 5.0 && localX <= 11.4 && localZ >= 38.2 && localZ <= 48.0) return { y: 1.53, tier: 0, onRamp: false };
  if (localX >= -19.6 && localX <= -9.4 && localZ <= -37.5 && localZ >= -49.5) return { y: 1.60, tier: 0, onRamp: false };

  // 2. Front Stone Stairs (L1 -> L2)
  if (Math.abs(localX - FRONT_STAIRS.x) <= FRONT_STAIRS.w * 0.62 && localZ >= FRONT_STAIRS.z1 && localZ <= FRONT_STAIRS.z0) {
    const t = clamp((FRONT_STAIRS.z0 - localZ) / (FRONT_STAIRS.z0 - FRONT_STAIRS.z1), 0, 1);
    return { y: lerp(FRONT_STAIRS.y0, FRONT_STAIRS.y1, t), tier: 1, onRamp: true };
  }

  // 3. Central Rear Stone Stairs (L2 -> L3)
  if (Math.abs(localX - REAR_STAIRS.x) <= REAR_STAIRS.w * 0.65 && localZ >= REAR_STAIRS.z1 && localZ <= REAR_STAIRS.z0) {
    const t = clamp((REAR_STAIRS.z0 - localZ) / (REAR_STAIRS.z0 - REAR_STAIRS.z1), 0, 1);
    return { y: lerp(REAR_STAIRS.y0, REAR_STAIRS.y1, t), tier: 2, onRamp: true };
  }

  // 4. Winding Switchback Mountain Trail (L3 6.60m -> East Peak 8.40m)
  for (let i = 0; i < PEAK_RAMP.length - 1; i++) {
    const a = PEAK_RAMP[i], b = PEAK_RAMP[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len2 = dx * dx + dz * dz || 1;
    const t = clamp(((localX - a.x) * dx + (localZ - a.z) * dz) / len2, 0, 1);
    if (Math.hypot(localX - (a.x + dx * t), localZ - (a.z + dz * t)) <= 2.4) {
      return { y: lerp(a.y, b.y, t), tier: 2, onRamp: true };
    }
  }

  // 5. Back Pier Ramp & East Sand Slope
  if (localX >= -18.5 && localX <= -11.5 && localZ <= BACK_RAMP.z0 && localZ >= BACK_RAMP.z1) {
    const t = clamp((BACK_RAMP.z0 - localZ) / (BACK_RAMP.z0 - BACK_RAMP.z1), 0, 1);
    return { y: lerp(BACK_RAMP.y0, BACK_RAMP.y1, t), tier: 0, onRamp: true };
  }
  {
    const dx = EAST_SLOPE.x1 - EAST_SLOPE.x0, dz = EAST_SLOPE.z1 - EAST_SLOPE.z0;
    const len2 = dx * dx + dz * dz || 1;
    const t = clamp(((localX - EAST_SLOPE.x0) * dx + (localZ - EAST_SLOPE.z0) * dz) / len2, 0, 1);
    if (Math.hypot(localX - (EAST_SLOPE.x0 + dx * t), localZ - (EAST_SLOPE.z0 + dz * t)) <= EAST_SLOPE.w * 0.55) {
      return { y: lerp(EAST_SLOPE.y0, EAST_SLOPE.y1, t), tier: 1, onRamp: true };
    }
  }

  // 6. L3 East Peak (8.40m), Left Lighthouse Mesa (6.60m), Stair Landing (6.60m)
  if (Math.abs(localX - 12.2) <= 5.8 && Math.abs(localZ - (-14.8)) <= 5.6) return { y: PEAK_Y, tier: 2, onRamp: false };
  if (Math.abs(localX - (-11.8)) <= 6.2 && Math.abs(localZ - (-14.8)) <= 6.0) return { y: L3_Y, tier: 2, onRamp: false };
  if (Math.abs(localX - (-0.5)) <= 6.0 && Math.abs(localZ - (-8.8)) <= 4.2) return { y: L3_Y, tier: 2, onRamp: false };

  // 7. L2 Village Plateau (y = 2.80m)
  if (Math.hypot(localX, localZ - 2.0) <= 30.2) return { y: L2_Y, tier: 1, onRamp: false };

  // 8. L1 Sandy Beach (y = 0.95m)
  return { y: L1_Y, tier: 0, onRamp: false };
}
