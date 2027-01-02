import * as THREE from 'three';
import type { PlayerWorld } from '../../core/player';
import type { Field } from '../shared/field';
import { ARCH, BOUNDS, FISHERS, LEILA, NADIR, PILLARS, RAFT, SHELL, THOLOS, WRECK, cape, domeInside, domeTop, ground, shoreX } from './layout';

const REACH = 0.76;
/** Where feet stand and bodies stop, above the water and below it. */
export class World implements PlayerWorld {
  /** Rock, stones and temple, as they are drawn. */
  land: Field | null = null;
  readonly was = new THREE.Vector3();
  /** The swimmer, for the one place that has a second surface. */
  readonly body = new THREE.Vector3(0, 9, 0);
  floor: 'sand' | 'stone' | 'wood' = 'sand';

  private out = (x: number, z: number) => Math.hypot(x - THOLOS.x, z - THOLOS.z);
  /** Under the dome, high enough to reach the air? */
  get pocket(): boolean { const { body } = this; return this.out(body.x, body.z) < THOLOS.inner && body.y > THOLOS.air - 3.2 && body.y < THOLOS.top; }
  waterLevel(): number { return this.pocket ? THOLOS.air : 0; }

  onRaft = (x: number, z: number) => Math.abs(x - RAFT.x) < RAFT.a && Math.abs(z - RAFT.z) < RAFT.b;

  ceiling(x: number, z: number, y: number): number {
    const d = this.out(x, z);
    if (y < THOLOS.top && d < THOLOS.outer) {
      const inside = domeInside(d);
      if (inside !== null && y < inside + 0.6) return inside;
      if (y < THOLOS.spring - 0.6) return THOLOS.spring - 0.9;
    }
    if (y < RAFT.y && this.onRaft(x, z)) return -0.05;
    if (y < ground(ARCH.x, ARCH.z) + ARCH.h && Math.abs(x - ARCH.x) < 2.2 && Math.abs(z - ARCH.z) < 1) return ground(ARCH.x, ARCH.z) + ARCH.h - 1.1;
    return Infinity;
  }

  groundHeight(x: number, z: number, feetY: number): number {
    let best = ground(x, z);
    this.floor = 'sand';
    const can = feetY + REACH, take = (y: number, floor: World['floor']) => { if (y > best && y <= can) { best = y; this.floor = floor; } };
    const l = this.land?.at(x, z) ?? -99;
    if (l > can) best = Math.max(best, l); else take(l, 'stone');
    if (this.onRaft(x, z)) take(RAFT.y, 'wood');
    const d = this.out(x, z);
    if (d < 5.6) { take(THOLOS.floor + THOLOS.step * (d < 4.7 ? 1 : d < 5.15 ? 0.67 : 0.33), 'stone'); take(domeTop(d) ?? -99, 'stone'); }
    if (d < 0.55) take(THOLOS.floor + THOLOS.step + 0.95, 'stone');
    return best;
  }

  private blocked(x: number, z: number, feetY: number): boolean {
    if ((this.land?.at(x, z) ?? -99) > feetY + REACH) return true;
    return cape(x, z) > -2 || (z < -21 && x > shoreX(z) - 0.5) || x > 15 || z > 20;
  }

  resolve(p: THREE.Vector2, r: number, feetY: number): void {
    const round = (x: number, z: number, q: number) => { const dx = p.x - x, dz = p.y - z, d = Math.hypot(dx, dz); if (d < q + r && d > 1e-4) { p.x = x + (dx / d) * (q + r); p.y = z + (dz / d) * (q + r); } };
    if (feetY > -1) {
      round(LEILA.x, LEILA.z, 0.34); round(NADIR.x, NADIR.z, 0.28);
      if (feetY < 0.9) { round(SHELL.x, SHELL.z, 0.42); for (const [x, z] of FISHERS) round(x, z, 0.4); }
    } else {
      const bed = ground(ARCH.x, ARCH.z);
      if (feetY < bed + 2.6) for (const s of [-1, 1]) round(ARCH.x + s * (ARCH.leg + 0.2), ARCH.z, ARCH.r + 0.25);
      if (feetY < THOLOS.spring - 0.7) for (const [x, z] of PILLARS) round(x, z, THOLOS.column + 0.1);
      const d = this.out(p.x, p.y);
      if (feetY > THOLOS.spring - 1.5 && feetY < (domeTop(d) ?? -99) - 0.3 || (feetY > THOLOS.spring - 1.5 && feetY < THOLOS.spring + 0.3 && d < 4.9)) {
        // the wall of the dome: whoever is in stays in, whoever is out stays out
        const to = this.out(this.was.x, this.was.z) < 3.9 ? Math.min(d, THOLOS.inner - 0.3) : Math.max(d, THOLOS.outer + 0.5);
        p.x = THOLOS.x + (p.x - THOLOS.x) * (to / (d || 1)); p.y = THOLOS.z + (p.y - THOLOS.z) * (to / (d || 1));
      }
      // the wreck: two halves of its length as round lumps
      if (feetY < ground(WRECK.x, WRECK.z) + 0.8) for (const s of [-1.3, -0.4]) round(WRECK.x + Math.cos(WRECK.turn) * s, WRECK.z - Math.sin(WRECK.turn) * s, 0.55);
    }
    const dx = p.x - BOUNDS.x, dz = p.y - BOUNDS.z, d = Math.hypot(dx, dz);
    if (d > BOUNDS.r && p.y < 8) { p.x = BOUNDS.x + (dx * BOUNDS.r) / d; p.y = BOUNDS.z + (dz * BOUNDS.r) / d; }
    if (this.blocked(p.x, p.y, feetY) && !this.blocked(this.was.x, this.was.z, feetY)) {
      if (!this.blocked(p.x, this.was.z, feetY)) p.y = this.was.z;
      else if (!this.blocked(this.was.x, p.y, feetY)) p.x = this.was.x;
      else p.set(this.was.x, this.was.z);
    }
  }
}
