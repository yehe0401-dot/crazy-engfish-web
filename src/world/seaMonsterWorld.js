// Fixed Sea Monster 3D World Manager (Low-Poly Stylized Models + Territory Patrol + Challenge Animations)
// B01 礁岩巨蟹 (Reef Apple Crab), B02 深海章鱼 (Abyssal Octopus), B03 碧海巨蛇 (Emerald Sea Serpent)
// Non-violent, all-ages friendly feedback animations (recoil, shake, water splash, repel dive).

import * as THREE from "three";
import { SEA_MONSTERS, isMonsterTerritoryCleared } from "../data/seaMonsters.js";
import { CREATURE_ECOLOGY } from "../systems/oceanEcology.js";
import { getSunlightMaterials, createFacetedRockGeometry } from "./stylizedGeometry.js";
import { worldDelta, worldDistance, nearestWorldPosition } from "./worldTopology.js";
import { evaluateSeaMonsterPatrol, setLastPatrolTime } from "../systems/seaMonsterPatrol.js";
import { CENTRAL_CONTINENT_DEV_FOCUS } from "./sunlightTerrainV2.js";

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const ORB = new THREE.SphereGeometry(0.5, 10, 8);

/** B01 礁岩巨蟹: faceted rocky carapace, warm orange limbs, giant articulated pincers & eyestalks! */
function createReefCrabMesh() {
  const m = getSunlightMaterials();
  const root = new THREE.Group();
  root.name = "B01_reef_crab";

  const crabOrange = new THREE.MeshLambertMaterial({ color: 0xe86b3a });
  const crabDeep = new THREE.MeshLambertMaterial({ color: 0xc44b24 });

  // Rocky faceted dorsal carapace + lower orange belly shell
  const rockShell = new THREE.Mesh(createFacetedRockGeometry(0), m.stone);
  rockShell.position.set(0, 1.35, 0);
  rockShell.scale.set(2.4, 1.15, 1.95);
  rockShell.castShadow = true;
  const belly = new THREE.Mesh(ORB, crabOrange);
  belly.position.set(0, 0.72, 0);
  belly.scale.set(4.1, 1.25, 3.3);
  root.add(rockShell, belly);

  // Twin raised eyestalks with bright eyes
  for (const s of [-1, 1]) {
    const stalk = new THREE.Mesh(CYL, crabDeep);
    stalk.position.set(s * 0.75, 1.85, 1.35);
    stalk.scale.set(0.24, 0.95, 0.24);
    const eyeW = new THREE.Mesh(ORB, m.trimWhite);
    eyeW.position.set(s * 0.75, 2.38, 1.42);
    eyeW.scale.setScalar(0.52);
    const pupil = new THREE.Mesh(ORB, m.windowDark);
    pupil.position.set(s * 0.75, 2.40, 1.66);
    pupil.scale.setScalar(0.24);
    root.add(stalk, eyeW, pupil);
  }

  // Two Giant Articulated Pincer Claws
  const claws = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 2.1, 1.05, 1.25);
    const arm = new THREE.Mesh(BOX, crabOrange);
    arm.position.set(s * 0.65, 0.15, 0.65);
    arm.rotation.y = s * -0.45;
    arm.scale.set(1.5, 0.52, 0.62);
    const palm = new THREE.Mesh(ORB, crabDeep);
    palm.position.set(s * 1.15, 0.45, 1.55);
    palm.scale.set(1.45, 0.95, 1.65);
    const upperPinch = new THREE.Mesh(BOX, crabOrange);
    upperPinch.position.set(s * 0.85, 0.85, 2.45);
    upperPinch.rotation.y = s * 0.35;
    upperPinch.scale.set(0.45, 0.32, 1.25);
    const lowerPinch = new THREE.Mesh(BOX, crabOrange);
    lowerPinch.position.set(s * 1.25, 0.35, 2.35);
    lowerPinch.rotation.y = s * -0.2;
    lowerPinch.scale.set(0.42, 0.26, 1.05);
    pivot.add(arm, palm, upperPinch, lowerPinch);
    root.add(pivot);
    claws.push(pivot);
  }

  // 6 Jointed Crab Legs
  const legs = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.Group();
      leg.position.set(s * 1.95, 0.65, -0.8 + i * 0.85);
      const seg1 = new THREE.Mesh(BOX, crabOrange);
      seg1.position.set(s * 0.75, 0.18, 0);
      seg1.rotation.z = s * 0.28;
      seg1.scale.set(1.5, 0.28, 0.3);
      const seg2 = new THREE.Mesh(BOX, crabDeep);
      seg2.position.set(s * 1.55, -0.35, 0);
      seg2.rotation.z = s * -0.85;
      seg2.scale.set(1.3, 0.24, 0.24);
      leg.add(seg1, seg2);
      root.add(leg);
      legs.push(leg);
    }
  }
  root.userData.anim = { type: "crab", claws, legs };
  return root;
}

/** B02 深海章鱼: rounded indigo mantle dome + 8 animated curved tentacles + glowing eyes! */
function createOctopusMesh() {
  const m = getSunlightMaterials();
  const root = new THREE.Group();
  root.name = "B02_abyssal_octopus";
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x5c4b9e });
  const underMat = new THREE.MeshLambertMaterial({ color: 0x8a72cc });

  const dome = new THREE.Mesh(ORB, bodyMat);
  dome.position.set(0, 2.25, 0);
  dome.scale.set(3.4, 4.1, 3.2);
  root.add(dome);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(ORB, m.glow);
    eye.position.set(s * 0.85, 1.75, 1.42);
    eye.scale.set(0.55, 0.48, 0.35);
    const pup = new THREE.Mesh(ORB, m.windowDark);
    pup.position.set(s * 0.85, 1.75, 1.58);
    pup.scale.setScalar(0.22);
    root.add(eye, pup);
  }

  const tentacles = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tGrp = new THREE.Group();
    tGrp.position.set(Math.cos(a) * 1.4, 0.65, Math.sin(a) * 1.4);
    tGrp.rotation.y = -a;
    for (let k = 0; k < 3; k++) {
      const seg = new THREE.Mesh(CYL, k % 2 === 0 ? bodyMat : underMat);
      seg.position.set(0.65 + k * 0.85, Math.sin(k * 0.9) * 0.45, 0);
      seg.rotation.z = Math.PI / 2 - k * 0.25;
      seg.scale.set(0.58 - k * 0.12, 1.05, 0.58 - k * 0.12);
      tGrp.add(seg);
    }
    root.add(tGrp);
    tentacles.push(tGrp);
  }
  root.userData.anim = { type: "octopus", tentacles };
  return root;
}

/** B03 碧海巨蛇: sinuous teal-emerald segmented body arching above the waves + dorsal fins! */
function createSeaSerpentMesh() {
  const m = getSunlightMaterials();
  const root = new THREE.Group();
  root.name = "B03_sea_serpent";
  const scaleMat = new THREE.MeshLambertMaterial({ color: 0x2a9d8f });
  const finMat = new THREE.MeshLambertMaterial({ color: 0x56d8c0 });

  const segs = [];
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 2.1 : 0.75 + Math.sin(i * 1.1) * 0.65, 3.2 - i * 1.35);
    const rad = i === 0 ? 1.35 : Math.max(0.55, 1.25 - i * 0.1);
    const body = new THREE.Mesh(ORB, scaleMat);
    body.scale.set(rad, rad * 0.95, rad * 1.35);
    const fin = new THREE.Mesh(BOX, finMat);
    fin.position.set(0, rad * 0.72, 0);
    fin.scale.set(0.14, rad * 0.75, rad * 0.85);
    seg.add(body, fin);
    if (i === 0) {
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(ORB, m.glow);
        eye.position.set(s * 0.48, 0.25, 0.55);
        eye.scale.setScalar(0.28);
        seg.add(eye);
      }
    }
    root.add(seg);
    segs.push(seg);
  }
  root.userData.anim = { type: "serpent", segs };
  return root;
}

export class SeaMonsterWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "sea_monsters_v1";
    scene.add(this.group);

    this.entries = SEA_MONSTERS.map((spec) => {
      const mesh = spec.monsterType === "octopus"
        ? createOctopusMesh()
        : spec.monsterType === "serpent"
          ? createSeaSerpentMesh()
          : createReefCrabMesh();

      // Subtle floating territory warning ring on water surface
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff6b57,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(spec.triggerRadius - 0.6, spec.triggerRadius, 36), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(spec.position.x, 0.16, spec.position.z);
      this.group.add(ring);

      mesh.position.set(spec.position.x, 0.1, spec.position.z);
      this.group.add(mesh);

      return {
        spec,
        mesh,
        ring,
        ringMat,
        state: "IDLE", // IDLE | ALERT | CHALLENGE | SPELLING | SUCCESS | FAILED | CANCELLED
        patrolAngle: 0,
        feedbackT: 0,
        feedbackKind: "", // "hit" | "miss" | "repel"
        alertedInTerritory: false,
      };
    });
    this.ecoMeshes = new Map();
    this._ecoSharedGeo = new THREE.SphereGeometry(1, 10, 8);
    if (CENTRAL_CONTINENT_DEV_FOCUS) {
      this.group.visible = false;
    }
  }

  getNearestChallengeable(x, z) {
    let best = null;
    let bestD = Infinity;
    const anchor = { x, z };
    for (const e of this.entries) {
      const d = worldDistance(anchor, e.mesh.position);
      if (d <= e.spec.triggerRadius && d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  triggerFeedback(bossId, kind) {
    const e = this.entries.find((item) => item.spec.id === bossId);
    if (!e) return;
    e.feedbackKind = kind;
    e.feedbackT = kind === "repel" ? 1.6 : 0.55;
  }

  setMonsterState(bossId, nextState) {
    const e = this.entries.find((item) => item.spec.id === bossId);
    if (e) e.state = nextState;
  }

  update(dt, t, ctx) {
    if (CENTRAL_CONTINENT_DEV_FOCUS) {
      this.group.visible = false;
      return { nearEntry: null, promptText: "", disturbances: [] };
    }
    const { S, playerX, playerZ, waterHeightAt, hud, audio, effects, activeChallengeBossId } = ctx;
    let promptText = "";
    let nearEntry = null;
    const disturbances = [];
    setLastPatrolTime(t);

    for (const e of this.entries) {
      const { spec, mesh, ring, ringMat } = e;
      const cleared = isMonsterTerritoryCleared(S, spec.id);
      ringMat.color.setHex(cleared ? 0x52ffa8 : 0xff6b57);
      ringMat.opacity = cleared ? 0.25 : 0.42;

      const playerAnchor = { x: playerX, z: playerZ };
      const patrol = evaluateSeaMonsterPatrol(spec.id, t, { activeChallengeBossId });
      const liveCenter = patrol ? { x: patrol.x, z: patrol.z } : spec.position;
      const isVisible = patrol ? patrol.active : true;
      mesh.visible = isVisible;
      ring.visible = isVisible;

      if (patrol && patrol.active && patrol.intensity > 0.01) {
        disturbances.push({
          id: patrol.id,
          name: patrol.name,
          seaZoneName: patrol.seaZoneName,
          x: patrol.x,
          z: patrol.z,
          radius: patrol.radius,
          intensity: patrol.intensity,
          swirlDir: patrol.swirlDir,
          phaseSeed: patrol.phaseSeed,
        });
      }

      if (!isVisible) {
        e.alertedInTerritory = false;
        e.state = "SUBMERGED";
        continue;
      }

      const distToCenter = worldDistance(playerAnchor, liveCenter);
      const inTerritory = distToCenter <= spec.territoryRadius;
      const nearLive = nearestWorldPosition(playerAnchor, liveCenter);
      const inTrigger = distToCenter <= spec.triggerRadius;

      if (inTerritory && !e.alertedInTerritory && !activeChallengeBossId) {
        e.alertedInTerritory = true;
        if (!cleared) {
          audio?.play?.("click");
          hud?.toast?.(`⚠️ 遭遇巡游海怪【${spec.name}】！靠近按 B 发起英语单词挑战（可随时撤离）`, "warn");
        }
      } else if (!inTerritory && e.alertedInTerritory) {
        e.alertedInTerritory = false;
      }

      if (activeChallengeBossId === spec.id) {
        mesh.position.x = nearLive.x;
        mesh.position.z = nearLive.z;
        mesh.rotation.y = Math.atan2(worldDelta(mesh.position.x, playerX), worldDelta(mesh.position.z, playerZ));
      } else {
        e.state = inTrigger ? "ALERT" : "PATROL";
        mesh.position.x = nearLive.x;
        mesh.position.z = nearLive.z;
        mesh.rotation.y = inTrigger
          ? Math.atan2(worldDelta(mesh.position.x, playerX), worldDelta(mesh.position.z, playerZ))
          : (patrol?.yaw ?? mesh.rotation.y);
      }

      // Bob on wave surface + hit/miss/repel feedback animations
      const baseY = (waterHeightAt ? waterHeightAt(mesh.position.x, mesh.position.z) : 0) + 0.08;
      let extraY = Math.sin(t * 2.1 + spec.position.x) * 0.14;
      let rotZ = 0;
      if (e.feedbackT > 0) {
        e.feedbackT = Math.max(0, e.feedbackT - dt);
        if (e.feedbackKind === "hit") {
          rotZ = Math.sin(e.feedbackT * 28) * 0.26;
          extraY += Math.sin(e.feedbackT * Math.PI * 2) * 0.45;
        } else if (e.feedbackKind === "miss") {
          rotZ = Math.sin(e.feedbackT * 18) * 0.14;
        } else if (e.feedbackKind === "repel") {
          extraY -= (1.6 - e.feedbackT) * 1.1;
          rotZ = Math.sin(e.feedbackT * 16) * 0.35;
          if (e.feedbackT === 0) effects?.splash?.(mesh.position.clone(), 1.8);
        }
      }
      mesh.position.y = baseY + extraY;
      mesh.rotation.z = rotZ;
      ring.position.set(mesh.position.x, baseY + 0.12, mesh.position.z);

      // Lightweight limb/tentacle/segment idle animations
      const anim = mesh.userData.anim;
      if (anim?.type === "crab") {
        anim.claws.forEach((c, i) => {
          c.rotation.x = Math.sin(t * 3.2 + i) * 0.18 - (inTrigger ? 0.25 : 0);
        });
        anim.legs.forEach((l, i) => {
          l.rotation.y = Math.sin(t * 4.5 + i * 1.1) * 0.14;
        });
      } else if (anim?.type === "octopus") {
        anim.tentacles.forEach((tn, i) => {
          tn.rotation.z = Math.sin(t * 2.8 + i * 0.8) * 0.24;
        });
      } else if (anim?.type === "serpent") {
        anim.segs.forEach((sg, i) => {
          sg.position.x = Math.sin(t * 2.4 - i * 0.7) * (0.35 + i * 0.12);
        });
      }

      if (inTrigger && !activeChallengeBossId) {
        nearEntry = e;
        promptText = cleared
          ? `🏆 【${spec.name} · ${spec.word}（已征服）】按 <b>B</b> 再次使用统一捕鱼系统挑战`
          : `🦀 【${spec.name} · 固定海怪领地】按 <b>B</b> 使用鱼竿拉线捕获海怪`;
      }
    }
    // Distance-culled procedural visuals for autonomous ocean ecology creatures (zero distant animation!)
    const ecoCreatures = ctx?.S?.oceanEcology?.creatures;
    if (ecoCreatures) {
      const px = ctx.playerX ?? 0;
      const pz = ctx.playerZ ?? 0;
      const pAnchor = { x: px, z: pz };
      for (const def of CREATURE_ECOLOGY) {
        if (def.existingModel) continue;
        const cr = ecoCreatures[def.id];
        if (!cr) continue;
        const d = worldDistance(cr.position, pAnchor);
        let mesh = this.ecoMeshes.get(def.id);
        if (d > 220) {
          if (mesh) mesh.visible = false;
          continue;
        }
        if (!mesh) {
          const mat = new THREE.MeshToonMaterial({ color: def.color || 0x4ea8de });
          mesh = new THREE.Mesh(this._ecoSharedGeo, mat);
          mesh.scale.set(def.scale || 2.0, (def.scale || 2.0) * 0.55, (def.scale || 2.0) * 1.45);
          this.group.add(mesh);
          this.ecoMeshes.set(def.id, mesh);
        }
        mesh.visible = true;
        const nearCr = nearestWorldPosition(pAnchor, cr.position);
        const wy = ctx.waterHeightAt ? ctx.waterHeightAt(nearCr.x, nearCr.z) : 0;
        mesh.position.set(nearCr.x, wy + Math.sin(t * 1.4 + (def.scale || 1)) * 0.45 - 0.3, nearCr.z);
        mesh.rotation.y = -(cr.heading || 0);
      }
    }
    return { nearEntry, promptText, disturbances };
  }

  getEntryById(bossId) {
    return this.entries.find((e) => e.spec?.id === bossId) || null;
  }

  /** Returns the world-space fishing line attachment point on the actual 3D sea monster model. */
  getVisualAnchorPos(bossId, out = new THREE.Vector3()) {
    const e = this.getEntryById(bossId);
    if (!e || !e.mesh) return null;
    out.set(e.mesh.position.x, e.mesh.position.y + 1.25, e.mesh.position.z);
    return out;
  }

  /** Synchronizes 3D sea monster struggle visuals with the shared ReelFight state. */
  setFishingFightState(bossId, { active = false, surge = "calm", tension = 0 } = {}) {
    const e = this.getEntryById(bossId);
    if (!e) return false;
    e.fishingActive = Boolean(active);
    if (active && surge === "active") {
      e.recoilTimer = Math.max(e.recoilTimer || 0, 0.28);
      e.shakeAmp = Math.max(e.shakeAmp || 0, 0.14 + (tension / 100) * 0.18);
    } else if (!active) {
      e.shakeAmp = 0;
    }
    return true;
  }

  /** Restores legal ecology state after line snap or monster escape without hiding the monster. */
  restoreEcologyState(bossId) {
    const e = this.getEntryById(bossId);
    if (!e) return false;
    e.fishingActive = false;
    e.recoilTimer = 0;
    e.shakeAmp = 0;
    if (e.mesh) e.mesh.visible = true;
    return true;
  }
}
