// WORLD-V3.4 — Real-Time 24h World Calendar, Daily NPC Island Founding (20 Reserved Slots),
// Atomic Deduplicated World History Ledger, Clock-Rollback Safety & Observer-Safe Deferred Snapshots.
// Pure deterministic JS; zero DOM / Three.js dependencies; 100% WeChat compatible.

import { WORLD_CONFIG, worldDistance } from "../world/worldTopology.js";
import {
  GEOGRAPHY_GENERATOR_VERSION,
  getCachedWorldGeography,
} from "../world/worldGeographyV3.js";

export const WORLD_DAY_MS = 86_400_000; // 24 real hours
export const FIRST_BATCH_NPC_ISLANDS = 20;
export const DEFAULT_OBSERVER_DEFER_RADIUS_M = 380;

// Initial founding template baseline (V3.5 expands full 20-day independent growth)
export const INITIAL_TEMPLATE_SPECS = Object.freeze({
  FISHERY: { dock: true, facilities: ["wooden_pier", "live_fish_pond"], wildlifeSpecies: "POND_FISH", initialWildlifeCount: 8, residentCount: 2 },
  PLANT: { dock: true, facilities: ["wooden_pier", "seedling_garden"], wildlifeSpecies: "POLLINATOR", initialWildlifeCount: 6, residentCount: 2 },
  CAT: { dock: true, facilities: ["wooden_pier", "beach_cat_mat"], wildlifeSpecies: "AUTONOMOUS_CAT", initialWildlifeCount: 12, residentCount: 1 },
  DOG: { dock: true, facilities: ["wooden_pier", "dog_play_yard"], wildlifeSpecies: "AUTONOMOUS_DOG", initialWildlifeCount: 6, residentCount: 1 },
  PLAY: { dock: true, facilities: ["wooden_pier", "surf_ramp"], wildlifeSpecies: "SEABIRD", initialWildlifeCount: 4, residentCount: 2 },
  BUTTERFLY: { dock: true, facilities: ["wooden_pier", "flower_patch"], wildlifeSpecies: "BUTTERFLY", initialWildlifeCount: 10, residentCount: 1 },
  MUSIC: { dock: true, facilities: ["wooden_pier", "chime_stage"], wildlifeSpecies: "SONGBIRD", initialWildlifeCount: 4, residentCount: 2 },
  FAIRY: { dock: true, facilities: ["wooden_pier", "storybook_cottage"], wildlifeSpecies: "FIREFLY", initialWildlifeCount: 8, residentCount: 2 },
  HARBOR: { dock: true, facilities: ["wooden_pier", "harbor_lantern", "trading_post"], wildlifeSpecies: "SEAGULL", initialWildlifeCount: 4, residentCount: 3 },
  DINOSAUR: { dock: true, facilities: ["wooden_pier", "dino_observation_deck"], wildlifeSpecies: "FRIENDLY_DINO", initialWildlifeCount: 4, residentCount: 1 },
  EXPLORATION: { dock: true, facilities: ["wooden_pier", "supply_camp", "landmark_beacon"], wildlifeSpecies: "SEABIRD", initialWildlifeCount: 3, residentCount: 2 },
});

export function createWorldCalendarState({
  worldId = "world_local_01",
  worldSeed = 133742,
  createdAtMs = Date.now(),
  generatorVersion = GEOGRAPHY_GENERATOR_VERSION,
} = {}) {
  const safeCreatedAt = Number.isFinite(createdAtMs) ? Math.floor(createdAtMs) : Date.now();
  return {
    schemaVersion: 1,
    worldId: String(worldId),
    worldSeed: worldSeed | 0,
    generatorVersion,
    createdAtMs: safeCreatedAt,
    observedDay: 0,
    lastClockMs: safeCreatedAt,
    clockAnomalyCount: 0,
    npcIslands: {}, // islandId -> NpcIslandState
    pendingSnapshots: {}, // islandId -> deferred snapshot waiting for observers to leave
    appliedEventIds: [], // deduplicated permanent event IDs
    historyLog: [], // permanent world history (B-journal compatible)
  };
}

export function buildFoundEventId(worldId, islandId, scheduledDay) {
  return `world_cal:${worldId}:${islandId}:found:day${scheduledDay}`;
}

export function computeWorldDay(calendar, nowMs) {
  if (!calendar) return 0;
  const safeNow = Number.isFinite(nowMs) ? Math.floor(nowMs) : calendar.lastClockMs;
  if (safeNow < calendar.lastClockMs) {
    calendar.clockAnomalyCount = (calendar.clockAnomalyCount || 0) + 1;
    return calendar.observedDay || 0;
  }
  const elapsed = Math.max(0, Math.floor((safeNow - calendar.createdAtMs) / WORLD_DAY_MS));
  const nextDay = Math.max(calendar.observedDay || 0, elapsed);
  calendar.lastClockMs = safeNow;
  calendar.observedDay = nextDay;
  return nextDay;
}

function isAnyObserverNear(island, observerPositions, deferRadiusM, config) {
  if (!Array.isArray(observerPositions) || observerPositions.length === 0) return false;
  for (let i = 0; i < observerPositions.length; i++) {
    const obs = observerPositions[i];
    if (!obs || !Number.isFinite(obs.x) || !Number.isFinite(obs.z)) continue;
    const d = worldDistance(obs, island, config);
    if (d <= deferRadiusM + (island.boundRadius || 0) * 0.5) return true;
  }
  return false;
}

function buildFoundSnapshot(island, calendar, nowMs) {
  const tpl = INITIAL_TEMPLATE_SPECS[island.templateId] || INITIAL_TEMPLATE_SPECS.EXPLORATION;
  return {
    islandId: island.islandId,
    rosterId: island.rosterId,
    templateId: island.templateId,
    displayNameZh: island.displayNameZh,
    seaId: island.seaId,
    x: island.x,
    z: island.z,
    scheduledFoundDay: island.scheduledFoundDay,
    foundedDay: island.scheduledFoundDay,
    matureWorldDay: island.matureWorldDay,
    actualAppliedAtMs: nowMs,
    phase: "FOUNDED",
    facilities: [...tpl.facilities],
    wildlifeSpecies: tpl.wildlifeSpecies,
    wildlifeCount: tpl.initialWildlifeCount,
    residentCount: tpl.residentCount,
    dockPosition: island.landingSpot ? { ...island.landingSpot } : { x: island.x, z: island.z },
    consumesPlayerResources: false,
    grantsPlayerKnowledge: false,
  };
}

function commitFoundingAtomically(calendar, island, snapshot, nowMs) {
  const eventId = buildFoundEventId(calendar.worldId, island.islandId, island.scheduledFoundDay);
  if (calendar.appliedEventIds.includes(eventId)) {
    return { applied: false, duplicate: true, eventId };
  }

  const finalSnapshot = {
    ...snapshot,
    actualAppliedAtMs: nowMs,
  };
  const delayed = calendar.observedDay > island.scheduledFoundDay;

  // Atomic commit: island state + dedupe ID + permanent history log updated together
  calendar.npcIslands[island.islandId] = finalSnapshot;
  delete calendar.pendingSnapshots[island.islandId];
  calendar.appliedEventIds.push(eventId);
  calendar.historyLog.push({
    eventId,
    type: "FOUND_ISLAND",
    permanent: true,
    islandId: island.islandId,
    rosterId: island.rosterId,
    templateId: island.templateId,
    displayNameZh: island.displayNameZh,
    seaId: island.seaId,
    scheduledDay: island.scheduledFoundDay,
    appliedWorldDay: calendar.observedDay,
    actualAppliedAtMs: nowMs,
    delayedByObservation: delayed,
    summaryZh: `第 ${island.scheduledFoundDay} 日：${island.displayNameZh}（${island.templateId}）正式落成，建成基础码头与初始生态（${finalSnapshot.wildlifeCount} 只/处）。`,
  });

  return { applied: true, duplicate: false, eventId, snapshot: finalSnapshot };
}

/**
 * Advances the real-time 24h world calendar to `nowMs`.
 * - Initializes all 20 reserved NPC islands as NATURAL on day 0.
 * - Founds 1 NPC island per real 24h day (days 1..20) in exact roster order.
 * - Offline catch-up processes all due islands deterministically in one pass.
 * - Never hot-swaps an island while a player is observing it; queues a deferred snapshot instead.
 */
export function advanceWorldCalendar(
  calendar,
  nowMs,
  {
    observerPositions = [],
    deferRadiusM = DEFAULT_OBSERVER_DEFER_RADIUS_M,
    config = WORLD_CONFIG,
  } = {}
) {
  const geo = getCachedWorldGeography(calendar.worldSeed, calendar.generatorVersion, config);
  const npcList = [...geo.index.npcIslands].sort((a, b) => a.scheduledFoundDay - b.scheduledFoundDay);

  // Ensure all 20 reserved slots exist in registry as NATURAL before founding
  for (let i = 0; i < npcList.length; i++) {
    const isl = npcList[i];
    if (!calendar.npcIslands[isl.islandId]) {
      calendar.npcIslands[isl.islandId] = {
        islandId: isl.islandId,
        rosterId: isl.rosterId,
        templateId: isl.templateId,
        displayNameZh: isl.displayNameZh,
        seaId: isl.seaId,
        x: isl.x,
        z: isl.z,
        scheduledFoundDay: isl.scheduledFoundDay,
        foundedDay: null,
        matureWorldDay: isl.matureWorldDay,
        actualAppliedAtMs: null,
        phase: "NATURAL",
        facilities: [],
        wildlifeSpecies: null,
        wildlifeCount: 0,
        residentCount: 0,
      };
    }
  }

  const worldDay = computeWorldDay(calendar, nowMs);
  const dueCount = Math.min(FIRST_BATCH_NPC_ISLANDS, worldDay);
  const appliedThisTick = [];
  const deferredThisTick = [];

  for (let i = 0; i < npcList.length; i++) {
    const isl = npcList[i];
    if (isl.scheduledFoundDay > dueCount) break;
    const eventId = buildFoundEventId(calendar.worldId, isl.islandId, isl.scheduledFoundDay);
    if (calendar.appliedEventIds.includes(eventId)) continue;

    const snapshot = calendar.pendingSnapshots[isl.islandId] || buildFoundSnapshot(isl, calendar, nowMs);
    if (isAnyObserverNear(isl, observerPositions, deferRadiusM, config)) {
      calendar.pendingSnapshots[isl.islandId] = snapshot;
      deferredThisTick.push(isl.islandId);
      continue;
    }

    const res = commitFoundingAtomically(calendar, isl, snapshot, nowMs);
    if (res.applied) appliedThisTick.push(res.eventId);
  }

  return {
    worldDay,
    dueCount,
    foundedCount: Object.values(calendar.npcIslands).filter((n) => n.phase === "FOUNDED").length,
    pendingCount: Object.keys(calendar.pendingSnapshots).length,
    appliedThisTick,
    deferredThisTick,
    clockAnomalyCount: calendar.clockAnomalyCount,
  };
}

/**
 * Safely applies any deferred island snapshots once all observers have left range (or before first frame on reload).
 */
export function flushDeferredSnapshots(
  calendar,
  observerPositions = [],
  nowMs = Date.now(),
  { deferRadiusM = DEFAULT_OBSERVER_DEFER_RADIUS_M, config = WORLD_CONFIG } = {}
) {
  const geo = getCachedWorldGeography(calendar.worldSeed, calendar.generatorVersion, config);
  const flushed = [];
  const pendingIds = Object.keys(calendar.pendingSnapshots);

  for (let i = 0; i < pendingIds.length; i++) {
    const islandId = pendingIds[i];
    const isl = geo.index.byId.get(islandId);
    if (!isl) continue;
    if (isAnyObserverNear(isl, observerPositions, deferRadiusM, config)) continue;
    const snap = calendar.pendingSnapshots[islandId];
    const res = commitFoundingAtomically(calendar, isl, snap, nowMs);
    if (res.applied) flushed.push(islandId);
  }

  return flushed;
}

export function getPermanentWorldHistory(calendar) {
  if (!calendar || !Array.isArray(calendar.historyLog)) return [];
  return calendar.historyLog.filter((e) => e && e.permanent === true);
}
