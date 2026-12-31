import { VoiceLimiter, noiseBurst, mtof } from './synth';

/**
 * Instruments that give individual soundtracks their own band: a drum kit,
 * plucked strings, a reedy lead, a flute and a choir. Same rules as the
 * voices in synth.ts: each note builds a small graph that cleans itself up.
 */

const done = (src: AudioScheduledSourceNode, nodes: AudioNode[]) => { src.onended = () => nodes.forEach((n) => n.disconnect()); };

/* ---------------- drums ---------------- */

export function kick(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, low = 46, decay = 0.32): void {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(low * 3.4, t);
  o.frequency.exponentialRampToValueAtTime(low, t + 0.07);
  g.gain.setValueAtTime(vel, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + decay + 0.02);
  done(o, [o, g]);
}

export function snare(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, t: number, vel: number, tone = 190, length = 0.2): void {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(tone * 1.5, t);
  o.frequency.exponentialRampToValueAtTime(tone, t + 0.03);
  g.gain.setValueAtTime(vel * 0.55, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + 0.12);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.14);
  done(o, [o, g]);
  hit(ctx, out, noise, t, vel * 0.8, length, 'bandpass', 2300, 0.6);
}

export function hat(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, t: number, vel: number, length = 0.04): void {
  hit(ctx, out, noise, t, vel, length, 'highpass', 7500, 0.7);
}

/** Instant-attack noise, for anything struck. */
function hit(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, t: number, vel: number, length: number, type: BiquadFilterType, freq: number, q: number): void {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(vel, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + length);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * (noise.duration - length - 0.1));
  s.stop(t + length + 0.02);
  done(s, [s, f, g]);
}

/* ---------------- strings ---------------- */

/**
 * Plucked string (Karplus-Strong): a burst of noise circulating in a delay
 * line one period long, losing its brightness on every pass. Rendered once
 * per pitch and cached.
 */
export class Strings {
  private cache = new Map<number, AudioBuffer>();
  /** `damp` 0.9..1: how long strings ring; `bright` 0..1: pick hardness. */
  constructor(private ctx: BaseAudioContext, private damp = 0.996, private bright = 0.5) {}

  private render(midi: number): AudioBuffer {
    const sr = this.ctx.sampleRate;
    const period = sr / mtof(midi) - 0.5; // the averaging filter adds half a sample
    const n = Math.floor(period), frac = period - n;
    const buf = this.ctx.createBuffer(1, Math.floor(sr * 2.6), sr);
    const d = buf.getChannelData(0);
    const line = new Float32Array(n + 1);
    let lp = 0;
    for (let i = 0; i <= n; i++) { lp += (Math.random() * 2 - 1 - lp) * (0.15 + this.bright * 0.8); line[i] = lp; }
    let last = 0, p = 0;
    for (let i = 0; i < d.length; i++) {
      const a = line[p], b = line[(p + 1) % (n + 1)];
      const v = b + (a - b) * frac;
      const y = (v + last) * 0.5 * this.damp;
      last = v;
      line[p] = y;
      p = (p + 1) % (n + 1);
      d[i] = y * Math.min(1, (d.length - i) / (sr * 0.2));
    }
    return buf;
  }

  pluck(out: AudioNode, t: number, midi: number, vel: number, wobble?: AudioNode, limiter?: VoiceLimiter): void {
    let b = this.cache.get(midi);
    if (!b) this.cache.set(midi, b = this.render(midi));
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b;
    wobble?.connect(s.detune);
    g.gain.setValueAtTime(vel, t);
    s.connect(g).connect(out);
    s.start(t);
    limiter?.add(g, t + b.duration);
    done(s, [s, g]);
  }
}

/* ---------------- leads ---------------- */

/** Reedy, sax-like lead: saw + pulse through a filter that opens with the breath. */
export function reed(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, midi: number, vel: number, from = midi - 1): void {
  const f = mtof(midi);
  const lp = ctx.createBiquadFilter(), g = ctx.createGain();
  const vib = ctx.createOscillator(), depth = ctx.createGain();
  lp.type = 'lowpass';
  lp.Q.value = 2.5;
  lp.frequency.setValueAtTime(f * 1.5, t);
  lp.frequency.linearRampToValueAtTime(f * 5, t + 0.12);
  lp.frequency.linearRampToValueAtTime(f * 2.6, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.07);
  g.gain.setValueAtTime(vel, t + Math.max(0.08, dur - 0.12));
  g.gain.linearRampToValueAtTime(0, t + dur + 0.12);
  vib.frequency.value = 5.2;
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(22, t + 0.6); // vibrato arrives late, like a player's
  vib.connect(depth);
  const nodes: AudioNode[] = [lp, g, vib, depth];
  const end = t + dur + 0.15;
  for (const [type, detune, level] of [['sawtooth', -5, 0.6], ['square', 6, 0.35]] as const) {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = type;
    o.detune.value = detune;
    o.frequency.setValueAtTime(mtof(from), t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    depth.connect(o.detune);
    og.gain.value = level;
    o.connect(og).connect(lp);
    o.start(t);
    o.stop(end);
    nodes.push(o, og);
  }
  lp.connect(g).connect(out);
  vib.start(t);
  vib.stop(end);
  done(vib, nodes);
}

/** Breathy flute: a near-sine with a puff of air at the front of each note. */
export function flute(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, t: number, dur: number, midi: number, vel: number): void {
  const f = mtof(midi);
  const g = ctx.createGain(), vib = ctx.createOscillator(), depth = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.12);
  g.gain.linearRampToValueAtTime(vel * 0.75, t + dur * 0.8);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.2);
  vib.frequency.value = 4.6;
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(14, t + 0.7);
  vib.connect(depth);
  const end = t + dur + 0.25, nodes: AudioNode[] = [g, vib, depth];
  for (const [mul, level] of [[1, 1], [2, 0.16], [3, 0.07]]) {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.value = f * mul;
    og.gain.value = level;
    depth.connect(o.detune);
    o.connect(og).connect(g);
    o.start(t);
    o.stop(end);
    nodes.push(o, og);
  }
  g.connect(out);
  vib.start(t);
  vib.stop(end);
  done(vib, nodes);
  noiseBurst(ctx, out, noise, t, Math.min(dur, 0.7), vel * 0.5, 'bandpass', f * 2, f * 1.6, 3);
}

/** Wordless choir: detuned saws through three vowel formants ("ah" drifting to "oh"). */
export function choir(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, notes: number[], level: number): void {
  const env = ctx.createGain(), src = ctx.createGain();
  const attack = Math.min(1.6, dur * 0.4), release = 1.8, end = t + dur + release;
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(level, t + attack);
  env.gain.setValueAtTime(level, t + dur);
  env.gain.linearRampToValueAtTime(0, end);
  env.connect(out);
  const nodes: AudioNode[] = [env, src];
  for (const [ah, oh, q, g] of [[760, 480, 6, 1], [1180, 820, 8, 0.6], [2700, 2500, 10, 0.22]]) {
    const b = ctx.createBiquadFilter(), bg = ctx.createGain();
    b.type = 'bandpass';
    b.Q.value = q;
    b.frequency.setValueAtTime(ah, t);
    b.frequency.linearRampToValueAtTime(oh, end);
    bg.gain.value = g;
    src.connect(b).connect(bg).connect(env);
    nodes.push(b, bg);
  }
  let first: OscillatorNode | null = null;
  for (const n of notes) {
    for (const det of [-11, 2, 12]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = mtof(n);
      o.detune.value = det + (Math.random() - 0.5) * 6;
      g.gain.value = 0.5 / Math.sqrt(notes.length);
      o.connect(g).connect(src);
      o.start(t);
      o.stop(end + 0.05);
      nodes.push(o, g);
      first ??= o;
    }
  }
  if (first) done(first, nodes);
}

/** A single water drop: a sine that chirps upward. */
export function drop(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, pan: number): void {
  const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
  const f = 500 + Math.random() * 900;
  p.pan.value = pan;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 2.3, t + 0.09);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0006, t + 0.13);
  o.connect(g).connect(p).connect(out);
  o.start(t);
  o.stop(t + 0.15);
  done(o, [o, g, p]);
}

/**
 * Wooden pipe, blown straight: a chiff at the start, few overtones, vibrato only
 * once a note is held. `grace` is a quick note before it, in semitones (0 none).
 */
export function pipe(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, t: number, dur: number, midi: number, vel: number, grace = 0): void {
  const f = mtof(midi), g = ctx.createGain(), vib = ctx.createOscillator(), depth = ctx.createGain(), end = t + dur + 0.09, nodes: AudioNode[] = [g, vib, depth];
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel * 1.1, t + 0.03);
  g.gain.linearRampToValueAtTime(vel * 0.86, t + Math.min(0.14, dur * 0.6));
  g.gain.setValueAtTime(vel * 0.86, t + dur * 0.85);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.07);
  vib.frequency.value = 5.1;
  depth.gain.setValueAtTime(0, t + Math.min(0.28, dur * 0.7));
  depth.gain.linearRampToValueAtTime(dur > 0.45 ? 13 : 0, t + Math.min(0.28, dur * 0.7) + 0.35);
  vib.connect(depth);
  for (const [mul, level] of [[1, 1], [2, 0.10], [3, 0.19], [4, 0.025], [5, 0.045]]) {
    const o = ctx.createOscillator(), og = ctx.createGain();
    // pitch settles as the breath does
    o.detune.setValueAtTime(-28, t);
    o.detune.linearRampToValueAtTime(0, t + 0.045);
    if (grace) { o.frequency.setValueAtTime(f * mul * 2 ** (grace / 12), t); o.frequency.setValueAtTime(f * mul, t + 0.055); } else o.frequency.value = f * mul;
    og.gain.value = level;
    depth.connect(o.detune);
    o.connect(og).connect(g);
    o.start(t);
    o.stop(end);
    nodes.push(o, og);
  }
  g.connect(out);
  vib.start(t);
  vib.stop(end);
  done(vib, nodes);
  noiseBurst(ctx, out, noise, t, 0.07, vel * 0.8, 'bandpass', f * 3, f * 2, 2.5);
  noiseBurst(ctx, out, noise, t + 0.02, Math.max(0.12, dur), vel * 0.16, 'bandpass', f * 2, f * 2, 5);
}
