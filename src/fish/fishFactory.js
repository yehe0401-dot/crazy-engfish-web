// High-Detail Textured 3D Fish meshes with procedural 512x256 scale, stripe, gill & fin-ray CanvasTextures!

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { applyPainterlyStyle } from "../world/painterlyStyle.js";
import { clamp, hexToCss } from "../utils/utils.js";

const geoCache = {};
const matCache = new Map();

function sharedGeo(key, make) {
  if (!geoCache[key]) {
    geoCache[key] = make();
    geoCache[key].userData.shared = true;
  }
  return geoCache[key];
}

/** Generates a crisp 512x256 anatomical fish-scale + dorsal gradient + stripe + gill texture. */
function makeFishScaleTexture(look) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");

  const colA = hexToCss(look.colorA);
  const colB = hexToCss(look.colorB);
  const finC = hexToCss(look.finColor);

  // Dorsal -> lateral -> belly gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, finC);
  grad.addColorStop(0.28, colA);
  grad.addColorStop(0.68, colB);
  grad.addColorStop(1.0, "#f9f6ee");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Overlapping fish scales
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1.6;
  const stepX = 18;
  const stepY = 16;
  for (let row = 0; row < 17; row++) {
    for (let col = 0; col < 30; col++) {
      const cx = col * stepX + (row % 2 === 0 ? 0 : stepX * 0.5);
      const cy = row * stepY;
      ctx.beginPath();
      ctx.arc(cx, cy, 9, -Math.PI * 0.4, Math.PI * 0.4);
      ctx.stroke();
    }
  }

  // Organic dorsal stripes / speckles
  ctx.fillStyle = "rgba(15, 25, 35, 0.14)";
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 44;
    ctx.beginPath();
    ctx.ellipse(x, 65, 11, 46, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shimmering lateral line
  ctx.strokeStyle = look.glow ? "rgba(180, 255, 255, 0.7)" : "rgba(255, 255, 255, 0.42)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, 128);
  ctx.quadraticCurveTo(256, 114, 475, 130);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  return tex;
}

/** Generates a delicate fin-ray texture for dorsal/pectoral/tail fins. */
function makeFinTexture(look) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, hexToCss(look.colorB));
  grad.addColorStop(1, hexToCss(look.finColor));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = "rgba(255,255,255,0.32)";
  ctx.lineWidth = 2;
  for (let x = 8; x < 128; x += 10) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (x - 64) * 0.2, 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  return tex;
}

function speciesMaterials(species) {
  if (matCache.has(species.id)) return matCache.get(species.id);
  const { look } = species;
  const gradientMap = getToonGradient();

  const bodyTex = makeFishScaleTexture(look);
  const finTex = makeFinTexture(look);

  const body = new THREE.MeshToonMaterial({ map: bodyTex, gradientMap });
  const accent = new THREE.MeshToonMaterial({ color: look.colorB, gradientMap });
  const fin = new THREE.MeshToonMaterial({ map: finTex, gradientMap, side: THREE.DoubleSide });

  if (look.glow) {
    body.emissive = new THREE.Color(look.colorA);
    body.emissiveIntensity = 0.28;
    fin.emissive = new THREE.Color(look.finColor);
    fin.emissiveIntensity = 0.24;
  }
  for (const m of [body, accent, fin]) m.userData.shared = true;
  const mats = { body, accent, fin };
  matCache.set(species.id, mats);
  return mats;
}

const SHAPES = {
  standard: { h: 0.32, w: 0.18 },
  slim: { h: 0.23, w: 0.13 },
  long: { h: 0.14, w: 0.12 },
  flat: { h: 0.09, w: 0.34 },
  billed: { h: 0.25, w: 0.15 },
  round: { h: 0.42, w: 0.34 },
  ray: { h: 0.08, w: 0.56 },
};

export function createFishMesh(species, sizeCm) {
  const { look } = species;
  const shape = SHAPES[look.shape] || SHAPES.standard;
  const mats = speciesMaterials(species);
  const g = new THREE.Group();

  const bodyGeo = sharedGeo("body", () => new THREE.SphereGeometry(0.5, 24, 16));
  const body = new THREE.Mesh(bodyGeo, mats.body);
  body.scale.set(1, shape.h * 2, shape.w * 2);
  g.add(body);

  const tailGeo = sharedGeo("tail", () => new THREE.ConeGeometry(0.5, 1, 5));
  const tail = new THREE.Mesh(tailGeo, mats.fin);
  tail.rotation.z = Math.PI / 2;
  tail.scale.set(shape.h * (look.shape === "ray" ? 0.5 : 0.95), look.shape === "ray" ? 0.72 : 0.36, 0.05);
  tail.position.x = look.shape === "ray" ? -0.78 : -0.58;
  g.add(tail);

  const finGeo = sharedGeo("fin", () => new THREE.ConeGeometry(0.5, 1, 4));
  const dorsal = new THREE.Mesh(finGeo, mats.fin);
  const dorsalH = look.tallDorsal ? 0.48 : 0.24;
  dorsal.scale.set(0.36, dorsalH, 0.035);
  dorsal.position.set(0.02, shape.h + dorsalH * 0.3, 0);
  dorsal.rotation.z = -0.25;
  g.add(dorsal);

  for (const side of [-1, 1]) {
    const pec = new THREE.Mesh(finGeo, mats.fin);
    const wing = look.shape === "ray" ? 0.55 : 0.22;
    pec.scale.set(0.18, wing, 0.03);
    pec.position.set(0.16, -shape.h * 0.32, side * shape.w * 0.88);
    pec.rotation.set(side * 0.75, 0, 2.4);
    g.add(pec);
  }

  const eyeGeo = sharedGeo("eye", () => new THREE.SphereGeometry(0.044, 10, 8));
  const pupilGeo = sharedGeo("pupil", () => new THREE.SphereGeometry(0.023, 8, 8));
  const eyeMat = sharedMat("eyeWhite", 0xf7fbff);
  const pupilMat = sharedMat("pupil", 0x0b121c);
  const eyeY = look.shape === "flat" || look.shape === "ray" ? shape.h + 0.02 : shape.h * 0.25;
  const eyeZ = look.shape === "flat" || look.shape === "ray" ? 0.08 : shape.w * 0.9;
  for (const side of look.shape === "flat" ? [1] : [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(0.3, eyeY, side * eyeZ);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(0.328, eyeY, side * (eyeZ + 0.015));
    if (look.shape === "flat") {
      eye.position.z = side * 0.05;
      pupil.position.z = side * 0.05;
      pupil.position.y = eyeY + 0.016;
    }
    g.add(eye, pupil);
  }

  if (look.whiskers) {
    const whiskGeo = sharedGeo("whisker", () => new THREE.CylinderGeometry(0.008, 0.003, 0.34, 4));
    for (const side of [-1, 1]) {
      for (const tilt of [0.5, 1.1]) {
        const w = new THREE.Mesh(whiskGeo, mats.fin);
        w.position.set(0.46, -shape.h * 0.18, side * shape.w * 0.5);
        w.rotation.set(side * tilt, 0, -1.85);
        g.add(w);
      }
    }
  }

  if (look.shape === "billed") {
    const billGeo = sharedGeo("bill", () => new THREE.ConeGeometry(0.036, 0.48, 7));
    const bill = new THREE.Mesh(billGeo, mats.fin);
    bill.rotation.z = -Math.PI / 2;
    bill.position.x = 0.68;
    g.add(bill);
  }

  if (look.shape === "long") g.scale.x = 1.48;

  const meters = clamp(sizeCm / 100, 0.18, 3.6);
  const wrapper = new THREE.Group();
  wrapper.add(g);
  wrapper.scale.setScalar(meters);
  wrapper.userData.speciesId = species.id;
  wrapper.userData.tail = tail;
  applyPainterlyStyle(wrapper, { kind: "general", rimStrength: 0.40, skipColorMap: true });
  return wrapper;
}

const basicMats = new Map();
function sharedMat(key, color) {
  if (!basicMats.has(key)) {
    const m = new THREE.MeshBasicMaterial({ color });
    m.userData.shared = true;
    basicMats.set(key, m);
  }
  return basicMats.get(key);
}
