// BATCH_02: PROCEDURAL_WORLD_RUNTIME_V1 — Deterministic Region Rules, Fixed World Anchors,
// Habitat Evaluation (Real Water Depth), and Order-Independent Chunk Generation.

import {
  WORLD_CONFIG,
  wrapPosition,
  worldDistance,
  getChunkGrid,
  canonicalChunkIndex,
  chunkCenterWorld,
  chunkKey,
  staticEntityId,
} from "./worldTopology.js";
import { hash01, periodicFBM, sampleEcology, sampleOceanCurrent } from "./periodicNoise.js";
import { SAFE_ZONES } from "../data/vesselData.js";
import { SEA_MONSTERS } from "../data/seaMonsters.js";

export const REGION_IDS = Object.freeze({
  SUNLIGHT_SHALLOWS: "SUNLIGHT_SHALLOWS",
  EMERALD_CORAL_SEA: "EMERALD_CORAL_SEA",
  STORM_OCEAN: "STORM_OCEAN",
  MOON_ABYSS: "MOON_ABYSS",
});

export const REGION_RULES = Object.freeze({
  SUNLIGHT_SHALLOWS: Object.freeze({
    id: "SUNLIGHT_SHALLOWS",
    tier: 1,
    label: "阳光浅海",
    ecology: "普通浅海生态",
    futureKnowledgeTier: "BASIC",
    depthRangeNormalized: [0.05, 0.30],
    guaranteeBasicFishHabitats: true,
    allowRareDeepSeaKnowledge: false,
  }),
  EMERALD_CORAL_SEA: Object.freeze({
    id: "EMERALD_CORAL_SEA",
    tier: 2,
    label: "翡翠珊瑚海",
    ecology: "珊瑚与丰富自然生态",
    futureKnowledgeTier: "ATTRIBUTE_AND_RELATION",
    depthRangeNormalized: [0.25, 0.55],
    guaranteeBasicFishHabitats: false,
    allowRareDeepSeaKnowledge: false,
  }),
  STORM_OCEAN: Object.freeze({
    id: "STORM_OCEAN",
    tier: 3,
    label: "狂风怒涛洋",
    ecology: "强浪及特色远洋生态",
    futureKnowledgeTier: "BEHAVIOR_PHRASE",
    depthRangeNormalized: [0.50, 0.80],
    guaranteeBasicFishHabitats: false,
    allowRareDeepSeaKnowledge: false,
  }),
  MOON_ABYSS: Object.freeze({
    id: "MOON_ABYSS",
    tier: 4,
    label: "月影无尽渊",
    ecology: "特殊深海及珍稀生物生态",
    futureKnowledgeTier: "RARE_EXPRESSION",
    depthRangeNormalized: [0.75, 1.0],
    guaranteeBasicFishHabitats: false,
    allowRareDeepSeaKnowledge: true,
  }),
});

// Authoritative fixed anchors for the procedural torus world.
// Explicitly places Final Dragon Boss in MOON_ABYSS (never naive modulo of -20000m into shallows!).
export const PROCEDURAL_DRAGON_ANCHOR = Object.freeze({
  id: "dragon_boss_arena",
  kind: "dragon_boss",
  label: "最终恶龙海域",
  x: 0,
  z: -5120,
  exclusionRadius: 560,
  gateRadius: 500,
  regionId: REGION_IDS.MOON_ABYSS,
});

export function getFixedWorldAnchors(config = WORLD_CONFIG) {
  const anchors = [
    {
      id: "harbor_0",
      kind: "origin_island",
      label: "阳光岛",
      x: config.originIsland.x,
      z: config.originIsland.z,
      exclusionRadius: 155,
      regionId: REGION_IDS.SUNLIGHT_SHALLOWS,
    },
    {
      id: "starter_pier",
      kind: "starter_pier",
      label: "初始安全码头",
      x: 0,
      z: -16,
      exclusionRadius: 48,
      regionId: REGION_IDS.SUNLIGHT_SHALLOWS,
    },
    {
      id: "starter_fishing_zone",
      kind: "starter_fishing",
      label: "新手浅海捕鱼区",
      x: 110,
      z: -140,
      exclusionRadius: 72,
      regionId: REGION_IDS.SUNLIGHT_SHALLOWS,
    },
    {
      id: "guardian_monster_reserved",
      kind: "guardian_reserved",
      label: "守岛海怪预留锚点",
      x: -240,
      z: -360,
      exclusionRadius: 90,
      regionId: REGION_IDS.SUNLIGHT_SHALLOWS,
    },
    PROCEDURAL_DRAGON_ANCHOR,
  ];

  // Preserve safe islands inside torus bounds cleanly (never overlapping Sunlight Island)
  for (const sz of SAFE_ZONES) {
    if (!sz || sz.id === "harbor_0") continue;
    // Only map safe zones that fit inside half-torus radius; distant legacy zones (>5200m) are mapped proportionally
    const rawDist = Math.hypot(sz.x - config.originIsland.x, sz.z - config.originIsland.z);
    let ax = sz.x;
    let az = sz.z;
    if (rawDist > config.width * 0.44) {
      const scale = (config.width * 0.36) / rawDist;
      ax = config.originIsland.x + (sz.x - config.originIsland.x) * scale;
      az = config.originIsland.z + (sz.z - config.originIsland.z) * scale;
    }
    const wrapped = wrapPosition({ x: ax, z: az }, {}, config);
    anchors.push({
      id: sz.id,
      kind: "safe_island",
      label: sz.name || sz.id,
      x: wrapped.x,
      z: wrapped.z,
      exclusionRadius: Math.max(68, (sz.radius || 46) + 28),
      regionId: classifyRegion(wrapped.x, wrapped.z, config),
    });
  }

  // Preserve fixed sea monster territories (guaranteed outside Sunlight Island exclusion)
  for (const sm of SEA_MONSTERS) {
    if (!sm?.position) continue;
    const wrapped = wrapPosition({ x: sm.position.x, z: sm.position.z }, {}, config);
    anchors.push({
      id: sm.id,
      kind: "sea_monster",
      label: sm.name || sm.id,
      x: wrapped.x,
      z: wrapped.z,
      exclusionRadius: Math.max(85, (sm.triggerRadius || 40) + 40),
      regionId: classifyRegion(wrapped.x, wrapped.z, config),
    });
  }

  return anchors;
}

/**
 * Classifies canonical (x, z) into one of the four major progression regions
 * by shortest torus distance from Sunlight Island. Noise NEVER overrides region tier!
 */
export function classifyRegion(x, z, config = WORLD_CONFIG) {
  const d = worldDistance({ x, z }, config.originIsland, config);
  const r = config.regionRadii;
  if (d <= r.SUNLIGHT_SHALLOWS) return REGION_IDS.SUNLIGHT_SHALLOWS;
  if (d <= r.EMERALD_CORAL_SEA) return REGION_IDS.EMERALD_CORAL_SEA;
  if (d <= r.STORM_OCEAN) return REGION_IDS.STORM_OCEAN;
  return REGION_IDS.MOON_ABYSS;
}

/**
 * Real normalized ocean depth [0..1] derived from region progression & island proximity,
 * modulated mildly by seabed elevation (never directly assuming elevation === depth).
 */
export function computeRealWaterDepth(x, z, elevation, regionId, anchors = null, config = WORLD_CONFIG) {
  const rule = REGION_RULES[regionId] || REGION_RULES.SUNLIGHT_SHALLOWS;
  const [minD, maxD] = rule.depthRangeNormalized;
  const seabedMod = (1 - Math.max(0, Math.min(1, elevation))) * 0.8 + 0.1;
  let depth = minD + (maxD - minD) * seabedMod;

  if (anchors && anchors.length) {
    for (const a of anchors) {
      if (a.kind !== "origin_island" && a.kind !== "safe_island") continue;
      const d = worldDistance({ x, z }, a, config);
      if (d < a.exclusionRadius * 1.4) {
        const t = Math.max(0, Math.min(1, d / (a.exclusionRadius * 1.4)));
        depth *= 0.25 + 0.75 * t;
      }
    }
  }
  return Math.max(0.02, Math.min(1, depth));
}

export function habitatPreference(value, range) {
  if (!range) return 1;
  const [min, max] = range;
  if (value >= min && value <= max) return 1;
  const distance = value < min ? min - value : value - max;
  return Math.max(0, 1 - distance * 4);
}

export function evaluateHabitat(fishRule, ecology, regionId) {
  if (fishRule?.allowedRegions?.length && !fishRule.allowedRegions.includes(regionId)) {
    return 0;
  }
  const depthVal = typeof ecology.depth === "number" ? ecology.depth : 0.2;
  return (
    habitatPreference(depthVal, fishRule?.preferredDepth) *
    habitatPreference(ecology.temperature, fishRule?.preferredTemperature) *
    habitatPreference(ecology.nutrients, fishRule?.preferredNutrients) *
    habitatPreference(ecology.mystery, fishRule?.preferredMystery)
  );
}

const MIN_ISLAND_SPACING = 220;
const MIN_REEF_SPACING = 34;

/**
 * Deterministic neighbor arbitration for large natural islands:
 * A chunk (cx, cz) spawns a natural island candidate ONLY if its deterministic priority
 * strictly beats all 8 toroidal neighbors, preventing cross-boundary duplicates regardless of load order.
 */
// WORLD TERRAIN V2.0: Continents, islands, bays, and straits are generated by continuous
// heightfield chunks (`worldTerrainField.js`). Retire open-ocean grey boulder spam (`sea_reef`/`strait_cliff`).
const REGION_TERRAIN_DENSITY = Object.freeze({
  [REGION_IDS.SUNLIGHT_SHALLOWS]: Object.freeze({ islandThreshold: 0.995, maxReefs: 0, straitChance: 0.0 }),
  [REGION_IDS.EMERALD_CORAL_SEA]: Object.freeze({ islandThreshold: 0.995, maxReefs: 0, straitChance: 0.0 }),
  [REGION_IDS.STORM_OCEAN]: Object.freeze({ islandThreshold: 0.995, maxReefs: 0, straitChance: 0.0 }),
  [REGION_IDS.MOON_ABYSS]: Object.freeze({ islandThreshold: 0.995, maxReefs: 0, straitChance: 0.0 }),
});

/**
 * Shared 1-to-1 noise surface height for any procedural natural_island.
 * Used identically by BOTH 3D mesh generation and player walkable ground collision.
 */
export function sampleProceduralIslandSurface(island, wx, wz, config = WORLD_CONFIG) {
  if (!island || !island.position) return { valid: false, y: 0 };
  const radius = Math.max(8, Number(island.radius) || 18);
  const dx = wx - island.position.x;
  const dz = wz - island.position.z;
  const dist = Math.hypot(dx, dz);
  const maxWalkR = radius * 0.98;
  if (dist > maxWalkR) return { valid: false, y: 0 };

  const norm = dist / maxWalkR;
  const seed = Number(island.terrainSeed ?? 133742) | 0;
  const relief = periodicFBM(seed, wx * 3.5, wz * 3.5, 64, 2, 9551, config);
  const ridge = (relief - 0.5) * 2.2 * (1 - norm * 0.6);
  const base = 0.55 + Math.pow(Math.max(0, 1 - norm), 1.4) * (2.6 + (island.peakBoost || 0));
  return { valid: true, y: Math.max(0.28, base + ridge), surfaceId: `${island.id}_ground` };
}

function hasNaturalIslandCandidate(worldSeed, cx, cz, config, threshold = 0.90) {
  const grid = getChunkGrid(config);
  const ccx = canonicalChunkIndex(cx, grid.countX);
  const ccz = canonicalChunkIndex(cz, grid.countZ);
  const score = (x, z) => hash01(worldSeed, canonicalChunkIndex(x, grid.countX), canonicalChunkIndex(z, grid.countZ), 9101);
  const myScore = score(ccx, ccz);
  if (myScore < threshold) return false;
  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 1; oz++) {
      if (ox === 0 && oz === 0) continue;
      const nScore = score(ccx + ox, ccz + oz);
      if (nScore > myScore) return false;
      if (nScore === myScore && (ox < 0 || (ox === 0 && oz < 0))) return false;
    }
  }
  return true;
}

/**
 * Generates one canonical chunk deterministically (order-independent).
 * Applies dynamic overrides and removed-entity tombstones without mutating base seed output.
 */
export function generateChunk(worldSeed, cx, cz, options = {}) {
  const config = options.config || WORLD_CONFIG;
  const grid = getChunkGrid(config);
  const ccx = canonicalChunkIndex(cx, grid.countX);
  const ccz = canonicalChunkIndex(cz, grid.countZ);
  const key = chunkKey(ccx, ccz, config);
  const center = chunkCenterWorld(ccx, ccz, config);
  const anchors = options.anchors || getFixedWorldAnchors(config);
  const overrides = options.generatedOverrides || {};
  const removed = options.removedGeneratedEntities || {};

  // Sample coarse 2x2 + center ecology points (5 samples total per chunk)
  const regionId = classifyRegion(center.x, center.z, config);
  const eco = sampleEcology(worldSeed, center.x, center.z, {}, config);
  eco.depth = computeRealWaterDepth(center.x, center.z, eco.elevation, regionId, anchors, config);
  const current = sampleOceanCurrent(worldSeed, center.x, center.z, {}, config);

  const entities = [];
  const half = config.chunkSize * 0.5;

  const hitsAnchor = (pos, extraRadius = 0) => {
    for (const a of anchors) {
      if (worldDistance(pos, a, config) < a.exclusionRadius + extraRadius) return true;
    }
    return false;
  };

  const density = REGION_TERRAIN_DENSITY[regionId] || REGION_TERRAIN_DENSITY[REGION_IDS.SUNLIGHT_SHALLOWS];
  const nearOrigin = worldDistance(center, config.originIsland, config) < 380;

  // 1. Natural procedural island (arbited across 3x3 chunk neighborhood — zero border duplication)
  let spawnedIsland = false;
  if (!nearOrigin && hasNaturalIslandCandidate(worldSeed, ccx, ccz, config, density.islandThreshold) && eco.elevation > 0.48) {
    const ox = (hash01(worldSeed, ccx, ccz, 9102) - 0.5) * config.chunkSize * 0.4;
    const oz = (hash01(worldSeed, ccx, ccz, 9103) - 0.5) * config.chunkSize * 0.4;
    const pos = wrapPosition({ x: center.x + ox, z: center.z + oz }, {}, config);
    const radius = 16 + Math.round(hash01(worldSeed, ccx, ccz, 9104) * 14);
    if (!hitsAnchor(pos, radius + MIN_ISLAND_SPACING * 0.35)) {
      const id = staticEntityId(config.generatorVersion, ccx, ccz, "natural_island", 0);
      if (!removed[id]) {
        const baseEntity = {
          id,
          type: "natural_island",
          chunkKey: key,
          regionId,
          position: { x: pos.x, y: 0, z: pos.z },
          radius,
          terrainSeed: (worldSeed ^ (ccx * 73856093) ^ (ccz * 19349663)) | 0,
          peakBoost: +(hash01(worldSeed, ccx, ccz, 9105) * 2.8).toFixed(2),
          solidCollision: true,
          ecology: { ...eco },
          logicalState: { vegetation: eco.vegetation, minerals: eco.minerals, claimedBy: null },
          behavior: { mode: "STATIC", moduleId: null, trigger: null, activeUntil: null },
        };
        entities.push(overrides[id] ? { ...baseEntity, ...overrides[id], id } : baseEntity);
        spawnedIsland = true;
      }
    }
  }

  // 1B. Navigable Strait Landform (twin rocky headlands flanking a passable water channel)
  const straitRoll = hash01(worldSeed, ccx, ccz, 9301);
  const placedReefs = [];
  if (!nearOrigin && !spawnedIsland && density.straitChance > 0 && straitRoll < density.straitChance && !hitsAnchor(center, 58)) {
    const angle = hash01(worldSeed, ccx, ccz, 9302) * Math.PI;
    const channelHalf = 11 + hash01(worldSeed, ccx, ccz, 9303) * 5; // 22m - 32m wide navigable channel
    const cliffRadius = 11 + hash01(worldSeed, ccx, ccz, 9304) * 6;
    const offset = channelHalf + cliffRadius;
    const nx = Math.cos(angle);
    const nz = Math.sin(angle);
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? -1 : 1;
      const pos = wrapPosition({ x: center.x + nx * offset * sign, z: center.z + nz * offset * sign }, {}, config);
      if (hitsAnchor(pos, cliffRadius + 16)) continue;
      const id = staticEntityId(config.generatorVersion, ccx, ccz, "strait_cliff", side);
      if (removed[id]) continue;
      const cliffH = +(5.5 + hash01(worldSeed, ccx, ccz, 9310 + side) * 6.5).toFixed(2);
      placedReefs.push(pos);
      entities.push({
        id,
        type: "strait_cliff",
        chunkKey: key,
        regionId,
        position: { x: pos.x, y: 0, z: pos.z },
        radius: +cliffRadius.toFixed(2),
        height: cliffH,
        heightClass: "strait",
        channelAngle: +angle.toFixed(3),
        solidCollision: true,
        logicalState: {},
        behavior: { mode: "STATIC", moduleId: null, trigger: null, activeUntil: null },
      });
    }
  }

  // 2. Deterministic reefs & mineral outcrops with varied real-ocean heights (shoal / low / medium / spire)
  const reefCandidates = nearOrigin ? 0 : Math.floor(hash01(worldSeed, ccx, ccz, 9200) * (density.maxReefs + 0.99));
  for (let i = 0; i < reefCandidates; i++) {
    const rx = (hash01(worldSeed, ccx, ccz, 9210 + i * 3) - 0.5) * (config.chunkSize - 24);
    const rz = (hash01(worldSeed, ccx, ccz, 9211 + i * 3) - 0.5) * (config.chunkSize - 24);
    const pos = wrapPosition({ x: center.x + rx, z: center.z + rz }, {}, config);
    const radius = 4.5 + hash01(worldSeed, ccx, ccz, 9212 + i * 3) * 5.5;
    if (hitsAnchor(pos, radius + 14)) continue;
    if (placedReefs.some((p) => worldDistance(pos, p, config) < MIN_REEF_SPACING)) continue;
    placedReefs.push(pos);

    const hRoll = hash01(worldSeed, ccx, ccz, 9230 + i);
    let heightClass = "low";
    let reefHeight = 2.2;
    if (hRoll < 0.28) {
      heightClass = "shoal";
      reefHeight = +(0.9 + hash01(worldSeed, ccx, ccz, 9240 + i) * 0.7).toFixed(2);
    } else if (hRoll < 0.62) {
      heightClass = "low";
      reefHeight = +(1.8 + hash01(worldSeed, ccx, ccz, 9240 + i) * 1.4).toFixed(2);
    } else if (hRoll < 0.88) {
      heightClass = "medium";
      reefHeight = +(3.6 + hash01(worldSeed, ccx, ccz, 9240 + i) * 2.6).toFixed(2);
    } else {
      heightClass = "spire";
      reefHeight = +(7.2 + hash01(worldSeed, ccx, ccz, 9240 + i) * 5.8).toFixed(2);
    }

    const isMineral = eco.minerals > 0.56 && hash01(worldSeed, ccx, ccz, 9250 + i) > 0.45;
    const type = isMineral ? "mineral_reef" : "sea_reef";
    const id = staticEntityId(config.generatorVersion, ccx, ccz, type, i);
    if (removed[id]) continue;
    const baseEntity = {
      id,
      type,
      chunkKey: key,
      regionId,
      position: { x: pos.x, y: 0, z: pos.z },
      radius: +radius.toFixed(2),
      height: reefHeight,
      heightClass,
      solidCollision: true,
      logicalState: isMineral ? { remaining: 6, capacity: 6, harvestedAt: 0 } : {},
      behavior: { mode: "STATIC", moduleId: null, trigger: null, activeUntil: null },
    };
    entities.push(overrides[id] ? { ...baseEntity, ...overrides[id], id } : baseEntity);
  }

  // 3. Guaranteed basic fish habitat marker in Sunlight Shallows chunks
  const hasBasicHabitat = regionId === REGION_IDS.SUNLIGHT_SHALLOWS || eco.nutrients >= 0.45;

  return {
    key,
    cx: ccx,
    cz: ccz,
    generatorVersion: config.generatorVersion,
    worldSeed,
    bounds: {
      centerX: center.x,
      centerZ: center.z,
      halfSize: half,
    },
    regionId,
    ecology: eco,
    current,
    hasBasicHabitat,
    entities,
    generatedAt: options.now || 0,
  };
}
