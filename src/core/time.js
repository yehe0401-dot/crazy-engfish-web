// Eternal Starry Night Hyrule Clock (Daytime cancelled per user request).
// Smoothly cycles through luminous moonlit night hours (21:00 -> 03:30) forever.

const NIGHT_LOOP_SEC = 18 * 60; // 18-minute gentle moonlit sky drift

export class GameClock {
  constructor() {
    this.cycleSec = 0;
    this.hours = 22.2;
  }

  advance(dt) {
    this.cycleSec = (this.cycleSec + dt) % NIGHT_LOOP_SEC;
    const t = this.cycleSec / NIGHT_LOOP_SEC;
    // Gently drift between 21:00 and 03:30 while keeping constant starry moonlit night
    this.hours = (21.0 + t * 6.5) % 24;
  }

  get segment() {
    return "night";
  }

  get remainingSec() {
    return NIGHT_LOOP_SEC - this.cycleSec;
  }

  get countdownText() {
    return "永夜星海";
  }

  /** Always 0 (full starry moonlit night). */
  get dayFactor() {
    return 0;
  }
}
