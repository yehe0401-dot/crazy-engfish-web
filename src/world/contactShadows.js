// VISUAL_P0-3: Shared contact blob shadows (ground anchoring when realtime shadows are off).
// - One procedural 64x64 DataTexture (no canvas / DOM -> WeChat mini-game safe, 0 asset bytes).
// - One shared material for all NPC discs, so toggling realtime shadows re-tints every disc at once.
// - Player disc: realtime shadows ON -> subtle 0.15 (the sun shadow does the heavy lifting).
// - NPC discs (rigs cast no sun shadow): 0.30 with realtime shadows.
// - Realtime shadows OFF -> all discs strengthen to 0.42 (low quality, perf fallback, low-end WeChat devices).

import * as THREE from "three";

export const CONTACT_SHADOW_OPACITY_REALTIME = 0.15;
export const CONTACT_SHADOW_OPACITY_FALLBACK = 0.42;

let _texture = null;
let _sharedMaterial = null;
let _sharedGeometry = null;
let _realtimeShadows = true;

export function getContactShadowTexture() {
  if (_texture) return _texture;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  let p = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x - c, y - c) / c; // 0 center .. 1 edge
      const t = Math.max(0, Math.min(1, 1 - r));
      const a = t * t * (3 - 2 * t); // smooth radial falloff
      data[p++] = 14;
      data[p++] = 28;
      data[p++] = 48;
      data[p++] = Math.round(a * 255);
    }
  }
  _texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  _texture.magFilter = THREE.LinearFilter;
  _texture.minFilter = THREE.LinearFilter;
  _texture.generateMipmaps = false;
  _texture.needsUpdate = true;
  _texture.userData.shared = true;
  return _texture;
}

export function getContactShadowOpacity() {
  return _realtimeShadows ? CONTACT_SHADOW_OPACITY_REALTIME : CONTACT_SHADOW_OPACITY_FALLBACK;
}

// Rig NPCs (buildCuteAnimalRig) do not cast sun shadows, so their disc stays a bit stronger even with
// realtime shadows on; it still climbs to the full fallback strength when realtime shadows drop out.
export const NPC_CONTACT_SHADOW_OPACITY_REALTIME = 0.3;
export function getNpcContactShadowOpacity() {
  return _realtimeShadows ? NPC_CONTACT_SHADOW_OPACITY_REALTIME : CONTACT_SHADOW_OPACITY_FALLBACK;
}

export function areRealtimeShadowsActive() {
  return _realtimeShadows;
}

/** Called by core.setQuality() and the runtime perf fallback. */
export function setContactShadowStrength(realtimeShadowsOn) {
  _realtimeShadows = Boolean(realtimeShadowsOn);
  if (_sharedMaterial) _sharedMaterial.opacity = getNpcContactShadowOpacity();
}

export function createContactShadowMaterial(opacity = getContactShadowOpacity()) {
  return new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    fog: true,
  });
}

function getSharedMaterial() {
  if (!_sharedMaterial) {
    _sharedMaterial = createContactShadowMaterial(getNpcContactShadowOpacity());
    _sharedMaterial.userData.shared = true;
  }
  return _sharedMaterial;
}

function getSharedGeometry() {
  if (!_sharedGeometry) {
    _sharedGeometry = new THREE.PlaneGeometry(1, 1);
    _sharedGeometry.rotateX(-Math.PI / 2);
    _sharedGeometry.userData.shared = true;
  }
  return _sharedGeometry;
}

/** Soft ground disc for characters/props; parent at feet level (y = 0). */
export function createContactShadowDisc(diameter = 1.0, y = 0.02) {
  const mesh = new THREE.Mesh(getSharedGeometry(), getSharedMaterial());
  mesh.name = "contact_shadow";
  mesh.scale.set(diameter, 1, diameter);
  mesh.position.y = y;
  mesh.renderOrder = 2;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData.contactShadow = true;
  mesh.userData.noCollision = true;
  mesh.raycast = () => {};
  return mesh;
}
