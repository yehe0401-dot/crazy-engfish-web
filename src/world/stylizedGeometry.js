// Unified Stylized Low-Poly Geometry & Shared Material Library (Sunlight Island V3)
// Pure Three.js native BufferGeometry with deterministic seeds, geometry caching,
// and shared SUNLIGHT_PALETTE materials — zero external textures or heavy dependencies.

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { clamp } from "../utils/utils.js";

export const SUNLIGHT_PALETTE = Object.freeze({
  roofBlue: 0x286ba8,
  roofBlueDark: 0x204f83,
  roofBlueLight: 0x438ac2,

  wallCream: 0xf6e8ce,
  wallWarm: 0xe9d9ba,

  woodDark: 0x654126,
  woodMain: 0xa16b3d,
  woodLight: 0xc7945d,

  cliffDark: 0x927050,
  cliffMain: 0xb48e66,
  cliffLight: 0xcfad83,

  grassMain: 0x83bc51,
  grassLight: 0xa0cf63,
  grassDark: 0x61983f,

  leafDark: 0x367743,
  leafMain: 0x4e9a46,
  leafLight: 0x79b951,

  sand: 0xf1d8a1,
  sandWet: 0xd9bb82,
  shallowTeal: 0x56c7be,
  seabedDeep: 0x2c6e7a,

  stone: 0xa7aaa3,
  stoneDark: 0x7f8688,
  stoneLight: 0xc4c5b7,
  roadWarm: 0xebdcb9,

  coralRed: 0xdd6651,
  flowerPink: 0xf38aa7,
  flowerYellow: 0xffd45d,
  flowerWhite: 0xfff4d9,
  fishSilver: 0x9ab7d4,
  fishFin: 0x678cb2,
  rope: 0xd9c296,
  gold: 0xe8bd52,
  waterPool: 0x46cfe2,
});

const _geoCache = new Map();
function cached(key, factory) {
  if (!_geoCache.has(key)) _geoCache.set(key, factory());
  return _geoCache.get(key);
}

let _sharedMats = null;

function loadHqGouacheTex(file, repeatX = 2, repeatY = 2) {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  if (globalThis.wx && typeof globalThis.wx.getSystemInfoSync === "function") return null;
  const loader = new THREE.TextureLoader();
  const tex = loader.load(`./assets/hq/textures/${file}`);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.userData.shared = true;
  return tex;
}

export function getSunlightMaterials() {
  if (_sharedMats) return _sharedMats;
  const g = getToonGradient();
  const P = SUNLIGHT_PALETTE;
  const texGrass = loadHqGouacheTex("gouache_grass.png", 6, 6);
  const texStone = loadHqGouacheTex("gouache_stone_wall.png", 2, 2);
  const texPlaster = loadHqGouacheTex("gouache_plaster_wall.png", 2, 2);
  const texRoof = loadHqGouacheTex("gouache_roof_tiles.png", 3, 3);
  const texWood = loadHqGouacheTex("gouache_wood.png", 2, 2);
  const lamb = (color, opts = {}) => new THREE.MeshLambertMaterial({ color, ...opts });
  const toon = (color, opts = {}) => new THREE.MeshToonMaterial({ color, gradientMap: g, ...opts });
  _sharedMats = {
    vertexTerrain: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: texGrass || null }),
    vertexSmooth: new THREE.MeshLambertMaterial({ vertexColors: true, map: texGrass || null }),
    roofBlue: toon(texRoof ? 0xe8f2ff : P.roofBlue, { map: texRoof || null }),
    roofBlueDark: toon(texRoof ? 0x9ec0e8 : P.roofBlueDark, { map: texRoof || null }),
    roofBlueLight: toon(texRoof ? 0xffffff : P.roofBlueLight, { map: texRoof || null }),
    wallCream: lamb(texPlaster ? 0xfffaf2 : P.wallCream, { map: texPlaster || null }),
    wallWarm: lamb(texPlaster ? 0xf5e9d8 : P.wallWarm, { map: texPlaster || null }),
    woodDark: lamb(texWood ? 0xa87c58 : P.woodDark, { map: texWood || null }),
    woodMain: lamb(texWood ? 0xe6c8a8 : P.woodMain, { map: texWood || null }),
    woodLight: lamb(texWood ? 0xfff0dc : P.woodLight, { map: texWood || null }),
    woodInstanced: lamb(0xffffff, { map: texWood || null }),
    stone: lamb(texStone ? 0xf0e4dc : P.stone, { map: texStone || null }),
    stoneDark: lamb(texStone ? 0xb5a6aa : P.stoneDark, { map: texStone || null }),
    stoneLight: lamb(texStone ? 0xfff4ea : P.stoneLight, { map: texStone || null }),
    stoneInstanced: lamb(0xffffff, { map: texStone || null }),
    coralStoneWall: lamb(0xffffff, { map: texStone || null }),
    roadWarm: lamb(texPlaster ? 0xf8ebd6 : P.roadWarm, { map: texPlaster || null }),
    cliffMain: lamb(texStone ? 0xdec2aa : P.cliffMain, { flatShading: true, map: texStone || null }),
    cliffDark: lamb(texStone ? 0xb59582 : P.cliffDark, { flatShading: true, map: texStone || null }),
    grassCap: lamb(texGrass ? 0xf4ffd8 : P.grassMain, { map: texGrass || null }),
    leafDark: lamb(P.leafDark),
    leafMain: lamb(P.leafMain, { side: THREE.DoubleSide }),
    leafLight: lamb(P.leafLight, { side: THREE.DoubleSide }),
    leafInstanced: lamb(0xffffff, { side: THREE.DoubleSide }),
    coralRed: lamb(P.coralRed),
    flowerInstanced: lamb(0xffffff),
    flowerPink: lamb(P.flowerPink),
    flowerYellow: lamb(P.flowerYellow),
    flowerWhite: lamb(P.flowerWhite),
    fishSilver: toon(P.fishSilver),
    fishFin: toon(P.fishFin),
    rope: lamb(P.rope),
    gold: lamb(P.gold),
    trimWhite: lamb(0xfaf6eb),
    windowDark: new THREE.MeshBasicMaterial({ color: 0x263545 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffe68a }),
    waterPool: toon(P.waterPool, { transparent: true, opacity: 0.88 }),
    waterFoam: new THREE.MeshBasicMaterial({ color: 0xeaffff, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }),
    shoreFoam: new THREE.MeshBasicMaterial({ color: 0xf4ffff, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false }),
  };
  return _sharedMats;
}

/** Deterministic shoreline radius sampler shared by shore mesh, coastal foam & walkability bounds. */
export function sampleShoreRadius(angle, baseR = 42.0, seed = 1.4) {
  // Subtle natural coves while keeping front pier (+Z, angle=PI/2) & back pier (-Z, angle=-PI/2) clean
  const n =
    1 +
    0.055 * Math.sin(angle * 3 + seed) +
    0.032 * Math.cos(angle * 5 - seed * 1.2) +
    0.018 * Math.sin(angle * 7 + seed * 0.7);
  return baseR * n;
}

/**
 * 02. Continuous Island Shore Geometry (Inland -> Beach -> Intertidal -> Shallow -> Submerged Seabed)
 * Outer seabed strictly below y=0 (-3.2m -> -12.0m), smooth vertex-colored beach-to-ocean slope.
 * Eliminates the exposed grey cylinder skirt completely!
 */
export function createIslandShoreGeometry(baseR = 42.0, seed = 1.4, segs = 48) {
  return cached(`shore_${baseR}_${seed}_${segs}`, () => {
    const P = SUNLIGHT_PALETTE;
    // Non-degenerate outer radial rings (center is a single vertex index 0!)
    const rings = [
      [0.72, 0.96, P.sand],          // ring 0: inner beach terrace
      [0.92, 0.94, P.sand],          // ring 1: outer dry beach crest
      [1.00, 0.42, P.sandWet],       // ring 2: wet intertidal slope
      [1.08, -0.18, P.shallowTeal],  // ring 3: submerged shallow turquoise shelf (below y=0!)
      [1.22, -1.65, P.seabedDeep],   // ring 4: submerged coastal slope
      [1.42, -9.50, 0x1b4252],       // ring 5: deep seabed anchor
    ];
    const tmpC = new THREE.Color(P.sand);
    const verts = [0, 0.96, 0];
    const cols = [tmpC.r, tmpC.g, tmpC.b];
    const indices = [];

    for (let r = 0; r < rings.length; r++) {
      const [rScale, y, hex] = rings[r];
      tmpC.setHex(hex);
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const sr = sampleShoreRadius(a, baseR, seed) * rScale;
        verts.push(Math.cos(a) * sr, y, Math.sin(a) * sr);
        const v = r <= 1 ? (Math.sin(a * 6 + seed) * 0.025) : 0;
        cols.push(clamp(tmpC.r + v, 0, 1), clamp(tmpC.g + v * 0.8, 0, 1), clamp(tmpC.b, 0, 1));
      }
    }
    const stride = segs + 1;
    // Center triangle fan to ring 0 (strictly +Y upward normal!)
    for (let s = 0; s < segs; s++) {
      indices.push(0, 1 + s + 1, 1 + s);
    }
    // Outer ring quads (strictly +Y upward normal!)
    for (let r = 0; r < rings.length - 1; r++) {
      const rowA = 1 + r * stride;
      const rowB = 1 + (r + 1) * stride;
      for (let s = 0; s < segs; s++) {
        const i0 = rowA + s;
        const i1 = i0 + 1;
        const i2 = rowB + s;
        const i3 = i2 + 1;
        indices.push(i0, i1, i2, i1, i3, i2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  });
}

/** 14.2 Shoreline-matched coastal foam ribbon hugging sampleShoreRadius (no giant detached circle!). */
export function createShoreFoamGeometry(baseR = 42.0, seed = 1.4, segs = 56) {
  return cached(`shoreFoam_${baseR}_${seed}_${segs}`, () => {
    const verts = [];
    const indices = [];
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const rBase = sampleShoreRadius(a, baseR, seed);
      const waveWobble = Math.sin(a * 9 + seed) * 0.55;
      const rIn = rBase * 1.015 + waveWobble * 0.3;
      const rOut = rBase * 1.065 + waveWobble;
      verts.push(Math.cos(a) * rIn, 0.07, Math.sin(a) * rIn);
      verts.push(Math.cos(a) * rOut, 0.06, Math.sin(a) * rOut);
    }
    for (let s = 0; s < segs; s++) {
      const i = s * 2;
      indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * 03. True Multi-Ring Faceted Polyhedron Cliff Geometry + Contour-Matched Grass Cap.
 * Uses irregular polygon vertices across base/mid/top rings with warm/light/dark sandstone vertex colors.
 */
/** Shared irregular polygon contour used identically by BOTH 3D cliff mesh AND real polygon physics! */
export function getFacetedCliffContour(rx, rz, seed = 1.0, sides = 10, scale = 1.03) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const wob = 1 + 0.14 * Math.sin(a * 3 + seed) + 0.09 * Math.cos(a * 5 - seed * 1.7);
    pts.push({ x: Math.cos(a) * wob * rx * scale, z: Math.sin(a) * wob * rz * scale });
  }
  return pts;
}

export function createFacetedCliffGeometry(rx, h, rz, seed = 1.0, sides = 10) {
  return cached(`cliff_${rx}_${h}_${rz}_${seed}_${sides}`, () => {
    const P = SUNLIGHT_PALETTE;
    const cDark = new THREE.Color(P.cliffDark);
    const cMain = new THREE.Color(P.cliffMain);
    const cLight = new THREE.Color(P.cliffLight);
    const cGrass = new THREE.Color(P.grassMain);
    const cGrassHi = new THREE.Color(P.grassLight);

    const baseContour = getFacetedCliffContour(rx, rz, seed, sides, 1.0);
    const ringSpecs = [
      { y: -0.25, sc: 1.24 },
      { y: h * 0.44, sc: 1.12 },
      { y: h * 0.90, sc: 1.01 },
      { y: h, sc: 1.03 },
    ];

    const pos = [];
    const col = [];
    const pushTri = (p0, p1, p2, c0, c1, c2) => {
      pos.push(...p0, ...p1, ...p2);
      col.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b, c2.r, c2.g, c2.b);
    };

    const ringPts = ringSpecs.map((rs, rIdx) =>
      baseContour.map((pt, i) => {
        const ledgeJitter = rIdx === 1 ? (1 + 0.06 * Math.sin(i * 2.3 + seed)) : 1;
        return [pt.x * rs.sc * ledgeJitter, rs.y, pt.z * rs.sc * ledgeJitter];
      })
    );

    // 1. Outward-facing side quads
    for (let r = 0; r < ringSpecs.length - 1; r++) {
      for (let i = 0; i < sides; i++) {
        const ni = (i + 1) % sides;
        const p00 = ringPts[r][i], p01 = ringPts[r][ni];
        const p10 = ringPts[r + 1][i], p11 = ringPts[r + 1][ni];
        const shade = (i % 3 === 0) ? cDark : (i % 3 === 1 ? cMain : cLight);
        const topC = r === ringSpecs.length - 2 ? cGrass : shade;
        pushTri(p00, p11, p01, shade, topC, shade);
        pushTri(p00, p10, p11, shade, topC, topC);
      }
    }

    // 2. Contour-matched top grass cap (strictly +Y upward normal!)
    const centerTop = [0, h + 0.02, 0];
    const topRing = ringPts[ringSpecs.length - 1];
    for (let i = 0; i < sides; i++) {
      const ni = (i + 1) % sides;
      const cc = i % 2 === 0 ? cGrass : cGrassHi;
      pushTri(centerTop, topRing[ni], topRing[i], cGrassHi, cc, cc);
    }

    // 3. Closed bottom cap (strictly -Y downward normal -> 100% watertight solid!)
    const centerBot = [0, -0.25, 0];
    const botRing = ringPts[0];
    for (let i = 0; i < sides; i++) {
      const ni = (i + 1) % sides;
      pushTri(centerBot, botRing[i], botRing[ni], cDark, cDark, cDark);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  });
}

/** 17. Continuous Curved Path Ribbon Geometry hugging 3D spline points (zero floating/gapped boxes!). */
/** 04. Cached CatmullRomCurve3 ribbon samples shared 1-to-1 by BOTH rendering AND sampleGround physics! */
export function samplePathRibbonData(points, width = 3.2, segments = 24) {
  const vecs = points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const curve = new THREE.CatmullRomCurve3(vecs);
  const halfW = width * 0.5;
  const out = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const lenXZ = Math.hypot(tan.x, tan.z) || 1;
    // Right perpendicular vector in XZ
    const rx = tan.z / lenXZ;
    const rz = -tan.x / lenXZ;
    out.push({
      center: { x: p.x, y: p.y, z: p.z },
      leftEdge: { x: p.x - rx * halfW, y: p.y, z: p.z - rz * halfW },
      rightEdge: { x: p.x + rx * halfW, y: p.y, z: p.z + rz * halfW },
      right: { x: rx, z: rz },
      elevation: p.y,
      tangent: { x: tan.x / lenXZ, z: tan.z / lenXZ },
      halfW,
    });
  }
  return out;
}

/** 02 & 17. Watertight Closed Curved Path Paving Ribbon (0.18m thin paving, closed bottom + start/end caps!). */
export function createPathRibbonGeometry(points, width = 3.2, { segments = 24, thickness = 0.20, colorA = 0xebdcb9, colorB = 0xd8c39b, bottomY = null, skirtExpand = 0.14 } = {}) {
  const curveSamples = samplePathRibbonData(points, width, segments);
  const pos = [];
  const col = [];
  const cA = new THREE.Color(colorA);
  const cB = new THREE.Color(colorB);

  const samples = curveSamples.map((cs) => {
    const by = bottomY != null ? Math.min(cs.elevation - 0.15, bottomY) : cs.elevation - thickness;
    const bw = cs.halfW + skirtExpand;
    return {
      lTop: [cs.leftEdge.x, cs.elevation + 0.03, cs.leftEdge.z],
      rTop: [cs.rightEdge.x, cs.elevation + 0.03, cs.rightEdge.z],
      lBot: [cs.center.x - cs.right.x * bw, by, cs.center.z - cs.right.z * bw],
      rBot: [cs.center.x + cs.right.x * bw, by, cs.center.z + cs.right.z * bw],
    };
  });

  const tri = (a, b, c, ca) => {
    pos.push(...a, ...b, ...c);
    col.push(ca.r, ca.g, ca.b, ca.r, ca.g, ca.b, ca.r, ca.g, ca.b);
  };
  for (let i = 0; i < segments; i++) {
    const s0 = samples[i], s1 = samples[i + 1];
    const tc = i % 2 === 0 ? cA : cB;
    // Top surface (+Y)
    tri(s0.lTop, s1.rTop, s0.rTop, tc);
    tri(s0.lTop, s1.lTop, s1.rTop, tc);
    // Left side (outward)
    tri(s0.lBot, s1.lTop, s0.lTop, cB);
    tri(s0.lBot, s1.lBot, s1.lTop, cB);
    // Right side (outward)
    tri(s0.rTop, s1.rBot, s0.rBot, cB);
    tri(s0.rTop, s1.rTop, s1.rBot, cB);
    // Bottom face (-Y, watertight!)
    tri(s0.lBot, s0.rBot, s1.rBot, cB);
    tri(s0.lBot, s1.rBot, s1.lBot, cB);
  }
  // Start & end watertight endcaps
  const sStart = samples[0], sEnd = samples[samples.length - 1];
  tri(sStart.lBot, sStart.lTop, sStart.rTop, cB);
  tri(sStart.lBot, sStart.rTop, sStart.rBot, cB);
  tri(sEnd.lBot, sEnd.rTop, sEnd.lTop, cB);
  tri(sEnd.lBot, sEnd.rBot, sEnd.rTop, cB);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

/** 06. Single Watertight Continuous Stepped Staircase Geometry (zero overlapping boxes, zero Z-fighting/shadow acne!). */
export function createContinuousStairsGeometry(width, steps, z0, y0, z1, y1) {
  return cached(`stairs_${width}_${steps}_${z0}_${y0}_${z1}_${y1}`, () => {
    const dz = (z1 - z0) / steps; // negative when going toward -Z
    const dy = (y1 - y0) / steps;
    const baseY = y0 - 0.35;
    const shape = new THREE.Shape();
    // 2D side profile in (Z, Y) plane, then extruded along X (-width/2 .. +width/2)
    shape.moveTo(z0, baseY);
    for (let i = 0; i < steps; i++) {
      const zA = z0 + dz * i;
      const zB = z0 + dz * (i + 1);
      const yTop = y0 + dy * (i + 1);
      shape.lineTo(zA, yTop);
      shape.lineTo(zB, yTop);
    }
    shape.lineTo(z1, baseY);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    // ExtrudeGeometry extrudes along +Z from 2D (x=Z, y=Y) -> rotateY(-PI/2) maps 2D x->+Z, extrude +Z->-X!
    geo.rotateY(-Math.PI / 2);
    geo.translate(width * 0.5, 0, 0);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * 06. True Triangular Gable End Walls + Unified-Section Sloped Roof Planes.
 * Computes exact shared ridge & eave coordinates (ZERO stepped boxes, ZERO white gaps!).
 */
export function createGableEndWallGeometry(W, D, ridgeRise, wallThick = 0.28) {
  return cached(`gableEnd_${W}_${D}_${ridgeRise}_${wallThick}`, () => {
    const shape = new THREE.Shape();
    shape.moveTo(-D * 0.5, 0);
    shape.lineTo(D * 0.5, 0);
    shape.lineTo(0, ridgeRise);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: wallThick, bevelEnabled: false });
    geo.rotateY(Math.PI / 2);
    geo.translate(-wallThick * 0.5, 0, 0);
    geo.computeVertexNormals();
    return geo;
  });
}

/** True triangular front dormer gable geometry for A01 Teahouse. */
export function createDormerTriangleGeometry(width = 3.5, height = 1.65, depth = 0.42) {
  return cached(`dormerTri_${width}_${height}_${depth}`, () => {
    const shape = new THREE.Shape();
    shape.moveTo(-width * 0.5, 0);
    shape.lineTo(width * 0.5, 0);
    shape.lineTo(0, height);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    geo.translate(0, 0, -depth * 0.5);
    geo.computeVertexNormals();
    return geo;
  });
}

/** 07. Real Sculpted Boat Hull Geometry (pointed bow, curved sheerline, flat transom stern). */
export function createHullGeometry(length = 4.8, beam = 2.2, depth = 0.95) {
  return cached(`hull_${length}_${beam}_${depth}`, () => {
    const shape = new THREE.Shape();
    const hl = length * 0.5, hb = beam * 0.5;
    shape.moveTo(0, hl);                   // Pointed bow (+Z)
    shape.quadraticCurveTo(hb * 1.05, hl * 0.35, hb * 0.92, -hl * 0.72);
    shape.lineTo(hb * 0.72, -hl);          // Transom starboard
    shape.lineTo(-hb * 0.72, -hl);         // Transom port
    shape.lineTo(-hb * 0.92, -hl * 0.72);
    shape.quadraticCurveTo(-hb * 1.05, hl * 0.35, 0, hl);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 2,
    });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, depth, 0);
    // Taper keel bottom narrower than deck gunwales for genuine boat V-hull!
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = clamp(y / depth, 0, 1);
      const scaleX = 0.62 + 0.38 * t;
      pos.setX(i, pos.getX(i) * scaleX);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

/** 07 & 11. Chamfered Wood Plank / Stone Tile Geometry (reused via InstancedMesh!). */
export function createBeveledBoxGeometry(w = 1, h = 1, d = 1, bevel = 0.04) {
  return cached(`bevBox_${w}_${h}_${d}_${bevel}`, () => {
    const bw = Math.max(0.05, w - bevel * 2);
    const bd = Math.max(0.05, d - bevel * 2);
    const shape = new THREE.Shape();
    shape.moveTo(-bw * 0.5, -bd * 0.5);
    shape.lineTo(bw * 0.5, -bd * 0.5);
    shape.lineTo(bw * 0.5, bd * 0.5);
    shape.lineTo(-bw * 0.5, bd * 0.5);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.02, h - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    });
    geo.rotateX(Math.PI / 2);
    geo.center();
    geo.computeVertexNormals();
    return geo;
  });
}

export const createWoodPlankGeometry = () => createBeveledBoxGeometry(1.0, 0.14, 0.34, 0.025);
export const createStoneTileGeometry = () => createBeveledBoxGeometry(1.0, 0.12, 1.0, 0.035);

/** 11. Genuine Mid-Bulging Low-Poly Barrel Body Geometry. */
export function createBarrelGeometry(r = 0.34, h = 0.85) {
  return cached(`barrel_${r}_${h}`, () => {
    const pts = [
      new THREE.Vector2(r * 0.82, 0),
      new THREE.Vector2(r * 0.96, h * 0.25),
      new THREE.Vector2(r * 1.04, h * 0.50),
      new THREE.Vector2(r * 0.96, h * 0.75),
      new THREE.Vector2(r * 0.82, h),
      new THREE.Vector2(0.01, h),
    ];
    const geo = new THREE.LatheGeometry(pts, 10);
    geo.computeVertexNormals();
    return geo;
  });
}

/** 07 & 10. Genuine 5-Pointed Starfish Geometry. */
export function createStarfishGeometry(r = 0.34) {
  return cached(`starfish_${r}`, () => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.42;
      const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  });
}

/** 07 & 10. Genuine Ribbed Fan Scallop Shell Geometry. */
export function createShellGeometry(r = 0.26) {
  return cached(`shell_${r}`, () => {
    const shape = new THREE.Shape();
    shape.moveTo(0, -r * 0.45);
    shape.lineTo(r * 0.28, -r * 0.35);
    for (let i = 0; i <= 6; i++) {
      const a = -0.35 + (i / 6) * (Math.PI + 0.7);
      const rib = (i % 2 === 0 ? 1.0 : 0.88) * r;
      shape.lineTo(Math.cos(a) * rib, Math.sin(a) * rib);
    }
    shape.lineTo(-r * 0.28, -r * 0.35);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  });
}

/** 08. Arched Low-Poly Palm Frond / Leaf Geometry. */
export function createLeafGeometry(len = 2.2, wid = 0.58) {
  return cached(`leaf_${len}_${wid}`, () => {
    const geo = new THREE.PlaneGeometry(wid, len, 2, 5);
    geo.translate(0, len * 0.5, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const t = clamp(y / len, 0, 1);
      const taper = Math.sin(t * Math.PI);
      const archZ = -Math.pow(t, 1.8) * len * 0.42;
      const vFold = Math.abs(x) * 0.22;
      pos.setXYZ(i, x * taper, y * (1 - 0.14 * t), archZ - vFold);
    }
    geo.rotateX(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  });
}

/** 08. True 5-Petal Stylized Flower Geometry (flat petal disc + raised center). */
export function createFlowerGeometry(r = 0.24) {
  return cached(`flower5_${r}`, () => {
    const shape = new THREE.Shape();
    const petals = 5;
    for (let i = 0; i < petals * 4; i++) {
      const a = (i / (petals * 4)) * Math.PI * 2;
      const rad = r * (0.48 + 0.52 * Math.abs(Math.sin(a * petals * 0.5)));
      const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  });
}

/** 07 & 11. Natural Catenary Drooping Rope Geometry between 2 posts. */
export function createRopeGeometry(p0, p1, sag = 0.28, radius = 0.045) {
  const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(p0.clone(), mid, p1.clone());
  return new THREE.TubeGeometry(curve, 8, radius, 5, false);
}

/** 09.2 Sculpted Leaping Fish Body Geometry (arched dorsal profile, distinct head & tail!). */
export function createLeapingFishGeometry() {
  return cached("leaping_fish_v3", () => {
    const pts = [
      new THREE.Vector2(0.02, -0.95),  // Nose tip
      new THREE.Vector2(0.24, -0.72),  // Head
      new THREE.Vector2(0.42, -0.30),  // Broad shoulder
      new THREE.Vector2(0.38, 0.18),   // Mid torso
      new THREE.Vector2(0.20, 0.62),   // Peduncle
      new THREE.Vector2(0.08, 0.85),   // Tail base
      new THREE.Vector2(0.36, 1.18),   // Flared tail fin
      new THREE.Vector2(0.02, 1.02),   // Forked tail notch
    ];
    const geo = new THREE.LatheGeometry(pts, 10);
    geo.rotateZ(Math.PI / 2);
    // Flatten laterally & bend into a lively leaping arc!
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const arcY = -0.22 * x * x;
      pos.setXYZ(i, x, y * 1.18 + arcY, z * 0.62);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

/** 10. Irregular Faceted Coastal Rock Geometry (cached by seed variant 0..2). */
export function createFacetedRockGeometry(variant = 0) {
  return cached(`rock_v_${variant}`, () => {
    const geo = new THREE.DodecahedronGeometry(1.0, 1);
    const seed = variant * 3.17 + 0.9;
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const n = 1 + 0.22 * Math.sin(x * 2.1 + seed) * Math.cos(z * 1.9 - seed);
      pos.setXYZ(i, x * n * 1.12, y * (y < 0 ? 0.55 : 0.82) * n, z * n * 1.08);
    }
    geo.computeVertexNormals();
    return geo;
  });
}
