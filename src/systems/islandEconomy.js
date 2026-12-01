// GAMEPLAY_02 — Island Construction, Production vs Decoration Economy, Crops,
// Bedrock/Lighthouse Upgrades, Revenue Reinvestment, and Sea Monster Knowledge Immunity.
// Pure portable ES module (zero DOM/BOM, zero globalThis) — 100% WeChat Mini Game compatible.

import { registerLighthouse } from "./chartFog.js";

export const FACILITY_ROLES = Object.freeze({
  DECORATIVE: "DECORATIVE",
  PRODUCTION: "PRODUCTION",
});

/**
 * Single authoritative classification of decorative creations vs real production facilities.
 * Prevents craft-and-sell infinite gold exploits: decorative creations are strictly non-resellable
 * and never generate passive coin yields; only time-gated production facilities yield harvestables.
 */
export const ISLAND_FACILITY_CATALOG = Object.freeze({
  // Pure decorative / aesthetic / living-world items (non-resellable, zero passive gold)
  TREE: Object.freeze({ id: "TREE", role: FACILITY_ROLES.DECORATIVE, label: "装饰树木", resellable: false, sellValue: 0, producesYield: false }),
  FLOWER: Object.freeze({ id: "FLOWER", role: FACILITY_ROLES.DECORATIVE, label: "观赏花朵", resellable: false, sellValue: 0, producesYield: false }),
  HOUSE: Object.freeze({ id: "HOUSE", role: FACILITY_ROLES.DECORATIVE, label: "海岛民居", resellable: false, sellValue: 0, producesYield: false }),
  TABLE: Object.freeze({ id: "TABLE", role: FACILITY_ROLES.DECORATIVE, label: "木桌", resellable: false, sellValue: 0, producesYield: false }),
  LAMP: Object.freeze({ id: "LAMP", role: FACILITY_ROLES.DECORATIVE, label: "路灯", resellable: false, sellValue: 0, producesYield: false }),
  CAT: Object.freeze({ id: "CAT", role: FACILITY_ROLES.DECORATIVE, label: "海岛猫咪", resellable: false, sellValue: 0, producesYield: false }),
  DOG: Object.freeze({ id: "DOG", role: FACILITY_ROLES.DECORATIVE, label: "海岛小狗", resellable: false, sellValue: 0, producesYield: false }),
  // Real time-gated production facilities (bounded daily yield, storage cap, no instant loop)
  FISH_FARM: Object.freeze({ id: "FISH_FARM", role: FACILITY_ROLES.PRODUCTION, label: "鱼苗培育渔场", resellable: false, sellValue: 0, producesYield: true, unitValue: 25 }),
  CROP_PLOT: Object.freeze({ id: "CROP_PLOT", role: FACILITY_ROLES.PRODUCTION, label: "海岛农田", resellable: false, sellValue: 0, producesYield: true, unitValue: 18 }),
  APPLE_ORCHARD: Object.freeze({ id: "APPLE_ORCHARD", role: FACILITY_ROLES.PRODUCTION, label: "苹果主题果园", resellable: false, sellValue: 0, producesYield: true, unitValue: 24 }),
});

export const ISLAND_UPGRADE_COSTS = Object.freeze({
  bedrock: Object.freeze({ material: "bedrock", amount: 1, fallbackStone: 12, label: "加固保护基岩" }),
  lighthouse: Object.freeze({ material: "stone", amount: 10, crystalBonus: 0, radius: 190, label: "建造岛屿灯塔" }),
});

const MAX_CATCHUP_MS = 72 * 3600 * 1000;
const CROP_CYCLE_MS = 6 * 3600 * 1000; // 4 cycles per day

export function classifyFacilityRole(kindOrModelId) {
  const key = String(kindOrModelId || "").trim().toUpperCase();
  const entry = ISLAND_FACILITY_CATALOG[key];
  if (entry) return entry;
  return Object.freeze({
    id: key || "UNKNOWN",
    role: FACILITY_ROLES.DECORATIVE,
    label: "装饰造物",
    resellable: false,
    sellValue: 0,
    producesYield: false,
  });
}

export function ensureIslandEconomyState(S, now = Date.now()) {
  if (!S || typeof S !== "object") return null;
  if (!S.islandCrops || typeof S.islandCrops !== "object") S.islandCrops = {};
  if (!S.cropStorage || typeof S.cropStorage !== "object") S.cropStorage = {};
  if (Array.isArray(S.customIslands)) {
    for (const isl of S.customIslands) {
      if (isl?.id && !S.islandCrops[isl.id]) {
        S.islandCrops[isl.id] = createDefaultCropPlot(isl, now);
      }
    }
  }
  return S.islandCrops;
}

export function createDefaultCropPlot(island, now = Date.now()) {
  const word = String(island?.word || "").toUpperCase();
  const isAppleTheme = word === "APPLE";
  return {
    islandId: island.id,
    facilityId: isAppleTheme ? "APPLE_ORCHARD" : "CROP_PLOT",
    cropId: isAppleTheme ? "apple" : "sea_berry",
    cropName: isAppleTheme ? "海风苹果" : "海岛浆果",
    plots: isAppleTheme ? 4 : 3,
    yieldPerDay: isAppleTheme ? 8 : 6,
    storageCapacity: 40,
    pendingHarvest: 0,
    unitValue: isAppleTheme ? 24 : 18,
    lastSettledAt: now,
  };
}

/**
 * Time-gated, capped crop growth settlement (no instant craft-sell exploit).
 */
export function settleIslandCrops(S, islandId, now = Date.now()) {
  ensureIslandEconomyState(S, now);
  const plot = S.islandCrops?.[islandId];
  if (!plot) return null;
  if (now <= (plot.lastSettledAt || 0)) return plot;

  const elapsed = Math.min(MAX_CATCHUP_MS, Math.max(0, now - plot.lastSettledAt));
  const cycles = Math.floor(elapsed / CROP_CYCLE_MS);
  if (cycles <= 0) return plot;

  const yieldPerCycle = Math.max(1, Math.floor(plot.yieldPerDay / 4));
  const added = Math.min(plot.storageCapacity - (plot.pendingHarvest || 0), cycles * yieldPerCycle);
  if (added > 0) {
    plot.pendingHarvest = (plot.pendingHarvest || 0) + added;
  }
  plot.lastSettledAt += cycles * CROP_CYCLE_MS;
  return plot;
}

/**
 * Harvests grown island crops into S.cropStorage (separate from wild fish inventory so crops never fake catches).
 */
export function harvestIslandCrops(S, islandId, now = Date.now()) {
  const plot = settleIslandCrops(S, islandId, now);
  if (!plot || (plot.pendingHarvest || 0) <= 0) {
    return { ok: true, harvested: 0, cropId: plot?.cropId || null, plot };
  }
  const count = plot.pendingHarvest;
  if (!S.cropStorage || typeof S.cropStorage !== "object") S.cropStorage = {};
  S.cropStorage[plot.cropId] = (S.cropStorage[plot.cropId] || 0) + count;
  plot.pendingHarvest = 0;
  return { ok: true, harvested: count, cropId: plot.cropId, cropName: plot.cropName, totalStored: S.cropStorage[plot.cropId], plot };
}

/**
 * Sells harvested island crops for coins that can reinvest into breakwater/fry/bedrock/lighthouse upgrades.
 */
export function sellHarvestedCrops(S, cropId = null) {
  if (!S || !S.cropStorage || typeof S.cropStorage !== "object") {
    return { ok: true, soldCount: 0, earnedGold: 0 };
  }
  const targetIds = cropId ? [cropId] : Object.keys(S.cropStorage);
  let soldCount = 0;
  let earnedGold = 0;
  for (const cid of targetIds) {
    const qty = Math.max(0, Math.floor(S.cropStorage[cid] || 0));
    if (qty <= 0) continue;
    const unitVal = cid === "apple" ? 24 : 18;
    soldCount += qty;
    earnedGold += qty * unitVal;
    S.cropStorage[cid] = 0;
  }
  if (earnedGold > 0 && S.profile) {
    S.profile.money = (S.profile.money || 0) + earnedGold;
    S.profile.earned = (S.profile.earned || 0) + earnedGold;
  }
  return { ok: true, soldCount, earnedGold };
}

/**
 * Installs Bedrock Protection on a custom island (halves siege damage & restores integrity to 100).
 */
export function buildIslandBedrock(S, island) {
  if (!S || !island?.isCustom) return { ok: false, reason: "INVALID_ISLAND" };
  if (island.bedrockProtected) return { ok: false, reason: "ALREADY_BUILT" };
  if (!S.materials || typeof S.materials !== "object") S.materials = {};

  const cost = ISLAND_UPGRADE_COSTS.bedrock;
  if ((S.materials.bedrock || 0) >= cost.amount) {
    S.materials.bedrock -= cost.amount;
  } else if ((S.materials.stone || 0) >= cost.fallbackStone) {
    S.materials.stone -= cost.fallbackStone;
  } else {
    return { ok: false, reason: "INSUFFICIENT_MATERIALS" };
  }

  island.bedrockProtected = true;
  island.siege = { ...(island.siege || { clock: 0, remaining: 0, wave: 0 }), integrity: 100 };
  return { ok: true, island };
}

/**
 * Builds a Lighthouse on a custom island and registers it in chartFog.js to reveal Black Sea fog.
 */
export function buildIslandLighthouse(S, island) {
  if (!S || !island?.isCustom) return { ok: false, reason: "INVALID_ISLAND" };
  if (island.lighthouseBuilt) return { ok: false, reason: "ALREADY_BUILT" };
  if (!S.materials || typeof S.materials !== "object") S.materials = {};

  const cost = ISLAND_UPGRADE_COSTS.lighthouse;
  if ((S.materials.stone || 0) < cost.amount) {
    return { ok: false, reason: "INSUFFICIENT_STONE" };
  }
  S.materials.stone -= cost.amount;
  island.lighthouseBuilt = true;
  const lh = registerLighthouse(S, {
    id: `lh_${island.id}`,
    islandId: island.id,
    name: `${island.name || "自建岛"}灯塔`,
    x: island.x,
    z: island.z + (island.islandOffsetZ || 0),
    radius: cost.radius,
    active: true,
  });
  return { ok: true, island, lighthouse: lh };
}

/**
 * Applies sea monster / hostile fish siege damage to an island while STRICTLY guaranteeing
 * that permanent English knowledge (S.creationKnowledge, S.fishKnowledge, S.codex) is never destroyed.
 */
export function applyIslandSiegeDamage(S, island, rawDamage = 10) {
  if (!island || !island.isCustom) return { ok: false, reason: "INVALID_ISLAND" };
  if (!island.siege) island.siege = { integrity: 100, clock: 0, remaining: 0, wave: 0 };
  const mult = island.bedrockProtected ? 0.5 : 1.0;
  const dmg = Math.max(1, Math.round(rawDamage * mult));
  island.siege.integrity = Math.max(0, (island.siege.integrity ?? 100) - dmg);
  return {
    ok: true,
    appliedDamage: dmg,
    integrity: island.siege.integrity,
    bedrockProtected: Boolean(island.bedrockProtected),
    knowledgePreserved: true,
  };
}
