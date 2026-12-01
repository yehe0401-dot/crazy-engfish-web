// Official Sunlight Island V2 Configuration (Data-Driven, Modular, Co-op Ready)
// Uses the exact same schema that future player private islands (up to 6 players co-op) will use.
// Coordinate space: local island coordinates centered on harbor_0 island center (world: x=0, z=-54).

export const SUNLIGHT_ISLAND_V2_CONFIG = Object.freeze({
  schemaVersion: 2,
  islandId: "harbor_0",
  name: "阳光摸鱼大岛",
  theme: "zelda_acnh_sunlight",
  isOfficial: true,
  worldAnchor: Object.freeze({ x: 0, y: 0, z: -54 }),
  safeZoneRadius: 86,
  islandRadius: 42.0,

  // Reserved for 6-player co-op private island sync
  coopConfig: Object.freeze({
    maxPlayers: 6,
    editableByOwner: false,
    syncProtocol: "instance_delta_v1",
  }),

  // 1. 3-Tier Stereoscopic Terrain Definition (低层沙滩港口 / 中层广场建筑 / 高层灯塔观景)
  terrain: Object.freeze({
    tiers: [
      { id: "tier0_beach", tier: 0, elevation: 0.95, radius: 42.0, centerX: 0, centerZ: 0, label: "低层：环岛沙滩、港口、垂钓与登船区" },
      { id: "tier1_plaza", tier: 1, elevation: 1.85, radius: 34.5, centerX: 0, centerZ: 1.5, label: "中层：鱼形喷泉广场、茶馆、工坊与生活区" },
      { id: "tier2_summit", tier: 2, elevation: 5.20, radius: 13.5, centerX: -3.0, centerZ: -20.5, label: "高层：灯塔、山顶凉亭与观景探索区" },
    ],
    ramps: [
      {
        id: "ramp_pier_to_plaza",
        assetId: "terrain_curved_ramp",
        fromTier: 0,
        toTier: 1,
        width: 5.4,
        points: [
          { x: 0, y: 1.27, z: 40.0 },
          { x: 0.6, y: 1.58, z: 36.2 },
          { x: 0, y: 1.85, z: 32.0 },
        ],
      },
      {
        id: "ramp_east_sand_slope",
        assetId: "terrain_curved_ramp",
        fromTier: 0,
        toTier: 1,
        width: 6.4,
        points: [
          { x: 26.5, y: 0.55, z: 27.5 },
          { x: 24.0, y: 1.25, z: 22.8 },
          { x: 21.0, y: 1.85, z: 18.2 },
        ],
      },
      {
        id: "ramp_plaza_to_summit",
        assetId: "terrain_curved_ramp",
        fromTier: 1,
        toTier: 2,
        width: 4.4,
        points: [
          { x: 11.5, y: 1.85, z: -2.0 },
          { x: 12.8, y: 2.95, z: -10.5 },
          { x: 8.2, y: 4.10, z: -17.8 },
          { x: 2.5, y: 5.20, z: -20.0 },
        ],
      },
      {
        id: "ramp_north_to_back_pier",
        assetId: "terrain_curved_ramp",
        fromTier: 1,
        toTier: 0,
        width: 4.6,
        points: [
          { x: -16.5, y: 1.85, z: -22.0 },
          { x: -15.5, y: 1.52, z: -31.0 },
          { x: -14.5, y: 1.35, z: -39.5 },
        ],
      },
    ],
  }),

  // 2. Natural Coastline Contour (irregular organic cove & headland profile)
  coastline: Object.freeze({
    seed: 1.2,
    coveSouthAngle: Math.PI * 0.5,
    controlPoints: [
      { angle: 0.0, radius: 42.5, type: "sand" },
      { angle: 0.52, radius: 43.2, type: "sand_slope" },
      { angle: 1.05, radius: 41.0, type: "harbor_cove" },
      { angle: 1.57, radius: 39.8, type: "front_pier_bay" },
      { angle: 2.10, radius: 41.2, type: "harbor_cove" },
      { angle: 2.62, radius: 43.0, type: "sand" },
      { angle: 3.14, radius: 42.4, type: "cliff" },
      { angle: 3.75, radius: 43.5, type: "cliff" },
      { angle: 4.40, radius: 41.8, type: "back_pier_cove" },
      { angle: 5.05, radius: 43.6, type: "cliff" },
      { angle: 5.70, radius: 42.8, type: "cliff" },
    ],
  }),

  // 3. Modular Building Instances (strictly separated from 3D prefab builders)
  buildings: [
    {
      instanceId: "sunlight_workshop_01",
      assetId: "bldg_fishing_workshop",
      legacyId: "workshop",
      tier: 1,
      position: { x: 17.5, y: 1.85, z: 10.0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
    {
      instanceId: "sunlight_teahouse_01",
      assetId: "bldg_seaside_teahouse",
      legacyId: "tavern",
      tier: 1,
      position: { x: -17.5, y: 1.85, z: 10.0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
    {
      instanceId: "sunlight_service_hut_01",
      assetId: "bldg_service_hut",
      legacyId: "shop",
      tier: 1,
      position: { x: 14.2, y: 1.85, z: 22.4 },
      rotation: { x: 0, y: -0.35, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
    {
      instanceId: "sunlight_lighthouse_01",
      assetId: "bldg_lighthouse_landmark",
      legacyId: "lighthouse",
      tier: 2,
      position: { x: -6.5, y: 5.20, z: -22.0 },
      rotation: { x: 0, y: 0.2, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
    {
      instanceId: "sunlight_pavilion_01",
      assetId: "bldg_summit_pavilion",
      legacyId: "pavilion",
      tier: 2,
      position: { x: 4.2, y: 5.20, z: -23.5 },
      rotation: { x: 0, y: -0.4, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
  ],

  // 4. Curved Road Network (ring loop + mountain exploration route)
  roads: [
    {
      instanceId: "road_pier_to_fountain",
      assetId: "road_curved_cobble",
      width: 4.2,
      points: [
        { x: 0, y: 1.86, z: 33.5 },
        { x: 0.8, y: 1.86, z: 24.0 },
        { x: 0, y: 1.86, z: 15.5 },
      ],
    },
    {
      instanceId: "road_ring_east_workshop",
      assetId: "road_curved_cobble",
      width: 3.4,
      points: [
        { x: 3.5, y: 1.86, z: 14.8 },
        { x: 10.8, y: 1.86, z: 16.4 },
        { x: 17.5, y: 1.86, z: 15.8 },
        { x: 19.5, y: 1.86, z: 5.0 },
        { x: 11.5, y: 1.86, z: -2.0 },
      ],
    },
    {
      instanceId: "road_ring_west_teahouse",
      assetId: "road_curved_cobble",
      width: 3.4,
      points: [
        { x: -3.5, y: 1.86, z: 14.8 },
        { x: -11.0, y: 1.86, z: 16.4 },
        { x: -17.5, y: 1.86, z: 15.8 },
        { x: -20.0, y: 1.86, z: 2.0 },
        { x: -16.5, y: 1.86, z: -22.0 },
      ],
    },
    {
      instanceId: "road_summit_climb",
      assetId: "road_mountain_steps",
      width: 3.2,
      points: [
        { x: 11.5, y: 1.86, z: -2.0 },
        { x: 12.8, y: 2.96, z: -10.5 },
        { x: 8.2, y: 4.12, z: -17.8 },
        { x: 2.5, y: 5.22, z: -20.0 },
        { x: -3.2, y: 5.22, z: -21.2 },
      ],
    },
  ],

  // 5. Port & Decor & Vegetation Instances
  ports: [
    { instanceId: "port_front_main", assetId: "port_front_pier", position: { x: 0, y: 1.27, z: 44.0 }, rotation: { x: 0, y: 0, z: 0 } },
    { instanceId: "port_boarding_main", assetId: "port_boarding_ramp", position: { x: 8.2, y: 1.53, z: 43.8 }, rotation: { x: 0, y: 0, z: 0 } },
    { instanceId: "port_back_pk", assetId: "port_back_pier_duel", position: { x: -14.5, y: 1.60, z: -41.5 }, rotation: { x: 0, y: 0, z: 0 } },
  ],

  decorations: [
    { instanceId: "dec_fountain_center", assetId: "decor_fish_fountain", tier: 1, position: { x: 0, y: 1.85, z: 11.5 }, rotation: { x: 0, y: 0, z: 0 } },
    { instanceId: "dec_notice_board_01", assetId: "decor_notice_board", tier: 1, position: { x: -7.5, y: 1.85, z: 19.2 }, rotation: { x: 0, y: 0.25, z: 0 } },
    { instanceId: "dec_fish_vault_01", assetId: "decor_fish_vault_chest", tier: 0, position: { x: -5.4, y: 1.85, z: 36.2 }, rotation: { x: 0, y: 0, z: 0 } },
    { instanceId: "dec_bench_plaza_e", assetId: "decor_bench", tier: 1, position: { x: 5.6, y: 1.85, z: 10.8 }, rotation: { x: 0, y: -Math.PI / 2, z: 0 } },
    { instanceId: "dec_bench_plaza_w", assetId: "decor_bench", tier: 1, position: { x: -5.6, y: 1.85, z: 10.8 }, rotation: { x: 0, y: Math.PI / 2, z: 0 } },
    { instanceId: "dec_flower_plaza_n", assetId: "veg_flower_bed", tier: 1, position: { x: 0, y: 1.85, z: 6.2 }, rotation: { x: 0, y: 0, z: 0 } },
    { instanceId: "dec_flower_plaza_e", assetId: "veg_flower_bed", tier: 1, position: { x: 7.4, y: 1.85, z: 14.0 }, rotation: { x: 0, y: 0.4, z: 0 } },
    { instanceId: "dec_flower_plaza_w", assetId: "veg_flower_bed", tier: 1, position: { x: -7.4, y: 1.85, z: 14.0 }, rotation: { x: 0, y: -0.4, z: 0 } },
    { instanceId: "dec_viewpoint_summit", assetId: "decor_viewpoint_deck", tier: 2, position: { x: -1.5, y: 5.20, z: -13.2 }, rotation: { x: 0, y: 0, z: 0 } },
    { instanceId: "dec_lamp_pier_w", assetId: "decor_harbor_lamp", tier: 1, position: { x: -3.4, y: 1.85, z: 28.5 }, rotation: { x: 0, y: 0, z: 0 } },
    { instanceId: "dec_lamp_pier_e", assetId: "decor_harbor_lamp", tier: 1, position: { x: 3.4, y: 1.85, z: 28.5 }, rotation: { x: 0, y: 0, z: 0 } },
    { instanceId: "veg_palm_ne", assetId: "veg_palm_tree", tier: 1, position: { x: 20.2, y: 1.85, z: -10.8 }, rotation: { x: 0, y: 0.9, z: 0 } },
    { instanceId: "veg_palm_nw", assetId: "veg_palm_tree", tier: 1, position: { x: -21.8, y: 1.85, z: -7.6 }, rotation: { x: 0, y: 2.1, z: 0 } },
    { instanceId: "veg_palm_se", assetId: "veg_palm_tree", tier: 1, position: { x: 17.6, y: 1.85, z: 23.0 }, rotation: { x: 0, y: 4.2, z: 0 } },
  ],

  // 6. NPC Spawn Points
  npcSpawns: [
    { id: "npc_island_owner", role: "island_owner", name: "阳光岛主", position: { x: -1.85, y: 1.85, z: 33.5 }, yaw: 0 },
    { id: "npc_workshop_clerk", role: "workshop_clerk", name: "工坊掌柜", position: { x: 17.5, y: 2.11, z: 7.15 }, yaw: Math.PI },
    { id: "npc_teahouse_host", role: "teahouse_host", name: "茶馆老板", position: { x: -17.5, y: 2.11, z: 7.15 }, yaw: Math.PI },
    { id: "npc_angler_east", role: "angler", name: "海风钓客", position: { x: 25.0, y: 1.85, z: 2.0 }, yaw: -Math.PI / 2 },
    { id: "npc_angler_north", role: "angler", name: "礁湾钓友", position: { x: -14.5, y: 1.60, z: -39.5 }, yaw: Math.PI },
  ],

  // 7. Player Spawn Point (directly on Sunlight Island facing Island Owner & Plaza)
  playerSpawn: Object.freeze({
    position: { x: 0, y: 1.85, z: 39.5 },
    yaw: 0,
  }),

  // 8. Vessel Berths (Front Pier + Boarding Ramp + Back Pier)
  berths: [
    { id: "berth_front_pier", label: "前码头主泊位", position: { x: 3.2, y: 0.0, z: 47.8 }, heading: 0, kind: "player_vessel" },
    { id: "berth_escort_ramp", label: "护航渔船登船泊位", position: { x: 9.2, y: 0.25, z: 49.5 }, heading: 0, kind: "escort_boat" },
    { id: "berth_back_pier", label: "后码头北岸泊位", position: { x: -14.5, y: 0.0, z: -48.0 }, heading: Math.PI, kind: "duel_dock" },
  ],

  // 9. Interaction Anchors (decoupled from hardcoded main.js coordinates)
  interactionAnchors: [
    { id: "anchor_island_owner", kind: "npc_talk", label: "拜访阳光岛主", position: { x: -1.85, y: 1.85, z: 33.5 }, radius: 4.5 },
    { id: "anchor_workshop", kind: "building_enter", targetId: "sunlight_workshop_01", label: "钓鱼工坊", position: { x: 17.5, y: 1.85, z: 14.6 }, radius: 5.5 },
    { id: "anchor_teahouse", kind: "building_enter", targetId: "sunlight_teahouse_01", label: "海边茶馆", position: { x: -17.5, y: 1.85, z: 14.8 }, radius: 5.5 },
    { id: "anchor_notice_board", kind: "board", label: "阳光日志栏", position: { x: -7.5, y: 1.85, z: 20.6 }, radius: 3.8 },
    { id: "anchor_fish_vault", kind: "fish_vault", label: "保险鱼仓箱", position: { x: -5.4, y: 1.85, z: 36.2 }, radius: 4.2 },
    { id: "anchor_boarding_ramp", kind: "board_escort", label: "固定登船踏板", position: { x: 8.2, y: 1.53, z: 43.8 }, radius: 6.5 },
    { id: "anchor_quarry_reef", kind: "quarry", label: "东南采石礁", position: { x: 30.5, y: 1.10, z: 19.0 }, radius: 5.0 },
    { id: "anchor_summit_view", kind: "viewpoint", label: "灯塔观景台", position: { x: -1.5, y: 5.20, z: -13.2 }, radius: 4.2 },
  ],
});
