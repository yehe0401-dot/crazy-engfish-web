// Real offline ABC vocal audio + procedural Web Audio SFX (WeChat & Web compatible).

import { clamp, randRange } from "../utils/utils.js";
import {
  ABC_SONG_TIMINGS,
  ALPHABET_AUDIO_MANIFEST,
  resolveAbcLetterAtSec,
  resolveCurrentLetter,
} from "../data/abcSongTimings.js";

export { ABC_SONG_TIMINGS, ALPHABET_AUDIO_MANIFEST, resolveAbcLetterAtSec, resolveCurrentLetter };

export const ABC_COMBO_RATES = Object.freeze([1.0, 1.0, 1.12, 1.24, 1.36, 1.48]);

export function getAbcComboPlaybackRate(combo = 0) {
  const safe = Math.max(0, Math.floor(Number(combo) || 0));
  const idx = Math.min(safe, ABC_COMBO_RATES.length - 1);
  return ABC_COMBO_RATES[idx];
}

export const ABC_AUDIO_CONFIG = Object.freeze({
  melody: "PUBLIC_DOMAIN_ABC_SONG",
  synthesis: "PROCEDURAL_WEB_AUDIO",
  timbre: "SOFT_MUSIC_BOX",
  baseBPM: 92,
  tempoByCombo: Object.freeze([0.80, 1.00, 1.15, 1.30, 1.45, 1.60]),
  maxTempoMultiplier: 1.60,
  preservePitch: true,
  preserveMelodyPosition: true,
  smoothTempoTransition: true,
  reuseExistingZoneCombo: true,
  reuseExistingAudioManager: true,
  createIndependentComboSystem: false,
  affectFishingDifficulty: false,
  introduceRhythmGameplay: false,
  externalAudioFiles: false,
});

export function getFishingMusicBPM(combo = 0) {
  const index = Math.min(
    Math.max(0, Math.floor(Number(combo) || 0)),
    ABC_AUDIO_CONFIG.tempoByCombo.length - 1
  );
  const mult = Math.min(ABC_AUDIO_CONFIG.maxTempoMultiplier, ABC_AUDIO_CONFIG.tempoByCombo[index]);
  return ABC_AUDIO_CONFIG.baseBPM * mult;
}

// Public-domain ABC / Twinkle melody in C5 major: [frequencyHz, durationInBeats]
// Exact frequencies are constant (preservePitch: true); only beat duration scales with BPM.
const _N = {
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.00,
};
export const ABC_MELODY_NOTES = Object.freeze([
  // A B C D E F G
  [_N.C5, 1], [_N.C5, 1], [_N.G5, 1], [_N.G5, 1], [_N.A5, 1], [_N.A5, 1], [_N.G5, 2],
  // H I J K L-M-N-O P
  [_N.F5, 1], [_N.F5, 1], [_N.E5, 1], [_N.E5, 1], [_N.D5, 0.5], [_N.D5, 0.5], [_N.D5, 0.5], [_N.D5, 0.5], [_N.C5, 2],
  // Q R S, T U V
  [_N.G5, 1], [_N.G5, 1], [_N.F5, 2], [_N.E5, 1], [_N.E5, 1], [_N.D5, 2],
  // W X, Y and Z
  [_N.G5, 1], [_N.G5, 1], [_N.F5, 2], [_N.E5, 1], [_N.E5, 1], [_N.D5, 2],
  // Now I know my A B Cs
  [_N.C5, 1], [_N.C5, 1], [_N.G5, 1], [_N.G5, 1], [_N.A5, 1], [_N.A5, 1], [_N.G5, 2],
  // Next time won't you sing with me
  [_N.F5, 1], [_N.F5, 1], [_N.E5, 1], [_N.E5, 1], [_N.D5, 1], [_N.D5, 1], [_N.C5, 2],
]);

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
    this._biboBuffer = null;
    this._biboLoading = false;
    this._biboEl = typeof Audio === 'function' ? new Audio('./assets/audio/bibobibo.mp3') : null;
    if (this._biboEl) this._biboEl.preload = 'auto';
    // 3 seamless looping ambient/BGM tracks decoded once into Web Audio buffers
    // (runs 100% on native audio thread — ZERO per-frame HTMLAudio IPC stutter!)
    this._loopDefs = {
      bgm: { src: "./assets/audio/deep_sea_bgm_loop.mp3", gain: null, node: null, loading: false, target: 0 },
      shore: { src: "./assets/audio/shore_seagulls_loop.mp3", gain: null, node: null, loading: false, target: 0 },
      waves: { src: "./assets/audio/ocean_waves_loop.mp3", gain: null, node: null, loading: false, target: 0 },
    };
    this._lastLoopMode = null;
    // FISHING_ABC_COMBO_AUDIO_V1 state
    this._abcActive = false;
    this._abcNoteIndex = 0;
    this._abcBeatAccum = 0;
    this._abcTargetBpm = getFishingMusicBPM(0);
    this._abcCurrentBpm = this._abcTargetBpm;
    this._abcCombo = 0;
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

  /** Decode and start all 3 looping tracks on the native Web Audio thread (runs once). */
  _startLoops() {
    if (!this.ctx || !this.master || typeof fetch !== "function") return;
    for (const track of Object.values(this._loopDefs)) {
      if (track.node || track.loading) continue;
      track.loading = true;
      fetch(track.src)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (!decoded || !this.ctx || !this.master) return;
          const srcNode = this.ctx.createBufferSource();
          srcNode.buffer = decoded;
          srcNode.loop = true;
          const g = this.ctx.createGain();
          g.gain.value = track.target;
          srcNode.connect(g).connect(this.master);
          srcNode.start(0);
          track.node = srcNode;
          track.gain = g;
        })
        .catch(() => {})
        .finally(() => { track.loading = false; });
    }
  }

  _applyLoopTargets(tau = 0.45) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const track of Object.values(this._loopDefs)) {
      if (track.gain) {
        try {
          track.gain.gain.setTargetAtTime(track.target, now, tau);
        } catch {
          track.gain.gain.value = track.target;
        }
      }
    }
  }

  init() {
    this._bindVoices();
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      this._startLoops();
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
      this._loadBiboBuffer();
      this._startLoops();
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
  _loadBiboBuffer() {
    if (this._biboBuffer || this._biboLoading || !this.ctx || typeof fetch !== 'function') return;
    this._biboLoading = true;
    fetch('./assets/audio/bibobibo.mp3')
      .then(r => r.ok ? r.arrayBuffer() : null)
      .then(buf => buf && this.ctx ? this.ctx.decodeAudioData(buf) : null)
      .then(decoded => { if (decoded) this._biboBuffer = decoded; })
      .catch(() => {})
      .finally(() => { this._biboLoading = false; });
  }

  /**
   * Play the real sweet child voice clip (bibobibo.mp3) with slight natural pitch variation.
   */
  playNpcVoice(_profileKey = "angler", _variant = 0) {
    this.init();
    if (this.muted) return;
    const nowMs = Date.now();
    if (nowMs - this.lastVoiceAt < 220) return;
    this.lastVoiceAt = nowMs;

    if (this.ctx && this._biboBuffer) {
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this._biboBuffer;
        src.playbackRate.value = randRange(0.96, 1.05);
        const g = this.ctx.createGain();
        g.gain.value = 0.95;
        src.connect(g).connect(this.master);
        src.start();
        return;
      } catch { /* fall through to HTMLAudio */ }
    }
    this._loadBiboBuffer();
    if (this._biboEl) {
      try {
        this._biboEl.pause();
        this._biboEl.currentTime = 0;
        this._biboEl.volume = clamp(this.volume, 0, 1);
        this._biboEl.play().catch(() => {});
      } catch { /* ignore */ }
    }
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

  /**
   * Lightweight shared Animalese-style syllable synthesizer using Web Audio oscillators.
   * Zero external audio files; pitch & speed adapt per resident voiceProfile.
   */
  speakAnimalese(voiceProfile = {}, syllableCount = 5) {
    this.init();
    if (this.muted || !this.ctx) return false;
    const basePitch = clamp(Number(voiceProfile?.pitch) || 1.0, 0.72, 1.48);
    const speed = clamp(Number(voiceProfile?.speed) || 1.0, 0.75, 1.4);
    const step = 0.075 / speed;
    const vowels = [440, 520, 587, 659, 494, 554];
    for (let i = 0; i < Math.min(8, Math.max(2, syllableCount | 0)); i++) {
      const f = vowels[(i * 7 + Math.round(basePitch * 10)) % vowels.length] * basePitch;
      this.tone({
        type: i % 2 === 0 ? "triangle" : "sine",
        freq: f,
        freqEnd: f * (i % 3 === 0 ? 1.12 : 0.94),
        dur: step * 0.85,
        delay: i * step,
        peak: 0.09,
      });
    }
    return true;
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
    this.seaMode = mode;
    if (mode === this._lastLoopMode) return;
    this._lastLoopMode = mode;
    if (!mode) {
      this._loopDefs.bgm.target = 0;
      this._loopDefs.shore.target = 0;
      this._loopDefs.waves.target = 0;
    } else if (mode === "shore") {
      this._loopDefs.bgm.target = 0.24;
      this._loopDefs.shore.target = 0.44;
      this._loopDefs.waves.target = 0.06;
    } else {
      this._loopDefs.bgm.target = 0.28;
      this._loopDefs.shore.target = 0.0;
      this._loopDefs.waves.target = 0.42;
    }
    this._applyLoopTargets(0.5);
  }

  /** Plays a single soft music-box note at fixed pitch `freq` with duration scaled by current BPM. */
  _playMusicBoxNote(freq, durSec) {
    if (this.muted || !this.ctx || !this.master || !freq) return;
    try {
      const now = this.ctx.currentTime;
      const safeDur = clamp(durSec, 0.08, 1.35);

      const oscMain = this.ctx.createOscillator();
      const oscShimmer = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const shimmerGain = this.ctx.createGain();

      oscMain.type = "sine";
      oscMain.frequency.setValueAtTime(freq, now);
      oscShimmer.type = "triangle";
      oscShimmer.frequency.setValueAtTime(freq * 2, now);

      shimmerGain.gain.setValueAtTime(0.14, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.115, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

      oscMain.connect(gain);
      oscShimmer.connect(shimmerGain).connect(gain);
      gain.connect(this.master);

      oscMain.start(now);
      oscShimmer.start(now);
      oscMain.stop(now + safeDur + 0.02);
      oscShimmer.stop(now + safeDur + 0.02);
    } catch {
      /* ignore Web Audio scheduling errors */
    }
  }

  /**
   * FISHING_ABC_COMBO_AUDIO_V1 per-frame driver.
   * - Automatically plays public-domain ABC song while fishing (`active === true`).
   * - Smoothly interpolates BPM from existing `zoneCombo.streak`.
   * - Preserves current melody note index and pitch on tempo changes.
   */
  _ensureAbcVocalAudio() {
    if (this._abcVocalEl) return this._abcVocalEl;
    if (typeof (typeof window !== "undefined" ? window : {}).wx !== "undefined" && typeof (typeof window !== "undefined" ? window : {}).wx.createInnerAudioContext === "function") {
      try {
        const inner = (typeof window !== "undefined" ? window : {}).wx.createInnerAudioContext();
        inner.src = ABC_SONG_TIMINGS.file;
        inner.loop = true;
        inner.obeyMuteSwitch = false;
        this._abcVocalKind = "wx";
        this._abcVocalEl = inner;
        return inner;
      } catch {
        return null;
      }
    }
    if (typeof Audio === "undefined") return null;
    try {
      const el = new Audio(`./${ABC_SONG_TIMINGS.file}`);
      el.loop = true;
      el.preload = "auto";
      if ("preservesPitch" in el) el.preservesPitch = true;
      if ("mozPreservesPitch" in el) el.mozPreservesPitch = true;
      if ("webkitPreservesPitch" in el) el.webkitPreservesPitch = true;
      this._abcVocalKind = "web";
      this._abcVocalEl = el;
      return el;
    } catch {
      return null;
    }
  }

  startFishingAbcSession({ combo = 0 } = {}) {
    const safeCombo = Math.max(0, Math.floor(Number(combo) || 0));
    const rate = getAbcComboPlaybackRate(safeCombo);
    this._abcCombo = safeCombo;
    this._abcPlaybackRate = rate;
    this._abcFallbackSec = 0;
    this._abcActive = true;
    this._abcRealPlaying = false;
    this._abcTargetBpm = getFishingMusicBPM(safeCombo);
    this._abcCurrentBpm = this._abcTargetBpm;

    if (this._loopDefs?.bgm) {
      this._loopDefs.bgm.target = Math.min(this._loopDefs.bgm.target, 0.05);
      this._applyLoopTargets(0.25);
    }

    const el = this._ensureAbcVocalAudio();
    if (!el) return;
    try {
      el.volume = this.muted ? 0 : clamp(this.volume * 0.92, 0, 1);
      if (this._abcVocalKind === "wx") {
        el.playbackRate = rate;
        el.seek?.(0);
        el.play();
        this._abcRealPlaying = true;
      } else {
        el.playbackRate = rate;
        if ("preservesPitch" in el) el.preservesPitch = true;
        if ("webkitPreservesPitch" in el) el.webkitPreservesPitch = true;
        el.currentTime = 0;
        const p = el.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            if (this._abcActive) this._abcRealPlaying = true;
          }).catch(() => {
            this._abcRealPlaying = false;
          });
        } else {
          this._abcRealPlaying = true;
        }
      }
    } catch {
      this._abcRealPlaying = false;
    }
  }

  stopFishingAbcSession() {
    this._abcActive = false;
    this._abcRealPlaying = false;
    this._abcFallbackSec = 0;
    this._lastLoopMode = null;
    const el = this._abcVocalEl;
    if (!el) return;
    try {
      if (this._abcVocalKind === "wx") {
        el.stop?.();
      } else {
        el.pause();
        el.currentTime = 0;
      }
    } catch {}
  }

  getFishingAbcClockState() {
    const total = ABC_SONG_TIMINGS.totalDurationSec;
    const el = this._abcVocalEl;
    let sec = this._abcFallbackSec || 0;
    let usingRealAudio = false;
    if (this._abcActive && el && this._abcRealPlaying) {
      const t = Number(el.currentTime);
      if (Number.isFinite(t) && t >= 0) {
        sec = ((t % total) + total) % total;
        usingRealAudio = true;
      }
    } else {
      sec = ((sec % total) + total) % total;
    }
    const cue = resolveAbcLetterAtSec(sec);
    return {
      active: Boolean(this._abcActive),
      currentSec: Number(sec.toFixed(3)),
      totalDurationSec: total,
      progressRatio: clamp(sec / total, 0, 1),
      letterIndex: cue.index,
      letter: cue.letter,
      playbackRate: this._abcPlaybackRate || 1.0,
      combo: this._abcCombo || 0,
      usingRealAudio,
      assetId: ABC_SONG_TIMINGS.assetId,
    };
  }

  updateFishingAbcMusic(dt, { active = false, combo = 0 } = {}) {
    const safeDt = clamp(Number(dt) || 0, 0, 0.25);
    if (!active) {
      if (this._abcActive) this.stopFishingAbcSession();
      return;
    }
    if (!this._abcActive) {
      this.startFishingAbcSession({ combo });
      return;
    }
    const rate = this._abcPlaybackRate || 1.0;
    this._abcFallbackSec = ((this._abcFallbackSec || 0) + safeDt * rate) % ABC_SONG_TIMINGS.totalDurationSec;
    if (this._abcVocalEl) {
      try {
        this._abcVocalEl.volume = this.muted ? 0 : clamp(this.volume * 0.92, 0, 1);
      } catch {}
    }
  }

  getFishingAbcDebugState() {
    return this.getFishingAbcClockState();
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
