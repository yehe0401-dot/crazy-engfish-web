import { S } from "../state/gameState.js";
import { FISH_BY_ID } from "../data/fishData.js";
import { coordinateLabel } from "../data/islandRecipes.js";
import { FIXED_REEFS, reefProfile } from "../data/reefFishing.js";

function point(place) {
  return { id: place.id, name: place.name, x: place.x, z: place.z, kind: place.kind };
}

export function recordFishingReport(place, fish, fisher, personal = false) {
  if (!place || !FISH_BY_ID[fish.speciesId]) return;
  const key = place.id + ":" + fish.speciesId;
  const old = S.harborRecords.sightings[key];
  if (!old || fish.weightKg >= old.weight) {
    S.harborRecords.sightings[key] = {
      place: point(place), speciesId: fish.speciesId, weight: fish.weightKg, fisher, at: Date.now(),
    };
  }
  if (personal) {
    const personalBest = S.harborRecords.personal[key];
    if (!personalBest || fish.weightKg >= personalBest.weight) {
      S.harborRecords.personal[key] = {
        place: point(place), speciesId: fish.speciesId, weight: fish.weightKg, fisher, at: Date.now(),
      };
    }
  }
}

export function recordDuel(round) {
  const playerBest = round.best.weightKg;
  const npcBest = round.npcBest.weightKg;
  const biggest = playerBest >= npcBest ? round.best : round.npcBest;
  const matches = S.harborRecords.matches[round.islandId] ??= [];
  matches.push({
    opponent: round.opponent, verdict: round.verdict, playerBest, npcBest,
    winningFish: biggest.speciesId, source: biggest.origin ?? null,
    transfer: round.verdict === 0 ? "" : round.verdict > 0 ? round.npcBest.speciesId : round.best.speciesId,
    at: Date.now(),
  });
}

export class HarborBoard {
  constructor(track) {
    this.track = track;
    this.dialog = document.getElementById("harbor-board");
    this.list = document.getElementById("harbor-records");
    this.tabs = [...this.dialog.querySelectorAll("[data-board-tab]")];
    this.tabs.forEach(tab => tab.addEventListener("click", () => {
      this.tab = tab.dataset.boardTab;
      this.render();
    }));
  }

  get open() { return this.dialog.open; }

  show(island) {
    this.island = island;
    this.tab = "matches";
    this.dialog.showModal();
    this.render();
  }

  row(text, place) {
    const row = document.createElement("article");
    row.className = "board-row";
    const p = document.createElement("p");
    p.textContent = text;
    row.append(p);
    if (place) {
      const btn = document.createElement("button");
      btn.className = "btn btn-sm";
      btn.textContent = place.name + " · " + coordinateLabel(place);
      btn.addEventListener("click", () => {
        this.track(place);
        this.dialog.close();
      });
      row.append(btn);
    }
    this.list.append(row);
  }

  render() {
    document.getElementById("harbor-board-title").textContent = this.island.name + " · 公告板";
    this.tabs.forEach(tab => tab.setAttribute("aria-pressed", String(tab.dataset.boardTab === this.tab)));
    this.list.replaceChildren();
    if (this.tab !== "matches") {
      const personal = this.tab === "personal";
      const records = Object.entries(personal ? S.harborRecords.personal : S.harborRecords.sightings);
      records.sort(([, a], [, b]) => b.at - a.at);
      this.row(personal ? "这里记录只有你亲自钓到的鱼和产地。"
        : "船员和钓友留下的产地线索。去当地亲自钓到，才会点亮你的产地记录。");
      for (const [key, entry] of records) {
        const name = FISH_BY_ID[entry.speciesId].name;
        const seen = Boolean(S.harborRecords.personal[key]);
        this.row(entry.fisher + " · " + name + " · " + entry.weight.toFixed(2) + " kg" +
          (personal ? "" : seen ? " · 你已在此钓到" : " · 待亲自捕获"), entry.place);
      }
      if (!records.length) this.row("还没有渔场记录。");
      return;
    }
    const matches = S.harborRecords.matches[this.island.id] ?? [];
    if (!matches.length) {
      this.row("还没有打完的比赛。去码头找位钓友挑战。");
      return;
    }
    const record = [...matches].sort((a,b)=>Math.max(b.playerBest,b.npcBest) - Math.max(a.playerBest,a.npcBest))[0];
    const wins = new Map();
    for (const match of matches) {
      if (!match.verdict) continue;
      const winner = match.verdict > 0 ? "你" : match.opponent;
      wins.set(winner, (wins.get(winner) ?? 0) + 1);
    }
    const ranks = [...wins].sort((a,b)=>b[1]-a[1]);
    this.row("本岛最重 · " + (record.playerBest >= record.npcBest ? "你" : record.opponent)
      + " · " + FISH_BY_ID[record.winningFish].name + " · " + Math.max(record.playerBest, record.npcBest).toFixed(2) + " kg",
      record.source);
    const knownPlaces = Object.values(S.harborRecords.sightings).filter(entry =>
      entry.speciesId === record.winningFish && entry.place.id !== record.source?.id && entry.place.kind !== "port");
    const nearest = [...knownPlaces.map(entry => entry.place), ...FIXED_REEFS.map(reefProfile).filter(reef =>
      reef.fishTable.some(([id]) => id === record.winningFish))].sort((a, b) =>
      Math.hypot(a.x - this.island.x, a.z - this.island.z) - Math.hypot(b.x - this.island.x, b.z - this.island.z))[0];
    if (nearest) this.row("想挑战这个纪录？这里也能钓到" + FISH_BY_ID[record.winningFish].name + "。", nearest);
    if (ranks.length) this.row("胜场榜 · " + ranks.slice(0, 5).map(([name, count])=>name + " " + count + " 胜").join(" / "));
    for (const match of [...matches].reverse()) {
      const verdict = match.verdict > 0 ? "你获胜" : match.verdict < 0 ? match.opponent + "获胜" : "同重平局";
      this.row("你 " + match.playerBest.toFixed(2) + " kg / " + match.opponent + " " + match.npcBest.toFixed(2) + " kg · " + verdict
        + (match.transfer ? "，带走" + FISH_BY_ID[match.transfer].name : ""), match.source);
    }
  }
}
