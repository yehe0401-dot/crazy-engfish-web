// Sunlight Island V3 — Stylized Low-Poly Architectural & Plaza Assets (A01–A05)
// Uses unified SUNLIGHT_PALETTE shared materials & true BufferGeometry roofs, gable triangles,
// bulging hooped barrels, slatted crates, hollow fountain basin & sculpted leaping fish!
// Preserves 100% of enterable interiors, removable roofGroups, NPCs, counters, signs & animations.

import * as THREE from "three";
import { BuildingPartType, buildingColliders } from "../systems/buildingColliderRegistry.js";
import { ANIMAL_SKINS, buildCuteAnimalRig } from "../player/playerController.js";
import {
  getSunlightMaterials,
  createGableEndWallGeometry,
  createDormerTriangleGeometry,
  createBarrelGeometry,
  createLeapingFishGeometry,
  createFlowerGeometry,
  createBeveledBoxGeometry,
} from "./stylizedGeometry.js";
import { STYLIZED_TIME } from "./stylizedMaterials.js";
import { createContactShadowDisc } from "./contactShadows.js";
import { swapBuildingVisualSkin, ZELDA_ASSETS } from "../zeldaGame/zeldaAssetHub.js";

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const HEX = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const OCT = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const ORB = new THREE.SphereGeometry(0.5, 10, 8);
const CONE6 = new THREE.ConeGeometry(0.58, 1, 6);


function tagPart(mesh, type, opts = {}) {
  if (!mesh) return mesh;
  mesh.userData.buildingPart = {
    type,
    playerCollision: opts.playerCollision !== false,
    cameraCollision: opts.cameraCollision !== false,
    npcObstacle: opts.npcObstacle !== false,
    walkable: opts.walkable === true,
    ceilingCollision: opts.ceilingCollision === true,
  };
  return mesh;
}

export function registerBuildingFromRoot(root, { id, label = "", interiorBounds = null, registry = buildingColliders } = {}) {
  if (!root || !registry) return 0;
  const bid = id || root.userData?.assetId || root.name || `bldg_${Date.now()}`;
  registry.registerBuilding(root, { id: bid, label, interiorBounds });
  root.updateMatrixWorld?.(true);
  let count = 0;
  root.traverse((obj) => {
    const tag = obj.userData?.buildingPart;
    if (!tag || !obj.isMesh) return;
    registry.registerSolidBox(obj, root, {
      id: `${bid}_${tag.type}_${count++}`,
      buildingId: bid,
      type: tag.type,
      playerCollision: tag.playerCollision,
      cameraCollision: tag.cameraCollision,
      npcObstacle: tag.npcObstacle,
      walkable: tag.walkable,
      ceilingCollision: tag.ceilingCollision,
    });
  });
  return count;
}

function addBox(p, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, castShadow = true) {
  const m = new THREE.Mesh(BOX, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  p.add(m);
  return m;
}

function addCyl(p, mat, x, y, z, sx, sy, sz, geo = CYL) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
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

/** 11. Real bulging wooden barrel with twin iron hoops. */
export function buildHoopedBarrel(parent, x, y, z, scale = 1.0) {
  const m = getSunlightMaterials();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  const body = tagPart(new THREE.Mesh(createBarrelGeometry(0.34, 0.85), m.woodMain), BuildingPartType.BARREL);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  for (const hy of [0.22, 0.64]) {
    const hoop = new THREE.Mesh(CYL, m.stoneDark);
    hoop.position.y = hy;
    hoop.scale.set(0.71, 0.06, 0.71);
    g.add(hoop);
  }
  g.add(createContactShadowDisc(1.0, 0.02));
  parent.add(g);
  return g;
}

/** 11. Real slatted wooden cargo crate with corner frames & diagonal cross-brace. */
export function buildSlattedCrate(parent, x, y, z, s = 0.85, ry = 0) {
  const m = getSunlightMaterials();
  const g = new THREE.Group();
  g.position.set(x, y + s * 0.5, z);
  g.rotation.y = ry;
  tagPart(addBox(g, m.woodLight, 0, 0, 0, s * 0.9, s * 0.9, s * 0.9), BuildingPartType.CRATE);
  const t = s * 0.11;
  // 4 vertical corner posts + top/bottom horizontal rails + diagonal brace on front/back
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(g, m.woodMain, sx * s * 0.45, 0, sz * s * 0.45, t, s, t, 0, 0, 0, false);
    }
    addBox(g, m.woodMain, 0, sx * s * 0.44, 0, s * 1.02, t, s * 1.02, 0, 0, 0, false);
    const diag = addBox(g, m.woodDark, 0, 0, sx * s * 0.47, s * 1.05, t * 0.85, t * 0.5, 0, 0, 0.78, false);
    diag.castShadow = false;
  }
  g.add(createContactShadowDisc(s * 1.55, -s * 0.5 + 0.02));
  parent.add(g);
  return g;
}

function addFlowerBox(p, x, y, z, ry = 0) {
  const m = getSunlightMaterials();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  addBox(g, m.woodMain, 0, 0, 0, 1.54, 0.30, 0.40, 0, 0, 0, false);
  addBox(g, m.woodDark, 0, 0.14, 0, 1.60, 0.06, 0.44, 0, 0, 0, false);
  const flGeo = createFlowerGeometry(0.16);
  const fMats = [m.flowerPink, m.flowerYellow, m.flowerWhite, m.coralRed];
  for (let i = -2; i <= 2; i++) {
    addOrb(g, i % 2 === 0 ? m.leafLight : m.leafMain, i * 0.28, 0.21, (i % 2) * 0.05, 0.44, 0.30, 0.36);
    const fl = new THREE.Mesh(flGeo, fMats[(i + 2) % fMats.length]);
    fl.position.set(i * 0.27, 0.36 + (i % 2) * 0.04, 0.05);
    g.add(fl);
  }
  p.add(g);
}

/** Sculpted copper/gold fish weathervane perched on storybook cottage roof ridge (03_storybook_cottage detail). */
function addFishWeathervane(parent, x, y, z) {
  const m = getSunlightMaterials();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addCyl(g, m.woodDark, 0, 0.48, 0, 0.06, 0.96, 0.06);
  addBox(g, m.gold, 0, 0.72, 0, 0.78, 0.04, 0.04, 0, 0, 0, false);
  addBox(g, m.gold, 0, 0.72, 0, 0.04, 0.04, 0.78, 0, 0, 0, false);
  const fish = new THREE.Mesh(createLeapingFishGeometry(0.55), m.gold);
  fish.position.set(0, 1.02, 0);
  fish.rotation.y = Math.PI * 0.25;
  g.add(fish);
  parent.add(g);
  return g;
}

/** Warm glowing hanging porch lantern with wrought-iron bracket (catches HDR golden bloom!). */
function addPorchHangingLantern(parent, x, y, z) {
  const m = getSunlightMaterials();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addBox(g, m.woodDark, 0, 0.26, -0.18, 0.07, 0.07, 0.42, 0, 0, 0, false);
  addCyl(g, m.woodDark, 0, 0.14, 0, 0.04, 0.22, 0.04);
  addCyl(g, m.woodDark, 0, 0.01, 0, 0.34, 0.08, 0.34, HEX);
  addCyl(g, m.glow, 0, -0.16, 0, 0.25, 0.30, 0.25, HEX);
  addCyl(g, m.woodDark, 0, -0.32, 0, 0.30, 0.07, 0.30, HEX);
  parent.add(g);
  return g;
}

/** GPU-animated gentle rising chimney smoke puffs (zero per-frame CPU cost, WeChat-safe). */
function addChimneySmoke(parent, x, y, z) {
  const count = 10;
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    phase[i] = i / count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: STYLIZED_TIME },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      varying float vFade;
      void main() {
        float life = fract(uTime * 0.16 + aPhase);
        vec3 p = position;
        p.y += life * 4.2;
        p.x += sin(life * 5.0 + aPhase * 6.28) * (0.25 + life * 0.55) + life * 0.9;
        p.z += cos(life * 4.2 + aPhase * 6.28) * (0.18 + life * 0.35);
        vFade = smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.55, 1.0, life));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((10.0 + life * 24.0) * (24.0 / max(3.0, -mv.z)), 4.0, 46.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vFade;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float puff = smoothstep(0.5, 0.12, d);
        gl_FragColor = vec4(vec3(0.98, 0.95, 0.90), puff * vFade * 0.34);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = "chimney_smoke_puffs";
  pts.frustumCulled = false;
  parent.add(pts);
  return pts;
}

/**
 * 06. Unified-Section True Triangular Gable Roof (ZERO stepped boxes, ZERO white artifacts/gaps!)
 * Computes exact ridge height & slope length from shared W, D, H & pitchAngle.
 */
function buildUnifiedGableRoof(W, D, H, withDormer = false) {
  const m = getSunlightMaterials();
  const rg = new THREE.Group();
  const overhangX = 0.72;
  const overhangZ = 0.65;
  const halfD = D * 0.5;
  const eaveHalfD = halfD + overhangZ;
  const pitch = 0.48; // ~27.5 deg crisp coastal roof slope
  const ridgeRise = halfD * Math.tan(pitch);
  const slopeDrop = eaveHalfD * Math.tan(pitch);
  const slopeLen = eaveHalfD / Math.cos(pitch);
  const ridgeY = H + ridgeRise;
  const roofThick = 0.22;

  // 1. True Triangular Gable End Walls (exact match to pitch & halfD!)
  const gableGeo = createGableEndWallGeometry(W, D, ridgeRise, 0.28);
  for (const sx of [-W * 0.5 + 0.14, W * 0.5 - 0.14]) {
    const gable = new THREE.Mesh(gableGeo, m.wallCream);
    gable.position.set(sx, H, 0);
    gable.castShadow = true;
    gable.receiveShadow = true;
    rg.add(gable);
  }

  // 2. Two Thick Sloped Ocean-Blue Roof Planes meeting cleanly at exact ridgeY!
  const midZ = eaveHalfD * 0.5;
  const midY = ridgeY - slopeDrop * 0.5;
  const fullW = W + overhangX * 2;
  for (const s of [-1, 1]) {
    const plane = addBox(rg, m.roofBlue, 0, midY + roofThick * 0.45, s * midZ, fullW, roofThick, slopeLen);
    plane.rotation.x = s * pitch;
    // Subtle lighter blue roof-shingle accent band mid-slope
    const band = addBox(rg, m.roofBlueLight, 0, midY + roofThick * 0.92, s * midZ, fullW - 0.2, 0.05, slopeLen * 0.46, 0, 0, 0, false);
    band.rotation.x = s * pitch;
    // Crisp white eave trim ONLY along the outer lower eave edge (never clipping through roof!)
    const eaveY = ridgeY - slopeDrop;
    addBox(rg, m.trimWhite, 0, eaveY + 0.02, s * (eaveHalfD + 0.04), fullW + 0.08, 0.18, 0.16, 0, 0, 0, false);
  }
  // 3. Dark-blue ridge cap beam sealing the apex cleanly
  addBox(rg, m.roofBlueDark, 0, ridgeY + roofThick * 0.55, 0, fullW + 0.12, 0.26, 0.34);

  // 4. True Triangular Front Dormer Gable on A01 Teahouse!
  if (withDormer) {
    const dW = 3.6, dH = 1.65, dZ = halfD + 0.18;
    const dormer = new THREE.Mesh(createDormerTriangleGeometry(dW, dH, 0.42), m.woodMain);
    dormer.position.set(0, H + 0.02, dZ);
    dormer.castShadow = true;
    rg.add(dormer);
    const dPitch = Math.atan2(dH, dW * 0.5);
    const dSlope = Math.hypot(dW * 0.5 + 0.38, dH + 0.22);
    for (const s of [-1, 1]) {
      const dr = addBox(rg, m.roofBlue, s * (dW * 0.26), H + dH * 0.54 + 0.08, dZ + 0.04, dSlope, 0.18, 1.55);
      dr.rotation.z = -s * dPitch;
    }
    addBox(rg, m.roofBlueDark, 0, H + dH + 0.14, dZ + 0.04, 0.3, 0.22, 1.62);
  }
  // Solid warm wooden interior ceiling & exposed rafters so looking up inside shows a real roof (NEVER transparent sky!)
  addBox(rg, m.woodLight, 0, H + 0.04, 0, W - 0.16, 0.14, D - 0.16, 0, 0, 0, false);
  for (let rz = -D * 0.34; rz <= D * 0.35; rz += D * 0.22) {
    addBox(rg, m.woodDark, 0, H - 0.06, rz, W - 0.24, 0.16, 0.22, 0, 0, 0, false);
  }
  return rg;
}

/**
 * A01 阳光茶馆 (assetId: "A01_sunlight_teahouse")
 * Preserves 100% of enterable interior, removable roof, tea counter, NPC, tables/chairs,
 * red/white awning, teacup signboard, flower boxes, barrels & outdoor seating!
 */
export function createSunlightTeahouse() {
  const m = getSunlightMaterials();
  const root = new THREE.Group();
  root.name = "A01_sunlight_teahouse";
  root.userData.assetId = "A01_sunlight_teahouse";
  const W = 10.6, D = 8.4, H = 3.5;
  const hw = W / 2, hd = D / 2;

  // Stone foundation plinth + oak floor + wooden front porch + beveled stone step
  addBox(root, m.stone, 0, 0.14, 0, W + 0.7, 0.28, D + 0.7);
  tagPart(addBox(root, m.woodMain, 0, 0.28, 0, W - 0.1, 0.08, D - 0.1, 0, 0, 0, false), BuildingPartType.FLOOR, { walkable: true, playerCollision: false, npcObstacle: false });
  tagPart(addBox(root, m.woodLight, 0, 0.2, hd + 1.25, W + 0.4, 0.24, 2.5), BuildingPartType.FLOOR, { walkable: true, playerCollision: false, npcObstacle: false });
  const stepMesh = tagPart(new THREE.Mesh(createBeveledBoxGeometry(3.6, 0.18, 0.7, 0.03), m.stoneLight), BuildingPartType.STAIRS, { walkable: true, playerCollision: false, npcObstacle: false });
  stepMesh.position.set(0, 0.09, hd + 2.75);
  stepMesh.receiveShadow = true;
  root.add(stepMesh);

  // 4 hollow warm-cream plaster walls leaving 3.2m doorway
  tagPart(addBox(root, m.wallCream, 0, H / 2 + 0.25, -hd + 0.15, W, H, 0.3), BuildingPartType.WALL);
  tagPart(addBox(root, m.wallCream, -hw + 0.15, H / 2 + 0.25, 0, 0.3, H, D), BuildingPartType.WALL);
  tagPart(addBox(root, m.wallCream, hw - 0.15, H / 2 + 0.25, 0, 0.3, H, D), BuildingPartType.WALL);
  tagPart(addBox(root, m.wallCream, -3.45, H / 2 + 0.25, hd - 0.15, 3.7, H, 0.3), BuildingPartType.WALL);
  tagPart(addBox(root, m.wallCream, 3.45, H / 2 + 0.25, hd - 0.15, 3.7, H, 0.3), BuildingPartType.WALL);
  tagPart(addBox(root, m.wallCream, 0, H - 0.12, hd - 0.15, 3.4, 0.74, 0.3), BuildingPartType.DOOR_HEADER, { playerCollision: false, npcObstacle: false, ceilingCollision: true });
  // Interior ceiling slab for jump head-clearance & camera occlusion
  const teaCeil = tagPart(addBox(root, m.woodDark, 0, H + 0.18, 0, W - 0.2, 0.16, D - 0.2, 0, 0, 0, false), BuildingPartType.CEILING, { playerCollision: false, npcObstacle: false, ceilingCollision: true });
  teaCeil.visible = false;

  // Corner timbers, porch columns & doorway frame
  for (const sx of [-hw + 0.14, hw - 0.14]) {
    for (const sz of [-hd + 0.14, hd - 0.14]) tagPart(addBox(root, m.woodDark, sx, H / 2 + 0.25, sz, 0.34, H + 0.12, 0.34), BuildingPartType.COLUMN);
  }
  for (const px of [-5.0, -1.75, 1.75, 5.0]) tagPart(addBox(root, m.woodDark, px, 1.62, hd + 2.3, 0.24, 2.75, 0.24), BuildingPartType.COLUMN);
  addBox(root, m.woodDark, 0, 3.0, hd + 2.3, W + 0.2, 0.22, 0.26);
  for (const sx of [-1.62, 1.62]) tagPart(addBox(root, m.woodDark, sx, 1.62, hd - 0.14, 0.22, 2.75, 0.34), BuildingPartType.DOOR_FRAME);

  // Red-and-white striped storefront awning
  for (let i = 0; i < 10; i++) {
    const seg = addBox(root, i % 2 === 0 ? m.coralRed : m.trimWhite, -4.5 + i * 1.0, 2.98, hd + 1.25, 0.99, 0.14, 2.65);
    seg.rotation.x = 0.2;
  }

  // Multipane warm windows + flower boxes
  for (const wx of [-3.45, 3.45]) {
    addBox(root, m.woodDark, wx, 2.0, hd + 0.02, 1.65, 1.28, 0.18, 0, 0, 0, false);
    addBox(root, m.glow, wx, 2.0, hd + 0.08, 1.34, 0.98, 0.1, 0, 0, 0, false);
    addBox(root, m.woodDark, wx, 2.0, hd + 0.14, 0.09, 1.0, 0.06, 0, 0, 0, false);
    addBox(root, m.woodDark, wx, 2.0, hd + 0.14, 1.38, 0.09, 0.06, 0, 0, 0, false);
    addFlowerBox(root, wx, 1.18, hd + 0.32);
  }

  // Preserved interior tea bar, teaware, leaderboard chalkboard, guest tables/stools & NPC!
  tagPart(addBox(root, m.woodMain, -1.8, 0.76, -1.8, 4.4, 0.96, 0.95), BuildingPartType.COUNTER);
  addBox(root, m.woodDark, -1.8, 1.28, -1.8, 4.6, 0.12, 1.08);
  addCyl(root, m.trimWhite, -2.9, 1.48, -1.8, 0.26, 0.28, 0.26);
  addCyl(root, m.gold, -1.1, 1.5, -1.8, 0.32, 0.32, 0.32);
  addBox(root, m.woodDark, 2.2, 2.1, -hd + 0.36, 3.1, 1.45, 0.12, 0, 0, 0, false);
  addBox(root, m.glow, 2.2, 2.1, -hd + 0.43, 2.75, 1.12, 0.05, 0, 0, 0, false);
  // Interior guest table & stools
  tagPart(addCyl(root, m.woodLight, 2.8, 0.9, 1.1, 1.15, 0.1, 1.15), BuildingPartType.TABLE);
  addCyl(root, m.woodDark, 2.8, 0.54, 1.1, 0.2, 0.65, 0.2);
  tagPart(addCyl(root, m.woodMain, 2.0, 0.46, 1.4, 0.38, 0.38, 0.38), BuildingPartType.CHAIR);
  tagPart(addCyl(root, m.woodMain, 3.6, 0.46, 0.8, 0.38, 0.38, 0.38), BuildingPartType.CHAIR);
  const host = buildCuteAnimalRig(ANIMAL_SKINS[2]);
  host.position.set(-1.8, 0.3, -2.95);
  host.rotation.y = Math.PI;
  host.userData.keepOnZeldaSwap = true;
  root.add(host);

  // Outdoor wooden round table + 2 chairs on side terrace
  const terrace = new THREE.Group();
  terrace.position.set(6.4, 0, 1.6);
  tagPart(addCyl(terrace, m.woodLight, 0, 0.88, 0, 1.35, 0.12, 1.35), BuildingPartType.TABLE);
  addCyl(terrace, m.woodDark, 0, 0.44, 0, 0.22, 0.84, 0.22);
  addCyl(terrace, m.trimWhite, 0.18, 1.04, -0.1, 0.22, 0.22, 0.22);
  for (const cx of [-1.0, 1.0]) {
    addBox(terrace, m.woodMain, cx, 0.5, 0, 0.52, 0.09, 0.52);
    tagPart(addBox(terrace, m.woodDark, cx, 0.25, 0, 0.44, 0.46, 0.44), BuildingPartType.CHAIR);
    addBox(terrace, m.woodMain, cx + (cx > 0 ? 0.22 : -0.22), 0.82, 0, 0.09, 0.62, 0.52);
  }
  root.add(terrace);

  // Real hooped tea barrels & entrance flower pots flanking porch
  buildHoopedBarrel(root, -hw - 0.65, 0.08, hd + 0.45, 1.0);
  buildHoopedBarrel(root, -hw - 0.65, 0.08, hd + 1.35, 0.86);
  const flGeo = createFlowerGeometry(0.18);
  for (const px of [-2.25, 2.25]) {
    addCyl(root, m.woodMain, px, 0.34, hd + 2.55, 0.52, 0.48, 0.52);
    addOrb(root, m.leafMain, px, 0.66, hd + 2.55, 0.62, 0.4, 0.62);
    const fl = new THREE.Mesh(flGeo, m.flowerPink);
    fl.position.set(px, 0.88, hd + 2.55);
    root.add(fl);
  }

  // Unified true-triangle ocean-blue gable roof + dormer + sculpted Tea Cup Signboard
  const roofGroup = buildUnifiedGableRoof(W, D, H + 0.22, true);
  const signZ = hd + 0.45;
  const disc = addCyl(roofGroup, m.woodDark, 0, H + 1.05, signZ, 1.5, 0.16, 1.5);
  disc.rotation.x = Math.PI / 2;
  const innerDisc = addCyl(roofGroup, m.glow, 0, H + 1.05, signZ + 0.06, 1.2, 0.1, 1.2);
  innerDisc.rotation.x = Math.PI / 2;
  addCyl(roofGroup, m.woodDark, -0.05, H + 1.02, signZ + 0.14, 0.52, 0.48, 0.14);
  addBox(roofGroup, m.woodDark, 0.28, H + 1.02, signZ + 0.14, 0.2, 0.28, 0.1, 0, 0, 0, false);
  addBox(roofGroup, m.woodDark, 0, H + 0.74, signZ + 0.14, 0.72, 0.08, 0.14, 0, 0, 0, false);
  // Storybook cottage details: stone chimney + gentle rising smoke, fish weathervane & warm hanging porch lanterns
  addBox(roofGroup, m.stoneLight, -3.1, H + 1.85, -1.2, 0.96, 2.4, 0.96);
  addBox(roofGroup, m.stoneDark, -3.1, H + 3.08, -1.2, 1.14, 0.20, 1.14);
  const smoke = addChimneySmoke(roofGroup, -3.1, H + 3.22, -1.2);
  smoke.userData.keepOnZeldaSwap = true;
  addFishWeathervane(roofGroup, 3.0, H + 2.42, 0);
  addPorchHangingLantern(root, -2.05, 2.52, hd + 1.95);
  addPorchHangingLantern(root, 2.05, 2.52, hd + 1.95);
  roofGroup.name = "zelda_roof_group";
  roofGroup.userData.keepOnZeldaSwap = true;
  root.add(roofGroup);

  // ZELDA_REBOOT: Swap visual primitives to Blender 5.3 curved-eave coastal Teahouse GLBs (colliders & interior 100% preserved!)
  swapBuildingVisualSkin(root, ZELDA_ASSETS.teahouseBody, { keepNames: ["zelda_roof_group"] });
  swapBuildingVisualSkin(roofGroup, ZELDA_ASSETS.teahouseRoof);

  const interiorBounds = { minX: -hw + 0.32, maxX: hw - 0.32, minY: 0.15, maxY: H + 0.15, minZ: -hd + 0.32, maxZ: hd - 0.32 };
  return { group: root, roofGroup, halfW: hw - 0.32, halfD: hd - 0.32, interiorBounds, label: "阳光茶馆", id: "tavern" };
}

/**
 * A02 渔具商店 (assetId: "A02_fishing_shop")
 * Unified ocean-blue gable roof, stone chimney, sculpted Fish Signboard, exterior rod rack,
 * real slatted cargo crates, hooped barrel, draped net & enterable hollow interior!
 */
export function createFishingShop() {
  const m = getSunlightMaterials();
  const root = new THREE.Group();
  root.name = "A02_fishing_shop";
  root.userData.assetId = "A02_fishing_shop";
  const W = 10.2, D = 8.2, H = 3.45;
  const hw = W / 2, hd = D / 2;

  addBox(root, m.stone, 0, 0.14, 0, W + 0.65, 0.28, D + 0.65);
  tagPart(addBox(root, m.woodMain, 0, 0.28, 0, W - 0.1, 0.08, D - 0.1, 0, 0, 0, false), BuildingPartType.FLOOR, { walkable: true, playerCollision: false, npcObstacle: false });
  const stepMesh = tagPart(new THREE.Mesh(createBeveledBoxGeometry(3.8, 0.22, 1.0, 0.03), m.stoneLight), BuildingPartType.STAIRS, { walkable: true, playerCollision: false, npcObstacle: false });
  stepMesh.position.set(0, 0.14, hd + 0.65);
  stepMesh.receiveShadow = true;
  root.add(stepMesh);

  // 4 hollow warm-cream walls leaving 3.2m doorway
  tagPart(addBox(root, m.wallCream, 0, H / 2 + 0.25, -hd + 0.15, W, H, 0.3), BuildingPartType.WALL);
  tagPart(addBox(root, m.wallCream, -hw + 0.15, H / 2 + 0.25, 0, 0.3, H, D), BuildingPartType.WALL);
  tagPart(addBox(root, m.wallCream, hw - 0.15, H / 2 + 0.25, 0, 0.3, H, D), BuildingPartType.WALL);
  tagPart(addBox(root, m.wallCream, -3.35, H / 2 + 0.25, hd - 0.15, 3.5, H, 0.3), BuildingPartType.WALL);
  tagPart(addBox(root, m.wallCream, 3.35, H / 2 + 0.25, hd - 0.15, 3.5, H, 0.3), BuildingPartType.WALL);
  tagPart(addBox(root, m.wallCream, 0, H - 0.12, hd - 0.15, 3.4, 0.72, 0.3), BuildingPartType.DOOR_HEADER, { playerCollision: false, npcObstacle: false, ceilingCollision: true });
  const shopCeil = tagPart(addBox(root, m.woodDark, 0, H + 0.18, 0, W - 0.2, 0.16, D - 0.2, 0, 0, 0, false), BuildingPartType.CEILING, { playerCollision: false, npcObstacle: false, ceilingCollision: true });
  shopCeil.visible = false;

  for (const sx of [-hw + 0.14, hw - 0.14]) {
    for (const sz of [-hd + 0.14, hd - 0.14]) addBox(root, m.woodDark, sx, H / 2 + 0.25, sz, 0.34, H + 0.12, 0.34);
  }
  for (const sx of [-1.62, 1.62]) addBox(root, m.woodDark, sx, 1.58, hd - 0.12, 0.24, 2.75, 0.36);
  addBox(root, m.woodDark, 0, 2.98, hd - 0.12, 3.6, 0.26, 0.38);

  for (const wx of [-3.35, 3.35]) {
    addBox(root, m.woodDark, wx, 2.0, hd + 0.02, 1.58, 1.24, 0.18, 0, 0, 0, false);
    addBox(root, m.glow, wx, 2.0, hd + 0.08, 1.28, 0.94, 0.1, 0, 0, 0, false);
    addBox(root, m.woodDark, wx, 2.0, hd + 0.14, 0.08, 0.96, 0.06, 0, 0, 0, false);
    addBox(root, m.woodDark, wx, 2.0, hd + 0.14, 1.32, 0.08, 0.06, 0, 0, 0, false);
    addFlowerBox(root, wx, 1.18, hd + 0.3);
  }

  // Sculpted Fish-Shaped Signboard over doorway!
  const signGrp = new THREE.Group();
  signGrp.position.set(0, 3.42, hd + 0.22);
  addBox(signGrp, m.woodDark, 0, 0, 0, 2.85, 0.85, 0.14, 0, 0, 0, false);
  const signFish = new THREE.Mesh(createLeapingFishGeometry(), m.fishSilver);
  signFish.scale.set(0.75, 0.55, 0.28);
  signFish.position.set(0, 0.02, 0.12);
  signGrp.add(signFish);
  root.add(signGrp);

  // Exterior rod display rack (left) + real slatted cargo crates, hooped barrel & draped net (right)
  const rack = new THREE.Group();
  rack.position.set(-hw - 0.75, 0.2, 1.4);
  addBox(rack, m.woodMain, 0, 0.35, 0, 0.75, 0.7, 2.4);
  addBox(rack, m.woodDark, 0, 1.25, 0, 0.18, 0.14, 2.5);
  const rodMats = [m.woodLight, m.gold, m.coralRed, m.roofBlueLight];
  for (let i = 0; i < 4; i++) {
    const rod = addCyl(rack, rodMats[i], 0.05, 1.55, -0.8 + i * 0.55, 0.07, 2.8, 0.07);
    rod.rotation.z = -0.14;
  }
  root.add(rack);

  buildSlattedCrate(root, hw + 0.78, 0.05, 2.05, 0.95, 0.15);
  buildSlattedCrate(root, hw + 0.85, 0.05, 0.85, 0.78, -0.2);
  buildSlattedCrate(root, hw + 0.78, 1.0, 2.0, 0.64, 0.42);
  buildHoopedBarrel(root, -hw - 0.75, 0.08, -0.55, 0.95);
  for (let i = 0; i < 4; i++) {
    addBox(root, m.rope, hw + 0.08, 1.55 - i * 0.28, -0.8, 0.07, 0.07, 2.2, 0.18, 0, 0, false);
    addBox(root, m.rope, hw + 0.08, 1.15, -1.6 + i * 0.52, 0.07, 1.1, 0.07, 0, 0, 0.08, false);
  }

  // Preserved interior workbench, back-wall rods & shopkeeper NPC
  addBox(root, m.woodMain, 0, 0.74, -1.65, 5.0, 0.96, 1.0);
  addBox(root, m.woodDark, 0, 1.26, -1.65, 5.2, 0.12, 1.12);
  for (let i = 0; i < 5; i++) addCyl(root, rodMats[i % 4], -2.2 + i * 1.1, 2.0, -hd + 0.44, 0.06, 2.4, 0.06);
  const clerk = buildCuteAnimalRig(ANIMAL_SKINS[1]);
  clerk.position.set(0, 0.28, -2.85);
  clerk.rotation.y = Math.PI;
  clerk.userData.keepOnZeldaSwap = true;
  root.add(clerk);

  // Unified ocean-blue true-triangle gable roof + stone chimney + smoke + fish weathervane + porch lanterns
  const roofGroup = buildUnifiedGableRoof(W, D, H + 0.22, false);
  addBox(roofGroup, m.stoneLight, 2.6, H + 1.85, -1.4, 1.05, 2.6, 1.05);
  addBox(roofGroup, m.stoneDark, 2.6, H + 3.18, -1.4, 1.22, 0.22, 1.22);
  const wsSmoke = addChimneySmoke(roofGroup, 2.6, H + 3.32, -1.4);
  wsSmoke.userData.keepOnZeldaSwap = true;
  addFishWeathervane(roofGroup, -2.6, H + 2.38, 0);
  addPorchHangingLantern(root, -2.0, 2.55, hd + 0.72);
  addPorchHangingLantern(root, 2.0, 2.55, hd + 0.72);
  roofGroup.name = "zelda_roof_group";
  roofGroup.userData.keepOnZeldaSwap = true;
  root.add(roofGroup);

  // ZELDA_REBOOT: Swap visual primitives to Blender 5.3 terracotta curved-eave Workshop GLBs
  swapBuildingVisualSkin(root, ZELDA_ASSETS.workshopBody, { keepNames: ["zelda_roof_group"] });
  swapBuildingVisualSkin(roofGroup, ZELDA_ASSETS.workshopRoof);

  const interiorBounds = { minX: -hw + 0.32, maxX: hw - 0.32, minY: 0.15, maxY: H + 0.15, minZ: -hd + 0.32, maxZ: hd - 0.32 };
  return { group: root, roofGroup, halfW: hw - 0.2, halfD: hd - 0.2, interiorBounds, label: "渔具商店", id: "workshop" };
}

/** A03 阳光灯塔 (assetId: "A03_sunlight_lighthouse") */
export function createSunlightLighthouse() {
  const m = getSunlightMaterials();
  const root = new THREE.Group();
  root.name = "A03_sunlight_lighthouse";
  root.userData.assetId = "A03_sunlight_lighthouse";

  addCyl(root, m.stone, 0, 1.25, 0, 5.6, 2.5, 5.6, OCT);
  addCyl(root, m.stoneDark, 0, 2.55, 0, 5.85, 0.28, 5.85, OCT);
  addBox(root, m.woodDark, 0, 1.15, 2.65, 1.35, 2.1, 0.38);
  addOrb(root, m.woodDark, 0, 2.15, 2.65, 1.35, 0.8, 0.36);
  addBox(root, m.stoneLight, 0, 0.14, 3.15, 1.9, 0.28, 0.85);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.48, 8.8, 12), m.wallCream);
  shaft.position.y = 7.0;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  root.add(shaft);
  addCyl(root, m.stoneLight, 0, 6.4, 0, 4.42, 0.24, 4.42, CYL);
  addCyl(root, m.stoneLight, 0, 10.6, 0, 3.72, 0.24, 3.72, CYL);
  for (const [wy, ang] of [[4.8, 0], [8.2, 0], [6.6, Math.PI * 0.5], [6.6, -Math.PI * 0.5]]) {
    const r = wy < 6 ? 2.28 : 2.02;
    addBox(root, m.windowDark, Math.sin(ang) * r, wy, Math.cos(ang) * r, 0.65, 1.05, 0.22, 0, ang, 0, false);
  }

  addCyl(root, m.stone, 0, 11.55, 0, 5.2, 0.38, 5.2, CYL);
  addCyl(root, m.trimWhite, 0, 12.55, 0, 5.15, 0.12, 5.15, CYL);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    addBox(root, m.woodDark, Math.cos(a) * 2.42, 12.12, Math.sin(a) * 2.42, 0.12, 0.92, 0.12, 0, 0, 0, false);
  }

  const lanternCore = addCyl(root, m.glow, 0, 12.75, 0, 3.1, 2.1, 3.1, CYL);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addBox(root, m.woodDark, Math.cos(a) * 1.56, 12.75, Math.sin(a) * 1.56, 0.11, 2.15, 0.11, 0, 0, 0, false);
  }

  addCyl(root, m.roofBlueDark, 0, 13.95, 0, 3.7, 0.32, 3.7, CYL);
  const dome = addOrb(root, m.roofBlue, 0, 14.35, 0, 3.3, 2.2, 3.3);
  dome.castShadow = true;
  addCyl(root, m.gold, 0, 15.85, 0, 0.18, 1.45, 0.18);
  const flag = addBox(root, m.roofBlue, 0.65, 16.32, 0, 1.25, 0.58, 0.08, 0, 0, 0, false);
  flag.userData.keepOnZeldaSwap = true;
  root.userData.flag = flag;
  root.userData.lanternCore = lanternCore;
  swapBuildingVisualSkin(root, ZELDA_ASSETS.lighthouse);
  return root;
}

/** A04 山顶观景亭 (assetId: "A04_summit_pavilion") */
export function createSummitPavilion() {
  const m = getSunlightMaterials();
  const root = new THREE.Group();
  root.name = "A04_summit_pavilion";
  root.userData.assetId = "A04_summit_pavilion";
  const R = 3.15;

  addCyl(root, m.stone, 0, 0.16, 0, R * 2.15, 0.32, R * 2.15, HEX);
  addCyl(root, m.woodLight, 0, 0.36, 0, R * 2.0, 0.16, R * 2.0, HEX);
  addBox(root, m.stoneLight, 0, 0.14, R + 0.25, 2.2, 0.24, 0.75);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = Math.cos(a) * (R - 0.25);
    const pz = Math.sin(a) * (R - 0.25);
    addBox(root, m.woodDark, px, 1.85, pz, 0.24, 2.95, 0.24);
    const a2 = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
    const mx = (px + Math.cos(a2) * (R - 0.25)) * 0.5;
    const mz = (pz + Math.sin(a2) * (R - 0.25)) * 0.5;
    if (mz > R * 0.72) continue;
    const yaw = Math.atan2(Math.cos(a2) - Math.cos(a), Math.sin(a2) - Math.sin(a));
    addBox(root, m.woodMain, mx, 1.15, mz, 0.14, 0.14, R * 0.94, 0, yaw, 0, false);
    addBox(root, m.woodLight, mx, 0.78, mz, 0.08, 0.62, R * 0.88, 0, yaw, 0, false);
  }
  for (const s of [-1, 1]) {
    addBox(root, m.woodMain, s * 1.45, 0.82, -0.55, 0.62, 0.12, 2.0, 0, s * 0.35, 0, false);
    addBox(root, m.woodDark, s * 1.45, 0.58, -0.55, 0.48, 0.4, 1.65, 0, s * 0.35, 0, false);
  }

  const roof = new THREE.Mesh(CONE6, m.roofBlue);
  roof.position.y = 4.25;
  roof.scale.set(R * 2.55, 2.15, R * 2.55);
  roof.castShadow = true;
  root.add(roof);
  addCyl(root, m.trimWhite, 0, 3.28, 0, R * 2.38, 0.18, R * 2.38, HEX);
  addCyl(root, m.gold, 0, 5.55, 0, 0.14, 0.95, 0.14);
  const flag = addBox(root, m.roofBlueDark, 0.48, 5.88, 0, 0.95, 0.44, 0.06, 0, 0, 0, false);
  flag.userData.keepOnZeldaSwap = true;
  root.userData.flag = flag;
  swapBuildingVisualSkin(root, ZELDA_ASSETS.pavilion);
  return root;
}

/**
 * 09.2 A05 鱼跃喷泉 (assetId: "A05_fish_fountain")
 * True 3-tier structure: stepped stone base + REAL hollow basin wall with recessed turquoise water +
 * sculpted leaping fish (createLeapingFishGeometry) + dorsal/pectoral fins + water arcs & 5-petal flower ring!
 */
export function createLeapingFishFountain() {
  const m = getSunlightMaterials();
  const root = new THREE.Group();
  root.name = "A05_fish_fountain";
  root.userData.assetId = "A05_fish_fountain";

  // 1. Stepped stone pedestal base
  addCyl(root, m.stoneLight, 0, 0.15, 0, 5.3, 0.30, 5.3, CYL);

  // 2. REAL Hollow Water Basin Rim (12 thick carved stone rim segments + recessed basin floor + sparkling water!)
  const basinFloor = addCyl(root, m.stoneDark, 0, 0.32, 0, 4.3, 0.08, 4.3, CYL);
  basinFloor.castShadow = false;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rim = addBox(root, m.stone, Math.cos(a) * 2.26, 0.62, Math.sin(a) * 2.26, 0.42, 0.68, 1.28, 0, -a, 0);
    rim.castShadow = true;
    const cap = addBox(root, m.stoneLight, Math.cos(a) * 2.26, 0.98, Math.sin(a) * 2.26, 0.52, 0.1, 1.32, 0, -a, 0, false);
    cap.receiveShadow = true;
  }
  const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(2.12, 24), m.waterPool);
  waterDisc.rotation.x = -Math.PI / 2;
  waterDisc.position.y = 0.78;
  root.add(waterDisc);

  // 3. Sculpted Leaping Fish Sculpture on carved central stone plinth!
  addCyl(root, m.stoneLight, 0, 0.88, 0, 1.2, 0.85, 1.2, OCT);
  const fishGrp = new THREE.Group();
  fishGrp.position.set(0, 1.72, 0);
  fishGrp.rotation.z = 0.32;
  const fishBody = new THREE.Mesh(createLeapingFishGeometry(), m.fishSilver);
  fishBody.castShadow = true;
  fishGrp.add(fishBody);
  // Distinct dorsal & pectoral fins + eyes
  addBox(fishGrp, m.fishFin, -0.05, 0.46, 0, 0.62, 0.32, 0.08, 0, 0, -0.22, false);
  for (const s of [-1, 1]) {
    addBox(fishGrp, m.fishFin, -0.15, -0.18, s * 0.28, 0.42, 0.14, 0.24, s * 0.35, 0, -0.35, false);
    addOrb(fishGrp, m.windowDark, -0.62, 0.12, s * 0.2, 0.11, 0.11, 0.11);
  }
  root.add(fishGrp);

  // Looping water jet arcs + concentric ripples
  const droplets = [];
  for (let i = 0; i < 8; i++) {
    const d = addOrb(root, m.waterFoam, 0, 1.2, 0, 0.16, 0.16, 0.16);
    d.userData.keepOnZeldaSwap = true;
    droplets.push({ mesh: d, angle: (i / 8) * Math.PI * 2, phase: (i % 4) * 0.25 });
  }
  const rippleGeo = new THREE.RingGeometry(0.5, 0.66, 20);
  const ripple1 = new THREE.Mesh(rippleGeo, m.waterFoam);
  ripple1.rotation.x = -Math.PI / 2;
  ripple1.position.y = 0.88;
  ripple1.userData.keepOnZeldaSwap = true;
  const ripple2 = new THREE.Mesh(rippleGeo, m.waterFoam);
  ripple2.rotation.x = -Math.PI / 2;
  ripple2.position.y = 0.885;
  ripple2.userData.keepOnZeldaSwap = true;
  root.add(ripple1, ripple2);

  // Outer flower ring using true 5-petal flowers!
  const flGeo = createFlowerGeometry(0.22);
  const fMats = [m.flowerPink, m.flowerYellow, m.flowerWhite];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const fx = Math.cos(a) * 2.88, fz = Math.sin(a) * 2.88;
    const lf = addOrb(root, m.leafMain, fx, 0.22, fz, 0.72, 0.38, 0.72);
    lf.userData.keepOnZeldaSwap = true;
    const fl = new THREE.Mesh(flGeo, fMats[i % 3]);
    fl.position.set(fx * 1.02, 0.44, fz * 1.02);
    fl.rotation.y = a;
    fl.userData.keepOnZeldaSwap = true;
    root.add(fl);
  }

  root.userData.anim = { droplets, ripple1, ripple2, fishGrp };
  swapBuildingVisualSkin(root, ZELDA_ASSETS.fountain);
  return root;
}

/** Lightweight per-frame animation for fountain water arcs, shore foam & summit flags. */
export function updateSunlightV2Props(props, t) {
  if (!props) return;
  if (props.fountain?.userData?.anim) {
    const { droplets, ripple1, ripple2, fishGrp } = props.fountain.userData.anim;
    for (const d of droplets) {
      const p = (t * 0.85 + d.phase) % 1;
      const r = 0.28 + p * 1.45;
      const y = 1.65 + Math.sin(p * Math.PI) * 0.82 - p * 0.82;
      d.mesh.position.set(Math.cos(d.angle) * r, y, Math.sin(d.angle) * r);
      const sc = 0.13 + Math.sin(p * Math.PI) * 0.08;
      d.mesh.scale.setScalar(sc);
    }
    const r1 = 0.75 + ((t * 0.55) % 1) * 1.85;
    const r2 = 0.75 + ((t * 0.55 + 0.5) % 1) * 1.85;
    ripple1.scale.setScalar(r1);
    ripple2.scale.setScalar(r2);
    fishGrp.position.y = 1.72 + Math.sin(t * 2.2) * 0.05;
  }
  if (props.lighthouse?.userData?.flag) props.lighthouse.userData.flag.rotation.y = Math.sin(t * 3.4) * 0.22;
  if (props.pavilion?.userData?.flag) props.pavilion.userData.flag.rotation.y = Math.sin(t * 3.8 + 1.1) * 0.24;
  if (props.shoreFoam) {
    props.shoreFoam.position.y = 0.06 + Math.sin(t * 1.8) * 0.03;
    const sc = 1.0 + Math.sin(t * 1.4) * 0.012;
    props.shoreFoam.scale.set(sc, 1, sc);
  }
}
