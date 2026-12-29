/**
 * The rules of the hollow, without anything to look at: how much of the
 * mycelium's attention you have, being caught, and the traces you have read.
 */

export type Ground = 'moss' | 'stone' | 'house' | 'hall';
export interface Doing { lantern: boolean; speed: number; ground: Ground }

/** Seconds to go from unnoticed to surrounded, or back. */
const LAMP = 25, RUN = 20, CALM = 12;
/** How long you can stay surrounded. */
const GRASP = 1.5;
/** Traces needed before the hall opens. */
export const NEEDED = 3;

export class Hunt {
  attention = 0;
  /** Seconds spent surrounded. */
  held = 0;
  readonly read = new Set<number>();
  /** The hall's secret is known: nothing hunts any more. */
  over = false;

  get open(): boolean { return this.read.size >= NEEDED; }

  reset(): void {
    this.attention = this.held = 0;
    this.read.clear();
    this.over = false;
  }

  /** Advances the rules. Returns true at the moment you are caught. */
  step(dt: number, d: Doing): boolean {
    if (this.over || d.ground === 'hall') {
      this.attention = Math.max(0, this.attention - dt / 3);
      this.held = 0;
      return false;
    }
    const safe = d.ground !== 'moss';
    let rate = 0;
    if (safe) rate = d.lantern ? 0 : -1 / CALM;
    else {
      if (d.lantern) rate += 1 / LAMP;
      if (d.speed > 4.4) rate += 1 / RUN;
      if (!rate && d.speed < 0.4) rate = -1 / CALM;
    }
    this.attention = Math.min(1, Math.max(0, this.attention + rate * dt));
    this.held = !safe && this.attention >= 1 ? this.held + dt : 0;
    if (this.held < GRASP) return false;
    this.attention = this.held = 0;
    return true;
  }
}
