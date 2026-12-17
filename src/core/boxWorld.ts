import type * as THREE from 'three';
import type { PlayerWorld } from './player';

/**
 * Collision world made of axis-aligned boxes, with real height: you can walk
 * on top of a box, underneath it, or swim through a gap between two. Used by
 * the architectural scenes (Afterlife Resort, Lost Water Sanctuary, Rooftop).
 */
export interface Solid {
  x0: number; y0: number; z0: number;
  x1: number; y1: number; z1: number;
  /** Switched off, e.g. an open door. */
  off?: boolean;
}

/** Same as the player's step height: lower tops are floor, higher ones are wall. */
const STEP = 0.75;

export class BoxWorld implements PlayerWorld {
  readonly solids: Solid[] = [];
  waterLevel?: (x: number, z: number) => number;

  /** `base` is the terrain below all boxes. */
  constructor(private base: (x: number, z: number) => number = () => -1000) {}

  add(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Solid {
    const s = { x0, y0, z0, x1, y1, z1 };
    this.solids.push(s);
    return s;
  }

  groundHeight(x: number, z: number, feetY: number): number {
    let y = this.base(x, z);
    for (const s of this.solids) {
      if (!s.off && s.y1 > y && s.y1 <= feetY + STEP && x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) y = s.y1;
    }
    return y;
  }

  ceiling(x: number, z: number, y: number): number {
    let c = Infinity;
    for (const s of this.solids) {
      if (!s.off && s.y0 < c && s.y0 > y && x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) c = s.y0;
    }
    return c;
  }

  resolve(p: THREE.Vector2, r: number, feetY: number, height = 1.75): void {
    for (let iter = 0; iter < 2; iter++) {
      for (const s of this.solids) {
        if (s.off || s.y1 <= feetY + STEP || s.y0 >= feetY + height) continue;
        const cx = Math.max(s.x0, Math.min(s.x1, p.x));
        const cz = Math.max(s.z0, Math.min(s.z1, p.y));
        const dx = p.x - cx, dz = p.y - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) {
          const k = r / Math.sqrt(d2);
          p.x = cx + dx * k;
          p.y = cz + dz * k;
        } else {
          // centre is inside: leave through the nearest side
          const l = p.x - s.x0, e = s.x1 - p.x, n = p.y - s.z0, f = s.z1 - p.y;
          const m = Math.min(l, e, n, f);
          if (m === l) p.x = s.x0 - r;
          else if (m === e) p.x = s.x1 + r;
          else if (m === n) p.y = s.z0 - r;
          else p.y = s.z1 + r;
        }
      }
    }
  }
}
