import { AUDIO } from '../config';
import type { Game } from './game';
import type { GameEvent } from './types';

type Ctx = AudioContext;

/**
 * Fully synthesized audio (no files to download): engine, wind, a night
 * ambience pad and event sounds. Created on the first user gesture.
 */
export class AudioEngine {
  private ctx: Ctx | null = null;
  private master!: GainNode;
  private engineGain!: GainNode;
  private engineOsc!: OscillatorNode;
  private engineSub!: OscillatorNode;
  private engineFilter!: BiquadFilterNode;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private ambientGain!: GainNode;
  private noise!: AudioBuffer;
  private muted = false;
  private wasBoosting = false;

  get ready() {
    return this.ctx !== null;
  }

  /** Must be called from a user gesture (autoplay policy). */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.ratio.value = 4;
    compressor.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : AUDIO.masterVolume;
    this.master.connect(compressor);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Engine: detuned saw + square sub through a resonant lowpass.
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.Q.value = 3;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineSub = ctx.createOscillator();
    this.engineSub.type = 'square';
    const subGain = ctx.createGain();
    subGain.gain.value = 0.35;
    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(subGain).connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    this.engineSub.start();

    // Wind / tyre roar: looped noise through a bandpass that opens with speed.
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noise;
    windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);
    windSrc.start();

    // Night ambience: two soft sines with a slow tremolo.
    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = AUDIO.ambientGain;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = AUDIO.ambientGain * 0.5;
    lfo.connect(lfoDepth).connect(this.ambientGain.gain);
    lfo.start();
    for (const hz of [55, 82.4, 110.2]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = hz;
      o.connect(this.ambientGain);
      o.start();
    }
    this.ambientGain.connect(this.master);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : AUDIO.masterVolume, this.ctx.currentTime, 0.05);
  }

  suspend() {
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }

  resume() {
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  }

  /** Called every frame with the simulation state. */
  update(g: Game) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const p = g.player;
    const tau = AUDIO.fadeSeconds;
    const playing = g.phase === 'playing' || g.phase === 'menu';
    const rpmFraction = Math.min(1, g.drivetrain.motor.rpm / g.profile.engine.limiterRpm);
    const hz = AUDIO.engineBaseHz
      + g.drivetrain.motor.rpm * AUDIO.engineHzPerRpm
      + (p.boosting ? AUDIO.engineNitroHz : 0);
    this.engineOsc.frequency.setTargetAtTime(hz, t, tau);
    this.engineSub.frequency.setTargetAtTime(hz / 2, t, tau);
    this.engineFilter.frequency.setTargetAtTime(
      AUDIO.engineFilterBaseHz
        + rpmFraction * AUDIO.engineFilterRpmHz
        + (p.boosting ? AUDIO.engineFilterNitroHz : 0),
      t,
      tau,
    );
    const engineLevel =
      g.phase === 'menu'
        ? AUDIO.engineMenu
        : g.phase === 'over'
          ? AUDIO.engineWrecked
          : AUDIO.engineDriving + (p.boosting ? AUDIO.engineNitroExtra : 0);
    this.engineGain.gain.setTargetAtTime(playing || g.phase === 'over' ? engineLevel : 0, t, tau);

    const speedFrac = Math.min(1, p.speed / g.capabilities.topSpeed);
    this.windGain.gain.setTargetAtTime(AUDIO.windGainMax * speedFrac * speedFrac, t, 0.1);
    this.windFilter.frequency.setTargetAtTime(500 + speedFrac * 1800, t, 0.1);

    if (p.boosting && !this.wasBoosting) this.whoosh(0, 0.35, 2400);
    this.wasBoosting = p.boosting;
  }

  onEvent(e: GameEvent) {
    if (!this.ctx) return;
    switch (e.type) {
      case 'nearMiss':
        this.whoosh(e.side * 0.8, e.close ? 0.18 : 0.25, e.close ? 1100 : 1600);
        this.blip(520 + Math.min(e.combo, 12) * 60, 0.09, 'triangle', 0.18);
        break;
      case 'hit':
        this.thud();
        break;
      case 'comboEnd':
        this.blip(330, 0.12, 'sine', 0.08);
        break;
      case 'shift':
        this.shift(e.direction);
        break;
      case 'backfire':
        this.backfire();
        break;
      case 'gameOver':
        this.blip(220, 0.5, 'sawtooth', 0.12, 80);
        break;
    }
  }

  click() {
    this.blip(880, 0.05, 'triangle', AUDIO.uiClickGain);
  }

  private blip(hz: number, seconds: number, type: OscillatorType, gain: number, endHz = hz * 1.5) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(endHz, t + seconds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + seconds + 0.02);
  }

  private whoosh(pan: number, seconds: number, peakHz: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(peakHz * 0.3, t);
    f.frequency.exponentialRampToValueAtTime(peakHz, t + seconds * 0.4);
    f.frequency.exponentialRampToValueAtTime(peakHz * 0.25, t + seconds);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + seconds * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    src.connect(f).connect(g).connect(panner).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + seconds + 0.05);
  }

  private shift(direction: -1 | 1) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const startHz = direction > 0 ? 150 : 110;
    const endHz = direction > 0 ? 260 : 72;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(startHz, t);
    o.frequency.exponentialRampToValueAtTime(endHz, t + 0.07);
    g.gain.setValueAtTime(AUDIO.shiftGain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.11);

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = direction > 0 ? 1100 : 700;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(AUDIO.shiftGain * 0.7, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    src.connect(lp).connect(ng).connect(this.master);
    src.start(t);
    src.stop(t + 0.09);
  }

  private backfire() {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 0.12);
    g.gain.setValueAtTime(AUDIO.backfireGain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.16);

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 700;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(AUDIO.backfireGain * 0.9, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(hp).connect(ng).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + 0.11);
  }

  private thud() {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.45);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.4, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    src.connect(lp).connect(ng).connect(this.master);
    src.start(t);
    src.stop(t + 0.3);
  }

  dispose() {
    void this.ctx?.close();
    this.ctx = null;
  }
}

export const audio = new AudioEngine();
