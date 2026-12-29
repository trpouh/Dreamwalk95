import type { AudioEngine } from '../../audio/engine';
import { bell, noiseBurst } from '../../audio/synth';

/** Paper, leather and wood. */

function burst(e: AudioEngine, delay: number, dur: number, level: number, type: BiquadFilterType, f0: number, f1: number, q: number, wet: number): void {
  const ctx = e.ctx;
  if (!ctx || ctx.state !== 'running') return;
  noiseBurst(ctx, e.sfxBus, e.white, ctx.currentTime + delay, dur, level, type, f0, f1, q);
  if (wet) noiseBurst(ctx, e.sfxWet, e.white, ctx.currentTime + delay, dur, level * wet, type, f0, f1, q);
}

export function pageTurn(e: AudioEngine): void {
  const v = 0.85 + Math.random() * 0.3;
  burst(e, 0, 0.16, 0.05, 'bandpass', 2400 * v, 5200, 0.9, 0.4);
  burst(e, 0.12, 0.34, 0.09, 'bandpass', 5200 * v, 1500, 0.7, 0.5);
  burst(e, 0.42, 0.09, 0.09, 'bandpass', 1500, 600, 1, 0.5);
}
/** A heavy book falling shut. */
export function bookClose(e: AudioEngine, delay = 0): void {
  burst(e, delay, 0.2, 0.05, 'bandpass', 3000, 900, 0.8, 0.4);
  burst(e, delay + 0.16, 0.16, 0.5, 'lowpass', 420, 80, 1, 1);
  burst(e, delay + 0.16, 0.05, 0.12, 'bandpass', 1400, 700, 1.4, 0.7);
}
export function bookOpen(e: AudioEngine): void {
  burst(e, 0, 0.12, 0.1, 'bandpass', 700, 1300, 2, 0.5);
  burst(e, 0.1, 0.3, 0.05, 'bandpass', 1500, 3800, 0.8, 0.4);
}
/** Leather sliding along a wooden board, in or out. */
export function shelfSlide(e: AudioEngine, into: boolean): void {
  burst(e, 0, 0.42, 0.11, 'bandpass', into ? 1100 : 600, into ? 420 : 1200, 1.6, 0.6);
  if (into) burst(e, 0.4, 0.14, 0.4, 'lowpass', 360, 90, 1, 1);
}
export function sit(e: AudioEngine): void {
  burst(e, 0, 0.4, 0.07, 'lowpass', 900, 220, 0.8, 0.3);
  burst(e, 0.22, 0.2, 0.12, 'lowpass', 260, 120, 1, 0.3);
}
/** The library answering: soft bells climbing out of reach. */
export function ripple(e: AudioEngine): void {
  const ctx = e.ctx;
  if (!ctx || ctx.state !== 'running') return;
  const scale = [0, 4, 7, 11, 14, 16, 19, 23, 26, 28, 31, 35];
  scale.forEach((s, i) => {
    const t = ctx.currentTime + 0.15 + i * 0.3 + Math.random() * 0.06, f = 174.6 * 2 ** (s / 12);
    bell(ctx, e.sfxWet, t, f, 0.16 * (1 - i * 0.045), 1.6);
    bell(ctx, e.sfxBus, t, f, 0.045 * (1 - i * 0.045), 1.2);
  });
}
