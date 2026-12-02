// PROCEDURAL_OCEAN_TERRAIN_V1 — Streaming 3D Noise-Sculpted Natural Islands, Straits & Varied-Height Reefs
// - Streams active chunks from WorldRuntime.chunks around the player on the 60km torus
// - Renders noise-displaced low-poly natural islands, high/low reefs, mineral outcrops, and strait cliffs
// - Renders shared sovereignty lighthouses on claimed natural_island entities
// - Provides unified solid obstacles for vessel/surfboard durability damage and landing detection

import * as THREE from "three";
import { nearestWorldPosition, worldDistance } from "./worldTopology.js";
import { sampleProceduralIslandSurface } from "./worldGenerator.js";
import { hash01 } from "./periodicNoise.js";
import { getSunlightMaterials, createFacetedRockGeometry } from "./stylizedGeometry.js";

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const CONE = new THREE.ConeGeometry(0.65, 1, 7);

function buildProceduralIslandMesh(ent, islandClaim) {
  const m = getSunlightMaterials();
  const group = new THREE.Group();
  group.name = ent.id;

  const radius = Math.max(10, Number(ent.radius) || 18);
  const segs = 14;
  const geo = new THREE.PlaneGeometry(radius * 2.15, radius * 2.15, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cSand = new THREE.Color(0xeed79b);
  const cGrass = new THREE.Color(0x52b658);
  const cRock = new THREE.Color(0x7c8792);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const lx = posAttr.getX(i);
    const lz = posAttr.getZ(i);
    const d = Math.hypot(lx, lz);
    const s = sampleProceduralIslandSurface(ent, ent.position.x + lx, ent.position.z + lz);
    let y = -1.6;
    if (s.valid) {
      y = s.y;
    } else if (d < radius * 1.12) {
      const t = (d - radius * 0.98) / Math.max(0.1, radius * 0.14);
      y = 0.25 * (1 - t) - 1.4 * t;
    }
    posAttr.setY(i, y);

    if (y < 0.72) tmpColor.copy(cSand);
    else if (y < 2.9) tmpColor.copy(cGrass);
    else tmpColor.copy(cRock);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  group.add(mesh);

  // Stylized vegetation props driven by ecology.vegetation
  const veg = Number(ent.ecology?.vegetation ?? 0.5);
  const treeCount = Math.max(1, Math.min(6, Math.round(veg * 6)));
  for (let i = 0; i < treeCount; i++) {
    const ang = hash01(ent.terrainSeed || 1, i, 7, 301) * Math.PI * 2;
    const dist = radius * (0.2 + hash01(ent.terrainSeed || 1, i, 9, 302) * 0.45);
    const tx = Math.cos(ang) * dist;
    const tz = Math.sin(ang) * dist;
    const g = sampleProceduralIslandSurface(ent, ent.position.x + tx, ent.position.z + tz);
    const ty = g.valid ? g.y : 1.0;

    const trunk = new THREE.Mesh(CYL, m.wood);
    trunk.position.set(tx, ty + 1.1, tz);
    trunk.scale.set(0.36, 2.2, 0.36);
    const crown = new THREE.Mesh(CONE, m.foliage || m.grass);
    crown.position.set(tx, ty + 2.45, tz);
    crown.scale.set(1.65, 1.5, 1.65);
    group.add(trunk, crown);
  }

  // Sovereignty Lighthouse (shared across all players via worldRuntime.state.entities.islands)
  if (islandClaim?.lighthouseBuilt) {
    const centerGround = sampleProceduralIslandSurface(ent, ent.position.x, ent.position.z);
    const ly = centerGround.valid ? centerGround.y : 2.2;
    const tower = new THREE.Mesh(CYL, m.trimWhite);
    tower.position.set(0, ly + 3.2, 0);
    tower.scale.set(1.15, 6.4, 1.15);
    const cap = new THREE.Mesh(CONE, m.roofRed || m.roofWarm);
    cap.position.set(0, ly + 7.1, 0);
    cap.scale.set(1.5, 1.4, 1.5);
    const lantern = new THREE.Mesh(BOX, m.glow);
    lantern.position.set(0, ly + 6.2, 0);
    lantern.scale.set(1.05, 0.85, 1.05);
    group.add(tower, cap, lantern);
  }

  group.userData = { entity: ent, disposableGeos: [geo], disposableMats: [mat] };
  return group;
}

function buildProceduralReefMesh(ent) {
  const m = getSunlightMaterials();
  const group = new THREE.Group();
  group.name = ent.id;

  const r = Math.max(3, Number(ent.radius) || 5);
  const h = Math.max(0.9, Number(ent.height) || 2.5);
  const seed = Math.abs((ent.position.x * 31 + ent.position.z * 17) | 0);
  const mainGeo = createFacetedRockGeometry(seed % 997);
  const mainMat = ent.type === "strait_cliff" ? m.cliff || m.stone : m.stone;
  const rock = new THREE.Mesh(mainGeo, mainMat);
  rock.scale.set(r * 0.92, h * 0.72, r * 0.86);
  rock.position.set(0, h * 0.25 - 0.35, 0);
  rock.rotation.y = (seed % 628) * 0.01;
  rock.castShadow = true;
  rock.receiveShadow = true;
  group.add(rock);

  // Secondary shoulder rocks for realistic jagged reef silhouettes
  if (h >= 2.2) {
    const subGeo = createFacetedRockGeometry((seed + 13) % 997);
    const sub = new THREE.Mesh(subGeo, mainMat);
    sub.scale.set(r * 0.55, h * 0.45, r * 0.52);
    sub.position.set(r * 0.36, h * 0.1 - 0.35, -r * 0.25);
    group.add(sub);
    group.userData = { entity: ent, disposableGeos: [mainGeo, subGeo], disposableMats: [] };
  } else {
    group.userData = { entity: ent, disposableGeos: [mainGeo], disposableMats: [] };
  }

  if (ent.type === "mineral_reef") {
    const crystal = new THREE.Mesh(CONE, m.glow);
    crystal.position.set(0, h * 0.65, 0);
    crystal.scale.set(0.75, 1.35, 0.75);
    group.add(crystal);
  }

  return group;
}

export class ProceduralTerrainRenderer {
  constructor(scene, worldRuntime) {
    this.scene = scene;
    this.worldRuntime = worldRuntime;
    this.group = new THREE.Group();
    this.group.name = "procedural_ocean_terrain";
    this.scene?.add?.(this.group);
    this.meshes = new Map(); // id -> { group, entity, claimSig }
    this._lastUpdateX = null;
    this._lastUpdateZ = null;
  }

  _disposeEntry(entry) {
    if (!entry?.group) return;
    this.group.remove(entry.group);
    for (const g of entry.group.userData?.disposableGeos || []) g.dispose?.();
    for (const mt of entry.group.userData?.disposableMats || []) mt.dispose?.();
  }

  clear() {
    for (const entry of this.meshes.values()) this._disposeEntry(entry);
    this.meshes.clear();
  }

  syncAround(playerX, playerZ, force = false) {
    if (!this.worldRuntime?.chunks) return;
    const anchor = { x: playerX, z: playerZ };
    if (!Number.isFinite(anchor.x) || !Number.isFinite(anchor.z)) return;
    if (!force && this._lastUpdateX != null && this._lastUpdateZ != null && this.meshes.size > 0 && worldDistance(anchor, { x: this._lastUpdateX, z: this._lastUpdateZ }) < 18) {
      // Still update nearest render positions smoothly
      for (const entry of this.meshes.values()) {
        const near = nearestWorldPosition(anchor, entry.entity.position);
        entry.group.position.set(near.x, 0, near.z);
      }
      return;
    }
    this._lastUpdateX = playerX;
    this._lastUpdateZ = playerZ;

    const active = new Map();
    const loaded = this.worldRuntime.chunks.loadedChunks || new Map();
    const islandClaims = this.worldRuntime.state?.entities?.islands || {};

    for (const entry of loaded.values()) {
      const chunk = entry?.data || entry;
      for (const ent of chunk?.entities || []) {
        if (!ent || !ent.position) continue;
        if (
          ent.type !== "natural_island"
          && ent.type !== "sea_reef"
          && ent.type !== "mineral_reef"
          && ent.type !== "strait_cliff"
        ) continue;
        if (worldDistance(anchor, ent.position) > 460) continue;
        active.set(ent.id, ent);
      }
    }

    for (const [id, entry] of this.meshes.entries()) {
      if (!active.has(id)) {
        this._disposeEntry(entry);
        this.meshes.delete(id);
      }
    }

    for (const [id, ent] of active.entries()) {
      const claim = ent.type === "natural_island" ? islandClaims[id] : null;
      const claimSig = claim ? `${claim.claimedBy || ""}:${Boolean(claim.lighthouseBuilt)}` : "";
      const existing = this.meshes.get(id);
      if (existing && existing.claimSig === claimSig) {
        const near = nearestWorldPosition(anchor, ent.position);
        existing.group.position.set(near.x, 0, near.z);
        continue;
      }
      if (existing) {
        this._disposeEntry(existing);
        this.meshes.delete(id);
      }
      const meshGroup = ent.type === "natural_island"
        ? buildProceduralIslandMesh(ent, claim)
        : buildProceduralReefMesh(ent);
      const near = nearestWorldPosition(anchor, ent.position);
      meshGroup.position.set(near.x, 0, near.z);
      this.group.add(meshGroup);
      this.meshes.set(id, { group: meshGroup, entity: ent, claimSig });
    }
  }

  /** Returns solid obstacle descriptors for `resolveUnifiedVesselCollision` (causes hull durability damage on hit!). */
  getSolidObstaclesNear(x, z, radius = 140) {
    if (!this.worldRuntime?.chunks) return [];
    const cols = this.worldRuntime.chunks.queryNearbyColliders({ x, z }, radius) || [];
    const out = [];
    for (const c of cols) {
      const ent = c.entity;
      if (!ent) continue;
      const near = nearestWorldPosition({ x, z }, ent.position);
      const label = ent.type === "natural_island"
        ? "天然无人岛"
        : ent.type === "strait_cliff"
          ? "海峡岩壁"
          : ent.type === "mineral_reef"
            ? "矿脉海礁"
            : ent.heightClass === "spire"
              ? "高耸海蚀岩柱"
              : ent.heightClass === "shoal"
                ? "暗礁浅滩"
                : "海礁";
      out.push({
        id: ent.id,
        x: near.x,
        z: near.z,
        radius: ent.radius,
        height: ent.type === "natural_island" ? 6 : (ent.height || 3),
        label,
        kind: ent.type,
      });
    }
    return out;
  }

  /** Finds the nearest procedural natural_island within `maxDist` of (x, z) for disembarking or claiming. */
  findNearestNaturalIsland(x, z, maxDist = 42) {
    if (!this.worldRuntime?.chunks) return null;
    const cols = this.worldRuntime.chunks.queryNearbyColliders({ x, z }, maxDist + 30) || [];
    let best = null;
    let bestDist = Infinity;
    for (const c of cols) {
      const ent = c.entity;
      if (!ent || ent.type !== "natural_island") continue;
      const d = worldDistance({ x, z }, ent.position);
      if (d <= ent.radius + maxDist && d < bestDist) {
        bestDist = d;
        best = ent;
      }
    }
    return best;
  }
}
