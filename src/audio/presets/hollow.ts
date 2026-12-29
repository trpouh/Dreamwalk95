import type { AudioEngine, Channel } from '../engine';
import { choir, drop } from '../instruments';
import { lfo, loopSource, mtof, swell, tapeDelay } from '../synth';
import { pick, rand } from '../theory';
import { PieceBase } from './common';
import { Nature } from '../nature';

/**
 * Mushroom Hollow: no tune and no beat. A low drone under the moss and long,
 * dark synth chords that open and close like breath, with rain, wind and small
 * creatures around them, which go quiet when something is wrong. Now and
 * then an arpeggio surfaces far away and sinks again. As the mycelium notices
 * you the chords close up, a grinding half-step rises and a slow thud comes
 * nearer; once it knows you, the same synths turn warm and voices join.
 */

const E1 = 28;
/** Chords as semitones above E1, lowest first. The last note of each is the thin one on top. */
const DARK: readonly (readonly number[])[] = [
  [12, 19, 27, 30, 43], // Em9
  [8, 20, 27, 31, 39],  // C over E's sixth: Cmaj7
  [5, 17, 24, 32, 44],  // Am(maj)
  [13, 20, 25, 29, 41], // F, a half-step above home
  [10, 17, 26, 29, 38], // D minor
];
const LIGHT: readonly (readonly number[])[] = [[12, 19, 28, 35, 42], [5, 17, 24, 28, 40], [8, 20, 27, 31, 39], [10, 22, 26, 33, 38]];
const A = ['Mycelium', 'Under the Caps', 'Six Cups', 'Spore Count', 'The Dark Hour', 'Rain Indoors', 'Lantern Off', 'Slow Neighbour', 'Hyphae', 'Moss Ledger'];
const B = ['(Day 3)', '(Damp)', '(Field Recording)', '(For Ines)', '(4 m Overnight)', ''];

class HollowPiece extends PieceBase {
  readonly level = 1.05;
  private roof: BiquadFilterNode;
  private rain: GainNode;
  private wild: Nature;
  private pads: GainNode;
  private lid: BiquadFilterNode;
  private arp: GainNode;
  private dread: GainNode;
  private pulse: GainNode;
  private hall: GainNode;
  private attention = 0;
  private known = false;
  private chord: readonly number[] = DARK[0];

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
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

    this.wild = new Nature(this, this.roof, this.hall);

    // the drone: two saws that beat slowly against each other, almost all of it below hearing the notes
    const deep = this.filter('lowpass', 150, 1.1), tide = lfo(ctx, 0.031, 55), hum = this.gain(0.15);
    this.keep(tide.osc); this.keep(tide.out).connect(deep.frequency);
    deep.connect(hum).connect(ch.dry);
    hum.connect(this.gain(0.35)).connect(this.hall);
    for (const [m, cents, v] of [[E1, -4, 0.8], [E1, 5, 0.8], [E1 + 12, 3, 0.4], [E1 + 19, -5, 0.2]]) {
      const o = this.keep(ctx.createOscillator());
      o.type = 'sawtooth';
      o.frequency.value = mtof(m);
      o.detune.value = cents;
      o.connect(this.gain(v)).connect(deep);
      o.start();
    }

    this.pads = this.gain(1);
    this.lid = this.filter('lowpass', 1500, 0.5);
    this.pads.connect(this.lid);
    this.lid.connect(this.gain(0.5)).connect(ch.dry);
    this.lid.connect(this.gain(0.9)).connect(this.hall);

    // mostly echo, hardly any of the notes themselves
    const echo = tapeDelay(ctx, 0.93, 0.6, 1100), far = this.filter('lowpass', 1000, 0.5);
    this.keep(echo.input); this.keep(echo.delay); this.keep(echo.output);
    this.arp = this.gain(1);
    this.arp.connect(far);
    far.connect(this.gain(0.16)).connect(ch.dry);
    far.connect(this.gain(0.6)).connect(this.hall);
    far.connect(echo.input);
    echo.output.connect(this.gain(0.6)).connect(this.hall);

    // two notes a half-step apart, silent until it notices you
    this.dread = this.gain(0);
    const grind = this.filter('lowpass', 420, 1.5);
    grind.connect(this.dread);
    this.dread.connect(ch.dry);
    this.dread.connect(this.gain(0.6)).connect(this.hall);
    for (const [m, v] of [[E1 + 12, 0.5], [E1 + 13, 0.45], [E1 + 31, 0.16], [E1 + 30, 0.16]]) {
      const o = this.keep(ctx.createOscillator());
      o.type = 'sawtooth';
      o.frequency.value = mtof(m);
      o.connect(this.gain(v)).connect(grind);
      o.start();
    }
    this.pulse = this.gain(0);
    this.pulse.connect(ch.dry);
  }

  start(): void {
    this.engine.onNowPlaying(`${pick(A)} ${pick(B)}`.trim());
    this.breathe();
    this.later(rand(22, 34), () => this.surface());
    this.later(1, () => this.beat());
    this.drip();
    this.wild.wind(0.3, 0.6);
    // nothing that lives here is quite a cricket
    this.wild.crickets(0.034, 3, 1900);
    this.wild.crickets(0.015, 3, 3700);
    this.wild.frogs(0.05);
    this.wild.birds(0.026, ['coo'], 24);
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
      this.lid.frequency.setTargetAtTime((this.known ? 2400 : 1500) * (1 - v) + 260 * v, now, 1.2);
      this.arp.gain.setTargetAtTime(Math.max(0, 1 - v * 2.2), now, 0.8);
      this.dread.gain.setTargetAtTime(v > 0.1 ? 0.2 * v ** 1.5 : 0, now, 1.1);
      // the animals notice before you do
      this.wild.hush(Math.min(1, v * 3), 0.7);
      this.pulse.gain.setTargetAtTime(v > 0.12 ? v ** 1.3 : 0, now, 0.5);
    } else if (event === 'indoors') {
      this.roof.frequency.setTargetAtTime(v ? 420 : 7000, now, 0.4);
      this.hall.gain.setTargetAtTime(v > 1 ? 1.5 : 1, now, 0.6);
    } else if (event === 'woken' && !this.known) {
      this.known = true;
      this.voices();
    } else if (event === 'asleep') this.known = false;
  }

  /** The next chord comes up while the last one is still going down. */
  private breathe(): void {
    const t = this.ctx.currentTime + 0.05, set = this.known ? LIGHT : DARK;
    this.chord = pick(set.filter((c) => c !== this.chord));
    const top = this.chord.length - 1, dur = rand(19, 25);
    this.chord.forEach((n, i) => {
      if (i === top) {
        // one thin, high note, not every time
        if (Math.random() < 0.6) swell(this.ctx, this.hall, t + rand(4, 8), 13, E1 + n + 12, 0.026, { attack: 6, release: 6.5, from: 500, to: 1500, type: 'triangle', spread: 9, pan: rand(-0.6, 0.6) });
        return;
      }
      swell(this.ctx, this.pads, t + i * rand(0.4, 1.3), dur, E1 + n, i ? 0.082 : 0.12, { attack: rand(5, 7.5), release: 9, from: 130, to: (this.known ? 1100 : 620) * rand(0.8, 1.25), spread: 8, pan: i ? (i % 2 ? -1 : 1) * rand(0.2, 0.55) : 0 });
    });
    this.later(dur - rand(7.5, 9.5), () => this.breathe());
  }

  /** The far arpeggio: comes up out of the echo, circles the chord, and is gone. */
  private surface(): void {
    if (this.attention < 0.3) {
      const notes = this.chord.slice(1).map((n) => E1 + 12 + n), order = pick([[0, 1, 2, 3], [0, 2, 1, 3], [3, 2, 1, 0, 1, 2]]), step = rand(0.42, 0.5), n = Math.floor(rand(20, 32));
      const t = this.ctx.currentTime + 0.1;
      for (let i = 0; i < n; i++) {
        const loud = Math.sin(((i + 0.5) / n) * Math.PI) ** 1.5;
        swell(this.ctx, this.arp, t + i * step, step * 2.1, notes[order[i % order.length] % notes.length], 0.075 * loud, { attack: step * 0.45, release: step * 1.4, from: 260, to: 380 + 620 * loud, spread: 5, pan: Math.sin(i * 0.5) * 0.5 });
      }
    }
    this.later(rand(38, 70), () => this.surface());
  }

  /** A soft double thud, faster the nearer it is. */
  private beat(): void {
    const a = this.attention;
    if (a > 0.1) {
      const t = this.ctx.currentTime + 0.05;
      for (const [at, v] of [[0, 0.5], [0.24, 0.3]]) {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.frequency.setValueAtTime(62, t + at);
        o.frequency.exponentialRampToValueAtTime(38, t + at + 0.3);
        g.gain.setValueAtTime(0, t + at);
        g.gain.linearRampToValueAtTime(v, t + at + 0.03);
        g.gain.setTargetAtTime(0, t + at + 0.03, 0.12);
        o.connect(g).connect(this.pulse);
        o.start(t + at);
        o.stop(t + at + 0.9);
        o.onended = () => { o.disconnect(); g.disconnect(); };
      }
    }
    this.later(1.9 - a * 1.1, () => this.beat());
  }

  private voices(): void {
    if (!this.known) return;
    choir(this.ctx, this.hall, this.ctx.currentTime + 0.05, 11, this.chord.slice(1, 4).map((n) => E1 + 12 + n), 0.08);
    this.later(rand(10, 14), () => this.voices());
  }

  private drip(): void {
    drop(this.ctx, this.rain, this.ctx.currentTime + 0.05, rand(0.01, 0.03), rand(-0.8, 0.8));
    this.later(rand(3, 11), () => this.drip());
  }
}

export const hollow = (engine: AudioEngine, ch: Channel) => new HollowPiece(engine, ch);
