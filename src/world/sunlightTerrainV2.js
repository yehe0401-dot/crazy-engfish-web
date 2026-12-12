// Sunlight Island V4 (Milestone 1) — Continuous Natural Undulating Heightfield & Staggered Zelda Coastal Village
// - Single authoritative analytical + pre-baked 144x144 continuous heightfield (ZERO flat wedding-cake cylinders!)
// - Exact barycentric triangle interpolation in sampleGround() => 0.000m render-to-physics vertical discrepancy!
// - Organic crescent harbor bay, sweeping Lurelin sandy beaches, west windmill headland, east cove & twin cliff summits
// - Staggered 4-tier asymmetric village layout: Harbor Pier -> Low Seaside Workshop/Market -> Mid-Hillside Teahouse & Windmill -> Cliff-Top Lighthouse & Lookout Pavilion
// - Curved village trails & switchbacks graded directly into the rolling terrain (zero floating seams, zero left-right mirror symmetry!)

import * as THREE from "three";
import { clamp, lerp } from "../utils/utils.js";
import {
  SUNLIGHT_PALETTE,
  getSunlightMaterials,
  samplePathRibbonData,
  createContinuousStairsGeometry,
  createHullGeometry,
  createWoodPlankGeometry,
  createStoneTileGeometry,
  createBeveledBoxGeometry,
  createStarfishGeometry,
  createShellGeometry,
  createLeafGeometry,
  createFlowerGeometry,
  createRopeGeometry,
  createFacetedRockGeometry,
} from "./stylizedGeometry.js";
import { buildHoopedBarrel, buildSlattedCrate } from "./sunlightBuildingsV2.js";
import { buildZeldaGrassSea } from "../zeldaGame/zeldaGrassSea.js";
import { attachZeldaProp, populateZeldaSunlightScenics, ZELDA_ASSETS } from "../zeldaGame/zeldaAssetHub.js";
import { CENTRAL_CONTINENT_V2_ENABLED, CONTINENT_WORLD_ANCHOR } from "../data/centralContinentLayout.js";
import {
  sampleContinentCoastSignedDist,
  sampleContinentHeight,
} from "../continent/continentTerrain.js";
import { createCentralContinentHub, sampleActiveContinentWalkableSurface } from "../continent/continentHub.js";

export const SUNLIGHT_BLANK_FLAT_MODE = true;
export const CENTRAL_CONTINENT_DEV_FOCUS = true;
export const FLAT_ISLAND_Y = 1.85;
export const L1_Y = 0.95;
export const PIER_Y = 1.30;
export const L2_Y = 2.95;
export const L3_Y = 7.50;
export const PEAK_Y = 9.20;
export const CRAG_Y = 10.20;

/**
 * Single authoritative coordinate registry for Sunlight Island V4 staggered village landmarks.
 * Shared across terrain, buildings, seats, NPC walk graph, grass exclusion & camera presets.
 */
export const SUNLIGHT_LANDMARKS = Object.freeze({
  frontPier: Object.freeze({ x: 0.0, y: PIER_Y, z: 44.0, rotY: 0 }),
  harborArch: Object.freeze({ x: 0.0, y: 2.75, z: 30.2, rotY: 0 }),
  noticeBoard: Object.freeze({ x: -5.6, y: 2.84, z: 24.4, rotY: 0.42 }),
  mailbox: Object.freeze({ x: 6.4, y: 2.86, z: 23.2, rotY: -0.35 }),
  // Tier 1 (Low Seaside East Terrace, y = 2.85m — closer to harbor & 1.90m lower than Teahouse!)
  workshop: Object.freeze({ x: 14.8, y: 2.85, z: 17.8, rotY: -0.54 }),
  // Tier 1 (Asymmetric Sunlit Coastal Fountain Terrace, shifted off-axis)
  fountain: Object.freeze({ x: 1.6, y: 3.00, z: 14.8, rotY: 0 }),
  // Tier 0/1 (Sheltered East Crescent Cove Boatbuilding Slipway dipping right into shallow cove water!)
  yard: Object.freeze({ x: 32.4, y: 0.92, z: 11.4, rotY: -0.35 }),
  // Tier 0 (Southeast Rocky Headland Quarry Reef & Mine)
  quarryReef: Object.freeze({ x: 31.6, y: 1.18, z: 22.8, rotY: 0 }),
  mineRock: Object.freeze({ x: 30.2, y: 1.24, z: 20.6, rotY: 0 }),
  // Tier 2 (Elevated Mid-Hillside West Terrace, y = 4.75m — overlooks Fountain, Workshop & Emerald Bay!)
  teahouse: Object.freeze({ x: -14.6, y: 4.75, z: 6.2, rotY: 0.56 }),
  // Tier 2 (Sweeping West-Northwest Grassy Promontory Windmill Bluff, y = 5.70m)
  windmill: Object.freeze({ x: -31.2, y: 5.70, z: 1.5, rotY: 0.78 }),
  // Tier 3 (Northeast Coastal Cliff Spur Lookout Pavilion, y = 7.50m)
  pavilion: Object.freeze({ x: 16.4, y: 7.50, z: -18.6, rotY: -0.46 }),
  // Tier 3 (Highest Northwest Sea-Cliff Crown Lighthouse, y = 9.20m)
  lighthouse: Object.freeze({ x: -19.2, y: 9.20, z: -21.8, rotY: 0.28 }),
  // Tier 0 (Sheltered North Rocky Cove Back Pier Duel Stage)
  backPier: Object.freeze({ x: -14.5, y: 1.60, z: -41.5, rotY: 0 }),
  fishFarm: Object.freeze({ x: -10.5, y: 0.32, z: 38.5, rotY: 0 }),
});

/** Asymmetric scenic benches facing harbor bay, fountain & teahouse hillside. */
export const SUNLIGHT_BENCHES = Object.freeze([
  Object.freeze({ id: "plaza_bench_se", label: "喷泉观海长椅", x: 6.2, y: 3.00, z: 12.2, ry: -0.95, sitYaw: 0.62 }),
  Object.freeze({ id: "plaza_bench_nw", label: "绿坡眺望长椅", x: -3.2, y: 3.00, z: 17.6, ry: 0.72, sitYaw: -2.42 }),
  Object.freeze({ id: "hillside_bench", label: "半山赏湾长椅", x: -7.2, y: 4.42, z: 9.6, ry: 0.52, sitYaw: -2.62 }),
]);

// Harbor arrival stone stairs connecting T-boardwalk (z=39.2, y=1.30) cleanly up to arrival terrace (z=30.6, y=2.785)
const FRONT_STAIRS = { x: 0, w: 5.8, z0: 39.2, y0: PIER_Y, z1: 30.6, y1: 2.75 + 0.035 };

/** Shared high-ground headland descriptors (exported for compatibility & debug inspection). */
export const CLIFF_DESCRIPTORS = [
  { id: "cliff_lighthouse", x: -19.2, z: -21.8, rx: 11.5, rz: 10.5, baseY: 3.5, topY: PEAK_Y, rotY: 0.24, seed: 1.7, walkable: true },
  { id: "cliff_pavilion",   x: 16.4,  z: -18.6, rx: 10.5, rz: 9.8,  baseY: 3.5, topY: L3_Y,   rotY: -0.32, seed: 5.3, walkable: true },
  { id: "cliff_windmill",   x: -31.2, z: 1.5,   rx: 10.2, rz: 8.6,  baseY: 2.0, topY: 5.70,   rotY: 0.18, seed: 2.6, walkable: true },
  { id: "cliff_crag",       x: -2.4,  z: -30.5, rx: 5.4,  rz: 4.8,  baseY: 5.5, topY: CRAG_Y, rotY: 0.22, seed: 4.1, walkable: false },
];

/**
 * Curved village dirt/stone footpaths & mountain switchbacks graded seamlessly into the rolling heightfield!
 * Forms a continuous non-symmetric loop: Harbor -> Market/Workshop -> Fountain -> Teahouse -> Windmill -> Lighthouse <-> Pavilion -> Fountain!
 */
export const SUNLIGHT_TRAILS = Object.freeze([
  {
    id: "trail_harbor_arrival",
    width: 4.8,
    surface: "trail",
    points: [
      { x: 0.0, y: 2.75, z: 30.5 },
      { x: 1.5, y: 2.86, z: 25.0 },
      { x: 2.4, y: 2.98, z: 19.6 },
    ],
  },
  {
    id: "trail_market_workshop",
    width: 4.0,
    surface: "trail",
    points: [
      { x: 2.2, y: 2.94, z: 22.2 },
      { x: 7.4, y: 2.90, z: 22.8 },
      { x: 12.2, y: 2.85, z: 21.6 },
    ],
  },
  {
    id: "trail_plaza_teahouse",
    width: 3.8,
    surface: "trail",
    points: [
      { x: -2.6, y: 3.00, z: 14.8 },
      { x: -6.8, y: 3.62, z: 13.8 },
      { x: -10.2, y: 4.32, z: 12.2 },
      { x: -11.5, y: 4.75, z: 10.6 },
    ],
  },
  {
    id: "trail_teahouse_windmill",
    width: 3.2,
    surface: "trail",
    points: [
      { x: -20.5, y: 4.82, z: 5.4 },
      { x: -25.2, y: 5.26, z: 3.8 },
      { x: -29.6, y: 5.70, z: 2.0 },
    ],
  },
  {
    id: "trail_east_switchback",
    width: 3.8,
    surface: "trail",
    points: [
      { x: 5.6, y: 3.00, z: 11.4 },
      { x: 11.8, y: 3.68, z: 5.4 },
      { x: 17.8, y: 4.92, z: -2.0 },
      { x: 21.6, y: 6.22, z: -10.4 },
      { x: 19.2, y: 7.18, z: -15.6 },
      { x: 16.6, y: 7.50, z: -17.8 },
    ],
  },
  {
    id: "trail_north_ridge",
    width: 3.5,
    surface: "trail",
    points: [
      { x: 13.0, y: 7.56, z: -19.8 },
      { x: 5.4, y: 8.05, z: -21.8 },
      { x: -3.2, y: 8.55, z: -22.6 },
      { x: -11.8, y: 8.98, z: -22.5 },
      { x: -17.2, y: 9.20, z: -21.8 },
    ],
  },
  {
    id: "trail_west_ascent",
    width: 3.5,
    surface: "trail",
    points: [
      { x: -19.2, y: 4.85, z: 1.8 },
      { x: -22.6, y: 6.18, z: -5.6 },
      { x: -23.6, y: 7.68, z: -13.6 },
      { x: -20.6, y: 8.95, z: -19.2 },
    ],
  },
  {
    id: "trail_east_beach_slope",
    width: 5.2,
    surface: "ramp",
    points: [
      { x: 19.4, y: 2.75, z: 20.6 },
      { x: 24.4, y: 1.92, z: 20.4 },
      { x: 29.2, y: 1.18, z: 21.8 },
    ],
  },
  {
    id: "trail_back_pier_descent",
    width: 4.0,
    surface: "ramp",
    points: [
      { x: -25.4, y: 5.42, z: -7.8 },
      { x: -26.2, y: 3.88, z: -18.6 },
      { x: -23.2, y: 2.65, z: -28.8 },
      { x: -17.8, y: 1.85, z: -36.2 },
      { x: -14.5, y: 1.60, z: -39.5 },
    ],
  },
]);

// =========================================================================
// 1. CONTINUOUS ANALYTICAL COASTLINE SDF & NATURAL ROLLING HEIGHTFIELD
// =========================================================================

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smin(a, b, k) {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return lerp(b, a, h) - k * h * (1 - h);
}

function smax(a, b, k) {
  return -smin(-a, -b, k);
}

function sdEllipseApprox(x, z, cx, cz, rx, rz) {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  const r = Math.hypot(dx, dz);
  return (r - 1.0) * Math.min(rx, rz);
}

function sdRotatedRect(x, z, cx, cz, rotY, halfW, halfD) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const relX = x - cx;
  const relZ = z - cz;
  const lx = relX * cosR - relZ * sinR;
  const lz = relX * sinR + relZ * cosR;
  const qx = Math.abs(lx) - halfW;
  const qz = Math.abs(lz) - halfD;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}

/**
 * Signed distance to the organic asymmetric Sunlight Island coastline (in local island coords).
 * Negative = inland dry ground, 0 = shoreline water edge, Positive = open ocean!
 * Shared by Terrain Mesh, Shoreline Foam, ShorelineMaskManager, OceanFish & Vessel Collision!
 */
export function sampleSunlightCoastSignedDist(x, z) {
  if (CENTRAL_CONTINENT_V2_ENABLED) {
    return sampleContinentCoastSignedDist(x + CONTINENT_WORLD_ANCHOR.x, z + CONTINENT_WORLD_ANCHOR.z);
  }
  if (SUNLIGHT_BLANK_FLAT_MODE) {
    // Clean, smooth blank flat island (radius ~46m) with subtle natural shore curve
    const a = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const coastR = 46.0 + 1.6 * Math.sin(a * 3 + 0.5) + 0.9 * Math.cos(a * 5 - 0.8);
    return r - coastR;
  }
  // Subtle organic coastline domain warp (breaks circularity cleanly without jagged noise)
  const wx = x + 1.85 * Math.sin(z * 0.085 + 0.6) + 0.95 * Math.cos(z * 0.17 - 0.9);
  const wz = z + 1.65 * Math.cos(x * 0.082 - 0.4) + 0.85 * Math.sin(x * 0.16 + 1.1);

  // Union of 7 asymmetric natural coastal lobes:
  // 1. Core village mass (reaches z~39.5 south so harbor crescent bay carves cleanly right at FRONT_STAIRS foot!)
  let d = sdEllipseApprox(wx, wz, 0.5, 5.5, 33.5, 34.2);
  // 2. Southwest golden sandy hook cradling the left harbor bay
  d = smin(d, sdEllipseApprox(wx, wz, -25.0, 24.5, 19.5, 15.2), 9.5);
  // 3. Southeast wide sweeping Lurelin crescent beach
  d = smin(d, sdEllipseApprox(wx, wz, 24.5, 22.0, 21.5, 16.4), 9.5);
  // 4. West Windmill grassy promontory jutting into the ocean
  d = smin(d, sdEllipseApprox(wx, wz, -33.5, 1.5, 17.8, 12.8), 8.5);
  // 5. East rocky fisherman's cape sheltering the boat slipway
  d = smin(d, sdEllipseApprox(wx, wz, 33.0, -3.5, 16.5, 13.8), 8.5);
  // 6. Northwest towering Lighthouse headland & back-pier shore flank
  d = smin(d, sdEllipseApprox(wx, wz, -19.5, -23.5, 21.0, 19.0), 9.0);
  // 7. Northeast Lookout Pavilion cliff spur
  d = smin(d, sdEllipseApprox(wx, wz, 17.2, -19.5, 18.8, 15.8), 9.0);

  // Carve 3 natural crescent bays inward (impossible with a circular island!):
  // A. Sheltered South Harbor Crescent Bay cradling Front Pier & Fish Farm Tidepool Cove!
  const southHarborBay = -(Math.hypot(x + 1.6, z - 49.0) - 12.6);
  d = smax(d, southHarborBay, 4.6);

  // B. Sheltered East-Southeast Shipyard Lagoon Cove
  const eastCove = -(Math.hypot(x - 42.5, z - 10.8) - 7.8);
  d = smax(d, eastCove, 4.5);

  // C. Dramatic North Saddle Sea-Cove between Lighthouse Headland & Lookout Spur
  const northCove = -(Math.hypot(x - 1.8, z + 42.2) - 10.6);
  d = smax(d, northCove, 4.8);

  return d;
}

// Precompute 360-degree polar coastline lookup table for fast O(1) radial queries (foam, crabs, vessel collision)
const COAST_RING_N = 144;
const COAST_RADII = new Float32Array(COAST_RING_N);
(function buildCoastRadiusLUT() {
  for (let i = 0; i < COAST_RING_N; i++) {
    const a = (i / COAST_RING_N) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Find outermost shoreline crossing (coastSD = 0) along ray from center
    let r = 34.0;
    let hi = 60.0;
    let lo = 18.0;
    // March inward from outside to find first inland point, then binary search
    let hitR = 40.0;
    for (let probe = 60.0; probe >= 16.0; probe -= 1.0) {
      if (sampleSunlightCoastSignedDist(ca * probe, sa * probe) <= 0) {
        lo = probe;
        hi = Math.min(62.0, probe + 1.5);
        hitR = probe;
        break;
      }
    }
    for (let it = 0; it < 12; it++) {
      const mid = (lo + hi) * 0.5;
      if (sampleSunlightCoastSignedDist(ca * mid, sa * mid) <= 0) lo = mid;
      else hi = mid;
    }
    r = (lo + hi) * 0.5 || hitR;
    COAST_RADII[i] = r;
  }
})();

/** Fast O(1) interpolated outer coastline radius for angle `atan2(z, x)` on Sunlight Island V4. */
export function sampleSunlightCoastRadius(angle) {
  let u = ((angle / (Math.PI * 2)) % 1 + 1) % 1;
  const f = u * COAST_RING_N;
  const i0 = Math.floor(f) % COAST_RING_N;
  const i1 = (i0 + 1) % COAST_RING_N;
  const t = f - Math.floor(f);
  return lerp(COAST_RADII[i0], COAST_RADII[i1], t);
}

// Pre-sample trail polylines densely for crisp road grading & vertex coloring
const CACHED_TRAILS = SUNLIGHT_TRAILS.map((tr) => ({
  ...tr,
  samples: samplePathRibbonData(tr.points, tr.width, 28),
}));

function sampleNearestTrail(x, z) {
  let bestD = Infinity;
  let bestHalfW = 1.8;
  let bestY = 0;
  let bestTrail = null;

  for (let tIdx = 0; tIdx < CACHED_TRAILS.length; tIdx++) {
    const tr = CACHED_TRAILS[tIdx];
    const pts = tr.samples;
    const hw = tr.width * 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i].center;
      const b = pts[i + 1].center;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len2 = dx * dx + dz * dz || 1;
      const u = clamp(((x - a.x) * dx + (z - a.z) * dz) / len2, 0, 1);
      const d = Math.hypot(x - (a.x + dx * u), z - (a.z + dz * u));
      const normD = d / (hw + 2.8);
      if (normD < bestD / (bestHalfW + 2.8)) {
        bestD = d;
        bestHalfW = hw;
        bestY = lerp(a.y, b.y, u);
        bestTrail = tr;
      }
    }
  }
  return { dist: bestD, halfW: bestHalfW, y: bestY, trail: bestTrail };
}

/**
 * Evaluates the continuous undulating Breath-of-the-Wild terrain surface at local `(x, z)`.
 * Produces smooth rolling hills, nestled building terraces, dramatic twin northern headlands,
 * gentle beach coves, curved graded village trails, and seamless submerged seabed!
 */
function evaluateAnalyticalTerrain(x, z) {
  const coastSD = sampleSunlightCoastSignedDist(x, z);

  // 1. Underwater & coastal bathymetry (strictly continuous, zero grey skirt!)
  if (coastSD >= 0) {
    let seaY;
    if (coastSD < 3.6) {
      seaY = lerp(0.06, -0.78, smoothstep(0.0, 3.6, coastSD));
    } else if (coastSD < 12.0) {
      seaY = lerp(-0.78, -3.4, smoothstep(3.6, 12.0, coastSD));
    } else {
      seaY = lerp(-3.4, -9.8, smoothstep(12.0, 26.0, coastSD));
    }
    return { y: seaY, coastSD, roadMask: 0, padMask: 0, beachMask: 1, surfaceType: coastSD < 1.2 ? "intertidal" : "ocean" };
  }

  const inland = -coastSD; // meters inside the coastline (> 0)

  if (SUNLIGHT_BLANK_FLAT_MODE) {
    // Completely flattened blank Sunlight Island canvas: smooth sandy beach ramp -> dead-flat 1.85m plateau!
    const y = lerp(0.06, FLAT_ISLAND_Y, smoothstep(0.0, 7.2, inland));
    const beachMask = 1 - smoothstep(3.8, 7.2, inland);
    const surfaceType = y < 0.62 ? "intertidal" : (beachMask > 0.42 ? "beach" : "meadow");
    return { y, coastSD, roadMask: 0, padMask: 1, beachMask, surfaceType };
  }

  // 2. Gentle organic undulating meadow noise (broad Zelda rolling hills, NEVER flat table!)
  const hills =
    0.58 * Math.sin(x * 0.095 + 0.55) * Math.cos(z * 0.088 - 0.35) +
    0.34 * Math.sin((x * 0.14 - z * 0.11) + 1.2) +
    0.18 * Math.cos(x * 0.22 + z * 0.19);

  // 3. Base island coastal shelf -> rolling meadow uplift
  // Keep Southeast Lurelin cove (x>14, z>12) & Southwest beach hook (x<-12, z>22) softly sloping sandy beaches!
  const seBeachZone = smoothstep(8, 28, x) * smoothstep(8, 28, z);
  const swBeachZone = smoothstep(-8, -28, x) * smoothstep(18, 34, z);
  const sHarborRim = smoothstep(24, 38, z) * (1 - smoothstep(10, 24, Math.abs(x)));
  const beachOpenness = clamp(seBeachZone * 0.9 + swBeachZone * 0.85 + sHarborRim * 0.75, 0, 1);

  // Smooth beach rise from 0.06m at waterline -> 1.15m beach crest -> ~2.65m inland rolling terrain
  let y = lerp(0.06, 1.12, smoothstep(0.0, 4.5, inland));
  const coastalRiseStart = lerp(3.6, 10.5, beachOpenness);
  const coastalRiseEnd = lerp(11.5, 20.5, beachOpenness);
  y += lerp(0.0, 1.65, smoothstep(coastalRiseStart, coastalRiseEnd, inland));
  y += hills * smoothstep(2.5, 11.0, inland);

  // 4. Sculpted Asymmetric Macro Topography (Rolling Hills, Valley Glade & Twin Northern Headlands!)
  // A. West Hillside & Windmill Bluff rising smoothly on the west flank (x < -4)
  const dWestHill = Math.hypot((x + 16.5) / 17.5, (z - 5.2) / 14.5);
  y += 2.25 * Math.exp(-dWestHill * dWestHill * 1.15) * smoothstep(3.0, 9.5, inland);

  const dWindmill = Math.hypot((x + 31.2) / 13.8, (z - 1.5) / 11.5);
  y += 3.55 * Math.exp(-dWindmill * dWindmill * 1.22) * smoothstep(2.4, 8.5, inland);

  // B. East Rolling Coastal Knoll (north of Workshop, overlooking East Cape)
  const dEastKnoll = Math.hypot((x - 24.5) / 14.0, (z + 2.5) / 12.5);
  y += 2.15 * Math.exp(-dEastKnoll * dEastKnoll * 1.25) * smoothstep(2.5, 8.5, inland);

  // C. Dramatic Northern Twin-Headland Cliff Ridge:
  //    - Northwest Lighthouse Sea-Cliff Headland (highest crown: 9.20m)
  const dLight = Math.hypot((x + 19.2) / 15.5, (z + 21.8) / 14.2);
  y += 6.75 * Math.exp(-dLight * dLight * 1.25) * smoothstep(1.8, 7.2, inland);

  //    - Northeast Lookout Pavilion Cliff Spur (distinct asymmetric height: 7.50m)
  const dPav = Math.hypot((x - 16.4) / 14.2, (z + 18.6) / 13.0);
  y += 5.15 * Math.exp(-dPav * dPav * 1.28) * smoothstep(1.8, 7.2, inland);

  //    - Connecting Northern Scenic Ridge Saddle (bridges Lighthouse & Pavilion cleanly)
  const dRidge = Math.hypot((x + 1.2) / 20.5, (z + 22.8) / 7.8);
  y += 5.65 * Math.exp(-dRidge * dRidge * 1.35) * smoothstep(2.0, 7.5, inland);

  //    - Dramatic Non-Walkable Limestone Crag Spire rising behind northern ridge (-2.4, -30.5 -> ~10.2m!)
  const dCrag = Math.hypot((x + 2.4) / 6.2, (z + 30.5) / 5.4);
  y += 4.25 * Math.exp(-dCrag * dCrag * 1.85) * smoothstep(1.5, 6.0, inland);

  //    - Gentle dip down to the Back Pier Duel Cove on far northwest coast (-14.5, -39.5)
  const dBackCove = Math.hypot((x + 15.5) / 11.5, (z + 39.0) / 9.0);
  y = lerp(y, 1.55, Math.exp(-dBackCove * dBackCove * 1.45) * 0.88);

  // D. Central Kakariko-style sunlit meadow glade near (0, 0) gently cradling down to ~2.00m
  //    (framed naturally by the higher south plaza ridge, west teahouse slope & northern twin cliffs!)
  const dGlade = Math.hypot((x - 0.0) / 10.5, (z - 0.0) / 9.5);
  const gladeDip = Math.exp(-dGlade * dGlade * 1.65);
  y = lerp(y, 1.98, gladeDip * 0.98);

  // 5. Smoothly Graded Walkable Trails & Switchbacks Carved Directly Into the Hills!
  let roadMask = 0;
  const nearTr = sampleNearestTrail(x, z);
  if (nearTr.trail) {
    const coreW = nearTr.halfW;
    const blendW = coreW + 4.4;
    if (nearTr.dist < blendW) {
      const gradeW = 1 - smoothstep(coreW * 0.72, blendW, nearTr.dist);
      y = lerp(y, nearTr.y, gradeW * 0.94);
      roadMask = Math.max(roadMask, 1 - smoothstep(coreW * 0.78, coreW + 1.05, nearTr.dist));
    }
  }

  // 6. Smoothly Blended Level Building Terraces (100% level foundations, zero cross-pad bleed!)
  let padMask = 0;
  const blendCirclePad = (cx, cz, innerR, outerR, targetY, paintRoad = 0) => {
    const d = Math.hypot(x - cx, z - cz);
    if (d < outerR) {
      const w = 1 - smoothstep(innerR, outerR, d);
      y = lerp(y, targetY, w);
      padMask = Math.max(padMask, w);
      if (paintRoad > 0) roadMask = Math.max(roadMask, (1 - smoothstep(innerR * 0.92, innerR + 1.1, d)) * paintRoad);
    }
  };
  const blendRectPad = (cx, cz, rotY, hw, hd, feather, targetY, paintRoad = 0) => {
    const d = sdRotatedRect(x, z, cx, cz, rotY, hw, hd);
    if (d < feather) {
      const w = 1 - smoothstep(0.0, feather, Math.max(0, d));
      y = lerp(y, targetY, w);
      padMask = Math.max(padMask, w);
      if (paintRoad > 0) roadMask = Math.max(roadMask, (1 - smoothstep(-0.3, 1.4, d)) * paintRoad);
    }
  };

  // Lower beach / cove shelves FIRST so higher village pads never get pulled down on their edges!
  blendCirclePad(SUNLIGHT_LANDMARKS.yard.x, SUNLIGHT_LANDMARKS.yard.z, 3.2, 6.2, SUNLIGHT_LANDMARKS.yard.y, 0.35);
  blendCirclePad(SUNLIGHT_LANDMARKS.quarryReef.x, SUNLIGHT_LANDMARKS.quarryReef.z, 3.4, 7.0, SUNLIGHT_LANDMARKS.quarryReef.y, 0.0);

  // Harbor Arrival Landing (cleanly receives FRONT_STAIRS at z1=30.6)
  blendCirclePad(0.0, 29.2, 3.8, 8.2, 2.75, 0.92);

  // A04 Summit Lookout Pavilion Terrace
  blendCirclePad(SUNLIGHT_LANDMARKS.pavilion.x, SUNLIGHT_LANDMARKS.pavilion.z, 4.8, 10.0, SUNLIGHT_LANDMARKS.pavilion.y, 0.65);

  // A03 Lighthouse Cliff-Top Terrace
  blendCirclePad(SUNLIGHT_LANDMARKS.lighthouse.x, SUNLIGHT_LANDMARKS.lighthouse.z, 5.2, 10.4, SUNLIGHT_LANDMARKS.lighthouse.y, 0.62);

  // A01 Sunlight Teahouse Elevated Mid-Hillside Terrace (rotY = +0.56, includes veranda & side terrace!)
  blendRectPad(SUNLIGHT_LANDMARKS.teahouse.x, SUNLIGHT_LANDMARKS.teahouse.z, SUNLIGHT_LANDMARKS.teahouse.rotY, 7.8, 7.0, 4.6, SUNLIGHT_LANDMARKS.teahouse.y, 0.72);

  // Windmill West Bluff Terrace (applied after Teahouse so bluff crown is 100% level!)
  blendCirclePad(SUNLIGHT_LANDMARKS.windmill.x, SUNLIGHT_LANDMARKS.windmill.z, 5.2, 9.8, SUNLIGHT_LANDMARKS.windmill.y, 0.55);

  // Off-Center Fish Fountain Coastal Terrace
  blendCirclePad(SUNLIGHT_LANDMARKS.fountain.x, SUNLIGHT_LANDMARKS.fountain.z, 6.6, 9.6, SUNLIGHT_LANDMARKS.fountain.y, 0.95);

  // A02 Fishing Workshop Low Seaside Terrace (rotY = -0.54, includes front apron & side crates!)
  blendRectPad(SUNLIGHT_LANDMARKS.workshop.x, SUNLIGHT_LANDMARKS.workshop.z, SUNLIGHT_LANDMARKS.workshop.rotY, 7.2, 6.2, 4.0, SUNLIGHT_LANDMARKS.workshop.y, 0.85);

  // 7. A4 Staircase Under-Recess Clearance: ensure ZERO terrain or grass pokes through FRONT_STAIRS!
  if (Math.abs(x) <= 4.4 && z > 27.0 && z <= 40.4) {
    let nz = z;
    // Clamp meadow terrace rim cleanly behind FRONT_STAIRS top landing (z1: 30.6)
    if (Math.abs(x) <= 4.4 && nz > 27.0) {
      nz = Math.min(nz, 28.75);
    }
    const stairT = clamp((FRONT_STAIRS.z0 - z) / (FRONT_STAIRS.z0 - FRONT_STAIRS.z1), 0, 1);
    const stairProfileY = lerp(FRONT_STAIRS.y0 - 0.18, FRONT_STAIRS.y1 - 0.14, stairT);
    const lateralBlend = 1 - smoothstep(2.9, 4.4, Math.abs(x));
    const frontBlend = smoothstep(nz, 30.8, z) * (1 - smoothstep(38.6, 40.4, z));
    const carveW = lateralBlend * frontBlend;
    if (carveW > 0.001) {
      y = Math.min(y, lerp(y, stairProfileY, carveW));
    }
  }

  // Classify surface organically for shaders, grass, and physics
  const beachMask = (1 - smoothstep(1.38, 2.25, y)) * (1 - smoothstep(5.5, 16.0, inland));
  let surfaceType = "meadow";
  if (roadMask > 0.45) surfaceType = "trail";
  else if (y < 0.62) surfaceType = "intertidal";
  else if (beachMask > 0.42 || y < 1.55) surfaceType = "beach";
  else if (y >= 7.1) surfaceType = "summit";

  return { y, coastSD, roadMask, padMask, beachMask, surfaceType };
}

// =========================================================================
// 2. PRE-BAKED 144x144 HEIGHTFIELD GRID (EXACT 0.000m RENDER == PHYSICS!)
// =========================================================================

const GRID_MIN_X = -68;
const GRID_MAX_X = 68;
const GRID_MIN_Z = -66;
const GRID_MAX_Z = 66;
const GRID_NX = 144;
const GRID_NZ = 140;
const GRID_DX = (GRID_MAX_X - GRID_MIN_X) / GRID_NX;
const GRID_DZ = (GRID_MAX_Z - GRID_MIN_Z) / GRID_NZ;
const GRID_STRIDE = GRID_NX + 1;
const GRID_VERTS = (GRID_NX + 1) * (GRID_NZ + 1);

const HF_Y = new Float32Array(GRID_VERTS);
const HF_ROAD = new Float32Array(GRID_VERTS);
const HF_BEACH = new Float32Array(GRID_VERTS);
const HF_SLOPE = new Float32Array(GRID_VERTS);
const HF_COAST = new Float32Array(GRID_VERTS);

(function bakeSunlightHeightfield() {
  for (let iz = 0; iz <= GRID_NZ; iz++) {
    const z = GRID_MIN_Z + iz * GRID_DZ;
    const rowOff = iz * GRID_STRIDE;
    for (let ix = 0; ix <= GRID_NX; ix++) {
      const x = GRID_MIN_X + ix * GRID_DX;
      const ev = evaluateAnalyticalTerrain(x, z);
      const idx = rowOff + ix;
      HF_Y[idx] = ev.y;
      HF_ROAD[idx] = ev.roadMask;
      HF_BEACH[idx] = ev.beachMask;
      HF_COAST[idx] = ev.coastSD;
    }
  }
  // Compute exact finite-difference slope magnitude (|grad(y)|) at every vertex
  for (let iz = 0; iz <= GRID_NZ; iz++) {
    const iz0 = Math.max(0, iz - 1);
    const iz1 = Math.min(GRID_NZ, iz + 1);
    const spanZ = (iz1 - iz0) * GRID_DZ;
    for (let ix = 0; ix <= GRID_NX; ix++) {
      const ix0 = Math.max(0, ix - 1);
      const ix1 = Math.min(GRID_NX, ix + 1);
      const spanX = (ix1 - ix0) * GRID_DX;
      const dydx = (HF_Y[iz * GRID_STRIDE + ix1] - HF_Y[iz * GRID_STRIDE + ix0]) / spanX;
      const dydz = (HF_Y[iz1 * GRID_STRIDE + ix] - HF_Y[iz0 * GRID_STRIDE + ix]) / spanZ;
      HF_SLOPE[iz * GRID_STRIDE + ix] = Math.hypot(dydx, dydz);
    }
  }
})();

/** Exact barycentric interpolation matching our terrain mesh triangulation (`(i00,i10,i11)` & `(i00,i11,i01)`). */
function sampleHeightfieldExact(x, z) {
  if (x < GRID_MIN_X || x >= GRID_MAX_X || z < GRID_MIN_Z || z >= GRID_MAX_Z) {
    return { inGrid: false, y: -9.8, slope: 0, roadMask: 0, beachMask: 0, coastSD: 30 };
  }
  const fx = (x - GRID_MIN_X) / GRID_DX;
  const fz = (z - GRID_MIN_Z) / GRID_DZ;
  const ix = Math.min(GRID_NX - 1, Math.floor(fx));
  const iz = Math.min(GRID_NZ - 1, Math.floor(fz));
  const tx = fx - ix;
  const tz = fz - iz;

  const i00 = iz * GRID_STRIDE + ix;
  const i10 = i00 + 1;
  const i01 = i00 + GRID_STRIDE;
  const i11 = i01 + 1;

  // Match mesh quad split diagonal (i00 -> i11)
  let y, roadMask, beachMask, coastSD, triSlope;
  if (tx >= tz) {
    // Upper-right triangle: (0,0), (1,0), (1,1)
    const w00 = 1 - tx;
    const w10 = tx - tz;
    const w11 = tz;
    y = w00 * HF_Y[i00] + w10 * HF_Y[i10] + w11 * HF_Y[i11];
    roadMask = w00 * HF_ROAD[i00] + w10 * HF_ROAD[i10] + w11 * HF_ROAD[i11];
    beachMask = w00 * HF_BEACH[i00] + w10 * HF_BEACH[i10] + w11 * HF_BEACH[i11];
    coastSD = w00 * HF_COAST[i00] + w10 * HF_COAST[i10] + w11 * HF_COAST[i11];
    const dydx = (HF_Y[i10] - HF_Y[i00]) / GRID_DX;
    const dydz = (HF_Y[i11] - HF_Y[i10]) / GRID_DZ;
    triSlope = Math.hypot(dydx, dydz);
  } else {
    // Lower-left triangle: (0,0), (1,1), (0,1)
    const w00 = 1 - tz;
    const w11 = tx;
    const w01 = tz - tx;
    y = w00 * HF_Y[i00] + w11 * HF_Y[i11] + w01 * HF_Y[i01];
    roadMask = w00 * HF_ROAD[i00] + w11 * HF_ROAD[i11] + w01 * HF_ROAD[i01];
    beachMask = w00 * HF_BEACH[i00] + w11 * HF_BEACH[i11] + w01 * HF_BEACH[i01];
    coastSD = w00 * HF_COAST[i00] + w11 * HF_COAST[i11] + w01 * HF_COAST[i01];
    const dydx = (HF_Y[i11] - HF_Y[i01]) / GRID_DX;
    const dydz = (HF_Y[i01] - HF_Y[i00]) / GRID_DZ;
    triSlope = Math.hypot(dydx, dydz);
  }
  return { inGrid: true, y, slope: triSlope, roadMask, beachMask, coastSD };
}

/** Builds the single continuous watertight sculpted terrain BufferGeometry directly from the pre-baked heightfield! */
function createContinuousSunlightTerrainGeometry() {
  const P = SUNLIGHT_PALETTE;
  const cDeep = new THREE.Color(0x164a64);
  const cSeabed = new THREE.Color(P.seabedDeep);
  const cShallow = new THREE.Color(P.shallowTeal);
  const cSandWet = new THREE.Color(P.sandWet);
  const cSand = new THREE.Color(P.sand);
  const cRoad = new THREE.Color(P.roadWarm);
  const cGrassDark = new THREE.Color(P.grassDark);
  const cGrassMain = new THREE.Color(P.grassMain);
  const cGrassLight = new THREE.Color(P.grassLight);
  const cCliff = new THREE.Color(P.cliffMain);
  const cCliffDark = new THREE.Color(P.cliffDark);
  const tmp = new THREE.Color();
  const tmp2 = new THREE.Color();

  const positions = new Float32Array(GRID_VERTS * 3);
  const colors = new Float32Array(GRID_VERTS * 3);

  for (let iz = 0; iz <= GRID_NZ; iz++) {
    const z = GRID_MIN_Z + iz * GRID_DZ;
    for (let ix = 0; ix <= GRID_NX; ix++) {
      const x = GRID_MIN_X + ix * GRID_DX;
      const idx = iz * GRID_STRIDE + ix;
      const y = HF_Y[idx];
      const road = HF_ROAD[idx];
      const beach = HF_BEACH[idx];
      const slope = HF_SLOPE[idx];

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      if (y < -2.6) {
        tmp.copy(cDeep).lerp(cSeabed, smoothstep(-9.2, -2.6, y));
      } else if (y < -0.12) {
        tmp.copy(cSeabed).lerp(cShallow, smoothstep(-2.6, -0.12, y));
      } else if (y < 0.55) {
        tmp.copy(cShallow).lerp(cSandWet, smoothstep(-0.12, 0.55, y));
      } else {
        // Lush rolling meadow gradient: deeper emerald in valleys -> sunlit lime on breezy hilltops!
        const meadowWave = Math.sin(x * 0.11 + 0.5) * Math.cos(z * 0.10 - 0.7) * 0.5 + 0.5;
        const elevLight = smoothstep(2.1, 8.8, y);
        tmp.copy(cGrassDark).lerp(cGrassMain, smoothstep(0.12, 0.65, meadowWave * 0.65 + elevLight * 0.35));
        tmp.lerp(cGrassLight, smoothstep(0.55, 0.96, elevLight * 0.6 + meadowWave * 0.4) * 0.68);

        // Warm golden beach sand blend near shoreline
        const sandFactor = clamp(beach * 1.15 + (1 - smoothstep(0.65, 1.82, y)), 0, 1);
        tmp2.copy(cSandWet).lerp(cSand, smoothstep(0.45, 0.95, y));
        tmp.lerp(tmp2, sandFactor);

        // Warm compacted coastal earth / cobblestone footpaths
        if (road > 0.02 && y > 0.95) {
          tmp.lerp(cRoad, clamp(road * 0.92, 0, 0.92));
        }

        // Dramatic stratified coastal limestone cliffs wherever terrain rises steeply (slope > 0.58)
        const cliffFactor = smoothstep(0.54, 0.96, slope) * smoothstep(1.25, 2.25, y) * (1 - road * 0.85);
        if (cliffFactor > 0.01) {
          tmp2.copy(cCliffDark).lerp(cCliff, smoothstep(0.54, 1.35, slope));
          tmp.lerp(tmp2, cliffFactor);
        }
      }

      colors[idx * 3] = tmp.r;
      colors[idx * 3 + 1] = tmp.g;
      colors[idx * 3 + 2] = tmp.b;
    }
  }

  // Build watertight triangles, culling completely deep-ocean outer quads to keep draw budget ultra-lean!
  const indices = [];
  for (let iz = 0; iz < GRID_NZ; iz++) {
    for (let ix = 0; ix < GRID_NX; ix++) {
      const i00 = iz * GRID_STRIDE + ix;
      const i10 = i00 + 1;
      const i01 = i00 + GRID_STRIDE;
      const i11 = i01 + 1;
      // Keep every quad within 26m of coastline so seabed descends cleanly far below ocean wave troughs
      if (HF_COAST[i00] > 24 && HF_COAST[i10] > 24 && HF_COAST[i01] > 24 && HF_COAST[i11] > 24) {
        continue;
      }
      // Strictly +Y upward CCW winding matching sampleHeightfieldExact's diagonal (i00 -> i11)!
      indices.push(i00, i11, i10);
      indices.push(i00, i01, i11);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Organic shoreline-hugging coastal foam strip wrapping every crescent bay & rocky headland! */
function createOrganicShoreFoamGeometry(segs = 128) {
  const verts = [];
  const indices = [];
  for (let s = 0; s <= segs; s++) {
    const a = (s / segs) * Math.PI * 2;
    const rBase = sampleSunlightCoastRadius(a);
    const wobble = Math.sin(a * 11 + 1.4) * 0.45 + Math.cos(a * 17 - 0.6) * 0.25;
    const rIn = rBase + 0.25 + wobble * 0.28;
    const rOut = rBase + 2.35 + wobble;
    verts.push(Math.cos(a) * rIn, 0.08, Math.sin(a) * rIn);
    verts.push(Math.cos(a) * rOut, 0.06, Math.sin(a) * rOut);
  }
  for (let s = 0; s < segs; s++) {
    const i = s * 2;
    indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// =========================================================================
// 3. SHARED PROP BUILDERS & INSTANCE BATCHER
// =========================================================================

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL8 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);

class InstanceBatcher {
  constructor() {
    this.buckets = new Map();
  }
  add(key, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, colorHex = 0xffffff) {
    if (!this.buckets.has(key)) this.buckets.set(key, { geo, mat, items: [] });
    this.buckets.get(key).items.push({ x, y, z, sx, sy, sz, rx, ry, rz, colorHex });
  }
  flush(parent) {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (const [key, { geo, mat, items }] of this.buckets.entries()) {
      if (!items.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      im.name = `instanced_${key}`;
      im.castShadow = key !== "plaza_tiles" && key !== "flowers";
      im.receiveShadow = true;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(it.rx, it.ry, it.rz);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        col.setHex(it.colorHex);
        im.setColorAt(i, col);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      parent.add(im);
    }
  }
}

function buildBeveledStairs(parent, st, steps, mats, occluders = null) {
  const stairsMesh = new THREE.Mesh(
    createContinuousStairsGeometry(st.w, steps, st.z0, st.y0, st.z1, st.y1),
    mats.stoneLight
  );
  stairsMesh.position.x = st.x;
  stairsMesh.castShadow = true;
  stairsMesh.receiveShadow = true;
  parent.add(stairsMesh);
  if (occluders) occluders.push(stairsMesh);

  const wallGeo = createBeveledBoxGeometry(1.0, 1.0, 1.0, 0.03);
  const totalLen = Math.hypot(st.z1 - st.z0, st.y1 - st.y0);
  const pitch = Math.atan2(st.y1 - st.y0, Math.abs(st.z1 - st.z0));
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(wallGeo, mats.stoneDark);
    wall.position.set(st.x + s * (st.w * 0.5 + 0.32), (st.y0 + st.y1) * 0.5 + 0.16, (st.z0 + st.z1) * 0.5);
    wall.rotation.x = pitch;
    wall.scale.set(0.56, 0.82, totalLen + 0.12);
    wall.castShadow = true;
    wall.receiveShadow = true;
    parent.add(wall);
    if (occluders) occluders.push(wall);
  }
}

function buildBracketLamp(parent, x, y, z, yaw, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const plinth = new THREE.Mesh(CYL8, mats.stone);
  plinth.position.y = 0.22;
  plinth.scale.set(0.52, 0.44, 0.52);
  const post = new THREE.Mesh(BOX, mats.woodDark);
  post.position.y = 1.65;
  post.scale.set(0.18, 2.7, 0.18);
  post.castShadow = true;
  const arm = new THREE.Mesh(BOX, mats.woodDark);
  arm.position.set(0.42, 2.88, 0);
  arm.scale.set(0.92, 0.12, 0.12);
  const cap = new THREE.Mesh(CYL8, mats.roofBlueDark);
  cap.position.set(0.76, 2.76, 0);
  cap.scale.set(0.46, 0.16, 0.46);
  const glow = new THREE.Mesh(BOX, mats.glow);
  glow.position.set(0.76, 2.46, 0);
  glow.scale.set(0.32, 0.42, 0.32);
  g.add(plinth, post, arm, cap, glow);
  parent.add(g);
  attachZeldaProp(parent, ZELDA_ASSETS.lamp, { x, y, z, ry: yaw, scale: 1.0, fallbackNode: g });
}

function buildWarmNoticeBoard(parent, x, y, z, ry, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  for (const sx of [-1.05, 1.05]) {
    const leg = new THREE.Mesh(BOX, mats.woodDark);
    leg.position.set(sx, 1.15, 0);
    leg.scale.set(0.2, 2.3, 0.2);
    leg.castShadow = true;
    g.add(leg);
  }
  const board = new THREE.Mesh(BOX, mats.woodLight);
  board.position.set(0, 1.48, 0);
  board.scale.set(2.25, 1.32, 0.14);
  const roof = new THREE.Mesh(BOX, mats.roofBlue);
  roof.position.set(0, 2.32, 0.04);
  roof.rotation.x = 0.18;
  roof.scale.set(2.75, 0.18, 0.82);
  roof.castShadow = true;
  g.add(board, roof);
  parent.add(g);
  attachZeldaProp(parent, ZELDA_ASSETS.noticeboard, { x, y, z, ry, scale: 1.0, fallbackNode: g });
}

function buildRoundTree(parent, x, y, z, s, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  const trunk = new THREE.Mesh(CYL8, mats.woodMain);
  trunk.position.y = 1.25;
  trunk.rotation.z = 0.06;
  trunk.scale.set(0.54, 2.55, 0.54);
  trunk.castShadow = true;
  const rockGeo = createFacetedRockGeometry(1);
  const c1 = new THREE.Mesh(rockGeo, mats.leafDark);
  c1.position.set(0, 2.8, 0);
  c1.scale.set(1.45, 1.15, 1.45);
  c1.castShadow = true;
  const c2 = new THREE.Mesh(rockGeo, mats.leafMain);
  c2.position.set(0.68, 3.22, 0.42);
  c2.scale.set(1.05, 0.9, 1.05);
  g.add(trunk, c1, c2);
  parent.add(g);
  attachZeldaProp(parent, ZELDA_ASSETS.oakTree, { x, y: y - 0.10, z, ry: x * 0.37 + z * 0.21, scale: s * 1.18, fallbackNode: g });
}

function buildStylizedPalm(parent, x, y, z, h, rotY, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const segs = 6;
  const segH = h / segs;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const lean = 0.14 + t * 0.24;
    const rad = lerp(0.46, 0.24, t);
    const seg = new THREE.Mesh(CYL8, i % 2 === 0 ? mats.woodMain : mats.woodDark);
    seg.position.set(cx + Math.sin(lean) * segH * 0.5, cy + segH * 0.5, 0);
    seg.rotation.z = -lean;
    seg.scale.set(rad, segH * 1.08, rad);
    seg.castShadow = true;
    g.add(seg);
    cx += Math.sin(lean) * segH * 0.88;
    cy += Math.cos(lean) * segH * 0.94;
  }
  const leafGeo = createLeafGeometry(2.75, 1.08);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const frond = new THREE.Mesh(leafGeo, i % 2 === 0 ? mats.leafMain : mats.leafLight);
    frond.position.set(cx, cy + 0.12, 0);
    frond.rotation.y = a;
    frond.rotation.x = 0.22 + (i % 2) * 0.12;
    frond.castShadow = true;
    g.add(frond);
  }
  parent.add(g);
  attachZeldaProp(parent, ZELDA_ASSETS.palmTree, { x, y: y - 0.12, z, ry: rotY, scale: h / 5.65, fallbackNode: g });
}

function buildDockedSkiff(parent, x, y, z, ry, mats) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  const hull = new THREE.Mesh(createHullGeometry(4.8, 2.25, 0.95), mats.roofBlue);
  hull.castShadow = true;
  hull.receiveShadow = true;
  const gunwale = new THREE.Mesh(createHullGeometry(4.92, 2.34, 0.16), mats.trimWhite);
  gunwale.position.y = 0.86;
  const cabin = new THREE.Mesh(BOX, mats.trimWhite);
  cabin.position.set(0, 1.48, -0.45);
  cabin.scale.set(1.48, 1.1, 1.65);
  cabin.castShadow = true;
  g.add(hull, gunwale, cabin);
  parent.add(g);
  attachZeldaProp(parent, ZELDA_ASSETS.skiff, { x, y, z, ry, scale: 1.02, fallbackNode: g });
}

// =========================================================================
// 4. SHARED GRASS EXCLUSION HELPER (SYNCED 1-TO-1 WITH NEW TERRAIN & BUILDINGS)
// =========================================================================

export function isClearForSunlightGrass(x, z, h) {
  if (!h || !h.valid) return false;
  if (h.y < 1.82) return false;
  if (h.surfaceType === "stairs" || h.surfaceType === "pier" || h.surfaceType === "ramp" || h.surfaceType === "trail" || h.surfaceType === "beach" || h.surfaceType === "intertidal") {
    return false;
  }
  const hf = sampleHeightfieldExact(x, z);
  // Keep steep rocky cliffs & compacted dirt trails crisp while letting lush grass sweep up rolling green slopes!
  if (hf.slope > 0.66 || hf.roadMask > 0.34 || hf.beachMask > 0.36) return false;

  // Front stairs & arrival landing clearance
  if (Math.abs(x) < 4.5 && z > 26.8 && z < 41.0) return false;

  // Off-center Fountain Cobblestone Plaza
  const ft = SUNLIGHT_LANDMARKS.fountain;
  if (Math.hypot(x - ft.x, z - ft.z) < 7.6) return false;

  // A01 Teahouse rotated footprint + veranda + side terrace
  const th = SUNLIGHT_LANDMARKS.teahouse;
  if (sdRotatedRect(x, z, th.x, th.z, th.rotY, 7.6, 7.4) < 0.8) return false;

  // A02 Fishing Workshop rotated footprint + front step + crates
  const ws = SUNLIGHT_LANDMARKS.workshop;
  if (sdRotatedRect(x, z, ws.x, ws.z, ws.rotY, 6.8, 5.8) < 0.8) return false;

  // Windmill, Lighthouse & Pavilion foundations
  const wm = SUNLIGHT_LANDMARKS.windmill;
  if (Math.hypot(x - wm.x, z - wm.z) < 3.8) return false;
  const lh = SUNLIGHT_LANDMARKS.lighthouse;
  if (Math.hypot(x - lh.x, z - lh.z) < 4.1) return false;
  const pv = SUNLIGHT_LANDMARKS.pavilion;
  if (Math.hypot(x - pv.x, z - pv.z) < 4.1) return false;

  return true;
}

// =========================================================================
// 5. MAIN SUNLIGHT ISLAND V4 TERRAIN & STAGGERED VILLAGE ENVIRONMENT BUILDER
// =========================================================================

export function buildSunlightTerrainV2(islandGrp, _ir = 42.0) {
  if (CENTRAL_CONTINENT_V2_ENABLED) {
    const hub = createCentralContinentHub(islandGrp, { parentIsHarborLocal: true, quality: "high" });
    const root = hub.root;
    root.userData.continentHub = hub;
    root.userData.shoreFoam = null;
    root.userData.zeldaGrassSea = null;
    root.userData.zeldaScenics = null;
    root.userData.occluders = hub.getOccluders();
    root.userData.colliders = hub.colliders;
    return root;
  }
  const mats = getSunlightMaterials();
  const P = SUNLIGHT_PALETTE;
  const root = new THREE.Group();
  root.name = "sunlight_terrain_v4_natural";
  const batch = new InstanceBatcher();
  const occluders = [];
  const terrainColliders = [];

  // 1. SINGLE CONTINUOUS SCULPTED NATURAL TERRAIN MESH (rolling hills, bays, cliffs, beaches & seamless seabed!)
  const terrainMesh = new THREE.Mesh(createContinuousSunlightTerrainGeometry(), mats.vertexSmooth);
  terrainMesh.name = "terrain_sunlight_continuous_v4";
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  root.add(terrainMesh);
  occluders.push(terrainMesh);

  // 2. ORGANIC SHORELINE-MATCHED FOAM RIBBON hugging every crescent bay & promontory!
  const shoreFoam = new THREE.Mesh(createOrganicShoreFoamGeometry(128), mats.shoreFoam);
  shoreFoam.name = "terrain_shore_foam";
  shoreFoam.renderOrder = 2;
  root.add(shoreFoam);
  root.userData.shoreFoam = shoreFoam;

  if (SUNLIGHT_BLANK_FLAT_MODE) {
    // Flattened clean blank Sunlight Island: keep ONLY the island terrain & shore foam!
    root.userData.zeldaGrassSea = null;
    root.userData.zeldaScenics = null;
    root.userData.occluders = occluders;
    root.userData.colliders = [];
    islandGrp.add(root);
    return root;
  }

  // 3. HAND-LAID BEVELED COBBLESTONE PLAZA RING around Off-Center Fish Fountain + Organic Stepping Stones along Hillside Paths!
  const tileGeo = createStoneTileGeometry();
  const tileShades = [P.flowerWhite, P.roadWarm, P.stoneLight];
  const ft = SUNLIGHT_LANDMARKS.fountain;
  const plazaRings = [
    { r: 3.75, count: 16, w: 1.28, d: 1.12 },
    { r: 5.05, count: 22, w: 1.26, d: 1.10 },
    { r: 6.32, count: 28, w: 1.22, d: 1.06 },
  ];
  plazaRings.forEach((rg, rIdx) => {
    for (let i = 0; i < rg.count; i++) {
      const a = ((i + (rIdx % 2) * 0.5) / rg.count) * Math.PI * 2;
      const tx = ft.x + Math.cos(a) * rg.r;
      const tz = ft.z + Math.sin(a) * rg.r;
      const ty = sampleHeightfieldExact(tx, tz).y;
      batch.add("plaza_tiles", tileGeo, mats.stoneInstanced, tx, ty + 0.025, tz, rg.w, 1.0, rg.d, 0, -a, 0, tileShades[(i + rIdx) % 3]);
    }
  });

  // Scatter subtle stepping stones following the curved village & hillside trails (hugs exact terrain slope!)
  for (const tr of CACHED_TRAILS) {
    if (tr.id === "trail_east_beach_slope") continue; // keep beach slope pure sunlit sand!
    const stepStride = tr.id === "trail_harbor_arrival" || tr.id === "trail_plaza_teahouse" ? 2 : 3;
    for (let i = 1; i < tr.samples.length - 1; i += stepStride) {
      const s = tr.samples[i];
      const lateral = ((i % 2 === 0 ? 1 : -1) * 0.42);
      const px = s.center.x + s.right.x * lateral;
      const pz = s.center.z + s.right.z * lateral;
      if (Math.hypot(px - ft.x, pz - ft.z) < 7.2) continue;
      const py = sampleHeightfieldExact(px, pz).y;
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      const aheadY = sampleHeightfieldExact(px + s.tangent.x * 0.6, pz + s.tangent.z * 0.6).y;
      const pitch = -Math.atan2(aheadY - py, 0.6);
      batch.add(
        "plaza_tiles", tileGeo, mats.stoneInstanced,
        px, py + 0.02, pz,
        1.15 + (i % 3) * 0.14, 0.9, 0.95 + ((i + 1) % 2) * 0.18,
        pitch, yaw, 0,
        tileShades[i % 3]
      );
    }
  }

  // 4. HARBOR ARRIVAL STONE STAIRS (cleanly bridges T-boardwalk to Harbor Archway terrace!)
  buildBeveledStairs(root, FRONT_STAIRS, 9, mats, occluders);
  {
    const st = FRONT_STAIRS;
    const zMin = Math.min(st.z0, st.z1);
    const zMax = Math.max(st.z0, st.z1);
    const yMin = Math.min(st.y0, st.y1) - 0.4;
    const yMax = Math.max(st.y0, st.y1) + 1.5;
    const hw = st.w * 0.5;
    terrainColliders.push({ minX: st.x - hw - 0.38, maxX: st.x - hw + 0.04, minZ: zMin, maxZ: zMax, minY: yMin, maxY: yMax });
    terrainColliders.push({ minX: st.x + hw - 0.04, maxX: st.x + hw + 0.38, minZ: zMin, maxZ: zMax, minY: yMin, maxY: yMax });
  }

  // 5. TIMBER T-DOCK, PILINGS, STALL, CRATES, BARREL, LANTERN CRANE, SKIFF & DRIFTWOOD BEACH ROPE FENCE
  const plankGeo = createWoodPlankGeometry();
  const woodShades = [P.woodLight, P.woodMain, P.woodDark];
  for (let x = -6.6; x <= 9.6; x += 0.44) {
    const shade = woodShades[Math.abs(Math.round(x * 7)) % 3];
    const lenVar = 3.9 + ((Math.round(x * 5) % 3) - 1) * 0.12;
    batch.add("dock_planks", plankGeo, mats.woodInstanced, x, PIER_Y - 0.05, 41.0, lenVar, 1.0, 1.0, 0, Math.PI / 2, 0, shade);
  }
  for (let z = 43.1; z <= 49.1; z += 0.44) {
    const shade = woodShades[Math.abs(Math.round(z * 5)) % 3];
    batch.add("dock_planks", plankGeo, mats.woodInstanced, 0, PIER_Y + 0.06, z, 5.5, 1.0, 1.0, 0, 0, 0, shade);
  }
  for (const [px, pz] of [[-6.4, 42.9], [-2.7, 42.9], [2.7, 42.9], [6.4, 42.9], [9.5, 42.9], [-2.7, 49.0], [2.7, 49.0]]) {
    batch.add("pilings", CYL8, mats.woodInstanced, px, 0.55, pz, 0.46, 2.35, 0.46, 0, 0, 0, P.woodDark);
  }

  // Striped dock fish-market stall on right wing (clear of Island Owner)
  const stall = new THREE.Group();
  stall.position.set(4.6, PIER_Y, 40.8);
  for (const [px, pz] of [[-1.05, -0.68], [1.05, -0.68], [-1.05, 0.68], [1.05, 0.68]]) {
    const p = new THREE.Mesh(BOX, mats.woodDark);
    p.position.set(px, 0.95, pz);
    p.scale.set(0.16, 1.9, 0.16);
    p.castShadow = true;
    stall.add(p);
  }
  const counter = new THREE.Mesh(BOX, mats.woodLight);
  counter.position.set(0, 0.45, 0);
  counter.scale.set(2.15, 0.85, 1.32);
  stall.add(counter);
  for (let i = 0; i < 6; i++) {
    const aw = new THREE.Mesh(BOX, i % 2 === 0 ? mats.roofBlue : mats.trimWhite);
    aw.position.set(-1.05 + i * 0.42, 1.95, 0);
    aw.scale.set(0.41, 0.14, 1.82);
    aw.rotation.x = 0.14;
    aw.castShadow = true;
    stall.add(aw);
  }
  root.add(stall);

  buildHoopedBarrel(root, 6.7, PIER_Y, 40.6, 1.0);
  for (let i = 0; i < 3; i++) {
    const rod = new THREE.Mesh(CYL8, mats.woodLight);
    rod.position.set(6.6 + i * 0.12, PIER_Y + 1.38, 40.55 + (i - 1) * 0.08);
    rod.rotation.z = -0.15 + i * 0.14;
    rod.scale.set(0.06, 2.3, 0.06);
    root.add(rod);
  }
  buildSlattedCrate(root, 7.55, PIER_Y, 41.2, 0.78, 0.12);
  buildSlattedCrate(root, 7.50, PIER_Y + 0.78, 41.15, 0.56, 0.45);

  const crane = new THREE.Group();
  crane.position.set(8.6, PIER_Y, 41.8);
  const cPost = new THREE.Mesh(BOX, mats.woodDark);
  cPost.position.set(0, 1.85, 0);
  cPost.scale.set(0.28, 3.7, 0.28);
  cPost.castShadow = true;
  const cArm = new THREE.Mesh(BOX, mats.woodDark);
  cArm.position.set(1.05, 3.45, 0);
  cArm.scale.set(2.3, 0.24, 0.24);
  const cBrace = new THREE.Mesh(BOX, mats.woodDark);
  cBrace.position.set(0.62, 2.95, 0);
  cBrace.rotation.z = 0.78;
  cBrace.scale.set(1.45, 0.16, 0.16);
  const cCap = new THREE.Mesh(CYL8, mats.roofBlueDark);
  cCap.position.set(1.95, 3.12, 0);
  cCap.scale.set(0.52, 0.18, 0.52);
  const cLamp = new THREE.Mesh(BOX, mats.glow);
  cLamp.position.set(1.95, 2.8, 0);
  cLamp.scale.set(0.36, 0.48, 0.36);
  crane.add(cPost, cArm, cBrace, cCap, cLamp);
  root.add(crane);
  buildDockedSkiff(root, 13.4, 0.18, 42.6, -0.48, mats);

  // Life buoy on south pier side
  const buoyGrp = new THREE.Group();
  buoyGrp.position.set(2.85, PIER_Y - 0.12, 45.2);
  buoyGrp.rotation.y = Math.PI / 2;
  buoyGrp.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 8, 16), mats.coralRed));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.04, 6, 10), mats.trimWhite);
    band.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0);
    band.rotation.z = a;
    buoyGrp.add(band);
  }
  root.add(buoyGrp);

  // Curved driftwood rope fence tracing the southwest tidepool curve (grounded to exact terrain height!)
  const ropeAnchorXZ = [[-13.2, 34.4], [-10.8, 35.6], [-8.4, 36.2], [-6.1, 37.8]];
  const ropePosts = ropeAnchorXZ.map(([rx, rz]) => {
    const ry = Math.max(0.75, sampleHeightfieldExact(rx, rz).y);
    return new THREE.Vector3(rx, ry + 0.78, rz);
  });
  for (let i = 0; i < ropePosts.length; i++) {
    const pt = ropePosts[i];
    batch.add("fence_posts", CYL8, mats.woodInstanced, pt.x, pt.y - 0.28, pt.z, 0.24, 1.08, 0.24, 0, 0, 0, P.woodDark);
    if (i < ropePosts.length - 1) {
      const a = pt;
      const b = ropePosts[i + 1];
      root.add(new THREE.Mesh(createRopeGeometry(a, b, 0.24, 0.045), mats.rope));
      const rLen = Math.hypot(b.x - a.x, b.z - a.z);
      const rYaw = Math.atan2(b.x - a.x, b.z - a.z);
      terrainColliders.push({
        ox: (a.x + b.x) * 0.5, oz: (a.z + b.z) * 0.5, rotY: Math.abs(rYaw) < 1e-4 ? 1e-4 : rYaw,
        minX: -0.22, maxX: 0.22, minZ: -rLen * 0.5 - 0.14, maxZ: rLen * 0.5 + 0.14,
        minY: Math.min(a.y, b.y) - 1.2, maxY: Math.max(a.y, b.y) + 1.0,
      });
    }
  }

  // 6. SCULPTED COASTAL LIMESTONE BOULDERS & CLIFF ROCK OUTCROPS (grounded cleanly into headlands & coves!)
  const rockGeo0 = createFacetedRockGeometry(0);
  const rockClusters = [
    // Southwest sandy hook tidepool rocks
    [-25.5, 34.2, 1.95], [-36.8, 24.5, 2.25], [-43.5, 9.8, 2.1],
    // Southeast cape & rocky headland outcrops
    [25.2, 33.4, 1.75], [38.2, 21.8, 2.3], [42.5, -1.5, 2.4],
    // Northern twin-cliff rock outcrops & crag spire accents
    [-32.5, -24.0, 2.5], [-2.4, -30.5, 2.8], [29.0, -21.5, 2.3],
    // Mid-slope natural rock accents tucked beside hillside bends (breaks flat green!)
    [-4.8, -11.5, 1.85], [10.8, -8.8, 1.65], [-23.5, 14.5, 1.75],
  ];
  rockClusters.forEach(([rx, rz, sc], rIdx) => {
    const ry = sampleHeightfieldExact(rx, rz).y;
    terrainColliders.push({ ox: rx, oz: rz, r: 1.48 * sc, minY: ry - 1.0, maxY: ry + 3.6 });
    terrainColliders.push({ ox: rx + 1.35 * sc, oz: rz + 0.72 * sc, r: 0.92 * sc, minY: ry - 1.0, maxY: ry + 2.6 });
    const fb = new THREE.Group();
    const r0 = new THREE.Mesh(rockGeo0, mats.stone);
    r0.position.set(rx, ry + 0.25 * sc, rz);
    r0.scale.set(1.45 * sc, 0.95 * sc, 1.38 * sc);
    fb.add(r0);
    root.add(fb);
    attachZeldaProp(root, rIdx % 2 === 0 ? ZELDA_ASSETS.rockA : ZELDA_ASSETS.rockB, {
      x: rx, y: ry - 0.28, z: rz, ry: rx * 0.42 + rIdx, scale: sc * 0.96, fallbackNode: fb,
    });
    attachZeldaProp(root, rIdx % 2 === 0 ? ZELDA_ASSETS.rockB : ZELDA_ASSETS.rockA, {
      x: rx + 1.4 * sc, y: sampleHeightfieldExact(rx + 1.4 * sc, rz + 0.72 * sc).y - 0.28, z: rz + 0.72 * sc,
      ry: rz * 0.58, scale: sc * 0.60,
    });
  });

  // Beach starfish & scallop shells hugging our curved crescent sands
  const starGeo = createStarfishGeometry(0.36);
  const shellGeo = createShellGeometry(0.28);
  const beachShells = [
    [-19.5, 32.8, true], [-22.4, 30.6, false], [-30.2, 26.5, true],
    [17.5, 32.2, true], [20.8, 30.4, false], [26.4, 27.6, true], [14.2, 34.4, false],
  ];
  for (const [sx, sz, isStar] of beachShells) {
    const sy = sampleHeightfieldExact(sx, sz).y;
    const item = new THREE.Mesh(isStar ? starGeo : shellGeo, isStar ? mats.coralRed : mats.trimWhite);
    item.position.set(sx, sy + 0.04, sz);
    item.rotation.y = sx * 0.7;
    root.add(item);
  }

  // 7. ASYMMETRIC VILLAGE PROPS: NOTICE BOARD, MAILBOX, STAGGERED LAMPS, CLIFF RAILINGS & SCENIC BENCHES
  const nb = SUNLIGHT_LANDMARKS.noticeBoard;
  const nbY = sampleHeightfieldExact(nb.x, nb.z).y;
  buildWarmNoticeBoard(root, nb.x, nbY, nb.z, nb.rotY, mats);
  terrainColliders.push({ ox: nb.x, oz: nb.z, rotY: nb.rotY, minX: -1.15, maxX: 1.15, minZ: -0.35, maxZ: 0.35, minY: nbY - 0.4, maxY: nbY + 2.8 });

  const mb = SUNLIGHT_LANDMARKS.mailbox;
  const mbY = sampleHeightfieldExact(mb.x, mb.z).y;
  const mbPost = new THREE.Mesh(BOX, mats.woodDark);
  mbPost.position.set(mb.x, mbY + 0.55, mb.z);
  mbPost.scale.set(0.16, 1.1, 0.16);
  const mbBox = new THREE.Mesh(BOX, mats.coralRed);
  mbBox.position.set(mb.x, mbY + 1.18, mb.z);
  mbBox.rotation.y = mb.rotY;
  mbBox.scale.set(0.45, 0.36, 0.62);
  root.add(mbPost, mbBox);
  terrainColliders.push({ ox: mb.x, oz: mb.z, r: 0.38, minY: mbY - 0.4, maxY: mbY + 1.8 });

  // Staggered coastal bracket lamps guiding the eye along the curved trails (ZERO mirror pairs!)
  const lampSpots = [
    [-3.4, 27.6, 0.35],
    [4.8, 22.8, -2.55],
    [8.2, 16.4, -1.95],
    [-4.8, 12.2, 0.55],
    [-11.8, 13.8, 0.78],
    [13.4, 3.2, -2.45],
    [18.8, -12.6, -2.85],
    [-14.2, -20.6, 0.42],
  ];
  for (const [lx, lz, yaw] of lampSpots) {
    const ly = sampleHeightfieldExact(lx, lz).y;
    buildBracketLamp(root, lx, ly, lz, yaw, mats);
    terrainColliders.push({ ox: lx, oz: lz, r: 0.32, minY: ly - 0.4, maxY: ly + 3.6 });
  }

  // Blue pennant trail-marker flags guiding explorers along the scenic east switchback & northern ridge
  for (const [fx, fz, fyaw] of [[15.8, -0.5, 0.4], [20.2, -13.2, -0.5], [-4.8, -21.2, 0.2]]) {
    const fy = sampleHeightfieldExact(fx, fz).y;
    const g = new THREE.Group();
    g.position.set(fx, fy, fz);
    g.rotation.y = fyaw;
    const pole = new THREE.Mesh(BOX, mats.woodDark);
    pole.position.set(0, 1.0, 0);
    pole.scale.set(0.14, 2.0, 0.14);
    const banner = new THREE.Mesh(BOX, mats.roofBlue);
    banner.position.set(0.38, 1.62, 0);
    banner.scale.set(0.72, 0.92, 0.08);
    const emblem = new THREE.Mesh(BOX, mats.trimWhite);
    emblem.position.set(0.38, 1.65, 0.05);
    emblem.scale.set(0.26, 0.34, 0.04);
    g.add(pole, banner, emblem);
    root.add(g);
  }

  // Natural cliff-overlook timber-and-rope railings ONLY along real dramatic drop-offs (open sunlit flow on east beach!)
  const fenceRuns = [
    [-11.6, 28.4, -4.4, 29.6],
    [-34.6, 6.2, -28.8, 8.4],
    [12.2, -23.6, 19.6, -23.2],
    [-24.2, -25.6, -15.4, -27.2],
  ];
  for (const [x1, z1, x2, z2] of fenceRuns) {
    const y1 = sampleHeightfieldExact(x1, z1).y;
    const y2 = sampleHeightfieldExact(x2, z2).y;
    const len = Math.hypot(x2 - x1, z2 - z1);
    const yaw = Math.atan2(x2 - x1, z2 - z1);
    const pitch = -Math.atan2(y2 - y1, len);
    batch.add("fence_rails", BOX, mats.woodInstanced, (x1 + x2) * 0.5, (y1 + y2) * 0.5 + 0.52, (z1 + z2) * 0.5, 0.09, 0.09, len, pitch, yaw, 0, P.rope);
    for (let k = 0; k <= 3; k++) {
      const f = k / 3;
      const fx = lerp(x1, x2, f);
      const fz = lerp(z1, z2, f);
      const fy = sampleHeightfieldExact(fx, fz).y;
      batch.add("fence_posts", CYL8, mats.woodInstanced, fx, fy + 0.36, fz, 0.22, 0.78, 0.22, 0, 0, 0, P.woodMain);
    }
    terrainColliders.push({
      ox: (x1 + x2) * 0.5, oz: (z1 + z2) * 0.5, rotY: Math.abs(yaw) < 1e-4 ? 1e-4 : yaw,
      minX: -0.22, maxX: 0.22, minZ: -len * 0.5 - 0.16, maxZ: len * 0.5 + 0.16,
      minY: Math.min(y1, y2) - 0.4, maxY: Math.max(y1, y2) + 1.6,
    });
  }

  // Asymmetric scenic wooden benches (facing harbor vista, fountain & hillside!)
  for (const b of SUNLIGHT_BENCHES) {
    const by = sampleHeightfieldExact(b.x, b.z).y;
    const bg = new THREE.Group();
    bg.position.set(b.x, by, b.z);
    bg.rotation.y = b.ry;
    const seat = new THREE.Mesh(BOX, mats.woodLight);
    seat.position.set(0, 0.48, 0);
    seat.scale.set(2.2, 0.14, 0.62);
    seat.castShadow = true;
    const back = new THREE.Mesh(BOX, mats.woodMain);
    back.position.set(0, 0.86, -0.25);
    back.scale.set(2.2, 0.55, 0.12);
    bg.add(seat, back);
    root.add(bg);
    terrainColliders.push({
      ox: b.x, oz: b.z, rotY: Math.abs(b.ry) < 1e-4 ? 1e-4 : b.ry,
      minX: -1.15, maxX: 1.15, minZ: -0.42, maxZ: 0.42,
      minY: by - 0.4, maxY: by + 1.5,
    });
  }

  // 8. ORGANIC CLUSTERED VEGETATION: SWEEPING COASTAL PALMS, GROVES OF HYRULE OAKS, CLOUD BUSHES & WILDFLOWERS
  // Asymmetric coastal palms hugging curving sandy bays (every palm grounded via exact heightfield!)
  const palmSpots = [
    [-24.2, 29.8, 6.2, 0.85], [-31.8, 22.4, 5.6, 1.95], [-17.8, 31.2, 5.2, 0.25],
    [22.4, 28.6, 6.1, 3.65], [32.8, 17.8, 5.7, 2.75], [36.2, 8.6, 6.4, 4.10],
    [17.5, 29.5, 5.3, 4.85], [-39.0, 12.2, 5.8, 1.45],
  ];
  for (const [px, pz, ph, rot] of palmSpots) {
    const py = sampleHeightfieldExact(px, pz).y;
    buildStylizedPalm(root, px, py, pz, ph, rot, mats);
    terrainColliders.push({ ox: px, oz: pz, r: 0.48, minY: py - 0.6, maxY: py + 5.0 });
  }

  // Asymmetric multi-scale groves of Hyrule Cloud-Canopy Oaks framing hillsides, Teahouse, Windmill & Summits
  const oakSpots = [
    // Hillside grove hugging behind Sunlight Teahouse & Windmill ridge
    [-23.8, 11.5, 1.38], [-27.2, 7.6, 1.12], [-8.8, -2.6, 1.24],
    // Central valley & eastern meadow grove
    [6.4, -3.5, 1.18], [26.2, 4.2, 1.32], [29.8, -5.8, 1.15],
    // Northern twin-headland framing trees
    [-11.8, -16.2, 1.08], [-27.2, -17.5, 1.26], [10.4, -14.8, 1.12], [22.4, -21.2, 1.16],
    // Harbor-side shade tree behind Notice Board
    [-11.8, 22.8, 1.28],
  ];
  for (const [tx, tz, ts] of oakSpots) {
    const ty = sampleHeightfieldExact(tx, tz).y;
    buildRoundTree(root, tx, ty, tz, ts, mats);
    terrainColliders.push({ ox: tx, oz: tz, r: 0.48 * ts, minY: ty - 0.6, maxY: ty + 4.2 });
  }

  // Organic cloud bushes & flower clusters framing road bends and building skirts (ZERO mirrored pairs!)
  const flGeo = createFlowerGeometry(0.24);
  const flColors = [P.coralRed, P.flowerYellow, P.flowerPink, P.flowerWhite];
  const clusters = [
    [-7.8, 26.8, true], [6.4, 26.4, true], [-3.8, 21.8, false], [9.2, 24.4, true],
    [-6.6, 16.5, true], [8.8, 12.6, false], [-20.8, 10.6, true], [-9.2, 2.6, true],
    [15.4, 8.8, true], [22.8, 10.2, false], [-27.8, -2.5, true], [-16.2, -9.8, true],
    [4.6, -16.8, true], [23.4, -15.4, true], [-24.5, -18.8, false], [-13.4, -25.4, true],
    [0.8, 4.2, false], [-2.8, -2.8, true], [12.4, -4.6, true], [-18.2, 17.8, true],
  ];
  clusters.forEach(([cx, cz, shrub], i) => {
    const cy = sampleHeightfieldExact(cx, cz).y;
    if (shrub) {
      attachZeldaProp(root, ZELDA_ASSETS.bush, {
        x: cx, y: cy - 0.08, z: cz, ry: i * 1.37, scale: 0.88 + (i % 3) * 0.16,
      });
      terrainColliders.push({ ox: cx, oz: cz, r: 0.66, minY: cy - 0.4, maxY: cy + 1.3 });
    } else {
      for (let k = 0; k < 5; k++) {
        const a = i * 1.1 + k * 1.35;
        const r = 0.28 + (k % 2) * 0.38;
        const fx = cx + Math.cos(a) * r;
        const fz = cz + Math.sin(a) * r;
        const fy = sampleHeightfieldExact(fx, fz).y;
        batch.add("flowers", flGeo, mats.flowerInstanced, fx, fy + 0.12, fz, 1, 1, 1, 0, a, 0, flColors[(i + k) % 4]);
      }
    }
  });

  // 9. FULL-ISLAND ROLLING GPU WIND GRASS SEA (covers all hills, bluffs & summits, synced to exact heightfield!)
  const zeldaGrassSea = buildZeldaGrassSea(root, sampleSunlightTerrainHeight, {
    l2Y: L2_Y,
    maxRadius: 51.0,
    totalCandidates: 24000,
    isClearFn: isClearForSunlightGrass,
    plazaCenter: { x: ft.x, z: ft.z },
  });
  root.userData.zeldaGrassSea = zeldaGrassSea;

  batch.flush(root);

  // 10. SCENIC ZELDA LANDMARKS (Harbor Archway, West-Cape Windmill, Curved-Beach Parasols & Horizon Sea Arches!)
  const zeldaScenics = populateZeldaSunlightScenics(root, sampleSunlightTerrainHeight, {
    l1Y: L1_Y,
    l2Y: L2_Y,
    landmarks: SUNLIGHT_LANDMARKS,
  });
  // Solid collider for Windmill tower perched on West Bluff
  const wm = SUNLIGHT_LANDMARKS.windmill;
  const wmY = sampleHeightfieldExact(wm.x, wm.z).y;
  terrainColliders.push({ ox: wm.x, oz: wm.z, r: 2.6, minY: wmY - 0.6, maxY: wmY + 13.5 });

  root.userData.zeldaScenics = zeldaScenics;
  root.userData.occluders = occluders;
  root.userData.colliders = terrainColliders;

  islandGrp.add(root);
  return root;
}

// =========================================================================
// 6. AUTHORITATIVE GROUND SAMPLER (100% EXACT RENDER == PHYSICS TRUTH!)
// =========================================================================

/**
 * Exact continuous heightfield + piers + stairs ground sampler with slope & step-height safety.
 * Guarantees 0.000m vertical discrepancy on every rolling hill, curved road, terrace & cliff rim!
 */
export function sampleGround({ x, z, currentY = null, maxStepUp = 1.15, maxStepDown = 5.0 } = {}) {
  if (CENTRAL_CONTINENT_V2_ENABLED) {
    const wx = x + CONTINENT_WORLD_ANCHOR.x;
    const wz = z + CONTINENT_WORLD_ANCHOR.z;
    const stepOpts = { maxStepUp: Math.max(maxStepUp, 1.45), maxStepDown: Math.max(maxStepDown, 6.5) };
    const terrainHit = sampleContinentHeight(wx, wz, currentY, stepOpts);
    const deckHit = sampleActiveContinentWalkableSurface(wx, wz, currentY, stepOpts);
    if (deckHit && deckHit.valid && (!terrainHit.valid || deckHit.y >= terrainHit.y - 0.18)) {
      return deckHit;
    }
    return terrainHit;
  }
  if (SUNLIGHT_BLANK_FLAT_MODE) {
    const hf = sampleHeightfieldExact(x, z);
    if (!hf.inGrid || hf.y < 0.08) {
      return { valid: false, y: 0.0, walkable: false, tier: -1, surfaceId: "ocean", surfaceType: "ocean" };
    }
    const surfaceType = hf.y < 0.62 ? "intertidal" : (hf.beachMask > 0.38 || hf.y < 1.45 ? "beach" : "meadow");
    return { valid: true, y: hf.y, tier: hf.y >= 1.45 ? 1 : 0, walkable: true, surfaceId: `sunlight_${surfaceType}`, surfaceType };
  }
  const candidates = [];
  const push = (y, tier, walkable, surfaceId, surfaceType) => candidates.push({ y, tier, walkable, surfaceId, surfaceType });

  // 1. Timber Piers, T-Boardwalk, Boarding Ramp & Back Pier Duel Stage
  if (Math.abs(x) <= 2.75 && z >= 39.0 && z <= 49.1) push(PIER_Y + 0.15, 0, true, "front_pier", "pier");
  if (x >= -7.2 && x <= 10.2 && z >= 38.8 && z <= 43.4) push(PIER_Y + 0.04, 0, true, "t_boardwalk", "pier");
  if (x >= 5.0 && x <= 11.4 && z >= 38.2 && z <= 48.0) push(1.53, 0, true, "boarding_ramp", "pier");
  if (x >= -19.6 && x <= -9.4 && z <= -37.5 && z >= -49.5) push(1.60, 0, true, "back_pier", "pier");

  // 2. Harbor Approach Stone Stairs (exact match to visual continuous steps!)
  if (Math.abs(x - FRONT_STAIRS.x) <= FRONT_STAIRS.w * 0.5 && z >= FRONT_STAIRS.z1 - 0.35 && z <= FRONT_STAIRS.z0 + 0.35) {
    const t = clamp((FRONT_STAIRS.z0 - z) / (FRONT_STAIRS.z0 - FRONT_STAIRS.z1), 0, 1);
    push(lerp(FRONT_STAIRS.y0, FRONT_STAIRS.y1, t), 1, true, "front_stairs", "stairs");
  }

  // 3. Exact Continuous Sculpted Heightfield Surface (zero hollow voids, zero floating plateaus!)
  const hf = sampleHeightfieldExact(x, z);
  if (hf.inGrid && hf.y >= 0.08) {
    // Reject only genuinely sheer rocky sea-cliffs or the non-walkable crag spire (unless on a graded trail!)
    const onTrail = hf.roadMask > 0.25;
    const isCragPeak = Math.hypot(x + 2.4, z + 30.5) < 4.8 && hf.y > 9.45;
    const walkable = !isCragPeak && (onTrail || hf.slope <= 0.86);
    const tier = hf.y >= 6.8 ? 2 : (hf.y >= 1.75 ? 1 : 0);
    let surfaceType = "meadow";
    if (!walkable) surfaceType = isCragPeak ? "steep_crag" : "steep_cliff";
    else if (onTrail) surfaceType = "trail";
    else if (hf.y < 0.62) surfaceType = "intertidal";
    else if (hf.beachMask > 0.38 || hf.y < 1.55) surfaceType = "beach";
    else if (hf.y >= 7.1) surfaceType = "summit";
    push(hf.y, tier, walkable, `sunlight_${surfaceType}`, surfaceType);
  }

  if (!candidates.length) {
    return { valid: false, y: 0.0, walkable: false, tier: -1, surfaceId: "ocean", surfaceType: "ocean" };
  }

  // Static placement query (props, trees, NPC spawn grounding)
  if (typeof currentY !== "number") {
    candidates.sort((a, b) => b.y - a.y);
    const top = candidates[0];
    return { valid: top.walkable, ...top };
  }

  // Block walking onto sheer non-walkable crag spires
  const blockingCrag = candidates.find((c) => !c.walkable && c.surfaceType === "steep_crag");
  if (blockingCrag) {
    return { valid: false, y: blockingCrag.y, walkable: false, tier: 2, surfaceId: blockingCrag.surfaceId, surfaceType: "steep_crag" };
  }

  // Filter strictly to reachable walkable surfaces within [currentY - maxStepDown, currentY + maxStepUp]
  const reachable = candidates.filter((c) => c.walkable && c.y <= currentY + maxStepUp && c.y >= currentY - maxStepDown);
  if (!reachable.length) {
    return { valid: false, y: currentY, walkable: false, tier: -1, surfaceId: "cliff_wall", surfaceType: "steep_cliff" };
  }
  reachable.sort((a, b) => b.y - a.y);
  return { valid: true, ...reachable[0] };
}

export function sampleSunlightTerrainHeight(localX, localZ, currentY = null) {
  const res = sampleGround({ x: localX, z: localZ, currentY });
  return {
    y: res.y,
    tier: res.tier,
    onRamp: res.surfaceType === "stairs" || res.surfaceType === "trail" || res.surfaceType === "ramp",
    valid: res.valid,
    surfaceId: res.surfaceId,
    surfaceType: res.surfaceType,
  };
}
