import { fbm, lerp, smoothstep } from '../../core/noise';
import { Ground } from '../shared/ground';

/** Where everything is in Amber Hills. Metres; the ride starts at the origin and looks along -z. */

export const TOWER = { x: 66, z: -205, r: 52, rTop: 45, top: 320 };
/** Direction from the tower to its door: towards the start. */
export const DOOR = { x: -0.31, z: 0.951 };
/** The layer of cloud that hides the top. */
export const CLOUD = { lo: 218, hi: 262 };

/** Each stone answers with a phrase of its own (MIDI notes). */
export const STONES = [
  { x: -185, z: 45, notes: [74, 77, 76] },
  { x: 150, z: 225, notes: [81, 79, 77, 76] },
  { x: 372, z: -90, notes: [72, 76, 79] },
  { x: 215, z: -455, notes: [69, 74, 76, 77] },
  { x: -330, z: -300, notes: [77, 81, 84] },
] as const;

export const CELL = 5, N = 341, HALF = ((N - 1) * CELL) / 2;

function raw(x: number, z: number): number {
  const a = Math.atan2(x, z), r = Math.hypot(x, z) + (fbm(Math.sin(a) * 1.7 + 5, Math.cos(a) * 1.7 + 5, 3, 21) - 0.5) * 260;
  const inland = smoothstep(735, 560, r);
  let h = 24 + (fbm(x / 230 + 40, z / 230 + 40, 4, 5) - 0.5) * 92 + (fbm(x / 60 + 9, z / 60 + 9, 2, 6) - 0.5) * 6;
  // the long hill on the left, falling away to the right
  h += 30 * Math.exp(-(((x + 175) / 95) ** 2) - ((z + 215) / 120) ** 2);
  const near = 1 - smoothstep(40, 150, Math.hypot(x, z + 25));
  h = lerp(h, 24 - x * 0.13 + z * 0.035, near);
  const base = 1 - smoothstep(62, 135, Math.hypot(x - TOWER.x, z - TOWER.z));
  h = lerp(h, 17 - (x - TOWER.x) * 0.1, base);
  for (const s of STONES) h = lerp(h, Math.max(h, 9), 1 - smoothstep(12, 60, Math.hypot(x - s.x, z - s.z)));
  return lerp(-16, h, inland);
}

export const GROUND = new Ground(N, CELL, raw);
export const ground = (x: number, z: number) => GROUND.at(x, z);

export const doorAt = (out: number) => ({ x: TOWER.x + DOOR.x * (TOWER.r + out), z: TOWER.z + DOOR.z * (TOWER.r + out) });
