import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { fmNote, loopSource, mtof, noiseBurst, swell } from '../synth';
import { pick, rand } from '../theory';
import { STEPS, weave, type Part, type Woven } from '../weave';

/**
 * Night Ferry, a ghost story. The engine is the ground everything stands on.
 * Over it one line, woven from four broken instruments and the sounds of the
 * ship (see weave.ts): piano, steel, second piano, a knock, music box, a cough.
 * Everything is short enough to leave room for the next. As the passengers go,
 * their piano and their coughs leave gaps, and a breath, a scrape, a string and
 * a heart take places in the line. When somebody vanishes the line stops and
 * something breathes in. Once the ship may land, the instruments play in tune.
 */
const TITLES = ['04:07', 'Nobody Lands', 'Row Nine', 'Count Them', 'The Tenth Life Jacket', 'In the Glass', 'The Same Crossing', 'He Is Not Your Friend'];
/** Bass, then four notes that rub against each other. */
const DREAD: readonly (readonly number[])[] = [[29, 53, 56, 59, 60], [28, 52, 55, 58, 59], [29, 53, 54, 60, 63], [27, 51, 57, 58, 62], [26, 50, 53, 56, 61], [28, 52, 53, 58, 64]];
const LAND: readonly (readonly number[])[] = [[29, 53, 57, 60, 64], [34, 53, 58, 62, 65], [36, 52, 55, 60, 67], [26, 53, 57, 62, 65]];
/** Seconds from one sound to the next. */
const STEP = 0.34;
/** How many steps the line stops for a gasp. */
const GASP = 8;
/** How far out of tune each instrument is, in cents, and where it stands. */
const SOUR: Partial<Record<Part, number>> = { second: -38, box: 24, pluck: -14 };
const PAN: Partial<Record<Part, number>> = { low: -0.55, second: 0.5, box: 0.2, pluck: -0.25, heart: 0 };

class FerryPiece extends PieceBase {
  readonly level = 1;
  private engineTone: BiquadFilterNode;
  private engineGain: GainNode;
  private outdoors: GainNode;
  private tv: GainNode;
  private hiss: GainNode;
  private vend: GainNode;
  private tubes: GainNode;
  private keys: GainNode;
  private when = 0;
  private step = 0;
  private turn = 0;
  private line: Woven[] = [];
  /** How loud something is about to breathe in; 0 = nothing. */
  private gasping = 0;
  private landing = false;
  /** Where the next thing to find lies: -1 left .. 1 right, and how near. */
  private side = 0;
  private close = 0;
  private nature: Nature;
  private few = 0;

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
    this.hiss = this.gain(0); this.hiss.connect(box);
    this.keep(loopSource(this.ctx, engine.white)).connect(this.gain(0.12)).connect(this.hiss);

    this.keys = send(1.4, 0.9);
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
  }
  trigger(event: string, d: Record<string, number> = {}): void {
    // the clock has just gone back
    if (event === 'ferry-again') this.gasping = 0.16;
    if (event !== 'ferry') return;
    const t = this.ctx.currentTime, to = (p: AudioParam, v: number, s = 0.35) => p.setTargetAtTime(v, t, s);
    if (d.few > this.few + 0.01 && !d.done) this.gasping = Math.max(this.gasping, 0.06 + 0.05 * d.few);
    this.few = d.few; this.landing = !!d.done; this.side = d.side; this.close = d.close;
    const on = 1 - d.dark;
    to(this.outdoors.gain, d.out);
    to(this.engineTone.frequency, 260 - 120 * d.out);
    to(this.engineGain.gain, (0.5 - 0.12 * d.out) * (0.12 + 0.88 * on), d.dark ? 0.08 : 0.6);
    to(this.tubes.gain, 0.4 * (1 - d.out) * on, 0.1);
    to(this.vend.gain, d.vend * (1 - d.out * 0.8), d.vend < 0.01 ? 0.03 : 0.3);
    to(this.tv.gain, d.tv * (1 - d.out * 0.9));
    to(this.hiss.gain, d.channel === 2 ? 1 : 0, 0.02);
  }
  /** Looks a little ahead and plays step by step, so that the line can stop at any moment. */
  private play(): void {
    const { ctx } = this;
    if (this.when < ctx.currentTime) this.when = ctx.currentTime + 0.1;
    while (this.when < ctx.currentTime + 0.7) {
      if (this.gasping) { this.gasp(this.when, this.gasping); this.gasping = 0; this.when += GASP * STEP; continue; }
      if (this.step === 0) {
        const set = this.landing ? LAND : DREAD;
        this.line = weave(set[this.turn % set.length], this.turn, this.landing ? 0 : this.few, this.landing);
        if (++this.turn % 7 === 0) this.engine.onNowPlaying(pick(TITLES));
      }
      const n = this.line.find((q) => q.step === this.step);
      if (n) this.sound(n, this.when);
      this.step = (this.step + 1) % STEPS;
      this.when += STEP;
    }
    this.later(0.2, () => this.play());
  }
  /** One step: one sound, over before its own next turn. */
  private sound({ part, note, vel, step }: Woven, t: number): void {
    const { ctx } = this, white = this.engine.white, sour = this.landing ? 0 : (SOUR[part] ?? 0) + rand(-4, 4), f = mtof(note + sour / 100), ring = this.landing ? 2 : 1;
    const out = ctx.createStereoPanner();
    // the knocking comes from the nearest thing you have not looked at; the rest changes sides
    out.pan.value = part === 'knock' ? 0.85 * this.side : PAN[part] ?? (step % 4 === 1 ? -0.7 : 0.7);
    out.connect(part === 'cough' ? this.tubes : this.keys); // nobody coughs out on deck
    if (part === 'low') { fmNote(ctx, out, t, f, 0.055 * vel, { ratio: 1, index: 1.6, sustainIndex: 0.1, decay: 1.1 * ring }); if (!this.landing) fmNote(ctx, out, t, f * 1.006, 0.018 * vel, { ratio: 2.76, index: 1.8, sustainIndex: 0.1, decay: 0.4 }); }
    else if (part === 'second') fmNote(ctx, out, t, f, 0.040 * vel, { ratio: 1, index: 1.0, sustainIndex: 0.1, decay: 0.9 * ring });
    else if (part === 'box') fmNote(ctx, out, t, f, 0.016 * vel, { ratio: 3.5, index: 0.7, sustainIndex: 0.1, decay: 0.8 * ring });
    else if (part === 'pluck') fmNote(ctx, out, t, f, 0.065 * vel, { ratio: 0.5, index: 2.6, sustainIndex: 0.3, decay: 0.8 * ring });
    else if (part === 'steel') fmNote(ctx, out, t, rand(150, 260), 0.045 * vel, { ratio: 1.41, index: 2.2, sustainIndex: 0.4, decay: 0.5 });
    else if (part === 'knock') { fmNote(ctx, out, t, rand(170, 200), 0.10 * (0.4 + 0.6 * this.close), { ratio: 1.6, index: 1.2, decay: 0.16 }); noiseBurst(ctx, out, white, t, 0.06, 0.16 * (0.4 + 0.6 * this.close), 'bandpass', 900, 400, 1.5); }
    else if (part === 'click') for (const q of [0, 0.07]) noiseBurst(ctx, out, white, t + q, 0.025, 0.12, 'bandpass', 2600 - q * 9000, 1500, 3);
    else if (part === 'cough') { const q = rand(520, 820); noiseBurst(ctx, out, white, t, 0.16, 0.55, 'bandpass', q, q * 0.6, 2.2); noiseBurst(ctx, out, white, t, 0.10, 0.35, 'lowpass', 300, 110, 1); }
    else if (part === 'heart') this.thump(out, t, 0.15);
    else if (part === 'breath') this.inhale(out, t, 0.32, 0.10);
    else if (part === 'string') swell(ctx, out, t, 0.3, note, 0.030, { attack: 0.03, release: 0.12, from: 1200, to: 3800, spread: 18 });
    else this.scrape(out, t);
    window.setTimeout(() => out.disconnect(), (t - ctx.currentTime + 4) * 1000);
  }
  private thump(out: AudioNode, t: number, v: number): void {
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(78, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setTargetAtTime(0, t + 0.03, 0.06);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.5); o.onended = () => { o.disconnect(); g.disconnect(); };
  }
  /** Metal drawn over metal, sliding down a little, or up. */
  private scrape(out: AudioNode, t: number): void {
    const { ctx } = this, o = ctx.createOscillator(), m = ctx.createOscillator(), d = ctx.createGain(), g = ctx.createGain(), f = rand(420, 900), len = 0.34;
    o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * rand(0.8, 1.2), t + len); m.frequency.value = f * 1.414; d.gain.value = f * 1.9;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + len * 0.7); g.gain.linearRampToValueAtTime(0, t + len);
    m.connect(d).connect(o.frequency); o.connect(g).connect(out); o.start(t); m.start(t); o.stop(t + len + 0.1); m.stop(t + len + 0.1); o.onended = () => [o, m, d, g].forEach((n) => n.disconnect());
  }
  /** Air drawn in, louder and higher, then cut off. */
  private inhale(out: AudioNode, t: number, len: number, level: number): void {
    const { ctx } = this, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.engine.white; s.loop = true; b.type = 'bandpass'; b.Q.value = 2.5; b.frequency.setValueAtTime(240, t); b.frequency.exponentialRampToValueAtTime(1900, t + len);
    g.gain.setValueAtTime(0.0005, t); g.gain.exponentialRampToValueAtTime(level, t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.03);
    s.connect(b).connect(g).connect(out); s.start(t); s.stop(t + len + 0.1); s.onended = () => [s, b, g].forEach((n) => n.disconnect());
  }
  /** The line stops; something breathes in, and after it one beat of the heart. */
  private gasp(t: number, level: number): void {
    this.inhale(this.keys, t, 5 * STEP, level);
    this.thump(this.keys, t + 6 * STEP, 0.3);
  }
}
export const ferry = (engine: AudioEngine, ch: Channel) => new FerryPiece(engine, ch);
