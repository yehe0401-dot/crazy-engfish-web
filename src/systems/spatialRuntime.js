// P0_QUALITY_FOUNDATION_V1 (PERFECT_04):
// Unified Terrain Provider + Continuous Swept Vessel Collision Runtime
// Fixes RISK-004 (unify swept obstacle collision across surfboard + all boat stages)
// and RISK-005 (unified terrain provider across Sunlight Island, natural islands,
// private/guardian islands, and vessel decks — never falling back to null).

import { sweepObstacleCollision } from "./surfPhysics.js";
import { sampleProceduralIslandSurface } from "../world/worldGenerator.js";

/**
 * Computes a smooth, watertight walkable terrain surface for non-Sunlight islands
 * (natural islands, private islands, guardian islands, and harbour piers) so
 * player/NPC grounding NEVER falls back to `null`.
 */
export function sampleGenericIslandTerrain(activeIslandZone, wx, wz, currentY = 0) {
  if (!activeIslandZone) return { valid: false, y: currentY, surfaceId: "none" };
  const ix = activeIslandZone.x ?? 0;
  const iz = activeIslandZone.z ?? 0;
  const offsetZ = activeIslandZone.islandOffsetZ ?? -54;
  const radius = activeIslandZone.islandRadius ?? activeIslandZone.radius ?? 36;
  const deckY = activeIslandZone.pierY ?? activeIslandZone.dockY ?? 0.66;

  // Check pier corridor first (connects dock at z=iz to island center at z=iz+offsetZ)
  const dxDock = wx - ix;
  const dzDock = wz - iz;
  const pierHalfW = activeIslandZone.pierHalfWidth ?? 3.6;
  const minPierZ = Math.min(0, offsetZ * 0.45);
  const maxPierZ = 4.5;
  if (Math.abs(dxDock) <= pierHalfW && dzDock >= minPierZ && dzDock <= maxPierZ) {
    return { valid: true, y: deckY, surfaceId: `${activeIslandZone.id || "island"}_pier` };
  }

  // Island body centered at (ix, iz + offsetZ)
  const lx = wx - ix;
  const lz = wz - (iz + offsetZ);
  const dist = Math.hypot(lx, lz);
  const walkableMaxR = radius * 0.96;
  if (dist > walkableMaxR) {
    return { valid: false, y: currentY, surfaceId: "water" };
  }

  // Smooth beach-to-terrace profile matching stylized island silhouettes
  const norm = Math.max(0, Math.min(1, dist / walkableMaxR));
  const baseElevation = activeIslandZone.baseElevation ?? 0.68;
  const peakRise = activeIslandZone.peakRise ?? 1.45;
  const y = baseElevation + Math.pow(1 - norm, 1.5) * peakRise;
  return { valid: true, y, surfaceId: `${activeIslandZone.id || "island"}_terrain` };
}

/**
 * Unified TerrainProvider factory (RISK-005).
 * Covers:
 *   1. Sunlight Island (`harbor_0`) -> exact `sampleSunlightTerrainHeight`
 *   2. Custom terrain query (e.g., private/guardian island custom heightfield)
 *   3. All other islands -> `sampleGenericIslandTerrain` (never `null`)
 *   4. Vessel decks -> `vessel.sampleDeckSurface`
 */
export function resolveTerrainProvider({
  onIsland = false,
  activeIslandZone = null,
  vessel = null,
  sampleSunlightTerrainHeight = null,
  customTerrainQuery = null,
} = {}) {
  if (!onIsland) {
    if (vessel && typeof vessel.sampleDeckSurface === "function") {
      return (lx, lz, cy) => vessel.sampleDeckSurface(lx, lz, cy);
    }
    return (_lx, _lz, cy = 0.66) => ({ valid: true, y: cy, surfaceId: "vessel_fallback" });
  }

  if (typeof customTerrainQuery === "function") {
    return (wx, wz, cy) => customTerrainQuery(wx, wz, cy, activeIslandZone);
  }

  if (activeIslandZone?.isProceduralNaturalIsland && typeof customTerrainQuery !== "function") {
    return (wx, wz, _cy) => sampleProceduralIslandSurface(activeIslandZone, wx, wz);
  }

  if (activeIslandZone?.id === "harbor_0" && typeof sampleSunlightTerrainHeight === "function") {
    const ox = activeIslandZone.x ?? 0;
    const oz = (activeIslandZone.z ?? 0) + (activeIslandZone.islandOffsetZ ?? -54);
    return (wx, wz, cy) => sampleSunlightTerrainHeight(wx - ox, wz - oz, cy);
  }

  return (wx, wz, cy) => sampleGenericIslandTerrain(activeIslandZone, wx, wz, cy);
}

/**
 * Unified Continuous Swept Hull Collision (RISK-004).
 * Applies continuous swept segment-circle collision to BOTH surfboards (stage 0)
 * AND all boats/ships (stage >= 1), then runs a discrete shoreline depenetration
 * safety check so no vessel can ever tunnel through reefs or island edges even
 * during 100ms long frames.
 */
export function resolveUnifiedVesselCollision({
  prevX,
  prevZ,
  nextX,
  nextZ,
  waterY = 0,
  hullRadius = 2.0,
  obstacles = [],
  resolveIslandCollision = null,
}) {
  let outX = nextX;
  let outZ = nextZ;
  let hitIsland = null;
  let swept = false;

  if (Array.isArray(obstacles) && obstacles.length > 0) {
    const sweptHit = sweepObstacleCollision({
      prevX,
      prevZ,
      nextX: outX,
      nextZ: outZ,
      boardBottomY: waterY,
      boardRadius: hullRadius,
      obstacles,
    });
    if (sweptHit) {
      outX = sweptHit.x;
      outZ = sweptHit.z;
      swept = true;
      hitIsland = {
        label: sweptHit.obstacle?.label || "礁石/岛屿",
        nx: sweptHit.nx ?? 0,
        nz: sweptHit.nz ?? 0,
        swept: true,
      };
    }
  }

  if (typeof resolveIslandCollision === "function") {
    const discrete = resolveIslandCollision(outX, outZ, hullRadius);
    if (discrete?.hitIsland) {
      outX = discrete.x;
      outZ = discrete.z;
      hitIsland = {
        ...discrete.hitIsland,
        swept,
      };
    }
  }

  return hitIsland
    ? { x: outX, z: outZ, hitIsland, swept }
    : null;
}
