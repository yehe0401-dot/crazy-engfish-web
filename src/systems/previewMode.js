// FULL_WORLD_PLAYABLE_V1 — Isolated FULL_CONTENT_PREVIEW Mode Builder.
// Only activated via hidden #boss / #boss+evething dev sessions on an isolated preview state.
// NEVER mutates normal player saves, NEVER exposes public UI entry, and NEVER fakes
// real wild catches, real personal sightings, or epic achievements.

import { createDefaultState } from "../state/gameState.js";
import { GEAR } from "../data/gearData.js";
import { VESSEL_STAGES } from "../data/vesselData.js";
import { FISH_SPECIES } from "../data/fishData.js";
import { ensureCreationKnowledgeState } from "./creationKnowledge.js";
import { submitSpellInput } from "./developerCommands.js";

export function createIsolatedFullContentPreviewState({ now = Date.now() } = {}) {
  const previewState = createDefaultState();
  previewState.isPreviewMode = true;
  previewState.previewModeId = "FULL_CONTENT_PREVIEW";
  previewState.previewCreatedAt = now;

  // Unlock all registered gear & vessels for real gameplay testing (not fake catches!)
  for (const [cat, items] of Object.entries(GEAR)) {
    if (!previewState.gear.owned[cat]) previewState.gear.owned[cat] = [];
    for (let i = 0; i < items.length; i++) {
      if (!previewState.gear.owned[cat].includes(i)) previewState.gear.owned[cat].push(i);
    }
  }
  previewState.vessel.stage = Math.max(0, (VESSEL_STAGES?.length || 1) - 1);
  previewState.vessel.boardingUnlocked = true;
  previewState.materials.wood = 99;
  previewState.materials.stone = 12000;
  previewState.materials.bedrock = 20;
  previewState.materials.crystal = 20;

  // Seed all 26 letter fish (A-Z) + extra physical fish for testing 3-fish crafting, APPLE island & illumination
  // (marked previewSeeded, NEVER faking wild journal catches or achievements!)
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let i = 0; i < ALPHABET.length; i++) {
    const sp = FISH_SPECIES[i % FISH_SPECIES.length];
    previewState.inventory.push({
      speciesId: sp.id,
      name: sp.name,
      rarity: "common",
      letter: ALPHABET[i],
      sizeCm: 32,
      weightKg: 1.0,
      value: sp.baseValue || 20,
      previewSeeded: true,
    });
  }
  // Extra P letter fish so APPLE (A1 P2 L1 E1) is immediately testable
  previewState.inventory.push({
    speciesId: FISH_SPECIES[0].id,
    name: FISH_SPECIES[0].name,
    rarity: "common",
    letter: "P",
    sizeCm: 32,
    weightKg: 1.0,
    value: FISH_SPECIES[0].baseValue || 20,
    previewSeeded: true,
  });

  // Activate hidden #boss + #boss+evething via authoritative dev command handler
  const devAuth = { isAuthorizedDeveloperSession: () => true, getAuthenticatedActor: () => ({ id: "preview_tester" }) };
  const ck = ensureCreationKnowledgeState(previewState);
  submitSpellInput("#boss", devAuth, {
    state: previewState,
    playerKnowledge: ck,
    grantExistingBossGold: () => {
      previewState.profile.money += 50000;
      return { ok: true };
    },
  });
  submitSpellInput("#boss+evething", devAuth, {
    state: previewState,
    playerKnowledge: ck,
    grantExistingBossGold: () => ({ ok: true }),
  });

  // Explicitly ensure zero fake wild catches, zero fake sightings, zero fake epic achievements!
  previewState.journal = {};
  previewState.epicAchievements = {
    unlocked: {},
    voyageMeters: 0,
    authenticSightings: 0,
    epicWildCatches: 0,
    guardianClears: 0,
    processedEvents: {},
  };

  return previewState;
}
