import type { Trouble } from './works';

/** The Drowned Ring, in metres. Seen along -z; water at height 0, x to the right. */
export const RING = { y: 31, z: -55, inner: 39.5, outer: 43, deep: 125 };
/** How far you can pole. Only in front of the ring does the water go on. */
export const REACH = { x: 97, near: 7, far: -9.5, gate: 17, through: -72 };
/** Where the boat and the camera begin: this is the picture the world was made after. */
export const START = { x: 13.7, view: 21 };
/** The eyes on the rim: angles round the ring, far enough apart as seen from every lamp. */
export const EYES = [178, 105, 4, 85].map((a) => (a * Math.PI) / 180);
/** Birds sleep on this one. */
export const ROOST = 2;
/** The old lamps on their piers, left to right, and what is wrong with each. `from`, `to`: how far it turns. */
export const LAMPS: readonly { x: number; z: number; trouble: Trouble; from: number; to: number }[] = [
  { x: -84, z: -13, trouble: 'glass', from: 0.12, to: 1.45 },
  { x: -46, z: -13, trouble: 'vines', from: 0.12, to: 1.62 },
  { x: 58, z: -13, trouble: 'none', from: Math.PI - 0.12, to: Math.PI - 1.62 },
  { x: 92, z: -13, trouble: 'adrift', from: Math.PI - 0.05, to: Math.PI - 1.45 },
];
export const LAMP_Y = 7.2;
/** The missing glass, and where the raft with the fourth lamp drifted to. */
export const GLASS = { x: -66, z: 5.2 };
export const RAFT = { x: 73, z: 3.5 };
/** Broken posts in the water: x, z, radius, height, lean. */
export const STUMPS: readonly (readonly [number, number, number, number, number])[] = [
  [-20, 4.6, 0.3, 1.1, 0.5], [-34, -5.5, 0.4, 2.6, -0.2], [-54, 1.0, 0.4, 1.4, 0.4], [-60, -6.5, 0.35, 1.3, -0.5], [-75, -2.2, 0.5, 2.9, 0.15], [-92, 3.5, 0.4, 1.9, -0.4],
  [47, 5.4, 0.35, 1.1, -0.5], [52, -4.5, 0.4, 2.2, 0.2], [66, -6.2, 0.4, 1.6, -0.4], [80, 6.0, 0.35, 1.3, 0.5], [84, -1.2, 0.5, 2.9, -0.16], [96, 1, 0.4, 1.8, -0.3],
];
