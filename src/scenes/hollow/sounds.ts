import type { AudioEngine } from '../../audio/engine';
import { fmNote, mtof, noiseBurst } from '../../audio/synth';

/** One-shot sounds of the hollow, on the effects bus. */

const live = (e: AudioEngine) => (e.ctx && e.ctx.state === 'running' && e.events ? e.ctx : null);

function burst(e: AudioEngine, delay: number, dur: number, level: number, type: BiquadFilterType, f0: number, f1: number, q: number, wet: number): void {
  const ctx = live(e);
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  noiseBurst(ctx, e.sfxBus, e.white, t, dur, level, type, f0, f1, q);
  if (wet) noiseBurst(ctx, e.sfxWet, e.white, t, dur, level * wet, type, f0, f1, q);
}

/** Wet moss: a soft press, then water squeezed out. */
export function mossStep(e: AudioEngine): void {
  const v = 0.8 + Math.random() * 0.4;
  burst(e, 0, 0.13, 0.17 * v, 'lowpass', 300 * v, 90, 1, 0.1);
  burst(e, 0.04, 0.12, 0.028 * v, 'bandpass', 900 * v, 1900 * v, 2.5, 0.1);
  if (Math.random() < 0.35) burst(e, 0.1, 0.06, 0.02, 'bandpass', 2600, 1500, 5, 0.3);
}

export function lanternClick(e: AudioEngine, on: boolean): void {
  burst(e, 0, 0.03, 0.22, 'bandpass', on ? 2900 : 2100, 1400, 4, 0.2);
  burst(e, 0.045, 0.03, 0.14, 'bandpass', 1500, 900, 4, 0.2);
  if (on) burst(e, 0.06, 0.4, 0.05, 'bandpass', 420, 900, 1.2, 0.3);
}

/** Threads pushing through moss: tiny tearing ticks. */
export function creep(e: AudioEngine, near: number): void {
  for (let i = 0; i < 3 + near * 5; i++) burst(e, Math.random() * 0.5, 0.02 + Math.random() * 0.03, 0.03 + 0.06 * near, 'bandpass', 1400 + Math.random() * 3400, 900, 6, 0.5);
}

export function breathe(e: AudioEngine, out: boolean, level: number): void {
  burst(e, 0, out ? 1.3 : 0.95, 0.05 * level, 'bandpass', out ? 760 : 480, out ? 380 : 980, 1.4, 0.05);
  burst(e, 0, out ? 1.2 : 0.9, 0.02 * level, 'bandpass', out ? 2100 : 1500, out ? 1200 : 2600, 2, 0);
}

/** A trace gives up its words. */
export function reveal(e: AudioEngine): void {
  const ctx = live(e);
  if (!ctx) return;
  [62, 69, 76].forEach((m, i) => fmNote(ctx, i ? e.sfxWet : e.sfxBus, ctx.currentTime + i * 0.16, mtof(m), 0.09, { ratio: 3.5, index: 0.7, sustainIndex: 0.05, decay: 2.6 }));
}

export function seized(e: AudioEngine): void {
  const ctx = live(e);
  if (!ctx) return;
  for (let i = 0; i < 4; i++) creep(e, 1);
  burst(e, 0, 2.2, 0.3, 'lowpass', 160, 700, 1.4, 0.8);
  for (const m of [26, 32, 33]) fmNote(ctx, e.sfxBus, ctx.currentTime, mtof(m), 0.24, { ratio: 1.41, index: 2.4, sustainIndex: 0.6, decay: 3.4 });
}

/** The curtain draws aside. */
export function part(e: AudioEngine): void {
  burst(e, 0, 2.6, 0.13, 'bandpass', 300, 1300, 1.5, 0.9);
  for (let i = 0; i < 9; i++) burst(e, i * 0.24 + Math.random() * 0.1, 0.06, 0.06, 'bandpass', 700 + Math.random() * 900, 500, 5, 0.8);
}
