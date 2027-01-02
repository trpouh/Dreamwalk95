/**
 * Three bowls, two kinds of weather. Only rules, no imports, so they can be
 * tested on their own (tests/rain-bowls.test.ts). In the rain things can be
 * moved and bowls fill, but nobody would hear them; in the quiet they ring, but
 * nothing can be moved.
 */
/** Seconds of rain that fill a bowl. */
export const FILL = 12;
export type Use = 'turn' | 'take' | 'put' | 'strike' | 'none';
/** Why nothing can be done with a bowl. */
export type Why = 'filling' | 'dry' | 'loud' | 'fixed' | 'empty' | 'rung' | 'none';
export interface Bowl { x: number; z: number; up: boolean; fill: number; rung: boolean; sheltered: boolean; held: boolean }

export class Bowls {
  all: Bowl[] = [];
  raining = true;
  /** Through the gate once more after the third note. */
  done = false;
  private at: readonly { x: number; z: number }[];
  constructor(at: readonly { x: number; z: number }[]) { this.at = at; this.reset(); }
  /** The first two lie face down; the third stands, but where no rain falls. */
  reset(): void { this.all = this.at.map((p, i) => ({ x: p.x, z: p.z, up: i === 2, fill: 0, rung: false, sheltered: i === 2, held: false })); this.raining = true; this.done = false; }

  get rung(): number { return this.all.filter((b) => b.rung).length; }
  get held(): number { return this.all.findIndex((b) => b.held); }
  /** What can be done with bowl i now. */
  use(i: number): Use {
    const b = this.all[i];
    if (this.done) return 'none';
    if (b.held) return 'put';
    if (!this.raining) return b.fill >= 1 && !b.rung ? 'strike' : 'none';
    if (!b.up) return 'turn';
    return b.sheltered ? 'take' : 'none';
  }
  why(i: number): Why {
    const b = this.all[i];
    if (this.done || this.use(i) !== 'none') return 'none';
    if (b.rung) return 'rung';
    if (this.raining) return b.fill >= 1 ? 'loud' : 'filling';
    return !b.up || b.sheltered ? 'fixed' : 'empty';
  }
  turn(i: number): boolean { if (this.use(i) !== 'turn') return false; this.all[i].up = true; return true; }
  take(i: number): boolean { if (this.use(i) !== 'take') return false; this.all[i].held = true; return true; }
  /** Sets down what you carry. */
  put(x: number, z: number, sheltered: boolean): boolean {
    const b = this.all[this.held];
    if (!b || !this.raining) return false;
    Object.assign(b, { x, z, sheltered, held: false });
    return true;
  }
  strike(i: number): boolean { if (this.use(i) !== 'strike') return false; this.all[i].rung = true; return true; }
  /** Through the gate. What you carry stays behind, at (x, z). Returns true the last time. */
  cross(x: number, z: number): boolean {
    if (this.done) return false;
    if (this.raining) this.put(x, z, false);
    this.raining = !this.raining;
    if (this.raining && this.rung === this.all.length) { this.done = true; return true; }
    return false;
  }
  /** One frame. Returns the bowl that has just become full, or -1. */
  tick(dt: number): number {
    let full = -1;
    if (this.raining && !this.done) this.all.forEach((b, i) => {
      if (!b.up || b.held || b.sheltered || b.fill >= 1) return;
      b.fill = Math.min(1, b.fill + dt / FILL);
      if (b.fill >= 1) full = i;
    });
    return full;
  }
}
