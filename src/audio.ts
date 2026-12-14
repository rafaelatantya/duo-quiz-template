// Offline Web Audio API Sound Engine (Duolingo-inspired chimes)
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
  }

  isMuted(): boolean {
    return this.muted;
  }

  // Helper: synthesize a crystalline Duolingo-style glockenspiel/bell note
  private playBellNote(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    volume: number
  ): void {
    // Fundamental + bright bell harmonics (2x & 3x) for crisp "ting!" resonance
    const partials = [
      { mult: 1, gain: volume, dur: duration },
      { mult: 2, gain: volume * 0.32, dur: duration * 0.65 },
      { mult: 3.01, gain: volume * 0.12, dur: duration * 0.4 }
    ];

    partials.forEach(({ mult, gain, dur }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * mult, startTime);

      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(gain, startTime + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.02);
    });
  }

  // Iconic Duolingo-style "ba-DING!" bright bell chime (B5 -> E6)
  playCorrect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playBellNote(ctx, 987.77, now, 0.22, 0.22);        // B5 ("ba-")
    this.playBellNote(ctx, 1318.51, now + 0.085, 0.52, 0.28); // E6 ("-DING!")
  }

  // Soft Duolingo-style descending muted double-boop
  playWrong(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [
      { freq: 246.94, start: 0, dur: 0.14 },     // B3
      { freq: 196.0, start: 0.11, dur: 0.26 }    // G3
    ];

    notes.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + start + dur);

      g.gain.setValueAtTime(0.0001, now + start);
      g.gain.linearRampToValueAtTime(0.22, now + start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });
  }

  playClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.1, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playHint(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(987.77, now + 0.12);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playComplete(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [
      { freq: 523.25, start: 0.0, dur: 0.14 },
      { freq: 659.25, start: 0.11, dur: 0.14 },
      { freq: 783.99, start: 0.22, dur: 0.14 },
      { freq: 1046.5, start: 0.34, dur: 0.45 }
    ];

    notes.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);

      g.gain.setValueAtTime(0.0001, now + start);
      g.gain.exponentialRampToValueAtTime(0.22, now + start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });
  }
}

export const sound = new SoundEngine();
