// Personal Sea Routes (V1) — Silent Exploration Trail Recording
// - Keeps strictly at most 3 recent sailing routes per save slot
// - Zero HUD/Toast prompts; player opens M (Sea Chart) whenever they want to inspect
// - Torus-aware distance sampling and backward-compatible with existing 3-slot saves

import { wrapCoord, worldDistance } from "../world/worldTopology.js";

export const MAX_SAVED_ROUTES = 3;
export const ROUTE_SAMPLE_DISTANCE = 48;
export const MAX_POINTS_PER_ROUTE = 260;

export function ensureSeaRouteState(state) {
  if (!state || typeof state !== "object") {
    return { routes: [], activeRouteId: null, nextSeq: 1 };
  }
  if (!state.seaRoutes || typeof state.seaRoutes !== "object") {
    state.seaRoutes = { routes: [], activeRouteId: null, nextSeq: 1 };
  }
  const sr = state.seaRoutes;
  if (!Array.isArray(sr.routes)) sr.routes = [];
  if (typeof sr.nextSeq !== "number" || !Number.isFinite(sr.nextSeq) || sr.nextSeq < 1) {
    sr.nextSeq = sr.routes.length + 1;
  }
  if (sr.routes.length > MAX_SAVED_ROUTES) {
    sr.routes = sr.routes.slice(-MAX_SAVED_ROUTES);
  }
  return sr;
}

function compactPoints(points) {
  if (points.length <= MAX_POINTS_PER_ROUTE) return points;
  // Preserve first and last point, thin every other interior point
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i += 2) {
    out.push(points[i]);
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Starts a new personal sea route (e.g. when departing an island / beginning a voyage).
 * Automatically evicts the oldest route when more than 3 routes exist. Silent (no UI prompt).
 */
export function startNewSeaRoute(state, x, z, now = Date.now()) {
  const sr = ensureSeaRouteState(state);
  const wx = wrapCoord(Number(x) || 0);
  const wz = wrapCoord(Number(z) || 0);
  const id = `route_${sr.nextSeq++}`;
  const route = {
    id,
    startedAt: now,
    updatedAt: now,
    points: [{ x: Math.round(wx * 10) / 10, z: Math.round(wz * 10) / 10 }],
  };
  sr.routes.push(route);
  while (sr.routes.length > MAX_SAVED_ROUTES) {
    sr.routes.shift();
  }
  sr.activeRouteId = id;
  return route;
}

/**
 * Records a point along the active route when the vessel has traveled >= ROUTE_SAMPLE_DISTANCE.
 * Creates an active route automatically if none is open (e.g. loading a mid-sea save).
 */
export function recordSeaRoutePoint(state, x, z, now = Date.now()) {
  const sr = ensureSeaRouteState(state);
  const wx = wrapCoord(Number(x) || 0);
  const wz = wrapCoord(Number(z) || 0);
  let active = sr.activeRouteId ? sr.routes.find((r) => r.id === sr.activeRouteId) : null;
  if (!active) {
    active = startNewSeaRoute(state, wx, wz, now);
    return { added: true, route: active };
  }
  const pts = active.points;
  const last = pts[pts.length - 1];
  const dist = last ? worldDistance(last, { x: wx, z: wz }) : Infinity;
  if (dist < ROUTE_SAMPLE_DISTANCE) {
    return { added: false, route: active };
  }
  pts.push({ x: Math.round(wx * 10) / 10, z: Math.round(wz * 10) / 10 });
  if (pts.length > MAX_POINTS_PER_ROUTE) {
    active.points = compactPoints(pts);
  }
  active.updatedAt = now;
  return { added: true, route: active };
}

/** Ends the current active voyage cleanly so the next departure begins a fresh route. */
export function endActiveSeaRoute(state) {
  const sr = ensureSeaRouteState(state);
  if (!sr.activeRouteId) return;
  // Drop degenerate single-point routes so dockside jitter does not evict a real route
  const idx = sr.routes.findIndex((r) => r.id === sr.activeRouteId);
  if (idx >= 0 && (!sr.routes[idx].points || sr.routes[idx].points.length < 2)) {
    sr.routes.splice(idx, 1);
  }
  sr.activeRouteId = null;
}

/** Returns up to 3 saved routes ordered oldest -> newest. */
export function getSavedSeaRoutes(state) {
  const sr = ensureSeaRouteState(state);
  return sr.routes.slice(-MAX_SAVED_ROUTES);
}
