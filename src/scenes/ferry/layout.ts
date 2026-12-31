/** The night ferry, in metres. The bow is -z, the main deck is at height 0. */
export const CABIN = { w: 7, z0: -14, z1: 15, h: 2.45 };
export const WALL = 0.16;
export const DECK = { w: 9.4, z0: -13.2, aft: 25 };
export const SEA = -6.2;
/** Side doors to the deck: middle and half width. */
export const DOOR = { z: 9.2, half: 0.62, h: 2.08 };
/** Windows along both sides: middles. */
export const WINDOWS = [-12.6, -10.5, -8.4, -6.3, -4.2, -2.1, 0, 2.1, 4.2, 6.3, 12.6] as const;
export const SEAT = { pitch: 0.53, row: 1.25, first: -10.4, rows: 11 };
/** Left edge of each block of seats, and seats across. */
export const BLOCKS = [{ x: -6.45, n: 6 }, { x: -1.59, n: 6 }, { x: 3.27, n: 6 }] as const;
/** Fluorescent panels in the ceiling: two rows of five. */
export const PANELS = [-10.5, -5, 0.5, 6, 11.5].flatMap((z) => [{ x: -3.2, z }, { x: 3.2, z }]);
export const TV = { x: 0, y: 1.92, z: CABIN.z0 + 0.32, w: 1.24, h: 0.72 };
export const VENDING = [{ x: -2.6, w: 0.95 }, { x: -1.4, w: 0.95 }] as const;
export const START = { x: 2.4, z: 7.2 };
/** Where the one light is. It has no distance. */
export const FAR = { x: -0.86, y: 0.004, z: -0.51 };

export type Pose = 'sit' | 'sleep' | 'stand' | 'rail';
export interface Soul { x: number; z: number; yaw: number; pose: Pose; coat: number; left: 'jacket' | 'cup' | 'phone' | 'smoke' | 'can' }
const seat = (b: number, i: number, row: number) => ({ x: BLOCKS[b].x + (i + 0.5) * SEAT.pitch, z: SEAT.first + row * SEAT.row });
/** The other passengers. Fewer than you remember. */
export const SOULS: readonly Soul[] = [
  { x: 9.0, z: 12.0, yaw: -Math.PI / 2, pose: 'rail', coat: 2, left: 'smoke' },
  { ...seat(1, 4, 2), yaw: 0, pose: 'sit', coat: 1, left: 'cup' },
  { x: -1.4, z: 13.55, yaw: Math.PI, pose: 'stand', coat: 3, left: 'can' },
  { ...seat(0, 1, 7), yaw: 0, pose: 'sit', coat: 4, left: 'phone' },
  { ...seat(2, 5, 4), yaw: 0, pose: 'sleep', coat: 0, left: 'jacket' },
];
