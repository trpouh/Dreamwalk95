import * as THREE from 'three';
import { clamp } from '../../core/noise';

/**
 * Ground plan of the antenna field. Every dish has the same shape, described
 * here in its own frame: y up, door on the -x side. The dishes in the far row
 * are turned by 180° (`flip` -1), so their doors face the open plain.
 */

export interface Dish { x: number; z: number; flip: 1 | -1 }

export const DISHES: readonly Dish[] = [
  { x: 0, z: 0, flip: 1 },
  ...Array.from({ length: 7 }, (_, i): Dish => ({ x: -165, z: -70 - i * 135, flip: -1 })),
];

/* ---------------- pedestal ---------------- */

/** Half-width of the pedestal at the ground, and how much it narrows per metre. */
const BASE = 14, LEAN = 5 / 16.5;
export const WALL = 0.7;
export const PEDESTAL_H = 16.5;
/** Half-width of the pedestal's outer face at height `y`. */
export const halfWidth = (y: number) => BASE - LEAN * y;
export const DOOR = { half: 1.1, h: 2.6 };

/* ---------------- bowl ---------------- */

/** The hub is flat out to HUB_R; the bowl curves up to R, then a flat rim walkway. */
export const HUB_Y = 17, HUB_R = 10, R = 52, RIM = R + 1.8;
const DEPTH = 22, TILT = 4.5;

/** Height of the bowl's walkable surface; it leans down towards the door side. */
export function bowl(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const t = clamp((r - HUB_R) / (R - HUB_R), 0, 1);
  return HUB_Y + DEPTH * t * t + (TILT * t * x) / (r || 1);
}

/* ---------------- stairs ---------------- */

/** The stairs run in a square ring between these two half-widths. */
export const IN = 5.6, OUT = 7.4;
export const MID_Y = 8.5;
/** The machine room is entered from the extended landing here. */
export const GATE_Z = -3.6;
/** Opening in the hub for the last flight (x from -OUT to -IN). */
export const HATCH = { z0: -1.4, z1: IN };

/** A flight along one axis: height goes y0 -> y1 as the coordinate goes a -> b. */
export interface Flight { axis: 'x' | 'z'; a: number; b: number; lo: number; hi: number; y0: number; y1: number }
export const FLIGHTS: readonly Flight[] = [
  { axis: 'x', a: -IN, b: IN, lo: IN, hi: OUT, y0: 0, y1: 4.25 },
  { axis: 'z', a: IN, b: GATE_Z, lo: IN, hi: OUT, y0: 4.25, y1: MID_Y },
  { axis: 'x', a: IN, b: -IN, lo: -OUT, hi: -IN, y0: MID_Y, y1: 12.75 },
  { axis: 'z', a: -IN, b: IN, lo: -OUT, hi: -IN, y0: 12.75, y1: HUB_Y },
];
/** Flat landings: x0, z0, x1, z1, y. The third is the machine room floor. */
export const LANDINGS: readonly (readonly [number, number, number, number, number])[] = [
  [IN, IN, OUT, OUT, 4.25],
  [IN, -OUT, OUT, GATE_Z, MID_Y],
  [-IN, -IN, IN, IN, MID_Y],
  [-OUT, -OUT, -IN, -IN, 12.75],
];

/** Handrail between two points (y = floor height at each end). */
export type Rail = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
export const RAILS: readonly Rail[] = [
  ...FLIGHTS.flatMap((f): Rail[] => [f.lo, f.hi].map((s): Rail =>
    f.axis === 'x' ? [f.a, f.y0, s, f.b, f.y1, s] : [s, f.y0, f.a, s, f.y1, f.b])),
  [OUT, 4.25, IN, OUT, 4.25, OUT], [IN, 4.25, OUT, OUT, 4.25, OUT],
  [OUT, MID_Y, GATE_Z, OUT, MID_Y, -OUT], [IN, MID_Y, -OUT, OUT, MID_Y, -OUT],
  [-OUT, 12.75, -OUT, -OUT, 12.75, -IN], [-OUT, 12.75, -OUT, -IN, 12.75, -OUT],
  // machine room edges, open at the gate
  [-IN, MID_Y, -IN, IN, MID_Y, -IN], [-IN, MID_Y, IN, IN, MID_Y, IN],
  [-IN, MID_Y, -IN, -IN, MID_Y, IN], [IN, MID_Y, GATE_Z, IN, MID_Y, IN],
  // around the hatch, up in the bowl
  [-OUT, HUB_Y, HATCH.z0, -IN, HUB_Y, HATCH.z0],
  [-OUT, HUB_Y, HATCH.z0, -OUT, HUB_Y, HATCH.z1], [-IN, HUB_Y, HATCH.z0, -IN, HUB_Y, HATCH.z1],
];

/** Feet of the four legs that carry the receiver, and the receiver itself. */
export const LEG_R = 31, FOCUS_Y = HUB_Y + 25;
export const LEGS: readonly (readonly [number, number])[] = [0, 1, 2, 3].map((i) => {
  const a = Math.PI / 4 + (i * Math.PI) / 2;
  return [Math.cos(a) * LEG_R, Math.sin(a) * LEG_R] as const;
});

/* ---------------- hut and truck, by the first dish ---------------- */

export const HUT = { x0: -23.4, x1: -17, z0: 15.8, z1: 20.4, y: 0.16, h: 3 };
export const TRUCK_START = { x: -29.5, z: 12, yaw: Math.PI / 2 };
export const START = new THREE.Vector3(-28, -50, 42);

/* ---------------- sun ---------------- */

/** Direction towards the sun, in world space. */
export const SUN = new THREE.Vector3(-0.76, 0.5, 0.42).normalize();

/** Is the sun visible from a point in a dish's own frame? (bowl and pedestal block it) */
export function sunlit(x: number, y: number, z: number, flip: number, step = 1.4): boolean {
  const sx = SUN.x * flip, sy = SUN.y, sz = SUN.z * flip;
  let side = 0;
  for (let i = 0; i < 126 / step; i++) {
    const r2 = x * x + z * z;
    if (r2 < RIM * RIM) {
      const s = y > bowl(x, z) - 0.25 ? 1 : -1;
      if (side && s !== side) return false;
      side = s;
    } else side = 0;
    if (y > 0 && y < PEDESTAL_H && Math.max(Math.abs(x), Math.abs(z)) < halfWidth(y) - 0.15) return false;
    if (y > HUB_Y + DEPTH + TILT) return true;
    x += sx * step; y += sy * step; z += sz * step;
  }
  return true;
}

/** Nearest dish to a point on the plain. */
export function nearestDish(x: number, z: number): number {
  let best = 0, bestD = Infinity;
  DISHES.forEach((d, i) => {
    const q = (d.x - x) ** 2 + (d.z - z) ** 2;
    if (q < bestD) { bestD = q; best = i; }
  });
  return best;
}
