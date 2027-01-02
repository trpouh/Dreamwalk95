import type { AudioEngine, Channel } from '../engine';
import { drop } from '../instruments';
import { fmNote, loopSource, mtof, noiseBurst, swell } from '../synth';
import { pick, rand } from '../theory';
import { PieceBase } from './common';

/**
 * The Rain Gate: rain first, in three distances (on your hood, on the moss, on
 * the whole valley), and beneath it a drone in B so low that it is more a place than a note.
 * Pads come and go like weather. On the other side of the ring there is one thin
 * tone and nothing else, until the bowls: each is struck once and never quite
 * stops, and the three together are the chord the rain was always hiding.
 */
const TITLES = ['Older Than Rain', 'Moss Hours', 'Valley, Both Sides', 'Slow Water', 'A Hood and a Lamp', 'Under the Lintel', 'Third Day of Rain', 'Green Dark'];
/** Low B, then open and close shadows over it. */
const PADS: readonly (readonly number[])[] = [[47, 54, 62], [43, 50, 57], [47, 52, 59], [45, 50, 61], [40, 47, 55], [47, 54, 57]];
/** The notes of the bowls: B, F sharp, D sharp. */
const NOTES = [47, 54, 63];
/** Partials of a bronze bowl: ratio, level, seconds it rings, how fast it beats against itself. */
const BRONZE = [[1, 1, 34, 0.42], [2.71, 0.5, 22, 0.9], [5.15, 0.2, 11, 1.7], [8.2, 0.07, 5, 2.6], [11.8, 0.03, 2.4, 3.9]] as const;

class RainPiece extends PieceBase {
  readonly level = 1;
  private sheet: GainNode; private near: GainNode; private hood: GainNode; private brook: GainNode;
  private tone: BiquadFilterNode;
  private drone: GainNode; private thin: GainNode; private music: GainNode; private bowls: GainNode; private sun: GainNode;
  private held: GainNode[] = [];
  private rain = 1; private speed = 1; private end = 0; private cover = 0;
  private at = 0;
  private over = false;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this, send = (v: number, dry: number, wet: number) => { const g = this.gain(v); g.connect(this.gain(dry)).connect(ch.dry); g.connect(this.gain(wet)).connect(ch.wet); return g; };
    // the whole valley: a broad hush that leans from side to side; the moss: darker, close, in both ears; the brook
    this.sheet = send(0, 0.8, 0.25); this.near = send(0, 1, 0.06); this.hood = send(0, 1, 0.05); this.brook = send(0, 0.9, 0.15);
    this.tone = this.filter('lowpass', 5200, 0.3); this.tone.connect(this.sheet);
    for (const [pan, f, v] of [[-0.8, 2300, 0.10], [0.8, 2900, 0.085], [0, 900, 0.07]] as const) { const p = this.panner(pan); this.keep(loopSource(ctx, engine.white)).connect(this.filter('bandpass', f, 0.35)).connect(this.gain(v)).connect(p).connect(this.tone); }
    for (const pan of [-0.5, 0.5]) { const p = this.panner(pan); this.keep(loopSource(ctx, engine.brown)).connect(this.filter('bandpass', 420 + pan * 90, 0.5)).connect(this.gain(0.34)).connect(p).connect(this.near); }
    this.keep(loopSource(ctx, this.patter(5200, 46))).connect(this.filter('highpass', 900, 0.5)).connect(this.gain(0.5)).connect(this.near);
    this.keep(loopSource(ctx, this.patter(1500, 15))).connect(this.filter('lowpass', 2600, 0.6)).connect(this.gain(0.85)).connect(this.hood);
    for (const [f, rate] of [[520, 0.7], [870, 1.13], [1350, 1.9]] as const) { const b = this.filter('bandpass', f, 3.5), o = this.keep(ctx.createOscillator()); o.frequency.value = rate; o.connect(this.gain(f * 0.18)).connect(b.frequency); o.start(); this.keep(loopSource(ctx, engine.brown)).connect(b).connect(this.gain(0.9)).connect(this.brook); }
    // the ground: B, a little against itself
    this.drone = send(0, 0.9, 0.35); const low = this.filter('lowpass', 150, 0.9), lean = this.keep(ctx.createOscillator()); low.connect(this.drone); lean.frequency.value = 0.037; lean.connect(this.gain(55)).connect(low.frequency); lean.start();
    for (const [m, v, cents] of [[23, 0.30, 0], [23, 0.24, 7], [35, 0.12, -4], [42, 0.045, 3]] as const) { const o = this.keep(ctx.createOscillator()); o.type = m < 30 ? 'sawtooth' : 'triangle'; o.frequency.value = mtof(m); o.detune.value = cents; o.connect(this.gain(v)).connect(low); o.start(); }
    // the quiet: one thin tone, like a nerve
    this.thin = send(0, 0.5, 0.7); for (const [f, v] of [[2960, 0.010], [2963.1, 0.008], [1480.4, 0.006]] as const) { const o = this.keep(ctx.createOscillator()); o.frequency.value = f; o.connect(this.gain(v)).connect(this.thin); o.start(); }
    this.music = send(1, 0.3, 1); this.bowls = send(1, 0.6, 0.8);
    // what stays of a bowl after it was struck
    NOTES.forEach((m) => { const g = this.gain(0); g.connect(this.bowls); this.held.push(g); for (const [r, v, , beat] of BRONZE.slice(0, 2)) for (const s of [0, beat * 0.5]) { const o = this.keep(ctx.createOscillator()); o.frequency.value = mtof(m) * r + s; o.connect(this.gain(v * 0.5 * (r > 1 ? 0.3 : 1))).connect(g); o.start(); } });
    this.sun = send(0, 0.5, 0.9);
  }

  /** Single drops on something, `rate` a second, each a short ring at about `f` Hz. Loops. */
  private patter(f: number, rate: number): AudioBuffer {
    const sr = this.ctx.sampleRate, n = sr * 9, b = this.ctx.createBuffer(2, n, sr), l = b.getChannelData(0), r = b.getChannelData(1);
    for (let k = 0; k < rate * 9; k++) {
      const at = Math.floor(Math.random() * n), w = 2 * Math.PI * f * rand(0.45, 1.5) / sr, v = Math.random() ** 3 * 0.55 + 0.02, pan = Math.random(), len = Math.floor(sr * rand(0.004, 0.016)), grit = rand(0.2, 0.9);
      for (let i = 0; i < len; i++) { const e = (1 - i / len) ** 3 * Math.min(1, i / 12), s = (Math.sin(w * i) * (1 - grit) + (Math.random() * 2 - 1) * grit) * e * v, q = (at + i) % n; l[q] += s * Math.sqrt(1 - pan); r[q] += s * Math.sqrt(pan); }
    }
    return b;
  }

  start(): void {
    this.engine.onNowPlaying(pick(TITLES));
    this.weather(2);
    this.later(1.5, () => this.next()); this.later(6, () => this.metal()); this.later(2, () => this.near1());
  }

  private stream = 0.4;
  private weather(slow: number): void {
    const t = this.ctx.currentTime, on = this.rain * Math.min(1, Math.abs(this.speed) ** 1.5) * (this.speed < 0 ? 0.35 : 1) * (1 - 0.85 * this.end), dry = 1 - this.cover;
    const to = (g: GainNode, v: number, s = slow) => g.gain.setTargetAtTime(v, t, s);
    to(this.sheet, 0.85 * on * (0.7 + 0.3 * dry)); to(this.near, 0.62 * on * (0.25 + 0.75 * dry)); to(this.hood, 0.55 * on * dry); to(this.brook, 0.28 * on * this.stream);
    this.tone.frequency.setTargetAtTime(this.cover ? 1500 : 5200, t, 0.3);
    to(this.drone, this.rain ? (this.end > 0 ? 0.25 * (1 - this.end) + 0.10 : 0.62 * (this.speed > 0.5 ? 1 : 0.3)) : 0.035, slow * 2);
    to(this.thin, this.rain && !this.over ? 0 : 1 - 0.7 * this.end, slow * 2);
    to(this.music, this.rain && !this.over ? 1 : 0, 0.9);
    this.held.forEach((g, i) => to(g, this.mask[i] * (this.rain && !this.over ? 0.018 : 0.060), 3));
  }
  private mask = [0, 0, 0];
  private told = 0;

  trigger(event: string, d: Record<string, number> = {}): void {
    if (event === 'rain') {
      const was = this.rain; this.rain = d.rain; this.speed = d.speed; this.end = d.end; this.cover = d.cover; this.stream = 0.25 + 0.75 * d.stream;
      if (!d.rung && !this.over) this.mask.fill(0);
      if (d.end === 0 && d.speed === 1) this.over = false;
      // ten times a second is enough, but the change of weather is at once
      const now = this.ctx.currentTime, turned = was !== d.rain;
      if (turned || now > this.told + 0.1) { this.told = now; this.weather(turned ? 0.12 : 0.35); }
    } else if (event === 'bowl') { this.mask[d.which] = 1; this.strike(d.which, 1); this.engine.onNowPlaying(['Bowl, B', 'Bowl, F Sharp', 'Bowl, D Sharp'][d.which]); }
    else if (event === 'through') noiseBurst(this.ctx, this.ch.wet, this.engine.brown, this.ctx.currentTime, 1.6, 0.5, 'lowpass', d.rain ? 120 : 700, d.rain ? 800 : 70, 0.8);
    else if (event === 'last') { this.over = true; this.engine.onNowPlaying('A Quiet World'); this.later(3.5, () => NOTES.forEach((_, i) => this.later(i * 1.6, () => this.strike(i, 0.7)))); this.later(11, () => this.morning()); }
  }

  /** A bowl: a soft mallet, then partials that are each two tones a hair apart. */
  private strike(i: number, v: number): void {
    const { ctx } = this, t = ctx.currentTime + 0.02, f = mtof(NOTES[i]);
    noiseBurst(ctx, this.bowls, this.engine.white, t, 0.09, 0.16 * v, 'lowpass', 900, 160, 1);
    for (const [r, level, ring, beat] of BRONZE) for (const s of [-0.5, 0.5]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), long = ring * 0.8;
      o.frequency.value = f * r + s * beat;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * 0.15 * v, t + (r === 1 ? 0.09 : 0.012)); g.gain.setTargetAtTime(0, t + 0.1, long / 4.5);
      o.connect(g).connect(this.bowls); o.start(t); o.stop(t + long); o.onended = () => { o.disconnect(); g.disconnect(); };
    }
  }

  private next(): void {
    const { ctx } = this, t = ctx.currentTime + 0.05, dur = rand(19, 27);
    if (this.rain && !this.over) {
      const c = PADS[this.at++ % PADS.length];
      c.forEach((n, i) => swell(ctx, this.music, t + i * rand(1.5, 4), dur, n, [0.085, 0.045, 0.030][i], { attack: 8, release: 10, from: 90, to: [260, 420, 620][i], spread: 9, pan: [0, -0.5, 0.5][i] }));
      if (this.at % 6 === 0) this.engine.onNowPlaying(pick(TITLES));
    }
    this.later(this.rain ? dur - 6 : 3, () => this.next());
  }
  /** Iron, a long way up the valley. */
  private metal(): void {
    const { ctx } = this, t = ctx.currentTime + 0.05;
    if (this.rain && !this.over) {
      const n = pick([35, 42, 47, 49, 54]);
      fmNote(ctx, this.ch.wet, t, mtof(n), rand(0.05, 0.10), { ratio: 2.41, index: 1.7, sustainIndex: 0.35, decay: 9 });
      if (Math.random() < 0.5) fmNote(ctx, this.ch.wet, t + rand(1.5, 3), mtof(n + pick([-5, 7, 1])), 0.045, { ratio: 1.73, index: 2.4, sustainIndex: 0.3, decay: 7 });
    }
    this.later(rand(9, 24), () => this.metal());
  }
  /** Heavy drops from the roots and the rocks near you. */
  private near1(): void {
    if (this.rain && this.speed > 0.5) drop(this.ctx, Math.random() < 0.4 ? this.ch.wet : this.near, this.ctx.currentTime + 0.02, rand(0.03, 0.12), rand(-0.9, 0.9));
    this.later(rand(0.15, 1.3) * (this.cover ? 0.5 : 1), () => this.near1());
  }
  /** The chord of the bowls, opened: no longer a shadow. */
  private morning(): void {
    if (!this.over) return;
    const { ctx } = this, t = ctx.currentTime + 0.05, c = pick([[35, 54, 59, 63, 66], [40, 56, 59, 63, 68], [35, 54, 61, 63, 70]]), dur = rand(14, 18);
    this.sun.gain.setTargetAtTime(1, t, 2);
    c.forEach((n, i) => swell(ctx, this.sun, t + i * 1.1, dur, n, i ? 0.034 : 0.085, { attack: 6, release: 8, from: 160, to: 500 + i * 330, type: i ? 'triangle' : 'sawtooth', pan: (i % 2 ? 1 : -1) * i * 0.15 }));
    this.later(dur - 4, () => this.morning());
  }
}
export const rain = (engine: AudioEngine, ch: Channel) => new RainPiece(engine, ch);
