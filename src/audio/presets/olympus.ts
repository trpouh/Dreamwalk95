import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { Sequencer } from '../sequencer';
import { Strings, choir, flute, hat, kick } from '../instruments';
import { VoiceLimiter, bell, mtof, noiseBurst, padChord, reverbIR, tapeDelay } from '../synth';
import { pick } from '../theory';

/**
 * Empty Olympus: a slow beat in a very large temple. Harp, strings and a
 * choir in A mixolydian (the mode the Greeks called Phrygian), over a deep
 * drum, a clap that takes the whole hall to die away, and a sistrum in
 * triplets. Chords are tuned in pure intervals, as on a lyre.
 * The tune is the Seikilos epitaph, the oldest song that survives complete,
 * carved on a tombstone in the first or second century. Each god who is back
 * adds a voice: Hermes quick strings and finger cymbals, Athena a flute,
 * Apollo the song itself, Poseidon the depths, Zeus the full choir and bells.
 */

const A = ['It Was Never Empty', 'Twelve Columns', 'Marble Weather', 'Nectar', 'Song of Seikilos', 'Cloud Gathering', 'Sixth Seat', 'House of the Winds', 'Gold on the Steps'];
const B = ['(Temple Beat)', '(Hymn)', '(For Lyre and Choir)', '(Above the Weather)', '(Slow Procession)', ''];

/** Cents away from equal temperament, in hundredths of a semitone, so that thirds and fifths are pure above A. */
const PURE: Record<number, number> = { 1: -0.137, 2: -0.02, 4: 0.02, 6: -0.157, 7: -0.04, 11: 0.04 };
const pure = (m: number) => m + (PURE[((m % 12) + 12) % 12] ?? 0);

type Note = readonly [length: number, midi: number];
/** The four lines of the song, twelve eighths each, as on the stone. */
const SONG: readonly (readonly Note[])[] = [
  [[1, 69], [2, 76], [3, 76], [1, 73], [1, 74], [1, 76], [3, 74]],
  [[1, 73], [1, 74], [1, 76], [1, 74], [1, 73], [1, 71], [3, 69], [1, 71], [2, 67]],
  [[1, 69], [1, 73], [1, 76], [1, 74], [0.5, 73], [0.5, 74], [1, 73], [3, 69], [1, 71], [2, 67]],
  [[1, 69], [1, 73], [1, 71], [1, 74], [1, 76], [1, 73], [1, 69], [1, 69], [1, 69], [1, 66], [2, 64]],
];
/** Two chords to a bar: bass, then the notes above. */
type Chord = readonly [bass: number, notes: readonly number[]];
const I: Chord = [33, [57, 61, 64, 69]], I3: Chord = [37, [57, 61, 64, 69]], VII: Chord = [31, [55, 59, 62, 67]], IV: Chord = [38, [57, 62, 66, 69]], v: Chord = [40, [55, 59, 64, 71]], ii: Chord = [35, [54, 59, 62, 66]];
const VERSE: readonly (readonly [Chord, Chord])[] = [[I, I], [I3, VII], [I, VII], [I3, IV]];
const LIFT: readonly (readonly [Chord, Chord])[] = [[IV, IV], [I3, I3], [VII, ii], [IV, v]];
const BAR = 12;

class OlympusPiece extends PieceBase {
  readonly level = 0.82;
  private seq: Sequencer;
  private lyre: Strings;
  private harp: Strings;
  private limiter: VoiceLimiter;
  private harpLimiter: VoiceLimiter;
  private nature: Nature;
  /** Harp, strings, choir, drums. */
  private soft: GainNode;
  private warm: BiquadFilterNode;
  private drums: GainNode;
  private clap: GainNode;
  /** One for each god. */
  private gods: GainNode[];
  private back = [false, false, false, false, false];

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    this.limiter = new VoiceLimiter(ctx, 26);
    this.harpLimiter = new VoiceLimiter(ctx, 22);
    this.lyre = new Strings(ctx, 0.9965, 0.62);
    this.harp = new Strings(ctx, 0.998, 0.28);
    this.seq = new Sequencer(ctx, 70, (s, t, d) => this.step(s, t, d), 3);
    // the hall: larger than any room with a roof has a right to be
    const hall = this.keep(ctx.createConvolver()), air = this.filter('highpass', 190), back = this.gain(0.85);
    hall.buffer = reverbIR(ctx, 6.5, 2.4, 0.75);
    air.connect(hall);
    hall.connect(back).connect(ch.dry);
    const echo = tapeDelay(ctx, (60 / 70) * (2 / 3), 0.36, 3600);
    this.keep(echo.delay);
    echo.output.connect(this.gain(0.5)).connect(air);
    const bus = (dry: number, wet: number, delay = 0) => { const g = this.gain(1); g.connect(this.gain(dry)).connect(ch.dry); g.connect(this.gain(wet)).connect(air); if (delay) g.connect(this.gain(delay)).connect(echo.input); return g; };
    this.soft = bus(0.75, 0.7, 0.25);
    this.warm = this.filter('lowpass', 1100, 0.5);
    this.warm.connect(bus(0.55, 0.6));
    this.drums = bus(1, 0.10);
    this.clap = bus(0.6, 0.85);
    this.gods = [bus(0.6, 0.6, 0.45), bus(0.6, 0.75, 0.3), bus(0.95, 0.5, 0.3), bus(0.9, 0.3), bus(0.65, 0.9)];
    for (const g of this.gods) g.gain.value = 0;
    this.nature = new Nature(this, ch.dry, ch.wet);
  }

  start(): void {
    this.engine.onNowPlaying(`${pick(A)} ${pick(B)}`.trim());
    this.seq.start(this.ctx.currentTime + 0.3);
    this.nature.wind(0.28, 0.6);
  }
  protected onStop(): void { this.seq.stop(); }

  trigger(event: string, data: Record<string, number> = {}): void {
    const now = this.ctx.currentTime;
    if (event === 'god') {
      const i = data.i ?? 0;
      this.back[i] = true;
      this.gods[i].gain.setTargetAtTime(1, now, 0.8);
      const n = this.back.filter(Boolean).length;
      this.warm.frequency.setTargetAtTime(1100 + n * 420, now, 3);
      // the whole harp, upwards, and one stroke of everything
      [45, 52, 57, 61, 64, 69, 73, 76, 81, 85, 88, 93].forEach((m, k) => this.harp.pluck(this.soft, now + 0.05 + k * 0.055, pure(m), 0.34 - k * 0.012, undefined, this.harpLimiter));
      kick(this.ctx, this.drums, now + 0.7, 0.8, 41, 1.5);
      choir(this.ctx, this.soft, now + 0.5, 3.4, [57, 64, 69, 73, 76].map(pure), 0.16);
      bell(this.ctx, this.soft, now + 0.72, mtof(pure(69)), 0.5, 1.6);
    } else if (event === 'take') {
      [69, 73, 76, 81, 85].forEach((m, k) => this.lyre.pluck(this.soft, now + 0.02 + k * 0.07, pure(m), 0.3, undefined, this.harpLimiter));
    } else if (event === 'rise') {
      choir(this.ctx, this.soft, now + 0.1, 6, [45, 52, 57, 62, 66, 69].map(pure), 0.2);
    }
  }

  private step(step: number, t: number, d: number): void {
    const bar = Math.floor(step / BAR), s = step % BAR, part = bar % 12, lift = part >= 8, line = part % 4;
    const [a, b] = (lift ? LIFT : VERSE)[line], chord = s < 6 ? a : b, [bass, notes] = chord, { ctx } = this, n = this.back.filter(Boolean).length, rand = Math.random;
    const human = t + rand() * 0.008, intro = bar < 2;

    /* strings and voices */
    if (s === 0 || (s === 6 && a !== b)) {
      const dur = (a === b ? 12 : 6) * d;
      padChord(ctx, this.warm, t, dur, [bass + 12, ...notes].map((m) => mtof(pure(m))), 0.17, { attack: 0.9, release: 1.6, spread: 7, types: ['sawtooth', 'triangle'], mix: 0.7 });
      choir(ctx, this.soft, t, dur - 0.5, notes.slice(0, 3).concat(lift ? notes[1] + 12 : []).map(pure), 0.085 + (lift ? 0.03 : 0));
      // Poseidon: an octave below everything, coming in like a wave
      padChord(ctx, this.gods[3], t, dur, [bass, bass + 12].map((m) => mtof(pure(m))), 0.11, { attack: dur * 0.45, release: dur * 0.5, spread: 4, types: ['triangle', 'sine'], mix: 0.8 });
      // Zeus: everybody
      choir(ctx, this.gods[4], t, dur - 0.3, [notes[0], notes[1] + 12, notes[2] + 12, notes[3] + 12].map(pure), 0.15);
    }

    /* harp: up over two octaves and back, never twice the same */
    const wave = [0, 1, 2, 3, 5, 6, 7, 6, 5, 3, 2, 1][s], over = notes[wave % 4] + 12 * Math.floor(wave / 4);
    if (!(rand() < 0.14 && s % 3)) this.harp.pluck(this.soft, human, pure(over), (s % 6 === 0 ? 0.34 : 0.22) * (0.85 + rand() * 0.3), undefined, this.harpLimiter);
    if (s === 0) this.harp.pluck(this.soft, t, pure(bass + 12), 0.4, undefined, this.harpLimiter);
    if (part === 7 && s >= 6) for (const k of [0, 1]) this.harp.pluck(this.soft, t + k * d * 0.5, pure([62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88][(s - 6) * 2 + k]), 0.2 + s * 0.008, undefined, this.harpLimiter);

    /* the beat: half time, in triplets */
    if (!intro) {
      const deep = mtof(pure(bass < 36 ? bass + 12 : bass)) / 1.5;
      if (s === 0) kick(ctx, this.drums, t, 0.85, deep, 1.25);
      if (s === 5 && line % 2) kick(ctx, this.drums, t, 0.5, deep, 0.5);
      if (s === 8) kick(ctx, this.drums, t, 0.62, deep, 0.7);
      if (s === 11 && line === 3) kick(ctx, this.drums, t, 0.45, deep, 0.4);
      if (s === 6) {
        for (const o of [0, 0.011, 0.024]) noiseBurst(ctx, this.clap, this.engine.white, t + o, 0.14, 0.34, 'bandpass', 1500, 1050, 1.1);
        kick(ctx, this.clap, t, 0.22, 150, 0.16);
      }
      // sistrum
      hat(ctx, this.clap, this.engine.white, human, s % 3 === 0 ? 0.060 : 0.028, s % 6 === 3 ? 0.13 : 0.05);
      if (s === 10 && line % 2) for (const o of [0.33, 0.66]) hat(ctx, this.clap, this.engine.white, t + d * o, 0.035, 0.04);
      // a frame drum's fingers
      if ([2, 4, 7, 9, 10].includes(s) && rand() < 0.6) kick(ctx, this.drums, human, 0.10 + rand() * 0.08, 118, 0.14);
      // Poseidon's drum
      if (s === 0 || (s === 9 && line === 3) || (s === 10 && line === 3)) kick(ctx, this.gods[3], t, s ? 0.36 : 0.5, 55, 1.5);
    }

    /* Hermes */
    if (this.back[0]) {
      const run = [3, 5, 6, 7, 6, 5];
      for (const k of [0, 1]) if (rand() < (s % 6 < 3 ? 0.85 : 0.4)) { const w = run[(s * 2 + k) % 6]; this.lyre.pluck(this.gods[0], t + k * d * 0.5, pure(notes[w % 4] + 12 * Math.floor(w / 4) + 12), 0.10 + rand() * 0.05, undefined, this.limiter); }
      if (s === 3 || s === 9) bell(ctx, this.gods[0], t, 2960, 0.10, 0.35);
    }

    /* the song: first a hint on the harp, then Apollo's kithara, with Athena's flute above */
    if (s === 0) {
      const song = bar % 24 >= 2 ? SONG[line] : null;
      let at = t;
      if (song && !lift) for (const [len, m] of song) {
        if (this.back[2]) { this.lyre.pluck(this.gods[2], at, pure(m), 0.62, undefined, this.limiter); this.lyre.pluck(this.gods[2], at + 0.012, pure(m - 12), 0.34, undefined, this.limiter); if (len > 2) this.lyre.pluck(this.gods[2], at + d * 2, pure(m), 0.22, undefined, this.limiter); }
        else if (part < 4) this.harp.pluck(this.soft, at, pure(m + 12), 0.30, undefined, this.harpLimiter);
        if (this.back[1] && part >= 4) flute(ctx, this.gods[1], this.engine.white, at, len * d * 0.92, pure(m + (n >= 4 ? 12 : 0)), 0.13);
        at += len * d;
      }
      if (lift && this.back[1]) { const [x, y, z] = [[78, 76, 74], [76, 73, 69], [74, 71, 78], [78, 81, 83]][line]; flute(ctx, this.gods[1], this.engine.white, t, 5.6 * d, pure(x), 0.13); flute(ctx, this.gods[1], this.engine.white, t + 6 * d, 2.8 * d, pure(y), 0.12); flute(ctx, this.gods[1], this.engine.white, t + 9 * d, 2.8 * d, pure(z), 0.12); }
      // Zeus: bells, and a cymbal that has come a long way
      if (this.back[4]) { bell(ctx, this.gods[4], t, mtof(pure(notes[3])), 0.55, 1.5); if (line === 0) noiseBurst(ctx, this.gods[4], this.engine.white, t, 3.2, 0.10, 'highpass', 4200, 2600, 0.5); }
    }
    if (this.back[4] && s === 6) bell(ctx, this.gods[4], t, mtof(pure(b[1][2])), 0.35, 1.2);
  }
}

export const olympus = (engine: AudioEngine, ch: Channel) => new OlympusPiece(engine, ch);
