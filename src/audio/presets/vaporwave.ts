import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Sequencer } from '../sequencer';
import { chordTones, voice, vary, pick, rand, randInt, type Chord, type Quality } from '../theory';
import { mtof, fmNote, padChord, chorus, tapeDelay, lfo, loopSource, VoiceLimiter } from '../synth';
import { vaporTitle } from '../titles';

/**
 * 90s ambient vaporwave generator.
 *
 * Signal flow
 *   pads (saw+square, detuned) ─► low-pass (slow LFO sweep) ─► chorus ─┐
 *   FM e-piano arps ─────────────────────┬─────────────────────────────┤
 *                                        └─► dotted-8th tape delay ────┤
 *                                                     "tape" tone filter ─► dry + reverb send
 *   sub-bass sine (one reused oscillator) ─► dry only
 *   vinyl crackle/hiss loop ─► dry only
 *   one shared "wobble" LFO pair (cents) is connected to every oscillator's
 *   detune: the gentle wow & flutter of a worn cassette.
 *
 * Composition
 *   A 16th-note Sequencer drives everything. Chords come from hand-written
 *   progressions (in semitones above the current key) and last 2–4 bars;
 *   each chord may be swapped for a close colour (maj7 ↔ maj9 ↔ add9 ...).
 *   When a progression ends another is picked. Every 24–40 bars the piece
 *   "turns the tape over": new key, slightly different tempo, new title.
 *   The e-piano plays a sparse random-walk arpeggio over the chord tones.
 */

const C = (root: number, q: Quality): Chord => ({ root, q });

/** Progressions in semitones above the tonic. */
export const VAPOR_PROGRESSIONS: Chord[][] = [
  [C(0, 'maj7'), C(9, 'min9'), C(5, 'maj7'), C(7, 'sus2')],      // I  vi  IV  V
  [C(2, 'min9'), C(7, 'dom9'), C(0, 'maj9'), C(9, 'min7')],      // ii V  I  vi
  [C(5, 'maj7'), C(4, 'min7'), C(2, 'min9'), C(0, 'add9')],      // IV iii ii I
  [C(0, 'maj9'), C(5, 'maj7'), C(10, 'add9'), C(5, 'maj7')],     // I IV bVII IV
  [C(9, 'min9'), C(5, 'maj7'), C(0, 'add9'), C(7, 'sus2')],      // vi IV I V
  [C(0, 'maj7'), C(8, 'maj7'), C(5, 'min9'), C(7, 'sus2')],      // I bVI iv V (dreamy borrowed)
];

export interface VaporOptions {
  bpm: [number, number];
  progressions: Chord[][];
  /** Candidate tonics (MIDI). */
  keys: number[];
  barsPerChord: [number, number];
  /** Chance of an arp note on each 8th note. */
  arpDensity: number;
  /** Bars before a new "track" (key/tempo/title). null = never (looping menu music). */
  trackBars: [number, number] | null;
  padLevel: number;
  epLevel: number;
  crackle: number;
  title?: string;
}

export const CLOUD_KEYS_OPTIONS: VaporOptions = {
  bpm: [62, 72],
  progressions: VAPOR_PROGRESSIONS,
  keys: [50, 51, 53, 55, 56, 57],
  barsPerChord: [2, 4],
  arpDensity: 0.32,
  trackBars: [24, 40],
  padLevel: 0.17,
  epLevel: 0.16,
  crackle: 0.1,
};

/** Afterlife Resort: slow, warm and a little seasick. */
export const AFTERLIFE_OPTIONS: VaporOptions = {
  bpm: [54, 62],
  progressions: [
    [C(0, 'maj9'), C(8, 'maj7'), C(5, 'min9'), C(0, 'add9')],
    [C(5, 'maj9'), C(5, 'min9'), C(0, 'maj7'), C(9, 'min9')],
    [C(0, 'maj7'), C(3, 'maj7'), C(8, 'maj7'), C(7, 'sus2')],
  ],
  keys: [49, 51, 54, 56],
  barsPerChord: [2, 3],
  arpDensity: 0.26,
  trackBars: [24, 36],
  padLevel: 0.19,
  epLevel: 0.15,
  crackle: 0.08,
};

/** Lost Water Sanctuary: minor, sparse, mostly pads. */
export const LOST_WATER_OPTIONS: VaporOptions = {
  bpm: [48, 56],
  progressions: [
    [C(0, 'min9'), C(8, 'maj7'), C(3, 'maj9'), C(10, 'sus2')],
    [C(0, 'min11'), C(5, 'min9'), C(8, 'maj9'), C(0, 'minAdd9')],
    [C(8, 'maj7'), C(10, 'add9'), C(0, 'min9'), C(0, 'min7')],
  ],
  keys: [45, 47, 50, 52],
  barsPerChord: [3, 4],
  arpDensity: 0.15,
  trackBars: [24, 36],
  padLevel: 0.2,
  epLevel: 0.15,
  crackle: 0.04,
};

/** Menu: one fixed progression, sparse; reads as a short ambient loop. */
export const MENU_OPTIONS: VaporOptions = {
  bpm: [64, 64],
  progressions: [[C(0, 'maj9'), C(4, 'min7'), C(9, 'min9'), C(5, 'maj7')]],
  keys: [53],
  barsPerChord: [2, 2],
  arpDensity: 0.22,
  trackBars: null,
  padLevel: 0.15,
  epLevel: 0.13,
  crackle: 0.14,
  title: 'ＭＡＩＮ　ＭＥＮＵ.wav — 待機中',
};

export class VaporPiece extends PieceBase {
  private seq: Sequencer;
  private key: number;
  private prog: Chord[];
  private progIdx = 0;
  private chord: Chord;
  private voicing: number[] | undefined;
  private barsLeft = 0;
  private trackBar = 0;
  private trackLen = 0;
  private arpIdx = 4;
  private arpDir = 1;

  private wobble: GainNode;
  private padIn: BiquadFilterNode;
  private epIn: GainNode;
  private delay: ReturnType<typeof tapeDelay>;
  private subOsc: OscillatorNode;
  private subGain: GainNode;
  private keyIn: GainNode;
  private limiter: VoiceLimiter;

  constructor(engine: AudioEngine, ch: Channel, private o: VaporOptions) {
    super(engine, ch);
    const ctx = this.ctx;
    this.key = pick(o.keys);
    this.prog = pick(o.progressions);
    this.chord = this.prog[0];
    this.limiter = new VoiceLimiter(ctx, 8);
    const bpm = rand(o.bpm[0], o.bpm[1]);
    this.seq = new Sequencer(ctx, bpm, (s, t, d) => this.step(s, t, d));

    // "tape": muffled top end, then out to dry + reverb send
    const tone = this.filter('lowpass', 6500, 0.5);
    const shelf = this.filter('highshelf', 3500, 0.7, -5);
    tone.connect(shelf);
    shelf.connect(ch.dry);
    shelf.connect(this.gain(0.75)).connect(ch.wet);

    // wow (0.5 Hz) + slow drift (0.07 Hz), in cents
    this.wobble = this.gain(1);
    for (const [r, d] of [[0.53, 5], [0.07, 9]]) {
      const l = lfo(ctx, r, d);
      this.keep(l.osc); this.keep(l.out);
      l.out.connect(this.wobble);
    }

    // pads: low-pass with slow LFO sweep, then chorus
    this.padIn = this.filter('lowpass', 1100, 2.2);
    const sweep = lfo(ctx, 0.045, 550);
    this.keep(sweep.osc); this.keep(sweep.out);
    sweep.out.connect(this.padIn.frequency);
    const ch1 = chorus(ctx);
    ch1.lfos.forEach((n) => this.keep(n));
    this.keep(ch1.input); this.keep(ch1.output);
    this.padIn.connect(ch1.input);
    ch1.output.connect(tone);

    // e-piano + tempo-synced dotted-8th delay
    this.epIn = this.gain(1);
    this.epIn.connect(tone);
    this.delay = tapeDelay(ctx, (60 / bpm) * 0.75, 0.38, 2200);
    this.keep(this.delay.input); this.keep(this.delay.delay); this.keep(this.delay.output);
    this.epIn.connect(this.delay.input);
    this.delay.output.connect(this.gain(0.45)).connect(tone);

    // sub-bass: one oscillator for the whole piece, retuned per chord
    this.subOsc = this.keep(ctx.createOscillator());
    this.subGain = this.gain(0);
    const subLp = this.filter('lowpass', 160);
    this.subOsc.connect(this.subGain).connect(subLp).connect(ch.dry);
    this.subOsc.start();

    // vinyl crackle + hiss (not reverbed)
    const vin = this.keep(loopSource(ctx, engine.vinyl));
    vin.connect(this.filter('highpass', 700)).connect(this.gain(o.crackle)).connect(ch.dry);

    // key-press notes are SFX: sfx bus + sfx reverb send + the musical delay
    this.keyIn = this.gain(1);
    this.keyIn.connect(engine.sfxBus);
    this.keyIn.connect(this.gain(0.8)).connect(engine.sfxWet);
    this.keyIn.connect(this.gain(0.5)).connect(this.delay.input);
  }

  start(): void {
    this.newTrack(true);
    this.seq.start();
  }

  protected onStop(): void { this.seq.stop(); }

  private newTrack(first: boolean): void {
    const o = this.o;
    if (!first) {
      this.key = pick(o.keys.filter((k) => k !== this.key).concat(o.keys.length === 1 ? o.keys : []));
      this.prog = pick(o.progressions);
      this.progIdx = 0;
      this.seq.bpm = rand(o.bpm[0], o.bpm[1]);
      this.delay.delay.delayTime.setTargetAtTime((60 / this.seq.bpm) * 0.75, this.ctx.currentTime, 1);
    }
    this.trackBar = 0;
    this.trackLen = o.trackBars ? randInt(o.trackBars[0], o.trackBars[1]) : Infinity;
    this.engine.onNowPlaying(o.title ?? vaporTitle());
  }

  private nextChord(t: number, barDur: number): void {
    if (this.progIdx >= this.prog.length) {
      this.progIdx = 0;
      if (this.trackBar >= this.trackLen) this.newTrack(false);
      else if (this.o.progressions.length > 1) {
        // a new progression, different from the last one
        const others = this.o.progressions.filter((p) => p !== this.prog);
        this.prog = pick(others);
      }
    }
    this.chord = vary(this.prog[this.progIdx++], 0.25);
    const bars = randInt(this.o.barsPerChord[0], this.o.barsPerChord[1]);
    this.barsLeft = bars;
    const root = this.key + this.chord.root;
    this.voicing = voice(root, this.chord.q, 60, this.voicing);
    padChord(this.ctx, this.padIn, t, bars * barDur, this.voicing.map(mtof), this.o.padLevel, {
      attack: 2.0, release: 3.2, spread: 9, wobble: this.wobble,
    });
    // sub: dip, glide to the new root (folded into MIDI 31..42), swell back
    let sub = root;
    while (sub > 42) sub -= 12;
    while (sub < 31) sub += 12;
    this.subOsc.frequency.setTargetAtTime(mtof(sub), t, 0.06);
    this.subGain.gain.setTargetAtTime(0.03, Math.max(this.ctx.currentTime, t - 0.25), 0.08);
    this.subGain.gain.setTargetAtTime(0.32, t + 0.1, 0.6);
    // occasionally a soft glassy bell on the chord's top note
    if (Math.random() < 0.35) {
      const top = this.voicing[this.voicing.length - 1] + 12;
      fmNote(this.ctx, this.epIn, t + 0.02, mtof(top), this.o.epLevel * 0.5, {
        ratio: 3.5, index: 1.6, decay: 4, wobble: this.wobble, limiter: this.limiter,
      });
    }
  }

  /** One 16th note. */
  private step(step: number, t: number, sd: number): void {
    const s = step % 16;
    if (s === 0) {
      if (this.barsLeft <= 0) this.nextChord(t, sd * 16);
      this.barsLeft--;
      this.trackBar++;
    }
    if (s % 2 !== 0) return;
    // denser on the downbeat and beat 3, sparse elsewhere
    const p = this.o.arpDensity * (s === 0 ? 1.6 : s === 8 ? 1.3 : 1);
    if (Math.random() > p) return;
    const tones = chordTones(this.key + this.chord.root, this.chord.q, 62, 86);
    // random walk over chord tones that bounces off the range ends
    if (Math.random() < 0.2) this.arpDir *= -1;
    this.arpIdx += this.arpDir * (Math.random() < 0.8 ? 1 : 2);
    if (this.arpIdx >= tones.length) { this.arpIdx = tones.length - 2; this.arpDir = -1; }
    if (this.arpIdx < 0) { this.arpIdx = 1; this.arpDir = 1; }
    const swing = s % 4 === 2 ? sd * 0.18 : 0;
    const vel = this.o.epLevel * rand(0.55, 1);
    fmNote(this.ctx, this.epIn, t + swing, mtof(tones[this.arpIdx]), vel, {
      ratio: 1, index: 2.2, sustainIndex: 0.25, decay: 2.6, wobble: this.wobble, limiter: this.limiter,
    });
  }

  /**
   * 'key' event from Cloud Keys: a note quantized to the current chord.
   * `index` picks a chord tone (so each keycap has a stable "slot"),
   * `pan` and `dist` (metres) place it in space.
   */
  trigger(event: string, data: Record<string, number> = {}): void {
    if (event !== 'key' || this.stopped) return;
    const { index = 0, pan = 0, dist = 0, far = 0 } = data;
    const tones = chordTones(this.key + this.chord.root, this.chord.q, 67, 91);
    const note = tones[Math.abs(Math.floor(index)) % tones.length];
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.keyIn);
    const vel = 0.26 / (1 + dist / 40);
    const t = this.ctx.currentTime + 0.01;
    // the giant hand's distant presses ring like glass; the player's like an e-piano
    fmNote(this.ctx, p, t, mtof(note), vel, far
      ? { ratio: 3.5, index: 2.5, decay: 4.5, wobble: this.wobble, limiter: this.limiter }
      : { ratio: 1, index: 3, sustainIndex: 0.3, decay: 3, wobble: this.wobble, limiter: this.limiter });
    window.setTimeout(() => p.disconnect(), 5000);
  }
}

export const vaporwave = (opts: VaporOptions) => (engine: AudioEngine, ch: Channel) => new VaporPiece(engine, ch, opts);
