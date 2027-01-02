/**
 * Empty Olympus, metres. The dais is the middle; you begin on a knoll at +z and
 * look along -z. The opening view follows a painting, so the columns stand where
 * they do in it. Blender reads the same numbers (tools/olympus/plan.mjs).
 */
export const HALL = { under: 74, top: 81, r: 5.2 } as const;
/** Twelve columns, one for each of the twelve: [x, z]. The first six are those of the painting. */
export const COLUMNS = [[-75, -21], [-40.5, -6], [-17.5, -53], [22.6, -42], [47.5, -8.5], [76, -16], [-75, 84], [-41, 69], [-20, 106], [22, 104], [47, 71], [76, 80]] as const;
/** The outline of the roof, and the hole in it. */
export const ROOF = [[0, -62], [105, -18], [105, 80], [0, 124], [-105, 80], [-105, -18]] as const;
export const HOLE = { x: 27, z: -16, a: 5.2, b: 4.2 } as const;
/** The dais: its top, and steps that go down and outwards. */
export const DAIS = { r: 22, steps: 5, run: 0.85, rise: 0.3, top: 1.5 } as const;
/** In the middle: five statues in a ring, and a place left free. */
export const RING = { r: 5.4, scale: 1.55 } as const;
export const SEAT = { x: 0, z: 5.4 } as const;

/** In the order you are likely to meet them. `turn`: where the statue stands in the ring, degrees from -z. */
export const GODS = [
  { name: 'HERMES', thing: 'SANDALS', turn: 120 },
  { name: 'ATHENA', thing: 'OWL', turn: -60 },
  { name: 'APOLLO', thing: 'LYRE', turn: 60 },
  { name: 'POSEIDON', thing: 'TRIDENT', turn: -120 },
  { name: 'ZEUS', thing: 'THUNDERBOLT', turn: 0 },
] as const;
/** Where each holds his or her thing, on a figure 1.9 high that faces +z. */
export const HOLD = [[0, 0, 0.02], [-0.36, 1.27, 0.43], [0.27, 1.2, 0.2], [0.52, 0, 0.27], [-0.58, 1.86, 0.1]] as const;
export const statueAt = (i: number): [number, number] => { const a = (GODS[i].turn * Math.PI) / 180; return [Math.sin(a) * RING.r, -Math.cos(a) * RING.r]; };
/** As themselves, out among the clouds: [x, z], and how far they stand below the horizon. */
export const GIANT = { scale: 92, sunk: 54 } as const;
export const GIANTS = [[176, -158], [-78, -166], [92, -164], [-166, -158], [1, -176]] as const;

/** Hermes' sandals flutter from one place to the next. */
export const FLIGHT = [[6, 37], [25, 14], [-19, -17], [0, 0]] as const;
/** What the owl sits on: [x, height, z]. */
export const PERCHES = [[-26, 3.1, -40], [-33, 2.6, 14], [34, 2.9, -22]] as const;
/** What is left of a thirteenth column holds the lyre; a block beside it helps you up. */
export const STUMP = { x: 66, z: 33, r: 5.2, top: 15 } as const;
/** Stones in the sea, out to the one with the trident. They give way slowly. */
export const STONES = [[-52, -84], [-60, -95], [-52, -107], [-61, -119]] as const;
export const ISLET = { x: -52, z: -132, r: 4, top: 0.9 } as const;
export const SEA = -0.7;
/** Nine slabs that lie about until they are needed. [x, z, turn] on the ground; then a winding stair to the hole. */
export const SLABS = [[36, 8, 0.4], [49, -24, 1.2], [60, -2, 0.2], [30, -56, 0.8], [8, -38, 2.1], [57, 14, 1.7], [44, -46, 0.6], [67, -38, 2.6], [39, 26, 1.1]] as const;
export const SLAB = { a: 3.1, b: 2.3, h: 1.1 } as const;
export const slabUp = (i: number): [number, number, number] => { const a = 0.5 + i * 1.02; return [30 + Math.cos(a) * 10.5, 6.8 + i * 8.1, -18 + Math.sin(a) * 10.5]; };
/** The thunderbolt stands in the roof. */
export const BOLT = { x: -6, z: 44 } as const;
/** Flat ruins: [x, z, half x, half z, turn, top]. */
export const RUINS = [[58, 46, 3, 2.4, 0.5, 6.5], [30, 47, 5, 2, 0.22, 0.7], [41, 38, 6, 2.4, -0.14, 0.55], [-34, -24, 7, 1.6, 0.1, 0.5], [24, -28, 8, 1.4, -0.05, 0.45], [-52, 30, 4, 3, 0.7, 0.9]] as const;
/** Heaps of rock: [x, z, radius, height]. They stand at the feet of the columns and around the knoll. */
export const ROCKS = [[-16.4, 51, 4.6, 8.6], [-9.2, 57, 1.9, 2.2], [-8.5, 46, 2.4, 2.3], [-46, 2, 4.6, 3.6], [-33, -2, 3.4, 3.4], [-21, -46, 4.2, 2.7], [-12, -48, 3.4, 2.2], [17, -37, 4.4, 3.1], [27, -36, 3.6, 2.6], [43, -1, 4.6, 2.6], [52, -3, 4.8, 3.3], [41, -11, 3.0, 2.2], [70, -10, 4.4, 4.6], [78, -8, 4.8, 7.4], [-70, -14, 4.6, 4], [0, -74, 9, 6.5], [-10, -78, 7, 4.5], [-20, 60, 4.2, 3]] as const;
export const START = { x: -1.5, z: 68 } as const;
/** Leaves in the painting: a bush beside the dark rock, and small ones here and there. [x, z, size] */
export const BUSHES = [[-9.6, 54.5, 1.5], [-17.5, 57.5, 0.7], [-45, 6, 0.8], [36, -33, 0.7]] as const;
export const SHRUBS = [[6, 60], [10, 55], [-6, 52], [13, 49], [21, 46], [-4.5, 61.5], [8, 41], [-13, 41], [30, 40], [-28, 33], [-30, 8], [30, 6], [-24, -25], [16, -33], [38, -18], [52, 34], [-50, 40], [60, 20]] as const;
/** The meadow: an island, as an ellipse. */
export const ISLAND = { z: 22, a: 120, b: 98 } as const;
/** Height of the meadow: flat, a knoll where you begin, and a beach all round. */
export function ground(x: number, z: number): number {
  const t = Math.max(0, 1 - Math.hypot(x - START.x + 3, z - START.z - 5) / 17), s = Math.hypot(x / ISLAND.a, (z - ISLAND.z) / ISLAND.b), b = Math.min(1, Math.max(0, (s - 0.94) / 0.16));
  return 5.94 * t * t * (3 - 2 * t) - 3.2 * b * b * (3 - 2 * b);
}
