// 《疯狂捉英鱼 / Crazy EngFish》— Breath of the Wild Style GPU Rolling Wind Grass Sea
// Features:
// 1. 4,200 curved 5-blade grass tufts (21,000 grass blades) in ONE InstancedMesh draw call!
// 2. Seamless ground-color root blending -> sunlit golden-lime blade tips (zero harsh turf seam!)
// 3. Synchronized rolling diagonal wind gusts painting moving sunlit waves across the meadow!
// 4. Real-time player foot-parting displacement (grass bends radially around the walking player!)
// 5. Wind-Waker floating breeze petals & wind-streak motes drifting across the island!
// Zero DOM / Canvas dependency (100% Web & WeChat compatible).

import * as THREE from "three";
import { STYLIZED_TIME } from "../world/stylizedMaterials.js";

/** Shared player world-space position uniform updated every frame in main.js. */
export const ZELDA_PLAYER_POS = { value: new THREE.Vector3(0, 2.8, -54) };
export const ZELDA_DAY_FACTOR = { value: 1.0 };

function createMeadowTuftGeometry() {
  // 5 graceful curved multi-segment blades arranged in a lush radial tuft.
  // UV.y = 0 at root -> 1 at tip for wind bending & root-to-tip Hyrule color gradient.
  const positions = [];
  const uvs = [];
  const normals = [];
  const indices = [];

  const specs = [
    { ox: 0.00, oz: 0.00, ang: 0.15, w: 0.13, h: 0.72, bend: 0.20 },
    { ox: -0.17, oz: 0.11, ang: 1.42, w: 0.12, h: 0.62, bend: 0.18 },
    { ox: 0.16, oz: -0.09, ang: 2.65, w: 0.12, h: 0.65, bend: 0.22 },
    { ox: -0.07, oz: -0.16, ang: 3.92, w: 0.11, h: 0.56, bend: 0.17 },
    { ox: 0.14, oz: 0.15, ang: 5.18, w: 0.11, h: 0.54, bend: 0.19 },
  ];

  let vBase = 0;
  for (const s of specs) {
    const ca = Math.cos(s.ang);
    const sa = Math.sin(s.ang);
    // Perpendicular across blade width = (ca, sa), lean forward = (-sa, ca)
    const lx = -sa;
    const lz = ca;

    const addRow = (t, widthScale) => {
      const y = s.h * t;
      const curve = t * t * s.bend;
      const hw = s.w * 0.5 * widthScale;
      const cx = s.ox + lx * curve;
      const cz = s.oz + lz * curve;
      positions.push(
        cx - ca * hw, y, cz - sa * hw,
        cx + ca * hw, y, cz + sa * hw
      );
      uvs.push(0, t, 1, t);
      // Upward-biased smooth normal (essential BotW trick: grass receives uniform soft sky lighting!)
      normals.push(0, 0.94, 0.34, 0, 0.94, 0.34);
    };

    addRow(0.0, 1.0);
    addRow(0.42, 0.78);
    addRow(0.76, 0.44);
    // Pointed blade tip
    const tx = s.ox + lx * s.bend;
    const tz = s.oz + lz * s.bend;
    positions.push(tx, s.h, tz);
    uvs.push(0.5, 1.0);
    normals.push(0, 1.0, 0.0);

    // 2 quads + 1 tip triangle = 5 triangles per blade
    indices.push(
      vBase + 0, vBase + 1, vBase + 3,
      vBase + 0, vBase + 3, vBase + 2,
      vBase + 2, vBase + 3, vBase + 5,
      vBase + 2, vBase + 5, vBase + 4,
      vBase + 4, vBase + 5, vBase + 6
    );
    vBase += 7;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

const GRASS_VERT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPlayerPos;
  uniform float uDayFactor;

  varying float vTip;
  varying float vGust;
  varying float vPatch;
  varying float vFogDepth;
  varying vec3 vInstTint;

  void main() {
    vTip = uv.y;
    #ifdef USE_INSTANCING_COLOR
      vInstTint = instanceColor;
    #else
      vInstTint = vec3(1.0);
    #endif

    // Instance root world position
    vec4 rootWorld = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec4 localPos = vec4(position, 1.0);

    // Rolling Breath-of-the-Wild diagonal wind wave field
    float wavePhase = dot(rootWorld.xz, vec2(0.145, 0.105)) - uTime * 2.15;
    float gustBig = sin(wavePhase) * 0.5 + 0.5;
    float gustFine = sin(dot(rootWorld.xz, vec2(-0.32, 0.24)) - uTime * 3.4) * 0.5 + 0.5;
    float gust = gustBig * 0.72 + gustFine * 0.28;
    vGust = gust;
    vPatch = sin(rootWorld.x * 0.13 + 0.7) * cos(rootWorld.z * 0.13 - 0.5) * 0.5 + 0.5;

    // Bend tips smoothly along wind direction
    float bendAmt = vTip * vTip;
    vec2 windDir = normalize(vec2(0.82, 0.57));
    float sway = (0.14 + gust * 0.42) * bendAmt;

    vec4 worldPos = modelMatrix * instanceMatrix * localPos;
    worldPos.xz += windDir * sway;
    worldPos.y -= sway * 0.24 * vTip;

    // Real-time player foot-parting interaction (radially pushes grass blades aside!)
    vec2 toBlade = worldPos.xz - uPlayerPos.xz;
    float distP = length(toBlade);
    float dyP = abs(rootWorld.y - uPlayerPos.y);
    if (distP < 1.65 && dyP < 1.8) {
      float push = (1.0 - smoothstep(0.18, 1.65, distP)) * bendAmt;
      vec2 pushDir = distP > 0.01 ? toBlade / distP : vec2(1.0, 0.0);
      worldPos.xz += pushDir * push * 0.72;
      worldPos.y -= push * 0.44;
    }

    vec4 mvPos = viewMatrix * worldPos;
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GRASS_FRAG = /* glsl */ `
  uniform vec3 uRootColor;
  uniform vec3 uMidColor;
  uniform vec3 uTipColor;
  uniform vec3 uGustColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uDayFactor;

  varying float vTip;
  varying float vGust;
  varying float vPatch;
  varying float vFogDepth;
  varying vec3 vInstTint;

  void main() {
    // 1. Seamless root-to-tip Hyrule meadow gradient (root blends cleanly into turf!)
    vec3 col = mix(uRootColor, uMidColor, smoothstep(0.0, 0.55, vTip));
    col = mix(col, uTipColor, smoothstep(0.45, 1.0, vTip));

    // Subtle organic meadow warmth patches
    col *= mix(vec3(0.92, 0.96, 0.92), vec3(1.06, 1.05, 0.90), vPatch);
    col *= mix(vec3(0.88), vec3(1.12), vInstTint);

    // 2. Rolling sunlit wind-gust highlight bands sweeping across the grass sea!
    float gustSheen = smoothstep(0.42, 0.96, vGust) * smoothstep(0.28, 1.0, vTip);
    col = mix(col, uGustColor, gustSheen * 0.44 * uDayFactor);

    // 3. Soft day-to-night adaptation (luminous cool moonlit teal at night)
    vec3 nightCol = col * vec3(0.32, 0.44, 0.64);
    col = mix(nightCol, col, smoothstep(0.05, 0.95, uDayFactor));

    // 4. Aerial perspective fog matching SkySystem
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Builds the Breath-of-the-Wild GPU Rolling Grass Sea + Floating Wind Petals for Sunlight Island.
 * Respects all walkways, plaza, buildings & stairs so grass never clips through floors or stone steps.
 */
export function buildZeldaGrassSea(parent, sampleTerrainFn, { l2Y = 2.80 } = {}) {
  const group = new THREE.Group();
  group.name = "zelda_grass_sea";

  const grassGeo = createMeadowTuftGeometry();
  const grassMat = new THREE.ShaderMaterial({
    vertexShader: GRASS_VERT,
    fragmentShader: GRASS_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: STYLIZED_TIME,
      uPlayerPos: ZELDA_PLAYER_POS,
      uDayFactor: ZELDA_DAY_FACTOR,
      uRootColor: { value: new THREE.Color(0x56a344) },
      uMidColor: { value: new THREE.Color(0x74be4f) },
      uTipColor: { value: new THREE.Color(0xa6db5a) },
      uGustColor: { value: new THREE.Color(0xd5ef82) },
      uFogColor: { value: new THREE.Color(0xc2f1fc) },
      uFogDensity: { value: 0.0011 },
    },
  });

  // Excluded footprints: buildings, plaza stone ring, stairs & ramps
  function isClearForGrass(x, z, h) {
    if (!h || !h.valid || h.y < l2Y - 0.12) return false;
    if (h.surfaceType === "stairs" || h.surfaceType === "pier" || h.surfaceType === "ramp" || h.surfaceType === "trail") return false;
    // Central stone plaza around Fish Fountain (x=0, z=13.5)
    if (Math.hypot(x, z - 13.5) < 8.4) return false;
    // Main front avenue & rear staircase corridor
    if (Math.abs(x) < 3.6 && z > 19.5 && z < 32.5) return false;
    if (Math.abs(x) < 3.3 && z > -6.0 && z < 7.0) return false;
    // Side paths to Teahouse & Workshop
    if (Math.abs(z - 15.8) < 2.2 && Math.abs(x) < 15.5) return false;
    // Teahouse interior & porch (x=-14.6, z=12.8)
    if (Math.hypot(x + 14.6, z - 12.8) < 7.8) return false;
    // Workshop interior (x=14.6, z=12.8)
    if (Math.hypot(x - 14.6, z - 12.8) < 7.4) return false;
    // Lighthouse tower base (-11.8, -14.8) & Summit Pavilion (12.2, -14.8)
    if (Math.hypot(x + 11.8, z + 14.8) < 3.6) return false;
    if (Math.hypot(x - 12.2, z + 14.8) < 3.8) return false;
    // Windmill tower footprint (-24.8, 1.5)
    if (Math.hypot(x + 24.8, z - 1.5) < 3.2) return false;
    return true;
  }

  // Deterministic golden-angle phyllotaxis covering the ENTIRE L2 village meadow + L3 lighthouse/pavilion summits!
  const transforms = [];
  const tints = [];
  const flowerSpots = [];
  const totalCandidates = 10200;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const grassTints = [0xe8f5e0, 0xf6ffdb, 0xdcf2da, 0xffffff, 0xf0ffd2];

  for (let i = 0; i < totalCandidates; i++) {
    const a = i * 2.39996323;
    const r = 3.2 + Math.sqrt((i + 0.5) / totalCandidates) * 29.2;
    const x = Math.cos(a) * r + Math.sin(i * 1.7) * 0.22;
    const z = Math.sin(a) * r + 1.5 + Math.cos(i * 2.1) * 0.22;
    const h = sampleTerrainFn(x, z);
    if (!isClearForGrass(x, z, h)) continue;

    // Lush varied height (shorter neat trim near cobblestone paths, tall swaying BotW meadow in open fields)
    const distPlaza = Math.hypot(x, z - 13.5);
    const scBase = distPlaza < 10.6 ? 0.76 : 0.90 + ((i * 19) % 10) * 0.055;
    const sy = scBase * (0.82 + ((i * 7) % 11) * 0.044);

    dummy.position.set(x, h.y - 0.05, z);
    dummy.rotation.set(0, (i * 1.618) % (Math.PI * 2), 0);
    dummy.scale.set(scBase, sy, scBase);
    dummy.updateMatrix();
    transforms.push(dummy.matrix.clone());
    tints.push(grassTints[i % grassTints.length]);

    // Natural wildflower clusters scattered across all grassy terraces
    if (i % 18 === 0 && flowerSpots.length < 480) {
      flowerSpots.push({ x, y: h.y + 0.36 * sy, z, kind: i % 4, rot: a });
    }
  }

  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, transforms.length);
  grassInst.name = "zelda_meadow_grass_instanced";
  grassInst.frustumCulled = false;
  grassInst.castShadow = false;
  grassInst.receiveShadow = false;
  for (let i = 0; i < transforms.length; i++) {
    grassInst.setMatrixAt(i, transforms[i]);
    col.setHex(tints[i]);
    grassInst.setColorAt(i, col);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);

  // Delicate luminous Hyrule wildflowers swaying gently in the meadow
  if (flowerSpots.length > 0) {
    const petalGeo = new THREE.CircleGeometry(0.15, 6);
    petalGeo.rotateX(-Math.PI / 2);
    const flowerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const flInst = new THREE.InstancedMesh(petalGeo, flowerMat, flowerSpots.length);
    flInst.name = "zelda_meadow_wildflowers";
    const flPalette = [0xfffef5, 0xffe46b, 0xff9eb0, 0x9ceeff];
    for (let i = 0; i < flowerSpots.length; i++) {
      const f = flowerSpots[i];
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(Math.sin(f.rot) * 0.25, f.rot, Math.cos(f.rot) * 0.25);
      const s = 0.75 + (i % 4) * 0.22;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      flInst.setMatrixAt(i, dummy.matrix);
      col.setHex(flPalette[f.kind]);
      flInst.setColorAt(i, col);
    }
    flInst.instanceMatrix.needsUpdate = true;
    if (flInst.instanceColor) flInst.instanceColor.needsUpdate = true;
    group.add(flInst);
  }

  // Wind-Waker / BotW drifting sunlit white breeze petals & dandelion seeds across the island!
  const petalCount = 120;
  const pPos = new Float32Array(petalCount * 3);
  const pPhase = new Float32Array(petalCount);
  for (let i = 0; i < petalCount; i++) {
    const a = i * 2.39996;
    const r = 3.0 + Math.sqrt((i + 0.5) / petalCount) * 32.0;
    pPos[i * 3] = Math.cos(a) * r;
    pPos[i * 3 + 1] = l2Y + 1.0 + ((i * 29) % 100) / 100 * 9.5;
    pPos[i * 3 + 2] = Math.sin(a) * r + 8.0;
    pPhase[i] = (i * 0.618034) % 1.0;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute("aPhase", new THREE.BufferAttribute(pPhase, 1));
  const pMat = new THREE.ShaderMaterial({
    uniforms: { uTime: STYLIZED_TIME, uDayFactor: ZELDA_DAY_FACTOR },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        float ph = aPhase * 6.28318;
        float drift = mod(uTime * 1.45 + aPhase * 42.0, 42.0) - 21.0;
        vec3 p = position;
        p.x += drift * 0.85 + sin(uTime * 0.9 + ph) * 1.1;
        p.z += drift * 0.52 + cos(uTime * 0.8 + ph) * 0.9;
        p.y += sin(uTime * 1.2 + ph * 1.7) * 0.75;
        float edgeFade = 1.0 - smoothstep(14.0, 21.0, abs(drift));
        vAlpha = edgeFade * (0.45 + 0.45 * sin(uTime * 2.1 + ph));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((3.6 + aPhase * 3.8) * (30.0 / max(2.5, -mv.z)), 2.0, 9.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDayFactor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c * vec2(1.0, 1.45));
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.08, d);
        vec3 col = mix(vec3(0.76, 0.94, 1.0), vec3(1.0, 0.99, 0.90), uDayFactor);
        gl_FragColor = vec4(col, soft * vAlpha * 0.72);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const petals = new THREE.Points(pGeo, pMat);
  petals.name = "zelda_breeze_petals";
  petals.frustumCulled = false;
  group.add(petals);

  group.userData.grassMat = grassMat;
  group.userData.grassCount = transforms.length;
  parent.add(group);
  return group;
}

/** Syncs grass fog & player position once per frame (zero allocations). */
export function updateZeldaGrassSea(grassGroup, scene, playerWorldPos, dayFactor = 1) {
  ZELDA_DAY_FACTOR.value = dayFactor;
  if (playerWorldPos) ZELDA_PLAYER_POS.value.copy(playerWorldPos);
  const mat = grassGroup?.userData?.grassMat;
  if (mat && scene?.fog) {
    mat.uniforms.uFogColor.value.copy(scene.fog.color);
    mat.uniforms.uFogDensity.value = scene.fog.density;
  }
}
