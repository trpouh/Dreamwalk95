/**
 * What the five want back, and how their things behave. Only rules, no imports,
 * so they can be tested on their own (tests/olympus-gods.test.ts).
 */
export const HERMES = 0, ATHENA = 1, APOLLO = 2, POSEIDON = 3, ZEUS = 4;
export type State = 'lost' | 'carried' | 'home';

export class Gods {
  state: State[] = [];
  seated = false;
  constructor() { this.reset(); }
  reset(): void { this.state = Array.from({ length: 5 }, () => 'lost'); this.seated = false; }
  get home(): number { return this.state.filter((s) => s === 'home').length; }
  /** His sandals carry you from the moment you put them on, and he does not ask for them back. */
  get winged(): boolean { return this.state[HERMES] !== 'lost'; }
  /** The stones rise once the other four are there. */
  get risen(): boolean { return this.state.every((s, i) => i === ZEUS || s === 'home'); }
  take(i: number): boolean { if (this.state[i] !== 'lost' || (i === ZEUS && !this.risen)) return false; this.state[i] = 'carried'; return true; }
  give(i: number): boolean { if (this.state[i] !== 'carried') return false; this.state[i] = 'home'; return true; }
  sit(): boolean { if (this.home < 5 || this.seated) return false; this.seated = true; return true; }
}

/** The owl looks at you, looks away, and looks again. Whoever moves while she looks loses her. */
export class Owl {
  static readonly LOOKS = 2.0;
  static readonly AWAY = 3.1;
  /** A moment to stop in, after she has turned her head. */
  static readonly GRACE = 0.45;
  perch = 0;
  private clock = 0;
  private perches: number;
  constructor(perches: number) { this.perches = perches; }
  reset(): void { this.perch = this.clock = 0; }
  get looking(): boolean { return this.clock >= Owl.AWAY; }
  /** Returns true when she flies to her next perch. */
  tick(dt: number, near: boolean, moving: boolean): boolean {
    this.clock = (this.clock + dt) % (Owl.AWAY + Owl.LOOKS);
    if (!near || !moving || this.clock < Owl.AWAY + Owl.GRACE) return false;
    this.perch = (this.perch + 1) % this.perches;
    this.clock = 0;
    return true;
  }
}

/** Lightning on the roof: it marks a place, waits, and strikes there. Whoever keeps going is never hit. */
export class Storm {
  static readonly WARN = 1.15;
  static readonly REST = 0.75;
  static readonly REACH = 2.6;
  at: [number, number] | null = null;
  private clock = 0;
  reset(): void { this.at = null; this.clock = 0; }
  /** 0..1 while a place is marked. */
  get charge(): number { return this.at ? this.clock / Storm.WARN : 0; }
  /** Returns the place where it strikes, in the moment it does. */
  tick(dt: number, over: boolean, x: number, z: number): [number, number] | null {
    if (!over) { this.reset(); return null; }
    this.clock += dt;
    if (!this.at) { if (this.clock >= Storm.REST) { this.at = [x, z]; this.clock = 0; } return null; }
    if (this.clock < Storm.WARN) return null;
    const hit = this.at;
    this.at = null; this.clock = 0;
    return hit;
  }
}
