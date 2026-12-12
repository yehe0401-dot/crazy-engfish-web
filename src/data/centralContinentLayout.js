// 《疯狂捉英鱼 / Crazy EngFish》Central Continent V3 — Compact Concept-Art Spatial Contract
// 1:1 Aligned with 《疯狂钓鱼世界 · 中央大陆·整体俯瞰图》 (~560m x 420m rich Mediterranean theater island):
// Every single viewpoint frames layered foreground, midground & iconic landmarks (ZERO empty 200m deserts!):
//   South Beach (Spawn facing sea) -> Shipyard & Deep Harbor (38–118m East) -> Cliff Lighthouse (215m East)
//   -> Cobblestone Market & 3-Tier Terraced Red-Roof Town (56–165m North)
//   -> Golden Wheat Farmland & Windmill Ridge (140m NW) | Waterfall Forest Valley & Stone Bridge (125m NE)
//   -> Towering Multi-Spire Fairytale Castle on North Peak (250m North, 64m elev -> 102m spire crown!)

export const CENTRAL_CONTINENT_V2_ENABLED = true;

export const CONTINENT_WIDTH = 560; // East-West span (m), X in [-270, +290]
export const CONTINENT_DEPTH = 420; // North-South span (m), Z in [-395, +25]

/** World origin of harbor_0 (`SAFE_ZONES[0].x = 0`, `z + islandOffsetZ = -54`). */
export const CONTINENT_WORLD_ANCHOR = Object.freeze({ x: 0, y: 0, z: -54 });

/** Compact rich bounding box of Central Continent V3 in world coordinates. */
export const CONTINENT_BOUNDS = Object.freeze({
  centerX: 4,
  centerZ: -188,
  minX: -275,
  maxX: 295,
  minZ: -405,
  maxZ: 30,
  walkMinX: -290,
  walkMaxX: 310,
  walkMinZ: -420,
  walkMaxZ: 45,
  maxElevation: 76,
});

/**
 * Authoritative Player Spawn Point (WORLD coordinates).
 * Placed on the warm golden South Beach facing South-Southeast across turquoise shallows,
 * curved golden shore, Shipyard & Deep Harbor sailing ships, Cliff Lighthouse & distant sea islet.
 * Turning around immediately reveals the bustling Cobblestone Market & Terraced Town only ~52m away,
 * framed by the Windmill Wheat Ridge (left), Waterfall Forest (right), and Fairytale Castle Peak!
 */
export const CONTINENT_PLAYER_SPAWN = Object.freeze({
  x: 0,
  y: 1.85,
  z: -54,
  yaw: Number((Math.PI - 0.14).toFixed(4)),
  districtId: "sunny_beach",
  facingLabel: "south_southeast_open_sea",
});

export function continentWorldToLocal(wx, wz) {
  return {
    x: wx - CONTINENT_WORLD_ANCHOR.x,
    z: wz - CONTINENT_WORLD_ANCHOR.z,
  };
}

export function continentLocalToWorld(lx, lz) {
  return {
    x: lx + CONTINENT_WORLD_ANCHOR.x,
    z: lz + CONTINENT_WORLD_ANCHOR.z,
  };
}

/** Ten tightly composed shoulder-to-shoulder Mediterranean districts matching the concept panorama. */
export const CONTINENT_DISTRICTS = Object.freeze([
  Object.freeze({
    id: "sunny_beach",
    order: 1,
    name: "阳光大沙滩",
    en: "Sunny Grand Beach",
    ownerBatch: "2A",
    biome: "golden_beach",
    center: Object.freeze({ x: -72, z: -56 }),
    radius: 95,
    baseY: 1.85,
    bounds: Object.freeze({ minX: -195, maxX: 22, minZ: -92, maxZ: -28 }),
    tags: Object.freeze(["spawn", "surf", "beach_fishing", "shells", "npc_gathering"]),
  }),
  Object.freeze({
    id: "deep_harbor",
    order: 2,
    name: "深水港",
    en: "Deep-Water Harbor",
    ownerBatch: "2A",
    biome: "harbor_bay",
    center: Object.freeze({ x: 118, z: -74 }),
    radius: 68,
    baseY: 2.0,
    basinCenter: Object.freeze({ x: 118, z: -26 }),
    basinRadius: 56,
    bounds: Object.freeze({ minX: 74, maxX: 180, minZ: -115, maxZ: 6 }),
    tags: Object.freeze(["buy_ship", "ferry", "trade", "departure"]),
  }),
  Object.freeze({
    id: "shipyard",
    order: 3,
    name: "造船厂",
    en: "Grand Shipyard",
    ownerBatch: "2A",
    biome: "harbor_inlet",
    center: Object.freeze({ x: 52, z: -68 }),
    radius: 38,
    baseY: 2.0,
    bounds: Object.freeze({ minX: 22, maxX: 84, minZ: -98, maxZ: -26 }),
    tags: Object.freeze(["timber_haul", "keel_build", "rig_sails", "ship_launch"]),
  }),
  Object.freeze({
    id: "medieval_market",
    order: 4,
    name: "集市广场",
    en: "Medieval Harbor Market",
    ownerBatch: "2B",
    biome: "coastal_plaza",
    center: Object.freeze({ x: -6, z: -112 }),
    radius: 44,
    baseY: 6.0,
    bounds: Object.freeze({ minX: -54, maxX: 42, minZ: -140, maxZ: -84 }),
    tags: Object.freeze(["supply_demand", "outer_island_trade", "stalls"]),
  }),
  Object.freeze({
    id: "mediterranean_town",
    order: 5,
    name: "居民街道",
    en: "Mediterranean Terraced Town",
    ownerBatch: "2B",
    biome: "terraced_town",
    center: Object.freeze({ x: -12, z: -164 }),
    radius: 78,
    baseY: 14.5,
    terraces: Object.freeze([
      Object.freeze({ tier: 1, label: "下街海景集市", center: Object.freeze({ x: -6, z: -128 }), rx: 56, rz: 22, y: 8.5 }),
      Object.freeze({ tier: 2, label: "中街拱门广场", center: Object.freeze({ x: -12, z: -162 }), rx: 66, rz: 24, y: 14.5 }),
      Object.freeze({ tier: 3, label: "上街钟楼露台", center: Object.freeze({ x: -14, z: -196 }), rx: 54, rz: 22, y: 21.0 }),
    ]),
    bounds: Object.freeze({ minX: -88, maxX: 66, minZ: -218, maxZ: -120 }),
    tags: Object.freeze(["residents", "letters", "rooftop_parkour", "life_events"]),
  }),
  Object.freeze({
    id: "pastoral_farmland",
    order: 6,
    name: "农田牧场",
    en: "Pastoral Farmlands",
    ownerBatch: "2C",
    biome: "rolling_meadow",
    center: Object.freeze({ x: -146, z: -158 }),
    radius: 68,
    baseY: 14.0,
    bounds: Object.freeze({ minX: -222, maxX: -86, minZ: -220, maxZ: -104 }),
    tags: Object.freeze(["english_3d_dictionary", "wheat", "cow", "sheep", "fence", "cart"]),
  }),
  Object.freeze({
    id: "windmill_workshop",
    order: 7,
    name: "风车工坊",
    en: "Windmill Ridge Workshop",
    ownerBatch: "2C",
    biome: "breezy_ridge",
    center: Object.freeze({ x: -176, z: -210 }),
    radius: 44,
    baseY: 27.5,
    bounds: Object.freeze({ minX: -226, maxX: -128, minZ: -254, maxZ: -168 }),
    tags: Object.freeze(["mill", "bread", "blade_jump", "ocean_vista"]),
  }),
  Object.freeze({
    id: "forest_valley",
    order: 8,
    name: "森林溪谷",
    en: "Emerald Forest Valley",
    ownerBatch: "2C",
    biome: "forest_gorge",
    center: Object.freeze({ x: 132, z: -182 }),
    radius: 78,
    baseY: 16.0,
    bounds: Object.freeze({ minX: 72, maxX: 220, minZ: -268, maxZ: -102 }),
    tags: Object.freeze(["foraging", "freshwater_fishing", "hidden_chests", "stream_rafting", "waterfall"]),
  }),
  Object.freeze({
    id: "mountaintop_castle",
    order: 9,
    name: "山顶古堡",
    en: "Mountaintop Fairytale Castle",
    ownerBatch: "2C",
    biome: "alpine_citadel",
    center: Object.freeze({ x: -6, z: -298 }),
    radius: 58,
    baseY: 62.0,
    bounds: Object.freeze({ minX: -72, maxX: 60, minZ: -356, maxZ: -242 }),
    tags: Object.freeze(["ancient_charts", "sea_monster_reliefs", "lost_words", "skate_start"]),
  }),
  Object.freeze({
    id: "cliff_lighthouse",
    order: 10,
    name: "悬崖灯塔",
    en: "Sea-Cliff Lighthouse Cape",
    ownerBatch: "2C",
    biome: "sea_cliff",
    center: Object.freeze({ x: 218, z: -60 }),
    radius: 44,
    baseY: 22.0,
    bounds: Object.freeze({ minX: 176, maxX: 266, minZ: -108, maxZ: -12 }),
    tags: Object.freeze(["lookout", "reveal_chart", "ocean_intel", "cliff_dive"]),
  }),
]);

export const CONTINENT_DISTRICT_BY_ID = Object.freeze(
  Object.fromEntries(CONTINENT_DISTRICTS.map((d) => [d.id, d]))
);

/**
 * Compact Thrilling Mountain Switchback Road (~540m continuous downhill):
 * Fairytale Castle Gate (62m) -> Windmill Wheat Ridge (28m) -> Terraced Town Overlook ->
 * Cobblestone Market -> Golden Beach Surf Finish (1.85m)!
 */
export const MOUNTAIN_SKATE_ROAD = Object.freeze({
  id: "mountain_skate_road_main",
  name: "古堡盘山滑板大道",
  width: 7.4,
  shoulderWidth: 6.5,
  surface: "road",
  points: Object.freeze([
    Object.freeze({ x: -6,   y: 61.5, z: -272, tag: "castle_gate_start" }),
    Object.freeze({ x: -62,  y: 50.0, z: -264, tag: "alpine_ridge_w" }),
    Object.freeze({ x: -128, y: 38.5, z: -242, tag: "switchback_1" }),
    Object.freeze({ x: -168, y: 29.0, z: -202, tag: "windmill_pass" }),
    Object.freeze({ x: -148, y: 18.5, z: -158, tag: "golden_wheat_sweep" }),
    Object.freeze({ x: -94,  y: 13.5, z: -142, tag: "town_west_curve" }),
    Object.freeze({ x: -56,  y: 8.5,  z: -114, tag: "market_turn" }),
    Object.freeze({ x: -68,  y: 4.2,  z: -84,  tag: "coastal_boulevard" }),
    Object.freeze({ x: -72,  y: 1.85, z: -56,  tag: "sunny_beach_finish" }),
  ]),
});

/** Secondary warm-cobblestone connector avenues linking all 10 districts cleanly. */
export const CONTINENT_SECONDARY_ROADS = Object.freeze([
  Object.freeze({
    id: "road_promenade_to_market",
    name: "海滨迎宾石板街",
    width: 6.8,
    shoulderWidth: 4.5,
    surface: "road",
    points: Object.freeze([
      Object.freeze({ x: 0,  y: 1.85, z: -54 }),
      Object.freeze({ x: -2, y: 3.6,  z: -80 }),
      Object.freeze({ x: -6, y: 6.0,  z: -112 }),
    ]),
  }),
  Object.freeze({
    id: "road_market_to_town_castle",
    name: "阶梯中轴大道",
    width: 6.2,
    shoulderWidth: 4.2,
    surface: "road",
    points: Object.freeze([
      Object.freeze({ x: -6,  y: 6.0,  z: -112 }),
      Object.freeze({ x: -10, y: 14.5, z: -162 }),
      Object.freeze({ x: -12, y: 21.5, z: -198 }),
      Object.freeze({ x: -8,  y: 38.0, z: -236 }),
      Object.freeze({ x: -6,  y: 61.5, z: -272 }),
    ]),
  }),
  Object.freeze({
    id: "road_harbor_to_shipyard",
    name: "港湾造船木石栈道",
    width: 6.2,
    shoulderWidth: 4.2,
    surface: "road",
    points: Object.freeze([
      Object.freeze({ x: 0,   y: 1.85, z: -54 }),
      Object.freeze({ x: 46,  y: 2.0,  z: -68 }),
      Object.freeze({ x: 112, y: 2.0,  z: -74 }),
      Object.freeze({ x: 168, y: 3.2,  z: -78 }),
      Object.freeze({ x: 204, y: 13.5, z: -72 }),
      Object.freeze({ x: 218, y: 22.0, z: -60 }),
    ]),
  }),
  Object.freeze({
    id: "road_market_to_forest_valley",
    name: "溪谷石桥林荫道",
    width: 5.6,
    shoulderWidth: 4.0,
    surface: "road",
    points: Object.freeze([
      Object.freeze({ x: 34,  y: 6.5,  z: -114 }),
      Object.freeze({ x: 82,  y: 12.0, z: -148 }),
      Object.freeze({ x: 120, y: 16.5, z: -178 }),
      Object.freeze({ x: 152, y: 17.0, z: -182 }),
    ]),
  }),
]);

/**
 * Compact Waterfall-Fed Mountain Stream Rafting Path (~265m):
 * Plunges from the Cliff Waterfall at (+110, -244) -> flows under Stone Arch Bridge (+136, -180)
 * -> winds through lush Forest Valley rapids -> pours directly into the Eastern Harbor Bay!
 */
export const MOUNTAIN_STREAM_PATH = Object.freeze({
  id: "mountain_stream_main",
  name: "翠谷瀑布溪流漂流道",
  waterfall: Object.freeze({
    x: 108,
    z: -248,
    topY: 46.0,
    poolY: 22.5,
    width: 11.5,
  }),
  bridge: Object.freeze({
    x: 136,
    z: -180,
    rotY: 0.24,
    waterY: 13.8,
  }),
  points: Object.freeze([
    Object.freeze({ x: 110, waterY: 22.5, depth: 1.4, width: 10.5, z: -244, tag: "waterfall_plunge_pool" }),
    Object.freeze({ x: 128, waterY: 18.0, depth: 1.4, width: 10.5, z: -214, tag: "upper_emerald_bend" }),
    Object.freeze({ x: 136, waterY: 13.8, depth: 1.5, width: 11.2, z: -180, tag: "stone_arch_bridge" }),
    Object.freeze({ x: 144, waterY: 8.6,  depth: 1.5, width: 11.8, z: -144, tag: "forest_rapids" }),
    Object.freeze({ x: 160, waterY: 3.2,  depth: 1.6, width: 12.6, z: -110, tag: "meadow_delta" }),
    Object.freeze({ x: 168, waterY: 0.6,  depth: 1.7, width: 13.5, z: -82,  tag: "estuary_gate" }),
    Object.freeze({ x: 171, waterY: 0.05, depth: 1.8, width: 14.5, z: -60,  tag: "ocean_mouth" }),
  ]),
});

/** Deep-Water Harbor vessel berths (WORLD coordinates, guaranteed open navigable bay water). */
export const HARBOR_BERTHS = Object.freeze([
  Object.freeze({
    id: "berth_starter_beach",
    label: "阳光沙滩近岸泊位",
    kind: "player_starter",
    position: Object.freeze({ x: 3.2, y: 0, z: -22 }),
    heading: Math.PI,
    minDepthM: 2.5,
  }),
  Object.freeze({
    id: "berth_harbor_west_quay",
    label: "深水港西主码头泊位",
    kind: "player_vessel",
    position: Object.freeze({ x: 96, y: 0, z: -32 }),
    heading: Math.PI - 0.1,
    minDepthM: 5.5,
  }),
  Object.freeze({
    id: "berth_harbor_center_trade",
    label: "深水港贸易商船泊位",
    kind: "trade_ship",
    position: Object.freeze({ x: 132, y: 0, z: -36 }),
    heading: Math.PI - 0.18,
    minDepthM: 6.5,
  }),
  Object.freeze({
    id: "berth_harbor_east_expedition",
    label: "深水港远航拓荒泊位",
    kind: "npc_expedition",
    position: Object.freeze({ x: 158, y: 0, z: -28 }),
    heading: Math.PI + 0.16,
    minDepthM: 6.0,
  }),
]);

/** Shipyard drydock & launch slipways right beside South Beach & Harbor Bay! */
export const SHIPYARD_SLIPWAYS = Object.freeze([
  Object.freeze({
    id: "slipway_main_01",
    label: "主造船滑道 1 号",
    keelStart: Object.freeze({ x: 46, y: 2.0, z: -72 }),
    waterEntry: Object.freeze({ x: 42, y: 0.0, z: -42 }),
    launchTarget: Object.freeze({ x: 36, y: 0.0, z: -14 }),
    width: 11.0,
    heading: Math.atan2(42 - 46, -42 - (-72)),
  }),
  Object.freeze({
    id: "slipway_craft_02",
    label: "轻帆工坊滑道 2 号",
    keelStart: Object.freeze({ x: 64, y: 2.0, z: -68 }),
    waterEntry: Object.freeze({ x: 61, y: 0.0, z: -40 }),
    launchTarget: Object.freeze({ x: 58, y: 0.0, z: -12 }),
    width: 9.0,
    heading: Math.atan2(61 - 64, -40 - (-68)),
  }),
]);

/** Quick spatial helper: returns the nearest/containing district descriptor for a world (wx, wz). */
export function getContinentDistrictAt(wx, wz) {
  let best = null;
  let bestScore = Infinity;
  for (let i = 0; i < CONTINENT_DISTRICTS.length; i++) {
    const d = CONTINENT_DISTRICTS[i];
    const dist = Math.hypot(wx - d.center.x, wz - d.center.z);
    const norm = dist / Math.max(1, d.radius);
    if (norm < bestScore) {
      bestScore = norm;
      best = d;
    }
  }
  return bestScore <= 1.45 ? best : null;
}

/** Curated key-angle camera viewpoints matching the 8 concept frames! */
export const CONTINENT_CAMERA_PRESETS = Object.freeze({
  spawn_sea_vista: Object.freeze({
    label: "01 出生·面向大海",
    pos: Object.freeze([-2, 4.4, -60]),
    target: Object.freeze([14, 2.2, 40]),
  }),
  harbor_bay_overview: Object.freeze({
    label: "02 海港与造船厂",
    pos: Object.freeze([16, 14, -18]),
    target: Object.freeze([105, 8, -74]),
  }),
  town_market_street: Object.freeze({
    label: "03 集市与阶梯城镇",
    pos: Object.freeze([-4, 12, -74]),
    target: Object.freeze([-10, 14, -172]),
  }),
  continent_grand_panorama: Object.freeze({
    label: "中央大陆整体俯瞰全景",
    pos: Object.freeze([-40, 128, 125]),
    target: Object.freeze([6, 20, -175]),
  }),
  farmland_windmill: Object.freeze({
    label: "04 金色麦田与风车",
    pos: Object.freeze([-124, 17.5, -124]),
    target: Object.freeze([-174, 27, -208]),
  }),
  forest_waterfall_bridge: Object.freeze({
    label: "05 森林溪谷瀑布拱桥",
    pos: Object.freeze([156, 22, -138]),
    target: Object.freeze([122, 20, -214]),
  }),
  summit_castle_to_sea: Object.freeze({
    label: "06 山顶童话古堡",
    pos: Object.freeze([-42, 68, -218]),
    target: Object.freeze([-6, 74, -298]),
  }),
  lighthouse_cliff_cape: Object.freeze({
    label: "07 悬崖灯塔眺望",
    pos: Object.freeze([168, 32, -26]),
    target: Object.freeze([226, 26, -68]),
  }),
});
