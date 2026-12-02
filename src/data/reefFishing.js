import { LOCATION_BY_ID } from "./locationData.js";
import { getVoyageZone, getVoyageZoneAt, INTRO_REEF, ISLAND_BUILD_STONE } from "./vesselData.js";

export const REEF_LETTER_GROUPS = ["abcdefg", "hijklm", "nopqrst", "uvwxyz"];
export const STARTER_REEF = { ...INTRO_REEF, id: "tutorial-reef", name: "教学礁石", bank: 0, letters: "a" };
export const ISLAND_QUEST_GOAL = 5;
export const ISLAND_QUEST_REEF_ID = "cat-reef";
export const ISLAND_QUEST_STONE = ISLAND_BUILD_STONE;

export const FIXED_REEFS = [
  { id: "sunlit-1", name: "贝壳礁", x: -180, z: 95, bank: 0 },
  { id: "sunlit-2", name: "燕尾礁", x: -60, z: 252, bank: 1 },
  { id: "sunlit-3", name: "海风礁", x: 146, z: 164, bank: 2 },
  { id: "sunlit-4", name: "银砂礁", x: 240, z: -125, bank: 3 },
  { id: "sunlit-build", name: "海鸥礁", x: 66, z: 117, bank: 0 },
  { id: ISLAND_QUEST_REEF_ID, name: "猫岛筑岛礁", x: 122, z: 73, bank: 0 },
  { id: "sunlit-outpost", name: "白浪筑岛礁", x: 172, z: -258, bank: 1, buildable: true },
  { id: "coral-outpost", name: "碧湾筑岛礁", x: 655, z: -100, bank: 2, buildable: true },
  { id: "coral-1", name: "红珊瑚礁", x: 480, z: 120, bank: 0 },
  { id: "coral-2", name: "潮鸣礁", x: -520, z: 180, bank: 1 },
  { id: "coral-3", name: "绿藻礁", x: 780, z: -305, bank: 2 },
  { id: "coral-4", name: "蓝脊礁", x: -820, z: -260, bank: 3 },
  { id: "storm-supply", name: "逐风礁", x: 165, z: -1630, bank: 0 },
  { id: "abyss-supply", name: "月光礁", x: 285, z: -3250, bank: 0 },
  { id: "frontier-supply", name: "远边礁", x: 330, z: -22300, bank: 1 },
];

export function reefProfile(reef) {
  const zone = getVoyageZoneAt(reef.x, reef.z);
  const location = LOCATION_BY_ID[zone.locId];
  const fishTable = reef.id === STARTER_REEF.id
    ? location.fishTable.filter(([id]) => ["hyrule_bass", "sunshine_perch", "sanke_carp"].includes(id))
    : location.fishTable.filter((_, i) => i % REEF_LETTER_GROUPS.length === reef.bank);
  return {
    ...reef,
    reserve: FIXED_REEFS.includes(reef) && !reef.buildable && reef.id !== ISLAND_QUEST_REEF_ID,
    sea: zone.id,
    seaName: zone.name,
    letters: reef.letters ?? REEF_LETTER_GROUPS[reef.bank],
    fishTable,
    location,
    tier: zone.maxFishSizeTier,
  };
}

export function starterFishCount(stock) {
  return stock[STARTER_REEF.id]?.counts?.a ?? 0;
}
