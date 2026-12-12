// 3D World Representation for Island Management & Resident Autonomy V1:
// - Reuses shared buildCuteAnimalRig for 5 autonomous Sunlight Island residents
// - Walks along SUNLIGHT_WALK_NODES + sampleGround (follows stairs/ramps, never clips walls/cliffs)
// - Shared departure boat visual when a resident is on an active sea trip (hides beyond visible sea range)
// - 5 real world Ore Veins (rock, bedrock, crystal, iron, nature) reusing DodecahedronGeometry
// - Sunlight Test Fish Farm pen visual
// - Max 2 simultaneous projected overhead speech bubbles

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { ANIMAL_SKINS, buildCuteAnimalRig } from "../player/playerController.js";
import {
  ORE_TYPES,
  WORLD_MINES,
  SUNLIGHT_ACTIVITY_SLOTS,
  SUNLIGHT_WALK_NODES,
  RESIDENT_DEFINITIONS,
} from "../data/islandManagementData.js";
import { sampleGround, SUNLIGHT_BLANK_FLAT_MODE, CENTRAL_CONTINENT_DEV_FOCUS } from "./sunlightTerrainV2.js";
import { buildingColliders } from "../systems/buildingColliderRegistry.js";
import { SUNLIGHT_SURFERS, createSurferAgent, stepBeachSurfers } from "../systems/surfPhysics.js";

const SLOT_BY_ID = Object.fromEntries(SUNLIGHT_ACTIVITY_SLOTS.map((s) => [s.id, s]));

function findNodePath(fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey) return [toKey || "plaza_south"];
  const queue = [[fromKey]];
  const visited = new Set([fromKey]);
  while (queue.length) {
    const path = queue.shift();
    const last = path[path.length - 1];
    const node = SUNLIGHT_WALK_NODES[last];
    if (!node) continue;
    for (const next of node.neighbors) {
      if (next === toKey) return [...path, next];
      if (!visited.has(next)) {
        visited.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return [toKey];
}

function nearestWalkNode(x, z) {
  let bestKey = "plaza_south";
  let bestD = Infinity;
  for (const [k, n] of Object.entries(SUNLIGHT_WALK_NODES)) {
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bestD) {
      bestD = d;
      bestKey = k;
    }
  }
  return bestKey;
}

export class ResidentWorldManager {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.sunlightGroup = new THREE.Group();
    this.sunlightOrigin = { x: 0, y: 0, z: -54 };
    this.sunlightGroup.position.set(this.sunlightOrigin.x, this.sunlightOrigin.y, this.sunlightOrigin.z);
    this.root.add(this.sunlightGroup);

    this.residents = new Map();
    this.mines = [];
    this.fishFarmMesh = null;
    this.bubbles = [];
    this.beachSurfers = [];
    this.surferVisuals = [];
    if (!SUNLIGHT_BLANK_FLAT_MODE) {
      this._initBeachSurfers(); // { residentId, text, expiresAt, el }
    }
    this.bubbleLayer = typeof document !== "undefined" ? document.getElementById("resident-bubble-layer") : null;
    this._tmpVec = new THREE.Vector3();

    this._buildMines();
    if (!SUNLIGHT_BLANK_FLAT_MODE) {
      this._buildTestFishFarm();
      this._buildResidents();
    }
  }

  _buildMines() {
    const grad = getToonGradient();
    const rockGeo = new THREE.DodecahedronGeometry(1.55, 0);
    const crystalGeo = new THREE.OctahedronGeometry(0.55, 0);

    for (const def of WORLD_MINES) {
      if (CENTRAL_CONTINENT_DEV_FOCUS || (SUNLIGHT_BLANK_FLAT_MODE && def.onIsland)) continue;
      const ore = ORE_TYPES[def.type] || ORE_TYPES.rock;
      const grp = new THREE.Group();
      const base = new THREE.Mesh(rockGeo, new THREE.MeshToonMaterial({ color: ore.color, gradientMap: grad }));
      base.scale.set(1.2, 0.85, 1.1);
      grp.add(base);

      const cMat = new THREE.MeshToonMaterial({ color: ore.crystalColor, gradientMap: grad, emissive: ore.crystalColor, emissiveIntensity: 0.18 });
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(crystalGeo, cMat);
        const a = (i / 3) * Math.PI * 2;
        c.position.set(Math.cos(a) * 0.72, 0.95, Math.sin(a) * 0.72);
        c.rotation.set(0.25 * i, a, 0.2);
        grp.add(c);
      }

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.85, 2.25, 20),
        new THREE.MeshBasicMaterial({ color: ore.crystalColor, side: THREE.DoubleSide, transparent: true, opacity: 0.62 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.35;
      grp.add(ring);

      grp.position.set(def.position.x, def.position.y, def.position.z);
      (def.onIsland ? this.sunlightGroup : this.root).add(grp);
      this.mines.push({ def, group: grp, ring });
    }
  }

  _buildTestFishFarm() {
    const grad = getToonGradient();
    const grp = new THREE.Group();
    const frameMat = new THREE.MeshToonMaterial({ color: 0x7c5333, gradientMap: grad });
    const netMat = new THREE.MeshBasicMaterial({ color: 0x5be8c8, transparent: true, opacity: 0.28, side: THREE.DoubleSide });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 3.8), frameMat);
    frame.position.y = 0.05;
    const net = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), netMat);
    net.rotation.x = -Math.PI / 2;
    net.position.y = 0.16;
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: 0x7df5a8 }));
    beacon.position.set(0, 1.35, 0);
    grp.add(frame, net, beacon);
    grp.position.set(-10.5, 0.32, 38.5);
    this.sunlightGroup.add(grp);
    this.fishFarmMesh = grp;
  }

  _buildResidents() {
    const grad = getToonGradient();
    const boatHullGeo = new THREE.BoxGeometry(1.5, 0.6, 3.4);

    for (let i = 0; i < RESIDENT_DEFINITIONS.length; i++) {
      const def = RESIDENT_DEFINITIONS[i];
      const baseSkin = ANIMAL_SKINS[def.skinIndex % ANIMAL_SKINS.length];
      const rig = buildCuteAnimalRig({
        ...baseSkin,
        tunic: def.tunic,
        cap: def.cap,
        scarf: def.scarf,
      });
      rig.scale.setScalar(1.08);
      rig.name = `resident_${def.id}`;
      rig.userData.qaEntity = {
        stableEntityId: def.id,
        semanticType: "NPC",
        sourceFactory: "residentWorld.residents",
        colliderRegistered: false,
      };
      const slot = SUNLIGHT_ACTIVITY_SLOTS[i % SUNLIGHT_ACTIVITY_SLOTS.length];
      const g0 = sampleGround({ x: slot.position.x, z: slot.position.z });
      rig.position.set(slot.position.x, g0.valid ? g0.y : slot.position.y, slot.position.z);
      this.sunlightGroup.add(rig);

      const boat = new THREE.Group();
      boat.name = `resident_boat_${def.id}`;
      boat.userData.qaEntity = {
        stableEntityId: `${def.id}_boat`,
        semanticType: "VESSEL_DECK",
        sourceFactory: "residentWorld.residents",
        colliderRegistered: false,
      };
      const hull = new THREE.Mesh(boatHullGeo, new THREE.MeshToonMaterial({ color: def.tunic, gradientMap: grad }));
      hull.position.y = 0.2;
      boat.add(hull);
      boat.visible = false;
      this.root.add(boat);

      // Lightweight fishing rod + dynamic water-surface line + bobber (visible only during outer-reef shore_fishing)
      const rodPivot = new THREE.Group();
      rodPivot.position.set(0.28, 0.85, -0.18);
      const rodMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.024, 3.2, 6),
        new THREE.MeshToonMaterial({ color: 0x8a5e34, gradientMap: grad })
      );
      rodMesh.position.set(0, 0.90, -1.18);
      rodMesh.rotation.x = -0.95;
      rodPivot.add(rodMesh);
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 1.85, -2.45),
        new THREE.Vector3(0, -1.2, -5.5),
      ]);
      const lineMesh = new THREE.Line(
        lineGeo,
        new THREE.LineBasicMaterial({ color: 0xdff5ff, transparent: true, opacity: 0.65 })
      );
      lineMesh.frustumCulled = false;
      rodPivot.add(lineMesh);
      const bobberMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff5a5a })
      );
      bobberMesh.position.set(0, -1.2, -5.5);
      rodPivot.add(bobberMesh);
      rodPivot.visible = false;
      rig.add(rodPivot);

      this.residents.set(def.id, {
        def,
        rig,
        boat,
        rodPivot,
        lineMesh,
        bobberMesh,
        waterPt: new THREE.Vector3(),
        currentNode: slot.node || "plaza_south",
        targetSlotId: slot.id,
        waypoints: [],
        walkPhase: i * 1.3,
        facingYaw: slot.yaw || 0,
      });
    }
  }

  showBubble(residentId, text, durationMs = 4800) {
    if (!this.bubbleLayer || !text) return;
    const now = Date.now();
    // Replace existing bubble for same resident or enforce max 2 simultaneous bubbles
    const existingIdx = this.bubbles.findIndex((b) => b.residentId === residentId);
    if (existingIdx >= 0) {
      this.bubbles[existingIdx].el.remove();
      this.bubbles.splice(existingIdx, 1);
    }
    while (this.bubbles.length >= 2) {
      const oldest = this.bubbles.shift();
      oldest.el.remove();
    }
    const def = RESIDENT_DEFINITIONS.find((r) => r.id === residentId);
    const el = document.createElement("div");
    el.className = "kf-res-bubble";
    el.innerHTML = `<span class="kf-rb-name">${def?.name?.split(" ")[0] || "岛民"}</span><span class="kf-rb-text"></span>`;
    el.querySelector(".kf-rb-text").textContent = text;
    this.bubbleLayer.appendChild(el);
    this.bubbles.push({ residentId, text, expiresAt: now + durationMs, el });
  }

  getNearbyInteractable(S, actorPos, onIsland) {
    if (!actorPos) return null;
    // 1. Check nearby Ore Veins
    for (const m of this.mines) {
      if (m.def.onIsland && !onIsland) continue;
      if (!m.def.onIsland && onIsland) continue;
      m.group.getWorldPosition(this._tmpVec);
      const dist = Math.hypot(actorPos.x - this._tmpVec.x, actorPos.z - this._tmpVec.z);
      if (dist <= (onIsland ? 3.2 : 11.5)) {
        return { kind: "mine", mine: m.def, dist };
      }
    }
    // 2. Check Sunlight Test Fish Farm
    if (onIsland && this.fishFarmMesh) {
      this.fishFarmMesh.getWorldPosition(this._tmpVec);
      const dist = Math.hypot(actorPos.x - this._tmpVec.x, actorPos.z - this._tmpVec.z);
      if (dist <= 3.2) {
        return { kind: "fish_farm", islandId: "harbor_0", dist };
      }
    }
    // 3. Check nearby autonomous resident on Sunlight Island
    if (onIsland) {
      let best = null;
      let bestD = 2.6;
      for (const [id, r] of this.residents.entries()) {
        if (!r.rig.visible) continue;
        r.rig.getWorldPosition(this._tmpVec);
        const d = Math.hypot(actorPos.x - this._tmpVec.x, actorPos.z - this._tmpVec.z);
        if (d <= bestD) {
          bestD = d;
          best = { kind: "resident", residentId: id, def: r.def, dist: d, activity: S.autonomy?.residents?.[id]?.activity };
        }
      }
      if (best) return best;

      // 4. Check Sunlight Island 日志栏 (Notice Board at local -6.6, 22.8 -> world -6.6, -31.2)
      const boardWorldX = -6.6;
      const boardWorldZ = this.islandToWorld(-6.6, 0, 22.8).z;
      const boardDist = Math.hypot(actorPos.x - boardWorldX, actorPos.z - boardWorldZ);
      if (boardDist <= 2.6) {
        return { kind: "log_board", label: "阳光日志栏", dist: boardDist };
      }
    }
    return null;
  }

  /** Converts Sunlight Island local coordinates into world space using `sunlightGroup.position` (RISK-006). */
  islandToWorld(lx, ly, lz) {
    const ox = this.sunlightGroup?.position?.x ?? this.sunlightOrigin?.x ?? 0;
    const oy = this.sunlightGroup?.position?.y ?? this.sunlightOrigin?.y ?? 0;
    const oz = this.sunlightGroup?.position?.z ?? this.sunlightOrigin?.z ?? -54;
    return { x: lx + ox, y: ly + oy, z: lz + oz };
  }

  /** Converts world coordinates into Sunlight Island local coordinates using `sunlightGroup.position` (RISK-006). */
  worldToIsland(wx, wy, wz) {
    const ox = this.sunlightGroup?.position?.x ?? this.sunlightOrigin?.x ?? 0;
    const oy = this.sunlightGroup?.position?.y ?? this.sunlightOrigin?.y ?? 0;
    const oz = this.sunlightGroup?.position?.z ?? this.sunlightOrigin?.z ?? -54;
    return { x: wx - ox, y: wy - oy, z: wz - oz };
  }

    /** Returns solid world-space capsule colliders for all visible residents so player cannot clip through NPCs. */
  getSolidNpcColliders() {
    const out = [];
    for (const rv of this.residents.values()) {
      if (!rv.rig.visible) continue;
      rv.rig.getWorldPosition(this._tmpVec);
      out.push({ x: this._tmpVec.x, y: this._tmpVec.y, z: this._tmpVec.z, r: 0.55 });
    }
    return out;
  }

  update(dt, S, camera, waterHeightAt, playerPos) {
    const au = S.autonomy;
    if (!au) return;
    const now = Date.now();
    const nearSunlight = playerPos ? Math.hypot(playerPos.x, playerPos.z + 10) < 170 : true;

    // Animate mines gently
    for (const m of this.mines) {
      const rem = S.mines?.[m.def.id]?.remaining ?? m.def.capacity;
      m.ring.visible = rem > 0;
      if (!m.def.onIsland) {
        m.group.position.y = 0.25 + Math.sin(now * 0.002 + m.def.position.x) * 0.12;
      }
    }
    if (this.fishFarmMesh) {
      this.fishFarmMesh.position.y = 0.25 + Math.sin(now * 0.0024) * 0.08;
    }

    // Update each resident
    for (const [id, rv] of this.residents.entries()) {
      const st = au.residents?.[id];
      if (!st) continue;

      if (!nearSunlight) {
        rv.rig.visible = false;
        rv.boat.visible = false;
        continue;
      }

      // Active sea trip visual (departing / cruising out of view / returning)
      if (st.activeTripId) {
        const trip = au.trips?.find((t) => t.tripId === st.activeTripId);
        if (trip) {
          rv.wasOnTrip = true;
          const total = Math.max(1000, trip.returnsAt - trip.departedAt);
          const prog = Math.max(0, Math.min(1, (now - trip.departedAt) / total));
          // Show departure for first 25% and return for last 25%; hide beyond visible sea range in between!
          if (prog > 0.25 && prog < 0.75) {
            rv.rig.visible = false;
            rv.boat.visible = false;
          } else {
            const outRatio = prog <= 0.25 ? prog / 0.25 : (1 - prog) / 0.25;
            const resIdx = Math.max(0, RESIDENT_DEFINITIONS.findIndex((d) => d.id === st.id));
            const laneX = (resIdx - 2) * 3.8;
            const laneZ = (resIdx % 2) * 4.5;
            const bx = 12.0 + laneX + outRatio * 55;
            const bz = 6.0 + laneZ + outRatio * 48;
            const by = waterHeightAt ? waterHeightAt(bx, bz) : 0;
            rv.boat.visible = true;
            rv.boat.position.set(bx, by, bz);
            rv.boat.rotation.y = prog <= 0.25 ? -0.7 : Math.PI - 0.7;
            rv.rig.visible = true;
            const locBoat = this.worldToIsland(bx, by + 0.48, bz);
            rv.rig.position.set(locBoat.x, locBoat.y, locBoat.z);
            rv.rig.rotation.y = rv.boat.rotation.y;
          }
          continue;
        }
      }

      if (rv.wasOnTrip) {
        rv.wasOnTrip = false;
        const pierSlot = SLOT_BY_ID.pier_depart_01 || SUNLIGHT_ACTIVITY_SLOTS[0];
        const gPier = sampleGround({ x: pierSlot.position.x, z: pierSlot.position.z });
        rv.rig.position.set(pierSlot.position.x, gPier.valid ? gPier.y : pierSlot.position.y, pierSlot.position.z);
        rv.waypoints = [];
        rv.targetSlotId = null;
      }

      rv.boat.visible = false;
      rv.rig.visible = true;

      const gCurCheck = sampleGround({ x: rv.rig.position.x, z: rv.rig.position.z });
      if (!gCurCheck.valid) {
        const safeSlot = SLOT_BY_ID[rv.targetSlotId] || SLOT_BY_ID.pier_depart_01 || SUNLIGHT_ACTIVITY_SLOTS[0];
        const gSafe = sampleGround({ x: safeSlot.position.x, z: safeSlot.position.z });
        rv.rig.position.set(safeSlot.position.x, gSafe.valid ? gSafe.y : safeSlot.position.y, safeSlot.position.z);
        rv.waypoints = [];
      }

      // Recompute lightweight walk path when target slot changes
      const desiredSlotId = st.activity?.targetId;
      if (desiredSlotId && desiredSlotId !== rv.targetSlotId && SLOT_BY_ID[desiredSlotId]) {
        rv.targetSlotId = desiredSlotId;
        const targetSlot = SLOT_BY_ID[desiredSlotId];
        const fromNode = nearestWalkNode(rv.rig.position.x, rv.rig.position.z);
        const nodeKeys = findNodePath(fromNode, targetSlot.node || "plaza_south");
        rv.waypoints = nodeKeys.map((k) => ({ ...SUNLIGHT_WALK_NODES[k] }));
        rv.waypoints.push({ ...targetSlot.position, yaw: targetSlot.yaw });
      }

      if (rv.waypoints.length > 0) {
        const wp = rv.waypoints[0];
        const dx = wp.x - rv.rig.position.x;
        const dz = wp.z - rv.rig.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.35) {
          rv.waypoints.shift();
          if (wp.yaw !== undefined) rv.facingYaw = wp.yaw;
        } else {
          const speed = 2.9;
          const step = Math.min(dist, speed * dt);
          let nx = rv.rig.position.x + (dx / dist) * step;
          let nz = rv.rig.position.z + (dz / dist) * step;
          let blocked = false;
          if (buildingColliders.colliders.length > 0) {
            const curWObj = this.islandToWorld(rv.rig.position.x, rv.rig.position.y, rv.rig.position.z);
            const curW = new THREE.Vector3(curWObj.x, curWObj.y, curWObj.z);
            const npcRes = buildingColliders.resolveCapsuleMovement({
              currentPosition: curW,
              desiredMovement: new THREE.Vector3(nx - rv.rig.position.x, 0, nz - rv.rig.position.z),
              radius: 0.36,
              height: 1.35,
              isNpc: true,
            });
            const backL = this.worldToIsland(npcRes.position.x, npcRes.position.y, npcRes.position.z);
            const movedDist = Math.hypot(backL.x - rv.rig.position.x, backL.z - rv.rig.position.z);
            if (npcRes.collided && movedDist < step * 0.15) blocked = true;
            nx = backL.x;
            nz = backL.z;
          }
          const g = sampleGround({ x: nx, z: nz, currentY: rv.rig.position.y, maxStepUp: 1.4, maxStepDown: 4.0 });
          if (g.valid && !blocked) {
            rv.blockedSteps = 0;
            rv.rig.position.set(nx, g.y, nz);
            rv.facingYaw = Math.atan2(-dx, -dz);
            rv.walkPhase += dt * 9.0;
            rv.rig.position.y += Math.abs(Math.sin(rv.walkPhase)) * 0.05;
          } else {
            // RISK-006 fix: bounded local obstacle avoidance / path repair (never blind waypoints.shift() through walls!)
            const gStay = sampleGround({ x: rv.rig.position.x, z: rv.rig.position.z });
            if (gStay.valid) rv.rig.position.y = gStay.y;
            let avoided = false;
            const baseAngle = Math.atan2(dz, dx);
            for (const offsetRad of [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
              const altX = rv.rig.position.x + Math.cos(baseAngle + offsetRad) * step;
              const altZ = rv.rig.position.z + Math.sin(baseAngle + offsetRad) * step;
              const altG = sampleGround({ x: altX, z: altZ, currentY: rv.rig.position.y, maxStepUp: 1.4, maxStepDown: 4.0 });
              if (!altG.valid) continue;
              if (buildingColliders.colliders.length > 0) {
                const curWObj = this.islandToWorld(rv.rig.position.x, rv.rig.position.y, rv.rig.position.z);
                const altRes = buildingColliders.resolveCapsuleMovement({
                  currentPosition: new THREE.Vector3(curWObj.x, curWObj.y, curWObj.z),
                  desiredMovement: new THREE.Vector3(altX - rv.rig.position.x, 0, altZ - rv.rig.position.z),
                  radius: 0.36,
                  height: 1.35,
                  isNpc: true,
                });
                const backAlt = this.worldToIsland(altRes.position.x, altRes.position.y, altRes.position.z);
                if (Math.hypot(backAlt.x - rv.rig.position.x, backAlt.z - rv.rig.position.z) >= step * 0.35) {
                  rv.rig.position.set(backAlt.x, altG.y, backAlt.z);
                  rv.facingYaw = Math.atan2(-(backAlt.x - rv.rig.position.x), -(backAlt.z - rv.rig.position.z));
                  rv.blockedSteps = 0;
                  avoided = true;
                  break;
                }
              } else {
                rv.rig.position.set(altX, altG.y, altZ);
                rv.blockedSteps = 0;
                avoided = true;
                break;
              }
            }
            if (!avoided) {
              rv.blockedSteps = (rv.blockedSteps || 0) + 1;
              if (rv.blockedSteps >= 12) {
                rv.waypoints = [];
                rv.blockedSteps = 0;
              }
            }
          }
        }
        rv.rig.rotation.y = rv.facingYaw;
        if (rv.rodPivot) rv.rodPivot.visible = false;
      } else {
        // Always ground on real terrain height (never snap to stale V2 slot.position.y!)
        rv.walkPhase += dt * 2.4;
        const slot = SLOT_BY_ID[rv.targetSlotId];
        const gIdle = sampleGround({ x: rv.rig.position.x, z: rv.rig.position.z });
        const baseY = gIdle.valid ? gIdle.y : (slot ? slot.position.y : rv.rig.position.y);
        rv.rig.position.y = baseY + Math.sin(rv.walkPhase) * 0.015;
        if (slot) rv.rig.rotation.y = slot.yaw ?? rv.facingYaw;

        // Outer-reef shore_fishing rod + line strictly touching animated ocean surface (only when actually at coastal slot!)
        const atSlot = slot ? Math.hypot(rv.rig.position.x - slot.position.x, rv.rig.position.z - slot.position.z) < 2.2 : false;
        const isFishingHere = atSlot && st.activity?.type === "shore_fishing" && slot?.waterTarget;
        if (rv.rodPivot) {
          rv.rodPivot.visible = Boolean(isFishingHere);
          if (isFishingHere) {
            rv.rodPivot.rotation.x = Math.sin(rv.walkPhase * 0.9) * 0.04;
            rv.rig.updateMatrixWorld(true);
            const wx = slot.waterTarget.x;
            const wz = this.islandToWorld(slot.waterTarget.x, 0, slot.waterTarget.z).z;
            const wy = (waterHeightAt ? waterHeightAt(wx, wz) : 0) + 0.06;
            rv.waterPt.set(wx, wy, wz);
            rv.rodPivot.worldToLocal(rv.waterPt);
            rv.bobberMesh.position.copy(rv.waterPt);
            const posAttr = rv.lineMesh.geometry.attributes.position;
            posAttr.setXYZ(1, rv.waterPt.x, rv.waterPt.y, rv.waterPt.z);
            posAttr.needsUpdate = true;
          }
        }
      }
    }

    // Prevent any two visible on-island residents from overlapping/stacking at the same spot
    const activeLandRvs = [];
    for (const rv of this.residents.values()) {
      if (rv.rig.visible && !rv.boat.visible) activeLandRvs.push(rv);
    }
    const minSep = 1.15;
    for (let i = 0; i < activeLandRvs.length; i++) {
      for (let j = i + 1; j < activeLandRvs.length; j++) {
        const a = activeLandRvs[i].rig.position;
        const b = activeLandRvs[j].rig.position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d < minSep) {
          const push = (minSep - d) * 0.52;
          const nx = d > 1e-4 ? dx / d : (j % 2 === 0 ? 1 : -1);
          const nz = d > 1e-4 ? dz / d : 0;
          const ga = sampleGround({ x: a.x - nx * push, z: a.z - nz * push, currentY: a.y, maxStepUp: 0.6, maxStepDown: 0.8 });
          if (ga.valid) { a.x -= nx * push; a.z -= nz * push; a.y = ga.y; }
          const gb = sampleGround({ x: b.x + nx * push, z: b.z + nz * push, currentY: b.y, maxStepUp: 0.6, maxStepDown: 0.8 });
          if (gb.valid) { b.x += nx * push; b.z += nz * push; b.y = gb.y; }
        }
      }
    }

    // Update projected overhead chat bubbles (max 2, hidden when out of camera view or > 38m)
    if (camera && this.bubbles.length) {
      const w = typeof window !== "undefined" ? window.innerWidth : 1280;
      const h = typeof window !== "undefined" ? window.innerHeight : 720;
      for (let i = this.bubbles.length - 1; i >= 0; i--) {
        const b = this.bubbles[i];
        const rv = this.residents.get(b.residentId);
        if (now >= b.expiresAt || !rv || !rv.rig.visible) {
          b.el.remove();
          this.bubbles.splice(i, 1);
          continue;
        }
        rv.rig.getWorldPosition(this._tmpVec);
        this._tmpVec.y += 2.25;
        const distCam = camera.position.distanceTo(this._tmpVec);
        this._tmpVec.project(camera);
        if (this._tmpVec.z > 1 || distCam > 38) {
          b.el.style.display = "none";
          continue;
        }
        b.el.style.display = "flex";
        b.el.style.left = `${(this._tmpVec.x * 0.5 + 0.5) * w}px`;
        b.el.style.top = `${(-this._tmpVec.y * 0.5 + 0.5) * h}px`;
      }
    }
  }

  _initBeachSurfers() {
    const boardGeo = new THREE.BoxGeometry(0.95, 0.14, 2.7);
    for (const def of SUNLIGHT_SURFERS) {
      const agent = createSurferAgent(def);
      const group = new THREE.Group();
      const boardMat = new THREE.MeshToonMaterial({
        color: def.boardColor,
        gradientMap: getToonGradient(),
      });
      const boardMesh = new THREE.Mesh(boardGeo, boardMat);
      boardMesh.position.y = 0.08;
      group.add(boardMesh);

      const skin = ANIMAL_SKINS[def.skinIndex % ANIMAL_SKINS.length];
      const built = buildCuteAnimalRig(skin);
      const rider = built?.root || built;
      rider.scale.setScalar(0.86);
      rider.position.set(0, 0.16, 0);
      group.add(rider);

      group.rotation.order = "YXZ";
      group.name = `beach_surfer_${this.beachSurfers.length + 1}`;
      group.userData.qaEntity = {
        stableEntityId: `beach_surfer_${this.beachSurfers.length + 1}`,
        semanticType: "NPC",
        sourceFactory: "residentWorld.surferVisuals",
        colliderRegistered: false,
      };
      group.visible = false;
      this.root.add(group);
      this.beachSurfers.push(agent);
      this.surferVisuals.push({ agent, group, boardMesh });
    }
  }

  updateBeachSurfers(dt, time, waveField, playerX, playerZ, isPointOnLand) {
    if (!this.beachSurfers.length) return;
    stepBeachSurfers(this.beachSurfers, {
      dt,
      time,
      waveField,
      playerX,
      playerZ,
      isPointOnLand,
    });
    for (const vis of this.surferVisuals) {
      const ag = vis.agent;
      vis.group.visible = ag.visible;
      if (!ag.visible) continue;
      vis.group.position.set(ag.x, ag.y, ag.z);
      const spin = ag.activeJump ? ag.activeJump.boardSpin : 0;
      vis.group.rotation.y = -(ag.heading + spin);
      vis.group.rotation.x = ag.activeJump
        ? Math.max(-0.18, Math.min(0.24, ag.activeJump.vy * 0.032))
        : 0.03;
      vis.group.rotation.z = ag.activeJump
        ? 0
        : Math.max(-0.18, Math.min(0.18, -(ag.turnRate || 0) * 0.14));
    }
  }
}
