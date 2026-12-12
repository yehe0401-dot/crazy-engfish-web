// CameraRig with 3 seamless modes:
// 1. 'menu'        — slow scenic ocean orbit
// 2. 'play'        — elevated clear 3rd-person view showing the full character on the boat/raft
// 3. 'firstperson' — unobstructed 1st-person fishing view over the bow/rail looking at bobber & fish!

import * as THREE from "three";
import { buildingColliders } from "../systems/buildingColliderRegistry.js";
import { CONFIG } from "../data/config.js";
import { lerp, clamp } from "../utils/utils.js";

const UP = new THREE.Vector3(0, 1, 0);

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = "menu"; // 'menu' | 'play' | 'firstperson'
    this.anchor = new THREE.Vector3(0, 0.7, 0);
    this.aimYaw = 0;
    this.fovPulse = 0;
    this.occluders = [];
    this._raycaster = new THREE.Raycaster();
    this._occOrigin = new THREE.Vector3();
    this._occDir = new THREE.Vector3();
    this._occRatio = 1.0;
    this.lastOccluded = false;
    this.surfFovOffset = 0;
    this.interiorZoom = 0;
    this.shakeAmt = 0;
    this.focus = null;
    this.menuT = 0;
    this.vesselStage = 0;
    this.sailing = false;
    this.shipPitch = 0;
    this.shipRoll = 0;
    this.sailOrbitYaw = 0;
    this.sailOrbitPitch = 0;
    this.diving = false;
    // Link's Awakening × Animal Crossing Fixed 46° Tilt-Shift Miniature Toy-Diorama Camera!
    this.dioramaMode = true;
    this.dioramaZoom = 1.0; // Scroll-wheel zoom: 0.76 (cozy close-up) .. 1.35 (village overview)

    this._pos = new THREE.Vector3();
    this._look = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    this.snapNext = true;
  }

  setAnchor(pos, snap = true) {
    this.anchor.copy(pos);
    if (snap) this.snapNext = true;
  }

  setMode(mode) {
    if (this.mode !== mode) {
      const snap = this.mode === "menu" || mode === "menu" || mode === "firstperson_sail";
      this.mode = mode;
      if (snap) this.snapNext = true;
    }
  }

  setVesselContext(stage, sailing, pitch = 0, roll = 0) {
    this.vesselStage = stage;
    this.sailing = sailing;
    this.shipPitch = pitch;
    this.shipRoll = roll;
  }

  setAimYaw(yaw) {
    this.aimYaw = yaw;
  }

  setSailOrbit(yawOffset = 0, pitchOffset = 0) {
    this.sailOrbitYaw = yawOffset;
    this.sailOrbitPitch = pitchOffset;
  }

  setOccluders(list = []) {
    this.occluders = Array.isArray(list) ? list : [];
  }

  setFovPulse(p) {
    this.fovPulse = clamp(p, 0, 1);
  }

  setSurfFovOffset(deg = 0) {
    this.surfFovOffset = clamp(deg, 0, 4);
  }

  setInteriorZoom(level = 0) {
    this.interiorZoom = clamp(level, 0, 1);
  }

  setDiving(active = false) {
    this.diving = Boolean(active);
  }

  setFocus(point) {
    this.focus = point;
  }

  addShake(amount) {
    this.shakeAmt = Math.min(this.shakeAmt + amount, 0.8);
  }

  update(dt) {
    const cam = this.camera;
    const C = CONFIG.camera;

    if (this.mode === "menu") {
      this.menuT += dt * 0.14;
      if (this.dioramaMode) {
        // Postcard Link's Awakening 46° diorama glide overlooking Mabe Harbor Square, Fish Fountain & Pastel Cottages!
        const cx = Math.sin(this.menuT) * 7.5;
        const cz = -66 + Math.cos(this.menuT * 0.7) * 4.5;
        this._desired.set(cx, 25.5, cz + 25.5);
        this._look.set(cx * 0.65, 2.4, cz - 2.0);
        const k = this.snapNext ? 1 : 1 - Math.exp(-2.2 * dt);
        this._pos.lerp(this._desired, k);
        if (this.snapNext) this._pos.copy(this._desired);
        cam.position.copy(this._pos);
        cam.up.set(0, 1, 0);
        cam.lookAt(this._look);
        cam.fov = lerp(cam.fov, 28, 1 - Math.exp(-3 * dt));
        cam.updateProjectionMatrix();
        this.snapNext = false;
        return;
      }
      const r = 13;
      this._desired.set(
        this.anchor.x + Math.sin(this.menuT) * r,
        this.anchor.y + 4.2,
        this.anchor.z + Math.cos(this.menuT * 0.7) * 6 + 9
      );
      this._look.set(this.anchor.x - Math.sin(this.menuT) * 10, 2.0, this.anchor.z - 42);
      const k = this.snapNext ? 1 : 1 - Math.exp(-1.6 * dt);
      this._pos.lerp(this._desired, k);
      if (this.snapNext) this._pos.copy(this._desired);
      cam.position.copy(this._pos);
      if (this.mode === "firstperson_sail") {
      const r = this.shipRoll * 0.35;
      cam.up.set(0, Math.cos(r), 0).addScaledVector(this._right, -Math.sin(r)).normalize();
    } else {
      cam.up.set(0, 1, 0);
    }
    cam.lookAt(this._look);
      cam.fov = lerp(cam.fov, C.fov + 4, 1 - Math.exp(-2 * dt));
      cam.updateProjectionMatrix();
      this.snapNext = false;
      return;
    }

    const yaw = this.aimYaw;
    this._dir.set(Math.sin(yaw), 0, -Math.cos(yaw));
    this._right.set(Math.cos(yaw), 0, Math.sin(yaw));

    if (this.mode === "firstperson") {
      // True 1st-Person Angling Perspective right at player's eye level!
      // Lets you look right down your rod at the bobber and watch the real 3D fish leap up into your hands!
      this._desired.set(this.anchor.x, this.anchor.y + 1.52, this.anchor.z);

      if (this.focus) {
        this._look.copy(this.focus);
        this._look.y = Math.max(this._look.y, 0.25);
      } else {
        this._look.set(
          this.anchor.x + this._dir.x * 16,
          Math.max(0.2, this.anchor.y - 0.6),
          this.anchor.z + this._dir.z * 16
        );
      }
    } else if (this.mode === "firstperson_sail") {
      if (this.dioramaMode) {
        // Elevated 44° Toy-Boat Diorama Sea Camera (miniature wooden boat gliding on crystal turquoise sea!)
        const zoom = clamp(this.dioramaZoom, 0.78, 1.38);
        const stageScale = [1.0, 1.15, 1.30, 1.55, 1.85][this.vesselStage] ?? 1.15;
        const peek = clamp(this.sailOrbitYaw, -0.55, 0.55);
        const dist = 29.0 * stageScale * zoom;
        const elev = 26.5 * stageScale * zoom;
        this._desired.set(
          this.anchor.x + Math.sin(peek) * dist,
          Math.max(6.0, this.anchor.y + elev),
          this.anchor.z + Math.cos(peek) * dist
        );
        this._look.set(this.anchor.x, this.anchor.y + 0.8, this.anchor.z - 1.5);
      } else {
        const viewYaw = this.aimYaw + this.sailOrbitYaw;
        const vDirX = Math.sin(viewYaw);
        const vDirZ = -Math.cos(viewYaw);
        const vRightX = Math.cos(viewYaw);
        const vRightZ = Math.sin(viewYaw);

        const back = [6.4, 9.2, 12.2, 17.8, 25.0][this.vesselStage] ?? 9.2;
        const baseHeight = [4.8, 6.6, 8.4, 12.0, 16.0][this.vesselStage] ?? 6.6;
        const height = Math.max(2.2, baseHeight + this.sailOrbitPitch * back * 0.55);
        const orbitBlend = clamp(Math.abs(this.sailOrbitYaw) / 0.35, 0, 1);
        const sideOffset = ([1.2, 1.8, 2.4, 3.6, 5.0][this.vesselStage] ?? 1.8) * (1 - orbitBlend);

        this._desired.set(
          this.anchor.x - vDirX * back + vRightX * sideOffset,
          this.anchor.y + height,
          this.anchor.z - vDirZ * back + vRightZ * sideOffset
        );

        const lookAhead = lerp(14 + this.vesselStage * 4.8, 6 + this.vesselStage * 1.5, orbitBlend);
        this._look.set(
          this.anchor.x + vDirX * lookAhead,
          this.anchor.y + 1.5 + this.vesselStage * 0.45,
          this.anchor.z + vDirZ * lookAhead
        );
      }
    } else if (this.dioramaMode && !this.diving) {
      // SIGNATURE LINK'S AWAKENING × ANIMAL CROSSING FIXED 46° TELEPHOTO TOY-DIORAMA CAMERA!
      // Narrow 28° FOV at cozy intimate distance makes chibi hero, cottages, fountain & stalls pop like Nintendo Switch!
      const zoom = clamp(this.dioramaZoom, 0.72, 1.42) * lerp(1.0, 0.78, this.interiorZoom);
      const peek = clamp(this.sailOrbitYaw, -0.38, 0.38);
      const dist = 18.6 * zoom;
      const elev = 18.4 * zoom;
      this._desired.set(
        this.anchor.x + Math.sin(peek) * dist,
        this.anchor.y + elev,
        this.anchor.z + Math.cos(peek) * dist
      );
      this._look.set(
        this.anchor.x,
        this.anchor.y + 0.85,
        this.anchor.z - 1.8
      );
    } else {
      // Breath-of-the-Wild / Wind-Waker golden-horizon 3rd-person adventure framing (low eye-level vista showing
      // lush rolling grass, curved cottages, windmill, lighthouse, clouds & sunlit ocean instead of staring at dirt!)
      const viewYaw = this.aimYaw + this.sailOrbitYaw;
      const vDirX = Math.sin(viewYaw);
      const vDirZ = -Math.cos(viewYaw);
      const vRightX = Math.cos(viewYaw);
      const vRightZ = Math.sin(viewYaw);

      const zoomScale = lerp(1.0, 0.58, this.interiorZoom);
      const back = this.diving
        ? 4.6
        : (([6.0, 7.0, 8.2, 10.2, 12.8][this.vesselStage] ?? 6.8) * zoomScale);
      const baseHeight = this.diving
        ? 1.05
        : (([2.38, 3.15, 4.10, 5.80, 7.80][this.vesselStage] ?? 3.15) * lerp(1.0, 0.72, this.interiorZoom));
      const height = this.diving
        ? clamp(baseHeight + this.sailOrbitPitch * back * 0.85, -2.4, 3.2)
        : Math.max(1.35, baseHeight + this.sailOrbitPitch * back * 0.45);
      const orbitBlend = clamp(Math.abs(this.sailOrbitYaw) / 0.35, 0, 1);
      const sideOffset = this.diving
        ? 0.6 * (1 - orbitBlend)
        : (([0.85, 1.25, 1.75, 2.50, 3.40][this.vesselStage] ?? 1.25) * (1 - orbitBlend));

      this._desired.set(
        this.anchor.x - vDirX * back + vRightX * sideOffset,
        this.anchor.y + height,
        this.anchor.z - vDirZ * back + vRightZ * sideOffset
      );

      const lookAhead = this.diving ? 3.2 : lerp(6.4 + this.vesselStage * 1.1, 0.8, orbitBlend);
      this._look.set(
        this.anchor.x + vDirX * lookAhead,
        this.anchor.y + (this.diving ? 0.55 - this.sailOrbitPitch * 2.2 : 1.56),
        this.anchor.z + vDirZ * lookAhead
      );
    }

    // BUILDING_SPATIAL_INTEGRITY_V4: Swept-sphere OBB + terrain occlusion with immediate inward pull & smooth outward recovery
    this.lastOccluded = false;
    const useEyeOcclusion = this.mode === "play" && (!this.dioramaMode || this.diving);
    if (useEyeOcclusion) {
      this._occOrigin.set(this.anchor.x, this.anchor.y + 1.38, this.anchor.z);
      // 1) Authoritative OBB swept sphere against all building walls, doorposts, ceilings & roofs
      if (buildingColliders.colliders.length > 0) {
        const camRes = buildingColliders.resolveCameraPosition({
          anchor: this._occOrigin,
          desiredPosition: this._desired,
          previousPosition: this._pos,
          dt,
          radius: 0.20,
          contactSkin: 0.08,
          recoverySpeed: 8.0,
        });
        if (camRes.hit) {
          this.lastOccluded = true;
          this._desired.copy(camRes.position);
        }
      }
      // 2) Secondary raycast against static island cliffs/embankments (zero forced 0.28 wall-pushback!)
      if (this.occluders.length > 0) {
        this._occDir.subVectors(this._desired, this._occOrigin);
        const fullDist = this._occDir.length();
        if (fullDist > 0.25) {
          this._occDir.divideScalar(fullDist);
          this._raycaster.set(this._occOrigin, this._occDir);
          this._raycaster.near = 0.15;
          this._raycaster.far = fullDist;
          const hits = this._raycaster.intersectObjects(this.occluders, true);
          const hit = hits.find((h) => h.object?.visible !== false);
          if (hit) {
            this.lastOccluded = true;
            const safeD = Math.max(0.15, hit.distance - 0.22);
            this._desired.copy(this._occOrigin).addScaledVector(this._occDir, safeD);
          }
        }
      }
    } else {
      this._occRatio = 1.0;
    }

    const followRate = this.mode === "firstperson" ? 12 : this.dioramaMode ? 7.5 : this.mode === "firstperson_sail" ? 10 : 9;
    const k = this.snapNext ? 1 : 1 - Math.exp(-followRate * dt);
    this._pos.lerp(this._desired, k);
    if (this.snapNext) this._pos.copy(this._desired);

    this.shakeAmt *= Math.exp(-5.5 * dt);
    const sh = this.shakeAmt;
    cam.position.set(
      this._pos.x + (Math.random() - 0.5) * sh * 0.5,
      this._pos.y + (Math.random() - 0.5) * sh * 0.35,
      this._pos.z + (Math.random() - 0.5) * sh * 0.5
    );
    // RISK-003 fix: final authoritative collision re-validation AFTER lerp & shake jitter
    if (useEyeOcclusion && buildingColliders.colliders.length > 0 && (this.occluders.length > 0 || this.mode !== "firstperson_sail")) {
      const postCheck = buildingColliders.resolveCameraPosition({
        anchor: this._occOrigin,
        desiredPosition: cam.position,
        previousPosition: cam.position,
        dt: Math.max(0.001, dt),
        radius: 0.22,
        contactSkin: 0.08,
        recoverySpeed: 60.0,
      });
      if (postCheck.hit) {
        this.lastOccluded = true;
        cam.position.copy(postCheck.position);
        this._pos.copy(postCheck.position);
      }
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(this._look);

    const activeSurfFov = this.mode === "firstperson_sail" ? this.surfFovOffset : 0;
    const dioramaBaseFov = this.mode === "firstperson_sail" ? 31 : 28;
    const baseFov = this.dioramaMode && !this.diving && this.mode !== "firstperson"
      ? dioramaBaseFov
      : (this.mode === "firstperson" ? C.fov + 4 : C.fov);
    const targetFov = baseFov + activeSurfFov - this.fovPulse * C.chargeFovDrop;
    const nextFov = lerp(cam.fov, targetFov, 1 - Math.exp(-8 * dt));
    if (Math.abs(nextFov - cam.fov) > 0.005 || this.snapNext) {
      cam.fov = nextFov;
      cam.updateProjectionMatrix();
    }
    this.snapNext = false;
  }
}
