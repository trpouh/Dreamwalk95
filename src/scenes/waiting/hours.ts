/**
 * The hour is how high you stand. Only rules, no imports, so they can be tested
 * on their own (tests/waiting-hours.test.ts).
 */
/** Heights of the foot of the hill, the door and the roof, and the hour there: 0 late afternoon, 1 deep night. */
export const FOOT = -3, DOORSTEP = 59, TOP = 113, AT_DOOR = 0.72;
/** The sun is gone from here on; stars begin. */
export const SUNSET = 0.5;
export function hourAt(y: number): number {
  const a = (y - FOOT) / (DOORSTEP - FOOT), b = (y - DOORSTEP) / (TOP - DOORSTEP);
  return a <= 1 ? Math.max(0, a) * AT_DOOR : AT_DOOR + Math.min(1, b) * (1 - AT_DOOR);
}
/** How brightly a lens answers the light, 0..1: only near its own hour. */
export const SPAN = 0.085;
export const glint = (hour: number, own: number): number => Math.max(0, 1 - Math.abs(hour - own) / SPAN);

/** The instrument: lenses to find, a dome to open, stars to hold. */
export const HOLD = 1.5, OPENING = 8;
export class Instrument {
  found: boolean[] = [];
  /** Lenses are in. */
  ready = false;
  /** 0..1: the dome turns and opens. */
  open = 0;
  /** How long each star has been held, in seconds. */
  held: number[] = [];
  private lenses: number;
  private stars: number;
  constructor(lenses: number, stars: number) { this.lenses = lenses; this.stars = stars; this.reset(); }
  reset(): void { this.found = Array<boolean>(this.lenses).fill(false); this.held = Array<number>(this.stars).fill(0); this.ready = false; this.open = 0; }
  get count(): number { return this.found.filter(Boolean).length; }
  get caught(): number { return this.held.filter((h) => h >= HOLD).length; }
  get done(): boolean { return this.caught === this.stars; }
  take(i: number): boolean { if (this.found[i]) return false; this.found[i] = true; return true; }
  fit(): boolean { if (this.ready || this.count < this.lenses) return false; return (this.ready = true); }
  turn(dt: number): void { if (this.ready) this.open = Math.min(1, this.open + dt / OPENING); }
  /** One frame with star `i` in the middle (-1: none). True when it is caught. */
  hold(i: number, dt: number): boolean {
    let got = false;
    this.held.forEach((h, k) => {
      if (h >= HOLD) return;
      if (k === i) { this.held[k] = Math.min(HOLD, h + dt); got = this.held[k] >= HOLD; } else this.held[k] = Math.max(0, h - dt * 0.7);
    });
    return got;
  }
}

/** The other walker keeps this far ahead along the path, and never comes back. */
export const AHEAD = 34;
export function lead(at: number, you: number, dt: number, end: number): number {
  const gap = at - you, speed = gap < AHEAD ? Math.min(9, 1.3 + (AHEAD - gap) * 0.9) : gap < AHEAD + 14 ? 1.1 : 0;
  return Math.min(end, at + speed * dt);
}
