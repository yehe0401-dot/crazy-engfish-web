// BATCH_06: CHARACTER_TOUR_AND_ISLAND_GUARDIAN_V1 — Provisional Island Guardian Configuration.
// Explicitly separates provisional test tuning from approved release numbers.
// Strict rule: 3 hostile fish waves + 3 word fishing challenges = immediate victory (NO 4th wave, NO extra final hit!).

import { PROCEDURAL_DRAGON_ANCHOR } from "../world/worldGenerator.js";

export const GUARDIAN_CONFIGS = Object.freeze({
  ISLAND_GUARDIAN_001: Object.freeze({
    id: "ISLAND_GUARDIAN_001",
    tuningStatus: "PROVISIONAL",
    nameZh: "盘岛渊蛇（暂定测试名）",
    targetIslandId: "guardian_isle_01",
    monsterHabitat: "FIXED_ISLAND_TERRITORY",
    visualDesign: "COILED_AROUND_ISLAND",
    position: Object.freeze({ x: 1620, y: 0, z: -1380 }),
    territoryRadius: 110,
    encounterRadius: 72,
    requiredHostileFishWaves: 3,
    requiredWordChallenges: 3,
    extraFinalAttackRequired: false,
    hostileFishWaves: Object.freeze([
      Object.freeze({ waveIndex: 1, enemyCount: 3, enemyProfileId: "reef_barracuda_provisional" }),
      Object.freeze({ waveIndex: 2, enemyCount: 4, enemyProfileId: "storm_sawfish_provisional" }),
      Object.freeze({ waveIndex: 3, enemyCount: 5, enemyProfileId: "abyss_angler_provisional" }),
    ]),
    wordChallenges: Object.freeze([
      Object.freeze({ id: "GW_APPLE", word: "APPLE", letters: Object.freeze(["A", "P", "P", "L", "E"]) }),
      Object.freeze({ id: "GW_OCEAN", word: "OCEAN", letters: Object.freeze(["O", "C", "E", "A", "N"]) }),
      Object.freeze({ id: "GW_CORAL", word: "CORAL", letters: Object.freeze(["C", "O", "R", "A", "L"]) }),
    ]),
    wordChallengeIds: Object.freeze(["GW_APPLE", "GW_OCEAN", "GW_CORAL"]),
    rewards: Object.freeze({
      islandDevelopmentRights: true,
      dragonClue: true,
    }),
    dragonTargetRegionId: "MOON_ABYSS",
    dragonAnchor: PROCEDURAL_DRAGON_ANCHOR,
  }),
});

export function getGuardianConfig(guardianId = "ISLAND_GUARDIAN_001") {
  return GUARDIAN_CONFIGS[guardianId] || null;
}
