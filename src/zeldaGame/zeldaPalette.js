// 《疯狂捉英鱼 / Crazy EngFish》— Zelda Breath of the Wild × Wind Waker HD Master Palette
// Unified clean watercolor color harmony: bright sunlit meadow greens, luminous sky-blue shadows,
// warm cream coastal plaster, cerulean/terracotta curved roofs, and crystal turquoise shallows.

export const ZELDA_PALETTE = Object.freeze({
  // Daylight & Atmosphere
  skyTopDay: 0x1d7ce5,
  skyMidDay: 0x62c5ff,
  skyHorizonDay: 0xdff8ff,
  fogDay: 0xc2f1fc,
  sunDay: 0xfff8e6,
  hemiSkyDay: 0x9ce2ff,
  hemiGroundDay: 0x76c278,
  ambientDay: 0xd4ecff,

  // Lush Hyrule Grass & Terrain (vibrant yet soothing, never muddy or neon-acid)
  grassMain: 0x76c453,
  grassLight: 0x9add64,
  grassDark: 0x529e44,
  grassTipSun: 0xd8f36c,
  sandDry: 0xf8e9c8,
  sandWet: 0xe3ca94,
  cliffHi: 0xe2c79d,
  cliffMain: 0xc8a77b,
  cliffDark: 0x9c7e5a,

  // Coastal Crystal Ocean
  waterShallow: 0x35dfd2,
  waterMid: 0x1aa8e6,
  waterDeep: 0x0d6eb8,
  waterFoam: 0xf7ffff,

  // Architecture & Props
  wallCream: 0xfbf3e4,
  wallWarm: 0xf0e2c8,
  roofCerulean: 0x2b82c9,
  roofCeruleanLight: 0x4ea6e8,
  roofCeruleanDark: 0x1d5c96,
  roofTerra: 0xd96548,
  woodLight: 0xcfa06b,
  woodMain: 0x9e6b3e,
  woodDark: 0x644026,
  stoneLight: 0xddd5c4,
  stoneMain: 0xb9b09e,
  stoneDark: 0x8c8578,
});

export const ZELDA_ASSET_BASE = "./assets/hq/zelda_game/";

export const ZELDA_ASSETS = Object.freeze({
  oakTree: `${ZELDA_ASSET_BASE}zelda_oak_tree.glb`,
  palmTree: `${ZELDA_ASSET_BASE}zelda_palm_tree.glb`,
  bush: `${ZELDA_ASSET_BASE}zelda_bush.glb`,
  teahouseBody: `${ZELDA_ASSET_BASE}zelda_teahouse_body.glb`,
  teahouseRoof: `${ZELDA_ASSET_BASE}zelda_teahouse_roof.glb`,
  workshopBody: `${ZELDA_ASSET_BASE}zelda_workshop_body.glb`,
  workshopRoof: `${ZELDA_ASSET_BASE}zelda_workshop_roof.glb`,
  lighthouse: `${ZELDA_ASSET_BASE}zelda_lighthouse.glb`,
  pavilion: `${ZELDA_ASSET_BASE}zelda_pavilion.glb`,
  fountain: `${ZELDA_ASSET_BASE}zelda_fountain.glb`,
  harborArch: `${ZELDA_ASSET_BASE}zelda_harbor_arch.glb`,
  lamp: `${ZELDA_ASSET_BASE}zelda_lamp.glb`,
  noticeboard: `${ZELDA_ASSET_BASE}zelda_noticeboard.glb`,
  rockA: `${ZELDA_ASSET_BASE}zelda_rock_a.glb`,
  rockB: `${ZELDA_ASSET_BASE}zelda_rock_b.glb`,
  skiff: `${ZELDA_ASSET_BASE}zelda_skiff.glb`,
  windmillBase: `${ZELDA_ASSET_BASE}zelda_windmill_base.glb`,
  windmillBlades: `${ZELDA_ASSET_BASE}zelda_windmill_blades.glb`,
  seaArch: `${ZELDA_ASSET_BASE}zelda_sea_arch.glb`,
  seaSpire: `${ZELDA_ASSET_BASE}zelda_sea_spire.glb`,
  parasol: `${ZELDA_ASSET_BASE}zelda_parasol.glb`,
  heroOutfit: `${ZELDA_ASSET_BASE}zelda_hero_outfit.glb`,
  npcHat: `${ZELDA_ASSET_BASE}zelda_npc_hat.glb`,
  vesselFigurehead: `${ZELDA_ASSET_BASE}zelda_vessel_figurehead.glb`,
  dragonHead: `${ZELDA_ASSET_BASE}zelda_dragon_head.glb`,
  coralArch: `${ZELDA_ASSET_BASE}zelda_coral_arch.glb`,
  moonShrine: `${ZELDA_ASSET_BASE}zelda_moon_shrine.glb`,
  islandHut: `${ZELDA_ASSET_BASE}zelda_island_hut.glb`,
  fishStandard: `${ZELDA_ASSET_BASE}zelda_fish_standard.glb`,
  fishTropical: `${ZELDA_ASSET_BASE}zelda_fish_tropical.glb`,
  fishLong: `${ZELDA_ASSET_BASE}zelda_fish_long.glb`,
  fishPuffer: `${ZELDA_ASSET_BASE}zelda_fish_puffer.glb`,
  fishRay: `${ZELDA_ASSET_BASE}zelda_fish_ray.glb`,
});
