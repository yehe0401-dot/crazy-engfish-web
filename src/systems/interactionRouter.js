// BATCH_01 BASELINE_STABILITY_V1 — Centralized Input Gate & Single-Dispatch Interaction Router.
// Ensures editable inputs / blocking modals never leak into world movement or hotkeys,
// and guarantees 1 KeyB press settles at most 1 interaction.

export const INTERACTION_TYPES = Object.freeze({
  CLOSE_MODAL: "close_modal",
  WORD_BOSS: "word_boss",
  OPENING_CAMPAIGN: "opening_campaign",
  TEAHOUSE: "teahouse",
  WORKSHOP_QUEST: "workshop_quest",
  TAVERN_QUEST: "tavern_quest",
  QUARRY_QUEST: "quarry_quest",
  FISH_VAULT: "fish_vault",
  ADVENTURE: "adventure",
  BEACH_TREASURE: "beach_treasure",
  PORT_ENTRY: "port_entry",
  HARBOR_OWNER: "harbor_owner",
  RECRUIT: "recruit",
  LOCAL_DUEL: "local_duel",
  AUTONOMY_MINE: "autonomy_mine",
  AUTONOMY_FISH_FARM: "autonomy_fish_farm",
  AUTONOMY_RESIDENT: "autonomy_resident",
  RESIDENT_BOARD: "resident_board",
  // Reserved for future batches (not implemented in BATCH_01)
  CREATION: "creation",
  TOUR_GUIDE: "tour_guide",
  CRAB: "crab",
  SEAT: "seat",
  CONTINENT_INTERACTABLE: "continent_interactable",
  FALLBACK_MENU: "fallback_menu",
});

export function isEditableInput(target) {
  if (!target || typeof target !== "object") return false;
  const tag = typeof target.tagName === "string" ? target.tagName.toUpperCase() : "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  if (typeof target.getAttribute === "function") {
    const ce = target.getAttribute("contenteditable");
    if (ce === "" || ce === "true" || ce === "plaintext-only") return true;
  }
  if (typeof target.closest === "function") {
    try {
      if (target.closest("[contenteditable='true'], [contenteditable='']")) return true;
    } catch {}
  }
  return false;
}

/**
 * Unified input gate: returns false when typing in an editable element
 * or when a blocking UI overlay/modal/dialogue/menu owns keyboard input.
 */
export function shouldHandleWorldInput(event, uiState = {}) {
  const target = event?.target ?? null;
  if (isEditableInput(target)) return false;
  if (uiState.dialogueOpen || uiState.modalOpen || uiState.menuOpen || uiState.paused) {
    return false;
  }
  return true;
}

/**
 * Picks at most one highest-priority valid candidate.
 * Higher `priority` wins; ties break by smaller `distance` (default Infinity).
 */
export function resolveInteraction(candidates) {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  let best = null;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c || c.enabled === false) continue;
    if (!best) {
      best = c;
      continue;
    }
    const pA = Number.isFinite(c.priority) ? c.priority : 0;
    const pB = Number.isFinite(best.priority) ? best.priority : 0;
    if (pA > pB) {
      best = c;
    } else if (pA === pB) {
      const dA = Number.isFinite(c.distance) ? c.distance : Infinity;
      const dB = Number.isFinite(best.distance) ? best.distance : Infinity;
      if (dA < dB) best = c;
    }
  }
  return best;
}

/**
 * Single-dispatch B-key interaction settlement: evaluates candidates in priority order
 * and executes at most one action handler. If a candidate's handler returns `false`,
 * it falls through to the next eligible candidate; the first handler that does not
 * return `false` settles the press immediately.
 */
export function dispatchInteraction(candidates, handlers = {}) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { dispatched: false, type: null, result: false };
  }
  const ordered = candidates
    .filter((c) => c && c.enabled !== false)
    .sort((a, b) => {
      const pDiff = (Number.isFinite(b.priority) ? b.priority : 0) - (Number.isFinite(a.priority) ? a.priority : 0);
      if (pDiff !== 0) return pDiff;
      const dA = Number.isFinite(a.distance) ? a.distance : Infinity;
      const dB = Number.isFinite(b.distance) ? b.distance : Infinity;
      return dA - dB;
    });

  for (let i = 0; i < ordered.length; i++) {
    const candidate = ordered[i];
    const fn = typeof candidate.run === "function" ? candidate.run : handlers[candidate.type];
    if (typeof fn !== "function") continue;
    const result = fn(candidate);
    if (result !== false) {
      return { dispatched: true, type: candidate.type, result };
    }
  }
  return { dispatched: false, type: null, result: false };
}
