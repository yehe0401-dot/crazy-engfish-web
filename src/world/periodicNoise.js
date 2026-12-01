// BATCH_02: PROCEDURAL_WORLD_RUNTIME_V1 — Deterministic Periodic Gradient Noise & 7 Ecology Fields.
// Zero Math.random(), zero heavy dependencies, exact periodic continuity across E-W and N-S seams.
// Intended for chunk-generation / low-frequency ecology sampling only (never per-frame full-world calls).

import { WORLD_CONFIG, positiveModulo } from "./worldTopology.js";

export function hash32(seed, x, z, salt = 0) {
  let h = (
    (seed | 0) ^
    Math.imul(x | 0, 374761393) ^
    Math.imul(z | 0, 668265263) ^
    Math.imul(salt | 0, 1274126177)
  ) | 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

export function hash01(seed, x, z, salt = 0) {
  return hash32(seed, x, z, salt) / 4294967296;
}

const GRADIENTS = new Float32Array([
  1, 0,
  -1, 0,
  0, 1,
  0, -1,
  0.70710678, 0.70710678,
  -0.70710678, 0.70710678,
  0.70710678, -0.70710678,
  -0.70710678, -0.70710678,
]);

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function gradientDot(seed, latticeX, latticeZ, dx, dz, periodX, periodZ, salt) {
  const gx = positiveModulo(latticeX, periodX);
  const gz = positiveModulo(latticeZ, periodZ);
  const index = (hash32(seed, gx, gz, salt) & 7) * 2;
  return GRADIENTS[index] * dx + GRADIENTS[index + 1] * dz;
}

export function periodicGradientNoise(seed, x, z, cellsX, cellsZ, salt = 0, config = WORLD_CONFIG) {
  if (!Number.isInteger(cellsX) || cellsX <= 0 || !Number.isInteger(cellsZ) || cellsZ <= 0) {
    throw new Error("INVALID_PERIODIC_CELL_COUNT");
  }
  const nx = (positiveModulo(x, config.width) / config.width) * cellsX;
  const nz = (positiveModulo(z, config.height) / config.height) * cellsZ;

  const ix = Math.floor(nx);
  const iz = Math.floor(nz);
  const fx = nx - ix;
  const fz = nz - iz;

  const a = gradientDot(seed, ix, iz, fx, fz, cellsX, cellsZ, salt);
  const b = gradientDot(seed, ix + 1, iz, fx - 1, fz, cellsX, cellsZ, salt);
  const c = gradientDot(seed, ix, iz + 1, fx, fz - 1, cellsX, cellsZ, salt);
  const d = gradientDot(seed, ix + 1, iz + 1, fx - 1, fz - 1, cellsX, cellsZ, salt);

  const u = fade(fx);
  const v = fade(fz);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

export function periodicFBM(seed, x, z, baseCells, octaves, salt, config = WORLD_CONFIG) {
  let amplitude = 1;
  let frequency = baseCells;
  let total = 0;
  let normalization = 0;

  for (let i = 0; i < octaves; i++) {
    total += periodicGradientNoise(seed, x, z, frequency, frequency, salt + i * 97, config) * amplitude;
    normalization += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }

  const value = 0.5 + (0.5 * total) / normalization;
  return Math.max(0, Math.min(1, value));
}

export const ECOLOGY_FIELDS = Object.freeze({
  elevation: Object.freeze({ salt: 101, cells: 8, octaves: 3 }),
  temperature: Object.freeze({ salt: 202, cells: 4, octaves: 2 }),
  nutrients: Object.freeze({ salt: 303, cells: 16, octaves: 3 }),
  vegetation: Object.freeze({ salt: 404, cells: 20, octaves: 2 }),
  minerals: Object.freeze({ salt: 505, cells: 24, octaves: 2 }),
  mystery: Object.freeze({ salt: 606, cells: 10, octaves: 2 }),
  currentPotential: Object.freeze({ salt: 707, cells: 8, octaves: 2 }),
});

export function sampleEcologyField(seed, x, z, fieldName, config = WORLD_CONFIG) {
  const field = ECOLOGY_FIELDS[fieldName];
  if (!field) throw new Error(`UNKNOWN_ECOLOGY_FIELD:${fieldName}`);
  return periodicFBM(seed, x, z, field.cells, field.octaves, field.salt, config);
}

export function sampleEcology(seed, x, z, out = {}, config = WORLD_CONFIG) {
  out.elevation = sampleEcologyField(seed, x, z, "elevation", config);
  out.temperature = sampleEcologyField(seed, x, z, "temperature", config);
  out.nutrients = sampleEcologyField(seed, x, z, "nutrients", config);
  out.vegetation = sampleEcologyField(seed, x, z, "vegetation", config);
  out.minerals = sampleEcologyField(seed, x, z, "minerals", config);
  out.mystery = sampleEcologyField(seed, x, z, "mystery", config);
  return out;
}

/**
 * Curl-like divergence-free ocean current vector derived from periodic scalar potential.
 * Services fish-school drift & ecology distribution (does NOT replace Surf V3 physical waves).
 */
export function sampleOceanCurrent(seed, x, z, out = {}, config = WORLD_CONFIG) {
  const epsilon = 4;
  const dx = (
    sampleEcologyField(seed, x + epsilon, z, "currentPotential", config) -
    sampleEcologyField(seed, x - epsilon, z, "currentPotential", config)
  ) / (2 * epsilon);
  const dz = (
    sampleEcologyField(seed, x, z + epsilon, "currentPotential", config) -
    sampleEcologyField(seed, x, z - epsilon, "currentPotential", config)
  ) / (2 * epsilon);
  out.x = dz;
  out.z = -dx;
  return out;
}
