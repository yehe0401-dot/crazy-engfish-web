// 3-Slot localStorage persistence with SaveRuntime write-protection gate,
// pre-migration backup, post-write verification, and unknown/future-field preservation.

import { CONFIG } from "../data/config.js";
import { S, createDefaultState, assignState, events } from "./gameState.js";
import { deepMerge } from "../utils/utils.js";
import { ensureChartState } from "../systems/chartFog.js";
import { ensureSeaMonsterState } from "../data/seaMonsters.js";
import { ensureFishKnowledgeState } from "../systems/fishKnowledge.js";
import { ensureManagementState, catchUpWorldSimulation } from "../systems/islandAutonomy.js";
import { ensureFishSchoolsState } from "../systems/fishSchools.js";
import { ensureOceanEcologyState, catchUpOceanEcology } from "../systems/oceanEcology.js";
import { classifyWorldSaveMode, createWorldRuntimeState, WORLD_MODE } from "../systems/worldRuntime.js";
import { ensureCreationKnowledgeState } from "../systems/creationKnowledge.js";

export const SAVE_SLOT_COUNT = 3;
export const CURRENT_SAVE_SCHEMA_VERSION = 1;
const ACTIVE_SLOT_KEY = `${CONFIG.saveKey}_active_slot`;
const slotKey = (idx) => `${CONFIG.saveKey}_slot_${idx}`;
const backupKey = (idx) => `${CONFIG.saveKey}_backup_slot_${idx}`;

export const SaveRuntime = {
  status: "UNINITIALIZED", // "UNINITIALIZED" | "EMPTY" | "READY" | "RECOVERY_REQUIRED"
  activeSlot: 0,
  loadedSlot: null, // GP-GAP-006: strict binding to the slot currently loaded in memory S
  allowWrite: false,
  lastError: null,
  backupKey: null,
  schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
};

export function getSaveRuntime() {
  return { ...SaveRuntime };
}

function getStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function probeStorage(storage) {
  if (!storage) return false;
  try {
    const probe = "__tideline_probe__";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

let storageOk = probeStorage(getStorage());

let activeSlot = 0;
if (storageOk) {
  try {
    const st = getStorage();
    // Migrate legacy single save into Slot 0 once if Slot 0 is empty!
    const legacy = st.getItem(CONFIG.saveKey);
    if (legacy && !st.getItem(slotKey(0))) {
      st.setItem(backupKey(0), legacy);
      st.setItem(slotKey(0), legacy);
    }
    const savedSlot = parseInt(st.getItem(ACTIVE_SLOT_KEY) || "0", 10);
    if (savedSlot >= 0 && savedSlot < SAVE_SLOT_COUNT) activeSlot = savedSlot;
  } catch {
    activeSlot = 0;
  }
}
SaveRuntime.activeSlot = activeSlot;


export function isShowcaseSession(stateOverride = null) {
  if (stateOverride && stateOverride.isShowcaseSession) return true;
  if (S && S.isShowcaseSession) return true;
  if (typeof window !== "undefined" && window.location) {
    const qs = String(window.location.search || "");
    if (qs.includes("showcase=") && !qs.includes("showcase=full_game")) return true;
  }
  return false;
}

export function getActiveSlot() {
  return activeSlot;
}

export function setActiveSlot(idx) {
  if (isShowcaseSession()) return activeSlot;
  const clamped = Math.max(0, Math.min(SAVE_SLOT_COUNT - 1, idx | 0));
  activeSlot = clamped;
  SaveRuntime.activeSlot = clamped;
  // GP-GAP-006: switching activeSlot without loading it MUST revoke write permission
  // so autosave can never overwrite the new slot with the previous slot's in-memory S.
  if (SaveRuntime.loadedSlot !== clamped) {
    SaveRuntime.allowWrite = false;
    if (SaveRuntime.status !== "RECOVERY_REQUIRED") {
      SaveRuntime.status = "UNINITIALIZED";
    }
  }
  const st = getStorage();
  if (st && probeStorage(st)) {
    try {
      st.setItem(ACTIVE_SLOT_KEY, String(activeSlot));
    } catch {}
  }
  return activeSlot;
}

export function hasSave(slotIdx = activeSlot, customStorage = null) {
  const st = getStorage(customStorage);
  if (!st) return false;
  try {
    return st.getItem(slotKey(slotIdx)) !== null;
  } catch {
    return false;
  }
}

export function getBackupForSlot(slotIdx = activeSlot, customStorage = null) {
  const st = getStorage(customStorage);
  if (!st) return null;
  try {
    return st.getItem(backupKey(slotIdx));
  } catch {
    return null;
  }
}

/** Explicitly clears recovery write-lock ONLY when user chooses to reset/overwrite a corrupt slot. */
export function clearRecoveryLock() {
  SaveRuntime.status = "EMPTY";
  SaveRuntime.loadedSlot = SaveRuntime.activeSlot;
  SaveRuntime.allowWrite = true;
  SaveRuntime.lastError = null;
}

/** Returns lightweight summaries for all 3 save slots to render in the Main Menu & Pause Menu! */
export function listSaveSlots(customStorage = null) {
  const st = getStorage(customStorage);
  const out = [];
  for (let i = 0; i < SAVE_SLOT_COUNT; i++) {
    let data = null;
    let corrupt = false;
    if (st) {
      try {
        const raw = st.getItem(slotKey(i));
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            data = parsed;
          } else {
            corrupt = true;
          }
        }
      } catch {
        corrupt = true;
      }
    }
    out.push({
      slot: i,
      active: i === activeSlot,
      empty: !data && !corrupt,
      corrupt,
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

/**
 * Safe write with SaveRuntime loaded-slot binding, write-protection gate,
 * pre-write snapshot rollback, and post-write readback verification (GP-GAP-006).
 * Strictly blocks autosave/manual write when active slot is in RECOVERY_REQUIRED state
 * or when target slot does not match the currently loaded slot in memory.
 */
export function safeWriteSlot(slotIdx = activeSlot, stateOverride = null, customStorage = null) {
  if (isShowcaseSession(stateOverride)) {
    return { ok: false, reason: "SHOWCASE_ISOLATED", slot: slotIdx };
  }
  if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx >= SAVE_SLOT_COUNT) {
    return { ok: false, reason: "INVALID_SLOT", slot: slotIdx };
  }
  const st = getStorage(customStorage);
  if (!st || (!customStorage && !storageOk && !probeStorage(st))) {
    return { ok: false, reason: "STORAGE_UNAVAILABLE" };
  }
  if (!customStorage) storageOk = true;

  if (SaveRuntime.status === "RECOVERY_REQUIRED" && slotIdx === SaveRuntime.activeSlot) {
    return { ok: false, reason: "RECOVERY_REQUIRED", error: SaveRuntime.lastError };
  }
  if (!stateOverride) {
    if (SaveRuntime.loadedSlot === null || slotIdx !== SaveRuntime.loadedSlot) {
      return {
        ok: false,
        reason: "CROSS_SLOT_WRITE_BLOCKED",
        targetSlot: slotIdx,
        loadedSlot: SaveRuntime.loadedSlot,
        activeSlot: SaveRuntime.activeSlot,
      };
    }
    if (!SaveRuntime.allowWrite) {
      return { ok: false, reason: "WRITE_LOCKED" };
    }
  } else if (!SaveRuntime.allowWrite && slotIdx === SaveRuntime.activeSlot) {
    return { ok: false, reason: "WRITE_LOCKED" };
  }

  const key = slotKey(slotIdx);
  let prevRaw = null;
  try {
    prevRaw = st.getItem(key);
  } catch {
    prevRaw = null;
  }

  const restorePrev = () => {
    if (prevRaw === null) return;
    try {
      st.setItem(key, prevRaw);
    } catch {}
  };

  try {
    const baseState = stateOverride || (
      vesselSavePosition
        ? { ...S, vessel: { ...S.vessel, ...vesselSavePosition } }
        : S
    );
    const payloadObj = {
      ...baseState,
      saveSchemaVersion: baseState.saveSchemaVersion ?? CURRENT_SAVE_SCHEMA_VERSION,
    };
    const serialized = JSON.stringify(payloadObj);
    st.setItem(key, serialized);

    // Post-write readback verification
    const readback = st.getItem(key);
    if (readback !== serialized) {
      restorePrev();
      SaveRuntime.lastError = "POST_WRITE_MISMATCH";
      events.emit("save:write_failed", { slot: slotIdx, reason: "POST_WRITE_MISMATCH" });
      return { ok: false, reason: "POST_WRITE_MISMATCH" };
    }
    JSON.parse(readback);

    if (slotIdx === SaveRuntime.loadedSlot && SaveRuntime.status === "EMPTY") {
      SaveRuntime.status = "READY";
    }
    SaveRuntime.lastError = null;
    events.emit("save:done", { slot: slotIdx });
    return { ok: true, slot: slotIdx, bytes: serialized.length };
  } catch (err) {
    restorePrev();
    const errMsg = String(err?.message || err);
    SaveRuntime.lastError = `WRITE_ERROR: ${errMsg}`;
    events.emit("save:write_failed", { slot: slotIdx, reason: "WRITE_ERROR", error: errMsg });
    return { ok: false, reason: "WRITE_ERROR", error: errMsg };
  }
}

export function saveGame(slotIdx = activeSlot) {
  return safeWriteSlot(slotIdx).ok;
}

/**
 * Safe load with pre-migration backup, corrupt-save write lock (RECOVERY_REQUIRED),
 * and unknown/future-field preservation (without initializing future gameplay).
 */
export function safeLoadSlot(slotIdx = activeSlot, customStorage = null) {
  setActiveSlot(slotIdx);
  const st = getStorage(customStorage);
  if (!st || (!customStorage && !storageOk && !probeStorage(st))) {
    assignState(createDefaultState());
    SaveRuntime.status = "EMPTY";
    SaveRuntime.loadedSlot = null;
    SaveRuntime.allowWrite = false;
    SaveRuntime.lastError = "STORAGE_UNAVAILABLE";
    SaveRuntime.backupKey = null;
    return { ok: false, status: SaveRuntime.status, reason: "STORAGE_UNAVAILABLE" };
  }
  if (!customStorage) storageOk = true;

  const key = slotKey(activeSlot);
  const bKey = backupKey(activeSlot);
  let raw = null;
  try {
    raw = st.getItem(key);
  } catch (err) {
    assignState(createDefaultState());
    SaveRuntime.status = "RECOVERY_REQUIRED";
    SaveRuntime.loadedSlot = null;
    SaveRuntime.allowWrite = false;
    SaveRuntime.lastError = String(err?.message || err);
    SaveRuntime.backupKey = null;
    return { ok: false, status: SaveRuntime.status, reason: "STORAGE_READ_ERROR", error: SaveRuntime.lastError };
  }

  if (raw === null || raw === "") {
    const fresh = createDefaultState();
    fresh.worldRuntime = createWorldRuntimeState({ mode: classifyWorldSaveMode(null) });
    ensureCreationKnowledgeState(fresh);
    assignState(fresh);
    SaveRuntime.status = "EMPTY";
    SaveRuntime.loadedSlot = activeSlot;
    SaveRuntime.allowWrite = true;
    SaveRuntime.lastError = null;
    SaveRuntime.backupKey = null;
    return { ok: true, status: SaveRuntime.status, isEmpty: true };
  }

  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    // Corrupt JSON: preserve raw slot untouched and strictly lock out saveGame()!
    try { st.setItem(bKey, raw); } catch {}
    assignState(createDefaultState());
    SaveRuntime.status = "RECOVERY_REQUIRED";
    SaveRuntime.loadedSlot = null;
    SaveRuntime.allowWrite = false;
    SaveRuntime.lastError = `JSON_PARSE_ERROR: ${err?.message || err}`;
    SaveRuntime.backupKey = bKey;
    events.emit("save:recovery_required", { slot: activeSlot, error: SaveRuntime.lastError, backupKey: bKey });
    return { ok: false, status: SaveRuntime.status, reason: "CORRUPT_JSON", error: SaveRuntime.lastError };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    try { st.setItem(bKey, raw); } catch {}
    assignState(createDefaultState());
    SaveRuntime.status = "RECOVERY_REQUIRED";
    SaveRuntime.loadedSlot = null;
    SaveRuntime.allowWrite = false;
    SaveRuntime.lastError = "INVALID_SAVE_ROOT";
    SaveRuntime.backupKey = bKey;
    events.emit("save:recovery_required", { slot: activeSlot, error: SaveRuntime.lastError, backupKey: bKey });
    return { ok: false, status: SaveRuntime.status, reason: "INVALID_SAVE_ROOT", error: SaveRuntime.lastError };
  }

  try {
    // Pre-migration backup whenever schema version is absent or older than current
    const prevVersion = typeof parsed.saveSchemaVersion === "number" ? parsed.saveSchemaVersion : 0;
    let wroteBackup = false;
    if (prevVersion < CURRENT_SAVE_SCHEMA_VERSION) {
      try {
        st.setItem(bKey, raw);
        wroteBackup = true;
      } catch {}
    }

    const base = createDefaultState();
    const state = deepMerge(base, parsed);

    // Preserve any unknown / future top-level fields verbatim without initializing future gameplay
    for (const [k, v] of Object.entries(parsed)) {
      if (!(k in state)) {
        state[k] = v;
      }
    }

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
    ensureCreationKnowledgeState(state);
    ensureManagementState(state);
    ensureFishSchoolsState(state);
    catchUpOceanEcology(state);
    catchUpWorldSimulation(state);
    if (!state.worldRuntime || typeof state.worldRuntime !== "object") {
      const detectedMode = classifyWorldSaveMode(parsed);
      state.worldRuntime = createWorldRuntimeState({
        worldSeed: typeof state.worldSeed === "number" ? state.worldSeed : 133742,
        mode: detectedMode,
      });
    }
    state.saveSchemaVersion = Math.max(CURRENT_SAVE_SCHEMA_VERSION, prevVersion);

    assignState(state);
    SaveRuntime.status = "READY";
    SaveRuntime.loadedSlot = activeSlot;
    SaveRuntime.allowWrite = true;
    SaveRuntime.lastError = null;
    SaveRuntime.backupKey = wroteBackup ? bKey : null;
    SaveRuntime.schemaVersion = state.saveSchemaVersion;
    return { ok: true, status: SaveRuntime.status, migrated: prevVersion < CURRENT_SAVE_SCHEMA_VERSION, backupKey: SaveRuntime.backupKey };
  } catch (err) {
    // Migration/hydration failure: do NOT overwrite existing slot!
    try { st.setItem(bKey, raw); } catch {}
    assignState(createDefaultState());
    SaveRuntime.status = "RECOVERY_REQUIRED";
    SaveRuntime.loadedSlot = null;
    SaveRuntime.allowWrite = false;
    SaveRuntime.lastError = `MIGRATION_ERROR: ${err?.message || err}`;
    SaveRuntime.backupKey = bKey;
    events.emit("save:recovery_required", { slot: activeSlot, error: SaveRuntime.lastError, backupKey: bKey });
    return { ok: false, status: SaveRuntime.status, reason: "MIGRATION_ERROR", error: SaveRuntime.lastError };
  }
}

/** Loads the selected slot into S (or initializes a fresh default state if empty). */
export function loadGame(slotIdx = activeSlot) {
  const res = safeLoadSlot(slotIdx);
  return res.ok && !res.isEmpty;
}

export function deleteSaveSlot(slotIdx, customStorage = null) {
  const st = getStorage(customStorage);
  if (st) {
    try {
      st.removeItem(slotKey(slotIdx));
    } catch {}
  }
  if (slotIdx === activeSlot) {
    assignState(createDefaultState());
    SaveRuntime.status = "EMPTY";
    SaveRuntime.loadedSlot = activeSlot;
    SaveRuntime.allowWrite = true;
    SaveRuntime.lastError = null;
    SaveRuntime.backupKey = null;
  }
}

export function resetSave() {
  deleteSaveSlot(activeSlot);
}
