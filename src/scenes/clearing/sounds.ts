import type { AudioEngine } from '../../audio/engine';
import { fmNote, noiseBurst } from '../../audio/synth';

/** The wood's own sounds: needles, soft grass, tired branches, birds. */

const live = (e: AudioEngine) => (e.ctx && e.ctx.state === 'running' ? e.ctx : null);

function puff(e: AudioEngine, delay: number, dur: number, level: number, type: BiquadFilterType, f0: number, f1: number, q: number, wet = 0): void {
  const ctx = live(e);
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  noiseBurst(ctx, e.sfxBus, e.white, t, dur, level, type, f0, f1, q);
  if (wet) noiseBurst(ctx, e.sfxWet, e.white, t, dur, level * wet, type, f0, f1, q);
}

/** Grass underfoot, or needles on a branch. */
export function step(e: AudioEngine, needles: boolean): void {
  const v = 0.8 + Math.random() * 0.4;
  puff(e, 0, 0.08, 0.1 * v, 'lowpass', (needles ? 700 : 420) * v, 140, 1);
  puff(e, 0.01, 0.09, 0.035 * v, 'bandpass', (needles ? 3600 : 2300) * v, 1700, 1.2);
}
export function jump(e: AudioEngine): void { puff(e, 0, 0.16, 0.06, 'bandpass', 900, 2600, 1.4, 0.2); }
export function rustle(e: AudioEngine, size = 1): void {
  puff(e, 0, 0.22 + size * 0.2, 0.11 * size, 'bandpass', 3100, 1500, 0.9, 0.3);
  puff(e, 0.06, 0.2 + size * 0.2, 0.06 * size, 'bandpass', 4600, 2600, 1.4, 0.3);
}
/** A long fall ends in deep grass. */
export function softLanding(e: AudioEngine): void {
  puff(e, 0, 0.3, 0.3, 'lowpass', 520, 90, 0.8, 0.3);
  rustle(e, 1.3);
}
/** A shaded bough begins to give. */
export function creak(e: AudioEngine, last = false): void {
  const ctx = live(e);
  if (!ctx) return;
  const t = ctx.currentTime, dur = last ? 0.3 : 0.55;
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth';
  for (let k = 0; k < dur; k += 0.05) o.frequency.setValueAtTime(30 + Math.random() * 26 + k * (last ? 90 : 20), t + k);
  f.type = 'bandpass';
  f.frequency.value = 520 + Math.random() * 260;
  f.Q.value = 6;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(last ? 0.2 : 0.1, t + 0.07);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(f).connect(g);
  g.connect(e.sfxBus);
  g.connect(e.sfxWet);
  o.start(t);
  o.stop(t + dur + 0.02);
  o.onended = () => { o.disconnect(); f.disconnect(); g.disconnect(); };
}
/** A few whistled notes that slide, from somewhere left or right. */
export function chirp(e: AudioEngine, level = 0.06, notes = 3 + Math.floor(Math.random() * 3)): void {
  const ctx = live(e);
  if (!ctx) return;
  const pan = ctx.createStereoPanner();
  pan.pan.value = Math.random() * 1.6 - 0.8;
  pan.connect(e.sfxBus);
  pan.connect(e.sfxWet);
  let t = ctx.currentTime + 0.02;
  const base = 2300 + Math.random() * 1500;
  let last: OscillatorNode | null = null;
  for (let i = 0; i < notes; i++) {
    const o = ctx.createOscillator(), g = ctx.createGain(), d = 0.06 + Math.random() * 0.09;
    const f = base * (0.85 + Math.random() * 0.45);
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.5 ? 1.3 : 0.8), t + d);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0005, t + d);
    o.connect(g).connect(pan);
    o.start(t);
    o.stop(t + d + 0.02);
    o.onended = () => { o.disconnect(); g.disconnect(); };
    last = o;
    t += d + 0.03 + Math.random() * 0.09;
  }
  const end = last!, clean = end.onended;
  end.onended = (ev) => { clean?.call(end, ev); pan.disconnect(); };
}
export function owlCall(e: AudioEngine): void {
  const ctx = live(e);
  if (!ctx) return;
  [[0, 0.32], [0.55, 0.16], [0.78, 0.6]].forEach(([at, d]) => {
    const t = ctx.currentTime + 0.25 + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(370, t);
    o.frequency.linearRampToValueAtTime(345, t + d);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.06);
    g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(g);
    g.connect(e.sfxBus);
    g.connect(e.sfxWet);
    o.start(t);
    o.stop(t + d + 0.02);
    o.onended = () => { o.disconnect(); g.disconnect(); };
  });
}
export function knock(e: AudioEngine): void {
  const ctx = live(e);
  if (!ctx) return;
  for (const d of [0, 0.14]) fmNote(ctx, e.sfxBus, ctx.currentTime + d, 210, 0.3, { ratio: 1.7, index: 1.6, sustainIndex: 0.1, decay: 0.12 });
}
/** Between stations. */
export function dial(e: AudioEngine): void {
  puff(e, 0, 0.5, 0.09, 'bandpass', 900, 3400, 5);
  puff(e, 0.35, 0.35, 0.07, 'bandpass', 2900, 1200, 6);
}
export function flap(e: AudioEngine): void { for (let i = 0; i < 6; i++) puff(e, i * 0.11, 0.09, 0.08 * (1 - i / 8), 'bandpass', 900, 500, 1.2, 0.3); }
