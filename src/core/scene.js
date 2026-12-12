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
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // Soft painterly atmospheric haze (Hyrule / Mediterranean horizon)
  scene.fog = new THREE.FogExp2(0xaedff8, 0.00058);

  // VISUAL_P1-1 + Central Continent V2: unified stylized lighting + frame-0 procedural sky IBL
  // upgraded asynchronously to real free Poly Haven (CC0) Clear Sea HDRI PMREM on Web browsers.
  installStylizedLightingDefaults();
  bakeProceduralSkyEnvironment(renderer, scene, { size: 64, intensity: 0.55 });
  upgradeSceneWithPolyHavenHDRI(renderer, scene, { intensity: 0.78 });

  const camera = new THREE.PerspectiveCamera(
    CONFIG.camera.fov,
    window.innerWidth / window.innerHeight,
    0.1,
    6500
  );
  camera.position.set(0, 3, 8);

  const sunLight = new THREE.DirectionalLight(0xfff1d4, 2.15);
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

  const hemiLight = new THREE.HemisphereLight(0xbbe8ff, 0x7b8f56, 0.85);
  scene.add(hemiLight);

  const ambient = new THREE.AmbientLight(0xfff8ea, 0.28);
  scene.add(ambient);

  // HQ_STORYBOOK_CINEMA_V1: HalfFloat HDR golden bloom + Blender 5.3 storybook split-toning (Web high only)
  const cinemaPost = new CinemaPostPipeline(renderer);

  function setQuality(q) {
    const cfg = CONFIG.quality[q] || CONFIG.quality.high;
    renderer.setPixelRatio(clamp(window.devicePixelRatio || 1, 1, cfg.pixelRatio));
    renderer.shadowMap.enabled = cfg.shadows;
    sunLight.castShadow = cfg.shadows;
    // VISUAL_P0-3: 2048 shadow map only on Web "high"; WeChat mini-game / other tiers stay at 1024.
    const mapSize = q === "high" && !isWechatMiniGame() ? 2048 : 1024;
    if (sunLight.shadow.mapSize.x !== mapSize) {
      sunLight.shadow.mapSize.set(mapSize, mapSize);
      sunLight.shadow.map?.dispose();
      sunLight.shadow.map = null;
    }
    setContactShadowStrength(cfg.shadows);
    const webHigh = q === "high" && !isWechatMiniGame();
    scene.userData.webHighAtmosphere = webHigh;
    cinemaPost.setEnabled(webHigh);
    cinemaPost.setSize(window.innerWidth, window.innerHeight);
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
