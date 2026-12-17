export type SoundProfile = 'wood' | 'marble' | 'club' | 'synth';

class ChessAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.72;
  private profile: SoundProfile = 'wood';

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
  }

  public setProfile(profile: SoundProfile) {
    this.profile = profile;
  }

  private playFilteredClick(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    q: number,
    decay: number,
    gainAmt: number,
    toneFreq?: number
  ) {
    // Short filtered noise burst for tactile surface impact
    const sampleCount = Math.floor(ctx.sampleRate * decay);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, 2.8);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainAmt * this.volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + decay);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(startTime);
    noise.stop(startTime + decay + 0.01);

    // Optional resonant body thump/clink
    if (toneFreq) {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = this.profile === 'synth' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(toneFreq, startTime);
      osc.frequency.exponentialRampToValueAtTime(toneFreq * 0.58, startTime + decay * 0.9);
      oscGain.gain.setValueAtTime(gainAmt * 0.55 * this.volume, startTime);
      oscGain.gain.exponentialRampToValueAtTime(0.001, startTime + decay);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + decay + 0.01);
    }
  }

  private getProfileAcoustic(): { freq: number; q: number; decay: number; tone: number } {
    const jitter = 0.92 + Math.random() * 0.16;
    switch (this.profile) {
      case 'wood':
        return { freq: 620 * jitter, q: 2.4, decay: 0.095, tone: 195 * jitter };
      case 'marble':
        return { freq: 1850 * jitter, q: 5.0, decay: 0.085, tone: 680 * jitter };
      case 'club':
        return { freq: 440 * jitter, q: 1.8, decay: 0.11, tone: 150 * jitter };
      case 'synth':
        return { freq: 1200 * jitter, q: 3.8, decay: 0.11, tone: 420 * jitter };
    }
  }

  public playSelect() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const ac = this.getProfileAcoustic();
    this.playFilteredClick(ctx, now, ac.freq * 1.45, ac.q, 0.04, 0.22, ac.tone * 1.6);
  }

  public playMove() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const ac = this.getProfileAcoustic();
    this.playFilteredClick(ctx, now, ac.freq, ac.q, ac.decay, 0.72, ac.tone);
  }

  public playCapture() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const ac = this.getProfileAcoustic();
    // Primary heavier strike + secondary piece knockoff clatter
    this.playFilteredClick(ctx, now, ac.freq * 0.82, ac.q * 0.85, ac.decay * 1.35, 0.95, ac.tone * 0.78);
    this.playFilteredClick(ctx, now + 0.055, ac.freq * 1.35, ac.q, 0.07, 0.45, ac.tone * 1.25);
  }

  public playCastle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const ac = this.getProfileAcoustic();
    this.playFilteredClick(ctx, now, ac.freq, ac.q, ac.decay, 0.7, ac.tone);
    this.playFilteredClick(ctx, now + 0.13, ac.freq * 1.12, ac.q, ac.decay, 0.68, ac.tone * 1.15);
  }

  public playCheck() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 tense fifth
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.085);
      gain.gain.setValueAtTime(0.001, now + i * 0.085);
      gain.gain.linearRampToValueAtTime(0.26 * this.volume, now + i * 0.085 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.085 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.085);
      osc.stop(now + i * 0.085 + 0.3);
    });
  }

  public playPromote() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22 * this.volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playVictory() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18 * this.volume, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.95);
    });
  }

  public playDraw() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 392, 349.23];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18 * this.volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public playIllegal() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.14);
    gain.gain.setValueAtTime(0.24 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playSuccess() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2 * this.volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }
}

export const chessAudio = new ChessAudioEngine();
