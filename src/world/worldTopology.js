// WORLD_WRAP_V1 — Centralized 60km Seamless Torus World Configuration & Coordinate Math.
// Separates canonical world coordinates (saves/ecology/chart/multiplayer) from local render coordinates.
// Dimensions 60000 x 60000 with chunkSize 125 yield an exact 480 x 480 integer chunk grid (zero remainder).

export const WORLD_SIZE = 60000;
export const HALF_WORLD = WORLD_SIZE / 2;

export const WORLD_CONFIG = Object.freeze({
  topology: "TORUS",
  // 60km x 60km seamless torus (60000 / 125 = 480 exact integer chunks per axis).
  width: WORLD_SIZE,
  height: WORLD_SIZE,
  chunkSize: 125,
  chunksX: 480,
  chunksZ: 480,
  generatorVersion: 1,
  worldConfigVersion: 1,
  maxPlayers: 4,
  enableProceduralWorldForNewSaves: true,
  enableLegacyWorldMigration: false,
  tuningStatus: "WORLD_WRAP_V1",
  originIsland: Object.freeze({ id: "harbor_0", x: 0, z: -54 }),
  regionRadii: Object.freeze({
    SUNLIGHT_SHALLOWS: 4_800,
    EMERALD_CORAL_SEA: 19_200,
    STORM_OCEAN: 24_000,
    MOON_ABYSS: Math.hypot(HALF_WORLD, HALF_WORLD),
  }),
  regionRules: Object.freeze({
    preserveFourMajorRegions: true,
    preserveRegionProgression: true,
    guaranteeStarterResources: true,
    guaranteeAllRequiredKnowledgeHabitats: true,
  }),
});

export function positiveModulo(value, period) {
  if (!Number.isFinite(value) || !Number.isFinite(period) || period <= 0) {
    throw new Error("INVALID_WORLD_COORDINATE");
  }
  return ((value % period) + period) % period;
}

export function wrapCoord(v) {
  return (((v + HALF_WORLD) % WORLD_SIZE) + WORLD_SIZE) % WORLD_SIZE - HALF_WORLD;
}

export function wrapAxis(value, period) {
  const half = period * 0.5;
  return positiveModulo(value + half, period) - half;
}

export function wrapPosition(positionOrX, outOrZ = {}, config = WORLD_CONFIG) {
  if (typeof positionOrX === "number" && typeof outOrZ === "number") {
    return { x: wrapCoord(positionOrX), z: wrapCoord(outOrZ) };
  }
  const out = outOrZ && typeof outOrZ === "object" ? outOrZ : {};
  out.x = wrapAxis(positionOrX.x, config.width);
  out.z = wrapAxis(positionOrX.z, config.height);
  return out;
}

export function wrappedDelta(from, to, period) {
  return wrapAxis(to - from, period);
}

export function worldDelta(from, to, out = {}, config = WORLD_CONFIG) {
  if (typeof from === "number" && typeof to === "number") {
    return wrapCoord(to - from);
  }
  out.x = wrappedDelta(from.x, to.x, config.width);
  out.z = wrappedDelta(from.z, to.z, config.height);
  return out;
}

export function worldDistanceSquared(a, b, config = WORLD_CONFIG) {
  const dx = wrappedDelta(a.x, b.x, config.width);
  const dz = wrappedDelta(a.z, b.z, config.height);
  return dx * dx + dz * dz;
}

export function worldDistance(a, b, config = WORLD_CONFIG) {
  return Math.sqrt(worldDistanceSquared(a, b, config));
}

export function nearestWorldPosition(origin, target, out = {}, config = WORLD_CONFIG) {
  out.x = origin.x + wrappedDelta(origin.x, target.x, config.width);
  out.z = origin.z + wrappedDelta(origin.z, target.z, config.height);
  return out;
}

export function nearestRenderImage(canonicalPosition, renderAnchor, out = {}, config = WORLD_CONFIG) {
  return nearestWorldPosition(renderAnchor, canonicalPosition, out, config);
}

/**
 * Integrates movement on the torus without resetting velocity, heading, surf combo, or jump state.
 * Accumulates real travelDistance continuously across seam crossings.
 */
export function integrateWorldMovement(entity, displacementX, displacementZ, config = WORLD_CONFIG) {
  if (!entity || !entity.position) throw new Error("INVALID_ENTITY");
  entity.position.x = wrapAxis(entity.position.x + displacementX, config.width);
  entity.position.z = wrapAxis(entity.position.z + displacementZ, config.height);
  entity.travelDistance = (entity.travelDistance || 0) + Math.hypot(displacementX, displacementZ);
  return entity;
}

export function getChunkGrid(config = WORLD_CONFIG) {
  const countX = config.width / config.chunkSize;
  const countZ = config.height / config.chunkSize;
  if (!Number.isInteger(countX) || !Number.isInteger(countZ)) {
    throw new Error("WORLD_DIMENSIONS_NOT_DIVISIBLE_BY_CHUNK_SIZE");
  }
  return { countX, countZ };
}

export function canonicalChunkIndex(index, count) {
  return positiveModulo(index, count);
}

export function worldToChunkCoords(x, z, config = WORLD_CONFIG) {
  const grid = getChunkGrid(config);
  const wx = positiveModulo(x + config.width * 0.5, config.width);
  const wz = positiveModulo(z + config.height * 0.5, config.height);
  const cx = canonicalChunkIndex(Math.floor(wx / config.chunkSize), grid.countX);
  const cz = canonicalChunkIndex(Math.floor(wz / config.chunkSize), grid.countZ);
  return { cx, cz };
}

export function chunkCenterWorld(cx, cz, config = WORLD_CONFIG) {
  const grid = getChunkGrid(config);
  const ccx = canonicalChunkIndex(cx, grid.countX);
  const ccz = canonicalChunkIndex(cz, grid.countZ);
  return {
    x: wrapAxis((ccx + 0.5) * config.chunkSize - config.width * 0.5, config.width),
    z: wrapAxis((ccz + 0.5) * config.chunkSize - config.height * 0.5, config.height),
  };
}

export function chunkKey(cx, cz, config = WORLD_CONFIG) {
  const grid = getChunkGrid(config);
  return `${canonicalChunkIndex(cx, grid.countX)}:${canonicalChunkIndex(cz, grid.countZ)}`;
}

export function parseChunkKey(key) {
  const [sx, sz] = String(key).split(":");
  return { cx: Number(sx), cz: Number(sz) };
}

export function staticEntityId(generatorVersion, cx, cz, type, localIndex) {
  return ["generated", generatorVersion, cx, cz, type, localIndex].join(":");
}
