import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { Sequencer } from '../sequencer';
import { Strings, kick, pipe } from '../instruments';
import { VoiceLimiter, mtof, noiseBurst } from '../synth';
import { pick, rand } from '../theory';

/**
 * Amber Hills: a wooden pipe over a drone of open fifths, as a travelling
 * player would have it. An estampie in D dorian, 6/8: two strains, each
 * repeated, then the lute alone. A frame drum joins when the horse runs.
 */

const A = ['The Rider', 'Barley Road', 'White Cloak', 'Estampie', 'Five Stones', 'Tower Without a Top', 'West Wind', 'The Foal', 'Open Fifths', 'Harvest Pipe'];
const B = ['(In the Saddle)', '(Overworld)', '(Old Tune)', '(Second Strain)', '(Evening)', '', ''];
const title = () => `${pick(A)} ${pick(B)}`.trim();

type Note = readonly [length: number, midi: number];
/** Two strains of eight bars, six eighths each. 0 is a breath. */
const FIRST: readonly (readonly Note[])[] = [
  [[2, 74], [1, 76], [2, 77], [1, 76]], [[3, 74], [3, 69]], [[2, 72], [1, 74], [2, 76], [1, 72]], [[5, 69], [1, 0]],
  [[2, 74], [1, 76], [2, 77], [1, 79]], [[3, 81], [3, 77]], [[2, 76], [1, 74], [2, 72], [1, 76]], [[5, 74], [1, 0]],
];
const SECOND: readonly (readonly Note[])[] = [
  [[3, 81], [1, 81], [1, 79], [1, 77]], [[3, 79], [3, 76]], [[2, 77], [1, 79], [1, 77], [1, 76], [1, 74]], [[5, 76], [1, 0]],
  [[2, 81], [1, 83], [2, 84], [1, 83]], [[3, 81], [3, 77]], [[1, 76], [1, 77], [1, 76], [2, 72], [1, 71]], [[5, 74], [1, 0]],
];
/** What the lute plays under each bar: bass, then the strings above it. */
const UNDER_1 = [50, 50, 48, 45, 50, 53, 48, 50], UNDER_2 = [53, 48, 55, 45, 53, 50, 48, 50];
const BAR = 6, STRAIN = 8 * BAR;
/** 1 first strain, 2 second, 0 lute alone; capitals of the form. */
const FORM = [0, 1, 1, 2, 2, 0, 1, 2, 2, 1];

class AmberPiece extends PieceBase {
  readonly level = 1.1;
  private seq: Sequencer;
  private lute: Strings;
  private limiter: VoiceLimiter;
  private strings: GainNode;
  private wood: GainNode;
  private skin: GainNode;
  private drone: GainNode;
  private nature: Nature;
  private ride = 0;
  private high = 0;
  /** Leaves room while the traveller plays. */
  private quietUntil = 0;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    this.limiter = new VoiceLimiter(ctx, 24);
    this.lute = new Strings(ctx, 0.9935, 0.55);
    this.seq = new Sequencer(ctx, 84, (s, t, d) => this.step(s, t, d), 3);
    const send = (dry: number, wet: number) => { const g = this.gain(1); g.connect(this.gain(dry)).connect(ch.dry); g.connect(this.gain(wet)).connect(ch.wet); return g; };
    this.strings = send(0.9, 0.3);
    this.wood = send(0.8, 0.55);
    this.skin = send(0.9, 0.3);
    this.skin.gain.value = 0;
    // a hurdy-gurdy's drone: bowed fifths through a wooden box, never quite steady
    this.drone = this.gain(0);
    const box = this.filter('lowpass', 900, 0.8), body = this.filter('peaking', 420, 1.4, 7);
    this.drone.connect(box);
    box.connect(body);
    body.connect(this.gain(0.7)).connect(ch.dry);
    body.connect(this.gain(0.5)).connect(ch.wet);
    for (const [m, v, cents] of [[38, 0.030, -4], [45, 0.022, 3], [50, 0.018, 5], [57, 0.007, -3]]) {
      const o = this.keep(ctx.createOscillator()), g = this.gain(v), wheel = this.keep(ctx.createOscillator()), deep = this.gain(v * 0.3);
      o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = cents;
      wheel.frequency.value = 1.1 + Math.random() * 0.5;
      wheel.connect(deep).connect(g.gain);
      o.connect(g).connect(this.drone);
      o.start(); wheel.start();
    }
    this.nature = new Nature(this, ch.dry, ch.wet);
  }

  start(): void {
    this.engine.onNowPlaying(title());
    this.drone.gain.setTargetAtTime(0.75, this.ctx.currentTime + 0.5, 2.5);
    this.seq.start();
    this.nature.wind(0.4, 0.75);
    this.nature.birds(0.035, ['whistle', 'trill', 'warble'], 9);
    this.nature.birds(0.02, ['gull'], 26);
  }
  protected onStop(): void { this.seq.stop(); }

  trigger(event: string, data: Record<string, number> = {}): void {
    const now = this.ctx.currentTime;
    if (event === 'ride') {
      this.ride = data.speed ?? 0;
      this.high = data.high ?? 0;
      this.skin.gain.setTargetAtTime(Math.max(0, Math.min(1, (this.ride - 0.32) * 2.4)), now, 0.8);
      this.nature.weather.gain.setTargetAtTime(0.8 + this.high * 0.9 + this.ride * 0.3, now, 1.5);
      this.drone.gain.setTargetAtTime(0.75 - 0.35 * this.high, now, 2);
    } else if (event === 'tune') this.quietUntil = now + (data.seconds ?? 4);
    else if (event === 'open') this.engine.onNowPlaying('The Door (Five Voices)');
  }

  private step(step: number, t: number, sd: number): void {
    const part = FORM[Math.floor(step / STRAIN) % FORM.length], pos = step % STRAIN, bar = Math.floor(pos / BAR), s = pos % BAR, round = Math.floor(step / STRAIN);
    if (pos === 0 && round > 0 && round % FORM.length === 0) this.engine.onNowPlaying(title());
    // late by a hair, like hands
    const at = t + rand(0, 0.012), root = (part === 2 ? UNDER_2 : UNDER_1)[bar];
    const pluck = (m: number, v: number, d = 0) => this.lute.pluck(this.strings, at + d, m, v * rand(0.85, 1.1), undefined, this.limiter);
    if (s === 0) pluck(root, 0.34);
    if (s === 3 && Math.random() < 0.8) pluck(root + 7, 0.2);
    if (this.ride > 0.3) { if (s === 2 || s === 5) pluck(root + 12, 0.17); if (s === 3) { pluck(root + 12, 0.15, 0.012); pluck(root + 19, 0.13, 0.026); } }
    else if (part === 0) { const run = [0, 7, 12, 14, 12, 7]; if (s && Math.random() < 0.75) pluck(root + run[(s + bar) % 6], 0.16); }
    else if ((s === 2 || s === 4 || s === 5) && Math.random() < 0.45) pluck(root + pick([7, 12, 12, 19]), 0.13);

    // frame drum: the skin on one and four, fingers between
    if (this.ride > 0.3) {
      if (s === 0) kick(this.ctx, this.skin, at, 0.5, 62, 0.3);
      if (s === 3 || (s === 5 && bar % 2)) kick(this.ctx, this.skin, at, 0.27, 78, 0.2);
      if (s === 2 || s === 5 || (s === 4 && Math.random() < 0.4)) noiseBurst(this.ctx, this.skin, this.engine.white, at, 0.05, 0.10, 'bandpass', 2100, 1300, 1.4);
    }

    if (!part || t < this.quietUntil) return;
    const line = (part === 1 ? FIRST : SECOND)[bar];
    let k = 0;
    for (const [len, m] of line) {
      if (k === s && m) {
        const again = round % 2 === 0, dur = len * sd * 0.93, up = this.high > 0.5 ? 12 : 0;
        pipe(this.ctx, this.wood, this.engine.white, at, dur, m + up, 0.115, len >= 2 && Math.random() < 0.55 ? pick([2, 1, -2]) : 0);
        // the second time round, a lower pipe keeps a fourth or a fifth below
        if (again && len >= 2) pipe(this.ctx, this.wood, this.engine.white, at + 0.015, dur, m - (m % 12 === 9 || m % 12 === 4 ? 7 : 5) , 0.05, 0);
      }
      k += len;
    }
  }
}

export const amber = (engine: AudioEngine, ch: Channel) => new AmberPiece(engine, ch);
