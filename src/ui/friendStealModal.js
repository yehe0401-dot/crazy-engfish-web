// G20 好友偷鱼 (Authorized Friend Fish Stealing) — In-Game Interactive Modal UI
// Enforces host authorization, semantic English quiz, max 3 fish/visit, host floor >= 1 fish,
// and 1x per batch per visitor deduplication. Zero globalThis, WeChat adapter compatible.

import { attemptFriendFishSteal } from "../systems/friendFishSteal.js";
import { seedAndSettlePlayablePond } from "../systems/islandAutonomy.js";

const QUIZ_POOL = Object.freeze(["FISH", "APPLE", "OCEAN", "CORAL", "HOUSE"]);

export class FriendStealModal {
  constructor({
    getState,
    worldRuntime,
    hud = null,
    onInventoryChanged = null,
    onSave = null,
  } = {}) {
    this.getState = getState;
    this.worldRuntime = worldRuntime;
    this.hud = hud;
    this.onInventoryChanged = onInventoryChanged;
    this.onSave = onSave;

    this.dialog = typeof document !== "undefined" ? document.getElementById("friend-steal-dialog") : null;
    this.statusEl = typeof document !== "undefined" ? document.getElementById("fsteal-status") : null;
    this.quizWordEl = typeof document !== "undefined" ? document.getElementById("fsteal-quiz-word") : null;
    this.answerInput = typeof document !== "undefined" ? document.getElementById("fsteal-answer") : null;
    this.countInput = typeof document !== "undefined" ? document.getElementById("fsteal-count") : null;
    this.authCheck = typeof document !== "undefined" ? document.getElementById("fsteal-auth-ok") : null;
    this.submitBtn = typeof document !== "undefined" ? document.getElementById("fsteal-submit-btn") : null;

    this.currentBatchId = "batch_friend_demo_01";
    this.currentQuizWord = QUIZ_POOL[0];
    this.isMockHost = false;
    this.friendMockState = { fishPonds: {}, stealAuthorizedVisitors: ["local_player"], isMockDemo: true };
    seedAndSettlePlayablePond(this.friendMockState, "friend_isle_01", { seedFishCount: 3, now: Date.now() - 6 * 3600 * 1000, advanceCycles: 1 });

    // Security: visitor can NEVER self-authorize by checking a checkbox; auth comes from real host state!
    if (this.authCheck) {
      this.authCheck.disabled = true;
    }

    this.submitBtn?.addEventListener("click", () => {
      const hostState = this.activeHostState || this.friendMockState;
      const visitorId = "local_player";
      const hostAuthorized = Boolean(
        Array.isArray(hostState?.stealAuthorizedVisitors) && hostState.stealAuthorizedVisitors.includes(visitorId)
      );
      this.submitSteal({
        authorized: hostAuthorized,
        quizAnswer: this.answerInput?.value || "",
        requestedCount: Number(this.countInput?.value || 3),
        visitorId,
      });
    });
  }

  get isOpen() {
    return Boolean(this.dialog && this.dialog.open);
  }

  open({ hostState = null, islandId = "friend_isle_01", batchId = null } = {}) {
    if (hostState) {
      this.activeHostState = hostState;
      this.isMockHost = Boolean(hostState.isMockDemo);
    } else {
      this.activeHostState = this.friendMockState;
      this.isMockHost = true;
    }
    this.activeIslandId = islandId;
    if (batchId) this.currentBatchId = batchId;
    // Prefer real creations on the host island for the semantic quiz word!
    const hostCreations = Object.values(this.worldRuntime?.state?.entities?.creations || {}).filter(
      (c) => c && c.islandId === islandId && (c.canonicalExpression || c.semanticId)
    );
    if (hostCreations.length > 0) {
      const pick = hostCreations[Math.floor(Date.now() / 60000) % hostCreations.length];
      this.currentQuizWord = String(pick.canonicalExpression || pick.semanticId).toUpperCase();
    } else {
      this.currentQuizWord = QUIZ_POOL[Math.floor(Date.now() / 60000) % QUIZ_POOL.length];
    }
    this.render();
    if (this.dialog && !this.dialog.open) {
      if (typeof document !== "undefined" && document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      this.dialog.showModal();
    }
  }

  close() {
    if (this.dialog && this.dialog.open) this.dialog.close();
  }

  submitSteal({ authorized = false, quizAnswer = "", requestedCount = 3, visitorId = "local_player" } = {}) {
    const S = this.getState?.();
    const hostState = this.activeHostState || this.friendMockState;
    const islandId = this.activeIslandId || "friend_isle_01";
    // Normal player saves are STRICTLY forbidden from receiving mock friend demo fish!
    if ((this.isMockHost || hostState?.isMockDemo) && !S?.isPreviewMode) {
      this.hud?.toast?.("🛡️ 普通存档禁止领取模拟好友演示鱼获；请在四人联机房间拜访真实授权好友！", "warn");
      return { ok: false, reason: "NORMAL_SAVE_MOCK_FORBIDDEN", stolenCount: 0 };
    }
    const res = attemptFriendFishSteal({
      eventId: `fsteal_${Date.now()}_${visitorId}`,
      batchId: this.currentBatchId,
      visitorId,
      hostState,
      visitorState: S,
      islandId,
      authorized,
      quizExpectedWord: this.currentQuizWord,
      quizAnswer,
      requestedCount,
      worldRuntime: this.worldRuntime,
    });
    if (res.ok && !res.duplicate) {
      this.onInventoryChanged?.();
      this.onSave?.();
      this.hud?.toast?.(`🎣 语义答题通过！已从好友鱼池带走 ${res.stolenCount} 条鱼（好友保底剩余 ${res.hostRemainingTotal} 条）！`, "gold");
    } else if (res.reason === "AUTHORIZATION_REQUIRED") {
      this.hud?.toast?.("🔒 需要好友岛主授权后才能拜访偷鱼！", "warn");
    } else if (res.reason === "QUIZ_FAILED") {
      this.hud?.toast?.(`💡 英语语义答题未匹配（目标：${this.currentQuizWord}），0 扣减再试一次吧！`, "info");
    } else if (res.reason === "ALREADY_CLAIMED_BATCH") {
      this.hud?.toast?.("⏱️ 本批次鱼池你已经领取过 1 次啦，等下一批成熟再来吧！", "info");
    } else if (res.reason === "HOST_FLOOR_PROTECTED") {
      this.hud?.toast?.("🛡️ 好友鱼池已触发岛主保底（至少留 1 条鱼），无法再偷取！", "warn");
    }
    this.render();
    return res;
  }

  render() {
    const hostState = this.activeHostState || this.friendMockState;
    const islandId = this.activeIslandId || "friend_isle_01";
    const pond = hostState?.fishPonds?.[islandId];
    const buckets = pond?.buckets ? Object.values(pond.buckets) : [];
    const total = buckets.reduce((s, b) => s + (b.stock || 0) + (b.pendingHarvest || 0), 0);
    if (this.statusEl) {
      this.statusEl.textContent = `🐟 好友鱼池当前共 ${total} 条鱼（每次最多偷 3 条 · 岛主保底至少留 1 条 · 每批每访客限 1 次）`;
    }
    if (this.quizWordEl) {
      this.quizWordEl.textContent = this.currentQuizWord;
    }
  }
}
