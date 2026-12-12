import * as THREE from "three";
import {
  L1_Y,
  SUNLIGHT_BLANK_FLAT_MODE,
  SUNLIGHT_LANDMARKS,
  sampleSunlightCoastRadius,
  sampleSunlightTerrainHeight,
} from "./sunlightTerrainV2.js";
import { ANIMAL_SKINS, buildCuteAnimalRig } from "../player/playerController.js";
import { createSunlightTeahouse, createFishingShop, createSunlightLighthouse, createSummitPavilion, createLeapingFishFountain, registerBuildingFromRoot } from "./sunlightBuildingsV2.js";
import { buildingColliders, BuildingPartType } from "../systems/buildingColliderRegistry.js";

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

function buildHarborLandmarks(parent, radius) {
  // Walkways now rendered as curved stone roads in sunlightTerrainV2.js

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

  // 3. Natural Southeast Beach Slope Anchor & Starter Quarry Reef (grounded on Sunlight Island V4 continuous shore!)
  const sandSlope = new THREE.Group();
  sandSlope.position.set(24.4, sampleSunlightTerrainHeight(24.4, 20.4).y, 20.4);
  parent.add(sandSlope);
  const qr = SUNLIGHT_LANDMARKS.quarryReef;
  const qrY = sampleSunlightTerrainHeight(qr.x, qr.z).y;
  const quarryReef = new THREE.Group();
  quarryReef.position.set(qr.x, qrY, qr.z);
  parent.add(quarryReef);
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

  const fishVaultBox = new THREE.Group();
  fishVaultBox.name = "sunlight_crate_fish_vault";
  fishVaultBox.userData.qaEntity = {
    stableEntityId: "sunlight_crate_fish_vault",
    semanticType: "CRATE",
    sourceFactory: "portLife.buildSunlightPort",
    colliderRegistered: true,
  };
  fishVaultBox.position.set(-5.6, 1.32, 41.0); parent.add(fishVaultBox);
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

function buildYard(parent, radius, islandId = null) {
  let yard;
  if (islandId === "harbor_0") {
    const yl = SUNLIGHT_LANDMARKS.yard;
    const yy = sampleSunlightTerrainHeight(yl.x, yl.z).y;
    yard = new THREE.Group();
    yard.position.set(yl.x, yy, yl.z);
    yard.rotation.y = yl.rotY;
    parent.add(yard);
  } else {
    yard = stand(parent, radius * 0.55, -radius * 0.15);
  }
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
  if (island.id === "harbor_0" && SUNLIGHT_BLANK_FLAT_MODE) {
    const emptyShop = new THREE.Group();
    const emptyBoard = new THREE.Group();
    emptyShop.visible = false;
    emptyBoard.visible = false;
    return {
      shop: emptyShop,
      board: emptyBoard,
      yard: null,
      tavern: null,
      interiors: [],
      colliders: [],
      landmarks: null,
      v2Props: null,
    };
  }
  const shop = buildStore(parent, radius);
  const board = stand(parent, -radius * 0.22, radius * 0.54);
  block(board, boards, -0.92, 1.11, 0, 0.15, 2.25, 0.23);
  block(board, boards, 0.92, 1.11, 0, 0.15, 2.25, 0.23);
  block(board, dark, 0, 1.68, 0.08, 2.1, 1.18, 0.22);
  for (const x of [-0.62, 0, 0.62]) block(board, light, x, 1.68, 0.214, 0.29, 0.46, 0.025);
  if (island.id !== "harbor_0") {
    parent.updateMatrixWorld?.(true);
    buildingColliders.registerSolidBox(shop, parent, { id: `${island.id}_shop`, buildingId: island.id, type: BuildingPartType.WALL });
    return { shop, board };
  }
  shop.visible = false;
  const nb = SUNLIGHT_LANDMARKS.noticeBoard;
  board.position.set(nb.x, sampleSunlightTerrainHeight(nb.x, nb.z).y, nb.z);
  board.visible = false;

  // A02 渔具商店 (Tier 1 Low Seaside East Terrace, 100% hollow interior + OBB colliders)
  const wsL = SUNLIGHT_LANDMARKS.workshop;
  const wsY = sampleSunlightTerrainHeight(wsL.x, wsL.z).y;
  const ws = createFishingShop();
  ws.group.position.set(wsL.x, wsY, wsL.z);
  ws.group.rotation.y = wsL.rotY;
  parent.add(ws.group);
  registerBuildingFromRoot(ws.group, { id: 'workshop', label: ws.label, interiorBounds: ws.interiorBounds });
  const wsX = wsL.x, wsZ = wsL.z, wsHw = 5.1, wsHd = 4.1, wsRot = wsL.rotY;
  ws.colliders = [
    { ox: wsX, oz: wsZ, rotY: wsRot, minY: wsY - 0.6, maxY: wsY + 4.7, minX: -wsHw, maxX: wsHw, minZ: -wsHd, maxZ: -wsHd + 0.38 },
    { ox: wsX, oz: wsZ, rotY: wsRot, minY: wsY - 0.6, maxY: wsY + 4.7, minX: -wsHw, maxX: -wsHw + 0.38, minZ: -wsHd, maxZ: wsHd },
    { ox: wsX, oz: wsZ, rotY: wsRot, minY: wsY - 0.6, maxY: wsY + 4.7, minX: wsHw - 0.38, maxX: wsHw, minZ: -wsHd, maxZ: wsHd },
    { ox: wsX, oz: wsZ, rotY: wsRot, minY: wsY - 0.6, maxY: wsY + 4.7, minX: -wsHw, maxX: -1.62, minZ: wsHd - 0.38, maxZ: wsHd },
    { ox: wsX, oz: wsZ, rotY: wsRot, minY: wsY - 0.6, maxY: wsY + 4.7, minX: 1.62, maxX: wsHw, minZ: wsHd - 0.38, maxZ: wsHd },
    { ox: wsX, oz: wsZ, rotY: wsRot, minY: wsY - 0.6, maxY: wsY + 2.7, minX: -2.6, maxX: 2.6, minZ: -2.2, maxZ: -1.1 },
  ];

  // A01 阳光茶馆 (Tier 2 Elevated Mid-Hillside West Terrace, +1.9m higher than Workshop, 100% hollow interior!)
  const thL = SUNLIGHT_LANDMARKS.teahouse;
  const thY = sampleSunlightTerrainHeight(thL.x, thL.z).y;
  const th = createSunlightTeahouse();
  th.group.position.set(thL.x, thY, thL.z);
  th.group.rotation.y = thL.rotY;
  parent.add(th.group);
  registerBuildingFromRoot(th.group, { id: 'tavern', label: th.label, interiorBounds: th.interiorBounds });
  const thX = thL.x, thZ = thL.z, thHw = 5.3, thHd = 4.2, thRot = thL.rotY;
  th.colliders = [
    { ox: thX, oz: thZ, rotY: thRot, minY: thY - 0.6, maxY: thY + 4.7, minX: -thHw, maxX: thHw, minZ: -thHd, maxZ: -thHd + 0.38 },
    { ox: thX, oz: thZ, rotY: thRot, minY: thY - 0.6, maxY: thY + 4.7, minX: -thHw, maxX: -thHw + 0.38, minZ: -thHd, maxZ: thHd },
    { ox: thX, oz: thZ, rotY: thRot, minY: thY - 0.6, maxY: thY + 4.7, minX: thHw - 0.38, maxX: thHw, minZ: -thHd, maxZ: thHd },
    { ox: thX, oz: thZ, rotY: thRot, minY: thY - 0.6, maxY: thY + 4.7, minX: -thHw, maxX: -1.62, minZ: thHd - 0.38, maxZ: thHd },
    { ox: thX, oz: thZ, rotY: thRot, minY: thY - 0.6, maxY: thY + 4.7, minX: 1.62, maxX: thHw, minZ: thHd - 0.38, maxZ: thHd },
    { ox: thX, oz: thZ, rotY: thRot, minY: thY - 0.6, maxY: thY + 2.7, minX: -4.1, maxX: 0.5, minZ: -2.35, maxZ: -1.25 },
  ];

  // A05 鱼跃喷泉 (Off-Center Asymmetric Sunlit Coastal Plaza!)
  const ftL = SUNLIGHT_LANDMARKS.fountain;
  const ftY = sampleSunlightTerrainHeight(ftL.x, ftL.z).y;
  const fountain = createLeapingFishFountain();
  fountain.position.set(ftL.x, ftY, ftL.z);
  fountain.scale.setScalar(1.12);
  parent.add(fountain);
  buildingColliders.registerSolidBox(fountain, parent, { id: 'sunlight_fountain', buildingId: 'sunlight_fountain', type: BuildingPartType.WALL });
  const fountainCollider = { ox: ftL.x, oz: ftL.z, r: 3.15, minY: ftY - 0.6, maxY: ftY + 3.8 };

  // A03 阳光灯塔 (Tier 3 Highest Northwest Sea-Cliff Crown, y = 9.20m!)
  const lhL = SUNLIGHT_LANDMARKS.lighthouse;
  const lhY = sampleSunlightTerrainHeight(lhL.x, lhL.z).y;
  const lighthouse = createSunlightLighthouse();
  lighthouse.position.set(lhL.x, lhY, lhL.z);
  lighthouse.rotation.y = lhL.rotY;
  parent.add(lighthouse);
  buildingColliders.registerSolidBox(lighthouse.children[0] || lighthouse, lighthouse, { id: 'sunlight_lighthouse', buildingId: 'sunlight_lighthouse', type: BuildingPartType.WALL });
  const lighthouseCollider = { ox: lhL.x, oz: lhL.z, r: 2.95, minY: lhY - 0.6, maxY: lhY + 17.5 };

  // A04 山顶观景亭 (Tier 3 Northeast Coastal Cliff Spur, y = 7.50m, rotated diagonally toward bay!)
  const pvL = SUNLIGHT_LANDMARKS.pavilion;
  const pvY = sampleSunlightTerrainHeight(pvL.x, pvL.z).y;
  const pavilion = createSummitPavilion();
  pavilion.position.set(pvL.x, pvY, pvL.z);
  pavilion.rotation.y = pvL.rotY;
  parent.add(pavilion);
  registerBuildingFromRoot(pavilion, { id: 'sunlight_pavilion', label: '山顶观景亭' });
  const pavColliders = [
    { ox: pvL.x, oz: pvL.z, rotY: pvL.rotY, minY: pvY - 0.6, maxY: pvY + 5.2, minX: -3.0, maxX: 3.0, minZ: -3.1, maxZ: -2.5 },
    { ox: pvL.x, oz: pvL.z, rotY: pvL.rotY, minY: pvY - 0.6, maxY: pvY + 5.2, minX: -3.1, maxX: -2.5, minZ: -2.8, maxZ: 2.2 },
    { ox: pvL.x, oz: pvL.z, rotY: pvL.rotY, minY: pvY - 0.6, maxY: pvY + 5.2, minX: 2.5, maxX: 3.1, minZ: -2.8, maxZ: 2.2 },
  ];

  const landmarks = buildHarborLandmarks(parent, radius);
  return {
    shop: ws.group,
    board,
    yard: buildYard(parent, radius, island.id),
    tavern: th.group,
    interiors: [ws, th],
    colliders: [...ws.colliders, ...th.colliders, fountainCollider, lighthouseCollider, ...pavColliders],
    landmarks,
    v2Props: { fountain, lighthouse, pavilion, occluderRoots: [ws.group, th.group, lighthouse] },
  };
}

/** Cute stylized 3D cartoon crab: wide domed red shell, raised eyestalks, waving big claws & bent legs! */
export function buildCuteCrab() {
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
      item.id = item.crab ? `crab_${i}` : `shrimp_${i - 6}`;
      item.scurryTimer = 0;
      item.scurryDirX = 0;
      item.scurryDirZ = 0;
      item.scurryOffX = 0;
      item.scurryOffZ = 0;
      this.group.add(item.root);
      return item;
    });
  }

  /** Finds nearest visible interactive beach crab within `maxDist` meters of (x, z). */
  getNearestInteractiveCrab(x, z, maxDist = 2.6) {
    if (!this.group.visible) return null;
    let best = null;
    let bestD = maxDist;
    for (const item of this.crawlers) {
      if (!item.crab || !item.root.visible) continue;
      const d = Math.hypot(item.root.position.x - x, item.root.position.z - z);
      if (d < bestD) {
        bestD = d;
        best = { item, dist: d, x: item.root.position.x, z: item.root.position.z };
      }
    }
    return best;
  }

  /** Triggers a lively sideways burst scurry away from the player after B-key interaction. */
  scareCrab(crabItem, fromX, fromZ) {
    if (!crabItem || !crabItem.crab) return false;
    const dx = crabItem.root.position.x - fromX;
    const dz = crabItem.root.position.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    crabItem.scurryDirX = dx / len;
    crabItem.scurryDirZ = dz / len;
    crabItem.scurryTimer = 3.2;
    return true;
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

    // Skip shore-critter animation when player is far offshore or Sunlight Island is in blank flat mode
    const nearShore = Math.hypot(island.x - x, centerZ - z) < radius + 36;
    const isSunlight = island.id === "harbor_0";
    if (isSunlight && SUNLIGHT_BLANK_FLAT_MODE) {
      this.crawlers.forEach((item) => { item.root.visible = false; });
      return;
    }
    this.crawlers.forEach((item, i) => {
      const { root, crab, claws, limbs } = item;
      root.visible = nearShore;
      if (!nearShore) return;

      // Crabs stay strictly on the sandy beach ring; shrimp stay along the wet intertidal edge
      let a;
      let r;
      let groundY;
      if (isSunlight) {
        // Keep crabs strictly on curved golden southwest & southeast crescent beaches away from pier & cliffs!
        const baseAngles = crab
          ? [0.42, 0.72, 1.02, 2.10, 2.38, 2.68]
          : [0.32, 0.88, 2.20, 2.58, 2.85];
        const idx = crab ? i : (i - 6);
        const baseA = baseAngles[idx % baseAngles.length];
        a = baseA + Math.sin(t * 0.38 + i * 1.3) * 0.16;
        const shoreR = sampleSunlightCoastRadius(a);
        r = crab
          ? Math.max(26.0, shoreR - 4.2 + Math.sin(t * 0.52 + i) * 0.9)
          : Math.max(28.0, shoreR - 1.1 + Math.sin(t * 0.72 + i) * 0.35);
        const cx = Math.cos(a) * r;
        const cz = Math.sin(a) * r;
        const h = sampleSunlightTerrainHeight(cx, cz);
        groundY = h.valid ? h.y + 0.04 : (crab ? L1_Y + 0.04 : L1_Y * 0.55);
      } else {
        a = i * 2.399 + Math.sin(t * 0.42 + i) * 0.20;
        r = Math.max(2.5, radius - (crab ? 1.85 : 0.55) + Math.sin(t * 0.75 + i) * 0.25);
        groundY = rise + (crab ? 1.5 : 1.44);
      }

      let nx = island.x + Math.cos(a) * r;
      let nz = centerZ + Math.sin(a) * r;
      const dtApprox = 1 / 60;
      if (crab && item.scurryTimer > 0) {
        item.scurryTimer = Math.max(0, item.scurryTimer - dtApprox);
        // Fast initial sideways dart away from player, then smoothly ease back to beach patrol
        const burst = item.scurryTimer > 2.2 ? 9.5 : 3.2;
        item.scurryOffX = Math.max(-6.5, Math.min(6.5, item.scurryOffX + item.scurryDirX * burst * dtApprox));
        item.scurryOffZ = Math.max(-6.5, Math.min(6.5, item.scurryOffZ + item.scurryDirZ * burst * dtApprox));
      } else if (crab && (Math.abs(item.scurryOffX) > 0.01 || Math.abs(item.scurryOffZ) > 0.01)) {
        item.scurryOffX *= 0.96;
        item.scurryOffZ *= 0.96;
      }
      nx += item.scurryOffX || 0;
      nz += item.scurryOffZ || 0;
      // Keep fleeing crab safely inside organic curved beach band on Sunlight Island
      if (isSunlight && crab) {
        const relX = nx - island.x;
        const relZ = nz - centerZ;
        const curR = Math.hypot(relX, relZ) || 1;
        const curA = Math.atan2(relZ, relX);
        const coastR = sampleSunlightCoastRadius(curA);
        const maxSafeR = coastR - 1.4;
        const minSafeR = Math.max(24.0, coastR - 7.5);
        if (curR > maxSafeR) {
          nx = island.x + (relX / curR) * maxSafeR;
          nz = centerZ + (relZ / curR) * maxSafeR;
        } else if (curR < minSafeR) {
          nx = island.x + (relX / curR) * minSafeR;
          nz = centerZ + (relZ / curR) * minSafeR;
        }
        const hFinal = sampleSunlightTerrainHeight(nx - island.x, nz - centerZ);
        if (hFinal.valid) groundY = hFinal.y + 0.04;
      }
      const scurrying = Boolean(crab && item.scurryTimer > 0);
      const near = scurrying || Math.hypot(nx - x, nz - z) < 4.5;
      if (!scurrying && near) {
        const awayX = nx - x;
        const awayZ = nz - z;
        const awayLen = Math.hypot(awayX, awayZ) || 1;
        nx += (awayX / awayLen) * 0.55;
        nz += (awayZ / awayLen) * 0.55;
      }

      const prevX = item._prevX ?? nx;
      const prevZ = item._prevZ ?? nz;
      const vx = nx - prevX;
      const vz = nz - prevZ;
      item._prevX = nx;
      item._prevZ = nz;

      root.position.set(nx, groundY, nz);
      if (Math.hypot(vx, vz) > 1e-4) {
        // Model forward is -Z:
        // - Shrimp faces strictly forward along travel vector (never walks backward!)
        // - Crab faces perpendicular (+PI/2) so it scuttles sideways along its +/-X legs!
        const forwardYaw = Math.atan2(-vx, -vz);
        root.rotation.y = crab ? forwardYaw + Math.PI * 0.5 : forwardYaw;
      }

      const speed = scurrying ? 36 : (near ? 20 : 10);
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
