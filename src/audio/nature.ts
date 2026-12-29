import type { AudioEngine } from './engine';
import type { PieceBase } from './presets/common';
import { loopSource, noiseBurst } from './synth';
import { pick, rand } from './theory';

/**
 * Nature around the music: wind, water, birds and insects, all synthesised.
 * A piece makes one `Nature`, starts the parts its place would have and may
 * hush the animals later. Everything stops with the piece.
 */

export type Song = 'whistle' | 'warble' | 'trill' | 'coo' | 'cuckoo' | 'gull';

export class Nature {
  /** Wind and water, always there. */
  readonly weather: GainNode;
  /** Animals, which fall silent on their own terms. */
  readonly animals: GainNode;
  /** Everything together: filter or tap here. */
  readonly out: GainNode;
  private hushed = 0;
  private ctx: AudioContext;
  private engine: AudioEngine;

  constructor(private host: PieceBase, dry: AudioNode, wet: AudioNode, level = 1) {
    this.ctx = host.ctx;
    this.engine = host.engine;
    this.out = host.gain(level);
    this.out.connect(dry);
    this.weather = host.gain(1);
    this.weather.connect(this.out);
    this.animals = host.gain(1);
    this.animals.connect(this.out);
    this.animals.connect(host.gain(0.45 * level)).connect(wet);
  }

  /** 0 = every animal sings, 1 = not one of them. */
  hush(v: number, seconds = 1): void {
    this.hushed = v;
    this.animals.gain.setTargetAtTime(1 - v, this.ctx.currentTime, seconds);
  }

  /** One gust moves the low rush and the leaves together. `leaves` 0 is open country. */
  wind(level: number, leaves = 0.5): void {
    const { ctx, host } = this;
    const low = host.filter('bandpass', 320, 0.6), lowGain = host.gain(0), hiss = host.filter('bandpass', 3000, 0.5), hissGain = host.gain(0);
    host.keep(loopSource(ctx, this.engine.brown)).connect(low).connect(lowGain).connect(host.panner(-0.2)).connect(this.weather);
    host.keep(loopSource(ctx, this.engine.white)).connect(hiss).connect(hissGain).connect(host.panner(0.25)).connect(this.weather);
    const gust = () => {
      const now = ctx.currentTime, s = Math.random() ** 1.4, slow = rand(1.2, 2.6);
      low.frequency.setTargetAtTime(210 + 330 * s, now, slow);
      lowGain.gain.setTargetAtTime(level * (0.35 + 0.95 * s), now, slow);
      // the leaves answer a little later than the air
      hiss.frequency.setTargetAtTime(2400 + 1700 * s, now + 0.4, slow);
      hissGain.gain.setTargetAtTime(level * leaves * 0.14 * (0.15 + s), now + 0.4, slow);
      host.later(rand(2.5, 6.5), gust);
    };
    gust();
  }

  /** Water at the edge of something still (`big` 0) up to a heavy sea (1). */
  waves(level: number, big = 0): void {
    const roll = () => {
      const t = this.ctx.currentTime + 0.05, dur = rand(1, 1.8) + big * 2.1, v = level * rand(0.5, 1);
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = rand(-0.7, 0.7);
      pan.connect(this.weather);
      noiseBurst(this.ctx, pan, this.engine.white, t, dur, v * 2.6, 'lowpass', 320 + 260 * (1 - big), 150, 0.8);
      noiseBurst(this.ctx, pan, this.engine.white, t + dur * 0.22, dur * 0.7, v * 0.5, 'bandpass', 1900, 800, 0.7);
      this.host.later(dur + 1, () => pan.disconnect());
      this.host.later(big ? rand(3.2, 6) : rand(1.1, 3.4), roll);
    };
    roll();
  }

  /** Night crickets. Each has its own pitch, place and patience; lower `pitch` for stranger ones. */
  crickets(level: number, count = 4, pitch = 4300): void {
    for (let i = 0; i < count; i++) {
      const f = pitch * rand(0.86, 1.12), out = this.host.panner(rand(-0.9, 0.9)), near = level * rand(0.35, 1), pulses = pick([3, 3, 4]), rate = rand(0.55, 1.2) * (4300 / pitch) ** 0.6, beat = 0.036 * (4300 / pitch) ** 0.5;
      out.connect(this.animals);
      let left = Math.floor(rand(4, 20));
      const chirp = () => {
        if (this.hushed < 0.9) {
          const t = this.ctx.currentTime + 0.03, o = this.ctx.createOscillator(), g = this.ctx.createGain();
          o.frequency.value = f * rand(0.995, 1.005);
          g.gain.setValueAtTime(0, t);
          for (let k = 0; k < pulses; k++) {
            g.gain.linearRampToValueAtTime(near * (0.6 + 0.4 * (k / pulses)), t + beat * (k + 0.35));
            g.gain.linearRampToValueAtTime(0, t + beat * (k + 0.95));
          }
          o.connect(g).connect(out);
          o.start(t);
          o.stop(t + beat * pulses + 0.02);
          o.onended = () => { o.disconnect(); g.disconnect(); };
        }
        if (--left > 0) this.host.later(rate * rand(0.95, 1.06), chirp);
        else { left = Math.floor(rand(6, 28)); this.host.later(rand(3, 11), chirp); }
      };
      this.host.later(rand(0.2, 5), chirp);
    }
  }

  /** The dry summer buzz of a cicada, which swells and gives up. */
  cicadas(level: number): void {
    const buzz = () => {
      if (this.hushed < 0.9) {
        const { ctx } = this, t = ctx.currentTime + 0.05, dur = rand(5, 10);
        const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), am = ctx.createGain(), rattle = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain(), p = ctx.createStereoPanner();
        src.buffer = this.engine.white;
        src.loop = true;
        band.type = 'bandpass';
        band.frequency.value = rand(4300, 5600);
        band.Q.value = 7;
        am.gain.value = 0.5;
        rattle.frequency.setValueAtTime(rand(26, 34), t);
        rattle.frequency.linearRampToValueAtTime(rand(44, 58), t + dur * 0.4);
        rattle.frequency.linearRampToValueAtTime(20, t + dur);
        depth.gain.value = 0.5;
        p.pan.value = rand(-0.8, 0.8);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(level * rand(0.5, 1), t + dur * 0.4);
        g.gain.setTargetAtTime(0, t + dur * 0.75, dur * 0.06);
        rattle.connect(depth).connect(am.gain);
        src.connect(band).connect(am).connect(g).connect(p).connect(this.animals);
        src.start(t); rattle.start(t);
        src.stop(t + dur + 0.6); rattle.stop(t + dur + 0.6);
        src.onended = () => [src, band, am, rattle, depth, g, p].forEach((n) => n.disconnect());
      }
      this.host.later(rand(9, 24), buzz);
    };
    this.host.later(rand(2, 8), buzz);
  }

  /** A bee or a fly crosses from one ear to the other. */
  bees(level: number): void {
    const pass = () => {
      if (this.hushed < 0.9) {
        const { ctx } = this, t = ctx.currentTime + 0.05, dur = rand(2.5, 5), f = rand(165, 235), side = Math.random() < 0.5 ? -1 : 1;
        const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
        o.type = 'sawtooth';
        // it slows, looks at a flower, and goes on a little lower
        o.frequency.setValueAtTime(f * 1.06, t);
        for (let k = 1; k <= 8; k++) o.frequency.linearRampToValueAtTime(f * rand(0.93, 1.07) * (k > 6 ? 0.94 : 1), t + (dur * k) / 8);
        lp.type = 'lowpass';
        lp.frequency.value = 1100;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(level, t + dur * rand(0.4, 0.6));
        g.gain.linearRampToValueAtTime(0, t + dur);
        p.pan.setValueAtTime(-0.9 * side, t);
        p.pan.linearRampToValueAtTime(0.9 * side, t + dur);
        o.connect(lp).connect(g).connect(p).connect(this.animals);
        o.start(t);
        o.stop(t + dur + 0.02);
        o.onended = () => [o, lp, g, p].forEach((n) => n.disconnect());
      }
      this.host.later(rand(11, 30), pass);
    };
    this.host.later(rand(5, 14), pass);
  }

  /** Frogs by the water: one starts, another has an opinion. */
  frogs(level: number): void {
    const croak = (at: number, f: number, v: number, pan: number) => {
      const { ctx } = this, o = ctx.createOscillator(), a = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), d = rand(0.16, 0.24);
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, at);
      o.frequency.linearRampToValueAtTime(f * 1.35, at + d);
      a.type = 'bandpass';
      a.Q.value = 5;
      a.frequency.setValueAtTime(f * 7, at);
      a.frequency.linearRampToValueAtTime(f * 11, at + d);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(v, at + 0.03);
      g.gain.setTargetAtTime(0, at + d * 0.7, 0.03);
      p.pan.value = pan;
      o.connect(a).connect(g).connect(p).connect(this.animals);
      o.start(at);
      o.stop(at + d + 0.2);
      o.onended = () => [o, a, g, p].forEach((n) => n.disconnect());
    };
    const talk = () => {
      if (this.hushed < 0.9) {
        const f = rand(62, 92), pan = rand(-0.8, 0.8), n = Math.floor(rand(2, 5)), t = this.ctx.currentTime + 0.05;
        for (let i = 0; i < n; i++) croak(t + i * rand(0.42, 0.5), f, level, pan);
        if (Math.random() < 0.6) croak(t + n * 0.46 + rand(0.3, 0.9), f * 0.8, level * 0.6, -pan);
      }
      this.host.later(rand(6, 17), talk);
    };
    this.host.later(rand(3, 9), talk);
  }

  /** Birds, one song at a time. `gap` is the usual wait between songs in seconds. */
  birds(level: number, songs: readonly Song[], gap = 5): void {
    const sing = () => {
      if (this.hushed < 0.9) this.song(pick(songs), level * rand(0.35, 1));
      this.host.later(gap * rand(0.4, 1.7), sing);
    };
    this.host.later(rand(0.8, gap), sing);
  }

  private song(kind: Song, v: number): void {
    const { ctx } = this, p = ctx.createStereoPanner();
    p.pan.value = rand(-0.9, 0.9);
    p.connect(this.animals);
    let t = ctx.currentTime + 0.05;
    const note = (f0: number, f1: number, len: number, level = v, type: OscillatorType = 'sine') => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + len);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + Math.min(0.05, len * 0.3));
      g.gain.setValueAtTime(level, t + len * 0.6);
      g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(g).connect(p);
      o.start(t);
      o.stop(t + len + 0.01);
      o.onended = () => { o.disconnect(); g.disconnect(); };
      t += len;
    };
    if (kind === 'whistle') {
      // two or three clear notes, stepping down
      const f = rand(2700, 3500);
      note(f, f * 0.98, rand(0.28, 0.4));
      for (let i = pick([1, 2]); i > 0; i--) { t += 0.07; note(f * 0.84, f * 0.82, rand(0.2, 0.34)); }
    } else if (kind === 'warble') {
      const f = rand(2300, 3400);
      for (let i = Math.floor(rand(6, 14)); i > 0; i--) { const a = f * rand(0.78, 1.3); note(a, a * rand(0.8, 1.28), rand(0.05, 0.15), v * rand(0.5, 1)); t += rand(0.01, 0.08); }
    } else if (kind === 'trill') {
      const f = rand(3300, 4600), n = Math.floor(rand(9, 20)), step = rand(0.05, 0.075);
      for (let i = 0; i < n; i++) { note(f * 1.1, f * 0.9, step * 0.7, v * Math.min(1, 0.3 + i / 6)); t += step * 0.3; }
    } else if (kind === 'coo') {
      // a wood pigeon: five soft ones, the second the longest
      const f = rand(430, 490);
      for (const [len, rest, k] of [[0.22, 0.09, 1], [0.55, 0.1, 1.08], [0.42, 0.22, 1.03], [0.2, 0.09, 1], [0.24, 0, 0.97]]) { note(f * k, f * k * 0.96, len, v * 1.7); t += rest; }
    } else if (kind === 'cuckoo') {
      const f = rand(640, 700);
      for (let i = pick([2, 3, 4]); i > 0; i--) { note(f, f * 0.99, 0.16, v * 1.3); t += 0.16; note(f * 0.81, f * 0.8, 0.27, v * 1.3); t += 0.75; }
    } else {
      // a gull, far out
      const f = rand(900, 1150);
      for (let i = pick([2, 3, 5]); i > 0; i--) { note(f * 0.85, f * 1.2, 0.09, v * 0.5, 'triangle'); note(f * 1.2, f * 0.78, rand(0.22, 0.4), v * 0.8, 'triangle'); t += rand(0.06, 0.16); }
    }
    this.host.later(t - ctx.currentTime + 0.3, () => p.disconnect());
  }
}
