// Pooled particle & ambience effects: splashes, expanding ripples, floating
// motes (fireflies at night) and occasional bird flocks. Capped pool sizes
// keep draw calls and allocation pressure low.
// VISUAL_P2-1: ripples / splash droplets / 3D cartoon splash crowns hug the live wave field.

import * as THREE from "three";
import { CONFIG } from "../data/config.js";
import { randRange, clamp, lerp } from "../utils/utils.js";
import { sampleWaveField } from "./water.js";

const WATER_Y = CONFIG.water.level;

// VISUAL_P2-1: shared scratch objects (zero per-frame allocation for crown / ripple orientation)
const _UP = new THREE.Vector3(0, 1, 0);
const _tmpN = new THREE.Vector3();
const _tmpP = new THREE.Vector3();
const _tmpS = new THREE.Vector3();
const _tmpM = new THREE.Matrix4();
const _identQ = new THREE.Quaternion();
const MAX_TILT_Y = 0.55; // clamp normal so ripples never stand up vertically on extreme crests

/**
 * Samples the live CPU wave field (same field as the GPU water shader / sampleWaveHeight) and
 * writes the clamped surface normal into outNormal. Returns absolute surface height.
 */
function sampleSurface(water, x, z, outNormal) {
  if (!water) {
    if (outNormal) outNormal.copy(_UP);
    return WATER_Y;
  }
  const f = sampleWaveField(x, z, Number(water.time) || 0, Number(water.waveScale) || 0);
  if (outNormal) {
    outNormal.set(-(f.gradientX || 0), 1, -(f.gradientZ || 0)).normalize();
    if (outNormal.y < MAX_TILT_Y) {
      const hLen = Math.hypot(outNormal.x, outNormal.z) || 1;
      const k = Math.sqrt(1 - MAX_TILT_Y * MAX_TILT_Y) / hLen;
      outNormal.set(outNormal.x * k, MAX_TILT_Y, outNormal.z * k);
    }
  }
  return WATER_Y + (Number.isFinite(f.height) ? f.height : 0);
}

function makeDotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.userData.shared = true;
  return tex;
}

const SPLASH_PARTICLES = 26;

class SplashBurst {
  constructor(scene, dotTex) {
    this.positions = new Float32Array(SPLASH_PARTICLES * 3);
    this.velocities = new Float32Array(SPLASH_PARTICLES * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.mat = new THREE.PointsMaterial({
      size: 0.16,
      map: dotTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      color: 0xdcf2ff,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.visible = false;
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.life = 0;
    this.maxLife = 0.7;
  }

  fire(pos, strength, surfY = WATER_Y) {
    this.life = this.maxLife;
    for (let i = 0; i < SPLASH_PARTICLES; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.35 * strength;
      this.positions[i * 3] = pos.x + Math.cos(a) * r * 0.4;
      this.positions[i * 3 + 1] = surfY + 0.05;
      this.positions[i * 3 + 2] = pos.z + Math.sin(a) * r * 0.4;
      this.velocities[i * 3] = Math.cos(a) * randRange(0.4, 1.6) * strength;
      this.velocities[i * 3 + 1] = randRange(1.6, 3.6) * strength;
      this.velocities[i * 3 + 2] = Math.sin(a) * randRange(0.4, 1.6) * strength;
    }
    this.mat.size = 0.13 * clamp(strength, 0.6, 1.8);
    this.geo.attributes.position.needsUpdate = true;
    this.points.visible = true;
  }

  update(dt) {
    if (this.life <= 0) return;
    this.life -= dt;
    if (this.life <= 0) {
      this.points.visible = false;
      return;
    }
    for (let i = 0; i < SPLASH_PARTICLES; i++) {
      this.velocities[i * 3 + 1] -= 7.5 * dt;
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
    }
    this.mat.opacity = (this.life / this.maxLife) * 0.9;
    this.geo.attributes.position.needsUpdate = true;
  }
}

class Ripple {
  constructor(scene, geo, effects) {
    this.effects = effects;
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xcfeaf5,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    // geo is pre-rotated into the XZ plane (+Y normal) so the mesh quaternion can follow the wave normal
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.t = 1;
    this.dur = 1.2;
    this.maxScale = 3;
    this.x = 0;
    this.z = 0;
  }

  /** VISUAL_P2-1: snap onto the live wave surface (height + tilt) so big swells never swallow the ring. */
  _hugSurface(scale) {
    const y = sampleSurface(this.effects?.water, this.x, this.z, _tmpN);
    // Small lift grows with ring size: a flat ring on a curved swell needs a bit more clearance at its rim
    this.mesh.position.set(this.x, y + 0.03 + scale * 0.018, this.z);
    this.mesh.quaternion.setFromUnitVectors(_UP, _tmpN);
  }

  fire(pos, maxScale, dur) {
    this.t = 0;
    this.dur = dur;
    this.maxScale = maxScale;
    this.x = pos.x;
    this.z = pos.z;
    this.mesh.scale.setScalar(0.35);
    this._hugSurface(0.35);
    this.mesh.visible = true;
  }

  update(dt) {
    if (this.t >= 1) return;
    this.t = Math.min(1, this.t + dt / this.dur);
    const s = lerp(0.35, this.maxScale, 1 - Math.pow(1 - this.t, 2));
    this.mesh.scale.setScalar(s);
    this._hugSurface(s);
    this.mat.opacity = Math.pow(1 - this.t, 1.7) * 0.55;
    if (this.t >= 1) this.mesh.visible = false;
  }
}

// VISUAL_P2-1: Wind Waker style 3D cartoon splash crown (expanding jagged water ring + low-poly foam balls).
const CROWN_POOL = 6;
const CROWN_BALLS = 6;

function makeCrownGeometry() {
  // Open-ended flared cylinder, base at y=0, jagged scalloped top rim (cartoon water crown)
  const geo = new THREE.CylinderGeometry(1.0, 0.62, 1, 36, 2, true);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0.99) {
      const a = Math.atan2(pos.getZ(i), pos.getX(i));
      const spike = 0.5 + 0.5 * Math.sin(a * 9);
      pos.setY(i, y - 0.32 + spike * 0.42);
      const flare = 1 + spike * 0.12;
      pos.setX(i, pos.getX(i) * flare);
      pos.setZ(i, pos.getZ(i) * flare);
    }
  }
  geo.computeVertexNormals();
  geo.userData.shared = true;
  return geo;
}

class SplashCrown {
  constructor(scene, geo) {
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xf0fbff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ring = new THREE.Mesh(geo, this.mat);
    this.ring.visible = false;
    this.ring.renderOrder = 3;
    scene.add(this.ring);
    this.t = 1;
    this.dur = 0.8;
    this.strength = 1;
    this.ox = 0;
    this.oy = 0;
    this.oz = 0;
    // Per-ball launch params (preallocated typed arrays — zero GC on fire/update)
    this.ballCos = new Float32Array(CROWN_BALLS);
    this.ballSin = new Float32Array(CROWN_BALLS);
    this.ballVh = new Float32Array(CROWN_BALLS);
    this.ballVy = new Float32Array(CROWN_BALLS);
    this.ballSize = new Float32Array(CROWN_BALLS);
    this.ballCount = CROWN_BALLS;
  }

  get active() { return this.t < 1; }
}

class BirdFlock {
  constructor(scene, color) {
    this.group = new THREE.Group();
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.55, 0.08, 0.12, 0.55, 0.08, -0.12]), 3)
    );
    wingGeo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    this.birds = [];
    const n = 5 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const bird = new THREE.Group();
      const l = new THREE.Mesh(wingGeo, mat);
      const r = new THREE.Mesh(wingGeo, mat);
      r.scale.x = -1;
      bird.add(l, r);
      bird.position.set(randRange(-4, 4), randRange(-1.5, 1.5), randRange(-3, 3));
      bird.userData = { l, r, phase: Math.random() * Math.PI * 2 };
      this.birds.push(bird);
      this.group.add(bird);
    }
    scene.add(this.group);
    this.t = 0;
    this.dur = randRange(26, 40);
    const side = Math.random() < 0.5 ? -1 : 1;
    this.from = new THREE.Vector3(side * 220, randRange(28, 55), randRange(-160, -40));
    this.to = new THREE.Vector3(-side * 220, randRange(30, 60), randRange(-140, -20));
    this.group.position.copy(this.from);
    this.group.lookAt(this.to);
    this.done = false;
    this.scene = scene;
  }

  update(dt) {
    this.t += dt;
    const k = this.t / this.dur;
    if (k >= 1) {
      this.scene.remove(this.group);
      this.done = true;
      return;
    }
    this.group.position.lerpVectors(this.from, this.to, k);
    const flap = this.t * 9;
    for (const b of this.birds) {
      const a = Math.sin(flap + b.userData.phase) * 0.7;
      b.userData.l.rotation.z = a;
      b.userData.r.rotation.z = -a;
    }
  }
}

export class Effects {
  constructor(scene, water = null) {
    this.scene = scene;
    this.water = water;
    this.dotTex = makeDotTexture();
    this.splashes = Array.from({ length: 8 }, () => new SplashBurst(scene, this.dotTex));
    this.rippleGeo = new THREE.RingGeometry(0.86, 1, 36);
    this.rippleGeo.rotateX(-Math.PI / 2);
    this.rippleGeo.userData.shared = true;
    this.ripples = Array.from({ length: 14 }, () => new Ripple(scene, this.rippleGeo, this));
    this.buildSplashCrowns(scene);
    this.flocks = [];
    // Pooled world-space foam wake ring buffer sharing assets/ocean/ocean_foam.png (zero per-emit allocation!)
    const wakeGeo = new THREE.PlaneGeometry(0.95, 1.65);
    wakeGeo.rotateX(-Math.PI / 2);
    let wakeFoamTex = null;
    if (typeof THREE.TextureLoader === "function") {
      try {
        wakeFoamTex = new THREE.TextureLoader().load("assets/ocean/ocean_foam.png", (t) => {
          t.wrapS = THREE.RepeatWrapping;
          t.wrapT = THREE.RepeatWrapping;
          t.needsUpdate = true;
        });
      } catch {}
    }
    this.wakes = Array.from({ length: 48 }, () => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        alphaMap: wakeFoamTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(wakeGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      scene.add(mesh);
      return { mesh, mat, vx: 0, vz: 0, life: 0, maxLife: 1, baseScale: 1 };
    });
    this.wakeIdx = 0;
    this.wakeTimer = 0;
    this.birdTimer = randRange(8, 20);
    this.birdsEnabled = true;
    this.birdColor = 0x1c2228;
    this.motes = this.buildMotes();
    scene.add(this.motes);
  }

  buildMotes() {
    const count = 110;
    const positions = new Float32Array(count * 3);
    this.moteSeeds = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = randRange(-20, 20);
      positions[i * 3 + 1] = randRange(0.4, 7);
      positions[i * 3 + 2] = randRange(-26, 8);
      this.moteSeeds[i * 2] = Math.random() * Math.PI * 2;
      this.moteSeeds[i * 2 + 1] = randRange(0.2, 0.7);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.06,
      map: this.dotTex,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      color: 0xfff7d9,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return points;
  }

  setLocationAmbient(loc) {
    this.birdsEnabled = loc.ambience.birds || loc.ambience.gulls;
    this.birdColor = loc.ambience.gulls ? 0xe8ecf0 : 0x1c2228;
  }

  /** VISUAL_P2-1: bind the live WaterSurface (reads water.time / water.waveScale every sample). */
  setWaveSource(water) {
    this.water = water || null;
  }

  /** Absolute live wave surface height at (x, z); falls back to the flat water level without a source. */
  surfaceHeightAt(x, z) {
    return sampleSurface(this.water, x, z, null);
  }

  buildSplashCrowns(scene) {
    this.crownGeo = makeCrownGeometry();
    this.crowns = Array.from({ length: CROWN_POOL }, () => new SplashCrown(scene, this.crownGeo));
    this.crownIdx = 0;
    // All foam balls of all crowns share ONE low-poly InstancedMesh (1 draw call, hidden when idle)
    const ballGeo = new THREE.IcosahedronGeometry(1, 0);
    ballGeo.userData.shared = true;
    this.crownBallMat = new THREE.MeshLambertMaterial({ color: 0xf4fcff, emissive: 0x5f8a9c, flatShading: true });
    this.crownBalls = new THREE.InstancedMesh(ballGeo, this.crownBallMat, CROWN_POOL * CROWN_BALLS);
    this.crownBalls.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.crownBalls.frustumCulled = false;
    this.crownBalls.renderOrder = 3;
    _tmpM.makeScale(0, 0, 0);
    for (let i = 0; i < CROWN_POOL * CROWN_BALLS; i++) this.crownBalls.setMatrixAt(i, _tmpM);
    this.crownBalls.instanceMatrix.needsUpdate = true;
    this.crownBalls.visible = false;
    scene.add(this.crownBalls);
  }

  /**
   * VISUAL_P2-1: pooled 3D cartoon splash crown snapped onto the live wave surface (height + tilt).
   * Used for cast entry, hooked-fish thrashing and fish breaching. Zero allocation per call.
   */
  splashCrown(pos, strength = 1) {
    if (!pos || !this.crowns) return;
    const s = clamp(Number(strength) || 1, 0.35, 2.2);
    let c = null;
    for (let i = 0; i < this.crowns.length; i++) {
      if (!this.crowns[i].active) { c = this.crowns[i]; break; }
    }
    if (!c) c = this.crowns[this.crownIdx++ % this.crowns.length];
    c.t = 0;
    c.strength = s;
    c.dur = 0.72 + s * 0.16;
    c.ox = pos.x;
    c.oz = pos.z;
    c.oy = sampleSurface(this.water, pos.x, pos.z, _tmpN);
    c.ring.position.set(c.ox, c.oy - 0.04, c.oz);
    c.ring.quaternion.setFromUnitVectors(_UP, _tmpN);
    c.ring.scale.set(0.3 * s, 0.02, 0.3 * s);
    c.mat.opacity = 0.85;
    c.ring.visible = true;
    c.ballCount = 4 + Math.floor(Math.random() * 3); // 4..6 foam balls
    const base = Math.random() * Math.PI * 2;
    for (let i = 0; i < CROWN_BALLS; i++) {
      const a = base + (i / c.ballCount) * Math.PI * 2 + randRange(-0.25, 0.25);
      c.ballCos[i] = Math.cos(a);
      c.ballSin[i] = Math.sin(a);
      c.ballVh[i] = randRange(0.9, 1.7) * s;
      c.ballVy[i] = randRange(2.4, 3.5) * Math.sqrt(s);
      c.ballSize[i] = randRange(0.09, 0.15) * (0.7 + 0.45 * s);
    }
    this.crownBalls.visible = true;
  }

  updateSplashCrowns(dt) {
    if (!this.crowns || !this.crownBalls.visible) return;
    let anyActive = false;
    const g = 9.0;
    for (let ci = 0; ci < this.crowns.length; ci++) {
      const c = this.crowns[ci];
      const baseIdx = ci * CROWN_BALLS;
      if (!c.active) {
        if (c.ring.visible) {
          c.ring.visible = false;
          _tmpM.makeScale(0, 0, 0);
          for (let i = 0; i < CROWN_BALLS; i++) this.crownBalls.setMatrixAt(baseIdx + i, _tmpM);
        }
        continue;
      }
      anyActive = true;
      c.t = Math.min(1, c.t + dt / c.dur);
      const k = c.t;
      const s = c.strength;
      // Expanding crown ring: shoots up fast, then collapses back into the swell while widening
      const easeOut = 1 - Math.pow(1 - k, 2.2);
      const r = lerp(0.3, 1.3, easeOut) * s;
      const h = Math.max(0.02, Math.sin(Math.min(1, k * 1.35) * Math.PI) * 0.8 * s);
      c.ring.scale.set(r, h, r);
      c.mat.opacity = Math.pow(1 - k, 1.25) * 0.85;
      // Foam balls: ballistic hop outward, grow in, then shrink away (no per-frame allocation)
      const tau = k * c.dur;
      const grow = Math.min(1, k * 5);
      const shrink = 1 - clamp((k - 0.5) / 0.5, 0, 1);
      for (let i = 0; i < CROWN_BALLS; i++) {
        let sc = 0;
        if (i < c.ballCount) {
          const y = c.oy + c.ballVy[i] * tau - 0.5 * g * tau * tau;
          const fallen = y < c.oy - 0.05 && tau > c.ballVy[i] / g;
          if (!fallen) {
            const rr = 0.25 * s + c.ballVh[i] * tau;
            _tmpP.set(c.ox + c.ballCos[i] * rr, y, c.oz + c.ballSin[i] * rr);
            sc = c.ballSize[i] * grow * (0.35 + 0.65 * shrink);
          }
        }
        if (sc <= 0.001) {
          _tmpM.makeScale(0, 0, 0);
        } else {
          _tmpS.set(sc, sc * 0.9, sc);
          _tmpM.compose(_tmpP, _identQ, _tmpS);
        }
        this.crownBalls.setMatrixAt(baseIdx + i, _tmpM);
      }
      if (c.t >= 1) {
        c.ring.visible = false;
        _tmpM.makeScale(0, 0, 0);
        for (let i = 0; i < CROWN_BALLS; i++) this.crownBalls.setMatrixAt(baseIdx + i, _tmpM);
      }
    }
    this.crownBalls.instanceMatrix.needsUpdate = true;
    if (!anyActive) this.crownBalls.visible = false;
  }

  splash(pos, strength = 1) {
    const burst = this.splashes.find((s) => s.life <= 0) || this.splashes[0];
    // VISUAL_P2-1: spawn droplets from the live wave surface instead of the flat sea level
    const surfY = this.water ? sampleSurface(this.water, pos.x, pos.z, null) : WATER_Y;
    burst.fire(pos, strength, surfY);
  }

  wakeEmit(x, y, z, heading, speed, halfWidth = 0.55) {
    const absS = Math.abs(speed);
    if (absS < 1.8) return;
    const fwdX = Math.sin(heading), fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading), rightZ = Math.sin(heading);
    const speedRatio = clamp(absS / 18, 0.45, 2.2);
    for (const side of [-1, 1]) {
      const w = this.wakes[this.wakeIdx++ % this.wakes.length];
      const spread = halfWidth + 0.18;
      w.mesh.position.set(x - fwdX * 1.45 + rightX * side * spread, y + 0.06, z - fwdZ * 1.45 + rightZ * side * spread);
      w.mesh.rotation.y = -heading + side * 0.34;
      w.baseScale = 0.65 + speedRatio * 0.55;
      w.mesh.scale.set(w.baseScale * 0.85, 1, w.baseScale * (1.1 + speedRatio * 0.45));
      w.vx = rightX * side * (1.1 + speedRatio * 0.9) - fwdX * 0.5;
      w.vz = rightZ * side * (1.1 + speedRatio * 0.9) - fwdZ * 0.5;
      w.maxLife = 0.72 + speedRatio * 0.35;
      w.life = w.maxLife;
      w.mat.opacity = 0.58;
      w.mesh.visible = true;
    }
  }
  ripple(pos, maxScale = 3, dur = 1.2) {
    const r = this.ripples.find((x) => x.t >= 1) || this.ripples[0];
    r.fire(pos, maxScale, dur);
  }

  update(dt, camera, segment) {
    for (const s of this.splashes) s.update(dt);
    for (const r of this.ripples) r.update(dt);
    this.updateSplashCrowns(dt);
    for (const w of this.wakes) {
      if (w.life <= 0) continue;
      w.life -= dt;
      if (w.life <= 0) { w.mesh.visible = false; continue; }
      const k = w.life / w.maxLife;
      w.mesh.position.x += w.vx * dt;
      w.mesh.position.z += w.vz * dt;
      const grow = 1 + (1 - k) * 1.15;
      w.mesh.scale.set(w.baseScale * grow, 1, w.baseScale * (1.1 + (1 - k) * 0.6));
      w.mat.opacity = k * 0.52;
    }

    // motes drift gently; at night they glow firefly-green
    const t = performance.now() * 0.001;
    const pos = this.motes.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const seed = this.moteSeeds[i * 2];
      const speed = this.moteSeeds[i * 2 + 1];
      pos.setY(i, pos.getY(i) + Math.sin(t * speed + seed) * 0.0035);
      pos.setX(i, pos.getX(i) + Math.cos(t * speed * 0.7 + seed) * 0.0028);
    }
    pos.needsUpdate = true;
    const night = segment === "night";
    this.motes.material.color.setHex(night ? 0xbdf2a6 : 0xfff7d9);
    this.motes.material.opacity = night ? 0.5 : 0.3;
    this.motes.position.x = camera.position.x;
    this.motes.position.z = camera.position.z;

    // bird flocks during daylight hours
    if (this.birdsEnabled && (segment === "day" || segment === "dawn")) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0 && this.flocks.length < 2) {
        this.flocks.push(new BirdFlock(this.scene, this.birdColor));
        this.birdTimer = randRange(24, 50);
      }
    }
    for (const f of this.flocks) f.update(dt);
    this.flocks = this.flocks.filter((f) => !f.done);
  }
}
