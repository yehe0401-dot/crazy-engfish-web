// Additional species for the four fishing regions. Legacy species IDs remain stable.
const BANKS = [
  [
    "lake",
    "lagoon",
    [
      "银鳞鳀",
      "青纹鲱",
      "蜜纹鳉",
      "红翅鰕虎",
      "苇影泥鳅",
      "墨背鲫",
      "黄尾鲴",
      "白吻鲻",
      "夕照鲦",
      "琉璃斗鱼",
      "铜斑鮈",
      "翡翠鳜",
      "云鳍草鱼",
      "花额乌鳢",
      "莲池鳖鲷",
      "曙光金鲢"
    ]
  ],
  [
    "river",
    "coral",
    [
      "蓝雀鲷",
      "薄荷丝鳍",
      "斑点狗母鱼",
      "扇尾鹦哥鱼",
      "豹纹眶棘鲈",
      "柠檬天竺鲷",
      "紫斑宝石鱼",
      "珊瑚火焰鲷",
      "白带兔鱼",
      "赤鳍石鲈",
      "桃纹隆头鱼",
      "棋盘鲀",
      "琥珀羊鱼",
      "星纹石斑",
      "鬼面鳞鲀",
      "银冠苏眉"
    ]
  ],
  [
    "pier",
    "storm",
    [
      "黑背竹荚鱼",
      "浪背鲳",
      "青鳞鲭",
      "赤尾鲹",
      "宽翼飞鱼",
      "南风鲉",
      "白纹狗鳕",
      "紫背龙占",
      "风眼燕魟",
      "铁蓝油鱼",
      "白边海狼",
      "逆风沙虎",
      "雷眼长吻鳐",
      "风暴大比目",
      "折浪鲣",
      "霜纹旗鱼"
    ]
  ],
  [
    "ocean",
    "abyss",
    [
      "铜腹棘鲷",
      "夜幕鳕",
      "黑帆金枪鱼",
      "月背长尾鳕",
      "琉光灯笼鱼",
      "黑珠尖吻鱼",
      "盲眼须鳕",
      "赤刺棘鳍鱼",
      "巨口吞鳗",
      "夜航翻车鱼",
      "苍翼蝠鲼",
      "月牙巨鲹",
      "寒渊皇带鱼",
      "黑潮长吻鲛",
      "古甲腔棘鱼",
      "白昼吞海鲛"
    ]
  ]
];

const PALETTES = [
  [0x5d9e7d, 0xe9e3b4, 0x3b6d57], [0x337d9b, 0xaee0e7, 0x256280],
  [0xb36b42, 0xf9cd9f, 0x8a4438], [0x735ca5, 0xddc5ef, 0x563d7a],
  [0x346576, 0xbad4c2, 0x263d6d], [0x776048, 0xead4a3, 0x634940],
  [0x97485e, 0xf3bbc5, 0x733457], [0x3d566f, 0xb6cbeb, 0x36456c],
];
const RANKS = ["common", "common", "common", "common", "common", "uncommon", "uncommon", "uncommon", "uncommon", "rare", "rare", "rare", "epic", "epic", "epic", "legendary"];
const WEIGHTS = { common: 10, uncommon: 6.5, rare: 3.4, epic: 1.75, legendary: 0.6 };
const SHAPES = [
  ["slim","slim","slim","standard","long","round","standard","slim","slim","standard","standard","standard","standard","long","round","standard"],
  ["round","standard","long","round","standard","round","slim","standard","round","standard","standard","round","slim","standard","round","round"],
  ["slim","flat","slim","standard","slim","standard","long","standard","ray","long","long","standard","ray","flat","standard","billed"],
  ["standard","standard","standard","long","round","billed","standard","standard","long","round","ray","standard","long","long","standard","long"],
];
const HABITATS = ["群游在明亮的浅水边缘", "喜欢沿礁缝寻找食物", "常在涌浪下方逆流游动", "栖息在背光的深水断层"];
const extraFish = BANKS.flatMap(([location, prefix, names], tier) => names.map((name, i) => {
  const [colorA, colorB, finColor] = PALETTES[(i + tier * 3) % PALETTES.length];
  const size = [13, 24, 43, 76][tier] + i * [3, 4, 8, 15][tier];
  const shape = SHAPES[tier][i];
  return {
    id: `${prefix}_${i + 1}`, name, rarity: RANKS[i],
    locations: [location], zones: i < 5 ? ["shallow", "mid", "deep"] : i < 12 ? ["mid", "deep"] : ["deep"],
    time: i % 4 === 0 ? ["night"] : ["day", "night"],
    sizeCm: [size, Math.round(size * (1.55 + (i % 4) * 0.14))],
    weightMidKg: Math.round(Math.pow(size / 30, 2.55) * (shape === "long" ? 0.48 : 1.05) * 100) / 100,
    baseValue: Math.round((12 + tier * 13) * (1 + i * 0.28)),
    fight: { strength: 0.67 + tier * 0.41 + i * 0.085, surgeEvery: [4.2 - tier * 0.32, 7.5 - i * 0.11], heft: 0.75 + tier * 0.55 + i * 0.09, stamina: 9 + tier * 4 + i },
    look: { shape, colorA, colorB, finColor, whiskers: location === "lake" && (i === 4 || i === 10) },
    desc: `${HABITATS[tier]}，${["会贴着水底躲避船影。","冲刺时容易甩开松弛的鱼线。","成鱼背鳍在水下很显眼。","受惊后会迅速折返。"][i % 4]}`,
  };
}));

export const EXTRA_FISH = extraFish;
export function getExtraFishTable(location) {
  return EXTRA_FISH.filter(fish => fish.locations.includes(location)).map(fish => [fish.id, WEIGHTS[fish.rarity]]);
}
