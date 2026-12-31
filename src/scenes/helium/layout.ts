/** Helium City: where the important things stand. Metres; the view of the first picture looks along -z. */

/** Direction to the sun: low on the left, so faces towards the usual view stay dark and full of windows. */
const l = Math.hypot(0.8, 0.44, 0.3);
export const SUN = { x: -0.8 / l, y: 0.44 / l, z: -0.3 / l };

/** The causeway: a raised deck along z with a cross street through the first plaza. */
export const DECK_Y = 60;
export const DECK_HALF = 34;
export const DECK_Z: readonly [number, number] = [1000, -2700];
export const CROSS_X = 1700;
export const PLAZAS = [{ z: 0, r: 96, cross: true }, { z: -900, r: 82, cross: false }, { z: -1800, r: 82, cross: false }] as const;
/** Half size of the square around a plaza in which the deck flares out. */
export const PLAZA_BOX = 190;

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** Distance to the edge of the deck near a plaza, negative on it. */
export function plazaEdge(dx: number, dz: number, r: number, cross: boolean): number {
  let d = smin(Math.abs(dx) - DECK_HALF, Math.hypot(dx, dz) - r, 70);
  if (cross) d = smin(d, Math.abs(dz) - DECK_HALF, 70);
  return d;
}

/** The lower city, where you start: everything there is placed relative to this point. */
export const LOW = { x: -620, z: 640, y: 26 };

/** Pads on which a craft fills up with helium. */
export const STATIONS = [
  { x: LOW.x + 74, y: 47, z: LOW.z - 74 },
  { x: 128, y: 96, z: -330 },
  { x: -760, y: 120, z: -760 },
  { x: 900, y: 104, z: -240 },
  { x: 170, y: 100, z: 700 },
  { x: 420, y: 150, z: -1500 },
] as const;
/** Clouds of the same gas, adrift above the city. */
export const CLOUDS = [
  { x: -120, y: 560, z: -260 }, { x: 640, y: 640, z: -900 }, { x: -820, y: 600, z: -1300 },
  { x: 180, y: 740, z: -1900 }, { x: -900, y: 690, z: 200 }, { x: 980, y: 580, z: 420 },
] as const;

/** How far you can fly. */
export const REALM = { x: 0, z: -650, r: 2500, top: 900 };
