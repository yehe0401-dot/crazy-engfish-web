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
  };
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
      toast = "🪄 【英语造物体验】已备齐 15 条普通鱼 + 1 条稀有皇冠鱼与全部词条！试试 FISH + ROD、APPLE ON TABLE 或 A DANCING CAT！";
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
    default:
      break;
  }

  assignState(base);
  return { ok: true, sceneId: params.sceneId, startMode, openPanel, toast, state: base };
}
