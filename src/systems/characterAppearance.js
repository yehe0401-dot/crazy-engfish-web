// BATCH_06: CHARACTER_TOUR_AND_ISLAND_GUARDIAN_V1 — Player Appearance Management,
// Deterministic Seeded NPC Appearance Generation (persisted compact part IDs),
// Clothing Creation Adapter, and Shared Material Cache.

import * as THREE from "three";
import {
  APPEARANCE_REGISTRY_VERSION,
  APPEARANCE_CATEGORIES,
  APPEARANCE_PARTS_BY_ID,
  getCompatibleParts,
  migrateLegacySkinIndex,
  resolveAppearanceToSkin,
} from "../data/appearanceRegistry.js";
import { SharedAssetRegistry } from "../world/sharedAssetRegistry.js";

/** Mulberry32 deterministic PRNG (contract-specified). */
export function createSeededRandom(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return function next() {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickSeeded(items, random) {
  if (!Array.isArray(items) || items.length === 0) return null;
  return items[Math.floor(random() * items.length)];
}

/** Stable string hash for deterministic per-resident seeds. */
export function hashResidentSeed(residentId, salt = 0) {
  let h = (2166136261 ^ (salt >>> 0)) >>> 0;
  const str = String(residentId || "resident");
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Generates a deterministic, compatible modular appearance from a numeric seed.
 * Always sorts candidates by stable part ID so load order never alters output.
 */
export function generateResidentAppearance(seed, registryAdapter = null) {
  const random = createSeededRandom(seed);
  const raw = {};
  const getter = registryAdapter?.getCompatibleParts || getCompatibleParts;

  for (const category of APPEARANCE_CATEGORIES) {
    const candidates = getter(category, raw)
      .filter((p) => p && p.enabled && p.starterAvailable !== false)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const selected = pickSeeded(candidates, random);
    raw[category] = selected?.id ?? null;
  }

  return {
    version: 1,
    baseBodyId: raw.BASE_BODY || "body_shiba",
    rigId: "cute_animal_v1",
    bodyProportionId: raw.BODY_PROPORTION || "prop_standard",
    bodyColorId: raw.BODY_COLOR || "fur_golden",
    faceId: raw.FACE || "face_rosy",
    eyeId: raw.EYES || "eyes_classic",
    hairOrFurId: null,
    earVariantId: raw.EAR_VARIANT || "ear_pointy",
    outfit: {
      topId: raw.TOP || "top_forest",
      bottomId: raw.BOTTOM || "bot_classic",
      shoesId: raw.SHOES || "shoes_boots",
      hatId: raw.HAT || "hat_cap_green",
      accessoryIds: raw.ACCESSORY && raw.ACCESSORY !== "acc_none" ? [raw.ACCESSORY] : [],
    },
    colors: {},
    patternReferences: {},
    revision: 1,
  };
}

/**
 * Ensures a resident has a permanently persisted appearance record in worldRuntime.
 * Generates ONCE and saves compact selected part IDs so future registry expansions,
 * chunk reloads, or multi-observer sessions NEVER alter the resident's appearance.
 */
export function ensureResidentAppearance(worldRuntime, residentId, { seed = null, officialSkinIndex = null, now = Date.now() } = {}) {
  const st = worldRuntime?.state;
  if (!st) return null;
  if (!st.metadata || typeof st.metadata !== "object") st.metadata = {};
  if (!st.metadata.residentAppearances || typeof st.metadata.residentAppearances !== "object") {
    st.metadata.residentAppearances = {};
  }

  const existing = st.metadata.residentAppearances[residentId];
  if (existing && existing.generatedAppearance) {
    return existing;
  }

  const resolvedSeed = seed !== null && seed !== undefined ? (Number(seed) >>> 0) : hashResidentSeed(residentId, 601);
  const generatedAppearance = officialSkinIndex !== null && officialSkinIndex !== undefined
    ? migrateLegacySkinIndex(officialSkinIndex)
    : generateResidentAppearance(resolvedSeed);

  const record = {
    residentId,
    appearanceSeed: resolvedSeed,
    appearanceGeneratorVersion: 1,
    appearanceRegistryVersion: APPEARANCE_REGISTRY_VERSION,
    generatedAppearance,
    appearanceOverrides: {},
    createdAt: now,
    revision: 1,
  };
  st.metadata.residentAppearances[residentId] = record;
  return record;
}

/** Ensures player appearance exists on S.profile with lossless legacy skinIndex migration. */
export function ensurePlayerAppearanceState(S) {
  if (!S || typeof S !== "object") return migrateLegacySkinIndex(0);
  if (!S.profile || typeof S.profile !== "object") {
    S.profile = { skinIndex: 0 };
  }
  if (!S.profile.appearance || typeof S.profile.appearance !== "object") {
    S.profile.appearance = migrateLegacySkinIndex(S.profile.skinIndex ?? 0);
  }
  return S.profile.appearance;
}

export function validatePlayerAppearance(draft) {
  if (!draft || typeof draft !== "object") return { ok: false, reason: "INVALID_APPEARANCE" };
  const body = APPEARANCE_PARTS_BY_ID[draft.baseBodyId];
  if (!body || body.category !== "BASE_BODY" || !body.enabled) {
    return { ok: false, reason: "INVALID_BASE_BODY" };
  }
  const checkPart = (id, cat) => {
    if (!id) return true;
    const p = APPEARANCE_PARTS_BY_ID[id];
    return Boolean(p && p.category === cat && p.enabled && p.compatibleBodyIds.includes(body.id));
  };
  if (!checkPart(draft.bodyProportionId, "BODY_PROPORTION")) return { ok: false, reason: "INCOMPATIBLE_PROPORTION" };
  if (!checkPart(draft.bodyColorId, "BODY_COLOR")) return { ok: false, reason: "INCOMPATIBLE_COLOR" };
  if (!checkPart(draft.earVariantId, "EAR_VARIANT")) return { ok: false, reason: "INCOMPATIBLE_EAR" };
  if (!checkPart(draft.outfit?.topId, "TOP")) return { ok: false, reason: "INCOMPATIBLE_TOP" };
  if (!checkPart(draft.outfit?.hatId, "HAT")) return { ok: false, reason: "INCOMPATIBLE_HAT" };
  return { ok: true };
}

export function createAppearanceDraft(S) {
  const current = ensurePlayerAppearanceState(S);
  return JSON.parse(JSON.stringify(current));
}

export function commitAppearanceDraft(S, draft) {
  const chk = validatePlayerAppearance(draft);
  if (!chk.ok) return chk;
  const current = ensurePlayerAppearanceState(S);
  const next = JSON.parse(JSON.stringify(draft));
  next.revision = (current.revision || 0) + 1;
  S.profile.appearance = next;
  const skin = resolveAppearanceToSkin(next, S.profile.skinIndex ?? 0);
  S.profile.skinIndex = skin.legacySkinIndex;
  return { ok: true, appearance: next, skin };
}

/** Adapts a registered BATCH_03 clothing creation (e.g. HAT / RED HAT) onto player appearance. */
export function applyClothingCreationToAppearance(S, creationEntity) {
  if (!creationEntity || creationEntity.semanticId !== "hat") {
    return { ok: false, reason: "UNSUPPORTED_CLOTHING_CREATION" };
  }
  const current = ensurePlayerAppearanceState(S);
  const draft = createAppearanceDraft(S);
  draft.outfit.hatId = "hat_straw";
  if (creationEntity.attributes?.colorHex) {
    draft.colors = { ...(draft.colors || {}), hat: creationEntity.attributes.colorHex };
  }
  const res = commitAppearanceDraft(S, draft);
  if (!res.ok) return res;
  return { ok: true, appliedPartId: "hat_straw", appearance: res.appearance, previousRevision: current.revision };
}

/**
 * Shared character material/geometry helper backed by SharedAssetRegistry.
 * Ensures 30 NPCs sharing colors reuse identical THREE.Material instances while
 * keeping each character's Group/transform pose completely independent!
 */
export function acquireSharedCharacterMaterial(assetRegistry, family, hexColor) {
  const reg = assetRegistry || new SharedAssetRegistry();
  const key = SharedAssetRegistry.makeKey(`char_${family}`, 0, String(hexColor ?? 0xffffff));
  return {
    key,
    material: reg.acquire(
      key,
      () => new THREE.MeshLambertMaterial({ color: hexColor ?? 0xffffff }),
      "material"
    ),
  };
}
