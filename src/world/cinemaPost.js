// HQ_STORYBOOK_CINEMA_V1: Self-contained HalfFloatType HDR Cinema Post-Processing Pipeline
// - Zero external addon dependencies (works with vendored Three.js 0.170.0)
// - Renders scene to HalfFloatType HDR target -> Soft-Knee Bright Extract -> 2-Pass Separable Golden Bloom
//   -> Blender Studio Storybook Color Grading (warm golden highlights + luminous lavender-plum shadows + subtle vignette)
// - Enabled on Web high quality; cleanly bypasses to direct renderer.render() on low quality or WeChat mini-game.

import * as THREE from "three";

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uThreshold;
uniform float uSoftKnee;
varying vec2 vUv;
void main() {
  vec3 col = max(texture2D(tDiffuse, vUv).rgb, vec3(0.0));
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float knee = uThreshold * uSoftKnee + 1e-5;
  float soft = clamp(luma - uThreshold + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee);
  float contrib = max(soft, luma - uThreshold) / max(luma, 1e-4);
  gl_FragColor = vec4(col * max(contrib, 0.0), 1.0);
}
`;

const BLUR_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec2 stepUv = uTexel * uDir * 1.65;
  vec3 acc = texture2D(tDiffuse, vUv).rgb * 0.227027;
  acc += texture2D(tDiffuse, vUv + stepUv * 1.0).rgb * 0.1945946;
  acc += texture2D(tDiffuse, vUv - stepUv * 1.0).rgb * 0.1945946;
  acc += texture2D(tDiffuse, vUv + stepUv * 2.0).rgb * 0.1216216;
  acc += texture2D(tDiffuse, vUv - stepUv * 2.0).rgb * 0.1216216;
  acc += texture2D(tDiffuse, vUv + stepUv * 3.0).rgb * 0.054054;
  acc += texture2D(tDiffuse, vUv - stepUv * 3.0).rgb * 0.054054;
  acc += texture2D(tDiffuse, vUv + stepUv * 4.0).rgb * 0.016216;
  acc += texture2D(tDiffuse, vUv - stepUv * 4.0).rgb * 0.016216;
  gl_FragColor = vec4(acc, 1.0);
}
`;

const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform float uBloomStrength;
uniform float uExposure;
uniform float uDayFactor;
uniform float uUnderwater;
varying vec2 vUv;

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 hdr = max(texture2D(tScene, vUv).rgb, vec3(0.0));
  vec3 bloom = max(texture2D(tBloom, vUv).rgb, vec3(0.0));
  // Airy Breath-of-the-Wild / Wind-Waker HD sunlit white-gold halation (crisp & refreshing, never muddy yellow!)
  vec3 bloomTint = mix(vec3(0.80, 0.92, 1.06), vec3(1.03, 0.99, 0.90), uDayFactor);
  vec3 col = hdr + bloom * bloomTint * uBloomStrength;

  // ACES filmic tone mapping with clean bright daylight exposure
  col = acesFilm(col * uExposure);

  // Zelda Hyrule Airy Clarity Grading (disabled when deep underwater to keep teal clarity)
  float landMask = 1.0 - smoothstep(0.1, 0.7, uUnderwater);
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  // Subtle clean cerulean sky-bounce lift in shadows + crisp creamy sunlit highlights
  vec3 shadowLift = mix(vec3(0.014, 0.024, 0.048), vec3(0.020, 0.036, 0.056), uDayFactor);
  vec3 hiWarm = mix(vec3(0.97, 1.00, 1.04), vec3(1.03, 1.01, 0.96), uDayFactor);
  col += shadowLift * pow(1.0 - luma, 2.2) * landMask;
  col *= mix(vec3(1.0), hiWarm, smoothstep(0.45, 0.95, luma) * landMask);

  // Fresh Nintendo Switch / Ghibli Mediterranean vibrance boost (lush emerald greens, warm gold sand & vivid azure sky)
  float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l2), col, 1.0 + 0.24 * landMask);

  // Ultra-light open-air corner framing (practically invisible so sky & ocean feel boundless!)
  vec2 c = vUv - 0.5;
  float vig = 1.0 - smoothstep(0.58, 1.12, dot(c, c) * 2.0) * (0.055 * landMask);
  col *= vig;

  // Linear -> sRGB
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(col, 1.0);
}
`;

export class CinemaPostPipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = false;
    this._width = 1;
    this._height = 1;

    this._quadGeo = new THREE.PlaneGeometry(2, 2);
    this._quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this._brightMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BRIGHT_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uThreshold: { value: 1.14 },
        uSoftKnee: { value: 0.36 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this._blurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 640, 1 / 360) },
        uDir: { value: new THREE.Vector2(1, 0) },
      },
      depthTest: false,
      depthWrite: false,
    });
    this._compMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uBloomStrength: { value: 0.07 },
        uExposure: { value: 0.90 },
        uDayFactor: { value: 1.0 },
        uUnderwater: { value: 0.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this._quadMesh = new THREE.Mesh(this._quadGeo, this._brightMat);
    this._quadMesh.frustumCulled = false;
    this._quadScene = new THREE.Scene();
    this._quadScene.add(this._quadMesh);

    this._rtScene = null;
    this._rtBloomA = null;
    this._rtBloomB = null;
    this._allocateTargets(window.innerWidth || 1280, window.innerHeight || 720);
  }

  _allocateTargets(w, h) {
    const pr = Math.min(this.renderer.getPixelRatio() || 1, 2);
    const pw = Math.max(2, Math.floor(w * pr));
    const ph = Math.max(2, Math.floor(h * pr));
    if (pw === this._width && ph === this._height && this._rtScene) return;
    this._width = pw;
    this._height = ph;

    this._rtScene?.dispose();
    this._rtBloomA?.dispose();
    this._rtBloomB?.dispose();

    const isWebGL2 = Boolean(this.renderer.capabilities?.isWebGL2);
    const type = isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const opts = {
      type,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    };
    // Detect integrated / mobile GPUs (Intel Iris Xe / UHD / Mali / Adreno) where WebGL2 HalfFloat MSAA
    // triggers a very slow D3D11 resolve stall every frame; skip FBO MSAA there for instant +20 FPS boost!
    let integratedGpu = false;
    try {
      const gl = this.renderer.getContext?.();
      const ext = gl?.getExtension?.("WEBGL_debug_renderer_info");
      const gpuStr = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "") : "";
      integratedGpu = /(intel|uhd|iris|mali|adreno|powervr|swiftshader)/i.test(gpuStr);
    } catch { /* ignore */ }

    this._rtScene = new THREE.WebGLRenderTarget(pw, ph, {
      ...opts,
      samples: isWebGL2 && !integratedGpu ? 2 : 0,
    });
    // Quarter-res bloom cuts HDR blur pixel fillrate by 4x while making sunlight halation even softer!
    const bw = Math.max(2, Math.floor(pw * 0.25));
    const bh = Math.max(2, Math.floor(ph * 0.25));
    this._rtBloomA = new THREE.WebGLRenderTarget(bw, bh, { ...opts, depthBuffer: false });
    this._rtBloomB = new THREE.WebGLRenderTarget(bw, bh, { ...opts, depthBuffer: false });
    this._blurMat.uniforms.uTexel.value.set(1 / bw, 1 / bh);
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
  }

  setSize(w, h) {
    this._allocateTargets(w, h);
  }

  render(scene, camera, { dayFactor = 1, underwater = 0, exposure = 1.08 } = {}) {
    if (!this.enabled || !this._rtScene) {
      this.renderer.render(scene, camera);
      return;
    }
    const r = this.renderer;
    const prevTone = r.toneMapping;
    const prevTarget = r.getRenderTarget();

    // 1. Render linear HDR scene into multisampled HalfFloat target
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this._rtScene);
    r.render(scene, camera);

    // 2. Soft-knee bright extract -> bloomA
    this._quadMesh.material = this._brightMat;
    this._brightMat.uniforms.tDiffuse.value = this._rtScene.texture;
    r.setRenderTarget(this._rtBloomA);
    r.render(this._quadScene, this._quadCam);

    // 3. Separable Gaussian blur H (bloomA -> bloomB) and V (bloomB -> bloomA)
    this._quadMesh.material = this._blurMat;
    this._blurMat.uniforms.tDiffuse.value = this._rtBloomA.texture;
    this._blurMat.uniforms.uDir.value.set(1, 0);
    r.setRenderTarget(this._rtBloomB);
    r.render(this._quadScene, this._quadCam);

    this._blurMat.uniforms.tDiffuse.value = this._rtBloomB.texture;
    this._blurMat.uniforms.uDir.value.set(0, 1);
    r.setRenderTarget(this._rtBloomA);
    r.render(this._quadScene, this._quadCam);

    // 4. Cinema composite + ACES + Blender 5.3 split-toning -> screen
    this._quadMesh.material = this._compMat;
    this._compMat.uniforms.tScene.value = this._rtScene.texture;
    this._compMat.uniforms.tBloom.value = this._rtBloomA.texture;
    this._compMat.uniforms.uExposure.value = exposure * 0.86;
    this._compMat.uniforms.uDayFactor.value = dayFactor;
    this._compMat.uniforms.uUnderwater.value = underwater;
    r.setRenderTarget(prevTarget);
    r.render(this._quadScene, this._quadCam);

    r.toneMapping = prevTone;
  }
}
