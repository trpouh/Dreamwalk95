import { BoxWorld } from '../../core/boxWorld';
import { clamp, fbm, rng } from '../../core/noise';

/**
 * Ground plan of the Reading Room, in metres: x east, z south. You start at
 * the origin, looking north over the plain. The towers of shelves are plain
 * boxes, used for the meshes, the collision and the sunlight alike.
 */

export interface Tower { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }
const t = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number): Tower => ({ x0, y0, z0, x1, y1, z1 });

export const TOWERS: Tower[] = [
  // west: a block of shelves standing on two legs
  t(-9.5, -6.65, -3.75, -4.55, 3.75, 22),
  t(-5.36, -6.62, -3.95, -6.15, 0, 3.75),
  t(-8.6, -6.3, -5.75, -5.85, 0, 3.75),
  t(-13, -4.6, -8, 4.6, 0, 26),
  t(-15, -7, -11, -4.6, 0, 24),
  // east: one in the sun, and a long one behind the bench
  t(6.7, -8.1, 11, -6.95, 0, 22),
  t(8.2, -5, 12.4, 4.6, 0, 25),
  // south: two stacks carrying a third, then the back rows
  t(-6.4, 7.4, -1.7, 9.2, 0, 6.2),
  t(1.7, 7.4, 6.4, 9.2, 0, 6.2),
  t(-7.2, 6.9, 7.2, 9.8, 6.2, 21),
  t(-13, 7.4, -9.6, 16, 0, 23),
  t(9.6, 7.4, 13, 16, 0, 20),
  t(-5.8, 13, 5.8, 15, 0, 17),
];

export interface Block { x0: number; z0: number; x1: number; z1: number; h: number }
/** Desks: x0, z0, x1, z1, height. The first is yours. */
export const DESKS: Block[] = [
  { x0: -0.72, z0: -0.88, x1: 0.72, z1: -0.3, h: 0.7 },
  { x0: -5.5, z0: -4.5, x1: -3.4, z1: -3.75, h: 0.74 },
  { x0: -5.9, z0: -5.6, x1: -3.92, z1: -5.05, h: 0.76 },
  { x0: -4.3, z0: -7.3, x1: -3.5, z1: -6.72, h: 0.76 },
  { x0: -1.1, z0: 10.9, x1: 1.1, z1: 11.7, h: 0.76 },
  { x0: 7.0, z0: 5.3, x1: 8.8, z1: 6.0, h: 0.76 },
];
export const BENCH = { x0: 3.0, x1: 3.75, z0: -5.7, z1: -3.45, seat: 0.47 };
export const TABLE: Block = { x0: 2.95, z0: -3.4, x1: 4.2, z1: -2.85, h: 0.45 };
/** Where the eyes are when seated. */
export const CHAIR_EYE = { x: 0, y: 1.05, z: 0 };
export const BENCH_EYE = { x: 2.98, y: 1.14, z: -3.85 };

/** Books that can be taken down: position of the spine and the way it faces. */
export interface Spot { x: number; y: number; z: number; nx: number; nz: number }
/** The gap your own book goes into. */
export const GAP: Spot = { x: 6.7, y: 1.45, z: -7.45, nx: -1, nz: 0 };
export const SPOTS: Spot[] = [
  { x: 8.2, y: 1.5, z: -3.4, nx: -1, nz: 0 },
  { x: 8.2, y: 1.35, z: 1.6, nx: -1, nz: 0 },
  { x: -8, y: 1.5, z: -2.4, nx: 1, nz: 0 },
  { x: -8, y: 1.3, z: 2.5, nx: 1, nz: 0 },
  { x: -3.6, y: 1.55, z: 7.4, nx: 0, nz: -1 },
  { x: 4.4, y: 1.4, z: 7.4, nx: 0, nz: -1 },
  { x: 1.6, y: 1.5, z: 13, nx: 0, nz: -1 },
  { x: -6.6, y: 1.5, z: -5.85, nx: 0, nz: 1 },
];

/* ---------------- rocks on the plain ---------------- */

export interface Rock { x: number; z: number; rx: number; rz: number; h: number; seed: number }
export const ROCKS: Rock[] = (() => {
  const list: Rock[] = [
    { x: -13, z: -84, rx: 17, rz: 8, h: 2.9, seed: 3 },
    { x: 15.6, z: -39, rx: 8.5, rz: 4.2, h: 2.1, seed: 7 },
    { x: 8.6, z: -26, rx: 4.6, rz: 1.5, h: 0.6, seed: 12 },
    { x: 24, z: -52, rx: 12, rz: 3.5, h: 1.7, seed: 15 },
  ];
  const r = rng(8);
  while (list.length < 26) {
    const a = r() * 6.283, d = 30 + r() * 75, x = Math.sin(a) * d, z = -Math.cos(a) * d, rx = 3 + r() * 10;
    if (Math.abs(a) < 0.75 || a > 5.5) continue; // the view north stays as painted
    if (list.some((q) => Math.hypot(q.x - x, q.z - z) < q.rx + rx)) continue;
    list.push({ x, z, rx, rz: rx * (0.3 + r() * 0.4), h: 0.6 + rx * (0.1 + r() * 0.2), seed: 20 + list.length });
  }
  return list;
})();

export function rockShape(q: Rock, x: number, z: number): number {
  const u = (x - q.x) / q.rx, v = (z - q.z) / q.rz, e = u * u + v * v;
  if (e >= 1) return -0.2;
  const s = 6 / q.rx + 0.35;
  const ridge = 1 - Math.abs(fbm(x * s * 0.42 + q.seed, z * s * 0.42, 5, q.seed) * 2 - 1) * 1.7;
  const lump = fbm(x * s * 1.3, z * s * 1.3 + q.seed, 4, q.seed + 5);
  return q.h * Math.pow(1 - e, 0.75) * (0.36 + 0.62 * ridge * ridge + 0.4 * (lump - 0.5)) - 0.1 * e;
}

function plain(x: number, z: number): number {
  let y = 0;
  for (const q of ROCKS) {
    if (Math.abs(x - q.x) < q.rx && Math.abs(z - q.z) < q.rz) y = Math.max(y, rockShape(q, x, z));
  }
  return y;
}

/** How far out you can walk. */
const FAR = 96;

export class ReadingWorld extends BoxWorld {
  constructor() {
    super(plain);
    for (const q of TOWERS) this.add(q.x0, q.y0, q.z0, q.x1, q.y1, q.z1);
    // furniture is never a step to climb, so its boxes are a little taller than it looks
    for (const d of DESKS) this.add(d.x0, 0, d.z0, d.x1, 1, d.z1);
    this.add(BENCH.x0, 0, BENCH.z0, BENCH.x1 + 0.2, 1, TABLE.z1);
    this.add(TABLE.x0, 0, TABLE.z0, TABLE.x1, 1, TABLE.z1);
    this.add(2.3, 0, -5.6, 3.1, 1.2, -4.85); // the reader's legs
  }

  override resolve(...a: Parameters<BoxWorld['resolve']>): void {
    super.resolve(...a);
    const p = a[0], d = Math.hypot(p.x, p.y);
    if (d > FAR) p.multiplyScalar(FAR / d);
  }

  /** The plain has no edge: walking just gets you less and less far. */
  pace(x: number, z: number): number {
    return 1 - 0.85 * clamp((Math.hypot(x, z) - 74) / (FAR - 74), 0, 1);
  }
}

export const inLibrary = (x: number, z: number) => x > -13 && x < 13 && z > -8 && z < 16;
