/**
 * Dimensions of the rooftop building. The roof surface is y = 0; floors lie
 * below it. The stairwell (and the hut on top of it) is the square
 * x 0..6, z -6..0, at the same place on every storey.
 */
export const X0 = -14, X1 = 14, Z0 = -12, Z1 = 8;
/** Storey height and thickness of the floor slabs. */
export const FH = 3.4, SLAB = 0.25;
export const FLOORS = 3;
/** Roof slab height of the hut. */
export const HUT = 3.55;
/** The corridor runs along z between these x. */
export const CX0 = -2.4, CX1 = 0;

export const DOOR_W = 1.1, DOOR_H = 2.2;
/** Centre (z) of the stairwell door on every level. */
export const STAIR_DOOR_Z = -4.2;
export const EXIT_X = -1.2;

/** Floor height of storey `i` (0 = directly below the roof). */
export const floorY = (i: number) => -(i + 1) * FH;

export interface Room { x0: number; x1: number; z0: number; z1: number; y: number }

/** True inside the hut or anywhere below the roof slab. */
export function indoors(x: number, y: number, z: number): boolean {
  return y < -0.2 || (y < HUT - 0.3 && x > 0.1 && x < 5.9 && z > -5.9 && z < -0.1);
}
