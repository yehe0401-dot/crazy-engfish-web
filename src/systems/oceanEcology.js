// OCEAN_ECOLOGY_V1 — Authoritative Autonomous Sea Creatures, Finite Companion/Trail Resources,
// Authentic Player & Resident Route Observations, and Teahouse Information Exchange.

import { SEA_MONSTERS } from "../data/seaMonsters.js";
import { FISH_SPECIES, FISH_BY_ID } from "../data/fishData.js";
import { SAFE_ZONES, getAllSafeZones } from "../data/vesselData.js";

export const CreatureMovement = Object.freeze({
  TERRITORIAL: "territorial",
  MIGRATORY: "migratory",
  HABITAT_ROAMING: "habitat_roaming",
});

export const ResourceMode = Object.freeze({
  COMPANION: "companion",
  TRAIL: "trail",
  HABITAT: "habitat",
});

export const CreatureBehavior = Object.freeze({
  RESTING: "resting",
  FORAGING: "foraging",
  TRAVELING: "traveling",
  SURFACING: "surfacing",
  PATROLLING: "patrolling",
});

export const ObservationSource = Object.freeze({
  PLAYER: "player",
  RESIDENT: "resident",
});

export const SCHOOL_TYPES = Object.freeze({
  NATURAL: "natural",
  CREATURE_COMPANION: "creature_companion",
});

export const GIFT_PROBABILITIES = Object.freeze({
  localCommon: 0.989,
  advanced: 0.010,
  rareOrSpecial: 0.001,
});

export const OWNER_DIALOGUE = Object.freeze({
  greeting: "今天海上可热闹了！要不要听听其他旅人的见闻？三条鱼就够了。",
  normalSubmission: "谢谢你的消息！来，这条鱼送给你。",
  preciousSubmission: "这可是个难得的消息！你可以免费从我这里选一条珍贵情报。",
  expired: "这个消息已经有些时候了，恐怕不能作为今天的情报了。",
  duplicate: "这件事我已经记下了，谢谢你之前的分享。",
  noIntel: "今天暂时没有新的消息，坐下来喝杯茶吧。",
});

const FIXED_POS = Object.fromEntries(SEA_MONSTERS.map((m) => [m.id, m.position]));

export const CREATURE_ECOLOGY = Object.freeze([
  {
    id: "boss_apple_001",
    name: "苹果巨蟹",
    existingModel: "crab",
    movement: CreatureMovement.TERRITORIAL,
    home: FIXED_POS.boss_apple_001 || { x: 210, z: -480 },
    territoryRadius: 56,
    speed: 3.5,
    preserveWordChallenge: true,
    seaId: "coral",
    resource: { mode: ResourceMode.HABITAT, kind: "mineral", materials: ["rock", "stone"], oreType: "rock", stock: 60 },
  },
  {
    id: "boss_fish_002",
    name: "碧海巨蛇",
    existingModel: "serpent",
    movement: CreatureMovement.TERRITORIAL,
    home: FIXED_POS.boss_fish_002 || { x: -380, z: -680 },
    territoryRadius: 64,
    speed: 4.8,
    preserveWordChallenge: true,
    seaId: "storm",
    resource: { mode: ResourceMode.HABITAT, kind: "fish_school", speciesRule: "LOCAL_MIGRATORY_FISH", stock: 16 },
  },
  {
    id: "boss_octopus_003",
    name: "深海章鱼",
    existingModel: "octopus",
    movement: CreatureMovement.TERRITORIAL,
    home: FIXED_POS.boss_octopus_003 || { x: 360, z: -860 },
    territoryRadius: 68,
    speed: 4.2,
    preserveWordChallenge: true,
    seaId: "abyss",
    resource: { mode: ResourceMode.HABITAT, kind: "salvage", materials: ["wood", "rope", "part"], stock: 12 },
  },
  {
    id: "moon_leviathan_001",
    name: "月影鲲",
    modelKind: "leviathan",
    color: 0x3b6cb7,
    scale: 2.8,
    movement: CreatureMovement.MIGRATORY,
    home: { x: -160, z: -2750 },
    roamRadius: 520,
    speed: 7.5,
    seaId: "abyss",
    disposition: "peaceful",
    challenge: false,
    killable: false,
    firstEncounter: "FIRST_ABYSS_VISIT",
    hasPreciousResources: true,
    resource: { mode: ResourceMode.COMPANION, kind: "fish_school", speciesRule: "RARE_ABYSS_FISH", isRareSchool: true, stock: 14 },
  },
  {
    id: "crystal_colossus_001",
    name: "晶岩巨兽",
    modelKind: "colossus",
    color: 0x62b6cb,
    scale: 2.3,
    movement: CreatureMovement.HABITAT_ROAMING,
    home: { x: 520, z: -560 },
    roamRadius: 260,
    speed: 4.2,
    seaId: "coral",
    disposition: "peaceful",
    hasPreciousResources: true,
    resource: { mode: ResourceMode.TRAIL, kind: "mineral", guaranteedWhileActive: true, materials: ["rock", "stone", "bedrock", "crystal", "iron"], oreType: "crystal", stock: 60 },
  },
  {
    id: "lantern_turtle_001",
    name: "灯背古龟",
    modelKind: "turtle",
    color: 0x4ea885,
    scale: 1.9,
    movement: CreatureMovement.MIGRATORY,
    home: { x: -240, z: -340 },
    roamRadius: 320,
    speed: 5.0,
    seaId: "coral",
    disposition: "peaceful",
    resource: { mode: ResourceMode.TRAIL, kind: "ecology_material", materials: ["nature"], oreType: "nature", stock: 40 },
  },
  {
    id: "wind_ray_001",
    name: "风翼巨鳐",
    modelKind: "ray",
    color: 0x72b5e8,
    scale: 2.1,
    movement: CreatureMovement.MIGRATORY,
    home: { x: 260, z: -1480 },
    roamRadius: 420,
    speed: 9.2,
    seaId: "storm",
    disposition: "peaceful",
    resource: { mode: ResourceMode.COMPANION, kind: "salvage", materials: ["wood", "rope", "part"], stock: 12 },
  },
  {
    id: "star_jellyfish_001",
    name: "星潮水母",
    modelKind: "jellyfish",
    color: 0x9b7ede,
    scale: 1.7,
    movement: CreatureMovement.HABITAT_ROAMING,
    home: { x: -480, z: -1120 },
    roamRadius: 240,
    speed: 3.6,
    activePeriod: "NIGHT",
    seaId: "storm",
    disposition: "neutral",
    hasPreciousResources: true,
    resource: { mode: ResourceMode.COMPANION, kind: "fish_school", speciesRule: "LUMINOUS_FISH", isRareSchool: true, stock: 12 },
  },
  {
    id: "mirror_nautilus_001",
    name: "镜壳巨螺",
    modelKind: "nautilus",
    color: 0xd9a773,
    scale: 1.6,
    movement: CreatureMovement.HABITAT_ROAMING,
    home: { x: 420, z: -260 },
    roamRadius: 190,
    speed: 3.2,
    seaId: "coral",
    disposition: "neutral",
    resource: { mode: ResourceMode.HABITAT, kind: "mineral", materials: ["rock", "crystal"], oreType: "crystal", stock: 30 },
  },
  {
    id: "silver_wave_shark_001",
    name: "逐浪银鲨",
    modelKind: "shark",
    color: 0x89a8c4,
    scale: 1.8,
    movement: CreatureMovement.MIGRATORY,
    home: { x: 140, z: -280 },
    roamRadius: 340,
    speed: 8.6,
    seaId: "lake",
    disposition: "curious",
    resource: { mode: ResourceMode.COMPANION, kind: "fish_school", speciesRule: "LARGE_LOCAL_SCHOOL", stock: 18 },
  },
  {
    id: "ancient_dragon_ecology",
    name: "远古龙",
    modelKind: "dragon_eco",
    color: 0x2d6a8e,
    scale: 3.0,
    movement: CreatureMovement.MIGRATORY,
    // Strictly separated from legacy DragonBoss arena at (0, -20000)!
    home: { x: -640, z: -2100 },
    roamRadius: 560,
    speed: 8.8,
    seaId: "abyss",
    reuseExistingDragonVisuals: true,
    preserveLegacyBossEncounter: true,
    hasPreciousResources: true,
    resource: { mode: ResourceMode.COMPANION, kind: "fish_school", guaranteedWhileActive: true, speciesRule: "RARE_FISH", isRareSchool: true, stock: 15 },
  },
]);

export const CREATURE_ECOLOGY_BY_ID = Object.freeze(
  Object.fromEntries(CREATURE_ECOLOGY.map((c) => [c.id, c]))
);

// Validated species pools strictly drawn from real FISH_SPECIES / FISH_BY_ID!
export function getValidatedSpeciesPool(rule) {
  const byRarity = (rarities) => FISH_SPECIES.filter((f) => rarities.includes(f.rarity)).map((f) => f.id);
  let pool = [];
  if (rule === "RARE_ABYSS_FISH" || rule === "RARE_FISH") {
    pool = byRarity(["rare", "epic", "legendary"]);
  } else if (rule === "LUMINOUS_FISH") {
    pool = FISH_SPECIES.filter((f) => /luminous|glow|star|lantern|stealth|electric|volt/i.test(f.id) || f.rarity === "rare").map((f) => f.id);
  } else if (rule === "LOCAL_MIGRATORY_FISH") {
    pool = byRarity(["uncommon", "rare"]);
  } else {
    pool = byRarity(["common", "uncommon"]);
  }
  const valid = pool.filter((id) => Boolean(FISH_BY_ID[id]));
  return valid.length ? valid.slice(0, 12) : FISH_SPECIES.slice(0, 8).map((f) => f.id);
}

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG & State Factories
// ---------------------------------------------------------------------------

function nextSeeded(stateObj) {
  const s = (Math.imul((stateObj.randomSeed >>> 0) || 1337, 1664525) + 1013904223) >>> 0;
  stateObj.randomSeed = s;
  return s / 0x100000000;
}

export function getEcologyDayId(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function createOceanEcologyState(now = Date.now()) {
  return {
    schemaVersion: 1,
    worldId: "world_local_001",
    worldSeed: 20261201,
    revision: 0,
    lastSimAt: now,
    nextEventSeq: 1,
    nextSchoolSeq: 1,
    creatures: {},
    resourceEvents: {},
    observationRegistry: {},
    teahouseReports: {},
    processedTransactions: {},
  };
}

export function createPersonalObservationState() {
  return {
    schemaVersion: 1,
    playerLogs: [],
    importantDiscoveries: {},
    submittedEventIds: {},
    acquiredIntel: {},
    pendingRewards: {},
  };
}

export function createCreatureState({ id, home, now, seed }) {
  return {
    id,
    home: { x: home.x, z: home.z },
    position: { x: home.x, z: home.z },
    destination: null,
    heading: 0,
    speed: 0,
    behavior: CreatureBehavior.RESTING,
    behaviorStartedAt: now,
    behaviorEndsAt: now,
    activeEcologyEventId: null,
    resourceEventIds: [],
    randomSeed: seed >>> 0,
    lastSimAt: now,
  };
}

export function createResourceEvent({ id, creatureId, kind, mode, position, now, lifetimeMs, initialStock, oreType = "crystal", isRareSchool = false, hasPreciousResources = false }) {
  return {
    id,
    creatureId,
    kind,
    mode,
    oreType,
    isRareSchool: Boolean(isRareSchool),
    hasPreciousResources: Boolean(hasPreciousResources),
    position: { x: position.x, z: position.z },
    initialStock,
    remainingStock: initialStock,
    spawnedAt: now,
    expiresAt: now + lifetimeMs,
    status: "active",
  };
}

export function isResourceEventActive(event, now = Date.now()) {
  return Boolean(event && event.status === "active" && (event.remainingStock || 0) > 0 && now < (event.expiresAt || 0));
}

export function ensureInventoryItemIds(S) {
  if (!Array.isArray(S?.inventory)) return;
  let seq = S._invSeq || 1;
  for (const item of S.inventory) {
    if (item && !item.uid) {
      item.uid = `fish_${seq++}`;
    }
  }
  S._invSeq = seq;
}

export function ensureOceanEcologyState(S, now = Date.now()) {
  if (!S.oceanEcology || typeof S.oceanEcology !== "object") {
    S.oceanEcology = createOceanEcologyState(now);
  }
  const eco = S.oceanEcology;
  if (!eco.worldId) eco.worldId = "world_local_001";
  if (!eco.creatures) eco.creatures = {};
  if (!eco.resourceEvents) eco.resourceEvents = {};
  if (!eco.observationRegistry) eco.observationRegistry = {};
  if (!eco.teahouseReports) eco.teahouseReports = {};
  if (!eco.processedTransactions) eco.processedTransactions = {};
  if (!eco.nextEventSeq) eco.nextEventSeq = 1;
  if (!eco.nextSchoolSeq) eco.nextSchoolSeq = 1;
  if (!eco.lastSimAt) eco.lastSimAt = now;

  if (!S.oceanObservations || typeof S.oceanObservations !== "object") {
    S.oceanObservations = createPersonalObservationState();
  }
  const obs = S.oceanObservations;
  if (!Array.isArray(obs.playerLogs)) obs.playerLogs = [];
  if (!obs.importantDiscoveries) obs.importantDiscoveries = {};
  if (!obs.submittedEventIds) obs.submittedEventIds = {};
  if (!obs.acquiredIntel) obs.acquiredIntel = {};
  if (!obs.pendingRewards) obs.pendingRewards = {};

  ensureInventoryItemIds(S);

  for (let i = 0; i < CREATURE_ECOLOGY.length; i++) {
    const def = CREATURE_ECOLOGY[i];
    if (!eco.creatures[def.id]) {
      eco.creatures[def.id] = createCreatureState({
        id: def.id,
        home: def.home,
        now,
        seed: (eco.worldSeed || 20261201) + (i + 1) * 7919,
      });
    }
  }
  return eco;
}

// ---------------------------------------------------------------------------
// Autonomous Movement, Bounded Catch-up & Finite Resource Event Lifecycle
// ---------------------------------------------------------------------------

function isPointInsideSafeIsland(x, z, safeZones = SAFE_ZONES, pad = 72) {
  for (const sz of safeZones) {
    if (Math.hypot(x - sz.x, z - sz.z) < (sz.radius || 65) + pad) return true;
  }
  return false;
}

export function advanceCreaturePosition(creature, dt, def = null, safeZones = SAFE_ZONES) {
  if (!creature.destination) return 0;
  const dx = creature.destination.x - creature.position.x;
  const dz = creature.destination.z - creature.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) {
    creature.destination = null;
    return 0;
  }
  const step = Math.min(dist, (creature.speed || def?.speed || 4.0) * dt);
  const nx = creature.position.x + (dx / dist) * step;
  const nz = creature.position.z + (dz / dist) * step;

  // Enforce territorial habitat limit & safe island avoidance!
  if (def?.movement === CreatureMovement.TERRITORIAL) {
    const rHome = Math.hypot(nx - creature.home.x, nz - creature.home.z);
    if (rHome > (def.territoryRadius || 56) * 0.85) {
      creature.destination = null;
      return 0;
    }
  }
  if (isPointInsideSafeIsland(nx, nz, safeZones, 58)) {
    creature.destination = null;
    return 0;
  }

  creature.position.x = nx;
  creature.position.z = nz;
  creature.heading = Math.atan2(dx, -dz);
  return step;
}

function ensureCreatureResourceEvent(S, eco, creature, def, now) {
  const resDef = def.resource;
  if (!resDef) return null;

  // Check if current active event exists (even if depleted, do NOT instantly respawn before expiry!)
  const existing = creature.activeEcologyEventId ? eco.resourceEvents[creature.activeEcologyEventId] : null;
  if (existing && now < existing.expiresAt) {
    // Sync companion position with creature
    if (resDef.mode === ResourceMode.COMPANION) {
      existing.position.x = creature.position.x;
      existing.position.z = creature.position.z;
    }
    if (existing.remainingStock <= 0) {
      existing.status = "depleted";
    }
    return existing;
  }

  // Expire old event if past lifetime
  if (existing && now >= existing.expiresAt) {
    existing.status = "expired";
  }

  // Spawn a genuinely new finite ecology event
  const evId = `eco_ev_${eco.nextEventSeq++}`;
  const lifetimeMs = 12 * 60 * 1000; // 12 real minutes
  const ev = createResourceEvent({
    id: evId,
    creatureId: def.id,
    kind: resDef.kind,
    mode: resDef.mode,
    position: creature.position,
    now,
    lifetimeMs,
    initialStock: resDef.stock || 14,
    oreType: resDef.oreType || "crystal",
    isRareSchool: Boolean(resDef.isRareSchool),
    hasPreciousResources: Boolean(def.hasPreciousResources || resDef.isRareSchool),
  });
  eco.resourceEvents[evId] = ev;
  creature.activeEcologyEventId = evId;
  if (!creature.resourceEventIds.includes(evId)) {
    creature.resourceEventIds.push(evId);
    if (creature.resourceEventIds.length > 8) creature.resourceEventIds.shift();
  }

  // If fish_school resource, register linked companion school in S.fishSchools!
  if (resDef.kind === "fish_school") {
    if (!Array.isArray(S.fishSchools)) S.fishSchools = [];
    const schoolId = `cschool_${eco.nextSchoolSeq++}`;
    ev.schoolId = schoolId;
    S.fishSchools.push({
      id: schoolId,
      kind: SCHOOL_TYPES.CREATURE_COMPANION,
      creatureId: def.id,
      ecologyEventId: evId,
      seaId: def.seaId || "coral",
      speciesPool: getValidatedSpeciesPool(resDef.speciesRule),
      x: creature.position.x,
      z: creature.position.z,
      radius: 45,
      initialStock: ev.initialStock,
      remainingStock: ev.initialStock,
      spawnedAt: now,
      expiresAt: ev.expiresAt,
      movementDirection: creature.heading,
      movementSpeed: 0,
      nearbyReefId: null,
    });
  }

  return ev;
}

export function tickOceanEcology(S, now = Date.now(), { safeZones = null } = {}) {
  const eco = ensureOceanEcologyState(S, now);
  const dtMs = now - (eco.lastSimAt || now);
  if (dtMs < 250) return eco;
  const dtSec = Math.min(30, dtMs / 1000);
  eco.lastSimAt = now;
  const zones = safeZones || getAllSafeZones();

  for (const def of CREATURE_ECOLOGY) {
    const cr = eco.creatures[def.id];
    if (!cr) continue;

    if (!cr.destination || now >= (cr.behaviorEndsAt || 0)) {
      const ang = nextSeeded(cr) * Math.PI * 2;
      const maxR = def.movement === CreatureMovement.TERRITORIAL
        ? (def.territoryRadius || 56) * 0.65
        : (def.roamRadius || 260);
      const dist = maxR * (0.35 + 0.6 * nextSeeded(cr));
      const tx = cr.home.x + Math.cos(ang) * dist;
      const tz = cr.home.z + Math.sin(ang) * dist;
      if (!isPointInsideSafeIsland(tx, tz, zones, 70)) {
        cr.destination = { x: Math.round(tx * 10) / 10, z: Math.round(tz * 10) / 10 };
        cr.behavior = CreatureBehavior.TRAVELING;
        cr.speed = def.speed || 5.0;
        cr.behaviorStartedAt = now;
        cr.behaviorEndsAt = now + (25 + Math.floor(nextSeeded(cr) * 35)) * 1000;
      }
    }

    advanceCreaturePosition(cr, dtSec, def, zones);
    cr.lastSimAt = now;

    const ev = ensureCreatureResourceEvent(S, eco, cr, def, now);
    // Keep companion school synced to creature position & stock
    if (ev && ev.schoolId && Array.isArray(S.fishSchools)) {
      const sc = S.fishSchools.find((x) => x.id === ev.schoolId);
      if (sc) {
        if (def.resource?.mode === ResourceMode.COMPANION) {
          sc.x = cr.position.x;
          sc.z = cr.position.z;
          sc.movementDirection = cr.heading;
        }
        ev.remainingStock = Math.min(ev.remainingStock, sc.remainingStock);
        if (ev.remainingStock <= 0) ev.status = "depleted";
      }
    }
  }

  // Prune very old expired resource events (keep recent 40)
  const evKeys = Object.keys(eco.resourceEvents);
  if (evKeys.length > 48) {
    evKeys
      .filter((k) => !isResourceEventActive(eco.resourceEvents[k], now))
      .slice(0, evKeys.length - 40)
      .forEach((k) => delete eco.resourceEvents[k]);
  }

  eco.revision += 1;
  return eco;
}

export function catchUpOceanEcology(S, now = Date.now()) {
  const eco = ensureOceanEcologyState(S, now);
  const elapsed = Math.max(0, now - (eco.lastSimAt || now));
  const stepMs = 15000;
  const steps = Math.min(48, Math.floor(elapsed / stepMs));
  for (let i = 0; i < steps; i++) {
    tickOceanEcology(S, (eco.lastSimAt || now) + stepMs);
  }
  if (steps === 0) tickOceanEcology(S, now);
  return eco;
}

/** Returns all active dynamic mineral events (e.g. Crystal Colossus trail veins) for mining lookup. */
export function getActiveDynamicMines(S, now = Date.now()) {
  const eco = ensureOceanEcologyState(S, now);
  const out = [];
  for (const ev of Object.values(eco.resourceEvents)) {
    if (ev.kind !== "mineral" && ev.kind !== "ecology_material") continue;
    if (!isResourceEventActive(ev, now)) continue;
    const def = CREATURE_ECOLOGY_BY_ID[ev.creatureId];
    out.push({
      id: ev.id,
      name: `${def?.name || "海洋生物"}伴生矿脉`,
      type: ev.oreType || "crystal",
      position: ev.position,
      capacity: ev.initialStock,
      remaining: ev.remainingStock,
      ecologyEventId: ev.id,
      isDynamic: true,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Authentic Observation Registry (Player + Resident Route Intersections)
// ---------------------------------------------------------------------------

export function createObservation({
  id,
  worldId,
  ownerId,
  observerId,
  source,
  targetId,
  targetKind,
  ecologyEventId,
  position,
  movementDirection = 0,
  resourceEventIds = [],
  observedAt,
  observedDayId,
  originIslandId = "harbor_0",
}) {
  return {
    id,
    worldId,
    ownerId,
    observerId,
    source,
    targetId,
    targetKind,
    ecologyEventId,
    position: { x: Math.round(position.x * 10) / 10, z: Math.round(position.z * 10) / 10 },
    movementDirection,
    resourceEventIds: [...resourceEventIds],
    observedAt,
    observedDayId,
    originIslandId,
  };
}

export function isWithinObservationRange({ observerPosition, targetPosition, observationRadius = 62 }) {
  return Math.hypot(observerPosition.x - targetPosition.x, observerPosition.z - targetPosition.z) <= observationRadius;
}

export function recordAuthenticObservation(S, params) {
  const eco = ensureOceanEcologyState(S, params.observedAt);
  const pObs = S.oceanObservations;
  const now = params.observedAt || Date.now();
  const dayId = params.observedDayId || getEcologyDayId(now);

  // Deduplicate rapid repeated sightings of same observer + ecologyEventId within 20s
  const dup = Object.values(eco.observationRegistry).find(
    (o) =>
      o.observerId === params.observerId &&
      o.ecologyEventId === params.ecologyEventId &&
      Math.abs(now - o.observedAt) < 20000
  );
  if (dup) return dup;

  const obsId = `obs_${eco.nextEventSeq++}`;
  const obs = createObservation({
    ...params,
    id: obsId,
    worldId: eco.worldId,
    observedAt: now,
    observedDayId: dayId,
  });
  eco.observationRegistry[obsId] = obs;

  if (obs.source === ObservationSource.PLAYER) {
    pObs.playerLogs.unshift(obsId);
    if (pObs.playerLogs.length > 60) pObs.playerLogs.length = 60;
    if (!pObs.importantDiscoveries[obs.targetId]) {
      pObs.importantDiscoveries[obs.targetId] = { firstObservedAt: now, observationId: obsId };
    }
  }
  return obs;
}

export function detectPlayerObservations(S, playerPos, now = Date.now(), observationRadius = 68) {
  if (!playerPos) return [];
  const eco = ensureOceanEcologyState(S, now);
  const created = [];
  for (const def of CREATURE_ECOLOGY) {
    const cr = eco.creatures[def.id];
    if (!cr || !cr.activeEcologyEventId) continue;
    const ev = eco.resourceEvents[cr.activeEcologyEventId];
    if (!isResourceEventActive(ev, now)) continue;
    if (isWithinObservationRange({ observerPosition: playerPos, targetPosition: cr.position, observationRadius })) {
      const obs = recordAuthenticObservation(S, {
        ownerId: "player",
        observerId: "player",
        source: ObservationSource.PLAYER,
        targetId: def.id,
        targetKind: "creature",
        ecologyEventId: ev.id,
        position: cr.position,
        movementDirection: cr.heading,
        resourceEventIds: [ev.id],
        observedAt: now,
        originIslandId: "harbor_0",
      });
      created.push(obs);
    }
  }
  return created;
}

export function sampleResidentTripPosition(trip, now) {
  if (!trip?.originPos || !trip?.targetPos) return null;
  const a = trip.originPos;
  const b = trip.targetPos;
  const departed = trip.departedAt;
  const arrived = trip.arrivesAt;
  const leaveTargetAt = trip.leaveTargetAt ?? Math.round((arrived + trip.returnsAt) * 0.5);
  const returned = trip.returnsAt;
  if (now < departed || now > returned) return null;
  if (now < arrived) {
    const t = Math.min(1, (now - departed) / Math.max(1, arrived - departed));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  }
  if (now <= leaveTargetAt) return { x: b.x, z: b.z };
  const t = Math.min(1, (now - leaveTargetAt) / Math.max(1, returned - leaveTargetAt));
  return { x: b.x + (a.x - b.x) * t, z: b.z + (a.z - b.z) * t };
}

export function detectResidentRouteObservations(S, trip, now = Date.now(), observationRadius = 72) {
  const pos = sampleResidentTripPosition(trip, now);
  if (!pos) return [];
  const eco = ensureOceanEcologyState(S, now);
  const created = [];
  for (const def of CREATURE_ECOLOGY) {
    const cr = eco.creatures[def.id];
    if (!cr || !cr.activeEcologyEventId) continue;
    const ev = eco.resourceEvents[cr.activeEcologyEventId];
    if (!isResourceEventActive(ev, now)) continue;
    if (isWithinObservationRange({ observerPosition: pos, targetPosition: cr.position, observationRadius })) {
      const obs = recordAuthenticObservation(S, {
        ownerId: "player",
        observerId: trip.residentId,
        source: ObservationSource.RESIDENT,
        targetId: def.id,
        targetKind: "creature",
        ecologyEventId: ev.id,
        position: cr.position,
        movementDirection: cr.heading,
        resourceEventIds: [ev.id],
        observedAt: now,
        originIslandId: trip.originIslandId || "harbor_0",
      });
      if (!Array.isArray(trip.observationIds)) trip.observationIds = [];
      if (!trip.observationIds.includes(obs.id)) trip.observationIds.push(obs.id);
      created.push(obs);
    }
  }
  return created;
}

// ---------------------------------------------------------------------------
// Intel Validity, Classification & Teahouse Information Network Transactions
// ---------------------------------------------------------------------------

export function validateTradeableObservation({
  observation,
  world,
  now = Date.now(),
  getDayId = getEcologyDayId,
  resolveEvent,
  maxAgeMs = 4 * 3600 * 1000,
}) {
  if (!observation) return { valid: false, reason: "MISSING_OBSERVATION" };
  if (observation.worldId !== world.worldId) return { valid: false, reason: "WRONG_WORLD" };
  if (observation.observedAt > now || observation.observedDayId !== getDayId(now)) {
    return { valid: false, reason: "HISTORICAL_OBSERVATION" };
  }
  if (now - observation.observedAt > maxAgeMs) return { valid: false, reason: "STALE_OBSERVATION" };
  const event = resolveEvent ? resolveEvent(observation.ecologyEventId) : world.resourceEvents?.[observation.ecologyEventId];
  if (!isResourceEventActive(event, now)) return { valid: false, reason: "EVENT_ENDED" };
  return { valid: true, reason: null, event };
}

export function classifyIntelValue({ observation, event }) {
  if (!event || event.status !== "active") return "INVALID";
  if (observation.targetKind === "creature" && event.hasPreciousResources === true) return "PRECIOUS";
  if (observation.targetKind === "fish_school" && event.isRareSchool === true) return "PRECIOUS";
  return "ORDINARY";
}

export function getSubmissionKey(observation) {
  return [observation.worldId, observation.ownerId, observation.ecologyEventId].join(":");
}

export function chooseGiftCategory(randomValue = Math.random()) {
  if (randomValue < GIFT_PROBABILITIES.localCommon) return "LOCAL_COMMON";
  if (randomValue < GIFT_PROBABILITIES.localCommon + GIFT_PROBABILITIES.advanced) return "ADVANCED";
  return "RARE_OR_SPECIAL";
}

export function canPayWithFish(fish, fishById = FISH_BY_ID) {
  if (!fish) return false;
  const sp = fishById[fish.speciesId];
  return Boolean(
    sp &&
    sp.rarity === "common" &&
    !fish.crown &&
    !fish.locked &&
    !fish.contractSite &&
    !fish.questReserved
  );
}

export function createTeahouseReport({ eventId, observation, islandId, now }) {
  return {
    id: `report:${islandId}:${eventId}`,
    ecologyEventId: eventId,
    islandId,
    targetId: observation.targetId,
    latestObservationId: observation.id,
    latestObservedAt: observation.observedAt,
    contributorIds: [observation.ownerId],
    updatedAt: now,
  };
}

export function mergeTeahouseReport(report, observation, now) {
  if (!report.contributorIds.includes(observation.ownerId)) {
    report.contributorIds.push(observation.ownerId);
  }
  if (observation.observedAt > report.latestObservedAt) {
    report.latestObservationId = observation.id;
    report.latestObservedAt = observation.observedAt;
  }
  report.updatedAt = now;
  return report;
}

export function pickTeahouseGiftFish(random = Math.random) {
  const cat = chooseGiftCategory(random());
  let pool = [];
  if (cat === "LOCAL_COMMON") {
    pool = FISH_SPECIES.filter((f) => f.rarity === "common");
  } else if (cat === "ADVANCED") {
    pool = FISH_SPECIES.filter((f) => f.rarity === "uncommon" || f.rarity === "rare");
  } else {
    pool = FISH_SPECIES.filter((f) => f.rarity === "epic" || f.rarity === "legendary");
  }
  if (!pool.length) pool = FISH_SPECIES.filter((f) => f.rarity === "common");
  const sp = pool[Math.floor(random() * pool.length)] || FISH_SPECIES[0];
  const sizeCm = sp?.sizeCm ? Math.round(((sp.sizeCm[0] + sp.sizeCm[1]) * 0.5) * 10) / 10 : 26;
  return {
    speciesId: sp.id,
    name: sp.name,
    rarity: sp.rarity,
    category: cat,
    sizeCm,
    weightKg: sp.weightMidKg ?? 0.6,
    value: sp.baseValue ?? 20,
    source: "teahouse_gift",
  };
}

export function submitObservationToTeahouse(S, {
  observationId,
  islandId = "harbor_0",
  rewardChoice = "RANDOM_FISH",
  chosenPreciousReportId = null,
  now = Date.now(),
  random = Math.random,
  grantGiftFn = null,
  maxBagCap = 999,
}) {
  const eco = ensureOceanEcologyState(S, now);
  const pObs = S.oceanObservations;
  const obs = eco.observationRegistry[observationId];
  const val = validateTradeableObservation({ observation: obs, world: eco, now });
  if (!val.valid) {
    return { ok: false, reason: val.reason, message: OWNER_DIALOGUE.expired };
  }

  // Prevent reselling purchased intel as personal sighting
  if (obs.source === "purchased") {
    return { ok: false, reason: "CANNOT_RESUBMIT_PURCHASED", message: OWNER_DIALOGUE.duplicate };
  }

  // Single reward per (worldId, ownerId, ecologyEventId) — even across multiple residents!
  const subKey = getSubmissionKey(obs);
  if (pObs.submittedEventIds[subKey]) {
    return { ok: false, reason: "DUPLICATE_SUBMISSION", message: OWNER_DIALOGUE.duplicate };
  }

  const tier = classifyIntelValue({ observation: obs, event: val.event });
  if (tier === "INVALID") {
    return { ok: false, reason: "EVENT_ENDED", message: OWNER_DIALOGUE.expired };
  }

  // Aggregate into teahouse report (1 event = 1 report per teahouse)
  const reportId = `report:${islandId}:${obs.ecologyEventId}`;
  if (eco.teahouseReports[reportId]) {
    mergeTeahouseReport(eco.teahouseReports[reportId], obs, now);
  } else {
    eco.teahouseReports[reportId] = createTeahouseReport({ eventId: obs.ecologyEventId, observation: obs, islandId, now });
  }

  // Handle reward settlement atomically
  if (tier === "PRECIOUS" && rewardChoice === "FREE_PRECIOUS_INTEL" && chosenPreciousReportId) {
    const targetRep = eco.teahouseReports[chosenPreciousReportId];
    const targetObs = targetRep ? eco.observationRegistry[targetRep.latestObservationId] : null;
    const targetVal = validateTradeableObservation({ observation: targetObs, world: eco, now });
    if (!targetRep || !targetVal.valid) {
      return { ok: false, reason: "TARGET_INTEL_EXPIRED", message: OWNER_DIALOGUE.expired };
    }
    pObs.acquiredIntel[targetRep.id] = {
      reportId: targetRep.id,
      ecologyEventId: targetRep.ecologyEventId,
      targetId: targetRep.targetId,
      position: { ...targetObs.position },
      movementDirection: targetObs.movementDirection,
      observedAt: targetObs.observedAt,
      acquiredAt: now,
      via: "precious_exchange",
    };
    pObs.submittedEventIds[subKey] = { at: now, reward: "FREE_PRECIOUS_INTEL", reportId: targetRep.id };
    eco.processedTransactions[`sub:${subKey}`] = now;
    return {
      ok: true,
      tier,
      rewardType: "FREE_PRECIOUS_INTEL",
      acquired: pObs.acquiredIntel[targetRep.id],
      message: OWNER_DIALOGUE.preciousSubmission,
    };
  }

  // Ordinary or Precious choosing RANDOM_FISH -> single persisted pending gift if bag full (never rerolls on reload!)
  const gift = pObs.pendingRewards[subKey] || pickTeahouseGiftFish(random);
  const bagLen = (S.inventory || []).length;
  if (bagLen >= maxBagCap) {
    pObs.pendingRewards[subKey] = gift;
    return { ok: false, reason: "BAG_FULL_PENDING", pendingGift: gift, message: "鱼篓已满，赠鱼已为你保留，清理后再来领取（不会重新随机）。" };
  }

  if (typeof grantGiftFn === "function") {
    grantGiftFn(gift);
  } else {
    ensureInventoryItemIds(S);
    S.inventory.push({ ...gift, uid: `fish_${(S._invSeq = (S._invSeq || 1) + 1)}` });
  }
  delete pObs.pendingRewards[subKey];
  pObs.submittedEventIds[subKey] = { at: now, reward: "RANDOM_FISH", speciesId: gift.speciesId };
  eco.processedTransactions[`sub:${subKey}`] = now;

  return {
    ok: true,
    tier,
    rewardType: "RANDOM_FISH",
    gift,
    message: OWNER_DIALOGUE.normalSubmission,
  };
}

export function purchaseTeahouseReport(S, {
  reportId,
  selectedFishIds = [],
  islandId = "harbor_0",
  now = Date.now(),
}) {
  const eco = ensureOceanEcologyState(S, now);
  const pObs = S.oceanObservations;
  const rep = eco.teahouseReports[reportId];
  if (!rep) return { ok: false, reason: "MISSING_REPORT", message: OWNER_DIALOGUE.noIntel };

  // Reopening already purchased report is FREE!
  if (pObs.acquiredIntel[reportId]) {
    return { ok: true, alreadyOwned: true, intel: pObs.acquiredIntel[reportId], paidCount: 0 };
  }

  const latestObs = eco.observationRegistry[rep.latestObservationId];
  const val = validateTradeableObservation({ observation: latestObs, world: eco, now });
  if (!val.valid) {
    return { ok: false, reason: val.reason, message: OWNER_DIALOGUE.expired };
  }

  ensureInventoryItemIds(S);
  const uniqueIds = [...new Set(selectedFishIds)];
  if (uniqueIds.length !== 3) {
    return { ok: false, reason: "NEED_THREE_FISH", message: "请选择恰好 3 条普通鱼支付情报费。" };
  }

  const indices = [];
  for (const uid of uniqueIds) {
    const idx = S.inventory.findIndex((f) => f && f.uid === uid);
    if (idx < 0 || !canPayWithFish(S.inventory[idx])) {
      return { ok: false, reason: "INVALID_PAYMENT_FISH", message: "所选鱼获包含不可支付的鱼（仅支持普通非冠军非任务鱼）。" };
    }
    indices.push(idx);
  }

  // Atomic removal (descending index order)
  indices.sort((a, b) => b - a);
  for (const idx of indices) S.inventory.splice(idx, 1);

  const snapshot = {
    reportId: rep.id,
    ecologyEventId: rep.ecologyEventId,
    targetId: rep.targetId,
    position: { ...latestObs.position },
    movementDirection: latestObs.movementDirection,
    observedAt: latestObs.observedAt,
    acquiredAt: now,
    via: "purchase_3_fish",
  };
  pObs.acquiredIntel[reportId] = snapshot;
  eco.processedTransactions[`buy:${reportId}`] = now;
  return { ok: true, alreadyOwned: false, intel: snapshot, paidCount: 3 };
}

export function hasNewValidTeahouseIntel(S, islandId = "harbor_0", now = Date.now()) {
  const eco = ensureOceanEcologyState(S, now);
  const pObs = S.oceanObservations;
  for (const rep of Object.values(eco.teahouseReports)) {
    if (rep.islandId !== islandId) continue;
    if (pObs.acquiredIntel[rep.id]) continue;
    const obs = eco.observationRegistry[rep.latestObservationId];
    if (validateTradeableObservation({ observation: obs, world: eco, now }).valid) {
      return true;
    }
  }
  return false;
}
