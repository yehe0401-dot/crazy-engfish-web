// BATCH_06: CHARACTER_TOUR_AND_ISLAND_GUARDIAN_V1 — Modular Character Appearance Registry.
// Preserves all 5 existing ANIMAL_SKINS (shiba, bunny, cat, hero_m, hero_f) and cute_animal_v1 rig.
// Basic customization is 100% free from start and strictly cosmetic (zero stat/fishing/surf effect).

export const APPEARANCE_REGISTRY_VERSION = 1;

export const APPEARANCE_CATEGORIES = Object.freeze([
  "BASE_BODY",
  "BODY_PROPORTION",
  "BODY_COLOR",
  "FACE",
  "EYES",
  "EAR_VARIANT",
  "TOP",
  "BOTTOM",
  "SHOES",
  "HAT",
  "ACCESSORY",
]);

const ALL_BODIES = Object.freeze(["body_shiba", "body_bunny", "body_cat", "body_hero_m", "body_hero_f"]);
const RIG_V1 = Object.freeze(["cute_animal_v1"]);

function part(id, category, extra = {}) {
  return Object.freeze({
    id,
    category,
    assetId: extra.assetId || id,
    labelZh: extra.labelZh || id,
    compatibleBodyIds: extra.compatibleBodyIds || ALL_BODIES,
    compatibleRigIds: extra.compatibleRigIds || RIG_V1,
    attachmentPointId: extra.attachmentPointId || category.toLowerCase(),
    materialFamily: extra.materialFamily || "toon_shared",
    availableColors: extra.availableColors || [],
    incompatiblePartIds: extra.incompatiblePartIds || [],
    lodVariants: extra.lodVariants || ["lod0", "lod1"],
    starterAvailable: extra.starterAvailable !== false,
    requiredKnowledgeId: extra.requiredKnowledgeId || null,
    enabled: extra.enabled !== false,
    ...extra,
  });
}

export const APPEARANCE_PARTS = Object.freeze([
  // BASE_BODY (1:1 mapping to ANIMAL_SKINS 0..4)
  part("body_shiba", "BASE_BODY", { labelZh: "柴犬", legacySkinIndex: 0, defaultFur: 0xe8a44c, defaultBelly: 0xfff3dc, defaultEarInner: 0xd97d54, defaultEarStyle: "pointy" }),
  part("body_bunny", "BASE_BODY", { labelZh: "垂耳兔", legacySkinIndex: 1, defaultFur: 0xf7f2ea, defaultBelly: 0xffffff, defaultEarInner: 0xffa8be, defaultEarStyle: "floppy" }),
  part("body_cat", "BASE_BODY", { labelZh: "橘猫", legacySkinIndex: 2, defaultFur: 0xf09246, defaultBelly: 0xfff5e0, defaultEarInner: 0xf28c8c, defaultEarStyle: "cat" }),
  part("body_hero_m", "BASE_BODY", { labelZh: "小狐狸", legacySkinIndex: 3, defaultFur: 0xd96b38, defaultBelly: 0xfff6e5, defaultEarInner: 0x3b2c26, defaultEarStyle: "pointy" }),
  part("body_hero_f", "BASE_BODY", { labelZh: "小海獭", legacySkinIndex: 4, defaultFur: 0xc2956e, defaultBelly: 0xfff3e0, defaultEarInner: 0xff9eb5, defaultEarStyle: "cat" }),

  // BODY_PROPORTION (strictly cosmetic visual scale; never alters collision/speed/stats)
  part("prop_standard", "BODY_PROPORTION", { labelZh: "标准体型", scaleX: 1.0, scaleY: 1.0, scaleZ: 1.0 }),
  part("prop_chubby", "BODY_PROPORTION", { labelZh: "圆润萌态", scaleX: 1.07, scaleY: 0.96, scaleZ: 1.07 }),
  part("prop_slim", "BODY_PROPORTION", { labelZh: "轻盈修长", scaleX: 0.95, scaleY: 1.05, scaleZ: 0.95 }),

  // BODY_COLOR (shared toon palette)
  part("fur_golden", "BODY_COLOR", { labelZh: "暖金毛色", hex: 0xe8a44c, bellyHex: 0xfff3dc }),
  part("fur_cream", "BODY_COLOR", { labelZh: "奶油雪白", hex: 0xf7f2ea, bellyHex: 0xffffff }),
  part("fur_orange", "BODY_COLOR", { labelZh: "元气橘色", hex: 0xf09246, bellyHex: 0xfff5e0 }),
  part("fur_fox", "BODY_COLOR", { labelZh: "晚霞红棕", hex: 0xd96b38, bellyHex: 0xfff6e5 }),
  part("fur_otter", "BODY_COLOR", { labelZh: "海獭浅褐", hex: 0xc2956e, bellyHex: 0xfff3e0 }),
  part("fur_mist", "BODY_COLOR", { labelZh: "海雾灰蓝", hex: 0x8fa7bc, bellyHex: 0xf0f6fa }),

  // FACE
  part("face_rosy", "FACE", { labelZh: "元气腮红", cheekHex: 0xff8e9e }),
  part("face_sunny", "FACE", { labelZh: "阳光暖颊", cheekHex: 0xffb07c }),
  part("face_calm", "FACE", { labelZh: "柔和微笑", cheekHex: 0xf29ca8 }),

  // EYES
  part("eyes_classic", "EYES", { labelZh: "经典圆眼", eyeHex: 0x101820 }),
  part("eyes_ocean", "EYES", { labelZh: "深海星眸", eyeHex: 0x1b3b5a }),
  part("eyes_amber", "EYES", { labelZh: "琥珀亮眼", eyeHex: 0x3b2410 }),

  // EAR_VARIANT
  part("ear_pointy", "EAR_VARIANT", { labelZh: "立耳", earStyle: "pointy" }),
  part("ear_floppy", "EAR_VARIANT", { labelZh: "垂耳", earStyle: "floppy" }),
  part("ear_cat", "EAR_VARIANT", { labelZh: "猫耳", earStyle: "cat" }),

  // TOP
  part("top_forest", "TOP", { labelZh: "森绿航海服", hex: 0x3da854 }),
  part("top_ocean", "TOP", { labelZh: "蔚蓝水手衫", hex: 0x3498db }),
  part("top_teal", "TOP", { labelZh: "海盐青衣", hex: 0x2f8f7b }),
  part("top_navy", "TOP", { labelZh: "深海藏青", hex: 0x2a6fb8 }),
  part("top_coral", "TOP", { labelZh: "珊瑚粉衫", hex: 0xe05a7a }),
  part("top_sun", "TOP", { labelZh: "暖阳鹅黄", hex: 0xe8b948 }),

  // BOTTOM
  part("bot_classic", "BOTTOM", { labelZh: "经典短裙/裤", hex: 0x5c3a21 }),
  part("bot_denim", "BOTTOM", { labelZh: "牛仔海蓝", hex: 0x2f5a87 }),
  part("bot_sand", "BOTTOM", { labelZh: "沙滩卡其", hex: 0xc4a476 }),

  // SHOES
  part("shoes_boots", "SHOES", { labelZh: "航海短靴", hex: 0x5c3a21 }),
  part("shoes_sandals", "SHOES", { labelZh: "轻便凉鞋", hex: 0xa67448 }),

  // HAT (aligned with BATCH_03 HAT model capability)
  part("hat_cap_green", "HAT", { labelZh: "青草渔夫帽", hex: 0x35964a }),
  part("hat_cap_blue", "HAT", { labelZh: "海风渔夫帽", hex: 0x2b82bd }),
  part("hat_cap_teal", "HAT", { labelZh: "海盐水手帽", hex: 0x247362 }),
  part("hat_straw", "HAT", { labelZh: "阳光草帽", hex: 0xe8b954, creationSemanticId: "hat" }),
  part("hat_coral", "HAT", { labelZh: "珊瑚贝壳帽", hex: 0xc44564 }),
  part("hat_none", "HAT", { labelZh: "不戴帽子", hex: null }),

  // ACCESSORY
  part("acc_scarf_red", "ACCESSORY", { labelZh: "红围巾", hex: 0xd94848 }),
  part("acc_scarf_gold", "ACCESSORY", { labelZh: "金黄围巾", hex: 0xf0ca6b }),
  part("acc_scarf_cyan", "ACCESSORY", { labelZh: "海风青巾", hex: 0x4ee6ff }),
  part("acc_none", "ACCESSORY", { labelZh: "无饰品", hex: null }),
]);

export const APPEARANCE_PARTS_BY_ID = Object.freeze(
  Object.fromEntries(APPEARANCE_PARTS.map((p) => [p.id, p]))
);

export const LEGACY_SKIN_TO_APPEARANCE = Object.freeze([
  { baseBodyId: "body_shiba", bodyColorId: "fur_golden", earVariantId: "ear_pointy", topId: "top_forest", hatId: "hat_cap_green", accessoryId: "acc_scarf_red" },
  { baseBodyId: "body_bunny", bodyColorId: "fur_cream", earVariantId: "ear_floppy", topId: "top_ocean", hatId: "hat_cap_blue", accessoryId: "acc_scarf_gold" },
  { baseBodyId: "body_cat", bodyColorId: "fur_orange", earVariantId: "ear_cat", topId: "top_teal", hatId: "hat_cap_teal", accessoryId: "acc_scarf_cyan" },
  { baseBodyId: "body_hero_m", bodyColorId: "fur_fox", earVariantId: "ear_pointy", topId: "top_navy", hatId: "hat_cap_blue", accessoryId: "acc_scarf_gold" },
  { baseBodyId: "body_hero_f", bodyColorId: "fur_otter", earVariantId: "ear_cat", topId: "top_coral", hatId: "hat_coral", accessoryId: "acc_scarf_cyan" },
]);

export function getCompatibleParts(category, currentAppearance = {}) {
  const bodyId = currentAppearance?.BASE_BODY || currentAppearance?.baseBodyId || "body_shiba";
  const selectedIds = new Set(Object.values(currentAppearance || {}).filter((v) => typeof v === "string"));
  return APPEARANCE_PARTS
    .filter((p) => {
      if (!p.enabled || p.category !== category) return false;
      if (category !== "BASE_BODY" && !p.compatibleBodyIds.includes(bodyId)) return false;
      if (p.incompatiblePartIds.some((bad) => selectedIds.has(bad))) return false;
      return true;
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function migrateLegacySkinIndex(skinIndex = 0) {
  const safeIdx = ((Number(skinIndex) || 0) % LEGACY_SKIN_TO_APPEARANCE.length + LEGACY_SKIN_TO_APPEARANCE.length) % LEGACY_SKIN_TO_APPEARANCE.length;
  const preset = LEGACY_SKIN_TO_APPEARANCE[safeIdx];
  return {
    version: 1,
    baseBodyId: preset.baseBodyId,
    rigId: "cute_animal_v1",
    bodyProportionId: "prop_standard",
    bodyColorId: preset.bodyColorId,
    faceId: "face_rosy",
    eyeId: "eyes_classic",
    hairOrFurId: null,
    earVariantId: preset.earVariantId,
    outfit: {
      topId: preset.topId,
      bottomId: "bot_classic",
      shoesId: "shoes_boots",
      hatId: preset.hatId,
      accessoryIds: preset.accessoryId ? [preset.accessoryId] : [],
    },
    colors: {},
    patternReferences: {}, // Reserved for PERFECT_06 custom pattern MODs
    revision: 0,
  };
}

/** Converts a modular appearance object into a buildCuteAnimalRig-compatible skin object. */
export function resolveAppearanceToSkin(appearance, fallbackSkinIndex = 0) {
  const ap = appearance || migrateLegacySkinIndex(fallbackSkinIndex);
  const body = APPEARANCE_PARTS_BY_ID[ap.baseBodyId] || APPEARANCE_PARTS_BY_ID.body_shiba;
  const fur = APPEARANCE_PARTS_BY_ID[ap.bodyColorId];
  const ear = APPEARANCE_PARTS_BY_ID[ap.earVariantId];
  const prop = APPEARANCE_PARTS_BY_ID[ap.bodyProportionId] || APPEARANCE_PARTS_BY_ID.prop_standard;
  const top = APPEARANCE_PARTS_BY_ID[ap.outfit?.topId] || APPEARANCE_PARTS_BY_ID.top_forest;
  const hat = APPEARANCE_PARTS_BY_ID[ap.outfit?.hatId] || APPEARANCE_PARTS_BY_ID.hat_cap_green;
  const accId = Array.isArray(ap.outfit?.accessoryIds) ? ap.outfit.accessoryIds[0] : null;
  const acc = accId ? APPEARANCE_PARTS_BY_ID[accId] : APPEARANCE_PARTS_BY_ID.acc_scarf_red;

  return {
    id: body.id.replace("body_", ""),
    name: body.labelZh,
    fur: ap.colors?.fur ?? fur?.hex ?? body.defaultFur,
    belly: fur?.bellyHex ?? body.defaultBelly,
    earInner: body.defaultEarInner,
    earStyle: ear?.earStyle || body.defaultEarStyle || "pointy",
    tunic: ap.colors?.top ?? top?.hex ?? 0x3da854,
    cap: hat?.hex ?? null,
    scarf: acc?.hex ?? null,
    proportion: { x: prop.scaleX ?? 1, y: prop.scaleY ?? 1, z: prop.scaleZ ?? 1 },
    legacySkinIndex: body.legacySkinIndex ?? fallbackSkinIndex,
  };
}
