// 《疯狂捉英鱼 / Crazy EngFish》可视化游戏开发台 V1 (Vanilla ESM)
// Strictly isolated from production sw.js and the 4MB WeChat Mini Game package.

import {
  DEFAULT_PENDING_UPDATES,
  loadPendingUpdates,
  savePendingUpdates,
} from "../showcase/scenes.js";

const MODULE_META = [
  { id: "overview", label: "01 游戏总览" },
  { id: "design", label: "02 游戏策划库" },
  { id: "pipeline", label: "03 生产流水线" },
  { id: "progress", label: "04 游戏开发进度表" },
  { id: "assets", label: "05 游戏素材库" },
  { id: "words", label: "06 英语词库" },
  { id: "world", label: "07 世界地图与配置" },
  { id: "playtest", label: "08 玩法体验中心" },
  { id: "qa", label: "09 BUG与人工验收" },
  { id: "monitor", label: "10 版本与效率监控" },
  { id: "pending", label: "11 待更新内容事项" },
];

const ACCEPTANCE_STORAGE_KEY = "engfish_studio_acceptance_v1";
const CUSTOM_BUGS_STORAGE_KEY = "engfish_studio_bugs_v1";
const GATE_STORAGE_KEY = "engfish_studio_gate_unlocked";
const DEFAULT_PUBLIC_PASSCODE = "yetianyang1";

const state = {
  index: null,
  activeModule: "overview",
  selectedSystemId: null,
  selectedAssetId: null,
  designFilter: { query: "", category: "ALL", stage: "ALL" },
  assetFilter: { query: "", kind: "ALL", onlyMissing: false },
  wordLib: null,
  wordLibLoading: false,
  wordLibError: null,
  wordFilter: { query: "", category: "ALL", status: "ALL", kind: "ALL" },
  ownerUnlocked: false,
  acceptanceMap: loadJsonStorage(ACCEPTANCE_STORAGE_KEY, {}),
  customBugs: loadJsonStorage(CUSTOM_BUGS_STORAGE_KEY, []),
  pendingUpdates: loadPendingUpdates(),
  pendingFilter: { query: "", priority: "ALL", systemId: "ALL", status: "pending" },
  pendingEditingId: null,
  pendingAddOpen: false,
  previewCleanup: null,
  playtestEmbedUrl: null,
  playtestEmbedTitle: "",
};

const rootEl = document.getElementById("module-root");
const headingEl = document.getElementById("module-heading");
const topbarMetaEl = document.getElementById("topbar-meta");
const toastEl = document.getElementById("toast-bar");
let toastTimer = null;

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
  ));
}

function loadJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in private mode
  }
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2600);
}

function formatKb(bytes) {
  return `${(Number(bytes || 0) / 1024).toFixed(1)} KB`;
}

function downloadJson(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadText(filename, text, mime = "text/markdown;charset=utf-8") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(okMsg || "已复制到剪贴板");
  } catch {
    showToast("浏览器未授权剪贴板，请改用下载文件");
  }
}

function normalizeIndex(raw) {
  const project = raw.project || {};
  const version = raw.version || {};
  const meta = project.meta || raw.meta || {
    title: `《${project.name || "疯狂捉英鱼 / Crazy EngFish"}》可视化游戏开发台 V1`,
    generatedAt: version.generatedAt || "",
    gitBranch: version.gitBranch || "UNKNOWN",
    gitSha: version.gitSha || "UNKNOWN",
    gitFullSha: version.gitFullSha || "UNKNOWN",
    wechatStaticKb: version.wechatStaticKb ?? "UNKNOWN",
    wechatBudgetKb: version.wechatBudgetKb || 4096,
    wechatBucketsKb: version.wechatBucketsKb || { assets: 0, vendor: 0, src: 0, root: 0 },
    wechatFileCount: version.wechatFileCount || 0,
    stages: project.stages || ["DESIGN", "TECH_DESIGN", "ASSETS", "DEVELOPMENT", "PLAYABLE", "REVIEW", "ACCEPTED", "RELEASED"],
    aiRoles: project.aiRoles || {},
    designMasterHeadings: [],
    recentHandoffs: [],
  };
  return {
    ...raw,
    project,
    version,
    meta,
    assetPacks: project.assetPacks || raw.assetPacks || [],
    worldConfig: project.worldConfig || raw.worldConfig || {},
    showcaseScenes: project.showcaseScenes || raw.showcaseScenes || [],
    bugs: project.bugs || raw.bugs || [],
    wordLibraryMeta: project.wordLibraryMeta || raw.wordLibraryMeta || { path: "../showcase/wordLibrary1000.json", count: 1000, summary: {} },
    pipelineTasks: raw.tasks || raw.pipelineTasks || [],
    decisions: raw.decisions || [],
  };
}

function getEffectiveSystem(sys) {
  const rec = state.acceptanceMap[sys.id];
  const manualAcceptance = rec?.manualAcceptance
    || (rec?.ownerAccepted ? "ACCEPTED" : (sys.manualAcceptance || "PENDING"));
  const ownerAccepted = manualAcceptance === "ACCEPTED";
  const acceptedAt = rec?.acceptedAt || (ownerAccepted ? sys.acceptedAt : null) || null;
  const effectiveStage = ownerAccepted ? "ACCEPTED" : sys.stage;
  return {
    ...sys,
    blocked: Boolean(sys.blocked),
    blockerReason: sys.blockerReason || "",
    acceptanceEvidence: Array.isArray(sys.acceptanceEvidence) ? sys.acceptanceEvidence : [],
    manualAcceptance,
    ownerAccepted,
    acceptedAt,
    effectiveStage,
  };
}

function renderBlockedBadge(sysOrTask) {
  return sysOrTask?.blocked
    ? `<span class="pill danger" title="${esc(sysOrTask.blockerReason || "存在阻塞")}">BLOCKED</span>`
    : "";
}

function renderManualAcceptancePill(status) {
  if (status === "ACCEPTED") return `<span class="pill ok">ACCEPTED</span>`;
  if (status === "REJECTED") return `<span class="pill danger">REJECTED</span>`;
  return `<span class="pill warn">PENDING</span>`;
}

function cleanupPreviews() {
  if (typeof state.previewCleanup === "function") {
    try {
      state.previewCleanup();
    } catch {}
    state.previewCleanup = null;
  }
  const embedIframe = rootEl.querySelector("#studio-playtest-iframe");
  if (embedIframe) {
    embedIframe.src = "about:blank";
    embedIframe.remove();
  }
}

function initPrivateAccessGuard() {
  const host = window.location.hostname;
  const isLocal = host === "localhost" || host === "127.0.0.1" || host === "" || window.location.protocol === "file:";
  if (isLocal || sessionStorage.getItem(GATE_STORAGE_KEY) === "1") {
    return;
  }
  const gate = document.getElementById("access-gate");
  const input = document.getElementById("gate-passcode");
  const btn = document.getElementById("gate-unlock-btn");
  const err = document.getElementById("gate-error");
  gate.classList.remove("hidden");

  const submit = () => {
    if ((input.value || "").trim() === DEFAULT_PUBLIC_PASSCODE) {
      sessionStorage.setItem(GATE_STORAGE_KEY, "1");
      gate.classList.add("hidden");
      err.classList.add("hidden");
    } else {
      err.classList.remove("hidden");
    }
  };
  btn.addEventListener("click", submit);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submit();
  });
}

function renderTopbarMeta() {
  const m = state.index.meta;
  const budgetOk = m.wechatStaticKb <= m.wechatBudgetKb;
  topbarMetaEl.innerHTML = `
    <span class="pill">${esc(m.gitBranch)} @ ${esc(m.gitSha)}</span>
    <span class="pill ${budgetOk ? "ok" : "danger"}">微信静态包 ${m.wechatStaticKb} / ${m.wechatBudgetKb} KB</span>
    <span class="pill warn">studio/ 独立隔离</span>
  `;
}

function setModule(moduleId) {
  cleanupPreviews();
  state.activeModule = MODULE_META.some((m) => m.id === moduleId) ? moduleId : "overview";
  const meta = MODULE_META.find((m) => m.id === state.activeModule);
  headingEl.textContent = meta ? meta.label : "01 游戏总览";

  document.querySelectorAll("#studio-nav .nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.module === state.activeModule);
  });
  document.querySelector(".sidebar")?.classList.remove("open");
  renderActiveModule();
}

function jumpToSystem(sysId) {
  state.selectedSystemId = sysId;
  setModule("design");
}

function jumpToAsset(assetId) {
  state.selectedAssetId = assetId;
  setModule("assets");
}

// =========================================================================
// 01 游戏总览
// =========================================================================
function renderOverview() {
  const systems = state.index.systems.map(getEffectiveSystem);
  const stages = state.index.meta.stages;
  const stageCounts = Object.fromEntries(stages.map((s) => [s, 0]));
  for (const s of systems) stageCounts[s.effectiveStage] = (stageCounts[s.effectiveStage] || 0) + 1;

  const verifiedAssets = state.index.assets.filter((a) => a.existsOnDisk).length;
  const missingAssets = state.index.assets.filter((a) => !a.existsOnDisk).length;
  const allBugs = [...state.index.bugs, ...state.customBugs];
  const openBugs = allBugs.filter((b) => String(b.status).startsWith("OPEN")).length;
  const acceptedCount = systems.filter((s) => s.manualAcceptance === "ACCEPTED").length;
  const blockedCount = systems.filter((s) => s.blocked).length;

  rootEl.innerHTML = `
    <section class="card" id="overview-gameplay-principles" style="margin-bottom:16px" aria-labelledby="overview-gameplay-principles-title">
      <h2 id="overview-gameplay-principles-title">十条最高玩法原则</h2>
      <p class="kpi-sub">以后所有玩法更新，都应该接受这十条规则的审查。</p>
      <ol style="padding-left:24px;line-height:1.8;margin:10px 0 0">
        <li>不懂英语的小朋友也能进入游戏并获得快乐。</li>
        <li>不完成任务也可以自由游玩。</li>
        <li>基础操作简单，但熟练操作具有深度。</li>
        <li>学习的直接回报是获得新的创造能力。</li>
        <li>世界中的物品尽可能支持真实互动。</li>
        <li>允许玩家用不同方法实现同一个目标。</li>
        <li>失败不摧毁玩家长期积累的知识和创造。</li>
        <li>经营不能变成强制上线的日常劳动。</li>
        <li>探索过程本身就应该有乐趣。</li>
        <li>玩家的想象力决定游戏的内容上限。</li>
      </ol>
    </section>

    <div class="grid-cards">
      <div class="card">
        <div class="kpi-label">《疯狂捉英鱼 / Crazy EngFish》系统总数</div>
        <div class="kpi-value">${systems.length}</div>
        <div class="kpi-sub">负责人实机已验收 ${acceptedCount} / ${systems.length} · 阻塞 ${blockedCount}</div>
      </div>
      <div class="card">
        <div class="kpi-label">实盘已验证素材</div>
        <div class="kpi-value">${verifiedAssets} / ${state.index.assets.length}</div>
        <div class="kpi-sub">${missingAssets > 0 ? `⚠️ ${missingAssets} 项清单素材缺失 (MISSING)` : "全部声明素材在盘"}</div>
      </div>
      <div class="card">
        <div class="kpi-label">未闭环问题 / 决策项</div>
        <div class="kpi-value">${openBugs}</div>
        <div class="kpi-sub">总审计条目 ${allBugs.length} 项 · 决策 ${state.index.decisions.length} 项</div>
      </div>
      <div class="card">
        <div class="kpi-label">1000 词开发词库</div>
        <div class="kpi-value">${state.index.wordLibraryMeta.count}</div>
        <div class="kpi-sub">已实现 ${state.index.wordLibraryMeta.summary?.implemented ?? 0} · 部分 ${state.index.wordLibraryMeta.summary?.partial ?? 0}</div>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <h2>核心生产数据流与状态统计</h2>
      <div class="flow-strip">
        <span class="flow-node">游戏系统</span><span class="flow-arrow">→</span>
        <span class="flow-node">策划规则</span><span class="flow-arrow">→</span>
        <span class="flow-node">生产任务</span><span class="flow-arrow">→</span>
        <span class="flow-node">关联素材</span><span class="flow-arrow">→</span>
        <span class="flow-node">实际功能</span><span class="flow-arrow">→</span>
        <span class="flow-node">试玩</span><span class="flow-arrow">→</span>
        <span class="flow-node">人工验收</span><span class="flow-arrow">→</span>
        <span class="flow-node">发布</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px">
        ${stages.map((st) => `<span class="stage-badge stage-${st}">${st}: ${stageCounts[st] || 0}</span>`).join("")}
        <span class="pill danger">BLOCKED: ${blockedCount}</span>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2>快速入口</h2>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
          <a class="btn btn-primary" href="../showcase/index.html">🎮 打开可交互系统说明书</a>
          <a class="btn btn-gold" href="../showcase/gallery.html">📚 打开 1000 词 3D 图鉴</a>
          <a class="btn btn-green" href="../index.html">🌊 直接启动正式游戏</a>
          <button class="btn" id="ov-go-qa" type="button">🛡️ 前往人工验收面板</button>
          <button class="btn" id="ov-go-assets" type="button">📦 预览 3D / 音频素材</button>
        </div>
      </div>

      <div class="card">
        <h2>设计总纲目录（GAME_DESIGN_MASTER.md）</h2>
        <div style="max-height:200px;overflow-y:auto;font-size:0.82rem;color:var(--muted)">
          ${state.index.meta.designMasterHeadings.map((h) => (
            `<div style="padding-left:${(h.level - 1) * 12}px;margin:2px 0">${esc(h.title)}</div>`
          )).join("")}
        </div>
      </div>
    </div>
  `;

  document.getElementById("ov-go-qa")?.addEventListener("click", () => setModule("qa"));
  document.getElementById("ov-go-assets")?.addEventListener("click", () => setModule("assets"));
}

// =========================================================================
// 02 游戏策划库
// =========================================================================
function buildSystemAiContext(sys) {
  const effective = getEffectiveSystem(sys);
  const assets = sys.assetIds
    .map((id) => state.index.assets.find((a) => a.id === id))
    .filter(Boolean)
    .map((a) => ({ id: a.id, name: a.name, path: a.path, kind: a.kind, existsOnDisk: a.existsOnDisk, status: a.status }));
  return {
    schema: "ENGFISH_SCOPED_AI_CONTEXT_V1",
    gitSha: state.index.meta.gitSha,
    gitBranch: state.index.meta.gitBranch,
    system: {
      id: effective.id,
      name: effective.name,
      category: effective.category,
      stage: effective.effectiveStage,
      blocked: effective.blocked,
      blockerReason: effective.blockerReason,
      manualAcceptance: effective.manualAcceptance,
      ownerAccepted: effective.ownerAccepted,
      designSummary: effective.designSummary,
      initialResources: effective.initialResources,
      controls: effective.controls,
      rules: effective.rules,
      interactionFlow: effective.interactionFlow,
      tasks: effective.tasks,
      bugs: effective.bugs,
      assets,
    },
  };
}

function renderDesignLibrary() {
  const systems = state.index.systems.map(getEffectiveSystem);
  const categories = ["ALL", ...new Set(systems.map((s) => s.category))];
  const stages = ["ALL", ...state.index.meta.stages];

  const q = state.designFilter.query.trim().toLowerCase();
  const filtered = systems.filter((s) => {
    if (state.designFilter.category !== "ALL" && s.category !== state.designFilter.category) return false;
    if (state.designFilter.stage !== "ALL" && s.effectiveStage !== state.designFilter.stage) return false;
    if (q && !`${s.id} ${s.name} ${s.designSummary} ${s.rules.join(" ")}`.toLowerCase().includes(q)) return false;
    return true;
  });

  if (!state.selectedSystemId || !filtered.some((s) => s.id === state.selectedSystemId)) {
    state.selectedSystemId = filtered[0]?.id || systems[0]?.id || null;
  }
  const active = systems.find((s) => s.id === state.selectedSystemId) || filtered[0];

  rootEl.innerHTML = `
    <div class="toolbar">
      <input class="input grow" id="design-search" type="search" placeholder="搜索系统名称、策划规则、关键词..." value="${esc(state.designFilter.query)}" />
      <select class="select" id="design-cat">
        ${categories.map((c) => `<option value="${esc(c)}" ${c === state.designFilter.category ? "selected" : ""}>${c === "ALL" ? "全部分类" : esc(c)}</option>`).join("")}
      </select>
      <select class="select" id="design-stage">
        ${stages.map((st) => `<option value="${esc(st)}" ${st === state.designFilter.stage ? "selected" : ""}>${st === "ALL" ? "全部阶段" : esc(st)}</option>`).join("")}
      </select>
    </div>

    <div class="split-view">
      <div class="list-pane">
        ${filtered.length === 0 ? `<div class="kpi-sub" style="padding:10px">无匹配系统</div>` : filtered.map((s) => `
          <button class="list-row ${active?.id === s.id ? "active" : ""}" data-sys-id="${esc(s.id)}" type="button">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
              <strong>${esc(s.icon)} ${esc(s.name)}</strong>
              <span style="display:flex;gap:4px;align-items:center">
                <span class="stage-badge stage-${esc(s.effectiveStage)}">${esc(s.effectiveStage)}</span>
                ${renderBlockedBadge(s)}
              </span>
            </div>
            <div class="kpi-sub">${esc(s.category)} · 实盘素材 ${s.assetCountVerified}/${s.assetIds.length}</div>
          </button>
        `).join("")}
      </div>

      <div class="card">
        ${!active ? `<p>请选择左侧系统。</p>` : `
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;align-items:flex-start;margin-bottom:10px">
            <div>
              <h2 style="margin:0">${esc(active.icon)} ${esc(active.name)} <code>${esc(active.id)}</code></h2>
              <div class="kpi-sub" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:4px">
                <span>${esc(active.category)} · ${esc(active.statusTag)}</span>
                <span class="stage-badge stage-${esc(active.effectiveStage)}">${esc(active.effectiveStage)}</span>
                ${renderBlockedBadge(active)}
                ${renderManualAcceptancePill(active.manualAcceptance)}
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              <button class="btn btn-gold btn-sm" id="btn-design-handoff" type="button">📋 导出标准交接</button>
              <button class="btn btn-sm" id="btn-export-ai-ctx" type="button">📤 导出 AI 上下文 JSON</button>
              ${active.showcaseSceneId
                ? `<a class="btn btn-primary btn-sm" href="../showcase/index.html?launch=${encodeURIComponent(active.showcaseSceneId)}">▶ 在说明书试玩</a>`
                : `<span class="pill warn">DESIGN 阶段（未进试玩）</span>`}
            </div>
          </div>

          ${active.blocked ? `<div class="kanban-item" style="border-color:var(--red);margin-bottom:10px">🚫 <b>当前阻塞：</b>${esc(active.blockerReason || "存在阻塞")}</div>` : ""}
          <p style="font-size:0.88rem;color:var(--text)">${esc(active.designSummary)}</p>
          ${active.designSource ? `<p class="kpi-sub"><b>设计依据：</b><code>${esc(active.designSource)}</code></p>` : ""}
          ${active.initialResources ? `<p class="kpi-sub"><b>初始/试玩资源配置：</b>${esc(active.initialResources)}</p>` : ""}
          ${active.controls ? `<p class="kpi-sub"><b>操作方式：</b>${esc(active.controls)}</p>` : ""}

          <h3 style="margin-top:14px">交互流程（${active.interactionFlow.length} 步）</h3>
          ${active.interactionFlow.length === 0 ? `<div class="kpi-sub">当前处于总纲设计登记阶段，暂无细化交互步序。</div>` : `
            <ol style="padding-left:20px;font-size:0.84rem">
              ${active.interactionFlow.map((st) => `
                <li style="margin-bottom:6px">
                  <b>${esc(st.title)}</b> — ${esc(st.detail)}
                  ${st.triggerHint ? `<code>${esc(st.triggerHint)}</code>` : ""}
                </li>
              `).join("")}
            </ol>
          `}

          <h3 style="margin-top:14px">策划与经济规则（${active.rules.length} 条）</h3>
          <ul style="padding-left:20px;font-size:0.84rem;color:var(--muted)">
            ${active.rules.map((r) => `<li>${esc(r)}</li>`).join("")}
          </ul>

          <h3 style="margin-top:14px">关联生产任务（${active.tasks.length}）</h3>
          <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px">
            ${active.tasks.map((t) => `
              <div class="kanban-item">
                <b>${esc(t.title)}</b> · <code>${esc(t.ownerRole)}</code> · <span>${esc(t.status)}</span> ${renderBlockedBadge(t)}
                ${(t.blockerReason || t.blocker) ? `<div class="meta" style="color:var(--gold)">阻塞/备注：${esc(t.blockerReason || t.blocker)}</div>` : ""}
              </div>
            `).join("")}
          </div>

          <h3>关联素材（实盘 ${active.assetCountVerified} / ${active.assetIds.length}）</h3>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${active.assetIds.length === 0
              ? `<span class="kpi-sub">暂无独立绑定磁盘素材</span>`
              : active.assetIds.map((aid) => {
                  const asset = state.index.assets.find((a) => a.id === aid);
                  if (!asset) return "";
                  return `<button class="btn btn-sm ${asset.existsOnDisk ? "" : "btn-danger"}" data-jump-asset="${esc(asset.id)}" type="button">${esc(asset.name)} (${asset.existsOnDisk ? formatKb(asset.sizeBytes) : "MISSING"})</button>`;
                }).join("")}
          </div>
        `}
      </div>
    </div>
  `;

  document.getElementById("design-search")?.addEventListener("input", (e) => {
    state.designFilter.query = e.target.value;
    renderDesignLibrary();
  });
  document.getElementById("design-cat")?.addEventListener("change", (e) => {
    state.designFilter.category = e.target.value;
    renderDesignLibrary();
  });
  document.getElementById("design-stage")?.addEventListener("change", (e) => {
    state.designFilter.stage = e.target.value;
    renderDesignLibrary();
  });
  rootEl.querySelectorAll("[data-sys-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedSystemId = btn.dataset.sysId;
      renderDesignLibrary();
    });
  });
  rootEl.querySelectorAll("[data-jump-asset]").forEach((btn) => {
    btn.addEventListener("click", () => jumpToAsset(btn.dataset.jumpAsset));
  });
  document.getElementById("btn-design-handoff")?.addEventListener("click", () => {
    if (active) openHandoffModal(active.id);
  });
  document.getElementById("btn-export-ai-ctx")?.addEventListener("click", () => {
    if (!active) return;
    const payload = buildSystemAiContext(active);
    downloadJson(`${active.id}_ai_context.json`, payload);
    showToast(`已导出 ${active.id}_ai_context.json`);
  });
}

// =========================================================================
// 03 生产流水线
// =========================================================================
function renderPipeline() {
  const stages = state.index.meta.stages;
  const systems = state.index.systems.map(getEffectiveSystem);
  const sysById = new Map(systems.map((s) => [s.id, s]));
  const acceptedIds = new Set(systems.filter((s) => s.manualAcceptance === "ACCEPTED").map((s) => s.id));

  const tasks = state.index.pipelineTasks.map((t) => {
    if (acceptedIds.has(t.systemId) && t.stage === "REVIEW") {
      return { ...t, stage: "ACCEPTED", status: "OWNER_ACCEPTED", blocked: false, blockerReason: "", blocker: "" };
    }
    return t;
  });

  rootEl.innerHTML = `
    <div class="card" style="margin-bottom:14px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
      <div>
        <div class="kpi-sub">流水线阶段（严格 8 态，无虚假完成百分比）：<code>DESIGN → TECH_DESIGN → ASSETS → DEVELOPMENT → PLAYABLE → REVIEW → ACCEPTED → RELEASED</code></div>
        <div class="kpi-sub" style="margin-top:4px">阻塞状态由独立 <code>BLOCKED</code> 徽章标示，永不覆盖系统真实阶段。当前系统总数：<b>${systems.length}</b>。</div>
      </div>
      <button class="btn btn-gold btn-sm" id="pipe-open-handoff" type="button">📋 导出单任务标准交接</button>
    </div>
    <div class="kanban">
      ${stages.map((st) => {
        const colTasks = tasks.filter((t) => t.stage === st);
        const colSystems = systems.filter((s) => s.effectiveStage === st);
        return `
          <div class="kanban-col">
            <div class="kanban-head">
              <span class="stage-badge stage-${st}">${st}</span>
              <span class="kpi-sub">${colTasks.length} 任务 / ${colSystems.length} 系统</span>
            </div>
            ${colTasks.length === 0 ? `<div class="kpi-sub">暂无任务</div>` : colTasks.map((t) => {
              const sys = sysById.get(t.systemId);
              const isBlocked = Boolean(t.blocked || sys?.blocked);
              const reason = t.blockerReason || t.blocker || sys?.blockerReason || "";
              return `
                <div class="kanban-item">
                  <div style="display:flex;justify-content:space-between;gap:6px;align-items:flex-start">
                    <b>${esc(t.title)}</b>
                    ${isBlocked ? `<span class="pill danger">BLOCKED</span>` : ""}
                  </div>
                  <div class="meta">系统：<code>${esc(t.systemId)}</code> · 负责：${esc(t.assignee)}</div>
                  <div class="meta">状态：${esc(t.status)} · 验收：${renderManualAcceptancePill(sys?.manualAcceptance || "PENDING")}</div>
                  ${reason ? `<div class="meta" style="color:var(--gold)">阻塞/备注：${esc(reason)}</div>` : ""}
                </div>
              `;
            }).join("")}
          </div>
        `;
      }).join("")}
    </div>
  `;

  document.getElementById("pipe-open-handoff")?.addEventListener("click", () => openHandoffModal());
}

// =========================================================================
// 04 游戏开发进度表
// =========================================================================
function renderProgressTable() {
  const systems = state.index.systems.map(getEffectiveSystem);
  rootEl.innerHTML = `
    <div class="card" style="margin-bottom:12px">
      <div class="kpi-sub">所有 ${systems.length} 个一级系统仅展示真实 8 态阶段、独立 <code>BLOCKED</code> 阻塞标记、当前任务、实盘素材核验计数 (<code>X/Y</code>) 与项目负责人人工验收状态 (<code>PENDING / ACCEPTED / REJECTED</code>)，不使用任何估算百分比。</div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>系统</th>
            <th>分类</th>
            <th>当前真实阶段 / 阻塞</th>
            <th>当前任务</th>
            <th>阻塞 / 未开发项</th>
            <th>实盘素材</th>
            <th>负责人人工验收</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${systems.map((s) => {
            const primaryTask = s.tasks[0]?.title || "-";
            const blocker = s.blockerReason || s.tasks.map((t) => t.blockerReason || t.blocker).filter(Boolean)[0] || "无阻塞";
            return `
              <tr>
                <td><b>${esc(s.icon)} ${esc(s.name)}</b><br/><code>${esc(s.id)}</code></td>
                <td>${esc(s.category)}</td>
                <td>
                  <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center">
                    <span class="stage-badge stage-${esc(s.effectiveStage)}">${esc(s.effectiveStage)}</span>
                    ${renderBlockedBadge(s)}
                  </div>
                </td>
                <td>${esc(primaryTask)}</td>
                <td style="color:${blocker === "无阻塞" ? "var(--muted)" : "var(--gold)"}">${esc(blocker)}</td>
                <td><code>${s.assetCountVerified} / ${s.assetIds.length}</code></td>
                <td>
                  ${renderManualAcceptancePill(s.manualAcceptance)}
                  ${s.acceptedAt ? `<div class="kpi-sub">${esc(s.acceptedAt)}</div>` : ""}
                </td>
                <td style="white-space:nowrap">
                  <button class="btn btn-sm" data-jump-sys="${esc(s.id)}" type="button">策划档案</button>
                  <button class="btn btn-sm btn-gold" data-handoff-sys="${esc(s.id)}" type="button">📋 交接</button>
                </td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
  `;

  rootEl.querySelectorAll("[data-jump-sys]").forEach((btn) => {
    btn.addEventListener("click", () => jumpToSystem(btn.dataset.jumpSys));
  });
  rootEl.querySelectorAll("[data-handoff-sys]").forEach((btn) => {
    btn.addEventListener("click", () => openHandoffModal(btn.dataset.handoffSys));
  });
}

// =========================================================================
// 05 游戏素材库 (Real Three.js GLB preview + Audio + Image + Download)
// =========================================================================
async function mountGlbPreview(container, assetPath, controlsHost) {
  const THREE = await import("three");
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");

  const width = container.clientWidth || 520;
  const height = container.clientHeight || 320;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 200);
  camera.position.set(2.4, 1.8, 2.8);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 1.35));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
  dirLight.position.set(4, 6, 4);
  scene.add(dirLight);
  scene.add(new THREE.GridHelper(6, 12, 0x38bdf8, 0x1e3a5f));

  let modelGroup = new THREE.Group();
  scene.add(modelGroup);

  let mixer = null;
  let clips = [];
  let currentAction = null;
  let autoRotate = true;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let rotY = 0.5;
  let rotX = 0.25;
  let zoomDist = 3.2;

  const dom = renderer.domElement;
  dom.addEventListener("pointerdown", (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  });
  window.addEventListener("pointerup", () => { dragging = false; });
  dom.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    rotY += (e.clientX - lastX) * 0.012;
    rotX = Math.max(-0.9, Math.min(1.2, rotX + (e.clientY - lastY) * 0.01));
    lastX = e.clientX;
    lastY = e.clientY;
  });
  dom.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoomDist = Math.max(1.1, Math.min(9, zoomDist + e.deltaY * 0.0025));
  }, { passive: false });

  const loader = new GLTFLoader();
  loader.load(
    `../${assetPath}`,
    (gltf) => {
      modelGroup.add(gltf.scene);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.01);
      const scale = 1.8 / maxDim;
      gltf.scene.scale.setScalar(scale);
      gltf.scene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

      clips = gltf.animations || [];
      if (clips.length > 0) {
        mixer = new THREE.AnimationMixer(gltf.scene);
        currentAction = mixer.clipAction(clips[0]);
        currentAction.play();
      }
      controlsHost.innerHTML = `
        <button class="btn btn-sm" id="glb-toggle-rot" type="button">🔄 自动旋转: 开</button>
        ${clips.length > 0
          ? `<select class="select" id="glb-anim-select">${clips.map((c, idx) => `<option value="${idx}">${esc(c.name || `动画 #${idx + 1}`)}</option>`).join("")}</select>
             <button class="btn btn-sm btn-primary" id="glb-anim-toggle" type="button">⏸ 暂停动画</button>`
          : `<span class="kpi-sub">模型含 0 条内置骨骼动画（静态网格可拖拽 360° 检查）</span>`}
      `;
      document.getElementById("glb-toggle-rot")?.addEventListener("click", (e) => {
        autoRotate = !autoRotate;
        e.target.textContent = `🔄 自动旋转: ${autoRotate ? "开" : "关"}`;
      });
      document.getElementById("glb-anim-select")?.addEventListener("change", (e) => {
        const clip = clips[Number(e.target.value)];
        if (mixer && clip) {
          currentAction?.stop();
          currentAction = mixer.clipAction(clip);
          currentAction.play();
        }
      });
      document.getElementById("glb-anim-toggle")?.addEventListener("click", (e) => {
        if (!currentAction) return;
        currentAction.paused = !currentAction.paused;
        e.target.textContent = currentAction.paused ? "▶ 播放动画" : "⏸ 暂停动画";
      });
    },
    undefined,
    (err) => {
      controlsHost.innerHTML = `<span class="pill danger">GLB 加载失败: ${esc(err?.message || "未知错误")}</span>`;
    }
  );

  const clock = new THREE.Clock();
  let rafId = 0;
  let disposed = false;

  function animate() {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const dt = clock.getDelta();
    if (mixer) mixer.update(dt);
    if (autoRotate && !dragging) rotY += dt * 0.55;
    camera.position.set(
      Math.sin(rotY) * Math.cos(rotX) * zoomDist,
      Math.sin(rotX) * zoomDist + 0.6,
      Math.cos(rotY) * Math.cos(rotX) * zoomDist
    );
    camera.lookAt(0, 0.45, 0);
    renderer.render(scene, camera);
  }
  animate();

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    renderer.dispose();
  };
}

function renderAssetLibrary() {
  cleanupPreviews();
  const assets = state.index.assets;
  const q = state.assetFilter.query.trim().toLowerCase();
  const filtered = assets.filter((a) => {
    if (state.assetFilter.kind !== "ALL" && a.kind !== state.assetFilter.kind) return false;
    if (state.assetFilter.onlyMissing && a.existsOnDisk) return false;
    if (q && !`${a.name} ${a.path} ${a.kind}`.toLowerCase().includes(q)) return false;
    return true;
  });

  if (!state.selectedAssetId || !filtered.some((a) => a.id === state.selectedAssetId)) {
    state.selectedAssetId = filtered[0]?.id || assets[0]?.id || null;
  }
  const active = assets.find((a) => a.id === state.selectedAssetId) || filtered[0];

  rootEl.innerHTML = `
    <div class="grid-cards" style="margin-bottom:14px">
      ${state.index.assetPacks.map((pk) => `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong>📦 ${esc(pk.name)}</strong>
            <span class="pill ${pk.missingCount > 0 ? "warn" : "ok"}">${pk.verifiedCount} 实盘 / ${pk.missingCount} 缺失</span>
          </div>
          <div class="kpi-sub" style="margin:6px 0">${esc(pk.description)} · 总计 ${formatKb(pk.totalBytes)}</div>
          <button class="btn btn-sm" data-pack-id="${esc(pk.id)}" type="button">⬇ 导出素材包清单 JSON</button>
        </div>
      `).join("")}
    </div>

    <div class="toolbar">
      <input class="input grow" id="asset-search" type="search" placeholder="搜索文件名、路径..." value="${esc(state.assetFilter.query)}" />
      <select class="select" id="asset-kind">
        <option value="ALL" ${state.assetFilter.kind === "ALL" ? "selected" : ""}>全部类型</option>
        <option value="3D_MODEL" ${state.assetFilter.kind === "3D_MODEL" ? "selected" : ""}>3D 模型 (.glb)</option>
        <option value="AUDIO" ${state.assetFilter.kind === "AUDIO" ? "selected" : ""}>音频 (.mp3)</option>
        <option value="IMAGE" ${state.assetFilter.kind === "IMAGE" ? "selected" : ""}>图标贴图 (.png)</option>
        <option value="DATA" ${state.assetFilter.kind === "DATA" ? "selected" : ""}>数据配置 (.json)</option>
      </select>
      <label class="pill" style="cursor:pointer">
        <input id="asset-only-missing" type="checkbox" ${state.assetFilter.onlyMissing ? "checked" : ""} /> 仅看缺失 (MISSING)
      </label>
    </div>

    <div class="split-view">
      <div class="list-pane">
        ${filtered.length === 0 ? `<div class="kpi-sub" style="padding:10px">无匹配素材</div>` : filtered.map((a) => `
          <button class="list-row ${active?.id === a.id ? "active" : ""}" data-asset-id="${esc(a.id)}" type="button">
            <div style="display:flex;justify-content:space-between;gap:6px">
              <b>${esc(a.name)}</b>
              <span class="pill ${a.existsOnDisk ? "ok" : "danger"}">${a.existsOnDisk ? formatKb(a.sizeBytes) : "MISSING"}</span>
            </div>
            <div class="kpi-sub">${esc(a.kind)} · ${esc(a.path)}</div>
          </button>
        `).join("")}
      </div>

      <div class="card">
        ${!active ? `<p>请选择左侧素材。</p>` : `
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;align-items:center;margin-bottom:10px">
            <div>
              <h2 style="margin:0">${esc(active.name)}</h2>
              <div class="kpi-sub"><code>${esc(active.path)}</code> · ${esc(active.kind)} · ${active.existsOnDisk ? formatKb(active.sizeBytes) : "文件不存在于磁盘"}</div>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <span class="pill ${active.existsOnDisk ? "ok" : "danger"}">${esc(active.status)}</span>
              ${active.existsOnDisk
                ? `<a class="btn btn-primary btn-sm" href="../${esc(active.path)}" download="${esc(active.name)}">⬇ 下载原文件</a>`
                : `<span class="kpi-sub">缺失文件不可下载</span>`}
            </div>
          </div>

          <div id="asset-preview-host"></div>
          <div id="asset-preview-controls" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px"></div>

          <h3>关联游戏系统（${active.systemIds.length}）</h3>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${active.systemIds.length === 0
              ? `<span class="kpi-sub">暂无系统直接引用</span>`
              : active.systemIds.map((sid) => `<button class="btn btn-sm" data-jump-sys="${esc(sid)}" type="button">${esc(sid)}</button>`).join("")}
          </div>
        `}
      </div>
    </div>
  `;

  document.getElementById("asset-search")?.addEventListener("input", (e) => {
    state.assetFilter.query = e.target.value;
    renderAssetLibrary();
  });
  document.getElementById("asset-kind")?.addEventListener("change", (e) => {
    state.assetFilter.kind = e.target.value;
    renderAssetLibrary();
  });
  document.getElementById("asset-only-missing")?.addEventListener("change", (e) => {
    state.assetFilter.onlyMissing = e.target.checked;
    renderAssetLibrary();
  });
  rootEl.querySelectorAll("[data-asset-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedAssetId = btn.dataset.assetId;
      renderAssetLibrary();
    });
  });
  rootEl.querySelectorAll("[data-jump-sys]").forEach((btn) => {
    btn.addEventListener("click", () => jumpToSystem(btn.dataset.jumpSys));
  });
  rootEl.querySelectorAll("[data-pack-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pack = state.index.assetPacks.find((p) => p.id === btn.dataset.packId);
      if (!pack) return;
      const files = pack.assetIds.map((id) => state.index.assets.find((a) => a.id === id)).filter(Boolean);
      downloadJson(`${pack.id}.json`, { ...pack, files });
      showToast(`已导出 ${pack.name} 清单`);
    });
  });

  if (active) {
    const previewHost = document.getElementById("asset-preview-host");
    const controlsHost = document.getElementById("asset-preview-controls");
    if (!active.existsOnDisk) {
      previewHost.innerHTML = `<div class="kanban-item" style="border-color:var(--red);margin-bottom:10px">⚠️ 磁盘缺失文件：<code>${esc(active.path)}</code> 已被诚实标记为 <code>MISSING</code>，禁止伪造完成状态。</div>`;
    } else if (active.kind === "3D_MODEL") {
      previewHost.innerHTML = `<div class="preview-stage" id="glb-stage"><div class="kpi-sub" style="padding:14px">正在加载 3D 模型...</div></div>`;
      mountGlbPreview(document.getElementById("glb-stage"), active.path, controlsHost)
        .then((cleanup) => { state.previewCleanup = cleanup; });
    } else if (active.kind === "AUDIO") {
      previewHost.innerHTML = `
        <div class="card" style="background:var(--panel-alt);margin-bottom:10px">
          <div class="kpi-sub" style="margin-bottom:8px">真实音频试听（HTML5 Audio）：</div>
          <audio controls preload="metadata" style="width:100%" src="../${esc(active.path)}"></audio>
        </div>
      `;
    } else if (active.kind === "IMAGE") {
      previewHost.innerHTML = `
        <div class="card" style="background:var(--panel-alt);text-align:center;margin-bottom:10px">
          <img src="../${esc(active.path)}" alt="${esc(active.name)}" style="max-width:100%;max-height:300px;border-radius:8px;background:repeating-conic-gradient(#12283d 0% 25%, #0a1a2a 0% 50%) 50% / 16px 16px" />
        </div>
      `;
    } else {
      previewHost.innerHTML = `<pre id="json-preview" style="max-height:260px;overflow:auto;background:var(--panel-alt);padding:12px;border-radius:8px;font-size:0.78rem">读取中...</pre>`;
      fetch(`../${active.path}`)
        .then((r) => r.text())
        .then((txt) => {
          const pre = document.getElementById("json-preview");
          if (pre) pre.textContent = txt.slice(0, 6000) + (txt.length > 6000 ? "\n...(已截断预览，可点击上方下载完整文件)" : "");
        })
        .catch(() => {});
    }
  }
}

// =========================================================================
// 06 英语词库 (Lazy-loads ../showcase/wordLibrary1000.json)
// =========================================================================
async function ensureWordLibraryLoaded() {
  if (state.wordLib || state.wordLibLoading) return;
  state.wordLibLoading = true;
  try {
    const res = await fetch(state.index.wordLibraryMeta.path);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.wordLib = await res.json();
  } catch (err) {
    state.wordLibError = err?.message || "加载词库失败";
  } finally {
    state.wordLibLoading = false;
    if (state.activeModule === "words") renderWordLibrary();
  }
}

function renderWordLibrary() {
  if (!state.wordLib && !state.wordLibError) {
    rootEl.innerHTML = `<div class="card">正在按需懒加载 <code>../showcase/wordLibrary1000.json</code>（约 466 KB）...</div>`;
    ensureWordLibraryLoaded();
    return;
  }
  if (state.wordLibError) {
    rootEl.innerHTML = `<div class="card">加载词库失败：${esc(state.wordLibError)}</div>`;
    return;
  }

  const words = state.wordLib.words || [];
  const categories = ["ALL", ...new Set(words.map((w) => w.category))];
  const kinds = ["ALL", ...new Set(words.map((w) => w.bindingKind))];
  const q = state.wordFilter.query.trim().toLowerCase();

  const filtered = words.filter((w) => {
    if (state.wordFilter.category !== "ALL" && w.category !== state.wordFilter.category) return false;
    if (state.wordFilter.status !== "ALL" && w.status !== state.wordFilter.status) return false;
    if (state.wordFilter.kind !== "ALL" && w.bindingKind !== state.wordFilter.kind) return false;
    if (q && !`${w.en} ${w.word} ${w.zh} ${w.category} ${w.bindingKind}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const shown = filtered.slice(0, 120);

  rootEl.innerHTML = `
    <div class="card" style="margin-bottom:12px">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:center">
        <div>
          <strong>${esc(state.wordLib.meta?.name || "1000词分类开发词库")}</strong>
          <div class="kpi-sub">总词条 ${words.length} · 筛选命中 ${filtered.length}（展示前 ${shown.length} 条）</div>
        </div>
        <a class="btn btn-gold btn-sm" href="../showcase/gallery.html">📚 打开完整 3D 素材图鉴</a>
      </div>
    </div>

    <div class="toolbar">
      <input class="input grow" id="word-search" type="search" placeholder="搜索英文单词、中文释义..." value="${esc(state.wordFilter.query)}" />
      <select class="select" id="word-cat">
        ${categories.map((c) => `<option value="${esc(c)}" ${c === state.wordFilter.category ? "selected" : ""}>${c === "ALL" ? "全部分类" : esc(c)}</option>`).join("")}
      </select>
      <select class="select" id="word-status">
        <option value="ALL" ${state.wordFilter.status === "ALL" ? "selected" : ""}>全部状态</option>
        <option value="implemented" ${state.wordFilter.status === "implemented" ? "selected" : ""}>已实现 (implemented)</option>
        <option value="partial" ${state.wordFilter.status === "partial" ? "selected" : ""}>部分实现 (partial)</option>
        <option value="unimplemented" ${state.wordFilter.status === "unimplemented" ? "selected" : ""}>未实现 (unimplemented)</option>
      </select>
      <select class="select" id="word-kind">
        ${kinds.map((k) => `<option value="${esc(k)}" ${k === state.wordFilter.kind ? "selected" : ""}>${k === "ALL" ? "全部绑定方式" : esc(k)}</option>`).join("")}
      </select>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>#</th><th>单词</th><th>中文</th><th>分类</th><th>词性</th><th>实现状态</th><th>绑定方式</th><th>试玩</th></tr>
        </thead>
        <tbody>
          ${shown.map((w) => `
            <tr>
              <td><code>${w.id}</code></td>
              <td><b>${esc(w.en)}</b></td>
              <td>${esc(w.zh)}</td>
              <td>${esc(w.category)}</td>
              <td>${esc(w.pos)}</td>
              <td><span class="pill ${w.status === "implemented" ? "ok" : (w.status === "partial" ? "warn" : "danger")}">${esc(w.status)}</span></td>
              <td><code>${esc(w.bindingKind)}</code></td>
              <td>${w.status === "implemented" ? `<a class="btn btn-sm btn-primary" href="../showcase/index.html?launch=creation&expr=${encodeURIComponent(w.en)}">🪄 试造</a>` : "-"}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById("word-search")?.addEventListener("input", (e) => {
    state.wordFilter.query = e.target.value;
    renderWordLibrary();
  });
  document.getElementById("word-cat")?.addEventListener("change", (e) => {
    state.wordFilter.category = e.target.value;
    renderWordLibrary();
  });
  document.getElementById("word-status")?.addEventListener("change", (e) => {
    state.wordFilter.status = e.target.value;
    renderWordLibrary();
  });
  document.getElementById("word-kind")?.addEventListener("change", (e) => {
    state.wordFilter.kind = e.target.value;
    renderWordLibrary();
  });
}

// =========================================================================
// 07 世界地图与配置
// =========================================================================
function renderWorldConfig() {
  const wc = state.index.worldConfig;
  rootEl.innerHTML = `
    <div class="grid-cards">
      <div class="card"><div class="kpi-label">拓扑结构</div><div class="kpi-value">${esc(wc.topology)}</div><div class="kpi-sub">状态：${esc(wc.tuningStatus)}</div></div>
      <div class="card"><div class="kpi-label">世界尺寸</div><div class="kpi-value">${wc.width}×${wc.height}</div><div class="kpi-sub">单位：米 (约 60km 循环周长)</div></div>
      <div class="card"><div class="kpi-label">流式区块网格</div><div class="kpi-value">${wc.chunksX}×${wc.chunksZ}</div><div class="kpi-sub">每块 ${wc.chunkSize}m × ${wc.chunkSize}m</div></div>
      <div class="card"><div class="kpi-label">联机与出生岛</div><div class="kpi-value">${wc.maxPlayers} 人</div><div class="kpi-sub">主港 ${esc(wc.originIsland.id)} (${wc.originIsland.x}, ${wc.originIsland.z})</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2>四大海域分区（半径从中心起算）</h2>
        <svg viewBox="0 0 320 320" style="width:100%;max-width:300px;display:block;margin:8px auto">
          <circle cx="160" cy="160" r="145" fill="#0c1b36" stroke="#a78bfa" stroke-width="2" />
          <circle cx="160" cy="160" r="105" fill="#102c4e" stroke="#38bdf8" stroke-width="2" />
          <circle cx="160" cy="160" r="68" fill="#0f4c5c" stroke="#34d399" stroke-width="2" />
          <circle cx="160" cy="160" r="34" fill="#156b78" stroke="#fbbf24" stroke-width="2" />
          <circle cx="160" cy="154" r="5" fill="#fbbf24" />
          <text x="160" y="144" text-anchor="middle" fill="#fef3c7" font-size="10">阳光岛 (0,-54)</text>
          <text x="160" y="294" text-anchor="middle" fill="#c4b5fd" font-size="10">月影无尽渊 6144m</text>
          <text x="160" y="253" text-anchor="middle" fill="#7dd3fc" font-size="10">狂风怒涛洋 3600m</text>
          <text x="160" y="216" text-anchor="middle" fill="#6ee7b7" font-size="10">翡翠珊瑚海 2304m</text>
        </svg>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
          ${wc.zones.map((z) => `
            <div class="kanban-item">
              <b>${esc(z.name)}</b> <code>${esc(z.id)}</code> · 半径 <b>${z.radiusM}m</b>
              <div class="meta">${esc(z.theme)}</div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <h2>关键岛屿与坐标规范</h2>
        <h3>核心岛屿定义</h3>
        <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:14px">
          ${wc.islands.map((isl) => `
            <div class="kanban-item">
              <b>${esc(isl.name)}</b> <code>${esc(isl.id)}</code> (${esc(isl.x)}, ${esc(isl.z)})
              <div class="meta">${esc(isl.role)}</div>
            </div>
          `).join("")}
        </div>
        <h3>坐标与流式加载规则</h3>
        <ul style="padding-left:20px;font-size:0.84rem;color:var(--muted)">
          ${wc.coordinateRules.map((r) => `<li>${esc(r)}</li>`).join("")}
        </ul>
      </div>
    </div>
  `;
}

// =========================================================================
// 08 玩法体验中心
// =========================================================================
function getPendingForSystem(systemId) {
  return (state.pendingUpdates || []).filter(
    (item) => item.status !== "done" && item.systemId === systemId
  );
}

function getSystemDisplayName(systemId) {
  const sys = state.index?.systems?.find((s) => s.id === systemId);
  return sys ? `${sys.icon} ${sys.name}` : systemId;
}

function formatPendingChineseText(item) {
  const sysLabel = getSystemDisplayName(item.systemId);
  return [
    `【待更新内容｜${item.priority}】${item.title}`,
    `关联系统：${sysLabel} (${item.systemId})`,
    `更新要求：`,
    item.content,
  ].join("\n");
}

function buildPendingGoalLine(item) {
  return `[${item.priority}] ${item.title}：${item.content}`;
}

function renderPlaytestCenter() {
  const scenes = state.index.showcaseScenes;
  const activePendingCount = (state.pendingUpdates || []).filter((x) => x.status !== "done").length;

  rootEl.innerHTML = `
    <div class="card" style="margin-bottom:14px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
      <div>
        <strong>🎮 玩法体验中心 · 未闭环标注已联动</strong>
        <div class="kpi-sub">以下卡片自动同步「11 待更新内容事项」（当前共 ${activePendingCount} 项待更新），一眼看清哪些玩法还没做完。</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <a class="btn btn-sm btn-gold" href="../showcase/terrain-library.html">🏝️ 可视化地貌素材库</a>
        <button class="btn btn-sm btn-gold" id="btn-playtest-add-pending" type="button">➕ 添加待更新内容</button>
        <button class="btn btn-sm btn-primary" id="btn-playtest-open-pending" type="button">📝 管理全部待更新 (${activePendingCount})</button>
      </div>
    </div>

    <div id="playtest-embed-host">
      ${state.playtestEmbedUrl ? `
        <div class="iframe-wrap">
          <div class="iframe-bar">
            <strong>🎮 内嵌试玩预览：${esc(state.playtestEmbedTitle)}</strong>
            <div style="display:flex;gap:8px">
              <a class="btn btn-sm btn-gold" href="${esc(state.playtestEmbedUrl)}" target="_blank" rel="noopener">新标签打开</a>
              <button class="btn btn-sm btn-danger" id="btn-close-embed" type="button">✖ 关闭并释放资源</button>
            </div>
          </div>
          <iframe id="studio-playtest-iframe" src="${esc(state.playtestEmbedUrl)}" allow="pointer-lock; fullscreen; autoplay" title="Playtest Preview"></iframe>
        </div>
      ` : ""}
    </div>

    <div class="grid-cards">
      ${scenes.map((sc) => {
        const pendings = getPendingForSystem(sc.id);
        const topPrio = pendings[0]?.priority || "";
        const onlyP2 = pendings.length > 0 && !pendings.some((p) => p.priority === "P0" || p.priority === "P1");
        return `
        <div class="card" style="${pendings.length ? "border-color:rgba(248,113,113,0.48)" : (sc.priority ? "border-color:rgba(251,191,36,0.55)" : "")}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">
            <strong>${esc(sc.icon)} ${esc(sc.title)}</strong>
            <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">
              ${pendings.length ? `<span class="prio-pill prio-${esc(topPrio)}">🚧 待更新 ${pendings.length}</span>` : ""}
              <span class="pill ${sc.status === "PLAYABLE" ? "ok" : "warn"}">${esc(sc.status)}</span>
            </div>
          </div>
          <div class="kpi-sub">${esc(sc.category)}</div>
          <p style="font-size:0.82rem;color:var(--muted);margin:8px 0">${esc(sc.summary)}</p>
          <div class="kpi-sub" style="margin-bottom:8px">操作：${esc(sc.controls)}</div>
          ${sc.unimplementedNotes ? `<div class="kpi-sub" style="color:var(--red);margin-bottom:8px">⚠️ ${esc(sc.unimplementedNotes)}</div>` : ""}
          ${pendings.length ? `
            <div class="playtest-pending-box ${onlyP2 ? "only-p2" : ""}">
              <div class="playtest-pending-head">
                <span>🚧 待更新内容（未闭环 · ${pendings.length} 项）</span>
                <button class="btn btn-sm" data-goto-pending-sys="${esc(sc.id)}" type="button" style="padding:2px 7px;font-size:0.7rem">去编辑/交接</button>
              </div>
              ${pendings.map((p) => `
                <div class="playtest-pending-item">
                  <span class="prio-pill prio-${esc(p.priority)}" style="padding:0 6px;font-size:0.66rem;min-width:26px">${esc(p.priority)}</span>
                  <strong>${esc(p.title)}</strong>：${esc(p.content.length > 66 ? `${p.content.slice(0, 66)}…` : p.content)}
                </div>
              `).join("")}
            </div>
          ` : ""}
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            <a class="btn btn-sm btn-primary" href="${esc(sc.showcaseUrl)}">📖 说明书试玩</a>
            <a class="btn btn-sm btn-green" href="${esc(sc.gameUrl)}">▶ 直进游戏</a>
            <button class="btn btn-sm" data-embed-url="${esc(sc.gameUrl)}" data-embed-title="${esc(sc.title)}" type="button">◫ 内嵌预览</button>
          </div>
        </div>
      `;
      }).join("")}
    </div>
  `;

  document.getElementById("btn-playtest-add-pending")?.addEventListener("click", () => {
    state.pendingAddOpen = true;
    state.pendingFilter.systemId = "ALL";
    setModule("pending");
  });
  document.getElementById("btn-playtest-open-pending")?.addEventListener("click", () => {
    state.pendingFilter.systemId = "ALL";
    setModule("pending");
  });
  rootEl.querySelectorAll("[data-goto-pending-sys]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.pendingFilter.systemId = btn.dataset.gotoPendingSys || "ALL";
      state.pendingFilter.status = "pending";
      setModule("pending");
    });
  });

  document.getElementById("btn-close-embed")?.addEventListener("click", () => {
    state.playtestEmbedUrl = null;
    state.playtestEmbedTitle = "";
    renderPlaytestCenter();
  });
  rootEl.querySelectorAll("[data-embed-url]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.playtestEmbedUrl = btn.dataset.embedUrl;
      state.playtestEmbedTitle = btn.dataset.embedTitle;
      renderPlaytestCenter();
    });
  });
}

// =========================================================================
// 09 BUG与人工验收
// =========================================================================
function renderBugsAndAcceptance() {
  const systems = state.index.systems.map(getEffectiveSystem);
  const allBugs = [...state.index.bugs, ...state.customBugs];

  rootEl.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:center;margin-bottom:10px">
          <h2 style="margin:0">🛡️ 项目负责人专用实机验收面板</h2>
          <button class="btn btn-sm btn-gold" id="btn-export-acceptance" type="button">⬇ 导出 acceptance_snapshot.json</button>
        </div>
        <label class="kanban-item" style="display:flex;align-items:center;gap:10px;cursor:pointer;margin-bottom:12px;border-color:${state.ownerUnlocked ? "var(--green)" : "var(--gold)"}">
          <input id="owner-unlock-toggle" type="checkbox" ${state.ownerUnlocked ? "checked" : ""} />
          <span><b>负责人身份确认</b>（必须由项目负责人本人在真机/桌面实操验证后解锁，方可修改 <code>manualAcceptance</code>：<code>PENDING / ACCEPTED / REJECTED</code>）</span>
        </label>

        <div style="display:flex;flex-direction:column;gap:6px;max-height:520px;overflow-y:auto">
          ${systems.map((s) => `
            <div class="kanban-item" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px">
              <div style="flex:1 1 260px">
                <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
                  <b>${esc(s.icon)} ${esc(s.name)}</b>
                  <span class="stage-badge stage-${esc(s.effectiveStage)}">${esc(s.effectiveStage)}</span>
                  ${renderBlockedBadge(s)}
                  ${renderManualAcceptancePill(s.manualAcceptance)}
                </div>
                <div class="meta">${s.manualAcceptance === "ACCEPTED"
                  ? `✅ 已验收于 ${esc(s.acceptedAt || "")}`
                  : (s.manualAcceptance === "REJECTED" ? `❌ 已驳回（${esc(s.acceptedAt || "")}）` : "⏳ 待负责人实机确认")}</div>
                ${s.blockerReason ? `<div class="meta" style="color:var(--gold)">阻塞：${esc(s.blockerReason)}</div>` : ""}
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:4px">
                <button
                  class="btn btn-sm btn-green"
                  data-set-acceptance="${esc(s.id)}"
                  data-status="ACCEPTED"
                  ${state.ownerUnlocked ? "" : "disabled"}
                  type="button"
                >ACCEPTED</button>
                <button
                  class="btn btn-sm btn-danger"
                  data-set-acceptance="${esc(s.id)}"
                  data-status="REJECTED"
                  ${state.ownerUnlocked ? "" : "disabled"}
                  type="button"
                >REJECTED</button>
                <button
                  class="btn btn-sm"
                  data-set-acceptance="${esc(s.id)}"
                  data-status="PENDING"
                  ${state.ownerUnlocked ? "" : "disabled"}
                  type="button"
                >PENDING</button>
              </div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <h2>🐞 BUG 与工程缺口追踪（${allBugs.length} 项）</h2>
        <div class="toolbar" style="margin-top:8px">
          <input class="input grow" id="new-bug-title" placeholder="登记新 BUG 描述（本地持久化）..." />
          <select class="select" id="new-bug-sev">
            <option value="P0">P0</option>
            <option value="P1">P1</option>
            <option value="P2">P2</option>
          </select>
          <button class="btn btn-sm btn-primary" id="btn-add-bug" type="button">+ 登记</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:460px;overflow-y:auto">
          ${allBugs.map((b) => `
            <div class="kanban-item">
              <div style="display:flex;justify-content:space-between;gap:6px">
                <strong><code>${esc(b.id)}</code> [${esc(b.severity)}]</strong>
                <span class="pill ${String(b.status).startsWith("OPEN") || b.status === "BLOCKED" ? "danger" : "ok"}">${esc(b.status)}</span>
              </div>
              <div style="margin-top:4px">${esc(b.summary)}</div>
              <div class="meta">模块：${esc(b.module || b.systemId)} · 来源：${esc(b.source || "Studio")}</div>
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `;

  document.getElementById("owner-unlock-toggle")?.addEventListener("change", (e) => {
    state.ownerUnlocked = e.target.checked;
    renderBugsAndAcceptance();
  });

  rootEl.querySelectorAll("[data-set-acceptance]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.ownerUnlocked) return;
      const sid = btn.dataset.setAcceptance;
      const status = btn.dataset.status;
      if (status === "PENDING") {
        delete state.acceptanceMap[sid];
        showToast(`已重置 ${sid} 为 PENDING`);
      } else {
        state.acceptanceMap[sid] = {
          manualAcceptance: status,
          ownerAccepted: status === "ACCEPTED",
          acceptedAt: new Date().toISOString().slice(0, 19).replace("T", " "),
        };
        showToast(`已标记 ${sid} 为 ${status}`);
      }
      saveJsonStorage(ACCEPTANCE_STORAGE_KEY, state.acceptanceMap);
      renderBugsAndAcceptance();
    });
  });

  document.getElementById("btn-export-acceptance")?.addEventListener("click", () => {
    const systemsSnap = state.index.systems.map(getEffectiveSystem).map((s) => ({
      id: s.id,
      name: s.name,
      stage: s.effectiveStage,
      blocked: s.blocked,
      blockerReason: s.blockerReason,
      manualAcceptance: s.manualAcceptance,
      ownerAccepted: s.ownerAccepted,
      acceptedAt: s.acceptedAt,
      acceptanceEvidence: s.acceptanceEvidence,
    }));
    downloadJson("acceptance_snapshot.json", {
      exportedAt: new Date().toISOString(),
      gitSha: state.index.meta.gitSha,
      systems: systemsSnap,
      customBugs: state.customBugs,
    });
    showToast("已导出 acceptance_snapshot.json");
  });

  document.getElementById("btn-add-bug")?.addEventListener("click", () => {
    const input = document.getElementById("new-bug-title");
    const sev = document.getElementById("new-bug-sev")?.value || "P1";
    const summary = (input?.value || "").trim();
    if (!summary) return;
    state.customBugs.unshift({
      id: `STUDIO-BUG-${Date.now().toString().slice(-4)}`,
      severity: sev,
      module: "playtest",
      systemId: "full_game",
      status: "OPEN",
      summary,
      source: "Studio Manual Log",
    });
    saveJsonStorage(CUSTOM_BUGS_STORAGE_KEY, state.customBugs);
    showToast("已登记新 BUG");
    renderBugsAndAcceptance();
  });
}

// =========================================================================
// 10 版本与效率监控
// =========================================================================
function renderMonitor() {
  const m = state.index.meta;
  const v = state.index.version || {};
  const p = state.index.project || {};
  const pctUsed = Math.min(100, +((m.wechatStaticKb / m.wechatBudgetKb) * 100).toFixed(1));
  const systems = state.index.systems;

  rootEl.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <h2>📦 《疯狂捉英鱼 / Crazy EngFish》版本与微信 4MB 红线监控</h2>
        <div class="kpi-sub" style="margin-bottom:6px">
          分支：<code>${esc(v.gitBranch || m.gitBranch)}</code> · SHA：<code>${esc(v.gitSha || m.gitSha)}</code> (<code>${esc(v.gitFullSha || m.gitFullSha)}</code>)
        </div>
        <div class="kpi-sub" style="margin-bottom:8px">
          私仓：<code>${esc(v.privateRepo || "yehe0401-dot/crazy-fishing-world")}</code> · 公开试玩仓：<code>${esc(v.publicPlayRepo || "UNKNOWN")}</code> · 最新已批版：<code>${esc(v.latestApprovedVersion || "UNKNOWN")}</code>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:0.86rem">
          <b>微信静态包预算使用</b>
          <b>${m.wechatStaticKb} KB / ${m.wechatBudgetKb} KB (${pctUsed}%)</b>
        </div>
        <div class="gauge-track">
          <div class="gauge-fill ${pctUsed > 90 ? "warn" : ""}" style="width:${pctUsed}%"></div>
        </div>
        <div class="kpi-sub">
          文件数：${m.wechatFileCount}（不含 <code>studio/</code> 与 <code>showcase/</code>）·
          src: ${m.wechatBucketsKb.src} KB · assets: ${m.wechatBucketsKb.assets} KB · vendor: ${m.wechatBucketsKb.vendor} KB · root: ${m.wechatBucketsKb.root} KB
        </div>
      </div>

      <div class="card">
        <h2>🤖 AI 协同角色分工板（GPT / Ant / Gemini）</h2>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
          ${Object.entries(p.aiRoles || m.aiRoles || {}).map(([role, desc]) => `
            <div class="kanban-item">
              <strong>${esc(role)}</strong> — ${esc(desc)}
            </div>
          `).join("")}
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2>⚡ 单任务标准交接与最小上下文复制器（AI 提效）</h2>
        <p class="kpi-sub">推荐直接导出 <b>00–12 标准交接 Markdown</b>（含永久规范、当前版本、单系统任务、阻塞与关联素材），避免 AI 重复读取全仓历史日志。</p>
        <div class="toolbar">
          <select class="select grow" id="mon-sys-select">
            ${systems.map((s) => `<option value="${esc(s.id)}">${esc(s.icon)} ${esc(s.name)} (${esc(s.id)})</option>`).join("")}
          </select>
          <button class="btn btn-gold" id="mon-open-handoff" type="button">📋 导出单任务标准交接</button>
          <button class="btn btn-primary" id="mon-copy-ctx" type="button">复制 JSON</button>
          <button class="btn" id="mon-dl-ctx" type="button">下载 JSON</button>
        </div>
      </div>

      <div class="card">
        <h2>📝 最近交付记录与决策（${state.index.decisions.length} 项决策）</h2>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto">
          ${(m.recentHandoffs || []).map((h) => `
            <div class="kanban-item">
              <b>${esc(h.id)}</b> [${esc(h.owner)} · ${esc(h.status)}]
              <div class="meta">${esc(h.title)}</div>
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `;

  document.getElementById("mon-open-handoff")?.addEventListener("click", () => {
    const sid = document.getElementById("mon-sys-select")?.value;
    openHandoffModal(sid);
  });
  document.getElementById("mon-copy-ctx")?.addEventListener("click", () => {
    const sid = document.getElementById("mon-sys-select")?.value;
    const sys = systems.find((s) => s.id === sid);
    if (!sys) return;
    copyText(JSON.stringify(buildSystemAiContext(sys), null, 2), `已复制 ${sys.id} 上下文 JSON`);
  });
  document.getElementById("mon-dl-ctx")?.addEventListener("click", () => {
    const sid = document.getElementById("mon-sys-select")?.value;
    const sys = systems.find((s) => s.id === sid);
    if (!sys) return;
    downloadJson(`${sys.id}_ai_context.json`, buildSystemAiContext(sys));
  });
}

// =========================================================================
// 00-12 标准单任务交接导出器 (CRAZY_ENGFISH_HANDOFF_STANDARD_V2)
// =========================================================================
function generateHandoffMarkdown(systemId, taskId, customGoal) {
  const idx = state.index;
  const p = idx.project || {};
  const v = idx.version || {};
  const rawSys = idx.systems.find((s) => s.id === systemId) || idx.systems[0];
  const sys = getEffectiveSystem(rawSys);
  const sysTasks = (idx.pipelineTasks || []).filter((t) => t.systemId === sys.id);
  const selectedTask = sysTasks.find((t) => t.id === taskId) || sysTasks[0] || null;
  const goalText = (customGoal || "").trim() || selectedTask?.title || `${sys.name}（${sys.id}）核心任务`;

  const linkedAssets = (sys.assetIds || [])
    .map((aid) => idx.assets.find((a) => a.id === aid))
    .filter(Boolean);
  const linkedKinds = new Set(linkedAssets.map((a) => a.kind));
  const relatedPacks = (idx.assetPacks || []).filter((pk) => linkedKinds.has(pk.kind));

  const devRulesText = p.developmentEfficiencyV2 || "# DEVELOPMENT_EFFICIENCY_V2\n（请先阅读 AGENTS.md）";
  const aiRolesLines = Object.entries(p.aiRoles || {}).map(([k, val]) => `- **${k}**：${val}`).join("\n");
  const headingsText = (idx.meta?.designMasterHeadings || [])
    .filter((h) => h.level <= 2)
    .map((h) => `- ${h.title}`)
    .join("\n");
  const permanentDecisionsText = (p.permanentDecisions || []).map((d) => `- ${d}`).join("\n");

  const sysBugs = [...(sys.bugs || []), ...(state.customBugs || []).filter((b) => b.systemId === sys.id)];
  const relevantDecisions = (idx.decisions || []).filter((d) => {
    const hay = `${d.id} ${d.title} ${d.summary}`.toLowerCase();
    return d.status === "APPROVED"
      || hay.includes(sys.id.toLowerCase())
      || hay.includes(sys.name.toLowerCase())
      || (sys.blockerReason && sys.blockerReason.includes(d.id));
  });
  const decisionList = (relevantDecisions.length > 0 ? relevantDecisions : idx.decisions || []).slice(0, 10);

  const allowedFiles = sys.sourceFiles?.length ? sys.sourceFiles.map((f) => `\`${f}\``).join("、") : "（按当前系统对应模块范围核定）";
  const packList = relatedPacks.length ? relatedPacks.map((pk) => `\`${pk.id}\` (${pk.name})`).join("、") : "无额外绑定素材包";
  const isDesignOnly = sys.stage === "DESIGN";

  const lines = [
    `# 《${p.name || "疯狂捉英鱼 / Crazy EngFish"}》单任务标准交接单（${sys.id}）`,
    ``,
    `## 00｜永久开发规范`,
    devRulesText,
    ``,
    `## 01｜项目身份及AI分工`,
    `- **项目名称**：《${p.name || "疯狂捉英鱼 / Crazy EngFish"}》`,
    `- **口号**：${p.slogan || "Catch Words, Catch Worlds!"}`,
    `- **核心理念**：${p.core || "通过捕鱼获得英语，通过英语创造世界。"}`,
    `- **项目定位**：${p.positioning || "全年龄海洋开放世界、英语学习、岛屿经营与玩家自由创造。"}`,
    `- **目标平台**：${(p.platforms || ["Web", "微信小游戏"]).join(" / ")}`,
    `- **开发台入口**：\`${p.studioEntry || "studio/index.html"}\``,
    `- **历史工程批次**：${(p.engineeringHistory || []).join(" → ")}`,
    aiRolesLines,
    ``,
    `## 02｜游戏开发总纲索引`,
    `- **最高设计纲领**：\`GAME_DESIGN_MASTER.md\``,
    `- **工程架构总纲**：\`docs/architecture/GAME_ENGINEERING_ARCHITECTURE.md\``,
    `- **本系统所属总纲依据**：\`${sys.designSource || "GAME_DESIGN_MASTER.md"}\``,
    headingsText || "- （详见 GAME_DESIGN_MASTER.md）",
    ``,
    `## 03｜永久设计决策`,
    permanentDecisionsText,
    ``,
    `## 04｜当前版本快照`,
    `- **Git 分支**：\`${v.gitBranch || "UNKNOWN"}\``,
    `- **Git SHA**：\`${v.gitSha || "UNKNOWN"}\` (\`${v.gitFullSha || "UNKNOWN"}\`)`,
    `- **微信静态包体**：${v.wechatStaticKb ?? "UNKNOWN"} KB / ${v.wechatBudgetKb ?? 4096} KB（\`studio/\` 占 0 KB）`,
    `- **源码私仓**：\`${v.privateRepo || "yehe0401-dot/crazy-fishing-world"}\``,
    `- **公开试玩仓**：\`${v.publicPlayRepo || "UNKNOWN"}\` (${v.publicPlayUrl || "UNKNOWN"})`,
    `- **开发台地址**：\`${v.studioUrl || "studio/index.html"}\``,
    `- **说明书地址**：\`${v.showcaseUrl || "showcase/index.html"}\``,
    `- **最近已批准正式版**：\`${v.latestApprovedVersion || "UNKNOWN"}\``,
    `- **索引生成时间**：\`${v.generatedAt || "UNKNOWN"}\``,
    ``,
    `## 05｜本次唯一任务`,
    `- **目标系统**：${sys.icon || ""} ${sys.name}（\`${sys.id}\` · ${sys.category}）`,
    `- **关联任务 ID**：\`${selectedTask ? selectedTask.id : "CUSTOM_TASK"}\`（负责人：${selectedTask?.assignee || "Gemini / Ant"}）`,
    `- **唯一任务目标**：${goalText}`,
    `- **允许修改范围**：仅限本系统相关模块（${allowedFiles}）及对应测试/交接配置；关联素材包：${packList}`,
    `- **严禁修改范围**：严禁触碰 \`main\` 分支、严禁自动合并或擅自发布、严禁改动无关系统、严禁将 \`studio/\` 写入 \`sw.js\` 或微信 4MB 包、严禁擅自批准 \`PENDING\` 经济数值`,
    ``,
    `## 06｜真实开发成果`,
    isDesignOnly
      ? `- 当前系统处于 \`DESIGN\` 阶段（总纲已登记，尚未进入开发实现），禁止标为 \`PLAYABLE\`。`
      : `- **现有实现摘要**：${sys.designSummary || "暂无"}`,
    !isDesignOnly && sys.controls ? `- **已接入操作**：${sys.controls}` : null,
    !isDesignOnly && sys.showcaseSceneId ? `- **说明书预览入口**：\`showcase/index.html?launch=${sys.showcaseSceneId}\`` : null,
    sys.rules?.length ? `- **已登记规则数**：${sys.rules.length} 条（交互步序 ${sys.interactionFlow?.length || 0} 步）` : null,
    ``,
    `## 07｜问题及阻塞`,
    `- **系统独立阻塞状态**：\`blocked = ${sys.blocked}\``,
    sys.blocked ? `- **阻塞原因**：${sys.blockerReason || "存在阻塞"}` : `- **阻塞原因**：无`,
    sysBugs.length > 0
      ? sysBugs.map((b) => `- \`${b.id}\` [${b.severity} / ${b.status}]：${b.summary}`).join("\n")
      : `- 当前系统无额外已登记 BUG`,
    ``,
    `## 08｜关联素材`,
    linkedAssets.length > 0
      ? linkedAssets.map((a) => `- \`${a.path}\` (${a.kind} · ${a.existsOnDisk ? `${(a.sizeBytes / 1024).toFixed(1)} KB` : "0 KB"} · **${a.status}**)`)
        .join("\n")
      : `- 当前系统无直接绑定的磁盘素材（实盘已验证 ${sys.assetCountVerified}/${sys.assetIds.length}）`,
    ``,
    `## 09｜生产进度及验收`,
    `- **真实生产阶段（stage）**：\`${sys.effectiveStage}\`（独立于阻塞状态）`,
    `- **独立阻塞标记（blocked）**：\`${sys.blocked}\`${sys.blockerReason ? ` — ${sys.blockerReason}` : ""}`,
    `- **负责人人工验收（manualAcceptance）**：\`${sys.manualAcceptance}\`${sys.acceptedAt ? `（${sys.acceptedAt}）` : ""}`,
    `- **已核验自动化/实机证据（acceptanceEvidence）**：${sys.acceptanceEvidence?.length ? sys.acceptanceEvidence.map((e) => `\n  - ${e}`).join("") : "暂无（待验证）"}`,
    sys.qaChecklist?.length
      ? `- **实机验收清单（${sys.qaChecklist.length} 项）**：\n${sys.qaChecklist.map((q, i) => `  ${i + 1}. ${q}`).join("\n")}`
      : `- **实机验收清单**：待补充`,
    ``,
    `## 10｜最新决策`,
    decisionList.map((d) => `- \`${d.id}\` [${d.status}] **${d.title}**：${d.summary}`).join("\n"),
    ``,
    `## 11｜下一步工作`,
    sys.blocked
      ? `1. 优先解除阻塞：${sys.blockerReason}`
      : (isDesignOnly
          ? `1. 由 Ant/GPT 完成 \`${sys.id}\` 的 \`TECH_DESIGN\` 拆解与接口契约后，再移交 Gemini 实施开发。`
          : `1. 按 \`${sys.id}\` 唯一任务目标完成最小闭环修改与回归验证，并输出 \`【以下内容需要您进行实机测试】\` 清单。`),
    `2. 严守 90s shell / 120s 浏览器超时与微信 4MB 红线，完成后重建索引并跑通门禁。`,
    ``,
    `## 12｜交接完成检查`,
    `- [ ] 已确认 00–12 十三节完整且版本快照真实（无伪造 SHA/FPS/包体）`,
    `- [ ] 已确认本次仅聚焦单个系统（\`${sys.id}\`）与单个明确任务`,
    `- [ ] 已确认 \`stage\` 与 \`blocked\` 分离，未将 \`DESIGN\` 系统误标为 \`PLAYABLE\``,
    `- [ ] 已确认 \`studio/\` 在 \`sw.js\` 与微信 4MB 静态包中仍占 0 字节`,
  ];

  return lines.filter((item) => item !== null).join("\n");
}

function openHandoffModal(preselectSystemId = null, preselectTaskId = null, prefillCustomGoal = "") {
  const modal = document.getElementById("handoff-modal");
  const sysSelect = document.getElementById("handoff-sys-select");
  const taskSelect = document.getElementById("handoff-task-select");
  const customInput = document.getElementById("handoff-custom-goal");
  const previewEl = document.getElementById("handoff-md-preview");
  const statsEl = document.getElementById("handoff-stats-info");
  if (!modal || !sysSelect || !taskSelect || !previewEl) return;

  const systems = state.index.systems.map(getEffectiveSystem);
  sysSelect.innerHTML = systems.map((s) => (
    `<option value="${esc(s.id)}">${esc(s.icon)} ${esc(s.name)} [${esc(s.effectiveStage)}${s.blocked ? " · BLOCKED" : ""}] (${esc(s.id)})</option>`
  )).join("");

  const targetSysId = preselectSystemId && systems.some((s) => s.id === preselectSystemId)
    ? preselectSystemId
    : (state.selectedSystemId || systems[0]?.id);
  if (targetSysId) sysSelect.value = targetSysId;

  const populateTasks = () => {
    const sid = sysSelect.value;
    const tasks = (state.index.pipelineTasks || []).filter((t) => t.systemId === sid);
    taskSelect.innerHTML = [
      ...tasks.map((t) => `<option value="${esc(t.id)}">[${esc(t.stage)}] ${esc(t.title)}</option>`),
      `<option value="__CUSTOM__">✏️ 自定义单行任务目标...</option>`,
    ].join("");
    if (prefillCustomGoal) {
      taskSelect.value = "__CUSTOM__";
    } else if (preselectTaskId && tasks.some((t) => t.id === preselectTaskId)) {
      taskSelect.value = preselectTaskId;
    }
  };

  const refreshPreview = () => {
    const sid = sysSelect.value;
    const tid = taskSelect.value;
    const goal = customInput ? customInput.value : "";
    const md = generateHandoffMarkdown(sid, tid, goal);
    previewEl.value = md;
    if (statsEl) {
      statsEl.textContent = `当前系统：${sid} · 字数：${md.length} 字符（已包含 00–12 全部十三节）`;
    }
  };

  populateTasks();
  if (customInput) customInput.value = prefillCustomGoal || "";
  refreshPreview();

  sysSelect.onchange = () => {
    populateTasks();
    refreshPreview();
  };
  taskSelect.onchange = () => {
    if (taskSelect.value === "__CUSTOM__" && customInput && !customInput.value.trim()) {
      customInput.focus();
    }
    refreshPreview();
  };
  if (customInput) {
    customInput.oninput = refreshPreview;
  }

  modal.classList.remove("hidden");
}

// =========================================================================
// 11 待更新内容事项（P0→P3 排序 · 在线编辑中文 · 一键复制中文/标准交接 · 联动体验中心）
// =========================================================================
function renderPendingUpdates() {
  const systems = state.index.systems.map(getEffectiveSystem);
  const allItems = state.pendingUpdates || [];
  const pendingItems = allItems.filter((x) => x.status !== "done");
  const p0Count = pendingItems.filter((x) => x.priority === "P0").length;
  const p1Count = pendingItems.filter((x) => x.priority === "P1").length;
  const p2Count = pendingItems.filter((x) => x.priority === "P2").length;
  const doneCount = allItems.filter((x) => x.status === "done").length;

  const { query, priority, systemId, status } = state.pendingFilter;
  const q = (query || "").trim().toLowerCase();
  const filtered = allItems.filter((item) => {
    if (priority !== "ALL" && item.priority !== priority) return false;
    if (systemId !== "ALL" && item.systemId !== systemId) return false;
    if (status === "pending" && item.status === "done") return false;
    if (status === "done" && item.status !== "done") return false;
    if (q) {
      const hay = `${item.id} ${item.priority} ${item.systemId} ${getSystemDisplayName(item.systemId)} ${item.title} ${item.content}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const systemOptionsHtml = (selectedId) => systems.map((s) => (
    `<option value="${esc(s.id)}" ${s.id === selectedId ? "selected" : ""}>${esc(s.icon)} ${esc(s.name)} (${esc(s.id)})</option>`
  )).join("");

  rootEl.innerHTML = `
    <div class="kpi-grid" style="margin-bottom:14px">
      <div class="card"><div class="kpi-label">待更新总计</div><div class="kpi-value">${pendingItems.length}</div><div class="kpi-sub">已同步至玩法体验中心</div></div>
      <div class="card"><div class="kpi-label">P0 核心闭环</div><div class="kpi-value" style="color:var(--red)">${p0Count}</div><div class="kpi-sub">优先打通世界本体闭环</div></div>
      <div class="card"><div class="kpi-label">P1 主干断链</div><div class="kpi-value" style="color:var(--gold)">${p1Count}</div><div class="kpi-sub">正式版接线与长线推进</div></div>
      <div class="card"><div class="kpi-label">P2 生态社交 / 已完成</div><div class="kpi-value" style="color:var(--accent)">${p2Count} / <span style="color:var(--green)">${doneCount}</span></div><div class="kpi-sub">支持随时新增、编辑与复制</div></div>
    </div>

    <div class="card" style="margin-bottom:14px">
      <div class="toolbar" style="margin-bottom:0">
        <input id="pending-q" class="input" type="search" placeholder="搜索中文标题、内容或系统..." value="${esc(query)}" />
        <select id="pending-prio" class="select">
          <option value="ALL" ${priority === "ALL" ? "selected" : ""}>全部优先级</option>
          <option value="P0" ${priority === "P0" ? "selected" : ""}>P0（最高优先）</option>
          <option value="P1" ${priority === "P1" ? "selected" : ""}>P1（主干闭环）</option>
          <option value="P2" ${priority === "P2" ? "selected" : ""}>P2（生态/联机）</option>
          <option value="P3" ${priority === "P3" ? "selected" : ""}>P3（体验优化）</option>
        </select>
        <select id="pending-sys" class="select">
          <option value="ALL" ${systemId === "ALL" ? "selected" : ""}>全部关联系统</option>
          ${systemOptionsHtml(systemId)}
        </select>
        <select id="pending-status" class="select">
          <option value="pending" ${status === "pending" ? "selected" : ""}>仅看未完成</option>
          <option value="ALL" ${status === "ALL" ? "selected" : ""}>全部状态</option>
          <option value="done" ${status === "done" ? "selected" : ""}>仅看已完成</option>
        </select>
        <button id="btn-toggle-add-pending" class="btn btn-gold" type="button">${state.pendingAddOpen ? "▲ 收起新增表单" : "➕ 添加待更新内容"}</button>
        <button id="btn-export-pending" class="btn btn-sm" type="button">⬇ 导出 JSON</button>
        <button id="btn-reset-pending" class="btn btn-sm btn-danger" type="button">🔄 恢复默认清单</button>
      </div>
    </div>

    ${state.pendingAddOpen ? `
      <div class="card" style="margin-bottom:14px;border-color:rgba(251,191,36,0.6)">
        <h3 style="margin-top:0">➕ 新增待更新内容事项</h3>
        <div class="pending-edit-grid">
          <select id="new-pending-prio" class="select">
            <option value="P0">P0（最高优先）</option>
            <option value="P1" selected>P1（主干闭环）</option>
            <option value="P2">P2（生态/联机）</option>
            <option value="P3">P3（体验优化）</option>
          </select>
          <select id="new-pending-sys" class="select">
            ${systemOptionsHtml(systemId !== "ALL" ? systemId : "fish_farming")}
          </select>
          <input id="new-pending-title" class="input" type="text" placeholder="输入中文标题（例如：真实鱼池基岩围建）" />
        </div>
        <textarea id="new-pending-content" class="pending-textarea" placeholder="写下你希望实现的中文玩法闭环要求（保存后会自动同步到对应玩法体验中心，并可直接一键复制标准交接）..."></textarea>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px">
          <button id="btn-cancel-new-pending" class="btn btn-sm" type="button">取消</button>
          <button id="btn-save-new-pending" class="btn btn-sm btn-primary" type="button">💾 保存并加入列表</button>
        </div>
      </div>
    ` : ""}

    <div class="pending-list">
      ${filtered.length === 0 ? `
        <div class="card" style="text-align:center;color:var(--muted);padding:28px">
          当前筛选条件下暂无待更新事项。点击上方「➕ 添加待更新内容」即可新建。
        </div>
      ` : filtered.map((item) => {
        const isEditing = state.pendingEditingId === item.id;
        const isDone = item.status === "done";
        return `
          <div class="pending-card prio-border-${esc(item.priority)} ${isDone ? "is-done" : ""}" data-pending-id="${esc(item.id)}">
            <div>
              ${isEditing ? `
                <div class="pending-edit-grid">
                  <select class="select" data-edit-prio="${esc(item.id)}">
                    ${["P0", "P1", "P2", "P3"].map((p) => `<option value="${p}" ${item.priority === p ? "selected" : ""}>${p}</option>`).join("")}
                  </select>
                  <select class="select" data-edit-sys="${esc(item.id)}">
                    ${systemOptionsHtml(item.systemId)}
                  </select>
                  <input class="input" type="text" data-edit-title="${esc(item.id)}" value="${esc(item.title)}" />
                </div>
                <textarea class="pending-textarea" data-edit-content="${esc(item.id)}">${esc(item.content)}</textarea>
                <div style="display:flex;gap:8px;margin-top:8px">
                  <button class="btn btn-sm btn-primary" data-save-edit="${esc(item.id)}" type="button">💾 保存中文修改</button>
                  <button class="btn btn-sm" data-cancel-edit="${esc(item.id)}" type="button">取消</button>
                </div>
              ` : `
                <div class="pending-card-head">
                  <span class="prio-pill prio-${esc(item.priority)}">${esc(item.priority)}</span>
                  <span class="pill">${esc(getSystemDisplayName(item.systemId))}</span>
                  <span class="pending-card-title">${esc(item.title)}</span>
                  ${isDone ? `<span class="pill ok">✅ 已完成</span>` : `<span class="pill warn">🚧 待更新</span>`}
                </div>
                <p class="pending-card-body">${esc(item.content)}</p>
              `}
            </div>

            <div class="pending-card-side">
              <div class="pending-side-label">一键复制 · 任务标准交接（00–12 模板）</div>
              <div class="pending-side-btns">
                <button class="btn btn-sm btn-primary" data-copy-cn="${esc(item.id)}" type="button">📋 复制中文</button>
                <button class="btn btn-sm btn-gold" data-copy-std="${esc(item.id)}" type="button">📋 复制标准交接</button>
              </div>
              <div class="pending-side-btns">
                <button class="btn btn-sm" data-open-std="${esc(item.id)}" type="button">📄 预览交接</button>
                <button class="btn btn-sm" data-start-edit="${esc(item.id)}" type="button">✏️ 编辑中文</button>
                <button class="btn btn-sm ${isDone ? "" : "btn-green"}" data-toggle-done="${esc(item.id)}" type="button">${isDone ? "↩ 恢复" : "✅ 完成"}</button>
                <button class="btn btn-sm btn-danger" data-del-pending="${esc(item.id)}" type="button">🗑</button>
              </div>
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;

  document.getElementById("pending-q")?.addEventListener("input", (e) => {
    state.pendingFilter.query = e.target.value;
    renderPendingUpdates();
  });
  document.getElementById("pending-prio")?.addEventListener("change", (e) => {
    state.pendingFilter.priority = e.target.value;
    renderPendingUpdates();
  });
  document.getElementById("pending-sys")?.addEventListener("change", (e) => {
    state.pendingFilter.systemId = e.target.value;
    renderPendingUpdates();
  });
  document.getElementById("pending-status")?.addEventListener("change", (e) => {
    state.pendingFilter.status = e.target.value;
    renderPendingUpdates();
  });

  document.getElementById("btn-toggle-add-pending")?.addEventListener("click", () => {
    state.pendingAddOpen = !state.pendingAddOpen;
    renderPendingUpdates();
  });
  document.getElementById("btn-cancel-new-pending")?.addEventListener("click", () => {
    state.pendingAddOpen = false;
    renderPendingUpdates();
  });
  document.getElementById("btn-save-new-pending")?.addEventListener("click", () => {
    const prio = document.getElementById("new-pending-prio")?.value || "P1";
    const sysId = document.getElementById("new-pending-sys")?.value || "fish_farming";
    const title = (document.getElementById("new-pending-title")?.value || "").trim();
    const content = (document.getElementById("new-pending-content")?.value || "").trim();
    if (!title || !content) {
      showToast("请填写中文标题与待更新内容");
      return;
    }
    const newItem = {
      id: `UPD-${prio}-${Date.now().toString(36).toUpperCase().slice(-4)}`,
      priority: prio,
      systemId: sysId,
      title,
      content,
      status: "pending",
    };
    state.pendingUpdates = savePendingUpdates([...state.pendingUpdates, newItem]);
    state.pendingAddOpen = false;
    state.pendingFilter.status = "pending";
    showToast(`已新增 [${prio}] ${title}，并同步至玩法体验中心`);
    renderPendingUpdates();
  });

  document.getElementById("btn-export-pending")?.addEventListener("click", () => {
    downloadJson("engfish_pending_updates.json", state.pendingUpdates);
    showToast("已导出待更新内容清单 JSON");
  });
  document.getElementById("btn-reset-pending")?.addEventListener("click", () => {
    if (!window.confirm("确定恢复为默认 13 项待更新内容清单吗？（你手动新增/编辑的本地条目将被覆盖）")) return;
    state.pendingUpdates = savePendingUpdates(DEFAULT_PENDING_UPDATES.map((x) => ({ ...x })));
    state.pendingEditingId = null;
    showToast("已恢复默认待更新清单");
    renderPendingUpdates();
  });

  rootEl.querySelectorAll("[data-copy-cn]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = state.pendingUpdates.find((x) => x.id === btn.dataset.copyCn);
      if (!item) return;
      copyText(formatPendingChineseText(item), `已复制中文内容：${item.title}`);
    });
  });

  rootEl.querySelectorAll("[data-copy-std]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = state.pendingUpdates.find((x) => x.id === btn.dataset.copyStd);
      if (!item) return;
      const md = generateHandoffMarkdown(item.systemId, "__CUSTOM__", buildPendingGoalLine(item));
      copyText(md, `已复制 [${item.priority}] 00–12 任务标准交接`);
    });
  });

  rootEl.querySelectorAll("[data-open-std]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = state.pendingUpdates.find((x) => x.id === btn.dataset.openStd);
      if (!item) return;
      openHandoffModal(item.systemId, "__CUSTOM__", buildPendingGoalLine(item));
    });
  });

  rootEl.querySelectorAll("[data-start-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.pendingEditingId = btn.dataset.startEdit;
      renderPendingUpdates();
    });
  });
  rootEl.querySelectorAll("[data-cancel-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.pendingEditingId = null;
      renderPendingUpdates();
    });
  });
  rootEl.querySelectorAll("[data-save-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.saveEdit;
      const prio = rootEl.querySelector(`[data-edit-prio="${CSS.escape(id)}"]`)?.value || "P1";
      const sysId = rootEl.querySelector(`[data-edit-sys="${CSS.escape(id)}"]`)?.value || "fish_farming";
      const title = (rootEl.querySelector(`[data-edit-title="${CSS.escape(id)}"]`)?.value || "").trim();
      const content = (rootEl.querySelector(`[data-edit-content="${CSS.escape(id)}"]`)?.value || "").trim();
      if (!title || !content) {
        showToast("标题与中文内容不能为空");
        return;
      }
      state.pendingUpdates = savePendingUpdates(
        state.pendingUpdates.map((x) => (x.id === id ? { ...x, priority: prio, systemId: sysId, title, content } : x))
      );
      state.pendingEditingId = null;
      showToast("已保存中文修改并同步到玩法体验中心");
      renderPendingUpdates();
    });
  });

  rootEl.querySelectorAll("[data-toggle-done]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.toggleDone;
      state.pendingUpdates = savePendingUpdates(
        state.pendingUpdates.map((x) => (x.id === id ? { ...x, status: x.status === "done" ? "pending" : "done" } : x))
      );
      showToast("状态已更新");
      renderPendingUpdates();
    });
  });

  rootEl.querySelectorAll("[data-del-pending]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.delPending;
      const item = state.pendingUpdates.find((x) => x.id === id);
      if (!item || !window.confirm(`确定删除「${item.title}」吗？`)) return;
      state.pendingUpdates = savePendingUpdates(state.pendingUpdates.filter((x) => x.id !== id));
      if (state.pendingEditingId === id) state.pendingEditingId = null;
      showToast("已删除该待更新事项");
      renderPendingUpdates();
    });
  });
}

function initHandoffModal() {
  const modal = document.getElementById("handoff-modal");
  document.getElementById("btn-open-handoff")?.addEventListener("click", () => openHandoffModal());
  document.getElementById("handoff-close-btn")?.addEventListener("click", () => modal?.classList.add("hidden"));
  modal?.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.add("hidden");
  });
  document.getElementById("btn-copy-handoff-md")?.addEventListener("click", () => {
    const md = document.getElementById("handoff-md-preview")?.value || "";
    if (!md) return;
    copyText(md, "已复制 00–12 标准交接 Markdown");
  });
  document.getElementById("btn-dl-handoff-md")?.addEventListener("click", () => {
    const md = document.getElementById("handoff-md-preview")?.value || "";
    const sid = document.getElementById("handoff-sys-select")?.value || "task";
    const sha = state.index?.version?.gitSha || "head";
    if (!md) return;
    downloadText(`HANDOFF_${sid}_${sha}.md`, md);
    showToast(`已下载 HANDOFF_${sid}_${sha}.md`);
  });
}

function renderActiveModule() {
  switch (state.activeModule) {
    case "overview": return renderOverview();
    case "design": return renderDesignLibrary();
    case "pipeline": return renderPipeline();
    case "progress": return renderProgressTable();
    case "assets": return renderAssetLibrary();
    case "words": return renderWordLibrary();
    case "world": return renderWorldConfig();
    case "playtest": return renderPlaytestCenter();
    case "qa": return renderBugsAndAcceptance();
    case "monitor": return renderMonitor();
    case "pending": return renderPendingUpdates();
    default: return renderOverview();
  }
}

async function boot() {
  initPrivateAccessGuard();
  initHandoffModal();

  document.querySelectorAll("#studio-nav .nav-item").forEach((btn) => {
    btn.addEventListener("click", () => setModule(btn.dataset.module));
  });
  document.getElementById("mobile-nav-toggle")?.addEventListener("click", () => {
    document.querySelector(".sidebar")?.classList.toggle("open");
  });

  try {
    const res = await fetch(`./studio-index.json?ts=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.index = normalizeIndex(await res.json());
    renderTopbarMeta();
    const hashMod = window.location.hash.replace(/^#/, "");
    setModule(MODULE_META.some((m) => m.id === hashMod) ? hashMod : "overview");
  } catch (err) {
    rootEl.innerHTML = `<div class="card">无法加载 <code>studio/studio-index.json</code>：${esc(err?.message || err)}。<br/>请先运行 <code>node studio/build-studio-index.mjs</code> 并通过 HTTP 服务打开本页。</div>`;
  }
}

boot();
