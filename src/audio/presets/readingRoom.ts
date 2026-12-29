import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { chorus, lfo, loopSource, swell } from '../synth';
import { pick, rand } from '../theory';

/**
 * The Reading Room: the hour after something big is finished. No keys, no
 * bells and no pulse: warm chords drift into one another like the clouds
 * outside, with a thin light far above them. Each line of a poem lets one more
 * soft note into the room; the hour and the rain outside colour it.
 */

const A = ['Nothing Left', 'After', 'The Unhurried', 'Chapter', 'A Chair for', 'Margins of', 'Afternoon', 'Ex Libris', 'Quiet Enough for', 'The Far Side of'];
const B = ['to Do', 'the Last Page', 'Clouds', 'Blue', 'the Long Day', 'Everyone Else', 'the Index', 'Tall Weather', 'Slow Light', 'an Open Book'];
const roomTitle = () => (Math.random() < 0.25 ? `${pick(A)} ${['I', 'II', 'III', 'IV', 'VII'][Math.floor(Math.random() * 5)]}` : `${pick(A)} ${pick(B)}`);

/** Bass, the chord above it, and high notes that belong to it (MIDI). */
const CHORDS: readonly { bass: number; pad: readonly number[]; high: readonly number[] }[] = [
  { bass: 41, pad: [53, 60, 64, 67], high: [72, 76, 79] },   // Fmaj9
  { bass: 38, pad: [50, 57, 60, 65], high: [69, 72, 77] },   // Dm7
  { bass: 34, pad: [53, 58, 62, 69], high: [70, 74, 77] },   // Bbmaj7
  { bass: 43, pad: [50, 58, 62, 65], high: [69, 74, 77] },   // Gm9
  { bass: 45, pad: [52, 57, 60, 67], high: [72, 76, 79] },   // Am7
  { bass: 36, pad: [55, 58, 62, 65], high: [67, 74, 77] },   // C9sus
];
const NEXT = [[1, 2, 4], [2, 3], [0, 4, 5], [5, 2], [1, 2], [0, 0, 2]];

class ReadingRoomPiece extends PieceBase {
  readonly level = 1.05;
  private pads: GainNode;
  private light: GainNode;
  private warm: BiquadFilterNode;
  private rain: GainNode;
  private air: GainNode;
  private day: Nature;
  private dark: Nature;
  private chord = 0;
  private count = 0;
  private night = 0;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    const wide = chorus(ctx, 0.09, 4.5), drift = lfo(ctx, 0.037, 260);
    this.keep(wide.input); this.keep(wide.output);
    wide.lfos.forEach((o) => this.keep(o));
    this.warm = this.filter('lowpass', 1500, 0.4);
    this.keep(drift.osc); this.keep(drift.out).connect(this.warm.frequency);
    this.pads = this.gain(1);
    this.pads.connect(this.warm).connect(wide.input);
    wide.output.connect(this.gain(0.42)).connect(ch.dry);
    wide.output.connect(this.gain(0.7)).connect(ch.wet);
    // the high notes are only ever heard through the room
    this.light = this.gain(1);
    this.light.connect(this.gain(0.12)).connect(ch.dry);
    this.light.connect(this.gain(1)).connect(ch.wet);

    // open air from the plain, and the rain when it comes
    this.air = this.gain(0.06);
    this.keep(loopSource(ctx, engine.brown)).connect(this.filter('bandpass', 420, 0.6)).connect(this.air).connect(ch.dry);
    this.rain = this.gain(0);
    const drops = this.keep(loopSource(ctx, engine.white));
    drops.connect(this.filter('highpass', 1900, 0.4)).connect(this.filter('lowpass', 7200, 0.4)).connect(this.gain(0.055)).connect(this.rain);
    drops.connect(this.filter('bandpass', 620, 0.7)).connect(this.gain(0.05)).connect(this.rain);
    this.rain.connect(ch.dry);
    this.rain.connect(this.gain(0.3)).connect(ch.wet);
    this.day = new Nature(this, ch.dry, ch.wet);
    this.dark = new Nature(this, ch.dry, ch.wet);
    this.dark.hush(1, 0.01);
  }

  start(): void {
    this.engine.onNowPlaying(roomTitle());
    this.drift();
    this.day.wind(0.22, 0.35);
    this.day.birds(0.028, ['whistle', 'warble', 'coo', 'trill'], 9);
    this.dark.crickets(0.02, 5);
  }

  trigger(event: string, data: Record<string, number> = {}): void {
    const now = this.ctx.currentTime;
    if (event === 'reading') {
      // the room leans back so that the words have space
      this.pads.gain.setTargetAtTime(data.on ? 0.72 : 1, now, 1.5);
    } else if (event === 'line') {
      const { high } = CHORDS[this.chord], i = data.n ?? 0;
      this.glow(now + 0.05, high[i % high.length], 0.05, 9, 1.6);
      if (data.change) this.glow(now + 1.2, high[(i + 1) % high.length] + 12, 0.022, 11, 3.5);
    } else if (event === 'outside') {
      this.rain.gain.setTargetAtTime(data.rain ?? 0, now, 1.8);
      this.air.gain.setTargetAtTime(0.06 + 0.08 * (data.rain ?? 0), now, 2);
      this.night = data.night ?? 0;
      // birds by day, crickets by night, neither in the rain
      const wet = Math.min(1, (data.rain ?? 0) * 2);
      this.day.hush(Math.max(wet, Math.min(1, this.night * 1.8)), 2);
      this.dark.hush(Math.max(wet, 1 - this.night), 2);
      this.warm.frequency.setTargetAtTime(1500 - 750 * this.night, now, 2);
    } else if (event === 'done') {
      // your book is on the shelf: the one time everything opens up
      [41, 48, 53, 60, 64, 67, 72].forEach((m, i) => swell(this.ctx, this.pads, now + 0.05 + i * 0.35, 17, m, 0.09, { attack: 3.2, release: 9, from: 220, to: 2100, spread: 9, pan: (i % 2 ? -1 : 1) * i * 0.09 }));
      [76, 79, 84].forEach((m, i) => this.glow(now + 2 + i * 1.1, m, 0.035, 14, 4.5));
      this.engine.onNowPlaying(roomTitle());
    }
  }

  /** A high, soft note with no edge to it. */
  private glow(t: number, midi: number, level: number, dur: number, attack: number): void {
    swell(this.ctx, this.light, t, dur, midi, level, { attack, release: dur - attack - 0.5, from: 500, to: 1900, type: 'triangle', spread: 6, pan: rand(-0.5, 0.5) });
  }

  private drift(): void {
    const c = CHORDS[this.chord], t = this.ctx.currentTime + 0.05, dur = rand(18, 23) * (1 + this.night * 0.2);
    swell(this.ctx, this.pads, t, dur, c.bass, 0.15, { attack: 5, release: 8, from: 120, to: 320, spread: 4 });
    c.pad.forEach((m, i) => swell(this.ctx, this.pads, t + rand(0, 2.8), dur, m, 0.075, { attack: rand(4.5, 7), release: 8.5, from: 240, to: rand(750, 1250), spread: 8, pan: (i % 2 ? -1 : 1) * rand(0.15, 0.5) }));
    if (Math.random() < 0.65) this.glow(t + rand(4, 9), pick(c.high), 0.026, 13, 5.5);
    if (++this.count % 13 === 0) this.engine.onNowPlaying(roomTitle());
    this.later(dur - rand(7, 9), () => { this.chord = pick(NEXT[this.chord]); this.drift(); });
  }
}

export const readingRoom = (engine: AudioEngine, ch: Channel) => new ReadingRoomPiece(engine, ch);
