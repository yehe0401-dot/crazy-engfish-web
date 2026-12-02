// Procedural Beach Treasure Hunting System (沙滩寻宝系统)
// Zero external textures: shared low-poly sand mounds + golden glint + radar audio + English vocab & joke linkage.

import * as THREE from "three";
import { S, events } from "../state/gameState.js";
import { saveGame } from "../state/saveLoad.js";
import { audio } from "../audio/audioManager.js";
import { ensureEnglishProgress, englishHub } from "../data/englishHub.js";
import { mountJokeTheater } from "../ui/jokeTheater.js";
import { getCustomIslandEngineering } from "../data/vesselData.js";

const $ = (id) => document.getElementById(id);

export const BEACH_TREASURES = [
  {
    id: "shell",
    word: "Shell",
    zh: "海贝壳",
    icon: "🐚",
    gold: 55,
    stone: 20,
    example_en: "I found a shiny shell on the sandy beach.",
    example_zh: "我在沙滩上发现了一枚闪亮的贝壳。",
  },
  {
    id: "coin",
    word: "Gold Coin",
    zh: "古老金币",
    icon: "🪙",
    gold: 120,
    stone: 10,
    example_en: "The old gold coin sparkled under the warm sun.",
    example_zh: "这枚古老的金币在温暖的阳光下闪闪发光。",
  },
  {
    id: "compass",
    word: "Compass",
    zh: "航海罗盘",
    icon: "🧭",
    gold: 85,
    stone: 18,
    example_en: "A good compass always points to the north.",
    example_zh: "一个好罗盘总是指向北方。",
  },
  {
    id: "key",
    word: "Old Key",
    zh: "神秘铜钥匙",
    icon: "🗝️",
    gold: 75,
    stone: 22,
    example_en: "This old key might open a secret treasure chest.",
    example_zh: "这把旧钥匙也许能打开一个神秘宝箱。",
  },
  {
    id: "fossil",
    word: "Fossil",
    zh: "海洋化石",
    icon: "🦴",
    gold: 95,
    stone: 35,
    example_en: "Scientists study fossils to learn about ancient sea life.",
    example_zh: "科学家研究化石来了解远古海洋生物。",
  },
  {
    id: "sea_glass",
    word: "Sea Glass",
    zh: "海玻璃珠",
    icon: "💎",
    gold: 70,
    stone: 15,
    example_en: "Ocean waves polished the glass into a smooth jewel.",
    example_zh: "海浪把玻璃打磨成了圆润的宝石。",
  },
  {
    id: "chest",
    word: "Treasure Chest",
    zh: "迷你宝箱",
    icon: "🧰",
    gold: 150,
    stone: 25,
    example_en: "We dug up a tiny treasure chest near the tide line.",
    example_zh: "我们在潮线附近挖出了一个迷你宝箱。",
  },
  {
    id: "pearl",
    word: "Pearl",
    zh: "夜光珍珠",
    icon: "⚪",
    gold: 110,
    stone: 15,
    example_en: "A pearl grows slowly inside an oyster shell.",
    example_zh: "珍珠是在牡蛎壳里慢慢长成的。",
  },
  {
    id: "map_scrap",
    word: "Map Scrap",
    zh: "藏宝图碎片",
    icon: "🗺️",
    gold: 90,
    stone: 20,
    example_en: "The map scrap shows a clue to a friendly sea monster.",
    example_zh: "这张藏宝图碎片画着通往友善海怪的线索。",
  },
];

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class BeachTreasureSystem {
  constructor(scene, onOpenDialog) {
    this.onOpenDialog = onOpenDialog;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.dialog = $("adventure-dialog");
    this.body = $("adventure-body");
    this.islandId = null;
    this.roundTag = 0;
    this.spots = [];
    this.nearSpot = null;
    this.radarTimer = 0;

    // Shared lightweight procedural geometries & materials (0 external textures)
    this.moundGeo = new THREE.SphereGeometry(0.55, 10, 8);
    this.glintGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.ringGeo = new THREE.RingGeometry(0.58, 0.78, 18);
    this.moundMat = new THREE.MeshLambertMaterial({ color: 0xe6c989 });
    this.glintMat = new THREE.MeshBasicMaterial({ color: 0xffe478 });
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffdf6b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
  }

  _spotKey(islandId, roundTag, idx) {
    return `${islandId}:r${roundTag}:s${idx}`;
  }

  _buildForIsland(island) {
    while (this.group.children.length) this.group.remove(this.group.children[0]);
    this.spots = [];
    this.islandId = island.id;

    const el = ensureEnglishProgress();
    const roundKey = `round:${island.id}`;
    const roundTag = el.dugSpots[roundKey] || 0;
    this.roundTag = roundTag;

    const centerZ = island.z + (island.islandOffsetZ ?? -28);
    const radius = island.islandR ?? 15;
    const rise = island.isCustom ? getCustomIslandEngineering(island).rise : 0;
    const rand = mulberry32(hashSeed(`beach:${island.id}:${roundTag}`));

    // Place 5 spots around the outer sandy beach ring, avoiding the pier (angle ~ PI/2)
    const baseAngles = [-2.55, -1.75, -0.85, -0.15, 2.55];
    baseAngles.forEach((baseA, idx) => {
      const a = baseA + (rand() - 0.5) * 0.36;
      const r = Math.max(5.5, radius - 2.9 - rand() * 1.6);
      const x = island.x + Math.cos(a) * r;
      const z = centerZ + Math.sin(a) * r;
      const y = 1.85 + rise;
      const key = this._spotKey(island.id, roundTag, idx);
      const dug = Boolean(el.dugSpots[key]);

      const node = new THREE.Group();
      node.position.set(x, y, z);

      const mound = new THREE.Mesh(this.moundGeo, this.moundMat);
      mound.scale.set(1.15, 0.36, 1.15);
      mound.position.y = 0.08;

      const glint = new THREE.Mesh(this.glintGeo, this.glintMat);
      glint.position.y = 0.42;

      const ring = new THREE.Mesh(this.ringGeo, this.ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;

      node.add(mound, glint, ring);
      node.visible = !dug;
      this.group.add(node);

      const treasure = BEACH_TREASURES[Math.floor(rand() * BEACH_TREASURES.length)];
      this.spots.push({ key, idx, x, y, z, dug, node, glint, ring, treasure });
    });
  }

  update(island, onIsland, playerPos, t, dt, enabled) {
    this.group.visible = Boolean(onIsland && island);
    if (!onIsland || !island) {
      this.nearSpot = null;
      return null;
    }
    const el = ensureEnglishProgress();
    const expectedRound = el.dugSpots[`round:${island.id}`] || 0;
    if (this.islandId !== island.id || this.roundTag !== expectedRound) {
      this._buildForIsland(island);
    }

    let closest = null;
    let bestDist = Infinity;
    for (const s of this.spots) {
      if (s.dug) {
        s.node.visible = false;
        continue;
      }
      s.node.visible = true;
      s.glint.position.y = 0.42 + Math.sin(t * 3.4 + s.idx) * 0.1;
      s.glint.rotation.y = t * 2.2 + s.idx;
      const pulse = 0.92 + Math.sin(t * 3.0 + s.idx) * 0.14;
      s.ring.scale.setScalar(pulse);

      const d = Math.hypot(s.x - playerPos.x, s.z - playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        closest = s;
      }
    }

    this.nearSpot = enabled && closest && bestDist <= 2.6 ? closest : null;

    // Gentle radar ping when walking close (2.6m ~ 9.5m) to an undug beach treasure!
    if (enabled && closest && bestDist < 9.5 && bestDist > 2.6) {
      this.radarTimer -= dt;
      if (this.radarTimer <= 0) {
        const ratio = 1 - Math.min(1, bestDist / 9.5);
        audio.play("radar", { freq: 720 + ratio * 520 });
        this.radarTimer = Math.max(0.32, 1.25 - ratio * 0.85);
      }
    } else {
      this.radarTimer = 0.2;
    }

    return {
      canDig: Boolean(this.nearSpot),
      closestDist: closest ? bestDist : Infinity,
      remaining: this.spots.filter((s) => !s.dug).length,
    };
  }

  tryDig(island) {
    if (!this.nearSpot || !island) return false;
    const spot = this.nearSpot;
    spot.dug = true;
    spot.node.visible = false;
    this.nearSpot = null;

    const el = ensureEnglishProgress();
    el.dugSpots[spot.key] = 1;
    const tr = spot.treasure;
    el.treasures[tr.id] = (el.treasures[tr.id] || 0) + 1;

    S.profile.money += tr.gold;
    S.stats.earned += tr.gold;
    S.materials.stone = (S.materials.stone || 0) + tr.stone;
    events.emit("money", { money: S.profile.money, delta: tr.gold });
    events.emit("materials");
    saveGame();

    audio.play("dig");
    audio.playNpcVoice("angler", 0);
    this._openTreasureModal(tr, island);
    return true;
  }

  _openTreasureModal(tr, island) {
    this.onOpenDialog?.();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.dialog.classList.add("tavern-theme");
    $("adventure-title").textContent = `✦ 沙滩寻宝 · ${tr.icon} ${tr.word} ✦`;
    this.body.replaceChildren();

    const el = ensureEnglishProgress();
    const collectedTypes = Object.keys(el.treasures).length;
    const remaining = this.spots.filter((s) => !s.dug).length;

    const box = document.createElement("div");
    box.className = "fantasy-dialogue-box";
    box.innerHTML = `
      <div class="treasure-head">
        <span class="treasure-icon" aria-hidden="true">${tr.icon}</span>
        <div>
          <div class="treasure-word">${tr.word} <span class="fantasy-rank-tag">${tr.zh}</span></div>
          <div class="treasure-reward">获得 🪙 +${tr.gold} 金币 · 🪨 +${tr.stone} 石料 · 图鉴 ${collectedTypes} / ${BEACH_TREASURES.length}</div>
        </div>
      </div>
      <div class="treasure-example-en">“${tr.example_en}”</div>
      <div class="treasure-example-zh">${tr.example_zh}</div>
    `;
    const btnRow = document.createElement("div");
    btnRow.className = "fantasy-actions";
    btnRow.style.marginTop = "10px";

    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "btn fantasy-btn-gold";
    speakBtn.textContent = "🔊 朗读单词与例句";
    speakBtn.addEventListener("click", () => {
      audio.speakEnglish(`${tr.word}. ${tr.example_en}`, 0.9);
    });
    btnRow.append(speakBtn);

    if (remaining === 0) {
      const refreshBtn = document.createElement("button");
      refreshBtn.type = "button";
      refreshBtn.className = "btn fantasy-btn-ghost";
      refreshBtn.textContent = "🌊 迎来下一波退潮（刷新宝藏）";
      refreshBtn.addEventListener("click", () => {
        const roundKey = `round:${island.id}`;
        el.dugSpots[roundKey] = (el.dugSpots[roundKey] || 0) + 1;
        saveGame();
        this._buildForIsland(island);
        audio.play("splash");
        this.dialog.close();
      });
      btnRow.append(refreshBtn);
    }

    box.append(btnRow);
    this.body.append(box);

    // Link directly to unified English Content Center (beach_treasure / ocean jokes)
    mountJokeTheater(this.body, {
      defaultCategory: "beach_treasure",
      compact: true,
      showFilters: false,
      title: "✦ 沙砾里附带的英语小笑话（先猜一猜）",
    });

    if (!this.dialog.open) this.dialog.showModal();
  }
}
