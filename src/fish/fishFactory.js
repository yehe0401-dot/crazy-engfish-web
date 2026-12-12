// VISUAL_P1-3: Unified stylized base fish model.
//
// Every species now shares ONE cached merged BufferGeometry (smooth spindle body + dorsal /
// pectoral / forked tail fins + eyes). Species differ only by size scaling + primary / secondary
// colours and an optional glow tint, all driven by shader uniforms — no per-species textures, no
// canvas / document usage (WeChat mini-game safe).
//
// The material is a MeshToonMaterial patched via onBeforeCompile with:
//   - procedural dorsal->belly gradient, scale scallops, lateral line and fin rays,
//   - wet-scale Fresnel sheen,
//   - lightweight vertex tail-wag (swims without any CPU skinning),
//   - the unified stylized lighting (warm sun / cool shadow + rim + contact AO).
//
// Art replacement hook: FISH_MODEL_OVERRIDES / registerFishModelOverride(speciesId, spec) lets
// artists mount a GLB per species later; the base model shows until the GLB is loaded.

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { clamp } from "../utils/utils.js";
import { loadGLB } from "../world/assetLoader.js";
import { STYLIZED_TIME, enhanceStylizedMaterial } from "../world/stylizedMaterials.js";
import { loadZeldaExactGLB, ZELDA_ASSETS } from "../zeldaGame/zeldaAssetHub.js";

const ZELDA_FISH_SHAPE_GLB = Object.freeze({
  standard: ZELDA_ASSETS.fishStandard,
  slim: ZELDA_ASSETS.fishStandard,
  flat: ZELDA_ASSETS.fishTropical,
  long: ZELDA_ASSETS.fishLong,
  billed: ZELDA_ASSETS.fishLong,
  round: ZELDA_ASSETS.fishPuffer,
  ray: ZELDA_ASSETS.fishRay,
});

/**
 * Per-species art override hook. Example:
 *   registerFishModelOverride("tuna", { url: "./assets/models/fish/tuna.glb", targetLength: 1, rotY: 0 });
 * spec.url (required) — GLB path; spec.targetLength — model length in base-fish units (default 1);
 * spec.rotY — yaw so the GLB nose points to +X; spec.keepBase — keep the base mesh visible.
 */
export const FISH_MODEL_OVERRIDES = {};

export function registerFishModelOverride(speciesId, spec) {
  if (!speciesId) return;
  if (spec && spec.url) FISH_MODEL_OVERRIDES[speciesId] = { targetLength: 1, rotY: 0, ...spec };
  else delete FISH_MODEL_OVERRIDES[speciesId];
}

// Body proportions per legacy look.shape (height, width relative to a 1-unit-long fish).
const SHAPES = {
  standard: { h: 0.32, w: 0.18, len: 1 },
  slim: { h: 0.23, w: 0.13, len: 1.05 },
  long: { h: 0.14, w: 0.12, len: 1.48 },
  flat: { h: 0.12, w: 0.34, len: 1 },
  billed: { h: 0.25, w: 0.15, len: 1.15 },
  round: { h: 0.42, w: 0.34, len: 0.95 },
  ray: { h: 0.1, w: 0.56, len: 1 },
};

const PART_BODY = 0;
const PART_FIN = 1;
const PART_EYE = 2;
const PART_PUPIL = 3;

let baseFishGeometry = null;

function pushGeometry(target, geo, part) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    target.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    target.nor.push(nor.getX(i), nor.getY(i), nor.getZ(i));
    target.part.push(part);
  }
  if (g !== geo) g.dispose();
  geo.dispose();
}

function finGeometry(shape, depth = 0.03) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Builds the single shared base fish geometry (unit length along +X = nose, body radius 0.5). */
export function getBaseFishGeometry() {
  if (baseFishGeometry) return baseFishGeometry;
  const acc = { pos: [], nor: [], part: [] };

  // Smooth spindle body (lathe profile: thickest ~62% toward the head)
  const profile = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = tail tip, 1 = nose
    const u = t < 0.62 ? (0.5 * t) / 0.62 : 0.5 + (0.5 * (t - 0.62)) / 0.38;
    const r = 0.5 * Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.62);
    profile.push(new THREE.Vector2(Math.max(r, i === 0 || i === steps ? 0 : 0.035), t - 0.5));
  }
  const body = new THREE.LatheGeometry(profile, 18);
  body.rotateZ(-Math.PI / 2); // lathe axis +Y -> +X (nose)
  pushGeometry(acc, body, PART_BODY);

  // Forked tail fin
  const tail = new THREE.Shape();
  tail.moveTo(0.04, 0.05);
  tail.quadraticCurveTo(-0.1, 0.12, -0.3, 0.36);
  tail.quadraticCurveTo(-0.25, 0.12, -0.19, 0.0);
  tail.quadraticCurveTo(-0.25, -0.12, -0.3, -0.36);
  tail.quadraticCurveTo(-0.1, -0.12, 0.04, -0.05);
  tail.closePath();
  const tailGeo = finGeometry(tail, 0.035);
  tailGeo.translate(-0.47, 0, 0);
  pushGeometry(acc, tailGeo, PART_FIN);

  // Swept dorsal fin
  const dorsal = new THREE.Shape();
  dorsal.moveTo(0.17, 0);
  dorsal.quadraticCurveTo(0.1, 0.26, -0.05, 0.3);
  dorsal.quadraticCurveTo(-0.08, 0.12, -0.24, 0);
  dorsal.closePath();
  const dorsalGeo = finGeometry(dorsal, 0.03);
  dorsalGeo.translate(0.02, 0.43, 0);
  pushGeometry(acc, dorsalGeo, PART_FIN);

  // Small ventral / anal fin
  const ventral = new THREE.Shape();
  ventral.moveTo(0.06, 0);
  ventral.quadraticCurveTo(0.0, -0.13, -0.12, -0.16);
  ventral.quadraticCurveTo(-0.1, -0.05, -0.14, 0);
  ventral.closePath();
  const ventralGeo = finGeometry(ventral, 0.025);
  ventralGeo.translate(-0.18, -0.36, 0);
  pushGeometry(acc, ventralGeo, PART_FIN);

  // Pectoral fins (angled out and back)
  for (const side of [-1, 1]) {
    const pec = new THREE.Shape();
    pec.moveTo(0, 0.03);
    pec.quadraticCurveTo(-0.08, 0.0, -0.22, -0.1);
    pec.quadraticCurveTo(-0.12, -0.06, 0, -0.03);
    pec.closePath();
    const pecGeo = finGeometry(pec, 0.022);
    pecGeo.rotateX(side * 0.95);
    pecGeo.rotateY(side * -0.35);
    pecGeo.translate(0.16, -0.14, side * 0.4);
    pushGeometry(acc, pecGeo, PART_FIN);
  }

  // Eyes + pupils
  for (const side of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.062, 10, 8);
    eye.translate(0.31, 0.09, side * 0.355);
    pushGeometry(acc, eye, PART_EYE);
    const pupil = new THREE.SphereGeometry(0.034, 8, 6);
    pupil.translate(0.335, 0.09, side * 0.397);
    pushGeometry(acc, pupil, PART_PUPIL);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(acc.pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(acc.nor, 3));
  geo.setAttribute("aFishPart", new THREE.Float32BufferAttribute(acc.part, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  geo.userData.shared = true;
  baseFishGeometry = geo;
  return geo;
}

const FISH_VERT_DECL = /* glsl */ `
attribute float aFishPart;
uniform float uFishTime;
uniform float uFishPhase;
uniform float uWagAmp;
uniform float uWagSpeed;
uniform float uTailExtra;
varying vec3 vFishLocal;
varying float vFishPart;
`;

const FISH_VERT_BODY = /* glsl */ `
vFishLocal = position;
vFishPart = aFishPart;
{
  // Lightweight tail wag: amplitude grows quadratically toward the tail
  float back = clamp( ( 0.22 - position.x ) / 0.72, 0.0, 1.0 );
  float inst = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.21;
#ifdef USE_INSTANCING
  inst += instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
#endif
  float wag = sin( uFishTime * uWagSpeed + uFishPhase + inst - position.x * 5.5 ) * uWagAmp;
  transformed.z += ( wag + uTailExtra * 0.35 ) * back * back;
}
`;

const FISH_FRAG_DECL = /* glsl */ `
uniform vec3 uFishColA;
uniform vec3 uFishColB;
uniform vec3 uFishFin;
uniform vec3 uFishGlow;
uniform float uFishGlowAmt;
varying vec3 vFishLocal;
varying float vFishPart;
`;

const FISH_COLOR_BODY = /* glsl */ `
vec4 diffuseColor = vec4( diffuse, opacity );
{
  vec3 p = vFishLocal;
  float part = floor( vFishPart + 0.5 );
  vec3 fishCol;
  if ( part < 0.5 ) {
    // Dorsal (fin tone) -> flank (primary) -> lower flank (secondary) -> cream belly
    float yN = clamp( p.y / 0.5, -1.0, 1.0 );
    fishCol = mix( uFishColB, uFishColA, smoothstep( -0.45, 0.15, yN ) );
    fishCol = mix( fishCol, uFishFin * 0.85, smoothstep( 0.35, 0.95, yN ) );
    fishCol = mix( fishCol, vec3( 0.96, 0.94, 0.88 ), smoothstep( -0.45, -0.9, yN ) );
    // Overlapping scale scallops
    vec2 sc = vec2( p.x * 26.0, atan( p.z, p.y ) * 4.5 );
    sc.y += mod( floor( sc.x ), 2.0 ) * 0.5;
    vec2 cell = fract( sc ) - 0.5;
    float scallop = smoothstep( 0.32, 0.46, length( cell * vec2( 1.0, 1.3 ) ) );
    fishCol *= 1.0 - scallop * 0.08 * smoothstep( -0.6, 0.2, yN );
    // Soft dorsal saddle stripes + shimmering lateral line
    float stripe = smoothstep( 0.55, 0.95, sin( p.x * 30.0 ) ) * smoothstep( 0.05, 0.6, yN );
    fishCol *= 1.0 - stripe * 0.12;
    float lateral = 1.0 - smoothstep( 0.0, 0.035, abs( yN - 0.02 - p.x * 0.05 ) );
    fishCol += vec3( 0.35 ) * lateral * 0.5;
  } else if ( part < 1.5 ) {
    // Fins: secondary -> fin colour with delicate rays
    float rays = smoothstep( 0.6, 1.0, sin( atan( p.y, p.x + 0.5 ) * 60.0 ) );
    fishCol = mix( uFishColB, uFishFin, clamp( abs( p.y ) * 2.4 + 0.3, 0.0, 1.0 ) );
    fishCol += vec3( 0.18 ) * rays;
  } else if ( part < 2.5 ) {
    fishCol = vec3( 0.97, 0.98, 1.0 );
  } else {
    fishCol = vec3( 0.03, 0.05, 0.08 );
  }
  diffuseColor.rgb *= fishCol;
}
`;

const FISH_SHEEN_BODY = /* glsl */ `
{
  // Wet-scale Fresnel sheen + optional bioluminescent glow tint
  float fishPart = floor( vFishPart + 0.5 );
  float fNdV = clamp( abs( dot( normal, normalize( vViewPosition ) ) ), 0.0, 1.0 );
  float wet = pow( 1.0 - fNdV, 4.0 ) * ( fishPart < 0.5 ? 0.55 : 0.25 );
  float glint = pow( clamp( normal.y * 0.5 + 0.5, 0.0, 1.0 ), 12.0 ) * 0.35;
  if ( fishPart < 2.5 ) outgoingLight += vec3( 0.85, 0.95, 1.0 ) * ( wet + glint * ( fishPart < 0.5 ? 1.0 : 0.3 ) );
  if ( fishPart < 1.5 ) outgoingLight += uFishGlow * uFishGlowAmt * ( 0.6 + 0.4 * sin( uFishTimeF * 2.4 + vFishLocal.x * 8.0 ) );
}
`;

/** OCEAN_DIVING_V1: shared base fish material for instanced underwater eco-schools (visual only). */
export function createBaseFishMaterial(species) {
  return createFishMaterial({ id: species?.id, look: species?.look || {} });
}

function createFishMaterial(species) {
  const { look } = species;
  const mat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: getToonGradient() });
  const glow = Boolean(look.glow);
  const uniforms = {
    uFishTime: STYLIZED_TIME,
    uFishTimeF: STYLIZED_TIME,
    uFishPhase: { value: (hashString(species.id) % 628) / 100 },
    uWagAmp: { value: look.shape === "ray" ? 0.035 : 0.11 },
    uWagSpeed: { value: look.shape === "ray" ? 3.2 : 7.5 },
    uTailExtra: { value: 0 },
    uFishColA: { value: new THREE.Color(look.colorA ?? 0x6aa9d8) },
    uFishColB: { value: new THREE.Color(look.colorB ?? 0xd8e6ee) },
    uFishFin: { value: new THREE.Color(look.finColor ?? look.colorA ?? 0x4a7fa8) },
    uFishGlow: { value: new THREE.Color(look.glowColor ?? look.finColor ?? look.colorA ?? 0x8ffcff) },
    uFishGlowAmt: { value: glow ? 0.32 : 0 },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${FISH_VERT_DECL}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${FISH_VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FISH_FRAG_DECL}\nuniform float uFishTimeF;`)
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", FISH_COLOR_BODY)
      .replace("#include <opaque_fragment>", `${FISH_SHEEN_BODY}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "FISH_BASE_V1";
  mat.userData.fishUniforms = uniforms;
  // Chain the unified stylized lighting on top of the fish shader (same program for all species)
  enhanceStylizedMaterial(mat, { rim: 0.22, ao: 0.1, aoHeight: 0.25, tint: 0.16 });
  return mat;
}

function hashString(s) {
  let h = 0;
  const str = String(s ?? "");
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function mountOverride(holder, baseMesh, override) {
  loadGLB(override.url, { targetLength: override.targetLength ?? 1, rotY: override.rotY ?? 0 }).then((model) => {
    if (!model || !holder.parent) return;
    model.position.y -= (override.targetHeightOffset ?? 0);
    holder.add(model);
    if (!override.keepBase) baseMesh.visible = false;
    holder.userData.overrideModel = model;
  });
}

/**
 * Creates a fish for catch/landing/duel presentation. Returns a wrapper Group scaled to size,
 * with userData.speciesId and userData.tail (an Object3D whose rotation.y drives extra tail wag).
 */
export function createFishMesh(species, sizeCm) {
  const look = species?.look || {};
  const shape = SHAPES[look.shape] || SHAPES.standard;
  const g = new THREE.Group();

  const mat = createFishMaterial({ id: species?.id, look });
  const body = new THREE.Mesh(getBaseFishGeometry(), mat);
  body.scale.set(shape.len, shape.h * 2, shape.w * 2);
  body.castShadow = true;
  g.add(body);

  // Legacy contract: callers rotate userData.tail.rotation.y to wiggle the tail harder.
  const tail = new THREE.Object3D();
  tail.position.x = -0.5 * shape.len;
  g.add(tail);
  body.onBeforeRender = () => {
    mat.userData.fishUniforms.uTailExtra.value = tail.rotation.y;
  };

  const override = species?.id ? FISH_MODEL_OVERRIDES[species.id] : null;
  if (override) {
    mountOverride(g, body, override);
  } else {
    const zeldaFishUrl = ZELDA_FISH_SHAPE_GLB[look.shape] || ZELDA_FISH_SHAPE_GLB.standard;
    loadZeldaExactGLB(zeldaFishUrl).then((zModel) => {
      if (!zModel || !g.parent || g.userData.overrideModel) return;
      // Rotate sculpted Blender fish (+Z nose -> +X nose matching fishFactory convention) & tint lightly to species color
      zModel.rotation.y = Math.PI / 2;
      const tintCol = new THREE.Color(look.colorA ?? 0xffffff);
      zModel.traverse((o) => {
        if (o.isMesh && o.material && o.material.color) {
          o.material.color.lerp(tintCol, 0.42);
        }
      });
      g.add(zModel);
      body.visible = false;
    });
  }

  const meters = clamp(sizeCm / 100, 0.18, 3.6);
  const wrapper = new THREE.Group();
  wrapper.add(g);
  wrapper.scale.setScalar(meters);
  wrapper.userData.speciesId = species?.id;
  wrapper.userData.tail = tail;
  wrapper.userData.fishBody = body;
  return wrapper;
}
