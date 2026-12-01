// Main menu, pause, settings and how-to-play overlays (Chinese).

import { S } from "../state/gameState.js";
import { listSaveSlots, getActiveSlot } from "../state/saveLoad.js";
import { FISH_SPECIES } from "../data/fishData.js";
import { VESSEL_STAGES } from "../data/vesselData.js";
import { formatMoney } from "../utils/utils.js";
import { audio } from "../audio/audioManager.js";

const $ = (id) => document.getElementById(id);

export class Screens {
  constructor(callbacks) {
    this.cb = callbacks;
    this.menu = $("screen-menu");
    this.howto = $("screen-howto");
    this.settings = $("screen-settings");
    this.pause = $("screen-pause");
    this.returnTo = null;
    this.bind();
  }

  bind() {
    const click = (id, fn) =>
      $(id).addEventListener("click", () => {
        audio.init();
        audio.play("click");
        fn();
      });

    click("menu-play", () => this.cb.onPlay());
    click("menu-howto", () => this.showHowto("menu"));
    click("menu-settings", () => this.showSettings("menu"));
    click("menu-reset", () => this.confirmReset());

    // One-tap Offline Mobile App Install (Android native prompt + iPhone Safari Home-Screen guide!)
    this._deferredPrompt = null;
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      this._deferredPrompt = e;
    });
    const instBtn = $("menu-install-pwa");
    if (instBtn) {
      instBtn.addEventListener("click", async () => {
        audio.init();
        audio.play("click");
        if (this._deferredPrompt) {
          this._deferredPrompt.prompt();
          try {
            await this._deferredPrompt.userChoice;
          } catch {}
          this._deferredPrompt = null;
        } else if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
          window.alert("📱 苹果手机离线安装步骤：\n1. 点击 Safari 底部中间的【分享】图标（方框向上箭头）\n2. 往下滑点击【添加到主屏幕】\n3. 点击右上角【添加】即可在桌面生成独立全屏图标，断网也能离线畅玩！");
        } else {
          window.alert("📱 安卓/手机离线安装步骤：\n点击浏览器右上角菜单（⋮ 或 ≡）→ 选择【安装应用 / 添加到主屏幕】，即可下载到手机桌面全屏离线畅玩！");
        }
      });
    }

    click("pause-resume", () => this.cb.onResume());
    click("pause-settings", () => this.showSettings("pause"));
    click("pause-howto", () => this.showHowto("pause"));
    click("pause-quit", () => this.cb.onQuitToMenu());

    click("howto-back", () => this.back());
    click("settings-back", () => this.back());
    click("set-reset", () => this.confirmReset());

    if (document.fullscreenEnabled && !window.Capacitor?.isNativePlatform?.()) {
      $("fullscreen-setting").classList.remove("hidden");
      const fullscreenButton = $("set-fullscreen");
      document.addEventListener("fullscreenchange", () => {
        fullscreenButton.textContent = document.fullscreenElement ? "退出全屏" : "进入全屏";
      });
      click("set-fullscreen", async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await document.documentElement.requestFullscreen();
        } catch {
          window.alert("当前浏览器无法进入全屏，可尝试将游戏添加到主屏幕后打开。");
        }
      });
    }

    const vol = $("set-volume");
    vol.addEventListener("input", () => {
      S.settings.volume = vol.value / 100;
      audio.setVolume(S.settings.volume);
    });
    const mute = $("set-mute");
    mute.addEventListener("change", () => {
      S.settings.muted = mute.checked;
      audio.setMuted(mute.checked);
    });
    const quality = $("set-quality");
    quality.addEventListener("change", () => {
      S.settings.quality = quality.value;
      this.cb.onQualityChange(quality.value);
    });
  }

  confirmReset() {
    const slotNum = getActiveSlot() + 1;
    if (window.confirm(`确定要清空【存档槽 ${slotNum}】的全部进度并重新开始冒险吗？此操作无法撤销。`)) {
      this.cb.onResetSave();
    }
  }

  renderSaveSlots() {
    const box = $("save-slots-box");
    if (!box) return;
    const slots = listSaveSlots();
    box.innerHTML = "";
    for (const sl of slots) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = `save-slot-card${sl.active ? " active" : ""}`;
      const stName = (VESSEL_STAGES[sl.stage] || VESSEL_STAGES[0]).name;
      const badge = sl.active ? "当前选中" : sl.empty ? "空槽位" : "点击切换";
      card.innerHTML = `
        <div class="slot-head">
          <span>💾 存档 ${sl.slot + 1}</span>
          <span style="font-size:.68rem;opacity:.9">${badge}</span>
        </div>
        <div class="slot-meta">
          ${
            sl.empty
              ? "新建冒险 · 阳光岛自由开局"
              : `${sl.finalCleared ? "👑 " : ""}Lv.${sl.level} · ${stName}<br>${formatMoney(sl.money)}`
          }
        </div>
      `;
      card.addEventListener("click", () => {
        audio.init();
        audio.play("click");
        if (!sl.active) this.cb.onSelectSlot?.(sl.slot);
      });
      box.appendChild(card);
    }
  }

  syncSettingsInputs() {
    $("set-volume").value = Math.round(S.settings.volume * 100);
    $("set-mute").checked = S.settings.muted;
    $("set-quality").value = S.settings.quality;
  }

  hideAll() {
    for (const el of [this.menu, this.howto, this.settings, this.pause]) {
      el.classList.add("hidden");
    }
  }

  showMenu(hasProgress) {
    this.hideAll();
    this.renderSaveSlots();
    const discovered = Object.keys(S.journal).length;
    const slotNum = getActiveSlot() + 1;
    $("menu-play").textContent = hasProgress ? `继续游玩（存档 ${slotNum}）` : `开始新冒险（存档 ${slotNum}）`;
    $("menu-save-info").textContent = hasProgress
      ? `存档 ${slotNum} · Lv.${S.profile.level} · 图鉴 ${discovered}/${FISH_SPECIES.length} 种 · 累计渔获 ${S.stats.catches} 条`
      : `存档 ${slotNum} · 开局在教学礁旁拴船钓鱼`;
    this.menu.classList.remove("hidden");
  }

  showPause() {
    this.hideAll();
    this.pause.classList.remove("hidden");
  }

  showHowto(from) {
    this.returnTo = from;
    this.hideAll();
    this.howto.classList.remove("hidden");
  }

  showSettings(from) {
    this.returnTo = from;
    this.hideAll();
    this.syncSettingsInputs();
    this.settings.classList.remove("hidden");
  }

  back() {
    this.hideAll();
    if (this.returnTo === "pause") this.pause.classList.remove("hidden");
    else this.menu.classList.remove("hidden");
    this.returnTo = null;
  }
}
