import * as THREE from "three";
import { getIslandWalk } from "../gameplay/shoreTravel.js";
import { buildNpcAngler } from "./oceanFish.js";
import { createFishMesh } from "../fish/fishFactory.js";
import { FISH_BY_ID } from "../data/fishData.js";
import { sampleWaveHeight } from "./water.js";

export function duelPosition(island) {
  const walk = getIslandWalk(island);
  const z = walk.pier.maxZ - 2.5;
  return { x: island.x, y: walk.pier.y, z, walk };
}

export class DuelStage {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.round = null;
    this.npc = null;
    this.displayed = null;
    this.hiddenAnglers = [];

    const seatMaterial = new THREE.MeshLambertMaterial({ color: 0x735237 });
    this.seats = [0, 1].map(() => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.36, 0.46), seatMaterial);
      this.group.add(seat);
      return seat;
    });

    // Overhead bite/fail cue above opponent so player can read opponent status at a glance
    this.cueGroup = new THREE.Group();
    this.cueGroup.visible = false;
    this.biteMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    this.failMat = new THREE.MeshBasicMaterial({ color: 0x7bc6ff });
    this.cueBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.11), this.biteMat);
    this.cueBar.position.y = 0.28;
    this.cueDot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), this.biteMat);
    this.cueGroup.add(this.cueBar, this.cueDot);
    this.group.add(this.cueGroup);

    // Water ripple ring under opponent's bobber during cast/bite/reel/fail
    this.ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.44, 18),
      new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    this.ripple.rotation.x = -Math.PI / 2;
    this.ripple.visible = false;
    this.group.add(this.ripple);
  }

  show(round, island, anglers) {
    if (round === this.round) return;
    for (const npc of this.hiddenAnglers) npc.root.visible = !npc.recruit?.hired;
    this.hiddenAnglers = [];
    this.round = round;
    this.group.visible = Boolean(round);
    if (!round) return;
    this.position = duelPosition(island);
    this.hiddenAnglers = anglers.filter(npc => npc.islandId === island.id && npc.root.visible &&
      Math.hypot(npc.worldX - this.position.x, npc.worldZ - this.position.z) < 8.5);
    for (const npc of this.hiddenAnglers) npc.root.visible = false;
    const skin = round.opponentSkin ?? 0;
    if (this.npc) {
      if (this.skin === skin) return;
      this.group.remove(this.npc.root);
    }
    this.skin = skin;
    this.npc = buildNpcAngler(skin);
    this.npc.beacon.visible = false;
    this.npc.root.rotation.y = Math.PI;
    this.group.add(this.npc.root);
  }

  update(round, island, duel, t, waveScale, camera, dt, anglers) {
    this.show(round, island, anglers);
    if (!round) return;
    const { x, y, z } = this.position;

    // Player stands at (x - 0.85, y, z - 1.5) facing +Z; opponent fishes slightly ahead-left
    // at (x + 0.65, y, z + 1.85) so they are clearly visible in the 1st-person fishing camera!
    const npcX = x + 0.65;
    const npcZ = z + 1.85;
    this.seats[0].position.set(x - 0.85, y + 0.15, z - 1.68);
    this.seats[1].position.set(npcX, y + 0.15, npcZ - 0.22);

    const npc = this.npc;
    const state = duel.npcState || "wait";
    const dur = Math.max(0.2, duel.npcStateDur || 1);
    const p = Math.min(1, (duel.npcStateT || 0) / dur);
    const castDist = duel.npcCastDist || 11.5;

    npc.mixer?.update(dt);

    // Expressive body & rod fishing animations per phase
    let rodPitch = Math.sin(t * 1.7) * 0.03;
    let rodRoll = 0;
    let bodyTiltX = 0;
    let bodyYaw = Math.PI;
    let bodyBobY = 0;
    let showBobber = round.npcCount < 10 && state !== "done";
    let bobberX = npcX + 0.45;
    let bobberZ = npcZ + castDist;
    let bobberYOffset = 0.08;
    let showRipple = false;
    let rippleScale = 1;

    if (state === "charge") {
      // Lean back & pull rod overhead to charge
      const ease = Math.sin(p * Math.PI * 0.5);
      rodPitch = 0.62 * ease;
      bodyTiltX = -0.14 * ease;
      showBobber = false;
    } else if (state === "cast") {
      // Whip rod forward & launch bobber in a smooth arc into the sea
      rodPitch = 0.62 * (1 - p) - 0.48 * Math.sin(p * Math.PI);
      bodyTiltX = 0.18 * Math.sin(p * Math.PI);
      const flight = Math.min(1, p / 0.88);
      bobberZ = npcZ + 2.4 + flight * (castDist - 2.4);
      bobberYOffset = 0.1 + Math.sin(flight * Math.PI) * 3.4;
      if (p > 0.82) {
        showRipple = true;
        rippleScale = 0.8 + (p - 0.82) * 8;
      }
    } else if (state === "wait") {
      // Calm wait with subtle rod sway & floating bobber
      rodPitch = Math.sin(t * 1.9) * 0.035;
      bodyBobY = Math.sin(t * 2.1) * 0.025;
      bobberYOffset = 0.06 + Math.sin(t * 3.8) * 0.05;
    } else if (state === "bite") {
      // Urgent nibble! Rod tip jerks, bobber plunges & splashes
      rodPitch = -0.14 + Math.sin(t * 28) * 0.09;
      bodyTiltX = 0.08;
      bobberYOffset = -0.12 + Math.sin(t * 32) * 0.12;
      showRipple = true;
      rippleScale = 0.7 + ((t * 3.2) % 1) * 1.5;
    } else if (state === "reel") {
      // Intense tug-of-war: lean back, shake rod side-to-side, fish darts in water
      rodPitch = 0.34 + Math.sin(t * 17) * 0.11;
      rodRoll = Math.sin(t * 9.5) * 0.18;
      bodyTiltX = -0.16 + Math.sin(t * 14) * 0.04;
      bodyYaw = Math.PI + Math.sin(t * 7.5) * 0.12;
      const pullIn = 1 - p * 0.55;
      bobberX = npcX + 0.45 + Math.sin(t * 8.5) * 1.25 * pullIn;
      bobberZ = npcZ + Math.max(3.6, castDist * pullIn);
      bobberYOffset = -0.06 + Math.abs(Math.sin(t * 18)) * 0.14;
      showRipple = true;
      rippleScale = 0.9 + ((t * 4.0) % 1) * 1.9;
    } else if (state === "catch") {
      // Triumphant lift!
      rodPitch = 0.56 * Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5);
      bodyBobY = Math.abs(Math.sin(p * Math.PI * 3)) * 0.16;
      showBobber = false;
    } else if (state === "fail") {
      // Snap-back & disappointed droop + head shake!
      rodPitch = p < 0.25 ? 0.55 * (1 - p * 4) : -0.34 * Math.min(1, (p - 0.25) / 0.4);
      bodyTiltX = p < 0.25 ? -0.12 : 0.18 * Math.sin(Math.min(1, (p - 0.25) / 0.6) * Math.PI * 0.5);
      bodyYaw = Math.PI + Math.sin(p * Math.PI * 5) * 0.24;
      showBobber = p < 0.3;
      bobberZ = npcZ + Math.max(2.6, castDist * (0.55 - p));
      bobberYOffset = 0.35 + p * 1.4;
      if (p < 0.5) {
        showRipple = true;
        rippleScale = 1.0 + p * 3.0;
      }
    } else if (state === "done") {
      rodPitch = -0.08;
      showBobber = false;
    }

    npc.root.position.set(npcX, y + bodyBobY, npcZ);
    npc.root.rotation.set(bodyTiltX, bodyYaw, 0);
    npc.rodPivot.rotation.set(rodPitch, 0, rodRoll);

    const waveY = sampleWaveHeight(bobberX, bobberZ, t, waveScale);
    npc.waterPoint.set(bobberX, waveY + bobberYOffset, bobberZ);
    npc.root.updateMatrixWorld();
    npc.rodPivot.worldToLocal(npc.waterPoint);
    npc.bobber.position.copy(npc.waterPoint);
    npc.bobber.visible = showBobber;
    npc.line.visible = showBobber;
    const pos = npc.line.geometry.attributes.position;
    pos.setXYZ(1, npc.waterPoint.x, npc.waterPoint.y, npc.waterPoint.z);
    pos.needsUpdate = true;
    npc.line.frustumCulled = false;

    this.ripple.visible = showRipple;
    if (showRipple) {
      this.ripple.position.set(bobberX, waveY + 0.05, bobberZ);
      this.ripple.scale.setScalar(rippleScale);
      this.ripple.material.opacity = Math.max(0.12, 0.72 - rippleScale * 0.22);
    }

    // Overhead cue (! on bite, blue droop mark on fail)
    const showCue = state === "bite" || state === "fail";
    this.cueGroup.visible = showCue;
    if (showCue) {
      const mat = state === "bite" ? this.biteMat : this.failMat;
      this.cueBar.material = mat;
      this.cueDot.material = mat;
      this.cueBar.rotation.z = state === "fail" ? Math.PI * 0.14 * Math.sin(t * 14) : 0;
      this.cueGroup.position.set(npcX, y + 2.25 + Math.sin(t * 10) * 0.08, npcZ);
      this.cueGroup.lookAt(camera.position);
    }

    const handoff = duel.finishTime > 0 && round.verdict !== 0;
    const lifted = state === "catch" && duel.lastNpcFish && round.npcCount > 0;
    const fish = handoff ? (round.verdict > 0 ? round.npcBest : round.best) : lifted ? duel.lastNpcFish : null;
    if (fish && this.displayed !== fish) {
      if (this.fishMesh) this.group.remove(this.fishMesh);
      this.fishMesh = createFishMesh(FISH_BY_ID[fish.speciesId], fish.sizeCm);
      this.fishMesh.scale.multiplyScalar(1.15);
      this.group.add(this.fishMesh);
      this.displayed = fish;
    }
    if (this.fishMesh) {
      this.fishMesh.visible = Boolean(fish);
      if (fish) {
        const progress = handoff ? Math.min(1, (3.4 - duel.finishTime) / 1.65) : 0;
        const fx = handoff ? npcX + (x - 0.85 - npcX) * (round.verdict > 0 ? progress : 1 - progress) : npcX + 0.25;
        const fz = handoff ? npcZ + (z - 0.3 - npcZ) * (round.verdict > 0 ? progress : 1 - progress) : npcZ + 1.05;
        this.fishMesh.position.set(fx, y + 1.25 + Math.sin((handoff ? progress : p) * Math.PI) * 0.45, fz);
        this.fishMesh.rotation.y = Math.PI / 2 + Math.sin(t * 10) * 0.15;
      }
    }
  }
}
