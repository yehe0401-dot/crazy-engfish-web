// Fully procedural Web Audio sound design + lightweight SpeechSynthesis support.
// Zero external audio files, copyright-free, safe to call even without AudioContext.

import { clamp, randRange } from "../utils/utils.js";

class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.8;
    this.muted = false;
    this.noiseBuffer = null;
    this.ambience = null; // { nodes: [], timers: [] }
    this.ambienceProfile = null;
    this.ambienceSegment = "day";
    this.reelAccum = 0;
    this.seaMode = "";
    this.seaBeat = 0;
    this.seaDelay = 0;
    this.lastVoiceAt = 0;
    this._zhVoice = null;
    this._enVoice = null;
    this._voicesBound = false;
    this._bindVoices();
  }

  _bindVoices() {
    if (this._voicesBound || typeof window === "undefined" || !window.speechSynthesis) return;
    this._voicesBound = true;
    const pick = () => {
      const voices = window.speechSynthesis.getVoices?.() || [];
      if (!voices.length) return;
      // Prefer sweet natural Chinese child/young-girl neural voices (Xiaoyi / Yunxia / Xiaoxiao / Tingting)
      this._zhVoice =
        voices.find(v => /^zh(?:-CN|-Hans)?$/i.test(v.lang) && /xiaoyi|yunxia|xiaoxiao|yaoyao|tingting|meijia|huihui/i.test(v.name)) ||
        voices.find(v => /^zh(?:-CN|-Hans)?$/i.test(v.lang) && /online|natural|neural/i.test(v.name)) ||
        voices.find(v => /^zh(?:-|$)/i.test(v.lang)) ||
        null;
      // Prefer clear natural English voice for English jokes & vocabulary
      this._enVoice =
        voices.find(v => /^en-US$/i.test(v.lang) && /aria|jenny|samantha|siri|google us|zira|female/i.test(v.name)) ||
        voices.find(v => /^en-US$/i.test(v.lang)) ||
        voices.find(v => /^en(?:-|$)/i.test(v.lang)) ||
        null;
    };
    pick();
    window.speechSynthesis.addEventListener?.("voiceschanged", pick);
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  init() {
    this._bindVoices();
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this.makeNoiseBuffer(2);
      if (this.ambienceProfile) this.setAmbience(this.ambienceProfile, this.ambienceSegment);
    } catch {
      this.ctx = null;
    }
  }

  get ready() {
    return !!this.ctx && this.ctx.state === "running";
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.master && !this.muted) this.master.gain.value = this.volume;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : this.volume;
    if (m && typeof window !== "undefined") window.speechSynthesis?.cancel?.();
  }

  makeNoiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ----- low-level helpers -------------------------------------------------

  env(gainNode, t0, peak, attack, decay) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(peak, 0.0011), t0 + attack);
    g.exponentialRampToValueAtTime(0.001, t0 + attack + decay);
  }

  tone({ type = "sine", freq = 440, freqEnd = null, t0 = 0, dur = 0.15, peak = 0.2, attack = 0.01, output = this.master }) {
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      const start = this.ctx.currentTime + t0;
      osc.frequency.setValueAtTime(freq, start);
      if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), start + dur);
      this.env(g, start, peak, attack, dur);
      osc.connect(g).connect(output);
      osc.start(start);
      osc.stop(start + attack + dur + 0.05);
    } catch {
      /* ignore */
    }
  }

  noise({ t0 = 0, dur = 0.3, peak = 0.3, filterType = "lowpass", freq = 800, freqEnd = null, Q = 1, attack = 0.01, rate = 1 }) {
    if (!this.ctx) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      src.playbackRate.value = rate;
      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      const start = this.ctx.currentTime + t0;
      filter.frequency.setValueAtTime(freq, start);
      if (freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 10), start + dur);
      filter.Q.value = Q;
      const g = this.ctx.createGain();
      this.env(g, start, peak, attack, dur);
      src.connect(filter).connect(g).connect(this.master);
      src.start(start);
      src.stop(start + attack + dur + 0.1);
    } catch {
      /* ignore */
    }
  }

  /**
   * Sweet, gentle little-girl voice saying "比波比波" (unhurried, warm, joyful).
   * Uses local SpeechSynthesis sweet child-pitched voice when available, with a
   * gentle melodic Web Audio vocal fallback so it works offline & on WeChat too.
   */
  playNpcVoice(_profileKey = "angler", _variant = 0) {
    this.init();
    if (this.muted) return;
    const nowMs = Date.now();
    if (nowMs - this.lastVoiceAt < 280) return;
    this.lastVoiceAt = nowMs;

    const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (synth && typeof SpeechSynthesisUtterance === "function") {
      // Re-scan voices on demand in case browser loaded voices lazily
      if (!this._zhVoice) {
        const voices = synth.getVoices?.() || [];
        this._zhVoice =
          voices.find(v => /^zh(?:-CN|-Hans)?$/i.test(v.lang) && /xiaoyi|yunxia|xiaoxiao|yaoyao|tingting|meijia|huihui/i.test(v.name)) ||
          voices.find(v => /^zh(?:-CN|-Hans)?$/i.test(v.lang) && /online|natural|neural/i.test(v.name)) ||
          voices.find(v => /^zh(?:-|$)/i.test(v.lang)) ||
          null;
      }
      try {
        synth.cancel();
        const phrases = ["比波，比波！", "比波比波！", "比波比波呀！"];
        const u = new SpeechSynthesisUtterance(phrases[Math.floor(Math.random() * phrases.length)]);
        if (this._zhVoice) u.voice = this._zhVoice;
        u.lang = this._zhVoice?.lang || "zh-CN";
        u.pitch = 1.48;
        u.rate = 0.96;
        u.volume = clamp(this.volume, 0, 1);
        synth.speak(u);
        return;
      } catch {
        /* ignore */
      }
    }

    // Gentle, unhurried sweet little-girl melodic "比～波～比～波～" fallback
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const phrase = [
      { v: "bi", f0: 587, f1: 659, dur: 0.175, gap: 0.0 },
      { v: "bo", f0: 523, f1: 494, dur: 0.185, gap: 0.21 },
      { v: "bi", f0: 659, f1: 740, dur: 0.175, gap: 0.43 },
      { v: "bo", f0: 587, f1: 659, dur: 0.235, gap: 0.64 },
    ];
    phrase.forEach((syl) => {
      const start = now + syl.gap;
      const isBi = syl.v === "bi";
      try {
        const osc = this.ctx.createOscillator();
        const over = this.ctx.createOscillator();
        const overGain = this.ctx.createGain();
        const formant = this.ctx.createBiquadFilter();
        const out = this.ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(syl.f0 * 0.85, start);
        osc.frequency.exponentialRampToValueAtTime(syl.f0, start + 0.032);
        osc.frequency.exponentialRampToValueAtTime(syl.f1, start + syl.dur);

        over.type = "triangle";
        over.frequency.setValueAtTime(syl.f0 * 2, start);
        over.frequency.exponentialRampToValueAtTime(syl.f1 * 2, start + syl.dur);
        overGain.gain.value = 0.18;

        formant.type = "peaking";
        formant.frequency.setValueAtTime(isBi ? 2350 : 1150, start);
        formant.Q.value = 1.6;
        formant.gain.value = 5;

        this.env(out, start, 0.18, 0.028, syl.dur);
        osc.connect(formant);
        over.connect(overGain).connect(formant);
        formant.connect(out).connect(this.master);

        osc.start(start);
        over.start(start);
        osc.stop(start + syl.dur + 0.07);
        over.stop(start + syl.dur + 0.07);
      } catch {
        /* ignore */
      }
    });
  }

  /**
   * Lightweight English speech playback for jokes, vocabulary & sentences.
   * Safe no-op when muted or unsupported; supports instant replay.
   */
  speakEnglish(text, rate = 0.92) {
    this.init();
    if (this.muted || !text) return false;
    const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (!synth || typeof SpeechSynthesisUtterance !== "function") {
      this.play("click");
      return false;
    }
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      if (this._enVoice) u.voice = this._enVoice;
      u.lang = this._enVoice?.lang || "en-US";
      u.rate = clamp(rate, 0.7, 1.15);
      u.pitch = 1.06;
      u.volume = clamp(this.volume, 0, 1);
      synth.speak(u);
      return true;
    } catch {
      return false;
    }
  }

  stopSpeech() {
    if (typeof window !== "undefined") window.speechSynthesis?.cancel?.();
  }

  // ----- one-shot game cues ------------------------------------------------

  play(name, opts = {}) {
    if (!this.ctx) return;
    switch (name) {
      case "click":
        this.tone({ type: "sine", freq: 950, dur: 0.05, peak: 0.12 });
        break;
      case "error":
        this.tone({ type: "square", freq: 140, dur: 0.14, peak: 0.1 });
        break;
      case "whoosh":
        this.noise({ dur: 0.38, peak: 0.28, filterType: "bandpass", freq: 420, freqEnd: 1900, Q: 1.4, attack: 0.04 });
        break;
      case "splash": {
        const s = clamp(opts.strength ?? 1, 0.3, 2);
        this.noise({ dur: 0.45 * s, peak: 0.32 * s, filterType: "lowpass", freq: 1400, freqEnd: 260, attack: 0.005 });
        for (let i = 0; i < 3; i++) {
          this.tone({ type: "sine", freq: randRange(700, 1700), t0: randRange(0.06, 0.3), dur: 0.05, peak: 0.05 * s });
        }
        break;
      }
      case "plip":
        this.tone({ type: "sine", freq: 520, freqEnd: 300, dur: 0.09, peak: 0.1 });
        break;
      case "bite":
        this.tone({ type: "square", freq: 880, dur: 0.07, peak: 0.16 });
        this.tone({ type: "square", freq: 1318, t0: 0.08, dur: 0.09, peak: 0.16 });
        this.noise({ dur: 0.2, peak: 0.14, filterType: "lowpass", freq: 900, freqEnd: 300, attack: 0.005 });
        break;
      case "hook":
        this.tone({ type: "triangle", freq: 660, freqEnd: 990, dur: 0.12, peak: 0.18 });
        break;
      case "surgeWarn":
        this.tone({ type: "sawtooth", freq: 330, freqEnd: 440, dur: 0.16, peak: 0.1 });
        break;
      case "snap":
        this.noise({ dur: 0.12, peak: 0.4, filterType: "highpass", freq: 1800, attack: 0.002 });
        this.tone({ type: "sawtooth", freq: 320, freqEnd: 55, dur: 0.4, peak: 0.18 });
        break;
      case "escape":
        this.tone({ type: "sine", freq: 420, freqEnd: 210, dur: 0.35, peak: 0.12 });
        break;
      case "npcFail":
        this.tone({ type: "sine", freq: 640, freqEnd: 460, dur: 0.13, peak: 0.1 });
        this.tone({ type: "sine", freq: 480, freqEnd: 350, t0: 0.11, dur: 0.17, peak: 0.09 });
        break;
      case "dig":
        this.noise({ dur: 0.18, peak: 0.2, filterType: "bandpass", freq: 620, freqEnd: 320, Q: 1.1, attack: 0.01 });
        this.tone({ type: "triangle", freq: 587, t0: 0.1, dur: 0.12, peak: 0.14 });
        this.tone({ type: "triangle", freq: 880, t0: 0.19, dur: 0.16, peak: 0.16 });
        break;
      case "radar":
        this.tone({ type: "sine", freq: opts.freq ?? 920, dur: 0.06, peak: 0.07 });
        break;
      case "catch": {
        const notes = [523, 659, 784, 1046];
        notes.forEach((f, i) => this.tone({ type: "triangle", freq: f, t0: i * 0.09, dur: 0.16, peak: 0.16 }));
        this.tone({ type: "sine", freq: 2093, t0: 0.36, dur: 0.3, peak: 0.07 });
        break;
      }
      case "legendary": {
        const notes = [392, 523, 659, 784, 1046, 1318];
        notes.forEach((f, i) => this.tone({ type: "triangle", freq: f, t0: i * 0.11, dur: 0.22, peak: 0.17 }));
        this.noise({ t0: 0.1, dur: 0.8, peak: 0.06, filterType: "highpass", freq: 5000, attack: 0.2 });
        break;
      }
      case "levelup": {
        const notes = [440, 554, 659, 880];
        notes.forEach((f, i) => this.tone({ type: "square", freq: f, t0: i * 0.08, dur: 0.12, peak: 0.09 }));
        break;
      }
      case "buy":
        this.tone({ type: "sine", freq: 740, dur: 0.06, peak: 0.12 });
        this.tone({ type: "sine", freq: 988, t0: 0.07, dur: 0.08, peak: 0.12 });
        this.tone({ type: "sine", freq: 1975, t0: 0.13, dur: 0.12, peak: 0.06 });
        break;
      case "sell":
        this.tone({ type: "sine", freq: 1175, dur: 0.05, peak: 0.1 });
        this.tone({ type: "sine", freq: 1568, t0: 0.05, dur: 0.09, peak: 0.1 });
        break;
      default:
        break;
    }
  }

  /** Ratchet clicks while reeling; called every frame with held state. */
  reelTick(dt, active, speed = 1) {
    if (!this.ctx || !active) {
      this.reelAccum = 0;
      return;
    }
    this.reelAccum += dt * 13 * speed;
    while (this.reelAccum >= 1) {
      this.reelAccum -= 1;
      this.tone({ type: "triangle", freq: randRange(1750, 1950), dur: 0.014, peak: 0.075, attack: 0.002 });
    }
  }

  // ----- looping ambience ---------------------------------------------------

  stopAmbience() {
    if (!this.ambience) return;
    for (const t of this.ambience.timers) clearTimeout(t);
    for (const n of this.ambience.nodes) {
      try {
        n.stop ? n.stop() : n.disconnect();
      } catch {
        /* ignore */
      }
    }
    this.ambience = null;
  }

  setAmbience(profile, segment) {
    this.ambienceProfile = profile;
    this.ambienceSegment = segment;
    if (!this.ctx) return;
    this.stopAmbience();
    const amb = { nodes: [], timers: [] };
    this.ambience = amb;
    try {
      const water = this.ctx.createBufferSource();
      water.buffer = this.noiseBuffer;
      water.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 420;
      const wGain = this.ctx.createGain();
      wGain.gain.value = 0.05 * profile.waves;
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 0.03 * profile.waves;
      lfo.connect(lfoGain).connect(wGain.gain);
      water.connect(lp).connect(wGain).connect(this.master);
      water.start();
      lfo.start();
      amb.nodes.push(water, lfo);

      const wind = this.ctx.createBufferSource();
      wind.buffer = this.noiseBuffer;
      wind.loop = true;
      wind.playbackRate.value = 0.7;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 700;
      bp.Q.value = 0.6;
      const windGain = this.ctx.createGain();
      windGain.gain.value = 0.022 * profile.wind;
      wind.connect(bp).connect(windGain).connect(this.master);
      wind.start();
      amb.nodes.push(wind);

      const scheduleWildlife = () => {
        if (this.ambience !== amb) return;
        const seg = this.ambienceSegment;
        const daytime = seg === "day" || seg === "dawn";
        if (profile.birds && daytime) this.birdChirp();
        if (profile.gulls && seg !== "night") this.gullCry();
        if (profile.crickets && (seg === "night" || seg === "dusk")) this.cricket();
        amb.timers.push(setTimeout(scheduleWildlife, randRange(5000, 14000)));
      };
      amb.timers.push(setTimeout(scheduleWildlife, randRange(2000, 6000)));
    } catch {
      /* ignore */
    }
  }

  setAmbienceSegment(segment) {
    this.ambienceSegment = segment;
  }

  updateSeaSound(dt, mode) {
    if (!this.ready) return;
    if (!this.seaMusic) {
      this.seaMusic = this.ctx.createGain();
      this.seaMusic.gain.value = 0;
      this.seaMusic.connect(this.master);
    }
    if (this.seaMode !== mode) {
      this.seaMode = mode;
      this.seaDelay = 0;
      this.seaBeat = 0;
      this.seaMusic.gain.setTargetAtTime(mode === "outer" ? 0.46 : 0, this.ctx.currentTime, 0.3);
    }
    if (this.muted || !mode) return;
    this.seaDelay -= dt;
    if (this.seaDelay > 0) return;
    if (mode === "shore") {
      this.noise({ dur: 1.1, peak: 0.08, freq: 1140, freqEnd: 290, attack: 0.3 });
      if (this.seaBeat++ % 3 === 0) this.gullCry();
      this.seaDelay = randRange(2.6, 4.1);
      return;
    }
    const motif = [146.83, 220, 293.66, 261.63, 130.81, 196, 261.63, 220, 116.54, 174.61, 233.08, 196, 110, 164.81, 220, 261.63];
    const i = this.seaBeat++ % motif.length;
    this.tone({ type: "triangle", freq: motif[i], dur: 0.18, peak: 0.12, output: this.seaMusic });
    if (i % 2 === 0) this.tone({ type: "sine", freq: 92, freqEnd: 43, dur: 0.15, peak: 0.24, output: this.seaMusic });
    if (i % 4 === 2) this.tone({ type: "triangle", freq: motif[i] * 2, dur: 0.38, peak: 0.065, output: this.seaMusic });
    this.seaDelay += 0.24;
  }

  birdChirp() {
    const base = randRange(2100, 3300);
    for (let i = 0; i < 3; i++) {
      this.tone({ type: "sine", freq: base + i * randRange(60, 200), freqEnd: base * 1.25, t0: i * 0.11, dur: 0.07, peak: 0.035 });
    }
  }

  gullCry() {
    this.tone({ type: "sawtooth", freq: randRange(1100, 1400), freqEnd: randRange(600, 750), dur: 0.5, peak: 0.028, attack: 0.08 });
  }

  cricket() {
    for (let i = 0; i < 5; i++) {
      this.tone({ type: "sine", freq: 4200, t0: i * 0.07, dur: 0.03, peak: 0.018 });
    }
  }
}

export const audio = new AudioManager();
