// WORLD-V3.2 — Continuous Heightfield Chunk Renderer, Spatial-Index Coverage,
// Budgeted Streaming, Real 3D Rock Arch Bridges & Swept Shore Collision

import * as THREE from "three";
import {
  WORLD_CONFIG,
  canonicalChunkIndex,
  chunkCenterWorld,
  chunkKey,
  getChunkGrid,
  nearestWorldPosition,
  worldToChunkCoords,
  worldDistance,
  wrapCoord,
} from "./worldTopology.js";
import {
  TERRAIN_BIOMES,
  sampleWorldTerrainHeight,
  sampleTerrainInfo,
} from "./worldTerrainField.js";
import {
  chunkOverlapsAnyIsland,
  getArchIslandsNear,
  sampleArchPillarObstacles,
  getCachedWorldGeography,
} from "./worldGeographyV3.js";
import {
  computePredictiveStreamingWindow,
  isInsideProtectedClearance,
  queryHorizonLandmarks,
} from "./worldEcologyV3.js";
import { hash01 } from "./periodicNoise.js";
import { getSunlightMaterials } from "./stylizedGeometry.js";

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.42, 0.56, 1, 7);
const CONE = new THREE.ConeGeometry(0.68, 1, 7);
const ORB = new THREE.SphereGeometry(0.55, 7, 6);

const C_DEEP_BED = new THREE.Color(0x0c344f);
const C_SHOAL = new THREE.Color(0x2899a8);
const C_LAGOON = new THREE.Color(0x3bd0c8);
const C_WET_SAND = new THREE.Color(0xc7ad76);
const C_DRY_SAND = new THREE.Color(0xf0d99c);
const C_MANGROVE = new THREE.Color(0x5d6e47);
const C_GRASS = new THREE.Color(0x4cb054);
const C_HIGH_GRASS = new THREE.Color(0x3a8f4c);
const C_CLIFF = new THREE.Color(0x7c848c);
const C_PEAK = new THREE.Color(0x9ca4ac);
const C_VOLCANIC = new THREE.Color(0x383a44);

function computeVertexColor(h, slope, biome, noiseTint, outColor) {
  if (biome === TERRAIN_BIOMES.VOLCANIC_FJORD && h > -1.0) {
    outColor.copy(C_VOLCANIC).lerp(C_CLIFF, Math.min(1, Math.max(0, slope * 0.55)));
    if (h > 45) outColor.lerp(C_PEAK, 0.32);
    outColor.offsetHSL(0, 0, noiseTint * 0.04);
    return outColor;
  }

  if (h < -4.5) {
    outColor.copy(C_DEEP_BED).lerp(C_SHOAL, Math.max(0, Math.min(1, (h + 16) / 11.5)));
  } else if (h < -0.35) {
    const t = Math.max(0, Math.min(1, (h + 4.5) / 4.15));
    const baseShallow = biome === TERRAIN_BIOMES.CORAL_LAGOON ? C_LAGOON : C_SHOAL;
    outColor.copy(C_SHOAL).lerp(baseShallow, t);
  } else if (h < 0.45) {
    const t = Math.max(0, Math.min(1, (h + 0.35) / 0.8));
    outColor.copy(biome === TERRAIN_BIOMES.MANGROVE_COAST ? C_MANGROVE : C_WET_SAND)
      .lerp(biome === TERRAIN_BIOMES.MANGROVE_COAST ? C_MANGROVE : C_DRY_SAND, t);
  } else if (h < 2.8) {
    const t = Math.max(0, Math.min(1, (h - 0.45) / 2.35));
    const target = slope > 0.58 ? C_CLIFF : (biome === TERRAIN_BIOMES.MANGROVE_COAST ? C_MANGROVE : C_GRASS);
    outColor.copy(C_DRY_SAND).lerp(target, t);
  } else if (h < 18) {
    const t = Math.max(0, Math.min(1, (h - 2.8) / 15.2));
    outColor.copy(C_GRASS).lerp(C_HIGH_GRASS, t);
    if (slope > 0.48) {
      outColor.lerp(C_CLIFF, Math.min(1, (slope - 0.48) * 1.8));
    }
  } else {
    const t = Math.max(0, Math.min(1, (h - 18) / 36));
    outColor.copy(slope > 0.42 ? C_CLIFF : C_HIGH_GRASS).lerp(C_PEAK, t * 0.65);
  }

  outColor.offsetHSL(0, 0, noiseTint * 0.035);
  return outColor;
}

// V3.2: Uses periodic spatial index bounding coverage first so small S-tier islets/reefs are never missed
function chunkHasVisibleTerrain(cx, cz, seed, config) {
  if (chunkOverlapsAnyIsland(cx, cz, seed, config)) return true;
  const center = chunkCenterWorld(cx, cz, config);
  const half = config.chunkSize * 0.5;
  const pts = [
    [center.x, center.z],
    [center.x - half, center.z - half],
    [center.x + half, center.z - half],
    [center.x - half, center.z + half],
    [center.x + half, center.z + half],
  ];
  for (let i = 0; i < pts.length; i++) {
    if (sampleWorldTerrainHeight(pts[i][0], pts[i][1], seed, config) > -2.5) return true;
  }
  return false;
}

function addArchBridgeToChunk(group, center, cx, cz, seed, config) {
  const arches = getArchIslandsNear(center.x, center.z, config.chunkSize * 0.65, seed, config);
  if (arches.length === 0) return;
  const m = getSunlightMaterials();
  const rockMat = m.stone || new THREE.MeshLambertMaterial({ color: 0x7c848c });
  const half = config.chunkSize * 0.5;

  for (let i = 0; i < arches.length; i++) {
    const t = arches[i].archTunnel;
    if (!t) continue;
    const near = nearestWorldPosition(center, { x: t.centerX, z: t.centerZ }, {}, config);
    const lx = near.x - center.x;
    const lz = near.z - center.z;
    // Render arch bridge only inside the chunk containing its center to prevent duplicates
    if (Math.abs(lx) > half || Math.abs(lz) > half) continue;

    const archGroup = new THREE.Group();
    archGroup.position.set(lx, 0, lz);
    archGroup.rotation.y = -t.rot;

    const pillarOffset = t.clearWidth * 0.62;
    const pH = t.clearHeight + 3;
    const leftP = new THREE.Mesh(CYL, rockMat);
    leftP.position.set(-pillarOffset, pH * 0.5 - 2, 0);
    leftP.scale.set(t.pillarRadius * 1.4, pH, t.pillarRadius * 1.4);

    const rightP = new THREE.Mesh(CYL, rockMat);
    rightP.position.set(pillarOffset, pH * 0.5 - 2, 0);
    rightP.scale.set(t.pillarRadius * 1.4, pH, t.pillarRadius * 1.4);

    const spanMesh = new THREE.Mesh(BOX, rockMat);
    spanMesh.position.set(0, t.clearHeight + t.bridgeThickness * 0.35, 0);
    spanMesh.scale.set(pillarOffset * 2 + t.pillarRadius, t.bridgeThickness, Math.max(10, t.pillarRadius * 1.35));

    archGroup.add(leftP, rightP, spanMesh);
    group.add(archGroup);
  }
}

function buildChunkMesh(cx, cz, segs, seed, config, includeEcology, sharedMat, islandClaims) {
  const center = chunkCenterWorld(cx, cz, config);
  const size = config.chunkSize;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const lx = posAttr.getX(i);
    const lz = posAttr.getZ(i);
    const wx = center.x + lx;
    const wz = center.z + lz;
    const info = sampleTerrainInfo(wx, wz, seed, config);
    posAttr.setY(i, info.height);
    const noiseTint = (hash01(seed, Math.round(wx), Math.round(wz), 711) - 0.5);
    computeVertexColor(info.height, info.slope, info.biome, noiseTint, tmpColor);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const group = new THREE.Group();
  const terrainMesh = new THREE.Mesh(geo, sharedMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  group.add(terrainMesh);

  const disposableGeos = [geo];

  // Attach real 3D rock arch bridge meshes if an ARCH island is centered in this chunk
  addArchBridgeToChunk(group, center, cx, cz, seed, config);

  // Lightweight deterministic ecology decoration on high-detail near chunks
  if (includeEcology) {
    const m = getSunlightMaterials();
    const coralMat = m.coral || new THREE.MeshLambertMaterial({ color: 0xf472b6 });
    const propCount = 10;
    for (let k = 0; k < propCount; k++) {
      const rx = (hash01(seed, cx, cz, 4100 + k * 3) - 0.5) * (size - 10);
      const rz = (hash01(seed, cx, cz, 4101 + k * 3) - 0.5) * (size - 10);
      const wx = center.x + rx;
      const wz = center.z + rz;
      const info = sampleTerrainInfo(wx, wz, seed, config);
      if (info.islandId) {
        const isl = getCachedWorldGeography(seed).index.byId.get(info.islandId);
        if (isl && isInsideProtectedClearance(wx, wz, isl, config)) continue;
      }

      if (info.height >= 2.2 && info.height <= 36 && info.slope < 0.55) {
        const isPalm = info.height < 6.5 || info.biome === TERRAIN_BIOMES.MANGROVE_COAST;
        const sc = 0.75 + hash01(seed, cx, cz, 4200 + k) * 0.65;
        const trunk = new THREE.Mesh(CYL, m.wood);
        trunk.position.set(rx, info.height + 1.15 * sc, rz);
        trunk.scale.set(0.32 * sc, 2.3 * sc, 0.32 * sc);
        const crown = new THREE.Mesh(isPalm ? ORB : CONE, m.foliage || m.grass);
        crown.position.set(rx, info.height + (isPalm ? 2.35 : 2.65) * sc, rz);
        crown.scale.set((isPalm ? 1.85 : 1.55) * sc, (isPalm ? 0.72 : 1.75) * sc, (isPalm ? 1.85 : 1.55) * sc);
        group.add(trunk, crown);
      } else if (info.height >= 0.15 && info.height < 2.2 && info.slope < 0.45 && k % 2 === 0) {
        const pebble = new THREE.Mesh(ORB, m.stone);
        pebble.position.set(rx, info.height + 0.14, rz);
        pebble.scale.set(0.75, 0.38, 0.65);
        group.add(pebble);
      } else if (info.height >= -3.8 && info.height <= -0.4 && info.biome === TERRAIN_BIOMES.CORAL_LAGOON) {
        const coral = new THREE.Mesh(CONE, coralMat);
        coral.position.set(rx, info.height + 0.32, rz);
        coral.scale.set(0.85, 0.75, 0.85);
        group.add(coral);
      }
    }
  }

  // Render any shared sovereignty lighthouse claimed in this chunk (legacy chunk key or stable islandId)
  const cKey = chunkKey(cx, cz, config);
  const centerInfo = sampleTerrainInfo(center.x, center.z, seed, config);
  const claim = islandClaims?.[`terrain_${cKey}`] || (centerInfo.islandId ? islandClaims?.[centerInfo.islandId] : null);
  if (claim?.lighthouseBuilt && claim.position) {
    const nearPos = nearestWorldPosition(center, claim.position, {}, config);
    const lx = nearPos.x - center.x;
    const lz = nearPos.z - center.z;
    if (Math.abs(lx) <= size * 0.5 && Math.abs(lz) <= size * 0.5) {
      const m = getSunlightMaterials();
      const ly = sampleWorldTerrainHeight(claim.position.x, claim.position.z, seed, config);
      const tower = new THREE.Mesh(CYL, m.trimWhite);
      tower.position.set(lx, ly + 3.4, lz);
      tower.scale.set(1.2, 6.8, 1.2);
      const cap = new THREE.Mesh(CONE, m.roofRed || m.roofWarm);
      cap.position.set(lx, ly + 7.4, lz);
      cap.scale.set(1.55, 1.45, 1.55);
      const lantern = new THREE.Mesh(BOX, m.glow);
      lantern.position.set(lx, ly + 6.4, lz);
      lantern.scale.set(1.05, 0.88, 1.05);
      group.add(tower, cap, lantern);
    }
  }

  group.userData = { disposableGeos, center };
  return group;
}

export class ProceduralTerrainRenderer {
  constructor(scene, worldRuntime, opts = {}) {
    this.scene = scene;
    this.worldRuntime = worldRuntime;
    this.enabled = opts?.enabled !== false;
    this.group = new THREE.Group();
    this.group.name = "procedural_ocean_terrain";
    this.scene?.add?.(this.group);
    this.sharedMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.horizonMaterial = new THREE.MeshLambertMaterial({ color: 0x5c8a72, transparent: true, opacity: 0.78 });
    this.horizonGroup = new THREE.Group();
    this.horizonGroup.name = "procedural_horizon_silhouettes";
    this.group.add(this.horizonGroup);
    this.chunks = new Map(); // key -> { mesh, cx, cz, lod, claimSig, center }
    this.horizonMeshes = new Map(); // islandId -> { mesh, center }
    this._lastUpdateX = null;
    this._lastUpdateZ = null;
    this.lastGenMs = 0;
    this.lastBuiltCount = 0;
  }

  _disposeEntry(entry) {
    if (!entry?.mesh) return;
    this.group.remove(entry.mesh);
    for (const g of entry.mesh.userData?.disposableGeos || []) g.dispose?.();
  }

  clear() {
    for (const entry of this.chunks.values()) this._disposeEntry(entry);
    this.chunks.clear();
    for (const entry of this.horizonMeshes.values()) {
      if (entry?.mesh) this.horizonGroup.remove(entry.mesh);
    }
    this.horizonMeshes.clear();
  }

  _syncHorizonSilhouettes(anchor, seed, config) {
    const landmarks = queryHorizonLandmarks(anchor.x, anchor.z, seed, { minDist: 880, maxDist: 5000, config });
    const wanted = new Set();
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      wanted.add(lm.islandId);
      let entry = this.horizonMeshes.get(lm.islandId);
      if (!entry) {
        const mesh = new THREE.Mesh(CONE, this.horizonMaterial);
        mesh.scale.set(Math.max(40, lm.rx * 1.15), Math.max(12, lm.peak * 1.1), Math.max(40, lm.rz * 1.15));
        mesh.rotation.y = -lm.rot;
        this.horizonGroup.add(mesh);
        entry = { mesh, center: { x: lm.x, z: lm.z }, peak: lm.peak };
        this.horizonMeshes.set(lm.islandId, entry);
      }
      const near = nearestWorldPosition(anchor, entry.center, {}, config);
      entry.mesh.position.set(near.x, Math.max(4, entry.peak * 0.42), near.z);
    }
    for (const [id, entry] of this.horizonMeshes.entries()) {
      if (!wanted.has(id)) {
        this.horizonGroup.remove(entry.mesh);
        this.horizonMeshes.delete(id);
      }
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (!this.enabled) this.clear();
  }

  syncAround(playerX, playerZ, force = false, forwardX = 0, forwardZ = 0, speed = 0) {
    if (!this.enabled) {
      if (this.chunks.size > 0 || this.horizonMeshes.size > 0) this.clear();
      return;
    }
    if (!Number.isFinite(playerX) || !Number.isFinite(playerZ)) return;
    const anchor = { x: playerX, z: playerZ };
    const config = this.worldRuntime?.config || WORLD_CONFIG;
    const seed = this.worldRuntime?.state?.worldSeed ?? 133742;
    const islandClaims = this.worldRuntime?.state?.entities?.islands || {};

    const predWin = computePredictiveStreamingWindow(playerX, playerZ, forwardX, forwardZ, speed);
    const predX = predWin.centerX;
    const predZ = predWin.centerZ;

    if (
      !force
      && this._lastUpdateX != null
      && this._lastUpdateZ != null
      && this.chunks.size > 0
      && worldDistance(anchor, { x: this._lastUpdateX, z: this._lastUpdateZ }, config) < 24
    ) {
      for (const entry of this.chunks.values()) {
        const near = nearestWorldPosition(anchor, entry.center, {}, config);
        entry.mesh.position.set(near.x, 0, near.z);
      }
      return;
    }

    this._lastUpdateX = playerX;
    this._lastUpdateZ = playerZ;

    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    const grid = getChunkGrid(config);
    const { cx: pCx, cz: pCz } = worldToChunkCoords(predX, predZ, config);
    const span = 6;
    const desired = new Map();

    for (let dx = -span; dx <= span; dx++) {
      for (let dz = -span; dz <= span; dz++) {
        const ccx = canonicalChunkIndex(pCx + dx, grid.countX);
        const ccz = canonicalChunkIndex(pCz + dz, grid.countZ);
        const cCenter = chunkCenterWorld(ccx, ccz, config);
        const d = worldDistance(anchor, cCenter, config);
        if (d > 920) continue;
        if (!chunkHasVisibleTerrain(ccx, ccz, seed, config)) continue;
        const lod = d <= 240 ? 16 : d <= 560 ? 8 : 4;
        const k = chunkKey(ccx, ccz, config);
        desired.set(k, { cx: ccx, cz: ccz, lod, center: cCenter, dist: d });
      }
    }

    for (const [k, entry] of this.chunks.entries()) {
      if (!desired.has(k)) {
        this._disposeEntry(entry);
        this.chunks.delete(k);
      }
    }

    // Prioritize closest & forward chunks so strict build budget never leaves near gaps
    const orderedSpecs = Array.from(desired.entries()).sort((a, b) => a[1].dist - b[1].dist);
    let builtThisPass = 0;
    const maxBuildPerPass = force ? 64 : 8;

    for (let i = 0; i < orderedSpecs.length; i++) {
      const [k, spec] = orderedSpecs[i];
      const claim = islandClaims[`terrain_${k}`];
      const claimSig = claim ? `${claim.claimedBy || ""}:${Boolean(claim.lighthouseBuilt)}` : "";
      const existing = this.chunks.get(k);
      if (existing && existing.lod === spec.lod && existing.claimSig === claimSig) {
        const near = nearestWorldPosition(anchor, existing.center, {}, config);
        existing.mesh.position.set(near.x, 0, near.z);
        continue;
      }
      if (builtThisPass >= maxBuildPerPass) {
        if (existing) {
          const near = nearestWorldPosition(anchor, existing.center, {}, config);
          existing.mesh.position.set(near.x, 0, near.z);
        }
        continue;
      }
      if (existing) {
        this._disposeEntry(existing);
        this.chunks.delete(k);
      }
      const mesh = buildChunkMesh(
        spec.cx,
        spec.cz,
        spec.lod,
        seed,
        config,
        spec.lod >= 16,
        this.sharedMaterial,
        islandClaims
      );
      const near = nearestWorldPosition(anchor, spec.center, {}, config);
      mesh.position.set(near.x, 0, near.z);
      this.group.add(mesh);
      this.chunks.set(k, { mesh, cx: spec.cx, cz: spec.cz, lod: spec.lod, claimSig, center: spec.center });
      builtThisPass++;
    }
    this._syncHorizonSilhouettes(anchor, seed, config);
    this.lastBuiltCount = builtThisPass;
    const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.lastGenMs = +(t1 - t0).toFixed(2);
  }

  /** Continuous swept shore collision so vessels/surfboards never tunnel through landmasses. */
  resolveVesselTerrainSweep({ prevX, prevZ, nextX, nextZ, hullRadius = 2.0, draftHeight = -0.15 } = {}) {
    if (!this.enabled) return { hit: false, x: nextX, z: nextZ };
    const config = this.worldRuntime?.config || WORLD_CONFIG;
    const seed = this.worldRuntime?.state?.worldSeed ?? 133742;
    const dx = nextX - prevX;
    const dz = nextZ - prevZ;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.min(12, Math.ceil(dist / 2.5)));

    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const sx = prevX + dx * t;
      const sz = prevZ + dz * t;
      const probes = [
        [sx, sz],
        [sx + hullRadius * 0.7, sz],
        [sx - hullRadius * 0.7, sz],
        [sx, sz + hullRadius * 0.7],
        [sx, sz - hullRadius * 0.7],
      ];
      for (let i = 0; i < probes.length; i++) {
        const h = sampleWorldTerrainHeight(probes[i][0], probes[i][1], seed, config);
        if (h > draftHeight) {
          const hx1 = sampleWorldTerrainHeight(probes[i][0] + 3, probes[i][1], seed, config);
          const hx0 = sampleWorldTerrainHeight(probes[i][0] - 3, probes[i][1], seed, config);
          const hz1 = sampleWorldTerrainHeight(probes[i][0], probes[i][1] + 3, seed, config);
          const hz0 = sampleWorldTerrainHeight(probes[i][0], probes[i][1] - 3, seed, config);
          let nx = -(hx1 - hx0);
          let nz = -(hz1 - hz0);
          const nLen = Math.hypot(nx, nz) || 1;
          nx /= nLen;
          nz /= nLen;
          const prevT = Math.max(0, (s - 1) / steps);
          return {
            hit: true,
            x: prevX + dx * prevT + nx * 0.55,
            z: prevZ + dz * prevT + nz * 0.55,
            nx,
            nz,
            label: h > 4.5 ? "海岸悬崖" : "自然海岸",
          };
        }
      }
    }
    return { hit: false, x: nextX, z: nextZ };
  }

  /** Checks if a swimming player is touching a gentle, landable natural beach/shoreline. */
  findNaturalBeachLanding(wx, wz, probeDist = 2.6) {
    if (!this.enabled) return null;
    const config = this.worldRuntime?.config || WORLD_CONFIG;
    const seed = this.worldRuntime?.state?.worldSeed ?? 133742;
    const info = sampleTerrainInfo(wx, wz, seed, config);
    if (info.landable) {
      const { cx, cz } = worldToChunkCoords(wx, wz, config);
      const id = info.islandId || `terrain_${chunkKey(cx, cz, config)}`;
      return { x: wx, y: info.height, z: wz, id, info };
    }
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const px = wx + Math.cos(ang) * probeDist;
      const pz = wz + Math.sin(ang) * probeDist;
      const pInfo = sampleTerrainInfo(px, pz, seed, config);
      if (pInfo.landable) {
        const { cx, cz } = worldToChunkCoords(px, pz, config);
        const id = pInfo.islandId || `terrain_${chunkKey(cx, cz, config)}`;
        return { x: px, y: pInfo.height, z: pz, id, info: pInfo };
      }
    }
    return null;
  }

  /** Authoritative ground query for players walking on continuous procedural continents/islands. */
  sampleWalkableGround(wx, wz, currentY = 0) {
    if (!this.enabled) return { valid: false, y: 0 };
    const config = this.worldRuntime?.config || WORLD_CONFIG;
    const seed = this.worldRuntime?.state?.worldSeed ?? 133742;
    const info = sampleTerrainInfo(wx, wz, seed, config);
    if (info.height < -0.15) return { valid: false, y: currentY, surfaceId: "water" };
    if (info.slope > 1.15 && info.height - currentY > 1.4) {
      return { valid: false, y: currentY, surfaceId: "steep_cliff" };
    }
    return { valid: true, y: info.height, surfaceId: `terrain_${info.biome}` };
  }

  /** Returns solid 3D arch rock pillars near (wx, wz) while leaving the arch tunnel passable. */
  getSolidObstaclesNear(wx, wz, radius = 140) {
    if (!Number.isFinite(wx) || !Number.isFinite(wz)) return [];
    const config = this.worldRuntime?.config || WORLD_CONFIG;
    const seed = this.worldRuntime?.state?.worldSeed ?? 133742;
    return sampleArchPillarObstacles(wx, wz, radius, seed, config);
  }

  findNearestNaturalIsland(wx, wz, maxDist = 18) {
    const land = this.findNaturalBeachLanding(wx, wz, maxDist);
    if (!land) return null;
    return {
      id: land.id,
      position: { x: land.x, z: land.z },
      regionId: "PROCEDURAL_LANDMASS",
    };
  }
}
