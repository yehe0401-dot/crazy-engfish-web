// WORLD-V3.3 — Deterministic Island Ecology Zoning, 0-5000m Multi-Tier Horizon Silhouettes,
// Predictive Streaming Window (48/64/72 m/s), and Sunlight Island 4-Direction Exploration Routes.
// Pure deterministic math; zero Three.js / DOM dependencies; 100% WeChat mini-game compatible.

import { WORLD_CONFIG, wrapCoord, worldDistance } from "./worldTopology.js";
import { hash01 } from "./periodicNoise.js";
import {
  GEOGRAPHY_GENERATOR_VERSION,
  getCachedWorldGeography,
  sampleTerrainAt,
} from "./worldGeographyV3.js";
import { sampleTerrainInfo } from "./worldTerrainField.js";

export const LOD_BANDS = Object.freeze({
  NEAR_DETAIL: Object.freeze({ id: "NEAR_DETAIL", minM: 0, maxM: 250, hasCollision: true, hasAI: true }),
  MID_TERRAIN: Object.freeze({ id: "MID_TERRAIN", minM: 250, maxM: 1000, hasCollision: true, hasAI: false }),
  FAR_CONTOUR: Object.freeze({ id: "FAR_CONTOUR", minM: 1000, maxM: 3000, hasCollision: false, hasAI: false }),
  HORIZON_SILHOUETTE: Object.freeze({ id: "HORIZON_SILHOUETTE", minM: 3000, maxM: 5000, hasCollision: false, hasAI: false }),
});

export function classifyLodBand(distanceM) {
  if (distanceM <= LOD_BANDS.NEAR_DETAIL.maxM) return LOD_BANDS.NEAR_DETAIL;
  if (distanceM <= LOD_BANDS.MID_TERRAIN.maxM) return LOD_BANDS.MID_TERRAIN;
  if (distanceM <= LOD_BANDS.FAR_CONTOUR.maxM) return LOD_BANDS.FAR_CONTOUR;
  if (distanceM <= LOD_BANDS.HORIZON_SILHOUETTE.maxM) return LOD_BANDS.HORIZON_SILHOUETTE;
  return null;
}

/**
 * Checks whether (wx, wz) falls inside an island's protected landing corridor or build platform
 * so ecology props (trees/rocks/shrubs) never block disembarking or building.
 */
export function isInsideProtectedClearance(wx, wz, island, config = WORLD_CONFIG) {
  if (!island) return false;
  if (island.landingSpot) {
    if (worldDistance({ x: wx, z: wz }, island.landingSpot, config) < 12) return true;
  }
  if (island.buildPlatform) {
    const clearR = Math.min(24, island.buildPlatform.radius * 0.65);
    if (worldDistance({ x: wx, z: wz }, island.buildPlatform, config) < clearR) return true;
  }
  return false;
}

/**
 * Deterministically plans natural ecology props & wildlife anchors for an island.
 * Respects elevation, slope, coastline distance, landing/build clearances, and keeps
 * NPC-reserved slots purely natural until V3.4 activates founding events.
 */
export function planIslandEcology(island, seed = 133742, config = WORLD_CONFIG) {
  const props = [];
  const wildlife = [];
  const sampleCount = island.tier === "S" ? 8 : island.tier === "M" ? 18 : island.tier === "L" ? 32 : 44;
  const radius = Math.max(island.rx, island.rz);

  for (let i = 0; i < sampleCount; i++) {
    const hA = hash01(seed, i * 13 + 7, Math.round(island.x), 5101);
    const hR = hash01(seed, i * 17 + 11, Math.round(island.z), 5102);
    const hK = hash01(seed, i * 23 + 3, Math.round(island.x + island.z), 5103);
    const ang = hA * Math.PI * 2;
    const dist = Math.sqrt(hR) * radius * 1.05;
    const wx = wrapCoord(island.x + Math.cos(ang) * dist);
    const wz = wrapCoord(island.z + Math.sin(ang) * dist);

    if (isInsideProtectedClearance(wx, wz, island, config)) continue;

    const info = sampleTerrainInfo(wx, wz, seed, config);
    // Never place trees/shrubs on bare steep rock
    if (info.isLand && info.slope >= 0.55) continue;

    if (info.height >= 2.4 && info.height <= 38 && info.slope < 0.48) {
      // Forest cluster or foothill shrub (respects forest glade near center)
      const centerDist = worldDistance({ x: wx, z: wz }, island, config);
      if (island.archetype === "FOREST" && centerDist < Math.min(island.rx, island.rz) * 0.22) {
        continue; // Keep central forest glade open
      }
      const kind = info.height < 6.5 ? "PALM_TREE" : info.height < 15 ? "FOREST_TREE" : "FOOTHILL_SHRUB";
      props.push({
        id: `${island.islandId}:eco:${i}`,
        islandId: island.islandId,
        kind,
        x: wx,
        y: info.height,
        z: wz,
        scale: +(0.75 + hK * 0.65).toFixed(2),
        collidable: kind !== "FOOTHILL_SHRUB",
      });
    } else if (info.height >= 0.15 && info.height < 2.2 && info.slope < 0.42) {
      if (i % 3 === 0) {
        wildlife.push({
          id: `${island.islandId}:crab:${i}`,
          islandId: island.islandId,
          species: "BEACH_CRAB",
          x: wx,
          y: info.height,
          z: wz,
          homeRadius: 6,
          behaviorProfile: "existing_crab_wander",
        });
      } else {
        props.push({
          id: `${island.islandId}:shell:${i}`,
          islandId: island.islandId,
          kind: i % 2 === 0 ? "BEACH_SHELL" : "SHORE_PEBBLE",
          x: wx,
          y: info.height,
          z: wz,
          scale: +(0.5 + hK * 0.45).toFixed(2),
          collidable: false,
        });
      }
    } else if (info.height >= -4.2 && info.height <= -0.35 && info.coastDistance > -35) {
      props.push({
        id: `${island.islandId}:coral:${i}`,
        islandId: island.islandId,
        kind: "SHALLOW_CORAL",
        x: wx,
        y: info.height,
        z: wz,
        scale: +(0.7 + hK * 0.55).toFixed(2),
        collidable: false,
      });
    }
  }

  return {
    islandId: island.islandId,
    reservedForNpc: island.reservedForNpc,
    npcFacilitiesActive: false, // Strictly false in V3.3; V3.4 activates founded NPC islands
    props,
    wildlife,
  };
}

/**
 * Returns visible horizon & mid/far landmarks within [minDist, maxDist] (default 0..5000m),
 * sharing exact islandId with V3.2 geography and attaching LOD band metadata (no collision/AI in far bands).
 */
export function queryHorizonLandmarks(
  playerX,
  playerZ,
  seed = 133742,
  { minDist = 0, maxDist = 5000, config = WORLD_CONFIG } = {}
) {
  const geo = getCachedWorldGeography(seed, GEOGRAPHY_GENERATOR_VERSION, config);
  const candidates = geo.index.queryBox(playerX, playerZ, maxDist);
  const anchor = { x: playerX, z: playerZ };
  const results = [];

  for (let i = 0; i < candidates.length; i++) {
    const isl = candidates[i];
    const dist = worldDistance(anchor, isl, config);
    if (dist < minDist || dist > maxDist) continue;
    // Beyond 1500m only keep prominent landmarks (L/XL/XXL or peak >= 12m) for low-cost silhouettes
    if (dist > 1500 && isl.tier === "S") continue;
    const band = classifyLodBand(dist);
    if (!band) continue;
    results.push({
      islandId: isl.islandId,
      archetype: isl.archetype,
      tier: isl.tier,
      seaId: isl.seaId,
      x: isl.x,
      z: isl.z,
      rx: isl.rx,
      rz: isl.rz,
      peak: isl.peak,
      rot: isl.rot,
      distanceM: +dist.toFixed(1),
      bandId: band.id,
      hasCollision: band.hasCollision,
      hasAI: band.hasAI,
    });
  }

  results.sort((a, b) => a.distanceM - b.distanceM);
  return results;
}

/**
 * Computes forward-predictive streaming center and lookahead distance for high-speed sailing (48/64/72 m/s).
 */
export function computePredictiveStreamingWindow(playerX, playerZ, forwardX = 0, forwardZ = 0, speedMps = 48) {
  const fLen = Math.hypot(forwardX, forwardZ);
  const nx = fLen > 1e-4 ? forwardX / fLen : 0;
  const nz = fLen > 1e-4 ? forwardZ / fLen : 0;
  const clampedSpeed = Math.max(0, Number(speedMps) || 0);
  const leadM = Math.min(360, Math.max(0, clampedSpeed * 4.2));
  return {
    centerX: wrapCoord(playerX + nx * leadM),
    centerZ: wrapCoord(playerZ + nz * leadM),
    leadM: +leadM.toFixed(1),
    nearRadiusM: 250,
    midRadiusM: 600,
    farRadiusM: 1500,
    horizonRadiusM: 5000,
  };
}

const CARDINAL_VECTORS = Object.freeze({
  N: { dx: 0, dz: -1, label: "北向浅滩与森林" },
  E: { dx: 1, dz: 0, label: "东向冲浪拱门与海峡" },
  S: { dx: 0, dz: 1, label: "南向月牙湾与开阔平原" },
  W: { dx: -1, dz: 0, label: "西向渔业与近海岛链" },
});

/**
 * Simulates a real 5-minute (300s) exploration voyage from Sunlight Island along N/E/S/W
 * at reference speed (48 m/s = 14.4 km) and records discovered landmarks & first-sight distances.
 */
export function sampleCardinalExplorationRoute(direction = "N", seed = 133742, speedMps = 48, durationSec = 300, config = WORLD_CONFIG) {
  const vec = CARDINAL_VECTORS[direction] || CARDINAL_VECTORS.N;
  const origin = config.originIsland;
  const seen = new Map();
  const discoveries = [];
  const stepSec = 5;

  for (let t = 0; t <= durationSec; t += stepSec) {
    const travelM = t * speedMps;
    const px = wrapCoord(origin.x + vec.dx * travelM);
    const pz = wrapCoord(origin.z + vec.dz * travelM);
    const visible = queryHorizonLandmarks(px, pz, seed, { minDist: 0, maxDist: 5000, config });
    for (let i = 0; i < visible.length; i++) {
      const lm = visible[i];
      if (seen.has(lm.islandId)) continue;
      seen.set(lm.islandId, true);
      discoveries.push({
        timeSec: t,
        travelM,
        islandId: lm.islandId,
        archetype: lm.archetype,
        tier: lm.tier,
        seaId: lm.seaId,
        firstVisibleDistanceM: lm.distanceM,
        bandId: lm.bandId,
        reachable: (() => { const rec = getCachedWorldGeography(seed, GEOGRAPHY_GENERATOR_VERSION, config).index.byId.get(lm.islandId); if (!rec) return false; if (sampleTerrainAt(lm.x, lm.z, seed, null, config).isLand) return true; if (rec.buildPlatform && sampleTerrainAt(rec.buildPlatform.x, rec.buildPlatform.z, seed, null, config).isLand) return true; if (rec.landingSpot && sampleTerrainAt(rec.landingSpot.x, rec.landingSpot.z, seed, null, config).isLand) return true; return lm.archetype === "ARCH" || lm.archetype === "ATOLL" || lm.archetype === "STRAIT_ARCHIPELAGO" || lm.archetype === "CRESCENT"; })(),
      });
    }
  }

  return {
    direction,
    label: vec.label,
    speedMps,
    durationSec,
    totalDistanceM: speedMps * durationSec,
    discoveryCount: discoveries.length,
    firstDiscoveryTimeSec: discoveries.length > 0 ? discoveries[0].timeSec : null,
    discoveries: discoveries.slice(0, 12),
  };
}
