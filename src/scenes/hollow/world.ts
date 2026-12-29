import type * as THREE from 'three';
import { clamp } from '../../core/noise';
import type { PlayerWorld } from '../../core/player';
import plan from './plan.json';

/** Collision, from the plan the Blender script writes: a height field, round walls, stairs and stones. */

const { ground, stones, hall, deck, stair, arches } = plan;
const cm = new Int16Array(Uint8Array.from(atob(ground.cm), (c) => c.charCodeAt(0)).buffer);
const [HX, , HZ, , , HR] = plan.shrooms.hall;
const [BX, , BZ, , BASE, BR] = plan.shrooms.house;
const TAU = Math.PI * 2;
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const STEP = 0.75;

export function groundAt(x: number, z: number): number {
  const u = clamp(x - ground.x, 0, ground.w - 1.001), v = clamp(z - ground.z, 0, ground.h - 1.001);
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * ground.w + i;
  return ((cm[k] * (1 - a) + cm[k + 1] * a) * (1 - b) + (cm[k + ground.w] * (1 - a) + cm[k + ground.w + 1] * a) * b) / 100;
}

export type Place = 'moss' | 'stone' | 'house' | 'hall';

export class HollowWorld implements PlayerWorld {
  /** Closed until enough traces are read. */
  curtain = true;
  /** Things to walk around: x, z, radius. */
  readonly posts: number[][] = [];

  constructor() {
    const s = plan.shrooms;
    for (const m of [s.near, s.far, s.great]) this.posts.push([m[0], m[2], m[5] * 1.18]);
    this.posts.push([s.arcade[0], s.arcade[2], s.arcade[5] * 1.15]);
    for (let i = 0; i < 12; i++) this.posts.push([s.arcade[0] + Math.sin(i / 12 * TAU) * 9.3, s.arcade[2] + Math.cos(i / 12 * TAU) * 9.3, 0.95]);
    for (const f of plan.figures) this.posts.push([f[0], f[1], 0.32]);
    this.posts.push([plan.trunk[0], plan.trunk[1], plan.trunk[2]]);
    for (const t of plan.trees as number[][]) this.posts.push([t[0], t[2], t[3] * 0.0165 + 0.1]);
    for (const q of plan.stakes) this.posts.push([q[0], q[1], 0.08]);
    for (const q of plan.row) this.posts.push([q[0], q[1], 0.36]);
    // roots either side of the arches
    const face = arches[1][0];
    for (const [a, reach] of [[-0.31, 3], [0.31, 3], [-1, 9], [1, 5], [-1.7, 6], [1.75, 6]]) {
      for (let d = 0.3; d < reach; d += 0.9) this.posts.push([HX + Math.sin(face + a) * (HR + d), HZ + Math.cos(face + a) * (HR + d), Math.abs(a) < 0.5 ? 0.6 : 0.95]);
    }
  }

  place(x: number, y: number, z: number): Place {
    if (Math.hypot(x - HX, z - HZ) < HR && y < 20) return 'hall';
    const d = Math.hypot(x - BX, z - BZ);
    if (d < stair.r1 + 0.2 && y > BASE + 0.35 && (y > deck.y - 1 || this.stairY(x, z, y) !== null)) return 'house';
    if (stones.some((s) => Math.hypot(x - s[0], z - s[1]) < s[2] && Math.abs(y - s[3]) < 0.6)) return 'stone';
    const a = plan.shrooms.arcade;
    return Math.hypot(x - a[0], z - a[2]) < 8.4 ? 'stone' : 'moss';
  }

  /** Height of the stairs or their landing here; null beside them or well below. */
  private stairY(x: number, z: number, feet: number): number | null {
    const dx = x - BX, dz = z - BZ, d = Math.hypot(dx, dz);
    if (d < stair.r0 - 0.4 || d > stair.r1 + 0.15) return null;
    const a = Math.atan2(dx, dz), off = a - TAU * Math.floor((a - stair.a0 + 0.02) / TAU);
    if (off > stair.land) return null;
    const y = BASE + (deck.y - BASE) * clamp((off - stair.a0) / (stair.a1 - stair.a0) + 0.02, 0, 1);
    return y <= feet + STEP ? y : null;
  }

  groundHeight(x: number, z: number, feet: number): number {
    let y = groundAt(x, z);
    if (Math.hypot(x - HX, z - HZ) < HR + 1.3) y = Math.max(y, hall.y + 0.02);
    for (const s of stones) if (Math.hypot(x - s[0], z - s[1]) < s[2] * 0.95 && s[3] <= feet + STEP) y = Math.max(y, s[3]);
    const d = Math.hypot(x - BX, z - BZ);
    if (d < deck.r && feet > deck.y - STEP) return Math.max(y, deck.y);
    const st = this.stairY(x, z, feet);
    return st === null ? y : Math.max(y, st);
  }

  resolve(p: THREE.Vector2, r: number, feet: number): void {
    for (const [x, z, q] of this.posts) {
      const dx = p.x - x, dz = p.y - z, d2 = dx * dx + dz * dz, m = q + r;
      if (d2 >= m * m || d2 < 1e-9) continue;
      const k = m / Math.sqrt(d2);
      p.set(x + dx * k, z + dz * k);
    }
    // the hall: a round wall with three pointed doorways
    {
      const dx = p.x - HX, dz = p.y - HZ, d = Math.hypot(dx, dz) || 1e-6, a = Math.atan2(dx, dz);
      const gate = arches.find((g) => Math.abs(wrap(a - g[0])) * d < g[1] + 0.35);
      const inner = hall.r - r, outer = HR + 0.45 + r;
      if (d > inner && d < outer) {
        if (gate && !this.curtain) {
          const room = (gate[1] - r) / d, off = clamp(wrap(a - gate[0]), -room, room);
          p.set(HX + Math.sin(gate[0] + off) * d, HZ + Math.cos(gate[0] + off) * d);
        } else {
          const to = d < (inner + outer) / 2 && !this.curtain ? inner : outer;
          p.set(HX + dx / d * to, HZ + dz / d * to);
        }
      }
    }
    // the balcony house
    {
      const dx = p.x - BX, dz = p.y - BZ, d = Math.hypot(dx, dz) || 1e-6, a = Math.atan2(dx, dz);
      const up = feet > deck.y - 0.8, push = (to: number) => p.set(BX + dx / d * to, BZ + dz / d * to);
      if (up) {
        const inner = deck.room - r * 0.6, outer = BR + 0.12 + r, off = wrap(a - deck.door);
        if (d < 1.3 + r * 0.6) push(1.3 + r * 0.6);
        else if (d > inner && d < outer) {
          if (Math.abs(off) * d < 1.0) {
            const room = Math.max(0, 0.72 - r * 0.8) / d, o = clamp(off, -room, room);
            p.set(BX + Math.sin(deck.door + o) * d, BZ + Math.cos(deck.door + o) * d);
          } else push(d < (inner + outer) / 2 ? inner : outer);
        } else if (d > deck.r - 0.12 - r) {
          const mid = (stair.a1 + stair.land) / 2, room = (stair.land - stair.a1) / 2, side = wrap(a - mid);
          const flight = this.stairY(p.x, p.y, feet) !== null;
          if (d > deck.r - 0.12 && side > room - r / d && side < room + 0.2) {
            // the rail at the far end of the landing
            const end = stair.land - r / d, q = Math.min(d, stair.r1 - r);
            p.set(BX + Math.sin(end) * q, BZ + Math.cos(end) * q);
          } else if (Math.abs(side) < room - r / d) { if (d > stair.r1 - r && d < stair.r1 + 0.6) push(stair.r1 - r); }
          else if (flight && d > deck.r - 0.12) push(clamp(d, stair.r0 + r, stair.r1 - r));
          else if (d < deck.r + 0.3) push(deck.r - 0.12 - r);
        }
      } else {
        if (d < BR + 0.15 + r) push(BR + 0.15 + r);
        // on the stairs, rails keep you in
        else if (feet > BASE + 1.1 && this.stairY(p.x, p.y, feet) !== null) push(clamp(d, stair.r0 + r, stair.r1 - r));
      }
    }
    this.edge(p);
  }

  /** The way out is overgrown, and the ravine side is too steep: slide back towards the hollow. */
  private edge(p: THREE.Vector2): void {
    p.set(clamp(p.x, -40, 66), clamp(p.y, -106, 15));
    for (let i = 0; i < 4; i++) {
      const y = groundAt(p.x, p.y);
      if (y > -4.2 && y < 21) return;
      const gx = groundAt(p.x + 0.5, p.y) - groundAt(p.x - 0.5, p.y), gz = groundAt(p.x, p.y + 0.5) - groundAt(p.x, p.y - 0.5);
      const g2 = gx * gx + gz * gz;
      if (g2 < 1e-6) return;
      const k = clamp((y < 0 ? -4.2 : 21) - y, -0.5, 0.5) / g2;
      const l = Math.hypot(gx * k, gz * k), c = l > 0.6 ? 0.6 / l : 1;
      p.set(p.x + gx * k * c, p.y + gz * k * c);
    }
  }

  pace(x: number, z: number, feet: number): number {
    const w = this.place(x, feet, z);
    return w === 'moss' ? 0.92 : 1;
  }
}
