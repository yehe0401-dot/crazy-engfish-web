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
  const ws = stand(parent, Math.min(13.5, radius * 0.44), 6.2);
  // Open-front walk-in timber cabin (floor + back/side walls + doorway frame)
  block(ws, boards, 0, 0.08, 0, 6.2, 0.16, 5.4);
  block(ws, stoneMat, 0, 0.34, -2.55, 6.2, 0.56, 0.3);
  block(ws, plasterMat, 0, 1.68, -2.55, 6.0, 2.15, 0.24);
  for (const sx of [-2.95, 2.95]) {
    block(ws, plasterMat, sx, 1.45, -0.1, 0.24, 2.65, 5.1);
    block(ws, dark, sx, 1.45, 2.45, 0.22, 2.7, 0.22);
  }
  // Front wall flanks leaving wide 2.6m walk-in doorway
  for (const sx of [-2.12, 2.12]) {
    block(ws, plasterMat, sx, 1.42, 2.45, 1.52, 2.6, 0.22);
  }
  block(ws, dark, 0, 2.58, 2.45, 6.1, 0.24, 0.26);
  // Signboard above workshop door
  block(ws, dark, 0, 3.02, 2.56, 2.6, 0.52, 0.14);
  block(ws, goldMat, 0, 3.02, 2.64, 2.38, 0.38, 0.06);

  // Interior placeholder displays: workbench, 4 wall-mounted fishing rods, 3 line spools, clerk NPC
  block(ws, warmWood, 0, 0.52, -1.35, 3.8, 0.86, 0.82);
  block(ws, dark, 0, 0.98, -1.35, 3.96, 0.1, 0.92);
  for (let i = 0; i < 4; i++) {
    const rx = -1.65 + i * 1.1;
    const rod = cyl(ws, i % 2 === 0 ? goldMat : warmWood, rx, 1.62, -2.35, 0.05, 1.85, 0.05);
    rod.rotation.z = 0.08 * (i - 1.5);
  }
  for (let i = 0; i < 3; i++) {
    cyl(ws, i === 1 ? awningRed : goldMat, -0.95 + i * 0.95, 1.15, -1.35, 0.22, 0.24, 0.22);
  }
  const clerk = buildCuteAnimalRig(ANIMAL_SKINS[1]);
  clerk.position.set(0, 0.16, -2.02);
  clerk.rotation.y = Math.PI;
  ws.add(clerk);

  // Removable roofGroup (fades/hides seamlessly when player enters workshop)
  const roofGroup = new THREE.Group();
  roof(roofGroup, roofMat, 0, 3.72, -0.05, 5.4, 2.1, 4.8);
  roof(roofGroup, roofAccent, 0, 3.36, -0.05, 5.6, 0.45, 5.0);
  ws.add(roofGroup);

  const wx = ws.position.x, wz = ws.position.z;
  const colliders = [
    // Back wall
    { minX: wx - 3.15, maxX: wx + 3.15, minZ: wz - 2.75, maxZ: wz - 2.35 },
    // Left & right walls
    { minX: wx - 3.15, maxX: wx - 2.75, minZ: wz - 2.75, maxZ: wz + 2.65 },
    { minX: wx + 2.75, maxX: wx + 3.15, minZ: wz - 2.75, maxZ: wz + 2.65 },
    // Front wall flanks (leaving 2.6m wide center doorway at wx-1.3 .. wx+1.3)
    { minX: wx - 3.15, maxX: wx - 1.32, minZ: wz + 2.28, maxZ: wz + 2.65 },
    { minX: wx + 1.32, maxX: wx + 3.15, minZ: wz + 2.28, maxZ: wz + 2.65 },
    // Interior workbench counter
    { minX: wx - 1.98, maxX: wx + 1.98, minZ: wz - 1.82, maxZ: wz - 0.88 },
  ];
  return { group: ws, roofGroup, halfW: 3.1, halfD: 2.8, label: "钓鱼工坊", id: "workshop", colliders };
}

function buildHarborLandmarks(parent, radius) {
  // 1. Back Pier Duel Stage (north/back shore behind Tavern: 2 marked PK angling spots)
  const backPier = stand(parent, -10.5, -(radius - 0.5));
  block(backPier, boards, 0, -0.25, -2.2, 8.2, 0.34, 6.4);
  for (const px of [-3.6, 0, 3.6]) {
    cyl(backPier, dark, px, -1.6, -4.8, 0.28, 3.0, 0.28);
    cyl(backPier, dark, px, -1.6, 0.4, 0.28, 3.0, 0.28);
  }
  // 2 side-by-side duel spots + duel post
  for (const sx of [-2.1, 2.1]) {
    block(backPier, goldMat, sx, -0.05, -3.5, 1.75, 0.06, 1.75);
    block(backPier, warmWood, sx, -0.04, -3.5, 1.48, 0.07, 1.48);
  }
  block(backPier, dark, 0, 0.9, -4.9, 0.16, 2.0, 0.16);
  block(backPier, awningRed, 0, 1.65, -4.9, 1.5, 0.55, 0.1);

  // 2. Fixed Boarding Ramp (right beside front harbor pier for M4 NPC boat boarding)
  const boardingRamp = stand(parent, 7.2, radius + 1.8);
  block(boardingRamp, warmWood, 0, -0.32, 0, 4.6, 0.32, 5.6);
  block(boardingRamp, goldMat, 0, -0.14, 2.65, 4.6, 0.14, 0.26);
  for (const px of [-2.0, 2.0]) {
    cyl(boardingRamp, dark, px, -1.65, 2.3, 0.24, 3.0, 0.24);
    block(boardingRamp, goldMat, px, 0.45, 2.3, 0.22, 0.9, 0.22);
  }

  // 3. Sand Slope & Starter Quarry Reef (east/southeast shore: visible from plaza & water!)
  const sandSlope = stand(parent, 17.5, 16.5);
  const rampMesh = block(sandSlope, awningCream, 0, -0.95, 2.2, 6.2, 0.45, 7.5);
  rampMesh.rotation.x = 0.24;
  // Starter quarry rocks right beside sand slope
  const quarryReef = stand(parent, 21.8, 12.2);
  orb(quarryReef, stoneMat, 0, 0.45, 0, 2.6, 1.8, 2.2);
  orb(quarryReef, stoneMat, 1.6, 0.1, 1.1, 1.6, 1.2, 1.5);
  orb(quarryReef, iron, -0.8, 0.9, -0.5, 0.85, 0.75, 0.85);

  // 4. First pair of Channel Buoys outside harbor mouth (escort / departure reference)
  const buoys = new THREE.Group();
  for (const [bx, colMat] of [[-7.8, awningRed], [7.8, leafMat]]) {
    const b = new THREE.Group();
    b.position.set(bx, 0.35, radius + 16.5);
    cyl(b, colMat, 0, 0.55, 0, 0.72, 1.35, 0.72);
    orb(b, warmGlow, 0, 1.42, 0, 0.36, 0.36, 0.36);
    buoys.add(b);
  }
  parent.add(buoys);

  // 5. Dynamic Pier Upgrade Props (Stone Pillar + Wood Railing) & Dockside Fish Vault Crate + 2 Floating Drift Logs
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

  const fishVaultBox = stand(parent, -4.6, radius - 0.8);
  block(fishVaultBox, warmWood, 0, 0.48, 0, 1.9, 0.96, 1.25);
  block(fishVaultBox, goldMat, 0, 1.0, 0, 1.98, 0.14, 1.32);
  block(fishVaultBox, iron, 0, 0.56, 0.65, 0.34, 0.26, 0.08);

  const driftLogs = [];
  for (const [lx, lz] of [[15.5, radius + 5.5], [22.0, radius + 11.5]]) {
    const log = new THREE.Group();
    log.position.set(lx, 0.12, lz);
    const trunk = cyl(log, warmWood, 0, 0, 0, 0.42, 2.2, 0.42);
    trunk.rotation.z = Math.PI / 2;
    orb(log, warmGlow, 0, 0.52, 0, 0.36, 0.36, 0.36);
    log.visible = false;
    parent.add(log);
    driftLogs.push({ mesh: log, collected: false });
  }

  return { backPier, boardingRamp, sandSlope, quarryReef, buoys, pierStonePillar, pierWoodRail, fishVaultBox, driftLogs };
}

function buildTavern(parent) {
  const tavern = stand(parent, -12.0, 5.0);

  block(tavern, stoneMat, 0, 0.32, -1.35, 5.8, 0.64, 3.85);
  block(tavern, plasterMat, 0, 1.72, -1.35, 5.45, 2.28, 3.55);
  block(tavern, brick, 0, 1.56, -1.35, 5.52, 0.26, 3.62);

  for (const x of [-2.72, -0.95, 0.95, 2.72]) {
    block(tavern, dark, x, 1.72, 0.42, 0.2, 2.36, 0.2);
    block(tavern, dark, x, 1.72, -3.12, 0.2, 2.36, 0.2);
  }
  block(tavern, dark, 0, 2.86, 0.44, 5.68, 0.2, 0.22);
  block(tavern, dark, 0, 0.66, 0.44, 5.68, 0.18, 0.2);

  // Group tavern roof so walking inside seamlessly reveals interior weigh-in table & chalkboard!
  const roofGroup = new THREE.Group();
  roof(roofGroup, roofMat, 0, 3.92, -1.35, 4.75, 2.25, 3.45);
  roof(roofGroup, roofAccent, 0, 3.56, -1.35, 4.95, 0.55, 3.65);
  block(roofGroup, goldMat, 0, 5.02, -1.35, 0.24, 0.34, 0.24);
  orb(roofGroup, light, 0, 5.26, -1.35, 0.26, 0.26, 0.26);
  block(roofGroup, plasterMat, 0, 3.48, 0.08, 1.28, 0.85, 0.92);
  roof(roofGroup, roofMat, 0, 4.18, 0.12, 1.18, 0.68, 0.96);
  block(roofGroup, dark, 0, 3.48, 0.55, 0.8, 0.56, 0.1);
  block(roofGroup, warmGlow, 0, 3.48, 0.58, 0.64, 0.42, 0.08);
  block(roofGroup, dark, 0, 3.48, 0.62, 0.07, 0.44, 0.05);
  block(roofGroup, dark, 0, 3.48, 0.62, 0.66, 0.07, 0.05);
  tavern.add(roofGroup);
  // Interior fish weigh-in scale & chalkboard leaderboard placeholder
  block(tavern, dark, -1.5, 1.65, -2.85, 1.75, 1.05, 0.1);
  block(tavern, goldMat, 0.9, 1.08, -1.5, 0.58, 0.1, 0.58);
  tavern.userData.roofGroup = roofGroup;

  block(tavern, stoneMat, 2.35, 3.15, -2.35, 0.88, 3.95, 0.88);
  block(tavern, dark, 2.35, 5.18, -2.35, 1.06, 0.18, 1.06);
  orb(tavern, awningCream, 2.35, 5.56, -2.35, 0.42, 0.32, 0.42);
  orb(tavern, awningCream, 2.52, 5.95, -2.42, 0.56, 0.38, 0.56);

  for (const x of [-1.82, 1.82]) {
    block(tavern, dark, x, 1.82, 0.45, 0.94, 0.98, 0.16);
    block(tavern, light, x, 1.82, 0.49, 0.74, 0.78, 0.12);
    block(tavern, dark, x, 1.82, 0.55, 0.07, 0.8, 0.06);
    block(tavern, dark, x, 1.82, 0.55, 0.76, 0.07, 0.06);
    buildFlowerBox(tavern, x, 1.18, 0.58);
  }

  block(tavern, boards, 0, 0.16, 1.62, 6.2, 0.32, 2.75);
  block(tavern, warmWood, 0, 0.08, 3.16, 2.4, 0.16, 0.48);
  for (const x of [-2.95, -1.4, 1.4, 2.95]) {
    block(tavern, dark, x, 1.42, 2.86, 0.18, 2.45, 0.18);
  }
  block(tavern, dark, -2.18, 0.88, 2.86, 1.65, 0.12, 0.12);
  block(tavern, dark, 2.18, 0.88, 2.86, 1.65, 0.12, 0.12);
  for (const x of [-2.95, 2.95]) block(tavern, dark, x, 0.88, 1.68, 0.12, 0.12, 2.4);

  for (let i = 0; i < 6; i++) {
    const seg = block(tavern, i % 2 === 0 ? awningRed : awningCream, -2.5 + i * 1.0, 2.66, 1.68, 0.98, 0.14, 2.68);
    seg.rotation.x = 0.14;
  }
  block(tavern, goldMat, 0, 2.46, 2.98, 6.08, 0.12, 0.12);

  block(tavern, dark, 0, 2.86, 2.98, 2.7, 0.62, 0.18);
  block(tavern, goldMat, 0, 2.86, 3.04, 2.48, 0.46, 0.09);
  block(tavern, dark, 0, 2.86, 3.09, 2.28, 0.34, 0.05);
  block(tavern, warmGlow, 0, 2.86, 3.12, 1.32, 0.14, 0.04);
  for (const x of [-0.92, 0.92]) orb(tavern, goldMat, x, 2.86, 3.12, 0.16, 0.16, 0.08);

  buildLantern(tavern, -1.4, 2.18, 2.86);
  buildLantern(tavern, 1.4, 2.18, 2.86);
  buildLantern(tavern, -2.95, 2.18, 2.86);
  buildLantern(tavern, 2.95, 2.18, 2.86);

  block(tavern, warmWood, 0, 0.68, 0.96, 3.6, 0.92, 0.62);
  block(tavern, dark, 0, 1.18, 0.96, 3.76, 0.11, 0.72);
  cyl(tavern, goldMat, -0.95, 1.34, 0.96, 0.14, 0.22, 0.14);
  cyl(tavern, goldMat, 1.05, 1.34, 0.96, 0.14, 0.22, 0.14);

  buildBarrel(tavern, -2.35, 0.68, 1.15);
  buildBarrel(tavern, -2.52, 0.68, 1.78);
  cyl(tavern, warmWood, 2.18, 0.84, 2.02, 0.88, 0.1, 0.88);
  cyl(tavern, dark, 2.18, 0.56, 2.02, 0.18, 0.52, 0.18);
  cyl(tavern, warmGlow, 2.18, 1.02, 2.02, 0.18, 0.24, 0.18);
  cyl(tavern, boards, 1.62, 0.46, 2.38, 0.34, 0.32, 0.34);
  cyl(tavern, boards, 2.68, 0.46, 1.72, 0.34, 0.32, 0.34);

  const keeper = buildCuteAnimalRig(ANIMAL_SKINS[2]);
  keeper.position.set(0, 0.32, 1.42);
  keeper.rotation.y = Math.PI;
  tavern.add(keeper);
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
  const tx = tavern.position.x, tz = tavern.position.z;
  const tavernColliders = [
    // Tavern back & side walls (front porch + doorway at tz+0.4..tz+3.0 stays open for entry!)
    { minX: tx - 3.05, maxX: tx + 3.05, minZ: tz - 3.35, maxZ: tz - 2.9 },
    { minX: tx - 3.05, maxX: tx - 2.65, minZ: tz - 3.35, maxZ: tz + 2.95 },
    { minX: tx + 2.65, maxX: tx + 3.05, minZ: tz - 3.35, maxZ: tz + 2.95 },
    // Front railing flanks leaving wide center entrance (tx-1.35 .. tx+1.35)
    { minX: tx - 3.05, maxX: tx - 1.38, minZ: tz + 2.68, maxZ: tz + 3.05 },
    { minX: tx + 1.38, maxX: tx + 3.05, minZ: tz + 2.68, maxZ: tz + 3.05 },
    // Interior bar counter
    { minX: tx - 1.88, maxX: tx + 1.88, minZ: tz + 0.6, maxZ: tz + 1.32 },
  ];
  const tavernZone = { group: tavern, roofGroup: tavern.userData.roofGroup, halfW: 3.2, halfD: 3.1, label: "海边小馆", id: "tavern", colliders: tavernColliders };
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
