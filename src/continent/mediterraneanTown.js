// 《疯狂捉英鱼 / Crazy EngFish》Central Continent V2 — Wave 2B · Batch 3
// Mediterranean Coastal Town, Medieval Supply-Chain Market, Seaside Teahouse,
// Leisure Plaza (Hopscotch + Ball Toss), and Rooftop Parkour Exploration.
//
// Zero-conflict continent module registered via `registerContinentModule("mediterraneanTown", ...)`.
// Uses Wave 1B CC0 Meshopt+WebP GLBs through `ctx.loadAsset(...)` exclusively for all buildings,
// market stalls, arches, trees, bushes, flowers, lamps, benches, carts, and cargo clusters.

import * as THREE from "three";
import { registerContinentModule } from "./continentHub.js";
import { CONTINENT_DISTRICT_BY_ID } from "../data/centralContinentLayout.js";
import { BuildingPartType, buildingColliders } from "../systems/buildingColliderRegistry.js";
import { S, events, machine, isGameplayPhase } from "../state/gameState.js";
import { saveGame } from "../state/saveLoad.js";
import { audio } from "../audio/audioManager.js";
import { isEditableInput } from "../systems/interactionRouter.js";
import {
  ensureCreationKnowledgeState,
  grantKnowledge,
  KNOWLEDGE_SOURCE,
} from "../systems/creationKnowledge.js";

// =========================================================================
// 1. MODULE CONSTANTS, MARKET PRODUCTION CHAINS & OUTER-ISLAND TRADE SLOTS
// =========================================================================

const D_MARKET = CONTINENT_DISTRICT_BY_ID.medieval_market;
const D_TOWN = CONTINENT_DISTRICT_BY_ID.mediterranean_town;

/**
 * Core Medieval Harbor Market producer stalls ("真实生产关系") + 3 live Outer-Island Reserve Slots
 * ready for Wave 3 (`continentLivingWorld.js` / `islandGrowthV3.js`) real-time deliveries.
 */
export const MEDIEVAL_MARKET_STALLS = Object.freeze([
  Object.freeze({
    id: "stall_fisherman",
    assetId: "town/market_canvas_stall_blue",
    name: "海港渔民鲜鱼摊",
    en: "Fisherman's Catch Stall",
    guild: "深水港渔民公会",
    icon: "🐟",
    x: -54,
    z: -206,
    rotY: 0.72,
    scale: 1.04,
    role: "producer",
    supplyChain: "深水港晨捕（06:00出海 → 18:00归港卸货）→ 碎冰鱼篓直供集市",
    goodsNote: "支持当场出售背包鲜鱼换取金币，并补给海风鱼干与结实渔绳。",
    items: Object.freeze([
      Object.freeze({ id: "fish_jerky", name: "海风鲜鱼干", en: "DRIED FISH", price: 18, rewardType: "snack", desc: "渔民日晒秘制，出海垂钓必备口粮", stock: 12 }),
      Object.freeze({ id: "harbor_rope", name: "海港加粗渔绳", en: "ROPE", price: 24, rewardType: "material", matKey: "rope", matQty: 2, desc: "造船厂与渔船通用麻绳 ×2", stock: 10 }),
      Object.freeze({ id: "repair_timber", name: "码头修船备木", en: "WOOD", price: 22, rewardType: "material", matKey: "wood", matQty: 2, desc: "港湾潮汐烘干木板 ×2", stock: 10 }),
    ]),
    acceptsPlayerFishSale: true,
  }),
  Object.freeze({
    id: "stall_farmer_baker",
    assetId: "town/market_canvas_stall",
    name: "农夫小麦与面包坊",
    en: "Farmer's Wheat & Bakery Stall",
    guild: "丘陵农田 × 风车工坊",
    icon: "🥖",
    x: -14,
    z: -206,
    rotY: -0.72,
    scale: 1.04,
    role: "producer",
    supplyChain: "丘陵牧场收割（WHEAT）→ 西风车工坊磨粉（MILL）→ 柴窑现烤（BREAD）",
    goodsNote: "连接田园丘陵与港口城镇的暖胃烘焙摊，随手买一份热腾腾的麦香面包。",
    items: Object.freeze([
      Object.freeze({ id: "sea_salt_bread", name: "金麦海盐圆面包", en: "BREAD", price: 14, rewardType: "snack", desc: "风车鲜磨小麦面粉烘烤，香脆松软", stock: 16 }),
      Object.freeze({ id: "olive_honey_cake", name: "橄榄蜂蜜小饼", en: "HONEY CAKE", price: 20, rewardType: "snack", desc: "地中海山丘花蜜与初榨橄榄油制成", stock: 12 }),
      Object.freeze({ id: "wheat_sack", name: "风车磨坊麦袋", en: "WHEAT", price: 26, rewardType: "material", matKey: "nature", matQty: 2, desc: "饱满金麦与自然香草素材 ×2", stock: 8 }),
    ]),
    acceptsPlayerFishSale: false,
  }),
  Object.freeze({
    id: "stall_carpenter",
    assetId: "town/market_canvas_stall",
    name: "木匠家具与造船木坊",
    en: "Carpenter's Furniture & Timber Stall",
    guild: "森林溪谷伐木 × 城镇木匠坊",
    icon: "🪑",
    x: -60,
    z: -226,
    rotY: 1.38,
    scale: 1.02,
    role: "producer",
    supplyChain: "森林溪谷原木顺流而下 → 造船厂精选橡木 → 家具、长椅与船用木桶",
    goodsNote: "为居民街道、海边茶馆与出海船队供应橡木料与储货酒桶。",
    items: Object.freeze([
      Object.freeze({ id: "oak_planks", name: "精选造船橡木", en: "OAK WOOD", price: 28, rewardType: "material", matKey: "wood", matQty: 3, desc: "高密度橡木船板与建筑木料 ×3", stock: 12 }),
      Object.freeze({ id: "harbor_barrel", name: "铁箍海港货桶", en: "BARREL", price: 32, rewardType: "material", matKey: "barrel", matQty: 1, desc: "密封防潮，适合长途航海储货 ×1", stock: 8 }),
      Object.freeze({ id: "cypress_chair", name: "地中海彩绘木椅", en: "CHAIR", price: 35, rewardType: "decor", desc: "刷上爱琴蓝漆面的海景露台木椅纪念品", stock: 6 }),
    ]),
    acceptsPlayerFishSale: false,
  }),
  Object.freeze({
    id: "stall_blacksmith",
    assetId: "town/market_canvas_stall_blue",
    name: "铁匠海港工具铺",
    en: "Blacksmith's Harbor Tools Stall",
    guild: "海崖采石场 × 港湾锻造炉",
    icon: "⚒️",
    x: -8,
    z: -226,
    rotY: -1.38,
    scale: 1.02,
    role: "producer",
    supplyChain: "海崖石料与精铁矿 → 锻炉打制 → 船锚零件、鱼钩与木匠工具",
    goodsNote: "为渔民、木匠与远航拓荒者提供精铁与船用五金零件。",
    items: Object.freeze([
      Object.freeze({ id: "ship_rivets", name: "锻打船用铁件", en: "PART", price: 36, rewardType: "material", matKey: "part", matQty: 1, desc: "造船龙骨与舵机必备金属零件 ×1", stock: 10 }),
      Object.freeze({ id: "cliff_iron", name: "海崖精铁块", en: "IRON", price: 34, rewardType: "material", matKey: "iron", matQty: 2, desc: "锻打工具与航海锚链原料 ×2", stock: 10 }),
      Object.freeze({ id: "quarry_stone", name: "白崖砌石料", en: "STONE", price: 20, rewardType: "material", matKey: "stone", matQty: 3, desc: "地中海拱门与石阶通用石灰岩 ×3", stock: 14 }),
    ]),
    acceptsPlayerFishSale: false,
  }),
  // --- 3 Outer-Island Specialty Reserve Slots (Wave 3 live writeback!) ---
  Object.freeze({
    id: "outer_slot_cat_island",
    outerIslandKey: "cat_island",
    assetId: "town/market_canvas_stall_blue",
    name: "猫岛特产反哺货摊",
    en: "Cat Island Specialty Trade Slot",
    guild: "外海拓荒商船 · 猫岛航线",
    icon: "🐱",
    x: -52,
    z: -244,
    rotY: 0.22,
    scale: 0.98,
    role: "outer_island_slot",
    supplyChain: "外岛特产反哺槽位（待第 3–10 天外海猫岛商船返航补货，Wave 3 实时写入）",
    goodsNote: "预留给猫岛商船卸货的特色摊位：猫薄荷鱼干、手工绒线铃铛与招财猫木雕。",
    defaultItems: Object.freeze([
      Object.freeze({ id: "cat_dried_sardine", name: "猫岛酥脆小鱼干", en: "CAT FISH TREAT", price: 28, rewardType: "snack", desc: "猫岛渔村特产，连海鸥都眼馋的鲜香鱼干", stock: 0 }),
      Object.freeze({ id: "cat_yarn_bell", name: "猫岛海蓝铃铛挂饰", en: "CAT BELL", price: 42, rewardType: "decor", desc: "猫岛工匠编织的航海幸运挂饰", stock: 0 }),
    ]),
    acceptsPlayerFishSale: false,
  }),
  Object.freeze({
    id: "outer_slot_apple_island",
    outerIslandKey: "apple_island",
    assetId: "town/market_canvas_stall",
    name: "苹果岛特产反哺货摊",
    en: "Apple Island Specialty Trade Slot",
    guild: "外海拓荒商船 · 苹果岛航线",
    icon: "🍎",
    x: -34,
    z: -246,
    rotY: 0.0,
    scale: 0.98,
    role: "outer_island_slot",
    supplyChain: "外岛特产反哺槽位（待第 5–12 天外海苹果岛果园商船返航补货，Wave 3 实时写入）",
    goodsNote: "预留给苹果岛返航商船的果香摊位：蜜渍海风红苹果、黄金苹果派与果木香料。",
    defaultItems: Object.freeze([
      Object.freeze({ id: "honey_red_apple", name: "苹果岛蜜渍红苹果", en: "RED APPLE", price: 24, rewardType: "snack", desc: "阳光海风滋养的脆甜红苹果", stock: 0 }),
      Object.freeze({ id: "golden_apple_pie", name: "海风苹果酥派", en: "APPLE PIE", price: 38, rewardType: "snack", desc: "苹果岛果农与大陆面包坊联名烘烤", stock: 0 }),
    ]),
    acceptsPlayerFishSale: false,
  }),
  Object.freeze({
    id: "outer_slot_botanical_island",
    outerIslandKey: "botanical_island",
    assetId: "town/market_canvas_stall_blue",
    name: "植物岛特产反哺货摊",
    en: "Botanical Island Specialty Trade Slot",
    guild: "外海拓荒商船 · 植物岛航线",
    icon: "🌿",
    x: -16,
    z: -244,
    rotY: -0.22,
    scale: 0.98,
    role: "outer_island_slot",
    supplyChain: "外岛特产反哺槽位（待第 8–15 天外海植物岛花匠商船返航补货，Wave 3 实时写入）",
    goodsNote: "预留给植物岛商船的翠绿花坊槽位：海蓝迷迭香茶、向日葵花种与发光苔藓灯。",
    defaultItems: Object.freeze([
      Object.freeze({ id: "rosemary_sea_tea", name: "植物岛迷迭香花茶", en: "HERBAL TEA", price: 30, rewardType: "snack", desc: "海边茶馆最爱的清新草本拼配茶包", stock: 0 }),
      Object.freeze({ id: "sunflower_bundle", name: "植物岛晴阳向日葵束", en: "SUNFLOWER", price: 36, rewardType: "material", matKey: "nature", matQty: 3, desc: "高阶植物造物与装饰原料 ×3", stock: 0 }),
    ]),
    acceptsPlayerFishSale: false,
  }),
]);

// =========================================================================
// 2. ARCHITECTURAL SPECS FOR MEDITERRANEAN HOUSES, ARCHWAYS & ROOFTOP ROUTES
// =========================================================================

/**
 * Local collider & walkable rooftop calibration derived directly from Wave 1B GLB sub-mesh bounds.
 * Every house keeps `wallTop = roofDeckY - 0.14` so solid wall OBBs block street clipping
 * while NEVER snagging the player's feet on the walkable rooftop surface!
 */
const HOUSE_PROFILES = Object.freeze({
  "town/mediterranean_house_a": Object.freeze({
    wallW: 3.85,
    wallD: 5.55,
    wallH: 4.9,
    roofW: 4.25,
    roofD: 5.95,
    roofY: 5.25,
    balcony: Object.freeze({ x: -0.72, y: 2.75, z: 2.85, w: 2.2, d: 1.4 }),
  }),
  "town/mediterranean_house_b": Object.freeze({
    wallW: 6.45,
    wallD: 3.95,
    wallH: 4.5,
    roofW: 6.75,
    roofD: 4.25,
    roofY: 4.85,
    balcony: Object.freeze({ x: 1.55, y: 4.85, z: 0.0, w: 3.55, d: 4.1 }),
  }),
  "town/mediterranean_house_c": Object.freeze({
    wallW: 6.05,
    wallD: 4.85,
    wallH: 4.75,
    roofW: 6.35,
    roofD: 5.15,
    roofY: 5.1,
    balcony: Object.freeze({ x: 0.05, y: 2.45, z: 2.15, w: 4.8, d: 1.75 }),
  }),
  "town/mediterranean_house_d": Object.freeze({
    wallW: 5.85,
    wallD: 6.15,
    wallH: 5.05,
    roofW: 6.15,
    roofD: 6.45,
    roofY: 5.4,
    balcony: Object.freeze({ x: 0.0, y: 3.45, z: 2.65, w: 3.2, d: 1.55 }),
  }),
});

/**
 * Curated terraced Mediterranean residential neighborhood across 3 elevation tiers.
 * Every coordinate is terrain-sampled and kept clear of MOUNTAIN_SKATE_ROAD & connector roads.
 * Parkour houses (`parkour: true`) include continuous stepped stair access, terrace balconies,
 * and timber/tile rooftop connector walkways so every rooftop stays <= 5.6m above local ground!
 */
export const MEDITERRANEAN_HOUSES = Object.freeze([
  // --- Tier 1: 下街海景露台 (Seaside Lower Terrace, y ≈ 16.4..17.6m) ---
  { id: "house_seaside_teahouse", assetId: "town/mediterranean_house_c", x: -30, z: -278, rotY: 0.06, scale: 0.92, tier: 1, parkour: true, role: "teahouse", label: "海边茶馆" },
  { id: "house_t1_e1", assetId: "town/mediterranean_house_b", x: -46, z: -278, rotY: -0.08, scale: 0.88, tier: 1, parkour: true, label: "下街海景露台宅" },
  { id: "house_t1_e2", assetId: "town/mediterranean_house_a", x: -60, z: -278, rotY: 0.12, scale: 0.88, tier: 1, parkour: true, label: "下街白墙花房" },
  { id: "house_t1_e3", assetId: "town/mediterranean_house_d", x: -42, z: -296, rotY: -0.18, scale: 0.88, tier: 1, parkour: true, label: "阶梯藤蔓民居" },
  { id: "house_t1_e4", assetId: "town/mediterranean_house_a", x: -62, z: -296, rotY: 0.05, scale: 0.86, tier: 1, parkour: true, label: "石巷红瓦小屋" },
  { id: "house_t1_w1", assetId: "town/mediterranean_house_d", x: -178, z: -282, rotY: 0.24, scale: 0.90, tier: 1, parkour: false, label: "西海角织帆人家" },
  { id: "house_t1_w2", assetId: "town/mediterranean_house_b", x: -198, z: -280, rotY: 0.14, scale: 0.88, tier: 1, parkour: false, label: "西湾眺望露台宅" },
  { id: "house_t1_w3", assetId: "town/mediterranean_house_c", x: -222, z: -286, rotY: 0.32, scale: 0.88, tier: 1, parkour: false, label: "海风面包作坊" },

  // --- Tier 2: 中街拱门广场 (Mid-Town Leisure Plaza, y ≈ 23.8..25.2m) ---
  { id: "house_t2_p1", assetId: "town/mediterranean_house_b", x: -80, z: -348, rotY: -1.42, scale: 0.90, tier: 2, parkour: true, label: "广场东侧钟亭露台宅" },
  { id: "house_t2_p2", assetId: "town/mediterranean_house_a", x: -82, z: -364, rotY: -1.55, scale: 0.88, tier: 2, parkour: true, label: "广场东巷花窗宅" },
  { id: "house_t2_p3", assetId: "town/mediterranean_house_d", x: -102, z: -378, rotY: 0.04, scale: 0.90, tier: 2, parkour: true, label: "中街北廊红瓦大宅" },
  { id: "house_t2_p4", assetId: "town/mediterranean_house_c", x: -120, z: -378, rotY: -0.05, scale: 0.88, tier: 2, parkour: true, label: "广场手工陶艺铺" },
  { id: "house_t2_p5", assetId: "town/mediterranean_house_b", x: -140, z: -366, rotY: 1.48, scale: 0.88, tier: 2, parkour: true, label: "广场西侧拱窗露台宅" },
  { id: "house_t2_p6", assetId: "town/mediterranean_house_a", x: -138, z: -348, rotY: 1.35, scale: 0.86, tier: 2, parkour: true, label: "跳格子旁海风居" },
  { id: "house_t2_e1", assetId: "town/mediterranean_house_c", x: -56, z: -358, rotY: -0.35, scale: 0.88, tier: 2, parkour: false, label: "东坡橄榄油坊" },
  { id: "house_t2_w1", assetId: "town/mediterranean_house_d", x: -164, z: -356, rotY: 0.42, scale: 0.88, tier: 2, parkour: false, label: "西坡石墙小院" },

  // --- Tier 3: 上街钟楼高台 (Upper Belvedere & Rooftop Crown, y ≈ 31.8..32.0m) ---
  { id: "house_t3_c1", assetId: "town/mediterranean_house_b", x: -130, z: -434, rotY: 0.05, scale: 0.92, tier: 3, parkour: true, label: "上街观海钟楼露台" },
  { id: "house_t3_c2", assetId: "town/mediterranean_house_d", x: -148, z: -436, rotY: -0.06, scale: 0.90, tier: 3, parkour: true, label: "上街海景之巅大宅" },
  { id: "house_t3_c3", assetId: "town/mediterranean_house_a", x: -164, z: -434, rotY: 0.14, scale: 0.88, tier: 3, parkour: true, label: "高台画师阁楼" },
  { id: "house_t3_c4", assetId: "town/mediterranean_house_c", x: -182, z: -436, rotY: 0.02, scale: 0.90, tier: 3, parkour: true, label: "上街古海图工坊" },
  { id: "house_t3_c5", assetId: "town/mediterranean_house_b", x: -200, z: -434, rotY: -0.10, scale: 0.90, tier: 3, parkour: true, label: "西高台星象露台宅" },
  { id: "house_t3_c6", assetId: "town/mediterranean_house_a", x: -112, z: -436, rotY: -0.22, scale: 0.88, tier: 3, parkour: false, label: "东高台晴空花舍" },
  { id: "house_t3_c7", assetId: "town/mediterranean_house_d", x: -222, z: -442, rotY: 0.28, scale: 0.88, tier: 3, parkour: false, label: "风车望海庭院" },
]);

/** Iconic stone stair archways framing Market Entrance, Tier 1→2 ascent, Plaza Gateway, and Tier 2→3 Crown! */
export const TOWN_STONE_ARCHWAYS = Object.freeze([
  { id: "arch_market_south", x: -28, z: -186, rotY: 0.0, scale: 1.0, hasRoofWalk: true, label: "中世纪集市迎宾拱门" },
  { id: "arch_market_to_town", x: -44, z: -260, rotY: 0.08, scale: 0.96, hasRoofWalk: true, label: "海景下街石阶拱门" },
  { id: "arch_t1_to_t2", x: -82, z: -322, rotY: -0.22, scale: 0.96, hasRoofWalk: true, label: "中街飞檐拱桥" },
  { id: "arch_plaza_west", x: -148, z: -338, rotY: 0.55, scale: 0.94, hasRoofWalk: false, label: "欢乐广场西石拱门" },
  { id: "arch_t2_to_t3", x: -136, z: -406, rotY: 0.05, scale: 0.98, hasRoofWalk: true, label: "上街高台登顶石拱" },
  { id: "arch_t3_west", x: -204, z: -418, rotY: 0.18, scale: 0.94, hasRoofWalk: false, label: "星象高台石阶拱门" },
]);

/**
 * 7 Hidden Rooftop Exploration Chests (5-8 chests with lost-word unlocks & gold coin rewards).
 * Every chest sits atop a reachable walkable rooftop/archway bridge along our stair+balcony+walkway parkour routes!
 */
export const ROOFTOP_EXPLORATION_CHESTS = Object.freeze([
  Object.freeze({
    id: "chest_market_arch",
    name: "集市拱廊秘匣",
    locationHint: "中世纪集市南入口石拱门顶层",
    anchorType: "archway",
    anchorId: "arch_market_south",
    offsetX: 0.0,
    offsetZ: 0.0,
    coins: 45,
    wordId: "HARBOR",
    wordZh: "海港",
    lore: "古海商留在集市拱廊石缝中的航海铜徽，镌刻着失传古词 HARBOR。",
  }),
  Object.freeze({
    id: "chest_teahouse_roof",
    name: "海边茶馆飞檐宝箱",
    locationHint: "下街海边茶馆红瓦屋顶露台",
    anchorType: "house",
    anchorId: "house_seaside_teahouse",
    offsetX: 0.2,
    offsetZ: -0.3,
    coins: 55,
    wordId: "LANTERN",
    wordZh: "提灯",
    lore: "茶馆老掌柜年轻时夜航收藏的琥珀提灯匣，记录着古词 LANTERN。",
  }),
  Object.freeze({
    id: "chest_lower_terrace",
    name: "下街白墙露台宝箱",
    locationHint: "下街白墙花房与海景露台屋顶连廊",
    anchorType: "house",
    anchorId: "house_t1_e2",
    offsetX: 0.0,
    offsetZ: 0.2,
    coins: 60,
    wordId: "COMPASS",
    wordZh: "罗盘",
    lore: "面朝阳光大沙滩的屋顶瓦檐下，静静躺着一枚刻有 COMPASS 的黄铜罗盘。",
  }),
  Object.freeze({
    id: "chest_arch_bridge",
    name: "中街飞檐拱桥秘匣",
    locationHint: "下街通往中街广场的石拱桥顶",
    anchorType: "archway",
    anchorId: "arch_t1_to_t2",
    offsetX: 0.0,
    offsetZ: 0.0,
    coins: 70,
    wordId: "BRIDGE",
    wordZh: "石桥",
    lore: "连接两层海港阶梯的石桥顶藏着昔日石匠留下的铭文 BRIDGE。",
  }),
  Object.freeze({
    id: "chest_plaza_roof",
    name: "欢乐广场红瓦秘宝",
    locationHint: "俯瞰跳格子与投球广场的北廊红瓦大宅屋顶",
    anchorType: "house",
    anchorId: "house_t2_p3",
    offsetX: 0.0,
    offsetZ: 0.2,
    coins: 80,
    wordId: "BELL",
    wordZh: "钟声",
    lore: "每逢海风拂过便隐约作响的青铜屋檐风铃匣，解封古词 BELL。",
  }),
  Object.freeze({
    id: "chest_upper_craft",
    name: "上街古海图屋脊宝箱",
    locationHint: "上街高台古海图工坊屋顶",
    anchorType: "house",
    anchorId: "house_t3_c4",
    offsetX: 0.0,
    offsetZ: -0.2,
    coins: 95,
    wordId: "ANCHOR",
    wordZh: "船锚",
    lore: "海图绘制师藏在屋脊砖瓦间的铁锚银匣，封存着失传航海词 ANCHOR。",
  }),
  Object.freeze({
    id: "chest_belvedere_crown",
    name: "地中海海景之巅秘宝",
    locationHint: "上街最高观海大宅屋顶制高点",
    anchorType: "house",
    anchorId: "house_t3_c2",
    offsetX: 0.0,
    offsetZ: 0.0,
    coins: 120,
    wordId: "STAR",
    wordZh: "星辰",
    lore: "站在全镇最高的红瓦屋顶眺望大海，启封先驱观星秘匣与古词 STAR！",
  }),
]);

// =========================================================================
// 3. PERSISTENT STATE & LIVE WAVE 3 OUTER-ISLAND TRADE API
// =========================================================================

const _marketListeners = new Set();

export function ensureContinentTownState(stateObj = S) {
  if (!stateObj || typeof stateObj !== "object") {
    return {
      foundChests: [],
      masterBonusClaimed: false,
      hopscotchBestSec: null,
      hopscotchWins: 0,
      ballTossBestStreak: 0,
      ballTossHits: 0,
      teahouseVisits: 0,
      marketTrades: 0,
      outerSlots: {},
    };
  }
  if (!stateObj.continentTown || typeof stateObj.continentTown !== "object") {
    stateObj.continentTown = {};
  }
  const st = stateObj.continentTown;
  if (!Array.isArray(st.foundChests)) st.foundChests = [];
  if (typeof st.masterBonusClaimed !== "boolean") st.masterBonusClaimed = false;
  if (typeof st.hopscotchWins !== "number") st.hopscotchWins = 0;
  if (typeof st.ballTossBestStreak !== "number") st.ballTossBestStreak = 0;
  if (typeof st.ballTossHits !== "number") st.ballTossHits = 0;
  if (typeof st.teahouseVisits !== "number") st.teahouseVisits = 0;
  if (typeof st.marketTrades !== "number") st.marketTrades = 0;
  if (!st.outerSlots || typeof st.outerSlots !== "object") st.outerSlots = {};

  // Ensure the 3 reserved outer-island specialty slots always exist cleanly
  for (const stall of MEDIEVAL_MARKET_STALLS) {
    if (stall.role !== "outer_island_slot") continue;
    const key = stall.outerIslandKey;
    if (!st.outerSlots[key] || typeof st.outerSlots[key] !== "object") {
      st.outerSlots[key] = {
        slotId: stall.id,
        outerIslandKey: key,
        connected: false,
        islandDay: 0,
        shipName: "",
        updatedAt: 0,
        items: stall.defaultItems.map((it) => ({ ...it })),
      };
    }
  }
  return st;
}

/**
 * Wave 3 Real-Time Outer-Island Writeback API:
 * Call `updateOuterIslandSpecialtySlot("cat_island", { connected: true, islandDay: 5, shipName: "海猫商船", items: [...] })`
 * from Wave 3 (`continentLivingWorld.js` / `islandGrowthV3.js`) to populate market stalls in real time!
 */
export function updateOuterIslandSpecialtySlot(outerIslandKey, payload = {}, stateObj = S) {
  const st = ensureContinentTownState(stateObj);
  const slot = st.outerSlots[outerIslandKey];
  if (!slot) return { ok: false, reason: "UNKNOWN_OUTER_SLOT" };

  if (typeof payload.connected === "boolean") slot.connected = payload.connected;
  else slot.connected = true;
  if (typeof payload.islandDay === "number") slot.islandDay = payload.islandDay;
  if (typeof payload.shipName === "string") slot.shipName = payload.shipName;
  if (Array.isArray(payload.items) && payload.items.length > 0) {
    slot.items = payload.items.map((it, idx) => ({
      id: String(it.id || `${outerIslandKey}_item_${idx}`),
      name: String(it.name || "外岛特产"),
      en: String(it.en || "SPECIALTY"),
      price: Math.max(1, Math.round(Number(it.price) || 25)),
      rewardType: it.rewardType || "snack",
      matKey: it.matKey || null,
      matQty: Math.max(1, Math.round(Number(it.matQty) || 1)),
      desc: String(it.desc || "由外海拓荒商船运抵中央大陆集市"),
      stock: Math.max(0, Math.round(Number(it.stock) || 0)),
    }));
  } else if (typeof payload.addStock === "number" && payload.addStock > 0) {
    for (const item of slot.items) {
      item.stock = Math.max(0, (item.stock || 0) + Math.round(payload.addStock));
    }
  }
  slot.updatedAt = Date.now();
  for (const fn of _marketListeners) {
    try {
      fn({ outerIslandKey, slot });
    } catch {}
  }
  return { ok: true, slot };
}

export function getMarketSupplyState(stateObj = S) {
  const st = ensureContinentTownState(stateObj);
  const hour = Number(stateObj?.world?.hour ?? 10);
  const marketOpen = hour >= 6 && hour < 22;
  const phaseLabel = hour < 6
    ? "清晨备货中（06:00 开市）"
    : hour < 10
      ? "晨捕初上 · 渔获最鲜"
      : hour < 17
        ? "日间旺市 · 产供销全开"
        : hour < 22
          ? "黄昏归港 · 渔船卸货热卖"
          : "夜间歇市 · 仅海边茶馆与路灯亮起";
  return {
    marketOpen,
    hour,
    phaseLabel,
    producerStalls: MEDIEVAL_MARKET_STALLS.filter((s) => s.role === "producer").length,
    outerSlots: st.outerSlots,
    totalTrades: st.marketTrades,
  };
}

export function registerMarketListener(fn) {
  if (typeof fn === "function") _marketListeners.add(fn);
  return () => _marketListeners.delete(fn);
}

// =========================================================================
// 4. SHARED MATERIALS & PROCEDURAL CANVAS TEXTURES (ACCENTS ONLY — NO FAKE HOUSES!)
// =========================================================================

const BOX_GEO = new THREE.BoxGeometry(1, 1, 1);

function createHopscotchTexture() {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, 512, 1024);

  // Warm Mediterranean travertine runner shadow base
  ctx.fillStyle = "rgba(218, 198, 162, 0.42)";
  ctx.fillRect(36, 24, 440, 976);

  const cells = [
    { n: 1, x: 186, y: 880, w: 140, h: 108, col: "#e7b97c" },
    { n: 2, x: 186, y: 762, w: 140, h: 108, col: "#72b7d9" },
    { n: 3, x: 186, y: 644, w: 140, h: 108, col: "#e69a73" },
    { n: 4, x: 108, y: 526, w: 140, h: 108, col: "#85c79e" },
    { n: 5, x: 264, y: 526, w: 140, h: 108, col: "#f2cd74" },
    { n: 6, x: 186, y: 408, w: 140, h: 108, col: "#72b7d9" },
    { n: 7, x: 108, y: 290, w: 140, h: 108, col: "#e69a73" },
    { n: 8, x: 264, y: 290, w: 140, h: 108, col: "#85c79e" },
    { n: 9, x: 186, y: 172, w: 140, h: 108, col: "#e7b97c" },
    { n: 10, x: 156, y: 44, w: 200, h: 118, col: "#f7d469", crown: true },
  ];

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const c of cells) {
    ctx.fillStyle = c.col;
    ctx.strokeStyle = "#fff8ea";
    ctx.lineWidth = 8;
    ctx.beginPath();
    if (c.crown) {
      ctx.arc(c.x + c.w * 0.5, c.y + c.h * 0.58, 92, Math.PI, 0, false);
      ctx.lineTo(c.x + c.w, c.y + c.h);
      ctx.lineTo(c.x, c.y + c.h);
      ctx.closePath();
    } else {
      ctx.roundRect(c.x, c.y, c.w, c.h, 14);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#2d2a26";
    ctx.font = "bold 56px sans-serif";
    ctx.fillText(String(c.n), c.x + c.w * 0.5, c.y + c.h * 0.54);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSharedAccentMaterials() {
  return {
    invisCollider: new THREE.MeshBasicMaterial({ visible: false }),
    stoneStep: new THREE.MeshStandardMaterial({ color: 0xd8cab1, roughness: 0.86, metalness: 0.04 }),
    stoneTrim: new THREE.MeshStandardMaterial({ color: 0xbfa987, roughness: 0.84, metalness: 0.05 }),
    timberWalkway: new THREE.MeshStandardMaterial({ color: 0x9c6b43, roughness: 0.80, metalness: 0.05 }),
    terracottaPad: new THREE.MeshStandardMaterial({ color: 0xc96c4c, roughness: 0.78, metalness: 0.05 }),
    chestWood: new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.72, metalness: 0.1 }),
    chestGold: new THREE.MeshStandardMaterial({ color: 0xf4c44e, roughness: 0.34, metalness: 0.65, emissive: 0x6b4708, emissiveIntensity: 0.35 }),
    chestBeacon: new THREE.MeshBasicMaterial({ color: 0xffe073, transparent: true, opacity: 0.88 }),
    lampGlow: new THREE.MeshBasicMaterial({ color: 0xffd57e, transparent: true, opacity: 0.0 }),
    targetBasket: new THREE.MeshStandardMaterial({ color: 0xc97b42, roughness: 0.82, metalness: 0.06 }),
    targetRim: new THREE.MeshStandardMaterial({ color: 0x2d8cc4, roughness: 0.55, metalness: 0.1 }),
    tossBall: new THREE.MeshStandardMaterial({ color: 0xef5350, roughness: 0.45, metalness: 0.08 }),
    slotReady: new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 }),
    slotActive: new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.90 }),
    hopMarker: new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
  };
}

// =========================================================================
// 5. DOM UI CONTROLLERS (MARKET TRADE MODAL, TEAHOUSE, PLAZA GAMES, TOAST)
// =========================================================================

class MediterraneanTownUI {
  constructor() {
    this.active = false;
    this.activeStallId = null;
    this.overlay = null;
    this.promptEl = null;
    this.toastEl = null;
    this._toastTimer = 0;
    this._currentPromptTarget = null;
    if (typeof document !== "undefined") {
      this._ensureDom();
    }
  }

  _ensureDom() {
    if (!document.body) return;
    // 1. Floating Mediterranean Proximity Action Pill (clickable for mobile/touch AND synced with B key)
    let pill = document.getElementById("continent-town-prompt");
    if (!pill) {
      pill = document.createElement("button");
      pill.id = "continent-town-prompt";
      pill.type = "button";
      pill.className = "hidden";
      pill.style.cssText = [
        "position:fixed",
        "left:50%",
        "bottom:118px",
        "transform:translateX(-50%)",
        "z-index:42",
        "padding:9px 18px",
        "border-radius:999px",
        "border:1.5px solid rgba(255,232,175,0.88)",
        "background:linear-gradient(135deg, rgba(22,52,78,0.92), rgba(34,84,116,0.92))",
        "color:#fff9eb",
        "font-size:14px",
        "font-weight:700",
        "letter-spacing:0.3px",
        "box-shadow:0 8px 24px rgba(12,32,52,0.38)",
        "cursor:pointer",
        "backdrop-filter:blur(8px)",
        "max-width:90vw",
        "white-space:nowrap",
        "overflow:hidden",
        "text-overflow:ellipsis",
      ].join(";");
      pill.addEventListener("click", () => {
        if (this._currentPromptTarget && typeof this._currentPromptTarget.interact === "function") {
          this._currentPromptTarget.interact();
        }
      });
      document.body.appendChild(pill);
    }
    this.promptEl = pill;

    // 2. Non-blocking Mediterranean Toast Banner
    let toast = document.getElementById("continent-town-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "continent-town-toast";
      toast.className = "hidden";
      toast.style.cssText = [
        "position:fixed",
        "left:50%",
        "top:76px",
        "transform:translateX(-50%)",
        "z-index:65",
        "padding:10px 20px",
        "border-radius:14px",
        "border:1.5px solid rgba(255,214,122,0.9)",
        "background:linear-gradient(135deg, rgba(24,46,68,0.94), rgba(39,77,108,0.94))",
        "color:#fff8e6",
        "font-size:14px",
        "font-weight:600",
        "box-shadow:0 10px 28px rgba(0,0,0,0.34)",
        "pointer-events:none",
        "max-width:88vw",
        "text-align:center",
      ].join(";");
      document.body.appendChild(toast);
    }
    this.toastEl = toast;

    // 3. Medieval Market & Town Dialogue Modal
    let ov = document.getElementById("continent-town-modal");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "continent-town-modal";
      ov.className = "mfm-overlay hidden";
      ov.style.zIndex = "72";
      ov.innerHTML = `
        <div class="mfm-card" style="max-width:580px;width:92vw;border:1.5px solid rgba(244,209,138,0.55);background:linear-gradient(165deg,rgba(19,43,66,0.97),rgba(13,30,48,0.98));color:#f8f3e6;">
          <div class="mfm-head" style="border-bottom:1px solid rgba(255,232,175,0.2);padding-bottom:8px;margin-bottom:10px;">
            <h3 id="ctm-title" style="margin:0;font-size:18px;color:#ffe6a8;">🏛️ 地中海集市</h3>
            <button id="ctm-close" class="btn btn-sm" type="button">关闭 (B)</button>
          </div>
          <div id="ctm-sub" style="font-size:12px;line-height:1.5;opacity:0.9;margin-bottom:10px;padding:8px 12px;border-radius:10px;background:rgba(255,255,255,0.07);"></div>
          <div id="ctm-body" style="max-height:380px;overflow:auto;display:flex;flex-direction:column;gap:8px;"></div>
        </div>
      `;
      document.body.appendChild(ov);
      ov.querySelector("#ctm-close")?.addEventListener("click", () => this.closeModal());
      ov.addEventListener("click", (e) => {
        if (e.target === ov) this.closeModal();
      });
    }
    this.overlay = ov;
  }

  setPrompt(target) {
    this._currentPromptTarget = target || null;
    if (!this.promptEl) return;
    if (!target || this.active) {
      this.promptEl.classList.add("hidden");
      return;
    }
    this.promptEl.textContent = target.prompt;
    this.promptEl.classList.remove("hidden");
  }

  toast(msg, durationSec = 3.2) {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove("hidden");
    this._toastTimer = durationSec;
  }

  tick(dt) {
    if (this._toastTimer > 0) {
      this._toastTimer = Math.max(0, this._toastTimer - dt);
      if (this._toastTimer <= 0 && this.toastEl) {
        this.toastEl.classList.add("hidden");
      }
    }
  }

  openModal({ title, subtitleHtml, bodyHtml, onBind }) {
    if (!this.overlay) return;
    this.active = true;
    const titleEl = this.overlay.querySelector("#ctm-title");
    const subEl = this.overlay.querySelector("#ctm-sub");
    const bodyEl = this.overlay.querySelector("#ctm-body");
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.innerHTML = subtitleHtml || "";
    if (bodyEl) {
      bodyEl.innerHTML = bodyHtml || "";
      if (typeof onBind === "function") onBind(bodyEl);
    }
    this.overlay.classList.remove("hidden");
    if (this.promptEl) this.promptEl.classList.add("hidden");
    if (typeof document !== "undefined" && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  closeModal() {
    this.active = false;
    this.activeStallId = null;
    if (this.overlay) this.overlay.classList.add("hidden");
  }

  dispose() {
    this.closeModal();
    this.promptEl?.remove();
    this.toastEl?.remove();
    this.overlay?.remove();
  }
}

// =========================================================================
// 6. COLLIDER & WALKABLE ROOFTOP / STAIR / ARCHWAY BUILDERS
// =========================================================================

/**
 * Registers an invisible OBB part in `buildingColliders` parented directly under `parentGroup`.
 * Automatically aligns with parent world position, rotation.y, and scale!
 */
function updateHierarchyWorldMatrices(obj) {
  let top = obj;
  while (top?.parent) top = top.parent;
  top?.updateMatrixWorld?.(true);
}

function addLocalObbPart(parentGroup, mat, buildingId, partId, {
  type = BuildingPartType.WALL,
  x = 0,
  y = 0,
  z = 0,
  w = 1,
  h = 1,
  d = 1,
  rotY = 0,
  playerCollision = true,
  cameraCollision = true,
  npcObstacle = true,
  walkable = false,
  ceilingCollision = false,
}) {
  const m = new THREE.Mesh(BOX_GEO, mat);
  m.name = partId;
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  if (rotY) m.rotation.y = rotY;
  m.castShadow = false;
  m.receiveShadow = false;
  parentGroup.add(m);
  updateHierarchyWorldMatrices(parentGroup);
  buildingColliders.registerSolidBox(m, parentGroup, {
    id: partId,
    buildingId,
    type,
    playerCollision,
    cameraCollision,
    npcObstacle,
    walkable,
    ceilingCollision,
  });
  return m;
}

/**
 * Builds a visible stepped Mediterranean stone staircase with walkable OBB treads (each step <= 0.48m,
 * strictly inside `PlayerController`'s `maxStepHeight = 0.65m` so walking up is silky smooth!).
 */
function buildWalkableStairFlight(parent, mats, buildingId, stairId, {
  startX,
  startY,
  startZ,
  endX,
  endY,
  endZ,
  width = 2.0,
  stepRise = 0.45,
}) {
  const grp = new THREE.Group();
  grp.name = stairId;
  parent.add(grp);

  const dx = endX - startX;
  const dy = endY - startY;
  const dz = endZ - startZ;
  const horizLen = Math.max(0.8, Math.hypot(dx, dz));
  const yaw = Math.atan2(dx, dz);
  const steps = Math.max(2, Math.ceil(Math.abs(dy) / Math.max(0.28, Math.min(0.50, stepRise))));
  const treadDepth = (horizLen / steps) + 0.24;

  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const topT = (i + 1) / steps;
    const sx = startX + dx * t;
    const sz = startZ + dz * t;
    const topY = startY + dy * topT;
    const stepThickness = Math.max(0.32, Math.abs(dy / steps) + 0.28);

    const mesh = new THREE.Mesh(BOX_GEO, i % 2 === 0 ? mats.stoneStep : mats.stoneTrim);
    mesh.position.set(sx, topY - stepThickness * 0.5, sz);
    mesh.scale.set(width, stepThickness, treadDepth);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grp.add(mesh);

    updateHierarchyWorldMatrices(grp);
    buildingColliders.registerSolidBox(mesh, grp, {
      id: `${stairId}_step_${i}`,
      buildingId,
      type: BuildingPartType.STAIRS,
      playerCollision: false,
      cameraCollision: false,
      npcObstacle: false,
      walkable: true,
      ceilingCollision: false,
    });
  }
  return grp;
}

/**
 * Builds a visible timber-and-terracotta Mediterranean rooftop footbridge connecting two elevated
 * rooftops / terraces / archways so players can dash or leap across roofs without falling through!
 */
function buildWalkableRooftopBridge(parent, mats, buildingId, bridgeId, {
  ax, ay, az,
  bx, by, bz,
  width = 1.9,
}) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const horizDist = Math.hypot(dx, dz);
  if (horizDist < 0.2) return null;

  // If height differs by more than 0.45m, automatically step the bridge cleanly!
  if (Math.abs(dy) > 0.45) {
    return buildWalkableStairFlight(parent, mats, buildingId, bridgeId, {
      startX: ax, startY: ay, startZ: az,
      endX: bx, endY: by, endZ: bz,
      width,
      stepRise: 0.42,
    });
  }

  const grp = new THREE.Group();
  grp.name = bridgeId;
  parent.add(grp);
  const yaw = Math.atan2(dx, dz);
  const midX = (ax + bx) * 0.5;
  const midY = (ay + by) * 0.5;
  const midZ = (az + bz) * 0.5;

  const plank = new THREE.Mesh(BOX_GEO, mats.timberWalkway);
  plank.position.set(midX, midY - 0.11, midZ);
  plank.scale.set(width, 0.22, horizDist + 0.6);
  plank.rotation.y = yaw;
  plank.castShadow = true;
  plank.receiveShadow = true;
  grp.add(plank);

  // Side timber trim rails (visual guide, non-blocking)
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(BOX_GEO, mats.stoneTrim);
    const rx = Math.cos(yaw) * side * (width * 0.46);
    const rz = -Math.sin(yaw) * side * (width * 0.46);
    rail.position.set(midX + rx, midY + 0.06, midZ + rz);
    rail.scale.set(0.12, 0.14, horizDist + 0.4);
    rail.rotation.y = yaw;
    grp.add(rail);
  }

  updateHierarchyWorldMatrices(grp);
  buildingColliders.registerSolidBox(plank, grp, {
    id: `${bridgeId}_deck`,
    buildingId,
    type: BuildingPartType.FLOOR,
    playerCollision: false,
    cameraCollision: false,
    npcObstacle: false,
    walkable: true,
    ceilingCollision: false,
  });
  return grp;
}

/** Builds a detailed Mediterranean brass-bound treasure chest with animated lid & floating compass beacon. */
function buildRooftopChestVisual(mats, chestSpec, isFound) {
  const g = new THREE.Group();
  g.name = `rooftop_chest_${chestSpec.id}`;

  // Stone/terracotta display plinth cushion
  const base = new THREE.Mesh(BOX_GEO, mats.chestWood);
  base.position.set(0, 0.26, 0);
  base.scale.set(0.92, 0.52, 0.62);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Brass corner straps
  for (const sx of [-0.36, 0.36]) {
    const band = new THREE.Mesh(BOX_GEO, mats.chestGold);
    band.position.set(sx, 0.26, 0);
    band.scale.set(0.08, 0.54, 0.65);
    g.add(band);
  }

  // Hinged lid pivot (opens smoothly when collected!)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.52, -0.31);
  const lid = new THREE.Mesh(BOX_GEO, mats.chestWood);
  lid.position.set(0, 0.12, 0.31);
  lid.scale.set(0.96, 0.24, 0.64);
  lid.castShadow = true;
  lidPivot.add(lid);
  const clasp = new THREE.Mesh(BOX_GEO, mats.chestGold);
  clasp.position.set(0, 0.05, 0.63);
  clasp.scale.set(0.18, 0.22, 0.06);
  lidPivot.add(clasp);
  lidPivot.rotation.x = isFound ? -1.18 : 0;
  g.add(lidPivot);

  // Floating golden compass-diamond beacon (visible from the street below when unopened!)
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.chestBeacon);
  beacon.position.set(0, 1.48, 0);
  beacon.visible = !isFound;
  g.add(beacon);

  g.userData.lidPivot = lidPivot;
  g.userData.beacon = beacon;
  return g;
}

// =========================================================================
// 7. MAIN CONTINENT MODULE FACTORY (`mediterraneanTown`)
// =========================================================================

export function createMediterraneanTown(ctx) {
  const group = new THREE.Group();
  group.name = "continent_mediterranean_town_v2";
  // Attach to `ctx.root` immediately so `updateMatrixWorld(true)` computes exact WORLD coordinates
  // for every OBB wall, stair tread, archway bridge, and walkable rooftop deck!
  if (ctx?.root) {
    ctx.root.add(group);
    updateHierarchyWorldMatrices(group);
  }

  const mats = createSharedAccentMaterials();
  const colliders = [];
  const occluders = [];
  const interactables = [];
  const registeredBuildingIds = [];
  const lampHalos = [];
  const outerSlotIndicators = new Map();
  const houseAnchors = new Map();
  const archwayAnchors = new Map();
  const chestRuntime = [];

  const townState = ensureContinentTownState(S);
  const ui = new MediterraneanTownUI();

  // Helper: sample exact continent terrain height at world (wx, wz)
  const groundY = (wx, wz) => {
    const res = ctx?.sampleHeight ? ctx.sampleHeight(wx, wz) : null;
    if (res && typeof res.y === "number" && Number.isFinite(res.y)) return res.y;
    const info = ctx?.sampleSurfaceInfo ? ctx.sampleSurfaceInfo(wx, wz) : null;
    return info && typeof info.y === "number" ? info.y : 11.5;
  };

  // Helper: async GLB placer via `ctx.loadAsset(...)` (Wave 1B CC0 Meshopt+WebP GLBs)
  let disposed = false;
  const attachGlb = (parentNode, assetId, { x = 0, y = 0, z = 0, rotY = 0, scale = 1 } = {}, onLoaded = null) => {
    if (!ctx?.loadAsset) return;
    ctx.loadAsset(assetId, { scale }).then((model) => {
      if (disposed || !model || !parentNode.parent) return;
      model.position.set(x, y, z);
      if (rotY) model.rotation.y = rotY;
      parentNode.add(model);
      occluders.push(model);
      if (typeof onLoaded === "function") onLoaded(model);
    }).catch(() => {});
  };

  // -----------------------------------------------------------------------
  // A. MEDIEVAL HARBOR MARKET (`medieval_market`, y ≈ 11.5m)
  // -----------------------------------------------------------------------
  const marketGroup = new THREE.Group();
  marketGroup.name = "district_medieval_market";
  group.add(marketGroup);

  const marketState = {
    openStallModal: (stallSpec) => openMarketStallModal(stallSpec),
    updateOuterIslandSlot: (outerKey, payload) => {
      const res = updateOuterIslandSpecialtySlot(outerKey, payload, S);
      if (res.ok) {
        syncOuterSlotVisuals();
        saveGame();
      }
      return res;
    },
    getSupplyState: () => getMarketSupplyState(S),
    stalls: MEDIEVAL_MARKET_STALLS,
  };

  function syncOuterSlotVisuals() {
    const st = ensureContinentTownState(S);
    for (const [key, ind] of outerSlotIndicators.entries()) {
      const slot = st.outerSlots[key];
      const hasStock = Boolean(slot?.connected && slot.items?.some((it) => (it.stock || 0) > 0));
      ind.material = hasStock ? mats.slotActive : mats.slotReady;
    }
  }

  function sellBackpackFishAtStall() {
    const inv = Array.isArray(S?.inventory) ? S.inventory : [];
    if (!inv.length) {
      ui.toast("🎒 背包里目前没有待出售的鲜鱼，去阳光大沙滩或深水港钓几条吧！", 3.0);
      return 0;
    }
    let earned = 0;
    const count = inv.length;
    for (const fish of inv) {
      const val = Math.max(8, Math.round(Number(fish?.value ?? fish?.price ?? 15)));
      earned += val;
    }
    inv.length = 0;
    if (S?.profile) {
      S.profile.money = Math.max(0, (S.profile.money || 0) + earned);
    }
    const st = ensureContinentTownState(S);
    st.marketTrades += 1;
    audio.play("coin");
    saveGame();
    events.emit?.("money", S?.profile?.money || 0);
    ui.toast(`🐟 已在海港渔民摊售出 ${count} 条鲜鱼，进账 +${earned} 🪙！`, 3.6);
    return earned;
  }

  function buyMarketItem(stallSpec, item, isOuterSlot) {
    const money = Number(S?.profile?.money ?? 0);
    const curStock = Number(item.stock ?? 0);
    if (curStock <= 0) {
      ui.toast("⛵ 该特产暂未到货，等待外海拓荒商船返航补给！", 3.0);
      return false;
    }
    if (money < item.price) {
      ui.toast(`🪙 金币不足：需要 ${item.price} 🪙，当前拥有 ${money} 🪙`, 2.8);
      return false;
    }
    S.profile.money = money - item.price;
    if (isOuterSlot) {
      item.stock = Math.max(0, curStock - 1);
    }
    if (item.rewardType === "material" && item.matKey && S?.materials) {
      S.materials[item.matKey] = (S.materials[item.matKey] || 0) + (item.matQty || 1);
    }
    const st = ensureContinentTownState(S);
    st.marketTrades += 1;
    audio.play("coin");
    saveGame();
    events.emit?.("money", S.profile.money);
    ui.toast(`🛍️ 已购入【${item.name}】(-${item.price} 🪙) · 感谢支持${stallSpec.guild}！`, 3.4);
    syncOuterSlotVisuals();
    openMarketStallModal(stallSpec);
    return true;
  }

  function openMarketStallModal(stallSpec) {
    const st = ensureContinentTownState(S);
    const supply = getMarketSupplyState(S);
    const isOuter = stallSpec.role === "outer_island_slot";
    const outerData = isOuter ? st.outerSlots[stallSpec.outerIslandKey] : null;
    const itemList = isOuter ? (outerData?.items || []) : stallSpec.items;
    const myCoins = Number(S?.profile?.money ?? 0);
    const fishCount = Array.isArray(S?.inventory) ? S.inventory.length : 0;

    const statusBadge = isOuter
      ? (outerData?.connected
          ? `<span style="color:#6ee7b7;font-weight:700;">⛵ 已通航反哺（第 ${outerData.islandDay} 天 · ${outerData.shipName || "拓荒商船"}）</span>`
          : `<span style="color:#7dd3fc;font-weight:700;">🧭 外岛特产预留槽位（待外海拓荒商船返航写入）</span>`)
      : `<span style="color:#fde68a;font-weight:700;">☀️ ${supply.phaseLabel}</span>`;

    const subtitleHtml = `
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:4px;">
        <span><b>产供来源：</b>${stallSpec.guild}</span>
        <span>🪙 当前金币：<b>${myCoins}</b></span>
      </div>
      <div style="margin-bottom:4px;"><b>生产链条：</b>${stallSpec.supplyChain}</div>
      <div>${statusBadge}</div>
    `;

    let bodyHtml = `<div style="font-size:12px;opacity:0.86;margin-bottom:4px;">${stallSpec.goodsNote}</div>`;
    if (stallSpec.acceptsPlayerFishSale) {
      bodyHtml += `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 12px;border-radius:10px;background:rgba(56,189,248,0.14);border:1px solid rgba(125,211,252,0.35);">
          <div>
            <div style="font-weight:700;color:#bae6fd;">🐟 收购海港鲜鱼（背包现有 ${fishCount} 条）</div>
            <div style="font-size:12px;opacity:0.85;">渔民公会按市场价统一收购今日渔获</div>
          </div>
          <button class="btn btn-sm btn-primary" data-action="sell-fish" type="button" ${fishCount <= 0 ? "disabled" : ""}>全部卖出</button>
        </div>
      `;
    }

    bodyHtml += itemList.map((it, idx) => {
      const stockNum = Number(it.stock ?? 0);
      const disabled = stockNum <= 0 || myCoins < it.price || !supply.marketOpen;
      const btnLabel = !supply.marketOpen
        ? "夜间歇市"
        : stockNum <= 0
          ? "待商船补货"
          : `购买 ${it.price} 🪙`;
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 12px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,232,175,0.16);">
          <div>
            <div style="font-weight:700;color:#fff7e0;">${it.name} <span style="font-size:11px;opacity:0.7;font-weight:500;">${it.en || ""}</span></div>
            <div style="font-size:12px;opacity:0.84;">${it.desc} · 库存：<b>${stockNum}</b></div>
          </div>
          <button class="btn btn-sm ${disabled ? "" : "btn-primary"}" data-buy-idx="${idx}" type="button" ${disabled ? "disabled" : ""}>${btnLabel}</button>
        </div>
      `;
    }).join("");

    ui.activeStallId = stallSpec.id;
    ui.openModal({
      title: `${stallSpec.icon} ${stallSpec.name}`,
      subtitleHtml,
      bodyHtml,
      onBind: (bodyEl) => {
        bodyEl.querySelector('[data-action="sell-fish"]')?.addEventListener("click", () => {
          sellBackpackFishAtStall();
          openMarketStallModal(stallSpec);
        });
        bodyEl.querySelectorAll("[data-buy-idx]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const idx = Number(btn.getAttribute("data-buy-idx"));
            const targetItem = itemList[idx];
            if (targetItem) buyMarketItem(stallSpec, targetItem, isOuter);
          });
        });
      },
    });
  }

  // Place all 7 Medieval Market stalls (4 producer stalls + 3 outer-island specialty slots)
  for (const stall of MEDIEVAL_MARKET_STALLS) {
    const sy = groundY(stall.x, stall.z);
    const stallGrp = new THREE.Group();
    stallGrp.name = stall.id;
    stallGrp.position.set(stall.x, sy, stall.z);
    stallGrp.rotation.y = stall.rotY;
    marketGroup.add(stallGrp);

    attachGlb(stallGrp, stall.assetId, { scale: stall.scale });

    // Solid counter OBB in buildingColliders so players stand cleanly in front of the stall
    buildingColliders.registerBuilding(stallGrp, { id: stall.id, label: stall.name });
    registeredBuildingIds.push(stall.id);
    addLocalObbPart(stallGrp, mats.invisCollider, stall.id, `${stall.id}_counter_obb`, {
      type: BuildingPartType.COUNTER,
      x: 0,
      y: 0.72,
      z: 0,
      w: 2.75 * stall.scale,
      h: 1.44,
      d: 2.45 * stall.scale,
      playerCollision: true,
      cameraCollision: false,
      npcObstacle: true,
    });

    // Subtle glowing supply beacon on outer-island reserve slots (turns emerald when Wave 3 delivers!)
    if (stall.role === "outer_island_slot") {
      const ind = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.slotReady);
      ind.position.set(0, 3.35 * stall.scale, 0);
      stallGrp.add(ind);
      outerSlotIndicators.set(stall.outerIslandKey, ind);
    }

    // Register stall interactable (press B to view supply chain & trade)
    const frontX = stall.x + Math.sin(stall.rotY) * 2.2;
    const frontZ = stall.z + Math.cos(stall.rotY) * 2.2;
    interactables.push({
      id: stall.id,
      kind: "market_stall",
      role: stall.role,
      outerIslandKey: stall.outerIslandKey || null,
      label: stall.name,
      prompt: `${stall.icon} ${stall.name} · 按 B 查看/交易`,
      position: { x: frontX, y: sy, z: frontZ },
      radius: 3.6,
      maxDy: 2.8,
      interact: () => {
        audio.play("click");
        openMarketStallModal(stall);
        return true;
      },
    });
  }
  syncOuterSlotVisuals();

  // Market cargo crates, barrels & wooden supply carts (100% Wave 1B GLBs)
  const MARKET_CARGO = [
    { assetId: "town/cargo_crates_barrels", x: -58, z: -201, rotY: 0.4, scale: 1.05 },
    { assetId: "town/cargo_crates_barrels", x: -49, z: -201, rotY: -0.3, scale: 0.96 },
    { assetId: "town/cargo_crates_barrels", x: -9, z: -201, rotY: 1.1, scale: 1.05 },
    { assetId: "town/cargo_crates_barrels", x: -64, z: -232, rotY: 0.8, scale: 1.08 },
    { assetId: "town/cargo_crates_barrels", x: -4, z: -232, rotY: -0.6, scale: 1.08 },
    { assetId: "town/cargo_crates_barrels", x: -56, z: -249, rotY: 0.2, scale: 0.92 },
    { assetId: "town/cargo_crates_barrels", x: -12, z: -249, rotY: -0.5, scale: 0.92 },
    { assetId: "props/wooden_cart", x: -44, z: -195, rotY: 0.95, scale: 1.02 },
    { assetId: "props/wooden_cart", x: -65, z: -216, rotY: 0.15, scale: 1.00 },
    { assetId: "props/wooden_cart", x: -4, z: -216, rotY: -0.25, scale: 1.00 },
    { assetId: "props/wooden_cart", x: -20, z: -194, rotY: -1.1, scale: 1.02 },
  ];
  for (let i = 0; i < MARKET_CARGO.length; i++) {
    const c = MARKET_CARGO[i];
    const cy = groundY(c.x, c.z);
    attachGlb(marketGroup, c.assetId, { x: c.x, y: cy, z: c.z, rotY: c.rotY, scale: c.scale });
    colliders.push({ ox: c.x, oz: c.z, r: c.assetId.includes("cart") ? 1.15 : 0.92, minY: cy - 0.5, maxY: cy + 1.6 });
  }

  // -----------------------------------------------------------------------
  // B. MEDITERRANEAN TERRACED HOUSES (`mediterranean_town` — 3 Tiers + OBBs + Walkable Roofs)
  // -----------------------------------------------------------------------
  const townGroup = new THREE.Group();
  townGroup.name = "district_mediterranean_town";
  group.add(townGroup);

  for (const h of MEDITERRANEAN_HOUSES) {
    const hy = groundY(h.x, h.z);
    const prof = HOUSE_PROFILES[h.assetId] || HOUSE_PROFILES["town/mediterranean_house_a"];
    const hGrp = new THREE.Group();
    hGrp.name = h.id;
    // Seat house slightly into hillside (-0.18m) so foundations never float on terrace slopes
    const baseY = hy - 0.18;
    hGrp.position.set(h.x, baseY, h.z);
    hGrp.rotation.y = h.rotY;
    townGroup.add(hGrp);

    attachGlb(hGrp, h.assetId, { scale: h.scale });

    // Register authoritative rotated OBB wall + walkable rooftop deck!
    buildingColliders.registerBuilding(hGrp, { id: h.id, label: h.label });
    registeredBuildingIds.push(h.id);

    const wallW = prof.wallW * h.scale;
    const wallD = prof.wallD * h.scale;
    const roofLocalY = Math.min(5.35, prof.roofY * h.scale); // Always <= 5.35m above baseY (< 6.5m step-down safe!)
    const wallH = Math.max(2.6, roofLocalY - 0.16);

    // 1) Solid exterior walls OBB (blocks street clipping & camera pass-through, stops 0.16m below roof deck)
    addLocalObbPart(hGrp, mats.invisCollider, h.id, `${h.id}_wall_obb`, {
      type: BuildingPartType.WALL,
      x: 0,
      y: wallH * 0.5,
      z: 0,
      w: wallW,
      h: wallH,
      d: wallD,
      playerCollision: true,
      cameraCollision: true,
      npcObstacle: true,
      walkable: false,
    });

    // 2) Walkable rooftop deck OBB (every house roof can be climbed & walked on!)
    const roofW = prof.roofW * h.scale;
    const roofD = prof.roofD * h.scale;
    addLocalObbPart(hGrp, mats.invisCollider, h.id, `${h.id}_roof_walkable`, {
      type: BuildingPartType.FLOOR,
      x: 0,
      y: roofLocalY - 0.12,
      z: 0,
      w: roofW,
      h: 0.24,
      d: roofD,
      playerCollision: false,
      cameraCollision: false,
      npcObstacle: false,
      walkable: true,
      ceilingCollision: false,
    });

    // 3) Walkable front balcony / awning ledge (mid-elevation parkour stepping pad!)
    if (prof.balcony) {
      const bx = prof.balcony.x * h.scale;
      const by = prof.balcony.y * h.scale;
      const bz = prof.balcony.z * h.scale;
      addLocalObbPart(hGrp, mats.invisCollider, h.id, `${h.id}_balcony_walkable`, {
        type: BuildingPartType.FLOOR,
        x: bx,
        y: by - 0.10,
        z: bz,
        w: prof.balcony.w * h.scale,
        h: 0.20,
        d: prof.balcony.d * h.scale,
        playerCollision: false,
        cameraCollision: false,
        npcObstacle: false,
        walkable: true,
        ceilingCollision: false,
      });
    }

    houseAnchors.set(h.id, {
      spec: h,
      group: hGrp,
      x: h.x,
      z: h.z,
      baseY,
      roofWorldY: baseY + roofLocalY,
      roofW,
      roofD,
      rotY: h.rotY,
    });
  }

  // -----------------------------------------------------------------------
  // C. STONE STAIR ARCHWAYS (Walk-through Arch Passage + Climbable Roof Bridge!)
  // -----------------------------------------------------------------------
  const archGroup = new THREE.Group();
  archGroup.name = "town_stone_archways";
  group.add(archGroup);

  for (const a of TOWN_STONE_ARCHWAYS) {
    const ay = groundY(a.x, a.z);
    const aGrp = new THREE.Group();
    aGrp.name = a.id;
    const baseY = ay - 0.15;
    aGrp.position.set(a.x, baseY, a.z);
    aGrp.rotation.y = a.rotY;
    archGroup.add(aGrp);

    attachGlb(aGrp, "town/stone_archway_stairs", { scale: a.scale });

    buildingColliders.registerBuilding(aGrp, { id: a.id, label: a.label });
    registeredBuildingIds.push(a.id);

    const s = a.scale;
    const deckY = 4.65 * s;

    // Left & Right stone pillars (leaving crisp 3.1m wide open walkable arch passage in the middle!)
    for (const side of [-1, 1]) {
      addLocalObbPart(aGrp, mats.invisCollider, a.id, `${a.id}_pillar_${side < 0 ? "l" : "r"}`, {
        type: BuildingPartType.COLUMN,
        x: side * 2.45 * s,
        y: (deckY - 0.18) * 0.5,
        z: 0,
        w: 1.55 * s,
        h: deckY - 0.18,
        d: 3.6 * s,
        playerCollision: true,
        cameraCollision: true,
        npcObstacle: true,
        walkable: false,
      });
    }

    // Overhead arch lintel (ceiling clearance 3.4m so walking underneath is 100% open!)
    addLocalObbPart(aGrp, mats.invisCollider, a.id, `${a.id}_arch_header`, {
      type: BuildingPartType.DOOR_HEADER,
      x: 0,
      y: 3.92 * s,
      z: 0,
      w: 3.4 * s,
      h: 0.95 * s,
      d: 2.8 * s,
      playerCollision: false,
      cameraCollision: false,
      npcObstacle: false,
      walkable: false,
      ceilingCollision: true,
    });

    // Walkable archway top bridge deck!
    if (a.hasRoofWalk) {
      addLocalObbPart(aGrp, mats.invisCollider, a.id, `${a.id}_top_deck`, {
        type: BuildingPartType.FLOOR,
        x: 0,
        y: deckY - 0.12,
        z: 0,
        w: 6.5 * s,
        h: 0.24,
        d: 3.8 * s,
        playerCollision: false,
        cameraCollision: false,
        npcObstacle: false,
        walkable: true,
        ceilingCollision: false,
      });
    }

    archwayAnchors.set(a.id, {
      spec: a,
      group: aGrp,
      x: a.x,
      z: a.z,
      baseY,
      deckWorldY: baseY + deckY,
      rotY: a.rotY,
    });
  }

  // -----------------------------------------------------------------------
  // D. ROOFTOP PARKOUR ROUTES (Stepped Stone Stairs + Timber Sky-Bridges)
  // -----------------------------------------------------------------------
  const parkourGroup = new THREE.Group();
  parkourGroup.name = "town_rooftop_parkour_network";
  group.add(parkourGroup);
  buildingColliders.registerBuilding(parkourGroup, { id: "town_parkour_net", label: "地中海屋顶探索步道" });
  registeredBuildingIds.push("town_parkour_net");

  const connectAnchorRoofs = (idA, idB, bridgeId, width = 2.0) => {
    const a = houseAnchors.get(idA) || archwayAnchors.get(idA);
    const b = houseAnchors.get(idB) || archwayAnchors.get(idB);
    if (!a || !b) return;
    const ay = a.roofWorldY ?? a.deckWorldY;
    const by = b.roofWorldY ?? b.deckWorldY;
    buildWalkableRooftopBridge(parkourGroup, mats, "town_parkour_net", bridgeId, {
      ax: a.x, ay, az: a.z,
      bx: b.x, by, bz: b.z,
      width,
    });
  };

  // Route 1: Market South Archway climb (walk straight up stone side stairs onto arch top for Chest #1!)
  const mArch = archwayAnchors.get("arch_market_south");
  if (mArch) {
    const sx = mArch.x + 5.2;
    const sz = mArch.z - 5.4;
    buildWalkableStairFlight(parkourGroup, mats, "town_parkour_net", "stair_market_arch_entry", {
      startX: sx, startY: groundY(sx, sz), startZ: sz,
      endX: mArch.x + 2.4, endY: mArch.deckWorldY, endZ: mArch.z,
      width: 2.1,
      stepRise: 0.44,
    });
  }

  // Route 2: Tier 1 Seaside Teahouse -> House B -> House A -> House D -> Tier 1/2 Arch Bridge (Chests #2, #3, #4!)
  const thAnchor = houseAnchors.get("house_seaside_teahouse");
  if (thAnchor) {
    const sx = thAnchor.x + 6.4;
    const sz = thAnchor.z - 3.6;
    buildWalkableStairFlight(parkourGroup, mats, "town_parkour_net", "stair_teahouse_rooftop", {
      startX: sx, startY: groundY(sx, sz), startZ: sz,
      endX: thAnchor.x + 2.4, endY: thAnchor.roofWorldY, endZ: thAnchor.z,
      width: 2.1,
      stepRise: 0.44,
    });
  }
  connectAnchorRoofs("house_seaside_teahouse", "house_t1_e1", "bridge_t1_teahouse_b", 2.1);
  connectAnchorRoofs("house_t1_e1", "house_t1_e2", "bridge_t1_b_a", 2.0);
  connectAnchorRoofs("house_t1_e1", "house_t1_e3", "bridge_t1_b_d", 2.0);
  connectAnchorRoofs("house_t1_e2", "house_t1_e4", "bridge_t1_a_a4", 2.0);
  connectAnchorRoofs("house_t1_e3", "house_t1_e4", "bridge_t1_d_a4", 1.9);

  // Side stair from Tier 1/2 archway landing directly onto Archway Bridge & Mid-Town East Roofs
  const midArch = archwayAnchors.get("arch_t1_to_t2");
  if (midArch) {
    const sx = midArch.x + 5.8;
    const sz = midArch.z + 5.5;
    buildWalkableStairFlight(parkourGroup, mats, "town_parkour_net", "stair_arch_t1_t2_entry", {
      startX: sx, startY: groundY(sx, sz), startZ: sz,
      endX: midArch.x + 2.1, endY: midArch.deckWorldY, endZ: midArch.z,
      width: 2.1,
      stepRise: 0.44,
    });
  }

  // Route 3: Mid-Town Leisure Plaza Rooftop Ring (Chests #4 & #5!)
  connectAnchorRoofs("arch_t1_to_t2", "house_t2_p1", "bridge_arch_to_plaza_east", 2.0);
  connectAnchorRoofs("house_t2_p1", "house_t2_p2", "bridge_plaza_e1_e2", 2.0);
  connectAnchorRoofs("house_t2_p2", "house_t2_p3", "bridge_plaza_e2_n1", 2.0);
  connectAnchorRoofs("house_t2_p3", "house_t2_p4", "bridge_plaza_n1_n2", 2.0);
  connectAnchorRoofs("house_t2_p4", "house_t2_p5", "bridge_plaza_n2_w1", 2.0);
  connectAnchorRoofs("house_t2_p5", "house_t2_p6", "bridge_plaza_w1_w2", 2.0);

  // Plaza direct stair entry near Hopscotch & Ball-Toss Plaza so players can climb right onto Tier 2 roofs!
  const p1Anchor = houseAnchors.get("house_t2_p1");
  if (p1Anchor) {
    const sx = p1Anchor.x - 5.4;
    const sz = p1Anchor.z + 5.6;
    buildWalkableStairFlight(parkourGroup, mats, "town_parkour_net", "stair_plaza_rooftop_entry", {
      startX: sx, startY: groundY(sx, sz), startZ: sz,
      endX: p1Anchor.x - 1.8, endY: p1Anchor.roofWorldY, endZ: p1Anchor.z + 1.2,
      width: 2.0,
      stepRise: 0.44,
    });
  }

  // Route 4: Tier 3 Upper Belvedere Rooftop Crown Chain (Chests #6 & #7!)
  const upperArch = archwayAnchors.get("arch_t2_to_t3");
  if (upperArch) {
    const sx = upperArch.x + 5.6;
    const sz = upperArch.z + 5.6;
    buildWalkableStairFlight(parkourGroup, mats, "town_parkour_net", "stair_t3_arch_entry", {
      startX: sx, startY: groundY(sx, sz), startZ: sz,
      endX: upperArch.x + 2.0, endY: upperArch.deckWorldY, endZ: upperArch.z,
      width: 2.1,
      stepRise: 0.44,
    });
  }
  const c1Anchor = houseAnchors.get("house_t3_c1");
  if (c1Anchor) {
    const sx = c1Anchor.x + 6.4;
    const sz = c1Anchor.z + 4.8;
    buildWalkableStairFlight(parkourGroup, mats, "town_parkour_net", "stair_t3_belvedere_entry", {
      startX: sx, startY: groundY(sx, sz), startZ: sz,
      endX: c1Anchor.x + 2.2, endY: c1Anchor.roofWorldY, endZ: c1Anchor.z,
      width: 2.1,
      stepRise: 0.44,
    });
  }
  connectAnchorRoofs("house_t3_c1", "house_t3_c2", "bridge_t3_c1_c2", 2.1);
  connectAnchorRoofs("house_t3_c2", "house_t3_c3", "bridge_t3_c2_c3", 2.0);
  connectAnchorRoofs("house_t3_c3", "house_t3_c4", "bridge_t3_c3_c4", 2.0);
  connectAnchorRoofs("house_t3_c4", "house_t3_c5", "bridge_t3_c4_c5", 2.0);

  // -----------------------------------------------------------------------
  // E. 7 HIDDEN ROOFTOP EXPLORATION CHESTS (Coins + Lost English Words!)
  // -----------------------------------------------------------------------
  const chestGroup = new THREE.Group();
  chestGroup.name = "town_rooftop_chests";
  group.add(chestGroup);

  function collectRooftopChest(entry) {
    const st = ensureContinentTownState(S);
    if (st.foundChests.includes(entry.spec.id)) {
      ui.toast(`📦 【${entry.spec.name}】已开启（失传词汇 ${entry.spec.wordId} · ${entry.spec.wordZh} 已收录）`, 2.8);
      return true;
    }

    st.foundChests.push(entry.spec.id);
    if (S?.profile) {
      S.profile.money = (S.profile.money || 0) + entry.spec.coins;
    }

    // Unlock real lost word inside Creation Knowledge dictionary!
    const ck = ensureCreationKnowledgeState(S);
    const grantRes = grantKnowledge(ck, entry.spec.wordId, {
      source: KNOWLEDGE_SOURCE.NPC_GIFT,
      eventId: `rooftop_chest_${entry.spec.id}`,
    });

    entry.collected = true;
    entry.openAnim = 0.01;
    if (entry.mesh.userData.beacon) entry.mesh.userData.beacon.visible = false;

    const foundCount = st.foundChests.length;
    const totalCount = ROOFTOP_EXPLORATION_CHESTS.length;
    let bonusMsg = "";
    if (foundCount >= totalCount && !st.masterBonusClaimed) {
      st.masterBonusClaimed = true;
      if (S?.profile) S.profile.money += 150;
      bonusMsg = " 🏆 达成【地中海飞檐走壁大师】额外 +150 🪙！";
    }

    audio.play("catch");
    audio.play("coin");
    saveGame();
    events.emit?.("money", S?.profile?.money || 0);

    const wordNote = grantRes.ok && !grantRes.alreadyUnlocked
      ? `✨ 解锁失传词汇【${entry.spec.wordId} · ${entry.spec.wordZh}】`
      : `📖 重温词汇【${entry.spec.wordId} · ${entry.spec.wordZh}】`;
    ui.toast(
      `🎁 开启【${entry.spec.name}】(${foundCount}/${totalCount})：+${entry.spec.coins} 🪙 · ${wordNote}${bonusMsg}`,
      4.8
    );
    return true;
  }

  for (const spec of ROOFTOP_EXPLORATION_CHESTS) {
    const anchor = spec.anchorType === "archway"
      ? archwayAnchors.get(spec.anchorId)
      : houseAnchors.get(spec.anchorId);
    if (!anchor) continue;

    const cy = anchor.roofWorldY ?? anchor.deckWorldY;
    const cx = anchor.x + (spec.offsetX || 0);
    const cz = anchor.z + (spec.offsetZ || 0);
    const isFound = townState.foundChests.includes(spec.id);

    const mesh = buildRooftopChestVisual(mats, spec, isFound);
    mesh.position.set(cx, cy, cz);
    mesh.rotation.y = anchor.rotY || 0;
    chestGroup.add(mesh);

    const entry = {
      spec,
      mesh,
      x: cx,
      y: cy,
      z: cz,
      collected: isFound,
      openAnim: isFound ? 1 : 0,
    };
    chestRuntime.push(entry);

    interactables.push({
      id: spec.id,
      kind: "rooftop_chest",
      label: spec.name,
      get prompt() {
        return entry.collected
          ? `📦 ${spec.name}（已开启 · ${spec.wordId}）· 按 B 查看铭文`
          : `✨ 屋顶秘宝【${spec.name}】· 按 B 开启宝箱`;
      },
      position: { x: cx, y: cy, z: cz },
      radius: 3.1,
      maxDy: 2.2,
      interact: () => collectRooftopChest(entry),
    });
  }

  // -----------------------------------------------------------------------
  // F. SEASIDE TEAHOUSE LOUNGE (All-Ages Mediterranean Tea & Rooftop Rumors!)
  // -----------------------------------------------------------------------
  const teahousePos = { x: -30, z: -271.5, y: groundY(-30, -271.5) };
  attachGlb(townGroup, "props/beach_parasol", { x: -24.5, y: groundY(-24.5, -272.5), z: -272.5, rotY: 0.4, scale: 1.08 });
  attachGlb(townGroup, "props/beach_parasol", { x: -35.5, y: groundY(-35.5, -272.5), z: -272.5, rotY: -0.3, scale: 1.08 });

  function openSeasideTeahouseModal() {
    const st = ensureContinentTownState(S);
    const remaining = ROOFTOP_EXPLORATION_CHESTS.filter((c) => !st.foundChests.includes(c.id));
    const nextHint = remaining.length > 0
      ? `「听街坊说，<b>${remaining[0].locationHint}</b>上藏着一只【${remaining[0].name}】，顺着石阶和红瓦露台就能跳上去！」`
      : "「了不起！全镇 7 只屋顶失传词汇宝箱都已经被你找齐啦，整条地中海街道都在传颂你的身手！」";

    const subtitleHtml = `
      <div>🍵 <b>地中海海边茶馆</b>（全年龄清茶雅座 · 无酒精无赌博）</div>
      <div style="margin-top:4px;opacity:0.9;">海风吹过白墙红瓦，在这里喝杯薄荷花茶、眺望深水港，听听街坊关于屋顶秘宝与远海商船的传闻。</div>
    `;
    const bodyHtml = `
      <div style="padding:10px 12px;border-radius:10px;background:rgba(255,232,175,0.10);border:1px solid rgba(255,232,175,0.28);font-size:13px;line-height:1.55;">
        <b>🗝️ 屋顶寻宝线索（已发现 ${st.foundChests.length}/${ROOFTOP_EXPLORATION_CHESTS.length}）：</b><br/>${nextHint}
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 12px;border-radius:10px;background:rgba(255,255,255,0.06);">
        <div>
          <div style="font-weight:700;color:#fff7e0;">🍃 爱琴海薄荷花茶（免费续杯）</div>
          <div style="font-size:12px;opacity:0.84;">清凉解暑，小憩片刻恢复航海好心情</div>
        </div>
        <button class="btn btn-sm btn-primary" data-tea="mint" type="button">品一口</button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 12px;border-radius:10px;background:rgba(255,255,255,0.06);">
        <div>
          <div style="font-weight:700;color:#fff7e0;">🍯 无花果蜂蜜红茶 · 8 🪙</div>
          <div style="font-size:12px;opacity:0.84;">配一块海盐小饼，听掌柜讲一条中世纪集市产销趣闻</div>
        </div>
        <button class="btn btn-sm btn-primary" data-tea="honey" type="button">点一壶</button>
      </div>
    `;
    ui.openModal({
      title: "🍵 地中海海边茶馆 · 看海雅座",
      subtitleHtml,
      bodyHtml,
      onBind: (bodyEl) => {
        bodyEl.querySelector('[data-tea="mint"]')?.addEventListener("click", () => {
          st.teahouseVisits += 1;
          audio.play("click");
          saveGame();
          ui.toast("🍃 抿了一口冰镇爱琴薄荷花茶，海风沁人心脾！", 3.2);
          ui.closeModal();
        });
        bodyEl.querySelector('[data-tea="honey"]')?.addEventListener("click", () => {
          if ((S?.profile?.money || 0) < 8) {
            ui.toast("🪙 金币不足 8 枚，先免费品尝爱琴薄荷花茶吧！", 2.8);
            return;
          }
          S.profile.money -= 8;
          st.teahouseVisits += 1;
          audio.play("coin");
          saveGame();
          events.emit?.("money", S.profile.money);
          ui.toast("🍯 蜂蜜红茶甘甜醇厚！掌柜笑道：「农夫的麦子经风车磨粉，才烤得出集市最香的面包！」", 4.2);
          ui.closeModal();
        });
      },
    });
  }

  interactables.push({
    id: "seaside_teahouse_lounge",
    kind: "teahouse",
    label: "地中海海边茶馆",
    prompt: "🍵 地中海海边茶馆 · 按 B 喝茶听屋顶寻宝线索",
    position: teahousePos,
    radius: 3.8,
    maxDy: 2.5,
    interact: () => {
      audio.play("click");
      openSeasideTeahouseModal();
      return true;
    },
  });

  // -----------------------------------------------------------------------
  // G. MID-TOWN LEISURE PLAZA MINI-GAMES (Hopscotch + Ball Toss!)
  // -----------------------------------------------------------------------
  const plazaGroup = new THREE.Group();
  plazaGroup.name = "town_leisure_plaza_games";
  group.add(plazaGroup);

  // 1) Hopscotch Court (跳格子) on the flat Tier 2 Mid-Town Plaza (-116, -356, y = 24.0)
  const hopOriginX = -116;
  const hopOriginZ = -356;
  const hopY = groundY(hopOriginX, hopOriginZ);
  const hopTex = createHopscotchTexture();
  if (hopTex) {
    const hopMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 6.8),
      new THREE.MeshBasicMaterial({ map: hopTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })
    );
    hopMesh.rotation.x = -Math.PI * 0.5;
    hopMesh.position.set(hopOriginX, hopY + 0.04, hopOriginZ);
    plazaGroup.add(hopMesh);
  }

  // Exact world centers for squares 1..10 matching the texture layout
  const hopSquares = [
    { n: 1, x: hopOriginX, z: hopOriginZ + 2.82 },
    { n: 2, x: hopOriginX, z: hopOriginZ + 2.04 },
    { n: 3, x: hopOriginX, z: hopOriginZ + 1.26 },
    { n: 4, x: hopOriginX - 0.52, z: hopOriginZ + 0.48 },
    { n: 5, x: hopOriginX + 0.52, z: hopOriginZ + 0.48 },
    { n: 6, x: hopOriginX, z: hopOriginZ - 0.30 },
    { n: 7, x: hopOriginX - 0.52, z: hopOriginZ - 1.08 },
    { n: 8, x: hopOriginX + 0.52, z: hopOriginZ - 1.08 },
    { n: 9, x: hopOriginX, z: hopOriginZ - 1.86 },
    { n: 10, x: hopOriginX, z: hopOriginZ - 2.66 },
  ];

  const hopRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.48, 24), mats.hopMarker);
  hopRing.rotation.x = -Math.PI * 0.5;
  hopRing.position.set(hopSquares[0].x, hopY + 0.07, hopSquares[0].z);
  plazaGroup.add(hopRing);

  const hopState = {
    active: false,
    nextIdx: 0,
    startedAt: 0,
  };

  interactables.push({
    id: "plaza_hopscotch",
    kind: "minigame_hopscotch",
    label: "广场跳格子",
    get prompt() {
      return hopState.active
        ? `🔢 广场跳格子（目标：${hopState.nextIdx + 1} 号格）· 按 B 重置`
        : "🔢 广场跳格子 · 按 B 开始顺次踩/跳 1→10 号格";
    },
    position: { x: hopOriginX, y: hopY, z: hopOriginZ + 3.4 },
    radius: 3.2,
    maxDy: 2.2,
    interact: () => {
      hopState.active = true;
      hopState.nextIdx = 0;
      hopState.startedAt = performance.now();
      hopRing.position.set(hopSquares[0].x, hopY + 0.07, hopSquares[0].z);
      audio.play("click");
      ui.toast("🔢 跳格子开始！顺着发光圆环依次踩/跳 1 → 10 号彩砖赢取金币！", 3.4);
      return true;
    },
  });

  // 2) Plaza Ball-Toss (广场投球 — real 3D parabolic cork ball into terracotta target basket!)
  const tossStandX = -98;
  const tossStandZ = -354;
  const tossStandY = groundY(tossStandX, tossStandZ);
  const basketX = -98;
  const basketZ = -360.2;
  const basketY = groundY(basketX, basketZ);

  const basketGroup = new THREE.Group();
  basketGroup.position.set(basketX, basketY, basketZ);
  const basketBody = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.44, 0.96, 16, 1, true), mats.targetBasket);
  basketBody.position.y = 0.48;
  basketBody.material.side = THREE.DoubleSide;
  const basketRim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 10, 24), mats.targetRim);
  basketRim.rotation.x = Math.PI * 0.5;
  basketRim.position.y = 0.96;
  const basketFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.08, 16), mats.targetBasket);
  basketFloor.position.y = 0.04;
  basketGroup.add(basketBody, basketRim, basketFloor);
  plazaGroup.add(basketGroup);

  // Throw line stone marker & animated 3D ball
  const throwLine = new THREE.Mesh(BOX_GEO, mats.terracottaPad);
  throwLine.position.set(tossStandX, tossStandY + 0.03, tossStandZ);
  throwLine.scale.set(1.8, 0.06, 0.28);
  plazaGroup.add(throwLine);

  const tossBallMesh = new THREE.Mesh(new THREE.SphereGeometry(0.20, 14, 12), mats.tossBall);
  tossBallMesh.position.set(tossStandX, tossStandY + 0.24, tossStandZ - 0.35);
  tossBallMesh.castShadow = true;
  plazaGroup.add(tossBallMesh);

  const tossState = {
    aiming: false,
    powerPhase: 0,
    flying: false,
    flightT: 0,
    flightDur: 0.72,
    hitSuccess: false,
    endX: basketX,
    endZ: basketZ,
    streak: 0,
  };

  interactables.push({
    id: "plaza_ball_toss",
    kind: "minigame_ball_toss",
    label: "广场投球",
    get prompt() {
      if (tossState.flying) return "🏀 投球飞行中...";
      if (tossState.aiming) {
        const meter = Math.round((0.5 - Math.abs(Math.sin(tossState.powerPhase) * 0.5)) * 200);
        const zone = meter >= 72 ? "✨黄金精准区！" : "蓄力瞄准中...";
        return `🏀 广场投球【${zone}】· 再按 B 出手！`;
      }
      return `🏀 广场投球（连中 ${tossState.streak}）· 按 B 拿起皮球瞄准`;
    },
    position: { x: tossStandX, y: tossStandY, z: tossStandZ },
    radius: 3.1,
    maxDy: 2.2,
    interact: () => {
      if (tossState.flying) return true;
      if (!tossState.aiming) {
        tossState.aiming = true;
        tossState.powerPhase = 0;
        audio.play("click");
        ui.toast("🏀 瞄准地中海陶篮！等提示出现【黄金精准区】时再按 B 投出！", 2.8);
        return true;
      }
      // Release throw!
      tossState.aiming = false;
      const accuracy = 1.0 - Math.abs(Math.sin(tossState.powerPhase));
      tossState.hitSuccess = accuracy >= 0.42;
      tossState.flying = true;
      tossState.flightT = 0;
      tossState.endX = tossState.hitSuccess ? basketX : basketX + (accuracy > 0.2 ? 0.95 : -0.95);
      tossState.endZ = tossState.hitSuccess ? basketZ : basketZ - 0.7;
      audio.play("click");
      return true;
    },
  });

  // -----------------------------------------------------------------------
  // H. MEDITERRANEAN VEGETATION, BENCHES & WARM STREET LAMPS (100% Wave 1B GLBs)
  // -----------------------------------------------------------------------
  const decorGroup = new THREE.Group();
  decorGroup.name = "town_nature_and_street_props";
  group.add(decorGroup);

  // Iconic Mediterranean Cypress Trees framing Market, Seaside Teahouse, Plaza & Upper Belvedere
  const CYPRESS_SPOTS = [
    [-72, -196, 1.05], [-74, -220, 0.96], [4, -198, 1.04], [6, -224, 0.98],
    [-68, -248, 1.02], [-2, -248, 1.00], [-20, -276, 1.08], [-38, -270, 0.94],
    [-68, -284, 1.04], [-52, -304, 1.02], [-168, -276, 1.06], [-212, -278, 1.00],
    [-70, -342, 1.08], [-72, -374, 1.02], [-128, -386, 1.06], [-150, -352, 0.98],
    [-92, -384, 1.04], [-50, -348, 1.00], [-104, -428, 1.10], [-120, -444, 1.02],
    [-156, -446, 1.08], [-174, -444, 1.00], [-192, -444, 1.06], [-214, -432, 1.04],
    [-232, -446, 0.98], [-138, -422, 0.96],
  ];
  for (let i = 0; i < CYPRESS_SPOTS.length; i++) {
    const [x, z, scale] = CYPRESS_SPOTS[i];
    const y = groundY(x, z);
    attachGlb(decorGroup, "nature/mediterranean_cypress", { x, y: y - 0.12, z, rotY: i * 1.17, scale });
    colliders.push({ ox: x, oz: z, r: 0.55 * scale, minY: y - 0.5, maxY: y + 4.0 });
  }

  // Flowering Shrubs (`nature/lush_bush_flowers`) & Wildflowers (`nature/wildflower_cluster`)
  const BUSH_SPOTS = [
    [-46, -192, 0.95], [-22, -192, 0.95], [-66, -206, 1.02], [-2, -208, 1.00],
    [-66, -238, 1.05], [-2, -238, 1.05], [-42, -252, 0.92], [-24, -252, 0.92],
    [-23, -278, 1.00], [-36, -280, 0.94], [-54, -284, 1.04], [-67, -290, 0.98],
    [-186, -286, 1.04], [-208, -286, 0.96], [-88, -342, 0.96], [-88, -372, 1.02],
    [-110, -372, 0.95], [-132, -372, 1.00], [-134, -344, 0.94], [-104, -346, 0.92],
    [-124, -426, 1.04], [-142, -426, 0.98], [-160, -426, 1.02], [-178, -426, 0.96],
    [-196, -426, 1.00], [-216, -440, 1.04], [-116, -442, 0.98], [-152, -442, 1.02],
  ];
  for (let i = 0; i < BUSH_SPOTS.length; i++) {
    const [x, z, scale] = BUSH_SPOTS[i];
    const y = groundY(x, z);
    attachGlb(decorGroup, "nature/lush_bush_flowers", { x, y: y - 0.08, z, rotY: i * 1.43, scale });
  }

  const FLOWER_SPOTS = [
    [-40, -198, 1.05], [-26, -198, 1.05], [-48, -218, 1.00], [-20, -218, 1.00],
    [-46, -236, 0.95], [-22, -236, 0.95], [-28, -268, 1.08], [-48, -268, 1.02],
    [-56, -290, 1.04], [-34, -292, 0.98], [-174, -290, 1.06], [-214, -292, 1.02],
    [-108, -352, 0.95], [-126, -354, 1.02], [-94, -366, 0.98], [-124, -368, 1.04],
    [-112, -342, 1.00], [-142, -360, 0.96], [-134, -428, 1.06], [-154, -428, 1.04],
    [-172, -428, 1.02], [-190, -428, 1.05], [-126, -446, 0.98], [-186, -446, 1.04],
  ];
  for (let i = 0; i < FLOWER_SPOTS.length; i++) {
    const [x, z, scale] = FLOWER_SPOTS[i];
    const y = groundY(x, z);
    attachGlb(decorGroup, "nature/wildflower_cluster", { x, y: y - 0.05, z, rotY: i * 0.91, scale });
  }

  // Scenic Sea-View Wooden Benches (`props/wooden_bench`) with cozy rest interaction!
  const BENCH_SPOTS = [
    { id: "bench_market_w", x: -42, z: -214, rotY: 1.57, label: "集市西侧观街木椅" },
    { id: "bench_market_e", x: -24, z: -214, rotY: -1.57, label: "集市东侧休憩木椅" },
    { id: "bench_teahouse_1", x: -25, z: -270, rotY: 0.0, label: "海边茶馆看海木椅" },
    { id: "bench_teahouse_2", x: -35, z: -270, rotY: 0.0, label: "海边茶馆遮阳长椅" },
    { id: "bench_t1_overlook", x: -56, z: -270, rotY: 0.08, label: "下街海景露台长椅" },
    { id: "bench_plaza_s1", x: -108, z: -344, rotY: Math.PI, label: "欢乐广场南观赛木椅" },
    { id: "bench_plaza_s2", x: -122, z: -346, rotY: Math.PI, label: "跳格子加油长椅" },
    { id: "bench_plaza_n", x: -110, z: -368, rotY: 0.0, label: "中街拱门晴空长椅" },
    { id: "bench_plaza_e", x: -91, z: -356, rotY: -1.57, label: "投球场旁观长椅" },
    { id: "bench_t3_vista1", x: -140, z: -424, rotY: 0.0, label: "上街高台眺海长椅" },
    { id: "bench_t3_vista2", x: -172, z: -424, rotY: 0.05, label: "钟楼高台听风长椅" },
    { id: "bench_t3_vista3", x: -206, z: -426, rotY: 0.12, label: "西高台落日长椅" },
  ];
  for (const b of BENCH_SPOTS) {
    const by = groundY(b.x, b.z);
    attachGlb(decorGroup, "props/wooden_bench", { x: b.x, y: by, z: b.z, rotY: b.rotY, scale: 1.05 });
    interactables.push({
      id: b.id,
      kind: "town_bench",
      label: b.label,
      prompt: `🪑 ${b.label} · 按 B 歇脚看海`,
      position: { x: b.x, y: by, z: b.z },
      radius: 2.4,
      maxDy: 1.8,
      interact: () => {
        audio.play("click");
        ui.toast(`🌊 在【${b.label}】吹了会儿地中海晴风，海鸥和帆影尽收眼底！`, 3.0);
        return true;
      },
    });
  }

  // Warm Mediterranean Street Lamps (`props/street_lamp`) illuminating automatically at dusk/night!
  const LAMP_SPOTS = [
    [-46, -196, 0.3], [-22, -196, -0.3], [-48, -220, 1.57], [-20, -220, -1.57],
    [-46, -240, 0.2], [-22, -240, -0.2], [-22, -271, -0.4], [-38, -271, 0.4],
    [-54, -274, 0.0], [-74, -316, -0.2], [-92, -346, -0.6], [-126, -346, 0.6],
    [-92, -366, -2.4], [-126, -366, 2.4], [-126, -424, 0.0], [-158, -424, 0.0],
    [-190, -424, 0.0], [-216, -430, 0.2],
  ];
  const haloGeo = new THREE.SphereGeometry(0.32, 10, 8);
  for (const [x, z, rotY] of LAMP_SPOTS) {
    const y = groundY(x, z);
    attachGlb(decorGroup, "props/street_lamp", { x, y, z, rotY, scale: 1.0 });
    const halo = new THREE.Mesh(haloGeo, mats.lampGlow);
    halo.position.set(x, y + 2.78, z);
    decorGroup.add(halo);
    lampHalos.push(halo);
    colliders.push({ ox: x, oz: z, r: 0.28, minY: y - 0.4, maxY: y + 3.2 });
  }

  // -----------------------------------------------------------------------
  // I. SELF-CONTAINED B-KEY CAPTURE ROUTING + WAVE 3 GLOBAL MARKET BRIDGE
  // -----------------------------------------------------------------------
  let nearestInteractable = null;
  let recompiledOnce = false;
  let elapsed = 0;

  const handleKeyDown = (e) => {
    if (disposed || !e || e.repeat) return;
    if (isEditableInput(e.target)) return;

    // Close our Town / Market Modal with B or Escape cleanly
    if (ui.active && (e.code === "KeyB" || e.code === "Escape")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      ui.closeModal();
      audio.play("click");
      return;
    }

    if (e.code !== "KeyB") return;
    if (!isGameplayPhase(machine.current)) return;
    if (typeof window !== "undefined" && typeof window.__isWorldInputBlocked === "function" && window.__isWorldInputBlocked()) {
      return;
    }

    if (nearestInteractable && typeof nearestInteractable.interact === "function") {
      e.preventDefault();
      e.stopImmediatePropagation();
      nearestInteractable.interact();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("keydown", handleKeyDown, true);
    window.__CONTINENT_MARKET_API__ = marketState;
  }

  // -----------------------------------------------------------------------
  // J. PER-FRAME UPDATE (Proximity Prompts, Chest Beacons, Plaza Mini-Games, Night Lamps)
  // -----------------------------------------------------------------------
  function update(dt, frameContext = {}) {
    if (disposed) return;
    const safeDt = Math.min(0.1, Math.max(0.001, dt || 0.016));
    elapsed += safeDt;
    ui.tick(safeDt);

    // Ensure every registered house/stair/archway OBB matches live scene matrixWorld once mounted!
    if (!recompiledOnce && group.parent) {
      recompiledOnce = true;
      updateHierarchyWorldMatrices(group);
      for (const bid of registeredBuildingIds) {
        buildingColliders.recompileBuilding(bid);
      }
    }

    // 1. Animate unopened rooftop treasure beacons & chest lid opening hinges
    for (let i = 0; i < chestRuntime.length; i++) {
      const c = chestRuntime[i];
      if (!c.collected && c.mesh.userData.beacon) {
        c.mesh.userData.beacon.position.y = 1.48 + Math.sin(elapsed * 2.8 + i) * 0.16;
        c.mesh.userData.beacon.rotation.y = elapsed * 1.9 + i;
      } else if (c.collected && c.openAnim < 1) {
        c.openAnim = Math.min(1, c.openAnim + safeDt * 2.8);
        if (c.mesh.userData.lidPivot) {
          c.mesh.userData.lidPivot.rotation.x = -1.18 * c.openAnim;
        }
      }
    }

    // 2. Pulse outer-island trade slot indicators softly
    let slotIdx = 0;
    for (const ind of outerSlotIndicators.values()) {
      ind.rotation.y = elapsed * 1.4 + slotIdx;
      ind.position.y = 3.30 + Math.sin(elapsed * 2.4 + slotIdx) * 0.10;
      slotIdx += 1;
    }

    // 3. Dusk & Night warm lamp glow (18:00–06:00)
    const hour = Number(S?.world?.hour ?? 10);
    const isEvening = hour >= 18 || hour < 6;
    const targetLampOpacity = isEvening ? (0.62 + Math.sin(elapsed * 3.1) * 0.08) : 0.0;
    mats.lampGlow.opacity = targetLampOpacity;
    for (let i = 0; i < lampHalos.length; i++) {
      lampHalos[i].visible = isEvening;
    }

    // 4. Plaza Ball-Toss aiming oscillation & real parabolic flight
    if (tossState.aiming) {
      tossState.powerPhase += safeDt * 3.2;
      tossBallMesh.position.set(
        tossStandX,
        tossStandY + 0.65 + Math.sin(tossState.powerPhase) * 0.14,
        tossStandZ - 0.35
      );
    } else if (tossState.flying) {
      tossState.flightT += safeDt / tossState.flightDur;
      const t = Math.min(1, tossState.flightT);
      const bx = tossStandX + (tossState.endX - tossStandX) * t;
      const bz = tossStandZ - 0.35 + (tossState.endZ - (tossStandZ - 0.35)) * t;
      const arcY = (1 - t) * (tossStandY + 0.7) + t * (basketY + 0.72) + Math.sin(t * Math.PI) * 2.45;
      tossBallMesh.position.set(bx, arcY, bz);
      if (t >= 1) {
        tossState.flying = false;
        const st = ensureContinentTownState(S);
        if (tossState.hitSuccess) {
          tossState.streak += 1;
          st.ballTossHits += 1;
          if (tossState.streak > st.ballTossBestStreak) st.ballTossBestStreak = tossState.streak;
          const reward = Math.min(30, 10 + tossState.streak * 4);
          if (S?.profile) S.profile.money = (S.profile.money || 0) + reward;
          audio.play("coin");
          saveGame();
          events.emit?.("money", S?.profile?.money || 0);
          ui.toast(`🎯 漂亮入篮！广场投球连中 ×${tossState.streak}，赢得 +${reward} 🪙！`, 3.4);
        } else {
          tossState.streak = 0;
          audio.play("click");
          ui.toast("🏀 擦着陶篮边弹开了！再按 B 调整时机试试！", 2.8);
        }
        tossBallMesh.position.set(tossStandX, tossStandY + 0.24, tossStandZ - 0.35);
      }
    }

    // 5. Player Proximity Detection (uses live player world `focusPos` passed from main.js)
    const fp = frameContext?.focusPos;
    if (!fp || typeof fp.x !== "number" || typeof fp.z !== "number") return;
    const py = typeof fp.y === "number" ? fp.y : groundY(fp.x, fp.z);

    // 5a. Live Hopscotch stepping progress (walk or hop across 1 -> 10 squares!)
    hopRing.scale.setScalar(1.0 + Math.sin(elapsed * 5.0) * 0.08);
    if (hopState.active && hopState.nextIdx < hopSquares.length) {
      const tgt = hopSquares[hopState.nextIdx];
      const distSq = Math.hypot(fp.x - tgt.x, fp.z - tgt.z);
      if (distSq <= 0.78 && Math.abs(py - hopY) <= 1.8) {
        hopState.nextIdx += 1;
        audio.play("click");
        if (hopState.nextIdx >= hopSquares.length) {
          hopState.active = false;
          const sec = Number(((performance.now() - hopState.startedAt) / 1000).toFixed(1));
          const st = ensureContinentTownState(S);
          st.hopscotchWins += 1;
          if (!st.hopscotchBestSec || sec < st.hopscotchBestSec) st.hopscotchBestSec = sec;
          if (S?.profile) S.profile.money = (S.profile.money || 0) + 15;
          audio.play("coin");
          saveGame();
          events.emit?.("money", S?.profile?.money || 0);
          ui.toast(`🎉 跳格子通关！用时 ${sec} 秒，奖励 +15 🪙（最佳 ${st.hopscotchBestSec} 秒）！`, 3.8);
          hopRing.position.set(hopSquares[0].x, hopY + 0.07, hopSquares[0].z);
        } else {
          const nextSq = hopSquares[hopState.nextIdx];
          hopRing.position.set(nextSq.x, hopY + 0.07, nextSq.z);
        }
      }
    }

    // 5b. Pick nearest interactive Market Stall / Teahouse / Plaza Mini-Game / Rooftop Chest / Bench
    let best = null;
    let bestScore = Infinity;
    // Quick district AABB cull so distant sailing/highland gameplay stays O(1) zero-cost!
    if (fp.x >= -260 && fp.x <= 40 && fp.z >= -480 && fp.z <= -165) {
      for (let i = 0; i < interactables.length; i++) {
        const it = interactables[i];
        const d = Math.hypot(fp.x - it.position.x, fp.z - it.position.z);
        const dy = Math.abs(py - it.position.y);
        if (d <= it.radius && dy <= (it.maxDy ?? 2.4)) {
          // Prioritize rooftop chests & market stalls slightly over benches when both overlap
          const prioBias = it.kind === "rooftop_chest" ? -1.2 : it.kind === "market_stall" ? -0.6 : 0;
          const score = d + prioBias;
          if (score < bestScore) {
            bestScore = score;
            best = it;
          }
        }
      }
    }
    nearestInteractable = best;
    ui.setPrompt(best);
  }

  function dispose() {
    disposed = true;
    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", handleKeyDown, true);
      if (window.__CONTINENT_MARKET_API__ === marketState) {
        delete window.__CONTINENT_MARKET_API__;
      }
    }
    for (const bid of registeredBuildingIds) {
      buildingColliders.unregisterBuilding(bid);
    }
    ui.dispose();
    if (group.parent) group.parent.remove(group);
  }

  return {
    id: "mediterraneanTown",
    districts: [D_MARKET?.id, D_TOWN?.id].filter(Boolean),
    group,
    colliders,
    occluders,
    interactables,
    market: marketState,
    rooftops: {
      houses: MEDITERRANEAN_HOUSES,
      archways: TOWN_STONE_ARCHWAYS,
      chests: ROOFTOP_EXPLORATION_CHESTS,
    },
    update,
    dispose,
  };
}

registerContinentModule("mediterraneanTown", createMediterraneanTown);
