// Abyssal Sea Dragon Boss + Final 2-Phase Endgame Boss Controller:
// 1. The offshore gate leads to an isolated battle map: Ram it repeatedly with your ship to defeat it -> calms all ocean waves & locks eternal sunny weather!
// 2. Final Stage Phase 1 (Solo at Starter Island): Ultra-long fishing tug-of-war against the Sea Dragon!
// 3. Final Stage Phase 2 (Transformation — Reverse Fishing!): Dragon transforms and FISHES YOU while you surf at top wave height avoiding all summoned fish for 45 seconds!

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { sampleWaveHeight } from "./water.js";
import { randRange, clamp } from "../utils/utils.js";

export const DRAGON_WORLD_POS = { x: 0, z: -20000 };
export const DRAGON_VOYAGE_LABEL = `${Math.abs(DRAGON_WORLD_POS.z).toLocaleString("en-US")}m`;
export const DRAGON_GATE_RADIUS = 500;
export const DRAGON_ARENA_RADIUS = 260;
export const DRAGON_ARENA_WAVE_SCALE = 1.55;
export const DRAGON_ARENA_WATER = { color: 0x36234f, deepColor: 0x130e2a, foamColor: 0xf099a2, foamScale: 1.05 };
export const DRAGON_ARENA_SPAWN = { x: 0, z: 110, heading: 0, distance: 110 };
export const DRAGON_MAX_HP = 1000;
export const DRAGON_ESCAPE_DURATION = 45; // seconds to survive Phase 2 on surfboard

export function crossesDragonGate(x, z, previousX = x, previousZ = z) {
  const dx = x - previousX;
  const dz = z - previousZ;
  const segmentLengthSquared = dx * dx + dz * dz;
  const t = segmentLengthSquared > 0
    ? clamp(((DRAGON_WORLD_POS.x - previousX) * dx + (DRAGON_WORLD_POS.z - previousZ) * dz) / segmentLengthSquared, 0, 1)
    : 0;
  return Math.hypot(previousX + t * dx - DRAGON_WORLD_POS.x, previousZ + t * dz - DRAGON_WORLD_POS.z) <= DRAGON_GATE_RADIUS;
}

function buildArena() {
  const group = new THREE.Group();
  const boundary = new THREE.Mesh(
    new THREE.RingGeometry(DRAGON_ARENA_RADIUS - 3, DRAGON_ARENA_RADIUS, 96),
    new THREE.MeshBasicMaterial({ color: 0xff674d, side: THREE.DoubleSide, transparent: true, opacity: 0.62, depthWrite: false })
  );
  boundary.rotation.x = -Math.PI / 2;
  boundary.position.y = 0.7;
  group.add(boundary);

  const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
  const rockMaterial = new THREE.MeshToonMaterial({ color: 0x352148, gradientMap: getToonGradient() });
  const emberGeometry = new THREE.OctahedronGeometry(1);
  const emberMaterial = new THREE.MeshBasicMaterial({ color: 0xff7048 });
  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI / 12;
    const radius = DRAGON_ARENA_RADIUS + 12 + (i % 3) * 8;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const height = 12 + (i * 7) % 18;
    const rock = new THREE.Mesh(rockGeometry, rockMaterial);
    rock.scale.set(8 + (i % 4) * 2, height, 8);
    rock.position.set(x, 0, z);
    rock.rotation.set(0.22 * Math.sin(i), angle, 0.32 * Math.cos(i));
    const ember = new THREE.Mesh(emberGeometry, emberMaterial);
    ember.scale.set(1.8, 3.3, 1.8);
    ember.position.set(x, height * 0.9 + 3, z);
    group.add(rock, ember);
  }
  group.visible = false;
  return group;
}

function buildDragonMesh() {
  const root = new THREE.Group();
  const grad = getToonGradient();

  const scaleMat = new THREE.MeshToonMaterial({ color: 0x1e1429, gradientMap: grad });
  const bellyMat = new THREE.MeshToonMaterial({ color: 0x5c1a2e, gradientMap: grad });
  const spikeMat = new THREE.MeshToonMaterial({
    color: 0xff4252,
    emissive: 0xd91c34,
    emissiveIntensity: 0.55,
    gradientMap: grad,
  });
  const hornMat = new THREE.MeshToonMaterial({ color: 0xe8d5a8, gradientMap: grad });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  const wingMat = new THREE.MeshToonMaterial({
    color: 0x3b1224,
    emissive: 0x6b0f1e,
    emissiveIntensity: 0.3,
    gradientMap: grad,
    side: THREE.DoubleSide,
  });

  // Colossal Horned Dragon Head
  const headGrp = new THREE.Group();
  headGrp.position.set(0, 7.5, 9.5);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.4, 6.8), scaleMat);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(2.3, 6.2, 5), scaleMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.1, 5.2);
  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 5.6), bellyMat);
  lowerJaw.position.set(0, -1.75, 2.8);
  lowerJaw.rotation.x = 0.22;
  headGrp.add(skull, snout, lowerJaw);

  // Glowing fangs
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.15, 4), hornMat);
    f.rotation.x = Math.PI;
    f.position.set((i % 2 === 0 ? -1 : 1) * 1.15, -1.2, 2.2 + Math.floor(i / 2) * 1.45);
    headGrp.add(f);
  }
  // Curved horns & fierce glowing eyes
  for (const sx of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.55, 5.4, 6), hornMat);
    horn.position.set(sx * 1.85, 2.6, -2.0);
    horn.rotation.x = -0.68;
    horn.rotation.z = sx * -0.28;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), eyeMat);
    eye.position.set(sx * 2.1, 0.75, 2.4);
    headGrp.add(horn, eye);
  }
  root.add(headGrp);

  // 8 Articulated Undulating Dragon Spine Segments + Glowing Dorsal Spikes
  const segments = [];
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const rad = 2.7 * (1 - t * 0.62);
    const seg = new THREE.Group();
    seg.position.set(0, 5.2 - t * 3.5, 4.5 - i * 4.4);
    const body = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), scaleMat);
    body.scale.set(0.95, 0.92, 1.45);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.82, 10, 8), bellyMat);
    belly.position.y = -rad * 0.35;
    belly.scale.set(0.88, 0.55, 1.35);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.32, rad * 1.35, 4), spikeMat);
    spike.position.set(0, rad * 1.15, 0);
    spike.rotation.x = -0.28;
    seg.add(body, belly, spike);
    root.add(seg);
    segments.push(seg);
  }

  // Huge Dragon Wings attached to shoulders
  const wings = [];
  for (const sx of [-1, 1]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(sx * 2.4, 5.5, 3.2);
    const wingBlade = new THREE.Mesh(new THREE.ConeGeometry(7.2, 15.5, 3), wingMat);
    wingBlade.scale.set(0.14, 1, 0.85);
    wingBlade.rotation.z = sx * -1.32;
    wingBlade.position.set(sx * 6.8, 1.2, -1.2);
    wPivot.add(wingBlade);
    root.add(wPivot);
    wings.push({ pivot: wPivot, side: sx });
  }

  // Boss Aura Ring on water
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xff3b52,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const aura = new THREE.Mesh(new THREE.RingGeometry(15.5, 18.2, 40), auraMat);
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.2;
  aura.renderOrder = 4;
  root.add(aura);

  return { root, headGrp, segments, wings, aura, scaleMat, spikeMat, eyeMat, auraMat };
}

function buildSummonedFishMesh(kind) {
  const g = new THREE.Group();
  const grad = getToonGradient();
  const colors = {
    shark: { b: 0x263854, f: 0xff455a },
    eel: { b: 0x195e70, f: 0xffe45e },
    marlin: { b: 0x1b468c, f: 0x4ef2ff },
    crimson: { b: 0x7a1628, f: 0xff9d3b },
  };
  const c = colors[kind] || colors.crimson;
  const bMat = new THREE.MeshToonMaterial({ color: c.b, gradientMap: grad });
  const fMat = new THREE.MeshBasicMaterial({ color: c.f });

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.85, 4.2, 7), bMat);
  body.rotation.x = Math.PI / 2;
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.35, 4), fMat);
  fin.position.set(0, 0.85, -0.2);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.5, 16),
    new THREE.MeshBasicMaterial({ color: c.f, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  g.add(body, fin, ring);
  return g;
}

export class DragonBossManager {
  constructor(scene, effects) {
    this.scene = scene;
    this.effects = effects;
    this.dragon = buildDragonMesh();
    this.dragon.root.visible = false;
    this.arena = buildArena();
    this.arenaReturn = null;
    scene.add(this.arena, this.dragon.root);

    // Phase-2 Reverse-Fishing glowing tether line (from Dragon mouth down to player's surfboard!)
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.tetherMat = new THREE.LineBasicMaterial({ color: 0xffd24c, linewidth: 2 });
    this.tetherLine = new THREE.Line(lineGeo, this.tetherMat);
    this.tetherLine.visible = false;
    this.tetherLine.frustumCulled = false;
    scene.add(this.tetherLine);

    // Open-ocean boss state
    this.hp = DRAGON_MAX_HP;
    this.ramCd = 0;
    this.flashT = 0;
    this.orbitT = 0;

    // Final Stage state: "none" | "phase1_reel" | "phase2_escape"
    this.finalMode = "none";
    this.escapeTimer = DRAGON_ESCAPE_DURATION;
    this.summonCd = 0;
    this.summonedFish = [];
    this.summonGroup = new THREE.Group();
    scene.add(this.summonGroup);
  }

  enterArena(shipX, shipZ) {
    const dx = shipX - DRAGON_WORLD_POS.x;
    const dz = shipZ - DRAGON_WORLD_POS.z;
    const length = Math.hypot(dx, dz);
    const dirX = length > 0 ? dx / length : 0;
    const dirZ = length > 0 ? dz / length : 1;
    const exitDistance = DRAGON_GATE_RADIUS + 65;
    const x = DRAGON_WORLD_POS.x + dirX * exitDistance;
    const z = DRAGON_WORLD_POS.z + dirZ * exitDistance;
    this.arenaReturn = { x, z, distance: Math.hypot(x, z), heading: Math.atan2(dirX, -dirZ) };
    this.hp = DRAGON_MAX_HP;
    this.ramCd = 0;
    this.flashT = 0;
    this.orbitT = 0;
    this.dragon.root.position.set(0, 0, 0);
    this.dragon.root.visible = true;
    this.arena.visible = true;
    return this.arenaReturn;
  }

  leaveArena() {
    const arrival = this.arenaReturn;
    this.arenaReturn = null;
    this.arena.visible = false;
    if (this.finalMode === "none") this.dragon.root.visible = false;
    return arrival;
  }

  get arenaDragonPos() {
    return this.dragon.root.position;
  }

  /** Switches dragon appearance between normal abyssal scales and Phase-2 molten-crimson/gold Transformed form! */
  setTransformed(on) {
    this.dragon.scaleMat.color.setHex(on ? 0x5c0c18 : 0x1e1429);
    this.dragon.spikeMat.color.setHex(on ? 0xffd84d : 0xff4252);
    this.dragon.spikeMat.emissive.setHex(on ? 0xff8800 : 0xd91c34);
    this.dragon.auraMat.color.setHex(on ? 0xffc83b : 0xff3b52);
    this.dragon.root.scale.setScalar(on ? 1.55 : 1.0);
  }

  clearSummonedFish() {
    for (const f of this.summonedFish) this.summonGroup.remove(f.mesh);
    this.summonedFish = [];
  }

  /** Starts Final Boss Phase 1 (Solo Ultra-Long Fishing against the Dragon right outside starter island). */
  startFinalPhase1(anchorX, anchorZ) {
    this.finalMode = "phase1_reel";
    this.setTransformed(false);
    this.tetherLine.visible = false;
    this.clearSummonedFish();
    this.dragon.root.visible = true;
    this.dragon.root.position.set(anchorX, 0, anchorZ - 26);
  }

  /** Starts Final Boss Phase 2 (Transformation — Dragon fishes YOU on max-tier waves while summoning fish!). */
  startFinalPhase2(playerX, playerZ) {
    this.finalMode = "phase2_escape";
    this.setTransformed(true);
    this.escapeTimer = DRAGON_ESCAPE_DURATION;
    this.summonCd = 1.0;
    this.clearSummonedFish();
    this.dragon.root.visible = true;
    this.dragon.root.position.set(playerX, 14, playerZ + 42);
    this.tetherLine.visible = true;
  }

  stopFinalStage() {
    this.finalMode = "none";
    this.setTransformed(false);
    this.tetherLine.visible = false;
    this.dragon.root.visible = false;
    this.clearSummonedFish();
  }

  /** Updates combat using coordinates local to the arena. */
  updateArena(dt, shipX, shipZ, shipSpeed, shipStage, waveTime, waveScale) {
    this.orbitT += dt * 0.32;
    if (this.ramCd > 0) this.ramCd = Math.max(0, this.ramCd - dt);
    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);

    const dxCenter = Math.sin(this.orbitT) * 24;
    const dzCenter = Math.sin(this.orbitT * 0.85) * 18;
    const wy = sampleWaveHeight(dxCenter, dzCenter, waveTime, waveScale);
    this.dragon.root.position.set(dxCenter, wy, dzCenter);
    // Face player
    const toPX = shipX - dxCenter;
    const toPZ = shipZ - dzCenter;
    const dist = Math.hypot(toPX, toPZ);
    this.dragon.root.rotation.y = Math.atan2(toPX, toPZ);
    this._animateDragon(waveTime, this.flashT > 0);

    let rammed = false;
    let dmg = 0;
    let defeated = false;
    const hitR = 17.5 + shipStage * 2.2;
    if (dist <= hitR && this.ramCd <= 0 && shipSpeed > 6) {
      this.ramCd = 0.85;
      this.flashT = 0.25;
      dmg = Math.round(52 + shipStage * 28 + shipSpeed * 0.55);
      this.hp = Math.max(0, this.hp - dmg);
      rammed = true;
      this.effects?.splash(new THREE.Vector3(dxCenter, wy + 1.5, dzCenter), 2.2);
      if (this.hp <= 0) {
        defeated = true;
        this.dragon.root.visible = false;
      }
    }

    return { rammed, dmg, defeated, hp: this.hp, maxHp: DRAGON_MAX_HP };
  }

  /** Animates dragon in Final Stage Phase 1 (during ultra-long solo reel fight). */
  updateFinalPhase1(dt, fishPoint, waveTime) {
    if (this.finalMode !== "phase1_reel") return;
    this.dragon.root.visible = true;
    const wy = sampleWaveHeight(fishPoint.x, fishPoint.z, waveTime, 1.4);
    this.dragon.root.position.set(fishPoint.x, wy - 1.2, fishPoint.z);
    this.dragon.root.rotation.y = Math.sin(waveTime * 2.2) * 0.45;
    this._animateDragon(waveTime * 1.45, false);
  }

  /**
   * Updates Final Stage Phase 2 (Dragon Transformed & Fishing YOU on max-tier waves!).
   * Returns { timeLeft, hitFish, survived, pullX, pullZ }
   */
  updateFinalPhase2(dt, shipX, shipZ, waveTime, waveScale) {
    if (this.finalMode !== "phase2_escape") return null;

    this.escapeTimer = Math.max(0, this.escapeTimer - dt);
    // Transformed giant Dragon looms high behind/beside the player, tugging the golden-crimson fishing line!
    const loomX = shipX + Math.sin(waveTime * 0.6) * 18;
    const loomZ = shipZ + 38;
    const loomY = 14.5 + Math.sin(waveTime * 1.7) * 2.4;
    this.dragon.root.position.set(loomX, loomY, loomZ);
    this.dragon.root.rotation.y = Math.atan2(shipX - loomX, shipZ - loomZ);
    this._animateDragon(waveTime * 1.85, false);

    // Update glowing reverse-fishing line from Dragon's jaws down to the player's surfboard!
    const posAttr = this.tetherLine.geometry.attributes.position;
    posAttr.setXYZ(0, loomX, loomY + 6.5, loomZ - 9);
    const pWy = sampleWaveHeight(shipX, shipZ, waveTime, waveScale);
    posAttr.setXYZ(1, shipX, pWy + 0.9, shipZ);
    posAttr.needsUpdate = true;

    // Gentle fishing pull back toward the Dragon — forces player to keep wave-pumping & surfing fast!
    const toDX = loomX - shipX;
    const toDZ = loomZ - shipZ;
    const dLen = Math.hypot(toDX, toDZ) || 1;
    const pullStrength = 4.2 + Math.sin(waveTime * 2.6) * 2.4;
    const pullX = (toDX / dLen) * pullStrength;
    const pullZ = (toDZ / dLen) * pullStrength;

    // Summon waves of diverse sea fish/monsters converging from ahead & sides!
    this.summonCd -= dt;
    const maxFish = 14;
    if (this.summonCd <= 0 && this.summonedFish.length < maxFish) {
      this.summonCd = randRange(0.55, 0.95);
      const kinds = ["shark", "eel", "marlin", "crimson"];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const mesh = buildSummonedFishMesh(kind);
      // Spawn ahead or to the flanks of the escaping player
      const spawnAng = randRange(-Math.PI * 0.85, Math.PI * 0.85);
      const dist = randRange(34, 56);
      const fx = shipX + Math.sin(spawnAng) * dist;
      const fz = shipZ - Math.cos(spawnAng) * dist;
      const spd = randRange(15, 25);
      const aimX = shipX + randRange(-8, 8) - fx;
      const aimZ = shipZ + randRange(-8, 8) - fz;
      const al = Math.hypot(aimX, aimZ) || 1;
      mesh.position.set(fx, 0, fz);
      this.summonGroup.add(mesh);
      this.summonedFish.push({
        mesh,
        kind,
        vx: (aimX / al) * spd,
        vz: (aimZ / al) * spd,
        life: 6.5,
      });
    }

    let hitFish = false;
    for (let i = this.summonedFish.length - 1; i >= 0; i--) {
      const f = this.summonedFish[i];
      f.life -= dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.z += f.vz * dt;
      const wy = sampleWaveHeight(f.mesh.position.x, f.mesh.position.z, waveTime, waveScale);
      f.mesh.position.y = wy + 0.15 + Math.sin(waveTime * 8 + i) * 0.3;
      f.mesh.rotation.y = Math.atan2(f.vx, f.vz);

      const d2 = (f.mesh.position.x - shipX) ** 2 + (f.mesh.position.z - shipZ) ** 2;
      if (d2 <= 3.1 * 3.1) {
        hitFish = true;
      }
      if (f.life <= 0 || d2 > 95 * 95) {
        this.summonGroup.remove(f.mesh);
        this.summonedFish.splice(i, 1);
      }
    }

    return {
      timeLeft: this.escapeTimer,
      hitFish,
      survived: this.escapeTimer <= 0 && !hitFish,
      pullX,
      pullZ,
    };
  }

  _animateDragon(t, flash) {
    this.dragon.headGrp.position.y = 7.5 + Math.sin(t * 2.4) * 1.1;
    this.dragon.headGrp.rotation.x = Math.sin(t * 1.9) * 0.14;
    this.dragon.segments.forEach((seg, idx) => {
      seg.position.x = Math.sin(t * 2.8 - idx * 0.65) * (1.2 + idx * 0.28);
      seg.position.y = 5.2 - (idx / 7) * 3.5 + Math.cos(t * 2.4 - idx * 0.5) * 0.85;
    });
    for (const w of this.dragon.wings) {
      w.pivot.rotation.z = w.side * Math.sin(t * 3.1) * 0.36;
    }
    this.dragon.aura.scale.setScalar(1 + Math.sin(t * 3.5) * 0.08);
    this.dragon.scaleMat.emissive.setHex(flash ? 0xffffff : 0x000000);
    this.dragon.scaleMat.emissiveIntensity = flash ? 0.6 : 0;
  }
}
