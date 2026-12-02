// WORLD-V3.2 — Unified Authoritative Terrain Field (backed by worldGeographyV3.js)
// Single deterministic source of truth for:
//   - 3D continuous heightfield chunks & LOD
//   - True contour coast distance field (land > 0, coast = 0, ocean < 0)
//   - Slope, water depth, landform biomes, stable islandId & landability
//   - 2D M-key Sea Chart (1:1 identical with 3D world)
// Zero DOM / Three.js dependencies; 100% 60km dual-axis torus periodic & WeChat compatible.

import { WORLD_CONFIG, wrapCoord, worldDistance } from "./worldTopology.js";
import { CORAL_SEA_LIMIT } from "../data/vesselData.js";
import {
  ARCHETYPES,
  GEOGRAPHY_GENERATOR_VERSION,
  getCachedWorldGeography,
  sampleTerrainAt,
} from "./worldGeographyV3.js";

export const TERRAIN_BIOMES = Object.freeze({
  OPEN_OCEAN: "OPEN_OCEAN",
  SHALLOW_SHOAL: "SHALLOW_SHOAL",
  CORAL_LAGOON: "CORAL_LAGOON",
  GOLDEN_BEACH: "GOLDEN_BEACH",
  CRESCENT_BAY: "CRESCENT_BAY",
  MANGROVE_COAST: "MANGROVE_COAST",
  COASTAL_PLAIN: "COASTAL_PLAIN",
  MOUNTAIN_RIDGE: "MOUNTAIN_RIDGE",
  SEA_CLIFF: "SEA_CLIFF",
  NATURAL_STRAIT: "NATURAL_STRAIT",
  ARCHIPELAGO: "ARCHIPELAGO",
  VOLCANIC_FJORD: "VOLCANIC_FJORD",
});

export function sampleWorldTerrainHeight(wx, wz, seed = 133742, config = WORLD_CONFIG) {
  return sampleTerrainAt(wx, wz, seed, null, config).height;
}

export function sampleLandMask(wx, wz, seed = 133742, config = WORLD_CONFIG) {
  return sampleTerrainAt(wx, wz, seed, null, config).isLand;
}

export function sampleTerrainSlope(wx, wz, seed = 133742, config = WORLD_CONFIG, step = 4.0) {
  const hx1 = sampleWorldTerrainHeight(wx + step, wz, seed, config);
  const hx0 = sampleWorldTerrainHeight(wx - step, wz, seed, config);
  const hz1 = sampleWorldTerrainHeight(wx, wz + step, seed, config);
  const hz0 = sampleWorldTerrainHeight(wx, wz - step, seed, config);
  const gx = (hx1 - hx0) / (2 * step);
  const gz = (hz1 - hz0) / (2 * step);
  return Math.hypot(gx, gz);
}

export function sampleCoastDistance(wx, wz, seed = 133742, config = WORLD_CONFIG) {
  return sampleTerrainAt(wx, wz, seed, null, config).coastDistance;
}

export function sampleWaterDepth(wx, wz, seed = 133742, config = WORLD_CONFIG) {
  return sampleTerrainAt(wx, wz, seed, null, config).waterDepth;
}

function resolveBiomeFromSample(sample, slope, distFromOrigin) {
  const h = sample.height;
  if (h < -6.0) return TERRAIN_BIOMES.OPEN_OCEAN;
  if (h < 0) {
    if (sample.biomeHint === "CORAL_LAGOON" || (distFromOrigin > 900 && distFromOrigin <= CORAL_SEA_LIMIT)) {
      return TERRAIN_BIOMES.CORAL_LAGOON;
    }
    return TERRAIN_BIOMES.SHALLOW_SHOAL;
  }

  if (sample.biomeHint && TERRAIN_BIOMES[sample.biomeHint]) {
    if (sample.biomeHint === "VOLCANIC_FJORD") return TERRAIN_BIOMES.VOLCANIC_FJORD;
    if (sample.biomeHint === "MANGROVE_COAST" && h < 6.5) return TERRAIN_BIOMES.MANGROVE_COAST;
    if (sample.biomeHint === "CORAL_LAGOON" && h < 5.0) return TERRAIN_BIOMES.CORAL_LAGOON;
    if (sample.biomeHint === "NATURAL_STRAIT" && slope > 0.35) return TERRAIN_BIOMES.NATURAL_STRAIT;
  }

  if (sample.archetype === ARCHETYPES.VOLCANO || sample.archetype === ARCHETYPES.FJORD) {
    return TERRAIN_BIOMES.VOLCANIC_FJORD;
  }
  if (sample.archetype === ARCHETYPES.ATOLL && h < 5.5) {
    return TERRAIN_BIOMES.CORAL_LAGOON;
  }
  if (h >= 18 || (h >= 8 && slope >= 0.72)) return TERRAIN_BIOMES.MOUNTAIN_RIDGE;
  if (slope >= 0.65 && h < 18) return TERRAIN_BIOMES.SEA_CLIFF;
  if (h <= 2.6) return TERRAIN_BIOMES.GOLDEN_BEACH;
  return TERRAIN_BIOMES.COASTAL_PLAIN;
}

export function sampleBiome(wx, wz, seed = 133742, config = WORLD_CONFIG) {
  const x = wrapCoord(Number(wx) || 0);
  const z = wrapCoord(Number(wz) || 0);
  const sample = sampleTerrainAt(x, z, seed, null, config);
  const slope = sampleTerrainSlope(x, z, seed, config);
  const distFromOrigin = worldDistance({ x, z }, config.originIsland, config);
  return resolveBiomeFromSample(sample, slope, distFromOrigin);
}

export function sampleTerrainInfo(wx, wz, seed = 133742, config = WORLD_CONFIG) {
  const x = wrapCoord(Number(wx) || 0);
  const z = wrapCoord(Number(wz) || 0);
  const sample = sampleTerrainAt(x, z, seed, null, config);
  const slope = sampleTerrainSlope(x, z, seed, config);
  const distFromOrigin = worldDistance({ x, z }, config.originIsland, config);
  const biome = resolveBiomeFromSample(sample, slope, distFromOrigin);
  const landable = sample.height >= 0.05 && sample.height <= 8.5 && slope < 0.78;
  return {
    height: sample.height,
    coastDistance: sample.coastDistance,
    slope,
    waterDepth: sample.waterDepth,
    biome,
    landable,
    isLand: sample.isLand,
    islandId: sample.islandId,
    archetype: sample.archetype,
    reservedForNpc: sample.reservedForNpc,
    rosterId: sample.rosterId,
    seaId: sample.seaId,
  };
}

export function getGeographicFeatures(seed = 133742, config = WORLD_CONFIG) {
  const geo = getCachedWorldGeography(seed, GEOGRAPHY_GENERATOR_VERSION, config);
  return geo.islands;
}
