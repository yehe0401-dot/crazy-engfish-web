// 《疯狂捉英鱼 / Crazy EngFish》Central Continent V3 — High-Resolution Smooth Compact Terrain,
// Animated Cliff Waterfall & Mountain Stream (1:1 Concept-Art Proportions: ~560m x 420m)
//
// Upgrades over V2:
// - 64m chunks at 40x40 LOD0 = 1.6m vertex grid -> 100% ELIMINATES sawtooth shoreline triangles!
// - Compact theater-stage topography matching 《中央大陆·整体俯瞰图》:
//     Golden South Beach -> Shipyard & Crescent Deep Harbor -> Cliff Lighthouse Cape (22m)
//     -> Tight 3-Tier Mediterranean Town & Cobblestone Market -> Rolling Golden Wheat Hills & Windmill (28m)
//     -> Emerald Forest Gorge with Animated Cliff Waterfall (46m -> 22.5m) & Flowing Stream
//     -> Towering North Fairytale Castle Peak (62m ground -> 100m red spires!)
// - Vivid warm sunlit Mediterranean palette (rich golden sand, vibrant emerald hills, warm cobble plazas,
//   golden farmland soil, stratified warm-ochre limestone cliffs — ZERO blinding white or pale toothpaste hills!)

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

/** Deterministic smooth value-trig FBM tuned for compact 560m rolling Tuscan/Hyrule hillsides. */
function hillFbm(x, z) {
  const o1 = Math.sin(x * 0.022 + 0.7) * Math.cos(z * 0.020 - 0.45);
  const o2 = Math.sin((x * 0.041 - z * 0.036) + 1.35) * Math.cos((x * 0.031 + z * 0.043) - 0.8);
  const o3 = Math.sin(x * 0.082 + z * 0.071 + 2.1) * 0.5 + Math.cos(x * 0.074 - z * 0.088) * 0.5;
  return o1 * 0.54 + o2 * 0.30 + o3 * 0.16;
}

function ridgeFbm(x, z) {
  const a = 1.0 - Math.abs(Math.sin(x * 0.028 + z * 0.022 + 0.6));
  const b = 1.0 - Math.abs(Math.sin(x * 0.056 - z * 0.048 - 1.1));
  return a * a * 0.68 + b * b * 0.32;
}

function compileSplineSegments(spec, sampleCount = 64, extraMargin = 14) {
  const ctrl = spec.points.map((p) => new THREE.Vector3(p.x, p.y ?? p.waterY ?? 0, p.z));
  const curve = new THREE.CatmullRomCurve3(ctrl, false, "centripetal", 0.5);
  const samples = [];
  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const pt = curve.getPoint(t);
    const fIdx = t * (spec.points.length - 1);
    const i0 = Math.min(spec.points.length - 1, Math.floor(fIdx));
    const i1 = Math.min(spec.points.length - 1, i0 + 1);
    const frac = fIdx - i0;
    const w = lerp(spec.points[i0].width ?? spec.width ?? 7, spec.points[i1].width ?? spec.width ?? 7, frac);
    const depth = lerp(spec.points[i0].depth ?? 0, spec.points[i1].depth ?? 0, frac);
    samples.push({ x: pt.x, y: pt.y, z: pt.z, width: w, depth, t });
  }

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
    shoulderWidth: spec.shoulderWidth ?? 5.0,
    minX: gMinX,
    maxX: gMaxX,
    minZ: gMinZ,
    maxZ: gMaxZ,
    samples,
    blocks,
  };
}

const COMPILED_ROADS = [
  compileSplineSegments(MOUNTAIN_SKATE_ROAD, 72, 12),
  ...CONTINENT_SECONDARY_ROADS.map((r) => compileSplineSegments(r, 36, 10)),
];

const COMPILED_STREAM = compileSplineSegments(MOUNTAIN_STREAM_PATH, 72, 12);

function sampleSplineClosest(compiled, wx, wz) {
  if (wx < compiled.minX || wx > compiled.maxX || wz < compiled.minZ || wz > compiled.maxZ) {
    return null;
  }
  let bestD2 = Infinity;
  let bestY = 0;
  let bestW = 0;
  let bestDepth = 0;
  let bestCx = wx;
  let bestCz = wz;
  let bestDx = 0;
  let bestDz = 1;

  const blocks = compiled.blocks;
  for (let b = 0; b < blocks.length; b++) {
    const bl = blocks[b];
    if (wx < bl.minX || wx > bl.maxX || wz < bl.minZ || wz > bl.maxZ) continue;
    const segs = bl.segs;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const u = clamp(((wx - s.ax) * s.dx + (wz - s.az) * s.dz) / s.len2, 0, 1);
      const px = s.ax + s.dx * u;
      const pz = s.az + s.dz * u;
      const rx = wx - px;
      const rz = wz - pz;
      const d2 = rx * rx + rz * rz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestY = s.ay + s.dy * u;
        bestW = s.aw + s.dw * u;
        bestDepth = s.ad + s.dd * u;
        bestCx = px;
        bestCz = pz;
        bestDx = s.dx;
        bestDz = s.dz;
      }
    }
  }
  if (!Number.isFinite(bestD2)) return null;
  const tLen = Math.hypot(bestDx, bestDz) || 1;
  return {
    dist: Math.sqrt(bestD2),
    y: bestY,
    width: bestW,
    depth: bestDepth,
    cx: bestCx,
    cz: bestCz,
    tx: bestDx / tLen,
    tz: bestDz / tLen,
  };
}

/**
 * Authoritative mountain stream channel query at world `(worldX, worldZ)`.
 * Drives seamless stream swimming, downstream rafting flow, gentle bank climb-out & freshwater fishing.
 */
export function sampleContinentStreamAt(worldX, worldZ, extraMargin = 0) {
  const hit = sampleSplineClosest(COMPILED_STREAM, worldX, worldZ);
  if (!hit) return null;
  const hw = hit.width * 0.5;
  if (hit.dist > hw + 3.5 + extraMargin) return null;
  const depth = Math.min(hit.depth, 1.35);
  return {
    inChannel: hit.dist <= hw + extraMargin,
    inCore: hit.dist <= hw * 0.72,
    dist: hit.dist,
    halfWidth: hw,
    waterY: hit.y,
    bedY: hit.y - depth,
    depth,
    centerX: hit.cx,
    centerZ: hit.cz,
    flowDirX: hit.tx,
    flowDirZ: hit.tz,
  };
}

// =========================================================================
// 2. ORGANIC COASTLINE SIGNED DISTANCE FIELD (COMPACT ~560m x 420m ISLAND)
//    coastSD < 0 => INLAND (dry land)
//    coastSD = 0 => WATERLINE (exact smooth curve!)
//    coastSD > 0 => OPEN SEA / HARBOR BASIN
// =========================================================================

export function sampleContinentCoastSignedDist(wx, wz) {
  // Subtle organic coastline curvature (gentle enough for crisp, natural Mediterranean coves!)
  const warpX = Math.sin(wz * 0.022 + 0.5) * 9.0 + Math.cos(wz * 0.048 - 1.0) * 3.5;
  const warpZ = Math.cos(wx * 0.020 - 0.6) * 8.5 + Math.sin(wx * 0.045 + 0.8) * 3.2;
  const px = wx + warpX;
  const pz = wz + warpZ;

  // 1. Core compact central landmass body (amphitheater bowl behind the bay)
  let d = sdEllipse(px, pz, -4, -198, 212, 150, -0.04);
  // 2. Southwest Sunny Grand Beach golden crescent shore
  d = smin(d, sdEllipse(px, pz, -108, -96, 118, 62, 0.14), 38);
  // 3. South-Central Beach Promenade lobe (crosses waterline smoothly at world z ≈ -35 when x = 0!)
  d = smin(d, sdEllipse(wx, wz, -8, -74, 72, 38, 0.04), 24);
  // 4. Western Windmill & Farmland Rolling Shoulder
  d = smin(d, sdEllipse(px, pz, -172, -192, 86, 74, -0.18), 36);
  // 5. North-Central Fairytale Castle Mountain Massif
  d = smin(d, sdEllipse(px, pz, -6, -304, 112, 74, -0.04), 38);
  // 6. Eastern Emerald Forest Valley & Waterfall Flank
  d = smin(d, sdEllipse(px, pz, 134, -196, 102, 102, 0.12), 40);
  // 7. Shipyard Coastal Shoulder
  d = smin(d, sdEllipse(wx, wz, 56, -86, 48, 36, -0.10), 20);
  // 8. Iconic Southeast Cliffside Lighthouse Cape framing the harbor mouth!
  d = smin(d, sdEllipse(wx + warpX * 0.35, wz + warpZ * 0.35, 222, -62, 52, 46, -0.22), 22);

  // Carve 4 picturesque Mediterranean crescent bays:
  // A. Sheltered Crescent Deep-Water Harbor Bay (clear open water for all 3 harbor berths & shipyard launch!)
  const harborBay = -sdEllipse(wx, wz, 112, -24, 68, 44, -0.06);
  d = smax(d, harborBay, 14);

  // B. South-Central Swimmer's Beach Cove (clean smooth sand curve around world (0, -35), starter berth (3.2, -22) in open sea!)
  const spawnCove = -sdEllipse(wx, wz, 6, -12, 52, 26, 0.04);
  d = smax(d, spawnCove, 12);

  // C. Southwest Sunny Beach Crescent Bay
  const swBeachArc = -sdEllipse(wx, wz, -118, -14, 92, 34, -0.08);
  d = smax(d, swBeachArc, 16);

  // D. Eastern Mountain Stream Estuary Notch (opens stream cleanly at (+172, -42) into the sea!)
  const estuaryNotch = -sdEllipse(wx, wz, 174, -28, 22, 32, -0.10);
  d = smax(d, estuaryNotch, 10);

  return d;
}

export function sampleContinentCoastGradient(wx, wz) {
  const eps = 1.0;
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
const D_HARBOR = CONTINENT_DISTRICT_BY_ID.deep_harbor;

export function evaluateContinentTerrain(wx, wz) {
  const coastSD = sampleContinentCoastSignedDist(wx, wz);

  // --- A. UNDERWATER BATHYMETRY & SHELF (coastSD >= 0) ---
  if (coastSD >= 0) {
    const inHarborBasin = 1.0 - smoothstep(26, 76, Math.hypot(wx - 114, wz + 24));
    const nearCliffCape = 1.0 - smoothstep(24, 72, Math.hypot(wx - D_LIGHTHOUSE.center.x, wz - D_LIGHTHOUSE.center.z));
    const northCliffSea = smoothstep(-260, -365, wz);
    const steepShelf = clamp(inHarborBasin * 0.78 + nearCliffCape * 0.92 + northCliffSea * 0.85, 0, 1);

    let seaY;
    if (coastSD < 8.0) {
      seaY = lerp(0.03, lerp(-1.2, -3.6, steepShelf), smoothstep(0.0, 8.0, coastSD));
    } else if (coastSD < 28.0) {
      seaY = lerp(lerp(-1.2, -3.6, steepShelf), lerp(-4.5, -10.0, steepShelf), smoothstep(8.0, 28.0, coastSD));
    } else {
      seaY = lerp(lerp(-4.5, -10.0, steepShelf), -16.0, smoothstep(28.0, 90.0, coastSD));
    }
    return {
      y: seaY,
      coastSD,
      roadMask: 0,
      streamMask: 0,
      beachMask: 1.0 - steepShelf * 0.8,
      farmMask: 0,
      plazaMask: 0,
      cliffBias: steepShelf,
      districtId: null,
    };
  }

  const inland = -coastSD;
  const macroNoise = hillFbm(wx, wz);
  const ridgeNoise = ridgeFbm(wx, wz);

  const sunnyBeachZone =
    (1.0 - smoothstep(45, 130, Math.hypot((wx + 65) * 0.72, (wz + 54) * 1.65))) *
    smoothstep(-96, -42, wz);
  const harborRimZone = 1.0 - smoothstep(28, 80, Math.hypot(wx - D_HARBOR.center.x, wz - D_HARBOR.center.z));
  const shipyardZone = 1.0 - smoothstep(22, 58, Math.hypot(wx - D_SHIPYARD.center.x, wz - D_SHIPYARD.center.z));
  const lighthouseCape = 1.0 - smoothstep(26, 74, Math.hypot(wx - D_LIGHTHOUSE.center.x, wz - D_LIGHTHOUSE.center.z));
  const northSeaCliff = smoothstep(-275, -365, wz);
  const gentleCoast = clamp(sunnyBeachZone * 1.0 + harborRimZone * 0.88 + shipyardZone * 0.85, 0, 1);

  // Smooth shoreline ramp (golden beach rises gently over 12–24m, cliff capes rise dramatically!)
  let y = lerp(0.04, 1.88, smoothstep(0.0, lerp(8.0, 18.0, gentleCoast), inland));

  // South-to-North Mediterranean amphitheater rise (compact, scenic vertical layering!)
  const southToNorth = smoothstep(-58, -305, wz);
  const baseInlandRise = lerp(0.0, 11.5, smoothstep(14.0, 56.0, inland));
  y += baseInlandRise * (0.45 + 0.55 * southToNorth);
  y += southToNorth * southToNorth * 26.0 * smoothstep(12.0, 52.0, inland);

  // Organic rolling Tuscan hillside undulation
  const hillMask = smoothstep(14.0, 52.0, inland) * (1.0 - harborRimZone * 0.80) * (1.0 - shipyardZone * 0.85);
  y += (macroNoise * 4.8 + (ridgeNoise - 0.42) * 5.2 * (0.30 + 0.70 * southToNorth)) * hillMask;

  // --- C. SCULPTED 10-DISTRICT MACRO LANDFORMS ---

  // 1) Mountaintop Fairytale Castle Massif (dramatic central-north limestone peak at y=62m!)
  const dCastle = Math.hypot((wx - D_CASTLE.center.x) / 118, (wz - D_CASTLE.center.z) / 88);
  if (dCastle < 1.35) {
    const peakShape = Math.pow(1.0 - smoothstep(0.18, 1.35, dCastle), 1.38);
    y = Math.max(y, lerp(y, 64.0 + ridgeNoise * 4.5, peakShape));
  }
  // Dramatic cliff shelf behind waterfall (+108, -248) rising sharply to 47m so waterfall plunges off real rock!
  const wf = MOUNTAIN_STREAM_PATH.waterfall;
  const dWfBack = Math.hypot((wx - (wf.x - 4)) / 44, (wz - (wf.z - 26)) / 34);
  if (dWfBack < 1.25) {
    const cliffBoost = 1.0 - smoothstep(0.22, 1.25, dWfBack);
    y = Math.max(y, lerp(y, 49.5 + ridgeNoise * 3.0, cliffBoost));
  }

  // 2) Western Windmill Ridge Promontory (elevated 28m breezy crest right above the golden wheat sea!)
  const dWind = Math.hypot((wx - D_WINDMILL.center.x) / 68, (wz - D_WINDMILL.center.z) / 56);
  if (dWind < 1.25) {
    const wLift = 1.0 - smoothstep(0.20, 1.25, dWind);
    y = lerp(y, Math.max(y, 28.5 + macroNoise * 1.4), wLift * 0.90);
  }

  // 3) Southeast Cliffside Lighthouse Cape (dramatic 22m limestone headland overlooking harbor!)
  const dLight = Math.hypot((wx - D_LIGHTHOUSE.center.x) / 54, (wz - D_LIGHTHOUSE.center.z) / 48);
  if (dLight < 1.22) {
    const lLift = 1.0 - smoothstep(0.20, 1.22, dLight);
    const cliffRim = smoothstep(5.0, 18.0, inland);
    y = lerp(y, Math.max(y, 22.8 * cliffRim), lLift * 0.94);
  }

  // 4) Rolling Golden Wheat Farmland Meadow Bowl (gently undulating 13–17m terrace)
  const dFarm = Math.hypot((wx - D_FARM.center.x) / 74, (wz - D_FARM.center.z) / 58);
  const farmMask = 1.0 - smoothstep(0.45, 0.96, dFarm);
  if (dFarm < 1.15) {
    const fBlend = 1.0 - smoothstep(0.28, 1.15, dFarm);
    const farmTarget = 14.5 + Math.sin(wx * 0.045) * 1.6 + Math.cos(wz * 0.042) * 1.4;
    y = lerp(y, farmTarget, fBlend * 0.72);
  }

  // 5) Eastern Emerald Forest Valley (natural sheltered gorge guiding the waterfall stream down to sea)
  const dVal = Math.hypot((wx - D_VALLEY.center.x) / 76, (wz - D_VALLEY.center.z) / 96);
  if (dVal < 1.1) {
    const vBlend = 1.0 - smoothstep(0.22, 1.1, dVal);
    const valleyFloor = lerp(3.5, 25.0, smoothstep(-85, -245, wz));
    y = lerp(y, valleyFloor + macroNoise * 2.2, vBlend * 0.62);
  }

  // --- D. DISTRICT BUILDABLE TERRACES & FLAT PADS ---
  const blendPad = (cx, cz, rx, rz, feather, targetY, strength = 1.0) => {
    const e = sdEllipse(wx, wz, cx, cz, rx, rz, 0);
    if (e < feather) {
      const w = (1.0 - smoothstep(0, feather, e)) * strength;
      y = lerp(y, targetY, w);
    }
  };

  // Spawn beach promenade pad (exact 1.85m!)
  blendPad(CONTINENT_PLAYER_SPAWN.x, CONTINENT_PLAYER_SPAWN.z, 18, 12, 16, CONTINENT_PLAYER_SPAWN.y);
  // Sunny Grand Beach flat golden coastal sand strip
  blendPad(-78, -56, 62, 15, 16, 1.85, 0.92);
  // Shipyard & Deep-Water Harbor flat coastal quay
  blendPad(D_SHIPYARD.center.x, D_SHIPYARD.center.z, 26, 16, 14, D_SHIPYARD.baseY, 0.96);
  blendPad(D_HARBOR.center.x, D_HARBOR.center.z, 44, 18, 16, D_HARBOR.baseY, 0.95);
  // Medieval Market Square (cobblestone heart right behind beach!)
  blendPad(D_MARKET.center.x, D_MARKET.center.z, 34, 20, 18, D_MARKET.baseY, 0.94);
  // 3-Tier Mediterranean Town Terraces (tight amphitheater steps!)
  for (let i = 0; i < D_TOWN.terraces.length; i++) {
    const tr = D_TOWN.terraces[i];
    blendPad(tr.center.x, tr.center.z, tr.rx * 0.72, tr.rz * 0.72, 16, tr.y, 0.90);
  }
  // Windmill Crest Pad, Castle Summit Courtyard Pad, Cliff Lighthouse Pad
  blendPad(D_WINDMILL.center.x, D_WINDMILL.center.z, 16, 14, 15, D_WINDMILL.baseY, 0.94);
  blendPad(D_CASTLE.center.x, D_CASTLE.center.z, 24, 22, 18, D_CASTLE.baseY, 0.96);
  blendPad(D_LIGHTHOUSE.center.x, D_LIGHTHOUSE.center.z, 14, 13, 14, D_LIGHTHOUSE.baseY, 0.95);

  // Shipyard Launch Slipways gentle ramp into water
  for (let i = 0; i < SHIPYARD_SLIPWAYS.length; i++) {
    const sl = SHIPYARD_SLIPWAYS[i];
    const sx = sl.waterEntry.x - sl.keelStart.x;
    const sz = sl.waterEntry.z - sl.keelStart.z;
    const slen2 = sx * sx + sz * sz || 1;
    const u = clamp(((wx - sl.keelStart.x) * sx + (wz - sl.keelStart.z) * sz) / slen2, 0, 1);
    const px = sl.keelStart.x + sx * u;
    const pz = sl.keelStart.z + sz * u;
    const dist = Math.hypot(wx - px, wz - pz);
    if (dist < sl.width + 6) {
      const sw = 1.0 - smoothstep(sl.width * 0.5, sl.width + 6, dist);
      y = lerp(y, lerp(sl.keelStart.y, 0.15, u), sw * 0.9);
    }
  }

  // --- E. GRADED COBBLESTONE ROADS & SWITCHBACK SKATE ROAD ---
  let roadMask = 0;
  for (let r = 0; r < COMPILED_ROADS.length; r++) {
    const cr = COMPILED_ROADS[r];
    const hit = sampleSplineClosest(cr, wx, wz);
    if (!hit) continue;
    const halfW = hit.width * 0.5;
    const totalW = halfW + cr.shoulderWidth;
    if (hit.dist < totalW) {
      const rw = 1.0 - smoothstep(halfW * 0.72, totalW, hit.dist);
      y = lerp(y, hit.y, rw * 0.92);
      const surfaceW = 1.0 - smoothstep(halfW * 0.65, halfW + 1.6, hit.dist);
      if (surfaceW > roadMask) roadMask = surfaceW;
    }
  }

  // Plaza paving mask (Market + Town Tiers + Harbor Quay)
  const dMarket = Math.hypot((wx - D_MARKET.center.x) / 42, (wz - D_MARKET.center.z) / 28);
  const dTownPlaza = Math.hypot((wx - D_TOWN.center.x) / 62, (wz - D_TOWN.center.z) / 48);
  const dHarborQuay = Math.hypot((wx - D_HARBOR.center.x) / 48, (wz - D_HARBOR.center.z) / 22);
  const plazaMask = clamp(
    (1.0 - smoothstep(0.65, 1.12, dMarket)) * 0.95 +
      (1.0 - smoothstep(0.55, 1.05, dTownPlaza)) * 0.62 +
      (1.0 - smoothstep(0.60, 1.05, dHarborQuay)) * 0.72,
    0,
    1
  );

  // --- F. GENTLE CARVED MOUNTAIN STREAM CHANNEL (ZERO STEEP BLOCKING BANKS!) ---
  let streamMask = 0;
  {
    const stHit = sampleSplineClosest(COMPILED_STREAM, wx, wz);
    if (stHit) {
      const hw = stHit.width * 0.5;
      const bankW = hw + 6.5;
      if (stHit.dist < bankW) {
        const bedDepth = Math.min(stHit.depth, 1.3);
        const bedY = stHit.y - bedDepth;
        const channelW = 1.0 - smoothstep(hw * 0.25, bankW, stHit.dist);
        const bankRimY = Math.max(stHit.y + 0.55, y);
        const targetStreamY = lerp(bankRimY, bedY, channelW);
        y = lerp(y, targetStreamY, channelW * 0.92);
        streamMask = 1.0 - smoothstep(hw * 0.65, hw + 3.8, stHit.dist);
        roadMask *= 1.0 - streamMask * 0.85;
      }
    }
  }

  if (streamMask < 0.35) {
    y = Math.max(0.05, y);
  }

  const beachMask =
    (1.0 - smoothstep(2.1, 3.8, y)) *
    (1.0 - smoothstep(10.0, lerp(16.0, 42.0, gentleCoast), inland)) *
    (1.0 - lighthouseCape * 0.9) *
    (1.0 - northSeaCliff * 0.9);

  return {
    y,
    coastSD,
    roadMask,
    streamMask,
    beachMask: clamp(beachMask, 0, 1),
    farmMask: clamp(farmMask * (1.0 - roadMask) * (1.0 - plazaMask), 0, 1),
    plazaMask,
    cliffBias: clamp(lighthouseCape * 0.88 + northSeaCliff * 0.9, 0, 1),
    districtId: getContinentDistrictAt(wx, wz)?.id || null,
  };
}

// =========================================================================
// 4. AUTHORITATIVE PHYSICS HEIGHT & SURFACE SAMPLER (WORLD COORDINATES)
// =========================================================================

export function sampleContinentSurfaceInfo(worldX, worldZ) {
  const ev = evaluateContinentTerrain(worldX, worldZ);
  const eps = 0.9;
  const hxp = evaluateContinentTerrain(worldX + eps, worldZ).y;
  const hxm = evaluateContinentTerrain(worldX - eps, worldZ).y;
  const hzp = evaluateContinentTerrain(worldX, worldZ + eps).y;
  const hzm = evaluateContinentTerrain(worldX, worldZ - eps).y;
  const dydx = (hxp - hxm) / (eps * 2);
  const dydz = (hzp - hzm) / (eps * 2);
  const slope = Math.hypot(dydx, dydz);
  const invLen = 1.0 / Math.hypot(dydx, 1.0, dydz);

  const onRoad = ev.roadMask > 0.25 || ev.plazaMask > 0.4;
  const st = sampleContinentStreamAt(worldX, worldZ, 2.2);
  const inStream = Boolean(st?.inChannel || ev.streamMask > 0.30);
  const dry = ev.coastSD <= 0.15 && (ev.y >= 0.05 || inStream);
  const walkable = dry && (onRoad || inStream || slope <= 1.38);
  const safeY = inStream && st ? Math.max(ev.y, st.waterY - 0.58, 0.14) : ev.y;

  let surfaceType = "meadow";
  if (!dry) surfaceType = "ocean";
  else if (!walkable) surfaceType = "steep_cliff";
  else if (inStream) surfaceType = "stream_bed";
  else if (onRoad) surfaceType = "road";
  else if (safeY < 0.62) surfaceType = "intertidal";
  else if (ev.beachMask > 0.35 || safeY < 2.2) surfaceType = "beach";
  else if (safeY >= 52.0) surfaceType = "alpine_summit";
  else if (safeY >= 24.0) surfaceType = "highland";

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
    farmMask: ev.farmMask,
    plazaMask: ev.plazaMask,
    districtId: ev.districtId,
    surfaceType,
    surfaceId: `continent_${surfaceType}`,
  };
}

export function sampleContinentHeight(worldX, worldZ, currentY = null, { maxStepUp = 1.55, maxStepDown = 6.5 } = {}) {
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

  const tier = info.y >= 48 ? 3 : info.y >= 18 ? 2 : info.y >= 5 ? 1 : 0;
  if (typeof currentY === "number") {
    if (info.y > currentY + maxStepUp || info.y < currentY - maxStepDown) {
      return {
        valid: false,
        walkable: false,
        y: currentY,
        tier,
        onRamp: false,
        surfaceId: "continent_step_blocked",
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
    onRamp: info.roadMask > 0.25 && info.slope > 0.08,
    surfaceId: info.surfaceId,
    surfaceType: info.surfaceType,
    districtId: info.districtId,
    slope: info.slope,
  };
}

// =========================================================================
// 5. HIGH-RESOLUTION 64m CHUNKED 3-TIER LOD TERRAIN (1.6m COASTLINE GRID!)
// =========================================================================

const CHUNK_SIZE = 64; // 64m chunks -> 64/40 = 1.6m vertex grid -> ZERO sawtooth shoreline!
const CHUNK_MIN_X = -320;
const CHUNK_MAX_X = 320;
const CHUNK_MIN_Z = -448;
const CHUNK_MAX_Z = 64;
const CHUNK_COLS = Math.ceil((CHUNK_MAX_X - CHUNK_MIN_X) / CHUNK_SIZE);
const CHUNK_ROWS = Math.ceil((CHUNK_MAX_Z - CHUNK_MIN_Z) / CHUNK_SIZE);

const LOD_SEGMENTS_HIGH = [40, 24, 12];
const LOD_SEGMENTS_LOW = [24, 14, 8];
const LOD0_RADIUS = 240;
const LOD1_RADIUS = 420;
const LOD_HYSTERESIS = 24;
const SKIRT_DROP = 3.8;

// Rich Sunlit Mediterranean × Zelda Concept-Art Palette (saturated emerald, honey gold sand, warm ochre cliffs!)
const C_SEABED_DEEP = new THREE.Color(0x1b6178);
const C_SEABED_SHALLOW = new THREE.Color(0x52b69a);
const C_SAND_WET = new THREE.Color(0xb28d50);
const C_SAND_GOLD = new THREE.Color(0xdcb86a);     // Warm honey-gold beach sand (zero bleached white!)
const C_GRASS_COAST = new THREE.Color(0x4ca634);   // Rich sunlit Zelda meadow green!
const C_GRASS_MEADOW = new THREE.Color(0x3a8f2c);  // Lush midland emerald!
const C_GRASS_FOREST = new THREE.Color(0x236b28);  // Deep shaded forest valley green!
const C_GRASS_ALPINE = new THREE.Color(0x529e38);  // Rich castle-ridge olive-emerald!
const C_FARM_GOLD = new THREE.Color(0xc49a34);     // Warm golden harvest farmland earth!
const C_ROAD_STONE = new THREE.Color(0xbfa67e);    // Warm Mediterranean cobblestone street!
const C_PLAZA_WARM = new THREE.Color(0xcab289);    // Warm sunlit limestone plaza!
const C_CLIFF_WARM = new THREE.Color(0x9a805d);    // Stratified warm ochre-limestone cliff!
const C_CLIFF_DARK = new THREE.Color(0x6e593f);
const C_CLIFF_PALE = new THREE.Color(0xbda682);
const C_STREAM_BED = new THREE.Color(0x2d8488);

const _colA = new THREE.Color();
const _colB = new THREE.Color();

function computeTerrainVertexColor(wx, wz, ev, slope, outColor) {
  const y = ev.y;
  if (ev.coastSD >= 0) {
    outColor.copy(C_SEABED_SHALLOW).lerp(C_SEABED_DEEP, smoothstep(0.0, 28.0, ev.coastSD));
    if (y > -0.75) {
      outColor.lerp(C_SAND_WET, smoothstep(-0.75, 0.05, y));
    }
    return;
  }

  // Lush vibrant sunlit meadow base
  outColor.copy(C_GRASS_COAST);
  outColor.lerp(C_GRASS_MEADOW, smoothstep(4.0, 18.0, y));
  outColor.lerp(C_GRASS_ALPINE, smoothstep(32.0, 62.0, y));

  // Deep emerald tint in Forest Stream Valley
  const dVal = Math.hypot((wx - D_VALLEY.center.x) / 96, (wz - D_VALLEY.center.z) / 108);
  if (dVal < 1.0) {
    outColor.lerp(C_GRASS_FOREST, (1.0 - smoothstep(0.25, 1.0, dVal)) * 0.72);
  }

  // Golden harvest soil in Pastoral Farmland (seamless beneath GPU golden wheat sea!)
  if (ev.farmMask > 0.02) {
    outColor.lerp(C_FARM_GOLD, ev.farmMask * 0.85);
  }

  // Warm golden beach sand transition along shoreline
  const sandW = clamp(ev.beachMask * 1.12 + (1.0 - smoothstep(0.35, 2.35, y)) * (1.0 - ev.cliffBias * 0.78), 0, 1);
  if (sandW > 0.01) {
    _colB.copy(C_SAND_WET).lerp(C_SAND_GOLD, smoothstep(0.22, 1.12, y));
    outColor.lerp(_colB, sandW);
  }

  // Warm Mediterranean cobblestone plazas (Market + Town + Harbor Quay)
  if (ev.plazaMask > 0.02 && y > 1.35) {
    outColor.lerp(C_PLAZA_WARM, clamp(ev.plazaMask * 0.88, 0, 0.88));
  }

  // Cobblestone Switchback Skate Road & Connector Streets
  if (ev.roadMask > 0.02 && y > 0.5) {
    outColor.lerp(C_ROAD_STONE, clamp(ev.roadMask * 0.94, 0, 0.94));
  }

  // Turquoise pebble stream bed
  if (ev.streamMask > 0.02) {
    outColor.lerp(C_STREAM_BED, clamp(ev.streamMask * 0.90, 0, 0.90));
  }

  // Warm stratified Mediterranean limestone cliffs wherever slope steepens
  const cliffFactor = clamp(
    smoothstep(0.34, 0.72, slope) * smoothstep(2.0, 5.5, y) * (1.0 - ev.roadMask * 0.85) +
      smoothstep(54.0, 68.0, y) * smoothstep(0.24, 0.52, slope) * 0.75 +
      ev.cliffBias * smoothstep(0.22, 0.54, slope) * 0.72,
    0,
    1
  );
  if (cliffFactor > 0.01) {
    _colB.copy(C_CLIFF_DARK).lerp(C_CLIFF_WARM, smoothstep(0.42, 0.98, slope));
    _colB.lerp(C_CLIFF_PALE, smoothstep(20.0, 62.0, y) * 0.45);
    outColor.lerp(_colB, cliffFactor);
  }
}

function buildTerrainChunkGeometry(minX, minZ, size, segs) {
  const stride = segs + 1;
  const padStride = segs + 3;
  const gridVerts = stride * stride;
  const skirtVerts = stride * 4;
  const totalVerts = gridVerts + skirtVerts;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  const step = size / segs;
  const invTwoStep = 1.0 / (step * 2);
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

  const northEdge = [], southEdge = [], westEdge = [], eastEdge = [];
  for (let i = 0; i <= segs; i++) {
    northEdge.push(i);
    southEdge.push(segs * stride + i);
    westEdge.push(i * stride);
    eastEdge.push(i * stride + segs);
  }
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
// 6. ANIMATED TURQUOISE MOUNTAIN STREAM + DRAMATIC CASCADING CLIFF WATERFALL
// =========================================================================

const STREAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vSlope;
  varying float vFogDepth;
  attribute float aSlope;
  void main() {
    vUv = uv;
    vSlope = aSlope;
    vec4 mvPos = viewMatrix * modelMatrix * vec4(position, 1.0);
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
  varying float vFogDepth;
  void main() {
    float bankDist = min(vUv.x, 1.0 - vUv.x);
    float alphaEdge = smoothstep(0.0, 0.20, bankDist);
    float endFade = smoothstep(0.0, 0.02, vUv.y) * (1.0 - smoothstep(0.76, 1.0, vUv.y));
    float flow = vUv.y * 44.0 - uTime * (3.2 + vSlope * 5.0);
    float waveA = sin(flow + sin(vUv.x * 11.0 + uTime * 1.4) * 0.9) * 0.5 + 0.5;
    float waveB = cos(flow * 1.65 - vUv.x * 16.0 + uTime * 1.1) * 0.5 + 0.5;
    float shimmer = pow(waveA * waveB, 2.2);
    vec3 baseCol = mix(uShallowColor, uDeepColor, smoothstep(0.08, 0.44, bankDist));
    float bankFoam = (1.0 - smoothstep(0.05, 0.24, bankDist)) * (0.45 + 0.55 * waveA);
    float rapidFoam = smoothstep(0.04, 0.15, vSlope) * smoothstep(0.50, 0.90, waveA * 0.65 + waveB * 0.35) * 0.78;
    float foam = clamp(bankFoam * 0.55 + rapidFoam, 0.0, 0.94);
    vec3 col = mix(baseCol, uFoamColor, foam) + vec3(0.96, 0.99, 0.92) * shimmer * 0.30;
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
    float alpha = clamp(mix(0.74, 0.95, foam) * alphaEdge * endFade, 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;

const WATERFALL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  varying vec2 vUv;
  varying float vFogDepth;
  void main() {
    float edge = smoothstep(0.0, 0.16, min(vUv.x, 1.0 - vUv.x));
    float streak1 = sin(vUv.x * 28.0 + sin(vUv.y * 10.0 + uTime * 4.5)) * 0.5 + 0.5;
    float cascade = sin(vUv.y * 22.0 + uTime * 8.5 + streak1 * 2.2) * 0.5 + 0.5;
    float foamTop = smoothstep(0.82, 1.0, vUv.y);
    float foamBot = 1.0 - smoothstep(0.0, 0.24, vUv.y);
    float whiteMask = clamp(cascade * 0.55 + streak1 * 0.35 + foamTop * 0.6 + foamBot * 0.85, 0.0, 1.0);
    vec3 col = mix(vec3(0.32, 0.86, 0.94), vec3(0.96, 0.99, 1.0), whiteMask);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
    gl_FragColor = vec4(col, edge * mix(0.78, 0.96, whiteMask));
  }
`;

const WATERFALL_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vFogDepth;
  void main() {
    vUv = uv;
    vec4 mvPos = viewMatrix * modelMatrix * vec4(position, 1.0);
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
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
    const rx = -tz;
    const rz = tx;
    const hw = cur.width * 0.54;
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
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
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
      uShallowColor: { value: new THREE.Color(0x52ebd8) },
      uDeepColor: { value: new THREE.Color(0x169cc4) },
      uFoamColor: { value: new THREE.Color(0xf6ffff) },
      uFogColor: { value: new THREE.Color(0xbceef7) },
      uFogDensity: { value: 0.00058 },
    },
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "continent_mountain_stream_water";
  mesh.renderOrder = 1;
  return mesh;
}

/** Dramatic Concept-Art Cliff Waterfall + Foaming Plunge Pool feeding the Forest Valley stream! */
function buildCliffWaterfallGroup() {
  const wf = MOUNTAIN_STREAM_PATH.waterfall;
  const grp = new THREE.Group();
  grp.name = "continent_cliff_waterfall";
  if (!wf) return grp;

  const h = wf.topY - wf.poolY;
  // Curved waterfall curtain ribbon tumbling slightly forward (+Z) from top cliff into plunge pool
  const segsY = 12;
  const segsX = 6;
  const geo = new THREE.PlaneGeometry(wf.width, h, segsX, segsY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const yNorm = (pos.getY(i) + h * 0.5) / h; // 0 = bottom pool, 1 = cliff lip
    // Natural parabolic free-fall arc forward (+Z) + slight wave
    const zArc = Math.pow(1.0 - yNorm, 0.72) * 7.2;
    pos.setZ(i, zArc);
  }
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    vertexShader: WATERFALL_VERT,
    fragmentShader: WATERFALL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: STYLIZED_TIME,
      uFogColor: { value: new THREE.Color(0xbceef7) },
      uFogDensity: { value: 0.00058 },
    },
  });

  const curtain = new THREE.Mesh(geo, mat);
  curtain.position.set(wf.x, wf.poolY + h * 0.5, wf.z - 2.0);
  curtain.rotation.y = 0.22;
  curtain.renderOrder = 2;
  grp.add(curtain);

  // Foaming turquoise plunge pool & mist puffs at waterfall base
  const poolGeo = new THREE.CircleGeometry(wf.width * 0.95, 22);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    color: 0xe8ffff,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const pool = new THREE.Mesh(poolGeo, poolMat);
  pool.position.set(wf.x + 1.5, wf.poolY + 0.16, wf.z + 5.2);
  pool.renderOrder = 2;
  grp.add(pool);

  grp.userData.waterfallMat = mat;
  grp.userData.poolMesh = pool;
  return grp;
}

// =========================================================================
// 7. PUBLIC BUILDER: HIGH-RES 64m CHUNKED COMPACT CENTRAL CONTINENT TERRAIN
// =========================================================================

let _sharedContinentMaterial = null;
function getContinentTerrainMaterial() {
  if (_sharedContinentMaterial) return _sharedContinentMaterial;
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.34,
  });
  _sharedContinentMaterial = enhanceZeldaTerrainMaterial(mat);
  return _sharedContinentMaterial;
}

export function buildCentralContinentTerrain(parent, options = {}) {
  const quality = options.quality || "high";
  const lodSegs = quality === "low" ? LOD_SEGMENTS_LOW : LOD_SEGMENTS_HIGH;
  const focus = options.initialFocus || CONTINENT_PLAYER_SPAWN;

  const group = new THREE.Group();
  group.name = "central_continent_v3_terrain";

  const terrainMat = getContinentTerrainMaterial();
  const chunks = [];

  for (let row = 0; row < CHUNK_ROWS; row++) {
    const minZ = CHUNK_MIN_Z + row * CHUNK_SIZE;
    for (let col = 0; col < CHUNK_COLS; col++) {
      const minX = CHUNK_MIN_X + col * CHUNK_SIZE;

      let minCoastSD = Infinity;
      for (let pz = 0; pz <= 4; pz++) {
        const z = minZ + (pz / 4) * CHUNK_SIZE;
        for (let px = 0; px <= 4; px++) {
          const x = minX + (px / 4) * CHUNK_SIZE;
          const sd = sampleContinentCoastSignedDist(x, z);
          if (sd < minCoastSD) minCoastSD = sd;
        }
      }
      if (minCoastSD > 65.0) continue;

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
      chunks.push({ col, row, minX, minZ, centerX, centerZ, mesh, currentLod: initialLod, geometries: geos });
    }
  }

  const streamMesh = buildMountainStreamMesh();
  group.add(streamMesh);

  const waterfallGroup = buildCliffWaterfallGroup();
  group.add(waterfallGroup);

  if (parent) parent.add(group);

  let nearOccluders = chunks.filter((c) => c.currentLod === 0).map((c) => c.mesh);
  let lastFocusX = focus.x;
  let lastFocusZ = focus.z;

  function update(_dt, cameraPos) {
    let sc = group.parent;
    while (sc && !sc.isScene) sc = sc.parent;
    if (sc?.fog) {
      if (streamMesh.material?.uniforms) {
        streamMesh.material.uniforms.uFogColor.value.copy(sc.fog.color);
        streamMesh.material.uniforms.uFogDensity.value = sc.fog.density;
      }
      const wfMat = waterfallGroup.userData.waterfallMat;
      if (wfMat?.uniforms) {
        wfMat.uniforms.uFogColor.value.copy(sc.fog.color);
        wfMat.uniforms.uFogDensity.value = sc.fog.density;
      }
    }
    const pool = waterfallGroup.userData.poolMesh;
    if (pool) {
      const pulse = 1.0 + Math.sin(STYLIZED_TIME.value * 3.8) * 0.06;
      pool.scale.set(pulse, 1, pulse);
    }

    if (!cameraPos) return;
    const fx = Number(cameraPos.x) || 0;
    const fz = Number(cameraPos.z) || 0;
    if (Math.hypot(fx - lastFocusX, fz - lastFocusZ) < 10.0) return;
    lastFocusX = fx;
    lastFocusZ = fz;

    let buildsThisFrame = 0;
    const nextNear = [];

    for (let i = 0; i < chunks.length; i++) {
      const ch = chunks[i];
      const dist = Math.hypot(ch.centerX - fx, ch.centerZ - fz);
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

      if (ch.currentLod === 0 && dist < 160) {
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
    waterfallGroup,
    chunks,
    colliders: [],
    update,
    getNearOccluders: () => nearOccluders,
    getStats,
    dispose,
  };
}
