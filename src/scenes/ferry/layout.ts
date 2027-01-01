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
/** You come in at the bow and look aft: everybody faces you. */
export const START = { x: 2.43, z: -12.5 };
/** Where the one light is. It has no distance. */
export const FAR = { x: -0.86, y: 0.004, z: -0.51 };

export interface Seat { x: number; z: number }
/** Block from port to starboard, seat in the row, row from the bow, all from 0. */
const seat = (b: number, i: number, row: number): Seat => ({ x: BLOCKS[b].x + (i + 0.5) * SEAT.pitch, z: SEAT.first + row * SEAT.row });
/** What is printed on a ticket: 9C. */
export const seatName = (s: Seat): string => {
  const row = Math.round((s.z - SEAT.first) / SEAT.row), b = BLOCKS.findIndex((q) => s.x > q.x && s.x < q.x + q.n * SEAT.pitch);
  return `${row + 1}${'ABCDEFGHJKLMNPQRST'[b * 6 + Math.floor((s.x - BLOCKS[b].x) / SEAT.pitch)]}`;
};
/** The seat on your ticket. */
export const YOURS = seat(0, 2, 8);

export type Pose = 'sit' | 'sleep' | 'stand' | 'rail';
export type Thing = 'jacket' | 'cup' | 'phone' | 'smoke' | 'can';
/** `glass`: where the windows still show them after they are gone. Each owner of a thing sits under a lamp of their own. */
export interface Soul extends Seat { yaw: number; pose: Pose; coat: number; left: Thing | null; glass: Seat }
/** The other passengers, roughly in the order they go. */
export const SOULS: readonly Soul[] = [
  { ...seat(1, 4, 2), yaw: 0, pose: 'sit', coat: 1, left: 'cup', glass: seat(0, 4, 1) },
  { ...seat(2, 2, 6), yaw: 0, pose: 'sit', coat: 5, left: null, glass: seat(1, 2, 8) },
  { x: -1.4, z: 13.55, yaw: Math.PI, pose: 'stand', coat: 3, left: 'can', glass: seat(2, 4, 1) },
  { ...seat(0, 1, 5), yaw: 0, pose: 'sit', coat: 4, left: 'phone', glass: seat(1, 0, 4) },
  { ...seat(1, 1, 7), yaw: 0, pose: 'sleep', coat: 2, left: null, glass: seat(0, 0, 6) },
  { ...seat(2, 4, 3), yaw: 0, pose: 'sleep', coat: 0, left: 'jacket', glass: seat(2, 2, 5) },
  { ...seat(2, 0, 1), yaw: 0, pose: 'sit', coat: 2, left: null, glass: seat(2, 5, 7) },
  { x: 9.0, z: -9.4, yaw: -Math.PI / 2, pose: 'rail', coat: 6, left: 'smoke', glass: seat(2, 0, 9) },
  { ...YOURS, yaw: 0, pose: 'sleep', coat: 1, left: null, glass: seat(1, 5, 2) },
];
/** The one at the far rail. */
export const FIGURE: Soul = { x: 8.5, z: -11.2, yaw: Math.PI, pose: 'stand', coat: 2, left: null, glass: YOURS };
