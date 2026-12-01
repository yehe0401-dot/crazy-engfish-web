// GAMEPLAY_07 — Authoritative Codex Milestones & Epic Achievements System.
// Strictly event-driven (real wild catches, authentic sightings, non-teleport voyage, guardian clears).
// NEVER unlockable via #boss or #boss+evething dev cheats. Pure ES module (100% WeChat Mini Game compatible).

export const EPIC_ACHIEVEMENTS = Object.freeze([
  Object.freeze({
    id: "CIRCUMNAVIGATOR",
    title: "环海航海家",
    desc: "真实航行累计满 12,000 米（环绕世界海域一周，瞬移不计）",
    rewardGold: 1200,
    target: 12000,
  }),
  Object.freeze({
    id: "MONSTER_SPOTTER",
    title: "深海巨兽目击者",
    desc: "亲眼目击 1 次海洋巨兽或生态奇观（购买情报不算亲眼目击）",
    rewardGold: 450,
    target: 1,
  }),
  Object.freeze({
    id: "EPIC_ANGLER",
    title: "史诗鱼王捕手",
    desc: "通过真实捕鱼钓起 1 条史诗或传说品质野生鱼",
    rewardGold: 800,
    target: 1,
  }),
  Object.freeze({
    id: "GUARDIAN_CONQUEROR",
    title: "守岛征服者",
    desc: "完成 1 次守岛海怪挑战（3 波恶鱼 + 3 单词捕鱼）并赢得开发权",
    rewardGold: 1500,
    target: 1,
  }),
  Object.freeze({
    id: "SPECIES_COLLECTOR_20",
    title: "海洋博物学家",
    desc: "真实野生捕获满 20 种不同鱼类（秘籍解锁不计）",
    rewardGold: 1000,
    target: 20,
  }),
]);

export function ensureAchievementsState(S) {
  if (!S || typeof S !== "object") return null;
  if (!S.epicAchievements || typeof S.epicAchievements !== "object") {
    S.epicAchievements = {
      unlocked: {},
      voyageMeters: 0,
      authenticSightings: 0,
      epicWildCatches: 0,
      guardianClears: 0,
      processedEvents: {},
    };
  }
  const ea = S.epicAchievements;
  if (!ea.unlocked || typeof ea.unlocked !== "object") ea.unlocked = {};
  if (!ea.processedEvents || typeof ea.processedEvents !== "object") ea.processedEvents = {};
  if (typeof ea.voyageMeters !== "number") ea.voyageMeters = 0;
  if (typeof ea.authenticSightings !== "number") ea.authenticSightings = 0;
  if (typeof ea.epicWildCatches !== "number") ea.epicWildCatches = 0;
  if (typeof ea.guardianClears !== "number") ea.guardianClears = 0;
  return ea;
}

/**
 * Counts ONLY authentically caught wild species (strictly excludes dev-cheat unlocks or zero-catch entries).
 */
export function getAuthenticCaughtSpeciesCount(S) {
  if (!S?.journal || typeof S.journal !== "object") return 0;
  let n = 0;
  for (const entry of Object.values(S.journal)) {
    if (!entry || entry.devUnlocked) continue;
    if ((entry.count || 0) > 0) n += 1;
  }
  return n;
}

/**
 * Records authentic non-teleport voyage distance for the Circumnavigator epic achievement.
 */
export function recordAuthenticVoyageDistance(S, deltaMeters, { isTeleport = false, fromDevCheat = false } = {}) {
  if (isTeleport || fromDevCheat) return { ok: false, reason: isTeleport ? "TELEPORT_EXCLUDED" : "DEV_CHEAT_FORBIDDEN" };
  const d = Number(deltaMeters);
  if (!Number.isFinite(d) || d <= 0 || d > 500) return { ok: false, reason: "INVALID_STEP" };
  const ea = ensureAchievementsState(S);
  ea.voyageMeters = Number((ea.voyageMeters + d).toFixed(2));
  return { ok: true, voyageMeters: ea.voyageMeters };
}

/**
 * Authoritative, deduplicated evaluator for Epic Achievements.
 * Strictly rejects any dev-cheat origin, purchased-only intel, or farmed/gifted fish.
 */
export function evaluateEpicAchievements(S, {
  eventId = null,
  source = "UNKNOWN",
  fish = null,
  observation = null,
  guardianCompleted = false,
  fromDevCheat = false,
  now = Date.now(),
} = {}) {
  if (!S) return { ok: false, reason: "INVALID_STATE", newlyUnlocked: [] };
  if (fromDevCheat) {
    return { ok: false, reason: "DEV_CHEAT_FORBIDDEN", newlyUnlocked: [] };
  }
  const ea = ensureAchievementsState(S);
  if (eventId && ea.processedEvents[eventId]) {
    return { ok: true, duplicate: true, newlyUnlocked: [] };
  }

  // Update authoritative counters from verified source events
  if (source === "REAL_CATCH" && fish && !fish.fromFarm && !fish.fromPond && !fish.fromGift) {
    if (fish.rarity === "epic" || fish.rarity === "legendary") {
      ea.epicWildCatches += 1;
    }
  }
  if (source === "PLAYER_SIGHTING" && observation && observation.source === "PLAYER" && !observation.purchased) {
    ea.authenticSightings += 1;
  }
  if (source === "GUARDIAN_CLEAR" && guardianCompleted) {
    ea.guardianClears += 1;
  }

  const caughtSpecies = getAuthenticCaughtSpeciesCount(S);
  const progressMap = {
    CIRCUMNAVIGATOR: ea.voyageMeters,
    MONSTER_SPOTTER: ea.authenticSightings,
    EPIC_ANGLER: ea.epicWildCatches,
    GUARDIAN_CONQUEROR: ea.guardianClears,
    SPECIES_COLLECTOR_20: caughtSpecies,
  };

  const newlyUnlocked = [];
  for (const def of EPIC_ACHIEVEMENTS) {
    if (ea.unlocked[def.id]) continue;
    const val = progressMap[def.id] || 0;
    if (val >= def.target) {
      ea.unlocked[def.id] = {
        id: def.id,
        title: def.title,
        unlockedAt: now,
        source,
        rewardGold: def.rewardGold,
      };
      if (S.profile) S.profile.money = (S.profile.money || 0) + def.rewardGold;
      if (S.stats) S.stats.earned = (S.stats.earned || 0) + def.rewardGold;
      newlyUnlocked.push(def);
    }
  }

  if (eventId) ea.processedEvents[eventId] = now;
  return { ok: true, duplicate: false, newlyUnlocked };
}

export function getAchievementsSummary(S) {
  const ea = ensureAchievementsState(S);
  const caughtSpecies = getAuthenticCaughtSpeciesCount(S);
  const progressMap = {
    CIRCUMNAVIGATOR: Math.floor(ea?.voyageMeters || 0),
    MONSTER_SPOTTER: ea?.authenticSightings || 0,
    EPIC_ANGLER: ea?.epicWildCatches || 0,
    GUARDIAN_CONQUEROR: ea?.guardianClears || 0,
    SPECIES_COLLECTOR_20: caughtSpecies,
  };
  return EPIC_ACHIEVEMENTS.map((def) => ({
    ...def,
    progress: Math.min(def.target, progressMap[def.id] || 0),
    unlocked: Boolean(ea?.unlocked?.[def.id]),
  }));
}
