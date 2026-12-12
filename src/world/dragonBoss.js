// Abyssal Sea Dragon Boss + Final 2-Phase Endgame Boss Controller:
// 1. The offshore gate leads to an isolated battle map: Ram it repeatedly with your ship to defeat it -> calms all ocean waves & locks eternal sunny weather!
// 2. Final Stage Phase 1 (Solo at Starter Island): Ultra-long fishing tug-of-war against the Sea Dragon!
// 3. Final Stage Phase 2 (Transformation — Reverse Fishing!): Dragon transforms and FISHES YOU while you surf at top wave height avoiding all summoned fish for 45 seconds!

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { sampleWaveHeight } from "./water.js";
import { randRange, clamp } from "../utils/utils.js";
import { STYLIZED_TIME, injectStylizedLighting } from "./stylizedMaterials.js";
import { loadZeldaExactGLB, ZELDA_ASSETS } from "../zeldaGame/zeldaAssetHub.js";

export const DRAGON_WORLD_POS = { x: 0, z: -20000 };
export const DRAGON_VOYAGE_LABEL = `${Math.abs(DRAGON_WORLD_POS.z).toLocaleString("en-US")}m`;
export const DRAGON_GATE_RADIUS = 500;
export const DRAGON_ARENA_RADIUS = 260;
export const DRAGON_ARENA_WAVE_SCALE = 1.55;
export const DRAGON_ARENA_WATER = { color: 0x36234f, deepColor: 0x130e2a, foamColor: 0xf099a2, foamScale: 1.05 };
export const DRAGON_ARENA_SPAWN = { x: 0, z: 110, heading: 0, distance: 110 };
export const DRAGON_MAX_HP = 1000;
export const DRAGON_ESCAPE_DURATION = 45; // seconds to survive Phase 2 on surfboard

export function crossesDragonGate(x, z, previousX = x, previousZ = z) {
  const dx = x - previousX;
  const dz = z - previousZ;
  const segmentLengthSquared = dx * dx + dz * dz;
  const t = segmentLengthSquared > 0
    ? clamp(((DRAGON_WORLD_POS.x - previousX) * dx + (DRAGON_WORLD_POS.z - previousZ) * dz) / segmentLengthSquared, 0, 1)
    : 0;
  return Math.hypot(previousX + t * dx - DRAGON_WORLD_POS.x, previousZ + t * dz - DRAGON_WORLD_POS.z) <= DRAGON_GATE_RADIUS;
}

// ---------------------------------------------------------------------------
// VISUAL_P1-3 helpers: faceted chamfered/tapered polyhedra, curved tapered horns, procedural
// energy-vein DataTexture (no canvas / DOM — WeChat-safe) and the vortex arena light wall.
// ---------------------------------------------------------------------------

/** Non-indexed copy with per-face normals = crisp faceted look (MeshToonMaterial has no flatShading). */
function facetedGeo(geo) {
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  geo.dispose();
  return flat;
}

/** Octagonal prism tapered toward +Z (front) = chamfered, tapered box. Scale the mesh to size. */
function taperedChamferGeo(taper = 0.6, segments = 8) {
  const geo = new THREE.CylinderGeometry(taper, 1, 1, segments, 2);
  geo.rotateY(Math.PI / segments); // flats face up / sides
  geo.rotateX(Math.PI / 2); // axis +Y -> +Z, narrow end forward
  return facetedGeo(geo);
}

/** Curved horn: TubeGeometry along a sweeping curve with radius tapering to a point. */
function curvedHornGeo(length = 5.4, baseR = 0.55) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.15 * length, 0.3 * length, -0.25 * length),
    new THREE.Vector3(0.22 * length, 0.55 * length, -0.62 * length),
    new THREE.Vector3(0.12 * length, 0.62 * length, -0.95 * length),
  ]);
  const tubular = 14;
  const radial = 7;
  const geo = new THREE.TubeGeometry(curve, tubular, baseR, radial, false);
  const pos = geo.attributes.position;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    curve.getPointAt(i / tubular, c);
    const k = Math.max(0.04, 1 - (i / tubular) * 0.96);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(c).multiplyScalar(k).add(c);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

let veinTexture = null;
/** 128x128 branching energy-vein mask radiating from the wing root (procedural DataTexture). */
function getVeinTexture() {
  if (veinTexture) return veinTexture;
  const size = 128;
  const segs = [];
  const branch = (x, y, ang, len, depth) => {
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    segs.push([x, y, x2, y2, depth]);
    if (depth >= 3) return;
    branch(x2, y2, ang + 0.42, len * 0.62, depth + 1);
    branch(x2, y2, ang - 0.36, len * 0.58, depth + 1);
  };
  for (let f = 0; f < 5; f++) branch(0.04, 0.5, -0.95 + f * 0.47, 0.42, 0);
  const data = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / size;
      const y = (py + 0.5) / size;
      let best = 0;
      for (const [ax, ay, bx, by, depth] of segs) {
        const dx = bx - ax;
        const dy = by - ay;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
        const d = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
        const w = 0.016 / (1 + depth * 0.7);
        const v = Math.max(0, 1 - d / w);
        if (v > best) best = v;
      }
      const i = (py * size + px) * 4;
      const val = Math.round(Math.min(1, best * 1.4) * 255);
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  veinTexture = tex;
  return tex;
}

/** Bat-wing membrane in XY (root at origin, span toward +X) with uv normalised to its bounds. */
function wingMembraneGeo() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(4.5, 3.6);
  s.lineTo(9.5, 5.8);
  s.lineTo(14.5, 4.4);
  s.quadraticCurveTo(12.6, 2.4, 13.2, 0.2);
  s.quadraticCurveTo(11.0, 0.6, 10.4, -2.2);
  s.quadraticCurveTo(8.2, -1.2, 7.0, -3.8);
  s.quadraticCurveTo(4.6, -1.8, 2.6, -2.6);
  s.quadraticCurveTo(1.4, -1.0, 0, 0);
  const geo = new THREE.ShapeGeometry(s, 8);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
  }
  uv.needsUpdate = true;
  return geo;
}

/** Sail-like dorsal fin blade in the YZ plane (uv normalised), used instead of plain cones. */
function dorsalFinGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.6, 0);
  s.quadraticCurveTo(-0.5, 0.8, 0.35, 1.25);
  s.quadraticCurveTo(0.05, 0.6, 0.6, 0);
  s.closePath();
  const geo = new THREE.ShapeGeometry(s, 6);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x) * 0.5, (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
  }
  geo.rotateY(Math.PI / 2); // blade lies along the spine (Z)
  return geo;
}

/** Adds a slow outward-travelling energy pulse along the vein emissive map. */
function addVeinPulse(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uVeinTime = STYLIZED_TIME;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uVeinTime;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        #ifdef USE_EMISSIVEMAP
          totalEmissiveRadiance *= 0.55 + 0.65 * ( 0.5 + 0.5 * sin( vEmissiveMapUv.x * 16.0 - uVeinTime * 3.2 ) );
        #endif`
      );
    injectStylizedLighting(shader, mat);
  };
  mat.customProgramCacheKey = () => "DRAGON_VEIN_V1";
  return mat;
}

const ARENA_WALL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ARENA_WALL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;
  void main() {
    float a = vUv.x * 6.2831853;
    float h = vUv.y;
    // Swirling vortex bands spiralling upward + fine shimmering streaks
    float swirl = sin(a * 18.0 + h * 9.0 - uTime * 1.6) * 0.5 + 0.5;
    float swirl2 = sin(a * 41.0 - h * 14.0 + uTime * 2.3) * 0.5 + 0.5;
    float bands = smoothstep(0.55, 0.95, swirl) * 0.75 + smoothstep(0.7, 1.0, swirl2) * 0.35;
    float base = 1.0 - smoothstep(0.0, 0.35, h);
    float fade = (1.0 - smoothstep(0.45, 1.0, h));
    float alpha = (bands * 0.55 + base * 0.6) * fade;
    vec3 col = mix(uColorB, uColorA, clamp(base + bands * 0.5, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha * 0.7);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const ARENA_FLAME_VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vPhase;
  void main() {
    vUv = uv;
    vec4 inst = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vPhase = fract(inst.x * 0.013 + inst.z * 0.029);
    vec3 p = position;
    float sway = sin(uTime * 5.0 + vPhase * 30.0 + p.y * 2.5) * 0.12 * uv.y;
    p.x += sway;
    p.y *= 0.9 + 0.15 * sin(uTime * 7.0 + vPhase * 20.0);
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
  }
`;

const ARENA_FLAME_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vPhase;
  void main() {
    float x = (vUv.x - 0.5) * 2.0;
    float y = vUv.y;
    float width = (1.0 - y) * (0.75 + 0.25 * sin(y * 9.0 - uTime * 8.0 + vPhase * 12.0));
    float body = 1.0 - smoothstep(width * 0.55, width, abs(x));
    float tip = 1.0 - smoothstep(0.55, 1.0, y);
    float a = body * tip;
    if (a < 0.02) discard;
    vec3 col = mix(vec3(1.0, 0.32, 0.12), vec3(1.0, 0.86, 0.45), (1.0 - y) * (1.0 - abs(x)));
    gl_FragColor = vec4(col * 1.4, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function buildArena() {
  const group = new THREE.Group();
  // Glowing waterline ring (kept) + translucent swirling vortex light wall
  const boundary = new THREE.Mesh(
    new THREE.RingGeometry(DRAGON_ARENA_RADIUS - 3, DRAGON_ARENA_RADIUS, 96),
    new THREE.MeshBasicMaterial({ color: 0xff674d, side: THREE.DoubleSide, transparent: true, opacity: 0.62, depthWrite: false })
  );
  boundary.rotation.x = -Math.PI / 2;
  boundary.position.y = 0.7;
  group.add(boundary);

  const wallMat = new THREE.ShaderMaterial({
    vertexShader: ARENA_WALL_VERT,
    fragmentShader: ARENA_WALL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      uTime: STYLIZED_TIME,
      uColorA: { value: new THREE.Color(0xff7a4d) },
      uColorB: { value: new THREE.Color(0x8f3dff) },
    },
  });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(DRAGON_ARENA_RADIUS, DRAGON_ARENA_RADIUS, 34, 128, 1, true), wallMat);
  wall.position.y = 16.5;
  wall.renderOrder = 6;
  wall.frustumCulled = false;
  group.add(wall);

  // 24 faceted stone pillars + flickering flame crowns (2 instanced draw calls)
  const pillarGeo = facetedGeo(new THREE.CylinderGeometry(0.62, 1, 1, 7, 1).translate(0, 0.5, 0));
  const pillarMat = new THREE.MeshToonMaterial({ color: 0x3b2a4f, gradientMap: getToonGradient() });
  const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, 24);
  const capGeo = facetedGeo(new THREE.CylinderGeometry(1.25, 0.9, 0.6, 7));
  const capMat = new THREE.MeshToonMaterial({ color: 0x5a4370, gradientMap: getToonGradient(), emissive: 0x3a0f0a, emissiveIntensity: 0.4 });
  const caps = new THREE.InstancedMesh(capGeo, capMat, 24);
  const flameGeo = new THREE.PlaneGeometry(1, 1, 1, 4);
  flameGeo.translate(0, 0.5, 0);
  const flameGeo2 = flameGeo.clone().rotateY(Math.PI / 2);
  const flameMerged = new THREE.BufferGeometry();
  for (const key of ["position", "uv"]) {
    const a = flameGeo.attributes[key];
    const b = flameGeo2.attributes[key];
    const merged = new Float32Array(a.array.length + b.array.length);
    merged.set(a.array, 0);
    merged.set(b.array, a.array.length);
    flameMerged.setAttribute(key, new THREE.BufferAttribute(merged, a.itemSize));
  }
  const idxA = flameGeo.index.array;
  const offset = flameGeo.attributes.position.count;
  const idx = new Uint16Array(idxA.length * 2);
  idx.set(idxA, 0);
  for (let i = 0; i < idxA.length; i++) idx[idxA.length + i] = flameGeo2.index.array[i] + offset;
  flameMerged.setIndex(new THREE.BufferAttribute(idx, 1));
  flameGeo.dispose();
  flameGeo2.dispose();
  const flameMat = new THREE.ShaderMaterial({
    vertexShader: ARENA_FLAME_VERT,
    fragmentShader: ARENA_FLAME_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uTime: STYLIZED_TIME },
  });
  const flames = new THREE.InstancedMesh(flameMerged, flameMat, 24);
  flames.frustumCulled = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const p = new THREE.Vector3();
  const e = new THREE.Euler();
  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI / 12;
    const radius = DRAGON_ARENA_RADIUS + 12 + (i % 3) * 8;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const height = 12 + (i * 7) % 18;
    const w = 4 + (i % 4);
    m.compose(p.set(x, -2, z), q.setFromEuler(e.set(0.05 * Math.sin(i), angle, 0.05 * Math.cos(i))), sc.set(w, height + 2, w));
    pillars.setMatrixAt(i, m);
    m.compose(p.set(x, height, z), q.setFromEuler(e.set(0, angle, 0)), sc.set(w * 0.9, 1, w * 0.9));
    caps.setMatrixAt(i, m);
    m.compose(p.set(x, height + 0.25, z), q.identity(), sc.set(w * 0.9, w * 1.7, w * 0.9));
    flames.setMatrixAt(i, m);
  }
  pillars.castShadow = true;
  group.add(pillars, caps, flames);
  group.visible = false;
  return group;
}

function buildDragonMesh() {
  const root = new THREE.Group();
  const grad = getToonGradient();
  const veins = getVeinTexture();

  const scaleMat = new THREE.MeshToonMaterial({ color: 0x1e1429, gradientMap: grad });
  const bellyMat = new THREE.MeshToonMaterial({ color: 0x5c1a2e, gradientMap: grad });
  const spikeMat = addVeinPulse(new THREE.MeshToonMaterial({
    color: 0xff4252,
    emissive: 0xd91c34,
    emissiveIntensity: 1.1,
    emissiveMap: veins,
    gradientMap: grad,
    side: THREE.DoubleSide,
  }));
  const hornMat = new THREE.MeshToonMaterial({ color: 0xe8d5a8, gradientMap: grad });
  const skullMat = new THREE.MeshToonMaterial({ color: 0x1e1429, gradientMap: grad });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  const wingMat = addVeinPulse(new THREE.MeshToonMaterial({
    color: 0x3b1224,
    emissive: 0xff3b52,
    emissiveIntensity: 1.25,
    emissiveMap: veins,
    gradientMap: grad,
    side: THREE.DoubleSide,
  }));

  // Colossal Horned Dragon Head — faceted chamfered / tapered polyhedra instead of boxes
  const headGrp = new THREE.Group();
  headGrp.position.set(0, 7.5, 9.5);
  const skull = new THREE.Mesh(taperedChamferGeo(0.72), skullMat);
  skull.scale.set(2.2, 1.7, 6.8);
  const snout = new THREE.Mesh(taperedChamferGeo(0.32), skullMat);
  snout.scale.set(1.75, 1.15, 6.2);
  snout.position.set(0, -0.25, 5.4);
  const lowerJaw = new THREE.Mesh(taperedChamferGeo(0.45, 6), bellyMat);
  lowerJaw.scale.set(1.55, 0.55, 5.8);
  lowerJaw.position.set(0, -1.75, 3.1);
  lowerJaw.rotation.x = 0.22;
  headGrp.add(skull, snout, lowerJaw);
  // Brow ridges over the eyes (silhouette accent)
  for (const sx of [-1, 1]) {
    const brow = new THREE.Mesh(taperedChamferGeo(0.4, 6), skullMat);
    brow.scale.set(0.55, 0.38, 2.6);
    brow.position.set(sx * 1.75, 1.35, 2.3);
    brow.rotation.set(-0.18, sx * 0.22, 0);
    headGrp.add(brow);
  }

  // Glowing fangs
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.15, 4), hornMat);
    f.rotation.x = Math.PI;
    f.position.set((i % 2 === 0 ? -1 : 1) * 1.15, -1.2, 2.2 + Math.floor(i / 2) * 1.45);
    headGrp.add(f);
  }
  // Curved tapered horns & fierce glowing eyes
  const hornGeo = curvedHornGeo(5.4, 0.55);
  for (const sx of [-1, 1]) {
    const horn = new THREE.Mesh(hornGeo, hornMat);
    horn.position.set(sx * 1.6, 1.3, -1.6);
    horn.scale.set(sx, 1, 1); // mirrored (renderer flips winding for negative determinant)
    horn.rotation.z = sx * -0.12;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), eyeMat);
    eye.position.set(sx * 2.1, 0.75, 2.4);
    headGrp.add(horn, eye);
  }
  // ZELDA_REBOOT_V2: Upgrade to TotK Light-Dragon / Eastern Celestial Sea Dragon sculpted head on Web HQ!
  loadZeldaExactGLB(ZELDA_ASSETS.dragonHead).then((celestialHead) => {
    if (!celestialHead || !headGrp.parent) return;
    for (const ch of headGrp.children) ch.visible = false;
    celestialHead.scale.setScalar(2.65);
    celestialHead.rotation.y = Math.PI; // align +Z forward matching dragon spine
    headGrp.add(celestialHead);
  });
  root.add(headGrp);

  // 8 Articulated Undulating Dragon Spine Segments + glowing vein dorsal fins
  const finGeo = dorsalFinGeo();
  const segments = [];
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const rad = 2.7 * (1 - t * 0.62);
    const seg = new THREE.Group();
    seg.position.set(0, 5.2 - t * 3.5, 4.5 - i * 4.4);
    const body = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), scaleMat);
    body.scale.set(0.95, 0.92, 1.45);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.82, 10, 8), bellyMat);
    belly.position.y = -rad * 0.35;
    belly.scale.set(0.88, 0.55, 1.35);
    const spike = new THREE.Mesh(finGeo, spikeMat);
    spike.position.set(0, rad * 0.78, 0);
    spike.scale.setScalar(rad * 1.25);
    seg.add(body, belly, spike);
    root.add(seg);
    segments.push(seg);
  }

  // Huge Dragon Wings: bat membranes with pulsing energy veins
  const wingGeo = wingMembraneGeo();
  const wings = [];
  for (const sx of [-1, 1]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(sx * 2.4, 5.5, 3.2);
    const wingBlade = new THREE.Mesh(wingGeo, wingMat);
    wingBlade.scale.set(sx, 1, 1);
    wingBlade.rotation.set(-0.35, sx * 0.25, 0);
    wingBlade.position.set(sx * 0.4, 0.6, -0.8);
    wPivot.add(wingBlade);
    root.add(wPivot);
    wings.push({ pivot: wPivot, side: sx });
  }

  // Boss Aura Ring on water
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xff3b52,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const aura = new THREE.Mesh(new THREE.RingGeometry(15.5, 18.2, 40), auraMat);
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.2;
  aura.renderOrder = 4;
  root.add(aura);

  return { root, headGrp, segments, wings, aura, scaleMat, skullMat, spikeMat, eyeMat, auraMat };
}

function buildSummonedFishMesh(kind) {
  const g = new THREE.Group();
  const grad = getToonGradient();
  const colors = {
    shark: { b: 0x263854, f: 0xff455a },
    eel: { b: 0x195e70, f: 0xffe45e },
    marlin: { b: 0x1b468c, f: 0x4ef2ff },
    crimson: { b: 0x7a1628, f: 0xff9d3b },
  };
  const c = colors[kind] || colors.crimson;
  const bMat = new THREE.MeshToonMaterial({ color: c.b, gradientMap: grad });
  const fMat = new THREE.MeshBasicMaterial({ color: c.f });

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.85, 4.2, 7), bMat);
  body.rotation.x = Math.PI / 2;
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.35, 4), fMat);
  fin.position.set(0, 0.85, -0.2);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.5, 16),
    new THREE.MeshBasicMaterial({ color: c.f, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  g.add(body, fin, ring);
  return g;
}

export class DragonBossManager {
  constructor(scene, effects) {
    this.scene = scene;
    this.effects = effects;
    this.dragon = buildDragonMesh();
    this.dragon.root.visible = false;
    this.arena = buildArena();
    this.arenaReturn = null;
    scene.add(this.arena, this.dragon.root);

    // Phase-2 Reverse-Fishing glowing tether line (from Dragon mouth down to player's surfboard!)
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.tetherMat = new THREE.LineBasicMaterial({ color: 0xffd24c, linewidth: 2 });
    this.tetherLine = new THREE.Line(lineGeo, this.tetherMat);
    this.tetherLine.visible = false;
    this.tetherLine.frustumCulled = false;
    scene.add(this.tetherLine);

    // Open-ocean boss state
    this.hp = DRAGON_MAX_HP;
    this.ramCd = 0;
    this.flashT = 0;
    this.orbitT = 0;

    // Final Stage state: "none" | "phase1_reel" | "phase2_escape"
    this.finalMode = "none";
    this.escapeTimer = DRAGON_ESCAPE_DURATION;
    this.summonCd = 0;
    this.summonedFish = [];
    this.summonGroup = new THREE.Group();
    scene.add(this.summonGroup);
  }

  enterArena(shipX, shipZ) {
    const dx = shipX - DRAGON_WORLD_POS.x;
    const dz = shipZ - DRAGON_WORLD_POS.z;
    const length = Math.hypot(dx, dz);
    const dirX = length > 0 ? dx / length : 0;
    const dirZ = length > 0 ? dz / length : 1;
    const exitDistance = DRAGON_GATE_RADIUS + 65;
    const x = DRAGON_WORLD_POS.x + dirX * exitDistance;
    const z = DRAGON_WORLD_POS.z + dirZ * exitDistance;
    this.arenaReturn = { x, z, distance: Math.hypot(x, z), heading: Math.atan2(dirX, -dirZ) };
    this.hp = DRAGON_MAX_HP;
    this.ramCd = 0;
    this.flashT = 0;
    this.orbitT = 0;
    this.dragon.root.position.set(0, 0, 0);
    this.dragon.root.visible = true;
    this.arena.visible = true;
    return this.arenaReturn;
  }

  leaveArena() {
    const arrival = this.arenaReturn;
    this.arenaReturn = null;
    this.arena.visible = false;
    if (this.finalMode === "none") this.dragon.root.visible = false;
    return arrival;
  }

  get arenaDragonPos() {
    return this.dragon.root.position;
  }

  /** Switches dragon appearance between normal abyssal scales and Phase-2 molten-crimson/gold Transformed form! */
  setTransformed(on) {
    this.dragon.scaleMat.color.setHex(on ? 0x5c0c18 : 0x1e1429);
    this.dragon.skullMat.color.setHex(on ? 0x5c0c18 : 0x1e1429);
    this.dragon.spikeMat.color.setHex(on ? 0xffd84d : 0xff4252);
    this.dragon.spikeMat.emissive.setHex(on ? 0xff8800 : 0xd91c34);
    this.dragon.auraMat.color.setHex(on ? 0xffc83b : 0xff3b52);
    this.dragon.root.scale.setScalar(on ? 1.55 : 1.0);
  }

  clearSummonedFish() {
    for (const f of this.summonedFish) this.summonGroup.remove(f.mesh);
    this.summonedFish = [];
  }

  /** Starts Final Boss Phase 1 (Solo Ultra-Long Fishing against the Dragon right outside starter island). */
  startFinalPhase1(anchorX, anchorZ) {
    this.finalMode = "phase1_reel";
    this.setTransformed(false);
    this.tetherLine.visible = false;
    this.clearSummonedFish();
    this.dragon.root.visible = true;
    this.dragon.root.position.set(anchorX, 0, anchorZ - 26);
  }

  /** Starts Final Boss Phase 2 (Transformation — Dragon fishes YOU on max-tier waves while summoning fish!). */
  startFinalPhase2(playerX, playerZ) {
    this.finalMode = "phase2_escape";
    this.setTransformed(true);
    this.escapeTimer = DRAGON_ESCAPE_DURATION;
    this.summonCd = 1.0;
    this.clearSummonedFish();
    this.dragon.root.visible = true;
    this.dragon.root.position.set(playerX, 14, playerZ + 42);
    this.tetherLine.visible = true;
  }

  stopFinalStage() {
    this.finalMode = "none";
    this.setTransformed(false);
    this.tetherLine.visible = false;
    this.dragon.root.visible = false;
    this.clearSummonedFish();
  }

  /** Updates combat using coordinates local to the arena. */
  updateArena(dt, shipX, shipZ, shipSpeed, shipStage, waveTime, waveScale) {
    this.orbitT += dt * 0.32;
    if (this.ramCd > 0) this.ramCd = Math.max(0, this.ramCd - dt);
    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);

    const dxCenter = Math.sin(this.orbitT) * 24;
    const dzCenter = Math.sin(this.orbitT * 0.85) * 18;
    const wy = sampleWaveHeight(dxCenter, dzCenter, waveTime, waveScale);
    this.dragon.root.position.set(dxCenter, wy, dzCenter);
    // Face player
    const toPX = shipX - dxCenter;
    const toPZ = shipZ - dzCenter;
    const dist = Math.hypot(toPX, toPZ);
    this.dragon.root.rotation.y = Math.atan2(toPX, toPZ);
    this._animateDragon(waveTime, this.flashT > 0);

    let rammed = false;
    let dmg = 0;
    let defeated = false;
    const hitR = 17.5 + shipStage * 2.2;
    if (dist <= hitR && this.ramCd <= 0 && shipSpeed > 6) {
      this.ramCd = 0.85;
      this.flashT = 0.25;
      dmg = Math.round(52 + shipStage * 28 + shipSpeed * 0.55);
      this.hp = Math.max(0, this.hp - dmg);
      rammed = true;
      this.effects?.splash(new THREE.Vector3(dxCenter, wy + 1.5, dzCenter), 2.2);
      if (this.hp <= 0) {
        defeated = true;
        this.dragon.root.visible = false;
      }
    }

    return { rammed, dmg, defeated, hp: this.hp, maxHp: DRAGON_MAX_HP };
  }

  /** Animates dragon in Final Stage Phase 1 (during ultra-long solo reel fight). */
  updateFinalPhase1(dt, fishPoint, waveTime) {
    if (this.finalMode !== "phase1_reel") return;
    this.dragon.root.visible = true;
    const wy = sampleWaveHeight(fishPoint.x, fishPoint.z, waveTime, 1.4);
    this.dragon.root.position.set(fishPoint.x, wy - 1.2, fishPoint.z);
    this.dragon.root.rotation.y = Math.sin(waveTime * 2.2) * 0.45;
    this._animateDragon(waveTime * 1.45, false);
  }

  /**
   * Updates Final Stage Phase 2 (Dragon Transformed & Fishing YOU on max-tier waves!).
   * Returns { timeLeft, hitFish, survived, pullX, pullZ }
   */
  updateFinalPhase2(dt, shipX, shipZ, waveTime, waveScale) {
    if (this.finalMode !== "phase2_escape") return null;

    this.escapeTimer = Math.max(0, this.escapeTimer - dt);
    // Transformed giant Dragon looms high behind/beside the player, tugging the golden-crimson fishing line!
    const loomX = shipX + Math.sin(waveTime * 0.6) * 18;
    const loomZ = shipZ + 38;
    const loomY = 14.5 + Math.sin(waveTime * 1.7) * 2.4;
    this.dragon.root.position.set(loomX, loomY, loomZ);
    this.dragon.root.rotation.y = Math.atan2(shipX - loomX, shipZ - loomZ);
    this._animateDragon(waveTime * 1.85, false);

    // Update glowing reverse-fishing line from Dragon's jaws down to the player's surfboard!
    const posAttr = this.tetherLine.geometry.attributes.position;
    posAttr.setXYZ(0, loomX, loomY + 6.5, loomZ - 9);
    const pWy = sampleWaveHeight(shipX, shipZ, waveTime, waveScale);
    posAttr.setXYZ(1, shipX, pWy + 0.9, shipZ);
    posAttr.needsUpdate = true;

    // Gentle fishing pull back toward the Dragon — forces player to keep wave-pumping & surfing fast!
    const toDX = loomX - shipX;
    const toDZ = loomZ - shipZ;
    const dLen = Math.hypot(toDX, toDZ) || 1;
    const pullStrength = 4.2 + Math.sin(waveTime * 2.6) * 2.4;
    const pullX = (toDX / dLen) * pullStrength;
    const pullZ = (toDZ / dLen) * pullStrength;

    // Summon waves of diverse sea fish/monsters converging from ahead & sides!
    this.summonCd -= dt;
    const maxFish = 14;
    if (this.summonCd <= 0 && this.summonedFish.length < maxFish) {
      this.summonCd = randRange(0.55, 0.95);
      const kinds = ["shark", "eel", "marlin", "crimson"];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const mesh = buildSummonedFishMesh(kind);
      // Spawn ahead or to the flanks of the escaping player
      const spawnAng = randRange(-Math.PI * 0.85, Math.PI * 0.85);
      const dist = randRange(34, 56);
      const fx = shipX + Math.sin(spawnAng) * dist;
      const fz = shipZ - Math.cos(spawnAng) * dist;
      const spd = randRange(15, 25);
      const aimX = shipX + randRange(-8, 8) - fx;
      const aimZ = shipZ + randRange(-8, 8) - fz;
      const al = Math.hypot(aimX, aimZ) || 1;
      mesh.position.set(fx, 0, fz);
      this.summonGroup.add(mesh);
      this.summonedFish.push({
        mesh,
        kind,
        vx: (aimX / al) * spd,
        vz: (aimZ / al) * spd,
        life: 6.5,
      });
    }

    let hitFish = false;
    for (let i = this.summonedFish.length - 1; i >= 0; i--) {
      const f = this.summonedFish[i];
      f.life -= dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.z += f.vz * dt;
      const wy = sampleWaveHeight(f.mesh.position.x, f.mesh.position.z, waveTime, waveScale);
      f.mesh.position.y = wy + 0.15 + Math.sin(waveTime * 8 + i) * 0.3;
      f.mesh.rotation.y = Math.atan2(f.vx, f.vz);

      const d2 = (f.mesh.position.x - shipX) ** 2 + (f.mesh.position.z - shipZ) ** 2;
      if (d2 <= 3.1 * 3.1) {
        hitFish = true;
      }
      if (f.life <= 0 || d2 > 95 * 95) {
        this.summonGroup.remove(f.mesh);
        this.summonedFish.splice(i, 1);
      }
    }

    return {
      timeLeft: this.escapeTimer,
      hitFish,
      survived: this.escapeTimer <= 0 && !hitFish,
      pullX,
      pullZ,
    };
  }

  _animateDragon(t, flash) {
    this.dragon.headGrp.position.y = 7.5 + Math.sin(t * 2.4) * 1.1;
    this.dragon.headGrp.rotation.x = Math.sin(t * 1.9) * 0.14;
    this.dragon.segments.forEach((seg, idx) => {
      seg.position.x = Math.sin(t * 2.8 - idx * 0.65) * (1.2 + idx * 0.28);
      seg.position.y = 5.2 - (idx / 7) * 3.5 + Math.cos(t * 2.4 - idx * 0.5) * 0.85;
    });
    for (const w of this.dragon.wings) {
      w.pivot.rotation.z = w.side * Math.sin(t * 3.1) * 0.36;
    }
    this.dragon.aura.scale.setScalar(1 + Math.sin(t * 3.5) * 0.08);
    this.dragon.scaleMat.emissive.setHex(flash ? 0xffffff : 0x000000);
    this.dragon.scaleMat.emissiveIntensity = flash ? 0.6 : 0;
    this.dragon.skullMat.emissive.setHex(flash ? 0xffffff : 0x000000);
    this.dragon.skullMat.emissiveIntensity = flash ? 0.6 : 0;
  }
}
