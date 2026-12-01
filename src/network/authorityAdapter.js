// BATCH_07: FOUR_PLAYER_SHARED_WORLD_V1 — Unified LocalAuthority (100% Offline Single-Player)
// & RemoteAuthority (4-Player Shared World Client Adapter with Bounded Queues, Coalescing,
// Reconnect Resync, and Web / WeChat Mini Game Transport Abstraction).

import { PROTOCOL_VERSION, MESSAGE_TYPES, validateCommandSchema } from "./protocol.js";

/**
 * Local single-player authority: keeps offline play 100% intact with zero login or server required.
 */
export class LocalAuthority {
  constructor({ playerId = "local_player", worldRuntime = null, allowDevCommands = true } = {}) {
    this.mode = "LOCAL";
    this.playerId = playerId;
    this.worldRuntime = worldRuntime;
    this.allowDevCommands = allowDevCommands;
  }

  isAuthorizedDeveloperSession() {
    return Boolean(this.allowDevCommands);
  }

  getAuthenticatedActor() {
    return { id: this.playerId, mode: "LOCAL" };
  }

  async submitCommand(command, localExecutor) {
    const chk = validateCommandSchema(command);
    if (!chk.ok) return chk;
    if (typeof localExecutor === "function") {
      return localExecutor(command, this);
    }
    return { ok: true, local: true, commandId: command.commandId };
  }
}

/**
 * Platform transport adapter: works on Web (`WebSocket`), WeChat Mini Game (`wx.connectSocket`),
 * or injected test transport without bundling any Node/server libraries into the client!
 */
export function createPlatformTransportAdapter(url, customTransport = null) {
  if (customTransport) return customTransport;
  const g = typeof window !== "undefined" ? window : {};
  if (typeof g.wx !== "undefined" && typeof g.wx.connectSocket === "function") {
    return {
      platform: "WECHAT_MINIGAME",
      connect(onMessage, onClose) {
        const task = g.wx.connectSocket({ url });
        task.onMessage((res) => onMessage(res.data));
        task.onClose(() => onClose?.());
        return {
          send: (data) => task.send({ data }),
          close: () => task.close({}),
        };
      },
    };
  }
  if (typeof g.WebSocket === "function") {
    return {
      platform: "WEB_WEBSOCKET",
      connect(onMessage, onClose) {
        const ws = new g.WebSocket(url);
        ws.addEventListener("message", (ev) => onMessage(ev.data));
        ws.addEventListener("close", () => onClose?.());
        return {
          send: (data) => { if (ws.readyState === 1) ws.send(data); },
          close: () => ws.close(),
        };
      },
    };
  }
  return {
    platform: "UNAVAILABLE",
    connect() {
      return { send: () => false, close: () => {} };
    },
  };
}

/**
 * Remote 4-player authority client adapter.
 * - Bounded outgoing queue with obsolete movement coalescing (never drops economic commands).
 * - Tracks revision gaps and requests authoritative scoped resync on reconnect.
 */
export class RemoteAuthority {
  constructor({
    worldId,
    playerId,
    authToken,
    serverHttpUrl = null,
    maxQueueSize = 128,
    fetchImpl = null,
  } = {}) {
    this.mode = "REMOTE";
    this.worldId = worldId;
    this.playerId = playerId;
    this.authToken = authToken;
    this.serverHttpUrl = serverHttpUrl;
    this.maxQueueSize = maxQueueSize;
    this.fetchImpl = fetchImpl || (typeof fetch === "function" ? fetch.bind(typeof window !== "undefined" ? window : undefined) : null);
    this.sessionId = null;
    this.lastWorldRevision = 0;
    this.outgoingQueue = [];
    this.pendingCommands = new Map();
    this.resyncCount = 0;
    this.duplicateCommandCount = 0;
    this.connected = false;
  }

  isAuthorizedDeveloperSession() {
    // Client NEVER grants itself developer authority on a remote server!
    return false;
  }

  getAuthenticatedActor() {
    return { id: this.playerId, sessionId: this.sessionId, mode: "REMOTE" };
  }

  enqueueOutgoing(msg) {
    // Coalesce obsolete movement snapshots instead of growing unboundedly
    if (msg.type === MESSAGE_TYPES.PLAYER_INPUT || msg.action === "MOVE_PLAYER") {
      const idx = this.outgoingQueue.findIndex((m) => m.type === MESSAGE_TYPES.PLAYER_INPUT || m.action === "MOVE_PLAYER");
      if (idx >= 0) {
        this.outgoingQueue[idx] = msg;
        return { ok: true, coalesced: true };
      }
    }
    if (this.outgoingQueue.length >= this.maxQueueSize) {
      // Never drop committed economic commands; reject overflow cleanly
      return { ok: false, reason: "OUTGOING_QUEUE_FULL" };
    }
    this.outgoingQueue.push(msg);
    return { ok: true, coalesced: false };
  }

  async _postJson(endpoint, body) {
    if (!this.serverHttpUrl || !this.fetchImpl) {
      return { ok: false, reason: "NO_TRANSPORT" };
    }
    const res = await this.fetchImpl(`${this.serverHttpUrl}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.authToken || ""}`,
      },
      body: JSON.stringify(body),
    });
    return res.json();
  }

  async joinWorld({ roomId, inviteCode = null } = {}) {
    const res = await this._postJson("/api/join", {
      type: MESSAGE_TYPES.JOIN_WORLD,
      protocolVersion: PROTOCOL_VERSION,
      roomId,
      inviteCode,
    });
    if (res.ok) {
      this.sessionId = res.sessionId;
      this.worldId = res.worldId;
      this.lastWorldRevision = res.snapshot?.revision || 0;
      this.connected = true;
    }
    return res;
  }

  async sendCommand(command) {
    const chk = validateCommandSchema(command);
    if (!chk.ok) return chk;
    const payload = {
      type: MESSAGE_TYPES.COMMAND,
      protocolVersion: PROTOCOL_VERSION,
      sessionId: this.sessionId,
      worldId: this.worldId,
      command,
    };
    const res = await this._postJson("/api/command", payload);
    if (res.duplicate) this.duplicateCommandCount += 1;
    if (typeof res.worldRevision === "number") {
      if (res.worldRevision > this.lastWorldRevision + 1) {
        this.resyncCount += 1;
      }
      this.lastWorldRevision = res.worldRevision;
    }
    return res;
  }

  async requestResync({ position = { x: 0, y: 0, z: 0 } } = {}) {
    this.resyncCount += 1;
    const res = await this._postJson("/api/resync", {
      type: MESSAGE_TYPES.RESYNC_REQUEST,
      protocolVersion: PROTOCOL_VERSION,
      sessionId: this.sessionId,
      worldId: this.worldId,
      position,
    });
    if (res.ok && typeof res.snapshot?.revision === "number") {
      this.lastWorldRevision = res.snapshot.revision;
    }
    return res;
  }

  async leaveWorld() {
    const res = await this._postJson("/api/leave", {
      type: MESSAGE_TYPES.LEAVE_WORLD,
      protocolVersion: PROTOCOL_VERSION,
      sessionId: this.sessionId,
      worldId: this.worldId,
    });
    this.connected = false;
    return res;
  }
}
