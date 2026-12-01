// BATCH_02: PROCEDURAL_WORLD_RUNTIME_V1 — Centralized Torus World Configuration & Coordinate Math.
// Separates canonical world coordinates (saves/ecology/chart/multiplayer) from local render coordinates.
// Dimensions 12288 x 12288 with chunkSize 128 yield an exact 96 x 96 integer chunk grid (zero remainder).

export const WORLD_CONFIG = Object.freeze({
  topology: "TORUS",
  // Provisional engineering dimensions (12288 / 128 = 96 exact integer chunks per axis).
  // Final dimensions pending sailing playtest sign-off.
  width: 12_288,
  height: 12_288,
  chunkSize: 128,
  chunksX: 96,
  chunksZ: 96,
  generatorVersion: 1,
  worldConfigVersion: 1,
  maxPlayers: 4,
  enableProceduralWorldForNewSaves: true,
  enableLegacyWorldMigration: false,
  tuningStatus: "PROVISIONAL",
  originIsland: Object.freeze({ id: "harbor_0", x: 0, z: -54 }),
  regionRadii: Object.freeze({
    SUNLIGHT_SHALLOWS: 1_152,
    EMERALD_CORAL_SEA: 2_304,
    STORM_OCEAN: 3_600,
    MOON_ABYSS: 6_144,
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

export function wrapAxis(value, period) {
  const half = period * 0.5;
  return positiveModulo(value + half, period) - half;
}

export function wrapPosition(position, out = {}, config = WORLD_CONFIG) {
  out.x = wrapAxis(position.x, config.width);
  out.z = wrapAxis(position.z, config.height);
  return out;
}

export function wrappedDelta(from, to, period) {
  return wrapAxis(to - from, period);
}

export function worldDelta(from, to, out = {}, config = WORLD_CONFIG) {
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

export function nearestRenderImage(canonicalPosition, renderAnchor, out = {}, config = WORLD_CONFIG) {
  out.x = renderAnchor.x + wrappedDelta(renderAnchor.x, canonicalPosition.x, config.width);
  out.z = renderAnchor.z + wrappedDelta(renderAnchor.z, canonicalPosition.z, config.height);
  return out;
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
