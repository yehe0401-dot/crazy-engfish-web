// WORLD-V3.2 — Authoritative 60km Torus Geography, 12 Parametric Archetypes,
// 5 Size Tiers (S–XXL), RegionRegistry, Stable IslandRegistry, Periodic Spatial Index,
// True Contour Coast Distance (SDF), Arch Bridge Geometry/Collision, and 20 Reserved NPC Islands.
// Pure deterministic math; zero Three.js / DOM dependencies; 100% WeChat mini-game compatible.

import { WORLD_CONFIG, wrapCoord, worldDistance, worldDelta } from "./worldTopology.js";
import { periodicFBM, periodicGradientNoise, hash01 } from "./periodicNoise.js";
import {
  SAFE_ZONES,
  SHALLOWS_LIMIT,
  CORAL_SEA_LIMIT,
  STORM_SEA_LIMIT,
  MAX_TORUS_RADIUS,
} from "../data/vesselData.js";
import { FIXED_REEFS, STARTER_REEF } from "../data/reefFishing.js";
import { SEA_MONSTERS } from "../data/seaMonsters.js";
import { SEA_MONSTER_PATROL_CONFIG } from "../systems/seaMonsterPatrol.js";

export const GEOGRAPHY_GENERATOR_VERSION = 3;

export const ARCHETYPES = Object.freeze({
  CRESCENT: "CRESCENT",
  ATOLL: "ATOLL",
  TWIN_PEAKS: "TWIN_PEAKS",
  ARCH: "ARCH",
  TERRACED: "TERRACED",
  FOREST: "FOREST",
  PLAIN: "PLAIN",
  PENINSULA: "PENINSULA",
  STRAIT_ARCHIPELAGO: "STRAIT_ARCHIPELAGO",
  FJORD: "FJORD",
  VOLCANO: "VOLCANO",
  SANDBAR_CHAIN: "SANDBAR_CHAIN",
});

export const ALL_ARCHETYPES = Object.freeze(Object.values(ARCHETYPES));

export const ISLAND_TIERS = Object.freeze({
  S: Object.freeze({ id: "S", minSpan: 10, maxSpan: 50, label: "礁石/沙洲" }),
  M: Object.freeze({ id: "M", minSpan: 50, maxSpan: 200, label: "小型游玩/私人岛" }),
  L: Object.freeze({ id: "L", minSpan: 200, maxSpan: 600, label: "主题生活岛" }),
  XL: Object.freeze({ id: "XL", minSpan: 600, maxSpan: 2000, label: "大陆型岛" }),
  XXL: Object.freeze({ id: "XXL", minSpan: 2000, maxSpan: 5000, label: "多岛群/海峡" }),
});

export const SEA_PROFILES = Object.freeze([
  { id: "shallow_cove", index: 1, minR: 380, maxR: SHALLOWS_LIMIT, regionTarget: 7 },
  { id: "coral_reef", index: 2, minR: SHALLOWS_LIMIT, maxR: CORAL_SEA_LIMIT, regionTarget: 40 },
  { id: "storm_sea", index: 3, minR: CORAL_SEA_LIMIT, maxR: STORM_SEA_LIMIT, regionTarget: 10 },
  { id: "ancient_abyss", index: 4, minR: STORM_SEA_LIMIT, maxR: MAX_TORUS_RADIUS - 1200, regionTarget: 7 },
]);

// Exact 20-island baseline roster from 08_NPC_ISLAND_ROSTER.csv (9 / 8 / 2 / 1 across 4 seas)
export const NPC_ISLAND_ROSTER = Object.freeze([
  { scheduledFoundDay: 1, rosterId: "NPC_SLOT_01", seaId: "shallow_cove", templateId: "FISHERY", displayNameZh: "渔业岛", matureWorldDay: 20, archetype: ARCHETYPES.CRESCENT, tier: "L" },
  { scheduledFoundDay: 2, rosterId: "NPC_SLOT_02", seaId: "shallow_cove", templateId: "PLANT", displayNameZh: "植物岛", matureWorldDay: 21, archetype: ARCHETYPES.FOREST, tier: "L" },
  { scheduledFoundDay: 3, rosterId: "NPC_SLOT_03", seaId: "shallow_cove", templateId: "CAT", displayNameZh: "猫咪岛", matureWorldDay: 22, archetype: ARCHETYPES.PLAIN, tier: "L" },
  { scheduledFoundDay: 4, rosterId: "NPC_SLOT_04", seaId: "shallow_cove", templateId: "DOG", displayNameZh: "小狗岛", matureWorldDay: 23, archetype: ARCHETYPES.PLAIN, tier: "L" },
  { scheduledFoundDay: 5, rosterId: "NPC_SLOT_05", seaId: "shallow_cove", templateId: "PLAY", displayNameZh: "冲浪游乐岛", matureWorldDay: 24, archetype: ARCHETYPES.ARCH, tier: "L" },
  { scheduledFoundDay: 6, rosterId: "NPC_SLOT_06", seaId: "shallow_cove", templateId: "BUTTERFLY", displayNameZh: "蝴蝶岛", matureWorldDay: 25, archetype: ARCHETYPES.TERRACED, tier: "L" },
  { scheduledFoundDay: 7, rosterId: "NPC_SLOT_07", seaId: "shallow_cove", templateId: "MUSIC", displayNameZh: "音乐岛", matureWorldDay: 26, archetype: ARCHETYPES.ATOLL, tier: "L" },
  { scheduledFoundDay: 8, rosterId: "NPC_SLOT_08", seaId: "shallow_cove", templateId: "FAIRY", displayNameZh: "童话岛", matureWorldDay: 27, archetype: ARCHETYPES.TWIN_PEAKS, tier: "L" },
  { scheduledFoundDay: 9, rosterId: "NPC_SLOT_09", seaId: "shallow_cove", templateId: "HARBOR", displayNameZh: "近海港口岛", matureWorldDay: 28, archetype: ARCHETYPES.CRESCENT, tier: "L" },
  { scheduledFoundDay: 10, rosterId: "NPC_SLOT_10", seaId: "coral_reef", templateId: "FISHERY", displayNameZh: "珊瑚渔业岛", matureWorldDay: 29, archetype: ARCHETYPES.ATOLL, tier: "L" },
  { scheduledFoundDay: 11, rosterId: "NPC_SLOT_11", seaId: "coral_reef", templateId: "PLANT", displayNameZh: "翡翠植物岛", matureWorldDay: 30, archetype: ARCHETYPES.FOREST, tier: "L" },
  { scheduledFoundDay: 12, rosterId: "NPC_SLOT_12", seaId: "coral_reef", templateId: "CAT", displayNameZh: "珊瑚猫咪岛", matureWorldDay: 31, archetype: ARCHETYPES.CRESCENT, tier: "L" },
  { scheduledFoundDay: 13, rosterId: "NPC_SLOT_13", seaId: "coral_reef", templateId: "DINOSAUR", displayNameZh: "恐龙岛", matureWorldDay: 32, archetype: ARCHETYPES.TWIN_PEAKS, tier: "L" },
  { scheduledFoundDay: 14, rosterId: "NPC_SLOT_14", seaId: "coral_reef", templateId: "PLAY", displayNameZh: "海峡游乐岛", matureWorldDay: 33, archetype: ARCHETYPES.ARCH, tier: "L" },
  { scheduledFoundDay: 15, rosterId: "NPC_SLOT_15", seaId: "coral_reef", templateId: "BUTTERFLY", displayNameZh: "翡翠蝴蝶岛", matureWorldDay: 34, archetype: ARCHETYPES.TERRACED, tier: "L" },
  { scheduledFoundDay: 16, rosterId: "NPC_SLOT_16", seaId: "coral_reef", templateId: "FAIRY", displayNameZh: "远洋童话岛", matureWorldDay: 35, archetype: ARCHETYPES.PENINSULA, tier: "L" },
  { scheduledFoundDay: 17, rosterId: "NPC_SLOT_17", seaId: "coral_reef", templateId: "HARBOR", displayNameZh: "珊瑚港口岛", matureWorldDay: 36, archetype: ARCHETYPES.CRESCENT, tier: "L" },
  { scheduledFoundDay: 18, rosterId: "NPC_SLOT_18", seaId: "storm_sea", templateId: "EXPLORATION", displayNameZh: "峡湾探险岛", matureWorldDay: 37, archetype: ARCHETYPES.FJORD, tier: "L" },
  { scheduledFoundDay: 19, rosterId: "NPC_SLOT_19", seaId: "storm_sea", templateId: "HARBOR", displayNameZh: "风暴避风港", matureWorldDay: 38, archetype: ARCHETYPES.CRESCENT, tier: "L" },
  { scheduledFoundDay: 20, rosterId: "NPC_SLOT_20", seaId: "ancient_abyss", templateId: "EXPLORATION", displayNameZh: "月光探险岛", matureWorldDay: 39, archetype: ARCHETYPES.VOLCANO, tier: "L" },
]);

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function buildProtectionZones() {
  const zones = [];
  for (const sz of SAFE_ZONES || []) {
    const iz = sz.z + (sz.islandOffsetZ ?? -25);
    zones.push({ x: sz.x, z: iz, clearR: (sz.islandR || 15) + 95, fadeR: 95 });
    zones.push({ x: sz.x, z: sz.z, clearR: (sz.radius || 46) + 65, fadeR: 75 });
  }
  if (STARTER_REEF) {
    zones.push({ x: STARTER_REEF.x, z: STARTER_REEF.z, clearR: 42, fadeR: 45 });
  }
  for (const rf of FIXED_REEFS || []) {
    zones.push({ x: rf.x, z: rf.z, clearR: 32, fadeR: 36 });
  }
  for (const m of SEA_MONSTERS || []) {
    if (m?.position) {
      zones.push({ x: m.position.x, z: m.position.z, clearR: (m.territoryRadius || 64) + 50, fadeR: 55 });
    }
    const patrol = SEA_MONSTER_PATROL_CONFIG?.[m.id];
    for (const wp of patrol?.waypoints || []) {
      zones.push({ x: wp.x, z: wp.z, clearR: 65, fadeR: 50 });
    }
  }
  return zones;
}

export const PROTECTION_ZONES = Object.freeze(buildProtectionZones());

export function getProtectionFactor(wx, wz, config = WORLD_CONFIG) {
  let mask = 1.0;
  for (let i = 0; i < PROTECTION_ZONES.length; i++) {
    const pz = PROTECTION_ZONES[i];
    const d = worldDistance({ x: wx, z: wz }, pz, config);
    if (d < pz.clearR) return 0.0;
    if (d < pz.clearR + pz.fadeR) {
      const m = smoothstep(pz.clearR, pz.clearR + pz.fadeR, d);
      if (m < mask) mask = m;
    }
  }
  return mask;
}

function overlapsProtection(x, z, margin, config = WORLD_CONFIG) {
  for (let i = 0; i < PROTECTION_ZONES.length; i++) {
    const pz = PROTECTION_ZONES[i];
    if (worldDistance({ x, z }, pz, config) < pz.clearR + margin) return true;
  }
  return false;
}

export function classifySeaByDistance(dist) {
  if (dist < SHALLOWS_LIMIT) return "shallow_cove";
  if (dist < CORAL_SEA_LIMIT) return "coral_reef";
  if (dist < STORM_SEA_LIMIT) return "storm_sea";
  return "ancient_abyss";
}

function seaIndexOf(seaId) {
  if (seaId === "shallow_cove") return 1;
  if (seaId === "coral_reef") return 2;
  if (seaId === "storm_sea") return 3;
  return 4;
}

export function buildWorldDescriptor(
  seed = 133742,
  generatorVersion = GEOGRAPHY_GENERATOR_VERSION,
  oceanProfile = null,
  config = WORLD_CONFIG
) {
  const profile = oceanProfile || {
    shallowsLimit: SHALLOWS_LIMIT,
    coralSeaLimit: CORAL_SEA_LIMIT,
    stormSeaLimit: STORM_SEA_LIMIT,
    maxTorusRadius: MAX_TORUS_RADIUS,
    origin: config.originIsland,
  };
  return Object.freeze({
    seed: seed | 0,
    generatorVersion,
    config,
    oceanProfile: profile,
    protectionZones: PROTECTION_ZONES,
  });
}

// Handcrafted cardinal starter landmarks around Sunlight Island (380m - 4800m) so
// V3.2 & V3.3 guarantee rich, non-overlapping 4-direction exploration without touching legacy harbors.
const STARTER_CARDINAL_SPECS = Object.freeze([
  // West: Shallow golden beach / fishery direction (preserves WT2-03 beach landing near -680, 320)
  { id: "isl_v3_starter_w_atoll", x: -680, z: 320, rx: 145, rz: 112, rot: 0.4, peak: 11, archetype: ARCHETYPES.CRESCENT, tier: "L", seaId: "shallow_cove", biomeHint: "GOLDEN_BEACH", cardinal: "W" },
  // East: Surf arch & coral strait
  { id: "isl_v3_starter_e_arch", x: 740, z: -260, rx: 138, rz: 102, rot: -0.45, peak: 14, archetype: ARCHETYPES.ARCH, tier: "L", seaId: "shallow_cove", biomeHint: "CORAL_LAGOON", cardinal: "E" },
  // North: Shallow forest & animal habitat
  { id: "isl_v3_starter_n_forest", x: 360, z: -1420, rx: 165, rz: 130, rot: 0.2, peak: 18, archetype: ARCHETYPES.FOREST, tier: "L", seaId: "shallow_cove", biomeHint: "COASTAL_PLAIN", cardinal: "N" },
  // South: Crescent bay & buildable plain
  { id: "isl_v3_starter_s_bay", x: -180, z: 1120, rx: 175, rz: 145, rot: 1.05, peak: 16, archetype: ARCHETYPES.CRESCENT, tier: "L", seaId: "shallow_cove", biomeHint: "CRESCENT_BAY", cardinal: "S" },
  // Close S-tier reef/sandbar stepping stones for 5-15s golden 5 min discoveries
  { id: "isl_v3_starter_s_sandbar", x: 380, z: 340, rx: 22, rz: 16, rot: 0.3, peak: 2.2, archetype: ARCHETYPES.SANDBAR_CHAIN, tier: "S", seaId: "shallow_cove", biomeHint: "GOLDEN_BEACH", cardinal: "SE" },
  { id: "isl_v3_starter_n_mangrove", x: -640, z: -520, rx: 72, rz: 58, rot: -0.6, peak: 9, archetype: ARCHETYPES.TERRACED, tier: "M", seaId: "shallow_cove", biomeHint: "MANGROVE_COAST", cardinal: "NW" },
  // Mid-shallows coral lagoon & strait
  { id: "isl_v3_shallows_lagoon_se", x: 1480, z: 1280, rx: 240, rz: 215, rot: -0.3, peak: 16, archetype: ARCHETYPES.ATOLL, tier: "L", seaId: "shallow_cove", biomeHint: "CORAL_LAGOON", cardinal: "SE" },
  { id: "isl_v3_shallows_archipelago_ne", x: 1350, z: -980, rx: 245, rz: 190, rot: 0.5, peak: 22, archetype: ARCHETYPES.TERRACED, tier: "L", seaId: "shallow_cove", biomeHint: "COASTAL_PLAIN", cardinal: "NE" },
  { id: "isl_v3_shallows_strait_ne", x: 2450, z: -1550, rx: 280, rz: 210, rot: 0.35, peak: 24, archetype: ARCHETYPES.STRAIT_ARCHIPELAGO, tier: "L", seaId: "shallow_cove", biomeHint: "NATURAL_STRAIT", cardinal: "NE" },
  { id: "isl_v3_shallows_ridge_nw", x: -2450, z: -1850, rx: 420, rz: 310, rot: -0.45, peak: 48, archetype: ARCHETYPES.PENINSULA, tier: "XL", seaId: "shallow_cove", biomeHint: "MOUNTAIN_RIDGE", cardinal: "NW" },
]);

export function planRegions(world) {
  const { seed, config } = world;
  const regions = [];
  const origin = config.originIsland;

  for (const sea of SEA_PROFILES) {
    const count = sea.regionTarget;
    for (let i = 0; i < count; i++) {
      const hA = hash01(seed, sea.index * 100 + i, 17, 901);
      const hR = hash01(seed, sea.index * 100 + i, 29, 902);
      const hSpan = hash01(seed, sea.index * 100 + i, 43, 903);
      let angle = ((i + 0.15 + hA * 0.7) / count) * Math.PI * 2 + sea.index * 0.41;
      let dist = sea.minR + 350 + ((i % 3 + 0.2 + hR * 0.65) / 3.05) * Math.max(400, sea.maxR - sea.minR - 700);
      if (sea.id === "ancient_abyss") {
        // V3.1R: Moonlit Abyss begins at 24000m (~49.7% of 60km torus); place regions across deep diagonals & outer rim
        const quad = (i % 4) * (Math.PI * 0.5) + Math.PI * 0.25;
        angle = quad + (hA - 0.5) * 0.52;
        dist = STORM_SEA_LIMIT + 1400 + hR * 12400;
      }
      const x = wrapCoord(origin.x + Math.cos(angle) * dist);
      const z = wrapCoord(origin.z + Math.sin(angle) * dist);
      const span = 2000 + Math.round(hSpan * 3600); // 2km–5.6km region span
      const actualSea = classifySeaByDistance(worldDistance({ x, z }, origin, config));
      regions.push({
        regionId: `reg_v3_${sea.id}_${String(i + 1).padStart(2, "0")}`,
        seaId: actualSea,
        seaIndex: seaIndexOf(actualSea),
        x,
        z,
        radius: span * 0.5,
        span,
        archetypeBias: ALL_ARCHETYPES[(sea.index * 5 + i) % ALL_ARCHETYPES.length],
      });
    }
  }
  return regions;
}

function tierForRadius(rx, rz) {
  const span = Math.max(rx, rz) * 2;
  if (span <= 50) return "S";
  if (span <= 200) return "M";
  if (span <= 600) return "L";
  if (span <= 2000) return "XL";
  return "XXL";
}

function makeIslandRecord(opts, config = WORLD_CONFIG) {
  const rx = Math.max(8, opts.rx);
  const rz = Math.max(8, opts.rz);
  const rot = opts.rot ?? 0;
  const maxR = Math.max(rx, rz);
  const x = wrapCoord(opts.x);
  const z = wrapCoord(opts.z);
  const distFromOrigin = worldDistance({ x, z }, config.originIsland, config);
  const seaId = opts.seaId || classifySeaByDistance(distFromOrigin);

  // Compute guaranteed landing spot on outer beach edge aligned with archetype opening
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  let localLandX = rx * 0.88;
  let localLandZ = 0;
  if (opts.archetype === ARCHETYPES.CRESCENT || opts.archetype === ARCHETYPES.ATOLL) {
    localLandX = rx * 0.45;
    localLandZ = rz * 0.12;
  } else if (opts.archetype === ARCHETYPES.STRAIT_ARCHIPELAGO) {
    localLandX = 0;
    localLandZ = rz * 0.48;
  }
  const landingSpot = {
    x: wrapCoord(x + localLandX * c - localLandZ * s),
    z: wrapCoord(z + localLandX * s + localLandZ * c),
  };

  // Arch islands have an explicit navigable 3D rock bridge + pass-through tunnel
  let archTunnel = null;
  if (opts.archetype === ARCHETYPES.ARCH) {
    const spanW = Math.max(26, Math.min(48, rx * 0.34));
    const pillarOffset = spanW * 0.62;
    archTunnel = {
      centerX: x,
      centerZ: z,
      rot,
      clearWidth: spanW,
      clearHeight: 16,
      bridgeThickness: 4.5,
      pillarRadius: Math.max(8, rx * 0.12),
      leftPillar: {
        x: wrapCoord(x - pillarOffset * c),
        z: wrapCoord(z - pillarOffset * s),
      },
      rightPillar: {
        x: wrapCoord(x + pillarOffset * c),
        z: wrapCoord(z + pillarOffset * s),
      },
    };
  }

  return {
    islandId: opts.islandId,
    regionId: opts.regionId || "reg_v3_core",
    seaId,
    seaIndex: seaIndexOf(seaId),
    archetype: opts.archetype,
    tier: opts.tier || tierForRadius(rx, rz),
    x,
    z,
    rx,
    rz,
    rot,
    peak: opts.peak ?? 18,
    boundRadius: maxR * 1.48,
    biomeHint: opts.biomeHint || null,
    cardinal: opts.cardinal || null,
    landable: opts.landable !== false,
    reservedForNpc: Boolean(opts.reservedForNpc),
    claimableByPlayer: !opts.reservedForNpc && opts.landable !== false && maxR >= 24,
    rosterId: opts.rosterId || null,
    templateId: opts.templateId || null,
    displayNameZh: opts.displayNameZh || null,
    scheduledFoundDay: opts.scheduledFoundDay ?? null,
    matureWorldDay: opts.matureWorldDay ?? null,
    landingSpot,
    buildPlatform: {
      x: wrapCoord(x - rx * 0.12 * c),
      z: wrapCoord(z - rx * 0.12 * s),
      radius: Math.max(12, Math.min(85, Math.min(rx, rz) * 0.36)),
    },
    archTunnel,
  };
}

function canPlaceIsland(candidateX, candidateZ, boundR, placed, config) {
  if (overlapsProtection(candidateX, candidateZ, boundR + 40, config)) return false;
  for (let i = 0; i < placed.length; i++) {
    const other = placed[i];
    const minSep = boundR + other.boundRadius + 55;
    if (worldDistance({ x: candidateX, z: candidateZ }, other, config) < minSep) {
      return false;
    }
  }
  return true;
}

export function planIslands(regions, world) {
  const { seed, config } = world;
  const origin = config.originIsland;
  const islands = [];

  // 1. Deterministic starter cardinal landmarks around Sunlight Island
  for (const spec of STARTER_CARDINAL_SPECS) {
    islands.push(makeIslandRecord({
      islandId: spec.id,
      regionId: "reg_v3_starter",
      ...spec,
    }, config));
  }

  // 2. Reserve all 20 NPC islands deterministically in their assigned seas (9 / 8 / 2 / 1)
  const seaBands = {
    shallow_cove: { minR: 1350, maxR: SHALLOWS_LIMIT - 280 },
    coral_reef: { minR: SHALLOWS_LIMIT + 700, maxR: CORAL_SEA_LIMIT - 800 },
    storm_sea: { minR: CORAL_SEA_LIMIT + 700, maxR: STORM_SEA_LIMIT - 600 },
    ancient_abyss: { minR: STORM_SEA_LIMIT + 1400, maxR: MAX_TORUS_RADIUS - 3200 },
  };
  const seaCounters = { shallow_cove: 0, coral_reef: 0, storm_sea: 0, ancient_abyss: 0 };
  const seaTotals = { shallow_cove: 9, coral_reef: 8, storm_sea: 2, ancient_abyss: 1 };

  for (let i = 0; i < NPC_ISLAND_ROSTER.length; i++) {
    const slot = NPC_ISLAND_ROSTER[i];
    const band = seaBands[slot.seaId];
    const idxInSea = seaCounters[slot.seaId]++;
    const totalInSea = seaTotals[slot.seaId];
    const rx = 145 + Math.round(hash01(seed, i, 11, 301) * 75); // L-tier: 290–440m span
    const rz = 125 + Math.round(hash01(seed, i, 19, 302) * 65);
    const rot = (hash01(seed, i, 23, 303) - 0.5) * Math.PI * 2;
    const peak = slot.seaId === "ancient_abyss" ? 68 : slot.seaId === "storm_sea" ? 44 : 18 + Math.round(hash01(seed, i, 31, 304) * 14);
    const boundR = Math.max(rx, rz) * 1.48;

    let chosenX = 0;
    let chosenZ = 0;
    let placedOk = false;
    for (let attempt = 0; attempt < 48; attempt++) {
      const angJitter = (hash01(seed, i * 64 + attempt, 37, 305) - 0.5) * 0.55;
      const angle = ((idxInSea + 0.5) / totalInSea) * Math.PI * 2 + angJitter + (slot.scheduledFoundDay * 0.13);
      const rFrac = clamp(0.18 + hash01(seed, i * 64 + attempt, 41, 306) * 0.72, 0.08, 0.94);
      const dist = band.minR + rFrac * (band.maxR - band.minR);
      const cx = wrapCoord(origin.x + Math.cos(angle) * dist);
      const cz = wrapCoord(origin.z + Math.sin(angle) * dist);
      if (classifySeaByDistance(worldDistance({ x: cx, z: cz }, origin, config)) !== slot.seaId) continue;
      if (canPlaceIsland(cx, cz, boundR, islands, config)) {
        chosenX = cx;
        chosenZ = cz;
        placedOk = true;
        break;
      }
    }
    if (!placedOk) {
      const angle = ((idxInSea + 0.5) / totalInSea) * Math.PI * 2;
      const dist = (band.minR + band.maxR) * 0.5;
      chosenX = wrapCoord(origin.x + Math.cos(angle) * dist);
      chosenZ = wrapCoord(origin.z + Math.sin(angle) * dist);
    }

    islands.push(makeIslandRecord({
      islandId: `isl_v3_npc_${String(slot.scheduledFoundDay).padStart(2, "0")}`,
      regionId: `reg_v3_npc_${slot.seaId}`,
      seaId: slot.seaId,
      archetype: slot.archetype,
      tier: slot.tier,
      x: chosenX,
      z: chosenZ,
      rx,
      rz,
      rot,
      peak,
      reservedForNpc: true,
      rosterId: slot.rosterId,
      templateId: slot.templateId,
      displayNameZh: slot.displayNameZh,
      scheduledFoundDay: slot.scheduledFoundDay,
      matureWorldDay: slot.matureWorldDay,
      biomeHint: slot.archetype === ARCHETYPES.VOLCANO ? "VOLCANIC_FJORD" : slot.archetype === ARCHETYPES.ATOLL ? "CORAL_LAGOON" : null,
    }, config));
  }

  // 4. WORLD-V3.1R: 8-Direction 30-Second Exploration Corridor Islands (0..CORAL_SEA_LIMIT)
  // Guarantees a real, varied B/C-tier island/arch/bay/atoll every ~1240m (<= 1440m = 30s @ 48 m/s)
  // offset laterally (+/-220..280m) so the central sailing corridor stays 100% navigable!
  const CORRIDOR_ARCHETYPES = [
    ARCHETYPES.CRESCENT,
    ARCHETYPES.ARCH,
    ARCHETYPES.ATOLL,
    ARCHETYPES.TWIN_PEAKS,
    ARCHETYPES.TERRACED,
    ARCHETYPES.FOREST,
    ARCHETYPES.PLAIN,
    ARCHETYPES.PENINSULA,
    ARCHETYPES.STRAIT_ARCHIPELAGO,
  ];
  const DIR_ANGLES = [
    ["N", -Math.PI / 2],
    ["NE", -Math.PI / 4],
    ["E", 0],
    ["SE", Math.PI / 4],
    ["S", Math.PI / 2],
    ["SW", (3 * Math.PI) / 4],
    ["W", Math.PI],
    ["NW", -(3 * Math.PI) / 4],
  ];

  for (let dIdx = 0; dIdx < DIR_ANGLES.length; dIdx++) {
    const [dirId, ang] = DIR_ANGLES[dIdx];
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    let stepIdx = 0;
    for (let dist = 920; dist <= CORAL_SEA_LIMIT - 120; dist += 1120) {
      stepIdx++;
      const rayX = wrapCoord(origin.x + cosA * dist);
      const rayZ = wrapCoord(origin.z + sinA * dist);
      // Skip if an existing B/C-tier island (M/L/XL/XXL) is already within 520m of this corridor waypoint
      let alreadyCovered = false;
      for (let k = 0; k < islands.length; k++) {
        const ex = islands[k];
        if (ex.tier === "S") continue;
        if (worldDistance({ x: rayX, z: rayZ }, ex, config) <= 520) {
          alreadyCovered = true;
          break;
        }
      }
      if (alreadyCovered) continue;

      const h1 = hash01(seed, dIdx * 100 + stepIdx, 71, 801);
      const h2 = hash01(seed, dIdx * 100 + stepIdx, 73, 802);
      const h3 = hash01(seed, dIdx * 100 + stepIdx, 79, 803);
      const archetype = CORRIDOR_ARCHETYPES[(dIdx * 3 + stepIdx) % CORRIDOR_ARCHETYPES.length];
      const isMajor = stepIdx % 4 === 0;
      let rx = isMajor ? 165 + Math.round(h1 * 85) : 78 + Math.round(h1 * 56);
      let rz = isMajor ? 135 + Math.round(h2 * 65) : 64 + Math.round(h2 * 44);
      let tier = isMajor ? "L" : "M";
      const boundR = Math.max(rx, rz) * 1.48;
      const peak = +(isMajor ? 22 + h3 * 22 : 11 + h3 * 12).toFixed(1);
      const rot = (h2 - 0.5) * Math.PI * 2;
      const sideSign = stepIdx % 2 === 0 ? 1 : -1;

      // Try alternating lateral offsets (210..390m) so main sailing lane stays clear while remaining <520m from route
      const candidates = [
        { lat: sideSign * (rx + 125), rX: rx, rZ: rz, t: tier },
        { lat: -sideSign * (rx + 125), rX: rx, rZ: rz, t: tier },
        { lat: sideSign * (rx + 210), rX: rx, rZ: rz, t: tier },
        { lat: -sideSign * (rx + 210), rX: rx, rZ: rz, t: tier },
        { lat: sideSign * 195, rX: 56, rZ: 46, t: "M" },
        { lat: -sideSign * 195, rX: 56, rZ: 46, t: "M" },
      ];
      for (let o = 0; o < candidates.length; o++) {
        const cand = candidates[o];
        const cBound = Math.max(cand.rX, cand.rZ) * 1.48;
        const cx = wrapCoord(rayX - sinA * cand.lat);
        const cz = wrapCoord(rayZ + cosA * cand.lat);
        if (!canPlaceIsland(cx, cz, cBound, islands, config)) continue;
        rx = cand.rX;
        rz = cand.rZ;
        tier = cand.t;
        islands.push(makeIslandRecord({
          islandId: `isl_v31r_${dirId.toLowerCase()}_${String(stepIdx).padStart(2, "0")}`,
          regionId: `reg_v31r_corridor_${dirId.toLowerCase()}`,
          archetype,
          tier,
          x: cx,
          z: cz,
          rx,
          rz,
          rot,
          peak,
          cardinal: dirId,
          biomeHint: archetype === ARCHETYPES.ATOLL
            ? "CORAL_LAGOON"
            : archetype === ARCHETYPES.CRESCENT
              ? "CRESCENT_BAY"
              : archetype === ARCHETYPES.STRAIT_ARCHIPELAGO
                ? "NATURAL_STRAIT"
                : null,
        }, config));
        break;
      }
    }
  }

  // 3. Populate geographic regions with S, M, L, XL, and XXL (multi-island archipelago cluster) landforms
  let seq = 0;
  for (let rIdx = 0; rIdx < regions.length; rIdx++) {
    const reg = regions[rIdx];
    const isXXLCluster = (reg.seaId === "coral_reef" && rIdx % 9 === 0) || (reg.seaId === "storm_sea" && rIdx % 4 === 0);
    const isXLContinent = !isXXLCluster && ((reg.seaId === "coral_reef" && rIdx % 5 === 1) || (reg.seaId === "storm_sea" && rIdx % 3 === 1));
    const subCount = isXXLCluster ? 4 : reg.seaId === "ancient_abyss" ? 1 : 2 + (rIdx % 2);

    for (let s = 0; s < subCount; s++) {
      seq++;
      const h1 = hash01(seed, seq, 53, 601);
      const h2 = hash01(seed, seq, 59, 602);
      const h3 = hash01(seed, seq, 61, 603);
      const h4 = hash01(seed, seq, 67, 604);

      let archetype = ALL_ARCHETYPES[(rIdx + s * 3) % ALL_ARCHETYPES.length];
      if (reg.seaId === "ancient_abyss" && s === 0) {
        archetype = rIdx % 2 === 0 ? ARCHETYPES.VOLCANO : ARCHETYPES.FJORD;
      } else if (isXLContinent && s === 0) {
        archetype = rIdx % 2 === 0 ? ARCHETYPES.PENINSULA : ARCHETYPES.FJORD;
      } else if (isXXLCluster && s === 0) {
        archetype = ARCHETYPES.STRAIT_ARCHIPELAGO;
      }

      let rx;
      let rz;
      let tier;
      if (isXXLCluster && s === 0) {
        // XXL cluster anchor is a multi-island strait archipelago spanning >2000m across its member islands
        rx = 1120 + Math.round(h1 * 240);
        rz = 780 + Math.round(h2 * 180);
        tier = "XXL";
      } else if (isXLContinent && s === 0) {
        rx = 420 + Math.round(h1 * 320); // 840–1480m XL landmass
        rz = 310 + Math.round(h2 * 240);
        tier = "XL";
      } else if (s === subCount - 1 && h3 < 0.45) {
        rx = 11 + Math.round(h1 * 12); // S-tier 22–46m reef/sandbar
        rz = 9 + Math.round(h2 * 10);
        tier = "S";
        if (h4 < 0.5) archetype = ARCHETYPES.SANDBAR_CHAIN;
      } else if (h3 < 0.72) {
        rx = 34 + Math.round(h1 * 56); // M-tier 68–180m
        rz = 28 + Math.round(h2 * 48);
        tier = "M";
      } else {
        rx = 115 + Math.round(h1 * 145); // L-tier 230–520m
        rz = 95 + Math.round(h2 * 120);
        tier = "L";
      }

      const peakBase = reg.seaId === "ancient_abyss" ? 88 : reg.seaId === "storm_sea" ? 64 : tier === "S" ? 2.8 : tier === "M" ? 12 : tier === "XL" ? 46 : 24;
      const peak = +(peakBase * (0.75 + h4 * 0.55)).toFixed(1);
      const rot = (h1 - 0.5) * Math.PI * 2;
      const boundR = Math.max(rx, rz) * 1.48;

      const offsetAng = (s / Math.max(1, subCount)) * Math.PI * 2 + h2 * 1.1;
      const offsetDist = s === 0 ? 0 : Math.min(reg.radius * 0.78, boundR + 280 + h3 * 520);
      const cx = wrapCoord(reg.x + Math.cos(offsetAng) * offsetDist);
      const cz = wrapCoord(reg.z + Math.sin(offsetAng) * offsetDist);

      if (!canPlaceIsland(cx, cz, boundR, islands, config)) continue;

      islands.push(makeIslandRecord({
        islandId: `isl_v3_${reg.seaId}_${String(seq).padStart(3, "0")}`,
        regionId: reg.regionId,
        archetype,
        tier,
        x: cx,
        z: cz,
        rx,
        rz,
        rot,
        peak,
        landable: tier !== "S" || archetype === ARCHETYPES.SANDBAR_CHAIN,
        biomeHint: archetype === ARCHETYPES.VOLCANO || archetype === ARCHETYPES.FJORD
          ? "VOLCANIC_FJORD"
          : archetype === ARCHETYPES.ATOLL
            ? "CORAL_LAGOON"
            : archetype === ARCHETYPES.CRESCENT
              ? "CRESCENT_BAY"
              : null,
      }, config));
    }
  }

  return islands;
}

const SPATIAL_CELL_SIZE = 1000; // 60x60 periodic grid over 60km torus
const SPATIAL_GRID_N = 60;

function cellIdx(coord) {
  const shifted = ((coord + WORLD_CONFIG.width * 0.5) % WORLD_CONFIG.width + WORLD_CONFIG.width) % WORLD_CONFIG.width;
  return Math.floor(shifted / SPATIAL_CELL_SIZE) % SPATIAL_GRID_N;
}

export function buildPeriodicSpatialIndex(islands, config = WORLD_CONFIG) {
  const cells = new Map();
  const byId = new Map();
  const npcIslands = [];

  for (let i = 0; i < islands.length; i++) {
    const isl = islands[i];
    byId.set(isl.islandId, isl);
    if (isl.reservedForNpc) npcIslands.push(isl);
    const pad = isl.boundRadius + 160;
    const spanCells = Math.ceil(pad / SPATIAL_CELL_SIZE);
    const cx0 = cellIdx(isl.x);
    const cz0 = cellIdx(isl.z);
    for (let dx = -spanCells; dx <= spanCells; dx++) {
      for (let dz = -spanCells; dz <= spanCells; dz++) {
        const gx = ((cx0 + dx) % SPATIAL_GRID_N + SPATIAL_GRID_N) % SPATIAL_GRID_N;
        const gz = ((cz0 + dz) % SPATIAL_GRID_N + SPATIAL_GRID_N) % SPATIAL_GRID_N;
        const key = gx * SPATIAL_GRID_N + gz;
        let bucket = cells.get(key);
        if (!bucket) {
          bucket = [];
          cells.set(key, bucket);
        }
        bucket.push(isl);
      }
    }
  }

  return {
    config,
    islands,
    npcIslands,
    byId,
    cells,
    queryPoint(wx, wz) {
      const gx = cellIdx(wx);
      const gz = cellIdx(wz);
      return cells.get(gx * SPATIAL_GRID_N + gz) || EMPTY_LIST;
    },
    queryBox(cx, cz, halfSpan) {
      const spanCells = Math.ceil((halfSpan + 125) / SPATIAL_CELL_SIZE);
      const gx0 = cellIdx(cx);
      const gz0 = cellIdx(cz);
      const seen = new Set();
      const out = [];
      for (let dx = -spanCells; dx <= spanCells; dx++) {
        for (let dz = -spanCells; dz <= spanCells; dz++) {
          const gx = ((gx0 + dx) % SPATIAL_GRID_N + SPATIAL_GRID_N) % SPATIAL_GRID_N;
          const gz = ((gz0 + dz) % SPATIAL_GRID_N + SPATIAL_GRID_N) % SPATIAL_GRID_N;
          const bucket = cells.get(gx * SPATIAL_GRID_N + gz);
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const isl = bucket[i];
            if (seen.has(isl.islandId)) continue;
            seen.add(isl.islandId);
            if (worldDistance({ x: cx, z: cz }, isl, config) <= isl.boundRadius + halfSpan) {
              out.push(isl);
            }
          }
        }
      }
      return out;
    },
  };
}

const EMPTY_LIST = Object.freeze([]);
const GEO_CACHE = new Map();

export function getCachedWorldGeography(seed = 133742, generatorVersion = GEOGRAPHY_GENERATOR_VERSION, config = WORLD_CONFIG) {
  const key = `${seed | 0}:${generatorVersion}`;
  let entry = GEO_CACHE.get(key);
  if (entry) return entry;
  const world = buildWorldDescriptor(seed, generatorVersion, null, config);
  const regions = planRegions(world);
  const islands = planIslands(regions, world);
  const index = buildPeriodicSpatialIndex(islands, config);
  entry = { world, regions, islands, index };
  if (GEO_CACHE.size > 6) {
    const firstKey = GEO_CACHE.keys().next().value;
    GEO_CACHE.delete(firstKey);
  }
  GEO_CACHE.set(key, entry);
  return entry;
}

// Analytical signed contour distance (in meters: >0 land, =0 coastline, <0 ocean) + normalized height profile
function evaluateArchetypeField(isl, wx, wz, warpX, warpZ) {
  const dx0 = worldDelta(isl.x, wx);
  const dz0 = worldDelta(isl.z, wz);
  // Attenuate domain warp proportionally to island size so small islands keep clean silhouettes
  const warpScale = clamp(Math.min(isl.rx, isl.rz) / 220, 0.12, 1.0);
  const dx = dx0 + warpX * warpScale;
  const dz = dz0 + warpZ * warpScale;
  const c = Math.cos(isl.rot);
  const s = Math.sin(isl.rot);
  const lx = dx * c + dz * s;
  const lz = -dx * s + dz * c;
  const nx = lx / isl.rx;
  const nz = lz / isl.rz;
  const r = Math.hypot(nx, nz);
  const scaleM = Math.sqrt(isl.rx * isl.rz);

  if (r > 1.75) return null;

  let sdfNorm = 1.0 - r; // positive inside
  let peakProfile = Math.pow(clamp(sdfNorm, 0, 1), 1.25);

  switch (isl.archetype) {
    case ARCHETYPES.CRESCENT: {
      const outer = 1.02 - r;
      const bay = 0.56 - Math.hypot(nx - 0.44, nz);
      sdfNorm = Math.min(outer, -bay);
      peakProfile = Math.pow(clamp(sdfNorm / 0.72, 0, 1), 1.2);
      break;
    }
    case ARCHETYPES.ATOLL: {
      const ring = 0.26 - Math.abs(r - 0.72);
      // Navigable lagoon entrance channel on +X side
      const inChannel = nx > 0.1 && Math.abs(nz) < 0.24;
      sdfNorm = inChannel ? Math.min(ring, -(0.24 - Math.abs(nz))) : ring;
      peakProfile = Math.pow(clamp(sdfNorm / 0.26, 0, 1), 0.95) * 0.68;
      break;
    }
    case ARCHETYPES.TWIN_PEAKS: {
      const p1 = 0.72 - Math.hypot(nx + 0.36, nz * 1.15);
      const p2 = 0.72 - Math.hypot(nx - 0.36, nz * 1.15);
      const saddle = 0.48 - Math.hypot(nx * 0.95, nz * 1.35);
      sdfNorm = Math.max(p1, p2, saddle);
      const peakA = Math.pow(clamp(p1 / 0.72, 0, 1), 1.35);
      const peakB = Math.pow(clamp(p2 / 0.72, 0, 1), 1.35);
      peakProfile = Math.max(peakA, peakB, clamp(saddle / 0.48, 0, 1) * 0.32);
      break;
    }
    case ARCHETYPES.ARCH: {
      // Two flanking headland pillars with a navigable sea channel between them;
      // the overhead rock arch span is built as a real 3D bridge mesh in ProceduralTerrainRenderer.
      const channelHalf = 0.24;
      const pLeft = 0.56 - Math.hypot(nx + 0.56, nz * 1.1);
      const pRight = 0.56 - Math.hypot(nx - 0.56, nz * 1.1);
      sdfNorm = Math.max(pLeft, pRight);
      if (Math.abs(nx) < channelHalf && Math.abs(nz) < 0.85) {
        sdfNorm = Math.min(sdfNorm, -(channelHalf - Math.abs(nx)));
      }
      peakProfile = Math.pow(clamp(sdfNorm / 0.56, 0, 1), 1.15);
      break;
    }
    case ARCHETYPES.TERRACED: {
      sdfNorm = 1.04 - r;
      const raw = clamp(sdfNorm / 1.04, 0, 1);
      // 3 smooth natural terraces connected by gentle ramps
      const stepped = Math.floor(raw * 3) / 3 + smoothstep(0.18, 0.82, (raw * 3) % 1) / 3;
      peakProfile = stepped;
      break;
    }
    case ARCHETYPES.FOREST: {
      const lobe = 1.0 + 0.09 * Math.sin(Math.atan2(nz, nx) * 3 + 0.5);
      sdfNorm = lobe - r;
      // Gentle rolling interior with central glade
      const glade = 1 - 0.22 * Math.exp(-(r * r) / 0.08);
      peakProfile = Math.pow(clamp(sdfNorm / lobe, 0, 1), 0.9) * glade;
      break;
    }
    case ARCHETYPES.PLAIN: {
      const lobe = 1.03 + 0.07 * Math.cos(Math.atan2(nz, nx) * 4);
      sdfNorm = lobe - r;
      // Wide flat buildable plateau
      peakProfile = smoothstep(0, 0.35, clamp(sdfNorm, 0, 1)) * 0.38;
      break;
    }
    case ARCHETYPES.PENINSULA: {
      const body = 0.92 - Math.hypot((nx + 0.22) * 0.9, nz * 1.15);
      const cape = 0.42 - Math.hypot((nx - 0.58) * 0.95, (nz - 0.14) * 1.65);
      sdfNorm = Math.max(body, cape);
      peakProfile = Math.pow(clamp(sdfNorm / 0.92, 0, 1), 1.2);
      break;
    }
    case ARCHETYPES.STRAIT_ARCHIPELAGO: {
      // Navigable central strait channel >= 36m+ wide separating twin elongated islands
      const straitHalf = 0.22;
      const lobeA = 0.62 - Math.hypot(nx * 0.85, (nz - 0.56) / 0.55);
      const lobeB = 0.62 - Math.hypot(nx * 0.85, (nz + 0.56) / 0.55);
      sdfNorm = Math.max(lobeA, lobeB);
      if (Math.abs(nz) < straitHalf) {
        sdfNorm = Math.min(sdfNorm, -(straitHalf - Math.abs(nz)));
      }
      peakProfile = Math.pow(clamp(sdfNorm / 0.62, 0, 1), 1.15);
      break;
    }
    case ARCHETYPES.FJORD: {
      const base = 1.05 - r;
      const finger = Math.sin(nx * 8.5 + nz * 1.8) * 0.5 + 0.5;
      const fjordCut = nz > -0.1 ? smoothstep(0.52, 0.92, finger) * 0.68 : 0;
      sdfNorm = base - fjordCut;
      peakProfile = Math.pow(clamp(sdfNorm / 0.9, 0, 1), 1.15);
      break;
    }
    case ARCHETYPES.VOLCANO: {
      sdfNorm = 1.0 - r;
      const cone = Math.pow(clamp(sdfNorm, 0, 1), 1.3);
      const crater = r < 0.24 ? (0.24 - r) * 2.2 : 0;
      peakProfile = Math.max(0.08, cone - crater * 0.55);
      break;
    }
    case ARCHETYPES.SANDBAR_CHAIN: {
      const s1 = 0.34 - Math.hypot((nx + 0.52) * 1.1, nz * 1.9);
      const s2 = 0.36 - Math.hypot(nx * 1.1, (nz - 0.08) * 1.9);
      const s3 = 0.32 - Math.hypot((nx - 0.52) * 1.1, (nz + 0.06) * 1.9);
      sdfNorm = Math.max(s1, s2, s3);
      peakProfile = clamp(sdfNorm / 0.36, 0, 1) * 0.45;
      break;
    }
    default:
      break;
  }

  return {
    coastDistM: sdfNorm * scaleM,
    sdfNorm,
    peakProfile,
  };
}

export function sampleTerrainAt(wx, wz, worldOrSeed = 133742, explicitIndex = null, config = WORLD_CONFIG) {
  const x = wrapCoord(Number(wx) || 0);
  const z = wrapCoord(Number(wz) || 0);
  const seed = typeof worldOrSeed === "number" ? worldOrSeed : (worldOrSeed?.seed ?? 133742);
  const geo = explicitIndex ? { index: explicitIndex } : getCachedWorldGeography(seed, GEOGRAPHY_GENERATOR_VERSION, config);
  const index = geo.index;

  const prot = getProtectionFactor(x, z, config);
  const distFromOrigin = worldDistance({ x, z }, config.originIsland, config);

  // Smooth continuous abyssal floor (no artificial vertical wall jumps across sea boundaries)
  const smoothSeabed = -10
    - 12 * smoothstep(2200, 12000, distFromOrigin)
    - 22 * smoothstep(20000, 27500, distFromOrigin)
    - 34 * smoothstep(27500, 36000, distFromOrigin);

  const warpX = periodicGradientNoise(seed, x, z, 32, 32, 811, config) * 42
    + periodicGradientNoise(seed, x, z, 112, 112, 812, config) * 11;
  const warpZ = periodicGradientNoise(seed, x, z, 32, 32, 821, config) * 42
    + periodicGradientNoise(seed, x, z, 112, 112, 822, config) * 11;
  const detailFbm = periodicFBM(seed, x, z, 128, 2, 404, config);

  const candidates = index.queryPoint(x, z);
  let bestIsland = null;
  let bestCoastDist = -400;
  let bestPeak = 0;

  for (let i = 0; i < candidates.length; i++) {
    const isl = candidates[i];
    if (worldDistance({ x, z }, isl, config) > isl.boundRadius + 90) continue;
    const ev = evaluateArchetypeField(isl, x, z, warpX, warpZ);
    if (!ev) continue;
    if (ev.coastDistM > bestCoastDist) {
      bestCoastDist = ev.coastDistM;
      bestIsland = isl;
      bestPeak = ev.peakProfile * isl.peak;
    }
  }

  let height;
  if (!bestIsland || prot <= 0.001) {
    height = smoothSeabed + (detailFbm - 0.5) * 2.2;
    bestCoastDist = Math.min(bestCoastDist, -18);
  } else if (bestCoastDist <= -45) {
    // Smooth transition from continental shelf (-8m) down to deep seabed
    const deepT = smoothstep(-45, -160, bestCoastDist);
    height = -8 * (1 - deepT) + smoothSeabed * deepT + (detailFbm - 0.5) * 1.4;
  } else if (bestCoastDist < 0) {
    // Gentle continental shelf (-8m -> 0m) so shoreline blends seamlessly with water
    const shelfT = smoothstep(-45, 0, bestCoastDist);
    height = -8 * (1 - shelfT) + (detailFbm - 0.5) * 0.45 * (1 - shelfT);
  } else {
    // On land: beach rise + archetype elevation + subtle surface detail
    const beachRise = smoothstep(0, 14, bestCoastDist) * 1.85 + 0.15;
    const micro = (detailFbm - 0.5) * (bestIsland.archetype === ARCHETYPES.PLAIN ? 0.35 : 1.15);
    height = beachRise + bestPeak + micro;
    if (prot < 1.0) {
      height = smoothSeabed * (1 - prot) + height * prot;
    }
  }

  const isLand = height > 0;
  const waterDepth = isLand ? 0 : -height;
  return {
    height,
    coastDistance: clamp(bestCoastDist, -400, 400),
    waterDepth,
    isLand,
    islandId: bestIsland && bestCoastDist > -18 ? bestIsland.islandId : null,
    archetype: bestIsland && bestCoastDist > -18 ? bestIsland.archetype : null,
    biomeHint: bestIsland && bestCoastDist > -18 ? bestIsland.biomeHint : null,
    reservedForNpc: Boolean(bestIsland && bestCoastDist > -18 && bestIsland.reservedForNpc),
    rosterId: bestIsland && bestCoastDist > -18 ? bestIsland.rosterId : null,
    seaId: classifySeaByDistance(distFromOrigin),
  };
}

export function chunkOverlapsAnyIsland(cx, cz, seed = 133742, config = WORLD_CONFIG) {
  const geo = getCachedWorldGeography(seed, GEOGRAPHY_GENERATOR_VERSION, config);
  const gridX = ((cx % config.chunksX) + config.chunksX) % config.chunksX;
  const gridZ = ((cz % config.chunksZ) + config.chunksZ) % config.chunksZ;
  const centerX = wrapCoord((gridX + 0.5) * config.chunkSize - config.width * 0.5);
  const centerZ = wrapCoord((gridZ + 0.5) * config.chunkSize - config.height * 0.5);
  const hits = geo.index.queryBox(centerX, centerZ, config.chunkSize * 0.85);
  return hits.length > 0;
}

export function getArchIslandsNear(wx, wz, radius = 260, seed = 133742, config = WORLD_CONFIG) {
  const geo = getCachedWorldGeography(seed, GEOGRAPHY_GENERATOR_VERSION, config);
  const hits = geo.index.queryBox(wx, wz, radius);
  const arches = [];
  for (let i = 0; i < hits.length; i++) {
    if (hits[i].archTunnel) arches.push(hits[i]);
  }
  return arches;
}

export function sampleArchPillarObstacles(wx, wz, radius = 160, seed = 133742, config = WORLD_CONFIG) {
  const arches = getArchIslandsNear(wx, wz, radius, seed, config);
  const obstacles = [];
  for (let i = 0; i < arches.length; i++) {
    const t = arches[i].archTunnel;
    obstacles.push(
      { x: t.leftPillar.x, z: t.leftPillar.z, radius: t.pillarRadius, height: t.clearHeight + t.bridgeThickness, label: "拱门左岩柱" },
      { x: t.rightPillar.x, z: t.rightPillar.z, radius: t.pillarRadius, height: t.clearHeight + t.bridgeThickness, label: "拱门右岩柱" }
    );
  }
  return obstacles;
}
