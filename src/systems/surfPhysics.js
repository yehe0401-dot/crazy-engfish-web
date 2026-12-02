// SURF_GAMEPLAY_V3 — Unified Wave Physics, White-to-Red Physical Rebound,
// Unlimited Aerial Rotations, Swept Collision, Zero-HP Capsize & Beach Surfers.

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const TAU = Math.PI * 2;

export function normalize2(x, z) {
  const len = Math.hypot(x, z);
  if (len < 1e-5) return { x: 0, z: 0 };
  return { x: x / len, z: z / len };
}

export const SURF_CONFIG = Object.freeze({
  physics: {
    fixedStep: 1 / 60,
    maxSubSteps: 5,
    gravity: 15.8,
    apexGravity: 5.8,
    apexThreshold: 2.2,
    airDrag: 0.15,
    normalJumpVelocity: 5.4,
    crestJumpVelocity: 12.6,
    crestLaunchBoost: 8.0,
    maxSafeSurfSpeed: 64.0,
  },
  waves: {
    gradientSampleDistance: 1.5,
    minimumWaveEnergy: 0.06,
    followingAcceleration: 6.0,
    diagonalAcceleration: 10.0,
    opposingDrag: 6.5,
    headOnExtraDrag: 5.0,
    naturalBonusDecay: 1.1,
    maximumFaceSlope: 0.8,
    crestSlopeThreshold: 0.14,
    crestCurvatureThreshold: -0.0045,
  },
  landing: {
    whiteColor: 0xffffff,
    redColor: 0xff3030,
    perfectWindowSeconds: 0.20,
    minTestWindowSeconds: 0.15,
    maxTestWindowSeconds: 0.25,
    requiresNewPress: true,
    allowEarlyInputBuffer: false,
    allowHeldJump: false,
    allowKeyboardRepeat: false,
  },
  rotation: {
    initialAngularSpeed: 4.55,
    angularAcceleration: 0.55,
    maxAngularSpeed: 5.4,
    maxCompletedSpins: Infinity,
    fullRotation: TAU,
  },
  boost: {
    basePerfectBoost: 4.5,
    crestPerfectBoost: 3.5,
    firstSpinBoost: 4.0,
    spinDiminishingFactor: 0.85,
    automaticCarveCombo: false,
    automaticLandingReward: false,
    decayRequired: true,
  },
  collision: {
    cooldownSeconds: 0.8,
    baseDamage: 5,
    speedDamageFactor: 0.65,
    minimumHP: 0,
    capsizeOnZeroHP: true,
    rescueOnly: true,
  },
  stationaryStack: {
    maxStacks: 5,
    maxHeightMeters: 6.5,
    stackVelocities: [6.2, 8.0, 9.8, 11.4, 12.8],
    speedPerStack: 9.5,
    spinSpeedBonus: 3.5,
    spinDiminishingFactor: 0.85,
    burstMaxSpeed: 64.0,
    releaseWindowSeconds: 0.45,
    triggerMaxSpeed: 3.0,
  },
  npc: {
    surferCount: 3,
    activationRadius: 120,
    deactivationRadius: 160,
    decisionInterval: 0.25,
  },
});

export const SURF_PRACTICE_ZONE = Object.freeze({
  id: "sunlight_surf_beach",
  islandId: "harbor_0",
  center: { x: 0, z: 38 },
  bounds: { minX: -62, maxX: 62, minZ: 8, maxZ: 78 },
  practiceWaveScale: 0.36,
  allowSurfing: true,
  allowWaveCarving: true,
  allowCrestJump: true,
  allowAerialRotation: true,
  allowPerfectRebound: true,
  predatorAttacks: false,
  rockCollision: true,
  durabilityDamage: true,
});

export function isInSurfPracticeZone(x, z) {
  const b = SURF_PRACTICE_ZONE.bounds;
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

export function getEffectiveSurfWaveScale(x, z, baseSeaWaveScale, inSafeZone = false) {
  if (isInSurfPracticeZone(x, z)) {
    return Math.max(baseSeaWaveScale, SURF_PRACTICE_ZONE.practiceWaveScale);
  }
  return inSafeZone ? Math.min(baseSeaWaveScale, 0.22) : baseSeaWaveScale;
}

// ---------------------------------------------------------------------------
// Wave Alignment & Face Acceleration
// ---------------------------------------------------------------------------

export function classifyWaveAlignment(movementDirection, waveDirection) {
  const forward = normalize2(movementDirection.x, movementDirection.z);
  const wave = normalize2(waveDirection.x, waveDirection.z);
  const alignment = clamp(forward.x * wave.x + forward.z * wave.z, -1, 1);
  const following = Math.max(0, alignment);
  const opposing = Math.max(0, -alignment);
  const transverse = Math.sqrt(Math.max(0, 1 - alignment * alignment));
  return {
    alignment,
    following,
    opposing,
    transverse,
    headOnOpposing: alignment < -0.84,
    diagonalOpposing: alignment < -0.15 && alignment >= -0.84,
    diagonalFollowing: alignment > 0.15 && alignment < 0.9,
    directFollowing: alignment >= 0.9,
    crossWave: Math.abs(alignment) <= 0.15,
  };
}

export function calculateWaveAcceleration({
  movementDirection,
  speed,
  wave,
  onWater,
  wantsForward,
}) {
  if (!onWater || !wantsForward || !wave) return 0;
  const energy = Math.max(0, wave.amplitude || 0);
  if (energy < SURF_CONFIG.waves.minimumWaveEnergy) return 0;

  const forward = normalize2(movementDirection.x, movementDirection.z);
  const relation = classifyWaveAlignment(forward, { x: wave.directionX, z: wave.directionZ });
  const faceQuality = clamp(wave.faceQuality ?? 0.7, 0, 1);

  const slopeAlongMotion = forward.x * (wave.gradientX || 0) + forward.z * (wave.gradientZ || 0);
  const downhill = clamp(-slopeAlongMotion / SURF_CONFIG.waves.maximumFaceSlope, 0, 1);
  const uphill = clamp(slopeAlongMotion / SURF_CONFIG.waves.maximumFaceSlope, 0, 1);

  const speedAlongWave = speed * relation.alignment;
  const phaseSpeed = Math.max(1, wave.phaseSpeed || 8);
  const phaseAssist = clamp(1 - Math.max(0, speedAlongWave - phaseSpeed) / (phaseSpeed * 2), 0, 1);

  const followingBoost =
    SURF_CONFIG.waves.followingAcceleration *
    relation.following *
    (0.25 + 0.75 * downhill) *
    faceQuality *
    phaseAssist *
    energy;

  const diagonalFollowingBoost =
    SURF_CONFIG.waves.diagonalAcceleration *
    relation.transverse *
    relation.following *
    faceQuality *
    phaseAssist *
    (0.4 + 0.6 * downhill) *
    energy;

  const opposingDrag =
    SURF_CONFIG.waves.opposingDrag *
    relation.opposing *
    (0.5 + 0.5 * uphill) *
    energy;

  const headOnPenalty = relation.headOnOpposing
    ? SURF_CONFIG.waves.headOnExtraDrag * energy * (0.35 + 0.65 * uphill)
    : 0;

  const diagonalResistanceReduction = opposingDrag * relation.transverse * 0.65;

  return (
    followingBoost +
    diagonalFollowingBoost +
    diagonalResistanceReduction -
    opposingDrag -
    headOnPenalty
  );
}

// ---------------------------------------------------------------------------
// Real Local Crest Detection & Launch Parameters
// ---------------------------------------------------------------------------

export function sampleLocalCrest({
  x,
  z,
  time,
  waveField,
  sampleDistance = SURF_CONFIG.waves.gradientSampleDistance,
}) {
  const center = waveField.sample(x, z, time);
  const dir = normalize2(center.directionX, center.directionZ);
  if ((dir.x === 0 && dir.z === 0) || (center.amplitude || 0) < 0.01) {
    return { height: center.height, slope: 0, curvature: 0, crestScore: 0 };
  }

  const ahead = waveField.sample(x + dir.x * sampleDistance, z + dir.z * sampleDistance, time);
  const behind = waveField.sample(x - dir.x * sampleDistance, z - dir.z * sampleDistance, time);

  const slope = (ahead.height - behind.height) / (2 * sampleDistance);
  const curvature = (ahead.height + behind.height - 2 * center.height) / (sampleDistance * sampleDistance);

  const nearHorizontal = clamp(1 - Math.abs(slope) / SURF_CONFIG.waves.crestSlopeThreshold, 0, 1);
  const convexCrest = clamp(-curvature / Math.abs(SURF_CONFIG.waves.crestCurvatureThreshold), 0, 1);
  const energyScore = clamp((center.amplitude || 0) / 0.45, 0, 1);
  const crestScore = nearHorizontal * convexCrest * energyScore;

  return {
    height: center.height,
    slope,
    curvature,
    crestScore,
  };
}

export function getLaunchParameters({ speed, crestScore, validatedSpeedLimit = SURF_CONFIG.physics.maxSafeSurfSpeed }) {
  const crest = clamp(crestScore, 0, 1);
  const jumpVelocity =
    SURF_CONFIG.physics.normalJumpVelocity +
    (SURF_CONFIG.physics.crestJumpVelocity - SURF_CONFIG.physics.normalJumpVelocity) * crest;
  const launchSpeed = Math.min(
    validatedSpeedLimit,
    Math.max(0, speed) + SURF_CONFIG.physics.crestLaunchBoost * crest
  );
  return {
    jumpVelocity,
    launchSpeed,
    fromCrest: crest >= 0.75,
  };
}

// ---------------------------------------------------------------------------
// Surf State Machine, Airborne Physics, Landing Window & Rotations
// ---------------------------------------------------------------------------

export const SurfPhase = Object.freeze({
  RIDING: "RIDING",
  AIR_ASCENDING: "AIR_ASCENDING",
  AIR_DESCENDING: "AIR_DESCENDING",
  PERFECT_WINDOW: "PERFECT_WINDOW",
  REBOUND_PENDING: "REBOUND_PENDING",
  CAPSIZED: "CAPSIZED",
});

export function createSurfState() {
  return {
    phase: SurfPhase.RIDING,
    activeJump: null,
    nextJumpId: 1,
    combo: 0,
    speedBonus: 0,
    collisionCooldown: 0,
    lastSafeIslandId: "harbor_0",
    rescueRequired: false,
    rescueInProgress: false,
    capsizeSettled: false,
    settledJumpIds: new Set(),
    stationaryStackMode: false,
    stackCount: 0,
    stackedBurstSpeed: 0,
    stationaryReleaseTimer: 0,
    totalStackedSpins: 0,
  };
}

export function canStartStationaryStack({ stage = 0, shipSpeed = 0, forwardInput = false } = {}) {
  return stage === 0
    && Math.abs(Number(shipSpeed) || 0) <= SURF_CONFIG.stationaryStack.triggerMaxSpeed
    && !forwardInput;
}

export function getStationaryStackLaunchVelocity(stackCount = 1) {
  const vels = SURF_CONFIG.stationaryStack.stackVelocities;
  const idx = clamp(Math.floor(stackCount) - 1, 0, vels.length - 1);
  return vels[idx];
}

export function computeStationaryStackBurstSpeed(stackCount = 0, totalSpins = 0) {
  const cfg = SURF_CONFIG.stationaryStack;
  const stacks = clamp(Math.floor(stackCount), 0, cfg.maxStacks);
  const spins = Math.max(0, Math.floor(totalSpins));
  const r = cfg.spinDiminishingFactor;
  const spinGain = spins === 0 ? 0 : (r === 1 ? cfg.spinSpeedBonus * spins : (cfg.spinSpeedBonus * (1 - Math.pow(r, spins))) / (1 - r));
  return clamp(stacks * cfg.speedPerStack + spinGain, 0, cfg.burstMaxSpeed);
}

export function tryTriggerStationaryBurst(state, { forwardPressed = false, dt = 0 } = {}) {
  if (!state || state.stackCount <= 0 || state.stationaryReleaseTimer <= 0) {
    return { triggered: false, speed: 0 };
  }
  if (forwardPressed) {
    const speed = clamp(
      state.stackedBurstSpeed || computeStationaryStackBurstSpeed(state.stackCount, state.totalStackedSpins),
      0,
      SURF_CONFIG.stationaryStack.burstMaxSpeed
    );
    const stackCount = state.stackCount;
    const spins = state.totalStackedSpins;
    state.stationaryStackMode = false;
    state.stackCount = 0;
    state.stackedBurstSpeed = 0;
    state.stationaryReleaseTimer = 0;
    state.totalStackedSpins = 0;
    return { triggered: true, speed, stackCount, spins };
  }
  state.stationaryReleaseTimer = Math.max(0, state.stationaryReleaseTimer - Math.max(0, dt));
  if (state.stationaryReleaseTimer === 0) {
    state.stationaryStackMode = false;
    state.stackCount = 0;
    state.stackedBurstSpeed = 0;
    state.totalStackedSpins = 0;
  }
  return { triggered: false, speed: 0 };
}

export function createSurfJump({
  id,
  speed,
  heading,
  boardBottomY,
  launchVelocity,
  fromCrest,
  stationaryStackMode = false,
  stackCount = 0,
  stackedBurstSpeed = 0,
}) {
  return {
    id,
    boardBottomY,
    vy: launchVelocity,
    travelHeading: heading,
    boardSpeed: stationaryStackMode ? 0 : speed,
    boardSpin: 0,
    angularSpeed: SURF_CONFIG.rotation.initialAngularSpeed,
    spinDirection: 0,
    partialSpinRadians: 0,
    completedSpins: 0,
    fromCrest: Boolean(fromCrest),
    stationaryStackMode: Boolean(stationaryStackMode),
    stackCount: Math.max(0, Math.floor(stackCount)),
    stackedBurstSpeed: Math.max(0, Number(stackedBurstSpeed) || 0),
    perfectWindowOpen: false,
    reboundRequested: false,
    contactSettled: false,
  };
}

export function stepSurfAirborne(jump, dt, waterY = null) {
  const gravity =
    Math.abs(jump.vy) < SURF_CONFIG.physics.apexThreshold
      ? SURF_CONFIG.physics.apexGravity
      : SURF_CONFIG.physics.gravity;
  const previousY = jump.boardBottomY;
  jump.boardBottomY += jump.vy * dt - 0.5 * gravity * dt * dt;
  jump.vy -= gravity * dt;
  if (jump.stationaryStackMode) {
    jump.boardSpeed = 0;
    if (Number.isFinite(waterY)) {
      const maxY = waterY + SURF_CONFIG.stationaryStack.maxHeightMeters;
      if (jump.boardBottomY > maxY) {
        jump.boardBottomY = maxY;
        if (jump.vy > 0) jump.vy = 0;
      }
    }
  } else {
    jump.boardSpeed *= Math.exp(-SURF_CONFIG.physics.airDrag * dt);
  }
  return { previousY, nextY: jump.boardBottomY };
}

export function evaluateLandingWindow({
  jump,
  currentWaterY,
  predictedWaterY,
  predictionDt = 0.08,
}) {
  const gap = jump.boardBottomY - currentWaterY;
  const waterVelocity = (predictedWaterY - currentWaterY) / Math.max(0.001, predictionDt);
  const relativeVelocity = jump.vy - waterVelocity;
  const approaching = jump.vy < 0 && relativeVelocity < -0.001;
  const closingSpeed = -relativeVelocity;
  const gravity = SURF_CONFIG.physics.gravity;
  const timeToContact =
    approaching && gap > 0
      ? (Math.sqrt(closingSpeed * closingSpeed + 2 * gravity * gap) - closingSpeed) / gravity
      : Infinity;
  const ready = approaching && gap > 0 && timeToContact <= SURF_CONFIG.landing.perfectWindowSeconds;

  return {
    ready,
    gap,
    timeToContact,
    ringColor: ready ? SURF_CONFIG.landing.redColor : SURF_CONFIG.landing.whiteColor,
  };
}

export function updateLandingRing({ state, ring, material, landingInfo, x, z, waterY }) {
  const jump = state.activeJump;
  if (!jump || state.rescueRequired) {
    if (ring) ring.visible = false;
    return;
  }
  jump.perfectWindowOpen = landingInfo.ready;
  if (ring) {
    ring.visible = true;
    ring.position.set(x, waterY + 0.08, z);
  }
  if (material) {
    material.color.setHex(landingInfo.ringColor);
    material.opacity = landingInfo.ready ? 0.92 : 0.78;
  }
  if (jump.reboundRequested) {
    state.phase = SurfPhase.REBOUND_PENDING;
  } else if (landingInfo.ready) {
    state.phase = SurfPhase.PERFECT_WINDOW;
  } else {
    state.phase = jump.vy >= 0 ? SurfPhase.AIR_ASCENDING : SurfPhase.AIR_DESCENDING;
  }
}

export function handleAirborneJumpPress(state, input) {
  const jump = state.activeJump;
  if (!jump || state.rescueRequired) return false;
  if (!input || input.repeat || !input.isNewPress) return false;
  if (!jump.perfectWindowOpen || jump.reboundRequested || jump.contactSettled) return false;
  jump.reboundRequested = true;
  state.phase = SurfPhase.REBOUND_PENDING;
  return true;
}

export function updateSurfRotation(jump, turnInput, dt) {
  const direction = Math.sign(turnInput);
  if (direction === 0) {
    jump.angularSpeed = SURF_CONFIG.rotation.initialAngularSpeed;
    return 0;
  }
  if (jump.spinDirection !== 0 && jump.spinDirection !== direction) {
    jump.partialSpinRadians = 0;
    jump.angularSpeed = SURF_CONFIG.rotation.initialAngularSpeed;
  }
  jump.spinDirection = direction;
  jump.angularSpeed = Math.min(
    SURF_CONFIG.rotation.maxAngularSpeed,
    jump.angularSpeed + SURF_CONFIG.rotation.angularAcceleration * dt
  );
  const delta = direction * jump.angularSpeed * Math.min(1, Math.abs(turnInput)) * dt;
  jump.boardSpin += delta;
  jump.partialSpinRadians += Math.abs(delta);
  const completed = Math.floor(jump.partialSpinRadians / TAU);
  if (completed > 0) {
    jump.completedSpins += completed;
    jump.partialSpinRadians -= completed * TAU;
  }
  return completed;
}

export function getSpinBoost(spins) {
  const n = Math.max(0, Math.floor(spins));
  const first = SURF_CONFIG.boost.firstSpinBoost;
  const ratio = SURF_CONFIG.boost.spinDiminishingFactor;
  if (ratio === 1) return first * n;
  return (first * (1 - Math.pow(ratio, n))) / (1 - ratio);
}

export function calculatePerfectBoost(jump) {
  return (
    SURF_CONFIG.boost.basePerfectBoost +
    (jump.fromCrest ? SURF_CONFIG.boost.crestPerfectBoost : 0) +
    getSpinBoost(jump.completedSpins)
  );
}

export function settleSurfContact({
  state,
  contactWaterY,
  currentSpeed,
  validatedSpeedLimit = SURF_CONFIG.physics.maxSafeSurfSpeed,
  nextLaunchParameters,
  forwardPressed = false,
}) {
  const jump = state.activeJump;
  if (!jump || jump.contactSettled) return null;
  jump.contactSettled = true;

  if (jump.stationaryStackMode) {
    const completedSpins = jump.completedSpins || 0;
    state.totalStackedSpins = (state.totalStackedSpins || 0) + completedSpins;
    const curStacks = clamp(state.stackCount || jump.stackCount || 1, 1, SURF_CONFIG.stationaryStack.maxStacks);

    if (!jump.reboundRequested) {
      state.activeJump = null;
      state.phase = SurfPhase.RIDING;
      state.stationaryStackMode = false;
      state.stackCount = curStacks;
      state.stackedBurstSpeed = computeStationaryStackBurstSpeed(curStacks, state.totalStackedSpins);
      state.stationaryReleaseTimer = SURF_CONFIG.stationaryStack.releaseWindowSeconds;
      state.combo = 0;
      return {
        type: "NORMAL_LANDING",
        jumpId: jump.id,
        stationaryArmed: true,
        stackCount: curStacks,
        stackedBurstSpeed: state.stackedBurstSpeed,
        completedSpins,
        speed: 0,
        boardBottomY: contactWaterY,
        showReward: false,
      };
    }

    if (forwardPressed) {
      const burstSpeed = Math.min(
        validatedSpeedLimit,
        computeStationaryStackBurstSpeed(curStacks, state.totalStackedSpins)
      );
      const totalSpins = state.totalStackedSpins;
      state.activeJump = null;
      state.phase = SurfPhase.RIDING;
      state.stationaryStackMode = false;
      state.stackCount = 0;
      state.stackedBurstSpeed = 0;
      state.stationaryReleaseTimer = 0;
      state.totalStackedSpins = 0;
      return {
        type: "STATIONARY_BURST_LAUNCH",
        jumpId: jump.id,
        stackCount: curStacks,
        completedSpins: totalSpins,
        speed: burstSpeed,
        boardBottomY: contactWaterY,
        showReward: true,
      };
    }

    const nextStack = Math.min(SURF_CONFIG.stationaryStack.maxStacks, curStacks + 1);
    const nextBurstSpeed = computeStationaryStackBurstSpeed(nextStack, state.totalStackedSpins);
    const nextVy = getStationaryStackLaunchVelocity(nextStack);
    state.stationaryStackMode = true;
    state.stackCount = nextStack;
    state.stackedBurstSpeed = nextBurstSpeed;
    state.stationaryReleaseTimer = 0;
    state.combo = nextStack;
    state.activeJump = createSurfJump({
      id: state.nextJumpId++,
      speed: 0,
      heading: jump.travelHeading,
      boardBottomY: contactWaterY + 0.04,
      launchVelocity: nextVy,
      fromCrest: true,
      stationaryStackMode: true,
      stackCount: nextStack,
      stackedBurstSpeed: nextBurstSpeed,
    });
    state.phase = SurfPhase.AIR_ASCENDING;

    return {
      type: "PERFECT_REBOUND",
      jumpId: jump.id,
      stationaryStackMode: true,
      stackCount: nextStack,
      stackedBurstSpeed: nextBurstSpeed,
      combo: nextStack,
      completedSpins,
      speed: 0,
      speedBoost: 0,
      showReward: true,
    };
  }

  if (!jump.reboundRequested) {
    state.activeJump = null;
    state.phase = SurfPhase.RIDING;
    state.combo = 0;
    return {
      type: "NORMAL_LANDING",
      jumpId: jump.id,
      speed: currentSpeed,
      boardBottomY: contactWaterY,
      showReward: false,
    };
  }

  const bonus = calculatePerfectBoost(jump);
  const launchSpeed = Math.min(
    validatedSpeedLimit,
    Math.max(currentSpeed + bonus, nextLaunchParameters.launchSpeed)
  );
  const completedSpins = jump.completedSpins;
  state.combo += 1;
  const actualSpeedGain = Math.max(0, launchSpeed - currentSpeed);

  state.activeJump = createSurfJump({
    id: state.nextJumpId++,
    speed: launchSpeed,
    heading: jump.travelHeading,
    boardBottomY: contactWaterY + 0.04,
    launchVelocity: nextLaunchParameters.jumpVelocity,
    fromCrest: nextLaunchParameters.fromCrest,
  });
  state.phase = SurfPhase.AIR_ASCENDING;

  return {
    type: "PERFECT_REBOUND",
    jumpId: jump.id,
    combo: state.combo,
    completedSpins,
    speed: launchSpeed,
    speedBoost: actualSpeedGain,
    showReward: true,
  };
}

export function getSurfCallout(combo, spins) {
  const words = ["PERFECT!", "AWESOME!", "WAVE RIDER!", "TIDAL RUSH!", "OCEAN LEGEND!"];
  const word = words[clamp(combo - 1, 0, words.length - 1)];
  const rotation = spins > 0 ? `${spins * 360}° ` : "";
  return `${rotation}${word} ×${combo}`;
}

// ---------------------------------------------------------------------------
// Swept Collision, Rock Damage & Terminal Capsize
// ---------------------------------------------------------------------------

/**
 * Continuous swept segment-vs-circle obstacle check with vertical clearance.
 * Prevents high-speed tunneling while allowing genuine airborne jumps over low reefs.
 */
export function sweepObstacleCollision({
  prevX,
  prevZ,
  nextX,
  nextZ,
  boardBottomY = 0,
  boardRadius = 2.1,
  obstacles = [],
}) {
  const dx = nextX - prevX;
  const dz = nextZ - prevZ;
  const segLenSq = dx * dx + dz * dz;
  let earliestT = Infinity;
  let hit = null;

  for (const obs of obstacles) {
    if (!obs) continue;
    const obsTopY = obs.topY ?? 3.8;
    if (boardBottomY > obsTopY + 0.15) continue; // Genuine airborne clearance!

    const r = (obs.radius || 4) + boardRadius;
    const fx = prevX - obs.x;
    const fz = prevZ - obs.z;

    if (segLenSq < 1e-8) {
      const d = Math.hypot(fx, fz);
      if (d < r) {
        const nx = d > 1e-4 ? fx / d : 1;
        const nz = d > 1e-4 ? fz / d : 0;
        return {
          hit: true,
          t: 0,
          x: obs.x + nx * (r + 0.15),
          z: obs.z + nz * (r + 0.15),
          nx,
          nz,
          obstacle: obs,
        };
      }
      continue;
    }

    const a = segLenSq;
    const b = 2 * (fx * dx + fz * dz);
    const c = fx * fx + fz * fz - r * r;
    const disc = b * b - 4 * a * c;
    if (disc < 0) continue;

    const sqrtDisc = Math.sqrt(disc);
    let t = (-b - sqrtDisc) / (2 * a);
    if (t < 0 || t > 1) {
      // Check if starting inside circle
      if (c < 0) t = 0;
      else continue;
    }
    if (t < earliestT) {
      earliestT = t;
      const hx = prevX + dx * t;
      const hz = prevZ + dz * t;
      const odx = hx - obs.x;
      const odz = hz - obs.z;
      const od = Math.hypot(odx, odz) || 0.001;
      const nx = odx / od;
      const nz = odz / od;
      hit = {
        hit: true,
        t,
        x: obs.x + nx * (r + 0.15),
        z: obs.z + nz * (r + 0.15),
        nx,
        nz,
        obstacle: obs,
      };
    }
  }
  return hit;
}

export function applySurfRockDamage({
  state,
  vesselState,
  impactSpeed,
  normalImpactRatio = 1,
  damageMultiplier = 1,
}) {
  if (state.rescueRequired || state.collisionCooldown > 0) {
    return { damage: 0, capsized: state.rescueRequired };
  }
  const ratio = clamp(normalImpactRatio, 0, 1);
  const damage = Math.max(
    1,
    Math.round(
      (SURF_CONFIG.collision.baseDamage +
        Math.abs(impactSpeed) * SURF_CONFIG.collision.speedDamageFactor * ratio) *
        damageMultiplier
    )
  );
  vesselState.hp = Math.max(0, (vesselState.hp ?? 0) - damage);
  state.collisionCooldown = SURF_CONFIG.collision.cooldownSeconds;

  if (vesselState.hp === 0) {
    state.activeJump = null;
    state.phase = SurfPhase.CAPSIZED;
    state.combo = 0;
    state.speedBonus = 0;
    state.rescueRequired = true;
    return { damage, capsized: true };
  }
  return { damage, capsized: false };
}

export function enterSurfCapsized({ state, S, vessel, adapters }) {
  if ((S.vessel?.hp ?? 1) !== 0) return false;
  state.activeJump = null;
  state.phase = SurfPhase.CAPSIZED;
  state.combo = 0;
  state.speedBonus = 0;
  state.rescueRequired = true;
  if (vessel) vessel.capsized = true;
  adapters?.stopSailing?.();
  adapters?.stopSwimming?.();
  adapters?.stopRunawayBoard?.();
  adapters?.cancelFishingSafely?.();
  adapters?.clearSurfBoosts?.();
  adapters?.hideLandingRing?.();
  adapters?.closeGameplayPanels?.();
  adapters?.showRescueOnly?.();
  adapters?.persistCapsizedState?.();
  return true;
}

export async function rescueSurfboard({ state, adapters }) {
  if (!state.rescueRequired || state.rescueInProgress) return false;
  state.rescueInProgress = true;
  try {
    const preferred = state.lastSafeIslandId;
    const target = adapters.isKnownSafeIsland(preferred) ? preferred : "harbor_0";
    await adapters.settleCapsizeOnce();
    await adapters.prepareSafeIsland(target);
    await adapters.teleportToSafeIsland(target);
    await adapters.restoreHullUsingRescuePolicy();
    adapters.resetAllSurfTransientState();
    state.activeJump = null;
    state.combo = 0;
    state.speedBonus = 0;
    state.collisionCooldown = 0;
    state.phase = SurfPhase.RIDING;
    state.rescueRequired = false;
    state.capsizeSettled = false;
    await adapters.persistRescuedState();
    return true;
  } finally {
    state.rescueInProgress = false;
  }
}

// ---------------------------------------------------------------------------
// Three Autonomous Sunlight Beach Surfers
// ---------------------------------------------------------------------------

export const SUNLIGHT_SURFERS = Object.freeze([
  {
    id: "sunlight_surfer_01",
    name: "海风阿朗",
    homeIslandId: "harbor_0",
    style: "CARVER",
    boardColor: 0xeab95e,
    skinIndex: 1,
    seed: 1103,
    startPos: { x: -34, z: 30 },
    behaviorWeights: { diagonalCarve: 0.60, crestJump: 0.25, spin: 0.10, perfectRebound: 0.05 },
  },
  {
    id: "sunlight_surfer_02",
    name: "浪尖小羽",
    homeIslandId: "harbor_0",
    style: "AIR_RIDER",
    boardColor: 0x79b6d8,
    skinIndex: 2,
    seed: 2207,
    startPos: { x: 2, z: 46 },
    behaviorWeights: { diagonalCarve: 0.20, crestJump: 0.40, spin: 0.30, perfectRebound: 0.10 },
  },
  {
    id: "sunlight_surfer_03",
    name: "连跳阿汐",
    homeIslandId: "harbor_0",
    style: "COMBO_RIDER",
    boardColor: 0xe47c69,
    skinIndex: 4,
    seed: 3301,
    startPos: { x: 34, z: 36 },
    behaviorWeights: { diagonalCarve: 0.20, crestJump: 0.20, spin: 0.20, perfectRebound: 0.40 },
  },
]);

export function createSurferAgent(def) {
  return {
    id: def.id,
    name: def.name,
    homeIslandId: def.homeIslandId,
    seed: def.seed,
    rngState: def.seed >>> 0,
    style: def.style,
    boardColor: def.boardColor,
    skinIndex: def.skinIndex ?? 0,
    behaviorWeights: def.behaviorWeights,
    mode: "SURFING",
    x: def.startPos.x,
    z: def.startPos.z,
    y: 0,
    heading: def.style === "CARVER" ? 1.15 : def.style === "AIR_RIDER" ? -0.95 : 0.72,
    targetHeading: def.style === "CARVER" ? 1.15 : def.style === "AIR_RIDER" ? -0.95 : 0.72,
    turnRate: 0,
    speed: 9.5,
    nextDecisionAt: 0,
    activeJump: null,
    completedSpins: 0,
    completedJumps: 0,
    perfectCombo: 0,
    visible: false,
  };
}

function nextAgentRand(agent) {
  agent.rngState = (Math.imul(agent.rngState, 1664525) + 1013904223) >>> 0;
  return agent.rngState / 0x100000000;
}

export function decideSurferAction({ agent, wave, environment, random }) {
  if (
    environment.outsidePracticeZone ||
    environment.nearLand ||
    environment.nearObstacle ||
    environment.nearOtherSurfer
  ) {
    return "TURN_TO_SAFE_WATER";
  }
  if (agent.activeJump) {
    if (wave.perfectWindowOpen) {
      return random() < environment.reboundProbability ? "PERFECT_REBOUND" : "NORMAL_LANDING";
    }
    return "AIR_ROTATION";
  }
  if ((wave.crestScore || 0) >= 0.65 && random() < environment.jumpProbability) {
    return "CREST_JUMP";
  }
  return "DIAGONAL_CARVE";
}

export function stepBeachSurfers(agents, { dt, time, waveField, playerX, playerZ, isPointOnLand }) {
  const b = SURF_PRACTICE_ZONE.bounds;
  const cx = SURF_PRACTICE_ZONE.center.x;
  const cz = SURF_PRACTICE_ZONE.center.z;
  const safeDt = clamp(dt, 0, 0.05);

  for (let i = 0; i < agents.length; i++) {
    const ag = agents[i];
    const distToPlayer = Math.hypot(ag.x - playerX, ag.z - playerZ);
    if (!ag.visible && distToPlayer <= SURF_CONFIG.npc.activationRadius) ag.visible = true;
    else if (ag.visible && distToPlayer >= SURF_CONFIG.npc.deactivationRadius) ag.visible = false;
    if (!ag.visible) continue;

    const wave = waveField.sample(ag.x, ag.z, time);
    const crest = sampleLocalCrest({ x: ag.x, z: ag.z, time, waveField });
    const outsidePracticeZone = ag.x < b.minX + 5 || ag.x > b.maxX - 5 || ag.z < b.minZ + 5 || ag.z > b.maxZ - 5;
    const nearLand = Boolean(isPointOnLand && (isPointOnLand(ag.x + Math.sin(ag.heading) * 6, ag.z - Math.cos(ag.heading) * 6) || isPointOnLand(ag.x, ag.z)));
    let nearOtherSurfer = false;
    for (let j = 0; j < agents.length; j++) {
      if (i === j) continue;
      if (Math.hypot(ag.x - agents[j].x, ag.z - agents[j].z) < 11) {
        nearOtherSurfer = true;
        break;
      }
    }

    if (ag.activeJump) {
      const jump = ag.activeJump;
      const turnDir = ag.style === "AIR_RIDER" ? 1 : -1;
      updateSurfRotation(jump, ag.behaviorWeights.spin >= 0.2 ? turnDir : 0.45 * turnDir, safeDt);
      const nextX = ag.x + Math.sin(jump.travelHeading) * jump.boardSpeed * safeDt;
      const nextZ = ag.z - Math.cos(jump.travelHeading) * jump.boardSpeed * safeDt;
      if (!isPointOnLand || !isPointOnLand(nextX, nextZ)) {
        ag.x = clamp(nextX, b.minX + 2, b.maxX - 2);
        ag.z = clamp(nextZ, b.minZ + 2, b.maxZ - 2);
      }
      stepSurfAirborne(jump, safeDt);
      const curW = waveField.sample(ag.x, ag.z, time).height;
      const predW = waveField.sample(ag.x, ag.z, time + 0.08).height;
      const win = evaluateLandingWindow({ jump, currentWaterY: curW, predictedWaterY: predW, predictionDt: 0.08 });
      if (win.ready && !jump.reboundRequested) {
        const act = decideSurferAction({
          agent: ag,
          wave: { ...wave, perfectWindowOpen: true },
          environment: { outsidePracticeZone: false, nearLand: false, nearObstacle: false, nearOtherSurfer: false, reboundProbability: ag.behaviorWeights.perfectRebound + 0.25 },
          random: () => nextAgentRand(ag),
        });
        if (act === "PERFECT_REBOUND") jump.reboundRequested = true;
      }
      ag.y = Math.max(curW, jump.boardBottomY);
      if (jump.vy < 0 && jump.boardBottomY <= curW) {
        ag.completedJumps += 1;
        ag.completedSpins += jump.completedSpins;
        if (jump.reboundRequested && ag.perfectCombo < 3) {
          ag.perfectCombo += 1;
          const lp = getLaunchParameters({ speed: jump.boardSpeed + 3.0, crestScore: Math.max(0.5, crest.crestScore) });
          ag.activeJump = createSurfJump({
            id: ag.completedJumps + 1,
            speed: Math.min(22, lp.launchSpeed),
            heading: ag.heading,
            boardBottomY: curW + 0.05,
            launchVelocity: lp.jumpVelocity * 0.88,
            fromCrest: lp.fromCrest,
          });
        } else {
          ag.activeJump = null;
          ag.perfectCombo = 0;
          ag.speed = clamp(jump.boardSpeed, 8, 16);
        }
      }
      continue;
    }

    if (time >= ag.nextDecisionAt) {
      ag.nextDecisionAt = time + SURF_CONFIG.npc.decisionInterval;
      const act = decideSurferAction({
        agent: ag,
        wave: { ...wave, crestScore: crest.crestScore },
        environment: {
          outsidePracticeZone,
          nearLand,
          nearObstacle: false,
          nearOtherSurfer,
          jumpProbability: ag.behaviorWeights.crestJump,
          reboundProbability: ag.behaviorWeights.perfectRebound,
        },
        random: () => nextAgentRand(ag),
      });
      if (act === "TURN_TO_SAFE_WATER") {
        ag.targetHeading = Math.atan2(cx - ag.x, -(cz - ag.z));
      } else if (act === "CREST_JUMP") {
        const lp = getLaunchParameters({ speed: ag.speed, crestScore: Math.max(0.75, crest.crestScore) });
        ag.activeJump = createSurfJump({
          id: ag.completedJumps + 1,
          speed: Math.min(18, lp.launchSpeed),
          heading: ag.heading,
          boardBottomY: wave.height + 0.05,
          launchVelocity: lp.jumpVelocity * 0.82,
          fromCrest: lp.fromCrest,
        });
        continue;
      } else {
        const waveYaw = Math.atan2(wave.directionX, -wave.directionZ);
        const side = i % 2 === 0 ? 1 : -1;
        ag.targetHeading = waveYaw + side * 0.85 + Math.sin(time * 0.45 + ag.seed) * 0.35;
      }
    }

    // Smooth continuous steering toward targetHeading (no jerky snaps!)
    const hDiff = Math.atan2(Math.sin((ag.targetHeading ?? ag.heading) - ag.heading), Math.cos((ag.targetHeading ?? ag.heading) - ag.heading));
    const maxTurn = 2.0 * safeDt;
    const turnStep = clamp(hDiff, -maxTurn, maxTurn);
    ag.heading += turnStep;
    ag.turnRate = safeDt > 1e-4 ? turnStep / safeDt : 0;

    const fwd = { x: Math.sin(ag.heading), z: -Math.cos(ag.heading) };
    const waveAcc = calculateWaveAcceleration({
      movementDirection: fwd,
      speed: ag.speed,
      wave,
      onWater: true,
      wantsForward: true,
    });
    ag.speed = clamp(ag.speed + (waveAcc * 0.35 + (10.5 - ag.speed) * 0.6) * safeDt, 6.5, 18.5);
    const nx = ag.x + fwd.x * ag.speed * safeDt;
    const nz = ag.z + fwd.z * ag.speed * safeDt;
    if (!isPointOnLand || !isPointOnLand(nx, nz)) {
      ag.x = clamp(nx, b.minX + 1, b.maxX - 1);
      ag.z = clamp(nz, b.minZ + 1, b.maxZ - 1);
    } else {
      ag.targetHeading = Math.atan2(cx - ag.x, -(cz - ag.z));
    }
    ag.y = waveField.sample(ag.x, ag.z, time).height;
  }
}
