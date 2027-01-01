import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { choir, drop, flute } from '../instruments';
import { fmNote, loopSource, mtof, swell } from '../synth';
import { pick, rand } from '../theory';

/**
 * The Drowned Ring: a hall so large that one note fills it. Low breath, drops,
 * frogs, and now and then a wooden flute. Every eye that wakes adds a voice;
 * when the ring turns, the ground itself begins to move, and the minor third
 * that hung over everything opens into a major one.
 */
const TITLES = ['Duckweed', 'The Ferryman', 'Four Eyes', 'Long Pole', 'Under the Rim', 'White Birds, Black Air', 'What the Water Kept', 'Slow Machine'];
const DARK: readonly (readonly number[])[] = [[26, 50, 53, 57, 64], [22, 50, 53, 58, 65], [31, 50, 55, 58, 62], [24, 48, 55, 58, 64], [29, 48, 53, 57, 64]];
const OPEN: readonly (readonly number[])[] = [[26, 50, 54, 57, 64], [31, 50, 55, 59, 66], [33, 49, 57, 61, 64], [23, 50, 54, 59, 66]];
const PHRASES: readonly (readonly (readonly [number, number])[])[] = [[[74, 1.8], [72, 0.5], [69, 2.6]], [[69, 0.9], [72, 0.9], [74, 2.8]], [[77, 1.2], [76, 0.5], [74, 0.6], [69, 2.8]], [[65, 1], [69, 2.4]]];

class DrownedPiece extends PieceBase {
  readonly level = 1;
  private voices: GainNode;
  private far: GainNode;
  private quake: GainNode;
  private eyes = 0;
  private open = false;
  private at = 0;
  private hum: GainNode;
  private nature: Nature;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const send = (v: number, dry: number, wet: number) => { const g = this.gain(v); g.connect(this.gain(dry)).connect(ch.dry); g.connect(this.gain(wet)).connect(ch.wet); return g; };
    this.voices = send(1, 0.35, 1);
    this.far = send(1, 0.12, 1);
    // stone moving on stone, once the ring turns
    this.quake = send(0, 0.7, 0.5);
    const low = this.filter('lowpass', 120, 1), slow = this.keep(this.ctx.createOscillator()), depth = this.gain(45);
    this.keep(loopSource(this.ctx, engine.brown)).connect(low).connect(this.quake);
    slow.frequency.value = 0.21; slow.connect(depth).connect(low.frequency); slow.start();
    // the eye answers while the beam rests on it
    this.hum = send(0, 0.3, 0.8);
    for (const [f, v] of [[146.8, 0.10], [220.6, 0.06], [293.2, 0.035]] as const) { const o = this.keep(this.ctx.createOscillator()); o.frequency.value = f; o.connect(this.gain(v)).connect(this.hum); o.start(); }
    this.nature = new Nature(this, ch.dry, ch.wet, 0.8);
  }
  start(): void {
    this.engine.onNowPlaying(pick(TITLES));
    this.nature.wind(0.16, 0.1);
    this.nature.waves(0.05, 0);
    this.nature.frogs(0.02);
    this.later(0.6, () => this.next());
    this.later(3, () => this.drip());
    this.later(14, () => this.call());
  }
  trigger(event: string, d: Record<string, number> = {}): void {
    if (event !== 'ring') return;
    const t = this.ctx.currentTime;
    this.eyes = d.eyes;
    this.hum.gain.setTargetAtTime(d.near, t, 0.25);
    this.quake.gain.setTargetAtTime(d.turn * (d.day ? 0.16 : 0.75 - 0.4 * d.open), t, 1.2);
    if (d.turn > 0.5 && !this.open) { this.open = true; this.at = 0; this.engine.onNowPlaying('The Ring Turns'); }
    else if (!d.turn) this.open = false;
  }
  private next(): void {
    const { ctx } = this, set = this.open ? OPEN : DARK, c = set[this.at++ % set.length], t = ctx.currentTime + 0.05, dur = this.open ? rand(7, 9) : rand(10, 14);
    swell(ctx, this.voices, t, dur + 4, c[0], 0.13, { attack: 4, release: 6, from: 70, to: 190 });
    swell(ctx, this.voices, t + 1, dur + 3, c[0] + 12, 0.05, { attack: 4, release: 5, from: 110, to: 340, pan: -0.25 });
    if (this.eyes > 0 || this.at % 3 === 0) choir(ctx, this.voices, t + 0.8, dur - 2, c.slice(1, 2 + Math.min(3, this.eyes)), 0.03 + 0.008 * this.eyes);
    if (this.eyes > 1) c.slice(1).forEach((n, i) => fmNote(ctx, this.far, t + 1.5 + i * rand(0.5, 1.1), mtof(n + 12), 0.030, { ratio: 2, index: 0.8, sustainIndex: 0.1, decay: 5 }));
    if (this.at % 8 === 0) this.engine.onNowPlaying(pick(TITLES));
    this.later(dur, () => this.next());
  }
  private drip(): void {
    drop(this.ctx, this.ch.wet, this.ctx.currentTime + 0.02, rand(0.05, 0.16), rand(-0.8, 0.8));
    this.later(rand(0.8, 6), () => this.drip());
  }
  private call(): void {
    let t = this.ctx.currentTime + 0.1;
    for (const [n, len] of pick(PHRASES)) { flute(this.ctx, this.far, this.engine.white, t, len, n + (this.open && n === 77 ? 1 : this.open && n === 65 ? 1 : 0), 0.07); t += len; }
    this.later(rand(16, 34), () => this.call());
  }
}
export const drowned = (engine: AudioEngine, ch: Channel) => new DrownedPiece(engine, ch);
