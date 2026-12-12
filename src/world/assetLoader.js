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
const cache = new Map();

function ensureSRGB(tex) {
  if (tex && tex.colorSpace !== THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
  }
}

function stylizeModel(root, { toon = false } = {}) {
  const gradientMap = getToonGradient();
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const oldMat = obj.material;
    if (!oldMat) return;
    const enhance = (m) => {
      // VISUAL_P1-1: Kenney "colormap" albedo atlases are sRGB — make it explicit (no washed-out GLBs).
      ensureSRGB(m.map);
      ensureSRGB(m.emissiveMap);
      if (toon) {
        return enhanceStylizedMaterial(new THREE.MeshToonMaterial({
          color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
          map: m.map || null,
          gradientMap,
          side: m.side ?? THREE.FrontSide,
        }));
      }
      // Keep crisp PBR/stylized material, tune roughness for clean Wind Waker HD look
      const cloned = m.clone();
      if ("roughness" in cloned) cloned.roughness = Math.max(0.55, cloned.roughness ?? 0.75);
      if ("metalness" in cloned) cloned.metalness = Math.min(0.18, cloned.metalness ?? 0.05);
      // Unified warm-sun / cool-shadow + rim + contact AO (shares the Sky IBL fill with the world)
      return enhanceStylizedMaterial(cloned, { rim: 0.3, ao: 0.18, aoHeight: 0.6 });
    };
    obj.material = Array.isArray(oldMat) ? oldMat.map(enhance) : enhance(oldMat);
  });
}

/**
 * Loads a real sculpted .glb model from ./assets/models/kenney/<fileName> (or any path),
 * centers its XZ pivot, aligns bottom to y=0, and scales cleanly.
 */
export async function loadGLB(url, { targetHeight = null, targetLength = null, scale = null, scaleX = 1, toon = false, rotY = 0, preservePivot = false } = {}) {
  const cacheKey = `${url}|${targetHeight}|${targetLength}|${scale}|${scaleX}|${toon}|${rotY}|${preservePivot}`;
  if (cache.has(cacheKey)) {
    const cached = cache.get(cacheKey);
    if (!cached) return null;
    const cloned = cloneSkinned(cached);
    cloned.userData.animations = cached.userData.animations || [];
    return cloned;
  }
  try {
    const gltf = await loader.loadAsync(url);
    const model = gltf.scene;
    stylizeModel(model, { toon });
    if (rotY) model.rotation.y = rotY;
    model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    let s = scale ?? 1;
    if (targetHeight && size.y > 0.001) s = targetHeight / size.y;
    else if (targetLength && Math.max(size.x, size.z) > 0.001) s = targetLength / Math.max(size.x, size.z);

    model.scale.set(model.scale.x * s * scaleX, model.scale.y * s, model.scale.z * s);
    if (!preservePivot) {
      model.position.set(-center.x * s * scaleX, -box.min.y * s, -center.z * s);
    }

    const wrapper = new THREE.Group();
    wrapper.add(model);
    wrapper.userData.animations = gltf.animations || [];
    cache.set(cacheKey, wrapper);
    const cloned = cloneSkinned(wrapper);
    cloned.userData.animations = wrapper.userData.animations;
    return cloned;
  } catch (err) {
    console.warn("GLB load skipped:", url, err?.message || err);
    cache.set(cacheKey, null);
    return null;
  }
}

export function loadOptionalGLB(url, opts = {}) {
  return loadGLB(url, opts);
}
