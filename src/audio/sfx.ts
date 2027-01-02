import type { AudioEngine } from './engine';
import { drop } from './instruments';
import { fmNote, noiseBurst } from './synth';

/** One-shot world sounds on the SFX bus: water, doors, footsteps. */

const live = (e: AudioEngine) => (e.ctx && e.ctx.state === 'running' ? e.ctx : null);

/** Filtered noise on the dry bus and, quieter, on the reverb send. */
function burst(e: AudioEngine, delay: number, dur: number, level: number, type: BiquadFilterType, f0: number, f1: number, q: number, wet: number): void {
  const ctx = live(e);
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  noiseBurst(ctx, e.sfxBus, e.white, t, dur, level, type, f0, f1, q);
  if (wet > 0) noiseBurst(ctx, e.sfxWet, e.white, t, dur, level * wet, type, f0, f1, q);
}

/** `size` 0..1: from slipping under to a dive from a height. */
export function splash(e: AudioEngine, size: number): void {
  burst(e, 0, 0.35 + size * 0.5, 0.5 * size, 'lowpass', 3200, 320, 0.8, 0.8);
  burst(e, 0.05, 0.5 + size * 0.7, 0.16 * size, 'bandpass', 1800, 4200, 1.2, 0.8);
}

export function stroke(e: AudioEngine, under: boolean): void {
  burst(e, 0, under ? 0.8 : 0.55, under ? 0.1 : 0.07, 'bandpass', under ? 260 : 700, under ? 520 : 1500, 1.4, 0.6);
}

export function footstep(e: AudioEngine, hard: boolean): void {
  const v = 0.8 + Math.random() * 0.4;
  burst(e, 0, 0.09, 0.2 * v, 'lowpass', (hard ? 900 : 480) * v, 120, 1, hard ? 0.5 : 0.15);
  if (hard) burst(e, 0.015, 0.05, 0.03 * v, 'bandpass', 2600, 1800, 2, 0.5);
}

/** A soap bubble bursting: a tiny wet tick, lower for bigger bubbles. */
export function bubblePop(e: AudioEngine, radius: number): void {
  const ctx = live(e);
  if (!ctx) return;
  burst(e, 0, 0.05, 0.22, 'highpass', 2600, 5200, 0.8, 0.4);
  drop(ctx, e.sfxBus, ctx.currentTime, 0.2 / (0.7 + radius), (Math.random() - 0.5) * 0.5);
}

/** Dry hinges (stick-slip saw through resonances), then a latch click or a slam. */
export function door(e: AudioEngine, opening: boolean): void {
  const ctx = live(e);
  if (!ctx) return;
  const t = ctx.currentTime;
  burst(e, 0, 0.07, 0.25, 'bandpass', 1900, 900, 3, 0.5);
  const dur = opening ? 0.8 : 0.5;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  for (let k = 0; k < dur; k += 0.06) osc.frequency.setValueAtTime(34 + Math.random() * 30 + k * 25, t + 0.08 + k);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 700 + Math.random() * 500;
  bp.Q.value = 7;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t + 0.08);
  g.gain.linearRampToValueAtTime(0.28, t + 0.2);
  g.gain.linearRampToValueAtTime(0, t + 0.08 + dur);
  osc.connect(bp).connect(g);
  g.connect(e.sfxBus);
  g.connect(e.sfxWet);
  osc.start(t + 0.08);
  osc.stop(t + 0.1 + dur);
  osc.onended = () => { osc.disconnect(); bp.disconnect(); g.disconnect(); };
  if (!opening) burst(e, 0.5, 0.22, 0.6, 'lowpass', 500, 70, 1, 0.8);
}

/** A step on a huge sheet of metal: a thud, and the plate ringing after it. */
export function plateStep(e: AudioEngine): void {
  const ctx = live(e);
  if (!ctx) return;
  footstep(e, true);
  const f = 120 + Math.random() * 50;
  fmNote(ctx, e.sfxWet, ctx.currentTime, f, 0.16, { ratio: 2.76, index: 1.1, sustainIndex: 0.1, decay: 1.1 });
  fmNote(ctx, e.sfxBus, ctx.currentTime, f, 0.05, { ratio: 2.76, index: 1.1, sustainIndex: 0.1, decay: 0.5 });
}

/** Heavy sliding door on a rail, ending in a clunk. */
export function slide(e: AudioEngine, seconds: number): void {
  burst(e, 0, seconds, 0.4, 'bandpass', 260, 420, 2.5, 0.8);
  burst(e, 0, seconds, 0.07, 'bandpass', 1700, 2300, 5, 0.8);
  burst(e, seconds * 0.9, 0.3, 0.7, 'lowpass', 420, 60, 1, 0.9);
}

/** Car door. */
export function carDoor(e: AudioEngine): void {
  burst(e, 0, 0.05, 0.2, 'bandpass', 2200, 1200, 2, 0.1);
  burst(e, 0.12, 0.16, 0.7, 'lowpass', 700, 80, 1, 0.2);
}

/** Dry, cold snow giving way under a boot: a soft thump and a creak of grains. */
export function snowStep(e: AudioEngine): void {
  const v = 0.8 + Math.random() * 0.4;
  burst(e, 0, 0.1, 0.13 * v, 'lowpass', 380 * v, 130, 1, 0.1);
  burst(e, 0.02, 0.16, 0.085 * v, 'bandpass', 1500 * v, 2700 * v, 1.6, 0.08);
  burst(e, 0.09, 0.1, 0.04 * v, 'bandpass', 3400 * v, 2300, 2.2, 0.05);
}

/** The station's horn: about eight seconds of a tone low enough to feel. `pitch` 1 is the big one. */
export function hornBlast(e: AudioEngine, pitch: number, level: number): void {
  const ctx = live(e);
  if (!ctx) return;
  const t = ctx.currentTime + 0.05, end = t + 7.5, f = 38.9 / pitch;
  const out = ctx.createGain(), wet = ctx.createGain(), tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.Q.value = 1.2;
  // it opens up as the pressure builds, and sags when the air runs out
  tone.frequency.setValueAtTime(70, t);
  tone.frequency.exponentialRampToValueAtTime(620, t + 1.4);
  tone.frequency.setValueAtTime(620, end - 1.8);
  tone.frequency.exponentialRampToValueAtTime(90, end);
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(0.42 * level, t + 0.7);
  out.gain.setValueAtTime(0.42 * level, end - 1.6);
  out.gain.exponentialRampToValueAtTime(0.0008, end + 0.3);
  wet.gain.value = 0.9;
  tone.connect(out).connect(e.sfxBus);
  out.connect(wet).connect(e.sfxWet);
  const parts: AudioNode[] = [out, wet, tone];
  for (const [ratio, v, cents] of [[1, 0.5, 0], [1, 0.4, 7], [2, 0.3, -5], [3.003, 0.2, 4], [1.498, 0.22, -3], [0.5, 0.4, 0]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = ratio === 0.5 ? 'sine' : 'sawtooth';
    o.detune.value = cents;
    o.frequency.setValueAtTime(f * ratio * 0.93, t);
    o.frequency.exponentialRampToValueAtTime(f * ratio, t + 0.9);
    o.frequency.setValueAtTime(f * ratio, end - 1.4);
    o.frequency.exponentialRampToValueAtTime(f * ratio * 0.9, end + 0.3);
    g.gain.value = v;
    o.connect(g).connect(tone);
    o.start(t);
    o.stop(end + 0.35);
    parts.push(o, g);
    if (parts.length === 5) o.onended = () => parts.forEach((n) => n.disconnect());
  }
  // rushing air, in two overlapping parts: the noise buffer is only 4 s long
  burst(e, 0.1, 3.8, 0.1 * level, 'bandpass', 240, 420, 0.8, 0.6);
  burst(e, 2.6, 3.8, 0.1 * level, 'bandpass', 420, 260, 0.8, 0.6);
}

/** A hoof on turf: a thump with a little earth in it. `speed` in m/s. */
export function hoof(e: AudioEngine, speed: number): void {
  const v = (0.5 + Math.min(1, speed / 14) * 0.7) * (0.8 + Math.random() * 0.4);
  burst(e, 0, 0.09, 0.42 * v, 'lowpass', 260 + Math.random() * 60, 70, 1.2, 0.08);
  burst(e, 0.008, 0.045, 0.06 * v, 'bandpass', 900 + Math.random() * 300, 500, 1.2, 0.05);
}

/** A boot in dry grass. */
export function grassStep(e: AudioEngine): void {
  const v = 0.8 + Math.random() * 0.4;
  burst(e, 0, 0.07, 0.10 * v, 'lowpass', 320, 110, 1, 0.05);
  burst(e, 0.01, 0.13, 0.035 * v, 'bandpass', 3600 * v, 2200, 0.9, 0.03);
}

/** Two fingers in the mouth. */
export function whistle(e: AudioEngine): void {
  const ctx = live(e);
  if (!ctx) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), wet = ctx.createGain();
  o.frequency.setValueAtTime(1500, t);
  o.frequency.exponentialRampToValueAtTime(2300, t + 0.16);
  o.frequency.setValueAtTime(1650, t + 0.26);
  o.frequency.exponentialRampToValueAtTime(2700, t + 0.46);
  o.frequency.exponentialRampToValueAtTime(1900, t + 0.8);
  g.gain.setValueAtTime(0, t);
  for (const [at, v] of [[0.03, 0.09], [0.17, 0.08], [0.21, 0], [0.27, 0], [0.31, 0.10], [0.6, 0.08], [0.82, 0]]) g.gain.linearRampToValueAtTime(v, t + at);
  wet.gain.value = 0.9;
  o.connect(g).connect(e.sfxBus);
  g.connect(wet).connect(e.sfxWet);
  o.start(t);
  o.stop(t + 0.85);
  o.onended = () => { o.disconnect(); g.disconnect(); wet.disconnect(); };
}

/** Cloth taking the wind. */
export function unfurl(e: AudioEngine): void {
  burst(e, 0, 0.34, 0.3, 'bandpass', 420, 1300, 0.8, 0.2);
  burst(e, 0.05, 0.08, 0.2, 'lowpass', 500, 140, 1, 0.1);
}

/** A wing-beat at your heels. */
export function wingBeat(e: AudioEngine): void {
  burst(e, 0, 0.22, 0.34, 'bandpass', 900, 260, 0.9, 0.4);
  burst(e, 0.04, 0.3, 0.06, 'highpass', 3200, 5200, 0.7, 0.6);
}

/** Lightning. `near` 1 is beside you. */
export function thunder(e: AudioEngine, near: number): void {
  burst(e, 0, 0.09, 0.75 * near, 'highpass', 1400, 3600, 0.6, 0.5);
  burst(e, 0.01, 0.6, 0.8 * near, 'lowpass', 2400, 90, 0.8, 0.9);
  burst(e, 0.25, 2.8, 0.45, 'lowpass', 210, 50, 1, 1);
}

/** An owl, once. */
export function hoot(e: AudioEngine, level: number): void {
  const ctx = live(e);
  if (!ctx) return;
  for (const [at, f, len] of [[0, 392, 0.13], [0.24, 372, 0.4]]) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(), wet = ctx.createGain();
    o.frequency.setValueAtTime(f * 0.94, t); o.frequency.linearRampToValueAtTime(f, t + 0.05); o.frequency.linearRampToValueAtTime(f * 0.93, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * level, t + 0.04); g.gain.linearRampToValueAtTime(0, t + len);
    wet.gain.value = 1.2;
    o.connect(g).connect(e.sfxBus); g.connect(wet).connect(e.sfxWet);
    o.start(t); o.stop(t + len + 0.02);
    o.onended = () => { o.disconnect(); g.disconnect(); wet.disconnect(); };
  }
}
