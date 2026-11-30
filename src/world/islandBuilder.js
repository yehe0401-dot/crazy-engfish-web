// Generic Modular Island Builder & Spatial Runtime (M2.1 Foundation)
// Decouples island data configs from 3D prefab builders, colliders, terrain height sampling,
// and multiplayer/save delta operations. Used by Sunlight Island V2 and future private islands.

import { getAssetDef, validateAssetRegistry } from "../data/islandAssetRegistry.js";

/**
 * Validates any island configuration (official or player private island) against the Asset Registry.
 */
export function validateIslandConfig(config) {
  const errors = [];
  if (!config || typeof config !== "object") {
    return { ok: false, errors: ["Missing island config object"] };
  }
  const requiredSections = [
    "terrain", "coastline", "buildings", "roads",
    "decorations", "npcSpawns", "playerSpawn", "berths", "interactionAnchors",
  ];
  for (const sec of requiredSections) {
    if (!(sec in config)) errors.push(`Missing required island section: ${sec}`);
  }
  const regCheck = validateAssetRegistry();
  if (!regCheck.ok) errors.push(...regCheck.errors);

  const allInstances = [
    ...(config.buildings || []),
    ...(config.roads || []),
    ...(config.ports || []),
    ...(config.decorations || []),
  ];
  const seenIds = new Set();
  for (const inst of allInstances) {
    if (!inst.instanceId) errors.push(`Instance missing instanceId (assetId=${inst.assetId})`);
    else if (seenIds.has(inst.instanceId)) errors.push(`Duplicate instanceId: ${inst.instanceId}`);
    else seenIds.add(inst.instanceId);

    const def = getAssetDef(inst.assetId);
    if (!def) {
      errors.push(`Unknown assetId '${inst.assetId}' on instance '${inst.instanceId}'`);
      continue;
    }
    if (typeof inst.tier === "number" && !def.placementRules.allowedTiers.includes(inst.tier)) {
      errors.push(`Instance '${inst.instanceId}' placed on disallowed tier ${inst.tier}`);
    }
  }
  return {
    ok: errors.length === 0,
    islandId: config.islandId,
    instanceCount: allInstances.length,
    registeredAssets: regCheck.count,
    errors,
  };
}

/**
 * Compiles local island building & decor instances into world-space 2D colliders
 * compatible with PlayerController.setObstacles().
 */
export function compileIslandColliders(config) {
  const ox = config?.worldAnchor?.x || 0;
  const oz = config?.worldAnchor?.z || 0;
  const out = [];
  const items = [...(config?.buildings || []), ...(config?.decorations || [])];

  for (const inst of items) {
    const def = getAssetDef(inst.assetId);
    if (!def || !def.collider || def.collider.type === "none") continue;
    const px = (inst.position?.x || 0) + ox;
    const pz = (inst.position?.z || 0) + oz;
    const sx = inst.scale?.x ?? 1;
    const sz = inst.scale?.z ?? 1;
    const c = def.collider;

    if (c.type === "aabb") {
      const hw = (c.halfW || 0.5) * sx;
      const hd = (c.halfD || 0.5) * sz;
      out.push({ instanceId: inst.instanceId, minX: px - hw, maxX: px + hw, minZ: pz - hd, maxZ: pz + hd });
    } else if (c.type === "circle") {
      const r = (c.radius || 0.5) * Math.max(sx, sz);
      out.push({ instanceId: inst.instanceId, minX: px - r, maxX: px + r, minZ: pz - r, maxZ: pz + r, isCircle: true, cx: px, cz: pz, r });
    } else if (c.type === "hollow_room") {
      const hw = (c.halfW || 4) * sx;
      const hd = (c.halfD || 4) * sz;
      const wt = c.wallThickness || 0.38;
      const dhw = c.doorHalfW || 1.6;
      // Back, left, right walls + split front wall leaving doorway open!
      out.push({ instanceId: inst.instanceId, minX: px - hw, maxX: px + hw, minZ: pz - hd, maxZ: pz - hd + wt });
      out.push({ instanceId: inst.instanceId, minX: px - hw, maxX: px - hw + wt, minZ: pz - hd, maxZ: pz + hd });
      out.push({ instanceId: inst.instanceId, minX: px + hw - wt, maxX: px + hw, minZ: pz - hd, maxZ: pz + hd });
      out.push({ instanceId: inst.instanceId, minX: px - hw, maxX: px - dhw, minZ: pz + hd - wt, maxZ: pz + hd });
      out.push({ instanceId: inst.instanceId, minX: px + dhw, maxX: px + hw, minZ: pz + hd - wt, maxZ: pz + hd });
    }
  }
  return out;
}

/**
 * Analytical 3-tier terrain & curved ramp height sampler (local island XZ -> elevation Y).
 * Foundation for M2.2 stereoscopic terrain mesh & smooth walkable ramp navigation.
 */
export function sampleConfigTerrainHeight(config, localX, localZ) {
  const tiers = config?.terrain?.tiers || [];
  const ramps = config?.terrain?.ramps || [];

  // 1. Check walkable curved ramps first so players smoothly transition between tiers
  for (const ramp of ramps) {
    const pts = ramp.points || [];
    const halfW = (ramp.width || 4.0) * 0.55;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((localX - a.x) * dx + (localZ - a.z) * dz) / len2));
      const cx = a.x + dx * t;
      const cz = a.z + dz * t;
      if (Math.hypot(localX - cx, localZ - cz) <= halfW) {
        return { y: a.y + (b.y - a.y) * t, tier: ramp.toTier, onRamp: true, rampId: ramp.id };
      }
    }
  }

  // 2. Otherwise evaluate highest containing plateau tier (tier 2 -> tier 1 -> tier 0)
  let bestY = 0;
  let bestTier = -1;
  for (const t of tiers) {
    const d = Math.hypot(localX - (t.centerX || 0), localZ - (t.centerZ || 0));
    if (d <= t.radius && t.elevation > bestY) {
      bestY = t.elevation;
      bestTier = t.tier;
    }
  }
  return { y: bestY, tier: bestTier, onRamp: false, rampId: null };
}

/**
 * Lightweight prefab registry for decoupling 3D builders from island config data (expanded in M2.2–M2.5).
 */
export class IslandPrefabFactory {
  constructor() {
    this.builders = new Map();
  }
  register(prefabKey, builderFn) {
    this.builders.set(prefabKey, builderFn);
  }
  has(prefabKey) {
    return this.builders.has(prefabKey);
  }
  build(assetId, instance, context = {}) {
    const def = getAssetDef(assetId);
    if (!def) return null;
    const fn = this.builders.get(def.visual.prefabKey);
    if (!fn) return null;
    return fn(def, instance, context);
  }
}

/**
 * Creates a serializable placement delta operation (reserved for M2.7 player build mode & 6-player co-op sync).
 */
export function createIslandPlacementDelta(islandId, op, instance, actorId = "local_player") {
  return {
    schemaVersion: 2,
    islandId,
    op, // "place" | "move" | "rotate" | "remove"
    actorId,
    ts: Date.now(),
    instance,
  };
}
