// BATCH_07: FOUR_PLAYER_SHARED_WORLD_V1 — Network Protocol, Message Types,
// Strict Input Validation (anti-NaN, anti-oversize, anti-forgery), and Provisional Tuning.

export const PROTOCOL_VERSION = 1;
export const MAX_PLAYERS_PER_WORLD = 4;
export const MAX_MESSAGE_BYTES = 16384;

export const MESSAGE_TYPES = Object.freeze({
  JOIN_WORLD: "JOIN_WORLD",
  LEAVE_WORLD: "LEAVE_WORLD",
  RESUME_SESSION: "RESUME_SESSION",
  INITIAL_SNAPSHOT: "INITIAL_SNAPSHOT",
  REGION_SNAPSHOT: "REGION_SNAPSHOT",
  STATE_DELTA: "STATE_DELTA",
  PLAYER_INPUT: "PLAYER_INPUT",
  PLAYER_STATE: "PLAYER_STATE",
  COMMAND: "COMMAND",
  COMMAND_RESULT: "COMMAND_RESULT",
  WORLD_EVENT: "WORLD_EVENT",
  RESYNC_REQUEST: "RESYNC_REQUEST",
  PING: "PING",
  PONG: "PONG",
  ERROR: "ERROR",
});

export const NETWORK_TUNING = Object.freeze({
  status: "PROVISIONAL_TEST_PARAMETERS",
  movementInputHz: 20,
  remotePlayerSnapshotHz: 10,
  distantEntitySnapshotHz: 2,
  worldEventDelivery: "ON_COMMIT",
  inventorySync: "DIRTY_EVENT_ONLY",
  knowledgeSync: "DIRTY_EVENT_ONLY",
  appearanceSync: "ON_CHANGE",
  creationSync: "ON_CHANGE",
  residentLogSync: "ON_REQUEST_OR_NEW_EVENT",
  fullWorldSnapshotEveryFrame: false,
  renderAtLocalFrameRate: true,
});

export const ALLOWED_COMMAND_ACTIONS = Object.freeze([
  "MOVE_PLAYER",
  "SET_APPEARANCE",
  "SET_ISLAND_PERMISSION",
  "PROPOSE_JOINT_CREATION",
  "APPROVE_JOINT_CREATION",
  "COMMIT_JOINT_CREATION",
  "CANCEL_JOINT_CREATION",
  "PLACE_CREATION",
  "REMOVE_CREATION",
  "ACTIVATE_BEHAVIOR",
  "CATCH_FISH",
  "GIFT_FISH",
  "JOIN_FISHING_GROUP",
  "CREATE_SURF_RACE",
  "JOIN_SURF_RACE",
  "START_SURF_RACE",
  "UPDATE_RACE_PROGRESS",
  "RECORD_MONSTER_SIGHTING",
  "SHARE_MONSTER_INTEL",
  "START_OR_JOIN_TOUR",
  "LEAVE_TOUR",
  "STEP_TOUR",
  "COMPLETE_GUARDIAN",
  "DEV_COMMAND",
]);

const FORBIDDEN_CLIENT_KEYS = new Set([
  "money",
  "gold",
  "setGold",
  "forceOwnerId",
  "guardianCleared",
  "isDeveloper",
  "adminOverride",
]);

export function hasNonFiniteNumber(obj, depth = 0) {
  if (depth > 8 || obj === null || obj === undefined) return false;
  if (typeof obj === "number") return !Number.isFinite(obj);
  if (Array.isArray(obj)) return obj.some((v) => hasNonFiniteNumber(v, depth + 1));
  if (typeof obj === "object") {
    for (const v of Object.values(obj)) {
      if (hasNonFiniteNumber(v, depth + 1)) return true;
    }
  }
  return false;
}

export function hasForbiddenClientFields(obj, depth = 0) {
  if (depth > 6 || !obj || typeof obj !== "object") return false;
  if (Array.isArray(obj)) return obj.some((v) => hasForbiddenClientFields(v, depth + 1));
  for (const [k, v] of Object.entries(obj)) {
    if (FORBIDDEN_CLIENT_KEYS.has(k)) return true;
    if (hasForbiddenClientFields(v, depth + 1)) return true;
  }
  return false;
}

export function validateNetworkMessage(raw) {
  if (!raw || typeof raw !== "object") return { ok: false, reason: "INVALID_MESSAGE" };
  let byteLen = 0;
  try {
    byteLen = JSON.stringify(raw).length;
  } catch {
    return { ok: false, reason: "UNSERIALIZABLE_MESSAGE" };
  }
  if (byteLen > MAX_MESSAGE_BYTES) {
    return { ok: false, reason: "MESSAGE_TOO_LARGE", byteLen };
  }
  if (!raw.type || !MESSAGE_TYPES[raw.type]) {
    return { ok: false, reason: "UNKNOWN_MESSAGE_TYPE" };
  }
  if (raw.protocolVersion !== undefined && raw.protocolVersion !== PROTOCOL_VERSION) {
    return { ok: false, reason: "VERSION_MISMATCH" };
  }
  if (hasNonFiniteNumber(raw)) {
    return { ok: false, reason: "INVALID_NUMERIC_VALUE" };
  }
  return { ok: true, byteLen };
}

export function validateCommandSchema(command) {
  if (!command || typeof command !== "object") return { ok: false, reason: "INVALID_COMMAND" };
  if (command.protocolVersion !== undefined && command.protocolVersion !== PROTOCOL_VERSION) {
    return { ok: false, reason: "VERSION_MISMATCH" };
  }
  if (!command.commandId || typeof command.commandId !== "string" || command.commandId.length > 96) {
    return { ok: false, reason: "INVALID_COMMAND_ID" };
  }
  if (!command.action || !ALLOWED_COMMAND_ACTIONS.includes(command.action)) {
    return { ok: false, reason: "UNKNOWN_ACTION" };
  }
  if (hasNonFiniteNumber(command.payload)) {
    return { ok: false, reason: "INVALID_COORDINATES_OR_NUMBERS" };
  }
  if (hasForbiddenClientFields(command.payload)) {
    return { ok: false, reason: "FORBIDDEN_CLIENT_AUTHORITY_FIELD" };
  }
  return { ok: true };
}
