import type { AudioEngine, Channel } from '../engine';
import { PieceBase } from './common';
import { Nature } from '../nature';
import { Strings, choir, flute } from '../instruments';
import { VoiceLimiter, bell, mtof, noiseBurst, padChord, reverbIR } from '../synth';
import { ANSWER, LOW, MELODY, QUIET_LOW, QUIET_TUNE, SUNG, SongClock, VERSE, clock, type Note } from '../../scenes/pearls/song';
import { pick } from '../theory';

/**
 * The Pearl Fishers: Nadir's romance, "Je crois entendre encore" (Bizet, 1863),
 * sung by her instead of him. At first a voice, a harp that rocks like a boat,
 * and the sea. Every pearl adds a player: cor anglais, strings, the flute that
 * answers each long note, a choir; and when she wears the necklace, he sings too.
 * The piece also keeps the clock of the world: see scenes/pearls/song.ts.
 */
const E = SongClock.BAR / 6;
/** As printed for tenor in G minor: a tone below the notes in song.ts. */
const KEY = -2;
const NAMES = ['Je crois entendre encore', 'Caché sous les palmiers', 'Ô nuit enchanteresse', 'Atto primo: Scena finale', 'Moon Behind a Cloud', 'Five Pearls', 'La Scala, 20 March 1886'];
/** Three steps up the scale, from any of its notes. */
const SCALE = [68, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84, 86, 88];

class PearlsPiece extends PieceBase {
  readonly level = 1.7;
  private bar = 0;
  private origin = 0;
  private next = 0;
  private pearls = 0;
  private duet = false;
  private ending = false;
  private harp: Strings;
  private limiter: VoiceLimiter;
  private low: GainNode;
  private harpBus: GainNode;
  private voice: GainNode;
  private voiceWet: GainNode;
  private his: GainNode;
  private horn: GainNode;
  private strings: BiquadFilterNode;
  private stringBus: GainNode;
  private air: GainNode;
  private crowd: GainNode;
  private nature: Nature;

  constructor(engine: AudioEngine, ch: Channel) {
    super(engine, ch);
    const { ctx } = this;
    this.limiter = new VoiceLimiter(ctx, 26);
    this.harp = new Strings(ctx, 0.9978, 0.24);
    // the opera house: warm, and not too long
    const house = this.keep(ctx.createConvolver()), door = this.filter('highpass', 160);
    house.buffer = reverbIR(ctx, 3.6, 2.8, 0.45);
    door.connect(house);
    house.connect(this.gain(0.8)).connect(ch.dry);
    const bus = (dry: number, wet: number, pan = 0) => { const g = this.gain(1), p = this.panner(pan); g.connect(p); p.connect(this.gain(dry)).connect(ch.dry); p.connect(this.gain(wet)).connect(door); return g; };
    this.harpBus = bus(0.8, 0.45, -0.25);
    this.low = bus(0.7, 0.3, 0.1);
    this.voice = this.gain(1);
    const near = this.panner(0.08);
    this.voice.connect(near).connect(ch.dry);
    this.voiceWet = this.gain(0.62);
    this.voice.connect(this.voiceWet).connect(door);
    this.his = bus(0.62, 0.6, 0.3);
    this.horn = bus(0.55, 0.6, -0.3);
    this.strings = this.filter('lowpass', 1500, 0.4);
    this.stringBus = bus(0.55, 0.65);
    this.strings.connect(this.stringBus);
    this.air = bus(0.5, 0.75, 0.4);
    this.crowd = bus(0.5, 0.9);
    this.quietDown();
    this.nature = new Nature(this, ch.dry, ch.wet);
  }

  private quietDown(): void { for (const g of [this.horn, this.stringBus, this.air, this.crowd, this.his]) g.gain.value = 0; }

  start(): void {
    this.engine.onNowPlaying(pick(NAMES));
    this.nature.waves(0.20, 0.35);
    this.nature.wind(0.11, 0.3);
    // the fire
    const crackle = () => { const t = this.ctx.currentTime + 0.02; for (let i = 0; i < 3; i++) if (Math.random() < 0.6) noiseBurst(this.ctx, this.low, this.engine.white, t + Math.random() * 0.5, 0.02 + Math.random() * 0.03, 0.05 + Math.random() * 0.06, 'bandpass', 2600 + Math.random() * 2500, 1800, 2); this.later(0.4 + Math.random(), crackle); };
    crackle();
    this.restart(this.ctx.currentTime + 0.35);
    clock.live = true;
    this.tick();
  }
  protected onStop(): void { if (clock.origin === this.origin) clock.live = false; }

  private restart(at: number, quiet = 5): void { this.origin = this.next = at; this.bar = 0; clock.begin(at, quiet); }

  trigger(event: string, data: Record<string, number> = {}): void {
    const now = this.ctx.currentTime, n = data.n ?? 0;
    if (event === 'near') {
      // she is heard across the bay, but one can also walk up to her
      const d = data.d ?? 12;
      this.voice.gain.setTargetAtTime(0.50 + 0.50 / (1 + (d / 16) ** 2), now, 0.3);
    } else if (event === 'pearl') {
      this.pearls = n;
      const up = [[this.horn, 1], [this.stringBus, 2], [this.air, 3], [this.crowd, 4]] as const;
      for (const [g, k] of up) if (n >= k) g.gain.setTargetAtTime(1, now, 1);
      if (n >= 5) this.strings.frequency.setTargetAtTime(2600, now, 2);
      [57, 64, 69, 72, 76, 81, 84, 88].slice(0, 3 + n).forEach((m, i) => this.harp.pluck(this.harpBus, now + 0.03 + i * 0.07, m + KEY, 0.34, undefined, this.limiter));
      bell(this.ctx, this.air.gain.value > 0 ? this.air : this.harpBus, now + 0.1, mtof(88 + KEY), 0.16, 0.8);
    } else if (event === 'take') {
      [76, 81, 84, 88].forEach((m, i) => this.harp.pluck(this.harpBus, now + 0.02 + i * 0.08, m + KEY, 0.34, undefined, this.limiter));
    } else if (event === 'given') {
      this.duet = true;
      this.his.gain.setTargetAtTime(1, now, 1);
      for (const g of [this.horn, this.stringBus, this.air, this.crowd]) g.gain.setTargetAtTime(1, now, 1);
      choir(this.ctx, this.crowd, now + 0.1, 4, [57, 64, 69, 72].map((m) => m + KEY), 0.16);
    } else if (event === 'finale') {
      this.ending = true;
    } else if (event === 'again' && (this.pearls || this.duet)) {
      this.pearls = 0; this.duet = this.ending = false; this.strings.frequency.value = 1500;
      for (const g of [this.horn, this.stringBus, this.air, this.crowd, this.his]) g.gain.setTargetAtTime(0, now, 0.4);
      this.restart(now + 0.4);
    }
  }

  private tick = (): void => {
    const now = this.ctx.currentTime;
    // after a long sleep, pick up where the clock says we are
    if (now > this.next + 1) { const b = Math.ceil((now - this.origin) / SongClock.BAR); this.bar = b; this.next = this.origin + b * SongClock.BAR; }
    while (this.next < now + 0.45) {
      if (this.ending) { this.ending = false; this.restart(this.next + 0.9, 1); }
      const all = clock.bars, cycle = Math.floor(this.bar / all);
      this.play(this.bar - cycle * all, cycle % 2, this.next);
      this.bar++;
      this.next = this.origin + this.bar * SongClock.BAR;
    }
    this.later(0.12, this.tick);
  };

  private play(b: number, half: number, t: number): void {
    const { ctx } = this, verse = b < VERSE, q = b - VERSE, last = b === clock.bars - 1;
    /* the boat: bass and harp */
    const low = verse ? LOW[half][b] : QUIET_LOW[q % QUIET_LOW.length], tones = new Set<number>();
    for (const s of low.split(' ')) {
      const [at, m] = s.split(':').map(Number);
      tones.add(m);
      const when = t + at * E + Math.random() * 0.012, v = (at === 0 ? 0.38 : 0.30) * (verse ? 1 : 0.75) * (0.9 + Math.random() * 0.2);
      this.harp.pluck(this.harpBus, when, m + KEY, v, undefined, this.limiter);
      if (m < 50) this.bow(this.low, when, 2.6 * E, m + KEY + (m < 40 ? 12 : 0), 0.05);
    }
    /* strings and choir hold what the harp breaks, two bars at a time */
    if (b % 2 === 0) {
      const more = verse ? LOW[half][b + 1] : QUIET_LOW[Math.min(q + 1, QUIET_LOW.length - 1)];
      const notes = [...new Set([...tones, ...more.split(' ').map((s) => +s.split(':')[1])].filter((m) => m > 50).map((m) => m % 12))].filter((c) => verse ? SCALE.some((s) => s % 12 === c) && !(c === 11 && tones.has(57)) && !(c === 2 && tones.has(59) && b > 13) : [4, 9, 0].includes(c)).slice(0, 4);
      const long = (last ? 1 : 2) * SongClock.BAR;
      if (this.pearls >= 2 || this.duet) padChord(ctx, this.strings, t, long * 0.95, notes.flatMap((c) => [mtof(60 + c - (c > 7 ? 12 : 0) + KEY), mtof(72 + c - (c > 7 ? 12 : 0) + KEY)]), 0.10, { attack: 0.8, release: 1.1, spread: 9, types: ['sawtooth', 'sawtooth'], mix: 0.5 });
      if (this.pearls >= 4 || this.duet) choir(ctx, this.crowd, t, long * 0.8, notes.map((c) => 60 + c - (c > 7 ? 12 : 0) + KEY), verse ? 0.10 : 0.07);
    }
    /* she sings; one breath for four bars */
    if (verse && b % 4 === 0) this.phrase(half, b, t);
    // the word before the first beat
    if (last) this.sing(this.voice, t, [[5, 1, 76]], 0.46, false);
    /* the flute's answer */
    if (verse && b % 2 === 0 && (this.pearls >= 3 || this.duet)) {
      const a = ANSWER[half][b / 2], i = SCALE.indexOf(a as 72);
      if (a && i >= 0) for (const [o, off] of [[12, 3], [0, 6]]) [0, 1, 2, 1, 0].forEach((k, n) => flute(ctx, this.air, this.engine.white, t + (off + n * 0.25) * E, (n === 4 ? 0.9 : 0.24) * E, SCALE[i + k] + o + KEY, o ? 0.055 : 0.075));
    }
    /* the cor anglais, alone, while she breathes */
    if (q === 0 && clock.quiet > 3) for (const [at, len, m] of QUIET_TUNE) this.reed(t + at * E, len * E, m + KEY, 0.2);
  }

  private phrase(half: number, b: number, t: number): void {
    const from = b * 6, notes = MELODY[half].filter(([at]) => at >= from && at < from + 24).map(([at, len, m]): Note => [at - from, len, m]);
    if (!notes.length || b > SUNG) return;
    this.sing(this.voice, t, notes, 0.58, false);
    if (this.duet) this.sing(this.his, t, notes.map(([at, len, m]): Note => [at, len, this.under(m)]), 0.50, true);
  }
  /** A sixth below her: the second voice. */
  private under(m: number): number { const i = SCALE.indexOf(m); return i >= 2 ? SCALE[i - 2] - 12 : m - 12; }

  /** One breath of singing: a single voice that slides from note to note. */
  private sing(out: AudioNode, t: number, notes: readonly Note[], level: number, man: boolean): void {
    const { ctx } = this, [a0] = notes[0], [az, lz] = notes[notes.length - 1], start = t + a0 * E, end = t + (az + lz) * E - 0.10, env = ctx.createGain(), body = ctx.createGain(), nodes: AudioNode[] = [env, body];
    const vib = ctx.createOscillator(), depth = ctx.createGain(), top = Math.max(...notes.map((n) => n[2]));
    vib.frequency.setValueAtTime(man ? 5.3 : 5.8, start);
    vib.frequency.linearRampToValueAtTime(man ? 5.7 : 6.2, end);
    depth.gain.setValueAtTime(0, start);
    vib.connect(depth);
    nodes.push(vib, depth);
    // vowels: one filter for each resonance; the first is opened to the note, as sopranos do
    const f0 = mtof(top + KEY), peaks = man ? [[620, 5, 1], [1080, 7, 0.55], [2650, 8, 0.42], [3200, 9, 0.22]] : [[Math.max(820, f0 * 1.02), 3.5, 1], [1350, 5, 0.50], [2950, 7, 0.26], [3900, 8, 0.12]];
    for (const [f, q, g] of peaks) { const p = ctx.createBiquadFilter(), k = ctx.createGain(); p.type = 'bandpass'; p.frequency.value = f; p.Q.value = q; k.gain.value = g; body.connect(p).connect(k).connect(env); nodes.push(p, k); }
    const chest = ctx.createBiquadFilter(), ck = ctx.createGain();
    chest.type = 'lowpass'; chest.frequency.value = man ? 420 : 1000; ck.gain.value = man ? 0.30 : 0.34;
    body.connect(chest).connect(ck).connect(env);
    nodes.push(chest, ck);
    const oscs = [-4, 5].map((cents) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.detune.value = cents; g.gain.value = 0.5; depth.connect(o.detune); o.connect(g).connect(body); nodes.push(o, g); return o; });
    env.gain.setValueAtTime(0, start);
    notes.forEach(([at, len, m], i) => {
      const s = t + at * E, f = mtof(m + KEY), l = len * E, v = level * (0.80 + 0.035 * (m - 69)) * (len > 5 ? 1 : 0.9);
      for (const o of oscs) { if (!i) { o.frequency.setValueAtTime(f * 0.965, s); o.frequency.exponentialRampToValueAtTime(f, s + 0.09); } else { o.frequency.setValueAtTime(mtof(notes[i - 1][2] + KEY), s - 0.05); o.frequency.exponentialRampToValueAtTime(f, s + 0.055); } }
      // a long note opens and closes again
      env.gain.linearRampToValueAtTime(v * (i ? 0.82 : 0.7), s + (i ? 0.05 : 0.16));
      if (len > 3) { env.gain.linearRampToValueAtTime(v * 1.12, s + l * 0.5); env.gain.linearRampToValueAtTime(v * 0.72, s + l * 0.93); } else env.gain.linearRampToValueAtTime(v * 0.88, s + l * 0.85);
      depth.gain.setTargetAtTime(len > 1 ? (man ? 38 : 44) : 16, s + (len > 2 ? 0.22 : 0.05), 0.22);
      depth.gain.setTargetAtTime(14, s + l * 0.95, 0.05);
    });
    env.gain.linearRampToValueAtTime(0, end + 0.10);
    // and the breath before it
    if (a0 === 0) noiseBurst(ctx, out, this.engine.white, start - 0.30, 0.26, level * 0.10, 'bandpass', 1500, 2600, 1.2);
    env.connect(out);
    for (const o of [...oscs, vib]) { o.start(start); o.stop(end + 0.2); }
    vib.onended = () => nodes.forEach((n) => n.disconnect());
  }

  /** Cellos and basses, one note. */
  private bow(out: AudioNode, t: number, dur: number, midi: number, level: number): void {
    padChord(this.ctx, out, t, dur, [mtof(midi)], level, { attack: 0.18, release: 0.7, spread: 5, types: ['triangle', 'sawtooth'], mix: 0.8 });
  }
  /** Cor anglais: nasal, dark and a little sad. */
  private reed(t: number, dur: number, midi: number, level: number): void {
    const { ctx } = this, f = mtof(midi), o = ctx.createOscillator(), a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), g = ctx.createGain(), v = ctx.createOscillator(), d = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = f;
    a.type = 'peaking'; a.frequency.value = 980; a.Q.value = 2.2; a.gain.value = 11;
    b.type = 'lowpass'; b.frequency.value = 1700; b.Q.value = 0.6;
    v.frequency.value = 5; d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(11, t + 0.7);
    v.connect(d).connect(o.detune);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.09); g.gain.linearRampToValueAtTime(level * 0.8, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur + 0.05);
    o.connect(a).connect(b).connect(g).connect(this.horn);
    for (const s of [o, v]) { s.start(t); s.stop(t + dur + 0.1); }
    o.onended = () => [o, a, b, g, v, d].forEach((n) => n.disconnect());
  }
}

export const pearls = (engine: AudioEngine, ch: Channel) => new PearlsPiece(engine, ch);
