// 1:1 Starry Pilgrimage V2 Sculpted Red-Robed Pilgrim Character Rig
// High-subdivision sculpted crimson robe with painted double golden embroidery trim,
// continuous draped shoulder mantle, naturally curved wide-brim pointed hat,
// trailing crimson scarf, and ornate golden-spiral wooden staff with glowing 8-pointed star & live warm light.

import * as THREE from "three";
import { getOilBrushTexture } from "./painterlyStyle.js";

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
  g.addColorStop(0.0, "rgba(255, 252, 224, 1.0)");
  g.addColorStop(0.24, "rgba(255, 218, 108, 0.82)");
  g.addColorStop(0.55, "rgba(255, 162, 42, 0.26)");
  g.addColorStop(1.0, "rgba(255, 120, 16, 0.0)");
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
    roughness: 0.80,
    metalness: 0.05,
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
          float goldLine = 0.0;
          ${hasHem ? `
            goldLine = max(goldLine, 1.0 - smoothstep(0.008, 0.022, abs(vPilUv.y - 0.045)));
            goldLine = max(goldLine, (1.0 - smoothstep(0.004, 0.011, abs(vPilUv.y - 0.085))) * 0.72);
          ` : ""}
          ${hasWaist ? `
            goldLine = max(goldLine, (1.0 - smoothstep(0.010, 0.022, abs(vPilUv.y - 0.58))) * 0.92);
          ` : ""}
          if (goldLine > 0.01) {
            gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.95, 0.72, 0.22), goldLine * 0.88);
          }
          vec3 pV = normalize(cameraPosition - vPilWPos);
          float pRim = pow(1.0 - max(0.0, dot(normalize(vPilWNrm), pV)), 2.2);
          gl_FragColor.rgb += vec3(1.0, 0.68, 0.24) * pRim * ${isHat ? "0.22" : "0.46"};
          ${isHat ? "gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(0.76, 0.16, 0.13));" : ""}
          #include <dithering_fragment>
        `);
    }
  };
  mat.customProgramCacheKey = () => `pilgrim_fabric_${trimFlags}`;
  _fabricMatCache.set(key, mat);
  return mat;
}

let _sharedGoldMat = null;
let _sharedBootMat = null;
let _sharedWoodMat = null;
function getSharedAccents() {
  if (!_sharedGoldMat) {
    _sharedGoldMat = new THREE.MeshStandardMaterial({
      color: 0xf5c856,
      emissive: 0x8a5810,
      emissiveIntensity: 0.65,
      roughness: 0.30,
      metalness: 0.78,
    });
    _sharedBootMat = new THREE.MeshStandardMaterial({ color: 0x1b1216, roughness: 0.85 });
    _sharedWoodMat = new THREE.MeshStandardMaterial({ map: getOilBrushTexture("wood", [1, 3]), color: 0x7c5332, roughness: 0.84 });
  }
  return { goldMat: _sharedGoldMat, bootMat: _sharedBootMat, woodMat: _sharedWoodMat };
}

/**
 * Builds our sculpted Van Gogh Red-Robed Pilgrim rig with compatible animation bones
 * for PlayerController AND island NPCs.
 */
export function buildPilgrimRig(opts = {}) {
  const isPlayer = opts.isPlayer !== false;
  const robeTint = opts.robeTint ?? 0xb81a1d;
  const mantleTint = opts.mantleTint ?? 0x9a1317;
  const hatTint = opts.hatTint ?? 0x961519;
  const scale = opts.scale ?? 0.84;

  const { goldMat, bootMat, woodMat } = getSharedAccents();
  const robeMat = getPilgrimFabricMat(robeTint, 3);    // hem + waist gold trim
  const mantleMat = getPilgrimFabricMat(mantleTint, 1); // hem gold trim
  const hatMat = getPilgrimFabricMat(hatTint, 4);       // hat velvet clamp
  const scarfMat = getPilgrimFabricMat(mantleTint, 0);

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const torso = new THREE.Group();
  root.add(torso);

  // 1. High-subdivision sculpted flowing crimson robe with cinched waist & vertical folds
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

  // 2. Sculpted Flowing Layered Shoulder Mantle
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

  // 3. Shadowed Journey-style Head + Luminous Golden Eyes + Curved Pointed Hat
  const head = new THREE.Group();
  head.position.set(0, 2.04, 0);
  torso.add(head);

  const headSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0x0e101c, roughness: 0.92 })
  );
  head.add(headSphere);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe89e });
  for (const sx of [-0.048, 0.048]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), eyeMat);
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

  // 5. Ornate Wooden Staff + Golden Helical Spiral + Faceted 8-Pointed Star + Live Warm PointLight (Player)
  let starHolder = null;
  if (isPlayer) {
    const staffGroup = new THREE.Group();
    staffGroup.position.set(0.06, -0.54, -0.14);
    staffGroup.rotation.x = 0.32;
    rightArm.add(staffGroup);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 2.38, 8), woodMat);
    shaft.position.y = 0.24;
    staffGroup.add(shaft);

    const spiralPts = [];
    for (let i = 0; i <= 36; i++) {
      const t = i / 36;
      const a = t * Math.PI * 6.0;
      const r = 0.044 + Math.sin(t * Math.PI) * 0.022;
      spiralPts.push(new THREE.Vector3(Math.cos(a) * r, 0.52 + t * 0.88, Math.sin(a) * r));
    }
    staffGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiralPts), 36, 0.0085, 6, false), goldMat));

    starHolder = new THREE.Group();
    starHolder.position.set(0.008, 1.62, 0);
    staffGroup.add(starHolder);

    starHolder.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.012, 8, 28), goldMat));
    const starCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff3b8 });
    const spikeGeo = new THREE.OctahedronGeometry(1.0, 0);
    for (let k = 0; k < 4; k++) {
      const spike = new THREE.Mesh(spikeGeo, starCoreMat);
      spike.scale.set(0.042, k % 2 === 0 ? 0.22 : 0.16, 0.042);
      spike.rotation.z = (k * Math.PI) / 4;
      starHolder.add(spike);
    }

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getGlowSpriteTex(),
      color: 0xffd269,
      transparent: true,
      opacity: 0.90,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    halo.scale.set(1.55, 1.55, 1.0);
    starHolder.add(halo);

    // Live warm staff light illuminating surrounding grass sea & stones!
    const staffLight = new THREE.PointLight(0xffbe55, 2.4, 18, 1.5);
    staffLight.position.set(0.15, 0.05, -0.35);
    starHolder.add(staffLight);
  }

  const tail = new THREE.Group();
  torso.add(tail);

  return { root, torso, head, capPivot, leftArm, rightArm, leftLeg, rightLeg, tail, ears: [], starHolder };
}
