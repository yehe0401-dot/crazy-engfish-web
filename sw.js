// Auto-generated full-offline precache Service Worker
const CACHE_NAME = "crazy-fishing-world-mx5yb7gx";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.json",
  "./src/audio/audioManager.js",
  "./src/core/cameraRig.js",
  "./src/core/scene.js",
  "./src/core/time.js",
  "./src/data/abcSongTimings.js",
  "./src/data/adventure.js",
  "./src/data/appearanceRegistry.js",
  "./src/data/config.js",
  "./src/data/creationDictionary.js",
  "./src/data/englishHub.js",
  "./src/data/fishData.js",
  "./src/data/fishKnowledgeVocab.js",
  "./src/data/frontierFish.js",
  "./src/data/gearData.js",
  "./src/data/islandAssetRegistry.js",
  "./src/data/islandGuardianConfig.js",
  "./src/data/islandManagementData.js",
  "./src/data/islandRecipes.js",
  "./src/data/letters.js",
  "./src/data/locationData.js",
  "./src/data/playableV1Rules.js",
  "./src/data/reefFishing.js",
  "./src/data/seaMonsters.js",
  "./src/data/seaWords.js",
  "./src/data/sunlightIslandConfig.js",
  "./src/data/vesselData.js",
  "./src/economy/economy.js",
  "./src/fish/fishFactory.js",
  "./src/fish/spawning.js",
  "./src/gameplay/biteSystem.js",
  "./src/gameplay/bobber.js",
  "./src/gameplay/casting.js",
  "./src/gameplay/fishingDuel.js",
  "./src/gameplay/reelMinigame.js",
  "./src/gameplay/shoreTravel.js",
  "./src/main.js",
  "./src/network/authorityAdapter.js",
  "./src/network/protocol.js",
  "./src/player/playerController.js",
  "./src/state/gameState.js",
  "./src/state/saveLoad.js",
  "./src/systems/beachTreasure.js",
  "./src/systems/budgetedScheduler.js",
  "./src/systems/buildingColliderRegistry.js",
  "./src/systems/characterAppearance.js",
  "./src/systems/chartFog.js",
  "./src/systems/creationBehavior.js",
  "./src/systems/creationEngine.js",
  "./src/systems/creationIllumination.js",
  "./src/systems/creationKnowledge.js",
  "./src/systems/developerCommands.js",
  "./src/systems/epicAchievements.js",
  "./src/systems/fishKnowledge.js",
  "./src/systems/fishSchools.js",
  "./src/systems/fleetFishing.js",
  "./src/systems/friendFishSteal.js",
  "./src/systems/interactionRouter.js",
  "./src/systems/islandAutonomy.js",
  "./src/systems/islandEconomy.js",
  "./src/systems/islandGuardianChallenge.js",
  "./src/systems/islandGuideTour.js",
  "./src/systems/multiplayerCoop.js",
  "./src/systems/observationManager.js",
  "./src/systems/oceanEcology.js",
  "./src/systems/openingCampaign.js",
  "./src/systems/perfMonitor.js",
  "./src/systems/previewMode.js",
  "./src/systems/qaWorldBridge.js",
  "./src/systems/residentCreationLife.js",
  "./src/systems/seaMonsterFishingAdapter.js",
  "./src/systems/semanticParser.js",
  "./src/systems/showcaseRuntime.js",
  "./src/systems/spatialRuntime.js",
  "./src/systems/speedFeedback.js",
  "./src/systems/surfPhysics.js",
  "./src/systems/wordBossChallenge.js",
  "./src/systems/worldRuntime.js",
  "./src/ui/adventure.js",
  "./src/ui/catchCard.js",
  "./src/ui/characterCustomization.js",
  "./src/ui/coopLobbyModal.js",
  "./src/ui/creationUI.js",
  "./src/ui/crewUI.js",
  "./src/ui/fishSvg.js",
  "./src/ui/friendStealModal.js",
  "./src/ui/harborBoard.js",
  "./src/ui/hud.js",
  "./src/ui/illuminationModal.js",
  "./src/ui/jokeTheater.js",
  "./src/ui/journal.js",
  "./src/ui/map.js",
  "./src/ui/miningModal.js",
  "./src/ui/mobileControls.js",
  "./src/ui/residentBoard.js",
  "./src/ui/screens.js",
  "./src/ui/shop.js",
  "./src/ui/teahouseModal.js",
  "./src/ui/vesselUI.js",
  "./src/utils/utils.js",
  "./src/world/assetLoader.js",
  "./src/world/chunkManager.js",
  "./src/world/creationRenderer.js",
  "./src/world/dragonBoss.js",
  "./src/world/duelStage.js",
  "./src/world/effects.js",
  "./src/world/environment.js",
  "./src/world/islandBuilder.js",
  "./src/world/npcTraffic.js",
  "./src/world/oceanFish.js",
  "./src/world/periodicNoise.js",
  "./src/world/portLife.js",
  "./src/world/reefShadows.js",
  "./src/world/residentWorld.js",
  "./src/world/seaMonsterWorld.js",
  "./src/world/sharedAssetRegistry.js",
  "./src/world/shorelineMask.js",
  "./src/world/sky.js",
  "./src/world/stylizedGeometry.js",
  "./src/world/sunlightBuildingsV2.js",
  "./src/world/sunlightTerrainV2.js",
  "./src/world/vesselBuilder.js",
  "./src/world/water.js",
  "./src/world/worldGenerator.js",
  "./src/world/worldTopology.js",
  "./assets/audio/abc_little_girl_song.mp3",
  "./assets/audio/bibobibo.mp3",
  "./assets/audio/deep_sea_bgm_loop.mp3",
  "./assets/audio/ocean_waves_loop.mp3",
  "./assets/audio/shore_seagulls_loop.mp3",
  "./assets/data/english_content_manifest.json",
  "./assets/data/english_jokes_vol1.json",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/models/README.md",
  "./assets/models/kenney/pirate/Textures/colormap.png",
  "./assets/models/kenney/pirate/barrel.glb",
  "./assets/models/kenney/pirate/chest.glb",
  "./assets/models/kenney/pirate/crate.glb",
  "./assets/models/kenney/pirate/palm-detailed-bend.glb",
  "./assets/models/kenney/pirate/rocks-sand-a.glb",
  "./assets/models/kenney/watercraft/Textures/colormap.png",
  "./assets/models/kenney/watercraft/boat-fishing-small.glb",
  "./assets/models/kenney/watercraft/boat-sail-a.glb",
  "./assets/models/manifest.json",
  "./assets/ocean/ocean_cartoon_wave.png",
  "./assets/ocean/ocean_caustics.png",
  "./assets/ocean/ocean_foam.png",
  "./assets/ocean/ocean_normal.png",
  "./vendor/three/addons/loaders/GLTFLoader.js",
  "./vendor/three/addons/utils/BufferGeometryUtils.js",
  "./vendor/three/addons/utils/SkeletonUtils.js",
  "./vendor/three/three.module.js"
];
const SCOPE = new URL(self.registration.scope);

self.addEventListener("install", (e) => {
  const requests = CORE_ASSETS.map((path) => new Request(new URL(path, SCOPE), { cache: "reload" }));
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(requests)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("crazy-fishing-world-") && k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  const request = e.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  const path = url.pathname.slice(SCOPE.pathname.length);
  const shell = request.mode === "navigate" || path === "index.html" || path === "styles.css" || path.startsWith("src/");

  e.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (shell) {
      try {
        const live = await fetch(request, { cache: "no-cache" });
        if (live.ok) return live;
      } catch {}
      const cached = await cache.match(request, { ignoreSearch: true }) ||
        (request.mode === "navigate" ? await cache.match(new URL("./index.html", SCOPE)) : null);
      return cached || Response.error();
    }
    return await cache.match(request) || fetch(request);
  })());
});
