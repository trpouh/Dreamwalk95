import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { Sequencer } from '../sequencer';
import { VoiceLimiter, chorus, fmNote, lfo, loopSource, mtof, noiseBurst, padChord, tapeDelay } from '../synth';
import { chordTones, pick, rand, voice, type Quality } from '../theory';
import { arrayTitle } from '../titles';

/**
 * Salt Array: slow analogue synths over a wide, empty plain. A pulsing
 * sequence fades in and out under long pads, and now and then something
 * faint comes in over the radio. Indoors the whole piece closes down.
 */

const E = 52;
/** Four bars each. */
const CHORDS: readonly (readonly [number, Quality])[] = [
  [0, 'min9'], [8, 'maj7'], [3, 'add9'], [10, 'sus2'], [5, 'min9'], [0, 'min11'], [8, 'maj9'], [7, 'sus2'],
];
const BAR = 16, HOLD = 4 * BAR, LOOP = CHORDS.length * HOLD;
/** Chord-tone index per 16th; -1 rests. */
const PULSE = [0, -1, 2, 1, -1, 3, 2, -1, 0, 4, -1, 2, 3, -1, 1, 2];
/** Lead over the 32 bars: [bar, step, semitones above E, length in 16ths]. */
const TUNE: readonly (readonly [number, number, number, number])[] = [
  [2, 0, 7, 12], [2, 12, 10, 4], [3, 0, 14, 16], [6, 0, 12, 10], [6, 10, 10, 6], [7, 0, 7, 16],
  [10, 0, 15, 12], [10, 12, 14, 4], [11, 0, 10, 16], [14, 0, 12, 8], [14, 8, 17, 24],
  [18, 0, 19, 12], [18, 12, 17, 4], [19, 0, 15, 16], [22, 0, 14, 10], [22, 10, 10, 6], [23, 0, 12, 16],
  [26, 0, 15, 12], [26, 12, 19, 4], [27, 0, 22, 16], [30, 0, 21, 8], [30, 8, 19, 22],
];

class LongBaselinePiece extends PieceBase {
  readonly level = 1.15;
  private seq: Sequencer;
  private limiter: VoiceLimiter;
  private wild: Nature;
  /** Everything runs through this, so going indoors can muffle it. */
  private room: BiquadFilterNode;
  private send: GainNode;
  private pad: BiquadFilterNode;
  private pulse: GainNode;
  private lead: GainNode;
  private low: GainNode;
  private radio: BiquadFilterNode;
  private voicing: number[] | undefined;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const ctx = this.ctx, bpm = 84;
    this.limiter = new VoiceLimiter(ctx, 20);
    this.seq = new Sequencer(ctx, bpm, (s, t, d) => this.step(s, t, d));
    this.room = this.filter('lowpass', 18000, 0.4);
    this.room.connect(ch.dry);
    this.send = this.gain(1);
    this.send.connect(ch.wet);

    const wide = chorus(ctx, 0.22, 4);
    this.keep(wide.input); this.keep(wide.output);
    wide.lfos.forEach((o) => this.keep(o));
    this.pad = this.filter('lowpass', 850, 1.1);
    const sweep = lfo(ctx, 0.041, 480);
    this.keep(sweep.osc); this.keep(sweep.out).connect(this.pad.frequency);
    this.pad.connect(wide.input);
    wide.output.connect(this.gain(0.7)).connect(this.room);
    wide.output.connect(this.gain(0.45)).connect(this.send);

    const echo = tapeDelay(ctx, (60 / bpm) * 0.75, 0.52, 2400);
    this.keep(echo.input); this.keep(echo.delay); this.keep(echo.output);
    echo.output.connect(this.gain(0.42)).connect(this.room);
    this.pulse = this.gain(1);
    this.pulse.connect(this.room);
    this.pulse.connect(echo.input);
    this.lead = this.gain(1);
    this.lead.connect(this.gain(0.5)).connect(this.room);
    this.lead.connect(echo.input);
    this.lead.connect(this.gain(0.8)).connect(this.send);
    this.low = this.gain(1);
    this.low.connect(this.room);
    this.wild = new Nature(this, this.room, this.send);

    // radio: a narrow band with a bed of hiss that drifts across it
    this.radio = this.filter('bandpass', 1500, 2.2);
    this.radio.connect(this.gain(0.7)).connect(this.room);
    this.radio.connect(this.gain(0.5)).connect(this.send);
    const hiss = this.gain(0.012);
    this.keep(loopSource(ctx, engine.white)).connect(hiss).connect(this.radio);
    const drift = lfo(ctx, 0.07, 600);
    this.keep(drift.osc); this.keep(drift.out).connect(this.radio.frequency);
  }

  start(): void {
    this.engine.onNowPlaying(arrayTitle());
    this.seq.start();
    this.wild.wind(0.26, 0.12);
    this.later(rand(7, 12), () => this.listen());
  }
  protected onStop(): void { this.seq.stop(); }

  trigger(event: string, data?: Record<string, number>): void {
    if (event === 'indoors') this.room.frequency.setTargetAtTime(data?.on ? 750 : 18000, this.ctx.currentTime, 0.35);
    if (event === 'tune') this.signal(1.8);
  }

  private listen(): void {
    this.signal(1);
    this.later(rand(14, 32), () => this.listen());
  }

  /** Something faint on the radio: telegraphy, a pulsar, or a whistler. */
  private signal(level: number): void {
    const { ctx } = this, t = ctx.currentTime + 0.05;
    const tone = (at: number, dur: number, f0: number, f1: number, v: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(f0, at);
      o.frequency.exponentialRampToValueAtTime(f1, at + dur);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(v * level, at + 0.006);
      g.gain.setValueAtTime(v * level, at + dur - 0.006);
      g.gain.linearRampToValueAtTime(0, at + dur);
      o.connect(g).connect(this.radio);
      o.start(at);
      o.stop(at + dur + 0.02);
      o.onended = () => { o.disconnect(); g.disconnect(); };
    };
    const kind = Math.floor(Math.random() * 3);
    if (kind === 0) {
      const f = mtof(pick([83, 86, 88]));
      let at = t;
      for (let i = 0; i < 18; i++) {
        const d = Math.random() < 0.4 ? 0.21 : 0.07;
        tone(at, d, f, f, 0.06);
        at += d + (Math.random() < 0.25 ? 0.24 : 0.07);
      }
    } else if (kind === 1) {
      for (let i = 0; i < 14; i++) noiseBurst(ctx, this.radio, this.engine.white, t + i * 0.357, 0.06, 0.22 * level * (0.6 + 0.4 * Math.sin(i * 0.7)), 'bandpass', 1500, 1200, 3);
    } else {
      for (let i = 0; i < 3; i++) tone(t + i * rand(0.9, 1.3), rand(1, 1.8), rand(2400, 3400), rand(500, 800), 0.035);
    }
  }

  private step(step: number, t: number, sd: number): void {
    const { ctx } = this;
    const pos = step % LOOP, round = Math.floor(step / LOOP);
    const bar = Math.floor(pos / BAR), s = pos % BAR;
    const [root, q] = CHORDS[Math.floor(pos / HOLD)];
    if (pos === 0 && round > 0) this.engine.onNowPlaying(arrayTitle());

    if (pos % HOLD === 0) {
      this.voicing = voice(E + root, q, 62, this.voicing);
      padChord(ctx, this.pad, t, HOLD * sd - 0.5, this.voicing.map(mtof), 0.16, { attack: 3, release: 4, spread: 7, types: ['sawtooth', 'sawtooth'], mix: 0.8 });
    }
    let bass = E - 12 + root;
    while (bass > 43) bass -= 12;
    if (s === 0 && bar % 2 === 0) fmNote(ctx, this.low, t, mtof(bass), 0.34, { ratio: 1, index: 0.8, sustainIndex: 0.12, decay: 5.5 });
    if (s === 10 && bar % 4 === 3) fmNote(ctx, this.low, t, mtof(bass + 7), 0.16, { ratio: 1, index: 0.6, sustainIndex: 0.1, decay: 2 });

    // the pulse swells over 16 bars and rests for the first eight of the piece
    const long = (round * 32 + bar) / 16;
    const swell = round === 0 && bar < 8 ? 0 : 0.5 - 0.5 * Math.cos(long * Math.PI * 2);
    const n = PULSE[s];
    if (n >= 0 && swell > 0.05) {
      const tones = chordTones(E + root, q, 52, 76);
      fmNote(ctx, this.pulse, t, mtof(tones[n % tones.length]), 0.085 * swell * (s % 4 === 0 ? 1.3 : 1), { ratio: 2, index: 0.8 + swell * 1.4, sustainIndex: 0.05, decay: 0.42, limiter: this.limiter });
    }
    if (round % 2 === 1 || bar >= 16) {
      for (const [b, p, semi, len] of TUNE) {
        if (b === bar && p === s) padChord(ctx, this.lead, t, len * sd * 0.9, [mtof(E + 12 + semi)], 0.075, { attack: 0.18, release: 0.7, spread: 5, types: ['triangle', 'sine'], mix: 0.6 });
      }
    }
  }
}

export const longBaseline = (engine: AudioEngine, ch: Channel) => new LongBaselinePiece(engine, ch);
