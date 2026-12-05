// Renderer, scene, camera, lights, shared Toon gradient & 1:1 Starry Pilgrimage half-res Bloom + Van Gogh Color Grading pass.

import * as THREE from "three";
import { CONFIG } from "../data/config.js";
import { clamp } from "../utils/utils.js";

let sharedToonGradient = null;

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
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x8ad9f5, 0.0014);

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

  // ART_LIGHTING_CONFIG: cool blue sky fill + lifted blue-violet ground bounce (no pure black shadows!)
  const hemiLight = new THREE.HemisphereLight(0x789bcb, 0x344d78, 0.88);
  scene.add(hemiLight);

  const ambient = new THREE.AmbientLight(0x789bcb, 0.32);
  scene.add(ambient);

  // 1:1 Starry Pilgrimage Lightweight Half-Res Multi-Pass Bloom + Van Gogh Color Grading Pipeline
  let bloomEnabled = true;
  const rtOpts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat };
  let rtW = Math.max(256, Math.floor(window.innerWidth * Math.min(window.devicePixelRatio || 1, 1.5)));
  let rtH = Math.max(144, Math.floor(window.innerHeight * Math.min(window.devicePixelRatio || 1, 1.5)));
  const sceneRT = new THREE.WebGLRenderTarget(rtW, rtH, rtOpts);
  const bloomRT1 = new THREE.WebGLRenderTarget(Math.max(192, rtW >> 1), Math.max(108, rtH >> 1), rtOpts);
  const bloomRT2 = new THREE.WebGLRenderTarget(Math.max(192, rtW >> 1), Math.max(108, rtH >> 1), rtOpts);
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postQuad = new THREE.PlaneGeometry(2, 2);

  const brightMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: sceneRT.texture } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        float lum = dot(c, vec3(0.299, 0.587, 0.114));
        float warm = max(0.0, c.r - c.b * 0.55);
        float w = smoothstep(0.72, 1.06, lum + warm * 0.30);
        gl_FragColor = vec4(c * w, 1.0);
      }
    `,
  });

  const blurMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uTexel: { value: new THREE.Vector2(1 / bloomRT1.width, 1 / bloomRT1.height) },
      uDir: { value: new THREE.Vector2(1, 0) },
    },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uTexel;
      uniform vec2 uDir;
      varying vec2 vUv;
      void main() {
        vec2 st = uDir * uTexel * 2.0;
        vec3 col = texture2D(tDiffuse, vUv).rgb * 0.227027;
        col += (texture2D(tDiffuse, vUv + st * 1.0).rgb + texture2D(tDiffuse, vUv - st * 1.0).rgb) * 0.1945946;
        col += (texture2D(tDiffuse, vUv + st * 2.0).rgb + texture2D(tDiffuse, vUv - st * 2.0).rgb) * 0.1216216;
        col += (texture2D(tDiffuse, vUv + st * 3.0).rgb + texture2D(tDiffuse, vUv - st * 3.0).rgb) * 0.054054;
        col += (texture2D(tDiffuse, vUv + st * 4.0).rgb + texture2D(tDiffuse, vUv - st * 4.0).rgb) * 0.016216;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const compMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: sceneRT.texture },
      tBloom: { value: bloomRT1.texture },
    },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tScene;
      uniform sampler2D tBloom;
      varying vec2 vUv;
      void main() {
        vec3 col = texture2D(tScene, vUv).rgb;
        vec3 bloom = texture2D(tBloom, vUv).rgb;
        // Controlled Bloom (CHARACTER_LIGHT_CONFIG: never swallows character hat or outlines!)
        col += bloom * 0.30;
        float luma = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(luma), col, 1.14);
        col += vec3(-0.010, 0.004, 0.024) * (1.0 - smoothstep(0.0, 0.42, luma));
        col += vec3(0.020, 0.012, -0.008) * smoothstep(0.68, 1.0, luma);
        vec2 d = vUv - 0.5;
        col *= clamp(1.0 - dot(d, d) * 0.44, 0.74, 1.0);
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `,
  });

  const postBright = new THREE.Scene(); postBright.add(new THREE.Mesh(postQuad, brightMat));
  const postBlur = new THREE.Scene(); postBlur.add(new THREE.Mesh(postQuad, blurMat));
  const postComp = new THREE.Scene(); postComp.add(new THREE.Mesh(postQuad, compMat));

  function renderScene() {
    if (!bloomEnabled) {
      renderer.render(scene, camera);
      return;
    }
    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, camera);

    renderer.setRenderTarget(bloomRT1);
    renderer.render(postBright, postCamera);

    blurMat.uniforms.tDiffuse.value = bloomRT1.texture;
    blurMat.uniforms.uDir.value.set(1, 0);
    renderer.setRenderTarget(bloomRT2);
    renderer.render(postBlur, postCamera);

    blurMat.uniforms.tDiffuse.value = bloomRT2.texture;
    blurMat.uniforms.uDir.value.set(0, 1);
    renderer.setRenderTarget(bloomRT1);
    renderer.render(postBlur, postCamera);

    renderer.setRenderTarget(null);
    renderer.render(postComp, postCamera);
  }

  function resizePostTargets(w, h) {
    const pr = Math.min(renderer.getPixelRatio() || 1, 1.5);
    rtW = Math.max(256, Math.floor(w * pr));
    rtH = Math.max(144, Math.floor(h * pr));
    sceneRT.setSize(rtW, rtH);
    bloomRT1.setSize(Math.max(192, rtW >> 1), Math.max(108, rtH >> 1));
    bloomRT2.setSize(Math.max(192, rtW >> 1), Math.max(108, rtH >> 1));
    blurMat.uniforms.uTexel.value.set(1 / bloomRT1.width, 1 / bloomRT1.height);
  }

  function setQuality(q) {
    const cfg = CONFIG.quality[q] || CONFIG.quality.high;
    bloomEnabled = q !== "low";
    renderer.setPixelRatio(clamp(window.devicePixelRatio || 1, 1, cfg.pixelRatio));
    renderer.shadowMap.enabled = cfg.shadows;
    sunLight.castShadow = cfg.shadows;
    resizePostTargets(window.innerWidth, window.innerHeight);
    scene.traverse((o) => {
      if (o.material) o.material.needsUpdate = true;
    });
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    resizePostTargets(window.innerWidth, window.innerHeight);
  }
  window.addEventListener("resize", onResize);

  return { renderer, scene, camera, sunLight, hemiLight, ambient, setQuality, renderScene };
}
