/**
 * Hearing something in the noise. Your body is the antenna: where you stand and
 * where you point decide how clear it is. Now and then the wall itself speaks
 * and nothing else can be heard. Only rules, no imports, tested by
 * tests/woodpecker-receiver.test.ts.
 */
export interface Spot { x: number; y: number; z: number; dx: number; dz: number }
export type Phase = 'quiet' | 'warning' | 'knocking';
export type Event = 'warning' | 'knocking' | 'over' | 'wiped' | 'recorded';
/** Seconds of quiet, of warning and of knocking; seconds of tape for one recording. */
export const QUIET = 38, WARNING = 5, KNOCKING = 8, TAPE = 7;
/** From here on it can be recorded. */
export const CLEAR = 0.72;
/** Metres at which a signal is half as strong; closer than this you stand in it. */
const REACH = 15, IN = 2.5;
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Receiver {
  got: boolean[] = [];
  /** How much of the tape is full, 0..1, and with what. */
  tape = 0;
  on = -1;
  /** The recording that was finished last. */
  last = -1;
  clock = 0;
  /** What is heard best now: which, how clear 0..1, from which side -1..1, and whether it is above or below. */
  best = -1;
  clear = 0;
  side = 0;
  above = 0;
  private spots: readonly Spot[];
  /** Once the wall has sent something else it never knocks again. */
  silenced = false;

  constructor(spots: readonly Spot[]) { this.spots = spots; this.reset(); }
  reset(): void { this.got = this.spots.map(() => false); this.tape = this.clock = 0; this.on = this.last = -1; this.silenced = false; this.listen(1e9, 0, 0, 0); }

  get count(): number { return this.got.filter(Boolean).length; }
  get phase(): Phase { return this.clock < QUIET || this.silenced ? 'quiet' : this.clock < QUIET + WARNING ? 'warning' : 'knocking'; }

  /** Strength of one signal at a place, turned to `yaw` (0 looks to -z, as the player does), and the side it lies on. */
  strength(i: number, x: number, y: number, z: number, yaw: number): { clear: number; side: number } {
    const s = this.spots[i], ex = s.x - x, ez = s.z - z, flat = Math.hypot(ex, ez), d = Math.hypot(flat, (s.y - y) * 2), near = 1 / (1 + (Math.max(0, d - IN) / REACH) ** 2);
    // far away you turn towards it; once there, the way it hangs in the wire counts
    const here = smooth(8, 3, flat), l = Math.hypot(s.dx, s.dz), tx = (flat > 0.01 ? (ex / flat) * (1 - here) : 0) + (s.dx / l) * here, tz = (flat > 0.01 ? (ez / flat) * (1 - here) : 0) + (s.dz / l) * here, t = Math.hypot(tx, tz) || 1;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), ahead = (tx * fx + tz * fz) / t, right = (tx * -fz + tz * fx) / t;
    return { clear: near * (0.06 + 0.94 * Math.max(0, ahead) ** 1.6), side: right };
  }
  listen(x: number, y: number, z: number, yaw: number): void {
    this.best = -1; this.clear = this.side = this.above = 0;
    this.spots.forEach((s, i) => { if (this.got[i]) return; const h = this.strength(i, x, y, z, yaw); if (h.clear > this.clear) { this.best = i; this.clear = h.clear; this.side = h.side; this.above = Math.hypot(s.x - x, s.z - z) < 16 && Math.abs(s.y - y) > 4 ? Math.sign(s.y - y) : 0; } });
  }

  /** One frame. Returns what happened. */
  tick(dt: number, x: number, y: number, z: number, yaw: number, hold: boolean, shelter: boolean): Event[] {
    const out: Event[] = [], was = this.phase;
    if (!this.silenced) this.clock += dt;
    if (this.clock >= QUIET + WARNING + KNOCKING) { this.clock = 0; out.push('over'); } else if (this.phase !== was) out.push(this.phase as Event);
    this.listen(x, y, z, yaw);
    if (this.phase === 'knocking') {
      if (this.tape > 0 && !shelter) { this.tape = 0; out.push('wiped'); }
      return out;
    }
    if (hold && this.best >= 0 && this.clear >= CLEAR) {
      if (this.on !== this.best) { this.on = this.best; this.tape = 0; }
      this.tape += dt / TAPE;
      if (this.tape >= 1) { this.got[this.last = this.on] = true; this.tape = 0; this.on = -1; out.push('recorded'); }
    }
    return out;
  }
  get ready(): boolean { return this.count === this.spots.length; }
}
