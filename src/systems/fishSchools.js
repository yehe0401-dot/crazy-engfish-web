// Dynamic Autonomous Fish Schools (V2.0)
// - Schools exist independently of player & resident observation
// - Limited remainingStock (never < 0), finite lifetime (expiresAt), never resurrect on reload
// - >=50% of early shallow schools spawn near reef spots

import { STARTER_REEF } from "../data/reefFishing.js";
import { SAFE_ZONES, INTRO_REEF } from "../data/vesselData.js";

const EARLY_REEF_ANCHORS = [
  { id: STARTER_REEF?.id || "starter_reef", x: STARTER_REEF?.x ?? -10.2, z: STARTER_REEF?.z ?? 84, seaId: "lake" },
  { id: "intro_reef", x: INTRO_REEF.x, z: INTRO_REEF.z, seaId: "lake" },
  { id: "coral_reef_east", x: 320, z: -260, seaId: "coral" },
  { id: "coral_reef_west", x: -340, z: -310, seaId: "coral" },
];

import { FISH_BY_ID, FISH_SPECIES } from "../data/fishData.js";
import { SCHOOL_TYPES } from "./oceanEcology.js";

function validPool(ids, fallbackRarity = "common") {
  const ok = ids.filter((id) => Boolean(FISH_BY_ID[id]));
  if (ok.length >= 3) return ok;
  return FISH_SPECIES.filter((f) => f.rarity === fallbackRarity).slice(0, 6).map((f) => f.id);
}

const SCHOOL_SPECIES_POOLS = {
  lake: validPool(["hyrule_bass", "sunshine_perch", "sanke_carp", "sunlit_sardine", "sand_flounder", "lurelin_porgy"], "common"),
  coral: validPool(["coral_butterfly", "lurelin_porgy", "mighty_porgy", "armored_porgy", "puff_blowfish", "hearty_bass"], "uncommon"),
  storm: validPool(["zora_trout", "voltfin_trout", "shock_eel", "hearty_salmon", "mighty_carp"], "rare"),
  abyss: validPool(["luminous_catfish", "zora_crown_sturgeon", "ancient_golden_koi", "stealthfin_trout"], "rare"),
};

let _schoolSeq = 1;

function isInsideSafeIsland(x, z, pad = 65) {
  for (const sz of SAFE_ZONES) {
    if (Math.hypot(x - sz.x, z - sz.z) < (sz.radius || 75) + pad) return true;
  }
  return false;
}

export function createFishSchool({
  now = Date.now(),
  seaId = "lake",
  nearReef = null,
  x = null,
  z = null,
  random = Math.random,
} = {}) {
  let sx = x;
  let sz = z;
  let nearbyReefId = nearReef?.id ?? null;

  if (sx == null || sz == null) {
    if (nearReef) {
      const ang = random() * Math.PI * 2;
      const dist = 28 + random() * 36;
      sx = nearReef.x + Math.cos(ang) * dist;
      sz = nearReef.z + Math.sin(ang) * dist;
      nearbyReefId = nearReef.id;
    } else {
      const baseR = seaId === "lake" ? 210 + random() * 210
        : seaId === "coral" ? 480 + random() * 620
        : seaId === "storm" ? 1380 + random() * 950
        : 2700 + random() * 1200;
      const ang = random() * Math.PI * 2;
      sx = Math.cos(ang) * baseR;
      sz = Math.sin(ang) * baseR;
      if (isInsideSafeIsland(sx, sz)) {
        sx += 110;
        sz -= 110;
      }
    }
  }

  const initialStock = 10 + Math.floor(random() * 16); // 10..25
  const ttlMs = (6 + Math.floor(random() * 7)) * 60 * 1000; // 6..12 real minutes
  const dir = random() * Math.PI * 2;
  const speed = 1.1 + random() * 1.4; // m/s gentle drift

  return {
    id: `school_${now}_${_schoolSeq++}`,
    kind: SCHOOL_TYPES.NATURAL,
    seaId,
    speciesPool: SCHOOL_SPECIES_POOLS[seaId] || SCHOOL_SPECIES_POOLS.lake,
    x: Math.round(sx * 10) / 10,
    z: Math.round(sz * 10) / 10,
    radius: 26 + Math.floor(random() * 10),
    initialStock,
    remainingStock: initialStock,
    spawnedAt: now,
    expiresAt: now + ttlMs,
    movementDirection: dir,
    movementSpeed: speed,
    nearbyReefId,
  };
}

export function ensureFishSchoolsState(S, now = Date.now(), random = Math.random) {
  if (!Array.isArray(S.fishSchools)) S.fishSchools = [];
  // Prune expired or depleted schools (never resurrect expired schools!)
  S.fishSchools = S.fishSchools.filter(
    (sc) => sc && (sc.remainingStock || 0) > 0 && now < (sc.expiresAt || 0)
  );
  // Maintain 6 active NATURAL autonomous schools independently of creature companion schools!
  const targetCount = 6;
  const naturalCount = () => S.fishSchools.filter((s) => !s.kind || s.kind === SCHOOL_TYPES.NATURAL).length;
  let idx = 0;
  while (naturalCount() < targetCount) {
    const useReef = S.fishSchools.filter((s) => (!s.kind || s.kind === SCHOOL_TYPES.NATURAL) && s.nearbyReefId).length < Math.ceil(targetCount * 0.5);
    if (useReef) {
      const anchor = EARLY_REEF_ANCHORS[idx % EARLY_REEF_ANCHORS.length];
      S.fishSchools.push(createFishSchool({ now, seaId: anchor.seaId, nearReef: anchor, random }));
    } else {
      const seas = ["lake", "coral", "storm"];
      const seaId = seas[(S.fishSchools.length + idx) % seas.length];
      S.fishSchools.push(createFishSchool({ now, seaId, random }));
    }
    idx += 1;
  }
  return S.fishSchools;
}

export function tickFishSchools(S, dt, now = Date.now(), random = Math.random) {
  const schools = ensureFishSchoolsState(S, now, random);
  const safeDt = Math.max(0, Math.min(5, dt));
  for (const sc of schools) {
    if (sc.kind === SCHOOL_TYPES.CREATURE_COMPANION) continue;
    const nx = sc.x + Math.cos(sc.movementDirection) * sc.movementSpeed * safeDt;
    const nz = sc.z + Math.sin(sc.movementDirection) * sc.movementSpeed * safeDt;
    if (isInsideSafeIsland(nx, nz, 55)) {
      sc.movementDirection = (sc.movementDirection + Math.PI * 0.75) % (Math.PI * 2);
    } else {
      sc.x = nx;
      sc.z = nz;
    }
  }
  return schools;
}

export function findNearestActiveSchool(S, x, z, now = Date.now(), maxExtraRange = 18) {
  const schools = Array.isArray(S?.fishSchools) ? S.fishSchools : [];
  let best = null;
  let bestDist = Infinity;
  for (const sc of schools) {
    if (!sc || (sc.remainingStock || 0) <= 0 || now >= (sc.expiresAt || 0)) continue;
    const d = Math.hypot(sc.x - x, sc.z - z);
    if (d <= (sc.radius || 28) + maxExtraRange && d < bestDist) {
      best = sc;
      bestDist = d;
    }
  }
  return best;
}

export function consumeFishSchoolStock(school, amount = 1) {
  if (!school) return 0;
  const before = Math.max(0, school.remainingStock || 0);
  const taken = Math.min(before, Math.max(0, amount | 0));
  school.remainingStock = Math.max(0, before - taken);
  return taken;
}

export function reserveAvailableSchoolFish(school, requestedCount = 1, now = Date.now()) {
  if (!school || now >= (school.expiresAt || 0)) return 0;
  return Math.min(Math.max(0, school.remainingStock || 0), Math.max(0, Math.floor(requestedCount)));
}
