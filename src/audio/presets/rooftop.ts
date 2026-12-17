import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { VoiceLimiter, fmNote, lfo, loopSource, mtof, noiseBurst, padChord, tapeDelay } from '../synth';
import { pick, rand, voice, type Chord } from '../theory';
import { roofTitle } from '../titles';

/**
 * Rooftop: lonely survival-horror ambience. A soft wind, a low hum like a
 * distant transformer, slow hollow pads in B minor and a tired, detuned
 * piano that plays a few notes and then thinks about it for a while.
 */

const B = 47;
const CHORDS: Chord[] = [{ root: 0, q: 'minAdd9' }, { root: 8, q: 'maj7' }, { root: 5, q: 'min9' }, { root: 3, q: 'maj7' }, { root: 10, q: 'sus2' }];
/** Short phrases in semitones above B, with lengths in beats. */
const PHRASES: [number, number][][] = [
  [[12, 1.5], [14, 0.5], [15, 2], [10, 3]],
  [[19, 2], [15, 1], [14, 1], [12, 4]],
  [[7, 1], [12, 1], [14, 3], [15, 0.5], [14, 3]],
  [[22, 1.5], [19, 1.5], [15, 3]],
  [[12, 3], [11, 3]],
];

class RooftopPiece extends PieceBase {
  private pad: BiquadFilterNode;
  private piano: GainNode;
  private wobble: GainNode;
  private limiter: VoiceLimiter;
  private voicing: number[] | undefined;
  private i = 0;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const ctx = this.ctx;
    this.limiter = new VoiceLimiter(ctx, 10);
    const tone = this.filter('lowpass', 3200, 0.5);
    tone.connect(this.gain(0.7)).connect(ch.dry);
    tone.connect(ch.wet);

    this.wobble = this.gain(1);
    const w = lfo(ctx, 0.31, 9);
    this.keep(w.osc); this.keep(w.out);
    w.out.connect(this.wobble);

    this.pad = this.filter('lowpass', 620, 1.4);
    const sweep = lfo(ctx, 0.037, 240);
    this.keep(sweep.osc); this.keep(sweep.out);
    sweep.out.connect(this.pad.frequency);
    this.pad.connect(tone);

    this.piano = this.gain(1);
    this.piano.connect(tone);
    const echo = tapeDelay(ctx, 0.62, 0.42, 1300);
    this.keep(echo.input); this.keep(echo.delay); this.keep(echo.output);
    this.piano.connect(echo.input);
    echo.output.connect(this.gain(0.4)).connect(tone);

    // mains hum
    const hum = this.gain(0);
    hum.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 5);
    hum.connect(this.filter('lowpass', 220)).connect(ch.dry);
    for (const [f, g] of [[49.4, 1], [98.9, 0.4], [148, 0.15]]) {
      const o = this.keep(ctx.createOscillator());
      o.frequency.value = f;
      o.connect(this.gain(g)).connect(hum);
      o.start();
    }

    // wind with slow gusts
    const wind = this.keep(loopSource(ctx, engine.brown));
    const band = this.filter('bandpass', 300, 0.8), level = this.gain(0.2);
    wind.connect(band).connect(level).connect(ch.dry);
    const gust = () => {
      const s = Math.random(), now = ctx.currentTime;
      band.frequency.setTargetAtTime(200 + s * 330, now, 1.8);
      level.gain.setTargetAtTime(0.12 + s * 0.4, now, 1.6);
      this.later(rand(2, 5), gust);
    };
    gust();
  }

  start(): void {
    this.engine.onNowPlaying(roofTitle());
    this.harmony();
    this.later(5, () => this.phrase());
    this.later(rand(15, 30), () => this.metal());
  }

  private harmony(): void {
    const c = CHORDS[this.i];
    this.i = Math.random() < 0.3 ? 0 : (this.i + 1) % CHORDS.length;
    const dur = rand(11, 17);
    this.voicing = voice(B + c.root, c.q, 55, this.voicing);
    padChord(this.ctx, this.pad, this.ctx.currentTime + 0.05, dur, this.voicing.map(mtof), 0.13, {
      attack: 5, release: 7, spread: 8, types: ['sawtooth', 'triangle'], mix: 0.8, wobble: this.wobble,
    });
    this.later(dur, () => this.harmony());
  }

  private phrase(): void {
    let t = this.ctx.currentTime + 0.05;
    const beat = rand(0.72, 0.88), phrase = pick(PHRASES);
    for (const [semi, beats] of phrase) {
      fmNote(this.ctx, this.piano, t + rand(0, 0.04), mtof(B + 12 + semi), rand(0.1, 0.17), {
        ratio: 2, index: 1.1, sustainIndex: 0.08, decay: 4.5, wobble: this.wobble, limiter: this.limiter,
      });
      t += beats * beat;
    }
    this.later(t - this.ctx.currentTime + rand(3, 10), () => this.phrase());
  }

  /** Something metal shifting, a few floors down. */
  private metal(): void {
    const t = this.ctx.currentTime + 0.05;
    noiseBurst(this.ctx, this.ch.wet, this.engine.white, t, rand(0.5, 1.4), 0.2, 'bandpass', rand(180, 420), rand(120, 300), 14);
    this.later(rand(25, 60), () => this.metal());
  }
}

export const rooftop = (engine: AudioEngine, ch: Channel) => new RooftopPiece(engine, ch);
