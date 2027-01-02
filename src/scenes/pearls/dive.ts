/**
 * The rules of the dive: breath, oysters, and who has which pearl. No imports, so
 * they can be tested on their own (tests/pearls-dive.test.ts).
 */
export type Pearl = 'bed' | 'carried' | 'home';
export const PEARLS = 5;

export class Breath {
  /** Seconds below without hurry. */
  static readonly FULL = 15;
  left = Breath.FULL;
  reset(): void { this.left = Breath.FULL; }
  get share(): number { return this.left / Breath.FULL; }
  /** Returns true in the moment it runs out. Hurry costs breath; a diving stone saves it. */
  tick(dt: number, under: boolean, hurry: boolean, sinking = false): boolean {
    if (!under) { this.left = Math.min(Breath.FULL, this.left + dt * 9); return false; }
    const before = this.left;
    this.left = Math.max(0, before - dt * (sinking ? 0.5 : hurry ? 1.6 : 1));
    return before > 0 && this.left === 0;
  }
}

export class Catch {
  state: Pearl[] = [];
  /** How far each oyster is open, 0..1. */
  open: number[] = [];
  /** The necklace: on its way to her once all five are strung. */
  necklace: 'none' | 'strung' | 'carried' | 'given' = 'none';
  constructor() { this.reset(); }
  reset(): void { this.state = Array.from({ length: PEARLS }, () => 'bed'); this.open = Array.from({ length: PEARLS }, () => 0); this.necklace = 'none'; }
  count(s: Pearl): number { return this.state.filter((p) => p === s).length; }
  /** Oysters open slowly while she sings, and shut quickly when she stops. */
  tick(dt: number, singing: boolean): void { for (let i = 0; i < PEARLS; i++) this.open[i] = Math.min(1, Math.max(0, this.open[i] + (singing ? dt / 2.2 : -dt / 0.7))); }
  canTake(i: number): boolean { return this.state[i] === 'bed' && this.open[i] > 0.55; }
  take(i: number): boolean { if (!this.canTake(i)) return false; this.state[i] = 'carried'; return true; }
  /** Out of breath: what you held sinks back to where it was. */
  lose(): number { const n = this.count('carried'); this.state = this.state.map((s) => (s === 'carried' ? 'bed' : s)); return n; }
  /** Lays everything you carry into the shell. */
  bring(): number[] {
    const got = this.state.flatMap((s, i) => (s === 'carried' ? [i] : []));
    for (const i of got) this.state[i] = 'home';
    if (this.count('home') === PEARLS && this.necklace === 'none') this.necklace = 'strung';
    return got;
  }
  lift(): boolean { if (this.necklace !== 'strung') return false; this.necklace = 'carried'; return true; }
  give(): boolean { if (this.necklace !== 'carried') return false; this.necklace = 'given'; return true; }
}
