import type { AudioEngine, Channel } from '../engine';
import { choir, drop } from '../instruments';
import { fmNote, loopSource, mtof, padChord, swell } from '../synth';
import { pick, rand } from '../theory';
import { PieceBase } from './common';

/**
 * The Spillway: mostly water. Under its roar lies one enormous chord of low
 * strings that you only notice as the gates shut and the water goes down. With
 * the last of it gone there are a few seconds of nothing at all, and then a
 * slow major chord that was waiting there.
 */
const TITLES = ['Day 14,602', 'Fall Steady', 'Keeper\'s Walk', 'Pressure', 'Gate Four', 'Load-Bearing', 'The Weight of Water', 'Night Shift, No Night'];
const DARK: readonly (readonly number[])[] = [[28, 47, 52, 55, 62], [24, 48, 52, 55, 59], [33, 48, 52, 57, 64], [26, 50, 54, 57, 64]];
const MORNING: readonly (readonly number[])[] = [[31, 50, 55, 59, 66, 71], [36, 52, 55, 60, 67, 71], [28, 52, 55, 59, 64, 71], [38, 50, 54, 57, 62, 69]];

class SpillwayPiece extends PieceBase {
  readonly level = 1;
  private water: GainNode;
  private tone: BiquadFilterNode;
  private hiss: GainNode;
  private music: GainNode;
  private hum: GainNode;
  private pad: BiquadFilterNode;
  private flow = 1;
  private day = 0;
  private closed = 0;
  private at = 0;
  private titled = false;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    // the fall: a body you feel, a roar, and spray on top
    this.water = this.gain(0); this.water.connect(ch.dry); this.water.connect(this.gain(0.35)).connect(ch.wet);
    this.tone = this.filter('lowpass', 900, 0.4);
    this.keep(loopSource(ctx, engine.brown)).connect(this.tone).connect(this.gain(0.85)).connect(this.water);
    this.keep(loopSource(ctx, engine.brown)).connect(this.filter('bandpass', 62, 0.8)).connect(this.gain(1.1)).connect(this.water);
    this.hiss = this.gain(0.05);
    this.keep(loopSource(ctx, engine.white)).connect(this.filter('bandpass', 2600, 0.4)).connect(this.hiss).connect(this.water);
    const slow = this.keep(ctx.createOscillator()); slow.frequency.value = 0.13; slow.connect(this.gain(140)).connect(this.tone.frequency); slow.start();
    // mains, somewhere in the wall
    this.hum = this.gain(0.012); this.hum.connect(ch.dry);
    for (const [f, v] of [[50, 1], [100, 0.5], [149.6, 0.22]] as const) { const o = this.keep(ctx.createOscillator()); o.frequency.value = f; o.connect(this.gain(v)).connect(this.hum); o.start(); }
    this.pad = this.filter('lowpass', 1300, 0.5);
    this.music = this.gain(1); this.music.connect(this.gain(0.35)).connect(ch.dry); this.music.connect(this.gain(0.9)).connect(ch.wet);
  }
  start(): void {
    this.pad.connect(this.music);
    this.engine.onNowPlaying(pick(TITLES));
    this.water.gain.setTargetAtTime(0.5, this.ctx.currentTime, 1.5);
    this.later(1, () => this.next());
    this.later(8, () => this.ping());
  }
  trigger(event: string, d: Record<string, number> = {}): void {
    if (event !== 'spill') return;
    const t = this.ctx.currentTime, loud = d.flow * (0.30 + 0.45 * d.near) * (d.inside ? 0.42 : 1);
    this.flow = d.flow; this.closed = d.closed;
    this.water.gain.setTargetAtTime(d.flow < 0.01 ? 0 : loud, t, 0.4);
    this.tone.frequency.setTargetAtTime((d.inside ? 260 : 420) + 900 * d.flow * d.near, t, 0.4);
    this.hiss.gain.setTargetAtTime(0.06 * d.near * d.flow * (d.inside ? 0.2 : 1), t, 0.4);
    if (d.day > 0.55 && !this.titled) { this.titled = true; this.at = 0; this.engine.onNowPlaying('Morning, All Along'); }
    if (!d.day) this.titled = false;
    this.day = d.day;
  }
  private next(): void {
    const { ctx } = this, t = ctx.currentTime + 0.05;
    // between the lever and the light: nothing
    if (this.flow < 0.08 && this.day < 0.55) { this.later(0.5, () => this.next()); return; }
    const light = this.day >= 0.55, set = light ? MORNING : DARK, c = set[this.at++ % set.length], dur = light ? rand(8, 10) : rand(11, 15);
    swell(ctx, this.music, t, dur + 4, c[0], light ? 0.11 : 0.15, { attack: light ? 2.5 : 4, release: 6, from: 70, to: light ? 320 : 170 });
    swell(ctx, this.music, t + 0.8, dur + 3, c[1], 0.055, { attack: 4, release: 5, from: 120, to: 420, pan: -0.3 });
    if (light) {
      padChord(ctx, this.pad, t, dur + 2, c.slice(1).map(mtof), 0.05, { attack: 2.5, release: 5, spread: 7 });
      choir(ctx, this.music, t + 1, dur - 1, c.slice(2, 5), 0.035);
      c.slice(1).forEach((n, i) => fmNote(ctx, this.music, t + 1 + i * rand(0.5, 0.9), mtof(n + 12), 0.035, { ratio: 2, index: 0.7, sustainIndex: 0.1, decay: 4 }));
    } else if (this.closed > 0) choir(ctx, this.music, t + 1.5, dur - 3, c.slice(1, 2 + this.closed), 0.014 + 0.007 * this.closed);
    if (this.at % 7 === 0) this.engine.onNowPlaying(pick(TITLES));
    this.later(dur, () => this.next());
  }
  /** Far metal, and drops once there is room for them. */
  private ping(): void {
    const { ctx } = this, t = ctx.currentTime + 0.02;
    if (this.day < 0.5) fmNote(ctx, this.ch.wet, t, mtof(pick([40, 47, 52, 59])), 0.03 + 0.02 * this.closed / 4, { ratio: 1.41, index: 2.2, sustainIndex: 0.2, decay: 3.5 });
    if (this.flow < 0.7) drop(ctx, this.ch.wet, t + rand(0.5, 2), rand(0.06, 0.16), rand(-0.8, 0.8));
    this.later(rand(3, 11), () => this.ping());
  }
}
export const spillway = (engine: AudioEngine, ch: Channel) => new SpillwayPiece(engine, ch);
