// Sequential A-Z Dynamic Timing Bar + Final Independent Unscramble Spelling Challenge (V1)
// Zero levels/combat power; pure English spelling + timing skill.
// Exports pure state-machine helpers for unit verification + responsive PC/mobile UI controller.

import { LETTERS } from "../data/letters.js";
import { ensureSeaMonsterState } from "../data/seaMonsters.js";
import { clamp } from "../utils/utils.js";

export function createWordChallengeState(spec) {
  const targetWord = String(spec.word || "APPLE").toUpperCase();
  return {
    bossId: spec.id,
    spec,
    targetWord,
    targetLetters: targetWord.split(""),
    currentIndex: 0,
    capturedLetters: [], // [{ id, letter }] — temporary challenge tokens only!
    mistakes: 0,
    maxMistakes: spec.maxMistakes ?? 3,
    phase: "timing", // "timing" | "spelling" | "success" | "failed" | "cancelled"
    settled: false,
    startedAt: Date.now(),
    cursorRatio: 0,
    cursorDir: 1,
    inputLock: false,
    // Spelling phase state
    scrambledTiles: [], // [{ id, letter, used }]
    placedTileIds: [],
  };
}

/** Deterministic/shuffled scramble guaranteeing result != targetWord when length >= 2 and >1 distinct letter. */
export function scrambleCapturedLetters(capturedLetters, rng = Math.random) {
  const list = capturedLetters.map((item) => ({ id: item.id, letter: item.letter, used: false }));
  const orig = list.map((x) => x.letter).join("");
  const unique = new Set(list.map((x) => x.letter));
  for (let attempt = 0; attempt < 8; attempt++) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    if (unique.size <= 1 || list.map((x) => x.letter).join("") !== orig) break;
  }
  return list;
}

/** Pure timing-bar letter submission with duplicate-letter independence, mistake cap & phase transition. */
export function submitTimingLetter(state, hitLetter, rng = Math.random) {
  if (!state || state.phase !== "timing" || state.inputLock || state.settled) {
    return { accepted: false, reason: "locked" };
  }
  const idx = state.currentIndex;
  const expected = state.targetLetters[idx];
  const normalized = String(hitLetter || "").toUpperCase();

  if (normalized !== expected) {
    state.mistakes += 1;
    state.cursorRatio = 0;
    state.cursorDir = 1;
    if (state.mistakes >= state.maxMistakes) {
      state.phase = "failed";
      return { accepted: true, success: false, failed: true, expected, hit: normalized };
    }
    return { accepted: true, success: false, failed: false, expected, hit: normalized };
  }

  state.capturedLetters.push({ id: idx, letter: expected });
  state.currentIndex += 1;
  state.cursorRatio = 0;
  state.cursorDir = 1;

  if (state.currentIndex === state.targetLetters.length) {
    state.phase = "spelling";
    state.scrambledTiles = scrambleCapturedLetters(state.capturedLetters, rng);
    state.placedTileIds = [];
    return { accepted: true, success: true, enterSpelling: true, expected };
  }
  return { accepted: true, success: true, enterSpelling: false, expected };
}

export function placeSpellingTile(state, tileId) {
  if (!state || state.phase !== "spelling") return false;
  const tile = state.scrambledTiles.find((t) => t.id === tileId && !t.used);
  if (!tile) return false;
  tile.used = true;
  state.placedTileIds.push(tile.id);
  return true;
}

export function undoSpellingTile(state) {
  if (!state || state.phase !== "spelling" || !state.placedTileIds.length) return false;
  const lastId = state.placedTileIds.pop();
  const tile = state.scrambledTiles.find((t) => t.id === lastId);
  if (tile) tile.used = false;
  return true;
}

export function resetSpellingTiles(state) {
  if (!state || state.phase !== "spelling") return false;
  state.placedTileIds = [];
  for (const t of state.scrambledTiles) t.used = false;
  return true;
}

export function checkSpellingAnswer(state) {
  if (!state || state.phase !== "spelling" || state.settled) return { complete: false, correct: false };
  if (state.placedTileIds.length !== state.targetLetters.length) return { complete: false, correct: false };
  const attempt = state.placedTileIds
    .map((id) => state.scrambledTiles.find((t) => t.id === id)?.letter || "")
    .join("");
  if (attempt === state.targetWord) {
    state.phase = "success";
    return { complete: true, correct: true, attempt };
  }
  return { complete: true, correct: false, attempt };
}

/** Single-settlement reward payout (prevents double settlement; separates first-clear vs repeat-clear). */
export function settleMonsterVictory(S, state) {
  if (!state || state.phase !== "success" || state.settled) return null;
  state.settled = true;
  const records = ensureSeaMonsterState(S);
  const prev = records[state.bossId];
  const isFirst = !prev?.firstCleared;
  const reward = isFirst ? state.spec.firstReward : state.spec.repeatReward;
  const elapsedMs = Math.max(1000, Date.now() - state.startedAt);

  S.materials.stone = (S.materials.stone || 0) + (reward.stone || 0);
  S.materials.bedrock = (S.materials.bedrock || 0) + (reward.bedrock || 0);
  S.profile.money = (S.profile.money || 0) + (reward.gold || 0);
  S.stats.earned = (S.stats.earned || 0) + (reward.gold || 0);

  records[state.bossId] = {
    bossId: state.bossId,
    word: state.targetWord,
    firstCleared: true,
    clearCount: (prev?.clearCount || 0) + 1,
    bestTimeMs: prev?.bestTimeMs ? Math.min(prev.bestTimeMs, elapsedMs) : elapsedMs,
  };
  return { isFirst, reward, elapsedMs, record: records[state.bossId] };
}

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);

export class WordBossChallengeUI {
  constructor({ S, audio, hud, events, saveGame, seaMonsters, onClose }) {
    this.S = S;
    this.audio = audio;
    this.hud = hud;
    this.events = events;
    this.saveGame = saveGame;
    this.seaMonsters = seaMonsters;
    this.onClose = onClose;

    this.modal = $("screen-word-boss");
    this.titleEl = $("wb-title");
    this.subEl = $("wb-sub");
    this.mistakesEl = $("wb-mistakes");
    this.rowsEl = $("wb-rows");
    this.timingBox = $("wb-timing-box");
    this.targetHintEl = $("wb-target-hint");
    this.barTrack = $("wb-bar-track");
    this.barTarget = $("wb-bar-target");
    this.barCursor = $("wb-bar-cursor");
    this.barLetters = $("wb-bar-letters");
    this.hitBtn = $("wb-hit-btn");

    this.spellBox = $("wb-spell-box");
    this.spellHintEl = $("wb-spell-hint");
    this.spellSlotsEl = $("wb-spell-slots");
    this.spellPoolEl = $("wb-spell-pool");
    this.spellMsgEl = $("wb-spell-msg");

    this.resultBox = $("wb-result-box");
    this.resultTitleEl = $("wb-result-title");
    this.resultDescEl = $("wb-result-desc");

    this.state = null;
    this._lockTimer = 0;

    if (this.barLetters) {
      this.barLetters.textContent = LETTERS.toUpperCase();
    }
    this._bindEvents();
  }

  get active() {
    return Boolean(this.state && this.modal && !this.modal.classList.contains("hidden"));
  }

  get activeBossId() {
    return this.active ? this.state.bossId : null;
  }

  _bindEvents() {
    $("wb-close")?.addEventListener("click", () => this.cancel());
    $("wb-cancel-btn")?.addEventListener("click", () => this.cancel());
    this.hitBtn?.addEventListener("click", () => this.triggerStop());
    $("wb-speak-btn")?.addEventListener("click", () => {
      if (this.state) this.audio?.speakEnglish?.(this.state.targetWord, 0.88);
    });
    $("wb-undo-btn")?.addEventListener("click", () => {
      if (undoSpellingTile(this.state)) this._renderSpelling();
    });
    $("wb-reset-btn")?.addEventListener("click", () => {
      if (resetSpellingTiles(this.state)) {
        if (this.spellMsgEl) this.spellMsgEl.textContent = "";
        this._renderSpelling();
      }
    });
    $("wb-retry-btn")?.addEventListener("click", () => {
      if (this.state) this.start(this.state.spec);
    });
    $("wb-done-btn")?.addEventListener("click", () => this.close());
  }

  start(spec) {
    if (!spec || !this.modal) return false;
    this.state = createWordChallengeState(spec);
    this._lockTimer = 0;
    this.seaMonsters?.setMonsterState?.(spec.id, "CHALLENGE");
    this.modal.classList.remove("hidden");
    this.audio?.play?.("cast");
    this._renderAll();
    return true;
  }

  cancel() {
    if (!this.state) return;
    const id = this.state.bossId;
    this.state.phase = "cancelled";
    this.seaMonsters?.setMonsterState?.(id, "IDLE");
    this.close();
  }

  close() {
    if (this.state) {
      this.seaMonsters?.setMonsterState?.(this.state.bossId, "IDLE");
    }
    this.state = null;
    this.modal?.classList.add("hidden");
    this.onClose?.();
  }

  /** Called from Space / E key or Tap button during timing phase! */
  triggerStop() {
    const st = this.state;
    if (!st || st.phase !== "timing" || st.inputLock) return;

    const exactIdx = st.cursorRatio * 25;
    const expectedIdx = LETTERS.indexOf(String(st.targetLetters[st.currentIndex] || "").toLowerCase());
    const halfWin = (st.spec.targetWidth ?? 1.25) * 0.5;
    const hitLetter = Math.abs(exactIdx - expectedIdx) <= halfWin
      ? st.targetLetters[st.currentIndex]
      : LETTERS[clamp(Math.round(exactIdx), 0, 25)].toUpperCase();

    const res = submitTimingLetter(st, hitLetter);
    if (!res.accepted) return;

    st.inputLock = true;
    this._lockTimer = 0.28;

    if (res.success) {
      this.audio?.play?.("buy");
      this.seaMonsters?.triggerFeedback?.(st.bossId, "hit");
      if (res.enterSpelling) {
        this.seaMonsters?.setMonsterState?.(st.bossId, "SPELLING");
        this.audio?.speakEnglish?.(st.targetWord, 0.88);
      }
    } else {
      this.audio?.play?.("snap");
      this.seaMonsters?.triggerFeedback?.(st.bossId, "miss");
      if (res.failed) {
        this.seaMonsters?.setMonsterState?.(st.bossId, "FAILED");
      }
    }
    this._renderAll();
  }

  update(dt) {
    const st = this.state;
    if (!st) return;
    if (this._lockTimer > 0) {
      this._lockTimer = Math.max(0, this._lockTimer - dt);
      if (this._lockTimer === 0) st.inputLock = false;
    }
    if (st.phase !== "timing" || st.inputLock) return;

    const speed = st.spec.barSpeed ?? 0.78;
    st.cursorRatio += st.cursorDir * speed * dt;
    if (st.cursorRatio >= 1) { st.cursorRatio = 1; st.cursorDir = -1; }
    else if (st.cursorRatio <= 0) { st.cursorRatio = 0; st.cursorDir = 1; }
    if (this.barCursor) {
      this.barCursor.style.left = `${(st.cursorRatio * 100).toFixed(2)}%`;
    }
  }

  _renderAll() {
    const st = this.state;
    if (!st) return;
    if (this.titleEl) this.titleEl.textContent = `${st.spec.icon} ${st.spec.name}挑战`;
    if (this.subEl) {
      this.subEl.textContent = st.phase === "timing"
        ? `目标单词：${st.targetWord}（${st.spec.meaningZh}）· 按顺序完成 ${st.targetLetters.length} 条 A–Z 进度条`
        : st.phase === "spelling"
          ? `最终独立拼写（${st.spec.icon} ${st.spec.meaningZh}）· 将捕获的字母重新排成正确单词`
          : `${st.targetWord}（${st.spec.meaningZh}）`;
    }
    if (this.mistakesEl) {
      this.mistakesEl.textContent = `失误：${st.mistakes} / ${st.maxMistakes}`;
    }

    // Progress chips / rows (compact & responsive so 10-letter words NEVER overflow mobile screens!)
    if (this.rowsEl) {
      this.rowsEl.replaceChildren();
      st.targetLetters.forEach((ch, idx) => {
        const chip = document.createElement("div");
        const done = idx < st.currentIndex;
        const curr = st.phase === "timing" && idx === st.currentIndex;
        chip.className = `wb-row ${done ? "done" : curr ? "active" : "locked"}`;
        // Hide letters during final spelling phase so player spells independently!
        const labelChar = st.phase === "spelling" ? "✓" : ch;
        const statusText = done ? "已完成" : curr ? "当前挑战" : "未开启";
        chip.innerHTML = `<strong>${labelChar}</strong><span>${statusText}</span>`;
        this.rowsEl.append(chip);
      });
    }

    this.timingBox?.classList.toggle("hidden", st.phase !== "timing");
    this.spellBox?.classList.toggle("hidden", st.phase !== "spelling");
    this.resultBox?.classList.toggle("hidden", st.phase !== "success" && st.phase !== "failed");

    if (st.phase === "timing") {
      const targetLetter = st.targetLetters[st.currentIndex];
      const idx = Math.max(0, LETTERS.indexOf(String(targetLetter || "").toLowerCase()));
      const pct = (idx / 25) * 100;
      const winPct = ((st.spec.targetWidth ?? 1.25) / 25) * 100;
      if (this.targetHintEl) this.targetHintEl.textContent = `当前目标字母：${targetLetter}（按空格 / E / 点击锁定）`;
      if (this.barTarget) {
        this.barTarget.style.left = `${clamp(pct - winPct * 0.5, 0, 100 - winPct)}%`;
        this.barTarget.style.width = `${clamp(winPct, 3.5, 18)}%`;
      }
      if (this.barCursor) this.barCursor.style.left = `${(st.cursorRatio * 100).toFixed(2)}%`;
    } else if (st.phase === "spelling") {
      this._renderSpelling();
    } else if (st.phase === "failed") {
      if (this.resultTitleEl) this.resultTitleEl.textContent = "本次挑战未通过（零损失）";
      if (this.resultDescEl) this.resultDescEl.textContent = `累计失误达到 ${st.maxMistakes} 次，不扣金币、不损船只、不消耗鱼篓，可以立即再战！`;
      $("wb-retry-btn")?.classList.remove("hidden");
    } else if (st.phase === "success") {
      this._handleVictory();
    }
  }

  _renderSpelling() {
    const st = this.state;
    if (!st || !this.spellSlotsEl || !this.spellPoolEl) return;
    if (this.spellHintEl) {
      this.spellHintEl.textContent = `${st.spec.icon} 中文提示：${st.spec.meaningZh}（共 ${st.targetLetters.length} 个字母）`;
    }
    this.spellSlotsEl.replaceChildren();
    for (let i = 0; i < st.targetLetters.length; i++) {
      const slot = document.createElement("div");
      const tid = st.placedTileIds[i];
      const tile = tid != null ? st.scrambledTiles.find((t) => t.id === tid) : null;
      slot.className = `wb-slot ${tile ? "filled" : ""}`;
      slot.textContent = tile ? tile.letter : "_";
      this.spellSlotsEl.append(slot);
    }

    this.spellPoolEl.replaceChildren();
    for (const tile of st.scrambledTiles) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `btn wb-tile ${tile.used ? "used" : ""}`;
      btn.textContent = tile.letter;
      btn.disabled = tile.used;
      btn.addEventListener("click", () => {
        if (!placeSpellingTile(st, tile.id)) return;
        this.audio?.play?.("click");
        const chk = checkSpellingAnswer(st);
        if (chk.complete) {
          if (chk.correct) {
            this._renderAll();
          } else {
            this.audio?.play?.("snap");
            if (this.spellMsgEl) this.spellMsgEl.textContent = `拼写「${chk.attempt}」不对哦，不用重打进度条，重新排列即可！`;
            resetSpellingTiles(st);
            this._renderSpelling();
          }
        } else {
          if (this.spellMsgEl) this.spellMsgEl.textContent = "";
          this._renderSpelling();
        }
      });
      this.spellPoolEl.append(btn);
    }
  }

  _handleVictory() {
    const st = this.state;
    const payout = settleMonsterVictory(this.S, st);
    if (!payout) return;
    this.seaMonsters?.triggerFeedback?.(st.bossId, "repel");
    this.seaMonsters?.setMonsterState?.(st.bossId, "SUCCESS");
    this.audio?.play?.("legendary");
    this.audio?.speakEnglish?.(st.targetWord, 0.88);
    this.events?.emit?.("money", { money: this.S.profile.money, delta: payout.reward.gold });
    this.events?.emit?.("materials");
    this.saveGame?.();

    const r = payout.reward;
    if (this.resultTitleEl) {
      this.resultTitleEl.textContent = payout.isFirst
        ? `🎉 首次击退【${st.spec.name}】！`
        : `✨ 再次战胜【${st.spec.name}】！`;
    }
    if (this.resultDescEl) {
      this.resultDescEl.textContent =
        `${st.spec.icon} ${st.targetWord}（${st.spec.meaningZh}）拼写正确！获得：🪨 石料 +${r.stone}` +
        (r.bedrock ? ` · 🧱 保护基岩材料 +${r.bedrock}` : "") +
        ` · 🪙 +${r.gold}（用时 ${(payout.elapsedMs / 1000).toFixed(1)}s）` +
        (payout.isFirst ? "。该领地主要威胁已解除，海图已更新！" : "（重复挑战奖励）。");
    }
    $("wb-retry-btn")?.classList.remove("hidden");
    this.hud?.toast?.(`🏆 成功拼出 ${st.targetWord} 击退【${st.spec.name}】！获得石料 +${r.stone}${r.bedrock ? `、基岩材料 +${r.bedrock}` : ""}！`, "gold");
  }
}
