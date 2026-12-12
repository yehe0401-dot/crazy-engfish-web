// Open-Ocean World Manager:
// - Floating salvage rides in on incoming waves.
// - Deeply rooted solid islands/sea towers extending -18m into the seabed with real hull collision!
// - Regional hostile fish with increasing body size and raids offshore.
// - Character-model ramming attack hitbox vs rest-of-hull durability damage hitbox!

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { loadGLB } from "./assetLoader.js";
import { sampleWaveHeight } from "./water.js";
import { getNightThreatTier, getRegionalHostileFish, getVoyageZone, getVoyageZoneAt, getCustomIslandEngineering, hasMatureGuardFish, getAttractedFishCount, ISLAND_REEF, REEF_STONE_LIMIT, SAFE_ZONES, getAllSafeZones, rollCrewProfile } from "../data/vesselData.js";
import { FIXED_REEFS, STARTER_REEF, reefProfile } from "../data/reefFishing.js";
import { ANIMAL_SKINS, buildCuteAnimalRig } from "../player/playerController.js";
import { addPortBuildings } from "./portLife.js";
import { sampleShoreRadius, createIslandShoreGeometry, getSunlightMaterials, SUNLIGHT_PALETTE } from "./stylizedGeometry.js";
import {
  buildSunlightTerrainV2,
  sampleSunlightTerrainHeight,
  sampleSunlightCoastRadius,
  sampleSunlightCoastSignedDist,
  SUNLIGHT_BLANK_FLAT_MODE,
  CENTRAL_CONTINENT_DEV_FOCUS,
  L1_Y,
} from "./sunlightTerrainV2.js";
import { CENTRAL_CONTINENT_V2_ENABLED } from "../data/centralContinentLayout.js";
import {
  sampleContinentCoastSignedDist,
  sampleContinentCoastGradient,
  sampleContinentStreamAt,
} from "../continent/continentTerrain.js";
import { attachZeldaProp, ZELDA_ASSETS } from "../zeldaGame/zeldaAssetHub.js";
import { createSunlightLighthouse } from "./sunlightBuildingsV2.js";
import { randRange, lerp, clamp } from "../utils/utils.js";
import { worldDelta, worldDistance, nearestWorldPosition } from "./worldTopology.js";

/** Creates a natural irregular craggy rock / organic island cylinder geometry (NO flat artificial tubes!). */
function makeOrganicIslandGeo(topR, botR, height, radialSegs = 22, seed = 1.0, roughness = 0.14) {
  const geo = new THREE.CylinderGeometry(topR, botR, height, radialSegs, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.05) {
      const ang = Math.atan2(z, x);
      const n =
        Math.sin(ang * 3 + seed * 1.7) * 0.45 +
        Math.cos(ang * 5 - seed * 2.3) * 0.35 +
        Math.sin(ang * 7 + y * 0.25 + seed) * 0.2;
      const mult = 1 + n * roughness;
      pos.setX(i, x * mult);
      pos.setZ(i, z * mult);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// VISUAL_P2-2: outer safe islands & player-built word islands share the Sunlight Island V3 palette.
// One lazily-created material set for ALL outer islands (no per-island material churn).
let _outerIslandMats = null;
function getOuterIslandMaterials() {
  if (_outerIslandMats) return _outerIslandMats;
  const m = getSunlightMaterials();
  const P = SUNLIGHT_PALETTE;
  _outerIslandMats = {
    shore: m.vertexSmooth,       // createIslandShoreGeometry vertex-colored sand -> shallows -> seabed
    hill: new THREE.MeshLambertMaterial({ color: P.grassDark }),
    cliff: m.cliffMain,
  };
  return _outerIslandMats;
}

/** Shore base radius so the waterline (between shore rings 2 and 3, ~1.056 x baseR) sits near ir + 1.5. */
export function outerIslandShoreBaseR(ir) {
  return Math.round(((ir + 1.5) / 1.056) * 100) / 100;
}

const _outerTopGeoCache = new Map();
// Same ring profile as createIslandShoreGeometry: [radius scale of sampleShoreRadius, y]
const SHORE_PROFILE = [[0.72, 0.96], [0.92, 0.94], [1.0, 0.42], [1.08, -0.18], [1.22, -1.65], [1.42, -9.5]];
function shoreProfileY(t) {
  if (t <= SHORE_PROFILE[0][0]) return SHORE_PROFILE[0][1];
  for (let i = 1; i < SHORE_PROFILE.length; i++) {
    const [t1, y1] = SHORE_PROFILE[i];
    if (t <= t1) {
      const [t0, y0] = SHORE_PROFILE[i - 1];
      return y0 + (y1 - y0) * ((t - t0) / (t1 - t0));
    }
  }
  return SHORE_PROFILE[SHORE_PROFILE.length - 1][1];
}

/**
 * VISUAL_P2-2: walkable island top that blends into the shared shore mesh:
 * flat grass meadow (y = 1.85, unchanged walk height, edge ~ir-1.9) -> soft sand berm (shore anglers
 * at ir-1.4 keep standing on ~1.5m sand like before) -> toe that lands exactly ON the shore surface
 * (sampled along the SAME sampleShoreRadius contour, buried 8cm) so there is no lip, gap or grey skirt.
 * Raised player-built islands (rise > 0) continue the berm as a warm sandstone wall down to the beach.
 */
export function createOuterIslandTopGeometry(ir, baseR, seed, rise = 0, segs = 48) {
  const key = `${ir}_${baseR}_${seed}_${Math.round(rise * 100)}_${segs}`;
  if (_outerTopGeoCache.has(key)) return _outerTopGeoCache.get(key);
  const P = SUNLIGHT_PALETTE;
  const raised = rise > 0.05;
  // Each ring: (angle, shoreRadius) => [radius, y, colorHex]; local space of islandGrp (world y = local y + rise)
  const toe = (S) => {
    const T = Math.max(ir + 0.2, S * 0.92);
    return [T, shoreProfileY(T / S) - rise - 0.08];
  };
  const rings = [
    (a) => [(ir - 2.2) * (1 + 0.025 * Math.sin(a * 3 + seed)), 1.85, P.grassMain],
    (a) => [(ir - 1.9) * (1 + 0.02 * Math.sin(a * 3 + seed)), 1.8, P.grassLight],
    () => [ir - 1.2, 1.4, P.sand],
    ...(raised ? [() => [ir - 1.0, 1.15, P.cliffMain]] : []),
    (a, S) => { const [T, y] = toe(S); return [T, y, raised ? P.cliffDark : P.sandWet]; },
  ];
  const tmpC = new THREE.Color(P.grassLight);
  const verts = [0, 1.85, 0];
  const cols = [tmpC.r, tmpC.g, tmpC.b];
  for (let r = 0; r < rings.length; r++) {
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const S = sampleShoreRadius(a, baseR, seed);
      const [rad, y, hex] = rings[r](a, S);
      tmpC.setHex(hex);
      verts.push(Math.cos(a) * rad, y, Math.sin(a) * rad);
      const v = r <= 1 ? Math.sin(a * 5 + seed) * 0.03 : 0;
      cols.push(clamp(tmpC.r + v, 0, 1), clamp(tmpC.g + v, 0, 1), clamp(tmpC.b, 0, 1));
    }
  }
  const stride = segs + 1;
  const indices = [];
  for (let s = 0; s < segs; s++) indices.push(0, 1 + s + 1, 1 + s); // +Y meadow fan
  for (let r = 0; r < rings.length - 1; r++) {
    const rowA = 1 + r * stride;
    const rowB = 1 + (r + 1) * stride;
    for (let s = 0; s < segs; s++) {
      const i0 = rowA + s, i1 = i0 + 1, i2 = rowB + s, i3 = i2 + 1;
      indices.push(i0, i1, i2, i1, i3, i2); // outward / upward facing (same winding as shore mesh)
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.userData.shared = true;
  _outerTopGeoCache.set(key, geo);
  return geo;
}

/** Creates a natural displaced sea rock boulder (real coastal stone!). */
function makeSeaRockGeo(radius, seed = 1.0) {
  const geo = new THREE.DodecahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const n = 1 + (Math.sin(ang * 3 + seed) * 0.18 + Math.cos(y * 0.9 + seed * 2) * 0.15);
    pos.setXYZ(i, x * n, y * (y > 0 ? 0.78 : 1.35) * n, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds a lively NPC angler randomly selected from all 5 character models, holding a fishing rod & bobbing float! */
export function buildNpcAngler(skinIdx) {
  const skin = ANIMAL_SKINS[skinIdx % ANIMAL_SKINS.length];
  const root = new THREE.Group();
  const entry = { root, rodPivot: null, bobber: null, mixer: null, phase: randRange(0, Math.PI * 2) };

  if (skin.glb) {
    loadGLB(skin.glb, { targetHeight: 1.72, rotY: Math.PI }).then((model) => {
      if (!model || !root.parent) return;
      root.add(model);
      const clips = model.userData.animations || [];
      const idleClip = clips.find((c) => c.name === "idle") || clips[0];
      if (idleClip) {
        const mixer = new THREE.AnimationMixer(model);
        mixer.clipAction(idleClip).play();
        entry.mixer = mixer;
      }
    });
  } else {
    // Use the EXACT same full-detail Party Animals character model as the player (arms, legs, backpack, belt, cheeks, tail)!
    root.add(buildCuteAnimalRig(skin));
  }

  // Fishing rod angled forward (-Z) + visible line + floating red/white bobber
  const rodPivot = new THREE.Group();
  rodPivot.position.set(0.28, 0.85, -0.18);
  const rodMat = new THREE.MeshToonMaterial({ color: 0x8a5e34, gradientMap: getToonGradient() });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.026, 3.6, 6), rodMat);
  rod.position.set(0, 0.98, -1.32);
  rod.rotation.x = -0.95;
  rodPivot.add(rod);

  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 2.03, -2.78),
    new THREE.Vector3(0, -1.45, -3.6),
  ]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xdff5ff, transparent: true, opacity: 0.55 }));
  rodPivot.add(line);

  const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff5a5a }));
  bobber.position.set(0, -1.45, -3.6);
  rodPivot.add(bobber);

  root.add(rodPivot);
  // Subtle golden floating recruit diamond overhead so players spot hireable island NPCs!
  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: 0xffdf6b })
  );
  beacon.position.set(0, 2.38, 0);
  root.add(beacon);

  entry.rodPivot = rodPivot;
  entry.bobber = bobber;
  entry.line = line;
  entry.waterPoint = new THREE.Vector3();
  entry.beacon = beacon;
  return entry;
}

const KP = "./assets/models/kenney/pirate";
const KW = "./assets/models/kenney/watercraft";

const SALVAGE_TYPES = [
  { kind: "crate", label: "漂流木箱", url: `${KP}/crate.glb`, h: 0.72, ringColor: 0xffe066 },
  { kind: "barrel", label: "修船木桶", url: `${KP}/barrel.glb`, h: 0.82, ringColor: 0x6be396 },
  { kind: "chest", label: "海上宝箱", url: `${KP}/chest.glb`, h: 0.68, ringColor: 0x4ee6ff },
];

/**
 * Realistic, anatomically sculpted 3D marine predators facing +Z:
 * - shark: streamlined Lathe torpedo body, pale counter-shaded belly, jaws with white teeth, gill slits,
 *          curved sickle dorsal fin, wide pectoral wings & asymmetrical heterocercal swinging tail!
 * - eel: 4-segment articulated serpentine moray/electric eel with fanged jaws & continuous glowing dorsal/ventral fins!
 * - ancient: prehistoric armored abyssal Dunkleosteus leviathan with interlocking armor plates, shearing jaws & photophores!
 */
function buildPredatorVisual(spec) {
  const g = new THREE.Group();
  const grad = getToonGradient();
  const bodyMat = new THREE.MeshToonMaterial({ color: spec.body, gradientMap: grad });
  const bellyMat = new THREE.MeshToonMaterial({ color: spec.style === "ancient" ? 0x3b444f : 0xdce6ee, gradientMap: grad });
  const finMat = new THREE.MeshToonMaterial({
    color: spec.fin,
    emissive: spec.fin,
    emissiveIntensity: spec.style === "ancient" || spec.style === "eel" ? 0.42 : 0.12,
    gradientMap: grad,
    side: THREE.DoubleSide,
  });
  const toothMat = new THREE.MeshBasicMaterial({ color: 0xfafcff });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x10161e });
  const eyeMat = new THREE.MeshBasicMaterial({ color: spec.eye });
  const glowMat = new THREE.MeshBasicMaterial({
    color: spec.glow,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const segments = [];
  let tail = null;

  if (spec.style === "eel") {
    // 1. Elongated fanged moray/electric eel head (+Z)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 12), bodyMat);
    head.scale.set(0.72, 0.78, 1.55);
    head.position.set(0, 0.08, 1.55);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.2, 0.95), bellyMat);
    jaw.position.set(0, -0.22, 1.78);
    jaw.rotation.x = 0.24;
    for (let t = -2; t <= 2; t++) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 4), toothMat);
      fang.position.set(t * 0.09, -0.05, 2.2);
      fang.rotation.x = Math.PI;
      g.add(fang);
    }
    g.add(head, jaw);

    // 2. 4-segment articulated serpentine body that slithers smoothly!
    const segSizes = [
      [0.44, 0.5, 1.15, 0.55],
      [0.39, 0.45, 1.2, -0.55],
      [0.32, 0.38, 1.25, -1.65],
      [0.22, 0.28, 1.45, -2.75],
    ];
    for (const [rx, ry, rz, zPos] of segSizes) {
      const segGrp = new THREE.Group();
      segGrp.position.set(0, 0.04, zPos);
      const segMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), bodyMat);
      segMesh.scale.set(rx, ry, rz * 0.72);
      const dorsalRibbon = new THREE.Mesh(new THREE.BoxGeometry(0.08, ry * 1.4, rz * 1.08), finMat);
      dorsalRibbon.position.y = ry * 0.92;
      const ventralRibbon = new THREE.Mesh(new THREE.BoxGeometry(0.06, ry * 0.75, rz * 1.0), finMat);
      ventralRibbon.position.y = -ry * 0.72;
      // Glowing lateral electric nodes
      for (const sx of [-1, 1]) {
        const node = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), eyeMat);
        node.position.set(sx * rx * 0.95, 0.04, 0);
        segGrp.add(node);
      }
      segGrp.add(segMesh, dorsalRibbon, ventralRibbon);
      g.add(segGrp);
      segments.push(segGrp);
    }
    tail = segments[segments.length - 1];

    for (const sx of [-0.34, 0.34]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
      eye.position.set(sx, 0.24, 1.95);
      g.add(eye);
    }
  } else if (spec.style === "ancient") {
    // Prehistoric Armored Abyssal Dunkleosteus / Deep-Sea Leviathan!
    const profile = [
      new THREE.Vector2(0.04, -2.5),
      new THREE.Vector2(0.32, -1.8),
      new THREE.Vector2(0.68, -0.9),
      new THREE.Vector2(1.02, 0.0),
      new THREE.Vector2(1.12, 0.95),
      new THREE.Vector2(0.92, 1.85),
      new THREE.Vector2(0.38, 2.35),
      new THREE.Vector2(0.04, 2.55),
    ];
    const fuselageGeo = new THREE.LatheGeometry(profile, 14);
    fuselageGeo.rotateX(Math.PI / 2);
    const fuselage = new THREE.Mesh(fuselageGeo, bodyMat);
    fuselage.scale.set(1.05, 0.88, 1.0);
    g.add(fuselage);

    // Interlocking armored head plates & glowing crevices
    const armorCrown = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.55, 1.75), bodyMat);
    armorCrown.position.set(0, 0.62, 1.05);
    armorCrown.rotation.x = 0.18;
    const jawLower = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.36, 1.25), bellyMat);
    jawLower.position.set(0, -0.35, 1.55);
    jawLower.rotation.x = 0.22;
    for (const sx of [-0.46, 0, 0.46]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 4), toothMat);
      fang.position.set(sx, -0.05, 2.18);
      fang.rotation.x = Math.PI;
      g.add(fang);
    }
    // Twin glowing abyssal dorsal armor spines + lateral photophores
    for (let s = 0; s < 3; s++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.22 - s * 0.03, 1.25 - s * 0.15, 5), finMat);
      spine.position.set(0, 0.95 - s * 0.08, 0.45 - s * 0.95);
      spine.rotation.x = -0.38;
      g.add(spine);
    }
    for (const sx of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.65, 4), bodyMat);
      pec.scale.set(0.24, 1, 0.95);
      pec.position.set(sx * 1.15, -0.18, 0.65);
      pec.rotation.z = sx * -1.15;
      pec.rotation.y = sx * 0.35;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), eyeMat);
      eye.position.set(sx * 0.78, 0.34, 1.75);
      g.add(pec, eye);
      for (let p = 0; p < 4; p++) {
        const photo = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), finMat);
        photo.position.set(sx * (0.98 - p * 0.12), 0.12, 0.8 - p * 0.72);
        g.add(photo);
      }
    }
    // Massive forked abyssal tail fin
    tail = new THREE.Group();
    tail.position.set(0, 0.02, -2.35);
    const upLobe = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.85, 4), finMat);
    upLobe.scale.set(0.22, 1, 0.85);
    upLobe.position.set(0, 0.55, -0.58);
    upLobe.rotation.x = -0.82;
    const loLobe = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.4, 4), finMat);
    loLobe.scale.set(0.22, 1, 0.8);
    loLobe.position.set(0, -0.45, -0.45);
    loLobe.rotation.x = Math.PI + 0.82;
    tail.add(upLobe, loLobe);
    g.add(armorCrown, jawLower, tail);
  } else {
    // Realistic Great Reef Shark (暗礁凶鲨) — Lathe torpedo body, white underbelly, teeth, gills, scythe dorsal & shark tail!
    const profile = [
      new THREE.Vector2(0.02, -2.35),
      new THREE.Vector2(0.18, -1.75),
      new THREE.Vector2(0.48, -0.95),
      new THREE.Vector2(0.76, 0.0),
      new THREE.Vector2(0.82, 0.85),
      new THREE.Vector2(0.68, 1.6),
      new THREE.Vector2(0.34, 2.2),
      new THREE.Vector2(0.03, 2.55),
    ];
    const bodyGeo = new THREE.LatheGeometry(profile, 16);
    bodyGeo.rotateX(Math.PI / 2);
    const upperBody = new THREE.Mesh(bodyGeo, bodyMat);
    upperBody.scale.set(0.95, 0.85, 1.0);
    g.add(upperBody);

    // Counter-shaded pale white shark belly
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), bellyMat);
    belly.scale.set(0.88, 0.46, 2.25);
    belly.position.set(0, -0.26, 0.25);
    g.add(belly);

    // Recessed mouth & triangular white shark teeth!
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.45), darkMat);
    mouth.position.set(0, -0.22, 1.88);
    g.add(mouth);
    for (let t = -2; t <= 2; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 4), toothMat);
      tooth.position.set(t * 0.12, -0.14, 2.08 - Math.abs(t) * 0.05);
      tooth.rotation.x = Math.PI;
      g.add(tooth);
    }

    // Swept-back scythe dorsal fin (signature shark silhouette above waves!)
    const dorsalShape = new THREE.Shape();
    dorsalShape.moveTo(0, 0);
    dorsalShape.quadraticCurveTo(0.25, 1.05, -0.45, 1.65);
    dorsalShape.quadraticCurveTo(-0.35, 0.72, -0.95, 0);
    dorsalShape.closePath();
    const dorsalGeo = new THREE.ExtrudeGeometry(dorsalShape, { depth: 0.12, bevelEnabled: false });
    dorsalGeo.rotateY(Math.PI / 2);
    const dorsal = new THREE.Mesh(dorsalGeo, finMat);
    dorsal.position.set(-0.06, 0.45, 0.42);
    g.add(dorsal);

    // Paired pectoral wings, pelvic fins, gill slits & sharp eyes
    for (const sx of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.55, 4), finMat);
      pec.scale.set(0.18, 1, 0.9);
      pec.position.set(sx * 0.95, -0.18, 0.55);
      pec.rotation.z = sx * -1.25;
      pec.rotation.y = sx * 0.4;

      const pelvic = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 4), finMat);
      pelvic.scale.set(0.18, 1, 0.85);
      pelvic.position.set(sx * 0.45, -0.26, -0.85);
      pelvic.rotation.z = sx * -1.2;

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
      eye.position.set(sx * 0.48, 0.16, 1.82);

      // 3 dark gill slits behind head
      for (let gIdx = 0; gIdx < 3; gIdx++) {
        const gill = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.05), darkMat);
        gill.position.set(sx * 0.72, 0.0, 1.15 - gIdx * 0.16);
        g.add(gill);
      }
      g.add(pec, pelvic, eye);
    }

    // Asymmetrical heterocercal shark tail fin (tall upper lobe + lower lobe)
    tail = new THREE.Group();
    tail.position.set(0, 0.0, -2.25);
    const upperLobe = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.75, 4), finMat);
    upperLobe.scale.set(0.18, 1, 0.85);
    upperLobe.position.set(0, 0.56, -0.52);
    upperLobe.rotation.x = -0.85;
    const lowerLobe = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.05, 4), finMat);
    lowerLobe.scale.set(0.18, 1, 0.8);
    lowerLobe.position.set(0, -0.32, -0.35);
    lowerLobe.rotation.x = Math.PI + 0.88;
    tail.add(upperLobe, lowerLobe);
    g.add(tail);
  }

  const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.85, 22), glowMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  g.add(ring);

  return { group: g, tail, segments };
}

const REEF_CELL_SIZE = 160;

function reefRandom(cx, cz, seed) {
  let bits = Math.imul(cx, 0x9e3779b1) ^ Math.imul(cz, 0x85ebca77) ^ Math.imul(seed, 0xc2b2ae3d);
  bits = Math.imul(bits ^ (bits >>> 16), 0x7feb352d);
  bits = Math.imul(bits ^ (bits >>> 15), 0x846ca68b);
  return ((bits ^ (bits >>> 16)) >>> 0) / 4294967296;
}

function discardLocalMeshes(object, disposeMaterials = false) {
  object.traverse(node => {
    node.geometry?.dispose();
    if (disposeMaterials) node.material?.dispose();
  });
}


const OCEAN_FISH_PROFILE = [
  new THREE.Vector2(0.01, -0.55),
  new THREE.Vector2(0.11, -0.35),
  new THREE.Vector2(0.22, -0.05),
  new THREE.Vector2(0.24, 0.22),
  new THREE.Vector2(0.16, 0.44),
  new THREE.Vector2(0.02, 0.58),
];
let _sharedOceanFishBodyGeo = null;
let _sharedOceanFishTailGeo = null;
let _sharedOceanFishFinGeo = null;
let _sharedOceanFishEyeGeo = null;

function createStylizedOceanFishMesh({ color = 0x5be3f5, finColor = 0xfde047, scale = 1.0 } = {}) {
  if (!_sharedOceanFishBodyGeo) {
    _sharedOceanFishBodyGeo = new THREE.LatheGeometry(OCEAN_FISH_PROFILE, 10);
    _sharedOceanFishBodyGeo.rotateX(Math.PI / 2);
    _sharedOceanFishTailGeo = new THREE.ConeGeometry(0.18, 0.42, 4);
    _sharedOceanFishTailGeo.scale(0.22, 1, 0.9);
    _sharedOceanFishTailGeo.rotateX(-Math.PI / 2);
    _sharedOceanFishFinGeo = new THREE.ConeGeometry(0.12, 0.34, 4);
    _sharedOceanFishFinGeo.scale(0.2, 1, 0.85);
    _sharedOceanFishEyeGeo = new THREE.SphereGeometry(0.04, 6, 6);
  }
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.12 });
  const finMat = new THREE.MeshStandardMaterial({ color: finColor, roughness: 0.45 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x101820 });

  const body = new THREE.Mesh(_sharedOceanFishBodyGeo, bodyMat);
  body.scale.set(0.88, 1.05, 1.0);
  g.add(body);

  const dorsal = new THREE.Mesh(_sharedOceanFishFinGeo, finMat);
  dorsal.position.set(0, 0.24, -0.04);
  dorsal.rotation.x = -0.35;
  g.add(dorsal);

  const tail = new THREE.Mesh(_sharedOceanFishTailGeo, finMat);
  tail.position.set(0, 0, -0.66);
  g.add(tail);

  for (const sx of [-1, 1]) {
    const pec = new THREE.Mesh(_sharedOceanFishFinGeo, finMat);
    pec.position.set(sx * 0.22, -0.05, 0.12);
    pec.rotation.z = sx * -1.15;
    pec.rotation.y = sx * 0.35;
    const eye = new THREE.Mesh(_sharedOceanFishEyeGeo, eyeMat);
    eye.position.set(sx * 0.13, 0.06, 0.38);
    g.add(pec, eye);
  }

  g.scale.setScalar(scale);
  g.userData.tail = tail;
  return g;
}

export class OceanLifeManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.salvage = [];
    this.landmarks = []; // { mesh, radius, isIsland }
    this.safeMarkers = [];
    this.npcAnglers = [];
    this.stationedVisuals = new Map(); // customIslandId -> angler entries
    this.predators = [];
    this.shipPos = new THREE.Vector3();
    this.cargoSpawnCooldown = 0;
    this.vesselAttractTimer = 0;
    this.currentSeaTier = 1;
    this.reefCells = new Map();
    this.reefMined = {};
    this.reefCell = "";
    this.islandDefenses = new Map();

    this.initSafeZoneMarkers();
    this.initPickableSalvage();
    this.initReefMaterials();
    this.syncNaturalReefs(0, 0);
    this.nextRaider = 0;
    this.fixedReefs = new Map();
    this.schoolJumpPool = [];
    const schoolColors = [0x38bdf8, 0x34d399, 0xfbbf24];
    for (let i = 0; i < 24; i++) {
      const layerIdx = i % 3;
      const m = createStylizedOceanFishMesh({
        color: schoolColors[layerIdx],
        finColor: layerIdx === 2 ? 0xc084fc : 0xfef08a,
        scale: 0.85 + (i % 4) * 0.14,
      });
      m.visible = false;
      this.scene.add(m);
      this.schoolJumpPool.push({ mesh: m, phase: (i * 0.43) % (Math.PI * 2), layerIdx });
    }

    // Layered ambient stray fish pool (upper / mid / deep) — frozen in place when player is stationary
    this.ambientFishPool = [];
    this._lastAmbientAnchorX = null;
    this._lastAmbientAnchorZ = null;
    const layerPalette = [
      { layer: "upper", minD: 0.28, maxD: 0.72, color: 0x4ade80, fin: 0xfef08a },
      { layer: "mid", minD: 1.15, maxD: 1.85, color: 0x38bdf8, fin: 0x93c5fd },
      { layer: "deep", minD: 2.30, maxD: 3.35, color: 0x818cf8, fin: 0xc084fc },
    ];
    for (let i = 0; i < 24; i++) {
      const lp = layerPalette[i % 3];
      const m = createStylizedOceanFishMesh({
        color: lp.color,
        finColor: lp.fin,
        scale: 0.72 + (i % 5) * 0.11,
      });
      m.visible = false;
      this.scene.add(m);
      const ang = (i / 24) * Math.PI * 2;
      const dist = 16 + ((i * 19) % 56);
      this.ambientFishPool.push({
        mesh: m,
        layer: lp.layer,
        depthOffset: lp.minD + ((i * 7) % 10) * 0.04,
        phase: (i * 0.71) % (Math.PI * 2),
        speed: 0.38 + (i % 4) * 0.12,
        orbitR: 5 + (i % 4) * 2.2,
        anchorX: Math.cos(ang) * dist,
        anchorZ: Math.sin(ang) * dist,
      });
    }
  }

  /**
   * Builds real organic sculpted Safe Harbor Islands (真实避风安全岛) on the north (-Z) side of each Safe Zone!
   * Early islands are LARGE and bustling with random NPC anglers (chosen from all 5 character models) & fish market stalls!
   * Deeper sea zones have fewer, smaller remote islands.
   */
  initSafeZoneMarkers() {
    if (CENTRAL_CONTINENT_DEV_FOCUS) {
      const harbor0 = SAFE_ZONES.find((sz) => sz.id === "harbor_0");
      if (harbor0) this._buildSafeIslandNode(harbor0, 0);
      return;
    }
    SAFE_ZONES.forEach((sz, idx) => this._buildSafeIslandNode(sz, idx));
  }

  /** Builds a real organic sculpted Safe Island (works for both natural Safe Islands & Player-Built Custom Safe Islands!). */
  _buildSafeIslandNode(sz, idx = 0) {
    if (this.safeMarkers.some((m) => m.sz?.id === sz.id)) return;
    const grad = getToonGradient();
    // VISUAL_P2-2: island base / sand / grass / hill / boulder materials now come from the shared
    // SUNLIGHT_PALETTE set (getOuterIslandMaterials) instead of per-island grey toon materials.
    const woodMat = new THREE.MeshToonMaterial({ color: 0x825532, gradientMap: grad });
    const postMat = new THREE.MeshToonMaterial({ color: 0x5c3a21, gradientMap: grad });
    const awningMat = new THREE.MeshToonMaterial({ color: sz.isCustom ? 0x2d8fd9 : 0xd95043, gradientMap: grad });
    const lanternMat = new THREE.MeshBasicMaterial({ color: sz.isCustom ? 0xffe066 : 0x7effc6 });
    const haloMat = new THREE.MeshBasicMaterial({
      color: sz.isCustom ? 0xffd859 : 0x4ef2b0,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const g = new THREE.Group();
    g.position.set(sz.x, 0, sz.z);

    // Subtle sheltered bay perimeter ring on the water
    const ring = new THREE.Mesh(new THREE.RingGeometry(sz.radius - 0.8, sz.radius, 56), haloMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.14;
    ring.renderOrder = 3;
    if (!(sz.id === "harbor_0" && SUNLIGHT_BLANK_FLAT_MODE)) g.add(ring);

    const iz = sz.islandOffsetZ ?? -28;
    const ir = sz.islandR ?? 15.0;
    const rise = sz.isCustom ? getCustomIslandEngineering(sz).rise : 0;
    const seed = idx * 3.7 + 1.2;
    const islandGrp = new THREE.Group();
    islandGrp.position.set(0, rise, iz);

    if (sz.id === "harbor_0") {
      // Central Continent V2 (2km x 1.5km) or Sunlight Island V4 terrain assembly
      const v3Terrain = buildSunlightTerrainV2(islandGrp, ir);
      islandGrp.userData.continentHub = v3Terrain.userData.continentHub || null;
      islandGrp.userData.shoreFoam = v3Terrain.userData.shoreFoam;
      islandGrp.userData.terrainOccluders = v3Terrain.userData.occluders || [];
      this.continentHub = v3Terrain.userData.continentHub || null;
      this.zeldaGrassSea = v3Terrain.userData.zeldaGrassSea || null;
      this.zeldaScenics = v3Terrain.userData.zeldaScenics || null;
    } else {
      // VISUAL_P2-2: Sunlight Island V3 unified base (replaces the grey seabed cylinder skirt +
      // stacked sand / grass cylinders). Smooth shore: beach -> wet sand -> turquoise shallows ->
      // submerged seabed, sharing SUNLIGHT_PALETTE materials with the Sunlight Island.
      const om = getOuterIslandMaterials();
      const shoreBaseR = outerIslandShoreBaseR(ir);
      const shoreSeed = Math.round(seed * 100) / 100;

      // 1. Continuous shore + submerged seabed, anchored to the real sea level (even on raised custom islands)
      const shoreMesh = new THREE.Mesh(createIslandShoreGeometry(shoreBaseR, shoreSeed, 48), om.shore);
      shoreMesh.position.y = -rise;
      shoreMesh.receiveShadow = true;
      shoreMesh.userData.visualRole = "outerIslandShoreV3";
      islandGrp.add(shoreMesh);

      // 2+3. Contour-matched grass meadow (walk height y = 1.85 unchanged) + soft sand berm (+ sandstone wall if raised)
      const topMesh = new THREE.Mesh(createOuterIslandTopGeometry(ir, shoreBaseR, shoreSeed, rise, 48), om.shore);
      topMesh.receiveShadow = true;
      topMesh.userData.visualRole = "outerIslandTopV3";
      islandGrp.add(topMesh);

      // 4. Scenic rocky hill mound tucked cleanly on the far northern windbreak crest
      const northHill = new THREE.Mesh(makeOrganicIslandGeo(ir * 0.24, ir * 0.36, 3.6, 16, seed + 1.5, 0.22), om.hill);
      northHill.position.set(-ir * 0.14, 3.4, -ir * 0.56);
      islandGrp.add(northHill);

      // 5. Natural coastal boulders ringing only the far northern cliff edge (warm sandstone, V3 palette)
      for (let b = 0; b < 4; b++) {
        const ba = -Math.PI * 0.5 + (b - 1.5) * 0.42;
        const br = ir * 0.86;
        const boulder = new THREE.Mesh(makeSeaRockGeo(randRange(1.6, 2.8), seed + b * 2.1), om.cliff);
        boulder.position.set(Math.cos(ba) * br, 1.35, Math.sin(ba) * br);
        islandGrp.add(boulder);
      }

      // 6. Real sculpted Kenney coastal rocks & tower on the scenic north ridge
      loadGLB(`${KP}/rocks-sand-a.glb`, { targetHeight: ir * 0.36 }).then((m) => {
        if (m && islandGrp.parent) { m.position.set(ir * 0.36, 1.4, -ir * 0.52); islandGrp.add(m); }
      });
      const outerLh = createSunlightLighthouse();
      outerLh.scale.setScalar(Math.min(0.85, ir * 0.045));
      outerLh.position.set(-ir * 0.18, 4.8, -ir * 0.56);
      islandGrp.add(outerLh);
    }
    const palmSpots = sz.id === "harbor_0"
      ? [] // Stylized curved-frond Low-Poly palms built directly inside buildSunlightTerrainV2!
      : [
          [ir * 0.48, -ir * 0.26, 9.8, 1.82],
          [-ir * 0.52, -ir * 0.18, 8.6, 1.82],
          [ir * 0.42, ir * 0.26, 8.2, 1.82],
        ];
    for (const [px, pz, ph, py] of palmSpots) {
      attachZeldaProp(islandGrp, ZELDA_ASSETS.palmTree, {
        x: px, y: py - 0.08, z: pz, ry: randRange(0, 6.28), scale: ph / 5.65,
      });
    }
    if (sz.id !== "harbor_0") {
      // ZELDA_REBOOT_V2: Give each of the 5 outer safe islands an unforgettable signature Zelda silhouette!
      attachZeldaProp(islandGrp, ZELDA_ASSETS.oakTree, {
        x: -ir * 0.34, y: 1.76, z: -ir * 0.38, ry: seed, scale: 1.22,
      });
      attachZeldaProp(islandGrp, ZELDA_ASSETS.bush, {
        x: ir * 0.32, y: 1.78, z: ir * 0.14, ry: seed * 1.4, scale: 1.05,
      });
      if (sz.id === "harbor_1") {
        // 椰风渔村大岛: Lurelin thatched hut + beach parasol + seaside windmill silhouette
        attachZeldaProp(islandGrp, ZELDA_ASSETS.islandHut, { x: ir * 0.28, y: 1.82, z: -ir * 0.12, ry: -0.4, scale: 1.05 });
        attachZeldaProp(islandGrp, ZELDA_ASSETS.parasol, { x: -ir * 0.25, y: 1.82, z: ir * 0.32, ry: 0.6, scale: 1.1 });
      } else if (sz.id === "harbor_2") {
        // 翡翠珊瑚岛: Giant luminous twin-color Coral Archway!
        attachZeldaProp(islandGrp, ZELDA_ASSETS.coralArch, { x: ir * 0.18, y: 1.75, z: -ir * 0.28, ry: 0.35, scale: 1.35 });
        attachZeldaProp(islandGrp, ZELDA_ASSETS.parasol, { x: -ir * 0.30, y: 1.80, z: ir * 0.22, ry: -0.5, scale: 1.0 });
      } else if (sz.id === "harbor_3") {
        // 白沙珊瑚岛: Cozy seaside thatch pavilion + twin striped parasols
        attachZeldaProp(islandGrp, ZELDA_ASSETS.islandHut, { x: ir * 0.22, y: 1.80, z: -ir * 0.18, ry: 0.5, scale: 0.96 });
        attachZeldaProp(islandGrp, ZELDA_ASSETS.parasol, { x: -ir * 0.24, y: 1.80, z: ir * 0.25, ry: 0.2, scale: 1.08 });
      } else if (sz.id === "harbor_4") {
        // 风暴避浪岛: Dramatic rugged sea arch framing the stormy headland
        attachZeldaProp(islandGrp, ZELDA_ASSETS.seaArch, { x: ir * 0.12, y: 0.2, z: -ir * 0.55, ry: 0.2, scale: 0.42 });
      } else if (sz.id === "harbor_5") {
        // 月影孤渊岛: Glowing Sheikah-style Moonlit Rune Torii Shrine!
        attachZeldaProp(islandGrp, ZELDA_ASSETS.moonShrine, { x: 0, y: 1.82, z: -ir * 0.22, ry: 0, scale: 1.15 });
      }
    }

    const port = addPortBuildings(islandGrp, sz, ir);
    if (port.tavern) this.tavern = port.tavern;
    if (sz.id === "harbor_0") {
      this.harborInteriors = port.interiors || [];
      this.harborLandmarks = port.landmarks || null;
      this.sunlightV2Props = port.v2Props ? { ...port.v2Props, shoreFoam: islandGrp.userData.shoreFoam } : null;
      const v2Root = islandGrp.children.find((ch) => ch?.userData?.colliders);
      const rawTerrainCols = v2Root?.userData?.colliders || [];
      this.sunlightOccluders = [...(islandGrp.userData.terrainOccluders || []), ...(port.v2Props?.occluderRoots || [])];
      this.harborColliders = [...(port.colliders || []), ...rawTerrainCols].map((c) => {
        if ((typeof c.r === "number" && typeof c.ox === "number") || c.rotY) {
          return {
            ...c,
            ox: c.ox + sz.x,
            oz: c.oz + sz.z + iz,
          };
        }
        return {
          ...c,
          minX: c.minX + sz.x,
          maxX: c.maxX + sz.x,
          minZ: c.minZ + sz.z + iz,
          maxZ: c.maxZ + sz.z + iz,
        };
      });
    }

    // If Player-Built Custom Safe Island: permanently anchor the converted Tier 4/5 Grand Flagship beside the pier as the fixed harbor fortress!
    if (sz.isCustom) {
      const fort = new THREE.Group();
      fort.position.set(-ir * 0.72, 0.2, iz + ir + 2.2);
      fort.rotation.y = 0.28;
      const hullMat = new THREE.MeshToonMaterial({ color: sz.shipStage >= 4 ? 0x26384d : 0x6b3e22, gradientMap: grad });
      const deckGoldMat = new THREE.MeshToonMaterial({ color: 0xd9b36c, gradientMap: grad });
      const whiteMat = new THREE.MeshToonMaterial({ color: 0xf4f0e6, gradientMap: grad });
      const fHull = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 15.5), hullMat);
      fHull.position.y = 1.1;
      const fDeck = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.25, 14.8), deckGoldMat);
      fDeck.position.y = 2.58;
      const fCabin = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.8, 5.2), whiteMat);
      fCabin.position.set(0, 4.0, 2.4);
      const fMast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 10.5, 8), postMat);
      fMast.position.set(0, 7.6, -2.5);
      const fFlag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 2.8), new THREE.MeshBasicMaterial({ color: 0xffd859 }));
      fFlag.position.set(0, 11.8, -1.2);
      fort.add(fHull, fDeck, fCabin, fMast, fFlag);
      g.add(fort);
    }

    // Warm harbor lantern beacon (skipped on harbor_0 where A03 Sunlight Lighthouse & street lamps serve as landmarks!)
    const beaconGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), lanternMat);
    beaconGem.position.set(-3.4, 8.4, ir * 0.56);
    if (sz.id !== "harbor_0") {
      const beaconPole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 6.2, 8), postMat);
      beaconPole.position.set(-3.4, 4.9, ir * 0.56);
      islandGrp.add(beaconPole, beaconGem);
    }
    let harborLamp = null;
    if (sz.isCustom) {
      harborLamp = new THREE.PointLight(0xffd5a0, 260, ir * 2.8, 1.4);
      harborLamp.position.copy(beaconGem.position);
      harborLamp.visible = false;
      islandGrp.add(harborLamp);
    }

    // 8. Wooden Fishing Pier extending south into the calm sheltered harbor bay!
    // (Skipped on harbor_0 when SUNLIGHT_BLANK_FLAT_MODE is enabled — clean flat island only)
    if (!(sz.id === "harbor_0" && SUNLIGHT_BLANK_FLAT_MODE)) {
      const pierLen = 10.8;
      const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.36, pierLen), woodMat);
      pierDeck.position.set(0, 1.27 + rise, iz + ir + 2.0);
      g.add(pierDeck);

      for (const px of [-2.4, 2.4]) {
        for (const pz of [iz + ir - 1.5, iz + ir + 2.5, iz + ir + 6.6]) {
          const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 12 + rise, 7), postMat);
          pile.position.set(px, -4.3 + rise / 2, pz);
          g.add(pile);
        }
        const tipLamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), lanternMat);
        tipLamp.position.set(px, 2.35 + rise, iz + ir + 6.6);
        g.add(tipLamp);
      }

      if (rise > 0) {
        const ladderZ = iz + ir + 7.48;
        const ladderHeight = rise + 2.7;
        for (const x of [1.1, 2.1]) {
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, ladderHeight, 6), woodMat);
          rail.position.set(x, ladderHeight / 2 - 0.9, ladderZ);
          g.add(rail);
        }
        for (let y = -0.6; y < rise + 1.48; y += 0.32) {
          const rung = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.07, 0.11), woodMat);
          rung.position.set(1.6, y, ladderZ);
          g.add(rung);
        }
      }

      // Glowing golden Mooring Berth Ring right beside the wooden pier tip
      const dockRing = new THREE.Mesh(
        new THREE.RingGeometry(6.2, 7.1, 36),
        new THREE.MeshBasicMaterial({
          color: 0xffdf73,
          transparent: true,
          opacity: 0.48,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      dockRing.rotation.x = -Math.PI / 2;
      dockRing.position.set(0, 0.16, iz + ir + 6.8);
      dockRing.renderOrder = 4;
      g.add(dockRing);
    }

    // 9. Lively Recruitable Island NPCs (removed on harbor_0 in blank flat mode)
    const npcCount = (sz.isCustom || (sz.id === "harbor_0" && SUNLIGHT_BLANK_FLAT_MODE)) ? 0 : Math.max(2, sz.npcCount ?? 2);
    for (let n = 0; n < npcCount; n++) {
      const randSkinIdx = Math.floor(Math.random() * ANIMAL_SKINS.length);
      const npc = buildNpcAngler(randSkinIdx);
      if (n === 0) {
        const z = sz.id === "harbor_0" ? iz + ir + 3.2 : iz + ir + 5;
        this.positionIslandAngler(npc, sz, g, -1.85, z, 0, 1, rise + 1.45);
        if (sz.id === "harbor_0") {
          const exMat = new THREE.MeshBasicMaterial({ color: 0xffd54f });
          const exGrp = new THREE.Group();
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.18), exMat);
          bar.position.y = 0.42;
          const dot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), exMat);
          dot.position.y = 0.0;
          exGrp.add(bar, dot);
          exGrp.position.set(0, 2.15, 0);
          npc.root.add(exGrp);
        }
      } else {
        const angle = n / npcCount * Math.PI * 2;
        this.positionShoreAngler(npc, sz, g, angle, rise);
      }
      npc.recruit = rollCrewProfile(sz, randSkinIdx, ANIMAL_SKINS[randSkinIdx]?.name);
      this.npcAnglers.push(npc);
    }

    if (sz.id === "harbor_0" && !SUNLIGHT_BLANK_FLAT_MODE) {
      const owner = buildCuteAnimalRig({ ...ANIMAL_SKINS[0], tunic: 0x235983, cap: 0x163b60, scarf: 0xffc45e });
      owner.name = "阳光岛主";
      owner.scale.setScalar(1.38);
      owner.position.set(1.72, 1.45, iz + ir + 0.55);
      owner.rotation.y = Math.PI;
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), new THREE.MeshBasicMaterial({ color: 0x74eaff }));
      marker.position.y = 2.03;
      owner.add(marker);
      g.add(owner);
      this.islandOwner = owner;
    } else if (sz.id === "harbor_0") {
      this.islandOwner = null;
    }

    g.add(islandGrp);
    this.group.add(g);
    this.safeMarkers.push({ group: g, ring, sz, harborLamp, port });

    // Solid collision for the Safe Island rock body
    const colliderAnchor = new THREE.Object3D();
    colliderAnchor.position.set(sz.x, 0, sz.z + iz);
    this.landmarks.push({ mesh: colliderAnchor, radius: ir + 0.8, isIsland: true, isSafeIsland: true, islandId: sz.id, label: sz.name });
  }

  getPortNode(islandId, type) {
    return this.safeMarkers.find(marker => marker.sz.id === islandId)?.port[type];
  }

  syncCustomIslands(islands) {
    const current = new Set(islands);
    for (const { sz, group } of this.safeMarkers) {
      if (!sz.isCustom || current.has(sz)) continue;
      this.group.remove(group);
      const defense = this.islandDefenses.get(sz.id);
      if (defense) this.group.remove(defense.group);
      this.islandDefenses.delete(sz.id);
      this.stationedVisuals.delete(sz.id);
      this.npcAnglers = this.npcAnglers.filter(npc => npc.islandId !== sz.id);
      this.landmarks = this.landmarks.filter(lm => lm.islandId !== sz.id);
    }
    this.safeMarkers = this.safeMarkers.filter(({ sz }) => !sz.isCustom || current.has(sz));
    for (const island of islands) this.addCustomSafeIsland(island);
    for (const rocks of this.reefCells.values()) for (const rock of rocks) this.removeFishingRock(rock);
    this.reefCells.clear();
    this.reefCell = "";
  }

  addCustomSafeIsland(customIsland) {
    this._buildSafeIslandNode(customIsland, 20 + this.safeMarkers.length);
    this.syncCustomIslandCrewVisuals(customIsland);
    this.addIslandBreakwater(customIsland);
  }

  addIslandBreakwater(island) {
    if (!island.breakwater || this.islandDefenses.has(island.id)) return;
    const group = new THREE.Group();
    const centerZ = island.z + (island.islandOffsetZ ?? -25);
    const radius = ISLAND_REEF.radius;
    const crest = getCustomIslandEngineering(island).breakwaterCrest;
    for (let i = 0; i < 20; i++) {
      const angle = i * Math.PI / 10;
      if (Math.cos(angle) > Math.cos(ISLAND_REEF.entranceHalfAngle)) continue;
      const geo = makeSeaRockGeo(7.1, i * 2.13 + 1);
      geo.computeBoundingBox();
      const { min, max } = geo.boundingBox;
      const rock = new THREE.Mesh(geo, this.reefLightMat);
      const top = crest + (i % 3) * 0.35;
      rock.scale.y = (top + 2.8) / (max.y - min.y);
      rock.position.set(island.x + Math.sin(angle) * radius, top - max.y * rock.scale.y, centerZ + Math.cos(angle) * radius);
      rock.rotation.y = angle;
      group.add(rock);
      this.landmarks.push({ mesh: rock, radius: 4.9, isIsland: true, islandId: island.id, label: "护岛围礁" });
    }
    const guardMesh = new THREE.Group();
    const fishGeometry = new THREE.ConeGeometry(0.58, 3, 5);
    const fishMaterial = new THREE.MeshBasicMaterial({ color: 0x61e4a6 });
    for (let i = 0; i < 8; i++) {
      const fish = new THREE.Mesh(fishGeometry, fishMaterial);
      fish.rotation.x = Math.PI / 2;
      const pivot = new THREE.Group();
      pivot.add(fish);
      guardMesh.add(pivot);
    }
    guardMesh.visible = false;
    group.add(guardMesh);
    this.group.add(group);
    this.islandDefenses.set(island.id, { island, centerZ, group, guardMesh });
  }

  updateGuardFish(shipX, shipZ, waveTime, waveScale) {
    const now = Date.now();
    const nearby = [];
    for (const { island, centerZ, guardMesh } of this.islandDefenses.values()) {
      const near = worldDistance({ x: island.x, z: centerZ }, { x: shipX, z: shipZ });
      const mature = hasMatureGuardFish(island, now);
      guardMesh.visible = island.guardFryReadyAt > 0 && near < 180;
      if (mature && near < 175) nearby.push({ island, centerZ });
      if (!guardMesh.visible) continue;
      for (let i = 0; i < guardMesh.children.length; i++) {
        const fish = guardMesh.children[i];
        const phase = waveTime * (mature ? 0.46 : 0.24) + i * Math.PI / 4;
        const radius = ISLAND_REEF.radius - 1.5 + Math.sin(phase * 3) * 1.7;
        const x = island.x + Math.sin(phase) * radius;
        const z = centerZ + Math.cos(phase) * radius;
        fish.position.set(x, sampleWaveHeight(x, z, waveTime, waveScale) - (mature ? 0.28 : 0.67), z);
        fish.rotation.y = Math.PI / 2 + phase;
        fish.scale.setScalar(mature ? 1 : 0.38);
      }
    }
    return nearby;
  }

  /** Removes a Sea Fishing Rock once converted into a Player-Built Custom Safe Island. */
  removeFishingRock(rockLm) {
    if (!rockLm) return;
    rockLm.converted = true;
    rockLm.occupiedBy = null;
    if (rockLm.mesh?.parent === this.group) {
      this.group.remove(rockLm.mesh);
      discardLocalMeshes(rockLm.mesh);
      rockLm.fishRing.material.dispose();
    }
    const idx = this.landmarks.indexOf(rockLm);
    if (idx >= 0) this.landmarks.splice(idx, 1);
  }

  positionIslandAngler(npc, island, group, x, z, outX, outZ, height) {
    npc.root.position.set(x, height, z);
    npc.root.rotation.y = Math.atan2(-outX, -outZ);
    group.add(npc.root);
    npc.islandId = island.id;
    npc.sz = island;
    npc.worldX = island.x + x;
    npc.worldZ = island.z + z;
    npc.waterX = npc.worldX + outX * 8;
    npc.waterZ = npc.worldZ + outZ * 8;
  }

  positionShoreAngler(npc, island, group, angle, rise) {
    const x = Math.sin(angle);
    const z = Math.cos(angle);
    if (island.id === "harbor_0") {
      // Place all Sunlight Island NPC anglers strictly on outer perimeter crescent beaches/reefs
      // facing outward to open ocean (NEVER inland or at the inner farmed fish pond!)
      const shoreAngle = Math.atan2(z, x);
      const shoreR = sampleSunlightCoastRadius(shoreAngle);
      const standR = Math.max(24.0, shoreR - 3.2);
      const lx = x * standR;
      const lz = z * standR;
      const h = sampleSunlightTerrainHeight(lx, lz);
      const standY = h.valid ? h.y : L1_Y;
      this.positionIslandAngler(npc, island, group, lx, (island.islandOffsetZ ?? -54) + lz, x, z, standY);
      // Guarantee bobber lands cleanly on open ocean surface outside irregular coastline!
      const waterR = shoreR + 7.5;
      npc.waterX = island.x + x * waterR;
      npc.waterZ = island.z + (island.islandOffsetZ ?? -54) + z * waterR;
      return;
    }
    const shore = (island.islandR ?? 15) - 1.4;
    this.positionIslandAngler(npc, island, group, x * shore, (island.islandOffsetZ ?? -28) + z * shore,
      x, z, 1.45 + rise);
    const waterR = (island.islandR ?? 15) + 6.5;
    npc.waterX = island.x + x * waterR;
    npc.waterZ = island.z + (island.islandOffsetZ ?? -28) + z * waterR;
  }

  animateIslandAngler(npc, dt, waveTime, waveScale) {
    if (!npc.root.visible) return;
    npc.phase += dt * 2.1;
    npc.rodPivot.rotation.x = Math.sin(npc.phase) * 0.045;
    npc.rodPivot.updateMatrixWorld(true);
    npc.waterPoint.set(npc.waterX, sampleWaveHeight(npc.waterX, npc.waterZ, waveTime, waveScale) + 0.06, npc.waterZ);
    npc.rodPivot.worldToLocal(npc.waterPoint);
    npc.bobber.position.copy(npc.waterPoint);
    const position = npc.line.geometry.attributes.position;
    position.setXYZ(1, npc.waterPoint.x, npc.waterPoint.y, npc.waterPoint.z);
    position.needsUpdate = true;
    npc.line.frustumCulled = false;
    npc.mixer?.update(dt);
  }

  /** Places visiting settlers on the shore when their ship reaches the dock. */
  addSettlerNpcToIsland(sz, recruit) {
    // Central Continent V3 uses dedicated continent NPCs; skip legacy 46m Sunlight Island shore NPCs so none float on sea!
    if (CENTRAL_CONTINENT_V2_ENABLED && sz?.id === "harbor_0") return;
    const marker = this.safeMarkers.find((m) => m.sz?.id === sz.id);
    if (!marker) return;
    const npc = buildNpcAngler(recruit.skinIdx ?? 0);
    const rise = sz.isCustom ? getCustomIslandEngineering(sz).rise : 0;
    this.positionShoreAngler(npc, sz, marker.group, randRange(0.55, Math.PI * 2 - 0.55), rise);
    npc.recruit = recruit;
    this.npcAnglers.push(npc);
  }

  syncCustomIslandCrewVisuals(customIsland) {
    const marker = this.safeMarkers.find((m) => m.sz?.id === customIsland.id);
    if (!marker) return;
    for (const npc of this.stationedVisuals.get(customIsland.id) || []) marker.group.remove(npc.root);
    const list = customIsland.stationedCrew || [];
    const rise = getCustomIslandEngineering(customIsland).rise;
    const visuals = list.map((member, i) => {
      const npc = buildNpcAngler(member.skinIdx ?? 0);
      npc.beacon?.material.color.setHex(0x5cffb0);
      const angle = 0.62 + (i / Math.max(1, list.length - 1)) * (Math.PI * 2 - 1.24);
      this.positionShoreAngler(npc, customIsland, marker.group, angle, rise);
      return npc;
    });
    this.stationedVisuals.set(customIsland.id, visuals);
  }

  getHarborLight(x, z) {
    let nearest = null;
    let nearestDistance = 120;
    let lamp = null;
    for (const { sz, harborLamp } of this.safeMarkers) {
      if (!sz.isCustom) continue;
      harborLamp.visible = false;
      const centerZ = sz.z + (sz.islandOffsetZ ?? -25) * 0.6;
      const distance = worldDistance({ x: sz.x, z: centerZ }, { x, z });
      if (distance >= nearestDistance) continue;
      nearestDistance = distance;
      const nearPt = nearestWorldPosition({ x, z }, { x: sz.x, z: centerZ });
      nearest = { x: nearPt.x, z: nearPt.z, radius: 72 };
      lamp = harborLamp;
    }
    if (lamp) lamp.visible = true;
    return nearest;
  }

  _isNearAnySafeZone(x, z, pad = 20, naturalOnly = false) {
    for (const sz of naturalOnly ? SAFE_ZONES : getAllSafeZones()) {
      const r = sz.radius + pad;
      if (worldDistance({ x, z }, sz) < r) return sz;
    }
    return null;
  }

  initPickableSalvage() {
    if (CENTRAL_CONTINENT_DEV_FOCUS) return;
    // Scarce, tactical ocean salvage pool (only 6 total: 2 crates, 2 healing barrels, 2 chests)
    // so barrels & materials feel genuinely valuable across a 10+ hour progression!
    for (let i = 0; i < 6; i++) {
      const def = SALVAGE_TYPES[i % SALVAGE_TYPES.length];
      const slot = new THREE.Group();

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.65, 0.85, 24),
        new THREE.MeshBasicMaterial({
          color: def.ringColor,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      ring.renderOrder = 4;
      slot.add(ring);

      this.placeSalvageOnWave(slot, 0, 0, 75, 195);
      this.group.add(slot);

      const entry = { mesh: slot, ring, def, bobOffset: randRange(0, 6.28) };
      this.salvage.push(entry);

      loadGLB(def.url, { targetHeight: def.h }).then((m) => {
        if (m && slot.parent) slot.add(m);
      });
    }
  }

  placeSalvageOnWave(mesh, cx, cz, minAhead = 80, maxAhead = 205) {
    mesh.position.set(cx + randRange(-78, 78), 0, cz - randRange(minAhead, maxAhead));
    mesh.rotation.y = randRange(0, Math.PI * 2);
  }

  syncFixedFishingReefs(islands) {
    if (CENTRAL_CONTINENT_DEV_FOCUS) {
      for (const old of this.fixedReefs.values()) this.removeFishingRock(old);
      this.fixedReefs.clear();
      return;
    }
    for (const [i, def] of [STARTER_REEF, ...FIXED_REEFS].entries()) {
      const built = islands.some(island => island.sourceReef === def.id ||
        Math.hypot(island.x - def.x, island.z + (island.islandOffsetZ ?? -25) - def.z) < 28);
      const old = this.fixedReefs.get(def.id);
      if (built && old) {
        this.removeFishingRock(old);
        this.fixedReefs.delete(def.id);
      } else if (!built && !old) {
        const profile = reefProfile(def);
        const reef = this.buildNaturalReef(def.x, def.z, profile.tier, 5 + i * 7.25);
        reef.reefProfile = profile;
        reef.label = profile.name;
        reef.fixed = true;
        reef.tutorial = def.id === STARTER_REEF.id;
        this.fixedReefs.set(def.id, reef);
      }
    }
    for (const reef of this.fixedReefs.values()) this.applyReefDepletion(reef);
  }

  applyReefDepletion(rock) {
    const depleted = (this.reefMined[rock.reefProfile.id] ?? 0) >= REEF_STONE_LIMIT;
    rock.depleted = rock.reefProfile.depleted = depleted;
    rock.mesh.visible = rock.isIsland = !depleted;
    rock.label = rock.reefProfile.name + (depleted ? "（旧礁渔场）" : "");
  }

  initReefMaterials() {
    const gradientMap = getToonGradient();
    this.reefDarkMat = new THREE.MeshToonMaterial({ color: 0x555e63, gradientMap });
    this.reefLightMat = new THREE.MeshToonMaterial({ color: 0x737875, gradientMap });
  }

  syncNaturalReefs(x, z) {
    if (CENTRAL_CONTINENT_DEV_FOCUS) return;
    const cx = Math.floor(x / REEF_CELL_SIZE);
    const cz = Math.floor(z / REEF_CELL_SIZE);
    const pivot = cx + ":" + cz;
    if (this.reefCell === pivot) return;
    this.reefCell = pivot;

    const needed = new Set();
    for (let ix = cx - 2; ix <= cx + 2; ix++) {
      for (let iz = cz - 2; iz <= cz + 2; iz++) {
        const cell = ix + ":" + iz;
        needed.add(cell);
        if (this.reefCells.has(cell)) continue;
        this.reefCells.set(cell, this.buildReefCell(ix, iz));
      }
    }
    for (const [cell, rocks] of this.reefCells) {
      if (needed.has(cell)) continue;
      for (const rock of rocks) this.removeFishingRock(rock);
      this.reefCells.delete(cell);
    }
  }

  buildReefCell(cx, cz) {
    const rocks = [];
    const spacing = REEF_CELL_SIZE / 2;
    const candidates = [[0, 0], [1, 0], [0, 1], [1, 1]];
    for (const [i, [qx, qz]] of candidates.entries()) {
      const x = cx * REEF_CELL_SIZE + (qx + 0.2 + reefRandom(cx, cz, i * 4 + 1) * 0.6) * spacing;
      const z = cz * REEF_CELL_SIZE + (qz + 0.2 + reefRandom(cx, cz, i * 4 + 2) * 0.6) * spacing;
      const depth = getVoyageZoneAt(x, z).maxFishSizeTier;
      if (i >= depth - 1 || this._isNearAnySafeZone(x, z, 24)
          || FIXED_REEFS.some(reef => Math.hypot(reef.x - x, reef.z - z) < 48)) continue;
      const profile = reefProfile({
        id: "reef:" + cx + ":" + cz + ":" + i,
        name: "外海礁 " + cx + " / " + cz + " · " + (i + 1),
        x, z, bank: ((cx + cz + i) % 4 + 4) % 4,
      });
      const rock = this.buildNaturalReef(x, z, depth, reefRandom(cx, cz, i * 4 + 3) * 20);
      rock.reefProfile = profile;
      rock.label = profile.name;
      this.applyReefDepletion(rock);
      rocks.push(rock);
    }
    return rocks;
  }

  buildNaturalReef(x, z, depth, seed) {
    const slot = new THREE.Group();
    slot.position.set(x, 0, z);
    slot.rotation.y = seed;
    const rockR = 4.9 + depth * 0.48 + (seed % 2);
    const foundation = new THREE.Mesh(makeOrganicIslandGeo(rockR * 0.9, rockR * 1.65, 20, 12, seed, 0.22), this.reefDarkMat);
    foundation.position.y = -9.2;
    const boulder = new THREE.Mesh(makeSeaRockGeo(rockR * 0.92, seed + 1), this.reefLightMat);
    boulder.position.y = 1.4;
    const side = new THREE.Mesh(makeSeaRockGeo(rockR * 0.55, seed + 2), this.reefDarkMat);
    side.position.set(rockR * 0.55, 0.7, rockR * 0.35);
    const fishRing = new THREE.Mesh(
      new THREE.RingGeometry(rockR + 7.5, rockR + 8.3, 28),
      new THREE.MeshBasicMaterial({ color: 0x5ce8ff, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
    );
    fishRing.rotation.x = -Math.PI / 2;
    fishRing.position.y = 0.16;
    fishRing.renderOrder = 3;
    slot.add(foundation, boulder, side, fishRing);
    this.group.add(slot);
    const rock = { mesh: slot, radius: rockR + 0.6, depth, isIsland: true, isFishingRock: true, fishRing, occupiedBy: null, label: "海礁巨石" };
    this.landmarks.push(rock);
    return rock;
  }

  /** Returns the Sea Rock if the vessel is close enough to moor & fish next to it! */
  getNearFishingRock(x, z, shipStage = 0) {
    this.syncNaturalReefs(x, z);
    const pad = 13.5 + shipStage * 2.8;
    for (const lm of this.landmarks) {
      if (!lm.isFishingRock || lm.converted) continue;
      const r = lm.radius + pad;
      if (worldDistance({ x, z }, lm.mesh.position) <= r) return lm;
    }
    return null;
  }

  removePredator(predator) {
    this.group.remove(predator.mesh);
    discardLocalMeshes(predator.mesh, true);
    this.predators.splice(this.predators.indexOf(predator), 1);
  }

  spawnPredator(seaTier, centerX, centerZ, harborRaid, index, ambientPatrol = false, islandRaid = null) {
    const species = getRegionalHostileFish(seaTier);
    const spec = species[(harborRaid ? index : this.nextRaider++) % species.length];
    const { group, tail, segments } = buildPredatorVisual(spec);
    const angle = harborRaid ? Math.PI / 2 + (index - 2.5) * 0.31 : randRange(0, Math.PI * 2);
    const distance = islandRaid ? 76 + index * 9 : harborRaid ? 20 + index * 3 : randRange(45, 72);
    group.position.set(centerX + Math.cos(angle) * distance, 0, centerZ + Math.sin(angle) * distance);
    this.group.add(group);
    this.predators.push({
      mesh: group, spec, tail, segments: segments || [], harborRaid, ambientPatrol, islandRaid,
      state: ambientPatrol ? "patrol" : "charge", timer: 8, orbitAngle: angle, orbitRadius: randRange(28, 48),
      wiggleT: randRange(0, 6), retreatDir: new THREE.Vector2(1, 0),
    });
  }

  syncPredators(seaTier, shipX, shipZ, context, dt) {
    if (CENTRAL_CONTINENT_DEV_FOCUS) {
      for (const p of [...this.predators]) this.removePredator(p);
      this.vesselAttractTimer = 0;
      return;
    }
    if (seaTier !== this.currentSeaTier) {
      for (const p of [...this.predators]) if (!p.harborRaid && !p.islandRaid) this.removePredator(p);
      this.currentSeaTier = seaTier;
    }
    const raid = context?.harborRaid;
    const rawPatrolTarget = seaTier >= 3 && !context?.inSafeZone ? Math.min(5, seaTier - 1) : 0;
    const overload = Math.max(0, context?.overload ?? context?.cargoSize ?? 0);
    const rawCargoTotal = overload > 0 ? Math.min(8, Math.max(1, Math.ceil(overload / 5))) : 0;
    const vesselOutInSea = !context?.inSafeZone && !context?.onIsland;
    if (vesselOutInSea && (rawCargoTotal > 0 || rawPatrolTarget > 0)) {
      this.vesselAttractTimer += dt;
    } else {
      this.vesselAttractTimer = 0;
    }
    // Surfboard & boats only start attracting fish after 15 seconds out on the water
    const attractReady = this.vesselAttractTimer >= 15;
    const patrolTarget = attractReady ? rawPatrolTarget : 0;
    const cargoTotal = attractReady ? rawCargoTotal : 0;
    const cargoTarget = Math.min(12, cargoTotal);
    const raidTarget = raid?.remaining ?? 0;
    const patrolFish = this.predators.filter(p => p.ambientPatrol);
    const cargoFish = this.predators.filter(p => !p.harborRaid && !p.ambientPatrol && !p.islandRaid);
    const portFish = this.predators.filter(p => p.harborRaid);
    for (const p of cargoFish.slice(cargoTarget)) this.removePredator(p);
    for (const p of patrolFish.slice(patrolTarget)) this.removePredator(p);
    for (const p of portFish.slice(raidTarget)) this.removePredator(p);
    this.cargoSpawnCooldown = Math.max(0, this.cargoSpawnCooldown - dt);
    if (this.cargoSpawnCooldown === 0) {
      for (let i = cargoFish.length; i < cargoTarget; i++) this.spawnPredator(seaTier, shipX, shipZ, false, i);
      for (let i = patrolFish.length; i < patrolTarget; i++) this.spawnPredator(seaTier, shipX, shipZ, false, i, true);
    }
    for (let i = portFish.length; i < raidTarget; i++) this.spawnPredator(2, raid.x, raid.z, true, i);
  }

  syncIslandRaids(islands, x, z, active, dt) {
    if (CENTRAL_CONTINENT_DEV_FOCUS) return null;
    const eligible = islands.filter(island => !island.breakwater && Math.hypot(island.x - x, island.z - z) < 165);
    const island = eligible.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    for (const p of [...this.predators]) {
      if (p.islandRaid && p.islandRaid !== island) this.removePredator(p);
    }
    if (!active || !island) return null;
    const siege = island.siege ??= { integrity: 100, clock: 0, remaining: 0, wave: 0 };
    const tier = Math.max(2, getVoyageZoneAt(island.x, island.z).maxFishSizeTier);
    let started = false;
    if (siege.remaining === 0) {
      siege.clock += dt;
      if (siege.clock >= 48) {
        siege.clock = 0;
        siege.wave++;
        siege.remaining = Math.min(5, 2 + Math.max(1, tier - 1) + Math.floor(siege.wave / 3));
        started = true;
      }
    }
    const visibleCount = this.predators.filter(p => p.islandRaid === island).length;
    for (let i = visibleCount; i < siege.remaining; i++) {
      this.spawnPredator(tier, island.x, island.z + (island.islandOffsetZ ?? -25), false, i, false, island);
    }
    return started ? island : null;
  }

  /**
   * Returns true if world point (x, z) lies on dry land (any Safe Island, wooden pier, or solid Sea Rock).
   * Used to prevent fishing hooks from catching fish on dry land!
   */
  isPointOnLand(x, z) {
    for (const lm of this.landmarks) {
      if (!lm.isIsland) continue;
      const dx = x - lm.mesh.position.x;
      const dz = z - lm.mesh.position.z;
      if (lm.islandId === "harbor_0") {
        if (CENTRAL_CONTINENT_V2_ENABLED) {
          // Mountain stream channel is swimmable & fishable water (NOT blocking dry land!)
          const st = sampleContinentStreamAt(x, z);
          if (st && st.inChannel) return false;
          if (sampleContinentCoastSignedDist(x, z) <= 0.4) return true;
        } else if (Math.hypot(dx, dz) < 64 && sampleSunlightCoastSignedDist(dx, dz) <= 0.4) {
          return true;
        }
        continue;
      }
      if (dx * dx + dz * dz <= lm.radius * lm.radius) return true;
    }
    for (const sz of getAllSafeZones()) {
      if (sz.id === "harbor_0" && CENTRAL_CONTINENT_V2_ENABLED) continue;
      const iz = sz.z + (sz.islandOffsetZ ?? -28);
      const ir = sz.islandR ?? 15.0;
      if (Math.abs(x - sz.x) <= 2.9 && z >= iz + ir - 3.2 && z <= iz + ir + 7.4) return true;
    }
    return false;
  }

  /**
   * Solid island collision! Pushes the ship smoothly out of any island rock base
   * and returns collision info if impacted so the ship stops & takes hull damage.
   */
  getSolidObstacles(shipX, shipZ) {
    this.syncNaturalReefs(shipX, shipZ);
    const anchor = { x: shipX, z: shipZ };
    const out = [];
    for (const lm of this.landmarks) {
      if (!lm.isIsland) continue;
      // Central Continent V2 uses exact SDF shoreline collision in resolveIslandCollision (supports deep harbor bay entry!)
      if (lm.islandId === "harbor_0" && CENTRAL_CONTINENT_V2_ENABLED) continue;
      const pos = nearestWorldPosition(anchor, lm.mesh.position);
      out.push({
        x: pos.x,
        z: pos.z,
        radius: lm.radius,
        topY: lm.topY ?? (lm.radius <= 6 ? 2.1 : 6.0),
        label: lm.label || "海礁",
      });
    }
    return out;
  }

  resolveIslandCollision(shipX, shipZ, shipRadius = 3.2) {
    this.syncNaturalReefs(shipX, shipZ);
    let x = shipX;
    let z = shipZ;
    let hitIsland = null;
    for (const lm of this.landmarks) {
      if (!lm.isIsland) continue;
      if (lm.islandId === "harbor_0" && CENTRAL_CONTINENT_V2_ENABLED) {
        const coastSD = sampleContinentCoastSignedDist(x, z);
        const minClear = shipRadius + 0.8;
        if (coastSD < minClear) {
          const grad = sampleContinentCoastGradient(x, z);
          const push = minClear - coastSD + 0.18;
          x += grad.nx * push;
          z += grad.nz * push;
          hitIsland = { label: lm.label, nx: grad.nx, nz: grad.nz };
        }
        continue;
      }
      const dx = worldDelta(lm.mesh.position.x, x);
      const dz = worldDelta(lm.mesh.position.z, z);
      const effR = lm.islandId === "harbor_0"
        ? sampleSunlightCoastRadius(Math.atan2(dz, dx)) + 0.8
        : lm.radius;
      const minDist = effR + shipRadius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minDist * minDist) {
        const d = Math.sqrt(d2) || 0.01;
        const nx = dx / d;
        const nz = dz / d;
        const nearLm = nearestWorldPosition({ x, z }, lm.mesh.position);
        x = nearLm.x + nx * (minDist + 0.15);
        z = nearLm.z + nz * (minDist + 0.15);
        hitIsland = { label: lm.label, nx, nz };
      }
    }
    return { x, z, hitIsland };
  }

  collectNear(wx, wz, radius, seaTier = 1, isNight = false) {
    if (!isNight) return [];
    const collected = [];
    const r2 = radius * radius;
    for (const item of this.salvage) {
      const dx = item.mesh.position.x - wx;
      const dz = item.mesh.position.z - wz;
      if (dx * dx + dz * dz <= r2) {
        const loot = { label: item.def.label, wood: 0, rope: 0, part: 0, barrel: 0, stone: 0, money: 0, healHp: 0 };
        if (item.def.kind === "crate") {
          loot.wood = 1 + (seaTier >= 3 && Math.random() < 0.5 ? 1 : 0);
          loot.rope = Math.random() < 0.55 ? 1 : 0;
          if (seaTier >= 2 && Math.random() < 0.55) loot.stone = 2;
        } else if (item.def.kind === "barrel") {
          // Ocean barrels are stored in cargo — can ONLY be used for building/repairing or sold once ON a Safe Island!
          loot.barrel = 1;
          loot.wood = 1;
        } else {
          loot.part = 1;
          loot.stone = 2 + seaTier;
          loot.money = 5 + seaTier * 3;
        }
        collected.push(loot);
        this.placeSalvageOnWave(item.mesh, wx, wz, 95, 220);
      }
    }
    return collected;
  }

  update(dt, shipX = 0, shipZ = 0, waveScale = 1.0, isNight = false, waveTime = 0, nightElapsedSec = 0, seaTier = 1, combatCtx = null) {
    this.shipPos.set(shipX, 0, shipZ);
    this.syncNaturalReefs(shipX, shipZ);
    const guards = this.updateGuardFish(shipX, shipZ, waveTime, waveScale);

    this.syncPredators(seaTier, shipX, shipZ, combatCtx, dt);
    const raidStart = this.syncIslandRaids(combatCtx?.customIslands ?? [], combatCtx?.playerX ?? shipX,
      combatCtx?.playerZ ?? shipZ, Boolean(combatCtx?.advanceRaids), dt);
    const raidDamage = [];
    let raidDefended = false;

    // Floating salvage follows local waves in all weather.
    const wavePushSpeed = 5.5 + waveScale * 1.4;
    for (const item of this.salvage) {
      item.mesh.visible = true;

      item.bobOffset += dt * 1.8;
      item.mesh.position.z += wavePushSpeed * dt;
      const wy = sampleWaveHeight(item.mesh.position.x, item.mesh.position.z, waveTime, waveScale);
      item.mesh.position.y = wy - 0.04;
      item.mesh.rotation.x = Math.sin(item.bobOffset) * 0.16;
      const pulse = 1 + Math.sin(item.bobOffset * 1.4) * 0.1;
      item.ring.scale.setScalar(pulse);

      if (item.mesh.position.z > shipZ + 44 || Math.abs(item.mesh.position.x - shipX) > 95) {
        this.placeSalvageOnWave(item.mesh, shipX, shipZ, 95, 215);
      }
    }

    // Hostile fish steering and oriented hull collision.
    let activeThreat = null;
    const hits = [];
    const slain = [];
    let anyCharging = false;

    const heading = combatCtx?.heading ?? 0;
    const fwdX = Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = Math.sin(heading);
    const playerX = combatCtx?.playerX ?? shipX;
    const playerZ = combatCtx?.playerZ ?? shipZ;
    const hull = combatCtx?.hullBounds ?? { minX: -1.85, maxX: 1.85, minZ: -1.85, maxZ: 1.85, charHitR: 1.45 };
    const canCollide = combatCtx ? Boolean(combatCtx.canCollide) : true;
    const inSafeZone = Boolean(combatCtx?.inSafeZone);

    // Pulse 3D Safe Harbor rings & animate friendly island NPC anglers!
    for (const sm of this.safeMarkers) {
      sm.ring.material.opacity = 0.24 + Math.sin(waveTime * 1.8) * 0.09;
    }
    for (const npc of this.npcAnglers) {
      if (Math.hypot(npc.worldX - shipX, npc.worldZ - shipZ) < 160) this.animateIslandAngler(npc, dt, waveTime, waveScale);
    }
    for (const crew of this.stationedVisuals.values()) {
      for (const npc of crew) {
        if (Math.hypot(npc.worldX - shipX, npc.worldZ - shipZ) < 160) this.animateIslandAngler(npc, dt, waveTime, waveScale);
      }
    }

    for (const p of [...this.predators]) {
      const threat = getNightThreatTier(p.harborRaid ? 0 : nightElapsedSec, p.spec, p.harborRaid ? 2 : seaTier);
      activeThreat ??= threat;
      p.mesh.visible = true;
      const curScale = lerp(p.mesh.scale.x || 1, threat.scale, 1 - Math.exp(-1.5 * dt));
      p.mesh.scale.set(curScale, curScale, curScale * p.spec.lateralScale);

      p.wiggleT += dt * (p.state === "charge" ? 13 : 6.5);
      if (p.segments && p.segments.length) {
        // Articulated serpentine swimming undulation for multi-segment sea eels!
        p.segments.forEach((seg, si) => {
          seg.position.x = Math.sin(p.wiggleT - si * 0.85) * (0.14 + si * 0.08);
          seg.rotation.y = Math.cos(p.wiggleT - si * 0.85) * 0.28;
        });
      } else if (p.tail) {
        p.tail.rotation.y = Math.sin(p.wiggleT) * 0.48;
      }
      p.timer -= dt;

      const raid = p.harborRaid ? combatCtx?.harborRaid : null;
      const followBoat = raid && (inSafeZone || !combatCtx?.canCollide ||
        Math.hypot(shipX - raid.x, shipZ - raid.z) > 115);
      const raidedIsland = p.islandRaid;
      const targetX = raidedIsland ? raidedIsland.x : followBoat ? raid.x : shipX;
      const targetZ = raidedIsland ? raidedIsland.z + (raidedIsland.islandOffsetZ ?? -25) : followBoat ? raid.z + 33 : shipZ;
      const dx = targetX - p.mesh.position.x;
      const dz = targetZ - p.mesh.position.z;
      const dist = Math.hypot(dx, dz) || 0.01;

      if (raidedIsland) {
        if (!combatCtx?.advanceRaids) continue;
        if (dist <= (raidedIsland.islandR ?? 13.5) + 2.5) {
          raidedIsland.siege.remaining--;
          raidedIsland.siege.integrity = Math.max(0, raidedIsland.siege.integrity - 12);
          raidDamage.push(raidedIsland);
          this.removePredator(p);
          continue;
        }
        const speed = Math.min(threat.speed, 12);
        p.mesh.position.x += dx / dist * speed * dt;
        p.mesh.position.z += dz / dist * speed * dt;
        p.mesh.rotation.y = Math.atan2(dx, dz);
      } else if (p.state === "patrol") {
        p.orbitAngle += dt * 0.4;
        const tx = targetX + Math.cos(p.orbitAngle) * (followBoat ? 18 : p.orbitRadius);
        const tz = targetZ + Math.sin(p.orbitAngle) * (followBoat ? 18 : p.orbitRadius);
        const mx = tx - p.mesh.position.x;
        const mz = tz - p.mesh.position.z;
        const mLen = Math.hypot(mx, mz) || 1;
        p.mesh.position.x += (mx / mLen) * 11 * dt;
        p.mesh.position.z += (mz / mLen) * 11 * dt;
        p.mesh.rotation.y = Math.atan2(mx, mz);
        if (p.timer <= 0 && !followBoat && !inSafeZone && (!p.ambientPatrol || dist < 22)) {
          p.state = "charge";
          p.timer = 6;
        }
      } else if (p.state === "charge") {
        anyCharging ||= !followBoat && !inSafeZone;
        const inGuardRange = guards.some(({ island, centerZ }) =>
          Math.hypot(island.x - p.mesh.position.x, centerZ - p.mesh.position.z) <= ISLAND_REEF.radius + 12);
        const speed = threat.speed * (inGuardRange ? 0.35 : 1);
        p.mesh.position.x += (dx / dist) * speed * dt;
        p.mesh.position.z += (dz / dist) * speed * dt;
        p.mesh.rotation.y = Math.atan2(dx, dz);
        if (p.timer <= 0 || followBoat || inSafeZone) {
          p.state = "patrol";
          p.timer = isNight ? 4 : 6;
        }
      } else {
        p.mesh.position.x += p.retreatDir.x * 16 * dt;
        p.mesh.position.z += p.retreatDir.y * 16 * dt;
        p.mesh.rotation.y = Math.atan2(p.retreatDir.x, p.retreatDir.y);
        if (p.timer <= 0) {
          p.state = "patrol";
          p.orbitAngle = Math.atan2(p.mesh.position.z - shipZ, p.mesh.position.x - shipX);
        }
      }

      // Keep night monsters strictly outside every Safe Zone sanctuary!
      const intrude = !raidedIsland && this._isNearAnySafeZone(p.mesh.position.x, p.mesh.position.z, 7, true);
      if (intrude) {
        const ox = p.mesh.position.x - intrude.x;
        const oz = p.mesh.position.z - intrude.z;
        const od = Math.hypot(ox, oz);
        const nx = od ? ox / od : 0;
        const nz = od ? oz / od : 1;
        p.mesh.position.x = intrude.x + nx * (intrude.radius + 8.5);
        p.mesh.position.z = intrude.z + nz * (intrude.radius + 8.5);
        if (p.state === "charge") {
          p.state = "retreat";
          p.timer = 2.6;
          p.retreatDir.set(nx, nz);
        }
      }

      const defending = guards.find(({ island, centerZ }) =>
        Math.hypot(island.x - p.mesh.position.x, centerZ - p.mesh.position.z) <= ISLAND_REEF.radius + 9);
      if (defending && p.state !== "retreat" && (seaTier <= 3 && threat.tier <= 2)) {
        const ox = p.mesh.position.x - defending.island.x;
        const oz = p.mesh.position.z - defending.centerZ;
        const od = Math.hypot(ox, oz);
        p.retreatDir.set(od ? ox / od : 0, od ? oz / od : 1);
        p.state = "retreat";
        p.timer = 3.8;
      }

      // Collision check for active predators (patrol & charge):
      // 1) Entire Front Bow + Character Attack Zone (minZ..bowSplitZ) -> RAM & KILL the fish with ZERO hull damage!
      // 2) Only Mid/Rear & Stern Hull (bowSplitZ..maxZ) -> HULL DAMAGE!
      if (canCollide && !inSafeZone && p.state !== "retreat") {
        const px = p.mesh.position.x;
        const pz = p.mesh.position.z;
        const fishR = 0.9 + curScale * 0.75;

        // Transform predator into oriented ship-local coordinates (-Z = bow, +Z = stern, +X = right)
        const rx = px - shipX;
        const rz = pz - shipZ;
        const localX = rx * rightX + rz * rightZ;
        const localZ = -(rx * fwdX + rz * fwdZ);

        const bowSplitZ = hull.bowSplitZ ?? 0;
        const bowMinX = hull.minX - 0.65;
        const bowMaxX = hull.maxX + 0.65;
        const bowMinZ = hull.minZ - 1.45;
        const bowCx = clamp(localX, bowMinX, bowMaxX);
        const bowCz = clamp(localZ, bowMinZ, bowSplitZ);
        const bowDist = Math.hypot(localX - bowCx, localZ - bowCz);
        const distToPlayer = Math.hypot(px - playerX, pz - playerZ);

        const canRam = p.harborRaid ? combatCtx?.surfboard : combatCtx?.canRam !== false;
        const isBowContact = localZ <= bowSplitZ && (bowDist <= fishR * 0.95 || distToPlayer <= hull.charHitR + fishR);
        if (canRam && isBowContact) {
          // Front Bow / Character Attack Zone rammed and killed the night monster (disabled near Sea Rocks)!
          slain.push({ x: px, z: pz, threat, killed: true, harborRaid: p.harborRaid });
          this.removePredator(p);
          if (raidedIsland) {
            raidedIsland.siege.remaining--;
            raidDefended = true;
          } else if (!p.harborRaid) {
            const overflow = Math.max(0, getAttractedFishCount(combatCtx?.cargoSize ?? 0) - 12);
            this.cargoSpawnCooldown = Math.max(1, 7 / (1 + overflow * 0.22));
          }
          continue;
        }

        // Vulnerable hull box strictly behind bowSplitZ (mid-rear sides & stern)
        const rearCx = clamp(localX, hull.minX, hull.maxX);
        const rearCz = clamp(localZ, bowSplitZ + 0.25, hull.maxZ);
        const rearHullDist = Math.hypot(localX - rearCx, localZ - rearCz);

        if (rearHullDist <= fishR * 0.72) {
          // Fish hit mid-rear/stern of the ship hull -> reduce durability!
          const pushLen = Math.hypot(rx, rz) || 1;
          hits.push({ x: px, z: pz, sideSign: localX >= 0 ? -1 : 1, threat, harborRaid: p.harborRaid });
          p.state = "retreat";
          p.timer = 4.5;
          p.retreatDir.set(rx / pushLen, rz / pushLen);
        }
      }

      const wy = sampleWaveHeight(p.mesh.position.x, p.mesh.position.z, waveTime, waveScale);
      p.mesh.position.y = wy - 0.1;

      if (!raidedIsland && dist > 120) {
        const a = randRange(0, Math.PI * 2);
        p.mesh.position.set(targetX + Math.cos(a) * 52, wy, targetZ + Math.sin(a) * 52);
        p.state = "patrol";
      }
    }

    return { hits, slain, charging: anyCharging, threat: activeThreat, count: this.predators.length, raidStart, raidDamage, raidDefended, attractReady: this.vesselAttractTimer >= 15 };
  }

  /** Returns the nearest un-hired recruit NPC standing next to the player on an island. */
  getNearestIslandNpc(px, pz, maxDist = 2.6) {
    let best = null;
    let bestD2 = maxDist * maxDist;
    for (const npc of this.npcAnglers) {
      if (!npc.root.visible || npc.recruit?.hired) continue;
      const dx = npc.worldX - px;
      const dz = npc.worldZ - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = npc;
      }
    }
    return best;
  }

  /** Returns all recruit profiles stationed on a given Safe Island. */
  getIslandRecruits(islandId) {
    return this.npcAnglers.filter((n) => n.islandId === islandId && n.recruit).map((n) => n.recruit);
  }

  /** Hides an island NPC once hired onto the captain's vessel. */
  markNpcHired(recruitId) {
    for (const npc of this.npcAnglers) {
      if (npc.recruit?.id === recruitId) {
        npc.recruit.hired = true;
        npc.root.visible = false;
      }
    }
  }

  /** Re-rolls random attributes & skills for all recruits stationed on a Safe Island! */
  refreshIslandRecruits(sz) {
    if (!sz) return [];
    const list = [];
    for (const npc of this.npcAnglers) {
      if (npc.islandId !== sz.id) continue;
      const skinIdx = npc.recruit?.skinIdx ?? 0;
      npc.recruit = rollCrewProfile(sz, skinIdx, ANIMAL_SKINS[skinIdx]?.name);
      npc.root.visible = true;
      list.push(npc.recruit);
    }
    return list;
  }

  updateSchoolVisuals(schools, viewX, viewZ, waveTime, waveScale = 1) {
    if (CENTRAL_CONTINENT_DEV_FOCUS) {
      for (const slot of this.schoolJumpPool || []) slot.mesh.visible = false;
      for (const slot of this.ambientFishPool || []) slot.mesh.visible = false;
      return;
    }
    // 1. Active Fish Schools (real multi-part 3D fish swimming in upper/mid/deep layers + periodic leaps)
    if (this.schoolJumpPool?.length) {
      let used = 0;
      const active = Array.isArray(schools) ? schools : [];
      const layerDepths = [0.22, 1.15, 2.25];
      for (const sc of active) {
        if (!sc || (sc.remainingStock || 0) <= 0) continue;
        if (worldDistance({ x: sc.x, z: sc.z }, { x: viewX, z: viewZ }) > 210) continue;
        const perSchool = Math.min(8, Math.max(3, Math.ceil((sc.remainingStock || 0) / 3)));
        for (let k = 0; k < perSchool && used < this.schoolJumpPool.length; k++) {
          const slot = this.schoolJumpPool[used++];
          const ang = waveTime * 0.85 + slot.phase + k * (Math.PI * 2 / perSchool);
          const r = (sc.radius || 26) * (0.28 + (k % 3) * 0.16);
          const px = sc.x + Math.cos(ang) * r;
          const pz = sc.z + Math.sin(ang * 1.05) * r;
          const jumpArc = Math.sin(waveTime * 2.6 + slot.phase * 2.0 + k);
          const wy = sampleWaveHeight(px, pz, waveTime, waveScale);
          const baseDepth = layerDepths[slot.layerIdx] || 0.4;
          const yOff = slot.layerIdx === 0 && jumpArc > 0.45 ? (jumpArc - 0.45) * 2.1 : -baseDepth;
          slot.mesh.visible = true;
          slot.mesh.position.set(px, wy + yOff, pz);
          slot.mesh.rotation.y = -ang + Math.PI;
          slot.mesh.rotation.x = slot.layerIdx === 0 && jumpArc > 0.45 ? -Math.cos(waveTime * 2.6 + slot.phase * 2.0) * 0.45 : 0;
          if (slot.mesh.userData.tail) {
            slot.mesh.userData.tail.rotation.y = Math.sin(waveTime * 11 + slot.phase) * 0.38;
          }
        }
      }
      for (let i = used; i < this.schoolJumpPool.length; i++) {
        this.schoolJumpPool[i].mesh.visible = false;
      }
    }

    // 2. Nearby Layered Stray Fish (upper / mid / deep); freezes spawn positions when player is stationary
    if (this.ambientFishPool?.length) {
      const moved = this._lastAmbientAnchorX == null
        || worldDistance({ x: viewX, z: viewZ }, { x: this._lastAmbientAnchorX, z: this._lastAmbientAnchorZ }) >= 3.5;
      if (moved) {
        if (this._lastAmbientAnchorX == null) {
          this._lastAmbientAnchorX = viewX;
          this._lastAmbientAnchorZ = viewZ;
          for (let i = 0; i < this.ambientFishPool.length; i++) {
            const slot = this.ambientFishPool[i];
            const ang = (i / this.ambientFishPool.length) * Math.PI * 2;
            const dist = 16 + ((i * 19) % 58);
            slot.anchorX = viewX + Math.cos(ang) * dist;
            slot.anchorZ = viewZ + Math.sin(ang) * dist;
          }
        } else {
          this._lastAmbientAnchorX = viewX;
          this._lastAmbientAnchorZ = viewZ;
          for (let i = 0; i < this.ambientFishPool.length; i++) {
            const slot = this.ambientFishPool[i];
            if (worldDistance({ x: slot.anchorX, z: slot.anchorZ }, { x: viewX, z: viewZ }) > 88) {
              const ang = ((i * 2.39996) + waveTime * 0.3) % (Math.PI * 2);
              const dist = 26 + ((i * 17) % 52);
              slot.anchorX = viewX + Math.cos(ang) * dist;
              slot.anchorZ = viewZ + Math.sin(ang) * dist;
            }
          }
        }
      }

      for (const slot of this.ambientFishPool) {
        const ang = waveTime * slot.speed + slot.phase;
        const px = slot.anchorX + Math.cos(ang) * slot.orbitR;
        const pz = slot.anchorZ + Math.sin(ang) * slot.orbitR;
        const wy = sampleWaveHeight(px, pz, waveTime, waveScale);
        slot.mesh.visible = true;
        slot.mesh.position.set(px, wy - slot.depthOffset, pz);
        slot.mesh.rotation.y = -ang + Math.PI;
        if (slot.mesh.userData.tail) {
          slot.mesh.userData.tail.rotation.y = Math.sin(waveTime * 9 + slot.phase) * 0.34;
        }
      }
    }
  }

  getMapReefs(x, z) {
    this.syncNaturalReefs(x, z);
    return this.landmarks.filter(rock => rock.reefProfile && !rock.converted)
      .map(rock => rock.reefProfile);
  }

  /** Shared real-time radar snapshot backed by live landmarks & predators (used by Web & WeChat). */
  getRadarEntities() {
    const landmarks = [];
    for (const lm of this.landmarks || []) {
      if (lm.converted || lm.isIsland) continue;
      const pos = lm.mesh?.position;
      if (!pos) continue;
      landmarks.push({ x: pos.x, z: pos.z, occupied: Boolean(lm.occupiedBy) });
    }
    const predators = [];
    for (const p of this.predators || []) {
      const pos = p.mesh?.position;
      if (!pos || p.mesh?.visible === false) continue;
      predators.push({ x: pos.x, z: pos.z });
    }
    return { landmarks, predators };
  }
}
