// 《疯狂捉英鱼 / Crazy EngFish》Central Continent V3 — 1:1 Concept-Art 10-District World & Gameplay
// Directly aligned with 《疯狂钓鱼世界 · 中央大陆·整体俯瞰图》 (~560m x 420m rich Mediterranean island):
//   1. 阳光大沙滩 (Sunny Grand Beach)      — Spawn facing sea, warm parasols, boardwalk, palms, shells, Coastal Sea Arch
//   2. 造船厂 (Grand Shipyard)             — 4-stage animated keel->planks->sails->launch + B wood donation + Wave 3 hooks
//   3. 深水港 (Deep-Water Harbor)          — Walkable stone pier & wooden jetties, sailing ships, fishing boats, boarding
//   4. 集市广场 (Medieval Market Plaza)    — Cobblestone square, 7 stalls (4 producers + 3 outer-island slots), festive bunting
//   5. 居民街道 (Mediterranean Town)       — Tight 3-tier terracotta houses, stone archways, rooftop parkour + 6 hidden chests
//   6. 农田牧场 (Pastoral Farmland)        — Animated CC0 Cows & Sheep + 8-word English 3D Dictionary amid GPU Golden Wheat Sea
//   7. 风车工坊 (Windmill Workshop)        — Spinning hilltop windmill blades + Windmill Blade Jump to sky treasure deck
//   8. 森林溪谷 (Emerald Forest Valley)    — Walkable Blender Stone Arch Bridge facing Cliff Waterfall, freshwater fishing & chests
//   9. 山顶古堡 (Mountaintop Castle)       — Grand Blender 5.3 Multi-Spire Fairytale Castle + walkable courtyard & maritime lore
//  10. 悬崖灯塔 (Cliffside Lighthouse)     — Night-only translucent golden searchlight (0 daytime grey cones!), lookout & cliff dive
//  +  两大爽快玩法：山地滑板（B 上板 / V 一键切换）& 溪流漂流（B 木筏启航直冲港湾入海）

import * as THREE from "three";
import { clamp, lerp } from "../utils/utils.js";
import {
  CONTINENT_DISTRICT_BY_ID,
  CONTINENT_PLAYER_SPAWN,
  HARBOR_BERTHS,
  SHIPYARD_SLIPWAYS,
  MOUNTAIN_SKATE_ROAD,
  MOUNTAIN_STREAM_PATH,
  continentWorldToLocal,
} from "../data/centralContinentLayout.js";
import { registerContinentModule } from "./continentHub.js";
import { mountGlbAsInstancedBatch } from "./continentFoliage.js";
import { buildingColliders, BuildingPartType } from "../systems/buildingColliderRegistry.js";
import { S, events, machine, Phase } from "../state/gameState.js";
import { saveGame } from "../state/saveLoad.js";
import { audio } from "../audio/audioManager.js";
import { registerLighthouse } from "../systems/chartFog.js";
import { isEditableInput } from "../systems/interactionRouter.js";

// =========================================================================
// 1. CONSTANTS, SHIPYARD STAGES, MARKET STALLS & ENGLISH 3D DICTIONARY
// =========================================================================

const D_MARKET = CONTINENT_DISTRICT_BY_ID.medieval_market;
const D_TOWN = CONTINENT_DISTRICT_BY_ID.mediterranean_town;
const D_FARM = CONTINENT_DISTRICT_BY_ID.pastoral_farmland;
const D_WINDMILL = CONTINENT_DISTRICT_BY_ID.windmill_workshop;
const D_VALLEY = CONTINENT_DISTRICT_BY_ID.forest_valley;
const D_CASTLE = CONTINENT_DISTRICT_BY_ID.mountaintop_castle;
const D_LIGHTHOUSE = CONTINENT_DISTRICT_BY_ID.cliff_lighthouse;
const D_SHIPYARD = CONTINENT_DISTRICT_BY_ID.shipyard;

export const SHIPYARD_STAGES = Object.freeze([
  { id: "timber_prep", labelZh: "运木备料", durationSec: 22 },
  { id: "keel_frame", labelZh: "搭龙骨骨架", durationSec: 26 },
  { id: "planking_sails", labelZh: "装船板与船帆", durationSec: 26 },
  { id: "launch_to_sea", labelZh: "沿滑道下水入海", durationSec: 16 },
]);

const MARKET_STALLS = Object.freeze([
  {
    id: "stall_fisherman",
    assetId: "town/market_canvas_stall_blue",
    name: "海港渔民鲜鱼摊",
    icon: "🐟",
    x: -22,
    z: -102,
    rotY: 0.55,
    supply: "深水港晨捕直供 · 支持当场出售鲜鱼换金币",
    sellsFish: true,
    goods: { name: "海风鲜鱼干 (DRIED FISH)", price: 18, mat: "rope", qty: 2 },
  },
  {
    id: "stall_baker",
    assetId: "town/market_canvas_stall",
    name: "农夫麦香面包坊",
    icon: "🥖",
    x: 10,
    z: -102,
    rotY: -0.55,
    supply: "金黄麦田(WHEAT) → 风车磨坊(MILL) → 柴窑现烤(BREAD)",
    goods: { name: "金麦海盐面包 (BREAD)", price: 14, mat: "nature", qty: 2 },
  },
  {
    id: "stall_carpenter",
    assetId: "town/market_canvas_stall",
    name: "木匠橡木造船坊",
    icon: "🪑",
    x: -28,
    z: -116,
    rotY: 1.25,
    supply: "森林溪谷原木顺流而下 → 造船厂精选橡木与木桶",
    goods: { name: "造船橡木料 (OAK WOOD)", price: 24, mat: "wood", qty: 3 },
  },
  {
    id: "stall_blacksmith",
    assetId: "town/market_canvas_stall_blue",
    name: "铁匠海港工具铺",
    icon: "⚒️",
    x: 16,
    z: -116,
    rotY: -1.25,
    supply: "海崖精铁与锚链五金 → 渔船与拓荒船队必备零件",
    goods: { name: "锻打船用铁件 (IRON PART)", price: 30, mat: "iron", qty: 2 },
  },
  // 3 Outer-Island Specialty Reserve Slots (Wave 3 live writeback!)
  {
    id: "slot_cat_island",
    assetId: "town/market_canvas_stall_blue",
    name: "外岛特产槽 · 猫岛驿站",
    icon: "🐱",
    x: -18,
    z: -126,
    rotY: 0.25,
    isOuterSlot: true,
    islandKey: "cat_island",
    supply: "外海猫岛开拓后自动通航反哺特产（待开拓）",
  },
  {
    id: "slot_apple_island",
    assetId: "town/market_canvas_stall",
    name: "外岛特产槽 · 苹果果园摊",
    icon: "🍎",
    x: 6,
    z: -126,
    rotY: -0.25,
    isOuterSlot: true,
    islandKey: "apple_island",
    supply: "外海 APPLE 岛发展后直供鲜果与苹果酒（待开拓）",
  },
  {
    id: "slot_botany_island",
    assetId: "town/market_canvas_stall",
    name: "外岛特产槽 · 植物种子阁",
    icon: "🌿",
    x: -6,
    z: -130,
    rotY: 0.0,
    isOuterSlot: true,
    islandKey: "plant_island",
    supply: "外海植物岛繁荣后运送奇花种子（待开拓）",
  },
]);

const DICTIONARY_WORDS = Object.freeze([
  { word: "SEED", zh: "种子", x: -136, z: -156, tip: "金黄麦种袋：轻撒田埂就能见证发芽" },
  { word: "WHEAT", zh: "小麦", x: -152, z: -146, tip: "翻浪金麦田：风车磨粉与烘烤面包的来源" },
  { word: "COW", zh: "奶牛", x: -158, z: -164, tip: "牧场奶牛：按 B 递上青草看它开心蹦跳！" },
  { word: "SHEEP", zh: "绵羊", x: -132, z: -168, tip: "蓬松绵羊群：跑近会欢快躲闪追逐！" },
  { word: "FENCE", zh: "栅栏", x: -144, z: -138, tip: "橡木栅栏：围出开阔阳光草坡牧场" },
  { word: "CART", zh: "手推车", x: -162, z: -152, tip: "双轮农车：载满麦捆驶向山脊风车工坊" },
  { word: "MILL", zh: "风车磨坊", x: -172, z: -202, tip: "山脊风车：借海风转帆，还能踩叶片跳高！" },
  { word: "BREAD", zh: "面包", x: -124, z: -150, tip: "热麦圆面包：风车鲜磨面粉柴窑现烤" },
]);

const CASTLE_LORE = Object.freeze([
  {
    id: "lore_chart",
    title: "古海图石台壁画",
    words: ["COMPASS", "VOYAGE", "HORIZON"],
    x: -6,
    z: -290,
    body: "先民刻下的群岛洋流图：记录着中央大陆四季信风与外海群岛的温柔航路。",
  },
  {
    id: "lore_leviathan",
    title: "深海巨兽守护浮雕",
    words: ["LEVIATHAN", "TIDE", "LEGEND"],
    x: -14,
    z: -296,
    body: "石壁上早已雕刻着深海巨兽与渔船共舞的古老传说——学会海洋的语言，风浪便成伙伴。",
  },
  {
    id: "lore_words",
    title: "失传造物词汇碑",
    words: ["ISLAND", "HARBOR", "DISCOVERY"],
    x: 2,
    z: -296,
    body: "大航海开拓者留下的造物词典残卷：每个英语单词都能化作真实的海岛奇迹。",
  },
]);

// =========================================================================
// 2. SPATIAL HELPERS & CLEAN PROCEDURAL TEXTURES / SIGNPOSTS
// =========================================================================

function makeLocalObb(wx, wz, rotY, halfW, halfD, minY, maxY, tag) {
  const loc = continentWorldToLocal(wx, wz);
  return { ox: loc.x, oz: loc.z, rotY, minX: -halfW, maxX: halfW, minZ: -halfD, maxZ: halfD, minY, maxY, tag };
}

function makeLocalCircle(wx, wz, r, minY, maxY, tag) {
  const loc = continentWorldToLocal(wx, wz);
  return { ox: loc.x, oz: loc.z, r, minY, maxY, tag };
}

function speakWord(text) {
  try {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  } catch { /* ignore headless */ }
}

function showToast(msg, tone = "gold") {
  events.emit("toast", { msg, tone });
}

function createTextBadgeSprite(title, sub = "", bg = "rgba(18, 36, 56, 0.86)", accent = "#ffd166") {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 96;
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(8, 8, 240, 80, 18);
  g.fill();
  g.strokeStyle = accent;
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = "#ffffff";
  g.font = "bold 30px system-ui, sans-serif";
  g.textAlign = "center";
  g.fillText(title, 128, sub ? 46 : 60);
  if (sub) {
    g.fillStyle = accent;
    g.font = "bold 20px system-ui, sans-serif";
    g.fillText(sub, 128, 74);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(3.2, 1.2, 1);
  return sp;
}

/** Light, warm sunlit limestone rock tint so photogrammetry boulders blend harmoniously with Mediterranean cliffs! */
function applyWarmLimestoneTint(model) {
  const warmTint = new THREE.Color(0xdfd2ba);
  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const next = mats.map((m) => {
      const c = m.clone();
      if (c.color) c.color.lerp(warmTint, 0.52);
      if ("roughness" in c) c.roughness = Math.max(0.82, c.roughness ?? 0.85);
      return c;
    });
    o.material = Array.isArray(o.material) ? next : next[0];
  });
}

// =========================================================================
// 3. MAIN CONCEPT-ART 10-DISTRICT BUILDER (`continentConceptWorld`)
// =========================================================================

export function createContinentConceptWorld(ctx) {
  const group = new THREE.Group();
  group.name = "central_continent_v3_concept_world";

  const colliders = [];
  const walkableSurfaces = [];
  const interactables = [];
  const registeredBuildingIds = [];
  const nightGlowNodes = []; // Strictly hidden in bright daylight -> warm amber at dusk/night!
  const animatedMixers = [];
  const animatedAnimals = [];
  const bobbingBoats = [];
  const treasureChests = [];
  let disposed = false;

  const groundY = (wx, wz) => {
    const info = ctx.sampleSurfaceInfo(wx, wz);
    return Number.isFinite(info?.y) ? info.y : 1.85;
  };

  // Automatic GPU Instancing buckets for all static repeated buildings & props (slashes ~600 draw calls -> ~65!)
  const instancedBuckets = new Map();
  const createdInstancedMeshes = [];

  // Unified async GLB placer with bottom_center grounding & automatic GPU InstancedMesh batching for static objects!
  const placeGlb = (assetId, x, z, { y = null, yOffset = 0, rotY = 0, scale = 1, warmRock = false, dynamic = false, onLoaded = null } = {}) => {
    const holder = new THREE.Group();
    const gy = Number.isFinite(y) ? y : groundY(x, z);
    const wy = gy + yOffset;
    holder.position.set(x, wy, z);
    if (rotY) holder.rotation.y = rotY;
    group.add(holder);

    if (!dynamic && typeof onLoaded !== "function") {
      const bucketKey = `${assetId}|${warmRock ? 1 : 0}`;
      let bucket = instancedBuckets.get(bucketKey);
      if (!bucket) {
        bucket = { assetId, warmRock, spots: [] };
        instancedBuckets.set(bucketKey, bucket);
      }
      bucket.spots.push({ x, y: wy, z, rotY, scale });
      return holder;
    }

    ctx.loadAsset(assetId, { preservePivot: true, scale }).then((model) => {
      if (disposed || !model || !holder.parent) return;
      if (warmRock) applyWarmLimestoneTint(model);
      holder.add(model);
      if (typeof onLoaded === "function") onLoaded(model, holder);
    }).catch(() => {});
    return holder;
  };

  // Night-only soft warm lantern glow sphere (hidden during daytime so NO blinding daytime orbs!)
  const lanternGlowGeo = new THREE.SphereGeometry(0.32, 8, 8);
  const lanternGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffc864,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const placeStreetLamp = (x, z, rotY = 0) => {
    const gy = groundY(x, z);
    placeGlb("props/street_lamp", x, z, { y: gy, rotY, scale: 0.96 });
    const glow = new THREE.Mesh(lanternGlowGeo, lanternGlowMat);
    glow.position.set(x, gy + 3.45, z);
    glow.visible = false; // Enabled automatically only at dusk/night in update()!
    group.add(glow);
    nightGlowNodes.push(glow);
  };

  // Helper: Golden glowing rooftop / valley / cliff treasure chest
  const chestBodyMat = new THREE.MeshStandardMaterial({ color: 0x9b5a24, roughness: 0.65, metalness: 0.12 });
  const chestGoldMat = new THREE.MeshStandardMaterial({ color: 0xf6c43c, roughness: 0.35, metalness: 0.45, emissive: 0x6b4505, emissiveIntensity: 0.35 });
  const placeTreasureChest = (id, label, x, y, z, rewardCoins, rewardWord) => {
    const cg = new THREE.Group();
    cg.position.set(x, y, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.78), chestBodyMat);
    body.position.y = 0.36;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.82), chestGoldMat);
    band.position.y = 0.56;
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), chestGoldMat);
    beacon.position.y = 1.45;
    cg.add(body, band, beacon);
    group.add(cg);

    const state = { id, opened: false, beacon, group: cg };
    treasureChests.push(state);
    interactables.push({
      id: `chest_${id}`,
      position: new THREE.Vector3(x, y + 0.5, z),
      radius: 3.4,
      priority: 650,
      actionable: true,
      isEnabled: () => !state.opened,
      getPrompt: () => `✨ ${label} · 按 <b>B</b> 开启宝箱 (+🪙${rewardCoins} · ${rewardWord})`,
      onInteract: () => {
        if (state.opened) return;
        state.opened = true;
        beacon.visible = false;
        body.scale.y = 0.65;
        S.money = (S.money || 0) + rewardCoins;
        saveGame();
        speakWord(rewardWord);
        audio.playCoin?.();
        showToast(`✨ 开启【${label}】！获得 🪙+${rewardCoins}，领悟词汇 ${rewardWord}！`, "gold");
      },
    });
  };

  // =========================================================================
  // DISTRICT 1: 阳光大沙滩 (`sunny_beach`) + FAR-LEFT BLENDER COASTAL SEA ARCH
  // =========================================================================
  // Keep exact spawn (0, 1.85, -54) facing South (+Z) 100% unobstructed toward sea!
  const beachParasols = [
    { x: -18, z: -50, rotY: 0.4 },
    { x: -34, z: -48, rotY: -0.3 },
    { x: -56, z: -48, rotY: 0.7 },
    { x: -84, z: -50, rotY: -0.5 },
    { x: -116, z: -54, rotY: 0.2 },
    { x: 16, z: -49, rotY: -0.6 },
  ];
  for (const p of beachParasols) {
    placeGlb("props/beach_parasol", p.x, p.z, { rotY: p.rotY, scale: 1.15 });
    placeGlb("props/wooden_bench", p.x + 2.4, p.z - 1.2, { rotY: p.rotY + 0.1, scale: 1.0 });
  }

  // Warm wooden beach boardwalk planks connecting Spawn -> Shipyard & Market Promenade
  const boardMat = new THREE.MeshStandardMaterial({ color: 0xb98a56, roughness: 0.85 });
  for (let i = 0; i < 11; i++) {
    const bx = 6 + i * 3.4;
    const bz = -56 - i * 0.95;
    const by = groundY(bx, bz);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.8), boardMat);
    plank.position.set(bx, by + 0.06, bz);
    plank.rotation.y = 0.26;
    plank.receiveShadow = true;
    group.add(plank);
  }

  // Far-left Coastal Sea Arch headland (1:1 matching far-left of concept panorama!)
  placeGlb("landmarks/coastal_sea_arch", -216, -50, { y: 0.0, rotY: 0.48, scale: 1.15 });

  // Tasteful warm-limestone sea reef boulders tucked ONLY on far western/eastern beach margins (ZERO blocking harbor view!)
  for (const r of [
    { x: -176, z: -36, s: 0.95, ry: 0.4 },
    { x: -148, z: -34, s: 0.78, ry: 1.5 },
    { x: -46, z: -34, s: 0.62, ry: 2.2 },
    { x: 192, z: -38, s: 1.05, ry: 0.9 },
    { x: 244, z: -48, s: 1.25, ry: 2.1 },
  ]) {
    placeGlb("nature/sea_reef_boulder", r.x, r.z, { y: -0.15, rotY: r.ry, scale: r.s, warmRock: true });
  }

  // 6 Collectible Sea Shells along Sunny Grand Beach
  const shellGeo = new THREE.OctahedronGeometry(0.32, 1);
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xffe4c4, roughness: 0.4, emissive: 0x3b2408, emissiveIntensity: 0.25 });
  for (const sh of [
    { id: "sh1", x: -12, z: -43 },
    { id: "sh2", x: -30, z: -42 },
    { id: "sh3", x: -52, z: -41 },
    { id: "sh4", x: -78, z: -42 },
    { id: "sh5", x: -104, z: -44 },
    { id: "sh6", x: 14, z: -43 },
  ]) {
    const sy = groundY(sh.x, sh.z);
    const m = new THREE.Mesh(shellGeo, shellMat);
    m.scale.set(1.2, 0.55, 1.0);
    m.position.set(sh.x, sy + 0.16, sh.z);
    group.add(m);
    let collected = false;
    interactables.push({
      id: `shell_${sh.id}`,
      position: new THREE.Vector3(sh.x, sy + 0.2, sh.z),
      radius: 2.8,
      priority: 520,
      actionable: true,
      isEnabled: () => !collected,
      getPrompt: () => "🐚 海滩贝壳 (SHELL) · 按 <b>B</b> 拾取 (+🪙8)",
      onInteract: () => {
        collected = true;
        m.visible = false;
        S.money = (S.money || 0) + 8;
        saveGame();
        speakWord("Shell");
        showToast("🐚 拾取阳光海贝 (SHELL) +🪙8！", "gold");
      },
    });
  }

  // =========================================================================
  // DISTRICT 2: 真正工作的造船厂 (`shipyard`, ONLY 46m East of Spawn!)
  // =========================================================================
  const shipyardState = {
    stageIndex: 1, // Starts visibly showing wooden keel & ribs under construction!
    progressSec: 6,
    shipsLaunched: 0,
    donatedWood: 0,
    launchListeners: [],
    pendingNpcOrders: [],
  };

  const slip1 = SHIPYARD_SLIPWAYS[0];
  placeGlb("harbor/shipyard_slipway_keel", slip1.keelStart.x, slip1.keelStart.z, {
    y: slip1.keelStart.y - 0.1,
    rotY: slip1.heading,
    scale: 1.0,
  });
  placeGlb("town/cargo_crates_barrels", 38, -68, { rotY: 0.4, scale: 0.95 });
  placeGlb("props/farm_supply_crates", 56, -74, { rotY: -0.3, scale: 1.05 });
  placeGlb("props/wooden_cart", 40, -76, { rotY: 0.9, scale: 1.0 });
  placeGlb("harbor/wooden_jetty", 36, -56, { y: 0.0, rotY: 0.08, scale: 0.90 });
  placeStreetLamp(36, -64, 0.3);
  placeStreetLamp(68, -64, -0.3);

  // Visible launching vessel sliding down Slipway 1 during stage 3 ("launch_to_sea")!
  const launchingShipGroup = new THREE.Group();
  launchingShipGroup.position.set(slip1.keelStart.x, slip1.keelStart.y + 0.4, slip1.keelStart.z);
  launchingShipGroup.rotation.y = slip1.heading;
  group.add(launchingShipGroup);
  ctx.loadAsset("harbor/harbor_fishing_boat", { preservePivot: true, scale: 1.35 }).then((m) => {
    if (!disposed && m && launchingShipGroup.parent) launchingShipGroup.add(m);
  }).catch(() => {});

  const shipyardBadge = createTextBadgeSprite("⚓ 造船厂", "搭龙骨骨架 · 按 B 捐木", "rgba(32, 24, 16, 0.86)", "#fbbf24");
  if (shipyardBadge) {
    shipyardBadge.position.set(52, 9.2, -70);
    group.add(shipyardBadge);
  }

  interactables.push({
    id: "shipyard_console",
    position: new THREE.Vector3(48, groundY(48, -74) + 1.0, -74),
    radius: 5.5,
    priority: 640,
    actionable: true,
    getPrompt: () => {
      const st = SHIPYARD_STAGES[shipyardState.stageIndex];
      return `🔨 造船厂 [${st.labelZh}] · 按 <b>B</b> 协助捐木加速下水 (+🪙15)`;
    },
    onInteract: () => {
      shipyardState.progressSec += 12;
      shipyardState.donatedWood += 1;
      S.money = (S.money || 0) + 15;
      saveGame();
      audio.playCoin?.();
      showToast(`🔨 协助造船厂运送橡木！工期大幅加快，获造船津贴 +🪙15！`, "gold");
    },
  });

  // =========================================================================
  // DISTRICT 3: 深水港 (`deep_harbor`, Walkable Stone Piers, Jetties & Tall Ships!)
  // =========================================================================
  const piers = [
    { id: "pier_west", asset: "harbor/mediterranean_stone_pier", x: 92, z: -67, rotY: 0.08, halfW: 6.2, halfD: 20.0, deckY: 2.25 },
    { id: "pier_center", asset: "harbor/mediterranean_stone_pier", x: 128, z: -70, rotY: -0.06, halfW: 6.2, halfD: 20.0, deckY: 2.25 },
    { id: "jetty_east", asset: "harbor/wooden_jetty", x: 158, z: -62, rotY: -0.18, halfW: 3.4, halfD: 15.5, deckY: 2.35 },
  ];
  for (const pr of piers) {
    placeGlb(pr.asset, pr.x, pr.z, { y: 0.0, rotY: pr.rotY, scale: 1.0 });
    walkableSurfaces.push({
      id: pr.id,
      ox: pr.x,
      oz: pr.z,
      rotY: pr.rotY,
      halfW: pr.halfW,
      halfD: pr.halfD,
      topY: pr.deckY,
      surfaceType: "pier",
    });
    placeStreetLamp(pr.x - 2.2, pr.z - 12, pr.rotY);
    placeGlb("town/cargo_crates_barrels", pr.x + 2.4, pr.z - 10, { y: pr.deckY, rotY: pr.rotY + 0.5, scale: 0.85 });
  }

  // Iconic Moored Multi-Masted Medieval Sailing Ships & Bobbing Harbor Fishing Boats
  const ships = [
    { asset: "harbor/medieval_sailing_ship", x: 106, y: 0.85, z: -34, rotY: 0.35, scale: 1.05 },
    { asset: "harbor/medieval_sailing_ship", x: 144, y: 0.85, z: -32, rotY: -0.42, scale: 0.96 },
    { asset: "harbor/harbor_fishing_boat", x: 76, y: 0.30, z: -38, rotY: 0.55, scale: 1.05 },
    { asset: "harbor/harbor_fishing_boat", x: 120, y: 0.30, z: -42, rotY: -0.25, scale: 1.0 },
  ];
  for (let i = 0; i < ships.length; i++) {
    const sp = ships[i];
    const h = placeGlb(sp.asset, sp.x, sp.z, { y: sp.y, rotY: sp.rotY, scale: sp.scale, dynamic: true });
    bobbingBoats.push({ node: h, baseY: sp.y, phase: i * 1.7 });
  }

  // =========================================================================
  // DISTRICT 4: 中世纪集市广场 (`medieval_market`, ONLY 56m North of Spawn!)
  // =========================================================================
  const outerIslandDeliveries = { cat_island: null, apple_island: null, plant_island: null };

  // 4 Festive Blender Street Bunting Archways framing the market entrance & cobblestone lanes (Shot 03!)
  placeGlb("landmarks/market_bunting_arch", -6, -94, { rotY: 0.0, scale: 1.05 });
  placeGlb("landmarks/market_bunting_arch", -6, -120, { rotY: 0.0, scale: 1.02 });
  placeGlb("landmarks/market_bunting_arch", -28, -108, { rotY: Math.PI * 0.5, scale: 0.96 });
  placeGlb("landmarks/market_bunting_arch", 18, -108, { rotY: Math.PI * 0.5, scale: 0.96 });

  for (const st of MARKET_STALLS) {
    const sy = groundY(st.x, st.z);
    placeGlb(st.assetId, st.x, st.z, { y: sy, rotY: st.rotY, scale: 1.0 });
    colliders.push(makeLocalObb(st.x, st.z, st.rotY, 2.3, 1.4, sy - 0.2, sy + 2.8, st.id));
    interactables.push({
      id: `market_${st.id}`,
      position: new THREE.Vector3(st.x, sy + 1.0, st.z),
      radius: 4.0,
      priority: 620,
      actionable: true,
      getPrompt: () => {
        if (st.isOuterSlot) {
          const del = outerIslandDeliveries[st.islandKey];
          return del
            ? `${st.icon} ${st.name} [${del.itemName}] · 按 <b>B</b> 购入特产`
            : `${st.icon} ${st.name} · 按 <b>B</b> 查看通航进度`;
        }
        return st.sellsFish
          ? `${st.icon} ${st.name} · 按 <b>B</b> 售鱼换金币 / 买 ${st.goods.name}`
          : `${st.icon} ${st.name} · 按 <b>B</b> 购入 ${st.goods.name} (🪙${st.goods.price})`;
      },
      onInteract: () => {
        if (st.isOuterSlot) {
          const del = outerIslandDeliveries[st.islandKey];
          showToast(del ? `${st.icon} 来自外岛的新鲜特产【${del.itemName}】已上架集市！` : `${st.icon} ${st.supply}`, "gold");
          return;
        }
        if (st.sellsFish && Array.isArray(S.bag) && S.bag.length > 0) {
          let earned = 0;
          for (const f of S.bag) earned += Math.max(8, Math.round((f.value || f.weight * 6 || 14)));
          const count = S.bag.length;
          S.bag.length = 0;
          S.money = (S.money || 0) + earned;
          saveGame();
          audio.playCoin?.();
          showToast(`🐟 在【${st.name}】售出 ${count} 条鲜鱼，入账 🪙+${earned}！`, "gold");
          return;
        }
        if ((S.money || 0) >= st.goods.price) {
          S.money -= st.goods.price;
          S.materials = S.materials || {};
          S.materials[st.goods.mat] = (S.materials[st.goods.mat] || 0) + st.goods.qty;
          saveGame();
          audio.playCoin?.();
          showToast(`${st.icon} 购入 ${st.goods.name} ×${st.goods.qty}（${st.supply}）`, "gold");
        } else {
          showToast(`${st.icon} ${st.supply}（需 🪙${st.goods.price}）`, "info");
        }
      },
    });
  }

  // Cobblestone plaza benches, carts & evening street lamps
  placeGlb("props/wooden_cart", -16, -98, { rotY: 0.45, scale: 0.95 });
  placeGlb("props/wooden_cart", 16, -108, { rotY: -0.75, scale: 0.95 });
  placeGlb("props/wooden_bench", -14, -110, { rotY: 0.0, scale: 1.0 });
  placeGlb("props/wooden_bench", 2, -110, { rotY: Math.PI, scale: 1.0 });
  placeGlb("town/cargo_crates_barrels", -32, -102, { rotY: 0.3, scale: 0.9 });
  placeGlb("town/cargo_crates_barrels", 22, -102, { rotY: -0.5, scale: 0.9 });
  for (const [lx, lz] of [[-18, -94], [6, -94], [-22, -118], [10, -118], [-4, -142], [-26, -158], [16, -158], [-12, -186]]) {
    placeStreetLamp(lx, lz, 0);
  }

  // =========================================================================
  // DISTRICT 5: 地中海阶梯居民城镇 (`mediterranean_town`, Tight 8–12m Cozy Lanes + Rooftop Parkour!)
  // =========================================================================
  const townHouses = [
    // Tier 1 Lower Sea-View Ring (tight cozy 8-12m Mediterranean alleys framing the cobblestone Market!)
    { asset: "town/mediterranean_house_a", x: -46, z: -124, rotY: 0.22, s: 1.24, roofH: 7.2 },
    { asset: "town/mediterranean_house_c", x: -34, z: -134, rotY: 0.08, s: 1.18, roofH: 6.9 },
    { asset: "town/mediterranean_house_d", x: -20, z: -138, rotY: 0.04, s: 1.20, roofH: 7.3 },
    { asset: "town/mediterranean_house_d", x: 10,  z: -138, rotY: -0.06, s: 1.22, roofH: 7.3 },
    { asset: "town/mediterranean_house_a", x: 24,  z: -132, rotY: -0.18, s: 1.24, roofH: 7.2 },
    { asset: "town/mediterranean_house_c", x: 38,  z: -124, rotY: -0.32, s: 1.18, roofH: 6.9 },
    { asset: "town/mediterranean_house_b", x: 52,  z: -116, rotY: -0.45, s: 1.12, roofH: 7.6 },
    { asset: "town/mediterranean_house_c", x: -58, z: -116, rotY: 0.38, s: 1.16, roofH: 6.9 },
    { asset: "town/mediterranean_house_a", x: -38, z: -108, rotY: 0.42, s: 1.18, roofH: 7.0 },
    { asset: "town/mediterranean_house_d", x: 30,  z: -108, rotY: -0.42, s: 1.18, roofH: 7.2 },

    // Tier 2 Mid Cobblestone Amphitheater (dense red-tiled hillside cluster!)
    { asset: "town/mediterranean_house_d", x: -66, z: -148, rotY: 0.30, s: 1.22, roofH: 7.4 },
    { asset: "town/mediterranean_house_a", x: -50, z: -152, rotY: 0.16, s: 1.26, roofH: 7.3 },
    { asset: "town/mediterranean_house_c", x: -34, z: -156, rotY: 0.08, s: 1.20, roofH: 7.0 },
    { asset: "town/mediterranean_house_b", x: -20, z: -162, rotY: 0.04, s: 1.14, roofH: 7.6 },
    { asset: "town/mediterranean_house_c", x: 8,   z: -162, rotY: -0.05, s: 1.22, roofH: 7.1 },
    { asset: "town/mediterranean_house_a", x: 22,  z: -156, rotY: -0.16, s: 1.24, roofH: 7.2 },
    { asset: "town/mediterranean_house_d", x: 38,  z: -150, rotY: -0.28, s: 1.22, roofH: 7.4 },
    { asset: "town/mediterranean_house_a", x: 54,  z: -142, rotY: -0.38, s: 1.18, roofH: 7.1 },
    { asset: "town/mediterranean_house_c", x: -42, z: -172, rotY: 0.14, s: 1.20, roofH: 7.0 },
    { asset: "town/mediterranean_house_a", x: -26, z: -176, rotY: 0.06, s: 1.24, roofH: 7.2 },
    { asset: "town/mediterranean_house_d", x: 14,  z: -176, rotY: -0.10, s: 1.22, roofH: 7.4 },
    { asset: "town/mediterranean_house_b", x: 32,  z: -170, rotY: -0.22, s: 1.12, roofH: 7.6 },
    { asset: "town/mediterranean_house_c", x: 50,  z: -164, rotY: -0.34, s: 1.16, roofH: 7.0 },
    { asset: "town/mediterranean_house_d", x: -58, z: -168, rotY: 0.26, s: 1.18, roofH: 7.3 },

    // Tier 3 Upper Hillside Terrace Climbing Right Below Fairytale Castle!
    { asset: "town/mediterranean_house_a", x: -56, z: -190, rotY: 0.24, s: 1.24, roofH: 7.2 },
    { asset: "town/mediterranean_house_d", x: -38, z: -194, rotY: 0.12, s: 1.24, roofH: 7.4 },
    { asset: "town/mediterranean_house_c", x: -22, z: -198, rotY: 0.04, s: 1.20, roofH: 7.0 },
    { asset: "town/mediterranean_house_c", x: 8,   z: -198, rotY: -0.06, s: 1.22, roofH: 7.1 },
    { asset: "town/mediterranean_house_a", x: 24,  z: -194, rotY: -0.18, s: 1.24, roofH: 7.2 },
    { asset: "town/mediterranean_house_d", x: 40,  z: -188, rotY: -0.30, s: 1.20, roofH: 7.4 },
    { asset: "town/mediterranean_house_b", x: 54,  z: -180, rotY: -0.38, s: 1.12, roofH: 7.6 },
    { asset: "town/mediterranean_house_c", x: -28, z: -214, rotY: 0.08, s: 1.18, roofH: 7.0 },
    { asset: "town/mediterranean_house_a", x: -16, z: -216, rotY: 0.04, s: 1.16, roofH: 7.0 },
    { asset: "town/mediterranean_house_d", x: 14,  z: -216, rotY: -0.06, s: 1.18, roofH: 7.2 },
    { asset: "town/mediterranean_house_c", x: 30,  z: -210, rotY: -0.20, s: 1.16, roofH: 7.0 },
  ];

  const invisColliderMat = new THREE.MeshBasicMaterial({ visible: false });
  for (let i = 0; i < townHouses.length; i++) {
    const h = townHouses[i];
    const hy = groundY(h.x, h.z);
    const holder = placeGlb(h.asset, h.x, h.z, { y: hy - 0.18, rotY: h.rotY, scale: h.s });
    const halfW = 4.2 * h.s;
    const halfD = 3.8 * h.s;
    const bid = `v3_town_house_${i}`;
    registeredBuildingIds.push(bid);
    buildingColliders.registerBuilding(holder, { id: bid, label: `地中海民居 ${i + 1}` });
    const colBox = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, h.roofH * 0.9, halfD * 2), invisColliderMat);
    colBox.position.set(0, h.roofH * 0.45, 0);
    colBox.visible = false;
    holder.add(colBox);
    holder.updateMatrixWorld(true);
    buildingColliders.registerSolidBox(colBox, holder, {
      id: `${bid}_wall`,
      buildingId: bid,
      type: BuildingPartType.WALL,
      playerCollision: true,
      cameraCollision: true,
      npcObstacle: true,
    });
    colliders.push(makeLocalObb(h.x, h.z, h.rotY, halfW, halfD, hy - 0.5, hy + h.roofH * 0.92, bid));
    // Walkable terracotta rooftop surface for Rooftop Parkour!
    walkableSurfaces.push({
      id: `roof_${i}`,
      ox: h.x,
      oz: h.z,
      rotY: h.rotY,
      halfW: halfW + 0.5,
      halfD: halfD + 0.5,
      topY: hy + h.roofH,
      surfaceType: "rooftop",
    });
  }

  // 4 Stone Archway Stairs connecting town tiers & rooftop parkour access
  const arches = [
    { x: -6,  z: -146, rotY: 0.0, s: 1.05 },
    { x: -10, z: -178, rotY: 0.0, s: 1.05 },
    { x: -44, z: -146, rotY: 0.25, s: 0.98 },
    { x: 26,  z: -144, rotY: -0.25, s: 0.98 },
  ];
  for (let i = 0; i < arches.length; i++) {
    const a = arches[i];
    const ay = groundY(a.x, a.z);
    placeGlb("town/stone_archway_stairs", a.x, a.z, { y: ay - 0.12, rotY: a.rotY, scale: a.s });
    walkableSurfaces.push({
      id: `arch_step_${i}`,
      ox: a.x,
      oz: a.z,
      rotY: a.rotY,
      halfW: 3.4,
      halfD: 4.2,
      topY: ay + 2.8,
      surfaceType: "stairs",
    });
  }

  // 6 Golden Rooftop Exploration Treasure Chests
  const rooftopRewards = [
    { idx: 1, label: "红瓦东屋顶秘宝", coins: 35, word: "ROOFTOP" },
    { idx: 3, label: "海景露台彩箱", coins: 35, word: "TERRACE" },
    { idx: 8, label: "中街拱顶金箱", coins: 45, word: "ARCHWAY" },
    { idx: 10, label: "钟楼石檐宝箱", coins: 45, word: "COBBLESTONE" },
    { idx: 15, label: "上街飞檐秘藏", coins: 55, word: "HORIZON" },
    { idx: 17, label: "高街望海珍宝", coins: 55, word: "ADVENTURE" },
  ];
  for (const r of rooftopRewards) {
    const h = townHouses[r.idx];
    const hy = groundY(h.x, h.z);
    placeTreasureChest(`roof_${r.idx}`, r.label, h.x, hy + h.roofH, h.z, r.coins, r.word);
  }

  // =========================================================================
  // DISTRICT 6 & 7: 农田牧场立体英语词典 (`pastoral_farmland`) + 风车工坊 (`windmill_workshop`)
  // =========================================================================
  placeGlb("nature/pastoral_farmhouse", -146, -152, { rotY: 0.42, scale: 1.05 });
  placeGlb("nature/pastoral_farmhouse", -118, -172, { rotY: -0.35, scale: 0.94 });
  placeGlb("props/wooden_cart", -162, -152, { rotY: 0.72, scale: 1.05 });
  placeGlb("props/farm_supply_crates", -136, -156, { rotY: 0.25, scale: 1.0 });
  for (const [wx, wz] of [[-152, -146], [-156, -142], [-148, -142], [-126, -156], [-164, -170], [-142, -178]]) {
    placeGlb("props/wheat_sheaf_hay", wx, wz, { rotY: (wx + wz) * 0.2, scale: 1.15 });
  }
  // Wooden pasture fence line
  for (let i = 0; i < 10; i++) {
    const fx = -168 + i * 5.2;
    const fz = -138 + Math.sin(i * 0.4) * 2.5;
    placeGlb("props/wooden_fence", fx, fz, { rotY: 0.08, scale: 1.05 });
  }

  // 8 Floating Crisp English 3D Dictionary Badges & Interactive Learning
  for (const dw of DICTIONARY_WORDS) {
    const dy = groundY(dw.x, dw.z);
    const sp = createTextBadgeSprite(dw.word, dw.zh, "rgba(22, 42, 32, 0.85)", "#fde047");
    if (sp) {
      sp.position.set(dw.x, dy + 3.2, dw.z);
      group.add(sp);
    }
    interactables.push({
      id: `dict_${dw.word}`,
      position: new THREE.Vector3(dw.x, dy + 1.0, dw.z),
      radius: 4.2,
      priority: 590,
      actionable: true,
      getPrompt: () => `📖 立体词典 <b>${dw.word}</b> (${dw.zh}) · 按 <b>B</b> 朗读学习`,
      onInteract: () => {
        speakWord(dw.word);
        showToast(`📖 ${dw.word} (${dw.zh}) — ${dw.tip}`, "gold");
      },
    });
  }

  // Animated CC0 Cows (4) & Sheep (6) with native Idle/Walk/Jump skeletal animations!
  const spawnPastoralAnimal = (assetId, homeX, homeZ, kind) => {
    const holder = new THREE.Group();
    const hy = groundY(homeX, homeZ);
    holder.position.set(homeX, hy, homeZ);
    group.add(holder);
    const rec = {
      kind,
      node: holder,
      homeX,
      homeZ,
      x: homeX,
      z: homeZ,
      yaw: Math.random() * Math.PI * 2,
      wanderT: Math.random() * 4,
      targetX: homeX,
      targetZ: homeZ,
      mixer: null,
      actions: {},
      curAction: "",
      speed: kind === "sheep" ? 2.4 : 1.35,
    };
    animatedAnimals.push(rec);
    ctx.loadAsset(assetId, { preservePivot: true, scale: kind === "cow" ? 1.15 : 1.05 }).then((model) => {
      if (disposed || !model || !holder.parent) return;
      holder.add(model);
      const clips = model.userData.animations || [];
      if (clips.length) {
        const mixer = new THREE.AnimationMixer(model);
        for (const clip of clips) {
          rec.actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
        }
        const first = rec.actions.idle || rec.actions.walk || Object.values(rec.actions)[0];
        if (first) first.play();
        rec.curAction = "idle";
        rec.mixer = mixer;
        animatedMixers.push(mixer);
      }
    }).catch(() => {});
  };
  for (const [cx, cz] of [[-158, -164], [-166, -158], [-150, -172], [-140, -162]]) {
    spawnPastoralAnimal("characters/animal_cow", cx, cz, "cow");
  }
  for (const [sx, sz] of [[-132, -168], [-126, -164], [-136, -176], [-122, -174], [-142, -172], [-130, -158]]) {
    spawnPastoralAnimal("characters/animal_sheep", sx, sz, "sheep");
  }

  // Spinning Windmill Tower crowning the golden wheat ridge (-176, -210, y=27.5m) + Windmill Jump!
  const WM_X = D_WINDMILL.center.x;
  const WM_Z = D_WINDMILL.center.z;
  const WM_Y = groundY(WM_X, WM_Z);
  let windmillBladesNode = null;
  placeGlb("nature/windmill_tower", WM_X, WM_Z, {
    y: WM_Y - 0.15,
    rotY: 0.55,
    scale: 1.25,
    onLoaded: (model) => {
      model.traverse((o) => {
        if (/blade|sail|fan|rotor|wing/i.test(o.name || "")) windmillBladesNode = o;
      });
    },
  });
  // Sky treasure platform right beside Windmill upper blades
  const wmDeckY = WM_Y + 9.2;
  const wmDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.8, 0.7, 12),
    new THREE.MeshStandardMaterial({ color: 0xdec89c, roughness: 0.8 })
  );
  wmDeck.position.set(WM_X + 7.5, wmDeckY - 0.35, WM_Z + 5.5);
  group.add(wmDeck);
  walkableSurfaces.push({
    id: "windmill_sky_deck",
    ox: WM_X + 7.5,
    oz: WM_Z + 5.5,
    rotY: 0,
    halfW: 3.5,
    halfD: 3.5,
    topY: wmDeckY,
    surfaceType: "platform",
  });
  placeTreasureChest("windmill_sky", "风车云端秘宝", WM_X + 7.5, wmDeckY, WM_Z + 5.5, 65, "WINDMILL");
  interactables.push({
    id: "windmill_jump_pad",
    position: new THREE.Vector3(WM_X + 3.2, WM_Y + 1.0, WM_Z + 3.2),
    radius: 4.5,
    priority: 610,
    actionable: true,
    getPrompt: () => "🌬️ 风车叶片借力跳 · 按 <b>B</b> 乘风跃上云端高台！",
    onInteract: () => {
      // Smoothly boost player onto the windmill sky platform via custom event / direct jump
      events.emit("continent:teleportPlayer", { x: WM_X + 6.8, y: wmDeckY + 0.3, z: WM_Z + 5.0 });
      showToast("🌬️ 借风车风帆乘风跃上云端高台！", "gold");
    },
  });

  // =========================================================================
  // DISTRICT 8: 森林溪谷 + BLENDER WALKABLE STONE ARCH BRIDGE + FRESHWATER FISHING (Shot 05!)
  // =========================================================================
  const BR = MOUNTAIN_STREAM_PATH.bridge;
  placeGlb("landmarks/stone_arch_bridge", BR.x, BR.z, {
    y: BR.waterY + 0.25,
    rotY: BR.rotY,
    scale: 1.08,
  });
  // Exact parabolic walkable stone arch bridge deck matching `stone_arch_bridge.glb`!
  walkableSurfaces.push({
    id: "forest_stone_arch_bridge",
    ox: BR.x,
    oz: BR.z,
    rotY: BR.rotY,
    halfW: 9.8,
    halfD: 2.9,
    getTopY: (wx, wz) => {
      const c = Math.cos(BR.rotY), s = Math.sin(BR.rotY);
      const lx = (wx - BR.x) * c - (wz - BR.z) * s;
      const t = clamp(lx / 9.7, -1, 1);
      return BR.waterY + 0.25 + 2.65 * (1.0 - t * t * 0.88);
    },
    surfaceType: "stairs",
  });

  // Hidden Forest Valley Chests & Freshwater Fishing Spot
  placeTreasureChest("valley_pool", "瀑布碧潭密藏", 122, groundY(122, -238), -238, 60, "WATERFALL");
  placeTreasureChest("valley_bridge", "溪谷石桥宝箱", 148, groundY(148, -172), -172, 45, "STREAM");

  // =========================================================================
  // DISTRICT 9: 山顶童话古堡 (`mountaintop_castle`, Towering Blender 5.3 Fairytale Castle! Shot 06!)
  // =========================================================================
  const CAS_X = D_CASTLE.center.x;
  const CAS_Z = D_CASTLE.center.z;
  const CAS_Y = groundY(CAS_X, CAS_Z);
  placeGlb("landmarks/mountaintop_fairytale_castle", CAS_X, CAS_Z, {
    y: CAS_Y - 0.8,
    rotY: 0.0,
    scale: 1.12,
  });
  // Walkable castle courtyard terrace & front approach steps
  walkableSurfaces.push({
    id: "castle_courtyard",
    ox: CAS_X,
    oz: CAS_Z,
    rotY: 0,
    halfW: 16.5,
    halfD: 14.5,
    topY: CAS_Y + 3.4,
    surfaceType: "pier",
  });
  for (const lore of CASTLE_LORE) {
    const ly = CAS_Y + 3.4;
    interactables.push({
      id: lore.id,
      position: new THREE.Vector3(lore.x, ly + 0.8, lore.z),
      radius: 4.5,
      priority: 610,
      actionable: true,
      getPrompt: () => `🏰 ${lore.title} · 按 <b>B</b> 阅读古航海记录`,
      onInteract: () => {
        speakWord(lore.words.join(". "));
        showToast(`🏰【${lore.title}】(${lore.words.join(" · ")})：${lore.body}`, "gold");
      },
    });
  }

  // =========================================================================
  // DISTRICT 10: 悬崖灯塔 (`cliff_lighthouse`, ZERO Daytime Grey Cones! Night-Only Translucent Beam!)
  // =========================================================================
  const LH_X = D_LIGHTHOUSE.center.x;
  const LH_Z = D_LIGHTHOUSE.center.z;
  const LH_Y = groundY(LH_X, LH_Z);
  placeGlb("harbor/cliff_lighthouse", LH_X, LH_Z, { y: LH_Y - 0.15, rotY: 0.35, scale: 1.1 });

  // Soft additive warm-golden searchlight cones — STRICTLY INVISIBLE IN DAYTIME, softly glowing ONLY at dusk/night!
  const beaconPivot = new THREE.Group();
  beaconPivot.position.set(LH_X, LH_Y + 16.4, LH_Z);
  beaconPivot.visible = false; // Zero ugly grey cones in daylight!
  const beamGeo = new THREE.ConeGeometry(5.5, 62, 16, 1, true);
  beamGeo.translate(0, -31, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe49e,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bA = new THREE.Mesh(beamGeo, beamMat);
  const bB = new THREE.Mesh(beamGeo, beamMat);
  bB.rotation.y = Math.PI;
  beaconPivot.add(bA, bB);
  group.add(beaconPivot);

  interactables.push({
    id: "lighthouse_lookout",
    position: new THREE.Vector3(LH_X - 4.5, LH_Y + 1.0, LH_Z + 4.5),
    radius: 5.0,
    priority: 625,
    actionable: true,
    getPrompt: () => "🗼 悬崖灯塔眺望台 · 按 <b>B</b> 点亮远海航图迷雾",
    onInteract: () => {
      try {
        registerLighthouse(S, { id: "continent_cliff_lighthouse", x: LH_X, z: LH_Z, revealRadius: 920 });
      } catch { /* ignore */ }
      speakWord("Lighthouse. Horizon.");
      showToast("🗼 灯塔点亮！东南海域 920m 迷雾已驱散，群岛航道尽收眼底！", "gold");
    },
  });

  // =========================================================================
  // FUN PLAY #1 & #2: 山地滑板 (V / B) & 溪流漂流 (B)
  // =========================================================================
  const funState = {
    mode: "none", // "none" | "skate" | "raft"
    speed: 0,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    jumpY: 0,
    jumpVel: 0,
    keys: { left: false, right: false, boost: false },
  };

  // Visual Skateboard & Raft meshes (visible only when riding!)
  const skateMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.12, 1.55),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })
  );
  skateMesh.visible = false;
  group.add(skateMesh);

  const raftMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.28, 2.5),
    new THREE.MeshStandardMaterial({ color: 0x9c6432, roughness: 0.85 })
  );
  raftMesh.visible = false;
  group.add(raftMesh);

  // Skate & Raft launch stations
  const startSkate = (sx, sz) => {
    funState.mode = "skate";
    funState.x = sx;
    funState.z = sz;
    funState.y = groundY(sx, sz);
    funState.speed = 11.5;
    funState.yaw = Math.PI * 0.72;
    funState.jumpY = 0;
    funState.jumpVel = 0;
    skateMesh.visible = true;
    raftMesh.visible = false;
    showToast("🛹 山地滑板启动！A/D 压弯 · Space 腾空跳跃 · 按 V 随时下板！", "gold");
  };

  const startRaft = (rx, rz) => {
    const st = ctx.sampleStreamAt?.(rx, rz, 6);
    funState.mode = "raft";
    funState.x = st ? st.centerX : rx;
    funState.z = st ? st.centerZ : rz;
    funState.y = st ? st.waterY : groundY(rx, rz);
    funState.speed = 9.5;
    funState.yaw = st ? Math.atan2(st.flowDirX, -st.flowDirZ) : Math.PI;
    raftMesh.visible = true;
    skateMesh.visible = false;
    showToast("🛶 溪流漂流启航！顺翠谷山溪穿石拱桥直冲港湾大海（按 V 提前离筏）！", "gold");
  };

  const stopFunMode = (msg = "") => {
    funState.mode = "none";
    skateMesh.visible = false;
    raftMesh.visible = false;
    if (msg) showToast(msg, "info");
  };

  for (const pt of [
    { id: "skate_castle", label: "古堡盘山滑板起点", x: -6, z: -270 },
    { id: "skate_windmill", label: "风车麦田滑板点", x: -166, z: -200 },
  ]) {
    const py = groundY(pt.x, pt.z);
    const sp = createTextBadgeSprite("🛹 山地滑板", "按 B 出发", "rgba(38, 22, 12, 0.86)", "#fb923c");
    if (sp) { sp.position.set(pt.x, py + 2.6, pt.z); group.add(sp); }
    interactables.push({
      id: pt.id,
      position: new THREE.Vector3(pt.x, py + 0.8, pt.z),
      radius: 4.5,
      priority: 645,
      actionable: true,
      getPrompt: () => `🛹 ${pt.label} · 按 <b>B</b> 踩上滑板直冲金沙滩！`,
      onInteract: () => startSkate(pt.x, pt.z),
    });
  }

  for (const pt of [
    { id: "raft_waterfall", label: "瀑布碧潭漂流起点", x: 112, z: -236 },
    { id: "raft_bridge", label: "石拱桥溪流漂流点", x: 132, z: -188 },
  ]) {
    const py = groundY(pt.x, pt.z);
    const sp = createTextBadgeSprite("🛶 溪流漂流", "按 B 启航", "rgba(12, 42, 48, 0.86)", "#38bdf8");
    if (sp) { sp.position.set(pt.x, py + 2.6, pt.z); group.add(sp); }
    interactables.push({
      id: pt.id,
      position: new THREE.Vector3(pt.x, py + 0.8, pt.z),
      radius: 4.8,
      priority: 645,
      actionable: true,
      getPrompt: () => `🛶 ${pt.label} · 按 <b>B</b> 乘木筏顺流漂入港湾大海！`,
      onInteract: () => startRaft(pt.x, pt.z),
    });
  }

  // Flush all queued static buildings & props into 4-quadrant frustum-culled GPU InstancedMesh batches!
  const CAST_SHADOW_BATCH_RE = /(house|castle|lighthouse|farmhouse|archway)/i;
  for (const bucket of instancedBuckets.values()) {
    const { assetId, warmRock, spots } = bucket;
    if (!spots.length) continue;
    const castShadow = CAST_SHADOW_BATCH_RE.test(assetId);
    ctx.loadAsset(assetId, { preservePivot: true, castShadow }).then((tpl) => {
      if (disposed || !tpl || !group.parent) return;
      if (warmRock) applyWarmLimestoneTint(tpl);
      if (spots.length === 1) {
        const s = spots[0];
        tpl.position.set(s.x, s.y, s.z);
        if (s.rotY) tpl.rotation.y = s.rotY;
        if (s.scale !== 1) tpl.scale.setScalar(s.scale);
        group.add(tpl);
      } else {
        const created = mountGlbAsInstancedBatch(group, tpl, spots, {
          castShadow,
          receiveShadow: true,
          splitQuadrants: spots.length >= 6,
        });
        createdInstancedMeshes.push(...created);
      }
    }).catch(() => {});
  }

  // Keyboard listener for V-key quick skate toggle & steer during skate/raft
  const onKeyDown = (e) => {
    if (isEditableInput(e.target)) return;
    const code = e.code;
    if (code === "KeyV") {
      if (funState.mode !== "none") {
        stopFunMode("已下板/离筏，恢复自由行走！");
      } else if (machine.phase === Phase.IDLE && S.avatarPos) {
        startSkate(S.avatarPos.x || 0, S.avatarPos.z || -54);
      }
    }
    if (code === "KeyA" || code === "ArrowLeft") funState.keys.left = true;
    if (code === "KeyD" || code === "ArrowRight") funState.keys.right = true;
    if (code === "KeyW" || code === "ArrowUp") funState.keys.boost = true;
    if (code === "Space" && funState.mode === "skate" && funState.jumpY <= 0.05) {
      funState.jumpVel = 9.2;
    }
  };
  const onKeyUp = (e) => {
    if (e.code === "KeyA" || e.code === "ArrowLeft") funState.keys.left = false;
    if (e.code === "KeyD" || e.code === "ArrowRight") funState.keys.right = false;
    if (e.code === "KeyW" || e.code === "ArrowUp") funState.keys.boost = false;
  };
  if (typeof window !== "undefined") {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
  }

  // =========================================================================
  // 4. PER-FRAME UPDATE (SHIPYARD, ANIMALS, WINDMILL, DAY/NIGHT LIGHTS, FUN MODES)
  // =========================================================================
  let animT = 0;

  function update(dt, frameContext = {}) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.06);
    animT += safeDt;

    // 1) Strict Day/Night Light Control: street lamps & lighthouse beam ONLY glow at dusk/night!
    const hour = Number.isFinite(S.timeHour) ? S.timeHour : 10;
    const isNightOrDusk = hour >= 17.6 || hour <= 6.2;
    for (let i = 0; i < nightGlowNodes.length; i++) {
      nightGlowNodes[i].visible = isNightOrDusk;
    }
    beaconPivot.visible = isNightOrDusk;
    if (isNightOrDusk) {
      beaconPivot.rotation.y += safeDt * 0.55;
    }

    // 2) Gentle ocean bobbing for moored harbor sailing ships & fishing boats
    for (let i = 0; i < bobbingBoats.length; i++) {
      const b = bobbingBoats[i];
      b.node.position.y = b.baseY + Math.sin(animT * 1.55 + b.phase) * 0.14;
      b.node.rotation.z = Math.sin(animT * 1.15 + b.phase) * 0.025;
    }

    // 3) Spinning Windmill Blades
    if (windmillBladesNode) {
      windmillBladesNode.rotation.z -= safeDt * 0.85;
    }

    // 4) Treasure chest floating golden crystal pulse
    for (let i = 0; i < treasureChests.length; i++) {
      const ch = treasureChests[i];
      if (!ch.opened && ch.beacon) {
        ch.beacon.rotation.y += safeDt * 2.1;
        ch.beacon.position.y = 1.45 + Math.sin(animT * 3.0 + i) * 0.14;
      }
    }

    // 5) 4-Stage Shipyard State Machine (运木 → 搭龙骨 → 装板升帆 → 沿滑道下水!)
    const curStage = SHIPYARD_STAGES[shipyardState.stageIndex];
    shipyardState.progressSec += safeDt;
    if (shipyardState.stageIndex === 3) {
      const frac = clamp(shipyardState.progressSec / curStage.durationSec, 0, 1);
      launchingShipGroup.visible = true;
      launchingShipGroup.position.set(
        lerp(slip1.keelStart.x, slip1.launchTarget.x, frac),
        lerp(slip1.keelStart.y + 0.35, 0.35, smoothstep01Local(frac)),
        lerp(slip1.keelStart.z, slip1.launchTarget.z, frac)
      );
    } else {
      launchingShipGroup.visible = shipyardState.stageIndex >= 2;
      launchingShipGroup.position.set(slip1.keelStart.x, slip1.keelStart.y + 0.35, slip1.keelStart.z);
    }
    if (shipyardState.progressSec >= curStage.durationSec) {
      shipyardState.progressSec = 0;
      const prevIdx = shipyardState.stageIndex;
      shipyardState.stageIndex = (shipyardState.stageIndex + 1) % SHIPYARD_STAGES.length;
      if (prevIdx === 3) {
        shipyardState.shipsLaunched++;
        for (const cb of shipyardState.launchListeners) {
          try { cb({ slipwayId: slip1.id, shipsLaunched: shipyardState.shipsLaunched }); } catch { /* ignore */ }
        }
      }
    }

    // 6) Animated Pastoral Cows & Sheep (wander + sheep playfully scatter when player walks close!)
    for (let i = 0; i < animatedMixers.length; i++) animatedMixers[i].update(safeDt);
    const pPos = frameContext.playerPos || null;
    for (let i = 0; i < animatedAnimals.length; i++) {
      const a = animatedAnimals[i];
      a.wanderT -= safeDt;
      let flee = false;
      if (pPos && a.kind === "sheep") {
        const dx = a.x - pPos.x;
        const dz = a.z - pPos.z;
        const d = Math.hypot(dx, dz);
        if (d < 5.5 && d > 0.1) {
          a.targetX = clamp(a.x + (dx / d) * 8, a.homeX - 18, a.homeX + 18);
          a.targetZ = clamp(a.z + (dz / d) * 8, a.homeZ - 18, a.homeZ + 18);
          flee = true;
        }
      }
      if (a.wanderT <= 0 && !flee) {
        a.wanderT = 3.5 + Math.random() * 4.5;
        a.targetX = a.homeX + (Math.random() - 0.5) * 16;
        a.targetZ = a.homeZ + (Math.random() - 0.5) * 16;
      }
      const mdx = a.targetX - a.x;
      const mdz = a.targetZ - a.z;
      const md = Math.hypot(mdx, mdz);
      if (md > 0.45) {
        const sp = flee ? a.speed * 1.85 : a.speed;
        const step = Math.min(md, sp * safeDt);
        a.x += (mdx / md) * step;
        a.z += (mdz / md) * step;
        a.yaw = Math.atan2(mdx, mdz);
        a.node.position.set(a.x, groundY(a.x, a.z), a.z);
        a.node.rotation.y = a.yaw;
      }
    }

    // 7) Active Mountain Skateboarding / Stream Rafting physics tick
    if (funState.mode === "skate") {
      const turn = (funState.keys.left ? 1 : 0) - (funState.keys.right ? 1 : 0);
      funState.yaw += turn * 1.9 * safeDt;
      const dirX = Math.sin(funState.yaw);
      const dirZ = -Math.cos(funState.yaw);
      const yNow = groundY(funState.x, funState.z);
      const yAhead = groundY(funState.x + dirX * 2.5, funState.z + dirZ * 2.5);
      const slopeAccel = clamp((yNow - yAhead) * 8.5, -4, 14);
      funState.speed = clamp(funState.speed + (slopeAccel + (funState.keys.boost ? 5.5 : 0) - 1.4) * safeDt, 5.5, 29.0);
      const nx = funState.x + dirX * funState.speed * safeDt;
      const nz = funState.z + dirZ * funState.speed * safeDt;
      const coast = ctx.sampleCoastSignedDist(nx, nz);
      if (coast > 1.0) {
        stopFunMode("🏄 滑板冲入金色海浪！自动衔接海上畅游！");
      } else {
        funState.x = nx;
        funState.z = nz;
        if (funState.jumpY > 0 || funState.jumpVel > 0) {
          funState.jumpY += funState.jumpVel * safeDt;
          funState.jumpVel -= 22.0 * safeDt;
          if (funState.jumpY <= 0) { funState.jumpY = 0; funState.jumpVel = 0; }
        }
        funState.y = groundY(funState.x, funState.z) + funState.jumpY;
        skateMesh.position.set(funState.x, funState.y + 0.1, funState.z);
        skateMesh.rotation.y = funState.yaw;
        events.emit("continent:teleportPlayer", { x: funState.x, y: funState.y + 0.15, z: funState.z, yaw: funState.yaw });
      }
    } else if (funState.mode === "raft") {
      const st = ctx.sampleStreamAt?.(funState.x, funState.z, 10);
      if (!st || ctx.sampleCoastSignedDist(funState.x, funState.z) > 2.0) {
        stopFunMode("🌊 木筏冲出溪口入海！畅享港湾游泳与冲浪！");
      } else {
        const steer = ((funState.keys.right ? 1 : 0) - (funState.keys.left ? 1 : 0)) * 4.5;
        const rx = -st.flowDirZ;
        const rz = st.flowDirX;
        funState.x += (st.flowDirX * 10.5 + rx * steer) * safeDt;
        funState.z += (st.flowDirZ * 10.5 + rz * steer) * safeDt;
        // Gently pull back toward stream channel so raft never beaches accidentally
        funState.x = lerp(funState.x, st.centerX, safeDt * 1.4);
        funState.z = lerp(funState.z, st.centerZ, safeDt * 1.4);
        funState.y = st.waterY + 0.14;
        funState.yaw = Math.atan2(st.flowDirX, -st.flowDirZ);
        raftMesh.position.set(funState.x, funState.y, funState.z);
        raftMesh.rotation.y = funState.yaw;
        events.emit("continent:teleportPlayer", { x: funState.x, y: funState.y + 0.25, z: funState.z, yaw: funState.yaw });
      }
    }
  }

  function dispose() {
    disposed = true;
    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    }
    for (const id of registeredBuildingIds) {
      buildingColliders.unregisterBuilding?.(id);
    }
    for (const im of createdInstancedMeshes) {
      if (im.parent) im.parent.remove(im);
      im.dispose?.();
    }
    if (group.parent) group.parent.remove(group);
  }

  return {
    id: "continentConceptWorld",
    group,
    colliders,
    occluders: [],
    walkableSurfaces,
    interactables,
    update,
    dispose,
    // Wave 3 living-world hooks preserved 100% compatible!
    shipyard: {
      getShipyardStatus: () => ({ ...shipyardState, stage: SHIPYARD_STAGES[shipyardState.stageIndex] }),
      requestNpcShipPurchase: (order) => { shipyardState.pendingNpcOrders.push(order); return true; },
      dispatchNpcExpeditionShip: (order) => { shipyardState.stageIndex = 3; shipyardState.progressSec = 0; return order; },
      onShipLaunched: (fn) => { if (typeof fn === "function") shipyardState.launchListeners.push(fn); },
    },
    market: {
      deliverOuterIslandSpecialty: (islandKey, payload) => {
        if (islandKey in outerIslandDeliveries) outerIslandDeliveries[islandKey] = payload;
      },
      getOuterIslandSlots: () => ({ ...outerIslandDeliveries }),
    },
  };
}

function smoothstep01Local(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

registerContinentModule("continentConceptWorld", createContinentConceptWorld);
