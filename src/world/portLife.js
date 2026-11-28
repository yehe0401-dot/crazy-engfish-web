import * as THREE from "three";
import { ANIMAL_SKINS, buildCuteAnimalRig } from "../player/playerController.js";

const cube = new THREE.BoxGeometry(1, 1, 1);
const roofGeo = new THREE.ConeGeometry(1, 1, 4);
const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const orbGeo = new THREE.SphereGeometry(0.5, 8, 8);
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

function buildTavern(parent) {
  const tavern = stand(parent, -9.3, 4.0);

  // Stone plinth + half-timbered Mondstadt/Hateno style tavern hall
  block(tavern, stoneMat, 0, 0.32, -1.35, 5.8, 0.64, 3.85);
  block(tavern, plasterMat, 0, 1.72, -1.35, 5.45, 2.28, 3.55);
  block(tavern, brick, 0, 1.56, -1.35, 5.52, 0.26, 3.62);

  // Timber frame pillars & beams
  for (const x of [-2.72, -0.95, 0.95, 2.72]) {
    block(tavern, dark, x, 1.72, 0.42, 0.2, 2.36, 0.2);
    block(tavern, dark, x, 1.72, -3.12, 0.2, 2.36, 0.2);
  }
  block(tavern, dark, 0, 2.86, 0.44, 5.68, 0.2, 0.22);
  block(tavern, dark, 0, 0.66, 0.44, 5.68, 0.18, 0.2);

  // Layered fantasy roof + golden ridge ornament + glowing dormer
  roof(tavern, roofMat, 0, 3.92, -1.35, 4.75, 2.25, 3.45);
  roof(tavern, roofAccent, 0, 3.56, -1.35, 4.95, 0.55, 3.65);
  block(tavern, goldMat, 0, 5.02, -1.35, 0.24, 0.34, 0.24);
  orb(tavern, light, 0, 5.26, -1.35, 0.26, 0.26, 0.26);

  // Dormer window facing the harbor
  block(tavern, plasterMat, 0, 3.48, 0.08, 1.28, 0.85, 0.92);
  roof(tavern, roofMat, 0, 4.18, 0.12, 1.18, 0.68, 0.96);
  block(tavern, dark, 0, 3.48, 0.55, 0.8, 0.56, 0.1);
  block(tavern, warmGlow, 0, 3.48, 0.58, 0.64, 0.42, 0.08);
  block(tavern, dark, 0, 3.48, 0.62, 0.07, 0.44, 0.05);
  block(tavern, dark, 0, 3.48, 0.62, 0.66, 0.07, 0.05);

  // Cozy side stone chimney
  block(tavern, stoneMat, 2.35, 3.15, -2.35, 0.88, 3.95, 0.88);
  block(tavern, dark, 2.35, 5.18, -2.35, 1.06, 0.18, 1.06);
  orb(tavern, awningCream, 2.35, 5.56, -2.35, 0.42, 0.32, 0.42);
  orb(tavern, awningCream, 2.52, 5.95, -2.42, 0.56, 0.38, 0.56);

  // Warm paned facade windows + flower boxes
  for (const x of [-1.82, 1.82]) {
    block(tavern, dark, x, 1.82, 0.45, 0.94, 0.98, 0.16);
    block(tavern, light, x, 1.82, 0.49, 0.74, 0.78, 0.12);
    block(tavern, dark, x, 1.82, 0.55, 0.07, 0.8, 0.06);
    block(tavern, dark, x, 1.82, 0.55, 0.76, 0.07, 0.06);
    buildFlowerBox(tavern, x, 1.18, 0.58);
  }

  // Timber terrace deck, front steps & perimeter railings
  block(tavern, boards, 0, 0.16, 1.62, 6.2, 0.32, 2.75);
  block(tavern, warmWood, 0, 0.08, 3.16, 2.4, 0.16, 0.48);
  for (const x of [-2.95, -1.4, 1.4, 2.95]) {
    block(tavern, dark, x, 1.42, 2.86, 0.18, 2.45, 0.18);
  }
  block(tavern, dark, -2.18, 0.88, 2.86, 1.65, 0.12, 0.12);
  block(tavern, dark, 2.18, 0.88, 2.86, 1.65, 0.12, 0.12);
  for (const x of [-2.95, 2.95]) block(tavern, dark, x, 0.88, 1.68, 0.12, 0.12, 2.4);

  // Striped fantasy porch canopy awning
  for (let i = 0; i < 6; i++) {
    const seg = block(tavern, i % 2 === 0 ? awningRed : awningCream, -2.5 + i * 1.0, 2.66, 1.68, 0.98, 0.14, 2.68);
    seg.rotation.x = 0.14;
  }
  block(tavern, goldMat, 0, 2.46, 2.98, 6.08, 0.12, 0.12);

  // Ornate golden-framed tavern signboard
  block(tavern, dark, 0, 2.86, 2.98, 2.7, 0.62, 0.18);
  block(tavern, goldMat, 0, 2.86, 3.04, 2.48, 0.46, 0.09);
  block(tavern, dark, 0, 2.86, 3.09, 2.28, 0.34, 0.05);
  block(tavern, warmGlow, 0, 2.86, 3.12, 1.32, 0.14, 0.04);
  for (const x of [-0.92, 0.92]) orb(tavern, goldMat, x, 2.86, 3.12, 0.16, 0.16, 0.08);

  // Glowing hanging lanterns
  buildLantern(tavern, -1.4, 2.18, 2.86);
  buildLantern(tavern, 1.4, 2.18, 2.86);
  buildLantern(tavern, -2.95, 2.18, 2.86);
  buildLantern(tavern, 2.95, 2.18, 2.86);

  // Front outdoor bar counter + warm mugs
  block(tavern, warmWood, 0, 0.68, 0.96, 3.6, 0.92, 0.62);
  block(tavern, dark, 0, 1.18, 0.96, 3.76, 0.11, 0.72);
  cyl(tavern, goldMat, -0.95, 1.34, 0.96, 0.14, 0.22, 0.14);
  cyl(tavern, goldMat, 1.05, 1.34, 0.96, 0.14, 0.22, 0.14);

  // Barrels & cozy patio table with stools
  buildBarrel(tavern, -2.35, 0.68, 1.15);
  buildBarrel(tavern, -2.52, 0.68, 1.78);
  cyl(tavern, warmWood, 2.18, 0.84, 2.02, 0.88, 0.1, 0.88);
  cyl(tavern, dark, 2.18, 0.56, 2.02, 0.18, 0.52, 0.18);
  cyl(tavern, warmGlow, 2.18, 1.02, 2.02, 0.18, 0.24, 0.18);
  cyl(tavern, boards, 1.62, 0.46, 2.38, 0.34, 0.32, 0.34);
  cyl(tavern, boards, 2.68, 0.46, 1.72, 0.34, 0.32, 0.34);

  // Friendly tavern keeper behind the bar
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
  board.position.x = -6.7;
  board.position.z = 7.4;
  return { shop, board, yard: buildYard(parent, radius), tavern: buildTavern(parent) };
}

export class PortFauna {
  constructor(scene) {
    this.group = new THREE.Group();
    const white = new THREE.MeshLambertMaterial({ color: 0xeef4f0 });
    const slate = new THREE.MeshLambertMaterial({ color: 0xa4acb9 });
    const coral = new THREE.MeshLambertMaterial({ color: 0xdc5845 });
    this.gulls = Array.from({ length: 4 }, () => {
      const root = new THREE.Group();
      this.group.add(root);
      block(root, white, 0, 0, 0, .35, .27, .81);
      block(root, light, 0, 0.02, -.48, .14, .11, .23);
      const wings = [-1, 1].map(side => {
        const hinge = new THREE.Group();
        root.add(hinge);
        block(hinge, white, side * .48, 0, 0, .95, .068, .32);
        block(hinge, slate, side * .97, 0.04, .08, .37, .063, .24).rotation.y = side * .5;
        return hinge;
      });
      return { root, wings };
    });
    this.crawlers = Array.from({ length: 11 }, (_, i) => {
      const root = new THREE.Group();
      this.group.add(root);
      const crab = i < 6;
      block(root, coral, 0, 0.14, 0, crab ? .49 : .22, .22, crab ? .29 : .65);
      if (!crab) block(root, light, 0, .12, .38, .21, .09, .24);
      const limbs = [-1, 1].flatMap(side =>
        [-.17, 0, .17].map(z => block(root, coral, side * (crab ? .29 : .17), .087, z, .21, .055, .053)));
      if (crab) for (const side of [-1, 1]) block(root, coral, side * .34, .14, -.18, .21, .1, .14);
      return { root, crab, limbs };
    });

    this.poses = this.group;
    this.parts = [];
    this.poses.traverse(part => { if (part.isMesh) this.parts.push(part); });
    this.group = new THREE.Group();
    this.group.visible = false;
    this.instances = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial({ color: 0xffffff }), this.parts.length);
    this.instances.frustumCulled = false;
    this.instances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parts.forEach((part, i) => this.instances.setColorAt(i, part.material.color));
    this.group.add(this.instances);
    scene.add(this.group);
  }

  update(island, t, x, z, rise) {
    this.group.visible = Boolean(island);
    if (!island) return;
    const centerZ = island.z + (island.islandOffsetZ ?? -25);
    const radius = island.islandR ?? 15;
    this.gulls.forEach(({ root, wings }, i) => {
      const a = i * 1.67 + t * (.33 - i * .035);
      const r = radius + 9 + i * 3.4;
      root.position.set(island.x + Math.cos(a) * r, rise + 8.2 + i * 1.65 + Math.sin(t * 1.8 + i) * .45,
        centerZ + Math.sin(a) * r);
      root.rotation.y = -a + Math.PI;
      wings.forEach((wing, j) => { wing.rotation.z = Math.sin(t * 9 + i) * .58 * (j ? 1 : -1); });
    });
    this.crawlers.forEach(({ root, crab, limbs }, i) => {
      const a = i * 2.399 + Math.sin(t * .39 + i) * .17;
      const r = radius - (crab ? 1.6 : .42) + Math.sin(t * .8 + i) * .23;
      root.position.set(island.x + Math.cos(a) * r, rise + (crab ? 1.54 : 1.42), centerZ + Math.sin(a) * r);
      const near = Math.hypot(root.position.x - x, root.position.z - z) < 4.5;
      if (near) {
        root.position.x += Math.cos(a) * .65;
        root.position.z += Math.sin(a) * .65;
      }
      root.rotation.y = -a + (crab ? 0 : Math.PI * .5);
      limbs.forEach((limb, j) => { limb.rotation.y = Math.sin(t * (near ? 23 : 12) + j) * .56; });
    });
    this.poses.updateMatrixWorld();
    this.parts.forEach((part, i) => this.instances.setMatrixAt(i, part.matrixWorld));
    this.instances.instanceMatrix.needsUpdate = true;
  }
}
