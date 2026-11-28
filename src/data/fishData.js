import { EXTRA_FISH } from "./frontierFish.js";

// Catchable fish across four ocean regions.
// look.shape: 'standard' | 'slim' | 'long' | 'flat' | 'billed' | 'round' | 'ray'

export const RARITIES = {
  common: { id: "common", label: "普通", en: "Common", color: "#c4d6e0", xp: 14, order: 0, stars: 1, hookMult: 1.18 },
  uncommon: { id: "uncommon", label: "精良", en: "Uncommon", color: "#6be396", xp: 24, order: 1, stars: 2, hookMult: 1.08 },
  rare: { id: "rare", label: "稀有", en: "Rare", color: "#5ec8ff", xp: 45, order: 2, stars: 3, hookMult: 0.96 },
  epic: { id: "epic", label: "史诗", en: "Epic", color: "#c794ff", xp: 82, order: 3, stars: 4, hookMult: 0.86 },
  legendary: { id: "legendary", label: "传说", en: "Legendary", color: "#ffc94d", xp: 150, order: 4, stars: 5, hookMult: 0.78 },
};

export const TIME_SEGMENTS = ["day", "night"];

export const TIME_LABELS = {
  day: "白日",
  night: "星夜",
};

export function getTimeSegment(hours) {
  const h = ((hours % 24) + 24) % 24;
  return h >= 6 && h < 19 ? "day" : "night";
}

export const FISH_SPECIES = [
  // ================ 1. 阳光浅滩湾 (Sunlit Shallows) — 9 种 ================
  {
    id: "hyrule_bass", name: "浅滩大口鲈", en: "Shallows Bass", rarity: "common",
    locations: ["lake"], zones: ["shallow", "mid"], time: ["day", "night"],
    sizeCm: [18, 48], weightMidKg: 0.9, baseValue: 10,
    fight: { strength: 0.62, surgeEvery: [4.8, 7.6], heft: 0.75, stamina: 9 },
    look: { shape: "standard", colorA: 0x4ca66b, colorB: 0xd9efbe, finColor: 0x2c6e46 },
    desc: "栖息于阳光浅滩湾各处岛屿周边的常见海鲈，活力十足，是摸鱼新手最常钓到的好朋友。",
  },
  {
    id: "sunshine_perch", name: "暖阳青鱼", en: "Sunbeam Perch", rarity: "common",
    locations: ["lake", "river"], zones: ["shallow", "mid"], time: ["day"],
    sizeCm: [14, 34], weightMidKg: 0.55, baseValue: 9,
    fight: { strength: 0.65, surgeEvery: [4.6, 7.2], heft: 0.75, stamina: 9 },
    look: { shape: "standard", colorA: 0x8db849, colorB: 0xf5d65b, finColor: 0xd97f2b },
    desc: "喜欢在阳光洒落的浅滩成群游弋，鳞片在晴天会折射出柔和金光。",
  },
  {
    id: "sanke_carp", name: "三色锦鲤", en: "Sanke Carp", rarity: "common",
    locations: ["lake"], zones: ["shallow", "mid"], time: ["day"],
    sizeCm: [26, 68], weightMidKg: 2.2, baseValue: 14,
    fight: { strength: 0.82, surgeEvery: [4.4, 7.0], heft: 1.0, stamina: 10 },
    look: { shape: "standard", colorA: 0xf26d44, colorB: 0xfff8eb, finColor: 0x2a2f36, whiskers: true },
    desc: "最初饲养在热带渔村池塘里的观赏锦鲤，红白墨三色花纹优雅动人。",
  },
  {
    id: "hearty_bass", name: "生命鲈鱼", en: "Hearty Bass", rarity: "uncommon",
    locations: ["lake"], zones: ["mid"], time: ["day"],
    sizeCm: [30, 65], weightMidKg: 2.4, baseValue: 26,
    fight: { strength: 1.0, surgeEvery: [4.0, 6.4], heft: 1.15, stamina: 11 },
    look: { shape: "standard", colorA: 0xe86b7a, colorB: 0xffd5c8, finColor: 0xc23e54 },
    desc: "富含滋养成分的珍贵大鲈鱼，传说食用后能让人精神百倍、元气满满。",
  },
  {
    id: "staminoka_bass", name: "精力鲈鱼", en: "Staminoka Bass", rarity: "uncommon",
    locations: ["lake", "river"], zones: ["mid", "deep"], time: ["day"],
    sizeCm: [28, 62], weightMidKg: 1.9, baseValue: 28,
    fight: { strength: 1.12, surgeEvery: [3.6, 5.8], heft: 1.05, stamina: 13 },
    look: { shape: "slim", colorA: 0x52c44d, colorB: 0xe6f78c, finColor: 0x2c8c32 },
    desc: "耐力惊人的翠绿鲈鱼，咬钩后会不知疲倦地绕圈游动，考验钓手耐心。",
  },
  {
    id: "mighty_carp", name: "剑刃鲤鱼", en: "Mighty Carp", rarity: "rare",
    locations: ["lake"], zones: ["mid", "deep"], time: ["night"],
    sizeCm: [40, 88], weightMidKg: 4.8, baseValue: 48,
    fight: { strength: 1.32, surgeEvery: [3.4, 5.6], heft: 1.35, stamina: 13 },
    look: { shape: "standard", colorA: 0xd95338, colorB: 0xf7b955, finColor: 0x9e2a1c, whiskers: true },
    desc: "背鳍锋利如剑的赤红巨鲤，力道刚猛，冲刺时会激起大片白色浪花。",
  },
  {
    id: "armored_carp", name: "铠甲鲤鱼", en: "Armored Carp", rarity: "rare",
    locations: ["lake"], zones: ["deep"], time: ["day", "night"],
    sizeCm: [42, 92], weightMidKg: 5.6, baseValue: 52,
    fight: { strength: 1.28, surgeEvery: [3.8, 6.0], heft: 1.55, stamina: 14 },
    look: { shape: "standard", colorA: 0xc99c38, colorB: 0x7a6548, finColor: 0x544533, whiskers: true },
    desc: "身披宛如古代盾牌般坚硬鳞甲的巨鲤，沉稳厚重，极难被轻易拉动。",
  },
  {
    id: "stealthfin_trout", name: "潜行萤鳟", en: "Stealthfin Trout", rarity: "epic",
    locations: ["lake"], zones: ["deep"], time: ["night"],
    sizeCm: [32, 70], weightMidKg: 2.3, baseValue: 115,
    fight: { strength: 1.25, surgeEvery: [3.1, 5.2], heft: 1.05, stamina: 14 },
    look: { shape: "slim", colorA: 0x4ee6ff, colorB: 0x2c6f9e, finColor: 0x8ef5ff, glow: true },
    desc: "只在夜幕降临时浮现的发光奇鱼，幽蓝荧光如同迷雾森林中的静谧萤火。",
  },
  {
    id: "ancient_golden_koi", name: "百年金鳞锦鲤王", en: "Golden King Koi", rarity: "legendary",
    locations: ["lake"], zones: ["deep"], time: ["night"],
    sizeCm: [65, 130], weightMidKg: 14, baseValue: 360,
    fight: { strength: 1.65, surgeEvery: [2.9, 4.8], heft: 1.65, stamina: 18 },
    look: { shape: "standard", colorA: 0xffc83d, colorB: 0xfff5d6, finColor: 0xff8c24, whiskers: true, tallDorsal: true, glow: true },
    desc: "传说中游弋在阳光浅滩湾深水处的金色锦鲤王，鳞片如纯金般耀眼夺目。",
  },

  // ================ 2. 翡翠珊瑚海 (Emerald Coral Sea) — 9 种 ================
  {
    id: "zora_trout", name: "激流银鳟", en: "Silver Current Trout", rarity: "common",
    locations: ["river"], zones: ["shallow", "mid"], time: ["day"],
    sizeCm: [20, 50], weightMidKg: 1.1, baseValue: 15,
    fight: { strength: 0.84, surgeEvery: [4.1, 6.5], heft: 0.85, stamina: 10 },
    look: { shape: "slim", colorA: 0x7cbde6, colorB: 0xe6f7ff, finColor: 0x4b87b8 },
    desc: "翡翠珊瑚海清澈暖流中的常客，身姿矫健优雅，总爱跃出浪花。",
  },
  {
    id: "chillfin_trout", name: "冰冷雪鳟", en: "Chillfin Trout", rarity: "common",
    locations: ["river"], zones: ["shallow", "mid"], time: ["day", "night"],
    sizeCm: [22, 48], weightMidKg: 1.0, baseValue: 17,
    fight: { strength: 0.88, surgeEvery: [4.0, 6.4], heft: 0.88, stamina: 10 },
    look: { shape: "slim", colorA: 0x8ce2ff, colorB: 0xdff9ff, finColor: 0x3b9ec4 },
    desc: "喜寒的蓝色溪鳟，鳞片触感冰凉如雪山融水，在炎热天气里格外受欢迎。",
  },
  {
    id: "sizzlefin_trout", name: "暖暖火鳟", en: "Sizzlefin Trout", rarity: "uncommon",
    locations: ["river"], zones: ["mid"], time: ["day"],
    sizeCm: [24, 52], weightMidKg: 1.2, baseValue: 28,
    fight: { strength: 0.98, surgeEvery: [3.7, 5.9], heft: 0.95, stamina: 11 },
    look: { shape: "slim", colorA: 0xf26430, colorB: 0xffcc66, finColor: 0xc93418, glow: true },
    desc: "体内蕴含温暖热力的赤橙溪鳟，游过之处仿佛在水面留下一抹暖阳余晖。",
  },
  {
    id: "voltfin_trout", name: "酥麻电鳟", en: "Voltfin Trout", rarity: "uncommon",
    locations: ["river"], zones: ["mid", "deep"], time: ["night"],
    sizeCm: [25, 55], weightMidKg: 1.3, baseValue: 32,
    fight: { strength: 1.08, surgeEvery: [3.2, 5.2], heft: 0.95, stamina: 12 },
    look: { shape: "slim", colorA: 0xf5dc42, colorB: 0xfff8b8, finColor: 0xd69e18, glow: true },
    desc: "遇到危险时会释放微弱电弧的金黄鳟鱼，阴雨天气时尤为活跃。",
  },
  {
    id: "shock_eel", name: "雷鸣清溪鳗", en: "Voltaic River Eel", rarity: "uncommon",
    locations: ["river", "pier"], zones: ["deep"], time: ["night"],
    sizeCm: [60, 145], weightMidKg: 3.1, baseValue: 38,
    fight: { strength: 1.12, surgeEvery: [2.8, 4.6], heft: 1.05, stamina: 13 },
    look: { shape: "long", colorA: 0x3e7a6d, colorB: 0x8ef2d8, finColor: 0x264f47 },
    desc: "夜行性的细长水鳗，在岩石缝隙间穿梭如闪电，挣扎频率极高。",
  },
  {
    id: "fleet_grayling", name: "速速紫罗兰鱼", en: "Fleet Violet Fin", rarity: "rare",
    locations: ["river"], zones: ["shallow", "mid"], time: ["day"],
    sizeCm: [26, 50], weightMidKg: 1.0, baseValue: 54,
    fight: { strength: 1.15, surgeEvery: [3.4, 5.4], heft: 0.9, stamina: 12 },
    look: { shape: "slim", colorA: 0x9b72e8, colorB: 0xe2c7ff, finColor: 0x6f42c1, tallDorsal: true },
    desc: "背鳍宛如紫色风帆的疾速河鱼，在激流中划出的轨迹快得令人目不暇接。",
  },
  {
    id: "luminous_catfish", name: "夜光石鲶鱼", en: "Luminous Catfish", rarity: "rare",
    locations: ["river", "lake"], zones: ["deep"], time: ["night"],
    sizeCm: [48, 110], weightMidKg: 6.8, baseValue: 64,
    fight: { strength: 1.38, surgeEvery: [3.8, 6.0], heft: 1.6, stamina: 15 },
    look: { shape: "standard", colorA: 0x3a6e7d, colorB: 0x5df7e8, finColor: 0x274d59, whiskers: true, glow: true },
    desc: "常年栖息在夜光石矿脉旁的深水巨鲶，长须在夜色中泛着神秘青绿色微光。",
  },
  {
    id: "hearty_salmon", name: "皇家红鲑", en: "Royal Red Salmon", rarity: "epic",
    locations: ["river"], zones: ["mid", "deep"], time: ["night"],
    sizeCm: [58, 115], weightMidKg: 9.2, baseValue: 145,
    fight: { strength: 1.58, surgeEvery: [3.2, 5.1], heft: 1.55, stamina: 16 },
    look: { shape: "slim", colorA: 0x4ca89b, colorB: 0xf2796b, finColor: 0x2c6e66 },
    desc: "远洋顶级珍馐，肥美丰腴且体力惊人，在海岛鱼市能卖出极高价钱。",
  },
  {
    id: "zora_crown_sturgeon", name: "王冠巨古鲟", en: "Crown Giant Sturgeon", rarity: "legendary",
    locations: ["river"], zones: ["deep"], time: ["night"],
    sizeCm: [110, 230], weightMidKg: 34, baseValue: 480,
    fight: { strength: 1.88, surgeEvery: [3.0, 4.8], heft: 2.1, stamina: 21 },
    look: { shape: "long", colorA: 0x86c8e8, colorB: 0xffe484, finColor: 0x4e8eb8, whiskers: true, tallDorsal: true, glow: true },
    desc: "深海活化石般的远古巨鲟，头顶骨甲如银蓝王冠般璀璨夺目。",
  },

  // ================ 3. 狂风怒涛洋 (Gale Storm Ocean) — 9 种 ================
  {
    id: "sunlit_sardine", name: "阳光沙丁鱼", en: "Sunlit Sardine", rarity: "common",
    locations: ["pier", "ocean"], zones: ["shallow", "mid"], time: ["day"],
    sizeCm: [18, 36], weightMidKg: 0.45, baseValue: 16,
    fight: { strength: 0.78, surgeEvery: [4.2, 6.6], heft: 0.78, stamina: 9 },
    look: { shape: "slim", colorA: 0x56a8e8, colorB: 0xdff2ff, finColor: 0x3574b0 },
    desc: "在近海浪花中闪烁着银蓝色波光的灵巧海鱼，常伴随海鸥成群出现。",
  },
  {
    id: "lurelin_porgy", name: "热带赤海鲷", en: "Tropical Red Porgy", rarity: "common",
    locations: ["pier"], zones: ["shallow", "mid"], time: ["day"],
    sizeCm: [26, 56], weightMidKg: 1.7, baseValue: 22,
    fight: { strength: 0.92, surgeEvery: [4.0, 6.4], heft: 1.0, stamina: 11 },
    look: { shape: "standard", colorA: 0xf08c5c, colorB: 0xffe3c4, finColor: 0xc95a36 },
    desc: "海岛鱼市的招牌海产，肉质紧实鲜甜，烤制后香气飘满整个港湾。",
  },
  {
    id: "sand_flounder", name: "暖沙比目鱼", en: "Golden Flounder", rarity: "common",
    locations: ["pier"], zones: ["shallow", "mid"], time: ["day", "night"],
    sizeCm: [30, 65], weightMidKg: 2.1, baseValue: 26,
    fight: { strength: 0.96, surgeEvery: [4.5, 7.0], heft: 1.2, stamina: 11 },
    look: { shape: "flat", colorA: 0xd9b87e, colorB: 0xf7e6be, finColor: 0xa6834c },
    desc: "擅长伪装在金色浅海沙底的扁平鱼，不仔细观察几乎与海底融为一体。",
  },
  {
    id: "mighty_porgy", name: "剑刃海鲷", en: "Mighty Porgy", rarity: "uncommon",
    locations: ["pier"], zones: ["mid", "deep"], time: ["day"],
    sizeCm: [34, 68], weightMidKg: 2.8, baseValue: 44,
    fight: { strength: 1.22, surgeEvery: [3.6, 5.6], heft: 1.2, stamina: 13 },
    look: { shape: "standard", colorA: 0xe64848, colorB: 0xffb38a, finColor: 0xa82424, tallDorsal: true },
    desc: "富含强健营养素的朱红海鲷，背鳍如勇士之刃般挺拔，拉扯劲道十足。",
  },
  {
    id: "armored_porgy", name: "铠甲海鲷", en: "Armored Porgy", rarity: "uncommon",
    locations: ["pier"], zones: ["mid", "deep"], time: ["night"],
    sizeCm: [35, 70], weightMidKg: 3.2, baseValue: 46,
    fight: { strength: 1.2, surgeEvery: [3.8, 6.0], heft: 1.38, stamina: 14 },
    look: { shape: "standard", colorA: 0xf0be48, colorB: 0xffeaa3, finColor: 0xb88420 },
    desc: "全身覆盖厚实金黄骨鳞的海鲷，传说渔夫们甚至会用它的鳞片制作护身符。",
  },
  {
    id: "coral_butterfly", name: "珊瑚蝴蝶鱼", en: "Coral Butterflyfish", rarity: "rare",
    locations: ["pier"], zones: ["shallow", "mid"], time: ["day"],
    sizeCm: [18, 38], weightMidKg: 0.7, baseValue: 68,
    fight: { strength: 1.05, surgeEvery: [3.2, 5.0], heft: 0.85, stamina: 12 },
    look: { shape: "round", colorA: 0xffd24d, colorB: 0xff78a8, finColor: 0x3ecce8, tallDorsal: true },
    desc: "色彩绚丽如热带珊瑚的精灵鱼，在碧蓝晴朗的浅湾中翩翩起舞。",
  },
  {
    id: "puff_blowfish", name: "鼓鼓河豚", en: "Puff Blowfish", rarity: "rare",
    locations: ["pier"], zones: ["mid"], time: ["day"],
    sizeCm: [22, 46], weightMidKg: 1.8, baseValue: 76,
    fight: { strength: 1.25, surgeEvery: [3.3, 5.2], heft: 1.45, stamina: 13 },
    look: { shape: "round", colorA: 0x6fd19c, colorB: 0xfff5d1, finColor: 0xe89b3c },
    desc: "一上钩就会气鼓鼓地胀成圆球的调皮海鱼，可爱的外表下藏着不小的重量。",
  },
  {
    id: "thunder_manta", name: "雷光魔鬼鱼", en: "Thunder Manta Ray", rarity: "epic",
    locations: ["pier", "ocean"], zones: ["deep"], time: ["night"],
    sizeCm: [95, 190], weightMidKg: 42, baseValue: 210,
    fight: { strength: 1.72, surgeEvery: [3.1, 5.0], heft: 1.85, stamina: 18 },
    look: { shape: "ray", colorA: 0x37528a, colorB: 0x7ae8ff, finColor: 0xf7e35e, glow: true },
    desc: "张开双翼滑翔于海浪之下的优雅巨鳐，翼缘闪烁着细碎的湛蓝电光。",
  },
  {
    id: "wind_waker_marlin", name: "驭风青旗鱼", en: "Wind Waker Marlin", rarity: "legendary",
    locations: ["pier", "ocean"], zones: ["deep"], time: ["day"],
    sizeCm: [170, 340], weightMidKg: 145, baseValue: 680,
    fight: { strength: 2.15, surgeEvery: [2.7, 4.4], heft: 2.35, stamina: 24 },
    look: { shape: "billed", colorA: 0x2d8cf0, colorB: 0x9ef0ff, finColor: 0x1b4f9c, tallDorsal: true, glow: true },
    desc: "乘着海风破浪疾驰的大海之王，高耸背鳍宛如大海原上的传奇风帆。",
  },

  // ================ 4. 月影无尽渊 (Moonlit Abyss) — 9 种 ================
  {
    id: "starlight_mackerel", name: "星光鲭鱼", en: "Starlight Mackerel", rarity: "common",
    locations: ["ocean"], zones: ["shallow", "mid"], time: ["day", "night"],
    sizeCm: [28, 52], weightMidKg: 1.1, baseValue: 28,
    fight: { strength: 0.95, surgeEvery: [3.9, 6.2], heft: 0.9, stamina: 10 },
    look: { shape: "slim", colorA: 0x3b78b8, colorB: 0xbce6ff, finColor: 0x264d7d },
    desc: "远海成群穿梭的流线型海鱼，背部斑纹在月光下仿佛映照着漫天星河。",
  },
  {
    id: "hyrule_tuna", name: "深海蓝鳍金枪鱼", en: "Deep Bluefin Tuna", rarity: "uncommon",
    locations: ["ocean"], zones: ["mid", "deep"], time: ["day", "night"],
    sizeCm: [95, 220], weightMidKg: 75, baseValue: 135,
    fight: { strength: 1.75, surgeEvery: [3.2, 5.0], heft: 2.1, stamina: 19 },
    look: { shape: "slim", colorA: 0x29507d, colorB: 0xcbe0f0, finColor: 0xf5cc47 },
    desc: "深海中的蓝色疾风，爆发力惊人，必须配备强韧钓线才能与之抗衡。",
  },
  {
    id: "crimson_snapper", name: "绯红深海鲷", en: "Crimson Reef Snapper", rarity: "rare",
    locations: ["ocean", "pier"], zones: ["mid", "deep"], time: ["day"],
    sizeCm: [42, 85], weightMidKg: 5.0, baseValue: 92,
    fight: { strength: 1.42, surgeEvery: [3.4, 5.4], heft: 1.35, stamina: 14 },
    look: { shape: "standard", colorA: 0xe35249, colorB: 0xffa899, finColor: 0xa82b24 },
    desc: "栖息在海底古代石柱群间的赤红大鲷，色泽艳丽，价值不菲。",
  },
  {
    id: "emerald_mahi", name: "翡翠鬼头刀", en: "Emerald Mahi-Mahi", rarity: "rare",
    locations: ["ocean"], zones: ["mid"], time: ["day"],
    sizeCm: [75, 145], weightMidKg: 13, baseValue: 165,
    fight: { strength: 1.65, surgeEvery: [3.0, 4.9], heft: 1.5, stamina: 16 },
    look: { shape: "standard", colorA: 0x38c97a, colorB: 0xffe04d, finColor: 0x1e8f75, tallDorsal: true },
    desc: "披着翡翠与流金色彩的海上杂技师，上钩后会接连跃出水面翻腾。",
  },
  {
    id: "abyss_lantern", name: "深渊蓝光灯笼鱼", en: "Abyssal Lanternfish", rarity: "epic",
    locations: ["ocean"], zones: ["deep"], time: ["night"],
    sizeCm: [35, 75], weightMidKg: 3.8, baseValue: 260,
    fight: { strength: 1.55, surgeEvery: [2.9, 4.8], heft: 1.35, stamina: 16 },
    look: { shape: "round", colorA: 0x243b5c, colorB: 0x4ee6ff, finColor: 0x4ee6ff, glow: true },
    desc: "游弋在月影深渊底部的奇异发光鱼，体表霓虹般的幽蓝纹路格外迷人。",
  },
  {
    id: "ghost_eel", name: "幽灵透明海鳗", en: "Phantom Ribbon Eel", rarity: "epic",
    locations: ["ocean"], zones: ["deep"], time: ["night"],
    sizeCm: [120, 240], weightMidKg: 8.5, baseValue: 295,
    fight: { strength: 1.7, surgeEvery: [2.5, 4.2], heft: 1.4, stamina: 18 },
    look: { shape: "long", colorA: 0x99d9ff, colorB: 0xe6f8ff, finColor: 0x7a8eff, tallDorsal: true, glow: true },
    desc: "通体如月光薄纱般半透明的深海灵鳗，在月色深渊中如丝带般飘动。",
  },
  {
    id: "silver_swordfish", name: "白银月刃剑鱼", en: "Moonblade Swordfish", rarity: "epic",
    locations: ["ocean"], zones: ["deep"], time: ["night"],
    sizeCm: [155, 305], weightMidKg: 118, baseValue: 420,
    fight: { strength: 2.05, surgeEvery: [2.6, 4.3], heft: 2.2, stamina: 23 },
    look: { shape: "billed", colorA: 0x8ea8c9, colorB: 0xe8f2ff, finColor: 0x4d6b94, glow: true },
    desc: "月夜下的深海剑客，修长银吻宛如划破海面的新月利刃。",
  },
  {
    id: "guardian_mechafish", name: "深海钢铁机械鱼", en: "Deep Sea Mechafish", rarity: "legendary",
    locations: ["ocean"], zones: ["deep"], time: ["day", "night"],
    sizeCm: [90, 175], weightMidKg: 64, baseValue: 780,
    fight: { strength: 2.2, surgeEvery: [2.5, 4.1], heft: 2.3, stamina: 24 },
    look: { shape: "round", colorA: 0x4d5661, colorB: 0xffa438, finColor: 0x4ee6ff, whiskers: true, glow: true },
    desc: "沉落海底的神秘深海探测机械鱼，至今仍在月影深渊中默默巡航。",
  },
  {
    id: "levias_dragonfish", name: "极光苍穹巨龙鱼", en: "Aurora Sky Dragonfish", rarity: "legendary",
    locations: ["ocean"], zones: ["deep"], time: ["night"],
    sizeCm: [220, 420], weightMidKg: 195, baseValue: 1200,
    fight: { strength: 2.45, surgeEvery: [2.4, 4.0], heft: 2.6, stamina: 28 },
    look: { shape: "long", colorA: 0x4ee6ff, colorB: 0xffdc6b, finColor: 0xff7597, whiskers: true, tallDorsal: true, glow: true },
    desc: "疯狂摸鱼世界中最梦幻的深海巨龙鱼，鳞光如极光般流转，捕获者堪称传奇摸鱼王！",
  },
];

FISH_SPECIES.push(...EXTRA_FISH);

export const FISH_BY_ID = Object.fromEntries(FISH_SPECIES.map((f) => [f.id, f]));

export const sizeMid = (sp) => (sp.sizeCm[0] + sp.sizeCm[1]) / 2;

/**
 * Crown size check for Hyrule Compendium bragging rights:
 * Gold Large Crown >= 92% of max size; Small Crown <= 8% of min size.
 */
export function getSizeCrown(sp, sizeCm) {
  const span = sp.sizeCm[1] - sp.sizeCm[0];
  if (span <= 0) return null;
  const t = (sizeCm - sp.sizeCm[0]) / span;
  if (t >= 0.88) return "large";
  if (t <= 0.1) return "small";
  return null;
}
