// Starry Pilgrimage Oil-Painting Asset & Material Engine for Crazy EngFish
// Loads the 11 high-resolution Van Gogh oil-painting textures from ./assets/painterly/
// (with safe Node headless fallback, zero globalThis, TapTap 20 MB compliant).

import * as THREE from "three";

const _texCache = new Map();
const _sunDirUniform = { value: new THREE.Vector3(0.46, 0.56, -0.69).normalize() };
const _dayFactorUniform = { value: 0.25 };

const ASSET_BASE = "./assets/painterly/";

const FILE_MAP = {
  sky: "sky_starry.jpg",
  ground: "ground_oil.jpg",
  stone: "stone_blue_oil.jpg",
  fabric: "fabric_red_oil.jpg",
  wood: "cypress_bark_oil.jpg",
  foliage: "cypress_foliage_oil.jpg",
  cypressFrond: "cypress_frond.png",
  grass0: "grass_tuft_0.png",
  grass1: "grass_tuft_1.png",
  grass2: "grass_tuft_2.png",
  grass3: "grass_tuft_3.png",
};

export function updatePainterlyGlobals(sunDir, dayFactor) {
  if (sunDir) _sunDirUniform.value.copy(sunDir).normalize();
  if (typeof dayFactor === "number" && Number.isFinite(dayFactor)) {
    _dayFactorUniform.value = Math.max(0, Math.min(1, dayFactor));
  }
}

let _loader = null;
function getLoader() {
  if (_loader) return _loader;
  if (typeof Image === "undefined" || typeof document === "undefined") return null;
  _loader = new THREE.TextureLoader();
  return _loader;
}

export function loadPainterlyTexture(key, opts = {}) {
  const cacheKey = `${key}_${opts.repeat ? opts.repeat.join("x") : "clamp"}`;
  if (_texCache.has(cacheKey)) return _texCache.get(cacheKey);

  const file = FILE_MAP[key] || FILE_MAP.ground;
  const loader = getLoader();
  let tex;
  if (loader) {
    tex = loader.load(ASSET_BASE + file);
  } else {
    tex = new THREE.DataTexture(new Uint8Array([140, 170, 210, 255]), 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
  }

  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  } else {
    tex.wrapS = opts.wrapS ?? THREE.ClampToEdgeWrapping;
    tex.wrapT = opts.wrapT ?? THREE.ClampToEdgeWrapping;
  }
  tex.userData.shared = true;
  _texCache.set(cacheKey, tex);
  return tex;
}

export function getOilSkyTexture() {
  return loadPainterlyTexture("sky", { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

export function getOilBrushTexture(kind = "ground", repeat = null) {
  const key = kind === "stone" ? "stone"
    : kind === "wood" ? "wood"
    : kind === "fabric" ? "fabric"
    : kind === "foliage" ? "foliage"
    : "ground";
  return loadPainterlyTexture(key, { repeat: repeat || (key === "ground" ? [8, 8] : [2, 2]) });
}

export function getOilGrassTuftTexture(variant = 0) {
  const idx = ((variant % 4) + 4) % 4;
  return loadPainterlyTexture("grass" + idx);
}

export function getOilCypressFrondTexture() {
  return loadPainterlyTexture("cypressFrond");
}

/**
 * Upgrades any Three.js material in-place to the unified Starry Pilgrimage Van Gogh oil-painting style:
 * real impasto oil texture + world-space painterly brushstroke modulation + warm-gold/cobalt rim light.
 */
export function upgradeMaterialToPainterly(mat, opts = {}) {
  if (!mat || !mat.isMaterial || mat.userData?._painterlyApplied) return mat;
  if (mat.isShaderMaterial || mat.isPointsMaterial || mat.isSpriteMaterial || mat.isLineBasicMaterial) return mat;

  const kind = opts.kind || "ground";
  const rimStrength = opts.rimStrength ?? 0.42;

  mat.userData = mat.userData || {};
  mat.userData._painterlyApplied = true;

  if (!opts.skipColorMap && !mat.map && ("map" in mat)) {
    const rep = opts.repeat || (kind === "ground" ? [6, 6] : kind === "stone" ? [2, 2] : [2, 2]);
    mat.map = getOilBrushTexture(kind, rep);
  }
  if (("bumpMap" in mat) && !mat.bumpMap) {
    mat.bumpMap = getOilBrushTexture(kind, [3, 3]);
    mat.bumpScale = opts.bumpScale ?? 0.08;
  }

  const prevCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = function (shader, renderer) {
    if (typeof prevCompile === "function") prevCompile.call(this, shader, renderer);
    shader.uniforms.uPainterlySunDir = _sunDirUniform;
    shader.uniforms.uPainterlyRim = { value: rimStrength };
    shader.uniforms.uPainterlyBrushAmp = { value: opts.brushAmp ?? 0.14 };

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
          uniform float uPainterlyRim;
          uniform float uPainterlyBrushAmp;
          varying vec3 vPaintWPos;
          varying vec3 vPaintWNrm;
        `)
        .replace("#include <dithering_fragment>", `
          // World-space directional impasto oil-stroke tonal ripple (works even on vertex-colored terrain!)
          float pStroke = sin(vPaintWPos.x * 2.8 + sin(vPaintWPos.z * 1.9 + vPaintWPos.y * 2.2) * 1.6)
                        * cos(vPaintWPos.z * 2.4 - vPaintWPos.x * 1.3);
          gl_FragColor.rgb *= (1.0 + pStroke * uPainterlyBrushAmp);

          // Starry Pilgrimage warm golden moonlight rim + deep ultramarine shadow rim
          vec3 pV = normalize(cameraPosition - vPaintWPos);
          vec3 pN = normalize(vPaintWNrm);
          float pRim = pow(1.0 - max(0.0, dot(pN, pV)), 2.3);
          float pLit = smoothstep(-0.15, 0.85, dot(pN, normalize(uPainterlySunDir)));
          gl_FragColor.rgb += vec3(1.0, 0.78, 0.28) * pRim * pLit * uPainterlyRim;
          gl_FragColor.rgb += vec3(0.08, 0.30, 0.72) * pRim * (1.0 - pLit) * (uPainterlyRim * 0.60);
          #include <dithering_fragment>
        `);
    }
  };
  mat.needsUpdate = true;
  return mat;
}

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
