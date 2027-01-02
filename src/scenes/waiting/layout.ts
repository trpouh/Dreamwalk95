/**
 * What Is Waiting: metres. The walk starts at the origin and looks along -z;
 * the observatory stands on the hill ahead. The opening view follows a picture,
 * so most places were worked out from points in it and a guessed distance.
 * Blender reads the same numbers (tools/waiting/plan.mjs).
 */
type P2 = readonly [number, number];
/** Where he stands at first, and the eye behind him. */
export const START = { x: -2.4, z: 0 } as const;
export const EYE = { x: 0, y: 2.5, z: 11.6, pitch: 0.1095, fov: 40 } as const;

/** The observatory: round storeys about one axis. Each is a terrace at `y` between r0 (the next wall) and r1 (its own edge). Angles: 0 faces the start, negative is left. */
export const HOUSE = { x: 15, z: -392 } as const;
export const SKIRT = { r0: 75, r1: 81, y: 59 } as const;
export const TIER1 = { r0: 57, r1: 75, y: 72 } as const;
export const TIER2 = { r0: 41.5, r1: 57, y: 86 } as const;
export const ROOF = { r0: 28.6, r1: 41.5, y: 113 } as const;
/** The great dome on the roof: a low ring of wall, then the shell. The slit looks towards the start when closed. */
export const DOME = { r: 28.6, wall: 5, squash: 1.1, slit: 4.6 } as const;
/** Outside stairs, each along the wall of the next storey: from angle a0 at y0 to a1 at y1, then a landing of `land` radians. */
export const STAIRS = [
  { a0: -0.86, a1: -1.2, y0: 59, y1: 72, r0: 75, r1: 77.8, land: -0.07 },
  { a0: -1.36, a1: -1.8, y0: 72, y1: 86, r0: 57, r1: 59.8, land: -0.08 },
  { a0: -2.05, a1: -0.84, y0: 86, y1: 113, r0: 41.5, r1: 44.3, land: 0.08 },
] as const;
/** The way in from the hill, and the door of the dome: angle and half width. */
export const GATE = { a: -0.566, w: 0.075 } as const;
export const DOOR = { a: -0.62, w: 0.075 } as const;
export const ENTRANCE = { a: -0.50, w: 0.24, high: 7.6 } as const;
/** The smaller dome on the first terrace, the vault on the roof. */
export const SMALL = { a: -0.584, r: 58, size: 17.5, wall: 6.5 } as const;
export const VAULT = { a: -1.22, r: 34.4, size: 6.4 } as const;
/** The telescope stands on the axis; you work it from here. */
export const PIER = { r: 4.4 } as const;
export const DESK = { a: -0.62, r: 7.4 } as const;

/** The path, from behind you to the door, then round the left of the building and out of sight. Points and half width. */
export const PATH: readonly (readonly [number, number, number])[] = [
  [-3.6, 24, 1.5], [-2.8, 12, 1.6], [-2.3, 2, 1.55], [-2.2, -8, 1.5], [-2.6, -17, 1.6], [-4.4, -26, 1.7], [-4.6, -33, 1.9], [-1, -41, 2.3], [5, -49, 2.5], [10.6, -58, 2.4], [11.5, -65, 2.1], [8.6, -74, 1.8], [5, -86, 1.5], [1.2, -105, 1.35], [-0.4, -128, 1.25],
  [3.4, -150, 1.2], [13.5, -167, 1.2], [12.2, -182, 1.1], [20, -196, 1.1], [16.8, -213, 1.1], [24, -234, 1.0], [32.5, -254, 1.0], [28, -264, 0.95], [11, -286, 0.9], [-1.5, -299, 0.95], [-14, -311, 1.0], [-25, -319, 1.3], [-33, -322.5, 1.4],
  [-47, -329, 1.1], [-62, -345, 1.0], [-71, -366, 1.0], [-73.5, -390, 1.0], [-69, -415, 1.0],
];
/** A side path that leads to nothing much. */
export const SPUR: readonly (readonly [number, number, number])[] = [[17.5, -212, 1], [9.6, -226, 0.8], [-3.2, -232, 0.8], [-12.7, -241, 0.8], [-7, -251, 0.7], [11, -259, 0.6], [28, -264, 0.7]];
/** Lenses, off the path: each glints at the hour of its own height. */
export const LENSES: readonly P2[] = [[-52, -225], [66, -290], [-66, -312]];
/** Rocks: x, z, size, which model. */
export const ROCKS: readonly (readonly [number, number, number, number])[] = [
  [21, -124, 5.2, 0], [13.5, -123, 2.6, 3], [27, -128, 2.0, 2], [33, -197, 5.4, 1], [25, -208, 5.0, 2], [28.4, -205, 3.0, 4], [-37, -214, 5.2, 3], [-46, -216, 4.4, 1], [-54, -214, 3.2, 4], [-31, -214, 2.6, 2], [-36, -150, 4.0, 2], [-30, -149, 1.8, 3], [-28, -143, 1.4, 4],
  [56, -98, 2.6, 0], [59, -99, 2.0, 2], [-10, -294, 5.0, 1], [-3, -290, 3.6, 2], [3.5, -291, 3.8, 3], [38, -292, 6, 3], [47, -296, 4.5, 2], [-60, -277, 4.2, 3], [-41, -285, 4.0, 1], [-26, -277, 3.2, 2],
  [-55, -227.5, 2.6, 0], [-49.5, -228, 1.9, 3], [69, -293, 3.4, 1], [63, -293.5, 2.5, 4], [-69.5, -313.5, 2.8, 2], [-63, -315, 2.2, 0],
];
/** The firs of the picture; the rest are strewn. */
export const FIRS: readonly (readonly [number, number, number])[] = [[13.8, -40.5, 3.9], [16.1, -41.5, 2.6], [17.4, -42, 3.6], [19.3, -41.5, 3.5], [18.3, -40.6, 1.8], [15, -41.8, 1.9], [17.6, -19.5, 3.0], [19, -20.3, 2.8]];
