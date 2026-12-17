import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Sequencer } from '../sequencer';
import { Strings, hat, kick, snare } from '../instruments';
import { VoiceLimiter, fmNote, lfo, loopSource, mtof, noiseBurst } from '../synth';
import { pick, rand } from '../theory';
import { roofTitle } from '../titles';

/**
 * Rooftop: survival-horror trip-hop. A worn steel-string guitar picks a B
 * minor figure alone in the wind; then a dusty, overdriven break and a deep
 * bass come in under it, and a trembling mandolin takes the tune. 78 bpm.
 */

const B = 47;
/** One bar each: bass note and the guitar's picked notes, in semitones above B. */
const CHORDS: readonly { low: number; pick: readonly number[] }[] = [
  { low: 0, pick: [0, 7, 12, 15, 14, 12, 7, 12] },
  { low: -4, pick: [-4, 3, 8, 15, 12, 8, 3, 8] },
  { low: 5, pick: [-7, 5, 8, 12, 15, 12, 8, 5] },
  { low: -5, pick: [-5, 2, 7, 11, 14, 11, 7, 2] },
];
/** Mandolin: [step in 4 bars, semitones above B, length in steps]. */
const TUNE: readonly (readonly [number, number, number])[] = [
  [0, 19, 10], [12, 22, 4], [16, 20, 12], [28, 19, 4], [32, 17, 6], [38, 15, 6], [44, 17, 4], [48, 14, 14],
];

/** 4-bar sections: is the beat / the mandolin playing? */
const FORM: readonly { beat: boolean; tune: boolean; guitar: boolean }[] = [
  { beat: false, tune: false, guitar: true },
  { beat: false, tune: false, guitar: true },
  { beat: true, tune: false, guitar: true },
  { beat: true, tune: true, guitar: true },
  { beat: true, tune: true, guitar: true },
  { beat: true, tune: false, guitar: false },
  { beat: false, tune: true, guitar: true },
  { beat: false, tune: false, guitar: false },
];

class RooftopPiece extends PieceBase {
  readonly level = 1.8;
  private seq: Sequencer;
  private kit: GainNode;
  private bass: GainNode;
  private guitar: GainNode;
  private mandolin: GainNode;
  private wobble: GainNode;
  private steel: Strings;
  private thin: Strings;
  private limiter: VoiceLimiter;
  private section = 0;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const ctx = this.ctx;
    this.limiter = new VoiceLimiter(ctx, 12);
    this.seq = new Sequencer(ctx, 78, (s, t, d) => this.step(s, t, d));
    this.steel = new Strings(ctx, 0.997, 0.45);
    this.thin = new Strings(ctx, 0.993, 0.85);

    this.wobble = this.gain(1);
    const w = lfo(ctx, 0.6, 7);
    this.keep(w.osc); this.keep(w.out);
    w.out.connect(this.wobble);

    // drums: driven and band-limited, like a sample off an old record
    this.kit = this.gain(1.5);
    const drive = this.keep(ctx.createWaveShaper());
    drive.curve = new Float32Array(257).map((_, i) => Math.tanh((i / 128 - 1) * 2.4));
    const dust = this.filter('lowpass', 3600, 0.6);
    this.kit.connect(drive).connect(dust);
    dust.connect(this.gain(0.4)).connect(ch.dry);
    dust.connect(this.gain(0.08)).connect(ch.wet);

    this.bass = this.gain(1);
    this.bass.connect(this.filter('lowpass', 420)).connect(ch.dry);

    this.guitar = this.gain(1);
    const pan = this.panner(-0.25);
    this.guitar.connect(this.filter('lowpass', 3800)).connect(pan);
    pan.connect(ch.dry);
    pan.connect(this.gain(0.5)).connect(ch.wet);

    this.mandolin = this.gain(1);
    const right = this.panner(0.3);
    this.mandolin.connect(this.filter('highpass', 380)).connect(right);
    right.connect(this.gain(0.8)).connect(ch.dry);
    right.connect(this.gain(0.8)).connect(ch.wet);

    // wind with slow gusts, and record crackle
    const band = this.filter('bandpass', 300, 0.8), level = this.gain(0.2);
    this.keep(loopSource(ctx, engine.brown)).connect(band).connect(level).connect(ch.dry);
    const gust = () => {
      const s = Math.random(), now = ctx.currentTime;
      band.frequency.setTargetAtTime(200 + s * 330, now, 1.8);
      level.gain.setTargetAtTime(0.1 + s * 0.3, now, 1.6);
      this.later(rand(2, 5), gust);
    };
    gust();
    this.keep(loopSource(ctx, engine.vinyl)).connect(this.gain(0.1)).connect(ch.dry);
  }

  start(): void {
    this.engine.onNowPlaying(roofTitle());
    this.seq.start();
    this.later(rand(15, 30), () => this.metal());
  }
  protected onStop(): void { this.seq.stop(); }

  private step(step: number, at: number, sd: number): void {
    const pos = step % 64, s = step % 16;
    if (step > 0 && pos === 0) {
      this.section = (this.section + 1) % FORM.length;
      if (this.section === 0) this.engine.onNowPlaying(roofTitle());
    }
    const { beat, tune, guitar } = FORM[this.section];
    const bar = Math.floor(pos / 16), chord = CHORDS[bar];
    const { ctx } = this, noise = this.engine.white;
    const t = at + (s % 2 ? sd * 0.16 : 0);

    if (guitar && s % 2 === 0) {
      const i = s / 2;
      // human timing, and the odd note left out
      if (i === 0 || Math.random() > 0.08) this.steel.pluck(this.guitar, t + rand(0, 0.018), B + chord.pick[i], (i === 0 ? 0.62 : 0.42) * rand(0.8, 1), this.wobble, this.limiter);
    }

    if (beat) {
      if (s === 0 || s === 2 || s === 10 || (s === 11 && bar % 2 === 1)) kick(ctx, this.kit, t, s === 2 ? 0.4 : 0.8, 50, 0.22);
      if (s === 4 || s === 12) snare(ctx, this.kit, noise, t, 0.55, 205, 0.17);
      if (s === 7 || s === 9 || (s === 15 && bar === 3)) snare(ctx, this.kit, noise, t, 0.13, 205, 0.08); // ghost notes
      if (s % 2 === 0) hat(ctx, this.kit, noise, t, s % 4 ? 0.2 : 0.13, 0.05);
      if (s === 0 || s === 7 || s === 10) {
        fmNote(ctx, this.bass, t, mtof(B - 12 + chord.low + (chord.low < -4 ? 0 : chord.low > 0 ? -12 : 0)), s === 0 ? 0.55 : 0.36, { ratio: 1, index: 0.9, sustainIndex: 0.2, decay: s === 0 ? 1.6 : 0.8 });
      }
    } else if (!guitar && s === 0) {
      // the empty bars: only a low bell-like note and the wind
      fmNote(ctx, this.guitar, t, mtof(B - 12 + chord.low), 0.16, { ratio: 1.41, index: 1.2, decay: 4 });
    }

    if (tune) {
      for (const [p, semi, len] of TUNE) {
        if (pos < p || pos >= p + len) continue;
        // tremolo picking that swells and fades over each note
        const x = (pos - p) / len, v = 0.1 + 0.16 * Math.sin(Math.PI * Math.min(1, x + 0.15));
        for (const k of [0, 0.5]) this.thin.pluck(this.mandolin, t + k * sd + rand(0, 0.008), B + 12 + semi, v * rand(0.8, 1), this.wobble, this.limiter);
      }
    }
  }

  /** Something metal shifting, a few floors down. */
  private metal(): void {
    noiseBurst(this.ctx, this.ch.wet, this.engine.white, this.ctx.currentTime + 0.05, rand(0.5, 1.4), 0.2, 'bandpass', rand(180, 420), rand(120, 300), 14);
    this.later(pick([25, 40, 60]), () => this.metal());
  }
}

export const rooftop = (engine: AudioEngine, ch: Channel) => new RooftopPiece(engine, ch);
