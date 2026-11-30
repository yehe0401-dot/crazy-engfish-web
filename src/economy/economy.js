// Coins, XP/levels, inventory, Fish Compendium records, gear purchases, captain attributes & crew skills.

import { CONFIG } from "../data/config.js";
import { S, events } from "../state/gameState.js";
import { FISH_BY_ID, getSizeCrown } from "../data/fishData.js";
import { recordFishKnowledgeDiscovery } from "../systems/fishKnowledge.js";
import {
  VESSEL_STAGES,
  PLAYER_ATTR_DEFS,
  CAPTAIN_ATTRIBUTE_BONUSES,
  getVoyageZone,
  getCrewGearTier,
  crewCatchesToNext,
  rollRandomCrewSkill,
  getCrewTeamBonuses,
} from "../data/vesselData.js";
import { GEAR } from "../data/gearData.js";
import { LOCATIONS, LOCATION_BY_ID } from "../data/locationData.js";
import { ANIMAL_SKINS } from "../player/playerController.js";
import { rollFish } from "../fish/spawning.js";
import { saveGame } from "../state/saveLoad.js";

export const xpToNext = (level) => Math.round(CONFIG.economy.xpBase * Math.pow(level, CONFIG.economy.xpPow));

export function ensureProfileProgress() {
  if (!S.profile) S.profile = { money: CONFIG.economy.startMoney, xp: 0, level: 1, skinIndex: 0, statPoints: 0, attrs: {} };
  if (!S.profile.attrs) S.profile.attrs = { sailing: 0, strength: 0, luck: 0, cargo: 0, hull: 0 };
  for (const d of PLAYER_ATTR_DEFS) {
    if (typeof S.profile.attrs[d.key] !== "number") S.profile.attrs[d.key] = 0;
  }
  if (!Number.isFinite(S.profile.statPoints)) S.profile.statPoints = 0;
}

export function getActiveSkin() {
  const idx = S.profile?.skinIndex ?? 0;
  return ANIMAL_SKINS[idx] || ANIMAL_SKINS[0];
}

export const STAT_POINT_PRICE = 200;
export const STAT_POINT_BATCH_LIMIT = 999;

export function isStatPointBatch(amount) {
  return Number.isInteger(amount) && amount >= 1 && amount <= STAT_POINT_BATCH_LIMIT;
}

export function buyStatPoint(amount = 1) {
  ensureProfileProgress();
  if (!isStatPointBatch(amount)) return false;
  const cost = STAT_POINT_PRICE * amount;
  if (S.profile.money < cost || !Number.isSafeInteger(S.profile.statPoints + amount)) return false;
  S.profile.money -= cost;
  S.profile.statPoints += amount;
  emitMoney(-cost);
  events.emit("profile:attrs");
  saveGame();
  return true;
}

export function allocateStatPoint(attrKey, amount = 1) {
  ensureProfileProgress();
  if (!isStatPointBatch(amount) || S.profile.statPoints < amount) return false;
  if (!PLAYER_ATTR_DEFS.some((attr) => attr.key === attrKey)) return false;
  const next = S.profile.attrs[attrKey] + amount;
  if (!Number.isSafeInteger(next)) return false;
  S.profile.statPoints -= amount;
  S.profile.attrs[attrKey] = next;
  events.emit("profile:attrs");
  events.emit("inventory");
  saveGame();
  return true;
}

export function resetStatPoints() {
  ensureProfileProgress();
  const spent = Object.values(S.profile.attrs).reduce((a, b) => a + (b || 0), 0);
  if (spent <= 0) return 0;
  for (const k of Object.keys(S.profile.attrs)) S.profile.attrs[k] = 0;
  S.profile.statPoints = (S.profile.statPoints || 0) + spent;
  events.emit("profile:attrs");
  events.emit("inventory");
  saveGame();
  return spent;
}

/** Bonuses from purchased captain attributes. */
export function getCaptainAttributeEffects() {
  ensureProfileProgress();
  const a = S.profile.attrs;
  const stats = CAPTAIN_ATTRIBUTE_BONUSES;
  return {
    speedMult: 1 + a.sailing * stats.speed.rate,
    waveResistance: 1 + a.sailing * stats.waveResistance.rate,
    surfPumpMult: 1 + a.sailing * stats.surfPump.rate,
    ramWearMult: 1 / (1 + a.hull * stats.armor.rate),
    hullSelfRepair: a.hull * stats.repair.rate,
    sellMult: 1 + a.luck * stats.sell.rate,
    rareLuckBonus: a.luck * stats.rareLuck.rate,
    controlMult: 1 + a.strength * stats.control.rate,
    lineStrengthMult: 1 + a.strength * stats.lineStrength.rate,
    reelSpeedMult: 1 + a.strength * stats.reelSpeed.rate,
    salvageBonus: a.cargo * stats.salvage.rate,
    bagBonus: a.cargo * stats.bag.rate,
  };
}

/** Guaranteed stacks plus a chance for one extra stack keeps average yield linear. */
export function rollSalvageMultiplier(bonus) {
  const guaranteed = Math.floor(bonus);
  return 1 + guaranteed + (Math.random() < bonus - guaranteed ? 1 : 0);
}

export function getMaxCrewSlots(stageIdx = S.vessel?.stage ?? 0, crew = S.crew) {
  const base = (VESSEL_STAGES[stageIdx] || VESSEL_STAGES[0]).crewSlots ?? 0;
  return base + getCrewTeamBonuses(crew).crewSlotBonus;
}

export function canBoardCrew(member) {
  const projectedCrew = [...(S.crew || []), member];
  return projectedCrew.length <= getMaxCrewSlots(S.vessel?.stage, projectedCrew);
}

export function getSellMultiplier() {
  const p = getCaptainAttributeEffects();
  const crewB = getCrewTeamBonuses(S.crew || []);
  const dragonBonus = S.boss?.finalCleared ? 1.5 : 1.0;
  return (p.sellMult ?? 1) * (1 + crewB.sellBonus) * dragonBonus;
}

export function getEquipped() {
  return {
    rod: GEAR.rods[S.gear.equipped.rods] || GEAR.rods[0],
    reel: GEAR.reels[0],
    line: GEAR.lines[S.gear.equipped.lines] || GEAR.lines[0],
    bait: GEAR.baits[0],
  };
}

export function getStats() {
  const eq = getEquipped();
  const p = getCaptainAttributeEffects();
  const baseBias = eq.bait.bias || { common: 1, uncommon: 1, rare: 1, epic: 1, legendary: 1 };
  const luck = p.rareLuckBonus || 0;
  const adjustedBait = {
    ...eq.bait,
    biteSpeed: eq.bait.biteSpeed ?? 1,
    bias: {
      common: baseBias.common ?? 1,
      uncommon: (baseBias.uncommon ?? 1) + luck * 0.45,
      rare: (baseBias.rare ?? 1) + luck * 0.9,
      epic: (baseBias.epic ?? 1) + luck * 1.15,
      legendary: (baseBias.legendary ?? 1) + luck * 1.35,
    },
  };
  return {
    // Line determines max depth (mapped to cast distance/depth!)
    maxDepthM: eq.line.maxDepthM ?? 15,
    castMult: (eq.line.maxDepthM ?? 15) / 18,
    // Rod determines strength & fight control (boosted by the captain's Strength attribute)
    control: eq.rod.control * (p.controlMult ?? 1),
    lineStrength: (eq.rod.strength ?? 1.0) * (eq.line.strength ?? 1.0) * (p.lineStrengthMult ?? 1),
    reelSpeed: (1.15 + (eq.rod.tier - 1) * 0.25) * (p.reelSpeedMult ?? 1),
    biteSpeed: adjustedBait.biteSpeed,
    bait: adjustedBait,
  };
}

function emitMoney(delta) {
  events.emit("money", { money: S.profile.money, delta });
}

function emitXp(gained = 0) {
  events.emit("xp", {
    xp: S.profile.xp,
    level: S.profile.level,
    next: xpToNext(S.profile.level),
    gained,
  });
}

export function addXp(amount) {
  ensureProfileProgress();
  S.profile.xp += amount;
  let levels = 0;
  while (S.profile.xp >= xpToNext(S.profile.level)) {
    S.profile.xp -= xpToNext(S.profile.level);
    S.profile.level += 1;
    levels += 1;

    const unlocks = [];
    for (const items of Object.values(GEAR)) {
      for (const item of items) {
        if (item.level === S.profile.level && item.price > 0) {
          unlocks.push(`渔具店上架新装备：${item.name}`);
        }
      }
    }
    for (const loc of LOCATIONS) {
      if (loc.unlock.level === S.profile.level && !S.world.unlocked.includes(loc.id)) {
        unlocks.push(`海域地图可解锁新水域：${loc.name}`);
      }
    }
    events.emit("levelup", { level: S.profile.level, unlocks });
  }
  emitXp(amount);
  return levels;
}

export function ensureVesselUpgrades() {
  if (!S.vessel) S.vessel = { stage: 0, distance: 0, x: 0, z: 0, heading: 0, hp: 60, upgrades: { speed: 0, hp: 0, bag: 0 } };
  if (!S.vessel.upgrades) S.vessel.upgrades = { speed: 0, hp: 0, bag: 0 };
  if (typeof S.vessel.upgrades.speed !== "number") S.vessel.upgrades.speed = 0;
  if (typeof S.vessel.upgrades.hp !== "number") S.vessel.upgrades.hp = 0;
  if (typeof S.vessel.upgrades.bag !== "number") S.vessel.upgrades.bag = 0;
  return S.vessel.upgrades;
}

export const VESSEL_UPGRADE_DEFS = [
  { key: "speed", icon: "⚡", name: "航速无限改装", baseCost: 350, growth: 1.24, desc: "每级全船/冲浪板航速 +8%（无上限，适合远洋航行）" },
  { key: "hp",    icon: "🛡️", name: "船体无限加固", baseCost: 300, growth: 1.22, desc: "每级最大耐久度 +25 HP 并立即补满新增耐久（无上限！）" },
  { key: "bag",   icon: "🐟", name: "鱼舱无限扩建", baseCost: 280, growth: 1.20, desc: "每级鱼篓载鱼容量 +10 条（无上限，远洋爆护！）" },
];

export function getVesselUpgradeCost(key) {
  const up = ensureVesselUpgrades();
  const def = VESSEL_UPGRADE_DEFS.find((d) => d.key === key) || VESSEL_UPGRADE_DEFS[0];
  const lv = up[key] || 0;
  return Math.round(def.baseCost * Math.pow(def.growth, lv));
}

export function getVesselMaxHp(stageIdx = S.vessel?.stage ?? 0) {
  const up = ensureVesselUpgrades();
  const base = (VESSEL_STAGES[stageIdx] || VESSEL_STAGES[0]).maxHp;
  return base + (up.hp || 0) * 25;
}

export function getVesselSpeedUpgradeMult() {
  const up = ensureVesselUpgrades();
  const dragonClearBonus = S.boss?.finalCleared ? 1.3 : 1.0;
  return (1 + (up.speed || 0) * 0.08) * dragonClearBonus;
}

export function buyVesselUpgrade(key) {
  const up = ensureVesselUpgrades();
  const cost = getVesselUpgradeCost(key);
  if (S.profile.money < cost) return { ok: false, reason: "金币不足" };
  S.profile.money -= cost;
  up[key] = (up[key] || 0) + 1;
  if (key === "hp") {
    const newMax = getVesselMaxHp();
    S.vessel.hp = Math.min(newMax, (S.vessel.hp ?? newMax) + 25);
  }
  emitMoney(-cost);
  events.emit("inventory");
  saveGame();
  return { ok: true, level: up[key], cost };
}

export const getSafeCargoCapacity = () => {
  const up = ensureVesselUpgrades();
  const st = VESSEL_STAGES[S.vessel?.stage ?? 0] || VESSEL_STAGES[0];
  const base = st.safeCargoCapacity ?? st.bagCapacity ?? 15;
  return base + (up.bag || 0) * 10 + (getCaptainAttributeEffects().bagBonus || 0);
};

export const getCargoOverload = () => Math.max(0, (S.inventory?.length || 0) - getSafeCargoCapacity());

export const getBagCapacity = () => {
  const safe = getSafeCargoCapacity();
  return safe + Math.max(25, Math.round(safe * 0.5));
};

export function registerCatch(fish, { hold = false } = {}) {
  const cap = getBagCapacity();
  const { doubleCatchChance } = getCrewTeamBonuses(S.crew);
  const desiredCount = doubleCatchChance > 0 && Math.random() < doubleCatchChance ? 2 : 1;
  const sp = FISH_BY_ID[fish.speciesId];
  const crown = sp ? getSizeCrown(sp, fish.sizeCm) : null;
  const storedCount = hold ? 0 : Math.min(desiredCount, Math.max(0, cap - S.inventory.length));
  const count = Math.max(1, storedCount);
  for (let i = 0; i < storedCount; i++) {
    S.inventory.push({
      speciesId: fish.speciesId,
      sizeCm: fish.sizeCm,
      weightKg: fish.weightKg,
      value: fish.value,
      ...(crown ? { crown } : {}),
      ...(fish.letter ? { letter: fish.letter } : {}),
      ...(fish.reefCatch ? { reefId: fish.reefCatch.reefId } : {}),
      ...(fish.contractSite ? { contractSite: fish.contractSite } : {}),
    });
  }

  const entry = S.journal[fish.speciesId];
  const isNew = !entry;
  let isRecord = false;
  if (isNew) {
    S.journal[fish.speciesId] = {
      count,
      bestSize: fish.sizeCm,
      bestWeight: fish.weightKg,
      first: Date.now(),
      crowns: { large: crown === "large", small: crown === "small" },
    };
    events.emit("journal:new", { speciesId: fish.speciesId });
  } else {
    entry.count += count;
    if (!entry.crowns) entry.crowns = { large: false, small: false };
    if (crown === "large") entry.crowns.large = true;
    if (crown === "small") entry.crowns.small = true;
    if (fish.sizeCm > entry.bestSize) {
      entry.bestSize = fish.sizeCm;
      entry.bestWeight = Math.max(entry.bestWeight, fish.weightKg);
      isRecord = true;
    }
  }

  S.stats.catches += count;
  if (fish.sizeCm > S.stats.bestSize) {
    S.stats.bestSize = fish.sizeCm;
    S.stats.bestSpecies = fish.speciesId;
  }

  const xpGained = Math.round(fish.xp * (isNew ? CONFIG.economy.newSpeciesXpMult : 1));
  const levels = addXp(xpGained);

  // Modest chance of fishing up tangled salvage + sea-rock stone — main wood/rope/parts still require brave ocean expeditions!
  if (!S.materials) S.materials = { wood: 0, rope: 0, part: 0, barrel: 0, stone: 0 };
  if (typeof S.materials.stone !== "number") S.materials.stone = 0;
  const zoneTier = getVoyageZone(S.vessel?.distance ?? 0).maxFishSizeTier;
  const salvage = {
    wood: Math.random() < 0.25 ? 1 : 0,
    rope: Math.random() < 0.16 ? 1 : 0,
    part: zoneTier >= 2 && Math.random() < 0.08 ? 1 : 0,
    stone: Math.random() < 0.55 ? (Math.random() < 0.35 ? 2 : 1) : 0,
  };
  S.materials.wood += salvage.wood;
  S.materials.rope += salvage.rope;
  S.materials.part += salvage.part;
  S.materials.stone += salvage.stone;

  events.emit("materials");
  const knowledge = recordFishKnowledgeDiscovery(S, fish.speciesId, fish.letter);
  if (knowledge.discovered) events.emit("knowledge:discovered", knowledge);
  events.emit("inventory");
  saveGame();
  return { isNew, isRecord, xpGained, levels, salvage, doubleCatch: storedCount === 2, knowledge };
}

/**
 * Generates passive owner revenue from a crew member stationed on a Player-Built Custom Safe Island!
 * Pays the captain's share (based on crew.sharePct) straight into island.vaultMoney, while leveling up the crew!
 */
export function registerIslandCrewIncome(member, island) {
  const loc = LOCATION_BY_ID[island.locId] || LOCATION_BY_ID.pier;
  const rod = GEAR.rods[member.rodIdx] || GEAR.rods[0];
  const line = GEAR.lines[member.lineIdx] || GEAR.lines[0];
  const zone = line.maxDepthM >= 45 ? "deep" : line.maxDepthM >= 25 ? "mid" : "shallow";
  const luckBonus = (member.luckPct ?? 0) / 100;
  const fish = rollFish({
    location: loc,
    seaTier: getVoyageZone(Math.hypot(island.x, island.z)).maxFishSizeTier,
    zone,
    hours: 22,
    weather: S.world.weather || "clear",
    bait: {
      biteSpeed: 1,
      bias: {
        common: 1,
        uncommon: 1 + rod.tier * 0.14 + luckBonus * 0.5,
        rare: 1 + rod.tier * 0.24 + luckBonus * 0.9,
        epic: 1 + rod.tier * 0.3 + luckBonus * 1.15,
        legendary: 1 + rod.tier * 0.38 + luckBonus * 1.4,
      },
    },
  });

  const skills = Array.isArray(member.skills) ? member.skills : [];
  const mult = skills.includes("lucky_net") && Math.random() < 0.35 ? 2 : 1;
  const shareRatio = Math.max(0.1, Math.min(1.0, (member.sharePct ?? 50) / 100));
  const ownerCut = Math.max(2, Math.round(fish.value * shareRatio * 0.72 * mult));
  island.vaultMoney = (island.vaultMoney || 0) + ownerCut;

  member.catches = (member.catches || 0) + mult;
  let leveledUp = false;
  let newSkillId = null;
  const need = crewCatchesToNext(member.level);
  if (member.catches >= need) {
    member.catches -= need;
    member.level += 1;
    leveledUp = true;
    const newTier = getCrewGearTier(member.level);
    if (newTier > (member.rodIdx ?? 0)) {
      member.rodIdx = newTier;
      member.lineIdx = newTier;
    }
    if (!Array.isArray(member.skills)) member.skills = [];
    if (member.level % 3 === 0 && member.skills.length < 4) {
      const deepBias = Math.min(1, Math.hypot(island.x || 0, island.z || 0) / 1600);
      const rolled = rollRandomCrewSkill(member.skills, deepBias);
      if (rolled) {
        member.skills.push(rolled);
        newSkillId = rolled;
      }
    }
  }
  return { ownerCut, leveledUp, newSkillId };
}

/** Collects all accumulated island owner revenue from a Custom Safe Island! */
export function collectIslandVault(island) {
  const amt = Math.floor(island?.vaultMoney || 0);
  if (amt <= 0) return 0;
  island.vaultMoney = 0;
  S.profile.money += amt;
  S.stats.earned += amt;
  emitMoney(amt);
  saveGame();
  return amt;
}

/**
 * Registers a ship-bow monster ram kill as real fish catches!
 * Deeper sea zones award MORE fish catches per ram (Zone 2: +2, Zone 3: +4, Zone 4+: +8 up to +12 in extreme depths).
 * Fish are added directly into S.inventory (sell on Safe Islands!), increment S.stats.catches, and grant XP.
 */
export function registerRamHunt(seaTier = 2, distanceM = 400) {
  const baseByTier = seaTier <= 1 ? 1 : seaTier === 2 ? 2 : seaTier === 3 ? 4 : 8;
  const extraDeep = distanceM > 1900 ? Math.min(4, Math.floor((distanceM - 1900) / 350)) : 0;
  const rawCount = baseByTier + extraDeep;
  const cap = getBagCapacity();
  const room = Math.max(0, cap - S.inventory.length);
  const count = Math.min(rawCount, room);
  if (count <= 0) {
    return { count: 0, capFull: true, cap, totalXp: 0, totalValue: 0 };
  }

  const locId = seaTier <= 1 ? "lake" : seaTier === 2 ? "river" : seaTier === 3 ? "pier" : "ocean";
  const loc = LOCATION_BY_ID[locId] || LOCATION_BY_ID.river;
  const stats = getStats();

  let totalXp = 0;
  let totalValue = 0;
  for (let i = 0; i < count; i++) {
    const fish = rollFish({
      location: loc,
      seaTier,
      zone: seaTier >= 3 ? "deep" : "mid",
      hours: 22,
      weather: S.world.weather || "clear",
      bait: stats.bait,
    });
    S.inventory.push({
      speciesId: fish.speciesId,
      sizeCm: fish.sizeCm,
      weightKg: fish.weightKg,
      value: fish.value,
    });
    S.stats.catches += 1;
    totalXp += Math.round(fish.xp * 0.75);
    totalValue += fish.value;

    const entry = S.journal[fish.speciesId];
    if (!entry) {
      S.journal[fish.speciesId] = {
        count: 1,
        bestSize: fish.sizeCm,
        bestWeight: fish.weightKg,
        first: Date.now(),
        crowns: { large: false, small: false },
      };
      events.emit("journal:new", { speciesId: fish.speciesId });
    } else {
      entry.count += 1;
    }
  }

  addXp(totalXp);
  events.emit("inventory");
  saveGame();
  return { count, totalXp, totalValue };
}

/**
 * Automated crew member catch:
 * - Uses crew member's own auto-upgraded Rod & Line depth, luckPct, and lucky_net double-catch skill!
 * - Splits member.sharePct (10%..100%) of the fish's value into the captain's catch bag (sellable on Safe Islands).
 * - Crew levels up with catch count, automatically upgrades their Rod & Line on milestone levels,
 *   AND unlocks a new random special skill every 3 levels (Lv.3, Lv.6, Lv.9, Lv.12)!
 */
export function registerCrewCatch(member, loc) {
  const cap = getBagCapacity();
  if (S.inventory.length >= cap) {
    return { skippedFull: true, cap };
  }
  const rod = GEAR.rods[member.rodIdx] || GEAR.rods[0];
  const line = GEAR.lines[member.lineIdx] || GEAR.lines[0];
  const zone = line.maxDepthM >= 45 ? "deep" : line.maxDepthM >= 25 ? "mid" : "shallow";
  const luckBonus = (member.luckPct ?? 0) / 100;
  const crewBait = {
    biteSpeed: 1,
    bias: {
      common: 1,
      uncommon: 1 + rod.tier * 0.12 + luckBonus * 0.5,
      rare: 1 + rod.tier * 0.22 + luckBonus * 0.9,
      epic: 1 + rod.tier * 0.28 + luckBonus * 1.15,
      legendary: 1 + rod.tier * 0.35 + luckBonus * 1.4,
    },
  };

  const { doubleCatchChance } = getCrewTeamBonuses(S.crew);
  const doubleCatch = doubleCatchChance > 0 && Math.random() < doubleCatchChance;
  const catchCount = Math.min(doubleCatch ? 2 : 1, Math.max(0, cap - S.inventory.length));
  const shareRatio = Math.max(0.1, Math.min(1.0, (member.sharePct ?? 50) / 100));

  let lastFish = null;
  let totalShareVal = 0;
  for (let i = 0; i < catchCount; i++) {
    const fish = rollFish({
      location: loc,
      seaTier: getVoyageZone(S.vessel.distance).maxFishSizeTier,
      zone,
      hours: 22,
      weather: S.world.weather || "clear",
      bait: crewBait,
    });
    const shareValue = Math.max(1, Math.round(fish.value * shareRatio));
    S.inventory.push({
      speciesId: fish.speciesId,
      sizeCm: fish.sizeCm,
      weightKg: fish.weightKg,
      value: shareValue,
      crewName: member.name,
      sharePct: Math.round(shareRatio * 100),
    });
    S.stats.catches += 1;
    lastFish = fish;
    totalShareVal += shareValue;
  }

  member.catches = (member.catches || 0) + catchCount;
  let leveledUp = false;
  let upgradedGear = false;
  let newSkillId = null;
  const need = crewCatchesToNext(member.level);
  if (member.catches >= need) {
    member.catches -= need;
    member.level += 1;
    leveledUp = true;
    const newTier = getCrewGearTier(member.level);
    if (newTier > (member.rodIdx ?? 0)) {
      member.rodIdx = newTier;
      member.lineIdx = newTier;
      upgradedGear = true;
    }
    // Unlock a brand-new random special skill every 3 levels (up to 4 skills max)!
    if (!Array.isArray(member.skills)) member.skills = [];
    if (member.level % 3 === 0 && member.skills.length < 4) {
      const deepBias = Math.min(1, (S.vessel?.distance ?? 0) / 1600);
      const rolled = rollRandomCrewSkill(member.skills, deepBias);
      if (rolled) {
        member.skills.push(rolled);
        newSkillId = rolled;
      }
    }
  }

  if (lastFish) addXp(Math.max(4, Math.round(lastFish.xp * 0.45 * catchCount)));
  events.emit("inventory");
  saveGame();
  return { fish: lastFish, shareValue: totalShareVal, leveledUp, upgradedGear, newSkillId, doubleCatch: catchCount > 1 };
}

export const BARREL_SELL_PRICE = 55;

export function sellBarrelsOnIsland() {
  if (!S.world?.onIsland) return 0;
  const n = S.materials?.barrel ?? 0;
  if (n <= 0) return 0;
  const total = Math.round(n * BARREL_SELL_PRICE * getSellMultiplier());
  S.materials.barrel = 0;
  S.profile.money += total;
  S.stats.earned += total;
  emitMoney(total);
  events.emit("materials");
  saveGame();
  return total;
}

export const inventoryValue = () => Math.round(S.inventory.reduce((sum, f) => sum + f.value, 0) * getSellMultiplier());

export function sellFishAt(index) {
  const fish = S.inventory[index];
  if (!fish) return 0;
  S.inventory.splice(index, 1);
  const payout = Math.round(fish.value * getSellMultiplier());
  S.profile.money += payout;
  S.stats.earned += payout;
  emitMoney(payout);
  events.emit("inventory");
  saveGame();
  return payout;
}

export function sellAll() {
  const kept = [];
  let total = 0;
  const mult = getSellMultiplier();
  for (const fish of S.inventory) {
    if (fish?.tavernTrophy) {
      kept.push(fish);
    } else {
      total += Math.round((fish?.value || 0) * mult);
    }
  }
  if (total <= 0) return 0;
  S.inventory.length = 0;
  S.inventory.push(...kept);
  S.profile.money += total;
  S.stats.earned += total;
  emitMoney(total);
  events.emit("inventory");
  events.emit("fish:sold", { total });
  saveGame();
  return total;
}

export function buyGear(catKey, index) {
  const item = GEAR[catKey]?.[index];
  if (!item) return { ok: false, reason: "未知装备" };
  if (S.gear.owned[catKey].includes(index)) return { ok: false, reason: "已经拥有" };
  if (S.profile.level < item.level) return { ok: false, reason: `需要达到 Lv.${item.level}` };
  if (S.profile.money < item.price) return { ok: false, reason: "金币不足" };
  S.profile.money -= item.price;
  S.gear.owned[catKey].push(index);
  S.gear.equipped[catKey] = index;
  emitMoney(-item.price);
  events.emit("gear");
  saveGame();
  return { ok: true, item };
}

export function equipGear(catKey, index) {
  if (!S.gear.owned[catKey]?.includes(index)) return false;
  S.gear.equipped[catKey] = index;
  events.emit("gear");
  saveGame();
  return true;
}

export function canUnlockLocation(loc) {
  if (S.world.unlocked.includes(loc.id)) return { ok: false, reason: "已解锁" };
  if (S.profile.level < loc.unlock.level) return { ok: false, reason: `需要达到 Lv.${loc.unlock.level}` };
  if (S.profile.money < loc.unlock.cost) return { ok: false, reason: "金币不足" };
  return { ok: true };
}

export function unlockLocation(loc) {
  const check = canUnlockLocation(loc);
  if (!check.ok) return check;
  S.profile.money -= loc.unlock.cost;
  S.world.unlocked.push(loc.id);
  emitMoney(-loc.unlock.cost);
  events.emit("toast", { msg: `已解锁新水域：${loc.name}！`, kind: "gold" });
  saveGame();
  return { ok: true };
}

export function registerFleetFish(fish, { hold = false, crewName = null, sharePct = 100, skipSave = false } = {}) {
  const cap = getBagCapacity();
  const sp = FISH_BY_ID[fish.speciesId];
  const crown = sp ? getSizeCrown(sp, fish.sizeCm) : null;
  const canStore = !hold && S.inventory.length < cap;
  const finalValue = crewName ? Math.max(1, Math.round(fish.value * Math.max(0.1, Math.min(1.0, sharePct / 100)))) : fish.value;
  if (canStore) {
    S.inventory.push({
      speciesId: fish.speciesId,
      sizeCm: fish.sizeCm,
      weightKg: fish.weightKg,
      value: finalValue,
      ...(crown ? { crown } : {}),
      ...(fish.letter ? { letter: fish.letter } : {}),
      ...(fish.reefCatch ? { reefId: fish.reefCatch.reefId } : {}),
      ...(fish.contractSite ? { contractSite: fish.contractSite } : {}),
      ...(crewName ? { crewName, sharePct } : {}),
    });
  }

  const entry = S.journal[fish.speciesId];
  const isNew = !entry;
  let isRecord = false;
  if (isNew) {
    S.journal[fish.speciesId] = {
      count: 1,
      bestSize: fish.sizeCm,
      bestWeight: fish.weightKg,
      first: Date.now(),
      crowns: { large: crown === "large", small: crown === "small" },
    };
    events.emit("journal:new", { speciesId: fish.speciesId });
  } else {
    entry.count += 1;
    if (!entry.crowns) entry.crowns = { large: false, small: false };
    if (crown === "large") entry.crowns.large = true;
    if (crown === "small") entry.crowns.small = true;
    if (fish.sizeCm > entry.bestSize) {
      entry.bestSize = fish.sizeCm;
      entry.bestWeight = Math.max(entry.bestWeight, fish.weightKg);
      isRecord = true;
    }
  }

  S.stats.catches += 1;
  if (fish.sizeCm > S.stats.bestSize) {
    S.stats.bestSize = fish.sizeCm;
    S.stats.bestSpecies = fish.speciesId;
  }

  const knowledge = recordFishKnowledgeDiscovery(S, fish.speciesId, fish.letter);
  if (knowledge.discovered) events.emit("knowledge:discovered", knowledge);

  if (!skipSave) {
    events.emit("inventory");
    saveGame();
  }
  return {
    stored: canStore,
    isNew,
    isRecord,
    crown,
    knowledge,
    fish: { ...fish, value: finalValue, crown },
  };
}

/** Dedicated teahouse gift acquisition: adds 1 owned fish WITHOUT fake wild-catch stats, XP, crowns, or salvage! */
export function grantTeahouseGiftFish(gift, { skipSave = false } = {}) {
  if (!gift || !FISH_BY_ID[gift.speciesId]) return { ok: false, reason: "invalid_species" };
  const cap = getBagCapacity();
  if (S.inventory.length >= cap) return { ok: false, reason: "bag_full" };
  const uid = `fish_${(S._invSeq = (S._invSeq || 1) + 1)}`;
  const item = {
    uid,
    speciesId: gift.speciesId,
    sizeCm: gift.sizeCm,
    weightKg: gift.weightKg,
    value: gift.value,
    source: "teahouse_gift",
    ...(gift.letter ? { letter: gift.letter } : {}),
  };
  S.inventory.push(item);
  if (!skipSave) {
    events.emit("inventory");
    saveGame();
  }
  return { ok: true, item };
}
