// GLB / glTF 3D Asset Loader for real sculpted Kenney CC0 & external models.
// Preserves textures & stylized shading with Nintendo/Zelda Switch-like vibrant lighting.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { getToonGradient } from "../core/scene.js";
import { enhanceStylizedMaterial } from "./stylizedMaterials.js";

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

// Deduplicated caches:
// 1) rawGltfPromises: every unique `.glb` URL is fetched & Meshopt/WebP decoded AT MOST ONCE!
// 2) templatePromises: stylized base templates (independent of per-instance `scale`/`scaleX`)
//    share GPU geometries, textures & compiled shaders across all instances!
const rawGltfPromises = new Map();
const templatePromises = new Map();

// Limit concurrent network + Meshopt/WebP decode pressure so 30+ unique GLBs never stall frame 0
const MAX_CONCURRENT_GLB_DECODES = 4;
let _activeDecodes = 0;
const _decodeQueue = [];

function enqueueDecode(taskFn) {
  return new Promise((resolve, reject) => {
    const run = () => {
      _activeDecodes++;
      Promise.resolve()
        .then(taskFn)
        .then(resolve, reject)
        .finally(() => {
          _activeDecodes = Math.max(0, _activeDecodes - 1);
          if (_decodeQueue.length > 0 && _activeDecodes < MAX_CONCURRENT_GLB_DECODES) {
            const next = _decodeQueue.shift();
            if (next) next();
          }
        });
    };
    if (_activeDecodes < MAX_CONCURRENT_GLB_DECODES) run();
    else _decodeQueue.push(run);
  });
}

// Small/clutter props never need expensive shadow-map draws (they still receive crisp shadows!)
const NO_CAST_SHADOW_URL_RE = /(wildflower|lush_bush|wooden_fence|wheat_sheaf|wooden_bench|farm_supply|cargo_crates|beach_parasol|street_lamp|sea_reef_boulder)/i;

function ensureSRGB(tex) {
  if (tex && tex.colorSpace !== THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
  }
}

function stylizeModel(root, { toon = false, castShadow = true, receiveShadow = true, isDioramaToy = false } = {}) {
  const gradientMap = getToonGradient();
  const matCache = new Map();
  let hasSkinned = false;
  root.traverse((obj) => {
    if (obj.isSkinnedMesh) hasSkinned = true;
    if (!obj.isMesh) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;
    const oldMat = obj.material;
    if (!oldMat) return;
    const enhance = (m) => {
      if (matCache.has(m)) return matCache.get(m);
      // VISUAL_P1-1: Kenney "colormap" albedo atlases are sRGB — make it explicit (no washed-out GLBs).
      ensureSRGB(m.map);
      ensureSRGB(m.emissiveMap);
      let out;
      if (toon) {
        out = enhanceStylizedMaterial(new THREE.MeshToonMaterial({
          color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
          map: m.map || null,
          gradientMap,
          side: m.side ?? THREE.FrontSide,
        }));
      } else {
        // Keep crisp PBR/stylized material, tune roughness for clean Wind Waker HD look
        const cloned = m.clone();
        // CRITICAL PERF GUARD: Never allow glTF KHR_materials_transmission to trigger Three.js's
        // full-scene hidden 2nd render pass (renderTransmissionPass) which doubles ALL draw calls & tris!
        if ("transmission" in cloned && cloned.transmission > 0) {
          cloned.transmission = 0;
          cloned.thickness = 0;
          if ("transmissionMap" in cloned) cloned.transmissionMap = null;
          if ("attenuationDistance" in cloned) cloned.attenuationDistance = Infinity;
        }
        // Convert opaque-alpha foliage/decal BLEND cards into crisp alphaTest cutout (eliminates 2-pass DoubleSide overdraw!)
        const matName = String(cloned.name || "");
        if (
          cloned.transparent &&
          cloned.map &&
          (cloned.opacity ?? 1) >= 0.95 &&
          !/(glass|window|water|crystal|glow|lamp|lantern|beam|halo|aura|smoke|cloud|mist|steam)/i.test(matName)
        ) {
          cloned.transparent = false;
          cloned.alphaTest = Math.max(cloned.alphaTest || 0, 0.42);
          cloned.depthWrite = true;
        }
        if (isDioramaToy) {
          // Convert heavy clearcoat MeshPhysicalMaterial -> blazing-fast glossy MeshStandardMaterial
          // (keeps 100% of glossy Nintendo painted-wood sheen & vertex colors while eliminating 5x D3D11 clearcoat shader stalls!)
          const fastMat = cloned.isMeshPhysicalMaterial
            ? new THREE.MeshStandardMaterial({
                name: cloned.name,
                color: cloned.color ? cloned.color.clone() : new THREE.Color(0xffffff),
                vertexColors: Boolean(cloned.vertexColors),
                map: cloned.map || null,
                emissive: cloned.emissive ? cloned.emissive.clone() : new THREE.Color(0x000000),
                emissiveMap: cloned.emissiveMap || null,
                emissiveIntensity: cloned.emissiveIntensity ?? 1.0,
                roughness: Math.max(0.18, (cloned.roughness ?? 0.42) * 0.88),
                metalness: cloned.metalness ?? 0.0,
                envMapIntensity: 0.76,
                side: cloned.side ?? THREE.FrontSide,
              })
            : cloned;
          if ("envMapIntensity" in fastMat) fastMat.envMapIntensity = 0.76;
          out = enhanceStylizedMaterial(fastMat, { rim: 0.24, ao: 0.26, aoHeight: 0.85 });
        } else {
          if ("roughness" in cloned) cloned.roughness = Math.max(0.55, cloned.roughness ?? 0.75);
          if ("metalness" in cloned) cloned.metalness = Math.min(0.18, cloned.metalness ?? 0.05);
          // Unified warm-sun / cool-shadow + rim + contact AO (shares the Sky IBL fill with the world)
          out = enhanceStylizedMaterial(cloned, { rim: 0.3, ao: 0.18, aoHeight: 0.6 });
        }
      }
      matCache.set(m, out);
      return out;
    };
    obj.material = Array.isArray(oldMat) ? oldMat.map(enhance) : enhance(oldMat);
  });
  return hasSkinned;
}

function fetchRawGltf(url) {
  if (rawGltfPromises.has(url)) return rawGltfPromises.get(url);
  const p = enqueueDecode(() => loader.loadAsync(url)).catch((err) => {
    console.warn("GLB load skipped:", url, err?.message || err);
    return null;
  });
  rawGltfPromises.set(url, p);
  return p;
}

function cloneTemplate(entry, scale, scaleX) {
  if (!entry || !entry.wrapper) return null;
  const cloned = entry.hasSkinned ? cloneSkinned(entry.wrapper) : entry.wrapper.clone(true);
  if (scale !== 1 || scaleX !== 1) {
    cloned.scale.set(scale * scaleX, scale, scale);
  }
  cloned.userData.animations = entry.animations || [];
  cloned.userData._hasSkinned = entry.hasSkinned;
  return cloned;
}

/**
 * Loads a real sculpted .glb model from ./assets/models/kenney/<fileName> (or any path),
 * deduplicates concurrent fetches/Meshopt decodes, shares GPU geometry/textures/shaders across
 * all clones, aligns bottom to y=0 (unless `preservePivot: true`), and scales cleanly.
 */
export async function loadGLB(
  url,
  {
    targetHeight = null,
    targetLength = null,
    scale = null,
    scaleX = 1,
    toon = false,
    rotY = 0,
    preservePivot = false,
    castShadow = null,
    receiveShadow = true,
  } = {}
) {
  const effectiveCastShadow = castShadow === null ? !NO_CAST_SHADOW_URL_RE.test(url) : Boolean(castShadow);
  // Base cache key excludes per-instance `scale`/`scaleX` so different scales share 1 GPU geometry + material set!
  const baseKey = `${url}|${targetHeight}|${targetLength}|${toon}|${rotY}|${preservePivot}|${effectiveCastShadow}|${receiveShadow}`;
  const reqScale = scale ?? 1;

  let entryPromise = templatePromises.get(baseKey);
  if (!entryPromise) {
    entryPromise = (async () => {
      const gltf = await fetchRawGltf(url);
      if (!gltf || !gltf.scene) return null;
      // Clone from raw scene only when multiple base variants share one raw URL
      let hasRawSkin = false;
      gltf.scene.traverse((o) => { if (o.isSkinnedMesh) hasRawSkin = true; });
      const model = hasRawSkin ? cloneSkinned(gltf.scene) : gltf.scene.clone(true);
      const hasSkinned = stylizeModel(model, {
        toon,
        castShadow: effectiveCastShadow,
        receiveShadow,
        isDioramaToy: url.includes("/diorama/"),
      });
      if (rotY) model.rotation.y = rotY;
      model.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      let normScale = 1;
      if (targetHeight && size.y > 0.001) normScale = targetHeight / size.y;
      else if (targetLength && Math.max(size.x, size.z) > 0.001) normScale = targetLength / Math.max(size.x, size.z);

      if (normScale !== 1) {
        model.scale.multiplyScalar(normScale);
      }
      if (!preservePivot) {
        model.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
      }

      const wrapper = new THREE.Group();
      wrapper.add(model);
      const animations = gltf.animations || [];
      wrapper.userData.animations = animations;
      return { wrapper, hasSkinned, animations };
    })();
    templatePromises.set(baseKey, entryPromise);
  }

  const entry = await entryPromise;
  return cloneTemplate(entry, reqScale, scaleX);
}

export function loadOptionalGLB(url, opts = {}) {
  return loadGLB(url, opts);
}
