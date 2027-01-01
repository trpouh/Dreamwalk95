/**
 * What it takes to turn off a waterfall. Only rules, no imports, so they can
 * be tested on their own (tests/spillway-gates.test.ts).
 */
export type Trouble = 'none' | 'power' | 'wheel' | 'flood';
/** Seconds of turning that close a gate, and how fast an unfinished wheel creeps back. */
export const TURN = 5, CREEP = 0.06;
/** How much of the water one gate holds back. What is left needs the lever. */
export const SHARE = 0.19;

export class Gates {
  turned: number[] = [];
  power = false;
  wheel: 'hung' | 'carried' | 'set' = 'hung';
  pulled = false;
  private troubles: readonly Trouble[];

  constructor(troubles: readonly Trouble[]) { this.troubles = troubles; this.reset(); }
  reset(): void { this.turned = this.troubles.map(() => 0); this.power = this.pulled = false; this.wheel = 'hung'; }

  isClosed(i: number): boolean { return this.turned[i] >= 1; }
  get closed(): number { return this.turned.filter((t) => t >= 1).length; }
  /** The burst pipe bars the way until only its own gate is left. */
  get flooded(): boolean { return this.closed < this.turned.length - 1; }
  /** Why gate i cannot be turned: 'none' if it can. */
  trouble(i: number): Trouble {
    const t = this.troubles[i];
    if (t === 'power') return this.power ? 'none' : t;
    if (t === 'wheel') return this.wheel === 'set' ? 'none' : t;
    if (t === 'flood') return this.flooded ? t : 'none';
    return 'none';
  }
  switchOn(): boolean { if (this.power) return false; this.power = true; return true; }
  take(): boolean { if (this.wheel !== 'hung') return false; this.wheel = 'carried'; return true; }
  setWheel(i: number): boolean { if (this.wheel !== 'carried' || this.troubles[i] !== 'wheel') return false; this.wheel = 'set'; return true; }

  /** One frame. `hands` is the gate being turned, or -1. Returns true when it shuts. */
  work(hands: number, dt: number): boolean {
    let shut = false;
    this.turned.forEach((t, i) => {
      if (t >= 1) return;
      if (i === hands && this.trouble(i) === 'none') { this.turned[i] = Math.min(1, t + dt / TURN); shut = this.turned[i] >= 1; } else this.turned[i] = Math.max(0, t - dt * CREEP);
    });
    return shut;
  }
  /** The lever in the station moves only once all gates are shut. */
  get armed(): boolean { return this.closed === this.turned.length && !this.pulled; }
  pull(): boolean { if (!this.armed) return false; this.pulled = true; return true; }
  /** 1 all of it, 0 none. */
  get flow(): number { return this.pulled ? 0 : 1 - SHARE * this.turned.reduce((a, b) => a + b, 0); }
}
