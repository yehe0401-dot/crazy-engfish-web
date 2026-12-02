// CREATION_ENGINE_V2 — Parametric Low-Poly Stylized 3D Asset Factory
// Generates recognizable, multi-part Three.js low-poly silhouettes matching Crazy EngFish art style.
// Zero flat cubes, zero text signs, unified ground pivot (y=0), lazy per-model spec generation.

/**
 * Parametric silhouette builders returning part arrays compatible with creationRenderer.js:
 *   { k, g: "sphere"|"box"|"cylinder"|"cone"|"torus"|"capsule"|"dodecahedron", d, p, s?, r?, tint }
 */
function buildQuadruped({ body = [0.28, 0.34, 1.3], headY = 0.58, headZ = -0.28, headR = 0.22, legH = 0.24, ear = "pointed", tail = "up", snout = 0.14, accent = 0xfff5e4, horn = false, antlers = false, mane = false, trunk = false, neckH = 0, spots = false, stripes = false, shell = false } = {}) {
  const parts = [
    { k: "body", g: "sphere", d: [body[0], 12, 10], p: [0, body[1], 0], s: [0.95, 0.9, body[2]], tint: "primary" },
    { k: "legFL", g: "cylinder", d: [0.055, 0.05, legH, 6], p: [-0.13, legH / 2, -0.18], tint: "primary" },
    { k: "legFR", g: "cylinder", d: [0.055, 0.05, legH, 6], p: [0.13, legH / 2, -0.18], tint: "primary" },
    { k: "legBL", g: "cylinder", d: [0.055, 0.05, legH, 6], p: [-0.13, legH / 2, 0.18], tint: "primary" },
    { k: "legBR", g: "cylinder", d: [0.055, 0.05, legH, 6], p: [0.13, legH / 2, 0.18], tint: "primary" },
  ];
  const hY = neckH > 0 ? body[1] + neckH : headY;
  const hZ = neckH > 0 ? -0.22 : headZ;
  if (neckH > 0) {
    parts.push({ k: "neck", g: "cylinder", d: [0.09, 0.12, neckH, 8], p: [0, body[1] + neckH * 0.45, -0.18], r: [0.22, 0, 0], tint: "primary" });
  }
  parts.push({ k: "head", g: "sphere", d: [headR, 12, 10], p: [0, hY, hZ], tint: "primary" });
  if (snout > 0) {
    parts.push({ k: "snout", g: "sphere", d: [snout, 8, 6], p: [0, hY - 0.04, hZ - headR * 0.85], s: [1.1, 0.8, 1.0], tint: accent });
  }
  if (ear === "pointed") {
    parts.push({ k: "earL", g: "cone", d: [0.07, 0.16, 6], p: [-headR * 0.55, hY + headR * 0.85, hZ + 0.02], r: [0, 0, 0.2], tint: "primary" });
    parts.push({ k: "earR", g: "cone", d: [0.07, 0.16, 6], p: [headR * 0.55, hY + headR * 0.85, hZ + 0.02], r: [0, 0, -0.2], tint: "primary" });
  } else if (ear === "round") {
    parts.push({ k: "earL", g: "sphere", d: [headR * 0.42, 8, 6], p: [-headR * 0.72, hY + headR * 0.65, hZ + 0.02], tint: accent });
    parts.push({ k: "earR", g: "sphere", d: [headR * 0.42, 8, 6], p: [headR * 0.72, hY + headR * 0.65, hZ + 0.02], tint: accent });
  } else if (ear === "tall") {
    parts.push({ k: "earL", g: "capsule", d: [0.045, 0.24], p: [-0.09, hY + headR + 0.14, hZ + 0.02], r: [0, 0, 0.12], tint: "primary" });
    parts.push({ k: "earR", g: "capsule", d: [0.045, 0.24], p: [0.09, hY + headR + 0.14, hZ + 0.02], r: [0, 0, -0.12], tint: "primary" });
  } else if (ear === "flat") {
    parts.push({ k: "earL", g: "box", d: [0.22, 0.28, 0.05], p: [-headR * 1.1, hY + 0.02, hZ + 0.05], r: [0, 0.35, 0], tint: "primary" });
    parts.push({ k: "earR", g: "box", d: [0.22, 0.28, 0.05], p: [headR * 1.1, hY + 0.02, hZ + 0.05], r: [0, -0.35, 0], tint: "primary" });
  }
  if (horn) {
    parts.push({ k: "hornL", g: "cone", d: [0.04, 0.16, 6], p: [-0.11, hY + headR * 0.9, hZ], r: [0, 0, 0.35], tint: 0xfef3c7 });
    parts.push({ k: "hornR", g: "cone", d: [0.04, 0.16, 6], p: [0.11, hY + headR * 0.9, hZ], r: [0, 0, -0.35], tint: 0xfef3c7 });
  }
  if (antlers) {
    parts.push({ k: "antL", g: "cylinder", d: [0.025, 0.03, 0.32, 6], p: [-0.12, hY + headR + 0.12, hZ], r: [0, 0, 0.35], tint: 0x7c4f2b });
    parts.push({ k: "antR", g: "cylinder", d: [0.025, 0.03, 0.32, 6], p: [0.12, hY + headR + 0.12, hZ], r: [0, 0, -0.35], tint: 0x7c4f2b });
  }
  if (mane) {
    parts.push({ k: "mane", g: "torus", d: [headR * 1.05, 0.08], p: [0, hY, hZ + 0.04], tint: 0xb45309 });
  }
  if (trunk) {
    parts.push({ k: "trunk", g: "capsule", d: [0.06, 0.36], p: [0, hY - 0.18, hZ - headR - 0.08], r: [0.45, 0, 0], tint: "primary" });
    parts.push({ k: "tuskL", g: "cone", d: [0.03, 0.18, 6], p: [-0.1, hY - 0.08, hZ - headR], r: [-1.2, 0, 0], tint: 0xfffbeb });
    parts.push({ k: "tuskR", g: "cone", d: [0.03, 0.18, 6], p: [0.1, hY - 0.08, hZ - headR], r: [-1.2, 0, 0], tint: 0xfffbeb });
  }
  if (spots) {
    parts.push({ k: "spot1", g: "sphere", d: [0.11, 8, 6], p: [0.14, body[1] + 0.08, 0.05], tint: accent });
    parts.push({ k: "spot2", g: "sphere", d: [0.09, 8, 6], p: [-0.13, body[1] + 0.05, -0.06], tint: accent });
  }
  if (stripes) {
    parts.push({ k: "st1", g: "torus", d: [body[0] * 0.92, 0.03], p: [0, body[1], -0.08], tint: 0x1e293b });
    parts.push({ k: "st2", g: "torus", d: [body[0] * 0.92, 0.03], p: [0, body[1], 0.08], tint: 0x1e293b });
  }
  if (shell) {
    parts.push({ k: "shell", g: "sphere", d: [body[0] * 1.2, 12, 8], p: [0, body[1] + 0.06, 0], s: [1.1, 0.72, 1.3], tint: accent });
  }
  if (tail === "bushy") {
    parts.push({ k: "tail", g: "sphere", d: [0.14, 8, 6], p: [0, body[1] + 0.1, 0.36], s: [0.9, 0.9, 1.7], tint: accent });
  } else if (tail === "long") {
    parts.push({ k: "tail", g: "capsule", d: [0.035, 0.38], p: [0, body[1] + 0.14, 0.38], r: [0.7, 0, 0], tint: "primary" });
  } else if (tail === "pom") {
    parts.push({ k: "tail", g: "sphere", d: [0.09, 8, 6], p: [0, body[1] + 0.04, 0.34], tint: 0xffffff });
  } else {
    parts.push({ k: "tail", g: "capsule", d: [0.04, 0.22], p: [0, body[1] + 0.12, 0.34], r: [-0.6, 0, 0], tint: "primary" });
  }
  return parts;
}

function buildBird({ bodyR = 0.2, wingSpan = 0.56, beak = 0.16, comb = false, tuxedo = false, tufts = false, accent = 0xffa726 } = {}) {
  const parts = [
    { k: "body", g: "sphere", d: [bodyR, 10, 8], p: [0, bodyR + 0.12, 0], s: [0.9, 0.85, 1.35], tint: "primary" },
    { k: "head", g: "sphere", d: [bodyR * 0.68, 10, 8], p: [0, bodyR * 1.8 + 0.12, -bodyR * 0.9], tint: "primary" },
    { k: "beak", g: "cone", d: [0.05, beak, 6], p: [0, bodyR * 1.75 + 0.1, -bodyR * 1.65], r: [-Math.PI / 2, 0, 0], tint: accent },
    { k: "wingL", g: "box", d: [wingSpan, 0.04, 0.2], p: [-wingSpan * 0.6, bodyR + 0.16, 0], r: [0, 0.1, 0.18], tint: "primary" },
    { k: "wingR", g: "box", d: [wingSpan, 0.04, 0.2], p: [wingSpan * 0.6, bodyR + 0.16, 0], r: [0, -0.1, -0.18], tint: "primary" },
    { k: "legL", g: "cylinder", d: [0.025, 0.025, 0.14, 6], p: [-0.07, 0.07, 0], tint: accent },
    { k: "legR", g: "cylinder", d: [0.025, 0.025, 0.14, 6], p: [0.07, 0.07, 0], tint: accent },
  ];
  if (comb) parts.push({ k: "comb", g: "sphere", d: [0.06, 8, 6], p: [0, bodyR * 2.5 + 0.12, -bodyR * 0.9], s: [0.6, 1.1, 1.4], tint: 0xef4444 });
  if (tuxedo) parts.push({ k: "belly", g: "sphere", d: [bodyR * 0.82, 8, 6], p: [0, bodyR + 0.12, -0.08], tint: 0xffffff });
  if (tufts) {
    parts.push({ k: "tL", g: "cone", d: [0.04, 0.1, 5], p: [-0.08, bodyR * 2.4 + 0.12, -bodyR * 0.9], tint: "primary" });
    parts.push({ k: "tR", g: "cone", d: [0.04, 0.1, 5], p: [0.08, bodyR * 2.4 + 0.12, -bodyR * 0.9], tint: "primary" });
  }
  return parts;
}

function buildAquatic(kind) {
  if (kind === "whale" || kind === "shark" || kind === "dolphin") {
    const scale = kind === "whale" ? 1.5 : 1.0;
    const parts = [
      { k: "body", g: "sphere", d: [0.34 * scale, 12, 10], p: [0, 0.34 * scale, 0], s: [0.85, 0.78, 1.9], tint: "primary" },
      { k: "fluke", g: "box", d: [0.55 * scale, 0.06, 0.22 * scale], p: [0, 0.34 * scale, 0.62 * scale], tint: "primary" },
      { k: "finL", g: "box", d: [0.35 * scale, 0.05, 0.18 * scale], p: [-0.32 * scale, 0.26 * scale, -0.05], r: [0, 0.3, -0.2], tint: "primary" },
      { k: "finR", g: "box", d: [0.35 * scale, 0.05, 0.18 * scale], p: [0.32 * scale, 0.26 * scale, -0.05], r: [0, -0.3, 0.2], tint: "primary" },
    ];
    if (kind === "shark" || kind === "dolphin") {
      parts.push({ k: "dorsal", g: "cone", d: [0.12, 0.32, 5], p: [0, 0.68, 0.05], r: [0.25, 0, 0], tint: "primary" });
    } else {
      parts.push({ k: "belly", g: "sphere", d: [0.3 * scale, 10, 8], p: [0, 0.22 * scale, -0.05], s: [0.8, 0.5, 1.7], tint: 0xe2e8f0 });
    }
    return parts;
  }
  if (kind === "crab" || kind === "lobster") {
    return [
      { k: "shell", g: "sphere", d: [0.28, 10, 8], p: [0, 0.2, 0], s: [1.35, 0.65, 1.0], tint: "primary" },
      { k: "clawL", g: "sphere", d: [0.11, 8, 6], p: [-0.34, 0.24, -0.22], s: [1.2, 0.8, 1.4], tint: "primary" },
      { k: "clawR", g: "sphere", d: [0.11, 8, 6], p: [0.34, 0.24, -0.22], s: [1.2, 0.8, 1.4], tint: "primary" },
      { k: "eyeL", g: "sphere", d: [0.05, 6, 6], p: [-0.1, 0.36, -0.18], tint: 0x111827 },
      { k: "eyeR", g: "sphere", d: [0.05, 6, 6], p: [0.1, 0.36, -0.18], tint: 0x111827 },
      { k: "legs", g: "box", d: [0.76, 0.05, 0.32], p: [0, 0.08, 0.04], tint: "primary" },
    ];
  }
  if (kind === "octopus" || kind === "jellyfish" || kind === "squid") {
    const parts = [{ k: "head", g: "sphere", d: [0.28, 12, 10], p: [0, 0.46, 0], s: [1, 1.15, 1], tint: "primary" }];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      parts.push({ k: `t${i}`, g: "capsule", d: [0.045, 0.26], p: [Math.cos(a) * 0.2, 0.16, Math.sin(a) * 0.2], r: [0.3 * Math.sin(a), 0, -0.3 * Math.cos(a)], tint: "primary" });
    }
    return parts;
  }
  if (kind === "starfish") {
    const parts = [{ k: "core", g: "sphere", d: [0.16, 8, 6], p: [0, 0.09, 0], s: [1, 0.5, 1], tint: "primary" }];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      parts.push({ k: `arm${i}`, g: "cone", d: [0.09, 0.32, 5], p: [Math.cos(a) * 0.22, 0.08, Math.sin(a) * 0.22], r: [Math.PI / 2, 0, -a - Math.PI / 2], tint: "primary" });
    }
    return parts;
  }
  if (kind === "frog") {
    return [
      { k: "body", g: "sphere", d: [0.24, 10, 8], p: [0, 0.18, 0], s: [1.1, 0.78, 1.2], tint: "primary" },
      { k: "eyeL", g: "sphere", d: [0.07, 8, 6], p: [-0.11, 0.36, -0.14], tint: 0xfef08a },
      { k: "eyeR", g: "sphere", d: [0.07, 8, 6], p: [0.11, 0.36, -0.14], tint: 0xfef08a },
      { k: "legL", g: "sphere", d: [0.1, 8, 6], p: [-0.22, 0.1, 0.12], s: [0.9, 0.7, 1.3], tint: "primary" },
      { k: "legR", g: "sphere", d: [0.1, 8, 6], p: [0.22, 0.1, 0.12], s: [0.9, 0.7, 1.3], tint: "primary" },
    ];
  }
  // shell / oyster / snail / seahorse / seal
  return [
    { k: "shell", g: "sphere", d: [0.24, 12, 8], p: [0, 0.18, 0], s: [1.2, 0.7, 1.1], tint: "primary" },
    { k: "ridge1", g: "torus", d: [0.18, 0.045], p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0], tint: 0xfff7ed },
    { k: "tip", g: "cone", d: [0.09, 0.22, 6], p: [0.22, 0.16, 0], r: [0, 0, -Math.PI / 2], tint: "primary" },
  ];
}

function buildInsect(kind) {
  if (kind === "butterfly" || kind === "bat") {
    const wColor = kind === "bat" ? 0x334155 : "primary";
    return [
      { k: "body", g: "capsule", d: [0.05, 0.28], p: [0, 0.3, 0], r: [Math.PI / 2, 0, 0], tint: 0x1e293b },
      { k: "wFL", g: "sphere", d: [0.22, 8, 6], p: [-0.22, 0.34, -0.06], s: [1.3, 0.12, 1.0], r: [0, 0, 0.25], tint: wColor },
      { k: "wFR", g: "sphere", d: [0.22, 8, 6], p: [0.22, 0.34, -0.06], s: [1.3, 0.12, 1.0], r: [0, 0, -0.25], tint: wColor },
      { k: "wBL", g: "sphere", d: [0.16, 8, 6], p: [-0.17, 0.3, 0.12], s: [1.1, 0.12, 0.9], r: [0, 0, 0.15], tint: kind === "bat" ? wColor : 0xfbbf24 },
      { k: "wBR", g: "sphere", d: [0.16, 8, 6], p: [0.17, 0.3, 0.12], s: [1.1, 0.12, 0.9], r: [0, 0, -0.15], tint: kind === "bat" ? wColor : 0xfbbf24 },
    ];
  }
  if (kind === "snake") {
    return [
      { k: "s1", g: "sphere", d: [0.11, 8, 6], p: [0, 0.12, -0.34], s: [1, 0.85, 1.2], tint: "primary" },
      { k: "s2", g: "torus", d: [0.22, 0.07], p: [0.06, 0.08, -0.06], r: [Math.PI / 2, 0, 0], tint: "primary" },
      { k: "s3", g: "torus", d: [0.18, 0.06], p: [-0.08, 0.07, 0.24], r: [Math.PI / 2, 0, 0], tint: "primary" },
      { k: "tongue", g: "box", d: [0.02, 0.015, 0.12], p: [0, 0.1, -0.48], tint: 0xef4444 },
    ];
  }
  // bee / ant
  return [
    { k: "abdomen", g: "sphere", d: [0.16, 10, 8], p: [0, 0.22, 0.16], s: [0.95, 0.95, 1.25], tint: "primary" },
    { k: "stripe", g: "torus", d: [0.145, 0.03], p: [0, 0.22, 0.16], tint: 0x1e293b },
    { k: "thorax", g: "sphere", d: [0.12, 8, 6], p: [0, 0.22, -0.05], tint: 0x1e293b },
    { k: "head", g: "sphere", d: [0.1, 8, 6], p: [0, 0.24, -0.22], tint: "primary" },
    { k: "wingL", g: "sphere", d: [0.14, 8, 6], p: [-0.14, 0.36, -0.02], s: [1.3, 0.1, 0.8], tint: 0xe0f2fe },
    { k: "wingR", g: "sphere", d: [0.14, 8, 6], p: [0.14, 0.36, -0.02], s: [1.3, 0.1, 0.8], tint: 0xe0f2fe },
  ];
}

function buildFood(kind) {
  switch (kind) {
    case "banana":
      return [
        { k: "arc", g: "torus", d: [0.24, 0.07], p: [0, 0.16, 0], r: [0.2, 0, 0.6], s: [1.2, 0.7, 0.9], tint: "primary" },
        { k: "tip", g: "cylinder", d: [0.025, 0.035, 0.08, 6], p: [0.22, 0.22, 0], r: [0, 0, -0.6], tint: 0x713f12 },
      ];
    case "cake":
      return [
        { k: "base", g: "cylinder", d: [0.34, 0.36, 0.24, 12], p: [0, 0.12, 0], tint: 0xfef3c7 },
        { k: "icing", g: "cylinder", d: [0.35, 0.35, 0.06, 12], p: [0, 0.25, 0], tint: "primary" },
        { k: "top", g: "cylinder", d: [0.22, 0.24, 0.16, 12], p: [0, 0.35, 0], tint: 0xfffbeb },
        { k: "candle", g: "cylinder", d: [0.025, 0.025, 0.14, 6], p: [0, 0.49, 0], tint: 0x38bdf8 },
        { k: "flame", g: "cone", d: [0.035, 0.08, 6], p: [0, 0.59, 0], tint: 0xfbbf24 },
      ];
    case "carrot":
      return [
        { k: "root", g: "cone", d: [0.11, 0.44, 8], p: [0, 0.22, 0], r: [Math.PI, 0, 0], tint: "primary" },
        { k: "leaf1", g: "cone", d: [0.07, 0.18, 6], p: [0, 0.48, 0], tint: 0x22c55e },
      ];
    case "grape":
      return [
        { k: "b1", g: "sphere", d: [0.09, 8, 6], p: [0, 0.14, 0], tint: "primary" },
        { k: "b2", g: "sphere", d: [0.09, 8, 6], p: [-0.09, 0.24, 0.05], tint: "primary" },
        { k: "b3", g: "sphere", d: [0.09, 8, 6], p: [0.09, 0.24, 0.05], tint: "primary" },
        { k: "b4", g: "sphere", d: [0.09, 8, 6], p: [0, 0.24, -0.08], tint: "primary" },
        { k: "b5", g: "sphere", d: [0.09, 8, 6], p: [0, 0.35, 0], tint: "primary" },
        { k: "stem", g: "cylinder", d: [0.02, 0.02, 0.12, 6], p: [0, 0.44, 0], tint: 0x4d7c0f },
      ];
    case "mushroom":
      return [
        { k: "stem", g: "cylinder", d: [0.1, 0.13, 0.28, 8], p: [0, 0.14, 0], tint: 0xfef3c7 },
        { k: "cap", g: "sphere", d: [0.28, 12, 8], p: [0, 0.3, 0], s: [1.1, 0.65, 1.1], tint: "primary" },
        { k: "dot1", g: "sphere", d: [0.05, 6, 6], p: [0.14, 0.38, 0.08], tint: 0xffffff },
        { k: "dot2", g: "sphere", d: [0.05, 6, 6], p: [-0.12, 0.4, -0.06], tint: 0xffffff },
      ];
    case "pineapple":
      return [
        { k: "body", g: "sphere", d: [0.22, 10, 8], p: [0, 0.26, 0], s: [0.95, 1.35, 0.95], tint: "primary" },
        { k: "crown", g: "cone", d: [0.16, 0.28, 6], p: [0, 0.6, 0], tint: 0x22c55e },
      ];
    case "pizza":
      return [
        { k: "slice", g: "cone", d: [0.32, 0.06, 3], p: [0, 0.05, 0], tint: 0xfde047 },
        { k: "crust", g: "box", d: [0.46, 0.08, 0.09], p: [0, 0.06, 0.18], tint: 0xd97706 },
        { k: "pep1", g: "cylinder", d: [0.05, 0.05, 0.03, 8], p: [-0.07, 0.09, 0.04], tint: "primary" },
        { k: "pep2", g: "cylinder", d: [0.05, 0.05, 0.03, 8], p: [0.08, 0.09, -0.02], tint: "primary" },
      ];
    case "drink":
      return [
        { k: "cup", g: "cylinder", d: [0.14, 0.11, 0.3, 10], p: [0, 0.15, 0], tint: 0xf8fafc },
        { k: "liquid", g: "cylinder", d: [0.125, 0.125, 0.04, 10], p: [0, 0.28, 0], tint: "primary" },
        { k: "handle", g: "torus", d: [0.08, 0.022], p: [0.15, 0.17, 0], tint: 0xe2e8f0 },
      ];
    case "bowl_food":
      return [
        { k: "bowl", g: "cylinder", d: [0.28, 0.18, 0.16, 12], p: [0, 0.08, 0], tint: 0xf1f5f9 },
        { k: "content", g: "sphere", d: [0.22, 10, 8], p: [0, 0.17, 0], s: [1.1, 0.55, 1.1], tint: "primary" },
      ];
    case "bread":
      return [
        { k: "loaf", g: "capsule", d: [0.16, 0.28], p: [0, 0.14, 0], r: [0, 0, Math.PI / 2], s: [1, 1.1, 0.9], tint: "primary" },
        { k: "crust", g: "box", d: [0.42, 0.08, 0.24], p: [0, 0.05, 0], tint: 0xb45309 },
      ];
    case "strawberry":
      return [
        { k: "berry", g: "cone", d: [0.16, 0.3, 8], p: [0, 0.16, 0], r: [Math.PI, 0, 0], tint: "primary" },
        { k: "cap", g: "cone", d: [0.14, 0.07, 6], p: [0, 0.32, 0], tint: 0x22c55e },
      ];
    case "watermelon":
      return [
        { k: "melon", g: "sphere", d: [0.28, 12, 10], p: [0, 0.26, 0], s: [1.25, 0.95, 0.95], tint: "primary" },
        { k: "stripe", g: "torus", d: [0.27, 0.025], p: [0, 0.26, 0], r: [0, Math.PI / 2, 0], tint: 0x14532d },
      ];
    default: // round fruit / egg / cheese / cookie / chocolate
      return [
        { k: "body", g: "sphere", d: [0.22, 12, 10], p: [0, 0.22, 0], s: [1.05, 0.95, 1.05], tint: "primary" },
        { k: "top", g: "cylinder", d: [0.02, 0.025, 0.1, 6], p: [0, 0.44, 0], tint: 0x6b4226 },
        { k: "leaf", g: "sphere", d: [0.08, 8, 6], p: [0.07, 0.44, 0], s: [1.3, 0.3, 0.7], tint: 0x22c55e },
      ];
  }
}

function buildNature(kind) {
  switch (kind) {
    case "mountain":
      return [
        { k: "peak", g: "cone", d: [1.25, 1.9, 7], p: [0, 0.95, 0], tint: "primary" },
        { k: "snow", g: "cone", d: [0.46, 0.65, 7], p: [0, 1.62, 0], tint: 0xf8fafc },
        { k: "side", g: "cone", d: [0.85, 1.2, 6], p: [0.72, 0.6, 0.22], tint: "primary" },
      ];
    case "palm":
      return [
        { k: "trunk", g: "cylinder", d: [0.12, 0.2, 1.8, 7], p: [0, 0.9, 0], r: [0.1, 0, 0.12], tint: 0x8d5b34 },
        { k: "f1", g: "box", d: [1.1, 0.05, 0.26], p: [0.45, 1.82, 0], r: [0, 0, -0.35], tint: "primary" },
        { k: "f2", g: "box", d: [1.1, 0.05, 0.26], p: [-0.45, 1.82, 0], r: [0, 0, 0.35], tint: "primary" },
        { k: "f3", g: "box", d: [0.26, 0.05, 1.1], p: [0, 1.82, 0.45], r: [0.35, 0, 0], tint: "primary" },
        { k: "f4", g: "box", d: [0.26, 0.05, 1.1], p: [0, 1.82, -0.45], r: [-0.35, 0, 0], tint: "primary" },
      ];
    case "bamboo":
      return [
        { k: "s1", g: "cylinder", d: [0.07, 0.08, 1.8, 7], p: [-0.14, 0.9, 0], tint: "primary" },
        { k: "s2", g: "cylinder", d: [0.06, 0.07, 1.45, 7], p: [0.14, 0.72, 0.08], tint: "primary" },
        { k: "leaf", g: "sphere", d: [0.22, 8, 6], p: [0, 1.72, 0], s: [1.6, 0.4, 0.8], tint: 0x4ade80 },
      ];
    case "crystal":
      return [
        { k: "c1", g: "cone", d: [0.22, 0.85, 6], p: [0, 0.42, 0], tint: "primary" },
        { k: "c2", g: "cone", d: [0.15, 0.56, 6], p: [0.22, 0.28, 0.08], r: [0, 0, -0.28], tint: 0xbae6fd },
        { k: "c3", g: "cone", d: [0.14, 0.5, 6], p: [-0.2, 0.25, -0.06], r: [0, 0, 0.25], tint: "primary" },
      ];
    case "fire":
      return [
        { k: "log1", g: "cylinder", d: [0.08, 0.08, 0.6, 6], p: [0, 0.08, 0], r: [0, 0.4, Math.PI / 2], tint: 0x6b4226 },
        { k: "log2", g: "cylinder", d: [0.08, 0.08, 0.6, 6], p: [0, 0.08, 0], r: [0, -0.4, Math.PI / 2], tint: 0x6b4226 },
        { k: "outer", g: "cone", d: [0.26, 0.64, 7], p: [0, 0.42, 0], tint: "primary" },
        { k: "inner", g: "cone", d: [0.15, 0.42, 6], p: [0, 0.34, 0], tint: 0xfef08a },
      ];
    case "sun":
      return [
        { k: "core", g: "sphere", d: [0.36, 14, 10], p: [0, 0.6, 0], tint: "primary" },
        { k: "ring", g: "torus", d: [0.52, 0.05], p: [0, 0.6, 0], tint: 0xfde047 },
      ];
    case "moon":
      return [
        { k: "crescent", g: "torus", d: [0.34, 0.11], p: [0, 0.55, 0], s: [0.95, 1.1, 0.65], tint: "primary" },
        { k: "star", g: "dodecahedron", d: [0.09, 0], p: [0.22, 0.72, 0], tint: 0xfef08a },
      ];
    case "star":
      return [
        { k: "core", g: "dodecahedron", d: [0.26, 0], p: [0, 0.42, 0], tint: "primary" },
        { k: "p1", g: "cone", d: [0.1, 0.32, 5], p: [0, 0.68, 0], tint: "primary" },
        { k: "p2", g: "cone", d: [0.1, 0.32, 5], p: [0.26, 0.46, 0], r: [0, 0, -1.25], tint: "primary" },
        { k: "p3", g: "cone", d: [0.1, 0.32, 5], p: [-0.26, 0.46, 0], r: [0, 0, 1.25], tint: "primary" },
      ];
    case "cloud":
      return [
        { k: "c1", g: "sphere", d: [0.26, 10, 8], p: [0, 0.48, 0], tint: "primary" },
        { k: "c2", g: "sphere", d: [0.2, 10, 8], p: [-0.24, 0.42, 0.04], tint: "primary" },
        { k: "c3", g: "sphere", d: [0.2, 10, 8], p: [0.24, 0.42, -0.04], tint: "primary" },
      ];
    case "coral":
      return [
        { k: "base", g: "cylinder", d: [0.12, 0.16, 0.45, 7], p: [0, 0.22, 0], tint: "primary" },
        { k: "b1", g: "capsule", d: [0.07, 0.32], p: [-0.18, 0.45, 0], r: [0, 0, 0.5], tint: "primary" },
        { k: "b2", g: "capsule", d: [0.07, 0.32], p: [0.18, 0.45, 0.06], r: [0, 0, -0.45], tint: "primary" },
        { k: "b3", g: "capsule", d: [0.06, 0.28], p: [0, 0.52, -0.14], r: [-0.4, 0, 0], tint: 0xfda4af },
      ];
    case "bush":
      return [
        { k: "b1", g: "sphere", d: [0.34, 10, 8], p: [0, 0.28, 0], tint: "primary" },
        { k: "b2", g: "sphere", d: [0.24, 8, 6], p: [-0.24, 0.2, 0.1], tint: "primary" },
        { k: "b3", g: "sphere", d: [0.24, 8, 6], p: [0.24, 0.2, -0.08], tint: 0x4ade80 },
      ];
    case "rock":
    default:
      return [
        { k: "main", g: "dodecahedron", d: [0.36, 0], p: [0, 0.26, 0], s: [1.25, 0.85, 1.1], tint: "primary" },
        { k: "sub", g: "dodecahedron", d: [0.22, 0], p: [0.28, 0.16, 0.16], tint: 0x64748b },
      ];
  }
}

function buildVehicle(kind) {
  if (kind === "car" || kind === "bus" || kind === "truck") {
    const len = kind === "bus" ? 1.8 : (kind === "truck" ? 1.6 : 1.25);
    const cabH = kind === "bus" ? 0.56 : 0.34;
    return [
      { k: "chassis", g: "box", d: [0.76, 0.28, len], p: [0, 0.28, 0], tint: "primary" },
      { k: "cabin", g: "box", d: [0.68, cabH, len * (kind === "bus" ? 0.86 : 0.52)], p: [0, 0.42 + cabH / 2, kind === "truck" ? -0.25 : 0], tint: 0xe0f2fe },
      { k: "wFL", g: "cylinder", d: [0.15, 0.15, 0.12, 10], p: [-0.38, 0.15, -len * 0.32], r: [0, 0, Math.PI / 2], tint: 0x1e293b },
      { k: "wFR", g: "cylinder", d: [0.15, 0.15, 0.12, 10], p: [0.38, 0.15, -len * 0.32], r: [0, 0, Math.PI / 2], tint: 0x1e293b },
      { k: "wBL", g: "cylinder", d: [0.15, 0.15, 0.12, 10], p: [-0.38, 0.15, len * 0.32], r: [0, 0, Math.PI / 2], tint: 0x1e293b },
      { k: "wBR", g: "cylinder", d: [0.15, 0.15, 0.12, 10], p: [0.38, 0.15, len * 0.32], r: [0, 0, Math.PI / 2], tint: 0x1e293b },
    ];
  }
  if (kind === "bike") {
    return [
      { k: "wF", g: "torus", d: [0.22, 0.04], p: [0, 0.24, -0.34], r: [0, Math.PI / 2, 0], tint: 0x1e293b },
      { k: "wB", g: "torus", d: [0.22, 0.04], p: [0, 0.24, 0.34], r: [0, Math.PI / 2, 0], tint: 0x1e293b },
      { k: "frame", g: "box", d: [0.06, 0.08, 0.68], p: [0, 0.42, 0], tint: "primary" },
      { k: "bar", g: "cylinder", d: [0.025, 0.025, 0.42, 6], p: [0, 0.62, -0.28], r: [0, 0, Math.PI / 2], tint: 0x94a3b8 },
    ];
  }
  if (kind === "plane") {
    return [
      { k: "body", g: "capsule", d: [0.16, 1.0], p: [0, 0.42, 0], r: [Math.PI / 2, 0, 0], tint: "primary" },
      { k: "wings", g: "box", d: [1.55, 0.05, 0.32], p: [0, 0.42, -0.05], tint: 0xf8fafc },
      { k: "tail", g: "box", d: [0.06, 0.32, 0.24], p: [0, 0.62, 0.48], tint: "primary" },
    ];
  }
  if (kind === "train") {
    return [
      { k: "boiler", g: "cylinder", d: [0.28, 0.28, 1.1, 10], p: [0, 0.42, -0.15], r: [Math.PI / 2, 0, 0], tint: "primary" },
      { k: "cab", g: "box", d: [0.64, 0.68, 0.56], p: [0, 0.56, 0.45], tint: 0xef4444 },
      { k: "stack", g: "cylinder", d: [0.1, 0.07, 0.32, 8], p: [0, 0.78, -0.45], tint: 0x1e293b },
      { k: "base", g: "box", d: [0.7, 0.16, 1.5], p: [0, 0.16, 0.05], tint: 0x334155 },
    ];
  }
  // wheel / tire / anchor
  return [
    { k: "ring", g: "torus", d: [0.32, 0.09], p: [0, 0.36, 0], tint: "primary" },
    { k: "hub", g: "cylinder", d: [0.1, 0.1, 0.12, 8], p: [0, 0.36, 0], r: [Math.PI / 2, 0, 0], tint: 0x94a3b8 },
  ];
}

function buildStructure(kind) {
  if (kind === "castle" || kind === "tower") {
    const parts = [
      { k: "keep", g: "box", d: [1.2, 1.25, 1.1], p: [0, 0.62, 0], tint: "primary" },
      { k: "door", g: "box", d: [0.36, 0.52, 0.08], p: [0, 0.26, 0.56], tint: 0x6b4226 },
      { k: "t1", g: "cylinder", d: [0.22, 0.24, 1.65, 8], p: [-0.62, 0.82, -0.52], tint: "primary" },
      { k: "r1", g: "cone", d: [0.28, 0.45, 8], p: [-0.62, 1.85, -0.52], tint: 0x3b82f6 },
      { k: "t2", g: "cylinder", d: [0.22, 0.24, 1.65, 8], p: [0.62, 0.82, -0.52], tint: "primary" },
      { k: "r2", g: "cone", d: [0.28, 0.45, 8], p: [0.62, 1.85, -0.52], tint: 0x3b82f6 },
    ];
    if (kind === "castle") {
      parts.push({ k: "t3", g: "cylinder", d: [0.22, 0.24, 1.5, 8], p: [-0.62, 0.75, 0.52], tint: "primary" });
      parts.push({ k: "t4", g: "cylinder", d: [0.22, 0.24, 1.5, 8], p: [0.62, 0.75, 0.52], tint: "primary" });
    }
    return parts;
  }
  if (kind === "windmill") {
    return [
      { k: "tower", g: "cylinder", d: [0.32, 0.52, 1.75, 8], p: [0, 0.88, 0], tint: "primary" },
      { k: "roof", g: "cone", d: [0.42, 0.42, 8], p: [0, 1.94, 0], tint: 0xb91c1c },
      { k: "blade1", g: "box", d: [1.35, 0.14, 0.04], p: [0, 1.55, 0.4], r: [0, 0, 0.45], tint: 0xfef3c7 },
      { k: "blade2", g: "box", d: [0.14, 1.35, 0.04], p: [0, 1.55, 0.4], r: [0, 0, 0.45], tint: 0xfef3c7 },
    ];
  }
  if (kind === "bridge") {
    return [
      { k: "deck", g: "box", d: [1.8, 0.14, 0.75], p: [0, 0.42, 0], tint: "primary" },
      { k: "p1", g: "cylinder", d: [0.12, 0.14, 0.42, 6], p: [-0.72, 0.21, 0], tint: 0x78716c },
      { k: "p2", g: "cylinder", d: [0.12, 0.14, 0.42, 6], p: [0.72, 0.21, 0], tint: 0x78716c },
      { k: "railL", g: "box", d: [1.8, 0.12, 0.06], p: [0, 0.66, -0.34], tint: 0x92400e },
      { k: "railR", g: "box", d: [1.8, 0.12, 0.06], p: [0, 0.66, 0.34], tint: 0x92400e },
    ];
  }
  if (kind === "gate") {
    return [
      { k: "postL", g: "box", d: [0.22, 1.4, 0.22], p: [-0.62, 0.7, 0], tint: "primary" },
      { k: "postR", g: "box", d: [0.22, 1.4, 0.22], p: [0.62, 0.7, 0], tint: "primary" },
      { k: "beam", g: "box", d: [1.65, 0.22, 0.26], p: [0, 1.42, 0], tint: 0xb91c1c },
    ];
  }
  // barn / hut / shop / school / building
  return [
    { k: "walls", g: "box", d: [1.35, 0.96, 1.1], p: [0, 0.48, 0], tint: "primary" },
    { k: "roof", g: "cone", d: [1.18, 0.66, 4], p: [0, 1.28, 0], r: [0, Math.PI / 4, 0], tint: 0xd97706 },
    { k: "door", g: "box", d: [0.34, 0.56, 0.08], p: [0, 0.28, 0.56], tint: 0x6b4226 },
    { k: "win", g: "box", d: [0.26, 0.26, 0.08], p: [0.38, 0.58, 0.56], tint: 0xbae6fd },
  ];
}

function buildProp(kind) {
  switch (kind) {
    case "book":
      return [
        { k: "cover", g: "box", d: [0.38, 0.1, 0.48], p: [0, 0.06, 0], tint: "primary" },
        { k: "pages", g: "box", d: [0.34, 0.08, 0.44], p: [0.02, 0.06, 0], tint: 0xfefce8 },
      ];
    case "lantern":
    case "candle":
      return [
        { k: "base", g: "cylinder", d: [0.16, 0.18, 0.08, 8], p: [0, 0.04, 0], tint: 0x475569 },
        { k: "body", g: "cylinder", d: [0.12, 0.12, 0.34, 8], p: [0, 0.24, 0], tint: "primary" },
        { k: "flame", g: "cone", d: [0.06, 0.14, 6], p: [0, 0.48, 0], tint: 0xfbbf24 },
      ];
    case "clock":
      return [
        { k: "rim", g: "cylinder", d: [0.28, 0.28, 0.09, 14], p: [0, 0.3, 0], r: [Math.PI / 2, 0, 0], tint: "primary" },
        { k: "face", g: "cylinder", d: [0.23, 0.23, 0.1, 14], p: [0, 0.3, 0], r: [Math.PI / 2, 0, 0], tint: 0xffffff },
        { k: "hand", g: "box", d: [0.03, 0.16, 0.04], p: [0, 0.36, 0.05], tint: 0x0f172a },
      ];
    case "sofa":
      return [
        { k: "seat", g: "box", d: [1.3, 0.28, 0.62], p: [0, 0.24, 0], tint: "primary" },
        { k: "back", g: "box", d: [1.3, 0.46, 0.16], p: [0, 0.52, -0.24], tint: "primary" },
        { k: "armL", g: "box", d: [0.18, 0.36, 0.62], p: [-0.62, 0.38, 0], tint: "primary" },
        { k: "armR", g: "box", d: [0.18, 0.36, 0.62], p: [0.62, 0.38, 0], tint: "primary" },
      ];
    case "chest":
      return [
        { k: "box", g: "box", d: [0.68, 0.38, 0.46], p: [0, 0.2, 0], tint: "primary" },
        { k: "lid", g: "cylinder", d: [0.23, 0.23, 0.68, 8], p: [0, 0.4, 0], r: [0, 0, Math.PI / 2], tint: "primary" },
        { k: "clasp", g: "box", d: [0.12, 0.12, 0.08], p: [0, 0.36, 0.24], tint: 0xfbbf24 },
      ];
    case "barrel":
    case "bucket":
      return [
        { k: "body", g: "cylinder", d: [0.24, 0.22, 0.56, 10], p: [0, 0.28, 0], tint: "primary" },
        { k: "band1", g: "torus", d: [0.235, 0.02], p: [0, 0.16, 0], r: [Math.PI / 2, 0, 0], tint: 0x475569 },
        { k: "band2", g: "torus", d: [0.235, 0.02], p: [0, 0.42, 0], r: [Math.PI / 2, 0, 0], tint: 0x475569 },
      ];
    case "anchor":
      return [
        { k: "shank", g: "cylinder", d: [0.05, 0.05, 0.72, 6], p: [0, 0.4, 0], tint: "primary" },
        { k: "stock", g: "box", d: [0.42, 0.07, 0.07], p: [0, 0.62, 0], tint: "primary" },
        { k: "fluke", g: "torus", d: [0.24, 0.055], p: [0, 0.22, 0], s: [1.1, 0.7, 1], tint: "primary" },
      ];
    case "hat":
    case "helmet":
      return [
        { k: "brim", g: "cylinder", d: [0.34, 0.34, 0.04, 12], p: [0, 0.06, 0], tint: "primary" },
        { k: "crown", g: "cylinder", d: [0.18, 0.22, 0.26, 10], p: [0, 0.2, 0], tint: "primary" },
        { k: "ribbon", g: "torus", d: [0.21, 0.025], p: [0, 0.11, 0], r: [Math.PI / 2, 0, 0], tint: 0xfbbf24 },
      ];
    case "heart":
      return [
        { k: "l", g: "sphere", d: [0.18, 10, 8], p: [-0.11, 0.36, 0], tint: "primary" },
        { k: "r", g: "sphere", d: [0.18, 10, 8], p: [0.11, 0.36, 0], tint: "primary" },
        { k: "tip", g: "cone", d: [0.25, 0.36, 8], p: [0, 0.18, 0], r: [Math.PI, 0, 0], tint: "primary" },
      ];
    case "tool":
      return [
        { k: "handle", g: "cylinder", d: [0.035, 0.04, 0.62, 6], p: [0, 0.32, 0], tint: 0x92400e },
        { k: "head", g: "box", d: [0.32, 0.12, 0.12], p: [0, 0.6, 0], tint: "primary" },
      ];
    case "robot":
      return [
        { k: "torso", g: "box", d: [0.42, 0.48, 0.28], p: [0, 0.56, 0], tint: "primary" },
        { k: "head", g: "box", d: [0.32, 0.28, 0.28], p: [0, 0.98, 0], tint: 0xe2e8f0 },
        { k: "ant", g: "cylinder", d: [0.02, 0.02, 0.18, 6], p: [0, 1.2, 0], tint: 0xfbbf24 },
        { k: "legL", g: "cylinder", d: [0.07, 0.07, 0.32, 6], p: [-0.12, 0.16, 0], tint: 0x475569 },
        { k: "legR", g: "cylinder", d: [0.07, 0.07, 0.32, 6], p: [0.12, 0.16, 0], tint: 0x475569 },
      ];
    case "bag":
      return [
        { k: "pack", g: "box", d: [0.36, 0.42, 0.22], p: [0, 0.22, 0], tint: "primary" },
        { k: "flap", g: "box", d: [0.38, 0.12, 0.24], p: [0, 0.4, 0], tint: 0xfbbf24 },
        { k: "handle", g: "torus", d: [0.1, 0.025], p: [0, 0.48, 0], tint: 0x78350f },
      ];
    case "vase":
    case "bottle":
      return [
        { k: "belly", g: "sphere", d: [0.18, 10, 8], p: [0, 0.18, 0], s: [0.95, 1.25, 0.95], tint: "primary" },
        { k: "neck", g: "cylinder", d: [0.07, 0.09, 0.22, 8], p: [0, 0.42, 0], tint: "primary" },
        { k: "rim", g: "torus", d: [0.08, 0.02], p: [0, 0.52, 0], r: [Math.PI / 2, 0, 0], tint: 0xfef3c7 },
      ];
    case "ring":
      return [
        { k: "band", g: "torus", d: [0.22, 0.045], p: [0, 0.26, 0], tint: "primary" },
        { k: "gem", g: "dodecahedron", d: [0.09, 0], p: [0, 0.48, 0], tint: 0x38bdf8 },
      ];
    case "shoe":
      return [
        { k: "sole", g: "box", d: [0.22, 0.08, 0.44], p: [0, 0.04, 0], tint: 0xf8fafc },
        { k: "upper", g: "box", d: [0.2, 0.18, 0.32], p: [0, 0.16, 0.05], tint: "primary" },
      ];
    case "shirt":
      return [
        { k: "torso", g: "box", d: [0.42, 0.52, 0.18], p: [0, 0.32, 0], tint: "primary" },
        { k: "slL", g: "box", d: [0.22, 0.18, 0.16], p: [-0.28, 0.46, 0], r: [0, 0, 0.35], tint: "primary" },
        { k: "slR", g: "box", d: [0.22, 0.18, 0.16], p: [0.28, 0.46, 0], r: [0, 0, -0.35], tint: "primary" },
      ];
    case "bone":
      return [
        { k: "shaft", g: "cylinder", d: [0.055, 0.055, 0.48, 6], p: [0, 0.12, 0], r: [0, 0, Math.PI / 2], tint: "primary" },
        { k: "e1", g: "sphere", d: [0.08, 8, 6], p: [-0.24, 0.16, 0.04], tint: "primary" },
        { k: "e2", g: "sphere", d: [0.08, 8, 6], p: [-0.24, 0.08, -0.04], tint: "primary" },
        { k: "e3", g: "sphere", d: [0.08, 8, 6], p: [0.24, 0.16, 0.04], tint: "primary" },
        { k: "e4", g: "sphere", d: [0.08, 8, 6], p: [0.24, 0.08, -0.04], tint: "primary" },
      ];
    default: // cabinet / shelf / desk / screen / drum / kite
      return [
        { k: "frame", g: "box", d: [0.76, 0.68, 0.44], p: [0, 0.38, 0], tint: "primary" },
        { k: "top", g: "box", d: [0.82, 0.07, 0.48], p: [0, 0.74, 0], tint: 0xfef3c7 },
        { k: "knob", g: "sphere", d: [0.045, 6, 6], p: [0, 0.44, 0.24], tint: 0xfbbf24 },
      ];
  }
}

function buildCharacter({ hat = "none", scale = 1.0, cape = false } = {}) {
  const parts = [
    { k: "body", g: "cylinder", d: [0.16 * scale, 0.22 * scale, 0.52 * scale, 8], p: [0, 0.44 * scale, 0], tint: "primary" },
    { k: "head", g: "sphere", d: [0.2 * scale, 10, 8], p: [0, 0.86 * scale, 0], tint: 0xfde68a },
    { k: "legL", g: "cylinder", d: [0.06 * scale, 0.06 * scale, 0.22 * scale, 6], p: [-0.08 * scale, 0.11 * scale, 0], tint: 0x334155 },
    { k: "legR", g: "cylinder", d: [0.06 * scale, 0.06 * scale, 0.22 * scale, 6], p: [0.08 * scale, 0.11 * scale, 0], tint: 0x334155 },
  ];
  if (hat === "crown") {
    parts.push({ k: "crown", g: "cylinder", d: [0.16 * scale, 0.14 * scale, 0.14 * scale, 6], p: [0, 1.08 * scale, 0], tint: 0xfbbf24 });
  } else if (hat === "wizard") {
    parts.push({ k: "hat", g: "cone", d: [0.24 * scale, 0.42 * scale, 8], p: [0, 1.2 * scale, 0], tint: 0x7c3aed });
  } else if (hat === "straw") {
    parts.push({ k: "brim", g: "cylinder", d: [0.3 * scale, 0.3 * scale, 0.04 * scale, 10], p: [0, 1.02 * scale, 0], tint: 0xfde047 });
    parts.push({ k: "top", g: "cylinder", d: [0.14 * scale, 0.16 * scale, 0.14 * scale, 8], p: [0, 1.1 * scale, 0], tint: 0xfacc15 });
  } else if (hat === "cap") {
    parts.push({ k: "cap", g: "sphere", d: [0.21 * scale, 8, 6], p: [0, 0.96 * scale, 0], s: [1, 0.6, 1.15], tint: 0x1d4ed8 });
  }
  if (cape) {
    parts.push({ k: "cape", g: "box", d: [0.38 * scale, 0.56 * scale, 0.06 * scale], p: [0, 0.48 * scale, 0.2 * scale], r: [0.18, 0, 0], tint: 0xdc2626 });
  }
  return parts;
}

/**
 * Archetype catalog: maps concise archetype keys to parametric silhouette builders.
 * Every concrete noun in wordLibrary1000.js references either a hand-crafted prefab in
 * creationRenderer.js OR one of these recognizable multi-part silhouettes + default color.
 */
const ARCHETYPE_SPECS = {
  bear: () => buildQuadruped({ body: [0.36, 0.4, 1.25], headY: 0.64, headR: 0.26, ear: "round", tail: "pom", accent: 0xd6a674 }),
  cow: () => buildQuadruped({ body: [0.34, 0.42, 1.38], headY: 0.64, headR: 0.22, legH: 0.32, ear: "pointed", horn: true, spots: true, accent: 0x1e293b }),
  deer: () => buildQuadruped({ body: [0.26, 0.46, 1.35], headY: 0.78, headR: 0.18, legH: 0.42, antlers: true, tail: "pom", neckH: 0.24 }),
  dinosaur: () => buildQuadruped({ body: [0.36, 0.48, 1.55], headR: 0.2, legH: 0.36, neckH: 0.42, tail: "long", ear: "none" }),
  elephant: () => buildQuadruped({ body: [0.44, 0.52, 1.3], headY: 0.72, headR: 0.3, legH: 0.38, ear: "flat", trunk: true, tail: "long" }),
  fox: () => buildQuadruped({ body: [0.24, 0.32, 1.35], headY: 0.52, headR: 0.2, ear: "pointed", tail: "bushy", accent: 0xffffff }),
  giraffe: () => buildQuadruped({ body: [0.28, 0.52, 1.3], headR: 0.17, legH: 0.48, neckH: 0.72, horn: true, spots: true, accent: 0x92400e }),
  goat: () => buildQuadruped({ body: [0.26, 0.38, 1.3], headY: 0.6, headR: 0.19, legH: 0.3, horn: true, tail: "pom" }),
  horse: () => buildQuadruped({ body: [0.32, 0.5, 1.48], headR: 0.2, legH: 0.46, neckH: 0.32, tail: "long", ear: "pointed" }),
  lion: () => buildQuadruped({ body: [0.32, 0.4, 1.38], headY: 0.62, headR: 0.24, legH: 0.3, mane: true, tail: "long", ear: "round" }),
  monkey: () => buildQuadruped({ body: [0.24, 0.34, 1.1], headY: 0.62, headR: 0.22, ear: "round", tail: "long", accent: 0xfde68a }),
  mouse: () => buildQuadruped({ body: [0.18, 0.2, 1.25], headY: 0.32, headZ: -0.2, headR: 0.14, legH: 0.12, ear: "round", tail: "long", accent: 0xfbcfe8 }),
  panda: () => buildQuadruped({ body: [0.35, 0.38, 1.25], headY: 0.62, headR: 0.25, ear: "round", spots: true, tail: "pom", accent: 0x111827 }),
  pig: () => buildQuadruped({ body: [0.32, 0.34, 1.28], headY: 0.52, headR: 0.22, ear: "pointed", snout: 0.13, tail: "pom", accent: 0xf472b6 }),
  rabbit: () => buildQuadruped({ body: [0.22, 0.26, 1.18], headY: 0.46, headR: 0.17, legH: 0.16, ear: "tall", tail: "pom" }),
  sheep: () => buildQuadruped({ body: [0.34, 0.38, 1.22], headY: 0.54, headR: 0.19, legH: 0.24, ear: "round", spots: true, tail: "pom", accent: 0xffffff }),
  squirrel: () => buildQuadruped({ body: [0.18, 0.24, 1.15], headY: 0.42, headR: 0.14, legH: 0.14, ear: "pointed", tail: "bushy", accent: 0xd97706 }),
  tiger: () => buildQuadruped({ body: [0.32, 0.4, 1.4], headY: 0.6, headR: 0.23, legH: 0.3, ear: "round", stripes: true, tail: "long" }),
  turtle: () => buildQuadruped({ body: [0.26, 0.2, 1.1], headY: 0.24, headZ: -0.34, headR: 0.12, legH: 0.12, ear: "none", shell: true, accent: 0x15803d }),
  wolf: () => buildQuadruped({ body: [0.28, 0.38, 1.42], headY: 0.58, headR: 0.21, legH: 0.3, ear: "pointed", tail: "bushy", accent: 0xcbd5e1 }),
  zebra: () => buildQuadruped({ body: [0.31, 0.48, 1.45], headR: 0.19, legH: 0.44, neckH: 0.28, stripes: true, tail: "long" }),

  bird_generic: () => buildBird({}),
  chicken: () => buildBird({ bodyR: 0.22, wingSpan: 0.42, comb: true }),
  duck: () => buildBird({ bodyR: 0.22, wingSpan: 0.44, beak: 0.2, accent: 0xf59e0b }),
  eagle: () => buildBird({ bodyR: 0.24, wingSpan: 0.88, beak: 0.2 }),
  owl: () => buildBird({ bodyR: 0.24, wingSpan: 0.5, tufts: true }),
  parrot: () => buildBird({ bodyR: 0.2, wingSpan: 0.52, accent: 0xfacc15 }),
  penguin: () => buildBird({ bodyR: 0.24, wingSpan: 0.36, tuxedo: true }),

  whale: () => buildAquatic("whale"),
  shark: () => buildAquatic("shark"),
  dolphin: () => buildAquatic("dolphin"),
  crab: () => buildAquatic("crab"),
  lobster: () => buildAquatic("lobster"),
  octopus: () => buildAquatic("octopus"),
  jellyfish: () => buildAquatic("jellyfish"),
  squid: () => buildAquatic("squid"),
  starfish: () => buildAquatic("starfish"),
  frog: () => buildAquatic("frog"),
  shell: () => buildAquatic("shell"),

  butterfly: () => buildInsect("butterfly"),
  bat: () => buildInsect("bat"),
  bee: () => buildInsect("bee"),
  ant: () => buildInsect("ant"),
  snake: () => buildInsect("snake"),

  banana: () => buildFood("banana"),
  cake: () => buildFood("cake"),
  carrot: () => buildFood("carrot"),
  grape: () => buildFood("grape"),
  mushroom: () => buildFood("mushroom"),
  pineapple: () => buildFood("pineapple"),
  pizza: () => buildFood("pizza"),
  drink: () => buildFood("drink"),
  bowl_food: () => buildFood("bowl_food"),
  bread: () => buildFood("bread"),
  strawberry: () => buildFood("strawberry"),
  watermelon: () => buildFood("watermelon"),
  fruit_round: () => buildFood("fruit_round"),

  mountain: () => buildNature("mountain"),
  palm: () => buildNature("palm"),
  bamboo: () => buildNature("bamboo"),
  crystal: () => buildNature("crystal"),
  fire: () => buildNature("fire"),
  sun: () => buildNature("sun"),
  moon: () => buildNature("moon"),
  star: () => buildNature("star"),
  cloud: () => buildNature("cloud"),
  coral: () => buildNature("coral"),
  bush: () => buildNature("bush"),
  rock: () => buildNature("rock"),

  car: () => buildVehicle("car"),
  bus: () => buildVehicle("bus"),
  truck: () => buildVehicle("truck"),
  bike: () => buildVehicle("bike"),
  plane: () => buildVehicle("plane"),
  train: () => buildVehicle("train"),
  wheel: () => buildVehicle("wheel"),

  castle: () => buildStructure("castle"),
  tower: () => buildStructure("tower"),
  windmill: () => buildStructure("windmill"),
  bridge: () => buildStructure("bridge"),
  gate: () => buildStructure("gate"),
  building: () => buildStructure("building"),

  book: () => buildProp("book"),
  lantern: () => buildProp("lantern"),
  clock: () => buildProp("clock"),
  sofa: () => buildProp("sofa"),
  chest: () => buildProp("chest"),
  barrel: () => buildProp("barrel"),
  anchor: () => buildProp("anchor"),
  hat: () => buildProp("hat"),
  heart: () => buildProp("heart"),
  tool: () => buildProp("tool"),
  robot: () => buildProp("robot"),
  bag: () => buildProp("bag"),
  vase: () => buildProp("vase"),
  ring: () => buildProp("ring"),
  shoe: () => buildProp("shoe"),
  shirt: () => buildProp("shirt"),
  bone: () => buildProp("bone"),
  cabinet: () => buildProp("cabinet"),

  char_king: () => buildCharacter({ hat: "crown", cape: true }),
  char_wizard: () => buildCharacter({ hat: "wizard", cape: true }),
  char_farmer: () => buildCharacter({ hat: "straw" }),
  char_cap: () => buildCharacter({ hat: "cap" }),
  char_giant: () => buildCharacter({ scale: 1.55 }),
  char_kid: () => buildCharacter({ scale: 0.72 }),
  char_person: () => buildCharacter({}),
};

export function getProceduralAssetSpec(archetype) {
  const fn = ARCHETYPE_SPECS[archetype];
  return fn ? fn() : null;
}

export function listSupportedArchetypes() {
  return Object.keys(ARCHETYPE_SPECS);
}
