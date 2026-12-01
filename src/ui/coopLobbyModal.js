// GAMEPLAY_06 (GP-GAP-005) — In-Game 4-Player Shared World Coop Lobby UI
// Switches cleanly between LocalAuthority (100% offline single-player) and RemoteAuthority
// (up to 4 real players via server/sharedWorldServer.mjs). Zero globalThis, WeChat-adapter friendly.

import { LocalAuthority, RemoteAuthority } from "../network/authorityAdapter.js";

export class CoopLobbyModal {
  constructor({
    worldRuntime,
    getActiveAuthority,
    setActiveAuthority,
    hud = null,
    getPlayerPos = () => ({ x: 0, y: 0, z: 0 }),
    fetchImpl = null,
  } = {}) {
    this.worldRuntime = worldRuntime;
    this.getActiveAuthority = getActiveAuthority;
    this.setActiveAuthority = setActiveAuthority;
    this.hud = hud;
    this.getPlayerPos = getPlayerPos;
    this.fetchImpl = fetchImpl;

    this.dialog = typeof document !== "undefined" ? document.getElementById("coop-lobby-dialog") : null;
    this.statusEl = typeof document !== "undefined" ? document.getElementById("coop-status-text") : null;
    this.urlInput = typeof document !== "undefined" ? document.getElementById("coop-server-url") : null;
    this.roomInput = typeof document !== "undefined" ? document.getElementById("coop-room-id") : null;
    this.playerInput = typeof document !== "undefined" ? document.getElementById("coop-player-id") : null;
    this.tokenInput = typeof document !== "undefined" ? document.getElementById("coop-auth-token") : null;
    this.inviteInput = typeof document !== "undefined" ? document.getElementById("coop-invite-code") : null;
    this.joinBtn = typeof document !== "undefined" ? document.getElementById("coop-join-btn") : null;
    this.resyncBtn = typeof document !== "undefined" ? document.getElementById("coop-resync-btn") : null;
    this.leaveBtn = typeof document !== "undefined" ? document.getElementById("coop-leave-btn") : null;

    this.bindEvents();
    this.renderStatus();
  }

  get isOpen() {
    return Boolean(this.dialog && this.dialog.open);
  }

  bindEvents() {
    this.joinBtn?.addEventListener("click", () => {
      this.joinRoom({
        serverHttpUrl: this.urlInput?.value?.trim() || "http://127.0.0.1:8787",
        roomId: this.roomInput?.value?.trim() || "room_alpha",
        inviteCode: this.inviteInput?.value?.trim() || "ENGFISH-4P",
        playerId: this.playerInput?.value?.trim() || "player_1",
        authToken: this.tokenInput?.value?.trim() || "tok_p1",
      });
    });
    this.resyncBtn?.addEventListener("click", () => {
      this.resyncNow();
    });
    this.leaveBtn?.addEventListener("click", () => {
      this.leaveToOffline();
    });
  }

  open() {
    this.renderStatus();
    if (this.dialog && !this.dialog.open) {
      if (typeof document !== "undefined" && document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      this.dialog.showModal();
    }
  }

  close() {
    if (this.dialog && this.dialog.open) {
      this.dialog.close();
    }
  }

  renderStatus(extraMsg = "") {
    if (!this.statusEl) return;
    const auth = this.getActiveAuthority?.();
    if (auth?.mode === "REMOTE" && auth.connected) {
      this.statusEl.textContent = `🟢 已联机（四人共享世界 · 房间 ${auth.worldId || "-"} · 玩家 ${auth.playerId} · 修订 v${auth.lastWorldRevision}）${extraMsg ? " · " + extraMsg : ""}`;
      if (this.resyncBtn) this.resyncBtn.disabled = false;
      if (this.leaveBtn) this.leaveBtn.disabled = false;
    } else {
      this.statusEl.textContent = `⛵ 当前为单人离线模式（本地 3 槽存档独立保存）${extraMsg ? " · " + extraMsg : ""}`;
      if (this.resyncBtn) this.resyncBtn.disabled = true;
      if (this.leaveBtn) this.leaveBtn.disabled = true;
    }
  }

  async joinRoom({ serverHttpUrl, roomId, inviteCode = "ENGFISH-4P", playerId = "player_1", authToken = "tok_p1" } = {}) {
    const cleanUrl = String(serverHttpUrl || "").replace(/\/+$/, "");
    if (!cleanUrl || !roomId) {
      this.renderStatus("请填写服务端地址与房间号");
      return { ok: false, reason: "MISSING_FIELDS" };
    }
    const remote = new RemoteAuthority({
      worldId: roomId,
      playerId,
      authToken,
      serverHttpUrl: cleanUrl,
      fetchImpl: this.fetchImpl,
    });
    try {
      const res = await remote.joinWorld({ roomId, inviteCode });
      if (res && res.ok) {
        this.setActiveAuthority?.(remote);
        this.renderStatus(`已加入房间（最多 4 人）`);
        this.hud?.toast?.(`🌐 已加入四人共享房间【${res.worldId || roomId}】！`, "gold");
        return { ok: true, authority: remote, response: res };
      }
      const reason = res?.reason || "JOIN_FAILED";
      const tip = reason === "ROOM_FULL" ? "房间已满（严格最多 4 名真实玩家）" : `连接失败：${reason}`;
      this.renderStatus(tip);
      this.hud?.toast?.(`⚠️ ${tip}`, "warn");
      return { ok: false, reason };
    } catch (_err) {
      this.renderStatus("无法连接到共享世界服务器，已保持单人离线模式");
      this.hud?.toast?.("⚠️ 无法连接到联机服务器，已安全保持单人离线模式。", "warn");
      return { ok: false, reason: "NETWORK_UNREACHABLE" };
    }
  }

  async resyncNow() {
    const auth = this.getActiveAuthority?.();
    if (!auth || auth.mode !== "REMOTE" || !auth.connected) {
      return { ok: false, reason: "NOT_CONNECTED" };
    }
    try {
      const res = await auth.requestResync({ position: this.getPlayerPos() });
      this.renderStatus(res?.ok ? "世界快照已同步" : `同步失败：${res?.reason || "ERR"}`);
      return res;
    } catch (_err) {
      this.renderStatus("同步请求失败，可稍后重试");
      return { ok: false, reason: "NETWORK_ERROR" };
    }
  }

  async leaveToOffline() {
    const auth = this.getActiveAuthority?.();
    if (auth && auth.mode === "REMOTE") {
      try {
        await auth.leaveWorld();
      } catch (_err) {
        // Ignore transport error on disconnect; always restore local offline authority safely
      }
    }
    const local = new LocalAuthority({ playerId: "local_player", worldRuntime: this.worldRuntime, allowDevCommands: true });
    this.setActiveAuthority?.(local);
    this.renderStatus("已安全返回单人离线模式");
    this.hud?.toast?.("⛵ 已退出联机房间，恢复单人离线模式。", "info");
    return { ok: true, authority: local };
  }
}
