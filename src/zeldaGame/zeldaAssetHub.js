// 《疯狂捉英鱼 / Crazy EngFish》— Zelda Reboot HQ GLB Asset Hub & Zero-Regression Visual Swapper
// - Loads Blender 5.3 sculpted GLBs from assets/hq/zelda_game/ asynchronously on Web high quality.
// - Preserves 100% of existing building colliders, interior enterability, removable roofGroups,
//   NPC anchors, and WeChat <= 4 MB fallback (assets/hq/ is excluded from WeChat base package).

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { isWechatMiniGame } from "../core/scene.js";
import { enhanceStylizedMaterial } from "../world/stylizedMaterials.js";
import { ZELDA_ASSETS } from "./zeldaPalette.js";

const _loader = new GLTFLoader();
const _rawCache = new Map();

function canLoadZeldaHQ() {
  if (isWechatMiniGame()) return false;
  // Skip in Node headless test runners (where fetch/DOM isn't serving local static files)
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  return true;
}

function stylizeZeldaMeshTree(root) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const hasVCol = Boolean(obj.geometry?.attributes?.color);
    const fixMat = (m) => {
      if (!m) return m;
      const cloned = m.clone();
      if (cloned.map) {
        cloned.map.colorSpace = THREE.SRGBColorSpace;
        cloned.map.anisotropy = 4;
        cloned.map.needsUpdate = true;
      }
      if (hasVCol) cloned.vertexColors = true;
      // Clean matte watercolor Zelda surface (zero plastic glare!)
      if ("roughness" in cloned) cloned.roughness = Math.max(0.78, cloned.roughness ?? 0.86);
      if ("metalness" in cloned) cloned.metalness = Math.min(0.35, cloned.metalness ?? 0.0);
      if ("envMapIntensity" in cloned) cloned.envMapIntensity = 0.52;
      // Emissive warm windows & lanterns skip dark AO so they glow gently into HDR bloom
      const isGlowing = cloned.emissive && (cloned.emissive.r + cloned.emissive.g + cloned.emissive.b) > 0.15;
      return enhanceStylizedMaterial(cloned, isGlowing
        ? { tint: 0.08, rim: 0.15, ao: 0.0 }
        : { tint: 0.30, rim: 0.34, ao: 0.14, aoHeight: 0.9 }
      );
    };
    obj.material = Array.isArray(obj.material) ? obj.material.map(fixMat) : fixMat(obj.material);
  });
}

/**
 * Loads a raw Blender-authored Zelda GLB preserving its EXACT Blender coordinates (no auto-recenter!),
 * so split building body + roof GLBs align with 0.000m precision to existing colliders!
 */
export async function loadZeldaExactGLB(url) {
  if (!canLoadZeldaHQ()) return null;
  if (_rawCache.has(url)) {
    const cached = await _rawCache.get(url);
    return cached ? cached.clone(true) : null;
  }
  const p = _loader
    .loadAsync(url)
    .then((gltf) => {
      const root = gltf.scene;
      stylizeZeldaMeshTree(root);
      return root;
    })
    .catch((err) => {
      console.warn("[ZeldaAssetHub] skip:", url, err?.message || err);
      return null;
    });
  _rawCache.set(url, p);
  const res = await p;
  return res ? res.clone(true) : null;
}

/**
 * Hides legacy primitive meshes inside `targetGroup` once the sculpted Blender GLB arrives,
 * while strictly keeping tagged non-mesh sub-objects (like NPC rigs, smoke points, contact shadows) intact!
 */
export function swapBuildingVisualSkin(targetGroup, glbUrl, { keepNames = [], onLoaded = null } = {}) {
  if (!targetGroup || !canLoadZeldaHQ()) return;
  loadZeldaExactGLB(glbUrl).then((model) => {
    if (!model || !targetGroup.parent) return;
    // Hide legacy primitive geometry children (keeping NPC animals, smoke, contact shadows & colliders intact!)
    for (const child of targetGroup.children) {
      if (child.userData?.keepOnZeldaSwap) continue;
      if (child.name === "chimney_smoke_puffs" || child.name === "contact_shadow") continue;
      if (keepNames.includes(child.name)) continue;
      child.visible = false;
    }
    model.name = `zelda_hq_${glbUrl.split("/").pop()}`;
    model.userData.keepOnZeldaSwap = true;
    targetGroup.add(model);
    if (typeof onLoaded === "function") onLoaded(model);
  });
}

/**
 * Attaches a Blender-sculpted Zelda prop or landmark onto `parent` with exact transform.
 * Optionally hides a fallback Group/Mesh once the HQ GLB finishes loading.
 */
export function attachZeldaProp(parent, glbUrl, {
  x = 0, y = 0, z = 0,
  ry = 0, rx = 0, rz = 0,
  scale = 1,
  fallbackNode = null,
  castShadow = true,
  receiveShadow = true,
  onLoaded = null,
} = {}) {
  if (!parent || !canLoadZeldaHQ()) return;
  loadZeldaExactGLB(glbUrl).then((model) => {
    if (!model || !parent.parent) return;
    model.position.set(x, y, z);
    model.rotation.set(rx, ry, rz);
    if (Array.isArray(scale)) model.scale.set(scale[0], scale[1], scale[2]);
    else model.scale.setScalar(scale);
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = castShadow;
        o.receiveShadow = receiveShadow;
      }
    });
    if (fallbackNode) fallbackNode.visible = false;
    parent.add(model);
    if (typeof onLoaded === "function") onLoaded(model);
  });
}

/**
 * Upgrades Sunlight Island with scenic Zelda Wind-Waker / BotW landmarks:
 * - Rotating seaside Windmill perched on the west grassy bluff
 * - Welcoming Harbor Archway at the top of the pier stairs
 * - Striped Lurelin Village beach parasols on the sunny sandy cove
 * - Distant Hyrule sea arches & emerald sea stacks framing the ocean horizon!
 */
export function populateZeldaSunlightScenics(root, sampleTerrainFn, { l1Y = 0.95, l2Y = 2.80 } = {}) {
  if (!root || !canLoadZeldaHQ()) return null;
  const animRefs = { windmillBlades: null };

  // 1. Welcoming Coastal Harbor Archway straddling the top of the front pier stairs (z=30.4, clears 5.8m stairs!)
  attachZeldaProp(root, ZELDA_ASSETS.harborArch, { x: 0, y: l2Y - 0.04, z: 30.2, scale: 1.04 });

  // 2. Windfall / Outset Island Windmill Tower framed cleanly on the sunlit west-northwest coastal bluff
  //    (sits clearly visible left of the Teahouse & Lighthouse with full spinning canvas sails against blue sky!)
  const wmX = -24.8, wmZ = 1.5;
  const wmH = sampleTerrainFn ? sampleTerrainFn(wmX, wmZ) : { y: l2Y };
  const wmY = wmH?.valid ? wmH.y - 0.12 : l2Y - 0.12;
  const wmGrp = new THREE.Group();
  wmGrp.name = "zelda_windmill_group";
  wmGrp.position.set(wmX, wmY, wmZ);
  wmGrp.rotation.y = 0.68; // faces sun, pier & central plaza!
  root.add(wmGrp);
  attachZeldaProp(wmGrp, ZELDA_ASSETS.windmillBase, { x: 0, y: 0, z: 0, scale: 1.24 });
  attachZeldaProp(wmGrp, ZELDA_ASSETS.windmillBlades, {
    x: 0, y: 7.25 * 1.24, z: 1.88 * 1.24, scale: 1.24,
    onLoaded: (m) => { animRefs.windmillBlades = m; },
  });

  // 3. Sunny Lurelin Village striped beach parasols along the warm south-west & south-east beaches
  const parasols = [
    [-16.8, l1Y, 34.5, 0.3],
    [16.5, l1Y, 33.8, -0.4],
    [22.0, l1Y, 29.8, 0.8],
  ];
  for (const [px, py, pz, ry] of parasols) {
    attachZeldaProp(root, ZELDA_ASSETS.parasol, { x: px, y: py - 0.06, z: pz, ry, scale: 1.1 });
  }

  // 4. Distant Hyrule Ocean Horizon Silhouettes (165m–310m away, strictly visual beyond island perimeter,
  //    blending softly into the sunlit sky-blue aerial perspective fog!)
  const horizonGroup = new THREE.Group();
  horizonGroup.name = "zelda_horizon_silhouettes";
  root.add(horizonGroup);
  // Dramatic natural stone sea arch on the northeast ocean horizon
  attachZeldaProp(horizonGroup, ZELDA_ASSETS.seaArch, {
    x: 138, y: -0.5, z: -165, ry: -0.62, scale: 1.55, castShadow: false, receiveShadow: false,
  });
  // Second distant sea arch to the far west-northwest
  attachZeldaProp(horizonGroup, ZELDA_ASSETS.seaArch, {
    x: -185, y: -0.5, z: -135, ry: 0.78, scale: 1.35, castShadow: false, receiveShadow: false,
  });
  // Towering emerald-crowned Hyrule sea-stacks ringing the outer horizon
  const spires = [
    [-142, -210, 0.4, 1.45],
    [48, -255, 1.9, 1.85],
    [215, -62, 2.5, 1.30],
    [-225, 25, 0.9, 1.25],
  ];
  for (const [sx, sz, ry, sc] of spires) {
    attachZeldaProp(horizonGroup, ZELDA_ASSETS.seaSpire, {
      x: sx, y: -0.8, z: sz, ry, scale: sc, castShadow: false, receiveShadow: false,
    });
  }

  return animRefs;
}

export { ZELDA_ASSETS };
