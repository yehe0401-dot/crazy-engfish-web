// Zelda-styled procedural cel-shaded scenery for 4 iconic Hyrule-inspired waters:
// 1. Hyrule Lake (emerald hills, Sheikah shrine lantern, warm wooden dock, twin peaks)
// 2. Zora's River (luminous stone crystals, silver-blue Zora arches, mossy boulders)
// 3. Lurelin Bay (golden beach, stylized palm trees, Wind Waker pier & lighthouse)
// 4. Ancient Abyss (Hyrule sailboat with crimson sail, Sheikah beacon & distant tower)

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { loadOptionalGLB } from "./assetLoader.js";
import { disposeObject3D, randRange, pick } from "../utils/utils.js";

const WOOD = 0x8e643f;
const WOOD_DARK = 0x5c3e26;
const SHEIKAH_GLOW = 0x4ee6ff;

function toon(color, opts = {}) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradient(),
    ...opts,
  });
}

function mesh(geo, mat, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, shadow = false } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  if (shadow) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  return m;
}

// ---------- reusable Zelda scenery pieces ----------

function makeHyruleTree(trunkMat, leafMat, h = 4.5) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.12 * h * 0.25, 0.2 * h * 0.25, h * 0.45, 7), trunkMat, {
    y: h * 0.22, shadow: true,
  }));
  // Rounded BotW / Ghibli style foliage puffs
  const puffGeo = new THREE.DodecahedronGeometry(h * 0.28, 1);
  g.add(mesh(puffGeo, leafMat, { y: h * 0.62, sx: 1.1, sy: 0.9, sz: 1.1, shadow: true }));
  g.add(mesh(puffGeo, leafMat, { x: h * 0.14, y: h * 0.54, z: h * 0.1, sx: 0.78, sy: 0.72, sz: 0.78, shadow: true }));
  g.add(mesh(puffGeo, leafMat, { x: -h * 0.14, y: h * 0.58, z: -h * 0.08, sx: 0.82, sy: 0.76, sz: 0.82, shadow: true }));
  return g;
}

function makePine(trunkMat, leafMat, h = 4.4) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.09 * h * 0.25, 0.14 * h * 0.25, h * 0.42, 6), trunkMat, {
    y: h * 0.21, shadow: true,
  }));
  for (let i = 0; i < 3; i++) {
    const t = i / 2;
    const radius = h * 0.28 * (1 - t * 0.52);
    g.add(mesh(new THREE.ConeGeometry(radius, h * 0.36, 7), leafMat, {
      y: h * (0.42 + 0.2 * i), shadow: true,
    }));
  }
  return g;
}

function makePalm(trunkMat, leafMat, h = 5.5) {
  const g = new THREE.Group();
  const segs = 5;
  let cx = 0;
  for (let i = 0; i < segs; i++) {
    const segH = h / segs;
    const tilt = 0.09 * (i + 1);
    g.add(mesh(new THREE.CylinderGeometry(0.14 - i * 0.015, 0.17 - i * 0.015, segH * 1.08, 7), trunkMat, {
      x: cx, y: i * segH + segH * 0.5, rz: -tilt, shadow: true,
    }));
    cx += Math.sin(tilt) * segH * 0.85;
  }
  // Crown fronds
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const frond = mesh(new THREE.ConeGeometry(0.45, 2.3, 4), leafMat, {
      x: cx + Math.cos(a) * 0.9,
      y: h - 0.1,
      z: Math.sin(a) * 0.9,
      rx: Math.sin(a) * 1.15,
      rz: -Math.cos(a) * 1.15,
      sx: 0.45,
      sy: 1,
      sz: 0.18,
      shadow: true,
    });
    g.add(frond);
  }
  return g;
}

function makeWoodenBarrel() {
  const g = new THREE.Group();
  const wood = toon(0x8c5b36);
  const iron = toon(0x414a54);
  g.add(mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.72, 10), wood, { y: 0.36, shadow: true }));
  g.add(mesh(new THREE.TorusGeometry(0.31, 0.025, 6, 12), iron, { y: 0.56, rx: Math.PI / 2 }));
  g.add(mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 12), iron, { y: 0.18, rx: Math.PI / 2 }));
  return g;
}

function makeTackleCrate() {
  const g = new THREE.Group();
  const crate = toon(0xa87646);
  const trim = toon(0x6e4a28);
  g.add(mesh(new THREE.BoxGeometry(0.68, 0.52, 0.56), crate, { y: 0.26, shadow: true }));
  g.add(mesh(new THREE.BoxGeometry(0.72, 0.08, 0.6), trim, { y: 0.51 }));
  return g;
}

/** Places a procedural prop immediately, and upgrades it if a matching GLB exists in ./assets/models/ (e.g. NVIDIA SimReady GLB). */
function placeUpgradeableProp(group, glbName, fallbackBuilder, { x = 0, y = 0, z = 0, ry = 0, targetHeight = 0.75 } = {}) {
  const slot = new THREE.Group();
  slot.position.set(x, y, z);
  slot.rotation.y = ry;
  const fallback = fallbackBuilder();
  slot.add(fallback);
  group.add(slot);
  loadOptionalGLB(`./assets/models/${glbName}`, { targetHeight }).then((model) => {
    if (!model || !slot.parent) return;
    slot.remove(fallback);
    slot.add(model);
  });
}

function makeSheikahLantern() {
  const g = new THREE.Group();
  const stone = toon(0x52616e);
  const glow = new THREE.MeshBasicMaterial({ color: SHEIKAH_GLOW });
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.28, 1.2, 6), stone, { y: 0.6, shadow: true }));
  g.add(mesh(new THREE.OctahedronGeometry(0.18, 0), glow, { y: 1.38 }));
  g.add(mesh(new THREE.ConeGeometry(0.32, 0.26, 6), stone, { y: 1.65, shadow: true }));
  return g;
}

function makeLuminousCrystal(s = 1) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x5df7e8 });
  const core = toon(0x2899a8, { emissive: 0x1ee5d6, emissiveIntensity: 0.45 });
  g.add(mesh(new THREE.OctahedronGeometry(0.45 * s, 0), core, { y: 0.45 * s, sy: 1.8, rz: 0.15 }));
  g.add(mesh(new THREE.OctahedronGeometry(0.28 * s, 0), mat, { x: 0.35 * s, y: 0.32 * s, sy: 1.6, rz: -0.35 }));
  g.add(mesh(new THREE.OctahedronGeometry(0.22 * s, 0), mat, { x: -0.28 * s, y: 0.25 * s, z: 0.2 * s, sy: 1.5, rx: 0.3 }));
  return g;
}

function makeRock(mat, s = 1) {
  return mesh(new THREE.DodecahedronGeometry(s, 0), mat, {
    sx: randRange(0.75, 1.3), sy: randRange(0.55, 0.9), sz: randRange(0.75, 1.3),
    ry: randRange(0, Math.PI), shadow: true,
  });
}

function makeReeds(stemMat, n = 8) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const h = randRange(0.8, 1.6);
    g.add(mesh(new THREE.CylinderGeometry(0.016, 0.024, h, 4), stemMat, {
      x: randRange(-0.55, 0.55), y: h / 2, z: randRange(-0.55, 0.55),
      rx: randRange(-0.14, 0.14), rz: randRange(-0.14, 0.14),
    }));
  }
  return g;
}

function makeBuoy(glowColor = SHEIKAH_GLOW) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.8, 10), toon(0xd94848), { y: 0.3 }));
  g.add(mesh(new THREE.SphereGeometry(0.3, 10, 8), toon(0xf6f0de), { y: 0.78 }));
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6), toon(0x3a4856), { y: 1.3 }));
  g.add(mesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: glowColor }), { y: 1.82 }));
  return g;
}

function makeMountainRing(group, { color, snowColor = null, count = 12, rMin = 620, rMax = 920, hMin = 80, hMax = 220, arcStart = 0, arcEnd = Math.PI * 2 }) {
  const mat = toon(color);
  const snowMat = snowColor ? toon(snowColor) : null;
  for (let i = 0; i < count; i++) {
    const a = arcStart + (i / count) * (arcEnd - arcStart) + randRange(-0.1, 0.1);
    const r = randRange(rMin, rMax);
    const h = randRange(hMin, hMax);
    const rad = h * randRange(1.05, 1.65);
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const ry = randRange(0, Math.PI);
    group.add(mesh(new THREE.ConeGeometry(rad, h, 6), mat, { x, y: h * 0.42, z, ry }));
    if (snowMat && h > 135) {
      group.add(mesh(new THREE.ConeGeometry(rad * 0.36, h * 0.36, 6), snowMat, {
        x, y: h * 0.76, z, ry,
      }));
    }
  }
}

function makeLandmass({ color, radius = 70, x = 0, z = 60, height = 2.4 }) {
  const geo = new THREE.CircleGeometry(radius, 48);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const d = Math.sqrt(px * px + py * py) / radius;
    const bump =
      Math.sin(px * 0.08 + 3) * Math.cos(py * 0.07 + 1) * 0.8 +
      Math.sin(px * 0.21) * Math.cos(py * 0.18) * 0.4;
    pos.setZ(i, Math.max(0, (1 - d) * height + bump * (1 - d)));
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, toon(color));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, -0.55, z);
  m.receiveShadow = true;
  return m;
}

function makeDock({ length = 13, width = 2.5, deckY = 0.62, startZ = 9 }) {
  const g = new THREE.Group();
  const plankMat = toon(WOOD);
  const postMat = toon(WOOD_DARK);
  const plankCount = Math.floor(length / 0.62);
  for (let i = 0; i < plankCount; i++) {
    const z = startZ - i * 0.62 - 0.3;
    g.add(mesh(new THREE.BoxGeometry(width, 0.09, 0.55), plankMat, {
      y: deckY, z, ry: randRange(-0.015, 0.015), shadow: true,
    }));
  }
  for (let i = 0; i <= Math.floor(length / 3); i++) {
    const z = startZ - i * 3;
    for (const sx of [-1, 1]) {
      g.add(mesh(new THREE.CylinderGeometry(0.11, 0.13, deckY + 1.5, 7), postMat, {
        x: (sx * width) / 2 - sx * 0.08, y: (deckY - 1.2) / 2 + 0.2, z, shadow: true,
      }));
    }
  }
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.52, 7), postMat, {
      x: (sx * width) / 2 - sx * 0.08, y: deckY + 0.22, z: startZ - length + 0.4, shadow: true,
    }));
  }
  return g;
}

// ---------- per-location Hyrule builders ----------

function buildLake(group) {
  // Vibrant Hyrule meadow greens
  group.add(makeLandmass({ color: 0x5ca64c, radius: 82, z: 78, height: 2.8 }));
  group.add(makeLandmass({ color: 0x4f9446, radius: 48, x: -95, z: 28, height: 3.4 }));
  group.add(makeLandmass({ color: 0x4f9446, radius: 48, x: 100, z: 24, height: 3.4 }));

  const trunkMat = toon(0x755233);
  const leafA = toon(0x47a348);
  const leafB = toon(0x69bf4b);
  const leafC = toon(0x88cc4e);
  const treeSpots = [
    [-8, 16], [-13, 22], [-5, 26], [7, 18], [12, 24], [4, 30], [-20, 32], [18, 34],
    [-30, 42], [26, 44], [-12, 38], [9, 40], [-40, 55], [38, 58], [0, 48],
  ];
  for (const [x, z] of treeSpots) {
    const tree = Math.random() < 0.65
      ? makeHyruleTree(trunkMat, pick([leafA, leafB, leafC]), randRange(3.5, 6.2))
      : makePine(trunkMat, leafA, randRange(3.8, 6.2));
    tree.position.set(x + randRange(-1, 1), 0.7, z + randRange(-1, 1));
    group.add(tree);
  }

  // Sheikah stone lantern beside the dock
  const lantern = makeSheikahLantern();
  lantern.position.set(-1.55, 0.62, -2.5);
  group.add(lantern);

  // Distant ancient Shrine silhouette across the lake
  const shrine = new THREE.Group();
  shrine.add(mesh(new THREE.ConeGeometry(8, 18, 6), toon(0x3f4c59), { y: 9 }));
  shrine.add(mesh(new THREE.OctahedronGeometry(2.6, 0), new THREE.MeshBasicMaterial({ color: SHEIKAH_GLOW }), { y: 12 }));
  shrine.position.set(-58, 0, -165);
  group.add(shrine);

  const rockMat = toon(0x8c8d87);
  for (const [x, z] of [[-4, 11], [5.5, 12], [-9, 14], [14, 16], [-2.5, 9.5]]) {
    const r = makeRock(rockMat, randRange(0.45, 0.95));
    r.position.set(x, 0.15, z);
    group.add(r);
  }

  const reedMat = toon(0x76b843);
  for (const [x, z] of [[-3.5, 7.5], [4, 8], [-7, 10], [8, 10.5]]) {
    const reeds = makeReeds(reedMat);
    reeds.position.set(x, 0, z);
    group.add(reeds);
  }

  makeMountainRing(group, { color: 0x4b7480, snowColor: 0xedf7fa, count: 14 });
  group.add(makeDock({ length: 13, width: 2.8, deckY: 0.62, startZ: 9 }));

  // Cozy dockside props (auto-upgrades if NVIDIA SimReady GLB is placed in assets/models/)
  placeUpgradeableProp(group, "barrel.glb", makeWoodenBarrel, { x: 1.1, y: 0.66, z: 4.2, targetHeight: 0.75 });
  placeUpgradeableProp(group, "crate.glb", makeTackleCrate, { x: -1.05, y: 0.66, z: 5.4, ry: 0.3, targetHeight: 0.6 });

  // Extra framing trees visible near the lake banks
  for (const [x, z] of [[-18, -4], [19, -5], [-26, 6], [24, 5]]) {
    const t = makeHyruleTree(trunkMat, pick([leafA, leafB, leafC]), randRange(4.2, 6.2));
    t.position.set(x, 0.1, z);
    group.add(t);
  }

  return {
    playerSpot: new THREE.Vector3(0, 0.66, -2.2),
    walkBounds: { minX: -1.15, maxX: 1.15, minZ: -3.4, maxZ: 8.8, y: 0.66 },
    extraZones: [{ minX: -7.5, maxX: 7.5, minZ: 8.5, maxZ: 15.5, y: 0.72 }],
  };
}

function buildRiver(group) {
  // Zora's River: cool teal-green cliffs & glowing luminous stones
  group.add(makeLandmass({ color: 0x4b8f68, radius: 95, z: 92, height: 3.2 }));
  group.add(makeLandmass({ color: 0x3f7e6a, radius: 85, z: -118, height: 3.8 }));
  group.add(makeLandmass({ color: 0x3f7e6a, radius: 60, x: -120, z: -40, height: 3.4 }));
  group.add(makeLandmass({ color: 0x4b8f68, radius: 60, x: 130, z: -30, height: 3.4 }));

  const trunkMat = toon(0x634d38);
  const leafA = toon(0x3a946b);
  const leafB = toon(0x52b068);
  for (const [x, z] of [
    [-14, 20], [-7, 26], [6, 22], [15, 27], [-24, 34], [22, 38], [2, 34],
    [-10, -98], [8, -104], [-26, -96], [24, -100], [40, -92], [-44, -90],
  ]) {
    const tree = makePine(trunkMat, pick([leafA, leafB]), randRange(3.2, 5.8));
    tree.position.set(x + randRange(-1.5, 1.5), 0.7, z + randRange(-1.5, 1.5));
    group.add(tree);
  }

  // Zora silver-blue ornamental pillars
  const zoraMat = toon(0xaad5e6);
  for (const [x, z] of [[-18, -28], [19, -32], [-28, -58], [28, -55]]) {
    group.add(mesh(new THREE.CylinderGeometry(0.55, 0.9, 9, 6), zoraMat, { x, y: 4, z, rz: x < 0 ? -0.14 : 0.14 }));
  }

  // Glowing luminous crystals along the riverbanks
  for (const [x, z, s] of [[-5.5, -5.5, 1.1], [8.5, -11, 1.3], [-12, -17, 1.4], [1.4, -0.4, 0.65]]) {
    const cry = makeLuminousCrystal(s);
    cry.position.set(x, 0.05, z);
    group.add(cry);
  }

  const rockMat = toon(0x6c8791);
  for (const [x, z, s] of [
    [-6, -6, 0.7], [9, -12, 0.9], [-13, -18, 1.1], [4, -24, 0.6], [16, -8, 0.8],
    [-3, 8.5, 0.6], [6, 9, 0.8], [-9, 10, 0.7],
  ]) {
    const r = makeRock(rockMat, s);
    r.position.set(x, 0.08, z);
    group.add(r);
  }

  const reedMat = toon(0x52a866);
  for (const [x, z] of [[-4, 7], [5, 7.5], [11, 9], [-11, 8.5]]) {
    const reeds = makeReeds(reedMat, 9);
    reeds.position.set(x, 0, z);
    group.add(reeds);
  }

  makeMountainRing(group, { color: 0x3b6e7a, snowColor: 0xe2f5fa, count: 12, hMin: 110, hMax: 260 });
  group.add(makeDock({ length: 9, width: 2.5, deckY: 0.58, startZ: 8 }));
  placeUpgradeableProp(group, "crate.glb", makeTackleCrate, { x: 0.95, y: 0.62, z: 4.8, ry: -0.2, targetHeight: 0.58 });
  return {
    playerSpot: new THREE.Vector3(0, 0.62, -0.4),
    walkBounds: { minX: -1.0, maxX: 1.0, minZ: -0.8, maxZ: 7.8, y: 0.62 },
    extraZones: [{ minX: -6.5, maxX: 6.5, minZ: 7.5, maxZ: 14.0, y: 0.72 }],
  };
}

function buildPier(group) {
  // Lurelin Bay: golden tropical sand, palm trees, sunny pier & red-white lighthouse
  group.add(makeLandmass({ color: 0xe6cf98, radius: 110, z: 118, height: 2.2 }));
  group.add(makeLandmass({ color: 0xd9bf84, radius: 55, x: -120, z: 80, height: 2.6 }));

  const palmTrunk = toon(0x9c7248);
  const palmLeaf = toon(0x4cb848);
  for (const [x, z] of [[-12, 26], [11, 24], [-24, 34], [22, 32], [-6, 38], [16, 42]]) {
    const p = makePalm(palmTrunk, palmLeaf, randRange(4.8, 6.8));
    p.position.set(x, 0.6, z);
    p.rotation.y = randRange(0, Math.PI * 2);
    group.add(p);
  }

  const deckY = 1.05;
  group.add(makeDock({ length: 26, width: 2.9, deckY, startZ: 20 }));

  const railMat = toon(WOOD_DARK);
  for (const sx of [-1, 1]) {
    group.add(mesh(new THREE.BoxGeometry(0.08, 0.08, 24), railMat, {
      x: sx * 1.36, y: deckY + 0.95, z: 8, shadow: true,
    }));
    for (let i = 0; i < 9; i++) {
      group.add(mesh(new THREE.BoxGeometry(0.07, 0.95, 0.07), railMat, {
        x: sx * 1.36, y: deckY + 0.48, z: 19 - i * 3,
      }));
    }
  }

  // Stylized Wind Waker island lighthouse
  const lhRock = makeRock(toon(0x82848c), 10);
  lhRock.position.set(145, 0.5, -62);
  group.add(
    lhRock,
    mesh(new THREE.CylinderGeometry(2.3, 3.2, 16, 10), toon(0xf6f0de), { x: 145, y: 7, z: -62 }),
    mesh(new THREE.CylinderGeometry(1.5, 1.8, 3.4, 8), toon(0xd94545), { x: 145, y: 16.5, z: -62 }),
    mesh(new THREE.SphereGeometry(1.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe985 }), { x: 145, y: 19.2, z: -62 })
  );

  const b1 = makeBuoy(0xffe066); b1.position.set(-26, 0, -34); group.add(b1);
  const b2 = makeBuoy(0xffe066); b2.position.set(30, 0, -52); group.add(b2);

  makeMountainRing(group, { color: 0x4b788a, count: 6, arcStart: Math.PI * 0.65, arcEnd: Math.PI * 1.35, rMin: 750, rMax: 1000 });
  placeUpgradeableProp(group, "barrel.glb", makeWoodenBarrel, { x: -1.0, y: deckY + 0.04, z: 2.5, targetHeight: 0.75 });
  return {
    playerSpot: new THREE.Vector3(0, deckY + 0.04, -4.0),
    walkBounds: { minX: -1.1, maxX: 1.1, minZ: -5.4, maxZ: 18.0, y: deckY + 0.04 },
    extraZones: [],
  };
}

function buildOcean(group) {
  // Ancient Abyss: King of Red Lions inspired wooden boat + glowing Sheikah lantern + distant Ancient Tower
  const hullMat = toon(0xb83737);
  const trimMat = toon(0xe8c468);
  const deckMat = toon(WOOD);
  const deckY = 0.95;

  const hull = mesh(new THREE.CylinderGeometry(1.6, 1.05, 5.6, 8, 1), hullMat, {
    y: 0.35, rx: Math.PI / 2, ry: Math.PI / 8, shadow: true,
  });
  hull.scale.set(1, 1, 0.62);
  group.add(hull);

  group.add(mesh(new THREE.BoxGeometry(2.5, 0.12, 4.6), deckMat, { y: deckY, shadow: true }));
  for (const sx of [-1, 1]) {
    group.add(mesh(new THREE.BoxGeometry(0.14, 0.5, 4.8), hullMat, { x: sx * 1.26, y: deckY + 0.22, shadow: true }));
    group.add(mesh(new THREE.BoxGeometry(0.18, 0.08, 4.85), trimMat, { x: sx * 1.26, y: deckY + 0.49 }));
  }
  group.add(mesh(new THREE.BoxGeometry(2.66, 0.5, 0.14), hullMat, { y: deckY + 0.22, z: -2.36 }));
  group.add(mesh(new THREE.BoxGeometry(2.66, 0.5, 0.14), hullMat, { y: deckY + 0.22, z: 2.36 }));

  // Cozy cabin + folded sail mast behind angler
  group.add(mesh(new THREE.BoxGeometry(1.9, 1.25, 1.5), toon(0xf2e7d0), { y: deckY + 0.68, z: 1.4, shadow: true }));
  group.add(mesh(new THREE.BoxGeometry(2.08, 0.12, 1.68), toon(0x2d6e9e), { y: deckY + 1.36, z: 1.4 }));
  group.add(mesh(new THREE.BoxGeometry(1.6, 0.1, 0.45), deckMat, { y: deckY + 0.4, z: -1.6 }));

  // Sheikah blue boat lantern
  group.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.65, 6), toon(0x3a4654), { x: 1.05, y: deckY + 0.85, z: -2.1 }));
  group.add(mesh(new THREE.OctahedronGeometry(0.15, 0), new THREE.MeshBasicMaterial({ color: SHEIKAH_GLOW }), { x: 1.05, y: deckY + 1.72, z: -2.1 }));

  const b = makeBuoy(SHEIKAH_GLOW); b.position.set(-22, 0, -30); group.add(b);

  // Distant ancient Sheikah Tower rising out of the sea
  const tower = new THREE.Group();
  tower.add(mesh(new THREE.CylinderGeometry(5, 8, 90, 8), toon(0x384654), { y: 42 }));
  tower.add(mesh(new THREE.TorusGeometry(9, 1.4, 6, 12), new THREE.MeshBasicMaterial({ color: SHEIKAH_GLOW }), { y: 78, rx: Math.PI / 2 }));
  tower.position.set(-140, 0, -420);
  group.add(tower);

  const islandMat = toon(0x3b6578);
  for (const [x, z, s] of [[-500, -700, 65], [620, -540, 85], [200, -880, 55]]) {
    group.add(mesh(new THREE.ConeGeometry(s * 1.5, s, 6), islandMat, { x, y: s * 0.35, z }));
  }

  return {
    playerSpot: new THREE.Vector3(0, deckY + 0.04, -1.4),
    walkBounds: { minX: -0.9, maxX: 0.9, minZ: -1.9, maxZ: 0.35, y: deckY + 0.04 },
    extraZones: [],
  };
}

const BUILDERS = { lake: buildLake, river: buildRiver, pier: buildPier, ocean: buildOcean };

export class EnvironmentManager {
  constructor(scene) {
    this.scene = scene;
    this.group = null;
    this.playerSpot = new THREE.Vector3(0, 0.7, -2);
  }

  load(location) {
    if (this.group) {
      this.scene.remove(this.group);
      disposeObject3D(this.group);
      this.group = null;
    }
    const group = new THREE.Group();
    const builder = BUILDERS[location.env] || buildLake;
    const info = builder(group);
    this.scene.add(group);
    this.group = group;
    this.playerSpot.copy(info.playerSpot);
    return info;
  }
}
