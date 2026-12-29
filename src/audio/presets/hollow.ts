import type { AudioEngine, Channel } from '../engine';
import { choir, drop, reed } from '../instruments';
import { VoiceLimiter, fmNote, lfo, loopSource, mtof, tapeDelay } from '../synth';
import { pick, rand } from '../theory';
import { PieceBase } from './common';

/**
 * Mushroom Hollow: rain on leaves, one low reed answered by another, and
 * wooden mallets with long gaps between them. As the mycelium notices you the
 * tune falls away and a slow pulse is left; once it knows you, everything
 * comes back in major with voices.
 */

const E2 = 40;
/** Semitones above E. */
const DARK = [0, 2, 3, 5, 7, 8, 10], LIGHT = [0, 2, 4, 6, 7, 9, 11];
/** Mallet figures as scale steps; null rests. */
const FIGURES: readonly (readonly (number | null)[])[] = [
  [0, 4, 7, null, 6, 4], [2, null, 4, 1, null, 0], [7, 6, null, 4, 2, null, 0], [0, null, null, 5, 4], [4, 7, 9, null, 8], [-3, 0, 1, null, 4],
];
/** Reed calls: [scale step, beats]. */
const CALLS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 2], [1, 1], [4, 4]], [[4, 1.5], [3, 1], [1, 3.5]], [[-3, 2], [0, 4]], [[2, 1], [1, 1], [-1, 1.5], [0, 4]],
];
const A = ['Mycelium', 'Under the Caps', 'Six Cups', 'Spore Count', 'The Dark Hour', 'Rain Indoors', 'Lantern Off', 'Slow Neighbour', 'Hyphae', 'Moss Ledger'];
const B = ['(Day 3)', '(Damp)', '(Field Recording)', '(For Ines)', '(4 m Overnight)', ''];

class HollowPiece extends PieceBase {
  readonly level = 1.05;
  private limiter: VoiceLimiter;
  private roof: BiquadFilterNode;
  private rain: GainNode;
  private wood: GainNode;
  private winds: GainNode;
  private pulse: GainNode;
  private hall: GainNode;
  private attention = 0;
  private known = false;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    this.limiter = new VoiceLimiter(ctx, 14);
    this.hall = this.gain(1);
    this.hall.connect(ch.wet);

    this.roof = this.filter('lowpass', 7000, 0.4);
    this.rain = this.gain(1);
    this.rain.connect(this.roof).connect(ch.dry);
    for (const [src, f, q, v, rate, pan] of [[engine.white, 5200, 0.6, 0.017, 0.043, -0.3], [engine.white, 2300, 0.9, 0.013, 0.061, 0.4], [engine.brown, 240, 0.7, 0.16, 0.029, 0]] as [AudioBuffer, number, number, number, number, number][]) {
      const band = this.filter('bandpass', f, q), g = this.gain(v), p = this.panner(pan), w = lfo(ctx, rate, v * 0.45);
      this.keep(loopSource(ctx, src)).connect(band).connect(g).connect(p).connect(this.rain);
      this.keep(w.osc); this.keep(w.out).connect(g.gain);
    }

    // the ground's own note, barely there
    const hum = this.gain(0.075);
    hum.connect(ch.dry);
    for (const [m, c, v] of [[E2 - 12, 0, 0.8], [E2, 5, 0.4], [E2 - 5, -4, 0.22]]) {
      const o = this.keep(ctx.createOscillator());
      o.frequency.value = mtof(m);
      o.detune.value = c;
      o.connect(this.gain(v)).connect(hum);
      o.start();
    }

    const echo = tapeDelay(ctx, 0.62, 0.38, 1500), soft = this.filter('lowpass', 2100, 0.5);
    this.keep(echo.input); this.keep(echo.delay); this.keep(echo.output);
    this.wood = this.gain(1);
    this.wood.connect(soft);
    soft.connect(this.gain(0.6)).connect(ch.dry);
    soft.connect(this.gain(0.8)).connect(this.hall);
    soft.connect(echo.input);
    echo.output.connect(this.gain(0.32)).connect(this.hall);
    this.winds = this.gain(1);
    const dark = this.filter('lowpass', 900, 0.6);
    this.winds.connect(dark);
    dark.connect(this.gain(0.35)).connect(ch.dry);
    dark.connect(this.gain(0.9)).connect(this.hall);
    this.pulse = this.gain(0);
    this.pulse.connect(ch.dry);
  }

  private note(step: number, base: number): number {
    const s = this.known ? LIGHT : DARK, k = ((step % 7) + 7) % 7;
    return base + s[k] + 12 * Math.floor(step / 7);
  }

  start(): void {
    this.engine.onNowPlaying(`${pick(A)} ${pick(B)}`.trim());
    this.later(2.5, () => this.mallets());
    this.later(9, () => this.call());
    this.later(1, () => this.beat());
    this.drip();
    this.later(200, () => this.retitle());
  }
  private retitle(): void {
    this.engine.onNowPlaying(`${pick(A)} ${pick(B)}`.trim());
    this.later(rand(180, 260), () => this.retitle());
  }

  trigger(event: string, data?: Record<string, number>): void {
    const now = this.ctx.currentTime, v = data?.v ?? 0;
    if (event === 'attention') {
      this.attention = v;
      this.wood.gain.setTargetAtTime(Math.max(0.05, 1 - v * 1.25), now, 0.8);
      this.winds.gain.setTargetAtTime(Math.max(0.12, 1 - v), now, 1);
      this.pulse.gain.setTargetAtTime(v > 0.12 ? v ** 1.3 : 0, now, 0.5);
    } else if (event === 'indoors') {
      this.roof.frequency.setTargetAtTime(v ? 420 : 7000, now, 0.4);
      this.hall.gain.setTargetAtTime(v > 1 ? 1.7 : 1, now, 0.6);
    } else if (event === 'woken' && !this.known) {
      this.known = true;
      this.voices();
    } else if (event === 'asleep') this.known = false;
  }

  /** Three hits on a hollow log, faster the nearer it is. */
  private beat(): void {
    const t = this.ctx.currentTime + 0.05, a = this.attention;
    if (a > 0.1) {
      fmNote(this.ctx, this.pulse, t, mtof(E2 - 12), 0.55, { ratio: 1.5, index: 1.2, sustainIndex: 0.05, decay: 0.5 });
      fmNote(this.ctx, this.pulse, t + 0.2, mtof(E2 - 13), 0.34, { ratio: 1.5, index: 0.9, sustainIndex: 0.05, decay: 0.42 });
      if (a > 0.6) fmNote(this.ctx, this.pulse, t, mtof(E2 + 25 + (Math.random() < 0.5 ? 1 : 0)), 0.05 * a, { ratio: 1.41, index: 1.5, sustainIndex: 0.4, decay: 1.6 });
    }
    this.later(1.75 - a * 1.05, () => this.beat());
  }

  private mallets(): void {
    const beat = rand(0.36, 0.5), base = pick([E2 + 12, E2 + 24, E2 + 24]), up = pick([0, 0, 2, -2]);
    let t = this.ctx.currentTime + 0.05;
    for (const s of pick(FIGURES)) {
      if (s !== null) {
        const f = mtof(this.note(s + up, base)), v = rand(0.13, 0.22);
        fmNote(this.ctx, this.wood, t + rand(0, 0.03), f, v, { ratio: 4, index: 0.9, sustainIndex: 0.02, decay: 1.1, limiter: this.limiter });
        fmNote(this.ctx, this.wood, t, f * 0.5, v * 0.35, { ratio: 1, index: 0.3, sustainIndex: 0.02, decay: 1.5, limiter: this.limiter });
      }
      t += beat;
    }
    this.later(t - this.ctx.currentTime + (this.known ? rand(1.5, 4) : rand(5, 13)), () => this.mallets());
  }

  private call(): void {
    const beat = rand(0.85, 1.05);
    let t = this.ctx.currentTime + 0.05, last = 0;
    const line = pick(CALLS), low = E2 + pick([0, 0, 12]);
    for (const [s, len] of line) {
      const m = this.note(s, low);
      reed(this.ctx, this.winds, t, len * beat * 0.96, m, 0.2, last || m - 2);
      last = m;
      t += len * beat;
    }
    // the answer, further off and lower
    if (Math.random() < 0.55) reed(this.ctx, this.hall, t + beat * 2, 4 * beat, this.note(pick([0, 4, -3]), low - (low > E2 ? 12 : 0)), 0.07);
    this.later(t - this.ctx.currentTime + rand(12, 24), () => this.call());
  }

  private voices(): void {
    if (!this.known) return;
    const root = pick([0, 3, 4, 1]);
    choir(this.ctx, this.hall, this.ctx.currentTime + 0.05, 9, [0, 2, 4, 7].map((s) => this.note(root + s, E2 + 12)), 0.11);
    this.later(rand(8, 11), () => this.voices());
  }

  private drip(): void {
    drop(this.ctx, this.rain, this.ctx.currentTime + 0.05, rand(0.02, 0.07), rand(-0.8, 0.8));
    this.later(rand(0.5, 3.6), () => this.drip());
  }
}

export const hollow = (engine: AudioEngine, ch: Channel) => new HollowPiece(engine, ch);
