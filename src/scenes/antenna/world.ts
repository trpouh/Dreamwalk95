import * as THREE from 'three';
import { BoxWorld, type Solid } from '../../core/boxWorld';
import { clamp } from '../../core/noise';
import type { PlayerWorld } from '../../core/player';
import {
  DISHES, DOOR, FLIGHTS, HATCH, HUB_R, HUB_Y, IN, LANDINGS, LEGS, OUT, RAILS, RIM, WALL, bowl, halfWidth, nearestDish,
} from './layout';

const STEP = 0.75;
/** The plain has no edge, but nobody gets further than this from its middle. */
export const PLAIN = { x: -90, z: -430, r: 1000 };
const HORN_R = 2;

/** Pushes circle `p` away from the segment a-b. */
function pushFromSegment(p: THREE.Vector2, r: number, ax: number, az: number, bx: number, bz: number): void {
  const dx = bx - ax, dz = bz - az;
  const t = clamp(((p.x - ax) * dx + (p.y - az) * dz) / (dx * dx + dz * dz), 0, 1);
  pushFromPoint(p, r, ax + dx * t, az + dz * t);
}
function pushFromPoint(p: THREE.Vector2, r: number, x: number, z: number): void {
  const dx = p.x - x, dz = p.y - z, d = Math.hypot(dx, dz);
  if (d >= r || d < 1e-6) return;
  p.x = x + (dx / d) * r;
  p.y = z + (dz / d) * r;
}

/**
 * Collision for the plain, the hut, the parked truck and the dishes. All
 * dishes share one interior, so points are moved into the nearest dish's own
 * frame and tested there.
 */
export class AntennaWorld implements PlayerWorld {
  /** Things on the plain, in world coordinates (the hut). */
  readonly plain = new BoxWorld(() => 0);
  /** Things inside every pedestal, in the dish's frame. */
  readonly inner = new BoxWorld(() => 0);
  /** Set while the truck is parked: centre, heading and half-size. */
  truck: { x: number; z: number; yaw: number; hw: number; hl: number } | null = null;
  /** Whether the pedestal door of the nearest dish is open. */
  doorOpen = false;
  private q = new THREE.Vector2();

  constructor() {
    for (const [x0, z0, x1, z1, y] of LANDINGS) this.inner.add(x0, y - 0.3, z0, x1, y, z1);
    // nobody fits under the first few steps
    this.inner.add(-3.2, 0, IN, 0.4, 1.5, OUT);
  }

  /** A solid on the plain, for doors that switch it off. */
  addPlain(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Solid {
    return this.plain.add(x0, y0, z0, x1, y1, z1);
  }

  private local(x: number, z: number): { x: number; z: number; r: number } {
    const d = DISHES[nearestDish(x, z)];
    const lx = (x - d.x) * d.flip, lz = (z - d.z) * d.flip;
    return { x: lx, z: lz, r: Math.hypot(lx, lz) };
  }

  /** Inside a pedestal (below the hub). */
  indoors(x: number, y: number, z: number): boolean {
    const l = this.local(x, z);
    return y < HUB_Y - 1 && Math.max(Math.abs(l.x), Math.abs(l.z)) < halfWidth(y) - WALL;
  }

  /** Up in a bowl. */
  inBowl(x: number, y: number, z: number): boolean {
    const l = this.local(x, z);
    return l.r < RIM && y > bowl(l.x, l.z) - 1.5;
  }

  groundHeight(x: number, z: number, feetY: number): number {
    const l = this.local(x, z);
    let y = this.plain.groundHeight(x, z, feetY);
    if (l.r > RIM) return y;
    const reach = (h: number) => { if (h > y && h <= feetY + STEP) y = h; };
    if (l.r < 12) {
      reach(this.inner.groundHeight(l.x, l.z, feetY));
      for (const f of FLIGHTS) {
        const along = f.axis === 'x' ? l.x : l.z, across = f.axis === 'x' ? l.z : l.x;
        if (across < f.lo || across > f.hi) continue;
        const t = (along - f.a) / (f.b - f.a);
        if (t >= 0 && t <= 1) reach(f.y0 + (f.y1 - f.y0) * t);
      }
    }
    const hatch = l.x > -OUT && l.x < -IN && l.z > HATCH.z0 && l.z < HATCH.z1;
    if (!hatch) reach(bowl(l.x, l.z));
    return y;
  }

  resolve(p: THREE.Vector2, r: number, feetY: number, height = 1.75): void {
    this.plain.resolve(p, r, feetY, height);
    if (this.truck && feetY < 2) this.pushFromTruck(p, r);
    const out = Math.hypot(p.x - PLAIN.x, p.y - PLAIN.z);
    if (out > PLAIN.r) {
      p.x = PLAIN.x + ((p.x - PLAIN.x) / out) * PLAIN.r;
      p.y = PLAIN.z + ((p.y - PLAIN.z) / out) * PLAIN.r;
    }

    const d = DISHES[nearestDish(p.x, p.y)];
    const q = this.q.set((p.x - d.x) * d.flip, (p.y - d.z) * d.flip);
    if (q.length() > RIM + 1) return;
    if (feetY < HUB_Y - 1.5) this.pedestal(q, r, feetY, height);
    if (feetY > HUB_Y - 1 && feetY > bowl(q.x, q.y) - 3) {
      if (q.length() > RIM - r) q.setLength(RIM - r);
      pushFromPoint(q, HORN_R + r, 0, 0);
      for (const [x, z] of LEGS) pushFromPoint(q, 0.7 + r, x, z);
    }
    if (q.length() < 13) {
      this.inner.resolve(q, r, feetY, height);
      for (const [x0, y0, z0, x1, y1, z1] of RAILS) {
        const dx = x1 - x0, dz = z1 - z0;
        const t = clamp(((q.x - x0) * dx + (q.y - z0) * dz) / (dx * dx + dz * dz), 0, 1);
        if (Math.abs(y0 + (y1 - y0) * t - feetY) < 1) pushFromSegment(q, r, x0, z0, x1, z1);
      }
    }
    p.set(d.x + q.x * d.flip, d.z + q.y * d.flip);
  }

  /** The leaning walls, with the doorway in the -x side. */
  private pedestal(q: THREE.Vector2, r: number, feetY: number, height: number): void {
    const inner = halfWidth(feetY + height) - WALL - r, outer = halfWidth(feetY) + r;
    const ax = Math.abs(q.x), az = Math.abs(q.y), m = Math.max(ax, az);
    if (m <= inner || m >= outer) return;
    if (this.doorOpen && q.x < 0 && az < DOOR.half && feetY < 1) {
      q.y = clamp(q.y, -DOOR.half + r, DOOR.half - r);
      return;
    }
    if (m > (inner + outer) / 2) {
      if (ax > az) q.x = Math.sign(q.x) * outer;
      else q.y = Math.sign(q.y) * outer;
    } else q.set(clamp(q.x, -inner, inner), clamp(q.y, -inner, inner));
  }

  private pushFromTruck(p: THREE.Vector2, r: number): void {
    const t = this.truck!;
    const s = Math.sin(t.yaw), c = Math.cos(t.yaw);
    const dx = p.x - t.x, dz = p.y - t.z;
    let u = dx * c - dz * s, v = dx * s + dz * c; // right, back
    const w = t.hw + r, l = t.hl + r;
    if (Math.abs(u) >= w || Math.abs(v) >= l) return;
    if (w - Math.abs(u) < l - Math.abs(v)) u = Math.sign(u || 1) * w;
    else v = Math.sign(v || 1) * l;
    p.set(t.x + u * c + v * s, t.z - u * s + v * c);
  }

  /** Pushes one of the truck's collision circles out of buildings. Returns true on contact. */
  resolveTruck(p: THREE.Vector2, r: number): boolean {
    const x = p.x, z = p.y;
    this.plain.resolve(p, r, -0.7, 3);
    const d = DISHES[nearestDish(p.x, p.y)];
    const lx = p.x - d.x, lz = p.y - d.z, w = halfWidth(0) + 0.4 + r;
    if (Math.abs(lx) < w && Math.abs(lz) < w) {
      if (Math.abs(lx) > Math.abs(lz)) p.x = d.x + Math.sign(lx) * w;
      else p.y = d.z + Math.sign(lz) * w;
    }
    return p.x !== x || p.y !== z;
  }

  /** Steep parts of the bowl slow you down, and there's no sprinting past handrails. */
  pace(x: number, z: number, feetY: number): number {
    const l = this.local(x, z);
    if (l.r < 13 && feetY < HUB_Y - 0.5) return Math.max(Math.abs(l.x), Math.abs(l.z)) < 12 ? 0.75 : 1;
    if (l.r < HUB_R || l.r > RIM || feetY < bowl(l.x, l.z) - 1.5) return 1;
    return 1 - 0.4 * clamp((l.r - HUB_R) / (RIM - HUB_R), 0, 1);
  }
}
