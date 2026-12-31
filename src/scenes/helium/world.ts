import * as THREE from 'three';
import type { PlayerWorld } from '../../core/player';
import { DECK_Y, PLAZAS, PLAZA_BOX, plazaEdge } from './layout';

/**
 * Collision for a city of several thousand boxes and upright cylinders, kept in
 * a grid so that only what is close gets tested. Walkers and craft share it.
 */
interface Solid { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; /** Radius of a cylinder, 0 for a box. */ r: number; off?: boolean }

const STEP = 0.75, CELL = 64, SPAN = 96, HALF = (SPAN * CELL) / 2;
const NONE: Solid[] = [];

export class CityWorld implements PlayerWorld {
  readonly solids: Solid[] = [];
  /** Parked craft: few, and they move. */
  readonly loose: Solid[] = [];
  private grid: Solid[][] = Array.from({ length: SPAN * SPAN }, () => []);
  private push = new THREE.Vector3();

  private put(s: Solid): Solid {
    this.solids.push(s);
    const c = (v: number) => Math.max(0, Math.min(SPAN - 1, Math.floor((v + HALF) / CELL)));
    // half a metre of overlap, so that things at a cell's edge are found from both sides
    for (let i = c(s.x0 - 4); i <= c(s.x1 + 4); i++) for (let j = c(s.z0 - 4); j <= c(s.z1 + 4); j++) this.grid[i * SPAN + j].push(s);
    return s;
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Solid {
    return this.put({ x0, y0, z0, x1, y1, z1, r: 0 });
  }
  cylinder(x: number, z: number, r: number, y0: number, y1: number): Solid {
    return this.put(CityWorld.round(x, z, r, y0, y1));
  }
  static round(x: number, z: number, r: number, y0: number, y1: number): Solid {
    return { x0: x - r, y0, z0: z - r, x1: x + r, y1, z1: z + r, r };
  }

  private near(x: number, z: number): Solid[] {
    const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL);
    return i < 0 || j < 0 || i >= SPAN || j >= SPAN ? NONE : this.grid[i * SPAN + j];
  }
  private over(s: Solid, x: number, z: number): boolean {
    if (s.off || x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) return false;
    return !s.r || Math.hypot(x - (s.x0 + s.r), z - (s.z0 + s.r)) <= s.r;
  }
  /** On the flared part of the deck around a plaza? */
  private plaza(x: number, z: number): boolean {
    return PLAZAS.some((p) => Math.abs(x) < PLAZA_BOX && Math.abs(z - p.z) < PLAZA_BOX && plazaEdge(x, z - p.z, p.r, p.cross) < 0);
  }

  groundHeight(x: number, z: number, feetY: number): number {
    let y = 0;
    for (const list of [this.near(x, z), this.loose]) for (const s of list) {
      if (s.y1 > y && s.y1 <= feetY + STEP && this.over(s, x, z)) y = s.y1;
    }
    if (DECK_Y > y && DECK_Y <= feetY + STEP && this.plaza(x, z)) y = DECK_Y;
    return y;
  }

  resolve(p: THREE.Vector2, r: number, feetY: number, height = 1.75): void {
    for (let k = 0; k < 2; k++) for (const list of [this.near(p.x, p.y), this.loose]) for (const s of list) {
      if (s.off || s.y1 <= feetY + STEP || s.y0 >= feetY + height) continue;
      if (s.r) {
        const dx = p.x - s.x0 - s.r, dz = p.y - s.z0 - s.r, d = Math.hypot(dx, dz) || 1e-6;
        if (d < s.r + r) { p.x += (dx / d) * (s.r + r - d); p.y += (dz / d) * (s.r + r - d); }
        continue;
      }
      const cx = Math.max(s.x0, Math.min(s.x1, p.x)), cz = Math.max(s.z0, Math.min(s.z1, p.y));
      const dx = p.x - cx, dz = p.y - cz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-5) { p.x = cx + (dx / d) * r; p.y = cz + (dz / d) * r; continue; }
      const m = [p.x - s.x0, s.x1 - p.x, p.y - s.z0, s.z1 - p.y], n = m.indexOf(Math.min(...m));
      if (n === 0) p.x = s.x0 - r; else if (n === 1) p.x = s.x1 + r; else if (n === 2) p.y = s.z0 - r; else p.y = s.z1 + r;
    }
  }

  /** Moves a ball out of everything it touches and takes away the speed that led into it. Returns how hard it hit. */
  ball(p: THREE.Vector3, r: number, vel: THREE.Vector3): number {
    let hit = 0;
    const n = this.push;
    const out = (depth: number) => {
      p.addScaledVector(n, depth);
      const into = vel.dot(n);
      if (into < 0) { vel.addScaledVector(n, -into * 1.15); hit = Math.max(hit, -into); }
    };
    for (let k = 0; k < 2; k++) {
      for (const list of [this.near(p.x, p.z), this.loose]) for (const s of list) {
        if (s.off || p.y > s.y1 + r || p.y < s.y0 - r) continue;
        let cx: number, cz: number;
        if (s.r) {
          const mx = s.x0 + s.r, mz = s.z0 + s.r, d = Math.hypot(p.x - mx, p.z - mz), q = d > s.r ? s.r / d : 1;
          cx = mx + (p.x - mx) * q; cz = mz + (p.z - mz) * q;
        } else { cx = Math.max(s.x0, Math.min(s.x1, p.x)); cz = Math.max(s.z0, Math.min(s.z1, p.z)); }
        n.set(p.x - cx, p.y - Math.max(s.y0, Math.min(s.y1, p.y)), p.z - cz);
        const d = n.length();
        if (d >= r) continue;
        if (d > 1e-5) { n.divideScalar(d); out(r - d); continue; }
        // inside: leave by the nearest face
        const up = s.y1 - p.y, down = p.y - s.y0;
        const side = s.r ? s.r - Math.hypot(p.x - s.x0 - s.r, p.z - s.z0 - s.r) : Math.min(p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z);
        if (side < up && side < down) {
          if (s.r) n.set(p.x - s.x0 - s.r, 0, p.z - s.z0 - s.r).normalize();
          else if (side === p.x - s.x0) n.set(-1, 0, 0); else if (side === s.x1 - p.x) n.set(1, 0, 0);
          else if (side === p.z - s.z0) n.set(0, 0, -1); else n.set(0, 0, 1);
          out(side + r);
        } else if (up < down) { n.set(0, 1, 0); out(up + r); } else { n.set(0, -1, 0); out(down + r); }
      }
      if (p.y < DECK_Y + r && p.y > DECK_Y - 9 - r && this.plaza(p.x, p.z)) {
        const above = p.y > DECK_Y - 4.5;
        n.set(0, above ? 1 : -1, 0);
        out(above ? DECK_Y + r - p.y : p.y - (DECK_Y - 9 - r));
      }
      if (p.y < r) { n.set(0, 1, 0); out(r - p.y); }
    }
    return hit;
  }

  /** Is this point inside something? */
  blocked(x: number, y: number, z: number): boolean {
    if (y < 0.3) return true;
    if (y < DECK_Y + 0.3 && y > DECK_Y - 9 && this.plaza(x, z)) return true;
    return this.near(x, z).some((s) => y > s.y0 - 0.3 && y < s.y1 + 0.3 && this.over(s, x, z));
  }
  /** Is there open sky above a spot? */
  open(x: number, z: number, y: number): boolean {
    return !(y < DECK_Y - 9 && this.plaza(x, z)) && !this.near(x, z).some((s) => s.y1 > y + STEP && this.over(s, x, z));
  }
}
