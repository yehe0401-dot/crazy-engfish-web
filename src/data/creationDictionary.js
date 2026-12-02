import { V2_NOUN_BINDINGS, V2_ADJ_BINDINGS, V2_NUM_BINDINGS, V2_SAFETY_BLOCKED_WORDS } from "./wordLibrary1000.js";
// BATCH_03: ENGLISH_CREATION_ENGINE_V1 — Compact Authoritative Creation Dictionary,
// Morphology/Compound Registry, Reserved Deep-Sea Expressions (RESERVED_BATCH05),
// and Prefabricated Model & Capability Registry.

export const KNOWLEDGE_TYPES = Object.freeze({
  NOUN: "NOUN",
  ADJECTIVE: "ADJECTIVE",
  RELATION: "RELATION",
  FUNCTION_WORD: "FUNCTION_WORD",
  AFFIX: "AFFIX",
  ROOT: "ROOT",
  COMPOUND: "COMPOUND",
  BEHAVIOR_PHRASE: "BEHAVIOR_PHRASE",
  CONDITIONAL_EXPRESSION: "CONDITIONAL_EXPRESSION",
  PERMANENT_EXPRESSION: "PERMANENT_EXPRESSION",
});

export const FUNCTION_WORDS = Object.freeze(["A", "AN", "THE", "IS", "ARE"]);

export const NUMBER_WORDS = Object.freeze({
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5,
  SIX: 6,
  SEVEN: 7,
  EIGHT: 8,
  NINE: 9,
  TEN: 10,
});

export const WORD_ALIASES = Object.freeze({
  CITYS: "CITIES",
  APPLEES: "APPLES",
  FISHES: "FISH",
  CATTS: "CATS",
  TEACHOR: "TEACHER",
  FLOWERES: "FLOWERS",
  HOUSSES: "HOUSES",
});

// Registered plural -> canonical singular noun mapping (avoids blind trailing-S stripping!)
export const PLURAL_TO_SINGULAR = Object.freeze({
  APPLES: "APPLE",
  CATS: "CAT",
  DOGS: "DOG",
  TREES: "TREE",
  FLOWERS: "FLOWER",
  HOUSES: "HOUSE",
  TABLES: "TABLE",
  CHAIRS: "CHAIR",
  ROCKS: "ROCK",
  FISH: "FISH",
  RODS: "ROD",
  BOATS: "BOAT",
  CLOUDS: "CLOUD",
  BALLS: "BALL",
  GARDENS: "GARDEN",
  PONDS: "POND",
  BRIDGES: "BRIDGE",
  HATS: "HAT",
  CITIES: "CITY",
  SUNS: "SUN",
  LIGHTS: "LIGHT",
  SUNFLOWERS: "SUNFLOWER",
  LIGHTHOUSES: "LIGHTHOUSE",
  RAINCOATS: "RAINCOAT",
  SEABIRDS: "SEABIRD",
  SURFBOARDS: "SURFBOARD",
  FARMERS: "FARMER",
  FISHERS: "FISHER",
  BUILDERS: "BUILDER",
});

export const MORPHOLOGY_RULES = Object.freeze([
  { id: "PLURAL_S", operation: "PLURAL", suffix: "S", examples: ["APPLE + S", "CAT + S", "DOG + S"] },
  { id: "AGENT_ER", operation: "DERIVATION", suffix: "ER", examples: ["FARM + ER", "FISH + ER", "BUILD + ER"] },
  { id: "ACTION_ING", operation: "DERIVATION", suffix: "ING", examples: ["FISH + ING", "BUILD + ING", "DANCE + ING"] },
  { id: "NOUN_ION", operation: "DERIVATION", suffix: "ION", examples: ["PROTECT + ION", "CONNECT + ION"] },
]);

export const REGISTERED_DERIVATIONS = Object.freeze({
  "FARM+ER": { canonical: "FARMER", semanticId: "farmer", meaningZh: "农夫", abstractOrUnimplemented: true },
  "FISH+ER": { canonical: "FISHER", semanticId: "fisher", meaningZh: "渔夫", abstractOrUnimplemented: true },
  "BUILD+ER": { canonical: "BUILDER", semanticId: "builder", meaningZh: "建造者", abstractOrUnimplemented: true },
  "FISH+ING": { canonical: "FISHING", semanticId: "fishing", meaningZh: "钓鱼", abstractOrUnimplemented: true },
  "DANCE+ING": { canonical: "DANCING", semanticId: "dancing", meaningZh: "跳舞", abstractOrUnimplemented: true },
  "PROTECT+ION": { canonical: "PROTECTION", semanticId: "protection", meaningZh: "保护", abstractOrUnimplemented: true },
  "CONNECT+ION": { canonical: "CONNECTION", semanticId: "connection", meaningZh: "连接", abstractOrUnimplemented: true },
});

export const REGISTERED_COMPOUNDS = Object.freeze({
  "FISH+ROD": { id: "FISHING_ROD", canonical: "FISHING ROD", semanticId: "fishing_rod", meaningZh: "钓鱼竿", modelId: "fishing_rod", gameplayAdapterId: "EXISTING_ROD_SYSTEM" },
  "SUN+FLOWER": { id: "SUNFLOWER", canonical: "SUNFLOWER", semanticId: "sunflower", meaningZh: "向日葵", modelId: "sunflower", gameplayAdapterId: "DECORATION" },
  "LIGHT+HOUSE": { id: "LIGHTHOUSE", canonical: "LIGHTHOUSE", semanticId: "lighthouse", meaningZh: "灯塔", modelId: "lighthouse", gameplayAdapterId: "EXISTING_ISLAND_BUILDING_SYSTEM" },
  "RAIN+COAT": { id: "RAINCOAT", canonical: "RAINCOAT", semanticId: "raincoat", meaningZh: "雨衣", modelId: null, gameplayAdapterId: "FUTURE_APPEARANCE_SYSTEM" },
  "SEA+BIRD": { id: "SEABIRD", canonical: "SEABIRD", semanticId: "seabird", meaningZh: "海鸟", modelId: "seabird", gameplayAdapterId: "DECORATION" },
  "SURF+BOARD": { id: "SURFBOARD", canonical: "SURFBOARD", semanticId: "surfboard", meaningZh: "冲浪板", modelId: "surfboard", gameplayAdapterId: "EXISTING_VESSEL_SYSTEM" },
});

export const ATTRIBUTE_COMPONENTS = Object.freeze({
  COLOR: Object.freeze({
    allowedValues: ["RED", "BLUE", "GREEN", "YELLOW", "BLACK", "WHITE", "BROWN", "GRAY", "PINK", "PURPLE", "SILVER", "ORANGE", "GOLD"],
    hexMap: Object.freeze({
      RED: 0xe64a45, BLUE: 0x3b96e8, GREEN: 0x46b868, YELLOW: 0xf4cf45,
      BLACK: 0x1e293b, WHITE: 0xf8fafc, BROWN: 0x92400e, GRAY: 0x94a3b8,
      PINK: 0xf472b6, PURPLE: 0xa855f7, SILVER: 0xcbd5e1, ORANGE: 0xf97316, GOLD: 0xfbbf24,
    }),
    applyMode: "SHARED_MATERIAL_PARAMETER",
  }),
  SIZE: Object.freeze({
    allowedValues: ["BIG", "SMALL", "HUGE", "TALL", "SHORT", "LONG"],
    scaleMap: Object.freeze({ BIG: 1.55, SMALL: 0.65, HUGE: 1.95, TALL: 1.4, SHORT: 0.72, LONG: 1.35 }),
    applyMode: "BOUNDED_SCALE",
  }),
  SHAPE: Object.freeze({
    allowedValues: ["ROUND", "SQUARE", "WIDE", "TALL"],
    scaleVecMap: Object.freeze({ ROUND: [1.1, 1.0, 1.1], SQUARE: [1.0, 1.0, 1.0], WIDE: [1.35, 0.85, 1.0], TALL: [0.85, 1.45, 0.85] }),
    applyMode: "BOUNDED_SCALE",
  }),
  EFFECT: Object.freeze({
    allowedValues: ["GLOWING", "DARK", "COLD", "HOT", "TRANSPARENT", "HAPPY", "FAST", "SLOW"],
    applyMode: "VISUAL_STATE_PARAMETER",
  }),
});

export const RELATION_RULES = Object.freeze({
  ON: { id: "ON", meaningZh: "在……上面", operation: "PLACE_ON_SURFACE", requiresSupportSurface: true, example: "APPLE ON TABLE" },
  IN: { id: "IN", meaningZh: "在……里面", operation: "PLACE_INSIDE", requiresContainer: true, example: "FISH IN POND" },
  UNDER: { id: "UNDER", meaningZh: "在……下面", operation: "PLACE_UNDER", requiresClearance: true, example: "CAT UNDER TABLE" },
  NEAR: { id: "NEAR", meaningZh: "在……附近", operation: "PLACE_NEAR", requiresValidNearbySpace: true, example: "TREE NEAR HOUSE" },
  WITH: { id: "WITH", meaningZh: "带有 / 和……一起", operation: "COMPOSE_GROUP", requiresValidGroupLayout: true, example: "HOUSE WITH GARDEN" },
  TO: { id: "TO", meaningZh: "通向 / 到……", operation: "CREATE_DIRECTIONAL_RELATION", example: "CAT TO DOG" },
  FROM: { id: "FROM", meaningZh: "来自 / 从……", operation: "DEFINE_RELATION_ORIGIN", example: "BOAT FROM CAT TO DOG" },
  ABOVE: { id: "ABOVE", meaningZh: "在……上方", operation: "PLACE_ABOVE", example: "BIRD ABOVE TREE" },
  BEHIND: { id: "BEHIND", meaningZh: "在……后面", operation: "PLACE_BEHIND", example: "CAT BEHIND HOUSE" },
  IN_FRONT_OF: { id: "IN_FRONT_OF", meaningZh: "在……前面", operation: "PLACE_IN_FRONT", example: "DOG IN FRONT OF HOUSE" },
  LEFT_OF: { id: "LEFT_OF", meaningZh: "在……左侧", operation: "PLACE_LEFT", example: "CHAIR LEFT TABLE" },
  RIGHT_OF: { id: "RIGHT_OF", meaningZh: "在……右侧", operation: "PLACE_RIGHT", example: "CHAIR RIGHT TABLE" },
});

// Reserved deep-sea expression components (parsed & permission-checked in BATCH_03; runtime animations in BATCH_05)
export const EXPRESSION_REGISTRY = Object.freeze([
  {
    id: "PHRASE_DANCING",
    display: "A DANCING ...",
    meaningZh: "一个会跳舞的……",
    type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE,
    matchPrefix: ["A", "DANCING"],
    optionalArticle: true,
    slot: "TARGET_ENTITY",
    behaviorModuleId: "DANCE",
    runtimeMode: "INTERACTION",
    implementationStatus: "AVAILABLE",
  },
  {
    id: "PHRASE_FLYING",
    display: "A FLYING ...",
    meaningZh: "一个会飞的……",
    type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE,
    matchPrefix: ["A", "FLYING"],
    optionalArticle: true,
    slot: "TARGET_ENTITY",
    behaviorModuleId: "FLY",
    runtimeMode: "INTERACTION",
    implementationStatus: "AVAILABLE",
  },
  {
    id: "PHRASE_TALKING",
    display: "A TALKING ...",
    meaningZh: "一个会说话的……",
    type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE,
    matchPrefix: ["A", "TALKING"],
    optionalArticle: true,
    slot: "TARGET_ENTITY",
    behaviorModuleId: "TALK",
    runtimeMode: "INTERACTION",
    implementationStatus: "AVAILABLE",
  },
  {
    id: "PHRASE_CAN_FLY",
    display: "... THAT CAN FLY",
    meaningZh: "能够飞行的……",
    type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE,
    matchSuffix: ["THAT", "CAN", "FLY"],
    slot: "TARGET_ENTITY",
    behaviorModuleId: "FLY",
    runtimeMode: "INTERACTION",
    implementationStatus: "AVAILABLE",
  },
  {
    id: "EXPRESSION_NIGHT_GLOW",
    display: "... THAT GLOWS AT NIGHT",
    meaningZh: "在夜晚发光的……",
    type: KNOWLEDGE_TYPES.CONDITIONAL_EXPRESSION,
    matchSuffix: ["THAT", "GLOWS", "AT", "NIGHT"],
    slot: "TARGET_ENTITY",
    behaviorModuleId: "GLOW",
    runtimeMode: "CONDITIONAL",
    conditionId: "NIGHT",
    implementationStatus: "AVAILABLE",
  },
  {
    id: "EXPRESSION_PERMANENT_DANCE",
    display: "... THAT NEVER STOPS DANCING",
    meaningZh: "永远跳舞的……",
    type: KNOWLEDGE_TYPES.PERMANENT_EXPRESSION,
    matchSuffix: ["THAT", "NEVER", "STOPS", "DANCING"],
    slot: "TARGET_ENTITY",
    behaviorModuleId: "DANCE",
    runtimeMode: "PERMANENT",
    implementationStatus: "AVAILABLE",
  },
]);

const V2_BEHAVIOR_EXPRESSIONS = [
  { id: "PHRASE_RUNNING", display: "A RUNNING ...", meaningZh: "一个正在奔跑的……", type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE, matchPrefix: ["A", "RUNNING"], optionalArticle: true, slot: "TARGET_ENTITY", behaviorModuleId: "RUN", runtimeMode: "INTERACTION", implementationStatus: "AVAILABLE" },
  { id: "PHRASE_WALKING", display: "A WALKING ...", meaningZh: "一个正在行走的……", type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE, matchPrefix: ["A", "WALKING"], optionalArticle: true, slot: "TARGET_ENTITY", behaviorModuleId: "WALK", runtimeMode: "INTERACTION", implementationStatus: "AVAILABLE" },
  { id: "PHRASE_JUMPING", display: "A JUMPING ...", meaningZh: "一个正在跳跃的……", type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE, matchPrefix: ["A", "JUMPING"], optionalArticle: true, slot: "TARGET_ENTITY", behaviorModuleId: "JUMP", runtimeMode: "INTERACTION", implementationStatus: "AVAILABLE" },
  { id: "PHRASE_SWIMMING", display: "A SWIMMING ...", meaningZh: "一个正在游泳的……", type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE, matchPrefix: ["A", "SWIMMING"], optionalArticle: true, slot: "TARGET_ENTITY", behaviorModuleId: "SWIM", runtimeMode: "INTERACTION", implementationStatus: "AVAILABLE" },
  { id: "PHRASE_SPINNING", display: "A SPINNING ...", meaningZh: "一个正在旋转的……", type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE, matchPrefix: ["A", "SPINNING"], optionalArticle: true, slot: "TARGET_ENTITY", behaviorModuleId: "SPIN", runtimeMode: "INTERACTION", implementationStatus: "AVAILABLE" },
  { id: "PHRASE_GLOWING", display: "A GLOWING ...", meaningZh: "一个正在发光的……", type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE, matchPrefix: ["A", "GLOWING"], optionalArticle: true, slot: "TARGET_ENTITY", behaviorModuleId: "GLOW", runtimeMode: "INTERACTION", implementationStatus: "AVAILABLE" },
  { id: "PHRASE_WAVING", display: "A WAVING ...", meaningZh: "一个正在挥手摇摆的……", type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE, matchPrefix: ["A", "WAVING"], optionalArticle: true, slot: "TARGET_ENTITY", behaviorModuleId: "WAVE", runtimeMode: "INTERACTION", implementationStatus: "AVAILABLE" },
  { id: "PHRASE_SLEEPING", display: "A SLEEPING ...", meaningZh: "一个正在睡觉的……", type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE, matchPrefix: ["A", "SLEEPING"], optionalArticle: true, slot: "TARGET_ENTITY", behaviorModuleId: "SLEEP", runtimeMode: "INTERACTION", implementationStatus: "AVAILABLE" },
  { id: "PHRASE_GROWING", display: "A GROWING ...", meaningZh: "一个正在生长的……", type: KNOWLEDGE_TYPES.BEHAVIOR_PHRASE, matchPrefix: ["A", "GROWING"], optionalArticle: true, slot: "TARGET_ENTITY", behaviorModuleId: "GROW", runtimeMode: "INTERACTION", implementationStatus: "AVAILABLE" },
];
export const ALL_EXPRESSIONS = Object.freeze([...EXPRESSION_REGISTRY, ...V2_BEHAVIOR_EXPRESSIONS]);

export const EXPRESSION_BY_ID = Object.freeze(
  Object.fromEntries(ALL_EXPRESSIONS.map((e) => [e.id, e]))
);

// Prefabricated Model & Semantic Capability Registry
export const CREATION_MODEL_REGISTRY = Object.freeze({
  apple: {
    modelId: "apple", semanticId: "apple", generatorId: "proc_apple",
    bounds: { width: 0.48, height: 0.50, depth: 0.48 },
    defaultColor: 0xe64a45, complexityScore: 1,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, edible: true, portable: true, giftable: true, touchable: true, discussable: true, safeVisualMotion: true, safeFlightPresentation: true, talkable: true, supportsEmissive: true, anchoredStructure: false, behaviorCompatible: ["DANCE", "FLY", "GLOW", "TALK"] },
    gameplayAdapterId: "DECORATION",
  },
  cat: {
    modelId: "cat", semanticId: "cat", generatorId: "proc_cat",
    bounds: { width: 0.72, height: 0.85, depth: 0.90 },
    defaultColor: 0xf4a852, complexityScore: 3,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, touchable: true, discussable: true, safeVisualMotion: true, safeFlightPresentation: true, talkable: true, supportsEmissive: true, anchoredStructure: false, behaviorCompatible: ["DANCE", "FLY", "GLOW", "TALK"] },
    gameplayAdapterId: "DECORATION",
  },
  dog: {
    modelId: "dog", semanticId: "dog", generatorId: "proc_dog",
    bounds: { width: 0.78, height: 0.92, depth: 0.98 },
    defaultColor: 0xd99b62, complexityScore: 3,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, touchable: true, discussable: true, safeVisualMotion: true, safeFlightPresentation: true, talkable: true, supportsEmissive: true, anchoredStructure: false, behaviorCompatible: ["DANCE", "FLY", "GLOW", "TALK"] },
    gameplayAdapterId: "DECORATION",
  },
  tree: {
    modelId: "tree", semanticId: "tree", generatorId: "proc_tree",
    bounds: { width: 2.4, height: 4.2, depth: 2.4 },
    defaultColor: 0x4ca85c, complexityScore: 2,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, touchable: true, discussable: true, safeVisualMotion: false, safeFlightPresentation: false, talkable: false, supportsEmissive: true, anchoredStructure: true, behaviorCompatible: ["GLOW"] },
    gameplayAdapterId: "DECORATION",
  },
  flower: {
    modelId: "flower", semanticId: "flower", generatorId: "proc_flower",
    bounds: { width: 0.55, height: 0.65, depth: 0.55 },
    defaultColor: 0xff7da8, complexityScore: 1,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, portable: true, giftable: true, touchable: true, safeVisualMotion: true, safeFlightPresentation: false, talkable: false, supportsEmissive: true, anchoredStructure: false, behaviorCompatible: ["DANCE", "GLOW"] },
    gameplayAdapterId: "DECORATION",
  },
  sunflower: {
    modelId: "sunflower", semanticId: "sunflower", generatorId: "proc_sunflower",
    bounds: { width: 0.75, height: 1.45, depth: 0.75 },
    defaultColor: 0xf5c838, complexityScore: 1,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, touchable: true, safeVisualMotion: true, safeFlightPresentation: false, talkable: false, supportsEmissive: true, anchoredStructure: false, behaviorCompatible: ["DANCE", "GLOW"] },
    gameplayAdapterId: "DECORATION",
  },
  house: {
    modelId: "house", semanticId: "house", generatorId: "proc_house",
    bounds: { width: 4.2, height: 3.4, depth: 4.0 },
    defaultColor: 0xf0e4cf, complexityScore: 6,
    supportSurfaces: [{ id: "roof", y: 3.4, halfW: 1.8, halfD: 1.7 }],
    containerVolumes: [{ id: "interior", minY: 0.1, maxY: 2.6, halfW: 1.6, halfD: 1.5 }],
    capabilities: { recolorable: true, scalable: true, enterable: true, discussable: true, safeVisualMotion: false, safeFlightPresentation: false, talkable: false, supportsEmissive: true, anchoredStructure: true, behaviorCompatible: ["GLOW"] },
    gameplayAdapterId: "DECORATION",
  },
  table: {
    modelId: "table", semanticId: "table", generatorId: "proc_table",
    bounds: { width: 1.8, height: 0.92, depth: 1.2 },
    defaultColor: 0x9c6b3f, complexityScore: 2,
    supportSurfaces: [{ id: "tabletop", y: 0.92, halfW: 0.85, halfD: 0.55 }],
    underClearance: { minY: 0, maxY: 0.80, halfW: 0.75, halfD: 0.48 },
    containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, supportsPlacementOnSurface: true, touchable: true, safeVisualMotion: true, safeFlightPresentation: false, talkable: false, supportsEmissive: true, anchoredStructure: false, behaviorCompatible: ["DANCE", "GLOW"] },
    gameplayAdapterId: "DECORATION",
  },
  chair: {
    modelId: "chair", semanticId: "chair", generatorId: "proc_chair",
    bounds: { width: 0.72, height: 1.05, depth: 0.72 },
    defaultColor: 0x8f5d34, complexityScore: 1,
    supportSurfaces: [{ id: "seat", y: 0.52, halfW: 0.34, halfD: 0.34 }],
    containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, touchable: true, safeVisualMotion: true, safeFlightPresentation: false, talkable: false, supportsEmissive: false, anchoredStructure: false, behaviorCompatible: ["DANCE"] },
    gameplayAdapterId: "DECORATION",
  },
  rock: {
    modelId: "rock", semanticId: "rock", generatorId: "proc_rock",
    bounds: { width: 1.5, height: 1.1, depth: 1.4 },
    defaultColor: 0x8a959e, complexityScore: 1,
    supportSurfaces: [{ id: "top", y: 1.05, halfW: 0.5, halfD: 0.5 }],
    containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, touchable: true, safeVisualMotion: false, safeFlightPresentation: false, talkable: true, supportsEmissive: true, anchoredStructure: false, behaviorCompatible: ["GLOW", "TALK"] },
    gameplayAdapterId: "DECORATION",
  },
  fish: {
    modelId: "fish", semanticId: "fish", generatorId: "proc_fish",
    bounds: { width: 0.42, height: 0.32, depth: 0.72 },
    defaultColor: 0x52c4e8, complexityScore: 2,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, portable: true, discussable: true, safeVisualMotion: true, safeFlightPresentation: true, talkable: false, supportsEmissive: true, anchoredStructure: false, behaviorCompatible: ["DANCE", "FLY", "GLOW"] },
    gameplayAdapterId: "DECORATION",
  },
  rod: {
    modelId: "rod", semanticId: "rod", generatorId: "proc_rod",
    bounds: { width: 0.12, height: 2.2, depth: 0.12 },
    defaultColor: 0xa47442, complexityScore: 1,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: false, portable: true, behaviorCompatible: [] },
    gameplayAdapterId: "DECORATION",
  },
  fishing_rod: {
    modelId: "fishing_rod", semanticId: "fishing_rod", generatorId: "proc_fishing_rod",
    bounds: { width: 0.15, height: 2.4, depth: 0.15 },
    defaultColor: 0x8a5e34, complexityScore: 1,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { equippable: true, portable: true, behaviorCompatible: [] },
    gameplayAdapterId: "EXISTING_ROD_SYSTEM",
    gearTarget: { category: "rods", gearIndex: 1, gearId: "crafted_english_rod", label: "英语工坊鱼竿 (FISHING ROD)", resellable: false, sellValue: 0 },
  },
  boat: {
    modelId: "boat", semanticId: "boat", generatorId: "proc_boat",
    bounds: { width: 1.8, height: 0.9, depth: 3.4 },
    defaultColor: 0xc97b42, complexityScore: 3,
    supportSurfaces: [{ id: "deck", y: 0.55, halfW: 0.75, halfD: 1.3 }],
    containerVolumes: [{ id: "hull", minY: 0.2, maxY: 0.8, halfW: 0.7, halfD: 1.2 }],
    capabilities: { recolorable: true, scalable: true, touchable: true, safeVisualMotion: true, safeFlightPresentation: true, talkable: false, supportsEmissive: true, anchoredStructure: false, behaviorCompatible: ["FLY", "GLOW"] },
    gameplayAdapterId: "DECORATION",
  },
  surfboard: {
    modelId: "surfboard", semanticId: "surfboard", generatorId: "proc_surfboard",
    bounds: { width: 0.9, height: 0.16, depth: 2.4 },
    defaultColor: 0x3ec8e8, complexityScore: 2,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: false, equippable: true, behaviorCompatible: ["DANCE", "GLOW"] },
    gameplayAdapterId: "EXISTING_VESSEL_SYSTEM",
  },
  cloud: {
    modelId: "cloud", semanticId: "cloud", generatorId: "proc_cloud",
    bounds: { width: 2.2, height: 1.1, depth: 1.6 },
    defaultColor: 0xf4f9ff, complexityScore: 2,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, touchable: true, safeVisualMotion: true, safeFlightPresentation: true, talkable: false, supportsEmissive: true, anchoredStructure: false, behaviorCompatible: ["DANCE", "FLY", "GLOW"] },
    gameplayAdapterId: "DECORATION",
  },
  ball: {
    modelId: "ball", semanticId: "ball", generatorId: "proc_ball",
    bounds: { width: 0.6, height: 0.6, depth: 0.6 },
    defaultColor: 0xf25c54, complexityScore: 1,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, portable: true, touchable: true, safeVisualMotion: true, safeFlightPresentation: true, talkable: false, supportsEmissive: true, anchoredStructure: false, behaviorCompatible: ["DANCE", "FLY", "GLOW"] },
    gameplayAdapterId: "DECORATION",
  },
  garden: {
    modelId: "garden", semanticId: "garden", generatorId: "proc_garden",
    bounds: { width: 3.4, height: 0.6, depth: 3.4 },
    defaultColor: 0x56bd68, complexityScore: 3,
    supportSurfaces: [{ id: "soil", y: 0.25, halfW: 1.5, halfD: 1.5 }],
    containerVolumes: [{ id: "bed", minY: 0.1, maxY: 1.8, halfW: 1.5, halfD: 1.5 }],
    capabilities: { recolorable: true, scalable: true, discussable: true, safeVisualMotion: false, safeFlightPresentation: false, talkable: false, supportsEmissive: true, anchoredStructure: true, behaviorCompatible: ["GLOW"] },
    gameplayAdapterId: "DECORATION",
  },
  pond: {
    modelId: "pond", semanticId: "pond", generatorId: "proc_pond",
    bounds: { width: 3.6, height: 0.35, depth: 3.6 },
    defaultColor: 0x2fb7d6, complexityScore: 3,
    supportSurfaces: [],
    containerVolumes: [{ id: "water", minY: 0.05, maxY: 0.45, halfW: 1.55, halfD: 1.55 }],
    capabilities: { recolorable: true, scalable: true, discussable: true, safeVisualMotion: false, safeFlightPresentation: false, talkable: false, supportsEmissive: true, anchoredStructure: true, behaviorCompatible: ["GLOW"] },
    gameplayAdapterId: "DECORATION",
  },
  bridge: {
    modelId: "bridge", semanticId: "bridge", generatorId: "proc_bridge",
    bounds: { width: 2.4, height: 1.1, depth: 5.2 },
    defaultColor: 0xa66e3c, complexityScore: 3,
    supportSurfaces: [{ id: "walkway", y: 0.75, halfW: 1.0, halfD: 2.4 }],
    underClearance: { minY: 0, maxY: 0.65, halfW: 1.0, halfD: 1.8 },
    containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, touchable: true, safeVisualMotion: false, safeFlightPresentation: false, talkable: false, supportsEmissive: false, anchoredStructure: true, behaviorCompatible: [] },
    gameplayAdapterId: "DECORATION",
  },
  hat: {
    modelId: "hat", semanticId: "hat", generatorId: "proc_hat",
    bounds: { width: 0.62, height: 0.36, depth: 0.62 },
    defaultColor: 0xe8b954, complexityScore: 1,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, portable: true, giftable: true, safeVisualMotion: true, safeFlightPresentation: true, talkable: false, supportsEmissive: false, anchoredStructure: false, behaviorCompatible: ["DANCE", "FLY"] },
    gameplayAdapterId: "DECORATION",
  },
  lighthouse: {
    modelId: "lighthouse", semanticId: "lighthouse", generatorId: "proc_lighthouse",
    bounds: { width: 3.0, height: 8.5, depth: 3.0 },
    defaultColor: 0xf4f7fb, complexityScore: 6,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: false, discussable: true, safeVisualMotion: false, safeFlightPresentation: false, talkable: false, supportsEmissive: true, anchoredStructure: true, behaviorCompatible: ["GLOW"] },
    gameplayAdapterId: "EXISTING_ISLAND_BUILDING_SYSTEM",
  },
  seabird: {
    modelId: "seabird", semanticId: "seabird", generatorId: "proc_seabird",
    bounds: { width: 0.9, height: 0.45, depth: 0.7 },
    defaultColor: 0xf7fbff, complexityScore: 2,
    supportSurfaces: [], containerVolumes: [],
    capabilities: { recolorable: true, scalable: true, touchable: true, safeVisualMotion: true, safeFlightPresentation: true, talkable: true, supportsEmissive: false, anchoredStructure: false, behaviorCompatible: ["DANCE", "FLY", "TALK"] },
    gameplayAdapterId: "DECORATION",
  },
});

const NOUN_SPECS = [
  ["APPLE", "苹果", "/ˈæp.əl/", "apple", "AVAILABLE"],
  ["CAT", "猫", "/kæt/", "cat", "AVAILABLE"],
  ["DOG", "狗", "/dɒɡ/", "dog", "AVAILABLE"],
  ["TREE", "树", "/triː/", "tree", "AVAILABLE"],
  ["FLOWER", "花", "/ˈflaʊ.ər/", "flower", "AVAILABLE"],
  ["HOUSE", "房屋", "/haʊs/", "house", "AVAILABLE"],
  ["TABLE", "桌子", "/ˈteɪ.bəl/", "table", "AVAILABLE"],
  ["CHAIR", "椅子", "/tʃeər/", "chair", "AVAILABLE"],
  ["ROCK", "石头", "/rɒk/", "rock", "AVAILABLE"],
  ["FISH", "鱼", "/fɪʃ/", "fish", "AVAILABLE"],
  ["ROD", "竿", "/rɒd/", "rod", "AVAILABLE"],
  ["BOAT", "船", "/bəʊt/", "boat", "AVAILABLE"],
  ["CLOUD", "云朵", "/klaʊd/", "cloud", "AVAILABLE"],
  ["BALL", "球", "/bɔːl/", "ball", "AVAILABLE"],
  ["GARDEN", "花园", "/ˈɡɑː.dən/", "garden", "AVAILABLE"],
  ["POND", "池塘", "/pɒnd/", "pond", "AVAILABLE"],
  ["BRIDGE", "桥", "/brɪdʒ/", "bridge", "AVAILABLE"],
  ["HAT", "帽子", "/hæt/", "hat", "AVAILABLE"],
  ["CITY", "城市", "/ˈsɪt.i/", null, "PLANNED"],
  ["SUN", "太阳", "/sʌn/", null, "AVAILABLE"],
  ["LIGHT", "灯光", "/laɪt/", null, "AVAILABLE"],
  ["SEA", "海洋", "/siː/", null, "AVAILABLE"],
  ["BIRD", "海鸟", "/bɜːrd/", null, "AVAILABLE"],
  ["SURF", "冲浪", "/sɜːrf/", null, "AVAILABLE"],
  ["BOARD", "板", "/bɔːrd/", null, "AVAILABLE"],
];

const ADJECTIVE_SPECS = [
  ["BIG", "大的", "/bɪɡ/", "SIZE", "BIG"],
  ["SMALL", "小的", "/smɔːl/", "SIZE", "SMALL"],
  ["RED", "红色的", "/red/", "COLOR", "RED"],
  ["BLUE", "蓝色的", "/bluː/", "COLOR", "BLUE"],
  ["GREEN", "绿色的", "/ɡriːn/", "COLOR", "GREEN"],
  ["YELLOW", "黄色的", "/ˈjel.əʊ/", "COLOR", "YELLOW"],
];

// P0_CORE_VERTICAL_SLICE_V1 (GAP-002): Single Source of Truth for Knowledge Acquisition Sources.
// Uses ONLY real fish species IDs from src/data/fishData.js, or explicit NPC_GIFT / COMPOUND sources.
export const KNOWLEDGE_SOURCE_MAP = Object.freeze({
  FISH: { sourceType: "FISHING", fishIds: ["hyrule_bass", "sunshine_perch", "sunlit_sardine"], regions: ["SUNLIGHT_SHALLOWS"] },
  ROD: { sourceType: "NPC_GIFT", fishIds: [], npcId: "workshop_owner", regions: ["SUNLIGHT_SHALLOWS"] },
  APPLE: { sourceType: "FISHING", fishIds: ["sanke_carp", "hearty_bass"], regions: ["SUNLIGHT_SHALLOWS"] },
  CAT: { sourceType: "FISHING", fishIds: ["sunshine_perch", "staminoka_bass"], regions: ["SUNLIGHT_SHALLOWS"] },
  DOG: { sourceType: "FISHING", fishIds: ["mighty_carp", "armored_carp"], regions: ["SUNLIGHT_SHALLOWS"] },
  TREE: { sourceType: "FISHING", fishIds: ["stealthfin_trout", "hyrule_bass"], regions: ["SUNLIGHT_SHALLOWS"] },
  FLOWER: { sourceType: "FISHING", fishIds: ["coral_butterfly", "sanke_carp"], regions: ["SUNLIGHT_SHALLOWS", "EMERALD_CORAL_SEA"] },
  HOUSE: { sourceType: "FISHING", fishIds: ["armored_carp", "lurelin_porgy"], regions: ["SUNLIGHT_SHALLOWS", "EMERALD_CORAL_SEA"] },
  TABLE: { sourceType: "FISHING", fishIds: ["sand_flounder", "staminoka_bass"], regions: ["SUNLIGHT_SHALLOWS"] },
  CHAIR: { sourceType: "FISHING", fishIds: ["sand_flounder", "sunlit_sardine"], regions: ["SUNLIGHT_SHALLOWS"] },
  ROCK: { sourceType: "FISHING", fishIds: ["armored_porgy", "luminous_catfish"], regions: ["SUNLIGHT_SHALLOWS", "EMERALD_CORAL_SEA"] },
  BOAT: { sourceType: "FISHING", fishIds: ["zora_trout", "mighty_porgy"], regions: ["EMERALD_CORAL_SEA"] },
  CLOUD: { sourceType: "FISHING", fishIds: ["fleet_grayling", "chillfin_trout"], regions: ["EMERALD_CORAL_SEA"] },
  BALL: { sourceType: "FISHING", fishIds: ["puff_blowfish", "sunlit_sardine"], regions: ["SUNLIGHT_SHALLOWS"] },
  GARDEN: { sourceType: "FISHING", fishIds: ["hearty_salmon", "coral_butterfly"], regions: ["EMERALD_CORAL_SEA"] },
  POND: { sourceType: "FISHING", fishIds: ["ancient_golden_koi", "luminous_catfish"], regions: ["SUNLIGHT_SHALLOWS", "EMERALD_CORAL_SEA"] },
  BRIDGE: { sourceType: "FISHING", fishIds: ["zora_crown_sturgeon", "mighty_porgy"], regions: ["EMERALD_CORAL_SEA"] },
  HAT: { sourceType: "FISHING", fishIds: ["lurelin_porgy", "sizzlefin_trout"], regions: ["EMERALD_CORAL_SEA"] },
  SUN: { sourceType: "NPC_GIFT", fishIds: ["sunshine_perch", "sizzlefin_trout"], regions: ["SUNLIGHT_SHALLOWS"], npcId: "workshop_owner", provisionalTag: "PLAYABLE_V1" },
  LIGHT: { sourceType: "NPC_GIFT", fishIds: ["luminous_catfish", "abyss_lantern"], regions: ["SUNLIGHT_SHALLOWS"], npcId: "workshop_owner", provisionalTag: "PLAYABLE_V1" },
  SEA: { sourceType: "NPC_GIFT", fishIds: [], regions: ["SUNLIGHT_SHALLOWS"], npcId: "workshop_owner", provisionalTag: "PLAYABLE_V1" },
  BIRD: { sourceType: "NPC_GIFT", fishIds: [], regions: ["SUNLIGHT_SHALLOWS"], npcId: "workshop_owner", provisionalTag: "PLAYABLE_V1" },
  SURF: { sourceType: "NPC_GIFT", fishIds: [], regions: ["SUNLIGHT_SHALLOWS"], npcId: "workshop_owner", provisionalTag: "PLAYABLE_V1" },
  BOARD: { sourceType: "NPC_GIFT", fishIds: [], regions: ["SUNLIGHT_SHALLOWS"], npcId: "workshop_owner", provisionalTag: "PLAYABLE_V1" },

  BIG: { sourceType: "FISHING", fishIds: ["hyrule_tuna", "zora_crown_sturgeon"], regions: ["EMERALD_CORAL_SEA", "STORM_OCEAN"] },
  SMALL: { sourceType: "FISHING", fishIds: ["sunlit_sardine", "coral_butterfly"], regions: ["SUNLIGHT_SHALLOWS", "EMERALD_CORAL_SEA"] },
  RED: { sourceType: "FISHING", fishIds: ["crimson_snapper", "hearty_salmon"], regions: ["EMERALD_CORAL_SEA"] },
  BLUE: { sourceType: "FISHING", fishIds: ["hyrule_tuna", "zora_trout"], regions: ["EMERALD_CORAL_SEA"] },
  GREEN: { sourceType: "FISHING", fishIds: ["emerald_mahi", "stealthfin_trout"], regions: ["EMERALD_CORAL_SEA"] },
  YELLOW: { sourceType: "FISHING", fishIds: ["voltfin_trout", "ancient_golden_koi"], regions: ["EMERALD_CORAL_SEA"] },

  ON: { sourceType: "FISHING", fishIds: ["sand_flounder", "lurelin_porgy"], regions: ["EMERALD_CORAL_SEA"] },
  IN: { sourceType: "FISHING", fishIds: ["puff_blowfish", "luminous_catfish"], regions: ["EMERALD_CORAL_SEA"] },
  UNDER: { sourceType: "FISHING", fishIds: ["shock_eel", "ghost_eel"], regions: ["EMERALD_CORAL_SEA", "STORM_OCEAN"] },
  NEAR: { sourceType: "FISHING", fishIds: ["starlight_mackerel", "fleet_grayling"], regions: ["EMERALD_CORAL_SEA"] },
  WITH: { sourceType: "FISHING", fishIds: ["coral_butterfly", "hearty_bass"], regions: ["EMERALD_CORAL_SEA"] },
  TO: { sourceType: "FISHING", fishIds: ["wind_waker_marlin", "zora_trout"], regions: ["STORM_OCEAN"] },
  FROM: { sourceType: "FISHING", fishIds: ["silver_swordfish", "sizzlefin_trout"], regions: ["STORM_OCEAN"] },

  FISHING_ROD: { sourceType: "COMPOUND", fishIds: [], regions: ["SUNLIGHT_SHALLOWS"] },
  SUNFLOWER: { sourceType: "COMPOUND", fishIds: [], regions: ["SUNLIGHT_SHALLOWS"] },
  LIGHTHOUSE: { sourceType: "COMPOUND", fishIds: [], regions: ["EMERALD_CORAL_SEA"] },
  SEABIRD: { sourceType: "COMPOUND", fishIds: [], regions: ["SUNLIGHT_SHALLOWS"] },
  SURFBOARD: { sourceType: "COMPOUND", fishIds: [], regions: ["SUNLIGHT_SHALLOWS"] },

  PHRASE_DANCING: { sourceType: "FISHING", fishIds: ["thunder_manta", "emerald_mahi"], regions: ["STORM_OCEAN"] },
  PHRASE_FLYING: { sourceType: "FISHING", fishIds: ["wind_waker_marlin", "thunder_manta"], regions: ["STORM_OCEAN"] },
  PHRASE_TALKING: { sourceType: "FISHING", fishIds: ["abyss_lantern", "starlight_mackerel"], regions: ["STORM_OCEAN", "MOON_ABYSS"] },
  PHRASE_CAN_FLY: { sourceType: "FISHING", fishIds: ["wind_waker_marlin", "levias_dragonfish"], regions: ["STORM_OCEAN", "MOON_ABYSS"] },
  EXPRESSION_NIGHT_GLOW: { sourceType: "FISHING", fishIds: ["abyss_lantern", "ghost_eel"], regions: ["MOON_ABYSS"] },
  EXPRESSION_PERMANENT_DANCE: { sourceType: "FISHING", fishIds: ["levias_dragonfish", "guardian_mechafish"], regions: ["MOON_ABYSS"] },
});

function resolveSourceMeta(id, fallbackRegions) {
  const m = KNOWLEDGE_SOURCE_MAP[id];
  if (!m) return { sourceType: "PLANNED", sourceFishIds: [], sourceNpcId: null, sourceRegionIds: fallbackRegions };
  return {
    sourceType: m.sourceType,
    sourceFishIds: [...(m.fishIds || [])],
    sourceNpcId: m.npcId || null,
    sourceRegionIds: [...(m.regions || fallbackRegions)],
  };
}

const BUILT_ENTRIES = [
  ...NOUN_SPECS.map(([id, meaningZh, pronunciation, modelId, availability]) => ({
    id,
    spelling: id,
    meaningZh,
    pronunciation,
    pronunciationAssetId: null,
    type: KNOWLEDGE_TYPES.NOUN,
    aliases: [],
    semanticId: id.toLowerCase(),
    unlockRequirements: [],
    ...resolveSourceMeta(id, ["SUNLIGHT_SHALLOWS"]),
    modelId,
    behaviorModuleId: null,
    previewSupported: Boolean(modelId),
    enabled: true,
    availability,
  })),
  ...ADJECTIVE_SPECS.map(([id, meaningZh, pronunciation, attribute, value]) => ({
    id,
    spelling: id,
    meaningZh,
    pronunciation,
    pronunciationAssetId: null,
    type: KNOWLEDGE_TYPES.ADJECTIVE,
    attribute,
    value,
    aliases: [],
    semanticId: id.toLowerCase(),
    unlockRequirements: [],
    ...resolveSourceMeta(id, ["EMERALD_CORAL_SEA"]),
    modelId: null,
    behaviorModuleId: null,
    previewSupported: true,
    enabled: true,
    availability: "AVAILABLE",
  })),
  ...Object.values(RELATION_RULES).map((r) => ({
    id: r.id,
    spelling: r.id,
    meaningZh: r.meaningZh,
    pronunciation: null,
    pronunciationAssetId: null,
    type: KNOWLEDGE_TYPES.RELATION,
    operation: r.operation,
    aliases: [],
    semanticId: r.id.toLowerCase(),
    unlockRequirements: [],
    ...resolveSourceMeta(r.id, ["EMERALD_CORAL_SEA"]),
    modelId: null,
    behaviorModuleId: null,
    previewSupported: true,
    enabled: true,
    availability: "AVAILABLE",
  })),
  ...Object.values(REGISTERED_COMPOUNDS).map((c) => ({
    id: c.id,
    spelling: c.canonical,
    meaningZh: c.meaningZh,
    pronunciation: null,
    pronunciationAssetId: null,
    type: KNOWLEDGE_TYPES.COMPOUND,
    aliases: [c.canonical.replace(/\s+/g, "")],
    semanticId: c.semanticId,
    unlockRequirements: [],
    ...resolveSourceMeta(c.id, ["SUNLIGHT_SHALLOWS"]),
    modelId: c.modelId,
    behaviorModuleId: null,
    previewSupported: Boolean(c.modelId),
    enabled: true,
    availability: c.modelId ? "AVAILABLE" : "PLANNED",
  })),
  ...EXPRESSION_REGISTRY.map((ex) => ({
    id: ex.id,
    spelling: ex.display,
    meaningZh: ex.meaningZh,
    pronunciation: null,
    pronunciationAssetId: null,
    type: ex.type,
    aliases: [],
    semanticId: ex.id.toLowerCase(),
    unlockRequirements: [],
    ...resolveSourceMeta(ex.id, ["STORM_OCEAN", "MOON_ABYSS"]),
    modelId: null,
    behaviorModuleId: ex.behaviorModuleId,
    previewSupported: true,
    enabled: true,
    availability: "AVAILABLE", // BATCH_05: live deep-sea behavior expressions
    implementationStatus: ex.implementationStatus,
  })),
];

export const CREATION_DICTIONARY = Object.freeze(BUILT_ENTRIES);
export const DICTIONARY_BY_ID = Object.freeze(
  Object.fromEntries(BUILT_ENTRIES.map((e) => [e.id, e]))
);

export function getAvailableDictionaryEntries() {
  return CREATION_DICTIONARY.filter((e) => e.availability === "AVAILABLE");
}

function buildV2NounEntry(upper, tuple) {
  const [zh, modelId, archetype, color, scale] = tuple;
  return {
    id: upper,
    canonical: upper,
    semanticId: modelId,
    meaningZh: zh,
    type: KNOWLEDGE_TYPES.NOUN,
    modelId,
    v2Archetype: archetype || modelId,
    defaultColor: color,
    defaultScale: scale || 1.0,
    availability: "AVAILABLE",
    gameplayAdapterId: "DECORATION",
    isV2Word: true,
  };
}

export function resolveNounEntry(token) {
  if (!token) return null;
  const upper = String(token).toUpperCase();
  if (V2_SAFETY_BLOCKED_WORDS.includes(upper)) return null;
  const direct = DICTIONARY_BY_ID[upper];
  if (direct && (direct.type === KNOWLEDGE_TYPES.NOUN || direct.type === KNOWLEDGE_TYPES.COMPOUND)) {
    if (direct.modelId || !V2_NOUN_BINDINGS[upper]) {
      return { entry: direct, plural: false };
    }
    return { entry: { ...direct, ...buildV2NounEntry(upper, V2_NOUN_BINDINGS[upper]) }, plural: false };
  }
  const singular = PLURAL_TO_SINGULAR[upper];
  if (singular && DICTIONARY_BY_ID[singular]) {
    return { entry: DICTIONARY_BY_ID[singular], plural: upper !== "FISH" };
  }
  if (V2_NOUN_BINDINGS[upper]) {
    return { entry: buildV2NounEntry(upper, V2_NOUN_BINDINGS[upper]), plural: false };
  }
  // Auto-singularize regular plurals for all 259 V2 nouns
  const candidates = [];
  if (upper.endsWith("IES") && upper.length > 4) candidates.push(upper.slice(0, -3) + "Y");
  if (upper.endsWith("ES") && upper.length > 3) candidates.push(upper.slice(0, -2));
  if (upper.endsWith("S") && upper.length > 2) candidates.push(upper.slice(0, -1));
  for (const cand of candidates) {
    if (DICTIONARY_BY_ID[cand] && DICTIONARY_BY_ID[cand].type === KNOWLEDGE_TYPES.NOUN) {
      return { entry: DICTIONARY_BY_ID[cand], plural: true };
    }
    if (V2_NOUN_BINDINGS[cand]) {
      return { entry: buildV2NounEntry(cand, V2_NOUN_BINDINGS[cand]), plural: true };
    }
  }
  return null;
}

export function resolveAttributeEntry(token) {
  const upper = String(token || "").toUpperCase();
  const entry = DICTIONARY_BY_ID[upper];
  if (entry && entry.type === KNOWLEDGE_TYPES.ADJECTIVE) return entry;
  if (V2_ADJ_BINDINGS[upper]) {
    const [zh, attrType, value] = V2_ADJ_BINDINGS[upper];
    return {
      id: upper,
      canonical: upper,
      meaningZh: zh,
      type: KNOWLEDGE_TYPES.ADJECTIVE,
      attributeKey: attrType,
      attributeValue: value,
      availability: "AVAILABLE",
      isV2Word: true,
    };
  }
  return null;
}

export function resolveV2NumberWord(token) {
  const upper = String(token || "").toUpperCase();
  if (V2_NUM_BINDINGS[upper]) return V2_NUM_BINDINGS[upper][1];
  return null;
}

// Single-source-of-truth reverse index: fish speciesId -> granted creation knowledge IDs
const _fishToKnowledge = {};
for (const entry of BUILT_ENTRIES) {
  for (const fishId of entry.sourceFishIds || []) {
    if (!_fishToKnowledge[fishId]) _fishToKnowledge[fishId] = [];
    if (!_fishToKnowledge[fishId].includes(entry.id)) {
      _fishToKnowledge[fishId].push(entry.id);
    }
  }
}
export const FISH_TO_KNOWLEDGE_INDEX = Object.freeze(_fishToKnowledge);

export function getKnowledgeRewardsForFish(speciesId) {
  return [...(FISH_TO_KNOWLEDGE_INDEX[speciesId] || [])];
}

export function getKnowledgeSourceInfo(knowledgeId) {
  const entry = DICTIONARY_BY_ID[String(knowledgeId || "").toUpperCase()];
  if (!entry) return null;
  return {
    id: entry.id,
    spelling: entry.spelling,
    sourceType: entry.sourceType || "PLANNED",
    sourceFishIds: [...(entry.sourceFishIds || [])],
    sourceNpcId: entry.sourceNpcId || null,
    sourceRegionIds: [...(entry.sourceRegionIds || [])],
  };
}
