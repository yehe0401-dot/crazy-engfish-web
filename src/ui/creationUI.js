// BATCH_03: ENGLISH_CREATION_ENGINE_V1 — English Creation Dictionary & Spell Preview UI.
// Openable from start; viewing dictionary NEVER grants knowledge;
// normal creation input is strictly isolated from internal developer BOSS cheat!

import { CREATION_DICTIONARY, DICTIONARY_BY_ID, getKnowledgeSourceInfo } from "../data/creationDictionary.js";
import { FISH_BY_ID } from "../data/fishData.js";
import { hasKnowledge, trackKnowledge } from "../systems/creationKnowledge.js";
import { buildCreationPreview, PREVIEW_STATUSES } from "../systems/creationEngine.js";

const REGION_ZH = {
  SUNLIGHT_SHALLOWS: "阳光浅滩湾",
  EMERALD_CORAL_SEA: "翡翠珊瑚海",
  STORM_OCEAN: "狂风怒涛洋",
  MOON_ABYSS: "月影无尽渊",
};

function formatKnowledgeSourceZh(entryId) {
  const info = getKnowledgeSourceInfo(entryId);
  if (!info) return "来源待补充";
  const regs = (info.sourceRegionIds || []).map((r) => REGION_ZH[r] || r).join(" / ");
  if (info.sourceType === "FISHING") {
    const names = (info.sourceFishIds || []).map((fid) => FISH_BY_ID[fid]?.name || fid).join("、");
    return names ? `🎣 捕鱼拼词：${names}${regs ? `（${regs}）` : ""}` : "🎣 捕鱼获取（尚未指定鱼种）";
  }
  if (info.sourceType === "NPC_GIFT") {
    return "🪄 NPC 传授：阳光岛钓鱼工坊店主（先习得 FISH）";
  }
  if (info.sourceType === "COMPOUND") {
    return `🧩 英语构词组合${regs ? `（${regs}）` : ""}`;
  }
  return "⏳ 计划中（尚未开放正式获取来源）";
}

export class CreationUI {
  constructor({ getContext, onConfirmCommit, onPreviewChange } = {}) {
    this.getContext = getContext;
    this.onConfirmCommit = onConfirmCommit;
    this.onPreviewChange = onPreviewChange;
    this.active = false;
    this.tab = "spell"; // spell | dictionary | compositions
    this.lastPreview = null;
    this.root = null;
    if (typeof document !== "undefined") {
      this._mount();
    }
  }

  _mount() {
    const el = document.createElement("div");
    el.id = "creation-engine-modal";
    el.className = "hidden";
    el.style.cssText = [
      "position:fixed", "inset:0", "z-index:9500", "display:flex", "align-items:center", "justify-content:center",
      "background:rgba(6,16,28,0.72)", "backdrop-filter:blur(4px)", "font-family:inherit", "color:#eaf6ff",
    ].join(";");
    el.innerHTML = `
      <div style="width:min(680px,94vw);max-height:86vh;display:flex;flex-direction:column;background:#0e2136;border:1px solid rgba(120,210,255,0.38);border-radius:16px;overflow:hidden;box-shadow:0 18px 48px rgba(0,0,0,0.5);">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:rgba(18,42,68,0.92);border-bottom:1px solid rgba(120,210,255,0.2);">
          <div style="font-weight:700;font-size:15px;">✨ 英语造物引擎 · Catch Words, Catch Worlds!</div>
          <button id="ce-close" style="background:transparent;border:none;color:#bfe6ff;font-size:18px;cursor:pointer;">✕</button>
        </div>
        <div style="display:flex;gap:8px;padding:10px 16px;border-bottom:1px solid rgba(120,210,255,0.14);">
          <button class="ce-tab" data-tab="spell" style="padding:6px 12px;border-radius:8px;border:1px solid #3c7ea8;background:#1a4166;color:#fff;cursor:pointer;">🪄 造物预览</button>
          <button class="ce-tab" data-tab="dictionary" style="padding:6px 12px;border-radius:8px;border:1px solid #2b4c6b;background:#102942;color:#cbe8ff;cursor:pointer;">📖 英语词典</button>
          <button class="ce-tab" data-tab="compositions" style="padding:6px 12px;border-radius:8px;border:1px solid #2b4c6b;background:#102942;color:#cbe8ff;cursor:pointer;">🌟 已发现组合</button>
        </div>
        <div id="ce-body" style="padding:14px 16px;overflow-y:auto;flex:1;font-size:13px;line-height:1.6;"></div>
      </div>
    `;
    document.body.appendChild(el);
    this.root = el;
    el.querySelector("#ce-close").addEventListener("click", () => this.close());
    el.querySelectorAll(".ce-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.tab = btn.dataset.tab;
        this.render();
      });
    });
  }

  open(tab = "spell") {
    this.tab = tab;
    this.active = true;
    if (this.root) this.root.classList.remove("hidden");
    this.render();
  }

  close() {
    this.active = false;
    this.lastPreview = null;
    this.onPreviewChange?.([]);
    if (this.root) this.root.classList.add("hidden");
  }

  toggle() {
    if (this.active) this.close();
    else this.open();
  }

  render() {
    if (!this.root) return;
    const body = this.root.querySelector("#ce-body");
    const ctx = this.getContext?.() || {};
    const knowledge = ctx.playerKnowledge;

    if (this.tab === "spell") {
      const p = this.lastPreview;
      const missingHtml = p?.missingKnowledgeIds?.length
        ? `<div style="margin-top:8px;padding:8px;border-radius:8px;background:rgba(255,196,68,0.12);border:1px solid rgba(255,196,68,0.35);">
             缺失造物知识：${p.missingKnowledgeIds.map((id) => `<span style="margin-right:6px;"><b>${id}</b>（${DICTIONARY_BY_ID[id]?.meaningZh || id}）<button class="ce-track" data-id="${id}" style="margin-left:4px;padding:2px 6px;border-radius:6px;border:1px solid #ffd166;background:transparent;color:#ffd166;cursor:pointer;font-size:11px;">追踪词汇</button></span>`).join("")}
           </div>`
        : "";
      const reqResText = p?.requiredResources?.length
        ? p.requiredResources.map((r) => r.resourceId === "physical_fish" ? `物理鱼 ×${r.quantity}` : `${r.resourceId} ×${r.quantity}`).join("，")
        : "无";
      const fishReq = p?.requiredResources?.find((r) => r.resourceId === "physical_fish");
      const neededFish = fishReq ? fishReq.quantity : 0;
      let fishPickerHtml = "";
      if (p && neededFish > 0 && ctx.inventoryAdapter?.listFish) {
        const fishList = ctx.inventoryAdapter.listFish();
        if (!Array.isArray(this.selectedFishIndices) || this.selectedFishIndices.some((i) => i >= fishList.length)) {
          this.selectedFishIndices = ctx.inventoryAdapter.autoSelect(neededFish, { includeRare: false });
        }
        const pickedSet = new Set(this.selectedFishIndices);
        const rows = fishList.slice(0, 24).map((f) => {
          const checked = pickedSet.has(f.index) ? "checked" : "";
          const badge = f.isRareOrCrown ? ' <span style="color:#ffd859;font-size:11px;">⭐稀有/皇冠(需手动勾选)</span>' : "";
          return `<label style="display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:6px;background:rgba(255,255,255,0.06);font-size:12px;cursor:pointer;"><input type="checkbox" class="ce-fish-cb" data-fish-idx="${f.index}" ${checked}/>${f.name}${f.letter ? `[${f.letter}]` : ""}${badge}</label>`;
        }).join("");
        fishPickerHtml = `<div style="margin-top:8px;padding:8px;border-radius:8px;background:rgba(0,0,0,0.22);"><div style="font-size:12px;color:#9ed4ff;margin-bottom:4px;">🐟 选择消耗的物理鱼（已选 <b id="ce-fish-count">${pickedSet.size}</b> / 需 <b>${neededFish}</b> 条；默认自动跳过稀有/皇冠鱼）：</div><div style="display:flex;flex-wrap:wrap;gap:5px;max-height:92px;overflow:auto;">${rows || '<span style="color:#ffb3b3;font-size:12px;">背包暂无可用物理鱼，请先去捕鱼！</span>'}</div></div>`;
      }
      const policyNote = p?.status === PREVIEW_STATUSES.READY
        ? (p.costPolicyApproved
            ? (ctx.costPolicy?.isPlaytestCandidate ? "（试玩候选成本 · 正式经济待负责人批准）" : "")
            : "（正式成本待策划确认，当前仅预览）")
        : "";
      const previewCard = p
        ? `<div style="margin-top:12px;padding:12px;border-radius:10px;background:rgba(16,42,68,0.75);border:1px solid rgba(110,205,255,0.28);">
             <div><b>系统理解</b>：${p.feedbackZh || ""}</div>
             ${p.canonicalExpression ? `<div><b>标准英语</b>：<code>${p.canonicalExpression}</code></div>` : ""}
             <div><b>所需材料</b>：${reqResText}</div>
             <div><b>预览状态</b>：<code>${p.status}</code>${policyNote}</div>
             ${missingHtml}
             ${fishPickerHtml}
             <div style="margin-top:10px;display:flex;gap:8px;">
               ${p.status === PREVIEW_STATUSES.READY && p.costPolicyApproved ? `<button id="ce-confirm" style="padding:6px 14px;border-radius:8px;border:none;background:#2bb673;color:#fff;font-weight:700;cursor:pointer;">确认造物</button>` : ""}
               <button id="ce-cancel" style="padding:6px 12px;border-radius:8px;border:1px solid #4d7899;background:transparent;color:#cde8ff;cursor:pointer;">取消预览（不扣材料）</button>
             </div>
           </div>`
        : `${this.commandFeedback ? `<div id="ce-cmd-feedback" style="margin-top:10px;padding:10px 12px;border-radius:8px;font-weight:700;border:1px solid ${this.commandFeedback.ok ? "rgba(74,222,128,.55)" : "rgba(248,113,113,.55)"};background:${this.commandFeedback.ok ? "rgba(22,163,74,.22)" : "rgba(220,38,38,.22)"};color:${this.commandFeedback.ok ? "#bbf7d0" : "#fecaca"};">${this.commandFeedback.text}</div>` : ""}<div style="margin-top:10px;color:#9cc6e4;">试试输入：<code>APPLE</code>、<code>BIG RED HOUSE</code>、<code>APPLE ON TABLE</code>、<code>FISH + ROD</code>、<code>A DANCING CAT</code></div>`;

      body.innerHTML = `
        <div style="display:flex;gap:8px;">
          <input id="ce-input" type="text" placeholder="输入英语造物表达（如 BIG RED APPLE）" style="flex:1;padding:8px 10px;border-radius:8px;border:1px solid #41779e;background:#081828;color:#fff;font-size:14px;" />
          <button id="ce-preview-btn" style="padding:8px 14px;border-radius:8px;border:none;background:#2788d8;color:#fff;font-weight:700;cursor:pointer;">预览</button>
        </div>
        ${previewCard}
      `;
      const inp = body.querySelector("#ce-input");
      const runPreview = () => {
        const val = inp?.value || "";
        if (typeof ctx.onHiddenCommand === "function") {
          const cmdRes = ctx.onHiddenCommand(val);
          if (cmdRes) {
            this.lastPreview = null;
            this.commandFeedback = typeof cmdRes === "object"
              ? { ok: cmdRes.ok !== false, text: cmdRes.message || "✅ 指令执行成功！" }
              : { ok: true, text: "✅ 指令执行成功！" };
            this.render();
            return;
          }
        }
        this.commandFeedback = null;
        this.selectedFishIndices = null;
        this.lastPreview = buildCreationPreview({
          rawExpression: val,
          playerKnowledge: ctx.playerKnowledge,
          inventoryAdapter: ctx.inventoryAdapter,
          worldRuntime: ctx.worldRuntime,
          islandId: ctx.islandId || "harbor_0",
          actorId: "local_player",
          requestedPlacement: ctx.getPlacement?.(),
          costPolicy: ctx.costPolicy,
          placementAdapters: ctx.placementAdapters,
        });
        this.onPreviewChange?.(this.lastPreview?.plannedEntities || []);
        this.render();
      };
      body.querySelector("#ce-preview-btn")?.addEventListener("click", runPreview);
      inp?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); runPreview(); } });
      body.querySelector("#ce-cancel")?.addEventListener("click", () => {
        this.lastPreview = null;
        this.onPreviewChange?.([]);
        this.render();
      });
      body.querySelectorAll(".ce-fish-cb").forEach((cb) => {
        cb.addEventListener("change", () => {
          const picked = [];
          body.querySelectorAll(".ce-fish-cb:checked").forEach((el) => picked.push(Number(el.dataset.fishIdx)));
          this.selectedFishIndices = picked;
          const cntEl = body.querySelector("#ce-fish-count");
          if (cntEl) cntEl.textContent = String(picked.length);
        });
      });
      body.querySelector("#ce-confirm")?.addEventListener("click", () => {
        if (this.lastPreview && this.onConfirmCommit) {
          const indices = Array.isArray(this.selectedFishIndices) ? [...this.selectedFishIndices] : null;
          this.onConfirmCommit(this.lastPreview, indices);
          this.lastPreview = null;
          this.selectedFishIndices = null;
          this.onPreviewChange?.([]);
          this.render();
        }
      });
      body.querySelectorAll(".ce-track").forEach((b) => {
        b.addEventListener("click", () => {
          trackKnowledge(knowledge, b.dataset.id);
          this.render();
        });
      });
    } else if (this.tab === "dictionary") {
      const rows = CREATION_DICTIONARY.map((entry) => {
        const unlocked = hasKnowledge(knowledge, entry.id);
        const tracked = knowledge?.trackedKnowledgeIds?.includes(entry.id);
        const badge = entry.availability !== "AVAILABLE"
          ? `<span style="color:#a7b8c9;">计划中 (${entry.implementationStatus || "PLANNED"})</span>`
          : unlocked
            ? `<span style="color:#69e39e;">已掌握造物权限</span>`
            : `<span style="color:#ffd166;">未解锁</span> <button class="ce-track" data-id="${entry.id}" style="margin-left:6px;padding:1px 6px;border-radius:5px;border:1px solid #ffd166;background:transparent;color:#ffd166;cursor:pointer;font-size:11px;">${tracked ? "已追踪" : "追踪词汇"}</button>`;
        const srcText = formatKnowledgeSourceZh(entry.id);
        return `<div style="padding:7px 0;border-bottom:1px solid rgba(120,210,255,0.1);display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
          <div>
            <div><b>${entry.spelling}</b> <span style="color:#96c5e8;">${entry.pronunciation || ""}</span> · ${entry.meaningZh} <span style="font-size:11px;color:#7ca4c4;">[${entry.type}]</span></div>
            <div style="font-size:11px;color:#8cc0e0;margin-top:2px;">${srcText}</div>
          </div>
          <div style="white-space:nowrap;">${badge}</div>
        </div>`;
      }).join("");
      body.innerHTML = `<div style="margin-bottom:8px;color:#9cc6e4;">查阅词典不会自动授予造物权限；正式造物知识需通过捕鱼等合法世界事件获得。</div>${rows}`;
      body.querySelectorAll(".ce-track").forEach((b) => {
        b.addEventListener("click", () => {
          trackKnowledge(knowledge, b.dataset.id);
          this.render();
        });
      });
    } else {
      const comps = Object.values(knowledge?.discoveredCompositions || {});
      body.innerHTML = comps.length
        ? comps.map((c) => `<div style="padding:8px 0;border-bottom:1px solid rgba(120,210,255,0.1);"><b>${c.canonicalExpression}</b>（成功创造 ${c.successfulCreationCount} 次）</div>`).join("")
        : `<div style="color:#9cc6e4;">还没有已保存的造物组合记录，快去创造你的第一个英语作品吧！</div>`;
    }
  }
}
