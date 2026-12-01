import { S, events } from "../state/gameState.js";
import { saveGame } from "../state/saveLoad.js";
import { FISH_BY_ID } from "../data/fishData.js";
import { rollFish } from "../fish/spawning.js";
import { getBagCapacity } from "../economy/economy.js";
import { recordDuel, recordFishingReport } from "../ui/harborBoard.js";
import { audio } from "../audio/audioManager.js";

const LIMIT = 3;
const NPC_FAIL_CHANCE = 0.28;
const NPC_FAIL_LINES = [
  "哎呀，鱼钩一滑，大鱼跑掉啦！",
  "空竿了！刚才那口明明咬得挺凶的！",
  "呜哇，线松了一下，鱼溜回海里了！",
  "差一点点就拉上来了，再来一竿！",
];
const $ = id => document.getElementById(id);

function entry(fish) {
  const { speciesId, sizeCm, weightKg, value, letter, origin } = fish;
  return { speciesId, sizeCm, weightKg, value, letter, origin };
}

function fishLabel(fish) {
  if (!fish) return "尚未钓到";
  return (FISH_BY_ID[fish.speciesId]?.name ?? "海鱼") + " · " + fish.weightKg.toFixed(2) + " kg";
}

export class FishingDuel {
  constructor(getContext, onOpen) {
    this.getContext = getContext;
    this.onOpen = onOpen;
    this.dialog = $("duel-dialog");
    this.action = $("duel-open");
    this.status = $("duel-status");
    this.body = $("duel-body");
    this.caption = $("duel-caption");
    this.clock = 0;
    this.captionTime = 0;
    this.finishTime = 0;
    this.cycle = 7.5;
    this.lastNpcFish = null;
    this.npcState = "idle";
    this.npcStateT = 0;
    this.npcStateDur = 1;
    this.npcCastDist = 11.5;
    this.action.addEventListener("click", () => this.show());
  }

  get open() { return this.dialog.open; }

  get stageRound() { return S.fishingDuel.active ?? (this.finishTime > 0 ? S.fishingDuel.result : null); }

  say(text, seconds = 2.6) {
    this.caption.textContent = text;
    this.captionTime = seconds;
  }

  setNpcState(state, duration) {
    this.npcState = state;
    this.npcStateT = 0;
    this.npcStateDur = Math.max(0.2, duration);
  }

  getSnapshot() {
    const context = this.getContext();
    const { active, result, pending } = S.fishingDuel;
    const here = context.island && (active?.islandId === context.island.id || result?.islandId === context.island.id);
    return { ...context, available: Boolean(context.ready && (context.npc || here || (context.island && pending.length))) };
  }

  update() {
    const context = this.getSnapshot();
    this.action.classList.toggle("hidden", !context.available);
    const round = S.fishingDuel.active;
    const here = round?.islandId === context.island?.id && Boolean(round);
    const actionText = here ? "本场 PK (P)" : "钓鱼 PK (P)";
    if (this.action.textContent !== actionText) this.action.textContent = actionText;
    this.status.classList.toggle("hidden", !here);
    const failNote = here && (round.npcFails ?? 0) > 0 ? "（脱钩 " + round.npcFails + "）" : "";
    const lim = round?.limit || LIMIT;
    const text = here ? "你 " + round.count + "/" + lim + " · " + fishLabel(round.best) +
      "　｜　" + round.opponent + " " + (round.npcCount ?? 0) + "/" + lim + failNote + " · " + fishLabel(round.npcBest) : "";
    if (this.status.textContent !== text) this.status.textContent = text;
  }

  retain(fish) {
    if (S.inventory.length < getBagCapacity()) S.inventory.push(fish);
    else S.fishingDuel.pending.push(fish);
  }

  record(fish, island) {
    const round = S.fishingDuel.active;
    const lim = round?.limit || LIMIT;
    if (!round || island?.id !== round.islandId || round.count >= lim) return { hold: false, result: null };
    const hold = !round.best || fish.weightKg > round.best.weightKg;
    if (hold) {
      if (round.best) this.retain(round.best);
      round.best = entry(fish);
      if (round.best.weightKg > (round.npcBest?.weightKg ?? 0)) {
        this.say(round.opponent + "：这条够分量。秤先别收，我还能追！");
      }
    }
    round.count++;
    return { hold, result: this.settle(round) };
  }

  tick(dt, island, env, origin, enabled, showingCatch = false) {
    if (enabled && !showingCatch) {
      this.finishTime = Math.max(0, this.finishTime - dt);
      this.captionTime = Math.max(0, this.captionTime - dt);
    }
    this.caption.classList.toggle("hidden", this.captionTime === 0 || this.stageRound?.islandId !== island?.id);
    const round = S.fishingDuel.active;
    if (!round || round.islandId !== island?.id || !enabled) return;
    if (this.running !== round) {
      this.running = round;
      this.clock = 0;
      this.lastNpcFish = null;
      round.npcCount ??= round.count;
      round.npcFails ??= 0;
      this.npcCastDist = 10 + Math.random() * 4;
      const lim = round.limit || LIMIT;
      this.setNpcState(round.npcCount >= lim ? "done" : "charge", 0.72);
    }
    if (round.npcCount >= (round.limit || LIMIT)) {
      if (this.npcState === "catch") {
        this.npcStateT += dt;
        if (this.npcStateT >= this.npcStateDur) this.setNpcState("done", 1);
      } else if (this.npcState !== "done") {
        this.setNpcState("done", 1);
      }
      return;
    }

    this.npcStateT += dt;
    this.clock += dt;
    if (this.npcStateT < this.npcStateDur) return;

    switch (this.npcState) {
      case "charge":
        this.npcCastDist = 9.5 + Math.random() * 4.5;
        this.setNpcState("cast", 0.65);
        break;
      case "cast":
        this.setNpcState("wait", 2.2 + Math.random() * 2.1);
        break;
      case "wait":
        this.setNpcState("bite", 0.7 + Math.random() * 0.35);
        break;
      case "bite":
        this.setNpcState("reel", 1.45 + Math.random() * 0.9);
        break;
      case "reel": {
        this.clock = 0;
        if (Math.random() < NPC_FAIL_CHANCE) {
          this.lastNpcFish = null;
          round.npcFails = (round.npcFails ?? 0) + 1;
          this.setNpcState("fail", 1.35);
          audio.play("npcFail");
          const line = NPC_FAIL_LINES[Math.floor(Math.random() * NPC_FAIL_LINES.length)];
          this.say(round.opponent + "：" + line, 2.2);
          saveGame();
          break;
        }
        const npcFish = rollFish({ ...env, zone: "shallow", letterIndex: Math.floor(Math.random() * 26) });
        npcFish.origin = origin;
        this.lastNpcFish = npcFish;
        round.npcCount++;
        this.setNpcState("catch", 1.35);
        if (!round.npcBest || npcFish.weightKg > round.npcBest.weightKg) {
          round.npcBest = entry(npcFish);
          if (round.npcBest.weightKg > (round.best?.weightKg ?? 0)) {
            this.say(round.opponent + "：看清楚了，这条 " + npcFish.weightKg.toFixed(2) + " 公斤。你那秤还没开张吧？");
          }
        }
        recordFishingReport(origin, npcFish, round.opponent);
        this.settle(round);
        saveGame();
        break;
      }
      case "catch":
      case "fail":
      default:
        this.setNpcState("charge", 0.72);
        break;
    }
  }

  settle(round) {
    const lim = round.limit || LIMIT;
    if (round.count < lim || round.npcCount < lim || !round.npcBest) return null;
    const verdict = Math.sign(round.best.weightKg - round.npcBest.weightKg);
    if (round.isTutorial) {
      // Tutorial 5-fish duel protects player's fish & tags won fish as tavernTrophy (unsellable)
      this.retain(round.best);
      if (verdict > 0) {
        this.retain({ ...round.npcBest, tavernTrophy: true });
        if (S.openingQuest) S.openingQuest.tavernWon = true;
      } else if (verdict < 0 && S.openingQuest) {
        S.openingQuest.tutorialDuelLosses = (S.openingQuest.tutorialDuelLosses || 0) + 1;
      }
    } else {
      if (verdict >= 0) this.retain(round.best);
      if (verdict > 0) this.retain(round.npcBest);
    }
    S.fishingDuel.result = { ...round, verdict };
    S.fishingDuel.active = null;
    recordDuel(S.fishingDuel.result);
    this.finishTime = 3.4;
    this.say(verdict > 0 ? "你获胜！" + round.opponent + "把最重的鱼交给你（已标为酒馆战利品，不会被误卖）。"
      : verdict < 0 ? (round.isTutorial ? round.opponent + "略胜一筹！教学赛不扣鱼，可立刻重赛！" : round.opponent + "获胜，带走你最重的鱼。")
      : "同重平局，双方各自留鱼。", 3.4);
    events.emit("inventory");
    return S.fishingDuel.result;
  }

  show() {
    const snap = this.getSnapshot();
    if (!snap.available) return false;
    this.onOpen();
    if (document.pointerLockElement) document.exitPointerLock?.();
    const skin = snap.npc?.recruit?.skinIdx ?? S.fishingDuel.active?.opponentSkin ?? 0;
    audio.playNpcVoice("angler", skin);
    if (!this.open) this.dialog.showModal();
    this.render();
    return true;
  }

  render() {
    this.body.replaceChildren();
    const { active, result, pending } = S.fishingDuel;
    const context = this.getSnapshot();
    const text = value => {
      const p = document.createElement("p");
      p.textContent = value;
      this.body.append(p);
    };
    const button = (label, action, disabled = false) => {
      const control = document.createElement("button");
      control.className = "btn btn-primary";
      control.textContent = label;
      control.disabled = disabled;
      control.addEventListener("click", action);
      this.body.append(control);
    };
    if (active) {
      const activeLim = active.limit || LIMIT;
      text("对手：" + active.opponent + " · 你 " + active.count + "/" + activeLim + " · 对手 " + (active.npcCount ?? active.count) + "/" + activeLim +
        ((active.npcFails ?? 0) > 0 ? "（对手已脱钩 " + active.npcFails + " 次）" : ""));
      text("你最重：" + fishLabel(active.best));
      text("对手最重：" + fishLabel(active.npcBest));
      if (active.islandId !== context.island?.id) text("回到" + active.islandName + "继续比赛。");
      else text("第一人称钓鱼视角同台竞技，双方各 " + activeLim + " 次机会，只比最重一条，谁重谁赢！");
      button("结束本场挑战", () => {
        if (active.best) this.retain(active.best);
        S.fishingDuel.active = null;
        events.emit("inventory");
        saveGame();
        this.dialog.close();
      });
    } else {
      if (result) {
        text(result.verdict > 0 ? "你赢了，获得对手最重的鱼。" : result.verdict < 0
          ? "你输了，最重的鱼交给了对手。" : "同重平局，双方各自留鱼。");
        text("你最重：" + fishLabel(result.best));
        text(result.opponent + "：" + fishLabel(result.npcBest));
      }
      if (context.npc && context.island) {
        text("双方各 " + LIMIT + " 次机会，谁钓到最重的鱼谁赢！输家把自己的最重鱼交给赢家。");
        button("挑战 " + context.npc.recruit.name, () => {
          const now = this.getSnapshot();
          if (!now.npc?.recruit || !now.island || S.fishingDuel.active) return;
          audio.playNpcVoice("angler", now.npc.recruit.skinIdx ?? 0);
          S.fishingDuel.active = {
            opponent: now.npc.recruit.name, islandId: now.island.id, islandName: now.island.name,
            count: 0, npcCount: 0, npcFails: 0, opponentSkin: now.npc.recruit.skinIdx ?? 0, best: null, npcBest: null,
          };
          S.fishingDuel.result = null;
          saveGame();
          this.dialog.close();
        });
      }
    }
    if (pending.length) {
      const count = Math.min(getBagCapacity() - S.inventory.length, pending.length);
      text("鱼篓装不下时，比赛渔获会寄存。当前寄存 " + pending.length + " 条。");
      button("领回寄存鱼", () => {
        S.inventory.push(...pending.splice(0, Math.max(0, getBagCapacity() - S.inventory.length)));
        events.emit("inventory");
        saveGame();
        this.render();
      }, count <= 0);
    }
  }
}
