// Central mutable game state (S), shared event bus, and finite state machine.

import { EventBus } from "../utils/utils.js";
import { createAdventureState } from "../data/adventure.js";
import { CONFIG } from "../data/config.js";
import { INTRO_VESSEL_SPAWN, HARBOR_RAID_FISH } from "../data/vesselData.js";
import { CONTINENT_PLAYER_SPAWN } from "../data/centralContinentLayout.js";
import { createDefaultLighthouses } from "../systems/chartFog.js";

export const events = new EventBus();

export const Phase = {
  MENU: "MENU",
  IDLE: "IDLE",
  CHARGING: "CHARGING",
  FLYING: "FLYING",
  WAITING: "WAITING",
  BITE: "BITE",
  REELING: "REELING",
  CATCH: "CATCH",
  RETRIEVING: "RETRIEVING",
  SHOP: "SHOP",
  JOURNAL: "JOURNAL",
  MAP: "MAP",
  VESSEL: "VESSEL",
  BAG: "BAG",
  CREW: "CREW",
  RECRUIT: "RECRUIT",
};

const GAMEPLAY_PHASES = new Set([
  Phase.IDLE, Phase.CHARGING, Phase.FLYING, Phase.WAITING,
  Phase.BITE, Phase.REELING, Phase.RETRIEVING,
]);

export const isGameplayPhase = (p) => GAMEPLAY_PHASES.has(p);

export class StateMachine {
  constructor() {
    this.defs = {};
    this.current = null;
    this.prev = null;
  }
  register(name, def) {
    this.defs[name] = def || {};
  }
  set(name, data) {
    if (this.current === name) return;
    const from = this.current;
    this.defs[from]?.exit?.(name);
    this.prev = from;
    this.current = name;
    events.emit("phase", { from, to: name, data });
    this.defs[name]?.enter?.(data);
  }
  is(...names) {
    return names.includes(this.current);
  }
}

export const machine = new StateMachine();

export function createDefaultState() {
  return {
    version: 1,
    profile: {
      money: CONFIG.economy.startMoney,
      xp: 0,
      level: 1,
      skinIndex: 0,
      statPoints: 0,
      attrs: { sailing: 0, strength: 0, luck: 0, cargo: 0, hull: 0 },
    },
    gear: {
      owned: { rods: [0], reels: [0], lines: [0], baits: [0] },
      equipped: { rods: 0, reels: 0, lines: 0, baits: 0 },
    },
    world: {
      current: "lake",
      unlocked: ["lake"],
      hour: CONFIG.time.startHour,
      weather: "clear",
      onIsland: true,
      avatar: {
        mode: "island",
        islandId: "harbor_0",
        x: CONTINENT_PLAYER_SPAWN.x,
        y: CONTINENT_PLAYER_SPAWN.y,
        z: CONTINENT_PLAYER_SPAWN.z,
        yaw: CONTINENT_PLAYER_SPAWN.yaw,
      },
    },
    journal: {}, // speciesId -> { count, bestSize, bestWeight, first, crowns: { large, small } }
    fishKnowledge: {}, // speciesId -> { discoveredLetters: ['A', ...] }
    trackedKnowledgeWord: null, // { speciesId, wordId } | null
    knowledgeMeta: { introSeen: false, tutorialOpened: false },
    milestonesClaimed: [],
    vessel: {
      stage: 0,
      distance: 10,
      x: 3.2,
      z: -6.2,
      heading: 0,
      moored: true,
      hp: 60,
      upgrades: { speed: 0, hp: 0, bag: 0 },
    },
    surfRescue: { pending: false, lastSafeIslandId: "harbor_0", settled: false },
    frontier: { step: "complete", introTalkSeen: true, sold: true, elapsed: 0, raidTravel: 0, raidRemaining: 0, originalVessel: null },
    boss: {
      ramDefeated: false,
      finalCleared: false,
    },
    materials: { wood: 2, rope: 1, part: 0, barrel: 0, stone: 0, rock: 0, bedrock: 0, crystal: 0, iron: 0, nature: 0 },
    crew: [],
    customIslands: [],
    lighthouses: createDefaultLighthouses(),
    seaRoutes: [],
    monsterTerritories: [],
    seaMonsterRecords: {},
    islandBuilder: { schemaVersion: 2, activeLayoutId: "harbor_0", privateIslands: {}, coopMaxPlayers: 4 },
    reefLetterFish: {},
    reefStoneMined: {},
    adventure: createAdventureState(),
    islandQuest: { stage: "complete", introSeen: true },
    freeOpeningMode: true,
    starterGearMeta: {
      rodCondition: "BROKEN_BUT_USABLE",
      surfboardCondition: "LOW_DURABILITY_BUT_USABLE",
    },
    openingQuest: {
      step: "free_explore", // GAP-003: decoupled free opening; legacy steps preserved for existing saves only
      hasRod: true,
      fTalked: false,
      fCaught: false,
      workshopRodGifted: false,
      workshopUpgraded: false,
      tavernWon: false,
      stoneCount: 0,
      woodCount: 0,
      tutorialDuelLosses: 0,
      escortSaved: false,
      vaultTested: false,
      islandSubStep: 0,
      boardingUnlocked: true,
      crabRaidDone: false,
    },
    fishVault: [],
    inventory: [],
    fishingDuel: { active: null, result: null, pending: [] },
    englishLearning: { seenJokes: [], favoriteJokes: [], revealedJokes: [], treasures: {}, dugSpots: {}, totalStudied: 0 },
    harborRecords: { matches: {}, sightings: {}, personal: {} },
    stats: { casts: 0, catches: 0, earned: 0, snaps: 0, bestSpecies: null, bestSize: 0 },
    settings: { volume: 0.8, muted: false, quality: "high" },
  };
}

export const S = createDefaultState();

export function assignState(next) {
  for (const key of Object.keys(S)) delete S[key];
  Object.assign(S, next);
}
