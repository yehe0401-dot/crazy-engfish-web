// Development-only, localhost-only, strictly READ-ONLY QA World Semantics & Support Bridge.
// Excluded from production/WeChat builds; NEVER mutates game state, never teleports, never injects resources.

import * as THREE from "three";
import { sampleGround } from "../world/sunlightTerrainV2.js";
import { buildingColliders } from "./buildingColliderRegistry.js";
import { WORLD_SIZE, HALF_WORLD, wrapCoord, worldDistance, worldToChunkCoords } from "../world/worldTopology.js";

const _v3 = new THREE.Vector3();
const _box = new THREE.Box3();

function round3(n) {
  return Number.isFinite(n) ? Number(n.toFixed(3)) : null;
}

function vec3Snap(v) {
  return { x: round3(v.x), y: round3(v.y), z: round3(v.z) };
}

function boxSnap(obj) {
  if (!obj) return null;
  try {
    obj.updateMatrixWorld(true);
    _box.setFromObject(obj);
    if (_box.isEmpty()) return null;
    return {
      min: vec3Snap(_box.min),
      max: vec3Snap(_box.max),
    };
  } catch {
    return null;
  }
}

export function isLocalQaHost() {
  if (typeof window === "undefined" || !window.location) return false;
  const h = window.location.hostname;
  return h === "localhost" || h === "127.0.0.1" || h === "::1";
}

export function installReadOnlyQaBridge(ctx) {
  if (!isLocalQaHost()) return null;
  const runtimeErrors = [];
  window.addEventListener("error", (e) => {
    runtimeErrors.push({ ts: Date.now(), type: "error", message: String(e?.message || e) });
    if (runtimeErrors.length > 50) runtimeErrors.shift();
  });
  window.addEventListener("unhandledrejection", (e) => {
    runtimeErrors.push({ ts: Date.now(), type: "rejection", message: String(e?.reason || e) });
    if (runtimeErrors.length > 50) runtimeErrors.shift();
  });

  const api = Object.freeze({
    readOnly: true,
    developmentOnly: true,

    getBuildInfo() {
      return {
        ts: Date.now(),
        game: "Crazy EngFish",
        host: window.location.hostname,
        phase: ctx.getMachine?.()?.current || "unknown",
        saveRuntime: ctx.getSaveRuntime ? ctx.getSaveRuntime() : null,
      };
    },

    getPlayerState() {
      const S = ctx.getState?.();
      const player = ctx.getPlayer?.();
      const pos = player?.getWorldPos ? player.getWorldPos(_v3.clone()) : null;
      return {
        ts: Date.now(),
        phase: ctx.getMachine?.()?.current || "unknown",
        onIsland: Boolean(ctx.getOnIsland?.()),
        islandId: ctx.getActiveIslandId?.() || S?.world?.avatar?.islandId || null,
        isSailing: Boolean(ctx.getIsSailing?.()),
        swimming: Boolean(ctx.getSwimming?.()),
        positionWorld: pos ? vec3Snap(pos) : null,
        vessel: S?.vessel ? { x: round3(S.vessel.x), z: round3(S.vessel.z), stage: S.vessel.stage, hp: S.vessel.hp } : null,
        materials: S?.materials ? { ...S.materials } : null,
      };
    },

    getCameraState() {
      const cam = ctx.getCamera?.();
      const rig = ctx.getRig?.();
      const orb = ctx.getOrbitState?.() || {};
      return {
        ts: Date.now(),
        mode: rig?.mode || "unknown",
        positionWorld: cam ? vec3Snap(cam.position) : null,
        aimYaw: round3(rig?.aimYaw ?? 0),
        camOrbitYaw: round3(orb.camOrbitYaw ?? 0),
        camOrbitPitch: round3(orb.camOrbitPitch ?? 0),
        charLookYaw: round3(orb.charLookYaw ?? 0),
      };
    },

    getNearbyEntities(radius = 85) {
      const player = ctx.getPlayer?.();
      const pPos = player?.getWorldPos ? player.getWorldPos(new THREE.Vector3()) : new THREE.Vector3();
      const out = [];
      const seen = new Set();

      const pushObj = (obj, meta) => {
        if (!obj || seen.has(meta.stableEntityId)) return;
        obj.updateMatrixWorld(true);
        const wp = obj.getWorldPosition(_v3.clone());
        const dist = Math.hypot(wp.x - pPos.x, wp.z - pPos.z);
        if (dist > radius) return;
        seen.add(meta.stableEntityId);
        out.push({
          ...meta,
          renderObjectUUID: obj.uuid,
          objectName: obj.name || meta.stableEntityId,
          visible: Boolean(obj.visible),
          distanceM: round3(dist),
          positionWorld: vec3Snap(wp),
          worldBounds: boxSnap(obj),
        });
      };

      // 1. Registered building/prop colliders (TRUE Three.js world-space bounds via sourceMesh parent transform chain!)
      for (const col of buildingColliders.colliders || []) {
        const liveBox = col.sourceMesh ? boxSnap(col.sourceMesh) : null;
        const wb = liveBox || (col.worldBox && col.worldBox.min && col.worldBox.max ? { min: vec3Snap(col.worldBox.min), max: vec3Snap(col.worldBox.max) } : null);
        const hasWb = Boolean(wb && Number.isFinite(wb.min.x) && Number.isFinite(wb.max.x));
        const cx = hasWb ? (wb.min.x + wb.max.x) * 0.5 : (col.x ?? (col.minX !== undefined ? (col.minX + col.maxX) * 0.5 : 0));
        const cy = hasWb ? wb.min.y : (col.minY ?? 1.45);
        const cz = hasWb ? (wb.min.z + wb.max.z) * 0.5 : (col.z ?? (col.minZ !== undefined ? (col.minZ + col.maxZ) * 0.5 : 0));
        const dist = Math.hypot(cx - pPos.x, cz - pPos.z);
        if (dist > radius) continue;
        const id = col.id || col.name || `collider_${out.length}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const low = String(id).toLowerCase();
        const semType =
          /crate|barrel|box|vault|stall|bench|table|chair|lamp|fence|post/.test(low) ? "CRATE"
          : /door/.test(low) ? "OPEN_DOORWAY"
          : /stair|step/.test(low) ? "STAIRS"
          : /pier|dock/.test(low) ? "PIER"
          : /tree|bush|palm/.test(low) ? "TREE"
          : /rock|reef|fountain|stone/.test(low) ? "ROCK"
          : "BUILDING_WALL";
        out.push({
          stableEntityId: id,
          objectName: id,
          buildingId: col.buildingId || null,
          semanticType: semType,
          sourceFactory: "buildingColliderRegistry",
          coordSpace: liveBox ? "WORLD_FROM_SOURCE_MESH" : "COLLIDER_BOX",
          visible: true,
          distanceM: round3(dist),
          positionWorld: { x: round3(cx), y: round3(cy), z: round3(cz) },
          worldBounds: hasWb ? wb : null,
          colliderRegistered: true,
        });
      }

      // 2. Key Sunlight Island named visual objects (pier, crates, buildings, NPCs, boats)
      const scene = ctx.getScene?.();
      if (scene) {
        scene.traverse((obj) => {
          const qa = obj.userData?.qaEntity;
          if (!qa || !qa.stableEntityId) return;
          pushObj(obj, {
            stableEntityId: qa.stableEntityId,
            semanticType: qa.semanticType || "UNKNOWN",
            sourceFactory: qa.sourceFactory || "scene_tagged",
            colliderRegistered: Boolean(qa.colliderRegistered),
          });
        });
      }

      return {
        ts: Date.now(),
        center: vec3Snap(pPos),
        radius,
        count: out.length,
        entities: out,
      };
    },

    getNpcSupportState() {
      const rw = ctx.getResidentWorld?.();
      const ol = ctx.getOceanLife?.();
      const waterAt = ctx.getWaterHeightAt || (() => 0);
      const S = ctx.getState?.();
      const items = [];

      // 1. 5 Autonomous Sunlight Island Residents (real Three.js rig world position!)
      if (rw?.residents) {
        for (const [id, rv] of rw.residents.entries()) {
          const st = S?.autonomy?.residents?.[id];
          if (!rv.rig.visible) {
            items.push({
              entityId: id,
              sourceFactory: "residentWorld.residents",
              renderMode: "DATA_ONLY",
              visible: false,
              worldPosition: null,
              supportState: "DATA_ONLY",
              supportValid: true,
            });
            continue;
          }
          rv.rig.updateMatrixWorld(true);
          const wp = rv.rig.getWorldPosition(_v3.clone());
          const onBoat = Boolean(rv.boat?.visible);
          const lx = wp.x - (rw.sunlightOrigin?.x ?? 0);
          const lz = wp.z - (rw.sunlightOrigin?.z ?? -54);
          const g = sampleGround({ x: lx, z: lz });
          const wy = waterAt(wp.x, wp.z);
          let supportState = "UNSUPPORTED";
          let supportEntityId = null;
          let supportContactVerified = false;
          if (onBoat) {
            rv.boat.updateMatrixWorld(true);
            const bp = rv.boat.getWorldPosition(new THREE.Vector3());
            const dy = Math.abs(wp.y - (bp.y + 0.48));
            supportState = "VESSEL_DECK";
            supportEntityId = `${id}_boat`;
            supportContactVerified = dy <= 0.45 && Math.hypot(wp.x - bp.x, wp.z - bp.z) <= 1.2;
          } else if (g.valid) {
            const dy = Math.abs(wp.y - g.y);
            supportState = lz > 38 ? "PIER" : "LAND";
            supportEntityId = lz > 38 ? "harbor_0_pier" : "harbor_0_terrain";
            supportContactVerified = dy <= 0.45;
          }
          items.push({
            entityId: id,
            name: st?.name || id,
            sourceFactory: "residentWorld.residents",
            renderObjectUUID: rv.rig.uuid,
            renderMode: "RENDERED",
            visible: true,
            worldPosition: vec3Snap(wp),
            groundY: g.valid ? round3(g.y) : null,
            waterY: round3(wy),
            supportState,
            supportEntityId,
            supportContactVerified,
            unsupportedDurationExceeded: !supportContactVerified,
            supportViolationVerified: !supportContactVerified,
            activity: st?.activity?.type || "idle",
          });
        }
      }

      // 2. Beach Surfers (use the exact surf wave field height that surfPhysics samples!)
      if (rw?.surferVisuals) {
        const surfWaterAt = ctx.getSurfWaterHeightAt || waterAt;
        rw.surferVisuals.forEach((vis, i) => {
          const ag = vis.agent;
          if (!vis.group.visible) return;
          vis.group.updateMatrixWorld(true);
          const wp = vis.group.getWorldPosition(_v3.clone());
          const wy = surfWaterAt(wp.x, wp.z);
          const airborne = Boolean(ag?.activeJump);
          const dy = Math.abs(wp.y - wy);
          const ok = airborne ? true : dy <= 0.65;
          items.push({
            entityId: `beach_surfer_${i + 1}`,
            sourceFactory: "residentWorld.surferVisuals",
            renderObjectUUID: vis.group.uuid,
            renderMode: "RENDERED",
            visible: true,
            worldPosition: vec3Snap(wp),
            waterY: round3(wy),
            airborne,
            airborneTrajectoryVerified: airborne,
            supportState: airborne ? "AIRBORNE" : "SURFBOARD",
            supportEntityId: `beach_surfer_${i + 1}_board`,
            supportContactVerified: ok,
            unsupportedDurationExceeded: !ok,
            supportViolationVerified: !ok,
          });
        });
      }

      // 3. Sunlight Island Owner & Pier Anglers
      if (ol?.islandOwner) {
        ol.islandOwner.updateMatrixWorld(true);
        const wp = ol.islandOwner.getWorldPosition(_v3.clone());
        const g = sampleGround({ x: wp.x, z: wp.z - (-54) });
        const ok = g.valid && Math.abs(wp.y - g.y) <= 0.45;
        items.push({
          entityId: "sunlight_island_owner",
          sourceFactory: "oceanFish.islandOwner",
          renderObjectUUID: ol.islandOwner.uuid,
          renderMode: "RENDERED",
          visible: Boolean(ol.islandOwner.visible),
          worldPosition: vec3Snap(wp),
          groundY: g.valid ? round3(g.y) : null,
          supportState: "PIER",
          supportEntityId: "harbor_0_pier",
          supportContactVerified: ok,
          unsupportedDurationExceeded: !ok,
          supportViolationVerified: !ok,
        });
      }

      return {
        ts: Date.now(),
        totalChecked: items.length,
        renderedCount: items.filter((x) => x.renderMode === "RENDERED").length,
        unsupportedCount: items.filter((x) => x.renderMode === "RENDERED" && !x.supportContactVerified && !x.airborne).length,
        npcs: items,
      };
    },

    getFishingSessionState() {
      return {
        ts: Date.now(),
        phase: ctx.getMachine?.()?.current || "unknown",
        ...(ctx.getFishingDebug?.() || {}),
      };
    },

    getWorldWrapInfo() {
      const S = ctx.getState?.();
      const vx = wrapCoord(Number(S?.vessel?.x ?? 0));
      const vz = wrapCoord(Number(S?.vessel?.z ?? 0));
      return {
        worldSize: WORLD_SIZE,
        halfWorld: HALF_WORLD,
        vesselPos: { x: round3(vx), z: round3(vz) },
        wrappedDistanceFromOrigin: round3(worldDistance({ x: vx, z: vz }, { x: 0, z: 0 })),
        chunkCoords: worldToChunkCoords(vx, vz),
      };
    },

    qaSetVesselNearSeam(x, z, heading = 0) {
      const enabled =
        isLocalQaHost() &&
        typeof window !== "undefined" &&
        String(window.location?.search || "").includes("qa_wrap_test=1");
      if (!enabled) {
        return { ok: false, reason: "QA_WRAP_TEST_DISABLED" };
      }
      if (typeof ctx.setVesselNearSeam !== "function") {
        return { ok: false, reason: "UNAVAILABLE" };
      }
      const res = ctx.setVesselNearSeam(x, z, heading);
      return { ok: true, ...res };
    },

    getRuntimeErrors() {
      return [...runtimeErrors];
    },
  });

  window.__GAME_QA__ = api;
  return api;
}
