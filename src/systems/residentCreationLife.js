// BATCH_05: CREATION_BEHAVIOR_AND_RESIDENT_LIFE_V1 — Autonomous Resident-Creation Interactions,
// Item Custody (PLACED / HELD_BY_RESIDENT / CONSUMED), Free Owner Reclaim, Explicit Gift,
// Low-Probability Real Food Consumption, Data-Only Background Simulation & Bilingual Logs.

import { CREATION_MODEL_REGISTRY, DICTIONARY_BY_ID } from "../data/creationDictionary.js";
import { activateCreationBehavior, BEHAVIOR_MODES } from "./creationBehavior.js";

export const CUSTODY_STATES = Object.freeze({
  PLACED: "PLACED",
  HELD_BY_RESIDENT: "HELD_BY_RESIDENT",
  HELD_BY_PLAYER: "HELD_BY_PLAYER",
  CONSUMED: "CONSUMED",
});

export const RESIDENT_CREATION_ACTIONS = Object.freeze({
  IGNORE: "IGNORE",
  OBSERVE: "OBSERVE",
  TOUCH: "TOUCH",
  DISCUSS: "DISCUSS",
  EAT: "EAT",
  PICK_UP: "PICK_UP",
  WANT: "WANT",
  ACTIVATE_BEHAVIOR: "ACTIVATE_BEHAVIOR",
});

// Provisional autonomous action weights (EAT & PICK_UP deliberately low probability; IGNORE always present!)
export const PROVISIONAL_ACTION_WEIGHTS = Object.freeze({
  IGNORE: 0.34,
  OBSERVE: 0.22,
  TOUCH: 0.14,
  DISCUSS: 0.10,
  ACTIVATE_BEHAVIOR: 0.12,
  WANT: 0.04,
  PICK_UP: 0.025,
  EAT: 0.015,
});

export const LOG_TEMPLATES = Object.freeze({
  OBSERVE: { en: "I saw {entity}.", zh: "我看到了{entityZh}。" },
  TOUCH: { en: "I touched {entity}.", zh: "我轻轻碰了碰{entityZh}。" },
  DISCUSS: { en: "We talked about {entity}.", zh: "我和伙伴聊起了{entityZh}。" },
  EAT: { en: "I ate {entity}.", zh: "我吃掉了{entityZh}，真美味！" },
  PICK_UP: { en: "I picked up {entity}.", zh: "我暂时捡起保管了{entityZh}。" },
  WANT: { en: "I want {entity}.", zh: "我很喜欢{entityZh}，真想拥有它。" },
  GIFT_RECEIVED: { en: "I received {entity}.", zh: "岛主把{entityZh}送给了我！" },
  DANCE: { en: "I saw {entity} dancing.", zh: "我看到{entityZh}跳起舞来了！" },
  FLY: { en: "I saw {entity} flying.", zh: "我看到{entityZh}飞了起来！" },
  TALK: { en: "I talked to {entity}.", zh: "我和{entityZh}聊了聊天！" },
  GLOW: { en: "I saw {entity} glowing.", zh: "我看到{entityZh}发出了柔和的光。" },
});

function formatEntityLabel(creation) {
  const key = String(creation?.semanticId || "object").toUpperCase();
  const entry = DICTIONARY_BY_ID[key];
  const word = (entry?.spelling || key).toLowerCase();
  const zh = entry?.meaningZh || word;
  const art = /^[aeiou]/.test(word) ? "an" : "a";
  return { en: `${art} ${word}`, zh };
}

function getModelCaps(creation) {
  return CREATION_MODEL_REGISTRY[creation?.modelId]?.capabilities || {};
}

export function ensureCustody(creation) {
  if (!creation) return null;
  if (!creation.custody || typeof creation.custody !== "object") {
    creation.custody = {
      holderId: null,
      custodyState: CUSTODY_STATES.PLACED,
      previousPlacement: { ...(creation.position || { x: 0, y: 0, z: 0 }) },
      ownershipTransferred: false,
    };
  }
  if (!creation.custody.custodyState) {
    creation.custody.custodyState = creation.custody.holderId
      ? CUSTODY_STATES.HELD_BY_RESIDENT
      : CUSTODY_STATES.PLACED;
  }
  return creation.custody;
}

export function ensureResidentLifeStore(worldRuntime) {
  const st = worldRuntime?.state;
  if (!st) return null;
  if (!st.metadata || typeof st.metadata !== "object") st.metadata = {};
  if (!Array.isArray(st.metadata.residentCreationLogs)) st.metadata.residentCreationLogs = [];
  if (!Array.isArray(st.metadata.residentDesires)) st.metadata.residentDesires = [];
  return st.metadata;
}

function appendStructuredCreationLog(worldRuntime, {
  sourceEventId,
  residentId,
  islandId,
  targetEntityId,
  action,
  templateKey,
  creation,
  timestamp,
  simulated,
}) {
  const meta = ensureResidentLifeStore(worldRuntime);
  if (!meta) return null;
  if (meta.residentCreationLogs.some((l) => l.sourceEventId === sourceEventId)) {
    return null;
  }
  const tpl = LOG_TEMPLATES[templateKey] || LOG_TEMPLATES.OBSERVE;
  const lbl = formatEntityLabel(creation);
  const log = {
    logId: `crlog_${meta.residentCreationLogs.length + 1}_${timestamp}`,
    sourceEventId,
    residentId,
    islandId: islandId || creation?.islandId || "harbor_0",
    targetEntityId,
    action,
    englishText: tpl.en.replace("{entity}", lbl.en),
    chineseText: tpl.zh.replace("{entityZh}", lbl.zh),
    timestamp,
    simulated: Boolean(simulated),
    isCreationLog: true, // Strictly distinct from tradeable ocean monster intel!
  };
  meta.residentCreationLogs.unshift(log);
  if (meta.residentCreationLogs.length > 80) meta.residentCreationLogs.length = 80;
  return log;
}

/**
 * Checks whether a resident can logically reach a creation (must be on the SAME island and PLACED).
 * Prevents teleport-stealing creations across separated islands!
 */
export function canResidentAccessCreation(resident, creation) {
  if (!resident || !creation) return false;
  if (resident.activeTripId) return false;
  const resIsland = resident.currentIslandId || resident.islandId || resident.homeIslandId || "harbor_0";
  const crIsland = creation.islandId || "harbor_0";
  if (resIsland !== crIsland) return false;
  const custody = ensureCustody(creation);
  if (custody.custodyState !== CUSTODY_STATES.PLACED) return false;
  return true;
}

export function getEligibleResidentActions(resident, creation) {
  const result = [RESIDENT_CREATION_ACTIONS.IGNORE];
  if (!canResidentAccessCreation(resident, creation)) return result;

  const caps = getModelCaps(creation);
  result.push(RESIDENT_CREATION_ACTIONS.OBSERVE);
  if (caps.touchable) result.push(RESIDENT_CREATION_ACTIONS.TOUCH);
  if (caps.discussable) result.push(RESIDENT_CREATION_ACTIONS.DISCUSS);
  if (caps.edible && !creation.protectedItem) result.push(RESIDENT_CREATION_ACTIONS.EAT);
  if (caps.portable && !caps.enterable && !creation.protectedItem) result.push(RESIDENT_CREATION_ACTIONS.PICK_UP);
  if (caps.giftable) result.push(RESIDENT_CREATION_ACTIONS.WANT);
  if (creation.behavior && creation.behavior.moduleId && creation.behavior.mode !== BEHAVIOR_MODES.STATIC) {
    result.push(RESIDENT_CREATION_ACTIONS.ACTIVATE_BEHAVIOR);
  }
  return result;
}

export function pickWeightedResidentAction(eligibleActions, rng01 = 0.5) {
  if (!eligibleActions || eligibleActions.length === 0) return RESIDENT_CREATION_ACTIONS.IGNORE;
  let total = 0;
  for (const a of eligibleActions) total += PROVISIONAL_ACTION_WEIGHTS[a] ?? 0.05;
  let cursor = Math.max(0, Math.min(0.999999, rng01)) * total;
  for (const a of eligibleActions) {
    cursor -= PROVISIONAL_ACTION_WEIGHTS[a] ?? 0.05;
    if (cursor <= 0) return a;
  }
  return eligibleActions[0];
}

/**
 * Temporary NPC pickup: sets holderId = residentId & custodyState = HELD_BY_RESIDENT,
 * NEVER transfers ownership, preserves creatorId & previousPlacement, zero duplication!
 */
export function residentPickUpCreation({ eventId, entityId, residentId, timestamp = Date.now(), simulated = false }, worldRuntime, resident) {
  const creations = worldRuntime?.state?.entities?.creations;
  const creation = creations?.[entityId];
  if (!creation) return { ok: false, reason: "MISSING_ENTITY" };
  if (resident && !canResidentAccessCreation(resident, creation)) {
    return { ok: false, reason: "UNREACHABLE_OR_WRONG_ISLAND" };
  }
  const dedupKey = `cust:${eventId}`;
  if (eventId && worldRuntime.state.eventLedger[dedupKey]) {
    return { ok: true, duplicate: true, result: worldRuntime.state.eventLedger[dedupKey] };
  }
  const caps = getModelCaps(creation);
  if (!caps.portable || caps.enterable || creation.protectedItem) {
    return { ok: false, reason: "NOT_PORTABLE" };
  }
  const custody = ensureCustody(creation);
  if (custody.custodyState !== CUSTODY_STATES.PLACED) {
    return { ok: false, reason: "NOT_AVAILABLE_FOR_PICKUP" };
  }

  custody.previousPlacement = { ...(creation.position || { x: 0, y: 0, z: 0 }) };
  custody.holderId = residentId;
  custody.custodyState = CUSTODY_STATES.HELD_BY_RESIDENT;
  creation.revision = (creation.revision || 0) + 1;
  worldRuntime.state.revision += 1;

  const log = appendStructuredCreationLog(worldRuntime, {
    sourceEventId: eventId || `pickup_${entityId}_${timestamp}`,
    residentId,
    islandId: creation.islandId,
    targetEntityId: entityId,
    action: RESIDENT_CREATION_ACTIONS.PICK_UP,
    templateKey: "PICK_UP",
    creation,
    timestamp,
    simulated,
  });

  const res = { ok: true, duplicate: false, entityId, holderId: residentId, ownerId: creation.ownerId, creatorId: creation.creatorId, log };
  if (eventId) worldRuntime.state.eventLedger[dedupKey] = res;
  return res;
}

/**
 * Free owner reclaim via B-key when talking to the resident holding the player's item.
 * Rejects non-owners; restores item cleanly without duplication or fees!
 */
export function reclaimCreation({ eventId, entityId, restorePosition = null, timestamp = Date.now() }, authority, worldRuntime) {
  const actor = authority?.getAuthenticatedActor?.();
  if (!actor || !actor.id) return { ok: false, reason: "UNAUTHORIZED" };
  const creation = worldRuntime?.state?.entities?.creations?.[entityId];
  if (!creation) return { ok: false, reason: "MISSING_ENTITY" };
  if (creation.ownerId !== actor.id) {
    return { ok: false, reason: "NOT_OWNER" };
  }
  const custody = ensureCustody(creation);
  if (custody.custodyState !== CUSTODY_STATES.HELD_BY_RESIDENT) {
    return { ok: false, reason: "NOT_HELD_BY_RESIDENT" };
  }
  const dedupKey = `cust:${eventId}`;
  if (eventId && worldRuntime.state.eventLedger[dedupKey]) {
    return { ok: true, duplicate: true, result: worldRuntime.state.eventLedger[dedupKey] };
  }

  const prevHolder = custody.holderId;
  custody.holderId = null;
  custody.custodyState = CUSTODY_STATES.PLACED;
  creation.position = { ...(restorePosition || custody.previousPlacement || creation.position) };
  creation.revision = (creation.revision || 0) + 1;
  worldRuntime.state.revision += 1;

  const res = { ok: true, duplicate: false, entityId, reclaimedFrom: prevHolder, ownerId: creation.ownerId, creatorId: creation.creatorId };
  if (eventId) worldRuntime.state.eventLedger[dedupKey] = res;
  return res;
}

/**
 * Explicit player gift confirmation: transfers `ownerId` to resident while permanently preserving `creatorId`.
 * Rejects without `explicitGiftConfirmation === true`; idempotent on duplicate `eventId`.
 */
export function giftCreationToResident({ eventId, entityId, residentId, explicitGiftConfirmation = false, timestamp = Date.now() }, authority, worldRuntime) {
  const actor = authority?.getAuthenticatedActor?.();
  if (!actor || !actor.id) return { ok: false, reason: "UNAUTHORIZED" };
  if (!explicitGiftConfirmation) {
    return { ok: false, reason: "GIFT_CONFIRMATION_REQUIRED" };
  }
  const dedupKey = `cust:${eventId}`;
  if (eventId && worldRuntime.state.eventLedger[dedupKey]) {
    return { ok: true, duplicate: true, result: worldRuntime.state.eventLedger[dedupKey] };
  }
  const creation = worldRuntime?.state?.entities?.creations?.[entityId];
  if (!creation) return { ok: false, reason: "MISSING_ENTITY" };
  if (creation.ownerId !== actor.id) {
    return { ok: false, reason: "NOT_OWNER" };
  }
  const caps = getModelCaps(creation);
  if (!caps.giftable) return { ok: false, reason: "NOT_GIFTABLE" };

  const custody = ensureCustody(creation);
  creation.ownerId = residentId;
  // creatorId is NEVER overwritten!
  custody.holderId = residentId;
  custody.custodyState = CUSTODY_STATES.HELD_BY_RESIDENT;
  custody.ownershipTransferred = true;
  creation.revision = (creation.revision || 0) + 1;
  worldRuntime.state.revision += 1;

  // Resolve any matching resident desire
  const meta = ensureResidentLifeStore(worldRuntime);
  for (const d of meta?.residentDesires || []) {
    if (d.residentId === residentId && d.targetEntityId === entityId) d.resolved = true;
  }

  const log = appendStructuredCreationLog(worldRuntime, {
    sourceEventId: eventId || `gift_${entityId}_${timestamp}`,
    residentId,
    islandId: creation.islandId,
    targetEntityId: entityId,
    action: "GIFT_RECEIVED",
    templateKey: "GIFT_RECEIVED",
    creation,
    timestamp,
    simulated: false,
  });

  const res = { ok: true, duplicate: false, entityId, ownerId: creation.ownerId, creatorId: creation.creatorId, log };
  if (eventId) worldRuntime.state.eventLedger[dedupKey] = res;
  return res;
}

/**
 * Unified atomic resident-creation interaction transaction.
 * Works identically whether observed (VISUAL_WHEN_LOCAL) or unobserved (DATA_ONLY — zero 3D meshes needed!).
 */
export function executeResidentCreationEvent(event, worldRuntime, { resident, hasObservers = false } = {}) {
  if (!event || !event.eventId) return { ok: false, reason: "MISSING_EVENT_ID" };
  const dedupKey = `rescr:${event.eventId}`;
  if (worldRuntime.state.eventLedger[dedupKey]) {
    return { ok: true, duplicate: true, result: worldRuntime.state.eventLedger[dedupKey] };
  }

  const cid = event.creationId || event.entityId || event.targetEntityId;
  const creation = worldRuntime?.state?.entities?.creations?.[cid];
  if (!resident || !creation) {
    return { ok: false, reason: "MISSING_ENTITY" };
  }
  if (!canResidentAccessCreation(resident, creation)) {
    return { ok: false, reason: "INTERACTION_INVALID" };
  }

  const eligible = getEligibleResidentActions(resident, creation);
  if (!eligible.includes(event.action)) {
    return { ok: false, reason: "ACTION_NOT_ELIGIBLE" };
  }

  const timestamp = event.timestamp || Date.now();
  const simulated = !hasObservers;
  const result = {
    action: event.action,
    presentationMode: hasObservers ? "VISUAL_WHEN_LOCAL" : "DATA_ONLY",
    behaviorActivated: null,
    consumedEntityId: null,
    custodyChanged: false,
    desireCreated: false,
    log: null,
  };

  if (event.action === RESIDENT_CREATION_ACTIONS.IGNORE) {
    worldRuntime.state.eventLedger[dedupKey] = result;
    return { ok: true, duplicate: false, result };
  }

  if (event.action === RESIDENT_CREATION_ACTIONS.EAT) {
    const caps = getModelCaps(creation);
    if (!caps.edible || creation.protectedItem) {
      return { ok: false, reason: "NOT_EDIBLE" };
    }
    const custody = ensureCustody(creation);
    custody.custodyState = CUSTODY_STATES.CONSUMED;
    custody.holderId = null;
    // Actually remove consumed edible entity from world creations!
    delete worldRuntime.state.entities.creations[creation.id];
    worldRuntime.state.revision += 1;
    result.consumedEntityId = creation.id;
    result.log = appendStructuredCreationLog(worldRuntime, {
      sourceEventId: event.eventId,
      residentId: resident.id,
      islandId: creation.islandId,
      targetEntityId: creation.id,
      action: event.action,
      templateKey: "EAT",
      creation,
      timestamp,
      simulated,
    });
  } else if (event.action === RESIDENT_CREATION_ACTIONS.PICK_UP) {
    const pu = residentPickUpCreation(
      { eventId: event.eventId, entityId: creation.id, residentId: resident.id, timestamp, simulated },
      worldRuntime,
      resident
    );
    if (!pu.ok) return pu;
    result.custodyChanged = true;
    result.log = pu.log;
  } else if (event.action === RESIDENT_CREATION_ACTIONS.WANT) {
    const meta = ensureResidentLifeStore(worldRuntime);
    meta.residentDesires.unshift({
      desireId: `desire_${meta.residentDesires.length + 1}`,
      residentId: resident.id,
      targetEntityId: creation.id,
      targetSemanticId: creation.semanticId,
      createdAt: timestamp,
      expiresAt: timestamp + 24 * 3600 * 1000,
      resolved: false,
    });
    if (meta.residentDesires.length > 30) meta.residentDesires.length = 30;
    result.desireCreated = true;
    result.log = appendStructuredCreationLog(worldRuntime, {
      sourceEventId: event.eventId,
      residentId: resident.id,
      islandId: creation.islandId,
      targetEntityId: creation.id,
      action: event.action,
      templateKey: "WANT",
      creation,
      timestamp,
      simulated,
    });
  } else if (event.action === RESIDENT_CREATION_ACTIONS.ACTIVATE_BEHAVIOR) {
    const act = activateCreationBehavior(
      { eventId: event.eventId, entityId: creation.id },
      { getAuthenticatedActor: () => ({ id: resident.id }), worldTime: timestamp },
      { worldRuntime, getCreation: (id) => worldRuntime.state.entities.creations[id] }
    );
    if (!act.ok) return act;
    result.behaviorActivated = act.event.moduleId;
    result.log = appendStructuredCreationLog(worldRuntime, {
      sourceEventId: event.eventId,
      residentId: resident.id,
      islandId: creation.islandId,
      targetEntityId: creation.id,
      action: event.action,
      templateKey: act.event.moduleId,
      creation,
      timestamp,
      simulated,
    });
  } else {
    // OBSERVE / TOUCH / DISCUSS
    if (
      event.action === RESIDENT_CREATION_ACTIONS.TOUCH &&
      creation.behavior?.moduleId &&
      creation.behavior.mode !== BEHAVIOR_MODES.STATIC
    ) {
      const act = activateCreationBehavior(
        { eventId: `${event.eventId}_touch_beh`, entityId: creation.id },
        { getAuthenticatedActor: () => ({ id: resident.id }), worldTime: timestamp },
        { worldRuntime, getCreation: (id) => worldRuntime.state.entities.creations[id] }
      );
      if (act.ok) result.behaviorActivated = act.event.moduleId;
    }
    result.log = appendStructuredCreationLog(worldRuntime, {
      sourceEventId: event.eventId,
      residentId: resident.id,
      islandId: creation.islandId,
      targetEntityId: creation.id,
      action: event.action,
      templateKey: result.behaviorActivated || event.action,
      creation,
      timestamp,
      simulated,
    });
  }

  worldRuntime.state.eventLedger[dedupKey] = result;
  return { ok: true, duplicate: false, result };
}

/** Finds any player-owned creations currently held by a specific resident (for free B-key reclaim). */
export function getResidentHeldPlayerCreations(worldRuntime, residentId, ownerId = "local_player") {
  const creations = worldRuntime?.state?.entities?.creations || {};
  return Object.values(creations).filter(
    (c) => c && c.ownerId === ownerId && c.custody?.holderId === residentId && c.custody?.custodyState === CUSTODY_STATES.HELD_BY_RESIDENT
  );
}


/**
 * GAMEPLAY_04: Lightweight autonomous resident creation-life tick.
 * Runs VISUAL_WHEN_LOCAL when an observer is on the same island, and degrades to pure DATA_ONLY
 * simulation (zero 3D animation) when unobserved. Appends real-event bilingual letters without faking logs.
 */
export function tickResidentCreationAutonomy(
  S,
  worldRuntime,
  { activeIslandId = null, hasLocalObserver = false, now = Date.now(), rng = Math.random, maxEventsPerTick = 1 } = {}
) {
  if (!S || !worldRuntime?.state?.entities?.creations) {
    return { ok: true, executed: [], presentationMode: "DATA_ONLY" };
  }
  const creations = Object.values(worldRuntime.state.entities.creations).filter((c) => {
    if (!c || !c.id) return false;
    const st = c.custody?.custodyState || CUSTODY_STATES.PLACED;
    return st === CUSTODY_STATES.PLACED;
  });
  if (creations.length === 0) {
    return { ok: true, executed: [], presentationMode: hasLocalObserver ? "VISUAL_WHEN_LOCAL" : "DATA_ONLY" };
  }

  const auStore = S.autonomy || S.islandAutonomy || null;
  const residentsMap = auStore?.residents || {};
  const residents = Object.values(residentsMap).filter((r) => r && r.id);
  if (residents.length === 0) {
    return { ok: true, executed: [], presentationMode: hasLocalObserver ? "VISUAL_WHEN_LOCAL" : "DATA_ONLY" };
  }

  const executed = [];
  for (const creation of creations) {
    if (executed.length >= maxEventsPerTick) break;
    const islandId = creation.islandId || "harbor_0";
    const candidates = residents.filter((r) => (r.homeIslandId || r.islandId || "harbor_0") === islandId);
    if (candidates.length === 0) continue;
    const resident = candidates[Math.floor(rng() * candidates.length) % candidates.length];
    const rCtx = { id: resident.id, islandId, homeIslandId: resident.homeIslandId || islandId };
    if (!canResidentAccessCreation(rCtx, creation)) continue;
    const eligible = getEligibleResidentActions(rCtx, creation).filter((a) => a !== RESIDENT_CREATION_ACTIONS.IGNORE);
    if (eligible.length === 0) continue;
    const action = pickWeightedResidentAction(eligible, rng());
    const observedHere = Boolean(hasLocalObserver && activeIslandId && activeIslandId === islandId);
    const eventId = `auto_rescr_${islandId}_${resident.id}_${creation.id}_${Math.floor(now / 15000)}`;
    const res = executeResidentCreationEvent(
      { eventId, creationId: creation.id, action, timestamp: now },
      worldRuntime,
      { resident: rCtx, hasObservers: observedHere }
    );
    if (res.ok && !res.duplicate) {
      executed.push({ eventId, residentId: resident.id, creationId: creation.id, action, result: res.result });
      if (res.result?.log && auStore && Array.isArray(auStore.letters)) {
        const letterId = `ltr_${eventId}`;
        if (!auStore.letters.some((l) => l && l.id === letterId)) {
          auStore.letters.unshift({
            id: letterId,
            fromResidentId: resident.id,
            createdAt: now,
            read: false,
            template: "creation_life_real_event",
            sourceEventId: eventId,
            title: `岛民造物来信 · ${res.result.log.englishText || action}`,
            body: `${res.result.log.chineseText || ""}
(${res.result.log.englishText || ""})`,
          });
          if (auStore.letters.length > 40) auStore.letters.length = 40;
        }
      }
    }
  }
  return {
    ok: true,
    executed,
    presentationMode: executed[0]?.result?.presentationMode || (hasLocalObserver ? "VISUAL_WHEN_LOCAL" : "DATA_ONLY"),
  };
}
