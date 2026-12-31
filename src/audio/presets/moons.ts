import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { choir, pipe } from '../instruments';
import { swell } from '../synth';
import { pick, rand } from '../theory';

/**
 * Two Moons: a low chant in a very large room. Free time, D with a flat second
 * and a raised third. Every lamp adds a voice from the bottom up; now and then
 * somebody far away tries a phrase on a pipe. When the moons meet it opens
 * into plain major.
 */
const A = ['The Golden Hall', 'White Terrace', 'Lamplighter', 'Two Moons', 'The Dark Drum', 'Slow Pilgrims', 'Carried Fire', 'Beehive Rocks'];
const B = ['(Procession)', '(First Watch)', '(Low Voices)', '(Conjunction)', '(Wind)', '', ''];
const title = () => `${pick(A)} ${pick(B)}`.trim();

const BEFORE: readonly (readonly number[])[] = [[38, 50, 57, 62, 66, 69], [39, 51, 58, 63, 67, 70], [36, 48, 55, 60, 63, 67], [38, 50, 57, 62, 67, 69], [43, 50, 55, 62, 67, 70], [39, 51, 55, 63, 67, 74]];
const AFTER: readonly (readonly number[])[] = [[38, 50, 57, 62, 66, 74], [43, 50, 59, 62, 67, 74], [35, 47, 54, 62, 66, 71], [40, 52, 55, 64, 67, 71], [45, 52, 57, 61, 64, 73], [43, 47, 55, 62, 66, 69]];
/** Phrases of the far pipe: semitones above D, and lengths in seconds. */
const CALLS: readonly (readonly (readonly [number, number])[])[] = [[[12, 1.6], [13, 0.4], [16, 0.5], [13, 0.4], [12, 2.4]], [[19, 1.4], [17, 0.5], [16, 0.5], [13, 0.9], [12, 2.6]], [[7, 0.7], [12, 1.8], [10, 0.5], [8, 0.5], [7, 2.8]]];

class MoonsPiece extends PieceBase {
  readonly level = 1.05;
  private lamps = 0;
  private end = false;
  private at = 0;
  private far: GainNode;
  private voices: GainNode;
  private nature: Nature;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    this.voices = this.gain(1);
    this.voices.connect(this.gain(0.3)).connect(ch.dry);
    this.voices.connect(this.gain(1)).connect(ch.wet);
    this.far = this.gain(1);
    const air = this.filter('lowpass', 2100, 0.5);
    this.far.connect(air);
    air.connect(this.gain(0.12)).connect(ch.dry);
    air.connect(this.gain(1)).connect(ch.wet);
    this.nature = new Nature(this, ch.dry, ch.wet);
  }
  start(): void {
    this.engine.onNowPlaying(title());
    this.nature.wind(0.36, 0.25);
    this.later(0.8, () => this.next());
    this.later(12, () => this.call());
  }
  trigger(event: string, data: Record<string, number> = {}): void {
    if (event !== 'light') return;
    this.lamps = data.lamps ?? 0;
    this.nature.weather.gain.setTargetAtTime(data.inside ? 0.25 : 1, this.ctx.currentTime, 1.2);
    if (data.end && !this.end) { this.at = 0; this.engine.onNowPlaying('Conjunction (All Voices)'); }
    this.end = !!data.end;
  }
  private next(): void {
    const { ctx } = this, set = this.end ? AFTER : BEFORE, c = set[this.at++ % set.length], t = ctx.currentTime + 0.05, dur = rand(9, 12) - (this.end ? 2 : 0);
    swell(ctx, this.voices, t, dur + 3, c[0], 0.10, { attack: 3.5, release: 5, from: 110, to: 300 });
    swell(ctx, this.voices, t + 0.8, dur + 2, c[0] + 12, 0.045, { attack: 4, release: 5, from: 160, to: 620, pan: -0.3 });
    // monks first, then higher voices, one for every lamp
    const n = this.end ? 5 : Math.min(5, 1 + Math.ceil(this.lamps * 0.75));
    choir(ctx, this.voices, t + 0.3, dur - 1.5, c.slice(1, 1 + Math.min(3, n)), 0.055);
    if (n > 3) choir(ctx, this.voices, t + rand(1, 2.4), dur - 3, c.slice(4, 1 + n), 0.03 + (this.end ? 0.02 : 0));
    if (this.at % 9 === 0) this.engine.onNowPlaying(title());
    this.later(dur, () => this.next());
  }
  private call(): void {
    let t = this.ctx.currentTime + 0.1;
    for (const [n, len] of pick(CALLS)) { pipe(this.ctx, this.far, this.engine.white, t, len, 62 + (this.end && n === 13 ? 14 : n), 0.075, Math.random() < 0.3 ? 1 : 0); t += len; }
    this.later(rand(18, 34), () => this.call());
  }
}
export const moons = (engine: AudioEngine, ch: Channel) => new MoonsPiece(engine, ch);
