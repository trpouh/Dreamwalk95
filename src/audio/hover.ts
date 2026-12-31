import type { AudioEngine } from './engine';
import { loopSource } from './synth';

/** The drive of a flying craft and the sound of gas going into its tank. Like `Machines`, it fades by itself when no longer called. */

function hold(p: AudioParam, now: number, value: number): void {
  p.cancelScheduledValues(now);
  p.setTargetAtTime(value, now, 0.09);
  p.setTargetAtTime(0, now + 0.35, 0.14);
}

export class Hover {
  private ctx: AudioContext | null = null;
  private drive!: GainNode;
  private tone!: BiquadFilterNode;
  private oscs: OscillatorNode[] = [];
  private beat!: OscillatorNode;
  private wind!: GainNode;
  private windTone!: BiquadFilterNode;
  private gas!: GainNode;
  private whistle!: OscillatorNode;

  constructor(private e: AudioEngine) {}

  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    const gain = (v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const filter = (type: BiquadFilterType, f: number, q: number) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    this.drive = gain(0);
    this.tone = filter('lowpass', 400, 2);
    const throb = gain(0.8), depth = gain(0.2);
    this.beat = ctx.createOscillator();
    this.beat.connect(depth).connect(throb.gain);
    this.beat.start();
    this.tone.connect(throb).connect(this.drive).connect(this.e.sfxBus);
    this.drive.connect(gain(0.35)).connect(this.e.sfxWet);
    for (const [type, level] of [['triangle', 0.6], ['sawtooth', 0.16], ['sine', 0.3]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.connect(gain(level)).connect(this.tone);
      o.start();
      this.oscs.push(o);
    }
    this.wind = gain(0);
    this.windTone = filter('bandpass', 500, 0.5);
    loopSource(ctx, this.e.white).connect(this.windTone).connect(this.wind).connect(this.e.sfxBus);
    this.gas = gain(0);
    loopSource(ctx, this.e.white).connect(filter('bandpass', 3600, 1.2)).connect(gain(0.35)).connect(this.gas);
    this.whistle = ctx.createOscillator();
    this.whistle.connect(gain(0.22)).connect(this.gas);
    this.whistle.start();
    this.gas.connect(this.e.sfxBus);
    this.gas.connect(gain(0.6)).connect(this.e.sfxWet);
  }

  /** `c`: null when on foot. `fill`: how full the tank is while gas flows, otherwise null. */
  set(c: { speed: number; thrust: number; saucer: boolean } | null, fill: number | null): void {
    const ctx = this.e.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.ctx) this.build(ctx);
    const t = ctx.currentTime;
    hold(this.drive.gain, t, c ? 0.10 + c.thrust * 0.13 : 0);
    hold(this.wind.gain, t, c ? Math.min(0.16, c.speed * 0.0017) : 0);
    hold(this.gas.gain, t, fill === null ? 0 : 0.11);
    // the pitch climbs as the tank fills, as in a bottle under a tap
    if (fill !== null) this.whistle.frequency.setTargetAtTime(330 + fill * 720, t, 0.05);
    if (!c) return;
    const f = (c.saucer ? 98 : 62) * (1 + c.speed * (c.saucer ? 0.006 : 0.008) + c.thrust * 0.12);
    this.oscs.forEach((o, i) => o.frequency.setTargetAtTime(f * [1, 1.005, c.saucer ? 3.02 : 2.01][i], t, 0.12));
    this.beat.frequency.setTargetAtTime(c.saucer ? 4 + c.speed * 0.12 : 11 + c.speed * 0.1, t, 0.1);
    this.tone.frequency.setTargetAtTime(260 + c.speed * 9 + c.thrust * 420, t, 0.1);
    this.windTone.frequency.setTargetAtTime(320 + c.speed * 11, t, 0.15);
  }
}
