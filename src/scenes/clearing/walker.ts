import { input } from '../../core/input';
import { clamp } from '../../core/noise';
import { BOUGHS, GATES, LIMITS, groundY, type BoughDef, type Gate, type Row } from './level';
import type { Light } from './light';
import type { Pose } from './sprites';

/** The figure in red: running, jumping, and boughs that give way in the shade. */

const RUN = 74, FAST = 104, JUMP = 194, GRAVITY = 540, FALL = 235;
/** Grace after stepping off an edge, and before landing, in which Space still jumps. */
const COYOTE = 0.11, BUFFER = 0.13;
/** Boughs this far above the feet can still be grabbed. */
const GRAB = 10;
/** Shaded boughs sink this far, then let go. */
const SAG = 20, SAG_SPEED = 6.5;

export class Bough {
  sag = 0;
  /** Eased 0..1, for drawing. */
  lit = 0;
  sunny = false;
  /** Seconds until it carries again. */
  tired = 0;
  shake = 0;
  constructor(readonly def: BoughDef) {}
  get y(): number { return this.def.y + this.sag; }
}

export type WalkerEvent = 'step' | 'jump' | 'land' | 'soft' | 'grab' | 'gate' | 'creak' | 'letgo' | 'rustle';

export class Walker {
  x = 0; y = 0; vx = 0; vy = 0;
  row: Row = 0;
  face: 1 | -1 = 1;
  pose: Pose = 'lie';
  frame = 0;
  bough: Bough | null = null;
  grounded = true;
  /** 0 up and about, 1 lying, 2 sitting; -1 getting up. */
  rest: -1 | 0 | 1 | 2 = 1;
  /** Seconds in the current rest. */
  resting = 0;
  readonly boughs = BOUGHS.map((d) => new Bough(d));
  on: (e: WalkerEvent, strength?: number) => void = () => {};

  private coyote = 0;
  private buffer = 0;
  private drop = 0;
  private stride = 0;
  private landed = 0;
  private climb = 0;
  private climbFrom = 0;
  private hop: { t: number; x0: number; y0: number; gate: Gate } | null = null;
  private held = new Set<string>();
  private t = 0;

  constructor(private light: Light) {}

  reset(x: number): void {
    Object.assign(this, { x, y: groundY(0, x), vx: 0, vy: 0, row: 0, face: 1, pose: 'lie', bough: null, grounded: true, rest: 1, resting: 0, coyote: 0, buffer: 0, drop: 0, climb: 0, hop: null, landed: 0 });
    for (const b of this.boughs) b.sag = b.tired = b.shake = 0;
  }

  /** How far a step between rows has come, 0..1 (1 when not stepping). */
  get hopping(): { from: Row; to: Row; t: number } | null {
    return this.hop ? { from: this.hop.gate.row, to: this.hop.gate.to, t: this.hop.t } : null;
  }

  gate(): Gate | null {
    if (!this.grounded || this.rest || this.hop) return null;
    return GATES.find((g) => g.row === this.row && Math.abs(g.x - this.x) < g.reach && (g.y > 100 ? !this.bough : !!this.bough && Math.abs(this.bough.def.y - g.y) < 1)) ?? null;
  }

  lie(kind: 1 | 2): void { this.rest = kind; this.resting = 0; this.vx = 0; }

  update(dt: number, active: boolean): void {
    this.t += dt;
    for (const b of this.boughs) this.updateBough(b, dt);
    const k = active ? input.keys : null;
    const down = (...c: string[]) => !!k && c.some((q) => k.has(q));
    const pressed = (name: string, ...c: string[]) => {
      const d = down(...c), was = this.held.has(name);
      if (d) this.held.add(name); else this.held.delete(name);
      return d && !was;
    };
    const move = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0);
    const jump = pressed('jump', 'Space'), up = pressed('up', 'KeyW', 'ArrowUp'), low = pressed('down', 'KeyS', 'ArrowDown');

    if (this.rest) {
      this.resting += dt;
      if (this.rest > 0 && this.resting > 0.5 && (move || jump || up)) { this.on('rustle'); this.rest = this.rest === 1 ? -1 : 0; this.resting = 0; }
      if (this.rest === -1 && this.resting > 0.6) this.rest = 0;
      if (this.bough) this.y = this.bough.y;
      this.pose = this.rest === 1 ? (this.bough ? 'rest' : 'lie') : this.rest === 2 ? 'sit' : 'prop';
      this.frame = this.rest === 1 ? (this.t % 4 < 1.9 ? 1 : 0) : 0;
      if (this.rest) return;
    }
    if (this.hop) { this.updateHop(dt); return; }
    if (this.climb > 0) { this.updateClimb(dt); return; }

    const gate = up ? this.gate() : null;
    if (gate) {
      this.hop = { t: 0, x0: this.x, y0: this.y, gate };
      this.grounded = false;
      this.bough = null;
      this.on('gate');
      return;
    }

    // running: quick to start on the ground, steerable in the air
    const top = down('ShiftLeft', 'ShiftRight') ? FAST : RUN;
    const rate = this.grounded ? (move ? 11 : 15) : move ? 6.5 : 2;
    this.vx += (move * top - this.vx) * (1 - Math.exp(-rate * dt));
    if (Math.abs(this.vx) < 2 && !move) this.vx = 0;
    if (move) this.face = move as 1 | -1;

    this.coyote = this.grounded ? COYOTE : this.coyote - dt;
    this.buffer = jump ? BUFFER : this.buffer - dt;
    this.drop -= dt;
    if (low && this.bough && this.grounded) {
      this.drop = 0.22;
      this.grounded = false;
      this.bough.shake = 1;
      this.bough = null;
      this.coyote = 0;
      this.y += 2;
      this.vy = 30;
      this.on('rustle');
    }
    if (this.buffer > 0 && this.coyote > 0) {
      this.vy = -JUMP;
      this.buffer = this.coyote = 0;
      this.grounded = false;
      if (this.bough) this.bough.shake = 0.7;
      this.bough = null;
      this.on('jump');
    }
    // letting go of Space early makes a smaller jump; the top of the arc floats a little
    const floaty = Math.abs(this.vy) < 40 && down('Space') ? 0.6 : 1;
    if (this.vy < -60 && !down('Space')) this.vy += GRAVITY * 1.7 * dt;
    const [lo, hi] = LIMITS[this.row];
    const oldX = this.x, oldY = this.y;
    this.x = clamp(this.x + this.vx * dt, lo, hi);
    if (this.x === lo || this.x === hi) this.vx = 0;

    if (this.grounded) {
      const b = this.bough;
      if (b) {
        this.y = b.y;
        if (Math.abs(this.x - b.def.x) > b.def.w / 2 + 2 || b.tired > 0) {
          if (b.tired > 0) this.drop = 0.12;
          this.bough = null;
          this.grounded = false;
          this.vy = 0;
        }
      } else this.y = groundY(this.row, this.x);
    }
    if (!this.grounded) {
      this.vy = Math.min(FALL, this.vy + GRAVITY * floaty * dt);
      this.y = oldY + this.vy * dt;
      if (this.vy > 0 || this.vy > -45) this.touchBoughs(oldY);
      const g = groundY(this.row, this.x);
      if (!this.grounded && this.climb <= 0 && this.y >= g) {
        const hard = this.vy > 200;
        this.y = g;
        this.landed = hard ? 0.34 : 0.12;
        this.vy = 0;
        this.grounded = true;
        this.on(hard ? 'soft' : 'land', 1);
      }
    }

    this.landed -= dt;
    const speed = Math.abs(this.x - oldX) / Math.max(dt, 1e-4);
    if (!this.grounded) { this.pose = this.vy < 20 ? 'jump' : 'fall'; this.frame = 0; }
    else if (speed > 12) {
      const before = Math.floor(this.stride);
      this.stride += (speed * dt) / 7.5;
      if (Math.floor(this.stride) !== before && Math.floor(this.stride) % 3 === 0) this.on('step');
      this.pose = 'run';
      this.frame = Math.floor(this.stride) % 6;
    } else if (this.landed > 0) { this.pose = 'land'; this.frame = 0; }
    else { this.pose = 'idle'; this.frame = this.t % 1.5 < 0.75 ? 0 : 1; this.stride = 0; }
  }

  private touchBoughs(oldY: number): void {
    if (this.drop > 0) return;
    for (const b of this.boughs) {
      if (b.def.row !== this.row || b.tired > 0 || Math.abs(this.x - b.def.x) > b.def.w / 2 + 3) continue;
      if (this.vy >= 0 && oldY <= b.y + 1.5 && this.y >= b.y) {
        const hit = this.vy;
        this.y = b.y;
        this.vy = 0;
        this.grounded = true;
        this.bough = b;
        b.shake = Math.min(1, hit / 160);
        this.landed = hit > 170 ? 0.22 : 0.08;
        this.on('land', 0.6);
        return;
      }
      // just short of it: grab on and pull up
      if (this.y > b.y + 1.5 && this.y < b.y + GRAB) {
        this.climb = 0.24;
        this.climbFrom = this.y;
        this.bough = b;
        this.vy = 0;
        b.shake = 0.5;
        this.on('grab');
        return;
      }
    }
  }

  private updateClimb(dt: number): void {
    this.climb -= dt;
    const b = this.bough!, q = clamp(1 - this.climb / 0.24, 0, 1);
    this.y = this.climbFrom + (b.y - this.climbFrom) * q * q;
    this.x = clamp(this.x + this.vx * dt * 0.25, b.def.x - b.def.w / 2 - 1, b.def.x + b.def.w / 2 + 1);
    this.pose = 'climb';
    this.frame = q < 0.5 ? 0 : 1;
    if (this.climb <= 0) { this.grounded = true; this.y = b.y; this.vx *= 0.5; }
  }

  private updateHop(dt: number): void {
    const h = this.hop!;
    h.t = Math.min(1, h.t + dt / 0.62);
    const g = h.gate, onGround = g.y > 100;
    const y1 = onGround ? groundY(g.to, h.x0) : g.y;
    this.y = h.y0 + (y1 - h.y0) * h.t - Math.sin(h.t * Math.PI) * 15;
    this.pose = h.t < 0.55 ? 'jump' : 'fall';
    this.frame = 0;
    if (h.t < 1) return;
    this.row = g.to;
    this.hop = null;
    this.vx = this.vy = 0;
    this.y = y1;
    this.grounded = true;
    this.landed = 0.12;
    this.bough = onGround ? null : this.boughs.find((b) => b.def.row === g.to && Math.abs(b.def.y - g.y) < 1 && Math.abs(b.def.x - g.x) < 4) ?? null;
    if (this.bough) this.bough.shake = 0.5;
    this.on('land', 0.6);
  }

  private updateBough(b: Bough, dt: number): void {
    const { def } = b;
    b.sunny = !!def.wood || this.light.at(def.x, def.y);
    b.lit = clamp(b.lit + (b.sunny ? dt : -dt) / 0.5, 0, 1);
    b.shake = Math.max(0, b.shake - dt * 1.8);
    b.tired = Math.max(0, b.tired - dt);
    // nobody sinks while resting, or while standing at a way through
    const loaded = this.bough === b && this.grounded && this.rest <= 0;
    if (loaded && !b.sunny) {
      if (b.sag === 0) this.on('creak');
      b.sag += SAG_SPEED * dt;
      if (b.sag > SAG) { b.tired = 1.1; this.on('letgo'); }
    } else b.sag = Math.max(0, b.sag - (b.sunny ? 34 : 22) * dt);
  }
}
