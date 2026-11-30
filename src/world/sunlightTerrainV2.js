// Sunlight Island V2 — Step 1: 3-Tier Stereoscopic Terrain, Natural Coastline,
// Walkable Curved Stone Stairs/Ramps, and Organic Ring Road Network.
// Low-Poly Zelda + Animal Crossing aesthetic using shared geometries, vertex colors,
// and lightweight toon shading (strictly within the 4 MB WeChat Mini Game budget).

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { SUNLIGHT_ISLAND_V2_CONFIG } from "../data/sunlightIslandConfig.js";
import { clamp, lerp } from "../utils/utils.js";

function makeOrganicPlateauGeo(topR, botR, height, radialSegs, seed, wobble = 0.12, topColorHex = null, sideColorHex = null) {
  const geo = new THREE.CylinderGeometry(topR, botR, height, radialSegs, 3, false);
  const pos = geo.attributes.position;
  const colors = topColorHex != null ? new Float32Array(pos.count * 3) : null;
  const cTop = topColorHex != null ? new THREE.Color(topColorHex) : null;
  const cWarm = topColorHex != null ? new THREE.Color(topColorHex).offsetHSL(0.025, 0.06, 0.05) : null;
  const cShade = topColorHex != null ? new THREE.Color(topColorHex).offsetHSL(-0.02, 0.04, -0.07) : null;
  const cSide = sideColorHex != null ? new THREE.Color(sideColorHex) : null;
  const tmpC = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const angle = Math.atan2(z, x);
    if (r > 0.01) {
      const n =
        1 +
        wobble * Math.sin(angle * 3 + seed) +
        wobble * 0.55 * Math.cos(angle * 5 - seed * 1.4) +
        wobble * 0.3 * Math.sin(angle * 7 + seed * 0.7);
      pos.setX(i, x * n);
      pos.setZ(i, z * n);
    }
    if (colors) {
      const isTop = y > height * 0.42;
      if (isTop) {
        const patch = Math.sin(x * 0.14 + seed) * Math.cos(z * 0.13 - seed * 0.6);
        const edgeFade = clamp(r / Math.max(1, topR), 0, 1);
        tmpC.copy(patch > 0.15 ? cWarm : cTop);
        if (edgeFade > 0.78) tmpC.lerp(cShade, (edgeFade - 0.78) * 2.2);
      } else {
        tmpC.copy(cSide || cShade);
      }
      colors[i * 3] = tmpC.r;
      colors[i * 3 + 1] = tmpC.g;
      colors[i * 3 + 2] = tmpC.b;
    }
  }
  if (colors) geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function makeFacetedRockGeo(radius, seed) {
  const geo = new THREE.DodecahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = 1 + 0.18 * Math.sin(x * 1.7 + seed) * Math.cos(z * 1.6 - seed);
    pos.setXYZ(i, x * n * 1.15, y * 0.78 * n, z * n * 1.1);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a smooth Catmull-Rom curved road or stepped ramp ribbon between control points.
 */
function buildCurvedPathMesh(points, width, thickness, mat, { stepped = false, stepCount = 16, curbMat = null } = {}) {
  const grp = new THREE.Group();
  const vecs = points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const curve = new THREE.CatmullRomCurve3(vecs);
  const segs = stepped ? stepCount : Math.max(14, points.length * 7);
  const stepGeo = new THREE.BoxGeometry(1, 1, 1);

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const tm = (t0 + t1) * 0.5;
    const p0 = curve.getPoint(t0);
    const p1 = curve.getPoint(t1);
    const pm = curve.getPoint(tm);
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dz = p1.z - p0.z;
    const horizLen = Math.hypot(dx, dz) || 0.1;
    const fullLen = Math.hypot(horizLen, dy) || 0.1;
    const yaw = Math.atan2(dx, dz);

    const slab = new THREE.Mesh(stepGeo, mat);
    slab.position.set(pm.x, stepped ? pm.y - thickness * 0.42 : pm.y, pm.z);
    slab.rotation.y = yaw;
    if (!stepped) {
      slab.rotation.x = -Math.atan2(dy, horizLen);
      slab.scale.set(width, thickness, fullLen + 0.35);
    } else {
      slab.scale.set(width, thickness, horizLen + 0.42);
    }
    grp.add(slab);

    // Optional low stone side curbs along mountain stairs / main avenues
    if (curbMat && i % 2 === 0) {
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);
      for (const s of [-1, 1]) {
        const curb = new THREE.Mesh(stepGeo, curbMat);
        curb.position.set(
          pm.x + rx * s * (width * 0.5 + 0.16),
          pm.y + (stepped ? 0.14 : 0.06),
          pm.z + rz * s * (width * 0.5 + 0.16)
        );
        curb.rotation.y = yaw;
        curb.scale.set(0.32, stepped ? 0.38 : 0.14, horizLen * 1.45);
        grp.add(curb);
      }
    }
  }
  return grp;
}

/**
 * Builds Sunlight Island V2 Step 1 visual geometry (3-tier terrain, coastline cliffs,
 * walkable curved stairs/ramps, and organic ring roads) inside `islandGrp`.
 */
export function buildSunlightTerrainV2(islandGrp, ir = 42.0) {
  const grad = getToonGradient();
  const root = new THREE.Group();
  root.name = "sunlight_terrain_v2";

  const seabedMat = new THREE.MeshToonMaterial({ color: 0x526470, gradientMap: grad });
  const wetSandMat = new THREE.MeshToonMaterial({ color: 0xd9be86, gradientMap: grad });
  const sandMat = new THREE.MeshToonMaterial({ color: 0xf3dfa9, gradientMap: grad });
  const grassVtxMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad });
  const cliffMat = new THREE.MeshToonMaterial({ color: 0xb6885c, gradientMap: grad });
  const cliffLightMat = new THREE.MeshToonMaterial({ color: 0xc99f73, gradientMap: grad });
  const stoneRoadMat = new THREE.MeshToonMaterial({ color: 0xeadcc0, gradientMap: grad });
  const stoneStepMat = new THREE.MeshToonMaterial({ color: 0xd8cdb8, gradientMap: grad });
  const plazaRingMat = new THREE.MeshToonMaterial({ color: 0xcabaa0, gradientMap: grad });
  const curbMat = new THREE.MeshToonMaterial({ color: 0xbda98c, gradientMap: grad });
  const woodPostMat = new THREE.MeshToonMaterial({ color: 0x7d5333, gradientMap: grad });

  // ==================== TIER 0: Deep Seabed + Natural Cove Beach (y = 0.95m) ====================
  const seabed = new THREE.Mesh(makeOrganicPlateauGeo(ir + 1.5, ir + 8.5, 20.5, 28, 1.2, 0.13), seabedMat);
  seabed.name = "terrain_seabed_base";
  seabed.position.y = -9.4;
  root.add(seabed);

  const wetRim = new THREE.Mesh(makeOrganicPlateauGeo(ir + 0.8, ir + 2.4, 0.75, 28, 1.4, 0.12), wetSandMat);
  wetRim.name = "terrain_wet_shore";
  wetRim.position.y = 0.42;
  root.add(wetRim);

  const beachShelf = new THREE.Mesh(makeOrganicPlateauGeo(ir - 0.5, ir + 1.1, 0.72, 28, 1.5, 0.11), sandMat);
  beachShelf.name = "terrain_tier0_beach";
  beachShelf.position.y = 0.76;
  root.add(beachShelf);

  // ==================== TIER 1: Mid-Level Living Plaza Plateau (y = 1.85m) ====================
  // Vertex-colored multi-tone grass plateau + stone/earth retaining terrace wall (eliminates flat green lawn!)
  const midPlateau = new THREE.Mesh(
    makeOrganicPlateauGeo(35.8, 37.6, 0.96, 30, 2.0, 0.085, 0x6ac56a, 0x8a7d68),
    grassVtxMat
  );
  midPlateau.name = "terrain_tier1_plaza";
  midPlateau.position.set(0, 1.37, 1.5);
  root.add(midPlateau);

  // Central Flagstone Plaza Pad at (0, 1.85, 11.5) ready for Step 2 Fish Fountain!
  const plazaBase = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 9.0, 0.14, 24), plazaRingMat);
  plazaBase.name = "plaza_stone_ring";
  plazaBase.position.set(0, 1.84, 11.5);
  const plazaInner = new THREE.Mesh(new THREE.CylinderGeometry(7.9, 8.0, 0.16, 24), stoneRoadMat);
  plazaInner.name = "plaza_stone_floor";
  plazaInner.position.set(0, 1.845, 11.5);
  root.add(plazaBase, plazaInner);

  // ==================== TIER 2: High-Level Lighthouse & Summit Terrace (y = 5.20m) ====================
  // Lower cliff skirt (1.85m -> 3.55m) + Upper lush summit mesa (3.55m -> 5.20m)
  const summitLowerCliff = new THREE.Mesh(
    makeOrganicPlateauGeo(17.5, 21.0, 2.3, 22, 3.3, 0.14, 0xb88c60, 0x996f48),
    grassVtxMat
  );
  summitLowerCliff.name = "terrain_tier2_cliff_skirt";
  summitLowerCliff.position.set(-3.0, 2.78, -20.5);
  root.add(summitLowerCliff);

  const summitUpper = new THREE.Mesh(
    makeOrganicPlateauGeo(14.0, 16.4, 1.9, 22, 3.9, 0.11, 0x6cc95e, 0xa87d52),
    grassVtxMat
  );
  summitUpper.name = "terrain_tier2_summit";
  summitUpper.position.set(-3.0, 4.25, -20.5);
  root.add(summitUpper);

  // Right-side scenic rocky mesa outcrop under the Summit Lookout Pavilion (matches 3-view concept art!)
  const eastPeakCliff = new THREE.Mesh(
    makeOrganicPlateauGeo(8.2, 11.2, 4.4, 16, 5.1, 0.15, 0x70cf62, 0xa97e54),
    grassVtxMat
  );
  eastPeakCliff.name = "terrain_tier2_east_peak";
  eastPeakCliff.position.set(8.5, 3.25, -22.5);
  root.add(eastPeakCliff);

  // Scenic stone overlook rim on south-facing summit edge looking over the harbor!
  const overlookPad = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 0.28, 12), stoneRoadMat);
  overlookPad.name = "summit_overlook_pad";
  overlookPad.position.set(-1.5, 5.14, -12.6);
  root.add(overlookPad);

  // Low-poly coastal & cliff boulders ringing northern/western headlands for rich silhouette
  const cliffClusters = [
    [-22.5, 1.8, -28.0, 3.8], [-11.0, 2.2, -35.5, 3.4], [10.5, 2.1, -33.5, 3.9],
    [22.5, 1.8, -26.5, 3.6], [-33.0, 1.4, -12.0, 3.2], [-34.5, 1.3, 4.5, 2.9],
    [34.0, 1.4, -8.5, 3.1], [-16.5, 3.4, -15.5, 2.6], [13.5, 2.9, -22.5, 2.8],
    [-14.5, 3.6, -26.0, 2.7], [6.5, 3.3, -30.5, 2.9],
  ];
  cliffClusters.forEach(([cx, cy, cz, cr], idx) => {
    const rock = new THREE.Mesh(makeFacetedRockGeo(cr, idx * 2.3 + 0.7), idx % 2 === 0 ? cliffMat : cliffLightMat);
    rock.name = `cliff_rock_${idx}`;
    rock.position.set(cx, cy, cz);
    rock.rotation.y = idx * 0.9;
    root.add(rock);
  });

  // ==================== WALKABLE 3D STEPPED RAMPS & CURVED ROADS ====================
  const rampGroup = new THREE.Group();
  rampGroup.name = "sunlight_ramps_v2";
  for (const ramp of SUNLIGHT_ISLAND_V2_CONFIG.terrain.ramps) {
    const isSummit = ramp.id === "ramp_plaza_to_summit";
    const isSand = ramp.id === "ramp_east_sand_slope";
    const mesh = buildCurvedPathMesh(
      ramp.points,
      ramp.width,
      isSummit ? 0.55 : isSand ? 0.45 : 0.32,
      isSand ? sandMat : isSummit ? stoneStepMat : stoneRoadMat,
      {
        stepped: isSummit || ramp.id === "ramp_pier_to_plaza",
        stepCount: isSummit ? 20 : 8,
        curbMat: isSummit ? curbMat : null,
      }
    );
    mesh.name = ramp.id;
    rampGroup.add(mesh);
  }
  root.add(rampGroup);

  const roadGroup = new THREE.Group();
  roadGroup.name = "sunlight_roads_v2";
  for (const road of SUNLIGHT_ISLAND_V2_CONFIG.roads) {
    if (road.id === "road_summit_climb") continue; // Rendered as stepped ramp above
    const mesh = buildCurvedPathMesh(road.points, road.width, 0.09, stoneRoadMat, { stepped: false });
    mesh.name = road.instanceId;
    roadGroup.add(mesh);
  }
  // Seamless wide cobblestone bridge connecting Front Pier steps right into the Fountain Plaza (zero green gap!)
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const orbGeo = new THREE.SphereGeometry(0.5, 8, 6);
  const bushMat = new THREE.MeshToonMaterial({ color: 0x4ca84f, gradientMap: grad });
  const flwMats = [
    new THREE.MeshToonMaterial({ color: 0xff7fa1, gradientMap: grad }),
    new THREE.MeshToonMaterial({ color: 0xffd54f, gradientMap: grad }),
    new THREE.MeshToonMaterial({ color: 0x64b5f6, gradientMap: grad }),
  ];
  const lampGlow = new THREE.MeshBasicMaterial({ color: 0xffe68a });

  const pierConnector = new THREE.Mesh(boxGeo, stoneRoadMat);
  pierConnector.position.set(0, 1.855, 25.5);
  pierConnector.scale.set(5.4, 0.1, 16.5);
  roadGroup.add(pierConnector);

  // Continuous low stone balustrade walls flanking the front staircase (replaces floating grey chunks!)
  for (const sx of [-3.0, 3.0]) {
    const wall = new THREE.Mesh(boxGeo, curbMat);
    wall.position.set(sx, 1.75, 36.2);
    wall.scale.set(0.55, 0.72, 8.2);
    wall.rotation.x = 0.07;
    roadGroup.add(wall);
  }

  // Warm wooden village fences & lush colorful flower bushes lining the mid-layer plaza edges (eliminates bare green lawn!)
  const fenceRuns = [
    [-12.0, 26.5, -4.5, 26.5],
    [4.5, 26.5, 12.0, 26.5],
    [-24.0, 21.5, -17.5, 25.2],
    [17.5, 25.2, 24.0, 21.5],
  ];
  for (const [x1, z1, x2, z2] of fenceRuns) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const yaw = Math.atan2(x2 - x1, z2 - z1);
    const rail = new THREE.Mesh(boxGeo, woodPostMat);
    rail.position.set((x1 + x2) * 0.5, 2.42, (z1 + z2) * 0.5);
    rail.rotation.y = yaw;
    rail.scale.set(0.14, 0.14, len);
    roadGroup.add(rail);
    for (let k = 0; k <= 3; k++) {
      const f = k / 3;
      const post = new THREE.Mesh(boxGeo, woodPostMat);
      post.position.set(lerp(x1, x2, f), 2.25, lerp(z1, z2, f));
      post.scale.set(0.22, 0.85, 0.22);
      roadGroup.add(post);
    }
  }

  // Colorful flower bushes & warm harbor street lamps framing the plaza & stairs!
  const bushSpots = [
    [-5.8, 25.2], [-9.2, 24.6], [5.8, 25.2], [9.2, 24.6],
    [-8.8, 15.2], [8.8, 15.2], [-10.5, 6.2], [10.5, 6.2],
    [-5.2, 1.8], [5.2, 1.8], [-12.5, -8.0], [15.5, -4.5],
  ];
  bushSpots.forEach(([bx, bz], i) => {
    const h = sampleSunlightTerrainHeight(bx, bz);
    const b = new THREE.Mesh(orbGeo, bushMat);
    b.position.set(bx, h.y + 0.35, bz);
    b.scale.set(1.55, 0.95, 1.45);
    const fl = new THREE.Mesh(orbGeo, flwMats[i % 3]);
    fl.position.set(bx + 0.18, h.y + 0.72, bz + 0.12);
    fl.scale.set(0.36, 0.36, 0.36);
    roadGroup.add(b, fl);
  });

  // 4 warm vintage street lamps + 2 plaza wooden benches!
  for (const [lx, lz] of [[-4.2, 23.5], [4.2, 23.5], [-6.8, 6.8], [6.8, 6.8]]) {
    const pole = new THREE.Mesh(boxGeo, woodPostMat);
    pole.position.set(lx, 3.25, lz);
    pole.scale.set(0.18, 2.8, 0.18);
    const lantern = new THREE.Mesh(boxGeo, lampGlow);
    lantern.position.set(lx, 4.7, lz);
    lantern.scale.set(0.42, 0.52, 0.42);
    roadGroup.add(pole, lantern);
  }
  for (const [bx, bz, ry] of [[6.6, 11.5, -Math.PI / 2], [-6.6, 11.5, Math.PI / 2]]) {
    const seat = new THREE.Mesh(boxGeo, woodPostMat);
    seat.position.set(bx, 2.32, bz);
    seat.rotation.y = ry;
    seat.scale.set(2.2, 0.14, 0.62);
    const back = new THREE.Mesh(boxGeo, woodPostMat);
    back.position.set(bx + (bx > 0 ? 0.25 : -0.25), 2.72, bz);
    back.rotation.y = ry;
    back.scale.set(2.2, 0.55, 0.12);
    roadGroup.add(seat, back);
  }

  root.add(roadGroup);

  islandGrp.add(root);
  return root;
}

/**
 * Exact continuous height sampler for Sunlight Island V2 (local island XZ -> { y, tier, onRamp }).
 * Used directly by PlayerController so walking across Tier 0/1/2 & all curved stairs is 100% smooth!
 */
export function sampleSunlightTerrainHeight(localX, localZ) {
  // 1. Check Front Pier, Boarding Ramp, and Back Pier exact deck heights first
  if (Math.abs(localX) <= 3.2 && localZ >= 38.5 && localZ <= 51.0) {
    return { y: 1.45, tier: 0, onRamp: false };
  }
  if (localX >= 5.2 && localX <= 11.2 && localZ >= 38.5 && localZ <= 48.0) {
    return { y: 1.53, tier: 0, onRamp: false };
  }
  if (localX >= -19.6 && localX <= -9.4 && localZ <= -37.5 && localZ >= -49.5) {
    return { y: 1.60, tier: 0, onRamp: false };
  }

  // 2. Check all 4 walkable curved ramps (smooth linear height interpolation along spline segments)
  let bestRamp = null;
  let bestRampDist = Infinity;
  for (const ramp of SUNLIGHT_ISLAND_V2_CONFIG.terrain.ramps) {
    const pts = ramp.points;
    const halfW = ramp.width * 0.62;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz || 1;
      const t = clamp(((localX - a.x) * dx + (localZ - a.z) * dz) / len2, 0, 1);
      const cx = a.x + dx * t;
      const cz = a.z + dz * t;
      const dist = Math.hypot(localX - cx, localZ - cz);
      if (dist <= halfW && dist < bestRampDist) {
        bestRampDist = dist;
        bestRamp = { y: lerp(a.y, b.y, t), tier: ramp.toTier, onRamp: true };
      }
    }
  }
  if (bestRamp) return bestRamp;

  // 3. Summit Tier 2 plateau (y = 5.20m) + smooth cliff rim transition
  const dSummit = Math.hypot(localX - (-3.0), localZ - (-20.5));
  if (dSummit <= 13.8) return { y: 5.20, tier: 2, onRamp: false };
  if (Math.hypot(localX - (-1.5), localZ - (-12.6)) <= 4.4) return { y: 5.20, tier: 2, onRamp: false };

  // 4. Mid Tier 1 plaza plateau (y = 1.85m)
  const dMid = Math.hypot(localX, localZ - 1.5);
  if (dMid <= 35.6) return { y: 1.85, tier: 1, onRamp: false };

  // 5. Low Tier 0 coastal sand beach (y = 1.12m)
  return { y: 1.12, tier: 0, onRamp: false };
}
