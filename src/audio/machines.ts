import type { AudioEngine } from './engine';
import { loopSource } from './synth';

/**
 * Continuous machine sounds on the SFX bus: a truck engine and the hum of a
 * radio receiver. `set()` must be called every frame; each call also books a
 * fade-out shortly after, so the sound dies by itself when the scene stops
 * being updated.
 */

function hold(p: AudioParam, now: number, value: number): void {
  p.cancelScheduledValues(now);
  p.setTargetAtTime(value, now, 0.07);
  p.setTargetAtTime(0, now + 0.35, 0.1);
}

export class Machines {
  private ctx: AudioContext | null = null;
  private engineGain!: GainNode;
  private engineTone!: BiquadFilterNode;
  private oscs: OscillatorNode[] = [];
  private tyreGain!: GainNode;
  private humGain!: GainNode;

  constructor(private e: AudioEngine) {}

  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    const gain = (v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    this.engineGain = gain(0);
    this.engineTone = ctx.createBiquadFilter();
    this.engineTone.type = 'lowpass';
    this.engineTone.frequency.value = 300;
    this.engineTone.connect(this.engineGain).connect(this.e.sfxBus);
    for (const [type, level] of [['sawtooth', 0.5], ['square', 0.3], ['triangle', 0.6]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.connect(gain(level)).connect(this.engineTone);
      o.start();
      this.oscs.push(o);
    }
    this.tyreGain = gain(0);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.5;
    loopSource(ctx, this.e.white).connect(bp).connect(this.tyreGain).connect(this.e.sfxBus);

    this.humGain = gain(0);
    // slightly mistuned mains harmonics that beat against each other
    for (const [f, v] of [[50, 0.5], [100.4, 0.4], [149.7, 0.16], [200.9, 0.12], [401, 0.04], [1203, 0.012]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      o.connect(gain(v)).connect(this.humGain);
      o.start();
    }
    this.humGain.connect(this.e.sfxBus);
    this.humGain.connect(gain(0.5)).connect(this.e.sfxWet);
  }

  /** `drive`: null when parked. `hum`: 0..1. */
  set(drive: { speed: number; throttle: number; slip: number } | null, hum: number): void {
    const ctx = this.e.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.ctx) this.build(ctx);
    const t = ctx.currentTime;
    hold(this.humGain.gain, t, hum * 0.3);
    hold(this.engineGain.gain, t, drive ? 0.13 + drive.throttle * 0.13 : 0);
    hold(this.tyreGain.gain, t, drive ? Math.min(0.2, Math.abs(drive.speed) * 0.0035 + Math.abs(drive.slip) * 0.018) : 0);
    if (!drive) return;
    // four gears: the note climbs, drops, and climbs again
    const v = Math.abs(drive.speed), gear = Math.min(3, Math.floor(v / 8));
    const rev = 34 + (v - gear * 8) * 4.4 + gear * 7 + drive.throttle * 7;
    this.oscs.forEach((o, i) => o.frequency.setTargetAtTime(rev * [1, 0.5, 2.01][i], t, 0.08));
    this.engineTone.frequency.setTargetAtTime(220 + v * 14 + drive.throttle * 420, t, 0.08);
  }
}
