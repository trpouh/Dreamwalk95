import { fbm, smoothstep } from '../../core/noise';

/**
 * The plan of Aero Gardens. Everything is laid out in rings around a round
 * lake: water, white rim, paved promenade, lawn, tree line, then the city to
 * the north and rolling hills to the south. Water is y = 0.
 */

export const POOL = { x: 34, z: -34, r: 32 } as const;
/** Outer edge of the white rim around the water. */
export const RIM = 33.2;
/** Height of the promenade and the lawn. */
export const DECK = 0.5;
export const POOL_FLOOR = -3.6;
/** How far from the lake's centre the player can walk. */
export const BOUNDS = 56;

/** Unit vector toward the sun: ahead of the starting view, high up. */
export const SUN = [0.035, 0.52, -0.853] as const;

/** The promenade: PAVED wide, bulging into a plaza around the angle PLAZA. */
const PAVED = 41, PLAZA = -2.897, BULGE = 15, SPREAD = 0.34;
/** Curved steps into the water, centred on this angle. */
export const STEPS = { angle: -Math.PI + 0.02, half: 0.3, count: 12, depth: 0.62, rise: 0.2 } as const;

export const angleTo = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Radius at which paving gives way to lawn. */
export function pavedEdge(a: number): number {
  return PAVED + BULGE * Math.exp(-((angleTo(a, PLAZA) / SPREAD) ** 2));
}

/** The same edge for shaders, plus the lake centre. */
export const LAYOUT_GLSL = /* glsl */ `
  const vec2 POOL = vec2(${POOL.x.toFixed(1)}, ${POOL.z.toFixed(1)});
  float pavedEdge(float a) {
    float d = a - (${PLAZA.toFixed(4)});
    d = atan(sin(d), cos(d)) / ${SPREAD.toFixed(3)};
    return ${PAVED.toFixed(1)} + ${BULGE.toFixed(1)} * exp(-d * d);
  }
`;

/** Lawn, flat where you can walk; green hills far off to the south and east. */
export function lawnHeight(r: number, a: number): number {
  const south = smoothstep(-0.25, 0.45, Math.sin(a));
  if (r < 68 || south === 0) return DECK;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  return DECK + smoothstep(68, 175, r) * south * (6 + 46 * fbm(x / 95 + 40, z / 95 + 40, 3, 21) ** 1.5);
}

/** Walkable height at a world position. */
export function groundAt(x: number, z: number): number {
  const dx = x - POOL.x, dz = z - POOL.z;
  const r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
  if (r >= POOL.r) return r < RIM ? DECK + 0.1 : lawnHeight(r, a);
  const k = Math.floor((POOL.r - r) / STEPS.depth);
  if (k < STEPS.count && Math.abs(angleTo(a, STEPS.angle)) < STEPS.half) return DECK - (k + 1) * STEPS.rise;
  return POOL_FLOOR;
}

/** World position from lake-centred polar coordinates. */
export const polar = (r: number, a: number): [number, number] => [POOL.x + Math.cos(a) * r, POOL.z + Math.sin(a) * r];
