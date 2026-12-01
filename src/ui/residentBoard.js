// Right-Side Non-Blocking Resident Bulletin Board (B-key Drawer)
// Tabs:
// A. 岛民动态 (reverse-chronological pure resident logs; zero player/system noise)
// B. 岛民档案 (profile, personality, interests, relationships, personal logs & fog-safe clues)
// C. 岛民来信 (unread badges, mark read, view sender & source log event)

import { S, events } from "../state/gameState.js";
import { audio } from "../audio/audioManager.js";
import { saveGame } from "../state/saveLoad.js";
import {
  RESIDENT_DEFINITIONS,
  ACTIVITY_LABELS,
  SUNLIGHT_BUILDINGS,
} from "../data/islandManagementData.js";
import {
  ensureManagementState,
  formatLogText,
  formatLetterText,
  pairKey,
  isOceanIntelValid,
} from "../systems/islandAutonomy.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);

function fmtRelTime(ts) {
  const diffSec = Math.max(0, Math.floor((Date.now() - (ts || Date.now())) / 1000));
  if (diffSec < 60) return `${diffSec}秒前`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}小时前`;
  return `${Math.floor(hr / 24)}天前`;
}

export class ResidentBoardUI {
  constructor() {
    this.drawer = $("resident-board");
    this.body = $("rb-body");
    this.unreadBadge = $("rb-unread-badge");
    this.tab = "feed"; // feed | profiles | letters
    this.selectedResidentId = RESIDENT_DEFINITIONS[0].id;
    this.feedFilterId = "all";
    this.isOpen = false;
    this.worldRuntime = null;

    $("rb-close")?.addEventListener("click", () => {
      audio.play("click");
      this.close();
    });
    document.querySelectorAll(".rb-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        audio.play("click");
        this.tab = btn.dataset.tab;
        this.render();
      });
    });
  }

  setWorldRuntime(rt) {
    this.worldRuntime = rt;
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(tab = null, residentId = null) {
    if (!this.drawer) return;
    if (tab) this.tab = tab;
    if (residentId) this.selectedResidentId = residentId;
    this.isOpen = true;
    this.drawer.classList.remove("hidden");
    this.render();
  }

  close() {
    if (!this.drawer) return;
    this.isOpen = false;
    this.drawer.classList.add("hidden");
  }

  getUnreadCount() {
    const letters = S.autonomy?.letters || [];
    return letters.filter((l) => !l.read).length;
  }

  updateUnreadBadge() {
    const cnt = this.getUnreadCount();
    if (this.unreadBadge) {
      this.unreadBadge.textContent = cnt > 0 ? String(cnt) : "";
      this.unreadBadge.classList.toggle("hidden", cnt <= 0);
    }
    const hudBadge = $("hud-rb-badge");
    if (hudBadge) {
      hudBadge.textContent = cnt > 0 ? String(cnt) : "";
      hudBadge.classList.toggle("hidden", cnt <= 0);
    }
  }

  render() {
    this.updateUnreadBadge();
    if (!this.isOpen || !this.body) return;
    const au = ensureManagementState(S);

    document.querySelectorAll(".rb-tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === this.tab);
    });

    this.body.replaceChildren();
    if (this.tab === "feed") this._renderFeed(au);
    else if (this.tab === "profiles") this._renderProfiles(au);
    else this._renderLetters(au);
  }

  _renderFeed(au) {
    const currentIslandId = this.currentIslandId || "harbor_0";
    const localResidents = RESIDENT_DEFINITIONS.filter((d) => (d.homeIslandId || "harbor_0") === currentIslandId);
    const localIntel = (S.oceanIntel || []).filter((it) => (it.islandId || "harbor_0") === currentIslandId);
    if (localIntel.length > 0) {
      const intelBox = document.createElement("div");
      intelBox.className = "rb-card is-important";
      intelBox.style.marginBottom = "10px";
      const rows = localIntel.slice(0, 4).map((it) => {
        const st = isOceanIntelValid(S, it);
        const dirZh = { north: "正北", northeast: "东北", east: "正东", southeast: "东南", south: "正南", southwest: "西南", west: "正西", northwest: "西北" }[it.direction] || "外海";
        const stockNote = st.valid && st.school ? ` · 预估余量 ${st.school.remainingStock} 条` : "";
        return `<div style="font-size:12px;margin-top:4px;opacity:${st.valid ? "1" : "0.68"}">
          <b>[${st.statusLabel}]</b> ${dirZh}方向约 ${it.distanceM || 150} 米海域鱼群${stockNote}
        </div>`;
      }).join("");
      intelBox.innerHTML = `<div class="rb-card-top"><span class="rb-who">📡 今日海洋情报（仅限本岛）</span></div>${rows}`;
      this.body.append(intelBox);
    }

    const creationLogs = (this.worldRuntime?.state?.metadata?.residentCreationLogs || [])
      .filter((l) => !l.islandId || l.islandId === currentIslandId);
    if (creationLogs.length > 0) {
      const cBox = document.createElement("div");
      cBox.className = "rb-card";
      cBox.style.marginBottom = "10px";
      const cRows = creationLogs.slice(0, 6).map((l) => (
        `<div style="font-size:12px;margin-top:4px;"><b>${l.chineseText || l.zh || ""}</b><div style="opacity:0.75;font-size:11px;">${l.englishText || l.en || ""}</div></div>`
      )).join("");
      cBox.innerHTML = `<div class="rb-card-top"><span class="rb-who">✨ 岛民与造物生活日志</span></div>${cRows}`;
      this.body.append(cBox);
    }

    const filterRow = document.createElement("div");
    filterRow.className = "rb-filter-row";
    filterRow.innerHTML = `
      <button class="btn btn-sm rb-fbtn${this.feedFilterId === "all" ? " active" : ""}" data-rid="all">本岛全部</button>
      ${localResidents.map(
        (d) => `<button class="btn btn-sm rb-fbtn${this.feedFilterId === d.id ? " active" : ""}" data-rid="${d.id}">${d.name.split(" ")[0]}</button>`
      ).join("")}
    `;
    filterRow.querySelectorAll(".rb-fbtn").forEach((b) => {
      b.addEventListener("click", () => {
        audio.play("click");
        this.feedFilterId = b.dataset.rid;
        this.render();
      });
    });
    this.body.append(filterRow);

    const allEvents = [];
    for (const def of localResidents) {
      if (this.feedFilterId !== "all" && this.feedFilterId !== def.id) continue;
      for (const ev of au.logs[def.id] || []) {
        allEvents.push(ev);
      }
    }
    allEvents.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    if (!allEvents.length) {
      const empty = document.createElement("p");
      empty.className = "rb-empty";
      empty.textContent = "阳光岛的居民们刚刚开始新一天的自由生活，稍候片刻就会有新动态！";
      this.body.append(empty);
      return;
    }

    const list = document.createElement("div");
    list.className = "rb-list";
    for (const ev of allEvents.slice(0, 40)) {
      const def = RESIDENT_DEFINITIONS.find((r) => r.id === ev.residentId);
      const item = document.createElement("div");
      item.className = `rb-card${ev.important ? " is-important" : ""}`;
      item.innerHTML = `
        <div class="rb-card-top">
          <span class="rb-who">${def?.name || ev.residentId}</span>
          <span class="rb-time">${fmtRelTime(ev.timestamp)}</span>
        </div>
        <div class="rb-card-msg"></div>
      `;
      item.querySelector(".rb-card-msg").textContent = formatLogText(S, ev);
      item.addEventListener("click", () => {
        audio.play("click");
        this.open("profiles", ev.residentId);
      });
      list.append(item);
    }
    this.body.append(list);
  }

  _renderProfiles(au) {
    const pickRow = document.createElement("div");
    pickRow.className = "rb-filter-row";
    pickRow.innerHTML = RESIDENT_DEFINITIONS.map(
      (d) => `<button class="btn btn-sm rb-fbtn${this.selectedResidentId === d.id ? " active" : ""}" data-rid="${d.id}">${d.name.split(" ")[0]}</button>`
    ).join("");
    pickRow.querySelectorAll(".rb-fbtn").forEach((b) => {
      b.addEventListener("click", () => {
        audio.play("click");
        this.selectedResidentId = b.dataset.rid;
        this.render();
      });
    });
    this.body.append(pickRow);

    const def = RESIDENT_DEFINITIONS.find((d) => d.id === this.selectedResidentId) || RESIDENT_DEFINITIONS[0];
    const st = au.residents[def.id];
    const homeName = SUNLIGHT_BUILDINGS.find((b) => b.id === def.homeBuildingId)?.name || "阳光岛";
    const statusText = st?.activeTripId
      ? "⛵ 正在出海航行中"
      : `🏝️ 阳光岛 · ${ACTIVITY_LABELS[st?.activity?.type] || "自由活动中"}`;

    const relRows = RESIDENT_DEFINITIONS.filter((o) => o.id !== def.id).map((o) => {
      const rel = au.relationships[pairKey(def.id, o.id)];
      const stage = rel?.relationship || "陌生";
      const aff = rel?.affinity || 0;
      return `<div class="rb-rel-chip"><span>${o.name.split(" ")[0]}</span><b>${stage} (${aff})</b></div>`;
    }).join("");

    const logs = au.logs[def.id] || [];
    const logsHtml = logs.length
      ? logs.slice(0, 15).map((ev) => `
          <div class="rb-log-row${ev.important ? " is-important" : ""}">
            <span class="rb-log-t">${fmtRelTime(ev.timestamp)}</span>
            <span class="rb-log-m">${formatLogText(S, ev)}</span>
          </div>
        `).join("")
      : `<div class="rb-empty">暂无个人日志记录</div>`;

    const p = def.personality || {};
    const card = document.createElement("div");
    card.className = "rb-profile-box";
    card.innerHTML = `
      <div class="rb-prof-head">
        <div>
          <div class="rb-prof-name">${def.name}</div>
          <div class="rb-prof-sub">住所：阳光岛 · ${homeName}</div>
        </div>
      </div>
      <div class="rb-prof-status">${statusText}</div>
      <div class="rb-prof-traits">
        <span>好奇 ${Math.round((p.curious || 0) * 100)}%</span>
        <span>社交 ${Math.round((p.social || 0) * 100)}%</span>
        <span>冒险 ${Math.round((p.adventurous || 0) * 100)}%</span>
        <span>悠闲 ${Math.round((p.relaxed || 0) * 100)}%</span>
      </div>
      <div class="rb-prof-interests">兴趣：${(def.interests || []).join(" · ")}</div>
      <div class="rb-sec-title">💛 岛民关系</div>
      <div class="rb-rel-grid">${relRows}</div>
      <div class="rb-sec-title">📓 个人生活日志（${logs.length}）</div>
      <div class="rb-log-list">${logsHtml}</div>
    `;
    this.body.append(card);
  }

  _renderLetters(au) {
    const letters = au.letters || [];
    if (!letters.length) {
      const empty = document.createElement("p");
      empty.className = "rb-empty";
      empty.textContent = "信箱暂时空着。岛民们出海探索或结交好友后，会自主给你写信分享见闻！";
      this.body.append(empty);
      return;
    }

    const list = document.createElement("div");
    list.className = "rb-list";
    for (const letter of letters) {
      const content = formatLetterText(S, letter);
      const card = document.createElement("div");
      card.className = `rb-card rb-letter${letter.read ? " is-read" : " is-unread"}`;
      card.innerHTML = `
        <div class="rb-card-top">
          <span class="rb-who">${letter.read ? "✉️" : "📩 未读"} ${content.title}</span>
          <span class="rb-time">${fmtRelTime(letter.sentAt)}</span>
        </div>
        <div class="rb-letter-body"></div>
        <div class="rb-letter-actions">
          ${!letter.read ? '<button type="button" class="btn btn-sm rb-mark-read">标记已读</button>' : ""}
          <button type="button" class="btn btn-sm rb-view-sender">查看岛民档案</button>
        </div>
      `;
      card.querySelector(".rb-letter-body").textContent = content.body;
      card.querySelector(".rb-mark-read")?.addEventListener("click", (e) => {
        e.stopPropagation();
        letter.read = true;
        audio.play("click");
        saveGame();
        this.render();
      });
      card.querySelector(".rb-view-sender")?.addEventListener("click", (e) => {
        e.stopPropagation();
        letter.read = true;
        audio.play("click");
        saveGame();
        this.open("profiles", letter.senderId);
      });
      list.append(card);
    }
    this.body.append(list);
  }
}
