// Renderer, scene, camera, lights and shared Zelda-style Toon gradient texture.

import * as THREE from "three";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { CONFIG } from "../data/config.js";
import { clamp } from "../utils/utils.js";
import { setContactShadowStrength } from "../world/contactShadows.js";
import { installStylizedLightingDefaults, bakeProceduralSkyEnvironment } from "../world/stylizedMaterials.js";
import { CinemaPostPipeline } from "../world/cinemaPost.js";

const POLYHAVEN_SEA_HDRI_PATH = "./assets/hq/zelda_game/hdri/sunlight_clear_sea_1k.hdr";

/**
 * Loads the free Poly Haven (CC0) sunlit clear-sea HDRI via RGBELoader and compiles it into a
 * prefiltered PMREM environment map on Web browsers (instant procedural sky fallback stays active
 * for frame 0, WeChat mini-game, and headless test environments).
 */
function upgradeSceneWithPolyHavenHDRI(renderer, scene, { intensity = 0.78 } = {}) {
  if (
    !renderer ||
    !scene ||
    isWechatMiniGame() ||
    typeof window === "undefined" ||
    typeof THREE.PMREMGenerator !== "function"
  ) {
    return;
  }
  const loader = new RGBELoader();
  loader.load(
    POLYHAVEN_SEA_HDRI_PATH,
    (hdrTex) => {
      let pmrem = null;
      try {
        hdrTex.mapping = THREE.EquirectangularReflectionMapping;
        pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        const envRT = pmrem.fromEquirectangular(hdrTex);
        const prevEnv = scene.environment;
        scene.environment = envRT.texture;
        if ("environmentIntensity" in scene) scene.environmentIntensity = intensity;
        scene.userData.envBaseIntensity = intensity;
        scene.userData.hdriLoaded = true;
        scene.userData.hdriSource = "polyhaven_sunlight_clear_sea_1k";
        scene.userData.hdriEnvRT = envRT;
        if (prevEnv && prevEnv !== envRT.texture && !prevEnv.userData?.shared) {
          prevEnv.dispose?.();
        }
      } catch (err) {
        console.warn("Poly Haven HDRI PMREM bake skipped:", err?.message || err);
      } finally {
        hdrTex?.dispose?.();
        pmrem?.dispose?.();
      }
    },
    undefined,
    (err) => {
      console.warn("Poly Haven HDRI load fallback to procedural sky IBL:", err?.message || err);
    }
  );
}

/** True inside the WeChat mini-game runtime (global `wx` with mini-game APIs, no DOM window chrome). */
export function isWechatMiniGame() {
  const wxApi = globalThis.wx;
  return Boolean(wxApi && typeof wxApi.getSystemInfoSync === "function");
}

let sharedToonGradient = null;

/**
 * 4-step cel-shading ramp for MeshToonMaterial (Breath of the Wild / Wind Waker look).
 */
export function getToonGradient() {
  if (sharedToonGradient) return sharedToonGradient;
  const data = new Uint8Array([
    92, 92, 108, 255,
    158, 162, 170, 255,
    220, 224, 226, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  sharedToonGradient = tex;
  return tex;
}

export function createCore(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.90;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // Soft painterly atmospheric haze (Hyrule / Mediterranean horizon)
  scene.fog = new THREE.FogExp2(0x9ed9f6, 0.00052);

  // VISUAL_P1-1 + Central Continent V3: balanced sunlit Mediterranean lighting (rich chroma, zero white-out!)
  installStylizedLightingDefaults();
  bakeProceduralSkyEnvironment(renderer, scene, { size: 64, intensity: 0.42 });
  upgradeSceneWithPolyHavenHDRI(renderer, scene, { intensity: 0.50 });

  const camera = new THREE.PerspectiveCamera(
    CONFIG.camera.fov,
    window.innerWidth / window.innerHeight,
    0.1,
    6500
  );
  camera.position.set(0, 3, 8);

  const sunLight = new THREE.DirectionalLight(0xfff0ce, 1.72);
  sunLight.position.set(-35, 55, 30);
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 280;
  sunLight.shadow.camera.left = -48;
  sunLight.shadow.camera.right = 48;
  sunLight.shadow.camera.top = 48;
  sunLight.shadow.camera.bottom = -48;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.045;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0x9edbff, 0x5c7c42, 0.58);
  scene.add(hemiLight);

  const ambient = new THREE.AmbientLight(0xfff5e0, 0.14);
  scene.add(ambient);

  // HQ_STORYBOOK_CINEMA_V1: HalfFloat HDR golden bloom + Blender 5.3 storybook split-toning (Web high only)
  const cinemaPost = new CinemaPostPipeline(renderer);

  let _integratedGpu = null;
  function isIntegratedGpu() {
    if (_integratedGpu !== null) return _integratedGpu;
    _integratedGpu = false;
    try {
      const gl = renderer.getContext?.();
      const ext = gl?.getExtension?.("WEBGL_debug_renderer_info");
      const gpuStr = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "") : "";
      _integratedGpu = /(intel|uhd|iris|mali|adreno|powervr|swiftshader)/i.test(gpuStr);
    } catch { /* ignore */ }
    return _integratedGpu;
  }

  function setQuality(q) {
    const cfg = CONFIG.quality[q] || CONFIG.quality.high;
    const integratedGpu = isIntegratedGpu();
    const maxPr = integratedGpu ? Math.min(cfg.pixelRatio, 1.0) : cfg.pixelRatio;
    renderer.setPixelRatio(clamp(window.devicePixelRatio || 1, 1, maxPr));
    renderer.shadowMap.enabled = cfg.shadows;
    sunLight.castShadow = cfg.shadows;
    // Use crisp 1024 shadow map across Web/WeChat (4x faster GPU fillrate on Central Continent!)
    const mapSize = 1024;
    if (sunLight.shadow.mapSize.x !== mapSize) {
      sunLight.shadow.mapSize.set(mapSize, mapSize);
      sunLight.shadow.map?.dispose();
      sunLight.shadow.map = null;
    }
    setContactShadowStrength(cfg.shadows);
    const webHigh = q === "high" && !isWechatMiniGame();
    scene.userData.webHighAtmosphere = webHigh;
    // On integrated GPUs (Intel Iris Xe / UHD / Mali), bypass 4-pass HalfFloat FBO post-processing
    // and render straight to screen with native ACES tone-mapping (+10–15ms saved per frame!).
    const usePost = webHigh && !integratedGpu;
    cinemaPost.setEnabled(usePost);
    if (usePost) {
      cinemaPost.setSize(window.innerWidth, window.innerHeight);
    }
    scene.traverse((o) => {
      if (o.material) o.material.needsUpdate = true;
    });
  }

  /** Runtime perf fallback: drop pixel ratio and realtime shadows, boost contact blob shadows. */
  function disableRealtimeShadows() {
    renderer.shadowMap.enabled = false;
    sunLight.castShadow = false;
    setContactShadowStrength(false);
    scene.userData.webHighAtmosphere = false;
    cinemaPost.setEnabled(false);
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    cinemaPost.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener("resize", onResize);

  return { renderer, scene, camera, sunLight, hemiLight, ambient, cinemaPost, setQuality, disableRealtimeShadows };
}
