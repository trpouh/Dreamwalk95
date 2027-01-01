/**
 * What has to happen before the ring turns. Only rules, no imports, so they
 * can be tested on their own (tests/drowned-works.test.ts).
 */
export type Trouble = 'vines' | 'glass' | 'none' | 'adrift';
export interface LampState { trouble: Trouble; /** Vines left to pull. */ vines: number; lit: boolean; /** The eye it rests on. */ eye: number }

export const VINES = 4;
/** Seconds a beam has to rest on an eye, and how far off it may be (radians). */
export const HOLD = 1.6, NEAR = 0.035;

export class Works {
  lamps: LampState[] = [];
  eyes: boolean[] = [];
  /** Birds asleep on this eye, until a beam finds them. */
  birds = true;
  carrying = false;
  towing = false;
  private held = 0;
  private troubles: readonly Trouble[];
  private roost: number;

  constructor(troubles: readonly Trouble[], roost: number) { this.troubles = troubles; this.roost = roost; this.reset(); }
  reset(): void {
    this.lamps = this.troubles.map((trouble) => ({ trouble, vines: trouble === 'vines' ? VINES : 0, lit: false, eye: -1 }));
    this.eyes = this.troubles.map(() => false);
    this.birds = true;
    this.carrying = this.towing = false;
    this.held = 0;
  }
  get awake(): number { return this.eyes.filter(Boolean).length; }
  get done(): boolean { return this.awake === this.eyes.length; }
  /** 0..1: how nearly the eye under the beam is awake. */
  get waking(): number { return Math.min(1, this.held / HOLD); }

  pull(i: number): void { const l = this.lamps[i]; if (l.trouble === 'vines' && --l.vines <= 0) l.trouble = 'none'; }
  lift(): boolean { if (this.carrying || !this.lamps.some((l) => l.trouble === 'glass')) return false; this.carrying = true; return true; }
  setGlass(i: number): boolean { const l = this.lamps[i]; if (!this.carrying || l.trouble !== 'glass') return false; this.carrying = false; l.trouble = 'none'; return true; }
  tie(i: number): boolean { if (this.towing || this.lamps[i].trouble !== 'adrift') return false; this.towing = true; return true; }
  untie(): void { this.towing = false; }
  moor(i: number): boolean { if (!this.towing) return false; this.towing = false; this.lamps[i].trouble = 'none'; return true; }
  /** Can be taken hold of and turned. */
  ready(i: number): boolean { return this.lamps[i].trouble === 'none' && this.lamps[i].eye < 0; }

  /** The sleeping eye nearest to where lamp i points, if the beam is on it. `angles`: where each eye lies as seen from the lamp. */
  under(angle: number, angles: readonly number[]): number {
    let best = -1, d = NEAR;
    angles.forEach((a, k) => { const e = Math.abs(a - angle); if (!this.eyes[k] && e < d) { d = e; best = k; } });
    return best;
  }
  /** A beam on eye k (-1: on nothing) for dt seconds. */
  rest(i: number, k: number, dt: number): 'birds' | 'woke' | null {
    if (k < 0) { this.held = 0; return null; }
    if (k === this.roost && this.birds) { this.birds = false; this.held = -1.2; return 'birds'; }
    this.held += dt;
    if (this.held < HOLD) return null;
    this.held = 0;
    this.eyes[k] = true;
    this.lamps[i].eye = k;
    return 'woke';
  }
}
