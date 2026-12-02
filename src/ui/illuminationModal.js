// G12 万物点亮 (Creation Illumination) — In-Game Interactive Modal UI
// Supports merged same-semantic free English expression illumination & 1-click mixed fish payment.
// Zero globalThis, PC + Mobile touch friendly, WeChat adapter compatible.

import {
  groupIslandCreationsForReview,
  illuminateByEnglishExpression,
  illuminateByFishPayment,
} from "../systems/creationIllumination.js";

export class IlluminationModal {
  constructor({
    getState,
    worldRuntime,
    getIslandId = () => "harbor_0",
    hud = null,
    onInventoryChanged = null,
    onSave = null,
  } = {}) {
    this.getState = getState;
    this.worldRuntime = worldRuntime;
    this.getIslandId = getIslandId;
    this.hud = hud;
    this.onInventoryChanged = onInventoryChanged;
    this.onSave = onSave;

    this.dialog = typeof document !== "undefined" ? document.getElementById("illumination-dialog") : null;
    this.bodyEl = typeof document !== "undefined" ? document.getElementById("illumination-body") : null;
    this.payAllBtn = typeof document !== "undefined" ? document.getElementById("illumination-pay-all-btn") : null;

    this.payAllBtn?.addEventListener("click", () => {
      this.payAllWithFish();
    });
  }

  get isOpen() {
    return Boolean(this.dialog && this.dialog.open);
  }

  open() {
    this.render();
    if (this.dialog && !this.dialog.open) {
      if (typeof document !== "undefined" && document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      this.dialog.showModal();
    }
  }

  close() {
    if (this.dialog && this.dialog.open) this.dialog.close();
  }

  submitExpression(canonicalKey, playerInput) {
    const islandId = this.getIslandId();
    const res = illuminateByEnglishExpression({
      worldRuntime: this.worldRuntime,
      islandId,
      canonicalKey,
      playerInput,
    });
    if (res.ok) {
      this.hud?.toast?.(`✨ 英语复习通过！免费点亮 ${res.litEntityIds.length} 件「${canonicalKey}」造物！`, "gold");
      this.onSave?.();
    } else {
      this.hud?.toast?.("💡 拼写还没完全匹配，不扣任何鱼，再试一次吧！", "info");
    }
    this.render();
    return res;
  }

  payAllWithFish() {
    const S = this.getState?.();
    const islandId = this.getIslandId();
    const res = illuminateByFishPayment({
      S,
      worldRuntime: this.worldRuntime,
      islandId,
    });
    if (res.ok && res.deductedFish > 0) {
      this.onInventoryChanged?.();
      this.onSave?.();
      this.hud?.toast?.(`✨ 已消耗 ${res.deductedFish} 条普通物理鱼，一键点亮 ${res.litEntityIds.length} 件造物！`, "gold");
    } else if (res.ok) {
      this.hud?.toast?.("✨ 当前岛屿全部造物已点亮！", "info");
    } else {
      this.hud?.toast?.(`🐟 可用普通鱼不足（需 ${res.needed || 1} 条；稀有/皇冠鱼已自动保护）。`, "warn");
    }
    this.render();
    return res;
  }

  render() {
    if (!this.bodyEl) return;
    const islandId = this.getIslandId();
    const groups = groupIslandCreationsForReview(this.worldRuntime, islandId);
    if (groups.length === 0) {
      this.bodyEl.innerHTML = '<p style="opacity:.85;font-size:.9rem">当前岛屿还没有放置英语造物。按 <b>C</b> 打开造物台放一件试试吧！</p>';
      if (this.payAllBtn) this.payAllBtn.disabled = true;
      return;
    }

    const totalUnlit = groups.reduce((sum, g) => sum + g.unlitEntityIds.length, 0);
    if (this.payAllBtn) {
      this.payAllBtn.disabled = totalUnlit === 0;
      this.payAllBtn.textContent = totalUnlit > 0
        ? `🐟 混鱼一键点亮全部（消耗 ${totalUnlit} 条普通鱼）`
        : "✨ 当前全部造物已点亮";
    }

    this.bodyEl.innerHTML = groups.map((g, i) => {
      const lit = g.unlitEntityIds.length === 0;
      return `
        <div style="padding:8px 10px;margin-bottom:8px;border-radius:8px;background:rgba(255,255,255,0.06);border:1px solid rgba(110,205,255,0.22)">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
            <b>${g.canonicalKey}</b>
            <span style="font-size:.82rem;color:${lit ? "#62f5a8" : "#ffd859"}">${lit ? `✨ 已点亮 (${g.entityIds.length}件)` : `待点亮 ${g.unlitEntityIds.length}/${g.entityIds.length} 件（合并复习 1 次免费）`}</span>
          </div>
          ${lit ? "" : `
            <div style="display:flex;gap:6px;margin-top:6px">
              <input type="text" class="illum-input" data-key="${g.canonicalKey}" data-idx="${i}" placeholder="输入 ${g.canonicalKey} 免费点亮" autocomplete="off" style="flex:1;padding:5px 8px;border-radius:6px" />
              <button type="button" class="btn btn-primary btn-sm illum-free-btn" data-key="${g.canonicalKey}" data-idx="${i}">免费点亮</button>
            </div>
          `}
        </div>
      `;
    }).join("");

    this.bodyEl.querySelectorAll(".illum-free-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = btn.dataset.idx;
        const key = btn.dataset.key;
        const inp = this.bodyEl.querySelector(`.illum-input[data-idx="${idx}"]`);
        this.submitExpression(key, inp?.value || "");
      });
    });
  }
}
