// FULL_WORLD_PLAYABLE_V1 — Single Centralized Provisional & Approved Rules Registry.
// Pure portable ES module (zero DOM/BOM, zero globalThis) — 100% Web & WeChat Mini Game compatible.
// Every provisional rule is explicitly tagged `status: "PLAYABLE_V1"` so future balance tuning
// and Crazy_EngFish_全游戏规则与经济配置表.xlsx read the exact same source of truth.

export const PLAYABLE_V1_RULES = Object.freeze({
  version: "FULL_WORLD_PLAYABLE_V1",

  creation: Object.freeze({
    ruleId: "RULE-001",
    policyId: "FISH_CREATION_ECONOMY_V1",
    status: "APPROVED",
    defaultFishCost: 3,
    wordLengthSurcharge: 0,
    knowledgeConsumed: false,
    extraWoodOrStone: 0,
    newVirtualCurrency: false,
    rareAutoSelectProtected: true,
    note: "负责人正式批准：每个造物实体默认消耗 3 条物理鱼，默认跳过稀有/史诗/传说与皇冠鱼",
  }),

  exchange: Object.freeze({
    ruleId: "PLAYABLE-EXCHANGE-01",
    status: "PLAYABLE_V1",
    defaultFishCost: 3,
    note: "未定义普通兑换项暂行统一按 3 条物理鱼结算",
  }),

  crew: Object.freeze({
    ruleId: "PLAYABLE-CREW-01",
    status: "PLAYABLE_V1",
    fallbackFishCost: 3,
    note: "G08 船员获取缺规则时暂定消耗 3 条物理鱼招募",
  }),

  islandBuild: Object.freeze({
    ruleId: "RULE-005",
    status: "APPROVED",
    appleRecipe: Object.freeze({ A: 1, P: 2, L: 1, E: 1 }),
    foundationStone: 3000,
    breakwaterStone: 6000,
    bedrockFallbackStone: 12,
    lighthouseStone: 10,
    note: "G10 保留 APPLE 建岛 A1 P2 L1 E1、基岩、围礁与灯塔驱雾规则",
  }),

  fishPondFallback: Object.freeze({
    ruleId: "PLAYABLE-POND-01",
    status: "PLAYABLE_V1",
    seedFishCost: 3,
    cycleMs: 6 * 3600 * 1000, // 6 hours
    yieldPerCycle: 3,
    minimumBroodStock: 1,
    note: "G11 未单独配置设施的鱼池暂行 fallback：投苗 3 鱼 / 6 小时周期 / 产 3 鱼",
  }),

  illumination: Object.freeze({
    ruleId: "PLAYABLE-LIGHT-01",
    status: "PLAYABLE_V1",
    energyPerCreation: 1,
    fishPerEnergy: 1,
    cycleMs: 6 * 3600 * 1000,
    mergeSameSemanticReviewOnce: true,
    correctExpressionFree: true,
    wrongAnswerZeroDeduction: true,
    unlitNeverDestroysCreationOrKnowledgeOrLighthouse: true,
    note: "G12 万物点亮：每件造物 1 能量、1 鱼=1 能量，同语义合并复习 1 次，答对免费，答错不扣鱼",
  }),

  oceanIntel: Object.freeze({
    ruleId: "PLAYABLE-INTEL-01",
    status: "PLAYABLE_V1",
    buyIntelFishCost: 3,
    validSightingRewardFish: 3,
    sameDayValidOnly: true,
    noDuplicateClaim: true,
    purchasedNeverCountsAsPersonalSighting: true,
    note: "G15 海洋情报：3 鱼购情报、有效见闻 fallback 奖 3 鱼、当天有效、禁重复领取与伪造目击",
  }),

  seaMonster: Object.freeze({
    ruleId: "PLAYABLE-MONSTER-01",
    status: "PLAYABLE_V1",
    fallbackRewardFish: 3,
    neverDestroysPermanentKnowledge: true,
    note: "G16 海怪缺奖励配置时 fallback 奖 3 条鱼，绝不摧毁永久英语知识",
  }),

  guardianAndDragon: Object.freeze({
    ruleId: "PLAYABLE-GUARDIAN-01",
    status: "PLAYABLE_V1",
    requiredWaves: 3,
    requiredWords: 3,
    fallbackWordList: Object.freeze(["FISH", "ROD", "APPLE"]),
    dragonFallbackTargetWord: "APPLE",
    extraFinalStage: false,
    note: "G17 守岛严格 3 波恶鱼 + 3 单词（缺词表用 FISH/ROD/APPLE），恶龙缺五段目标用 APPLE，不加额外阶段",
  }),

  friendSteal: Object.freeze({
    ruleId: "PLAYABLE-STEAL-01",
    status: "PLAYABLE_V1",
    maxFishPerVisit: 3,
    hostMinimumFloorFish: 1,
    maxClaimsPerBatchPerVisitor: 1,
    authorizationRequired: true,
    semanticQuizRequired: true,
    note: "G20 好友偷鱼：每次拜访最多 3 鱼、岛主保底至少留 1 鱼、每批每访客限 1 次、需授权与语义答题",
  }),

  tempKnowledgeNpc: Object.freeze({
    ruleId: "PLAYABLE-NPC-KNOWLEDGE-01",
    status: "PLAYABLE_V1",
    npcId: "workshop_owner",
    baseWords: Object.freeze(["SUN", "LIGHT", "SEA", "BIRD", "SURF", "BOARD"]),
    deepSeaExpressions: Object.freeze(["PHRASE_DANCING", "PHRASE_FLYING", "PHRASE_CAN_FLY", "EXPRESSION_NIGHT_GLOW"]),
    doesNotBypassRealFishCatch: true,
    note: "G04/G18 现有工坊/知识 NPC 免费临时传授缺失基础词与已实现深海表达，不影响 FISH 正常捕鱼",
  }),

  previewMode: Object.freeze({
    ruleId: "RULE-010",
    status: "APPROVED",
    commands: Object.freeze(["#boss", "#boss+evething"]),
    isolatedFromNormalSave: true,
    noPublicEntry: true,
    neverFakesRealProgressOrAchievements: true,
    note: "FULL_CONTENT_PREVIEW 仅通过隐藏 #boss/#boss+evething 与隔离存档激活，不污染普通档、不伪造真实捕获/目击/成就",
  }),
});
