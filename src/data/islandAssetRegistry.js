// Unified Modular Island Asset Registry (M2.1)
// Separates reusable asset definitions (prefabs) from island placement instances.
// Shared by Official Sunlight Island V2, custom frontier islands, and future 6-player co-op private islands.
// Strictly all-ages friendly (zero alcohol/gambling themes).

export const ASSET_CATEGORIES = Object.freeze([
  "terrain",
  "building",
  "road",
  "vegetation",
  "port",
  "decor",
]);

export const REQUIRED_ASSET_FIELDS = Object.freeze([
  "assetId",
  "category",
  "footprint",
  "position",
  "rotation",
  "scale",
  "collider",
  "entranceAnchor",
  "placementRules",
  "unlockCondition",
  "buildCost",
]);

function def(spec) {
  return Object.freeze({
    assetId: spec.assetId,
    name: spec.name,
    category: spec.category,
    footprint: Object.freeze({ width: 1, depth: 1, height: 1, shape: "rect", ...spec.footprint }),
    position: Object.freeze({ x: 0, y: 0, z: 0, ...spec.position }),
    rotation: Object.freeze({ x: 0, y: 0, z: 0, ...spec.rotation }),
    scale: Object.freeze({ x: 1, y: 1, z: 1, ...spec.scale }),
    collider: Object.freeze({ type: "none", ...spec.collider }),
    entranceAnchor: spec.entranceAnchor ? Object.freeze({ x: 0, y: 0, z: 0, yaw: 0, ...spec.entranceAnchor }) : null,
    placementRules: Object.freeze({
      allowedTiers: [0, 1, 2],
      minSpacing: 1.0,
      alignToSlope: false,
      maxPerIsland: 64,
      coopEditable: true,
      ...spec.placementRules,
    }),
    unlockCondition: Object.freeze({ type: "starter", level: 1, questStep: null, ...spec.unlockCondition }),
    buildCost: Object.freeze({ gold: 0, stone: 0, wood: 0, fishLetters: [], ...spec.buildCost }),
    visual: Object.freeze({ lowPoly: true, instanced: false, prefabKey: spec.assetId, ...spec.visual }),
  });
}

export const ISLAND_ASSET_REGISTRY = Object.freeze({
  // ======================== 1. TERRAIN (地形) ========================
  terrain_tier0_beach: def({
    assetId: "terrain_tier0_beach",
    name: "低层环岛沙滩台地",
    category: "terrain",
    footprint: { width: 84, depth: 84, height: 1.15, shape: "organic_ring" },
    collider: { type: "none" },
    placementRules: { allowedTiers: [0], maxPerIsland: 1, coopEditable: false },
    visual: { prefabKey: "terrain_tier_base", tier: 0 },
  }),
  terrain_tier1_plaza: def({
    assetId: "terrain_tier1_plaza",
    name: "中层生活广场草地台地",
    category: "terrain",
    footprint: { width: 72, depth: 70, height: 0.9, shape: "organic_plateau" },
    collider: { type: "none" },
    placementRules: { allowedTiers: [1], maxPerIsland: 4, coopEditable: true },
    visual: { prefabKey: "terrain_tier_mid", tier: 1 },
  }),
  terrain_tier2_summit: def({
    assetId: "terrain_tier2_summit",
    name: "高层灯塔观景山台",
    category: "terrain",
    footprint: { width: 28, depth: 24, height: 3.35, shape: "organic_plateau" },
    collider: { type: "none" },
    placementRules: { allowedTiers: [2], maxPerIsland: 2, coopEditable: true },
    visual: { prefabKey: "terrain_tier_high", tier: 2 },
  }),
  terrain_curved_ramp: def({
    assetId: "terrain_curved_ramp",
    name: "自然弯曲步行坡道",
    category: "terrain",
    footprint: { width: 4.8, depth: 18.0, height: 3.35, shape: "spline_ramp" },
    collider: { type: "none" },
    placementRules: { allowedTiers: [0, 1, 2], alignToSlope: true, maxPerIsland: 8 },
    visual: { prefabKey: "terrain_ramp" },
  }),
  terrain_cliff_rock: def({
    assetId: "terrain_cliff_rock",
    name: "海岸低模岩壁块",
    category: "terrain",
    footprint: { width: 4.5, depth: 4.5, height: 3.2, shape: "circle" },
    collider: { type: "circle", radius: 2.1 },
    placementRules: { allowedTiers: [0, 1, 2], minSpacing: 2.5, maxPerIsland: 48 },
    buildCost: { stone: 2 },
    visual: { prefabKey: "cliff_rock", instanced: true },
  }),

  // ======================== 2. BUILDING (建筑) ========================
  bldg_fishing_workshop: def({
    assetId: "bldg_fishing_workshop",
    name: "钓鱼工坊（中空可进入）",
    category: "building",
    footprint: { width: 10.4, depth: 8.4, height: 6.1, shape: "rect" },
    collider: { type: "hollow_room", halfW: 5.2, halfD: 4.2, wallThickness: 0.38, doorHalfW: 1.62, doorSide: "+z" },
    entranceAnchor: { x: 0, y: 0, z: 5.0, yaw: Math.PI },
    placementRules: { allowedTiers: [1], minSpacing: 4.0, maxPerIsland: 2 },
    unlockCondition: { type: "starter", level: 1 },
    buildCost: { gold: 300, wood: 12, stone: 8 },
    visual: { prefabKey: "workshop_hollow" },
  }),
  bldg_seaside_teahouse: def({
    assetId: "bldg_seaside_teahouse",
    name: "阳光海边茶馆（全年龄社交/PK屋）",
    category: "building",
    footprint: { width: 10.8, depth: 8.8, height: 6.3, shape: "rect" },
    collider: { type: "hollow_room", halfW: 5.4, halfD: 4.4, wallThickness: 0.38, doorHalfW: 1.65, doorSide: "+z" },
    entranceAnchor: { x: 0, y: 0, z: 5.2, yaw: Math.PI },
    placementRules: { allowedTiers: [1], minSpacing: 4.0, maxPerIsland: 2 },
    unlockCondition: { type: "starter", level: 1 },
    buildCost: { gold: 450, wood: 16, stone: 10 },
    visual: { prefabKey: "teahouse_hollow" },
  }),
  bldg_service_hut: def({
    assetId: "bldg_service_hut",
    name: "岛屿服务小屋（鱼获收购/补给）",
    category: "building",
    footprint: { width: 6.4, depth: 5.2, height: 4.4, shape: "rect" },
    collider: { type: "aabb", halfW: 3.2, halfD: 2.6 },
    entranceAnchor: { x: 0, y: 0, z: 3.4, yaw: Math.PI },
    placementRules: { allowedTiers: [0, 1], minSpacing: 3.0, maxPerIsland: 3 },
    unlockCondition: { type: "starter", level: 1 },
    buildCost: { gold: 220, wood: 8, stone: 4 },
    visual: { prefabKey: "service_hut" },
  }),
  bldg_lighthouse_landmark: def({
    assetId: "bldg_lighthouse_landmark",
    name: "阳光灯塔（全岛高层主地标）",
    category: "building",
    footprint: { width: 5.4, depth: 5.4, height: 15.5, shape: "circle" },
    collider: { type: "circle", radius: 2.75 },
    entranceAnchor: { x: 0, y: 0, z: 3.6, yaw: Math.PI },
    placementRules: { allowedTiers: [2], minSpacing: 5.0, maxPerIsland: 1 },
    unlockCondition: { type: "level", level: 3 },
    buildCost: { gold: 1200, stone: 30, wood: 10 },
    visual: { prefabKey: "lighthouse_v2" },
  }),
  bldg_summit_pavilion: def({
    assetId: "bldg_summit_pavilion",
    name: "山顶观海凉亭",
    category: "building",
    footprint: { width: 5.6, depth: 5.6, height: 4.2, shape: "circle" },
    collider: { type: "none" },
    entranceAnchor: { x: 0, y: 0, z: 3.0, yaw: Math.PI },
    placementRules: { allowedTiers: [1, 2], minSpacing: 3.5, maxPerIsland: 2 },
    unlockCondition: { type: "level", level: 2 },
    buildCost: { gold: 400, wood: 14, stone: 6 },
    visual: { prefabKey: "summit_pavilion" },
  }),

  // ======================== 3. ROAD (道路) ========================
  road_curved_cobble: def({
    assetId: "road_curved_cobble",
    name: "自然弯曲石板步道",
    category: "road",
    footprint: { width: 3.6, depth: 12.0, height: 0.08, shape: "spline" },
    collider: { type: "none" },
    placementRules: { allowedTiers: [0, 1, 2], alignToSlope: true, maxPerIsland: 32 },
    buildCost: { stone: 2 },
    visual: { prefabKey: "road_cobble_spline" },
  }),
  road_mountain_steps: def({
    assetId: "road_mountain_steps",
    name: "弯曲登山石阶路",
    category: "road",
    footprint: { width: 3.2, depth: 14.0, height: 3.35, shape: "spline" },
    collider: { type: "none" },
    placementRules: { allowedTiers: [1, 2], alignToSlope: true, maxPerIsland: 16 },
    buildCost: { stone: 4 },
    visual: { prefabKey: "road_steps_spline" },
  }),

  // ======================== 4. VEGETATION (植被) ========================
  veg_palm_tree: def({
    assetId: "veg_palm_tree",
    name: "海风椰子树",
    category: "vegetation",
    footprint: { width: 1.6, depth: 1.6, height: 8.8, shape: "circle" },
    collider: { type: "circle", radius: 0.55 },
    placementRules: { allowedTiers: [0, 1, 2], minSpacing: 2.4, maxPerIsland: 40 },
    buildCost: { gold: 30 },
    visual: { prefabKey: "palm_tree", instanced: true },
  }),
  veg_flower_bed: def({
    assetId: "veg_flower_bed",
    name: "彩色海岛花圃",
    category: "vegetation",
    footprint: { width: 3.2, depth: 1.6, height: 0.55, shape: "rect" },
    collider: { type: "none" },
    placementRules: { allowedTiers: [1, 2], minSpacing: 1.2, maxPerIsland: 48 },
    buildCost: { gold: 25 },
    visual: { prefabKey: "flower_bed", instanced: true },
  }),
  veg_coastal_bush: def({
    assetId: "veg_coastal_bush",
    name: "低模海风灌木簇",
    category: "vegetation",
    footprint: { width: 1.5, depth: 1.5, height: 1.0, shape: "circle" },
    collider: { type: "none" },
    placementRules: { allowedTiers: [0, 1, 2], minSpacing: 1.0, maxPerIsland: 64 },
    buildCost: { gold: 15 },
    visual: { prefabKey: "coastal_bush", instanced: true },
  }),

  // ======================== 5. PORT (港口) ========================
  port_front_pier: def({
    assetId: "port_front_pier",
    name: "阳光前码头（垂钓与停泊）",
    category: "port",
    footprint: { width: 5.8, depth: 11.0, height: 1.8, shape: "rect" },
    collider: { type: "none" },
    entranceAnchor: { x: 0, y: 0, z: -5.2, yaw: 0 },
    placementRules: { allowedTiers: [0], maxPerIsland: 2, coopEditable: false },
    visual: { prefabKey: "front_pier" },
  }),
  port_boarding_ramp: def({
    assetId: "port_boarding_ramp",
    name: "固定登船踏板（护航船泊位）",
    category: "port",
    footprint: { width: 5.2, depth: 6.0, height: 1.6, shape: "rect" },
    collider: { type: "none" },
    entranceAnchor: { x: 0, y: 0, z: 2.6, yaw: 0 },
    placementRules: { allowedTiers: [0], maxPerIsland: 2, coopEditable: false },
    visual: { prefabKey: "boarding_ramp" },
  }),
  port_back_pier_duel: def({
    assetId: "port_back_pier_duel",
    name: "北岸后码头（PK 垂钓台）",
    category: "port",
    footprint: { width: 9.2, depth: 7.2, height: 1.7, shape: "rect" },
    collider: { type: "none" },
    entranceAnchor: { x: 0, y: 0, z: 3.4, yaw: Math.PI },
    placementRules: { allowedTiers: [0], maxPerIsland: 2 },
    visual: { prefabKey: "back_pier" },
  }),

  // ======================== 6. DECOR (装饰物) ========================
  decor_fish_fountain: def({
    assetId: "decor_fish_fountain",
    name: "鱼形喷泉（中层广场中心）",
    category: "decor",
    footprint: { width: 5.2, depth: 5.2, height: 2.8, shape: "circle" },
    collider: { type: "circle", radius: 2.45 },
    entranceAnchor: { x: 0, y: 0, z: 3.2, yaw: Math.PI },
    placementRules: { allowedTiers: [1], minSpacing: 4.0, maxPerIsland: 2 },
    buildCost: { gold: 350, stone: 12 },
    visual: { prefabKey: "fish_fountain" },
  }),
  decor_bench: def({
    assetId: "decor_bench",
    name: "海岛木质长椅",
    category: "decor",
    footprint: { width: 2.2, depth: 0.9, height: 0.95, shape: "rect" },
    collider: { type: "aabb", halfW: 1.05, halfD: 0.42 },
    placementRules: { allowedTiers: [0, 1, 2], minSpacing: 1.2, maxPerIsland: 24 },
    buildCost: { gold: 40, wood: 2 },
    visual: { prefabKey: "wood_bench", instanced: true },
  }),
  decor_notice_board: def({
    assetId: "decor_notice_board",
    name: "阳光日志栏（榜单/委托）",
    category: "decor",
    footprint: { width: 2.8, depth: 0.8, height: 2.4, shape: "rect" },
    collider: { type: "aabb", halfW: 1.35, halfD: 0.4 },
    entranceAnchor: { x: 0, y: 0, z: 1.6, yaw: Math.PI },
    placementRules: { allowedTiers: [1], minSpacing: 2.0, maxPerIsland: 4 },
    buildCost: { gold: 60, wood: 3 },
    visual: { prefabKey: "notice_board" },
  }),
  decor_fish_vault_chest: def({
    assetId: "decor_fish_vault_chest",
    name: "码头保险鱼仓箱",
    category: "decor",
    footprint: { width: 2.0, depth: 1.4, height: 1.2, shape: "rect" },
    collider: { type: "aabb", halfW: 1.0, halfD: 0.7 },
    entranceAnchor: { x: 0, y: 0, z: 1.5, yaw: Math.PI },
    placementRules: { allowedTiers: [0, 1], minSpacing: 1.5, maxPerIsland: 4 },
    visual: { prefabKey: "fish_vault_chest" },
  }),
  decor_harbor_lamp: def({
    assetId: "decor_harbor_lamp",
    name: "暖光海港路灯",
    category: "decor",
    footprint: { width: 0.7, depth: 0.7, height: 3.6, shape: "circle" },
    collider: { type: "circle", radius: 0.32 },
    placementRules: { allowedTiers: [0, 1, 2], minSpacing: 2.5, maxPerIsland: 32 },
    buildCost: { gold: 45, wood: 1 },
    visual: { prefabKey: "harbor_lamp", instanced: true },
  }),
  decor_viewpoint_deck: def({
    assetId: "decor_viewpoint_deck",
    name: "山顶观景木平台",
    category: "decor",
    footprint: { width: 7.2, depth: 5.4, height: 0.5, shape: "rect" },
    collider: { type: "none" },
    entranceAnchor: { x: 0, y: 0, z: 3.0, yaw: Math.PI },
    placementRules: { allowedTiers: [2], minSpacing: 2.0, maxPerIsland: 4 },
    buildCost: { gold: 180, wood: 8 },
    visual: { prefabKey: "viewpoint_deck" },
  }),
});

export function getAssetDef(assetId) {
  return ISLAND_ASSET_REGISTRY[assetId] || null;
}

export function listAssetsByCategory(category) {
  return Object.values(ISLAND_ASSET_REGISTRY).filter((a) => a.category === category);
}

export function validateAssetRegistry() {
  const errors = [];
  for (const [key, item] of Object.entries(ISLAND_ASSET_REGISTRY)) {
    if (item.assetId !== key) errors.push(`Key mismatch: ${key} !== ${item.assetId}`);
    if (!ASSET_CATEGORIES.includes(item.category)) errors.push(`Invalid category on ${key}: ${item.category}`);
    for (const field of REQUIRED_ASSET_FIELDS) {
      if (!(field in item)) errors.push(`Missing required field '${field}' on ${key}`);
    }
  }
  return { ok: errors.length === 0, count: Object.keys(ISLAND_ASSET_REGISTRY).length, errors };
}
