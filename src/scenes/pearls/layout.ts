/**
 * The Pearl Fishers, metres. You begin on the sand at +z and look along -z, where
 * the engraving was drawn from. The bay lies to the left and behind the rock; the
 * temple stands on a terrace to the right. Blender reads the same numbers
 * (tools/pearls/plan.mjs), so nothing here may import anything.
 */
export const START = { x: 0, z: 12.5 } as const;
/** She stands on the rock, he below it. */
export const LEILA = { x: 0.7, y: 1.95, z: 2.0 } as const;
export const NADIR = { x: 1.9, z: 4.9 } as const;
export const FIRE = { x: -1.15, y: 1.0, z: 0.9 } as const;
/** The great shell the pearls are brought to. */
export const SHELL = { x: -0.5, z: 5.2 } as const;
/** Fishermen on their stones: [x, z, turn, which]. */
export const FISHERS = [[-5.2, 1.1, 1.0, 0], [-4.3, 0.5, 0.5, 1], [-3.75, 1.75, 0.9, 2], [-3.3, 0.7, 0.1, 1], [-2.25, 1.5, -0.7, 0]] as const;
/** A place by the fire, for the end. */
export const SEAT = { x: -3.0, z: 3.3 } as const;
/** Palms: [x, z, height, lean x, lean z, turn]. */
export const PALMS = [[4.6, -2.6, 7.6, -2.5, 0.3, 0.3], [4.9, -4.6, 6.6, -0.5, -0.2, 2.1], [5.4, 0.6, 7.2, 0.5, -0.9, 4.0], [7.2, -0.8, 6.4, 0.9, 0.2, 5.2], [9.6, 3.4, 6.9, -0.8, 0.5, 1.2], [-13, 11, 6.2, 1.6, -0.9, 0.5]] as const;
/** The temple: its front left corner, on a terrace. */
export const TEMPLE = { x: 5.6, z: -13, w: 9, d: 7, y: 2.1, h: 5.4 } as const;
export const CAPE = { x: 2, z: -76, a: 26, b: 11 } as const;

/** Where the oysters lie, in the order of their depth. */
export const BEDS = [[-9, -13], [-10.5, -24.6], [-31.5, -33], [-34, -54], [-62, -34]] as const;
export const ARCH = { x: -10.5, z: -27, leg: 2.9, r: 1.15, h: 3.9 } as const;
export const WRECK = { x: -30, z: -32, turn: 0.7 } as const;
/** A round temple that went under. Air is caught beneath its dome. */
export const THOLOS = { x: -34, z: -54, floor: -12.4, step: 0.6, r: 3.9, column: 0.36, n: 6, inner: 3.35, outer: 4.55, spring: -7.1, top: -3.3, air: -6.35 } as const;
/** A raft over the deep, with diving stones on it. */
export const RAFT = { x: -55, z: -31, a: 2.2, b: 1.6, y: 0.32 } as const;
/** Hollows in the sea floor: [x, z, radius, depth]. */
const HOLLOWS = [[-9, -13, 5, 2.0], [ARCH.x, ARCH.z, 9, 2.4], [-62, -34, 13, 15], [WRECK.x, WRECK.z, 9, 1.2]] as const;
/** Boats at anchor: [x, z, turn]. */
export const BOATS = [[-15, -19, 0.5], [-24, -41, 2.3], [-44, -20, 1.2]] as const;
export const BOUNDS = { x: -28, z: -20, r: 60 } as const;

export const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const shoreZ = (x: number): number => -1 + 9 * smooth(-9, -42, x);
/** Where the eastern shore runs. */
export const shoreX = (z: number): number => 4.5 + 9 * smooth(-12, -36, z);
export const cape = (x: number, z: number): number => (1 - Math.hypot((x - CAPE.x) / CAPE.a, (z - CAPE.z) / CAPE.b)) * 20;
/** Metres inland; below 0, metres from the shore. */
export const inland = (x: number, z: number): number => Math.max(z - shoreZ(x), x - shoreX(z), cape(x, z));

const DEPTH = [[0, 0], [6, 1.3], [14, 3.0], [24, 5.6], [38, 9], [52, 11.5], [90, 14]] as const;
/** Height of sand and sea floor, without the small unevenness the picture adds. */
export function ground(x: number, z: number): number {
  const d = inland(x, z);
  if (d >= 0) {
    const e = x - shoreX(z);
    return 0.85 * (1 - Math.exp(-d / 11)) + Math.sin(x * 0.9 + z * 0.35) * 0.03 * Math.min(1, d) + 1.45 * smooth(-0.6, 1.2, e) * smooth(-4, -11, z) + 4 * smooth(10, 24, x) + 4 * smooth(15, 26, z) + 2 * smooth(2, 9, cape(x, z));
  }
  let k = 1;
  while (k < DEPTH.length - 1 && DEPTH[k][0] < -d) k++;
  const [a, b] = DEPTH[k - 1], [c, e] = DEPTH[k];
  let y = -(b + (e - b) * Math.min(1, (-d - a) / (c - a)));
  y += (Math.sin(x * 0.31 + z * 0.17) + Math.sin(z * 0.43 - x * 0.11)) * 0.22 * smooth(3, 14, -d);
  for (const [hx, hz, r, deep] of HOLLOWS) y -= deep * Math.exp(-(((x - hx) ** 2 + (z - hz) ** 2) / (r * r)));
  const t = smooth(13, 6, Math.hypot(x - THOLOS.x, z - THOLOS.z));
  return y + (THOLOS.floor - y) * t;
}
/** The dome from outside and from inside, or null beside it. */
export const domeTop = (d: number): number | null => (d < THOLOS.outer ? THOLOS.spring + (THOLOS.top - THOLOS.spring) * Math.sqrt(1 - (d / THOLOS.outer) ** 2) : null);
export const domeInside = (d: number): number | null => (d < THOLOS.inner ? THOLOS.spring + (THOLOS.top - 0.35 - THOLOS.spring) * Math.sqrt(1 - (d / THOLOS.inner) ** 2) : null);
/** Columns of the sunken temple. */
export const PILLARS: readonly (readonly [number, number])[] = Array.from({ length: THOLOS.n }, (_, i) => { const a = ((i + 0.5) / THOLOS.n) * Math.PI * 2; return [THOLOS.x + Math.sin(a) * THOLOS.r, THOLOS.z + Math.cos(a) * THOLOS.r] as const; });
