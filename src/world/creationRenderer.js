// BATCH_03 + BATCH_05: 3D Creation Renderer backed by BATCH_02 SharedAssetRegistry.
// Shares base geometries & color/glow materials across all instances (zero per-object geometry duplication,
// zero independent AnimationMixer for static creations, observation-driven behavior gating).

import * as THREE from "three";
import { CREATION_MODEL_REGISTRY } from "../data/creationDictionary.js";
import { SharedAssetRegistry } from "./sharedAssetRegistry.js";
import {
  BEHAVIOR_MODES,
  shouldRenderBehavior,
  sampleDancePose,
  sampleFlightPose,
} from "../systems/creationBehavior.js";

const _poseBuf = { offsetX: 0, offsetY: 0, offsetZ: 0, rotationX: 0, rotationZ: 0 };

function createGeometryForModel(modelId) {
  switch (modelId) {
    case "apple":
    case "ball":
      return new THREE.SphereGeometry(0.28, 12, 10);
    case "cat":
    case "dog":
    case "seabird":
      return new THREE.BoxGeometry(0.68, 0.72, 0.84);
    case "tree":
      return new THREE.ConeGeometry(1.15, 3.6, 8);
    case "flower":
    case "sunflower":
      return new THREE.CylinderGeometry(0.32, 0.08, 0.85, 8);
    case "house":
      return new THREE.BoxGeometry(4.0, 3.0, 3.8);
    case "table":
      return new THREE.BoxGeometry(1.8, 0.9, 1.2);
    case "chair":
      return new THREE.BoxGeometry(0.7, 0.95, 0.7);
    case "rock":
      return new THREE.DodecahedronGeometry(0.85, 0);
    case "fish":
      return new THREE.ConeGeometry(0.24, 0.78, 8);
    case "rod":
    case "fishing_rod":
      return new THREE.CylinderGeometry(0.03, 0.05, 2.2, 6);
    case "boat":
    case "surfboard":
      return new THREE.BoxGeometry(1.2, 0.32, 2.6);
    case "cloud":
      return new THREE.SphereGeometry(0.95, 10, 8);
    case "garden":
    case "pond":
      return new THREE.CylinderGeometry(1.65, 1.75, 0.32, 14);
    case "bridge":
      return new THREE.BoxGeometry(2.4, 0.45, 5.0);
    case "hat":
      return new THREE.ConeGeometry(0.38, 0.42, 10);
    case "lighthouse":
      return new THREE.CylinderGeometry(0.85, 1.4, 8.2, 10);
    default:
      return new THREE.BoxGeometry(0.9, 0.9, 0.9);
  }
}

export class CreationRenderer {
  constructor(scene, assetRegistry = null) {
    this.scene = scene;
    this.assets = assetRegistry || new SharedAssetRegistry();
    this.root = new THREE.Group();
    this.root.name = "english_creations_root";
    this.previewGroup = new THREE.Group();
    this.previewGroup.name = "english_creation_preview";
    if (scene) {
      scene.add(this.root);
      scene.add(this.previewGroup);
    }
    this.rendered = new Map(); // entityId -> { mesh, geoKey, matKey, glowMatKey, isGlowing, basePos, baseRot, baseScale, colorHex, boundsHeight }
    this._previewEntries = [];
    this.lastBehaviorStats = { activeAnimationCount: 0, skippedStaticCount: 0, skippedUnobservedCount: 0 };
  }

  _acquireMesh(modelId, colorHex, isPreview = false) {
    const def = CREATION_MODEL_REGISTRY[modelId] || CREATION_MODEL_REGISTRY.apple;
    const resolvedHex = colorHex ?? def.defaultColor;
    const geoKey = SharedAssetRegistry.makeKey(`creation_geo_${modelId}`, 0, "base");
    const matKey = SharedAssetRegistry.makeKey(
      `creation_mat_${isPreview ? "preview" : "solid"}`,
      0,
      String(resolvedHex)
    );

    const geo = this.assets.acquire(geoKey, () => createGeometryForModel(modelId), "geometry");
    const mat = this.assets.acquire(
      matKey,
      () => new THREE.MeshLambertMaterial({
        color: resolvedHex,
        transparent: isPreview,
        opacity: isPreview ? 0.55 : 1.0,
      }),
      "material"
    );

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !isPreview;
    mesh.receiveShadow = !isPreview;
    return {
      mesh,
      geoKey,
      matKey,
      glowMatKey: null,
      isGlowing: false,
      colorHex: resolvedHex,
      boundsHeight: def.bounds?.height ?? 0.8,
      basePos: { x: 0, y: 0, z: 0 },
      baseRot: { x: 0, y: 0, z: 0 },
      baseScale: 1.0,
    };
  }

  _setGlowState(entry, active) {
    if (entry.isGlowing === active) return;
    if (active) {
      const glowKey = SharedAssetRegistry.makeKey("creation_mat_glow", 0, String(entry.colorHex));
      const glowMat = this.assets.acquire(
        glowKey,
        () => new THREE.MeshLambertMaterial({
          color: entry.colorHex,
          emissive: new THREE.Color(entry.colorHex),
          emissiveIntensity: 0.72,
        }),
        "material"
      );
      entry.glowMatKey = glowKey;
      entry.mesh.material = glowMat;
      entry.isGlowing = true;
    } else {
      const baseMat = this.assets.acquire(
        entry.matKey,
        () => new THREE.MeshLambertMaterial({ color: entry.colorHex }),
        "material"
      );
      this.assets.release(entry.matKey); // keep refcount balanced
      entry.mesh.material = baseMat;
      if (entry.glowMatKey) {
        this.assets.release(entry.glowMatKey);
        entry.glowMatKey = null;
      }
      entry.isGlowing = false;
    }
  }

  /** Synchronizes 3D meshes with authoritative `worldRuntime.state.entities.creations`. */
  syncFromWorld(creationsMap = {}) {
    const visibleIds = new Set();
    for (const [id, ent] of Object.entries(creationsMap || {})) {
      if (!ent || !ent.modelId) continue;
      const cState = ent.custody?.custodyState || ent.custody?.state || "PLACED";
      if (cState === "HELD_BY_RESIDENT" || cState === "CONSUMED") continue;
      visibleIds.add(id);
    }

    // Remove deleted, held-by-resident, or consumed creations cleanly & release asset refs
    for (const [id, entry] of [...this.rendered.entries()]) {
      if (!visibleIds.has(id)) {
        if (entry.glowMatKey) this.assets.release(entry.glowMatKey);
        this.root.remove(entry.mesh);
        this.assets.release(entry.geoKey);
        this.assets.release(entry.matKey);
        this.rendered.delete(id);
      }
    }

    // Add or update active placed creations
    for (const id of visibleIds) {
      const ent = creationsMap[id];
      const scale = ent.attributes?.scale ?? 1.0;
      const colorHex = ent.attributes?.colorHex ?? CREATION_MODEL_REGISTRY[ent.modelId]?.defaultColor ?? 0xffffff;
      let entry = this.rendered.get(id);
      if (!entry) {
        entry = this._acquireMesh(ent.modelId, colorHex, false);
        entry.mesh.name = id;
        this.root.add(entry.mesh);
        this.rendered.set(id, entry);
      }
      const yOffset = (entry.boundsHeight * scale) * 0.5;
      entry.baseScale = scale;
      entry.basePos.x = ent.position?.x ?? 0;
      entry.basePos.y = (ent.position?.y ?? 0) + yOffset;
      entry.basePos.z = ent.position?.z ?? 0;
      entry.baseRot.x = ent.rotation?.x ?? 0;
      entry.baseRot.y = ent.rotation?.y ?? 0;
      entry.baseRot.z = ent.rotation?.z ?? 0;

      entry.mesh.scale.setScalar(scale);
      entry.mesh.position.set(entry.basePos.x, entry.basePos.y, entry.basePos.z);
      entry.mesh.rotation.set(entry.baseRot.x, entry.baseRot.y, entry.baseRot.z);
    }
  }

  /**
   * Observation-driven behavior runtime tick (BATCH_05).
   * - Static creations incur zero animation work.
   * - Unobserved / DATA_ONLY creations do not animate while retaining logical state.
   */
  updateBehaviors(creationsMap = {}, { now = Date.now(), worldContext = {}, isObservedFn = null } = {}) {
    let activeAnimationCount = 0;
    let skippedStaticCount = 0;
    let skippedUnobservedCount = 0;

    for (const [id, entry] of this.rendered.entries()) {
      const ent = creationsMap?.[id];
      if (!ent) continue;

      const list = ent.behavior?.moduleId
        ? [ent.behavior]
        : (Array.isArray(ent.behaviors) && ent.behaviors.length > 0 ? ent.behaviors : []);

      if (list.length === 0) {
        skippedStaticCount += 1;
        continue;
      }

      const isObserved = typeof isObservedFn === "function" ? Boolean(isObservedFn(ent)) : true;
      let anyMotionActive = false;
      let anyGlowActive = false;

      for (const beh of list) {
        if (!beh || !beh.moduleId || beh.mode === BEHAVIOR_MODES.STATIC) {
          skippedStaticCount += 1;
          continue;
        }
        if (!isObserved) {
          skippedUnobservedCount += 1;
          continue;
        }
        const shouldRun = shouldRenderBehavior(ent, beh, { hasLocalObserver: isObserved, visualResourceReady: true, worldContext, worldTime: now });
        if (!shouldRun) {
          if (beh.mode === BEHAVIOR_MODES.INTERACTION && beh.isActive && beh.activeUntil && now >= beh.activeUntil) {
            beh.isActive = false;
          }
          continue;
        }

        activeAnimationCount += 1;
        const elapsed = Math.max(0, (now - (beh.activeSince || beh.startedAt || ent.createdAt || now)) / 1000);

        if (beh.moduleId === "DANCE") {
          anyMotionActive = true;
          sampleDancePose(elapsed, _poseBuf);
          entry.mesh.position.set(entry.basePos.x + _poseBuf.offsetX, entry.basePos.y + _poseBuf.offsetY, entry.basePos.z + _poseBuf.offsetZ);
          entry.mesh.rotation.set(entry.baseRot.x + _poseBuf.rotationX, entry.baseRot.y, entry.baseRot.z + _poseBuf.rotationZ);
        } else if (beh.moduleId === "FLY") {
          anyMotionActive = true;
          const startT = beh.activeSince || beh.startedAt;
          const dur = beh.activeUntil && startT ? Math.max(0.5, (beh.activeUntil - startT) / 1000) : 5.0;
          sampleFlightPose(elapsed, dur, 0.85, 1.65, _poseBuf);
          entry.mesh.position.set(
            entry.basePos.x + _poseBuf.offsetX,
            entry.basePos.y + _poseBuf.offsetY,
            entry.basePos.z + _poseBuf.offsetZ
          );
          entry.mesh.rotation.set(entry.baseRot.x + _poseBuf.rotationX, entry.baseRot.y, entry.baseRot.z + _poseBuf.rotationZ);
        } else if (beh.moduleId === "GLOW") {
          anyGlowActive = true;
        }
      }

      if (!anyMotionActive) {
        entry.mesh.position.set(entry.basePos.x, entry.basePos.y, entry.basePos.z);
        entry.mesh.rotation.set(entry.baseRot.x, entry.baseRot.y, entry.baseRot.z);
        entry.mesh.scale.setScalar(entry.baseScale);
      }
      this._setGlowState(entry, anyGlowActive);
    }

    this.lastBehaviorStats = { activeAnimationCount, skippedStaticCount, skippedUnobservedCount };
    return this.lastBehaviorStats;
  }

  showPreview(plannedEntities = []) {
    this.clearPreview();
    for (const item of plannedEntities || []) {
      if (!item?.modelId) continue;
      const scale = item.attributes?.scale ?? 1.0;
      const entry = this._acquireMesh(item.modelId, item.attributes?.colorHex, true);
      entry.mesh.scale.setScalar(scale);
      const yOffset = (entry.boundsHeight * scale) * 0.5;
      entry.mesh.position.set(
        item.position?.x ?? 0,
        (item.position?.y ?? 0) + yOffset,
        item.position?.z ?? 0
      );
      this.previewGroup.add(entry.mesh);
      this._previewEntries.push(entry);
    }
  }

  clearPreview() {
    for (const entry of this._previewEntries) {
      this.previewGroup.remove(entry.mesh);
      this.assets.release(entry.geoKey);
      this.assets.release(entry.matKey);
      this.assets.disposeUnused(entry.matKey);
    }
    this._previewEntries.length = 0;
  }

  disposeAll() {
    this.clearPreview();
    for (const [id, entry] of [...this.rendered.entries()]) {
      if (entry.glowMatKey) this.assets.release(entry.glowMatKey);
      this.root.remove(entry.mesh);
      this.assets.release(entry.geoKey);
      this.assets.release(entry.matKey);
      this.rendered.delete(id);
    }
    this.assets.disposeIdleUnused(Date.now(), 0);
  }
}
