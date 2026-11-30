import * as THREE from "three";
import { ANIMAL_SKINS, buildCuteAnimalRig } from "../player/playerController.js";

const cube = new THREE.BoxGeometry(1, 1, 1);
const roofGeo = new THREE.ConeGeometry(1, 1, 4);
const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const orbGeo = new THREE.SphereGeometry(0.5, 10, 8);
const coneGeo = new THREE.ConeGeometry(0.5, 1, 8);

const boards = new THREE.MeshLambertMaterial({ color: 0x795031 });
const warmWood = new THREE.MeshLambertMaterial({ color: 0x9b683e });
const dark = new THREE.MeshLambertMaterial({ color: 0x47342e });
const cloth = new THREE.MeshLambertMaterial({ color: 0x2f8889 });
const awningRed = new THREE.MeshLambertMaterial({ color: 0xb6483e });
const awningCream = new THREE.MeshLambertMaterial({ color: 0xf4e8cf });
const brick = new THREE.MeshLambertMaterial({ color: 0x9d493f });
const stoneMat = new THREE.MeshLambertMaterial({ color: 0x929492 });
const plasterMat = new THREE.MeshLambertMaterial({ color: 0xf1e5cc });
const roofMat = new THREE.MeshLambertMaterial({ color: 0x2e5875 });
const roofAccent = new THREE.MeshLambertMaterial({ color: 0x3b6e8c });
const goldMat = new THREE.MeshLambertMaterial({ color: 0xdfb257 });
const leafMat = new THREE.MeshLambertMaterial({ color: 0x4a8f4c });
const blossomMat = new THREE.MeshLambertMaterial({ color: 0xf6a9b6 });
const light = new THREE.MeshBasicMaterial({ color: 0xffd987 });
const warmGlow = new THREE.MeshBasicMaterial({ color: 0xffe8aa });
const iron = new THREE.MeshLambertMaterial({ color: 0x909da5 });

// Cute fauna materials (shared across all island crabs, shrimp & gulls)
const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf5f8f6 });
const slateMat = new THREE.MeshLambertMaterial({ color: 0x98a2b0 });
const crabRed = new THREE.MeshLambertMaterial({ color: 0xe84a36 });
const crabOrange = new THREE.MeshLambertMaterial({ color: 0xff7b4d });
const crabBelly = new THREE.MeshLambertMaterial({ color: 0xffe2be });
const shrimpPink = new THREE.MeshLambertMaterial({ color: 0xff8b7b });
const shrimpStripe = new THREE.MeshLambertMaterial({ color: 0xffbfa8 });
const shrimpTail = new THREE.MeshLambertMaterial({ color: 0xf25c4c });
const eyeDark = new THREE.MeshBasicMaterial({ color: 0x181c24 });

function block(parent, mat, x, y, z, sx, sy, sz) {
  const mesh = new THREE.Mesh(cube, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

function cyl(parent, mat, x, y, z, rx, ry, rz) {
  const mesh = new THREE.Mesh(cylGeo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

function orb(parent, mat, x, y, z, sx, sy, sz) {
  const mesh = new THREE.Mesh(orbGeo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

function cone(parent, mat, x, y, z, sx, sy, sz) {
  const mesh = new THREE.Mesh(coneGeo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

function roof(parent, mat, x, y, z, width, height, length) {
  const mesh = new THREE.Mesh(roofGeo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = Math.PI / 4;
  mesh.scale.set(width, height, length);
  parent.add(mesh);
}

function stand(parent, x, z) {
  const group = new THREE.Group();
  group.position.set(x, 1.85, z);
  parent.add(group);
  return group;
}

function buildStore(parent, radius) {
  const shop = stand(parent, radius * 0.34, radius * 0.42);
  block(shop, boards, 0, 0.48, 0.65, 4.1, 0.96, 0.9);
  block(shop, boards, 0, 1.1, -1.15, 4.25, 2.2, 0.25);
  block(shop, cloth, 0, 2.57, 0.05, 4.8, 0.26, 2.8).rotation.x = 0.12;
  block(shop, dark, 0, 2.2, 1.1, 2, 0.5, 0.16);
  block(shop, light, 0, 2.2, 1.2, 0.7, 0.17, 0.05);
  for (const x of [-1.88, 1.88]) block(shop, dark, x, 1.18, 0.85, 0.23, 2.45, 0.25);
  block(shop, iron, 0.88, 1.01, 0.61, 0.35, 0.11, 0.31);
  block(shop, iron, 0.88, 1.18, 0.61, 0.064, 0.28, 0.061);
  block(shop, iron, 0.88, 1.34, 0.61, 0.54, 0.07, 0.36);
  for (const x of [-1.45, -0.72]) block(shop, dark, x, 0.27, 1.38, 0.61, 0.53, 0.55);
  const merchant = buildCuteAnimalRig(ANIMAL_SKINS[1]);
  merchant.position.z = -0.27;
  merchant.rotation.y = Math.PI;
  shop.add(merchant);
  return shop;
}

function buildLantern(parent, x, y, z) {
  block(parent, dark, x, y + 0.22, z, 0.08, 0.22, 0.08);
  block(parent, goldMat, x, y + 0.1, z, 0.24, 0.07, 0.24);
  block(parent, warmGlow, x, y - 0.05, z, 0.19, 0.24, 0.19);
  block(parent, goldMat, x, y - 0.19, z, 0.22, 0.06, 0.22);
}

function buildBarrel(parent, x, y, z) {
  cyl(parent, warmWood, x, y, z, 0.54, 0.72, 0.54);
  cyl(parent, iron, x, y + 0.18, z, 0.57, 0.06, 0.57);
  cyl(parent, iron, x, y - 0.18, z, 0.57, 0.06, 0.57);
}

function buildFlowerBox(parent, x, y, z) {
  block(parent, boards, x, y, z, 0.92, 0.22, 0.28);
  for (const ox of [-0.28, 0, 0.28]) {
    orb(parent, leafMat, x + ox, y + 0.16, z, 0.28, 0.22, 0.24);
    orb(parent, blossomMat, x + ox * 0.9, y + 0.25, z + 0.04, 0.12, 0.12, 0.12);
  }
}

function buildFishingWorkshop(parent, radius) {
  // Spacious, 100% hollow 10.4m x 8.4m Fishing Workshop with real doorway, framed windows, rod rack & workbench
  const ws = stand(parent, 17.5, 10.0);
  const W = 10.4, D = 8.4, H = 3.5;
  const hw = W / 2, hd = D / 2;

  // Stone foundation plinth + warm timber floorboards + interior woven rug
  block(ws, stoneMat, 0, 0.1, 0, W + 0.5, 0.2, D + 0.5);
  block(ws, boards, 0, 0.22, 0, W - 0.1, 0.08, D - 0.1);
  block(ws, awningCream, 0, 0.27, 0.4, 5.2, 0.03, 3.6);
  block(ws, warmWood, 0, 0.14, hd + 0.55, 3.6, 0.18, 0.9); // Front welcome step

  // 4 separate thin exterior walls (100% hollow interior!)
  block(ws, plasterMat, 0, H / 2 + 0.2, -hd + 0.14, W, H, 0.28); // Back wall
  block(ws, plasterMat, -hw + 0.14, H / 2 + 0.2, 0, 0.28, H, D); // Left wall
  block(ws, plasterMat, hw - 0.14, H / 2 + 0.2, 0, 0.28, H, D);  // Right wall
  // Front wall flanks leaving a generous 3.2m wide open doorway (-1.6 .. +1.6)
  block(ws, plasterMat, -3.4, H / 2 + 0.2, hd - 0.14, 3.6, H, 0.28);
  block(ws, plasterMat, 3.4, H / 2 + 0.2, hd - 0.14, 3.6, H, 0.28);
  block(ws, plasterMat, 0, H - 0.15, hd - 0.14, 3.4, 0.72, 0.28); // Doorway lintel

  // Dark timber corner beams, door frame & signboard
  for (const sx of [-hw + 0.12, hw - 0.12]) {
    for (const sz of [-hd + 0.12, hd - 0.12]) {
      block(ws, dark, sx, H / 2 + 0.2, sz, 0.34, H + 0.1, 0.34);
    }
  }
  for (const sx of [-1.62, 1.62]) {
    block(ws, dark, sx, 1.58, hd - 0.12, 0.22, 2.75, 0.34);
    buildLantern(ws, sx * 1.15, 2.55, hd + 0.25);
  }
  block(ws, dark, 0, 2.98, hd - 0.12, 3.55, 0.24, 0.36);
  block(ws, dark, 0, 3.42, hd + 0.08, 3.4, 0.64, 0.16);
  block(ws, goldMat, 0, 3.42, hd + 0.16, 3.12, 0.46, 0.06);

  // Framed windows with warm glass & flower boxes on front flanks
  for (const wx of [-3.4, 3.4]) {
    block(ws, dark, wx, 2.05, hd + 0.02, 1.45, 1.2, 0.16);
    block(ws, warmGlow, wx, 2.05, hd + 0.07, 1.18, 0.92, 0.1);
    block(ws, dark, wx, 2.05, hd + 0.12, 0.08, 0.96, 0.06);
    block(ws, dark, wx, 2.05, hd + 0.12, 1.22, 0.08, 0.06);
    buildFlowerBox(ws, wx, 1.25, hd + 0.24);
  }

  // Rich interior furniture: oak repair workbench, 5 tiered rods on wooden display rack, 4 line spools, tackle crates, clerk NPC
  block(ws, warmWood, 0, 0.72, -1.65, 5.2, 0.96, 1.05);
  block(ws, dark, 0, 1.24, -1.65, 5.4, 0.12, 1.16);
  // Wall rod rack on back wall
  block(ws, dark, 0, 1.35, -hd + 0.38, 6.4, 0.14, 0.18);
  block(ws, dark, 0, 2.55, -hd + 0.38, 6.4, 0.14, 0.18);
  const rodMats = [warmWood, goldMat, awningRed, leafMat, iron];
  for (let i = 0; i < 5; i++) {
    const rx = -2.4 + i * 1.2;
    const rod = cyl(ws, rodMats[i], rx, 1.98, -hd + 0.45, 0.055, 2.45, 0.055);
    rod.rotation.z = 0.05 * (i - 2);
  }
  // 4 colorful line spools & tackle box on counter
  for (let i = 0; i < 4; i++) {
    cyl(ws, i % 2 === 0 ? goldMat : awningRed, -1.65 + i * 1.1, 1.44, -1.65, 0.24, 0.26, 0.24);
  }
  buildBarrel(ws, -3.9, 0.62, -2.5);
  buildBarrel(ws, 3.9, 0.62, -2.5);
  block(ws, warmWood, 3.7, 0.55, 1.2, 1.2, 0.65, 1.6); // Side display shelf

  buildLantern(ws, -2.6, 2.75, -0.5);
  buildLantern(ws, 2.6, 2.75, -0.5);
  const clerk = buildCuteAnimalRig(ANIMAL_SKINS[1]);
  clerk.position.set(0, 0.26, -2.85);
  clerk.rotation.y = Math.PI;
  ws.add(clerk);

  // Removable overhanging pitched roofGroup (hides cleanly when player walks inside!)
  const roofGroup = new THREE.Group();
  roof(roofGroup, roofMat, 0, H + 1.45, 0, W * 0.88, 2.6, D * 0.9);
  roof(roofGroup, roofAccent, 0, H + 0.35, 0, W * 0.95, 0.55, D * 0.96);
  block(roofGroup, stoneMat, 3.4, H + 1.2, -2.2, 0.95, 2.4, 0.95); // Chimney
  ws.add(roofGroup);

  const wx = ws.position.x, wz = ws.position.z;
  const colliders = [
    { minX: wx - hw - 0.1, maxX: wx + hw + 0.1, minZ: wz - hd - 0.1, maxZ: wz - hd + 0.38 },
    { minX: wx - hw - 0.1, maxX: wx - hw + 0.38, minZ: wz - hd - 0.1, maxZ: wz + hd + 0.1 },
    { minX: wx + hw - 0.38, maxX: wx + hw + 0.1, minZ: wz - hd - 0.1, maxZ: wz + hd + 0.1 },
    { minX: wx - hw - 0.1, maxX: wx - 1.62, minZ: wz + hd - 0.38, maxZ: wz + hd + 0.1 },
    { minX: wx + 1.62, maxX: wx + hw + 0.1, minZ: wz + hd - 0.38, maxZ: wz + hd + 0.1 },
    { minX: wx - 2.75, maxX: wx + 2.75, minZ: wz - 2.25, maxZ: wz - 1.05 }, // Workbench
  ];
  return { group: ws, roofGroup, halfW: hw - 0.2, halfD: hd - 0.2, label: "钓鱼工坊", id: "workshop", colliders };
}

function buildHarborLandmarks(parent, radius) {
  // Village stone/timber walkways connecting central plaza to Workshop, Tavern, Back Pier & Sand Slope
  block(parent, awningCream, 0, 1.86, 17.5, 5.2, 0.06, 26.0); // Main avenue from front pier to plaza
  block(parent, awningCream, 9.5, 1.86, 16.5, 16.0, 0.06, 3.6); // Path to East Fishing Workshop
  block(parent, awningCream, -9.5, 1.86, 16.5, 16.0, 0.06, 3.6); // Path to West Seaside Tavern

  // 1. Back Pier Duel Stage (north shore behind Tavern: 2 marked PK angling spots)
  const backPier = stand(parent, -14.5, -(radius - 0.5));
  block(backPier, boards, 0, -0.25, -2.6, 9.2, 0.34, 7.2);
  for (const px of [-4.0, 0, 4.0]) {
    cyl(backPier, dark, px, -1.6, -5.6, 0.28, 3.0, 0.28);
    cyl(backPier, dark, px, -1.6, 0.4, 0.28, 3.0, 0.28);
  }
  for (const sx of [-2.3, 2.3]) {
    block(backPier, goldMat, sx, -0.05, -4.0, 1.9, 0.06, 1.9);
    block(backPier, warmWood, sx, -0.04, -4.0, 1.6, 0.07, 1.6);
  }
  block(backPier, dark, 0, 0.9, -5.8, 0.16, 2.0, 0.16);
  block(backPier, awningRed, 0, 1.65, -5.8, 1.6, 0.55, 0.1);

  // 2. Fixed Boarding Ramp (right beside front harbor pier for NPC boat boarding)
  const boardingRamp = stand(parent, 8.2, radius + 1.8);
  block(boardingRamp, warmWood, 0, -0.32, 0, 5.2, 0.32, 6.0);
  block(boardingRamp, goldMat, 0, -0.14, 2.85, 5.2, 0.14, 0.28);
  for (const px of [-2.2, 2.2]) {
    cyl(boardingRamp, dark, px, -1.65, 2.5, 0.24, 3.0, 0.24);
    block(boardingRamp, goldMat, px, 0.45, 2.5, 0.22, 0.9, 0.22);
  }

  // 3. Sand Slope & Starter Quarry Reef (southeast shore: clearly visible from plaza & water)
  const sandSlope = stand(parent, 25.5, 24.5);
  const rampMesh = block(sandSlope, awningCream, 0, -0.95, 2.4, 7.2, 0.45, 8.5);
  rampMesh.rotation.x = 0.24;
  const quarryReef = stand(parent, 30.5, 19.0);
  orb(quarryReef, stoneMat, 0, 0.55, 0, 3.2, 2.1, 2.6);
  orb(quarryReef, stoneMat, 1.9, 0.15, 1.3, 2.0, 1.4, 1.8);
  orb(quarryReef, iron, -1.0, 1.0, -0.6, 1.0, 0.85, 1.0);

  // 4. First pair of Channel Buoys outside harbor mouth
  const buoys = new THREE.Group();
  for (const [bx, colMat] of [[-8.5, awningRed], [8.5, leafMat]]) {
    const b = new THREE.Group();
    b.position.set(bx, 0.35, radius + 17.5);
    cyl(b, colMat, 0, 0.55, 0, 0.78, 1.45, 0.78);
    orb(b, warmGlow, 0, 1.48, 0, 0.38, 0.38, 0.38);
    buoys.add(b);
  }
  parent.add(buoys);

  // 5. Dynamic Pier Upgrade Props + Dockside Fish Vault Crate + 2 Floating Drift Logs
  const pierStonePillar = new THREE.Group();
  for (const px of [-2.0, 2.0]) {
    cyl(pierStonePillar, stoneMat, px, 0.35, radius + 3.6, 0.72, 2.4, 0.72);
  }
  block(pierStonePillar, stoneMat, 0, 1.35, radius + 3.6, 5.2, 0.45, 2.4);
  pierStonePillar.visible = false;
  parent.add(pierStonePillar);

  const pierWoodRail = new THREE.Group();
  for (const sx of [-2.45, 2.45]) {
    block(pierWoodRail, warmWood, sx, 2.15, radius + 2.2, 0.16, 0.16, 5.6);
    for (const pz of [radius - 0.2, radius + 2.2, radius + 4.6]) {
      block(pierWoodRail, dark, sx, 1.82, pz, 0.18, 0.85, 0.18);
    }
  }
  pierWoodRail.visible = false;
  parent.add(pierWoodRail);

  const fishVaultBox = stand(parent, -5.2, radius - 1.2);
  block(fishVaultBox, warmWood, 0, 0.52, 0, 2.1, 1.0, 1.35);
  block(fishVaultBox, goldMat, 0, 1.05, 0, 2.18, 0.14, 1.42);
  block(fishVaultBox, iron, 0, 0.6, 0.7, 0.36, 0.28, 0.08);

  const driftLogs = [];
  for (const [lx, lz] of [[22.5, radius + 4.5], [29.5, radius + 11.5]]) {
    const log = new THREE.Group();
    log.position.set(lx, 0.12, lz);
    const trunk = cyl(log, warmWood, 0, 0, 0, 0.46, 2.4, 0.46);
    trunk.rotation.z = Math.PI / 2;
    orb(log, warmGlow, 0, 0.56, 0, 0.4, 0.4, 0.4);
    log.visible = false;
    parent.add(log);
    driftLogs.push({ mesh: log, collected: false });
  }

  return { backPier, boardingRamp, sandSlope, quarryReef, buoys, pierStonePillar, pierWoodRail, fishVaultBox, driftLogs };
}

function buildTavern(parent) {
  // Spacious, 100% HOLLOW 10.8m x 8.8m Seaside Tavern (replaces old solid cube!) with porch, bar, weigh-in scale, tables & chalkboard
  const tavern = stand(parent, -17.5, 10.0);
  const W = 10.8, D = 8.8, H = 3.6;
  const hw = W / 2, hd = D / 2;

  // Stone base + warm oak interior floorboards + welcome rug + front porch deck
  block(tavern, stoneMat, 0, 0.1, 0, W + 0.5, 0.2, D + 0.5);
  block(tavern, boards, 0, 0.22, 0, W - 0.1, 0.08, D - 0.1);
  block(tavern, awningRed, 0, 0.27, 0.5, 4.6, 0.03, 3.2);
  block(tavern, boards, 0, 0.14, hd + 1.15, W + 0.2, 0.22, 2.3); // Front veranda deck

  // 4 separate thin walls (100% HOLLOW inside!)
  block(tavern, plasterMat, 0, H / 2 + 0.2, -hd + 0.14, W, H, 0.28); // Back wall
  block(tavern, plasterMat, -hw + 0.14, H / 2 + 0.2, 0, 0.28, H, D); // Left wall
  block(tavern, plasterMat, hw - 0.14, H / 2 + 0.2, 0, 0.28, H, D);  // Right wall
  // Front wall flanks leaving wide 3.2m open doorway (-1.6 .. +1.6)
  block(tavern, plasterMat, -3.5, H / 2 + 0.2, hd - 0.14, 3.8, H, 0.28);
  block(tavern, plasterMat, 3.5, H / 2 + 0.2, hd - 0.14, 3.8, H, 0.28);
  block(tavern, plasterMat, 0, H - 0.15, hd - 0.14, 3.4, 0.72, 0.28); // Door lintel

  // Timber framing, porch awning & hanging lanterns
  for (const sx of [-hw + 0.12, hw - 0.12]) {
    for (const sz of [-hd + 0.12, hd - 0.12]) {
      block(tavern, dark, sx, H / 2 + 0.2, sz, 0.34, H + 0.1, 0.34);
    }
  }
  for (const sx of [-1.62, 1.62]) {
    block(tavern, dark, sx, 1.62, hd - 0.12, 0.22, 2.8, 0.34);
    buildLantern(tavern, sx * 1.2, 2.6, hd + 1.9);
  }
  for (const px of [-5.1, -1.7, 1.7, 5.1]) {
    block(tavern, dark, px, 1.55, hd + 2.15, 0.2, 2.7, 0.2);
  }
  for (let i = 0; i < 8; i++) {
    const seg = block(tavern, i % 2 === 0 ? awningRed : awningCream, -4.55 + i * 1.3, 2.95, hd + 1.15, 1.28, 0.14, 2.45);
    seg.rotation.x = 0.14;
  }
  // Tavern golden signboard
  block(tavern, dark, 0, 3.38, hd + 2.22, 3.6, 0.66, 0.18);
  block(tavern, goldMat, 0, 3.38, hd + 2.3, 3.32, 0.48, 0.08);

  // Framed windows with flower boxes
  for (const wx of [-3.5, 3.5]) {
    block(tavern, dark, wx, 2.05, hd + 0.02, 1.5, 1.2, 0.16);
    block(tavern, warmGlow, wx, 2.05, hd + 0.07, 1.22, 0.92, 0.1);
    buildFlowerBox(tavern, wx, 1.25, hd + 0.24);
  }

  // Interior furnishings: back-left tea bar, large chalkboard leaderboard, center fish weigh-in scale, 2 round tables with stools
  block(tavern, warmWood, -2.0, 0.72, -1.85, 4.4, 0.96, 0.95);
  block(tavern, dark, -2.0, 1.24, -1.85, 4.6, 0.12, 1.08);
  cyl(tavern, goldMat, -3.1, 1.44, -1.85, 0.18, 0.28, 0.18);
  cyl(tavern, goldMat, -1.1, 1.44, -1.85, 0.18, 0.28, 0.18);
  // Chalkboard fish leaderboard on back wall
  block(tavern, dark, 1.8, 2.15, -hd + 0.34, 3.2, 1.55, 0.12);
  block(tavern, light, 1.8, 2.15, -hd + 0.41, 2.8, 1.2, 0.05);
  // Center fish weigh-in table
  block(tavern, warmWood, 2.2, 0.65, -1.5, 1.7, 0.84, 1.1);
  block(tavern, goldMat, 2.2, 1.12, -1.5, 0.72, 0.1, 0.72);
  // 2 round guest tables with stools on right side
  for (const [tx, tz] of [[3.2, 1.3], [-3.3, 1.5]]) {
    cyl(tavern, warmWood, tx, 0.92, tz, 1.15, 0.1, 1.15);
    cyl(tavern, dark, tx, 0.56, tz, 0.2, 0.68, 0.2);
    cyl(tavern, warmGlow, tx, 1.08, tz, 0.18, 0.22, 0.18);
    cyl(tavern, boards, tx - 0.85, 0.48, tz + 0.4, 0.38, 0.38, 0.38);
    cyl(tavern, boards, tx + 0.85, 0.48, tz - 0.4, 0.38, 0.38, 0.38);
  }
  buildBarrel(tavern, -4.4, 0.62, -3.2);

  const keeper = buildCuteAnimalRig(ANIMAL_SKINS[2]);
  keeper.position.set(-2.0, 0.26, -3.05);
  keeper.rotation.y = Math.PI;
  tavern.add(keeper);

  // Removable roofGroup (hides cleanly when walking inside!)
  const roofGroup = new THREE.Group();
  roof(roofGroup, roofMat, 0, H + 1.55, 0, W * 0.9, 2.75, D * 0.92);
  roof(roofGroup, roofAccent, 0, H + 0.38, 0, W * 0.96, 0.56, D * 0.97);
  block(roofGroup, stoneMat, -3.6, H + 1.3, -2.5, 0.98, 2.6, 0.98);
  tavern.add(roofGroup);

  const tx = tavern.position.x, tz = tavern.position.z;
  const tavernColliders = [
    { minX: tx - hw - 0.1, maxX: tx + hw + 0.1, minZ: tz - hd - 0.1, maxZ: tz - hd + 0.38 },
    { minX: tx - hw - 0.1, maxX: tx - hw + 0.38, minZ: tz - hd - 0.1, maxZ: tz + hd + 0.1 },
    { minX: tx + hw - 0.38, maxX: tx + hw + 0.1, minZ: tz - hd - 0.1, maxZ: tz + hd + 0.1 },
    { minX: tx - hw - 0.1, maxX: tx - 1.62, minZ: tz + hd - 0.38, maxZ: tz + hd + 0.1 },
    { minX: tx + 1.62, maxX: tx + hw + 0.1, minZ: tz + hd - 0.38, maxZ: tz + hd + 0.1 },
    { minX: tx - 4.25, maxX: tx + 0.25, minZ: tz - 2.4, maxZ: tz - 1.3 }, // Bar counter
  ];
  tavern.userData.roofGroup = roofGroup;
  tavern.userData.halfW = hw - 0.2;
  tavern.userData.halfD = hd - 0.2;
  tavern.userData.colliders = tavernColliders;
  return tavern;
}

function buildYard(parent, radius) {
  const yard = stand(parent, radius * 0.55, -radius * 0.15);
  const slip = block(yard, boards, 1.25, -0.83, 0.6, 8.2, 0.35, 3.2);
  slip.rotation.z = -0.23;
  block(yard, dark, -1.85, 2.15, -1.2, 0.48, 4.4, 0.48);
  block(yard, dark, 0, 4.14, -1.2, 4.1, 0.38, 0.35);
  block(yard, iron, 1.47, 3.25, -1.2, 0.08, 1.8, 0.08);
  for (let i = 0; i < 5; i++) {
    const x = -1.4 + i * 0.69;
    block(yard, boards, x, 0.94, 0.4, 0.18, 1.1, 2.35 - Math.abs(i - 2) * 0.28);
  }
  for (const z of [-0.6, 1.4]) block(yard, dark, 0, 1.39, z, 3.68, 0.24, 0.16);
  return yard;
}

export function addPortBuildings(parent, island, radius) {
  const shop = buildStore(parent, radius);
  const board = stand(parent, -radius * 0.22, radius * 0.54);
  block(board, boards, -0.92, 1.11, 0, 0.15, 2.25, 0.23);
  block(board, boards, 0.92, 1.11, 0, 0.15, 2.25, 0.23);
  block(board, dark, 0, 1.68, 0.08, 2.1, 1.18, 0.22);
  for (const x of [-0.62, 0, 0.62]) block(board, light, x, 1.68, 0.214, 0.29, 0.46, 0.025);
  if (island.id !== "harbor_0") return { shop, board };
  shop.visible = false;
  board.position.x = -5.6;
  board.position.z = 11.2;
  const workshop = buildFishingWorkshop(parent, radius);
  const tavern = buildTavern(parent);
  const tavernColliders = tavern.userData.colliders || [];
  const tavernZone = {
    group: tavern,
    roofGroup: tavern.userData.roofGroup,
    halfW: tavern.userData.halfW ?? 5.2,
    halfD: tavern.userData.halfD ?? 4.2,
    label: "海边小馆",
    id: "tavern",
    colliders: tavernColliders,
  };
  const landmarks = buildHarborLandmarks(parent, radius);
  return {
    shop: workshop.group,
    board,
    yard: buildYard(parent, radius),
    tavern,
    interiors: [workshop, tavernZone],
    colliders: [...workshop.colliders, ...tavernColliders],
    landmarks,
  };
}

/** Cute stylized 3D cartoon crab: wide domed red shell, raised eyestalks, waving big claws & bent legs! */
function buildCuteCrab() {
  const root = new THREE.Group();
  // Round wide domed carapace + cream underbelly + cute back highlight
  orb(root, crabRed, 0, 0.19, 0, 0.62, 0.3, 0.44);
  orb(root, crabOrange, 0, 0.27, -0.02, 0.42, 0.16, 0.28);
  orb(root, crabBelly, 0, 0.11, 0, 0.48, 0.12, 0.34);

  // Cute raised eyestalks with big white eyes & dark pupils facing -Z
  for (const side of [-1, 1]) {
    const stalk = cyl(root, crabRed, side * 0.13, 0.33, -0.15, 0.055, 0.16, 0.055);
    stalk.rotation.z = -side * 0.22;
    stalk.rotation.x = 0.15;
    orb(root, whiteMat, side * 0.15, 0.41, -0.17, 0.13, 0.13, 0.13);
    orb(root, eyeDark, side * 0.15, 0.41, -0.22, 0.068, 0.068, 0.068);
  }

  // Two big articulated waving pincer claws in front
  const claws = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.26, 0.18, -0.16);
    root.add(pivot);
    const arm = cyl(pivot, crabOrange, side * 0.11, 0.03, -0.1, 0.08, 0.22, 0.08);
    arm.rotation.z = side * 0.95;
    arm.rotation.y = side * 0.45;
    // Big round claw palm + twin pincer tips
    orb(pivot, crabRed, side * 0.2, 0.1, -0.22, 0.22, 0.17, 0.24);
    const topPinch = cone(pivot, crabOrange, side * 0.18, 0.16, -0.35, 0.085, 0.16, 0.085);
    topPinch.rotation.x = -Math.PI * 0.42;
    topPinch.rotation.z = side * 0.22;
    const botPinch = cone(pivot, crabOrange, side * 0.23, 0.05, -0.33, 0.075, 0.14, 0.075);
    botPinch.rotation.x = -Math.PI * 0.56;
    botPinch.rotation.z = -side * 0.15;
    return pivot;
  });

  // 3 pairs of jointed crab walking legs (knee bent outward & downward)
  const limbs = [];
  for (const side of [-1, 1]) {
    for (const [idx, zOff] of [[-0.08], [0.02], [0.12]].entries()) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.26, 0.15, zOff[0]);
      root.add(hip);
      const upper = cyl(hip, crabOrange, side * 0.11, 0.03, 0, 0.055, 0.22, 0.055);
      upper.rotation.z = side * 1.15;
      const lower = cone(hip, crabRed, side * 0.22, -0.07, 0, 0.05, 0.22, 0.05);
      lower.rotation.z = side * 2.85;
      hip.rotation.y = side * (idx - 1) * 0.24;
      limbs.push(hip);
    }
  }
  return { root, crab: true, claws, limbs };
}

/** Cute stylized 3D cartoon shrimp: arched segmented pink body, fan tail, big dark eyes & long whiskers! */
function buildCuteShrimp() {
  const root = new THREE.Group();
  // Head carapace + tiny pointed rostrum (front is -Z)
  orb(root, shrimpPink, 0, 0.18, -0.22, 0.25, 0.22, 0.34);
  const rostrum = cone(root, shrimpTail, 0, 0.21, -0.42, 0.06, 0.16, 0.06);
  rostrum.rotation.x = -Math.PI * 0.46;

  // Big glossy cute shrimp eyes
  for (const side of [-1, 1]) {
    orb(root, eyeDark, side * 0.1, 0.23, -0.33, 0.08, 0.08, 0.08);
    orb(root, whiteMat, side * 0.11, 0.25, -0.36, 0.028, 0.028, 0.028);
  }

  // Long graceful swept-back shrimp antennae (whiskers)
  for (const side of [-1, 1]) {
    const ant = cyl(root, shrimpStripe, side * 0.18, 0.25, -0.18, 0.018, 0.62, 0.018);
    ant.rotation.x = Math.PI * 0.44;
    ant.rotation.z = -side * 0.45;
  }

  // 4 arched, tapering segmented body rings with cute pink-orange stripes
  const segs = [
    { y: 0.22, z: -0.03, sx: 0.23, sy: 0.21, sz: 0.22, mat: shrimpStripe },
    { y: 0.23, z: 0.14, sx: 0.2, sy: 0.19, sz: 0.2, mat: shrimpPink },
    { y: 0.19, z: 0.29, sx: 0.16, sy: 0.15, sz: 0.18, mat: shrimpStripe },
    { y: 0.13, z: 0.41, sx: 0.12, sy: 0.11, sz: 0.15, mat: shrimpPink },
  ];
  for (const s of segs) orb(root, s.mat, 0, s.y, s.z, s.sx, s.sy, s.sz);

  // 3-blade fan tail fin at the back (+Z)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.11, 0.48);
  root.add(tailPivot);
  for (const angle of [-0.45, 0, 0.45]) {
    const fin = orb(tailPivot, shrimpTail, Math.sin(angle) * 0.09, -0.02, 0.09, 0.09, 0.035, 0.2);
    fin.rotation.y = angle;
    fin.rotation.x = -0.25;
  }

  // Tiny paddling legs underneath
  const limbs = [];
  for (const side of [-1, 1]) {
    for (const zOff of [-0.14, -0.02, 0.1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.09, 0.11, zOff);
      root.add(leg);
      const tip = cyl(leg, shrimpTail, side * 0.04, -0.05, 0, 0.028, 0.13, 0.028);
      tip.rotation.z = side * 0.55;
      limbs.push(leg);
    }
  }
  return { root, crab: false, claws: [tailPivot], limbs };
}

export class PortFauna {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.gulls = Array.from({ length: 4 }, () => {
      const root = new THREE.Group();
      this.group.add(root);
      orb(root, whiteMat, 0, 0, 0, 0.36, 0.28, 0.82);
      cone(root, light, 0, 0.02, -0.5, 0.12, 0.26, 0.12).rotation.x = -Math.PI / 2;
      const wings = [-1, 1].map((side) => {
        const hinge = new THREE.Group();
        root.add(hinge);
        block(hinge, whiteMat, side * 0.48, 0, 0, 0.95, 0.068, 0.32);
        block(hinge, slateMat, side * 0.97, 0.04, 0.08, 0.37, 0.063, 0.24).rotation.y = side * 0.5;
        return hinge;
      });
      return { root, wings };
    });

    this.crawlers = Array.from({ length: 11 }, (_, i) => {
      const item = i < 6 ? buildCuteCrab() : buildCuteShrimp();
      this.group.add(item.root);
      return item;
    });
  }

  update(island, t, x, z, rise) {
    this.group.visible = Boolean(island);
    if (!island) return;
    const centerZ = island.z + (island.islandOffsetZ ?? -25);
    const radius = island.islandR ?? 15;
    this.gulls.forEach(({ root, wings }, i) => {
      const a = i * 1.67 + t * (0.33 - i * 0.035);
      const r = radius + 9 + i * 3.4;
      root.position.set(
        island.x + Math.cos(a) * r,
        rise + 8.2 + i * 1.65 + Math.sin(t * 1.8 + i) * 0.45,
        centerZ + Math.sin(a) * r
      );
      root.rotation.y = -a + Math.PI;
      wings.forEach((wing, j) => {
        wing.rotation.z = Math.sin(t * 9 + i) * 0.58 * (j ? 1 : -1);
      });
    });

    // Skip shore-critter animation when player is far offshore
    const nearShore = Math.hypot(island.x - x, centerZ - z) < radius + 36;
    this.crawlers.forEach(({ root, crab, claws, limbs }, i) => {
      root.visible = nearShore;
      if (!nearShore) return;
      const a = i * 2.399 + Math.sin(t * 0.42 + i) * 0.18;
      const r = radius - (crab ? 1.55 : 0.42) + Math.sin(t * 0.85 + i) * 0.22;
      root.position.set(island.x + Math.cos(a) * r, rise + (crab ? 1.5 : 1.44), centerZ + Math.sin(a) * r);
      const near = Math.hypot(root.position.x - x, root.position.z - z) < 4.5;
      if (near) {
        root.position.x += Math.cos(a) * 0.65;
        root.position.z += Math.sin(a) * 0.65;
      }
      root.rotation.y = -a + (crab ? 0 : Math.PI * 0.5);
      const speed = near ? 20 : 10;
      limbs.forEach((limb, j) => {
        limb.rotation.y = Math.sin(t * speed + j * 1.1) * 0.36;
      });
      if (crab) {
        claws.forEach((claw, j) => {
          claw.rotation.x = Math.sin(t * (near ? 12 : 4.2) + j + i) * 0.28 + (near ? 0.25 : 0);
        });
      } else if (claws[0]) {
        claws[0].rotation.x = Math.sin(t * (near ? 18 : 7.5) + i) * 0.32;
      }
    });
  }
}
