// 5-Stage Ocean Vessel with REAL 4-point ocean wave buoyancy physics!
// Small boats pitch, heave, roll steeply on deep-sea swells, and PHYSICALLY FLIP 180°
// upside-down when slammed by waves exceeding their keel stability!

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { loadGLB } from "./assetLoader.js";
import { loadZeldaExactGLB, ZELDA_ASSETS } from "../zeldaGame/zeldaAssetHub.js";
import { sampleWaveHeight } from "./water.js";
import { ANIMAL_SKINS, buildCuteAnimalRig } from "../player/playerController.js";
import { disposeObject3D, lerp, clamp } from "../utils/utils.js";
import { STYLIZED_TIME, injectStylizedLighting } from "./stylizedMaterials.js";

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
      onLoaded(new THREE.Box3().setFromObject(model), model);
    }
    parent.add(model);
  });
}

// ---------------------------------------------------------------------------
// VISUAL_P1-3: vessel dressing — sail wind billow, mast pennant, warm lantern glow sprites,
// speed-reactive bow foam collar and stage 3/4 superstructure silhouettes.
// Everything is procedural (DataTexture / GLSL), WeChat-safe (no canvas / DOM), and kept
// OUTSIDE hullWrap so deck raycasts, walk bounds and collision stay byte-for-byte identical.
// ---------------------------------------------------------------------------

let glowTexture = null;
/** 64x64 soft radial glow (procedural DataTexture, shared). */
function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const r = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
      const a = Math.pow(1 - r, 2.2);
      const i = (y * size + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  glowTexture = tex;
  return tex;
}

// Kenney boat-sail-a: hull mesh is "boat-sail-a_1", rig mesh is exactly "sail" (must not match the hull).
const SAIL_NAME_RE = /^sail(_\d+)?$/i;

const sharedVesselGeo = {};
function vesselGeo(key, make) {
  if (!sharedVesselGeo[key]) {
    sharedVesselGeo[key] = make();
    sharedVesselGeo[key].userData.shared = true;
  }
  return sharedVesselGeo[key];
}

const BOW_FOAM_VERT = /* glsl */ `
  varying vec2 vXZ;
  void main() {
    vXZ = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BOW_FOAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uInner;
  uniform float uOuter;
  varying vec2 vXZ;
  float fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float fn(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fh(i), fh(i + vec2(1.0, 0.0)), f.x), mix(fh(i + vec2(0.0, 1.0)), fh(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    float r = length(vXZ);
    float k = clamp((r - uInner) / max(uOuter - uInner, 0.01), 0.0, 1.0);
    float ang = atan(vXZ.x, -vXZ.y);
    float n = fn(vec2(ang * 5.0, k * 4.0 - uTime * 2.6)) * 0.6 + fn(vec2(ang * 11.0, k * 9.0 - uTime * 4.1)) * 0.4;
    float edge = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.55, 1.0, k));
    float sideFade = 1.0 - smoothstep(1.2, 1.57, abs(ang));
    float a = smoothstep(0.35, 0.75, n + (1.0 - k) * 0.35) * edge * sideFade * uIntensity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vec3(0.97, 0.99, 1.0), a * 0.9);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Sail billow: displaces the GLB "sail" mesh along its thickness axis (local X). */
function applySailWind(mat, bounds, amp) {
  const uniforms = {
    uWindTime: STYLIZED_TIME,
    uSailZ: { value: new THREE.Vector2(bounds.min.z, Math.max(0.01, bounds.max.z - bounds.min.z)) },
    uSailH: { value: Math.max(0.01, bounds.max.y) },
    uBillow: { value: amp },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWindTime;\nuniform vec2 uSailZ;\nuniform float uSailH;\nuniform float uBillow;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          float zn = clamp((position.z - uSailZ.x) / uSailZ.y, 0.0, 1.0);
          float hn = clamp(position.y / uSailH, 0.0, 1.0);
          float gust = 0.78 + 0.22 * sin(uWindTime * 1.7 + position.y * 0.9) + 0.08 * sin(uWindTime * 4.3 + position.z * 2.0);
          transformed.x += uBillow * sin(3.14159 * zn) * smoothstep(0.08, 0.6, hn) * gust;
        }`
      );
    injectStylizedLighting(shader, mat);
  };
  mat.customProgramCacheKey = () => "SAIL_WIND_V1";
  mat.needsUpdate = true;
}

/** Flag / pennant flutter material (geometry spans +X from the hoist edge at x = 0). */
function createFlagMaterial(color) {
  const mat = new THREE.MeshToonMaterial({ color, gradientMap: getToonGradient(), side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlagTime = STYLIZED_TIME;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uFlagTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          float fx = max(position.x, 0.0);
          transformed.z += (sin(fx * 4.6 - uFlagTime * 8.5) * 0.11 + sin(fx * 9.0 - uFlagTime * 13.0) * 0.035) * fx;
          transformed.y += sin(fx * 3.0 - uFlagTime * 6.0) * 0.03 * fx;
        }`
      );
    injectStylizedLighting(shader, mat);
  };
  mat.customProgramCacheKey = () => "FLAG_WAVE_V1";
  return mat;
}

function toonMat(color, extra = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: getToonGradient(), ...extra });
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

    // VISUAL_P1-3: shared dressing materials (kept across stage rebuilds)
    this.lanternGlowMat = new THREE.SpriteMaterial({
      map: getGlowTexture(),
      color: 0xffc46b,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0.1,
    });
    this.lanternGlowMat.userData.shared = true;
    this.bowFoamMat = new THREE.ShaderMaterial({
      vertexShader: BOW_FOAM_VERT,
      fragmentShader: BOW_FOAM_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uTime: STYLIZED_TIME,
        uIntensity: { value: 0 },
        uInner: { value: 0.3 },
        uOuter: { value: 1.0 },
      },
    });
    this.bowFoamMat.userData.shared = true;
    this.lanternGlows = [];
    this.bowFoam = null;
    this._foamK = 0;
    this._glowT = 0;
  }

  buildStage(stage) {
    if (this.vesselGroup) {
      this.tiltPivot.remove(this.vesselGroup);
      disposeObject3D(this.vesselGroup);
    }
    this.stage = stage;
    this.steamPuffs = [];
    this.lanternGlows = [];
    this.bowFoam = null;
    this._foamK = 0;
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
      if (this.vesselGroup === g) this._placeBowFoam(localBox.min.z);
      // ZELDA_REBOOT_V2: Mount sculpted Wind-Waker King-of-Red-Lions prow figurehead on sailing vessels (stages 1-4)!
      if (stage >= 1 && stage <= 4 && this.vesselGroup === g && !g.userData.__zeldaFigureheadMounted) {
        g.userData.__zeldaFigureheadMounted = true;
        const fhScale = [0.7, 0.78, 0.96, 1.25, 1.55][stage] ?? 0.9;
        loadZeldaExactGLB(ZELDA_ASSETS.vesselFigurehead).then((fh) => {
          if (!fh || this.vesselGroup !== g) return;
          fh.position.set(0, bowTipY * 0.72, localBox.min.z + 0.12);
          fh.scale.setScalar(fhScale);
          g.add(fh);
        });
      }
    };
    const onSailHull = (bowTipY) => (box, model) => {
      snapBowToHull(box, bowTipY);
      if (this.vesselGroup === g) this._rigSail(g, model, stage);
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
      placeGLB(hullWrap, `${KW}/boat-sail-a.glb`, { targetLength: 13.5, scaleX: 1.25, rotY: Math.PI }, [0, -1.55, 1.25], 0, onSailHull(3.35));
      placeGLB(g, `${KP}/chest.glb`, { targetHeight: 0.85 }, [2.2, 2.0, 5.2], -0.3);

      this.walkBounds = { minX: -3.25, maxX: 3.25, minZ: -4.45, maxZ: 6.6, y: 2.05, bowTaper: 0.36, sternTaper: 0.82 };
      this.playerSpot.set(0, 2.05, -2.5);
      this.bowMarker.position.set(0, 3.35, -6.2);
    } else if (stage === 3) {
      this.deckY = 5.4;
      placeGLB(hullWrap, `${KW}/boat-sail-a.glb`, { targetLength: 22.0, scaleX: 1.28, rotY: Math.PI }, [0, -1.2, 1.8], 0, onSailHull(6.6));
      placeGLB(g, `${KP}/chest.glb`, { targetHeight: 1.05 }, [3.1, 6.2, 7.6], -0.4);
      placeGLB(g, `${KP}/barrel.glb`, { targetHeight: 1.2 }, [-3.1, 6.2, 7.4]);

      this.walkBounds = { minX: -4.6, maxX: 4.6, minZ: -6.8, maxZ: 10.6, y: 5.4, bowTaper: 0.34, sternTaper: 0.78 };
      this.playerSpot.set(0, 5.4, -3.4);
      this.bowMarker.position.set(0, 6.6, -9.8);
    } else {
      this.deckY = 5.95;
      placeGLB(hullWrap, `${KW}/boat-sail-a.glb`, { targetLength: 32.0, scaleX: 1.55, rotY: Math.PI }, [0, -1.1, 3.5], 0, onSailHull(7.4));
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

    this._dressVessel(g, stage);

    this.vesselGroup = g;
    this.tiltPivot.add(g);
    return {
      playerSpot: this.playerSpot.clone(),
      walkBounds: this.walkBounds,
      extraZones,
    };
  }

  // -------------------------------------------------------------------------
  // VISUAL_P1-3 vessel dressing (purely visual; never added to hullWrap)
  // -------------------------------------------------------------------------

  _addLantern(g, x, y, z, glowSize, postBaseY = null) {
    const body = new THREE.Mesh(
      vesselGeo("lanternBody", () => new THREE.BoxGeometry(0.22, 0.3, 0.22)),
      toonMat(0x4a3220, { emissive: 0xffb347, emissiveIntensity: 0.9 })
    );
    body.position.set(x, y, z);
    body.scale.setScalar(Math.max(1, glowSize / 1.6));
    if (postBaseY !== null && y - postBaseY > 0.2) {
      const h = y - postBaseY;
      const post = new THREE.Mesh(vesselGeo("lanternPost", () => new THREE.CylinderGeometry(0.04, 0.055, 1, 6)), toonMat(0x3a2a1c));
      post.scale.y = h;
      post.position.set(x, postBaseY + h / 2, z);
      g.add(post);
    }
    const glow = new THREE.Sprite(this.lanternGlowMat);
    glow.position.set(x, y, z);
    glow.scale.setScalar(glowSize);
    glow.renderOrder = 5;
    glow.userData.baseScale = glowSize;
    g.add(body, glow);
    this.lanternGlows.push(glow);
  }

  _placeBowFoam(bowZ) {
    if (!this.bowFoam) return;
    const inner = this.bowFoamMat.uniforms.uInner.value;
    this.bowFoam.position.z = bowZ + inner * 0.9;
  }

  /** Clones the GLB "sail" material with a wind-billow shader and hoists a fluttering pennant at the mast top. */
  _rigSail(g, model, stage) {
    let sail = null;
    model.traverse((o) => {
      if (!sail && o.isMesh && SAIL_NAME_RE.test(o.name || "")) sail = o;
    });
    if (!sail || Array.isArray(sail.material)) return;
    const geo = sail.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const mat = sail.material.clone();
    applySailWind(mat, geo.boundingBox, 0.055);
    sail.material = mat;

    // Mast top = highest vertex of the sail rig, expressed in vessel-group space
    const pos = geo.attributes.position;
    let top = 0;
    for (let i = 1; i < pos.count; i++) if (pos.getY(i) > pos.getY(top)) top = i;
    sail.updateMatrixWorld(true);
    const mastTop = new THREE.Vector3(pos.getX(top), pos.getY(top), pos.getZ(top)).applyMatrix4(sail.matrixWorld);

    const flagColor = [0xffffff, 0xffffff, 0x2fb7c9, 0xc8372d, 0x1f3a5f][stage] ?? 0xffffff;
    const flagScale = [1, 1, 1.1, 1.7, 2.1][stage] ?? 1;
    const flagGeo = vesselGeo("flag", () => new THREE.PlaneGeometry(1.2, 0.62, 12, 2).translate(0.6, -0.31, 0));
    const flag = new THREE.Mesh(flagGeo, createFlagMaterial(flagColor));
    flag.position.copy(mastTop);
    flag.rotation.y = -Math.PI / 2; // flies toward the stern (+Z)
    flag.scale.setScalar(flagScale);
    g.add(flag);

    if (stage === 3) {
      // Warship crow's nest ring around the mast at ~78% height
      const nestY = lerp(this.deckY, mastTop.y, 0.78);
      const nest = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.75, 0.7, 12, 1, true), toonMat(0x6b4226, { side: THREE.DoubleSide }));
      nest.position.set(mastTop.x, nestY, mastTop.z);
      const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.12, 12), toonMat(0x4a2f1a));
      floor.position.set(mastTop.x, nestY - 0.32, mastTop.z);
      g.add(nest, floor);
    }
    if (stage >= 2) this._addLantern(g, mastTop.x, mastTop.y - 0.35 * flagScale, mastTop.z, 1.2 + stage * 0.3);
    if (stage === 4) this._hangLifeboats(g, model);
  }

  /** Builds stage dressing: bow foam collar, lantern glows and stage 3/4 superstructure silhouettes. */
  _dressVessel(g, stage) {
    const phys = HULL_PHYSICS[stage] || HULL_PHYSICS[0];
    const wb = this.walkBounds;
    const deck = this.deckY;

    // Speed-reactive bow foam collar hugging the stem at the waterline
    const halfW = stage === 0 ? 0.55 : phys.halfBeam * 0.78;
    const inner = halfW * 0.42;
    const outer = halfW * 1.35;
    const foamGeo = new THREE.RingGeometry(inner, outer, 36, 2, 0, Math.PI);
    foamGeo.rotateX(-Math.PI / 2); // arc opens toward the bow (-Z)
    this.bowFoamMat.uniforms.uInner.value = inner;
    this.bowFoamMat.uniforms.uOuter.value = outer;
    this.bowFoam = new THREE.Mesh(foamGeo, this.bowFoamMat);
    this.bowFoam.position.set(0, stage === 0 ? 0.07 : 0.14, 0);
    this.bowFoam.renderOrder = 3;
    this.bowFoam.visible = false;
    g.add(this.bowFoam);
    this._placeBowFoam(stage === 0 ? -2.05 : phys.hull.minZ);

    // Warm ship lanterns (bow + stern), additive sprite halos brighten at night
    if (stage >= 1) {
      const glow = [0, 1.5, 1.8, 2.6, 3.0][stage];
      this._addLantern(g, 0, deck + 0.9 + stage * 0.15, phys.hull.minZ + 0.7, glow, deck);
      const sternOnRoof = stage >= 3; // stage 3/4 stern lantern stands on the castle / wheelhouse roof
      this._addLantern(
        g,
        0,
        sternOnRoof ? deck + 3.4 : deck + 1.4 + stage * 0.2,
        Math.min(phys.hull.maxZ - 0.6, wb.maxZ + 0.55),
        glow,
        sternOnRoof ? deck + (stage === 3 ? 2.4 : 2.72) : deck
      );
    }

    if (stage === 3) this._buildWarshipSuperstructure(g, phys, wb, deck);
    else if (stage === 4) this._buildLinerSuperstructure(g, phys, wb, deck);
  }

  /** Stage 3 双桅探险战舰: broadside cannons, raised stern castle with lit windows, bowsprit + jib. */
  _buildWarshipSuperstructure(g, phys, wb, deck) {
    const wood = toonMat(0x6b4226);
    const trim = toonMat(0xd9a441);
    const iron = toonMat(0x2b2f36);
    const glass = new THREE.MeshBasicMaterial({ color: 0xffcf7a });

    // Broadside cannons outside the walkable deck strip (2 instanced draw calls)
    const zs = [-3, 0, 3, 6];
    const xs = wb.maxX + 0.75;
    const barrelGeo = new THREE.CylinderGeometry(0.16, 0.21, 1.6, 10);
    barrelGeo.rotateZ(Math.PI / 2);
    const barrels = new THREE.InstancedMesh(barrelGeo, iron, zs.length * 2);
    const carriages = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, 0.42, 0.85), wood, zs.length * 2);
    const m = new THREE.Matrix4();
    let idx = 0;
    for (const side of [-1, 1]) {
      for (const z of zs) {
        m.makeTranslation(side * xs, deck + 0.21, z);
        carriages.setMatrixAt(idx, m);
        m.makeTranslation(side * (xs + 0.55), deck + 0.52, z);
        barrels.setMatrixAt(idx, m);
        idx++;
      }
    }
    barrels.castShadow = carriages.castShadow = true;
    g.add(barrels, carriages);

    // Raised stern castle beyond the walkable area
    const zFront = wb.maxZ + 0.35;
    const zBack = Math.max(zFront + 1.2, phys.hull.maxZ - 0.3);
    const depth = zBack - zFront;
    const zMid = (zFront + zBack) / 2;
    const castle = new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.3, depth), wood);
    castle.position.set(0, deck + 1.0, zMid);
    castle.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.25, depth + 0.5), trim);
    roof.position.set(0, deck + 2.27, zMid);
    g.add(castle, roof);
    const winGeo = new THREE.PlaneGeometry(0.7, 0.55);
    for (const wx of [-1.8, 0, 1.8]) {
      const w = new THREE.Mesh(winGeo, glass);
      w.position.set(wx, deck + 1.25, zBack + 0.02);
      g.add(w);
    }

    // Bowsprit angled up & forward with a cream jib sail
    const base = new THREE.Vector3(0, deck + 0.9, phys.hull.minZ + 1.0);
    const dir = new THREE.Vector3(0, Math.sin(0.32), -Math.cos(0.32));
    const len = 6.5;
    const sprit = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, len, 8), wood);
    sprit.rotation.x = -(Math.PI / 2 - 0.32);
    sprit.position.copy(base).addScaledVector(dir, len / 2);
    g.add(sprit);
    const tip = base.clone().addScaledVector(dir, len);
    const jibGeo = new THREE.BufferGeometry();
    jibGeo.setAttribute("position", new THREE.Float32BufferAttribute([
      tip.x, tip.y, tip.z,
      base.x, base.y + 5.2, base.z + 1.2,
      base.x, base.y + 0.3, base.z + 0.4,
    ], 3));
    jibGeo.computeVertexNormals();
    const jib = new THREE.Mesh(jibGeo, toonMat(0xf3ead2, { side: THREE.DoubleSide }));
    g.add(jib);
  }

  /** Stage 4 终极蒸汽大邮轮: stern wheelhouse with lit window band, twin raked funnels, davit lifeboats. */
  _buildLinerSuperstructure(g, phys, wb, deck) {
    const white = toonMat(0xf4f1ea);
    const navy = toonMat(0x1f3a5f);
    const red = toonMat(0xc8372d);
    const black = toonMat(0x1c1c1c);
    const glass = new THREE.MeshBasicMaterial({ color: 0xffd58a });

    // Wheelhouse beyond the walkable stern edge
    const zFront = wb.maxZ + 0.35;
    const zBack = Math.max(zFront + 1.6, phys.hull.maxZ - 0.5);
    const depth = zBack - zFront;
    const zMid = (zFront + zBack) / 2;
    const house = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.6, depth), white);
    house.position.set(0, deck + 1.2, zMid);
    house.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.35, depth + 0.1), navy);
    band.position.set(0, deck + 0.05, zMid);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.22, depth + 0.6), navy);
    roof.position.set(0, deck + 2.6, zMid);
    g.add(house, band, roof);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 0.55), glass);
    strip.position.set(0, deck + 1.75, zFront - 0.02);
    strip.rotation.y = Math.PI;
    g.add(strip);
    for (const side of [-1, 1]) {
      const sideStrip = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.6, depth - 0.4), 0.5), glass);
      sideStrip.position.set(side * 3.82, deck + 1.75, zMid);
      sideStrip.rotation.y = side * Math.PI / 2;
      g.add(sideStrip);
    }

    // Twin raked funnels on the wheelhouse roof; existing steam puffs now rise from their tops
    const funnelH = 4.2;
    const funnelBase = deck + 2.7;
    const funnelTop = funnelBase + funnelH;
    const bodyGeo = new THREE.CylinderGeometry(0.85, 1.0, funnelH, 16);
    const capGeo = new THREE.CylinderGeometry(0.88, 0.88, 0.9, 16);
    const ringGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.28, 16);
    const funnelXs = [-1.7, 1.7];
    for (const fx of funnelXs) {
      const f = new THREE.Group();
      f.position.set(fx, funnelBase, zMid);
      f.rotation.x = 0.08; // raked toward the stern
      const body = new THREE.Mesh(bodyGeo, red);
      body.position.y = funnelH / 2;
      body.castShadow = true;
      const cap = new THREE.Mesh(capGeo, black);
      cap.position.y = funnelH - 0.4;
      const ring = new THREE.Mesh(ringGeo, white);
      ring.position.y = funnelH - 1.15;
      f.add(body, cap, ring);
      g.add(f);
    }
    this.steamPuffs.forEach((puff, i) => {
      const fx = funnelXs[i < 3 ? 0 : 1];
      puff.userData.baseX = fx;
      puff.userData.baseY = funnelTop + 0.2;
      puff.userData.baseZ = zMid + 0.4;
      puff.position.set(fx, funnelTop + 0.2, zMid + 0.4);
    });

    // Aerial mast + pennant on the wheelhouse
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 6), black);
    aerial.position.set(0, deck + 4.3, zMid);
    g.add(aerial);
    const flagGeo = vesselGeo("flag", () => new THREE.PlaneGeometry(1.2, 0.62, 12, 2).translate(0.6, -0.31, 0));
    const pennant = new THREE.Mesh(flagGeo, createFlagMaterial(0xc8372d));
    pennant.position.set(0, deck + 5.85, zMid);
    pennant.rotation.y = -Math.PI / 2;
    pennant.scale.setScalar(1.4);
    g.add(pennant);

    // Davit lifeboats are hung on the real hull rim once the GLB hull is loaded (see _hangLifeboats)
  }

  /** Stage 4: raycasts the loaded hull to find the gunwale top and hangs 4 davit lifeboats on it. */
  _hangLifeboats(g, model) {
    const hullMeshes = [];
    model.traverse((o) => {
      if (o.isMesh && !SAIL_NAME_RE.test(o.name || "")) hullMeshes.push(o);
    });
    if (!hullMeshes.length) return;
    const box = new THREE.Box3();
    hullMeshes.forEach((h) => box.expandByObject(h));
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const origin = new THREE.Vector3();
    const white = toonMat(0xf4f1ea);
    const orange = toonMat(0xff8a3d);
    const boatGeo = new THREE.CapsuleGeometry(0.5, 2.3, 4, 10);
    boatGeo.rotateX(Math.PI / 2);
    const davitGeo = new THREE.BoxGeometry(0.12, 1.6, 0.12);
    for (const side of [-1, 1]) {
      for (const bz of [-3, 5]) {
        // Walk inward from the hull edge until the ray lands on the gunwale
        let rim = null;
        for (let f = 0.97; f > 0.6 && !rim; f -= 0.04) {
          origin.set(side * box.max.x * f, box.max.y + 5, bz);
          ray.set(origin, down);
          const hit = ray.intersectObjects(hullMeshes, false)[0];
          if (hit && hit.point.y > this.deckY - 1) rim = hit.point;
        }
        if (!rim) continue;
        const boat = new THREE.Mesh(boatGeo, orange);
        boat.scale.set(1, 0.62, 1);
        boat.position.set(rim.x + side * 0.55, rim.y + 1.25, bz);
        boat.castShadow = true;
        g.add(boat);
        for (const dz of [-1.1, 1.1]) {
          const davit = new THREE.Mesh(davitGeo, white);
          davit.position.set(rim.x, rim.y + 0.8, bz + dz);
          davit.rotation.z = side * -0.3;
          g.add(davit);
        }
      }
    }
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
  update(dt, { sailing = false, waveTime = 0, waveScale = 0.7, danger = 0, turnInput = 0, headOn = 0, nightFactor = 0, surfRatio = 0, speed = 0 } = {}) {
    // VISUAL_P1-3: bow foam collar stretches with hull speed; lantern halos glow at night
    if (this.bowFoam) {
      const targetK = this.capsized ? 0 : clamp((Math.abs(speed) - 1.5) / 16, 0, 1);
      this._foamK = lerp(this._foamK, targetK, 1 - Math.exp(-4 * dt));
      this.bowFoamMat.uniforms.uIntensity.value = this._foamK;
      this.bowFoam.visible = this._foamK > 0.02;
      this.bowFoam.scale.set(1 + this._foamK * 0.3, 1, 0.7 + this._foamK * 0.9);
    }
    if (this.lanternGlows.length) {
      this._glowT += dt;
      this.lanternGlowMat.opacity = 0.06 + clamp(nightFactor, 0, 1) * 0.86;
      for (let i = 0; i < this.lanternGlows.length; i++) {
        const s = this.lanternGlows[i];
        s.scale.setScalar(s.userData.baseScale * (1 + Math.sin(this._glowT * 7.3 + i * 1.7) * 0.05));
      }
    }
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
      puff.position.x = puff.userData.baseX ?? 0;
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
