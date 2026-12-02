// BATCH_03 + BATCH_05 + P0_QUALITY_FOUNDATION_V1 (PERFECT_03 / RISK-009):
// Formal Stylized Multi-Part Creation Prefab Renderer backed by SharedAssetRegistry.
// - Replaces all 23 placeholder single-primitive geometries with recognizable multi-part stylized prefabs.
// - Every part geometry & material is reference-counted and shared via SharedAssetRegistry (zero per-instance geometry leaks).
// - Zero independent AnimationMixers for static creations; observation-driven behavior gating preserved.

import * as THREE from "three";
import { getProceduralAssetSpec } from "./creationAssetFactory.js";
import { V2_NOUN_BINDINGS } from "../data/wordLibrary1000.js";
import { sampleV2BehaviorPose } from "../systems/creationBehavior.js";
import { CREATION_MODEL_REGISTRY } from "../data/creationDictionary.js";
import { SharedAssetRegistry } from "./sharedAssetRegistry.js";
import { nearestWorldPosition } from "./worldTopology.js";
import {
  BEHAVIOR_MODES,
  shouldRenderBehavior,
  sampleDancePose,
  sampleFlightPose,
} from "../systems/creationBehavior.js";

const _poseBuf = { offsetX: 0, offsetY: 0, offsetZ: 0, rotationX: 0, rotationZ: 0 };

/**
 * Shared low-poly stylized part geometry factory (cached via SharedAssetRegistry).
 */
function buildPartGeometry(partType, dims = []) {
  switch (partType) {
    case "box":
      return new THREE.BoxGeometry(dims[0] ?? 1, dims[1] ?? 1, dims[2] ?? 1);
    case "sphere":
      return new THREE.SphereGeometry(dims[0] ?? 0.5, dims[1] ?? 12, dims[2] ?? 10);
    case "cylinder":
      return new THREE.CylinderGeometry(dims[0] ?? 0.3, dims[1] ?? 0.3, dims[2] ?? 1, dims[3] ?? 10);
    case "cone":
      return new THREE.ConeGeometry(dims[0] ?? 0.5, dims[1] ?? 1, dims[2] ?? 8);
    case "dodeca":
      return new THREE.DodecahedronGeometry(dims[0] ?? 0.5, dims[1] ?? 0);
    case "torus":
      return new THREE.TorusGeometry(dims[0] ?? 0.35, dims[1] ?? 0.08, 8, 16);
    case "capsule":
      return new THREE.CapsuleGeometry(dims[0] ?? 0.14, dims[1] ?? 0.25, 4, 8);
    default:
      return new THREE.BoxGeometry(0.5, 0.5, 0.5);
  }
}

/**
 * Returns the stylized multi-part prefab specification for all 23 registered creation models.
 * Coordinates are authored with base Y = 0 (resting cleanly on ground or table top!).
 * `tint: "primary"` uses the creation's resolved English colorHex; hex numbers use unified palette accents.
 */
export function getStylizedPrefabSpec(modelId) {
  switch (modelId) {
    case "apple":
      return [
        { k: "body", g: "sphere", d: [0.24, 12, 10], p: [0, 0.22, 0], s: [1.05, 0.92, 1.05], tint: "primary" },
        { k: "stem", g: "cylinder", d: [0.022, 0.028, 0.14, 6], p: [0, 0.46, 0], r: [0, 0, -0.18], tint: 0x6b4226 },
        { k: "leaf", g: "sphere", d: [0.09, 8, 6], p: [0.08, 0.47, 0], s: [1.4, 0.35, 0.7], r: [0, 0, 0.35], tint: 0x4caf50 },
      ];
    case "ball":
      return [
        { k: "core", g: "sphere", d: [0.28, 14, 10], p: [0, 0.28, 0], tint: "primary" },
        { k: "band", g: "torus", d: [0.275, 0.032], p: [0, 0.28, 0], r: [Math.PI / 2, 0, 0], tint: 0xfff8e7 },
        { k: "cap", g: "sphere", d: [0.09, 8, 6], p: [0, 0.54, 0], s: [1, 0.35, 1], tint: 0xffd54f },
      ];
    case "cat":
      return [
        { k: "body", g: "sphere", d: [0.28, 12, 10], p: [0, 0.34, 0], s: [0.92, 0.9, 1.32], tint: "primary" },
        { k: "head", g: "sphere", d: [0.23, 12, 10], p: [0, 0.58, -0.26], tint: "primary" },
        { k: "earL", g: "cone", d: [0.075, 0.16, 6], p: [-0.12, 0.78, -0.24], r: [0, 0, 0.22], tint: "primary" },
        { k: "earR", g: "cone", d: [0.075, 0.16, 6], p: [0.12, 0.78, -0.24], r: [0, 0, -0.22], tint: "primary" },
        { k: "muzzle", g: "sphere", d: [0.09, 8, 6], p: [0, 0.53, -0.45], s: [1.2, 0.75, 0.8], tint: 0xfff5e4 },
        { k: "tail", g: "capsule", d: [0.045, 0.32], p: [0, 0.48, 0.36], r: [0.65, 0, 0], tint: "primary" },
        { k: "pawFL", g: "cylinder", d: [0.055, 0.055, 0.22, 6], p: [-0.13, 0.11, -0.16], tint: 0xfff5e4 },
        { k: "pawFR", g: "cylinder", d: [0.055, 0.055, 0.22, 6], p: [0.13, 0.11, -0.16], tint: 0xfff5e4 },
        { k: "pawBL", g: "cylinder", d: [0.055, 0.055, 0.22, 6], p: [-0.13, 0.11, 0.18], tint: 0xfff5e4 },
        { k: "pawBR", g: "cylinder", d: [0.055, 0.055, 0.22, 6], p: [0.13, 0.11, 0.18], tint: 0xfff5e4 },
      ];
    case "dog":
      return [
        { k: "body", g: "sphere", d: [0.3, 12, 10], p: [0, 0.36, 0], s: [0.95, 0.9, 1.38], tint: "primary" },
        { k: "head", g: "sphere", d: [0.24, 12, 10], p: [0, 0.6, -0.28], tint: "primary" },
        { k: "snout", g: "box", d: [0.18, 0.13, 0.2], p: [0, 0.54, -0.48], tint: 0xfff2dc },
        { k: "earL", g: "capsule", d: [0.06, 0.16], p: [-0.21, 0.56, -0.24], r: [0, 0, 0.28], tint: 0x6e472b },
        { k: "earR", g: "capsule", d: [0.06, 0.16], p: [0.21, 0.56, -0.24], r: [0, 0, -0.28], tint: 0x6e472b },
        { k: "tail", g: "capsule", d: [0.05, 0.24], p: [0, 0.5, 0.38], r: [-0.75, 0, 0], tint: 0xfff2dc },
        { k: "legFL", g: "cylinder", d: [0.06, 0.055, 0.24, 6], p: [-0.14, 0.12, -0.18], tint: "primary" },
        { k: "legFR", g: "cylinder", d: [0.06, 0.055, 0.24, 6], p: [0.14, 0.12, -0.18], tint: "primary" },
        { k: "legBL", g: "cylinder", d: [0.06, 0.055, 0.24, 6], p: [-0.14, 0.12, 0.2], tint: "primary" },
        { k: "legBR", g: "cylinder", d: [0.06, 0.055, 0.24, 6], p: [0.14, 0.12, 0.2], tint: "primary" },
      ];
    case "seabird":
      return [
        { k: "body", g: "sphere", d: [0.2, 10, 8], p: [0, 0.18, 0], s: [0.85, 0.8, 1.5], tint: "primary" },
        { k: "head", g: "sphere", d: [0.13, 10, 8], p: [0, 0.31, -0.24], tint: "primary" },
        { k: "beak", g: "cone", d: [0.045, 0.18, 6], p: [0, 0.3, -0.4], r: [-Math.PI / 2, 0, 0], tint: 0xffa726 },
        { k: "wingL", g: "box", d: [0.58, 0.04, 0.22], p: [-0.36, 0.22, -0.02], r: [0, 0.12, 0.18], tint: 0xdbeafe },
        { k: "wingR", g: "box", d: [0.58, 0.04, 0.22], p: [0.36, 0.22, -0.02], r: [0, -0.12, -0.18], tint: 0xdbeafe },
        { k: "tail", g: "box", d: [0.22, 0.04, 0.2], p: [0, 0.2, 0.32], tint: 0x334155 },
      ];
    case "tree":
      return [
        { k: "trunk", g: "cylinder", d: [0.18, 0.28, 1.55, 8], p: [0, 0.775, 0], tint: 0x7c4f2b },
        { k: "canopy1", g: "cone", d: [1.18, 1.45, 9], p: [0, 1.95, 0], tint: "primary" },
        { k: "canopy2", g: "cone", d: [0.92, 1.25, 9], p: [0, 2.7, 0], tint: "primary" },
        { k: "canopy3", g: "cone", d: [0.62, 0.95, 9], p: [0, 3.3, 0], tint: 0x66bb6a },
      ];
    case "flower":
    case "sunflower":
      return [
        { k: "stem", g: "cylinder", d: [0.04, 0.055, 0.56, 6], p: [0, 0.28, 0], tint: 0x388e3c },
        { k: "leafL", g: "sphere", d: [0.11, 8, 6], p: [-0.11, 0.26, 0], s: [1.5, 0.35, 0.7], r: [0, 0, -0.45], tint: 0x4caf50 },
        { k: "leafR", g: "sphere", d: [0.11, 8, 6], p: [0.11, 0.32, 0], s: [1.5, 0.35, 0.7], r: [0, 0, 0.45], tint: 0x4caf50 },
        { k: "petals", g: "torus", d: [0.18, 0.075], p: [0, 0.62, 0], r: [Math.PI / 2, 0, 0], tint: "primary" },
        { k: "center", g: "sphere", d: [0.13, 10, 8], p: [0, 0.64, 0], s: [1, 0.55, 1], tint: modelId === "sunflower" ? 0x5d4037 : 0xffd54f },
      ];
    case "house":
      // Enterable stylized cottage silhouette with real doorway opening (no solid box blocking front!)
      return [
        { k: "foundation", g: "box", d: [4.2, 0.24, 4.0], p: [0, 0.12, 0], tint: 0xcbd5e1 },
        { k: "wallBack", g: "box", d: [3.8, 2.2, 0.24], p: [0, 1.34, -1.78], tint: 0xfff8eb },
        { k: "wallLeft", g: "box", d: [0.24, 2.2, 3.6], p: [-1.78, 1.34, 0], tint: 0xfff8eb },
        { k: "wallRight", g: "box", d: [0.24, 2.2, 3.6], p: [1.78, 1.34, 0], tint: 0xfff8eb },
        { k: "frontL", g: "box", d: [1.2, 2.2, 0.24], p: [-1.3, 1.34, 1.78], tint: 0xfff8eb },
        { k: "frontR", g: "box", d: [1.2, 2.2, 0.24], p: [1.3, 1.34, 1.78], tint: 0xfff8eb },
        { k: "doorHeader", g: "box", d: [1.4, 0.45, 0.28], p: [0, 2.22, 1.78], tint: 0x8d6e63 },
        { k: "roof", g: "cone", d: [3.25, 1.45, 4], p: [0, 3.16, 0], r: [0, Math.PI / 4, 0], tint: "primary" },
        { k: "chimney", g: "box", d: [0.46, 0.9, 0.46], p: [1.1, 3.35, -0.7], tint: 0xb45309 },
      ];
    case "table":
      return [
        { k: "top", g: "box", d: [1.8, 0.14, 1.2], p: [0, 0.83, 0], tint: "primary" },
        { k: "leg1", g: "cylinder", d: [0.065, 0.065, 0.76, 8], p: [-0.76, 0.38, -0.46], tint: 0x6d4c41 },
        { k: "leg2", g: "cylinder", d: [0.065, 0.065, 0.76, 8], p: [0.76, 0.38, -0.46], tint: 0x6d4c41 },
        { k: "leg3", g: "cylinder", d: [0.065, 0.065, 0.76, 8], p: [-0.76, 0.38, 0.46], tint: 0x6d4c41 },
        { k: "leg4", g: "cylinder", d: [0.065, 0.065, 0.76, 8], p: [0.76, 0.38, 0.46], tint: 0x6d4c41 },
      ];
    case "chair":
      return [
        { k: "seat", g: "box", d: [0.68, 0.1, 0.66], p: [0, 0.48, 0], tint: "primary" },
        { k: "back", g: "box", d: [0.66, 0.52, 0.1], p: [0, 0.78, -0.28], tint: "primary" },
        { k: "leg1", g: "cylinder", d: [0.045, 0.045, 0.46, 6], p: [-0.26, 0.23, -0.25], tint: 0x6d4c41 },
        { k: "leg2", g: "cylinder", d: [0.045, 0.045, 0.46, 6], p: [0.26, 0.23, -0.25], tint: 0x6d4c41 },
        { k: "leg3", g: "cylinder", d: [0.045, 0.045, 0.46, 6], p: [-0.26, 0.23, 0.25], tint: 0x6d4c41 },
        { k: "leg4", g: "cylinder", d: [0.045, 0.045, 0.46, 6], p: [0.26, 0.23, 0.25], tint: 0x6d4c41 },
      ];
    case "rock":
      return [
        { k: "main", g: "dodeca", d: [0.78, 0], p: [0, 0.62, 0], s: [1.15, 0.82, 1.0], tint: "primary" },
        { k: "side", g: "dodeca", d: [0.46, 0], p: [0.58, 0.32, 0.32], s: [1.0, 0.75, 0.9], tint: 0x94a3b8 },
      ];
    case "fish":
      return [
        { k: "body", g: "sphere", d: [0.22, 10, 8], p: [0, 0.24, 0], s: [0.65, 0.85, 1.75], tint: "primary" },
        { k: "tail", g: "cone", d: [0.18, 0.28, 4], p: [0, 0.24, 0.44], r: [Math.PI / 2, 0, 0], s: [0.35, 1, 1], tint: 0xffd54f },
        { k: "dorsal", g: "cone", d: [0.1, 0.2, 4], p: [0, 0.43, 0.02], r: [-0.35, 0, 0], s: [0.3, 1, 1], tint: 0xffd54f },
      ];
    case "rod":
    case "fishing_rod":
      return [
        { k: "grip", g: "cylinder", d: [0.045, 0.05, 0.36, 8], p: [0, 0.18, 0], tint: 0x5d4037 },
        { k: "shaft", g: "cylinder", d: [0.016, 0.036, 1.85, 6], p: [0, 1.25, 0], tint: "primary" },
        { k: "reel", g: "cylinder", d: [0.075, 0.075, 0.08, 8], p: [0.07, 0.38, 0], r: [0, 0, Math.PI / 2], tint: 0xcbd5e1 },
      ];
    case "boat":
      return [
        { k: "hull", g: "box", d: [1.3, 0.42, 2.5], p: [0, 0.21, 0], tint: "primary" },
        { k: "bow", g: "box", d: [0.92, 0.38, 0.72], p: [0, 0.21, -1.52], r: [0, Math.PI / 4, 0], tint: "primary" },
        { k: "bench", g: "box", d: [1.14, 0.08, 0.36], p: [0, 0.42, 0.15], tint: 0xd7a86e },
        { k: "mast", g: "cylinder", d: [0.045, 0.055, 1.65, 6], p: [0, 1.12, -0.35], tint: 0x8d6e63 },
        { k: "sail", g: "box", d: [0.06, 1.15, 0.95], p: [0.08, 1.25, 0.12], tint: 0xfff8e7 },
      ];
    case "surfboard":
      return [
        { k: "deck", g: "box", d: [0.76, 0.1, 2.35], p: [0, 0.12, 0], tint: "primary" },
        { k: "stripe", g: "box", d: [0.18, 0.11, 2.1], p: [0, 0.125, 0], tint: 0xfff8e7 },
        { k: "fin", g: "cone", d: [0.1, 0.16, 4], p: [0, 0.12, 0.92], r: [Math.PI + 0.3, 0, 0], s: [0.25, 1, 1], tint: 0x1e293b },
      ];
    case "cloud":
      return [
        { k: "p1", g: "sphere", d: [0.72, 10, 8], p: [0, 0.72, 0], tint: "primary" },
        { k: "p2", g: "sphere", d: [0.56, 10, 8], p: [-0.62, 0.58, 0.08], tint: "primary" },
        { k: "p3", g: "sphere", d: [0.58, 10, 8], p: [0.64, 0.6, -0.05], tint: "primary" },
        { k: "p4", g: "sphere", d: [0.46, 10, 8], p: [0.12, 0.6, 0.46], tint: 0xf8fafc },
      ];
    case "garden":
      return [
        { k: "border", g: "cylinder", d: [1.65, 1.75, 0.22, 14], p: [0, 0.11, 0], tint: 0x8d6e63 },
        { k: "grass", g: "cylinder", d: [1.5, 1.54, 0.24, 14], p: [0, 0.13, 0], tint: "primary" },
        { k: "bush1", g: "sphere", d: [0.36, 8, 6], p: [-0.65, 0.38, -0.35], tint: 0x43a047 },
        { k: "bush2", g: "sphere", d: [0.32, 8, 6], p: [0.62, 0.36, 0.42], tint: 0x66bb6a },
        { k: "bloom", g: "sphere", d: [0.18, 8, 6], p: [0, 0.38, 0.1], tint: 0xff80ab },
      ];
    case "pond":
      return [
        { k: "rim", g: "cylinder", d: [1.68, 1.78, 0.2, 14], p: [0, 0.1, 0], tint: 0x94a3b8 },
        { k: "water", g: "cylinder", d: [1.46, 1.48, 0.22, 14], p: [0, 0.11, 0], tint: "primary" },
        { k: "lily1", g: "cylinder", d: [0.28, 0.28, 0.04, 10], p: [-0.45, 0.24, 0.28], tint: 0x4caf50 },
        { k: "lily2", g: "cylinder", d: [0.22, 0.22, 0.04, 10], p: [0.5, 0.24, -0.32], tint: 0x66bb6a },
      ];
    case "bridge":
      return [
        { k: "deck", g: "box", d: [2.2, 0.22, 4.8], p: [0, 0.34, 0], tint: "primary" },
        { k: "railL", g: "box", d: [0.12, 0.12, 4.8], p: [-1.02, 0.92, 0], tint: 0x6d4c41 },
        { k: "railR", g: "box", d: [0.12, 0.12, 4.8], p: [1.02, 0.92, 0], tint: 0x6d4c41 },
        { k: "post1", g: "box", d: [0.14, 0.9, 0.14], p: [-1.02, 0.45, -2.1], tint: 0x5d4037 },
        { k: "post2", g: "box", d: [0.14, 0.9, 0.14], p: [1.02, 0.45, -2.1], tint: 0x5d4037 },
        { k: "post3", g: "box", d: [0.14, 0.9, 0.14], p: [-1.02, 0.45, 2.1], tint: 0x5d4037 },
        { k: "post4", g: "box", d: [0.14, 0.9, 0.14], p: [1.02, 0.45, 2.1], tint: 0x5d4037 },
      ];
    case "hat":
      return [
        { k: "brim", g: "cylinder", d: [0.42, 0.44, 0.06, 14], p: [0, 0.03, 0], tint: "primary" },
        { k: "crown", g: "cylinder", d: [0.22, 0.26, 0.32, 12], p: [0, 0.21, 0], tint: "primary" },
        { k: "band", g: "cylinder", d: [0.265, 0.265, 0.07, 12], p: [0, 0.1, 0], tint: 0xef4444 },
      ];
    case "lighthouse":
      return [
        { k: "base", g: "cylinder", d: [1.45, 1.65, 0.7, 10], p: [0, 0.35, 0], tint: 0x94a3b8 },
        { k: "lower", g: "cylinder", d: [1.08, 1.38, 3.0, 10], p: [0, 2.2, 0], tint: 0xf8fafc },
        { k: "stripe", g: "cylinder", d: [0.96, 1.08, 1.4, 10], p: [0, 4.4, 0], tint: "primary" },
        { k: "upper", g: "cylinder", d: [0.85, 0.96, 1.5, 10], p: [0, 5.85, 0], tint: 0xf8fafc },
        { k: "lantern", g: "cylinder", d: [0.76, 0.76, 0.9, 10], p: [0, 7.05, 0], tint: 0xfef08a },
        { k: "cupola", g: "cone", d: [0.98, 0.95, 10], p: [0, 7.98, 0], tint: "primary" },
      ];
    default: {
      const directProc = getProceduralAssetSpec(modelId);
      if (directProc) return directProc;
      const v2 = V2_NOUN_BINDINGS[String(modelId || "").toUpperCase()];
      if (v2) {
        const arch = v2[2] || v2[1];
        const proc = getProceduralAssetSpec(arch);
        if (proc) return proc;
      }
      return [
        { k: "base", g: "dodecahedron", d: [0.34, 0], p: [0, 0.32, 0], tint: "primary" },
        { k: "cap", g: "sphere", d: [0.16, 8, 6], p: [0, 0.62, 0], tint: 0xfff8e7 },
      ];
    }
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
    this.rendered = new Map();
    this._previewEntries = [];
    this.onSync = null;
    this.lastBehaviorStats = { activeAnimationCount: 0, skippedStaticCount: 0, skippedUnobservedCount: 0 };
  }

  _acquirePrefab(modelId, colorHex, isPreview = false) {
    const v2 = V2_NOUN_BINDINGS[String(modelId || "").toUpperCase()];
    const def = CREATION_MODEL_REGISTRY[modelId] || (v2 ? { defaultColor: v2[3] } : CREATION_MODEL_REGISTRY.apple);
    const resolvedHex = colorHex ?? def.defaultColor;
    const spec = getStylizedPrefabSpec(modelId);
    const group = new THREE.Group();
    group.userData = { modelId, stylizedPrefab: true, partCount: spec.length };

    const geoKeys = [];
    const matKeys = [];
    const primaryMeshes = [];

    for (let i = 0; i < spec.length; i++) {
      const part = spec[i];
      const partHex = part.tint === "primary" ? resolvedHex : part.tint;
      const geoKey = SharedAssetRegistry.makeKey(`creation_prefab_${modelId}_${part.k}`, 0, "v2");
      const matKey = SharedAssetRegistry.makeKey(
        `creation_mat_${isPreview ? "preview" : "solid"}`,
        0,
        String(partHex)
      );

      const geo = this.assets.acquire(geoKey, () => buildPartGeometry(part.g, part.d), "geometry");
      const mat = this.assets.acquire(
        matKey,
        () => new THREE.MeshLambertMaterial({
          color: partHex,
          transparent: isPreview,
          opacity: isPreview ? 0.55 : 1.0,
        }),
        "material"
      );

      const m = new THREE.Mesh(geo, mat);
      m.name = `${modelId}_${part.k}`;
      if (part.p) m.position.set(part.p[0], part.p[1], part.p[2]);
      if (part.r) m.rotation.set(part.r[0], part.r[1], part.r[2]);
      if (part.s) m.scale.set(part.s[0], part.s[1], part.s[2]);
      m.castShadow = !isPreview;
      m.receiveShadow = !isPreview;
      group.add(m);

      geoKeys.push(geoKey);
      matKeys.push(matKey);
      if (part.tint === "primary") primaryMeshes.push({ mesh: m, baseMat: mat });
    }

    group.updateMatrixWorld(true);
    const localBox = new THREE.Box3().setFromObject(group);
    const hasValidBounds = !localBox.isEmpty();
    const localBounds = hasValidBounds
      ? {
          minX: localBox.min.x,
          maxX: localBox.max.x,
          minY: localBox.min.y,
          maxY: localBox.max.y,
          minZ: localBox.min.z,
          maxZ: localBox.max.z,
        }
      : { minX: -0.45, maxX: 0.45, minY: 0, maxY: 0.8, minZ: -0.45, maxZ: 0.45 };

    return {
      mesh: group,
      modelId,
      geoKeys,
      matKeys,
      primaryMeshes,
      glowMatKey: null,
      isGlowing: false,
      colorHex: resolvedHex,
      localBounds,
      boundsHeight: hasValidBounds ? Math.max(0.5, localBounds.maxY) : (def.bounds?.height ?? 0.8),
      basePos: { x: 0, y: 0, z: 0 },
      baseRot: { x: 0, y: 0, z: 0 },
      baseScale: 1.0,
    };
  }

  _releasePrefab(entry) {
    if (entry.glowMatKey) this.assets.release(entry.glowMatKey);
    for (const gk of entry.geoKeys || []) this.assets.release(gk);
    for (const mk of entry.matKeys || []) this.assets.release(mk);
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
      for (const pm of entry.primaryMeshes || []) pm.mesh.material = glowMat;
      entry.isGlowing = true;
    } else {
      for (const pm of entry.primaryMeshes || []) pm.mesh.material = pm.baseMat;
      if (entry.glowMatKey) {
        this.assets.release(entry.glowMatKey);
        entry.glowMatKey = null;
      }
      entry.isGlowing = false;
    }
  }

  /** Synchronizes 3D prefab groups with authoritative `worldRuntime.state.entities.creations`. */
  syncFromWorld(creationsMap = {}, renderAnchor = null) {
    const visibleIds = new Set();
    for (const [id, ent] of Object.entries(creationsMap || {})) {
      if (!ent || !ent.modelId) continue;
      const cState = ent.custody?.custodyState || ent.custody?.state || "PLACED";
      if (cState === "HELD_BY_RESIDENT" || cState === "CONSUMED") continue;
      visibleIds.add(id);
    }

    for (const [id, entry] of [...this.rendered.entries()]) {
      if (!visibleIds.has(id)) {
        this.root.remove(entry.mesh);
        this._releasePrefab(entry);
        this.rendered.delete(id);
      }
    }

    for (const id of visibleIds) {
      const ent = creationsMap[id];
      const scale = ent.attributes?.scale ?? 1.0;
      const colorHex = ent.attributes?.colorHex ?? CREATION_MODEL_REGISTRY[ent.modelId]?.defaultColor ?? 0xffffff;
      let entry = this.rendered.get(id);
      if (!entry) {
        entry = this._acquirePrefab(ent.modelId, colorHex, false);
        entry.mesh.name = id;
        this.root.add(entry.mesh);
        this.rendered.set(id, entry);
      }
      // Stylized prefabs are authored with base Y = 0 so they rest directly on ground/table surfaces!
      entry.baseScale = scale;
      const rawPos = { x: ent.position?.x ?? 0, z: ent.position?.z ?? 0 };
      const pos = renderAnchor ? nearestWorldPosition(renderAnchor, rawPos) : rawPos;
      entry.basePos.x = pos.x;
      entry.basePos.y = ent.position?.y ?? 0;
      entry.basePos.z = pos.z;
      entry.baseRot.x = ent.rotation?.x ?? 0;
      entry.baseRot.y = ent.rotation?.y ?? 0;
      entry.baseRot.z = ent.rotation?.z ?? 0;

      entry.mesh.scale.setScalar(scale);
      entry.mesh.position.set(entry.basePos.x, entry.basePos.y, entry.basePos.z);
      entry.mesh.rotation.set(entry.baseRot.x, entry.baseRot.y, entry.baseRot.z);
    }
    this.onSync?.(this.rendered);
  }

  /**
   * Builds solid 2D/3D collision obstacles compatible with PlayerController.setObstacles()
   * for every placed 3D creation mesh (including hollow doorway walls for enterable `house`).
   */
  getSolidObstacles(islandId = null, creationsMap = null) {
    const out = [];
    const emitBox = (ox, oz, rotY, minX, maxX, minZ, maxZ, minY, maxY, creationId) => {
      if (rotY && Math.abs(rotY) > 1e-4) {
        out.push({ ox, oz, rotY, minX, maxX, minZ, maxZ, minY, maxY, creationId });
      } else {
        out.push({
          minX: ox + minX,
          maxX: ox + maxX,
          minZ: oz + minZ,
          maxZ: oz + maxZ,
          minY,
          maxY,
          creationId,
        });
      }
    };

    for (const [id, entry] of this.rendered.entries()) {
      const ent = creationsMap?.[id];
      if (islandId && ent?.islandId && ent.islandId !== islandId) continue;

      const scale = Math.max(0.2, entry.baseScale || 1.0);
      const ox = entry.basePos.x;
      const oy = entry.basePos.y;
      const oz = entry.basePos.z;
      const rotY = entry.baseRot.y || 0;
      const b = entry.localBounds || { minX: -0.45, maxX: 0.45, minY: 0, maxY: 0.8, minZ: -0.45, maxZ: 0.45 };
      const minY = oy + Math.min(-0.25, b.minY * scale - 0.15);
      const maxY = oy + Math.max(0.85, b.maxY * scale + 0.1);

      if (entry.modelId === "house") {
        // Enterable cottage: solid perimeter walls with real open front doorway
        const doorHalf = Math.max(0.62, 0.68 * scale);
        emitBox(ox, oz, rotY, -1.9 * scale, 1.9 * scale, -1.9 * scale, -1.66 * scale, minY, maxY, id);
        emitBox(ox, oz, rotY, -1.9 * scale, -1.66 * scale, -1.8 * scale, 1.8 * scale, minY, maxY, id);
        emitBox(ox, oz, rotY, 1.66 * scale, 1.9 * scale, -1.8 * scale, 1.8 * scale, minY, maxY, id);
        emitBox(ox, oz, rotY, -1.9 * scale, -doorHalf, 1.66 * scale, 1.9 * scale, minY, maxY, id);
        emitBox(ox, oz, rotY, doorHalf, 1.9 * scale, 1.66 * scale, 1.9 * scale, minY, maxY, id);
        continue;
      }

      const halfW = Math.max(0.25, ((b.maxX - b.minX) * 0.5) * scale);
      const halfD = Math.max(0.25, ((b.maxZ - b.minZ) * 0.5) * scale);
      const aspect = Math.max(halfW, halfD) / Math.min(halfW, halfD);
      if (aspect > 1.35) {
        const minX = Math.min(b.minX * scale, -0.35);
        const maxX = Math.max(b.maxX * scale, 0.35);
        const minZ = Math.min(b.minZ * scale, -0.35);
        const maxZ = Math.max(b.maxZ * scale, 0.35);
        emitBox(ox, oz, rotY, minX, maxX, minZ, maxZ, minY, maxY, id);
      } else {
        out.push({
          ox,
          oz,
          r: Math.max(0.45, Math.max(halfW, halfD)),
          minY,
          maxY,
          creationId: id,
        });
      }
    }
    return out;
  }

  /** Returns a world-space position cleanly above the creation's 3D top for overhead prompts/bubbles. */
  getEntityTopWorldPos(id, out = new THREE.Vector3()) {
    const entry = this.rendered.get(id);
    if (!entry) return null;
    const scale = Math.max(0.2, entry.baseScale || 1.0);
    const topH = Math.min((entry.localBounds?.maxY ?? entry.boundsHeight ?? 0.8) * scale, 2.9);
    const pos = entry.mesh?.position || entry.basePos;
    out.set(pos.x, pos.y + Math.max(0.75, topH + 0.45), pos.z);
    return out;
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
        if (entry.isGlowing) this._setGlowState(entry, false);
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
        } else if (["RUN", "WALK", "JUMP", "SWIM", "SPIN", "WAVE", "SLEEP", "GROW"].includes(beh.moduleId)) {
          anyMotionActive = true;
          sampleV2BehaviorPose(beh.moduleId, elapsed, _poseBuf);
          entry.mesh.position.set(
            entry.basePos.x + (_poseBuf.offsetX || 0),
            entry.basePos.y + (_poseBuf.offsetY || 0),
            entry.basePos.z + (_poseBuf.offsetZ || 0)
          );
          entry.mesh.rotation.set(
            entry.baseRot.x + (_poseBuf.rotX || 0),
            entry.baseRot.y + (_poseBuf.rotY || 0),
            entry.baseRot.z + (_poseBuf.rotZ || 0)
          );
          if (_poseBuf.scaleMul && _poseBuf.scaleMul !== 1) {
            entry.mesh.scale.setScalar(entry.baseScale * _poseBuf.scaleMul);
          }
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
      const entry = this._acquirePrefab(item.modelId, item.attributes?.colorHex, true);
      entry.mesh.scale.setScalar(scale);
      entry.mesh.position.set(
        item.position?.x ?? 0,
        item.position?.y ?? 0,
        item.position?.z ?? 0
      );
      this.previewGroup.add(entry.mesh);
      this._previewEntries.push(entry);
    }
  }

  clearPreview() {
    for (const entry of this._previewEntries) {
      this.previewGroup.remove(entry.mesh);
      this._releasePrefab(entry);
      for (const mk of entry.matKeys || []) this.assets.disposeUnused(mk);
    }
    this._previewEntries.length = 0;
  }

  disposeAll() {
    this.clearPreview();
    for (const [id, entry] of [...this.rendered.entries()]) {
      this.root.remove(entry.mesh);
      this._releasePrefab(entry);
      this.rendered.delete(id);
    }
    this.assets.disposeIdleUnused(Date.now(), 0);
  }
}
