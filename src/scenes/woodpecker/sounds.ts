import type { AudioEngine } from '../../audio/engine';
import { fmNote, loopSource, mtof, noiseBurst } from '../../audio/synth';
import { KNOCKING } from './receiver';

/**
 * What comes out of the receiver: static, and in it four pieces of one tune.
 * They share a clock, so each fits into the gaps of the others, but that can
 * only be heard at the end, when they run together. And the knocking.
 */
type Note = readonly [beat: number, midi: number, beats: number];
/** One round is 16 beats. */
const ROUND = 16, BEAT = 0.56;
const TUNES: readonly (readonly Note[])[] = [
  [[0, 46, 3.6], [4, 42, 3.6], [8, 49, 3.6], [12, 44, 3.6]],
  [[1, 65, 1], [2, 68, 1.8], [5, 65, 1], [6, 66, 1.8], [9, 68, 1], [10, 65, 1.8], [13, 63, 1], [14, 60, 1.8]],
  [[0, 73, 0.5], [3, 80, 0.5], [4, 73, 0.5], [7, 78, 0.5], [8, 77, 0.5], [11, 80, 0.5], [12, 72, 0.5], [15, 75, 0.5]],
  [[2, 77, 3], [5.5, 75, 2], [8, 72, 1.4], [9.5, 73, 2.4], [12, 75, 1.4], [13.5, 72, 2.4]],
];

export class Wire {
  private ctx: AudioContext | null = null;
  private hiss!: GainNode; private band!: BiquadFilterNode; private whistle!: GainNode; private tone!: OscillatorNode;
  private voices!: GainNode; private small!: BiquadFilterNode; private full!: GainNode; private pan!: StereoPannerNode; private wall!: GainNode; private muffle!: BiquadFilterNode;
  private next = 0; private beat = 0; private knock = 0; private gains: number[] = [0, 0, 0, 0];
  constructor(private e: AudioEngine) {}

  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    const gain = (v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; }, filter = (type: BiquadFilterType, f: number, q: number) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    this.pan = ctx.createStereoPanner(); this.pan.connect(this.e.sfxBus);
    this.hiss = gain(0); this.band = filter('bandpass', 1500, 0.7); loopSource(ctx, this.e.white).connect(this.band).connect(this.hiss).connect(this.pan);
    this.whistle = gain(0); this.tone = ctx.createOscillator(); this.tone.frequency.value = 900; this.tone.connect(this.whistle).connect(this.pan); this.tone.start();
    // out of a speaker as big as a coin; at the end out of a wall a kilometre long
    this.voices = gain(1); this.small = filter('bandpass', 950, 0.55); this.full = gain(0); this.voices.connect(this.small).connect(gain(1.7)).connect(this.pan); this.voices.connect(this.full); this.full.connect(this.e.sfxBus); this.full.connect(gain(1.3)).connect(this.e.sfxWet);
    this.wall = gain(1); this.muffle = filter('lowpass', 1400, 0.5); this.wall.connect(this.muffle); this.muffle.connect(this.e.sfxBus); this.muffle.connect(gain(0.9)).connect(this.e.sfxWet);
  }

  /** Every frame while you play. `clear` 0..1 and `side` -1..1 of signal `best`; `all` 0..1 lets the four run together. */
  set(s: { best: number; clear: number; side: number; loud: number; drowned: boolean; all: number; indoors: boolean }): void {
    const ctx = this.e.ctx; if (!ctx || ctx.state !== 'running' || !this.e.events) return;
    if (!this.ctx) this.build(ctx);
    const t = ctx.currentTime, hold = (p: AudioParam, v: number, k = 0.08) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, k); p.setTargetAtTime(0, t + 0.5, 0.15); };
    const c = s.drowned ? 0 : s.clear, noise = s.all > 0 ? 0 : s.drowned ? 0.5 : 1 - 0.86 * c;
    hold(this.hiss.gain, 0.062 * noise * s.loud); this.band.frequency.setTargetAtTime(1100 + 900 * (1 - c) + 250 * Math.sin(t * 0.7), t, 0.2); hold(this.whistle.gain, 0.006 * s.loud * Math.max(0, 1 - Math.abs(c - 0.35) * 4)); this.tone.frequency.setTargetAtTime(500 + 1500 * Math.abs(0.72 - c), t, 0.15);
    this.pan.pan.setTargetAtTime(s.all > 0 ? 0 : s.side * 0.85, t, 0.1); hold(this.full.gain, s.all * 0.45, 1.2); this.small.frequency.setTargetAtTime(950 + 500 * s.all, t, 0.5); this.muffle.frequency.setTargetAtTime(s.indoors ? 260 : 1400, t, 0.1);
    this.gains = TUNES.map((_, i) => (s.all > 0 ? 0.75 * Math.min(1, s.all * 2) : i === s.best ? c ** 1.3 * s.loud : 0));
    if (this.next < t) { this.next = t + 0.06; }
    while (this.next < t + 0.18) { this.play(this.beat, this.next); this.next += BEAT / 2; this.beat = (this.beat + 0.5) % ROUND; }
  }
  private play(beat: number, t: number): void {
    const ctx = this.ctx!;
    TUNES.forEach((tune, i) => { const v = this.gains[i]; if (v < 0.02) return; for (const [b, m, l] of tune) if (b === beat) {
      if (i === 2) fmNote(ctx, this.voices, t, mtof(m), 0.085 * v, { ratio: 3.01, index: 0.8, decay: 1.6 });
      else this.held(t, l * BEAT, mtof(m), (i === 0 ? 0.20 : 0.10) * v, i === 0 ? 'triangle' : i === 1 ? 'sine' : 'triangle', i === 3);
    } });
  }
  /** An old tape of somebody's harmonium, or a voice, or a musical saw. */
  private held(t: number, l: number, f: number, v: number, type: OscillatorType, sing: boolean): void {
    const ctx = this.ctx!, g = ctx.createGain(), wow = ctx.createOscillator(), deep = ctx.createGain(), all: AudioNode[] = [g, wow, deep];
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.14, l * 0.4)); g.gain.setTargetAtTime(0, t + l * 0.8, 0.16); wow.frequency.value = sing ? 5.3 : 0.8; deep.gain.value = sing ? 17 : 9; wow.connect(deep); wow.start(t); wow.stop(t + l + 1);
    for (const [k, a] of [[1, 1], [2, 0.28], [3, 0.10]] as const) { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = type; o.frequency.value = f * k; q.gain.value = a; deep.connect(o.detune); o.connect(q).connect(g); o.start(t); o.stop(t + l + 1); all.push(o, q); }
    g.connect(this.voices); wow.onended = () => all.forEach((n) => n.disconnect());
  }

  /** The wall draws breath: a hum that climbs. */
  warn(seconds: number): void {
    const ctx = this.e.ctx; if (!ctx || ctx.state !== 'running') return; if (!this.ctx) this.build(ctx);
    const t = ctx.currentTime, g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.15, t + seconds); g.gain.linearRampToValueAtTime(0, t + seconds + 0.12); g.connect(this.wall);
    for (const [k, v] of [[1, 1], [2.01, 0.5], [3, 0.3], [6.02, 0.1]]) { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(50 * k, t); o.frequency.exponentialRampToValueAtTime(74 * k, t + seconds); q.gain.value = v; o.connect(q).connect(g); o.start(t); o.stop(t + seconds + 0.2); o.onended = () => { o.disconnect(); q.disconnect(); if (k === 1) g.disconnect(); }; }
  }
  /** Ten knocks a second, as they once went round the whole world: dull and woody, never sharp. Called each frame while it lasts. */
  knocks(since: number): void {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime; if (this.knock < t) this.knock = t + 0.02;
    while (this.knock < t + 0.15 && since < KNOCKING - 0.2) {
      const v = 0.31 * Math.min(1, 0.35 + since) * (0.9 + Math.random() * 0.2), o = ctx.createOscillator(), g = ctx.createGain(), at = this.knock;
      o.frequency.setValueAtTime(290, at); o.frequency.exponentialRampToValueAtTime(118, at + 0.03); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 0.003); g.gain.exponentialRampToValueAtTime(0.0006, at + 0.075); o.connect(g).connect(this.wall); o.start(at); o.stop(at + 0.08); o.onended = () => { o.disconnect(); g.disconnect(); };
      noiseBurst(ctx, this.wall, this.e.white, at, 0.035, v * 0.5, 'bandpass', 900, 500, 1.5); this.knock += 0.1;
    }
  }
  /** Tape: a click, and a soft one when it is full. */
  click(high: boolean): void { const ctx = this.e.ctx; if (!ctx || ctx.state !== 'running') return; noiseBurst(ctx, this.e.sfxBus, this.e.white, ctx.currentTime, 0.04, 0.16, 'bandpass', high ? 2600 : 1500, 900, 2); if (high) fmNote(ctx, this.e.sfxWet, ctx.currentTime, mtof(77), 0.05, { ratio: 2, index: 0.5, decay: 2 }); }
  /** A stretch of lamps comes on, or goes out, far along the wall. */
  relay(level = 1): void { const ctx = this.e.ctx; if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime; noiseBurst(ctx, this.e.sfxWet, this.e.white, t, 0.25, 0.5 * level, 'lowpass', 420, 70, 1); fmNote(ctx, this.e.sfxWet, t, 82, 0.16 * level, { ratio: 1.41, index: 1.6, decay: 1.8 }); }
}
