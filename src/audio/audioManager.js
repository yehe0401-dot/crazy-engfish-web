// Fully procedural Web Audio sound design: no external files, every cue is
// synthesized. Each public method is safe to call even if the AudioContext
// could not be created — the game must run silently without errors.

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
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  init() {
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
   * Unified cute little-girl "比波比波 (bi-bo-bi-bo)" procedural voice cue.
   * 100% Web Audio API dual-formant synthesis — original & copyright-free.
   */
  playNpcVoice(_profileKey = "angler", _variant = 0) {
    this.init();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastVoiceAt < 0.16) return;
    this.lastVoiceAt = now;

    // Sweet little-girl melodic "bi - bo - bi - bo!" contours (all bright & playful)
    const melodies = [
      [
        { v: "bi", f0: 660, f1: 760, dur: 0.088 },
        { v: "bo", f0: 560, f1: 525, dur: 0.095 },
        { v: "bi", f0: 700, f1: 810, dur: 0.088 },
        { v: "bo", f0: 590, f1: 685, dur: 0.125 },
      ],
      [
        { v: "bi", f0: 690, f1: 790, dur: 0.085 },
        { v: "bo", f0: 575, f1: 540, dur: 0.09 },
        { v: "bi", f0: 740, f1: 845, dur: 0.085 },
        { v: "bo", f0: 620, f1: 730, dur: 0.125 },
      ],
      [
        { v: "bi", f0: 640, f1: 730, dur: 0.088 },
        { v: "bo", f0: 580, f1: 620, dur: 0.092 },
        { v: "bi", f0: 720, f1: 820, dur: 0.088 },
        { v: "bo", f0: 605, f1: 695, dur: 0.12 },
      ],
    ];
    const phrase = melodies[Math.floor(Math.random() * melodies.length)];
    const jitter = randRange(0.97, 1.04);

    phrase.forEach((syl, idx) => {
      const t0 = idx * 0.102;
      const start = now + t0;
      const dur = syl.dur;
      const fStart = syl.f0 * jitter;
      const fEnd = syl.f1 * jitter;
      const isBi = syl.v === "bi";

      try {
        // Warm vocal source: pure sine + soft triangle harmonic (cute, never harsh)
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const mix = this.ctx.createGain();
        const subGain = this.ctx.createGain();
        osc1.type = "sine";
        osc2.type = "triangle";
        subGain.gain.value = 0.28;

        // Soft "b" lip-pop onset glide
        osc1.frequency.setValueAtTime(fStart * 0.72, start);
        osc1.frequency.exponentialRampToValueAtTime(fStart, start + 0.018);
        osc1.frequency.exponentialRampToValueAtTime(fEnd, start + dur);

        osc2.frequency.setValueAtTime(fStart * 1.44, start);
        osc2.frequency.exponentialRampToValueAtTime(fStart * 2.0, start + 0.018);
        osc2.frequency.exponentialRampToValueAtTime(fEnd * 2.0, start + dur);

        // Gentle cheerful vibrato on the last syllable
        let vib = null;
        if (idx === phrase.length - 1) {
          vib = this.ctx.createOscillator();
          const vibGain = this.ctx.createGain();
          vib.frequency.value = 7.5;
          vibGain.gain.value = 11;
          vib.connect(vibGain).connect(osc1.frequency);
          vib.start(start);
          vib.stop(start + dur + 0.06);
        }

        // Dual vocal formant filters for clear "bi" (i) vs "bo" (o)
        const f1 = this.ctx.createBiquadFilter();
        f1.type = "bandpass";
        f1.frequency.setValueAtTime(isBi ? 460 : 660, start);
        f1.Q.value = 1.8;

        const f2 = this.ctx.createBiquadFilter();
        f2.type = "bandpass";
        f2.frequency.setValueAtTime(isBi ? 2550 : 1220, start);
        f2.Q.value = 2.6;

        const f1Gain = this.ctx.createGain();
        const f2Gain = this.ctx.createGain();
        f1Gain.gain.value = 0.75;
        f2Gain.gain.value = isBi ? 0.65 : 0.45;

        // Direct gentle body tone so the voice stays crystal clear and cute
        const bodyGain = this.ctx.createGain();
        bodyGain.gain.value = 0.42;

        const out = this.ctx.createGain();
        this.env(out, start, 0.2, 0.014, dur);

        osc1.connect(mix);
        osc2.connect(subGain).connect(mix);
        mix.connect(f1).connect(f1Gain).connect(out);
        mix.connect(f2).connect(f2Gain).connect(out);
        osc1.connect(bodyGain).connect(out);
        out.connect(this.master);

        // Tiny soft "b" plosive puff
        this.noise({ t0, dur: 0.01, peak: 0.018, filterType: "lowpass", freq: 900, attack: 0.002 });

        osc1.start(start);
        osc2.start(start);
        osc1.stop(start + dur + 0.06);
        osc2.stop(start + dur + 0.06);
      } catch {
        /* ignore */
      }
    });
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

  /**
   * Per-location ambient bed: lapping water + wind, plus randomized wildlife
   * chirps appropriate to the location and time of day.
   */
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
