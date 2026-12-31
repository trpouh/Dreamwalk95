import { fbm, lerp, smoothstep } from '../../core/noise';
import { Ground } from '../shared/ground';

/** Two Moons, in metres. The terrace runs along -z with the palace on its left and the plain on its right. */

export const TERRACE = { x0: -60, x1: 6, z0: -300, z1: 64 };
export const FRONT = -16, FLOOR = 3;
/** Archways of the golden hall: middle, half width, height of the crown. */
export const ARCHES = [{ z: 3, a: 4.4, top: 20 }, { z: -14, a: 4.4, top: 20 }] as const;
export const HALL = { x0: -58, x1: FRONT - 5, z0: -29.5, z1: 22, top: 44 };
export const SOURCE = { x: -38, y: FLOOR, z: -4 };
export const GATE = { z0: -58, z1: -50 };
export const DRUM = { x: 118, z: -262, r: 36, h: 31, y: 0.5 };
const DOOR_A = Math.atan2(82 - DRUM.x, -222 - DRUM.z);
export const DRUM_DOOR = { a: DOOR_A, half: 0.1 };

/** Lamps on the way across, in the order you reach them. */
export const LAMPS = [
  { x: 17, z: -57 }, { x: 45, z: -80 }, { x: 41, z: -122 }, { x: 74, z: -150 }, { x: 62, z: -191 }, { x: 84, z: -224 },
] as const;

/** Beehive rocks: x, z, radius, height. */
export const ROCKS: readonly (readonly [number, number, number, number])[] = [
  [34, -395, 38, 62], [78, -430, 44, 70], [-2, -350, 22, 30], [150, -390, 60, 78], [225, -370, 58, 84], [262, -235, 50, 88], [318, -290, 44, 70], [205, -205, 24, 40],
  [92, -108, 6, 10], [100, -115, 8, 14], [108, -108, 5, 7], [118, -118, 7, 9], [150, -92, 9, 9], [168, -84, 12, 13], [182, -96, 7, 7], [128, -160, 7, 6],
  [24, -160, 5, 7], [20, -238, 9, 15], [30, -250, 6, 9], [168, -290, 12, 15], [70, -300, 14, 20], [58, -286, 8, 11], [230, -130, 20, 30], [250, -60, 26, 38], [190, -20, 16, 20], [300, -150, 34, 56],
  [120, 40, 22, 26], [200, 70, 40, 56], [90, 90, 14, 16], [310, 20, 48, 74], [60, 30, 5, 5], [70, 24, 3.5, 4],
];

function raw(x: number, z: number): number {
  const off = smoothstep(14, 90, x);
  let h = -1.15 + (fbm(x / 95 + 7, z / 95 + 7, 3, 41) - 0.42) * 15 * off + (fbm(x / 26 + 3, z / 26 + 3, 2, 42) - 0.5) * 1.6 * off;
  // the trodden way between the lamps is nearly flat
  let d = 1e9;
  const way = [{ x: 7, z: -54 }, ...LAMPS, { x: DRUM.x, z: DRUM.z }];
  for (let i = 0; i + 1 < way.length; i++) {
    const a = way[i], b = way[i + 1], ex = b.x - a.x, ez = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez)));
    d = Math.min(d, Math.hypot(x - a.x - ex * t, z - a.z - ez * t));
  }
  h = lerp(h, -1.15 + 1.65 * smoothstep(-60, -215, z), 1 - smoothstep(5, 34, d));
  h = lerp(DRUM.y, h, smoothstep(DRUM.r + 2, DRUM.r + 22, Math.hypot(x - DRUM.x, z - DRUM.z)));
  // the far rim of the valley
  h += 46 * smoothstep(330, 520, Math.hypot(x - 60, z + 130)) * (0.6 + 0.8 * fbm(x / 120, z / 120, 3, 43));
  return x < 6.5 && z < TERRACE.z1 && z > TERRACE.z0 ? -1.2 : h;
}
export const GROUND = new Ground(281, 4, raw);

export const START = { x: -0.5, z: 21 };
