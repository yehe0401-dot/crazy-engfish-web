// Renderer, scene, camera, lights and shared Zelda-style Toon gradient texture.

import * as THREE from "three";
import { CONFIG } from "../data/config.js";
import { clamp } from "../utils/utils.js";
import { setContactShadowStrength } from "../world/contactShadows.js";
import { installStylizedLightingDefaults, bakeProceduralSkyEnvironment } from "../world/stylizedMaterials.js";
import { CinemaPostPipeline } from "../world/cinemaPost.js";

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
  // Soft painterly atmospheric haze (Hyrule horizon)
  scene.fog = new THREE.FogExp2(0x9be2ea, 0.0014);

  // VISUAL_P1-1: unified stylized lighting (warm sun / cool shadow, Fresnel rim, contact AO)
  // + ONE lightweight PMREM env map baked from a procedural gradient sky (no HDR file, WeChat-safe).
  installStylizedLightingDefaults();
  bakeProceduralSkyEnvironment(renderer, scene, { size: 64, intensity: 0.5 });

  const camera = new THREE.PerspectiveCamera(
    CONFIG.camera.fov,
    window.innerWidth / window.innerHeight,
    0.1,
    5000
  );
  camera.position.set(0, 3, 8);

  const sunLight = new THREE.DirectionalLight(0xfff1d4, 2.15);
  sunLight.position.set(-35, 55, 30);
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 220;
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
