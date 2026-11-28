// Fully procedural Web Audio sound design: no external files, every cue is
// synthesized. Each public method is safe to call even if the AudioContext
// could not be created — the game must run silently without errors.

import { clamp, randRange } from "../utils/utils.js";

const NPC_VOICE_PROFILES = {
  tavern: { base: 340, span: 150, wave: "triangle", count: [4, 5], step: 0.095, formant: [950, 1750], cheer: 1.18 },
  owner: { base: 255, span: 110, wave: "triangle", count: [4, 5], step: 0.105, formant: [780, 1450], cheer: 1.08 },
  merchant: { base: 430, span: 190, wave: "sine", count: [3, 5], step: 0.085, formant: [1150, 2100], cheer: 1.22 },
  shipwright: { base: 215, span: 95, wave: "triangle", count: [3, 4], step: 0.11, formant: [680, 1280], cheer: 1.06 },
  captain: { base: 285, span: 135, wave: "triangle", count: [4, 5], step: 0.092, formant: [860, 1620], cheer: 1.15 },
  angler: { base: 375, span: 175, wave: "sine", count: [3, 5], step: 0.088, formant: [1050, 2050], cheer: 1.2 },
};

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
   * Kid-friendly playful gibberish syllables ("比波比波 / 哒嘀咕噜 / 哔哩啵噜")
   * synthesized via Web Audio formants — zero external audio files.
   */
  playNpcVoice(profileKey = "angler", variant = 0) {
    this.init();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastVoiceAt < 0.18) return;
    this.lastVoiceAt = now;

    const spec = NPC_VOICE_PROFILES[profileKey] || NPC_VOICE_PROFILES.angler;
    const pitchShift = 1 + (((Math.abs(Number(variant) || 0) % 5) - 2) * 0.075);
    const count = spec.count[0] + Math.floor(Math.random() * (spec.count[1] - spec.count[0] + 1));
    const patterns = [
      [1.0, 1.24, 0.96, 1.32, 1.12],
      [1.18, 0.92, 1.26, 1.04, 1.35],
      [0.95, 1.15, 1.3, 1.0, 1.22],
    ];
    const pattern = patterns[Math.floor(Math.random() * patterns.length)];

    for (let i = 0; i < count; i++) {
      const t0 = i * spec.step + randRange(0, 0.014);
      const isLast = i === count - 1;
      const mul = pattern[i % pattern.length];
      const fStart = clamp((spec.base * mul + randRange(-18, 22)) * pitchShift, 150, 920);
      const fEnd = clamp(fStart * (isLast ? spec.cheer : i % 2 === 0 ? 1.14 : 0.88), 140, 1080);
      const dur = isLast ? 0.115 : 0.075;

      try {
        const start = now + t0;
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const formant = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        const overGain = this.ctx.createGain();

        osc.type = spec.wave;
        osc.frequency.setValueAtTime(fStart * 0.86, start);
        osc.frequency.exponentialRampToValueAtTime(fStart, start + 0.016);
        osc.frequency.exponentialRampToValueAtTime(fEnd, start + dur);

        overtone.type = "sine";
        overtone.frequency.setValueAtTime(fStart * 2, start);
        overtone.frequency.exponentialRampToValueAtTime(fEnd * 2, start + dur);
        overGain.gain.value = 0.24;

        formant.type = "bandpass";
        const fVowel = randRange(spec.formant[0], spec.formant[1]) * pitchShift;
        formant.frequency.setValueAtTime(fVowel, start);
        formant.frequency.exponentialRampToValueAtTime(clamp(fVowel * (i % 2 === 0 ? 1.2 : 0.82), 500, 2800), start + dur);
        formant.Q.value = 2.2;

        this.env(g, start, 0.19, 0.012, dur);

        osc.connect(formant);
        overtone.connect(overGain).connect(formant);
        formant.connect(g).connect(this.master);

        // Soft consonant pop ("b/p/d") at syllable start
        this.noise({ t0, dur: 0.016, peak: 0.032, filterType: "bandpass", freq: fVowel * 1.1, Q: 2.0, attack: 0.002 });

        osc.start(start);
        overtone.start(start);
        osc.stop(start + dur + 0.05);
        overtone.stop(start + dur + 0.05);
      } catch {
        /* ignore */
      }
    }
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
        this.tone({ type: "triangle", freq: 390, freqEnd: 250, dur: 0.14, peak: 0.09 });
        this.tone({ type: "triangle", freq: 270, freqEnd: 175, t0: 0.12, dur: 0.18, peak: 0.085 });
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
      // water lapping: looped noise, lowpass, slow LFO on gain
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

      // wind: looped noise through gentle bandpass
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
    // Original four-bar motif, synthesized on demand.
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
