import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { VoiceLimiter, chorus, fmNote, lfo, loopSource, mtof, padChord, tapeDelay } from '../synth';
import { pick, rand } from '../theory';
import { stationTitle } from '../titles';

/**
 * Winter Station: almost no music at all. Wind, a low D that never stops,
 * slow bowed chords that surface and sink again, and now and then a few notes
 * of a felted piano, as if from a room with the door closed. Free time, no
 * grid. Indoors the wind goes dull; inside the horn everything rings.
 */

const D = 38;
/** Semitones above D. Neighbours share notes, so chords melt into each other. */
const CHORDS: readonly (readonly number[])[] = [
  [0, 7, 14, 15], [-4, 8, 15, 19], [-2, 5, 14, 17], [0, 7, 10, 17], [-7, 5, 12, 15], [-5, 7, 14, 22], [-4, 3, 10, 14],
];
/** Piano phrases: [beats to wait, semitones above D5]. */
const PHRASES: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0], [1.5, 3], [1, 2], [2.5, -5]],
  [[0, 7], [2, 3], [1, 2], [1, 0]],
  [[0, -2], [1, 0], [3, 7]],
  [[0, 10], [1.5, 7], [1.5, 3], [2, 5], [2, 2]],
  [[0, -5], [2, 2], [2, 3]],
];

class WinterStationPiece extends PieceBase {
  readonly level = 1.1;
  private limiter: VoiceLimiter;
  private wild: Nature;
  private outside: BiquadFilterNode;
  private wind: GainNode;
  private bows: GainNode;
  private piano: GainNode;
  private hall: GainNode;
  private chord = 0;
  private count = 0;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    this.limiter = new VoiceLimiter(ctx, 12);

    // wind: two bands of noise that wander against each other
    this.outside = this.filter('lowpass', 6000, 0.5);
    this.wind = this.gain(1);
    this.wind.connect(this.outside).connect(ch.dry);
    this.wild = new Nature(this, this.wind, this.wind);
    for (const [f, q, v, rate, depth, pan] of [[210, 0.7, 0.3, 0.05, 110, -0.4], [560, 2.6, 0.085, 0.083, 260, 0.5], [1250, 5, 0.022, 0.031, 500, 0.1]]) {
      const band = this.filter('bandpass', f, q), g = this.gain(v), p = this.panner(pan);
      this.keep(loopSource(ctx, engine.brown)).connect(band).connect(g).connect(p).connect(this.wind);
      const sweep = lfo(ctx, rate, depth), gust = lfo(ctx, rate * 1.7, v * 0.55);
      this.keep(sweep.osc); this.keep(sweep.out).connect(band.frequency);
      this.keep(gust.osc); this.keep(gust.out).connect(g.gain);
    }

    this.hall = this.gain(1);
    this.hall.connect(ch.wet);
    const wide = chorus(ctx, 0.13, 5);
    this.keep(wide.input); this.keep(wide.output);
    wide.lfos.forEach((o) => this.keep(o));
    const dark = this.filter('lowpass', 620, 0.8), breath = lfo(ctx, 0.027, 260);
    this.keep(breath.osc); this.keep(breath.out).connect(dark.frequency);
    this.bows = this.gain(1);
    this.bows.connect(dark).connect(wide.input);
    wide.output.connect(this.gain(0.5)).connect(ch.dry);
    wide.output.connect(this.gain(0.65)).connect(this.hall);

    // the drone: beating sines, too low to have much of a pitch
    const drone = this.gain(0.1);
    drone.connect(ch.dry);
    for (const [m, cents, v] of [[D - 12, 0, 0.7], [D, 4, 0.5], [D, -5, 0.45], [D + 7, 3, 0.14]]) {
      const o = this.keep(ctx.createOscillator());
      o.frequency.value = mtof(m);
      o.detune.value = cents;
      o.connect(this.gain(v)).connect(drone);
      o.start();
    }

    const felt = this.filter('lowpass', 1500, 0.4), echo = tapeDelay(ctx, 0.83, 0.42, 1300);
    this.keep(echo.input); this.keep(echo.delay); this.keep(echo.output);
    this.piano = this.gain(1);
    this.piano.connect(felt);
    felt.connect(this.gain(0.55)).connect(ch.dry);
    felt.connect(this.gain(0.9)).connect(this.hall);
    felt.connect(echo.input);
    echo.output.connect(this.gain(0.3)).connect(this.hall);
  }

  start(): void {
    this.engine.onNowPlaying(stationTitle());
    this.swell();
    this.wild.waves(0.17, 1);
    this.wild.birds(0.022, ['gull'], 40);
    this.later(rand(9, 14), () => this.phrase());
  }

  trigger(event: string, data?: Record<string, number>): void {
    if (event !== 'indoors') return;
    const now = this.ctx.currentTime, where = data?.on ?? 0; // 0 outside, 1 rooms, 2 the horn
    this.outside.frequency.setTargetAtTime([6000, 260, 900][where], now, 0.4);
    this.wind.gain.setTargetAtTime([1, 0.6, 1.25][where], now, 0.4);
    this.hall.gain.setTargetAtTime([1, 0.55, 1.9][where], now, 0.6);
  }

  private swell(): void {
    const long = rand(13, 19);
    const notes = CHORDS[this.chord].map((n) => mtof(D + 12 + n));
    padChord(this.ctx, this.bows, this.ctx.currentTime + 0.05, long, notes, 0.19, { attack: rand(5, 7.5), release: 7, spread: 9, types: ['sawtooth', 'triangle'], mix: 0.8 });
    this.chord = (this.chord + 1 + (Math.random() < 0.25 ? 1 : 0)) % CHORDS.length;
    if (++this.count % 9 === 0) this.engine.onNowPlaying(stationTitle());
    this.later(long + rand(-1, 4), () => this.swell());
  }

  private phrase(): void {
    const beat = rand(0.75, 1), soft = rand(0.75, 1);
    let at = this.ctx.currentTime + 0.05;
    const line = pick(PHRASES);
    for (const [wait, n] of line) {
      at += wait * beat;
      const f = mtof(D + 36 + n);
      fmNote(this.ctx, this.piano, at, f, 0.17 * soft * rand(0.85, 1.1), { ratio: 1, index: 0.7, sustainIndex: 0.06, decay: 4.2, limiter: this.limiter });
      fmNote(this.ctx, this.piano, at, f * 2.002, 0.03 * soft, { ratio: 3, index: 0.5, sustainIndex: 0.02, decay: 1.4, limiter: this.limiter });
    }
    if (Math.random() < 0.6) fmNote(this.ctx, this.piano, at + beat, mtof(D + 12 + CHORDS[this.chord][0]), 0.2, { ratio: 1, index: 0.5, sustainIndex: 0.05, decay: 6, limiter: this.limiter });
    this.later(at - this.ctx.currentTime + rand(9, 22), () => this.phrase());
  }
}

export const winterStation = (engine: AudioEngine, ch: Channel) => new WinterStationPiece(engine, ch);
