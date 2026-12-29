import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { VoiceLimiter, chorus, fmNote, lfo, loopSource, mtof, padChord } from '../synth';
import { pick, rand } from '../theory';

/**
 * The Reading Room: the hour after something big is finished. A felt piano
 * takes its time over a few warm chords in F, strings breathe under it, and
 * nothing is ever in a hurry. Each line of a poem adds one note of a melody
 * that only exists while you read; the hour and the rain outside colour it.
 */

const A = ['Nothing Left', 'After', 'The Unhurried', 'Chapter', 'A Chair for', 'Margins of', 'Afternoon', 'Ex Libris', 'Quiet Enough for', 'The Far Side of'];
const B = ['to Do', 'the Last Page', 'Clouds', 'Blue', 'the Long Day', 'Everyone Else', 'the Index', 'Tall Weather', 'Slow Light', 'an Open Book'];
const roomTitle = () => (Math.random() < 0.25 ? `${pick(A)} ${['I', 'II', 'III', 'IV', 'VII'][Math.floor(Math.random() * 5)]}` : `${pick(A)} ${pick(B)}`);

/** Bass note, chord above it, and notes the piano may wander over (MIDI). */
const CHORDS: readonly { bass: number; pad: readonly number[]; free: readonly number[] }[] = [
  { bass: 41, pad: [57, 60, 64, 67], free: [69, 72, 76, 79, 81] },      // Fmaj9
  { bass: 38, pad: [57, 60, 65, 69], free: [69, 72, 74, 77, 81] },      // Dm7
  { bass: 46, pad: [58, 62, 65, 69], free: [70, 74, 76, 77, 81] },      // Bbmaj7#11
  { bass: 43, pad: [58, 62, 65, 69], free: [69, 70, 74, 77, 82] },      // Gm9
  { bass: 45, pad: [55, 60, 64, 67], free: [67, 72, 74, 76, 79] },      // Am7
  { bass: 36, pad: [58, 62, 65, 67], free: [67, 70, 74, 77, 79] },      // C9sus
];
const NEXT = [[1, 2, 4], [2, 3], [0, 4, 5], [5, 2], [1, 2], [0, 0, 1]];
/** Poem lines walk this contour, in steps of the current chord. */
const LINE = [2, 3, 4, 2, 1, 2, 3, 1, 2, 4, 3, 0];

class ReadingRoomPiece extends PieceBase {
  readonly level = 1.05;
  private limiter: VoiceLimiter;
  private piano: GainNode;
  private felt: BiquadFilterNode;
  private strings: GainNode;
  private rain: GainNode;
  private air: GainNode;
  private chord = 0;
  private count = 0;
  private reading = false;
  private night = 0;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    this.limiter = new VoiceLimiter(ctx, 16);
    this.felt = this.filter('lowpass', 1900, 0.4);
    this.piano = this.gain(1);
    this.piano.connect(this.felt);
    this.felt.connect(this.gain(0.75)).connect(ch.dry);
    this.felt.connect(this.gain(0.6)).connect(ch.wet);

    const wide = chorus(ctx, 0.17, 4), dark = this.filter('lowpass', 880, 0.6), breath = lfo(ctx, 0.05, 240);
    this.keep(wide.input); this.keep(wide.output);
    wide.lfos.forEach((o) => this.keep(o));
    this.keep(breath.osc); this.keep(breath.out).connect(dark.frequency);
    this.strings = this.gain(1);
    this.strings.connect(dark).connect(wide.input);
    wide.output.connect(this.gain(0.5)).connect(ch.dry);
    wide.output.connect(this.gain(0.55)).connect(ch.wet);

    // open air from the plain, and the rain when it comes
    this.air = this.gain(0.05);
    this.keep(loopSource(ctx, engine.brown)).connect(this.filter('bandpass', 420, 0.6)).connect(this.air).connect(ch.dry);
    this.rain = this.gain(0);
    const drops = this.keep(loopSource(ctx, engine.white));
    drops.connect(this.filter('highpass', 1900, 0.4)).connect(this.filter('lowpass', 7200, 0.4)).connect(this.gain(0.055)).connect(this.rain);
    drops.connect(this.filter('bandpass', 620, 0.7)).connect(this.gain(0.05)).connect(this.rain);
    this.rain.connect(ch.dry);
    this.rain.connect(this.gain(0.3)).connect(ch.wet);
  }

  start(): void {
    this.engine.onNowPlaying(roomTitle());
    this.bar();
  }

  trigger(event: string, data: Record<string, number> = {}): void {
    const now = this.ctx.currentTime;
    if (event === 'reading') {
      this.reading = !!data.on;
      // the room leans back so that the words have space
      this.strings.gain.setTargetAtTime(this.reading ? 0.7 : 1, now, 1.2);
    } else if (event === 'line') {
      const c = CHORDS[this.chord], i = data.n ?? 0;
      const m = c.free[Math.min(c.free.length - 1, LINE[i % LINE.length])];
      this.key(now + 0.02, m, 0.26, 5);
      this.key(now + 0.16, m - 12, 0.1, 5);
      if (data.change) for (let k = 0; k < 3; k++) this.key(now + 0.35 + k * 0.17, c.free[(k * 2 + i) % c.free.length] + (k === 2 ? 12 : 0), 0.085, 4);
    } else if (event === 'outside') {
      this.rain.gain.setTargetAtTime(data.rain ?? 0, now, 1.8);
      this.air.gain.setTargetAtTime(0.05 + 0.08 * (data.rain ?? 0), now, 2);
      this.night = data.night ?? 0;
      this.felt.frequency.setTargetAtTime(1900 - 800 * this.night, now, 2);
    } else if (event === 'done') {
      // your book is on the shelf: the one big chord of the piece
      padChord(this.ctx, this.strings, now + 0.1, 11, [41, 53, 57, 60, 64, 67, 72, 76].map(mtof), 0.3, { attack: 2.2, release: 6, spread: 10, types: ['sawtooth', 'triangle'], mix: 0.7 });
      [41, 53, 60, 64, 69, 76, 79, 84].forEach((m, i) => this.key(now + 0.1 + i * 0.13, m, 0.22, 7));
      this.engine.onNowPlaying(roomTitle());
    }
  }

  private key(t: number, midi: number, vel: number, ring: number): void {
    const f = mtof(midi), v = vel * rand(0.85, 1.1);
    fmNote(this.ctx, this.piano, t, f, v, { ratio: 1, index: 0.8, sustainIndex: 0.05, decay: ring, limiter: this.limiter });
    fmNote(this.ctx, this.piano, t, f * 2.003, v * 0.16, { ratio: 3, index: 0.45, sustainIndex: 0.02, decay: ring * 0.3, limiter: this.limiter });
  }

  private bar(): void {
    const c = CHORDS[this.chord], beat = rand(0.92, 1.04) * (1 + this.night * 0.18), t = this.ctx.currentTime + 0.06, long = beat * 8;
    this.key(t, c.bass, 0.24, 7);
    if (Math.random() < 0.7) this.key(t + beat * 4, c.bass + 7, 0.1, 5);
    // rolled, never quite together
    c.pad.forEach((m, i) => this.key(t + beat * (Math.random() < 0.5 ? 1 : 2) + i * rand(0.03, 0.09), m, 0.115, 6));
    padChord(this.ctx, this.strings, t, long * 0.95, [c.bass + 12, ...c.pad].map(mtof), 0.13, { attack: 2.6, release: 4.2, spread: 8, types: ['sawtooth', 'triangle'], mix: 0.75 });
    // a phrase, unless you are reading: then the lines are the melody
    if (!this.reading && Math.random() < 0.72) {
      let at = beat * pick([2, 3, 3.5]), i = Math.floor(rand(1, 4));
      for (let n = Math.floor(rand(2, 5)); n > 0 && at < 7.6 * beat; n--) {
        this.key(t + at, c.free[i], 0.19, 5);
        i = Math.max(0, Math.min(c.free.length - 1, i + pick([-1, -1, 1, 1, 2])));
        at += beat * pick([0.5, 1, 1, 1.5, 2]);
      }
    }
    if (++this.count % 22 === 0) this.engine.onNowPlaying(roomTitle());
    this.later(long, () => { this.chord = pick(NEXT[this.chord]); this.bar(); });
  }
}

export const readingRoom = (engine: AudioEngine, ch: Channel) => new ReadingRoomPiece(engine, ch);
