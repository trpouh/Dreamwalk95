/**
 * The Woodpecker: where everything is, in metres. The wall runs from z = 0
 * towards -z, its front looks to -x. Blender reads the same numbers
 * (tools/woodpecker/plan.mjs).
 */
export type Box = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

/** One bay after another: `tile` metres of lattice, four times on top of each other. */
export const BAY = { n: 32, len: 31, foot: 7.75, level: 9.0625, tile: 36.25, rows: 4 } as const;
export const middle = (i: number): number => -15.5 - BAY.len * i;
/** Floodlights: a pair every second bay. */
export const FLOOD = { n: 16, x: -2.6, y: 15.5, z: -15, step: 62 } as const;
export const START = { x: -40, z: 39, turn: 0.367, pitch: 0.365 } as const;

/** Height of the block's roof, and of the deck, the cabin and the gallery. */
export const ROOF = 11, DECK = 26;
/** The concrete the first tower stands on, with a passage under it. */
export const BLOCK: readonly Box[] = [[-3, 0, -19, 27, ROOF, 0], [-1, 6.5, -28.5, 25, ROOF, -19], [-1, 0, -31, 25, ROOF, -28.5]];
/** The concrete under every other bay: two leaning piers and a beam. */
export const PIER = { x0: 0, x1: 25, low: 5.4, half: 1.5, at: 9 } as const;
/** Bays whose openings have been walled up. */
export const walled = (i: number): boolean => i > 1 && i !== 4 && (i * 7 + 3) % 5 < 2;

/** Steps up the end of the block, towards +x. */
export const OUTER = { x: 5, z0: 0, z1: 1.8, n: 36, run: 0.45, rise: ROOF / 36 } as const;
/** Four flights inside the tower, to and fro along x. */
export const INNER = { x0: 9, x1: 14.85, z0: -21.2, zm: -19.7, z1: -18.2, n: 13, run: 0.45, rise: 3.75 / 13, west: 7.4, east: 16.5 } as const;
export const CABIN = { x0: -14, x1: 20, z0: -15, z1: -5, top: 31.5, wall: 9, door: [4, 5.3] } as const;
export const GALLERY = { x0: 6, x1: 8, z0: -96, z1: -26, end: -101 } as const;
export const DECKS: readonly Box[] = [
  [3, DECK - 0.3, INNER.z1, 22, DECK, CABIN.z0], [3, DECK - 0.3, INNER.z0, INNER.x0, DECK, INNER.z1], [INNER.east, DECK - 0.3, INNER.z0, 22, DECK, INNER.z1], [3, DECK - 0.3, -26, 22, DECK, INNER.z0],
  [GALLERY.x0, DECK - 0.2, GALLERY.z0, GALLERY.x1, DECK, GALLERY.z1], [3, DECK - 0.2, GALLERY.end, 11, DECK, GALLERY.z0],
];
/** Steps as boxes: both stairs. */
export function steps(): { outer: Box[]; inner: Box[] } {
  const O = OUTER, I = INNER, outer: Box[] = [], inner: Box[] = [];
  for (let i = 0; i < O.n; i++) outer.push([O.x + i * O.run, (i + 1) * O.rise - 0.4, O.z0, O.x + (i + 1) * O.run + 0.02, (i + 1) * O.rise, O.z1]);
  outer.push([O.x + O.n * O.run, ROOF - 0.4, O.z0, O.x + O.n * O.run + 2.2, ROOF, O.z1]);
  for (let f = 0; f < 4; f++) for (let i = 0; i < I.n; i++) {
    const y = ROOF + f * 3.75 + (i + 1) * I.rise, x = f % 2 ? I.x1 - (i + 1) * I.run : I.x0 + i * I.run;
    inner.push([x - 0.01, y - 0.12, f % 2 ? I.z0 : I.zm + 0.05, x + I.run + 0.01, y, f % 2 ? I.zm - 0.05 : I.z1]);
  }
  for (const [x0, x1, y] of [[I.x1, I.east, 14.75], [I.west, I.x0, 18.5], [I.x1, I.east, 22.25]] as const) inner.push([x0, y - 0.15, I.z0, x1, y, I.z1]);
  return { outer, inner };
}
/** Railings: x, z to x, z, standing on y. */
export type Rail = readonly [x0: number, z0: number, x1: number, z1: number, y: number];
const top = OUTER.x + OUTER.n * OUTER.run;
export const RAILS: readonly Rail[] = [
  // the roof of the block
  [-2.8, -0.2, top, -0.2, ROOF], [top + 2.2, -0.2, 26.8, -0.2, ROOF], [26.8, -0.2, 26.8, -18.8, ROOF], [24.8, -18.8, 26.8, -18.8, ROOF], [24.8, -18.8, 24.8, -30.8, ROOF], [-0.8, -30.8, 24.8, -30.8, ROOF], [-0.8, -30.8, -0.8, -18.8, ROOF], [-2.8, -18.8, -0.8, -18.8, ROOF], [-2.8, -18.8, -2.8, -0.2, ROOF],
  [top, OUTER.z1, top + 2.2, OUTER.z1, ROOF], [top + 2.2, 0, top + 2.2, OUTER.z1, ROOF],
  // the deck, round the hole of the stairs and round its edge
  [INNER.x0, INNER.z1, INNER.east, INNER.z1, DECK], [INNER.east, INNER.z0, INNER.east, INNER.z1, DECK], [INNER.x0, INNER.z0, INNER.east, INNER.z0, DECK], [INNER.x0, INNER.zm, INNER.x0, INNER.z1, DECK],
  [3, -15, 3, -26, DECK], [22, -15, 22, -26, DECK], [20, -15, 22, -15, DECK], [3, -26, GALLERY.x0, -26, DECK], [GALLERY.x1, -26, 22, -26, DECK],
  // the gallery
  [GALLERY.x0, GALLERY.z1, GALLERY.x0, GALLERY.z0, DECK], [GALLERY.x1, GALLERY.z1, GALLERY.x1, GALLERY.z0, DECK], [3, GALLERY.z0, GALLERY.x0, GALLERY.z0, DECK], [GALLERY.x1, GALLERY.z0, 11, GALLERY.z0, DECK], [3, GALLERY.end, 3, GALLERY.z0, DECK], [11, GALLERY.end, 11, GALLERY.z0, DECK], [3, GALLERY.end, 11, GALLERY.end, DECK],
];

/** The ruin out on the plain: a door to the south, a window towards the wall, half a roof. */
export const RUIN = { x0: -74, x1: -57, z0: -64, z1: -55, h: 3.7, door: [-67.5, -65.3], window: [-61.5, -58] } as const;
export const RUINS: readonly Box[] = [
  [RUIN.x0, 0, RUIN.z1 - 0.6, RUIN.door[0], RUIN.h, RUIN.z1], [RUIN.door[1], 0, RUIN.z1 - 0.6, RUIN.x1, RUIN.h, RUIN.z1], [RUIN.door[0], 2.5, RUIN.z1 - 0.6, RUIN.door[1], RUIN.h, RUIN.z1],
  [RUIN.x0, 0, RUIN.z0, RUIN.x1, RUIN.h, RUIN.z0 + 0.6], [RUIN.x0, 0, RUIN.z0, RUIN.x0 + 0.6, RUIN.h, RUIN.z1],
  [RUIN.x1 - 0.6, 0, RUIN.z0, RUIN.x1, 1, RUIN.z1], [RUIN.x1 - 0.6, 0, RUIN.z0, RUIN.x1, RUIN.h, RUIN.window[0]], [RUIN.x1 - 0.6, 0, RUIN.window[1], RUIN.x1, RUIN.h, RUIN.z1], [RUIN.x1 - 0.6, 2.7, RUIN.z0, RUIN.x1, RUIN.h, RUIN.z1],
  [RUIN.x0 - 0.3, RUIN.h, RUIN.z0 - 0.3, RUIN.x1 + 0.3, RUIN.h + 0.45, RUIN.z1 + 0.3],
];
/** The desk at the west window, with the transmitter. */
export const DESK: Box = [-13.2, DECK, -12, -12.1, DECK + 0.85, -8];

/** Where the four recordings hang: a place, and the way your body must point there. */
export const SPOTS = [
  { x: -64, y: 0, z: -59.5, dx: 1, dz: 0.15 },
  { x: 12, y: 0, z: middle(4), dx: -1, dz: -0.55 },
  { x: 1, y: ROOF, z: -5, dx: -1, dz: 0.35 },
  { x: 7, y: DECK, z: -98.5, dx: -1, dz: -0.5 },
] as const;

/** Under concrete, where the knocking cannot wipe a tape. */
export function sheltered(x: number, y: number, z: number): boolean {
  if (y < 6) {
    if (x > RUIN.x0 && x < RUIN.x1 && z > RUIN.z0 && z < RUIN.z1) return true;
    return x > -0.5 && x < 25.5 && z < -19 && z > -BAY.len * BAY.n && (z > -BAY.len || Math.abs(x - 12.5) < 13);
  }
  return y > DECK - 1 && y < CABIN.top && x > CABIN.x0 && x < CABIN.x1 && z > CABIN.z0 && z < CABIN.z1;
}
