import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { fmNote, loopSource, mtof, noiseBurst, swell } from '../synth';
import { pick, rand } from '../theory';
import { STEPS, weave } from '../weave';

/**
 * Night Ferry. The engine is the ground everything stands on: a low drone with
 * two shafts slightly out of step. Over it the hum of the machines, a television
 * talking to itself, people coughing in their sleep, and two electric pianos that
 * interleave: each plays only in the gaps of the other. One of them belongs to the
 * passengers. As they go it drops out and the gaps stay open, until only the ship
 * is playing. When they come back, so does the other half of the tune.
 */
const TITLES = ['04:07', 'Night Crossing', 'Forty-Five Minutes', 'Row Nine', 'Cafeteria Opens at Six', 'Half-Way Out', 'Something Hot', 'The Other Island'];
const CHORDS: readonly (readonly number[])[] = [[41, 57, 60, 64, 67], [38, 57, 60, 65, 69], [46, 58, 62, 65, 69], [43, 58, 62, 65, 67], [41, 55, 60, 64, 69], [36, 55, 58, 64, 67]];

/** Seconds from one piano's note to the other's. */
const STEP = 0.42;

class FerryPiece extends PieceBase {
  readonly level = 1;
  private engineTone: BiquadFilterNode;
  private engineGain: GainNode;
  private outdoors: GainNode;
  private tv: GainNode;
  private film: GainNode;
  private hiss: GainNode;
  private vend: GainNode;
  private tubes: GainNode;
  private keys: GainNode;
  private hands: StereoPannerNode[];
  private when = 0;
  private nature: Nature;
  private few = 0;
  private at = 0;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const send = (v: number, wet: number) => { const g = this.gain(v); g.connect(ch.dry); g.connect(this.gain(wet)).connect(ch.wet); return g; };
    this.engineGain = send(0.5, 0.12);
    this.engineTone = this.filter('lowpass', 260, 0.6);
    this.engineTone.connect(this.engineGain);
    // two shafts, a little out of step: the floor swells and settles
    for (const [f, v, type] of [[27.5, 0.34, 'triangle'], [27.93, 0.30, 'triangle'], [55.0, 0.17, 'sawtooth'], [55.7, 0.13, 'sawtooth'], [82.6, 0.06, 'sawtooth'], [110.4, 0.035, 'square']] as const) this.tone(f, v, type, this.engineTone);
    // the diesel's own beat
    const thud = this.gain(0.5), rumble = this.filter('lowpass', 95, 1.1), src = this.keep(loopSource(this.ctx, engine.brown)), beat = this.keep(this.ctx.createOscillator()), depth = this.gain(0.3);
    beat.frequency.value = 6.9; beat.connect(depth).connect(thud.gain); beat.start();
    src.connect(rumble).connect(thud).connect(this.engineTone);

    this.outdoors = send(0, 0.05);
    const water = this.filter('lowpass', 900, 0.4), wash = this.keep(loopSource(this.ctx, engine.white)), slow = this.keep(this.ctx.createOscillator()), swing = this.gain(350);
    slow.frequency.value = 0.13; slow.connect(swing).connect(water.frequency); slow.start();
    wash.connect(water).connect(this.gain(0.075)).connect(this.outdoors);

    this.vend = send(0, 0.10);
    for (const [f, v] of [[100, 0.10], [200, 0.07], [300, 0.025], [401, 0.018], [700, 0.006]] as const) this.tone(f, v, 'sine', this.vend);
    this.tubes = send(0.4, 0.2);
    const ring = this.filter('bandpass', 2400, 3); this.tone(100, 0.012, 'sawtooth', ring); ring.connect(this.tubes);

    this.tv = send(0, 0.35);
    const box = this.filter('bandpass', 1150, 0.8);
    box.connect(this.tv);
    this.film = this.gain(1); this.film.connect(box);
    this.hiss = this.gain(0); this.hiss.connect(box);
    this.keep(loopSource(this.ctx, engine.white)).connect(this.gain(0.12)).connect(this.hiss);

    this.keys = send(0.8, 0.9);
    this.hands = [-0.5, 0.5].map((p) => { const h = this.panner(p); h.connect(this.keys); return h; });
    this.nature = new Nature(this, this.outdoors, this.outdoors);
  }
  private tone(f: number, v: number, type: OscillatorType, to: AudioNode): void {
    const o = this.keep(this.ctx.createOscillator());
    o.type = type;
    o.frequency.value = f;
    o.connect(this.gain(v)).connect(to);
    o.start();
  }
  start(): void {
    this.engine.onNowPlaying(pick(TITLES));
    this.nature.wind(0.5, 0.05);
    this.later(3, () => this.play());
    this.later(1, () => this.talk());
    this.later(rand(20, 40), () => this.creak());
    this.later(rand(6, 12), () => this.stir());
  }
  trigger(event: string, d: Record<string, number> = {}): void {
    if (event !== 'ferry') return;
    const t = this.ctx.currentTime, to = (p: AudioParam, v: number, s = 0.35) => p.setTargetAtTime(v, t, s);
    this.few = d.few;
    const on = 1 - d.dark;
    to(this.outdoors.gain, d.out);
    to(this.engineTone.frequency, 260 - 120 * d.out);
    to(this.engineGain.gain, (0.5 - 0.12 * d.out) * (0.12 + 0.88 * on), d.dark ? 0.08 : 0.6);
    to(this.tubes.gain, 0.4 * (1 - d.out) * on, 0.1);
    to(this.vend.gain, d.vend * (1 - d.out * 0.8), d.vend < 0.01 ? 0.03 : 0.3);
    to(this.tv.gain, d.tv * (1 - d.out * 0.9));
    to(this.film.gain, d.channel === 0 ? 1 : 0, 0.1);
    to(this.hiss.gain, d.channel === 2 ? 1 : 0, 0.02);
  }
  /** Two pianos in each other's gaps, left and right. The right one goes with the passengers. */
  private play(): void {
    const { ctx } = this, thin = this.few, t = Math.max(this.when, ctx.currentTime + 0.1);
    if (thin < 1) {
      const turn = this.at++, c = CHORDS[turn % CHORDS.length], dur = STEPS * STEP;
      swell(ctx, this.keys, t, dur + 3, c[0], 0.05 * (1 - thin * 0.6), { attack: 4, release: 6, from: 120, to: 420 });
      for (const n of weave(c.slice(1), turn, thin)) fmNote(ctx, this.hands[n.part], t + n.step * STEP + rand(0, 0.012), mtof(n.note), (n.part ? 0.026 : 0.038) * n.vel, { ratio: 1, index: n.part ? 0.8 : 1.3, sustainIndex: 0.1, decay: n.part ? 2.2 : 3.2 });
      if (this.at % 7 === 0) this.engine.onNowPlaying(pick(TITLES));
      // the next chord follows on the same grid; with people missing it hesitates
      this.when = t + dur + Math.round(thin * 24) * STEP;
      this.later(this.when - ctx.currentTime - 0.4, () => this.play());
    } else {
      // one note, very low, that might be the ship
      swell(ctx, this.keys, t, 16, 29, 0.05, { attack: 7, release: 8, from: 70, to: 190 });
      this.later(rand(26, 44), () => this.play());
    }
  }
  /** Speech without words, from a small loudspeaker. */
  private talk(): void {
    const { ctx } = this, low = Math.random() < 0.5, base = low ? rand(95, 120) : rand(170, 215), t0 = ctx.currentTime + 0.05, n = 3 + Math.floor(rand(0, 9));
    const o = ctx.createOscillator(), f1 = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; f1.type = 'bandpass'; f1.Q.value = 4; g.gain.value = 0;
    let t = t0;
    for (let i = 0; i < n; i++) {
      const len = rand(0.10, 0.24);
      o.frequency.setTargetAtTime(base * rand(0.88, 1.18) * (1 - (0.18 * i) / n), t, 0.04);
      f1.frequency.setTargetAtTime(pick([420, 560, 700, 850, 1100, 1500]), t, 0.03);
      g.gain.setTargetAtTime(rand(0.12, 0.3), t, 0.02); g.gain.setTargetAtTime(0, t + len * 0.7, 0.03);
      t += len + (Math.random() < 0.15 ? 0.2 : 0);
    }
    o.connect(f1).connect(g).connect(this.film);
    o.start(t0); o.stop(t + 0.3);
    o.onended = () => { o.disconnect(); f1.disconnect(); g.disconnect(); };
    this.later(t - t0 + rand(0.4, 3.2), () => this.talk());
  }
  /** Somebody coughs, or turns a page. */
  private stir(): void {
    const { ctx } = this, t = ctx.currentTime + 0.05, white = this.engine.white;
    if (Math.random() > this.few * 0.9 && this.few < 1) {
      const out = ctx.createStereoPanner(), far = rand(0.35, 1);
      out.pan.value = rand(-0.8, 0.8);
      out.connect(this.tubes); // not heard out on deck
      if (Math.random() < 0.5) for (let i = 0, n = 1 + Math.floor(rand(1, 3)); i < n; i++) { const at = t + i * rand(0.28, 0.4), f = rand(520, 820); noiseBurst(ctx, out, white, at, 0.16, 0.5 * far, 'bandpass', f, f * 0.6, 2.2); noiseBurst(ctx, out, white, at, 0.10, 0.35 * far, 'lowpass', 300, 110, 1); }
      else for (const [q, l] of [[0, 0.16], [0.16, 0.3]]) noiseBurst(ctx, out, white, t + q, l, 0.16 * far, 'bandpass', rand(2600, 3600), rand(4200, 5600), 0.9);
      window.setTimeout(() => out.disconnect(), 3000);
    }
    this.later(rand(7, 16), () => this.stir());
  }
  /** Steel under load. */
  private creak(): void {
    const { ctx } = this, t = ctx.currentTime + 0.05, f = rand(150, 260);
    for (let i = 0; i < 3; i++) fmNote(ctx, this.ch.wet, t + i * rand(0.12, 0.3), f * (1 + i * 0.06), 0.018, { ratio: 1.41, index: 2.2, sustainIndex: 0.4, decay: rand(0.4, 1) });
    this.later(rand(18, 50), () => this.creak());
  }
}
export const ferry = (engine: AudioEngine, ch: Channel) => new FerryPiece(engine, ch);
