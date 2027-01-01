import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { fmNote, loopSource, mtof, noiseBurst, swell } from '../synth';
import { pick, rand } from '../theory';
import { LINES, speak } from '../voice';
import { STEPS, interleave, weave } from '../weave';
import { caption } from '../../ui/caption';

/**
 * Night Ferry, a ghost story. The engine is the ground everything stands on.
 * Over it four broken instruments interleave: two pianos out of tune with each
 * other, a music box and a plucked string, each only in the gaps of the others.
 * The second piano belongs to the passengers. As they go its gaps stay open,
 * high strings creep in, and a heart begins to beat. Now and then two voices
 * speak through each other, word by word, in the same gaps; they come from the
 * nearest thing on board you have not looked at yet. Once the ship may land,
 * the same hands play in tune.
 */
const TITLES = ['04:07', 'Nobody Lands', 'Row Nine', 'Count Them', 'The Tenth Life Jacket', 'In the Glass', 'The Same Crossing', 'He Is Not Your Friend'];
/** Bass, then four notes that rub against each other. */
const DREAD: readonly (readonly number[])[] = [[29, 53, 56, 59, 60], [28, 52, 55, 58, 59], [29, 53, 54, 60, 63], [27, 51, 57, 58, 62], [26, 50, 53, 56, 61], [28, 52, 53, 58, 64]];
const LAND: readonly (readonly number[])[] = [[29, 53, 57, 60, 64], [34, 53, 58, 62, 65], [36, 52, 55, 60, 67], [26, 53, 57, 62, 65]];
/** Seconds from one hand to the next. */
const STEP = 0.34;
/** How far out of tune each hand is, in cents. */
const SOUR = [0, -38, 24, -14] as const;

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
  private hands: StereoPannerNode[];
  private when = 0;
  /** The chord they last spoke in; no voices before `hush`. */
  private spoke = -9;
  private hush = 0;
  private glass = false;
  private landing = false;
  /** Where the next thing to find lies: -1 left .. 1 right, and how near. */
  private side = 0;
  private close = 0;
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
    this.hiss = this.gain(0); this.hiss.connect(box);
    this.keep(loopSource(this.ctx, engine.white)).connect(this.gain(0.12)).connect(this.hiss);

    this.keys = send(0.8, 0.9);
    this.hands = [-0.55, 0.5, 0.15, -0.2].map((p) => { const h = this.panner(p); h.connect(this.keys); return h; });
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
    this.later(rand(20, 40), () => this.creak());
    this.later(rand(6, 12), () => this.stir());
  }
  trigger(event: string, d: Record<string, number> = {}): void {
    // you are reading something, or the clock has just gone back
    if (event === 'ferry-read') this.hush = this.ctx.currentTime + 7;
    if (event === 'ferry-again') { this.hush = this.ctx.currentTime + 6; this.gasp(0.14); this.thump(this.ctx.currentTime + 2.5, 0.8); }
    if (event !== 'ferry') return;
    const t = this.ctx.currentTime, to = (p: AudioParam, v: number, s = 0.35) => p.setTargetAtTime(v, t, s);
    if (d.few > this.few + 0.01 && !d.done) this.gasp(0.05 + 0.05 * d.few);
    this.few = d.few; this.glass = !!d.glass; this.landing = !!d.done; this.side = d.side; this.close = d.close;
    const on = 1 - d.dark;
    to(this.outdoors.gain, d.out);
    to(this.engineTone.frequency, 260 - 120 * d.out);
    to(this.engineGain.gain, (0.5 - 0.12 * d.out) * (0.12 + 0.88 * on), d.dark ? 0.08 : 0.6);
    to(this.tubes.gain, 0.4 * (1 - d.out) * on, 0.1);
    to(this.vend.gain, d.vend * (1 - d.out * 0.8), d.vend < 0.01 ? 0.03 : 0.3);
    to(this.tv.gain, d.tv * (1 - d.out * 0.9));
    to(this.hiss.gain, d.channel === 2 ? 1 : 0, 0.02);
  }
  /** One chord: four hands, sometimes two voices, and whatever is creeping up behind them. */
  private play(): void {
    const { ctx } = this, gone = this.few, land = this.landing, t = Math.max(this.when, ctx.currentTime + 0.1), turn = this.at++, set = land ? LAND : DREAD, c = set[turn % set.length], dur = STEPS * STEP;
    // somebody speaks every third or fourth chord, more often when you are alone
    const talk = !land && turn > 1 && turn - this.spoke >= (gone > 0.6 ? 2 : 3) && ctx.currentTime > this.hush && Math.random() < 0.75;
    for (const n of weave(c.slice(1), turn, land ? 0 : gone, talk)) {
      const sour = land ? 0 : SOUR[n.part] + 9 * Math.sin(t * 0.21 + n.part * 2) + rand(-4, 4), f = mtof(n.note + sour / 100), at = t + n.step * STEP + rand(0, 0.014), to = this.hands[n.part];
      if (n.part === 0) { fmNote(ctx, to, at, f, 0.040 * n.vel, { ratio: 1, index: 1.5, sustainIndex: 0.1, decay: 2.8 }); if (!land) fmNote(ctx, to, at, f * 1.006, 0.014 * n.vel, { ratio: 2.76, index: 1.8, sustainIndex: 0.1, decay: 0.5 }); }
      else if (n.part === 1) fmNote(ctx, to, at, f, 0.028 * n.vel, { ratio: 1, index: 1.0, sustainIndex: 0.1, decay: 2.2 });
      else if (n.part === 2) fmNote(ctx, to, at, f, 0.011 * n.vel, { ratio: 3.5, index: 0.7, sustainIndex: 0.1, decay: 1.5 });
      else fmNote(ctx, to, at, f, 0.050 * n.vel, { ratio: 0.5, index: 2.6, sustainIndex: 0.3, decay: 1.1 });
    }
    swell(ctx, this.keys, t, dur + 2, c[0], 0.055, { attack: 4, release: 6, from: 90, to: land ? 460 : 260 });
    if (!land && gone > 0.2) {
      // strings a half-tone apart, higher the emptier the ship is
      const top = c[3] + 12 + Math.round(gone * 7), v = 0.0045 + 0.0085 * gone;
      for (const [k, n] of [0, 1, 6].entries()) swell(ctx, this.keys, t + k * 1.7, dur - 2, top + n, v, { attack: 6.5, release: 1.2, from: 900, to: 3400, spread: 16 });
    }
    if (!land && (gone > 0.7 || this.glass)) for (let b = 0; b < STEPS; b += 8) { this.thump(t + b * STEP, 0.34); this.thump(t + (b + 1) * STEP, 0.2); }
    if (!land && turn % 4 === 3 && gone > 0.1) this.bowed(t + rand(2, 6));
    if (talk) { this.spoke = turn; this.voices(t); }
    if (this.at % 7 === 0) this.engine.onNowPlaying(pick(TITLES));
    this.when = t + dur;
    this.later(this.when - ctx.currentTime - 0.5, () => this.play());
  }
  /** Two sentences through each other, from where you should go next. */
  private voices(t: number): void {
    const { ctx } = this, l = pick(LINES.filter((q) => !!q.glass === this.glass || Math.random() < 0.25)), words = interleave(l.a, l.b);
    const at = [-1, 1].map((s) => { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, this.side * 0.7 + s * 0.3)); p.connect(this.ch.wet); const d = ctx.createGain(); d.gain.value = 0.35 + 0.65 * this.close; p.connect(d).connect(this.ch.dry); return [p, d] as const; });
    for (const w of words) speak(ctx, at[w.voice][0], this.engine.white, t + w.step * STEP, w.word, w.voice ? { pitch: 74, buzz: 0.34, level: 0.62, slow: 1.25 } : { pitch: 150, buzz: 0.05, level: 0.72, slow: 1.3 });
    this.later(t - ctx.currentTime + 2 * STEP, () => { if (this.engine.events) caption(words.map((w) => (w.voice ? w.word.toUpperCase() : w.word)).join(' '), 8); });
    this.later(t - ctx.currentTime + STEPS * STEP + 1, () => at.flat().forEach((n) => n.disconnect()));
  }
  private thump(t: number, v: number): void {
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setTargetAtTime(0, t + 0.03, 0.07);
    o.connect(g).connect(this.ch.dry); o.start(t); o.stop(t + 0.6); o.onended = () => { o.disconnect(); g.disconnect(); };
  }
  /** Metal drawn over metal, sliding down a little, or up. */
  private bowed(t: number): void {
    const { ctx } = this, o = ctx.createOscillator(), m = ctx.createOscillator(), d = ctx.createGain(), g = ctx.createGain(), f = rand(420, 900), len = rand(3, 5);
    o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * rand(0.82, 1.16), t + len); m.frequency.value = f * 1.414; d.gain.value = f * 1.9;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.02, t + len * 0.8); g.gain.linearRampToValueAtTime(0, t + len);
    m.connect(d).connect(o.frequency); o.connect(g).connect(this.ch.wet); o.start(t); m.start(t); o.stop(t + len + 0.1); m.stop(t + len + 0.1); o.onended = () => [o, m, d, g].forEach((n) => n.disconnect());
  }
  /** Something breathes in, and stops: somebody has gone, or it is 04:07 again. */
  private gasp(level: number): void {
    const { ctx } = this, t = ctx.currentTime + 0.05, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.engine.white; s.loop = true; b.type = 'bandpass'; b.Q.value = 2.5; b.frequency.setValueAtTime(240, t); b.frequency.exponentialRampToValueAtTime(1900, t + 2.4);
    g.gain.setValueAtTime(0.0005, t); g.gain.exponentialRampToValueAtTime(level, t + 2.4); g.gain.linearRampToValueAtTime(0, t + 2.44);
    s.connect(b).connect(g).connect(this.ch.wet); g.connect(this.ch.dry); s.start(t); s.stop(t + 2.6); s.onended = () => [s, b, g].forEach((n) => n.disconnect());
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
