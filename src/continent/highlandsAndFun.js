// 《疯狂捉英鱼 / Crazy EngFish》Central Continent V2 — Wave 2C · Batch 4
// Highlands, Pastoral English 3D Dictionary, Windmill Blade Jump, Forest Stream Valley,
// Mountaintop Ancient Citadel, Cliffside Lighthouse & Mountain Skateboarding / Stream Rafting.
//
// Zero-conflict continent module:
// - Registered cleanly via `registerContinentModule("highlandsAndFun", createHighlandsAndFun)`.
// - 100% Wave 1B commercial-free CC0 Meshopt+WebP GLBs loaded via `ctx.loadAsset(...)`.
// - Strictly read-only consumer of `centralContinentLayout.js`, `sampleHeight`, `sampleStreamAt`.
// - Node-headless safe (guards all `window`/`document` access for `test:boot` & static gates).

import * as THREE from "three";
import {
  CONTINENT_DISTRICT_BY_ID,
  MOUNTAIN_SKATE_ROAD,
  MOUNTAIN_STREAM_PATH,
} from "../data/centralContinentLayout.js";
import { registerContinentModule } from "./continentHub.js";
import { S, events, machine, Phase } from "../state/gameState.js";
import { saveGame } from "../state/saveLoad.js";
import { audio } from "../audio/audioManager.js";
import { PlayerController } from "../player/playerController.js";
import { buildingColliders, BuildingPartType } from "../systems/buildingColliderRegistry.js";
import { isEditableInput } from "../systems/interactionRouter.js";
import { registerLighthouse } from "../systems/chartFog.js";
import { clamp, lerp } from "../utils/utils.js";

// =========================================================================
// 1. DETERMINISTIC LAYOUT TABLES & VOCABULARY / LORE / FUN-MODE SPECS
// =========================================================================

const D_FARM = CONTINENT_DISTRICT_BY_ID.pastoral_farmland;
const D_WINDMILL = CONTINENT_DISTRICT_BY_ID.windmill_workshop;
const D_VALLEY = CONTINENT_DISTRICT_BY_ID.forest_valley;
const D_CASTLE = CONTINENT_DISTRICT_BY_ID.mountaintop_castle;
const D_LIGHTHOUSE = CONTINENT_DISTRICT_BY_ID.cliff_lighthouse;

/** Eight core pastoral English 3D dictionary exhibits (no forced farming check-ins!). */
export const HIGHLANDS_DICTIONARY_WORDS = Object.freeze([
  Object.freeze({
    word: "SEED",
    ipa: "/siːd/",
    zh: "种子",
    tip: "金黄麦种袋：轻撒田埂就能见证发芽，无需强制签到收菜。",
    x: -418,
    z: -626,
    badgeColor: "#d97706",
    actionLabel: "观察麦种 · 学习 SEED",
  }),
  Object.freeze({
    word: "WHEAT",
    ipa: "/wiːt/",
    zh: "小麦",
    tip: "金色麦捆：阳光晒熟的地中海麦穗，也是喂牛羊与磨面粉的原料！",
    x: -446,
    z: -634,
    badgeColor: "#ca8a04",
    actionLabel: "抱起麦穗 · 学习 WHEAT",
  }),
  Object.freeze({
    word: "COW",
    ipa: "/kaʊ/",
    zh: "奶牛",
    tip: "牧场花斑奶牛：按 B 递上一把青草或麦穗，看它开心蹦跳！",
    x: -454,
    z: -598,
    badgeColor: "#0284c7",
    actionLabel: "喂草互动 · 学习 COW",
  }),
  Object.freeze({
    word: "SHEEP",
    ipa: "/ʃiːp/",
    zh: "绵羊",
    tip: "蓬松绵羊群：跑近会欢快躲闪追逐，按 B 轻抚喂食学单词！",
    x: -412,
    z: -592,
    badgeColor: "#16a34a",
    actionLabel: "追羊轻抚 · 学习 SHEEP",
  }),
  Object.freeze({
    word: "FENCE",
    ipa: "/fens/",
    zh: "栅栏",
    tip: "牧场橡木栅栏：围出安全开阔的草坡牧场，留有自由敞开的木门。",
    x: -432,
    z: -572,
    badgeColor: "#92400e",
    actionLabel: "查看木栏 · 学习 FENCE",
  }),
  Object.freeze({
    word: "CART",
    ipa: "/kɑːrt/",
    zh: "手推车",
    tip: "双轮木质农车：装满金黄麦捆，沿着山路运往西边风车工坊。",
    x: -482,
    z: -598,
    badgeColor: "#b45309",
    actionLabel: "推一推农车 · 学习 CART",
  }),
  Object.freeze({
    word: "MILL",
    ipa: "/mɪl/",
    zh: "风车磨坊",
    tip: "海风旋转磨坊：借地中海季风转动巨型风帆，还能踩叶片跃向云端高台！",
    x: -678,
    z: -448,
    badgeColor: "#2563eb",
    actionLabel: "聆听风车 · 学习 MILL",
  }),
  Object.freeze({
    word: "BREAD",
    ipa: "/bred/",
    zh: "面包",
    tip: "热腾腾窑烤麦包：用风车新磨麦粉现烤出炉，麦香飘满田园！",
    x: -424,
    z: -650,
    badgeColor: "#dc2626",
    actionLabel: "品尝热麦包 · 学习 BREAD",
  }),
]);

/** Peaceful maritime lore exhibits atop Mountaintop Ancient Citadel (zero war/politics). */
export const HIGHLANDS_CASTLE_LORE = Object.freeze([
  Object.freeze({
    id: "castle_ancient_chart",
    title: "古海图石台壁画",
    enWords: ["COMPASS", "VOYAGE", "HORIZON"],
    x: -40,
    z: -1122,
    body: "千年前海岛先民刻下的群岛洋流图：记录着中央大陆四季信风与外海群岛的温柔航路。",
    speakText: "Compass. Voyage. Horizon.",
  }),
  Object.freeze({
    id: "castle_sea_monster_relief",
    title: "深海巨兽守护浮雕",
    enWords: ["LEVIATHAN", "TIDE", "LEGEND"],
    x: -40,
    z: -1154,
    body: "古老石雕描绘着与渔民共舞的巨型海怪传说——只要学会海洋的语言，风浪与巨兽都会化作旅途伙伴。",
    speakText: "Leviathan. Tide. Legend.",
  }),
  Object.freeze({
    id: "castle_lost_words_east",
    title: "失传航海词汇石碑 · 东",
    enWords: ["ARCHIPELAGO", "CURRENT", "BEACON"],
    x: -8,
    z: -1118,
    body: "失传词汇破译：ARCHIPELAGO（群岛）· CURRENT（洋流）· BEACON（灯塔信标）。",
    speakText: "Archipelago. Current. Beacon.",
  }),
  Object.freeze({
    id: "castle_lost_words_west",
    title: "失传航海词汇石碑 · 西",
    enWords: ["HARBOR", "ODYSSEY", "STARLIGHT"],
    x: -72,
    z: -1118,
    body: "失传词汇破译：HARBOR（港湾）· ODYSSEY（漫长航海旅途）· STARLIGHT（星光引航）。",
    speakText: "Harbor. Odyssey. Starlight.",
  }),
]);

/** Mountain Skateboard rack stations & downhill ramp gates along MOUNTAIN_SKATE_ROAD. */
export const HIGHLANDS_SKATE_STATIONS = Object.freeze([
  Object.freeze({ id: "skate_summit", name: "山顶古堡滑板出发台", x: -46, z: -1052, yaw: 2.02, kind: "rack" }),
  Object.freeze({ id: "skate_farmland", name: "牧场盘山滑板中继站", x: -576, z: -708, yaw: 2.94, kind: "rack" }),
  Object.freeze({ id: "skate_windmill", name: "风车垭口滑板架", x: -618, z: -542, yaw: -2.42, kind: "rack" }),
  Object.freeze({ id: "skate_beach_finish", name: "阳光大沙滩滑板终点门", x: -225, z: -48, yaw: Math.PI, kind: "finish" }),
]);

/** Stream Rafting launch docks along MOUNTAIN_STREAM_PATH. */
export const HIGHLANDS_RAFT_DOCKS = Object.freeze([
  Object.freeze({
    id: "raft_headwaters",
    name: "山溪源头漂流码头（全程 1.3km）",
    dockX: 79,
    dockZ: -1028,
    launchX: 90,
    launchZ: -1023,
  }),
  Object.freeze({
    id: "raft_emerald_pool",
    name: "翠谷碧潭中段漂流站（高速激流段）",
    dockX: 393,
    dockZ: -615,
    launchX: 405,
    launchZ: -613,
  }),
]);

/** Freshwater fishing spots inside Forest Valley. */
const FRESHWATER_SPOTS = Object.freeze([
  Object.freeze({ id: "fw_emerald_pool", name: "翠谷碧潭淡水钓点", x: 390, z: -626, waterX: 405, waterZ: -615 }),
  Object.freeze({ id: "fw_bridge_bend", name: "林桥弯道淡水钓点", x: 332, z: -496, waterX: 345, waterZ: -495 }),
]);

const FRESHWATER_SPECIES = Object.freeze([
  Object.freeze({ id: "trout", en: "TROUT", zh: "翠谷虹鳟", gold: 52, xp: 24, cm: [28, 46] }),
  Object.freeze({ id: "salmon", en: "SALMON", zh: "山溪银鲑", gold: 68, xp: 30, cm: [42, 68] }),
  Object.freeze({ id: "carp", en: "CARP", zh: "溪潭黄金鲤", gold: 58, xp: 26, cm: [34, 58] }),
  Object.freeze({ id: "sweetfish", en: "SWEETFISH", zh: "清流香鱼", gold: 46, xp: 22, cm: [18, 29] }),
]);

/** Hidden treasure chests (3 in Forest Valley + 1 atop Windmill Blade Jump high platform). */
const HIDDEN_CHEST_SPECS = Object.freeze([
  Object.freeze({
    id: "chest_windmill_sky",
    name: "风车云端秘宝箱",
    x: -682.2,
    z: -456.6,
    overrideY: 60.2,
    gold: 220,
    xp: 80,
    materials: { wood: 4, rope: 3, part: 2 },
    hint: "踩着风车叶片一跃登顶才能触碰的云端宝藏！",
  }),
  Object.freeze({
    id: "chest_cascade_nook",
    name: "飞瀑青苔秘宝箱",
    x: 158,
    z: -948,
    gold: 130,
    xp: 48,
    materials: { wood: 3, stone: 3 },
    hint: "藏在山溪上游飞瀑岩壁后的旅人宝箱。",
  }),
  Object.freeze({
    id: "chest_emerald_clearing",
    name: "翡翠林间花海宝箱",
    x: 432,
    z: -626,
    gold: 145,
    xp: 54,
    materials: { wood: 2, rope: 2, iron: 1 },
    hint: "静静躺在翠谷野花丛与海崖巨石之间。",
  }),
  Object.freeze({
    id: "chest_cypress_bend",
    name: "双柏溪湾隐秘宝箱",
    x: 386,
    z: -372,
    gold: 160,
    xp: 60,
    materials: { rope: 3, iron: 2, stone: 2 },
    hint: "藏在下游急流弯道的双柏树荫下。",
  }),
]);

// =========================================================================
// 2. DETERMINISTIC PRNG, SPLINE HELPERS & PERSISTENCE
// =========================================================================

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ensureHighlandsState() {
  if (!S.englishLearning || typeof S.englishLearning !== "object") {
    S.englishLearning = { seenJokes: [], favoriteJokes: [], revealedJokes: [], treasures: {}, dugSpots: {}, totalStudied: 0 };
  }
  if (!S.englishLearning.highlandsV2 || typeof S.englishLearning.highlandsV2 !== "object") {
    S.englishLearning.highlandsV2 = {
      learnedWords: [],
      openedChests: [],
      readLore: [],
      freshwaterCatches: 0,
      skateBestKmh: 0,
      skateBestCombo: 0,
      skateRuns: 0,
      raftBestKmh: 0,
      raftRuns: 0,
      lighthouseLit: false,
      cliffDives: 0,
      cowsFed: 0,
      sheepHerded: 0,
    };
  }
  return S.englishLearning.highlandsV2;
}

function grantReward({ gold = 0, xp = 0, materials = null, toast = "", kind = "gold", sound = "buy" }) {
  if (gold > 0 && S.profile) {
    S.profile.money = (S.profile.money || 0) + gold;
    if (S.stats) S.stats.earned = (S.stats.earned || 0) + gold;
    events.emit("money", S.profile.money);
  }
  if (xp > 0 && S.profile) {
    S.profile.xp = (S.profile.xp || 0) + xp;
    events.emit("xp", S.profile.xp);
  }
  if (materials && S.materials) {
    for (const [k, v] of Object.entries(materials)) {
      if (v > 0) S.materials[k] = (S.materials[k] || 0) + v;
    }
    events.emit("materials", S.materials);
  }
  if (sound) {
    try {
      audio.init();
      audio.play(sound);
    } catch {}
  }
  if (toast) {
    events.emit("toast", { msg: toast, kind });
  }
  try {
    saveGame();
  } catch {}
}

/** Build a smooth sampled polyline with cumulative arc lengths & downhill tangents. */
function compileHighlandsPath(points, sampleCount = 120) {
  const ctrl = points.map((p) => new THREE.Vector3(p.x, p.y ?? p.waterY ?? 0, p.z));
  const curve = new THREE.CatmullRomCurve3(ctrl, false, "centripetal", 0.5);
  const samples = [];
  let accum = 0;
  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const fIdx = t * (points.length - 1);
    const i0 = Math.min(points.length - 1, Math.floor(fIdx));
    const i1 = Math.min(points.length - 1, i0 + 1);
    const frac = fIdx - i0;
    const width = lerp(points[i0].width ?? 11.5, points[i1].width ?? 11.5, frac);
    if (i > 0) {
      accum += Math.hypot(pt.x - samples[i - 1].x, pt.z - samples[i - 1].z);
    }
    const hLen = Math.hypot(tan.x, tan.z) || 1;
    samples.push({
      t,
      distAlong: accum,
      x: pt.x,
      y: pt.y,
      z: pt.z,
      tx: tan.x / hLen,
      tz: tan.z / hLen,
      slopeDown: -tan.y / hLen,
      width,
    });
  }
  return { samples, totalLen: accum };
}

function nearestOnPath(compiled, wx, wz) {
  let best = compiled.samples[0];
  let bestD2 = Infinity;
  let bestIdx = 0;
  const arr = compiled.samples;
  for (let i = 0; i < arr.length; i++) {
    const s = arr[i];
    const d2 = (wx - s.x) * (wx - s.x) + (wz - s.z) * (wz - s.z);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = s;
      bestIdx = i;
    }
  }
  return { sample: best, idx: bestIdx, dist: Math.sqrt(bestD2) };
}

// =========================================================================
// 3. PROCEDURAL CANVAS PLAQUES, MURALS & COMPACT INTERACTIVE PROPS
// =========================================================================

function createWordPlaqueSprite({ word, ipa, zh, badgeColor = "#2563eb", learned = false }) {
  if (typeof document === "undefined") {
    const dummy = new THREE.Group();
    dummy.userData.updateLearned = () => {};
    return dummy;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 200;
  const c = canvas.getContext("2d");

  const redraw = (isLearned) => {
    c.clearRect(0, 0, canvas.width, canvas.height);
    // Warm parchment glass pill with crisp border
    const r = 34;
    c.beginPath();
    c.moveTo(r + 12, 14);
    c.lineTo(canvas.width - r - 12, 14);
    c.quadraticCurveTo(canvas.width - 12, 14, canvas.width - 12, r + 14);
    c.lineTo(canvas.width - 12, canvas.height - r - 14);
    c.quadraticCurveTo(canvas.width - 12, canvas.height - 14, canvas.width - r - 12, canvas.height - 14);
    c.lineTo(r + 12, canvas.height - 14);
    c.quadraticCurveTo(12, canvas.height - 14, 12, canvas.height - r - 14);
    c.lineTo(12, r + 14);
    c.quadraticCurveTo(12, 14, r + 12, 14);
    c.closePath();

    c.fillStyle = isLearned ? "rgba(240, 253, 244, 0.94)" : "rgba(255, 251, 240, 0.94)";
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = isLearned ? "#16a34a" : badgeColor;
    c.stroke();

    // Top color accent strip
    c.fillStyle = isLearned ? "#16a34a" : badgeColor;
    c.fillRect(36, 26, 14, 148);

    // Main English Word
    c.fillStyle = "#1e293b";
    c.font = "900 62px 'Segoe UI', system-ui, sans-serif";
    c.textBaseline = "middle";
    c.fillText(word, 70, 74);

    // Phonetic IPA
    c.fillStyle = "#64748b";
    c.font = "600 28px 'Segoe UI', system-ui, sans-serif";
    c.fillText(ipa || "", 72, 124);

    // Chinese meaning + B hint
    c.fillStyle = isLearned ? "#15803d" : "#0f172a";
    c.font = "700 34px 'Microsoft YaHei', system-ui, sans-serif";
    c.fillText(`${zh}${isLearned ? " ✓" : ""}`, 72, 162);

    // Right-side pill tag
    c.fillStyle = isLearned ? "#dcfce7" : "#fef3c7";
    c.beginPath();
    c.roundRect(356, 134, 124, 42, 14);
    c.fill();
    c.fillStyle = isLearned ? "#15803d" : "#92400e";
    c.font = "700 22px 'Microsoft YaHei', system-ui, sans-serif";
    c.fillText(isLearned ? "已掌握" : "按 B 学习", 374, 156);
  };

  redraw(learned);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.96 });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 1.25, 1);
  sprite.userData.updateLearned = (flag) => {
    redraw(Boolean(flag));
    tex.needsUpdate = true;
  };
  return sprite;
}

/** High-resolution stylized Ancient Sea Chart mural CanvasTexture for Mountaintop Citadel. */
function createAncientChartTexture() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");

  // Warm sunlit parchment ocean gradient
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 260);
  grad.addColorStop(0, "#f5e4bc");
  grad.addColorStop(0.65, "#dfc088");
  grad.addColorStop(1, "#b88d52");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Ornamental border
  ctx.strokeStyle = "#5c3d1e";
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 476, 476);
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 30, 452, 452);

  // Compass rose rhumb lines
  ctx.strokeStyle = "rgba(92, 61, 30, 0.25)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(256 + Math.cos(a) * 230, 256 + Math.sin(a) * 230);
    ctx.stroke();
  }

  // Central Continent & outer archipelago silhouettes
  ctx.fillStyle = "rgba(74, 124, 68, 0.72)";
  ctx.strokeStyle = "#3f2e18";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(256, 240, 118, 86, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const outerIslands = [[105, 118, 28], [412, 128, 32], [96, 378, 26], [418, 372, 34], [260, 424, 22]];
  for (const [ix, iy, ir] of outerIslands) {
    ctx.beginPath();
    ctx.arc(ix, iy, ir, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Dotted voyage currents
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = "#1d4ed8";
  ctx.lineWidth = 3;
  for (const [ix, iy] of outerIslands) {
    ctx.beginPath();
    ctx.moveTo(256, 280);
    ctx.quadraticCurveTo((256 + ix) * 0.5 + 18, (280 + iy) * 0.5 - 12, ix, iy);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Compass star
  ctx.fillStyle = "#9a3412";
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rad = i % 2 === 0 ? 34 : 12;
    const px = 256 + Math.cos(a) * rad;
    const py = 240 + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#3f2e18";
  ctx.font = "bold 24px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("CENTRAL CONTINENT · ANCIENT CHART", 256, 68);
  ctx.fillText("N · COMPASS · VOYAGE · HORIZON", 256, 466);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** High-resolution carved stone Sea Monster Relief / Runic Stele CanvasTexture. */
function createStoneReliefTexture(mode = "leviathan", words = []) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#b8ab96";
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "#6e6250";
  ctx.lineWidth = 14;
  ctx.strokeRect(16, 16, 480, 480);

  if (mode === "leviathan") {
    // Stylized ocean waves & friendly spiraling sea-serpent guardian relief
    ctx.strokeStyle = "#2b6e78";
    ctx.lineWidth = 12;
    for (let row = 0; row < 3; row++) {
      ctx.beginPath();
      for (let x = 44; x <= 468; x += 24) {
        const y = 340 + row * 42 + Math.sin(x * 0.04 + row) * 14;
        if (x === 44) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = "#5c4a35";
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(90, 290);
    ctx.bezierCurveTo(140, 120, 260, 110, 300, 240);
    ctx.bezierCurveTo(340, 320, 410, 200, 426, 150);
    ctx.stroke();
    // Glowing golden eye & crown crest
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(410, 158, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4a3b2c";
    ctx.font = "bold 30px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("SEA GUARDIAN · LEVIATHAN", 256, 84);
  } else {
    // Glowing cyan ancient maritime vocabulary stele
    ctx.fillStyle = "#293545";
    ctx.fillRect(46, 46, 420, 420);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 4;
    ctx.strokeRect(58, 58, 396, 396);
    ctx.fillStyle = "#7dd3fc";
    ctx.font = "bold 34px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("LOST SEA WORDS", 256, 116);
    ctx.fillStyle = "#fef08a";
    ctx.font = "900 44px 'Segoe UI', sans-serif";
    words.forEach((w, idx) => {
      ctx.fillText(w, 256, 198 + idx * 82);
    });
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Builds a compact handcrafted treasure chest prop with animated hinged lid & gold shimmer. */
function buildTreasureChestMesh() {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4822, roughness: 0.72, metalness: 0.08 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    emissive: 0x6b4700,
    emissiveIntensity: 0.45,
    roughness: 0.32,
    metalness: 0.75,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.56, 0.76), woodMat);
  base.position.y = 0.28;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.59, 0.79), goldMat);
  strapL.position.set(-0.36, 0.29, 0);
  const strapR = strapL.clone();
  strapR.position.x = 0.36;
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.08), goldMat);
  lock.position.set(0, 0.48, 0.39);
  g.add(strapL, strapR, lock);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.56, -0.38);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.24, 0.78), woodMat);
  lid.position.set(0, 0.12, 0.38);
  lid.castShadow = true;
  const lidTrim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 0.8), goldMat);
  lidTrim.position.set(0, 0.04, 0.38);
  lidPivot.add(lid, lidTrim);
  g.add(lidPivot);

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 1.08, 24),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false })
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.06;
  g.add(glowRing);

  g.userData.lidPivot = lidPivot;
  g.userData.glowRing = glowRing;
  return g;
}

/** Builds a crisp Mediterranean oak skateboard mesh attached cleanly beneath the player's feet. */
function buildSkateboardMesh() {
  const g = new THREE.Group();
  g.name = "highlands_mountain_skateboard";

  const deckMat = new THREE.MeshStandardMaterial({ color: 0xc27838, roughness: 0.55, metalness: 0.08 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.35, roughness: 0.4 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
  const truckMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.65 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 1.56), deckMat);
  deck.position.y = 0.16;
  deck.castShadow = true;
  g.add(deck);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.065, 0.28), stripeMat);
  nose.position.set(0, 0.20, -0.84);
  nose.rotation.x = 0.34;
  const tail = nose.clone();
  tail.position.set(0, 0.20, 0.84);
  tail.rotation.x = -0.34;
  const racingStripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.074, 1.48), stripeMat);
  racingStripe.position.y = 0.162;
  g.add(nose, tail, racingStripe);

  const wheels = [];
  for (const wz of [-0.52, 0.52]) {
    const axle = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.08), truckMat);
    axle.position.set(0, 0.09, wz);
    g.add(axle);
    for (const wx of [-0.27, 0.27]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.08, 12), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.085, wz);
      g.add(w);
      wheels.push(w);
    }
  }
  g.userData.wheels = wheels;
  return g;
}

/** Builds a lively wooden rapid-raft / kayak mesh + animated double-blade paddle for Stream Rafting. */
function buildRaftMesh() {
  const g = new THREE.Group();
  g.name = "highlands_stream_raft";

  const oakMat = new THREE.MeshStandardMaterial({ color: 0xa16227, roughness: 0.68, metalness: 0.06 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xe7d3a8, roughness: 0.85 });

  // Multi-log tapered adventure raft / kayak hull
  for (let i = -2; i <= 2; i++) {
    const logLen = 3.1 - Math.abs(i) * 0.28;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, logLen, 10), oakMat);
    log.rotation.x = Math.PI / 2;
    log.position.set(i * 0.27, 0.12, 0);
    log.castShadow = true;
    g.add(log);
  }
  const bowGuard = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 0.24), trimMat);
  bowGuard.position.set(0, 0.26, -1.36);
  bowGuard.rotation.x = 0.28;
  const sternGuard = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.18, 0.22), trimMat);
  sternGuard.position.set(0, 0.22, 1.32);
  const ropeF = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 0.12), ropeMat);
  ropeF.position.set(0, 0.26, -0.78);
  const ropeB = ropeF.clone();
  ropeB.position.z = 0.78;
  g.add(bowGuard, sternGuard, ropeF, ropeB);

  // Animated kayak double paddle
  const paddle = new THREE.Group();
  paddle.position.set(0, 0.72, -0.2);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.25, 8), oakMat);
  shaft.rotation.z = Math.PI / 2;
  const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.20), trimMat);
  bladeL.position.x = -1.16;
  const bladeR = bladeL.clone();
  bladeR.position.x = 1.16;
  paddle.add(shaft, bladeL, bladeR);
  g.add(paddle);

  // Subtle whitewater foam collar
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wakeRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.48, 22), wakeMat);
  wakeRing.rotation.x = -Math.PI / 2;
  wakeRing.position.set(0, 0.05, 0.2);
  g.add(wakeRing);

  g.userData.paddle = paddle;
  g.userData.wakeRing = wakeRing;
  return g;
}

/** Splits Wave 1B `windmill_tower.glb`'s `WindmillBlades` mesh so ONLY the front 4 sails (y > 3.85) spin around exact hub (0, 8.80, 1.89). */
function extractWindmillBladeRotor(loadedRoot) {
  let targetMesh = null;
  loadedRoot.traverse((obj) => {
    if (obj.isMesh && /WindmillBlades/i.test(obj.name || "")) {
      targetMesh = obj;
    }
  });
  if (!targetMesh || !targetMesh.geometry) return null;

  loadedRoot.updateMatrixWorld(true);
  const geom = targetMesh.geometry;
  const posAttr = geom.attributes.position;
  if (!posAttr) return null;

  const indexAttr = geom.index;
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
  const sailIndices = [];
  const staticIndices = [];

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const meshScale = targetMesh.scale;
  const meshPos = targetMesh.position;

  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    vA.fromBufferAttribute(posAttr, i0).multiply(meshScale).add(meshPos);
    vB.fromBufferAttribute(posAttr, i1).multiply(meshScale).add(meshPos);
    vC.fromBufferAttribute(posAttr, i2).multiply(meshScale).add(meshPos);
    const cy = (vA.y + vB.y + vC.y) / 3;
    const cz = (vA.z + vB.z + vC.z) / 3;
    if (cy > 3.85 && cz > 1.45) {
      sailIndices.push(i0, i1, i2);
    } else {
      staticIndices.push(i0, i1, i2);
    }
  }

  if (sailIndices.length < 30) return null;

  // Build static base geometry (door/balcony/base frame)
  const staticGeo = geom.clone();
  staticGeo.setIndex(staticIndices);
  targetMesh.geometry = staticGeo;

  // Build dedicated sail rotor geometry re-pivoted around exact hub (0, 8.80, 1.89)
  const hubLocal = new THREE.Vector3(0, 8.8, 1.89);
  const sailGeo = geom.clone();
  sailGeo.setIndex(sailIndices);

  const rotorPivot = new THREE.Group();
  rotorPivot.name = "windmill_sail_rotor_pivot";
  rotorPivot.position.copy(hubLocal);

  const sailMesh = new THREE.Mesh(sailGeo, targetMesh.material);
  sailMesh.name = "windmill_sail_blades_active";
  sailMesh.castShadow = true;
  sailMesh.receiveShadow = true;
  sailMesh.scale.copy(targetMesh.scale);
  sailMesh.position.copy(targetMesh.position).sub(hubLocal);
  rotorPivot.add(sailMesh);

  if (targetMesh.parent) {
    targetMesh.parent.add(rotorPivot);
  }
  return { rotorPivot, hubLocal, bladeRadius: 4.55 };
}

// =========================================================================
// 4. LIGHTWEIGHT CHINESE HUD OVERLAY (PROMPT + SKATE/RAFT TELEMETRY)
// =========================================================================

class HighlandsHudOverlay {
  constructor({ onInteract, onJump, onDismount }) {
    this.onInteract = onInteract;
    this.onJump = onJump;
    this.onDismount = onDismount;
    this.root = null;
    this.promptBtn = null;
    this.rideCard = null;
    this.rideTitle = null;
    this.rideSpeed = null;
    this.rideSub = null;
    this.rideJumpBtn = null;
    this.rideExitBtn = null;
    this._lastPrompt = "";
    this._lastRideVis = false;

    if (typeof document === "undefined") return;
    const existing = document.getElementById("highlands-fun-hud");
    if (existing) existing.remove();

    const root = document.createElement("div");
    root.id = "highlands-fun-hud";
    root.style.cssText = [
      "position:fixed",
      "left:50%",
      "bottom:96px",
      "transform:translateX(-50%)",
      "z-index:26",
      "display:flex",
      "flex-direction:column",
      "align-items:center",
      "gap:8px",
      "pointer-events:none",
      "font-family:'Microsoft YaHei','PingFang SC',system-ui,sans-serif",
    ].join(";");

    const promptBtn = document.createElement("button");
    promptBtn.type = "button";
    promptBtn.id = "highlands-prompt-pill";
    promptBtn.style.cssText = [
      "display:none",
      "pointer-events:auto",
      "cursor:pointer",
      "padding:8px 18px",
      "border-radius:999px",
      "border:1.5px solid rgba(251,191,36,0.88)",
      "background:rgba(15,23,42,0.82)",
      "color:#fef9c3",
      "font-size:14px",
      "font-weight:700",
      "letter-spacing:0.2px",
      "box-shadow:0 8px 24px rgba(0,0,0,0.28)",
      "backdrop-filter:blur(8px)",
      "white-space:nowrap",
    ].join(";");
    promptBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onInteract?.();
    });

    const rideCard = document.createElement("div");
    rideCard.id = "highlands-ride-hud";
    rideCard.style.cssText = [
      "display:none",
      "pointer-events:none",
      "min-width:290px",
      "padding:10px 18px",
      "border-radius:18px",
      "border:1.5px solid rgba(56,189,248,0.75)",
      "background:linear-gradient(135deg,rgba(15,23,42,0.86),rgba(30,58,95,0.82))",
      "color:#f8fafc",
      "box-shadow:0 10px 28px rgba(0,0,0,0.32)",
      "backdrop-filter:blur(10px)",
      "text-align:center",
    ].join(";");

    const topRow = document.createElement("div");
    topRow.style.cssText = "display:flex;align-items:baseline;justify-content:center;gap:12px;";
    const rideTitle = document.createElement("span");
    rideTitle.style.cssText = "font-size:14px;font-weight:700;color:#7dd3fc;";
    const rideSpeed = document.createElement("span");
    rideSpeed.style.cssText = "font-size:24px;font-weight:900;color:#fde047;font-variant-numeric:tabular-nums;";
    topRow.append(rideTitle, rideSpeed);

    const rideSub = document.createElement("div");
    rideSub.style.cssText = "margin-top:3px;font-size:12px;color:#e2e8f0;";

    const btnRow = document.createElement("div");
    btnRow.style.cssText = "margin-top:8px;display:flex;justify-content:center;gap:10px;pointer-events:auto;";

    const makeBtn = (text, bg, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.style.cssText = `cursor:pointer;padding:5px 14px;border-radius:999px;border:none;background:${bg};color:#0f172a;font-size:12px;font-weight:800;`;
      b.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn?.();
      });
      return b;
    };

    const rideJumpBtn = makeBtn("⬆️ 腾空跃起 (Space)", "#fde047", () => this.onJump?.());
    const rideExitBtn = makeBtn("↩️ 离板/上岸 (B)", "#cbd5e1", () => this.onDismount?.());
    btnRow.append(rideJumpBtn, rideExitBtn);

    rideCard.append(topRow, rideSub, btnRow);
    root.append(rideCard, promptBtn);
    document.body.appendChild(root);

    this.root = root;
    this.promptBtn = promptBtn;
    this.rideCard = rideCard;
    this.rideTitle = rideTitle;
    this.rideSpeed = rideSpeed;
    this.rideSub = rideSub;
    this.rideJumpBtn = rideJumpBtn;
    this.rideExitBtn = rideExitBtn;
  }

  setPrompt(text) {
    if (!this.promptBtn) return;
    const next = text || "";
    if (next === this._lastPrompt) return;
    this._lastPrompt = next;
    this.promptBtn.textContent = next;
    this.promptBtn.style.display = next ? "block" : "none";
  }

  setRideState({ visible, title = "", speedText = "", subText = "", exitLabel = "↩️ 离板/上岸 (B)", jumpLabel = "⬆️ 腾空跃起 (Space)" }) {
    if (!this.rideCard) return;
    const vis = Boolean(visible);
    if (vis !== this._lastRideVis) {
      this._lastRideVis = vis;
      this.rideCard.style.display = vis ? "block" : "none";
    }
    if (!vis) return;
    this.rideTitle.textContent = title;
    this.rideSpeed.textContent = speedText;
    this.rideSub.textContent = subText;
    this.rideExitBtn.textContent = exitLabel;
    this.rideJumpBtn.textContent = jumpLabel;
  }

  dispose() {
    this.root?.remove();
    this.root = null;
  }
}

// =========================================================================
// 5. MAIN CONTINENT MODULE FACTORY (`highlandsAndFun`)
// =========================================================================

let _activeHighlandsController = null;
let _playerHookInstalled = false;

function installPlayerRideHook() {
  if (_playerHookInstalled || !PlayerController?.prototype?.update) return;
  _playerHookInstalled = true;

  const origUpdate = PlayerController.prototype.update;
  const origHop = PlayerController.prototype.hop;

  PlayerController.prototype.update = function patchedHighlandsUpdate(dt, opts = {}) {
    const ctrl = _activeHighlandsController;
    if (ctrl) {
      ctrl.attachLivePlayer(this, opts);
      if (ctrl.isOverridingPlayer(this)) {
        ctrl.stepActiveRide(this, dt, opts);
        return;
      }
    }
    origUpdate.call(this, dt, opts);
    if (ctrl) {
      ctrl.postWalkCheck(this, dt, opts);
    }
  };

  PlayerController.prototype.hop = function patchedHighlandsHop() {
    const ctrl = _activeHighlandsController;
    if (ctrl && ctrl.handlePlayerHop(this)) {
      return;
    }
    return origHop.call(this);
  };
}

export function createHighlandsAndFun(ctx) {
  const group = new THREE.Group();
  group.name = "continent_highlands_and_fun_b4";
  if (ctx.root && group.parent !== ctx.root) {
    ctx.root.add(group);
  }
  let collidersRecompiledOnce = false;

  const colliders = [];
  const occluders = [];
  const interactables = [];
  const registeredBuildingIds = [];
  const disposableGeos = [];
  const disposableMats = [];
  const mixers = [];

  const compiledSkatePath = compileHighlandsPath(MOUNTAIN_SKATE_ROAD.points, 140);
  const compiledStreamPath = compileHighlandsPath(MOUNTAIN_STREAM_PATH.points, 128);

  const sampleY = (x, z) => {
    const info = ctx.sampleSurfaceInfo ? ctx.sampleSurfaceInfo(x, z) : ctx.sampleHeight(x, z);
    return Number.isFinite(info?.y) ? info.y : 0;
  };

  const trackColliderBox = (id, wx, wy, wz, sx, sy, sz, rotY = 0, { walkable = false, type = BuildingPartType.WALL } = {}) => {
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(sx, sy, sz),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    proxy.position.set(wx, wy + sy * 0.5, wz);
    proxy.rotation.y = rotY;
    proxy.visible = false;
    group.add(proxy);
    disposableGeos.push(proxy.geometry);
    disposableMats.push(proxy.material);

    const bId = `highlands_${id}`;
    registeredBuildingIds.push(bId);
    const col = buildingColliders.registerSolidBox(proxy, group, {
      id,
      buildingId: bId,
      type,
      walkable,
      playerCollision: !walkable,
      cameraCollision: !walkable && sy > 2.4,
      npcObstacle: !walkable,
    });
    if (col) colliders.push(col);
    return proxy;
  };

  const placeAsset = (assetId, wx, wz, {
    yOffset = 0,
    overrideY = null,
    rotY = 0,
    scale = 1,
    castShadow = true,
    receiveShadow = true,
    onLoaded = null,
  } = {}) => {
    const holder = new THREE.Group();
    const gy = overrideY !== null ? overrideY : sampleY(wx, wz);
    holder.position.set(wx, gy + yOffset, wz);
    holder.rotation.y = rotY;
    if (scale !== 1) holder.scale.setScalar(scale);
    group.add(holder);

    ctx.loadAsset(assetId, { preservePivot: true }).then((model) => {
      if (!model || !holder.parent) return;
      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = castShadow;
          obj.receiveShadow = receiveShadow;
        }
      });
      holder.add(model);
      if (typeof onLoaded === "function") onLoaded(model, holder);
    }).catch(() => {});

    return holder;
  };

  // =======================================================================
  // A. PASTORAL FARMLAND — 3D ENGLISH DICTIONARY (8 CORE WORDS + COWS/SHEEP)
  // =======================================================================

  const farmGroup = new THREE.Group();
  farmGroup.name = "district_pastoral_farmland";
  group.add(farmGroup);

  const wordPlaques = new Map();
  const farmAnimals = []; // { kind: "cow"|"sheep", holder, mixer, actions, activeClip, x, z, vx, vz, yaw, homeX, homeZ, radius, state, stateT, happyT }

  // 1. Two authentic Wave 1B Pastoral Farmhouses with solid OBB colliders
  placeAsset("nature/pastoral_farmhouse", -428, -660, { rotY: 0.14, scale: 1.08 });
  trackColliderBox("farmhouse_main", -428, sampleY(-428, -660), -660, 9.6, 6.2, 8.2, 0.14);

  placeAsset("nature/pastoral_farmhouse", -486, -636, { rotY: 0.65, scale: 0.88 });
  trackColliderBox("farmhouse_dairy", -486, sampleY(-486, -636), -636, 8.0, 5.4, 7.0, 0.65);

  // 2. Bakery Canopy & Artisan Bread Table (BREAD)
  placeAsset("town/market_canvas_stall", -424, -650, { rotY: 0.12, scale: 1.02 });
  placeAsset("props/wooden_bench", -418, -646, { rotY: 0.18, scale: 1.0 });
  placeAsset("props/farm_supply_crates", -428, -647, { rotY: -0.35, scale: 0.92 });
  // Warm golden baked loaves resting on the stall table
  const breadGroup = new THREE.Group();
  const breadY = sampleY(-424, -650);
  breadGroup.position.set(-424, breadY + 1.06, -649.4);
  const breadMat = new THREE.MeshStandardMaterial({ color: 0xd98a36, roughness: 0.72 });
  const crustMat = new THREE.MeshStandardMaterial({ color: 0xf4c77b, roughness: 0.65 });
  disposableMats.push(breadMat, crustMat);
  for (let i = -1; i <= 1; i++) {
    const loaf = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.28), i === 0 ? crustMat : breadMat);
    loaf.position.set(i * 0.56, 0.11, 0);
    loaf.rotation.y = i * 0.14;
    disposableGeos.push(loaf.geometry);
    breadGroup.add(loaf);
  }
  farmGroup.add(breadGroup);

  // 3. Seed & Supply Station (SEED) + Golden Wheat Field (WHEAT) + Harvest Carts (CART)
  placeAsset("props/farm_supply_crates", -418, -626, { rotY: 0.4, scale: 1.08 });
  placeAsset("props/farm_supply_crates", -415, -623, { rotY: -0.22, scale: 0.85 });
  placeAsset("nature/wildflower_cluster", -416, -629, { rotY: 0.5, scale: 1.25, castShadow: false });

  const wheatCoords = [
    [-446, -634], [-442, -631], [-450, -632], [-445, -627], [-453, -627],
    [-439, -636], [-448, -639], [-456, -636], [-461, -630], [-435, -631],
    [-451, -622], [-443, -621], [-464, -624], [-457, -620],
  ];
  wheatCoords.forEach(([wx, wz], idx) => {
    placeAsset("props/wheat_sheaf_hay", wx, wz, { rotY: idx * 0.72, scale: 1.0 + (idx % 3) * 0.12 });
  });

  // Harvest Wooden Carts along lane toward Windmill Ridge
  placeAsset("props/wooden_cart", -482, -598, { rotY: -1.18, scale: 1.08 });
  placeAsset("props/wheat_sheaf_hay", -479, -601, { rotY: 0.3, scale: 1.1 });
  placeAsset("props/wooden_cart", -542, -562, { rotY: -1.05, scale: 1.0 });
  placeAsset("props/wooden_cart", -402, -638, { rotY: 0.52, scale: 0.96 });

  // 4. Perimeter Pasture Wooden Fence Corral (FENCE) with wide welcoming gate gaps
  const fenceLoop = [
    // South fence row with center gate open near (-432, -572)
    [-464, -572, 0], [-458, -572, 0], [-452, -572, 0], [-446, -572, 0], [-440, -572, 0],
    [-424, -572, 0], [-418, -572, 0], [-412, -572, 0], [-406, -572, 0], [-400, -572, 0],
    // West fence
    [-467, -576, Math.PI / 2], [-467, -582, Math.PI / 2], [-467, -588, Math.PI / 2],
    [-467, -594, Math.PI / 2], [-467, -600, Math.PI / 2], [-467, -606, Math.PI / 2],
    // East fence
    [-397, -576, Math.PI / 2], [-397, -582, Math.PI / 2], [-397, -588, Math.PI / 2],
    [-397, -594, Math.PI / 2], [-397, -600, Math.PI / 2], [-397, -606, Math.PI / 2],
    // North pasture divider
    [-461, -610, 0], [-455, -610, 0], [-415, -610, 0], [-409, -610, 0], [-403, -610, 0],
  ];
  for (const [fx, fz, rotY] of fenceLoop) {
    placeAsset("props/wooden_fence", fx, fz, { rotY, scale: 1.85, yOffset: -0.05 });
  }

  // 5. Tuscan Cypress Avenue, Shade Trees, Street Lamps & Wildflowers
  const farmTrees = [
    ["nature/mediterranean_cypress", -404, -664, 1.12],
    ["nature/mediterranean_cypress", -396, -650, 1.05],
    ["nature/mediterranean_cypress", -392, -634, 1.18],
    ["nature/mediterranean_cypress", -498, -622, 1.15],
    ["nature/mediterranean_cypress", -518, -598, 1.08],
    ["nature/mediterranean_cypress", -554, -552, 1.22],
    ["nature/mediterranean_cypress", -468, -668, 1.14],
    ["nature/mediterranean_cypress", -445, -674, 1.06],
    ["nature/broadleaf_tree", -386, -606, 1.18],
    ["nature/broadleaf_tree", -478, -562, 1.12],
    ["nature/broadleaf_tree", -422, -558, 1.04],
    ["nature/broadleaf_tree", -510, -654, 1.22],
    ["nature/broadleaf_tree", -454, -678, 1.15],
    ["nature/lush_bush_flowers", -421, -657, 1.15],
    ["nature/lush_bush_flowers", -437, -656, 1.08],
    ["nature/lush_bush_flowers", -473, -625, 1.2],
    ["nature/lush_bush_flowers", -404, -574, 1.1],
    ["nature/wildflower_cluster", -440, -584, 1.3],
    ["nature/wildflower_cluster", -426, -604, 1.25],
    ["nature/wildflower_cluster", -456, -586, 1.2],
    ["nature/wildflower_cluster", -408, -616, 1.35],
    ["nature/wildflower_cluster", -472, -590, 1.25],
    ["props/street_lamp", -432, -568, 1.0],
    ["props/street_lamp", -434, -646, 1.0],
    ["props/street_lamp", -480, -616, 1.0],
    ["props/wooden_bench", -438, -568, 1.0],
    ["props/wooden_bench", -405, -645, 1.0],
  ];
  for (let i = 0; i < farmTrees.length; i++) {
    const [asset, tx, tz, sc] = farmTrees[i];
    const isSmall = /wildflower|bush/.test(asset);
    placeAsset(asset, tx, tz, { rotY: i * 1.13, scale: sc, yOffset: isSmall ? -0.05 : -0.18, castShadow: !isSmall });
  }

  // 6. Animated Grazing Cows & Playful Chaseable Sheep (native GLB skeletal clips!)
  const spawnFarmAnimal = (kind, homeX, homeZ, roamRadius, idx) => {
    const assetId = kind === "cow" ? "characters/animal_cow" : "characters/animal_sheep";
    const entry = {
      id: `${kind}_${idx + 1}`,
      kind,
      x: homeX,
      z: homeZ,
      y: sampleY(homeX, homeZ),
      vx: 0,
      vz: 0,
      yaw: idx * 1.4,
      homeX,
      homeZ,
      radius: roamRadius,
      state: "idle",
      stateT: 1.5 + (idx % 4) * 1.2,
      happyT: 0,
      fleeT: 0,
      holder: null,
      mixer: null,
      actions: {},
      activeClip: "",
      playClip(name) {
        if (!this.mixer || this.activeClip === name) return;
        const next = this.actions[name] || this.actions.Idle;
        if (!next) return;
        const prev = this.actions[this.activeClip];
        if (prev && prev !== next) prev.fadeOut(0.22);
        next.reset().fadeIn(0.22).play();
        this.activeClip = name;
      },
    };
    entry.holder = placeAsset(assetId, homeX, homeZ, {
      rotY: entry.yaw,
      scale: kind === "cow" ? 1.15 : 1.12,
      onLoaded: (model) => {
        const clips = model.userData?.animations || [];
        if (clips.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          for (const clip of clips) {
            entry.actions[clip.name] = mixer.clipAction(clip);
          }
          entry.mixer = mixer;
          entry.playClip("Idle");
          mixers.push({ mixer, getPos: () => ({ x: entry.x, z: entry.z }) });
        }
      },
    });
    farmAnimals.push(entry);
    return entry;
  };

  [
    [-456, -598], [-448, -586], [-459, -582], [-442, -596],
  ].forEach(([cx, cz], i) => spawnFarmAnimal("cow", cx, cz, 12.5, i));

  [
    [-412, -592], [-405, -584], [-418, -580], [-408, -601], [-421, -595], [-402, -594],
  ].forEach(([sx, sz], i) => spawnFarmAnimal("sheep", sx, sz, 13.5, i));

  // 7. Create clean floating 3D English Dictionary Word Plaques + Interactables for all 8 words
  const hsInit = ensureHighlandsState();
  for (const spec of HIGHLANDS_DICTIONARY_WORDS) {
    const gy = sampleY(spec.x, spec.z);
    const plaque = createWordPlaqueSprite({
      ...spec,
      learned: hsInit.learnedWords.includes(spec.word),
    });
    plaque.position.set(spec.x, gy + (spec.word === "MILL" ? 4.4 : 2.9), spec.z);
    plaque.visible = false;
    group.add(plaque);
    wordPlaques.set(spec.word, { sprite: plaque, spec, baseY: plaque.position.y });

    interactables.push({
      id: `dict_${spec.word.toLowerCase()}`,
      kind: "dictionary_word",
      word: spec.word,
      x: spec.x,
      z: spec.z,
      radius: spec.word === "MILL" ? 8.5 : 5.2,
      prompt: `📖 ${spec.word}（${spec.zh}）· 按 B ${spec.actionLabel}`,
      onInteract: () => {
        const hs = ensureHighlandsState();
        const isNew = !hs.learnedWords.includes(spec.word);
        if (isNew) {
          hs.learnedWords.push(spec.word);
          S.englishLearning.totalStudied = (S.englishLearning.totalStudied || 0) + 1;
          plaque.userData.updateLearned?.(true);
        }
        try {
          audio.init();
          audio.speakEnglish(spec.word, 0.9);
        } catch {}

        // Trigger joyful animal animation when interacting with COW / SHEEP
        if (spec.word === "COW" || spec.word === "SHEEP") {
          const targetKind = spec.word.toLowerCase();
          for (const a of farmAnimals) {
            if (a.kind === targetKind) {
              a.happyT = 2.4;
              a.playClip("Jump");
            }
          }
          if (spec.word === "COW") hs.cowsFed += 1;
          else hs.sheepHerded += 1;
        }

        const allDone = HIGHLANDS_DICTIONARY_WORDS.every((w) => hs.learnedWords.includes(w.word));
        grantReward({
          gold: isNew ? 45 : 10,
          xp: isNew ? 22 : 6,
          sound: isNew ? "buy" : "click",
          toast: isNew
            ? `📖 学会田园词【${spec.word} ${spec.ipa} = ${spec.zh}】！${spec.tip}（+45 金币 · ${hs.learnedWords.length}/8）`
            : `🔊 ${spec.word}（${spec.zh}）· ${spec.tip}`,
        });
        if (isNew && allDone) {
          grantReward({
            gold: 180,
            xp: 80,
            sound: "legendary",
            toast: "🏆 田园牧场立体英语词典 8/8 全收集！奖励 +180 金币！",
          });
        }
      },
    });
  }

  // =======================================================================
  // B. WINDMILL WORKSHOP — SPINNING BLADES & WINDMILL BLADE-JUMP PLATFORM
  // =======================================================================

  const windmillGroup = new THREE.Group();
  windmillGroup.name = "district_windmill_workshop";
  group.add(windmillGroup);

  const HERO_WINDMILL = {
    x: D_WINDMILL.center.x, // -690
    y: sampleY(D_WINDMILL.center.x, D_WINDMILL.center.z), // 50.0
    z: D_WINDMILL.center.z, // -460
    rotY: 0.28,
    scale: 1.0,
    rotorPivot: null,
    hubLocal: new THREE.Vector3(0, 8.8, 1.89),
    bladeRadius: 4.55,
    angle: 0,
    omega: 0.62,
  };
  const WINDMILL_ROUTERS = [HERO_WINDMILL];

  placeAsset("nature/windmill_tower", HERO_WINDMILL.x, HERO_WINDMILL.z, {
    overrideY: HERO_WINDMILL.y,
    rotY: HERO_WINDMILL.rotY,
    scale: HERO_WINDMILL.scale,
    onLoaded: (model) => {
      const ext = extractWindmillBladeRotor(model);
      if (ext) {
        HERO_WINDMILL.rotorPivot = ext.rotorPivot;
        HERO_WINDMILL.hubLocal.copy(ext.hubLocal);
        HERO_WINDMILL.bladeRadius = ext.bladeRadius;
      }
    },
  });
  // Solid tower core collider (leaves front sail sweep open so player can jump onto blades!)
  trackColliderBox("windmill_hero_tower", HERO_WINDMILL.x, HERO_WINDMILL.y, HERO_WINDMILL.z - 0.35, 4.4, 9.2, 4.2, HERO_WINDMILL.rotY);

  // Secondary scenic windmill on western knoll
  const AUX_WINDMILL = {
    x: -734,
    y: sampleY(-734, -482),
    z: -482,
    rotY: 0.56,
    rotorPivot: null,
    angle: 1.1,
    omega: 0.48,
  };
  WINDMILL_ROUTERS.push(AUX_WINDMILL);
  placeAsset("nature/windmill_tower", AUX_WINDMILL.x, AUX_WINDMILL.z, {
    overrideY: AUX_WINDMILL.y,
    rotY: AUX_WINDMILL.rotY,
    scale: 0.84,
    onLoaded: (model) => {
      const ext = extractWindmillBladeRotor(model);
      if (ext) AUX_WINDMILL.rotorPivot = ext.rotorPivot;
    },
  });
  trackColliderBox("windmill_aux_tower", AUX_WINDMILL.x, AUX_WINDMILL.y, AUX_WINDMILL.z, 3.8, 8.0, 3.8, AUX_WINDMILL.rotY);

  // Windmill Boarding Ramp (walk up right under lowest spinning blade sweep!)
  const wmCos = Math.cos(HERO_WINDMILL.rotY);
  const wmSin = Math.sin(HERO_WINDMILL.rotY);
  const wmToWorld = (lx, ly, lz) => ({
    x: HERO_WINDMILL.x + lx * wmCos + lz * wmSin,
    y: HERO_WINDMILL.y + ly,
    z: HERO_WINDMILL.z - lx * wmSin + lz * wmCos,
  });

  // Lower stepped boarding stone stair leading up to blade catch height (y = 53.5m)
  const boardPos = wmToWorld(-1.6, 0, 5.2);
  placeAsset("town/stone_archway_stairs", boardPos.x, boardPos.z, {
    overrideY: HERO_WINDMILL.y,
    rotY: HERO_WINDMILL.rotY + Math.PI * 0.5,
    scale: 0.72,
  });
  // Smooth stepped walkable boarding pads (0.55m risers < PlayerController maxStepHeight 0.65m!) from 50m -> 53.3m
  const boardDeckPos = wmToWorld(-1.6, 3.3, 3.2);
  for (let si = 0; si < 5; si++) {
    const stepTop = 0.55 * (si + 1);
    const sp = wmToWorld(-1.6, 0, 7.6 - si * 0.85);
    trackColliderBox(`wm_step_${si + 1}`, sp.x, HERO_WINDMILL.y, sp.z, 3.4, stepTop, 1.15, HERO_WINDMILL.rotY, {
      walkable: true,
      type: BuildingPartType.STAIRS,
    });
  }
  trackColliderBox("wm_board_deck", boardDeckPos.x, HERO_WINDMILL.y, boardDeckPos.z, 3.8, 3.3, 2.8, HERO_WINDMILL.rotY, {
    walkable: true,
    type: BuildingPartType.FLOOR,
  });

  // Visible warm wooden deck planks for the Windmill Sky Reward Platform (y = 60.2m!)
  const skyPlatSpec = HIDDEN_CHEST_SPECS[0];
  placeAsset("nature/coastal_cliff_rock_a", skyPlatSpec.x + 1.4, skyPlatSpec.z - 0.6, {
    overrideY: HERO_WINDMILL.y - 0.4,
    rotY: 0.4,
    scale: 1.45,
  });
  placeAsset("nature/coastal_cliff_rock_b", skyPlatSpec.x + 0.5, skyPlatSpec.z + 0.4, {
    overrideY: HERO_WINDMILL.y + 3.4,
    rotY: -0.6,
    scale: 1.05,
  });
  const skyDeckMat = new THREE.MeshStandardMaterial({ color: 0x9c6631, roughness: 0.75 });
  const skyRailMat = new THREE.MeshStandardMaterial({ color: 0xeab308, emissive: 0x713f12, emissiveIntensity: 0.25, roughness: 0.45 });
  disposableMats.push(skyDeckMat, skyRailMat);
  const skyDeckGeo = new THREE.BoxGeometry(5.6, 0.52, 5.2);
  disposableGeos.push(skyDeckGeo);
  const skyDeckMesh = new THREE.Mesh(skyDeckGeo, skyDeckMat);
  skyDeckMesh.position.set(skyPlatSpec.x, skyPlatSpec.overrideY - 0.26, skyPlatSpec.z);
  skyDeckMesh.rotation.y = HERO_WINDMILL.rotY;
  skyDeckMesh.castShadow = true;
  skyDeckMesh.receiveShadow = true;
  windmillGroup.add(skyDeckMesh);
  trackColliderBox("wm_sky_reward_platform", skyPlatSpec.x, skyPlatSpec.overrideY - 0.6, skyPlatSpec.z, 5.8, 0.6, 5.4, HERO_WINDMILL.rotY, {
    walkable: true,
    type: BuildingPartType.FLOOR,
  });

  // Glowing golden wind-jump beacon ring right beside the ascending blade zone
  const bladeJumpRing = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.45, 28),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false })
  );
  bladeJumpRing.rotation.x = -Math.PI / 2;
  bladeJumpRing.position.set(boardDeckPos.x, HERO_WINDMILL.y + 3.52, boardDeckPos.z);
  windmillGroup.add(bladeJumpRing);
  disposableGeos.push(bladeJumpRing.geometry);
  disposableMats.push(bladeJumpRing.material);

  // Windmill courtyard workshop dressing (grain sacks, crates, benches, cypresses)
  const wmDressing = [
    ["props/wheat_sheaf_hay", -680, -451, 1.15],
    ["props/wheat_sheaf_hay", -677, -455, 1.05],
    ["props/farm_supply_crates", -684, -447, 1.0],
    ["props/wooden_cart", -674, -464, 1.05],
    ["props/wooden_bench", -698, -445, 1.0],
    ["props/street_lamp", -680, -444, 1.0],
    ["props/street_lamp", -702, -452, 1.0],
    ["nature/mediterranean_cypress", -708, -476, 1.2],
    ["nature/mediterranean_cypress", -716, -464, 1.12],
    ["nature/mediterranean_cypress", -668, -476, 1.18],
    ["nature/lush_bush_flowers", -698, -450, 1.15],
    ["nature/wildflower_cluster", -676, -446, 1.3],
    ["nature/wildflower_cluster", -704, -440, 1.25],
  ];
  wmDressing.forEach(([asset, x, z, sc], i) => {
    const isSmall = /wildflower|bush/.test(asset);
    placeAsset(asset, x, z, { rotY: i * 0.9, scale: sc, yOffset: isSmall ? -0.04 : -0.14, castShadow: !isSmall });
  });

  // =======================================================================
  // C. FOREST VALLEY — LUSH STREAM GROVES, FRESHWATER FISHING & HIDDEN CHESTS
  // =======================================================================

  const valleyGroup = new THREE.Group();
  valleyGroup.name = "district_forest_valley";
  group.add(valleyGroup);

  const randForest = mulberry32(20261212);
  const streamObstacles = []; // mid-stream rafting boulders { x, z, r }
  const streamDrops = []; // whitewater waterfall jump zones along stream

  // 1. Lush groves on BOTH banks along the full 1.3km MOUNTAIN_STREAM_PATH
  for (let i = 3; i < compiledStreamPath.samples.length - 16; i += 2) {
    const sp = compiledStreamPath.samples[i];
    // Perpendicular bank normal
    const nx = -sp.tz;
    const nz = sp.tx;
    const halfW = sp.width * 0.5;

    for (const side of [-1, 1]) {
      // Inner bank vegetation (trees / cypress / cliff rocks)
      const dist = halfW + 7.5 + randForest() * 19.0;
      const vx = sp.x + nx * side * dist + (randForest() - 0.5) * 5.0;
      const vz = sp.z + nz * side * dist + (randForest() - 0.5) * 5.0;
      const surf = ctx.sampleSurfaceInfo ? ctx.sampleSurfaceInfo(vx, vz) : null;
      if (!surf || surf.coastSD > -8 || surf.roadMask > 0.25 || surf.streamMask > 0.18) continue;

      const roll = randForest();
      let assetId = "nature/broadleaf_tree";
      let scale = 0.95 + randForest() * 0.5;
      let castShadow = true;
      if (roll < 0.34) {
        assetId = "nature/broadleaf_tree";
      } else if (roll < 0.58) {
        assetId = "nature/mediterranean_cypress";
        scale = 0.92 + randForest() * 0.42;
      } else if (roll < 0.74) {
        assetId = "nature/coastal_cliff_rock_b";
        scale = 0.65 + randForest() * 0.55;
      } else if (roll < 0.88) {
        assetId = "nature/lush_bush_flowers";
        scale = 0.9 + randForest() * 0.5;
        castShadow = false;
      } else {
        assetId = "nature/wildflower_cluster";
        scale = 1.0 + randForest() * 0.65;
        castShadow = false;
      }
      placeAsset(assetId, vx, vz, {
        overrideY: surf.y,
        yOffset: castShadow ? -0.32 : -0.06,
        rotY: randForest() * Math.PI * 2,
        scale,
        castShadow,
      });

      // Add a lush wildflower or flowering bush cluster close to the grassy bank edge on every 3rd sample
      if (i % 6 === 0) {
        const edgeDist = halfW + 3.2 + randForest() * 4.0;
        const ex = sp.x + nx * side * edgeDist;
        const ez = sp.z + nz * side * edgeDist;
        const es = ctx.sampleSurfaceInfo ? ctx.sampleSurfaceInfo(ex, ez) : null;
        if (es && es.coastSD < -6 && es.streamMask < 0.25 && es.roadMask < 0.25) {
          placeAsset(randForest() < 0.5 ? "nature/lush_bush_flowers" : "nature/wildflower_cluster", ex, ez, {
            overrideY: es.y,
            yOffset: -0.05,
            rotY: randForest() * Math.PI * 2,
            scale: 1.05 + randForest() * 0.45,
            castShadow: false,
          });
        }
      }
    }
  }

  // Extra scenic dense grove framing Forest Valley core (center 360, -640)
  const valleyCoreGroves = [
    ["nature/broadleaf_tree", 342, -648, 1.32],
    ["nature/broadleaf_tree", 365, -662, 1.25],
    ["nature/broadleaf_tree", 328, -622, 1.18],
    ["nature/broadleaf_tree", 436, -642, 1.28],
    ["nature/mediterranean_cypress", 352, -624, 1.22],
    ["nature/mediterranean_cypress", 442, -608, 1.18],
    ["nature/coastal_cliff_rock_b", 444, -636, 0.95],
    ["nature/coastal_cliff_rock_b", 318, -646, 0.88],
    ["nature/lush_bush_flowers", 374, -634, 1.2],
    ["nature/wildflower_cluster", 382, -638, 1.35],
    ["nature/wildflower_cluster", 425, -620, 1.3],
  ];
  valleyCoreGroves.forEach(([asset, gx, gz, sc], idx) => {
    const isSmall = /wildflower|bush/.test(asset);
    placeAsset(asset, gx, gz, { rotY: idx * 1.3, scale: sc, yOffset: isSmall ? -0.05 : -0.28, castShadow: !isSmall });
  });

  // 2. Strategic Mid-Stream Rafting Boulders (avoidable with wide left/right lanes!) & Cascade Drop Crests
  const boulderIndices = [16, 26, 35, 44, 53, 62, 71, 80, 88, 96, 104, 112];
  boulderIndices.forEach((sIdx, idx) => {
    const sp = compiledStreamPath.samples[Math.min(compiledStreamPath.samples.length - 1, sIdx)];
    const nx = -sp.tz;
    const nz = sp.tx;
    // Alternate offset left/right of stream center so players weave cleanly through slalom rapids!
    const lateral = (idx % 2 === 0 ? 1 : -1) * sp.width * 0.22;
    const rx = sp.x + nx * lateral;
    const rz = sp.z + nz * lateral;
    const st = ctx.sampleStreamAt(rx, rz, 6);
    const ry = (st?.waterY ?? sp.y) - 0.55;
    placeAsset("nature/sea_reef_boulder", rx, rz, {
      overrideY: ry,
      rotY: idx * 1.7,
      scale: 0.58 + (idx % 3) * 0.08,
      castShadow: true,
    });
    streamObstacles.push({ x: rx, z: rz, r: 1.95 });
  });

  // 5 Whitewater Cascade Mini-Drops (trigger airtime & foamy leap during rafting!)
  const dropIndices = [19, 38, 56, 75, 93];
  const dropRingGeo = new THREE.RingGeometry(2.2, 3.2, 24);
  const dropRingMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposableGeos.push(dropRingGeo);
  disposableMats.push(dropRingMat);
  dropIndices.forEach((sIdx, idx) => {
    const sp = compiledStreamPath.samples[sIdx];
    const st = ctx.sampleStreamAt(sp.x, sp.z, 6);
    const wy = st?.waterY ?? sp.y;
    const ring = new THREE.Mesh(dropRingGeo, dropRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(sp.x, wy + 0.14, sp.z);
    valleyGroup.add(ring);
    streamDrops.push({ id: `drop_${idx + 1}`, x: sp.x, z: sp.z, r: 5.5, cooldown: 0 });
  });

  // 3. Two Scenic Freshwater Fishing Spots (淡水钓点)
  const fishingRipples = [];
  let freshwaterCooldownUntil = 0;
  for (const spot of FRESHWATER_SPOTS) {
    const sy = sampleY(spot.x, spot.z);
    const yawToWater = Math.atan2(spot.waterX - spot.x, spot.waterZ - spot.z);
    placeAsset("props/wooden_bench", spot.x - 1.4, spot.z - 1.2, { rotY: yawToWater, scale: 1.0 });
    placeAsset("props/farm_supply_crates", spot.x + 1.8, spot.z - 0.8, { rotY: yawToWater + 0.5, scale: 0.85 });
    placeAsset("props/street_lamp", spot.x - 2.2, spot.z + 1.4, { rotY: yawToWater, scale: 0.95 });

    const stW = ctx.sampleStreamAt(spot.waterX, spot.waterZ, 8);
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 1.05, 24),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(spot.waterX, (stW?.waterY ?? sy) + 0.12, spot.waterZ);
    valleyGroup.add(ripple);
    disposableGeos.push(ripple.geometry);
    disposableMats.push(ripple.material);
    fishingRipples.push(ripple);

    interactables.push({
      id: spot.id,
      kind: "freshwater_fishing",
      x: spot.x,
      z: spot.z,
      radius: 5.8,
      prompt: `🎣 ${spot.name} · 按 B 淡水垂钓`,
      onInteract: () => {
        const now = Date.now();
        if (now < freshwaterCooldownUntil) {
          events.emit("toast", { msg: "🎣 鱼儿正重新聚拢，稍等 2 秒再甩竿吧！", kind: "info" });
          return;
        }
        freshwaterCooldownUntil = now + 2200;
        const pick = FRESHWATER_SPECIES[Math.floor(Math.random() * FRESHWATER_SPECIES.length)];
        const sizeCm = Math.round(lerp(pick.cm[0], pick.cm[1], Math.random()));
        const hs = ensureHighlandsState();
        hs.freshwaterCatches += 1;
        if (S.stats) S.stats.catches = (S.stats.catches || 0) + 1;
        try {
          audio.init();
          audio.play("catch");
          audio.speakEnglish(pick.en, 0.92);
        } catch {}
        grantReward({
          gold: pick.gold,
          xp: pick.xp,
          sound: null,
          toast: `🎣 溪谷淡水钓起【${pick.zh} ${pick.en}】(${sizeCm}cm)！+${pick.gold} 金币 · +${pick.xp} XP`,
        });
      },
    });
  }

  // 4. Hidden Treasure Chests (3 in Forest Valley + 1 Windmill Sky Platform)
  const chestMeshes = [];
  for (const spec of HIDDEN_CHEST_SPECS) {
    const cy = spec.overrideY !== undefined ? spec.overrideY : sampleY(spec.x, spec.z);
    const chest = buildTreasureChestMesh();
    chest.position.set(spec.x, cy, spec.z);
    group.add(chest);
    const alreadyOpen = hsInit.openedChests.includes(spec.id);
    if (alreadyOpen) {
      chest.userData.lidPivot.rotation.x = -1.65;
      chest.userData.glowRing.visible = false;
    }
    chestMeshes.push({ mesh: chest, spec, opened: alreadyOpen });

    interactables.push({
      id: spec.id,
      kind: "hidden_chest",
      x: spec.x,
      y: cy,
      z: spec.z,
      radius: 4.5,
      prompt: () => {
        const opened = ensureHighlandsState().openedChests.includes(spec.id);
        return opened ? `✅ ${spec.name}（已开启）` : `💎 ${spec.name} · 按 B 开启隐藏宝箱`;
      },
      onInteract: () => {
        const hs = ensureHighlandsState();
        if (hs.openedChests.includes(spec.id)) {
          events.emit("toast", { msg: `✨ ${spec.name}已被收入囊中：${spec.hint}`, kind: "info" });
          return;
        }
        hs.openedChests.push(spec.id);
        chest.userData.lidPivot.rotation.x = -1.65;
        chest.userData.glowRing.visible = false;
        grantReward({
          gold: spec.gold,
          xp: spec.xp,
          materials: spec.materials,
          sound: "legendary",
          toast: `💎 开启【${spec.name}】！获得 +${spec.gold} 金币与稀缺材料！${spec.hint}`,
        });
      },
    });
  }

  // =======================================================================
  // D. MOUNTAINTOP ANCIENT CITADEL (116m) — PEACEFUL MARITIME LORE RUINS
  // =======================================================================

  const castleGroup = new THREE.Group();
  castleGroup.name = "district_mountaintop_castle";
  group.add(castleGroup);

  const CY = sampleY(D_CASTLE.center.x, D_CASTLE.center.z); // 116.0

  // Grand stone archways framing the sunlit citadel courtyard (NO war/weaponry — peaceful observatory ruins!)
  placeAsset("town/stone_archway_stairs", -40, -1086, { overrideY: CY, rotY: 0, scale: 1.48 });
  placeAsset("town/stone_archway_stairs", -40, -1162, { overrideY: CY, rotY: Math.PI, scale: 1.42 });
  placeAsset("town/stone_archway_stairs", -84, -1120, { overrideY: CY, rotY: Math.PI / 2, scale: 1.32 });
  placeAsset("town/stone_archway_stairs", 4, -1120, { overrideY: CY, rotY: -Math.PI / 2, scale: 1.32 });

  // Ancient Mediterranean stone sanctuary halls & terraced lookout keeps
  placeAsset("town/mediterranean_house_b", -74, -1148, { overrideY: CY, rotY: 0.45, scale: 1.28 });
  trackColliderBox("castle_west_keep", -74, CY, -1148, 8.6, 11.5, 5.4, 0.45);
  placeAsset("town/mediterranean_house_d", -6, -1148, { overrideY: CY, rotY: -0.45, scale: 1.25 });
  trackColliderBox("castle_east_keep", -6, CY, -1148, 7.8, 10.5, 8.2, -0.45);

  // Framing alpine cliff outcrops & serene cypress colonnade
  const castleScenery = [
    ["nature/coastal_cliff_rock_a", -92, -1162, 1.35],
    ["nature/coastal_cliff_rock_a", 12, -1162, 1.35],
    ["nature/coastal_cliff_rock_b", -98, -1104, 1.15],
    ["nature/coastal_cliff_rock_b", 18, -1104, 1.15],
    ["nature/mediterranean_cypress", -58, -1094, 1.28],
    ["nature/mediterranean_cypress", -22, -1094, 1.28],
    ["nature/mediterranean_cypress", -66, -1134, 1.22],
    ["nature/mediterranean_cypress", -14, -1134, 1.22],
    ["nature/mediterranean_cypress", -54, -1164, 1.32],
    ["nature/mediterranean_cypress", -26, -1164, 1.32],
    ["nature/lush_bush_flowers", -52, -1104, 1.25],
    ["nature/lush_bush_flowers", -28, -1104, 1.25],
    ["nature/wildflower_cluster", -48, -1136, 1.4],
    ["nature/wildflower_cluster", -32, -1136, 1.4],
    ["props/street_lamp", -48, -1094, 1.1],
    ["props/street_lamp", -32, -1094, 1.1],
    ["props/street_lamp", -52, -1122, 1.1],
    ["props/street_lamp", -28, -1122, 1.1],
    ["props/wooden_bench", -56, -1112, 1.0],
    ["props/wooden_bench", -24, -1112, 1.0],
  ];
  castleScenery.forEach(([asset, cx, cz, sc], i) => {
    const isSmall = /wildflower|bush/.test(asset);
    placeAsset(asset, cx, cz, {
      overrideY: sampleY(cx, cz),
      yOffset: isSmall ? -0.05 : -0.25,
      rotY: i * 0.8,
      scale: sc,
      castShadow: !isSmall,
    });
  });

  // 4 Interactive Lore Exhibits: Ancient Sea Chart Mural, Sea Monster Relief Sculpture, 2 Lost Word Steles
  const chartTex = createAncientChartTexture();
  const monsterTex = createStoneReliefTexture("leviathan");
  const stonePlinthMat = new THREE.MeshStandardMaterial({ color: 0xb9aa92, roughness: 0.85, metalness: 0.05 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x3b8c80, roughness: 0.42, metalness: 0.55 });
  disposableMats.push(stonePlinthMat, bronzeMat);

  for (const lore of HIGHLANDS_CASTLE_LORE) {
    const ly = sampleY(lore.x, lore.z);
    const monument = new THREE.Group();
    monument.position.set(lore.x, ly, lore.z);

    if (lore.id === "castle_ancient_chart") {
      // Elevated tilted stone table bearing the glowing Ancient Sea Chart mural
      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.25, 3.4), stonePlinthMat);
      pedestal.position.y = 0.62;
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;
      const chartMat = new THREE.MeshStandardMaterial({
        map: chartTex,
        roughness: 0.55,
        emissive: 0x452b09,
        emissiveIntensity: 0.18,
      });
      disposableGeos.push(pedestal.geometry);
      disposableMats.push(chartMat);
      const tablet = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.12, 2.9), chartMat);
      tablet.position.set(0, 1.32, 0);
      tablet.rotation.x = 0.18;
      disposableGeos.push(tablet.geometry);
      monument.add(pedestal, tablet);
      trackColliderBox("castle_chart_pedestal", lore.x, ly, lore.z, 4.2, 1.4, 3.4, 0);
    } else if (lore.id === "castle_sea_monster_relief") {
      // Tall stone relief wall + stylized bronze-patina Leviathan crest arch
      const wall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.2, 0.9), stonePlinthMat);
      wall.position.y = 2.1;
      wall.castShadow = true;
      wall.receiveShadow = true;
      const reliefMat = new THREE.MeshStandardMaterial({ map: monsterTex, roughness: 0.72 });
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.5), reliefMat);
      panel.position.set(0, 2.2, 0.47);
      const crest = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.16, 10, 24, Math.PI), bronzeMat);
      crest.position.set(0, 4.15, 0);
      disposableGeos.push(wall.geometry, panel.geometry, crest.geometry);
      disposableMats.push(reliefMat);
      monument.add(wall, panel, crest);
      trackColliderBox("castle_monster_relief", lore.x, ly, lore.z, 5.6, 4.2, 1.0, 0);
    } else {
      // Runic Lost Maritime Vocabulary Stele
      const steleTex = createStoneReliefTexture("stele", lore.enWords);
      const steleBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.6, 0.65), stonePlinthMat);
      steleBody.position.y = 1.8;
      steleBody.castShadow = true;
      const steleFaceMat = new THREE.MeshStandardMaterial({
        map: steleTex,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.22,
        roughness: 0.6,
      });
      const faceF = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.9), steleFaceMat);
      faceF.position.set(0, 1.9, 0.34);
      const faceB = faceF.clone();
      faceB.position.z = -0.34;
      faceB.rotation.y = Math.PI;
      disposableGeos.push(steleBody.geometry, faceF.geometry);
      disposableMats.push(steleFaceMat);
      monument.add(steleBody, faceF, faceB);
      trackColliderBox(lore.id, lore.x, ly, lore.z, 2.2, 3.6, 0.75, 0);
    }

    castleGroup.add(monument);

    interactables.push({
      id: lore.id,
      kind: "castle_lore",
      x: lore.x,
      z: lore.z,
      radius: 5.8,
      prompt: `🏛️ ${lore.title} · 按 B 研读古海文明`,
      onInteract: () => {
        const hs = ensureHighlandsState();
        const isNew = !hs.readLore.includes(lore.id);
        if (isNew) hs.readLore.push(lore.id);
        try {
          audio.init();
          audio.speakEnglish(lore.speakText, 0.9);
        } catch {}
        if (lore.id === "castle_ancient_chart") {
          const chartDef = {
            id: "ancient_citadel_chart",
            islandId: "harbor_0",
            name: "山顶古堡星图眺望",
            x: D_CASTLE.center.x,
            z: D_CASTLE.center.z,
            radius: 760,
            active: true,
          };
          registerLighthouse(S, chartDef);
          if (typeof window !== "undefined") window.__CHART_V1__?.registerLighthouse?.(chartDef);
        }
        grantReward({
          gold: isNew ? 85 : 12,
          xp: isNew ? 36 : 8,
          sound: isNew ? "legendary" : "click",
          toast: `🏛️ 【${lore.title}】${lore.body}（${lore.enWords.join(" / ")}${isNew ? " · +85 金币" : ""}）`,
        });
      },
    });
  }

  // =======================================================================
  // E. SEA-CLIFF LIGHTHOUSE CAPE (42m) — NIGHT BEAM, CHART LOOKOUT & CLIFF DIVE
  // =======================================================================

  const lighthouseGroup = new THREE.Group();
  lighthouseGroup.name = "district_cliff_lighthouse";
  group.add(lighthouseGroup);

  const LH_X = D_LIGHTHOUSE.center.x; // 610
  const LH_Z = D_LIGHTHOUSE.center.z; // -110
  const LH_Y = sampleY(LH_X, LH_Z); // 42.0

  placeAsset("harbor/cliff_lighthouse", LH_X, LH_Z, { overrideY: LH_Y, rotY: 0.42, scale: 1.0 });
  trackColliderBox("cliff_lighthouse_tower", LH_X, LH_Y, LH_Z, 6.8, 17.5, 6.2, 0.42);

  // Rotating Lighthouse Night Beam at exact beaconHeightY (15.1m -> world y = 57.1m)
  const beaconPivot = new THREE.Group();
  beaconPivot.position.set(LH_X - 0.6, LH_Y + 15.1, LH_Z - 0.25);
  lighthouseGroup.add(beaconPivot);

  const beamConeGeo = new THREE.ConeGeometry(8.5, 92, 20, 1, true);
  beamConeGeo.translate(0, -46, 0);
  beamConeGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe89e,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamA = new THREE.Mesh(beamConeGeo, beamMat);
  const beamB = new THREE.Mesh(beamConeGeo, beamMat);
  beamB.rotation.y = Math.PI;
  const beaconOrb = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff7cc, transparent: true, opacity: 0.92 })
  );
  const beaconLight = new THREE.PointLight(0xffdd88, 0, 140, 1.4);
  beaconPivot.add(beamA, beamB, beaconOrb, beaconLight);
  disposableGeos.push(beamConeGeo, beaconOrb.geometry);
  disposableMats.push(beamMat, beaconOrb.material);

  // Lookout Terrace Dressing (benches, lamps, cypress, coastal rocks)
  const lhScenery = [
    ["props/wooden_bench", 622, -100, 1.0],
    ["props/wooden_bench", 602, -96, 1.0],
    ["props/street_lamp", 618, -94, 1.0],
    ["props/street_lamp", 636, -84, 1.0],
    ["props/street_lamp", 652, -70, 1.0],
    ["nature/mediterranean_cypress", 596, -122, 1.15],
    ["nature/mediterranean_cypress", 624, -126, 1.2],
    ["nature/coastal_cliff_rock_a", 648, -96, 0.95],
    ["nature/coastal_cliff_rock_b", 590, -86, 0.88],
    ["nature/lush_bush_flowers", 616, -102, 1.1],
    ["nature/wildflower_cluster", 626, -92, 1.25],
  ];
  lhScenery.forEach(([asset, x, z, sc], i) => {
    const isSmall = /wildflower|bush/.test(asset);
    placeAsset(asset, x, z, { rotY: i * 0.9, scale: sc, yOffset: isSmall ? -0.05 : -0.22, castShadow: !isSmall });
  });

  // Lookout Chart Illumination Interactable
  interactables.push({
    id: "lighthouse_lookout_chart",
    kind: "lighthouse_lookout",
    x: 622,
    z: -100,
    radius: 7.5,
    prompt: "🗼 悬崖灯塔眺望台 · 按 B 点亮灯塔海图 & 获取海洋情报",
    onInteract: () => {
      const hs = ensureHighlandsState();
      const firstLit = !hs.lighthouseLit;
      hs.lighthouseLit = true;
      const def = {
        id: "lighthouse_cliff_cape",
        islandId: "harbor_0",
        name: "东南海角悬崖灯塔",
        x: LH_X,
        z: LH_Z,
        radius: 920,
        active: true,
      };
      registerLighthouse(S, def);
      if (typeof window !== "undefined") {
        window.__CHART_V1__?.registerLighthouse?.(def);
        window.__CHART_V1__?.setLighthouseActive?.(def.id, true);
      }
      const hour = Number(S.world?.hour ?? 10);
      const timeLabel = hour < 6 || hour >= 19 ? "星夜灯塔满功率巡航中" : hour >= 16.5 ? "金色黄昏顺风佳期" : "晴空顺风视野极佳";
      grantReward({
        gold: firstLit ? 150 : 20,
        xp: firstLit ? 65 : 10,
        sound: firstLit ? "legendary" : "buy",
        toast: `🗼 悬崖灯塔已点亮！东南海域 920m 海图迷雾彻底驱散 · 情报：${timeLabel}，东南方跳海跳台正对深蓝晴海！`,
      });
    },
  });

  // Dramatic Cliff-Dive Wooden Springboard overhanging the SE sea cliff toward open deep ocean (736, 0, +16)
  const DIVE_BOARD = {
    x: 660,
    z: -60,
    y: sampleY(660, -60), // ~36.8m
    dirX: 0.7071,
    dirZ: 0.7071,
    rotY: Math.atan2(0.7071, 0.7071),
    splashX: 738,
    splashZ: 18,
  };
  placeAsset("harbor/wooden_jetty", DIVE_BOARD.x + DIVE_BOARD.dirX * 3.0, DIVE_BOARD.z + DIVE_BOARD.dirZ * 3.0, {
    overrideY: DIVE_BOARD.y - 2.2,
    rotY: DIVE_BOARD.rotY,
    scale: 1.0,
  });
  // Walkable plank extension right out over the sea-cliff rim!
  const divePlankGeo = new THREE.BoxGeometry(2.6, 0.28, 8.8);
  const divePlankMat = new THREE.MeshStandardMaterial({ color: 0xb07234, roughness: 0.72 });
  const diveTipStripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.64, 0.30, 0.85),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.35, roughness: 0.45 })
  );
  const diveDeckCenter = {
    x: DIVE_BOARD.x + DIVE_BOARD.dirX * 4.5,
    y: DIVE_BOARD.y + 0.45,
    z: DIVE_BOARD.z + DIVE_BOARD.dirZ * 4.5,
  };
  const diveDeck = new THREE.Mesh(divePlankGeo, divePlankMat);
  diveDeck.position.set(diveDeckCenter.x, diveDeckCenter.y, diveDeckCenter.z);
  diveDeck.rotation.y = DIVE_BOARD.rotY;
  diveDeck.castShadow = true;
  diveTipStripe.position.set(0, 0.02, 3.9);
  diveDeck.add(diveTipStripe);
  lighthouseGroup.add(diveDeck);
  disposableGeos.push(divePlankGeo, diveTipStripe.geometry);
  disposableMats.push(divePlankMat, diveTipStripe.material);
  trackColliderBox("cliff_dive_board", diveDeckCenter.x, diveDeckCenter.y - 0.14, diveDeckCenter.z, 2.8, 0.36, 9.0, DIVE_BOARD.rotY, {
    walkable: true,
    type: BuildingPartType.FLOOR,
  });

  const DIVE_TIP = {
    x: DIVE_BOARD.x + DIVE_BOARD.dirX * 8.2,
    y: diveDeckCenter.y + 0.18,
    z: DIVE_BOARD.z + DIVE_BOARD.dirZ * 8.2,
  };

  // =======================================================================
  // F. SKATEBOARD RACKS, JUMP RAMPS & STREAM RAFT LAUNCH DOCKS
  // =======================================================================

  const funPropsGroup = new THREE.Group();
  funPropsGroup.name = "continent_fun_rides_props";
  group.add(funPropsGroup);

  const skateRamps = [];
  const rampIndices = [16, 34, 52, 74, 96, 118];
  const rampGeo = new THREE.BoxGeometry(6.4, 0.45, 5.2);
  const rampMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x78350f, emissiveIntensity: 0.22, roughness: 0.52 });
  disposableGeos.push(rampGeo);
  disposableMats.push(rampMat);

  for (const rIdx of rampIndices) {
    const sp = compiledSkatePath.samples[rIdx];
    const ry = sampleY(sp.x, sp.z);
    const yaw = Math.atan2(sp.tx, sp.tz);
    const ramp = new THREE.Mesh(rampGeo, rampMat);
    ramp.position.set(sp.x, ry + 0.42, sp.z);
    ramp.rotation.order = "YXZ";
    ramp.rotation.y = yaw;
    ramp.rotation.x = -0.22; // tilts upward along downhill travel for clean big-air pop!
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    funPropsGroup.add(ramp);
    skateRamps.push({ x: sp.x, z: sp.z, r: 4.4, cooldown: 0 });
  }

  // Skateboard Start Racks & Beach Finish Arch
  for (const st of HIGHLANDS_SKATE_STATIONS) {
    const sy = sampleY(st.x, st.z);
    if (st.kind === "rack") {
      placeAsset("props/wooden_fence", st.x, st.z, { overrideY: sy, rotY: st.yaw, scale: 1.1 });
      const displayBoard = buildSkateboardMesh();
      displayBoard.position.set(st.x, sy + 0.72, st.z);
      displayBoard.rotation.set(0.35, st.yaw, 0.15);
      funPropsGroup.add(displayBoard);
      const markerRing = new THREE.Mesh(
        new THREE.RingGeometry(1.4, 1.85, 24),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
      );
      markerRing.rotation.x = -Math.PI / 2;
      markerRing.position.set(st.x, sy + 0.08, st.z);
      funPropsGroup.add(markerRing);
      disposableGeos.push(markerRing.geometry);
      disposableMats.push(markerRing.material);
    } else {
      // Sunny Beach Finish Archway!
      placeAsset("town/stone_archway_stairs", st.x, st.z, { overrideY: sy, rotY: 0.15, scale: 1.15 });
    }
  }

  // Stream Raft Launch Docks (Headwaters & Emerald Pool)
  for (const dock of HIGHLANDS_RAFT_DOCKS) {
    const dy = sampleY(dock.dockX, dock.dockZ);
    const launchSt = ctx.sampleStreamAt(dock.launchX, dock.launchZ, 12);
    const fdx = launchSt?.flowDirX ?? 0.5;
    const fdz = launchSt?.flowDirZ ?? 0.8;
    const yawFlow = Math.atan2(fdx, fdz);
    const bowYaw = -Math.atan2(fdx, -fdz);
    placeAsset("props/farm_supply_crates", dock.dockX - 1.6, dock.dockZ, { overrideY: dy, rotY: yawFlow, scale: 0.88 });
    placeAsset("props/street_lamp", dock.dockX + 1.8, dock.dockZ - 1.2, { overrideY: dy, rotY: yawFlow, scale: 0.95 });
    const mooredRaft = buildRaftMesh();
    mooredRaft.position.set(dock.launchX, (launchSt?.waterY ?? dy) + 0.05, dock.launchZ);
    mooredRaft.rotation.y = bowYaw;
    funPropsGroup.add(mooredRaft);
  }

  // =======================================================================
  // G. RIDE & FUN PHYSICS ENGINE (SKATEBOARD, RAFT, WINDMILL BLADE, CLIFF DIVE)
  // =======================================================================

  const activeBoardMesh = buildSkateboardMesh();
  activeBoardMesh.visible = false;
  const activeRaftMesh = buildRaftMesh();
  activeRaftMesh.visible = false;

  // Lightweight particle trail pool (dust/sparks for skateboard, whitewater foam for raft)
  const TRAIL_COUNT = 26;
  const trailPool = [];
  const trailGeo = new THREE.SphereGeometry(0.24, 6, 6);
  const trailMatDust = new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.72, depthWrite: false });
  const trailMatFoam = new THREE.MeshBasicMaterial({ color: 0xe0f7ff, transparent: true, opacity: 0.78, depthWrite: false });
  disposableGeos.push(trailGeo);
  disposableMats.push(trailMatDust, trailMatFoam);
  for (let i = 0; i < TRAIL_COUNT; i++) {
    const m = new THREE.Mesh(trailGeo, trailMatDust);
    m.visible = false;
    group.add(m);
    trailPool.push({ mesh: m, life: 0, maxLife: 0.5, vx: 0, vy: 0, vz: 0 });
  }
  let trailCursor = 0;
  const emitTrail = (x, y, z, vx, vy, vz, isWater = false) => {
    const p = trailPool[trailCursor];
    trailCursor = (trailCursor + 1) % TRAIL_COUNT;
    p.mesh.material = isWater ? trailMatFoam : trailMatDust;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(0.85);
    p.mesh.visible = true;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0.45;
    p.maxLife = 0.45;
  };

  const ride = {
    mode: "none", // "none" | "skateboard" | "raft" | "windmill_blade" | "cliff_dive"
    speed: 0,
    yaw: 0,
    airY: 0,
    airVel: 0,
    airTime: 0,
    combo: 0,
    comboTimer: 0,
    trickSpin: 0,
    maxKmh: 0,
    runStartAt: 0,
    finishAwarded: false,
    // Rafting specific
    rocksDodged: 0,
    nearMissCd: 0,
    bumpCd: 0,
    // Windmill blade ride specific
    bladeIdx: 0,
    bladeHoldT: 0,
    bladeReleaseCd: 0,
    // Cliff dive specific
    diveT: 0,
    diveDur: 2.35,
    diveStart: new THREE.Vector3(),
    diveTarget: new THREE.Vector3(),
    // Live references
    player: null,
    moveYaw: 0,
    lastFocusPos: { x: 0, y: 1.85, z: -54 },
  };

  let activeInteractable = null;

  const setSpeedLines = (ratio01) => {
    if (typeof window === "undefined") return;
    const sf = window.__SPEED_FEEDBACK__;
    if (!sf) return;
    const canvas = document.getElementById("speed-lines-overlay");
    if (canvas && ratio01 > 0.1) {
      canvas.style.display = "block";
    }
  };

  const triggerOceanSwimHandoff = () => {
    if (typeof window === "undefined") return;
    setTimeout(() => {
      try {
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", key: "g", bubbles: true }));
      } catch {}
    }, 30);
  };

  const attachMeshToPlayer = (mesh, player, visible) => {
    if (!player?.bodyPivot) return;
    if (visible) {
      if (mesh.parent !== player.bodyPivot) player.bodyPivot.add(mesh);
      mesh.visible = true;
    } else {
      mesh.visible = false;
      if (mesh.parent) mesh.parent.remove(mesh);
    }
  };

  const startSkateboard = (station = null) => {
    const p = ride.player;
    if (!p) {
      events.emit("toast", { msg: "🛹 请先走动一步再启用山地滑板！", kind: "info" });
      return;
    }
    if (ride.mode === "skateboard") {
      stopRide("已收起山地滑板");
      return;
    }
    if (ride.mode !== "none") stopRide();

    ride.mode = "skateboard";
    ride.airY = 0;
    ride.airVel = 0;
    ride.airTime = 0;
    ride.combo = 0;
    ride.comboTimer = 0;
    ride.trickSpin = 0;
    ride.maxKmh = 0;
    ride.finishAwarded = false;
    ride.runStartAt = Date.now();
    p.isSitting = false;

    if (station) {
      const roadNearest = nearestOnPath(compiledSkatePath, station.x, station.z).sample;
      p.position.set(roadNearest.x, sampleY(roadNearest.x, roadNearest.z), roadNearest.z);
      ride.yaw = Math.atan2(roadNearest.tx, -roadNearest.tz);
      ride.speed = 11.5;
    } else {
      ride.yaw = p.facingYaw || 0;
      ride.speed = 9.5;
    }
    p.facingYaw = ride.yaw;
    p.targetFacingYaw = ride.yaw;

    attachMeshToPlayer(activeRaftMesh, p, false);
    attachMeshToPlayer(activeBoardMesh, p, true);
    activeBoardMesh.position.set(0, -0.02, 0);

    try {
      audio.init();
      audio.play("whoosh");
    } catch {}
    events.emit("toast", {
      msg: "🛹 已踏上山地滑板！顺着盘山道冲向阳光大沙滩！A/D 压弯 · W 伏身加速 · Space 腾空连跳 · B/V 离板",
      kind: "gold",
    });
  };

  const startRafting = (dock) => {
    const p = ride.player;
    if (!p) {
      events.emit("toast", { msg: "🛶 请先走动一步再启航漂流！", kind: "info" });
      return;
    }
    if (ride.mode !== "none") stopRide();

    const st = ctx.sampleStreamAt(dock.launchX, dock.launchZ, 18);
    const wy = st?.waterY ?? sampleY(dock.launchX, dock.launchZ);
    p.position.set(dock.launchX, wy + 0.15, dock.launchZ);
    p.root.position.copy(p.position);
    // CRITICAL: keeps main.js:5992 from prematurely ejecting the raft into freestyle swimming mid-stream!
    p.isSitting = true;
    p.jumpY = 0;
    p.jumpVel = 0;

    ride.mode = "raft";
    ride.speed = 11.8;
    ride.yaw = Math.atan2(st?.flowDirX ?? 0.6, -(st?.flowDirZ ?? 0.7));
    ride.airY = 0;
    ride.airVel = 0;
    ride.airTime = 0;
    ride.combo = 0;
    ride.comboTimer = 0;
    ride.maxKmh = 0;
    ride.rocksDodged = 0;
    ride.nearMissCd = 0;
    ride.bumpCd = 0;
    ride.runStartAt = Date.now();

    attachMeshToPlayer(activeBoardMesh, p, false);
    attachMeshToPlayer(activeRaftMesh, p, true);
    activeRaftMesh.position.set(0, -0.14, 0);

    try {
      audio.init();
      audio.play("splash", { strength: 0.9 });
    } catch {}
    events.emit("toast", {
      msg: `🛶 【${dock.name}】启航！A/D 避开溪石 · W 加速划桨 · Space 飞跃小落差 · 冲出河口直入大海！`,
      kind: "gold",
    });
  };

  const startCliffDive = () => {
    const p = ride.player;
    if (!p) return;
    if (ride.mode !== "none") stopRide();

    ride.mode = "cliff_dive";
    ride.diveT = 0;
    ride.diveDur = 2.35;
    ride.diveStart.set(DIVE_TIP.x, DIVE_TIP.y, DIVE_TIP.z);
    ride.diveTarget.set(DIVE_BOARD.splashX, 0.2, DIVE_BOARD.splashZ);
    ride.yaw = Math.atan2(DIVE_BOARD.dirX, -DIVE_BOARD.dirZ);
    p.isSitting = false;
    p.position.copy(ride.diveStart);

    try {
      audio.init();
      audio.play("whoosh");
    } catch {}
    events.emit("toast", { msg: "🦅 悬崖纵身跃海！35 米高空优雅俯冲入海，无缝衔接游泳与冲浪！", kind: "gold" });
  };

  const stopRide = (toastMsg = "", { placeOnSafeBank = false, splashToSea = false } = {}) => {
    const prevMode = ride.mode;
    const p = ride.player;
    ride.mode = "none";
    ride.speed = 0;
    ride.airY = 0;
    ride.airVel = 0;
    ride.combo = 0;
    ride.trickSpin = 0;

    if (p) {
      p.isSitting = false;
      p.bodyPivot.rotation.set(0, 0, 0);
      p.bodyPivot.position.y = 0;
      attachMeshToPlayer(activeBoardMesh, p, false);
      attachMeshToPlayer(activeRaftMesh, p, false);

      if (placeOnSafeBank && prevMode === "raft") {
        // Place cleanly on nearest dry grassy bank beside stream!
        const st = ctx.sampleStreamAt(p.position.x, p.position.z, 20);
        if (st) {
          const nx = -st.flowDirZ;
          const nz = st.flowDirX;
          for (const side of [1, -1]) {
            const bx = st.centerX + nx * side * (st.halfWidth + 4.2);
            const bz = st.centerZ + nz * side * (st.halfWidth + 4.2);
            const bg = ctx.sampleHeight(bx, bz);
            if (bg?.valid) {
              p.position.set(bx, bg.y, bz);
              p.root.position.copy(p.position);
              break;
            }
          }
        }
      }
      if (!splashToSea && prevMode !== "cliff_dive") {
        const g = ctx.sampleHeight(p.position.x, p.position.z);
        if (g?.valid) {
          p.position.y = Math.max(g.y, p.position.y);
          p.root.position.copy(p.position);
        }
      }
    }

    hudOverlay.setRideState({ visible: false });
    setSpeedLines(0);

    if (toastMsg) {
      events.emit("toast", { msg: toastMsg, kind: "info" });
    }
    if (splashToSea) {
      triggerOceanSwimHandoff();
    }
  };

  // Register Skateboard Rack & Raft Dock & Cliff Dive Interactables
  for (const st of HIGHLANDS_SKATE_STATIONS) {
    if (st.kind !== "rack") continue;
    interactables.push({
      id: st.id,
      kind: "skate_rack",
      x: st.x,
      z: st.z,
      radius: 6.2,
      prompt: `🛹 ${st.name} · 按 B 上滑板冲刺（或按 V 随时切换）`,
      onInteract: () => startSkateboard(st),
    });
  }
  for (const dock of HIGHLANDS_RAFT_DOCKS) {
    interactables.push({
      id: dock.id,
      kind: "raft_dock",
      x: dock.dockX,
      z: dock.dockZ,
      radius: 7.2,
      prompt: `🛶 ${dock.name} · 按 B 启航漂流直入大海`,
      onInteract: () => startRafting(dock),
    });
  }
  interactables.push({
    id: "cliff_dive_springboard",
    kind: "cliff_dive",
    x: DIVE_TIP.x,
    z: DIVE_TIP.z,
    radius: 6.2,
    prompt: "🦅 悬崖跳海跳台（落差 35m）· 按 B 纵身跃入海面",
    onInteract: () => startCliffDive(),
  });

  interactables.push({
    id: "windmill_blade_grab_deck",
    kind: "windmill_blade_jump",
    x: boardDeckPos.x,
    y: HERO_WINDMILL.y + 3.45,
    z: boardDeckPos.z,
    radius: 3.6,
    prompt: "🌀 风车起跳台 · 按 B 或跳向旋转叶片借力升空！",
    onInteract: () => {
      const p = ride.player;
      if (!p || ride.mode !== "none") return;
      // Pick the currently lowest ascending blade so grabbing feels instant & responsive!
      let bestBi = 0;
      let bestScore = Infinity;
      for (let bi = 0; bi < 4; bi++) {
        const bp = getWindmillBladeWorldPos(bi);
        const theta = HERO_WINDMILL.angle + bi * (Math.PI * 0.5);
        const ascending = -Math.cos(theta) >= -0.25;
        const score = bp.y + (ascending ? 0 : 8.0);
        if (score < bestScore) {
          bestScore = score;
          bestBi = bi;
        }
      }
      ride.mode = "windmill_blade";
      ride.bladeIdx = bestBi;
      ride.bladeHoldT = 0;
      p.jumpY = 0;
      p.jumpVel = 0;
      try { audio.play("whoosh"); } catch {}
      events.emit("toast", { msg: "🌀 已抓稳风车叶片上升中！升至高处按 Space 一跃登上云端石台！", kind: "gold" });
    },
  });

  // Helper: compute world position of hero windmill's 4 blade footholds
  const getWindmillBladeWorldPos = (bladeIdx) => {
    const theta = HERO_WINDMILL.angle + bladeIdx * (Math.PI * 0.5);
    const r = HERO_WINDMILL.bladeRadius * 0.84;
    const lx = Math.cos(theta) * r;
    const ly = HERO_WINDMILL.hubLocal.y + Math.sin(theta) * r;
    const lz = HERO_WINDMILL.hubLocal.z + 0.35;
    return wmToWorld(lx, ly, lz);
  };

  const handleRideJump = () => {
    if (ride.mode === "skateboard") {
      if (ride.airY <= 0.05 && ride.airVel <= 0) {
        ride.airVel = 12.2 + Math.min(3.5, ride.speed * 0.12);
        ride.airTime = 0;
        ride.combo += 1;
        ride.comboTimer = 4.2;
        ride.speed = Math.min(36, ride.speed + 2.2);
        try { audio.play("whoosh"); } catch {}
        return true;
      }
      // Mid-air 360° grab trick spin!
      if (ride.airY > 0.65 && ride.trickSpin <= 0.1) {
        ride.trickSpin = Math.PI * 2;
        ride.combo += 1;
        ride.comboTimer = 4.5;
        try { audio.play("plip"); } catch {}
        events.emit("toast", { msg: `🌀 空中 360° 转体！连跳 x${ride.combo}！`, kind: "gold" });
        return true;
      }
      return true;
    }

    if (ride.mode === "raft") {
      if (ride.airY <= 0.05 && ride.airVel <= 0) {
        ride.airVel = 9.8;
        ride.combo += 1;
        ride.comboTimer = 4.0;
        try { audio.play("splash", { strength: 0.65 }); } catch {}
      }
      return true;
    }

    if (ride.mode === "windmill_blade") {
      const p = ride.player;
      ride.mode = "none";
      ride.bladeReleaseCd = 0.9;
      if (p) {
        // Launch neatly toward the Sky Reward Platform when near the top of the blade arc!
        const toSkyX = skyPlatSpec.x - p.position.x;
        const toSkyZ = skyPlatSpec.z - p.position.z;
        const distSky = Math.hypot(toSkyX, toSkyZ);
        if (p.position.y >= HERO_WINDMILL.y + 7.2 && distSky < 14.0) {
          p.position.set(skyPlatSpec.x - 1.2, skyPlatSpec.overrideY, skyPlatSpec.z + 1.0);
          p.jumpY = 1.1;
          p.jumpVel = 3.2;
          p.root.position.set(p.position.x, p.position.y + p.jumpY, p.position.z);
          try { audio.play("buy"); } catch {}
          events.emit("toast", { msg: "🌀 漂亮的风车跳跃！已成功登上云端奖励石台，快按 B 开启秘宝箱！", kind: "gold" });
        } else {
          p.jumpVel = 9.5;
          p.jumpY = Math.max(p.jumpY, 0.1);
          try { audio.play("whoosh"); } catch {}
        }
      }
      hudOverlay.setRideState({ visible: false });
      return true;
    }

    return false;
  };

  const triggerPrimaryAction = () => {
    if (ride.mode === "skateboard") {
      stopRide("🛹 已收起山地滑板");
      return true;
    }
    if (ride.mode === "raft") {
      stopRide("🛶 已靠岸收起漂流木筏", { placeOnSafeBank: true });
      return true;
    }
    if (ride.mode === "windmill_blade") {
      handleRideJump();
      return true;
    }
    if (activeInteractable && typeof activeInteractable.onInteract === "function") {
      activeInteractable.onInteract();
      return true;
    }
    return false;
  };

  const hudOverlay = new HighlandsHudOverlay({
    onInteract: () => triggerPrimaryAction(),
    onJump: () => handleRideJump(),
    onDismount: () => {
      if (ride.mode === "raft") stopRide("🛶 已靠岸收起漂流木筏", { placeOnSafeBank: true });
      else if (ride.mode !== "none") stopRide("已离开当前娱乐模式");
    },
  });

  // Capture-phase keyboard handler: intercepts B / V / Space cleanly ONLY when relevant to Highlands!
  const onKeyDownCapture = (e) => {
    if (e.repeat) return;
    if (isEditableInput(e.target)) return;
    if (typeof window !== "undefined" && window.__isWorldInputBlocked?.()) return;
    if (!machine.is(Phase.IDLE)) return;

    // Hotkey V: quick-toggle Mountain Skateboard anywhere on Central Continent!
    if (e.code === "KeyV") {
      if (!S.world?.onIsland) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      startSkateboard(null);
      return;
    }

    // Space during active ride mode (Skate Ollie / Raft Hop / Windmill Blade Jump)
    if ((e.code === "Space" || e.key === " ") && ride.mode !== "none") {
      e.preventDefault();
      e.stopImmediatePropagation();
      handleRideJump();
      return;
    }

    // B key: dismount active ride OR trigger nearest Highlands POI without colliding with Magic Book!
    if (e.code === "KeyB") {
      if (ride.mode !== "none" || activeInteractable) {
        if (typeof window !== "undefined") window.__lastKeyBTime = 0;
        e.preventDefault();
        e.stopImmediatePropagation();
        triggerPrimaryAction();
      }
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("keydown", onKeyDownCapture, true);
  }

  // Controller interface wired to PlayerController.prototype hook
  const controller = {
    attachLivePlayer(player, opts) {
      ride.player = player;
      if (typeof opts?.moveYaw === "number") ride.moveYaw = opts.moveYaw;
    },

    isOverridingPlayer() {
      return ride.mode !== "none";
    },

    handlePlayerHop() {
      if (ride.mode !== "none") return handleRideJump();
      return false;
    },

    postWalkCheck(player, dt) {
      if (!S.world?.onIsland) return;
      if (ride.bladeReleaseCd > 0) ride.bladeReleaseCd = Math.max(0, ride.bladeReleaseCd - dt);

      // 1) Auto-mount Windmill Blade when jumping/stepping near an ascending blade tip!
      if (ride.bladeReleaseCd <= 0) {
        const distWm = Math.hypot(player.position.x - HERO_WINDMILL.x, player.position.z - HERO_WINDMILL.z);
        if (distWm < 9.5 && player.position.y >= HERO_WINDMILL.y + 1.8) {
          const footY = player.position.y + player.jumpY;
          for (let bi = 0; bi < 4; bi++) {
            const bp = getWindmillBladeWorldPos(bi);
            const theta = HERO_WINDMILL.angle + bi * (Math.PI * 0.5);
            // Blade is ascending when d(sin(theta))/dt > 0 (since angle decreases by omega*dt, cos(theta) < 0 ascends!)
            const vySign = -Math.cos(theta) * HERO_WINDMILL.omega;
            const d3 = Math.hypot(player.position.x - bp.x, footY - bp.y, player.position.z - bp.z);
            if (d3 < 2.85 && vySign > -0.25 && bp.y < HERO_WINDMILL.y + 11.4) {
              ride.mode = "windmill_blade";
              ride.bladeIdx = bi;
              ride.bladeHoldT = 0;
              player.jumpY = 0;
              player.jumpVel = 0;
              try { audio.play("whoosh"); } catch {}
              events.emit("toast", { msg: "🌀 踩上风车叶片正在上升！升至最高点按 Space 跃上云端石台！", kind: "gold" });
              break;
            }
          }
        }
      }

      // 2) Auto-trigger Cliff Dive if player runs/jumps straight off the sea-facing tip of the springboard!
      const dTip = Math.hypot(player.position.x - DIVE_TIP.x, player.position.z - DIVE_TIP.z);
      if (dTip < 2.2 && player.jumpY > 0.25 && player.keys?.w) {
        startCliffDive();
      }
    },

    stepActiveRide(player, dt, opts = {}) {
      const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
      const keys = player.keys || {};

      // ----- MODE 1: MOUNTAIN SKATEBOARDING -----
      if (ride.mode === "skateboard") {
        // Steering & carving (A = turn left -> -yaw, D = turn right -> +yaw)
        let steer = 0;
        if (keys.a) steer -= 1;
        if (keys.d) steer += 1;
        const steerRate = ride.airY > 0.1 ? 1.55 : 2.35;
        ride.yaw += steer * steerRate * safeDt;

        const fwdX = Math.sin(ride.yaw);
        const fwdZ = -Math.cos(ride.yaw);

        // Real terrain slope projection (downhill accelerates effortlessly!)
        const info = ctx.sampleSurfaceInfo(player.position.x, player.position.z);
        const surfAhead = ctx.sampleSurfaceInfo(player.position.x + fwdX * 2.2, player.position.z + fwdZ * 2.2);
        const slopeDown = (info.y - surfAhead.y) / 2.2; // positive when heading downhill!

        // Gentle carving assist along MOUNTAIN_SKATE_ROAD when riding on the graded switchback road
        const roadNear = nearestOnPath(compiledSkatePath, player.position.x, player.position.z);
        const onSkateRoad = info.roadMask > 0.3 && roadNear.dist < 14.0;
        if (onSkateRoad && steer === 0 && ride.airY <= 0.05) {
          const roadYaw = Math.atan2(roadNear.sample.tx, -roadNear.sample.tz);
          let dyaw = roadYaw - ride.yaw;
          while (dyaw > Math.PI) dyaw -= Math.PI * 2;
          while (dyaw < -Math.PI) dyaw += Math.PI * 2;
          if (Math.abs(dyaw) < 1.1) {
            ride.yaw += dyaw * Math.min(1, safeDt * 1.45);
          }
        }

        // Acceleration model: downhill gravity + W tuck pump + Shift kick-push + S powerslide brake
        let accel = slopeDown * 28.0;
        if (keys.w) accel += onSkateRoad ? 11.5 : 8.5;
        if (keys.shift) accel += 6.5;
        if (keys.s) accel -= 19.0;
        // Rolling drag
        const drag = onSkateRoad ? 0.12 : 0.24;
        ride.speed = clamp(ride.speed + (accel - ride.speed * drag) * safeDt, 0, 35.5);
        if (keys.w && ride.speed < 9.5) ride.speed = lerp(ride.speed, 10.5, safeDt * 3.0);

        const stepX = Math.sin(ride.yaw) * ride.speed * safeDt;
        const stepZ = -Math.cos(ride.yaw) * ride.speed * safeDt;
        const nextX = clamp(player.position.x + stepX, -980, 980);
        const nextZ = clamp(player.position.z + stepZ, -1400, 60);

        const nextInfo = ctx.sampleSurfaceInfo(nextX, nextZ);

        // Seamless ocean surf handoff if blasting straight past Sunny Grand Beach into the sea!
        if (nextInfo.coastSD > 1.2) {
          player.position.set(nextX, 0.4, nextZ);
          player.root.position.copy(player.position);
          stopRide("🌊 滑板一路冲进阳光大海！自动切入自由游泳与冲浪！", { splashToSea: true });
          return;
        }

        // Prevent riding into steep unwalkable alpine walls (slide smoothly instead of sticking)
        if (!nextInfo.walkable && nextInfo.surfaceType === "steep_cliff" && ride.airY <= 0.1) {
          ride.speed *= 0.65;
        } else {
          player.position.x = nextX;
          player.position.z = nextZ;
        }

        // Check Switchback Jump Ramps along MOUNTAIN_SKATE_ROAD!
        for (const r of skateRamps) {
          if (r.cooldown > 0) r.cooldown = Math.max(0, r.cooldown - safeDt);
          if (r.cooldown <= 0 && Math.hypot(player.position.x - r.x, player.position.z - r.z) < r.r && ride.airY < 0.8) {
            r.cooldown = 2.0;
            ride.airVel = Math.max(ride.airVel, 14.5);
            ride.speed = Math.min(36.0, ride.speed + 5.5);
            ride.combo += 1;
            ride.comboTimer = 5.0;
            try { audio.play("whoosh"); } catch {}
            events.emit("toast", { msg: `🔥 飞跃盘山跳台！速度飙升 · 连跳 x${ride.combo}！`, kind: "gold" });
          }
        }

        // Vertical jump / crest-launch physics
        const groundY = Math.max(0.15, nextInfo.y);
        if (ride.airY > 0 || ride.airVel > 0) {
          ride.airTime += safeDt;
          const prevWorldY = player.position.y + ride.airY;
          const nextWorldY = prevWorldY + ride.airVel * safeDt;
          ride.airVel -= 22.0 * safeDt;
          if (nextWorldY <= groundY) {
            ride.airY = 0;
            ride.airVel = 0;
            player.position.y = groundY;
            player.squash = 0.78;
            if (ride.airTime > 0.35) {
              ride.speed = Math.min(36.0, ride.speed + 2.8);
              emitTrail(player.position.x, groundY + 0.25, player.position.z, -stepX * 3, 2.2, -stepZ * 3, false);
            }
            ride.airTime = 0;
          } else {
            player.position.y = groundY;
            ride.airY = nextWorldY - groundY;
          }
        } else {
          // Natural crest pop when cresting a sharp downhill drop at high speed!
          const dropGap = player.position.y - groundY;
          if (dropGap > 0.55 && ride.speed > 17.0) {
            ride.airY = dropGap;
            ride.airVel = 3.2;
          } else {
            player.position.y = lerp(player.position.y, groundY, 1 - Math.exp(-18 * safeDt));
          }
        }

        if (ride.comboTimer > 0) {
          ride.comboTimer -= safeDt;
          if (ride.comboTimer <= 0) ride.combo = 0;
        }
        if (ride.trickSpin > 0) {
          ride.trickSpin = Math.max(0, ride.trickSpin - safeDt * 9.5);
        }

        // Sync player visuals & dynamic skateboard lean/wheel spin
        player.facingYaw = ride.yaw;
        player.targetFacingYaw = ride.yaw;
        player.jumpY = ride.airY;
        player.root.position.set(player.position.x, player.position.y + ride.airY, player.position.z);
        player.root.rotation.y = -ride.yaw + ride.trickSpin;
        player.bodyPivot.position.y = 0.22;
        player.bodyPivot.rotation.z = lerp(player.bodyPivot.rotation.z, -steer * 0.28, safeDt * 10);
        player.bodyPivot.rotation.x = lerp(player.bodyPivot.rotation.x, clamp(-slopeDown * 0.65, -0.35, 0.35), safeDt * 10);
        if (activeBoardMesh.userData.wheels) {
          for (const w of activeBoardMesh.userData.wheels) w.rotation.x -= ride.speed * safeDt * 3.2;
        }
        if (player.mixer) player.mixer.update(safeDt);

        // Emit golden carving sparks/dust at speed
        if (ride.airY <= 0.05 && ride.speed > 10 && Math.random() < (keys.s ? 0.85 : 0.42)) {
          emitTrail(
            player.position.x + (Math.random() - 0.5) * 0.4,
            player.position.y + 0.14,
            player.position.z + (Math.random() - 0.5) * 0.4,
            (Math.random() - 0.5) * 1.6,
            0.8 + Math.random() * 1.2,
            (Math.random() - 0.5) * 1.6,
            false
          );
        }

        const kmh = Math.round(ride.speed * 3.6);
        if (kmh > ride.maxKmh) ride.maxKmh = kmh;
        setSpeedLines(clamp((ride.speed - 14) / 20, 0, 1));

        // Check Sunny Grand Beach Finish Arch completion!
        const finishSt = HIGHLANDS_SKATE_STATIONS[3];
        if (!ride.finishAwarded && Math.hypot(player.position.x - finishSt.x, player.position.z - finishSt.z) < 16.0 && ride.maxKmh >= 45) {
          ride.finishAwarded = true;
          const hs = ensureHighlandsState();
          hs.skateRuns += 1;
          hs.skateBestKmh = Math.max(hs.skateBestKmh, ride.maxKmh);
          hs.skateBestCombo = Math.max(hs.skateBestCombo, ride.combo);
          grantReward({
            gold: 110 + ride.combo * 15,
            xp: 55,
            sound: "legendary",
            toast: `🏁 冲抵阳光大沙滩终点！极速 ${ride.maxKmh} km/h · 最高连跳 x${Math.max(1, ride.combo)}！+${110 + ride.combo * 15} 金币！`,
          });
        }

        hudOverlay.setRideState({
          visible: true,
          title: "🛹 山地滑板冲刺",
          speedText: `${kmh} km/h`,
          subText: `${ride.combo > 0 ? `🔥 连跳 x${ride.combo} · ` : ""}${onSkateRoad ? "盘山大道加速中" : "野坡自由滑行"} · 极速 ${ride.maxKmh} km/h`,
          jumpLabel: "⬆️ 腾空/转体 (Space)",
          exitLabel: "↩️ 离板 (B / V)",
        });
        return;
      }

      // ----- MODE 2: MOUNTAIN STREAM RAFTING -----
      if (ride.mode === "raft") {
        // Keep main.js stream auto-swim suppressed while rafting in the channel!
        player.isSitting = true;
        if (ride.nearMissCd > 0) ride.nearMissCd = Math.max(0, ride.nearMissCd - safeDt);
        if (ride.bumpCd > 0) ride.bumpCd = Math.max(0, ride.bumpCd - safeDt);

        const st = ctx.sampleStreamAt(player.position.x, player.position.z, 34);
        const coastSD = ctx.sampleCoastSignedDist(player.position.x, player.position.z);

        // Seamless Estuary-to-Ocean Handoff!
        if (!st || (coastSD > 10.5 && (st.waterY ?? 0) <= 0.35) || player.position.z >= -6) {
          const hs = ensureHighlandsState();
          hs.raftRuns += 1;
          hs.raftBestKmh = Math.max(hs.raftBestKmh, ride.maxKmh);
          const rewardGold = 120 + ride.rocksDodged * 12 + ride.combo * 10;
          // Push cleanly into deep turquoise estuary mouth water before triggering native swim/surf!
          const exitX = clamp(player.position.x, 438, 466);
          const exitZ = Math.max(player.position.z + 10, 8);
          player.position.set(exitX, 0.3, exitZ);
          player.root.position.copy(player.position);
          grantReward({
            gold: rewardGold,
            xp: 65,
            sound: "legendary",
            toast: `🌊 冲出溪口直入晴朗大海！极速 ${ride.maxKmh} km/h · 闪避溪石 ${ride.rocksDodged} 次 · +${rewardGold} 金币！无缝切入游泳/冲浪！`,
          });
          stopRide("", { splashToSea: true });
          return;
        }

        // Downstream flow tangent + left/right rapid carving!
        const fx = st.flowDirX;
        const fz = st.flowDirZ;
        const rightX = -fz;
        const rightZ = fx;

        let lateralCmd = 0;
        if (keys.a) lateralCmd -= 1;
        if (keys.d) lateralCmd += 1;

        const targetFlowSpeed = clamp(
          13.2 + (st.waterY > 25 ? 4.2 : 2.2) + (keys.w ? 5.2 : 0) - (keys.s ? 4.8 : 0) + ride.combo * 0.7,
          6.8,
          24.0
        );
        ride.speed = lerp(ride.speed, targetFlowSpeed, safeDt * 3.8);

        let nextX = player.position.x + (fx * ride.speed + rightX * lateralCmd * 8.4) * safeDt;
        let nextZ = player.position.z + (fz * ride.speed + rightZ * lateralCmd * 8.4) * safeDt;

        // Soft hydraulic cushion keeping raft comfortably inside channel banks (NEVER stuck!)
        const nextSt = ctx.sampleStreamAt(nextX, nextZ, 30) || st;
        const offX = nextX - nextSt.centerX;
        const offZ = nextZ - nextSt.centerZ;
        const signedLat = offX * rightX + offZ * rightZ;
        const maxLat = Math.max(2.2, nextSt.halfWidth * 0.76);
        if (Math.abs(signedLat) > maxLat) {
          const clampedLat = Math.sign(signedLat) * maxLat;
          const pull = clampedLat - signedLat;
          nextX += rightX * pull * 0.85;
          nextZ += rightZ * pull * 0.85;
        }

        // Mid-stream boulder collision + exciting near-miss dodge bonus!
        for (const rock of streamObstacles) {
          const dx = nextX - rock.x;
          const dz = nextZ - rock.z;
          const d = Math.hypot(dx, dz);
          if (d < rock.r + 0.95 && ride.airY < 1.1) {
            // Playful bouncy deflection (zero death / zero lock-up)
            const inv = d > 0.01 ? 1 / d : 1;
            nextX = rock.x + dx * inv * (rock.r + 1.05);
            nextZ = rock.z + dz * inv * (rock.r + 1.05);
            ride.speed = Math.max(7.2, ride.speed * 0.68);
            if (ride.bumpCd <= 0) {
              ride.bumpCd = 0.9;
              try { audio.play("splash", { strength: 0.9 }); } catch {}
              emitTrail(nextX, nextSt.waterY + 0.4, nextZ, dx * 2, 3.0, dz * 2, true);
            }
          } else if (d < rock.r + 3.4 && d >= rock.r + 1.1 && ride.nearMissCd <= 0) {
            ride.nearMissCd = 1.6;
            ride.rocksDodged += 1;
            ride.speed = Math.min(24.5, ride.speed + 2.4);
            try { audio.play("plip"); } catch {}
          }
        }

        // Cascade mini-drop automatic leap!
        for (const drop of streamDrops) {
          if (drop.cooldown > 0) drop.cooldown = Math.max(0, drop.cooldown - safeDt);
          if (drop.cooldown <= 0 && Math.hypot(nextX - drop.x, nextZ - drop.z) < drop.r && ride.airY < 0.3) {
            drop.cooldown = 3.0;
            ride.airVel = 10.6;
            ride.combo += 1;
            ride.comboTimer = 5.0;
            ride.speed = Math.min(25.0, ride.speed + 3.0);
            try { audio.play("splash", { strength: 0.85 }); } catch {}
            events.emit("toast", { msg: `🌊 飞跃溪流小落差！激流加速 x${ride.combo}！`, kind: "gold" });
          }
        }

        player.position.x = nextX;
        player.position.z = nextZ;

        const waterY = nextSt.waterY + 0.16;
        if (ride.airY > 0 || ride.airVel > 0) {
          ride.airY += ride.airVel * safeDt;
          ride.airVel -= 21.0 * safeDt;
          if (ride.airY <= 0) {
            ride.airY = 0;
            ride.airVel = 0;
            try { audio.play("splash", { strength: 0.75 }); } catch {}
            emitTrail(nextX, waterY + 0.25, nextZ, 0, 2.8, 0, true);
          }
        }
        player.position.y = waterY;

        // Smooth heading & kayak rocking + double-paddle stroke
        const targetYaw = Math.atan2(fx, -fz) + lateralCmd * 0.28;
        let dy = targetYaw - ride.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        ride.yaw += dy * Math.min(1, safeDt * 7.5);

        player.facingYaw = ride.yaw;
        player.targetFacingYaw = ride.yaw;
        player.jumpY = ride.airY;
        player.root.position.set(player.position.x, player.position.y + ride.airY, player.position.z);
        player.root.rotation.y = -ride.yaw;
        player.bodyPivot.position.y = 0.08 + Math.sin(Date.now() * 0.008) * 0.05;
        player.bodyPivot.rotation.z = lerp(player.bodyPivot.rotation.z, -lateralCmd * 0.22, safeDt * 8);
        player.bodyPivot.rotation.x = ride.airY > 0.1 ? -0.18 : 0.05;
        if (activeRaftMesh.userData.paddle) {
          const strokeT = Date.now() * 0.007 * (keys.w ? 1.45 : 1.0);
          activeRaftMesh.userData.paddle.rotation.x = Math.sin(strokeT) * 0.42;
          activeRaftMesh.userData.paddle.rotation.y = Math.cos(strokeT) * 0.35;
        }
        if (player.mixer) player.mixer.update(safeDt);

        if (Math.random() < 0.65) {
          emitTrail(
            nextX - fx * 1.3 + (Math.random() - 0.5) * 0.9,
            waterY + 0.08,
            nextZ - fz * 1.3 + (Math.random() - 0.5) * 0.9,
            -fx * 1.5,
            0.9 + Math.random() * 1.1,
            -fz * 1.5,
            true
          );
        }

        const kmh = Math.round(ride.speed * 3.6);
        if (kmh > ride.maxKmh) ride.maxKmh = kmh;
        setSpeedLines(clamp((ride.speed - 11) / 14, 0, 1));

        // Override main.js seated prompt cleanly when rafting
        hudOverlay.setRideState({
          visible: true,
          title: "🛶 翠谷山溪漂流",
          speedText: `${kmh} km/h`,
          subText: `海拔 ${Math.max(0, Math.round(nextSt.waterY))}m · 避石 ${ride.rocksDodged} · 跃瀑 x${ride.combo} · 冲出河口直入大海！`,
          jumpLabel: "🌊 跃瀑起跳 (Space)",
          exitLabel: "↩️ 靠岸上岸 (B)",
        });
        return;
      }

      // ----- MODE 3: WINDMILL ROTATING BLADE RIDE -----
      if (ride.mode === "windmill_blade") {
        ride.bladeHoldT += safeDt;
        const bp = getWindmillBladeWorldPos(ride.bladeIdx);
        player.position.set(bp.x, bp.y, bp.z);
        player.jumpY = 0;
        player.jumpVel = 0;
        player.root.position.copy(player.position);
        player.root.rotation.y = -HERO_WINDMILL.rotY;
        player.bodyPivot.position.y = 0;
        if (player.mixer) player.mixer.update(safeDt);

        const heightGain = Math.max(0, bp.y - HERO_WINDMILL.y);
        const nearTop = bp.y >= HERO_WINDMILL.y + 8.0;
        hudOverlay.setRideState({
          visible: true,
          title: "🌀 风车叶片上升中",
          speedText: `${heightGain.toFixed(1)}m`,
          subText: nearTop ? "✨ 已达云端高度！立刻按 Space 跃上奖励石台！" : "抓住叶片上升中，升至高处按 Space 跃向石台！",
          jumpLabel: nearTop ? "🌟 立即跃上石台 (Space)" : "⬆️ 提前跳下 (Space)",
          exitLabel: "↩️ 跳下叶片 (B)",
        });

        // Auto-release smoothly if riding past top apex without jumping
        if (ride.bladeHoldT > 5.8) {
          handleRideJump();
        }
        return;
      }

      // ----- MODE 4: SEA-CLIFF DIVE ARC -> SEAMLESS OCEAN SWIM/SURF -----
      if (ride.mode === "cliff_dive") {
        ride.diveT += safeDt;
        const u = clamp(ride.diveT / ride.diveDur, 0, 1);
        const x = lerp(ride.diveStart.x, ride.diveTarget.x, u);
        const z = lerp(ride.diveStart.z, ride.diveTarget.z, u);
        // Smooth high-altitude parabolic leap curving outward over the 35m sea cliff
        const y = lerp(ride.diveStart.y, ride.diveTarget.y, u * u) + Math.sin(u * Math.PI) * 7.5;

        player.position.set(x, y, z);
        player.jumpY = 0;
        player.root.position.set(x, y, z);
        player.root.rotation.y = -ride.yaw;
        player.bodyPivot.rotation.x = u * Math.PI * 2.1; // graceful front-flip dive!
        if (player.mixer) player.mixer.update(safeDt);

        setSpeedLines(0.75);
        hudOverlay.setRideState({
          visible: true,
          title: "🦅 悬崖跳海俯冲",
          speedText: `-${Math.max(0, Math.round(y))}m`,
          subText: "纵身跃入东南晴海，入水后自动衔接自由游泳与冲浪！",
          jumpLabel: "🦅 空中翻腾中",
          exitLabel: "🌊 即将入海",
        });

        if (u >= 1) {
          const hs = ensureHighlandsState();
          hs.cliffDives += 1;
          grantReward({
            gold: 80,
            xp: 40,
            sound: "splash",
            toast: `🌊 完美入水！35m 悬崖跳海达成（累计 ${hs.cliffDives} 次）· +80 金币！已无缝切入海中游泳/冲浪！`,
          });
          stopRide("", { splashToSea: true });
        }
        return;
      }

      // Fallback guard
      void opts;
    },
  };

  _activeHighlandsController = controller;
  installPlayerRideHook();

  // =======================================================================
  // H. PER-FRAME UPDATE (WINDMILL ROTOR, NIGHT LIGHTHOUSE, ANIMALS, PROMPTS)
  // =======================================================================

  const update = (dt, frameContext = {}) => {
    if (!collidersRecompiledOnce && group.parent) {
      collidersRecompiledOnce = true;
      for (const bId of registeredBuildingIds) {
        buildingColliders.recompileBuilding(bId);
      }
    }
    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.05);
    const fp = frameContext.focusPos || ride.lastFocusPos;
    if (fp) ride.lastFocusPos = fp;
    const fx = fp?.x ?? 0;
    const fy = fp?.y ?? 1.85;
    const fz = fp?.z ?? -54;

    // 1. Spin Windmill Sail Rotors smoothly
    for (const wm of WINDMILL_ROUTERS) {
      wm.angle -= wm.omega * safeDt;
      if (wm.rotorPivot) {
        wm.rotorPivot.rotation.z = wm.angle;
      }
    }
    bladeJumpRing.rotation.z += safeDt * 1.4;

    // 2. Rotate Cliff Lighthouse Night Light Beam (bright at dusk/night, subtle shimmer by day)
    beaconPivot.rotation.y += safeDt * 0.55;
    const hour = Number(S.world?.hour ?? 10);
    const isNight = hour < 6.2 || hour >= 18.0;
    const isDusk = (hour >= 16.5 && hour < 18.0) || (hour >= 6.2 && hour < 7.5);
    const beamAlpha = isNight ? 0.34 : isDusk ? 0.18 : 0.04;
    beamMat.opacity = beamAlpha;
    beaconLight.intensity = isNight ? 55 : isDusk ? 22 : 0;
    beaconOrb.material.opacity = isNight ? 0.98 : 0.65;

    // 3. Animate Fishing Ripples & Chest Shimmer Rings
    const nowSec = (typeof performance !== "undefined" ? performance.now() : Date.now()) * 0.001;
    for (let i = 0; i < fishingRipples.length; i++) {
      const rp = fishingRipples[i];
      const pulse = 0.85 + Math.sin(nowSec * 3.1 + i * 1.7) * 0.25;
      rp.scale.setScalar(pulse);
      rp.material.opacity = 0.38 + (1.1 - pulse) * 0.5;
    }
    for (const c of chestMeshes) {
      if (c.mesh.userData.glowRing?.visible) {
        c.mesh.userData.glowRing.rotation.z = nowSec * 0.9;
        c.mesh.userData.glowRing.scale.setScalar(0.92 + Math.sin(nowSec * 3.5) * 0.12);
      }
    }

    // 4. Animate Grazing Cows & Playful Chaseable Sheep (only active when player within 180m for max FPS!)
    const distToFarm = Math.hypot(fx - D_FARM.center.x, fz - D_FARM.center.z);
    if (distToFarm < 190) {
      for (const a of farmAnimals) {
        if (a.happyT > 0) a.happyT = Math.max(0, a.happyT - safeDt);
        if (a.fleeT > 0) a.fleeT = Math.max(0, a.fleeT - safeDt);

        const dPlayer = Math.hypot(a.x - fx, a.z - fz);
        // Playful Sheep Chase (追羊!) when player walks/runs close!
        if (a.kind === "sheep" && dPlayer < 4.4 && a.fleeT <= 0.15 && ride.mode === "none") {
          const inv = dPlayer > 0.01 ? 1 / dPlayer : 1;
          a.vx = ((a.x - fx) * inv) * 5.2;
          a.vz = ((a.z - fz) * inv) * 5.2;
          a.fleeT = 1.6;
          a.state = "run";
          a.stateT = 1.6;
          a.playClip("Run");
          const hs = ensureHighlandsState();
          hs.sheepHerded += 1;
          if (hs.sheepHerded % 5 === 0) {
            grantReward({ gold: 25, xp: 12, sound: "plip", toast: `🐑 牧场快乐追羊达人！绵羊们欢快蹦跳（+25 金币）` });
          }
        } else if (a.happyT > 0) {
          a.vx *= 0.85;
          a.vz *= 0.85;
          a.playClip("Jump");
        } else {
          a.stateT -= safeDt;
          if (a.stateT <= 0) {
            if (a.state === "idle") {
              a.state = "walk";
              a.stateT = 2.4 + Math.random() * 3.2;
              const ang = Math.random() * Math.PI * 2;
              const spd = a.kind === "cow" ? 1.15 : 1.55;
              a.vx = Math.cos(ang) * spd;
              a.vz = Math.sin(ang) * spd;
              a.playClip(a.kind === "cow" ? "WalkSlow" : "Walk");
            } else {
              a.state = "idle";
              a.stateT = 2.2 + Math.random() * 3.6;
              a.vx = 0;
              a.vz = 0;
              a.playClip("Idle");
            }
          }
        }

        if (Math.hypot(a.vx, a.vz) > 0.08) {
          let nx = a.x + a.vx * safeDt;
          let nz = a.z + a.vz * safeDt;
          // Softly steer back inside home meadow pasture radius
          const dh = Math.hypot(nx - a.homeX, nz - a.homeZ);
          if (dh > a.radius) {
            const backX = (a.homeX - nx) / dh;
            const backZ = (a.homeZ - nz) / dh;
            a.vx = backX * 1.8;
            a.vz = backZ * 1.8;
            nx = a.x + a.vx * safeDt;
            nz = a.z + a.vz * safeDt;
          }
          a.x = nx;
          a.z = nz;
          a.y = sampleY(a.x, a.z);
          a.yaw = Math.atan2(a.vx, a.vz);
          if (a.holder) {
            a.holder.position.set(a.x, a.y, a.z);
            a.holder.rotation.y = a.yaw;
          }
        }
      }
      for (const m of mixers) {
        const mp = m.getPos();
        if (Math.hypot(mp.x - fx, mp.z - fz) < 155) {
          m.mixer.update(safeDt);
        }
      }
    }

    // 5. Update Trail Particle Pool
    for (const p of trailPool) {
      if (p.life <= 0) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * safeDt;
      p.mesh.position.y += p.vy * safeDt;
      p.mesh.position.z += p.vz * safeDt;
      p.vy -= 4.5 * safeDt;
      const ratio = p.life / p.maxLife;
      p.mesh.scale.setScalar(0.35 + ratio * 0.9);
    }

    // 6. Proximity-fade Clean 3D Bilingual Word Plaques (zero distant visual clutter!)
    for (const { sprite, spec, baseY } of wordPlaques.values()) {
      const d = Math.hypot(fx - spec.x, fz - spec.z);
      if (d < 30) {
        sprite.visible = true;
        sprite.position.y = baseY + Math.sin(nowSec * 2.2 + spec.x) * 0.14;
        if (sprite.material) {
          sprite.material.opacity = clamp((30 - d) / 14, 0, 0.96);
        }
      } else {
        sprite.visible = false;
      }
    }

    // 7. Resolve Nearest Highlands Interactable & Refresh Action Prompt
    if (ride.mode === "none" && S.world?.onIsland && machine.is(Phase.IDLE)) {
      let best = null;
      let bestD = Infinity;
      for (const it of interactables) {
        const d = Math.hypot(fx - it.x, fz - it.z);
        const yOk = it.y === undefined || Math.abs(fy - it.y) <= 4.5;
        if (d <= it.radius && yOk && d < bestD) {
          bestD = d;
          best = it;
        }
      }
      activeInteractable = best;
      if (best) {
        const text = typeof best.prompt === "function" ? best.prompt() : best.prompt;
        hudOverlay.setPrompt(text);
      } else {
        hudOverlay.setPrompt("");
      }
    } else {
      activeInteractable = null;
      hudOverlay.setPrompt("");
      // Keep main.js generic seated prompt hidden while rafting so our crisp Rafting Telemetry shines cleanly
      if (ride.mode === "raft" && typeof document !== "undefined") {
        const legacyPrompt = document.getElementById("hud-prompt");
        if (legacyPrompt && legacyPrompt.textContent?.includes("已坐下")) {
          legacyPrompt.textContent = "";
        }
      }
    }
  };

  const dispose = () => {
    if (_activeHighlandsController === controller) {
      _activeHighlandsController = null;
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", onKeyDownCapture, true);
    }
    hudOverlay.dispose();
    for (const bId of registeredBuildingIds) {
      buildingColliders.unregisterBuilding(bId);
    }
    for (const g of disposableGeos) g?.dispose?.();
    for (const m of disposableMats) m?.dispose?.();
    if (group.parent) group.parent.remove(group);
  };

  const getDebugState = () => ({
    module: "highlandsAndFun",
    districts: ["pastoral_farmland", "windmill_workshop", "forest_valley", "mountaintop_castle", "cliff_lighthouse"],
    dictionaryWords: HIGHLANDS_DICTIONARY_WORDS.length,
    animals: farmAnimals.length,
    interactables: interactables.length,
    streamObstacles: streamObstacles.length,
    skateRamps: skateRamps.length,
    rideMode: ride.mode,
    progress: ensureHighlandsState(),
  });

  return {
    group,
    colliders,
    occluders,
    interactables,
    update,
    dispose,
    getDebugState,
  };
}

// Self-register cleanly into CentralContinentHub slot order
registerContinentModule("highlandsAndFun", createHighlandsAndFun);
