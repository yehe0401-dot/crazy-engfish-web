// 3-Slot localStorage persistence with automatic legacy save migration into Slot 0!

import { CONFIG } from "../data/config.js";
import { S, createDefaultState, assignState, events } from "./gameState.js";
import { deepMerge } from "../utils/utils.js";
import { ensureChartState } from "../systems/chartFog.js";
import { ensureSeaMonsterState } from "../data/seaMonsters.js";
import { ensureFishKnowledgeState } from "../systems/fishKnowledge.js";
import { ensureManagementState, catchUpWorldSimulation } from "../systems/islandAutonomy.js";
import { ensureFishSchoolsState } from "../systems/fishSchools.js";
import { ensureOceanEcologyState, catchUpOceanEcology } from "../systems/oceanEcology.js";

export const SAVE_SLOT_COUNT = 3;
const ACTIVE_SLOT_KEY = `${CONFIG.saveKey}_active_slot`;
const slotKey = (idx) => `${CONFIG.saveKey}_slot_${idx}`;

let storageOk = true;
try {
  const probe = "__tideline_probe__";
  localStorage.setItem(probe, "1");
  localStorage.removeItem(probe);
} catch {
  storageOk = false;
}

let activeSlot = 0;
if (storageOk) {
  try {
    // Migrate legacy single save into Slot 0 once if Slot 0 is empty!
    const legacy = localStorage.getItem(CONFIG.saveKey);
    if (legacy && !localStorage.getItem(slotKey(0))) {
      localStorage.setItem(slotKey(0), legacy);
    }
    const savedSlot = parseInt(localStorage.getItem(ACTIVE_SLOT_KEY) || "0", 10);
    if (savedSlot >= 0 && savedSlot < SAVE_SLOT_COUNT) activeSlot = savedSlot;
  } catch {
    activeSlot = 0;
  }
}

export function getActiveSlot() {
  return activeSlot;
}

export function setActiveSlot(idx) {
  const clamped = Math.max(0, Math.min(SAVE_SLOT_COUNT - 1, idx | 0));
  activeSlot = clamped;
  if (storageOk) {
    try {
      localStorage.setItem(ACTIVE_SLOT_KEY, String(activeSlot));
    } catch {}
  }
  return activeSlot;
}

export function hasSave(slotIdx = activeSlot) {
  if (!storageOk) return false;
  try {
    return localStorage.getItem(slotKey(slotIdx)) !== null;
  } catch {
    return false;
  }
}

/** Returns lightweight summaries for all 3 save slots to render in the Main Menu & Pause Menu! */
export function listSaveSlots() {
  const out = [];
  for (let i = 0; i < SAVE_SLOT_COUNT; i++) {
    let data = null;
    if (storageOk) {
      try {
        const raw = localStorage.getItem(slotKey(i));
        if (raw) data = JSON.parse(raw);
      } catch {}
    }
    out.push({
      slot: i,
      active: i === activeSlot,
      empty: !data,
      level: data?.profile?.level ?? 1,
      money: data?.profile?.money ?? 0,
      stage: data?.vessel?.stage ?? 0,
      catches: data?.stats?.catches ?? 0,
      finalCleared: Boolean(data?.boss?.finalCleared),
    });
  }
  return out;
}

let vesselSavePosition = null;

export function setVesselSavePosition(position) {
  vesselSavePosition = position;
}

export function saveGame(slotIdx = activeSlot) {
  if (!storageOk) return false;
  try {
    const state = vesselSavePosition
      ? { ...S, vessel: { ...S.vessel, ...vesselSavePosition } }
      : S;
    localStorage.setItem(slotKey(slotIdx), JSON.stringify(state));
    events.emit("save:done", { slot: slotIdx });
    return true;
  } catch {
    return false;
  }
}

/** Loads the selected slot into S (or initializes a fresh default state if empty). */
export function loadGame(slotIdx = activeSlot) {
  setActiveSlot(slotIdx);
  if (!storageOk) {
    assignState(createDefaultState());
    return false;
  }
  try {
    const raw = localStorage.getItem(slotKey(activeSlot));
    if (!raw) {
      assignState(createDefaultState());
      return false;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      assignState(createDefaultState());
      return false;
    }
    const state = deepMerge(createDefaultState(), parsed);
    delete state.profile.passiveIndex;
    delete state.profile.talentLocked;
    if (!parsed.frontier) state.frontier.step = "complete";
    ensureChartState(state);
    ensureSeaMonsterState(state);
    ensureFishKnowledgeState(state);
    if (!state.surfRescue || typeof state.surfRescue !== "object") {
      state.surfRescue = { pending: false, lastSafeIslandId: "harbor_0", settled: false };
    }
    if (state.vessel?.stage === 0 && (state.vessel?.hp ?? 1) <= 0) {
      state.surfRescue.pending = true;
    }
    ensureOceanEcologyState(state);
    ensureManagementState(state);
    ensureFishSchoolsState(state);
    catchUpOceanEcology(state);
    catchUpWorldSimulation(state);
    assignState(state);
    return true;
  } catch {
    assignState(createDefaultState());
    return false;
  }
}

export function deleteSaveSlot(slotIdx) {
  if (storageOk) {
    try {
      localStorage.removeItem(slotKey(slotIdx));
    } catch {}
  }
  if (slotIdx === activeSlot) {
    assignState(createDefaultState());
  }
}

export function resetSave() {
  deleteSaveSlot(activeSlot);
}
