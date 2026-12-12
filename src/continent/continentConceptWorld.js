// 《疯狂捉英鱼 / Crazy EngFish》 — Link's Awakening × Animal Crossing 45° Toy-Diorama Village World (V4)
// 100% Unified Blender 5.3 Cohesive Glossy Toy-Diorama GLBs (`assets/hq/diorama/*.glb`):
//   - Mabe Cobblestone Plaza, Leaping Fish Fountain, Pastel Bunting Arch & Striped Fish/Fruit Market Stalls
//   - 8 Chunky Glossy Pastel Cottages (Terracotta, Cobalt, Mint) with Picket Yards, Benches, Lamps & Chimney Puffs
//   - Cozy Timber Fishing Pier, Bobbing Glossy Toy Sailboats & 4-Stage Live Shipyard
//   - West Terraced Apple Orchard, Spinning Toy Windmill, Animated Livestock & 8-Word English 3D Dictionary
//   - East Sparkling Brook, Chunky Arched Stone Bridge, Waterfall Pond & Stream Rafting (`B`)
//   - Southeast Candy-Striped Cliff Lighthouse (Dusk/Night Rotating Golden Beam)
//   - North Hilltop Miniature Storybook Castle, Ancient Sea Lore & Mountain Skateboarding (`B`/`V`)!

import * as THREE from "three";
import { registerContinentModule } from "./continentHub.js";
import { mountGlbAsInstancedBatch } from "./continentFoliage.js";
import {
  continentWorldToLocal,
  MOUNTAIN_SKATE_ROAD,
  MOUNTAIN_STREAM_PATH,
  SHIPYARD_SLIPWAYS,
} from "../data/centralContinentLayout.js";
import { buildingColliders, BuildingPartType } from "../systems/buildingColliderRegistry.js";
import { S, events, machine, Phase } from "../state/gameState.js";
import { clamp, lerp } from "../utils/utils.js";
import { isEditableInput } from "../systems/interactionRouter.js";

const SHIPYARD_STAGES = Object.freeze([
  { id: "timber_haul", label: "① 运送原木", durationSec: 18 },
  { id: "keel_build", label: "② 搭建船骨", durationSec: 22 },
  { id: "rig_sails", label: "③ 装配船帆", durationSec: 20 },
  { id: "launch_sea", label: "④ 新船下水！", durationSec: 14 },
]);

const DICTIONARY_WORDS = Object.freeze([
  { word: "SEED", zh: "种子", x: -32, z: -86, tip: "撒下种子，就会长出金黄麦穗！" },
  { word: "WHEAT", zh: "小麦", x: -38, z: -89, tip: "风吹过金黄的麦田，用来磨面粉。" },
  { word: "COW", zh: "奶牛", x: -31, z: -74, tip: "温顺的奶牛在果园草坡上散步！" },
  { word: "SHEEP", zh: "绵羊", x: -39, z: -73, tip: "毛茸茸的小羊，靠近它会开心蹦跳！" },
  { word: "FENCE", zh: "围栏", x: -27, z: -80, tip: "白色木栅栏围出整齐的小牧场。" },
  { word: "CART", zh: "手推车", x: -28, z: -85, tip: "把苹果和麦捆拉去村口集市！" },
  { word: "MILL", zh: "风车磨坊", x: -36, z: -75, tip: "转动风车将麦子磨成香甜面粉！" },
  { word: "BREAD", zh: "面包", x: -11.5, z: -77.2, tip: "刚出炉的村口烘焙坊暖香面包！" },
]);

const CASTLE_LORE = Object.freeze([
  {
    id: "lore_chart",
    title: "古海图石碑",
    words: ["COMPASS", "VOYAGE", "ARCHIPELAGO"],
    x: -6,
    z: -107,
    body: "古堡外庭刻着群岛海图：每一座浮岛，都是被英语词汇唤醒的海洋奇迹。",
  },
  {
    id: "lore_leviathan",
    title: "深海巨兽浮雕",
    words: ["LEVIATHAN", "TIDE", "LEGEND"],
    x: 0,
    z: -106.5,
    body: "石碑记载着巨鲸与帆船共舞的古老传说——听懂大海的语言，风浪便成伙伴。",
  },
  {
    id: "lore_words",
    title: "造物词汇铭文",
    words: ["ISLAND", "HARBOR", "DISCOVERY"],
    x: 6,
    z: -107,
    body: "初代开拓者留下的童话铭文：钓鱼识词，就能把脑海里的世界变成真实玩具岛。",
  },
]);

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

function createTextBadgeSprite(title, sub = "", bg = "rgba(24, 48, 66, 0.88)", accent = "#ffd166") {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 88;
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(8, 8, 240, 72, 18);
  g.fill();
  g.strokeStyle = accent;
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = "#ffffff";
  g.font = "bold 28px system-ui, sans-serif";
  g.textAlign = "center";
  g.fillText(title, 128, sub ? 42 : 54);
  if (sub) {
    g.fillStyle = accent;
    g.font = "bold 19px system-ui, sans-serif";
    g.fillText(sub, 128, 68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(2.8, 0.96, 1);
  return sp;
}

export function createContinentConceptWorld(ctx) {
  const group = new THREE.Group();
  group.name = "diorama_v4_village_world";

  const colliders = [];
  const walkableSurfaces = [];
  const interactables = [];
  const registeredBuildingIds = [];
  const nightGlowNodes = [];
  const animatedMixers = [];
  const animatedAnimals = [];
  const bobbingBoats = [];
  const treasureChests = [];
  const chimneyPuffs = [];
  let disposed = false;

  const groundY = (wx, wz) => {
    const info = ctx.sampleSurfaceInfo(wx, wz);
    return Number.isFinite(info?.y) ? info.y : 2.2;
  };

  // Automatic GPU Instancing buckets for repeated diorama cottages, fences, lamps, benches & stalls!
  const instancedBuckets = new Map();
  const createdInstancedMeshes = [];

  const placeToy = (dioramaId, x, z, { y = null, yOffset = 0, rotY = 0, scale = 1, dynamic = false, onLoaded = null } = {}) => {
    const holder = new THREE.Group();
    const gy = Number.isFinite(y) ? y : groundY(x, z);
    const wy = gy + yOffset;
    holder.position.set(x, wy, z);
    if (rotY) holder.rotation.y = rotY;
    group.add(holder);

    if (!dynamic && typeof onLoaded !== "function") {
      let bucket = instancedBuckets.get(dioramaId);
      if (!bucket) {
        bucket = { dioramaId, spots: [] };
        instancedBuckets.set(dioramaId, bucket);
      }
      bucket.spots.push({ x, y: wy, z, rotY, scale });
      return holder;
    }

    ctx.loadDioramaAsset(dioramaId, { scale, castShadow: true }).then((model) => {
      if (disposed || !model || !holder.parent) return;
      holder.add(model);
      if (typeof onLoaded === "function") onLoaded(model, holder);
    }).catch(() => {});
    return holder;
  };

  const addNightLampGlow = (x, y, z) => {
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd26a, transparent: true, opacity: 0.45, depthWrite: false })
    );
    glow.position.set(x, y, z);
    glow.visible = false;
    group.add(glow);
    nightGlowNodes.push(glow);
  };

  const placeTreasureChest = (id, label, x, y, z, coins = 35, word = "DISCOVERY") => {
    const chest = new THREE.Group();
    chest.position.set(x, y, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.56, 0.72), new THREE.MeshStandardMaterial({ color: 0x8f5126, roughness: 0.45 }));
    base.position.y = 0.28;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.24, 0.76), new THREE.MeshStandardMaterial({ color: 0xb86d32, roughness: 0.38 }));
    lid.position.y = 0.68;
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.80), new THREE.MeshStandardMaterial({ color: 0xffd24c, roughness: 0.25, metalness: 0.45 }));
    clasp.position.y = 0.55;
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.20, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe45c })
    );
    beacon.position.y = 1.32;
    chest.add(base, lid, clasp, beacon);
    group.add(chest);
    const entry = { id, opened: false, lid, beacon };
    treasureChests.push(entry);
    interactables.push({
      id: `chest_${id}`,
      position: new THREE.Vector3(x, y + 0.6, z),
      radius: 3.2,
      priority: 620,
      actionable: true,
      isEnabled: () => !entry.opened,
      getPrompt: () => `✨ 发现「${label}」· 按 <b>B</b> 开启宝箱`,
      onInteract: () => {
        if (entry.opened) return;
        entry.opened = true;
        lid.rotation.x = -0.9;
        lid.position.set(0, 0.86, -0.22);
        beacon.visible = false;
        S.money = (S.money || 0) + coins;
        events.emit("inventory");
        speakWord(word);
        showToast(`🎁 开启「${label}」！+${coins} 金币 · 词汇：${word}`, "gold");
      },
    });
  };

  // Soft rising cotton-ball chimney smoke puffs (iconic Link's Awakening cozy touch!)
  const puffGeo = new THREE.SphereGeometry(0.32, 10, 8);
  const puffMat = new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.9, transparent: true, opacity: 0.76 });
  const addChimneySmoke = (x, y, z, phaseOffset) => {
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(puffGeo, puffMat);
      m.position.set(x, y, z);
      group.add(m);
      chimneyPuffs.push({ mesh: m, bx: x, by: y, bz: z, phase: phaseOffset + k * 0.33 });
    }
  };

  // =========================================================================
  // 1. SOUTH TORONBO BEACH, COZY TIMBER PIER & BOBBING TOY SAILBOATS
  // =========================================================================
  // Walkable Timber Boardwalk Pier extending straight south into crystal turquoise water!
  placeToy("pier_boardwalk", 10.5, -47.5, { y: 1.55, rotY: 0, scale: 1.0 });
  walkableSurfaces.push({
    id: "diorama_main_pier",
    minX: 8.2,
    maxX: 12.8,
    minZ: -49.5,
    maxZ: -35.8,
    topY: 1.72,
    surfaceType: "pier",
  });

  // Two glossy bobbing Red-and-White Toy Sailboats right in the sunny harbor cove!
  const mooredBoats = [
    { x: 16.5, z: -38.5, rotY: -0.45, scale: 0.92, phase: 0.2 },
    { x: -14.5, z: -36.5, rotY: 0.58, scale: 0.86, phase: 1.9 },
  ];
  for (const mb of mooredBoats) {
    const holder = placeToy("toy_sailboat", mb.x, mb.z, { y: 0.08, rotY: mb.rotY, scale: mb.scale, dynamic: true });
    bobbingBoats.push({ node: holder, baseY: 0.08, phase: mb.phase });
  }

  // Harbor Master Departure Interactive Board right beside Pier
  interactables.push({
    id: "diorama_harbor_master",
    position: new THREE.Vector3(10.5, 2.0, -49.0),
    radius: 4.5,
    priority: 650,
    actionable: true,
    getPrompt: () => `⚓ 彩帆小港木栈码头 · 按 <b>B</b> 查看出海/渔获行情`,
    onInteract: () => showToast("⛵ 欢迎来到彩帆小港！木栈头可钓鱼，按 G 可下海潜水，上船随时出航！", "gold"),
  });

  // =========================================================================
  // 2. MINIATURE 4-STAGE SHIPYARD (`slipway_main_01`)
  // =========================================================================
  const slip1 = SHIPYARD_SLIPWAYS[0];
  const shipyardState = { stageIndex: 1, progressSec: 0, shipsLaunched: 0, pendingNpcOrders: [], launchListeners: [] };
  const launchingShipGroup = placeToy("toy_sailboat", slip1.keelStart.x, slip1.keelStart.z, {
    y: slip1.keelStart.y,
    rotY: 0.15,
    scale: 0.78,
    dynamic: true,
  });
  // Timber slipway beams
  const slipWoodMat = new THREE.MeshStandardMaterial({ color: 0x8f562e, roughness: 0.52 });
  for (const sx of [-1.4, 1.4]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.28, 13.5), slipWoodMat);
    beam.position.set(slip1.keelStart.x + sx, 1.15, -49.5);
    beam.rotation.x = 0.14;
    group.add(beam);
  }
  interactables.push({
    id: "diorama_shipyard_master",
    position: new THREE.Vector3(slip1.keelStart.x - 2.2, groundY(slip1.keelStart.x - 2.2, slip1.keelStart.z), slip1.keelStart.z),
    radius: 4.5,
    priority: 640,
    actionable: true,
    getPrompt: () => `🔨 木帆船坞（${SHIPYARD_STAGES[shipyardState.stageIndex].label}）· 按 <b>B</b> 推进造船`,
    onInteract: () => {
      shipyardState.stageIndex = (shipyardState.stageIndex + 1) % SHIPYARD_STAGES.length;
      shipyardState.progressSec = 0;
      showToast(`⛵ 造船进度：${SHIPYARD_STAGES[shipyardState.stageIndex].label}`, "gold");
    },
  });

  // =========================================================================
  // 3. MABE COBBLESTONE VILLAGE SQUARE, BUNTING ARCH, FISH FOUNTAIN & STALLS
  // =========================================================================
  // Pastel Bunting Arch welcoming right off the beach (DEAD CENTER ON FRAME 1!)
  placeToy("bunting_arch", 0, -58.5, { rotY: 0, scale: 1.0 });
  // Second Festive Bunting Arch on North Plaza Exit toward Castle!
  placeToy("bunting_arch", 0, -86.5, { rotY: 0, scale: 0.96 });

  // Striped Fish Stall & Fruit Stall framing the bustling village entrance!
  placeToy("market_stall_fish", -8.2, -62.5, { rotY: 0.34, scale: 0.96 });
  placeToy("market_stall_fruit", 8.2, -62.5, { rotY: -0.34, scale: 0.96 });
  colliders.push(
    makeLocalObb(-8.2, -62.5, 0.34, 2.0, 1.0, 1.5, 5.5, "stall_fish"),
    makeLocalObb(8.2, -62.5, -0.34, 2.0, 1.0, 1.5, 5.5, "stall_fruit")
  );

  const outerIslandDeliveries = { cat_island: null, apple_island: null, plant_island: null };
  interactables.push(
    {
      id: "diorama_fish_stall",
      position: new THREE.Vector3(-8.2, 2.6, -61.0),
      radius: 3.8,
      priority: 615,
      actionable: true,
      getPrompt: () => `🐟 鲜鱼小摊 · 按 <b>B</b> 查看今日鱼价与词汇特产`,
      onInteract: () => {
        speakWord("FISH MARKET");
        showToast("🐟 今日鲜鱼小摊热销中！把钓到的鱼带回集市可换金币与造物材料。", "gold");
      },
    },
    {
      id: "diorama_fruit_stall",
      position: new THREE.Vector3(8.2, 2.6, -61.0),
      radius: 3.8,
      priority: 615,
      actionable: true,
      getPrompt: () => `🍎 果蔬鲜花摊 · 按 <b>B</b> 听英语词汇并领果园小礼物`,
      onInteract: () => {
        speakWord("APPLE");
        showToast("🍎 刚从西坡果园摘下的红苹果！去西边苹果风车坡可以跟奶牛和小羊互动！", "gold");
      },
    }
  );

  // Gleaming Village Square Leaping Fish Fountain (HEART OF MABE VILLAGE!)
  const fy = groundY(0, -74);
  placeToy("village_fountain", 0, -74, { y: fy - 0.04, rotY: 0, scale: 1.0 });
  colliders.push(makeLocalCircle(0, -74, 2.8, fy - 0.5, fy + 4.5, "village_fountain"));

  // Cozy Park Benches & Warm Storybook Street Lamps ringing the cobblestone square!
  const benches = [
    { x: -5.2, z: -70.2, rotY: -0.62 },
    { x: 5.2,  z: -70.2, rotY: 0.62 },
    { x: -5.2, z: -77.8, rotY: -2.45 },
    { x: 5.2,  z: -77.8, rotY: 2.45 },
    { x: -5.5, z: -53.8, rotY: 0.12 },
    { x: 5.5,  z: -53.8, rotY: -0.12 },
  ];
  for (const bn of benches) placeToy("bench_toy", bn.x, bn.z, { rotY: bn.rotY, scale: 0.92 });

  const lamps = [
    { x: -4.2, z: -57.5, rotY: 0 },
    { x: 4.2,  z: -57.5, rotY: Math.PI },
    { x: -6.8, z: -69.0, rotY: 0.4 },
    { x: 6.8,  z: -69.0, rotY: Math.PI - 0.4 },
    { x: -6.8, z: -79.2, rotY: -0.4 },
    { x: 6.8,  z: -79.2, rotY: Math.PI + 0.4 },
    { x: 23.0, z: -74.0, rotY: 0 },
    { x: -24.5, z: -75.0, rotY: Math.PI },
  ];
  for (const lm of lamps) {
    const ly = groundY(lm.x, lm.z);
    placeToy("street_lamp_toy", lm.x, lm.z, { y: ly, rotY: lm.rotY, scale: 0.92 });
    addNightLampGlow(lm.x + Math.cos(lm.rotY) * 0.55, ly + 3.05, lm.z - Math.sin(lm.rotY) * 0.55);
  }

  // 8 CHUNKY GLOSSY PASTEL COTTAGES hugging Mabe Square & Terraced Garden Lanes!
  const cottages = [
    { id: "cottage_terracotta", x: -14.8, z: -69.5, rotY: 0.55,  s: 1.00, smoke: true },
    { id: "cottage_cobalt",     x: 14.8,  z: -69.5, rotY: -0.55, s: 1.00, smoke: true },
    { id: "cottage_mint",       x: -12.8, z: -82.5, rotY: 0.25,  s: 1.02, smoke: true },
    { id: "cottage_terracotta", x: 12.8,  z: -82.5, rotY: -0.25, s: 1.02, smoke: false },
    { id: "cottage_cobalt",     x: -23.5, z: -60.0, rotY: 0.42,  s: 0.94, smoke: false },
    { id: "cottage_mint",       x: 22.5,  z: -58.5, rotY: -0.48, s: 0.94, smoke: true },
    { id: "cottage_terracotta", x: -22.5, z: -93.5, rotY: 0.32,  s: 0.96, smoke: false },
    { id: "cottage_cobalt",     x: 21.0,  z: -94.0, rotY: -0.38, s: 0.96, smoke: false },
  ];
  const invisColliderMat = new THREE.MeshBasicMaterial({ visible: false });
  for (let i = 0; i < cottages.length; i++) {
    const c = cottages[i];
    const cy = groundY(c.x, c.z);
    const holder = placeToy(c.id, c.x, c.z, { y: cy - 0.05, rotY: c.rotY, scale: c.s });
    const hw = 3.15 * c.s;
    const hd = 2.55 * c.s;
    const bid = `diorama_cottage_${i}`;
    registeredBuildingIds.push(bid);
    buildingColliders.registerBuilding(holder, { id: bid, label: `童话小屋 ${i + 1}` });
    const colBox = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 5.0 * c.s, hd * 2), invisColliderMat);
    colBox.position.set(0, 2.5 * c.s, 0);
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
    colliders.push(makeLocalObb(c.x, c.z, c.rotY, hw, hd, cy - 0.5, cy + 5.2 * c.s, bid));
    walkableSurfaces.push({
      id: `roof_${i}`,
      ox: c.x,
      oz: c.z,
      rotY: c.rotY,
      halfW: hw + 0.4,
      halfD: hd + 0.4,
      topY: cy + 5.5 * c.s,
      surfaceType: "rooftop",
    });
    if (c.smoke) {
      addChimneySmoke(c.x - Math.cos(c.rotY) * 1.7, cy + 6.4 * c.s, c.z - Math.sin(c.rotY) * 1.7, i * 0.27);
    }
  }

  // Charming White Picket Fences lining the beachfront, cottage yards & orchard pasture!
  const fences = [
    // Beachfront Promenade Fence
    { x: -12.5, z: -55.2, rotY: 0.08 }, { x: -16.0, z: -55.8, rotY: 0.14 },
    { x: -19.5, z: -56.8, rotY: 0.22 }, { x: 14.5, z: -53.8, rotY: -0.14 },
    { x: 18.0, z: -54.8, rotY: -0.22 },
    // West Orchard Pasture Fence
    { x: -27.5, z: -83.5, rotY: Math.PI * 0.5 }, { x: -27.5, z: -87.0, rotY: Math.PI * 0.5 },
    { x: -27.5, z: -90.5, rotY: Math.PI * 0.5 }, { x: -31.0, z: -93.8, rotY: 0 },
    { x: -34.5, z: -93.8, rotY: 0 }, { x: -38.0, z: -93.8, rotY: 0 },
    { x: -41.5, z: -93.8, rotY: 0 },
    // North Castle Terrace Garden Fence
    { x: -10.5, z: -105.0, rotY: 0.12 }, { x: 10.5, z: -105.0, rotY: -0.12 },
  ];
  for (const fn of fences) placeToy("fence_picket", fn.x, fn.z, { rotY: fn.rotY, scale: 0.96 });

  // =========================================================================
  // 4. WEST TERRACED APPLE ORCHARD, SPINNING TOY WINDMILL & ENGLISH 3D DICTIONARY
  // =========================================================================
  let windmillBladesNode = null;
  const wy = groundY(-36, -80);
  placeToy("toy_windmill", -36, -80, {
    y: wy - 0.12,
    rotY: 0.36,
    scale: 1.05,
    dynamic: true,
    onLoaded: (model) => {
      windmillBladesNode = model.getObjectByName("WindmillBlades") || null;
    },
  });
  colliders.push(makeLocalCircle(-36, -80, 3.2, wy - 0.5, wy + 10.0, "toy_windmill"));
  interactables.push({
    id: "diorama_windmill_jump",
    position: new THREE.Vector3(-34.2, wy + 1.0, -76.5),
    radius: 4.2,
    priority: 625,
    actionable: true,
    getPrompt: () => `🌬️ 玩具大风车 · 按 <b>B</b> 乘风车跃上展望台`,
    onInteract: () => {
      speakWord("WINDMILL");
      events.emit("continent:teleportPlayer", { x: -34.0, y: wy + 7.2, z: -78.2, yaw: 0 });
      showToast("🌬️ 乘着风车飞上果园最高处！", "gold");
    },
  });

  // 8 English 3D Dictionary Interactive Spots across the Orchard & Bakery!
  for (const dw of DICTIONARY_WORDS) {
    const dy = groundY(dw.x, dw.z);
    const sp = createTextBadgeSprite(dw.word, dw.zh, "rgba(24, 52, 42, 0.86)", "#fde047");
    if (sp) {
      sp.position.set(dw.x, dy + 2.6, dw.z);
      group.add(sp);
    }
    interactables.push({
      id: `dict_${dw.word}`,
      position: new THREE.Vector3(dw.x, dy + 0.8, dw.z),
      radius: 3.6,
      priority: 590,
      actionable: true,
      getPrompt: () => `📖 立体词典 <b>${dw.word}</b> (${dw.zh}) · 按 <b>B</b> 朗读学习`,
      onInteract: () => {
        speakWord(dw.word);
        showToast(`📖 ${dw.word} (${dw.zh}) — ${dw.tip}`, "gold");
      },
    });
  }

  // Animated CC0 Cows & Sheep wandering happily inside the Apple Orchard Pasture!
  const spawnPastoralAnimal = (assetId, homeX, homeZ, kind) => {
    const holder = new THREE.Group();
    holder.position.set(homeX, groundY(homeX, homeZ), homeZ);
    group.add(holder);
    ctx.loadAsset(assetId, { preservePivot: true, scale: 0.92, castShadow: true }).then((model) => {
      if (disposed || !model || !holder.parent) return;
      holder.add(model);
      const clips = model.userData?.animations || [];
      let mixer = null, actions = {};
      if (clips.length) {
        mixer = new THREE.AnimationMixer(model);
        for (const c of clips) {
          const nm = String(c.name || "").toLowerCase();
          if (nm.includes("idle") && !actions.idle) actions.idle = mixer.clipAction(c);
          else if ((nm.includes("walk") || nm.includes("gallop")) && !actions.walk) actions.walk = mixer.clipAction(c);
        }
        (actions.idle || mixer.clipAction(clips[0])).play();
        animatedMixers.push(mixer);
      }
      animatedAnimals.push({
        holder, kind, homeX, homeZ,
        targetX: homeX, targetZ: homeZ,
        wanderT: 1.5 + Math.random() * 3.0,
        actions, activeAction: "idle",
      });
    }).catch(() => {});
  };
  spawnPastoralAnimal("characters/animal_cow", -31.5, -75.0, "cow");
  spawnPastoralAnimal("characters/animal_cow", -34.5, -88.0, "cow");
  spawnPastoralAnimal("characters/animal_sheep", -39.5, -74.0, "sheep");
  spawnPastoralAnimal("characters/animal_sheep", -37.5, -85.5, "sheep");
  spawnPastoralAnimal("characters/animal_sheep", -41.5, -83.0, "sheep");

  // =========================================================================
  // 5. EAST EMERALD BROOK, CHUNKY ARCHED STONE BRIDGE & WATERFALL TREASURE
  // =========================================================================
  const by = groundY(29, -76);
  placeToy("stone_arch_bridge", 29, -76, { y: by + 0.45, rotY: 0.05, scale: 1.0 });
  walkableSurfaces.push({
    id: "diorama_stone_bridge",
    ox: 29,
    oz: -76,
    rotY: 0.05,
    halfW: 5.0,
    halfD: 2.1,
    getTopY: (wx) => {
      const u = clamp((wx - 29) / 4.8, -1, 1);
      return by + 0.85 + Math.cos(u * Math.PI * 0.5) * 1.25;
    },
    surfaceType: "bridge",
  });
  placeTreasureChest("waterfall_grotto", "翡翠瀑布宝箱", 33.2, groundY(33.2, -96.5), -96.5, 65, "WATERFALL");
  placeTreasureChest("orchard_basket", "苹果果园秘宝", -42.5, groundY(-42.5, -75.5), -75.5, 50, "ORCHARD");

  // =========================================================================
  // 6. SOUTHEAST BLUFF CANDY-STRIPED LIGHTHOUSE (Dusk/Night Rotating Beam!)
  // =========================================================================
  const lhy = groundY(42, -58);
  placeToy("candy_lighthouse", 42, -58, { y: lhy - 0.15, rotY: -0.35, scale: 1.0 });
  colliders.push(makeLocalCircle(42, -58, 3.1, lhy - 0.5, lhy + 15.0, "candy_lighthouse"));

  const beaconPivot = new THREE.Group();
  beaconPivot.position.set(42, lhy + 11.4, -58);
  beaconPivot.visible = false;
  const beamGeo = new THREE.ConeGeometry(4.2, 28, 12, 1, true);
  beamGeo.translate(0, -14, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe488, transparent: true, opacity: 0.18,
    side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const bA = new THREE.Mesh(beamGeo, beamMat);
  const bB = new THREE.Mesh(beamGeo, beamMat);
  bB.rotation.y = Math.PI;
  beaconPivot.add(bA, bB);
  group.add(beaconPivot);

  interactables.push({
    id: "diorama_lighthouse",
    position: new THREE.Vector3(39.2, lhy + 0.8, -56.0),
    radius: 4.5,
    priority: 635,
    actionable: true,
    getPrompt: () => `🗼 糖果悬崖灯塔 · 按 <b>B</b> 眺望海图（东崖可跳海游泳）`,
    onInteract: () => {
      speakWord("LIGHTHOUSE");
      showToast("🗼 糖果灯塔点亮海图！向南面海边跃下即可直接畅游或按 G 潜水！", "gold");
    },
  });

  // =========================================================================
  // 7. NORTH HILLTOP MINIATURE STORYBOOK CASTLE & ANCIENT SEA LORE
  // =========================================================================
  const casY = groundY(0, -114);
  placeToy("town_clocktower_castle", 0, -114, { y: casY - 0.18, rotY: 0, scale: 1.08 });
  colliders.push(makeLocalObb(0, -114, 0, 5.4, 4.4, casY - 0.5, casY + 14.0, "storybook_castle"));

  for (const lore of CASTLE_LORE) {
    const ly = groundY(lore.x, lore.z);
    const sp = createTextBadgeSprite(`🏛️ ${lore.title}`, lore.words[0], "rgba(38, 28, 62, 0.86)", "#fde047");
    if (sp) { sp.position.set(lore.x, ly + 2.4, lore.z); group.add(sp); }
    interactables.push({
      id: lore.id,
      position: new THREE.Vector3(lore.x, ly + 0.8, lore.z),
      radius: 3.8,
      priority: 630,
      actionable: true,
      getPrompt: () => `🏛️ ${lore.title} · 按 <b>B</b> 阅读古航海铭文`,
      onInteract: () => {
        speakWord(lore.words.join(" "));
        showToast(`📜 ${lore.title}：${lore.body}`, "gold");
      },
    });
  }

  // =========================================================================
  // 8. FUN MODES: MOUNTAIN SKATEBOARDING (`B`/`V`) & STREAM RAFTING (`B`)
  // =========================================================================
  const skateCurve = new THREE.CatmullRomCurve3(MOUNTAIN_SKATE_ROAD.points.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
  const streamCurve = new THREE.CatmullRomCurve3(MOUNTAIN_STREAM_PATH.points.map((p) => new THREE.Vector3(p.x, p.waterY, p.z)));

  const boardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.12, 1.85),
    new THREE.MeshStandardMaterial({ color: 0xff5964, roughness: 0.25 })
  );
  boardMesh.visible = false;
  group.add(boardMesh);

  const raftMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.24, 2.35),
    new THREE.MeshStandardMaterial({ color: 0xb8763e, roughness: 0.48 })
  );
  raftMesh.visible = false;
  group.add(raftMesh);

  const funState = { mode: "none", x: 0, y: 2, z: -54, yaw: 0, speed: 0, jumpY: 0, jumpVel: 0, streamT: 0, keys: { left: false, right: false, boost: false } };

  const startSkate = (sx, sz) => {
    funState.mode = "skate";
    funState.x = sx;
    funState.z = sz;
    funState.y = groundY(sx, sz);
    funState.yaw = Math.PI;
    funState.speed = 9.5;
    funState.jumpY = 0;
    funState.jumpVel = 0;
    boardMesh.visible = true;
    raftMesh.visible = false;
    showToast("🛹 山地滑板出发！A/D 压弯、空格腾空、按 V 随时下板！", "gold");
  };

  const startRaft = () => {
    const p0 = streamCurve.getPoint(0.02);
    funState.mode = "raft";
    funState.streamT = 0.02;
    funState.x = p0.x;
    funState.y = p0.y;
    funState.z = p0.z;
    funState.speed = 0.085;
    raftMesh.visible = true;
    boardMesh.visible = false;
    showToast("🛶 翡翠溪谷漂流启航！顺流穿拱桥冲入彩帆小港！", "gold");
  };

  const stopFunMode = (msg) => {
    funState.mode = "none";
    boardMesh.visible = false;
    raftMesh.visible = false;
    if (msg) showToast(msg, "gold");
  };

  interactables.push(
    {
      id: "diorama_skate_top",
      position: new THREE.Vector3(0, groundY(0, -104) + 0.8, -104),
      radius: 4.2,
      priority: 645,
      actionable: true,
      getPrompt: () => `🛹 山地滑板点 · 按 <b>B</b>（或随时按 <b>V</b>）顺石板大道滑向沙滩！`,
      onInteract: () => startSkate(0, -104),
    },
    {
      id: "diorama_raft_start",
      position: new THREE.Vector3(29, groundY(29, -97) + 0.8, -97),
      radius: 4.5,
      priority: 645,
      actionable: true,
      getPrompt: () => `🛶 瀑布碧潭漂流 · 按 <b>B</b> 乘木筏穿石拱桥冲入大海！`,
      onInteract: () => startRaft(),
    }
  );

  // Flush ALL static repeated Diorama GLBs into clean GPU InstancedMesh batches (~25 draw calls total!)
  const CAST_SHADOW_TOY_RE = /(cottage|stall|fountain|castle|bridge|lighthouse|pier|bunting|lamp|fence)/i;
  for (const bucket of instancedBuckets.values()) {
    const { dioramaId, spots } = bucket;
    if (!spots.length) continue;
    const castShadow = CAST_SHADOW_TOY_RE.test(dioramaId);
    ctx.loadDioramaAsset(dioramaId, { castShadow }).then((tpl) => {
      if (disposed || !tpl || !group.parent) return;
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
          splitQuadrants: spots.length >= 10,
        });
        createdInstancedMeshes.push(...created);
      }
    }).catch(() => {});
  }

  const onKeyDown = (e) => {
    if (isEditableInput(e.target)) return;
    if (e.code === "KeyV") {
      if (funState.mode !== "none") stopFunMode("已下板/离筏，恢复自由漫步！");
      else if (machine.phase === Phase.IDLE && S.avatarPos) startSkate(S.avatarPos.x || 0, S.avatarPos.z || -54);
    }
    if (e.code === "KeyA" || e.code === "ArrowLeft") funState.keys.left = true;
    if (e.code === "KeyD" || e.code === "ArrowRight") funState.keys.right = true;
    if (e.code === "KeyW" || e.code === "ArrowUp") funState.keys.boost = true;
    if (e.code === "Space" && funState.mode === "skate" && funState.jumpY <= 0.05) funState.jumpVel = 8.4;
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
  // 9. PER-FRAME LIVING DIORAMA ANIMATION LOOP
  // =========================================================================
  let animT = 0;

  function update(dt, frameContext = {}) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.06);
    animT += safeDt;

    // 1) Dusk/Night Warm Lantern Glows & Candy Lighthouse Beam
    const hour = Number.isFinite(S.timeHour) ? S.timeHour : 10;
    const isNightOrDusk = hour >= 17.6 || hour <= 6.2;
    for (let i = 0; i < nightGlowNodes.length; i++) nightGlowNodes[i].visible = isNightOrDusk;
    beaconPivot.visible = isNightOrDusk;
    if (isNightOrDusk) beaconPivot.rotation.y += safeDt * 0.65;

    // 2) Bobbing Glossy Toy Sailboats
    for (let i = 0; i < bobbingBoats.length; i++) {
      const b = bobbingBoats[i];
      b.node.position.y = b.baseY + Math.sin(animT * 1.85 + b.phase) * 0.14;
      b.node.rotation.z = Math.sin(animT * 1.25 + b.phase) * 0.04;
    }

    // 3) Spinning Toy Windmill Sails (Blender Z-forward -> glTF +Z axis!)
    if (windmillBladesNode) {
      windmillBladesNode.rotation.z -= safeDt * 1.05;
    }

    // 4) Cozy Rising Cotton Chimney Smoke Puffs
    for (let i = 0; i < chimneyPuffs.length; i++) {
      const p = chimneyPuffs[i];
      const cyc = (animT * 0.34 + p.phase) % 1.0;
      p.mesh.position.set(p.bx + Math.sin(cyc * 5.0 + i) * 0.35 + cyc * 0.65, p.by + cyc * 2.6, p.bz - cyc * 0.35);
      const sc = Math.sin(cyc * Math.PI) * 1.35 + 0.12;
      p.mesh.scale.setScalar(sc);
    }

    // 5) Floating Treasure Chest Gems
    for (let i = 0; i < treasureChests.length; i++) {
      const ch = treasureChests[i];
      if (!ch.opened && ch.beacon) {
        ch.beacon.rotation.y += safeDt * 2.2;
        ch.beacon.position.y = 1.32 + Math.sin(animT * 3.0 + i) * 0.12;
      }
    }

    // 6) 4-Stage Miniature Shipyard State Machine
    const curStage = SHIPYARD_STAGES[shipyardState.stageIndex];
    shipyardState.progressSec += safeDt;
    if (shipyardState.stageIndex === 3) {
      const frac = clamp(shipyardState.progressSec / curStage.durationSec, 0, 1);
      launchingShipGroup.visible = true;
      launchingShipGroup.position.set(
        lerp(slip1.keelStart.x, slip1.launchTarget.x, frac),
        lerp(slip1.keelStart.y, 0.12, frac * frac * (3 - 2 * frac)),
        lerp(slip1.keelStart.z, slip1.launchTarget.z, frac)
      );
    } else {
      launchingShipGroup.visible = shipyardState.stageIndex >= 1;
      launchingShipGroup.position.set(slip1.keelStart.x, slip1.keelStart.y, slip1.keelStart.z);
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

    // 7) Animated Cows & Sheep in the Apple Orchard Pasture
    for (let i = 0; i < animatedMixers.length; i++) animatedMixers[i].update(safeDt);
    const pPos = frameContext.playerPos || null;
    for (let i = 0; i < animatedAnimals.length; i++) {
      const a = animatedAnimals[i];
      a.wanderT -= safeDt;
      if (a.kind === "sheep" && pPos && Math.hypot(pPos.x - a.holder.position.x, pPos.z - a.holder.position.z) < 4.5) {
        const dx = a.holder.position.x - pPos.x;
        const dz = a.holder.position.z - pPos.z;
        const l = Math.hypot(dx, dz) || 1;
        a.targetX = clamp(a.homeX + (dx / l) * 4.0, -43, -29);
        a.targetZ = clamp(a.homeZ + (dz / l) * 4.0, -91, -71);
        a.wanderT = 1.6;
      } else if (a.wanderT <= 0) {
        a.targetX = a.homeX + (Math.random() - 0.5) * 6.5;
        a.targetZ = a.homeZ + (Math.random() - 0.5) * 6.5;
        a.wanderT = 3.2 + Math.random() * 4.0;
      }
      const dx = a.targetX - a.holder.position.x;
      const dz = a.targetZ - a.holder.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.3) {
        const spd = a.kind === "sheep" ? 1.85 : 1.15;
        a.holder.position.x += (dx / dist) * spd * safeDt;
        a.holder.position.z += (dz / dist) * spd * safeDt;
        a.holder.position.y = groundY(a.holder.position.x, a.holder.position.z);
        a.holder.rotation.y = Math.atan2(dx, dz);
        if (a.activeAction !== "walk" && a.actions.walk) {
          a.actions.idle?.fadeOut(0.2);
          a.actions.walk.reset().fadeIn(0.2).play();
          a.activeAction = "walk";
        }
      } else if (a.activeAction !== "idle" && a.actions.idle) {
        a.actions.walk?.fadeOut(0.25);
        a.actions.idle.reset().fadeIn(0.25).play();
        a.activeAction = "idle";
      }
    }

    // 8) Mountain Skateboarding & Stream Rafting Physics
    if (funState.mode === "skate") {
      const steer = (funState.keys.left ? 1 : 0) - (funState.keys.right ? 1 : 0);
      funState.yaw += steer * 2.4 * safeDt;
      const spd = funState.keys.boost ? 14.5 : 10.5;
      funState.speed = lerp(funState.speed, spd, 3.0 * safeDt);
      funState.x += Math.sin(funState.yaw) * funState.speed * safeDt;
      funState.z += Math.cos(funState.yaw) * funState.speed * safeDt;
      const gy = groundY(funState.x, funState.z);
      if (gy < 0.45) {
        stopFunMode("🌊 滑入玩具湾海滩，稳稳落地！");
      } else {
        if (funState.jumpY > 0 || funState.jumpVel > 0) {
          funState.jumpY += funState.jumpVel * safeDt;
          funState.jumpVel -= 18.0 * safeDt;
          if (funState.jumpY <= 0) { funState.jumpY = 0; funState.jumpVel = 0; }
        }
        funState.y = gy + funState.jumpY;
        boardMesh.position.set(funState.x, funState.y + 0.08, funState.z);
        boardMesh.rotation.y = funState.yaw;
        events.emit("continent:teleportPlayer", { x: funState.x, y: funState.y + 0.14, z: funState.z, yaw: funState.yaw });
      }
    } else if (funState.mode === "raft") {
      funState.streamT += funState.speed * safeDt;
      if (funState.streamT >= 0.98) {
        stopFunMode("🌊 漂流冲出翡翠溪口，直接滑入彩帆小港！");
      } else {
        const pt = streamCurve.getPoint(funState.streamT);
        const tan = streamCurve.getTangent(funState.streamT);
        funState.x = pt.x;
        funState.y = pt.y;
        funState.z = pt.z;
        funState.yaw = Math.atan2(tan.x, tan.z);
        raftMesh.position.set(pt.x, pt.y + 0.14, pt.z);
        raftMesh.rotation.y = funState.yaw;
        events.emit("continent:teleportPlayer", { x: pt.x, y: pt.y + 0.28, z: pt.z, yaw: funState.yaw });
      }
    }
  }

  function dispose() {
    disposed = true;
    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    }
    for (const id of registeredBuildingIds) buildingColliders.unregisterBuilding?.(id);
    for (const im of createdInstancedMeshes) {
      if (im.parent) im.parent.remove(im);
      im.dispose?.();
    }
    puffGeo.dispose();
    puffMat.dispose();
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

registerContinentModule("continentConceptWorld", createContinentConceptWorld);
