/**
 * The steel of one bay, 31 m long and 36 m high, as sticks. Blender makes the
 * model out of it, and the game draws the same sticks flat on cards for far away
 * (steel.ts). No imports: Node reads it too.
 */
export type Stick = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number];
const H = 9.0625, LEVELS = 4, HALF = 15.5;
/** Nothing may cross the gallery. */
const FREE = [5.5, 17.9, 8.5, 21.2] as const;

/** `steel` carries; `wire` is the thin stuff: cages and screens. `screen` exists only as a picture. */
export function bay(): { steel: Stick[]; wire: Stick[]; screen: Stick[] } {
  let seed = 7;
  const dice = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const steel: Stick[] = [], wire: Stick[] = [], screen: Stick[] = [];
  const crosses = (s: Stick) => { for (let i = 0; i <= 24; i++) { const t = i / 24, x = s[0] + (s[3] - s[0]) * t, y = s[1] + (s[4] - s[1]) * t; if (x > FREE[0] && x < FREE[2] && y > FREE[1] && y < FREE[3]) return true; } return false; };
  const add = (list: Stick[], ...s: [number, number, number, number, number, number, number]) => { if (!crosses(s) && !(s[6] < 0.09 && dice() < 0.05)) list.push(s); };
  for (const x of [2, 12.5, 23]) for (const z of [-5, 5]) add(steel, x, 0, z, x, H * LEVELS, z, x === 12.5 ? 0.2 : 0.27);
  for (const x of [2, 23]) for (const z of [-11.4, -10.4, 10.4, 11.4]) add(steel, x, 0, z, x, H * LEVELS, z, 0.09);
  for (let l = 0; l < LEVELS; l++) {
    const y = l * H, up = y + H, half = y + H / 2;
    for (const x of [2, 23]) {
      // the tower's own bracing, and the long trusses that tie it to the next
      add(steel, x, y, -5, x, up, 5, 0.11); add(steel, x, y, 5, x, up, -5, 0.11); add(steel, x, half, -5, x, half, 5, 0.07);
      add(steel, x, y, -HALF, x, y, HALF, 0.13); add(steel, x, y + 1.5, -HALF, x, y + 1.5, HALF, 0.1); add(steel, x, half + 0.6, -HALF, x, half + 0.6, HALF, 0.06);
      for (let i = 0; i < 20; i++) { const z = -HALF + i * 1.55; add(steel, x, y + (i % 2 ? 1.5 : 0), z, x, y + (i % 2 ? 0 : 1.5), z + 1.55, 0.05); }
      for (const s of [-1, 1]) {
        add(steel, x, y + 1.5, s * 5, x, up, s * 10.4, 0.08); add(steel, x, up, s * 5, x, y + 1.5, s * 10.4, 0.08); add(steel, x, y + 1.5, s * 11.4, x, up, s * HALF, 0.07); add(steel, x, up, s * 11.4, x, y + 1.5, s * HALF, 0.07);
        for (let i = 0; i < 8; i++) { const a = y + i * (H / 8); add(steel, x, a, s * (i % 2 ? 10.4 : 11.4), x, a + H / 8, s * (i % 2 ? 11.4 : 10.4), 0.045); }
      }
    }
    for (const z of [-5, 5]) {
      add(steel, 2, y, z, 23, y, z, 0.13);
      for (const [a, b] of [[2, 12.5], [12.5, 23]]) { add(steel, a, y, z, b, up, z, 0.1); add(steel, b, y, z, a, up, z, 0.1); add(steel, a, half, z, b, half, z, 0.06); }
    }
    for (const z of [-10.9, 10.9]) { add(steel, 2, y, z, 23, y, z, 0.07); add(steel, 2, y, z, 12.5, up, z, 0.06); add(steel, 12.5, up, z, 23, y, z, 0.06); }
    add(steel, 12.5, y, -HALF, 12.5, y, HALF, 0.09);
    // the cages, two rows to a level, on arms that reach out of the wall
    for (const [j, c] of [2.7, 6.9].entries()) for (let i = 0; i < 4; i++) {
      const z = -HALF + 3.9 + i * 7.75, yy = y + c, x = -1.1, ring = (t: number, r: number, k: number): [number, number, number] => { const a = (k * Math.PI) / 3 + j * 0.5; return [x + Math.cos(a) * r, yy + Math.sin(a) * r, z + t]; };
      add(steel, 2, yy, z, x, yy, z, 0.07); add(steel, 2, yy + 1.5, z, x, yy, z, 0.04);
      if (dice() < 0.06) continue;
      const shape: [number, number][] = [[-3.5, 0.08], [-2.3, 0.75], [0, 0.85], [2.3, 0.75], [3.5, 0.08]];
      for (let k = 0; k < 6; k++) for (let s = 0; s < 4; s++) { const p = ring(shape[s][0], shape[s][1], k), q = ring(shape[s + 1][0], shape[s + 1][1], k); add(wire, ...p, ...q, 0.032); if (s < 3) add(wire, ...q, ...ring(shape[s + 1][0], shape[s + 1][1], k + 1), 0.028); }
    }
  }
  // what hangs loose
  for (let i = 0; i < 26; i++) { const x = dice() < 0.5 ? 2 : 0.5, z = -14 + dice() * 28, y = 4 + dice() * 30, l = 2 + dice() * 6; add(wire, x, y, z, x - 0.3 + dice() * 0.6, y - l, z + (dice() - 0.5) * 1.6, 0.03); }
  for (let z = -HALF + 0.3; z < HALF; z += 0.62) add(screen, 12.5, 0, z, 12.5, H * LEVELS, z, 0.03);
  for (let y = 0.6; y < H * LEVELS; y += 1.13) add(screen, 12.5, y, -HALF, 12.5, y, HALF, 0.03);
  return { steel, wire, screen };
}
