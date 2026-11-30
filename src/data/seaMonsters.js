// Fixed Sea Monster Territories & English Word BOSS Challenge Configurations (V1)
// Zero player levels / combat power — difficulty scales purely via word length, repeated letters,
// bar speed, target window width, and mistake tolerance.

export const SEA_MONSTERS = Object.freeze([
  {
    id: "boss_apple_001",
    name: "苹果巨蟹",
    enName: "Reef Apple Crab",
    monsterType: "crab", // B01 礁岩巨蟹
    word: "APPLE",
    meaningZh: "苹果",
    icon: "🍎",
    position: { x: 95, z: -135 }, // Inside Sunlight Lighthouse 260m radius for immediate discovery & playtesting
    territoryRadius: 56,
    triggerRadius: 22,
    barSpeed: 0.72,
    targetWidth: 1.35, // generous target window in letter-index units
    maxMistakes: 3,
    firstReward: { stone: 6, bedrock: 2, gold: 120, wordFish: "APPLE" },
    repeatReward: { stone: 2, bedrock: 0, gold: 35, wordFish: "APPLE" },
  },
  {
    id: "boss_fish_002",
    name: "碧海巨蛇",
    enName: "Emerald Sea Serpent",
    monsterType: "serpent", // B03 碧海巨蛇
    word: "BANANA",
    meaningZh: "香蕉",
    icon: "🍌",
    position: { x: -245, z: -260 }, // Outside initial lighthouse (dark sea until explored/lit!)
    territoryRadius: 64,
    triggerRadius: 24,
    barSpeed: 0.85,
    targetWidth: 1.2,
    maxMistakes: 3,
    firstReward: { stone: 8, bedrock: 3, gold: 180, wordFish: "BANANA" },
    repeatReward: { stone: 2, bedrock: 0, gold: 45, wordFish: "BANANA" },
  },
  {
    id: "boss_octopus_003",
    name: "深海章鱼",
    enName: "Abyssal Octopus",
    monsterType: "octopus", // B02 深海章鱼
    word: "OCTOPUS",
    meaningZh: "章鱼",
    icon: "🐙",
    position: { x: 240, z: -380 }, // Deep dark sea territory
    territoryRadius: 68,
    triggerRadius: 25,
    barSpeed: 0.96,
    targetWidth: 1.12,
    maxMistakes: 3,
    firstReward: { stone: 10, bedrock: 4, gold: 260, wordFish: "OCTOPUS" },
    repeatReward: { stone: 3, bedrock: 0, gold: 60, wordFish: "OCTOPUS" },
  },
]);

export const SEA_MONSTER_BY_ID = Object.freeze(
  Object.fromEntries(SEA_MONSTERS.map((m) => [m.id, m]))
);

/** Ensures save state has per-slot sea monster records & bedrock material counter without breaking old saves. */
export function ensureSeaMonsterState(state) {
  if (!state || typeof state !== "object") return {};
  if (!state.seaMonsterRecords || typeof state.seaMonsterRecords !== "object") {
    state.seaMonsterRecords = {};
  }
  if (!state.materials) state.materials = { wood: 2, rope: 1, part: 0, barrel: 0, stone: 0 };
  if (typeof state.materials.bedrock !== "number") state.materials.bedrock = 0;
  return state.seaMonsterRecords;
}

/** Future shipping-route interface: returns true once the monster's first-clear threat is lifted. */
export function isMonsterTerritoryCleared(state, bossId) {
  return Boolean(state?.seaMonsterRecords?.[bossId]?.firstCleared);
}
