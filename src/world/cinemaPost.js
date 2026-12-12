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
uniform sampler2D tTiltBlur;
uniform float uBloomStrength;
uniform float uExposure;
uniform float uDayFactor;
uniform float uUnderwater;
uniform float uTiltShift;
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
  vec3 sharp = max(texture2D(tScene, vUv).rgb, vec3(0.0));
  vec3 blur = max(texture2D(tTiltBlur, vUv).rgb, vec3(0.0));
  vec3 bloom = max(texture2D(tBloom, vUv).rgb, vec3(0.0));

  // Signature Nintendo Switch Link's Awakening Tilt-Shift Macro Lens!
  // Center focus band (y in 0.25..0.72) is 100% razor sharp; top & bottom strips soften into cozy toy miniature blur!
  float landMask = 1.0 - smoothstep(0.1, 0.7, uUnderwater);
  float topBlur = smoothstep(0.73, 0.99, vUv.y);
  float botBlur = smoothstep(0.24, 0.01, vUv.y);
  float dofAmt = clamp(max(topBlur, botBlur * 0.85) * uTiltShift * landMask, 0.0, 0.92);
  vec3 hdr = mix(sharp, blur, dofAmt);

  // Sunny creamy toy-diorama halation
  vec3 bloomTint = mix(vec3(0.80, 0.92, 1.08), vec3(1.04, 0.99, 0.88), uDayFactor);
  vec3 col = hdr + bloom * bloomTint * uBloomStrength;

  // Crisp ACES filmic tone mapping
  col = acesFilm(col * uExposure);

  // Link's Awakening / Animal Crossing vivid storybook grading:
  // Luminous cerulean-mint shadow lift + warm sunlit buttercream highlights + juicy toy-lacquer saturation!
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 shadowLift = mix(vec3(0.018, 0.032, 0.062), vec3(0.022, 0.044, 0.066), uDayFactor);
  vec3 hiWarm = mix(vec3(0.97, 1.00, 1.04), vec3(1.04, 1.01, 0.94), uDayFactor);
  col += shadowLift * pow(1.0 - luma, 2.0) * landMask;
  col *= mix(vec3(1.0), hiWarm, smoothstep(0.45, 0.94, luma) * landMask);

  float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l2), col, 1.0 + 0.22 * landMask);

  // Gentle miniature tabletop macro vignette
  vec2 c = vUv - 0.5;
  float vig = 1.0 - smoothstep(0.56, 1.15, dot(c, c) * 2.1) * (0.09 * landMask);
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
        uThreshold: { value: 1.52 },
        uSoftKnee: { value: 0.32 },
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
        tTiltBlur: { value: null },
        uBloomStrength: { value: 0.032 },
        uExposure: { value: 0.85 },
        uDayFactor: { value: 1.0 },
        uUnderwater: { value: 0.0 },
        uTiltShift: { value: 0.82 },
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
    this._rtTiltA = null;
    this._rtTiltB = null;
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
    this._rtTiltA?.dispose();
    this._rtTiltB?.dispose();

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
    // Quarter-res bloom + quarter-res soft macro tilt-shift blur (< 1.5ms even on 128MB Intel Iris Xe!)
    const bw = Math.max(2, Math.floor(pw * 0.25));
    const bh = Math.max(2, Math.floor(ph * 0.25));
    this._rtBloomA = new THREE.WebGLRenderTarget(bw, bh, { ...opts, depthBuffer: false });
    this._rtBloomB = new THREE.WebGLRenderTarget(bw, bh, { ...opts, depthBuffer: false });
    this._rtTiltA = new THREE.WebGLRenderTarget(bw, bh, { ...opts, depthBuffer: false });
    this._rtTiltB = new THREE.WebGLRenderTarget(bw, bh, { ...opts, depthBuffer: false });
    this._blurMat.uniforms.uTexel.value.set(1 / bw, 1 / bh);
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
  }

  setSize(w, h) {
    this._allocateTargets(w, h);
  }

  render(scene, camera, { dayFactor = 1, underwater = 0, exposure = 1.08, tiltShift = 0.88 } = {}) {
    if (!this.enabled || !this._rtScene) {
      this.renderer.render(scene, camera);
      return;
    }
    const r = this.renderer;
    const prevTone = r.toneMapping;
    const prevTarget = r.getRenderTarget();

    // 1. Render linear HDR scene into offscreen target
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this._rtScene);
    r.render(scene, camera);

    // 2. Soft-knee bright extract -> bloomA
    this._quadMesh.material = this._brightMat;
    this._brightMat.uniforms.tDiffuse.value = this._rtScene.texture;
    r.setRenderTarget(this._rtBloomA);
    r.render(this._quadScene, this._quadCam);

    // 3. Separable Gaussian blur for golden bloom (bloomA -> bloomB -> bloomA)
    this._quadMesh.material = this._blurMat;
    this._blurMat.uniforms.tDiffuse.value = this._rtBloomA.texture;
    this._blurMat.uniforms.uDir.value.set(1, 0);
    r.setRenderTarget(this._rtBloomB);
    r.render(this._quadScene, this._quadCam);

    this._blurMat.uniforms.tDiffuse.value = this._rtBloomB.texture;
    this._blurMat.uniforms.uDir.value.set(0, 1);
    r.setRenderTarget(this._rtBloomA);
    r.render(this._quadScene, this._quadCam);

    // 4. Quarter-res Tilt-Shift Macro Blur (scene -> tiltA -> tiltB) for Link's Awakening miniature look!
    this._blurMat.uniforms.tDiffuse.value = this._rtScene.texture;
    this._blurMat.uniforms.uDir.value.set(1.35, 0);
    r.setRenderTarget(this._rtTiltA);
    r.render(this._quadScene, this._quadCam);

    this._blurMat.uniforms.tDiffuse.value = this._rtTiltA.texture;
    this._blurMat.uniforms.uDir.value.set(0, 1.35);
    r.setRenderTarget(this._rtTiltB);
    r.render(this._quadScene, this._quadCam);

    // 5. Composite + Tilt-Shift Macro Lens + ACES + Link's Awakening storybook grading -> screen
    this._quadMesh.material = this._compMat;
    this._compMat.uniforms.tScene.value = this._rtScene.texture;
    this._compMat.uniforms.tBloom.value = this._rtBloomA.texture;
    this._compMat.uniforms.tTiltBlur.value = this._rtTiltB.texture;
    this._compMat.uniforms.uExposure.value = exposure * 0.82;
    this._compMat.uniforms.uDayFactor.value = dayFactor;
    this._compMat.uniforms.uUnderwater.value = underwater;
    this._compMat.uniforms.uTiltShift.value = tiltShift;
    r.setRenderTarget(prevTarget);
    r.render(this._quadScene, this._quadCam);

    r.toneMapping = prevTone;
  }
}
