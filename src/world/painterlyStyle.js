// Unified Van Gogh / Starry Pilgrimage Procedural Oil-Painting Material & Texture Engine
// 100% procedural Canvas2D impasto textures (zero binary asset bloat, WeChat Mini Game & Web safe, no globalThis).

import * as THREE from "three";

const _texCache = new Map();
const _sunDirUniform = { value: new THREE.Vector3(0.35, 0.62, -0.70).normalize() };
const _dayFactorUniform = { value: 1.0 };

export function updatePainterlyGlobals(sunDir, dayFactor) {
  if (sunDir) _sunDirUniform.value.copy(sunDir).normalize();
  if (typeof dayFactor === "number" && Number.isFinite(dayFactor)) {
    _dayFactorUniform.value = Math.max(0, Math.min(1, dayFactor));
  }
}

function makeCanvas(w, h) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates seamless directional Van Gogh impasto oil-brushstroke textures (grayscale-neutral luminance
 * so they modulate cleanly with any material base color, or as bumpMap for tactile brushwork).
 */
export function getOilBrushTexture(kind = "general") {
  const key = "oil_" + kind;
  if (_texCache.has(key)) return _texCache.get(key);

  const size = 256;
  const c = makeCanvas(size, size);
  if (!c) {
    const dt = new THREE.DataTexture(new Uint8Array([215, 215, 222, 255]), 1, 1, THREE.RGBAFormat);
    dt.needsUpdate = true;
    _texCache.set(key, dt);
    return dt;
  }

  const ctx = c.getContext("2d");
  const rng = seededRand(kind === "stone" ? 1301 : kind === "wood" ? 2407 : kind === "ground" ? 3511 : 4621);

  ctx.fillStyle = "#c8ccd4";
  ctx.fillRect(0, 0, size, size);

  const count = kind === "stone" ? 140 : 210;
  for (let i = 0; i < count; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = kind === "stone" ? (22 + rng() * 34) : (26 + rng() * 48);
    const wid = kind === "stone" ? (9 + rng() * 14) : (5 + rng() * 11);
    let ang;
    if (kind === "wood" || kind === "fabric") {
      ang = Math.PI * 0.5 + (rng() - 0.5) * 0.24;
    } else if (kind === "stone") {
      ang = (rng() < 0.5 ? 0 : Math.PI * 0.5) + (rng() - 0.5) * 0.35;
    } else {
      // Swirling directional meadow / painterly strokes
      ang = Math.sin((x / size) * Math.PI * 2) * 0.55 + Math.cos((y / size) * Math.PI * 2) * 0.45 + (rng() - 0.5) * 0.35;
    }

    const lum = Math.floor(158 + rng() * 92);
    const cool = Math.floor(rng() * 16);
    const strokeCol = `rgba(${Math.min(255, lum)}, ${Math.min(255, lum + 3)}, ${Math.min(255, lum + cool)}, 0.55)`;
    const shadowCol = `rgba(${Math.max(40, lum - 72)}, ${Math.max(48, lum - 64)}, ${Math.max(60, lum - 48)}, 0.38)`;

    // Tile across edges seamlessly (draw wrapped copies if near border)
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const px = x + ox * size;
        const py = y + oy * size;
        if (px < -len || px > size + len || py < -len || py > size + len) continue;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.lineCap = "round";
        // Shadow groove
        ctx.strokeStyle = shadowCol;
        ctx.lineWidth = wid;
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 2.2);
        ctx.quadraticCurveTo(0, -wid * 0.18 + 2.2, len * 0.5, 2.2);
        ctx.stroke();
        // Raised impasto ridge
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = wid * 0.78;
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.quadraticCurveTo(0, -wid * 0.22, len * 0.5, 0);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData.shared = true;
  _texCache.set(key, tex);
  return tex;
}

/**
 * Generates 4 distinct lush oil-painted multi-blade grass tuft RGBA CanvasTextures.
 */
export function getOilGrassTuftTexture(variant = 0) {
  const idx = ((variant % 4) + 4) % 4;
  const key = "grass_tuft_" + idx;
  if (_texCache.has(key)) return _texCache.get(key);

  const W = 256, H = 256;
  const c = makeCanvas(W, H);
  if (!c) {
    const dt = new THREE.DataTexture(new Uint8Array([160, 210, 235, 255]), 1, 1, THREE.RGBAFormat);
    dt.needsUpdate = true;
    _texCache.set(key, dt);
    return dt;
  }

  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, W, H);
  const rng = seededRand(6101 + idx * 97);

  const leanBase = [0.28, 0.18, -0.22, 0.34][idx];
  const count = [13, 15, 12, 13][idx];
  const blades = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const bx = W * (0.5 + (t - 0.5) * 0.84 + (rng() - 0.5) * 0.07);
    const bh = H * (0.58 + rng() * 0.38) * (1 - 0.22 * Math.abs(t - 0.5) * 2);
    const bw = 13 + rng() * 12;
    const lean = (leanBase + (t - 0.5) * 0.55 + (rng() - 0.5) * 0.28) * W * 0.5;
    blades.push({ depth: rng(), bx, bh, bw, lean });
  }
  blades.sort((a, b) => a.depth - b.depth);

  for (const b of blades) {
    const tone = 0.66 + 0.40 * b.depth;
    const grad = ctx.createLinearGradient(b.bx, H, b.bx + b.lean, H - b.bh);
    const r0 = Math.floor(38 * tone), g0 = Math.floor(54 * tone), b0 = Math.floor(72 * tone);
    const r1 = Math.min(255, Math.floor(236 * tone)), g1 = Math.min(255, Math.floor(245 * tone)), b1 = Math.min(255, Math.floor(255 * tone));
    grad.addColorStop(0, `rgb(${r0},${g0},${b0})`);
    grad.addColorStop(0.5, `rgb(${Math.floor((r0 + r1) * 0.52)},${Math.floor((g0 + g1) * 0.56)},${Math.floor((b0 + b1) * 0.62)})`);
    grad.addColorStop(1, `rgb(${r1},${g1},${b1})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(b.bx - b.bw * 0.5, H);
    ctx.quadraticCurveTo(b.bx + b.lean * 0.35 - b.bw * 0.36, H - b.bh * 0.55, b.bx + b.lean, H - b.bh);
    ctx.quadraticCurveTo(b.bx + b.lean * 0.35 + b.bw * 0.36, H - b.bh * 0.55, b.bx + b.bw * 0.5, H);
    ctx.closePath();
    ctx.fill();

    // Impasto central ridge highlight
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.28 + 0.22 * b.depth})`;
    ctx.lineWidth = Math.max(1.5, b.bw * 0.16);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(b.bx + b.bw * 0.08, H - 10);
    ctx.quadraticCurveTo(b.bx + b.lean * 0.38, H - b.bh * 0.54, b.bx + b.lean * 0.92, H - b.bh * 0.94);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData.shared = true;
  _texCache.set(key, tex);
  return tex;
}

/**
 * Generates feathery upward-flicking Van Gogh flame-shaped Cypress Frond RGBA CanvasTexture.
 */
export function getOilCypressFrondTexture() {
  const key = "cypress_frond_v2";
  if (_texCache.has(key)) return _texCache.get(key);

  const W = 256, H = 256;
  const c = makeCanvas(W, H);
  if (!c) {
    const dt = new THREE.DataTexture(new Uint8Array([32, 92, 96, 255]), 1, 1, THREE.RGBAFormat);
    dt.needsUpdate = true;
    _texCache.set(key, dt);
    return dt;
  }

  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, W, H);
  const rng = seededRand(7741);

  for (let i = 0; i < 34; i++) {
    const t = i / 33;
    const edge = Math.abs(t - 0.5) * 2;
    const bx = W * 0.5 + (t - 0.5) * 124 + (rng() - 0.5) * 14;
    const by = H - 6 - rng() * 34 - edge * 20;
    const bh = (118 + rng() * 116) * (1 - 0.34 * edge);
    const bw = (16 + rng() * 18) * (1 - 0.20 * edge);
    const sway = (rng() - 0.5) * 34 + (0.5 - t) * 28;

    const shade = 0.55 + 0.55 * rng();
    const grad = ctx.createLinearGradient(bx, by, bx + sway, by - bh);
    grad.addColorStop(0, `rgb(${Math.floor(14 * shade)}, ${Math.floor(42 * shade)}, ${Math.floor(62 * shade)})`);
    grad.addColorStop(0.55, `rgb(${Math.floor(28 * shade)}, ${Math.floor(104 * shade)}, ${Math.floor(108 * shade)})`);
    const goldTip = rng() < 0.32;
    grad.addColorStop(1, goldTip
      ? `rgb(${Math.min(255, Math.floor(218 * shade))}, ${Math.min(255, Math.floor(196 * shade))}, ${Math.floor(96 * shade)})`
      : `rgb(${Math.min(255, Math.floor(68 * shade))}, ${Math.min(255, Math.floor(156 * shade))}, ${Math.min(255, Math.floor(148 * shade))})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx - bw * 0.45, by);
    ctx.bezierCurveTo(bx - bw * 0.55, by - bh * 0.45, bx + sway * 0.6 - bw * 0.25, by - bh * 0.78, bx + sway, by - bh);
    ctx.bezierCurveTo(bx + sway * 0.6 + bw * 0.25, by - bh * 0.78, bx + bw * 0.55, by - bh * 0.45, bx + bw * 0.45, by);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData.shared = true;
  _texCache.set(key, tex);
  return tex;
}

/**
 * Enhances a Three.js material in-place with Van Gogh impasto brushstroke bump texture
 * and painterly warm-gold / cool-cobalt Fresnel rim lighting. Safe & idempotent.
 */
export function upgradeMaterialToPainterly(mat, opts = {}) {
  if (!mat || !mat.isMaterial || mat.userData?._painterlyApplied) return mat;
  if (mat.isShaderMaterial || mat.isPointsMaterial || mat.isSpriteMaterial || mat.isLineBasicMaterial) return mat;

  const kind = opts.kind || "general";
  const rimStrength = opts.rimStrength ?? 0.36;
  const brushRepeat = opts.repeat ?? (kind === "ground" ? 6 : kind === "stone" ? 3 : 2);

  mat.userData = mat.userData || {};
  mat.userData._painterlyApplied = true;

  // Apply tactile oil-brush bump map on Standard/Lambert/Phong materials (preserves existing color/map)
  if (("bumpMap" in mat) && !mat.bumpMap) {
    const tex = getOilBrushTexture(kind);
    mat.bumpMap = tex;
    mat.bumpScale = opts.bumpScale ?? (kind === "stone" ? 0.09 : 0.055);
  }
  if (!mat.map && ("map" in mat) && !opts.skipColorMap) {
    const tex = getOilBrushTexture(kind);
    mat.map = tex;
    if (tex.repeat) tex.repeat.set(brushRepeat, brushRepeat);
  }

  const prevCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = function (shader, renderer) {
    if (typeof prevCompile === "function") prevCompile.call(this, shader, renderer);
    shader.uniforms.uPainterlySunDir = _sunDirUniform;
    shader.uniforms.uPainterlyDay = _dayFactorUniform;
    shader.uniforms.uPainterlyRim = { value: rimStrength };

    if (!shader.vertexShader.includes("vPaintWPos")) {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `
          #include <common>
          varying vec3 vPaintWPos;
          varying vec3 vPaintWNrm;
        `)
        .replace("#include <worldpos_vertex>", `
          #include <worldpos_vertex>
          vPaintWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vPaintWNrm = normalize(mat3(modelMatrix) * objectNormal);
        `);
    }

    if (!shader.fragmentShader.includes("uPainterlyRim")) {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `
          #include <common>
          uniform vec3 uPainterlySunDir;
          uniform float uPainterlyDay;
          uniform float uPainterlyRim;
          varying vec3 vPaintWPos;
          varying vec3 vPaintWNrm;
        `)
        .replace("#include <dithering_fragment>", `
          vec3 pV = normalize(cameraPosition - vPaintWPos);
          vec3 pN = normalize(vPaintWNrm);
          float pRim = pow(1.0 - max(0.0, dot(pN, pV)), 2.5);
          float pSunSide = smoothstep(-0.15, 0.85, dot(pN, normalize(uPainterlySunDir)));
          // Warm golden impasto rim on lit side, rich ultramarine painterly shadow rim on cool side
          vec3 warmRim = mix(vec3(1.0, 0.78, 0.28), vec3(1.0, 0.88, 0.56), uPainterlyDay);
          vec3 coolRim = mix(vec3(0.10, 0.34, 0.72), vec3(0.18, 0.46, 0.82), uPainterlyDay);
          gl_FragColor.rgb += warmRim * pRim * pSunSide * uPainterlyRim;
          gl_FragColor.rgb += coolRim * pRim * (1.0 - pSunSide) * (uPainterlyRim * 0.55);
          #include <dithering_fragment>
        `);
    }
  };
  mat.needsUpdate = true;
  return mat;
}

/**
 * Recursively upgrades all meshes inside a Three.js Object3D (boat, character, fish, island)
 * to the unified Van Gogh painterly material style.
 */
export function applyPainterlyStyle(root, opts = {}) {
  if (!root || typeof root.traverse !== "function") return root;
  root.traverse((obj) => {
    if (!obj || !obj.isMesh || !obj.material) return;
    if (Array.isArray(obj.material)) {
      for (const m of obj.material) upgradeMaterialToPainterly(m, opts);
    } else {
      upgradeMaterialToPainterly(obj.material, opts);
    }
  });
  return root;
}
