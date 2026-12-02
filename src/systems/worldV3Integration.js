// WORLD-V3.6 — Unified V3 World Ecosystem Facade & Isolated Playtest Fixtures
// Connects V3.1 Ocean Profile, V3.2 Geography, V3.3 Ecology/Horizon, V3.4 World Calendar,
// and V3.5 Independent NPC Island Growth in a single deterministic tick boundary.
// Pure JS; zero DOM / Three.js dependencies; 100% WeChat compatible.

import { WORLD_CONFIG } from "../world/worldTopology.js";
import { GEOGRAPHY_GENERATOR_VERSION, getCachedWorldGeography } from "../world/worldGeographyV3.js";
import {
  WORLD_DAY_MS,
  createWorldCalendarState,
  advanceWorldCalendar,
  flushDeferredSnapshots,
  getPermanentWorldHistory,
} from "./worldCalendarV3.js";
import {
  evaluateIslandGrowthSnapshot,
  syncWorldGrowthMilestones,
} from "./islandGrowthV3.js";

/**
 * Single authoritative ecosystem tick for V3.4 + V3.5 on a WorldRuntime instance.
 */
export function tickWorldV3Ecosystem(
  worldRuntime,
  {
    nowMs = Date.now(),
    observerPositions = [],
    config = WORLD_CONFIG,
  } = {}
) {
  const cal = worldRuntime?.state?.worldCalendar;
  if (!cal) {
    return { ok: false, reason: "MISSING_WORLD_CALENDAR" };
  }
  const calRes = advanceWorldCalendar(cal, nowMs, { observerPositions, config });
  const flushed = flushDeferredSnapshots(cal, observerPositions, nowMs, { config });
  const growthRes = syncWorldGrowthMilestones(cal, calRes.worldDay, {
    observerPositions,
    nowMs,
    config,
  });

  return {
    ok: true,
    worldDay: calRes.worldDay,
    foundedCount: calRes.foundedCount,
    pendingCount: Object.keys(cal.pendingSnapshots).length,
    flushedIds: flushed,
    growthUpdatedIds: growthRes.updated,
    growthDeferredIds: growthRes.deferred,
    historyCount: getPermanentWorldHistory(cal).length,
  };
}

/**
 * Creates an isolated in-memory playtest fixture for producer inspection at target World Days
 * (e.g., Day 1, Day 2, Day 20, Day 39) without touching any official 3 save slots or exposing cheats.
 */
export function createV3PlaytestFixture({
  worldDay = 22,
  seed = 133742,
  baseEpochMs = Date.UTC(2026, 11, 1, 0, 0, 0),
  config = WORLD_CONFIG,
} = {}) {
  const safeDay = Math.max(0, Math.floor(Number(worldDay) || 0));
  const cal = createWorldCalendarState({
    worldId: `playtest_fixture_day${safeDay}`,
    worldSeed: seed,
    createdAtMs: baseEpochMs,
    generatorVersion: GEOGRAPHY_GENERATOR_VERSION,
  });
  const targetNow = baseEpochMs + safeDay * WORLD_DAY_MS;
  advanceWorldCalendar(cal, targetNow, { observerPositions: [], config });
  syncWorldGrowthMilestones(cal, safeDay, { observerPositions: [], nowMs: targetNow, config });

  const geo = getCachedWorldGeography(seed, GEOGRAPHY_GENERATOR_VERSION, config);
  const catGeo = geo.index.npcIslands.find((n) => n.rosterId === "NPC_SLOT_03");
  const catState = catGeo ? cal.npcIslands[catGeo.islandId] : null;
  const catSnapshot = catState ? evaluateIslandGrowthSnapshot(catState, safeDay, 15) : null;

  return {
    isolatedFixture: true,
    writesOfficialSaveSlots: false,
    worldDay: safeDay,
    seed,
    foundedCount: Object.values(cal.npcIslands).filter((n) => n.phase === "FOUNDED").length,
    matureCount: Object.values(cal.npcIslands).filter((n) => n.isMature).length,
    catIsland: catGeo ? { islandId: catGeo.islandId, x: catGeo.x, z: catGeo.z, snapshot: catSnapshot } : null,
    historyCount: getPermanentWorldHistory(cal).length,
    calendar: cal,
  };
}
