// BUILDING_SPATIAL_INTEGRITY_V4 — Authoritative OBB Collider Registry,
// Walkable Surface & Ceiling Query, Swept Player Capsule Solver,
// Swept Camera Sphere Solver, World-To-Local Indoor Volume & F8 Debug Wireframes.

import * as THREE from "three";

export const BuildingPartType = Object.freeze({
  WALL: "wall",
  FLOOR: "floor",
  ROOF: "roof",
  CEILING: "ceiling",
  DOOR_FRAME: "door_frame",
  DOOR_HEADER: "door_header",
  COLUMN: "column",
  STAIRS: "stairs",
  RAMP: "ramp",
  COUNTER: "counter",
  TABLE: "table",
  CHAIR: "chair",
  BARREL: "barrel",
  CRATE: "crate",
  DECORATION: "decoration",
});

export function createBuildingPart({
  id,
  type,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  size = [1, 1, 1],
  playerCollision = false,
  cameraCollision = false,
  walkable = false,
  npcObstacle = false,
  ceilingCollision = false,
}) {
  return {
    id,
    type,
    position,
    rotation,
    size,
    flags: {
      playerCollision,
      cameraCollision,
      walkable,
      npcObstacle,
      ceilingCollision,
    },
  };
}

// Reusable scratch math objects (zero per-frame GC allocation!)
const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpLocal = new THREE.Vector3();
const _tmpLocalDir = new THREE.Vector3();
const _tmpLocalOrig = new THREE.Vector3();
const _tmpPush = new THREE.Vector3();
const _tmpWorldPush = new THREE.Vector3();
const _tmpBox = new THREE.Box3();
const _tmpMat3 = new THREE.Matrix3();
const _tmpCorner = new THREE.Vector3();

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Ray-vs-AABB slab intersection in collider local space (expanded by `pad` for sphere/capsule sweep).
 * Returns smallest t in [0, 1] or Infinity if no hit.
 */
function intersectSegmentBox(ox, oy, oz, dx, dy, dz, minX, maxX, minY, maxY, minZ, maxZ) {
  let tmin = 0.0;
  let tmax = 1.0;

  const checkAxis = (o, d, mn, mx) => {
    if (Math.abs(d) < 1e-8) {
      return o >= mn && o <= mx;
    }
    let t1 = (mn - o) / d;
    let t2 = (mx - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    return tmin <= tmax;
  };

  if (!checkAxis(ox, dx, minX, maxX)) return Infinity;
  if (!checkAxis(oy, dy, minY, maxY)) return Infinity;
  if (!checkAxis(oz, dz, minZ, maxZ)) return Infinity;
  return tmin;
}

/**
 * Exact 2D segment vs AABB TOI + outward normal in collider local XZ space.
 * Returns { t, nx, nz } when segment P(t) = (ox + t*dx, oz + t*dz) hits [minX,maxX]x[minZ,maxZ]
 * for t in [0, 1], or null otherwise.
 */
function intersectSegmentBox2D(ox, oz, dx, dz, minX, maxX, minZ, maxZ) {
  let tMin = 0;
  let tMax = 1;
  let hitNx = 0;
  let hitNz = 0;

  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    let nx = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      nx = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitNx = nx;
      hitNz = 0;
    }
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    let nz = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      nz = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitNx = 0;
      hitNz = nz;
    }
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (tMin < 0 || tMin > 1) return null;
  return { t: tMin, nx: hitNx, nz: hitNz };
}


export class BuildingColliderRegistry {
  constructor() {
    this.colliders = [];
    this.buildings = new Map();
    this.debugGroup = null;
    this.debugEnabled = false;
    this.cellSize = 8.0;
    this._spatialGrid = new Map();
    this._spatialDirty = true;
    this._queryStamp = 0;
    this.lastBroadphaseStats = { totalColliders: 0, candidateCount: 0, cellCount: 0 };
  }

  _gridKey(cx, cz) {
    return `${cx},${cz}`;
  }

  _rebuildSpatialIndex() {
    this._spatialGrid.clear();
    const cs = this.cellSize;
    for (let i = 0; i < this.colliders.length; i++) {
      const col = this.colliders[i];
      col._queryStamp = 0;
      const minCX = Math.floor(col.worldBox.min.x / cs);
      const maxCX = Math.floor(col.worldBox.max.x / cs);
      const minCZ = Math.floor(col.worldBox.min.z / cs);
      const maxCZ = Math.floor(col.worldBox.max.z / cs);
      for (let cx = minCX; cx <= maxCX; cx++) {
        for (let cz = minCZ; cz <= maxCZ; cz++) {
          const k = this._gridKey(cx, cz);
          let bucket = this._spatialGrid.get(k);
          if (!bucket) {
            bucket = [];
            this._spatialGrid.set(k, bucket);
          }
          bucket.push(col);
        }
      }
    }
    this._spatialDirty = false;
  }

  queryNearbyColliders(minX, maxX, minZ, maxZ) {
    if (this._spatialDirty) this._rebuildSpatialIndex();
    const cs = this.cellSize;
    const minCX = Math.floor(minX / cs);
    const maxCX = Math.floor(maxX / cs);
    const minCZ = Math.floor(minZ / cs);
    const maxCZ = Math.floor(maxZ / cs);
    const stamp = ++this._queryStamp;
    const out = [];
    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const bucket = this._spatialGrid.get(this._gridKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const col = bucket[i];
          if (col._queryStamp !== stamp) {
            col._queryStamp = stamp;
            out.push(col);
          }
        }
      }
    }
    this.lastBroadphaseStats = {
      totalColliders: this.colliders.length,
      candidateCount: out.length,
      cellCount: this._spatialGrid.size,
    };
    return out;
  }

  clear() {
    this.colliders.length = 0;
    this.buildings.clear();
    this._spatialGrid.clear();
    this._spatialDirty = true;
    if (this.debugGroup) {
      this.debugGroup.parent?.remove(this.debugGroup);
      this.debugGroup = null;
    }
  }

  /** Compiles an OBB collider directly from a real Three.js Mesh's geometry & matrixWorld. */
  registerSolidBox(mesh, buildingRoot, options = {}) {
    if (!mesh) return null;
    buildingRoot?.updateMatrixWorld?.(true);
    mesh.updateMatrixWorld?.(true);

    // Compute exact local bounding box from geometry (fallback to unit box [-0.5, 0.5])
    let lMinX = -0.5, lMaxX = 0.5, lMinY = -0.5, lMaxY = 0.5, lMinZ = -0.5, lMaxZ = 0.5;
    if (mesh.geometry) {
      if (!mesh.geometry.boundingBox && typeof mesh.geometry.computeBoundingBox === "function") {
        mesh.geometry.computeBoundingBox();
      }
      if (mesh.geometry.boundingBox) {
        const bb = mesh.geometry.boundingBox;
        lMinX = bb.min.x; lMaxX = bb.max.x;
        lMinY = bb.min.y; lMaxY = bb.max.y;
        lMinZ = bb.min.z; lMaxZ = bb.max.z;
      }
    }

    const col = {
      id: options.id || `col_${this.colliders.length + 1}`,
      buildingId: options.buildingId || buildingRoot?.userData?.buildingId || "world",
      partType: options.type || BuildingPartType.WALL,
      sourceMesh: mesh,
      buildingRoot: buildingRoot || mesh.parent || null,
      type: "OBB",
      localMin: new THREE.Vector3(lMinX, lMinY, lMinZ),
      localMax: new THREE.Vector3(lMaxX, lMaxY, lMaxZ),
      matrixWorld: new THREE.Matrix4(),
      invMatrixWorld: new THREE.Matrix4(),
      worldScale: new THREE.Vector3(1, 1, 1),
      worldBox: new THREE.Box3(),
      playerCollision: options.playerCollision !== false,
      cameraCollision: options.cameraCollision !== false,
      npcObstacle: options.npcObstacle !== false,
      walkable: options.walkable === true,
      ceilingCollision: options.ceilingCollision === true || options.type === BuildingPartType.CEILING || options.type === BuildingPartType.DOOR_HEADER || options.type === BuildingPartType.ROOF,
    };

    this._syncColliderTransform(col);
    this.colliders.push(col);
    this._spatialDirty = true;
    return col;
  }

  _syncColliderTransform(col) {
    if (!col?.sourceMesh) return;
    col.sourceMesh.updateMatrixWorld?.(true);
    col.matrixWorld.copy(col.sourceMesh.matrixWorld);
    col.invMatrixWorld.copy(col.matrixWorld).invert();

    // Extract world axis scales so sphere/capsule radius maps accurately into scaled local space!
    const e = col.matrixWorld.elements;
    const sx = Math.max(1e-4, Math.hypot(e[0], e[1], e[2]));
    const sy = Math.max(1e-4, Math.hypot(e[4], e[5], e[6]));
    const sz = Math.max(1e-4, Math.hypot(e[8], e[9], e[10]));
    col.worldScale.set(sx, sy, sz);

    // Compute world-space AABB broadphase from the 8 OBB corners
    col.worldBox.makeEmpty();
    const mn = col.localMin;
    const mx = col.localMax;
    for (let xi = 0; xi < 2; xi++) {
      for (let yi = 0; yi < 2; yi++) {
        for (let zi = 0; zi < 2; zi++) {
          _tmpCorner.set(xi ? mx.x : mn.x, yi ? mx.y : mn.y, zi ? mx.z : mn.z);
          _tmpCorner.applyMatrix4(col.matrixWorld);
          col.worldBox.expandByPoint(_tmpCorner);
        }
      }
    }
  }

  /** Registers an enterable or exterior building root and its interior bounds. */
  registerBuilding(buildingRoot, { id, label = "", interiorBounds = null } = {}) {
    if (!buildingRoot || !id) return null;
    buildingRoot.userData.buildingId = id;
    buildingRoot.updateMatrixWorld?.(true);
    const entry = { id, label, group: buildingRoot, interiorBounds };
    this.buildings.set(id, entry);
    return entry;
  }

  /** Recompiles cached OBB transforms after a building is moved, rotated, or scaled! */
  recompileBuilding(buildingRootOrId) {
    const id = typeof buildingRootOrId === "string"
      ? buildingRootOrId
      : buildingRootOrId?.userData?.buildingId;
    if (typeof buildingRootOrId !== "string") {
      buildingRootOrId?.updateMatrixWorld?.(true);
    } else {
      this.buildings.get(id)?.group?.updateMatrixWorld?.(true);
    }
    for (const col of this.colliders) {
      if (!id || col.buildingId === id || col.buildingRoot === buildingRootOrId) {
        this._syncColliderTransform(col);
      }
    }
    this._spatialDirty = true;
  }

  unregisterBuilding(buildingId) {
    this.buildings.delete(buildingId);
    for (let i = this.colliders.length - 1; i >= 0; i--) {
      if (this.colliders[i].buildingId === buildingId) {
        this.colliders.splice(i, 1);
      }
    }
    this._spatialDirty = true;
  }

  /** Exact world-to-local interior volume check (porch is strictly OUTSIDE interiorBounds!). */
  isInsideBuilding(building, playerWorldPos, hysteresis = 0) {
    if (!building?.group || !building?.interiorBounds) return false;
    building.group.updateMatrixWorld?.(true);
    _tmpLocal.copy(playerWorldPos);
    building.group.worldToLocal(_tmpLocal);
    const b = building.interiorBounds;
    return (
      _tmpLocal.x >= b.minX - hysteresis &&
      _tmpLocal.x <= b.maxX + hysteresis &&
      _tmpLocal.y >= b.minY - hysteresis &&
      _tmpLocal.y <= b.maxY + hysteresis &&
      _tmpLocal.z >= b.minZ - hysteresis &&
      _tmpLocal.z <= b.maxZ + hysteresis
    );
  }

  findContainingBuilding(playerWorldPos, previousBuildingId = null, hysteresis = 0.15) {
    for (const b of this.buildings.values()) {
      const pad = b.id === previousBuildingId ? hysteresis : 0;
      if (this.isInsideBuilding(b, playerWorldPos, pad)) return b;
    }
    return null;
  }

  /** Queries walkable building floors/porches/steps at (x, z) and combines with terrainQuery. */
  resolveWalkableSurface({
    x,
    z,
    currentFootY = 0,
    terrainQuery = null,
    maxStepHeight = 0.65,
    airborne = false,
  }) {
    if (airborne) return null;
    const candidates = [];
    if (typeof terrainQuery === "function") {
      const t = terrainQuery(x, z, currentFootY);
      if (t && t.valid) candidates.push({ y: t.y, surfaceId: t.surfaceId || "terrain", walkable: true });
    }

    const nearby = this.queryNearbyColliders(x - 0.2, x + 0.2, z - 0.2, z + 0.2);
    for (let i = 0; i < nearby.length; i++) {
      const col = nearby[i];
      if (!col.walkable) continue;
      if (x < col.worldBox.min.x - 0.1 || x > col.worldBox.max.x + 0.1 || z < col.worldBox.min.z - 0.1 || z > col.worldBox.max.z + 0.1) {
        continue;
      }
      // Test (x, currentFootY + 0.25, z) in collider local space
      _tmpLocal.set(x, currentFootY + 0.25, z).applyMatrix4(col.invMatrixWorld);
      if (
        _tmpLocal.x >= col.localMin.x && _tmpLocal.x <= col.localMax.x &&
        _tmpLocal.z >= col.localMin.z && _tmpLocal.z <= col.localMax.z
      ) {
        // Compute exact world top Y of this walkable surface
        _tmpV1.set(_tmpLocal.x, col.localMax.y, _tmpLocal.z).applyMatrix4(col.matrixWorld);
        candidates.push({ y: _tmpV1.y, surfaceId: col.id, walkable: true });
      }
    }

    const reachable = candidates.filter((s) => s.y <= currentFootY + maxStepHeight);
    if (!reachable.length) return null;
    reachable.sort((a, b) => b.y - a.y);
    return reachable[0];
  }

  /** Returns lowest ceiling/door-header/roof underside Y above `footY`, or Infinity if open sky. */
  queryCeilingHeight(x, z, footY, radius = 0.32) {
    let lowestY = Infinity;
    const nearby = this.queryNearbyColliders(x - radius, x + radius, z - radius, z + radius);
    for (let i = 0; i < nearby.length; i++) {
      const col = nearby[i];
      if (!col.ceilingCollision) continue;
      if (
        x + radius < col.worldBox.min.x || x - radius > col.worldBox.max.x ||
        z + radius < col.worldBox.min.z || z - radius > col.worldBox.max.z ||
        col.worldBox.max.y <= footY + 0.1
      ) {
        continue;
      }
      _tmpLocal.set(x, footY + 0.5, z).applyMatrix4(col.invMatrixWorld);
      const padX = radius / col.worldScale.x;
      const padZ = radius / col.worldScale.z;
      if (
        _tmpLocal.x >= col.localMin.x - padX && _tmpLocal.x <= col.localMax.x + padX &&
        _tmpLocal.z >= col.localMin.z - padZ && _tmpLocal.z <= col.localMax.z + padZ
      ) {
        _tmpV1.set(_tmpLocal.x, col.localMin.y, _tmpLocal.z).applyMatrix4(col.matrixWorld);
        if (_tmpV1.y > footY + 0.15 && _tmpV1.y < lowestY) {
          lowestY = _tmpV1.y;
        }
      }
    }
    return lowestY;
  }

  /**
   * Depenetrates capsule at `out` against `candidates` (handles initial overlap and final validation).
   */
  _depenetrateCapsule(out, candidates, radius, height, isNpc, contactSkin, maxIterations = 3) {
    const effR = radius + contactSkin;
    let collided = false;
    for (let iter = 0; iter < maxIterations; iter++) {
      let pushed = false;
      const footY = out.y;
      const headY = out.y + height;
      const midY = footY + height * 0.5;

      for (let i = 0; i < candidates.length; i++) {
        const col = candidates[i];
        if (isNpc ? !col.npcObstacle : !col.playerCollision) continue;
        if (col.walkable) continue;
        if (
          out.x + effR < col.worldBox.min.x || out.x - effR > col.worldBox.max.x ||
          out.z + effR < col.worldBox.min.z || out.z - effR > col.worldBox.max.z ||
          headY <= col.worldBox.min.y + 0.05 || footY >= col.worldBox.max.y - 0.08
        ) {
          continue;
        }

        _tmpLocal.set(out.x, midY, out.z).applyMatrix4(col.invMatrixWorld);
        const ry = (height * 0.45) / col.worldScale.y;
        if (_tmpLocal.y + ry <= col.localMin.y || _tmpLocal.y - ry >= col.localMax.y) {
          continue;
        }

        const cx = clamp(_tmpLocal.x, col.localMin.x, col.localMax.x);
        const cz = clamp(_tmpLocal.z, col.localMin.z, col.localMax.z);
        const dx = (_tmpLocal.x - cx) * col.worldScale.x;
        const dz = (_tmpLocal.z - cz) * col.worldScale.z;
        const d2 = dx * dx + dz * dz;

        if (d2 < effR * effR) {
          collided = true;
          pushed = true;
          let pushLX = 0;
          let pushLZ = 0;
          if (d2 > 1e-7) {
            const d = Math.sqrt(d2);
            const pen = effR - d;
            pushLX = ((dx / d) * pen) / col.worldScale.x;
            pushLZ = ((dz / d) * pen) / col.worldScale.z;
          } else {
            const dl = (_tmpLocal.x - col.localMin.x) * col.worldScale.x;
            const dr = (col.localMax.x - _tmpLocal.x) * col.worldScale.x;
            const dt = (_tmpLocal.z - col.localMin.z) * col.worldScale.z;
            const db = (col.localMax.z - _tmpLocal.z) * col.worldScale.z;
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) pushLX = -(dl + effR) / col.worldScale.x;
            else if (m === dr) pushLX = (dr + effR) / col.worldScale.x;
            else if (m === dt) pushLZ = -(dt + effR) / col.worldScale.z;
            else pushLZ = (db + effR) / col.worldScale.z;
          }
          _tmpPush.set(pushLX, 0, pushLZ);
          _tmpMat3.setFromMatrix4(col.matrixWorld);
          _tmpWorldPush.copy(_tmpPush).applyMatrix3(_tmpMat3);
          out.x += _tmpWorldPush.x;
          out.z += _tmpWorldPush.z;
        }
      }
      if (!pushed) break;
    }
    return collided;
  }

  /**
   * True Continuous TOI Swept Capsule Movement & Tangential Wall-Slide Solver (RISK-001 + RISK-007).
   * Uses 2D spatial hash broadphase and exact OBB Minkowski-expanded slab TOI raycasts so characters
   * NEVER tunnel through thin or rotated walls even under 100ms frame spikes.
   */
  resolveCapsuleMovement({
    currentPosition,
    desiredMovement,
    radius = 0.38,
    height = 1.42,
    isNpc = false,
    maxIterations = 4,
    contactSkin = 0.025,
  }) {
    const out = currentPosition.clone();
    const effR = radius + contactSkin;
    const minX = Math.min(out.x, out.x + desiredMovement.x) - effR - 0.5;
    const maxX = Math.max(out.x, out.x + desiredMovement.x) + effR + 0.5;
    const minZ = Math.min(out.z, out.z + desiredMovement.z) - effR - 0.5;
    const maxZ = Math.max(out.z, out.z + desiredMovement.z) + effR + 0.5;
    const candidates = this.queryNearbyColliders(minX, maxX, minZ, maxZ);

    let collided = false;
    let slideCount = 0;

    // 1. Recover from any initial penetration first
    if (this._depenetrateCapsule(out, candidates, radius, height, isNpc, contactSkin, 3)) {
      collided = true;
    }

    // 2. Continuous TOI sweep + tangential slide loop
    let remX = desiredMovement.x;
    let remZ = desiredMovement.z;
    const footY = out.y;
    const headY = out.y + height;
    const midY = footY + height * 0.5;

    for (let slide = 0; slide < maxIterations; slide++) {
      const remLen = Math.hypot(remX, remZ);
      if (remLen < 1e-5) break;

      let bestT = 1.0;
      let hitNx = 0;
      let hitNz = 0;
      let anyHit = false;

      const segMinX = Math.min(out.x, out.x + remX) - effR;
      const segMaxX = Math.max(out.x, out.x + remX) + effR;
      const segMinZ = Math.min(out.z, out.z + remZ) - effR;
      const segMaxZ = Math.max(out.z, out.z + remZ) + effR;

      for (let i = 0; i < candidates.length; i++) {
        const col = candidates[i];
        if (isNpc ? !col.npcObstacle : !col.playerCollision) continue;
        if (col.walkable) continue;
        if (
          segMaxX < col.worldBox.min.x || segMinX > col.worldBox.max.x ||
          segMaxZ < col.worldBox.min.z || segMinZ > col.worldBox.max.z ||
          headY <= col.worldBox.min.y + 0.05 || footY >= col.worldBox.max.y - 0.08
        ) {
          continue;
        }

        _tmpLocalOrig.set(out.x, midY, out.z).applyMatrix4(col.invMatrixWorld);
        const ry = (height * 0.45) / col.worldScale.y;
        if (_tmpLocalOrig.y + ry <= col.localMin.y || _tmpLocalOrig.y - ry >= col.localMax.y) {
          continue;
        }

        _tmpV2.set(out.x + remX, midY, out.z + remZ).applyMatrix4(col.invMatrixWorld);
        _tmpLocalDir.subVectors(_tmpV2, _tmpLocalOrig);

        const rx = effR / col.worldScale.x;
        const rz = effR / col.worldScale.z;

        const hit = intersectSegmentBox2D(
          _tmpLocalOrig.x, _tmpLocalOrig.z,
          _tmpLocalDir.x, _tmpLocalDir.z,
          col.localMin.x - rx, col.localMax.x + rx,
          col.localMin.z - rz, col.localMax.z + rz
        );

        if (hit && hit.t < bestT) {
          _tmpPush.set(hit.nx, 0, hit.nz);
          _tmpMat3.setFromMatrix4(col.matrixWorld);
          _tmpWorldPush.copy(_tmpPush).applyMatrix3(_tmpMat3);
          const nLen = Math.hypot(_tmpWorldPush.x, _tmpWorldPush.z);
          if (nLen > 1e-6) {
            bestT = hit.t;
            hitNx = _tmpWorldPush.x / nLen;
            hitNz = _tmpWorldPush.z / nLen;
            anyHit = true;
          }
        }
      }

      if (!anyHit) {
        out.x += remX;
        out.z += remZ;
        break;
      }

      collided = true;
      slideCount += 1;
      const skinT = Math.min(bestT, 0.004 / Math.max(0.001, remLen));
      const travelT = Math.max(0, bestT - skinT);
      out.x += remX * travelT;
      out.z += remZ * travelT;

      const leftT = Math.max(0, 1 - bestT);
      let leftX = remX * leftT;
      let leftZ = remZ * leftT;
      const into = leftX * hitNx + leftZ * hitNz;
      if (into < 0) {
        leftX -= into * hitNx;
        leftZ -= into * hitNz;
      }
      out.x += hitNx * 0.003;
      out.z += hitNz * 0.003;
      remX = leftX;
      remZ = leftZ;
    }

    // 3. Final overlap validation
    if (this._depenetrateCapsule(out, candidates, radius, height, isNpc, contactSkin, 2)) {
      collided = true;
    }

    return { position: out, collided, slideCount, candidateCount: candidates.length };
  }

  /**
   * Swept-sphere camera collision against all CAMERA_SOLID OBBs:
   * - Immediate inward correction (zero wall clipping!)
   * - Smooth outward recovery
   * - Final sphere validation (no forced minimum distance pushing back into walls)
   */
  resolveCameraPosition({
    anchor,
    desiredPosition,
    previousPosition,
    dt = 1 / 60,
    radius = 0.20,
    contactSkin = 0.08,
    recoverySpeed = 8.0,
  }) {
    _tmpV1.subVectors(desiredPosition, anchor);
    const fullDist = _tmpV1.length();
    if (fullDist < 1e-4) return { position: anchor.clone(), hit: false, hitDistance: 0 };

    let bestT = 1.0;
    let hit = false;

    // Broadphase bounding box of camera segment
    _tmpBox.makeEmpty().expandByPoint(anchor).expandByPoint(desiredPosition);
    _tmpBox.expandByScalar(radius + contactSkin + 0.1);

    const nearby = this.queryNearbyColliders(_tmpBox.min.x, _tmpBox.max.x, _tmpBox.min.z, _tmpBox.max.z);
    for (let i = 0; i < nearby.length; i++) {
      const col = nearby[i];
      if (!col.cameraCollision) continue;
      if (!_tmpBox.intersectsBox(col.worldBox)) continue;

      _tmpLocalOrig.copy(anchor).applyMatrix4(col.invMatrixWorld);
      _tmpV2.copy(desiredPosition).applyMatrix4(col.invMatrixWorld);
      _tmpLocalDir.subVectors(_tmpV2, _tmpLocalOrig);

      const px = radius / col.worldScale.x;
      const py = radius / col.worldScale.y;
      const pz = radius / col.worldScale.z;

      const t = intersectSegmentBox(
        _tmpLocalOrig.x, _tmpLocalOrig.y, _tmpLocalOrig.z,
        _tmpLocalDir.x, _tmpLocalDir.y, _tmpLocalDir.z,
        col.localMin.x - px, col.localMax.x + px,
        col.localMin.y - py, col.localMax.y + py,
        col.localMin.z - pz, col.localMax.z + pz
      );

      if (t < bestT && t > 0.001) {
        bestT = t;
        hit = true;
      }
    }

    const dir = _tmpV1.divideScalar(fullDist);
    const hitDist = bestT * fullDist;
    const allowedDist = hit ? Math.max(0.05, hitDist - contactSkin) : fullDist;
    const oldDist = previousPosition ? previousPosition.distanceTo(anchor) : allowedDist;

    // Immediate inward pull, smooth outward recovery
    const nextDist = allowedDist < oldDist
      ? allowedDist
      : oldDist + (allowedDist - oldDist) * (1 - Math.exp(-recoverySpeed * Math.max(0.001, dt)));

    const finalDist = Math.min(nextDist, allowedDist);
    const result = anchor.clone().addScaledVector(dir, finalDist);
    return { position: result, hit, hitDistance: hitDist, allowedDistance: allowedDist };
  }

  /** F8 Development-Only Collider Wireframe Overlay (zero production assets). */
  toggleDebug(scene) {
    this.debugEnabled = !this.debugEnabled;
    if (!this.debugEnabled) {
      if (this.debugGroup) {
        this.debugGroup.parent?.remove(this.debugGroup);
        this.debugGroup = null;
      }
      return false;
    }
    if (!scene) return true;
    const g = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const matWall = new THREE.MeshBasicMaterial({ color: 0xff3b3b, wireframe: true, transparent: true, opacity: 0.75 });
    const matFurn = new THREE.MeshBasicMaterial({ color: 0xffa726, wireframe: true, transparent: true, opacity: 0.75 });
    const matFloor = new THREE.MeshBasicMaterial({ color: 0x34d399, wireframe: true, transparent: true, opacity: 0.75 });
    const matRoom = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.6 });

    for (const col of this.colliders) {
      const sz = new THREE.Vector3().subVectors(col.localMax, col.localMin);
      const center = new THREE.Vector3().addVectors(col.localMin, col.localMax).multiplyScalar(0.5);
      const mat = col.walkable ? matFloor : (col.partType === BuildingPartType.WALL || col.partType === BuildingPartType.DOOR_FRAME || col.partType === BuildingPartType.COLUMN ? matWall : matFurn);
      const m = new THREE.Mesh(boxGeo, mat);
      const localMat = new THREE.Matrix4().compose(center, new THREE.Quaternion(), sz);
      m.applyMatrix4(new THREE.Matrix4().multiplyMatrices(col.matrixWorld, localMat));
      g.add(m);
    }
    for (const b of this.buildings.values()) {
      if (!b.interiorBounds || !b.group) continue;
      const ib = b.interiorBounds;
      const sz = new THREE.Vector3(ib.maxX - ib.minX, ib.maxY - ib.minY, ib.maxZ - ib.minZ);
      const c = new THREE.Vector3((ib.minX + ib.maxX) * 0.5, (ib.minY + ib.maxY) * 0.5, (ib.minZ + ib.maxZ) * 0.5);
      const m = new THREE.Mesh(boxGeo, matRoom);
      const localMat = new THREE.Matrix4().compose(c, new THREE.Quaternion(), sz);
      m.applyMatrix4(new THREE.Matrix4().multiplyMatrices(b.group.matrixWorld, localMat));
      g.add(m);
    }
    this.debugGroup = g;
    scene.add(g);
    return true;
  }
}

export const buildingColliders = new BuildingColliderRegistry();
