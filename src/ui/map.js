import { S } from "../state/gameState.js";
import { FISH_BY_ID } from "../data/fishData.js";
import { isBuildSite, islandRecipe, checkIslandRecipe, coordinateLabel } from "../data/islandRecipes.js";
import { CORAL_SEA_LIMIT, SHALLOWS_LIMIT, VOYAGE_ZONES, getAllSafeZones } from "../data/vesselData.js";

const $ = id => document.getElementById(id);

export class MapUI {
  constructor(onClose, getSnapshot, onTrack) {
    this.getSnapshot = getSnapshot;
    this.onTrack = onTrack;
    this.screen = $("screen-map");
    this.chart = $("sea-chart");
    this.reefPicker = $("map-reef-picker");
    $("map-close").addEventListener("click", onClose);
    $("map-local").addEventListener("click", () => this.setView("local"));
    $("map-overview").addEventListener("click", () => this.setView("overview"));
    this.chart.addEventListener("click", event => {
      const id = event.target.closest("[data-reef]")?.dataset.reef;
      if (!id) return;
      this.reefPicker.value = id;
      this.track();
      this.showReef();
    });
    this.reefPicker.addEventListener("change", () => this.showReef());
    $("map-track").addEventListener("click", () => { this.track(); this.showReef(); });
    $("map-auto").addEventListener("click", () => {
      this.onTrack(null);
      this.target = this.snapshot.objective;
      this.setView(this.view);
    });

    this.blueprint = $("map-blueprint");
  }

  open() {
    this.snapshot = this.getSnapshot();
    this.target = this.snapshot.waypoint ?? this.snapshot.objective;
    $("map-objective").textContent = this.snapshot.questText;
    this.screen.classList.remove("hidden");
    this.blueprint.open = false;
    this.blueprintId = null;
    this.setView("local");
  }

  close() {
    this.screen.classList.add("hidden");
  }

  setView(view) {
    const { position, reefs, landmarks } = this.snapshot;
    this.center = view === "overview" ? { x: 0, z: 0 } : position;
    this.range = view === "overview" ? CORAL_SEA_LIMIT * 1.07 : 440;
    this.view = view;
    $("map-local").setAttribute("aria-pressed", String(view === "local"));
    $("map-overview").setAttribute("aria-pressed", String(view === "overview"));

    const { x, z } = this.center;
    const near = p => Math.abs(p.x - x) <= this.range && Math.abs(p.z - z) <= this.range;
    const all = new Map([this.target, ...reefs, ...landmarks].filter(Boolean).map(point => [point.id, point]));
    this.reefs = [...all.values()].filter(point => near(point) || point.id === this.target?.id).sort((a, b) =>
      Math.hypot(a.x - position.x, a.z - position.z) - Math.hypot(b.x - position.x, b.z - position.z));
    this.reefPicker.replaceChildren();
    for (const reef of this.reefs) this.reefPicker.add(new Option(reef.name, reef.id));
    if (this.target) this.reefPicker.value = this.target.id;
    this.showReef();
  }

  showReef() {
    const reef = this.reefs.find(entry => entry.id === this.reefPicker.value);
    this.reefPicker.disabled = !reef;
    $("map-track").disabled = !reef;
    const detail = $("map-reef-detail");
    detail.replaceChildren();
    if (!reef) {
      detail.textContent = "此范围内没有已标记的礁石。";
    } else if (!reef.fishTable) {
      const distance = Math.round(Math.hypot(reef.x - this.snapshot.position.x, reef.z - this.snapshot.position.z));
      detail.textContent = (reef.kind === "construction" ? "靠近找船长领取或交付委托" : reef.kind === "port" ? "靠岸后可上岛" : reef.name) + " · " + distance + " 米";
    } else {
      const text = document.createElement("p");
      const distance = Math.round(Math.hypot(reef.x - this.snapshot.position.x, reef.z - this.snapshot.position.z));
      text.textContent = reef.seaName + " · " + coordinateLabel(reef) + " · 距你 " + distance + " 米 · " +
        (reef.depleted ? "石料已采尽，可钓鱼" : "可按 A–Z 抛竿");
      const fish = document.createElement("p");
      fish.textContent = "鱼种 · " + reef.fishTable.map(([id]) => FISH_BY_ID[id].name).join("、");
      detail.append(text, fish);
    }
    this.showBlueprint(reef);
    this.draw(reef?.id);
  }

  track() {
    const point = this.reefs.find(entry => entry.id === this.reefPicker.value);
    if (!point) return;
    this.target = point;
    this.onTrack(point);
  }

  showBlueprint(reef) {
    const recipe = reef?.fishTable ? islandRecipe(reef) : null;
    this.blueprint.classList.toggle("hidden", !recipe);
    if (reef?.id !== this.blueprintId) {
      this.blueprint.open = false;
      this.blueprintId = reef?.id;
    }
    if (!recipe) return;
    const area = $("map-ingredients");
    const status = checkIslandRecipe(S, recipe);
    area.replaceChildren();
    const intro = document.createElement("p");
    intro.textContent = recipe.word + " 岛 · 石料 " + Math.min(S.materials.stone, recipe.stone) + " / " + recipe.stone +
      (status.ready ? " · 已备齐，靠近礁石拴船后可建造" : !status.allowed ? " · 完成岛主委托后可建造" : "");
    area.append(intro);
    for (const part of status.lines) {
      const button = document.createElement("button");
      button.className = "btn btn-sm map-ingredient";
      button.textContent = (part.ready ? "已备 " : "待钓 ") + part.letter.toUpperCase() + " ×1 " +
        (part.usedCredit ? "岛主留存" : FISH_BY_ID[part.speciesId].name) + " · " + part.source.name + " · " + coordinateLabel(part.source);
      button.addEventListener("click", () => {
        this.target = { ...part.source, planLetter: part.letter, planFish: part.speciesId };
        this.onTrack(this.target);
        this.draw(reef.id);
      });
      area.append(button);
    }
  }

  draw(selected) {
    const { x, z } = this.center;
    const r = this.range;
    const { position } = this.snapshot;
    const s = r / 47;
    this.chart.setAttribute("viewBox", [x - r, z - r, r * 2, r * 2].join(" "));
    const islands = getAllSafeZones().map(island => {
      const iz = island.z + (island.islandOffsetZ ?? -25);
      const size = Math.max(s, island.islandR ?? 0);
      const mission = S.islandQuest.stage === "return" && island.id === "harbor_0";
      return `<circle class="chart-island ${mission ? "chart-mission" : ""}" cx="${island.x}" cy="${iz}" r="${size}"/>`;
    }).join("");
    const reefs = this.reefs.map(reef => {
      const cls = reef.id === this.target?.id ? "chart-mission" : reef.kind === "construction" ? "chart-construction" : "";
      const radius = reef.id === selected ? s * 1.5 : s * 0.85;
      if (isBuildSite(reef)) {
        return `<path class="chart-reef chart-buildable ${cls}" data-reef="${reef.id}" transform="translate(${reef.x} ${reef.z})"
          d="M 0,-${radius} L ${radius},0 L 0,${radius} L -${radius},0 Z"/>`;
      }
      return `<circle class="chart-reef ${reef.depleted ? "chart-depleted" : ""} ${cls}" data-reef="${reef.id}" cx="${reef.x}" cy="${reef.z}" r="${radius}"/>`;
    }).join("");
    const labels = this.view === "overview" ? VOYAGE_ZONES.slice(0, 2).map(zone =>
      `<text x="0" y="${-zone.maxDist + s * 2.3}" text-anchor="middle" font-size="${s * 1.2}">${zone.name}</text>`
    ).join("") : "";
    // Project distant tracked destinations to the visible edge of the chart.
    const target = this.target;
    let route = "";
    if (target) {
      const dx = target.x - position.x;
      const dz = target.z - position.z;
      const gap = Math.min(1, (r - s * 4) / Math.max(1, Math.abs(target.x - x), Math.abs(target.z - z)));
      const tx = x + (target.x - x) * gap;
      const tz = z + (target.z - z) * gap;
      const labelX = Math.max(x - r + s * 13, Math.min(x + r - s * 13, tx));
      const labelZ = Math.max(z - r + s * 5, tz - 2 * s);
      route = `<line class="chart-course" x1="${position.x}" y1="${position.z}" x2="${tx}" y2="${tz}"/>
        <circle class="chart-mission" cx="${tx}" cy="${tz}" r="${s}"/>
        <text class="chart-destination" x="${labelX}" y="${labelZ}" text-anchor="middle" font-size="${s * 1.35}">${target.name} · ${Math.round(Math.hypot(dx, dz))} 米</text>`;
    }
    this.chart.innerHTML = `
      <title>北向上的海域图，蓝色为玩家，绿色为岛屿，黄色为任务目标</title>
      <circle class="chart-coral" cx="0" cy="0" r="${CORAL_SEA_LIMIT}"/>
      <circle class="chart-shallows" cx="0" cy="0" r="${SHALLOWS_LIMIT}"/>
      ${labels}${route}${islands}${reefs}
      <path class="chart-player" transform="translate(${position.x} ${position.z}) rotate(${position.heading * 180 / Math.PI})"
        d="M0,${-s * 1.6} L${s},${s} L0,${s * 0.55} L${-s},${s} Z"/>
      <text x="${x - r + s * 1.8}" y="${z - r + s * 3}" font-size="${s * 2.3}">↑ 北</text>
    `;
  }
}
