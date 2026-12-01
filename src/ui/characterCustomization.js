// BATCH_06: CHARACTER_TOUR_AND_ISLAND_GUARDIAN_V1 — Lightweight Free Player Customization Modal.
// Single preview only while open; releases listeners/DOM cleanly on close (zero leaks across 100 toggles).
// Free from start; cancel restores previous appearance without touching save state.

import {
  getCompatibleParts,
  resolveAppearanceToSkin,
} from "../data/appearanceRegistry.js";
import {
  createAppearanceDraft,
  commitAppearanceDraft,
  generateResidentAppearance,
} from "../systems/characterAppearance.js";

export class CharacterCustomizationUI {
  constructor({ getState, onPreviewSkin, onConfirmSkin, onSave }) {
    this.getState = getState;
    this.onPreviewSkin = onPreviewSkin;
    this.onConfirmSkin = onConfirmSkin;
    this.onSave = onSave;
    this.active = false;
    this.draft = null;
    this.originalSkin = null;
    this.rootEl = null;
    this.openCount = 0;
  }

  open() {
    const S = this.getState?.();
    if (!S) return false;
    this.draft = createAppearanceDraft(S);
    this.originalSkin = resolveAppearanceToSkin(this.draft, S.profile?.skinIndex ?? 0);
    this.active = true;
    this.openCount += 1;
    if (typeof document !== "undefined") {
      this._mountDOM();
      this.render();
    }
    return true;
  }

  close(apply = false) {
    if (!this.active) return false;
    const S = this.getState?.();
    let result = { ok: true, cancelled: !apply };
    if (apply && S && this.draft) {
      result = commitAppearanceDraft(S, this.draft);
      if (result.ok) {
        this.onConfirmSkin?.(result.skin, result.appearance);
        this.onSave?.();
      }
    } else if (this.originalSkin) {
      this.onPreviewSkin?.(this.originalSkin);
    }
    this.active = false;
    this.draft = null;
    this.originalSkin = null;
    if (this.rootEl) {
      this.rootEl.remove();
      this.rootEl = null;
    }
    return result;
  }

  randomizeDraft(seed = Date.now()) {
    if (!this.active) return null;
    this.draft = generateResidentAppearance(seed);
    const skin = resolveAppearanceToSkin(this.draft);
    this.onPreviewSkin?.(skin);
    if (this.rootEl) this.render();
    return this.draft;
  }

  _mountDOM() {
    if (this.rootEl) this.rootEl.remove();
    const el = document.createElement("div");
    el.id = "char-custom-modal";
    el.className = "modal";
    el.style.cssText = "position:fixed;inset:0;z-index:900;display:flex;align-items:center;justify-content:center;background:rgba(8,20,34,0.68);padding:12px;";
    document.body.appendChild(el);
    this.rootEl = el;
  }

  render() {
    if (!this.rootEl || !this.draft) return;
    const rows = [
      ["基础角色", "BASE_BODY", "baseBodyId"],
      ["体型比例", "BODY_PROPORTION", "bodyProportionId"],
      ["毛色主题", "BODY_COLOR", "bodyColorId"],
      ["耳朵样式", "EAR_VARIANT", "earVariantId"],
      ["上衣服装", "TOP", "outfit.topId"],
      ["帽子头饰", "HAT", "outfit.hatId"],
      ["围巾饰品", "ACCESSORY", "outfit.accessory0"],
    ];

    const getVal = (path) => {
      if (path === "outfit.accessory0") return this.draft.outfit.accessoryIds?.[0] || "acc_none";
      if (path.startsWith("outfit.")) return this.draft.outfit[path.slice(7)];
      return this.draft[path];
    };
    const setVal = (path, val) => {
      if (path === "outfit.accessory0") this.draft.outfit.accessoryIds = val === "acc_none" ? [] : [val];
      else if (path.startsWith("outfit.")) this.draft.outfit[path.slice(7)] = val;
      else this.draft[path] = val;
    };

    const sectionsHtml = rows.map(([label, cat, path]) => {
      const opts = getCompatibleParts(cat, this.draft);
      const cur = getVal(path);
      return `<div style="margin-bottom:8px;">
        <div style="font-size:12px;color:#9fd4ff;margin-bottom:4px;">${label}</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${opts.map((p) => `<button type="button" class="btn btn-sm cc-opt${cur === p.id ? " btn-primary" : ""}" data-path="${path}" data-id="${p.id}">${p.labelZh}</button>`).join("")}
        </div>
      </div>`;
    }).join("");

    this.rootEl.innerHTML = `<div style="background:#10253a;border:1px solid rgba(120,210,255,0.4);border-radius:14px;max-width:460px;width:100%;max-height:85vh;overflow:auto;padding:16px;color:#fff;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <b style="font-size:16px;">🎨 自由角色装扮（免费 · 纯外观）</b>
        <button type="button" class="btn btn-sm" id="cc-cancel-x">✕</button>
      </div>
      ${sectionsHtml}
      <div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm" id="cc-rand">🎲 随机搭配</button>
        <button type="button" class="btn btn-sm" id="cc-cancel">取消</button>
        <button type="button" class="btn btn-primary btn-sm" id="cc-confirm">确认装扮</button>
      </div>
    </div>`;

    this.rootEl.querySelectorAll(".cc-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        setVal(btn.dataset.path, btn.dataset.id);
        this.onPreviewSkin?.(resolveAppearanceToSkin(this.draft));
        this.render();
      });
    });
    this.rootEl.querySelector("#cc-rand")?.addEventListener("click", () => this.randomizeDraft());
    this.rootEl.querySelector("#cc-cancel")?.addEventListener("click", () => this.close(false));
    this.rootEl.querySelector("#cc-cancel-x")?.addEventListener("click", () => this.close(false));
    this.rootEl.querySelector("#cc-confirm")?.addEventListener("click", () => this.close(true));
  }
}
