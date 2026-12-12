// World-Space Shoreline & Bathymetry Local Data Mask (OCEAN_RENDERER_V4)
// - Keeps shallow water, turquoise shelves, shoreline foam & underwater caustics attached to REAL world coastlines!
// - Supports Sunlight Island V3 irregular terrain, natural safe islands, and player-built custom word islands.
// - Updates ONLY when the camera/vessel leaves the inner hysteresis zone or when a custom island is built (zero per-frame rebuild!).

import * as THREE from "three";
import { sampleSunlightCoastSignedDist, CENTRAL_CONTINENT_DEV_FOCUS } from "./sunlightTerrainV2.js";
import { CENTRAL_CONTINENT_V2_ENABLED, CONTINENT_BOUNDS } from "../data/centralContinentLayout.js";
import { sampleContinentCoastSignedDist, evaluateContinentTerrain } from "../continent/continentTerrain.js";

const DEFAULT_RES = 256; // Covers the entire 2km x 1.5km continent smoothly with zero box edge at any altitude!
const DEFAULT_SIZE = 2400; // Full continent + offshore coastal shelf coverage (baked once on continent, zero per-frame cost)
const MAX_SHORE_DIST = 28.0;
const MAX_DEPTH_M = 24.0;
const RECENTER_THRESHOLD = 320.0;
const CELL_SNAP = 64.0;

export class ShorelineMaskManager {
  constructor(resolution = DEFAULT_RES, coverageMeters = DEFAULT_SIZE) {
    this.resolution = resolution;
    this.size = coverageMeters;
    this.originX = 0;
    this.originZ = -54;
    this.initialized = false;
    this.lastIslandCount = -1;
    this.data = new Uint8Array(resolution * resolution * 4);
    this.texture = new THREE.DataTexture(
      this.data,
      resolution,
      resolution,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.generateMipmaps = false;
    this.texture.needsUpdate = true;
  }

  /** Evaluates signed distance to nearest island shoreline and approximate seabed depth at world (wx, wz). */
  sampleWorldDepth(wx, wz, islands = []) {
    let minShoreDist = 999;
    let continentDepthM = null;

    // 1. Central Continent V2 (2km x 1.5km) or legacy Sunlight Island exact signed coastal distance
    if (CENTRAL_CONTINENT_V2_ENABLED) {
      if (
        wx >= CONTINENT_BOUNDS.minX - 180 &&
        wx <= CONTINENT_BOUNDS.maxX + 180 &&
        wz >= CONTINENT_BOUNDS.minZ - 180 &&
        wz <= CONTINENT_BOUNDS.maxZ + 180
      ) {
        const coastSD = sampleContinentCoastSignedDist(wx, wz);
        if (coastSD <= 0) {
          minShoreDist = 0;
          continentDepthM = 0;
        } else {
          minShoreDist = coastSD;
          if (coastSD < 150) {
            const ev = evaluateContinentTerrain(wx, wz);
            continentDepthM = Math.max(0, Math.min(MAX_DEPTH_M, -ev.y));
          }
        }
      }
    } else {
      const lx = wx;
      const lz = wz + 54;
      const distSun = Math.hypot(lx, lz);
      if (distSun < 115) {
        const coastSD = sampleSunlightCoastSignedDist(lx, lz);
        if (coastSD <= 0) {
          minShoreDist = 0;
        } else if (coastSD < minShoreDist) {
          minShoreDist = coastSD;
        }
      }
    }

    // 2. All other natural & custom safe islands
    for (let i = 0; i < islands.length; i++) {
      if (CENTRAL_CONTINENT_DEV_FOCUS) break;
      const isl = islands[i];
      if (!isl || isl.id === "harbor_0") continue;
      const cx = isl.x;
      const cz = isl.z + (isl.islandOffsetZ ?? -25);
      const r = isl.landRadius ?? Math.max(18, (isl.radius || 55) * 0.42);
      const d = Math.hypot(wx - cx, wz - cz) - r;
      if (d <= 0) {
        minShoreDist = 0;
        break;
      }
      if (d < minShoreDist) minShoreDist = d;
    }

    const clampedShore = Math.max(0, Math.min(MAX_SHORE_DIST, minShoreDist));
    // Use real sculpted bathymetry when near Central Continent V2 (wide turquoise beach shelf vs deep harbor!)
    let depthM;
    if (continentDepthM !== null && (CENTRAL_CONTINENT_DEV_FOCUS || minShoreDist < 90)) {
      depthM = continentDepthM;
    } else {
      const t = clampedShore / MAX_SHORE_DIST;
      depthM = minShoreDist <= 0 ? 0 : Math.min(MAX_DEPTH_M, MAX_DEPTH_M * Math.pow(t, 1.35));
    }
    return { shoreDist: clampedShore, depthM };
  }

  /** Rebuilds the local mask ONLY on cell shift or when custom islands change. */
  updateIfNeeded(centerX, centerZ, islands = [], force = false) {
    // When on or near the 2km Central Continent V2, lock the 2400m shoreline mask onto the continent center
    // so every single bay, beach, harbor & cliff across the entire 2km landmass renders with zero box edges!
    const nearContinent =
      CENTRAL_CONTINENT_V2_ENABLED &&
      Math.hypot(centerX - CONTINENT_BOUNDS.centerX, centerZ - CONTINENT_BOUNDS.centerZ) < 1250;
    const targetX = nearContinent ? CONTINENT_BOUNDS.centerX : centerX;
    const targetZ = nearContinent ? CONTINENT_BOUNDS.centerZ : centerZ;
    const snappedX = nearContinent ? targetX : Math.round(targetX / CELL_SNAP) * CELL_SNAP;
    const snappedZ = nearContinent ? targetZ : Math.round(targetZ / CELL_SNAP) * CELL_SNAP;
    const moved = Math.hypot(targetX - this.originX, targetZ - this.originZ);
    const islandCount = Array.isArray(islands) ? islands.length : 0;

    if (
      this.initialized &&
      !force &&
      moved < RECENTER_THRESHOLD &&
      islandCount === this.lastIslandCount
    ) {
      return false;
    }

    this.originX = snappedX;
    this.originZ = snappedZ;
    this.initialized = true;
    this.lastIslandCount = islandCount;

    const res = this.resolution;
    const half = this.size * 0.5;
    const step = this.size / res;
    const data = this.data;

    // Pre-filter islands within coverage + margin for fast O(1) rasterization
    const localIslands = [];
    for (let i = 0; i < islandCount; i++) {
      const isl = islands[i];
      if (!isl) continue;
      if (Math.hypot(isl.x - this.originX, isl.z - this.originZ) <= half + 140) {
        localIslands.push(isl);
      }
    }

    let ptr = 0;
    for (let j = 0; j < res; j++) {
      const wz = this.originZ - half + (j + 0.5) * step;
      for (let i = 0; i < res; i++) {
        const wx = this.originX - half + (i + 0.5) * step;
        const { shoreDist, depthM } = this.sampleWorldDepth(wx, wz, localIslands);
        data[ptr++] = Math.round((shoreDist / MAX_SHORE_DIST) * 255);
        data[ptr++] = Math.round((depthM / MAX_DEPTH_M) * 255);
        data[ptr++] = 255;
        data[ptr++] = 255;
      }
    }

    this.texture.needsUpdate = true;
    return true;
  }

  dispose() {
    this.texture?.dispose();
  }
}
