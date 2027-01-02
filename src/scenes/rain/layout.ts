/**
 * The Rain Gate: a narrow valley along z, metres. You start near the origin and
 * look along -z at the ring; the stream runs through it. Through the ring the
 * weather changes, beside it it does not: both are needed. Blender reads the ring
 * from here too (tools/rain/plan.mjs).
 */
/** The gate: middle, outer and inner radius, half its thickness. It faces along z. */
export const RING = { x: 0, y: 7.2, z: -72, R: 14, r: 9.6, half: 2.5 } as const;
export const START = { x: 2.2, z: 1.0 } as const;
/** How far you can go. */
export const ENDS = { near: 9, far: -126 } as const;
/** Where the three bowls are at first. The second is across the stream, the third under the slab. */
export const BOWLS = [{ x: 4.6, z: -20 }, { x: -9.6, z: -29 }, { x: 15.2, z: -47 }] as const;
/** The leaning slab: no rain falls below it. */
export const SLAB = { x: 15.4, z: -47, rx: 3.1, rz: 3.3, y: 2.9 } as const;
/** Cairns beside the bowls, to be seen from far away, and two at the path round the ring. */
export const CAIRNS = [{ x: 6.3, z: -21.2 }, { x: -11.6, z: -30.4 }, { x: 10.9, z: -44.2 }, { x: 16.4, z: -65.5 }, { x: 17.6, z: -79 }] as const;

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 1 inside the ring, 0 some way from it. */
const gate = (z: number) => 1 - smooth(4, 16, Math.abs(z - RING.z));
/** Middle of the stream at z, and half its width when it rains. */
export const stream = (z: number): number => (1 - gate(z)) * (1.9 * Math.sin(z * 0.13 + 0.55) + 0.9 * Math.sin(z * 0.31 + 2.0) - 0.9) - 3.4 * smooth(-16, 0, z);
export const wide = (z: number): number => 1.15 + (1 - gate(z)) * (0.50 * Math.sin(z * 0.43 + 1.0) + 0.35 * Math.sin(z * 1.1) + 0.3 * Math.exp(-(((z + 10) / 5) ** 2)));
/** Where the floor ends and the slopes begin: left and right. */
export const foot = (z: number, side: number): number => (side < 0 ? 17.5 + 2.0 * Math.sin(z * 0.07) : 15.5 + 1.6 * Math.sin(z * 0.09 + 1.0)) + (side < 0 ? -4.2 : 3.4) * gate(z) - 2.5 * smooth(-90, -140, z);
