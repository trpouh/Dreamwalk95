import * as THREE from 'three';
import type { PlayerWorld } from '../../core/player';
import { Field } from '../shared/field';
import { COLUMNS, HALL, ISLAND, ISLET, RING, SEA, SLAB, SLABS, STONES, ground, slabUp, statueAt } from './layout';

const REACH = 0.76;
export type Floor = 'grass' | 'stone' | 'sinking' | 'slab' | 'sea';

export class World implements PlayerWorld {
  low: Field | null = null;
  roof: Field | null = null;
  /** Where the player stood before this step. */
  readonly was = new THREE.Vector3();
  /** How far each stone in the sea has gone down. */
  readonly sunk = STONES.map(() => 0);
  /** 0 on the ground, 1 in the air, for each slab. */
  readonly up = SLABS.map(() => 0);
  /** With the trident in hand, the sea carries you. */
  calm = false;
  floor: Floor = 'grass';
  /** Which slab or stone was under the last point asked for. */
  on = -1;

  slab(i: number, out: THREE.Vector3): THREE.Vector3 {
    const [x, z] = SLABS[i], [a, b, c] = slabUp(i), t = this.up[i], e = t * t * (3 - 2 * t);
    return out.set(x + (a - x) * e, ground(x, z) + 0.45 + (b - 0.45) * e, z + (c - z) * e);
  }
  slabTurn = (i: number) => SLABS[i][2] * (1 - this.up[i]) + (-0.5 - i * 1.02) * this.up[i];

  private p = new THREE.Vector3();
  private overSlab(i: number, x: number, z: number, pad = 0.2): number {
    const p = this.slab(i, this.p), t = this.slabTurn(i), dx = x - p.x, dz = z - p.z, c = Math.cos(t), s = Math.sin(t);
    return Math.abs(dx * c - dz * s) < SLAB.a + pad && Math.abs(dx * s + dz * c) < SLAB.b + pad ? p.y : -99;
  }

  groundHeight(x: number, z: number, feetY: number): number {
    let best = ground(x, z);
    const can = feetY + REACH;
    this.floor = 'grass'; this.on = -1;
    const take = (y: number, f: Floor, on = -1) => { if (y > best && y <= can) { best = y; this.floor = f; this.on = on; } };
    take(this.low?.at(x, z) ?? -99, 'stone');
    // what stands in the way is refused by its height; only the roof can be passed underneath
    const blocked = this.low?.at(x, z) ?? -99;
    if (blocked > can) best = Math.max(best, blocked);
    if (feetY > HALL.under) take(this.roof?.at(x, z) ?? -99, 'stone');
    STONES.forEach(([a, b], i) => { if (Math.hypot(x - a, z - b) < 2.1) take(0.1 - this.sunk[i], 'sinking', i); });
    if (Math.hypot(x - ISLET.x, z - ISLET.z) < ISLET.r) take(ISLET.top, 'stone');
    SLABS.forEach((_, i) => take(this.overSlab(i, x, z), 'slab', i));
    if (this.calm) take(SEA + 0.04, 'sea');
    return best;
  }

  /** The underside of whatever is right above a head at y. */
  above(x: number, z: number, y: number): number {
    let low = Infinity;
    if (y < HALL.top - 1 && (this.roof?.at(x, z) ?? -99) > 0) low = HALL.under;
    SLABS.forEach((_, i) => { const t = this.overSlab(i, x, z, 0); if (t > 0 && this.up[i] > 0.5 && t - 0.3 > y) low = Math.min(low, t - SLAB.h - 0.9); });
    return low;
  }

  private blocked(x: number, z: number, feetY: number): boolean {
    if ((this.low?.at(x, z) ?? -99) > feetY + REACH) return true;
    return feetY + 1.7 > HALL.under && feetY < HALL.top - REACH && (this.roof?.at(x, z) ?? -99) > 0;
  }

  resolve(p: THREE.Vector2, r: number, feetY: number): void {
    const round = (x: number, z: number, q: number) => { const dx = p.x - x, dz = p.y - z, d = Math.hypot(dx, dz); if (d < q + r && d > 1e-4) { p.x = x + (dx / d) * (q + r); p.y = z + (dz / d) * (q + r); } };
    if (feetY < HALL.under) for (const [x, z] of COLUMNS) round(x, z, HALL.r + 0.1);
    if (feetY < 4.6) for (let i = 0; i < 5; i++) { const [x, z] = statueAt(i); round(x, z, RING.scale * 0.36); }
    // the sea goes on, you do not
    const dx = p.x / 1.25, dz = p.y - ISLAND.z, d = Math.hypot(dx, dz), far = 172;
    if (d > far) { p.x *= far / d; p.y = ISLAND.z + dz * (far / d); }
    if (this.blocked(p.x, p.y, feetY) && !this.blocked(this.was.x, this.was.z, feetY)) {
      if (!this.blocked(p.x, this.was.z, feetY)) p.y = this.was.z;
      else if (!this.blocked(this.was.x, p.y, feetY)) p.x = this.was.x;
      else p.set(this.was.x, this.was.z);
    }
  }
}
