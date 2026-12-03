// 5-Stage Raft-to-Grand-Steamer Vessel Progression with Safe Sea Depth Ratings
// (Small boats rock violently and capsize in deep waves — collect regional salvage to upgrade!)

import { WORLD_CONFIG, WORLD_SIZE, HALF_WORLD, worldDistance } from "../world/worldTopology.js";

export const SHALLOWS_LIMIT = 4800;
export const CORAL_SEA_LIMIT = 19200;
export const STORM_SEA_LIMIT = 24000;
export const MAX_TORUS_RADIUS = Math.hypot(HALF_WORLD, HALF_WORLD);

export const VESSEL_STAGES = [
  {
    stage: 0,
    id: "raft_0",
    name: "疾风冲浪板",
    en: "Wave Surfboard",
    desc: "灵动轻巧的真冲浪板！起步轻快高加速，浪越高加速度越猛，腾空起跳并完美落板可触发极速冲刺！",
    speed: 7.2,
    maxSurfSpeed: 48,
    accel: 16.5,
    drag: 1.65,
    maxHp: 60,
    crewSlots: 0,
    fishingSlots: 1,
    fishingRoundDuration: 8,
    safeCargoCapacity: 15,
    openSeaFishing: false,
    bagCapacity: 10,
    turnSpeed: 2.15,
    safeDepth: 510,
    deepBonus: 1.0,
    deckLabel: "1.5m × 3.8m（踏浪极速 48m/s）",
    safeLabel: "安全航深 ≤ 510m（踏浪加速可抗浪）",
    cost: { wood: 0, rope: 0, part: 0, money: 0 },
  },
  {
    stage: 1,
    id: "raft_1",
    name: "近海小渔船",
    en: "Coastal Fishing Boat",
    desc: "第一阶段主力渔船（约 1 小时达成）：攒够金币并打捞浮木绳索建造，可稳渡翡翠珊瑚海（1380m 内）！",
    speed: 20,
    accel: 10.5,
    drag: 1.9,
    maxHp: 110,
    crewSlots: 1,
    fishingSlots: 2,
    fishingRoundDuration: 10,
    safeCargoCapacity: 30,
    openSeaFishing: false,
    bagCapacity: 30,
    turnSpeed: 1.65,
    safeDepth: 1380,
    deepBonus: 1.18,
    deckLabel: "6.8m × 10.5m",
    safeLabel: "安全航深 ≤ 1380m（珊瑚海）",
    cost: { wood: 18, rope: 10, part: 0, money: 1800 },
  },
  {
    stage: 2,
    id: "boat_2",
    name: "疾风远洋帆船",
    en: "Gale Sailboat",
    desc: "远洋中坚风帆船（约 3 小时达成）：深入翡翠珊瑚海捕鱼或撞杀鲨鱼收集零件，能抵御狂风怒涛洋大浪（2680m 内）！",
    speed: 32,
    accel: 12.5,
    drag: 1.5,
    maxHp: 180,
    crewSlots: 2,
    fishingSlots: 4,
    fishingRoundDuration: 12,
    safeCargoCapacity: 70,
    openSeaFishing: false,
    bagCapacity: 70,
    turnSpeed: 1.45,
    safeDepth: 2680,
    deepBonus: 1.38,
    deckLabel: "9.0m × 13.5m",
    safeLabel: "安全航深 ≤ 2680m（怒涛洋）",
    cost: { wood: 55, rope: 35, part: 18, money: 12000 },
  },
  {
    stage: 3,
    id: "ship_3",
    name: "双桅探险战舰",
    en: "Brigantine Explorer",
    desc: "重型远洋双桅大船（约 6.5 小时达成）：无惧深海滔天巨浪，直抵月影无尽渊孤岛狩猎巨兽！",
    speed: 48,
    accel: 15.0,
    drag: 1.2,
    maxHp: 280,
    crewSlots: 4,
    fishingSlots: 6,
    fishingRoundDuration: 13,
    safeCargoCapacity: 150,
    openSeaFishing: false,
    bagCapacity: 150,
    turnSpeed: 1.2,
    safeDepth: 99999,
    deepBonus: 1.6,
    deckLabel: "12.5m × 22.0m",
    safeLabel: "全海域无惧巨浪（深海畅行）",
    cost: { wood: 130, rope: 85, part: 55, money: 48000 },
  },
  {
    stage: 4,
    id: "steamer_4",
    name: "终极蒸汽大邮轮",
    en: "Grand Ocean Liner",
    desc: "终极豪华远洋蒸汽大邮轮（10 小时以上终极荣耀）：巨浪如履平地，超大宽敞甲板纵横无尽深渊！",
    speed: 72,
    accel: 19.0,
    drag: 0.95,
    maxHp: 450,
    crewSlots: 6,
    fishingSlots: 10,
    fishingRoundDuration: 15,
    safeCargoCapacity: 320,
    openSeaFishing: true,
    bagCapacity: 350,
    turnSpeed: 1.0,
    safeDepth: 99999,
    deepBonus: 1.95,
    deckLabel: "12.6m × 34.0m（全甲板宽敞探索）",
    safeLabel: "全海域如履平地（终极座驾）",
    cost: { wood: 260, rope: 170, part: 130, money: 150000 },
  },
];

export const FIRST_SEA_LIMIT = 22000;
export const INTRO_REEF = { x: -10.2, z: 84 };
export const INTRO_VESSEL_SPAWN = { distance: 100, x: 0, z: 100, heading: 0 };
export const HARBOR_RAID_DELAY = 600;
export const HARBOR_RAID_FISH = 6;

export function getAttractedFishCount(cargoSize) {
  return Math.max(0, Math.floor(cargoSize / 5));
}

export const VOYAGE_ZONES = [
  {
    id: "shallow_cove",
    locId: "lake",
    name: "阳光浅滩湾",
    minDist: 0,
    maxDist: SHALLOWS_LIMIT,
    daylightStart: 1.00,
    daylightEnd: 1.00,
    targetPlaytimeRatio: 0.40,
    waveHeight: 0.72,
    maxFishSizeTier: 1,
    water: { color: 0x26d0be, deepColor: 0x0f7a8f, foamColor: 0xf4ffff, distortion: 1.15, foamScale: 1.0, timeScale: 0.85 },
    fog: { day: 0xbaf3f7, night: 0x1d3b66, density: 0.00102 },
    atmosphere: { hemiSky: 0xa8eeff, hemiGnd: 0x52ad8d, sunTint: 0xfff8e6, exposure: 1.12 },
    blurb: "阳光明媚的碧绿浅海，大岛林立、无鲨鱼威胁，适合新手安心摸鱼起家。",
  },
  {
    id: "coral_reef",
    locId: "river",
    name: "翡翠珊瑚海",
    minDist: SHALLOWS_LIMIT,
    maxDist: CORAL_SEA_LIMIT,
    daylightStart: 1.00,
    daylightEnd: 0.95,
    targetPlaytimeRatio: 0.40,
    waveHeight: 1.45,
    maxFishSizeTier: 2,
    water: { color: 0x1ccbe0, deepColor: 0x0b6fa0, foamColor: 0xecfdff, distortion: 1.85, foamScale: 1.15, timeScale: 1.05 },
    fog: { day: 0xa8eefb, night: 0x19355c, density: 0.00096 },
    atmosphere: { hemiSky: 0x92e4ff, hemiGnd: 0x4298b2, sunTint: 0xfff4dc, exposure: 1.10 },
    blurb: "晴朗广阔的暖流珊瑚海，阳光充沛，暗礁凶鲨出没，撞杀可收获双倍鱼获！",
  },
  {
    id: "storm_sea",
    locId: "pier",
    name: "狂风怒涛洋",
    minDist: CORAL_SEA_LIMIT,
    maxDist: STORM_SEA_LIMIT,
    daylightStart: 0.95,
    daylightEnd: 0.22,
    targetPlaytimeRatio: 0.15,
    waveHeight: 2.35,
    maxFishSizeTier: 3,
    water: { color: 0x158cc9, deepColor: 0x07417a, foamColor: 0xdef7ff, distortion: 2.65, foamScale: 1.05, timeScale: 1.25 },
    fog: { day: 0x8ec4e2, night: 0x0a1932, density: 0.00105 },
    atmosphere: { hemiSky: 0x70a9d8, hemiGnd: 0x264e78, sunTint: 0xdceeff, exposure: 1.01 },
    blurb: "天色渐暗、明月初升的风暴远洋，需【疾风远洋帆船】抗浪，电光深海鳗潜伏浪中！",
  },
  {
    id: "ancient_abyss",
    locId: "ocean",
    name: "月影无尽渊",
    minDist: STORM_SEA_LIMIT,
    maxDist: MAX_TORUS_RADIUS,
    daylightStart: 0.22,
    daylightEnd: 0.00,
    targetPlaytimeRatio: 0.05,
    waveHeight: 4.2,
    maxFishSizeTier: 4,
    water: { color: 0x0f65b3, deepColor: 0x052659, foamColor: 0xd4f2ff, distortion: 3.5, foamScale: 0.9, timeScale: 1.45 },
    fog: { day: 0x78a9cc, night: 0x071329, density: 0.00098 },
    atmosphere: { hemiSky: 0x5280ba, hemiGnd: 0x183259, sunTint: 0xc4e0ff, exposure: 0.96 },
    blurb: "满月高悬的无尽深海！仅【双桅探险战舰 / 终极蒸汽大邮轮】可稳渡，传说巨兽栖息于此！",
  },
];

export const WORLD_PROFILE_V31 = Object.freeze({
  worldSize: WORLD_SIZE,
  topology: "TORUS_2D",
  preserveExistingTopology: true,
  referenceSpeed: 48,
  goldenExperienceSeconds: 300,
  maxTorusDistance: MAX_TORUS_RADIUS,
  zones: VOYAGE_ZONES,
});

function _smoothstep01(v) {
  const t = v < 0 ? 0 : v > 1 ? 1 : v;
  return t * t * (3 - 2 * t);
}

export const WORLD_V31R_PROFILE = Object.freeze({
  worldSize: WORLD_SIZE,
  topology: "TORUS_2D",
  referenceSpeed: 48,
  seaBoundaries: Object.freeze({
    shallows: SHALLOWS_LIMIT,
    coral: CORAL_SEA_LIMIT,
    storm: STORM_SEA_LIMIT,
    abyss: MAX_TORUS_RADIUS,
  }),
  targetPlaytimeRatio: Object.freeze({
    shallows: 0.40,
    coral: 0.40,
    storm: 0.15,
    abyss: 0.05,
  }),
});

export function getAmbientDayFactor(distanceMeters) {
  const d = Math.max(0, Number(distanceMeters) || 0);
  if (d <= SHALLOWS_LIMIT) return 1.00;
  if (d <= CORAL_SEA_LIMIT) {
    return 1.00 + (0.95 - 1.00) * _smoothstep01((d - SHALLOWS_LIMIT) / (CORAL_SEA_LIMIT - SHALLOWS_LIMIT));
  }
  if (d <= STORM_SEA_LIMIT) {
    return 0.95 + (0.22 - 0.95) * _smoothstep01((d - CORAL_SEA_LIMIT) / (STORM_SEA_LIMIT - CORAL_SEA_LIMIT));
  }
  // Restore original Moonlit Abyss transition into full moonlit deep-sea night (0.22 -> 0.00)
  return 0.22 * (1 - _smoothstep01((d - STORM_SEA_LIMIT) / 1800));
}

export function resolveSeaEnvironment(position, encounterState = {}) {
  const x = Number(position?.x) || 0;
  const z = Number(position?.z) || 0;
  const dist = worldDistance({ x, z }, WORLD_CONFIG.originIsland, WORLD_CONFIG);
  const zone = getVoyageZone(dist);
  if (encounterState?.hasVisualOverride) {
    return {
      source: "ENCOUNTER_OVERRIDE",
      zoneId: zone.id,
      dayFactor: encounterState.dayFactor ?? 0.08,
      visualProfile: {
        water: encounterState.water || zone.water,
        fog: encounterState.fog || zone.fog,
        atmosphere: encounterState.atmosphere || zone.atmosphere,
      },
    };
  }
  return {
    source: "SEA_REGION",
    zoneId: zone.id,
    dayFactor: getAmbientDayFactor(dist),
    visualProfile: {
      water: zone.water,
      fog: zone.fog,
      atmosphere: zone.atmosphere,
    },
  };
}

export function getVoyageZone(distanceMeters) {
  const d = Math.max(0, Number(distanceMeters) || 0);
  if (d < SHALLOWS_LIMIT) return VOYAGE_ZONES[0];
  if (d < CORAL_SEA_LIMIT) return VOYAGE_ZONES[1];
  if (d < STORM_SEA_LIMIT) return VOYAGE_ZONES[2];
  return VOYAGE_ZONES[3];
}

export function getVoyageZoneAt(x, z) {
  const dist = worldDistance({ x: Number(x) || 0, z: Number(z) || 0 }, WORLD_CONFIG.originIsland, WORLD_CONFIG);
  return getVoyageZone(dist);
}

export function getSeaWaveScale(distance) {
  const d = Math.max(0, Number(distance) || 0);
  if (d <= SHALLOWS_LIMIT) return 0.14 + (d / SHALLOWS_LIMIT) * 0.35;
  if (d <= CORAL_SEA_LIMIT) return 0.49 + ((d - SHALLOWS_LIMIT) / (CORAL_SEA_LIMIT - SHALLOWS_LIMIT)) * 1.06;
  if (d <= STORM_SEA_LIMIT) return 1.55 + ((d - CORAL_SEA_LIMIT) / (STORM_SEA_LIMIT - CORAL_SEA_LIMIT)) * 1.85;
  const span = Math.max(1, MAX_TORUS_RADIUS - STORM_SEA_LIMIT);
  return Math.min(5.6, 3.4 + ((d - STORM_SEA_LIMIT) / span) * 1.8);
}

// Unified wave-based vessel safety check (decoupled from legacy 510m/1380m safeDepth constants
// so vessels sail smoothly across V3.1 expanded bright seas without mutating legacy stage numbers)
const STAGE_SAFE_WAVE_SCALE = [0.62, 1.72, 3.55, 99, 99];
export function getVesselWaveExcess(stageIndex, waveScale) {
  const safeWave = STAGE_SAFE_WAVE_SCALE[stageIndex] ?? 99;
  return Math.max(0, (Number(waveScale) || 0) - safeWave);
}

export const REEF_STONE_LIMIT = 300;
export const ISLAND_BUILD_STONE = 3000;
export const BREAKWATER_BUILD_STONE = 6000;

export function getIslandEngineering(x, z) {
  const wave = getSeaWaveScale(worldDistance({ x, z }, WORLD_CONFIG.originIsland));
  // Maximum crest from the combined wave trains, plus clearance at the deck.
  const crest = wave * 2.12;
  return {
    rise: Math.max(0, Math.ceil(crest + 1.4) - 1.45),
    breakwaterCrest: Math.max(2.6, crest + 0.6),
    foundationCost: ISLAND_BUILD_STONE,
    breakwaterCost: BREAKWATER_BUILD_STONE,
  };
}

export function getCustomIslandEngineering(island) {
  return getIslandEngineering(island.x, island.z + (island.islandOffsetZ ?? -25));
}

export function rollReefMaterials(seaTier, random = Math.random) {
  const tier = Math.max(1, Math.min(5, seaTier));
  return {
    stone: 37 * tier + 15 + Math.floor(random() * (14 + tier * 3)),
    wood: tier >= 3 ? tier - 2 : 0,
    rope: tier >= 4 ? tier - 3 : 0,
    part: tier >= 4 ? tier - 3 : 0,
  };
}

export const ISLAND_REEF = {
  fryPrice: 120,
  growthMs: 20000,
  radius: 37,
  entranceHalfAngle: 0.52,
};

export function hasMatureGuardFish(island, now = Date.now()) {
  return Boolean(island?.breakwater && island.guardFryReadyAt > 0 && now >= island.guardFryReadyAt);
}

export const MATERIAL_LABELS = {
  wood: { name: "浮木", icon: "🪵" },
  stone: { name: "海礁石料", icon: "🪨" },
  rope: { name: "绳索", icon: "🧵" },
  part: { name: "机械零件", icon: "⚙️" },
  barrel: { name: "海上木桶", icon: "🛢️" },
};

/** Materials needed to turn a natural reef into an island foundation. */
export const CUSTOM_ISLAND_COST = {
  maxStationedCrew: 6,
};

export const CAPTAIN_ATTRIBUTE_BONUSES = {
  speed: { label: "航速", rate: 0.025, unit: "%" },
  waveResistance: { label: "抗浪强度", rate: 0.02, unit: "%" },
  surfPump: { label: "踏浪加速", rate: 0.02, unit: "%" },
  lineStrength: { label: "线强", rate: 0.05, unit: "%" },
  reelSpeed: { label: "收线速度", rate: 0.04, unit: "%" },
  control: { label: "控竿", rate: 0.025, unit: "%" },
  rareLuck: { label: "稀有鱼幸运权重", rate: 0.04, unit: "%" },
  sell: { label: "卖价", rate: 0.02, unit: "%" },
  bag: { label: "鱼篓", rate: 3, unit: " 条" },
  salvage: { label: "采石与打捞期望产量", rate: 0.03, unit: "%" },
  armor: { label: "抗撞强度", rate: 0.03, unit: "%" },
  repair: { label: "自修", rate: 0.35, unit: " HP/秒" },
};

export const PLAYER_ATTR_DEFS = [
  { key: "sailing", icon: "⛵", name: "航海", bonuses: ["speed", "waveResistance", "surfPump"] },
  { key: "strength", icon: "💪", name: "臂力", bonuses: ["lineStrength", "reelSpeed", "control"] },
  { key: "luck", icon: "🍀", name: "幸运", bonuses: ["rareLuck", "sell"] },
  { key: "cargo", icon: "🎒", name: "扩容", bonuses: ["bag", "salvage"] },
  { key: "hull", icon: "🛡️", name: "坚固", bonuses: ["armor", "repair"] },
];

export const NIGHT_THREAT_TIERS = [
  { tier: 1, minSec: 0,   sizeTag: "幼体型", scale: 0.95, damage: 15, interval: 24, speed: 17, hp: 1, rewardPart: 1, rewardMoney: 6 },
  { tier: 2, minSec: 150, sizeTag: "成年体", scale: 1.5,  damage: 28, interval: 19, speed: 20, hp: 2, rewardPart: 1, rewardMoney: 10 },
  { tier: 3, minSec: 360, sizeTag: "巨型种", scale: 2.2,  damage: 48, interval: 15, speed: 23, hp: 3, rewardPart: 2, rewardMoney: 14 },
  { tier: 4, minSec: 660, sizeTag: "霸主级", scale: 3.15, damage: 78, interval: 12, speed: 26, hp: 4, rewardPart: 2, rewardMoney: 20 },
];

const HOSTILE_FISH_BANKS = [
  [
    ["滩纹尖吻鱼", "shark", 0x5a6c67, 0xa8aa64, 0.78],
    ["铜刺鲷", "ancient", 0x8b573f, 0xff9760, 0.64],
    ["泥影鳗", "eel", 0x556052, 0xdace74, 0.79],
    ["青脊幼鲨", "shark", 0x426872, 0x7ce7d0, 0.92],
    ["灰斑短棘鱼", "ancient", 0x626476, 0xcab891, 0.82],
  ],
  [
    ["暗礁凶鲨", "shark", 0x253852, 0xff4d6d, 1],
    ["珊瑚刺鲀", "ancient", 0x8b4a44, 0xffba70, 0.91],
    ["裂纹海鳝", "eel", 0x66334e, 0xff85a7, 1.02],
    ["礁背锤头鱼", "shark", 0x546986, 0x89b7ff, 1.15],
    ["紫焰狮子鱼", "ancient", 0x594579, 0xd191ff, 1.06],
  ],
  [
    ["电光深海鳗", "eel", 0x1d5c6e, 0xf7e359, 1.1],
    ["风暴尖齿鲭", "shark", 0x34598c, 0x7fe7ff, 1.1],
    ["红眼梭鱼", "shark", 0x485361, 0xff5648, 1.22],
    ["逆流刀鳍鱼", "ancient", 0x452e62, 0xf4a6ff, 1.28],
    ["雷纹长脊鳗", "eel", 0x38736b, 0x97ffae, 1.36],
  ],
  [
    ["深渊巨甲海兽", "ancient", 0x2d343d, 0x4ee6ff, 1.42],
    ["灯口黑牙鱼", "ancient", 0x453c59, 0xfabc61, 1.25],
    ["裂颚巨鲨", "shark", 0x334055, 0xff5366, 1.58],
    ["墨潮吞鳗", "eel", 0x372548, 0xb182ff, 1.48],
    ["白骨脊海鲛", "ancient", 0x636470, 0xe5f1ff, 1.7],
  ],
];

export const HOSTILE_FISH = HOSTILE_FISH_BANKS.flatMap((bank, tier) => bank.map(([name, style, body, glow, bulk], i) => ({
  id: "hostile_" + (tier * 5 + i + 1),
  name, style, body, glow, bulk,
  fin: glow, eye: 0xff6455,
  speedFactor: 0.83 + i * 0.09,
  lateralScale: i % 2 ? 1.15 : 0.9,
})));

export function getRegionalHostileFish(seaTier) {
  const i = Math.max(0, Math.min(3, seaTier - 1)) * 5;
  return HOSTILE_FISH.slice(i, i + 5);
}

export function getNightThreatTier(elapsedSec, spec = HOSTILE_FISH[0], seaTier = 1) {
  let base = NIGHT_THREAT_TIERS[0];
  for (const tier of NIGHT_THREAT_TIERS) {
    if (elapsedSec < tier.minSec) break;
    base = tier;
  }
  const depthFactor = 0.78 + (seaTier - 1) * 0.22;
  return {
    ...base, ...spec,
    scale: base.scale * spec.bulk * depthFactor,
    speed: base.speed * spec.speedFactor,
    fullName: spec.name + "·" + base.sizeTag,
  };
}

/**
 * Safe Harbor Islands (真实安全避风岛):
 * - Early zones (阳光浅滩湾 / 翡翠珊瑚海): Larger islands with lively NPC anglers & island fish markets!
 * - Deeper seas (狂风怒涛洋 / 月影无尽渊): Fewer, smaller remote islands!
 */
export const SAFE_ZONES = [
  { id: "harbor_0", locId: "lake",  name: "阳光摸鱼大岛", zoneName: "阳光浅滩湾", x: 0,    z: 0,     radius: 86, islandOffsetZ: -54, islandR: 42.0, npcCount: 6, crewLv: [1, 2], hireBase: 320 },
  { id: "harbor_1", locId: "lake",  name: "椰风渔村大岛", zoneName: "阳光浅滩湾", x: -155, z: -175,  radius: 50, islandOffsetZ: -31, islandR: 18.0, npcCount: 4, crewLv: [2, 3], hireBase: 580 },
  { id: "harbor_2", locId: "river", name: "翡翠珊瑚岛",   zoneName: "翡翠珊瑚海", x: 175,  z: -420,  radius: 46, islandOffsetZ: -28, islandR: 15.0, npcCount: 3, crewLv: [3, 5], hireBase: 1800 },
  { id: "harbor_3", locId: "river", name: "白沙珊瑚岛",   zoneName: "翡翠珊瑚海", x: -245, z: -620,  radius: 44, islandOffsetZ: -26, islandR: 13.5, npcCount: 2, crewLv: [4, 6], hireBase: 2800 },
  { id: "harbor_4", locId: "pier",  name: "风暴避浪岛",   zoneName: "狂风怒涛洋", x: 180,  z: -1180, radius: 40, islandOffsetZ: -24, islandR: 11.5, npcCount: 1, crewLv: [6, 8], hireBase: 7800 },
  { id: "harbor_5", locId: "ocean", name: "月影孤渊岛",   zoneName: "月影无尽渊", x: -120, z: -1820, radius: 38, islandOffsetZ: -23, islandR: 10.5, npcCount: 1, crewLv: [9, 11], hireBase: 22000 },
];

/** Auto-equipped Rod & Line tier unlocked by a crew member's level! */
export function getCrewGearTier(level) {
  if (level >= 9) return 3;
  if (level >= 6) return 2;
  if (level >= 3) return 1;
  return 0;
}

/** Catches required for a crew member to reach the next level. */
export function crewCatchesToNext(level) {
  return Math.round(6 + level * 5);
}

/**
 * Random & Upgradeable Crew Special Skills (船员随机天赋与升级解锁技能):
 * Every recruit starts with 1 innate skill, and unlocks an additional random skill every 3 levels!
 */
export const CREW_SKILLS = [
  {
    id: "unsinkable",
    name: "绝不沉船",
    icon: "🛡️",
    rarity: "legendary",
    weight: 6,
    desc: "绝境护船：遭遇巨浪翻船或撞礁归零时免疫沉船，恢复至 20% 耐久并自动扶正（冷却 25 秒）！",
  },
  {
    id: "salvage_keep",
    name: "沉船保产",
    icon: "🛟",
    rarity: "epic",
    weight: 12,
    desc: "防水保险箱：若不幸沉船，仍可保留 60% 鱼篓渔获与全部打捞物资！",
  },
  {
    id: "lifeboat",
    name: "救生领航",
    icon: "🚤",
    rarity: "epic",
    weight: 11,
    desc: "全员逃生：沉船时保护自己与最多 2 名队友安全撤回岛上，不会失踪！",
  },
  {
    id: "gold_hand",
    name: "渔市议价",
    icon: "💰",
    rarity: "rare",
    weight: 16,
    desc: "精明账房：在安全岛出售渔获与木桶时价格额外 +15%（多人同船可叠加）！",
  },
  {
    id: "iron_carpenter",
    name: "甲板木匠",
    icon: "🔧",
    rarity: "rare",
    weight: 16,
    desc: "随船抢修：航行中每 3 秒自动修复船体 +3 耐久度！",
  },
  {
    id: "shark_guard",
    name: "护船鱼叉",
    icon: "⚔️",
    rarity: "rare",
    weight: 15,
    desc: "驱鲨守卫：被海怪袭击时减少 55% 被抢走的鱼数！",
  },
  {
    id: "lucky_net",
    name: "双倍拖网",
    icon: "🍀",
    rarity: "rare",
    weight: 14,
    desc: "爆护达人：船长和在船船员钓鱼时共享 35% 双倍渔获概率，多位船员独立叠加。",
  },
  {
    id: "storm_helm",
    name: "破浪舵手",
    icon: "⛵",
    rarity: "rare",
    weight: 15,
    desc: "顺风满帆：全船航速 +12%，并小幅降低深海大浪摇晃！",
  },
  {
    id: "crew_carrier",
    name: "结伴带人",
    icon: "👥",
    rarity: "epic",
    weight: 13,
    desc: "带人天赋：每有一名携带此天赋的在船船员，全船船员席位 +1（5人有就 +5 席位，无限叠加！）",
  },
];

export const CREW_SKILL_BY_ID = Object.fromEntries(CREW_SKILLS.map((s) => [s.id, s]));

const CREW_FIRST_NAMES = [
  "阿浪", "小鱼干", "铁锚老王", "海风阿杰", "白浪莉莉",
  "深海阿虎", "摸鱼阿明", "珊瑚小美", "狂涛大壮", "星月船手",
  "金钩阿福", "浪花小宝", "海鸥阿强", "暗礁老陈", "怒海小乐",
  "老舵手周", "浪里白条", "灯塔阿琳", "鱼叉大熊", "潮汐小七",
];

/** Rolls one random crew skill not already in excludeIds. Deeper islands boost rare/legendary skill odds! */
export function rollRandomCrewSkill(excludeIds = [], deepBias = 0) {
  const pool = CREW_SKILLS.filter((s) => !excludeIds.includes(s.id));
  if (!pool.length) return null;
  let total = 0;
  const weights = pool.map((s) => {
    const bonus = s.rarity === "legendary" ? 1 + deepBias * 1.4 : s.rarity === "epic" ? 1 + deepBias * 0.7 : 1;
    const w = s.weight * bonus;
    total += w;
    return w;
  });
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i].id;
  }
  return pool[0].id;
}

/**
 * Generates a fully randomized island recruit profile:
 * - Random sharePct from 10% to 100% (captain's cut of each fish caught!)
 * - Random fishing speed (85%..155%) & rare fish luck (+0%..+45%)
 * - Random innate special skill (and extra skills already unlocked if high-level deep-island recruit!)
 */
export function rollCrewProfile(sz, skinIdx, skinName) {
  const [minLv, maxLv] = sz?.crewLv || [1, 2];
  const level = minLv + Math.floor(Math.random() * (maxLv - minLv + 1));
  const deepBias = Math.min(1, Math.hypot(sz?.x || 0, sz?.z || 0) / 1600);
  // Random catch split between 10% and 100% (in steps of 5% for clean reading)
  const sharePct = 10 + Math.floor(Math.random() * 19) * 5;
  const speedPct = 85 + Math.floor(Math.random() * 15) * 5; // 85% .. 155%
  const luckPct = Math.floor(Math.random() * 10) * 5; // 0% .. 45%
  const gearTier = getCrewGearTier(level);

  // Innate skill + 1 bonus skill if recruited at Lv.6+ (or 2 at Lv.9+)
  const skills = [];
  const skillCount = level >= 9 ? 3 : level >= 6 ? 2 : 1;
  for (let k = 0; k < skillCount; k++) {
    const sk = rollRandomCrewSkill(skills, deepBias);
    if (sk) skills.push(sk);
  }

  const baseCost = sz?.hireBase || 320;
  const shareFactor = 0.65 + (sharePct / 100) * 0.75;
  const rareFactor = skills.includes("unsinkable") ? 1.45 : skills.some((id) => CREW_SKILL_BY_ID[id]?.rarity === "epic") ? 1.22 : 1.0;
  const cost = Math.round(baseCost * (1 + (level - minLv) * 0.3) * shareFactor * rareFactor);
  const firstName = CREW_FIRST_NAMES[Math.floor(Math.random() * CREW_FIRST_NAMES.length)];

  return {
    id: `crew_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    islandId: sz?.id || "harbor_0",
    name: `${firstName}·${(skinName || "水手").replace("（精模）", "")}`,
    skinIdx,
    level,
    catches: 0,
    rodIdx: gearTier,
    lineIdx: gearTier,
    sharePct,
    speedPct,
    luckPct,
    skills,
    cost,
    hired: false,
  };
}

/** Aggregates all active crew passive bonuses on board the vessel! */
export function getCrewTeamBonuses(crew = []) {
  let unsinkable = false;
  let salvageKeep = false;
  let lifeboatSaves = 0;
  let sellBonus = 0;
  let repairPerSec = 0;
  let sharkGuard = 0;
  let speedBonus = 0;
  let waveStab = 0;
  let crewSlotBonus = 0;
  let luckyNets = 0;

  for (const m of crew || []) {
    const skills = Array.isArray(m.skills) ? m.skills : [];
    for (const sid of skills) {
      if (sid === "unsinkable") unsinkable = true;
      else if (sid === "salvage_keep") salvageKeep = true;
      else if (sid === "lifeboat") lifeboatSaves += 3;
      else if (sid === "gold_hand") sellBonus += 0.15;
      else if (sid === "iron_carpenter") repairPerSec += 1.0; // +3 HP every 3s
      else if (sid === "shark_guard") sharkGuard = Math.min(0.85, sharkGuard + 0.55);
      else if (sid === "lucky_net") luckyNets += 1;
      else if (sid === "crew_carrier") crewSlotBonus += 1;
      else if (sid === "storm_helm") {
        speedBonus += 0.12;
        waveStab = Math.min(0.45, waveStab + 0.16);
      }
    }
  }
  return { unsinkable, salvageKeep, lifeboatSaves, sellBonus, repairPerSec, sharkGuard, speedBonus, waveStab, crewSlotBonus, doubleCatchChance: 1 - (0.65 ** luckyNets) };
}

let _customSafeZones = [];

/** Syncs player-built Custom Safe Islands into the global Safe-Zone registry. */
export function setCustomSafeZones(list = []) {
  _customSafeZones = Array.isArray(list) ? list : [];
}

/** Returns all natural Safe Harbor Islands + all player-built Custom Safe Islands. */
export function getAllSafeZones() {
  return _customSafeZones.length ? [...SAFE_ZONES, ..._customSafeZones] : SAFE_ZONES;
}

export function getSafeZoneAt(x, z) {
  for (const sz of getAllSafeZones()) {
    const dx = x - sz.x;
    const dz = z - sz.z;
    if (dx * dx + dz * dz <= sz.radius * sz.radius) return sz;
  }
  return null;
}

/** Returns the world-space mooring point right beside an island's wooden pier (码头). */
export function getDockPoint(sz) {
  const iz = sz.islandOffsetZ ?? -28;
  const ir = sz.islandR ?? 15.0;
  return { x: sz.x, z: sz.z + iz + ir + 6.5 };
}

/**
 * Returns the Safe Island ONLY if the vessel is pulled up right next to its wooden pier (码头)!
 * Docking radius scales with ship size so large vessels can moor cleanly beside the pier.
 */
export function getDockAt(x, z, shipStage = 0) {
  const dockR = 11.5 + shipStage * 3.8;
  const r2 = dockR * dockR;
  for (const sz of getAllSafeZones()) {
    const dp = getDockPoint(sz);
    const dx = x - dp.x;
    const dz = z - dp.z;
    if (dx * dx + dz * dz <= r2) return sz;
  }
  return null;
}

export function getNearestSafeZone(x, z) {
  const all = getAllSafeZones();
  let best = all[0];
  let bestD2 = Infinity;
  for (const sz of all) {
    const dx = x - sz.x;
    const dz = z - sz.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = sz;
    }
  }
  return { zone: best, dist: Math.sqrt(bestD2) };
}
