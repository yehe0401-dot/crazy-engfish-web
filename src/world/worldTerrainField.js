// WORLD TERRAIN V2.0 — Controlled Procedural Ocean World Generation
// Single authoritative deterministic source of truth for:
//   - 3D continuous heightfield chunks & LOD
//   - Coast distance field (land > 0, coast = 0, ocean < 0)
//   - Slope, water depth, 10 natural landform biomes & landability
//   - 2D M-key Sea Chart (1:1 identical with 3D world)
// Zero DOM / Three.js dependencies; 100% 60km dual-axis torus periodic & WeChat compatible.

import { WORLD_CONFIG, wrapCoord, worldDistance, worldDelta } from "./worldTopology.js";
import { periodicFBM, periodicGradientNoise } from "./periodicNoise.js";
import { SAFE_ZONES, CORAL_SEA_LIMIT, STORM_SEA_LIMIT } from "../data/vesselData.js";
import { FIXED_REEFS, STARTER_REEF } from "../data/reefFishing.js";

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

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Authoritative geographic skeleton anchors placed across all 4 sea zones
// Each macro-feature is domain-warped and torus-wrapped so coastlines, bays, straits & continents feel organic.
const GEOGRAPHIC_FEATURES = Object.freeze([
  // Zone 1: Sunlight Shallows (5-10% land, safely outside 260m starter bay)
  { id: "shallows_west_atoll", kind: "beach_isle", x: -680, z: 320, rx: 145, rz: 110, rot: 0.4, peak: 11, sea: 1 },
  { id: "shallows_east_cay", kind: "beach_isle", x: 740, z: -260, rx: 130, rz: 95, rot: -0.5, peak: 9, sea: 1 },

  // Zone 2: Emerald Coral Sea (15-25% land — archipelagos, lagoons, crescent bays, mangrove coasts, straits)
  { id: "coral_archipelago_ne", kind: "archipelago", x: 1350, z: -980, rx: 360, rz: 240, rot: 0.55, peak: 26, sea: 2 },
  { id: "coral_lagoon_se", kind: "lagoon", x: 1180, z: 1220, rx: 290, rz: 260, rot: -0.3, peak: 16, sea: 2 },
  { id: "coral_crescent_w", kind: "crescent_bay", x: -1480, z: 220, rx: 320, rz: 280, rot: 1.1, peak: 28, sea: 2 },
  { id: "coral_mangrove_sw", kind: "mangrove_isle", x: -1120, z: 1320, rx: 270, rz: 210, rot: -0.7, peak: 14, sea: 2 },
  { id: "coral_strait_n", kind: "strait_pair", x: 120, z: -1750, rx: 340, rz: 240, rot: 0.25, peak: 32, sea: 2 },

  // Zone 3: Gale Storm Ocean (12-20% land — large continents, tall sea cliffs, mountain ridges, fjords, wide straits)
  { id: "storm_continent_nw", kind: "continent", x: -2450, z: -1850, rx: 680, rz: 460, rot: -0.45, peak: 82, sea: 3 },
  { id: "storm_continent_se", kind: "continent", x: 2550, z: 1750, rx: 720, rz: 490, rot: 0.65, peak: 94, sea: 3 },
  { id: "storm_fjord_s", kind: "fjord_land", x: -420, z: 2920, rx: 560, rz: 360, rot: 0.15, peak: 76, sea: 3 },
  { id: "storm_cliff_e", kind: "strait_pair", x: 2980, z: -620, rx: 460, rz: 340, rot: 1.25, peak: 58, sea: 3 },

  // Zone 4: Moonlit Abyss (2-8% land — isolated volcanic islands & deep-sea cliff sanctuaries)
  { id: "abyss_volcano_n", kind: "volcano", x: -1650, z: -5200, rx: 240, rz: 220, rot: 0.3, peak: 118, sea: 4 },
  { id: "abyss_volcano_e", kind: "volcano", x: 5800, z: -2100, rx: 220, rz: 195, rot: -0.8, peak: 105, sea: 4 },
  { id: "abyss_fjord_sw", kind: "fjord_land", x: -6400, z: 4800, rx: 290, rz: 240, rot: 0.7, peak: 88, sea: 4 },
  { id: "abyss_far_rim", kind: "volcano", x: 14500, z: -12000, rx: 310, rz: 270, rot: 0.2, peak: 128, sea: 4 },
  { id: "abyss_antipode", kind: "archipelago", x: -18500, z: 16000, rx: 340, rz: 260, rot: -0.4, peak: 62, sea: 4 },
]);

// Build fast static protection anchors (Sunlight Island, Safe Zones, Fixed Fishing Reefs)
const PROTECTION_ZONES = [];
for (const sz of SAFE_ZONES) {
  const iz = sz.z + (sz.islandOffsetZ ?? -25);
  PROTECTION_ZONES.push({ x: sz.x, z: iz, clearR: (sz.islandR || 15) + 85, fadeR: 95 });
  PROTECTION_ZONES.push({ x: sz.x, z: sz.z, clearR: (sz.radius || 46) + 55, fadeR: 75 });
}
if (STARTER_REEF) {
  PROTECTION_ZONES.push({ x: STARTER_REEF.x, z: STARTER_REEF.z, clearR: 38, fadeR: 45 });
}
for (const rf of FIXED_REEFS || []) {
  PROTECTION_ZONES.push({ x: rf.x, z: rf.z, clearR: 28, fadeR: 36 });
}

function getProtectionFactor(wx, wz) {
  let mask = 1.0;
  for (let i = 0; i < PROTECTION_ZONES.length; i++) {
    const pz = PROTECTION_ZONES[i];
    const d = worldDistance({ x: wx, z: wz }, pz);
    if (d < pz.clearR) return 0.0;
    if (d < pz.clearR + pz.fadeR) {
      const m = smoothstep(pz.clearR, pz.clearR + pz.fadeR, d);
      if (m < mask) mask = m;
    }
  }
  return mask;
}

function evaluateFeatureShape(feat, wx, wz, warpX, warpZ) {
  const dx0 = worldDelta(feat.x, wx) + warpX;
  const dz0 = worldDelta(feat.z, wz) + warpZ;
  const c = Math.cos(feat.rot);
  const s = Math.sin(feat.rot);
  const lx = dx0 * c + dz0 * s;
  const lz = -dx0 * s + dz0 * c;
  const nx = lx / feat.rx;
  const nz = lz / feat.rz;
  const r = Math.hypot(nx, nz);

  if (r > 1.75) return { landWeight: 0, heightBias: 0, tag: null };

  if (feat.kind === "lagoon") {
    const ringDist = Math.abs(r - 0.68);
    const channelCut = smoothstep(0.18, 0.42, Math.abs(nz)) + (nx < 0 ? 1 : 0);
    const w = clamp(1 - ringDist / 0.32, 0, 1) * clamp(channelCut, 0, 1);
    return { landWeight: w * 0.92, heightBias: w * feat.peak, tag: TERRAIN_BIOMES.CORAL_LAGOON };
  }

  if (feat.kind === "crescent_bay") {
    const base = clamp(1 - r / 1.08, 0, 1);
    const bayCut = clamp(1 - Math.hypot(nx - 0.42, nz) / 0.56, 0, 1);
    const w = clamp(base - bayCut * 1.15, 0, 1);
    return { landWeight: w, heightBias: w * feat.peak, tag: TERRAIN_BIOMES.CRESCENT_BAY };
  }

  if (feat.kind === "strait_pair") {
    const gapHalf = 0.24;
    const lobeDist = Math.abs(nz) - gapHalf;
    if (lobeDist <= 0 || Math.abs(nx) > 1.2) return { landWeight: 0, heightBias: 0, tag: TERRAIN_BIOMES.NATURAL_STRAIT };
    const w = clamp(1 - Math.hypot(nx * 0.85, (lobeDist - 0.42) / 0.55), 0, 1);
    return { landWeight: w, heightBias: w * feat.peak, tag: TERRAIN_BIOMES.NATURAL_STRAIT };
  }

  if (feat.kind === "fjord_land") {
    const base = clamp(1 - r / 1.1, 0, 1);
    const fjordWave = Math.sin(nx * 9.5 + nz * 2.1) * 0.5 + 0.5;
    const cut = nz > -0.15 ? smoothstep(0.55, 0.92, fjordWave) * 0.72 : 0;
    const w = clamp(base - cut, 0, 1);
    return { landWeight: w, heightBias: w * feat.peak, tag: TERRAIN_BIOMES.VOLCANIC_FJORD };
  }

  if (feat.kind === "archipelago") {
    const base = clamp(1 - r / 1.18, 0, 1);
    const cluster = Math.sin(nx * 5.2) * Math.cos(nz * 5.2);
    const w = clamp(base * (0.58 + cluster * 0.52), 0, 1);
    return { landWeight: w, heightBias: w * feat.peak, tag: TERRAIN_BIOMES.ARCHIPELAGO };
  }

  if (feat.kind === "volcano") {
    const base = clamp(1 - r / 1.0, 0, 1);
    const crater = r < 0.22 ? (0.22 - r) * 1.8 : 0;
    const w = clamp(base - crater * 0.45, 0, 1);
    return { landWeight: w, heightBias: Math.pow(w, 1.35) * feat.peak, tag: TERRAIN_BIOMES.VOLCANIC_FJORD };
  }

  if (feat.kind === "mangrove_isle") {
    const w = clamp(1 - r / 1.08, 0, 1);
    return { landWeight: w * 0.88, heightBias: Math.pow(w, 0.9) * feat.peak, tag: TERRAIN_BIOMES.MANGROVE_COAST };
  }

  const w = clamp(1 - Math.pow(r / 1.05, 1.45), 0, 1);
  return {
    landWeight: w,
    heightBias: Math.pow(w, 1.25) * feat.peak,
    tag: feat.kind === "continent" ? TERRAIN_BIOMES.MOUNTAIN_RIDGE : TERRAIN_BIOMES.GOLDEN_BEACH,
  };
}

export function sampleWorldTerrainHeight(wx, wz, seed = 133742, config = WORLD_CONFIG) {
  const x = wrapCoord(Number(wx) || 0);
  const z = wrapCoord(Number(wz) || 0);

  const warpX = periodicGradientNoise(seed, x, z, 28, 28, 811, config) * 135
    + periodicGradientNoise(seed, x, z, 96, 96, 812, config) * 32;
  const warpZ = periodicGradientNoise(seed, x, z, 28, 28, 821, config) * 135
    + periodicGradientNoise(seed, x, z, 96, 96, 822, config) * 32;

  const distFromOrigin = worldDistance({ x, z }, config.originIsland, config);
  const prot = getProtectionFactor(x, z);

  let seabed = -12;
  if (distFromOrigin > STORM_SEA_LIMIT) seabed = -78;
  else if (distFromOrigin > CORAL_SEA_LIMIT) seabed = -38;
  else if (distFromOrigin > 950) seabed = -18;

  let maxWeight = 0;
  let peakBoost = 0;
  for (let i = 0; i < GEOGRAPHIC_FEATURES.length; i++) {
    const res = evaluateFeatureShape(GEOGRAPHIC_FEATURES[i], x, z, warpX, warpZ);
    if (res.landWeight > maxWeight) {
      maxWeight = res.landWeight;
      peakBoost = res.heightBias;
    }
  }

  const macroFbm = periodicFBM(seed, x + warpX * 0.4, z + warpZ * 0.4, 24, 3, 101, config);
  const detailFbm = periodicFBM(seed, x, z, 128, 2, 404, config);
  const ridgeRaw = 1 - Math.abs(periodicGradientNoise(seed, x + warpX * 0.25, z + warpZ * 0.25, 64, 64, 505, config));
  const ridge = Math.pow(clamp(ridgeRaw, 0, 1), 2.1);

  let bgMask = 0;
  if (distFromOrigin > 420 && distFromOrigin <= CORAL_SEA_LIMIT) {
    bgMask = smoothstep(0.67, 0.85, macroFbm) * 0.72;
  } else if (distFromOrigin > CORAL_SEA_LIMIT && distFromOrigin <= STORM_SEA_LIMIT) {
    bgMask = smoothstep(0.69, 0.88, macroFbm) * 0.85;
  } else if (distFromOrigin > STORM_SEA_LIMIT) {
    bgMask = smoothstep(0.77, 0.92, macroFbm) * 0.78;
  }

  const combinedLand = Math.max(maxWeight, bgMask) * prot;
  if (combinedLand <= 0.005) {
    return seabed + (detailFbm - 0.5) * 4.0;
  }

  const coastT = smoothstep(0.22, 0.48, combinedLand);
  const inlandT = smoothstep(0.45, 0.88, combinedLand);
  const shoreHeight = seabed * (1 - coastT) + (detailFbm * 2.6 + 0.35) * coastT;
  const mountainHeight = peakBoost * inlandT + ridge * 26 * inlandT * (distFromOrigin > CORAL_SEA_LIMIT ? 1.35 : 0.45);
  const rawHeight = shoreHeight + mountainHeight;

  if (prot < 1.0) {
    return seabed * (1 - prot) + rawHeight * prot;
  }
  return rawHeight;
}

export function sampleLandMask(wx, wz, seed = 133742, config = WORLD_CONFIG) {
  return sampleWorldTerrainHeight(wx, wz, seed, config) > 0;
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
  const h = sampleWorldTerrainHeight(wx, wz, seed, config);
  const slope = Math.max(0.08, sampleTerrainSlope(wx, wz, seed, config, 8.0));
  return clamp(h / slope, -400, 400);
}

export function sampleWaterDepth(wx, wz, seed = 133742, config = WORLD_CONFIG) {
  const h = sampleWorldTerrainHeight(wx, wz, seed, config);
  return h >= 0 ? 0 : -h;
}

export function sampleBiome(wx, wz, seed = 133742, config = WORLD_CONFIG) {
  const x = wrapCoord(Number(wx) || 0);
  const z = wrapCoord(Number(wz) || 0);
  const h = sampleWorldTerrainHeight(x, z, seed, config);
  const slope = sampleTerrainSlope(x, z, seed, config);
  const distFromOrigin = worldDistance({ x, z }, config.originIsland, config);

  if (h < -6.0) return TERRAIN_BIOMES.OPEN_OCEAN;
  if (h < 0) {
    if (distFromOrigin > 900 && distFromOrigin <= CORAL_SEA_LIMIT) return TERRAIN_BIOMES.CORAL_LAGOON;
    return TERRAIN_BIOMES.SHALLOW_SHOAL;
  }

  for (let i = 0; i < GEOGRAPHIC_FEATURES.length; i++) {
    const f = GEOGRAPHIC_FEATURES[i];
    if (worldDistance({ x, z }, f, config) <= Math.max(f.rx, f.rz) * 1.25) {
      if (f.kind === "volcano") return TERRAIN_BIOMES.VOLCANIC_FJORD;
      if (f.kind === "mangrove_isle" && h < 4.5) return TERRAIN_BIOMES.MANGROVE_COAST;
      if (f.kind === "lagoon" && h < 4.0) return TERRAIN_BIOMES.CORAL_LAGOON;
      if (f.kind === "strait_pair" && slope > 0.45) return TERRAIN_BIOMES.NATURAL_STRAIT;
    }
  }

  if (h >= 18 || (h >= 8 && slope >= 0.72)) return TERRAIN_BIOMES.MOUNTAIN_RIDGE;
  if (slope >= 0.65 && h < 18) return TERRAIN_BIOMES.SEA_CLIFF;
  if (h <= 2.6) return TERRAIN_BIOMES.GOLDEN_BEACH;
  return TERRAIN_BIOMES.COASTAL_PLAIN;
}

export function sampleTerrainInfo(wx, wz, seed = 133742, config = WORLD_CONFIG) {
  const height = sampleWorldTerrainHeight(wx, wz, seed, config);
  const slope = sampleTerrainSlope(wx, wz, seed, config);
  const coastDistance = clamp(height / Math.max(0.08, slope), -400, 400);
  const waterDepth = height >= 0 ? 0 : -height;
  const biome = sampleBiome(wx, wz, seed, config);
  const landable = height >= 0.05 && height <= 8.0 && slope < 0.75;
  return {
    height,
    coastDistance,
    slope,
    waterDepth,
    biome,
    landable,
    isLand: height > 0,
  };
}

export function getGeographicFeatures() {
  return GEOGRAPHIC_FEATURES;
}
