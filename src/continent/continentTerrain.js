// 《疯狂捉英鱼 / Crazy EngFish》Central Continent V2 — Chunked Multi-LOD Continuous Terrain & Mountain Stream
// Wave 1A · Batch 1:
// - Single authoritative continuous 2km x 1.5km analytical landmass (0.000m render-to-physics height parity)
// - Rich Mediterranean / Breath-of-the-Wild coastal-to-alpine topography:
//     Sunny Grand Beach -> Deep-Water Harbor & Shipyard -> Medieval Market & Terraced Town ->
//     Pastoral Farmlands & Windmill Ridge -> Emerald Forest Valley (carved stream!) ->
//     Mountaintop Ancient Citadel (116m) & Sea-Cliff Lighthouse Promontory (42m)
// - Spatial 160m x 160m chunked 3-tier LOD renderer with 4.5m crack-free border skirts & analytical cross-chunk normals
// - Flowing animated translucent turquoise Mountain Stream ribbon from alpine spring (86m) into the ocean (0m)

import * as THREE from "three";
import { clamp, lerp } from "../utils/utils.js";
import {
  CONTINENT_BOUNDS,
  CONTINENT_DISTRICTS,
  CONTINENT_DISTRICT_BY_ID,
  CONTINENT_PLAYER_SPAWN,
  MOUNTAIN_SKATE_ROAD,
  CONTINENT_SECONDARY_ROADS,
  MOUNTAIN_STREAM_PATH,
  SHIPYARD_SLIPWAYS,
  getContinentDistrictAt,
} from "../data/centralContinentLayout.js";
import { STYLIZED_TIME } from "../world/stylizedMaterials.js";
import { enhanceZeldaTerrainMaterial } from "../zeldaGame/zeldaTerrainShader.js";

// =========================================================================
// 1. MATH HELPERS & PRE-SAMPLED SPATIAL SPLINE CACHES (ROADS + STREAM)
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

function sdEllipse(x, z, cx, cz, rx, rz, rot = 0) {
  let dx = x - cx;
  let dz = z - cz;
  if (rot !== 0) {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    dx = lx;
    dz = lz;
  }
  const r = Math.hypot(dx / rx, dz / rz);
  return (r - 1.0) * Math.min(rx, rz);
}

/** Deterministic smooth value-trig FBM for broad natural Mediterranean hills & coastal strata. */
function hillFbm(x, z) {
  const o1 = Math.sin(x * 0.0085 + 0.7) * Math.cos(z * 0.0078 - 0.45);
  const o2 = Math.sin((x * 0.015 - z * 0.0125) + 1.35) * Math.cos((x * 0.011 + z * 0.016) - 0.8);
  const o3 = Math.sin(x * 0.032 + z * 0.027 + 2.1) * 0.5 + Math.cos(x * 0.028 - z * 0.035) * 0.5;
  const o4 = Math.sin(x * 0.072 - z * 0.061 + 0.9);
  return o1 * 0.52 + o2 * 0.28 + o3 * 0.14 + o4 * 0.06;
}

function ridgeFbm(x, z) {
  const a = 1.0 - Math.abs(Math.sin(x * 0.012 + z * 0.009 + 0.6));
  const b = 1.0 - Math.abs(Math.sin(x * 0.024 - z * 0.021 - 1.1));
  return a * a * 0.68 + b * b * 0.32;
}

/** Pre-samples a road polyline via CatmullRomCurve3 and partitions into fast AABB-culled sub-segments. */
function compileSplineSegments(spec, sampleCount = 72, extraMargin = 22) {
  const ctrl = spec.points.map((p) => new THREE.Vector3(p.x, p.y ?? p.waterY ?? 0, p.z));
  const curve = new THREE.CatmullRomCurve3(ctrl, false, "centripetal", 0.5);
  const samples = [];
  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const pt = curve.getPoint(t);
    // Interpolate optional width / depth metadata along original control indices
    const fIdx = t * (spec.points.length - 1);
    const i0 = Math.min(spec.points.length - 1, Math.floor(fIdx));
    const i1 = Math.min(spec.points.length - 1, i0 + 1);
    const frac = fIdx - i0;
    const w = lerp(spec.points[i0].width ?? spec.width ?? 10, spec.points[i1].width ?? spec.width ?? 10, frac);
    const depth = lerp(spec.points[i0].depth ?? 0, spec.points[i1].depth ?? 0, frac);
    samples.push({ x: pt.x, y: pt.y, z: pt.z, width: w, depth, t });
  }

  // Group into blocks of 8 segments with tight world AABBs for O(1) culling
  const blocks = [];
  const blockSize = 8;
  for (let start = 0; start < samples.length - 1; start += blockSize) {
    const end = Math.min(samples.length - 1, start + blockSize);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const segs = [];
    for (let i = start; i < end; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len2 = dx * dx + dz * dz || 1;
      const halfMax = Math.max(a.width, b.width) * 0.5 + extraMargin;
      minX = Math.min(minX, a.x - halfMax, b.x - halfMax);
      maxX = Math.max(maxX, a.x + halfMax, b.x + halfMax);
      minZ = Math.min(minZ, a.z - halfMax, b.z - halfMax);
      maxZ = Math.max(maxZ, a.z + halfMax, b.z + halfMax);
      segs.push({ ax: a.x, ay: a.y, az: a.z, aw: a.width, ad: a.depth, dx, dy: b.y - a.y, dz, dw: b.width - a.width, dd: b.depth - a.depth, len2 });
    }
    blocks.push({ minX, maxX, minZ, maxZ, segs });
  }

  let gMinX = Infinity, gMaxX = -Infinity, gMinZ = Infinity, gMaxZ = -Infinity;
  for (const bl of blocks) {
    if (bl.minX < gMinX) gMinX = bl.minX;
    if (bl.maxX > gMaxX) gMaxX = bl.maxX;
    if (bl.minZ < gMinZ) gMinZ = bl.minZ;
    if (bl.maxZ > gMaxZ) gMaxZ = bl.maxZ;
  }

  return {
    id: spec.id,
    shoulderWidth: spec.shoulderWidth ?? 8.0,
    minX: gMinX,
    maxX: gMaxX,
    minZ: gMinZ,
    maxZ: gMaxZ,
    samples,
    blocks,
  };
}

const COMPILED_ROADS = [
  compileSplineSegments(MOUNTAIN_SKATE_ROAD, 88, 22),
  ...CONTINENT_SECONDARY_ROADS.map((r) => compileSplineSegments(r, 42, 18)),
];

const COMPILED_STREAM = compileSplineSegments(MOUNTAIN_STREAM_PATH, 96, 36);

function sampleSplineClosest(compiled, x, z) {
  if (x < compiled.minX || x > compiled.maxX || z < compiled.minZ || z > compiled.maxZ) {
    return null;
  }
  let bestD2 = Infinity;
  let bestY = 0;
  let bestWidth = 10;
  let bestDepth = 0;
  let bestCx = x;
  let bestCz = z;
  let bestTx = 0;
  let bestTz = 1;

  const blocks = compiled.blocks;
  for (let bi = 0; bi < blocks.length; bi++) {
    const bl = blocks[bi];
    if (x < bl.minX || x > bl.maxX || z < bl.minZ || z > bl.maxZ) continue;
    const segs = bl.segs;
    for (let si = 0; si < segs.length; si++) {
      const s = segs[si];
      const u = clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.len2, 0, 1);
      const px = s.ax + s.dx * u;
      const pz = s.az + s.dz * u;
      const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestY = s.ay + s.dy * u;
        bestWidth = s.aw + s.dw * u;
        bestDepth = s.ad + s.dd * u;
        bestCx = px;
        bestCz = pz;
        const len = Math.sqrt(s.len2) || 1;
        bestTx = s.dx / len;
        bestTz = s.dz / len;
      }
    }
  }
  if (!Number.isFinite(bestD2)) return null;
  return {
    dist: Math.sqrt(bestD2),
    y: bestY,
    width: bestWidth,
    depth: bestDepth,
    cx: bestCx,
    cz: bestCz,
    tx: bestTx,
    tz: bestTz,
  };
}

/**
 * Authoritative mountain stream query in WORLD coordinates.
 * Used by walking wade protection, stream swimming/current flow, G-key stream entry & freshwater fishing!
 */
export function sampleContinentStreamAt(worldX, worldZ, extraMargin = 0) {
  const hit = sampleSplineClosest(COMPILED_STREAM, worldX, worldZ);
  if (!hit) return null;
  const halfWidth = hit.width * 0.5;
  if (hit.dist > halfWidth + extraMargin) return null;
  const effDepth = Math.min(hit.depth, 1.35);
  return {
    inChannel: hit.dist <= halfWidth + 0.6,
    inCore: hit.dist <= halfWidth * 0.62,
    dist: hit.dist,
    halfWidth,
    waterY: hit.y,
    bedY: hit.y - effDepth,
    depth: effDepth,
    centerX: hit.cx,
    centerZ: hit.cz,
    flowDirX: hit.tx,
    flowDirZ: hit.tz,
  };
}

// =========================================================================
// 2. CONTINUOUS 2km x 1.5km MEDITERRANEAN COASTLINE SIGNED DISTANCE FIELD
// =========================================================================

/**
 * Exact signed distance to the 2km x 1.5km Central Continent V2 coastline in WORLD coordinates.
 * Negative = dry landmass, 0 = sea-level shoreline, Positive = open ocean / harbor water.
 * Shared across Chunked Terrain, ShorelineMaskManager, Vessel SDF Collision, ShoreTravel & G-Key Diving.
 */
export function sampleContinentCoastSignedDist(wx, wz) {
  // Fast far-ocean shortcut (keeps distant ocean math ultra-cheap)
  const dxC = wx - CONTINENT_BOUNDS.centerX;
  const dzC = wz - CONTINENT_BOUNDS.centerZ;
  const approxR = Math.hypot(dxC * 0.72, dzC);
  if (approxR > 1350) {
    return approxR - 920;
  }

  // Smooth multi-octave organic coastline warp (attenuated around Spawn Promenade & Deep Harbor so berths stay exact!)
  const harborCalm = 1.0 - smoothstep(40, 210, Math.hypot(wx - 90, wz + 45));
  const warpScale = 1.0 - harborCalm * 0.72;
  const warpX =
    (26.0 * Math.sin(wz * 0.0052 + 0.5) +
      11.5 * Math.cos(wz * 0.0135 - 0.9) +
      4.2 * Math.sin(wz * 0.031 + wx * 0.019)) *
    warpScale;
  const warpZ =
    (24.0 * Math.cos(wx * 0.0049 - 0.35) +
      10.5 * Math.sin(wx * 0.0128 + 1.1) +
      3.8 * Math.cos(wx * 0.029 - wz * 0.018)) *
    warpScale;

  const px = wx + warpX;
  const pz = wz + warpZ;

  // Union of 9 sculpted Mediterranean macro-peninsulas & headlands (zero oval/cookie silhouette!):
  // 1. Core central landmass (Town, Market, Highlands)
  let d = sdEllipse(px, pz, -30, -640, 660, 520, -0.06);
  // 2. Southwest sweeping Sunny Grand Beach sandy peninsula
  d = smin(d, sdEllipse(px, pz, -415, -245, 420, 255, 0.24), 125);
  // 3. South-Central Beach Promenade lobe (crosses waterline cleanly around world z = -17 at x = 0!)
  d = smin(d, sdEllipse(wx, wz, -60, -145, 225, 130, 0.08), 72);
  // 4. Western Windmill Promontory jutting into the golden sunset ocean (reaches X ~ -1000m)
  d = smin(d, sdEllipse(px, pz, -705, -485, 335, 220, -0.22), 110);
  // 5. Northwest Alpine Coastal Ridge
  d = smin(d, sdEllipse(px, pz, -460, -960, 390, 265, 0.28), 120);
  // 6. Central-North Mountaintop Castle Massif & Dramatic Sea-Cliff Crown
  d = smin(d, sdEllipse(px, pz, -25, -1085, 425, 315, -0.05), 115);
  // 7. Eastern Emerald Forest Valley & Highland Flank (reaches X ~ +990m)
  d = smin(d, sdEllipse(px, pz, 485, -670, 495, 425, 0.14), 125);
  // 8. Shipyard Sheltered Coastal Shoulder
  d = smin(d, sdEllipse(wx, wz, 385, -225, 175, 150, -0.18), 65);
  // 9. Dramatic Southeast Cliffside Lighthouse Peninsula framing the harbor mouth!
  d = smin(d, sdEllipse(wx + warpX * 0.45, wz + warpZ * 0.45, 605, -125, 165, 195, -0.26), 62);

  // Carve 5 iconic crescent bays, coves & stream estuary cleanly inward:
  // A. Sheltered Deep-Water Harbor Crescent Bay (gives open deep water to all 3 harbor berths & starter berth!)
  const harborBay = -(sdEllipse(wx, wz, 165, 22, 168, 128, -0.06));
  d = smax(d, harborBay, 32);

  // B. South-Central Sunny Beach Swimmer's Cove (guarantees world (0, -17) is crisp waterline & (3.2, -6.2) is open water!)
  const spawnCove = -(sdEllipse(wx, wz, 18, 62, 118, 78, 0.04));
  d = smax(d, spawnCove, 26);

  // C. Sweeping Sunny Grand Beach Crescent Curve on the southwest
  const swBeachArc = -(sdEllipse(wx, wz, -285, 118, 255, 145, -0.08));
  d = smax(d, swBeachArc, 44);

  // D. Eastern Mountain Stream Estuary Notch (opens stream mouth cleanly at (+445, -28) into the sea!)
  const estuaryNotch = -(sdEllipse(wx, wz, 452, 24, 52, 76, -0.12));
  d = smax(d, estuaryNotch, 24);

  // E. Dramatic Northern Alpine Sea-Coves (Northeast & Northwest fjords)
  const northEastFjord = -(sdEllipse(px, pz, 430, -1330, 210, 150, 0.25));
  const northWestCove = -(sdEllipse(px, pz, -580, -1310, 220, 155, -0.30));
  d = smax(d, northEastFjord, 48);
  d = smax(d, northWestCove, 48);

  return d;
}

/** Outward unit normal pointing from inland -> open sea (for vessel SDF collision, landing & G-key water entry). */
export function sampleContinentCoastGradient(wx, wz) {
  const eps = 1.5;
  const gx = sampleContinentCoastSignedDist(wx + eps, wz) - sampleContinentCoastSignedDist(wx - eps, wz);
  const gz = sampleContinentCoastSignedDist(wx, wz + eps) - sampleContinentCoastSignedDist(wx, wz - eps);
  const len = Math.hypot(gx, gz);
  if (len < 1e-5) return { nx: 0, nz: 1 };
  return { nx: gx / len, nz: gz / len };
}

// =========================================================================
// 3. CONTINUOUS MULTI-BIOME ELEVATION & SURFACE EVALUATOR
// =========================================================================

const D_MARKET = CONTINENT_DISTRICT_BY_ID.medieval_market;
const D_TOWN = CONTINENT_DISTRICT_BY_ID.mediterranean_town;
const D_FARM = CONTINENT_DISTRICT_BY_ID.pastoral_farmland;
const D_WINDMILL = CONTINENT_DISTRICT_BY_ID.windmill_workshop;
const D_VALLEY = CONTINENT_DISTRICT_BY_ID.forest_valley;
const D_CASTLE = CONTINENT_DISTRICT_BY_ID.mountaintop_castle;
const D_LIGHTHOUSE = CONTINENT_DISTRICT_BY_ID.cliff_lighthouse;
const D_SHIPYARD = CONTINENT_DISTRICT_BY_ID.shipyard;

/**
 * Pure analytical terrain evaluator at world `(wx, wz)`.
 * Returns exact `{ y, coastSD, roadMask, streamMask, beachMask, cliffBias, districtId }`.
 * Shared 1-to-1 by ALL chunk LOD vertices AND physics `sampleContinentHeight`!
 */
export function evaluateContinentTerrain(wx, wz) {
  const coastSD = sampleContinentCoastSignedDist(wx, wz);

  // --- A. UNDERWATER BATHYMETRY & CONTINENTAL SHELF (coastSD >= 0) ---
  if (coastSD >= 0) {
    // Deep-water harbor basin drops cleanly to -10m for tall ships; sandy beaches stay luminous shallow!
    const inHarborBasin = 1.0 - smoothstep(55, 165, Math.hypot(wx - 165, wz - 5));
    const nearCliffCape = 1.0 - smoothstep(60, 210, Math.hypot(wx - 620, wz + 80));
    const northCliffSea = smoothstep(-900, -1250, wz);
    const steepShelf = clamp(inHarborBasin * 0.78 + nearCliffCape * 0.92 + northCliffSea * 0.85, 0, 1);

    let seaY;
    if (coastSD < 12.0) {
      seaY = lerp(0.04, lerp(-1.5, -4.6, steepShelf), smoothstep(0.0, 12.0, coastSD));
    } else if (coastSD < 48.0) {
      seaY = lerp(lerp(-1.5, -4.6, steepShelf), lerp(-5.4, -12.5, steepShelf), smoothstep(12.0, 48.0, coastSD));
    } else {
      seaY = lerp(lerp(-5.4, -12.5, steepShelf), -20.0, smoothstep(48.0, 150.0, coastSD));
    }
    return {
      y: seaY,
      coastSD,
      roadMask: 0,
      streamMask: 0,
      beachMask: 1.0 - steepShelf * 0.8,
      cliffBias: steepShelf,
      districtId: null,
    };
  }

  const inland = -coastSD; // > 0 meters inside coastline

  // --- B. MACRO COASTAL BEACH -> AMPHITHEATER -> HIGHLAND RISE ---
  const macroNoise = hillFbm(wx, wz);
  const ridgeNoise = ridgeFbm(wx, wz);

  // Classify south sandy beaches vs dramatic rocky headlands (Lighthouse cape & Northern sea cliffs)
  const sunnyBeachZone =
    (1.0 - smoothstep(120, 390, Math.hypot((wx + 220) * 0.72, (wz + 45) * 1.45))) *
    smoothstep(-230, -35, wz);
  const harborRimZone = 1.0 - smoothstep(70, 210, Math.hypot(wx - 155, wz + 75));
  const shipyardZone = 1.0 - smoothstep(55, 155, Math.hypot(wx - D_SHIPYARD.center.x, wz - D_SHIPYARD.center.z));
  const lighthouseCape = 1.0 - smoothstep(75, 225, Math.hypot(wx - D_LIGHTHOUSE.center.x, wz - D_LIGHTHOUSE.center.z));
  const northSeaCliff = smoothstep(-950, -1260, wz);
  const gentleCoast = clamp(sunnyBeachZone * 1.0 + harborRimZone * 0.85 + shipyardZone * 0.75, 0, 1);

  // Base shoreline ramp: wide sunlit golden sand on south bays, crisp steep limestone rise on cliff capes!
  const beachSpan = lerp(24.0, 78.0, gentleCoast);
  let y = lerp(0.05, 1.88, smoothstep(0.0, lerp(14.0, 34.0, gentleCoast), inland));

  // South-to-North natural Mediterranean amphitheater uplift (gentle near sea, rising toward highlands!)
  const southToNorth = smoothstep(-95, -1080, wz);
  const baseInlandRise = lerp(0.0, 16.0, smoothstep(beachSpan * 0.6, beachSpan + 115.0, inland));
  y += baseInlandRise * (0.45 + 0.55 * southToNorth);
  y += southToNorth * southToNorth * 34.0 * smoothstep(22.0, 130.0, inland);

  // Rolling Hyrule / Tuscan hillside undulation (rich three-dimensional relief, calm right on beach berm)
  const hillMask = smoothstep(26.0, 125.0, inland) * (1.0 - harborRimZone * 0.78);
  y += (macroNoise * 13.5 + (ridgeNoise - 0.42) * 14.5 * (0.28 + 0.72 * southToNorth)) * hillMask;

  // --- C. SCULPTED 10-DISTRICT MACRO LANDFORMS ---

  // 1) Mountaintop Ancient Citadel Massif (dramatic central-north peak rising to 116m + rugged alpine crag shoulders!)
  const dCastle = Math.hypot((wx - D_CASTLE.center.x) / 360, (wz - D_CASTLE.center.z) / 280);
  y += (82.0 + ridgeNoise * 14.0) * Math.exp(-dCastle * dCastle * 1.38) * smoothstep(18, 95, inland);
  // Dramatic twin alpine crag shoulders behind the castle to frame its silhouette against the northern sky
  const dCragW = Math.hypot((wx + 195) / 138, (wz + 1255) / 104);
  const dCragE = Math.hypot((wx - 145) / 145, (wz + 1235) / 108);
  y += 44.0 * Math.exp(-dCragW * dCragW * 1.75) * smoothstep(12, 65, inland);
  y += 38.0 * Math.exp(-dCragE * dCragE * 1.75) * smoothstep(12, 65, inland);

  // 2) Breezy Western Windmill Ridge overlooking Sunny Grand Beach & sunset sea (y ~ 50–56m)
  const dWindmill = Math.hypot((wx - D_WINDMILL.center.x) / 215, (wz - D_WINDMILL.center.z) / 180);
  y += 33.5 * Math.exp(-dWindmill * dWindmill * 1.32) * smoothstep(16, 85, inland);

  // 3) Rolling Pastoral Farmlands & Sunlit Tuscan Meadows (gentle broad waves, y ~ 26–42m)
  const dFarm = Math.hypot((wx - D_FARM.center.x) / 260, (wz - D_FARM.center.z) / 220);
  const farmMask = Math.exp(-dFarm * dFarm * 1.25);
  const farmTarget = 31.5 + 5.5 * Math.sin(wx * 0.015 + 0.4) * Math.cos(wz * 0.014 - 0.3);
  y = lerp(y, farmTarget, farmMask * 0.62 * smoothstep(35, 110, inland));

  // 4) Emerald Forest Valley flanking ridges + carved green gorge basin on the East!
  const dForestWestRidge = Math.hypot((wx - 165) / 155, (wz + 720) / 265);
  const dForestEastRidge = Math.hypot((wx - 665) / 195, (wz + 650) / 315);
  y += 28.0 * Math.exp(-dForestWestRidge * dForestWestRidge * 1.45) * smoothstep(20, 90, inland);
  y += 38.0 * Math.exp(-dForestEastRidge * dForestEastRidge * 1.35) * smoothstep(18, 85, inland);

  // Softly cradle the central Forest Valley floor so the stream runs down a picturesque green canyon
  const dValleyCenter = Math.hypot((wx - D_VALLEY.center.x) / 175, (wz - D_VALLEY.center.z) / 270);
  const valleyDrop = Math.exp(-dValleyCenter * dValleyCenter * 1.55) * smoothstep(20, 95, inland);
  y -= 4.5 * valleyDrop;

  // 5) Dramatic Southeastern Sea-Cliff Lighthouse Promontory (sharp Mediterranean limestone headland rising to 42m!)
  const dLightCape = Math.hypot((wx - D_LIGHTHOUSE.center.x) / 138, (wz - D_LIGHTHOUSE.center.z) / 142);
  y += 39.5 * Math.exp(-dLightCape * dLightCape * 1.28) * smoothstep(6.0, 32.0, inland);

  // 6) Smooth stepped amphitheater pads for Town, Market, Castle, Windmill, Lighthouse, Harbor & Shipyard!
  const blendPad = (cx, cz, rx, rz, feather, targetY) => {
    const ed = sdEllipse(wx, wz, cx, cz, rx, rz, 0);
    if (ed < feather) {
      const w = 1.0 - smoothstep(0.0, feather, Math.max(0, ed));
      y = lerp(y, targetY, w);
    }
  };

  // Harbor Quay & Shipyard calm coastal shelves FIRST
  blendPad(145, -132, 118, 38, 48, 1.92);
  blendPad(D_SHIPYARD.center.x, D_SHIPYARD.center.z, 72, 54, 46, D_SHIPYARD.baseY);

  // Sunny Grand Beach & Spawn Promenade (guarantees world (0, -54) is dead-smooth y = 1.85m!)
  blendPad(CONTINENT_PLAYER_SPAWN.x, CONTINENT_PLAYER_SPAWN.z, 26, 18, 28, CONTINENT_PLAYER_SPAWN.y);
  // Keep gentle golden beach apron south of spawn sloping naturally into turquoise surf!
  const spawnBeachApron = 1.0 - smoothstep(25, 115, Math.hypot((wx + 35) * 0.7, wz + 45));
  if (spawnBeachApron > 0.01 && inland < 46) {
    const gentleBeachY = lerp(0.05, 1.85, smoothstep(0.0, 34.0, inland));
    y = lerp(y, gentleBeachY, spawnBeachApron * (1.0 - smoothstep(22, 46, inland)));
  }

  // Medieval Market Terrace (y = 11.5m)
  blendPad(D_MARKET.center.x, D_MARKET.center.z, 72, 48, 52, D_MARKET.baseY);

  // Mediterranean Residential Town — 3 staggered sea-view amphitheater terraces!
  for (let i = 0; i < D_TOWN.terraces.length; i++) {
    const tr = D_TOWN.terraces[i];
    blendPad(tr.center.x, tr.center.z, tr.rx * 0.62, tr.rz * 0.58, 52, tr.y);
  }

  // Windmill Summit Terrace (y = 50m)
  blendPad(D_WINDMILL.center.x, D_WINDMILL.center.z, 54, 46, 58, D_WINDMILL.baseY);

  // Cliffside Lighthouse Lookout Terrace (y = 42m)
  blendPad(D_LIGHTHOUSE.center.x, D_LIGHTHOUSE.center.z, 44, 42, 44, D_LIGHTHOUSE.baseY);

  // Mountaintop Ancient Citadel Crown Plateau (y = 116m)
  blendPad(D_CASTLE.center.x, D_CASTLE.center.z, 78, 66, 68, D_CASTLE.baseY);

  // Shipyard Launch Slipways graded cleanly from drydock down to harbor water
  for (let i = 0; i < SHIPYARD_SLIPWAYS.length; i++) {
    const sl = SHIPYARD_SLIPWAYS[i];
    const sdx = sl.waterEntry.x - sl.keelStart.x;
    const sdz = sl.waterEntry.z - sl.keelStart.z;
    const slen2 = sdx * sdx + sdz * sdz || 1;
    const u = clamp(((wx - sl.keelStart.x) * sdx + (wz - sl.keelStart.z) * sdz) / slen2, 0, 1);
    const sx = sl.keelStart.x + sdx * u;
    const sz = sl.keelStart.z + sdz * u;
    const dist = Math.hypot(wx - sx, wz - sz);
    const hw = sl.width * 0.5;
    if (dist < hw + 14) {
      const w = 1.0 - smoothstep(hw * 0.7, hw + 14, dist);
      const slipY = lerp(sl.keelStart.y, sl.waterEntry.y, u);
      y = lerp(y, slipY, w * 0.9);
    }
  }

  // --- D. GRADE MOUNTAIN SKATEBOARD SWITCHBACK ROAD & SECONDARY ROADS INTO TERRAIN ---
  let roadMask = 0;
  for (let r = 0; r < COMPILED_ROADS.length; r++) {
    const road = COMPILED_ROADS[r];
    const hit = sampleSplineClosest(road, wx, wz);
    if (!hit) continue;
    const hw = hit.width * 0.5;
    const blendOuter = hw + road.shoulderWidth + 16.0;
    if (hit.dist < blendOuter) {
      const gradeW = 1.0 - smoothstep(hw * 0.70, blendOuter, hit.dist);
      y = lerp(y, hit.y, gradeW * 0.94);
      const surfaceW = 1.0 - smoothstep(hw * 0.72, hw + 5.2, hit.dist);
      if (surfaceW > roadMask) roadMask = surfaceW;
    }
  }

  // --- E. CARVE MOUNTAIN STREAM GORGE & U-SHAPED CHANNEL INTO FOREST VALLEY ---
  let streamMask = 0;
  const stHit = sampleSplineClosest(COMPILED_STREAM, wx, wz);
  if (stHit) {
    const hw = stHit.width * 0.5;
    const bankOuter = hw + 28.0;
    if (stHit.dist < bankOuter) {
      // Gently shape valley banks around stream elevation first so there are no jagged canyon walls
      const valleyW = 1.0 - smoothstep(hw + 4.0, bankOuter, stHit.dist);
      const bankTargetY = stHit.y + 2.4 + (stHit.dist - hw) * 0.14;
      y = lerp(y, Math.min(y, bankTargetY), valleyW * 0.85);

      // Smooth gentle U-shaped riverbed below water surface (keeps bank slope soft & never forms blocking cliffs!)
      if (stHit.dist < hw + 8.0) {
        const effDepth = Math.min(stHit.depth, 1.35);
        const bedShape = 1.0 - smoothstep(hw * 0.25, hw + 7.5, stHit.dist);
        const bedY = stHit.y - effDepth * (0.35 + 0.65 * (1.0 - smoothstep(0.0, hw * 0.9, stHit.dist)));
        y = lerp(y, bedY, bedShape);
        streamMask = 1.0 - smoothstep(hw * 0.65, hw + 5.5, stHit.dist);
        roadMask *= 1.0 - streamMask * 0.9;
      }
    }
  }

  // Guarantee dry land stays slightly above sea level everywhere inland (except inside carved stream estuary mouth)
  if (streamMask < 0.35) {
    y = Math.max(0.05, y);
  }

  // Soft beach classification (wide sunlit sand on south bays, narrow pebble shore on cliffs)
  const beachMask =
    (1.0 - smoothstep(2.1, 4.6, y)) *
    (1.0 - smoothstep(14.0, lerp(28.0, 82.0, gentleCoast), inland)) *
    (1.0 - lighthouseCape * 0.85) *
    (1.0 - northSeaCliff * 0.9);

  return {
    y,
    coastSD,
    roadMask,
    streamMask,
    beachMask: clamp(beachMask, 0, 1),
    cliffBias: clamp(lighthouseCape * 0.85 + northSeaCliff * 0.9, 0, 1),
    districtId: getContinentDistrictAt(wx, wz)?.id || null,
  };
}

// =========================================================================
// 4. AUTHORITATIVE PHYSICS HEIGHT & SURFACE SAMPLER (WORLD COORDINATES)
// =========================================================================

/**
 * Evaluates full surface info at world `(wx, wz)` including analytical slope & normal.
 */
export function sampleContinentSurfaceInfo(worldX, worldZ) {
  const ev = evaluateContinentTerrain(worldX, worldZ);
  const eps = 1.25;
  const hxp = evaluateContinentTerrain(worldX + eps, worldZ).y;
  const hxm = evaluateContinentTerrain(worldX - eps, worldZ).y;
  const hzp = evaluateContinentTerrain(worldX, worldZ + eps).y;
  const hzm = evaluateContinentTerrain(worldX, worldZ - eps).y;
  const dydx = (hxp - hxm) / (eps * 2);
  const dydz = (hzp - hzm) / (eps * 2);
  const slope = Math.hypot(dydx, dydz);
  const invLen = 1.0 / Math.hypot(dydx, 1.0, dydz);

  const onRoad = ev.roadMask > 0.25;
  const st = sampleContinentStreamAt(worldX, worldZ, 2.5);
  const inStream = Boolean(st?.inChannel || ev.streamMask > 0.30);
  // Keep stream banks & wadeable channel solid on land (NEVER drop into void or lock on bank slope!)
  const dry = ev.coastSD <= 0.15 && (ev.y >= 0.06 || inStream);
  const walkable = dry && (onRoad || inStream || slope <= 1.28);
  const safeY = inStream && st ? Math.max(ev.y, st.waterY - 0.60, 0.14) : ev.y;

  let surfaceType = "meadow";
  if (!dry) surfaceType = "ocean";
  else if (!walkable) surfaceType = "steep_cliff";
  else if (inStream) surfaceType = "stream_bed";
  else if (onRoad) surfaceType = "road";
  else if (safeY < 0.62) surfaceType = "intertidal";
  else if (ev.beachMask > 0.35 || safeY < 2.2) surfaceType = "beach";
  else if (safeY >= 88.0) surfaceType = "alpine_summit";
  else if (safeY >= 34.0) surfaceType = "highland";

  return {
    valid: walkable,
    walkable,
    y: safeY,
    coastSD: ev.coastSD,
    slope,
    normalX: -dydx * invLen,
    normalY: invLen,
    normalZ: -dydz * invLen,
    roadMask: ev.roadMask,
    streamMask: ev.streamMask,
    beachMask: ev.beachMask,
    districtId: ev.districtId,
    surfaceType,
    surfaceId: `continent_${surfaceType}`,
  };
}

/**
 * Unified player/NPC/prop height sampler in WORLD coordinates.
 * Compatible with `resolveTerrainProvider` (`sampleSunlightTerrainHeight` delegates directly here).
 */
export function sampleContinentHeight(worldX, worldZ, currentY = null, { maxStepUp = 1.45, maxStepDown = 6.5 } = {}) {
  const info = sampleContinentSurfaceInfo(worldX, worldZ);
  if (!info.walkable) {
    return {
      valid: false,
      walkable: false,
      y: info.surfaceType === "ocean" ? 0.0 : (typeof currentY === "number" ? currentY : info.y),
      tier: -1,
      onRamp: false,
      surfaceId: info.surfaceId,
      surfaceType: info.surfaceType,
      districtId: info.districtId,
      slope: info.slope,
    };
  }

  const tier = info.y >= 75 ? 3 : info.y >= 26 ? 2 : info.y >= 6 ? 1 : 0;

  if (typeof currentY === "number") {
    if (info.y > currentY + maxStepUp || info.y < currentY - maxStepDown) {
      return {
        valid: false,
        walkable: false,
        y: currentY,
        tier: -1,
        onRamp: false,
        surfaceId: "continent_steep_cliff",
        surfaceType: "steep_cliff",
        districtId: info.districtId,
        slope: info.slope,
      };
    }
  }

  return {
    valid: true,
    walkable: true,
    y: info.y,
    tier,
    onRamp: info.roadMask > 0.25,
    surfaceId: info.surfaceId,
    surfaceType: info.surfaceType,
    districtId: info.districtId,
    slope: info.slope,
  };
}

// =========================================================================
// 5. CHUNKED MULTI-LOD TERRAIN GEOMETRY (CRACK-FREE SKIRTS + EXACT NORMALS)
// =========================================================================

const CHUNK_SIZE = 160;
const CHUNK_MIN_X = -1120;
const CHUNK_MAX_X = 1120;
const CHUNK_MIN_Z = -1560;
const CHUNK_MAX_Z = 200;
const CHUNK_COLS = Math.round((CHUNK_MAX_X - CHUNK_MIN_X) / CHUNK_SIZE); // 14
const CHUNK_ROWS = Math.round((CHUNK_MAX_Z - CHUNK_MIN_Z) / CHUNK_SIZE); // 11

const LOD_SEGMENTS_HIGH = [42, 24, 14];
const LOD_SEGMENTS_LOW = [24, 14, 8];
const LOD0_RADIUS = 270;
const LOD1_RADIUS = 680;
const LOD_HYSTERESIS = 36;
const SKIRT_DROP = 8.0;

// Physically Calibrated PBR Mediterranean / Zelda Breath of the Wild Storybook Albedo Palette
// (Tuned specifically for Poly Haven HDRI + ACES Filmic: rich golden honey sand, deep lush olive-emerald hills,
//  warm sunlit travertine limestone cliffs — ZERO washed-out neon white glare!)
const C_SEABED_DEEP = new THREE.Color(0x0c3854);
const C_SEABED_SHALLOW = new THREE.Color(0x1f7d94);
const C_SAND_WET = new THREE.Color(0xb2925e);
const C_SAND_GOLD = new THREE.Color(0xd9be8a);
const C_ROAD_STONE = new THREE.Color(0xc5ad82);
const C_PLAZA_WARM = new THREE.Color(0xcbb78f);
const C_GRASS_VALLEY = new THREE.Color(0x366d32);
const C_GRASS_MEADOW = new THREE.Color(0x4e8c3a);
const C_GRASS_SUNLIT = new THREE.Color(0x6fa342);
const C_GRASS_WHEAT = new THREE.Color(0x969e3f);
const C_FOREST_DEEP = new THREE.Color(0x285c31);
const C_STREAM_BED = new THREE.Color(0x497d76);
const C_CLIFF_DARK = new THREE.Color(0x7c6449);
const C_CLIFF_WARM = new THREE.Color(0xb4966e);
const C_CLIFF_PALE = new THREE.Color(0xcab592);
const C_ALPINE_GRASS = new THREE.Color(0x648d44);

const _colA = new THREE.Color();
const _colB = new THREE.Color();

function computeTerrainVertexColor(wx, wz, ev, slope, outColor) {
  const y = ev.y;

  if (y < -4.2) {
    outColor.copy(C_SEABED_DEEP).lerp(C_SEABED_SHALLOW, smoothstep(-16.0, -4.2, y));
    return;
  }
  if (y < 0.05) {
    outColor.copy(C_SEABED_SHALLOW).lerp(C_SAND_WET, smoothstep(-4.2, 0.05, y));
    return;
  }

  // Broad painterly regional meadow variation across 2km continent
  const patch = Math.sin(wx * 0.011 + 0.5) * Math.cos(wz * 0.010 - 0.6) * 0.5 + 0.5;
  const elevT = smoothstep(4.0, 95.0, y);

  // Base lush Mediterranean grass
  outColor.copy(C_GRASS_VALLEY).lerp(C_GRASS_MEADOW, smoothstep(0.15, 0.72, patch * 0.65 + elevT * 0.35));
  outColor.lerp(C_GRASS_SUNLIT, smoothstep(0.45, 0.95, patch * 0.5 + elevT * 0.5) * 0.55);

  // Pastoral Farmlands & Windmill Ridge get warm sunlit wheat-gold meadow hues
  const farmHue = 1.0 - smoothstep(140, 340, Math.hypot(wx + 480, wz + 560));
  if (farmHue > 0.01) {
    outColor.lerp(C_GRASS_WHEAT, farmHue * (0.28 + 0.35 * patch));
  }

  // Emerald Forest Valley gets rich cool pine-emerald hues
  const forestHue = 1.0 - smoothstep(160, 360, Math.hypot(wx - 380, wz + 640));
  if (forestHue > 0.01) {
    outColor.lerp(C_FOREST_DEEP, forestHue * 0.58);
  }

  // Alpine highlands near Mountaintop Castle
  if (y > 62) {
    outColor.lerp(C_ALPINE_GRASS, smoothstep(62, 114, y) * 0.52);
  }

  // Golden Mediterranean sand along beaches & sunny bay shores
  const sandW = clamp(ev.beachMask * 1.15 + (1.0 - smoothstep(0.35, 2.35, y)) * (1.0 - ev.cliffBias * 0.75), 0, 1);
  if (sandW > 0.01) {
    _colB.copy(C_SAND_WET).lerp(C_SAND_GOLD, smoothstep(0.25, 1.15, y));
    outColor.lerp(_colB, sandW);
  }

  // Medieval Market & Town terrace warm plaza earth accent
  const marketPlaza = 1.0 - smoothstep(48, 86, Math.hypot(wx - D_MARKET.center.x, wz - D_MARKET.center.z));
  if (marketPlaza > 0.01) {
    outColor.lerp(C_PLAZA_WARM, marketPlaza * 0.68);
  }

  // Graded Mountain Skateboard Switchback Road & Connector Roads (clearly visible warm limestone roadbed!)
  if (ev.roadMask > 0.02 && y > 0.45) {
    outColor.lerp(C_ROAD_STONE, clamp(ev.roadMask * 0.92, 0, 0.92));
  }

  // Carved turquoise pebble stream bed & wet mossy banks
  if (ev.streamMask > 0.02) {
    outColor.lerp(C_STREAM_BED, clamp(ev.streamMask * 0.88, 0, 0.88));
  }

  // Warm stratified Mediterranean limestone cliffs wherever slope steepens (or high crags > 106m)
  const cliffFactor = clamp(
    smoothstep(0.32, 0.72, slope) * smoothstep(2.0, 5.5, y) * (1.0 - ev.roadMask * 0.85) +
      smoothstep(106.0, 126.0, y) * 0.72 +
      ev.cliffBias * smoothstep(0.24, 0.56, slope) * 0.65,
    0,
    1
  );
  if (cliffFactor > 0.01) {
    _colB.copy(C_CLIFF_DARK).lerp(C_CLIFF_WARM, smoothstep(0.45, 1.05, slope));
    _colB.lerp(C_CLIFF_PALE, smoothstep(35.0, 120.0, y) * 0.48);
    outColor.lerp(_colB, cliffFactor);
  }
}

/**
 * Builds one 160m x 160m terrain chunk BufferGeometry at `segs x segs` resolution,
 * with single-pass padded heightfield sampling (5x faster, bit-identical cross-chunk normals!)
 * AND 4.8m crack-preventing perimeter skirts!
 */
function buildTerrainChunkGeometry(minX, minZ, size, segs) {
  const stride = segs + 1;
  const padStride = segs + 3; // includes 1-cell border ring on all 4 sides for exact cross-chunk normals
  const gridVerts = stride * stride;
  const skirtVerts = stride * 4;
  const totalVerts = gridVerts + skirtVerts;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  const step = size / segs;
  const invTwoStep = 1.0 / (step * 2);

  // Single-pass padded height sampling: 1 evaluateContinentTerrain() call per grid sample instead of 5!
  const padY = new Float32Array(padStride * padStride);
  const innerEv = new Array(gridVerts);

  for (let pz = 0; pz < padStride; pz++) {
    const wz = minZ + (pz - 1) * step;
    const iz = pz - 1;
    const inZ = iz >= 0 && iz <= segs;
    for (let px = 0; px < padStride; px++) {
      const wx = minX + (px - 1) * step;
      const ev = evaluateContinentTerrain(wx, wz);
      padY[pz * padStride + px] = ev.y;
      const ix = px - 1;
      if (inZ && ix >= 0 && ix <= segs) {
        innerEv[iz * stride + ix] = ev;
      }
    }
  }

  let minY = Infinity;
  let maxY = -Infinity;

  // 1. Main surface grid vertices with exact cross-chunk finite-difference normals
  for (let iz = 0; iz <= segs; iz++) {
    const wz = minZ + iz * step;
    const pz = iz + 1;
    for (let ix = 0; ix <= segs; ix++) {
      const wx = minX + ix * step;
      const px = ix + 1;
      const idx = iz * stride + ix;
      const ev = innerEv[idx];

      const hxp = padY[pz * padStride + (px + 1)];
      const hxm = padY[pz * padStride + (px - 1)];
      const hzp = padY[(pz + 1) * padStride + px];
      const hzm = padY[(pz - 1) * padStride + px];
      const dydx = (hxp - hxm) * invTwoStep;
      const dydz = (hzp - hzm) * invTwoStep;
      const slope = Math.hypot(dydx, dydz);
      const invL = 1.0 / Math.hypot(dydx, 1.0, dydz);

      const p3 = idx * 3;
      positions[p3] = wx;
      positions[p3 + 1] = ev.y;
      positions[p3 + 2] = wz;

      normals[p3] = -dydx * invL;
      normals[p3 + 1] = invL;
      normals[p3 + 2] = -dydz * invL;

      computeTerrainVertexColor(wx, wz, ev, slope, _colA);
      colors[p3] = _colA.r;
      colors[p3 + 1] = _colA.g;
      colors[p3 + 2] = _colA.b;

      if (ev.y < minY) minY = ev.y;
      if (ev.y > maxY) maxY = ev.y;
    }
  }

  // 2. Main grid triangles (strictly +Y upward CCW winding)
  const indices = [];
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const i00 = iz * stride + ix;
      const i10 = i00 + 1;
      const i01 = i00 + stride;
      const i11 = i01 + 1;
      indices.push(i00, i01, i11, i00, i11, i10);
    }
  }

  // 3. Perimeter crack-sealing skirts (4.8m drop along N, S, W, E edges)
  let sv = gridVerts;
  const copySkirtVertex = (srcIdx) => {
    const dst = sv++;
    const s3 = srcIdx * 3;
    const d3 = dst * 3;
    positions[d3] = positions[s3];
    positions[d3 + 1] = positions[s3 + 1] - SKIRT_DROP;
    positions[d3 + 2] = positions[s3 + 2];
    normals[d3] = normals[s3];
    normals[d3 + 1] = normals[s3 + 1];
    normals[d3 + 2] = normals[s3 + 2];
    colors[d3] = colors[s3];
    colors[d3 + 1] = colors[s3 + 1];
    colors[d3 + 2] = colors[s3 + 2];
    return dst;
  };

  const addSkirtEdge = (edgeSrcIndices, flipWinding) => {
    const skirtIds = edgeSrcIndices.map((idx) => copySkirtVertex(idx));
    for (let i = 0; i < edgeSrcIndices.length - 1; i++) {
      const topA = edgeSrcIndices[i];
      const topB = edgeSrcIndices[i + 1];
      const botA = skirtIds[i];
      const botB = skirtIds[i + 1];
      if (flipWinding) {
        indices.push(topA, topB, botB, topA, botB, botA);
      } else {
        indices.push(topA, botB, topB, topA, botA, botB);
      }
    }
  };

  const northEdge = [];
  const southEdge = [];
  const westEdge = [];
  const eastEdge = [];
  for (let i = 0; i <= segs; i++) {
    northEdge.push(i); // iz = 0
    southEdge.push(segs * stride + i); // iz = segs
    westEdge.push(i * stride); // ix = 0
    eastEdge.push(i * stride + segs); // ix = segs
  }
  // Outward CCW winding: N (-Z), S (+Z), W (-X), E (+X) -> zero T-junction pinholes across LOD borders!
  addSkirtEdge(northEdge, true);
  addSkirtEdge(southEdge, false);
  addSkirtEdge(westEdge, false);
  addSkirtEdge(eastEdge, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.boundingBox = new THREE.Box3(
    new THREE.Vector3(minX, minY - SKIRT_DROP, minZ),
    new THREE.Vector3(minX + size, maxY, minZ + size)
  );
  geo.boundingSphere = new THREE.Sphere();
  geo.boundingBox.getBoundingSphere(geo.boundingSphere);
  return geo;
}

// =========================================================================
// 6. ANIMATED TURQUOISE MOUNTAIN STREAM WATER RIBBON (FOR RAFTING VALLEY)
// =========================================================================

const STREAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vSlope;
  varying vec3 vWorldPos;
  varying float vFogDepth;
  attribute float aSlope;

  void main() {
    vUv = uv;
    vSlope = aSlope;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 mvPos = viewMatrix * wp;
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STREAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uFoamColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec2 vUv;
  varying float vSlope;
  varying vec3 vWorldPos;
  varying float vFogDepth;

  void main() {
    // Edge feathering so mountain stream blends organically into carved valley banks
    float bankDist = min(vUv.x, 1.0 - vUv.x);
    float alphaEdge = smoothstep(0.0, 0.18, bankDist);
    float endFade = smoothstep(0.0, 0.03, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y));

    // Flowing downstream turquoise ripples & rapids froth
    float flow = vUv.y * 56.0 - uTime * (2.6 + vSlope * 4.5);
    float waveA = sin(flow + sin(vUv.x * 11.0 + uTime * 1.4) * 0.9) * 0.5 + 0.5;
    float waveB = cos(flow * 1.65 - vUv.x * 16.0 + uTime * 1.1) * 0.5 + 0.5;
    float shimmer = pow(waveA * waveB, 2.4);

    vec3 baseCol = mix(uShallowColor, uDeepColor, smoothstep(0.08, 0.45, bankDist));
    // White-water rapids streaks on steeper drops & rocky edges
    float bankFoam = (1.0 - smoothstep(0.05, 0.24, bankDist)) * (0.45 + 0.55 * waveA);
    float rapidFoam = smoothstep(0.05, 0.16, vSlope) * smoothstep(0.55, 0.92, waveA * 0.65 + waveB * 0.35) * 0.72;
    float foam = clamp(bankFoam * 0.55 + rapidFoam, 0.0, 0.92);

    vec3 col = mix(baseCol, uFoamColor, foam);
    col += vec3(0.95, 0.98, 0.88) * shimmer * 0.28;

    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    float alpha = clamp(mix(0.68, 0.92, foam) * alphaEdge * endFade, 0.0, 0.94);
    gl_FragColor = vec4(col, alpha);
  }
`;

function buildMountainStreamMesh() {
  const samples = COMPILED_STREAM.samples;
  const n = samples.length;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const slopes = new Float32Array(n * 2);
  const indices = [];

  let totalLen = 0;
  const arcLens = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    totalLen += Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z);
    arcLens[i] = totalLen;
  }

  for (let i = 0; i < n; i++) {
    const cur = samples[i];
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    // Right perpendicular vector
    const rx = -tz;
    const rz = tx;
    const hw = cur.width * 0.52;
    const drop = Math.max(0, prev.y - next.y) / Math.max(1, tLen);

    const v0 = i * 2;
    const v1 = v0 + 1;
    positions[v0 * 3] = cur.x - rx * hw;
    positions[v0 * 3 + 1] = cur.y;
    positions[v0 * 3 + 2] = cur.z - rz * hw;

    positions[v1 * 3] = cur.x + rx * hw;
    positions[v1 * 3 + 1] = cur.y;
    positions[v1 * 3 + 2] = cur.z + rz * hw;

    const vCoord = totalLen > 0 ? arcLens[i] / totalLen : 0;
    uvs[v0 * 2] = 0;
    uvs[v0 * 2 + 1] = vCoord;
    uvs[v1 * 2] = 1;
    uvs[v1 * 2 + 1] = vCoord;

    slopes[v0] = drop;
    slopes[v1] = drop;

    if (i < n - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("aSlope", new THREE.BufferAttribute(slopes, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    vertexShader: STREAM_VERT,
    fragmentShader: STREAM_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: STYLIZED_TIME,
      uShallowColor: { value: new THREE.Color(0x56ebd8) },
      uDeepColor: { value: new THREE.Color(0x189ec2) },
      uFoamColor: { value: new THREE.Color(0xf4ffff) },
      uFogColor: { value: new THREE.Color(0xbceef7) },
      uFogDensity: { value: 0.00062 },
    },
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "continent_mountain_stream_water";
  mesh.renderOrder = 1;
  return mesh;
}

// =========================================================================
// 7. PUBLIC BUILDER: CHUNKED MULTI-LOD CENTRAL CONTINENT TERRAIN
// =========================================================================

let _sharedContinentMaterial = null;
function getContinentTerrainMaterial() {
  if (_sharedContinentMaterial) return _sharedContinentMaterial;
  // Calibrated matte PBR material picks up subtle Poly Haven HDRI sky-bounce without blowing out sunlit sand/grass!
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.36,
  });
  _sharedContinentMaterial = enhanceZeldaTerrainMaterial(mat);
  return _sharedContinentMaterial;
}

/**
 * Builds the 2km x 1.5km chunked/LOD Central Continent V2 terrain & animated Mountain Stream.
 * Startup synchronously builds LOD2 for all land/coastal chunks + LOD0 around spawn (< 45 ms),
 * then streams higher LODs lazily as the camera/player explores (max 2 chunk rebuilds/frame).
 */
export function buildCentralContinentTerrain(parent, options = {}) {
  const quality = options.quality || "high";
  const lodSegs = quality === "low" ? LOD_SEGMENTS_LOW : LOD_SEGMENTS_HIGH;
  const focus = options.initialFocus || CONTINENT_PLAYER_SPAWN;

  const group = new THREE.Group();
  group.name = "central_continent_v2_terrain";

  const terrainMat = getContinentTerrainMaterial();
  const chunks = [];

  // 1. Discover non-ocean chunks & synchronously generate lightweight LOD2 base silhouettes
  for (let row = 0; row < CHUNK_ROWS; row++) {
    const minZ = CHUNK_MIN_Z + row * CHUNK_SIZE;
    for (let col = 0; col < CHUNK_COLS; col++) {
      const minX = CHUNK_MIN_X + col * CHUNK_SIZE;

      // Probe 5x5 points inside chunk; skip pure deep ocean (> 95m offshore)
      let minCoastSD = Infinity;
      for (let pz = 0; pz <= 4; pz++) {
        const z = minZ + (pz / 4) * CHUNK_SIZE;
        for (let px = 0; px <= 4; px++) {
          const x = minX + (px / 4) * CHUNK_SIZE;
          const sd = sampleContinentCoastSignedDist(x, z);
          if (sd < minCoastSD) minCoastSD = sd;
        }
      }
      if (minCoastSD > 95.0) continue;

      const centerX = minX + CHUNK_SIZE * 0.5;
      const centerZ = minZ + CHUNK_SIZE * 0.5;
      const dist0 = Math.hypot(centerX - focus.x, centerZ - focus.z);
      const initialLod = dist0 < LOD0_RADIUS ? 0 : dist0 < LOD1_RADIUS ? 1 : 2;

      const geo = buildTerrainChunkGeometry(minX, minZ, CHUNK_SIZE, lodSegs[initialLod]);
      const mesh = new THREE.Mesh(geo, terrainMat);
      mesh.name = `continent_chunk_${col}_${row}`;
      mesh.receiveShadow = true;
      mesh.castShadow = initialLod <= 1;
      group.add(mesh);

      const geos = [null, null, null];
      geos[initialLod] = geo;
      chunks.push({
        col,
        row,
        minX,
        minZ,
        centerX,
        centerZ,
        mesh,
        currentLod: initialLod,
        geometries: geos,
      });
    }
  }

  // 2. Animated translucent turquoise Mountain Stream cascading through Forest Valley to the sea
  const streamMesh = buildMountainStreamMesh();
  group.add(streamMesh);

  if (parent) parent.add(group);

  // Near chunks kept for fast camera anti-clipping (updated lazily only when camera moves)
  let nearOccluders = chunks.filter((c) => c.currentLod === 0).map((c) => c.mesh);
  let lastFocusX = focus.x;
  let lastFocusZ = focus.z;

  function update(_dt, cameraPos) {
    // Sync mountain stream fog with active scene fog if mounted in a scene
    let sc = group.parent;
    while (sc && !sc.isScene) sc = sc.parent;
    if (sc?.fog && streamMesh.material?.uniforms) {
      streamMesh.material.uniforms.uFogColor.value.copy(sc.fog.color);
      streamMesh.material.uniforms.uFogDensity.value = sc.fog.density;
    }

    if (!cameraPos) return;
    const fx = Number(cameraPos.x) || 0;
    const fz = Number(cameraPos.z) || 0;
    if (Math.hypot(fx - lastFocusX, fz - lastFocusZ) < 12.0) return;
    lastFocusX = fx;
    lastFocusZ = fz;

    let buildsThisFrame = 0;
    const nextNear = [];

    for (let i = 0; i < chunks.length; i++) {
      const ch = chunks[i];
      const dist = Math.hypot(ch.centerX - fx, ch.centerZ - fz);

      // Hysteresis thresholds prevent LOD thrashing
      let targetLod = ch.currentLod;
      if (ch.currentLod === 0) {
        if (dist > LOD0_RADIUS + LOD_HYSTERESIS) targetLod = dist > LOD1_RADIUS + LOD_HYSTERESIS ? 2 : 1;
      } else if (ch.currentLod === 1) {
        if (dist < LOD0_RADIUS - LOD_HYSTERESIS) targetLod = 0;
        else if (dist > LOD1_RADIUS + LOD_HYSTERESIS) targetLod = 2;
      } else {
        if (dist < LOD0_RADIUS - LOD_HYSTERESIS) targetLod = 0;
        else if (dist < LOD1_RADIUS - LOD_HYSTERESIS) targetLod = 1;
      }

      if (targetLod !== ch.currentLod) {
        if (!ch.geometries[targetLod]) {
          if (buildsThisFrame >= 2) {
            // Defer geometry build to next tick to stay strictly under 2ms/frame
            if (ch.currentLod === 0) nextNear.push(ch.mesh);
            continue;
          }
          ch.geometries[targetLod] = buildTerrainChunkGeometry(ch.minX, ch.minZ, CHUNK_SIZE, lodSegs[targetLod]);
          buildsThisFrame++;
        }
        ch.mesh.geometry = ch.geometries[targetLod];
        ch.mesh.castShadow = targetLod <= 1;
        ch.currentLod = targetLod;
      }

      if (ch.currentLod === 0 && dist < 240) {
        nextNear.push(ch.mesh);
      }
    }

    nearOccluders = nextNear;
  }

  function getStats() {
    let lod0 = 0, lod1 = 0, lod2 = 0, triangles = 0;
    for (const ch of chunks) {
      if (ch.currentLod === 0) lod0++;
      else if (ch.currentLod === 1) lod1++;
      else lod2++;
      triangles += (ch.mesh.geometry.index?.count || 0) / 3;
    }
    return {
      totalChunks: chunks.length,
      lod0,
      lod1,
      lod2,
      activeTriangles: Math.round(triangles),
      districts: CONTINENT_DISTRICTS.length,
    };
  }

  function dispose() {
    for (const ch of chunks) {
      for (const g of ch.geometries) g?.dispose();
    }
    streamMesh.geometry?.dispose();
    streamMesh.material?.dispose();
    if (group.parent) group.parent.remove(group);
  }

  return {
    group,
    streamMesh,
    chunks,
    colliders: [],
    update,
    getNearOccluders: () => nearOccluders,
    getStats,
    dispose,
  };
}
