import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { Sequencer } from '../sequencer';
import { choir, drop, flute, hat } from '../instruments';
import { VoiceLimiter, fmNote, mtof, tapeDelay } from '../synth';
import { chordTones, rand, voice, type Quality } from '../theory';
import { waterTitle } from '../titles';

/**
 * Lost Water Sanctuary: a console-game water level. An unbroken, rippling
 * 3/4 mallet figure, a round bass, a wordless choir and a flute tune, with
 * drops falling around it. No drums, no tape noise. 12 sixteenths per bar.
 */

const D = 50;
/** Two bars each. */
const CHORDS: readonly (readonly [number, Quality])[] = [
  [0, 'min9'], [8, 'maj7'], [3, 'maj9'], [10, 'add9'],
  [5, 'min9'], [0, 'min7'], [1, 'maj7'], [7, 'sus2'],
];
const BAR = 12, LOOP = CHORDS.length * 2 * BAR;

/** Order in which the mallets climb and fall over the chord's notes. */
const RIPPLE = [0, 2, 4, 5, 4, 2, 1, 3, 5, 6, 5, 3];
/** Flute tune over the 16-bar loop: [bar, step, semitones above D, length]. */
const TUNE: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 19, 8], [0, 8, 17, 4], [1, 0, 15, 10], [2, 0, 12, 4], [2, 4, 15, 8], [3, 0, 19, 11],
  [4, 0, 22, 8], [4, 8, 19, 4], [5, 0, 17, 10], [6, 0, 14, 12], [7, 0, 17, 8],
  [8, 0, 20, 8], [8, 8, 19, 4], [9, 0, 17, 10], [10, 0, 15, 4], [10, 4, 14, 4], [10, 8, 12, 4], [11, 0, 10, 10],
  [12, 0, 13, 8], [12, 8, 17, 4], [13, 0, 20, 11], [14, 0, 19, 20],
];

class LostWaterPiece extends PieceBase {
  readonly level = 1.7;
  private seq: Sequencer;
  private mallets: GainNode;
  private left: StereoPannerNode;
  private right: StereoPannerNode;
  private low: GainNode;
  private air: GainNode;
  private limiter: VoiceLimiter;
  private wild: Nature;
  private voicing: number[] | undefined;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const ctx = this.ctx, bpm = 92;
    this.limiter = new VoiceLimiter(ctx, 26);
    this.seq = new Sequencer(ctx, bpm, (s, t, d) => this.step(s, t, d));

    this.mallets = this.gain(1);
    this.mallets.connect(ch.dry);
    this.mallets.connect(this.gain(0.35)).connect(ch.wet);
    const echo = tapeDelay(ctx, (60 / bpm) * 0.75, 0.45, 3200);
    this.keep(echo.input); this.keep(echo.delay); this.keep(echo.output);
    this.mallets.connect(echo.input);
    echo.output.connect(this.gain(0.3)).connect(ch.dry);
    this.left = this.panner(-0.45);
    this.right = this.panner(0.5);
    this.left.connect(this.mallets);
    this.right.connect(this.mallets);

    this.low = this.gain(1);
    this.low.connect(ch.dry);
    this.air = this.gain(1);
    this.air.connect(this.gain(0.5)).connect(ch.dry);
    this.air.connect(this.gain(0.9)).connect(ch.wet);
    this.wild = new Nature(this, ch.dry, ch.wet);
  }

  start(): void {
    this.engine.onNowPlaying(waterTitle());
    this.seq.start();
    this.wild.wind(0.2, 0.25);
    this.wild.waves(0.08);
    this.wild.crickets(0.014, 5);
    this.wild.frogs(0.05);
  }
  protected onStop(): void { this.seq.stop(); }

  private step(step: number, t: number, sd: number): void {
    const pos = step % LOOP, round = Math.floor(step / LOOP);
    const s = pos % BAR, bar = Math.floor(pos / BAR);
    const [root, q] = CHORDS[Math.floor(bar / 2)];
    const { ctx } = this;
    if (pos === 0 && round > 0 && round % 2 === 0) this.engine.onNowPlaying(waterTitle());

    // the ripple never stops; every third round it thins out to let the choir through
    const thin = round % 3 === 2;
    const tones = chordTones(D + root, q, 62, 91);
    if (!thin || s % 2 === 0) {
      const accent = s === 0 ? 1.35 : s % 3 === 0 ? 1.1 : 0.8;
      const swell = 0.8 + 0.2 * Math.sin((pos / LOOP) * Math.PI * 8);
      fmNote(ctx, this.left, t + rand(0, 0.006), mtof(tones[RIPPLE[s] % tones.length]), 0.13 * accent * swell, { ratio: 4, index: 0.7, sustainIndex: 0.01, decay: 0.9, limiter: this.limiter });
    }
    // a second player, five notes against twelve
    if (round > 0 && step % 5 === 0) {
      const n = tones[(Math.floor(step / 5) * 2) % tones.length] + 12;
      fmNote(ctx, this.right, t, mtof(n), 0.055, { ratio: 3, index: 0.5, sustainIndex: 0.01, decay: 1.4, limiter: this.limiter });
    }

    if (s === 0 || s === 8) {
      let b = D - 12 + root;
      while (b > 45) b -= 12;
      fmNote(ctx, this.low, t, mtof(s === 0 ? b : b + 7), s === 0 ? 0.36 : 0.17, { ratio: 1, index: 0.5, sustainIndex: 0.1, decay: s === 0 ? 2.4 : 1.2 });
    }

    if (s === 0 && bar % 2 === 0) {
      this.voicing = voice(D + root, q, 62, this.voicing);
      choir(ctx, this.air, t, BAR * 2 * sd, this.voicing, thin ? 0.4 : 0.26);
    }

    if (round % 3 !== 0) {
      for (const [b, p, semi, len] of TUNE) if (b === bar && p === s) flute(ctx, this.air, this.engine.white, t, len * sd * 0.95, D + 12 + semi, 0.15);
    }
    if (round % 3 === 1 && s % 3 === 0) hat(ctx, this.low, this.engine.white, t, s === 0 ? 0.02 : 0.035, 0.07);
    if (Math.random() < 0.07) drop(ctx, this.air, t + rand(0, sd), rand(0.05, 0.14), rand(-0.9, 0.9));
  }
}

export const lostWater = (engine: AudioEngine, ch: Channel) => new LostWaterPiece(engine, ch);
