import { wrapCoord, worldDistanceSquared } from "../world/worldTopology.js";
// Pioneer's Sea Chart V1 — Black Sea Fog-of-War & Lighthouse Illumination System
// Core rule: The entire sea chart starts shrouded in Black Sea fog.
// ONLY active, built lighthouses dispel chart fog (player movement/sailing/catching NEVER auto-clears fog).
// Shared visibility source of truth for map canvas, detail panels, resource filters & navigation.

export const SUNLIGHT_DEFAULT_LIGHTHOUSE = Object.freeze({
  id: "lighthouse_sunlight",
  islandId: "harbor_0",
  name: "阳光岛灯塔",
  x: 0,
  z: -54,
  radius: 260, // Independent illumination radius (covers Sunlight Island + nearby Apple Island site)
  active: true,
});

export function createDefaultLighthouses() {
  return [{ ...SUNLIGHT_DEFAULT_LIGHTHOUSE }];
}

/**
 * Ensures any new or legacy save state has valid, independent lighthouse & chart expansion fields
 * without overwriting any existing fish, gold, quests, or custom islands.
 */
export function ensureChartState(state) {
  if (!state || typeof state !== "object") return [];
  if (!Array.isArray(state.lighthouses) || state.lighthouses.length === 0) {
    state.lighthouses = createDefaultLighthouses();
  } else if (!state.lighthouses.some((lh) => lh && lh.id === SUNLIGHT_DEFAULT_LIGHTHOUSE.id)) {
    state.lighthouses.unshift({ ...SUNLIGHT_DEFAULT_LIGHTHOUSE });
  }
  if (!state.seaRoutes || typeof state.seaRoutes !== "object") state.seaRoutes = { routes: [], activeRouteId: null, nextSeq: 1 };
  if (!Array.isArray(state.monsterTerritories)) state.monsterTerritories = [];
  return state.lighthouses;
}

/**
 * Registers or updates a lighthouse on the player's save (e.g. when building a lighthouse on APPLE island).
 */
export function registerLighthouse(state, def) {
  const list = ensureChartState(state);
  if (!def || !def.id) return null;
  const entry = {
    id: String(def.id),
    islandId: def.islandId ?? null,
    name: def.name || "海岛灯塔",
    x: wrapCoord(Number(def.x) || 0),
    z: wrapCoord(Number(def.z) || 0),
    radius: Math.max(40, Number(def.radius) || 260),
    active: def.active !== false,
  };
  const idx = list.findIndex((lh) => lh.id === entry.id);
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);
  return entry;
}

export function setLighthouseActive(state, id, active) {
  const list = ensureChartState(state);
  const found = list.find((lh) => lh.id === id);
  if (!found) return false;
  found.active = Boolean(active);
  return true;
}

/**
 * Single source of truth for chart visibility:
 * Returns true ONLY if (x, z) lies inside at least one active lighthouse's illumination radius.
 */
export function isChartRevealed(x, z, lighthouses = [], options = null) {
  if (!Array.isArray(lighthouses) || lighthouses.length === 0) return false;
  const useTorus = options?.topology !== "LEGACY_PLANE";
  const pt = useTorus ? { x: wrapCoord(x), z: wrapCoord(z) } : { x, z };
  for (const lh of lighthouses) {
    if (!lh || !lh.active) continue;
    const r = lh.radius || 0;
    if (useTorus) {
      if (worldDistanceSquared(pt, lh) <= r * r) return true;
    } else {
      const dx = x - lh.x;
      const dz = z - lh.z;
      if (dx * dx + dz * dz <= r * r) return true;
    }
  }
  return false;
}

/** Computes a compact signature string so offscreen fog mask only redraws when lighthouses change. */
export function getLighthouseSignature(lighthouses = []) {
  if (!Array.isArray(lighthouses)) return "";
  return lighthouses
    .filter((lh) => lh && lh.active)
    .map((lh) => `${lh.id}:${Math.round(lh.x)},${Math.round(lh.z)},${Math.round(lh.radius)}`)
    .join("|");
}
