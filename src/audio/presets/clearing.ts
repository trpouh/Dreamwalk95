import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { Sequencer } from '../sequencer';
import { Strings, choir, flute } from '../instruments';
import { VoiceLimiter, chorus, fmNote, mtof, padChord, tapeDelay } from '../synth';
import { chordTones, pick, rand, voice, type Quality } from '../theory';

/**
 * The Clearing: an afternoon with nothing to do. One fingerpicked guitar in
 * the grass; the higher you climb, the more joins it: a music-box, a flute, a
 * choir above the trees. Out of the sun the strings go dull. 4/4, G major with
 * a raised fourth.
 */

const T_A = ['Afternoon', 'Clover', 'Long Grass', 'Fir Shade', 'Sunbeam', 'No School', 'Barefoot', 'Slow Cloud', 'Up There', 'Pollen'];
const T_B = ['(Lying Down)', '(Second Branch)', '(Half Asleep)', 'Overworld', '(4:15 PM)', '(Nobody Calling)', ''];
export const clearingTitle = (): string => `${pick(T_A)} ${pick(T_B)}`.trim();

const G = 43;
/** One bar each. */
const CHORDS: readonly (readonly [number, Quality])[] = [
  [0, 'add9'], [0, 'maj7'], [9, 'min7'], [9, 'min11'], [5, 'maj9'], [5, 'maj7'], [2, 'dom9'], [7, 'sus2'],
  [4, 'min7'], [4, 'min9'], [5, 'maj9'], [0, 'add9'], [9, 'min9'], [2, 'dom9'], [5, 'maj7'], [7, 'sus2'],
];
const BAR = 16, LOOP = CHORDS.length * BAR;
/** Picking hand: step -> which string (0 = bass). */
const PICKS: readonly (readonly [number, number])[][] = [
  [[0, 0], [3, 2], [4, 3], [6, 1], [8, 0], [10, 3], [11, 2], [14, 4]],
  [[0, 0], [2, 2], [4, 4], [7, 3], [8, 1], [10, 2], [12, 3], [15, 2]],
  [[0, 0], [4, 3], [6, 2], [8, 1], [11, 4], [12, 3]],
];
/** Flute tune: [bar, step, semitones above G, length]. */
const TUNE: readonly (readonly [number, number, number, number])[] = [
  [0, 4, 7, 4], [0, 8, 11, 8], [1, 0, 14, 12], [2, 4, 12, 4], [2, 8, 11, 8], [3, 0, 9, 14], [4, 4, 7, 4], [4, 8, 9, 4], [4, 12, 11, 4], [5, 0, 12, 14], [6, 4, 6, 6], [6, 10, 9, 6], [7, 0, 7, 14],
  [8, 4, 11, 4], [8, 8, 14, 8], [9, 0, 16, 12], [10, 4, 14, 4], [10, 8, 12, 8], [11, 0, 11, 14], [12, 4, 9, 4], [12, 8, 12, 8], [13, 0, 11, 4], [13, 4, 9, 10], [14, 4, 7, 6], [15, 0, 2, 14],
];

class ClearingPiece extends PieceBase {
  readonly level = 1.25;
  private seq: Sequencer;
  private strings: Strings;
  private guitar: GainNode;
  private tone: BiquadFilterNode;
  private box: GainNode;
  private wood: GainNode;
  private high: GainNode;
  private pads: GainNode;
  private limiter: VoiceLimiter;
  private wild: Nature;
  private pattern = PICKS[0];
  private voicing: number[] | undefined;
  /** How far up the player is, 0..1, and whether they lie still. */
  private height = 0;
  private still = 1;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this, bpm = 76;
    this.limiter = new VoiceLimiter(ctx, 22);
    this.strings = new Strings(ctx, 0.9965, 0.34);
    this.seq = new Sequencer(ctx, bpm, (s, t, d) => this.step(s, t, d));

    this.tone = this.filter('lowpass', 5200, 0.5);
    this.guitar = this.gain(1);
    this.guitar.connect(this.tone);
    this.tone.connect(ch.dry);
    this.tone.connect(this.gain(0.28)).connect(ch.wet);

    const echo = tapeDelay(ctx, (60 / bpm) * 0.75, 0.4, 2600);
    this.keep(echo.input); this.keep(echo.delay); this.keep(echo.output);
    this.box = this.gain(0);
    this.box.connect(this.gain(0.6)).connect(ch.dry);
    this.box.connect(echo.input);
    echo.output.connect(this.gain(0.4)).connect(ch.wet);

    this.wood = this.gain(0);
    this.wood.connect(this.gain(0.55)).connect(ch.dry);
    this.wood.connect(this.gain(0.8)).connect(ch.wet);
    this.high = this.gain(0);
    this.high.connect(this.gain(0.4)).connect(ch.dry);
    this.high.connect(this.gain(0.8)).connect(ch.wet);

    this.wild = new Nature(this, ch.dry, ch.wet);
    const wide = chorus(ctx, 0.2, 4), soft = this.filter('lowpass', 900, 0.5);
    this.keep(wide.input); this.keep(wide.output);
    wide.lfos.forEach((o) => this.keep(o));
    this.pads = this.gain(0.5);
    this.pads.connect(soft).connect(wide.input);
    wide.output.connect(this.gain(0.5)).connect(ch.dry);
    wide.output.connect(this.gain(0.5)).connect(ch.wet);
  }

  start(): void {
    this.engine.onNowPlaying(clearingTitle());
    this.seq.start();
    this.wild.wind(0.34, 1);
    this.wild.birds(0.045, ['whistle', 'warble', 'trill', 'warble', 'coo'], 5);
    this.wild.birds(0.022, ['cuckoo'], 40);
    this.wild.cicadas(0.045);
    this.wild.bees(0.02);
  }
  protected onStop(): void { this.seq.stop(); }

  trigger(event: string, data: Record<string, number> = {}): void {
    const now = this.ctx.currentTime;
    if (event === 'climb') {
      this.height = data.height ?? 0;
      this.still = data.still ?? 0;
      const up = (a: number, b: number) => Math.max(0, Math.min(1, (this.height - a) / (b - a)));
      this.box.gain.setTargetAtTime(up(0.06, 0.24), now, 1.5);
      this.wood.gain.setTargetAtTime(up(0.24, 0.42), now, 1.5);
      this.high.gain.setTargetAtTime(up(0.82, 0.97), now, 2);
      this.pads.gain.setTargetAtTime(0.35 + 0.65 * up(0.3, 0.7), now, 2);
      // more wind the further up you are
      this.wild.weather.gain.setTargetAtTime(0.8 + 0.7 * this.height, now, 2);
      this.tone.frequency.setTargetAtTime(data.sun ? 5200 : 1150, now, 0.5);
    } else if (event === 'find') {
      // a small turn of the music-box, in whatever chord is playing
      const [root, q] = this.chordAt(this.bar), tones = chordTones(G + root, q, 79, 98);
      for (let i = 0; i < 5; i++) this.chime(now + 0.05 + i * 0.13, tones[Math.min(tones.length - 1, i)], 0.13, this.ch.dry);
    }
  }

  private bar = 0;
  private chordAt(bar: number) { return CHORDS[bar % CHORDS.length]; }

  private chime(t: number, midi: number, v: number, out: AudioNode = this.box): void {
    fmNote(this.ctx, out, t, mtof(midi), v, { ratio: 3.98, index: 0.55, sustainIndex: 0.03, decay: 1.8, limiter: this.limiter });
  }

  private step(step: number, t: number, sd: number): void {
    const pos = step % LOOP, round = Math.floor(step / LOOP);
    const s = pos % BAR, bar = Math.floor(pos / BAR);
    this.bar = bar;
    const [root, q] = this.chordAt(bar), { ctx } = this;
    if (s === 0) {
      this.pattern = pick(PICKS);
      this.voicing = voice(G + 12 + root, q, 62, this.voicing);
      if (pos === 0 && round > 0 && round % 2 === 0) this.engine.onNowPlaying(clearingTitle());
      if (bar % 2 === 0) padChord(ctx, this.pads, t, sd * BAR * 1.7, this.voicing.map(mtof), 0.085, { attack: 2.2, release: 3, spread: 7, types: ['triangle', 'sawtooth'], mix: 0.25 });
      if (bar % 2 === 0 && this.height > 0.8) choir(ctx, this.high, t, sd * BAR * 1.6, this.voicing.map((n) => n + 12), 0.1);
    }
    const human = t + rand(0, 0.014);
    for (const [at, string] of this.pattern) {
      if (at !== s) continue;
      // lying down, the hand gets lazier
      if (this.still && string > 1 && Math.random() < 0.28) continue;
      const v = this.voicing!, note = string === 0 ? G - (root > 5 ? 12 : 0) + root : v[Math.min(v.length - 1, string - 1)];
      this.strings.pluck(this.guitar, human, note, (string === 0 ? 0.42 : 0.3) * rand(0.8, 1.05), undefined, this.limiter);
    }
    if (this.height > 0.06 && s % 2 === 0 && Math.random() < 0.34) {
      const tones = chordTones(G + root, q, 79, 96);
      this.chime(human, tones[Math.floor(((step / 2) * 3) % tones.length)], 0.085 * rand(0.6, 1));
    }
    if (this.height > 0.24) {
      for (const [b, at, n, len] of TUNE) if (b === bar && at === s) flute(ctx, this.wood, this.engine.white, t, len * sd * 0.92, G + 24 + n, 0.1);
    }
  }
}

export const clearing = (engine: AudioEngine, ch: Channel) => new ClearingPiece(engine, ch);
