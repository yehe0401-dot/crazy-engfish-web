// Weighted fishing hook & sinker: flies along arc, splashes into the LIVE wave surface,
// then smoothly SINKS DOWN into the ocean depths beneath the waves!

import * as THREE from "three";
import { CONFIG } from "../data/config.js";
import { sampleWaveHeight } from "../world/water.js";
import { events } from "../state/gameState.js";
import { clamp, lerp } from "../utils/utils.js";

export function zoneForDistance(d) {
  if (d <= CONFIG.zones.shallowMax) return "shallow";
  if (d <= CONFIG.zones.midMax) return "mid";
  return "deep";
}

export class Bobber {
  constructor(scene, effects) {
    this.scene = scene;
    this.effects = effects;
    this.mode = "hidden"; // hidden | flying | floating | retrieving
    this.vel = new THREE.Vector3();
    this.playerSpot = new THREE.Vector3();
    this.surfacePos = new THREE.Vector3();
    this.floatT = 0;
    this.flightT = 0;
    this.dip = 0;
    this.dipTarget = 0;
    this.sinkDepth = 0;
    this.targetSinkDepth = 2.2;
    this.rippleTimer = 0;
    this.group = this.build();
    this.group.visible = false;
    scene.add(this.group);
  }

  build() {
    // Sleek metallic sinker weight + glowing lure + curved silver hook
    const g = new THREE.Group();
    const sinker = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: 0x627385, metalness: 0.7, roughness: 0.3 })
    );
    sinker.position.y = 0.05;
    const lure = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0xffd24d, emissive: 0xffa629, emissiveIntensity: 0.55, roughness: 0.3,
      })
    );
    lure.position.y = -0.05;
    const hook = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI * 1.35),
      new THREE.MeshStandardMaterial({ color: 0xdce6f0, metalness: 0.85, roughness: 0.2 })
    );
    hook.position.set(0.02, -0.11, 0);
    hook.rotation.z = Math.PI * 0.85;
    g.add(sinker, lure, hook);
    return g;
  }

  get pos() {
    return this.group.position;
  }

  /** World point right on the live ocean wave surface directly above the sunken hook (for splashes & '!' icon). */
  get surfacePoint() {
    return this.surfacePos;
  }

  get distanceFromPlayer() {
    const dx = this.pos.x - this.playerSpot.x;
    const dz = this.pos.z - this.playerSpot.z;
    return Math.sqrt(dx * dx + dz * dz);
  }

  launch(origin, velocity, playerSpot, targetDepthM = 12) {
    this.playerSpot.copy(playerSpot);
    this.group.position.copy(origin);
    this.surfacePos.copy(origin);
    this.vel.copy(velocity);
    this.mode = "flying";
    this.flightT = 0;
    this.dip = 0;
    this.dipTarget = 0;
    this.sinkDepth = 0;
    // Deeper cast -> hook sinks visibly deeper under the live wave surface!
    this.targetSinkDepth = clamp(1.2 + targetDepthM * 0.08, 1.4, 6.5);
    this.group.visible = true;
  }

  setDip(target) {
    this.dipTarget = target;
  }

  startRetrieve() {
    if (this.mode === "floating" || this.mode === "flying") this.mode = "retrieving";
  }

  hide() {
    this.mode = "hidden";
    this.group.visible = false;
    this.dip = 0;
    this.dipTarget = 0;
    this.sinkDepth = 0;
  }

  land(surfY) {
    this.group.position.y = surfY;
    this.surfacePos.set(this.group.position.x, surfY, this.group.position.z);
    this.mode = "floating";
    this.floatT = 0;
    this.sinkDepth = 0;
    const speed = this.vel.length();
    const d = this.distanceFromPlayer;
    this.effects.splash(this.surfacePos, clamp(speed / 12, 0.6, 1.5));
    this.effects.splashCrown?.(this.surfacePos, clamp(speed / 14, 0.55, 1.3));
    this.effects.ripple(this.surfacePos, 3.2, 1.4);
    events.emit("bobber:landed", { distance: d, zone: zoneForDistance(d), pos: this.surfacePos.clone() });
  }

  update(dt, waveTime = 0, waveScale = 0.3) {
    const surfY = sampleWaveHeight(this.group.position.x, this.group.position.z, waveTime, waveScale);
    this.surfacePos.set(this.group.position.x, surfY, this.group.position.z);

    switch (this.mode) {
      case "flying": {
        this.flightT += dt;
        this.vel.y -= CONFIG.cast.gravity * dt;
        this.group.position.addScaledVector(this.vel, dt);
        this.group.rotation.x += dt * 6;
        if (this.group.position.y <= surfY + 0.04 || this.flightT > 6) this.land(surfY);
        break;
      }
      case "floating": {
        this.floatT += dt;
        // Hook smoothly SINKS DOWN beneath the live wave surface into the depths!
        this.sinkDepth = lerp(this.sinkDepth, this.targetSinkDepth, 1 - Math.exp(-1.6 * dt));
        this.dip = lerp(this.dip, this.dipTarget, 1 - Math.exp(-14 * dt));
        this.group.position.y = surfY - this.sinkDepth - this.dip * 1.4;
        this.group.rotation.x = Math.sin(this.floatT * 1.5) * 0.08;
        this.group.rotation.z = Math.cos(this.floatT * 1.2) * 0.08;

        // Subtle surface ripples where the sunken line pierces the waves (stronger on bites!)
        this.rippleTimer -= dt;
        if (this.dipTarget > 0.05 && Math.random() < dt * 7) {
          this.effects.ripple(this.surfacePos, 2.0, 1.0);
        } else if (this.rippleTimer <= 0) {
          this.effects.ripple(this.surfacePos, 1.4, 0.7);
          this.rippleTimer = 0.85;
        }
        break;
      }
      case "retrieving": {
        const dir = new THREE.Vector3().subVectors(this.playerSpot, this.pos);
        dir.y = 0;
        const dist = dir.length();
        if (dist < 2.6) {
          this.hide();
          events.emit("bobber:retrieved");
          return;
        }
        dir.normalize();
        this.group.position.addScaledVector(dir, CONFIG.bite.retrieveSpeed * dt);
        this.floatT += dt;
        this.sinkDepth = lerp(this.sinkDepth, 0.15, 1 - Math.exp(-5 * dt));
        this.group.position.y = surfY - this.sinkDepth;
        this.rippleTimer -= dt;
        if (this.rippleTimer <= 0) {
          this.effects.ripple(this.surfacePos, 1.3, 0.75);
          this.rippleTimer = 0.16;
        }
        break;
      }
      default:
        break;
    }
  }
}
