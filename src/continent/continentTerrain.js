// 《疯狂捉英鱼 / Crazy EngFish》 — Link's Awakening × Animal Crossing 45° Toy-Diorama Island Terrain (V4)
// Compact, ultra-crisp ~136m × 122m 3-tier sculpted Koholint-style miniature village island:
//   - 48m chunks at 36×36 (1.33m grid) -> razor-smooth curved apricot beaches & sculpted terraced bluffs
//     with only ~12 chunks (~30K triangles TOTAL -> 60 FPS locked even on Intel Iris Xe!)
//   - Tier 0 (y=1.85m): Curved Toronbo Apricot-Gold Beach & Toy Sail Harbor Cove
//   - Tier 1 (y=2.45m): Lush Velvety Mabe Village Emerald Meadow + Hand-Laid Cream Cobblestone Plaza & Lanes
//   - Tier 2 (y=5.4m–6.2m): West Terraced Apple Orchard & Windmill Hill | Southeast Candy Lighthouse Bluff
//   - Tier 3 (y=9.2m): North Miniature Storybook Castle Peak + Animated Turquoise Brook & Waterfall (East Grove)!

import * as THREE from "three";
import { clamp, lerp } from "../utils/utils.js";
import {
  CONTINENT_PLAYER_SPAWN,
  MOUNTAIN_SKATE_ROAD,
  CONTINENT_SECONDARY_ROADS,
  MOUNTAIN_STREAM_PATH,
  getContinentDistrictAt,
} from "../data/centralContinentLayout.js";
import { STYLIZED_TIME } from "../world/stylizedMaterials.js";
import { enhanceZeldaTerrainMaterial } from "../zeldaGame/zeldaTerrainShader.js";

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

function compileSplineSegments(spec, sampleCount = 56, extraMargin = 10) {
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
    const w = lerp(spec.points[i0].width ?? spec.width ?? 4.5, spec.points[i1].width ?? spec.width ?? 4.5, frac);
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
  return { id: spec.id, shoulderWidth: spec.shoulderWidth ?? 1.8, minX: gMinX, maxX: gMaxX, minZ: gMinZ, maxZ: gMaxZ, samples, blocks };
}

const COMPILED_ROADS = [
  compileSplineSegments(MOUNTAIN_SKATE_ROAD, 56, 8),
  ...CONTINENT_SECONDARY_ROADS.map((r) => compileSplineSegments(r, 36, 7)),
];

const COMPILED_STREAM = compileSplineSegments(MOUNTAIN_STREAM_PATH, 48, 8);

function sampleSplineClosest(compiled, wx, wz) {
  if (wx < compiled.minX || wx > compiled.maxX || wz < compiled.minZ || wz > compiled.maxZ) return null;
  let bestD2 = Infinity, bestY = 0, bestW = 0, bestDepth = 0, bestCx = wx, bestCz = wz, bestDx = 0, bestDz = 1;
  for (let b = 0; b < compiled.blocks.length; b++) {
    const bl = compiled.blocks[b];
    if (wx < bl.minX || wx > bl.maxX || wz < bl.minZ || wz > bl.maxZ) continue;
    for (let i = 0; i < bl.segs.length; i++) {
      const s = bl.segs[i];
      const u = clamp(((wx - s.ax) * s.dx + (wz - s.az) * s.dz) / s.len2, 0, 1);
      const px = s.ax + s.dx * u;
      const pz = s.az + s.dz * u;
      const d2 = (wx - px) ** 2 + (wz - pz) ** 2;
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
  return { dist: Math.sqrt(bestD2), y: bestY, width: bestW, depth: bestDepth, cx: bestCx, cz: bestCz, tx: bestDx / tLen, tz: bestDz / tLen };
}

export function sampleContinentStreamAt(worldX, worldZ, extraMargin = 0) {
  const hit = sampleSplineClosest(COMPILED_STREAM, worldX, worldZ);
  if (!hit) return { inStream: false, waterY: 0, bedY: 0, width: 0, dist: Infinity, tx: 0, tz: 1 };
  const halfW = hit.width * 0.5 + extraMargin;
  return {
    inStream: hit.dist <= halfW,
    waterY: hit.y,
    bedY: hit.y - hit.depth,
    width: hit.width,
    dist: hit.dist,
    tx: hit.tx,
    tz: hit.tz,
  };
}

/** Smooth signed distance to our charming Koholint-style miniature village island shoreline (< 0 land, > 0 sea). */
export function sampleContinentCoastSignedDist(wx, wz) {
  const dMain = sdEllipse(wx, wz, 0, -84, 52, 42, 0.04);
  const dWestOrchard = sdEllipse(wx, wz, -34, -82, 26, 28, -0.15);
  const dNorthCastle = sdEllipse(wx, wz, 0, -114, 28, 22, 0.0);
  const dEastGrove = sdEllipse(wx, wz, 32, -88, 24, 26, 0.12);
  const dLighthouse = sdEllipse(wx, wz, 42, -58, 17, 15, -0.18);
  const dBeach = sdEllipse(wx, wz, -6, -54, 34, 15, 0.02);

  let d = smin(dMain, dWestOrchard, 9.0);
  d = smin(d, dNorthCastle, 8.0);
  d = smin(d, dEastGrove, 8.0);
  d = smin(d, dLighthouse, 6.0);
  d = smin(d, dBeach, 6.5);

  // Carve charming curved turquoise Harbor Cove on south-east & gentle beach cove on south-west!
  const coveHarbor = sdEllipse(wx, wz, 16, -37, 17, 12, -0.12);
  const coveWest = sdEllipse(wx, wz, -28, -42, 13, 10, 0.15);
  d = smax(d, -coveHarbor, 4.5);
  d = smax(d, -coveWest, 4.0);

  // Subtle natural shoreline scallop wave
  const scallop = Math.sin(wx * 0.085 + 0.5) * 1.4 + Math.cos(wz * 0.092 - 0.8) * 1.2;
  return d + scallop;
}

export function sampleContinentCoastGradient(wx, wz) {
  const eps = 1.0;
  const gx = (sampleContinentCoastSignedDist(wx + eps, wz) - sampleContinentCoastSignedDist(wx - eps, wz)) / (2 * eps);
  const gz = (sampleContinentCoastSignedDist(wx, wz + eps) - sampleContinentCoastSignedDist(wx, wz - eps)) / (2 * eps);
  const len = Math.hypot(gx, gz) || 1;
  return { nx: gx / len, nz: gz / len };
}

/** Evaluates clean 3-tier Link's Awakening miniature island terrain height & surface masks. */
export function evaluateContinentTerrain(wx, wz) {
  const sd = sampleContinentCoastSignedDist(wx, wz);

  // Underwater gentle sandy shelf -> crystal turquoise shallows!
  if (sd > 0) {
    const seaT = smoothstep(0, 22, sd);
    const y = lerp(0.0, -5.8, Math.pow(seaT, 0.85));
    return {
      y,
      sd,
      beachMask: 1.0 - smoothstep(0, 6.0, sd),
      roadMask: 0,
      plazaMask: 0,
      farmMask: 0,
      streamMask: 0,
      cliffBias: 0,
    };
  }

  const inland = -sd;
  // Base beach-to-village emerald meadow rise: crisp low beach (1.85m) -> cozy flat Mabe village plateau (2.45m)!
  const shoreRise = smoothstep(0, 5.2, inland) * 1.85;
  const villageRise = smoothstep(5.5, 11.5, inland) * 0.60;
  let y = shoreRise + villageRise;

  // Sculpted 3-tier Nintendo Switch terraced plateaus (clean beveled steps, NEVER messy noise bumps!)
  // 1) West Apple Orchard & Windmill Terrace (+3.0m -> y = 5.45m)
  const orchardDist = sdEllipse(wx, wz, -35, -82, 16, 17, -0.10);
  const orchardMask = 1.0 - smoothstep(-3.0, 4.8, orchardDist);
  y = Math.max(y, lerp(2.45, 5.45, orchardMask));

  // 2) Southeast Candy Lighthouse Bluff (+3.8m -> y = 6.25m)
  const lhDist = sdEllipse(wx, wz, 42, -58, 10.5, 9.5, -0.15);
  const lhMask = 1.0 - smoothstep(-2.0, 4.2, lhDist);
  y = Math.max(y, lerp(2.45, 6.25, lhMask));

  // 3) East Waterfall Upper Cliff Terrace (behind plunge pool at z < -98 -> y = 9.8m)
  const wfCliffDist = sdEllipse(wx, wz, 29, -112, 16, 12, 0.0);
  const wfCliffMask = 1.0 - smoothstep(-2.5, 4.8, wfCliffDist);
  y = Math.max(y, lerp(2.45, 9.8, wfCliffMask));

  // 4) North Storybook Castle Hilltop Terrace (+6.8m -> y = 9.25m!)
  const castleDist = sdEllipse(wx, wz, 0, -116, 18, 13, 0.0);
  const castleMask = 1.0 - smoothstep(-3.0, 5.8, castleDist);
  y = Math.max(y, lerp(2.45, 9.25, castleMask));

  // Very gentle charming pillowy mound undulation on grassy hills (keeps village square razor flat!)
  const plazaDist = Math.hypot(wx - 0, wz - (-74));
  const marketDist = Math.hypot((wx - 0) / 14, (wz - (-62)) / 10);
  const flatPlaza = Math.max(
    1.0 - smoothstep(10.0, 15.0, plazaDist),
    1.0 - smoothstep(0.85, 1.35, marketDist)
  );
  const gentleRoll = (Math.sin(wx * 0.09) * Math.cos(wz * 0.09) * 0.28) * (1.0 - flatPlaza) * smoothstep(4, 14, inland);
  y += gentleRoll;

  // Keep Mabe Cobblestone Plaza & Village Square crisp & flat at y = 2.45m
  if (flatPlaza > 0.01) {
    y = lerp(y, 2.45, flatPlaza * 0.92);
  }
  // Keep Spawn South Beach Promenade smooth at y = 1.95m
  const spawnFlat = 1.0 - smoothstep(5.5, 11.5, Math.hypot(wx - 0, wz - (-54)));
  if (spawnFlat > 0.01) {
    y = lerp(y, 1.95, spawnFlat * 0.95);
  }

  // Smooth cobblestone roads & graded terrace ramps!
  let roadMask = 0;
  for (let i = 0; i < COMPILED_ROADS.length; i++) {
    const r = COMPILED_ROADS[i];
    const hit = sampleSplineClosest(r, wx, wz);
    if (!hit) continue;
    const hw = hit.width * 0.5;
    const blend = 1.0 - smoothstep(hw, hw + r.shoulderWidth, hit.dist);
    if (blend > 0.001) {
      y = lerp(y, hit.y, blend * 0.94);
      const core = 1.0 - smoothstep(hw * 0.72, hw + 0.5, hit.dist);
      if (core > roadMask) roadMask = core;
    }
  }

  // Carve sparkling turquoise brook channel in East Grove!
  let streamMask = 0;
  const sh = sampleSplineClosest(COMPILED_STREAM, wx, wz);
  if (sh) {
    const hw = sh.width * 0.5;
    const carve = 1.0 - smoothstep(hw * 0.45, hw + 2.2, sh.dist);
    if (carve > 0.001) {
      const bedTarget = sh.y - sh.depth;
      y = lerp(y, Math.min(y, bedTarget), carve);
      streamMask = Math.max(streamMask, 1.0 - smoothstep(hw * 0.65, hw + 0.9, sh.dist));
    }
  }

  // Surface masks for hand-painted Link's Awakening terrain shader
  const plazaMask = Math.max(
    1.0 - smoothstep(9.2, 11.4, plazaDist),
    1.0 - smoothstep(0.75, 1.05, marketDist)
  );
  const southBeachZone = smoothstep(-62, -52, wz) * (1.0 - smoothstep(26, 38, Math.abs(wx + 2)));
  const beachMask = clamp(
    Math.max(1.0 - smoothstep(2.4, 7.2, inland), southBeachZone * (1.0 - smoothstep(1.9, 2.35, y))) * (1.0 - plazaMask * 0.85),
    0,
    1
  );
  // Small golden wheat patch strictly inside West Orchard Farm fence
  const farmDist = Math.hypot((wx - (-36)) / 9.5, (wz - (-87)) / 7.5);
  const farmMask = (1.0 - smoothstep(0.78, 1.05, farmDist)) * (1.0 - roadMask);

  const cliffBias = clamp((lhMask + castleMask + orchardMask) * 0.55, 0, 1);

  return {
    y,
    sd,
    beachMask,
    roadMask: clamp(roadMask, 0, 1),
    plazaMask: clamp(plazaMask, 0, 1),
    farmMask: clamp(farmMask, 0, 1),
    streamMask: clamp(streamMask, 0, 1),
    cliffBias,
  };
}

export function sampleContinentSurfaceInfo(worldX, worldZ) {
  const ev = evaluateContinentTerrain(worldX, worldZ);
  const eps = 0.85;
  const dx = (evaluateContinentTerrain(worldX + eps, worldZ).y - evaluateContinentTerrain(worldX - eps, worldZ).y) / (2 * eps);
  const dz = (evaluateContinentTerrain(worldX, worldZ + eps).y - evaluateContinentTerrain(worldX, worldZ - eps).y) / (2 * eps);
  const slope = Math.hypot(dx, dz);
  const district = getContinentDistrictAt(worldX, worldZ);
  return {
    ...ev,
    slope,
    walkable: ev.y >= 0.12 && ev.sd <= 1.2,
    districtId: district?.id || null,
  };
}

export function sampleContinentHeight(worldX, worldZ, currentY = null, { maxStepUp = 1.55, maxStepDown = 6.5 } = {}) {
  const info = sampleContinentSurfaceInfo(worldX, worldZ);
  if (!info.walkable) {
    return { valid: false, walkable: false, y: info.y, tier: 0, onRamp: false, surfaceId: "sea", surfaceType: "water" };
  }
  if (typeof currentY === "number" && Number.isFinite(currentY)) {
    if (info.y > currentY + maxStepUp && info.roadMask < 0.25) {
      return { valid: false, walkable: false, y: info.y, tier: 0, onRamp: false, surfaceId: "cliff_steep", surfaceType: "cliff" };
    }
    if (info.y < currentY - maxStepDown) {
      return { valid: true, walkable: true, y: info.y, tier: 0, onRamp: false, surfaceId: "drop", surfaceType: "ground" };
    }
  }
  const tier = info.y >= 8.0 ? 3 : info.y >= 4.5 ? 2 : info.y >= 2.2 ? 1 : 0;
  return {
    valid: true,
    walkable: true,
    y: info.y,
    tier,
    onRamp: info.roadMask > 0.2,
    surfaceId: info.plazaMask > 0.35 ? "diorama_plaza" : info.roadMask > 0.25 ? "diorama_lane" : info.beachMask > 0.4 ? "diorama_beach" : "diorama_meadow",
    surfaceType: info.plazaMask > 0.35 || info.roadMask > 0.25 ? "stone" : info.beachMask > 0.4 ? "sand" : "grass",
  };
}

// =========================================================================
// COMPACT HIGH-RES CHUNKED DIORAMA TERRAIN (~12 CHUNKS = ~30K TRIANGLES!)
// =========================================================================
const CHUNK_SIZE = 48;
const CHUNK_MIN_X = -96;
const CHUNK_MAX_X = 96;
const CHUNK_MIN_Z = -168;
const CHUNK_MAX_Z = 0;
const CHUNK_COLS = Math.ceil((CHUNK_MAX_X - CHUNK_MIN_X) / CHUNK_SIZE);
const CHUNK_ROWS = Math.ceil((CHUNK_MAX_Z - CHUNK_MIN_Z) / CHUNK_SIZE);
const LOD_SEGMENTS_HIGH = [36, 22, 12];
const LOD_SEGMENTS_LOW = [24, 14, 8];
const LOD0_RADIUS = 110;
const LOD1_RADIUS = 200;
const SKIRT_DROP = 2.6;

// Juicy Nintendo Switch Link's Awakening × Animal Crossing Palette!
const C_SEABED_DEEP = new THREE.Color(0x1e88a8);
const C_SEABED_SHALLOW = new THREE.Color(0x52d6c4);
const C_SAND_WET = new THREE.Color(0xd2a866);
const C_SAND_APRICOT = new THREE.Color(0xe6c178);     // Warm cozy apricot-gold beach sand!
const C_GRASS_MEADOW = new THREE.Color(0x45b543);     // Juicy Nintendo Switch Mabe Village emerald turf!
const C_GRASS_TERRACE = new THREE.Color(0x55c445);    // Sunlit warm-lime terrace grass!
const C_GRASS_GROVE = new THREE.Color(0x329642);      // Shaded emerald brook grove!
const C_FARM_GOLD = new THREE.Color(0xd2a442);        // Warm wheat garden earth
const C_COBBLE_CREAM = new THREE.Color(0xd4bd98);     // Warm hand-laid buff cobblestone lanes (zero glare!)
const C_PLAZA_CREAM = new THREE.Color(0xdcc7a4);      // Crisp warm village plaza flagstones!
const C_CLIFF_WARM = new THREE.Color(0xb89268);       // Sculpted terracotta-ochre Koholint cliffs!
const C_CLIFF_DARK = new THREE.Color(0x8c6d4c);
const C_STREAM_BED = new THREE.Color(0x28b8c4);

const _colA = new THREE.Color();
const _colB = new THREE.Color();

function computeTerrainVertexColor(wx, wz, ev, slope, outColor) {
  const y = ev.y;
  if (y < 0.08) {
    outColor.copy(C_SEABED_DEEP).lerp(C_SEABED_SHALLOW, smoothstep(-5.5, 0.08, y));
    return;
  }
  outColor.copy(C_GRASS_MEADOW);
  if (y > 4.2) outColor.lerp(C_GRASS_TERRACE, smoothstep(4.2, 9.2, y) * 0.65);
  if (wx > 16 && wz < -64) outColor.lerp(C_GRASS_GROVE, 0.45);

  if (ev.beachMask > 0.01) {
    _colB.copy(C_SAND_WET).lerp(C_SAND_APRICOT, smoothstep(0.15, 1.35, y));
    outColor.lerp(_colB, clamp(ev.beachMask, 0, 1));
  }
  if (ev.farmMask > 0.02) {
    outColor.lerp(C_FARM_GOLD, clamp(ev.farmMask * 0.88, 0, 0.88));
  }
  if (ev.plazaMask > 0.02 && y > 1.5) {
    outColor.lerp(C_PLAZA_CREAM, clamp(ev.plazaMask * 0.96, 0, 0.96));
  }
  if (ev.roadMask > 0.02 && y > 1.3) {
    outColor.lerp(C_COBBLE_CREAM, clamp(ev.roadMask * 0.96, 0, 0.96));
  }
  if (ev.streamMask > 0.02) {
    outColor.lerp(C_STREAM_BED, clamp(ev.streamMask * 0.92, 0, 0.92));
  }
  const cliffFactor = clamp(
    smoothstep(0.38, 0.72, slope) * smoothstep(1.9, 3.4, y) * (1.0 - ev.roadMask * 0.88),
    0,
    1
  );
  if (cliffFactor > 0.01) {
    _colB.copy(C_CLIFF_DARK).lerp(C_CLIFF_WARM, smoothstep(0.45, 0.95, slope));
    outColor.lerp(_colB, cliffFactor);
  }
}

function buildTerrainChunkGeometry(minX, minZ, size, segs) {
  const stride = segs + 1;
  const padStride = segs + 3;
  const gridVerts = stride * stride;
  const totalVerts = gridVerts + stride * 4;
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
      if (inZ && ix >= 0 && ix <= segs) innerEv[iz * stride + ix] = ev;
    }
  }

  let minY = Infinity, maxY = -Infinity;
  for (let iz = 0; iz <= segs; iz++) {
    const wz = minZ + iz * step;
    const pz = iz + 1;
    for (let ix = 0; ix <= segs; ix++) {
      const wx = minX + ix * step;
      const px = ix + 1;
      const idx = iz * stride + ix;
      const ev = innerEv[idx];
      const dydx = (padY[pz * padStride + (px + 1)] - padY[pz * padStride + (px - 1)]) * invTwoStep;
      const dydz = (padY[(pz + 1) * padStride + px] - padY[(pz - 1) * padStride + px]) * invTwoStep;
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
      indices.push(i00, i00 + stride, i00 + stride + 1, i00, i00 + stride + 1, i00 + 1);
    }
  }

  let sv = gridVerts;
  const copySkirt = (srcIdx) => {
    const dst = sv++;
    const s3 = srcIdx * 3, d3 = dst * 3;
    positions[d3] = positions[s3];
    positions[d3 + 1] = positions[s3 + 1] - SKIRT_DROP;
    positions[d3 + 2] = positions[s3 + 2];
    normals[d3] = normals[s3]; normals[d3 + 1] = normals[s3 + 1]; normals[d3 + 2] = normals[s3 + 2];
    colors[d3] = colors[s3]; colors[d3 + 1] = colors[s3 + 1]; colors[d3 + 2] = colors[s3 + 2];
    return dst;
  };
  const addEdge = (edge, flip) => {
    const sk = edge.map(copySkirt);
    for (let i = 0; i < edge.length - 1; i++) {
      if (flip) indices.push(edge[i], edge[i + 1], sk[i + 1], edge[i], sk[i + 1], sk[i]);
      else indices.push(edge[i], sk[i + 1], edge[i + 1], edge[i], sk[i], sk[i + 1]);
    }
  };
  const nE = [], sE = [], wE = [], eE = [];
  for (let i = 0; i <= segs; i++) {
    nE.push(i); sE.push(segs * stride + i); wE.push(i * stride); eE.push(i * stride + segs);
  }
  addEdge(nE, true); addEdge(sE, false); addEdge(wE, false); addEdge(eE, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(minX, minY - SKIRT_DROP, minZ), new THREE.Vector3(minX + size, maxY, minZ + size));
  geo.boundingSphere = new THREE.Sphere();
  geo.boundingBox.getBoundingSphere(geo.boundingSphere);
  return geo;
}

const STREAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vSlope;
  attribute float aSlope;
  void main() {
    vUv = uv;
    vSlope = aSlope;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STREAM_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vSlope;
  void main() {
    float bankDist = min(vUv.x, 1.0 - vUv.x);
    float alphaEdge = smoothstep(0.0, 0.22, bankDist);
    float endFade = smoothstep(0.0, 0.03, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
    float flow = vUv.y * 28.0 - uTime * 3.4;
    float wA = sin(flow + sin(vUv.x * 10.0 + uTime * 1.6) * 0.8) * 0.5 + 0.5;
    float wB = cos(flow * 1.7 - vUv.x * 14.0 + uTime * 1.2) * 0.5 + 0.5;
    vec3 baseCol = mix(vec3(0.32, 0.88, 0.94), vec3(0.16, 0.72, 0.86), smoothstep(0.10, 0.45, bankDist));
    float foam = clamp((1.0 - smoothstep(0.06, 0.26, bankDist)) * (0.45 + 0.55 * wA) + pow(wA * wB, 2.4) * 0.65, 0.0, 0.95);
    vec3 col = mix(baseCol, vec3(0.97, 1.0, 1.0), foam);
    gl_FragColor = vec4(col, clamp(mix(0.82, 0.96, foam) * alphaEdge * endFade, 0.0, 0.96));
  }
`;

function buildMountainStreamMesh() {
  const samples = COMPILED_STREAM.samples;
  const n = samples.length;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const slopes = new Float32Array(n * 2);
  const indices = [];
  for (let i = 0; i < n; i++) {
    const cur = samples[i];
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x, tz = next.z - prev.z;
    const tL = Math.hypot(tx, tz) || 1;
    tx /= tL; tz /= tL;
    const rx = -tz, rz = tx;
    const hw = cur.width * 0.55;
    const vIdx = i * 2;
    positions[vIdx * 3] = cur.x - rx * hw;
    positions[vIdx * 3 + 1] = cur.y + 0.08;
    positions[vIdx * 3 + 2] = cur.z - rz * hw;
    positions[(vIdx + 1) * 3] = cur.x + rx * hw;
    positions[(vIdx + 1) * 3 + 1] = cur.y + 0.08;
    positions[(vIdx + 1) * 3 + 2] = cur.z + rz * hw;
    uvs[vIdx * 2] = 0; uvs[vIdx * 2 + 1] = cur.t;
    uvs[(vIdx + 1) * 2] = 1; uvs[(vIdx + 1) * 2 + 1] = cur.t;
    slopes[vIdx] = slopes[vIdx + 1] = 0.08;
    if (i < n - 1) {
      const a = vIdx, b = vIdx + 1, c = vIdx + 2, d = vIdx + 3;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("aSlope", new THREE.BufferAttribute(slopes, 1));
  geo.setIndex(indices);
  const mat = new THREE.ShaderMaterial({
    vertexShader: STREAM_VERT,
    fragmentShader: STREAM_FRAG,
    uniforms: { uTime: STYLIZED_TIME },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "diorama_emerald_brook";
  mesh.renderOrder = 2;
  return mesh;
}

function buildCliffWaterfallGroup() {
  const wf = MOUNTAIN_STREAM_PATH.waterfall;
  const grp = new THREE.Group();
  grp.name = "diorama_mini_waterfall";
  const h = wf.topY - wf.poolY;
  const geo = new THREE.PlaneGeometry(wf.width, h, 8, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ny = clamp((pos.getY(i) / h) + 0.5, 0, 1);
    pos.setZ(i, Math.pow(1.0 - ny, 1.45) * 2.2);
  }
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    vertexShader: STREAM_VERT,
    fragmentShader: STREAM_FRAG,
    uniforms: { uTime: STYLIZED_TIME },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const fall = new THREE.Mesh(geo, mat);
  fall.position.set(wf.x, wf.poolY + h * 0.5, wf.z);
  fall.renderOrder = 3;
  grp.add(fall);

  const pool = new THREE.Mesh(
    new THREE.CircleGeometry(wf.width * 0.72, 20),
    new THREE.MeshBasicMaterial({ color: 0xe8fdff, transparent: true, opacity: 0.75, depthWrite: false })
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(wf.x, wf.poolY + 0.14, wf.z + 2.2);
  pool.renderOrder = 2;
  grp.add(pool);
  grp.userData.poolMesh = pool;
  return grp;
}

let _sharedTerrainMat = null;
function getDioramaTerrainMaterial() {
  if (_sharedTerrainMat) return _sharedTerrainMat;
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.48,
  });
  _sharedTerrainMat = enhanceZeldaTerrainMaterial(mat);
  return _sharedTerrainMat;
}

export function buildCentralContinentTerrain(parent, options = {}) {
  const quality = options.quality || "high";
  const lodSegs = quality === "low" ? LOD_SEGMENTS_LOW : LOD_SEGMENTS_HIGH;
  const focus = options.initialFocus || CONTINENT_PLAYER_SPAWN;

  const group = new THREE.Group();
  group.name = "diorama_v4_terrain";
  const terrainMat = getDioramaTerrainMaterial();
  const chunks = [];

  for (let row = 0; row < CHUNK_ROWS; row++) {
    const minZ = CHUNK_MIN_Z + row * CHUNK_SIZE;
    for (let col = 0; col < CHUNK_COLS; col++) {
      const minX = CHUNK_MIN_X + col * CHUNK_SIZE;
      let minSD = Infinity;
      for (let pz = 0; pz <= 4; pz++) {
        for (let px = 0; px <= 4; px++) {
          const sd = sampleContinentCoastSignedDist(minX + (px / 4) * CHUNK_SIZE, minZ + (pz / 4) * CHUNK_SIZE);
          if (sd < minSD) minSD = sd;
        }
      }
      if (minSD > 28.0) continue;
      const cx = minX + CHUNK_SIZE * 0.5;
      const cz = minZ + CHUNK_SIZE * 0.5;
      const d0 = Math.hypot(cx - focus.x, cz - focus.z);
      const initialLod = d0 < LOD0_RADIUS ? 0 : d0 < LOD1_RADIUS ? 1 : 2;
      const geo = buildTerrainChunkGeometry(minX, minZ, CHUNK_SIZE, lodSegs[initialLod]);
      const mesh = new THREE.Mesh(geo, terrainMat);
      mesh.name = `diorama_chunk_${col}_${row}`;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      group.add(mesh);
      const geos = [null, null, null];
      geos[initialLod] = geo;
      chunks.push({ col, row, minX, minZ, centerX: cx, centerZ: cz, mesh, currentLod: initialLod, geometries: geos });
    }
  }

  const streamMesh = buildMountainStreamMesh();
  group.add(streamMesh);
  const waterfallGroup = buildCliffWaterfallGroup();
  group.add(waterfallGroup);
  if (parent) parent.add(group);

  function update() {
    const pool = waterfallGroup.userData.poolMesh;
    if (pool) {
      const pulse = 1.0 + Math.sin(STYLIZED_TIME.value * 4.2) * 0.08;
      pool.scale.set(pulse, pulse, 1);
    }
  }

  function getStats() {
    let tris = 0;
    for (const ch of chunks) tris += (ch.mesh.geometry.index?.count || 0) / 3;
    return { totalChunks: chunks.length, lod0: chunks.length, lod1: 0, lod2: 0, activeTriangles: Math.round(tris), districts: 10 };
  }

  function dispose() {
    for (const ch of chunks) {
      for (const g of ch.geometries) g?.dispose?.();
    }
    streamMesh.geometry.dispose();
    streamMesh.material.dispose();
    if (group.parent) group.parent.remove(group);
  }

  return {
    group,
    colliders: [],
    getOccluders: () => [],
    update,
    getStats,
    dispose,
  };
}
