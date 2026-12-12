// VISUAL_P1-1: Unified stylized lighting language + lightweight procedural Sky IBL.
//
// - enhanceStylizedMaterial(mat, opts): injects (via onBeforeCompile) a soft warm-sun / cool-shadow
//   offset, a stylized Fresnel rim light and a subtle ground-contact AO into MeshLambertMaterial,
//   MeshToonMaterial and MeshStandardMaterial (Kenney GLB) so buildings, terrain, boats, props,
//   fish and characters share one lighting language.
// - installStylizedLightingDefaults(): applies the same injection as the prototype default for
//   Lambert / Toon / Standard materials (first compile only, zero double-compiles, opt-out via
//   material.userData.noStylize = true).
// - bakeProceduralSkyEnvironment(renderer, scene): bakes ONE small PMREM env map from a tiny
//   gradient-sky scene (no external HDR file, zero package growth, WeChat-safe: no DOM / canvas).
//
// WeChat mini-game: pure WebGL + GLSL, no document / window / canvas usage anywhere in this module.

import * as THREE from "three";

const MARKER = "STY_LIGHT_V1";

/** Shared animated time uniform (seconds) — ticked once per frame by SkySystem.update(). */
export const STYLIZED_TIME = { value: 0 };

/** Global lighting uniforms shared by every enhanced material (same objects -> single update). */
const GLOBAL = {
  uStySunDir: { value: new THREE.Vector3(0.25, 0.52, -0.82).normalize() },
  uStyWarm: { value: new THREE.Color(1.0, 0.9, 0.74) },
  uStyCool: { value: new THREE.Color(0.7, 0.8, 1.0) },
  uStyRimColor: { value: new THREE.Color(1.0, 0.95, 0.82) },
  uStyGlobal: { value: 1.0 },
};

export const STYLIZED_DEFAULTS = Object.freeze({
  tint: 0.34, // clean Zelda BotW sunlit cream / luminous sky-blue shadow split
  rim: 0.42, // crisp airy sunlit silhouette rim light
  ao: 0.16, // subtle clean grounding contact AO (never muddy)
  aoHeight: 0.90, // metres above the object pivot over which the AO fades out
  brush: 0.04,
});

// Breath of the Wild / Wind Waker HD Watercolor Lighting Palette:
// Bright warm creamy sunlight + clean airy cerulean-sky shadows (ZERO muddy dark purple!)
const _warmDay = new THREE.Color(1.07, 1.02, 0.90);
const _coolDay = new THREE.Color(0.76, 0.86, 1.03);
const _warmNight = new THREE.Color(0.88, 0.93, 1.04);
const _coolNight = new THREE.Color(0.54, 0.62, 0.88);
const _rimDay = new THREE.Color(1.0, 0.97, 0.84);
const _rimNight = new THREE.Color(0.68, 0.84, 1.0);

/** Advance the shared shader clock (wrapped to keep float precision on mobile GPUs). */
export function tickStylizedTime(dt) {
  const d = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.25) : 0;
  STYLIZED_TIME.value = (STYLIZED_TIME.value + d) % 3600;
}

/** Called by SkySystem.update(): sun/moon direction + day factor drive warm/cool palette. */
export function updateStylizedLighting(lightDir, dayFactor = 1) {
  if (lightDir) GLOBAL.uStySunDir.value.copy(lightDir).normalize();
  const df = Math.min(Math.max(dayFactor, 0), 1);
  GLOBAL.uStyWarm.value.copy(_warmNight).lerp(_warmDay, df);
  GLOBAL.uStyCool.value.copy(_coolNight).lerp(_coolDay, df);
  GLOBAL.uStyRimColor.value.copy(_rimNight).lerp(_rimDay, df);
  GLOBAL.uStyGlobal.value = 0.55 + df * 0.45;
}

const VERT_DECL = /* glsl */ `
varying float vStyHeight;
varying vec3 vStyWPos;
`;

const VERT_BODY = /* glsl */ `
{
  vec4 styP = vec4( transformed, 1.0 );
  vec4 styPivot = vec4( 0.0, 0.0, 0.0, 1.0 );
  #ifdef USE_BATCHING
    styP = batchingMatrix * styP;
    styPivot = batchingMatrix * styPivot;
  #endif
  #ifdef USE_INSTANCING
    styP = instanceMatrix * styP;
    styPivot = instanceMatrix * styPivot;
  #endif
  vec4 styW = modelMatrix * styP;
  vStyWPos = styW.xyz;
  vStyHeight = styW.y - ( modelMatrix * styPivot ).y;
}
`;

const FRAG_DECL = /* glsl */ `
// ${MARKER}
uniform vec3 uStySunDir;
uniform vec3 uStyWarm;
uniform vec3 uStyCool;
uniform vec3 uStyRimColor;
uniform float uStyGlobal;
uniform float uStyTint;
uniform float uStyRim;
uniform float uStyAo;
uniform float uStyAoHeight;
uniform float uStyBrush;
varying float vStyHeight;
varying vec3 vStyWPos;
`;

const FRAG_BODY = /* glsl */ `
{
  vec3 styN = normalize( inverseTransformDirection( normal, viewMatrix ) );
  vec3 styV = normalize( vViewPosition );
  float styNdV = clamp( abs( dot( normal, styV ) ), 0.0, 1.0 );
  // Zelda BotW 2.5-step soft watercolor cel-shading: crisp readable shade plane with painterly edge transition
  float styRawNdl = dot( styN, normalize( uStySunDir ) );
  float stySoft = smoothstep( -0.18, 0.42, styRawNdl );
  float styStep = smoothstep( -0.02, 0.14, styRawNdl );
  float styLit = mix( stySoft, styStep, 0.42 );
  // Warm sunlit cream vs airy sky-blue bounce shadows
  vec3 styTint = mix( uStyCool, uStyWarm, styLit );
  outgoingLight *= mix( vec3( 1.0 ), styTint, uStyTint * uStyGlobal );
  // Clean BotW sunlit Fresnel rim glow along sun-grazing silhouettes
  float styRim = pow( 1.0 - styNdV, 2.7 ) * uStyRim * uStyGlobal * ( 0.25 + 0.75 * styLit );
  outgoingLight += uStyRimColor * styRim * ( 0.35 + 0.65 * diffuseColor.rgb );
  // Subtle clean ground-contact AO: anchors bases without ever darkening flat walls
  float styBase = 1.0 - smoothstep( 0.0, max( uStyAoHeight, 0.01 ), vStyHeight );
  float styAo = styBase * ( 1.0 - clamp( styN.y, 0.0, 1.0 ) ) + clamp( -styN.y, 0.0, 1.0 ) * 0.25;
  outgoingLight *= 1.0 - clamp( styAo, 0.0, 1.0 ) * uStyAo;
}
`;

function resolveOpts(material) {
  const o = material?.userData?.stylized;
  if (o && typeof o === "object") return { ...STYLIZED_DEFAULTS, ...o };
  return STYLIZED_DEFAULTS;
}

/**
 * Core idempotent shader injection. Safe to call from any onBeforeCompile chain; never injects twice.
 * Returns true when the shader was patched.
 */
export function injectStylizedLighting(shader, material) {
  if (!shader || material?.userData?.noStylize) return false;
  const fs = shader.fragmentShader;
  const vs = shader.vertexShader;
  if (typeof fs !== "string" || typeof vs !== "string" || fs.includes(MARKER)) return false;
  const outInclude = fs.includes("#include <opaque_fragment>") ? "#include <opaque_fragment>" : "#include <output_fragment>";
  // NOTE: sources are still unresolved here (#include chunks); vViewPosition is declared by the
  // lights_*_pars_fragment chunk of every supported material (Lambert / Toon / Phong / Standard).
  if (!fs.includes(outInclude) || !vs.includes("#include <project_vertex>")) return false;
  const opts = resolveOpts(material);
  shader.uniforms.uStySunDir = GLOBAL.uStySunDir;
  shader.uniforms.uStyWarm = GLOBAL.uStyWarm;
  shader.uniforms.uStyCool = GLOBAL.uStyCool;
  shader.uniforms.uStyRimColor = GLOBAL.uStyRimColor;
  shader.uniforms.uStyGlobal = GLOBAL.uStyGlobal;
  shader.uniforms.uStyTint = { value: opts.tint };
  shader.uniforms.uStyRim = { value: opts.rim };
  shader.uniforms.uStyAo = { value: opts.ao };
  shader.uniforms.uStyAoHeight = { value: opts.aoHeight };
  shader.uniforms.uStyBrush = { value: opts.brush ?? STYLIZED_DEFAULTS.brush };
  shader.vertexShader = vs
    .replace("#include <common>", `#include <common>\n${VERT_DECL}`)
    .replace("#include <project_vertex>", `#include <project_vertex>\n${VERT_BODY}`);
  shader.fragmentShader = fs
    .replace("#include <common>", `#include <common>\n${FRAG_DECL}`)
    .replace(outInclude, `${FRAG_BODY}\n${outInclude}`);
  return true;
}

function isEnhanceable(mat) {
  return Boolean(mat && (mat.isMeshLambertMaterial || mat.isMeshToonMaterial || mat.isMeshStandardMaterial || mat.isMeshPhongMaterial));
}

function stylizedDefaultOnBeforeCompile(shader) {
  injectStylizedLighting(shader, this);
}
stylizedDefaultOnBeforeCompile.__stylizedDefault = true;

function stylizedDefaultProgramKey() {
  return this.userData?.noStylize ? `${MARKER}:off` : MARKER;
}

/**
 * Enhances one material (or an array) with the unified stylized lighting.
 * opts: { tint, rim, ao, aoHeight } — chains any pre-existing per-instance onBeforeCompile.
 */
export function enhanceStylizedMaterial(mat, opts = {}) {
  if (Array.isArray(mat)) {
    mat.forEach((m) => enhanceStylizedMaterial(m, opts));
    return mat;
  }
  if (!isEnhanceable(mat) || mat.userData.noStylize) return mat;
  mat.userData.stylized = { ...STYLIZED_DEFAULTS, ...(mat.userData.stylized || {}), ...opts };
  if (mat.userData.__styEnhanced) {
    mat.needsUpdate = true;
    return mat;
  }
  const prev = Object.prototype.hasOwnProperty.call(mat, "onBeforeCompile") ? mat.onBeforeCompile : null;
  const prevKey = Object.prototype.hasOwnProperty.call(mat, "customProgramCacheKey") ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = function onStylizedCompile(shader, renderer) {
    if (prev && !prev.__stylizedDefault) prev.call(this, shader, renderer);
    injectStylizedLighting(shader, this);
  };
  mat.customProgramCacheKey = function stylizedKey() {
    return `${prevKey ? prevKey.call(this) : ""}|${MARKER}`;
  };
  mat.userData.__styEnhanced = true;
  mat.needsUpdate = true;
  return mat;
}

/** Traverses an Object3D tree and enhances every eligible mesh material. */
export function enhanceStylizedTree(root, opts = {}) {
  root?.traverse?.((o) => {
    if (o.isMesh && o.material) enhanceStylizedMaterial(o.material, opts);
  });
  return root;
}

let defaultsInstalled = false;
/**
 * Installs the stylized injection as the prototype default for Lambert / Toon / Standard materials.
 * Applied on first compile, so procedural island buildings, terrain, NPC rigs and props share
 * the same lighting language without per-file wiring. Opt out with material.userData.noStylize.
 */
export function installStylizedLightingDefaults() {
  if (defaultsInstalled) return;
  defaultsInstalled = true;
  for (const Ctor of [THREE.MeshLambertMaterial, THREE.MeshToonMaterial, THREE.MeshStandardMaterial]) {
    Ctor.prototype.onBeforeCompile = stylizedDefaultOnBeforeCompile;
    // Distinct program keys for opted-out materials so patched / unpatched programs never mix.
    Ctor.prototype.customProgramCacheKey = stylizedDefaultProgramKey;
  }
}

// ---------------------------------------------------------------------------
// Lightweight procedural Sky IBL (PMREM from a tiny gradient-sky scene)
// ---------------------------------------------------------------------------

const ENV_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize( position );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

const ENV_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
varying vec3 vDir;
void main() {
  vec3 d = normalize( vDir );
  float h = d.y;
  vec3 col = mix( uHorizon, uTop, smoothstep( 0.0, 0.75, h ) );
  col = mix( col, uGround, smoothstep( 0.0, -0.35, h ) );
  float s = max( dot( d, normalize( uSunDir ) ), 0.0 );
  col += uSunColor * ( pow( s, 6.0 ) * 0.9 + pow( s, 64.0 ) * 2.5 );
  gl_FragColor = vec4( col, 1.0 );
}
`;

/**
 * Bakes ONE small prefiltered environment map from a procedural gradient sky and assigns it to
 * scene.environment. Only MeshStandardMaterial (Kenney GLB) samples it; intensity is kept soft
 * via scene.environmentIntensity so it reads as gentle sky fill, not chrome.
 * Returns the env texture (or null when PMREM is unavailable).
 */
export function bakeProceduralSkyEnvironment(renderer, scene, { size = 64, intensity = 0.5 } = {}) {
  if (!renderer || !scene || typeof THREE.PMREMGenerator !== "function") return null;
  let pmrem = null;
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 24, 12);
  const mat = new THREE.ShaderMaterial({
    vertexShader: ENV_VERT,
    fragmentShader: ENV_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x3d8fe0) },
      uHorizon: { value: new THREE.Color(0xd4f1f0) },
      uGround: { value: new THREE.Color(0x6f8a68) },
      uSunDir: { value: new THREE.Vector3(0.25, 0.52, -0.82).normalize() },
      uSunColor: { value: new THREE.Color(0xfff0d0) },
    },
  });
  envScene.add(new THREE.Mesh(geo, mat));
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromScene(envScene, 0.035, 0.1, 100, { size });
    scene.environment = rt.texture;
    if ("environmentIntensity" in scene) scene.environmentIntensity = intensity;
    scene.userData.envBaseIntensity = intensity;
    return rt.texture;
  } catch (err) {
    console.warn("Procedural sky IBL skipped:", err?.message || err);
    return null;
  } finally {
    pmrem?.dispose();
    geo.dispose();
    mat.dispose();
  }
}
