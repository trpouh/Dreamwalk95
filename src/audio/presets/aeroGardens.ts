import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { Sequencer } from '../sequencer';
import { flute, hat, kick, snare } from '../instruments';
import { VoiceLimiter, chorus, fmNote, mtof, noiseBurst, padChord, reverbIR, tapeDelay } from '../synth';
import { chordTones, pick, quantize, rand, voice, type Quality } from '../theory';
import { aeroTitle } from '../titles';

/**
 * Aero Gardens: atmospheric jungle at 168 bpm. Two bars of drumming are
 * rendered once into a sample, then cut up and re-ordered the way jungle
 * producers chop a break, over a round sub, wide pads, glassy keys and a
 * flute tune in D major. Birds sing in the quiet parts.
 */

const BPM = 168;
const D = 50;

/* ---------------- the break ---------------- */

/** Two bars, 32 steps: [step, velocity]. Snares lean ahead of the beat in bar two. */
const KICKS = [[0, 1], [3, 0.72], [10, 0.92], [16, 1], [18, 0.75], [26, 0.9], [27, 0.6]] as const;
const SNARES = [[4, 1], [12, 1], [20, 1], [29, 0.95]] as const;
const GHOSTS = [[7, 0.3], [9, 0.24], [15, 0.34], [22, 0.22], [23, 0.32], [25, 0.26], [31, 0.3]] as const;

/** Plays the kit once, through drive and a small room, into a loopable buffer. */
async function renderBreak(sampleRate: number, noise: AudioBuffer): Promise<AudioBuffer> {
  const sd = 60 / BPM / 4;
  const ctx = new OfflineAudioContext(1, Math.ceil(sd * 32 * sampleRate), sampleRate);
  const kit = ctx.createGain(), drive = ctx.createWaveShaper(), room = ctx.createConvolver(), send = ctx.createGain();
  drive.curve = new Float32Array(513).map((_, i) => Math.tanh((i / 256 - 1) * 2.1));
  room.buffer = reverbIR(ctx, 0.35, 3, 0.8);
  send.gain.value = 0.22;
  const squeeze = ctx.createDynamicsCompressor();
  squeeze.threshold.value = -20; squeeze.ratio.value = 5; squeeze.attack.value = 0.004; squeeze.release.value = 0.07;
  kit.connect(drive);
  kit.connect(send).connect(room).connect(drive);
  drive.connect(squeeze).connect(ctx.destination);
  // the off 16ths sit a little late: that is the shuffle
  const at = (s: number) => s * sd + (s % 2 ? sd * 0.14 : 0);
  for (const [s, v] of KICKS) kick(ctx, kit, at(s), v * 0.85, 62, 0.17);
  for (const [s, v] of SNARES) {
    snare(ctx, kit, noise, at(s), v * 0.72, 232, 0.16);
    snare(ctx, kit, noise, at(s), v * 0.25, 330, 0.07);
  }
  for (const [s, v] of GHOSTS) snare(ctx, kit, noise, at(s), v * 0.7, 250, 0.06);
  for (let s = 0; s < 32; s++) {
    if (s % 2 === 0) hat(ctx, kit, noise, at(s), s % 4 ? 0.42 : 0.3, s % 16 === 14 ? 0.17 : 0.06);
    else if (s % 8 === 3 || s % 8 === 5) hat(ctx, kit, noise, at(s), 0.17, 0.03);
  }
  return ctx.startRendering();
}

/** One cut: [start step, slice of the break, length in steps, speed (default 1), backwards?]. */
type Cut = readonly [number, number, number, number?, boolean?];
const STRAIGHT: readonly Cut[] = [[0, 0, 16]];
const ANSWER: readonly Cut[] = [[0, 16, 16]];
const CHOPS: readonly (readonly Cut[])[] = [
  [[0, 0, 6], [6, 4, 2], [8, 0, 2], [10, 10, 6]],
  [[0, 0, 4], [4, 4, 3], [7, 4, 3], [10, 4, 2], [12, 12, 4]],
  [[0, 16, 7], [7, 20, 3], [10, 26, 2], [12, 12, 2], [14, 9, 2]],
  [[0, 0, 3], [3, 0, 3], [6, 7, 2], [8, 26, 2], [10, 12, 6]],
];
const FILLS: readonly (readonly Cut[])[] = [
  // a snare roll that climbs
  [[0, 16, 8], [8, 4, 2], [10, 4, 2], [12, 4, 1], [13, 4, 1, 1.12], [14, 4, 0.5, 1.26], [14.5, 4, 0.5, 1.26], [15, 4, 0.5, 1.41], [15.5, 4, 0.5, 1.5]],
  // stutter, then the tape runs backwards into the next bar
  [[0, 0, 4], [4, 4, 1], [5, 4, 1], [6, 4, 2], [8, 10, 2], [10, 12, 6, 1, true]],
  // sinking
  [[0, 0, 6], [6, 4, 2], [8, 4, 2, 0.84], [10, 0, 2, 0.84], [12, 4, 2, 0.7], [14, 4, 2, 0.6]],
];

/* ---------------- harmony and tune ---------------- */

/** Two bars per chord, semitones above D. */
const FLOAT: readonly { root: number; q: Quality }[] = [{ root: 5, q: 'maj9' }, { root: 4, q: 'min7' }, { root: -3, q: 'min9' }, { root: 0, q: 'maj9' }];
const LIFT: readonly { root: number; q: Quality }[] = [{ root: -4, q: 'maj9' }, { root: -2, q: 'add9' }, { root: 0, q: 'maj9' }, { root: 0, q: 'add9' }];

/** [step in 8 bars, MIDI note, length in steps] */
const TUNE_FLOAT = [
  [0, 78, 6], [6, 81, 6], [12, 83, 8], [20, 81, 4], [24, 78, 8], [32, 76, 6], [38, 78, 4], [42, 73, 16],
  [64, 74, 6], [70, 76, 4], [74, 78, 6], [80, 81, 6], [86, 78, 10], [96, 76, 6], [102, 74, 4], [106, 69, 18],
] as const;
const TUNE_LIFT = [
  [0, 74, 6], [6, 77, 6], [12, 81, 12], [24, 79, 8], [32, 79, 6], [38, 76, 6], [44, 74, 6], [50, 76, 12],
  [64, 78, 12], [76, 81, 8], [84, 85, 12], [96, 81, 8], [104, 78, 6], [110, 76, 16],
] as const;

/** Sub bass over each two-bar chord: [step, semitones above the root, length]. */
const BASS_A = [[0, 0, 7], [8, 0, 2], [11, 7, 4], [16, 0, 9], [26, 0, 2], [29, -5, 3]] as const;
const BASS_B = [[0, 0, 13], [14, 12, 2], [16, 0, 6], [22, 7, 3], [26, 0, 5]] as const;

/* ---------------- form: 8-bar sections ---------------- */

interface Section { drums: 'off' | 'far' | 'on'; bass: 0 | 1 | 2; tune: boolean; keys: number; lift?: boolean }
const FORM: readonly Section[] = [
  { drums: 'off', bass: 0, tune: false, keys: 0.5 },
  { drums: 'far', bass: 0, tune: false, keys: 0.8 },
  { drums: 'on', bass: 1, tune: false, keys: 0.7 },
  { drums: 'on', bass: 1, tune: true, keys: 0.45 },
  { drums: 'on', bass: 2, tune: false, keys: 0.9, lift: true },
  { drums: 'on', bass: 2, tune: true, keys: 0.5, lift: true },
  { drums: 'off', bass: 0, tune: true, keys: 0.6 },
  { drums: 'far', bass: 2, tune: false, keys: 0.8, lift: true },
  { drums: 'on', bass: 1, tune: true, keys: 0.7 },
  { drums: 'on', bass: 2, tune: true, keys: 0.8, lift: true },
  { drums: 'on', bass: 1, tune: false, keys: 0.4 },
];
const STEPS = 128;

class AeroPiece extends PieceBase {
  readonly level = 0.8;
  private seq: Sequencer;
  private break: AudioBuffer | null = null;
  private reversed: AudioBuffer | null = null;
  private kit: GainNode;
  private kitTone: BiquadFilterNode;
  private bass: GainNode;
  private pad: GainNode;
  private padTone: BiquadFilterNode;
  private keys: GainNode;
  private lead: GainNode;
  private air: GainNode;
  private limiter: VoiceLimiter;
  private wild: Nature;
  private bells: VoiceLimiter;
  private section = 0;
  private chord: { root: number; q: Quality } = FLOAT[0];
  private voicing: number[] | undefined;
  private walk = 78;
  /** Ducks pads and keys under the snare and kick, so the break punches through. */
  private duck: GainNode;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const ctx = this.ctx;
    this.limiter = new VoiceLimiter(ctx, 14);
    this.bells = new VoiceLimiter(ctx, 6);
    this.seq = new Sequencer(ctx, BPM, (s, t, d) => this.step(s, t, d));

    this.kit = this.gain(0.95);
    this.kitTone = this.filter('lowpass', 500, 0.8);
    this.kit.connect(this.kitTone).connect(ch.dry);
    this.kitTone.connect(this.filter('highpass', 500)).connect(this.gain(0.09)).connect(ch.wet);

    this.bass = this.gain(0.5);
    this.bass.connect(ch.dry);

    this.duck = this.gain(1);
    this.duck.connect(ch.dry);
    const space = this.gain(0.5);
    this.duck.connect(space).connect(ch.wet);

    this.pad = this.gain(0.075);
    this.padTone = this.filter('lowpass', 1100, 0.6);
    const wide = chorus(ctx, 0.27, 4);
    wide.lfos.forEach((o) => this.keep(o));
    this.keep(wide.input); this.keep(wide.output);
    this.pad.connect(this.padTone).connect(this.filter('highpass', 230)).connect(wide.input);
    wide.output.connect(this.duck);

    this.keys = this.gain(0.5);
    const echo = tapeDelay(ctx, (60 / BPM / 4) * 6, 0.46, 3600);
    this.keep(echo.input); this.keep(echo.output); this.keep(echo.delay);
    this.keys.connect(this.duck);
    this.keys.connect(this.gain(0.45)).connect(echo.input);
    const side = this.panner(0.35);
    echo.output.connect(side).connect(this.duck);

    this.lead = this.gain(0.75);
    this.lead.connect(ch.dry);
    this.lead.connect(this.gain(0.7)).connect(ch.wet);
    this.lead.connect(this.gain(0.3)).connect(echo.input);

    this.air = this.gain(1);
    this.air.connect(this.gain(0.5)).connect(ch.dry);
    this.air.connect(this.gain(0.8)).connect(ch.wet);
    this.wild = new Nature(this, ch.dry, ch.wet);
  }

  start(): void {
    this.engine.onNowPlaying(aeroTitle());
    void renderBreak(this.ctx.sampleRate, this.engine.white).then((b) => {
      if (this.stopped) return;
      this.break = b;
      this.reversed = this.ctx.createBuffer(1, b.length, b.sampleRate);
      this.reversed.copyToChannel(b.getChannelData(0).slice().reverse(), 0);
      this.seq.start();
    });
    this.later(1.5, () => this.bird());
    this.wild.wind(0.6, 1.1);
    this.wild.waves(0.09);
    this.wild.birds(0.06, ['whistle', 'trill', 'warble'], 7);
    this.wild.bees(0.04);
  }
  protected onStop(): void { this.seq.stop(); }

  private step(step: number, t: number, sd: number): void {
    const { ctx } = this, pos = step % STEPS, s = step % 16, bar = Math.floor(pos / 16);
    if (step > 0 && pos === 0) {
      this.section = (this.section + 1) % FORM.length;
      if (this.section === 0) this.engine.onNowPlaying(aeroTitle());
    }
    const now = FORM[this.section], next = FORM[(this.section + 1) % FORM.length];
    const noise = this.engine.white;

    if (pos === 0) {
      const tone = this.kitTone.frequency;
      tone.cancelScheduledValues(t);
      if (now.drums === 'on') tone.setValueAtTime(18000, t);
      else {
        // heard from the next room, then the door slowly opens
        tone.setValueAtTime(320, t);
        tone.exponentialRampToValueAtTime(2600, t + sd * STEPS * 0.97);
      }
      this.padTone.frequency.setTargetAtTime(now.drums === 'on' ? 1500 : 1000, t, 1);
      if (now.drums === 'on') {
        noiseBurst(ctx, this.air, noise, t, 2.6, 0.1, 'highpass', 7000, 3500, 0.5);
        if (FORM[(this.section + FORM.length - 1) % FORM.length].drums !== 'on') kick(ctx, this.bass, t, 0.7, 36, 1.4);
      }
    }
    // a rush of air into every drop
    if (pos === STEPS - 32 && now.drums !== 'on' && next.drums === 'on') noiseBurst(ctx, this.air, noise, t, sd * 34, 0.16, 'bandpass', 350, 7500, 1.2);

    /* harmony */
    if (pos % 32 === 0) {
      this.chord = (now.lift ? LIFT : FLOAT)[pos / 32];
      this.voicing = voice(D + 12 + this.chord.root, this.chord.q, 64, this.voicing);
      padChord(ctx, this.pad, t, sd * 30, this.voicing.map(mtof), now.drums === 'on' ? 0.8 : 1, { attack: 0.35, release: 0.9, spread: 9, types: ['sawtooth', 'triangle'], mix: 0.8 });
    }

    /* keys: syncopated stabs, and a wandering line of glass between them */
    const two = pos % 32;
    if (now.drums === 'on' && (two === 0 || two === 6 || two === 19)) {
      for (const n of this.voicing!) fmNote(ctx, this.keys, t, mtof(n + 12), two === 0 ? 0.07 : 0.05, { ratio: 1, index: 1.6, decay: 0.7, limiter: this.limiter });
    }
    if ((s % 2 === 0 || s % 8 === 3) && Math.random() < now.keys * (s % 4 === 2 ? 0.75 : 0.5)) {
      const tones = chordTones(D + this.chord.root, this.chord.q, 69, 93);
      this.walk = quantize(Math.max(71, Math.min(91, this.walk + pick([-5, -3, -2, 2, 3, 5, 7]))), tones);
      fmNote(ctx, this.keys, t + rand(0, 0.006), mtof(this.walk), rand(0.06, 0.12), { ratio: 3.5, index: 1.1, sustainIndex: 0.1, decay: 1.3, limiter: this.bells });
    }

    /* tune */
    if (now.tune) {
      for (const [p, midi, len] of now.lift ? TUNE_LIFT : TUNE_FLOAT) {
        if (p !== pos) continue;
        flute(ctx, this.lead, noise, t, len * sd * 0.92, midi, 0.13);
        fmNote(ctx, this.lead, t, mtof(midi), 0.05, { ratio: 2, index: 1.4, decay: 0.9 });
      }
    }

    /* bass */
    if (now.bass) {
      for (const [p, semi, len] of now.bass === 1 ? BASS_A : BASS_B) {
        if (p === two) this.sub(t, len * sd, D - 12 + (this.chord.root > 2 ? this.chord.root - 12 : this.chord.root) + semi);
      }
    }

    /* drums */
    if (s === 0 && now.drums !== 'off') {
      const last = bar === 7;
      const cuts = now.drums === 'far' ? (bar % 2 ? ANSWER : STRAIGHT)
        : last ? pick(FILLS)
        : bar % 4 === 0 ? STRAIGHT : bar % 4 === 1 ? ANSWER : pick(CHOPS);
      for (const c of cuts) this.cut(t, sd, c);
    }
    if (now.drums === 'on' && (s === 4 || s === 12 || s === 0)) {
      const g = this.duck.gain;
      g.setTargetAtTime(0.62, t, 0.006);
      g.setTargetAtTime(1, t + 0.06, 0.09);
    }
  }

  /** Plays one slice of the break. */
  private cut(bar: number, sd: number, [at, slice, len, rate = 1, backwards = false]: Cut): void {
    const { ctx } = this, buf = backwards ? this.reversed! : this.break!;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    const t = bar + at * sd, dur = len * sd;
    src.buffer = buf;
    src.playbackRate.value = rate;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 0.0015);
    g.gain.setValueAtTime(1, t + dur - 0.004);
    g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(g).connect(this.kit);
    src.start(t, backwards ? buf.duration - (slice + len) * sd : slice * sd);
    src.stop(t + dur + 0.01);
    src.onended = () => { src.disconnect(); g.disconnect(); };
  }

  /** Round sub with a filtered saw on top, so small speakers can hear it move. */
  private sub(t: number, dur: number, midi: number): void {
    const { ctx } = this, f = mtof(midi), g = ctx.createGain(), nodes: AudioNode[] = [g];
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.012);
    g.gain.setValueAtTime(0.5, t + dur * 0.75);
    g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(this.bass);
    const lp = ctx.createBiquadFilter(), mid = ctx.createGain();
    lp.type = 'lowpass';
    lp.Q.value = 3;
    lp.frequency.setValueAtTime(620, t);
    lp.frequency.exponentialRampToValueAtTime(210, t + Math.min(0.35, dur));
    mid.gain.value = 0.2;
    lp.connect(mid).connect(g);
    nodes.push(lp, mid);
    let first: OscillatorNode | null = null;
    for (const [type, detune, to] of [['sine', 0, g], ['sawtooth', -8, lp], ['sawtooth', 8, lp]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.detune.value = detune;
      o.frequency.setValueAtTime(f * 1.12, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      o.connect(to);
      o.start(t);
      o.stop(t + dur + 0.02);
      nodes.push(o);
      first ??= o;
    }
    first!.onended = () => nodes.forEach((n) => n.disconnect());
  }

  /** A few quick whistled notes from somewhere in the trees. */
  private bird(): void {
    const { ctx } = this, loud = FORM[this.section].drums === 'on' ? 0.012 : 0.03;
    const p = ctx.createStereoPanner(), base = rand(2300, 3900), n = 2 + Math.floor(rand(0, 5)), up = Math.random() < 0.5;
    p.pan.value = rand(-0.9, 0.9);
    p.connect(this.air);
    let t = ctx.currentTime + 0.05;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), len = rand(0.05, 0.13), f = base * rand(0.92, 1.12);
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * (up ? 1.3 : 0.76), t + len);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(loud, t + len * 0.3);
      g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(g).connect(p);
      o.start(t);
      o.stop(t + len + 0.01);
      const last = i === n - 1;
      o.onended = () => { o.disconnect(); g.disconnect(); if (last) p.disconnect(); };
      t += len + rand(0.02, 0.1);
    }
    this.later(rand(1.2, 5), () => this.bird());
  }

  /** Popped bubbles ring a note of the chord: small ones high, big ones low. */
  trigger(event: string, data?: Record<string, number>): void {
    if (event !== 'bubble') return;
    const tones = chordTones(D + this.chord.root, this.chord.q, 74, 98);
    const midi = quantize(98 - (data?.radius ?? 0.3) * 32, tones);
    fmNote(this.ctx, this.lead, this.ctx.currentTime, mtof(midi), 0.16, { ratio: 3.5, index: 1.4, decay: 1.8 });
  }
}

export const aeroGardens = (engine: AudioEngine, ch: Channel) => new AeroPiece(engine, ch);
