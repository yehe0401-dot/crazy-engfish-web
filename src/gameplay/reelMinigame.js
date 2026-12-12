// The reel-in fight: tension vs catch-progress with telegraphed surges, fish
// fatigue, gear modifiers, a wandering fight point on the water, leaping fish
// during surges, and the final landing arc into the boat/dock.

import * as THREE from "three";
import { CONFIG } from "../data/config.js";
import { events } from "../state/gameState.js";
import { FISH_BY_ID } from "../data/fishData.js";
import { createFishMesh } from "../fish/fishFactory.js";
import { clamp, lerp, randRange } from "../utils/utils.js";

const WATER_Y = CONFIG.water.level;

export class ReelFight {
  constructor(scene, effects, audio) {
    this.scene = scene;
    this.effects = effects;
    this.audio = audio;
    this.active = false;
    this.phase = "idle"; // idle | fight | landing
    this.fishPoint = new THREE.Vector3();
    this.playerSpot = new THREE.Vector3();
    this.fishMesh = null;
  }

  /**
   * @param {object} fish   rolled fish instance
   * @param {Vector3} startPos bobber position when hooked
   * @param {Vector3} playerSpot
   * @param {object} stats { reelSpeed, lineStrength, control }
   */
  start(fish, startPos, playerSpot, stats) {
    this.fish = fish;
    this.stats = stats;
    this.playerSpot.copy(playerSpot);
    this.active = true;
    this.phase = "fight";
    this.t = 0;
    this.reeling = false;
    this.tension = CONFIG.reel.startTension;
    this.progress = CONFIG.reel.startProgress;

    const dx = startPos.x - playerSpot.x;
    const dz = startPos.z - playerSpot.z;
    this.startDist = Math.max(4, Math.sqrt(dx * dx + dz * dz));
    this.angle = Math.atan2(dx, dz); // angle around player, z-forward convention
    this.angleDrift = randRange(0.2, 0.5) * (Math.random() < 0.5 ? -1 : 1);
    this.fishPoint.copy(startPos);
    this.fishPoint.y = WATER_Y;

    this.surgeState = "calm"; // calm | telegraph | active
    this.surgeTimer = randRange(...fish.fight.surgeEvery) * 0.7; // first surge comes a bit early
    this.surgeT = 0;
    this.splashTimer = 0;

    // a real mesh of the actual rolled fish, revealed during jumps + landing (hidden for giant 3D Sea Dragon / Sea Monster visuals!)
    if (fish.isDragonBoss || fish.isSeaMonster || fish.useExternalVisual) {
      this.fishMesh = null;
    } else {
      this.fishMesh = createFishMesh(FISH_BY_ID[fish.speciesId], fish.sizeCm);
      this.fishMesh.visible = false;
      this.scene.add(this.fishMesh);
    }
    this.jump = null;
    this.landing = null;
  }

  setReeling(on) {
    if (this.phase === "fight") this.reeling = on;
  }

  end() {
    this.active = false;
    this.phase = "idle";
    this.reeling = false;
    if (this.fishMesh) {
      this.scene.remove(this.fishMesh);
      this.fishMesh = null;
    }
  }

  get tired() {
    return this.t > this.fish.fight.stamina;
  }

  // ---------- surge cycle ----------

  updateSurge(dt) {
    const f = this.fish.fight;
    if (this.surgeState === "calm") {
      this.surgeTimer -= dt;
      if (this.surgeTimer <= 0) {
        this.surgeState = "telegraph";
        this.surgeT = CONFIG.reel.telegraphTime;
        this.audio.play("surgeWarn");
        this.tryJump();
      }
    } else if (this.surgeState === "telegraph") {
      this.surgeT -= dt;
      if (this.surgeT <= 0) {
        this.surgeState = "active";
        this.surgeT = randRange(...CONFIG.reel.surgeDuration);
      }
    } else if (this.surgeState === "active") {
      this.surgeT -= dt;
      if (this.surgeT <= 0) {
        this.surgeState = "calm";
        const spacing = this.tired ? CONFIG.reel.tiredSurgeSpacing : 1;
        this.surgeTimer = randRange(...f.surgeEvery) * spacing;
      }
    }
  }

  tryJump() {
    if (this.fish.isDragonBoss || this.fish.isSeaMonster || this.fish.useExternalVisual || this.fish.sizeCm < 30 || Math.random() > 0.75) {
      this.effects.splash(this.fishPoint, (this.fish.isDragonBoss || this.fish.isSeaMonster) ? 2.1 : 0.9);
      return;
    }
    this.jump = { t: 0, dur: 0.85, from: this.fishPoint.clone() };
    this.effects.splash(this.fishPoint, 1.2);
    this.effects.splashCrown?.(this.fishPoint, 1.15);
    this.audio.play("splash", { strength: 0.8 });
  }

  updateJump(dt) {
    if (!this.jump) return;
    this.jump.t += dt;
    const k = this.jump.t / this.jump.dur;
    if (k >= 1) {
      this.effects.splash(this.fishPoint, 1.1);
      this.effects.splashCrown?.(this.fishPoint, 1.0);
      this.effects.ripple(this.fishPoint, 2.4, 1);
      this.fishMesh.visible = false;
      this.jump = null;
      return;
    }
    const h = clamp(this.fish.sizeCm / 110, 0.5, 2.2);
    const arc = Math.sin(k * Math.PI) * h;
    this.fishMesh.visible = true;
    this.fishMesh.position.set(this.fishPoint.x, WATER_Y + arc, this.fishPoint.z);
    this.fishMesh.rotation.z = lerp(0.9, -1.2, k);
    this.fishMesh.rotation.y = this.angle + Math.PI / 2;
  }

  // ---------- main update ----------

  update(dt) {
    if (!this.active) return;

    if (this.phase === "landing") {
      this.updateLanding(dt);
      return;
    }

    const R = CONFIG.reel;
    const f = this.fish.fight;
    this.t += dt;

    const strength = f.strength * (this.tired ? R.tiredStrengthMult : 1);
    const { reelSpeed, lineStrength, control } = this.stats;

    this.updateSurge(dt);
    this.updateJump(dt);
    const surging = this.surgeState === "active";

    const isBoss = Boolean(this.fish.isDragonBoss);
    const isQuickCommon = !isBoss && this.fish.rarity === "common" && !this.fish.isCrown;
    const bossProgScale = isBoss ? 0.22 : (isQuickCommon ? 1.42 : 1.0);
    const bossEscapeScale = isBoss ? 0.42 : 1.0;

    if (this.reeling) {
      // rod control tames how vicious a surge is allowed to get
      const surgeMult = surging ? 1 + (R.surgeReelMult - 1) / control : 1;
      const tensionScale = isBoss ? 0.85 : (isQuickCommon ? 0.82 : 1);
      this.tension += dt * R.tensionGain * strength * surgeMult / lineStrength * tensionScale;
      this.progress += dt * (R.reelRate * reelSpeed / f.heft) * bossProgScale * (surging ? 0.55 : 1);
    } else {
      this.tension -= dt * R.tensionRecover * (surging ? 0.45 : 1);
      if (surging) this.tension += dt * R.surgeRestGain * strength / lineStrength;
      this.progress -= dt * R.escapeRate * strength * bossEscapeScale * (surging ? 1.5 : 0.9);
    }

    // fail states checked on raw values before clamping for display
    if (this.tension >= 100) {
      const fish = this.fish;
      this.end();
      events.emit("fight:snap", { fish });
      return;
    }
    if (this.progress <= 0 && this.t > R.escapeGraceTime) {
      const fish = this.fish;
      this.end();
      events.emit("fight:escape", { fish, reason: isBoss ? "恶龙挣脱了鱼线！返回起点可再次挑战！" : "鱼儿挣脱鱼钩游走了…" });
      return;
    }
    const maxTime = isBoss ? 180 : R.maxFightTime;
    if (this.t > maxTime) {
      const fish = this.fish;
      this.end();
      events.emit("fight:escape", { fish, reason: "鏖战太久，大鱼甩钩逃走了…" });
      return;
    }

    this.tension = clamp(this.tension, 0, 100);

    if (this.progress >= 100) {
      if (isBoss) {
        const fish = this.fish;
        this.end();
        events.emit("fight:dragonPhase1Done", { fish });
        return;
      }
      if (this.fish.isSeaMonster || this.fish.useExternalVisual || !this.fishMesh) {
        const fish = this.fish;
        this.end();
        events.emit("fight:landed", { fish });
        return;
      }
      this.beginLanding();
      return;
    }

    // fight point wanders around the player and closes in with progress
    const dist = lerp(this.startDist, R.minFishDist, this.progress / 100);
    this.angle += Math.sin(this.t * 0.7) * this.angleDrift * dt;
    if (surging) this.angle += Math.sin(this.t * 6) * 1.1 * dt;
    this.fishPoint.set(
      this.playerSpot.x + Math.sin(this.angle) * dist,
      WATER_Y,
      this.playerSpot.z + Math.cos(this.angle) * dist
    );

    this.splashTimer -= dt;
    this._crownCd = (this._crownCd || 0) - dt;
    if (this.splashTimer <= 0 && !this.jump) {
      this.effects.ripple(this.fishPoint, surging ? 2.2 : 1.4, 0.8);
      if (surging || Math.random() < 0.4) this.effects.splash(this.fishPoint, surging ? 0.8 : 0.4);
      // VISUAL_P2-1: hooked fish thrashing throws a cartoon splash crown (throttled, pooled)
      if (surging && this._crownCd <= 0) {
        this.effects.splashCrown?.(this.fishPoint, 0.75);
        this._crownCd = 0.45;
      }
      this.splashTimer = surging ? 0.13 : 0.26;
    }

    events.emit("fight:update", {
      tension: this.tension,
      progress: clamp(this.progress, 0, 100),
      surge: this.surgeState,
      time: this.t,
    });
  }

  // ---------- landing ----------

  beginLanding() {
    this.phase = "landing";
    this.reeling = false;
    this.effects.splash(this.fishPoint, 1.8);
    this.effects.splashCrown?.(this.fishPoint, 1.5);
    this.effects.ripple(this.fishPoint, 3.6, 1.5);
    this.audio.play("splash", { strength: 1.35 });
    const from = this.fishPoint.clone();
    from.y = WATER_Y;

    // 1st-Person Catch Showcase: fish leaps out of the ocean straight up to 1.65m in front of the angler's eyes!
    const eye = this.playerSpot.clone();
    eye.y += 1.52;
    const toWater = from.clone().sub(eye);
    toWater.y = 0;
    if (toWater.lengthSq() < 0.01) toWater.set(0, 0, -1);
    toWater.normalize();

    const showcaseDist = clamp(1.35 + this.fish.sizeCm / 220, 1.35, 2.35);
    const to = eye.clone().addScaledVector(toWater, showcaseDist);
    to.y -= 0.12;

    const mid = from.clone().lerp(to, 0.48);
    mid.y = Math.max(from.y, to.y) + 2.6;
    const baseYaw = Math.atan2(toWater.x, toWater.z) + Math.PI / 2;
    this.landing = { t: 0, flyDur: 0.78, holdDur: 0.95, from, mid, to, baseYaw };
    events.emit("fight:update", { tension: 0, progress: 100, surge: "calm", landing: true });
  }

  updateLanding(dt) {
    const L = this.landing;
    L.t += dt;
    this.fishMesh.visible = true;
    // Animate the real 3D fish's tail wriggling energetically as it's pulled into 1st-person view!
    const tailNode = this.fishMesh.userData?.tail;
    if (tailNode) tailNode.rotation.y = Math.sin(L.t * 24) * 0.45;

    if (L.t <= L.flyDur) {
      // Phase 1: Dramatic splash-out leap along high parabolic arc straight toward 1st-person view!
      const k = clamp(L.t / L.flyDur, 0, 1);
      const ease = 1 - Math.pow(1 - k, 2);
      const a = L.from.clone().lerp(L.mid, ease);
      const b = L.mid.clone().lerp(L.to, ease);
      const p = a.lerp(b, ease);
      this.fishMesh.position.copy(p);
      this.fishMesh.rotation.y = L.baseYaw + Math.sin(L.t * 10) * 0.18;
      this.fishMesh.rotation.z = lerp(0.95, 0.05, ease);
    } else {
      // Phase 2: Close-up 1st-person broadside showcase so you clearly admire the real 3D fish!
      const ht = L.t - L.flyDur;
      const hk = clamp(ht / L.holdDur, 0, 1);
      this.fishMesh.position.copy(L.to);
      this.fishMesh.position.y += Math.sin(ht * 7) * 0.06;
      this.fishMesh.rotation.y = L.baseYaw + Math.sin(ht * 3.5) * 0.42;
      this.fishMesh.rotation.z = Math.sin(ht * 14) * 0.14;
      if (hk >= 1) {
        const fish = this.fish;
        this.end();
        events.emit("fight:landed", { fish });
      }
    }
  }
}
