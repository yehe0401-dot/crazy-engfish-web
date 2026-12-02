// Personal Magic Handbook Modal — opened by pressing B twice in open space (1st B: hold 3D book, 2nd B: open).
// STRICT IMMERSIVE BOUNDARY: Only personal & magic features (Creation, Illumination, Fish Codex/Achievements,
// Bag, Personal Chart, Character Appearance). World-bound interactions (Teahouse, Notice Board, Fish Farm,
// Shop, Shipyard) MUST be visited physically in the world and are strictly excluded here.

export const MAGIC_BOOK_ENTRIES = Object.freeze([
  { id: "creation", icon: "🪄", title: "英语造物魔法", desc: "拼写 1000 词创造 3D 万物（含造物词典与 3 鱼正式经济）", category: "magic" },
  { id: "illumination", icon: "✨", title: "万物点亮魔法", desc: "同语义免费英语复习点亮或 1 鱼=1 能量一键点亮", category: "magic" },
  { id: "journal", icon: "📖", title: "钓鱼图鉴与史诗成就", desc: "查阅 100 鱼种单词进度、皇冠记录与 5 项权威史诗成就", category: "personal" },
  { id: "bag", icon: "🎒", title: "随身鱼篓与属性", desc: "查看物理鱼库存、建造材料与个人属性加点", category: "personal" },
  { id: "map", icon: "🗺️", title: "随身探索海图", desc: "查看四大海域、灯塔驱雾范围与个人航行位置", category: "personal" },
  { id: "customize", icon: "👔", title: "个人形象装扮", desc: "自定义角色动物形象、服饰与配色", category: "personal" },
]);

export class MagicBookModal {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.isOpen = false;
    this.el = null;
  }

  _ensureDom() {
    if (this.el || typeof document === "undefined") return;
    const overlay = document.createElement("div");
    overlay.id = "magic-book-modal";
    overlay.style.cssText = [
      "position:fixed", "inset:0", "z-index:1150", "display:none",
      "align-items:center", "justify-content:center", "padding:16px",
      "background:rgba(4,16,28,0.72)", "backdrop-filter:blur(5px)",
    ].join(";");

    const card = document.createElement("div");
    card.style.cssText = [
      "width:min(560px, 94vw)", "max-height:86vh", "overflow-y:auto",
      "background:linear-gradient(160deg, #1b2845 0%, #0e1d34 100%)",
      "border:2px solid #fbbf24", "border-radius:16px", "padding:18px 20px",
      "color:#fef3c7", "box-shadow:0 18px 48px rgba(0,0,0,0.55)",
      "font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif",
    ].join(";");

    const itemsHtml = MAGIC_BOOK_ENTRIES.map((it) => `
      <button type="button" data-book-action="${it.id}" style="
        text-align:left; cursor:pointer; padding:12px 13px; border-radius:11px;
        background:rgba(255,255,255,0.06); border:1px solid rgba(251,191,36,0.32);
        color:#fef9c3; display:flex; align-items:flex-start; gap:10px; transition:all 0.14s ease;
      ">
        <span style="font-size:1.45rem;line-height:1">${it.icon}</span>
        <span>
          <strong style="display:block;font-size:0.95rem;color:#fde68a">${it.title}</strong>
          <small style="display:block;font-size:0.77rem;color:#cbd5e1;margin-top:3px;line-height:1.4">${it.desc}</small>
        </span>
      </button>
    `).join("");

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid rgba(251,191,36,0.28);padding-bottom:10px;margin-bottom:14px">
        <div>
          <div style="font-size:1.15rem;font-weight:800;color:#fde68a">📖 随身魔法冒险书</div>
          <div style="font-size:0.78rem;color:#93c5fd;margin-top:2px">空地按 B 拿出 · 再按 B 翻开 · 仅含随身魔法与自身图鉴</div>
        </div>
        <button type="button" id="magic-book-close" style="
          cursor:pointer; border:1px solid rgba(251,191,36,0.45); background:rgba(255,255,255,0.08);
          color:#fef3c7; border-radius:8px; padding:6px 12px; font-weight:700; font-size:0.82rem;
        ">收起 (B / Esc)</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(225px,1fr));gap:10px">
        ${itemsHtml}
      </div>
      <div style="margin-top:14px;padding:9px 12px;border-radius:9px;background:rgba(15,23,42,0.72);border:1px dashed rgba(148,163,184,0.35);font-size:0.76rem;color:#94a3b8;line-height:1.5">
        ✨ <b style="color:#e2e8f0">沉浸式世界规则：</b>本书仅收录与自身及魔法相关的功能。<b>茶馆情报</b>（请前往阳光茶馆）、<b>岛民日志</b>（请前往广场公告栏）、<b>养鱼池</b>（请前往岛边鱼池）与<b>商店/造船厂</b>需前往世界对应实体处按 B 实地交互。
      </div>
    `;

    overlay.appendChild(card);
    document.body.appendChild(overlay);
    this.el = overlay;

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) this.close();
    });
    card.querySelector("#magic-book-close")?.addEventListener("click", () => this.close());
    card.querySelectorAll("[data-book-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.getAttribute("data-book-action");
        this.close();
        if (action === "creation") this.handlers.onOpenCreation?.();
        else if (action === "illumination") this.handlers.onOpenIllumination?.();
        else if (action === "journal") this.handlers.onOpenJournal?.();
        else if (action === "bag") this.handlers.onOpenBag?.();
        else if (action === "map") this.handlers.onOpenMap?.();
        else if (action === "customize") this.handlers.onOpenCustomize?.();
      });
    });
  }

  open() {
    this._ensureDom();
    this.isOpen = true;
    if (this.el) this.el.style.display = "flex";
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.el) this.el.style.display = "none";
    this.handlers.onClose?.();
  }
}
