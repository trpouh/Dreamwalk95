import { valueNoise } from '../../core/noise';

/**
 * Where everything is, in art pixels (x right, y DOWN). Three rows of trees
 * can be walked: 0 the meadow, 1 the firs behind it, 2 the deep wood. The way
 * up zigzags through them, and boughs marked as gates lead from one to the next.
 */

export type Row = 0 | 1 | 2;

/** Camera centre in the opening view. */
export const OPENING = { x: 160, y: 90 };
export const START_X = 150;

/** Far edge of the meadow, where the wood begins. */
export const crest = (x: number) => 105 + 0.192 * (x - 62) + (valueNoise(x / 37, 3.3, 7) - 0.5) * 5;
const smoothCrest = (x: number) => 105 + 0.192 * (x - 62);
/** Ground underfoot, per row. */
export function groundY(row: Row, x: number): number {
  if (row === 0) return smoothCrest(x) + 9.5;
  return smoothCrest(x) - (row === 1 ? 3 : 10);
}
/** How far you can walk on each row's ground. */
export const LIMITS: Record<Row, [number, number]> = { 0: [-70, 634], 1: [352, 690], 2: [430, 720] };

export interface Tree { row: Row; x: number; top: number; w: number }
export const TREES: Tree[] = [
  { row: 0, x: 400, top: 40, w: 44 }, { row: 0, x: 478, top: -84, w: 52 }, { row: 0, x: 566, top: -6, w: 42 },
  { row: 1, x: 430, top: -118, w: 54 }, { row: 1, x: 510, top: -262, w: 58 }, { row: 1, x: 594, top: -232, w: 54 },
  { row: 2, x: 468, top: -300, w: 54 }, { row: 2, x: 550, top: -352, w: 60 }, { row: 2, x: 640, top: -528, w: 82 },
];

export interface BoughDef { row: Row; x: number; y: number; w: number; /** Which side of its trunk it grows on. */ side: 1 | -1; wood?: boolean }
const b = (row: Row, x: number, y: number, w: number): BoughDef => {
  let near = TREES[0], d = 1e9;
  for (const t of TREES) if (t.row === row && Math.abs(t.x - x) < d) { near = t; d = Math.abs(t.x - x); }
  return { row, x, y, w, side: x >= near.x ? 1 : -1 };
};

export const BOUGHS: BoughDef[] = [
  // meadow firs
  b(0, 422, 152, 40), b(0, 380, 127, 36), b(0, 420, 101, 36), b(0, 457, 77, 36), b(0, 500, 53, 38),
  b(0, 457, 28, 36), b(0, 499, 3, 36), b(0, 458, -20, 46),
  // out to the kite
  b(0, 546, 42, 34), b(0, 588, 22, 36),
  // the firs behind: a way up from the ground, in case you fall
  b(1, 452, 144, 36), b(1, 408, 117, 36), b(1, 451, 90, 36), b(1, 409, 63, 36), b(1, 452, 36, 36), b(1, 410, 8, 36),
  b(1, 458, -20, 46), b(1, 410, -46, 36), b(1, 449, -71, 36), b(1, 489, -95, 36), b(1, 531, -120, 38), b(1, 573, -144, 36),
  b(1, 616, -168, 42), b(1, 574, -193, 36), b(1, 532, -217, 36), b(1, 488, -242, 46),
  // the deep wood, again with a way up from the ground
  ...Array.from({ length: 16 }, (_, i) => b(2, i % 2 ? 530 : 572, 170 - i * 27, 38)),
  b(2, 488, -242, 46), b(2, 530, -266, 36), b(2, 571, -291, 36), b(2, 616, -316, 40), b(2, 663, -341, 40), b(2, 617, -366, 40),
  b(2, 662, -391, 42), b(2, 619, -416, 38), b(2, 660, -441, 38), b(2, 622, -466, 36), b(2, 658, -491, 36),
  { row: 2, x: 640, y: -517, w: 62, side: 1, wood: true },
];
export const PERCH = { x: 640, y: -517 };

/** Places where W leads to another row. `to` is where you end up; the spot itself has the same coordinates in both rows. */
export interface Gate { row: Row; to: Row; x: number; y: number; reach: number; text: string }
export const GATES: Gate[] = [
  { row: 0, to: 1, x: 458, y: -20, reach: 20, text: '[W] BEHIND THE FIRS' },
  { row: 1, to: 0, x: 458, y: -20, reach: 20, text: '[W] BACK TO THE FRONT' },
  { row: 1, to: 2, x: 488, y: -242, reach: 20, text: '[W] INTO THE DEEP WOOD' },
  { row: 2, to: 1, x: 488, y: -242, reach: 20, text: '[W] BACK' },
  // from the ground there is only the way out
  { row: 1, to: 0, x: 380, y: groundY(1, 380), reach: 16, text: '[W] OUT TO THE MEADOW' },
  { row: 2, to: 1, x: 470, y: groundY(2, 470), reach: 16, text: '[W] TOWARDS THE LIGHT' },
];

export type FindId = 'radio' | 'fox' | 'kite' | 'nest' | 'owl' | 'perch';
export interface Find { id: FindId; row: Row; x: number; y: number; reach: number; text: string }
export const FINDS: Find[] = [
  { id: 'radio', row: 0, x: -54, y: groundY(0, -54), reach: 17, text: '[E] TURN THE DIAL' },
  { id: 'fox', row: 0, x: 622, y: groundY(0, 622), reach: 20, text: '[E] SIT WITH THE FOX' },
  { id: 'kite', row: 0, x: 598, y: 22, reach: 16, text: '[E] FREE THE KITE' },
  { id: 'nest', row: 1, x: 628, y: -168, reach: 16, text: '[E] LISTEN' },
  { id: 'owl', row: 2, x: 650, y: -391, reach: 16, text: '[E] KNOCK' },
  { id: 'perch', row: 2, x: 640, y: -517, reach: 34, text: '[E] LIE DOWN' },
];

/* ---------------- light ---------------- */

/** Sunbeams are stripes of constant x - SLOPE * (y - 10). */
export const SLOPE = 1.3;
export interface Beam { at: number; half: number; /** Screen row where green turns to gold. */ gold: number; phase: number; swing: number; /** Part of the opening picture. */ first: boolean }
export const BEAMS: Beam[] = [
  { at: 46.5, half: 9.5, gold: 40, phase: 0, swing: 9, first: true },
  { at: 5, half: 17.5, gold: -40, phase: 1, swing: 7, first: true },
  { at: -23, half: 11, gold: 66, phase: 2, swing: 7, first: true },
  { at: -48, half: 14.5, gold: 44, phase: 3, swing: 9, first: true },
  { at: -128, half: 22, gold: 20, phase: 1, swing: 14, first: false },
  { at: 262, half: 21, gold: 36, phase: 0.4, swing: 22, first: false },
  { at: 338, half: 15, gold: 20, phase: 2.2, swing: 20, first: false },
  { at: 420, half: 25, gold: 30, phase: 4.1, swing: 24, first: false },
  { at: 512, half: 17, gold: 16, phase: 5.2, swing: 22, first: false },
  { at: 604, half: 26, gold: 34, phase: 1.1, swing: 26, first: false },
  { at: 706, half: 18, gold: 22, phase: 3.3, swing: 24, first: false },
  { at: 800, half: 28, gold: 30, phase: 0.2, swing: 26, first: false },
  { at: 910, half: 24, gold: 24, phase: 2.7, swing: 26, first: false },
  { at: 1024, half: 30, gold: 30, phase: 4.6, swing: 28, first: false },
  { at: 1146, half: 26, gold: 24, phase: 5.9, swing: 26, first: false },
  { at: 1262, half: 34, gold: 24, phase: 1.9, swing: 26, first: false },
];
/** Above this the wood ends and the sun is everywhere. */
export const CANOPY = -478;
