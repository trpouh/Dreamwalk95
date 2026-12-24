import type * as THREE from 'three';
import { BoxWorld } from '../../core/boxWorld';
import { clamp } from '../../core/noise';
import type { PlayerWorld } from '../../core/player';
import plan from './plan.json';

/** Collision, from the plan the Blender script writes: boxes, a height field, and the horn's inside. */

const { horn, ground } = plan;
const cm = new Int16Array(Uint8Array.from(atob(ground.cm), (c) => c.charCodeAt(0)).buffer);

/** Height of the snow (bilinear, 1 m grid). */
export function snowHeight(x: number, z: number): number {
  const u = clamp(x - ground.x, 0, ground.w - 1.001), v = clamp(z - ground.z, 0, ground.h - 1.001);
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * ground.w + i;
  return ((cm[k] * (1 - a) + cm[k + 1] * a) * (1 - b) + (cm[k + ground.w] * (1 - a) + cm[k + ground.w + 1] * a) * b) / 100;
}

/** Inner radius of the big horn. */
export const hornRadius = (z: number) => horn.r0 + (horn.r1 - horn.r0) * clamp((z - horn.zf) / (horn.z1 - horn.zf), 0, 1) ** horn.power;

/** Height of the big horn's inner surface, underfoot. */
const hornFloor = (x: number, z: number) => horn.y - Math.sqrt(Math.max(0, hornRadius(z) ** 2 - x * x));

const LIP = 27.3;
/** How far out into the sea you can wade. */
const WADE = -0.4;
const EDGE = 3;

export class StationWorld implements PlayerWorld {
  readonly boxes = new BoxWorld(snowHeight);

  constructor() {
    for (const [x0, y0, z0, x1, y1, z1] of plan.solids) this.boxes.add(x0, y0, z0, x1, y1, z1);
  }

  inHorn(x: number, y: number, z: number): boolean {
    return z > horn.z0 - 0.1 && z < LIP + 1 && Math.abs(x) < hornRadius(z) && y > hornFloor(x, z) - 1.5 && y < horn.y + 4;
  }

  /** Under a roof: 1 rooms, 2 the horn. */
  indoors(x: number, y: number, z: number): 0 | 1 | 2 {
    if (this.inHorn(x, y, z)) return 2;
    if (x > -2 && x < 10.8 && z > -62 && z < -34 && y > 7.5 && y < 11.5) return 1;
    return Math.abs(x) < 1.4 && z > -18.6 && z < horn.z0 && y > 11.5 && y < 30 ? 1 : 0;
  }

  groundHeight(x: number, z: number, feetY: number): number {
    const y = this.boxes.groundHeight(x, z, feetY);
    if (!this.inHorn(x, feetY + 0.5, z)) return y;
    return Math.max(y, hornFloor(x, z));
  }

  resolve(p: THREE.Vector2, r: number, feetY: number, height?: number): void {
    this.boxes.resolve(p, r, feetY, height);
    if (p.y > horn.z0 - 0.4 && p.y < LIP + 2 && feetY > hornFloor(0, p.y) - 1.5 && Math.abs(p.x) < hornRadius(p.y) + 1) {
      const side = hornRadius(p.y) * 0.62;
      // the driver plate, with the doorway in the middle
      if (Math.abs(p.x) > 1.3 - r && p.y < horn.z0 + 0.9 + r) {
        if (p.y < horn.z0 + 0.3) p.x = clamp(p.x, -1.3 + r, 1.3 - r);
        else p.y = horn.z0 + 0.9 + r;
      }
      p.set(clamp(p.x, -side, side), Math.min(p.y, LIP - r));
      return;
    }
    p.set(clamp(p.x, ground.x + EDGE, ground.x + ground.w - EDGE), clamp(p.y, ground.z + EDGE, ground.z + ground.h - EDGE));
    if (feetY > 3) return;
    // back up the beach when it gets too deep
    for (let i = 0; i < 4; i++) {
      const h = snowHeight(p.x, p.y);
      if (h >= WADE) return;
      const gx = snowHeight(p.x + 0.5, p.y) - snowHeight(p.x - 0.5, p.y), gz = snowHeight(p.x, p.y + 0.5) - snowHeight(p.x, p.y - 0.5);
      const g2 = gx * gx + gz * gz;
      if (g2 < 1e-6) return;
      const k = Math.min(0.5, (WADE - h) / Math.sqrt(g2)) / Math.sqrt(g2);
      p.set(p.x + gx * k, p.y + gz * k);
    }
  }

  /** Deep snow and the steep end of the horn slow you down. */
  pace(x: number, z: number, feetY: number): number {
    if (this.inHorn(x, feetY + 0.5, z)) return 1 - 0.45 * clamp((z - horn.zf) / (LIP - horn.zf), 0, 1);
    return feetY < 3.9 && x < 60 ? 0.9 : 1;
  }
}
