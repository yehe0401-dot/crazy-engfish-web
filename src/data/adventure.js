import { FIXED_REEFS, STARTER_REEF, ISLAND_QUEST_REEF_ID } from "./reefFishing.js";
import { SAFE_ZONES, getDockPoint } from "./vesselData.js";
import { needsCatIngredient } from "./islandRecipes.js";

export const CAT_GROW_MS = 4 * 60 * 1000;
export const CONSTRUCTION_SITES = [
  {
    id: "shell-builders", name: "拓浪号施工船", x: -235, z: 161,
    jobs: [
      { kind: "fish", reefId: "sunlit-1", speciesId: "lagoon_1", amount: 3, reward: 240 },
      { kind: "stone", reefId: "sunlit-2", amount: 5, reward: 300 },
    ],
  },
  {
    id: "coral-builders", name: "珊瑚号施工船", x: 576, z: 202,
    jobs: [
      { kind: "fish", reefId: "coral-1", speciesId: "coral_1", amount: 4, reward: 380 },
      { kind: "stone", reefId: "coral-2", amount: 6, reward: 450 },
    ],
  },
];

export const SUNLIGHT_PORT = { ...getDockPoint(SAFE_ZONES[0]), id: "sunlight-port", name: "阳光岛码头", kind: "port" };
export const ADVENTURE_REEFS = [STARTER_REEF, ...FIXED_REEFS];
export const reefById = id => ADVENTURE_REEFS.find(reef => reef.id === id);

export function contractProgress(state, site) {
  const progress = state.adventure.jobs[site.id];
  const job = site.jobs[progress?.active];
  if (!job) return 0;
  if (job.kind === "fish") return state.inventory.filter(fish => fish.contractSite === site.id).length;
  return Math.min(progress.count, state.materials.stone);
}

export function adventureObjective(state) {
  const stage = state.islandQuest.stage;
  if (stage === "collect") return STARTER_REEF;
  if (stage === "return") return SUNLIGHT_PORT;
  const cat = state.adventure.cat;
  if (!cat.islandId) return needsCatIngredient(state)?.source ?? reefById(ISLAND_QUEST_REEF_ID);
  const island = state.customIslands.find(i => i.id === cat.islandId);
  if (island && cat.total === 0) return { ...getDockPoint(island), id: island.id, name: "cat 猫岛", kind: "port" };
  if (cat.stock > 0 && !cat.tavern) return SUNLIGHT_PORT;
  const site = CONSTRUCTION_SITES.find(s => state.adventure.jobs[s.id]?.active != null);
  if (!site) return null;
  const progress = state.adventure.jobs[site.id];
  const job = site.jobs[progress.active];
  return contractProgress(state, site) >= job.amount ? { ...site, kind: "construction" } : reefById(job.reefId);
}

export function createAdventureState() {
  return { jobs: {}, catCredit: false, cat: { islandId: "", stock: 0, total: 0, nextAt: 0, tavern: false } };
}
