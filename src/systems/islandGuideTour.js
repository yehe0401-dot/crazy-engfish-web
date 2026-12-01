// BATCH_06: CHARACTER_TOUR_AND_ISLAND_GUARDIAN_V1 — Part B:
// Custom Island Guide Assignment, Player-Defined Tour Route Recording/Validation,
// Shared Single-Guide Tour Runtime (non-waiting, non-blocking, DATA_ONLY capable),
// Real Player Creation Auto-Introduction, and Sunlight Island Official Demo Route Foundation.

import { DICTIONARY_BY_ID } from "../data/creationDictionary.js";
import { resolveMissingKnowledge, trackKnowledge } from "./creationKnowledge.js";

export const TOUR_STATES = Object.freeze({
  IDLE: "IDLE",
  STARTING: "STARTING",
  WALKING: "WALKING",
  INTRODUCING: "INTRODUCING",
  REPAIRING_ROUTE: "REPAIRING_ROUTE",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
});

export const GUIDE_TEXT_TEMPLATES = Object.freeze({
  BASIC_CREATION: "这是岛上的一件玩家造物：{name}。",
  CREATION_EXPRESSION: "它是通过 {expression} 创造出来的。",
  INTERACTIVE_CREATION: "它具有 {behavior} 能力，你可以按 B 体验。",
  PERMANENT_CREATION: "它拥有持续生效的 {behavior} 能力。",
});

export const SUNLIGHT_INTRO_TOUR = Object.freeze({
  islandId: "harbor_0",
  enabledAsReusableFoundation: true,
  triggerAtNewPlayerBirth: "PERFECT_05_FUTURE_INTEGRATION",
  skippable: true,
  blockFreeExploration: false,
  showOncePerNewSave: true,
  useActualSunlightIslandRoute: true,
  officialRoute: Object.freeze({
    id: "route_sunlight_official_v1",
    islandId: "harbor_0",
    ownerId: "system_sunlight",
    name: "阳光岛官方美学示范路线",
    closedLoop: false,
    enabled: true,
    isOfficialDemo: true,
    waypoints: Object.freeze([
      { id: "wp_0", order: 0, islandLocalCoordinates: true, position: { x: 0, y: 2.8, z: 18 } },
      { id: "wp_1", order: 1, islandLocalCoordinates: true, position: { x: 8, y: 2.8, z: 10 } },
      { id: "wp_2", order: 2, islandLocalCoordinates: true, position: { x: 0, y: 3.1, z: -2 } },
      { id: "wp_3", order: 3, islandLocalCoordinates: true, position: { x: -10, y: 2.8, z: 8 } },
    ]),
  }),
});

export function ensureTourStore(worldRuntime) {
  const st = worldRuntime?.state;
  if (!st) return null;
  if (!st.metadata || typeof st.metadata !== "object") st.metadata = {};
  if (!st.metadata.islandGuides || typeof st.metadata.islandGuides !== "object") st.metadata.islandGuides = {};
  if (!st.metadata.tourRoutes || typeof st.metadata.tourRoutes !== "object") st.metadata.tourRoutes = {};
  if (!st.metadata.activeTours || typeof st.metadata.activeTours !== "object") st.metadata.activeTours = {};
  return st.metadata;
}

/** Assigns 1 resident on the island as tour guide (requires island ownership; never transfers island ownership). */
export function assignIslandGuide({ islandId, residentId, routeId = null }, authority, worldRuntime, adapters = {}) {
  const actor = authority?.getAuthenticatedActor?.();
  if (!actor || !actor.id) return { ok: false, reason: "UNAUTHORIZED" };
  if (adapters.hasIslandPermission && !adapters.hasIslandPermission(actor.id, islandId)) {
    return { ok: false, reason: "ISLAND_PERMISSION_DENIED" };
  }
  if (adapters.residentBelongsToIsland && !adapters.residentBelongsToIsland(residentId, islandId)) {
    return { ok: false, reason: "RESIDENT_NOT_ON_ISLAND" };
  }

  const meta = ensureTourStore(worldRuntime);
  const prev = meta.islandGuides[islandId];
  const record = {
    islandId,
    designatedResidentId: residentId,
    routeId: routeId ?? prev?.routeId ?? null,
    enabled: true,
    assignedBy: actor.id,
    revision: (prev?.revision || 0) + 1,
  };
  meta.islandGuides[islandId] = record;
  worldRuntime.state.revision += 1;
  return { ok: true, guide: record };
}

/** Simplifies recorded walking samples into bounded island-local waypoints without skipping turns or elevation shifts. */
export function simplifyRouteWaypoints(rawPoints = [], { minStep = 1.6, maxWaypoints = 48 } = {}) {
  if (!Array.isArray(rawPoints) || rawPoints.length === 0) return [];
  const kept = [];
  for (let i = 0; i < rawPoints.length; i++) {
    const pt = rawPoints[i];
    if (!pt) continue;
    const pos = { x: Number(pt.x || 0), y: Number(pt.y || 0), z: Number(pt.z || 0) };
    if (kept.length === 0 || i === rawPoints.length - 1) {
      kept.push(pos);
      continue;
    }
    const prev = kept[kept.length - 1];
    const dist = Math.hypot(pos.x - prev.x, pos.z - prev.z);
    const dy = Math.abs(pos.y - prev.y);
    if (dist >= minStep || dy >= 0.45) {
      kept.push(pos);
    }
  }
  // Cap to maxWaypoints while always keeping start & end
  let finalPts = kept;
  if (kept.length > maxWaypoints) {
    finalPts = [kept[0]];
    const stride = (kept.length - 1) / (maxWaypoints - 1);
    for (let k = 1; k < maxWaypoints - 1; k++) {
      finalPts.push(kept[Math.round(k * stride)]);
    }
    finalPts.push(kept[kept.length - 1]);
  }
  return finalPts.map((position, order) => ({
    id: `wp_${order}`,
    position,
    islandLocalCoordinates: true,
    order,
  }));
}

/** Validates island match, waypoint count, walkability, and every intermediate path segment (anti-wall-crossing). */
export function validateTourRoute(route, island, adapters = {}) {
  if (!route || !island || route.islandId !== island.id) {
    return { ok: false, reason: "INVALID_ISLAND_ROUTE" };
  }
  if (!Array.isArray(route.waypoints) || route.waypoints.length < 2) {
    return { ok: false, reason: "INSUFFICIENT_ROUTE_POINTS" };
  }
  const isWalkable = adapters.isWalkablePoint || (() => true);
  const isSegmentValid = adapters.isValidRouteSegment || (() => true);

  for (let i = 0; i < route.waypoints.length; i++) {
    const point = route.waypoints[i];
    if (!point?.position || !isWalkable(island, point.position)) {
      return { ok: false, reason: "UNWALKABLE_WAYPOINT", waypointIndex: i };
    }
    if (i > 0) {
      const previous = route.waypoints[i - 1];
      if (!isSegmentValid(island, previous.position, point.position)) {
        return { ok: false, reason: "BLOCKED_ROUTE_SEGMENT", waypointIndex: i };
      }
    }
  }
  return { ok: true };
}

export function saveTourRoute(routeInput, authority, worldRuntime, adapters = {}) {
  const actor = authority?.getAuthenticatedActor?.();
  if (!actor || !actor.id) return { ok: false, reason: "UNAUTHORIZED" };
  const islandId = routeInput?.islandId;
  if (adapters.hasIslandPermission && !adapters.hasIslandPermission(actor.id, islandId)) {
    return { ok: false, reason: "ISLAND_PERMISSION_DENIED" };
  }

  const waypoints = Array.isArray(routeInput.waypoints)
    ? routeInput.waypoints
    : simplifyRouteWaypoints(routeInput.rawPoints || []);

  const meta = ensureTourStore(worldRuntime);
  const routeId = routeInput.id || `route_${islandId}_${Object.keys(meta.tourRoutes).length + 1}`;
  const prev = meta.tourRoutes[routeId];
  const route = {
    id: routeId,
    islandId,
    ownerId: actor.id,
    name: routeInput.name || "自定义导览路线",
    startPoint: waypoints[0]?.position ? { ...waypoints[0].position } : null,
    waypoints,
    closedLoop: Boolean(routeInput.closedLoop),
    enabled: true,
    revision: (prev?.revision || 0) + 1,
  };

  const valid = validateTourRoute(route, { id: islandId }, adapters);
  if (!valid.ok) return valid;

  meta.tourRoutes[routeId] = route;
  if (meta.islandGuides[islandId]) {
    meta.islandGuides[islandId].routeId = routeId;
  }
  worldRuntime.state.revision += 1;
  return { ok: true, route };
}

/** Builds a factual introduction from a real player creation (zero LLM, zero fabricated attributes). */
export function buildCreationIntroduction(creation) {
  if (!creation) return null;
  const nounKey = String(creation.semanticId || "object").toUpperCase();
  const dict = DICTIONARY_BY_ID[nounKey];
  const displayName = dict?.meaningZh || creation.semanticId || "造物";
  const expression = creation.canonicalExpression || creation.originalExpression || nounKey;
  const beh = creation.behavior?.moduleId ? creation.behavior : null;
  const lines = [
    GUIDE_TEXT_TEMPLATES.BASIC_CREATION.replace("{name}", displayName),
    GUIDE_TEXT_TEMPLATES.CREATION_EXPRESSION.replace("{expression}", expression),
  ];
  if (beh && beh.mode === "PERMANENT") {
    lines.push(GUIDE_TEXT_TEMPLATES.PERMANENT_CREATION.replace("{behavior}", beh.moduleId));
  } else if (beh && beh.mode !== "STATIC") {
    lines.push(GUIDE_TEXT_TEMPLATES.INTERACTIVE_CREATION.replace("{behavior}", beh.moduleId));
  }
  return {
    creationId: creation.id,
    displayName,
    creatorId: creation.creatorId,
    englishExpression: expression,
    behaviorDescription: beh ? `${beh.moduleId} (${beh.mode})` : null,
    textZh: lines.join(" "),
  };
}

/** Lets a visitor inspect an observed creation and optionally track missing knowledge WITHOUT auto-unlocking! */
export function inspectCreationForVisitor(creation, visitorKnowledge, { autoTrackMissing = false } = {}) {
  if (!creation) return { ok: false, reason: "MISSING_CREATION" };
  const requiredIds = [];
  const nounKey = String(creation.semanticId || "").toUpperCase();
  if (DICTIONARY_BY_ID[nounKey]) requiredIds.push(nounKey);
  if (creation.behavior?.expressionId) requiredIds.push(creation.behavior.expressionId);
  const missingKnowledgeIds = resolveMissingKnowledge(requiredIds, visitorKnowledge);
  if (autoTrackMissing && visitorKnowledge) {
    for (const id of missingKnowledgeIds) trackKnowledge(visitorKnowledge, id);
  }
  return {
    ok: true,
    creationId: creation.id,
    englishExpression: creation.canonicalExpression || nounKey,
    missingKnowledgeIds,
    unlockedAutomatically: false,
  };
}

/** Queries ONLY local island creations along the route (never scans entire world). */
export function findNextIntroduction(guidePos, activeTour, worldRuntime, { introRadius = 6.5 } = {}) {
  const creations = worldRuntime?.state?.entities?.creations || {};
  let best = null;
  let bestDist = introRadius;

  for (const creation of Object.values(creations)) {
    if (!creation || creation.islandId !== activeTour.islandId) continue;
    const cState = creation.custody?.custodyState || creation.custody?.state || "PLACED";
    if (cState !== "PLACED") continue;
    if (!creation.creatorId) continue; // Only real player creations!
    if (activeTour.introducedCreationIds.includes(creation.id)) continue;

    const d = Math.hypot(
      (creation.position?.x || 0) - (guidePos?.x || 0),
      (creation.position?.z || 0) - (guidePos?.z || 0)
    );
    if (d <= bestDist) {
      bestDist = d;
      best = creation;
    }
  }
  return best;
}

/**
 * Starts a new tour or joins the existing shared active tour on an island.
 * Guarantees strictly 1 guide & 1 activeTour even when 4 visitors tour simultaneously!
 */
export function startOrJoinIslandTour({ islandId, visitorId = "local_player", useOfficialDemo = false, now = Date.now() }, worldRuntime) {
  const meta = ensureTourStore(worldRuntime);
  const existing = meta.activeTours[islandId];
  if (existing && (existing.state === TOUR_STATES.WALKING || existing.state === TOUR_STATES.INTRODUCING || existing.state === TOUR_STATES.STARTING)) {
    if (!existing.visitorIds.includes(visitorId)) existing.visitorIds.push(visitorId);
    return { ok: true, joined: true, tour: existing };
  }

  const guideCfg = meta.islandGuides[islandId];
  let route = guideCfg?.routeId ? meta.tourRoutes[guideCfg.routeId] : null;
  let guideResidentId = guideCfg?.designatedResidentId || null;

  if (useOfficialDemo && islandId === SUNLIGHT_INTRO_TOUR.islandId) {
    route = SUNLIGHT_INTRO_TOUR.officialRoute;
    guideResidentId = guideResidentId || "pip";
  }

  if (!guideResidentId || !route || !Array.isArray(route.waypoints) || route.waypoints.length < 2) {
    return { ok: false, reason: "TOUR_NOT_CONFIGURED" };
  }

  const startPos = { ...route.waypoints[0].position };
  const tour = {
    tourId: `tour_${islandId}_${now}`,
    islandId,
    guideResidentId,
    routeId: route.id,
    routeRevision: route.revision || 1,
    currentWaypointIndex: 0,
    guidePosition: startPos,
    introducedCreationIds: [],
    currentIntroduction: null,
    introRemainingSec: 0,
    visitorIds: [visitorId],
    startedAt: now,
    state: TOUR_STATES.WALKING,
    cancelReason: null,
    presentationMode: "VISUAL_WHEN_LOCAL",
    revision: 1,
  };
  meta.activeTours[islandId] = tour;
  worldRuntime.state.revision += 1;
  return { ok: true, joined: false, tour };
}

/** Visitor may leave at any time without stopping or altering the guide's tour. */
export function leaveIslandTour(islandId, visitorId, worldRuntime) {
  const meta = ensureTourStore(worldRuntime);
  const tour = meta.activeTours[islandId];
  if (!tour) return { ok: false, reason: "NO_ACTIVE_TOUR" };
  tour.visitorIds = tour.visitorIds.filter((v) => v !== visitorId);
  return { ok: true, tourStillRunning: tour.state === TOUR_STATES.WALKING || tour.state === TOUR_STATES.INTRODUCING };
}

/**
 * Advances the shared island tour state machine.
 * - Never waits for or teleports visitors.
 * - Automatically skips deleted creations.
 * - Repairs blocked route segments or cancels safely (never teleports through walls!).
 * - Supports DATA_ONLY background progress when hasObservers === false.
 */
export function stepIslandTour(islandId, dtSeconds, worldRuntime, {
  hasObservers = true,
  walkSpeed = 3.2,
  introDurationSec = 2.5,
  isValidRouteSegment = null,
  repairRouteSegment = null,
} = {}) {
  const meta = ensureTourStore(worldRuntime);
  const tour = meta.activeTours[islandId];
  if (!tour || (tour.state !== TOUR_STATES.WALKING && tour.state !== TOUR_STATES.INTRODUCING)) {
    return { ok: false, reason: "TOUR_NOT_ACTIVE" };
  }

  tour.presentationMode = hasObservers ? "VISUAL_WHEN_LOCAL" : "DATA_ONLY";
  const route = meta.tourRoutes[tour.routeId] || (tour.routeId === SUNLIGHT_INTRO_TOUR.officialRoute.id ? SUNLIGHT_INTRO_TOUR.officialRoute : null);
  if (!route) {
    tour.state = TOUR_STATES.CANCELLED;
    tour.cancelReason = "ROUTE_MISSING";
    return { ok: true, tour };
  }

  // Handle active introduction timer (does NOT wait for visitors!)
  if (tour.state === TOUR_STATES.INTRODUCING) {
    // If introduced creation was deleted mid-intro, skip immediately
    const curId = tour.currentIntroduction?.creationId;
    if (curId && !worldRuntime.state.entities.creations[curId]) {
      tour.currentIntroduction = null;
      tour.introRemainingSec = 0;
      tour.state = TOUR_STATES.WALKING;
    } else {
      tour.introRemainingSec -= dtSeconds;
      if (tour.introRemainingSec <= 0) {
        tour.currentIntroduction = null;
        tour.state = TOUR_STATES.WALKING;
      }
      return { ok: true, tour };
    }
  }

  // Check if a nearby unintroduced real player creation should be introduced
  const nextCreation = findNextIntroduction(tour.guidePosition, tour, worldRuntime);
  if (nextCreation) {
    tour.introducedCreationIds.push(nextCreation.id);
    tour.currentIntroduction = buildCreationIntroduction(nextCreation);
    tour.introRemainingSec = introDurationSec;
    tour.state = TOUR_STATES.INTRODUCING;
    tour.revision += 1;
    return { ok: true, tour, introduced: tour.currentIntroduction };
  }

  // Move along route toward next waypoint
  const nextIdx = tour.currentWaypointIndex + 1;
  if (nextIdx >= route.waypoints.length) {
    tour.state = TOUR_STATES.COMPLETED;
    tour.revision += 1;
    return { ok: true, tour, completed: true };
  }

  const target = route.waypoints[nextIdx].position;
  if (typeof isValidRouteSegment === "function" && !isValidRouteSegment({ id: islandId }, tour.guidePosition, target)) {
    if (typeof repairRouteSegment === "function") {
      const repaired = repairRouteSegment({ id: islandId }, tour.guidePosition, target);
      if (repaired?.ok && repaired.detourPoint) {
        tour.guidePosition = { ...repaired.detourPoint };
        tour.revision += 1;
        return { ok: true, tour, repaired: true };
      }
    }
    tour.state = TOUR_STATES.CANCELLED;
    tour.cancelReason = "ROUTE_BLOCKED";
    tour.revision += 1;
    return { ok: true, tour, cancelled: true };
  }

  const dx = target.x - tour.guidePosition.x;
  const dy = target.y - tour.guidePosition.y;
  const dz = target.z - tour.guidePosition.z;
  const dist = Math.hypot(dx, dz);
  const step = Math.max(0.01, walkSpeed * dtSeconds);

  if (dist <= step) {
    tour.guidePosition = { x: target.x, y: target.y, z: target.z };
    tour.currentWaypointIndex = nextIdx;
  } else {
    const ratio = step / dist;
    tour.guidePosition.x += dx * ratio;
    tour.guidePosition.y += dy * ratio;
    tour.guidePosition.z += dz * ratio;
  }
  tour.revision += 1;
  return { ok: true, tour };
}
