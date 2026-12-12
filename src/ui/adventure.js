import * as THREE from "three";
import { S, events } from "../state/gameState.js";
import { saveGame } from "../state/saveLoad.js";
import { CAT_GROW_MS, CONSTRUCTION_SITES, SUNLIGHT_PORT, adventureObjective, contractProgress, reefById } from "../data/adventure.js";
import { needsCatIngredient } from "../data/islandRecipes.js";
import { ISLAND_QUEST_GOAL, ISLAND_QUEST_STONE, starterFishCount } from "../data/reefFishing.js";
import { getDockPoint } from "../data/vesselData.js";
import { audio } from "../audio/audioManager.js";
import { FISH_BY_ID } from "../data/fishData.js";
import { SEA_MONSTERS, isMonsterTerritoryCleared } from "../data/seaMonsters.js";
import { ensureChartState, isChartRevealed } from "../systems/chartFog.js";
import { mountJokeTheater } from "./jokeTheater.js";
import { CENTRAL_CONTINENT_DEV_FOCUS } from "../world/sunlightTerrainV2.js";

const $ = id => document.getElementById(id);
const distance = (from, to) => Math.hypot(from.x - to.x, from.z - to.z);

export function questText() {
  if (S.islandQuest.stage === "collect") return "岛主委托 · 教学礁 a 属性鱼 " + starterFishCount(S.reefLetterFish) + " / " + ISLAND_QUEST_GOAL;
  if (S.islandQuest.stage === "return") return "岛主委托 · 回阳光岛交鱼";
  const cat = S.adventure.cat;
  if (!cat.islandId) {
    const missing = needsCatIngredient(S);
    return missing ? "猫岛 · 到" + missing.source.name + "钓 " + missing.letter.toUpperCase() + " " + FISH_BY_ID[missing.speciesId].name
      : "猫岛 · 石料 " + Math.min(S.materials.stone, ISLAND_QUEST_STONE) + " / " + ISLAND_QUEST_STONE + "，在筑岛礁打开背包建岛";
  }
  if (!cat.total) return "猫岛 · 靠岸收取第一批 cat 鱼";
  if (cat.stock && !cat.tavern) return "猫岛 · 带 1 条 cat 鱼去阳光岛酒馆";
  const site = CONSTRUCTION_SITES.find(site => S.adventure.jobs[site.id]?.active != null);
  if (!site) return "";
  const job = site.jobs[S.adventure.jobs[site.id].active];
  return site.name + " · " + jobLabel(job) + " " + Math.min(job.amount, contractProgress(S, site)) + " / " + job.amount;
}

function jobLabel(job) {
  return (job.kind === "fish" ? "钓" + FISH_BY_ID[job.speciesId].name : "采石") + " · " + reefById(job.reefId).name;
}

export function recordContractMine(reefId, amount) {
  for (const site of CONSTRUCTION_SITES) {
    const progress = S.adventure.jobs[site.id];
    const job = site.jobs[progress?.active];
    if (job?.kind === "stone" && job.reefId === reefId) progress.count += amount;
  }
}

export function tagContractCatch(fish) {
  const site = CONSTRUCTION_SITES.find(site => {
    const job = site.jobs[S.adventure.jobs[site.id]?.active];
    return job?.speciesId === fish.speciesId && job?.reefId === fish.reefCatch?.reefId;
  });
  if (site) fish.contractSite = site.id;
}

export class AdventureUI {
  constructor(getContext, onOpen) {
    this.getContext = getContext;
    this.onOpen = onOpen;
    this.waypoint = null;
    this.dialog = $("adventure-dialog");
    this.body = $("adventure-body");
    this.action = $("adventure-open");
    this.course = $("course-hud");
    this.arrow = $("course-arrow");
    this.label = $("course-label");
    this.action.addEventListener("click", () => this.show());
    this.dialog.addEventListener("close", () => audio.stopSpeech());
    this.tavernPos = new THREE.Vector3();
  }

  get open() { return this.dialog.open; }

  target() { return this.waypoint ?? adventureObjective(S); }

  landmarks() {
    const catIsland = S.customIslands.find(island => island.id === S.adventure.cat.islandId);
    return [
      SUNLIGHT_PORT,
      ...CONSTRUCTION_SITES.map(site => ({ ...site, kind: "construction" })),
      ...(catIsland ? [{ ...getDockPoint(catIsland), id: catIsland.id, name: catIsland.name, kind: "port" }] : []),
    ];
  }

  available() {
    const { ready, onIsland, island, position, tavern, moored } = this.getContext();
    if (!ready) return null;
    if (onIsland && island?.id === "harbor_0" && tavern) {
      tavern.updateMatrixWorld?.(true);
      const localPos = tavern.worldToLocal(this.tavernPos.set(position.x, position.y ?? 2.8, position.z));
      const insideTavern = Math.abs(localPos.x) <= 5.0 && Math.abs(localPos.z) <= 4.0;
      const doorwayDist = Math.hypot(localPos.x, localPos.z - 4.2);
      if (insideTavern || doorwayDist <= 3.2) return { type: "tavern" };
    }
    const catIsland = S.customIslands.find(i => i.id === S.adventure.cat.islandId);
    if (catIsland && ((onIsland && island?.id === catIsland.id)
      || (moored && distance(position, getDockPoint(catIsland)) < 24))) return { type: "harvest" };
    if (!onIsland) {
      const site = CONSTRUCTION_SITES.find(site => distance(position, site) <= 26);
      if (site) return { type: "contract", site };
    }
    return null;
  }

  update(position, cameraYaw, enabled) {
    if (CENTRAL_CONTINENT_DEV_FOCUS) {
      this.course.classList.add("hidden");
      this.action.classList.add("hidden");
      return;
    }
    const target = enabled ? this.target() : null;
    this.course.classList.toggle("hidden", !target);
    if (target) {
      const dx = target.x - position.x;
      const dz = target.z - position.z;
      const d = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, -dz) - cameraYaw;
      this.arrow.style.transform = "rotate(" + Math.round(angle * 180 / Math.PI) + "deg)";
      const near = target.kind === "construction" ? "可与船长交谈" : target.kind === "port" ? "已到码头附近"
        : S.vessel.moored ? "已拴船" : "可拴船";
      const cue = d <= (target.kind === "construction" ? 26 : target.kind === "port" ? 20 : 18.5) ? " · " + near : "";
      const text = target.name + " · " + Math.round(d) + " 米" + cue;
      if (this.label.textContent !== text) this.label.textContent = text;
    }
    const activity = enabled ? this.available() : null;
    this.action.classList.toggle("hidden", !activity);
    if (activity) {
      const text = activity.type === "contract" ? "找施工船长 (B)" : activity.type === "tavern" ? "进入阳光岛茶馆 (B)" : "收取 cat 鱼 (B)";
      if (this.action.textContent !== text) this.action.textContent = text;
    }
  }

  show() {
    const activity = this.available();
    if (!activity) return false;
    this.onOpen();
    if (document.pointerLockElement) document.exitPointerLock?.();
    if (activity.type === "tavern") audio.playNpcVoice("tavern", 0);
    else if (activity.type === "contract") audio.playNpcVoice("captain", 1);
    else audio.playNpcVoice("angler", 2);
    if (!this.open) this.dialog.showModal();
    this.render(activity);
    return true;
  }

  addText(text) {
    const p = document.createElement("p");
    p.textContent = text;
    this.body.append(p);
  }

  addButton(label, action, disabled = false, variant = "btn-primary") {
    const button = document.createElement("button");
    button.className = "btn " + variant;
    button.textContent = label;
    button.disabled = disabled;
    button.addEventListener("click", action);
    this.body.append(button);
    return button;
  }

  reward(amount) {
    S.profile.money += amount;
    S.stats.earned += amount;
    events.emit("money", { money: S.profile.money, delta: amount });
    audio.play("buy");
  }

  render(activity) {
    this.body.replaceChildren();
    this.dialog.classList.toggle("tavern-theme", activity.type === "tavern");
    if (activity.type === "contract") {
      this.renderContract(activity);
      return;
    }
    const cat = S.adventure.cat;
    $("adventure-title").textContent = activity.type === "tavern" ? "✦ 阳光岛渔人茶馆 ✦" : "猫岛养鱼场";
    if (activity.type === "harvest") {
      const harvest = () => 3 * (Math.floor((Date.now() - cat.nextAt) / CAT_GROW_MS) + 1);
      this.addText(cat.nextAt <= Date.now() ? "待收 " + Math.min(12, harvest()) + " 条 cat 鱼。"
        : "约 " + Math.ceil((cat.nextAt - Date.now()) / 1000) + " 秒后可收下一批。");
      this.addText("鱼苗每 4 分钟成熟一批，最多积攒 12 条。现有 cat 鱼 " + cat.stock + " 条。");
      this.addButton("收获 cat 鱼", () => {
        if (this.available()?.type !== "harvest" || cat.nextAt > Date.now()) return;
        const count = Math.min(12, harvest());
        cat.stock += count;
        cat.total += count;
        cat.nextAt = Date.now() + CAT_GROW_MS;
        this.waypoint = null;
        saveGame();
        audio.play("catch");
        this.render(activity);
      }, cat.nextAt > Date.now());
      return;
    }

    this.renderTavern(activity, cat);
  }

  renderTavern(activity, cat) {
    const speaker = document.createElement("div");
    speaker.className = "fantasy-speaker";
    speaker.innerHTML = `
      <div class="fantasy-medallion" aria-hidden="true">🏮</div>
      <div class="fantasy-speaker-meta">
        <div class="fantasy-speaker-name">阳光茶馆掌柜 <span class="fantasy-rank-tag">海港故事家</span></div>
        <div class="fantasy-speaker-sub">风暖灯明 · 全年龄海洋英语笑话与冒险情报驿站</div>
      </div>
    `;
    this.body.append(speaker);

    const card = document.createElement("div");
    card.className = "fantasy-dialogue-box";

    if (cat.tavern) {
      card.innerHTML = `
        <p class="fantasy-quote">“我问猫今天出海捉什么，它说：<b>Catfish</b>！原来 <b>cat + fish</b> 就是<b>「鲶鱼」</b>。猫听完还是把鱼端走了！”</p>
        <div class="fantasy-word-badge">
          <span class="fantasy-word-chip">CAT + FISH</span>
          <span>Catfish ＝ 鲶鱼（因为嘴边长着像小猫一样的胡须！）</span>
        </div>
        <p class="fantasy-hint">⚓ <b>最新海港线索</b>：拓浪号最近在贝壳礁附近打地基，船长正在找热心小船长帮忙。</p>
      `;
    } else {
      card.innerHTML = `
        <p class="fantasy-quote">“欢迎来到阳光岛渔人茶馆！带我一条猫岛产的 <b>cat 鱼</b>，我就送你 100 金币和施工船线索；现在也可以直接挑战下面的 100 条原创英语笑话哦！”</p>
        <div class="fantasy-word-badge">
          <span class="fantasy-word-chip">当前库存</span>
          <span>猫岛 cat 鱼：<b>${cat.stock}</b> / 1 条</span>
        </div>
      `;
    }
    this.body.append(card);

    const actions = document.createElement("div");
    actions.className = "fantasy-actions";
    actions.style.marginBottom = "12px";
    this.body.append(actions);

    const addFantasyBtn = (label, onClick, disabled = false, primary = true) => {
      const btn = document.createElement("button");
      btn.className = primary ? "btn fantasy-btn-gold" : "btn fantasy-btn-ghost";
      btn.textContent = label;
      btn.disabled = disabled;
      btn.addEventListener("click", onClick);
      actions.append(btn);
    };

    if (cat.tavern) {
      const lead = CONSTRUCTION_SITES[0];
      addFantasyBtn("✦ 追踪拓浪号", () => {
        audio.playNpcVoice("tavern", 1);
        this.waypoint = { ...lead, kind: "construction" };
        this.dialog.close();
      }, false, true);
    } else {
      addFantasyBtn("✦ 交付 1 条 cat 鱼", () => {
        if (this.available()?.type !== "tavern" || cat.tavern || cat.stock < 1) return;
        cat.stock -= 1;
        cat.tavern = true;
        this.reward(100);
        audio.playNpcVoice("tavern", 2);
        saveGame();
        this.render(activity);
      }, cat.stock < 1, true);
    }

    // Mount the full shared 100-joke English Learning Theater inside the Tavern!
    mountJokeTheater(this.body, {
      defaultCategory: "all",
      showFilters: true,
      title: "✦ 茶馆英语笑话屋（100 条原创题库）",
    });
    const lighthouses = ensureChartState(S);
    this.addText("🐉 深海海怪悬赏任务（仅深海海域出没，完成英语连续拼写挑战可获基岩与金币）：");
    for (const mon of SEA_MONSTERS) {
      const cleared = isMonsterTerritoryCleared(S, mon.id);
      const revealed = isChartRevealed(mon.position.x, mon.position.z, lighthouses);
      const dist = Math.round(Math.hypot(mon.position.x - (S.vessel?.x || 0), mon.position.z - (S.vessel?.z || 0)));
      const label = cleared
        ? `✅ ${mon.icon} ${mon.name}（${mon.word} · 已征服）`
        : revealed
          ? `🎯 追踪 ${mon.icon} ${mon.name}（${mon.word.length} 字母 · 距 ${dist}m）`
          : `🌑 ${mon.icon} ${mon.name}（深海迷雾海域 · 需点亮灯塔探索）`;
      this.addButton(label, () => {
        if (!revealed && !cleared) {
          this.addText(`提示：${mon.name}栖息在深海迷雾区，需向北出海并点亮对应海域灯塔后才能在海图定位。`);
          return;
        }
        this.waypoint = { id: mon.id, name: `${mon.icon} ${mon.name}`, x: mon.position.x, z: mon.position.z, kind: "monster" };
        this.dialog.close();
      });
    }
  }

  renderContract(activity) {
    const { site } = activity;
    $("adventure-title").textContent = site.name;
    const progress = S.adventure.jobs[site.id];
    if (progress?.active != null) {
      const job = site.jobs[progress.active];
      const count = contractProgress(S, site);
      this.addText("船长：" + jobLabel(job) + "。已经收集 " + Math.min(count, job.amount) + " / " + job.amount + "，交付可领 " + job.reward + " 金币。");
      this.addButton("设为航点", () => {
        this.waypoint = count >= job.amount ? { ...site, kind: "construction" } : reefById(job.reefId);
        this.dialog.close();
      });
      this.addButton("交付委托", () => this.submit(site), count < job.amount);
      return;
    }
    const done = progress?.done ?? [];
    this.addText(done.length === site.jobs.length
      ? "船长：渔获已经分给工人，石料也垫进了地基。多谢！"
      : "船长：我们正在海上打地基。帮我们找些补给，交货就付金币。");
    site.jobs.forEach((job, index) => {
      if (done.includes(index)) return;
      this.addButton(jobLabel(job) + " ×" + job.amount + " · " + job.reward + " 金币", () => {
        if (this.available()?.site?.id !== site.id || S.adventure.jobs[site.id]?.active != null) return;
        const count = job.kind === "stone" ? (S.reefStoneMined[job.reefId] ?? 0) : 0;
        S.adventure.jobs[site.id] = { active: index, count, done };
        this.waypoint = reefById(job.reefId);
        audio.playNpcVoice("captain", index + 1);
        saveGame();
        this.render(activity);
      });
    });
  }

  submit(site) {
    const activity = this.available();
    if (activity?.site?.id !== site.id) return;
    const progress = S.adventure.jobs[site.id];
    const job = site.jobs[progress?.active];
    if (!job || contractProgress(S, site) < job.amount) return;
    if (job.kind === "stone") {
      S.materials.stone -= job.amount;
      events.emit("materials");
    } else {
      let remaining = job.amount;
      S.inventory = S.inventory.filter(fish => {
        if (fish.contractSite !== site.id) return true;
        if (remaining > 0) {
          remaining--;
          return false;
        }
        delete fish.contractSite;
        return true;
      });
      events.emit("inventory");
    }
    progress.done.push(progress.active);
    progress.active = null;
    progress.count = 0;
    this.waypoint = null;
    this.reward(job.reward);
    audio.playNpcVoice("captain", 3);
    saveGame();
    this.render(activity);
  }
}
