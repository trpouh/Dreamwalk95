/**
 * Song data for the graveyard's distant carillon, kept from the original
 * ambience: "Sons de Carrilhões" played in minor by a far-off bell tower.
 */

/** Semitones above D4 and length in beats (quarter notes); `null` pitch is a rest. */
type Note = [number | null, number];
/** One 2/4 bar: chord (root in semitones above D4) plus its melody notes. No chord = pickup. */
export type Bar = { root?: number; kind?: 'm' | 'M' | '7'; melody: Note[] };

/*
 * "Sons de Carrilhões" (João Pernambuco), melody transcribed from the guitar
 * score and moved from major to minor: A section D major -> D minor
 * (C# kept as leading tone), B section G major -> G minor. 0 = D4, 12 = D5, 24 = D6.
 */
const Dm = { root: 0, kind: 'm' } as const;
const A7 = { root: 7, kind: '7' } as const;
const Gm = { root: 5, kind: 'm' } as const;
const D7 = { root: 0, kind: '7' } as const;
const C7 = { root: -2, kind: '7' } as const;
const Cm = { root: -2, kind: 'm' } as const;

const PICKUP: Note[] = [[null, 0.25], [24, 0.25], [12, 0.25], [15, 0.25]];
const A_BODY: Bar[] = [
  { ...A7, melody: [[23, 1.25], [20, 0.25], [19, 0.25], [17, 0.25]] },
  { ...Gm, melody: [[8, 1.25], [8, 0.25], [11, 0.25], [12, 0.25]] },
  { ...A7, melody: [[15, 1.25], [14, 0.25], [19, 0.25], [15, 0.25]] },
  { ...Dm, melody: [[8, 1.25], [19, 0.25], [15, 0.25], [12, 0.25]] },
  { ...Dm, melody: [[8, 0.25], [7, 0.25], [3, 0.25], [0, 0.25], [3, 0.5], [2, 0.5]] },
  { ...Gm, melody: [[2, 0.25], [8, 0.5], [8, 0.5], [8, 0.25], [11, 0.25], [12, 0.25]] },
  { ...A7, melody: [[15, 1.25], [14, 0.25], [19, 0.25], [15, 0.25]] },
  { ...Dm, melody: [[8, 1.25], [24, 0.25], [12, 0.25], [15, 0.25]] },
  { ...A7, melody: [[23, 1.25], [20, 0.25], [19, 0.25], [17, 0.25]] },
  { ...Gm, melody: [[8, 1.25], [8, 0.25], [11, 0.25], [12, 0.25]] },
  { ...A7, melody: [[15, 1.25], [14, 0.25], [19, 0.25], [15, 0.25]] },
  { ...Dm, melody: [[8, 1.25], [7, 0.25], [3, 0.25], [0, 0.25]] },
  { ...A7, melody: [[1, 0.25], [2, 0.25], [5, 0.25], [10, 0.25], [11, 0.25], [14, 0.25], [17, 0.25], [20, 0.25]] },
  { ...Gm, melody: [[19, 0.25], [17, 0.25], [14, 0.25], [8, 0.25], [5, 0.25], [2, 0.25], [-1, 0.25], [-4, 0.25]] },
  { ...A7, melody: [[-5, 0.25], [7, 0.25], [3, 0.25], [0, 0.25], [7, 0.5], [11, 0.5]] },
];
const A_END1: Bar = { ...Dm, melody: [[12, 1], ...PICKUP] };
const A_END2: Bar = { ...Dm, melody: [[12, 1], [24, 1]] };

const B_BODY: Bar[] = [
  { ...Gm, melody: [[12, 0.25], [12, 0.5], [12, 0.25], [13, 0.5], [12, 0.5]] },
  { ...D7, melody: [[16, 1.25], [22, 0.25], [16, 0.25], [22, 0.25]] },
  { ...D7, melody: [[22, 0.25], [22, 0.5], [22, 0.25], [22, 0.5], [22, 0.5]] },
  { ...Gm, melody: [[24, 1.25], [20, 0.25], [25, 0.25], [24, 0.25]] },
  { ...Gm, melody: [[20, 0.25], [17, 0.25], [12, 0.25], [8, 0.25], [5, 0.25], [8, 0.25], [12, 0.25], [24, 0.25]] },
  { ...D7, melody: [[22, 0.25], [20, 0.25], [19, 0.25], [18, 0.25], [17, 0.25], [16, 0.25], [13, 0.25], [12, 0.25]] },
  { ...D7, melody: [[16, 1.25], [13, 0.25], [19, 0.25], [16, 0.25]] },
  { ...D7, melody: [[13, 1], [12, 0.75], [10, 0.25]] },
  { ...Gm, melody: [[12, 0.25], [12, 0.5], [12, 0.25], [13, 0.5], [12, 0.5]] },
  { ...D7, melody: [[16, 1.25], [22, 0.25], [16, 0.25], [22, 0.25]] },
  { ...D7, melody: [[22, 0.25], [22, 0.5], [22, 0.25], [22, 0.5], [22, 0.5]] },
  { ...Gm, melody: [[24, 1.25], [20, 0.25], [25, 0.25], [24, 0.25]] },
  { ...C7, melody: [[20, 0.25], [17, 0.25], [14, 0.25], [12, 0.25], [8, 0.25], [5, 0.25], [2, 0.25], [0, 0.25]] },
  { ...Cm, melody: [[-2, 0.25], [1, 0.25], [7, 0.25], [10, 0.25], [1, 0.25], [5, 0.25], [8, 0.25], [13, 0.25]] },
  { ...D7, melody: [[0, 0.25], [5, 0.25], [8, 0.25], [12, 0.25], [10, 0.5], [16, 0.5]] },
];
const B_END1: Bar = { ...Gm, melody: [[17, 1], [null, 1]] };
const B_END2: Bar = { ...Gm, melody: [[17, 1], ...PICKUP] };

// pickup, A A (repeat), B B (repeat), D.S. al Fine back to A
export const SONG: Bar[] = [
  { melody: PICKUP },
  ...A_BODY, A_END1,
  ...A_BODY, A_END2,
  ...B_BODY, B_END1,
  ...B_BODY, B_END2,
  ...A_BODY, A_END2,
];
export const D4 = 293.66;
export const BEAT = 1.2; // seconds per quarter note (the original choro is much faster)
export const semiHz = (semi: number) => D4 * Math.pow(2, semi / 12);
/** Folds a pitch class into [lo, lo + 12). */
export const fold = (semi: number, lo: number) => lo + ((((semi - lo) % 12) + 12) % 12);
