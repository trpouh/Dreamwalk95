import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { Sequencer } from '../sequencer';
import { VoiceLimiter, bell, chorus, lfo, mtof, noiseBurst, swell, tapeDelay } from '../synth';
import { pick, rand } from '../theory';

/**
 * What Is Waiting: library music for a film about space that was never made. An
 * old synthesiser walks in five (3+3+2+2), a flute on worn tape sings over it,
 * string machines open and close. The hour darkens the harmony, thins the
 * walking and lets the crickets in. Every star that is caught leaves a bell
 * behind; in the end they are the accompaniment.
 */

const A = ['The Path', 'Observatory Theme', 'Warm Side of the Hill', 'Five Steps', 'Somebody Ahead', 'Late Sun', 'Slow Orbit', 'Light in the Dome', 'The Third Lens'];
const B = ['(Library Cue)', '(Tape Flute)', '(Walking)', '(Reprise)', '(Side Two)', '', ''];
const title = () => `${pick(A)} ${pick(B)}`.trim();

/** Root and the notes the arpeggio takes, low to high. Two bars each. */
type Chord = readonly [root: number, notes: readonly number[]];
const DAY: readonly Chord[] = [[43, [55, 59, 62, 66, 69, 74]], [42, [54, 57, 61, 64, 69, 73]], [47, [54, 59, 62, 66, 69, 73]], [40, [55, 59, 62, 66, 71, 74]], [43, [55, 59, 62, 69, 71, 74]], [45, [57, 62, 64, 67, 71, 74]], [38, [54, 57, 62, 66, 69, 76]], [38, [54, 57, 61, 64, 69, 73]]];
const NIGHT: readonly Chord[] = [[35, [54, 59, 61, 66, 69, 74]], [43, [55, 59, 62, 66, 69, 73]], [40, [55, 59, 62, 66, 69, 71]], [42, [54, 57, 61, 64, 68, 73]]];
/** Which note of the chord each eighth takes; -1 rests. */
const WALK = [0, 2, 4, 1, 3, 5, 2, 4, 3, 1], SLOW = [0, -1, 3, -1, -1, 4, -1, 2, -1, -1];
/** The tune: start in eighths inside sixteen bars of ten, length, note. */
const TUNE: readonly (readonly [number, number, number])[] = [
  [0, 6, 78], [6, 4, 81], [10, 7, 74], [18, 2, 76], [20, 6, 76], [26, 4, 73], [30, 8, 69], [40, 6, 74], [46, 4, 78], [50, 6, 81], [56, 4, 83], [60, 12, 79], [74, 3, 78], [77, 3, 76],
  [80, 6, 78], [86, 4, 81], [90, 10, 86], [100, 6, 83], [106, 4, 81], [110, 8, 76], [120, 6, 78], [126, 4, 76], [130, 14, 74], [146, 4, 69], [150, 8, 73],
];
/** One bell line for each star, over ten eighths. */
const STARS: readonly (readonly [number, number])[][] = [[[0, 86], [6, 81]], [[3, 90], [8, 85]], [[5, 93], [9, 88]]];
const EIGHTH = 2, BAR = 10;

class WaitingPiece extends PieceBase {
  readonly level = 1;
  private seq: Sequencer;
  private limiter: VoiceLimiter;
  private arp: GainNode;
  private cut: BiquadFilterNode;
  private tape: GainNode;
  private strings: GainNode;
  private bells: GainNode;
  private bass: GainNode;
  private nature: Nature;
  private day: Nature;
  private hour = 0;
  private stars = 0;
  private scope = 0;
  private end = 0;
  private endBar = -1;
  private wow: AudioNode;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    this.limiter = new VoiceLimiter(ctx, 20);
    this.seq = new Sequencer(ctx, 74, (s, t, d) => this.step(s, t, d), EIGHTH);
    const out = (dry: number, wet: number) => { const g = this.gain(1); g.connect(this.gain(dry)).connect(ch.dry); g.connect(this.gain(wet)).connect(ch.wet); return g; };
    // the walking synthesiser: one filter for all its notes, then an echo on tape
    const walk = out(0.8, 0.22), echo = tapeDelay(ctx, (60 / 74) * 0.75, 0.42, 1900);
    this.arp = this.gain(1); this.cut = this.filter('lowpass', 900, 5);
    this.arp.connect(this.cut); this.cut.connect(walk); this.cut.connect(this.gain(0.42)).connect(echo.input); echo.output.connect(walk); this.keep(echo.delay); this.keep(echo.output);
    const slow = lfo(ctx, 0.043, 260); slow.out.connect(this.cut.frequency); this.keep(slow.osc); this.keep(slow.out);
    // the flute comes off a tape that is not quite round
    this.tape = this.gain(1); const worn = this.filter('lowpass', 2900, 0.6), thin = this.filter('highpass', 260, 0.6);
    this.tape.connect(thin).connect(worn).connect(out(0.75, 0.6));
    const wow = this.gain(1); for (const [rate, depth] of [[0.55, 9], [5.3, 4], [0.13, 8]]) { const w = lfo(ctx, rate, depth); w.out.connect(wow); this.keep(w.osc); this.keep(w.out); } this.wow = wow;
    this.strings = this.gain(1); const wide = chorus(ctx, 0.42, 4.5); this.strings.connect(wide.input); wide.output.connect(out(0.6, 0.55)); wide.lfos.forEach((o) => this.keep(o)); this.keep(wide.output);
    this.bells = out(0.5, 0.75); this.bass = out(0.9, 0.05);
    this.day = new Nature(this, ch.dry, ch.wet); this.nature = new Nature(this, ch.dry, ch.wet); this.nature.animals.gain.value = 0;
  }

  start(): void {
    this.engine.onNowPlaying(title()); this.seq.start();
    this.day.wind(0.34, 0.6); this.day.birds(0.022, ['whistle', 'warble', 'trill'], 11); this.nature.crickets(0.030, 5, 4100);
  }
  protected onStop(): void { this.seq.stop(); }

  trigger(event: string, data: Record<string, number> = {}): void {
    if (event !== 'waiting') return;
    const now = this.ctx.currentTime; this.hour = data.hour ?? 0; this.stars = data.stars ?? 0; this.scope = data.scope ?? 0;
    if (data.end && !this.end) { this.endBar = -2; this.engine.onNowPlaying('Somebody Setting Out (Finale)'); }
    this.end = data.end ?? 0;
    const h = this.hour, inside = this.scope ? 0.15 : 1;
    this.day.hush(Math.min(1, Math.max(0, (h - 0.3) * 4)), 2); this.nature.animals.gain.setTargetAtTime(Math.min(1, Math.max(0, (h - 0.36) * 4)) * inside * (h > 0.9 ? 0.5 : 1), now, 2);
    this.day.weather.gain.setTargetAtTime((0.7 + h * 0.7) * (this.scope ? 0.35 : 1), now, 2); this.cut.frequency.setTargetAtTime(1050 - 560 * h + this.end * 500, now, 1.5);
  }

  /** One note of the walking synthesiser. */
  private pluck(t: number, m: number, v: number, len: number): void {
    const { ctx } = this, g = ctx.createGain(), all: AudioNode[] = [g]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(v * 0.28, t + len * 0.6); g.gain.linearRampToValueAtTime(0, t + len); g.connect(this.arp); this.limiter.add(g, t + len);
    for (const [type, cents, level] of [['sawtooth', -4, 0.6], ['triangle', 5, 0.8]] as const) { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = type; o.frequency.value = mtof(m); o.detune.value = cents + rand(-3, 3); q.gain.value = level; o.connect(q).connect(g); o.start(t); o.stop(t + len + 0.02); all.push(o, q); if (type === 'triangle') o.onended = () => all.forEach((n) => n.disconnect()); }
  }
  /** A flute of the tape-machine kind: no expression, a hard start, three players at once, and it runs out. */
  private tapeFlute(t: number, dur: number, m: number, v: number): void {
    const { ctx } = this, g = ctx.createGain(), f = mtof(m), all: AudioNode[] = [g], end = t + dur + 0.16, air = ctx.createBiquadFilter(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.05); g.gain.linearRampToValueAtTime(v * 0.82, t + 0.3); g.gain.setValueAtTime(v * 0.82, t + dur); g.gain.linearRampToValueAtTime(0, end); g.connect(this.tape); air.type = 'lowpass'; air.frequency.value = f * 2.6; air.connect(g); all.push(air);
    for (const [type, mul, cents, level] of [['triangle', 1, -6, 0.62], ['sine', 1, 7, 0.55], ['square', 1, 1, 0.07], ['sine', 2.003, 0, 0.13]] as const) { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = type; o.frequency.value = f * mul; o.detune.value = cents; this.wow.connect(o.detune); q.gain.value = level; o.connect(q).connect(air); o.start(t); o.stop(end); all.push(o, q); if (mul !== 1) o.onended = () => all.forEach((n) => n.disconnect()); }
    noiseBurst(ctx, this.tape, this.engine.white, t, Math.min(dur, 0.5), v * 0.30, 'bandpass', f * 1.5, f * 1.3, 2);
  }

  private step(step: number, t: number, sd: number): void {
    const s = step % BAR, bar = Math.floor(step / BAR), night = this.hour > 0.55 && !this.end, book = night ? NIGHT : DAY, late = Math.max(0, Math.min(1, (this.hour - 0.15) * 1.6));
    if (this.endBar === -2 && s === 0) this.endBar = bar;
    const from = this.endBar >= 0 ? bar - this.endBar : bar, [root, notes] = book[Math.floor(from / 2) % book.length], at = t + rand(0, 0.006), v = this.scope ? 0.6 : 1;
    if (step > 0 && step % (BAR * 64) === 0) this.engine.onNowPlaying(title());
    const i = (night ? SLOW : WALK)[s]; if (i >= 0 && (this.scope === 0 || this.end || s % 2 === 0)) this.pluck(at, notes[i], 0.20 * (s === 0 || s === 3 || s === 6 || s === 8 ? 1 : 0.7) * v * (1 - 0.15 * late), sd * (night ? 3.2 : 1.7));
    if (s === 0 || (s === 6 && !night)) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(), len = sd * (s === 0 ? 5.6 : 3.6), b = s === 0 || bar % 2 === 0 ? root : root + 7; o.type = 'triangle'; o.frequency.value = mtof(b < 36 ? b + 12 : b); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.30 * v, t + 0.03); g.gain.exponentialRampToValueAtTime(0.06, t + len * 0.8); g.gain.linearRampToValueAtTime(0, t + len); o.connect(g).connect(this.bass); o.start(t); o.stop(t + len + 0.02); o.onended = () => { o.disconnect(); g.disconnect(); }; }
    // string machine: one slow breath for every chord
    if (s === 0 && from % 2 === 0) for (const [k, m] of [notes[1], notes[2], notes[3], notes[4] + (night ? 0 : 12)].entries()) swell(this.ctx, this.strings, t, sd * 20, m, (night ? 0.030 : 0.024) * (1 + this.end * 0.35), { attack: sd * 6, release: sd * 7, from: 380, to: night ? 1100 : 1900, spread: 9, pan: (k - 1.5) * 0.4 });
    for (let k = 0; k < this.stars; k++) for (const [w, m] of STARS[k]) if (w === s) bell(this.ctx, this.bells, at, mtof(m), 0.085, 1.5, this.limiter);
    // the tune: whole by day, in pieces at night, whole again at the end
    const line = from % 32, now = (line % 16) * BAR + s, sings = this.end ? true : this.scope ? false : night ? line >= 8 && line < 12 : line >= 4 && line < 20;
    if (!sings) return;
    const at16 = this.end ? now : night ? ((line - 8) * BAR + s) : (line - 4) * BAR + s;
    for (const [w, len, m] of TUNE) if (w === at16) { const low = night ? 12 : 0; this.tapeFlute(at, len * sd * 0.96, m - low, this.end ? 0.13 : 0.11); if (this.end) this.tapeFlute(at + 0.02, len * sd * 0.96, m - 12, 0.05); }
  }
}

export const waiting = (engine: AudioEngine, ch: Channel) => new WaitingPiece(engine, ch);
