// TIDELINE — bootstrap, game loop, state machine wiring and input routing.

import * as THREE from "three";
import { ISLAND_QUEST_GOAL, STARTER_REEF, starterFishCount } from "./data/reefFishing.js";
import { CONSTRUCTION_SITES, adventureObjective, contractProgress } from "./data/adventure.js";
import { letterAtDistance, LETTERS } from "./data/letters.js";
import {
  FleetFishingManager,
  ZoneComboTracker,
  rollMultiFishCount,
  rollIndependentRodCatches,
  summarizeFleetDiscoveries,
} from "./systems/fleetFishing.js";
import { FishingDuel } from "./gameplay/fishingDuel.js";
import { islandRecipe, checkIslandRecipe, needsCatIngredient } from "./data/islandRecipes.js";
import { HarborBoard, recordFishingReport } from "./ui/harborBoard.js";
import { PortFauna } from "./world/portLife.js";
import { DuelStage, duelPosition } from "./world/duelStage.js";
import { BeachTreasureSystem } from "./systems/beachTreasure.js";
import { OpeningCampaign } from "./systems/openingCampaign.js";
import { SeaMonsterWorld } from "./world/seaMonsterWorld.js";
import { ResidentWorldManager } from "./world/residentWorld.js";
import { ResidentBoardUI } from "./ui/residentBoard.js";
import { MiningAndFarmModal } from "./ui/miningModal.js";
import { TeahouseModal } from "./ui/teahouseModal.js";
import { INTERACTION_TYPES, isEditableInput, shouldHandleWorldInput, dispatchInteraction } from "./systems/interactionRouter.js";
import { PerformanceMonitor } from "./systems/perfMonitor.js";
import { SpeedLinesOverlay, updateSurfSpeedFeedback, updateBoatSpeedFeedback } from "./systems/speedFeedback.js";
import { WorldRuntime, claimProceduralIslandLighthouse, syncProceduralLighthousesToSave } from "./systems/worldRuntime.js";
import { ProceduralTerrainRenderer } from "./world/proceduralTerrainRenderer.js";
import { UnderwaterWorld } from "./world/underwaterWorld.js";
import { sampleWorldTerrainHeight } from "./world/worldTerrainField.js";
import {
  WORLD_SIZE,
  HALF_WORLD,
  wrapCoord,
  wrapPosition,
  worldDelta,
  worldDistance,
  nearestWorldPosition,
} from "./world/worldTopology.js";
import { LocalAuthority } from "./network/authorityAdapter.js";
import { CoopLobbyModal } from "./ui/coopLobbyModal.js";
import { IlluminationModal } from "./ui/illuminationModal.js";
import { FriendStealModal } from "./ui/friendStealModal.js";
import { MagicBookModal } from "./ui/magicBookModal.js";
import { parseShowcaseParams, applyShowcaseScene, installShowcaseTelemetryBridge } from "./systems/showcaseRuntime.js";
import { ensureCreationKnowledgeState } from "./systems/creationKnowledge.js";
import { commitCreation, DEFAULT_CREATION_COST_POLICY, createPhysicalFishInventoryAdapter } from "./systems/creationEngine.js";
import { CreationRenderer } from "./world/creationRenderer.js";
import { CreationUI } from "./ui/creationUI.js";
import { createIsolatedFullContentPreviewState } from "./systems/previewMode.js";
import { submitSpellInput } from "./systems/developerCommands.js";
import { grantCreationKnowledgeFromCatch, grantWorkshopRodKnowledge, grantTemporaryBaseWordsFromNpc, grantTemporaryDeepSeaExpressionsFromNpc } from "./systems/creationKnowledge.js";
import { activateCreationBehavior, getTalkMessage } from "./systems/creationBehavior.js";
import { getResidentHeldPlayerCreations, reclaimCreation, giftCreationToResident, tickResidentCreationAutonomy } from "./systems/residentCreationLife.js";
import { resolveAppearanceToSkin } from "./data/appearanceRegistry.js";
import { ensurePlayerAppearanceState, ensureResidentAppearance } from "./systems/characterAppearance.js";
import { CharacterCustomizationUI } from "./ui/characterCustomization.js";
import {
  assignIslandGuide,
  saveTourRoute,
  startOrJoinIslandTour,
  leaveIslandTour,
  stepIslandTour,
  inspectCreationForVisitor,
  TOUR_STATES,
} from "./systems/islandGuideTour.js";
import { canEnterFinalDragonChallenge, buildCoiledGuardianMesh, completeGuardianChallenge } from "./systems/islandGuardianChallenge.js";
import { evaluateEpicAchievements, recordAuthenticVoyageDistance } from "./systems/epicAchievements.js";
import { installReadOnlyQaBridge } from "./systems/qaWorldBridge.js";
import { sampleGround as sampleSunlightGround } from "./world/sunlightTerrainV2.js";
import { tickOceanEcology, detectPlayerObservations, hasNewValidTeahouseIntel } from "./systems/oceanEcology.js";
import {
  ensureManagementState,
  tickAutonomySimulation,
  catchUpWorldSimulation,
  pickResidentDialogue,
  recordPlayerResidentActivity,
  ensureIslandFishFarm,
} from "./systems/islandAutonomy.js";
import {
  ensureIslandEconomyState,
  buildIslandBedrock,
  buildIslandLighthouse,
  harvestIslandCrops,
  sellHarvestedCrops,
} from "./systems/islandEconomy.js";
import {
  createSeaMonsterFishProfile,
  createCommittedCatchEvent,
  dispatchCommittedCatchToGuardians,
  settleSeaMonsterFishingCatch,
  settleSeaMonsterFishingFailure,
} from "./systems/seaMonsterFishingAdapter.js";
import { ensureFishKnowledgeState, getTrackedKnowledgeInfo, setTrackedKnowledgeWord, getSpeciesKnowledgeProgress, getGlobalKnowledgeSummary } from "./systems/fishKnowledge.js";
import { ensureChartState, isChartRevealed, registerLighthouse, setLighthouseActive } from "./systems/chartFog.js";
import { tickFishSchools, findNearestActiveSchool, consumeFishSchoolStock, reserveAvailableSchoolFish } from "./systems/fishSchools.js";
import { SUNLIGHT_ISLAND_V2_CONFIG } from "./data/sunlightIslandConfig.js";
import { validateIslandConfig, compileIslandColliders, sampleConfigTerrainHeight } from "./world/islandBuilder.js";
import {
  sampleSunlightTerrainHeight,
  sampleSunlightCoastRadius,
  SUNLIGHT_BLANK_FLAT_MODE,
  CENTRAL_CONTINENT_DEV_FOCUS,
  FLAT_ISLAND_Y,
  SUNLIGHT_LANDMARKS,
  SUNLIGHT_BENCHES,
} from "./world/sunlightTerrainV2.js";
import {
  CENTRAL_CONTINENT_V2_ENABLED,
  CONTINENT_BOUNDS,
  CONTINENT_PLAYER_SPAWN,
  CONTINENT_CAMERA_PRESETS,
} from "./data/centralContinentLayout.js";
import {
  sampleContinentCoastSignedDist,
  sampleContinentCoastGradient,
  sampleContinentHeight,
  sampleContinentStreamAt,
} from "./continent/continentTerrain.js";
import { resolveTerrainProvider, resolveUnifiedVesselCollision } from "./systems/spatialRuntime.js";
import { updateSunlightV2Props } from "./world/sunlightBuildingsV2.js";
import { updateZeldaGrassSea } from "./zeldaGame/zeldaGrassSea.js";
import { rollFish } from "./fish/spawning.js";
import { CONFIG } from "./data/config.js";
import { LOCATION_BY_ID } from "./data/locationData.js";
import {
  VESSEL_STAGES,
  VOYAGE_ZONES,
  SAFE_ZONES,
  CREW_SKILL_BY_ID,
  CORAL_SEA_LIMIT,
  STORM_SEA_LIMIT,
  getCustomIslandEngineering,
  FIRST_SEA_LIMIT,
  HARBOR_RAID_DELAY,
  HARBOR_RAID_FISH,
  INTRO_VESSEL_SPAWN,
  ISLAND_REEF,
  getSeaWaveScale,
  getAttractedFishCount,
  rollReefMaterials,
  REEF_STONE_LIMIT,
  getCrewTeamBonuses,
  setCustomSafeZones,
  getAllSafeZones,
  getVoyageZone,
  getAmbientDayFactor,
  getVesselWaveExcess,
  getSafeZoneAt,
  getDockAt,
  getDockPoint,
} from "./data/vesselData.js";
import { S, events, machine, Phase, isGameplayPhase } from "./state/gameState.js";
import { loadGame, saveGame, setVesselSavePosition, resetSave, getSaveRuntime } from "./state/saveLoad.js";
import { audio } from "./audio/audioManager.js";
import { createCore } from "./core/scene.js";
import { GameClock } from "./core/time.js";
import { CameraRig } from "./core/cameraRig.js";
import { WaterSurface, sampleWaveHeight, sampleWaveField, createWaveFieldSampler } from "./world/water.js";
import { recordSeaRoutePoint, endActiveSeaRoute } from "./systems/seaRoutes.js";
import {
  SURF_CONFIG,
  SurfPhase,
  createSurfState,
  createSurfJump,
  isInSurfPracticeZone,
  getEffectiveSurfWaveScale,
  classifyWaveAlignment,
  calculateWaveAcceleration,
  sampleLocalCrest,
  getLaunchParameters,
  stepSurfAirborne,
  evaluateLandingWindow,
  updateLandingRing,
  handleAirborneJumpPress,
  updateSurfRotation,
  settleSurfContact,
  getSurfCallout,
  canStartStationaryStack,
  getStationaryStackLaunchVelocity,
  computeStationaryStackBurstSpeed,
  tryTriggerStationaryBurst,
  sweepObstacleCollision,
  applySurfRockDamage,
  enterSurfCapsized,
} from "./systems/surfPhysics.js";
import { SkySystem } from "./world/sky.js";
import { ShorelineMaskManager } from "./world/shorelineMask.js";
import { buildingColliders } from "./systems/buildingColliderRegistry.js";
import { VesselManager } from "./world/vesselBuilder.js";
import { OceanLifeManager } from "./world/oceanFish.js";
import { NpcTrafficManager } from "./world/npcTraffic.js";
import { DragonBossManager, crossesDragonGate, DRAGON_WORLD_POS, DRAGON_VOYAGE_LABEL, DRAGON_ARENA_RADIUS, DRAGON_ARENA_WAVE_SCALE, DRAGON_ARENA_WATER, DRAGON_ARENA_SPAWN, DRAGON_ESCAPE_DURATION } from "./world/dragonBoss.js";
import { Effects } from "./world/effects.js";
import { PlayerController } from "./player/playerController.js";
import { CastingSystem } from "./gameplay/casting.js";
import { findIslandLanding, getIslandWalk, moveUnmooredVessel } from "./gameplay/shoreTravel.js";
import { Bobber } from "./gameplay/bobber.js";
import { BiteSystem } from "./gameplay/biteSystem.js";
import { ReelFight } from "./gameplay/reelMinigame.js";
import * as economy from "./economy/economy.js";
import { HUD } from "./ui/hud.js";
import { Screens } from "./ui/screens.js";
import { ShopUI } from "./ui/shop.js";
import { JournalUI, MILESTONES } from "./ui/journal.js";
import { MapUI } from "./ui/map.js";
import { AdventureUI, questText, recordContractMine, tagContractCatch } from "./ui/adventure.js";
import { ReefShadows } from "./world/reefShadows.js";
import { VesselUI } from "./ui/vesselUI.js";
import { CrewUI } from "./ui/crewUI.js";
import { CatchCard } from "./ui/catchCard.js";
import { MobileControls } from "./ui/mobileControls.js";
import { GEAR } from "./data/gearData.js";
import { lerp, clamp, randRange, projectToScreen } from "./utils/utils.js";

// ---------------------------------------------------------------------------
// boot
// ---------------------------------------------------------------------------

loadGame();

const container = document.getElementById("canvas-wrap");
const core = createCore(container);
const { renderer, scene, camera } = core;

const gclock = new GameClock(S.world.hour);
const rig = new CameraRig(camera);
const water = new WaterSurface(scene, S.settings.quality);
const shorelineMask = new ShorelineMaskManager(256, 2400);
const underwater = new UnderwaterWorld(scene, shorelineMask, { quality: "high" });
const diveO2HudEl = document.getElementById("dive-oxygen-hud");
const diveO2FillEl = document.getElementById("dive-o2-fill");
const diveO2LabelEl = document.getElementById("dive-o2-label");
const diveDepthLabelEl = document.getElementById("dive-depth-label");
if (typeof window !== 'undefined') window.__OCEAN_DEBUG_MODE__ = (m) => water.setDebugMode(m);
const sky = new SkySystem(scene, renderer, core.sunLight, core.hemiLight, core.ambient, water);
const vessel = new VesselManager(scene);
const oceanMap = new THREE.Group();
scene.add(oceanMap);
const oceanLife = new OceanLifeManager(oceanMap);
const effects = new Effects(scene, water);
const npcTraffic = new NpcTrafficManager(oceanMap, oceanLife, effects);
const dragonBoss = new DragonBossManager(scene, effects);
const openingCampaign = new OpeningCampaign(scene);
const seaMonsterWorld = new SeaMonsterWorld(scene);
const residentWorld = new ResidentWorldManager(scene);
const residentBoard = new ResidentBoardUI();
const miningModal = new MiningAndFarmModal();
const teahouseModal = new TeahouseModal();
const perfMonitor = new PerformanceMonitor();
const speedLines = new SpeedLinesOverlay();
const worldRuntime = new WorldRuntime();
worldRuntime.bindSaveState(S);
ensureCreationKnowledgeState(S);
const creationRenderer = new CreationRenderer(scene, worldRuntime.assets);
const proceduralTerrain = new ProceduralTerrainRenderer(scene, worldRuntime);
if (CENTRAL_CONTINENT_DEV_FOCUS && proceduralTerrain.group) {
  proceduralTerrain.group.visible = false;
}
residentBoard.setWorldRuntime(worldRuntime);
const player = new PlayerController(vessel.tiltPivot);
const initialAppearance = ensurePlayerAppearanceState(S);
player.setCustomSkin(resolveAppearanceToSkin(initialAppearance, S.profile?.skinIndex ?? 0));
const coiledGuardianMesh = buildCoiledGuardianMesh(worldRuntime.assets, "ISLAND_GUARDIAN_001");
scene.add(coiledGuardianMesh);
const characterCustomUI = new CharacterCustomizationUI({
  getState: () => S,
  onPreviewSkin: (skin) => player.setCustomSkin(skin),
  onConfirmSkin: (skin) => {
    player.setCustomSkin(skin);
    hud.toast("✨ 角色装扮已保存！", "gold");
  },
  onSave: () => saveGame(),
});
creationRenderer.syncFromWorld(worldRuntime.state.entities.creations);
function computeCreationPlacement() {
  player.getWorldPos(playerWorldPos);
  const yaw = Number.isFinite(player.facingYaw) ? player.facingYaw : 0;
  const dist = 2.2;
  // playerController.js: facingYaw = 0 faces -Z (forward vector = [sin(yaw), -cos(yaw)])
  return {
    x: Number((playerWorldPos.x + Math.sin(yaw) * dist).toFixed(2)),
    y: Number((onIsland ? playerWorldPos.y : 2.8).toFixed(2)),
    z: Number((playerWorldPos.z - Math.cos(yaw) * dist).toFixed(2)),
    yaw,
  };
}

let _previewNormalBackup = null;
function enterFullContentPreviewSession() {
  if (!S.isPreviewMode) {
    _previewNormalBackup = JSON.parse(JSON.stringify(S));
  }
  const prev = createIsolatedFullContentPreviewState();
  Object.keys(S).forEach((k) => { delete S[k]; });
  Object.assign(S, prev);
  events.emit("inventory");
  events.emit("gear");
  events.emit("materials");
  hud.toast("🧪 已进入隔离全内容体验模式（含26字母鱼+全英语知识+全装备，不污染普通存档）", "gold");
  return { ok: true, mode: "FULL_CONTENT_PREVIEW", fishCount: S.inventory.length };
}
function exitFullContentPreviewSession() {
  if (!S.isPreviewMode || !_previewNormalBackup) return { ok: false, reason: "NOT_IN_PREVIEW" };
  Object.keys(S).forEach((k) => { delete S[k]; });
  Object.assign(S, _previewNormalBackup);
  _previewNormalBackup = null;
  events.emit("inventory");
  events.emit("gear");
  events.emit("materials");
  hud.toast("↩️ 已退出体验模式并恢复原普通存档", "info");
  return { ok: true };
}

const creationUI = new CreationUI({
  getContext: () => ({
    playerKnowledge: ensureCreationKnowledgeState(S),
    worldRuntime,
    islandId: activeIslandZone?.id || "harbor_0",
    // CORE-COMPLETION-02 (APPROVED): Formal FISH_CREATION_ECONOMY_V1 (3 physical fish per entity)
    costPolicy: DEFAULT_CREATION_COST_POLICY,
    onHiddenCommand: (raw) => {
      const trimmed = String(raw || "").trim();
      const cmd = trimmed.toLowerCase();
      if (cmd === "#preview") {
        const r = enterFullContentPreviewSession();
        return { ok: true, message: `✅ 指令成功：已进入隔离全内容预览模式（${r.fishCount ?? 26} 条字母鱼 + 全词库）` };
      }
      if (cmd === "#preview-exit") {
        const r = exitFullContentPreviewSession();
        return r.ok
          ? { ok: true, message: "✅ 指令成功：已退出预览模式并恢复原普通存档" }
          : { ok: false, message: "⚠️ 当前不在 #preview 预览模式中" };
      }
      if (trimmed.startsWith("#")) {
        const res = runDeveloperCheatCommand(trimmed);
        if (res.ok && res.type === "GRANT_EXISTING_BOSS_GOLD") {
          hud.toast("💰 指令成功：已发放测试金币 +100,000！", "gold");
          return { ok: true, message: "✅ 指令成功 (#boss)：已发放测试金币 +100,000！" };
        }
        if (res.ok && res.type === "DEV_UNLOCK_ALL_COLLECTIONS") {
          return { ok: true, message: `✅ 指令成功 (#boss+evething)：已解锁全图鉴 ${res.totalRegisteredFish ?? 100} 种鱼与 ${(res.totalKnowledgeUnlocked ?? 0) + (res.totalExpressionsUnlocked ?? 0)} 项词库！` };
        }
        if (res.ok && res.type === "ENABLE_BOSS_FLY") {
          return {
            ok: true,
            message: res.enabled
              ? "✅ 指令成功 (#boss+fly)：出海后按一下【空格】即可飞天（300 m/s 免疫碰撞），方向键/WASD 移动，再按【空格】降落！"
              : "✅ 指令成功 (#boss+fly)：已关闭测试飞行模式。",
          };
        }
        hud.toast(`⚠️ 未知指令：${trimmed}`, "warn");
        return { ok: false, message: `⚠️ 未知或未生效指令：${trimmed}` };
      }
      return false;
    },
    inventoryAdapter: createPhysicalFishInventoryAdapter(S),
    getPlacement: () => computeCreationPlacement(),
  }),
  onPreviewChange: (planned) => creationRenderer.showPreview(planned),
  onConfirmCommit: (preview, selectedFishIndices = null) => {
    const requestedPlacement = computeCreationPlacement();
    const res = commitCreation(
      {
        commandId: `ui_${Date.now()}`,
        rawExpression: preview.normalizedExpression,
        islandId: activeIslandZone?.id || "harbor_0",
        expectedWorldRevision: preview.worldRevision,
        selectedFishIndices,
        requestedPlacement,
      },
      { getAuthenticatedActor: () => ({ id: "local_player" }) },
      {
        worldRuntime,
        playerKnowledge: ensureCreationKnowledgeState(S),
        costPolicy: DEFAULT_CREATION_COST_POLICY,
        inventoryAdapter: createPhysicalFishInventoryAdapter(S, { selectedIndices: selectedFishIndices }),
        equipmentAdapter: {
          hasRod: (gt) => {
            const idx = typeof gt?.gearIndex === "number" ? gt.gearIndex : 1;
            return Boolean(S.gear?.owned?.rods?.includes(idx));
          },
          grantRod: (gt) => {
            const idx = typeof gt?.gearIndex === "number" ? gt.gearIndex : 1;
            if (!S.gear.owned.rods.includes(idx)) S.gear.owned.rods.push(idx);
            S.gear.equipped.rods = idx;
            S.gear.craftedRods = S.gear.craftedRods || {};
            S.gear.craftedRods[idx] = { gearId: gt?.gearId || "crafted_english_rod", resellable: false, sellValue: 0, craftedAt: Date.now() };
            events.emit("gear");
            return { ok: true, gearId: gt?.gearId || "crafted_english_rod", gearIndex: idx, equipped: true, resellable: false };
          },
        },
      }
    );
    if (res.ok) {
      events.emit("inventory");
      creationRenderer.showPreview([]);
      creationRenderer.syncFromWorld(worldRuntime.state.entities.creations);
      saveGame();
      hud.toast(`✨ 英语造物成功：${res.result.canonicalExpression}`, "gold");
    } else {
      hud.toast(`提示：${res.reason}`, "warn");
    }
  },
});
let worldRuntimeAccum = 0;
let nearAutonomyTarget = null;
let _lastResidentCreationTickAt = 0;
let _voyageLastX = null;
let _voyageLastZ = null;
let autonomySimAccum = 0;
ensureManagementState(S);
catchUpWorldSimulation(S);
residentBoard.updateUnreadBadge();
document.getElementById("btn-resident-board")?.addEventListener("click", () => {
  audio.play("click");
  residentBoard.toggle();
});
document.getElementById("mob-btn-board")?.addEventListener("click", () => {
  audio.play("click");
  residentBoard.toggle();
});
if (typeof window !== "undefined") {
  window.__AUTONOMY_V1__ = {
    getState: () => S.autonomy,
    getMines: () => S.mines,
    getFishFarms: () => S.fishFarms,
    openBoard: (tab) => residentBoard.open(tab),
    openMine: (id) => miningModal.openMine(id),
    openFishFarm: () => miningModal.openFishFarm("harbor_0"),
  };
}
let nearSeaMonster = null;
const sunlightV2Validation = validateIslandConfig(SUNLIGHT_ISLAND_V2_CONFIG);
if (typeof window !== "undefined") {
  window.__WORD_BOSS_V1__ = {
    startById: (id) => { const e = seaMonsterWorld.entries.find((x) => x.spec.id === id); return e ? wordBossUI.start(e.spec) : false; },
    getRecords: () => S.seaMonsterRecords,
  };
  window.__CHART_V1__ = {
    getLighthouses: () => ensureChartState(S),
    isChartRevealed: (x, z) => isChartRevealed(x, z, ensureChartState(S)),
    registerLighthouse: (def) => { const r = registerLighthouse(S, def); mapUI.draw(); return r; },
    setLighthouseActive: (id, active) => { const ok = setLighthouseActive(S, id, active); mapUI.draw(); return ok; },
  };
  window.__ISLAND_V2_ARCH__ = {
    config: SUNLIGHT_ISLAND_V2_CONFIG,
    validation: sunlightV2Validation,
    colliders: compileIslandColliders(SUNLIGHT_ISLAND_V2_CONFIG),
    sampleHeight: (lx, lz) => sampleConfigTerrainHeight(SUNLIGHT_ISLAND_V2_CONFIG, lx, lz),
    getRenderStats: () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      camOccluded: Boolean(rig.lastOccluded),
    }),
    getSceneProfile: () => {
      const items = [];
      let totalVisibleTris = 0;
      let totalVisibleCalls = 0;
      const walk = (o, vis, path) => {
        const v = vis && o.visible;
        if (!v) return;
        const label = o.name || o.userData?._continentAssetId || o.type;
        const nextPath = path ? `${path}/${label}` : label;
        if (o.isInstancedMesh || o.isMesh) {
          const g = o.geometry;
          const baseT = g?.index ? g.index.count / 3 : (g?.attributes?.position ? g.attributes.position.count / 3 : 0);
          const cnt = o.isInstancedMesh ? o.count : 1;
          const tris = Math.round(baseT * cnt);
          totalVisibleTris += tris;
          totalVisibleCalls++;
          items.push({ path: nextPath.slice(-72), type: o.isInstancedMesh ? `Inst(${cnt})` : "Mesh", tris, castShadow: o.castShadow, frustumCulled: o.frustumCulled });
        }
        for (let i = 0; i < o.children.length; i++) walk(o.children[i], v, nextPath);
      };
      walk(scene, true, "");
      items.sort((a, b) => b.tris - a.tris);
      // Group by parent prefix for clean summary
      const byGroup = {};
      for (const it of items) {
        const parts = it.path.split("/");
        const key = parts.slice(0, Math.min(3, parts.length)).join("/");
        if (!byGroup[key]) byGroup[key] = { calls: 0, tris: 0 };
        byGroup[key].calls++;
        byGroup[key].tris += it.tris;
      }
      const topByGroup = Object.entries(byGroup).sort((a, b) => b[1].tris - a[1].tris).slice(0, 15);
      return {
        pixelRatio: renderer.getPixelRatio(),
        shadowEnabled: renderer.shadowMap.enabled,
        postEnabled: Boolean(core.cinemaPost?.enabled),
        autoReset: renderer.info.autoReset,
        renderInfo: { ...renderer.info.render },
        totalVisibleCalls,
        totalVisibleTris,
        topByGroup,
        topMeshes: items.slice(0, 20),
      };
    },
    getPlayerGroundDebug: () => {
      const lx = player.position.x;
      const lz = player.position.z + 54;
      const g = sampleSunlightTerrainHeight(lx, lz, player.position.y);
      return { playerY: +player.position.y.toFixed(3), groundY: +g.y.toFixed(3), errY: +(player.position.y - g.y).toFixed(3), surfaceId: g.surfaceId, surfaceType: g.surfaceType, valid: g.valid };
    },
    cams: {
      CAM01: { label: "码头默认出生视角", pos: [0, 5.2, -1.5], target: [-2, 4.2, -46] },
      CAM02: { label: "海上远距离驶向阳光岛", pos: [24, 15, 38], target: [-2, 5.2, -54] },
      CAM03: { label: "全岛45度俯瞰透视", pos: [48, 42, 16], target: [-2, 4.2, -56] },
      CAM04: { label: "全岛垂直俯视布局", pos: [0, 108, -54], target: [0, 3.0, -56] },
      CAM05: { label: "喷泉广场与半山茶馆视角", pos: [6, 5.8, -26], target: [-6, 4.6, -48] },
      CAM06: { label: "半山茶馆与风车海角近景", pos: [-4, 7.6, -34], target: [-18, 5.6, -49] },
      CAM07: { label: "双峰灯塔与观景亭崖脊", pos: [24, 16.5, -42], target: [-4, 8.8, -74] },
      CAM08: { label: "临海渔具工坊与东湾沙滩", pos: [26, 6.4, -18], target: [14, 3.6, -38] },
      ...CONTINENT_CAMERA_PRESETS,
    },
    getContinentDebug: () => ({
      hub: oceanLife.continentHub?.getDebugSummary?.() || null,
      hdriLoaded: Boolean(scene.userData.hdriLoaded),
      hdriSource: scene.userData.hdriSource || "procedural",
      playerPos: { x: +player.position.x.toFixed(2), y: +player.position.y.toFixed(2), z: +player.position.z.toFixed(2) },
      playerYaw: +charLookYaw.toFixed(3),
      cameraPos: { x: +camera.position.x.toFixed(2), y: +camera.position.y.toFixed(2), z: +camera.position.z.toFixed(2) },
    }),
    _overrideCam: null,
    setCam(idOrNull) {
      if (typeof location === "undefined" || !/^(localhost|127\.0\.0\.1|::1)$/.test(location.hostname)) return false;
      this._overrideCam = idOrNull ? (this.cams[idOrNull] || null) : null;
      return Boolean(this._overrideCam);
    },
  };
  if (typeof location !== "undefined" && /^(localhost|127\.0\.0\.1|::1)$/.test(location.hostname)) {
    const qaCamId = new URLSearchParams(window.location.search).get("qaCam");
    if (qaCamId && window.__ISLAND_V2_ARCH__.cams[qaCamId]) {
      window.__ISLAND_V2_ARCH__._overrideCam = window.__ISLAND_V2_ARCH__.cams[qaCamId];
    }
  }
}
const casting = new CastingSystem(scene);
const bobber = new Bobber(scene, effects);
let castReef = null;
let castLetterIndex = 0;
let castDepthLayer = "upper";
let _castPressAt = 0;
function resolveCastDepthLayer(ratio) {
  const r = Math.max(0, Math.min(1, Number(ratio) || 0));
  if (r < 0.34) return { id: "upper", label: "上层", color: "linear-gradient(90deg, #34d399, #38bdf8)" };
  if (r < 0.68) return { id: "mid", label: "中层", color: "linear-gradient(90deg, #38bdf8, #3b82f6)" };
  return { id: "deep", label: "下层", color: "linear-gradient(90deg, #6366f1, #a855f7)" };
}
const fleetFishing = new FleetFishingManager();
const zoneCombo = new ZoneComboTracker();

function currentFishingSiteId() {
  if (castReef?.id) return castReef.id;
  if (activeIslandZone?.id) return activeIslandZone.id;
  const rock = oceanLife?.getNearFishingRock?.(S.vessel.x, S.vessel.z, S.vessel.stage);
  if (rock?.id) return rock.id;
  return "open_sea";
}

function startCrewOnlyFishingRound() {
  if (paused || vessel.capsized || !isGameplayPhase(machine.current)) return false;
  if (!onIsland && !S.vessel.moored) {
    hud.showMoorTip("先停船靠岸/下锚，再安排船员下竿捕鱼！");
    return false;
  }
  const res = fleetFishing.startRound({
    vesselStage: S.vessel.stage,
    fishingSiteId: currentFishingSiteId(),
    seaId: currentLoc().id,
    crew: S.crew || [],
    playerParticipating: false,
  });
  if (!res.ok) {
    hud.showMoorTip(res.reason === "round_active" ? "当前已有捕鱼轮次正在进行中！" : "暂无可参与捕鱼的船员！");
    return false;
  }
  hud.toast(`🎣 船员团队已下竿（${res.round.crewParticipants.length} 竿协同 · ${Math.round((res.round.endsAt - res.round.startedAt) / 1000)}秒结算）`, "gold");
  return true;
}
const bite = new BiteSystem(
  () => ({
    location: castReef?.location ?? (onIsland ? LOCATION_BY_ID[activeIslandZone?.locId] : null) ?? currentLoc(),
    seaTier: castReef?.tier ?? getVoyageZone(S.vessel.distance).maxFishSizeTier,
    reef: castReef,
    letterIndex: castLetterIndex,
    depthLayer: castDepthLayer,
    comboStreak: zoneCombo.streak,
    schoolBonus: findNearestActiveSchool(S, S.vessel.x, S.vessel.z) ? 1 : 0,
    schoolSpeciesPool: findNearestActiveSchool(S, S.vessel.x, S.vessel.z)?.speciesPool ?? null,
    wantedSpecies: CONSTRUCTION_SITES.map(site => site.jobs[S.adventure.jobs[site.id]?.active])
      .find(job => job?.reefId === castReef?.id)?.speciesId ??
      (adventure.waypoint?.id === castReef?.id ? adventure.waypoint?.planFish : null),
    hours: gclock.hours,
    weather: S.world.weather,
    bait: economy.getStats().bait,
  }),
  bobber
);
const fight = new ReelFight(scene, effects, audio);

const hud = new HUD();
let activeAuthority = new LocalAuthority({ playerId: "local_player", worldRuntime, allowDevCommands: true });
const coopLobby = new CoopLobbyModal({
  worldRuntime,
  getActiveAuthority: () => activeAuthority,
  setActiveAuthority: (nextAuth) => { activeAuthority = nextAuth; },
  hud,
  getPlayerPos: () => ({ x: player.position.x, y: player.position.y, z: player.position.z }),
});
document.getElementById("pause-coop")?.addEventListener("click", () => {
  coopLobby.open();
});
const illuminationModal = new IlluminationModal({
  getState: () => S,
  worldRuntime,
  getIslandId: () => activeIslandZone?.id || "harbor_0",
  hud,
  onInventoryChanged: () => events.emit("inventory"),
  onSave: () => saveGame(),
});
const magicBookModal = new MagicBookModal({
  onOpenCreation: () => creationUI.open(),
  onOpenIllumination: () => illuminationModal.open(),
  onOpenJournal: () => machine.set(Phase.JOURNAL),
  onOpenBag: () => machine.set(Phase.BAG),
  onOpenMap: () => machine.set(Phase.MAP),
  onOpenCustomize: () => characterCustomUI.open(),
  onClose: () => { if (player.isHoldingBook) player.setHoldingBook(false); },
});
const friendStealModal = new FriendStealModal({
  getState: () => S,
  worldRuntime,
  hud,
  onInventoryChanged: () => events.emit("inventory"),
  onSave: () => saveGame(),
});
document.getElementById("pause-illumination")?.addEventListener("click", () => {
  illuminationModal.open();
});
document.getElementById("coop-friend-steal-btn")?.addEventListener("click", () => {
  coopLobby.close();
  friendStealModal.open();
});
// GAMEPLAY_03 (GP-GAP-003): Single unified fishing engine — sea monsters reuse Phase.REELING + ReelFight (no duplicate WordBossChallengeUI!)
const wordBossUI = {
  get active() { return Boolean(machine.is(Phase.REELING) && fight.fish?.isSeaMonster); },
  get activeBossId() { return (machine.is(Phase.REELING) && fight.fish?.isSeaMonster) ? (fight.fish.monsterId || fight.fish.creatureId) : null; },
  start(spec) {
    if (!spec || !spec.id) return false;
    const anchorPos = seaMonsterWorld.getVisualAnchorPos(spec.id, new THREE.Vector3());
    const monsterFish = createSeaMonsterFishProfile(spec, { anchorPos });
    if (!monsterFish) return false;
    if (anchorPos) lastBobberPos.copy(anchorPos);
    audio.init();
    hud.toast(`🌊 海怪【${spec.name}】咬钩！使用统一收线系统迎战！`, "gold");
    machine.set(Phase.REELING, { fish: monsterFish });
    return true;
  },
  cancel() {
    if (machine.is(Phase.REELING) && fight.fish?.isSeaMonster) {
      settleSeaMonsterFishingFailure(fight.fish, "CANCELLED", { seaMonsterWorld });
      fight.end();
      machine.set(Phase.IDLE);
      return true;
    }
    return false;
  },
  triggerStop() { return false; },
  update() {},
};
const catchCard = new CatchCard();
const mobileControls = new MobileControls({
  container,
  onMove: (nx, ny) => {
    player.keys.w = ny < -0.22;
    player.keys.s = ny > 0.35;
    player.keys.a = nx < -0.28;
    player.keys.d = nx > 0.28;
  },
  onLook: (dx) => {
    if (paused || vessel.capsized || !isGameplayPhase(machine.current)) return;
    if (isSailing && machine.is(Phase.IDLE)) {
      S.vessel.heading += dx * 0.0068;
    } else if (!isSailing && (machine.is(Phase.IDLE) || machine.is(Phase.CHARGING))) {
      charLookYaw += dx * 0.0075;
    }
  },
  onOrbit: (dx, dy) => {
    if (paused || vessel.capsized || !isGameplayPhase(machine.current)) return;
    const turnWidth = clamp(container.clientWidth * 0.72, 220, 620);
    camOrbitYaw = wrapOrbitYaw(camOrbitYaw + dx * (2 * Math.PI / turnWidth));
    camOrbitPitch = clamp(camOrbitPitch + dy * 0.0055, -0.22, 0.44);
  },
  onFishDown: () => {
    if (paused || catchCard.active) return;
    audio.init();
    if (machine.is(Phase.WAITING, Phase.FLYING)) {
      cancelFishing();
      return;
    }
    if (isSailing && machine.is(Phase.IDLE)) {
      boostSailing();
      return;
    }
    eHeld = true;
    inputHeld = true;
    waitingHoldT = 0;
    pressDown("e");
  },
  onFishUp: () => {
    if (!eHeld) return;
    eHeld = false;
    inputHeld = false;
    waitingHoldT = 0;
    pressUp();
  },
  onSail: () => toggleSail(),
  onBag: () => toggleScreen(Phase.BAG),
  onRecruit: () => openNearbyRecruit(),
  onJump: () => jumpPlayer({ isNewPress: true, repeat: false }),
  onCancelFishing: () => cancelFishing(),
  onMine: () => mineSeaRockStone(),
  onDiveHold: (down) => { mobDiveDown = Boolean(down); },
  onAscendHold: (down) => { mobDiveUp = Boolean(down); },
});
const shopUI = new ShopUI(() => machine.set(Phase.IDLE), () => nearPort("shop"));
const journalUI = new JournalUI(() => machine.set(Phase.IDLE));

// --- All-Species Fish Knowledge Codex V1 Tracker HUD & Debug API ---
const knowledgeTrackerEl = document.getElementById("knowledge-tracker-hud");
function renderKnowledgeTracker() {
  if (!knowledgeTrackerEl) return;
  const info = getTrackedKnowledgeInfo(S);
  if (!info || !isGameplayPhase(machine.current)) {
    knowledgeTrackerEl.classList.add("hidden");
    return;
  }
  knowledgeTrackerEl.classList.remove("hidden");
  knowledgeTrackerEl.innerHTML = `
    <div class="kf-tr-body">
      <div class="kf-tr-top">📌 ${info.speciesName}${info.isComplete ? " ✓" : ""}</div>
      <div class="kf-tr-word">【${info.meaningZh}】${info.masked}</div>
      <div class="kf-tr-loc">栖息：${info.habitatHint}</div>
    </div>
    <button type="button" class="kf-tr-close" title="取消追踪" aria-label="取消追踪">×</button>
  `;
  knowledgeTrackerEl.onclick = (e) => {
    if (e.target.closest(".kf-tr-close")) {
      setTrackedKnowledgeWord(S, null, null);
      saveGame();
      renderKnowledgeTracker();
      return;
    }
    machine.set(Phase.JOURNAL);
    journalUI.open({ speciesId: info.speciesId });
  };
}
events.on("knowledge:discovered", () => renderKnowledgeTracker());
events.on("knowledge:track", () => renderKnowledgeTracker());
events.on("phase", () => renderKnowledgeTracker());
if (typeof window !== "undefined") {
  window.__FISH_KNOWLEDGE_V1__ = {
    getSummary: () => getGlobalKnowledgeSummary(S),
    getSpecies: (speciesId) => getSpeciesKnowledgeProgress(S, speciesId),
    openSpecies: (speciesId, opts = {}) => {
      machine.set(Phase.JOURNAL);
      journalUI.open({ speciesId, ...opts });
    },
    trackWord: (speciesId, wordId) => {
      setTrackedKnowledgeWord(S, speciesId, wordId);
      saveGame();
      renderKnowledgeTracker();
    },
    getTracked: () => getTrackedKnowledgeInfo(S),
  };
}

const vesselUI = new VesselUI(
  () => machine.set(Phase.IDLE),
  (newStage) => {
    rebuildVessel(newStage);
    player.celebrate();
  }
);
const crewUI = new CrewUI(
  () => machine.set(Phase.IDLE),
  () => {
    vessel.syncCrewVisuals(S.crew || []);
  },
  oceanLife
);
const adventure = new AdventureUI(() => ({
  ready: machine.is(Phase.IDLE) && !paused && !harborDialogue.open && !vessel.capsized && !dragonBoss.arenaReturn && !swimming && !crossing,
  onIsland,
  island: activeIslandZone,
  position: onIsland ? player.position : S.vessel,
  tavern: oceanLife.tavern,
  moored: S.vessel.moored,
}), () => {
  inputHeld = eHeld = false;
  for (const key of Object.keys(player.keys)) player.keys[key] = false;
});
const reefShadows = new ReefShadows(scene);
const duel = new FishingDuel(() => ({
  ready: onIsland && machine.is(Phase.IDLE) && !paused && !harborDialogue.open && !adventure.open,
  island: onIsland ? activeIslandZone : null,
  npc: nearIslandNpc?.recruit ? nearIslandNpc : null,
}), () => {
  inputHeld = eHeld = false;
  for (const key of Object.keys(player.keys)) player.keys[key] = false;
});
const duelStage = new DuelStage(scene);
const portFauna = new PortFauna(scene);
const beachTreasure = new BeachTreasureSystem(scene, () => {
  inputHeld = eHeld = false;
  for (const key of Object.keys(player.keys)) player.keys[key] = false;
});
const beachDigBtn = document.getElementById("beach-dig");
beachDigBtn?.addEventListener("click", () => { if (onIsland && activeIslandZone) beachTreasure.tryDig(activeIslandZone); });
const harborBoard = new HarborBoard(point => { adventure.waypoint = point; });
const courseFacing = new THREE.Vector3();
const portPosition = new THREE.Vector3();
let seatedDuel = null;

function localDuel() {
  const round = duel.stageRound;
  return onIsland && round?.islandId === activeIslandZone?.id ? round : null;
}

function isInsideOrNearDoorway(group, halfW, halfD, doorZ, maxDoorDist = 3.2) {
  if (!group) return false;
  group.updateMatrixWorld?.(true);
  const local = group.worldToLocal(portPosition.set(player.position.x, player.position.y, player.position.z));
  const inside = Math.abs(local.x) <= halfW && Math.abs(local.z) <= halfD;
  const doorDist = Math.hypot(local.x, local.z - doorZ);
  return inside || doorDist <= maxDoorDist;
}

function nearPort(type) {
  if (!onIsland || !activeIslandZone) return false;
  if (activeIslandZone.id === "harbor_0") {
    if (type === "shop") {
      const wsRoom = oceanLife.harborInteriors?.find((r) => r.id === "workshop");
      if (wsRoom?.group) {
        return window.__lastInsideBuildingId === "workshop" ||
          isInsideOrNearDoorway(wsRoom.group, wsRoom.halfW ?? 4.9, wsRoom.halfD ?? 3.9, 4.1, 3.2);
      }
    }
    if (type === "tavern") {
      const tvRoom = oceanLife.harborInteriors?.find((r) => r.id === "tavern");
      if (tvRoom?.group) {
        return window.__lastInsideBuildingId === "tavern" ||
          isInsideOrNearDoorway(tvRoom.group, tvRoom.halfW ?? 4.98, tvRoom.halfD ?? 3.88, 4.2, 3.2);
      }
    }
  }
  const node = oceanLife.getPortNode(activeIslandZone.id, type);
  if (!node) return false;
  node.getWorldPosition(portPosition);
  const maxDist = type === "board" ? 2.6 : 3.2;
  return Math.hypot(portPosition.x - player.position.x, portPosition.z - player.position.z) <= maxDist;
}

let creationOverheadBubble = null;
const CREATION_EMOJI = {
  apple: "🍎", banana: "🍌", cake: "🍰", cat: "🐱", dog: "🐶", fish: "🐟",
  house: "🏠", tree: "🌳", flower: "🌸", sunflower: "🌻", table: "🪑", chair: "🪑",
  boat: "⛵", surfboard: "🏄", lighthouse: "🗼", bridge: "🌉", rock: "🪨",
  ball: "⚽", hat: "👒", cloud: "☁️", garden: "🌿", pond: "🪷", rod: "🎣", fishing_rod: "🎣",
};
function formatCreationPromptLabel(ent) {
  if (!ent) return "✨ 造物";
  const mid = String(ent.modelId || "").toLowerCase();
  const icon = CREATION_EMOJI[mid] || "✨";
  const name = ent.canonicalExpression || mid.toUpperCase() || "OBJECT";
  return `${icon} ${name}`;
}
function findNearestPlacedCreation(px, pz, maxDist = 2.6, islandId = null, preferInteractive = false) {
  const creations = worldRuntime.state.entities.creations || {};
  let best = null;
  let bestD = maxDist;
  let bestInteractive = null;
  let bestInteractiveD = maxDist;
  for (const c of Object.values(creations)) {
    if (!c || !c.modelId) continue;
    const cState = c.custody?.custodyState || c.custody?.state || "PLACED";
    if (cState === "HELD_BY_RESIDENT" || cState === "CONSUMED") continue;
    if (islandId && c.islandId && c.islandId !== islandId) continue;
    const d = Math.hypot((c.position?.x || 0) - px, (c.position?.z || 0) - pz);
    if (d <= bestD) {
      bestD = d;
      best = { entity: c, dist: d };
    }
    if (preferInteractive) {
      const behs = Array.isArray(c.behaviors) && c.behaviors.length ? c.behaviors : (c.behavior?.moduleId ? [c.behavior] : []);
      if (behs.some((b) => b.mode === "INTERACTION") && d <= bestInteractiveD) {
        bestInteractiveD = d;
        bestInteractive = { entity: c, dist: d };
      }
    }
  }
  return (preferInteractive && bestInteractive) ? bestInteractive : best;
}

function enterPort(type) {
  if (!machine.is(Phase.IDLE, Phase.BAG) || paused || harborDialogue.open || duel.open || adventure.open || harborBoard.open || !nearPort(type)) return false;
  if (type === "board") {
    if (document.pointerLockElement) document.exitPointerLock?.();
    inputHeld = eHeld = false;
    for (const key of Object.keys(player.keys)) player.keys[key] = false;
    if (machine.is(Phase.BAG)) machine.set(Phase.IDLE);
    harborBoard.show(activeIslandZone);
  } else {
    if (type === "shop") {
      grantTemporaryBaseWordsFromNpc(S);
      grantTemporaryDeepSeaExpressionsFromNpc(S);
      const rodGift = grantWorkshopRodKnowledge(S);
      if (rodGift.ok && !rodGift.alreadyUnlocked) {
        audio.play("buy");
        hud.toast("🪄 店主传授了永久英语知识【ROD】！按 C 打开造物台输入 FISH + ROD 试试吧！", "gold");
        saveGame();
      } else if (rodGift.reason === "NEED_FISH_KNOWLEDGE_FIRST") {
        const nowMs = Date.now();
        if (nowMs - (window.__lastWorkshopRodHintAt || 0) > 1500) {
          window.__lastWorkshopRodHintAt = nowMs;
          hud.toast("🎣 工坊店主：先去码头用初始鱼竿钓起 1 条鱼学会【FISH】，再来找我免费学【ROD】造英语鱼竿吧！", "info");
        }
      }
    }
    machine.set(type === "shop" ? Phase.SHOP : Phase.VESSEL, { tab: "sell" });
  }
  return true;
}

function islandOrigin(island) {
  if (!island) return null;
  const spot = duelPosition(island);
  return { id: "dock:" + island.id, name: island.name + "码头", x: spot.x, z: spot.z + 8, kind: "port" };
}

function reportNpcCatch(name, reef, island) {
  const origin = reef ?? islandOrigin(island);
  const location = reef?.location ?? LOCATION_BY_ID[island?.locId];
  if (!origin || !location) return;
  const fish = rollFish({ location, reef, zone: "shallow", hours: gclock.hours, weather: S.world.weather, bait: GEAR.baits[0] });
  recordFishingReport(origin, fish, name);
}

function teleportToSafeIsland(sz, { allowDuringRescue = false } = {}) {
  if (!sz) return false;
  if (!allowDuringRescue && (vessel.capsized || surfState.rescueRequired || S.surfRescue?.pending)) {
    hud.toast("⚠️ 船只/冲浪板已翻覆，无法普通传送！请按 R 或点击「紧急救援」返回安全岛。", "warn");
    return false;
  }
  if (dragonBoss.arenaReturn || dragonBoss.finalMode !== "none" || localDuel() || wordBossUI.active) {
    hud.toast("⚠️ 挑战或 PK 进行中，暂时无法秒传安全岛！", "warn");
    return false;
  }
  bite.cancel();
  bobber.hide();
  if (fight.active) fight.end();
  isSailing = false;
  shipSpeed = 0;
  surfBonusSpeed = 0;
  swimming = false;
  crossing = null;
  surfAirborne = null;
  runawayBoard = null;
  vessel.capsized = false;
  capsizeBanner?.classList.add("hidden");
  if (S.vessel.hp <= 0) S.vessel.hp = economy.getVesselMaxHp(S.vessel.stage);
  const dock = getDockPoint(sz, S.vessel.stage);
  S.vessel.x = dock.x;
  S.vessel.z = dock.z;
  S.vessel.heading = dock.heading ?? 0;
  S.vessel.moored = true;
  S.vessel.distance = worldDistance({ x: S.vessel.x, z: S.vessel.z }, { x: 0, z: 0 });
  disembarkToIsland(sz, null, true);
  machine.set(Phase.IDLE);
  audio.init();
  audio.play("buy");
  const label = sz.word ? `${String(sz.word).toUpperCase()} 岛` : sz.name;
  hud.toast(`⚡ 已秒传至安全岛【${label}】！船只已安全停泊在码头。`, "gold");
  saveGame();
  return true;
}
if (typeof window !== "undefined") {
  window.__TELEPORT_SAFE_ISLAND__ = (id) => {
    const sz = getAllSafeZones().find((z) => z.id === id);
    return sz ? teleportToSafeIsland(sz) : false;
  };
}

const mapUI = new MapUI(() => machine.set(Phase.IDLE), () => {
  const avatar = onIsland || swimming ? S.world.avatar : null;
  const position = { x: avatar?.x ?? S.vessel.x, z: avatar?.z ?? S.vessel.z, heading: avatar?.yaw ?? S.vessel.heading };
  return {
    position, reefs: oceanLife.getMapReefs(position.x, position.z), landmarks: adventure.landmarks(),
    waypoint: adventure.waypoint, objective: adventureObjective(S), questText: questText(),
    worldSeed: worldRuntime.state.worldSeed,
    proceduralChunks: worldRuntime.chunks.loadedChunks,
    proceduralClaims: worldRuntime.state.entities.islands,
  };
}, point => { adventure.waypoint = point; }, isl => teleportToSafeIsland(isl));
const screens = new Screens({
  onPlay: () => {
    audio.init();
    machine.set(Phase.IDLE);
    if (!S.openingQuest?.crabRaidDone && (S.stats?.catches || 0) === 0 && (S.profile?.xp || 0) === 0) {
      openingCampaign.startCrabRaid(S, { audio, effects, hud });
    } else if (S.islandQuest.stage === "collect" && !S.islandQuest.introSeen) {
      S.islandQuest.introSeen = true;
      saveGame();
      openHarborDialogue("fish");
    }
  },
  onResume: () => setPaused(false),
  onQuitToMenu: () => {
    leaveDragonArena();
    saveGame();
    setPaused(false);
    machine.set(Phase.MENU);
    hud.toast("冒险进度已保存", "success");
  },
  onSelectSlot: (slotIdx) => {
    leaveDragonArena();
    if (!machine.is(Phase.MENU)) saveGame(); // save current slot first before switching (never persist empty menu state)
    loadGame(slotIdx);
    worldRuntime.bindSaveState(S);
    syncProceduralLighthousesToSave(worldRuntime, S);
    ensureCreationKnowledgeState(S);
    creationRenderer.syncFromWorld(worldRuntime.state.entities.creations);
    openingCampaign.clearCrabRaid(player.root);
    dragonBoss.stopFinalStage();
    hydrateCustomIslands();
scene.updateMatrixWorld(true);
buildingColliders.recompileBuilding();
syncSurfRescueFromSave();
    player.setSkinIndex(S.profile.skinIndex ?? 0);
    applySettings();
    travelTo(S.world.current, true);
    gclock.hours = S.world.hour;
    syncSurfRescueFromSave();
    hud.refreshAll();
    const hasProg = S.stats.catches > 0 || S.profile.money !== CONFIG.economy.startMoney || S.profile.level > 1;
    screens.showMenu(hasProg);
    hud.toast(`💾 已切换至存档槽 ${slotIdx + 1}`, "success");
  },
  onResetSave: () => {
    leaveDragonArena();
    resetSave();
    worldRuntime.bindSaveState(S);
    ensureCreationKnowledgeState(S);
    creationRenderer.syncFromWorld(worldRuntime.state.entities.creations);
    hydrateCustomIslands();
    openingCampaign.clearCrabRaid(player.root);
    dragonBoss.stopFinalStage();
    player.setSkinIndex(S.profile.skinIndex ?? 0);
    applySettings();
    travelTo(S.world.current, true);
    gclock.hours = S.world.hour;
    screens.showMenu(false);
    if (machine.current !== Phase.MENU) machine.set(Phase.MENU);
    hud.refreshAll();
    hud.toast("存档已重置，开启全新垂钓之旅", "warn");
  },
  onQualityChange: (q) => {
    core.setQuality(q);
    water.setQuality(q);
    saveGame();
  },
});

const currentLoc = () => LOCATION_BY_ID[S.world.current] ?? LOCATION_BY_ID.lake;

function applySettings() {
  audio.setVolume(S.settings.volume);
  audio.setMuted(S.settings.muted);
  core.setQuality(S.settings.quality);
  water.setQuality(S.settings.quality);
  underwater.setQuality(S.settings.quality);
}

let isSailing = false;
let onIsland = false;
let swimming = false;
const DIVE_MAX_OXYGEN = 40;
let diveDepth = 0;
let diveOxygen = DIVE_MAX_OXYGEN;
let diveAutoSurface = false;
let diveKeyDown = false;
let diveKeyUp = false;
let mobDiveDown = false;
let mobDiveUp = false;
let diveExhaleT = 0;

if (typeof window !== "undefined") {
  window.addEventListener("keydown", (e) => {
    if (isEditableInput(e.target)) return;
    if (e.code === "KeyG" && swimming) {
      diveKeyDown = true;
    }
    if (e.code === "Space" && swimming) {
      diveKeyUp = true;
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "KeyG") diveKeyDown = false;
    if (e.code === "Space") diveKeyUp = false;
  });
  window.addEventListener("blur", () => {
    diveKeyDown = false;
    diveKeyUp = false;
    mobDiveDown = false;
    mobDiveUp = false;
  });
}
const surfState = createSurfState();
const sharedWaveField = createWaveFieldSampler((x, z) => openWaterScaleAt(x, z));
let surfAirborne = null;
let runawayBoard = null;
let surfFixedAccum = 0;

function syncSurfRescueFromSave() {
  if (!S.surfRescue) S.surfRescue = { pending: false, lastSafeIslandId: "harbor_0", settled: false };
  surfState.lastSafeIslandId = S.surfRescue.lastSafeIslandId || "harbor_0";
  surfState.capsizeSettled = Boolean(S.surfRescue.settled);
  if (S.surfRescue.pending || (S.vessel.stage === 0 && (S.vessel.hp ?? 1) <= 0)) {
    S.vessel.hp = 0;
    S.surfRescue.pending = true;
    surfState.rescueRequired = true;
    surfState.phase = SurfPhase.CAPSIZED;
    vessel.capsized = true;
    isSailing = false;
    capsizeBanner?.classList.remove("hidden");
  } else {
    surfState.rescueRequired = false;
    if (surfState.phase === SurfPhase.CAPSIZED) surfState.phase = SurfPhase.RIDING;
  }
}

function triggerSurfboardCapsize() {
  if (S.vessel.hp > 0) return false;
  if (!S.surfRescue) S.surfRescue = { pending: false, lastSafeIslandId: "harbor_0", settled: false };
  S.surfRescue.pending = true;
  S.surfRescue.settled = false;
  enterSurfCapsized({
    state: surfState,
    S,
    vessel,
    adapters: {
      stopSailing: () => { isSailing = false; shipSpeed = 0; },
      stopSwimming: () => { swimming = false; crossing = null; },
      stopRunawayBoard: () => { runawayBoard = null; },
      cancelFishingSafely: () => { bite.cancel(); bobber.hide(); if (fight.active) fight.end(); fleetFishing.cancelRound(); },
      clearSurfBoosts: () => { surfBonusSpeed = 0; waveBoostT = 0; resetSurfCombo(false); surfAirborne = null; },
      hideLandingRing: () => { surfLandingRing.visible = false; },
      closeGameplayPanels: () => { if (!machine.is(Phase.IDLE)) machine.set(Phase.IDLE); },
      showRescueOnly: () => { capsizeBanner?.classList.remove("hidden"); },
      persistCapsizedState: () => { saveGame(); },
    },
  });
  hud.updateHullHp(0, economy.getVesselMaxHp());
  hud.toast("💥 冲浪板耐久归零翻覆！按 R 或点击「紧急救援」返回最近安全岛！", "warn");
  return true;
}
let wakeEmitTimer = 0;
const surfLandingRingMat = new THREE.MeshBasicMaterial({ color: 0x52ffa8, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
const surfLandingRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.88, 22), surfLandingRingMat);
surfLandingRing.rotation.x = -Math.PI / 2;
surfLandingRing.visible = false;
surfLandingRing.renderOrder = 4;
scene.add(surfLandingRing);
const boardBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: 0x6bf0ff }));
boardBeacon.visible = false;
scene.add(boardBeacon);
const surfLeashGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const surfLeashLine = new THREE.Line(surfLeashGeo, new THREE.LineBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.85 }));
surfLeashLine.visible = false;
surfLeashLine.frustumCulled = false;
scene.add(surfLeashLine);
function canBoardSurfboardAt(x, z) {
  // Always allow instant surfboard boarding right from shore (no forced swimming first)
  return true;
}
const boardMarkerEl = document.getElementById('board-marker');
const boardMarkerWorld = new THREE.Vector3();
const boardMarkerScreen = new THREE.Vector3();
const surfComboHudEl = document.getElementById('surf-combo-hud');
const surfComboMultEl = document.getElementById('surf-combo-mult');
const surfComboFillEl = document.getElementById('surf-combo-fill');
const surfCalloutEl = document.getElementById('surf-callout');
const surfCalloutEnEl = document.getElementById('surf-callout-en');
const surfCalloutZhEl = document.getElementById('surf-callout-zh');
let surfCombo = 0;
let surfComboTimer = 0;
const SURF_COMBO_WINDOW = 9.5;
let surfCarveCharge = 0;
let surfCalloutTimer = 0;

function showSurfCallout(enText, zhText, tone = "gold", duration = 2.0) {
  if (!surfCalloutEl) return;
  surfCalloutEnEl.textContent = enText;
  surfCalloutZhEl.textContent = zhText;
  surfCalloutEl.classList.remove("hidden", "tone-spin", "tone-wipeout");
  if (tone === "spin") surfCalloutEl.classList.add("tone-spin");
  else if (tone === "wipeout") surfCalloutEl.classList.add("tone-wipeout");
  // Retrigger pop animation
  surfCalloutEl.style.animation = "none";
  void surfCalloutEl.offsetWidth;
  surfCalloutEl.style.animation = "";
  surfCalloutTimer = duration;
}

function resetSurfCombo(announceWipeout = false) {
  const hadCombo = surfCombo > 0;
  surfCombo = 0;
  surfComboTimer = 0;
  surfCarveCharge = 0;
  if (surfComboHudEl) surfComboHudEl.classList.add("hidden");
  if (announceWipeout && hadCombo) {
    showSurfCallout("WIPEOUT!", "摔板连击清零 · 重新起势！", "wipeout", 2.2);
  }
}

function awardSurfGold(amount) {
  if (amount <= 0) return;
  S.profile.money += amount;
  S.stats.earned += amount;
  events.emit("money", { money: S.profile.money, delta: amount });
}
let crossing = null;
let swimClimbDelay = 0;
let streamExitCooldown = 0;
const waterAvatar = new THREE.Vector3();
const swimHeading = new THREE.Vector2();
let activeIslandZone = null;
let nearIslandNpc = null;
let lastZoneId = "";
let shipSpeed = 0;
// Surfboard (Stage 0) wave-pumping momentum — repeatedly surfing across waves builds speed all the way up to Stage 3 (48 m/s)!
let surfBonusSpeed = 0;
let surfBurstOverdrive = 0;
let prevSurfWaveY = 0;
let surfClimbing = false;
let surfPumpCd = 0;
let unsinkableCd = 0;
let mineStoneCd = 0;
let nightElapsedSec = 0;
let lastThreatTier = 0;
let savedStageBeforeFinal = null;
const finalVictoryModal = document.getElementById("final-victory-modal");
const playerWorldPos = new THREE.Vector3();
const fishingEyePos = new THREE.Vector3();
const bowWorldPos = new THREE.Vector3();
const shipCenterPos = new THREE.Vector3();
const __escortSidePos = new THREE.Vector3();
const _tmpRoomPos = new THREE.Vector3();
let _slowFrameAccum = 0;
let _autoPerfScaled = false;

function applyWorldWrapShift(dxWrap, dzWrap) {
  if (dxWrap === 0 && dzWrap === 0) return;
  if (rig) {
    rig.anchor.x += dxWrap;
    rig.anchor.z += dzWrap;
    if (rig._pos) { rig._pos.x += dxWrap; rig._pos.z += dzWrap; }
    if (rig._look) { rig._look.x += dxWrap; rig._look.z += dzWrap; }
    if (rig.focus) { rig.focus.x += dxWrap; rig.focus.z += dzWrap; }
  }
  if (camera) {
    camera.position.x += dxWrap;
    camera.position.z += dzWrap;
  }
  if (vessel?.root) {
    vessel.root.position.x += dxWrap;
    vessel.root.position.z += dzWrap;
  } else if (vessel?.group) {
    vessel.group.position.x += dxWrap;
    vessel.group.position.z += dzWrap;
  }
  if (bobber?.group) {
    bobber.group.position.x += dxWrap;
    bobber.group.position.z += dzWrap;
  }
  if (lastBobberPos) {
    lastBobberPos.x += dxWrap;
    lastBobberPos.z += dzWrap;
  }
  if (effects?.group) {
    effects.group.traverse((child) => {
      if (child.isPoints && child.geometry?.attributes?.position) {
        const posAttr = child.geometry.attributes.position;
        for (let i = 0; i < posAttr.count; i++) {
          posAttr.setX(i, posAttr.getX(i) + dxWrap);
          posAttr.setZ(i, posAttr.getZ(i) + dzWrap);
        }
        posAttr.needsUpdate = true;
      }
    });
  }
  if (typeof _voyageLastX === "number") _voyageLastX += dxWrap;
  if (typeof _voyageLastZ === "number") _voyageLastZ += dzWrap;
}

function wrapVesselState(shiftVisuals = true) {
  if (!S.vessel) return false;
  if (dragonBoss?.arenaReturn) {
    S.vessel.distance = worldDistance({ x: S.vessel.x, z: S.vessel.z }, { x: 0, z: 0 });
    return false;
  }
  const rawX = S.vessel.x;
  const rawZ = S.vessel.z;
  const newX = wrapCoord(rawX);
  const newZ = wrapCoord(rawZ);
  const dxWrap = newX - rawX;
  const dzWrap = newZ - rawZ;
  S.vessel.x = newX;
  S.vessel.z = newZ;
  S.vessel.distance = worldDistance({ x: newX, z: newZ }, { x: 0, z: 0 });
  if (shiftVisuals && (dxWrap !== 0 || dzWrap !== 0)) {
    applyWorldWrapShift(dxWrap, dzWrap);
    return true;
  }
  return false;
}

function ensureVesselState() {
  if (!S.vessel) S.vessel = { stage: 0, distance: 0, x: 0, z: 0, heading: 0, hp: 60, upgrades: { speed: 0, hp: 0, bag: 0 } };
  if (typeof S.vessel.x !== "number") S.vessel.x = 0;
  if (typeof S.vessel.z !== "number") S.vessel.z = -(S.vessel.distance || 0);
  S.vessel.x = wrapCoord(S.vessel.x);
  S.vessel.z = wrapCoord(S.vessel.z);
  S.vessel.distance = worldDistance({ x: S.vessel.x, z: S.vessel.z }, { x: 0, z: 0 });
  if (typeof S.vessel.heading !== "number") S.vessel.heading = 0;
  economy.ensureVesselUpgrades();
  if (!S.boss) S.boss = { ramDefeated: false, finalCleared: false };
  const maxHp = economy.getVesselMaxHp(S.vessel.stage);
  if (typeof S.vessel.hp !== "number" || S.vessel.hp <= 0) S.vessel.hp = maxHp;
  if (!S.materials) S.materials = { wood: 2, rope: 1, part: 0, barrel: 0, stone: 0 };
  if (typeof S.materials.barrel !== "number") S.materials.barrel = 0;
  if (typeof S.materials.stone !== "number") S.materials.stone = 0;
  if (!Array.isArray(S.crew)) S.crew = [];
  if (!Array.isArray(S.customIslands)) S.customIslands = [];
}

function tryEnterDragonArena(previousX = S.vessel.x, previousZ = S.vessel.z) {
  if (onIsland || swimming || crossing || vessel.capsized || S.boss?.ramDefeated ||
      !crossesDragonGate(S.vessel.x, S.vessel.z, previousX, previousZ)) return false;
  const dragonGate = canEnterFinalDragonChallenge(S, worldRuntime, "local_player");
  if (!dragonGate.ok) {
    hud.showMoorTip(dragonGate.messageZh || "🐉 尚未获得守岛海怪的恶龙线索，暂时无法开启最终恶龙挑战。");
    return false;
  }
  setVesselSavePosition(dragonBoss.enterArena(previousX, previousZ));
  Object.assign(S.vessel, DRAGON_ARENA_SPAWN);
  oceanMap.visible = false;
  hud.inDragonArena = true;
  water.setParams(DRAGON_ARENA_WATER);
  resetDragonArenaHelm();
  saveGame();
  hud.showMoorTip("🐉 进入深渊龙巢！高速撞击恶龙，驶出红色界线可撤退。");
  return true;
}

function leaveDragonArena(message) {
  const arrival = dragonBoss.leaveArena();
  if (!arrival) return;
  setVesselSavePosition(null);
  Object.assign(S.vessel, arrival);
  oceanMap.visible = true;
  hud.inDragonArena = false;
  hud.updateBossBar({ show: false });
  water.setParams(getVoyageZone(S.vessel.distance).water);
  resetDragonArenaHelm();
  if (message) {
    saveGame();
    hud.showMoorTip(message);
  }
}

function resetDragonArenaHelm() {
  shipSpeed = 0;
  waveBoostT = 0;
  surfBonusSpeed = 0;
  surfClimbing = false;
  isSailing = true;
  vessel.rightVessel();
  vessel.setWorldTransform(S.vessel.x, S.vessel.z, S.vessel.heading);
  vessel.getCenterWorldPos(shipCenterPos);
  rig.setAnchor(shipCenterPos, true);
}

/**
 * Starts the 2-Phase Final Endgame Challenge at Starter Island (阳光摸鱼大岛):
 * - STRICTLY SOLO (hired crew temporarily sit out!)
 * - Phase 1: Ultra-long 1st-person fishing tug-of-war against the Abyssal Sea Dragon!
 * - Phase 2: Dragon transforms & reverses roles (IT fishes YOU!), forcing you onto a Surfboard on max-tier waves for 45s avoiding summoned fish!
 */
function startFinalDragonStage() {
  ensureVesselState();
  if (!S.boss.ramDefeated) {
    hud.showMoorTip(`🐉 请先驶向北方 ${DRAGON_VOYAGE_LABEL} 处，不断用船头撞击击败【深渊恶龙】解锁最终关卡！`);
    return;
  }
  if (dragonBoss.finalMode !== "none") return;
  finalVictoryModal?.classList.add("hidden");
  audio.init();
  audio.play("legendary");

  saveGame();
  savedStageBeforeFinal = S.vessel.stage;
  if (onIsland) boardVessel(true);
  isSailing = false;
  shipSpeed = 0;
  // Position ship cleanly just south of Starter Island facing open water
  S.vessel.x = 0;
  S.vessel.z = 26;
  S.vessel.heading = Math.PI;
  S.vessel.distance = 26;
  vessel.setWorldTransform(S.vessel.x, S.vessel.z, S.vessel.heading);
  vessel.syncCrewVisuals([]); // STRICTLY SOLO — crew temporarily pause!
  player.getWorldPos(playerWorldPos);

  const dragonFish = {
    speciesId: "dragon_boss",
    name: "深渊灾厄恶龙",
    rarity: "legendary",
    sizeCm: 1800,
    weightKg: 9999,
    value: 0,
    xp: 0,
    isDragonBoss: true,
    fight: {
      difficulty: 12,
      strength: 1.55,
      heft: 1.35,
      stamina: 95,
      surgeEvery: [3.2, 5.4],
    },
  };

  dragonBoss.startFinalPhase1(S.vessel.x, S.vessel.z + 26);
  lastBobberPos.set(S.vessel.x, 0, S.vessel.z + 26);
  hud.showFinalBossBanner(false);
  hud.toast("🐉 【最终关卡 · 第一阶段】单人垂钓深渊恶龙开始！撑过超长拉锯条！", "gold");
  machine.set(Phase.REELING, { fish: dragonFish });
}

function startFinalPhase2Escape() {
  audio.play("legendary");
  rig.addShake(0.95);
  hud.shake();
  hud.toast("🔥 恶龙狂暴变身！【攻守逆转：恶龙开始垂钓你！】踩冲浪板在最高级海浪上逃亡 45 秒！", "warn");
  hud.showMoorTip("🔥 恶龙变身反钓！用冲浪板踏浪狂奔 45 秒 — 不能沉、不能碰到召唤鱼！", 5000);

  // Force player onto Stage 0 Surfboard in open sea arena!
  S.vessel.stage = 0;
  S.vessel.moored = false;
  S.vessel.x = 0;
  S.vessel.z = 120;
  S.vessel.heading = 0; // face North (-Z) away from the looming Dragon behind (+Z)
  S.vessel.distance = 120;
  rebuildVessel(0);
  vessel.syncCrewVisuals([]);
  isSailing = true;
  shipSpeed = 24;
  surfBonusSpeed = 14;
  dragonBoss.startFinalPhase2(S.vessel.x, S.vessel.z);
  machine.set(Phase.IDLE);
}

function failFinalStage(reason) {
  dragonBoss.stopFinalStage();
  hud.updateBossBar({ show: false });
  if (savedStageBeforeFinal !== null) {
    S.vessel.stage = savedStageBeforeFinal;
    savedStageBeforeFinal = null;
  }
  const dp = getDockPoint(SAFE_ZONES[0]);
  S.vessel.x = dp.x;
  S.vessel.z = dp.z + 2.5;
  S.vessel.heading = 0;
  S.vessel.distance = worldDistance({ x: S.vessel.x, z: S.vessel.z }, { x: 0, z: 0 });
  isSailing = false;
  surfBonusSpeed = 0;
  vessel.rightVessel();
  rebuildVessel(S.vessel.stage);
  vessel.syncCrewVisuals(S.crew || []);
  capsizeBanner?.classList.add("hidden");
  machine.set(Phase.IDLE);
  audio.play("escape");
  hud.toast(`💀 ${reason} 已安全送回阳光摸鱼大岛，随时可按 K 重试！`, "warn");
}

function completeFinalVictory() {
  dragonBoss.stopFinalStage();
  hud.updateBossBar({ show: false });
  if (savedStageBeforeFinal !== null) {
    S.vessel.stage = savedStageBeforeFinal;
    savedStageBeforeFinal = null;
  }
  const dp = getDockPoint(SAFE_ZONES[0]);
  S.vessel.x = dp.x;
  S.vessel.z = dp.z + 2.5;
  S.vessel.heading = 0;
  S.vessel.distance = worldDistance({ x: S.vessel.x, z: S.vessel.z }, { x: 0, z: 0 });
  isSailing = false;
  surfBonusSpeed = 0;
  vessel.rightVessel();
  rebuildVessel(S.vessel.stage);
  vessel.syncCrewVisuals(S.crew || []);
  machine.set(Phase.IDLE);

  const firstClear = !S.boss.finalCleared;
  S.boss.finalCleared = true;
  if (firstClear) {
    economy.ensureProfileProgress();
    S.profile.money += 1000000;
    S.stats.earned += 1000000;
    S.profile.statPoints = (S.profile.statPoints || 0) + 20;
    events.emit("money", { money: S.profile.money, delta: 1000000 });
  }
  saveGame();
  audio.play("legendary");
  player.celebrate();
  hud.toast("👑 恭喜达成最终通关！【弑龙海皇】终极奖励已发放！", "gold");
  finalVictoryModal?.classList.remove("hidden");
}

function hydrateCustomIslands() {
  ensureVesselState();
  setCustomSafeZones(S.customIslands);
  oceanLife.reefMined = S.reefStoneMined;
  oceanLife.syncCustomIslands(S.customIslands);
  oceanLife.syncFixedFishingReefs(S.customIslands);
  adventure.waypoint = null;
  if (S.islandQuest.stage === "complete" || S.islandQuest.stage === "build") S.adventure.catCredit = !S.adventure.cat.islandId;
}

function updateContractCourse() {
  for (const site of CONSTRUCTION_SITES) {
    const job = site.jobs[S.adventure.jobs[site.id]?.active];
    if (job && adventure.waypoint?.id === job.reefId && contractProgress(S, site) >= job.amount) {
      adventure.waypoint = { ...site, kind: "construction" };
    }
  }
}

function mineSeaRockStone() {
  if (paused || vessel.capsized || dragonBoss.arenaReturn) return;
  const nearRock = oceanLife.getNearFishingRock(S.vessel.x, S.vessel.z, S.vessel.stage);
  if (isSailing || !nearRock || nearRock.tutorial) {
    hud.showMoorTip("请在外海天然礁石旁拴船，再采石。");
    return;
  }
  const reefId = nearRock.reefProfile.id;
  const mined = S.reefStoneMined[reefId] ?? 0;
  if (mined >= REEF_STONE_LIMIT) {
    hud.showMoorTip("这里的礁石已经采尽，可以继续在原址拴船钓鱼。");
    return;
  }
  if (nearRock.occupiedBy) {
    hud.showMoorTip(`🚫 该礁石正被【${nearRock.occupiedBy.name}】占领。`);
    return;
  }
  if (mineStoneCd > 0) {
    hud.showMoorTip(`⛏️ 采石工具冷却中（${mineStoneCd.toFixed(1)} 秒）`);
    return;
  }
  mineStoneCd = 4.0;
  const loot = rollReefMaterials(nearRock.depth);
  const bonus = economy.rollSalvageMultiplier(economy.getCaptainAttributeEffects().salvageBonus);
  const labels = { stone: "石料", wood: "浮木", rope: "绳索", part: "零件" };
  const drops = [];
  const stone = Math.min(loot.stone * bonus, REEF_STONE_LIMIT - mined);
  for (const [material, amount] of Object.entries(loot)) {
    const acquired = material === "stone" ? stone : amount * bonus;
    if (!acquired) continue;
    S.materials[material] = (S.materials[material] || 0) + acquired;
    drops.push(labels[material] + " +" + acquired);
  }
  S.reefStoneMined[reefId] = mined + stone;
  oceanLife.applyReefDepletion(nearRock);
  recordContractMine(reefId, stone);
  updateContractCourse();
  audio.play("click");
  rig.addShake(0.18);
  effects.splash(new THREE.Vector3(nearRock.mesh.position.x, 0.4, nearRock.mesh.position.z), 0.7);
  events.emit("materials");
  saveGame();
  hud.showMoorTip(drops.join(" · ") + (nearRock.depleted ? " · 礁石已采尽" : " · 礁石剩余 " + (REEF_STONE_LIMIT - S.reefStoneMined[reefId])));
}

function buildCustomIslandAtRock(rock) {
  if (!rock || rock.tutorial || rock.converted || rock.occupiedBy || isSailing || onIsland ||
      oceanLife.getNearFishingRock(S.vessel.x, S.vessel.z, S.vessel.stage) !== rock) return;
  const rx = rock.mesh.position.x;
  const rz = rock.mesh.position.z;
  const recipe = islandRecipe(rock.reefProfile);
  if (!recipe) {
    hud.showMoorTip("这里是保留渔场。在 M 大地图找有建岛配方的礁石。");
    return;
  }
  const status = checkIslandRecipe(S, recipe);
  if (!status.ready) {
    hud.showMoorTip(!status.allowed ? "先完成岛主的交鱼委托。"
      : "建岛需要指定产地的字母鱼和 " + recipe.stone + " 石料。按 M 查看配方。");
    return;
  }
  const questReef = recipe.quest;
  const dist = Math.hypot(rx, rz);
  const zone = getVoyageZone(dist);
  const num = S.customIslands.length + 1;
  const baseLevel = Math.max(2, zone.maxFishSizeTier * 2);
  const island = {
    id: `custom_${Date.now()}_${num}`,
    locId: zone.locId,
    name: questReef ? "猫岛 · cat" : recipe.word + " 岛",
    word: recipe.word,
    sourceReef: rock.reefProfile?.id,
    zoneName: zone.name,
    x: rx, z: rz + 25,
    radius: 46, islandOffsetZ: -25, islandR: 13.5,
    isCustom: true, breakwater: false, guardFryReadyAt: 0,
    shipStage: S.vessel.stage, crewLv: [baseLevel, baseLevel + 2],
    hireBase: Math.round(900 + dist * 8), stationedCrew: [], vaultMoney: 0,
  };
  S.materials.stone -= recipe.stone;
  S.inventory = S.inventory.filter((_, index) => !status.ids.has(index));
  for (const part of status.lines) {
    if (part.usedCredit) continue;
    const history = S.reefLetterFish[part.source.id]?.counts;
    if (history?.[part.letter] > 0) history[part.letter]--;
  }
  events.emit("inventory");
  oceanLife.removeFishingRock(rock);
  if (questReef) {
    S.adventure.catCredit = false;
    S.adventure.cat.islandId = island.id;
    S.adventure.cat.nextAt = Date.now();
    S.islandQuest.stage = "complete";
    adventure.waypoint = null;
  }
  S.customIslands.push(island);
  ensureIslandFishFarm(S, island);
  ensureIslandEconomyState(S);
  setCustomSafeZones(S.customIslands);
  oceanLife.addCustomSafeIsland(island);
  if (rock.fixed) oceanLife.syncFixedFishingReefs(S.customIslands);

  const dock = getDockPoint(island);
  const berthOffset = 2.2 + S.vessel.stage * 2.4;
  Object.assign(S.vessel, { x: dock.x, z: dock.z + berthOffset, heading: 0, distance: Math.hypot(dock.x, dock.z + berthOffset), moored: true });
  shipSpeed = 0;
  vessel.setWorldTransform(S.vessel.x, S.vessel.z, S.vessel.heading);
  vessel.getCenterWorldPos(shipCenterPos);
  rig.setAnchor(shipCenterPos, true);
  events.emit("materials");
  saveGame();
  audio.play("legendary");
  hud.toast(questReef ? "猫岛建好了！靠岸可以收第一批 cat 鱼。"
    : "开拓前哨落成！上岛后可筑围礁和投放善鱼苗。", "gold");
  if (machine.is(Phase.BAG)) machine.set(Phase.IDLE);
  return true;
}

function improveFrontierIsland(island, type) {
  if (!onIsland || activeIslandZone !== island || !island?.isCustom) return;
  const reefCost = getCustomIslandEngineering(island).breakwaterCost;
  if (type === "breakwater" && !island.breakwater && S.materials.stone >= reefCost) {
    S.materials.stone -= reefCost;
    island.breakwater = true;
    island.siege = { integrity: 100, clock: 0, remaining: 0, wave: island.siege?.wave ?? 0 };
    oceanLife.addIslandBreakwater(island);
    events.emit("materials");
    hud.showMoorTip("围礁已筑好。南边留了进港口，礁圈内的浪会减弱。");
  } else if (type === "fry" && island.breakwater && !island.guardFryReadyAt && S.profile.money >= ISLAND_REEF.fryPrice) {
    S.profile.money -= ISLAND_REEF.fryPrice;
    island.guardFryReadyAt = Date.now() + ISLAND_REEF.growthMs;
    events.emit("money", { money: S.profile.money, delta: -ISLAND_REEF.fryPrice });
    hud.showMoorTip("已向围礁底部投放善鱼苗。长成后会沿围礁巡游。");
  } else if (type === "bedrock") {
    const res = buildIslandBedrock(S, island);
    if (!res.ok) return;
    events.emit("materials");
    hud.showMoorTip("🛡️ 保护基岩已加固！耐久恢复至 100，海怪袭击伤害减半。");
  } else if (type === "lighthouse") {
    const res = buildIslandLighthouse(S, island);
    if (!res.ok) return;
    events.emit("materials");
    mapUI.draw();
    hud.showMoorTip("🗼 岛屿灯塔已点亮！周边黑海迷雾已在海图中驱散。");
  } else if (type === "harvest_crops") {
    const h = harvestIslandCrops(S, island.id);
    const sold = sellHarvestedCrops(S);
    if (sold.earnedGold > 0) {
      events.emit("money", { money: S.profile.money, delta: sold.earnedGold });
      hud.showMoorTip(`🍎 收获并售出 ${sold.soldCount} 份海岛作物，获得 ${sold.earnedGold} 金币用于岛屿建设！`);
    } else if (h.harvested > 0) {
      hud.showMoorTip(`🍎 已收获 ${h.harvested} 份 ${h.cropName}。`);
    } else {
      hud.showMoorTip("🌱 作物正在生长中，稍后再来收获吧！");
      return;
    }
  } else if (type === "start_tour") {
    const localAuth = { getAuthenticatedActor: () => ({ id: "local_player" }) };
    const cx = island.x;
    const cz = island.z + (island.islandOffsetZ || 0);
    const routeId = `route_${island.id}`;
    const waypoints = [
      { position: { x: cx, y: 1.6, z: cz + 6.5 } },
      { position: { x: cx + 6.2, y: 1.6, z: cz + 2.0 } },
      { position: { x: cx + 4.0, y: 1.6, z: cz - 5.5 } },
      { position: { x: cx - 4.5, y: 1.6, z: cz - 4.5 } },
      { position: { x: cx - 6.0, y: 1.6, z: cz + 2.5 } },
    ];
    const rRes = saveTourRoute({ id: routeId, islandId: island.id, waypoints }, localAuth, worldRuntime);
    const gRes = assignIslandGuide({ islandId: island.id, residentId: "resident_001", routeId: rRes.route?.id || routeId }, localAuth, worldRuntime);
    if (gRes.ok) {
      const tRes = startOrJoinIslandTour({ islandId: island.id, visitorId: "local_player" }, worldRuntime);
      if (tRes.ok) {
        hud.toast(`🧭 【${island.name}】岛主导览已开启！岛主将沿安全路线自动介绍沿途造物，你随时可自由走动。`, "gold");
      }
    }
  } else if (type === "open_illumination") {
    illuminationModal.open();
    return;
  } else return;
  saveGame();
}

const harborDialogue = document.getElementById("harbor-dialog");
const harborSpeech = document.getElementById("harbor-dialog-speech");
const questHandIn = document.getElementById("quest-hand-in");
const questHud = document.getElementById("quest-hud");
const harborTalk = document.getElementById("harbor-talk");
const frontierSurf = document.getElementById("frontier-launch-surf");
const tutorialReefMarker = document.getElementById("tutorial-reef-marker");
const tutorialReefMarkerWorld = new THREE.Vector3();
const tutorialReefMarkerScreen = { x: 0, y: 0 };
const harborOwnerMarker = document.getElementById("harbor-owner-marker");
const harborOwnerMarkerWorld = new THREE.Vector3();
const harborOwnerMarkerScreen = { x: 0, y: 0 };
const adventureMarker = document.getElementById("adventure-marker");
const adventureMarkerWorld = new THREE.Vector3();
const adventureMarkerScreen = { x: 0, y: 0 };
const interactOverheadMarker = document.getElementById("interact-overhead-marker");
const interactOverheadWorld = new THREE.Vector3();
const interactOverheadScreen = { x: 0, y: 0 };

function harborDirections() {
  const dock = getDockPoint(SAFE_ZONES[0]);
  const dx = dock.x - S.vessel.x;
  const dz = dock.z - S.vessel.z;
  const directions = ["东", "东南", "南", "西南", "西", "西北", "北", "东北"];
  const direction = directions[(Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) + 8) % 8];
  return `${direction}方 ${Math.round(Math.hypot(dx, dz))} 米`;
}

function showHarborTopic(topic) {
  const story = S.frontier;
  const touch = mobileControls.enabled;
  const remaining = Math.max(0, Math.ceil(HARBOR_RAID_DELAY - story.elapsed));
  const raidTime = `${Math.floor(remaining / 60)} 分 ${remaining % 60} 秒`;
  const stock = starterFishCount(S.reefLetterFish);
  const questStage = S.islandQuest.stage;
  const speeches = {
    fish: touch
      ? "我是阳光岛的岛主。请帮我建一座岛：先在阳光浅滩湾的教学礁石钓满 5 条 a 属性鱼。长按「钓鱼」抛竿，咬钩后点「提竿」，再收线。"
      : "我是阳光岛的岛主。请帮我建一座岛：先在阳光浅滩湾的教学礁石钓满 5 条 a 属性鱼。长按 E 再松手抛竿，咬钩后按 E 提竿，再按住 E 收线。",
    quest: questStage === "collect" ? "教学礁石的 a 属性鱼还差 " + (ISLAND_QUEST_GOAL - stock) + " 条。"
      : questStage === "return" ? "带齐了。把教学礁石的 5 条 a 属性鱼交给我，我会告诉你在哪里建岛。"
      : !S.adventure.cat.islandId ? "我把刚才的一条 a 留给猫岛。再去贝壳礁钓 c，到海风礁钓 t。用大地图导航，拴船后在抛竿条上瞄准目标字母。按 M 看指定鱼种、产地和石料，备齐后在猫岛筑岛礁拴船建岛。"
      : "猫岛已经建好。收了第一批 cat 鱼，可以带一条去阳光岛酒馆。",
    trade: `带渔获到岛上的渔货商店，靠近柜台再卖鱼。阳光岛的金色码头在${harborDirections()}。靠近码头后先拴船，再跳上岸卖鱼和买装备。`,
    sailing: touch
      ? "摇杆控制航行，按住「环顾」只转镜头。登岛后可以造船，靠近有金色标记的船员点背包查看并雇佣。"
      : "按 F 解缆或拴船，按住鼠标右键只转镜头，Shift 冲刺。登岛后可造船，走到有金色标记的船员身边按 B 查看并雇佣。",
    predators: "鱼篓里每满五条鱼，就会引来一条恶鱼。它们会从侧面或船尾撞你并抢鱼。船头正面迎击能反过来抓鱼。礁石拴船后可以躲避追击。",
    build: "去外海的青环礁石旁拴船、采石，再打开背包打基岩。海越深，用来垫高岛和围礁的石头就越多。建好后上岛筑围礁、投放善鱼苗。",
    words: "按住抛竿键，松手选中 A 到 Z 的字母。最容易钓中间字母，也可能钓到相邻的。任务鱼仍要在指定礁石钓。",
    journal: "图鉴按收集到的不同鱼种发金币。打开背包里的「鱼类图鉴」，达标后点对应的里程碑领取。已经领过的记录会保留。",
    raid: story.step === "raid"
      ? `援船正在进港，船后还有 ${story.raidRemaining} 条恶鱼。回港后用冲浪板迎击。`
      : story.step === "countdown"
        ? `瞭望员说，北面两万米外的恶龙正在集结，准备进攻安全岛。援船还有 ${raidTime} 到港，你可以先卖鱼补给。`
        : "深海尽头流传着远古巨龙的传说，多在茶馆打听海怪见闻并完成守岛挑战，自然会找到线索。",
  };
  const speech = speeches[topic];
  if (!speech) return;
  harborSpeech.textContent = speech;
  questHandIn.classList.toggle("hidden", topic !== "quest" || !canHandInStarterFish());
  audio.playNpcVoice("owner", topic.length);
}

function openHarborDialogue(topic = "fish") {
  if (document.pointerLockElement) document.exitPointerLock?.();
  if (!harborDialogue.open) {
    inputHeld = false;
    eHeld = false;
    for (const key of Object.keys(player.keys)) player.keys[key] = false;
    harborDialogue.showModal();
  }
  showHarborTopic(topic);
}

function closeToStarterOwner() {
  if (!onIsland || activeIslandZone?.id !== "harbor_0" || !oceanLife.islandOwner) return false;
  player.getWorldPos(playerWorldPos);
  const position = oceanLife.islandOwner.getWorldPosition(harborOwnerMarkerWorld);
  return Math.hypot(playerWorldPos.x - position.x, playerWorldPos.z - position.z) <= 2.6;
}

function canHandInStarterFish() {
  return S.islandQuest.stage === "return" && starterFishCount(S.reefLetterFish) >= ISLAND_QUEST_GOAL
    && closeToStarterOwner();
}

questHandIn.addEventListener("click", () => {
  if (!canHandInStarterFish()) return;
  S.reefLetterFish[STARTER_REEF.id].counts.a -= ISLAND_QUEST_GOAL;
  S.islandQuest.stage = "build";
  S.adventure.catCredit = true;
  adventure.waypoint = null;
  if (S.frontier.step === "sell" || S.frontier.step === "fish") {
    S.frontier.step = "countdown";
    S.frontier.elapsed = 0;
  }
  saveGame();
  showHarborTopic("quest");
});

function canTalkToHarborOwner() {
  if (swimming || crossing) return false;
  if (!onIsland && S.islandQuest.stage === "collect") return !isSailing;
  return closeToStarterOwner();
}

function talkToHarborOwner() {
  if (!machine.is(Phase.IDLE) || paused || vessel.capsized || !canTalkToHarborOwner()) return;
  const oq = S.openingQuest;
  if (oq && (oq.step === "talk_owner" || oq.step === "get_rod" || oq.step === "workshop" || oq.step === "f_fish")) {
    audio.init();
    audio.playNpcVoice("angler", 0);
    if (oq.step === "talk_owner") {
      oq.step = "get_rod";
      oq.fTalked = true;
      hud.toast("🏝️ 船长：「每一种鱼都藏着英语知识。先去东侧【钓鱼工坊】领鱼竿，再试着钓起一条 F 属性鱼，看看你能发现什么！」", "gold");
      saveGame();
      return;
    }
    if (oq.step === "get_rod" || oq.step === "workshop") {
      hud.toast("🎣 阳光岛主：「你还没领鱼竿呢！跟着金色箭头去东侧【钓鱼工坊】按 B 领新手鱼竿吧！」", "success");
      return;
    }
    if (oq.step === "f_fish" && oq.fCaught) {
      oq.step = "stone";
      audio.play("catch");
      hud.toast("🏄 阳光岛主：「好样的！冲浪板送你了！接着去西侧【海边小馆】按 B 打一场 5 条鱼教学 PK 吧！」", "gold");
      saveGame();
      return;
    }
    hud.toast("🎣 船长：「每一种鱼都藏着英语知识。试着钓起一条 F 属性鱼，看看你能发现什么！」", "gold");
    return;
  }
  const topic = S.islandQuest.stage === "complete" ? "raid" : "quest";
  openHarborDialogue(topic);
}

for (const button of harborDialogue.querySelectorAll("[data-harbor-topic]")) {
  button.addEventListener("click", () => showHarborTopic(button.dataset.harborTopic));
}
harborDialogue.addEventListener("close", () => window.speechSynthesis?.cancel());
document.getElementById("harbor-start-tour-btn")?.addEventListener("click", () => {
  harborDialogue.close();
  const res = startOrJoinIslandTour({ islandId: "harbor_0", visitorId: "local_player", useOfficialDemo: true }, worldRuntime);
  if (res.ok) {
    audio.play("click");
    hud.toast("🧭 阳光岛自由导览已开始！岛主正沿环岛路线介绍风景与玩家造物，不锁控随时可自由探索。", "gold");
  }
});
harborTalk.addEventListener("click", talkToHarborOwner);
document.getElementById("btn-harbor-guide").addEventListener("click", () => openHarborDialogue("fish"));

function updateFrontierIntro(dt, elapsed, gameplay, separateEncounter) {
  const story = S.frontier;
  if (gameplay && !separateEncounter && story.step === "countdown") {
    story.elapsed = Math.min(HARBOR_RAID_DELAY, story.elapsed + elapsed);
    if (story.elapsed >= HARBOR_RAID_DELAY) {
      story.step = "raid";
      story.raidTravel = 0;
      saveGame();
      hud.toast("前哨船到了，船后跟着一群恶鱼！用冲浪板迎击。", "warn");
    }
  }
  if (gameplay && !separateEncounter && story.step === "raid") {
    story.raidTravel = Math.min(16, story.raidTravel + dt);
  }
  const interactive = gameplay && !separateEncounter && !vessel.capsized && !localDuel() && machine.is(Phase.IDLE);
  harborTalk.classList.toggle("hidden", !(interactive && canTalkToHarborOwner()));
  const talkLabel = mobileControls.enabled ? "和岛主说话" : "和岛主说话 (B)";
  if (harborTalk.textContent !== talkLabel) harborTalk.textContent = talkLabel;
  const nearHarbor = S.vessel.distance <= 230;
  frontierSurf.classList.toggle("hidden", !(interactive && story.step === "raid" && nearHarbor && (onIsland || !isSailing || S.vessel.stage > 0)));
  if (story.step !== "raid" || separateEncounter) return null;
  return { x: 24, z: lerp(147, 15, story.raidTravel / 16), remaining: story.raidRemaining };
}

function launchHarborSurfboard() {
  const story = S.frontier;
  if (!machine.is(Phase.IDLE) || paused || vessel.capsized || story.step !== "raid" || S.vessel.distance > 230) return;
  if (onIsland) boardVessel(true);
  if (S.vessel.stage !== 0) {
    story.originalVessel ??= { stage: S.vessel.stage, hp: S.vessel.hp };
    rebuildVessel(0);
  }
  Object.assign(S.vessel, { x: -12, z: 37, heading: Math.PI, distance: Math.hypot(12, 37), moored: false });
  resetDragonArenaHelm();
  saveGame();
}

function registerHarborRaidHit() {
  const story = S.frontier;
  if (story.step !== "raid") return;
  story.raidRemaining = Math.max(0, story.raidRemaining - 1);
  if (story.raidRemaining === 0) {
    story.step = "complete";
    if (story.originalVessel) {
      const { stage, hp } = story.originalVessel;
      story.originalVessel = null;
      rebuildVessel(stage);
      S.vessel.hp = Math.min(hp, economy.getVesselMaxHp(stage));
    }
    hud.toast("恶鱼群已击退！继续开拓第一海域，北上寻找 20,000 米外的龙巢。", "gold");
  } else {
    hud.showMoorTip(`已击退一条恶鱼，还剩 ${story.raidRemaining} 条。`);
  }
  saveGame();
}

frontierSurf.addEventListener("click", launchHarborSurfboard);
events.on("journal:new", () => {
  const discovered = Object.keys(S.journal).length;
  if (MILESTONES.some(({ count }) => count === discovered && !S.milestonesClaimed?.includes(count))) {
    hud.toast(`图鉴已收录 ${discovered} 种鱼，打开图鉴可领取金币奖励。`, "gold");
  }
});
events.on("fish:sold", () => {
  if (onIsland && activeIslandZone?.id === "harbor_0" && S.frontier.step === "countdown") S.frontier.sold = true;
});

function boardVessel(silent = false) {
  if (!onIsland && !swimming && !crossing && player.root.parent === vessel.tiltPivot) return;
  onIsland = false;
  swimming = false;
  surfAirborne = null;
  runawayBoard = null;
  crossing = null;
  S.world.onIsland = false;
  S.world.avatar = null;
  activeIslandZone = null;
  vessel.tiltPivot.add(player.root);
  player.setSpawn(vessel.playerSpot.clone(), vessel.walkBounds, []);
  player.setObstacles([]);
  charLookYaw = 0;
  player.getWorldPos(playerWorldPos);
  casting.attachTo(playerWorldPos);
  rig.setAnchor(playerWorldPos, true);
  if (!silent) {
    isSailing = !S.vessel.moored;
    hud.showMoorTip("已爬回船上。");
    saveGame();
  }
}

function syncActiveIslandObstacles() {
  if (!onIsland || !activeIslandZone) {
    player.setObstacles([]);
    return;
  }
  const base = activeIslandZone.id === "harbor_0" ? (oceanLife.harborColliders || []) : [];
  const creationCols = creationRenderer.getSolidObstacles(activeIslandZone.id, worldRuntime.state.entities.creations);
  player.setObstacles(creationCols.length ? [...base, ...creationCols] : base);
}
creationRenderer.onSync = () => syncActiveIslandObstacles();

function disembarkToIsland(sz, landing, restoring = false) {
  if (!sz) return;
  isSailing = false;
  shipSpeed = 0;
  onIsland = true;
  swimming = false;
  crossing = null;
  S.world.onIsland = true;
  activeIslandZone = sz;
  const { pier, meadow } = sz.isProceduralNaturalIsland
    ? {
        pier: { minX: sz.x - sz.radius, maxX: sz.x + sz.radius, minZ: sz.z - sz.radius, maxZ: sz.z + sz.radius, y: 1.0 },
        meadow: { minX: sz.x - sz.radius, maxX: sz.x + sz.radius, minZ: sz.z - sz.radius, maxZ: sz.z + sz.radius, y: 1.0 },
      }
    : getIslandWalk(sz);
  const fallback = sz.id === "harbor_0" && CENTRAL_CONTINENT_V2_ENABLED
    ? new THREE.Vector3(CONTINENT_PLAYER_SPAWN.x, CONTINENT_PLAYER_SPAWN.y, CONTINENT_PLAYER_SPAWN.z)
    : sz.id === "harbor_0" && SUNLIGHT_BLANK_FLAT_MODE
      ? new THREE.Vector3(sz.x, FLAT_ISLAND_Y, sz.z + (sz.islandOffsetZ ?? -54) + 26)
      : new THREE.Vector3(sz.x, pier.y, pier.maxZ - 2.3);
  const isLegacyOldIslandSpawn =
    sz.id === "harbor_0" &&
    CENTRAL_CONTINENT_V2_ENABLED &&
    Boolean(landing) &&
    Math.abs((landing.x ?? 0) - 0) < 0.2 &&
    (Math.abs((landing.z ?? 0) - (-14.5)) < 0.5 || Math.abs((landing.z ?? 0) - (-26)) < 0.5);
  const spawnSpot = landing && !isLegacyOldIslandSpawn
    ? new THREE.Vector3(landing.x, landing.y, landing.z)
    : fallback.clone();
  const landingYaw = isLegacyOldIslandSpawn
    ? CONTINENT_PLAYER_SPAWN.yaw
    : (landing?.yaw ?? (sz.id === "harbor_0" && CENTRAL_CONTINENT_V2_ENABLED ? CONTINENT_PLAYER_SPAWN.yaw : sz.id === "harbor_0" ? 0 : Math.PI));
  const extraWalkZones = [meadow];
  if (sz.id === "harbor_0") {
    const icZ = sz.z + (sz.islandOffsetZ ?? -54);
    const ir = sz.islandR ?? 42.0;
    if (CENTRAL_CONTINENT_V2_ENABLED) {
      extraWalkZones[0] = {
        minX: CONTINENT_BOUNDS.walkMinX,
        maxX: CONTINENT_BOUNDS.walkMaxX,
        minZ: CONTINENT_BOUNDS.walkMinZ,
        maxZ: CONTINENT_BOUNDS.walkMaxZ,
        y: CONTINENT_PLAYER_SPAWN.y,
        bowTaper: 1.0,
        sternTaper: 1.0,
      };
      const chk = sampleContinentHeight(spawnSpot.x, spawnSpot.z);
      if (!chk.valid) {
        spawnSpot.copy(fallback);
      } else {
        spawnSpot.y = chk.y;
      }
    } else if (SUNLIGHT_BLANK_FLAT_MODE) {
      extraWalkZones[0] = {
        minX: sz.x - 60, maxX: sz.x + 60,
        minZ: icZ - 60, maxZ: icZ + 60,
        y: FLAT_ISLAND_Y, bowTaper: 1.0, sternTaper: 1.0,
      };
      const chk = sampleSunlightTerrainHeight(spawnSpot.x - sz.x, spawnSpot.z - icZ);
      if (!chk.valid) {
        spawnSpot.copy(fallback);
      } else {
        spawnSpot.y = chk.y;
      }
    } else {
      // Sunlight Island V4 expanded natural headlands & coves: let sampleSunlightTerrainHeight be the exact coastline truth!
      extraWalkZones[0] = {
        minX: sz.x - 62, maxX: sz.x + 62,
        minZ: icZ - 56, maxZ: icZ + 52,
        y: 2.95, bowTaper: 1.0, sternTaper: 1.0,
      };
      // Walkable Back Pier Duel Stage & Fixed Boarding Ramp on Sunlight Island
      extraWalkZones.push(
        { minX: sz.x - 19.2, maxX: sz.x - 9.8, minZ: icZ - ir - 6.0, maxZ: icZ - ir + 2.8, y: 1.85 },
        { minX: sz.x + 5.5, maxX: sz.x + 11.0, minZ: icZ + ir - 1.5, maxZ: icZ + ir + 5.2, y: 1.72 }
      );
    }
  }
  scene.add(player.root);
  player.setSpawn(spawnSpot, pier, extraWalkZones);
  syncActiveIslandObstacles();
  player.facingYaw = landingYaw;
  player.targetFacingYaw = landingYaw;
  player.root.rotation.y = -landingYaw;
  charLookYaw = landingYaw;
  camOrbitYaw = 0;
  camOrbitPitch = 0;
  player.getWorldPos(playerWorldPos);
  casting.attachTo(playerWorldPos);
  casting.syncPosition(playerWorldPos, landingYaw);
  casting.aimYaw = landingYaw;
  casting.targetYaw = landingYaw;
  rig.setAnchor(playerWorldPos, true);
  rememberAvatar();
  if (restoring) return;

  hud.showMoorTip(S.vessel.moored ? "已上岛，船仍拴在原处。" : "已上岛。船没拴，会随水流漂走。");
  saveGame();
}

function rememberAvatar() {
  if (onIsland && activeIslandZone) {
    S.world.avatar = { mode: "island", islandId: activeIslandZone.id,
      x: player.position.x, y: player.position.y, z: player.position.z, yaw: charLookYaw };
  } else if (swimming || crossing) {
    S.world.avatar = { mode: "swim", x: waterAvatar.x, z: waterAvatar.z, yaw: charLookYaw };
  }
}

function openWaterScaleAt(x, z) {
  const distance = worldDistance({ x, z }, { x: 0, z: 0 });
  if (S.boss?.ramDefeated && distance < FIRST_SEA_LIMIT) return 0;
  const shelter = getSafeZoneAt(x, z);
  const scale = getSeaWaveScale(distance);
  if (isInSurfPracticeZone(x, z)) {
    return getEffectiveSurfWaveScale(x, z, scale, Boolean(shelter));
  }
  return shelter ? lerp(scale, 0.14, shelter.isCustom && !shelter.breakwater ? 0.42 : 0.82) : scale;
}

function waterHeightAt(x, z) {
  return sampleWaveHeight(x, z, water.time, openWaterScaleAt(x, z));
}

function enterSwimming(position, announce = true) {
  resetSurfCombo(false);
  scene.add(player.root);
  swimming = true;
  diveDepth = 0;
  diveAutoSurface = false;
  crossing = null;
  onIsland = false;
  S.world.onIsland = false;
  activeIslandZone = null;
  isSailing = false;
  waterAvatar.copy(position);
  player.updateWaterPose(0, waterAvatar, charLookYaw, false, true, false);
  rig.setAnchor(waterAvatar, true);
  swimClimbDelay = 0.72;
  rememberAvatar();
  if (announce) {
    effects.splash(position, 1.35);
    hud.showMoorTip("已下水。WASD 游泳，按住 G 下潜探索海底，Space 上浮，靠近岸边/船自动爬上去。", 4200);
    saveGame();
  }
}

function startCrossing(from, target, kind, island = null) {
  const yaw = Math.atan2(target.x - from.x, from.z - target.z);
  scene.add(player.root);
  onIsland = false;
  swimming = false;
  diveDepth = 0;
  diveAutoSurface = false;
  activeIslandZone = null;
  S.world.onIsland = false;
  isSailing = false;
  waterAvatar.copy(from);
  crossing = { from, target, kind, island, yaw, elapsed: 0 };
  rememberAvatar();
}

function advanceWaterAvatar(dt) {
  if (crossing) {
    const flight = crossing;
    flight.elapsed += dt;
    const progress = clamp(flight.elapsed / (flight.kind === "climb" ? 0.72 : 0.65), 0, 1);
    waterAvatar.lerpVectors(flight.from, flight.target, progress);
    if (flight.kind !== "climb") waterAvatar.y += 1.65 * Math.sin(progress * Math.PI);
    if (progress === 1) {
      if (flight.island) disembarkToIsland(flight.island, flight.target);
      else if (flight.kind === "board") boardVessel();
      else if (flight.kind !== "swim" && S.vessel.stage === 0 && !runawayBoard && !vessel.capsized) {
        S.vessel.x = waterAvatar.x;
        S.vessel.z = waterAvatar.z;
        S.vessel.heading = flight.yaw;
        S.vessel.moored = false;
        boardVessel(true);
        isSailing = true;
        shipSpeed = 6.5;
        audio.play("plip");
        effects.splash(waterAvatar, 1.0);
        hud.showMoorTip("🏄 已直接踏上冲浪板出发！斜切浪坡、峰顶起跳可爆发加速！", 2600);
        saveGame();
      } else {
        charLookYaw = flight.yaw;
        enterSwimming(waterAvatar);
      }
      return;
    }
    player.updateWaterPose(dt, waterAvatar, flight.yaw, true, false);
    rememberAvatar();
    return;
  }
  if (!swimming) return;
  swimClimbDelay = Math.max(0, swimClimbDelay - dt);
  const stNow = CENTRAL_CONTINENT_V2_ENABLED ? sampleContinentStreamAt(waterAvatar.x, waterAvatar.z, 1.5) : null;
  const inMountainStream = Boolean(stNow?.inChannel && stNow.waterY > 0.35);

  // Natural gentle downstream current when swimming in the alpine mountain stream (drifts smoothly toward the sea!)
  if (stNow?.inChannel) {
    const flowSpeed = inMountainStream ? 2.8 : 1.4;
    const fx = waterAvatar.x + stNow.flowDirX * flowSpeed * dt;
    const fz = waterAvatar.z + stNow.flowDirZ * flowSpeed * dt;
    if (!oceanLife.isPointOnLand(fx, fz)) {
      waterAvatar.x = wrapCoord(fx);
      waterAvatar.z = wrapCoord(fz);
    }
  }

  const move = waterMoveDirection(charLookYaw);
  const moving = move.lengthSq() > 0;
  if (moving) {
    const x = waterAvatar.x + move.x * 4.6 * dt;
    const z = waterAvatar.z + move.y * 4.6 * dt;
    // Tall cliff faces remain solid. Mountain stream channel & ocean remain freely swimmable!
    if (!oceanLife.isPointOnLand(x, z)) {
      const wrappedX = wrapCoord(x);
      const wrappedZ = wrapCoord(z);
      const dxW = wrappedX - x;
      const dzW = wrappedZ - z;
      waterAvatar.x = wrappedX;
      waterAvatar.z = wrappedZ;
      if (dxW !== 0 || dzW !== 0) {
        S.vessel.x = wrapCoord(S.vessel.x + dxW);
        S.vessel.z = wrapCoord(S.vessel.z + dzW);
        S.vessel.distance = worldDistance({ x: S.vessel.x, z: S.vessel.z }, { x: 0, z: 0 });
        applyWorldWrapShift(dxW, dzW);
      }
    } else if (stNow?.inChannel && swimClimbDelay === 0 && diveDepth < 0.45) {
      // Smoothly climb right out of the mountain stream onto either grassy bank when steering onto dry land!
      const bankX = waterAvatar.x + move.x * 2.4;
      const bankZ = waterAvatar.z + move.y * 2.4;
      const bankStream = sampleContinentStreamAt(bankX, bankZ);
      const bankGround = sampleContinentHeight(bankX, bankZ);
      const harbor0 = getAllSafeZones().find((sz) => sz.id === "harbor_0");
      if (harbor0 && bankGround.valid && !bankStream?.inCore) {
        streamExitCooldown = 1.5;
        startCrossing(waterAvatar.clone(), new THREE.Vector3(bankX, bankGround.y, bankZ), "climb", harbor0);
        return;
      }
    }
    if (swimClimbDelay === 0 && diveDepth < 0.45 && !inMountainStream) {
      const hull = vessel.getHullBounds();
      const dx = waterAvatar.x - S.vessel.x;
      const dz = waterAvatar.z - S.vessel.z;
      const cos = Math.cos(S.vessel.heading);
      const sin = Math.sin(S.vessel.heading);
      const shipX = dx * cos + dz * sin;
      const shipZ = -dx * sin + dz * cos;
      const hullDistance = Math.hypot(shipX - clamp(shipX, hull.minX, hull.maxX), shipZ - clamp(shipZ, hull.minZ, hull.maxZ));
      if (!vessel.capsized && (S.vessel.stage > 0 || runawayBoard || canBoardSurfboardAt(waterAvatar.x, waterAvatar.z)) && hullDistance <= 1.5 && move.x * -dx + move.y * -dz > 0) {
        vessel.getCenterWorldPos(shipCenterPos);
        startCrossing(waterAvatar.clone(), shipCenterPos.clone(), "board");
        return;
      }
      let land = findIslandLanding(getAllSafeZones(), waterAvatar, 2.35, true);
      if (!land && !CENTRAL_CONTINENT_DEV_FOCUS) {
        const nat = proceduralTerrain.findNaturalBeachLanding(waterAvatar.x, waterAvatar.z, 3.0);
        if (nat) {
          land = {
            x: nat.x,
            y: nat.y,
            z: nat.z,
            island: {
              id: nat.id,
              position: { x: nat.x, z: nat.z },
              x: nat.x,
              z: nat.z,
              radius: 600,
              islandOffsetZ: 0,
              islandRadius: 600,
              name: "自然海岸大陆",
              isProceduralNaturalIsland: true,
            },
          };
        }
      }
      if (land && move.x * (land.x - waterAvatar.x) + move.y * (land.z - waterAvatar.z) > 0) {
        startCrossing(waterAvatar.clone(), new THREE.Vector3(land.x, land.y, land.z), "climb", land.island);
        return;
      }
    }
  }
  // OCEAN_DIVING_V1: vertical dive depth, 40s kid-friendly oxygen & gentle auto-surface
  const stAfter = CENTRAL_CONTINENT_V2_ENABLED ? sampleContinentStreamAt(waterAvatar.x, waterAvatar.z, 1.5) : null;
  const inStreamAfter = Boolean(stAfter?.inChannel && stAfter.waterY > 0.35);
  const seabedDepth = inStreamAfter
    ? Math.max(0.8, stAfter.depth)
    : underwater.sampleSeabedDepth(waterAvatar.x, waterAvatar.z);
  const maxDive = inStreamAfter
    ? Math.max(0, stAfter.depth - 0.55)
    : Math.max(0, Math.min(seabedDepth - 0.8, 12));
  const wantDown = (diveKeyDown || mobDiveDown) && !diveAutoSurface;
  const wantUp = diveKeyUp || mobDiveUp || diveAutoSurface;
  if (wantDown && maxDive > 0.35) {
    diveDepth = Math.min(maxDive, diveDepth + 2.8 * dt);
  } else if (wantUp) {
    diveDepth = Math.max(0, diveDepth - (diveAutoSurface ? 2.4 : 3.4) * dt);
  } else if (diveDepth > maxDive) {
    diveDepth = Math.max(0, maxDive);
  }
  const isDiving = diveDepth > 0.3;
  if (isDiving) {
    diveOxygen = Math.max(0, diveOxygen - dt);
    if (diveOxygen <= 0 && !diveAutoSurface) {
      diveAutoSurface = true;
      hud.showMoorTip("🫧 氧气用完啦，正在温柔浮回水面换气...", 2800);
    }
    diveExhaleT += dt;
    if (diveExhaleT >= 0.48) {
      diveExhaleT = 0;
      underwater.emitExhale(waterAvatar.x, waterAvatar.y + 0.55, waterAvatar.z, 3);
    }
    if (underwater.collectShellNear(waterAvatar.x, waterAvatar.y + 0.45, waterAvatar.z, 1.5)) {
      audio.play("plip");
      hud.toast(`🐚 拾取海底贝壳！（本次已收集 ${underwater.shellsCollected} 枚）`, "gold");
    }
  } else {
    diveOxygen = Math.min(DIVE_MAX_OXYGEN, diveOxygen + (DIVE_MAX_OXYGEN / 2) * dt);
    if (diveAutoSurface && diveOxygen >= 8) diveAutoSurface = false;
  }

  const surfaceWaterY = stAfter?.inChannel
    ? Math.max(waterHeightAt(waterAvatar.x, waterAvatar.z), stAfter.waterY)
    : waterHeightAt(waterAvatar.x, waterAvatar.z);
  waterAvatar.y = surfaceWaterY - 0.55 - diveDepth + Math.sin(water.time * (isDiving ? 2.8 : 5)) * 0.08;
  const yaw = moving ? Math.atan2(move.x, -move.y) : charLookYaw;
  player.updateWaterPose(dt, waterAvatar, yaw, moving, true, isDiving);
  if (S.vessel.stage === 0 && !runawayBoard && !vessel.capsized && !isDiving && !inStreamAfter) {
    // Tow surfboard gently on surf leash ~2.3m behind freestyle swimmer
    const targetBx = waterAvatar.x - Math.sin(yaw) * 2.3;
    const targetBz = waterAvatar.z + Math.cos(yaw) * 2.3;
    const followK = 1 - Math.exp(-3.4 * dt);
    S.vessel.x = lerp(S.vessel.x, targetBx, followK);
    S.vessel.z = lerp(S.vessel.z, targetBz, followK);
    S.vessel.heading = yaw;
    wrapVesselState(false);
    if (moving && Math.random() < 0.28) {
      effects.wakeEmit(waterAvatar.x, waterAvatar.y + 0.5, waterAvatar.z, yaw, 4.5, 0.25);
    }
  }
  rememberAvatar();
}

function waterMoveDirection(yaw) {
  const x = Number(Boolean(player.keys.d)) - Number(Boolean(player.keys.a));
  const z = Number(Boolean(player.keys.s)) - Number(Boolean(player.keys.w));
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  return swimHeading.set(x * cos - z * sin, x * sin + z * cos).normalize();
}

function rebuildVessel(stageIdx) {
  ensureVesselState();
  if (onIsland || swimming || crossing) boardVessel(true);
  const maxHp = economy.getVesselMaxHp(stageIdx);
  S.vessel.hp = maxHp;
  const info = vessel.buildStage(stageIdx);
  // Ensure boat NEVER spawns embedded inside an enlarged Safe Island or Sea Rock!
  const safeCol = oceanLife.resolveIslandCollision(S.vessel.x, S.vessel.z, 3.8 + stageIdx * 2.4);
  if (safeCol.hitIsland) {
    S.vessel.x = safeCol.x;
    S.vessel.z = safeCol.z;
    wrapVesselState(true);
  }
  vessel.setWorldTransform(S.vessel.x, S.vessel.z, S.vessel.heading);
  vessel.syncCrewVisuals(S.crew || []);
  player.setSpawn(info.playerSpot, info.walkBounds, info.extraZones);
  player.getWorldPos(playerWorldPos);
  casting.attachTo(playerWorldPos);
  rig.setAnchor(playerWorldPos, true);
  hud.updateVoyage(S.vessel.distance, stageIdx, isSailing, getSafeZoneAt(S.vessel.x, S.vessel.z), onIsland);
  hud.updateHullHp(S.vessel.hp, maxHp);
}

function grantSalvage(loots) {
  if (!loots.length) return;
  ensureVesselState();
  const maxHp = economy.getVesselMaxHp();
  const salvageBonus = economy.getCaptainAttributeEffects().salvageBonus;
  for (const l of loots) {
    const bonusMult = economy.rollSalvageMultiplier(salvageBonus);
    const addWood = (l.wood || 0) * bonusMult;
    const addRope = (l.rope || 0) * bonusMult;
    const addPart = (l.part || 0) * bonusMult;
    const addBarrel = (l.barrel || 0) * bonusMult;
    const addStone = (l.stone || 0) * bonusMult;
    S.materials.wood += addWood;
    S.materials.rope += addRope;
    S.materials.part += addPart;
    S.materials.barrel = (S.materials.barrel || 0) + addBarrel;
    S.materials.stone = (S.materials.stone || 0) + addStone;
    if (l.healHp > 0) {
      S.vessel.hp = Math.min(maxHp, (S.vessel.hp ?? maxHp) + l.healHp);
      hud.updateHullHp(S.vessel.hp, maxHp);
    }
    if (l.money > 0) {
      S.profile.money += l.money;
      S.stats.earned += l.money;
      events.emit("money", { money: S.profile.money, delta: l.money });
    }
    const bits = [];
    if (addBarrel) bits.push(`🛢️木桶+${addBarrel}(登岛可建/卖)`);
    if (l.healHp) bits.push(`❤️耐久+${l.healHp}`);
    if (addWood) bits.push(`🪵浮木+${addWood}`);
    if (addStone) bits.push(`🪨石料+${addStone}`);
    if (addRope) bits.push(`🧵绳索+${addRope}`);
    if (addPart) bits.push(`⚙️零件+${addPart}`);
    if (l.money) bits.push(`🪙+${l.money}`);
    const luckTag = bonusMult > 1 && (addWood || addRope || addPart || addBarrel || addStone) ? `（材料 ×${bonusMult}）` : "";
    audio.play("buy");
    if (addBarrel) hud.showMoorTip(`🛢️ 拾取海上木桶 +${addBarrel}${luckTag}（登岛后可造船/修船/出售）`);
    hud.toast(`拾取【${l.label}】${luckTag}：${bits.join(" · ")}`, "success");
  }
  events.emit("materials");
  saveGame();
}

function scoopNearbySalvage() {
  if (dragonBoss.arenaReturn) return;
  ensureVesselState();
  if (gclock.segment !== "night") {
    hud.toast("海上漂流物资只在【星夜】期间刷新！", "info");
    return;
  }
  const vz = getVoyageZone(S.vessel.distance);
  const picked = oceanLife.collectNear(S.vessel.x, S.vessel.z, 9.5, vz.maxFishSizeTier, true);
  if (picked.length) {
    grantSalvage(picked);
  } else {
    hud.toast("附近暂无可拾取的漂流物，掌舵靠近发光木箱/木桶吧！", "info");
  }
}

function syncOceanZone(silent = false) {
  ensureVesselState();
  const vz = getVoyageZone(S.vessel.distance);
  if (vz.id !== lastZoneId) {
    lastZoneId = vz.id;
    S.world.current = vz.locId;
    if (!S.world.unlocked.includes(vz.locId)) S.world.unlocked.push(vz.locId);
    water.setRegionPalette(Math.max(0, (vz.maxFishSizeTier || 1) - 1), !silent);
    water.setParams(vz.water, !silent);
    const loc = currentLoc();
    effects.setLocationAmbient(loc);
    audio.setAmbience(loc.ambience, gclock.segment);
    if (!silent) {
      const deepWarn = vz.maxFishSizeTier >= 4 ? " 传说深海巨鱼潜伏于此！" : "";
      hud.toast(`🌊 航行进入【${vz.name}】！${deepWarn}`, vz.maxFishSizeTier >= 3 ? "gold" : "success");
    }
  }
}

function toggleSail() {
  if (swimming && S.vessel.stage === 0 && !runawayBoard && !vessel.capsized) {
    if (canBoardSurfboardAt(waterAvatar.x, waterAvatar.z)) {
      S.vessel.x = waterAvatar.x;
      S.vessel.z = waterAvatar.z;
      S.vessel.heading = charLookYaw;
      S.vessel.moored = false;
      boardVessel(true);
      isSailing = true;
      shipSpeed = 6.5;
      audio.play('plip');
      effects.splash(waterAvatar, 1.0);
      hud.showMoorTip('🏄 已翻身上冲浪板！斜切浪坡、峰顶起跳可爆发加速！', 2600);
      saveGame();
    } else {
      hud.showMoorTip('🌊 岸边浪还不够高（需高于人物），自由泳游向大浪区再按 F 上板！', 2800);
    }
    return;
  }
  if (dragonBoss.arenaReturn || swimming || crossing || onIsland) {
    if (onIsland || swimming) hud.showMoorTip("回到船上后才能收放缆绳。");
    return;
  }
  if (paused || (!machine.is(Phase.IDLE) && !machine.is(Phase.BAG)) || vessel.capsized) return;
  const dock = getDockAt(S.vessel.x, S.vessel.z, S.vessel.stage);
  const nearRock = oceanLife.getNearFishingRock(S.vessel.x, S.vessel.z, S.vessel.stage);
  audio.init();
  if (S.vessel.moored) {
    S.vessel.moored = false;
    isSailing = true;
    fleetFishing.cancelRound();
    hud.showMoorTip("已解缆出航。");
  } else {
    const canOpenSea = fleetFishing.canStartInOpenSea(S.vessel.stage);
    if (!dock && (!nearRock || nearRock.occupiedBy) && !canOpenSea) {
      hud.showMoorTip("靠近可用的礁石或金色码头才能拴船。");
      return;
    }
    S.vessel.moored = true;
    isSailing = false;
    shipSpeed = 0;
    surfBonusSpeed = 0;
    const nearSchool = canOpenSea ? findNearestActiveSchool(S, S.vessel.x, S.vessel.z) : null;
    hud.showMoorTip(
      dock ? "已拴船。按空格或「跳跃」跳上码头。"
        : nearRock ? "礁石旁已拴船，可以钓鱼。"
        : nearSchool ? `⚓ 远洋渔轮已停泊在活跃鱼群旁（余量 ${nearSchool.remainingStock} 条），可直接下竿！`
        : "⚓ 远洋渔轮已在开放海域停稳，可直接抛竿或安排船员协同捕鱼！"
    );
  }
  audio.play("click");
  saveGame();
  if (machine.is(Phase.BAG)) machine.set(Phase.IDLE);
}

const capsizeBanner = document.getElementById("capsize-banner");

/** Checks if a hired crew member's legendary 【绝不沉船】 skill saves the ship right before capsizing! */
function trySaveFromCapsize(maxVesselHp) {
  const crewB = getCrewTeamBonuses(S.crew || []);
  if (crewB.unsinkable && unsinkableCd <= 0) {
    unsinkableCd = 25;
    S.vessel.hp = Math.max(1, Math.round(maxVesselHp * 0.2));
    vessel.rightVessel();
    hud.updateHullHp(S.vessel.hp, maxVesselHp);
    audio.play("buy");
    hud.toast("🛡️ 船员技能【绝不沉船】触发！强行锁血稳住船体避免沉没（冷却 25 秒）！", "gold");
    hud.showMoorTip("🛡️ 【绝不沉船】触发！船只免于沉没，快回岛修理或躲避风浪！");
    return true;
  }
  return false;
}

function rescueFromCapsize() {
  if (!vessel.capsized && !surfState.rescueRequired) return;
  if (surfState.rescueInProgress) return;
  surfState.rescueInProgress = true;
  try {
  audio.init();
  audio.play("click");
  const crewB = getCrewTeamBonuses(S.crew || []);
  const maxHp = economy.getVesselMaxHp();
  const alreadySettled = Boolean(S.surfRescue?.settled || surfState.capsizeSettled);
  S.vessel.hp = Math.max(Math.round(maxHp * 0.6), 20);

  let keepLootMsg = "";
  if (!alreadySettled) {
    if (crewB.salvageKeep) {
      const keepFishCount = Math.ceil(S.inventory.length * 0.6);
      S.inventory.splice(keepFishCount);
      keepLootMsg = " · 🛟【沉船保产】保住了全部物资与 60% 渔获！";
    } else {
      S.materials = { wood: 0, rope: 0, part: 0, barrel: 0, stone: 0 };
      S.inventory.length = 0;
    }
    if (!S.surfRescue) S.surfRescue = { pending: false, lastSafeIslandId: "harbor_0", settled: true };
    S.surfRescue.settled = true;
    surfState.capsizeSettled = true;
  }

  const prevCrew = Array.isArray(S.crew) ? [...S.crew] : [];
  let lostCrewCount = prevCrew.length;
  let savedCrewCount = 0;
  if (crewB.lifeboatSaves > 0 && prevCrew.length > 0) {
    // Prioritize keeping lifeboat skill holders first, up to lifeboatSaves!
    prevCrew.sort((a, b) => ((b.skills || []).includes("lifeboat") ? 1 : 0) - ((a.skills || []).includes("lifeboat") ? 1 : 0));
    S.crew = prevCrew.slice(0, crewB.lifeboatSaves);
    savedCrewCount = S.crew.length;
    lostCrewCount = prevCrew.length - savedCrewCount;
  } else {
    S.crew = [];
  }

  const targetId = S.surfRescue?.lastSafeIslandId || surfState.lastSafeIslandId || "harbor_0";
  const allSafe = getAllSafeZones();
  const targetZone = allSafe.find((z) => z.id === targetId) || allSafe.find((z) => z.id === "harbor_0") || allSafe[0];
  vessel.rightVessel();
  vessel.capsized = false;
  surfState.activeJump = null;
  surfState.combo = 0;
  surfState.speedBonus = 0;
  surfState.collisionCooldown = 0;
  surfState.phase = SurfPhase.RIDING;
  surfState.rescueRequired = false;
  surfState.capsizeSettled = false;
  if (S.surfRescue) {
    S.surfRescue.pending = false;
    S.surfRescue.settled = false;
  }
  surfAirborne = null;
  runawayBoard = null;
  capsizeBanner?.classList.add("hidden");
  vessel.syncCrewVisuals(S.crew);
  if (targetZone) {
    teleportToSafeIsland(targetZone, { allowDuringRescue: true });
  }
  lastZoneId = "";
  syncOceanZone(true);
  events.emit("materials");
  events.emit("inventory");
  hud.updateHullHp(S.vessel.hp, maxHp);
  const crewMsg =
    savedCrewCount > 0
      ? `🚤【救生领航】救回 ${savedCrewCount} 名船员${lostCrewCount > 0 ? `（失踪 ${lostCrewCount} 名）` : ""}`
      : lostCrewCount > 0
        ? `船上 ${lostCrewCount} 名雇佣船员全部丢失`
        : `已安全救援回【${targetZone?.name || "阳光岛"}】`;
  hud.showMoorTip(`🌊 救援完成！${crewMsg}${keepLootMsg}`, 4200);
  saveGame();
  } finally {
    surfState.rescueInProgress = false;
  }
}

document.getElementById("btn-rescue")?.addEventListener("click", rescueFromCapsize);

function travelTo(locId, silent = false) {
  const loc = LOCATION_BY_ID[locId] ?? LOCATION_BY_ID.lake;
  S.world.current = loc.id;
  bite.cancel();
  bobber.hide();
  if (fight.active) fight.end();
  const savedHp = silent ? S.vessel.hp : null;
  const savedAvatar = silent ? S.world.avatar : null;
  const legacyIsland = silent && !savedAvatar && S.world.onIsland ? getDockAt(S.vessel.x, S.vessel.z, S.vessel.stage) : null;
  S.world.avatar = null;
  isSailing = false;
  rebuildVessel(S.vessel?.stage ?? 0);
  if (savedHp > 0) S.vessel.hp = Math.min(savedHp, economy.getVesselMaxHp());
  if (S.vessel.moored == null) {
    S.vessel.moored = Boolean(getDockAt(S.vessel.x, S.vessel.z, S.vessel.stage) ||
      oceanLife.getNearFishingRock(S.vessel.x, S.vessel.z, S.vessel.stage));
  }
  const savedIsland = savedAvatar?.mode === "island" && getAllSafeZones().find(zone => zone.id === savedAvatar.islandId);
  // GAP-003: Decoupled Sunlight Island spawn for new saves (independent of legacy openingQuest.step)
  const startOnSunlight = !savedIsland && !legacyIsland && !savedAvatar;
  if (savedIsland || legacyIsland) {
    disembarkToIsland(savedIsland || legacyIsland, savedAvatar, true);
  } else if (startOnSunlight) {
    const harbor0 = getAllSafeZones().find((z) => z.id === "harbor_0");
    if (harbor0) {
      const spawnPos = CENTRAL_CONTINENT_V2_ENABLED
        ? { x: CONTINENT_PLAYER_SPAWN.x, y: CONTINENT_PLAYER_SPAWN.y, z: CONTINENT_PLAYER_SPAWN.z, yaw: CONTINENT_PLAYER_SPAWN.yaw }
        : SUNLIGHT_BLANK_FLAT_MODE
          ? { x: 0, y: FLAT_ISLAND_Y, z: -26, yaw: 0 }
          : { x: 0, y: 1.85, z: -14.5, yaw: 0 };
      disembarkToIsland(harbor0, spawnPos, true);
    }
  } else if (savedAvatar?.mode === "swim") {
    charLookYaw = savedAvatar.yaw || 0;
    enterSwimming(new THREE.Vector3(savedAvatar.x, waterHeightAt(savedAvatar.x, savedAvatar.z) - 0.55, savedAvatar.z), false);
  }
  lastZoneId = "";
  syncOceanZone(silent);
  hud.updateLocation();
  hud.updateVoyage(S.vessel?.distance ?? 0, S.vessel?.stage ?? 0, isSailing);
  events.emit("location", { id: loc.id });
  if (!silent) {
    saveGame();
    hud.toast(`当前海域：${getVoyageZone(S.vessel.distance).name}`);
  }
}

// ---------------------------------------------------------------------------
// pause (an overlay flag, not a phase — resuming never re-enters a phase)
// ---------------------------------------------------------------------------

// Interactive Sunlight Island seats: Tavern interior stools, Tavern terrace chairs, Plaza outdoor benches & Pier edges
function getSunlightSeats(islandZone) {
  if (!islandZone || islandZone.id !== "harbor_0" || SUNLIGHT_BLANK_FLAT_MODE) return [];
  const ix = islandZone.x ?? 0;
  const iz = (islandZone.z ?? 0) + (islandZone.islandOffsetZ ?? -54);
  const seats = [];

  // Helper to transform Tavern local coordinates dynamically from SUNLIGHT_LANDMARKS.teahouse to world space
  const thL = SUNLIGHT_LANDMARKS.teahouse;
  const thX = thL.x, thY = sampleSunlightTerrainHeight(thL.x, thL.z).y, thZ = thL.z, thRot = thL.rotY;
  const cosT = Math.cos(thRot), sinT = Math.sin(thRot);
  const addTavernSeat = (id, label, lx, ly, lz, localYaw) => {
    const rx = lx * cosT + lz * sinT;
    const rz = -lx * sinT + lz * cosT;
    seats.push({
      id,
      label,
      x: ix + thX + rx,
      y: thY + ly,
      z: iz + thZ + rz,
      yaw: localYaw - thRot,
    });
  };

  // 1. Tavern interior stools
  addTavernSeat("tavern_in_1", "海边小馆室内木凳", 2.0, 0.56, 1.4, -Math.PI * 0.5);
  addTavernSeat("tavern_in_2", "海边小馆室内木凳", 3.6, 0.56, 0.8, Math.PI * 0.5);
  // 2. Tavern outdoor terrace chairs
  addTavernSeat("tavern_out_1", "海边小馆露台木椅", 5.4, 0.52, 1.6, -Math.PI * 0.5);
  addTavernSeat("tavern_out_2", "海边小馆露台木椅", 7.4, 0.52, 1.6, Math.PI * 0.5);

  // 3. Asymmetric scenic plaza & hillside wooden benches (synced dynamically to SUNLIGHT_BENCHES!)
  for (const b of SUNLIGHT_BENCHES) {
    const by = sampleSunlightTerrainHeight(b.x, b.z).y;
    seats.push({ id: b.id, label: b.label, x: ix + b.x, y: by + 0.50, z: iz + b.z, yaw: b.sitYaw });
  }

  // 4. Pier edge sitting spots (PIER_Y = 1.30, main south pier z = 46.5..49.0)
  seats.push({ id: "pier_west", label: "码头西侧看海坐位", x: ix - 2.35, y: 1.30 + 0.18, z: iz + 46.2, yaw: Math.PI * 0.5 });
  seats.push({ id: "pier_east", label: "码头东侧看海坐位", x: ix + 2.35, y: 1.30 + 0.18, z: iz + 46.2, yaw: -Math.PI * 0.5 });
  seats.push({ id: "pier_tip", label: "码头左侧赏海坐位", x: ix - 2.35, y: 1.30 + 0.18, z: iz + 47.2, yaw: Math.PI });

  return seats;
}

function findNearestSeat(px, py, pz, islandZone, maxDist = 2.6) {
  const seats = getSunlightSeats(islandZone);
  let best = null;
  let bestD = maxDist;
  for (const s of seats) {
    const d = Math.hypot(s.x - px, s.z - pz);
    const dy = Math.abs(s.y - py);
    if (d < bestD && dy < 2.2) {
      bestD = d;
      best = { ...s, dist: d };
    }
  }
  return best;
}

/**
 * B5 fix: Single authoritative resolution between Seat (B sit/stand) and nearby Autonomous Resident (B talk),
 * shared by both bottom HUD prompt and B-key InteractionRouter so HUD and actual B action NEVER conflict.
 */
function resolveSeatOrResidentChoice(px, py, pz, islandZone, autonomyTarget) {
  if (player.isSitting) return { winner: "seat", seat: null };
  const seat = findNearestSeat(px, py, pz, islandZone, 2.6);
  const hasResident = autonomyTarget?.kind === "resident";
  if (!seat) return { winner: hasResident ? "resident" : "none", seat: null };
  if (!hasResident) return { winner: "seat", seat };
  const seatDist = Math.hypot(seat.x - px, seat.z - pz);
  const resDist = typeof autonomyTarget.dist === "number" ? autonomyTarget.dist : 2.6;
  if (seatDist <= 1.9 || seatDist <= resDist) {
    return { winner: "seat", seat };
  }
  return { winner: "resident", seat };
}

let paused = false;
window.__isWorldInputBlocked = () => Boolean(
  paused ||
  (typeof harborDialogue !== "undefined" && harborDialogue?.open) ||
  (typeof coopLobby !== "undefined" && coopLobby?.isOpen) ||
  (typeof illuminationModal !== "undefined" && illuminationModal?.isOpen) ||
  (typeof friendStealModal !== "undefined" && friendStealModal?.isOpen) ||
  (typeof adventure !== "undefined" && adventure?.open) ||
  (typeof duel !== "undefined" && duel?.open) ||
  (typeof harborBoard !== "undefined" && harborBoard?.open) ||
  (typeof creationUI !== "undefined" && creationUI?.active) ||
  (typeof magicBookModal !== "undefined" && magicBookModal?.isOpen) ||
  (typeof characterCustomUI !== "undefined" && characterCustomUI?.active) ||
  (typeof teahouseModal !== "undefined" && teahouseModal?.active) ||
  (typeof miningModal !== "undefined" && miningModal?.active) ||
  (typeof residentBoard !== "undefined" && residentBoard?.isOpen) ||
  (typeof wordBossUI !== "undefined" && wordBossUI?.active)
);

function setPaused(on) {
  if (paused === on) return;
  if (on && !isGameplayPhase(machine.current)) return;
  paused = on;
  if (on) {
    fight.setReeling(false);
    inputHeld = false;
    screens.showPause();
    saveGame();
  } else {
    screens.hideAll();
  }
}

// ---------------------------------------------------------------------------
// state machine
// ---------------------------------------------------------------------------

machine.register(Phase.MENU, {
  enter() {
    bite.cancel();
    bobber.hide();
    if (fight.active) fight.end();
    casting.setBend(0);
    casting.setLineTension(0);
    hud.hide();
    rig.setMode("menu");
    screens.showMenu(S.stats.catches > 0 || S.profile.money !== CONFIG.economy.startMoney || S.profile.level > 1);
  },
});

machine.register(Phase.IDLE, {
  enter() {
    screens.hideAll();
    shopUI.close();
    journalUI.close();
    mapUI.close();
    vesselUI.close();
    crewUI.close();
    document.getElementById("screen-bag")?.classList.add("hidden");
    bite.cancel();
    bobber.hide();
    casting.setBend(0);
    casting.setLineTension(0);
    rig.setMode("play");
    rig.setFocus(null);
    hud.show();
    hud.setClock(gclock.hours, gclock.segment);
  },
});

machine.register(Phase.CHARGING, {
  enter() {
    _castPressAt = performance.now();
    casting.beginCharge();
    audio.startFishingAbcSession({ combo: zoneCombo.streak });
    hud.showPower(true);
  },
  exit() {
    audio.stopFishingAbcSession();
    hud.showPower(false);
    rig.setFovPulse(0);
  },
});

machine.register(Phase.FLYING, {
  enter() {
    S.stats.casts += 1;
    audio.play("whoosh");
  },
});

machine.register(Phase.WAITING, {});

machine.register(Phase.BITE, {});

machine.register(Phase.REELING, {
  enter({ fish }) {
    bobber.hide();
    hud.showReel(true, fish);
    fight.start(fish, lastBobberPos.clone(), playerWorldPos.clone(), economy.getStats());
    fight.setReeling(inputHeld);
    rig.setFocus(fight.fishPoint);
    audio.play("hook");
  },
  exit() {
    rig.setFocus(null);
    casting.setBend(0);
    casting.setLineTension(0);
    hud.showReel(false);
  },
});

machine.register(Phase.CATCH, {});

machine.register(Phase.RETRIEVING, {
  enter() {
    bite.cancel();
    bobber.startRetrieve();
  },
});

machine.register(Phase.SHOP, {
  enter(data) {
    shopUI.open(data?.tab ?? "sell");
  },
  exit() {
    shopUI.close();
  },
});

machine.register(Phase.JOURNAL, {
  enter() {
    journalUI.open();
  },
  exit() {
    journalUI.close();
  },
});

machine.register(Phase.MAP, {
  enter() {
    mapUI.open();
  },
  exit() {
    mapUI.close();
  },
});

machine.register(Phase.VESSEL, {
  enter() {
    vesselUI.open();
  },
  exit() {
    vesselUI.close();
  },
});

machine.register(Phase.CREW, {
  enter() {
    const island = onIsland ? activeIslandZone || getSafeZoneAt(S.vessel.x, S.vessel.z) : null;
    crewUI.open(island);
  },
  exit() {
    crewUI.close();
  },
});

const bagIslandHooks = {
  onMineStone: () => mineSeaRockStone(),
  onBuildIsland: (rockLm) => buildCustomIslandAtRock(rockLm),
  onImproveIsland: improveFrontierIsland,
  onStartCrewRound: () => startCrewOnlyFishingRound(),
};

let bagOpenCount = 0;

function recordBagInteraction() {
  bagOpenCount += 1;
  document.getElementById("bag-secret-console")?.classList.toggle("hidden", bagOpenCount < 10);
}

function renderCurrentBag() {
  const zone = activeIslandZone || getSafeZoneAt(S.vessel.x, S.vessel.z);
  const rock = swimming || crossing || onIsland ? null : oceanLife.getNearFishingRock(S.vessel.x, S.vessel.z, S.vessel.stage);
  hud.renderBag(zone, isSailing, onIsland, rock, bagIslandHooks);
}

function grantCheatBossGold() {
  const amt = 100000;
  S.profile.money += amt;
  S.stats.earned += amt;
  events.emit("money", { money: S.profile.money, delta: amt });
  saveGame();
  audio.init();
  audio.play("buy");
  if (machine.is(Phase.BAG)) renderCurrentBag();
}

machine.register(Phase.BAG, {
  enter() {
    recordBagInteraction();
    hud.selectBagTab("actions");
    renderCurrentBag();
    document.getElementById("screen-bag")?.classList.remove("hidden");
  },
  exit() {
    document.getElementById("screen-bag")?.classList.add("hidden");
  },
});

machine.register(Phase.RECRUIT, {
  enter(recruit) {
    recordBagInteraction();
    hud.showRecruit(recruit, (hired) => {
      oceanLife.markNpcHired(hired.id);
      vessel.syncCrewVisuals(S.crew || []);
      nearIslandNpc = null;
      machine.set(Phase.IDLE);
    }, () => {
      machine.set(Phase.IDLE);
      duel.show();
    });
  },
  exit() {
    hud.hideRecruit();
  },
});

function openNearbyRecruit() {
  if (paused || !onIsland || localDuel() || !machine.is(Phase.IDLE)) return false;
  const npc = oceanLife.getNearestIslandNpc(playerWorldPos.x, playerWorldPos.z, 2.6);
  if (!npc?.recruit || npc.recruit.hired) return false;
  audio.init();
  audio.playNpcVoice("angler", npc.recruit.skinIdx ?? 0);
  machine.set(Phase.RECRUIT, npc.recruit);
  return true;
}

// ---------------------------------------------------------------------------
// gameplay event wiring
// ---------------------------------------------------------------------------

const lastBobberPos = new THREE.Vector3();

let lastCastDepthM = 8;

events.on("bobber:landed", () => {
  // Hooks landing on dry island land, pier planks, or sea rocks CANNOT catch fish — auto-retrieve!
  if (oceanLife.isPointOnLand(bobber.surfacePoint.x, bobber.surfacePoint.z)) {
    audio.play("click");
    hud.showMoorTip("🌊 鱼钩落在了陆地/礁石上，请瞄准大海抛竿！");
    machine.set(Phase.RETRIEVING);
    return;
  }
  const depthM = lastCastDepthM;
  const zone = depthM <= 14 ? "shallow" : depthM <= 30 ? "mid" : "deep";
  audio.play("splash", { strength: 0.9 });
  hud.setZone(`${CONFIG.zones.labels[zone]} · 鱼钩下潜 ${depthM} 米`);
  castReef = !onIsland && S.vessel.moored
    ? oceanLife.getNearFishingRock(S.vessel.x, S.vessel.z, S.vessel.stage)?.reefProfile ?? null : null;
  bite.begin(zone);
  machine.set(Phase.WAITING);
});

events.on("bobber:retrieved", () => {
  machine.set(Phase.IDLE);
});

events.on("bite:nibble", () => {
  audio.play("plip");
  effects.ripple(bobber.surfacePoint, 1.7, 0.9);
});

events.on("bite:start", () => {
  lastBobberPos.copy(bobber.surfacePoint);
  audio.play("bite");
  hud.shake();
  rig.addShake(0.3);
  effects.splash(bobber.surfacePoint, 0.85);
  effects.splashCrown?.(bobber.surfacePoint, 0.8);
  effects.ripple(bobber.surfacePoint, 2.5, 1.0);
  machine.set(Phase.BITE);
});

events.on("bite:missed", () => {
  hud.toast("慢了一步，鱼儿吐钩游走了…", "warn");
  audio.play("escape");
  machine.set(Phase.WAITING);
});

events.on("bite:hooked", ({ fish }) => {
  lastBobberPos.copy(bobber.surfacePoint);
  machine.set(Phase.REELING, { fish });
});

events.on("fight:update", (data) => {
  hud.updateFight(data);
  casting.setLineTension(data.tension / 100);
  casting.setBend(0.25 + (data.tension / 100) * 0.75);
  player.setStrain(data.tension / 100);
  if (data.surge === "active") rig.addShake(0.018);
});

events.on("fight:snap", ({ fish } = {}) => {
  S.stats.snaps += 1;
  audio.play("snap");
  hud.shake();
  rig.addShake(0.5);
  if (fish?.isDragonBoss) {
    failFinalStage("恶龙挣断了鱼线！");
    return;
  }
  if (fish?.isSeaMonster) {
    settleSeaMonsterFishingFailure(fish, "LINE_SNAPPED", { seaMonsterWorld });
    zoneCombo.reset();
    hud.toast(`💥 ${fish.name}挣断了鱼线！已恢复海域巡游，随时可再次挑战。`, "warn");
    machine.set(Phase.IDLE);
    return;
  }
  zoneCombo.reset();
  fleetFishing.markPlayerFinished();
  hud.toast("啪！鱼线张力过高断开了，大鱼逃走了！", "warn");
  machine.set(Phase.IDLE);
});

events.on("fight:escape", ({ fish, reason }) => {
  audio.play("escape");
  if (fish?.isDragonBoss) {
    failFinalStage(reason || "恶龙挣脱逃走了！");
    return;
  }
  if (fish?.isSeaMonster) {
    settleSeaMonsterFishingFailure(fish, "ESCAPED", { seaMonsterWorld });
    zoneCombo.reset();
    hud.toast(`🌊 ${fish.name}甩钩逃脱，已恢复正常巡游状态。`, "warn");
    machine.set(Phase.IDLE);
    return;
  }
  zoneCombo.reset();
  fleetFishing.markPlayerFinished();
  hud.toast(reason, "warn");
  machine.set(Phase.IDLE);
});

events.on("fight:dragonPhase1Done", () => {
  startFinalPhase2Escape();
});

events.on("fight:landed", ({ fish }) => {
  if (fish?.isSeaMonster) {
    const mRes = settleSeaMonsterFishingCatch(S, fish, worldRuntime, {
      eventId: `mcatch_${fish.encounterId || Date.now()}`,
      seaMonsterWorld,
    });
    player.setStrain(0);
    player.celebrate();
    if (mRes?.ok && !mRes.duplicate) {
      const rw = mRes.result?.reward || mRes.reward || {};
      hud.toast(`🏆 征服海怪【${fish.name}】！获得石料 +${rw.stone || 0}、基岩 +${rw.bedrock || 0}、金币 +${rw.gold || 0}`, "gold");
      saveGame();
    }
    machine.set(Phase.IDLE);
    return;
  }
  const source = fish.reefCatch;
  let readyToReturn = false;
  if (source) {
    const stock = S.reefLetterFish[source.reefId] ??= { sea: source.sea, counts: {} };
    stock.counts[source.letter] = (stock.counts[source.letter] ?? 0) + 1;
    if (S.islandQuest.stage === "collect" && starterFishCount(S.reefLetterFish) >= ISLAND_QUEST_GOAL) {
      S.islandQuest.stage = "return";
      if (S.frontier.step === "fish") S.frontier.step = "sell";
      readyToReturn = true;
    }
  }
  fish.origin = source ? castReef : islandOrigin(onIsland ? activeIslandZone : null);
  if (fish.origin) {
    const { id, name, x, z, kind } = fish.origin;
    fish.origin = { id, name, x, z, kind };
    recordFishingReport(fish.origin, fish, "你", true);
  }
  const isFirstFTutorialCatch = Boolean(S.openingQuest?.step === "f_fish" && !S.openingQuest.fCaught);
  if (isFirstFTutorialCatch) {
    fish.letter = "F";
  }
  tagContractCatch(fish);
  const duelResult = duel.record(fish, onIsland ? activeIslandZone : null);
  fleetFishing.markPlayerFinished();
  const streak = zoneCombo.recordSuccess(castLetterIndex, currentFishingSiteId());
  const landedSchool = findNearestActiveSchool(S, S.vessel.x, S.vessel.z);
  if (landedSchool && !duelResult.hold) {
    consumeFishSchoolStock(landedSchool, 1);
  }
  const result = economy.registerCatch(fish, { hold: duelResult.hold });
  result.hold = duelResult.hold;
  if (!duelResult.hold) {
    const schoolMult = landedSchool ? 2 : 1;
    const multiN = rollMultiFishCount(streak, 0) * schoolMult;
    if (landedSchool && multiN >= 2) {
      hud.toast(`🐟 活跃鱼群双倍加成！捕获数量再 ×2（本次共 ${multiN} 条）`, "gold");
    }
    if (multiN > 1) {
      const extraFish = rollIndependentRodCatches(bite.getEnv(), multiN - 1);
      const extraRes = [result];
      if (landedSchool) consumeFishSchoolStock(landedSchool, extraFish.length);
      for (const ef of extraFish) {
        const er = economy.registerFleetFish(ef, { skipSave: true });
        grantCreationKnowledgeFromCatch(S, ef.speciesId, {
          letter: ef.letter,
          knowledgeResult: er?.knowledge,
          eventId: `catch_multi_${ef.speciesId}_${ef.letter || "X"}_${Date.now()}`,
        });
        extraRes.push(er);
      }
      events.emit("inventory");
      saveGame();
      const sum = summarizeFleetDiscoveries(extraRes);
      const zoneCh = (LETTERS[castLetterIndex] || "").toUpperCase();
      hud.toast(`🎯 ${zoneCh}区 ${streak} 连击 · 一竿收获 ${multiN} 条独立海鱼！${sum?.hasMilestones ? " " + sum.summaryText : ""}`, "gold");
    }
  }
  if (duelResult.result) {
    const verdict = duelResult.result.verdict;
    hud.toast(verdict > 0 ? "钓鱼 PK 获胜！对手最重的鱼归你。" : verdict < 0
      ? "钓鱼 PK 结束。你最重的鱼交给了对手。" : "钓鱼 PK 同重平局。", "gold");
  }
  result.duel = Boolean(localDuel());
  updateContractCourse();
  if (source && adventure.waypoint?.id === source.reefId && !S.adventure.cat.islandId &&
      needsCatIngredient(S)?.source.id !== source.reefId &&
      !CONSTRUCTION_SITES.some(site => site.jobs[S.adventure.jobs[site.id]?.active]?.reefId === source.reefId)) {
    adventure.waypoint = null;
  }
  if (readyToReturn) adventure.waypoint = null;
  if (readyToReturn) hud.toast("已钓满 5 条 a 属性鱼，回阳光岛交给岛主。", "success");
  player.setStrain(0);
  player.celebrate();
  rig.addShake(0.25);
  // GP-GAP-002: Grant permanent creation knowledge ONLY when real caught letters complete
  // species vocabulary words (or whole deep-sea expression on deep-sea catch).
  const ckCatch = grantCreationKnowledgeFromCatch(S, fish.speciesId, {
    letter: fish.letter,
    knowledgeResult: result?.knowledge,
    eventId: `catch_${fish.speciesId}_${fish.letter || "X"}_${Date.now()}`,
  });
  // GAMEPLAY_03 (GP-GAP-003): Bridge real authoritative fishing catch into Island Guardian WORD_FISHING
  const committedCatchEvt = createCommittedCatchEvent(fish, { actorId: "local_player" });
  const localAuth = { getAuthenticatedActor: () => ({ id: "local_player" }) };
  const gResultsRaw = dispatchCommittedCatchToGuardians(committedCatchEvt, worldRuntime, localAuth);
  const gResults = Array.isArray(gResultsRaw)
    ? gResultsRaw
    : (gResultsRaw && typeof gResultsRaw === "object" ? [gResultsRaw] : []);
  for (const gr of gResults) {
    if (gr?.ok && !gr.duplicate && (gr.matched || gr.consumed)) {
      if (gr.allWordsDone) {
        const comp = completeGuardianChallenge(
          { guardianId: gr.guardianId, eventId: `gwin_${committedCatchEvt.eventId}` },
          localAuth,
          worldRuntime,
          S
        );
        if (comp?.ok) {
          hud.toast("🏝️ 守岛海怪挑战全部完成！已获得岛屿开发权与最终恶龙线索！", "gold");
          const eaGuard = evaluateEpicAchievements(S, { eventId: `ea_guard_${committedCatchEvt.eventId}`, source: "GUARDIAN_CLEAR", guardianCompleted: true });
          for (const a of eaGuard.newlyUnlocked) hud.toast(`🏆 史诗成就达成：【${a.title}】+${a.rewardGold} 金币！`, "gold");
          saveGame();
          continue;
        }
      }
      hud.toast(`🔤 守岛单词捕鱼进度推进（字母 ${committedCatchEvt.letter}）！`, "gold");
    }
  }
  const eaCatch = evaluateEpicAchievements(S, {
    eventId: `ea_catch_${committedCatchEvt.eventId}`,
    source: "REAL_CATCH",
    fish,
  });
  for (const a of eaCatch.newlyUnlocked) {
    hud.toast(`🏆 史诗成就达成：【${a.title}】+${a.rewardGold} 金币！`, "gold");
  }
  if (ckCatch.granted.length > 0) {
    hud.toast(`📖 拼词完成，习得永久英语造物知识：${ckCatch.granted.join(" / ")}`, "gold");
  }
  if (S.openingQuest?.step === "f_fish" && !S.openingQuest.fCaught) {
    fish.letter = "F";
    S.openingQuest.fTalked = true;
    S.openingQuest.fCaught = true;
    hud.toast("✨ 钓到 F 属性字母鱼！跟着金色箭头回【! 阳光岛主】按 B 领取冲浪板！", "gold");
    saveGame();
  }
  if (S.openingQuest?.step === "build_island" && !S.openingQuest.appleFishCaught &&
      Math.hypot(S.vessel.x, S.vessel.z + 148) <= 58) {
    fish.letter = "A";
    S.openingQuest.appleFishCaught = true;
    const hasStone = (S.materials?.stone || 0) >= 1 || Boolean(S.openingQuest.appleStoneReady);
    hud.toast(hasStone
      ? "🍎 钓到最后 1 条 A 属性鱼！石料也已凑齐 3000/3000，靠近 Apple 岛工地按 B 正式建成 Apple 岛！"
      : "🍎 钓到最后 1 条 A 属性鱼！再去工地旁发光石礁按 B 补采最后 1 块石头（2999→3000）即可建成 Apple 岛！", "gold");
    saveGame();
  }
  machine.set(Phase.CATCH);
  const openKnowledgeForFish = (speciesId, hiLetter, captainTutorial = false) => {
    machine.set(Phase.JOURNAL);
    journalUI.open({ speciesId, highlightLetter: hiLetter, captainTutorial });
  };
  catchCard.show(
    fish,
    result,
    () => {
      ensureFishKnowledgeState(S);
      if (isFirstFTutorialCatch && !S.knowledgeMeta.tutorialOpened) {
        S.knowledgeMeta.tutorialOpened = true;
        S.knowledgeMeta.introSeen = true;
        saveGame();
        openKnowledgeForFish(fish.speciesId, "F", true);
        return;
      }
      machine.set(Phase.IDLE);
    },
    (speciesId, hiLetter) => openKnowledgeForFish(speciesId, hiLetter, false)
  );
});

events.on("gear", () => {
  casting.castMult = economy.getStats().castMult;
});
casting.castMult = economy.getStats().castMult;

// ---------------------------------------------------------------------------
// input
// ---------------------------------------------------------------------------

let inputHeld = false;
let waitingHoldT = 0;
let eHeld = false;

// Mouse controls:
// - Normal mouse movement (cursor/pointer) steers the ship bow OR turns the character!
// - Hold RIGHT Mouse Button (button 2) = pure 3rd-person 360° camera free-look (does NOT turn the ship bow or character!)
let rmbOrbitDragging = false;
let camOrbitYaw = 0;
let lastCharacterFacingYaw = Math.PI;
let lastCastValidation = null;
let camOrbitPitch = 0;

function wrapOrbitYaw(yaw) {
  return Math.atan2(Math.sin(yaw), Math.cos(yaw));
}
let charLookYaw = 0;
let lastMouseX = null;
let lastMouseY = null;

let waveBoostT = 0;
let waveBoostCd = 0;
let _lastMaxFwdSpeed = 48;
let _bossFlyActive = false;
let _bossFlyAlt = 0;
let _bossFlyAirborne = false;
let islandHitCd = 0;
let boatHitCd = 0;
let surfboardHitCd = 0;

function jumpPlayer(inputEvent = { isNewPress: true, repeat: false }) {
  if (paused || harborDialogue.open || adventure.open || harborBoard.open || localDuel() || vessel.capsized || surfState.rescueRequired || !machine.is(Phase.IDLE) || crossing || swimming) return;
  if (surfState.activeJump) {
    const armed = handleAirborneJumpPress(surfState, inputEvent);
    if (armed) {
      audio.init();
      audio.play("plip");
    }
    return;
  }
  if (dragonBoss.arenaReturn || dragonBoss.finalMode !== "none" || player.jumpY > 0.03) {
    player.hop();
    return;
  }
  const from = player.getWorldPos(new THREE.Vector3());
  const yaw = onIsland ? charLookYaw : S.vessel.heading + charLookYaw;
  const move = waterMoveDirection(yaw);
  const hasDirection = move.lengthSq() > 0;
  if (!hasDirection) move.set(Math.sin(yaw), -Math.cos(yaw));
  if (!onIsland) {
    const land = findIslandLanding(getAllSafeZones(), from, 7.6);
    if (land && Math.abs(shipSpeed) < 9) {
      startCrossing(from, new THREE.Vector3(land.x, land.y, land.z), "jump", land.island);
      return;
    }
    if (S.vessel.stage === 0 && isSailing) {
      const crestInfo = sampleLocalCrest({
        x: S.vessel.x,
        z: S.vessel.z,
        time: water.time,
        waveField: sharedWaveField,
      });
      const isStationary = canStartStationaryStack({
        stage: S.vessel.stage,
        shipSpeed,
        forwardInput: Boolean(player.keys.w || player.keys.s),
      });
      if (isStationary) {
        surfState.stationaryStackMode = true;
        surfState.stackCount = 1;
        surfState.totalStackedSpins = 0;
        surfState.stationaryReleaseTimer = 0;
        surfState.stackedBurstSpeed = computeStationaryStackBurstSpeed(1, 0);
        surfState.combo = 1;
        surfState.activeJump = createSurfJump({
          id: surfState.nextJumpId++,
          speed: 0,
          heading: S.vessel.heading,
          boardBottomY: crestInfo.height + 0.06,
          launchVelocity: getStationaryStackLaunchVelocity(1),
          fromCrest: true,
          stationaryStackMode: true,
          stackCount: 1,
          stackedBurstSpeed: surfState.stackedBurstSpeed,
        });
      } else {
        const launchParams = getLaunchParameters({
          speed: Math.max(shipSpeed, 7.2),
          crestScore: crestInfo.crestScore,
          validatedSpeedLimit: SURF_CONFIG.physics.maxSafeSurfSpeed,
        });
        surfState.activeJump = createSurfJump({
          id: surfState.nextJumpId++,
          speed: launchParams.launchSpeed,
          heading: S.vessel.heading,
          boardBottomY: crestInfo.height + 0.06,
          launchVelocity: launchParams.jumpVelocity,
          fromCrest: launchParams.fromCrest,
        });
      }
      surfState.phase = SurfPhase.AIR_ASCENDING;
      surfAirborne = surfState.activeJump;
      audio.init();
      audio.play("hook");
      effects.splash(new THREE.Vector3(S.vessel.x, crestInfo.height + 0.15, S.vessel.z), isStationary ? 0.9 : (surfState.activeJump.fromCrest ? 1.15 : 0.75));
      return;
    }
    if (!hasDirection || (isSailing && !player.keys.a && !player.keys.d && !player.keys.s)) {
      player.hop();
      return;
    }
    const probe = vessel.tiltPivot.worldToLocal(new THREE.Vector3(from.x + move.x * 2.2, from.y, from.z + move.y * 2.2));
    const hull = vessel.getHullBounds();
    if (probe.x >= hull.minX && probe.x <= hull.maxX && probe.z >= hull.minZ && probe.z <= hull.maxZ) {
      player.hop();
      return;
    }
  } else {
    vessel.getCenterWorldPos(shipCenterPos);
    const dx = shipCenterPos.x - from.x;
    const dz = shipCenterPos.z - from.z;
    if (!vessel.capsized && Math.hypot(dx, dz) < 7.6 && move.x * dx + move.y * dz > 0.4 &&
        shipCenterPos.y - from.y < 2.15) {
      startCrossing(from, shipCenterPos.clone(), "board");
      return;
    }
    // Space on island is pure jump (water entry is dedicated to G key via enterWaterWithG)
    player.hop();
    return;
  }
  const target = from.clone().add(new THREE.Vector3(move.x * 3.3, 0, move.y * 3.3));
  target.y = waterHeightAt(target.x, target.z) - 0.55;
  startCrossing(from, target, "splash");
}

function enterWaterWithG() {
  if (paused || harborDialogue.open || adventure.open || harborBoard.open || localDuel() || vessel.capsized || surfState.rescueRequired || !machine.is(Phase.IDLE) || crossing || swimming) return;
  const from = player.getWorldPos(new THREE.Vector3());
  const yaw = onIsland ? charLookYaw : S.vessel.heading + charLookYaw;
  const dirX = Math.sin(yaw);
  const dirZ = -Math.cos(yaw);
  let target = null;

  if (onIsland) {
    // If standing inside or right beside the mountain stream, pressing G splashes straight into the stream!
    if (activeIslandZone?.id === "harbor_0" && CENTRAL_CONTINENT_V2_ENABLED) {
      const nearStream = sampleContinentStreamAt(from.x, from.z, 9.0);
      if (nearStream) {
        const wy = Math.max(waterHeightAt(nearStream.centerX, nearStream.centerZ), nearStream.waterY) - 0.55;
        target = new THREE.Vector3(nearStream.centerX, wy, nearStream.centerZ);
      }
    }
    const maxLookSearch = activeIslandZone?.id === "harbor_0" && CENTRAL_CONTINENT_V2_ENABLED ? 110.0 : 72.0;
    for (let dist = 2.0; !target && dist <= maxLookSearch; dist += 1.5) {
      const tx = from.x + dirX * dist;
      const tz = from.z + dirZ * dist;
      if (!oceanLife.isPointOnLand(tx, tz)) {
        const stHit = CENTRAL_CONTINENT_V2_ENABLED ? sampleContinentStreamAt(tx, tz, 1.5) : null;
        if (stHit?.inChannel) {
          const wy = Math.max(waterHeightAt(stHit.centerX, stHit.centerZ), stHit.waterY) - 0.55;
          target = new THREE.Vector3(stHit.centerX, wy, stHit.centerZ);
        } else {
          const wx = tx + dirX * 2.5;
          const wz = tz + dirZ * 2.5;
          target = new THREE.Vector3(wx, waterHeightAt(wx, wz) - 0.55, wz);
        }
        break;
      }
    }
    if (!target && activeIslandZone?.id === "harbor_0" && CENTRAL_CONTINENT_V2_ENABLED) {
      // Steepest-descent march along continent coastline SDF straight to the nearest clear ocean bay!
      let px = from.x;
      let pz = from.z;
      for (let step = 0; step < 36; step++) {
        const sd = sampleContinentCoastSignedDist(px, pz);
        if (sd >= 4.2) break;
        const grad = sampleContinentCoastGradient(px, pz);
        const hop = Math.max(4.5, Math.min(48.0, -sd * 0.72 + 5.5));
        px += grad.nx * hop;
        pz += grad.nz * hop;
      }
      target = new THREE.Vector3(px, waterHeightAt(px, pz) - 0.55, pz);
    }
    if (!target && activeIslandZone) {
      const icZ = activeIslandZone.z + (activeIslandZone.islandOffsetZ ?? -54);
      const dx = from.x - activeIslandZone.x;
      const dz = from.z - icZ;
      const ang = Math.hypot(dx, dz) > 0.1 ? Math.atan2(dz, dx) : Math.PI * 0.5;
      const outR = (activeIslandZone.id === "harbor_0" ? sampleSunlightCoastRadius(ang) : (activeIslandZone.islandR ?? 20)) + 4.5;
      const tx = activeIslandZone.x + Math.cos(ang) * outR;
      const tz = icZ + Math.sin(ang) * outR;
      target = new THREE.Vector3(tx, waterHeightAt(tx, tz) - 0.55, tz);
    }
  } else {
    const tx = from.x + dirX * 3.8;
    const tz = from.z + dirZ * 3.8;
    target = new THREE.Vector3(tx, waterHeightAt(tx, tz) - 0.55, tz);
  }

  if (!target) return;
  audio.init();
  const jumpDist = Math.hypot(target.x - from.x, target.z - from.z);
  if (jumpDist <= 14.0) {
    startCrossing(from, target, "swim");
  } else {
    charLookYaw = Math.atan2(target.x - from.x, from.z - target.z);
    enterSwimming(target, true);
  }
}

function boostSailing() {
  if (paused || vessel.capsized || !isSailing || !machine.is(Phase.IDLE) || waveBoostCd > 0) return;
  audio.init();
  waveBoostT = 1.25;
  waveBoostCd = 3.8;
  audio.play("whoosh");
  rig.addShake(0.22);
}

function cancelFishing() {
  if (paused || !machine.is(Phase.CHARGING, Phase.FLYING, Phase.WAITING, Phase.BITE, Phase.REELING)) return false;
  inputHeld = false;
  eHeld = false;
  waitingHoldT = 0;
  audio.play("click");
  if (machine.is(Phase.CHARGING)) {
    casting.cancelCharge();
    machine.set(Phase.IDLE);
  } else if (machine.is(Phase.REELING)) {
    fight.end();
    player.setStrain(0);
    if (dragonBoss.finalMode === "phase1_reel") failFinalStage("已结束本次恶龙垂钓。");
    else machine.set(Phase.IDLE);
  } else {
    machine.set(Phase.RETRIEVING);
  }
  return true;
}

function pressDown(source = "mouse") {
  if (paused || swimming || crossing || harborDialogue.open || adventure.open || duel.open || harborBoard.open) return;
  audio.init();
  switch (machine.current) {
    case Phase.IDLE: {
      if (vessel.capsized) return;
      if (isSailing || (source !== "e" && source !== "mouse")) return;
      const zone = getSafeZoneAt(S.vessel.x, S.vessel.z);
      if (onIsland && activeIslandZone) {
        if (localDuel() && (duel.finishTime > 0 || S.fishingDuel.active?.count >= 10)) {
          hud.showMoorTip("已钓满 10 条，等对手称重。");
          return;
        }
        machine.set(Phase.CHARGING);
        return;
      }

      const nearRock = oceanLife.getNearFishingRock(S.vessel.x, S.vessel.z, S.vessel.stage);
      const canOpenSea = !onIsland && !zone && fleetFishing.canStartInOpenSea(S.vessel.stage);
      if (onIsland || zone || (!nearRock && !canOpenSea)) {
        audio.play("error");
        hud.showMoorTip("🎣 可在岛屿岸边抛竿，也可以在青环礁石拴船垂钓（4阶远洋渔轮支持开放海域任意位置下竿）。", 3200);
        return;
      }
      if (nearRock?.occupiedBy) {
        const occ = nearRock.occupiedBy;
        audio.play("error");
        hud.showMoorTip(`🚫 该礁石已被【${occ.name}】占领钓鱼中（${occ.catches}/${occ.capacity}条），等其钓满离开后再来！`, 3400);
        return;
      }
      if (!fleetFishing.activeRound && Array.isArray(S.crew) && S.crew.length > 0 && !onIsland) {
        fleetFishing.startRound({
          vesselStage: S.vessel.stage,
          fishingSiteId: currentFishingSiteId(),
          seaId: currentLoc().id,
          crew: S.crew || [],
          playerParticipating: true,
        });
      }
      machine.set(Phase.CHARGING);
      break;
    }
    case Phase.BITE:
      bite.hookAttempt();
      break;
    case Phase.REELING:
      fight.setReeling(true);
      break;
    default:
      break;
  }
}

function validateCastLandingPoint(origin, velocity) {
  const g = CONFIG.cast?.gravity ?? 9.8;
  const vy = velocity?.y ?? 0;
  const h0 = Math.max(0, origin?.y ?? 0);
  const disc = vy * vy + 2 * g * h0;
  const tFlight = disc >= 0 ? (vy + Math.sqrt(disc)) / g : 0;
  const landX = (origin?.x ?? 0) + (velocity?.x ?? 0) * tFlight;
  const landZ = (origin?.z ?? 0) + (velocity?.z ?? 0) * tFlight;

  if (CENTRAL_CONTINENT_V2_ENABLED) {
    if (sampleContinentCoastSignedDist(landX, landZ) <= 0.15) {
      return { valid: false, reason: "SOLID_LAND_SUNLIGHT", landX, landZ };
    }
  } else {
    const localSunZ = landZ - (-54);
    if (Math.hypot(landX, localSunZ) <= 52) {
      const gSun = sampleSunlightGround({ x: landX, z: localSunZ });
      if (gSun.valid) {
        return { valid: false, reason: "SOLID_LAND_SUNLIGHT", landX, landZ };
      }
    }
  }
  for (const sz of getAllSafeZones()) {
    if (sz.id === "harbor_0") continue;
    const cz = sz.z + (sz.islandOffsetZ ?? -25);
    const ir = sz.islandR ?? 15;
    if (Math.hypot(landX - sz.x, landZ - cz) <= ir + 0.8) {
      return { valid: false, reason: "SOLID_LAND_ISLAND", islandId: sz.id, landX, landZ };
    }
  }
  return { valid: true, reason: "OPEN_WATER", landX, landZ };
}

function pressUp() {
  if (paused) return;
  switch (machine.current) {
    case Phase.CHARGING: {
      const rawPower = casting.endCharge();
      const quickTap = (performance.now() - _castPressAt) < 180;
      const power = quickTap ? (0.12 + Math.random() * 0.85) : rawPower;
      const abcSnap = audio.getFishingAbcClockState();
      castLetterIndex = quickTap ? Math.floor(Math.random() * LETTERS.length) : abcSnap.letterIndex;
      const layerInfo = resolveCastDepthLayer(power);
      castDepthLayer = layerInfo.id;
      audio.stopFishingAbcSession();
      if (quickTap) {
        hud.showMoorTip(`🎲 随机快钓甩钩！【${layerInfo.label}】字母 [${LETTERS[castLetterIndex].toUpperCase()}]`, 2200);
      }
      const stats = economy.getStats();
      lastCastDepthM = Math.max(2, Math.round(2 + power * (stats.maxDepthM - 2)));
      const { origin, velocity } = casting.computeLaunch(power, stats.castMult);
      const castCheck = validateCastLandingPoint(origin, velocity);
      lastCastValidation = { ...castCheck, abcLetter: abcSnap.letter, abcSec: abcSnap.currentSec, ts: Date.now() };
      if (!castCheck.valid) {
        machine.set(Phase.IDLE);
        hud.toast("⚠️ 落点位于陆地或障碍物上，请面朝开阔海面再抛竿！", "warn");
        break;
      }
      bobber.launch(origin, velocity, playerWorldPos.clone(), lastCastDepthM);
      machine.set(Phase.FLYING);
      break;
    }
    case Phase.REELING:
      fight.setReeling(false);
      break;
    default:
      break;
  }
}

let rmbFreeCursor = false;
const camHintEl = document.getElementById("hud-cam-hint");
function updateCamLockHint() {
  if (!camHintEl) return;
  const locked = Boolean(document.pointerLockElement);
  camHintEl.textContent = locked
    ? "🔒 自由 360° 转视角 · 右键 / Esc 显示鼠标"
    : "🖱️ 鼠标已显示 · 左键点画面恢复 360° 转视角";
}
document.addEventListener("pointerlockchange", updateCamLockHint);
updateCamLockHint();

function requestGamePointerLock() {
  if (mobileControls.enabled || paused || vessel.capsized || rmbFreeCursor) return;
  if (window.__isWorldInputBlocked?.()) return;
  if (!isGameplayPhase(machine.current) || document.pointerLockElement) return;
  const target = core.renderer?.domElement || container;
  try {
    const p = target.requestPointerLock?.();
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch {}
}

window.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "touch" || e.pointerType === "pen") return;
  if (e.button === 2) return;
  if (e.target instanceof Element && e.target.closest("button, a, input, select, textarea, dialog, .screen, .hud-corner, .harbor-quick-actions, .duel-dialog, #magic-book-modal, #creation-engine-modal")) return;
  rmbFreeCursor = false;
  requestGamePointerLock();
});

container.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "touch") return;
  if (paused || vessel.capsized) return;
  audio.init();
  // RIGHT Mouse Button = immediately show mouse cursor (exit pointer lock)!
  if (e.button === 2) {
    rmbFreeCursor = true;
    rmbOrbitDragging = false;
    if (document.pointerLockElement) document.exitPointerLock?.();
    document.body.classList.remove("cursor-hidden");
    updateCamLockHint();
    return;
  }
  if (e.button !== 0) return;
  rmbFreeCursor = false;
  requestGamePointerLock();
  if (machine.is(Phase.IDLE)) {
    const anyModalOpen =
      harborDialogue.open || adventure.open || duel.open || harborBoard.open ||
      creationUI.active || characterCustomUI.active || teahouseModal.active ||
      miningModal.active || wordBossUI.active || residentBoard.isOpen;
    if (!anyModalOpen && !window.__isWorldInputBlocked?.()) {
      if (!isSailing && onIsland) {
        const liveYaw = Number.isFinite(player.facingYaw) ? player.facingYaw : charLookYaw;
        charLookYaw = liveYaw;
        lastCharacterFacingYaw = liveYaw;
      }
      camOrbitYaw = 0;
      camOrbitPitch = 0;
      rig.setSailOrbit(0, 0);
      rig.snapNext = true;
    }
    return;
  }
  inputHeld = true;
  waitingHoldT = 0;
  pressDown("mouse");
});

window.addEventListener("pointerup", (e) => {
  if (e.pointerType === "touch") return;
  if (e.button === 2) {
    rmbOrbitDragging = false;
    return;
  }
  if (e.button !== 0) return;
  if (!inputHeld) return;
  inputHeld = false;
  waitingHoldT = 0;
  pressUp();
});

window.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch" || e.pointerType === "pen") return;
  if (mobileControls.isOrbiting || rmbFreeCursor || window.__isWorldInputBlocked?.() || vessel.capsized || !isGameplayPhase(machine.current)) {
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    return;
  }
  const hasLock = Boolean(document.pointerLockElement);
  const dx = hasLock
    ? e.movementX || 0
    : lastMouseX === null
      ? 0
      : e.clientX - lastMouseX;
  const dy = hasLock
    ? e.movementY || 0
    : lastMouseY === null
      ? 0
      : e.clientY - lastMouseY;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;

  if (!hasLock && !(e.target instanceof Node && container.contains(e.target))) return;
  if (Math.abs(dx) > 240 || Math.abs(dy) > 240) return;

  if (hasLock) {
    camOrbitPitch = clamp(camOrbitPitch + dy * 0.0026, -0.24, 0.46);
  }
  if (isSailing && machine.is(Phase.IDLE)) {
    S.vessel.heading += dx * (hasLock ? 0.0032 : 0.0042);
  } else if (!isSailing && (machine.is(Phase.IDLE) || machine.is(Phase.CHARGING))) {
    charLookYaw += dx * (hasLock ? 0.0038 : 0.005);
  }
});

window.addEventListener("blur", () => {
  rmbOrbitDragging = false;
  lastMouseX = null;
  lastMouseY = null;
});

window.addEventListener("contextmenu", (e) => {
  if (e.target.closest("#canvas-wrap")) e.preventDefault();
});

window.addEventListener("keydown", (e) => {
  if (isEditableInput(e.target)) {
    if (e.code === "Escape" && typeof e.target.blur === "function") e.target.blur();
    return;
  }
  if (e.code === "KeyB" && !e.repeat && !paused && !creationUI.active && !wordBossUI.active) {
    if (magicBookModal.isOpen) {
      magicBookModal.close();
      window.__lastKeyBTime = 0;
      return;
    }
    const nowB = performance.now();
    const isDoubleTapB = (nowB - (window.__lastKeyBTime || 0)) <= 500;
    window.__lastKeyBTime = nowB;
    if (isDoubleTapB && isGameplayPhase(machine.current)) {
      if (harborDialogue.open) harborDialogue.close?.();
      if (adventure.open) adventure.close?.();
      if (harborBoard.open) harborBoard.close?.();
      if (player.sittingSeat) player.standUp?.();
      player.setHoldingBook(true);
      magicBookModal.open();
      if (document.pointerLockElement) document.exitPointerLock?.();
      audio.play("click");
      window.__lastKeyBTime = 0;
      return;
    }
  }
  const anyModalOrMenuOpen = Boolean(
    paused ||
    harborDialogue.open || adventure.open || duel.open || harborBoard.open ||
    creationUI.active || characterCustomUI.active || teahouseModal.active ||
    miningModal.active || residentBoard.isOpen || wordBossUI.active
  );
  if (!shouldHandleWorldInput(e, {
    dialogueOpen: Boolean(harborDialogue.open || adventure.open || duel.open || harborBoard.open),
    modalOpen: anyModalOrMenuOpen && !paused,
    menuOpen: false,
    paused: Boolean(paused && e.code !== "KeyB" && e.code !== "Escape"),
  })) {
    return;
  }
  const code = e.key === " " || e.key === "Spacebar" ? "Space" : e.code;
  if (code === "Space") e.preventDefault();
  if (e.repeat) return;

  switch (code) {
    case "Space":
      if (wordBossUI.active) { e.preventDefault(); wordBossUI.triggerStop(); break; }
      if (S.devBossFly && !onIsland && !swimming && !catchCard.active) {
        _bossFlyAirborne = !_bossFlyAirborne;
        if (!_bossFlyAirborne) shipSpeed = Math.min(shipSpeed, 18);
        hud.toast(_bossFlyAirborne ? "🕊️ 已起飞（300 m/s 空中模式，方向键/WASD 移动，再按空格降落）" : "🌊 已降落回海面", "info");
        break;
      }
      if (!catchCard.active) jumpPlayer({ isNewPress: !e.repeat, repeat: Boolean(e.repeat) });
      break;
    case "ShiftLeft":
    case "ShiftRight":
      boostSailing();
      break;
    case "F8": {
      e.preventDefault();
      buildingColliders.recompileBuilding();
      const on = buildingColliders.toggleDebug(scene);
      hud.toast(on ? "🧱 已开启建筑碰撞体线框调试 (F8 关闭)" : "🧱 已关闭建筑碰撞体线框调试", "success");
      break;
    }
    case "F9": {
      e.preventDefault();
      const on = perfMonitor.toggleHud();
      hud.toast(on ? "📊 已开启性能基线调试浮窗 (F9 关闭)" : "📊 已关闭性能基线调试浮窗", "success");
      break;
    }
    case "KeyR":
      if (vessel.capsized) rescueFromCapsize();
      else cancelFishing();
      break;
    case "KeyC":
      if (!paused) creationUI.toggle();
      break;
    case "KeyM":
      toggleScreen(Phase.MAP);
      break;
    case "KeyP":
      duel.show();
      break;
    case "KeyT":
      if (!adventure.show() && !enterPort("shop") && !enterPort("board") && !enterPort("yard")) talkToHarborOwner();
      break;
    case "KeyB": {
      const bCandidates = [
        {
          type: INTERACTION_TYPES.CLOSE_MODAL,
          priority: 1000,
          enabled: Boolean(
            magicBookModal.isOpen || teahouseModal.active || miningModal.active || wordBossUI.active || residentBoard.isOpen ||
            machine.is(Phase.BAG, Phase.SHOP, Phase.JOURNAL, Phase.MAP, Phase.VESSEL, Phase.CREW, Phase.RECRUIT)
          ),
          run: () => {
            if (magicBookModal.isOpen) { magicBookModal.close(); return true; }
            if (teahouseModal.active) { teahouseModal.close(); return true; }
            if (miningModal.active) { miningModal.close(); return true; }
            if (wordBossUI.active) { wordBossUI.cancel(); return true; }
            if (residentBoard.isOpen) { residentBoard.close(); return true; }
            machine.set(Phase.IDLE);
            return true;
          },
        },
        {
          type: INTERACTION_TYPES.FALLBACK_MENU,
          priority: 950,
          enabled: Boolean(
            player.isHoldingBook && !magicBookModal.isOpen && machine.is(Phase.IDLE) && !paused &&
            !creationUI.active && !wordBossUI.active
          ),
          run: () => {
            magicBookModal.open();
            if (document.pointerLockElement) document.exitPointerLock?.();
            audio.play("click");
            return true;
          },
        },
        {
          type: INTERACTION_TYPES.WORD_BOSS,
          priority: 900,
          enabled: Boolean(nearSeaMonster && !paused && machine.is(Phase.IDLE)),
          run: () => { wordBossUI.start(nearSeaMonster.spec); return true; },
        },
        {
          type: "CLAIM_PROCEDURAL_LIGHTHOUSE",
          priority: 875,
          enabled: Boolean(onIsland && activeIslandZone?.isProceduralNaturalIsland && machine.is(Phase.IDLE) && !paused),
          run: () => {
            const ownerName = S.profile?.name || "船长";
            const res = claimProceduralIslandLighthouse(worldRuntime, S, {
              island: activeIslandZone,
              worldOwnerId: ownerName,
              worldOwnerName: ownerName,
              actorId: ownerName,
              actorName: ownerName,
            });
            if (res.ok) {
              proceduralTerrain.syncAround(player.position.x, player.position.z, true);
              mapUI.draw();
              saveGame();
              audio.play("buy");
              hud.toast("🗼 已为你的世界点亮该岛灯塔并驱散海图迷雾（联机好友同步共享）！", "gold");
            } else if (res.reason === "ALREADY_LIT") {
              const litNote = res.claim?.litByName && res.claim.litByName !== res.claim.claimedByName
                ? `（由好友【${res.claim.litByName}】协助点亮，归属于你）`
                : "";
              hud.toast(`🗼 这座岛屿的灯塔已点亮${litNote}，海图迷雾已同步驱散！`, "info");
            }
            return true;
          },
        },
        {
          type: INTERACTION_TYPES.OPENING_CAMPAIGN,
          priority: 850,
          enabled: Boolean(!localDuel() && machine.is(Phase.IDLE) && !paused),
          run: () => openingCampaign.tryInteractB({
            S, playerPos: swimming ? waterAvatar : player.position, vesselPos: vessel.root.position, onIsland, swimming, audio, effects, hud, saveGame, events,
            onBoardEscort: () => {
              onIsland = false;
              swimming = false;
              crossing = null;
              surfAirborne = null;
              runawayBoard = null;
              isSailing = false;
              shipSpeed = 0;
              S.world.onIsland = false;
              vessel.root.visible = false;
              openingCampaign.escortBoat.add(player.root);
              player.root.position.set(0.62, 1.30, 1.85);
              player.root.rotation.set(0, 0, 0);
              player.position.set(0.62, 1.30, 1.85);
              if (player.bodyPivot) {
                player.bodyPivot.rotation.set(0, 0, 0);
                player.bodyPivot.position.y = 0;
              }
              if (player.leftLeg) player.leftLeg.rotation.set(0, 0, 0);
              if (player.rightLeg) player.rightLeg.rotation.set(0, 0, 0);
              player.setObstacles([]);
              charLookYaw = 0;
            },
            onCompleteAppleIsland: (sitePos) => {
              if (!Array.isArray(S.customIslands)) S.customIslands = [];
              if (!S.customIslands.some((ci) => ci.id === "custom_apple_island")) {
                const appleIsland = {
                  id: "custom_apple_island",
                  locId: "lake",
                  name: "Apple 岛 · 苹果岛",
                  word: "apple",
                  sourceReef: "apple_site",
                  zoneName: "阳光浅滩湾",
                  x: sitePos.x,
                  z: sitePos.z + 25,
                  radius: 46,
                  islandOffsetZ: -25,
                  islandR: 13.5,
                  isCustom: true,
                  breakwater: false,
                  guardFryReadyAt: 0,
                  shipStage: S.vessel.stage,
                  crewLv: [2, 4],
                  hireBase: 900,
                  stationedCrew: [],
                  vaultMoney: 0,
                };
                S.customIslands.push(appleIsland);
                setCustomSafeZones(S.customIslands);
                oceanLife.addCustomSafeIsland(appleIsland);
                oceanLife.syncFixedFishingReefs(S.customIslands);
              }
            },
          }) || false,
        },
        {
          type: INTERACTION_TYPES.TEAHOUSE,
          priority: 800,
          enabled: Boolean(!localDuel() && onIsland && activeIslandZone?.id === "harbor_0" && machine.is(Phase.IDLE) && !paused && window.__lastInsideBuildingId === "tavern"),
          run: () => { teahouseModal.open("harbor_0"); return true; },
        },
        {
          type: INTERACTION_TYPES.WORKSHOP_QUEST,
          priority: 760,
          enabled: Boolean(!localDuel() && onIsland && activeIslandZone?.id === "harbor_0" && machine.is(Phase.IDLE) && !paused),
          run: () => {
            const oq = S.openingQuest;
            const wsRoom = oceanLife.harborInteriors?.find((r) => r.id === "workshop");
            const nearWs = Boolean(
              wsRoom && (
                window.__lastInsideBuildingId === "workshop" ||
                isInsideOrNearDoorway(wsRoom.group, wsRoom.halfW ?? 4.9, wsRoom.halfD ?? 3.9, 4.1, 3.2)
              )
            );
            if (nearWs) {
              const rodGift = grantWorkshopRodKnowledge(S);
              if (rodGift.ok && !rodGift.alreadyUnlocked) {
                audio.play("buy");
                hud.toast("🪄 店主传授了永久英语知识【ROD】！按 C 打开造物台输入 FISH + ROD 试试吧！", "gold");
                saveGame();
                return true;
              } else if (rodGift.reason === "NEED_FISH_KNOWLEDGE_FIRST") {
                const nowMs = Date.now();
                if (nowMs - (window.__lastWorkshopRodHintAt || 0) > 1500) {
                  window.__lastWorkshopRodHintAt = nowMs;
                  hud.toast("🎣 工坊店主：先去码头用初始鱼竿钓起 1 条鱼学会【FISH】，再来找我免费学【ROD】造英语鱼竿吧！", "info");
                }
              }
            }
            if (nearWs && oq && (oq.step === "get_rod" || oq.step === "workshop" || !oq.hasRod)) {
              oq.hasRod = true;
              oq.workshopUpgraded = true;
              oq.fTalked = true;
              oq.step = "f_fish";
              S.gear.equipped.rods = Math.max(0, S.gear.equipped.rods || 0);
              S.gear.equipped.lines = Math.max(0, S.gear.equipped.lines || 0);
              events.emit("gear");
              audio.play("buy");
              hud.toast("🪄 工坊已登记！去码头用初始鱼竿钓起 1 条鱼后回来学【ROD】，再造出英语鱼竿吧！", "info");
              saveGame();
              return true;
            }
            return false;
          },
        },
        {
          type: INTERACTION_TYPES.TAVERN_QUEST,
          priority: 740,
          enabled: Boolean(!localDuel() && onIsland && activeIslandZone?.id === "harbor_0" && machine.is(Phase.IDLE) && !paused),
          run: () => {
            const oq = S.openingQuest;
            const tvRoom = oceanLife.harborInteriors?.find((r) => r.id === "tavern");
            const nearTv = Boolean(
              tvRoom && (
                window.__lastInsideBuildingId === "tavern" ||
                isInsideOrNearDoorway(tvRoom.group, tvRoom.halfW ?? 4.98, tvRoom.halfD ?? 3.88, 4.2, 3.2)
              )
            );
            if (nearTv && oq?.step === "tavern_pk") {
              const trophyIdx = S.inventory.findIndex((f) => f?.tavernTrophy);
              if (oq.tavernWon && trophyIdx >= 0) {
                const prize = S.inventory.splice(trophyIdx, 1)[0];
                oq.step = "stone";
                S.profile.money += 120;
                S.stats.earned += 120;
                events.emit("money", { money: S.profile.money, delta: 120 });
                events.emit("inventory");
                audio.play("catch");
                hud.toast(`🏆 战利品鱼（${(prize.weightKg || 1).toFixed(2)}kg）已称重登上小黑板！奖 +🪙120，快去沙滩教学礁采 3 块石料帮岛主修码头！`, "gold");
                saveGame();
                return true;
              }
              if (!S.fishingDuel.active) {
                S.fishingDuel.active = {
                  islandId: "harbor_0",
                  opponent: oq.tutorialDuelLosses >= 2 ? "新手见习钓手" : "海边小馆挑战者",
                  opponentSkin: 2,
                  limit: 5,
                  isTutorial: true,
                  count: 0,
                  npcCount: 0,
                  best: null,
                  npcBest: null,
                };
                audio.play("click");
                hud.toast("🎣 已接下【5 条鱼教学 PK】！到后码头抛竿钓 5 条，最重者胜出！", "gold");
                saveGame();
                return true;
              }
            }
            return false;
          },
        },
        {
          type: INTERACTION_TYPES.QUARRY_QUEST,
          priority: 720,
          enabled: Boolean(!localDuel() && onIsland && activeIslandZone?.id === "harbor_0" && machine.is(Phase.IDLE) && !paused),
          run: () => {
            const oq = S.openingQuest;
            const lm = oceanLife.harborLandmarks;
            if (lm?.quarryReef && oq?.step === "stone") {
              const qp = lm.quarryReef.getWorldPosition(new THREE.Vector3());
              if (Math.hypot(player.position.x - qp.x, player.position.z - qp.z) <= 3.2) {
                oq.stoneCount = Math.min(3, (oq.stoneCount || 0) + 1);
                S.materials.stone = (S.materials.stone || 0) + 1;
                audio.play("hook");
                effects.splash(qp, 0.7);
                if (oq.stoneCount >= 3) {
                  oq.step = "wood";
                  hud.toast("🪨 3 块石料采齐！码头石墩已打好，快从沙滩沙坡下水捞回 2 截漂木装护栏！", "gold");
                } else {
                  hud.toast(`🪨 采到教学石料 (${oq.stoneCount}/3)！继续按 B 采集`, "success");
                }
                saveGame();
                return true;
              }
            }
            return false;
          },
        },
        {
          type: INTERACTION_TYPES.FISH_VAULT,
          priority: 700,
          enabled: Boolean(!localDuel() && onIsland && activeIslandZone?.id === "harbor_0" && machine.is(Phase.IDLE) && !paused),
          run: () => {
            const lm = oceanLife.harborLandmarks;
            if (lm?.fishVaultBox) {
              const vp = lm.fishVaultBox.getWorldPosition(new THREE.Vector3());
              if (Math.hypot(player.position.x - vp.x, player.position.z - vp.z) <= 2.6) {
                if (S.inventory.length > 0) {
                  const f = S.inventory.pop();
                  S.fishVault.push(f);
                  events.emit("inventory");
                  audio.play("buy");
                  hud.toast(`📦 已将 1 条鱼存入岸边鱼仓（当前存仓 ${S.fishVault.length} 条，出海翻船不丢失）！`, "success");
                  saveGame();
                  return true;
                } else if (S.fishVault.length > 0) {
                  const f = S.fishVault.pop();
                  S.inventory.push(f);
                  events.emit("inventory");
                  audio.play("click");
                  hud.toast(`📦 已从鱼仓取出 1 条鱼回随身鱼篓（剩余存仓 ${S.fishVault.length} 条）！`, "success");
                  saveGame();
                  return true;
                }
              }
            }
            return false;
          },
        },
        {
          type: INTERACTION_TYPES.ADVENTURE,
          priority: 640,
          enabled: true,
          run: () => Boolean(adventure.show()),
        },
        {
          type: INTERACTION_TYPES.BEACH_TREASURE,
          priority: 620,
          enabled: Boolean(onIsland && activeIslandZone),
          run: () => Boolean(beachTreasure.tryDig(activeIslandZone)),
        },
        {
          type: INTERACTION_TYPES.PORT_ENTRY,
          priority: 600,
          enabled: Boolean(onIsland),
          run: () => Boolean(enterPort("shop") || enterPort("yard") || enterPort("board")),
        },
        {
          type: INTERACTION_TYPES.HARBOR_OWNER,
          priority: 580,
          enabled: Boolean(onIsland && canTalkToHarborOwner()),
          run: () => { talkToHarborOwner(); return true; },
        },
        {
          type: INTERACTION_TYPES.RECRUIT,
          priority: 560,
          enabled: Boolean(onIsland),
          run: () => Boolean(openNearbyRecruit()),
        },
        {
          type: INTERACTION_TYPES.LOCAL_DUEL,
          priority: 540,
          enabled: Boolean(onIsland && localDuel()),
          run: () => Boolean(duel.show()),
        },
        {
          type: INTERACTION_TYPES.AUTONOMY_MINE,
          priority: 500,
          enabled: Boolean(nearAutonomyTarget?.kind === "mine" && machine.is(Phase.IDLE) && !paused && !miningModal.active),
          run: () => { miningModal.openMine(nearAutonomyTarget.mine.id); return true; },
        },
        {
          type: INTERACTION_TYPES.AUTONOMY_FISH_FARM,
          priority: 490,
          enabled: Boolean(nearAutonomyTarget?.kind === "fish_farm" && machine.is(Phase.IDLE) && !paused && !miningModal.active),
          run: () => { miningModal.openFishFarm(nearAutonomyTarget.islandId); return true; },
        },
        {
          type: INTERACTION_TYPES.AUTONOMY_RESIDENT,
          priority: 615,
          enabled: Boolean(
            nearAutonomyTarget?.kind === "resident" && machine.is(Phase.IDLE) && !paused && !miningModal.active &&
            resolveSeatOrResidentChoice(playerWorldPos.x, playerWorldPos.y, playerWorldPos.z, activeIslandZone, nearAutonomyTarget).winner === "resident"
          ),
          run: () => {
            const held = getResidentHeldPlayerCreations(worldRuntime, nearAutonomyTarget.residentId, "local_player");
            if (held.length > 0) {
              const targetItem = held[0];
              const rec = reclaimCreation(
                { eventId: `reclaim_${Date.now()}_${targetItem.id}`, entityId: targetItem.id },
                { getAuthenticatedActor: () => ({ id: "local_player" }) },
                worldRuntime
              );
              if (rec.ok) {
                creationRenderer.syncFromWorld(worldRuntime.state.entities.creations);
                audio.speakAnimalese(nearAutonomyTarget.def.voiceProfile, 5);
                residentWorld.showBubble(nearAutonomyTarget.residentId, `还给你啦！这件「${targetItem.canonicalExpression || targetItem.modelId}」我帮你保管得好好的。`);
                hud.toast(`🎁 已免费取回：${targetItem.canonicalExpression || targetItem.modelId}`, "gold");
                saveGame();
                return true;
              }
            }
            const dlg = pickResidentDialogue(S, nearAutonomyTarget.residentId);
            audio.speakAnimalese(nearAutonomyTarget.def.voiceProfile, 5);
            residentWorld.showBubble(nearAutonomyTarget.residentId, dlg.text);
            const actType = nearAutonomyTarget.activity?.type === "drink_tea" ? "drink_tea"
              : nearAutonomyTarget.activity?.type === "eat" ? "eat"
              : nearAutonomyTarget.activity?.type === "shore_fishing" ? "shore_fishing" : "chat";
            recordPlayerResidentActivity(S, nearAutonomyTarget.residentId, actType);
            saveGame();
            return true;
          },
        },
        {
          type: INTERACTION_TYPES.CREATION,
          priority: 612,
          enabled: Boolean(
            onIsland && machine.is(Phase.IDLE) && !paused && !miningModal.active &&
            findNearestPlacedCreation(player.position.x, player.position.z, 2.6, activeIslandZone?.id)
          ),
          run: () => {
            const hit = findNearestPlacedCreation(player.position.x, player.position.z, 2.6, activeIslandZone?.id, true);
            const nearest = hit?.entity;
            if (!nearest) return false;
            const behs = Array.isArray(nearest.behaviors) && nearest.behaviors.length ? nearest.behaviors : (nearest.behavior?.moduleId ? [nearest.behavior] : []);
            const hasInteraction = behs.some((b) => b.mode === "INTERACTION");
            if (hasInteraction) {
              const res = activateCreationBehavior(
                { commandId: `bkey_${Date.now()}_${nearest.id}`, entityId: nearest.id, now: Date.now() },
                { getAuthenticatedActor: () => ({ id: "local_player" }) },
                { worldRuntime }
              );
              if (res.ok && res.speech) {
                audio.speakAnimalese(res.speech.voiceProfile || "calm", 4);
                creationOverheadBubble = { entityId: nearest.id, text: `💬 ${res.speech.englishText}`, expiresAt: Date.now() + 3600 };
                hud.toast(`💬 ${res.speech.englishText} (${res.speech.chineseText})`, "gold");
                return true;
              }
              if (res.ok) {
                audio.play("click");
                const modId = res.event?.moduleId || nearest.behavior?.moduleId || "BEHAVIOR";
                creationOverheadBubble = { entityId: nearest.id, text: `${formatCreationPromptLabel(nearest)} · ${modId}!`, expiresAt: Date.now() + 2600 };
                hud.toast(`✨ 触发造物行为：${modId}`, "gold");
                return true;
              }
            }
            const talk = getTalkMessage(nearest);
            audio.speakAnimalese("calm", 3);
            creationOverheadBubble = { entityId: nearest.id, text: `💬 ${talk.englishText}`, expiresAt: Date.now() + 3200 };
            hud.toast(`${formatCreationPromptLabel(nearest)} · ${talk.chineseText}`, "gold");
            return true;
          },
        },
        {
          type: INTERACTION_TYPES.RESIDENT_BOARD,
          priority: 610,
          enabled: Boolean(nearAutonomyTarget?.kind === "log_board" && machine.is(Phase.IDLE) && !paused && !miningModal.active),
          run: () => { residentBoard.toggle(); return true; },
        },
        {
          type: INTERACTION_TYPES.CRAB,
          priority: 618,
          enabled: Boolean(
            onIsland && machine.is(Phase.IDLE) && !paused && !miningModal.active &&
            !harborDialogue.open && !adventure.open && !duel.open && !harborBoard.open &&
            portFauna.getNearestInteractiveCrab(playerWorldPos.x, playerWorldPos.z, 2.6)
          ),
          run: () => {
            const nearCrab = portFauna.getNearestInteractiveCrab(playerWorldPos.x, playerWorldPos.z, 2.6);
            if (!nearCrab) return false;
            audio.playNpcVoice("crab", 2);
            portFauna.scareCrab(nearCrab.item, playerWorldPos.x, playerWorldPos.z);
            hud.toast("🦀 比波比波！沙滩小螃蟹吓得飞快横着跑开啦！", "gold");
            return true;
          },
        },
        {
          type: INTERACTION_TYPES.CONTINENT_INTERACTABLE,
          priority: 628,
          enabled: Boolean(
            onIsland && activeIslandZone?.id === "harbor_0" && machine.is(Phase.IDLE) && !paused && !miningModal.active &&
            !harborDialogue.open && !adventure.open && !duel.open && !harborBoard.open &&
            oceanLife.continentHub?.findNearestInteractable?.(playerWorldPos.x, playerWorldPos.y, playerWorldPos.z, { actionableOnly: true, state: S })
          ),
          run: () => {
            const hit = oceanLife.continentHub?.findNearestInteractable?.(
              playerWorldPos.x,
              playerWorldPos.y,
              playerWorldPos.z,
              { actionableOnly: true, state: S }
            );
            if (!hit?.item || typeof hit.item.onInteract !== "function") return false;
            return Boolean(hit.item.onInteract({
              state: S,
              hud,
              audio,
              effects,
              player,
              vessel,
              economy,
              saveGame,
              embarkAtBerth: (berth) => {
                if (!berth?.position) return false;
                S.vessel.x = berth.position.x;
                S.vessel.z = berth.position.z;
                S.vessel.heading = berth.heading ?? Math.PI;
                S.vessel.distance = worldDistance({ x: S.vessel.x, z: S.vessel.z }, { x: 0, z: 0 });
                S.vessel.moored = false;
                vessel.setWorldTransform(S.vessel.x, S.vessel.z, S.vessel.heading);
                boardVessel(true);
                isSailing = true;
                saveGame();
                return true;
              },
            }));
          },
        },
        {
          type: INTERACTION_TYPES.SEAT,
          priority: 620,
          enabled: Boolean(
            onIsland && machine.is(Phase.IDLE) && !paused && !miningModal.active &&
            !harborDialogue.open && !adventure.open && !duel.open && !harborBoard.open &&
            resolveSeatOrResidentChoice(playerWorldPos.x, playerWorldPos.y, playerWorldPos.z, activeIslandZone, nearAutonomyTarget).winner === "seat"
          ),
          run: () => {
            if (player.isSitting) {
              player.standUp();
              hud.toast("🧍 已起身", "info");
              return true;
            }
            const seat = findNearestSeat(playerWorldPos.x, playerWorldPos.y, playerWorldPos.z, activeIslandZone, 2.6);
            if (!seat) return false;
            player.sitDown(seat);
            audio.play("click");
            hud.toast(`🪑 已坐下（${seat.label}）· 按 B 或移动起身`, "gold");
            return true;
          },
        },
        {
          type: INTERACTION_TYPES.FALLBACK_MENU,
          priority: 10,
          enabled: Boolean(
            machine.is(Phase.IDLE) && !paused && !miningModal.active &&
            !harborDialogue.open && !adventure.open && !duel.open && !harborBoard.open &&
            !wordBossUI.active && !creationUI.active && !characterCustomUI.active && !residentBoard.isOpen
          ),
          run: () => {
            if (magicBookModal.isOpen) {
              magicBookModal.close();
              return true;
            }
            if (!player.isHoldingBook) {
              player.setHoldingBook(true);
              audio.play("click");
              hud.toast("📖 已拿出魔法书 · 再按一次 B 翻开魔法与个人图鉴（移动自动收起）", "gold");
              return true;
            }
            magicBookModal.open();
            audio.play("click");
            return true;
          },
        },
      ];
      dispatchInteraction(bCandidates);
      break;
    }
    case "KeyI":
      toggleScreen(Phase.BAG);
      break;
    case "KeyJ":
      toggleScreen(Phase.JOURNAL);
      break;
    case "KeyK":
      if (characterCustomUI.active) characterCustomUI.close(false);
      else characterCustomUI.open();
      break;
    case "KeyU":
      if (!enterPort("yard")) toggleScreen(Phase.VESSEL);
      break;
    case "KeyH":
      toggleScreen(Phase.CREW);
      break;
    case "KeyF":
      toggleSail();
      break;
    case "KeyG":
      enterWaterWithG();
      break;
    case "KeyQ":
      mineSeaRockStone();
      break;
    case "KeyK": {
      const szNow = getSafeZoneAt(S.vessel.x, S.vessel.z);
      if (S.boss?.ramDefeated && szNow?.id === "harbor_0" && dragonBoss.finalMode === "none" && machine.is(Phase.IDLE)) {
        startFinalDragonStage();
      }
      break;
    }
    case "KeyE":
      if (wordBossUI.active) { e.preventDefault(); wordBossUI.triggerStop(); break; }
      if (paused || catchCard.active) return;
      if (machine.is(Phase.WAITING, Phase.FLYING)) {
        cancelFishing();
        return;
      }
      if (isSailing && machine.is(Phase.IDLE)) {
        audio.init();
        scoopNearbySalvage();
      } else {
        // Hold E at a Sea Rock to pull out fishing rod & charge cast; press/hold E to hook & reel!
        eHeld = true;
        inputHeld = true;
        waitingHoldT = 0;
        pressDown("e");
      }
      break;
    case "Escape":
      handleEscape();
      break;
    default:
      break;
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "KeyE" && eHeld) {
    eHeld = false;
    inputHeld = false;
    waitingHoldT = 0;
    pressUp();
  }
});

function toggleScreen(phase) {
  if (paused) return;
  if (!machine.is(phase) && phase === Phase.SHOP && !nearPort("shop")) {
    hud.showMoorTip("靠近安全岛的渔货商店柜台再交易。");
    return;
  }
  if (!machine.is(phase) && phase === Phase.VESSEL && !nearPort("yard")) {
    hud.showMoorTip("阳光岛造船厂在码头上岸后的右侧。");
    return;
  }
  if (phase === Phase.MAP && dragonBoss.arenaReturn) {
    hud.showMoorTip("驶出红色界线后可使用海图。");
    return;
  }
  if (machine.is(phase)) {
    audio.play("click");
    machine.set(Phase.IDLE);
  } else if (machine.is(Phase.IDLE, Phase.BAG, Phase.SHOP, Phase.JOURNAL, Phase.MAP, Phase.VESSEL, Phase.CREW)) {
    audio.init();
    audio.play("click");
    machine.set(phase);
  }
}

function handleEscape() {
  if (catchCard.active) return;
  if (creationUI.active) { creationUI.close(); return; }
  if (teahouseModal.active) { teahouseModal.close(); return; }
  if (miningModal.active) { miningModal.close(); return; }
  if (wordBossUI.active) { wordBossUI.cancel(); return; }
  if (residentBoard.isOpen) { residentBoard.close(); return; }
  if (paused) {
    setPaused(false);
    return;
  }
  switch (machine.current) {
    case Phase.MENU:
      break;
    case Phase.CHARGING:
      cancelFishing();
      break;
    case Phase.SHOP:
    case Phase.JOURNAL:
    case Phase.MAP:
    case Phase.VESSEL:
    case Phase.CREW:
    case Phase.RECRUIT:
    case Phase.BAG:
      machine.set(Phase.IDLE);
      break;
    default:
      if (isGameplayPhase(machine.current)) setPaused(true);
      break;
  }
}

for (const mapButton of [document.getElementById("btn-map"), document.getElementById("hud-map-open")]) {
  mapButton.addEventListener("click", () => toggleScreen(Phase.MAP));
}
document.getElementById("btn-shop")?.addEventListener("click", () => toggleScreen(Phase.SHOP));
document.getElementById("btn-journal")?.addEventListener("click", () => toggleScreen(Phase.JOURNAL));
document.getElementById("btn-vessel")?.addEventListener("click", () => toggleScreen(Phase.VESSEL));
document.getElementById("btn-crew")?.addEventListener("click", () => toggleScreen(Phase.CREW));
document.getElementById("btn-sail")?.addEventListener("click", () => toggleSail());
document.getElementById("btn-start-final-boss")?.addEventListener("click", () => startFinalDragonStage());
document.getElementById("btn-skin")?.addEventListener("click", () => {
  audio.init();
  audio.play("click");
  const skin = player.cycleSkin();
  S.profile.skinIndex = player.skinIndex;
  saveGame();
  hud.showMoorTip(`🐾 已选定角色外观：【${skin.name}】`, 3200);
  if (machine.is(Phase.BAG)) renderCurrentBag();
});
document.getElementById("btn-victory-continue")?.addEventListener("click", () => {
  audio.play("click");
  finalVictoryModal?.classList.add("hidden");
});
document.getElementById("btn-victory-replay")?.addEventListener("click", () => {
  finalVictoryModal?.classList.add("hidden");
  startFinalDragonStage();
});
document.getElementById("btn-pause")?.addEventListener("click", () => {
  audio.play("click");
  if (machine.is(Phase.BAG)) machine.set(Phase.IDLE);
  setPaused(true);
});
document.getElementById("recruit-close").addEventListener("click", () => {
  audio.play("click");
  machine.set(Phase.IDLE);
});
document.getElementById("bag-close")?.addEventListener("click", () => {
  audio.play("click");
  machine.set(Phase.IDLE);
});
function runDeveloperCheatCommand(rawVal) {
  const res = submitSpellInput(
    rawVal,
    {
      isAuthorizedDeveloperSession: () => true,
      getAuthenticatedActor: () => ({ id: "local_player" }),
    },
    {
      state: S,
      grantExistingBossGold: () => {
        grantCheatBossGold();
        return { ok: true, type: "GRANT_EXISTING_BOSS_GOLD" };
      },
      enableBossFly: () => {
        S.devBossFly = !S.devBossFly;
        if (!S.devBossFly) { _bossFlyActive = false; _bossFlyAirborne = false; _bossFlyAlt = 0; }
        return { ok: true, type: "ENABLE_BOSS_FLY", enabled: Boolean(S.devBossFly) };
      },
      saveGame,
      onRefreshUI: () => {
        events.emit("journal");
        if (creationUI.active) creationUI.render();
      },
    }
  );
  if (res.ok && res.type === "DEV_UNLOCK_ALL_COLLECTIONS") {
    hud.toast(`🔓 已解锁全图鉴与造物词库（鱼类 ${res.totalRegisteredFish ?? 100} 种 / 词条 ${(res.totalKnowledgeUnlocked ?? 0) + (res.totalExpressionsUnlocked ?? 0)} 项）`, "gold");
  } else if (res.ok && res.type === "ENABLE_BOSS_FLY") {
    hud.toast(res.enabled ? "🕊️ 已开启 #boss+fly：按一下【空格】起飞（方向键/WASD 300 m/s 飞行，免疫碰撞），再按【空格】降落！" : "🕊️ 已关闭 #boss+fly 测试飞行", "gold");
  }
  return res;
}
const submitCheatInput = () => {
  const inp = document.getElementById("bag-cheat-input");
  if (!inp) return;
  const rawVal = inp.value || "";
  inp.value = "";
  runDeveloperCheatCommand(rawVal);
};
document.getElementById("bag-cheat-submit")?.addEventListener("click", submitCheatInput);
document.getElementById("bag-cheat-input")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    submitCheatInput();
  }
});
for (const port of ["shop", "yard", "board"]) {
  document.getElementById("port-" + port).addEventListener("click", () => enterPort(port));
}

window.addEventListener("pointerdown", () => audio.init(), { once: true });

// ---------------------------------------------------------------------------
// weather
// ---------------------------------------------------------------------------

let weatherTimer = randRange(...CONFIG.weather.changeEvery);
let cloudFactor = S.world.weather === "cloudy" ? 1 : 0;

function updateWeather(dt) {
  weatherTimer -= dt;
  if (weatherTimer <= 0) {
    weatherTimer = randRange(...CONFIG.weather.changeEvery);
    const next = Math.random() < CONFIG.weather.cloudyChance ? "cloudy" : "clear";
    if (next !== S.world.weather) {
      S.world.weather = next;
      events.emit("weather", { weather: next });
    }
  }
  const target = S.world.weather === "cloudy" ? 1 : 0;
  cloudFactor = lerp(cloudFactor, target, 1 - Math.exp(-0.35 * dt));
}

// ---------------------------------------------------------------------------
// main loop
// ---------------------------------------------------------------------------

const clock3 = new THREE.Clock();
const _escortSidePos = new THREE.Vector3();
let autosaveT = 0;
let lastMinute = -1;
let lastSegment = "";
const biteScreenPos = { x: 0, y: 0 };

function tick() {
  requestAnimationFrame(tick);
  const nowPerf = performance.now();
  perfMonitor.recordFrame(nowPerf);
  const elapsed = Math.min(clock3.getDelta(), 0.25);
  if (!_autoPerfScaled && elapsed > 0.036 && elapsed < 0.24 && document.visibilityState === "visible") {
    _slowFrameAccum += elapsed;
    if (_slowFrameAccum > 2.2) {
      _autoPerfScaled = true;
      core.renderer.setPixelRatio(1);
      // VISUAL_P0-3: realtime shadows off -> contact blob shadows strengthen automatically
      core.disableRealtimeShadows();
    }
  } else if (elapsed <= 0.028) {
    _slowFrameAccum = Math.max(0, _slowFrameAccum - elapsed * 0.5);
  }
  const dt = Math.min(elapsed, 0.05);
  const phase = machine.current;
  if (document.pointerLockElement && (!isGameplayPhase(phase) || window.__isWorldInputBlocked?.())) {
    document.exitPointerLock?.();
  }
  const gameplay = isGameplayPhase(phase) && !paused && !harborDialogue.open && !adventure.open && !duel.open && !harborBoard.open;

  const inFinalEscape = dragonBoss.finalMode === "phase2_escape";
  const inFinalSolo = dragonBoss.finalMode !== "none";
  const inDragonArena = Boolean(dragonBoss.arenaReturn);
  const inSeparateEncounter = inFinalSolo || inDragonArena;
  if (gameplay && !inSeparateEncounter && machine.is(Phase.IDLE) && tryEnterDragonArena()) return;
  const calmWorld = Boolean(S.boss?.ramDefeated) && !inFinalEscape &&
    !inDragonArena && S.vessel.distance < FIRST_SEA_LIMIT;
  const harborRaid = updateFrontierIntro(dt, elapsed, gameplay, inSeparateEncounter);

  if (gameplay) {
    if (calmWorld) {
      gclock.hours = 12;
      S.world.weather = "clear";
      cloudFactor = 0;
    } else {
      gclock.advance(dt);
      updateWeather(dt);
    }
    S.world.hour = gclock.hours;

    autosaveT += dt;
    if (!inFinalSolo && autosaveT >= CONFIG.autosaveEvery) {
      autosaveT = 0;
      saveGame();
    }
  }

  // Eternal Starry Night (daytime removed) + Safe Zone calm harbor sanctuary!
  if (gclock.segment !== lastSegment) {
    lastSegment = gclock.segment;
    audio.setAmbienceSegment(lastSegment);
  }

  // world always breathes, even behind menus
  ensureVesselState();
  const curStage = VESSEL_STAGES[S.vessel.stage] || VESSEL_STAGES[0];
  const maxVesselHp = economy.getVesselMaxHp(S.vessel.stage);
  const attrs = economy.getCaptainAttributeEffects();
  const crewB = getCrewTeamBonuses(inFinalSolo ? [] : S.crew || []);
  let activeSafeZone = inSeparateEncounter ? null : getSafeZoneAt(S.vessel.x, S.vessel.z);
  let nearRock = inSeparateEncounter ? null : oceanLife.getNearFishingRock(S.vessel.x, S.vessel.z, S.vessel.stage);
  // Outside both Safe Islands and Sea Fishing Rocks, the vessel stays under sail!
  if (!onIsland && !swimming && !crossing && !S.vessel.moored && !isSailing && !vessel.capsized && phase === Phase.IDLE) {
    isSailing = true;
  }
  const steeringActive = gameplay && !onIsland && !swimming && !crossing && !surfAirborne && isSailing && phase === Phase.IDLE;

  let turnInput = 0;
  let headOn = 0;
  if (waveBoostT > 0) waveBoostT = Math.max(0, waveBoostT - dt);
  if (waveBoostCd > 0) waveBoostCd = Math.max(0, waveBoostCd - dt);
  boatHitCd = Math.max(0, boatHitCd - dt);
  surfboardHitCd = Math.max(0, surfboardHitCd - dt);
  if (islandHitCd > 0) islandHitCd = Math.max(0, islandHitCd - dt);
  if (unsinkableCd > 0) unsinkableCd = Math.max(0, unsinkableCd - dt);
  if (mineStoneCd > 0) mineStoneCd = Math.max(0, mineStoneCd - dt);

  if (surfPumpCd > 0) surfPumpCd = Math.max(0, surfPumpCd - dt);
  if (gameplay && !inSeparateEncounter && !S.vessel.moored && !vessel.capsized && (!steeringActive || Math.abs(shipSpeed) < 2)) {
    const prevBx = S.vessel.x;
    const prevBz = S.vessel.z;
    moveUnmooredVessel(S.vessel, water.time, dt, getSeaWaveScale(S.vessel.distance));
    if (S.vessel.stage === 0 && (swimming || onIsland)) {
      const ax = swimming ? waterAvatar.x : playerWorldPos.x;
      const az = swimming ? waterAvatar.z : playerWorldPos.z;
      const dAfter = Math.hypot(S.vessel.x - ax, S.vessel.z - az);
      if (dAfter > 50) {
        const dBefore = Math.hypot(prevBx - ax, prevBz - az);
        if (dBefore >= 50) {
          S.vessel.x = prevBx;
          S.vessel.z = prevBz;
        } else {
          const k = 50 / dAfter;
          S.vessel.x = ax + (S.vessel.x - ax) * k;
          S.vessel.z = az + (S.vessel.z - az) * k;
        }
      }
    }
    wrapVesselState(true);
  }
  // First two sea zones (tier 1-2) cap speed at 50%; last two sea zones (tier 3+) & boss arenas unlock 100% full speed!
  const curSeaTier = getVoyageZone(S.vessel.distance).maxFishSizeTier;
  const seaZoneSpeedMult = (inDragonArena || inFinalEscape || curSeaTier >= 3) ? 1.0 : 0.5;
  const sailingSpeedMult = attrs.speedMult * (1 + crewB.speedBonus) * economy.getVesselSpeedUpgradeMult() * seaZoneSpeedMult;
  if (steeringActive) {
    if (player.keys.a) turnInput -= 1;
    if (player.keys.d) turnInput += 1;
    // Both mouse pointer movement AND A/D keys cleanly steer the ship bow!
    S.vessel.heading += turnInput * curStage.turnSpeed * dt;

    const fwdX = Math.sin(S.vessel.heading);
    const fwdZ = -Math.cos(S.vessel.heading);
    const liveWaveScale = inDragonArena ? DRAGON_ARENA_WAVE_SCALE : inFinalEscape ? 4.6 : calmWorld ? 0 : openWaterScaleAt(S.vessel.x, S.vessel.z);
    const liveWave = sampleWaveField(S.vessel.x, S.vessel.z, water.time, liveWaveScale);
    const waveRel = classifyWaveAlignment({ x: fwdX, z: fwdZ }, { x: liveWave.directionX, z: liveWave.directionZ });
    headOn = waveRel.opposing;

    if (activeSafeZone?.id && (!S.surfRescue || S.surfRescue.lastSafeIslandId !== activeSafeZone.id)) {
      if (!S.surfRescue) S.surfRescue = { pending: false, lastSafeIslandId: activeSafeZone.id, settled: false };
      else S.surfRescue.lastSafeIslandId = activeSafeZone.id;
      surfState.lastSafeIslandId = activeSafeZone.id;
    }

    if (surfBurstOverdrive > 0) {
      surfBurstOverdrive = Math.max(0, surfBurstOverdrive - 4.5 * dt);
    }
    if (S.vessel.stage === 0) {
      const burstRes = tryTriggerStationaryBurst(surfState, {
        forwardPressed: Boolean(player.keys.w),
        dt,
      });
      if (burstRes.triggered && burstRes.speed > 0) {
        shipSpeed = Math.max(shipSpeed, burstRes.speed);
        surfBurstOverdrive = Math.max(surfBurstOverdrive, burstRes.speed);
        surfBonusSpeed = Math.max(surfBonusSpeed, burstRes.speed);
        audio.play("whoosh");
        rig.addShake(0.28);
        showSurfCallout(
          `🔥 弹射爆发 ×${burstRes.stackCount}/5`,
          `蓄力冲刺 ${burstRes.speed.toFixed(1)} m/s（转体 ${burstRes.spins} 圈）`
        );
      }
    }
    const baseSpeed = curStage.speed * sailingSpeedMult;
    const normalSurfCap = Math.min(SURF_CONFIG.physics.maxSafeSurfSpeed, (curStage.maxSurfSpeed ?? 48) * Math.max(1.0, sailingSpeedMult));
    const maxSurfCap = surfBurstOverdrive > 0
      ? Math.max(normalSurfCap, Math.min(SURF_CONFIG.stationaryStack.burstMaxSpeed, surfBurstOverdrive))
      : normalSurfCap;
    const maxSurfBonus = S.vessel.stage === 0 ? Math.max(0, maxSurfCap - baseSpeed) : 0;
    if (S.vessel.stage === 0 && (!activeSafeZone || isInSurfPracticeZone(S.vessel.x, S.vessel.z))) {
      const waveAcc = calculateWaveAcceleration({
        movementDirection: { x: fwdX, z: fwdZ },
        speed: Math.max(0, shipSpeed),
        wave: liveWave,
        onWater: true,
        wantsForward: Boolean(player.keys.w || waveBoostT > 0),
      });
      if (player.keys.w || waveBoostT > 0) {
        const boostAdd = waveBoostT > 0 ? 7.5 : 0;
        const deltaBonus = (waveAcc * attrs.surfPumpMult + boostAdd) * dt;
        surfBonusSpeed = clamp(surfBonusSpeed + deltaBonus, 0, maxSurfBonus);
        if (waveAcc <= 0 && boostAdd === 0) {
          surfBonusSpeed = Math.max(0, surfBonusSpeed - SURF_CONFIG.waves.naturalBonusDecay * dt);
        }
      } else {
        surfBonusSpeed *= Math.exp(-(player.keys.s ? 3.5 : SURF_CONFIG.waves.naturalBonusDecay) * dt);
      }
    } else {
      surfBonusSpeed *= Math.exp(-1.8 * dt);
      if (surfBonusSpeed < 0.05) surfBonusSpeed = 0;
    }

    const accel = ((curStage.accel ?? 10) + (S.vessel.stage === 0 ? surfBonusSpeed * 0.25 : 0)) * sailingSpeedMult;
    const drag = curStage.drag ?? 1.5;
    const boostMult = waveBoostT > 0 ? 1.20 : 1.0;
    const straightPenalty = S.vessel.stage === 0 && waveRel.headOnOpposing && liveWaveScale > 0.2 && waveBoostT <= 0 ? 0.78 : 1.0;
    const normalMaxFwd = S.vessel.stage === 0
      ? Math.max(surfBurstOverdrive, Math.min(maxSurfCap, (baseSpeed + surfBonusSpeed) * straightPenalty))
      : baseSpeed;
    const flyMode = Boolean(S.devBossFly && _bossFlyAirborne);
    _bossFlyActive = flyMode;
    const maxFwd = flyMode ? 300 : normalMaxFwd * boostMult;
    _lastMaxFwdSpeed = Math.max(8, normalMaxFwd);
    const maxRev = flyMode ? -120 : -baseSpeed * 0.42;

    if (flyMode) {
      _bossFlyAlt = lerp(_bossFlyAlt, 18.0, Math.min(1, dt * 6));
      if (player.keys.w || waveBoostT > 0) {
        shipSpeed = Math.min(300, shipSpeed + 420 * dt);
      } else if (player.keys.s) {
        shipSpeed = Math.max(maxRev, shipSpeed - 420 * dt);
      } else {
        shipSpeed *= Math.exp(-4.5 * dt);
        if (Math.abs(shipSpeed) < 0.2) shipSpeed = 0;
      }
    } else {
      if (_bossFlyAlt > 0.01) _bossFlyAlt = Math.max(0, _bossFlyAlt - dt * 22);
      if (player.keys.w || waveBoostT > 0) {
        shipSpeed = Math.min(maxFwd, shipSpeed + accel * (waveBoostT > 0 ? 2.1 : 1.0) * dt);
      } else if (player.keys.s) {
        shipSpeed = Math.max(maxRev, shipSpeed - accel * 1.25 * dt);
      } else {
        shipSpeed *= Math.exp(-drag * dt);
        if (Math.abs(shipSpeed) < 0.08) shipSpeed = 0;
      }
    }

    const previousX = S.vessel.x;
    const previousZ = S.vessel.z;
    S.vessel.x += fwdX * shipSpeed * dt;
    S.vessel.z += fwdZ * shipSpeed * dt;
    if (!inDragonArena) wrapVesselState(true);
    if (!inSeparateEncounter && tryEnterDragonArena(previousX, previousZ)) return;
    if (inDragonArena && Math.hypot(S.vessel.x, S.vessel.z) > DRAGON_ARENA_RADIUS) {
      leaveDragonArena("已撤出深渊龙巢。再次驶进入口 500 米范围即可挑战。");
      return;
    }

    // Solid Sea Rock & Island collision: ONLY colliding with rocks/islands consumes hull durability!
    const shipColRadius = S.vessel.stage === 0 ? 2.1 : 3.5 + S.vessel.stage * 2.4;
    const boatHit = !inSeparateEncounter && !_bossFlyActive && _bossFlyAlt <= 0.05 && npcTraffic.resolveBoatCollision(
      previousX, previousZ, S.vessel.x, S.vessel.z, vessel.getHullBounds(), S.vessel.heading, shipSpeed
    );
    if (boatHit) {
      // Push clear of the NPC hull and preserve tangential slide so colliding never pins the boat in place!
      S.vessel.x = boatHit.x + boatHit.nx * 0.45;
      S.vessel.z = boatHit.z + boatHit.nz * 0.45;
      const intoDot = fwdX * (-boatHit.nx) + fwdZ * (-boatHit.nz);
      if (intoDot > 0.55) {
        shipSpeed = Math.min(-3.6, -Math.abs(shipSpeed) * 0.35);
      } else {
        shipSpeed *= 0.68;
      }
      if (boatHit.speed > 5 && boatHitCd === 0) {
        boatHitCd = 1.1;
        const damage = Math.min(55, 5 + boatHit.speed * 1.3) * attrs.ramWearMult;
        const otherHp = npcTraffic.applyHullDamage(boatHit.boat, Math.round(damage * 0.8));
        S.vessel.hp = Math.max(0, S.vessel.hp - damage);
        hud.showMoorTip(`撞到${boatHit.label}！船体 -${Math.max(0.1, Math.round(damage * 10) / 10)} 耐久 · 对方耐久 ${otherHp}`);
        audio.play("snap");
        rig.addShake(0.55);
        if (S.vessel.hp === 0 && !trySaveFromCapsize(maxVesselHp)) {
          vessel.capsized = true;
          isSailing = false;
          openingCampaign.onCapsizeDropGear(S, S.vessel.x, S.vessel.z, hud);
        capsizeBanner?.classList.remove("hidden");
        }
      }
    }
    if (surfState.collisionCooldown > 0) {
      surfState.collisionCooldown = Math.max(0, surfState.collisionCooldown - dt);
    }
    let colRes = (!inDragonArena && !_bossFlyActive && _bossFlyAlt <= 0.05)
      ? resolveUnifiedVesselCollision({
          prevX: previousX,
          prevZ: previousZ,
          nextX: S.vessel.x,
          nextZ: S.vessel.z,
          waterY: waterHeightAt(S.vessel.x, S.vessel.z),
          hullRadius: shipColRadius,
          obstacles: oceanLife.getSolidObstacles(S.vessel.x, S.vessel.z),
          resolveIslandCollision: (x, z, r) => oceanLife.resolveIslandCollision(x, z, r),
        })
      : null;
    if (!inDragonArena && !_bossFlyActive && _bossFlyAlt <= 0.05) {
      const shoreHit = CENTRAL_CONTINENT_DEV_FOCUS
        ? null
        : proceduralTerrain.resolveVesselTerrainSweep({
        prevX: previousX,
        prevZ: previousZ,
        nextX: colRes ? colRes.x : S.vessel.x,
        nextZ: colRes ? colRes.z : S.vessel.z,
        hullRadius: shipColRadius,
        draftHeight: S.vessel.stage === 0 ? 0.05 : -0.35,
      });
      if (shoreHit?.hit) {
        colRes = {
          x: shoreHit.x,
          z: shoreHit.z,
          hitIsland: { label: shoreHit.label, nx: shoreHit.nx, nz: shoreHit.nz, swept: true },
        };
      }
    }
    if (colRes?.hitIsland) {
      const impactSpeed = Math.abs(shipSpeed);
      S.vessel.x = colRes.x;
      S.vessel.z = colRes.z;
      shipSpeed = -Math.sign(shipSpeed || 1) * Math.min(3.5, impactSpeed * 0.25);
      surfBonusSpeed *= 0.25;
      if (S.vessel.stage === 0) {
        const intoRatio = clamp(-(fwdX * (colRes.hitIsland.nx || 0) + fwdZ * (colRes.hitIsland.nz || 0)), 0.25, 1);
        const dmgRes = applySurfRockDamage({
          state: surfState,
          vesselState: S.vessel,
          impactSpeed,
          normalImpactRatio: intoRatio,
          damageMultiplier: attrs.ramWearMult,
        });
        if (dmgRes.damage > 0) {
          hud.updateHullHp(S.vessel.hp, maxVesselHp);
          audio.play("snap");
          hud.shake();
          rig.addShake(0.5);
          hud.showMoorTip(`🪨 冲浪板撞上${colRes.hitIsland.label || "礁石"}！耐久 -${dmgRes.damage}（剩余 ${S.vessel.hp}）`);
          if (dmgRes.capsized) {
            triggerSurfboardCapsize();
          } else {
            saveGame();
          }
        }
      } else if (impactSpeed > 6 && islandHitCd <= 0) {
        islandHitCd = 1.1;
        const wearMult = attrs.ramWearMult;
        const dmg = Math.min(45, 8 + impactSpeed * 0.65) * wearMult;
        const damageLabel = dmg < 0.01 ? "<0.01" : Number(dmg.toFixed(2));
        S.vessel.hp = Math.max(0, S.vessel.hp - dmg);
        hud.updateHullHp(S.vessel.hp, maxVesselHp);
        audio.play("snap");
        hud.shake();
        rig.addShake(0.5);
        hud.showMoorTip(`🪨 撞上礁石/岛屿！船体耐久 -${damageLabel}`);
        if (S.vessel.hp <= 0 && !trySaveFromCapsize(maxVesselHp)) {
          vessel.capsized = true;
          isSailing = false;
          hud.updateVoyage(S.vessel.distance, S.vessel.stage, false, activeSafeZone, false, 0, null, nearRock);
          openingCampaign.onCapsizeDropGear(S, S.vessel.x, S.vessel.z, hud);
          capsizeBanner?.classList.remove("hidden");
        }
      }
    }

    // Crew 【甲板木匠】 skill + Captain 【坚固】 attribute passively repair hull while sailing!
    const totalRepair = crewB.repairPerSec + attrs.hullSelfRepair;
    if (totalRepair > 0 && S.vessel.hp < maxVesselHp) {
      S.vessel.hp = Math.min(maxVesselHp, S.vessel.hp + totalRepair * dt);
    }

    wrapVesselState(true);

    if (!inDragonArena) syncOceanZone(false);
    hud.updateVoyage(S.vessel.distance, S.vessel.stage, true, activeSafeZone, false, shipSpeed, null, nearRock);

    const vz = getVoyageZone(S.vessel.distance);
    const salvagePickupR = 6.8 + S.vessel.stage * 1.95;
    const autoPicked = inDragonArena ? [] : oceanLife.collectNear(S.vessel.x, S.vessel.z, salvagePickupR, vz.maxFishSizeTier, true);
    if (autoPicked.length) grantSalvage(autoPicked);
  } else {
    shipSpeed *= Math.exp(-3.0 * dt);
    if (Math.abs(shipSpeed) < 0.05) shipSpeed = 0;
    // Even while moored, push boat cleanly out of any solid island rock so it can NEVER sit buried inside grass!
    const moorCol = !inDragonArena && oceanLife.resolveIslandCollision(S.vessel.x, S.vessel.z, 3.8 + S.vessel.stage * 2.4);
    if (moorCol?.hitIsland) {
      S.vessel.x = moorCol.x;
      S.vessel.z = moorCol.z;
      wrapVesselState(true);
    }
  }

  // Spatial Ocean Atmosphere:
  // Defeating the dragon calms only the first sea.
  // - During Final Boss Phase 2 (Reverse-Fishing Surfboard Escape), max-tier towering waves (4.6) roar back for the 45s climax!
  activeSafeZone = inSeparateEncounter ? null : getSafeZoneAt(S.vessel.x, S.vessel.z);
  const safeEdgeFactor = activeSafeZone
    ? clamp(1 - (Math.hypot(S.vessel.x - activeSafeZone.x, S.vessel.z - activeSafeZone.z) / activeSafeZone.radius) * 0.4, 0.7, 1)
    : 0;
  const distM = S.vessel.distance;
  const spatialDayFactor = inDragonArena ? 0.16 : inFinalEscape
    ? 0.08
    : calmWorld
      ? 1.0
      : getAmbientDayFactor(distM);
  const nightFactor = 1 - spatialDayFactor;
  const deepNightWave = getSeaWaveScale(distM);
  nearRock = inSeparateEncounter ? null : oceanLife.getNearFishingRock(S.vessel.x, S.vessel.z, S.vessel.stage);
  const protectedMooring = Boolean(S.vessel.moored && nearRock);
  const guardedHarbor = Boolean(activeSafeZone && (!activeSafeZone.isCustom || activeSafeZone.breakwater || onIsland));
  const protectedWaters = guardedHarbor || protectedMooring || inSeparateEncounter;
  const calmHere = Boolean(S.boss?.ramDefeated) && distM < FIRST_SEA_LIMIT;
  const waveScale = inDragonArena ? DRAGON_ARENA_WAVE_SCALE : inFinalEscape ? 4.6 : calmHere ? 0 : protectedMooring ? 0.14
    : lerp(deepNightWave, 0.14, activeSafeZone?.isCustom
      ? (activeSafeZone.breakwater ? safeEdgeFactor : safeEdgeFactor * 0.45) : safeEdgeFactor);
  const waveExcess = getVesselWaveExcess(curStage.stage, waveScale);
  const totalWaveStab = crewB.waveStab;
  const danger = inDragonArena ? 0.35 : inFinalEscape
    ? 0.92
    : calmWorld
      ? 0
      : !protectedWaters && waveExcess > 0
        ? clamp(waveExcess / 1.15, 0, 1) * (1 - totalWaveStab) / attrs.waveResistance
        : 0;

  vessel.setWorldTransform(S.vessel.x, S.vessel.z, S.vessel.heading);
  const surfRatio = S.vessel.stage === 0 ? clamp((shipSpeed - 12) / 36, 0, 1) : 0;
  // High-speed hydroplaning stabilizes the surfboard on bigger waves!
  const surfStab = S.vessel.stage === 0 ? 1 - surfRatio * 0.55 : 1;
  const flyInAir = Boolean(_bossFlyActive || _bossFlyAlt > 0.05);
  const { justCapsized, tiltRatio } = vessel.update(dt, {
    sailing: steeringActive && !vessel.capsized,
    waveTime: water.time,
    waveScale: flyInAir ? 0 : waveScale,
    danger: gameplay && !onIsland && !swimming && !crossing && !_bossFlyActive && _bossFlyAlt <= 0.05 ? danger * surfStab : 0,
    turnInput,
    headOn,
    nightFactor,
    surfRatio,
    speed: shipSpeed,
  });
  if (_bossFlyAlt > 0.01 && vessel.root) vessel.root.position.y = _bossFlyAlt;

  // Emit V-shaped foam wake behind moving surfboard or vessel
  if (gameplay && !onIsland && !surfAirborne && !vessel.capsized && Math.abs(shipSpeed) > 1.8) {
    wakeEmitTimer -= dt;
    if (wakeEmitTimer <= 0) {
      const wy = waterHeightAt(S.vessel.x, S.vessel.z);
      const halfW = S.vessel.stage === 0 ? 0.42 : 0.9 + S.vessel.stage * 0.45;
      effects.wakeEmit(S.vessel.x, wy, S.vessel.z, S.vessel.heading, shipSpeed, halfW);
      wakeEmitTimer = clamp(0.16 - Math.abs(shipSpeed) * 0.0028, 0.055, 0.14);
    }
  }
  // Update Surf Combo timer & callout banner visibility
  if (surfCalloutTimer > 0) {
    surfCalloutTimer = Math.max(0, surfCalloutTimer - dt);
    if (surfCalloutTimer === 0 && surfCalloutEl) surfCalloutEl.classList.add("hidden");
  }
  if (surfCombo > 0) {
    if (!gameplay || onIsland || swimming || S.vessel.stage !== 0 || S.vessel.moored || vessel.capsized) {
      resetSurfCombo(false);
    } else if (!surfAirborne) {
      surfComboTimer = Math.max(0, surfComboTimer - dt);
      if (surfComboTimer === 0) resetSurfCombo(false);
    }
    if (surfComboHudEl && (surfState.stationaryStackMode || surfState.stationaryReleaseTimer > 0) && surfState.stackCount > 0) {
      const liveSpins = (surfState.totalStackedSpins || 0) + (surfAirborne?.completedSpins || 0);
      surfComboHudEl.classList.remove("hidden");
      surfComboMultEl.textContent = `原地蓄力 ×${surfState.stackCount}/${SURF_CONFIG.stationaryStack.maxStacks} · 转体${liveSpins}圈 · 按W弹射`;
      surfComboFillEl.style.width = `${clamp((surfState.stackCount / SURF_CONFIG.stationaryStack.maxStacks) * 100, 0, 100)}%`;
    } else if (surfCombo > 0 && surfComboHudEl) {
      surfComboHudEl.classList.remove("hidden");
      surfComboMultEl.textContent = `×${surfCombo}`;
      surfComboFillEl.style.width = `${clamp((surfComboTimer / SURF_COMBO_WINDOW) * 100, 0, 100)}%`;
    }
  } else if (surfComboHudEl) {
    surfComboHudEl.classList.add("hidden");
  }

  // SURF_GAMEPLAY_V3: Fixed-Step Airborne Physics, Unlimited Rotations, White-to-Red Physical Contact Ring & Rebound
  surfLandingRing.visible = false;
  if (gameplay && surfState.activeJump && !surfState.rescueRequired) {
    surfFixedAccum = Math.min(0.1, surfFixedAccum + dt);
    const stepDt = SURF_CONFIG.physics.fixedStep;
    let subSteps = 0;
    const turnKey = Number(Boolean(player.keys.d)) - Number(Boolean(player.keys.a));

    while (surfFixedAccum >= stepDt && subSteps < SURF_CONFIG.physics.maxSubSteps && surfState.activeJump) {
      surfFixedAccum -= stepDt;
      subSteps += 1;
      const jump = surfState.activeJump;
      const prevSpins = jump.completedSpins;
      const addedSpins = updateSurfRotation(jump, turnKey, stepDt);
      if (addedSpins > 0 && jump.completedSpins > prevSpins) {
        audio.play("buy");
        showSurfCallout(`🌀 ${jump.completedSpins * 360}° SPIN!`, `空中完成 ${jump.completedSpins * 360}°！落水变红瞬间按空格反跳！`, "spin", 1.5);
      }

      const prevX = S.vessel.x;
      const prevZ = S.vessel.z;
      const airHorizSpeed = jump.stationaryStackMode ? 0 : jump.boardSpeed;
      if (jump.stationaryStackMode && turnInput !== 0) {
        S.vessel.heading += turnInput * curStage.turnSpeed * 0.45 * stepDt;
      }
      const nextX = prevX + Math.sin(jump.travelHeading) * airHorizSpeed * stepDt;
      const nextZ = prevZ - Math.cos(jump.travelHeading) * airHorizSpeed * stepDt;

      // Swept airborne collision (allows clearing low obstacles if boardBottomY > topY!)
      if (surfState.collisionCooldown > 0) {
        surfState.collisionCooldown = Math.max(0, surfState.collisionCooldown - stepDt);
      }
      const airHit = !inDragonArena
        ? sweepObstacleCollision({
            prevX,
            prevZ,
            nextX,
            nextZ,
            boardBottomY: jump.boardBottomY,
            boardRadius: 2.1,
            obstacles: oceanLife.getSolidObstacles(nextX, nextZ),
          })
        : null;
      if (airHit) {
        S.vessel.x = airHit.x;
        S.vessel.z = airHit.z;
        const dmgRes = applySurfRockDamage({
          state: surfState,
          vesselState: S.vessel,
          impactSpeed: jump.boardSpeed,
          normalImpactRatio: 0.85,
          damageMultiplier: attrs.ramWearMult,
        });
        surfState.activeJump = null;
        surfAirborne = null;
        shipSpeed = 0;
        if (dmgRes.damage > 0) {
          hud.updateHullHp(S.vessel.hp, economy.getVesselMaxHp());
          audio.play("snap");
          hud.shake();
          rig.addShake(0.55);
          hud.showMoorTip(`🪨 空中撞上${airHit.obstacle.label || "礁石"}！耐久 -${dmgRes.damage}`);
          if (dmgRes.capsized) triggerSurfboardCapsize();
          else saveGame();
        }
        break;
      }

      S.vessel.x = nextX;
      S.vessel.z = nextZ;
      wrapVesselState(true);
      shipSpeed = jump.boardSpeed;

      const prevWaterY = sharedWaveField.sample(prevX, prevZ, water.time).height;
      const prevGap = jump.boardBottomY - prevWaterY;
      stepSurfAirborne(jump, stepDt, prevWaterY);
      const nextWaterY = sharedWaveField.sample(S.vessel.x, S.vessel.z, water.time).height;
      const nextGap = jump.boardBottomY - nextWaterY;

      const predX = S.vessel.x + Math.sin(jump.travelHeading) * jump.boardSpeed * 0.08;
      const predZ = S.vessel.z - Math.cos(jump.travelHeading) * jump.boardSpeed * 0.08;
      const predWaterY = sharedWaveField.sample(predX, predZ, water.time + 0.08).height;
      const landingInfo = evaluateLandingWindow({
        jump,
        currentWaterY: nextWaterY,
        predictedWaterY: predWaterY,
        predictionDt: 0.08,
      });
      updateLandingRing({
        state: surfState,
        ring: surfLandingRing,
        material: surfLandingRingMat,
        landingInfo,
        x: S.vessel.x,
        z: S.vessel.z,
        waterY: nextWaterY,
      });

      // First physical water contact: previousGap > 0 && nextGap <= 0 (or vy < 0 && nextGap <= 0)
      if (jump.vy < 0 && (nextGap <= 0 || (prevGap > 0 && nextGap <= 0))) {
        const crestNow = sampleLocalCrest({ x: S.vessel.x, z: S.vessel.z, time: water.time, waveField: sharedWaveField });
        const nextLaunch = getLaunchParameters({
          speed: jump.boardSpeed,
          crestScore: Math.max(0.35, crestNow.crestScore),
          validatedSpeedLimit: SURF_CONFIG.physics.maxSafeSurfSpeed,
        });
        const settled = settleSurfContact({
          state: surfState,
          contactWaterY: nextWaterY,
          currentSpeed: jump.boardSpeed,
          validatedSpeedLimit: SURF_CONFIG.physics.maxSafeSurfSpeed,
          nextLaunchParameters: nextLaunch,
          forwardPressed: Boolean(player.keys.w),
        });
        if (settled?.type === "STATIONARY_BURST_LAUNCH") {
          surfAirborne = null;
          surfLandingRing.visible = false;
          surfCombo = settled.stackCount || 1;
          surfComboTimer = SURF_COMBO_WINDOW;
          shipSpeed = settled.speed;
          surfBurstOverdrive = Math.max(surfBurstOverdrive, settled.speed);
          surfBonusSpeed = Math.max(surfBonusSpeed, settled.speed);
          audio.play("whoosh");
          rig.addShake(0.28);
          showSurfCallout(
            `🔥 原地蓄力弹射 ×${settled.stackCount}/5`,
            `朝当前方向飙出 ${settled.speed.toFixed(1)} m/s（转体 ${settled.completedSpins} 圈）`
          );
          break;
        }
        if (settled?.type === "PERFECT_REBOUND") {
          surfAirborne = surfState.activeJump;
          surfCombo = settled.combo;
          surfComboTimer = SURF_COMBO_WINDOW;
          if (settled.stationaryStackMode) {
            shipSpeed = 0;
            showSurfCallout(
              `原地蓄力 ×${settled.stackCount}/${SURF_CONFIG.stationaryStack.maxStacks} · 按 W 弹射！`,
              `蓄力速度 ${settled.stackedBurstSpeed.toFixed(1)} m/s · 累计转体 ${surfState.totalStackedSpins} 圈`
            );
          } else {
            shipSpeed = settled.speed;
            surfBonusSpeed = Math.max(surfBonusSpeed, settled.speed - curStage.speed * sailingSpeedMult);
          }
          if (!surfState.settledJumpIds.has(settled.jumpId)) {
            surfState.settledJumpIds.add(settled.jumpId);
            const goldReward = 8 * Math.min(5, settled.combo) + settled.completedSpins * 15;
            awardSurfGold(goldReward);
            showSurfCallout(
              getSurfCallout(settled.combo, settled.completedSpins),
              `完美触水反跳 +${settled.speedBoost.toFixed(1)}m/s · +🪙${goldReward}`,
              settled.completedSpins > 0 ? "spin" : "gold",
              2.1
            );
          }
          audio.play("catch");
          effects.splash(new THREE.Vector3(S.vessel.x, nextWaterY + 0.15, S.vessel.z), 1.45);
        } else {
          surfAirborne = null;
          surfLandingRing.visible = false;
          resetSurfCombo(false);
          vessel.root.position.y = nextWaterY;
          audio.play("plip");
          effects.splash(new THREE.Vector3(S.vessel.x, nextWaterY + 0.12, S.vessel.z), 0.85);
        }
        break;
      }
    }

    if (surfState.activeJump) {
      const air = surfState.activeJump;
      const bSurfY = waterHeightAt(S.vessel.x, S.vessel.z);
      vessel.setWorldTransform(S.vessel.x, S.vessel.z, air.travelHeading + air.boardSpin);
      vessel.root.position.y = Math.max(bSurfY, air.boardBottomY);
      vessel.tiltPivot.rotation.x = clamp(air.vy * 0.042, -0.22, 0.34);
      vessel.tiltPivot.rotation.z = clamp(turnKey * 0.24, -0.28, 0.28);
      surfLandingRing.scale.setScalar(air.perfectWindowOpen ? 1.08 + Math.sin(water.time * 18) * 0.08 : 0.94);
    }
  } else {
    surfAirborne = null;
  }
  // Advance runaway surfboard when player misses landing: glides forward (max 50m) into nearest reef and loses durability
  if (gameplay && runawayBoard && swimming && S.vessel.stage === 0) {
    runawayBoard.timeLeft -= dt;
    const fx = Math.sin(runawayBoard.heading);
    const fz = -Math.cos(runawayBoard.heading);
    const reefs = oceanLife.getMapReefs(S.vessel.x, S.vessel.z);
    let nearestRock = null;
    let bestD = 50;
    for (const r of reefs) {
      const rx = r.x - S.vessel.x, rz = r.z - S.vessel.z;
      const d = Math.hypot(rx, rz);
      if (d < bestD && (rx * fx + rz * fz) > 0) { bestD = d; nearestRock = r; }
    }
    if (nearestRock) {
      const targetYaw = Math.atan2(nearestRock.x - S.vessel.x, -(nearestRock.z - S.vessel.z));
      const diff = Math.atan2(Math.sin(targetYaw - runawayBoard.heading), Math.cos(targetYaw - runawayBoard.heading));
      runawayBoard.heading += clamp(diff, -1.35 * dt, 1.35 * dt);
    }
    S.vessel.heading = runawayBoard.heading;
    S.vessel.x += Math.sin(runawayBoard.heading) * runawayBoard.speed * dt;
    S.vessel.z += -Math.cos(runawayBoard.heading) * runawayBoard.speed * dt;
    wrapVesselState(false);
    const distFromOrigin = Math.hypot(S.vessel.x - runawayBoard.originX, S.vessel.z - runawayBoard.originZ);
    const distFromSwimmer = Math.hypot(S.vessel.x - waterAvatar.x, S.vessel.z - waterAvatar.z);
    const reachedMaxDrift = distFromSwimmer >= 50 || distFromOrigin >= 50;
    if (distFromOrigin > 50) {
      const k = 50 / distFromOrigin;
      S.vessel.x = runawayBoard.originX + (S.vessel.x - runawayBoard.originX) * k;
      S.vessel.z = runawayBoard.originZ + (S.vessel.z - runawayBoard.originZ) * k;
    }
    const clampedSwimmerDist = Math.hypot(S.vessel.x - waterAvatar.x, S.vessel.z - waterAvatar.z);
    if (clampedSwimmerDist > 50) {
      const k = 50 / clampedSwimmerDist;
      S.vessel.x = waterAvatar.x + (S.vessel.x - waterAvatar.x) * k;
      S.vessel.z = waterAvatar.z + (S.vessel.z - waterAvatar.z) * k;
    }
    wrapVesselState(true);
    const bwy = waterHeightAt(S.vessel.x, S.vessel.z);
    effects.wakeEmit(S.vessel.x, bwy, S.vessel.z, runawayBoard.heading, runawayBoard.speed, 0.42);
    const rockHit = !inDragonArena && oceanLife.resolveIslandCollision(S.vessel.x, S.vessel.z, 2.2);
    if (rockHit?.hitIsland) {
      S.vessel.x = rockHit.x;
      S.vessel.z = rockHit.z;
      const dmgRes = applySurfRockDamage({
        state: surfState,
        vesselState: S.vessel,
        impactSpeed: runawayBoard.speed,
        normalImpactRatio: 1,
        damageMultiplier: 1,
      });
      hud.updateHullHp(S.vessel.hp, economy.getVesselMaxHp());
      audio.play('snap');
      effects.splash(new THREE.Vector3(S.vessel.x, bwy + 0.2, S.vessel.z), 1.4);
      runawayBoard = null;
      if (dmgRes.capsized) {
        triggerSurfboardCapsize();
      } else {
        hud.showMoorTip(`🪨 冲浪板滑走撞上礁石！耐久 -${dmgRes.damage}（剩余 ${S.vessel.hp}），游过去接回滑板吧！`, 3600);
        saveGame();
      }
    } else if (reachedMaxDrift) {
      hud.showMoorTip('🏄 冲浪板在 50 米外停稳了，游过去接回吧！', 2800);
      runawayBoard = null;
    } else if (runawayBoard.timeLeft <= 0) {
      runawayBoard = null;
    }
  }
  if (gameplay && (swimming || crossing)) advanceWaterAvatar(dt);
  if (justCapsized && !_bossFlyActive && _bossFlyAlt <= 0.05) {
    if (inDragonArena) {
      leaveDragonArena("船只在龙巢里翻覆，已返回入口外。");
      return;
    }
    if (inFinalEscape) {
      failFinalStage("冲浪板在最高级海浪中翻沉了！");
    } else if (!trySaveFromCapsize(maxVesselHp)) {
      // Boat was PHYSICALLY flipped upside down by a deep-sea wave!
      isSailing = false;
      bite.cancel();
      bobber.hide();
      if (fight.active) fight.end();
      if (!machine.is(Phase.IDLE)) machine.set(Phase.IDLE);
      audio.play("splash", { strength: 1.6 });
      effects.splash(new THREE.Vector3(S.vessel.x, 0.2, S.vessel.z), 1.6);
      hud.shake();
      rig.addShake(0.75);
      hud.updateVoyage(S.vessel.distance, S.vessel.stage, false, activeSafeZone, false, 0, null, nearRock);
      capsizeBanner?.classList.remove("hidden");
    }
  }

  if (gameplay) {
    const stabilityPct = vessel.capsized ? 0 : Math.round((1 - tiltRatio) * 100);
    hud.updateStability(stabilityPct, vessel.capsized ? 1 : danger);
  }

  const isNightNow = !calmWorld;
  if (gameplay && !inDragonArena && !activeSafeZone && S.inventory.length >= 5) {
    nightElapsedSec += dt;
  } else if (gameplay && activeSafeZone) {
    // Inside a Safe Zone sanctuary: threat escalations cool down & moored hull gently repairs!
    nightElapsedSec = Math.max(0, nightElapsedSec - dt * 1.5);
    if (!isSailing && S.vessel.hp < maxVesselHp) {
      S.vessel.hp = Math.min(maxVesselHp, S.vessel.hp + 8 * dt);
    }
  }

  const atDock = inDragonArena ? null : getDockAt(S.vessel.x, S.vessel.z, S.vessel.stage);
  hud.updateVoyage(S.vessel.distance, S.vessel.stage, isSailing, activeIslandZone || activeSafeZone, onIsland, shipSpeed, atDock, nearRock);
  hud.updateHullHp(S.vessel.hp, maxVesselHp);
  hud.showFinalBossBanner(
    Boolean(S.boss?.ramDefeated) && activeSafeZone?.id === "harbor_0" && !inFinalSolo && phase === Phase.IDLE && !paused,
    Boolean(S.boss?.finalCleared)
  );

  // Dragon arena and the two final showdown phases.
  if (gameplay && inDragonArena) {
    const dRes = dragonBoss.updateArena(
      dt,
      S.vessel.x,
      S.vessel.z,
      shipSpeed,
      S.vessel.stage,
      water.time,
      waveScale
    );
    if (dRes.rammed) {
      audio.play("catch");
      hud.shake();
      rig.addShake(0.65);
      shipSpeed = -Math.max(8, shipSpeed * 0.45);
      hud.showMoorTip(`💥 重撞【深渊恶龙】造成 -${dRes.dmg} 伤害！（剩余 HP ${dRes.hp}/${dRes.maxHp}）`);
    }
    if (dRes.defeated) {
      S.boss.ramDefeated = true;
      leaveDragonArena();
      saveGame();
      audio.play("legendary");
      hud.updateBossBar({ show: false });
      hud.toast(`🎉 你击败了 ${DRAGON_VOYAGE_LABEL} 深渊恶龙！第一海域风浪平息！快回【阳光摸鱼大岛】挑战最终关卡！`, "gold");
      hud.showMoorTip("☀️ 恶龙伏诛！第一海域恢复晴朗平静！返回起点【阳光摸鱼大岛】按 K 开启最终垂钓关卡！", 6000);
      return;
    } else {
      hud.updateBossBar({
        show: true,
        kind: "boss",
        title: `🐉 深渊龙巢 · 恶龙 HP ${dRes.hp} / ${dRes.maxHp}`,
        sub: "高速驾船撞击恶龙 · 驶出红色界线可撤退",
        ratio: dRes.hp / dRes.maxHp,
      });
    }
  } else if (gameplay && dragonBoss.finalMode === "phase1_reel") {
    dragonBoss.updateFinalPhase1(dt, fight.fishPoint, water.time);
    hud.updateBossBar({ show: false });
  } else if (gameplay && dragonBoss.finalMode === "phase2_escape") {
    const esc = dragonBoss.updateFinalPhase2(dt, S.vessel.x, S.vessel.z, water.time, waveScale);
    if (esc) {
      // Apply Dragon's reverse-fishing line pull onto player's surfboard!
      S.vessel.x += esc.pullX * dt;
      S.vessel.z += esc.pullZ * dt;
      wrapVesselState(true);
      hud.updateBossBar({
        show: true,
        kind: "escape",
        title: `🔥 恶龙变身反钓你！冲浪逃亡倒计时：${esc.timeLeft.toFixed(1)}s`,
        sub: "在最高级巨浪上踩冲浪板狂奔 — 不可翻沉、不可碰到恶龙召唤的任何鱼！",
        ratio: esc.timeLeft / DRAGON_ESCAPE_DURATION,
      });
      if (esc.hitFish) {
        failFinalStage("被恶龙召唤的深海鱼碰到了！");
      } else if (esc.survived) {
        completeFinalVictory();
      }
    }
  }
  hud.updateHelm(steeringActive && !vessel.capsized, S.vessel.stage, turnInput, dt, shipSpeed, curStage.speed);
  const swimmerView = swimming || Boolean(crossing);
  const viewX = swimmerView ? waterAvatar.x : onIsland ? player.position.x : S.vessel.x;
  const viewZ = swimmerView ? waterAvatar.z : onIsland ? player.position.z : S.vessel.z;
  const viewWave = onIsland || swimmerView ? openWaterScaleAt(viewX, viewZ) : waveScale;
  worldRuntime.stepFrame({ x: viewX, z: viewZ }, { x: 0, z: 0 }, dt);
  if (!CENTRAL_CONTINENT_DEV_FOCUS) {
    proceduralTerrain.syncAround(viewX, viewZ, false, Math.sin(S.vessel.heading), -Math.cos(S.vessel.heading), Math.abs(shipSpeed));
  }
  water.setVesselCenter(viewX, viewZ);
  water.setWaveHeight(viewWave);
  if (!inDragonArena && shorelineMask.updateIfNeeded(viewX, viewZ, getAllSafeZones())) {
    water.setShorelineMask(shorelineMask.texture, shorelineMask.originX, shorelineMask.originZ, shorelineMask.size);
  }
  water.setHarborLight(inSeparateEncounter ? null : oceanLife.getHarborLight(viewX, viewZ));
  const activeSeaTier = getVoyageZone(S.vessel.distance).maxFishSizeTier;
  const closeToHarbor = !inSeparateEncounter && (onIsland || getAllSafeZones().some(island =>
    Math.hypot(island.x - viewX, island.z - viewZ) < island.radius + 35));
  audio.updateSeaSound(dt, phase === Phase.MENU || paused ? "" :
    closeToHarbor ? "shore" : "outer");
  const fishingAbcActive = !paused && phase === Phase.CHARGING;
  audio.updateFishingAbcMusic(dt, { active: fishingAbcActive, combo: zoneCombo.streak });
  const cargoOverload = harborRaid && distM < 250 ? 0 : economy.getCargoOverload();
  vessel.root.updateMatrixWorld(true);
  player.getWorldPos(playerWorldPos);
  const oceanState = inDragonArena ? {} : oceanLife.update(dt, S.vessel.x, S.vessel.z, waveScale, isNightNow, water.time, nightElapsedSec, activeSeaTier, {
    heading: S.vessel.heading,
    playerX: playerWorldPos.x,
    playerZ: playerWorldPos.z,
    hullBounds: vessel.getHullBounds(),
    canCollide: gameplay && !onIsland && !swimming && !crossing && !vessel.capsized && !protectedWaters && !_bossFlyActive && _bossFlyAlt <= 0.05,
    canRam: !nearRock && !inFinalSolo,
    inSafeZone: protectedWaters,
    onIsland,
    customIslands: inSeparateEncounter ? [] : S.customIslands,
    advanceRaids: gameplay && !inSeparateEncounter,
    cargoSize: cargoOverload,
    overload: cargoOverload,
    surfboard: S.vessel.stage === 0 && isSailing && Math.abs(shipSpeed) > 4,
    harborRaid,
  });
  if (!inDragonArena) {
    const ecoNow = Date.now();
    tickOceanEcology(S, ecoNow);
    detectPlayerObservations(S, { x: viewX, z: viewZ }, ecoNow);
  }
  const activeSchools = inDragonArena ? [] : tickFishSchools(S, dt);
  if (!inDragonArena) oceanLife.updateSchoolVisuals(activeSchools, viewX, viewZ, water.time, waveScale);
  npcTraffic.updateHarborRaidBoat(harborRaid, water.time, waveScale);
  npcTraffic.updateConstructionSites(viewX, viewZ, water.time, waveScale, !inSeparateEncounter);
  if (CENTRAL_CONTINENT_V2_ENABLED && npcTraffic?.group) npcTraffic.group.visible = false;
  if (!inDragonArena && !CENTRAL_CONTINENT_V2_ENABLED) npcTraffic.update(
    dt,
    S.vessel.x,
    S.vessel.z,
    waveScale,
    water.time,
    activeSeaTier,
    (customIsland, tax, boatName) => {
      customIsland.vaultMoney = (customIsland.vaultMoney || 0) + tax;
      if (activeSafeZone?.id === customIsland.id) {
        hud.showMoorTip(`💰 访客船【${boatName}】在你的安全岛钓鱼，上缴靠泊分成 +🪙${tax}！`, 2600);
      }
    },
    (sz, boatName, settlers) => {
      hud.toast(`⛵ 定居船【${boatName}】靠岸【${sz.name}】！新增 ${settlers.length} 名新岛民（含船长与船员），走近按 B 可招募！`, "gold");
    }, reportNpcCatch
  );
  if (oceanState.raidStart) {
    hud.toast(oceanState.raidStart.name + "遭到第 " + oceanState.raidStart.siege.wave + " 波恶鱼攻击！", "warn");
  }
  if (oceanState.raidDamage?.length) {
    const island = oceanState.raidDamage[0];
    hud.showMoorTip(island.name + "遭到袭击 · 基岩耐久 " + island.siege.integrity + "/100");
  }
  if (oceanState.raidStart || oceanState.raidDamage?.length || oceanState.raidDefended) saveGame();
  const predatorHits = oceanState?.hits || [];
  const predatorSlain = oceanState?.slain || [];
  hud.updateNightRaid(!protectedWaters && !vessel.capsized, oceanState.count, oceanState.charging,
    oceanState.threat, oceanState.attractReady && cargoOverload > 0 ? Math.max(1, Math.ceil(cargoOverload / 5)) : 0);
  hud.updateDragonBeacon(viewX, viewZ, inDragonArena ? dragonBoss.arenaDragonPos : DRAGON_WORLD_POS, inDragonArena);
  const questStatus = S.openingQuest && S.openingQuest.step !== "complete" ? "" : questText();
  questHud.classList.toggle("hidden", !questStatus || !gameplay || inSeparateEncounter || Boolean(localDuel()));
  if (questHud.textContent !== questStatus) questHud.textContent = questStatus;

  // Passive Owner Income from Crew Stationed on Player-Built Custom Safe Islands!
  if (gameplay && !inDragonArena && Array.isArray(S.customIslands) && S.customIslands.length > 0) {
    for (const ci of S.customIslands) {
      if (ci.siege?.integrity === 0 || !Array.isArray(ci.stationedCrew) || !ci.stationedCrew.length) continue;
      for (const m of ci.stationedCrew) {
        const spdFactor = Math.max(0.6, (m.speedPct ?? 100) / 100);
        const interval = Math.max(6.5, (18 - m.level * 0.7) / spdFactor);
        m._islT = (m._islT ?? Math.random() * interval * 0.5) + dt;
        if (m._islT >= interval) {
          m._islT = 0;
          const res = economy.registerIslandCrewIncome(m, ci);
          if (res.newSkillId) {
            const sk = CREW_SKILL_BY_ID[res.newSkillId];
            hud.toast(`✨ 驻岛船员【${m.name}】在【${ci.name}】升至 Lv.${m.level}，领悟新技能【${sk?.icon || ""}${sk?.name || ""}】！`, "gold");
          }
        }
      }
    }
  }

  // Unified Fleet Fishing Round Settlement (replaces old per-crew auto-timer loop!)
  if (gameplay && !inSeparateEncounter && !vessel.capsized && fleetFishing.activeRound) {
    const ffState = fleetFishing.update(Date.now());
    if (ffState.readyToSettle) {
      const curLoc = currentLoc();
      const seaTier = getVoyageZone(S.vessel.distance).maxFishSizeTier;
      const crewById = new Map((S.crew || []).map((m, idx) => [m.id || `crew_${idx}`, m]));
      const roundResults = [];
      const settled = fleetFishing.settleRound((cp) => {
        const member = crewById.get(cp.crewId);
        const rod = GEAR.rods[member?.rodIdx ?? 0] || GEAR.rods[0];
        const line = GEAR.lines[member?.lineIdx ?? 0] || GEAR.lines[0];
        const luckBonus = (member?.luckPct ?? 0) / 100;
        const crewCount = rollMultiFishCount(Math.max(1, zoneCombo.streak), 0);
        const fishList = rollIndependentRodCatches({
          location: curLoc,
          seaTier,
          zone: line.maxDepthM >= 45 ? "deep" : line.maxDepthM >= 25 ? "mid" : "shallow",
          hours: gclock.hours,
          weather: S.world.weather || "clear",
          letterIndex: castLetterIndex,
          bait: {
            biteSpeed: 1,
            bias: {
              common: 1,
              uncommon: 1 + rod.tier * 0.12 + luckBonus * 0.5,
              rare: 1 + rod.tier * 0.22 + luckBonus * 0.9,
              epic: 1 + rod.tier * 0.28 + luckBonus * 1.15,
              legendary: 1 + rod.tier * 0.35 + luckBonus * 1.4,
            },
          },
        }, crewCount);
        const sharePct = member?.sharePct ?? 50;
        const activeSchoolNow = findNearestActiveSchool(S, S.vessel.x, S.vessel.z);
        if (activeSchoolNow) consumeFishSchoolStock(activeSchoolNow, fishList.length);
        for (const f of fishList) {
          roundResults.push(economy.registerFleetFish(f, { crewName: cp.name, sharePct, skipSave: true }));
        }
        if (member) {
          member.catches = (member.catches || 0) + fishList.length;
        }
        return fishList;
      });
      if (settled.settled && roundResults.length > 0) {
        effects.splash(new THREE.Vector3(S.vessel.x + randRange(-4, 4), 0.25, S.vessel.z + randRange(-4, 4)), 0.8);
        events.emit("inventory");
        saveGame();
        const sum = summarizeFleetDiscoveries(roundResults);
        hud.toast(
          `⛵ 全船捕鱼轮次结算：船员捕获 ${roundResults.length} 条${sum?.hasMilestones ? " · " + sum.summaryText : ""}`,
          sum?.hasMilestones ? "gold" : "success"
        );
      }
    }
  } else if (vessel.capsized && fleetFishing.activeRound) {
    fleetFishing.cancelRound();
  }

  // Mouse cursor is hidden during live gameplay and ONLY visible when B (Bag) or menus/modals are open!
  const showCursor =
    paused || harborDialogue.open || adventure.open || duel.open || harborBoard.open ||
    residentBoard.isOpen || miningModal.active || teahouseModal.active || wordBossUI.active ||
    phase === Phase.MENU ||
    phase === Phase.BAG ||
    phase === Phase.SHOP ||
    phase === Phase.JOURNAL ||
    phase === Phase.MAP ||
    phase === Phase.VESSEL ||
    phase === Phase.CREW ||
    phase === Phase.RECRUIT ||
    catchCard.active ||
    vessel.capsized ||
    Boolean(finalVictoryModal && !finalVictoryModal.classList.contains("hidden")) ||
    (!mobileControls.enabled && (!frontierSurf.classList.contains("hidden") ||
      (onIsland && !harborTalk.classList.contains("hidden")) ||
      (phase === Phase.IDLE && !localDuel() && ["shop", "yard", "board"].some(nearPort)))) ||
    Boolean(S.boss?.ramDefeated && activeSafeZone?.id === "harbor_0" && !inFinalSolo && phase === Phase.IDLE);
  const showCursorNow = showCursor || rmbFreeCursor || Boolean(window.__isWorldInputBlocked?.());
  document.body.classList.toggle("cursor-hidden", !showCursorNow && !mobileControls.enabled);
  mobileControls.setVisible(gameplay && !showCursor);
  mobileControls.updateContext({
    inDragonArena,
    isSailing,
    onIsland,
    swimming: swimmerView,
    moored: S.vessel.moored,
    atDock,
    nearRock,
    nearNpc: nearIslandNpc,
    canFishFromShore: onIsland && Boolean(activeIslandZone),
    fishingPhase: phase,
  });
  if (showCursor && document.pointerLockElement) {
    try {
      document.exitPointerLock?.();
    } catch {}
  }

  if (gameplay && predatorSlain.length) {
    for (const s of predatorSlain) {
      effects.splash(new THREE.Vector3(s.x, 0.3, s.z), 1.6);
      audio.play("catch");
      rig.addShake(0.32);
      player.hop();
      if (s.harborRaid) {
        registerHarborRaidHit();
        continue;
      }
      if (s.killed) {
        // A bow ram against hostile fish does not wear the hull.
        const hunt = economy.registerRamHunt(activeSeaTier, S.vessel.distance);
        grantSalvage([{ label: `撞杀${s.threat.name}`, wood: 0, rope: 0, part: s.threat.rewardPart, money: s.threat.rewardMoney }]);

        const bagCap = economy.getBagCapacity();
        if (hunt.capFull) {
          hud.showMoorTip(`🐟 鱼篓已满（${hunt.cap}/${hunt.cap}条）！撞鱼不扣耐久，快回安全岛卖鱼！`);
        } else {
          hud.showMoorTip(`💥 撞杀【${s.threat.name}】捕获 +${hunt.count}条（鱼篓 ${S.inventory.length}/${bagCap} · 无耐久损耗）`);
        }
      }
    }
  }

  if (isNightNow && !protectedWaters && oceanState.threat && oceanState.threat.tier > lastThreatTier) {
    lastThreatTier = oceanState.threat.tier;
    if (lastThreatTier >= 2) {
      hud.toast(`🦈 海域危机升级！更庞大的【${oceanState.threat.name}】正在逼近！`, "warn");
    }
  }

  if (gameplay && !protectedWaters && predatorHits.length && !vessel.capsized) {
    let raidHit = false;
    for (const hit of predatorHits) {
      if (hit.harborRaid && S.vessel.stage === 0 && S.vessel.hp > 12) {
        if (!raidHit) {
          S.vessel.hp -= 12;
          raidHit = true;
          rig.addShake(0.5);
          hud.showMoorTip("恶鱼擦过冲浪板，耐久 -12。朝鱼群正面冲刺！");
        }
        continue;
      }
      effects.splash(new THREE.Vector3(hit.x, 0.3, hit.z), 1.5);
      audio.play("splash", { strength: 1.45 });
      hud.shake();
      rig.addShake(0.65);

      const th = hit.threat;
      // A flank or stern hit steals cargo from any vessel, including the surfboard.
      if (S.vessel.stage === 0 && surfboardHitCd > 0) continue;
      const currentOverload = economy.getCargoOverload();
      const rawLose = Math.max(1, Math.round((2 + th.tier * 2) * (1 - crewB.sharkGuard)));
      const maxSteal = Math.min(currentOverload, rawLose);
      let loseCount = 0;
      if (maxSteal > 0) {
        for (let idx = S.inventory.length - 1; idx >= 0 && loseCount < maxSteal; idx--) {
          const item = S.inventory[idx];
          if (item?.crown === "large" || item?.crown === "small") continue;
          S.inventory.splice(idx, 1);
          loseCount += 1;
        }
      }
      if (loseCount > 0) {
        events.emit("inventory");
        hud.showMoorTip(`🦈 ${th.name} 撞船抢走 ${loseCount} 条鱼，鱼篓还剩 ${S.inventory.length} 条。`);
      } else {
        hud.showMoorTip(`🦈 遭到【${th.name}】撞击，鱼篓已空。`);
      }

      let flipped;
      if (S.vessel.stage === 0) {
        surfboardHitCd = 1.4;
        shipSpeed *= 0.5;
        S.vessel.hp = Math.max(0, S.vessel.hp - (10 + th.tier * 4));
        flipped = S.vessel.hp === 0;
      } else {
        flipped = vessel.applyRamImpulse(hit.sideSign, (0.8 + th.tier * 0.22) * (1 - crewB.waveStab));
      }
      if (loseCount > 0 || S.vessel.stage === 0) saveGame();
      if (flipped && !trySaveFromCapsize(maxVesselHp)) {
        vessel.capsized = true;
        vessel.capsizeDir = hit.sideSign;
        isSailing = false;
        bite.cancel();
        bobber.hide();
        if (fight.active) fight.end();
        if (!machine.is(Phase.IDLE)) machine.set(Phase.IDLE);
        hud.updateVoyage(S.vessel.distance, S.vessel.stage, false, activeSafeZone, false, 0, atDock, nearRock);
        openingCampaign.onCapsizeDropGear(S, S.vessel.x, S.vessel.z, hud);
        capsizeBanner?.classList.remove("hidden");
      }
    }
  }
  const surfSpeedNorm = clamp((Math.abs(shipSpeed) - 6.5) / 18, 0, 1);
  const surfBoostFov = waveBoostT > 0 ? surfSpeedNorm * 1.5 : 0;
  const targetSurfFov = (S.vessel.stage === 0 && steeringActive && !S.vessel.moored && !vessel.capsized)
    ? clamp(surfSpeedNorm * 2.5 + surfBoostFov, 0, 4.0)
    : 0;
  rig.setSurfFovOffset(targetSurfFov);

  // BUILDING_SPATIAL_INTEGRITY_V4: Exact worldToLocal indoor volume detection (porch stays outdoor!)
  let insideRoomLabel = "";
  if (onIsland && activeIslandZone?.id === "harbor_0") {
    const insideBldg = buildingColliders.findContainingBuilding(playerWorldPos, window.__lastInsideBuildingId || null, 0.15);
    window.__lastInsideBuildingId = insideBldg?.id || null;
    if (insideBldg) insideRoomLabel = insideBldg.label || "";
  } else {
    window.__lastInsideBuildingId = null;
  }
  if (Array.isArray(oceanLife.harborInteriors)) {
    for (const room of oceanLife.harborInteriors) {
      if (room.roofGroup) room.roofGroup.visible = true;
    }
  }
  rig.setInteriorZoom(insideRoomLabel ? 1 : 0);
  if (gameplay && !inSeparateEncounter) {
    openingCampaign.update(dt, {
      S, oceanLife, playerPos: swimming ? waterAvatar : playerWorldPos, vesselPos: vessel.root.position,
      playerJumpY: player.jumpY, playerJumpVel: player.jumpVel, playerRoot: player.root,
      onBouncePlayer: () => { player.jumpVel = 9.4; player.squash = 0.72; },
      waterHeightAt, onIsland, swimming, isSailing, audio, effects, hud, saveGame, events,
      onArrivedIsland: (dropPos) => {
        scene.add(player.root);
        vessel.root.visible = true;
        S.vessel.x = dropPos.x;
        S.vessel.z = dropPos.z;
        wrapVesselState(true);
        S.vessel.moored = false;
        boardVessel(true);
        isSailing = false;
        shipSpeed = 0;
      },
      onArrivedHarbor: () => {
        scene.add(player.root);
        vessel.root.visible = true;
        const harbor0 = getAllSafeZones().find((z) => z.id === "harbor_0");
        if (harbor0) {
          S.vessel.x = 3.2;
          S.vessel.z = -6.2;
          wrapVesselState(true);
          S.vessel.moored = true;
          disembarkToIsland(harbor0, { x: 8.2, y: 1.85, z: -11.5, yaw: 0 }, true);
        }
      },
    });
    if (openingCampaign.ridingBoat) {
      // Stand upright ON TOP of the escort boat's front deck (parented to boat like an NPC; surfboard stowed, zero hull push-out!)
      if (player.root.parent !== openingCampaign.escortBoat) {
        openingCampaign.escortBoat.add(player.root);
      }
      vessel.root.visible = false;
      player.root.position.set(0.62, 1.30, 1.85);
      player.root.rotation.set(0, 0, 0);
      player.position.set(0.62, 1.30, 1.85);
      if (player.bodyPivot) {
        player.bodyPivot.rotation.set(0, 0, 0);
        player.bodyPivot.position.y = Math.sin(performance.now() * 0.004) * 0.03;
      }
      if (player.leftLeg) player.leftLeg.rotation.set(0, 0, 0);
      if (player.rightLeg) player.rightLeg.rotation.set(0, 0, 0);
      openingCampaign.getSideDropPos(_escortSidePos, 4.8);
      S.vessel.x = _escortSidePos.x;
      S.vessel.z = _escortSidePos.z;
      S.vessel.heading = openingCampaign.escortBoat.rotation.y;
      wrapVesselState(true);
      player.root.getWorldPosition(playerWorldPos);
    } else {
      if (player.root.parent === openingCampaign.escortBoat) {
        scene.add(player.root);
        vessel.root.visible = true;
      }
      if (openingCampaign.escortBoat.visible && !onIsland && (swimming || isSailing)) {
        // Gentle tight hull clearance only if actually clipping into the center of the boat when NOT riding
        const bx = openingCampaign.escortBoat.position.x;
        const bz = openingCampaign.escortBoat.position.z;
        const minClear = 2.4;
        if (swimming) {
          const dx = waterAvatar.x - bx, dz = waterAvatar.z - bz;
          const d = Math.hypot(dx, dz);
          if (d < minClear && d > 1e-4) {
            waterAvatar.x = bx + (dx / d) * minClear;
            waterAvatar.z = bz + (dz / d) * minClear;
          }
        } else {
          const dx = S.vessel.x - bx, dz = S.vessel.z - bz;
          const d = Math.hypot(dx, dz);
          if (d < minClear && d > 1e-4) {
            S.vessel.x = bx + (dx / d) * minClear;
            S.vessel.z = bz + (dz / d) * minClear;
            wrapVesselState(true);
          }
        }
      }
    }
  }
  // Sync dynamic M2 pier repair visuals & drift logs
  const oq = S.openingQuest;
  const lm = oceanLife.harborLandmarks;
  if (lm && oq) {
    if (lm.pierStonePillar) lm.pierStonePillar.visible = ["wood", "guard_pier", "complete"].includes(oq.step);
    if (lm.pierWoodRail) lm.pierWoodRail.visible = ["guard_pier", "complete"].includes(oq.step);
    if (Array.isArray(lm.driftLogs)) {
      const showLogs = oq.step === "wood";
      for (const dl of lm.driftLogs) {
        dl.mesh.visible = showLogs && !dl.collected;
        if (dl.mesh.visible && swimming) {
          const lp = dl.mesh.getWorldPosition(new THREE.Vector3());
          if (Math.hypot(waterAvatar.x - lp.x, waterAvatar.z - lp.z) < 2.6) {
            dl.collected = true;
            dl.mesh.visible = false;
            oq.woodCount = Math.min(2, (oq.woodCount || 0) + 1);
            S.materials.wood = (S.materials.wood || 0) + 1;
            audio.play("buy");
            hud.toast(`🪵 已捞回漂木 (${oq.woodCount}/2)！${oq.woodCount >= 2 ? "从沙坡上岸交给阳光岛主吧！" : "继续捞下一截！"}`, "gold");
            saveGame();
          }
        }
      }
    }
  }
  if (insideRoomLabel && gameplay && machine.is(Phase.IDLE)) {
    if (insideRoomLabel === "钓鱼工坊" && oq && (oq.step === "get_rod" || oq.step === "workshop" || !oq.hasRod)) {
      hud.setPrompt("🎣 【钓鱼工坊】按 <b>B</b> 免费领取新手鱼竿与鱼线！");
    } else if (insideRoomLabel === "海边小馆" && oq?.step === "tavern_pk") {
      hud.setPrompt(oq.tavernWon ? "🏆 【海边小馆】按 <b>B</b> 交付酒馆战利品鱼称重上榜！" : "🎣 【海边小馆】按 <b>B</b> 接 5 条鱼教学 PK 挑战！");
    } else {
      const hasTeaIntel = insideRoomLabel === "阳光茶馆" && hasNewValidTeahouseIntel(S, "harbor_0");
      hud.setPrompt(
        insideRoomLabel === "阳光茶馆"
          ? `${hasTeaIntel ? "❗ " : "🍵 "}【阳光茶馆 · 海洋情报网】按 <b>B</b> 交易今日海洋见闻与情报`
          : `🏠 已进入【${insideRoomLabel}】室内视角 · 走出门口返回阳光岛广场`
      );
    }
  }

  water.update(dt * (steeringActive ? 1.45 : 1.0), dt);
  wordBossUI.update(dt);
  if (gameplay && !inSeparateEncounter) {
    const smRes = seaMonsterWorld.update(dt, water.time, {
      S, playerX: onIsland ? player.position.x : (swimming ? waterAvatar.x : S.vessel.x),
      playerZ: onIsland ? player.position.z : (swimming ? waterAvatar.z : S.vessel.z),
      waterHeightAt, hud, audio, effects, activeChallengeBossId: wordBossUI.activeBossId,
    });
    water.setWaveDisturbances(smRes.disturbances || []);
    if (!onIsland) {
      const trailX = swimming ? waterAvatar.x : S.vessel.x;
      const trailZ = swimming ? waterAvatar.z : S.vessel.z;
      recordSeaRoutePoint(S, trailX, trailZ);
    } else if (onIsland) {
      endActiveSeaRoute(S);
    }
    nearSeaMonster = smRes.nearEntry;
    if (onIsland && activeIslandZone?.isProceduralNaturalIsland && machine.is(Phase.IDLE)) {
      const claim = worldRuntime.state.entities.islands?.[activeIslandZone.id];
      hud.setPrompt(claim?.lighthouseBuilt
        ? `🗼 【${claim.claimedByName || "冒险家"}的主权岛】按 <b>B</b> 查看主权状态`
        : `🏝️ 【无人天然小岛】按 <b>B</b> 建造灯塔宣布主权并驱散周边黑海迷雾`
      );
    }
    if (smRes.promptText && machine.is(Phase.IDLE) && !wordBossUI.active) hud.setPrompt(smRes.promptText);
    autonomySimAccum += dt;
    if (autonomySimAccum >= 1.5) {
      autonomySimAccum = 0;
      if (tickAutonomySimulation(S)) {
        residentBoard.updateUnreadBadge();
        if (residentBoard.isOpen) residentBoard.render();
      }
      const activeTours = worldRuntime.state.metadata?.islandGuideTour?.activeTours;
      if (activeTours) {
        for (const tid of Object.keys(activeTours)) {
          const tourObj = activeTours[tid];
          if (!tourObj || (tourObj.state !== TOUR_STATES.WALKING && tourObj.state !== TOUR_STATES.INTRODUCING)) continue;
          const isObservedTour = Boolean(onIsland && activeIslandZone?.id === tid);
          const stepRes = stepIslandTour(tid, 1.5, worldRuntime, { hasObservers: isObservedTour });
          if (stepRes?.introduced && isObservedTour) {
            hud.toast(`🎙️ 岛主导览：${stepRes.introduced.textZh || stepRes.introduced.displayName || ""}`, "gold");
          } else if (stepRes?.completed && isObservedTour) {
            hud.toast("🏁 本次岛主导览已圆满结束，岛主已恢复日常自治生活！", "info");
          }
        }
      }
      if (!onIsland && !vessel.capsized && typeof S.vessel?.x === "number" && typeof S.vessel?.z === "number") {
        if (_voyageLastX !== null && _voyageLastZ !== null) {
          const stepM = worldDistance({ x: S.vessel.x, z: S.vessel.z }, { x: _voyageLastX, z: _voyageLastZ });
          if (stepM > 0.5 && stepM <= 220) {
            recordAuthenticVoyageDistance(S, stepM, { isTeleport: false });
            const eaVoy = evaluateEpicAchievements(S, { eventId: `ea_voy_${Math.floor((S.epicAchievements?.voyageMeters || 0) / 1000)}`, source: "VOYAGE" });
            for (const a of eaVoy.newlyUnlocked) hud.toast(`🏆 史诗成就达成：【${a.title}】+${a.rewardGold} 金币！`, "gold");
          }
        }
        _voyageLastX = S.vessel.x;
        _voyageLastZ = S.vessel.z;
      } else {
        _voyageLastX = null;
        _voyageLastZ = null;
      }
      const rcNow = Date.now();
      if (rcNow - _lastResidentCreationTickAt >= 15000) {
        _lastResidentCreationTickAt = rcNow;
        const rcRes = tickResidentCreationAutonomy(S, worldRuntime, {
          activeIslandId: activeIslandZone?.id || null,
          hasLocalObserver: Boolean(onIsland),
          now: rcNow,
        });
        if (rcRes.executed.length > 0) {
          if (onIsland) creationRenderer.syncFromWorld(worldRuntime.state.entities.creations);
          residentBoard.updateUnreadBadge();
          if (residentBoard.isOpen) residentBoard.render();
        }
      }
    }
    const actorPos = onIsland ? player.position : (swimming ? waterAvatar : vessel.root.position);
    residentWorld.update(dt, S, camera, waterHeightAt, actorPos);
    creationRenderer.updateBehaviors(worldRuntime.state.entities.creations, {
      now: Date.now(),
      worldContext: { timeSegment: S.weather?.night ? "night" : "day" },
      isObservedFn: (ent) => {
        return worldDistance(ent.position || { x: 0, z: 0 }, actorPos) <= 64;
      },
    });
    if (onIsland) {
      const solidNpcs = residentWorld.getSolidNpcColliders();
      if (oceanLife?.npcAnglers) {
        for (const a of oceanLife.npcAnglers) {
          if (a?.root?.visible && a.islandId === activeIslandZone?.id) {
            solidNpcs.push({ x: a.worldX, z: a.worldZ, r: 0.55 });
          }
        }
      }
      const playerR = 0.42;
      for (const npc of solidNpcs) {
        const dx = player.position.x - npc.x;
        const dz = player.position.z - npc.z;
        const minDist = playerR + npc.r;
        const dist = Math.hypot(dx, dz);
        if (dist > 1e-4 && dist < minDist) {
          const push = minDist - dist;
          player.position.x += (dx / dist) * push;
          player.position.z += (dz / dist) * push;
          player.root.position.x = player.position.x;
          player.root.position.z = player.position.z;
        }
      }
    }
    residentWorld.updateBeachSurfers(
      dt,
      water.time,
      sharedWaveField,
      actorPos.x,
      actorPos.z,
      (x, z) => oceanLife.isPointOnLand(x, z)
    );
    nearAutonomyTarget = residentWorld.getNearbyInteractable(S, actorPos, onIsland);
    if (nearAutonomyTarget && machine.is(Phase.IDLE) && !wordBossUI.active && !miningModal.active && !smRes.promptText) {
      if (nearAutonomyTarget.kind === "mine") {
        hud.setPrompt(`⛏️ 靠近【${nearAutonomyTarget.mine.name}】· 按 <b>B</b> 进行英语拼写采矿`);
      } else if (nearAutonomyTarget.kind === "fish_farm") {
        hud.setPrompt(`🐟 靠近【阳光试验培育渔场】· 按 <b>B</b> 查看繁育与收获`);
      } else if (nearAutonomyTarget.kind === "resident") {
        hud.setPrompt(`💬 靠近岛民【${nearAutonomyTarget.def.name}】· 按 <b>B</b> 与该岛民互动`);
      } else if (nearAutonomyTarget.kind === "log_board") {
        hud.setPrompt(`📋 靠近【阳光日志栏】· 按 <b>B</b> 查看全体岛民日志`);
      }
    }
  }
  worldRuntimeAccum += dt;
  if (worldRuntimeAccum >= 0.25) {
    const wrDt = worldRuntimeAccum;
    worldRuntimeAccum = 0;
    const vx = isSailing ? Math.sin(S.vessel.heading) * shipSpeed : 0;
    const vz = isSailing ? -Math.cos(S.vessel.heading) * shipSpeed : 0;
    worldRuntime.stepFrame({ x: viewX, z: viewZ }, { x: vx, z: vz }, wrDt, Date.now(), 2);
  }
  if (oceanLife.sunlightV2Props) updateSunlightV2Props(oceanLife.sunlightV2Props, water.time);
  if (oceanLife.zeldaScenics?.windmillBlades) {
    oceanLife.zeldaScenics.windmillBlades.rotation.z -= dt * 0.58;
  }
  sky.setCenter(viewX, viewZ);
  const viewY = swimmerView ? waterAvatar.y : onIsland ? player.position.y : 0;
  sky.updateShadowFocus(viewX, viewZ, onIsland ? 26 : 42, viewY);
  if (oceanLife.continentHub) {
    oceanLife.continentHub.update(dt, {
      cameraPos: camera.position,
      focusPos: { x: viewX, y: viewY, z: viewZ },
      playerPos: playerWorldPos,
      hours: gclock.hours,
      onIsland,
      isSailing,
    });
  }
  sky.update(gclock.hours, inDragonArena ? 0.65 : calmWorld ? 0 : cloudFactor, currentLoc(), spatialDayFactor, getVoyageZone(S.vessel.distance), dt);
  if (oceanLife.zeldaGrassSea) {
    updateZeldaGrassSea(oceanLife.zeldaGrassSea, scene, playerWorldPos, sky.dayFactor);
  }
  effects.update(dt, camera, spatialDayFactor > 0.5 ? "day" : "night");

  const duelEnabled = !paused && (isGameplayPhase(phase) || phase === Phase.CATCH) &&
    !duel.open && !adventure.open && !harborDialogue.open && !harborBoard.open;
  if (localDuel()) {
    duel.tick(dt, activeIslandZone, {
      location: LOCATION_BY_ID[activeIslandZone.locId] ?? currentLoc(), hours: gclock.hours,
      weather: S.world.weather, bait: economy.getStats().bait,
    }, islandOrigin(activeIslandZone), duelEnabled, catchCard.active);
  } else {
    duel.tick(dt, null, null, null, duelEnabled);
  }
  const stagedDuel = phase === Phase.MENU ? null : localDuel();
  document.body.classList.toggle("duel-mode", Boolean(stagedDuel));
  if (stagedDuel && !seatedDuel) {
    const seat = duelPosition(activeIslandZone);
    player.setSpawn(new THREE.Vector3(seat.x - 0.85, seat.y, seat.z - 1.5), seat.walk.pier, [seat.walk.meadow]);
    charLookYaw = Math.PI;
    player.getWorldPos(playerWorldPos);
  }
  seatedDuel = stagedDuel;
  const isFishingActive = (
    phase === Phase.CHARGING ||
    phase === Phase.FLYING ||
    phase === Phase.WAITING ||
    phase === Phase.BITE ||
    phase === Phase.REELING ||
    phase === Phase.RETRIEVING);
  const isFishingCam = Boolean(stagedDuel) || isFishingActive;

  if (!paused && !harborDialogue.open && !adventure.open && !duel.open && !harborBoard.open && !swimmerView && !openingCampaign.ridingBoat) {
    const canWalkOnDeck = phase === Phase.IDLE && !isSailing && !vessel.capsized && !stagedDuel;
    if (canWalkOnDeck && onIsland && (player.keys.w || player.keys.s || player.keys.a || player.keys.d)) {
      lastCharacterFacingYaw = charLookYaw;
    }
    const aiming = phase === Phase.IDLE || phase === Phase.CHARGING;
    const rodBaseYaw = onIsland ? Math.PI : S.vessel.heading;
    const activeWorldAimYaw = stagedDuel ? Math.PI : onIsland ? charLookYaw : S.vessel.heading + charLookYaw;
    const localAimYaw = stagedDuel ? Math.PI : charLookYaw;
    const useDioramaControls = Boolean(rig.dioramaMode && onIsland && !stagedDuel && !isFishingCam);
    const dioramaMoveYaw = clamp(camOrbitYaw, -0.38, 0.38);
    player.update(dt, {
      canMove: canWalkOnDeck,
      // In 45° Link's Awakening diorama mode, keep facing the direction you just walked unless actively casting!
      aimYaw: isSailing ? 0 : useDioramaControls ? undefined : localAimYaw,
      // Direct Screen-Space Isometric WASD (W = North/Up, S = South/Down, A = West/Left, D = East/Right!)
      moveYaw: isSailing ? 0 : useDioramaControls ? dioramaMoveYaw : localAimYaw,
      reeling: phase === Phase.REELING && fight.reeling,
      sampleDeck: resolveTerrainProvider({
        onIsland,
        activeIslandZone,
        vessel,
        sampleSunlightTerrainHeight,
        customTerrainQuery: activeIslandZone?.isProceduralNaturalIsland
          ? (wx, wz, cy) => proceduralTerrain.sampleWalkableGround(wx, wz, cy)
          : null,
      }),
      sailingSpot: isSailing && !vessel.capsized && !onIsland ? vessel.playerSpot : null,
    });
    if (phase !== Phase.REELING) player.setStrain(0);
    if (stagedDuel && !player.mixer) {
      player.leftLeg.rotation.x = player.rightLeg.rotation.x = -0.72;
      player.bodyPivot.position.y = -0.18;
    }
    player.getWorldPos(playerWorldPos);
    if (streamExitCooldown > 0) streamExitCooldown = Math.max(0, streamExitCooldown - dt);
    if (
      onIsland &&
      activeIslandZone?.id === "harbor_0" &&
      CENTRAL_CONTINENT_V2_ENABLED &&
      streamExitCooldown <= 0 &&
      !crossing &&
      !player.isSitting &&
      phase === Phase.IDLE
    ) {
      const stWalk = sampleContinentStreamAt(playerWorldPos.x, playerWorldPos.z);
      if (stWalk?.inCore) {
        const wy = Math.max(waterHeightAt(playerWorldPos.x, playerWorldPos.z), stWalk.waterY) - 0.55;
        enterSwimming(new THREE.Vector3(playerWorldPos.x, wy, playerWorldPos.z), true);
      }
    }
    if (onIsland) rememberAvatar();
    // Walk-up island NPC proximity detection (press B beside an NPC to inspect random attributes & hire!)
    if (onIsland && phase === Phase.IDLE && !paused && !stagedDuel) {
      nearIslandNpc = oceanLife.getNearestIslandNpc(playerWorldPos.x, playerWorldPos.z, 2.6);
      if (nearIslandNpc?.recruit) {
        const r = nearIslandNpc.recruit;
        hud.setPrompt(mobileControls.enabled
          ? `🧑‍✈️ ${r.name} Lv.${r.level}`
          : `🧑‍✈️ ${r.name} Lv.${r.level} · <b>B</b> 互动（招募/PK）`);
      } else if (player.isSitting) {
        hud.setPrompt(mobileControls.enabled ? "🪑 已坐下 · 点 B 起身" : "🪑 已坐下 · <b>B</b> / 移动 起身");
      } else {
        const nearCrab = portFauna.getNearestInteractiveCrab(playerWorldPos.x, playerWorldPos.z, 2.6);
        const seatChoice = nearCrab ? { winner: "none", seat: null } : resolveSeatOrResidentChoice(playerWorldPos.x, playerWorldPos.y, playerWorldPos.z, activeIslandZone, nearAutonomyTarget);
        const nearCreation = findNearestPlacedCreation(player.position.x, player.position.z, 2.6, activeIslandZone?.id, true);
        if (nearCrab) {
          hud.setPrompt(mobileControls.enabled ? "🦀 沙滩螃蟹 · 点 B 逗一下" : "🦀 沙滩螃蟹 · <b>B</b> 逗一下");
        } else if (seatChoice.winner === "seat" && seatChoice.seat) {
          hud.setPrompt(mobileControls.enabled ? `🪑 ${seatChoice.seat.label} · 点 B 坐下` : `🪑 ${seatChoice.seat.label} · <b>B</b> 坐下`);
        } else if (seatChoice.winner === "resident" && nearAutonomyTarget?.def) {
          const rName = nearAutonomyTarget.def.name || "岛民";
          hud.setPrompt(mobileControls.enabled ? `💬 ${rName} · 点 B 对话` : `💬 ${rName} · <b>B</b> 对话`);
        } else if (nearCreation?.entity) {
          hud.setPrompt(mobileControls.enabled
            ? `${formatCreationPromptLabel(nearCreation.entity)} · 点 B 互动`
            : `${formatCreationPromptLabel(nearCreation.entity)} · <b>B</b> 互动`);
        } else if (activeIslandZone?.id === "harbor_0" && oceanLife.continentHub) {
          const nearContinent = oceanLife.continentHub.findNearestInteractable?.(
            playerWorldPos.x,
            playerWorldPos.y,
            playerWorldPos.z,
            { state: S }
          );
          if (nearContinent?.prompt) {
            hud.setPrompt(nearContinent.prompt);
          } else if (!nearAutonomyTarget && !insideRoomLabel && !nearSeaMonster) {
            hud.setPrompt("");
          }
        } else if (!nearAutonomyTarget && !insideRoomLabel && !nearSeaMonster) {
          hud.setPrompt("");
        }
      }
    } else if (phase === Phase.IDLE) {
      nearIslandNpc = null;
      hud.setPrompt("");
    }
    // Keep rod cleanly anchored to 1st-person eye height while fishing, or character world pos otherwise!
    fishingEyePos.copy(playerWorldPos);
    if (isFishingCam) fishingEyePos.y += 1.52;
    casting.syncPosition(fishingEyePos, rodBaseYaw);
    casting.update(dt, {
      aiming: aiming && !isSailing && !vessel.capsized,
      manualYaw: activeWorldAimYaw,
      // Only show aiming preview arc while actively charging with E!
      previewVisible: phase === Phase.CHARGING && !isSailing && !vessel.capsized,
      isLand: (x, z) => oceanLife.isPointOnLand(x, z),
    });

    switch (phase) {
      case Phase.CHARGING: {
        const power = casting.power;
        const stats = economy.getStats();
        const ratio = casting.distanceRatio(power);
        const abcSnap = audio.getFishingAbcClockState();
        const layerInfo = resolveCastDepthLayer(power);
        hud.setPower({
          ratio: abcSnap.progressRatio,
          powerRatio: power,
          layerLabel: layerInfo.label,
          layerColor: layerInfo.color,
          distance: casting.castDistance(ratio, stats.castMult),
          depth: Math.max(2, Math.round(2 + power * (stats.maxDepthM - 2))),
          index: abcSnap.letterIndex,
          goal: adventure.waypoint?.planLetter ?? (S.islandQuest.stage === "collect" ? "a" :
            S.islandQuest.stage === "return" || S.adventure.cat.islandId ? null : needsCatIngredient(S)?.letter),
        });
        rig.setFovPulse(power);
        break;
      }
      case Phase.FLYING:
        bobber.update(dt, water.time, waveScale);
        break;
      case Phase.WAITING:
        bobber.update(dt, water.time, waveScale);
        bite.update(dt);
        if (inputHeld) {
          waitingHoldT += dt;
          if (waitingHoldT >= CONFIG.bite.retrieveHoldTime) {
            waitingHoldT = 0;
            inputHeld = false;
            machine.set(Phase.RETRIEVING);
          }
        }
        break;
      case Phase.BITE: {
        bobber.update(dt, water.time, waveScale);
        bite.update(dt);
        const p = projectToScreen(bobber.surfacePoint, camera, window.innerWidth, window.innerHeight, biteScreenPos);
        hud.positionBite(p);
        break;
      }
      case Phase.RETRIEVING:
        bobber.update(dt, water.time, waveScale);
        break;
      case Phase.REELING:
        if (fight.fish?.isSeaMonster) {
          const mid = fight.fish.monsterId || fight.fish.creatureId;
          seaMonsterWorld.setFishingFightState(mid, { active: true, surge: fight.surgeState, tension: fight.tension });
          const anchor = seaMonsterWorld.getVisualAnchorPos(mid, new THREE.Vector3());
          if (anchor) fight.fishPoint.copy(anchor);
        }
        fight.update(dt);
        audio.reelTick(dt, fight.reeling, economy.getStats().reelSpeed);
        if (fight.active && fight.phase === "fight") {
          casting.aimAtPoint(fight.fishPoint);
          rig.setFocus(fight.fishPoint);
        } else if (fight.active && fight.phase === "landing" && fight.fishMesh) {
          // Lock 1st-person camera smoothly onto the real leaping & wriggling 3D fish right before your eyes!
          rig.setFocus(fight.fishMesh.position);
        }
        break;
      default:
        break;
    }
  }

  // the fishing line follows whatever is on the end of it
  if (bobber.mode !== "hidden") casting.setLineTarget(bobber.pos);
  else if (fight.active) casting.setLineTarget(fight.phase === "landing" && fight.fishMesh ? fight.fishMesh.position : fight.fishPoint);
  else casting.setLineTarget(null);

  if (phase !== Phase.MENU) {
    if (isFishingCam) rig.setMode("firstperson");
    else if (isSailing && !vessel.capsized) rig.setMode("firstperson_sail");
    else rig.setMode("play");
  }
  // True 1st-person fishing immersion: hide player head/body during fishing, show lower-right 1st-person fishing rod!
  player.root.visible = !isFishingCam;
  casting.rig.visible = isFishingActive && !vessel.capsized;
  casting.setFirstPerson(isFishingCam);

  rig.setVesselContext(onIsland || swimmerView || openingCampaign.ridingBoat ? 0 : S.vessel.stage, isSailing && !openingCampaign.ridingBoat, vessel.pitch, vessel.roll);
  if (openingCampaign.ridingBoat) {
    player.root.getWorldPosition(playerWorldPos);
    rig.setMode("play");
    rig.setAnchor(playerWorldPos, false);
  } else if (isSailing && !vessel.capsized) {
    // FIXED sailing camera anchored cleanly to the ship hull center (zero player-offset drift!)
    vessel.getCenterWorldPos(shipCenterPos);
    rig.setAnchor(shipCenterPos, false);
  } else {
    // Keep the deck and shore camera grounded so the leap stays visible.
    const anchor = swimmerView ? waterAvatar : isFishingCam ? playerWorldPos : player.getGroundWorldPos(shipCenterPos);
    rig.setAnchor(anchor, false);
  }
  if (!rmbOrbitDragging && !mobileControls.isOrbiting) {
    // Return behind the ship or character after the orbit gesture ends.
    camOrbitYaw = lerp(camOrbitYaw, 0, 1 - Math.exp(-7 * dt));
    camOrbitPitch = lerp(camOrbitPitch, 0, 1 - Math.exp(-7 * dt));
    if (Math.abs(camOrbitYaw) < 0.002) camOrbitYaw = 0;
    if (Math.abs(camOrbitPitch) < 0.002) camOrbitPitch = 0;
  }
  const showingTutorialReef = gameplay && phase === Phase.IDLE && !isSailing && Boolean(nearRock?.tutorial);
  // Keep the reef in the opening frame while the rod still aims down the clear channel.
  const reefViewOffset = showingTutorialReef ? (camera.aspect < 1 ? -0.4 : -0.24) : 0;
  rig.setSailOrbit(camOrbitYaw + reefViewOffset, camOrbitPitch);
  rig.setAimYaw(openingCampaign.ridingBoat ? openingCampaign.escortBoat.rotation.y + Math.PI + charLookYaw : surfAirborne ? surfAirborne.travelHeading : swimmerView ? charLookYaw : isSailing ? S.vessel.heading : casting.aimYaw);
  rig.setDiving(Boolean(swimming && diveDepth > 0.3));
  rig.setOccluders(
    onIsland && activeIslandZone?.id === "harbor_0"
      ? (oceanLife.continentHub ? oceanLife.continentHub.getOccluders() : (oceanLife.sunlightOccluders || []))
      : []
  );
  rig.update(dt);
  if (typeof window !== "undefined" && window.__ISLAND_V2_ARCH__?._overrideCam) {
    const oc = window.__ISLAND_V2_ARCH__._overrideCam;
    camera.position.set(oc.pos[0], oc.pos[1], oc.pos[2]);
    camera.lookAt(oc.target[0], oc.target[1], oc.target[2]);
  }
  // OCEAN_DIVING_V1: camera underwater detection, seabed/reef/fish & teal atmosphere blend
  const camSurfaceY = waterHeightAt(camera.position.x, camera.position.z);
  const cameraUnder = !inDragonArena && camera.position.y < camSurfaceY - 0.04;
  const uwBlend = underwater.update(dt, {
    camera,
    cameraUnder,
    surfaceY: camSurfaceY,
    focusX: viewX,
    focusZ: viewZ,
    sunDir: sky.sunDir,
    dayFactor: sky.dayFactor,
    diver: { active: Boolean(swimming && diveDepth > 0.2), x: waterAvatar.x, y: waterAvatar.y, z: waterAvatar.z, depth: diveDepth },
    enabled: !inDragonArena,
  });
  sky.applyUnderwater(uwBlend);
  mobileControls.setSwimming(Boolean(gameplay && swimming && !crossing));
  if (diveO2HudEl) {
    const showO2 = Boolean(gameplay && swimming && (diveDepth > 0.2 || diveOxygen < DIVE_MAX_OXYGEN - 0.5));
    diveO2HudEl.classList.toggle("hidden", !showO2);
    if (showO2) {
      const pct = Math.round(clamp((diveOxygen / DIVE_MAX_OXYGEN) * 100, 0, 100));
      diveO2HudEl.classList.toggle("low", pct <= 25);
      if (diveO2FillEl) diveO2FillEl.style.width = `${pct}%`;
      if (diveO2LabelEl) diveO2LabelEl.textContent = diveAutoSurface ? "🫧 正在自动上浮..." : `🫧 氧气 ${Math.ceil(diveOxygen)}s`;
      if (diveDepthLabelEl) diveDepthLabelEl.textContent = `水深 ${diveDepth.toFixed(1)}m`;
    }
  }
  duelStage.update(stagedDuel, activeIslandZone, duel, water.time, viewWave, camera,
    duelEnabled ? dt : 0, oceanLife.npcAnglers);
  camera.getWorldDirection(courseFacing);
  adventure.update({ x: viewX, z: viewZ }, Math.atan2(courseFacing.x, -courseFacing.z),
    gameplay && phase === Phase.IDLE && !inSeparateEncounter && !stagedDuel);
  duel.update();
  for (const port of ["shop", "yard", "board"]) {
    document.getElementById("port-" + port).classList.toggle("hidden",
      !gameplay || phase !== Phase.IDLE || Boolean(stagedDuel) || !nearPort(port));
  }
  const livelyIsland = inSeparateEncounter ? null : activeIslandZone ?? getAllSafeZones().find(island =>
    Math.hypot(island.x - viewX, island.z - viewZ) < 125);
  portFauna.update(livelyIsland, water.time, viewX, viewZ,
    livelyIsland?.isCustom ? getCustomIslandEngineering(livelyIsland).rise : 0);
  reefShadows.update(onIsland && !inSeparateEncounter ? activeIslandZone : null, water.time, viewWave);
  const beachState = beachTreasure.update(
    activeIslandZone, onIsland && !inSeparateEncounter && !stagedDuel, playerWorldPos, water.time, dt,
    gameplay && phase === Phase.IDLE && !stagedDuel
  );
  beachDigBtn?.classList.toggle("hidden", !(gameplay && phase === Phase.IDLE && !stagedDuel && beachState?.canDig));

  const showOwner = gameplay && !stagedDuel && phase === Phase.IDLE && onIsland && activeIslandZone?.id === "harbor_0" && oceanLife.islandOwner;
  const nearOwner = showOwner && closeToStarterOwner();
  if (showOwner) {
    oceanLife.islandOwner.getWorldPosition(harborOwnerMarkerWorld);
    harborOwnerMarkerWorld.y += 2.6;
    const ownerText = nearOwner
      ? (mobileControls.enabled ? "💬 阳光岛主 · 点 B 对话" : "💬 阳光岛主 · 按 B 对话")
      : "! 阳光岛主";
    if (harborOwnerMarker.textContent !== ownerText) harborOwnerMarker.textContent = ownerText;
    harborOwnerMarker.classList.toggle("is-near", nearOwner);
  } else {
    harborOwnerMarker.classList.remove("is-near");
  }

  let overheadText = "";
  let hideAdventureNode = null;
  if (gameplay && !stagedDuel && phase === Phase.IDLE && onIsland && activeIslandZone) {
    const bVerb = mobileControls.enabled ? "点 B" : "按 B";
    const nowTs = Date.now();
    const nearCrab = portFauna.getNearestInteractiveCrab(playerWorldPos.x, playerWorldPos.z, 2.6);
    const seatChoice = nearCrab ? { winner: "none", seat: null } : resolveSeatOrResidentChoice(playerWorldPos.x, playerWorldPos.y, playerWorldPos.z, activeIslandZone, nearAutonomyTarget);
    const nearCreation = findNearestPlacedCreation(player.position.x, player.position.z, 2.6, activeIslandZone.id, true);
    let fishVaultNear = false;
    if (activeIslandZone.id === "harbor_0" && lm?.fishVaultBox) {
      lm.fishVaultBox.getWorldPosition(interactOverheadWorld);
      if (Math.hypot(player.position.x - interactOverheadWorld.x, player.position.z - interactOverheadWorld.z) <= 2.6) {
        fishVaultNear = true;
      }
    }

    if (player.isSitting) {
      interactOverheadWorld.set(playerWorldPos.x, playerWorldPos.y + 2.15, playerWorldPos.z);
      overheadText = `🪑 ${bVerb} 或移动起身`;
    } else if (nearIslandNpc?.recruit) {
      nearIslandNpc.root.getWorldPosition(interactOverheadWorld);
      interactOverheadWorld.y += 2.35;
      overheadText = `🧑‍✈️ ${nearIslandNpc.recruit.name} Lv.${nearIslandNpc.recruit.level} · ${bVerb} 互动`;
    } else if (nearCrab) {
      interactOverheadWorld.set(nearCrab.x, nearCrab.item.root.position.y + 0.95, nearCrab.z);
      overheadText = `🦀 沙滩螃蟹 · ${bVerb} 逗一下`;
    } else if (beachState?.canDig && beachTreasure.nearSpot) {
      interactOverheadWorld.set(beachTreasure.nearSpot.x, beachTreasure.nearSpot.y + 1.15, beachTreasure.nearSpot.z);
      overheadText = `💎 沙滩宝藏 · ${bVerb} 挖掘`;
    } else if (seatChoice.winner === "seat" && seatChoice.seat) {
      interactOverheadWorld.set(seatChoice.seat.x, seatChoice.seat.y + 1.15, seatChoice.seat.z);
      overheadText = `🪑 ${seatChoice.seat.label} · ${bVerb} 坐下`;
    } else if (seatChoice.winner === "resident" && nearAutonomyTarget?.def) {
      const rv = residentWorld.residents.get(nearAutonomyTarget.residentId);
      const hasActiveBubble = residentWorld.bubbles.some((b) => b.residentId === nearAutonomyTarget.residentId && nowTs < b.expiresAt);
      if (rv?.rig && !hasActiveBubble) {
        rv.rig.getWorldPosition(interactOverheadWorld);
        interactOverheadWorld.y += 2.35;
        overheadText = `💬 ${nearAutonomyTarget.def.name.split(" ")[0]} · ${bVerb} 对话`;
      }
    } else if (nearCreation?.entity && creationRenderer.getEntityTopWorldPos(nearCreation.entity.id, interactOverheadWorld)) {
      if (creationOverheadBubble && creationOverheadBubble.entityId === nearCreation.entity.id && nowTs < creationOverheadBubble.expiresAt) {
        overheadText = creationOverheadBubble.text;
      } else {
        overheadText = `${formatCreationPromptLabel(nearCreation.entity)} · ${bVerb} 互动`;
      }
    } else if (nearAutonomyTarget?.kind === "log_board" || nearPort("board")) {
      const bNode = oceanLife.getPortNode(activeIslandZone.id, "board");
      if (bNode) {
        bNode.getWorldPosition(interactOverheadWorld);
        interactOverheadWorld.y += 2.65;
      } else if (activeIslandZone.id === "harbor_0") {
        interactOverheadWorld.set(-6.6, 5.45, -31.2);
      }
      overheadText = `📋 ${activeIslandZone.id === "harbor_0" ? "阳光日志栏" : "公告板"} · ${bVerb} 查看`;
      hideAdventureNode = "board";
    } else if (fishVaultNear) {
      interactOverheadWorld.y += 1.65;
      overheadText = `📦 岸边鱼仓 · ${bVerb} 存/取鱼`;
    } else if (nearPort("tavern") || window.__lastInsideBuildingId === "tavern") {
      const tvRoom = oceanLife.harborInteriors?.find((r) => r.id === "tavern");
      if (tvRoom?.group) {
        if (window.__lastInsideBuildingId === "tavern") {
          tvRoom.group.localToWorld(interactOverheadWorld.set(-1.8, 2.35, -2.95));
        } else {
          tvRoom.group.localToWorld(interactOverheadWorld.set(0, 2.65, 4.2));
        }
      }
      overheadText = oq?.step === "tavern_pk"
        ? (oq.tavernWon ? `🏆 海边小馆 · ${bVerb} 交战利品` : `🎣 海边小馆 · ${bVerb} 接挑战`)
        : `🍵 阳光茶馆 · ${bVerb} 进店`;
      hideAdventureNode = "tavern";
    } else if (nearPort("shop") || window.__lastInsideBuildingId === "workshop") {
      const wsRoom = oceanLife.harborInteriors?.find((r) => r.id === "workshop");
      if (activeIslandZone.id === "harbor_0" && wsRoom?.group) {
        if (window.__lastInsideBuildingId === "workshop") {
          wsRoom.group.localToWorld(interactOverheadWorld.set(0, 2.35, -2.85));
        } else {
          wsRoom.group.localToWorld(interactOverheadWorld.set(0, 2.65, 4.1));
        }
      } else {
        const sNode = oceanLife.getPortNode(activeIslandZone.id, "shop");
        if (sNode) {
          sNode.getWorldPosition(interactOverheadWorld);
          interactOverheadWorld.y += 2.45;
        }
      }
      overheadText = (oq && (oq.step === "get_rod" || oq.step === "workshop" || !oq.hasRod))
        ? `🎣 钓鱼工坊 · ${bVerb} 领鱼竿`
        : `🔨 钓鱼工坊 · ${bVerb} 进店`;
      hideAdventureNode = "shop";
    } else if (nearPort("yard")) {
      const yNode = oceanLife.getPortNode(activeIslandZone.id, "yard");
      if (yNode) {
        yNode.getWorldPosition(interactOverheadWorld);
        interactOverheadWorld.y += 2.8;
        overheadText = `⚓ 造船厂 · ${bVerb} 造船`;
        hideAdventureNode = "yard";
      }
    } else if (nearAutonomyTarget?.kind === "mine") {
      const mObj = residentWorld.mines.find((m) => m.def.id === nearAutonomyTarget.mine.id);
      if (mObj?.group) {
        mObj.group.getWorldPosition(interactOverheadWorld);
        interactOverheadWorld.y += 2.3;
        overheadText = `⛏️ ${nearAutonomyTarget.mine.name} · ${bVerb} 采矿`;
      }
    } else if (nearAutonomyTarget?.kind === "fish_farm") {
      if (residentWorld.fishFarmMesh) {
        residentWorld.fishFarmMesh.getWorldPosition(interactOverheadWorld);
        interactOverheadWorld.y += 2.2;
        overheadText = `🐟 培育渔场 · ${bVerb} 查看`;
      }
    } else if (activeIslandZone.id === "harbor_0" && oq?.step === "stone" && lm?.quarryReef) {
      lm.quarryReef.getWorldPosition(interactOverheadWorld);
      if (Math.hypot(player.position.x - interactOverheadWorld.x, player.position.z - interactOverheadWorld.z) <= 3.2) {
        interactOverheadWorld.y += 2.2;
        overheadText = `🪨 教学采石礁 · ${bVerb} 采石`;
      }
    }
  }

  if (showingTutorialReef || showOwner || overheadText) camera.updateMatrixWorld();
  if (showingTutorialReef) {
    const { x, z } = nearRock.mesh.position;
    tutorialReefMarkerWorld.set(x, 1.65, z);
  }
  positionWorldMarker(tutorialReefMarker, showingTutorialReef ? tutorialReefMarkerWorld : null, tutorialReefMarkerScreen);
  positionWorldMarker(harborOwnerMarker, showOwner ? harborOwnerMarkerWorld : null, harborOwnerMarkerScreen);
  if (interactOverheadMarker) {
    if (overheadText && interactOverheadMarker.textContent !== overheadText) interactOverheadMarker.textContent = overheadText;
    positionWorldMarker(interactOverheadMarker, overheadText ? interactOverheadWorld : null, interactOverheadScreen);
  }
  const showBoardLocator = gameplay && swimming && !inSeparateEncounter;
  boardBeacon.visible = showBoardLocator;
  if (showBoardLocator) {
    const bwY = waterHeightAt(S.vessel.x, S.vessel.z);
    boardBeacon.position.set(S.vessel.x, bwY + 1.85 + Math.sin(water.time * 5) * 0.22, S.vessel.z);
    boardBeacon.rotation.y = water.time * 3.0;
    if (boardMarkerEl) {
      const distBoard = Math.round(Math.hypot(S.vessel.x - waterAvatar.x, S.vessel.z - waterAvatar.z));
      boardMarkerWorld.set(S.vessel.x, bwY + 2.3, S.vessel.z);
      boardMarkerScreen.copy(boardMarkerWorld).project(camera);
      const w = window.innerWidth, h = window.innerHeight;
      let sx = (boardMarkerScreen.x * 0.5 + 0.5) * w;
      let sy = (-boardMarkerScreen.y * 0.5 + 0.5) * h;
      const behind = boardMarkerScreen.z > 1;
      if (behind) { sx = w - sx; sy = h - 76; }
      const padX = 78, padY = 58;
      const clampedX = clamp(sx, padX, w - padX);
      const clampedY = clamp(sy, padY, h - 76);
      const dirArrow = behind ? '⬇️ ' : sx < padX ? '⬅️ ' : sx > w - padX ? '➡️ ' : '🏄 ';
      boardMarkerEl.textContent = `${dirArrow}${S.vessel.stage === 0 ? '冲浪板' : '我的船'} · ${distBoard} 米`;
      boardMarkerEl.style.left = Math.round(clampedX) + 'px';
      boardMarkerEl.style.top = Math.round(clampedY) + 'px';
      boardMarkerEl.classList.remove('hidden');
    }
    if (S.vessel.stage === 0 && !runawayBoard && diveDepth <= 0.3) {
      const leashPos = surfLeashLine.geometry.attributes.position;
      leashPos.setXYZ(0, waterAvatar.x, waterAvatar.y + 0.45, waterAvatar.z);
      leashPos.setXYZ(1, S.vessel.x, bwY + 0.25, S.vessel.z);
      leashPos.needsUpdate = true;
      surfLeashLine.visible = true;
      hud.setPrompt('🏄 按 <b>F</b> 直接翻身上冲浪板出发');
    } else {
      surfLeashLine.visible = false;
    }
  } else if (boardMarkerEl) {
    surfLeashLine.visible = false;
    boardMarkerEl.classList.add('hidden');
  }
  let nearbyLandmark = null;
  if (gameplay && phase === Phase.IDLE && !inSeparateEncounter) {
    if (onIsland && activeIslandZone && !stagedDuel) {
      const type = ["shop", "yard", "board"].find(nearPort) ?? (activeIslandZone.id === "harbor_0" ? "tavern" : "shop");
      if (hideAdventureNode !== type) {
        const landmark = oceanLife.getPortNode(activeIslandZone.id, type);
        if (landmark) {
          landmark.getWorldPosition(adventureMarkerWorld);
          nearbyLandmark = { shop: "渔货商店", yard: "阳光岛造船厂", board: "公告板", tavern: "阳光茶馆" }[type];
        }
      }
    } else if (!onIsland && !swimmerView) {
      const site = npcTraffic.constructionSites.find(site => Math.hypot(site.x - viewX, site.z - viewZ) < 120);
      if (site) {
        adventureMarkerWorld.copy(site.mesh.position);
        nearbyLandmark = site.name;
      }
    }
  }
  if (nearbyLandmark) {
    adventureMarkerWorld.y += 5;
    camera.updateMatrixWorld();
    if (adventureMarker.textContent !== nearbyLandmark) adventureMarker.textContent = nearbyLandmark;
  }
  positionWorldMarker(adventureMarker, nearbyLandmark ? adventureMarkerWorld : null, adventureMarkerScreen);

  // Clean X-Ray silhouette: ONLY shown when ship cabin/mast/funnel actually blocks camera's view of the character!
  const occluded = !onIsland && !swimmerView && !isFishingCam && player.root.visible && vessel.isOccludedFromCamera(camera.position, playerWorldPos);
  player.setOccluded(occluded);
  hud.updateWaterTravel(swimming, onIsland, S.vessel.moored);

  // SPEED_LINES_AND_BOOST_FEEDBACK_V1: Lightweight screen-space speed lines, FOV & audio/wake boost
  const speedCamAdapter = {
    setDynamicFov: (targetFov) => {
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = lerp(camera.fov, targetFov, Math.min(1, dt * 7.5));
        camera.updateProjectionMatrix();
      }
    },
  };
  const speedActive = !paused && !onIsland && !swimming && !vessel.capsized && isSailing;
  const isSurfMode = S.vessel.stage === 0;
  const speedMaxRef = Math.max(12, _lastMaxFwdSpeed || curStage.speed);
  const absSpeed = speedActive ? Math.abs(shipSpeed) : 0;
  const atMaxSpeed = speedActive && (absSpeed >= speedMaxRef * 0.94 || (_bossFlyActive && absSpeed >= 120));
  const effectiveSpeedForLines = atMaxSpeed ? Math.max(absSpeed, speedMaxRef) : 0;
  const speedFeedbackState = isSurfMode
    ? updateSurfSpeedFeedback({
        currentSpeed: effectiveSpeedForLines,
        maxSpeed: speedMaxRef,
        perfectJumpBurst: atMaxSpeed && waveBoostT > 0 ? 0.25 : 0,
        comboBurst: atMaxSpeed && surfCombo >= 2 ? 0.15 : 0,
        stalled: !atMaxSpeed,
        capsized: vessel.capsized,
        highDetail: true,
        speedLines,
        camera: speedCamAdapter,
        audio,
      })
    : updateBoatSpeedFeedback({
        currentSpeed: effectiveSpeedForLines,
        maxSpeed: speedMaxRef,
        dashBurst: atMaxSpeed && waveBoostT > 0 ? 0.2 : 0,
        stalled: !atMaxSpeed,
        capsized: vessel.capsized,
        highDetail: true,
        speedLines,
        camera: speedCamAdapter,
        audio,
      });
  speedLines.render(dt, speedFeedbackState);

  // Optional inspection-only camera override (never active unless explicitly set by visual verifier)
  if (typeof window !== "undefined" && window.__V3_PREVIEW_CAM__) {
    const ov = window.__V3_PREVIEW_CAM__;
    if (Array.isArray(ov.pos)) camera.position.set(ov.pos[0], ov.pos[1], ov.pos[2]);
    if (Array.isArray(ov.target)) camera.lookAt(ov.target[0], ov.target[1], ov.target[2]);
    camera.updateMatrixWorld(true);
  }

  // Throttle sun shadow-map redraw to every 2nd frame on Central Continent V2 (halves shadow GPU cost at 60 FPS)
  if (CENTRAL_CONTINENT_V2_ENABLED && renderer.shadowMap.enabled) {
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = ((renderer.info?.render?.frame || 0) & 1) === 0;
  }

  if (core.cinemaPost && core.cinemaPost.enabled) {
    core.cinemaPost.render(scene, camera, {
      dayFactor: sky.dayFactor,
      underwater: uwBlend,
      exposure: renderer.toneMappingExposure,
      tiltShift: rig.dioramaMode && !isFishingCam && uwBlend < 0.25 ? 0.90 : 0.0,
    });
  } else {
    renderer.render(scene, camera);
  }
  if (perfMonitor.hudEnabled) {
    perfMonitor.updateHud(nowPerf, core.renderer, {
      ...worldRuntime.getPerfCounters(),
      activeResidents: Object.keys(S.autonomy?.residents || {}).length,
      activeFishSchools: (S.fishSchools || []).length,
      activeSeaMonsters: seaMonsterWorld.entries.length,
      activeBuildingColliders: buildingColliders.colliders.length,
    });
  }
}

// ---------------------------------------------------------------------------
// go
// ---------------------------------------------------------------------------

function positionWorldMarker(marker, world, screen) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const point = world && projectToScreen(world, camera, width, height, screen);
  const visible = point && point.x > 45 && point.x < width - 45 && point.y > 48 && point.y < height - 48;
  marker.classList.toggle("hidden", !visible);
  if (visible) {
    marker.style.setProperty("--marker-x", `${Math.round(point.x)}px`);
    marker.style.setProperty("--marker-y", `${Math.round(point.y)}px`);
  }
}

npcTraffic.addConstructionSites(CONSTRUCTION_SITES);
hydrateCustomIslands();
player.setSkinIndex(S.profile.skinIndex ?? 0);
applySettings();
travelTo(S.world.current, true);
const showcaseParams = parseShowcaseParams();
if (showcaseParams) {
  const scRes = applyShowcaseScene(showcaseParams, { S, worldRuntime });
  if (scRes.ok) {
    worldRuntime.bindSaveState(S);
    ensureCreationKnowledgeState(S);
    creationRenderer.syncFromWorld(worldRuntime.state.entities.creations);
    hydrateCustomIslands();
    scene.updateMatrixWorld(true);
    buildingColliders.recompileBuilding();
    player.setSkinIndex(S.profile.skinIndex ?? 0);
    applySettings();
    travelTo(S.world.current, true);
    gclock.hours = S.world.hour;
    const info = vessel.buildStage(S.vessel.stage);
    vessel.setWorldTransform(S.vessel.x, S.vessel.z, S.vessel.heading || 0);
    vessel.syncCrewVisuals(S.crew || []);
    if (scRes.startMode === "dive") {
      S.vessel.moored = false;
      enterSwimming(new THREE.Vector3(S.vessel.x, 0, S.vessel.z), false);
      shorelineMask.updateIfNeeded(S.vessel.x, S.vessel.z, getAllSafeZones(), true);
      water.setShorelineMask(shorelineMask.texture, shorelineMask.originX, shorelineMask.originZ, shorelineMask.size);
      diveDepth = 2.6;
      diveOxygen = DIVE_MAX_OXYGEN;
      waterAvatar.y = waterHeightAt(S.vessel.x, S.vessel.z) - 0.55 - diveDepth;
      player.updateWaterPose(0, waterAvatar, charLookYaw, false, true, true);
      rig.setDiving(true);
      rig.setAnchor(waterAvatar, true);
      hud.updateVoyage(S.vessel.distance, S.vessel.stage, false, getSafeZoneAt(S.vessel.x, S.vessel.z), false);
    } else if (scRes.startMode === "surf" || scRes.startMode === "sail") {
      S.vessel.moored = false;
      boardVessel(true);
      player.setSpawn(info.playerSpot, info.walkBounds, info.extraZones);
      player.getWorldPos(playerWorldPos);
      casting.attachTo(playerWorldPos);
      rig.setAnchor(playerWorldPos, true);
      isSailing = true;
      hud.updateVoyage(S.vessel.distance, S.vessel.stage, isSailing, getSafeZoneAt(S.vessel.x, S.vessel.z), onIsland);
      hud.updateHullHp(S.vessel.hp, economy.getVesselMaxHp(S.vessel.stage));
    }
    audio.init();
    machine.set(Phase.IDLE);
    hud.refreshAll();
    const showcaseTelemetry = installShowcaseTelemetryBridge(scRes.sceneId, () => {
      const ck = S.creationKnowledge;
      const knowledgeCount = (ck?.unlockedWords?.length || 0) + (ck?.unlockedExpressions?.length || 0);
      const creationCount = Object.keys(worldRuntime.state?.entities?.creations || {}).length;
      let activePanel = "none";
      if (creationUI?.isOpen) activePanel = "creation";
      else if (illuminationModal?.isOpen) activePanel = "illumination";
      else if (friendStealModal?.isOpen) activePanel = "friend_steal";
      else if (coopLobby?.isOpen) activePanel = "coop";
      else if (teahouseModal?.openState || teahouseModal?.isOpen) activePanel = "teahouse";
      return {
        phase: machine.current,
        activePanel,
        isSailing,
        onIsland,
        swimming,
        surfAirborne: Boolean(surfAirborne),
        speed: Math.abs(shipSpeed || 0),
        vesselStage: S.vessel?.stage ?? 0,
        vesselHp: Math.round(S.vessel?.hp ?? 0),
        vesselMaxHp: economy.getVesselMaxHp(S.vessel?.stage ?? 0),
        distanceM: Math.round(S.vessel?.distance ?? 0),
        fishCount: S.inventory?.length ?? 0,
        money: Math.round(S.profile?.money ?? 0),
        wood: S.materials?.wood ?? 0,
        stone: S.materials?.stone ?? 0,
        knowledgeCount,
        creationCount,
      };
    });
    const origToast = hud.toast.bind(hud);
    hud.toast = (msg, kind = "info") => {
      showcaseTelemetry.pushEvent(kind, msg);
      return origToast(msg, kind);
    };
    const origMoorTip = hud.showMoorTip.bind(hud);
    hud.showMoorTip = (msg, durationMs) => {
      showcaseTelemetry.pushEvent("info", msg);
      return origMoorTip(msg, durationMs);
    };
    window.addEventListener("message", (ev) => {
      if (!ev.data || typeof ev.data !== "object") return;
      if (ev.data.type === "ENGFISH_SHOWCASE_FILL_EXPR" && ev.data.expr) {
        creationUI.open();
        setTimeout(() => {
          const inp = document.querySelector("#creation-ui-overlay input[type='text'], #creation-spell-input, .creation-input");
          if (inp) {
            inp.value = String(ev.data.expr);
            inp.dispatchEvent(new Event("input", { bubbles: true }));
            inp.focus();
          }
        }, 60);
      } else if (ev.data.type === "ENGFISH_SHOWCASE_CLEAR_CREATIONS") {
        if (worldRuntime?.state?.entities?.creations) {
          for (const k of Object.keys(worldRuntime.state.entities.creations)) {
            delete worldRuntime.state.entities.creations[k];
          }
          creationRenderer.syncFromWorld(worldRuntime.state.entities.creations);
          hud.toast("🧹 已清空当前体验展示岛上的全部造物", "info");
        }
      }
    });
    if (scRes.toast) hud.toast(scRes.toast, "success");
    if (scRes.openPanel) {
      setTimeout(() => {
        if (scRes.openPanel === "creation") {
          creationUI.open();
          if (scRes.initialExpr) {
            setTimeout(() => {
              const inp = document.querySelector("#creation-ui-overlay input[type='text'], #creation-spell-input, .creation-input");
              if (inp) {
                inp.value = scRes.initialExpr;
                inp.dispatchEvent(new Event("input", { bubbles: true }));
              }
            }, 80);
          }
        }
        else if (scRes.openPanel === "illumination") illuminationModal.open();
        else if (scRes.openPanel === "teahouse") teahouseModal.open("harbor_0");
        else if (scRes.openPanel === "fish_farm") miningModal.openFishFarm("harbor_0");
        else if (scRes.openPanel === "journal") machine.set(Phase.JOURNAL);
        else if (scRes.openPanel === "coop") coopLobby.open();
        else if (scRes.openPanel === "friend_steal") friendStealModal.open();
      }, 120);
    }
  } else {
    machine.set(Phase.MENU);
  }
} else {
  machine.set(Phase.MENU);
}

window.addEventListener("beforeunload", () => {
  if (dragonBoss.finalMode === "none" && !machine.is(Phase.MENU)) saveGame();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    audio.stopFishingAbcSession();
    if (dragonBoss.finalMode === "none" && !machine.is(Phase.MENU)) saveGame();
    perfMonitor.resetFrameClock();
  } else {
    perfMonitor.resetFrameClock();
    clock3.getDelta();
  }
});

renderer.domElement.addEventListener("wheel", (e) => {
  if (!rig.dioramaMode || window.__isWorldInputBlocked?.()) return;
  const delta = Math.sign(e.deltaY || 0) * 0.08;
  rig.dioramaZoom = clamp((rig.dioramaZoom || 1.0) + delta, 0.74, 1.38);
}, { passive: true });
tick();
requestAnimationFrame(() => {
  document.getElementById("boot-loader")?.remove();
});

// Register offline PWA Service Worker when served over HTTP(S) so Android & iPhone Home Screen installs work offline!
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

// small debug handle (used by automated smoke tests; harmless in production)
events.on("save:recovery_required", ({ slot }) => {
  hud.toast(`⚠️ 槽位 ${slot + 1} 存档异常，已自动暂停写入以防覆盖原数据（已保留备份）`, "warn");
});
events.on("toast", ({ msg, tone } = {}) => {
  if (msg) hud.toast(msg, tone || "gold");
});
events.on("continent:teleportPlayer", ({ x, y, z, yaw } = {}) => {
  if (!onIsland || !activeIslandZone || activeIslandZone.id !== "harbor_0") return;
  const anchorZ = activeIslandZone.z + (activeIslandZone.islandOffsetZ ?? -25);
  const lx = (Number(x) || 0) - activeIslandZone.x;
  const lz = (Number(z) || 0) - anchorZ;
  const ly = Number.isFinite(y) ? y : player.position.y;
  player.position.set(lx, ly, lz);
  player.root.position.set(lx, ly + player.jumpY, lz);
  if (Number.isFinite(yaw)) {
    charLookYaw = yaw;
    player.facingYaw = yaw;
    player.targetFacingYaw = yaw;
  }
});
window.TIDELINE = { S, machine, version: 1, evaluateEpicAchievements, recordAuthenticVoyageDistance, getActiveAuthority: () => activeAuthority, coopLobby, illuminationModal, friendStealModal, giftCreationToResident, tickResidentCreationAutonomy, perfMonitor, getSaveRuntime, worldRuntime, creationUI, creationRenderer, submitSpellInput, activateCreationBehavior, characterCustomUI, ensureResidentAppearance, assignIslandGuide, saveTourRoute, startOrJoinIslandTour, leaveIslandTour, stepIslandTour, inspectCreationForVisitor, canEnterFinalDragonChallenge, continentPresets: CONTINENT_CAMERA_PRESETS };
installReadOnlyQaBridge({
  getState: () => S,
  getMachine: () => machine,
  getPlayer: () => player,
  getCamera: () => camera,
  getRig: () => rig,
  getScene: () => scene,
  getResidentWorld: () => residentWorld,
  getOceanLife: () => oceanLife,
  getSaveRuntime,
  getOnIsland: () => onIsland,
  getActiveIslandId: () => activeIslandZone?.id || null,
  getIsSailing: () => isSailing,
  getSwimming: () => swimming,
  getWaterHeightAt: (x, z) => sampleWaveHeight(x, z, water.time, 1.0),
  getSurfWaterHeightAt: (x, z) => sharedWaveField.sample(x, z, water.time).height,
  getOrbitState: () => ({ camOrbitYaw, camOrbitPitch, charLookYaw }),
  getFishingDebug: () => ({
    castLetterIndex,
    lastCastDepthM,
    lastCastValidation,
  }),
  setVesselNearSeam: (x, z, heading = 0) => {
    if (onIsland || swimming || crossing) boardVessel(true);
    S.vessel.x = wrapCoord(Number(x) || 0);
    S.vessel.z = wrapCoord(Number(z) || 0);
    if (Number.isFinite(heading)) S.vessel.heading = heading;
    S.vessel.distance = worldDistance({ x: S.vessel.x, z: S.vessel.z }, { x: 0, z: 0 });
    isSailing = true;
    vessel.capsized = false;
    vessel.setWorldTransform(S.vessel.x, S.vessel.z, S.vessel.heading);
    vessel.getCenterWorldPos(shipCenterPos);
    rig.setAnchor(shipCenterPos, true);
    _voyageLastX = S.vessel.x;
    _voyageLastZ = S.vessel.z;
    return { x: S.vessel.x, z: S.vessel.z, heading: S.vessel.heading, distance: S.vessel.distance };
  },
});
