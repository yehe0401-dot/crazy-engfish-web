// Fleet Collaborative Fishing Rounds + Zone Combo Engine (V2.0)
// Pure, testable state logic:
// - Single active fishing round at a time; unique round ID + single-settlement guard
// - Actual participating rods = 1 (if playerParticipating) + actual crew count (capped by vessel fishingSlots - 1)
// - Max 3 fish per rod; multi-fish rolls are 100% independent (never duplicate species/letter/crown!)
// - Zone combo tracks player's chosen cast letter zone (not caught letter); survives codex/chat/board views

import { VESSEL_STAGES } from "../data/vesselData.js";
import { rollFish } from "../fish/spawning.js";
import { rollFreeCastLetter } from "../data/letters.js";

export const COMBO_MULTI_FISH_TABLE = Object.freeze([
  { minStreak: 8, single: 0.35, double: 0.45, triple: 0.20 },
  { minStreak: 5, single: 0.55, double: 0.35, triple: 0.10 },
  { minStreak: 3, single: 0.75, double: 0.20, triple: 0.05 },
  { minStreak: 1, single: 1.00, double: 0.00, triple: 0.00 },
]);

export function rollMultiFishCount(streak = 1, schoolBonus = 0, random = Math.random) {
  let row = COMBO_MULTI_FISH_TABLE[COMBO_MULTI_FISH_TABLE.length - 1];
  for (const r of COMBO_MULTI_FISH_TABLE) {
    if (streak >= r.minStreak) {
      row = r;
      break;
    }
  }
  const tripleP = Math.min(0.45, row.triple + schoolBonus * 0.12);
  const doubleP = Math.min(0.55, row.double + schoolBonus * 0.18);
  const roll = random();
  if (roll < tripleP) return 3;
  if (roll < tripleP + doubleP) return 2;
  return 1;
}

export class ZoneComboTracker {
  constructor(initial = null) {
    this.letterIndex = initial?.letterIndex ?? null;
    this.siteId = initial?.siteId ?? null;
    this.streak = initial?.streak ?? 0;
  }

  recordSuccess(letterIndex, siteId = "default") {
    if (this.letterIndex === letterIndex && this.siteId === siteId) {
      this.streak += 1;
    } else {
      this.letterIndex = letterIndex;
      this.siteId = siteId;
      this.streak = 1;
    }
    return this.streak;
  }

  reset() {
    this.streak = 0;
    this.letterIndex = null;
    this.siteId = null;
  }

  toJSON() {
    return { letterIndex: this.letterIndex, siteId: this.siteId, streak: this.streak };
  }
}

/**
 * Generates 1..3 completely independent fish for a single rod cast.
 * Never copies species, letter, size, weight, or crown from fish #1!
 */
export function rollIndependentRodCatches(ctx, count = 1, random = Math.random) {
  const safeCount = Math.max(1, Math.min(3, count | 0));
  const out = [];
  for (let i = 0; i < safeCount; i++) {
    const fish = rollFish(ctx);
    if (Number.isInteger(ctx.letterIndex)) {
      fish.letter = rollFreeCastLetter(ctx.letterIndex, random);
    }
    out.push(fish);
  }
  return out;
}

let _nextRoundSeq = 1;

export class FleetFishingManager {
  constructor() {
    this.activeRound = null;
  }

  canStartInOpenSea(vesselStage = 0) {
    const st = VESSEL_STAGES[vesselStage] || VESSEL_STAGES[0];
    return Boolean(st.openSeaFishing);
  }

  getAvailableSlots(vesselStage = 0) {
    const st = VESSEL_STAGES[vesselStage] || VESSEL_STAGES[0];
    return Math.max(1, st.fishingSlots ?? 1);
  }

  getRoundDurationMs(vesselStage = 0) {
    const st = VESSEL_STAGES[vesselStage] || VESSEL_STAGES[0];
    return Math.max(6, st.fishingRoundDuration ?? 10) * 1000;
  }

  startRound({
    vesselStage = 0,
    fishingSiteId = "shore",
    seaId = "lake",
    crew = [],
    playerParticipating = true,
    now = Date.now(),
  } = {}) {
    if (this.activeRound && this.activeRound.status === "active") {
      return { ok: false, reason: "round_active", round: this.activeRound };
    }
    const maxSlots = this.getAvailableSlots(vesselStage);
    const crewCap = Math.max(0, maxSlots - (playerParticipating ? 1 : 0));
    const activeCrew = Array.isArray(crew) ? crew.slice(0, crewCap) : [];
    if (!playerParticipating && activeCrew.length === 0) {
      return { ok: false, reason: "no_participants" };
    }

    const durMs = this.getRoundDurationMs(vesselStage);
    const round = {
      id: `round_${String(_nextRoundSeq++).padStart(4, "0")}`,
      vesselStage,
      fishingSiteId,
      seaId,
      availableSlots: maxSlots,
      startedAt: now,
      endsAt: now + durMs,
      playerParticipating: Boolean(playerParticipating),
      playerFinished: !playerParticipating,
      crewParticipants: activeCrew.map((m, idx) => ({
        crewId: m.id || `crew_${idx}`,
        name: m.name || `船员${idx + 1}`,
        doneAt: now + Math.round(durMs * (0.45 + 0.5 * ((idx + 1) / Math.max(1, activeCrew.length)))),
        finished: false,
      })),
      pendingCrewCatches: [],
      status: "active",
      settled: false,
    };
    this.activeRound = round;
    return { ok: true, round };
  }

  markPlayerFinished() {
    if (!this.activeRound) return;
    this.activeRound.playerFinished = true;
  }

  /**
   * Advances crew progress; returns readyToSettle=true ONLY when round timer elapsed
   * AND player has finished personal reeling (never cuts off active player reel!).
   */
  update(now = Date.now()) {
    const r = this.activeRound;
    if (!r || r.status !== "active") return { readyToSettle: false, round: r };

    for (const cp of r.crewParticipants) {
      if (!cp.finished && now >= cp.doneAt) {
        cp.finished = true;
      }
    }
    const allCrewDone = r.crewParticipants.every((c) => c.finished);
    const ready = r.playerFinished && (now >= r.endsAt || allCrewDone);
    return { readyToSettle: ready, round: r };
  }

  /**
   * Settles crew catches exactly once per round.
   * Calls `rollCrewFishFn(crewParticipant)` -> up to 3 fish max per crew rod.
   */
  settleRound(rollCrewFishFn) {
    const r = this.activeRound;
    if (!r || r.settled || r.status !== "active") {
      return { settled: false, catches: [], round: r };
    }
    r.settled = true;
    r.status = "completed";
    const catches = [];
    for (const cp of r.crewParticipants) {
      const fishList = rollCrewFishFn ? rollCrewFishFn(cp, r) : [];
      const capped = Array.isArray(fishList) ? fishList.slice(0, 3) : [];
      for (const f of capped) catches.push({ crewId: cp.crewId, crewName: cp.name, fish: f });
    }
    r.pendingCrewCatches = catches;
    this.activeRound = null;
    return { settled: true, catches, round: r };
  }

  /** Cleanly cancels an active round on unmoor / leaving site / capsize (never deducts already-bagged player fish). */
  cancelRound() {
    const r = this.activeRound;
    if (!r) return null;
    r.status = "cancelled";
    r.settled = true;
    this.activeRound = null;
    return r;
  }
}

export function summarizeFleetDiscoveries(results = []) {
  if (!Array.isArray(results) || results.length === 0) return null;
  let newSpecies = 0;
  let crowns = 0;
  let records = 0;
  const newLetters = new Set();
  const completedWords = [];
  for (const r of results) {
    if (!r) continue;
    if (r.isNew) newSpecies += 1;
    if (r.crown === "large" || r.crown === "small") crowns += 1;
    if (r.isRecord) records += 1;
    const kd = r.knowledge;
    if (kd?.discovered) {
      if (kd.letter) newLetters.add(kd.letter);
      if (Array.isArray(kd.completedWords)) {
        for (const w of kd.completedWords) {
          if (w?.word && !completedWords.includes(w.word)) completedWords.push(w.word);
        }
      }
    }
  }
  const bits = [];
  if (newSpecies > 0) bits.push(`🆕 新鱼种 ×${newSpecies}`);
  if (newLetters.size > 0) bits.push(`🔤 新字母 ${[...newLetters].slice(0, 6).join("/")}`);
  if (completedWords.length > 0) bits.push(`📖 词汇完成 ${completedWords.slice(0, 3).join(", ")}`);
  if (crowns > 0) bits.push(`👑 冠军鱼 ×${crowns}`);
  if (records > 0) bits.push(`📏 破纪录 ×${records}`);
  return {
    total: results.length,
    hasMilestones: bits.length > 0,
    summaryText: bits.join(" · "),
  };
}
