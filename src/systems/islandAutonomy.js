import { PLAYABLE_V1_RULES } from "../data/playableV1Rules.js";
// Pure, DOM-free event-driven engine for Island Management & Resident Autonomy V1.
// Covers:
// - 5-type English Ore Mining (finite capacity, time regen, synonym support, zero negative/dup settle)
// - Test / Island Auto Fish Breeding (discrete cycles, resource conservation, min broodstock guard)
// - Resident Identity, Event-Driven Autonomous Activities, Strict Causality, & Sea Trips
// - Canonical Bidirectional Relationships (no decay), Structured Personal Logs (cap 30 + dedup discoveries),
//   Rate-Limited Resident Letters (max 1/resident/game-day), & Deterministic Offline Catch-Up.

import {
  ORE_TYPES,
  WORLD_MINES,
  SUNLIGHT_BUILDINGS,
  SUNLIGHT_ACTIVITY_SLOTS,
  DEFAULT_FISH_FARMS,
  RESIDENT_DEFINITIONS,
  ACTIVITY_LABELS,
  DIRECTION_ZH,
  RESIDENT_ACTIVITY_LIMITS,
} from "../data/islandManagementData.js";
import { FISH_BY_ID, getSizeCrown } from "../data/fishData.js";
import { SEA_MONSTERS } from "../data/seaMonsters.js";
import { getAllSafeZones } from "../data/vesselData.js";
import { isChartRevealed, ensureChartState } from "./chartFog.js";
import { detectResidentRouteObservations, CREATURE_ECOLOGY_BY_ID, getActiveDynamicMines } from "./oceanEcology.js";

const MAX_NORMAL_LOGS = 30;
const MAX_CATCHUP_MS = 72 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;
const SIM_STEP_MS = 45 * 1000; // 45s per autonomous activity cycle (~25-90s feel)

function nextRand(autonomy) {
  let t = (autonomy.rngSeed = (autonomy.rngSeed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function pickFrom(arr, rngVal) {
  if (!arr || arr.length === 0) return null;
  return arr[Math.min(arr.length - 1, Math.floor(rngVal * arr.length))];
}

export function computeDirection(fromPos, toPos) {
  const dx = (toPos?.x || 0) - (fromPos?.x || 0);
  const dz = (toPos?.z || 0) - (fromPos?.z || 0);
  if (Math.hypot(dx, dz) < 1e-3) return "north";
  const angle = Math.atan2(dx, -dz); // 0 = north (-Z), +PI/2 = east (+X)
  const dirs = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
  const idx = ((Math.round((angle / (Math.PI * 2)) * 8) % 8) + 8) % 8;
  return dirs[idx];
}

export function pairKey(idA, idB) {
  return idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`;
}

export function getRelationshipStage(affinity = 0) {
  if (affinity >= 50) return "好朋友";
  if (affinity >= 25) return "朋友";
  if (affinity >= 10) return "熟悉";
  return "陌生";
}

/**
 * Ensures all new Island Management & Resident Autonomy fields exist on state S
 * without ever touching existing inventory, gold, codex, vessel, quests, or lighthouses.
 */
export function ensureManagementState(S, now = Date.now()) {
  if (!S || typeof S !== "object") return null;
  if (!S.materials || typeof S.materials !== "object") S.materials = {};
  for (const key of ["rock", "bedrock", "crystal", "iron", "nature"]) {
    if (typeof S.materials[key] !== "number") {
      S.materials[key] = key === "rock" ? (S.materials.stone || 0) : 0;
    }
  }

  // Mines state
  if (!S.mines || typeof S.mines !== "object") S.mines = {};
  for (const def of WORLD_MINES) {
    if (!S.mines[def.id]) {
      S.mines[def.id] = {
        id: def.id,
        type: def.type,
        remaining: def.capacity,
        capacity: def.capacity,
        lastRegenAt: now,
        promptIndex: 0,
      };
    } else {
      const m = S.mines[def.id];
      m.capacity = def.capacity;
      m.remaining = Math.max(0, Math.min(def.capacity, Number(m.remaining) || 0));
      if (!m.lastRegenAt) m.lastRegenAt = now;
      if (typeof m.promptIndex !== "number") m.promptIndex = 0;
    }
  }

  // Buildings state
  if (!S.buildings || typeof S.buildings !== "object") S.buildings = {};
  for (const b of SUNLIGHT_BUILDINGS) {
    if (!S.buildings[b.id]) {
      S.buildings[b.id] = { id: b.id, type: b.type, islandId: b.islandId, builtAt: now };
    }
  }

  // Today's Ocean Intel state
  if (!Array.isArray(S.oceanIntel)) S.oceanIntel = [];

  // Common Fish Ponds state (strictly distinct from word-specialty fishFarms!)
  if (!S.fishPonds || typeof S.fishPonds !== "object") S.fishPonds = {};
  if (!S.fishPonds.harbor_0) {
    S.fishPonds.harbor_0 = {
      islandId: "harbor_0",
      name: "阳光岛普通养鱼池",
      capacity: 200,
      buckets: {},
      lastSettledAt: now,
    };
  } else {
    const p = S.fishPonds.harbor_0;
    p.capacity = 200;
    if (!p.buckets || typeof p.buckets !== "object") p.buckets = {};
    if (!p.lastSettledAt) p.lastSettledAt = now;
  }

  // Fish farms state
  if (!S.fishFarms || typeof S.fishFarms !== "object") S.fishFarms = {};
  for (const [islandId, def] of Object.entries(DEFAULT_FISH_FARMS)) {
    if (!S.fishFarms[islandId]) {
      S.fishFarms[islandId] = { ...def, lastSettledAt: now };
    } else {
      const f = S.fishFarms[islandId];
      f.breedingStock = Math.max(def.minimumBroodStock, Math.min(def.capacity, Number(f.breedingStock) || def.minimumBroodStock));
      f.pendingHarvest = Math.max(0, Math.min(def.storageCapacity, Number(f.pendingHarvest) || 0));
      if (!f.lastSettledAt) f.lastSettledAt = now;
    }
  }

  // Island Warehouse (stores resident sea-fishing catches)
  if (!S.islandWarehouse || typeof S.islandWarehouse !== "object") {
    S.islandWarehouse = { harbor_0: { fishCount: 0, goldEarned: 0 } };
  }

  // Autonomy state
  if (!S.autonomy || typeof S.autonomy !== "object") {
    S.autonomy = {
      rngSeed: 133742,
      lastSimAt: now,
      nextEventSeq: 1,
      nextLetterSeq: 1,
      residents: {},
      relationships: {},
      logs: {},
      importantDiscoveries: {},
      letters: [],
      trips: [],
      slotOccupancy: {},
    };
  }
  const au = S.autonomy;
  if (typeof au.rngSeed !== "number") au.rngSeed = 133742;
  if (typeof au.lastSimAt !== "number") au.lastSimAt = now;
  if (typeof au.nextEventSeq !== "number") au.nextEventSeq = 1;
  if (typeof au.nextLetterSeq !== "number") au.nextLetterSeq = 1;
  if (!au.relationships || typeof au.relationships !== "object") au.relationships = {};
  if (!au.logs || typeof au.logs !== "object") au.logs = {};
  if (!au.importantDiscoveries || typeof au.importantDiscoveries !== "object") au.importantDiscoveries = {};
  if (!Array.isArray(au.letters)) au.letters = [];
  if (!Array.isArray(au.trips)) au.trips = [];
  if (!au.slotOccupancy || typeof au.slotOccupancy !== "object") au.slotOccupancy = {};
  if (!au.residents || typeof au.residents !== "object") au.residents = {};

  for (let i = 0; i < RESIDENT_DEFINITIONS.length; i++) {
    const def = RESIDENT_DEFINITIONS[i];
    if (!au.residents[def.id]) {
      const initSlot = SUNLIGHT_ACTIVITY_SLOTS[i % SUNLIGHT_ACTIVITY_SLOTS.length];
      au.residents[def.id] = {
        id: def.id,
        name: def.name,
        homeIslandId: def.homeIslandId,
        currentIslandId: def.homeIslandId,
        homeBuildingId: def.homeBuildingId,
        activity: {
          type: "walk",
          startedAt: now,
          endsAt: now + (12 + i * 7) * 1000,
          targetId: initSlot.id,
        },
        activeTripId: null,
        lastLetterDay: -1,
      };
      au.slotOccupancy[initSlot.id] = def.id;
    }
    if (!Array.isArray(au.logs[def.id])) au.logs[def.id] = [];
  }

  return au;
}

// =========================================================================
// 1. 5-TYPE ENGLISH ORE MINING
// =========================================================================

export function settleMineRegen(S, now = Date.now()) {
  ensureManagementState(S, now);
  for (const def of WORLD_MINES) {
    const st = S.mines[def.id];
    if (st.remaining >= def.capacity) {
      st.lastRegenAt = now;
      continue;
    }
    const elapsed = Math.max(0, now - (st.lastRegenAt || now));
    if (elapsed >= def.regenIntervalMs) {
      const cycles = Math.floor(elapsed / def.regenIntervalMs);
      st.remaining = Math.min(def.capacity, st.remaining + cycles * def.harvestAmount);
      st.lastRegenAt = (st.lastRegenAt || now) + cycles * def.regenIntervalMs;
    }
  }
}

export function getMinePrompt(S, mineId, now = Date.now()) {
  settleMineRegen(S, now);
  const def = WORLD_MINES.find((m) => m.id === mineId) || getActiveDynamicMines(S, now).find((m) => m.id === mineId);
  const st = S.mines?.[mineId];
  if (!def || !st) return null;
  const prompt = def.vocabularyPool[st.promptIndex % def.vocabularyPool.length];
  return {
    def,
    oreType: ORE_TYPES[def.type],
    state: st,
    prompt,
  };
}

const _activeMineLocks = new Set();

export function submitMineWord(S, mineId, rawInput, now = Date.now()) {
  if (_activeMineLocks.has(mineId)) return { ok: false, reason: "busy" };
  _activeMineLocks.add(mineId);
  try {
    settleMineRegen(S, now);
    const def = WORLD_MINES.find((m) => m.id === mineId) || getActiveDynamicMines(S, now).find((m) => m.id === mineId);
    const st = S.mines?.[mineId];
    if (!def || !st) return { ok: false, reason: "missing" };
    if (st.remaining <= 0) return { ok: false, reason: "empty", remaining: 0 };

    const cleaned = String(rawInput ?? "").trim().toLowerCase();
    if (!cleaned) return { ok: false, reason: "empty_input", remaining: st.remaining };

    const prompt = def.vocabularyPool[st.promptIndex % def.vocabularyPool.length];
    const accepted = [prompt.word, ...(prompt.synonyms || [])].map((w) => w.toLowerCase());
    if (!accepted.includes(cleaned)) {
      return { ok: false, reason: "wrong_word", expectedWord: prompt.word, remaining: st.remaining };
    }

    const amount = Math.min(def.harvestAmount, st.remaining);
    st.remaining = Math.max(0, st.remaining - amount);
    st.promptIndex = (st.promptIndex + 1) % def.vocabularyPool.length;
    if (st.remaining < def.capacity && amount > 0) {
      st.lastRegenAt = now;
    }

    S.materials[def.type] = (S.materials[def.type] || 0) + amount;
    if (def.type === "rock") {
      S.materials.stone = (S.materials.stone || 0) + amount;
    }

    return {
      ok: true,
      oreType: ORE_TYPES[def.type],
      amount,
      remaining: st.remaining,
      matchedWord: cleaned,
    };
  } finally {
    _activeMineLocks.delete(mineId);
  }
}

// =========================================================================
// 2. AUTO FISH BREEDING & RESOURCE-CONSERVING HARVEST
// =========================================================================

/**
 * Ensures any player-built custom island has its own resource-conserving breeding fish farm.
 */
export function ensureIslandFishFarm(S, island, now = Date.now()) {
  ensureManagementState(S, now);
  if (!island?.id) return null;
  if (!S.fishFarms[island.id]) {
    const word = String(island.word || "FISH").toUpperCase();
    S.fishFarms[island.id] = {
      islandId: island.id,
      name: `${island.name || word + " 岛"}培育渔场`,
      speciesId: "hyrule_bass",
      word,
      breedingStock: 14,
      capacity: 60,
      minimumBroodStock: 10,
      reproductionPerDay: 6,
      harvestPerDay: 4,
      pendingHarvest: 0,
      storageCapacity: 100,
      isTestFarm: false,
      lastSettledAt: now,
    };
  }
  return S.fishFarms[island.id];
}

export function settleFishFarm(S, islandId = "harbor_0", now = Date.now()) {
  ensureManagementState(S, now);
  const farm = S.fishFarms?.[islandId];
  if (!farm) return null;
  if (now <= (farm.lastSettledAt || 0)) return farm;

  // Discrete 1-hour cycles (= 1/24 of a day) so players see steady progress without losing conservation.
  const cycleMs = 3600 * 1000;
  const elapsed = Math.min(MAX_CATCHUP_MS, Math.max(0, now - farm.lastSettledAt));
  const cycles = Math.floor(elapsed / cycleMs);
  if (cycles <= 0) return farm;

  const reproPerCycle = farm.reproductionPerDay / 24;
  const harvestPerCycle = farm.harvestPerDay / 24;

  // Resource-conserving simulation per discrete cycle:
  // 1) Broodstock grows up to capacity
  // 2) Harvestable surplus above minimumBroodStock transfers 1:1 into pendingHarvest (up to storageCapacity)
  let stock = farm.breedingStock;
  let pending = farm.pendingHarvest;
  const wholeRepro = Math.floor(cycles * reproPerCycle);
  if (wholeRepro > 0) {
    stock = Math.min(farm.capacity, stock + wholeRepro);
  }
  const desiredHarvest = Math.floor(cycles * harvestPerCycle);
  if (desiredHarvest > 0 && pending < farm.storageCapacity) {
    const transferable = Math.max(0, Math.min(
      desiredHarvest,
      stock - farm.minimumBroodStock,
      farm.storageCapacity - pending
    ));
    stock -= transferable;
    pending += transferable;
  }

  farm.breedingStock = stock;
  farm.pendingHarvest = pending;
  farm.lastSettledAt += cycles * cycleMs;
  return farm;
}

export function harvestFishFarm(S, islandId = "harbor_0", now = Date.now(), maxCap = 999) {
  settleFishFarm(S, islandId, now);
  const farm = S.fishFarms?.[islandId];
  if (!farm || farm.pendingHarvest <= 0) return { harvested: 0, farm };

  const space = Math.max(0, maxCap - (S.inventory?.length || 0));
  const count = Math.min(farm.pendingHarvest, space);
  if (count <= 0) return { harvested: 0, reason: "bag_full", farm };

  const sp = FISH_BY_ID[farm.speciesId];
  const wordLetters = [...String(farm.word || "FISH").toUpperCase()];
  for (let i = 0; i < count; i++) {
    const letter = wordLetters[i % wordLetters.length] || "F";
    S.inventory.push({
      speciesId: farm.speciesId,
      sizeCm: sp?.sizeCm ? Math.round((sp.sizeCm[0] + sp.sizeCm[1]) * 0.5) : 32,
      weightKg: sp?.weightMidKg ?? 0.9,
      value: sp?.baseValue ?? 25,
      letter,
      fromFarm: islandId,
    });
  }
  farm.pendingHarvest -= count;
  return { harvested: count, farm };
}

export function depositFishToFarm(S, islandId = "harbor_0", count = 1) {
  ensureManagementState(S);
  const farm = S.fishFarms?.[islandId];
  if (!farm || !Array.isArray(S.inventory)) return { deposited: 0, farm };
  let moved = 0;
  for (let i = S.inventory.length - 1; i >= 0 && moved < count; i--) {
    if (farm.breedingStock >= farm.capacity) break;
    if (S.inventory[i]?.speciesId === farm.speciesId) {
      S.inventory.splice(i, 1);
      farm.breedingStock += 1;
      moved += 1;
    }
  }
  return { deposited: moved, farm };
}

export function getFishPondSummary(S, islandId = "harbor_0") {
  const pond = S.fishPonds?.[islandId];
  if (!pond) return { totalStock: 0, totalPending: 0, capacity: 200, bucketCount: 0, buckets: [] };
  const buckets = Object.entries(pond.buckets || {}).map(([key, b]) => ({ key, ...b }));
  const totalStock = buckets.reduce((s, b) => s + (b.stock || 0), 0);
  const totalPending = buckets.reduce((s, b) => s + (b.pendingHarvest || 0), 0);
  return { totalStock, totalPending, capacity: pond.capacity || 200, bucketCount: buckets.length, buckets };
}

export function settleFishPond(S, islandId = "harbor_0", now = Date.now()) {
  ensureManagementState(S, now);
  const pond = S.fishPonds?.[islandId];
  if (!pond) return null;
  if (now <= (pond.lastSettledAt || 0)) return pond;

  const cycleMs = 3600 * 1000;
  const elapsed = Math.min(MAX_CATCHUP_MS, Math.max(0, now - pond.lastSettledAt));
  const cycles = Math.floor(elapsed / cycleMs);
  if (cycles <= 0) return pond;

  const cap = pond.capacity || 200;
  let totalUsed = Object.values(pond.buckets).reduce((s, b) => s + (b.stock || 0) + (b.pendingHarvest || 0), 0);

  for (const b of Object.values(pond.buckets)) {
    if ((b.stock || 0) < 2) continue;
    const ratePerCycle = Math.min(1.0, 0.25 * Math.floor(b.stock / 2));
    b.reproductionRemainder = (b.reproductionRemainder || 0) + cycles * ratePerCycle;
    const whole = Math.floor(b.reproductionRemainder);
    if (whole > 0) {
      b.reproductionRemainder -= whole;
      const avail = Math.max(0, cap - totalUsed);
      const add = Math.min(whole, avail);
      if (add > 0) {
        b.pendingHarvest = (b.pendingHarvest || 0) + add;
        totalUsed += add;
      }
    }
  }
  pond.lastSettledAt += cycles * cycleMs;
  return pond;
}

export function depositToFishPond(S, islandId = "harbor_0", { speciesId = null, letter = null, maxCount = 999 } = {}) {
  ensureManagementState(S);
  const pond = S.fishPonds?.[islandId];
  if (!pond || !Array.isArray(S.inventory)) return { deposited: 0, skippedCrown: 0, pond };

  const cap = pond.capacity || 200;
  let totalUsed = Object.values(pond.buckets).reduce((s, b) => s + (b.stock || 0) + (b.pendingHarvest || 0), 0);
  let deposited = 0;
  let skippedCrown = 0;

  for (let i = S.inventory.length - 1; i >= 0 && deposited < maxCount && totalUsed < cap; i--) {
    const item = S.inventory[i];
    if (!item || item.fromFarm) continue;
    const sp = FISH_BY_ID[item.speciesId];
    const crown = item.crown || (sp ? getSizeCrown(sp, item.sizeCm) : null);
    if (crown === "large" || crown === "small") {
      skippedCrown += 1;
      continue;
    }
    const ch = String(item.letter || "").trim().toUpperCase();
    if (!ch || ch.length !== 1) continue;
    if (speciesId && item.speciesId !== speciesId) continue;
    if (letter && ch !== String(letter).trim().toUpperCase()) continue;

    const key = `${item.speciesId}:${ch}`;
    if (!pond.buckets[key]) {
      pond.buckets[key] = {
        speciesId: item.speciesId,
        letter: ch,
        stock: 0,
        pendingHarvest: 0,
        reproductionRemainder: 0,
      };
    }
    pond.buckets[key].stock += 1;
    totalUsed += 1;
    S.inventory.splice(i, 1);
    deposited += 1;
  }
  return { deposited, skippedCrown, pond };
}

export function harvestFromFishPond(S, islandId = "harbor_0", bucketKey = null, now = Date.now(), maxCap = 999) {
  settleFishPond(S, islandId, now);
  const pond = S.fishPonds?.[islandId];
  if (!pond) return { harvested: 0, pond };

  let space = Math.max(0, maxCap - (S.inventory?.length || 0));
  if (space <= 0) return { harvested: 0, reason: "bag_full", pond };

  let harvested = 0;
  const targetKeys = bucketKey ? [bucketKey] : Object.keys(pond.buckets);
  for (const k of targetKeys) {
    const b = pond.buckets[k];
    if (!b || (b.pendingHarvest || 0) <= 0 || space <= 0) continue;
    const take = Math.min(b.pendingHarvest, space);
    const sp = FISH_BY_ID[b.speciesId];
    for (let i = 0; i < take; i++) {
      S.inventory.push({
        speciesId: b.speciesId,
        sizeCm: sp?.sizeCm ? Math.round((sp.sizeCm[0] + sp.sizeCm[1]) * 0.45) : 28,
        weightKg: sp?.weightMidKg ?? 0.7,
        value: sp?.baseValue ?? 20,
        letter: b.letter,
        fromPond: islandId,
      });
    }
    b.pendingHarvest -= take;
    space -= take;
    harvested += take;
  }
  return { harvested, pond };
}

// =========================================================================
// 3. RELATIONSHIPS, LOGS, LETTERS, & AUTONOMOUS SIMULATION
// =========================================================================

export function recordRelationshipDelta(S, idA, idB, delta, now = Date.now()) {
  if (!idA || !idB || idA === idB) return null;
  const au = ensureManagementState(S, now);
  const key = pairKey(idA, idB);
  const [rA, rB] = idA < idB ? [idA, idB] : [idB, idA];
  if (!au.relationships[key]) {
    au.relationships[key] = {
      residentA: rA,
      residentB: rB,
      affinity: 0,
      relationship: "陌生",
      sharedEventCount: 0,
      lastInteractionAt: now,
    };
  }
  const rel = au.relationships[key];
  const prevStage = rel.relationship;
  rel.affinity = Math.max(0, Math.min(100, rel.affinity + delta));
  rel.sharedEventCount += 1;
  rel.lastInteractionAt = now;
  rel.relationship = getRelationshipStage(rel.affinity);
  return { rel, upgraded: rel.relationship !== prevStage };
}

export function appendResidentLog(S, residentId, type, payload = {}, opts = {}, now = Date.now()) {
  const au = ensureManagementState(S, now);
  const id = `event_${String(au.nextEventSeq++).padStart(6, "0")}`;
  const entry = {
    id,
    residentId,
    timestamp: now,
    type,
    payload,
    important: Boolean(opts.important),
    toldPlayer: false,
  };
  if (!Array.isArray(au.logs[residentId])) au.logs[residentId] = [];
  au.logs[residentId].unshift(entry);
  if (au.logs[residentId].length > MAX_NORMAL_LOGS) {
    au.logs[residentId].length = MAX_NORMAL_LOGS;
  }

  // Deduplicated long-term discovery store
  if (opts.discoveryKey && !au.importantDiscoveries[opts.discoveryKey]) {
    au.importantDiscoveries[opts.discoveryKey] = entry;
  }
  return entry;
}

function maybeSendResidentLetter(S, residentId, sourceEvent, templateId, now = Date.now()) {
  const au = ensureManagementState(S, now);
  const res = au.residents[residentId];
  if (!res || !sourceEvent) return null;

  const gameDay = Math.floor(now / DAY_MS);
  if (res.lastLetterDay === gameDay) return null;
  if (au.letters.some((l) => l.sourceEventId === sourceEvent.id)) return null;

  const letter = {
    id: `letter_${String(au.nextLetterSeq++).padStart(4, "0")}`,
    senderId: residentId,
    recipient: "player",
    sourceEventId: sourceEvent.id,
    templateId,
    payload: sourceEvent.payload || {},
    sentAt: now,
    read: false,
  };
  au.letters.unshift(letter);
  res.lastLetterDay = gameDay;

  // Archive only read & non-important letters if total exceeds 40
  if (au.letters.length > 40) {
    for (let i = au.letters.length - 1; i >= 0 && au.letters.length > 40; i--) {
      if (au.letters[i].read && !au.letters[i].payload?.important) {
        au.letters.splice(i, 1);
      }
    }
  }
  return letter;
}

function freeSlotForResident(au, residentId) {
  for (const [slotId, occ] of Object.entries(au.slotOccupancy)) {
    if (occ === residentId) delete au.slotOccupancy[slotId];
  }
}

function findAvailableSlot(au, islandId, activityType, rngVal) {
  const candidates = SUNLIGHT_ACTIVITY_SLOTS.filter(
    (s) => s.islandId === islandId && s.allowedActivities.includes(activityType) && !au.slotOccupancy[s.id]
  );
  return pickFrom(candidates, rngVal);
}

export function getDayId(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function getIslandCenterPos(islandId = "harbor_0") {
  if (islandId === "harbor_0") return { x: 0, z: -54 };
  const sz = getAllSafeZones().find((z) => z.id === islandId);
  return sz ? { x: sz.x, z: sz.z } : { x: 0, z: -54 };
}

export function isOceanIntelValid(S, intel, now = Date.now()) {
  if (!intel) return { valid: false, statusLabel: "历史见闻" };
  const today = getDayId(now);
  if (intel.observedDayId !== today) {
    return { valid: false, statusLabel: "历史见闻" };
  }
  const school = (S.fishSchools || []).find((sc) => sc && sc.id === intel.schoolId);
  if (!school || (school.remainingStock || 0) <= 0 || now >= (intel.expiresAt || 0) || now >= (school.expiresAt || 0)) {
    return { valid: false, statusLabel: "鱼群已离开" };
  }
  return { valid: true, statusLabel: "今日活跃情报", school };
}

function startSeaTrip(S, res, purpose, now) {
  const au = S.autonomy;
  const rng = nextRand(au);
  const tripId = `trip_${String(au.nextEventSeq++).padStart(5, "0")}`;
  const originPos = getIslandCenterPos(res.homeIslandId);
  const prefR = RESIDENT_ACTIVITY_LIMITS.preferredActivityRadius;
  const maxR = RESIDENT_ACTIVITY_LIMITS.maxActivityRadius;
  const boatSpeed = RESIDENT_ACTIVITY_LIMITS.boatSpeed;

  const withinMax = (pos) => Math.hypot((pos?.x ?? 0) - originPos.x, (pos?.z ?? 0) - originPos.z) <= maxR;
  const withinPref = (pos) => Math.hypot((pos?.x ?? 0) - originPos.x, (pos?.z ?? 0) - originPos.z) <= prefR;

  let targetId = "open_sea";
  let targetPos = { x: originPos.x + 60, z: originPos.z - 140 };
  if (purpose === "sea_exploration") {
    const activeSchools = (S.fishSchools || []).filter((sc) => sc && sc.remainingStock > 0 && now < sc.expiresAt && withinMax(sc));
    const prefSchools = activeSchools.filter((sc) => withinPref(sc));
    const mines = WORLD_MINES.filter((x) => !x.onIsland && withinMax(x.position));
    const bosses = SEA_MONSTERS.filter((b) => withinMax(b.position));

    if ((prefSchools.length || activeSchools.length) && rng < 0.55) {
      const sc = pickFrom(prefSchools.length ? prefSchools : activeSchools, nextRand(au));
      targetId = sc.id;
      targetPos = { x: sc.x, z: sc.z };
    } else if (mines.length && rng < 0.85) {
      const prefMines = mines.filter((m) => withinPref(m.position));
      const m = pickFrom(prefMines.length ? prefMines : mines, nextRand(au));
      targetId = m.id;
      targetPos = m.position;
    } else if (bosses.length) {
      const boss = pickFrom(bosses, nextRand(au));
      targetId = boss.id;
      targetPos = boss.position;
    }
  } else if (purpose === "visit_island") {
    const others = getAllSafeZones().filter((z) => z.id !== res.homeIslandId && withinMax(z));
    if (others.length) {
      const isl = pickFrom(others, nextRand(au));
      targetId = isl.id;
      targetPos = { x: isl.x, z: isl.z };
    }
  }

  const dist = Math.hypot(targetPos.x - originPos.x, targetPos.z - originPos.z);
  const staySec = 6 + Math.floor(nextRand(au) * 8);
  const durationMs = Math.max(12000, Math.round(((2 * dist) / boatSpeed + staySec) * 1000));
  const trip = {
    tripId,
    residentId: res.id,
    purpose,
    originIslandId: res.homeIslandId,
    originPos: { ...originPos },
    targetId,
    targetPos,
    departedAt: now,
    arrivesAt: now + Math.round(durationMs * 0.45),
    leaveTargetAt: now + Math.round(durationMs * 0.58),
    returnsAt: now + durationMs,
    observationIds: [],
    status: "traveling",
    settled: false,
  };
  au.trips.unshift(trip);
  if (au.trips.length > 25) au.trips.length = 25;

  freeSlotForResident(au, res.id);
  const pierSlot = findAvailableSlot(au, res.homeIslandId, purpose, nextRand(au));
  if (pierSlot) au.slotOccupancy[pierSlot.id] = res.id;

  res.activeTripId = tripId;
  res.activity = {
    type: purpose,
    startedAt: now,
    endsAt: trip.returnsAt,
    targetId: pierSlot?.id || targetId,
  };

  appendResidentLog(S, res.id, "trip_depart", {
    purpose,
    originIslandId: res.homeIslandId,
    targetId,
    direction: computeDirection({ x: 0, z: -54 }, targetPos),
  }, {}, now);

  return trip;
}

function settleReturnedTrip(S, res, trip, now) {
  if (!trip || trip.settled) return;
  trip.settled = true;
  trip.status = "returned";
  res.activeTripId = null;
  res.currentIslandId = res.homeIslandId;

  const au = S.autonomy;
  const originPos = { x: 0, z: -54 };
  const dir = computeDirection(originPos, trip.targetPos);
  const roll = nextRand(au);

  if (trip.purpose === "sea_fishing") {
    const fishCount = 1 + Math.floor(nextRand(au) * 3);
    if (!S.islandWarehouse[res.homeIslandId]) S.islandWarehouse[res.homeIslandId] = { fishCount: 0, goldEarned: 0 };
    S.islandWarehouse[res.homeIslandId].fishCount += fishCount;
    const ev = appendResidentLog(S, res.id, "fish_catch", {
      count: fishCount,
      originIslandId: res.homeIslandId,
      direction: dir,
    }, {}, now);
    if (nextRand(au) < 0.35) maybeSendResidentLetter(S, res.id, ev, "share_fish_catch", now);
    return;
  }

  // Observe any real active fish school near route or target (observationRadius = 40m)
  const obsR = RESIDENT_ACTIVITY_LIMITS.observationRadius;
  const matchedSchool = (S.fishSchools || []).find((sc) => {
    if (!sc || (sc.remainingStock || 0) <= 0 || now >= (sc.expiresAt || 0)) return false;
    if (sc.id === trip.targetId) return true;
    return Math.hypot(sc.x - trip.targetPos.x, sc.z - trip.targetPos.z) <= obsR + (sc.radius || 26);
  });
  if (matchedSchool) {
    const distM = Math.round(Math.hypot(matchedSchool.x - originPos.x, matchedSchool.z - originPos.z));
    const scDir = computeDirection(originPos, matchedSchool);
    if (!Array.isArray(S.oceanIntel)) S.oceanIntel = [];
    const existingIdx = S.oceanIntel.findIndex((it) => it.schoolId === matchedSchool.id && it.islandId === res.homeIslandId);
    const intelEntry = {
      id: `intel_${matchedSchool.id}_${now}`,
      islandId: res.homeIslandId,
      residentId: res.id,
      schoolId: matchedSchool.id,
      seaId: matchedSchool.seaId,
      direction: scDir,
      distanceM: distM,
      initialStock: matchedSchool.initialStock,
      observedAt: now,
      observedDayId: getDayId(now),
      expiresAt: matchedSchool.expiresAt,
      schoolPos: { x: matchedSchool.x, z: matchedSchool.z },
    };
    if (existingIdx >= 0) S.oceanIntel[existingIdx] = intelEntry;
    else S.oceanIntel.unshift(intelEntry);
    if (S.oceanIntel.length > 20) S.oceanIntel.length = 20;

    appendResidentLog(S, res.id, "discover_fish_school", {
      schoolId: matchedSchool.id,
      seaId: matchedSchool.seaId,
      distanceM: distM,
      direction: scDir,
      originIslandId: res.homeIslandId,
    }, { important: true }, now);
    if (trip.targetId === matchedSchool.id) return;
  }

  // Sea exploration / visit_island events grounded in real world entities (never clears Black Sea fog!)
  if (trip.targetId?.startsWith("mine_") && roll < 0.7) {
    const mine = WORLD_MINES.find((m) => m.id === trip.targetId);
    if (mine) {
      const discKey = `${res.id}:${mine.id}`;
      const isNew = !au.importantDiscoveries[discKey];
      const ev = appendResidentLog(S, res.id, isNew ? "discover_mine" : "ordinary_trip", {
        targetId: mine.id,
        mineType: mine.type,
        originIslandId: res.homeIslandId,
        direction: computeDirection(originPos, mine.position),
      }, { important: isNew, discoveryKey: discKey }, now);
      if (isNew) maybeSendResidentLetter(S, res.id, ev, "share_mine_discovery", now);
      return;
    }
  }

  if (trip.targetId?.startsWith("boss_") && roll < 0.7) {
    const boss = SEA_MONSTERS.find((b) => b.id === trip.targetId);
    if (boss) {
      const discKey = `${res.id}:${boss.id}`;
      const isNew = !au.importantDiscoveries[discKey];
      const ev = appendResidentLog(S, res.id, isNew ? "discover_boss" : "ordinary_trip", {
        targetId: boss.id,
        originIslandId: res.homeIslandId,
        direction: computeDirection(originPos, boss.position),
      }, { important: isNew, discoveryKey: discKey }, now);
      if (isNew) maybeSendResidentLetter(S, res.id, ev, "share_boss_discovery", now);
      return;
    }
  }

  if (trip.purpose === "visit_island" && roll < 0.65) {
    appendResidentLog(S, res.id, "discover_island", {
      targetId: trip.targetId,
      originIslandId: res.homeIslandId,
      direction: dir,
    }, {}, now);
    return;
  }

  appendResidentLog(S, res.id, "ordinary_trip", {
    originIslandId: res.homeIslandId,
    direction: dir,
  }, {}, now);
}

function chooseNextActivity(S, res, def, now) {
  const au = S.autonomy;
  const p = def.personality || {};
  const hasPier = Boolean(S.buildings?.pier_001);

  // Build weighted legal candidate pool enforcing strict causality
  const pool = ["walk", "rest", "sleep"];
  if (S.buildings?.cafe_001) {
    pool.push("eat", "drink_tea", "socialize");
    if ((p.relaxed || 0) > 0.6 || (p.social || 0) > 0.6) pool.push("drink_tea", "eat");
  }
  if (hasPier) {
    pool.push("shore_fishing");
    if ((p.adventurous || 0) > 0.55) pool.push("sea_fishing", "sea_exploration");
    else if (nextRand(au) < 0.25) pool.push("sea_fishing");
    if (getAllSafeZones().length > 1 && nextRand(au) < 0.2) pool.push("visit_island");
  }
  if ((p.social || 0) > 0.6) pool.push("visit_friend", "socialize");

  const chosen = pickFrom(pool, nextRand(au)) || "walk";
  if (chosen === "sea_fishing" || chosen === "sea_exploration" || chosen === "visit_island") {
    startSeaTrip(S, res, chosen, now);
    return;
  }

  freeSlotForResident(au, res.id);
  const slot = findAvailableSlot(au, res.homeIslandId, chosen, nextRand(au))
    || findAvailableSlot(au, res.homeIslandId, "rest", nextRand(au));
  if (slot) au.slotOccupancy[slot.id] = res.id;

  const durMs = (18 + Math.floor(nextRand(au) * 26)) * 1000;
  res.activity = {
    type: chosen,
    startedAt: now,
    endsAt: now + durMs,
    targetId: slot?.id || null,
  };

  // Generate authentic log & social relationship delta if another resident is nearby at the same building
  if (chosen === "sleep" || chosen === "rest") {
    appendResidentLog(S, res.id, "rest_sleep", { activity: chosen, buildingId: slot?.buildingId }, {}, now);
  } else if (chosen === "walk") {
    appendResidentLog(S, res.id, "walk", { buildingId: slot?.buildingId }, {}, now);
  } else if (chosen === "shore_fishing") {
    appendResidentLog(S, res.id, "shore_fishing", { buildingId: slot?.buildingId }, {}, now);
  } else if (chosen === "eat" || chosen === "drink_tea" || chosen === "socialize" || chosen === "visit_friend") {
    const peers = Object.values(au.residents).filter(
      (o) => o.id !== res.id && !o.activeTripId && o.currentIslandId === res.currentIslandId
    );
    const partner = peers.length ? pickFrom(peers, nextRand(au)) : null;
    if (partner) {
      const relRes = recordRelationshipDelta(S, res.id, partner.id, 4 + Math.floor(nextRand(au) * 5), now);
      const ev = appendResidentLog(S, res.id, chosen === "visit_friend" ? "visit_friend" : "social_cafe", {
        activity: chosen,
        partnerId: partner.id,
        buildingId: slot?.buildingId,
      }, {}, now);
      if (relRes?.upgraded) {
        const relEv = appendResidentLog(S, res.id, "relationship_up", {
          partnerId: partner.id,
          stage: relRes.rel.relationship,
        }, {}, now);
        maybeSendResidentLetter(S, res.id, relEv, "share_friendship", now);
      } else if (nextRand(au) < 0.18) {
        maybeSendResidentLetter(S, res.id, ev, "invite_cafe", now);
      }
    } else {
      appendResidentLog(S, res.id, "social_cafe", { activity: chosen, buildingId: slot?.buildingId }, {}, now);
    }
  }
}

export function tickAutonomySimulation(S, now = Date.now()) {
  const au = ensureManagementState(S, now);
  if (now < au.lastSimAt) return false; // Guard clock rollback

  let changed = false;
  for (const def of RESIDENT_DEFINITIONS) {
    const res = au.residents[def.id];
    if (!res) continue;

    if (res.activeTripId) {
      const trip = au.trips.find((t) => t.tripId === res.activeTripId);
      if (trip && trip.status === "traveling") {
      const routeObs = detectResidentRouteObservations(S, trip, now);
      for (const ro of routeObs) {
        appendResidentLog(S, res.id, "discover_creature", {
          observationId: ro.id,
          ecologyEventId: ro.ecologyEventId,
          targetId: ro.targetId,
          originIslandId: res.homeIslandId,
          direction: computeDirection(trip.originPos || { x: 0, z: -54 }, ro.position),
        }, { important: true, discoveryKey: `${res.id}:${ro.ecologyEventId}` }, ro.observedAt);
      }
    }
    if (trip && now >= trip.returnsAt) {
        settleReturnedTrip(S, res, trip, now);
        chooseNextActivity(S, res, def, now);
        changed = true;
      }
      continue;
    }

    if (now >= (res.activity?.endsAt || 0)) {
      chooseNextActivity(S, res, def, now);
      changed = true;
    }
  }
  au.lastSimAt = now;
  return changed;
}

/** Bounded deterministic offline catch-up when loading a save. */
export function catchUpWorldSimulation(S, now = Date.now()) {
  const au = ensureManagementState(S, now);
  settleMineRegen(S, now);
  for (const islandId of Object.keys(S.fishFarms || {})) {
    settleFishFarm(S, islandId, now);
  }
  if (now <= au.lastSimAt) return 0;

  const elapsed = Math.min(MAX_CATCHUP_MS, now - au.lastSimAt);
  const steps = Math.min(48, Math.floor(elapsed / SIM_STEP_MS));
  const start = au.lastSimAt;
  for (let i = 1; i <= steps; i++) {
    tickAutonomySimulation(S, start + i * SIM_STEP_MS);
  }
  tickAutonomySimulation(S, now);
  return steps;
}

export function recordPlayerResidentActivity(S, residentId, activityType, extra = {}, now = Date.now()) {
  const au = ensureManagementState(S, now);
  const res = au.residents[residentId];
  if (!res) return null;
  return appendResidentLog(S, residentId, "player_activity", { activityType, ...extra }, {}, now);
}

// =========================================================================
// 4. LOG, LETTER & DIALOGUE FORMATTING (FOG-SAFE & TEMPLATE-BASED)
// =========================================================================

function residentNameById(id) {
  return RESIDENT_DEFINITIONS.find((r) => r.id === id)?.name || id;
}

function mineNameById(id) {
  return WORLD_MINES.find((m) => m.id === id)?.name || "未知矿脉";
}

function bossNameById(id) {
  return SEA_MONSTERS.find((b) => b.id === id)?.name || "深海巨兽";
}

function buildingNameById(id) {
  return SUNLIGHT_BUILDINGS.find((b) => b.id === id)?.name || "阳光岛";
}

export function formatLogText(S, entry) {
  if (!entry) return "";
  const p = entry.payload || {};
  const dir = DIRECTION_ZH[p.direction] || "远海";
  const lighthouses = ensureChartState(S);

  switch (entry.type) {
    case "rest_sleep":
      return p.activity === "sleep" ? "在家安稳睡了一觉，精神满满。" : `在${buildingNameById(p.buildingId)}吹海风休息了一会儿。`;
    case "walk":
      return "沿着阳光岛环岛石路散步看海。";
    case "shore_fishing":
      return "在前港码头抛竿垂钓，享受海风。";
    case "social_cafe": {
      const act = p.activity === "eat" ? "聚餐" : p.activity === "drink_tea" ? "喝茶" : "闲聊";
      return p.partnerId
        ? `在${buildingNameById(p.buildingId)}和${residentNameById(p.partnerId)}一起${act}。`
        : `在${buildingNameById(p.buildingId)}悠闲地${act}。`;
    }
    case "visit_friend":
      return `专程去拜访了${residentNameById(p.partnerId)}。`;
    case "relationship_up":
      return `和${residentNameById(p.partnerId)}的关系变成了「${p.stage}」！`;
    case "trip_depart":
      return `乘小船从码头出发，朝${dir}方向出海了。`;
    case "fish_catch":
      return `出海捕鱼满载而归，带回 ${p.count || 1} 条海鱼存入岛屿仓库。`;
    case "discover_creature": {
      const cDef = CREATURE_ECOLOGY_BY_ID[p.targetId];
      return `出海沿途在${dir}方向亲眼目击了【${cDef?.name || "海洋生物"}】（真实见闻已记录）！`;
    }
    case "discover_fish_school": {
      return `在${dir}方向约 ${p.distanceM || 150} 米海域目击了活跃鱼群（已收录至今日海洋情报）！`;
    }
    case "discover_mine": {
      const m = WORLD_MINES.find((x) => x.id === p.targetId);
      const revealed = m && isChartRevealed(m.position.x, m.position.z, lighthouses);
      return revealed
        ? `在阳光岛${dir}方向发现了【${mineNameById(p.targetId)}】！`
        : `在${dir}方向迷雾海域隐约发现了一处矿脉线索（点亮灯塔后可在海图查看）。`;
    }
    case "discover_boss": {
      const b = SEA_MONSTERS.find((x) => x.id === p.targetId);
      const revealed = b && isChartRevealed(b.position.x, b.position.z, lighthouses);
      return revealed
        ? `在${dir}方向海域目击了【${bossNameById(p.targetId)}】的领地！`
        : `在${dir}方向黑海迷雾中听到了巨兽的低鸣。`;
    }
    case "discover_island":
      return `乘船造访了${dir}方向的邻近岛屿后平安返航。`;
    case "ordinary_trip":
      return `朝${dir}方向悠闲出海兜了一圈，平安返航。`;
    case "player_activity":
      if (p.activityType === "drink_tea") return "今天和岛主一起在茶馆喝茶聊天！";
      if (p.activityType === "eat") return "今天和岛主一起在海边小馆聚餐！";
      if (p.activityType === "shore_fishing") return `今天和岛主在码头一起钓鱼，收获满满！`;
      return "今天和岛主在阳光岛上聊了会儿天。";
    default:
      return "在阳光岛度过了悠闲的一天。";
  }
}

export function formatLetterText(S, letter) {
  if (!letter) return { title: "岛民来信", body: "" };
  const p = letter.payload || {};
  const dir = DIRECTION_ZH[p.direction] || "远海";
  switch (letter.templateId) {
    case "share_mine_discovery":
      return {
        title: `⛏️ 来自${residentNameById(letter.senderId)}的矿脉见闻`,
        body: `今天我在阳光岛${dir}方向发现了一处【${mineNameById(p.targetId)}】，下次在岛上见面时我们聊聊吧！`,
      };
    case "share_boss_discovery":
      return {
        title: `🐙 来自${residentNameById(letter.senderId)}的海怪目击信`,
        body: `今天航行到${dir}方向海域时，远远看到了【${bossNameById(p.targetId)}】的身影，大家出海时可以留意一下。`,
      };
    case "share_friendship":
      return {
        title: `💛 ${residentNameById(letter.senderId)}的近况`,
        body: `最近和${residentNameById(p.partnerId)}成了「${p.stage || "朋友"}」，我们打算找个好天气一起出海吹吹风！`,
      };
    case "share_fish_catch":
      return {
        title: `🐟 ${residentNameById(letter.senderId)}的渔获分享`,
        body: `今天出海收获了 ${p.count || 1} 条鱼，已经放进岛屿仓库啦。欢迎随时去小馆一起坐坐！`,
      };
    default:
      return {
        title: `☕ ${residentNameById(letter.senderId)}的问候`,
        body: "好久没有在阳光茶馆看到你了，岛上风平浪静，希望你最近也过得不错。",
      };
  }
}

export function pickResidentDialogue(S, residentId, now = Date.now()) {
  const au = ensureManagementState(S, now);
  const logs = au.logs[residentId] || [];

  // 1) Priority 1: Un-told important discovery (marks toldPlayer = true, never duplicates rewards)
  const untoldImportant = logs.find((l) => l.important && !l.toldPlayer);
  if (untoldImportant) {
    untoldImportant.toldPlayer = true;
    return { text: formatLogText(S, untoldImportant), event: untoldImportant, animalspeak: "比波比波～！" };
  }

  // 2) Priority 2: Recent real life event
  const recent = logs.find((l) => l.type !== "player_activity");
  if (recent) {
    return { text: formatLogText(S, recent), event: recent, animalspeak: "波噜比波！" };
  }

  // 3) Fallback grounded greeting
  const res = au.residents[residentId];
  const actLabel = ACTIVITY_LABELS[res?.activity?.type] || "在岛上散步";
  return { text: `我正在${actLabel}，阳光岛今天的海风真舒服！`, event: null, animalspeak: "比比，波波！" };
}


/**
 * WAVE_02 (G11 · PLAYABLE_V1): Fallback fish pond seeding & 6-hour cycle settlement
 * (seed 3 fish -> 6h cycle -> yield 3 fish, host minimum floor >= 1).
 * Supports isolated test clock (`now`) for FULL_CONTENT_PREVIEW verification without faking real waits.
 */
export function seedAndSettlePlayablePond(S, islandId, { seedFishCount = PLAYABLE_V1_RULES.fishPondFallback.seedFishCost, now = Date.now(), advanceCycles = 0 } = {}) {
  ensureManagementState(S, now);
  if (!S.fishPonds || typeof S.fishPonds !== "object") S.fishPonds = {};
  if (!S.fishPonds[islandId]) {
    S.fishPonds[islandId] = { islandId, capacity: 200, buckets: {}, lastSettledAt: now };
  }
  const pond = S.fishPonds[islandId];
  const cfg = PLAYABLE_V1_RULES.fishPondFallback;
  const key = "hyrule_bass:F";
  if (!pond.buckets[key]) {
    pond.buckets[key] = { speciesId: "hyrule_bass", letter: "F", stock: 0, pendingHarvest: 0, reproductionRemainder: 0 };
  }
  if (seedFishCount > 0 && pond.buckets[key].stock === 0) {
    pond.buckets[key].stock += seedFishCount;
  }
  const effectiveCycles = Math.max(0, Math.floor(advanceCycles));
  if (effectiveCycles > 0 && pond.buckets[key].stock >= cfg.minimumBroodStock) {
    const cap = pond.capacity || 200;
    const used = Object.values(pond.buckets).reduce((sum, b) => sum + (b.stock || 0) + (b.pendingHarvest || 0), 0);
    const add = Math.min(effectiveCycles * cfg.yieldPerCycle, Math.max(0, cap - used));
    pond.buckets[key].pendingHarvest += add;
    pond.lastSettledAt = now + effectiveCycles * cfg.cycleMs;
  }
  return { ok: true, pond, bucket: pond.buckets[key], cycleMs: cfg.cycleMs };
}
