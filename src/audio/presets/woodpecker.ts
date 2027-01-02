import type { AudioEngine, Channel } from '../engine';
import { fmNote, loopSource, mtof, swell } from '../synth';
import { pick, rand } from '../theory';
import { PieceBase } from './common';

/**
 * The Woodpecker: a slow breath under a kilometre of steel. Waves of low sound
 * come and go like sleep; wind plays the wires, each of them one thin note; now and
 * then a girder gives a long groan. A warm, sad chord hides in it. Every recording
 * you bring home uncovers one more of its voices. No beat, nothing struck.
 */
const TITLES = ['Over the Horizon', 'Ten Times a Second', 'Duga, Sleeping', 'The Wire Remembers', 'Shortwave Lullaby', 'Kilometre of Rust', 'Nobody on the Band', 'Fog, 7 to 19 MHz'];
/** Low note, then the four voices in the order they are uncovered. */
const CHORDS: readonly (readonly number[])[] = [[34, 53, 58, 61, 72], [30, 53, 58, 61, 68], [37, 53, 56, 60, 68], [32, 51, 56, 60, 72]];
const HOME: readonly (readonly number[])[] = [[37, 53, 56, 61, 72], [30, 53, 58, 61, 70], [34, 53, 56, 61, 68], [32, 51, 56, 60, 75]];

class WoodpeckerPiece extends PieceBase {
  readonly level = 1.25;
  private music: GainNode;
  private hum: GainNode;
  private wires: GainNode;
  private voices = 0;
  private at = 0;
  private phase = 0;
  private end = 0;
  private titled = 0;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    this.music = this.gain(1); this.music.connect(this.gain(0.55)).connect(ch.dry); this.music.connect(this.gain(0.9)).connect(ch.wet);
    // the plain itself: air with nothing in it
    const air = this.filter('lowpass', 210, 0.4), slow = this.keep(ctx.createOscillator()), sway = this.keep(ctx.createOscillator()), bed = this.gain(0.17);
    this.keep(loopSource(ctx, engine.brown)).connect(air).connect(bed).connect(ch.dry); slow.frequency.value = 0.031; slow.connect(this.gain(90)).connect(air.frequency); sway.frequency.value = 0.047; sway.connect(this.gain(0.06)).connect(bed.gain); slow.start(); sway.start();
    // wind in the wires: noise through very narrow doors
    this.wires = this.gain(1); this.wires.connect(this.gain(0.35)).connect(ch.dry); this.wires.connect(this.gain(0.8)).connect(ch.wet);
    const wind = this.keep(loopSource(ctx, engine.white));
    [65, 72, 77, 80, 84].forEach((m, i) => { const q = this.filter('bandpass', mtof(m), 75), g = this.gain(0.06), l = this.keep(ctx.createOscillator()), p = this.panner(-0.8 + i * 0.4); l.frequency.value = 0.037 + i * 0.017; l.connect(this.gain(0.055)).connect(g.gain); l.connect(this.gain(9)).connect(q.detune); wind.connect(q).connect(g).connect(p).connect(this.wires); l.start(); });
    // the lamps
    this.hum = this.gain(0); this.hum.connect(ch.dry);
    for (const [f, v] of [[50, 1], [100.1, 0.6], [200.3, 0.14], [300.2, 0.05]] as const) { const o = this.keep(ctx.createOscillator()); o.frequency.value = f; o.connect(this.gain(v)).connect(this.hum); o.start(); }
  }
  start(): void {
    this.engine.onNowPlaying(pick(TITLES));
    this.hum.gain.setTargetAtTime(0.014, this.ctx.currentTime, 3);
    this.later(0.5, () => this.next());
    this.later(9, () => this.groan());
  }
  /** got: recordings; phase: 0 quiet, 1 warning, 2 knocking; near: to the lamps; end: 0, 1 sending, 2 dark, 3 answered. */
  trigger(event: string, d: Record<string, number> = {}): void {
    if (event !== 'wire') return;
    const t = this.ctx.currentTime;
    this.voices = d.got; this.phase = d.phase;
    this.hum.gain.setTargetAtTime(d.end === 2 || d.end === 3 ? 0 : d.phase ? 0.004 : 0.007 + 0.014 * d.near, t, 0.3);
    this.music.gain.setTargetAtTime(d.end === 1 ? 0.5 : d.end === 2 ? 0 : d.phase === 2 ? 0.35 : 1, t, d.end === 2 ? 1.2 : 1.5);
    this.wires.gain.setTargetAtTime(d.end === 2 ? 0.25 : d.phase === 2 ? 0.3 : 1, t, 1.5);
    if (d.end === 3 && this.end !== 3) { this.at = 0; this.engine.onNowPlaying('Received, Over the Horizon'); }
    this.end = d.end;
  }
  private next(): void {
    const { ctx } = this, t = ctx.currentTime + 0.05;
    if (this.end === 2) { this.later(0.5, () => this.next()); return; }
    const home = this.end === 3, set = home ? HOME : CHORDS, c = set[this.at++ % set.length], dur = rand(13, 17), n = home ? 4 : this.voices;
    // the breath: in, and out again
    swell(ctx, this.music, t, dur + 5, c[0], 0.19, { attack: 6, release: 8, from: 60, to: home ? 360 : 210, spread: 6 });
    swell(ctx, this.music, t + 1.5, dur + 2, c[0] + 7, 0.055, { attack: 6, release: 7, from: 80, to: 260, spread: 9, pan: 0.3 });
    // even before the first recording a shade of the chord is there
    swell(ctx, this.music, t + 2.5, dur, c[1], 0.022 + (n > 0 ? 0.028 : 0), { attack: 5.5, release: 6, from: 160, to: n > 0 ? 900 : 380, pan: -0.35 });
    for (let i = 1; i < n; i++) swell(ctx, this.music, t + 2.5 + i * 1.3, dur - i, c[1 + i], 0.040 - i * 0.004, { attack: 5, release: 6, from: 200, to: 1050 + (home ? 500 : 0), type: i === 3 ? 'triangle' : 'sawtooth', pan: [0, 0.4, -0.15, 0.6][i] });
    if (this.at % 6 === 0 && !home && this.titled++ < 99) this.engine.onNowPlaying(pick(TITLES));
    this.later(dur, () => this.next());
  }
  /** Steel, cooling: a long low note that bends and does not decide. */
  private groan(): void {
    const { ctx } = this;
    if (this.phase < 2 && this.end !== 2) {
      const t = ctx.currentTime + 0.03, f = mtof(pick([34, 37, 41, 44])) * rand(0.985, 1.015), l = rand(3.5, 7), g = ctx.createGain(), p = ctx.createStereoPanner(), b = ctx.createBiquadFilter(), car = ctx.createOscillator(), mod = ctx.createOscillator(), deep = ctx.createGain(), bend = rand(0.9, 1.07);
      for (const o of [car, mod]) { const k = o === car ? 1 : 1.472; o.frequency.setValueAtTime(f * k, t); o.frequency.linearRampToValueAtTime(f * k * bend, t + l * 0.6); o.frequency.linearRampToValueAtTime(f * k * (bend + 1) * 0.5, t + l); o.start(t); o.stop(t + l + 0.1); }
      deep.gain.setValueAtTime(0, t); deep.gain.linearRampToValueAtTime(f * rand(1.2, 2.6), t + l * 0.45); deep.gain.linearRampToValueAtTime(0, t + l);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(rand(0.03, 0.065), t + l * 0.4); g.gain.linearRampToValueAtTime(0, t + l); b.type = 'lowpass'; b.frequency.value = 620; p.pan.value = rand(-0.9, 0.9);
      mod.connect(deep).connect(car.frequency); car.connect(b).connect(g).connect(p); p.connect(this.ch.wet);
      car.onended = () => [car, mod, deep, b, g, p].forEach((n) => n.disconnect());
      if (Math.random() < 0.4) fmNote(ctx, this.ch.wet, t + l * 0.7, f * 3.1, 0.018, { ratio: 2.76, index: 1.4, decay: 4 });
    }
    this.later(rand(9, 21), () => this.groan());
  }
}
export const woodpecker = (engine: AudioEngine, ch: Channel) => new WoodpeckerPiece(engine, ch);
