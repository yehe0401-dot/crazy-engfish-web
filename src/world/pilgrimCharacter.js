// VAN_GOGH_ART_REFINEMENT_V3 — Stage B: Sculpted Red-Robed Pilgrim Character Rig
// Controlled warm golden star staff glow (no blown-out head orb!), crisp readable brim & gold trim,
// CHARACTER_PALETTE (#A72D25 / #D0472D / #511C2D / #D5AB60) with lifted shadow folds (never pure black!).

import * as THREE from "three";
import { getOilBrushTexture } from "./painterlyStyle.js";

const CHARACTER_HEIGHT_H = 2.25;

export const CHARACTER_LIGHT_CONFIG = Object.freeze({
  emissionScale: 0.35,
  localLightIntensityScale: 0.45,
  localLightDistanceRatio: 2.5,
  localLightDecay: 2.0,
  bloomStrengthScale: 0.40,
  glowRadiusRatio: 0.30,
});

export const CHARACTER_PALETTE = Object.freeze({
  robeBase: "#A72D25",
  robeLit: "#D0472D",
  robeDark: "#511C2D",
  goldTrim: "#D5AB60",
});

export const ROBE_MATERIAL_CONFIG = Object.freeze({
  roughness: 0.88,
  metalness: 0.0,
  foldContrast: 0.18,
  brushVariation: 0.10,
});

let _glowSpriteTex = null;
function getGlowSpriteTex() {
  if (_glowSpriteTex) return _glowSpriteTex;
  if (typeof document === "undefined") {
    _glowSpriteTex = new THREE.DataTexture(new Uint8Array([255, 224, 120, 255]), 1, 1, THREE.RGBAFormat);
    _glowSpriteTex.needsUpdate = true;
    return _glowSpriteTex;
  }
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, "rgba(255, 238, 168, 0.92)");
  g.addColorStop(0.28, "rgba(245, 198, 86, 0.48)");
  g.addColorStop(0.62, "rgba(220, 148, 42, 0.12)");
  g.addColorStop(1.0, "rgba(200, 120, 24, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _glowSpriteTex = new THREE.CanvasTexture(c);
  _glowSpriteTex.colorSpace = THREE.SRGBColorSpace;
  return _glowSpriteTex;
}

const _fabricMatCache = new Map();
function getPilgrimFabricMat(tintHex, trimFlags = 0) {
  const key = `${tintHex}_${trimFlags}`;
  if (_fabricMatCache.has(key)) return _fabricMatCache.get(key);

  const hasHem = (trimFlags & 1) !== 0;
  const hasWaist = (trimFlags & 2) !== 0;
  const isHat = (trimFlags & 4) !== 0;

  const mat = new THREE.MeshStandardMaterial({
    map: getOilBrushTexture("fabric", [2, 2]),
    color: tintHex,
    emissive: new THREE.Color(CHARACTER_PALETTE.robeDark),
    emissiveIntensity: 0.34, // Lifts backlit shadow side so crimson robe NEVER crushes to pure black!
    roughness: ROBE_MATERIAL_CONFIG.roughness,
    metalness: ROBE_MATERIAL_CONFIG.metalness,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = function (shader) {
    if (!shader.vertexShader.includes("vPilWPos")) {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `
          #include <common>
          varying vec3 vPilWPos;
          varying vec3 vPilWNrm;
          varying vec2 vPilUv;
        `)
        .replace("#include <worldpos_vertex>", `
          #include <worldpos_vertex>
          vPilWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vPilWNrm = normalize(mat3(modelMatrix) * objectNormal);
          vPilUv = uv;
        `);
    }
    if (!shader.fragmentShader.includes("vPilUv")) {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `
          #include <common>
          varying vec3 vPilWPos;
          varying vec3 vPilWNrm;
          varying vec2 vPilUv;
        `)
        .replace("#include <dithering_fragment>", `
          // Vertical fold contrast (0.18) + subtle longitudinal brush variation (0.10)
          float fold = sin(vPilUv.x * 31.4159) * 0.18 + sin(vPilUv.y * 12.0 + vPilUv.x * 6.0) * 0.05;
          gl_FragColor.rgb *= (1.0 + fold);

          float goldLine = 0.0;
          ${hasHem ? `
            goldLine = max(goldLine, 1.0 - smoothstep(0.008, 0.022, abs(vPilUv.y - 0.045)));
            goldLine = max(goldLine, (1.0 - smoothstep(0.004, 0.011, abs(vPilUv.y - 0.085))) * 0.72);
          ` : ""}
          ${hasWaist ? `
            goldLine = max(goldLine, (1.0 - smoothstep(0.010, 0.022, abs(vPilUv.y - 0.58))) * 0.92);
          ` : ""}
          if (goldLine > 0.01) {
            gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.68, 0.44, 0.12), goldLine * 0.92);
          }

          vec3 pV = normalize(cameraPosition - vPilWPos);
          float pRim = pow(1.0 - max(0.0, dot(normalize(vPilWNrm), pV)), 2.3);
          gl_FragColor.rgb += vec3(0.82, 0.45, 0.18) * pRim * ${isHat ? "0.18" : "0.34"};
          #include <dithering_fragment>
        `);
    }
  };
  mat.customProgramCacheKey = () => `pilgrim_v3_fabric_${trimFlags}`;
  _fabricMatCache.set(key, mat);
  return mat;
}

let _sharedGoldMat = null;
let _sharedBootMat = null;
let _sharedWoodMat = null;
function getSharedAccents() {
  if (!_sharedGoldMat) {
    _sharedGoldMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(CHARACTER_PALETTE.goldTrim),
      emissive: new THREE.Color(0x52360a),
      emissiveIntensity: 0.35,
      roughness: 0.42,
      metalness: 0.45,
    });
    _sharedBootMat = new THREE.MeshStandardMaterial({ color: 0x261a24, roughness: 0.88 });
    _sharedWoodMat = new THREE.MeshStandardMaterial({ map: getOilBrushTexture("wood", [1, 3]), color: 0x704c30, roughness: 0.86 });
  }
  return { goldMat: _sharedGoldMat, bootMat: _sharedBootMat, woodMat: _sharedWoodMat };
}

export function buildPilgrimRig(opts = {}) {
  const isPlayer = opts.isPlayer !== false;
  const robeTint = opts.robeTint ?? CHARACTER_PALETTE.robeBase;
  const mantleTint = opts.mantleTint ?? CHARACTER_PALETTE.robeBase;
  const hatTint = opts.hatTint ?? CHARACTER_PALETTE.robeBase;
  const scale = opts.scale ?? 0.84;

  const { goldMat, bootMat, woodMat } = getSharedAccents();
  const robeMat = getPilgrimFabricMat(robeTint, 3);
  const mantleMat = getPilgrimFabricMat(mantleTint, 1);
  const hatMat = getPilgrimFabricMat(hatTint, 4);
  const scarfMat = getPilgrimFabricMat(mantleTint, 0);

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const torso = new THREE.Group();
  root.add(torso);

  // 1. Sculpted crimson robe
  const robeGeo = new THREE.CylinderGeometry(1, 1, 1.84, 36, 24, true);
  const rp = robeGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const vx = rp.getX(i), vy = rp.getY(i), vz = rp.getZ(i);
    const u = Math.max(0, Math.min(1, (vy + 0.92) / 1.84));
    const ang = Math.atan2(vz, vx);
    let rad;
    if (u < 0.58) {
      const omt = Math.max(0, 1.0 - u / 0.58);
      rad = 0.60 * Math.pow(omt, 1.28) + 0.215 * (1.0 - Math.pow(omt, 1.28));
    } else if (u < 0.88) {
      rad = 0.215 + 0.085 * Math.sin(((u - 0.58) / 0.30) * Math.PI * 0.85);
    } else {
      const t = (u - 0.88) / 0.12;
      rad = 0.27 * (1.0 - t) + 0.15 * t;
    }
    const pleatAmp = (1.0 - u) * 0.056 + 0.008;
    const pleats = Math.sin(ang * 10.0 + u * 1.4) * pleatAmp + Math.cos(ang * 5.0 - u * 0.8) * pleatAmp * 0.52;
    const backTrain = Math.max(0, Math.cos(ang - Math.PI / 2)) * (1.0 - u) * 0.16;
    const finalR = rad + pleats + backTrain;
    rp.setXYZ(i, Math.cos(ang) * finalR, vy + 1.04 + (1.0 - u) * Math.sin(ang * 7.0) * 0.02, Math.sin(ang) * finalR);
  }
  robeGeo.computeVertexNormals();
  const robeMesh = new THREE.Mesh(robeGeo, robeMat);
  robeMesh.castShadow = true;
  torso.add(robeMesh);

  // 2. Layered Shoulder Mantle
  const mantleGeo = new THREE.CylinderGeometry(0.17, 0.50, 0.56, 32, 12, true);
  const mp = mantleGeo.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    const vx = mp.getX(i), vy = mp.getY(i), vz = mp.getZ(i);
    const u = Math.max(0, Math.min(1, (vy + 0.28) / 0.56));
    const ang = Math.atan2(vz, vx);
    const bell = 1.0 + Math.pow(Math.max(0, 1.0 - u), 1.4) * 0.16;
    const drape = 1.0 + (1.0 - u) * 0.12 * Math.sin(ang * 9.0);
    const backDip = Math.max(0, Math.cos(ang - Math.PI / 2)) * (1.0 - u) * 0.08;
    mp.setXYZ(i, vx * bell * drape, vy + 1.66 - backDip + (1.0 - u) * Math.sin(ang * 6.0) * 0.025, vz * bell * drape);
  }
  mantleGeo.computeVertexNormals();
  const mantleMesh = new THREE.Mesh(mantleGeo, mantleMat);
  mantleMesh.castShadow = true;
  torso.add(mantleMesh);

  // Tapered trailing crimson scarf
  const scarfGeo = new THREE.PlaneGeometry(0.16, 1.45, 2, 16);
  const sp = scarfGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const row = Math.floor(i / 3);
    const u = row / 16;
    const taper = 1.0 - 0.72 * Math.pow(u, 1.4);
    const sx = ((i % 3) - 1) * 0.08 * taper;
    sp.setXYZ(i, sx + Math.sin(u * 3.8) * 0.14 * u, -u * 0.65, u * 0.78);
  }
  scarfGeo.computeVertexNormals();
  const scarfMesh = new THREE.Mesh(scarfGeo, scarfMat);
  scarfMesh.position.set(0.06, 1.84, 0.18);
  torso.add(scarfMesh);

  // 3. Head + Crisp Readable Wide-Brim Curved Pointed Hat
  const head = new THREE.Group();
  head.position.set(0, 2.04, 0);
  torso.add(head);

  head.add(new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e2030, roughness: 0.92 })
  ));

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf2d988 });
  for (const sx of [-0.048, 0.048]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), eyeMat);
    eye.position.set(sx, 0.01, -0.14);
    head.add(eye);
  }

  const capPivot = new THREE.Group();
  capPivot.position.set(0, 0.05, 0);
  head.add(capPivot);

  const brimGeo = new THREE.RingGeometry(0.14, 0.56, 36, 6);
  brimGeo.rotateX(-Math.PI / 2);
  const bp = brimGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const bx = bp.getX(i), bz = bp.getZ(i);
    const t = Math.max(0, (Math.hypot(bx, bz) - 0.14) / 0.42);
    const ang = Math.atan2(bz, bx);
    bp.setY(i, Math.sin(ang * 2.0 + 0.6) * 0.068 * t - t * t * 0.11 + Math.cos(ang * 3.0) * 0.022 * t);
  }
  brimGeo.computeVertexNormals();
  const brimMesh = new THREE.Mesh(brimGeo, hatMat);
  brimMesh.castShadow = true;
  capPivot.add(brimMesh);

  const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.011, 8, 28), goldMat);
  hatBand.rotation.x = Math.PI / 2;
  hatBand.position.y = 0.028;
  capPivot.add(hatBand);

  const crownCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.0, 0.0),
    new THREE.Vector3(-0.02, 0.25, 0.04),
    new THREE.Vector3(-0.09, 0.50, 0.16),
    new THREE.Vector3(-0.18, 0.64, 0.36),
    new THREE.Vector3(-0.24, 0.57, 0.54),
  ]);
  const crownSteps = 18, crownRadSegs = 20;
  const crownPos = [], crownUvs = [], crownIdx = [];
  const frames = crownCurve.computeFrenetFrames(crownSteps, false);
  for (let i = 0; i <= crownSteps; i++) {
    const u = i / crownSteps;
    const pt = crownCurve.getPoint(u);
    const N = frames.normals[i], B = frames.binormals[i];
    const rad = 0.185 * Math.pow(Math.max(0, 1.0 - u), 0.92);
    for (let j = 0; j <= crownRadSegs; j++) {
      const v = j / crownRadSegs;
      const a = v * Math.PI * 2;
      const fold = 1.0 + 0.055 * Math.sin(a * 5.0 + u * 6.0) * (1.0 - u);
      crownPos.push(
        pt.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * rad * fold,
        pt.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * rad * fold,
        pt.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * rad * fold
      );
      crownUvs.push(v * 2.0, u * 2.0);
    }
  }
  for (let i = 0; i < crownSteps; i++) {
    for (let j = 0; j < crownRadSegs; j++) {
      const a = i * (crownRadSegs + 1) + j;
      const b = a + crownRadSegs + 1;
      crownIdx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const crownGeo = new THREE.BufferGeometry();
  crownGeo.setAttribute("position", new THREE.Float32BufferAttribute(crownPos, 3));
  crownGeo.setAttribute("uv", new THREE.Float32BufferAttribute(crownUvs, 2));
  crownGeo.setIndex(crownIdx);
  crownGeo.computeVertexNormals();
  const crownMesh = new THREE.Mesh(crownGeo, hatMat);
  crownMesh.castShadow = true;
  capPivot.add(crownMesh);

  // 4. Sculpted Sleeves & Boots
  const makeArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.24, 1.54, 0.02);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.145, 0.56, 12), mantleMat);
    sleeve.position.y = -0.26;
    arm.add(sleeve);
    torso.add(arm);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  rightArm.rotation.x = -0.36;

  const makeBoot = (side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.14, 0.62, 0);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), bootMat);
    foot.scale.set(0.85, 0.65, 1.55);
    foot.position.set(0, -0.54, -0.045);
    leg.add(foot);
    root.add(leg);
    return leg;
  };
  const leftLeg = makeBoot(-1);
  const rightLeg = makeBoot(1);

  // 5. Controlled Warm Golden Star Staff (CHARACTER_LIGHT_CONFIG — crisp star core, soft halo, zero head blowout!)
  let starHolder = null;
  if (isPlayer) {
    const staffGroup = new THREE.Group();
    staffGroup.position.set(0.14, -0.54, -0.18); // Offset cleanly to right of hat brim so it never blocks the head!
    staffGroup.rotation.x = 0.28;
    rightArm.add(staffGroup);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, 2.32, 8), woodMat);
    shaft.position.y = 0.22;
    staffGroup.add(shaft);

    const spiralPts = [];
    for (let i = 0; i <= 36; i++) {
      const t = i / 36;
      const a = t * Math.PI * 6.0;
      const r = 0.042 + Math.sin(t * Math.PI) * 0.020;
      spiralPts.push(new THREE.Vector3(Math.cos(a) * r, 0.50 + t * 0.84, Math.sin(a) * r));
    }
    staffGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiralPts), 36, 0.008, 6, false), goldMat));

    starHolder = new THREE.Group();
    starHolder.position.set(0.008, 1.56, 0);
    staffGroup.add(starHolder);

    starHolder.add(new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.011, 8, 28), goldMat));
    // Warm golden core (NOT blinding white!)
    const starCoreMat = new THREE.MeshBasicMaterial({ color: 0xf5d472 });
    const spikeGeo = new THREE.OctahedronGeometry(1.0, 0);
    for (let k = 0; k < 4; k++) {
      const spike = new THREE.Mesh(spikeGeo, starCoreMat);
      spike.scale.set(0.034, k % 2 === 0 ? 0.18 : 0.13, 0.034);
      spike.rotation.z = (k * Math.PI) / 4;
      starHolder.add(spike);
    }

    const glowSize = CHARACTER_HEIGHT_H * CHARACTER_LIGHT_CONFIG.glowRadiusRatio;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getGlowSpriteTex(),
      color: 0xf2c85b,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    halo.scale.set(glowSize, glowSize, 1.0);
    starHolder.add(halo);

    // Controlled local warm light (intensity scaled 0.45, distance 2.5*H, decay 2.0)
    const staffLight = new THREE.PointLight(
      0xf5c056,
      1.05 * CHARACTER_LIGHT_CONFIG.localLightIntensityScale * 2.0,
      CHARACTER_HEIGHT_H * CHARACTER_LIGHT_CONFIG.localLightDistanceRatio,
      CHARACTER_LIGHT_CONFIG.localLightDecay
    );
    staffLight.position.set(0.20, 0.0, -0.30);
    starHolder.add(staffLight);
  }

  const tail = new THREE.Group();
  torso.add(tail);

  return { root, torso, head, capPivot, leftArm, rightArm, leftLeg, rightLeg, tail, ears: [], starHolder };
}
