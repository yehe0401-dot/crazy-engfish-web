// VISUAL_P3-2 / OCEAN_DIVING_V1 — Underwater atmosphere, local seabed, reef ecology & eco fish schools.
// - Pure visual layer: never touches fishing / economy / settlement state (single authoritative engines stay untouched).
// - WeChat mini-game safe: no document / canvas textures, only procedural shaders, InstancedMesh & Points.
// - Lazy: the whole layer stays hidden (and is not rebuilt) unless the camera is underwater or the player is diving.

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { STYLIZED_TIME, enhanceStylizedMaterial } from "./stylizedMaterials.js";
import { createShellGeometry, createStarfishGeometry, createFacetedRockGeometry } from "./stylizedGeometry.js";
import { getBaseFishGeometry, createBaseFishMaterial } from "../fish/fishFactory.js";

export const SEABED_MAX_DEPTH = 18;
const MASK_MAX_DEPTH = 24;
const GRID_SIZE = 150;
const GRID_SEGS = 50;
const GRID_SNAP = GRID_SIZE / GRID_SEGS; // 3 m world-fixed vertices
const RECENTER_DIST = 15;
const SCATTER_RADIUS = 62;
const SCATTER_CELL = 2.5;
const QUALITY_SCALE = { high: 1, medium: 0.7, low: 0.5 };
const FISH_LOOKS = [
  { id: "uw_reef_a", look: { shape: "standard", colorA: 0xf26d44, colorB: 0xfff8eb, finColor: 0x2a2f36 } },
  { id: "uw_reef_b", look: { shape: "slim", colorA: 0x8ce2ff, colorB: 0xdff9ff, finColor: 0x3b9ec4 } },
  { id: "uw_reef_c", look: { shape: "round", colorA: 0xf5dc42, colorB: 0xfff8b8, finColor: 0xd69e18 } },
];
const CORAL_COLORS = [0xff7aa8, 0xff9a5a, 0xb57bff, 0xffd25a, 0x5fe0c8, 0xff6f7d];
const WEED_COLORS = [0x3fae6a, 0x6fcf5a, 0x2f9a78];
const SHELL_COLORS = [0xffe2d2, 0xffc6d9, 0xfff1c4, 0xf7d7ff];

function hash2(x, z, s = 0) {
  const n = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function smooth01(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Merges geometries into ONE non-indexed geometry (position + normal) — no addon dependency. */
function mergeParts(parts) {
  const pos = [];
  const nor = [];
  for (const g0 of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    if (g !== g0) g.dispose();
    g0.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.computeBoundingSphere();
  return geo;
}

function buildBranchCoral() {
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const h = 0.7 + (i % 3) * 0.18;
    const c = new THREE.ConeGeometry(0.09, h, 5);
    c.translate(0, h * 0.5, 0);
    c.rotateZ((i - 2) * 0.32);
    c.rotateY(i * 1.3);
    parts.push(c);
  }
  return mergeParts(parts);
}

function buildTubeCoral() {
  const parts = [];
  const spots = [[0, 0, 1], [0.2, 0.08, 0.72], [-0.16, 0.14, 0.82], [0.05, -0.2, 0.6]];
  for (const [x, z, h] of spots) {
    const c = new THREE.CylinderGeometry(0.1, 0.13, h, 7);
    c.translate(x, h * 0.5, z);
    parts.push(c);
  }
  return mergeParts(parts);
}

function buildBrainCoral() {
  const g = new THREE.SphereGeometry(0.5, 10, 7);
  g.scale(1, 0.62, 1);
  g.translate(0, 0.16, 0);
  return mergeParts([g]);
}

function buildWeedBlades() {
  const parts = [];
  for (let i = 0; i < 3; i++) {
    const b = new THREE.PlaneGeometry(0.22, 1, 1, 6);
    b.translate(0, 0.5, 0);
    const p = b.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k);
      p.setX(k, p.getX(k) * (1 - t * 0.75));
    }
    b.rotateY((i / 3) * Math.PI);
    parts.push(b);
  }
  return mergeParts(parts);
}

function toonMat(opts = {}) {
  return new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: getToonGradient(), ...opts });
}

const WEED_SWAY = /* glsl */ `
{
  float uwPh = 0.0;
#ifdef USE_INSTANCING
  uwPh = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.53;
#endif
  float uwK = position.y * position.y;
  transformed.x += sin(uUwTime * 1.4 + uwPh + position.y * 1.6) * 0.22 * uwK;
  transformed.z += cos(uUwTime * 1.05 + uwPh * 1.3) * 0.12 * uwK;
}
`;

const BUBBLE_VERT = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  uniform vec3 uCam;
  uniform float uSurfaceY;
  uniform float uAlpha;
  varying float vA;
  void main() {
    vec3 p = position;
    p.x = uCam.x + mod(p.x - uCam.x, 28.0) - 14.0 + sin(uTime * 1.7 + aPhase * 19.0) * 0.18;
    p.z = uCam.z + mod(p.z - uCam.z, 28.0) - 14.0;
    float rise = mod(p.y + uTime * (0.5 + aPhase * 0.9) + aPhase * 37.0, 18.0);
    p.y = uSurfaceY - 18.0 + rise;
    vA = uAlpha * smoothstep(0.0, 2.0, rise) * (1.0 - smoothstep(uSurfaceY - 0.8, uSurfaceY - 0.1, p.y));
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vA *= 1.0 - smoothstep(10.0, 16.0, -mv.z);
    gl_PointSize = (2.5 + aPhase * 5.5) * (55.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const BUBBLE_FRAG = /* glsl */ `
  varying float vA;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5 || vA < 0.005) discard;
    float ring = smoothstep(0.5, 0.36, d) - smoothstep(0.3, 0.12, d) * 0.65;
    float hl = smoothstep(0.16, 0.0, length(c - vec2(-0.14, -0.14)));
    gl_FragColor = vec4(vec3(0.86, 0.97, 1.0), clamp(ring * 0.75 + hl * 0.9, 0.0, 1.0) * vA);
  }
`;

const RAY_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vSeed;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vSeed = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.07;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const RAY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uStrength;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying float vSeed;
  void main() {
    float edge = sin(3.14159 * vUv.x);
    edge *= edge;
    float fall = pow(vUv.y, 1.7);
    float flick = 0.62 + 0.38 * sin(uTime * 0.9 + vSeed * 13.0) * sin(uTime * 0.53 + vSeed * 7.0);
    gl_FragColor = vec4(uColor, edge * fall * flick * uStrength);
  }
`;

const TINT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const TINT_FRAG = /* glsl */ `
  uniform float uBlend;
  uniform float uTime;
  uniform vec3 uTint;
  varying vec2 vUv;
  void main() {
    vec2 c = vUv - 0.5;
    float vig = smoothstep(0.25, 0.85, length(c) * 1.25);
    float wob = 0.5 + 0.5 * sin(vUv.x * 18.0 + uTime * 1.3) * sin(vUv.y * 14.0 - uTime * 0.9);
    float a = uBlend * (0.10 + 0.34 * vig + 0.03 * wob);
    gl_FragColor = vec4(mix(uTint, uTint * 0.35, vig), a);
  }
`;

export class UnderwaterWorld {
  /**
   * @param {THREE.Scene} scene
   * @param {object} shorelineMask ShorelineMaskManager (reads its DataTexture bytes: R = shoreDist, G = depth)
   */
  constructor(scene, shorelineMask, { quality = "high" } = {}) {
    this.scene = scene;
    this.mask = shorelineMask;
    this.quality = quality;
    this.blend = 0;
    this.time = 0;
    this.active = false;
    this.centerX = null;
    this.centerZ = null;
    this._maskSig = "";
    this.collectedShells = new Set();
    this.shellsCollected = 0;
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();
    this._m4 = new THREE.Matrix4();

    this.group = new THREE.Group();
    this.group.name = "underwater_world";
    this.group.visible = false;
    scene.add(this.group);

    this._buildSeabed();
    this._buildDecor();
    this._buildFish();
    this._buildBubbles();
    this._buildExhale();
    this._buildRays();
    this._buildTint();
  }

  // ---------------------------------------------------------------- sampling
  /** Seabed depth (m, positive) from the shoreline/bathymetry mask, capped at 18 m (0 on land). */
  sampleSeabedDepth(x, z) {
    const m = this.mask;
    if (!m || !m.initialized || !m.data) return SEABED_MAX_DEPTH;
    const res = m.resolution;
    const u = ((x - m.originX) / m.size + 0.5) * res - 0.5;
    const v = ((z - m.originZ) / m.size + 0.5) * res - 0.5;
    if (u < 0 || v < 0 || u > res - 1 || v > res - 1) return SEABED_MAX_DEPTH;
    const i0 = Math.floor(u);
    const j0 = Math.floor(v);
    const i1 = Math.min(res - 1, i0 + 1);
    const j1 = Math.min(res - 1, j0 + 1);
    const fu = u - i0;
    const fv = v - j0;
    const d = m.data;
    const g = (i, j) => d[(j * res + i) * 4 + 1];
    const top = g(i0, j0) * (1 - fu) + g(i1, j0) * fu;
    const bot = g(i0, j1) * (1 - fu) + g(i1, j1) * fu;
    const depth = ((top * (1 - fv) + bot * fv) / 255) * MASK_MAX_DEPTH;
    return Math.min(SEABED_MAX_DEPTH, Math.max(0, depth));
  }

  /** Rendered seabed height (world y) — tucked under island shore meshes near land, gentle sand dunes offshore. */
  seabedY(x, z, depth = this.sampleSeabedDepth(x, z)) {
    if (depth < 0.5) return -0.9;
    const dune = 0.35 * Math.sin(x * 0.045 + 1.3) * Math.sin(z * 0.05) + 0.16 * Math.sin(x * 0.35 + z * 0.12) * Math.cos(z * 0.27 - x * 0.08);
    return Math.min(-0.6, -(depth + 0.3) + dune * smooth01(1, 4, depth));
  }

  // ---------------------------------------------------------------- builders
  _buildSeabed() {
    const geo = new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE, GRID_SEGS, GRID_SEGS);
    geo.rotateX(-Math.PI / 2);
    geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
    const mat = toonMat({ vertexColors: true });
    const caus = { uCaus: { value: 0 }, uUwTime: STYLIZED_TIME };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, caus);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vUwW;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvUwW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vUwW;\nuniform float uCaus;\nuniform float uUwTime;")
        .replace("#include <opaque_fragment>", `{
          vec2 cp = vUwW.xz * 0.42;
          float ca = sin(cp.x * 1.7 + uUwTime * 1.1 + sin(cp.y * 1.3 - uUwTime * 0.6));
          float cb = sin(cp.y * 1.9 - uUwTime * 0.9 + sin(cp.x * 1.1 + uUwTime * 0.7));
          float cc = sin((cp.x - cp.y) * 1.25 + uUwTime * 0.8);
          float caus = pow(1.0 - abs(ca + cb + cc) / 3.0, 7.0);
          outgoingLight += vec3(0.55, 0.9, 0.85) * caus * uCaus * (1.0 - smoothstep(4.0, 16.0, -vUwW.y));
        }
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => "UW_SEABED_V1";
    enhanceStylizedMaterial(mat, { rim: 0.05, ao: 0.0, tint: 0.1 });
    this.seabedCaustics = caus.uCaus;
    this.seabed = new THREE.Mesh(geo, mat);
    this.seabed.name = "underwater_seabed";
    this.seabed.receiveShadow = false;
    this.seabed.frustumCulled = false;
    this.group.add(this.seabed);
  }

  _instanced(geo, mat, max, name) {
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.name = name;
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.setColorAt(0, this._color.set(0xffffff));
    this.group.add(mesh);
    return mesh;
  }

  _buildDecor() {
    const q = QUALITY_SCALE[this.quality] ?? 0.7;
    this.caps = {
      branch: Math.round(90 * q), tube: Math.round(60 * q), brain: Math.round(60 * q),
      weed: Math.round(220 * q), rock: Math.round(70 * q), shell: 40, star: Math.round(30 * q),
    };
    const weedMat = toonMat({ side: THREE.DoubleSide });
    weedMat.onBeforeCompile = (shader) => {
      shader.uniforms.uUwTime = STYLIZED_TIME;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uUwTime;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n${WEED_SWAY}`);
    };
    weedMat.customProgramCacheKey = () => "UW_WEED_V1";
    enhanceStylizedMaterial(weedMat, { rim: 0.2, ao: 0.15, aoHeight: 0.5 });
    this.decor = {
      branch: this._instanced(buildBranchCoral(), toonMat(), this.caps.branch, "uw_coral_branch"),
      tube: this._instanced(buildTubeCoral(), toonMat(), this.caps.tube, "uw_coral_tube"),
      brain: this._instanced(buildBrainCoral(), toonMat(), this.caps.brain, "uw_coral_brain"),
      weed: this._instanced(buildWeedBlades(), weedMat, this.caps.weed, "uw_seaweed"),
      rock: this._instanced(createFacetedRockGeometry(1), toonMat(), this.caps.rock, "uw_reef_rock"),
      shell: this._instanced(createShellGeometry(0.22), toonMat(), this.caps.shell, "uw_pickup_shell"),
      star: this._instanced(createStarfishGeometry(0.26), toonMat(), this.caps.star, "uw_starfish"),
    };
    this.shellEntries = [];
  }

  _buildFish() {
    this.schools = FISH_LOOKS.map((spec, si) => {
      const count = 12;
      const mesh = new THREE.InstancedMesh(getBaseFishGeometry(), createBaseFishMaterial(spec), count);
      mesh.name = `uw_fish_school_${si}`;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      const fish = [];
      for (let i = 0; i < count; i++) {
        fish.push({ a: (i / count) * Math.PI * 2, r: 2.2 + (i % 3) * 0.9, dy: ((i * 37) % 10) / 10 - 0.5, s: 0.3 + ((i * 13) % 7) * 0.035, sp: 0.35 + (i % 4) * 0.06 });
      }
      return { mesh, fish, cx: 0, cy: -4, cz: 0, placed: false, dir: si % 2 ? -1 : 1, seed: si * 17.3 };
    });
  }

  _buildBubbles() {
    const n = 72;
    const pos = new Float32Array(n * 3);
    const ph = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = hash2(i, 1, 3) * 28;
      pos[i * 3 + 1] = hash2(i, 2, 5) * 18;
      pos[i * 3 + 2] = hash2(i, 3, 7) * 28;
      ph[i] = hash2(i, 4, 9);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
    this.bubbleUniforms = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSurfaceY: { value: 0 }, uAlpha: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ vertexShader: BUBBLE_VERT, fragmentShader: BUBBLE_FRAG, uniforms: this.bubbleUniforms, transparent: true, depthWrite: false });
    this.bubbles = new THREE.Points(geo, mat);
    this.bubbles.name = "uw_ambient_bubbles";
    this.bubbles.frustumCulled = false;
    this.group.add(this.bubbles);
  }

  _buildExhale() {
    const max = 28;
    const mat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.72, depthWrite: false });
    this.exhale = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), mat, max);
    this.exhale.name = "uw_diver_exhale_bubbles";
    this.exhale.frustumCulled = false;
    this.exhalePool = [];
    for (let i = 0; i < max; i++) {
      this.exhalePool.push({ on: false, x: 0, y: 0, z: 0, vy: 0, age: 0, ph: i * 1.7 });
      this.exhale.setMatrixAt(i, this._m4.makeScale(0, 0, 0));
    }
    this.scene.add(this.exhale); // independent of group visibility (diver can exhale at shallow depth)
  }

  _buildRays() {
    const geo = new THREE.PlaneGeometry(2.6, 26);
    geo.translate(0, -13, 0);
    this.rayUniforms = { uTime: { value: 0 }, uStrength: { value: 0 }, uColor: { value: new THREE.Color(0xc8fbff) } };
    const mat = new THREE.ShaderMaterial({
      vertexShader: RAY_VERT, fragmentShader: RAY_FRAG, uniforms: this.rayUniforms,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    this.rays = new THREE.InstancedMesh(geo, mat, 12);
    this.rays.name = "uw_god_rays";
    this.rays.frustumCulled = false;
    this.group.add(this.rays);
  }

  _buildTint() {
    this.tintUniforms = { uBlend: { value: 0 }, uTime: { value: 0 }, uTint: { value: new THREE.Color(0x0d6f7c) } };
    const mat = new THREE.ShaderMaterial({
      vertexShader: TINT_VERT, fragmentShader: TINT_FRAG, uniforms: this.tintUniforms,
      transparent: true, depthTest: false, depthWrite: false,
    });
    this.tint = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.tint.name = "uw_screen_tint";
    this.tint.frustumCulled = false;
    this.tint.renderOrder = 10000;
    this.tint.visible = false;
    this.scene.add(this.tint);
  }

  // ---------------------------------------------------------------- rebuild
  _rebuild(cx, cz) {
    this.centerX = Math.round(cx / GRID_SNAP) * GRID_SNAP;
    this.centerZ = Math.round(cz / GRID_SNAP) * GRID_SNAP;
    const m = this.mask;
    this._maskSig = m ? `${m.originX},${m.originZ},${m.lastIslandCount}` : "";

    // 1) Seabed sand grid (world-fixed vertices, depth from the shoreline mask, max 18 m)
    const geo = this.seabed.geometry;
    const pos = geo.attributes.position;
    const col = geo.attributes.color;
    const half = GRID_SIZE * 0.5;
    const sandHi = this._v1.set(0.95, 0.87, 0.69);
    const sandLo = this._v2.set(0.45, 0.68, 0.66);
    for (let j = 0, k = 0; j <= GRID_SEGS; j++) {
      for (let i = 0; i <= GRID_SEGS; i++, k++) {
        const wx = this.centerX - half + i * GRID_SNAP;
        const wz = this.centerZ - half + j * GRID_SNAP;
        const depth = this.sampleSeabedDepth(wx, wz);
        pos.setXYZ(k, wx - this.centerX, this.seabedY(wx, wz, depth), wz - this.centerZ);
        const t = smooth01(1, 15, depth);
        const n = (hash2(Math.round(wx), Math.round(wz), 2) - 0.5) * 0.06;
        col.setXYZ(k, sandHi.x + (sandLo.x - sandHi.x) * t + n, sandHi.y + (sandLo.y - sandHi.y) * t + n, sandHi.z + (sandLo.z - sandHi.z) * t + n);
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    geo.computeVertexNormals();
    this.seabed.position.set(this.centerX, 0, this.centerZ);

    // 2) Reef decor scatter (deterministic per world cell -> the same reef greets you on return)
    const counts = { branch: 0, tube: 0, brain: 0, weed: 0, rock: 0, shell: 0, star: 0 };
    this.shellEntries.length = 0;
    const d = this._dummy;
    const r2 = SCATTER_RADIUS * SCATTER_RADIUS;
    const c0x = Math.floor((this.centerX - SCATTER_RADIUS) / SCATTER_CELL);
    const c1x = Math.floor((this.centerX + SCATTER_RADIUS) / SCATTER_CELL);
    const c0z = Math.floor((this.centerZ - SCATTER_RADIUS) / SCATTER_CELL);
    const c1z = Math.floor((this.centerZ + SCATTER_RADIUS) / SCATTER_CELL);
    const place = (type, x, y, z, s, sy, yaw, colorHex, tilt = 0) => {
      const mesh = this.decor[type];
      if (counts[type] >= this.caps[type]) return -1;
      d.position.set(x, y, z);
      d.rotation.set(tilt, yaw, tilt * 0.6);
      d.scale.set(s, sy, s);
      d.updateMatrix();
      const idx = counts[type]++;
      mesh.setMatrixAt(idx, d.matrix);
      mesh.setColorAt(idx, this._color.setHex(colorHex));
      return idx;
    };
    for (let iz = c0z; iz <= c1z; iz++) {
      for (let ix = c0x; ix <= c1x; ix++) {
        const x = (ix + 0.15 + hash2(ix, iz, 11) * 0.7) * SCATTER_CELL;
        const z = (iz + 0.15 + hash2(ix, iz, 12) * 0.7) * SCATTER_CELL;
        const ddx = x - this.centerX;
        const ddz = z - this.centerZ;
        if (ddx * ddx + ddz * ddz > r2) continue;
        const depth = this.sampleSeabedDepth(x, z);
        if (depth < 0.9) continue;
        const y = this.seabedY(x, z, depth) + 0.05;
        const roll = hash2(ix, iz, 1);
        const pick = hash2(ix, iz, 2);
        const yaw = hash2(ix, iz, 3) * Math.PI * 2;
        const reef = depth >= 1.2 && depth <= 11;
        const ci = CORAL_COLORS[Math.floor(pick * CORAL_COLORS.length) % CORAL_COLORS.length];
        if (reef && roll < 0.2) {
          const s = 0.7 + pick * 0.9;
          if (pick < 0.4) place("branch", x, y, z, s, s * Math.min(1.4, depth * 0.3), yaw, ci);
          else if (pick < 0.7) place("tube", x, y, z, s, s * Math.min(1.5, depth * 0.3), yaw, ci);
          else place("brain", x, y - 0.05, z, s * 1.2, s * 1.1, yaw, ci);
        } else if (roll < (reef ? 0.46 : 0.28)) {
          const h = Math.min(depth - 0.5, 1.2 + pick * 2.2);
          if (h > 0.4) place("weed", x, y, z, 0.9 + pick * 0.5, h, yaw, WEED_COLORS[Math.floor(pick * 3) % 3]);
        } else if (roll < (reef ? 0.52 : 0.33)) {
          const s = 0.5 + pick * 1.3;
          place("rock", x, y - s * 0.25, z, s, s * 0.8, yaw, pick < 0.5 ? 0x8a948f : 0x6f8088, (pick - 0.5) * 0.3);
        } else if (roll < (reef ? 0.545 : 0.34)) {
          const key = `${ix}:${iz}`;
          if (!this.collectedShells.has(key)) {
            const idx = place("shell", x, y + 0.02, z, 1.1 + pick * 0.6, 1.1 + pick * 0.6, yaw, SHELL_COLORS[Math.floor(pick * 4) % 4], -0.25);
            if (idx >= 0) this.shellEntries.push({ idx, x, y, z, key, on: true });
          }
        } else if (reef && roll < 0.57) {
          place("star", x, y + 0.02, z, 1 + pick * 0.6, 1, yaw, pick < 0.5 ? 0xff8a5c : 0xffb347);
        }
      }
    }
    for (const type of Object.keys(this.decor)) {
      const mesh = this.decor[type];
      mesh.count = counts[type];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- per-frame
  /**
   * @param {number} dt
   * @param {object} ctx { camera, cameraUnder, surfaceY, focusX, focusZ, sunDir, dayFactor, diver:{active,x,y,z,depth}, enabled }
   * @returns {number} smoothed underwater blend 0..1
   */
  update(dt, ctx = {}) {
    this.time += dt;
    const enabled = ctx.enabled !== false;
    const target = enabled && ctx.cameraUnder ? 1 : 0;
    this.blend += (target - this.blend) * (1 - Math.exp(-7 * dt));
    if (this.blend < 0.002 && !target) this.blend = 0;
    const diver = ctx.diver || {};
    const wantActive = enabled && (this.blend > 0.001 || Boolean(diver.active));
    this.active = wantActive;
    this.group.visible = wantActive;
    this.tint.visible = this.blend > 0.003;
    this.tintUniforms.uBlend.value = this.blend;
    this.tintUniforms.uTime.value = this.time;
    this._updateExhale(dt, ctx.surfaceY ?? 0);
    if (!wantActive) return this.blend;

    const fx = Number.isFinite(ctx.focusX) ? ctx.focusX : 0;
    const fz = Number.isFinite(ctx.focusZ) ? ctx.focusZ : 0;
    const m = this.mask;
    const sig = m ? `${m.originX},${m.originZ},${m.lastIslandCount}` : "";
    if (this.centerX === null || Math.hypot(fx - this.centerX, fz - this.centerZ) > RECENTER_DIST || sig !== this._maskSig) {
      this._rebuild(fx, fz);
    }
    const df = Number.isFinite(ctx.dayFactor) ? ctx.dayFactor : 1;
    this.seabedCaustics.value = this.blend * smooth01(0.25, 0.75, df) * 0.55;

    const cam = ctx.camera;
    const surfaceY = ctx.surfaceY ?? 0;
    if (cam) {
      this.bubbleUniforms.uTime.value = this.time;
      this.bubbleUniforms.uCam.value.copy(cam.position);
      this.bubbleUniforms.uSurfaceY.value = surfaceY;
      this.bubbleUniforms.uAlpha.value = this.blend;
      this._updateRays(cam, surfaceY, ctx.sunDir, df);
    }
    this._updateFish(dt, fx, fz, diver);
    return this.blend;
  }

  _updateRays(cam, surfaceY, sunDir, df) {
    const sunUp = sunDir ? Math.max(0, sunDir.y) : 0.6;
    const strength = this.blend * smooth01(0.3, 0.8, df) * smooth01(0.05, 0.35, sunUp) * 0.2;
    this.rayUniforms.uStrength.value = strength;
    this.rayUniforms.uTime.value = this.time;
    this.rays.visible = strength > 0.004;
    if (!this.rays.visible) return;
    const axis = this._v1.set((sunDir?.x || 0) * 0.35, 1, (sunDir?.z || 0) * 0.35).normalize();
    const toCam = this._v2;
    const side = this._v3;
    const bx = Math.floor(cam.position.x / 7) * 7;
    const bz = Math.floor(cam.position.z / 7) * 7;
    const d = this._dummy;
    for (let i = 0; i < 12; i++) {
      const gx = bx + ((i % 4) - 1.5) * 7;
      const gz = bz + (Math.floor(i / 4) - 1) * 7;
      const px = gx + (hash2(gx, gz, 21) - 0.5) * 5;
      const pz = gz + (hash2(gx, gz, 22) - 0.5) * 5;
      toCam.set(cam.position.x - px, 0, cam.position.z - pz);
      if (toCam.lengthSq() < 1e-4) toCam.set(0, 0, 1);
      toCam.normalize();
      side.crossVectors(axis, toCam).normalize();
      toCam.crossVectors(side, axis).normalize();
      this._m4.makeBasis(side, axis, toCam);
      const w = 0.7 + hash2(gx, gz, 23) * 0.9;
      d.position.set(px, surfaceY - 0.25, pz);
      d.quaternion.setFromRotationMatrix(this._m4);
      d.scale.set(w, 0.8 + hash2(gx, gz, 24) * 0.5, 1);
      d.updateMatrix();
      this.rays.setMatrixAt(i, d.matrix);
    }
    this.rays.instanceMatrix.needsUpdate = true;
  }

  _relocateSchool(sc, fx, fz, k) {
    for (let tries = 0; tries < 6; tries++) {
      const a = hash2(sc.seed, this.time + tries, k) * Math.PI * 2;
      const r = 10 + hash2(sc.seed, tries, k + 3) * 18;
      const x = fx + Math.cos(a) * r;
      const z = fz + Math.sin(a) * r;
      const depth = this.sampleSeabedDepth(x, z);
      if (depth < 3) continue;
      sc.cx = x;
      sc.cz = z;
      sc.cy = -Math.min(8, Math.max(1.5, 1.5 + hash2(sc.seed, tries, 9) * Math.min(6.5, depth - 2.3)));
      sc.placed = true;
      return;
    }
    sc.placed = false;
  }

  _updateFish(dt, fx, fz, diver) {
    const d = this._dummy;
    for (let si = 0; si < this.schools.length; si++) {
      const sc = this.schools[si];
      if (!sc.placed || Math.hypot(sc.cx - fx, sc.cz - fz) > 46) this._relocateSchool(sc, fx, fz, si);
      sc.mesh.visible = sc.placed;
      if (!sc.placed) continue;
      // Slow wander + gentle flee from the diver (pure eco-sightseeing, never interacts with fishing)
      sc.cx += Math.cos(this.time * 0.11 + sc.seed) * 0.35 * dt;
      sc.cz += Math.sin(this.time * 0.09 + sc.seed) * 0.35 * dt;
      if (diver.active) {
        const ddx = sc.cx - diver.x;
        const ddz = sc.cz - diver.z;
        const dist = Math.hypot(ddx, ddz);
        if (dist < 5 && dist > 0.01) {
          sc.cx += (ddx / dist) * (5 - dist) * 0.9 * dt;
          sc.cz += (ddz / dist) * (5 - dist) * 0.9 * dt;
        }
      }
      const floorY = this.seabedY(sc.cx, sc.cz) + 0.8;
      for (let i = 0; i < sc.fish.length; i++) {
        const f = sc.fish[i];
        f.a += f.sp * sc.dir * dt;
        const x = sc.cx + Math.cos(f.a) * f.r;
        const z = sc.cz + Math.sin(f.a) * f.r;
        const y = Math.min(-1.5, Math.max(-8, Math.max(floorY, sc.cy + f.dy + Math.sin(this.time * 0.7 + i) * 0.3)));
        // tangent heading (base fish nose = +X)
        const tx = -Math.sin(f.a) * sc.dir;
        const tz = Math.cos(f.a) * sc.dir;
        d.position.set(x, y, z);
        d.rotation.set(0, Math.atan2(-tz, tx), 0);
        d.scale.setScalar(f.s);
        d.updateMatrix();
        sc.mesh.setMatrixAt(i, d.matrix);
      }
      sc.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- diver helpers
  /** Pooled exhale bubbles rising from the diver's mouth. */
  emitExhale(x, y, z, n = 3) {
    let left = n;
    for (const b of this.exhalePool) {
      if (left <= 0) break;
      if (b.on) continue;
      b.on = true;
      b.x = x + (Math.random() - 0.5) * 0.12;
      b.y = y - Math.random() * 0.1;
      b.z = z + (Math.random() - 0.5) * 0.12;
      b.vy = 0.4 + Math.random() * 0.3;
      b.age = 0;
      left--;
    }
  }

  _updateExhale(dt, surfaceY) {
    let any = false;
    const pool = this.exhalePool;
    for (let i = 0; i < pool.length; i++) {
      const b = pool[i];
      if (!b.on) continue;
      b.age += dt;
      b.vy = Math.min(1.5, b.vy + 1.6 * dt);
      b.y += b.vy * dt;
      b.x += Math.sin(this.time * 6 + b.ph) * 0.12 * dt;
      if (b.y > surfaceY - 0.05 || b.age > 4) {
        b.on = false;
        this.exhale.setMatrixAt(i, this._m4.makeScale(0, 0, 0));
      } else {
        const s = 0.7 + Math.min(1, b.age) * 0.7;
        this._m4.makeScale(s, s, s).setPosition(b.x, b.y, b.z);
        this.exhale.setMatrixAt(i, this._m4);
      }
      any = true;
    }
    if (any || this._exhaleDirty) this.exhale.instanceMatrix.needsUpdate = true;
    this._exhaleDirty = any;
    this.exhale.visible = any;
  }

  /** Collects a pickable shell within `radius` of (x,y,z). Returns true if one was picked (visual keepsake only). */
  collectShellNear(x, y, z, radius = 1.4) {
    if (!this.active) return false;
    const r2 = radius * radius;
    for (const e of this.shellEntries) {
      if (!e.on) continue;
      const dx = e.x - x;
      const dy = (e.y - y) * 0.6;
      const dz = e.z - z;
      if (dx * dx + dy * dy + dz * dz > r2) continue;
      e.on = false;
      this.collectedShells.add(e.key);
      this.shellsCollected++;
      this.decor.shell.setMatrixAt(e.idx, this._m4.makeScale(0, 0, 0));
      this.decor.shell.instanceMatrix.needsUpdate = true;
      return true;
    }
    return false;
  }

  setQuality(quality) {
    if (quality === this.quality) return;
    this.quality = quality;
    const q = QUALITY_SCALE[quality] ?? 0.7;
    for (const [type, base] of Object.entries({ branch: 90, tube: 60, brain: 60, weed: 220, rock: 70, star: 30 })) {
      this.caps[type] = Math.min(this.decor[type].instanceMatrix.count, Math.round(base * q));
    }
    if (this.centerX !== null) this._rebuild(this.centerX, this.centerZ);
  }
}
