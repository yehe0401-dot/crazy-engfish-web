// BATCH_05: CREATION_BEHAVIOR_AND_RESIDENT_LIFE_V1 — Shared Creation Behavior Modules,
// Condition Registry, Observation-Driven Animation Gate, Atomic Behavior Activation,
// and In-Place Behavior Editing (zero duplicate entity creation).

import { CREATION_MODEL_REGISTRY, DICTIONARY_BY_ID, EXPRESSION_BY_ID } from "../data/creationDictionary.js";
import { hasKnowledge } from "./creationKnowledge.js";

export const BEHAVIOR_MODES = Object.freeze({
  STATIC: "STATIC",
  INTERACTION: "INTERACTION",
  CONDITIONAL: "CONDITIONAL",
  PERMANENT: "PERMANENT",
});

export const BEHAVIOR_MODULES = Object.freeze({
  DANCE: Object.freeze({
    id: "DANCE",
    labelZh: "跳舞",
    status: "AVAILABLE",
    durationMs: 4200,
    cooldownMs: 600,
    requiredCapabilities: ["safeVisualMotion"],
    animationStrategy: "SHARED_RHYTHMIC_TRANSFORM",
    gameplayMovement: false,
    supportsStaticModels: true,
    supportsRiggedModels: true,
    defaultMode: BEHAVIOR_MODES.INTERACTION,
  }),
  FLY: Object.freeze({
    id: "FLY",
    labelZh: "飞行",
    status: "AVAILABLE",
    durationMs: 4800,
    cooldownMs: 800,
    requiredCapabilities: ["safeFlightPresentation"],
    animationStrategy: "BOUNDED_FLIGHT_PATH",
    gameplayMovement: false,
    supportsStaticModels: true,
    supportsRiggedModels: true,
    defaultMode: BEHAVIOR_MODES.INTERACTION,
  }),
  TALK: Object.freeze({
    id: "TALK",
    labelZh: "说话",
    status: "AVAILABLE",
    durationMs: 3200,
    cooldownMs: 400,
    requiredCapabilities: ["talkable"],
    animationStrategy: "BUBBLE_AND_GIBBERISH_VOICE",
    enablesBInteraction: true,
    defaultMode: BEHAVIOR_MODES.INTERACTION,
  }),
  RUN: Object.freeze({ id: "RUN", status: "AVAILABLE", labelZh: "奔跑", defaultMode: BEHAVIOR_MODES.INTERACTION, durationMs: 4500, cooldownMs: 500, requiresObserved: true, disallowedCategories: ["ANCHORED_STRUCTURE"] }),
  SWIM: Object.freeze({ id: "SWIM", status: "AVAILABLE", labelZh: "游泳", defaultMode: BEHAVIOR_MODES.INTERACTION, durationMs: 4500, cooldownMs: 500, requiresObserved: true, disallowedCategories: ["ANCHORED_STRUCTURE"] }),
  SPIN: Object.freeze({ id: "SPIN", status: "AVAILABLE", labelZh: "旋转", defaultMode: BEHAVIOR_MODES.INTERACTION, durationMs: 4000, cooldownMs: 500, requiresObserved: true, disallowedCategories: [] }),
  WAVE: Object.freeze({ id: "WAVE", status: "AVAILABLE", labelZh: "摇摆", defaultMode: BEHAVIOR_MODES.INTERACTION, durationMs: 3600, cooldownMs: 500, requiresObserved: true, disallowedCategories: [] }),
  SLEEP: Object.freeze({ id: "SLEEP", status: "AVAILABLE", labelZh: "休息", defaultMode: BEHAVIOR_MODES.INTERACTION, durationMs: 5000, cooldownMs: 500, requiresObserved: true, disallowedCategories: [] }),
  GROW: Object.freeze({ id: "GROW", status: "AVAILABLE", labelZh: "生长", defaultMode: BEHAVIOR_MODES.INTERACTION, durationMs: 4000, cooldownMs: 500, requiresObserved: true, disallowedCategories: [] }),
  GLOW: Object.freeze({
    id: "GLOW",
    labelZh: "发光",
    status: "AVAILABLE",
    durationMs: 5000,
    cooldownMs: 500,
    requiredCapabilities: ["supportsEmissive"],
    animationStrategy: "SHARED_EMISSIVE_VARIATION",
    defaultMode: BEHAVIOR_MODES.CONDITIONAL,
  }),
  JUMP: Object.freeze({ id: "JUMP", labelZh: "跳跃", status: "PLANNED", defaultMode: BEHAVIOR_MODES.INTERACTION }),
  SING: Object.freeze({ id: "SING", labelZh: "唱歌", status: "PLANNED", defaultMode: BEHAVIOR_MODES.INTERACTION }),
  WALK: Object.freeze({ id: "WALK", labelZh: "行走", status: "PLANNED", defaultMode: BEHAVIOR_MODES.INTERACTION }),
  FOLLOW: Object.freeze({ id: "FOLLOW", labelZh: "跟随", status: "PLANNED", defaultMode: BEHAVIOR_MODES.INTERACTION }),
});

export const CONDITION_REGISTRY = Object.freeze({
  NIGHT: Object.freeze({
    id: "NIGHT",
    evaluate: (worldContext) => worldContext?.timeSegment === "night",
  }),
});

export function evaluateRegisteredCondition(conditionId, worldContext) {
  const def = CONDITION_REGISTRY[conditionId];
  if (!def) return false;
  return Boolean(def.evaluate(worldContext));
}

const V2_DYNAMIC_BEHAVIORS = new Set(["RUN", "WALK", "JUMP", "SWIM", "SPIN", "WAVE", "SLEEP", "GROW"]);
export function isModelBehaviorCompatible(modelId, moduleId) {
  const mod = BEHAVIOR_MODULES[moduleId];
  if (!mod) return false;
  const isV2Beh = V2_DYNAMIC_BEHAVIORS.has(moduleId);
  if (!isV2Beh && mod.status !== "AVAILABLE") return false;
  const mDef = CREATION_MODEL_REGISTRY[modelId];
  if (!mDef) {
    // V2 procedural model: allow all V2/standard behaviors except flying anchored structures
    return Boolean(modelId);
  }
  const caps = mDef.capabilities || {};
  if (isV2Beh) {
    if (caps.anchoredStructure && ["RUN", "WALK", "JUMP", "SWIM"].includes(moduleId)) return false;
    return true;
  }
  if (Array.isArray(caps.behaviorCompatible) && caps.behaviorCompatible.includes(moduleId)) {
    return true;
  }
  if (mod.requiredCapabilities?.length) {
    return mod.requiredCapabilities.every((c) => Boolean(caps[c]));
  }
  return false;
}

/** Shared rhythmic dance pose (computed purely from base pose — zero drift!). */
export function sampleDancePose(elapsedSeconds, out = {}) {
  const phase = elapsedSeconds * Math.PI * 2;
  out.offsetX = 0;
  out.offsetY = Math.max(0, Math.sin(phase)) * 0.14;
  out.offsetZ = 0;
  out.rotationX = Math.sin(phase) * 0.06;
  out.rotationZ = Math.sin(phase * 0.5) * 0.16;
  return out;
}

/**
 * Bounded safe flight pose (returns smoothly to exact base origin at u=1).
 * `maxSafeRadius` clamps horizontal arc so objects never clip nearby solid buildings.
 */
export function sampleFlightPose(elapsed, duration, radius = 0.85, height = 1.65, out = {}, maxSafeRadius = 1.2) {
  const safeR = Math.max(0.2, Math.min(radius, maxSafeRadius));
  const u = Math.max(0, Math.min(1, elapsed / Math.max(0.1, duration)));
  const envelope = Math.sin(Math.PI * u);
  const angle = Math.PI * 2 * u;
  out.offsetX = Math.sin(angle) * safeR * envelope;
  out.offsetZ = Math.cos(angle) * safeR * envelope - safeR * envelope * 0.0;
  out.offsetY = height * envelope;
  out.rotationX = 0.08 * envelope;
  out.rotationZ = -Math.cos(angle) * 0.14 * envelope;
  return out;
}

/** Generates short grounded English + Chinese speech bubble text for TALK creations (no LLM!). */
export function getTalkMessage(entity) {
  const nounKey = String(entity?.semanticId || "object").toUpperCase();
  const entry = DICTIONARY_BY_ID[nounKey];
  const word = (entry?.spelling || nounKey).toLowerCase();
  const zh = entry?.meaningZh || word;
  const article = /^[aeiou]/.test(word) ? "an" : "a";
  return {
    englishText: `Hello! I am ${article} ${word}.`,
    chineseText: `你好！我是一只/个${zh}。`,
    voiceProfile: "calm",
  };
}

/**
 * Observation-driven animation gate.
 * Unobserved or DATA_ONLY entities NEVER render animations while preserving logical state.
 */
export function shouldRenderBehavior(entity, behavior, context = {}) {
  if (!context.hasLocalObserver) return false;
  if (context.visualResourceReady === false) return false;
  if (context.runtimeMode === "DATA_ONLY") return false;
  if (!behavior || behavior.mode === BEHAVIOR_MODES.STATIC) return false;

  if (behavior.mode === BEHAVIOR_MODES.INTERACTION) {
    return behavior.activeUntil !== null && behavior.activeUntil !== undefined && (context.worldTime || 0) < behavior.activeUntil;
  }
  if (behavior.mode === BEHAVIOR_MODES.CONDITIONAL) {
    return evaluateRegisteredCondition(behavior.conditionId, context.worldContext);
  }
  if (behavior.mode === BEHAVIOR_MODES.PERMANENT) {
    return true;
  }
  return false;
}

/**
 * Atomic, deduplicated behavior activation transaction shared by both players and NPCs.
 * Prevents duplicate simultaneous activations (e.g. 4 players pressing B or key-repeat).
 */
export function activateCreationBehavior(request, authority, adapters) {
  const actor = adapters.resolveActor ? adapters.resolveActor(request, authority) : authority?.getAuthenticatedActor?.();
  const entity = adapters?.getCreation ? adapters.getCreation(request.entityId) : adapters?.worldRuntime?.state?.entities?.creations?.[request.entityId];
  if (!actor || !entity) {
    return { ok: false, reason: "INVALID_ACTOR_OR_TARGET" };
  }
  if (adapters.canInteract && !adapters.canInteract(actor, entity)) {
    return { ok: false, reason: "INTERACTION_DENIED" };
  }

  const behavior = entity.behavior;
  if (!behavior || !behavior.moduleId || behavior.mode === BEHAVIOR_MODES.STATIC) {
    return { ok: false, reason: "NO_REGISTERED_BEHAVIOR" };
  }
  const mod = BEHAVIOR_MODULES[behavior.moduleId];
  if (!mod || mod.status !== "AVAILABLE") {
    return { ok: false, reason: "BEHAVIOR_NOT_AVAILABLE" };
  }
  if (!isModelBehaviorCompatible(entity.modelId, behavior.moduleId)) {
    return { ok: false, reason: "INCOMPATIBLE_BEHAVIOR" };
  }

  const worldRuntime = adapters.worldRuntime;
  const evId = request.eventId || request.commandId || null;
  const dedupKey = evId ? `beh:${evId}` : null;
  if (dedupKey && worldRuntime?.state?.eventLedger?.[dedupKey]) {
    return { ok: true, duplicate: true, event: worldRuntime.state.eventLedger[dedupKey] };
  }

  const now = request.now ?? authority?.worldTime ?? Date.now();
  // Busy or cooldown check prevents 4 players or held B key from spawning 4 animations
  if (behavior.activeUntil && now < behavior.activeUntil) {
    return { ok: false, reason: "BEHAVIOR_BUSY_OR_COOLDOWN", activeUntil: behavior.activeUntil };
  }
  if (behavior.cooldownUntil && now < behavior.cooldownUntil) {
    return { ok: false, reason: "BEHAVIOR_BUSY_OR_COOLDOWN", cooldownUntil: behavior.cooldownUntil };
  }

  const durationMs = mod.durationMs || 4000;
  behavior.activeEventId = evId || `beh_${now}`;
  behavior.activeSince = now;
  behavior.activeUntil = now + durationMs;
  behavior.cooldownUntil = now + durationMs + (mod.cooldownMs || 400);
  behavior.activationCount = (behavior.activationCount || 0) + 1;
  if (Array.isArray(entity.behaviors) && entity.behaviors[0]) {
    Object.assign(entity.behaviors[0], { activeEventId: behavior.activeEventId, activeSince: behavior.activeSince, activeUntil: behavior.activeUntil, cooldownUntil: behavior.cooldownUntil, isActive: true });
  }
  entity.revision = (entity.revision || 0) + 1;

  const speech = mod.id === "TALK" ? getTalkMessage(entity) : null;
  const committed = {
    eventId: behavior.activeEventId,
    actorId: actor.id,
    targetId: entity.id,
    moduleId: mod.id,
    mode: behavior.mode,
    timestamp: now,
    activeUntil: behavior.activeUntil,
    speech,
  };

  if (worldRuntime) {
    worldRuntime.state.revision += 1;
    if (dedupKey) worldRuntime.state.eventLedger[dedupKey] = committed;
  }

  return { ok: true, duplicate: false, event: committed, speech };
}

/**
 * Attaches or updates a registered expression's behavior on an EXISTING creation in-place
 * (preserves entityId, creatorId, ownerId; never duplicates the entity!).
 */
export function attachBehaviorToCreation({
  worldRuntime,
  entityId,
  expressionId,
  playerKnowledge,
  actorId,
  costPolicyApproved = true,
}) {
  const entity = worldRuntime?.state?.entities?.creations?.[entityId];
  if (!entity) return { ok: false, reason: "ENTITY_NOT_FOUND" };
  if (entity.ownerId && entity.ownerId !== actorId) {
    return { ok: false, reason: "OWNERSHIP_DENIED" };
  }
  const expr = EXPRESSION_BY_ID[expressionId];
  if (!expr) return { ok: false, reason: "UNKNOWN_EXPRESSION" };
  if (!hasKnowledge(playerKnowledge, expressionId)) {
    return { ok: false, reason: "MISSING_EXPRESSION_KNOWLEDGE" };
  }
  if (!isModelBehaviorCompatible(entity.modelId, expr.behaviorModuleId)) {
    return { ok: false, reason: "INCOMPATIBLE_BEHAVIOR" };
  }
  if (!costPolicyApproved) {
    return { ok: false, reason: "COST_POLICY_UNAPPROVED" };
  }
  if (entity.behavior?.expressionId === expressionId) {
    return { ok: false, reason: "DUPLICATE_BEHAVIOR" };
  }

  entity.behavior = {
    mode: expr.runtimeMode || BEHAVIOR_MODES.INTERACTION,
    expressionId: expr.id,
    moduleId: expr.behaviorModuleId,
    conditionId: expr.conditionId || null,
    activeEventId: null,
    activeSince: null,
    activeUntil: null,
    cooldownUntil: null,
    activationCount: 0,
  };
  entity.behaviors = [entity.behavior];
  entity.revision = (entity.revision || 0) + 1;
  worldRuntime.state.revision += 1;
  return { ok: true, entity };
}


export function sampleV2BehaviorPose(moduleId, elapsedSeconds, out = {}) {
  const t = Math.max(0, Number(elapsedSeconds) || 0);
  out.offsetX = 0; out.offsetY = 0; out.offsetZ = 0;
  out.rotX = 0; out.rotY = 0; out.rotZ = 0; out.scaleMul = 1;
  switch (moduleId) {
    case "RUN":
      out.offsetX = Math.sin(t * 4.5) * 0.42;
      out.offsetZ = Math.cos(t * 4.5) * 0.42;
      out.offsetY = Math.abs(Math.sin(t * 11.0)) * 0.14;
      out.rotY = Math.atan2(Math.cos(t * 4.5), -Math.sin(t * 4.5));
      out.rotX = Math.sin(t * 11.0) * 0.1;
      break;
    case "WALK":
      out.offsetX = Math.sin(t * 2.0) * 0.35;
      out.offsetZ = Math.cos(t * 2.0) * 0.35;
      out.offsetY = Math.abs(Math.sin(t * 5.2)) * 0.06;
      out.rotY = Math.atan2(Math.cos(t * 2.0), -Math.sin(t * 2.0));
      out.rotZ = Math.sin(t * 5.2) * 0.07;
      break;
    case "JUMP":
      out.offsetY = Math.abs(Math.sin(t * 4.8)) * 0.58;
      out.scaleMul = 1 + Math.sin(t * 9.6) * 0.06;
      break;
    case "SWIM":
      out.offsetX = Math.sin(t * 2.4) * 0.48;
      out.offsetZ = Math.sin(t * 4.8) * 0.22;
      out.offsetY = 0.14 + Math.sin(t * 3.5) * 0.08;
      out.rotY = Math.sin(t * 4.8) * 0.28;
      out.rotZ = Math.cos(t * 3.5) * 0.12;
      break;
    case "SPIN":
      out.rotY = t * 4.2;
      out.offsetY = 0.05 + Math.abs(Math.sin(t * 3.0)) * 0.06;
      break;
    case "WAVE":
      out.rotZ = Math.sin(t * 6.5) * 0.26;
      out.offsetY = Math.abs(Math.sin(t * 6.5)) * 0.05;
      break;
    case "SLEEP":
      out.rotZ = 0.32;
      out.scaleMul = 1 + Math.sin(t * 2.0) * 0.04;
      break;
    case "GROW":
      out.scaleMul = 0.85 + (0.5 + 0.5 * Math.sin(t * 2.6)) * 0.55;
      break;
    default:
      return sampleDancePose(t, out);
  }
  return out;
}
