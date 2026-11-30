// World-Space Shoreline & Bathymetry Local Data Mask (OCEAN_RENDERER_V4)
// - Keeps shallow water, turquoise shelves, shoreline foam & underwater caustics attached to REAL world coastlines!
// - Supports Sunlight Island V3 irregular terrain, natural safe islands, and player-built custom word islands.
// - Updates ONLY when the camera/vessel leaves the inner hysteresis zone or when a custom island is built (zero per-frame rebuild!).

import * as THREE from "three";
import { sampleSunlightTerrainHeight } from "./sunlightTerrainV2.js";

const DEFAULT_RES = 128; // Fast CPU rasterization (<4ms per cell shift), smooth bilinear GPU filtering
const DEFAULT_SIZE = 440; // 440m x 440m world coverage around snapped origin
const MAX_SHORE_DIST = 28.0;
const MAX_DEPTH_M = 24.0;
const RECENTER_THRESHOLD = 95.0;
const CELL_SNAP = 32.0;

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

    // 1. Sunlight Island (harbor_0) real terrain footprint centered around (0, -54)
    const lx = wx;
    const lz = wz + 54;
    const distSun = Math.hypot(lx, lz);
    if (distSun < 98) {
      const res = sampleSunlightTerrainHeight(lx, lz);
      if (res && res.valid && res.y > 0.05) {
        minShoreDist = 0;
      } else if (distSun > 1) {
        // Probe inward along ray toward island center to measure distance to real coastline
        const inv = 1 / distSun;
        const ux = -lx * inv;
        const uz = -lz * inv;
        let found = 28;
        for (let step = 2; step <= 26; step += 2) {
          const pr = sampleSunlightTerrainHeight(lx + ux * step, lz + uz * step);
          if (pr && pr.valid && pr.y > 0.05) {
            found = step;
            break;
          }
        }
        if (found < minShoreDist) minShoreDist = found;
      }
    }

    // 2. All other natural & custom safe islands
    for (let i = 0; i < islands.length; i++) {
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
    // Realistic coastal shelf: gentle shallow slope near beach (0..12m), steeper drop-off beyond 12m
    const t = clampedShore / MAX_SHORE_DIST;
    const depthM = minShoreDist <= 0 ? 0 : Math.min(MAX_DEPTH_M, MAX_DEPTH_M * Math.pow(t, 1.35));
    return { shoreDist: clampedShore, depthM };
  }

  /** Rebuilds the local mask ONLY on cell shift or when custom islands change. */
  updateIfNeeded(centerX, centerZ, islands = [], force = false) {
    const snappedX = Math.round(centerX / CELL_SNAP) * CELL_SNAP;
    const snappedZ = Math.round(centerZ / CELL_SNAP) * CELL_SNAP;
    const moved = Math.hypot(centerX - this.originX, centerZ - this.originZ);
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
