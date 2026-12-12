// 《疯狂捉英鱼 / Crazy EngFish》Central Continent V2 — Unified Assembly Hub (Wave 1A · Batch 1)
// Deterministic mount order for all parallel Wave 2 / Wave 3 continent subsystems:
//   1. Terrain & Mountain Stream (Wave 1A · Batch 1: continentTerrain.js)
//   2. Harbor, Sunny Beach & Staged Shipyard (Wave 2A · Batch 2: harborShipyard.js)
//   3. Mediterranean Town, Market & Rooftop Exploration (Wave 2B · Batch 3: mediterraneanTown.js)
//   4. Farmlands, Windmill, Forest Valley, Castle, Lighthouse & Skate/Rafting (Wave 2C · Batch 4: highlandsAndFun.js)
//   5. Animated Residents, Day-Night Routines & 20-Day Archipelago Expansion (Wave 3 · Batch 5: continentLivingWorld.js)
//
// Future parallel waves only create their own module file under `src/continent/` and register
// one line here (or via `registerContinentModule`), keeping git merge conflicts at zero.

import * as THREE from "three";
import {
  CENTRAL_CONTINENT_V2_ENABLED,
  CONTINENT_WORLD_ANCHOR,
  CONTINENT_DISTRICTS,
  CONTINENT_PLAYER_SPAWN,
} from "../data/centralContinentLayout.js";
import {
  buildCentralContinentTerrain,
  sampleContinentHeight,
  sampleContinentCoastSignedDist,
  sampleContinentCoastGradient,
  sampleContinentSurfaceInfo,
  sampleContinentStreamAt,
} from "./continentTerrain.js";
import { loadGLB } from "../world/assetLoader.js";
import "./harborShipyard.js";
import "./mediterraneanTown.js";
import "./highlandsAndFun.js";

/** One-line loader for Wave 1B CC0 Meshopt+WebP GLBs under `assets/hq/central_continent/`. */
export function loadContinentAsset(assetId, opts = {}) {
  const cleanId = String(assetId || "").replace(/^assets\/hq\/central_continent\//, "").replace(/\.glb$/i, "");
  return loadGLB(`./assets/hq/central_continent/${cleanId}.glb`, {
    preservePivot: true,
    ...opts,
  });
}

/** Ordered slot registry so Wave 2A/2B/2C & Wave 3 mount deterministically regardless of import order. */
export const CONTINENT_MODULE_ORDER = Object.freeze([
  "harborShipyard",
  "mediterraneanTown",
  "highlandsAndFun",
  "continentLivingWorld",
]);

// Use `var` + lazy getter so self-registering Wave 2/3 modules imported by this file
// never hit ES module Temporal Dead Zone (TDZ) during circular top-level registration!
var _registeredFactories;
function _getFactoryRegistry() {
  if (!_registeredFactories) _registeredFactories = new Map();
  return _registeredFactories;
}
var _activeContinentHub;

/** Returns the currently mounted CentralContinentHub instance (if any). */
export function getActiveContinentHub() {
  return _activeContinentHub || null;
}

/** Queries walkable deck/pier/rooftop/stair surfaces contributed by mounted Wave 2/3 modules. */
export function sampleActiveContinentWalkableSurface(worldX, worldZ, currentY = null, opts = {}) {
  return _activeContinentHub?.sampleWalkableSurface?.(worldX, worldZ, currentY, opts) || null;
}

/**
 * Registers an optional continent subsystem factory (`(context) => { group?, update?, colliders?, occluders?, walkableSurfaces?, interactables?, dispose? }`).
 * Wave 2A/2B/2C and Wave 3 call this (or add one import line inside `continentHub.js`).
 */
export function registerContinentModule(slotName, factoryFn) {
  if (!slotName || typeof factoryFn !== "function") return false;
  _getFactoryRegistry().set(slotName, factoryFn);
  return true;
}

export class CentralContinentHub {
  /**
   * @param {THREE.Object3D} parent Parent node (e.g. `harbor_0` islandGrp or scene root)
   * @param {object} [options]
   * @param {boolean} [options.parentIsHarborLocal=true] When true, meshes align to `harbor_0` local origin `(0, 0, -54)`
   * @param {string} [options.quality="high"]
   * @param {object} [options.assetManifest=null] Optional Wave 1B asset manifest hook
   */
  constructor(parent, options = {}) {
    this.parent = parent || null;
    this.options = options;
    this.parentIsHarborLocal = options.parentIsHarborLocal !== false;

    this.root = new THREE.Group();
    this.root.name = "central_continent_v2_hub";
    // When attached under harbor_0's `islandGrp` (positioned at world z = -54),
    // shift our world-aligned continent root by (-anchor.x, -anchor.y, -anchor.z)
    // so every child inside `this.root` uses exact WORLD coordinates directly!
    if (this.parentIsHarborLocal) {
      this.root.position.set(
        -CONTINENT_WORLD_ANCHOR.x,
        -CONTINENT_WORLD_ANCHOR.y,
        -CONTINENT_WORLD_ANCHOR.z
      );
    }

    this.terrain = null;
    this.modules = new Map();
    this.colliders = [];
    this.occluders = [];
    this.walkableSurfaces = [];
    this.interactables = [];
    this._mounted = false;

    if (this.parent) {
      this.parent.add(this.root);
    }
  }

  /** Shared read-only context passed to every mounted continent subsystem. */
  createContext() {
    return {
      hub: this,
      root: this.root,
      anchor: CONTINENT_WORLD_ANCHOR,
      districts: CONTINENT_DISTRICTS,
      playerSpawn: CONTINENT_PLAYER_SPAWN,
      quality: this.options.quality || "high",
      assetManifest: this.options.assetManifest || null,
      sampleHeight: sampleContinentHeight,
      sampleCoastSignedDist: sampleContinentCoastSignedDist,
      sampleCoastGradient: sampleContinentCoastGradient,
      sampleSurfaceInfo: sampleContinentSurfaceInfo,
      sampleStreamAt: sampleContinentStreamAt,
      loadAsset: loadContinentAsset,
    };
  }

  /** Mounts the core chunked/LOD terrain and all registered Wave 2/3 modules in canonical order. */
  mountAll() {
    if (this._mounted || !CENTRAL_CONTINENT_V2_ENABLED) return this;
    this._mounted = true;

    const ctx = this.createContext();

    // 1. Core 2km x 1.5km continuous chunked/LOD terrain + mountain stream
    this.terrain = buildCentralContinentTerrain(this.root, {
      quality: ctx.quality,
      initialFocus: CONTINENT_PLAYER_SPAWN,
    });

    // 2. Ordered Wave 2A -> 2B -> 2C -> Wave 3 slots (zero-conflict extension points)
    const factoryRegistry = _getFactoryRegistry();
    for (const slotName of CONTINENT_MODULE_ORDER) {
      const factory = factoryRegistry.get(slotName);
      if (typeof factory === "function") {
        this._mountSlot(slotName, factory, ctx);
      }
    }
    // Also mount any custom slots registered outside the canonical 4
    for (const [slotName, factory] of factoryRegistry.entries()) {
      if (!this.modules.has(slotName) && typeof factory === "function") {
        this._mountSlot(slotName, factory, ctx);
      }
    }

    this._rebuildRegistries();
    _activeContinentHub = this;
    return this;
  }

  _mountSlot(slotName, factory, ctx) {
    try {
      const instance = factory(ctx);
      if (!instance) return;
      if (instance.group && instance.group.parent !== this.root) {
        this.root.add(instance.group);
      }
      this.modules.set(slotName, instance);
    } catch (err) {
      console.warn(`[CentralContinentHub] Failed to mount module '${slotName}':`, err);
    }
  }

  _rebuildRegistries() {
    this.colliders = [];
    this.occluders = [];
    this.walkableSurfaces = [];
    this.interactables = [];
    if (this.terrain?.colliders?.length) this.colliders.push(...this.terrain.colliders);
    for (const mod of this.modules.values()) {
      if (Array.isArray(mod?.colliders)) this.colliders.push(...mod.colliders);
      if (Array.isArray(mod?.occluders)) this.occluders.push(...mod.occluders);
      if (Array.isArray(mod?.walkableSurfaces)) this.walkableSurfaces.push(...mod.walkableSurfaces);
      if (Array.isArray(mod?.interactables)) this.interactables.push(...mod.interactables);
    }
  }

  /**
   * Authoritative walkable top-deck sampler for piers, jetties, stairs, bridges & rooftops
   * registered by mounted Wave 2/3 modules (`walkableSurfaces`).
   */
  sampleWalkableSurface(worldX, worldZ, currentY = null, { maxStepUp = 1.45, maxStepDown = 6.5 } = {}) {
    if (!this.walkableSurfaces.length) return null;
    let best = null;
    for (let i = 0; i < this.walkableSurfaces.length; i++) {
      const s = this.walkableSurfaces[i];
      let inside = false;
      if (s.rotY) {
        const c = Math.cos(s.rotY);
        const sn = Math.sin(s.rotY);
        const rx = worldX - s.ox;
        const rz = worldZ - s.oz;
        const lx = rx * c - rz * sn;
        const lz = rx * sn + rz * c;
        inside = lx >= -s.halfW && lx <= s.halfW && lz >= -s.halfD && lz <= s.halfD;
      } else {
        inside = worldX >= s.minX && worldX <= s.maxX && worldZ >= s.minZ && worldZ <= s.maxZ;
      }
      if (!inside) continue;

      const y = typeof s.getTopY === "function" ? s.getTopY(worldX, worldZ) : s.topY;
      if (!Number.isFinite(y)) continue;
      if (typeof currentY === "number") {
        if (y > currentY + maxStepUp || y < currentY - maxStepDown) continue;
      }
      if (!best || y > best.y) {
        best = {
          valid: true,
          walkable: true,
          y,
          tier: y >= 75 ? 3 : y >= 26 ? 2 : y >= 6 ? 1 : 0,
          onRamp: s.surfaceType === "stairs" || s.surfaceType === "ramp",
          surfaceId: s.id || "continent_deck",
          surfaceType: s.surfaceType || "pier",
        };
      }
    }
    return best;
  }

  /** Finds the highest-priority enabled module interactable within range of world `(wx, wy, wz)`. */
  findNearestInteractable(wx, wy, wz, { actionableOnly = false, hubManagedOnly = true, state = null } = {}) {
    if (!this.interactables.length) return null;
    let best = null;
    let bestPrio = -Infinity;
    let bestDist = Infinity;
    for (let i = 0; i < this.interactables.length; i++) {
      const item = this.interactables[i];
      if (!item || !item.position) continue;
      if (hubManagedOnly && typeof item.onInteract !== "function" && typeof item.getPrompt !== "function") continue;
      if (actionableOnly && !item.actionable) continue;
      if (typeof item.isEnabled === "function" && !item.isEnabled(state)) continue;
      const dist = Math.hypot(wx - item.position.x, wz - item.position.z);
      const maxR = item.radius ?? 3.2;
      if (dist > maxR) continue;
      if (typeof wy === "number" && Number.isFinite(item.position.y) && Math.abs(wy - item.position.y) > 3.5) {
        continue;
      }
      const prio = Number.isFinite(item.priority) ? item.priority : 500;
      if (prio > bestPrio || (prio === bestPrio && dist < bestDist)) {
        best = item;
        bestPrio = prio;
        bestDist = dist;
      }
    }
    if (!best) return null;
    const prompt = typeof best.getPrompt === "function" ? best.getPrompt(state) : (best.prompt || "");
    return { item: best, dist: bestDist, prompt };
  }

  /** Per-frame update: drives chunk LOD streaming, animated stream water, and mounted Wave 2/3 modules. */
  update(dt, frameContext = {}) {
    if (!this._mounted) return;
    if (this.terrain?.update) {
      this.terrain.update(dt, frameContext.cameraPos || frameContext.focusPos || CONTINENT_PLAYER_SPAWN);
    }
    for (const mod of this.modules.values()) {
      if (typeof mod?.update === "function") {
        mod.update(dt, frameContext);
      }
    }
  }

  getOccluders() {
    const out = [];
    if (this.terrain?.getNearOccluders) {
      out.push(...this.terrain.getNearOccluders());
    }
    if (this.occluders.length) out.push(...this.occluders);
    return out;
  }

  getDebugSummary() {
    return {
      enabled: CENTRAL_CONTINENT_V2_ENABLED,
      mounted: this._mounted,
      districts: CONTINENT_DISTRICTS.length,
      mountedModules: Array.from(this.modules.keys()),
      terrainStats: this.terrain?.getStats?.() || null,
    };
  }

  dispose() {
    this.terrain?.dispose?.();
    for (const mod of this.modules.values()) {
      mod?.dispose?.();
    }
    this.modules.clear();
    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
    if (_activeContinentHub === this) {
      _activeContinentHub = null;
    }
    this._mounted = false;
  }
}

export function createCentralContinentHub(parent, options = {}) {
  const hub = new CentralContinentHub(parent, options);
  return hub.mountAll();
}
