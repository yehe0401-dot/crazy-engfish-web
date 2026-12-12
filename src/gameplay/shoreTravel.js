
import { getCustomIslandEngineering } from "../data/vesselData.js";
import { clamp } from "../utils/utils.js";
import { SUNLIGHT_BLANK_FLAT_MODE, sampleSunlightCoastRadius, FLAT_ISLAND_Y } from "../world/sunlightTerrainV2.js";

export function getIslandWalk(island) {
  const centerZ = island.z + (island.islandOffsetZ ?? -28);
  const radius = island.islandR ?? 15;
  const rise = island.isCustom ? getCustomIslandEngineering(island).rise : 0;
  const half = Math.max(8, radius - 2.6);
  const pier = {
    minX: island.x - 2.4, maxX: island.x + 2.4,
    minZ: centerZ + radius - 3.2, maxZ: centerZ + radius + 7.1,
    y: 1.45 + rise,
  };
  const meadow = {
    minX: island.x - half, maxX: island.x + half,
    minZ: centerZ - half * 0.82, maxZ: centerZ + radius - 1.4,
    y: 1.85 + rise, bowTaper: 0.72, sternTaper: 0.72,
  };
  return { centerZ, radius, rise, pier, meadow };
}

export function findIslandLanding(islands, from, range, swimming = false) {
  let nearest = null;
  let best = range;
  for (const island of islands) {
    const { centerZ, radius, rise, pier, meadow } = getIslandWalk(island);
    if (Math.hypot(from.x - island.x, from.z - centerZ) > radius + range + 10) continue;
    if (island.id === "harbor_0" && SUNLIGHT_BLANK_FLAT_MODE) {
      const dx = from.x - island.x;
      const dz = from.z - centerZ;
      const distance = Math.hypot(dx, dz) || 1;
      const coastR = sampleSunlightCoastRadius(Math.atan2(dz, dx));
      const safeRadius = coastR - 2.6;
      const shoreX = island.x + (dx / distance) * safeRadius;
      const shoreZ = centerZ + (dz / distance) * safeRadius;
      const shoreDistance = Math.hypot(from.x - shoreX, from.z - shoreZ);
      const approach = swimming ? Math.max(0, shoreDistance - 3.2) : shoreDistance;
      if (approach < best) {
        best = approach;
        nearest = { island, x: shoreX, y: FLAT_ISLAND_Y, z: shoreZ };
      }
      continue;
    }
    // Tall islands have a ladder at the seaward end of the pier.
    const atLadder = swimming && rise > 1;
    const pierX = atLadder ? island.x + 1.6 : clamp(from.x, pier.minX + 0.3, pier.maxX - 0.3);
    const pierZ = atLadder ? pier.maxZ : clamp(from.z, pier.minZ + 0.25, pier.maxZ - 0.25);
    const pierDistance = Math.hypot(from.x - pierX, from.z - pierZ);
    if (pierDistance < best && (swimming || pier.y - from.y <= 2.15)) {
      best = pierDistance;
      nearest = { island, x: pierX, y: pier.y, z: atLadder ? pierZ - 0.45 : pierZ };
    }
    if ((swimming && rise > 1) || (!swimming && meadow.y - from.y > 2.15)) continue;
    const dx = from.x - island.x;
    const dz = from.z - centerZ;
    const distance = Math.hypot(dx, dz) || 1;
    const safeRadius = radius - 3;
    const shoreX = island.x + dx / distance * safeRadius;
    const shoreZ = centerZ + dz / distance * safeRadius;
    const shoreDistance = Math.hypot(from.x - shoreX, from.z - shoreZ);
    // The margin from the cliff foot to the walkable meadow is part of the climb.
    const approach = swimming ? Math.max(0, shoreDistance - 2.5) : shoreDistance;
    if (approach < best) {
      best = approach;
      nearest = { island, x: shoreX, y: meadow.y, z: shoreZ };
    }
  }
  return nearest;
}

export function moveUnmooredVessel(vessel, time, dt, wave) {
  const current = 0.65 + wave * 0.26;
  const crossCurrent = Math.sin(time * 0.16 + vessel.z * 0.0017);
  vessel.x += crossCurrent * current * 0.65 * dt;
  vessel.z += current * dt;
}
