// Sea Monster Roaming Patrol, Randomized Appearance Windows & Wave Disturbance System
// - Each sea monster follows a closed patrol route with staggered active/submerged appearance windows
// - Active monsters distort ocean wave height & direction in a large radius around their live position
// - Sea monsters are NEVER marked on the M sea chart; players discover them by wave anomalies or Teahouse rumors

import { SEA_MONSTERS } from "../data/seaMonsters.js";
import { wrapCoord, worldDelta, worldDistance } from "../world/worldTopology.js";

const DIRS_ZH = ["正北", "东北", "正东", "东南", "正南", "西南", "正西", "西北"];
let _lastPatrolTimeSec = 0;

export function setLastPatrolTime(sec) {
  if (Number.isFinite(sec)) _lastPatrolTimeSec = sec;
}

export function getLastPatrolTime() {
  return _lastPatrolTimeSec;
}

// Patrol loops & appearance schedules (cycleSec = active + submerged window, deterministic pseudo-random jitter per cycle)
export const SEA_MONSTER_PATROL_CONFIG = Object.freeze({
  boss_apple_001: Object.freeze({
    seaZoneName: "翡翠珊瑚海外缘",
    cycleSec: 210,
    activeRatio: 0.68,
    phaseOffsetSec: 18,
    patrolSpeed: 9.5,
    disturbanceRadius: 340,
    disturbanceIntensity: 0.85,
    swirlDir: 1,
    phaseSeed: 1.7,
    waypoints: [
      { x: 210, z: -480 },
      { x: 390, z: -610 },
      { x: 260, z: -820 },
      { x: 65, z: -650 },
    ],
  }),
  boss_fish_002: Object.freeze({
    seaZoneName: "狂风怒涛洋",
    cycleSec: 255,
    activeRatio: 0.64,
    phaseOffsetSec: 85,
    patrolSpeed: 12.5,
    disturbanceRadius: 430,
    disturbanceIntensity: 1.05,
    swirlDir: -1,
    phaseSeed: 3.4,
    waypoints: [
      { x: -380, z: -680 },
      { x: -640, z: -1020 },
      { x: -240, z: -1380 },
      { x: -90, z: -960 },
    ],
  }),
  boss_octopus_003: Object.freeze({
    seaZoneName: "月影无尽渊",
    cycleSec: 280,
    activeRatio: 0.66,
    phaseOffsetSec: 140,
    patrolSpeed: 13.5,
    disturbanceRadius: 520,
    disturbanceIntensity: 1.25,
    swirlDir: 1,
    phaseSeed: 5.9,
    waypoints: [
      { x: 360, z: -860 },
      { x: 620, z: -2680 },
      { x: -180, z: -3150 },
      { x: -540, z: -2450 },
      { x: 90, z: -1560 },
    ],
  }),
});

function hashCycle(seed, cycleIndex) {
  const x = Math.sin(seed * 127.1 + cycleIndex * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function sampleClosedLoop(waypoints, travelDist) {
  if (!waypoints || waypoints.length === 0) return { x: 0, z: 0, yaw: 0 };
  if (waypoints.length === 1) return { x: waypoints[0].x, z: waypoints[0].z, yaw: 0 };
  let totalLen = 0;
  const segLens = [];
  for (let i = 0; i < waypoints.length; i++) {
    const a = waypoints[i];
    const b = waypoints[(i + 1) % waypoints.length];
    const d = Math.max(1, worldDistance(a, b));
    segLens.push(d);
    totalLen += d;
  }
  let rem = ((travelDist % totalLen) + totalLen) % totalLen;
  for (let i = 0; i < waypoints.length; i++) {
    const seg = segLens[i];
    if (rem <= seg || i === waypoints.length - 1) {
      const t = seg > 0 ? rem / seg : 0;
      const a = waypoints[i];
      const b = waypoints[(i + 1) % waypoints.length];
      const dx = worldDelta(a.x, b.x);
      const dz = worldDelta(a.z, b.z);
      return {
        x: wrapCoord(a.x + dx * t),
        z: wrapCoord(a.z + dz * t),
        yaw: Math.atan2(dx, dz),
      };
    }
    rem -= seg;
  }
  return { x: waypoints[0].x, z: waypoints[0].z, yaw: 0 };
}

/**
 * Evaluates a sea monster's live patrol position and appearance state at `nowSec`.
 * Appearance window has per-cycle pseudo-random start offset so sightings feel organic.
 */
export function evaluateSeaMonsterPatrol(bossId, nowSec, options = {}) {
  const spec = SEA_MONSTERS.find((m) => m.id === bossId);
  const cfg = SEA_MONSTER_PATROL_CONFIG[bossId];
  if (!spec || !cfg) return null;

  const t = Math.max(0, Number(nowSec) || 0) + cfg.phaseOffsetSec;
  const cycleIndex = Math.floor(t / cfg.cycleSec);
  const cyclePos = (t % cfg.cycleSec) / cfg.cycleSec;

  // Deterministic pseudo-random appearance window within each cycle (shifted per cycle)
  const jitterStart = hashCycle(cfg.phaseSeed, cycleIndex) * (1 - cfg.activeRatio);
  const activeStart = jitterStart;
  const activeEnd = jitterStart + cfg.activeRatio;
  const forcedActive = options.activeChallengeBossId === bossId;
  const active = forcedActive || (cyclePos >= activeStart && cyclePos <= activeEnd);

  // Smooth fade-in / fade-out envelope at edges of active window so waves never pop abruptly
  let envelope = 0;
  if (forcedActive) {
    envelope = 1;
  } else if (active) {
    const fade = 0.08;
    const inFactor = Math.min(1, (cyclePos - activeStart) / fade);
    const outFactor = Math.min(1, (activeEnd - cyclePos) / fade);
    envelope = Math.max(0, Math.min(1, Math.min(inFactor, outFactor)));
  }

  const pos = sampleClosedLoop(cfg.waypoints, t * cfg.patrolSpeed);
  return {
    id: bossId,
    name: spec.name,
    seaZoneName: cfg.seaZoneName,
    active,
    envelope,
    x: pos.x,
    z: pos.z,
    yaw: pos.yaw,
    radius: cfg.disturbanceRadius,
    intensity: cfg.disturbanceIntensity * envelope,
    swirlDir: cfg.swirlDir,
    phaseSeed: cfg.phaseSeed,
  };
}

/**
 * Returns active sea monster wave disturbance sources (max 3) for CPU/GPU wave distortion.
 */
export function getActiveMonsterDisturbances(nowSec, options = {}) {
  setLastPatrolTime(nowSec);
  const list = [];
  for (const spec of SEA_MONSTERS) {
    const st = evaluateSeaMonsterPatrol(spec.id, nowSec, options);
    if (st && st.active && st.intensity > 0.01) {
      list.push({
        id: st.id,
        name: st.name,
        seaZoneName: st.seaZoneName,
        x: st.x,
        z: st.z,
        radius: st.radius,
        intensity: st.intensity,
        swirlDir: st.swirlDir,
        phaseSeed: st.phaseSeed,
      });
    }
  }
  return list;
}

export function compassDirectionZh(fromPos, toPos) {
  const dx = worldDelta(fromPos?.x ?? 0, toPos?.x ?? 0);
  const dz = worldDelta(fromPos?.z ?? -54, toPos?.z ?? -54);
  const ang = Math.atan2(dx, -dz);
  const idx = ((Math.round((ang / (Math.PI * 2)) * 8) % 8) + 8) % 8;
  return DIRS_ZH[idx];
}

/**
 * Generates directional fishermen rumors for the Sunlight Teahouse.
 * Strictly reports approximate direction & sea zone only — NEVER exact coordinates!
 */
export function getTeahouseMonsterDirectionRumors(nowSec = _lastPatrolTimeSec, fromPos = { x: 0, z: -54 }) {
  const active = getActiveMonsterDisturbances(nowSec);
  if (!active.length) {
    return [
      {
        id: "calm_sea",
        directionZh: "全海域",
        seaZoneName: "外海航道",
        text: "今天外海风浪平稳，老船长们都没听说哪片航线有巨兽搅浪。",
      },
    ];
  }
  return active.map((m) => {
    const dirZh = compassDirectionZh(fromPos, m);
    return {
      id: m.id,
      directionZh: dirZh,
      seaZoneName: m.seaZoneName,
      text: `刚才回港的渔民说，【${dirZh}方向 · ${m.seaZoneName}】一带海浪突然拔高、来浪方向全乱了，老航线怕是过不去，八成有深海巨兽正在那片巡游！`,
    };
  });
}
