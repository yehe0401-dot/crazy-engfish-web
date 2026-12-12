// 《疯狂捉英鱼 / Crazy EngFish》Central Continent V2 — Authoritative Shared Spatial Contract (Wave 1A · Batch 1)
// Read-only single source of truth shared across Wave 2A (harborShipyard), Wave 2B (mediterraneanTown),
// Wave 2C (highlandsAndFun), and Wave 3 (continentLivingWorld).
//
// Coordinate conventions:
// - Primary coordinates in this file are WORLD coordinates (meters, right-handed Three.js: +X East, -Z North, +Z South, +Y Up).
// - `harbor_0` local anchor in SAFE_ZONES[0] is `(0, 0, -54)`. Use `continentWorldToLocal` / `continentLocalToWorld`
//   when attaching meshes under the `harbor_0` island group (`islandGrp`).
// - Spawn point `(0, 1.85, -54)` sits on the south-central Sunny Grand Beach & Harbor Promenade facing South-Southeast
//   (`yaw = Math.PI - 0.16`) directly across the golden beach, sheltered Deep-Water Harbor, Cliffside Lighthouse headland,
//   and boundless sunlit Zelda ocean ("出生位置永远面朝大海").

export const CENTRAL_CONTINENT_V2_ENABLED = true;

export const CONTINENT_WIDTH = 2000; // East-West span (m), X in [-1000, +1000]
export const CONTINENT_DEPTH = 1500; // North-South span (m), Z in [-1430, +70]

/** World origin of harbor_0 (`SAFE_ZONES[0].x = 0`, `z + islandOffsetZ = -54`). */
export const CONTINENT_WORLD_ANCHOR = Object.freeze({ x: 0, y: 0, z: -54 });

/** Geometric center & bounding box of the 2km x 1.5km continent landmass in world coordinates. */
export const CONTINENT_BOUNDS = Object.freeze({
  centerX: 0,
  centerZ: -680,
  minX: -1020,
  maxX: 1020,
  minZ: -1450,
  maxZ: 90,
  walkMinX: -1060,
  walkMaxX: 1060,
  walkMinZ: -1480,
  walkMaxZ: 120,
  maxElevation: 136,
});

/**
 * Authoritative Player Spawn Point (WORLD coordinates).
 * Placed on the sunlit south-central beach promenade looking South-Southeast across the open ocean,
 * curving golden beach, Deep-Water Harbor bay, and Cliffside Lighthouse promontory.
 * Note: In CameraRig/PlayerController, forward vector is `(sin(yaw), 0, -cos(yaw))`, so `yaw = PI - 0.16`
 * faces `(+0.159, 0, +0.987)` — straight toward the sunlit sea & harbor mouth.
 */
export const CONTINENT_PLAYER_SPAWN = Object.freeze({
  x: 0,
  y: 1.85,
  z: -54,
  yaw: Number((Math.PI - 0.16).toFixed(4)),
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

/**
 * Ten locked content districts across the 2km x 1.5km Central Continent V2.
 * Ordered from South shore -> Amphitheater coastal town -> Rolling highlands -> Valley & Summits.
 * Every Wave 2 / Wave 3 module reads district centers, bounds, radii & target elevations from here.
 */
export const CONTINENT_DISTRICTS = Object.freeze([
  Object.freeze({
    id: "sunny_beach",
    order: 1,
    name: "阳光大沙滩",
    en: "Sunny Grand Beach",
    ownerBatch: "2A",
    biome: "golden_beach",
    center: Object.freeze({ x: -210, z: -65 }),
    radius: 260,
    baseY: 1.8,
    bounds: Object.freeze({ minX: -580, maxX: 30, minZ: -175, maxZ: 30 }),
    tags: Object.freeze(["spawn", "surf", "beach_fishing", "shells", "npc_gathering"]),
  }),
  Object.freeze({
    id: "deep_harbor",
    order: 2,
    name: "深水港",
    en: "Deep-Water Harbor",
    ownerBatch: "2A",
    biome: "harbor_bay",
    center: Object.freeze({ x: 145, z: -132 }),
    radius: 175,
    baseY: 1.9,
    basinCenter: Object.freeze({ x: 165, z: -18 }),
    basinRadius: 120,
    bounds: Object.freeze({ minX: 25, maxX: 325, minZ: -215, maxZ: 50 }),
    tags: Object.freeze(["buy_ship", "ferry", "trade", "departure"]),
  }),
  Object.freeze({
    id: "shipyard",
    order: 3,
    name: "造船厂",
    en: "Grand Shipyard",
    ownerBatch: "2A",
    biome: "harbor_inlet",
    center: Object.freeze({ x: 360, z: -140 }),
    radius: 115,
    baseY: 2.2,
    bounds: Object.freeze({ minX: 265, maxX: 465, minZ: -235, maxZ: -35 }),
    tags: Object.freeze(["timber_haul", "keel_build", "rig_sails", "ship_launch"]),
  }),
  Object.freeze({
    id: "medieval_market",
    order: 4,
    name: "中世纪集市",
    en: "Medieval Harbor Market",
    ownerBatch: "2B",
    biome: "coastal_plaza",
    center: Object.freeze({ x: -35, z: -225 }),
    radius: 120,
    baseY: 11.5,
    bounds: Object.freeze({ minX: -155, maxX: 95, minZ: -315, maxZ: -135 }),
    tags: Object.freeze(["supply_demand", "outer_island_trade", "stalls"]),
  }),
  Object.freeze({
    id: "mediterranean_town",
    order: 5,
    name: "居民街道",
    en: "Mediterranean Terraced Town",
    ownerBatch: "2B",
    biome: "terraced_town",
    center: Object.freeze({ x: -145, z: -365 }),
    radius: 230,
    baseY: 23.0,
    terraces: Object.freeze([
      Object.freeze({ tier: 1, label: "下街海景露台", center: Object.freeze({ x: -115, z: -295 }), rx: 145, rz: 58, y: 16.5 }),
      Object.freeze({ tier: 2, label: "中街拱门广场", center: Object.freeze({ x: -155, z: -370 }), rx: 165, rz: 64, y: 24.0 }),
      Object.freeze({ tier: 3, label: "上街钟楼高台", center: Object.freeze({ x: -185, z: -445 }), rx: 140, rz: 54, y: 32.0 }),
    ]),
    bounds: Object.freeze({ minX: -385, maxX: 115, minZ: -495, maxZ: -235 }),
    tags: Object.freeze(["residents", "letters", "rooftop_parkour", "life_events"]),
  }),
  Object.freeze({
    id: "pastoral_farmland",
    order: 6,
    name: "农田牧场",
    en: "Pastoral Farmlands",
    ownerBatch: "2C",
    biome: "rolling_meadow",
    center: Object.freeze({ x: -435, z: -615 }),
    radius: 235,
    baseY: 32.0,
    bounds: Object.freeze({ minX: -675, maxX: -175, minZ: -815, maxZ: -435 }),
    tags: Object.freeze(["english_3d_dictionary", "wheat", "cow", "sheep", "fence", "cart"]),
  }),
  Object.freeze({
    id: "windmill_workshop",
    order: 7,
    name: "风车工坊",
    en: "Windmill Ridge Workshop",
    ownerBatch: "2C",
    biome: "breezy_ridge",
    center: Object.freeze({ x: -690, z: -460 }),
    radius: 145,
    baseY: 50.0,
    bounds: Object.freeze({ minX: -845, maxX: -535, minZ: -600, maxZ: -320 }),
    tags: Object.freeze(["mill", "bread", "blade_jump", "ocean_vista"]),
  }),
  Object.freeze({
    id: "forest_valley",
    order: 8,
    name: "森林溪谷",
    en: "Emerald Forest Valley",
    ownerBatch: "2C",
    biome: "forest_gorge",
    center: Object.freeze({ x: 360, z: -640 }),
    radius: 280,
    baseY: 28.0,
    bounds: Object.freeze({ minX: 135, maxX: 675, minZ: -985, maxZ: -245 }),
    tags: Object.freeze(["foraging", "freshwater_fishing", "hidden_chests", "stream_rafting"]),
  }),
  Object.freeze({
    id: "mountaintop_castle",
    order: 9,
    name: "山顶古堡",
    en: "Mountaintop Ancient Citadel",
    ownerBatch: "2C",
    biome: "alpine_citadel",
    center: Object.freeze({ x: -40, z: -1120 }),
    radius: 155,
    baseY: 116.0,
    bounds: Object.freeze({ minX: -210, maxX: 130, minZ: -1275, maxZ: -955 }),
    tags: Object.freeze(["ancient_charts", "sea_monster_reliefs", "lost_words", "skate_start"]),
  }),
  Object.freeze({
    id: "cliff_lighthouse",
    order: 10,
    name: "悬崖灯塔",
    en: "Sea-Cliff Lighthouse Cape",
    ownerBatch: "2C",
    biome: "sea_cliff",
    center: Object.freeze({ x: 610, z: -110 }),
    radius: 130,
    baseY: 42.0,
    bounds: Object.freeze({ minX: 480, maxX: 745, minZ: -240, maxZ: 45 }),
    tags: Object.freeze(["lookout", "reveal_chart", "ocean_intel", "cliff_dive"]),
  }),
]);

export const CONTINENT_DISTRICT_BY_ID = Object.freeze(
  Object.fromEntries(CONTINENT_DISTRICTS.map((d) => [d.id, d]))
);

/**
 * Primary Mountain Switchback Road (主盘山道 — 供 Batch 4 山地滑板从山顶直冲阳光大沙滩).
 * Strictly monotonic downhill from Mountaintop Ancient Citadel (116m) -> Windmill/Farmland ridge ->
 * Mediterranean Town overlook -> Medieval Market -> Sunny Grand Beach surf (0.5m).
 * Directly graded into `continentTerrain.js` heightfield for silky-smooth riding & walking!
 */
export const MOUNTAIN_SKATE_ROAD = Object.freeze({
  id: "mountain_skate_road_main",
  name: "山顶盘山滑板大道",
  width: 11.5,
  shoulderWidth: 16.0,
  surface: "road",
  points: Object.freeze([
    Object.freeze({ x: -40,  y: 115.5, z: -1050, tag: "castle_gate_start" }),
    Object.freeze({ x: -165, y: 98.0,  z: -1005, tag: "alpine_ridge_w" }),
    Object.freeze({ x: -320, y: 78.0,  z: -935,  tag: "switchback_1" }),
    Object.freeze({ x: -480, y: 60.0,  z: -840,  tag: "switchback_2" }),
    Object.freeze({ x: -585, y: 47.0,  z: -710,  tag: "farmland_overlook" }),
    Object.freeze({ x: -625, y: 45.5,  z: -545,  tag: "windmill_pass" }),
    Object.freeze({ x: -520, y: 36.5,  z: -440,  tag: "meadow_sweep" }),
    Object.freeze({ x: -365, y: 28.5,  z: -395,  tag: "upper_town_curve" }),
    Object.freeze({ x: -225, y: 22.0,  z: -340,  tag: "mid_town_vista" }),
    Object.freeze({ x: -95,  y: 13.0,  z: -255,  tag: "market_turn" }),
    Object.freeze({ x: -145, y: 6.8,   z: -175,  tag: "coastal_boulevard" }),
    Object.freeze({ x: -205, y: 2.9,   z: -105,  tag: "beach_approach" }),
    Object.freeze({ x: -225, y: 1.15,  z: -48,   tag: "sunny_beach_finish" }),
  ]),
});

/**
 * Secondary paved coastal & headland connector roads graded cleanly into the terrain.
 * Connects Spawn Promenade <-> Market <-> Deep Harbor <-> Shipyard <-> Cliffside Lighthouse <-> Forest Valley.
 */
export const CONTINENT_SECONDARY_ROADS = Object.freeze([
  Object.freeze({
    id: "road_promenade_to_market",
    name: "海滨迎宾大道",
    width: 9.0,
    shoulderWidth: 6.5,
    surface: "road",
    points: Object.freeze([
      Object.freeze({ x: 0,   y: 1.85, z: -54 }),
      Object.freeze({ x: -10, y: 4.6,  z: -115 }),
      Object.freeze({ x: -24, y: 8.8,  z: -172 }),
      Object.freeze({ x: -35, y: 11.5, z: -225 }),
    ]),
  }),
  Object.freeze({
    id: "road_harbor_to_shipyard",
    name: "深水港环湾路",
    width: 8.5,
    shoulderWidth: 6.0,
    surface: "road",
    points: Object.freeze([
      Object.freeze({ x: 0,   y: 1.85, z: -54 }),
      Object.freeze({ x: 55,  y: 2.0,  z: -95 }),
      Object.freeze({ x: 145, y: 1.9,  z: -118 }),
      Object.freeze({ x: 255, y: 2.1,  z: -130 }),
      Object.freeze({ x: 355, y: 2.2,  z: -140 }),
    ]),
  }),
  Object.freeze({
    id: "road_shipyard_to_lighthouse",
    name: "灯塔悬崖盘路",
    width: 7.5,
    shoulderWidth: 5.5,
    surface: "road",
    points: Object.freeze([
      Object.freeze({ x: 375, y: 2.4,  z: -155 }),
      Object.freeze({ x: 465, y: 11.0, z: -195 }),
      Object.freeze({ x: 555, y: 24.5, z: -200 }),
      Object.freeze({ x: 625, y: 36.0, z: -160 }),
      Object.freeze({ x: 610, y: 42.0, z: -110 }),
    ]),
  }),
  Object.freeze({
    id: "road_market_to_forest_valley",
    name: "溪谷林荫小道",
    width: 7.2,
    shoulderWidth: 5.5,
    surface: "road",
    points: Object.freeze([
      Object.freeze({ x: 30,  y: 11.8, z: -230 }),
      Object.freeze({ x: 145, y: 15.5, z: -295 }),
      Object.freeze({ x: 245, y: 19.5, z: -395 }),
      Object.freeze({ x: 315, y: 24.0, z: -510 }),
    ]),
  }),
]);

/**
 * Mountain Stream Rafting Path (山间溪流路径 — 供 Batch 4 溪流漂流从山溪直冲入海).
 * Physically carved as a continuous U-shaped channel into `continentTerrain.js` with an animated
 * turquoise flowing water ribbon sitting at `waterY` (`bedY = waterY - depth`).
 */
export const MOUNTAIN_STREAM_PATH = Object.freeze({
  id: "mountain_stream_main",
  name: "翠谷山溪漂流河道",
  points: Object.freeze([
    Object.freeze({ x: 88,  waterY: 86.0, depth: 1.6, width: 11.0, z: -1025, tag: "alpine_spring_source" }),
    Object.freeze({ x: 175, waterY: 71.0, depth: 1.7, width: 12.0, z: -945,  tag: "upper_cascade" }),
    Object.freeze({ x: 280, waterY: 54.5, depth: 1.8, width: 13.5, z: -855,  tag: "pine_gorge_1" }),
    Object.freeze({ x: 375, waterY: 39.0, depth: 1.9, width: 14.5, z: -745,  tag: "forest_rapids_1" }),
    Object.freeze({ x: 405, waterY: 27.5, depth: 1.9, width: 15.5, z: -615,  tag: "emerald_pool" }),
    Object.freeze({ x: 345, waterY: 18.0, depth: 1.9, width: 16.5, z: -495,  tag: "bridge_bend" }),
    Object.freeze({ x: 415, waterY: 10.2, depth: 2.0, width: 17.5, z: -375,  tag: "lower_rapids" }),
    Object.freeze({ x: 465, waterY: 4.2,  depth: 2.1, width: 19.5, z: -255,  tag: "meadow_delta" }),
    Object.freeze({ x: 455, waterY: 1.1,  depth: 2.2, width: 22.0, z: -135,  tag: "estuary_gate" }),
    Object.freeze({ x: 445, waterY: 0.12, depth: 2.4, width: 26.0, z: -28,   tag: "ocean_mouth" }),
    Object.freeze({ x: 455, waterY: -0.1, depth: 2.6, width: 30.0, z: 32,    tag: "open_bay_exit" }),
  ]),
});

/** Deep-Water Harbor vessel berths (WORLD coordinates, guaranteed open navigable harbor water). */
export const HARBOR_BERTHS = Object.freeze([
  Object.freeze({
    id: "berth_starter_beach",
    label: "阳光沙滩近岸泊位",
    kind: "player_starter",
    position: Object.freeze({ x: 3.2, y: 0, z: -6.2 }),
    heading: Math.PI, // Facing South (+Z) toward open sea
    minDepthM: 2.5,
  }),
  Object.freeze({
    id: "berth_harbor_west_quay",
    label: "深水港西主码头泊位",
    kind: "player_vessel",
    position: Object.freeze({ x: 88, y: 0, z: -22 }),
    heading: Math.PI,
    minDepthM: 5.5,
  }),
  Object.freeze({
    id: "berth_harbor_center_trade",
    label: "深水港贸易商船泊位",
    kind: "trade_ship",
    position: Object.freeze({ x: 165, y: 0, z: -38 }),
    heading: Math.PI - 0.15,
    minDepthM: 7.0,
  }),
  Object.freeze({
    id: "berth_harbor_east_expedition",
    label: "深水港远航拓荒泊位",
    kind: "npc_expedition",
    position: Object.freeze({ x: 248, y: 0, z: -26 }),
    heading: Math.PI + 0.18,
    minDepthM: 6.5,
  }),
]);

/** Shipyard drydock & launch slipways (WORLD coordinates) for Batch 2A staged shipbuilding. */
export const SHIPYARD_SLIPWAYS = Object.freeze([
  Object.freeze({
    id: "slipway_main_01",
    label: "主造船滑道 1 号",
    keelStart: Object.freeze({ x: 356, y: 2.2, z: -124 }),
    waterEntry: Object.freeze({ x: 312, y: 0.0, z: -64 }),
    launchTarget: Object.freeze({ x: 274, y: 0.0, z: -12 }),
    width: 14.0,
    heading: Math.atan2(312 - 356, -64 - (-124)),
  }),
  Object.freeze({
    id: "slipway_craft_02",
    label: "轻帆工坊滑道 2 号",
    keelStart: Object.freeze({ x: 388, y: 2.2, z: -112 }),
    waterEntry: Object.freeze({ x: 352, y: 0.0, z: -56 }),
    launchTarget: Object.freeze({ x: 325, y: 0.0, z: -8 }),
    width: 10.5,
    heading: Math.atan2(352 - 388, -56 - (-112)),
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

/** Curated key-angle camera viewpoints for WebGL self-inspection & showcase photography. */
export const CONTINENT_CAMERA_PRESETS = Object.freeze({
  spawn_sea_vista: Object.freeze({
    label: "出生点面朝大海",
    pos: Object.freeze([-4, 5.2, -62]),
    target: Object.freeze([22, 2.2, 48]),
  }),
  harbor_bay_overview: Object.freeze({
    label: "阳光大沙滩与深水港鸟瞰",
    pos: Object.freeze([-160, 88, 175]),
    target: Object.freeze([95, 16, -240]),
  }),
  continent_grand_panorama: Object.freeze({
    label: "2km中央大陆全景",
    pos: Object.freeze([-520, 320, 420]),
    target: Object.freeze([20, 38, -620]),
  }),
  summit_castle_to_sea: Object.freeze({
    label: "山顶古堡俯瞰盘山道与大海",
    pos: Object.freeze([-60, 148, -1195]),
    target: Object.freeze([-80, 18, -120]),
  }),
  forest_stream_valley: Object.freeze({
    label: "森林溪谷与入海口",
    pos: Object.freeze([520, 115, -420]),
    target: Object.freeze([355, 22, -680]),
  }),
  lighthouse_cliff_cape: Object.freeze({
    label: "悬崖灯塔岬角",
    pos: Object.freeze([830, 74, 145]),
    target: Object.freeze([520, 26, -155]),
  }),
});
