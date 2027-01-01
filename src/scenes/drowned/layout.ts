import type { Trouble } from './works';

/** The Drowned Ring, in metres. Seen along -z; water at height 0, x to the right. */
export const RING = { y: 26, z: -55, inner: 31, outer: 35.5, deep: 30 };
/** How far you can pole. Only in front of the ring does the water go on. */
export const REACH = { x: 97, near: 7, far: -9.5, gate: 13, through: -74 };
/** The eyes on the rim: angles round the ring. */
export const EYES = [150, 105, 20, 65].map((a) => (a * Math.PI) / 180);
/** Birds sleep on this one. */
export const ROOST = 2;
/** The old lamps on their piers, left to right, and what is wrong with each. `from`, `to`: how far it turns. */
export const LAMPS: readonly { x: number; z: number; trouble: Trouble; from: number; to: number }[] = [
  { x: -72, z: -13, trouble: 'glass', from: 0.12, to: 1.45 },
  { x: -36, z: -13, trouble: 'vines', from: 0.12, to: 1.62 },
  { x: 40, z: -13, trouble: 'none', from: Math.PI - 0.12, to: Math.PI - 1.62 },
  { x: 86, z: -13, trouble: 'adrift', from: Math.PI - 0.1, to: Math.PI - 1.45 },
];
export const LAMP_Y = 7.2;
/** The missing glass, and where the raft with the fourth lamp drifted to. */
export const GLASS = { x: -54, z: 5.2 };
export const RAFT = { x: 62, z: 3.5 };
/** Broken posts in the water: x, z, radius, height, lean. */
export const STUMPS: readonly (readonly [number, number, number, number, number])[] = [
  [-17, 4.6, 0.5, 2.3, 0.35], [-27, -4.5, 0.6, 4.2, -0.2], [-45, 1.0, 0.6, 2.8, 0.25], [-48, -6.5, 0.45, 2.1, -0.4], [-63, -2.2, 0.7, 4.6, 0.12], [-82, 3.5, 0.6, 3.1, -0.3], [-88, -5, 0.5, 2, 0.5],
  [21, 5.4, 0.45, 1.7, -0.45], [29, 4.9, 0.55, 2.3, 0.4], [33, -5.0, 0.6, 3.6, 0.15], [52, -4.2, 0.6, 2.6, -0.3], [56, 6.3, 0.5, 2.2, 0.3], [72, -1.2, 0.7, 4.4, -0.14], [79, 5.2, 0.5, 2, 0.45], [93, 1, 0.6, 3, -0.25],
];
