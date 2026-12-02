// WORLD-V3.5 — Independent 20-Day NPC Theme Island Growth, Cat Island Population Curve (12->200),
// 11 Theme Templates, Autonomous Animal Behavior State Machine, Distance-Tiered LOD Scheduler,
// and Observer-Safe Milestone History (reusing V3.4 WorldCalendar without a second clock).
// Pure deterministic JS; zero DOM / Three.js dependencies; 100% WeChat compatible.

import { WORLD_CONFIG, wrapCoord, worldDistance } from "../world/worldTopology.js";
import { hash01 } from "../world/periodicNoise.js";
import { GEOGRAPHY_GENERATOR_VERSION, getCachedWorldGeography } from "../world/worldGeographyV3.js";
import { sampleTerrainInfo } from "../world/worldTerrainField.js";
import { DEFAULT_OBSERVER_DEFER_RADIUS_M } from "./worldCalendarV3.js";

export const INDEPENDENT_MATURITY_DAYS = 20;

// Exact Cat Island population curve mandated by V3.5 spec (index = clamp(age, 1, 20) - 1)
export const CAT_POPULATION_BY_AGE = Object.freeze([
  12, 24, 36, 48, 60, 72, 84, 96, 108, 120,
  132, 144, 156, 168, 180, 188, 194, 198, 200, 200,
]);

export const ANIMAL_ACTIONS = Object.freeze(["RUN", "CHASE", "REST", "TURN", "ROLL"]);

export const ANIMAL_LOD_TIERS = Object.freeze({
  NEAR_FULL_AI: Object.freeze({ id: "NEAR_FULL_AI", maxM: 30, maxActiveEntities: 28 }),
  MID_SIMPLIFIED: Object.freeze({ id: "MID_SIMPLIFIED", maxM: 100, maxActiveEntities: 48 }),
  FAR_FLOCK: Object.freeze({ id: "FAR_FLOCK", maxM: 300, maxActiveEntities: 24 }),
  DATA_ONLY: Object.freeze({ id: "DATA_ONLY", maxM: Infinity, maxActiveEntities: 0 }),
});

// All 11 theme templates covering the entire 20-island roster
export const THEME_GROWTH_TEMPLATES = Object.freeze({
  CAT: {
    templateId: "CAT",
    species: "AUTONOMOUS_CAT",
    silhouette: "cat_ears_tail_four_legs",
    populationCurve: CAT_POPULATION_BY_AGE,
    day1Facilities: ["wooden_pier", "beach_cat_mat"],
    day5Facilities: ["cat_nests", "yarn_ball_toys"],
    day10Facilities: ["pier_cat_cafe_deck", "climbing_posts"],
    day20Facilities: ["full_island_cat_colonies", "sunlit_cat_plaza"],
    zonesByMilestone: {
      1: ["beach"],
      2: ["beach", "meadow"],
      5: ["beach", "meadow", "cat_nests_toys"],
      10: ["beach", "meadow", "cat_nests_toys", "pier_living_zone"],
      20: ["beach", "meadow", "cat_nests_toys", "pier_living_zone", "full_island_colonies"],
    },
    interactionAction: "pet_and_play_cat",
  },
  DOG: {
    templateId: "DOG",
    species: "AUTONOMOUS_DOG",
    silhouette: "dog_snout_ears_wagging_tail",
    day1Pop: 6,
    day20Pop: 42,
    day1Facilities: ["wooden_pier", "dog_play_yard"],
    day5Facilities: ["frisbee_field", "dog_kennels"],
    day10Facilities: ["agility_track", "water_bowls"],
    day20Facilities: ["grand_dog_park", "coastal_run_loop"],
    interactionAction: "fetch_toy_dog",
  },
  PLANT: {
    templateId: "PLANT",
    species: "POLLINATOR",
    silhouette: "botanical_blossom_canopy",
    day1Pop: 8,
    day20Pop: 64,
    day1Facilities: ["wooden_pier", "seedling_garden"],
    day5Facilities: ["flower_terraces", "greenhouse_arch"],
    day10Facilities: ["grove_paths", "botanical_pavilion"],
    day20Facilities: ["blooming_sea_of_flowers", "natural_hedge_maze"],
    interactionAction: "smell_and_water_flowers",
  },
  BUTTERFLY: {
    templateId: "BUTTERFLY",
    species: "BUTTERFLY",
    silhouette: "paired_winged_butterfly",
    day1Pop: 10,
    day20Pop: 90,
    day1Facilities: ["wooden_pier", "nectar_flower_patch"],
    day5Facilities: ["butterfly_meadow", "nectar_trellis"],
    day10Facilities: ["rainbow_wing_conservatory"],
    day20Facilities: ["multi_zone_butterfly_gardens"],
    interactionAction: "attract_butterfly_flock",
  },
  FISHERY: {
    templateId: "FISHERY",
    species: "POND_FISH",
    silhouette: "finned_schooling_fish",
    day1Pop: 10,
    day20Pop: 70,
    day1Facilities: ["wooden_pier", "live_fish_pond"],
    day5Facilities: ["tidal_fish_basins", "drying_racks"],
    day10Facilities: ["observation_bridge", "harbor_net_frames"],
    day20Facilities: ["multi_pond_fishery_complex"],
    interactionAction: "observe_live_fish_pond",
  },
  DINOSAUR: {
    templateId: "DINOSAUR",
    species: "FRIENDLY_DINO",
    silhouette: "friendly_longneck_dino",
    day1Pop: 4,
    day20Pop: 24,
    day1Facilities: ["wooden_pier", "dino_observation_deck"],
    day5Facilities: ["fern_valley_path", "egg_nest_sanctuary"],
    day10Facilities: ["herbivore_watering_hole"],
    day20Facilities: ["friendly_dino_ecosystem_reserve"],
    interactionAction: "wave_at_friendly_dino",
  },
  PLAY: {
    templateId: "PLAY",
    species: "SEABIRD",
    silhouette: "curved_surf_ramp_flags",
    day1Pop: 4,
    day20Pop: 22,
    day1Facilities: ["wooden_pier", "surf_jump_ramp"],
    day5Facilities: ["wave_slalom_buoys", "spring_pad"],
    day10Facilities: ["coastal_stunt_loop"],
    day20Facilities: ["full_surf_and_jump_playground"],
    interactionAction: "ride_surf_ramp",
  },
  MUSIC: {
    templateId: "MUSIC",
    species: "SONGBIRD",
    silhouette: "resonant_shell_chimes",
    day1Pop: 4,
    day20Pop: 26,
    day1Facilities: ["wooden_pier", "shell_chime_stage"],
    day5Facilities: ["bamboo_marimba_plaza"],
    day10Facilities: ["wind_harp_terrace"],
    day20Facilities: ["interactive_music_amphitheater"],
    interactionAction: "play_procedural_chime",
  },
  FAIRY: {
    templateId: "FAIRY",
    species: "FIREFLY",
    silhouette: "pointed_roof_storybook_cottage",
    day1Pop: 8,
    day20Pop: 56,
    day1Facilities: ["wooden_pier", "storybook_cottage"],
    day5Facilities: ["mushroom_lantern_walk"],
    day10Facilities: ["windmill_bakery_cottage"],
    day20Facilities: ["storybook_village_square"],
    interactionAction: "light_storybook_lantern",
  },
  HARBOR: {
    templateId: "HARBOR",
    species: "SEAGULL",
    silhouette: "harbor_pier_beacon_sails",
    day1Pop: 4,
    day20Pop: 28,
    day1Facilities: ["wooden_pier", "harbor_lantern", "trading_post"],
    day5Facilities: ["dockside_market_stalls", "boat_moorings"],
    day10Facilities: ["harbor_watchtower", "cargo_crane"],
    day20Facilities: ["bustling_port_promenade", "npc_ferry_berth"],
    interactionAction: "visit_harbor_promenade",
  },
  EXPLORATION: {
    templateId: "EXPLORATION",
    species: "SEABIRD",
    silhouette: "expedition_beacon_camp",
    day1Pop: 3,
    day20Pop: 18,
    day1Facilities: ["wooden_pier", "supply_camp", "landmark_beacon"],
    day5Facilities: ["cliff_lookout_post", "compass_plaza"],
    day10Facilities: ["deep_sea_chart_observatory"],
    day20Facilities: ["grand_ocean_expedition_outpost"],
    interactionAction: "inspect_expedition_beacon",
  },
});

export function computeIslandAge(islandState, worldDay) {
  if (!islandState || islandState.phase !== "FOUNDED" || !Number.isFinite(islandState.scheduledFoundDay)) {
    return 0;
  }
  const age = Math.max(1, Math.floor(worldDay) - islandState.scheduledFoundDay + 1);
  return Math.min(INDEPENDENT_MATURITY_DAYS, age);
}

export function getPopulationTargetForAge(templateId, phaseAge) {
  if (phaseAge <= 0) return 0;
  const clamped = Math.max(1, Math.min(INDEPENDENT_MATURITY_DAYS, Math.floor(phaseAge)));
  const tpl = THEME_GROWTH_TEMPLATES[templateId] || THEME_GROWTH_TEMPLATES.EXPLORATION;
  if (tpl.populationCurve) {
    return tpl.populationCurve[clamped - 1];
  }
  const t = (clamped - 1) / (INDEPENDENT_MATURITY_DAYS - 1);
  return Math.round(tpl.day1Pop + (tpl.day20Pop - tpl.day1Pop) * t);
}

export function getFacilitiesForAge(templateId, phaseAge) {
  if (phaseAge <= 0) return [];
  const tpl = THEME_GROWTH_TEMPLATES[templateId] || THEME_GROWTH_TEMPLATES.EXPLORATION;
  const list = [...tpl.day1Facilities];
  if (phaseAge >= 5 && tpl.day5Facilities) list.push(...tpl.day5Facilities);
  if (phaseAge >= 10 && tpl.day10Facilities) list.push(...tpl.day10Facilities);
  if (phaseAge >= 20 && tpl.day20Facilities) list.push(...tpl.day20Facilities);
  return list;
}

export function getActivityZonesForAge(templateId, phaseAge) {
  if (phaseAge <= 0) return [];
  const tpl = THEME_GROWTH_TEMPLATES[templateId];
  if (tpl?.zonesByMilestone) {
    if (phaseAge >= 20) return [...tpl.zonesByMilestone[20]];
    if (phaseAge >= 10) return [...tpl.zonesByMilestone[10]];
    if (phaseAge >= 5) return [...tpl.zonesByMilestone[5]];
    if (phaseAge >= 2) return [...tpl.zonesByMilestone[2]];
    return [...tpl.zonesByMilestone[1]];
  }
  const zones = ["beach_dock"];
  if (phaseAge >= 2) zones.push("inner_meadow");
  if (phaseAge >= 5) zones.push("activity_plaza");
  if (phaseAge >= 10) zones.push("scenic_ring");
  if (phaseAge >= 20) zones.push("full_island");
  return zones;
}

export function classifyAnimalLod(distanceM) {
  if (distanceM <= ANIMAL_LOD_TIERS.NEAR_FULL_AI.maxM) return ANIMAL_LOD_TIERS.NEAR_FULL_AI;
  if (distanceM <= ANIMAL_LOD_TIERS.MID_SIMPLIFIED.maxM) return ANIMAL_LOD_TIERS.MID_SIMPLIFIED;
  if (distanceM <= ANIMAL_LOD_TIERS.FAR_FLOCK.maxM) return ANIMAL_LOD_TIERS.FAR_FLOCK;
  return ANIMAL_LOD_TIERS.DATA_ONLY;
}

/**
 * Evaluates the deterministic target growth snapshot for a single NPC island at `worldDay`.
 * Rebuilds in one pass (never replays 20 visible pop-ins) and separates ecological populationTarget
 * from distance-budgeted activeFullAiCount.
 */
export function evaluateIslandGrowthSnapshot(islandState, worldDay, observerDistM = 20) {
  const phaseAge = computeIslandAge(islandState, worldDay);
  const tpl = THEME_GROWTH_TEMPLATES[islandState?.templateId] || THEME_GROWTH_TEMPLATES.EXPLORATION;
  const populationTarget = getPopulationTargetForAge(tpl.templateId, phaseAge);
  const lod = classifyAnimalLod(observerDistM);
  const activeFullAiCount = lod.id === "NEAR_FULL_AI"
    ? Math.min(populationTarget, lod.maxActiveEntities)
    : 0;
  const visibleSimplifiedCount = lod.id === "MID_SIMPLIFIED" || lod.id === "FAR_FLOCK"
    ? Math.min(populationTarget, lod.maxActiveEntities)
    : 0;

  return {
    islandId: islandState.islandId,
    rosterId: islandState.rosterId,
    templateId: tpl.templateId,
    species: tpl.species,
    silhouette: tpl.silhouette,
    phaseAge,
    isMature: phaseAge >= INDEPENDENT_MATURITY_DAYS,
    populationTarget,
    lodTier: lod.id,
    activeFullAiCount,
    visibleSimplifiedCount,
    facilities: getFacilitiesForAge(tpl.templateId, phaseAge),
    activityZones: getActivityZonesForAge(tpl.templateId, phaseAge),
    interactionAction: phaseAge > 0 ? tpl.interactionAction : null,
    consumesPlayerResources: false,
    grantsPlayerKnowledge: false,
  };
}

/**
 * Deterministically spawns and ticks autonomous ground-clamped island animals (cats, dogs, etc.)
 * within safe land bounds (never falling into water, never stacking on one point).
 */
export function simulateAutonomousAnimalsTick(
  islandGeo,
  growthSnapshot,
  seed = 133742,
  simTimeSec = 0,
  config = WORLD_CONFIG
) {
  const count = growthSnapshot.activeFullAiCount || growthSnapshot.visibleSimplifiedCount || 0;
  if (count <= 0 || !islandGeo) return [];

  const entities = [];
  const radius = Math.min(islandGeo.rx, islandGeo.rz) * 0.72;
  const spreadScale = growthSnapshot.phaseAge <= 1 ? 0.35 : growthSnapshot.phaseAge < 5 ? 0.58 : 0.92;
  const effectiveR = Math.max(10, radius * spreadScale);

  for (let i = 0; i < count; i++) {
    const baseAng = hash01(seed, i * 19 + 3, Math.round(islandGeo.x), 7101) * Math.PI * 2;
    const baseDist = Math.sqrt(hash01(seed, i * 23 + 7, Math.round(islandGeo.z), 7102)) * effectiveR;
    const wanderAng = baseAng + Math.sin(simTimeSec * 0.35 + i * 1.7) * 0.45;
    const wanderDist = Math.max(4, baseDist + Math.cos(simTimeSec * 0.25 + i) * 3.5);

    let x = wrapCoord(islandGeo.x + Math.cos(wanderAng) * wanderDist);
    let z = wrapCoord(islandGeo.z + Math.sin(wanderAng) * wanderDist);
    let info = sampleTerrainInfo(x, z, seed, config);

    // Ground safety clamp: if candidate drifts into water, pull back toward safe buildPlatform / landingSpot
    if (!info.isLand && islandGeo.buildPlatform) {
      const pullAng = (i / Math.max(1, count)) * Math.PI * 2;
      const pullR = 2 + (i % 5) * 2.2;
      x = wrapCoord(islandGeo.buildPlatform.x + Math.cos(pullAng) * pullR);
      z = wrapCoord(islandGeo.buildPlatform.z + Math.sin(pullAng) * pullR);
      info = sampleTerrainInfo(x, z, seed, config);
    }

    const actionIdx = Math.floor(Math.abs(simTimeSec * 0.4 + i * 1.37)) % ANIMAL_ACTIONS.length;
    entities.push({
      entityId: `${islandGeo.islandId}:${growthSnapshot.species}:${i}`,
      islandId: islandGeo.islandId,
      species: growthSnapshot.species,
      silhouette: growthSnapshot.silhouette,
      x,
      y: Math.max(0.15, info.height),
      z,
      action: ANIMAL_ACTIONS[actionIdx],
      onLand: info.isLand || info.height >= 0,
      lodTier: growthSnapshot.lodTier,
    });
  }

  return entities;
}

const GROWTH_MILESTONE_DAYS = Object.freeze([2, 5, 10, 20]);

/**
 * Advances growth milestone state & permanent deduplicated history logs on a V3.4 calendar.
 * Respects observer proximity (no sudden visual pop-in while player is on the island).
 */
export function syncWorldGrowthMilestones(
  calendar,
  worldDay,
  {
    observerPositions = [],
    nowMs = Date.now(),
    deferRadiusM = DEFAULT_OBSERVER_DEFER_RADIUS_M,
    config = WORLD_CONFIG,
  } = {}
) {
  const geo = getCachedWorldGeography(calendar.worldSeed, calendar.generatorVersion, config);
  const updated = [];
  const deferred = [];

  for (const islState of Object.values(calendar.npcIslands || {})) {
    if (islState.phase !== "FOUNDED") continue;
    const phaseAge = computeIslandAge(islState, worldDay);
    if (phaseAge <= (islState.appliedGrowthAge || 1)) continue;

    const islGeo = geo.index.byId.get(islState.islandId);
    let observed = false;
    if (islGeo && Array.isArray(observerPositions)) {
      for (let i = 0; i < observerPositions.length; i++) {
        if (worldDistance(observerPositions[i], islGeo, config) <= deferRadiusM) {
          observed = true;
          break;
        }
      }
    }

    const snap = evaluateIslandGrowthSnapshot(islState, worldDay, observed ? 15 : 500);
    if (observed) {
      calendar.pendingSnapshots[`growth:${islState.islandId}`] = snap;
      deferred.push(islState.islandId);
      continue;
    }

    // Apply growth snapshot in one pass & record only milestone logs (2/5/10/20) to avoid daily spam
    islState.appliedGrowthAge = phaseAge;
    islState.wildlifeCount = snap.populationTarget;
    islState.facilities = [...snap.facilities];
    islState.activityZones = [...snap.activityZones];
    islState.isMature = snap.isMature;
    delete calendar.pendingSnapshots[`growth:${islState.islandId}`];
    updated.push(islState.islandId);

    for (const mDay of GROWTH_MILESTONE_DAYS) {
      if (phaseAge < mDay) continue;
      const eventId = `world_growth:${calendar.worldId}:${islState.islandId}:age${mDay}`;
      if (calendar.appliedEventIds.includes(eventId)) continue;
      calendar.appliedEventIds.push(eventId);
      calendar.historyLog.push({
        eventId,
        type: mDay === 20 ? "ISLAND_MATURED" : "ISLAND_GROWTH_MILESTONE",
        permanent: true,
        islandId: islState.islandId,
        rosterId: islState.rosterId,
        templateId: islState.templateId,
        displayNameZh: islState.displayNameZh,
        islandAge: mDay,
        appliedWorldDay: worldDay,
        actualAppliedAtMs: nowMs,
        populationTarget: getPopulationTargetForAge(islState.templateId, mDay),
        summaryZh: mDay === 20
          ? `${islState.displayNameZh}迎来第 20 日全面成熟，生态规模达到 ${getPopulationTargetForAge(islState.templateId, mDay)}！`
          : `${islState.displayNameZh}进入第 ${mDay} 日成长阶段，生态规模扩至 ${getPopulationTargetForAge(islState.templateId, mDay)}。`,
      });
    }
  }

  return { updated, deferred };
}
