/**
 * AudioController.ts
 * 100% procedural Web Audio API sound engine for manual driving:
 * - RPM & throttle-load modulated multi-harmonic engine synth
 * - Starter motor cranking pulse
 * - Engine stall sputter/thud
 * - Gear-grind metallic crunch
 * - Mechanical gear-shift clack & handbrake ratchet
 */
export class AudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private muted = false;
  private initialized = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.03);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public suspendForPause(): void {
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.masterGain = master;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      filter.Q.value = 1.6;

      const engGain = ctx.createGain();
      engGain.gain.value = 0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 45;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 22.5;

      const osc3 = ctx.createOscillator();
      osc3.type = 'square';
      osc3.frequency.value = 90;

      const g3 = ctx.createGain();
      g3.gain.value = 0.14;

      osc1.connect(filter);
      osc2.connect(filter);
      osc3.connect(g3);
      g3.connect(filter);
      filter.connect(engGain);
      engGain.connect(master);

      osc1.start();
      osc2.start();
      osc3.start();

      this.engineFilter = filter;
      this.engineGain = engGain;
      this.oscPrimary = osc1;
      this.oscSub = osc2;
      this.oscHarmonic = osc3;
      this.initialized = true;
    } catch {
      // Ignore if browser blocks audio context creation before gesture
    }
  }

  public updateEngine(rpm: number, throttle: number, running: boolean, starting: boolean, active: boolean): void {
    if (!this.initialized || !this.ctx || !this.engineGain || !this.engineFilter) return;
    if (!active || (!running && !starting && rpm < 60)) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      return;
    }

    const t = this.ctx.currentTime;
    // 4-cylinder firing frequency = (RPM / 60) * 2
    const firingHz = Math.max(18, (rpm / 60) * 2);
    this.oscPrimary?.frequency.setTargetAtTime(firingHz, t, 0.025);
    this.oscSub?.frequency.setTargetAtTime(firingHz * 0.5, t, 0.025);
    this.oscHarmonic?.frequency.setTargetAtTime(firingHz * 2, t, 0.025);

    const rpmNorm = Math.min(1, rpm / 6500);
    const cutoff = 180 + rpmNorm * 1450 + throttle * 550;
    this.engineFilter.frequency.setTargetAtTime(cutoff, t, 0.03);

    const targetVol = starting ? 0.16 : 0.14 + rpmNorm * 0.18 + throttle * 0.09;
    this.engineGain.gain.setTargetAtTime(targetVol, t, 0.04);
  }

  public playShiftClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.055);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playGearGrind(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.28);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const chatter = Math.sin((i / this.ctx.sampleRate) * 2 * Math.PI * 52) > 0 ? 1 : 0.25;
      data[i] = (Math.random() * 2 - 1) * chatter;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 920;
    bp.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.01, t + 0.28);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(t);
  }

  public playStall(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(82, t);
    osc.frequency.exponentialRampToValueAtTime(24, t + 0.26);
    g.gain.setValueAtTime(0.36, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playStarter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const start = t + i * 0.11;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, start);
      osc.frequency.linearRampToValueAtTime(195, start + 0.08);
      g.gain.setValueAtTime(0.18, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.095);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.1);
    }
  }

  public playHandbrakeClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.04);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  private hornOscA: OscillatorNode | null = null;
  private hornOscB: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  public setHorn(active: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    if (active && !this.muted) {
      if (!this.hornGain) {
        const g = this.ctx.createGain();
        g.gain.value = 0;
        const o1 = this.ctx.createOscillator();
        o1.type = 'sawtooth';
        o1.frequency.value = 415;
        const o2 = this.ctx.createOscillator();
        o2.type = 'sawtooth';
        o2.frequency.value = 523;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1400;
        o1.connect(lp);
        o2.connect(lp);
        lp.connect(g);
        g.connect(this.masterGain);
        o1.start();
        o2.start();
        this.hornOscA = o1;
        this.hornOscB = o2;
        this.hornGain = g;
      }
      this.hornGain.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.015);
    } else if (this.hornGain) {
      this.hornGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
  }

  public playIndicatorTick(high: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(high ? 920 : 680, t);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.03);
  }

  public playTrafficHorn(distanceM: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const atten = Math.max(0.04, Math.min(0.28, 1.4 / Math.max(4, distanceM)));
    const t = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(340, t);
    o2.frequency.setValueAtTime(430, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(atten, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    o1.connect(g);
    o2.connect(g);
    g.connect(this.masterGain);
    o1.start(t);
    o2.start(t);
    o1.stop(t + 0.28);
    o2.stop(t + 0.28);
  }

  public playTrafficPassBy(relSpeedMs: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const dur = 0.36;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    const peakFreq = Math.min(1100, 320 + relSpeedMs * 16);
    bp.frequency.setValueAtTime(peakFreq * 1.35, t);
    bp.frequency.exponentialRampToValueAtTime(peakFreq * 0.45, t + dur);

    const g = this.ctx.createGain();
    const vol = Math.min(0.26, 0.08 + relSpeedMs * 0.005);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.42);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(t);
  }

  public playCollisionThud(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.22);
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playSipSound(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.09);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public dispose(): void {
    this.hornOscA?.stop();
    this.hornOscB?.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
