/**
 * The Spillway: a round shaft around the y axis, metres. Angles are in degrees
 * along the wall: 0 is the left side (-x), 90 the far side (-z). The walkway is
 * at y = 0. Blender reads the same numbers (tools/spillway/plan.mjs).
 */
export const DEG = Math.PI / 180;
/** Walkway between its parapet and the wall. */
export const WALK = { r0: 50, r1: 55, from: -38, to: 103 } as const;
export const SHAFT = { wall: 57, low: 46.5, top: 130, bottom: -110 } as const;
/** The great pipe above the walkway. */
export const PIPE = { r: 54.5, y: 14, radius: 6.2, gap: 5.5 } as const;
/** Where the pipe is open and a gate can come down. */
export const GATE_AT = [-8, 47, 70, 96] as const;
export const SWITCH_AT = 37.5;
/** The burst pipe. */
export const BURST_AT = 84;
/** Footbridge, from the walkway to the station and on into the water. It runs along x. */
export const BRIDGE = { z: -25, y: -3, half: 1, x0: -38.5, x1: -13.4, x2: -0.6, x3: 27 } as const;
/** The station: eight sides, two floors. */
export const STATION = { x: -7, z: -25, low: -3, high: 1, a: 6.4, b: 5.5 } as const;
/** Inside: the stairs along the north wall. */
export const STAIRS = { x0: -10.6, z0: -30.4, z1: -28.9, steps: 8, run: 0.72 } as const;
/** Things to use: [x, y, z]. */
export const SPARE = [-9.5, -1.5, -19.0] as const;
export const LEVER = [-2.7, 1, -25] as const;
export const LOG = [-7.5, 1, -20.6] as const;
/** The falling water: part of an upright cylinder. */
export const FALL = { x: 46, z: -22, r: 42, top: 84 } as const;
/** What it hides: a round gate in front of the wall, turned towards the axis by `turn`. */
export const PORTAL = { x: 35, y: 9, z: -25, r: 15, turn: 0.62 } as const;
export const START = { angle: -25, r: 51.6 } as const;
export const at = (deg: number, r: number): [number, number] => [-r * Math.cos(deg * DEG), -r * Math.sin(deg * DEG)];
/** The turn that makes a model's +z look at the axis of the shaft. */
export const facing = (deg: number): number => Math.PI / 2 - deg * DEG;
