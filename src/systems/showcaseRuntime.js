// GAMEPLAY_SHOWCASE_V1 — Minimal Runtime Scene Bootstrap (Reuses Official Game Engine & Preview State).
// Zero duplicate gameplay logic, zero localStorage writes, zero globalThis (100% WeChat-compatible).

import { createIsolatedFullContentPreviewState } from "./previewMode.js";
import { assignState } from "../state/gameState.js";
import { buildThemeIslandRecipe } from "../data/islandRecipes.js";
import { ensureIslandFishFarm, seedAndSettlePlayablePond } from "./islandAutonomy.js";
import { ensureIslandEconomyState } from "./islandEconomy.js";
import { registerLighthouse } from "./chartFog.js";
import { SEA_MONSTERS } from "../data/seaMonsters.js";
import { GUARDIAN_CONFIGS } from "../data/islandGuardianConfig.js";
import { startGuardianChallenge } from "./islandGuardianChallenge.js";
import { grantTemporaryBaseWordsFromNpc, grantTemporaryDeepSeaExpressionsFromNpc, grantWorkshopRodKnowledge, ensureCreationKnowledgeState, grantKnowledge, KNOWLEDGE_SOURCE } from "./creationKnowledge.js";
import { getAllV2UnlockableWordIds } from "../data/wordLibrary1000.js";
import { ALL_EXPRESSIONS } from "../data/creationDictionary.js";

import { getCachedWorldGeography, sampleTerrainAt } from "../world/worldGeographyV3.js";
import { WORLD_CONFIG, wrapCoord, worldDelta, worldDistance } from "../world/worldTopology.js";
import { VESSEL_STAGES, getVoyageZoneAt } from "../data/vesselData.js";
import { createWorldRuntimeState } from "./worldRuntime.js";

export const SHOWCASE_SEA_PRESETS = Object.freeze({
  sunlight: { name: "阳光浅滩湾", x: 0, z: 62 },
  coral: { name: "翡翠珊瑚海", x: 420, z: -280 },
  storm: { name: "狂风怒涛洋", x: -720, z: -560 },
  abyss: { name: "月影无尽渊", x: 1180, z: -1020 },
});

export function parseShowcaseParams(searchStr = null) {
  const raw = searchStr !== null
    ? String(searchStr)
    : (typeof window !== "undefined" && window.location ? String(window.location.search || "") : "");
  if (!raw || !raw.includes("showcase=")) return null;
  const sp = new URLSearchParams(raw.startsWith("?") ? raw : `?${raw}`);
  const sceneId = (sp.get("showcase") || "").trim();
  if (!sceneId || sceneId === "full_game") return null;
  return {
    sceneId,
    rod: sp.get("rod") !== null && sp.get("rod") !== "" ? Number(sp.get("rod")) : null,
    vessel: sp.get("vessel") !== null && sp.get("vessel") !== "" ? Number(sp.get("vessel")) : null,
    sea: sp.get("sea") || null,
    monster: sp.get("monster") || null,
    fish: sp.get("fish") || null,
    expr: sp.get("expr") || null,
    island: sp.get("island") || null,
  };
}

// Development-only spawn resolver. Reuses the exact terrain field and island registry;
// never invents an island or writes to a normal save.
export function resolveTerrainLibrarySpawn(islandId, seed = 133742, config = WORLD_CONFIG) {
  if (typeof islandId !== "string" || !islandId || islandId.length > 128) return null;
  const geo = getCachedWorldGeography(seed, undefined, config);
  const island = geo.index.byId.get(islandId);
  if (!island || !island.landable) return null;
  const sample = (p) => sampleTerrainAt(p.x, p.z, seed, geo.index, config);
  const point = (r, a) => ({
    x: wrapCoord(island.x + Math.cos(a) * r),
    z: wrapCoord(island.z + Math.sin(a) * r),
  });
  const isBeach = (p) => {
    const s = sample(p);
    if (s.islandId !== islandId || s.height < 0.05 || s.height > 8.5) return false;
    const h = (x,z) => sample({ x: wrapCoord(x), z: wrapCoord(z) }).height;
    const slope = Math.hypot((h(p.x+2,p.z)-h(p.x-2,p.z))/4,(h(p.x,p.z+2)-h(p.x,p.z-2))/4);
    return slope < 0.78;
  };
  const ld = worldDelta(island, island.landingSpot || island, {}, config);
  const initialAngle = Math.atan2(ld.z, ld.x);
  for (let i = 0; i < 24; i++) {
    const a = initialAngle + i * Math.PI / 12;
    for (let r = island.boundRadius + 60; r >= 0; r -= 12) {
      const p = point(r, a);
      const s = sample(p);
      if (s.height <= 0) continue;
      if (s.islandId !== islandId) break;
      for (let rr = r + 12; rr >= Math.max(0,r-18); rr -= 2) {
        const landing = point(rr, a);
        if (!isBeach(landing)) continue;
        for (const gap of [45,65,90,120]) {
          const spawn = point(rr + gap, a);
          const probes = [[0,0],[9,0],[-9,0],[0,9],[0,-9]];
          if (!probes.every(([dx,dz]) => sample({x:wrapCoord(spawn.x+dx),z:wrapCoord(spawn.z+dz)}).height < -2.5)) continue;
          const d = worldDelta(spawn, landing, {}, config);
          return { island, spawn, landing, heading: Math.atan2(d.x, -d.z) };
        }
      }
      break;
    }
  }
  return null;
}

/**
 * Prepares an isolated, non-persistent showcase state using the official preview builder
 * and applies scene-specific equipment, location, entities, and optional initial panel.
 */
export function applyShowcaseScene(params, { S, worldRuntime, now = Date.now() } = {}) {
  if (!params || !params.sceneId) return { ok: false, reason: "NO_SHOWCASE_PARAMS" };
  const base = createIsolatedFullContentPreviewState({ now });
  base.isShowcaseSession = true;
  base.showcaseSceneId = params.sceneId;

  // Ensure common + rare/crown fish are present to test 3-fish crafting & rare protection
  base.inventory.push({
    speciesId: "moon_tuna",
    name: "月影金枪鱼",
    rarity: "legendary",
    letter: "M",
    sizeCm: 210,
    weightKg: 82,
    value: 900,
    crown: "large",
    previewSeeded: true,
  });

  // Unlock base words + ROD + deep-sea expressions via official helpers
  const ck = ensureCreationKnowledgeState(base);
  grantKnowledge(ck, "FISH", { source: KNOWLEDGE_SOURCE.CATCH, eventId: "sc_fish_init", now });
  grantWorkshopRodKnowledge(base, { eventId: "sc_rod_init", now });
  grantTemporaryBaseWordsFromNpc(base, { now });
  grantTemporaryDeepSeaExpressionsFromNpc(base, { now });
  // Unlock all V2 1000-word vocabulary & animated expressions for Creation Showcase
  for (const wid of getAllV2UnlockableWordIds()) {
    grantKnowledge(ck, wid, { source: KNOWLEDGE_SOURCE.NPC, eventId: `sc_v2_${wid}`, now });
  }
  for (const ex of ALL_EXPRESSIONS) {
    grantKnowledge(ck, ex.id, { source: KNOWLEDGE_SOURCE.NPC, eventId: `sc_ex_${ex.id}`, now });
  }

  // Apply explicit user selector overrides
  if (Number.isInteger(params.rod) && params.rod >= 0) {
    base.gear.equipped.rods = params.rod;
    base.gear.equipped.lines = Math.min(params.rod, (base.gear.owned.lines?.length || 1) - 1);
  }
  if (Number.isInteger(params.vessel) && params.vessel >= 0) {
    base.vessel.stage = params.vessel;
  }

  let startMode = "island"; // "island" | "surf" | "sail"
  let openPanel = null;
  let toast = `🎮 独立体验中心已载入场景：${params.sceneId}（独立临时存档，绝不污染正式存档）`;

  switch (params.sceneId) {
    case "fishing": {
      startMode = "island";
      base.gear.equipped.rods = Number.isInteger(params.rod) ? params.rod : 2;
      base.vessel.stage = Number.isInteger(params.vessel) ? params.vessel : 0;
      toast = "🎣 【钓鱼系统体验】已配齐鱼竿与鱼线！前往前码头按 E 抛竿，感受真实童声 ABC 与统一收线系统！";
      break;
    }
    case "creation": {
      startMode = "island";
      openPanel = "creation";
      // Add abundant A-Z letter fish (26 common fish) so all semantic combinations can be tested under real 3-fish economy
      const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      for (let i = 0; i < letters.length; i++) {
        base.inventory.push({
          speciesId: `sc_letter_${letters[i].toLowerCase()}`,
          name: `字母鱼-${letters[i]}`,
          rarity: "common",
          letter: letters[i],
          sizeCm: 28,
          weightKg: 1.2,
          value: 15,
          previewSeeded: true,
        });
      }
      toast = "🪄 【1000词英语造物体验】已解锁全部 1000 词条并配齐 A–Z 字母鱼 + 1 条稀有皇冠鱼！试试 APPLE、BIG RED APPLE、THREE APPLES、APPLE ON TABLE、CAT UNDER TREE、A RUNNING DOG！";
      break;
    }
    case "surfing": {
      startMode = "surf";
      base.vessel.stage = 0;
      base.vessel.boardingUnlocked = true;
      base.vessel.x = 0;
      base.vessel.z = 58;
      toast = "🏄 【冲浪系统体验】已就位阳光岛南岸冲浪区！直接斜切爬浪、浪峰起跳、挑战红白环与空中 360° 旋转！";
      break;
    }
    case "illumination": {
      startMode = "island";
      openPanel = "illumination";
      if (worldRuntime?.state?.entities?.creations) {
        worldRuntime.state.entities.creations.sc_apple_1 = { id: "sc_apple_1", islandId: "harbor_0", modelId: "apple", semanticId: "apple", canonicalExpression: "APPLE", ownerId: "local_player", creatorId: "local_player", position: { x: 2.5, y: 2.8, z: 14 }, custody: { custodyState: "PLACED" } };
        worldRuntime.state.entities.creations.sc_apple_2 = { id: "sc_apple_2", islandId: "harbor_0", modelId: "apple", semanticId: "apple", canonicalExpression: "APPLE", ownerId: "local_player", creatorId: "local_player", position: { x: 4.0, y: 2.8, z: 14 }, custody: { custodyState: "PLACED" } };
        worldRuntime.state.entities.creations.sc_house_1 = { id: "sc_house_1", islandId: "harbor_0", modelId: "house", semanticId: "house", canonicalExpression: "HOUSE", ownerId: "local_player", creatorId: "local_player", position: { x: -3.5, y: 2.8, z: 14 }, custody: { custodyState: "PLACED" } };
      }
      toast = "✨ 【万物点亮体验】已预置 2 件 APPLE + 1 件 HOUSE 造物，可直接测试同语义免费复习点亮与混鱼一键点亮！";
      break;
    }
    case "terrain_library": {
      const seed = 133742;
      const target = resolveTerrainLibrarySpawn(params.island, seed);
      // A preview state otherwise defaults to legacy mode because it already has a profile.
      base.worldSeed = seed;
      base.worldRuntime = createWorldRuntimeState({ worldId: "terrain_library_preview", worldSeed: seed });
      if (!target) {
        toast = "【地貌素材库】未找到该岛屿的可用登陆海岸。已停留在隔离测试场景；请返回素材库登记失败，不能视为到达目标。";
        break;
      }
      startMode = "sail";
      const zone = getVoyageZoneAt(target.spawn.x, target.spawn.z);
      const stage = Number.isInteger(params.vessel) && params.vessel >= 0 && params.vessel < VESSEL_STAGES.length
        ? params.vessel : (zone.id === "shallow_cove" ? 0 : 3);
      base.vessel.stage = stage;
      base.vessel.hp = VESSEL_STAGES[stage].maxHp;
      base.vessel.boardingUnlocked = true;
      base.vessel.x = target.spawn.x;
      base.vessel.z = target.spawn.z;
      base.vessel.heading = target.heading;
      base.vessel.distance = worldDistance(target.spawn, { x: 0, z: 0 });
      base.vessel.moored = false;
      base.world.current = zone.locId;
      base.world.onIsland = false;
      base.showcaseTerrainTargetId = target.island.islandId;
      registerLighthouse(base, { id: "lh_sc_terrain", x: target.landing.x, z: target.landing.z, radius: 360, active: true });
      toast = "【地貌素材库】已进入现有地貌 " + target.island.islandId + " 的近岸海域。请亲自驾驶、登陆和返回；此入口不代表新预制模型或主题生态已验收。";
      break;
    }
    case "sailing":
    case "torus_world": {
      startMode = "sail";
      const seaCfg = SHOWCASE_SEA_PRESETS[params.sea] || (params.sceneId === "torus_world" ? SHOWCASE_SEA_PRESETS.abyss : SHOWCASE_SEA_PRESETS.coral);
      base.vessel.stage = Number.isInteger(params.vessel) ? params.vessel : 3;
      base.vessel.x = seaCfg.x;
      base.vessel.z = seaCfg.z;
      registerLighthouse(base, { id: "lh_sc_sea", x: seaCfg.x, z: seaCfg.z, radius: 320, active: true });
      toast = `⛵ 【${params.sceneId === "torus_world" ? "60公里循环世界" : "远洋航行"}体验】已驾船抵达 ${seaCfg.name}，按 M 查看海图与灯塔驱雾！`;
      break;
    }
    case "word_island":
    case "building_decor": {
      startMode = "island";
      const apple = buildThemeIslandRecipe("apple");
      for (const p of apple.ingredients) base.inventory.push({ speciesId: p.speciesId, letter: p.letter, reefId: p.source.id, rarity: "common", sizeCm: 30, weightKg: 1, value: 20 });
      const demoIsl = { id: "custom_showcase_apple", name: "苹果主题岛 · apple", word: "apple", x: 180, z: -140, radius: 46, islandOffsetZ: -25, islandR: 13.5, isCustom: true, breakwater: false, stationedCrew: [], vaultMoney: 500 };
      base.customIslands.push(demoIsl);
      ensureIslandFishFarm(base, demoIsl, now);
      ensureIslandEconomyState(base, now);
      toast = "🏝️ 【单词岛建设与建筑体验】已备齐 APPLE (A1P2L1E1) 字母鱼、石料、基岩与示例自建岛，按 M/I/C 即可建岛与装饰！";
      break;
    }
    case "fish_farming": {
      startMode = "island";
      openPanel = "fish_farm";
      seedAndSettlePlayablePond(base, "harbor_0", { seedFishCount: 6, now: now - 12 * 3600 * 1000, advanceCycles: 2 });
      toast = "🐟 【渔业养殖体验】已用隔离时钟预推进 2 个 6 小时养殖周期，前往渔场或日志栏即可收获与投苗！";
      break;
    }
    case "resident_life": {
      startMode = "island";
      if (worldRuntime?.state?.entities?.creations) {
        worldRuntime.state.entities.creations.sc_res_cat = { id: "sc_res_cat", islandId: "harbor_0", modelId: "cat", semanticId: "cat", canonicalExpression: "DANCING CAT", ownerId: "local_player", creatorId: "local_player", position: { x: 1.5, y: 2.8, z: 14.5 }, custody: { custodyState: "PLACED" } };
      }
      toast = "🏘️ 【岛民生态体验】已在广场放置造物，观察 5 名自治岛民散步、垂钓、互动与双语来信！";
      break;
    }
    case "logs_teahouse": {
      startMode = "island";
      openPanel = "teahouse";
      toast = "🍵 【日志与茶馆情报体验】已开启阳光茶馆情报面板（无酒精无赌博），同时可按 B 查看岛民日志栏！";
      break;
    }
    case "random_events": {
      startMode = "island";
      toast = "🎁 【随机奇遇体验】可在阳光岛沙滩寻找漂流瓶与沙滩宝藏，或出海偶遇动态海洋生态事件！";
      break;
    }
    case "sea_monsters": {
      startMode = "sail";
      const targetSpec = SEA_MONSTERS.find((m) => m.id === params.monster) || SEA_MONSTERS[0];
      base.vessel.stage = Number.isInteger(params.vessel) ? params.vessel : 2;
      base.gear.equipped.rods = Number.isInteger(params.rod) ? params.rod : 3;
      if (targetSpec?.position) {
        base.vessel.x = targetSpec.position.x;
        base.vessel.z = targetSpec.position.z + 24;
        registerLighthouse(base, { id: "lh_sc_monster", x: targetSpec.position.x, z: targetSpec.position.z, radius: 220, active: true });
      }
      toast = `🐙 【海怪与和平巨兽体验】已直达【${targetSpec?.name || "海怪"}】领地旁，靠近按 B 用统一收线系统迎战！`;
      break;
    }
    case "guardian_challenge": {
      startMode = "sail";
      const gCfg = Object.values(GUARDIAN_CONFIGS)[0];
      if (gCfg && worldRuntime) {
        startGuardianChallenge(gCfg.id, { getAuthenticatedActor: () => ({ id: "local_player" }) }, worldRuntime, now);
      }
      toast = "🐉 【守岛挑战体验】已激活 3 波恶鱼 + 3 单词权威捕鱼守岛挑战，通关可获岛屿开发权与恶龙线索！";
      break;
    }
    case "dictionary_codex": {
      startMode = "island";
      openPanel = "journal";
      toast = "📖 【英语词典及图鉴体验】已打开 100 鱼种知识图鉴与 5 项权威史诗成就展示！";
      break;
    }
    case "multiplayer": {
      startMode = "island";
      openPanel = "coop";
      toast = "🌐 【多人联机体验】已打开四人共享世界联机大厅（支持本地服务端 4 人同游，绝不污染正式存档）！";
      break;
    }
    case "friend_steal": {
      startMode = "island";
      openPanel = "friend_steal";
      toast = "🎣 【好友偷鱼体验】已打开 G20 语义答题偷鱼面板（授权+答题+最多3鱼+岛主保底>=1）！";
      break;
    }
    case "diving": {
      startMode = "dive";
      base.world.hour = 11.2;
      base.world.weather = "clear";
      base.vessel.stage = 0;
      base.vessel.x = 26;
      base.vessel.z = 22;
      base.vessel.heading = 0;
      base.vessel.distance = Math.round(Math.hypot(26, 22));
      base.world.onIsland = false;
      toast = "🤿 【海水潜水体验】已直达阳光岛珊瑚浅滩水下！按住 Shift/C 下潜，Space 上浮，抬头可看 Snell 折射窗，靠近海底贝壳自动拾取！";
      break;
    }
    default:
      break;
  }

  assignState(base);
  return { ok: true, sceneId: params.sceneId, startMode, openPanel, initialExpr: params.expr || null, toast, state: base };
}


/**
 * Maps real live game phase/state to the current step ID in showcase/systemSpecs.json.
 * Pure read-only derivation — never mutates game state or auto-plays for the user.
 */
export function resolveShowcaseActiveStep(sceneId, snap = {}) {
  const phase = snap.phase || "IDLE";
  const panel = snap.activePanel || "none";
  if (sceneId === "fishing") {
    if (phase === "CHARGING") return "fish_2_charge";
    if (phase === "FLYING" || phase === "WAITING") return "fish_3_wait_abc";
    if (phase === "BITE") return "fish_4_bite";
    if (phase === "REELING") return "fish_5_reel";
    if (phase === "CATCH") return "fish_6_settle";
    return "fish_1_position";
  }
  if (sceneId === "creation") {
    if (panel === "creation") {
      if ((snap.creationDelta || 0) > 0) return "cre_4_commit";
      return "cre_2_compose";
    }
    if ((snap.creationDelta || 0) > 0) return "cre_5_interact";
    return "cre_1_open";
  }
  if (sceneId === "surfing") {
    if (snap.swimming) return "surf_fail_wipeout";
    if (snap.surfAirborne) return "surf_3_air";
    if (snap.isSailing && (snap.speed || 0) > 12) return "surf_2_carve";
    return "surf_1_glide";
  }
  if (sceneId === "illumination") return panel === "illumination" ? "ill_2_choose" : "ill_1_open";
  if (sceneId === "sailing") return snap.onIsland ? "sail_2_dock" : "sail_1_helm";
  if (sceneId === "word_island") {
    if (phase === "MAP") return "wi_1_map";
    if (phase === "BAG") return "wi_3_build";
    if (snap.onIsland) return "wi_4_upgrade";
    return "wi_2_moor";
  }
  if (sceneId === "building_decor") return (panel === "creation" || phase === "BAG") ? "bd_2_build" : "bd_1_island";
  if (sceneId === "fish_farming") return (snap.fishDelta || 0) > 0 ? "ff_2_harvest" : "ff_1_open";
  if (sceneId === "resident_life") return "res_1_observe";
  if (sceneId === "logs_teahouse") return panel === "teahouse" ? "tea_1_open" : "tea_2_sit";
  if (sceneId === "random_events") return snap.isSailing ? "rnd_3_sea" : "rnd_1_scan";
  if (sceneId === "sea_monsters") {
    if (phase === "REELING") return "mon_2_engage";
    if (phase === "CATCH") return "mon_3_victory";
    return "mon_1_approach";
  }
  if (sceneId === "guardian_challenge") {
    if (phase === "REELING" || phase === "CATCH") return "grd_2_fight";
    return "grd_1_active";
  }
  if (sceneId === "torus_world") return phase === "MAP" ? "tor_2_map" : "tor_1_sail";
  if (sceneId === "dictionary_codex") return phase === "JOURNAL" ? "cod_1_open" : "cod_2_vocab";
  if (sceneId === "multiplayer") return panel === "coop" ? "mp_1_lobby" : "mp_3_fallback";
  if (sceneId === "friend_steal") return panel === "friend_steal" ? "st_2_quiz" : "st_1_open";
  if (sceneId === "full_game") return phase === "MENU" ? "fg_1_menu" : "fg_2_play";
  return null;
}

/**
 * Installs a lightweight read-only postMessage telemetry bridge for the parent Showcase Manual.
 * Only runs inside an iframe when running a showcase session; zero WeChat/formal-game overhead.
 */
export function installShowcaseTelemetryBridge(sceneId, getSnapshot) {
  if (typeof window === "undefined" || !window.parent || window.parent === window) {
    return { pushEvent() {}, stop() {} };
  }
  let baseline = null;
  let lastEvent = null;

  function emit() {
    try {
      const raw = getSnapshot();
      if (!raw) return;
      if (!baseline) {
        baseline = {
          fishCount: raw.fishCount || 0,
          money: raw.money || 0,
          wood: raw.wood || 0,
          stone: raw.stone || 0,
          knowledgeCount: raw.knowledgeCount || 0,
          creationCount: raw.creationCount || 0,
        };
      }
      const enriched = {
        ...raw,
        fishDelta: (raw.fishCount || 0) - baseline.fishCount,
        moneyDelta: (raw.money || 0) - baseline.money,
        woodDelta: (raw.wood || 0) - baseline.wood,
        stoneDelta: (raw.stone || 0) - baseline.stone,
        knowledgeDelta: (raw.knowledgeCount || 0) - baseline.knowledgeCount,
        creationDelta: (raw.creationCount || 0) - baseline.creationCount,
      };
      const activeStepId = resolveShowcaseActiveStep(sceneId, enriched);
      window.parent.postMessage({
        type: "ENGFISH_SHOWCASE_TELEMETRY",
        sceneId,
        activeStepId,
        snapshot: enriched,
        lastEvent,
        ts: Date.now(),
      }, "*");
    } catch {}
  }

  const timer = setInterval(emit, 250);
  emit();

  return {
    pushEvent(kind, text) {
      if (!text) return;
      lastEvent = { kind: kind || "info", text: String(text), ts: Date.now() };
      emit();
    },
    stop() {
      clearInterval(timer);
    },
  };
}
