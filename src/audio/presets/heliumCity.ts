import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { VoiceLimiter, chorus, fmNote, lfo, loopSource, mtof, swell, tapeDelay } from '../synth';
import { pick, rand } from '../theory';

/**
 * Helium City: slow brass from an old analogue synthesizer over a deep pedal
 * note, with a glassy echo figure that comes and goes. No beat. The higher you
 * fly, the wider and brighter it opens; down in the city it stays under a lid.
 */

const A = ['Upper Causeway', 'Helium', 'Sector 9', 'Night Traffic', 'Saucer Lane', 'Plaza One', 'Crescent Moon', 'The Long Deck', 'Pump Tower', 'Low Orbit', 'Ten Thousand Windows'];
const B = ['(Ambient)', '(Arrival)', '2095', '(Slow Traffic)', '(Seen from Above)', '(Off World)', '', ''];
const title = () => `${pick(A)} ${pick(B)}`.trim();

/** Bass, the brass chord, and what the echoes pick from (MIDI). */
const CHORDS: readonly { bass: number; brass: readonly number[]; high: readonly number[] }[] = [
  { bass: 37, brass: [56, 61, 64, 68], high: [73, 76, 80, 83] },  // C#m
  { bass: 33, brass: [57, 61, 64, 71], high: [73, 76, 83, 85] },  // Aadd9
  { bass: 40, brass: [56, 59, 63, 66], high: [71, 75, 78, 80] },  // Emaj9
  { bass: 35, brass: [54, 59, 64, 66], high: [71, 76, 78, 83] },  // Bsus4
  { bass: 30, brass: [57, 61, 64, 68], high: [73, 76, 78, 80] },  // F#m9
  { bass: 32, brass: [56, 59, 63, 66], high: [71, 75, 78, 83] },  // G#m7
];
const NEXT = [[1, 1, 4, 2], [2, 3, 0], [3, 5, 1], [0, 1, 0], [1, 3, 5], [0, 4, 1]];

class HeliumPiece extends PieceBase {
  readonly level = 1.0;
  private brass: GainNode;
  private lid: BiquadFilterNode;
  private echo: GainNode;
  private pedal: GainNode;
  private limiter: VoiceLimiter;
  private chord = 0;
  private count = 0;
  private height = 0;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    this.limiter = new VoiceLimiter(ctx, 14);
    this.lid = this.filter('lowpass', 1100, 0.5);
    const wide = chorus(ctx, 0.21, 3.8), sway = lfo(ctx, 0.05, 160);
    this.keep(wide.input); this.keep(wide.output);
    wide.lfos.forEach((o) => this.keep(o));
    this.keep(sway.osc); this.keep(sway.out).connect(this.lid.frequency);
    this.brass = this.gain(1);
    this.brass.connect(this.lid).connect(wide.input);
    wide.output.connect(this.gain(0.5)).connect(ch.dry);
    wide.output.connect(this.gain(0.65)).connect(ch.wet);
    this.pedal = this.gain(1);
    this.pedal.connect(ch.dry);
    this.pedal.connect(this.gain(0.2)).connect(ch.wet);
    const tape = tapeDelay(ctx, 0.62, 0.56, 1900);
    this.keep(tape.input); this.keep(tape.output); this.keep(tape.delay);
    this.echo = this.gain(1);
    this.echo.connect(this.gain(0.35)).connect(ch.dry);
    this.echo.connect(tape.input);
    tape.output.connect(this.gain(0.4)).connect(ch.dry);
    tape.output.connect(this.gain(0.7)).connect(ch.wet);
    // the city itself: a wide, low murmur
    const hum = this.gain(0.075);
    this.keep(loopSource(ctx, engine.brown)).connect(this.filter('lowpass', 210, 0.4)).connect(hum).connect(ch.dry);
  }

  start(): void {
    this.engine.onNowPlaying(title());
    this.next();
    this.later(14, () => this.figure());
  }

  trigger(event: string, data: Record<string, number> = {}): void {
    const now = this.ctx.currentTime;
    if (event === 'height') {
      this.height = data.v ?? 0;
      this.lid.frequency.setTargetAtTime(900 + this.height * 2600, now, 1.5);
    } else if (event === 'full') {
      // a full tank gets a small, rising answer in the current chord
      CHORDS[this.chord].high.forEach((m, i) => this.glass(now + 0.05 + i * 0.16, m, 0.1));
    } else if (event === 'garden') {
      [0, 1, 2].forEach((i) => swell(this.ctx, this.brass, now + 0.1 + i * 0.7, 15, CHORDS[this.chord].high[i], 0.05, { attack: 3, release: 8, from: 400, to: 2400, type: 'triangle', pan: (i - 1) * 0.5 }));
    }
  }

  private glass(t: number, midi: number, level: number): void {
    fmNote(this.ctx, this.echo, t, mtof(midi), level, { ratio: 3.01, index: 0.9, sustainIndex: 0.08, decay: 2.6, limiter: this.limiter });
  }

  private next(): void {
    const c = CHORDS[this.chord], t = this.ctx.currentTime + 0.05, dur = rand(11, 15), open = 1100 + this.height * 1500;
    swell(this.ctx, this.pedal, t, dur + 3, c.bass, 0.13, { attack: 2.5, release: 5, from: 90, to: 260, spread: 5 });
    swell(this.ctx, this.pedal, t, dur + 3, c.bass - 12, 0.12, { attack: 2.5, release: 5, from: 80, to: 150, type: 'triangle', spread: 2 });
    c.brass.forEach((m, i) => swell(this.ctx, this.brass, t + i * rand(0.05, 0.35), dur, m, 0.085, { attack: rand(1.8, 3), release: 5.5, from: 190, to: rand(0.8, 1.2) * open, spread: 11, pan: (i % 2 ? -1 : 1) * rand(0.1, 0.55) }));
    // now and then one long line above the chord
    if (Math.random() < 0.55) {
      let at = t + rand(2, 4);
      for (let i = 0, n = 2 + Math.floor(Math.random() * 2); i < n; i++) {
        const d = rand(3.4, 5);
        swell(this.ctx, this.brass, at, d + 2, pick(c.high), 0.06, { attack: 0.7, release: 3, from: 350, to: 2100 + this.height * 1200, spread: 8, pan: rand(-0.25, 0.25) });
        at += d * 0.8;
      }
    }
    if (++this.count % 14 === 0) this.engine.onNowPlaying(title());
    this.later(dur - 2.6, () => { this.chord = pick(NEXT[this.chord]); this.next(); });
  }

  private figure(): void {
    const { high } = CHORDS[this.chord], t = this.ctx.currentTime + 0.05, n = 4 + Math.floor(Math.random() * 6), up = Math.random() < 0.5;
    for (let i = 0; i < n; i++) this.glass(t + i * 0.31, high[(up ? i : n - i) % high.length] + (i > 4 ? 12 : 0), 0.05 * (1 - (i / n) * 0.5));
    this.later(rand(9, 24) - this.height * 4, () => this.figure());
  }
}

export const heliumCity = (engine: AudioEngine, ch: Channel) => new HeliumPiece(engine, ch);
