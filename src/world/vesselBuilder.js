// 5-Stage Ocean Vessel with REAL 4-point ocean wave buoyancy physics!
// Small boats pitch, heave, roll steeply on deep-sea swells, and PHYSICALLY FLIP 180°
// upside-down when slammed by waves exceeding their keel stability!

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { loadGLB } from "./assetLoader.js";
import { sampleWaveHeight } from "./water.js";
import { ANIMAL_SKINS, buildCuteAnimalRig } from "../player/playerController.js";
import { disposeObject3D, lerp, clamp } from "../utils/utils.js";

const KP = "./assets/models/kenney/pirate";
const KW = "./assets/models/kenney/watercraft";

// Physical hull stability & exact OBB collision bounds per stage — matched to enlarged broad-beam vessels!
// bowSplitZ divides the Front Bow Attack Zone (minZ..bowSplitZ) from the Vulnerable Mid/Rear Hull (bowSplitZ..maxZ).
const HULL_PHYSICS = [
  { halfLen: 1.9, halfBeam: 0.85, rollMult: 1.45, pitchMult: 1.75, maxSafeRoll: 1.08, minDeckY: 0.05, maxDeckY: 1.2, hull: { minX: -1.35, maxX: 1.35, minZ: -2.0, maxZ: 1.85, bowSplitZ: 0.15 } }, // 疾风冲浪板
  { halfLen: 5.0, halfBeam: 3.3, rollMult: 1.45, pitchMult: 1.2, maxSafeRoll: 0.92, minDeckY: 0.85, maxDeckY: 3.9, hull: { minX: -3.2, maxX: 3.2, minZ: -4.65, maxZ: 5.85, bowSplitZ: -0.2 } },    // 近海小渔船
  { halfLen: 6.5, halfBeam: 4.2, rollMult: 0.95, pitchMult: 0.85, maxSafeRoll: 1.08, minDeckY: 0.85, maxDeckY: 4.4, hull: { minX: -4.2, maxX: 4.2, minZ: -5.5, maxZ: 8.0, bowSplitZ: 0.35 } },     // 疾风远洋帆船
  { halfLen: 10.5, halfBeam: 5.8, rollMult: 0.48, pitchMult: 0.5, maxSafeRoll: 99, minDeckY: 2.4, maxDeckY: 7.8, hull: { minX: -5.8, maxX: 5.8, minZ: -9.2, maxZ: 12.8, bowSplitZ: -0.3 } },       // 双桅探险战舰
  { halfLen: 15.5, halfBeam: 6.2, rollMult: 0.28, pitchMult: 0.32, maxSafeRoll: 99, minDeckY: 4.2, maxDeckY: 9.0, hull: { minX: -6.1, maxX: 6.1, minZ: -13.5, maxZ: 20.5, bowSplitZ: -0.5 } },     // 终极蒸汽大邮轮
];

function placeGLB(parent, url, opts, pos = [0, 0, 0], rotY = 0, onLoaded = null) {
  loadGLB(url, opts).then((model) => {
    if (!model || !parent.parent) return;
    model.position.set(pos[0], pos[1], pos[2]);
    if (rotY) model.rotation.y = rotY;
    if (onLoaded) {
      model.updateMatrixWorld(true);
      onLoaded(new THREE.Box3().setFromObject(model));
    }
    parent.add(model);
  });
}

export class VesselManager {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.tiltPivot = new THREE.Group();
    this.root.add(this.tiltPivot);

    this.stage = 0;
    this.deckY = 0.24;
    this.walkBounds = { minX: -1.4, maxX: 1.4, minZ: -1.4, maxZ: 1.4, y: 0.24 };
    this.playerSpot = new THREE.Vector3(0, 0.24, -0.35);
    this.bowMarker = new THREE.Object3D();
    this.tiltPivot.add(this.bowMarker);

    // Warm local ship lantern PointLight that illuminates around the player at night!
    this.lanternLight = new THREE.PointLight(0xffd78a, 0, 68, 1.2);
    this.lanternLight.position.set(0, 3.2, -1.2);
    this.tiltPivot.add(this.lanternLight);

    this.steamPuffs = [];
    this.crewGroup = new THREE.Group();
    this.tiltPivot.add(this.crewGroup);
    this.crewVisuals = [];
    this.hullMeshRoot = null;
    this._raycaster = new THREE.Raycaster();
    this._rayOrigin = new THREE.Vector3();
    this._rayDir = new THREE.Vector3(0, -1, 0);
    this._invMat = new THREE.Matrix4();
    this._tmpWorld = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._occludedMats = new Set();

    // Real physical roll/pitch & capsize state
    this.roll = 0;
    this.rollVel = 0;
    this.pitch = 0;
    this.capsized = false;
    this.capsizeDir = 1;
    this.rogueT = 0;
    this.worldX = 0;
    this.worldZ = 0;
    this.heading = 0;
  }

  buildStage(stage) {
    if (this.vesselGroup) {
      this.tiltPivot.remove(this.vesselGroup);
      disposeObject3D(this.vesselGroup);
    }
    this.stage = stage;
    this.steamPuffs = [];
    this.hullMeshRoot = null;
    this._occludedMats.clear();
    this.rightVessel();

    const g = new THREE.Group();
    const hullWrap = new THREE.Group();
    g.add(hullWrap);
    this.hullMeshRoot = hullWrap;

    const snapBowToHull = (localBox, bowTipY) => {
      // Strictly 0.75m AHEAD of the hull front tip — ZERO clipping on any ship stage!
      this.bowMarker.position.set(0, bowTipY, localBox.min.z - 0.75);
    };

    let extraZones = [];

    if (stage === 0) {
      this.deckY = 0.22;
      // Sleek stylized 3D Wave Surfboard (疾风冲浪板: curved nose, racing stripe, grip pad, twin fins & speed wake!)
      const grad = getToonGradient();
      // Sleek real surfboard silhouette: narrow pointed nose, smooth mid-rail, swallow/squash tail
      const boardShape = new THREE.Shape();
      boardShape.moveTo(0, -2.05);
      boardShape.bezierCurveTo(0.46, -1.55, 0.58, -0.35, 0.54, 0.72);
      boardShape.bezierCurveTo(0.50, 1.42, 0.36, 1.82, 0.24, 1.96);
      boardShape.lineTo(0, 1.84); // subtle swallow tail notch
      boardShape.lineTo(-0.24, 1.96);
      boardShape.bezierCurveTo(-0.36, 1.82, -0.50, 1.42, -0.54, 0.72);
      boardShape.bezierCurveTo(-0.58, -0.35, -0.46, -1.55, 0, -2.05);

      const boardGeo = new THREE.ExtrudeGeometry(boardShape, {
        depth: 0.09,
        bevelEnabled: true,
        bevelThickness: 0.045,
        bevelSize: 0.045,
        bevelSegments: 3,
      });
      boardGeo.rotateX(Math.PI / 2);
      // Pronounced upward nose rocker + subtle tail kick
      const bp = boardGeo.attributes.position;
      for (let i = 0; i < bp.count; i++) {
        const pz = bp.getZ(i);
        if (pz < -0.75) {
          const lift = Math.pow((-0.75 - pz) / 1.35, 2) * 0.34;
          bp.setY(i, bp.getY(i) + lift);
        } else if (pz > 1.25) {
          const tailLift = Math.pow((pz - 1.25) / 0.75, 2) * 0.08;
          bp.setY(i, bp.getY(i) + tailLift);
        }
      }
      boardGeo.computeVertexNormals();

      const boardMat = new THREE.MeshToonMaterial({ color: 0xf7fbff, gradientMap: grad });
      const stripeMat = new THREE.MeshToonMaterial({ color: 0xff5f49, gradientMap: grad });
      const railMat = new THREE.MeshToonMaterial({ color: 0x18c6cc, gradientMap: grad });
      const padMat = new THREE.MeshToonMaterial({ color: 0x1d2b3a, gradientMap: grad });
      const finMat = new THREE.MeshToonMaterial({ color: 0xffcf4d, gradientMap: grad });

      const boardMesh = new THREE.Mesh(boardGeo, boardMat);
      boardMesh.position.y = 0.2;
      hullWrap.add(boardMesh);

      // Center stringer racing stripe + twin turquoise side accents + contoured tail traction pad
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 3.25), stripeMat);
      stripe.position.set(0, 0.228, -0.02);
      for (const sx of [-0.24, 0.24]) {
        const accent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.022, 2.5), railMat);
        accent.position.set(sx, 0.224, 0.08);
        g.add(accent);
      }
      const gripPad = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.92), padMat);
      gripPad.position.set(0, 0.23, 0.92);
      const kickTail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.16), padMat);
      kickTail.position.set(0, 0.26, 1.42);
      kickTail.rotation.x = 0.35;
      g.add(kickTail);
      // Thruster 3-fin setup (center skeg + twin side fins)
      const centerFin = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 4), finMat);
      centerFin.position.set(0, -0.05, 1.48);
      centerFin.rotation.x = Math.PI + 0.36;
      centerFin.scale.set(0.28, 1, 1.25);
      g.add(centerFin);
      for (const fx of [-0.24, 0.24]) {
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), finMat);
        fin.position.set(fx, -0.02, 1.18);
        fin.rotation.x = Math.PI + 0.32;
        fin.rotation.z = fx > 0 ? -0.18 : 0.18;
        fin.scale.set(0.25, 1, 1.1);
        g.add(fin);
      }
      // Glowing cyan hydroplane wake behind the surfboard tail (scales up with wave-pumping speed!)
      const wakeMat = new THREE.MeshBasicMaterial({
        color: 0x7efaff,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.surfWake = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.2, 6, 1, true), wakeMat);
      this.surfWake.rotation.x = -Math.PI / 2;
      this.surfWake.scale.set(1, 1, 0.14);
      this.surfWake.position.set(0, 0.06, 3.2);
      g.add(stripe, gripPad, this.surfWake);

      this.walkBounds = { minX: -0.52, maxX: 0.52, minZ: -1.15, maxZ: 1.2, y: 0.22, bowTaper: 0.48, sternTaper: 0.7 };
      this.playerSpot.set(0, 0.22, -0.2);
      this.bowMarker.position.set(0, 1.45, -2.35);
    } else if (stage === 1) {
      this.deckY = 1.85;
      placeGLB(hullWrap, `${KW}/boat-fishing-small.glb`, { targetLength: 10.5, scaleX: 1.25, rotY: Math.PI }, [0, -1.15, 0.6], 0, (b) => snapBowToHull(b, 2.75));
      placeGLB(g, `${KP}/chest.glb`, { targetHeight: 0.78 }, [1.85, 1.82, 3.2], -0.5);
      placeGLB(g, `${KP}/barrel.glb`, { targetHeight: 0.92 }, [-1.85, 1.82, 3.25]);

      this.walkBounds = { minX: -2.45, maxX: 2.45, minZ: -4.0, maxZ: 4.7, y: 1.85, bowTaper: 0.45, sternTaper: 0.85 };
      this.playerSpot.set(0, 1.85, -3.5);
      this.bowMarker.position.set(0, 2.75, -5.2);
    } else if (stage === 2) {
      this.deckY = 2.05;
      placeGLB(hullWrap, `${KW}/boat-sail-a.glb`, { targetLength: 13.5, scaleX: 1.25, rotY: Math.PI }, [0, -1.55, 1.25], 0, (b) => snapBowToHull(b, 3.35));
      placeGLB(g, `${KP}/chest.glb`, { targetHeight: 0.85 }, [2.2, 2.0, 5.2], -0.3);

      this.walkBounds = { minX: -3.25, maxX: 3.25, minZ: -4.45, maxZ: 6.6, y: 2.05, bowTaper: 0.36, sternTaper: 0.82 };
      this.playerSpot.set(0, 2.05, -2.5);
      this.bowMarker.position.set(0, 3.35, -6.2);
    } else if (stage === 3) {
      this.deckY = 5.4;
      placeGLB(hullWrap, `${KP}/ship-medium.glb`, { targetLength: 22.0, scaleX: 1.25, rotY: Math.PI }, [0, -1.05, 1.8], 0, (b) => snapBowToHull(b, 6.6));
      placeGLB(g, `${KP}/chest.glb`, { targetHeight: 1.05 }, [3.1, 6.2, 7.6], -0.4);
      placeGLB(g, `${KP}/barrel.glb`, { targetHeight: 1.2 }, [-3.1, 6.2, 7.4]);

      this.walkBounds = { minX: -4.6, maxX: 4.6, minZ: -6.8, maxZ: 10.6, y: 5.4, bowTaper: 0.34, sternTaper: 0.78 };
      this.playerSpot.set(0, 5.4, -3.4);
      this.bowMarker.position.set(0, 6.6, -9.8);
    } else {
      this.deckY = 5.95;
      placeGLB(hullWrap, `${KW}/ship-ocean-liner.glb`, { targetLength: 34.0, scaleX: 1.65, rotY: Math.PI }, [0, -0.95, 3.5], 0, (b) => snapBowToHull(b, 7.4));
      placeGLB(g, `${KP}/chest.glb`, { targetHeight: 1.15 }, [2.5, 5.9, -10.0], -0.4);

      for (const fz of [3.6, 7.6]) {
        for (let p = 0; p < 3; p++) {
          const puff = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.95, 1),
            new THREE.MeshBasicMaterial({ color: 0xf7fcff, transparent: true, opacity: 0.65 })
          );
          puff.position.set(0, 13.6 + p * 1.6, fz);
          puff.userData.baseY = 13.6;
          puff.userData.baseZ = fz;
          puff.userData.phase = p * 0.33 + (fz > 5 ? 0.5 : 0);
          g.add(puff);
          this.steamPuffs.push(puff);
        }
      }

      // Broad tapered hull walk area — character stands ON TOP of the 5.95m bow deck & climbs smoothly onto the 7.9m upper sun-deck!
      this.walkBounds = { minX: -5.1, maxX: 5.1, minZ: -12.4, maxZ: 17.6, y: 5.95, bowTaper: 0.34, sternTaper: 0.58 };
      this.playerSpot.set(0, 5.95, -10.8);
      this.bowMarker.position.set(0, 7.4, -14.2);
    }

    this.vesselGroup = g;
    this.tiltPivot.add(g);
    return {
      playerSpot: this.playerSpot.clone(),
      walkBounds: this.walkBounds,
      extraZones,
    };
  }

  setWorldTransform(x, z, heading) {
    this.worldX = x;
    this.worldZ = z;
    this.heading = heading;
    this.root.position.set(x, 0, z);
    this.root.rotation.y = -heading;
  }

  getBowWorldPos(out = new THREE.Vector3()) {
    this.root.updateMatrixWorld(true);
    return this.bowMarker.getWorldPosition(out);
  }

  /** Fixed ship-center world position used as a rock-steady anchor for the fixed sailing camera! */
  getCenterWorldPos(out = new THREE.Vector3()) {
    this.root.updateMatrixWorld(true);
    out.set(0, this.deckY, 0);
    return this.tiltPivot.localToWorld(out);
  }

  /**
   * Live 3D mesh deck raycast from above the walkable deck roof (maxDeckY) straight down!
   * Ignores tall masts/sails/funnels above maxDeckY, only lands on real upward-facing deck planks,
   * and refuses stepping off the edge into empty ocean!
   */
  sampleDeckSurface(localX, localZ, curY = this.deckY) {
    if (!this.hullMeshRoot || this.hullMeshRoot.children.length === 0) {
      return { valid: true, y: this.deckY };
    }
    const phys = HULL_PHYSICS[this.stage] || HULL_PHYSICS[0];
    const startY = phys.maxDeckY ?? this.deckY + 2.5;
    const minY = phys.minDeckY ?? this.deckY - 1.0;

    this.tiltPivot.updateMatrixWorld(true);
    this._rayOrigin.set(localX, startY, localZ).applyMatrix4(this.tiltPivot.matrixWorld);
    this._tmpWorld.set(localX, minY - 1.5, localZ).applyMatrix4(this.tiltPivot.matrixWorld);
    this._rayDir.subVectors(this._tmpWorld, this._rayOrigin).normalize();

    this._raycaster.set(this._rayOrigin, this._rayDir);
    this._raycaster.near = 0.05;
    this._raycaster.far = startY - minY + 1.5;
    const hits = this._raycaster.intersectObject(this.hullMeshRoot, true);
    if (!hits.length) return { valid: false, y: curY };

    // Convert hits back to tiltPivot local Y and pick the highest real horizontal deck surface!
    this._invMat.copy(this.tiltPivot.matrixWorld).invert();
    let bestY = null;
    for (const h of hits) {
      // Require an upward-facing walkable surface (reject vertical cabin walls / mast sides)
      if (h.face) {
        this._tmpUp.copy(h.face.normal).transformDirection(h.object.matrixWorld);
        if (this._tmpUp.y < 0.45) continue;
      }
      const localPt = h.point.clone().applyMatrix4(this._invMat);
      if (localPt.y >= minY && localPt.y <= startY) {
        bestY = localPt.y;
        break;
      }
    }
    if (bestY === null) return { valid: false, y: curY };
    return { valid: true, y: bestY };
  }

  /**
   * Returns true ONLY when part of the ship (cabin/mast/funnel/sail) sits between cameraPos and targetWorldPos!
   * Used to show the character's clean X-Ray silhouette ONLY when actually occluded (zero self-occlusion!).
   */
  isOccludedFromCamera(cameraPos, targetWorldPos) {
    if (!this.hullMeshRoot || this.hullMeshRoot.children.length === 0) return false;
    this._tmpWorld.copy(targetWorldPos);
    this._tmpWorld.y += 0.9; // aim at character torso/head center
    this._rayDir.subVectors(this._tmpWorld, cameraPos);
    const dist = this._rayDir.length();
    if (dist < 1.0) return false;
    this._rayDir.divideScalar(dist);
    this._raycaster.set(cameraPos, this._rayDir);
    this._raycaster.near = 0.2;
    this._raycaster.far = dist - 0.75;
    const hits = this._raycaster.intersectObject(this.hullMeshRoot, true);
    return hits.length > 0;
  }

  /**
   * Renders hired crew members physically standing & fishing along the vessel's deck railings!
   * Extra talent seats use positions inside the same deck footprint.
   */
  syncCrewVisuals(crewList = []) {
    while (this.crewGroup.children.length > 0) {
      const ch = this.crewGroup.children[0];
      this.crewGroup.remove(ch);
      disposeObject3D(ch);
    }
    this.crewVisuals = [];
    if (!crewList.length) return;

    // Curated port/starboard deck spots matched to each enlarged vessel's exact measured deck height!
    const spotsByStage = {
      1: [
        { x: 1.55, y: 1.85, z: 2.3, yaw: -Math.PI * 0.5 },
      ],
      2: [
        { x: -2.15, y: 2.05, z: 3.4, yaw: Math.PI * 0.5 },
        { x: 2.15, y: 2.05, z: 3.4, yaw: -Math.PI * 0.5 },
      ],
      3: [
        { x: -3.25, y: 5.4, z: -2.2, yaw: Math.PI * 0.5 },
        { x: 3.25, y: 5.4, z: -2.2, yaw: -Math.PI * 0.5 },
        { x: -3.45, y: 6.2, z: 7.2, yaw: Math.PI * 0.5 },
        { x: 3.45, y: 6.2, z: 7.2, yaw: -Math.PI * 0.5 },
      ],
      4: [
        { x: -3.6, y: 5.95, z: -9.8, yaw: Math.PI * 0.5 },
        { x: 3.6, y: 5.95, z: -9.8, yaw: -Math.PI * 0.5 },
        { x: -4.2, y: 7.9, z: -1.5, yaw: Math.PI * 0.5 },
        { x: 4.2, y: 7.9, z: -1.5, yaw: -Math.PI * 0.5 },
        { x: -4.2, y: 7.9, z: 6.8, yaw: Math.PI * 0.5 },
        { x: 4.2, y: 7.9, z: 6.8, yaw: -Math.PI * 0.5 },
      ],
    };
    const spots = spotsByStage[this.stage] || [];
    const rodMat = new THREE.MeshToonMaterial({ color: 0x8a5e34, gradientMap: getToonGradient() });

    const extraRows = Math.ceil(Math.max(0, crewList.length - spots.length) / 2);
    crewList.forEach((member, idx) => {
      let sp = spots[idx];
      let scale = 1;
      if (!sp) {
        const extra = idx - spots.length;
        const side = extra % 2 === 0 ? -1 : 1;
        const progress = (Math.floor(extra / 2) + 0.5) / extraRows;
        if (this.stage === 0) {
          const alone = crewList.length === 1;
          sp = {
            x: side * (alone ? 0.35 : 0.27),
            y: this.deckY,
            z: 0.45 + progress * 1.12,
            yaw: side * -Math.PI * 0.45,
          };
          scale = alone ? 0.82 : Math.min(0.62, 1.25 / extraRows);
        } else {
          const { minX, maxX, minZ, maxZ } = this.walkBounds;
          const z = lerp(minZ + 2, maxZ - 2, progress);
          const x = side * (maxX - minX) * 0.29;
          const deck = this.sampleDeckSurface(x, z);
          sp = { x, y: deck.y, z, yaw: side * -Math.PI * 0.5 };
          scale = Math.min(1, (maxZ - minZ - 4) / (extraRows * 1.1));
        }
      }
      const skin = ANIMAL_SKINS[(member.skinIdx ?? idx) % ANIMAL_SKINS.length];
      const root = new THREE.Group();
      root.position.set(sp.x, sp.y, sp.z);
      root.rotation.y = sp.yaw;
      root.scale.setScalar(scale);

      const entry = { root, rodPivot: null, mixer: null, phase: idx * 1.4 };

      if (skin.glb) {
        loadGLB(skin.glb, { targetHeight: 1.72, rotY: Math.PI }).then((model) => {
          if (!model || !root.parent) return;
          root.add(model);
          const clips = model.userData.animations || [];
          const idleClip = clips.find((c) => c.name === "idle") || clips[0];
          if (idleClip) {
            const mixer = new THREE.AnimationMixer(model);
            mixer.clipAction(idleClip).play();
            entry.mixer = mixer;
          }
        });
      } else {
        root.add(buildCuteAnimalRig(skin));
      }

      // Fishing rod extending outward over the side rail!
      const rodPivot = new THREE.Group();
      rodPivot.position.set(0.28, 0.85, -0.18);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.028, 2.6, 6), rodMat);
      rod.position.set(0, 0.9, -0.85);
      rod.rotation.x = -0.8;
      rodPivot.add(rod);
      root.add(rodPivot);
      entry.rodPivot = rodPivot;

      this.crewGroup.add(root);
      this.crewVisuals.push(entry);
    });
  }

  getHullBounds() {
    const phys = HULL_PHYSICS[this.stage] || HULL_PHYSICS[0];
    return { ...phys.hull, charHitR: 1.85 + this.stage * 0.55 };
  }

  rightVessel() {
    this.capsized = false;
    this.roll = 0;
    this.rollVel = 0;
    this.pitch = 0;
    this.tiltPivot.rotation.set(0, 0, 0);
  }

  /** Called when a night sea monster rams the boat! Small boats roll hard and can flip! */
  applyRamImpulse(sideSign = 1, strength = 1.0) {
    if (this.capsized) return false;
    const phys = HULL_PHYSICS[this.stage] || HULL_PHYSICS[0];
    // Bigger ships resist ramming much better than tiny wooden rafts!
    const resist = [1.0, 0.72, 0.5, 0.28, 0.16][this.stage] ?? 0.5;
    this.rollVel += sideSign * 3.6 * strength * resist;
    if (Math.abs(this.roll) + Math.abs(this.rollVel) * 0.25 >= phys.maxSafeRoll && this.stage < 3) {
      this.capsized = true;
      this.capsizeDir = sideSign;
      return true; // flipped by the monster!
    }
    return false;
  }

  /**
   * Samples live ocean wave heights at 4 points around the hull and drives
   * real pitch, roll, heave, and physical 180° capsize when overwhelmed by deep waves!
   * Returns { justCapsized: boolean, tiltRatio: number }
   */
  update(dt, { sailing = false, waveTime = 0, waveScale = 0.7, danger = 0, turnInput = 0, headOn = 0, nightFactor = 0, surfRatio = 0 } = {}) {
    // Animate glowing surfboard speed wake proportional to wave-pumping speed!
    if (this.stage === 0 && this.surfWake) {
      this.surfWake.visible = sailing && surfRatio > 0.04;
      this.surfWake.scale.set(0.85 + surfRatio * 0.9, 0.7 + surfRatio * 2.1, 0.14);
      this.surfWake.material.opacity = 0.18 + surfRatio * 0.55;
      this.surfWake.material.color.setHex(surfRatio > 0.75 ? 0xffe066 : 0x7efaff);
    }
    // Turn on warm local ship lantern light smoothly at night!
    this.lanternLight.intensity = nightFactor * 9.5;
    this.lanternLight.position.y = this.deckY + 2.4;
    const phys = HULL_PHYSICS[this.stage] || HULL_PHYSICS[0];
    const cosH = Math.cos(this.heading);
    const sinH = Math.sin(this.heading);

    // Sample actual water surface at Bow, Stern, Port, Starboard
    const bowY = sampleWaveHeight(this.worldX + sinH * phys.halfLen, this.worldZ - cosH * phys.halfLen, waveTime, waveScale);
    const sternY = sampleWaveHeight(this.worldX - sinH * phys.halfLen, this.worldZ + cosH * phys.halfLen, waveTime, waveScale);
    const rightY = sampleWaveHeight(this.worldX + cosH * phys.halfBeam, this.worldZ + sinH * phys.halfBeam, waveTime, waveScale);
    const leftY = sampleWaveHeight(this.worldX - cosH * phys.halfBeam, this.worldZ - sinH * phys.halfBeam, waveTime, waveScale);

    const avgY = (bowY + sternY + rightY + leftY) * 0.25;
    const wavePitch = Math.atan2(bowY - sternY, phys.halfLen * 2) * phys.pitchMult;
    const waveRoll = Math.atan2(leftY - rightY, phys.halfBeam * 2) * phys.rollMult;

    let justCapsized = false;

    if (this.capsized) {
      // Physically flipped upside down (180°) and bobbing inverted on the rolling waves!
      const targetInvRoll = this.capsizeDir * Math.PI + waveRoll * 0.4;
      this.roll = lerp(this.roll, targetInvRoll, 1 - Math.exp(-3.5 * dt));
      this.pitch = lerp(this.pitch, wavePitch * 0.55, 1 - Math.exp(-4.5 * dt));
      this.tiltPivot.position.y = lerp(this.tiltPivot.position.y, avgY + 0.12, 1 - Math.exp(-7 * dt));
    } else {
      // Pure wave-driven rolling physics:
      // Steering head-on into waves (headOn -> 1) stabilizes the hull by 45%!
      // Turning broadside (headOn -> 0) exposes the hull to full slamming wave roll!
      const broadsideFactor = 1.15 - headOn * 0.55;
      const targetRoll = waveRoll * broadsideFactor * (1 + danger * 0.75) + turnInput * 0.1;
      const springK = 12.0;
      const damping = 2.6;

      const accel = (targetRoll - this.roll) * springK - this.rollVel * damping;
      this.rollVel += accel * dt;
      this.roll += this.rollVel * dt;
      this.pitch = lerp(this.pitch, wavePitch, 1 - Math.exp(-7 * dt));
      this.tiltPivot.position.y = lerp(this.tiltPivot.position.y, avgY, 1 - Math.exp(-10 * dt));

      // Wave physically tips the small boat past its tipping point -> 180° flip!
      if (danger > 0.05 && Math.abs(this.roll) >= phys.maxSafeRoll) {
        this.capsized = true;
        this.capsizeDir = this.roll >= 0 ? 1 : -1;
        this.rollVel = this.capsizeDir * 4.2;
        justCapsized = true;
      }
    }

    this.tiltPivot.rotation.z = this.roll;
    this.tiltPivot.rotation.x = this.pitch;

    for (const puff of this.steamPuffs) {
      puff.userData.phase = (puff.userData.phase + dt * (sailing ? 0.65 : 0.25)) % 1;
      const t = puff.userData.phase;
      puff.position.y = puff.userData.baseY + t * 3.0;
      puff.position.z = puff.userData.baseZ + (sailing ? t * 2.8 : t * 0.5);
      puff.scale.setScalar(0.65 + t * 1.4);
      puff.material.opacity = (1 - t) * 0.6;
    }

    for (const cv of this.crewVisuals) {
      cv.phase += dt * 2.3;
      if (cv.rodPivot) cv.rodPivot.rotation.x = Math.sin(cv.phase) * 0.06;
      if (cv.mixer) cv.mixer.update(dt);
    }

    const tiltRatio = clamp(Math.abs(this.roll) / Math.max(0.5, phys.maxSafeRoll), 0, 1);
    return { justCapsized, tiltRatio };
  }
}
