// Sunlight Island V2 — Step 2: 5 Independent Low-Poly Modular Architectural & Plaza Assets
// Matches the Sunshine Island 3-View Concept Art (Zelda + Animal Crossing aesthetic):
// - A01: Sunlight Teahouse (bldg_seaside_teahouse) — Blue gable roof, cream walls, red/white striped awning, teacup sign, outdoor seating
// - A02: Fishing Tackle Shop (bldg_fishing_workshop) — Teal-blue gable roof, fish sign, rod display rack, crates, draped net
// - A03: Sunlight Lighthouse (bldg_lighthouse_landmark) — Stone base, cream shaft, 360° gallery, glowing lantern room, deep-blue dome & flag
// - A04: Summit Lookout Pavilion (bldg_summit_pavilion) — Hexagonal timber gazebo, blue roof, railings, ocean-facing benches
// - A05: Leaping Fish Fountain (decor_fish_fountain) — Circular stone basin, leaping fish sculpture, animated looping water arcs & flower ring

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { ANIMAL_SKINS, buildCuteAnimalRig } from "../player/playerController.js";

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const HEX = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const OCT = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const ORB = new THREE.SphereGeometry(0.5, 10, 8);
const CONE4 = new THREE.ConeGeometry(0.72, 1, 4);
const CONE6 = new THREE.ConeGeometry(0.58, 1, 6);

let _mats = null;
function M() {
  if (_mats) return _mats;
  const g = getToonGradient();
  const t = (color) => new THREE.MeshToonMaterial({ color, gradientMap: g });
  _mats = {
    cream: t(0xf6eedb),
    stone: t(0x88939c),
    stoneDark: t(0x6b7680),
    stoneLight: t(0xbfc6cc),
    wood: t(0x9a6539),
    woodDark: t(0x5a3922),
    woodLight: t(0xc7925b),
    blueRoof: t(0x2b6fb8),
    blueDeep: t(0x1f5291),
    tealRoof: t(0x257c8f),
    tealDark: t(0x1c5f6e),
    trimWhite: t(0xfaf7ee),
    redAwning: t(0xd94e43),
    gold: t(0xe8bd52),
    fishSilver: t(0x9bb7d4),
    fishFin: t(0x6d90b5),
    leaf: t(0x4ca650),
    flowerPink: t(0xff7fa1),
    flowerYellow: t(0xffd54f),
    flowerBlue: t(0x64b5f6),
    netRope: t(0xcab38b),
    water: new THREE.MeshToonMaterial({ color: 0x45cde0, gradientMap: g, transparent: true, opacity: 0.88 }),
    waterFoam: new THREE.MeshBasicMaterial({ color: 0xe6ffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffe68a }),
    windowDark: new THREE.MeshBasicMaterial({ color: 0x263545 }),
  };
  return _mats;
}

function addBox(p, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(BOX, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  p.add(m);
  return m;
}

function addCyl(p, mat, x, y, z, sx, sy, sz, geo = CYL) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  p.add(m);
  return m;
}

function addOrb(p, mat, x, y, z, sx, sy, sz) {
  const m = new THREE.Mesh(ORB, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  p.add(m);
  return m;
}

function addFlowerBox(p, x, y, z, ry = 0) {
  const m = M();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  addBox(g, m.wood, 0, 0, 0, 1.35, 0.28, 0.36);
  const fMats = [m.flowerPink, m.flowerYellow, m.flowerBlue];
  for (let i = -1; i <= 1; i++) {
    addOrb(g, m.leaf, i * 0.38, 0.2, 0, 0.42, 0.3, 0.34);
    addOrb(g, fMats[(i + 1) % 3], i * 0.36, 0.34, 0.06, 0.16, 0.16, 0.16);
  }
  p.add(g);
}

/** Shared pitched gable roof with thick overhanging eaves & crisp white trim. */
function buildGableRoof(W, D, H, roofMat, darkRoofMat, withDormer = false) {
  const m = M();
  const rg = new THREE.Group();
  const pitchAngle = 0.46;
  const slopeLen = (D * 0.58) / Math.cos(pitchAngle);
  const ridgeY = H + Math.tan(pitchAngle) * (D * 0.52);

  // Two thick pitched roof planes + white fascia trim underneath
  for (const s of [-1, 1]) {
    const plane = addBox(rg, roofMat, 0, H + 1.08, s * (D * 0.28), W + 1.35, 0.24, slopeLen);
    plane.rotation.x = s * pitchAngle;
    const fascia = addBox(rg, m.trimWhite, 0, H + 0.96, s * (D * 0.28), W + 1.42, 0.08, slopeLen + 0.08);
    fascia.rotation.x = s * pitchAngle;
    // Lower eave gutter beam
    addBox(rg, m.trimWhite, 0, H + 0.18, s * (D * 0.56), W + 1.45, 0.16, 0.22);
  }
  // Ridge cap beam
  addBox(rg, darkRoofMat, 0, ridgeY - 0.08, 0, W + 1.5, 0.26, 0.38);

  // Gable triangular end walls (stepped low-poly fill)
  for (const sx of [-W * 0.49, W * 0.49]) {
    addBox(rg, m.cream, sx, H + 0.62, 0, 0.26, 1.05, D * 0.72);
    addBox(rg, m.cream, sx, H + 1.38, 0, 0.26, 0.75, D * 0.42);
    addBox(rg, m.cream, sx, H + 1.88, 0, 0.26, 0.45, D * 0.18);
  }

  // Front triangular timber dormer gable (signature silhouette from concept art!)
  if (withDormer) {
    const dz = D * 0.5 + 0.2;
    addBox(rg, m.wood, 0, H + 0.65, dz, 3.6, 1.1, 0.32);
    addBox(rg, m.wood, 0, H + 1.32, dz, 2.2, 0.6, 0.32);
    for (const s of [-1, 1]) {
      const dr = addBox(rg, roofMat, s * 1.18, H + 1.18, dz + 0.12, 2.7, 0.18, 1.65);
      dr.rotation.z = -s * 0.55;
      const dt = addBox(rg, m.trimWhite, s * 1.18, H + 1.09, dz + 0.16, 2.76, 0.07, 1.72);
      dt.rotation.z = -s * 0.55;
    }
  }
  return rg;
}

/**
 * A01 阳光茶馆 (assetId: "A01_sunlight_teahouse" / bldg_seaside_teahouse)
 * Hollow enterable interior + removable roof + red/white striped awning + teacup signboard + outdoor table/chairs!
 */
export function createSunlightTeahouse() {
  const m = M();
  const root = new THREE.Group();
  root.name = "A01_sunlight_teahouse";
  root.userData.assetId = "A01_sunlight_teahouse";
  const W = 10.6, D = 8.4, H = 3.5;
  const hw = W / 2, hd = D / 2;

  // Raised stone plinth + interior oak floor + welcoming front timber veranda + entry steps
  addBox(root, m.stone, 0, 0.14, 0, W + 0.7, 0.28, D + 0.7);
  addBox(root, m.wood, 0, 0.28, 0, W - 0.1, 0.08, D - 0.1);
  addBox(root, m.woodLight, 0, 0.2, hd + 1.25, W + 0.4, 0.24, 2.5);
  addBox(root, m.stoneLight, 0, 0.09, hd + 2.72, 3.6, 0.18, 0.65);

  // 4 separate thin cream plaster walls (100% hollow interior!)
  addBox(root, m.cream, 0, H / 2 + 0.25, -hd + 0.15, W, H, 0.3);
  addBox(root, m.cream, -hw + 0.15, H / 2 + 0.25, 0, 0.3, H, D);
  addBox(root, m.cream, hw - 0.15, H / 2 + 0.25, 0, 0.3, H, D);
  addBox(root, m.cream, -3.45, H / 2 + 0.25, hd - 0.15, 3.7, H, 0.3);
  addBox(root, m.cream, 3.45, H / 2 + 0.25, hd - 0.15, 3.7, H, 0.3);
  addBox(root, m.cream, 0, H - 0.12, hd - 0.15, 3.4, 0.74, 0.3);

  // Timber corner posts, porch columns & doorway framing
  for (const sx of [-hw + 0.14, hw - 0.14]) {
    for (const sz of [-hd + 0.14, hd - 0.14]) {
      addBox(root, m.woodDark, sx, H / 2 + 0.25, sz, 0.34, H + 0.12, 0.34);
    }
  }
  for (const px of [-5.0, -1.75, 1.75, 5.0]) {
    addBox(root, m.woodDark, px, 1.62, hd + 2.3, 0.24, 2.75, 0.24);
  }
  addBox(root, m.woodDark, 0, 3.0, hd + 2.3, W + 0.2, 0.22, 0.26);
  for (const sx of [-1.62, 1.62]) addBox(root, m.woodDark, sx, 1.62, hd - 0.14, 0.22, 2.75, 0.34);

  // Iconic Red-and-White Striped Awning over front porch
  for (let i = 0; i < 10; i++) {
    const seg = addBox(root, i % 2 === 0 ? m.redAwning : m.trimWhite, -4.5 + i * 1.0, 2.98, hd + 1.25, 0.99, 0.14, 2.65);
    seg.rotation.x = 0.2;
  }

  // Framed multipane windows + colorful window flower boxes
  for (const wx of [-3.45, 3.45]) {
    addBox(root, m.woodDark, wx, 2.0, hd + 0.02, 1.65, 1.28, 0.18);
    addBox(root, m.glow, wx, 2.0, hd + 0.08, 1.34, 0.98, 0.1);
    addBox(root, m.woodDark, wx, 2.0, hd + 0.14, 0.09, 1.0, 0.06);
    addBox(root, m.woodDark, wx, 2.0, hd + 0.14, 1.38, 0.09, 0.06);
    addFlowerBox(root, wx, 1.18, hd + 0.32);
  }

  // Tea bar, leaderboard chalkboard & tea host NPC inside
  addBox(root, m.wood, -1.8, 0.76, -1.8, 4.4, 0.96, 0.95);
  addBox(root, m.woodDark, -1.8, 1.28, -1.8, 4.6, 0.12, 1.08);
  addCyl(root, m.trimWhite, -2.9, 1.48, -1.8, 0.26, 0.28, 0.26);
  addCyl(root, m.gold, -1.1, 1.5, -1.8, 0.32, 0.32, 0.32);
  addBox(root, m.woodDark, 2.2, 2.1, -hd + 0.36, 3.1, 1.45, 0.12);
  addBox(root, m.glow, 2.2, 2.1, -hd + 0.43, 2.75, 1.12, 0.05);
  const host = buildCuteAnimalRig(ANIMAL_SKINS[2]);
  host.position.set(-1.8, 0.3, -2.95);
  host.rotation.y = Math.PI;
  root.add(host);

  // Outdoor café wooden table + 2 chairs + tea barrel on the right side terrace!
  const terrace = new THREE.Group();
  terrace.position.set(6.5, 0, 1.8);
  addCyl(terrace, m.woodLight, 0, 0.88, 0, 1.35, 0.12, 1.35);
  addCyl(terrace, m.woodDark, 0, 0.44, 0, 0.22, 0.84, 0.22);
  addCyl(terrace, m.trimWhite, 0.18, 1.04, -0.1, 0.22, 0.22, 0.22);
  for (const cx of [-1.0, 1.0]) {
    addBox(terrace, m.wood, cx, 0.5, 0, 0.52, 0.09, 0.52);
    addBox(terrace, m.woodDark, cx, 0.25, 0, 0.44, 0.46, 0.44);
    addBox(terrace, m.wood, cx + (cx > 0 ? 0.22 : -0.22), 0.82, 0, 0.09, 0.62, 0.52);
  }
  root.add(terrace);
  // Entrance flower pots & wooden tea barrel flanking Teahouse porch
  for (const px of [-2.2, 2.2]) {
    addCyl(root, m.wood, px, 0.42, hd + 2.55, 0.52, 0.48, 0.52);
    addOrb(root, m.leaf, px, 0.72, hd + 2.55, 0.62, 0.42, 0.62);
    addOrb(root, m.flowerPink, px + 0.08, 0.92, hd + 2.55, 0.22, 0.22, 0.22);
  }
  addCyl(root, m.wood, -hw - 0.65, 0.55, hd + 0.5, 0.68, 0.85, 0.68);
  addCyl(root, m.woodLight, -hw - 0.65, 0.45, hd + 1.35, 0.58, 0.72, 0.58);

  // Blue gable roof with front dormer + Carved Tea Cup Signboard (茶杯招牌)
  const roofGroup = buildGableRoof(W, D, H, m.blueRoof, m.blueDeep, true);
  // Circular wooden medallion + glowing teacup silhouette mounted cleanly on front dormer!
  const signZ = D * 0.5 + 0.45;
  const disc = addCyl(roofGroup, m.woodDark, 0, H + 0.92, signZ, 1.55, 0.16, 1.55);
  disc.rotation.x = Math.PI / 2;
  const innerDisc = addCyl(roofGroup, m.glow, 0, H + 0.92, signZ + 0.06, 1.24, 0.1, 1.24);
  innerDisc.rotation.x = Math.PI / 2;
  // Sculpted Tea Cup icon on the sign
  addCyl(roofGroup, m.woodDark, -0.05, H + 0.88, signZ + 0.14, 0.52, 0.5, 0.14);
  addBox(roofGroup, m.woodDark, 0.28, H + 0.88, signZ + 0.14, 0.2, 0.28, 0.1);
  addBox(roofGroup, m.woodDark, 0, H + 0.60, signZ + 0.14, 0.72, 0.08, 0.14);
  root.add(roofGroup);

  return { group: root, roofGroup, halfW: hw - 0.2, halfD: hd - 0.2, label: "阳光茶馆", id: "tavern" };
}

/**
 * A02 渔具商店 (assetId: "A02_fishing_shop" / bldg_fishing_workshop)
 * Teal-blue gable roof, stone chimney, carved Fish Signboard, exterior rod display rack, tackle crates & draped fishing net!
 */
export function createFishingShop() {
  const m = M();
  const root = new THREE.Group();
  root.name = "A02_fishing_shop";
  root.userData.assetId = "A02_fishing_shop";
  const W = 10.2, D = 8.2, H = 3.45;
  const hw = W / 2, hd = D / 2;

  // Stone plinth + oak interior floor + stone front step
  addBox(root, m.stone, 0, 0.14, 0, W + 0.65, 0.28, D + 0.65);
  addBox(root, m.wood, 0, 0.28, 0, W - 0.1, 0.08, D - 0.1);
  addBox(root, m.stoneLight, 0, 0.14, hd + 0.65, 3.8, 0.22, 1.0);

  // 4 separate hollow cream walls leaving 3.2m doorway
  addBox(root, m.cream, 0, H / 2 + 0.25, -hd + 0.15, W, H, 0.3);
  addBox(root, m.cream, -hw + 0.15, H / 2 + 0.25, 0, 0.3, H, D);
  addBox(root, m.cream, hw - 0.15, H / 2 + 0.25, 0, 0.3, H, D);
  addBox(root, m.cream, -3.35, H / 2 + 0.25, hd - 0.15, 3.5, H, 0.3);
  addBox(root, m.cream, 3.35, H / 2 + 0.25, hd - 0.15, 3.5, H, 0.3);
  addBox(root, m.cream, 0, H - 0.12, hd - 0.15, 3.4, 0.72, 0.3);

  // Corner timbers + doorway frame
  for (const sx of [-hw + 0.14, hw - 0.14]) {
    for (const sz of [-hd + 0.14, hd - 0.14]) {
      addBox(root, m.woodDark, sx, H / 2 + 0.25, sz, 0.34, H + 0.12, 0.34);
    }
  }
  for (const sx of [-1.62, 1.62]) addBox(root, m.woodDark, sx, 1.58, hd - 0.12, 0.24, 2.75, 0.36);
  addBox(root, m.woodDark, 0, 2.98, hd - 0.12, 3.6, 0.26, 0.38);

  // Framed windows + flower boxes
  for (const wx of [-3.35, 3.35]) {
    addBox(root, m.woodDark, wx, 2.0, hd + 0.02, 1.58, 1.24, 0.18);
    addBox(root, m.glow, wx, 2.0, hd + 0.08, 1.28, 0.94, 0.1);
    addBox(root, m.woodDark, wx, 2.0, hd + 0.14, 0.08, 0.96, 0.06);
    addBox(root, m.woodDark, wx, 2.0, hd + 0.14, 1.32, 0.08, 0.06);
    addFlowerBox(root, wx, 1.18, hd + 0.3);
  }

  // Carved Fish-Shaped Signboard (鱼形招牌) over entrance!
  const signGrp = new THREE.Group();
  signGrp.position.set(0, 3.48, hd + 0.22);
  addBox(signGrp, m.woodDark, 0, 0, 0, 2.85, 0.85, 0.14);
  addOrb(signGrp, m.fishSilver, -0.15, 0, 0.1, 1.65, 0.62, 0.18);
  const tail = addBox(signGrp, m.fishFin, 0.82, 0, 0.1, 0.45, 0.52, 0.12, 0, 0, 0.45);
  tail.rotation.z = 0.78;
  addOrb(signGrp, m.windowDark, -0.62, 0.08, 0.18, 0.12, 0.12, 0.12);
  root.add(signGrp);

  // Exterior Fishing Rod Display Rack (left side) + Wooden Tackle Crates + Draped Fishing Net (right side)!
  const rack = new THREE.Group();
  rack.position.set(-hw - 0.75, 0.2, 1.4);
  addBox(rack, m.wood, 0, 0.35, 0, 0.75, 0.7, 2.4);
  addBox(rack, m.woodDark, 0, 1.25, 0, 0.18, 0.14, 2.5);
  const rodMats = [m.woodLight, m.gold, m.redAwning, m.tealRoof];
  for (let i = 0; i < 4; i++) {
    const rod = addCyl(rack, rodMats[i], 0.05, 1.55, -0.8 + i * 0.55, 0.07, 2.8, 0.07);
    rod.rotation.z = -0.14;
  }
  root.add(rack);

  // Wooden crates + draped net mesh on front-right exterior
  addBox(root, m.woodLight, hw + 0.75, 0.52, 2.1, 1.05, 0.85, 1.05, 0, 0.15, 0);
  addBox(root, m.wood, hw + 0.82, 0.45, 0.85, 0.88, 0.72, 0.88, 0, -0.2, 0);
  addBox(root, m.woodLight, hw + 0.75, 1.28, 2.0, 0.72, 0.65, 0.72, 0, 0.4, 0);
  // Draped woven fishing net strips hanging on right wall
  for (let i = 0; i < 4; i++) {
    addBox(root, m.netRope, hw + 0.08, 1.55 - i * 0.28, -0.8, 0.08, 0.08, 2.2, 0.18, 0, 0);
    addBox(root, m.netRope, hw + 0.08, 1.15, -1.6 + i * 0.52, 0.08, 1.1, 0.08, 0, 0, 0.08);
  }

  // Interior workbench, back-wall rod rack & shopkeeper NPC
  addBox(root, m.wood, 0, 0.74, -1.65, 5.0, 0.96, 1.0);
  addBox(root, m.woodDark, 0, 1.26, -1.65, 5.2, 0.12, 1.12);
  for (let i = 0; i < 5; i++) {
    addCyl(root, rodMats[i % 4], -2.2 + i * 1.1, 2.0, -hd + 0.44, 0.06, 2.4, 0.06);
  }
  const clerk = buildCuteAnimalRig(ANIMAL_SKINS[1]);
  clerk.position.set(0, 0.28, -2.85);
  clerk.rotation.y = Math.PI;
  root.add(clerk);

  // Teal-blue pitched gable roof + stone chimney (lifts cleanly when walking inside!)
  const roofGroup = buildGableRoof(W, D, H, m.blueRoof, m.blueDeep, false);
  addBox(roofGroup, m.stoneLight, 2.6, H + 1.65, -1.4, 1.05, 2.7, 1.05);
  addBox(roofGroup, m.stoneDark, 2.6, H + 3.02, -1.4, 1.22, 0.22, 1.22);
  root.add(roofGroup);

  return { group: root, roofGroup, halfW: hw - 0.2, halfD: hd - 0.2, label: "渔具商店", id: "workshop" };
}

/**
 * A03 阳光灯塔 (assetId: "A03_sunlight_lighthouse" / bldg_lighthouse_landmark)
 * Iconic tall landmark: octagonal stone pedestal, cream tapered shaft, 360° gallery deck,
 * warm glowing lantern room, deep-blue dome & fluttering pennant flag!
 */
export function createSunlightLighthouse() {
  const m = M();
  const root = new THREE.Group();
  root.name = "A03_sunlight_lighthouse";
  root.userData.assetId = "A03_sunlight_lighthouse";

  // 1. Stone masonry pedestal base + arched wooden door
  addCyl(root, m.stone, 0, 1.25, 0, 5.6, 2.5, 5.6, OCT);
  addCyl(root, m.stoneDark, 0, 2.55, 0, 5.85, 0.28, 5.85, OCT);
  addBox(root, m.woodDark, 0, 1.15, 2.65, 1.35, 2.1, 0.38);
  addOrb(root, m.woodDark, 0, 2.15, 2.65, 1.35, 0.8, 0.36);
  addBox(root, m.stoneLight, 0, 0.14, 3.15, 1.9, 0.28, 0.85);

  // 2. Tapered cream-white plastered tower shaft (2.6m -> 11.4m)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.48, 8.8, 12), m.cream);
  shaft.position.y = 7.0;
  root.add(shaft);
  // Decorative stone bands & dark recessed porthole windows
  addCyl(root, m.stoneLight, 0, 6.4, 0, 4.42, 0.24, 4.42, CYL);
  addCyl(root, m.stoneLight, 0, 10.6, 0, 3.72, 0.24, 3.72, CYL);
  for (const [wy, ang] of [[4.8, 0], [8.2, 0], [6.6, Math.PI * 0.5], [6.6, -Math.PI * 0.5]]) {
    const r = wy < 6 ? 2.28 : 2.02;
    const win = addBox(root, m.windowDark, Math.sin(ang) * r, wy, Math.cos(ang) * r, 0.65, 1.05, 0.22, 0, ang, 0);
    win.name = "lighthouse_win";
  }

  // 3. 360° circular observation gallery deck + 12 protective railing posts
  addCyl(root, m.stone, 0, 11.55, 0, 5.2, 0.38, 5.2, CYL);
  addCyl(root, m.trimWhite, 0, 12.55, 0, 5.15, 0.12, 5.15, CYL);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    addBox(root, m.woodDark, Math.cos(a) * 2.42, 12.12, Math.sin(a) * 2.42, 0.12, 0.92, 0.12);
  }

  // 4. Warm glowing golden lantern room + 8 mullions
  const lanternCore = addCyl(root, m.glow, 0, 12.75, 0, 3.1, 2.1, 3.1, CYL);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addBox(root, m.woodDark, Math.cos(a) * 1.56, 12.75, Math.sin(a) * 1.56, 0.11, 2.15, 0.11);
  }

  // 5. Deep-blue domed cupola roof + golden finial + animated pennant flag
  addCyl(root, m.blueDeep, 0, 13.95, 0, 3.7, 0.32, 3.7, CYL);
  const dome = addOrb(root, m.blueRoof, 0, 14.35, 0, 3.3, 2.4, 3.3);
  dome.scale.y = 2.2;
  addCyl(root, m.gold, 0, 15.85, 0, 0.18, 1.45, 0.18);
  const flag = addBox(root, m.blueRoof, 0.65, 16.32, 0, 1.25, 0.58, 0.08);
  root.userData.flag = flag;
  root.userData.lanternCore = lanternCore;
  return root;
}

/**
 * A04 山顶观景亭 (assetId: "A04_summit_pavilion" / bldg_summit_pavilion)
 * Hexagonal wooden gazebo, blue pitched roof, railings, and ocean-facing benches!
 */
export function createSummitPavilion() {
  const m = M();
  const root = new THREE.Group();
  root.name = "A04_summit_pavilion";
  root.userData.assetId = "A04_summit_pavilion";
  const R = 3.15;

  // Raised hexagonal stone base & warm timber floor + front entry step
  addCyl(root, m.stone, 0, 0.16, 0, R * 2.15, 0.32, R * 2.15, HEX);
  addCyl(root, m.woodLight, 0, 0.36, 0, R * 2.0, 0.16, R * 2.0, HEX);
  addBox(root, m.stoneLight, 0, 0.14, R + 0.25, 2.2, 0.24, 0.75);

  // 6 sturdy wooden pillars + railings on 5 sides (leaving +Z entrance open!)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = Math.cos(a) * (R - 0.25);
    const pz = Math.sin(a) * (R - 0.25);
    addBox(root, m.woodDark, px, 1.85, pz, 0.24, 2.95, 0.24);

    // Rail connecting pillar i to i+1 (skip south-facing open doorway!)
    const a2 = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
    const mx = (px + Math.cos(a2) * (R - 0.25)) * 0.5;
    const mz = (pz + Math.sin(a2) * (R - 0.25)) * 0.5;
    if (mz > R * 0.72) continue; // Open entrance
    const yaw = Math.atan2(Math.cos(a2) - Math.cos(a), Math.sin(a2) - Math.sin(a));
    addBox(root, m.wood, mx, 1.15, mz, 0.14, 0.14, R * 0.94, 0, yaw, 0);
    addBox(root, m.woodLight, mx, 0.78, mz, 0.08, 0.62, R * 0.88, 0, yaw, 0);
  }

  // 2 built-in wooden benches inside facing the ocean horizon!
  for (const s of [-1, 1]) {
    addBox(root, m.wood, s * 1.45, 0.82, -0.55, 0.62, 0.12, 2.0, 0, s * 0.35, 0);
    addBox(root, m.woodDark, s * 1.45, 0.58, -0.55, 0.48, 0.4, 1.65, 0, s * 0.35, 0);
  }

  // Hexagonal blue pitched roof + white trim eaves + golden finial & pennant flag
  const roof = new THREE.Mesh(CONE6, m.blueRoof);
  roof.position.y = 4.25;
  roof.scale.set(R * 2.55, 2.15, R * 2.55);
  root.add(roof);
  addCyl(root, m.trimWhite, 0, 3.28, 0, R * 2.38, 0.18, R * 2.38, HEX);
  addCyl(root, m.gold, 0, 5.55, 0, 0.14, 0.95, 0.14);
  const flag = addBox(root, m.blueDeep, 0.48, 5.88, 0, 0.95, 0.44, 0.06);
  root.userData.flag = flag;
  return root;
}

/**
 * A05 鱼跃喷泉 (assetId: "A05_fish_fountain" / decor_fish_fountain)
 * Circular stone basin, leaping silver-blue Low-Poly Fish sculpture, animated water arcs & colorful flower ring!
 */
export function createLeapingFishFountain() {
  const m = M();
  const root = new THREE.Group();
  root.name = "A05_fish_fountain";
  root.userData.assetId = "A05_fish_fountain";

  // Layered circular stone basin & inner sparkling turquoise pool
  addCyl(root, m.stoneLight, 0, 0.18, 0, 5.3, 0.36, 5.3, CYL);
  addCyl(root, m.stone, 0, 0.52, 0, 4.8, 0.56, 4.8, CYL);
  addCyl(root, m.water, 0, 0.68, 0, 4.2, 0.28, 4.2, CYL);

  // Central carved pedestal + Leaping Low-Poly Fish Sculpture arching out of the water!
  addCyl(root, m.stoneLight, 0, 0.92, 0, 1.35, 0.85, 1.35, OCT);
  const fishGrp = new THREE.Group();
  fishGrp.position.set(0, 1.72, 0);
  fishGrp.rotation.z = 0.28;
  addOrb(fishGrp, m.fishSilver, 0, 0, 0, 1.75, 0.85, 0.72);
  const tail = addBox(fishGrp, m.fishFin, -1.02, -0.18, 0, 0.62, 0.78, 0.14, 0, 0, 0.52);
  tail.rotation.z = 0.65;
  addBox(fishGrp, m.fishFin, -0.05, 0.48, 0, 0.68, 0.34, 0.1, 0, 0, -0.2);
  addOrb(fishGrp, m.windowDark, 0.55, 0.14, 0.3, 0.14, 0.14, 0.14);
  addOrb(fishGrp, m.windowDark, 0.55, 0.14, -0.3, 0.14, 0.14, 0.14);
  root.add(fishGrp);

  // Looping animated water droplets + concentric surface ripple rings
  const droplets = [];
  for (let i = 0; i < 8; i++) {
    const d = addOrb(root, m.waterFoam, 0, 1.2, 0, 0.18, 0.18, 0.18);
    droplets.push({ mesh: d, angle: (i / 8) * Math.PI * 2, phase: (i % 4) * 0.25 });
  }
  const rippleGeo = new THREE.RingGeometry(0.55, 0.72, 20);
  const ripple1 = new THREE.Mesh(rippleGeo, m.waterFoam);
  ripple1.rotation.x = -Math.PI / 2;
  ripple1.position.y = 0.84;
  const ripple2 = new THREE.Mesh(rippleGeo, m.waterFoam);
  ripple2.rotation.x = -Math.PI / 2;
  ripple2.position.y = 0.845;
  root.add(ripple1, ripple2);

  // Colorful circular flower bed ring (环形花圃) hugging the stone basin rim
  const fMats = [m.flowerPink, m.flowerYellow, m.flowerBlue];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const fx = Math.cos(a) * 2.85;
    const fz = Math.sin(a) * 2.85;
    addOrb(root, m.leaf, fx, 0.22, fz, 0.72, 0.42, 0.72);
    addOrb(root, fMats[i % 3], fx * 1.02, 0.44, fz * 1.02, 0.24, 0.24, 0.24);
  }

  root.userData.anim = { droplets, ripple1, ripple2, fishGrp };
  return root;
}

/** Lightweight per-frame animation for fountain water arcs & summit flags. */
export function updateSunlightV2Props(props, t) {
  if (!props) return;
  if (props.fountain?.userData?.anim) {
    const { droplets, ripple1, ripple2, fishGrp } = props.fountain.userData.anim;
    for (const d of droplets) {
      const p = (t * 0.85 + d.phase) % 1;
      const r = 0.32 + p * 1.48;
      const y = 1.62 + Math.sin(p * Math.PI) * 0.82 - p * 0.78;
      d.mesh.position.set(Math.cos(d.angle) * r, y, Math.sin(d.angle) * r);
      const sc = 0.14 + Math.sin(p * Math.PI) * 0.08;
      d.mesh.scale.setScalar(sc);
    }
    const r1 = 0.8 + ((t * 0.55) % 1) * 1.85;
    const r2 = 0.8 + ((t * 0.55 + 0.5) % 1) * 1.85;
    ripple1.scale.setScalar(r1);
    ripple2.scale.setScalar(r2);
    fishGrp.position.y = 1.72 + Math.sin(t * 2.2) * 0.05;
  }
  if (props.lighthouse?.userData?.flag) {
    props.lighthouse.userData.flag.rotation.y = Math.sin(t * 3.4) * 0.22;
  }
  if (props.pavilion?.userData?.flag) {
    props.pavilion.userData.flag.rotation.y = Math.sin(t * 3.8 + 1.1) * 0.24;
  }
}
