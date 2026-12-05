// Bright Sunlit Oil-Painting Island Replacement for Sunlight Island (harbor_0)
// Directly replaces the legacy cartoon terrain/buildings with our continuous rolling heightfield,
// winding beveled flagstone path, two ancient carved stone arches, hilltop Sunlit Sanctuary Temple
// with glowing golden portal & rotating celestial rings, and coastal cliffs — in a bright sunlit Van Gogh palette!

import * as THREE from "three";
import { getOilBrushTexture, upgradeMaterialToPainterly } from "./painterlyStyle.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, octaves) {
  let v = 0, amp = 0.5, freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    v += amp * smoothNoise(x * freq, z * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return v;
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function getSunlitPathCenterX(z) {
  return Math.sin((z - 2.0) * 0.14) * 3.6 + Math.sin(z * 0.065) * 1.3 - 0.25;
}

export function getSunlitPathDist(x, z) {
  if (z < -20.0 || z > 25.5) {
    const cz = Math.max(-20.0, Math.min(25.5, z));
    return Math.hypot(x - getSunlitPathCenterX(cz), z - cz);
  }
  return Math.abs(x - getSunlitPathCenterX(z));
}

export function getSunlitIslandNormDist(x, z) {
  const ang = Math.atan2(z, x);
  const rMod =
    1.0 +
    0.10 * Math.sin(ang * 2.0 + 0.5) +
    0.08 * Math.cos(ang * 3.0 - 0.9) +
    0.05 * Math.sin(ang * 5.0 + 1.7) +
    0.03 * Math.cos(ang * 7.0 - 0.4);
  return Math.hypot(x / (38.0 * rMod), z / (32.0 * rMod));
}

/**
 * Continuous rolling 3D heightfield for the Bright Sunlit Oil-Painting Island (local island coords).
 * Shared identically by terrain mesh, flagstones, arches, hilltop temple, grass sea, cypresses & physics.
 */
export function getSunlitIslandHeight(x, z) {
  const nd = getSunlitIslandNormDist(x, z);
  const landMask = 1.0 - smoothstep(0.76, 1.03, nd);
  const cliffEdge = 1.0 - smoothstep(0.92, 1.08, nd);

  const n1 = fbm(x * 0.042 + 11.3, z * 0.042 - 7.1, 4);
  const n2 = fbm(x * 0.11 - 4.7, z * 0.11 + 9.2, 3);

  const northSlope = smoothstep(23.0, -21.0, z) * 5.5;
  const westHill = Math.exp(-((x + 18.0) * (x + 18.0) / 150.0 + (z - 1.5) * (z - 1.5) / 135.0)) * 4.3;
  const eastHill = Math.exp(-((x - 18.5) * (x - 18.5) / 145.0 + (z + 2.5) * (z + 2.5) / 140.0)) * 4.0;
  const swKnoll = Math.exp(-((x + 13.5) * (x + 13.5) / 95.0 + (z - 16.5) * (z - 16.5) / 85.0)) * 1.8;
  const seKnoll = Math.exp(-((x - 14.5) * (x - 14.5) / 95.0 + (z - 15.5) * (z - 15.5) / 80.0)) * 1.7;

  const tx = getSunlitPathCenterX(-19.5);
  const templeDist = Math.hypot(x - tx, z + 19.5);
  const templePlateau = Math.exp(-(templeDist * templeDist) / 76.0) * 3.0;

  let h = (1.55 + northSlope + westHill + eastHill + swKnoll + seKnoll + templePlateau + (n1 - 0.45) * 2.4 + (n2 - 0.5) * 0.5) * landMask;

  const crownBlend = 1.0 - smoothstep(4.2, 7.2, templeDist);
  h = h * (1.0 - crownBlend) + 9.35 * crownBlend;

  if (z > -18.5 && z < 25.0) {
    const pd = Math.abs(x - getSunlitPathCenterX(z));
    const pathFlat = 1.0 - smoothstep(1.3, 3.0, pd);
    if (pathFlat > 0.001) {
      const cx = getSunlitPathCenterX(z);
      const ndC = getSunlitIslandNormDist(cx, z);
      const lmC = 1.0 - smoothstep(0.76, 1.03, ndC);
      const n1C = fbm(cx * 0.042 + 11.3, z * 0.042 - 7.1, 4);
      const nsC = smoothstep(23.0, -21.0, z) * 5.5;
      const whC = Math.exp(-((cx + 18.0) * (cx + 18.0) / 150.0 + (z - 1.5) * (z - 1.5) / 135.0)) * 4.3;
      const ehC = Math.exp(-((cx - 18.5) * (cx - 18.5) / 145.0 + (z + 2.5) * (z + 2.5) / 140.0)) * 4.0;
      const tdC = Math.hypot(cx - tx, z + 19.5);
      const tpC = Math.exp(-(tdC * tdC) / 76.0) * 3.0;
      const centerH = (1.55 + nsC + whC + ehC + tpC + (n1C - 0.45) * 2.4) * lmC;
      h = h * (1.0 - pathFlat * 0.72) + centerH * (pathFlat * 0.72);
    }
  }

  if (nd > 0.90) h -= (1.0 - cliffEdge) * 2.8;
  return h;
}

function getSunlitNormal(x, z) {
  const eps = 0.25;
  return new THREE.Vector3(
    getSunlitIslandHeight(x - eps, z) - getSunlitIslandHeight(x + eps, z),
    2.0 * eps,
    getSunlitIslandHeight(x, z - eps) - getSunlitIslandHeight(x, z + eps)
  ).normalize();
}

export function buildSunlitOilIsland(parent) {
  const root = new THREE.Group();
  root.name = "sunlit_oil_island_v1";
  const colliders = [];

  // Shared bright sunlit Van Gogh oil-painting materials
  // Bright sunlit oil-painting materials (prevent dark backlit silhouette on front approach!)
  const groundMat = new THREE.MeshLambertMaterial({
    map: getOilBrushTexture("ground", [12, 10]),
    vertexColors: true,
    emissive: new THREE.Color(0x294d80),
    emissiveIntensity: 0.36,
  });
  upgradeMaterialToPainterly(groundMat, { kind: "ground", skipColorMap: true });

  const stoneMat = new THREE.MeshLambertMaterial({
    map: getOilBrushTexture("stone", [2, 2]),
    color: 0xeaf2fa,
    emissive: new THREE.Color(0x3a4d66),
    emissiveIntensity: 0.36,
  });
  upgradeMaterialToPainterly(stoneMat, { kind: "stone", skipColorMap: true });

  const darkStoneMat = new THREE.MeshLambertMaterial({
    map: getOilBrushTexture("stone", [2, 2]),
    color: 0xb0c6de,
    emissive: new THREE.Color(0x283952),
    emissiveIntensity: 0.32,
  });
  upgradeMaterialToPainterly(darkStoneMat, { kind: "stone", skipColorMap: true });

  const goldMat = new THREE.MeshBasicMaterial({ color: 0xffea8a, fog: false });

  // 1. Continuous 3D Rolling Heightfield Terrain Mesh (128x112 segments — crisp & fast!)
  const geom = new THREE.PlaneGeometry(92, 80, 128, 112);
  geom.rotateX(-Math.PI / 2);
  const pos = geom.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getSunlitIslandHeight(x, z);
    pos.setY(i, y);

    const nd = getSunlitIslandNormDist(x, z);
    const pd = getSunlitPathDist(x, z);
    const n = fbm(x * 0.09 + 3.1, z * 0.09 - 2.4, 3);

    if (y < 0.45) {
      // Warm sunlit coastal sand & wet shore
      col.setRGB(0.76, 0.72, 0.56);
    } else if (nd > 0.84) {
      // Sunlit slate-blue coastal rock slopes
      col.setRGB(0.36 + n * 0.14, 0.54 + n * 0.14, 0.68 + n * 0.12);
    } else {
      // L0 oil-painted silver-blue / cobalt-blue meadow base matching GRASS_PALETTE (eliminates bare dark gaps)
      const hillSun = smoothstep(2.5, 9.2, y);
      col.setRGB(
        0.24 + n * 0.18 + hillSun * 0.14,
        0.44 + n * 0.20 + hillSun * 0.14,
        0.68 + n * 0.18 + hillSun * 0.10
      );
    }

    const pathFactor = 1.0 - smoothstep(0.9, 2.2, pd);
    if (z > -20.0 && z < 25.0 && pathFactor > 0) {
      col.lerp(new THREE.Color(0.84, 0.80, 0.68), pathFactor * 0.72);
    }

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(geom, groundMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // 2. Winding Beveled Flagstone Path (68 organic stone slabs hugging the terrain)
  const rng = mulberry32(4201);
  const slabCount = 68;
  for (let i = 0; i < slabCount; i++) {
    const t = i / (slabCount - 1);
    const z = 24.5 - t * 42.5;
    const cx = getSunlitPathCenterX(z);
    const nextX = getSunlitPathCenterX(z - 0.5);
    const yaw = Math.atan2(nextX - cx, -0.5);
    const lat = ((i % 2 === 0 ? -1 : 1) * 0.22 + (rng() - 0.5) * 0.34);
    const sx = cx + Math.cos(yaw) * lat;
    const sz = z - Math.sin(yaw) * lat;
    const sy = getSunlitIslandHeight(sx, sz);

    const shape = new THREE.Shape();
    const radX = 0.58 + rng() * 0.34;
    const radZ = 0.36 + rng() * 0.22;
    for (let v = 0; v < 7; v++) {
      const a = (v / 7) * Math.PI * 2;
      const rj = 0.82 + rng() * 0.32;
      const px = Math.cos(a) * radX * rj;
      const py = Math.sin(a) * radZ * rj;
      if (v === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();

    const thickness = 0.16 + rng() * 0.06;
    const sg = new THREE.ExtrudeGeometry(shape, {
      depth: thickness, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.04, bevelThickness: 0.04,
    });
    sg.rotateX(-Math.PI / 2);
    const slab = new THREE.Mesh(sg, i % 3 === 0 ? darkStoneMat : stoneMat);
    slab.position.set(sx, sy - thickness * 0.52 + 0.02, sz);
    const nrm = getSunlitNormal(sx, sz);
    const qAlign = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm);
    const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + (rng() - 0.5) * 0.35);
    slab.quaternion.copy(qAlign).multiply(qYaw);
    root.add(slab);
  }

  // 3. Two Monumental Ancient Stone Arches astride the winding path
  function buildArch(zPos, scale, seed) {
    const arng = mulberry32(seed);
    const cx = getSunlitPathCenterX(zPos);
    const nextX = getSunlitPathCenterX(zPos - 0.8);
    const yaw = Math.atan2(nextX - cx, -0.8);
    const ag = new THREE.Group();
    ag.position.set(cx, getSunlitIslandHeight(cx, zPos), zPos);
    ag.rotation.y = yaw;

    const spanHalf = 2.25 * scale;
    const pillarH = 3.2 * scale;
    const depth = 1.12 * scale;
    const pillarW = 0.94 * scale;

    const addBlock = (w, h, d, x, y, z, rz, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || stoneMat);
      m.position.set(x, y, z);
      if (rz) m.rotation.z = rz;
      ag.add(m);
    };

    for (const side of [-1, 1]) {
      const px = side * spanHalf;
      addBlock(pillarW * 1.5, 1.45 * scale, depth * 1.4, px, -0.2 * scale, 0, 0, darkStoneMat);
      addBlock(pillarW * 1.3, 0.44 * scale, depth * 1.24, px, 0.64 * scale, 0, 0, stoneMat);
      const bh = (pillarH - 0.86 * scale) / 4;
      for (let b = 0; b < 4; b++) {
        const taper = 1.04 - b * 0.035;
        addBlock(pillarW * taper, bh * 0.95, depth * taper, px + (arng() - 0.5) * 0.03, 0.88 * scale + (b + 0.5) * bh, 0, 0, b % 2 === 0 ? stoneMat : darkStoneMat);
      }
      addBlock(pillarW * 1.4, 0.28 * scale, depth * 1.3, px, pillarH + 0.22 * scale, 0, 0, stoneMat);
      colliders.push({ ox: cx + Math.cos(yaw) * px, oz: zPos - Math.sin(yaw) * px, r: 0.8 * scale });
    }

    const archCenterY = pillarH + 0.34 * scale;
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.06 + (i / 10) * 0.88);
      const isKey = i === 5;
      addBlock(
        (isKey ? 0.78 : 0.64) * scale,
        (isKey ? 1.22 : 0.90) * scale,
        isKey ? depth * 1.22 : depth * 1.02,
        Math.cos(a) * spanHalf,
        archCenterY + Math.sin(a) * spanHalf,
        0,
        a - Math.PI / 2,
        isKey ? stoneMat : (i % 2 === 0 ? stoneMat : darkStoneMat)
      );
    }

    const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.18 * scale, 0), goldMat);
    rune.position.set(0, archCenterY + spanHalf, depth * 0.66);
    ag.add(rune);
    root.add(ag);
  }
  buildArch(9.5, 1.08, 701);
  buildArch(-5.2, 1.14, 709);

  // 4. Hilltop Sunlit Sanctuary Temple with Glowing Golden Portal & Celestial Rings
  const tx = getSunlitPathCenterX(-19.5);
  const tz = -19.5;
  const ty = getSunlitIslandHeight(tx, tz);
  const tg = new THREE.Group();
  tg.position.set(tx, ty, tz);

  for (const [r, h, y, m] of [[6.0, 1.9, -0.45, darkStoneMat], [5.0, 0.72, 0.82, stoneMat], [4.1, 0.62, 1.46, darkStoneMat]]) {
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r, h, 8), m);
    tier.position.y = y;
    tier.rotation.y = Math.PI / 8;
    tg.add(tier);
  }
  for (let s = 0; s < 6; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.5 - s * 0.14, 0.34, 0.74), s % 2 === 0 ? stoneMat : darkStoneMat);
    step.position.set(0, 0.05 + s * 0.28, 5.75 - s * 0.44);
    tg.add(step);
  }

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 3.12, 8.4, 8), stoneMat);
  tower.position.y = 5.85;
  tower.rotation.y = Math.PI / 8;
  tg.add(tower);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.54, 8.6, 0.72), darkStoneMat);
    rib.position.set(Math.cos(a) * 2.86, 5.85, Math.sin(a) * 2.86);
    rib.rotation.y = -a + Math.PI / 2;
    tg.add(rib);
  }

  const upperDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.82, 2.40, 3.5, 8), stoneMat);
  upperDrum.position.y = 12.15;
  upperDrum.rotation.y = Math.PI / 8;
  tg.add(upperDrum);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, 0.14), goldMat);
    win.position.set(Math.cos(a) * 2.12, 12.15, Math.sin(a) * 2.12);
    win.rotation.y = -a + Math.PI / 2;
    tg.add(win);
  }

  const spirePts = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    spirePts.push(new THREE.Vector2(Math.max(0.02, 1.98 * Math.pow(1 - u, 0.72)), u * 3.8));
  }
  const spire = new THREE.Mesh(new THREE.LatheGeometry(spirePts, 8), darkStoneMat);
  spire.position.y = 13.85;
  spire.rotation.y = Math.PI / 8;
  tg.add(spire);

  // Perimeter temple columns
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    if (Math.abs(Math.sin(ang) - 1.0) < 0.22) continue;
    const cx = Math.cos(ang) * 4.45, cz = Math.sin(ang) * 4.45;
    const colH = (i === 1 || i === 6) ? 3.2 : 5.5;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.37, colH, 8), stoneMat);
    shaft.position.set(cx, 1.58 + colH * 0.5, cz);
    tg.add(shaft);
  }

  // Projecting stone porch + UNOBSTRUCTED radiant glowing golden sanctuary portal (z=3.26, clear of r=3.12 tower wall!)
  for (const s of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.72, 3.4, 1.25), darkStoneMat);
    jamb.position.set(s * 1.52, 3.35, 3.38);
    tg.add(jamb);
  }
  const archHood = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.36, 10, 22, Math.PI), stoneMat);
  archHood.position.set(0, 4.90, 3.45);
  tg.add(archHood);

  const portalShape = new THREE.Shape();
  portalShape.moveTo(-1.24, 0);
  portalShape.lineTo(-1.24, 3.05);
  portalShape.absarc(0, 3.05, 1.24, Math.PI, 0, true);
  portalShape.lineTo(1.24, 0);
  portalShape.closePath();
  const portalMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(portalShape, 20),
    new THREE.MeshBasicMaterial({ color: 0xffe88c, side: THREE.DoubleSide })
  );
  portalMesh.position.set(0, 1.76, 3.28);
  tg.add(portalMesh);

  // Soft additive golden glow halo around the sanctuary portal & crown
  if (typeof document !== "undefined") {
    const gc = document.createElement("canvas");
    gc.width = 128; gc.height = 128;
    const gctx = gc.getContext("2d");
    const gg = gctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    gg.addColorStop(0.0, "rgba(255, 250, 210, 0.95)");
    gg.addColorStop(0.30, "rgba(255, 216, 98, 0.65)");
    gg.addColorStop(0.65, "rgba(255, 178, 52, 0.18)");
    gg.addColorStop(1.0, "rgba(255, 150, 30, 0.0)");
    gctx.fillStyle = gg;
    gctx.fillRect(0, 0, 128, 128);
    const glowTex = new THREE.CanvasTexture(gc);
    glowTex.colorSpace = THREE.SRGBColorSpace;
    const portalGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffd86b, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    portalGlow.position.set(0, 3.65, 3.95);
    portalGlow.scale.set(7.8, 7.8, 1.0);
    tg.add(portalGlow);

    const spireGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffe694, transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    spireGlow.position.set(0, 15.6, 0.5);
    spireGlow.scale.set(9.2, 9.2, 1.0);
    tg.add(spireGlow);
  }

  // Prominent radiant golden celestial sun-rings crowning the sanctuary
  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.19, 12, 56), goldMat);
  ringOuter.position.set(0, 11.8, 0.25);
  ringOuter.rotation.x = 0.28;
  tg.add(ringOuter);

  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(3.10, 0.15, 10, 48), goldMat);
  ringInner.position.set(0, 12.3, 0.25);
  ringInner.rotation.x = -0.35;
  ringInner.rotation.y = 0.45;
  tg.add(ringInner);

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(2.20, 0.13, 10, 40), goldMat);
  haloRing.position.set(0, 17.6, 0);
  haloRing.rotation.x = Math.PI / 2;
  tg.add(haloRing);

  root.add(tg);
  colliders.push({ ox: tx, oz: tz, r: 4.8 });

  // 5. Coastal Rocks around irregular shoreline (leaving southern dock/path corridor wide open!)
  const rockGeo = new THREE.IcosahedronGeometry(1.0, 1);
  for (let i = 0; i < 34; i++) {
    const ang = (i / 34) * Math.PI * 2 + (rng() - 0.5) * 0.12;
    const rMod = 1.0 + 0.10 * Math.sin(ang * 2.0 + 0.5) + 0.08 * Math.cos(ang * 3.0 - 0.9);
    const rx = Math.cos(ang) * 38.0 * rMod * (0.88 + rng() * 0.16);
    const rz = Math.sin(ang) * 32.0 * rMod * (0.88 + rng() * 0.16);
    if (rz > 18.0 && Math.abs(rx) < 13.0) continue; // Keep southern harbor & dock approach clean!
    const ry = getSunlitIslandHeight(rx, rz);
    const rock = new THREE.Mesh(rockGeo, i % 2 === 0 ? darkStoneMat : stoneMat);
    const sy = 1.1 + rng() * 2.1;
    rock.position.set(rx, Math.max(-0.4, ry) + sy * 0.15 - 0.35, rz);
    rock.scale.set(1.4 + rng() * 2.3, sy, 1.3 + rng() * 2.2);
    rock.rotation.set((rng() - 0.5) * 0.4, rng() * Math.PI * 2, (rng() - 0.5) * 0.4);
    root.add(rock);
  }

  root.userData.colliders = colliders;
  root.userData.occluders = [terrainMesh];
  root.userData.shoreFoam = null;
  parent.add(root);
  return root;
}
