// Sunlight Island V2 — Exact Concept-Art Proportions (3/4 Overview & Front Elevation):
// - T-shaped wooden front pier (L1: 0.95m beach / 1.30m dock) with striped stall, rod rack, life buoy & lantern crane
// - Proud, unburied 9-step front stone staircase (z=39.2->31.8) rising up a bold brown cliff to L2 (2.80m)
// - Compact, lush L2 Village Plaza (topR=29.5): Teahouse (-14.2), Fish Fountain (0), Fishing Shop (+14.2)
// - Proud, unburied 14-step rear stone staircase right behind fountain (z=5.2->-4.2) rising to L3 (6.80m)
// - Dramatic L3 Dual-Peak Silhouette: Tall Lighthouse Summit left (-6.8, 6.80m) + Rugged Center Crag + High Rocky Pavilion Peak right (11.5, 8.40m)

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { clamp, lerp } from "../utils/utils.js";

export const L1_Y = 0.95;
export const PIER_Y = 1.30;
export const L2_Y = 2.80;
export const L3_Y = 6.80;
export const PEAK_Y = 8.40;

const FRONT_STAIRS = { x: 0, w: 5.8, z0: 39.2, y0: PIER_Y, z1: 30.8, y1: L2_Y };
const REAR_STAIRS = { x: 0, w: 5.2, z0: 5.2, y0: L2_Y, z1: -4.6, y1: L3_Y };
const PEAK_RAMP = [
  { x: 0.0, y: L3_Y, z: -5.2 },
  { x: 5.5, y: 7.55, z: -8.5 },
  { x: 10.5, y: PEAK_Y, z: -11.5 },
];
const EAST_SLOPE = { x0: 26.5, z0: 26.0, y0: 0.55, x1: 19.5, z1: 18.0, y1: L2_Y, w: 6.0 };
const BACK_RAMP = { x0: -14.8, z0: -22.0, y0: L2_Y, x1: -14.5, z1: -39.5, y1: 1.60, w: 4.8 };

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

function makeRockGeo(r, seed) {
  const geo = new THREE.DodecahedronGeometry(r, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = 1 + 0.16 * Math.sin(x * 1.7 + seed) * Math.cos(z * 1.6 - seed);
    pos.setXYZ(i, x * n * 1.15, y * 0.78 * n, z * n * 1.1);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildStraightStairs(parent, st, steps, treadMat, wallMat) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const dz = (st.z1 - st.z0) / steps;
  const dy = (st.y1 - st.y0) / steps;
  for (let i = 0; i < steps; i++) {
    const yTop = st.y0 + dy * (i + 1);
    const zMid = st.z0 + dz * (i + 0.5);
    const stepH = yTop - st.y0 + 0.45;
    const tread = new THREE.Mesh(box, treadMat);
    tread.position.set(st.x, st.y0 + stepH * 0.5 - 0.45, zMid);
    tread.scale.set(st.w, stepH, Math.abs(dz) + 0.22);
    parent.add(tread);
  }
  const totalLen = Math.hypot(st.z1 - st.z0, st.y1 - st.y0);
  const pitch = Math.atan2(st.y1 - st.y0, Math.abs(st.z1 - st.z0));
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(box, wallMat);
    wall.position.set(st.x + s * (st.w * 0.5 + 0.34), (st.y0 + st.y1) * 0.5 + 0.22, (st.z0 + st.z1) * 0.5);
    wall.rotation.x = pitch;
    wall.scale.set(0.62, 0.92, totalLen + 0.45);
    parent.add(wall);
  }
}

export function buildSunlightTerrainV2(islandGrp, ir = 42.0) {
  const grad = getToonGradient();
  const root = new THREE.Group();
  root.name = "sunlight_terrain_v2";
  const box = new THREE.BoxGeometry(1, 1, 1);
  const orb = new THREE.SphereGeometry(0.5, 8, 6);

  const seabedMat = new THREE.MeshToonMaterial({ color: 0x526470, gradientMap: grad });
  const sandMat = new THREE.MeshToonMaterial({ color: 0xf2dc9f, gradientMap: grad });
  const grassVtxMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad });
  const cliffRockMat = new THREE.MeshToonMaterial({ color: 0x8a949d, gradientMap: grad });
  const warmCliffMat = new THREE.MeshToonMaterial({ color: 0xa67a4e, gradientMap: grad });
  const roadMat = new THREE.MeshToonMaterial({ color: 0xeadcc0, gradientMap: grad });
  const stepMat = new THREE.MeshToonMaterial({ color: 0xd0c9bc, gradientMap: grad });
  const wallMat = new THREE.MeshToonMaterial({ color: 0xa5a8ab, gradientMap: grad });
  const woodMat = new THREE.MeshToonMaterial({ color: 0x7d5333, gradientMap: grad });
  const woodLight = new THREE.MeshToonMaterial({ color: 0xc28f58, gradientMap: grad });
  const blueMat = new THREE.MeshToonMaterial({ color: 0x2b6fb8, gradientMap: grad });
  const whiteMat = new THREE.MeshToonMaterial({ color: 0xfaf6eb, gradientMap: grad });
  const redMat = new THREE.MeshToonMaterial({ color: 0xe04f43, gradientMap: grad });
  const bushMat = new THREE.MeshToonMaterial({ color: 0x4ca84f, gradientMap: grad });
  const flwMats = [
    new THREE.MeshToonMaterial({ color: 0xff7fa1, gradientMap: grad }),
    new THREE.MeshToonMaterial({ color: 0xffd54f, gradientMap: grad }),
    new THREE.MeshToonMaterial({ color: 0x64b5f6, gradientMap: grad }),
  ];
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffe68a });

  // ==================== L1: Low Layer Beach & Harbor (0 - 0.95m) ====================
  const seabed = new THREE.Mesh(makeTierGeo(ir + 1.5, ir + 8.5, 20.5, 28, 1.2, 0.10), seabedMat);
  seabed.position.y = -9.4;
  root.add(seabed);

  const beach = new THREE.Mesh(makeTierGeo(ir - 0.5, ir + 1.8, 1.3, 28, 1.4, 0.09), sandMat);
  beach.position.y = 0.30; // top flush at y = 0.95m
  root.add(beach);

  // ==================== L2: Compact Lush Mid-Layer Village Plateau (y = 2.80m, south cliff face at z ~ 31.5!) ====================
  const midCliff = new THREE.Mesh(
    makeTierGeo(29.5, 32.0, 1.95, 30, 2.0, 0.06, 0x6bc85e, 0xa2784e),
    grassVtxMat
  );
  midCliff.position.set(0, 1.825, 2.0); // top flush at y = 2.80m; south edge cleanly behind FRONT_STAIRS!
  root.add(midCliff);

  // Central Flagstone Plaza Pad at (0, 2.80, 13.5)
  const plazaRing = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.6, 0.14, 24), wallMat);
  plazaRing.position.set(0, L2_Y - 0.02, 13.5);
  const plazaFloor = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.7, 0.16, 24), roadMat);
  plazaFloor.position.set(0, L2_Y - 0.015, 13.5);
  root.add(plazaRing, plazaFloor);

  // ==================== L3: Prominent High-Layer Dual-Peak Mountains (Left 6.80m + Center Crag + Right 8.40m!) ====================
  // Left Summit (Lighthouse Terrace, y = 6.80m, centered closer at z = -14.0!)
  const leftSummit = new THREE.Mesh(
    makeTierGeo(10.8, 14.2, 4.05, 22, 3.4, 0.09, 0x6ec95f, 0x9c7148),
    grassVtxMat
  );
  leftSummit.position.set(-5.8, 4.775, -14.0); // top flush at y = 6.80m!
  root.add(leftSummit);

  // Center-Right Rugged Mountain Crag (tall dramatic warm sandstone peak between Lighthouse & Pavilion!)
  const centerCrag = new THREE.Mesh(
    makeTierGeo(5.8, 9.8, 6.2, 14, 4.3, 0.16, 0x72cf62, 0xa87b50),
    grassVtxMat
  );
  centerCrag.position.set(3.2, 5.9, -16.8); // rises to y = 9.0m silhouette!
  root.add(centerCrag);

  // Right Rocky Peak under Summit Lookout Pavilion (y = 8.40m!)
  const rightPeak = new THREE.Mesh(
    makeTierGeo(7.2, 11.6, 5.65, 18, 5.1, 0.11, 0x70cf62, 0xa6794e),
    grassVtxMat
  );
  rightPeak.position.set(11.5, 5.575, -14.5); // top flush at y = 8.40m!
  root.add(rightPeak);

  // Connecting terrace landing at top of Rear Stairs (z = -5..-11, y = 6.80m)
  const stairLanding = new THREE.Mesh(
    makeTierGeo(6.4, 8.6, 4.05, 16, 2.7, 0.08, 0x6ec95f, 0x9c7148),
    grassVtxMat
  );
  stairLanding.position.set(0.0, 4.775, -8.5);
  root.add(stairLanding);

  // Visible winding ramp climbing from Stair Landing (0, 6.80, -5.2) across front of right mountain to Pavilion (11.5, 8.40, -11.5)!
  for (let i = 0; i < PEAK_RAMP.length - 1; i++) {
    const a = PEAK_RAMP[i], b = PEAK_RAMP[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    const seg = new THREE.Mesh(box, roadMat);
    seg.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 - 0.1, (a.z + b.z) * 0.5);
    seg.rotation.y = Math.atan2(dx, dz);
    seg.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
    seg.scale.set(3.2, 0.45, len + 0.6);
    root.add(seg);
  }

  // Coastal & Cliff Boulders (framing beach coves & L2/L3 cliffs like concept art!)
  const boulders = [
    [-22, 1.4, 31, 3.2], [-30, 1.5, 22, 3.5], [22, 1.4, 31, 3.0], [31, 1.4, 20, 3.2],
    [-26, 1.6, -24, 3.6], [24, 1.6, -22, 3.4], [7.2, 5.2, -7.5, 2.6], [15.5, 5.4, -9.5, 2.8],
  ];
  boulders.forEach(([bx, by, bz, br], i) => {
    const r = new THREE.Mesh(makeRockGeo(br, i * 2.1 + 0.5), i < 6 ? cliffRockMat : warmCliffMat);
    r.position.set(bx, by, bz);
    root.add(r);
  });

  // ==================== PROUD, UNBURIED CENTRAL STONE STAIRCASES & L2 WALKWAYS ====================
  // 1. L1 Pier -> L2 Plaza Front Stone Stairs (9 crisp steps sticking cleanly out of the cliff!)
  buildStraightStairs(root, FRONT_STAIRS, 9, stepMat, wallMat);
  // 2. L2 Plaza -> L3 Summit Rear Stone Stairs (14 crisp steps directly behind Fish Fountain!)
  buildStraightStairs(root, REAR_STAIRS, 14, stepMat, wallMat);

  const mainAve = new THREE.Mesh(box, roadMat);
  mainAve.position.set(0, L2_Y + 0.02, 25.0);
  mainAve.scale.set(5.4, 0.1, 13.0);
  root.add(mainAve);

  const rearAve = new THREE.Mesh(box, roadMat);
  rearAve.position.set(0, L2_Y + 0.02, 6.2);
  rearAve.scale.set(4.8, 0.1, 4.5);
  root.add(rearAve);

  for (const s of [-1, 1]) {
    const sidePath = new THREE.Mesh(box, roadMat);
    sidePath.position.set(s * 10.6, L2_Y + 0.02, 16.0);
    sidePath.scale.set(9.8, 0.1, 3.6);
    sidePath.rotation.y = s * 0.12;
    root.add(sidePath);
  }

  // Southeast sand slope & North back-pier ramp
  const sRamp = new THREE.Mesh(box, sandMat);
  sRamp.position.set(23.0, 1.68, 22.0);
  sRamp.rotation.set(0.18, -0.58, 0);
  sRamp.scale.set(6.0, 0.55, 11.5);
  root.add(sRamp);

  const bRamp = new THREE.Mesh(box, stepMat);
  bRamp.position.set(-14.6, 2.2, -30.5);
  bRamp.rotation.x = -0.09;
  bRamp.scale.set(4.8, 0.45, 17.5);
  root.add(bRamp);

  // ==================== T-SHAPED WOODEN FRONT DOCK & CONCEPT-ART PROPS (100% clear of Island Owner!) ====================
  const dockGrp = new THREE.Group();
  // Wide T-shaped wooden cross-boardwalk along the beach front (z = 39.2..43.2)
  const crossDeck = new THREE.Mesh(box, woodMat);
  crossDeck.position.set(1.5, PIER_Y - 0.14, 41.0);
  crossDeck.scale.set(16.8, 0.34, 4.2);
  dockGrp.add(crossDeck);
  for (const px of [-6.2, -2.5, 2.5, 6.2, 9.2]) {
    const pile = new THREE.Mesh(box, woodMat);
    pile.position.set(px, 0.45, 42.8);
    pile.scale.set(0.38, 2.1, 0.38);
    dockGrp.add(pile);
  }

  // Blue-and-white striped dock stall neatly on the RIGHT wing (x = 5.0, z = 40.8 — zero overlap with Island Owner!)
  const stall = new THREE.Group();
  stall.position.set(5.0, PIER_Y, 40.8);
  for (const [px, pz] of [[-1.1, -0.7], [1.1, -0.7], [-1.1, 0.7], [1.1, 0.7]]) {
    const p = new THREE.Mesh(box, woodMat);
    p.position.set(px, 0.95, pz);
    p.scale.set(0.16, 1.9, 0.16);
    stall.add(p);
  }
  const counter = new THREE.Mesh(box, woodLight);
  counter.position.set(0, 0.45, 0);
  counter.scale.set(2.2, 0.85, 1.35);
  stall.add(counter);
  for (let i = 0; i < 6; i++) {
    const aw = new THREE.Mesh(box, i % 2 === 0 ? blueMat : whiteMat);
    aw.position.set(-1.1 + i * 0.44, 1.95, 0);
    aw.scale.set(0.43, 0.14, 1.85);
    aw.rotation.x = 0.14;
    stall.add(aw);
  }
  dockGrp.add(stall);

  // Timber lantern crane on far-right dock wing overlooking boat berth
  const crane = new THREE.Group();
  crane.position.set(8.8, PIER_Y, 41.6);
  const cPost = new THREE.Mesh(box, woodMat);
  cPost.position.set(0, 1.8, 0);
  cPost.scale.set(0.28, 3.6, 0.28);
  const cArm = new THREE.Mesh(box, woodMat);
  cArm.position.set(1.0, 3.4, 0);
  cArm.scale.set(2.2, 0.24, 0.24);
  const cLamp = new THREE.Mesh(box, glowMat);
  cLamp.position.set(1.85, 2.75, 0);
  cLamp.scale.set(0.38, 0.52, 0.38);
  crane.add(cPost, cArm, cLamp);
  dockGrp.add(crane);

  // Red-and-white life buoy hanging on main pier side
  const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.14, 8, 16), redMat);
  buoy.position.set(2.85, PIER_Y - 0.15, 45.2);
  buoy.rotation.y = Math.PI / 2;
  dockGrp.add(buoy);
  root.add(dockGrp);

  // ==================== L2 PLAZA FENCES, FLOWERS, STREET LAMPS & BENCHES (all at L2_Y = 2.80m!) ====================
  const fenceRuns = [
    [-13.0, 29.0, -3.5, 29.0], [3.5, 29.0, 13.0, 29.0],
    [-22.5, 23.0, -15.0, 28.0], [15.0, 28.0, 22.5, 23.0],
  ];
  for (const [x1, z1, x2, z2] of fenceRuns) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const yaw = Math.atan2(x2 - x1, z2 - z1);
    const rail = new THREE.Mesh(box, woodMat);
    rail.position.set((x1 + x2) * 0.5, L2_Y + 0.58, (z1 + z2) * 0.5);
    rail.rotation.y = yaw;
    rail.scale.set(0.14, 0.14, len);
    root.add(rail);
    for (let k = 0; k <= 3; k++) {
      const f = k / 3;
      const post = new THREE.Mesh(box, woodMat);
      post.position.set(lerp(x1, x2, f), L2_Y + 0.42, lerp(z1, z2, f));
      post.scale.set(0.22, 0.85, 0.22);
      root.add(post);
    }
  }

  const bushSpots = [
    [-5.2, 27.8], [-9.2, 27.2], [5.2, 27.8], [9.2, 27.2],
    [-8.4, 17.5], [8.4, 17.5], [-8.8, 7.5], [8.8, 7.5],
    [-4.6, 3.8], [4.6, 3.8], [-11.5, -7.0], [11.5, -7.0],
  ];
  bushSpots.forEach(([bx, bz], i) => {
    const h = sampleSunlightTerrainHeight(bx, bz);
    const b = new THREE.Mesh(orb, bushMat);
    b.position.set(bx, h.y + 0.36, bz);
    b.scale.set(1.6, 0.95, 1.5);
    const fl = new THREE.Mesh(orb, flwMats[i % 3]);
    fl.position.set(bx + 0.18, h.y + 0.74, bz + 0.12);
    fl.scale.set(0.38, 0.38, 0.38);
    root.add(b, fl);
  });

  for (const [lx, lz] of [[-4.2, 25.0], [4.2, 25.0], [-6.2, 8.8], [6.2, 8.8]]) {
    const pole = new THREE.Mesh(box, woodMat);
    pole.position.set(lx, L2_Y + 1.4, lz);
    pole.scale.set(0.18, 2.8, 0.18);
    const lmp = new THREE.Mesh(box, glowMat);
    lmp.position.set(lx, L2_Y + 2.85, lz);
    lmp.scale.set(0.42, 0.52, 0.42);
    root.add(pole, lmp);
  }
  for (const [bx, bz, ry] of [[6.4, 13.5, -Math.PI / 2], [-6.4, 13.5, Math.PI / 2]]) {
    const seat = new THREE.Mesh(box, woodLight);
    seat.position.set(bx, L2_Y + 0.48, bz);
    seat.rotation.y = ry;
    seat.scale.set(2.2, 0.14, 0.62);
    const back = new THREE.Mesh(box, woodMat);
    back.position.set(bx + (bx > 0 ? 0.25 : -0.25), L2_Y + 0.86, bz);
    back.rotation.y = ry;
    back.scale.set(2.2, 0.55, 0.12);
    root.add(seat, back);
  }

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

  // 4. Peak Switchback Ramp (L3 6.80m -> East Peak 8.40m)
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

  // 6. L3 East Peak (8.40m), Left Lighthouse Summit (6.80m), Stair Landing (6.80m)
  if (Math.hypot(localX - 11.5, localZ - (-14.5)) <= 7.4) return { y: PEAK_Y, tier: 2, onRamp: false };
  if (Math.hypot(localX - (-5.8), localZ - (-14.0)) <= 11.2) return { y: L3_Y, tier: 2, onRamp: false };
  if (Math.hypot(localX, localZ - (-8.5)) <= 6.6) return { y: L3_Y, tier: 2, onRamp: false };

  // 7. L2 Village Plateau (y = 2.80m)
  if (Math.hypot(localX, localZ - 2.0) <= 30.2) return { y: L2_Y, tier: 1, onRamp: false };

  // 8. L1 Sandy Beach (y = 0.95m)
  return { y: L1_Y, tier: 0, onRamp: false };
}
