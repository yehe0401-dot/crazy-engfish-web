// Autonomous Maritime AI Traffic Manager:
// 1. Zone 3+ Open-Sea NPC Fishing Boats (狂风怒涛洋及更远海域):
//    - Randomly patrol deep seas and anchor at Sea Fishing Rocks to fish.
//    - While an NPC fishing boat occupies a Sea Rock, the player CANNOT fish there until the boat fills its hold & sails away!
// 2. Safe-Island Visiting Fishing Boats (访客钓鱼船):
//    - Sail into Safe Islands (natural & player-built), drop anchor to fish briefly, pay docking fee to Custom Island owners, then sail away!
// 3. Safe-Island Settler Boats (迁徙定居船):
//    - Sail into Safe Islands with a Captain + Crew who settle down as brand-new Island Residents (新岛民)
//      standing on the island so the player can walk up beside them and press B to inspect & recruit!

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { sampleWaveHeight } from "./water.js";
import { getAllSafeZones, getDockPoint, rollCrewProfile, rollRandomCrewSkill } from "../data/vesselData.js";
import { ANIMAL_SKINS, buildCuteAnimalRig } from "../player/playerController.js";
import { randRange, randInt } from "../utils/utils.js";
import { wrapCoord, worldDelta, worldDistance, nearestWorldPosition } from "./worldTopology.js";

const BOAT_NAMES = [
  "浪花一号", "深海猎手号", "狂涛拖网号", "月光远洋号",
  "金鳞渔歌号", "北风老船号", "珊瑚星光号", "远征探索号",
  "海鸥逐浪号", "翡翠风帆号", "铁锚破浪号", "极光大渔号",
];

const BOAT_TYPES = {
  fisher: { label: "外海渔船", hull: 0xa35432, trim: 0xffa852, scale: [0.94, 0.96, 1.03], crew: 1, hp: 90 },
  visitor: { label: "访客船", hull: 0x3b8a6b, trim: 0x8ef5c8, scale: [1.1, 1.05, 1.12], crew: 2, hp: 110 },
  settler: { label: "定居船", hull: 0x2f6b8a, trim: 0xffd86b, scale: [1.3, 1.2, 1.35], crew: 3, hp: 170 },
  rescue: { label: "援船", hull: 0x634378, trim: 0xff6565, scale: [1.12, 1.34, 1.21], crew: 2, hp: 160 },
};

function buildAiBoatVisual(kind) {
  const g = new THREE.Group();
  const grad = getToonGradient();
  const type = BOAT_TYPES[kind];
  const hullColor = type.hull;
  const trimColor = type.trim;
  g.scale.set(...type.scale);
  g.userData.hull = { type, hp: type.hp };
  const hullMat = new THREE.MeshToonMaterial({ color: hullColor, gradientMap: grad });
  const deckMat = new THREE.MeshToonMaterial({ color: 0xc99c6b, gradientMap: grad });
  const cabinMat = new THREE.MeshToonMaterial({ color: 0xf4efe3, gradientMap: grad });
  const trimMat = new THREE.MeshToonMaterial({ color: trimColor, gradientMap: grad });
  const lanternMat = new THREE.MeshBasicMaterial({ color: trimColor });

  // Boat hull facing -Z
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 7.6), hullMat);
  hull.position.y = 0.52;
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.8, 4), hullMat);
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.25, 0.72, 1);
  bow.position.set(0, 0.56, -5.0);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.16, 6.8), deckMat);
  deck.position.y = 1.24;

  // Wheelhouse cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.7, 2.4), cabinMat);
  cabin.position.set(0, 2.1, 1.1);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.22, 2.7), trimMat);
  roof.position.set(0, 3.02, 1.1);

  // Mast + glowing signal flag / lantern
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.4, 6), deckMat);
  mast.position.set(0, 3.8, -0.8);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.0), trimMat);
  sail.material.side = THREE.DoubleSide;
  sail.position.set(0, 4.1, -0.95);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), lanternMat);
  lamp.position.set(0, 6.55, -0.8);

  // Visible fishing rod sticking out the side when anchored & fishing!
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 4.0, 5), deckMat);
  rod.position.set(1.9, 2.4, -1.8);
  rod.rotation.z = -0.78;
  rod.visible = false;

  g.add(hull, bow, deck, cabin, roof, mast, sail, lamp, rod);
  const placements = [[0.18, -2.5], [-0.8, -0.25], [0.82, -0.75]];
  for (let i = 0; i < type.crew; i++) {
    const [x, z] = placements[i];
    const sailor = buildCuteAnimalRig(ANIMAL_SKINS[(i + type.crew) % ANIMAL_SKINS.length]);
    sailor.name = "甲板船员";
    sailor.scale.setScalar(0.73);
    sailor.position.set(x, 1.32, z);
    sailor.rotation.y = i === 0 ? 0 : i * Math.PI / 2;
    g.add(sailor);
  }
  return { group: g, rod, sail };
}

// Slab intersection in the visible boat's local coordinates. The expanded box keeps hulls apart at high speed.
function sweepBoatHull(mesh, fromX, fromZ, toX, toZ, halfBeam, halfLength, heading) {
  const sin = Math.sin(mesh.rotation.y);
  const cos = Math.cos(mesh.rotation.y);
  const centerX = mesh.position.x;
  const centerZ = mesh.position.z;
  const x = (fromX - centerX) * cos - (fromZ - centerZ) * sin;
  const z = (fromX - centerX) * sin + (fromZ - centerZ) * cos;
  const dx = (toX - fromX) * cos - (toZ - fromZ) * sin;
  const dz = (toX - fromX) * sin + (toZ - fromZ) * cos;
  const relativeAngle = heading + mesh.rotation.y;
  const across = Math.abs(Math.sin(relativeAngle));
  const along = Math.abs(Math.cos(relativeAngle));
  const extents = [
    1.75 * mesh.scale.x + halfBeam * along + halfLength * across,
    4.8 * mesh.scale.z + halfBeam * across + halfLength * along,
  ];
  const starts = [x, z];
  const motion = [dx, dz];
  let first = 0;
  let last = 1;
  let face = -1;
  let sign = 0;
  for (let axis = 0; axis < 2; axis++) {
    const extent = extents[axis];
    const origin = starts[axis];
    const delta = motion[axis];
    if (Math.abs(delta) < 1e-7) {
      if (Math.abs(origin) > extent) return null;
      continue;
    }
    const a = (-extent - origin) / delta;
    const b = (extent - origin) / delta;
    const enter = Math.min(a, b);
    if (enter > first) {
      first = enter;
      face = axis;
      sign = -Math.sign(delta);
    }
    last = Math.min(last, Math.max(a, b));
    if (first > last) return null;
  }
  const point = [x + dx * first, z + dz * first];
  let overlap = false;
  if (face === -1) {
    // Two hulls already overlap (e.g. NPC boat moved into player or player rotated in place).
    overlap = true;
    face = extents[0] - Math.abs(x) < extents[1] - Math.abs(z) ? 0 : 1;
    sign = Math.sign(starts[face]) || -Math.sign(motion[face]) || 1;
  } else {
    // Preserve tangential sliding along the unblocked hull axis so grazing a boat glides smoothly instead of freezing!
    const rem = Math.max(0, 1 - first);
    const tangentAxis = 1 - face;
    point[tangentAxis] += motion[tangentAxis] * rem * 0.88;
  }
  const clearance = overlap ? 1.25 : 0.95;
  point[face] = sign * (extents[face] + clearance);
  const localNx = face === 0 ? sign : 0;
  const localNz = face === 1 ? sign : 0;
  return {
    t: first,
    overlap,
    x: centerX + point[0] * cos + point[1] * sin,
    z: centerZ - point[0] * sin + point[1] * cos,
    nx: localNx * cos + localNz * sin,
    nz: -localNx * sin + localNz * cos,
  };
}

export class NpcTrafficManager {
  constructor(scene, oceanLife, effects) {
    this.scene = scene;
    this.oceanLife = oceanLife;
    this.effects = effects;
    this.group = new THREE.Group();
    scene.add(this.group);

    // Zone 3+ Open-Sea Fishing Boats that occupy Sea Rocks until full
    this.aiFishers = [];
    // Visiting fishing boats & Settler boats arriving at Safe Islands
    this.islandBoats = [];
    this.visitorSpawnTimer = 18;
    this.settlerSpawnTimer = 34;

    this._initZone3Fishers();
    this.constructionSites = [];
  }

  addConstructionSites(sites) {
    this.constructionSites = sites.map(site => {
      const { group: mesh, sail } = buildAiBoatVisual("settler");
      sail.visible = false;
      mesh.position.set(site.x, 0, site.z);
      const works = new THREE.Group();
      works.position.set(site.x + 11, 0, site.z + 3);
      const stone = new THREE.MeshLambertMaterial({ color: 0x746d60 });
      const timber = new THREE.MeshLambertMaterial({ color: 0x9b633a });
      const foundation = new THREE.Mesh(new THREE.CylinderGeometry(6, 8, 5, 9), stone);
      foundation.position.y = -0.9;
      works.add(foundation);
      for (let i = 0; i < 4; i++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.34, 5.5, 0.34), timber);
        post.position.set(i % 2 ? 3 : -3, 2.7, i < 2 ? 2.8 : -2.8);
        works.add(post);
      }
      const scaffold = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.3, 6.1), timber);
      scaffold.position.y = 4.8;
      works.add(scaffold);
      this.group.add(mesh, works);
      return { ...site, mesh, works, heading: 0, speed: 0, state: "docked" };
    });
  }

  updateConstructionSites(x, z, time, waveScale, allowed) {
    const anchor = { x, z };
    for (const site of this.constructionSites) {
      const visible = allowed && worldDistance(anchor, site) < 700;
      site.mesh.visible = site.works.visible = visible;
      if (!visible) continue;
      const nearPt = nearestWorldPosition(anchor, site);
      site.mesh.position.set(nearPt.x, sampleWaveHeight(nearPt.x, nearPt.z, time, waveScale), nearPt.z);
      site.works.position.set(nearPt.x + 11, 0, nearPt.z + 3);
      site.mesh.rotation.z = Math.sin(time) * 0.035;
    }
  }

  _initZone3Fishers() {
    for (let i = 0; i < 4; i++) {
      const vis = buildAiBoatVisual("fisher");
      vis.group.visible = false;
      this.group.add(vis.group);
      this.aiFishers.push({
        id: `ai_fisher_${i}`,
        kind: "fisher",
        name: BOAT_NAMES[i % BOAT_NAMES.length],
        mesh: vis.group,
        rod: vis.rod,
        sail: vis.sail,
        x: 0,
        z: -1050,
        heading: 0,
        speed: randRange(13, 17),
        state: "idle", // idle | seeking | fishing | leaving
        targetRock: null,
        catches: 0,
        capacity: randInt(7, 11),
        fishTimer: 0,
        leaveTimer: 0,
      });
    }
  }

  /** Spawns either a temporary visitor fishing boat or a settler boat heading to a Safe Island! */
  _spawnIslandBoat(kind, targetSz) {
    if (!targetSz || this.islandBoats.length >= 4) return;
    const vis = buildAiBoatVisual(kind);
    const dp = getDockPoint(targetSz);
    const approachAng = randRange(-1.1, 1.1);
    const spawnDist = randRange(95, 130);
    const startX = dp.x + Math.sin(approachAng) * spawnDist;
    const startZ = dp.z + Math.cos(approachAng) * spawnDist;
    const berthOffsetX = (Math.random() < 0.5 ? -1 : 1) * randRange(9.5, 15.5);
    const berthOffsetZ = randRange(5.5, 12.0);
    const berthX = dp.x + berthOffsetX;
    const berthZ = dp.z + berthOffsetZ;

    vis.group.position.set(startX, 0, startZ);
    this.group.add(vis.group);

    this.islandBoats.push({
      id: `${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      kind, // "visitor" | "settler"
      name: BOAT_NAMES[Math.floor(Math.random() * BOAT_NAMES.length)],
      mesh: vis.group,
      rod: vis.rod,
      sail: vis.sail,
      targetSz,
      x: startX,
      z: startZ,
      berthX,
      berthZ,
      departX: startX + randRange(-40, 40),
      departZ: startZ + 95,
      heading: 0,
      speed: kind === "settler" ? 11.5 : 14.0,
      state: "approaching", // approaching | docked | departing
      stayTimer: kind === "settler" ? 18 : randRange(34, 52),
      fishTimer: 0,
      settled: false,
    });
  }

  /** Moves a boat smoothly toward (tx, tz), returning remaining distance. */
  _steerTowards(b, tx, tz, dt) {
    const dx = worldDelta(b.x, tx);
    const dz = worldDelta(b.z, tz);
    const dist = Math.hypot(dx, dz);
    if (dist > 0.5) {
      const desiredHeading = Math.atan2(dx, -dz);
      let diff = desiredHeading - b.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      b.heading += Math.max(-1.8 * dt, Math.min(1.8 * dt, diff));
      const step = Math.min(dist, b.speed * dt);
      b.x = wrapCoord(b.x + Math.sin(b.heading) * step);
      b.z = wrapCoord(b.z - Math.cos(b.heading) * step);
    }
    return dist;
  }

  updateHarborRaidBoat(raidBoat, waveTime, waveScale) {
    if (!raidBoat) {
      if (this.raidBoatMesh) this.raidBoatMesh.visible = false;
      return;
    }
    if (!this.raidBoatMesh) {
      this.raidBoatMesh = buildAiBoatVisual("rescue").group;
      this.group.add(this.raidBoatMesh);
    }
    this.raidBoatMesh.visible = true;
    this.raidBoatMesh.position.set(raidBoat.x, sampleWaveHeight(raidBoat.x, raidBoat.z, waveTime, waveScale), raidBoat.z);
    this.raidBoatMesh.rotation.set(0, 0, Math.sin(waveTime * 2) * 0.09);
  }

  /**
   * Main update tick.
   * Returns notification events (e.g. settled NPCs, custom island visitor tax income).
   */
  update(dt, shipX, shipZ, waveScale, waveTime, seaTier, onCustomIslandTax = null, onSettlerArrived = null, onFishingReport = null) {
    // 1. Zone 3+ Open-Sea AI Fishing Boats (occupying Sea Fishing Rocks until full!)
    const zone3Active = seaTier >= 3;
    const fishingRocks = this.oceanLife.landmarks.filter((l) => l.isFishingRock && !l.converted && !l.fixed && !l.depleted);

    for (const b of this.aiFishers) {
      if (!zone3Active) {
        if (b.targetRock && b.targetRock.occupiedBy === b) {
          b.targetRock.occupiedBy = null;
        }
        b.targetRock = null;
        b.state = "idle";
        b.mesh.visible = false;
        continue;
      }

      if (b.state === "idle") {
        // Pick a free Sea Rock in Zone 3+ near the player!
        const freeRocks = fishingRocks.filter((r) => !r.occupiedBy);
        if (freeRocks.length > 0) {
          const rock = freeRocks[Math.floor(Math.random() * freeRocks.length)];
          b.targetRock = rock;
          const a = randRange(0, Math.PI * 2);
          b.x = rock.mesh.position.x + Math.cos(a) * randRange(65, 110);
          b.z = rock.mesh.position.z + Math.sin(a) * randRange(65, 110);
          b.catches = 0;
          b.capacity = randInt(7, 11);
          b.state = "seeking";
          b.mesh.visible = true;
        }
        continue;
      }

      if (b.state === "seeking") {
        if (!b.targetRock || b.targetRock.converted || (b.targetRock.occupiedBy && b.targetRock.occupiedBy !== b)) {
          b.targetRock = null;
          b.state = "idle";
          b.mesh.visible = false;
          continue;
        }
        const rx = b.targetRock.mesh.position.x;
        const rz = b.targetRock.mesh.position.z + b.targetRock.radius + 7.2;
        const d = this._steerTowards(b, rx, rz, dt);
        b.rod.visible = false;
        if (d < 3.5) {
          b.targetRock.occupiedBy = b;
          b.state = "fishing";
          b.fishTimer = randRange(2.5, 4.5);
        }
      } else if (b.state === "fishing") {
        if (!b.targetRock || b.targetRock.converted) {
          b.targetRock = null;
          b.state = "leaving";
          b.leaveTimer = 14;
          continue;
        }
        b.rod.visible = true;
        b.fishTimer -= dt;
        if (b.fishTimer <= 0) {
          b.fishTimer = randRange(3.2, 5.4);
          b.catches += 1;
          onFishingReport?.(b.name, b.targetRock.reefProfile, null);
          this.effects?.splash(new THREE.Vector3(b.x + Math.cos(b.heading) * 3.5, 0.2, b.z + Math.sin(b.heading) * 3.5), 0.55);
          if (b.catches >= b.capacity) {
            // Boat filled up! Release the Sea Rock so player can fish there now!
            if (b.targetRock.occupiedBy === b) b.targetRock.occupiedBy = null;
            b.targetRock = null;
            b.rod.visible = false;
            b.state = "leaving";
            b.leaveTimer = 18;
          }
        }
      } else if (b.state === "leaving") {
        b.rod.visible = false;
        b.leaveTimer -= dt;
        b.x = wrapCoord(b.x + Math.sin(b.heading) * b.speed * dt);
        b.z = wrapCoord(b.z - Math.cos(b.heading) * b.speed * dt);
        if (b.leaveTimer <= 0 || worldDistance(b, { x: shipX, z: shipZ }) > 220) {
          b.state = "idle";
          b.mesh.visible = false;
        }
      }

      if (b.mesh.visible) {
        const nearB = nearestWorldPosition({ x: shipX, z: shipZ }, b);
        const wy = sampleWaveHeight(nearB.x, nearB.z, waveTime, waveScale);
        b.mesh.position.set(nearB.x, wy - 0.15, nearB.z);
        b.mesh.rotation.y = -b.heading;
        b.mesh.rotation.z = Math.sin(waveTime * 2.1 + nearB.x * 0.1) * 0.08 * Math.min(2, waveScale);
      }
    }

    // Update fishing rock ring colors so player immediately sees cyan (free) vs amber-red (occupied by AI fishing boat)!
    for (const r of fishingRocks) {
      if (!r.fishRing?.material) continue;
      if (r.occupiedBy) {
        r.fishRing.material.color.setHex(0xff773b);
        r.fishRing.material.opacity = 0.58;
      } else {
        r.fishRing.material.color.setHex(0x5ce8ff);
        r.fishRing.material.opacity = 0.36;
      }
    }

    // 2. Safe-Island Visiting Fishing Boats & Settler Boats (natural & custom islands!)
    const allSafe = getAllSafeZones();
    // Pick nearest Safe Island within 280m of player so player actually witnesses boats arriving!
    const shipAnchor = { x: shipX, z: shipZ };
    let nearbySz = null;
    let bestD = 280;
    for (const sz of allSafe) {
      const d = worldDistance(sz, shipAnchor);
      if (d < bestD) {
        bestD = d;
        nearbySz = sz;
      }
    }

    this.visitorSpawnTimer -= dt;
    if (this.visitorSpawnTimer <= 0 && nearbySz) {
      this.visitorSpawnTimer = randRange(30, 48);
      this._spawnIslandBoat("visitor", nearbySz);
    }

    this.settlerSpawnTimer -= dt;
    if (this.settlerSpawnTimer <= 0 && nearbySz) {
      this.settlerSpawnTimer = randRange(54, 82);
      // Cap total un-hired NPCs per island at 8 so islands stay lively without getting overcrowded
      const curFree = this.oceanLife.getIslandRecruits(nearbySz.id).filter((r) => !r.hired).length;
      if (curFree < 7) {
        this._spawnIslandBoat("settler", nearbySz);
      }
    }

    for (let i = this.islandBoats.length - 1; i >= 0; i--) {
      const b = this.islandBoats[i];
      if (b.state === "approaching") {
        const d = this._steerTowards(b, b.berthX, b.berthZ, dt);
        b.rod.visible = false;
        if (d < 3.2) {
          b.state = "docked";
          if (b.kind === "settler" && !b.settled) {
            b.settled = true;
            // Disembark 1 Captain (higher level & bonus rare skill odds!) + 1-2 Crew Members onto the island as new recruitable residents!
            const spawned = [];
            const captainSkin = Math.floor(Math.random() * ANIMAL_SKINS.length);
            const capProfile = rollCrewProfile(b.targetSz, captainSkin, ANIMAL_SKINS[captainSkin]?.name);
            capProfile.level += 2;
            capProfile.name = `⚓船长·${capProfile.name}`;
            capProfile.sharePct = Math.min(100, capProfile.sharePct + 10);
            if (capProfile.skills.length < 3) {
              const extraSk = rollRandomCrewSkill(capProfile.skills, 0.85);
              if (extraSk) capProfile.skills.push(extraSk);
            }
            capProfile.cost = Math.round(capProfile.cost * 1.28);
            this.oceanLife.addSettlerNpcToIsland(b.targetSz, capProfile);
            spawned.push(capProfile);

            const extraCrew = Math.random() < 0.55 ? 2 : 1;
            for (let k = 0; k < extraCrew; k++) {
              const skIdx = Math.floor(Math.random() * ANIMAL_SKINS.length);
              const crewP = rollCrewProfile(b.targetSz, skIdx, ANIMAL_SKINS[skIdx]?.name);
              crewP.name = `新岛民·${crewP.name}`;
              this.oceanLife.addSettlerNpcToIsland(b.targetSz, crewP);
              spawned.push(crewP);
            }
            onSettlerArrived?.(b.targetSz, b.name, spawned);
          }
        }
      } else if (b.state === "docked") {
        b.stayTimer -= dt;
        if (b.kind === "visitor") {
          b.rod.visible = true;
          b.fishTimer -= dt;
          if (b.fishTimer <= 0) {
            b.fishTimer = randRange(4.5, 7.5);
            onFishingReport?.(b.name, null, b.targetSz);
            this.effects?.splash(new THREE.Vector3(b.x + 2.5, 0.15, b.z + 1.5), 0.45);
            // If visiting a player-built Custom Safe Island, pay island owner docking/fishing tax!
            if (b.targetSz?.isCustom) {
              const tax = randInt(12, 32);
              onCustomIslandTax?.(b.targetSz, tax, b.name);
            }
          }
        }
        if (b.stayTimer <= 0) {
          b.rod.visible = false;
          b.state = "departing";
        }
      } else if (b.state === "departing") {
        const d = this._steerTowards(b, b.departX, b.departZ, dt);
        if (d < 8 || worldDistance(b, b.targetSz) > 155) {
          this.group.remove(b.mesh);
          this.islandBoats.splice(i, 1);
          continue;
        }
      }

      const localWave = worldDistance(b, b.targetSz) < b.targetSz.radius ? 0.16 : waveScale;
      const nearB = nearestWorldPosition(shipAnchor, b);
      const wy = sampleWaveHeight(nearB.x, nearB.z, waveTime, localWave);
      b.mesh.position.set(nearB.x, wy - 0.15, nearB.z);
      b.mesh.rotation.y = -b.heading;
      b.mesh.rotation.z = Math.sin(waveTime * 1.9 + nearB.x * 0.08) * 0.05;
    }
  }

  /** Sweeps the player's hull through the current NPC traffic positions. */
  resolveBoatCollision(fromX, fromZ, toX, toZ, hull, heading, speed) {
    let earliest = null;
    const halfBeam = (hull.maxX - hull.minX) * 0.5;
    const halfLength = (hull.maxZ - hull.minZ) * 0.5;
    const center = (hull.maxZ + hull.minZ) * 0.5;
    const centerX = -Math.sin(heading) * center;
    const centerZ = Math.cos(heading) * center;
    const maxRange = 18 + Math.hypot(halfBeam, halfLength) + Math.hypot(toX - fromX, toZ - fromZ);
    const boats = [...this.aiFishers, ...this.islandBoats, ...this.constructionSites];
    if (this.raidBoatMesh?.visible) boats.push({ name: "前哨援船", mesh: this.raidBoatMesh, heading: 0, speed: 8, state: "approaching" });
    for (const boat of boats) {
      const mesh = boat.mesh;
      if (!mesh.visible || Math.hypot(mesh.position.x - fromX - centerX, mesh.position.z - fromZ - centerZ) > maxRange) continue;
      const hit = sweepBoatHull(mesh, fromX + centerX, fromZ + centerZ, toX + centerX, toZ + centerZ, halfBeam, halfLength, heading);
      if (!hit || (earliest && hit.t >= earliest.t)) continue;
      const npcSpeed = boat.state === "docked" || boat.state === "fishing" ? 0 : boat.speed;
      const relX = Math.sin(heading) * speed - Math.sin(boat.heading) * npcSpeed;
      const relZ = -Math.cos(heading) * speed + Math.cos(boat.heading) * npcSpeed;
      earliest = {
        ...hit,
        x: hit.x - centerX,
        z: hit.z - centerZ,
        label: boat.name || mesh.userData.hull.type.label,
        speed: Math.max(0, -(relX * hit.nx + relZ * hit.nz)),
        boat,
      };
    }
    if (earliest?.overlap && earliest.boat?.mesh && earliest.boat.state !== "docked" && earliest.boat.state !== "fishing") {
      // Gently separate a moving NPC boat away from the player hull so the two ships never lock together.
      earliest.boat.mesh.position.x -= earliest.nx * 0.6;
      earliest.boat.mesh.position.z -= earliest.nz * 0.6;
    }
    return earliest;
  }

  applyHullDamage(boat, damage) {
    const hull = boat.mesh.userData.hull;
    hull.hp = Math.max(1, hull.hp - damage);
    return hull.hp;
  }

  /** Shared real-time AI boat radar snapshot backed by live aiFishers & islandBoats. */
  getRadarBoats() {
    const out = [];
    for (const b of this.aiFishers || []) {
      const x = typeof b.x === "number" ? b.x : b.mesh?.position?.x;
      const z = typeof b.z === "number" ? b.z : b.mesh?.position?.z;
      if (typeof x === "number" && typeof z === "number") out.push({ x, z, kind: "fisher" });
    }
    for (const b of this.islandBoats || []) {
      const x = typeof b.x === "number" ? b.x : b.mesh?.position?.x;
      const z = typeof b.z === "number" ? b.z : b.mesh?.position?.z;
      if (typeof x === "number" && typeof z === "number") out.push({ x, z, kind: b.kind || "visitor" });
    }
    return out;
  }

}
