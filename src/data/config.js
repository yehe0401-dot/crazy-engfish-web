// Central balance/tuning sheet for Hyrule Angler (海拉鲁垂钓记).

export const CONFIG = {
  saveKey: "hyrule_angler_save_v1",

  water: { level: 0, size: 4000 },

  time: {
    dayLengthSec: 420, // 7 real minutes for a full 24h Hyrule day
    startHour: 9.0,
  },

  zones: {
    shallowMax: 14,
    midMax: 30,
    labels: { shallow: "浅水区", mid: "中水区", deep: "深水区" },
  },

  cast: {
    minDist: 6,
    baseMaxDist: 34,
    chargeTime: 3.2,
    launchAngleDeg: 38,
    gravity: 9.8,
    aimMaxYawDeg: 58,
    powerCurve: 1.12,
  },

  bite: {
    waitMin: 3.2,
    waitMax: 9.5,
    nibbleChance: 0.6,
    hookWindowBase: 1.15,
    retrieveHoldTime: 0.35,
    retrieveSpeed: 12,
    deepWaitMult: 1.12,
  },

  reel: {
    reelRate: 14.5,
    escapeRate: 5.2,
    tensionGain: 25,
    tensionRecover: 22,
    surgeReelMult: 3.2,
    surgeRestGain: 6.5,
    telegraphTime: 0.78,
    surgeDuration: [1.0, 1.8],
    startProgress: 10,
    startTension: 16,
    maxFightTime: 55,
    escapeGraceTime: 2.5,
    minFishDist: 2.2,
    tiredStrengthMult: 0.62,
    tiredSurgeSpacing: 1.6,
  },

  economy: {
    xpBase: 65,
    xpPow: 1.35,
    newSpeciesXpMult: 2,
    startMoney: 50,
  },

  weather: {
    changeEvery: [100, 190],
    cloudyChance: 0.4,
    cloudyBiteMult: 1.18,
    cloudyRareBoost: 1.15,
  },

  camera: {
    fov: 58,
    height: 2.55,
    back: 4.4,
    side: 0.38,
    chargeFovDrop: 6,
  },

  quality: {
    high: { pixelRatio: 2, shadows: true, waterTex: 1024 },
    low: { pixelRatio: 1.25, shadows: false, waterTex: 512 },
  },

  autosaveEvery: 20,
};
