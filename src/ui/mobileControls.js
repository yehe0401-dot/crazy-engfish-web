// Smartphone / Touch-Screen Virtual Controls (虚拟摇杆 + 右手动作键 + 触屏滑动转向/360°视角):
// Automatically activates on touch phones/tablets AND can be toggled manually via the HUD/Settings button!

export class MobileControls {
  constructor({
    container,
    onMove,
    onLook,
    onOrbit,
    onFishDown,
    onFishUp,
    onSail,
    onBag,
    onRecruit,
    onJump,
    onCancelFishing,
    onMine,
    onBoost,
    onDiveHold,
    onAscendHold,
  }) {
    this.container = container;
    this.cb = { onMove, onLook, onOrbit, onFishDown, onFishUp, onSail, onBag, onRecruit, onJump, onCancelFishing, onMine, onBoost, onDiveHold, onAscendHold };

    this.root = document.getElementById("mobile-controls");
    this.joyZone = document.getElementById("mobile-joy");
    this.joyKnob = document.getElementById("mobile-joy-knob");
    this.btnPrimary = document.getElementById("mob-btn-primary");
    this.btnSail = document.getElementById("mob-btn-sail");
    this.btnBag = document.getElementById("mob-btn-bag");
    this.btnRecruit = document.getElementById("mob-btn-recruit");
    this.btnJump = document.getElementById("mob-btn-jump");
    this.btnCancel = document.getElementById("mob-btn-cancel-fishing");
    this.btnMine = document.getElementById("mob-btn-mine");
    this.btnOrbit = document.getElementById("mob-btn-orbit");
    this.btnDive = document.getElementById("mob-btn-dive");
    this.btnAscend = document.getElementById("mob-btn-ascend");
    this.toggleBtn = document.getElementById("mob-toggle-btn");

    this.isTouchDevice =
      "ontouchstart" in window ||
      (navigator.maxTouchPoints ?? 0) > 0 ||
      window.matchMedia?.("(pointer: coarse)")?.matches;
    this.enabled = Boolean(this.isTouchDevice);
    this._orbitPointerId = null;
    this._orbitLast = { x: 0, y: 0 };

    this._joyTouchId = null;
    this._joyCenter = { x: 0, y: 0 };
    this._lookTouchId = null;
    this._lookLast = { x: 0, y: 0 };

    this._applyEnabled();
    this._bindJoystick();
    this._bindTouchLook();
    this._bindActionButtons();
    this._bindOrbit();
    window.addEventListener("blur", () => this._resetGestures());
  }

  _applyEnabled() {
    document.body.classList.toggle("mobile-ui", this.enabled);
    if (this.toggleBtn) {
      this.toggleBtn.textContent = this.enabled ? "📱 触控:开" : "📱 触控:关";
    }
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (!this.enabled) {
      this._resetGestures();
    }
    this._applyEnabled();
  }

  setVisible(show) {
    if (!this.root) return;
    this.root.classList.toggle("hidden", !show || !this.enabled);
    if (!show && (this._joyTouchId !== null || this.isOrbiting || this._lookTouchId !== null)) {
      this._resetGestures();
    }
  }

  get isOrbiting() {
    return this._orbitPointerId !== null;
  }

  _resetGestures() {
    this._resetJoy();
    this._lookTouchId = null;
    this._endOrbit();
    this.cb.onDiveHold?.(false);
    this.cb.onAscendHold?.(false);
  }

  setSwimming(isSwimming) {
    const show = Boolean(isSwimming && this.enabled);
    this.btnDive?.classList.toggle("hidden", !show);
    this.btnAscend?.classList.toggle("hidden", !show);
    if (!show) {
      this.cb.onDiveHold?.(false);
      this.cb.onAscendHold?.(false);
    }
  }

  _endOrbit() {
    const id = this._orbitPointerId;
    this._orbitPointerId = null;
    this.btnOrbit?.classList.remove("active");
    if (id !== null && this.btnOrbit.hasPointerCapture(id)) {
      this.btnOrbit.releasePointerCapture(id);
    }
  }

  _bindOrbit() {
    if (!this.btnOrbit) return;

    this.btnOrbit.addEventListener("contextmenu", (e) => e.preventDefault());
    this.btnOrbit.addEventListener("pointerdown", (e) => {
      if (!this.enabled || this.isOrbiting || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      this.btnOrbit.setPointerCapture(e.pointerId);
      this._orbitPointerId = e.pointerId;
      this._orbitLast.x = e.clientX;
      this._orbitLast.y = e.clientY;
      this.btnOrbit.classList.add("active");
    });
    this.btnOrbit.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this._orbitPointerId) return;
      e.preventDefault();
      const dx = e.clientX - this._orbitLast.x;
      const dy = e.clientY - this._orbitLast.y;
      this._orbitLast.x = e.clientX;
      this._orbitLast.y = e.clientY;
      this.cb.onOrbit?.(dx, dy);
    });

    const end = (e) => {
      if (e.pointerId === this._orbitPointerId) this._endOrbit();
    };
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
      this.btnOrbit.addEventListener(event, end);
    }
  }

  /** Dynamically updates mobile button labels & highlights for current context (sailing / rock / island / fishing). */
  updateContext({ inDragonArena, isSailing, onIsland, swimming, moored, atDock, nearRock, nearNpc, canFishFromShore, fishingPhase }) {
    if (!this.enabled || !this.root) return;
    const idle = fishingPhase === "IDLE";
    this.btnJump.classList.toggle("hidden", !idle || swimming);
    this.btnJump.textContent = atDock && !onIsland ? "跳上岸" : "跳跃";
    this.btnCancel.classList.toggle("hidden", !["CHARGING", "BITE", "REELING"].includes(fishingPhase));
    if (this.btnPrimary) {
      this.btnPrimary.classList.toggle("hidden", swimming);
      this.btnPrimary.disabled = fishingPhase === "RETRIEVING" || (idle && !isSailing && !canFishFromShore && !nearRock);
      if (fishingPhase === "RETRIEVING") {
        this.btnPrimary.textContent = "收竿中";
        this.btnPrimary.classList.remove("pulse");
      } else if (fishingPhase === "WAITING" || fishingPhase === "FLYING") {
        this.btnPrimary.textContent = "🎣 收竿";
        this.btnPrimary.classList.add("pulse");
      } else if (fishingPhase === "BITE") {
        this.btnPrimary.textContent = "❗ 提竿";
        this.btnPrimary.classList.add("pulse");
      } else if (fishingPhase === "REELING") {
        this.btnPrimary.textContent = "🎣 按住收线";
        this.btnPrimary.classList.remove("pulse");
      } else if (isSailing) {
        this.btnPrimary.textContent = "🌊 冲刺";
        this.btnPrimary.classList.remove("pulse");
      } else if (nearRock && !nearRock.occupiedBy) {
        this.btnPrimary.textContent = "🎣 长按钓";
        this.btnPrimary.classList.remove("pulse");
      } else {
        this.btnPrimary.textContent = "🎣 钓鱼";
        this.btnPrimary.classList.remove("pulse");
      }
    }
    if (this.btnSail) {
      this.btnSail.classList.toggle("hidden", inDragonArena || swimming || onIsland);
      this.btnSail.textContent = moored ? "⛵ 出航" : "⚓ 拴船";
      this.btnSail.classList.toggle("highlight", isSailing && Boolean(atDock || (nearRock && !nearRock.occupiedBy)));
    }
    if (this.btnMine) {
      this.btnMine.classList.toggle("hidden", swimming || onIsland || isSailing || !nearRock || nearRock.tutorial || Boolean(nearRock.occupiedBy));
    }
    this.btnRecruit.classList.toggle("hidden", !nearNpc?.recruit || Boolean(nearNpc.recruit.hired));
  }

  _resetJoy() {
    const id = this._joyTouchId;
    this._joyTouchId = null;
    if (id !== null && this.joyZone.hasPointerCapture(id)) {
      this.joyZone.releasePointerCapture(id);
    }
    if (this.joyKnob) this.joyKnob.style.transform = "translate(0px, 0px)";
    this.cb.onMove?.(0, 0);
  }

  _bindJoystick() {
    if (!this.joyZone) return;
    const handlePoint = (clientX, clientY) => {
      const maxR = (this.joyZone.clientWidth - this.joyKnob.offsetWidth) / 2;
      if (maxR <= 0) return;
      const dx = clientX - this._joyCenter.x;
      const dy = clientY - this._joyCenter.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;
      if (this.joyKnob) this.joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
      const nx = kx / maxR; // -1 left .. +1 right
      const ny = ky / maxR; // -1 up (forward) .. +1 down (back)
      this.cb.onMove?.(nx, ny);
    };

    this.joyZone.addEventListener("pointerdown", (e) => {
      if (!this.enabled || this._joyTouchId !== null || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      this._joyTouchId = e.pointerId;
      this.joyZone.setPointerCapture?.(e.pointerId);
      const rect = this.joyZone.getBoundingClientRect();
      this._joyCenter.x = rect.left + rect.width * 0.5;
      this._joyCenter.y = rect.top + rect.height * 0.5;
      handlePoint(e.clientX, e.clientY);
    });
    this.joyZone.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this._joyTouchId) return;
      e.preventDefault();
      handlePoint(e.clientX, e.clientY);
    });
    const endJoy = (e) => {
      if (e.pointerId !== this._joyTouchId) return;
      this._resetJoy();
    };
    this.joyZone.addEventListener("pointerup", endJoy);
    this.joyZone.addEventListener("pointercancel", endJoy);
    this.joyZone.addEventListener("lostpointercapture", endJoy);
  }

  _bindTouchLook() {
    if (!this.container) return;
    this.container.addEventListener(
      "touchstart",
      (e) => {
        if (!this.enabled) return;
        for (const t of e.changedTouches) {
          if (this._lookTouchId === null) {
            this._lookTouchId = t.identifier;
            this._lookLast.x = t.clientX;
            this._lookLast.y = t.clientY;
            break;
          }
        }
      },
      { passive: true }
    );

    this.container.addEventListener(
      "touchmove",
      (e) => {
        if (!this.enabled || this._lookTouchId === null) return;
        for (const t of e.changedTouches) {
          if (t.identifier === this._lookTouchId) {
            const dx = t.clientX - this._lookLast.x;
            const dy = t.clientY - this._lookLast.y;
            this._lookLast.x = t.clientX;
            this._lookLast.y = t.clientY;
            if (!this.isOrbiting && Math.abs(dx) < 160 && Math.abs(dy) < 160) {
              this.cb.onLook?.(dx, dy);
            }
            break;
          }
        }
      },
      { passive: true }
    );

    const endLook = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._lookTouchId) {
          this._lookTouchId = null;
          break;
        }
      }
    };
    this.container.addEventListener("touchend", endLook, { passive: true });
    this.container.addEventListener("touchcancel", endLook, { passive: true });
  }

  _bindActionButtons() {
    const bindTap = (el, fn) => {
      if (!el) return;
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn?.();
      });
    };

    if (this.btnPrimary) {
      this.btnPrimary.addEventListener("pointerdown", (e) => {
        if (this.btnPrimary.disabled) return;
        e.preventDefault();
        e.stopPropagation();
        this.btnPrimary.setPointerCapture?.(e.pointerId);
        this.cb.onFishDown?.();
      });
      const up = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.cb.onFishUp?.();
      };
      this.btnPrimary.addEventListener("pointerup", up);
      this.btnPrimary.addEventListener("pointercancel", up);
    }

    bindTap(this.btnSail, () => this.cb.onSail?.());
    bindTap(this.btnBag, () => this.cb.onBag?.());
    bindTap(this.btnRecruit, () => this.cb.onRecruit?.());
    bindTap(this.btnJump, () => this.cb.onJump?.());
    bindTap(this.btnCancel, () => this.cb.onCancelFishing?.());
    bindTap(this.btnMine, () => this.cb.onMine?.());

    const bindHold = (el, cb) => {
      if (!el) return;
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.setPointerCapture?.(e.pointerId);
        cb?.(true);
      });
      const release = (e) => {
        e.preventDefault();
        e.stopPropagation();
        cb?.(false);
      };
      el.addEventListener("pointerup", release);
      el.addEventListener("pointercancel", release);
      el.addEventListener("lostpointercapture", release);
    };
    bindHold(this.btnDive, (down) => this.cb.onDiveHold?.(down));
    bindHold(this.btnAscend, (down) => this.cb.onAscendHold?.(down));

    if (this.toggleBtn) {
      this.toggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.setEnabled(!this.enabled);
      });
    }
  }
}
