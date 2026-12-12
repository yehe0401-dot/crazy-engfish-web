// 《疯狂捉英鱼 / Crazy EngFish》 — Link's Awakening × Animal Crossing 45° Tilt-Shift Toy-Diorama Layout (V4)
// Ultra-dense, handcrafted ~135m × 120m Mabe-Harbor miniature coastal village diorama!
// Every 15m × 15m camera frame is bursting with cozy Nintendo Switch diorama charm:
//   South Toronbo Beach & Timber Pier + Toy Sailboats (Spawn at z = -54)
//   -> Pastel Bunting Arch & Striped Fish/Fruit Market Stalls (z = -58..-64)
//   -> Mabe Cobblestone Plaza, Leaping Fish Fountain & 8 Glossy Pastel Cottages (z = -60..-94)
//   -> West Terraced Apple Orchard, Spinning Toy Windmill & Animal Pasture (x = -36, z = -80)
//   -> East Sparkling Turquoise Brook, Chunky Arched Stone Bridge & Waterfall Pond (x = +29, z = -76..-102)
//   -> Southeast Bluff Candy-Striped Lighthouse (x = +40, z = -54)
//   -> North Hilltop Miniature Storybook Castle (x = 0, z = -114)

export const CENTRAL_CONTINENT_V2_ENABLED = true;

export const CONTINENT_WIDTH = 136; // Compact cohesive diorama island X in [-66, +70]
export const CONTINENT_DEPTH = 122; // Compact cohesive diorama island Z in [-148, -26]

/** World origin of harbor_0 (`SAFE_ZONES[0].x = 0`, `z + islandOffsetZ = -54`). */
export const CONTINENT_WORLD_ANCHOR = Object.freeze({ x: 0, y: 0, z: -54 });

/** Compact rich bounding box of the Toy-Diorama Island in world coordinates. */
export const CONTINENT_BOUNDS = Object.freeze({
  centerX: 2,
  centerZ: -84,
  minX: -68,
  maxX: 72,
  minZ: -152,
  maxZ: -24,
  walkMinX: -72,
  walkMaxX: 76,
  walkMinZ: -156,
  walkMaxZ: -20,
  maxElevation: 16,
});

/**
 * Authoritative Player Spawn Point (WORLD coordinates).
 * Placed right at the sunlit South Village Beachfront Cobblestone Entrance:
 * From the 46° Link's Awakening telephoto diorama camera, the VERY FIRST FRAME showcases:
 *   - Crystal turquoise surf & golden beach + timber pier & bobbing toy sailboat in foreground;
 *   - Our adorable Chibi Angler centered under the Pastel Bunting Arch & Striped Market Stalls;
 *   - Cobblestone Mabe Plaza, Leaping Fish Fountain, Pastel Cottages & Fluffy Round Trees directly ahead!
 */
export const CONTINENT_PLAYER_SPAWN = Object.freeze({
  x: 0,
  y: 1.95,
  z: -54,
  yaw: 0,
  districtId: "sunny_beach",
  facingLabel: "diorama_village_square",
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

/** Ten tightly knit miniature diorama districts packed into a dense Koholint-style island. */
export const CONTINENT_DISTRICTS = Object.freeze([
  Object.freeze({
    id: "sunny_beach",
    order: 1,
    name: "阳光玩具湾",
    en: "Sunny Toy Beach",
    ownerBatch: "2A",
    biome: "golden_beach",
    center: Object.freeze({ x: -4, z: -50 }),
    radius: 26,
    baseY: 1.85,
    bounds: Object.freeze({ minX: -32, maxX: 22, minZ: -58, maxZ: -38 }),
    tags: Object.freeze(["spawn", "surf", "beach_fishing", "shells"]),
  }),
  Object.freeze({
    id: "deep_harbor",
    order: 2,
    name: "彩帆小港",
    en: "Toy Sail Harbor",
    ownerBatch: "2A",
    biome: "harbor_bay",
    center: Object.freeze({ x: 16, z: -48 }),
    radius: 22,
    baseY: 1.85,
    basinCenter: Object.freeze({ x: 18, z: -36 }),
    basinRadius: 20,
    bounds: Object.freeze({ minX: 6, maxX: 34, minZ: -60, maxZ: -28 }),
    tags: Object.freeze(["buy_ship", "ferry", "trade", "departure"]),
  }),
  Object.freeze({
    id: "shipyard",
    order: 3,
    name: "木帆船坞",
    en: "Miniature Shipyard",
    ownerBatch: "2A",
    biome: "harbor_inlet",
    center: Object.freeze({ x: 24, z: -56 }),
    radius: 14,
    baseY: 2.0,
    bounds: Object.freeze({ minX: 16, maxX: 32, minZ: -64, maxZ: -44 }),
    tags: Object.freeze(["timber_haul", "keel_build", "rig_sails", "ship_launch"]),
  }),
  Object.freeze({
    id: "medieval_market",
    order: 4,
    name: "彩旗集市",
    en: "Bunting Market Square",
    ownerBatch: "2B",
    biome: "coastal_plaza",
    center: Object.freeze({ x: 0, z: -64 }),
    radius: 16,
    baseY: 2.45,
    bounds: Object.freeze({ minX: -16, maxX: 16, minZ: -74, maxZ: -55 }),
    tags: Object.freeze(["supply_demand", "outer_island_trade", "stalls"]),
  }),
  Object.freeze({
    id: "mediterranean_town",
    order: 5,
    name: "童话渔村",
    en: "Mabe Harbor Village",
    ownerBatch: "2B",
    biome: "coastal_town",
    center: Object.freeze({ x: 0, z: -78 }),
    radius: 24,
    baseY: 2.45,
    bounds: Object.freeze({ minX: -26, maxX: 26, minZ: -96, maxZ: -60 }),
    tags: Object.freeze(["housing", "rooftop_parkour", "plaza", "fountain"]),
  }),
  Object.freeze({
    id: "pastoral_farmland",
    order: 6,
    name: "苹果牧场",
    en: "Apple Orchard & Pasture",
    ownerBatch: "2C",
    biome: "rolling_farmland",
    center: Object.freeze({ x: -34, z: -84 }),
    radius: 20,
    baseY: 5.2,
    bounds: Object.freeze({ minX: -52, maxX: -20, minZ: -102, maxZ: -66 }),
    tags: Object.freeze(["english_3d_dictionary", "orchard", "livestock"]),
  }),
  Object.freeze({
    id: "windmill_workshop",
    order: 7,
    name: "风车山坡",
    en: "Toy Windmill Terrace",
    ownerBatch: "2C",
    biome: "windmill_ridge",
    center: Object.freeze({ x: -36, z: -78 }),
    radius: 14,
    baseY: 5.4,
    bounds: Object.freeze({ minX: -48, maxX: -24, minZ: -90, maxZ: -68 }),
    tags: Object.freeze(["windmill_jump", "grain_mill"]),
  }),
  Object.freeze({
    id: "forest_valley",
    order: 8,
    name: "翡翠溪谷",
    en: "Emerald Brook & Bridge",
    ownerBatch: "2C",
    biome: "forest_valley",
    center: Object.freeze({ x: 29, z: -84 }),
    radius: 22,
    baseY: 4.2,
    bounds: Object.freeze({ minX: 16, maxX: 48, minZ: -108, maxZ: -62 }),
    tags: Object.freeze(["stream_rafting", "freshwater_fishing", "stone_bridge", "waterfall"]),
  }),
  Object.freeze({
    id: "mountaintop_castle",
    order: 9,
    name: "山顶童话堡",
    en: "Hilltop Toy Castle",
    ownerBatch: "2C",
    biome: "alpine_citadel",
    center: Object.freeze({ x: 0, z: -114 }),
    radius: 18,
    baseY: 9.2,
    bounds: Object.freeze({ minX: -18, maxX: 18, minZ: -130, maxZ: -100 }),
    tags: Object.freeze(["ancient_lore", "sea_monster_reliefs", "skate_summit"]),
  }),
  Object.freeze({
    id: "cliff_lighthouse",
    order: 10,
    name: "糖果灯塔岬",
    en: "Candy Lighthouse Bluff",
    ownerBatch: "2C",
    biome: "cliff_promontory",
    center: Object.freeze({ x: 42, z: -58 }),
    radius: 16,
    baseY: 6.2,
    bounds: Object.freeze({ minX: 30, maxX: 56, minZ: -70, maxZ: -44 }),
    tags: Object.freeze(["chart_reveal", "cliff_diving", "beacon"]),
  }),
]);

export const CONTINENT_DISTRICT_BY_ID = Object.freeze(
  Object.fromEntries(CONTINENT_DISTRICTS.map((d) => [d.id, d]))
);

/** Cobblestone Mountain-to-Beach Promenade & Skateboarding Track! */
export const MOUNTAIN_SKATE_ROAD = Object.freeze({
  id: "mountain_skate_road",
  name: "古堡-喷泉-海滩石板大道",
  width: 5.2,
  shoulderWidth: 2.0,
  points: Object.freeze([
    Object.freeze({ x: 0,   y: 9.2,  z: -106, width: 5.0, tag: "castle_gate" }),
    Object.freeze({ x: -7,  y: 7.4,  z: -99,  width: 4.8, tag: "north_bend" }),
    Object.freeze({ x: -4,  y: 4.8,  z: -91,  width: 4.8, tag: "upper_lane" }),
    Object.freeze({ x: 0,   y: 2.45, z: -83,  width: 5.5, tag: "north_plaza" }),
    Object.freeze({ x: 0,   y: 2.45, z: -74,  width: 9.0, tag: "fountain_plaza" }),
    Object.freeze({ x: 0,   y: 2.45, z: -63,  width: 6.2, tag: "market_gate" }),
    Object.freeze({ x: 0,   y: 1.95, z: -53,  width: 5.6, tag: "beach_entry" }),
  ]),
});

/** Cozy cobblestone side lanes linking Orchard/Windmill (West), Stone Bridge (East), Harbor & Lighthouse. */
export const CONTINENT_SECONDARY_ROADS = Object.freeze([
  Object.freeze({
    id: "west_orchard_lane",
    width: 4.2,
    shoulderWidth: 1.6,
    points: Object.freeze([
      Object.freeze({ x: -8,  y: 2.45, z: -74, width: 4.6 }),
      Object.freeze({ x: -19, y: 3.4,  z: -76, width: 4.2 }),
      Object.freeze({ x: -29, y: 5.2,  z: -79, width: 4.4 }),
      Object.freeze({ x: -35, y: 5.4,  z: -86, width: 4.4 }),
    ]),
  }),
  Object.freeze({
    id: "east_bridge_lane",
    width: 4.2,
    shoulderWidth: 1.6,
    points: Object.freeze([
      Object.freeze({ x: 8,   y: 2.45, z: -74, width: 4.6 }),
      Object.freeze({ x: 19,  y: 2.6,  z: -75, width: 4.2 }),
      Object.freeze({ x: 29,  y: 3.4,  z: -76, width: 4.2 }),
      Object.freeze({ x: 39,  y: 5.0,  z: -68, width: 4.0 }),
      Object.freeze({ x: 41,  y: 6.2,  z: -60, width: 4.4 }),
    ]),
  }),
  Object.freeze({
    id: "harbor_beach_lane",
    width: 4.4,
    shoulderWidth: 1.6,
    points: Object.freeze([
      Object.freeze({ x: -16, y: 2.1,  z: -56, width: 4.2 }),
      Object.freeze({ x: 0,   y: 2.0,  z: -54, width: 5.0 }),
      Object.freeze({ x: 11,  y: 1.95, z: -52, width: 4.6 }),
      Object.freeze({ x: 22,  y: 2.0,  z: -54, width: 4.4 }),
    ]),
  }),
]);

/** Sparkling Turquoise Brook & Mini Waterfall flowing under the Stone Arch Bridge into the East Bay! */
export const MOUNTAIN_STREAM_PATH = Object.freeze({
  id: "emerald_brook",
  name: "翡翠瀑布溪流",
  waterfall: Object.freeze({
    x: 29,
    z: -102,
    topY: 9.8,
    poolY: 4.0,
    width: 5.2,
  }),
  points: Object.freeze([
    Object.freeze({ x: 29, waterY: 4.0,  depth: 0.9, width: 5.4, z: -100, tag: "waterfall_plunge_pool" }),
    Object.freeze({ x: 29, waterY: 3.2,  depth: 0.9, width: 5.0, z: -88,  tag: "upper_emerald_bend" }),
    Object.freeze({ x: 29, waterY: 2.2,  depth: 1.0, width: 5.2, z: -76,  tag: "stone_arch_bridge" }),
    Object.freeze({ x: 28, waterY: 1.1,  depth: 1.0, width: 5.6, z: -64,  tag: "harbor_mouth" }),
    Object.freeze({ x: 27, waterY: 0.05, depth: 1.2, width: 6.8, z: -50,  tag: "ocean_mouth" }),
  ]),
});

/** Harbor vessel berths (WORLD coordinates, guaranteed open turquoise bay water). */
export const HARBOR_BERTHS = Object.freeze([
  Object.freeze({
    id: "berth_starter_beach",
    label: "阳光玩具湾近岸泊位",
    kind: "player_starter",
    position: Object.freeze({ x: 3.2, y: 0, z: -32 }),
    heading: Math.PI,
    minDepthM: 2.5,
  }),
  Object.freeze({
    id: "berth_harbor_pier",
    label: "木栈码头泊位",
    kind: "player_vessel",
    position: Object.freeze({ x: 16, y: 0, z: -37 }),
    heading: Math.PI - 0.12,
    minDepthM: 3.5,
  }),
  Object.freeze({
    id: "berth_harbor_west",
    label: "西湾帆船泊位",
    kind: "trade_ship",
    position: Object.freeze({ x: -14, y: 0, z: -36 }),
    heading: Math.PI + 0.22,
    minDepthM: 3.5,
  }),
]);

/** Miniature Shipyard launch slipway along the eastern bay. */
export const SHIPYARD_SLIPWAYS = Object.freeze([
  Object.freeze({
    id: "slipway_main_01",
    label: "木帆船坞滑道",
    keelStart: Object.freeze({ x: 21, y: 2.0, z: -56 }),
    waterEntry: Object.freeze({ x: 21, y: 0.0, z: -42 }),
    launchTarget: Object.freeze({ x: 21, y: 0.0, z: -26 }),
    width: 6.5,
    heading: Math.PI,
  }),
]);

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
  return bestScore <= 1.5 ? best : null;
}

/** Curated 46° Link's Awakening Diorama inspection viewpoints! */
export const CONTINENT_CAMERA_PRESETS = Object.freeze({
  spawn_sea_vista: Object.freeze({
    label: "01 出生·海滩与彩旗集市入口",
    pos: Object.freeze([0, 24.5, -31]),
    target: Object.freeze([0, 2.2, -57]),
  }),
  town_market_street: Object.freeze({
    label: "02 喷泉广场与童话渔村",
    pos: Object.freeze([0, 25.0, -50]),
    target: Object.freeze([0, 2.8, -75]),
  }),
  farmland_windmill: Object.freeze({
    label: "03 苹果牧场与转动风车",
    pos: Object.freeze([-34, 27.5, -56]),
    target: Object.freeze([-34, 5.2, -80]),
  }),
  forest_waterfall_bridge: Object.freeze({
    label: "04 翡翠溪谷石拱桥与瀑布",
    pos: Object.freeze([29, 26.5, -54]),
    target: Object.freeze([29, 3.8, -80]),
  }),
  summit_castle_to_sea: Object.freeze({
    label: "05 山顶童话古堡",
    pos: Object.freeze([0, 31.5, -88]),
    target: Object.freeze([0, 9.2, -112]),
  }),
  lighthouse_cliff_cape: Object.freeze({
    label: "06 糖果悬崖灯塔",
    pos: Object.freeze([38, 28.0, -34]),
    target: Object.freeze([40, 6.2, -58]),
  }),
  continent_grand_panorama: Object.freeze({
    label: "整座织梦岛盒庭俯瞰",
    pos: Object.freeze([0, 64, -14]),
    target: Object.freeze([0, 4.0, -82]),
  }),
});
