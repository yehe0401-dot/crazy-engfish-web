// BATCH_03: ENGLISH_CREATION_ENGINE_V1 — 3D Creation Renderer backed by BATCH_02 SharedAssetRegistry.
// Shares base geometries & color materials across all instances (zero per-object geometry duplication,
// zero independent AnimationMixer for static creations, clean preview ghost lifecycle).

import * as THREE from "three";
import { CREATION_MODEL_REGISTRY } from "../data/creationDictionary.js";
import { SharedAssetRegistry } from "./sharedAssetRegistry.js";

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
    this.rendered = new Map(); // entityId -> { mesh, geoKey, matKey }
    this._previewEntries = [];
  }

  _acquireMesh(modelId, colorHex, isPreview = false) {
    const def = CREATION_MODEL_REGISTRY[modelId] || CREATION_MODEL_REGISTRY.apple;
    const geoKey = SharedAssetRegistry.makeKey(`creation_geo_${modelId}`, 0, "base");
    const matKey = SharedAssetRegistry.makeKey(
      `creation_mat_${isPreview ? "preview" : "solid"}`,
      0,
      String(colorHex ?? def.defaultColor)
    );

    const geo = this.assets.acquire(geoKey, () => createGeometryForModel(modelId), "geometry");
    const mat = this.assets.acquire(
      matKey,
      () => new THREE.MeshLambertMaterial({
        color: colorHex ?? def.defaultColor,
        transparent: isPreview,
        opacity: isPreview ? 0.55 : 1.0,
      }),
      "material"
    );

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !isPreview;
    mesh.receiveShadow = !isPreview;
    return { mesh, geoKey, matKey, boundsHeight: def.bounds?.height ?? 0.8 };
  }

  /** Synchronizes 3D meshes with authoritative `worldRuntime.state.entities.creations` (static default, zero mixers). */
  syncFromWorld(creationsMap = {}) {
    const aliveIds = new Set(Object.keys(creationsMap || {}));

    // Remove deleted creations cleanly & release asset refs
    for (const [id, entry] of [...this.rendered.entries()]) {
      if (!aliveIds.has(id)) {
        this.root.remove(entry.mesh);
        this.assets.release(entry.geoKey);
        this.assets.release(entry.matKey);
        this.rendered.delete(id);
      }
    }

    // Add or update active creations
    for (const [id, ent] of Object.entries(creationsMap || {})) {
      if (!ent || !ent.modelId) continue;
      const scale = ent.attributes?.scale ?? 1.0;
      const colorHex = ent.attributes?.colorHex ?? CREATION_MODEL_REGISTRY[ent.modelId]?.defaultColor ?? 0xffffff;
      let entry = this.rendered.get(id);
      if (!entry) {
        entry = this._acquireMesh(ent.modelId, colorHex, false);
        entry.mesh.name = id;
        this.root.add(entry.mesh);
        this.rendered.set(id, entry);
      }
      entry.mesh.scale.setScalar(scale);
      const yOffset = (entry.boundsHeight * scale) * 0.5;
      entry.mesh.position.set(
        ent.position?.x ?? 0,
        (ent.position?.y ?? 0) + yOffset,
        ent.position?.z ?? 0
      );
      entry.mesh.rotation.set(
        ent.rotation?.x ?? 0,
        ent.rotation?.y ?? 0,
        ent.rotation?.z ?? 0
      );
    }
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
      this.root.remove(entry.mesh);
      this.assets.release(entry.geoKey);
      this.assets.release(entry.matKey);
      this.rendered.delete(id);
    }
    this.assets.disposeIdleUnused(Date.now(), 0);
  }
}
