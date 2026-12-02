// BATCH_03: ENGLISH_CREATION_ENGINE_V1 — Authoritative Creation Planner, Cost Policy,
// Spatial Placement & Dependency Handler, Equipment Adapter, and Atomic Deduplicated Commit.
// Never mutates world during preview; never uses eval; strictly isolated from dev BOSS cheat!

import {
  DICTIONARY_BY_ID,
  CREATION_MODEL_REGISTRY,
  ATTRIBUTE_COMPONENTS,
  resolveNounEntry,
} from "../data/creationDictionary.js";
import {
  resolveMissingKnowledge,
  recordDiscoveredComposition,
} from "./creationKnowledge.js";
import { AST_TYPES, parseEnglishExpression } from "./semanticParser.js";
import { worldDistance } from "../world/worldTopology.js";
import { isModelBehaviorCompatible } from "./creationBehavior.js";
import { FISH_BY_ID, getSizeCrown } from "../data/fishData.js";

export const PREVIEW_STATUSES = Object.freeze({
  READY: "READY",
  NEED_KNOWLEDGE: "NEED_KNOWLEDGE",
  NEED_RESOURCES: "NEED_RESOURCES",
  NEED_SPACE: "NEED_SPACE",
  NEED_PERMISSION: "NEED_PERMISSION",
  AMBIGUOUS: "AMBIGUOUS",
  NOT_IMPLEMENTED: "NOT_IMPLEMENTED",
  CAPACITY_EXCEEDED: "CAPACITY_EXCEEDED",
});

// CORE-COMPLETION-02 (OWNER_APPROVAL: APPROVED): Formal Fish Creation Economy V1.
// Every created entity costs 3 physical fish by default (no word-length surcharge, no extra wood/stone, no virtual fish coin).
export const CREATION_ECONOMY_V1_CONFIG = Object.freeze({
  policyId: "FISH_CREATION_ECONOMY_V1",
  approved: true,
  defaultFishCost: 3,
  recipeOverrides: Object.freeze({}),
  introduceNewCurrency: false,
  knowledgeConsumedOnCreation: false,
  rareRarities: Object.freeze(["rare", "epic", "legendary"]),
});

export const DEFAULT_CREATION_COST_POLICY = Object.freeze({
  policyId: CREATION_ECONOMY_V1_CONFIG.policyId,
  status: "APPROVED",
  approved: CREATION_ECONOMY_V1_CONFIG.approved,
  defaultFishCost: CREATION_ECONOMY_V1_CONFIG.defaultFishCost,
  recipeOverrides: CREATION_ECONOMY_V1_CONFIG.recipeOverrides,
  isDevTestFixture: false,
  introduceNewCurrency: false,
  knowledgeConsumedOnCreation: false,
  unitCosts: Object.freeze({
    default: Object.freeze([{ resourceId: "physical_fish", quantity: CREATION_ECONOMY_V1_CONFIG.defaultFishCost }]),
    fishing_rod: Object.freeze([{ resourceId: "physical_fish", quantity: CREATION_ECONOMY_V1_CONFIG.defaultFishCost }]),
  }),
});

/** Returns true if a physical fish is rare/epic/legendary or carries a size crown (protected from auto-preselect). */
export function isRareOrCrownFish(fish) {
  if (!fish || typeof fish !== "object") return false;
  const sp = FISH_BY_ID[fish.speciesId];
  const rarity = String(fish.rarity || sp?.rarity || "common").toLowerCase();
  if (CREATION_ECONOMY_V1_CONFIG.rareRarities.includes(rarity)) return true;
  if (fish.crown === "large" || fish.crown === "small") return true;
  if (sp && typeof fish.sizeCm === "number") {
    const c = getSizeCrown(sp, fish.sizeCm);
    if (c === "large" || c === "small") return true;
  }
  return false;
}

/** Lists selectable physical fish from S.inventory with rare/crown protection metadata. */
export function listSelectableFish(S) {
  const inv = Array.isArray(S?.inventory) ? S.inventory : [];
  return inv.map((fish, index) => {
    const sp = FISH_BY_ID[fish?.speciesId];
    const rarity = String(fish?.rarity || sp?.rarity || "common").toLowerCase();
    const rareOrCrown = isRareOrCrownFish(fish);
    return {
      index,
      speciesId: fish?.speciesId || "unknown",
      name: fish?.name || sp?.name || fish?.speciesId || "鱼",
      rarity,
      letter: fish?.letter || "",
      isRareOrCrown: rareOrCrown,
      autoSelectable: !rareOrCrown,
    };
  });
}

/** Auto-preselects up to `neededCount` legal fish, skipping rare/epic/legendary & crown fish by default. */
export function autoSelectFishIndices(S, neededCount = 3, { includeRare = false } = {}) {
  const list = listSelectableFish(S);
  const picked = [];
  for (const item of list) {
    if (picked.length >= neededCount) break;
    if (item.autoSelectable) picked.push(item.index);
  }
  if (includeRare && picked.length < neededCount) {
    for (const item of list) {
      if (picked.length >= neededCount) break;
      if (!item.autoSelectable && !picked.includes(item.index)) picked.push(item.index);
    }
  }
  return picked;
}

/**
 * Portable physical fish + material inventory adapter (WeChat Mini Game & Web compatible).
 * Supports explicit player-selected indices (including manually confirmed rare fish),
 * safe auto-selection skipping rare/crown fish, and atomic rollback on error.
 */
export function createPhysicalFishInventoryAdapter(S, { selectedIndices = null, allowRareAutoSelect = false } = {}) {
  let lastDeductedFish = [];
  return {
    isPhysicalFishAdapter: true,
    getState: () => S,
    listFish: () => listSelectableFish(S),
    autoSelect: (qty, opts) => autoSelectFishIndices(S, qty, opts),
    count: (resourceId) => {
      if (resourceId === "physical_fish") {
        return Array.isArray(S?.inventory) ? S.inventory.length : 0;
      }
      return Number(S?.materials?.[resourceId] || 0);
    },
    deduct: (resourceId, quantity, explicitIndices = null) => {
      if (resourceId === "physical_fish") {
        if (!Array.isArray(S?.inventory) || S.inventory.length < quantity) return false;
        let indices = Array.isArray(explicitIndices) ? explicitIndices
          : (Array.isArray(selectedIndices) ? selectedIndices : null);
        if (indices) {
          const uniq = [...new Set(indices.map((i) => Number(i)).filter((i) => Number.isInteger(i) && i >= 0 && i < S.inventory.length))];
          if (uniq.length !== quantity) return false;
          indices = uniq;
        } else {
          indices = autoSelectFishIndices(S, quantity, { includeRare: allowRareAutoSelect });
          if (indices.length < quantity) return false;
        }
        const sortedDesc = [...indices].sort((a, b) => b - a);
        const removed = [];
        for (const idx of sortedDesc) {
          const [fish] = S.inventory.splice(idx, 1);
          if (fish) removed.push({ idx, fish });
        }
        lastDeductedFish = removed;
        return true;
      }
      if ((S?.materials?.[resourceId] || 0) < quantity) return false;
      S.materials[resourceId] -= quantity;
      return true;
    },
    refund: (resourceId, quantity) => {
      if (resourceId === "physical_fish") {
        if (Array.isArray(S?.inventory) && lastDeductedFish.length > 0) {
          const sortedAsc = [...lastDeductedFish].sort((a, b) => a.idx - b.idx);
          for (const entry of sortedAsc) {
            S.inventory.splice(Math.min(entry.idx, S.inventory.length), 0, entry.fish);
          }
          lastDeductedFish = [];
        }
        return;
      }
      if (S?.materials) S.materials[resourceId] = (S.materials[resourceId] || 0) + quantity;
    },
  };
}

// P0_CORE_VERTICAL_SLICE_V1: Isolated Playtest Candidate Cost Policy (NOT formal production approval!).
// DEFAULT_CREATION_COST_POLICY.approved remains strictly `false` until owner approves production economy.
export const PLAYTEST_CANDIDATE_COST_POLICY = Object.freeze({
  status: "PLAYTEST_CANDIDATE",
  ownerApproved: false,
  approved: true,
  isPlaytestCandidate: true,
  isDevTestFixture: false,
  introduceNewCurrency: false,
  knowledgeConsumedOnCreation: false,
  unitCosts: Object.freeze({
    default: [{ resourceId: "wood", quantity: 1 }],
    house: [{ resourceId: "wood", quantity: 3 }, { resourceId: "stone", quantity: 2 }],
    garden: [{ resourceId: "nature", quantity: 2 }],
    pond: [{ resourceId: "stone", quantity: 2 }],
    fishing_rod: [{ resourceId: "wood", quantity: 1 }],
  }),
});

export const DEFAULT_CAPACITY_BUDGET = Object.freeze({
  maxTotalCreationsPerIsland: 500,
  maxComplexityScorePerIsland: 1500,
  maxActiveBehaviorCreations: 30,
});

export function mergeResourceRequirements(reqs) {
  const map = new Map();
  for (const r of reqs || []) {
    if (!r || !r.resourceId || !(r.quantity > 0)) continue;
    map.set(r.resourceId, (map.get(r.resourceId) || 0) + r.quantity);
  }
  return [...map.entries()].map(([resourceId, quantity]) => ({ resourceId, quantity }));
}

export function validateCreationResources(requiredResources, inventoryAdapter) {
  const merged = mergeResourceRequirements(requiredResources);
  for (const req of merged) {
    const avail = inventoryAdapter?.count ? inventoryAdapter.count(req.resourceId) : 0;
    if (avail < req.quantity) {
      return { ok: false, reason: "INSUFFICIENT_RESOURCE", resourceId: req.resourceId, needed: req.quantity, available: avail };
    }
  }
  return { ok: true, merged };
}

function getEntityScale(attributes) {
  const sizeAttr = (attributes || []).find((a) => a.type === "SIZE");
  if (!sizeAttr) return 1.0;
  return ATTRIBUTE_COMPONENTS.SIZE.scaleMap[sizeAttr.value] ?? 1.0;
}

function getEntityColorHex(modelDef, attributes) {
  const colorAttr = (attributes || []).find((a) => a.type === "COLOR");
  if (!colorAttr) return modelDef?.defaultColor ?? 0xffffff;
  return ATTRIBUTE_COMPONENTS.COLOR.hexMap[colorAttr.value] ?? modelDef?.defaultColor ?? 0xffffff;
}

function flattenPlanEntities(ast, basePlacement, worldCreations, selectedEntityIds = []) {
  const planned = [];
  const relations = [];
  const baseX = basePlacement?.x ?? 0;
  const baseY = basePlacement?.y ?? 2.8;
  const baseZ = basePlacement?.z ?? 14;

  const makeItem = (node, pos, opts = {}) => {
    const entry = (DICTIONARY_BY_ID[node.nounId]?.modelId ? DICTIONARY_BY_ID[node.nounId] : resolveNounEntry(node.nounId)?.entry) || DICTIONARY_BY_ID[node.nounId] || null;
    const modelId = entry?.modelId || null;
    const baseDef = modelId ? CREATION_MODEL_REGISTRY[modelId] : null;
    const modelDef = baseDef || (entry?.isV2Word ? {
      defaultColor: entry.defaultColor ?? 0x38bdf8,
      gameplayAdapterId: entry.gameplayAdapterId || "DECORATION",
      bounds: { width: 0.9 * (entry.defaultScale || 1), height: 0.9 * (entry.defaultScale || 1), depth: 0.9 * (entry.defaultScale || 1) },
      complexityScore: 1,
    } : null);
    const scale = getEntityScale(node.attributes) * (entry?.defaultScale || 1.0);
    const colorHex = getEntityColorHex(modelDef, node.attributes);
    return {
      tempId: `plan_${planned.length}`,
      nounId: node.nounId,
      semanticId: node.semanticId,
      modelId,
      gameplayAdapterId: modelDef?.gameplayAdapterId || "DECORATION",
      gearTarget: modelDef?.gearTarget || null,
      position: { ...pos },
      rotation: { x: 0, y: basePlacement?.yaw || 0, z: 0 },
      attributes: {
        scale,
        colorHex,
        list: [...(node.attributes || [])],
      },
      complexityScore: modelDef?.complexityScore ?? 1,
      bounds: modelDef?.bounds
        ? {
            width: modelDef.bounds.width * scale,
            height: modelDef.bounds.height * scale,
            depth: modelDef.bounds.depth * scale,
          }
        : { width: 1, height: 1, depth: 1 },
      behavior: opts.behavior || ((node.attributes || []).some((a) => a?.value === "GLOWING")
        ? { mode: "INTERACTION", expressionId: "PHRASE_GLOWING", moduleId: "GLOW", isActive: true, activeUntil: null, conditionId: null }
        : { mode: "STATIC", expressionId: null, moduleId: null, activeUntil: null, conditionId: null }),
      supportEntityId: opts.supportEntityId || null,
    };
  };

  if (ast.type === AST_TYPES.ENTITY) {
    const qty = ast.quantity || 1;
    for (let i = 0; i < qty; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      planned.push(makeItem(ast, { x: baseX + col * 1.15, y: baseY, z: baseZ + row * 1.15 }));
    }
  } else if (ast.type === AST_TYPES.BEHAVIOR) {
    const qty = ast.target.quantity || 1;
    for (let i = 0; i < qty; i++) {
      planned.push(makeItem(ast.target, { x: baseX + i * 1.2, y: baseY, z: baseZ }, {
        behavior: {
          mode: ast.runtimeMode || "INTERACTION",
          expressionId: ast.expressionId,
          moduleId: ast.behaviorModuleId,
          activeUntil: null,
          conditionId: ast.conditionId || null,
        },
      }));
    }
  } else if (ast.type === AST_TYPES.RELATION) {
    // Check if an existing target entity is selected (e.g. placing APPLE ON an existing TABLE)
    const existingTarget = (selectedEntityIds || [])
      .map((id) => worldCreations?.[id])
      .find((e) => e && e.semanticId === ast.target.semanticId);

    let targetPos = { x: baseX, y: baseY, z: baseZ };
    let targetTempOrRealId = existingTarget?.id || null;
    const targetModelDef = CREATION_MODEL_REGISTRY[DICTIONARY_BY_ID[ast.target.nounId]?.modelId];

    if (existingTarget) {
      targetPos = { ...existingTarget.position };
    } else {
      const tItem = makeItem(ast.target, targetPos);
      planned.push(tItem);
      targetTempOrRealId = tItem.tempId;
    }

    // Compute subject placement from spatial relation semantics
    const relId = ast.relationId;
    const subPos = { ...targetPos };
    if (relId === "ON") {
      const surfY = targetModelDef?.supportSurfaces?.[0]?.y ?? (targetModelDef?.bounds?.height ?? 0.9);
      subPos.y = targetPos.y + surfY;
    } else if (relId === "UNDER") {
      subPos.y = targetPos.y;
      if (ast.target.semanticId === "tree" || ast.target.semanticId === "palm") {
        subPos.x = targetPos.x + 0.55;
      }
    } else if (relId === "ABOVE") {
      subPos.y = targetPos.y + (targetModelDef?.bounds?.height ?? 1.2) + 0.65;
    } else if (relId === "BEHIND") {
      subPos.z = targetPos.z - 1.55;
    } else if (relId === "IN_FRONT_OF") {
      subPos.z = targetPos.z + 1.55;
    } else if (relId === "LEFT_OF") {
      subPos.x = targetPos.x - 1.55;
    } else if (relId === "RIGHT_OF") {
      subPos.x = targetPos.x + 1.55;
    } else if (relId === "IN") {
      const vol = targetModelDef?.containerVolumes?.[0];
      subPos.y = targetPos.y + (vol ? vol.minY : 0.1);
    } else if (relId === "NEAR" || relId === "WITH") {
      const offset = ((targetModelDef?.bounds?.width ?? 2) * 0.5) + 2.2;
      subPos.x = targetPos.x + offset;
    } else if (relId === "TO" || relId === "FROM") {
      subPos.z = targetPos.z - 2.5;
    }

    const subItem = makeItem(ast.subject, subPos, {
      supportEntityId: relId === "ON" || relId === "IN" || relId === "UNDER" ? targetTempOrRealId : null,
    });
    planned.push(subItem);
    relations.push({
      type: relId,
      sourceTempOrRealId: subItem.tempId,
      targetTempOrRealId,
      offset: { x: subPos.x - targetPos.x, y: subPos.y - targetPos.y, z: subPos.z - targetPos.z },
    });
  }

  return { planned, relations };
}

function computePlanResources(planned, costPolicy) {
  const raw = [];
  for (const item of planned) {
    const override = costPolicy?.recipeOverrides?.[item.semanticId];
    const costs = override
      ? (Array.isArray(override) ? override : [{ resourceId: "physical_fish", quantity: Number(override) || 3 }])
      : (costPolicy?.unitCosts?.[item.semanticId] || costPolicy?.unitCosts?.default || []);
    for (const c of costs) raw.push({ ...c });
  }
  return mergeResourceRequirements(raw);
}

export function validatePlanPlacement(planned, { islandId, actorId, worldCreations = {}, placementAdapters = {} }) {
  if (placementAdapters.canEditIsland && !placementAdapters.canEditIsland(actorId, islandId)) {
    return { ok: false, status: PREVIEW_STATUSES.NEED_PERMISSION, reason: "ISLAND_PERMISSION_DENIED" };
  }

  // Validate each item against terrain/bounds/existing entities AND intra-plan overlap
  for (let i = 0; i < planned.length; i++) {
    const item = planned[i];
    if (item.gameplayAdapterId === "EXISTING_ROD_SYSTEM") continue; // Equipment goes to gear inventory, not terrain

    if (placementAdapters.checkPlacement) {
      const r = placementAdapters.checkPlacement(item, { islandId, worldCreations });
      if (!r?.ok) {
        return { ok: false, status: PREVIEW_STATUSES.NEED_SPACE, reason: r?.reason || "INVALID_PLACEMENT" };
      }
    }

    // Intra-plan non-supported overlap check
    for (let j = i + 1; j < planned.length; j++) {
      const other = planned[j];
      if (other.supportEntityId === item.tempId || item.supportEntityId === other.tempId) continue;
      if (other.gameplayAdapterId === "EXISTING_ROD_SYSTEM") continue;
      const minSep = (Math.max(item.bounds.width, item.bounds.depth) + Math.max(other.bounds.width, other.bounds.depth)) * 0.35;
      const d = Math.hypot(item.position.x - other.position.x, item.position.z - other.position.z);
      if (d < minSep && Math.abs(item.position.y - other.position.y) < 0.8) {
        return { ok: false, status: PREVIEW_STATUSES.NEED_SPACE, reason: "INTRA_PLAN_COLLISION" };
      }
    }
  }
  return { ok: true };
}

/**
 * Pure read-only Creation Preview Builder.
 * NEVER mutates world state, inventory, or player knowledge.
 */
export function buildCreationPreview({
  rawExpression,
  playerKnowledge,
  inventoryAdapter,
  worldRuntime,
  islandId = "harbor_0",
  actorId = "local_player",
  selectedEntityIds = [],
  requestedPlacement = { x: 0, y: 2.8, z: 14, yaw: 0 },
  costPolicy = DEFAULT_CREATION_COST_POLICY,
  capacityBudget = DEFAULT_CAPACITY_BUDGET,
  placementAdapters = {},
}) {
  const parsed = parseEnglishExpression(rawExpression);
  if (!parsed.ok) {
    return {
      ok: false,
      status: PREVIEW_STATUSES.NOT_IMPLEMENTED,
      reason: parsed.reason,
      feedbackZh: parsed.feedbackZh,
      missingKnowledgeIds: [],
      unsupportedComponents: [],
      requiredResources: [],
      plannedEntities: [],
    };
  }

  const worldCreations = worldRuntime?.state?.entities?.creations || {};
  const { planned, relations } = flattenPlanEntities(parsed.ast, requestedPlacement, worldCreations, selectedEntityIds);
  const requiredResources = computePlanResources(planned, costPolicy);
  const missingKnowledgeIds = resolveMissingKnowledge(parsed.requiredKnowledgeIds, playerKnowledge);

  // BATCH_05: Verify model-behavior capability compatibility (e.g., anchored structures cannot FLY)
  const incompatibleBehaviors = [];
  for (const item of planned) {
    if (item.behavior?.moduleId) {
      if (!isModelBehaviorCompatible(item.modelId, item.behavior.moduleId)) {
        incompatibleBehaviors.push({ id: `${item.modelId}:${item.behavior.moduleId}`, reason: "INCOMPATIBLE_MODEL_BEHAVIOR" });
      }
    }
  }
  const allUnsupported = [...parsed.unsupportedComponents, ...incompatibleBehaviors];

  // Check unsupported models / incompatible behaviors / abstract derivations
  if (allUnsupported.length > 0) {
    return {
      ok: true,
      status: PREVIEW_STATUSES.NOT_IMPLEMENTED,
      previewId: `prev_${Date.now()}`,
      playerId: actorId,
      worldId: worldRuntime?.state?.worldId || "world_local_01",
      normalizedExpression: parsed.normalized,
      canonicalExpression: parsed.canonicalExpression,
      interpretationZh: parsed.interpretationZh,
      semanticSignature: parsed.semanticSignature,
      ast: parsed.ast,
      missingKnowledgeIds,
      unsupportedComponents: allUnsupported,
      requiredResources: [], // Unimplemented components NEVER deduct resources!
      plannedEntities: planned,
      relations,
      entityCount: planned.length,
      worldRevision: worldRuntime?.state?.revision ?? 0,
      costPolicyApproved: Boolean(costPolicy?.approved),
      feedbackZh: `${parsed.feedbackZh}（标准表达：${parsed.canonicalExpression}；当前版本暂未开放该物体或行为的正式创造）`,
    };
  }

  // Capacity check
  const existingOnIsland = Object.values(worldCreations).filter((e) => e && e.islandId === islandId);
  const existingComplexity = existingOnIsland.reduce((s, e) => s + (e.complexityScore || 1), 0);
  const addComplexity = planned.reduce((s, e) => s + (e.complexityScore || 1), 0);
  if (
    existingOnIsland.length + planned.length > capacityBudget.maxTotalCreationsPerIsland ||
    existingComplexity + addComplexity > capacityBudget.maxComplexityScorePerIsland
  ) {
    return {
      ok: true,
      status: PREVIEW_STATUSES.CAPACITY_EXCEEDED,
      normalizedExpression: parsed.normalized,
      canonicalExpression: parsed.canonicalExpression,
      interpretationZh: parsed.interpretationZh,
      semanticSignature: parsed.semanticSignature,
      ast: parsed.ast,
      missingKnowledgeIds,
      unsupportedComponents: [],
      requiredResources,
      plannedEntities: planned,
      relations,
      entityCount: planned.length,
      worldRevision: worldRuntime?.state?.revision ?? 0,
      costPolicyApproved: Boolean(costPolicy?.approved),
      feedbackZh: "这座岛的造物容量已经满啦，可以清理一些旧造物或去其他岛创造！",
    };
  }

  // Knowledge gate
  if (missingKnowledgeIds.length > 0) {
    const names = missingKnowledgeIds.map((id) => `${id}（${DICTIONARY_BY_ID[id]?.meaningZh || id}）`).join("、");
    return {
      ok: true,
      status: PREVIEW_STATUSES.NEED_KNOWLEDGE,
      normalizedExpression: parsed.normalized,
      canonicalExpression: parsed.canonicalExpression,
      interpretationZh: parsed.interpretationZh,
      semanticSignature: parsed.semanticSignature,
      ast: parsed.ast,
      missingKnowledgeIds,
      unsupportedComponents: [],
      requiredResources,
      plannedEntities: planned,
      relations,
      entityCount: planned.length,
      worldRevision: worldRuntime?.state?.revision ?? 0,
      costPolicyApproved: Boolean(costPolicy?.approved),
      feedbackZh: `你还没有获得 ${names} 的造物知识，可以在词典里追踪获取途径！`,
    };
  }

  // Placement & ownership gate
  const placeRes = validatePlanPlacement(planned, { islandId, actorId, worldCreations, placementAdapters });
  if (!placeRes.ok) {
    return {
      ok: true,
      status: placeRes.status,
      reason: placeRes.reason,
      normalizedExpression: parsed.normalized,
      canonicalExpression: parsed.canonicalExpression,
      interpretationZh: parsed.interpretationZh,
      semanticSignature: parsed.semanticSignature,
      ast: parsed.ast,
      missingKnowledgeIds: [],
      unsupportedComponents: [],
      requiredResources,
      plannedEntities: planned,
      relations,
      entityCount: planned.length,
      worldRevision: worldRuntime?.state?.revision ?? 0,
      costPolicyApproved: Boolean(costPolicy?.approved),
      feedbackZh: placeRes.status === PREVIEW_STATUSES.NEED_PERMISSION
        ? "你没有这座岛的建造权限哦。"
        : "这里空间不够或没有合适的支撑面，换个位置试试吧！",
    };
  }

  // Resource check (merged totals so multi-entity plans never pass partially!)
  const resCheck = validateCreationResources(requiredResources, inventoryAdapter);
  if (!resCheck.ok) {
    return {
      ok: true,
      status: PREVIEW_STATUSES.NEED_RESOURCES,
      reason: resCheck.reason,
      missingResource: resCheck,
      normalizedExpression: parsed.normalized,
      canonicalExpression: parsed.canonicalExpression,
      interpretationZh: parsed.interpretationZh,
      semanticSignature: parsed.semanticSignature,
      ast: parsed.ast,
      missingKnowledgeIds: [],
      unsupportedComponents: [],
      requiredResources,
      plannedEntities: planned,
      relations,
      entityCount: planned.length,
      worldRevision: worldRuntime?.state?.revision ?? 0,
      costPolicyApproved: Boolean(costPolicy?.approved),
      feedbackZh: `材料还差一点（需要 ${resCheck.resourceId} ×${resCheck.needed}，当前 ${resCheck.available}）。`,
    };
  }

  return {
    ok: true,
    status: PREVIEW_STATUSES.READY,
    previewId: `prev_${Date.now()}`,
    playerId: actorId,
    worldId: worldRuntime?.state?.worldId || "world_local_01",
    normalizedExpression: parsed.normalized,
    canonicalExpression: parsed.canonicalExpression,
    interpretationZh: parsed.interpretationZh,
    semanticSignature: parsed.semanticSignature,
    ast: parsed.ast,
    missingKnowledgeIds: [],
    unsupportedComponents: [],
    requiredResources,
    plannedEntities: planned,
    relations,
    entityCount: planned.length,
    worldRevision: worldRuntime?.state?.revision ?? 0,
    costPolicyApproved: Boolean(costPolicy?.approved),
    feedbackZh: `${parsed.feedbackZh}（标准表达：${parsed.canonicalExpression}）`,
  };
}

/**
 * Atomic, deduplicated creation transaction.
 * Re-validates actor, commandId dedup/conflict, worldRevision, knowledge, cost policy,
 * merged resources, ownership & placement before mutating anything!
 */
export function commitCreation(command, authority, adapters) {
  const actor = authority?.getAuthenticatedActor?.();
  if (!actor || !actor.id) {
    return { ok: false, reason: "UNAUTHORIZED" };
  }
  const worldRuntime = adapters.worldRuntime;
  const worldId = command.worldId || worldRuntime.state.worldId;
  if (!command.commandId) {
    return { ok: false, reason: "MISSING_COMMAND_ID" };
  }

  // Command deduplication key: (actorId, worldId, commandId)
  const dedupKey = `cmd:${actor.id}:${worldId}:${command.commandId}`;
  const payloadHash = JSON.stringify({
    raw: command.rawExpression,
    islandId: command.islandId || "harbor_0",
    placement: command.requestedPlacement || null,
    selected: command.selectedEntityIds || [],
  });
  const existing = worldRuntime.state.eventLedger[dedupKey];
  if (existing) {
    if (existing.payloadHash !== payloadHash) {
      return { ok: false, reason: "COMMAND_ID_CONFLICT" };
    }
    return { ok: true, duplicate: true, result: existing.result };
  }

  // Reject stale preview if worldRevision changed since preview was built
  if (
    typeof command.expectedWorldRevision === "number" &&
    command.expectedWorldRevision !== worldRuntime.state.revision
  ) {
    return {
      ok: false,
      reason: "STALE_WORLD_REVISION",
      expected: command.expectedWorldRevision,
      actual: worldRuntime.state.revision,
    };
  }

  // Re-build authoritative plan from raw expression (never trust client-supplied AST/costs!)
  const plan = buildCreationPreview({
    rawExpression: command.rawExpression,
    playerKnowledge: adapters.playerKnowledge,
    inventoryAdapter: adapters.inventoryAdapter,
    worldRuntime,
    islandId: command.islandId || "harbor_0",
    actorId: actor.id,
    selectedEntityIds: command.selectedEntityIds || [],
    requestedPlacement: command.requestedPlacement || { x: 0, y: 2.8, z: 14, yaw: 0 },
    costPolicy: adapters.costPolicy || DEFAULT_CREATION_COST_POLICY,
    placementAdapters: adapters.placementAdapters || {},
  });

  if (!plan.ok || plan.status !== PREVIEW_STATUSES.READY) {
    return {
      ok: false,
      reason: plan.status === PREVIEW_STATUSES.NEED_KNOWLEDGE
        ? "MISSING_KNOWLEDGE"
        : plan.status === PREVIEW_STATUSES.NEED_RESOURCES
          ? "INSUFFICIENT_RESOURCE"
          : plan.status === PREVIEW_STATUSES.NEED_PERMISSION
            ? "ISLAND_PERMISSION_DENIED"
            : plan.status === PREVIEW_STATUSES.NEED_SPACE
              ? "INVALID_PLACEMENT"
              : plan.reason || plan.status,
      plan,
    };
  }

  if (!plan.costPolicyApproved) {
    return { ok: false, reason: "COST_POLICY_UNAPPROVED", plan };
  }

  // CORE-COMPLETION-02: Prevent duplicate equipment crafting from deducting fish when already owned!
  for (const item of plan.plannedEntities) {
    if (item.gameplayAdapterId === "EXISTING_ROD_SYSTEM" && adapters.equipmentAdapter?.hasRod?.(item.gearTarget)) {
      return { ok: false, reason: "ALREADY_OWNED_EQUIPMENT", plan };
    }
  }

  // Atomic commit: deduct merged resources + create entities / grant equipment + record ledger
  const deducted = [];
  try {
    for (const req of plan.requiredResources) {
      const ok = adapters.inventoryAdapter.deduct(
        req.resourceId,
        req.quantity,
        req.resourceId === "physical_fish" ? command.selectedFishIndices : null
      );
      if (!ok) throw new Error(`DEDUCT_FAILED:${req.resourceId}`);
      deducted.push(req);
    }

    const now = command.now || Date.now();
    const createdEntityIds = [];
    const grantedGear = [];
    const tempToReal = new Map();

    for (const item of plan.plannedEntities) {
      if (item.gameplayAdapterId === "EXISTING_ROD_SYSTEM" && adapters.equipmentAdapter) {
        const gearRes = adapters.equipmentAdapter.grantRod(item.gearTarget);
        if (!gearRes?.ok) throw new Error("EQUIPMENT_ADAPTER_FAILED");
        grantedGear.push(gearRes);
        continue;
      }

      const entityId = `creation_${worldRuntime.state.revision + 1}_${createdEntityIds.length + 1}`;
      tempToReal.set(item.tempId, entityId);
      const realSupportId = item.supportEntityId
        ? (tempToReal.get(item.supportEntityId) || item.supportEntityId)
        : null;

      const instance = {
        id: entityId,
        worldId,
        islandId: command.islandId || "harbor_0",
        ownerId: actor.id,
        creatorId: actor.id,
        modelId: item.modelId,
        semanticId: item.semanticId,
        originalExpression: command.rawExpression,
        canonicalExpression: plan.canonicalExpression,
        position: { ...item.position },
        rotation: { ...item.rotation },
        attributes: { ...item.attributes },
        complexityScore: item.complexityScore,
        behavior: { ...item.behavior },
        behaviors: item.behavior?.moduleId
          ? [{
              moduleId: item.behavior.moduleId,
              mode: item.behavior.mode || "INTERACTION",
              expressionId: item.behavior.expressionId || null,
              conditionId: item.behavior.conditionId || null,
              isActive: false,
              startedAt: null,
              activeUntil: null,
              cooldownUntil: 0,
              attachedAt: now,
              attachedBy: actor.id,
            }]
          : [],
        relations: realSupportId ? [{ type: "SUPPORTED_BY", targetEntityId: realSupportId }] : [],
        custody: {
          custodyState: "PLACED",
          state: "PLACED",
          holderId: null,
          ownershipTransferred: false,
          placedAt: now,
          originalPosition: { ...item.position },
        },
        createdAt: now,
        revision: worldRuntime.state.revision + 1,
      };
      worldRuntime.state.entities.creations[entityId] = instance;
      createdEntityIds.push(entityId);
    }

    // Attach spatial relations onto created entities
    for (const rel of plan.relations || []) {
      const srcId = tempToReal.get(rel.sourceTempOrRealId) || rel.sourceTempOrRealId;
      const tgtId = tempToReal.get(rel.targetTempOrRealId) || rel.targetTempOrRealId;
      const srcEnt = worldRuntime.state.entities.creations[srcId];
      if (srcEnt) {
        srcEnt.relations.push({
          id: `rel_${srcId}_${tgtId}`,
          type: rel.type,
          sourceEntityId: srcId,
          targetEntityId: tgtId,
          offset: { ...rel.offset },
          ownerId: actor.id,
          revision: worldRuntime.state.revision + 1,
        });
      }
    }

    worldRuntime.state.revision += 1;
    const txResult = {
      createdEntityIds,
      grantedGear,
      canonicalExpression: plan.canonicalExpression,
      semanticSignature: plan.semanticSignature,
      worldRevision: worldRuntime.state.revision,
    };

    worldRuntime.state.eventLedger[dedupKey] = {
      commandId: command.commandId,
      actorId: actor.id,
      worldId,
      payloadHash,
      committedAt: now,
      result: txResult,
    };

    recordDiscoveredComposition(adapters.playerKnowledge, {
      playerId: actor.id,
      semanticSignature: plan.semanticSignature,
      originalExpression: command.rawExpression,
      canonicalExpression: plan.canonicalExpression,
      entityIds: createdEntityIds,
      now,
    });

    return { ok: true, duplicate: false, result: txResult };
  } catch (err) {
    // Full rollback of any deducted resources on transaction failure!
    for (const d of deducted) {
      adapters.inventoryAdapter.refund?.(d.resourceId, d.quantity);
    }
    return { ok: false, reason: "TRANSACTION_ROLLBACK", error: String(err?.message || err) };
  }
}

/**
 * Deletes a creation entity and cleanly settles any dependent entities resting ON/IN/UNDER it
 * (e.g., deleting a TABLE drops an APPLE on it to ground height so it never floats in mid-air!).
 */
export function removeCreationEntity(worldRuntime, entityId, actorId, groundHeightAt = () => 0) {
  const creations = worldRuntime?.state?.entities?.creations;
  const target = creations?.[entityId];
  if (!target) return { ok: false, reason: "NOT_FOUND" };
  if (target.ownerId && target.ownerId !== actorId) {
    return { ok: false, reason: "OWNERSHIP_DENIED" };
  }

  delete creations[entityId];
  const affectedDependentIds = [];
  for (const ent of Object.values(creations)) {
    if (!ent || !Array.isArray(ent.relations)) continue;
    const depended = ent.relations.some((r) => r.targetEntityId === entityId);
    if (depended) {
      ent.relations = ent.relations.filter((r) => r.targetEntityId !== entityId);
      ent.position.y = groundHeightAt(ent.position.x, ent.position.z);
      ent.revision = (ent.revision || 0) + 1;
      affectedDependentIds.push(ent.id);
    }
  }
  worldRuntime.state.revision += 1;
  return { ok: true, removedId: entityId, affectedDependentIds };
}

/**
 * Moves a creation entity and shifts any dependent entities resting ON/IN it together cleanly.
 */
export function moveCreationEntity(worldRuntime, entityId, newPosition, actorId) {
  const creations = worldRuntime?.state?.entities?.creations;
  const target = creations?.[entityId];
  if (!target) return { ok: false, reason: "NOT_FOUND" };
  if (target.ownerId && target.ownerId !== actorId) {
    return { ok: false, reason: "OWNERSHIP_DENIED" };
  }
  const dx = (newPosition.x ?? target.position.x) - target.position.x;
  const dy = (newPosition.y ?? target.position.y) - target.position.y;
  const dz = (newPosition.z ?? target.position.z) - target.position.z;
  target.position = { x: target.position.x + dx, y: target.position.y + dy, z: target.position.z + dz };
  target.revision = (target.revision || 0) + 1;

  const movedDependentIds = [];
  for (const ent of Object.values(creations)) {
    if (!ent || !Array.isArray(ent.relations)) continue;
    const onThis = ent.relations.some((r) => r.targetEntityId === entityId && (r.type === "ON" || r.type === "IN" || r.type === "SUPPORTED_BY"));
    if (onThis) {
      ent.position.x += dx;
      ent.position.y += dy;
      ent.position.z += dz;
      ent.revision = (ent.revision || 0) + 1;
      movedDependentIds.push(ent.id);
    }
  }
  worldRuntime.state.revision += 1;
  return { ok: true, movedId: entityId, movedDependentIds };
}
