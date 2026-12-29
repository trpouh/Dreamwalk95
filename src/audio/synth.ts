/**
 * Synth building blocks (Web Audio API only — no samples).
 *
 * Design: every voice is a short-lived little graph (oscillators -> envelope
 * gain) that is created at its start time, scheduled to stop itself, and
 * disconnected in `onended`, so finished notes are garbage collected. Long-
 * lived things (sub-bass oscillator, noise loops, filters, delays, chorus,
 * reverb) are created once per piece and reused. A VoiceLimiter caps how many
 * short voices of one kind can ring at once to keep CPU bounded: when full,
 * the oldest voice is quickly faded out ("voice stealing").
 */

export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/* ------------------------------------------------------------------ */
/* Voice limiting                                                      */
/* ------------------------------------------------------------------ */

interface ActiveVoice { gain: GainNode; end: number }

export class VoiceLimiter {
  private voices: ActiveVoice[] = [];
  constructor(private ctx: BaseAudioContext, private max: number) {}

  /** Registers a voice; steals (fast-fades) the oldest if over the limit. */
  add(gain: GainNode, end: number): void {
    const now = this.ctx.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
    while (this.voices.length >= this.max) {
      const old = this.voices.shift()!;
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(0, now, 0.03);
    }
    this.voices.push({ gain, end });
  }
}

/** Disconnects a set of nodes once `src` has ended. */
function cleanup(src: AudioScheduledSourceNode, nodes: AudioNode[]): void {
  src.onended = () => { for (const n of nodes) n.disconnect(); };
}

/* ------------------------------------------------------------------ */
/* LFO                                                                 */
/* ------------------------------------------------------------------ */

/** A free-running LFO: returns the depth GainNode to `.connect(param)`. */
export function lfo(ctx: BaseAudioContext, rate: number, depth: number, type: OscillatorType = 'sine'): { osc: OscillatorNode; out: GainNode } {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = rate;
  const out = ctx.createGain();
  out.gain.value = depth;
  osc.connect(out);
  osc.start();
  return { osc, out };
}

/* ------------------------------------------------------------------ */
/* Noise buffers                                                       */
/* ------------------------------------------------------------------ */

/** Mono looping noise: white, brown (integrated, low rumble) or vinyl crackle + hiss. */
export function noiseBuffer(ctx: BaseAudioContext, seconds: number, kind: 'white' | 'brown' | 'vinyl'): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'brown') {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else if (kind === 'vinyl') {
      // quiet hiss plus sparse dust clicks of random size, each a tiny decaying burst
      d[i] = w * 0.05;
      if (Math.random() < 7 / ctx.sampleRate) {
        const amp = 0.2 + Math.random() * 0.8;
        const len = 8 + Math.floor(Math.random() * 40);
        for (let j = 0; j < len && i + j < d.length; j++) d[i + j] += (Math.random() * 2 - 1) * amp * (1 - j / len);
      }
    } else d[i] = w;
  }
  return buf;
}

/** Looping buffer source started immediately. */
export function loopSource(ctx: BaseAudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.start(0, Math.random() * buffer.duration);
  return src;
}

/* ------------------------------------------------------------------ */
/* Effects                                                             */
/* ------------------------------------------------------------------ */

/**
 * Generated reverb impulse response: stereo decaying noise. Each channel is
 * independent noise (wide stereo); a one-pole low-pass whose cutoff falls
 * over time makes the tail darker as it decays, like a real room.
 */
export function reverbIR(ctx: BaseAudioContext, seconds: number, decay = 3, brightness = 0.6): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const coef = brightness * (1 - t * 0.9); // high end dies first
      lp += (Math.random() * 2 - 1 - lp) * coef;
      // short fade-in avoids an early click; then exponential decay
      d[i] = lp * Math.pow(1 - t, decay) * Math.min(1, i / (ctx.sampleRate * 0.01));
    }
  }
  return buf;
}

export interface FX { input: AudioNode; output: AudioNode }

/**
 * Stereo chorus: the dry signal plus two short delay lines (~12–20 ms) whose
 * delay times are wobbled by slow LFOs, panned left and right.
 */
export function chorus(ctx: BaseAudioContext, rate = 0.35, depthMs = 3.5): FX & { lfos: OscillatorNode[] } {
  const input = ctx.createGain();
  const output = ctx.createGain();
  input.connect(output);
  const lfos: OscillatorNode[] = [];
  [[-0.8, 0.013, rate], [0.8, 0.019, rate * 1.37]].forEach(([pan, base, r]) => {
    const dl = ctx.createDelay(0.05);
    dl.delayTime.value = base;
    const mod = lfo(ctx, r, depthMs / 1000);
    mod.out.connect(dl.delayTime);
    lfos.push(mod.osc);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    const g = ctx.createGain();
    g.gain.value = 0.7;
    input.connect(dl).connect(g).connect(p).connect(output);
  });
  return { input, output, lfos };
}

/** Feedback delay with a low-pass in the loop (each repeat gets darker). */
export function tapeDelay(ctx: BaseAudioContext, time: number, feedback: number, tone = 2500): FX & { delay: DelayNode } {
  const input = ctx.createGain();
  const delay = ctx.createDelay(4);
  delay.delayTime.value = time;
  const fb = ctx.createGain();
  fb.gain.value = feedback;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = tone;
  input.connect(delay);
  delay.connect(lp).connect(fb).connect(delay);
  return { input, output: lp, delay };
}

/* ------------------------------------------------------------------ */
/* Voices                                                              */
/* ------------------------------------------------------------------ */

export interface FMOptions {
  /** Modulator : carrier frequency ratio. 1 = warm e-piano, 3.5 / 7 = bell / glass. */
  ratio: number;
  /** Peak modulation index (how bright the attack is). */
  index: number;
  /** Seconds until the note has (nearly) died out. */
  decay: number;
  /** Where the modulation index settles (tine sustain). */
  sustainIndex?: number;
  /** Optional pitch-wobble source (cents) connected to both oscillators' detune. */
  wobble?: AudioNode;
  limiter?: VoiceLimiter;
}

/**
 * 2-operator FM (DX7-style "algorithm 1" in miniature): a sine modulator
 * drives the frequency of a sine carrier. The modulator's depth (index ×
 * modulator frequency, in Hz) decays faster than the carrier's amplitude,
 * so each note starts bright and metallic and mellows into a near-sine —
 * the classic glassy electric-piano / bell sound.
 */
export function fmNote(ctx: BaseAudioContext, out: AudioNode, t: number, freq: number, vel: number, o: FMOptions): void {
  const car = ctx.createOscillator();
  const mod = ctx.createOscillator();
  car.frequency.value = freq;
  mod.frequency.value = freq * o.ratio;
  const modDepth = ctx.createGain();
  const peak = freq * o.ratio * o.index;
  modDepth.gain.setValueAtTime(peak, t);
  modDepth.gain.setTargetAtTime(peak * (o.sustainIndex ?? 0.15) / o.index, t, o.decay * 0.12);
  mod.connect(modDepth).connect(car.frequency);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(vel, t + 0.006);
  amp.gain.setTargetAtTime(0, t + 0.006, o.decay / 4.5);
  car.connect(amp).connect(out);
  if (o.wobble) { o.wobble.connect(car.detune); o.wobble.connect(mod.detune); }

  const end = t + o.decay + 0.1;
  car.start(t); mod.start(t);
  car.stop(end); mod.stop(end);
  o.limiter?.add(amp, end);
  cleanup(car, [car, mod, modDepth, amp]);
}

export interface PadOptions {
  attack: number;
  release: number;
  /** Detune spread between the two oscillators of each note, cents. */
  spread: number;
  types?: [OscillatorType, OscillatorType];
  /** Level of the second oscillator relative to the first. */
  mix?: number;
  wobble?: AudioNode;
}

/**
 * One sustained chord: two oscillators per note (default saw + square, detuned
 * ±spread cents) into one shared envelope. The caller's `out` is normally a
 * shared low-pass filter whose cutoff is swept by an LFO, then a chorus.
 * Consecutive chords overlap by their attack/release, giving smooth changes.
 */
export function padChord(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, freqs: number[], level: number, o: PadOptions): void {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(level, t + o.attack);
  env.gain.setValueAtTime(level, t + Math.max(o.attack, dur));
  env.gain.linearRampToValueAtTime(0, t + Math.max(o.attack, dur) + o.release);
  env.connect(out);
  const end = t + Math.max(o.attack, dur) + o.release + 0.05;
  const [ta, tb] = o.types ?? ['sawtooth', 'square'];
  const per = 1 / Math.sqrt(freqs.length);
  let first: OscillatorNode | null = null;
  const nodes: AudioNode[] = [env];
  for (const f of freqs) {
    for (const [type, det, g] of [[ta, -o.spread, 1], [tb, o.spread, o.mix ?? 0.45]] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f;
      osc.detune.value = det + (Math.random() - 0.5) * 4;
      const og = ctx.createGain();
      og.gain.value = g * per;
      osc.connect(og).connect(env);
      if (o.wobble) o.wobble.connect(osc.detune);
      osc.start(t);
      osc.stop(end);
      nodes.push(osc, og);
      first ??= osc;
    }
  }
  if (first) cleanup(first, nodes);
}

export interface SwellOptions {
  /** Seconds to fade in and out. */
  attack: number;
  release: number;
  /** Low-pass cutoff when quiet and when fullest, Hz: the note opens and closes like a breath. */
  from: number;
  to: number;
  type?: OscillatorType;
  /** Detune between its three oscillators, cents. */
  spread?: number;
  pan?: number;
}

/** One long note without an audible start: three drifting oscillators through a filter of their own. */
export function swell(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, midi: number, level: number, o: SwellOptions): void {
  const hold = Math.max(o.attack, dur - o.release), end = hold + o.release, f = mtof(midi), spread = o.spread ?? 7;
  const lp = ctx.createBiquadFilter(), env = ctx.createGain(), pan = ctx.createStereoPanner(), oscs: OscillatorNode[] = [];
  lp.type = 'lowpass';
  lp.Q.value = 0.8;
  lp.frequency.setValueAtTime(o.from, t);
  lp.frequency.exponentialRampToValueAtTime(o.to, t + o.attack + (hold - o.attack) * 0.5);
  lp.frequency.exponentialRampToValueAtTime(o.from, t + end);
  // eased at both ends, so nothing is heard to begin or stop
  const curve = (up: boolean) => Float32Array.from({ length: 33 }, (_, i) => { const x = up ? i / 32 : 1 - i / 32; return level * x * x * (3 - 2 * x); });
  env.gain.setValueAtTime(0, t);
  env.gain.setValueCurveAtTime(curve(true), t, o.attack);
  env.gain.setValueCurveAtTime(curve(false), t + hold + 0.01, o.release);
  pan.pan.value = o.pan ?? 0;
  for (const d of [-spread, 0, spread]) {
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sawtooth';
    osc.frequency.value = f;
    osc.detune.setValueAtTime(d + (Math.random() - 0.5) * 3, t);
    osc.detune.linearRampToValueAtTime(-d * 0.6 + (Math.random() - 0.5) * 5, t + end);
    osc.connect(lp);
    osc.start(t);
    osc.stop(t + end + 0.1);
    oscs.push(osc);
  }
  lp.connect(env).connect(pan).connect(out);
  cleanup(oscs[0], [...oscs, lp, env, pan]);
}

/**
 * Carillon-style bell: inharmonic sine partials (hum, prime, minor tierce,
 * quint, nominal, ...) each with its own decay. Ported from the original
 * graveyard ambience. `ring` scales the sustain.
 */
export function bell(ctx: BaseAudioContext, out: AudioNode, t: number, f: number, vel: number, ring = 1, limiter?: VoiceLimiter): void {
  // [ratio to strike note, level, decay seconds]
  const partials: [number, number, number][] = [
    [0.5, 0.35, 4.5], // hum
    [1.0, 0.5, 3.2], // prime
    [1.2, 0.3, 2.4], // minor tierce: the characteristic dark carillon colour
    [1.5, 0.12, 1.8], // quint
    [2.0, 0.45, 1.6], // nominal (strike note)
    [2.51, 0.15, 0.9],
    [3.0, 0.1, 0.7],
    [4.07, 0.07, 0.4],
  ];
  const g = ctx.createGain();
  g.gain.value = 0.22 * vel;
  g.connect(out);
  const detune = 1 + (Math.random() - 0.5) * 0.004; // slightly out-of-tune old bells
  let longest: OscillatorNode | null = null;
  let maxEnd = 0;
  const nodes: AudioNode[] = [g];
  for (const [ratio, level, d] of partials) {
    const decay = d * ring;
    const osc = ctx.createOscillator();
    osc.frequency.value = f * ratio * detune;
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0, t);
    pg.gain.linearRampToValueAtTime(level, t + 0.004);
    pg.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(pg).connect(g);
    osc.start(t);
    osc.stop(t + decay + 0.05);
    nodes.push(osc, pg);
    if (t + decay > maxEnd) { maxEnd = t + decay; longest = osc; }
  }
  limiter?.add(g, maxEnd);
  if (longest) cleanup(longest, nodes);
}

/** Filtered noise burst (whooshes, creak grit, wind gusts). */
export function noiseBurst(ctx: BaseAudioContext, out: AudioNode, buffer: AudioBuffer, t: number, dur: number, level: number, filter: BiquadFilterType, f0: number, f1: number, q = 1): void {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const bp = ctx.createBiquadFilter();
  bp.type = filter;
  bp.Q.value = q;
  bp.frequency.setValueAtTime(f0, t);
  bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  src.connect(bp).connect(g).connect(out);
  src.start(t, Math.random() * (buffer.duration - dur - 0.1));
  src.stop(t + dur + 0.05);
  cleanup(src, [src, bp, g]);
}
