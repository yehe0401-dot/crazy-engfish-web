// BATCH_05: CREATION_BEHAVIOR_AND_RESIDENT_LIFE_V1 — Upgraded Hidden Developer Commands.
// Exact literal commands (case-sensitive, resolved BEFORE English normalization):
//   - "#boss"          -> existing gold cheat (replaces legacy plain "boss")
//   - "#boss+evething" -> dynamically unlocks ALL registered fish species, legacy fish letters/words,
//                         creation vocabulary, morphology/relations, and deep-sea expressions
//                         WITHOUT granting gold, physical fish, materials, crowns, achievements, or boss clears!

import { FISH_SPECIES } from "../data/fishData.js";
import { getSpeciesVocabulary } from "../data/fishKnowledgeVocab.js";
import { CREATION_DICTIONARY, EXPRESSION_REGISTRY } from "../data/creationDictionary.js";
import { ensureFishKnowledgeState } from "./fishKnowledge.js";
import { ensureCreationKnowledgeState } from "./creationKnowledge.js";

export const DEV_COMMANDS = Object.freeze({
  GOLD: "#boss",
  UNLOCK_ALL_COLLECTIONS: "#boss+evething",
});

export const DEV_COMMAND_POLICY = Object.freeze({
  hiddenFromOrdinaryUI: true,
  preserveExistingGoldAmount: true,
  requireExactCommand: true,
  allowDeveloperTesting: true,
  allowOfflineAuthorizedTestSave: true,
  allowPublicMultiplayerAuthority: false,
  caseSensitive: true,
  requireHashPrefix: true,
  requireLiteralPlusSign: true,
  ordinaryCreationPermissionBypass: false,
});

/**
 * Resolves exact developer command BEFORE English normalization.
 * Never strips `#`, never splits `+`, never auto-corrects `evething` to `everything`.
 */
export function resolveDeveloperCommand(rawInput) {
  if (typeof rawInput !== "string") return null;
  const command = rawInput.trim();
  switch (command) {
    case DEV_COMMANDS.GOLD:
      return "GRANT_EXISTING_BOSS_GOLD";
    case DEV_COMMANDS.UNLOCK_ALL_COLLECTIONS:
      return "UNLOCK_ALL_COLLECTIONS";
    case "#boss+fly":
      return "ENABLE_BOSS_FLY";
    default:
      return null;
  }
}

/**
 * Dynamically unlocks all currently registered fish species, legacy fish knowledge letters/words,
 * creation vocabulary, relations, and deep-sea expressions on the current authorized save ONLY.
 * Strictly idempotent; never fabricates catch counts, weights, crowns, gold, fish, or boss clears.
 */
export function unlockAllCollections(authority, adapters) {
  if (!authority?.isAuthorizedDeveloperSession?.()) {
    return { ok: false, reason: "UNAUTHORIZED" };
  }
  const actor = authority.getAuthenticatedActor?.();
  if (!actor || !actor.id) {
    return { ok: false, reason: "MISSING_ACTOR" };
  }

  const fishDefinitions = adapters.getAllRegisteredFishDefinitions
    ? adapters.getAllRegisteredFishDefinitions()
    : FISH_SPECIES;
  const knowledgeDefinitions = adapters.getAllRegisteredKnowledgeDefinitions
    ? adapters.getAllRegisteredKnowledgeDefinitions()
    : CREATION_DICTIONARY;
  const expressionDefinitions = adapters.getAllRegisteredExpressionDefinitions
    ? adapters.getAllRegisteredExpressionDefinitions()
    : EXPRESSION_REGISTRY;

  const S = adapters?.state || adapters?.S;
  const now = adapters.now || Date.now();

  if (adapters.commitDeveloperTransaction) {
    return adapters.commitDeveloperTransaction({
      actorId: actor.id,
      type: "DEV_UNLOCK_ALL_COLLECTIONS",
      source: "DEVELOPER_COMMAND",
      fishSpeciesIds: fishDefinitions.map((f) => f.id),
      revealLegacyKnowledgeLetters: true,
      revealLegacyKnowledgeWords: true,
      knowledgeIds: knowledgeDefinitions.map((k) => k.id),
      expressionIds: expressionDefinitions.map((e) => e.id),
      preservePhysicalInventory: true,
      preserveFishingStatistics: true,
      preserveAchievementProgress: true,
      persistToCurrentAuthorizedSaveOnly: true,
      refreshFishCatalogUI: true,
      refreshCreationDictionaryUI: true,
      refreshKnowledgeTrackerUI: true,
    });
  }

  if (!S || typeof S !== "object") {
    return { ok: false, reason: "MISSING_STATE" };
  }

  // 1. Unlock all registered fish species in journal WITHOUT fabricating catch stats or crowns
  if (!S.journal || typeof S.journal !== "object") S.journal = {};
  let unlockedFishCount = 0;
  for (const fish of fishDefinitions) {
    if (!fish?.id) continue;
    if (!S.journal[fish.id]) {
      S.journal[fish.id] = {
        count: 0,
        bestSizeCm: null,
        bestWeightKg: null,
        developerUnlocked: true,
        source: "DEVELOPER_COMMAND",
        unlockedAt: now,
      };
      unlockedFishCount += 1;
    } else if (!S.journal[fish.id].developerUnlocked && (S.journal[fish.id].count || 0) === 0) {
      S.journal[fish.id].developerUnlocked = true;
    }
  }

  // 2. Reveal all legacy fish knowledge letters & words dynamically from species vocab
  const fk = ensureFishKnowledgeState(S);
  let revealedSpeciesCount = 0;
  for (const fish of fishDefinitions) {
    if (!fish?.id) continue;
    const vocab = getSpeciesVocabulary(fish.id) || [];
    const letterSet = new Set(fk[fish.id]?.discoveredLetters || []);
    for (const item of vocab) {
      const w = String(item?.word || "").toUpperCase();
      for (const ch of w) {
        if (ch >= "A" && ch <= "Z") letterSet.add(ch);
      }
    }
    if (letterSet.size === 0) {
      for (let c = 65; c <= 90; c++) letterSet.add(String.fromCharCode(c));
    }
    fk[fish.id] = {
      discoveredLetters: [...letterSet].sort(),
      developerUnlocked: true,
      source: "DEVELOPER_COMMAND",
    };
    revealedSpeciesCount += 1;
  }

  // 3. Unlock all registered creation dictionary entries & deep-sea expressions dynamically
  const ck = ensureCreationKnowledgeState(S, actor.id);
  let newlyUnlockedKnowledge = 0;
  for (const entry of knowledgeDefinitions) {
    if (!entry?.id) continue;
    const isExpr = entry.id.startsWith("PHRASE_") || entry.id.startsWith("EXPRESSION_");
    const bucket = isExpr ? ck.unlockedExpressions : ck.unlockedKnowledge;
    if (!bucket[entry.id]) {
      bucket[entry.id] = {
        id: entry.id,
        source: "DEVELOPER_COMMAND",
        developerUnlocked: true,
        unlockedAt: now,
      };
      newlyUnlockedKnowledge += 1;
    }
  }
  for (const ex of expressionDefinitions) {
    if (!ex?.id) continue;
    if (!ck.unlockedExpressions[ex.id]) {
      ck.unlockedExpressions[ex.id] = {
        id: ex.id,
        source: "DEVELOPER_COMMAND",
        developerUnlocked: true,
        unlockedAt: now,
      };
      newlyUnlockedKnowledge += 1;
    }
  }
  ck.trackedKnowledgeIds = [];
  ck.revision = (ck.revision || 0) + 1;

  adapters.saveCurrentSlotOnly?.();
  adapters.refreshUIs?.();

  return {
    ok: true,
    type: "DEV_UNLOCK_ALL_COLLECTIONS",
    source: "DEVELOPER_COMMAND",
    unlockedFishCount,
    totalRegisteredFish: fishDefinitions.length,
    revealedSpeciesCount,
    newlyUnlockedKnowledge,
    totalKnowledgeUnlocked: Object.keys(ck.unlockedKnowledge).length,
    totalExpressionsUnlocked: Object.keys(ck.unlockedExpressions).length,
  };
}

/**
 * Unified spell/developer command gateway.
 * Intercepts exact `#boss` / `#boss+evething` BEFORE English normalization,
 * rejects unknown `#...` commands, and routes ordinary input to BATCH_03 creation engine.
 */
export function submitSpellInput(rawInput, authority, adapters) {
  const devCommand = resolveDeveloperCommand(rawInput);
  if (devCommand) {
    if (!authority?.isAuthorizedDeveloperSession?.()) {
      return { ok: false, reason: "DEV_COMMAND_NOT_AUTHORIZED" };
    }
    if (devCommand === "GRANT_EXISTING_BOSS_GOLD") {
      const fn = adapters?.grantExistingBossGold || adapters?.grantCheatBossGold;
      if (typeof fn === "function") {
        const r = fn();
        return r && typeof r === "object" ? { ok: true, type: "GRANT_EXISTING_BOSS_GOLD", ...r } : { ok: true, type: "GRANT_EXISTING_BOSS_GOLD" };
      }
      return { ok: false, reason: "MISSING_GOLD_ADAPTER" };
    }
    if (devCommand === "UNLOCK_ALL_COLLECTIONS") {
      return unlockAllCollections(authority, adapters);
    }
    if (devCommand === "ENABLE_BOSS_FLY") {
      if (typeof adapters?.enableBossFly === "function") {
        const r = adapters.enableBossFly();
        return r && typeof r === "object" ? { ok: true, type: "ENABLE_BOSS_FLY", ...r } : { ok: true, type: "ENABLE_BOSS_FLY" };
      }
      if (adapters?.state) {
        adapters.state.devBossFly = true;
        return { ok: true, type: "ENABLE_BOSS_FLY", enabled: true };
      }
      return { ok: false, reason: "MISSING_FLY_ADAPTER" };
    }
  }

  if (typeof rawInput === "string" && rawInput.trim().startsWith("#")) {
    return { ok: false, reason: "UNKNOWN_DEVELOPER_COMMAND" };
  }

  if (typeof adapters?.submitCreationExpression === "function") {
    return adapters.submitCreationExpression(rawInput);
  }
  return { ok: false, handled: false, reason: "NOT_A_DEV_COMMAND" };
}
