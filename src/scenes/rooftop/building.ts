import * as THREE from 'three';
import type { BoxWorld } from '../../core/boxWorld';
import { Builder, addLamp, beam, type Lamp, type RGB, type Shade } from '../shared/build';
import { Doors } from './doors';
import { furnish, type RoomKind } from './furniture';
import { CX0, CX1, DOOR_H, DOOR_W, EXIT_X, FH, FLOORS, HUT, SLAB, STAIR_DOOR_Z, X0, X1, Z0, Z1, floorY, indoors, type Room } from './layout';
import { buildMaterials } from './materials';

/**
 * The building: roof with hut, water tower and outside stair; a stairwell
 * down; three storeys of a corridor with six rooms each.
 */

interface Opening { at: number; w: number; y0: number; y1: number }
const PALE: RGB = [0.95, 0.88, 0.72], COLD: RGB = [0.6, 0.78, 0.76], DAY: RGB = [0.62, 0.55, 0.68];

/** What is in each room, per storey: west ×3, north-east, south-east, east. */
const PLAN: RoomKind[][] = [
  ['bedroom', 'living', 'office', 'bedroom', 'living', 'empty'],
  ['ward', 'bath', 'ward', 'class', 'ward', 'closet'],
  ['storage', 'office', 'class', 'boiler', 'storage', 'empty'],
];

export function buildBuilding(world: BoxWorld): { group: THREE.Group; doors: Doors } {
  const m = buildMaterials();
  const b = new Builder(world, 0.7);
  /** Lamps only light their own room, so walls block light. */
  const rooms: { r: Room; h: number; lamps: Lamp[]; ambient: number }[] = [];
  const outside: Lamp[] = [];
  const pendingDoors: [number, number, number, boolean, number][] = [];

  /** A wall running along x or z between `a` and `c`, `t0..t1` thick, with openings. */
  const wall = (mat: THREE.Material, alongX: boolean, t0: number, t1: number, a: number, c: number, y0: number, y1: number, openings: Opening[] = []) => {
    const put = (p: number, q: number, l: number, h: number) => {
      if (q - p < 0.01 || h - l < 0.01) return;
      if (alongX) b.box(mat, p, l, t0, q, h, t1);
      else b.box(mat, t0, l, p, t1, h, q);
    };
    let from = a;
    for (const o of [...openings].sort((p, q) => p.at - q.at)) {
      put(from, o.at - o.w / 2, y0, y1);
      put(o.at - o.w / 2, o.at + o.w / 2, y0, o.y0);
      put(o.at - o.w / 2, o.at + o.w / 2, o.y1, y1);
      from = o.at + o.w / 2;
    }
    put(from, c, y0, y1);
  };
  const doorway = (at: number, y: number): Opening => ({ at, w: DOOR_W, y0: y, y1: y + DOOR_H });
  const door = (x: number, y: number, z: number, alongX: boolean, tint: number) => {
    pendingDoors.push([x, y, z, alongX, tint]);
    // frame
    const f = 0.08, d = 0.17, hw = DOOR_W / 2;
    for (const s of [-1, 1]) {
      const c = s * (hw + f / 2);
      if (alongX) b.box(m.wood, x + c - f / 2, y, z - d, x + c + f / 2, y + DOOR_H + f, z + d, { solid: false, tint: 0x9a8c84 });
      else b.box(m.wood, x - d, y, z + c - f / 2, x + d, y + DOOR_H + f, z + c + f / 2, { solid: false, tint: 0x9a8c84 });
    }
    if (alongX) b.box(m.wood, x - hw, y + DOOR_H, z - d, x + hw, y + DOOR_H + f, z + d, { solid: false, tint: 0x9a8c84 });
    else b.box(m.wood, x - d, y + DOOR_H, z - hw, x + d, y + DOOR_H + f, z + hw, { solid: false, tint: 0x9a8c84 });
  };

  /* ================= roof ================= */

  /** A floor slab with the stairwell left open. */
  const slab = (y: number, mat: THREE.Material, hole = true) => {
    const y0 = y - SLAB;
    if (!hole) { b.box(mat, X0, y0, Z0, X1, y, Z1); return; }
    b.box(mat, X0, y0, Z0, 0, y, Z1);
    b.box(mat, 6, y0, Z0, X1, y, Z1);
    b.box(mat, 0, y0, Z0, 6, y, -6);
    b.box(mat, 0, y0, 0, 6, y, Z1);
  };
  slab(0, m.roof);
  for (const [x0, z0, x1, z1] of [[X0, Z0, X1, Z0 + 0.4], [X0, Z1 - 0.4, X1, Z1], [X0, Z0, X0 + 0.4, Z1], [X1 - 0.4, Z0, X1, Z1]]) {
    b.box(m.concrete, x0, -0.2, z0, x1, 0.95, z1);
    b.box(m.concrete, x0 - 0.06, 0.95, z0 - 0.06, x1 + 0.06, 1.07, z1 + 0.06, { tint: 0xd8d0d0 });
  }
  // the parapet is too high to step over, and an invisible wall stops any climbing
  for (const [x0, z0, x1, z1] of [[X0 - 1, Z0 - 1, X1 + 1, Z0 + 0.2], [X0 - 1, Z1 - 0.2, X1 + 1, Z1 + 1], [X0 - 1, Z0, X0 + 0.2, Z1], [X1 - 0.2, Z0, X1 + 1, Z1]]) world.add(x0, 0.9, z0, x1, 9, z1);

  // hut
  const hutDoor = doorway(STAIR_DOOR_Z, 0);
  wall(m.concrete, false, 0, 0.25, -6, 0, 0, 3.3, [hutDoor]);
  wall(m.concrete, false, 5.75, 6, -6, 0, 0, 3.3);
  wall(m.concrete, true, -6, -5.75, 0.25, 5.75, 0, 3.3);
  wall(m.concrete, true, -0.25, 0, 0.25, 5.75, 0, 3.3);
  door(0.12, 0, STAIR_DOOR_Z, false, 0x9aa0b4);
  b.box(m.concrete, -0.18, 3.25, -6.18, 6.18, HUT, 0.18);
  for (const [x0, z0, x1, z1] of [[-0.18, -6.18, 6.18, -5.95], [-0.18, -6.18, 0.05, 0.18], [5.95, -6.18, 6.18, 0.18], [-0.18, -0.05, 5, 0.18]]) b.box(m.concrete, x0, HUT, z0, x1, HUT + 0.22, z1, { tint: 0xe0d8d8, solid: false });
  b.box(m.concrete, -0.42, 2.3, -4.95, 0, 2.42, -3.45, { solid: false });
  // vent box and a pipe on the door side
  b.box(m.metal, -0.5, 2.15, -1.75, 0, 2.8, -0.75);
  b.box(m.metal, -0.62, 2.8, -1.85, 0, 2.87, -0.65, { solid: false });
  b.box(m.rust, -0.14, 0, -2.6, -0.02, 3.25, -2.48, { solid: false });
  b.box(m.rust, -0.14, 1.5, -2.5, -0.02, 1.62, -0.1, { solid: false });

  // outside stair up the south face, with a landing at the top
  const N = 12, SX = 0.7, RUN = 0.36, RISE = HUT / N, SZ0 = 0.24, SZ1 = 1.44;
  for (let i = 0; i < N; i++) {
    const y = (i + 1) * RISE, x = SX + i * RUN;
    b.box(m.rust, x, y - 0.06, SZ0, x + RUN + 0.03, y, SZ1);
    world.add(x, y, SZ1 - 0.04, x + RUN, y + 1, SZ1 + 0.06);
  }
  const ex = SX + N * RUN;
  b.box(m.rust, ex, HUT - 0.1, 0.16, ex + 1.3, HUT, SZ1);
  world.add(ex, HUT, SZ1 - 0.04, ex + 1.3, HUT + 1, SZ1 + 0.06);
  world.add(ex + 1.25, HUT, 0.16, ex + 1.35, HUT + 1, SZ1);
  for (const z of [SZ0 - 0.03, SZ1]) b.add(m.rust, beam(SX - 0.1, 0.02, z, ex, HUT - 0.12, z, 0.09, 0.3));
  for (const h of [0.55, 1]) {
    b.add(m.rust, beam(SX, RISE + h, SZ1, ex, HUT + h, SZ1, 0.07));
    b.add(m.rust, beam(ex, HUT + h, SZ1, ex + 1.3, HUT + h, SZ1, 0.07));
    b.add(m.rust, beam(ex + 1.3, HUT + h, SZ1, ex + 1.3, HUT + h, 0.2, 0.07));
  }
  for (const i of [0, 4, 8, N]) b.box(m.rust, SX + i * RUN - 0.04, (i + (i < N ? 1 : 0)) * RISE, SZ1 - 0.04, SX + i * RUN + 0.04, (i + (i < N ? 1 : 0)) * RISE + 1.02, SZ1 + 0.04, { solid: false });
  for (const x of [ex + 0.05, ex + 1.25]) for (const z of [0.3, SZ1 - 0.08]) b.box(m.rust, x - 0.05, 0, z - 0.05, x + 0.05, HUT - 0.1, z + 0.05);

  // water tower
  const tx = 3.1, tz = -3.3;
  for (const x of [-1.35, 1.35]) for (const z of [-1.35, 1.35]) b.box(m.rust, tx + x - 0.09, HUT, tz + z - 0.09, tx + x + 0.09, HUT + 1.5, tz + z + 0.09);
  for (const s of [-1, 1]) {
    b.add(m.rust, beam(tx - 1.35, HUT + 0.1, tz + s * 1.35, tx + 1.35, HUT + 1.4, tz + s * 1.35, 0.06));
    b.add(m.rust, beam(tx + s * 1.35, HUT + 0.1, tz - 1.35, tx + s * 1.35, HUT + 1.4, tz + 1.35, 0.06));
  }
  b.box(m.rust, tx - 1.9, HUT + 1.5, tz - 1.9, tx + 1.9, HUT + 1.66, tz + 1.9);
  b.add(m.tank, new THREE.CylinderGeometry(1.62, 1.75, 4.3, 18, 6).translate(tx, HUT + 3.81, tz));
  b.add(m.tank, new THREE.CylinderGeometry(0.9, 1.72, 0.7, 18, 1).translate(tx, HUT + 6.3, tz), { tint: 0xc8c0c0 });

  // clutter: AC units, duct, skylight, aerial
  const ac = (x: number, z: number) => {
    b.box(m.metal, x, 0.12, z, x + 1.3, 1.1, z + 0.9);
    b.box(m.concrete, x - 0.1, 0, z - 0.1, x + 1.4, 0.12, z + 1, { solid: false });
    b.add(m.plain, new THREE.CylinderGeometry(0.34, 0.34, 0.04, 10).translate(x + 0.65, 1.12, z + 0.45), { tint: 0x2a2628 });
  };
  ac(9.2, -9.4); ac(9.2, -7.8); ac(-12.6, -10.6);
  b.box(m.metal, 8.2, 0.15, 3.6, 13.6, 0.75, 4.3);
  b.box(m.concrete, 7.2, 0, 1, 7.9, 0.55, 7.6);
  b.box(m.concrete, -11.6, 0, -4.6, -8.6, 0.45, -1.6);
  b.box(m.plain, -11.4, 0.45, -4.4, -8.8, 0.55, -1.8, { tint: 0x4c5058 });
  for (let i = 0; i < 5; i++) b.box(m.rust, -11.4 + i * 0.63, 0.5, -4.4, -11.34 + i * 0.63, 0.6, -1.8, { solid: false });
  b.box(m.rust, 12.2, 0, -2.06, 12.3, 5.2, -1.96);
  for (const [y, l] of [[4.9, 0.9], [4.4, 0.7], [3.9, 0.5]]) b.box(m.rust, 12.22, y, -2.01 - l, 12.28, y + 0.05, -2.01 + l, { solid: false });

  // neighbouring blocks, barely there in the fog
  for (const [x, z, w, d, h] of [[-44, -26, 14, 12, 1.5], [-32, -58, 16, 12, 6], [10, -62, 20, 12, 3], [46, -40, 14, 16, 8], [52, 4, 12, 18, 2], [30, 48, 18, 12, 5], [-14, 52, 20, 12, 2], [-54, 14, 14, 18, 7]]) {
    b.box(m.concrete, x - w / 2, -40, z - d / 2, x + w / 2, h, z + d / 2, { solid: false, tint: 0x9a90a0 });
  }

  /* ================= stairwell ================= */

  const steps = 7, run = 0.37, sx = 1.9, half = FH / 2, rise = half / steps, mx = sx + steps * run;
  b.box(m.concrete, 0.25, -SLAB, -5.75, sx, 0, -0.25, { tint: 0xd0c8c8 });
  b.box(m.concrete, sx - 0.06, 0, -2.9, sx + 0.04, 1, -0.25);
  b.box(m.concrete, sx, -FLOORS * FH, -3.1, mx, 1, -2.9);
  for (let l = 0; l < FLOORS; l++) {
    const y = -l * FH;
    for (let i = 0; i < steps; i++) {
      const a = y - (i + 1) * rise, c = y - half - (i + 1) * rise;
      b.box(m.concrete, sx + i * run, a - 0.34, -5.75, sx + (i + 1) * run, a, -3.1, { tint: i % 2 ? 0xe0dad8 : 0xc4bcbc });
      b.box(m.concrete, mx - (i + 1) * run, c - 0.34, -2.9, mx - i * run, c, -0.25, { tint: i % 2 ? 0xe0dad8 : 0xc4bcbc });
    }
    b.box(m.concrete, mx, y - half - SLAB, -5.75, 5.75, y - half, -0.25, { tint: 0xd0c8c8 });
    const f = y - FH;
    b.box(m.concrete, 0.25, f - SLAB, -5.75, l === FLOORS - 1 ? 5.75 : sx, f, -0.25, { tint: 0xd0c8c8 });
    wall(m.concrete, false, 0, 0.25, -6, 0, f, y, [doorway(STAIR_DOOR_Z, f)]);
    wall(m.concrete, false, 5.75, 6, -6, 0, f, y);
    wall(m.concrete, true, -6, -5.75, 0.25, 5.75, f, y);
    wall(m.concrete, true, -0.25, 0, 0.25, 5.75, f, y);
    door(0.12, f, STAIR_DOOR_Z, false, 0x8ca09a);
    // caged lamp over each half landing, storey marks beside the door
    b.box(m.plain, 5.64, y - half + 2.1, -3.2, 5.74, y - half + 2.3, -2.8, { solid: false, unlit: true, tint: 0xffe6b0 });
    for (let k = 0; k <= l; k++) b.box(m.plain, 0.26, f + 1.5, -3 + k * 0.22, 0.27, f + 2, -2.9 + k * 0.22, { solid: false, tint: 0x8a2a24 });
  }
  rooms.push({
    r: { x0: 0, x1: 6, z0: -6, z1: 0, y: -FLOORS * FH }, h: FLOORS * FH + 3.4, ambient: 0.34,
    lamps: [
      ...Array.from({ length: FLOORS }, (_, l): Lamp => ({ x: 5.1, y: -l * FH - half + 2.1, z: -3, color: PALE, range: 6.2 })),
      { x: 0.9, y: 2.6, z: -2, color: DAY, range: 5 },
      { x: 0.9, y: -FLOORS * FH + 2.4, z: -1.5, color: COLD, range: 4.5 },
    ],
  });

  /* ================= storeys ================= */

  const pane = (alongX: boolean, c: number, at: number, y: number, inward: number) => {
    const g = 0.03, p = c + inward * 0.06;
    const put = (a0: number, a1: number, y0: number, y1: number, mat: THREE.Material, tint: number, unlit: boolean, t = g) => (alongX
      ? b.box(mat, at + a0, y + y0, p - t, at + a1, y + y1, p + t, { unlit, tint })
      : b.box(mat, p - t, y + y0, at + a0, p + t, y + y1, at + a1, { unlit, tint }));
    put(-0.8, 0.8, 1, 2.4, m.plain, 0x8c8094, true);
    for (const a of [-0.8, -0.03, 0.74]) put(a, a + 0.06, 1, 2.4, m.wood, 0x8a8280, false, 0.06);
    for (const h of [1, 1.7, 2.34]) put(-0.8, 0.8, h, h + 0.06, m.wood, 0x8a8280, false, 0.06);
  };
  const window = (at: number, y: number): Opening => ({ at, w: 1.6, y0: y + 1, y1: y + 2.4 });

  for (let i = 0; i < FLOORS; i++) {
    const y = floorY(i), top = y + FH - SLAB;
    const walls = [m.paper, m.ward, m.concrete][i], ground = [m.boards, m.lino, m.concrete][i], tint = [0xc8a88c, 0xb4c8bc, 0xa8a4a8][i];
    slab(y, ground, i < FLOORS - 1);
    // ceiling skin under the slab above
    for (const [x0, z0, x1, z1] of [[X0, Z0, 0, Z1], [6, Z0, X1, Z1], [0, Z0, 6, -6], [0, 0, 6, Z1]]) b.box(m.concrete, x0, top - 0.02, z0, x1, top, z1, { solid: false, tint: 0xd8d0c4 });

    // outer walls with windows
    const west = [-8.7, -2.2, 4.5], east = [-9, -3, 4];
    wall(walls, false, X0, X0 + 0.2, Z0, Z1, y, top, west.map((z) => window(z, y)));
    wall(walls, false, X1 - 0.2, X1, Z0, Z1, y, top, east.map((z) => window(z, y)));
    const north = [-8, EXIT_X, 5], south = i === FLOORS - 1 ? [-8, 7] : [-8, EXIT_X, 7];
    wall(walls, true, Z0, Z0 + 0.2, X0 + 0.2, X1 - 0.2, y, top, north.map((x) => window(x, y)));
    const southOpen = south.map((x) => window(x, y));
    if (i === FLOORS - 1) southOpen.push(doorway(EXIT_X, y));
    wall(walls, true, Z1 - 0.2, Z1, X0 + 0.2, X1 - 0.2, y, top, southOpen);
    west.forEach((z) => pane(false, X0, z, y, 1));
    east.forEach((z) => pane(false, X1, z, y, -1));
    north.forEach((x) => pane(true, Z0, x, y, 1));
    south.forEach((x) => pane(true, Z1, x, y, -1));

    // corridor walls and room dividers
    const wd = [-8.5, -2, 4.5];
    wall(walls, false, CX0 - 0.2, CX0, Z0 + 0.2, Z1 - 0.2, y, top, wd.map((z) => doorway(z, y)));
    wd.forEach((z) => door(CX0 - 0.1, y, z, false, tint));
    wall(walls, false, CX1, CX1 + 0.2, Z0 + 0.2, -6, y, top, [doorway(-9, y)]);
    wall(walls, false, CX1, CX1 + 0.2, 0, Z1 - 0.2, y, top, [doorway(4, y)]);
    door(CX1 + 0.1, y, -9, false, tint);
    door(CX1 + 0.1, y, 4, false, tint);
    for (const z of [-5.6, 0.9]) wall(walls, true, z, z + 0.2, X0 + 0.2, CX0 - 0.2, y, top);
    // these two run alongside the stairwell and then divide the east rooms
    wall(walls, true, -6.2, -6, 0.2, X1 - 0.2, y, top, [doorway(10, y)]);
    wall(walls, true, 0, 0.2, 0.2, X1 - 0.2, y, top, [doorway(10, y)]);
    door(10, y, -6.1, true, tint);
    door(10, y, 0.1, true, tint);

    // rooms: geometry box, light, furniture
    const layout: { r: Room; low: boolean; vLow: boolean; win: [number, number][] }[] = [
      { r: { x0: X0 + 0.2, x1: CX0 - 0.2, z0: Z0 + 0.2, z1: -5.6, y }, low: true, vLow: false, win: [[X0 + 1, west[0]], [-8, Z0 + 1]] },
      { r: { x0: X0 + 0.2, x1: CX0 - 0.2, z0: -5.4, z1: 0.9, y }, low: true, vLow: true, win: [[X0 + 1, west[1]]] },
      { r: { x0: X0 + 0.2, x1: CX0 - 0.2, z0: 1.1, z1: Z1 - 0.2, y }, low: true, vLow: true, win: [[X0 + 1, west[2]], [-8, Z1 - 1]] },
      { r: { x0: 0.2, x1: X1 - 0.2, z0: Z0 + 0.2, z1: -6.2, y }, low: false, vLow: true, win: [[X1 - 1, east[0]], [5, Z0 + 1]] },
      { r: { x0: 0.2, x1: X1 - 0.2, z0: 0.2, z1: Z1 - 0.2, y }, low: false, vLow: false, win: [[X1 - 1, east[2]], [7, Z1 - 1]] },
      { r: { x0: 6, x1: X1 - 0.2, z0: -6, z1: 0, y }, low: false, vLow: true, win: [[X1 - 1, east[1]]] },
    ];
    layout.forEach(({ r, low, vLow, win }, k) => {
      const kind = PLAN[i][k];
      const lamps: Lamp[] = win.map(([x, z]) => ({ x, y: y + 1.9, z, color: DAY, range: 6.5 }));
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
      const lit = (i * 5 + k * 3) % 4 !== 0 && kind !== 'boiler';
      b.box(m.metal, cx - 0.6, top - 0.1, cz - 0.1, cx + 0.6, top - 0.02, cz + 0.1, lit ? { solid: false, unlit: true, tint: i === 1 ? 0xcfe8e0 : 0xffe8c0 } : { solid: false });
      if (lit) lamps.push({ x: cx, y: top - 0.5, z: cz, color: i === 1 ? COLD : PALE, range: 8 });
      // the small east room has a door in both v walls, so it only gets small things
      furnish(b, m, kind, r, low, vLow, lamps);
      rooms.push({ r, h: FH - SLAB, lamps, ambient: lit ? 0.36 : 0.3 });
    });

    // corridor
    const cl: Lamp[] = [{ x: EXIT_X, y: y + 1.9, z: Z0 + 1, color: DAY, range: 6 }];
    if (i < FLOORS - 1) cl.push({ x: EXIT_X, y: y + 1.9, z: Z1 - 1, color: DAY, range: 6 });
    for (const z of [-7, -0.5, 5.5]) {
      const on = (z !== -0.5) === (i !== 1);
      b.box(m.metal, EXIT_X - 0.1, top - 0.1, z - 0.5, EXIT_X + 0.1, top - 0.02, z + 0.5, on ? { solid: false, unlit: true, tint: 0xf8ecd0 } : { solid: false });
      if (on) cl.push({ x: EXIT_X, y: top - 0.4, z, color: i === 1 ? COLD : PALE, range: 6.5 });
    }
    rooms.push({ r: { x0: CX0, x1: CX1, z0: Z0 + 0.2, z1: Z1 - 0.2, y }, h: FH - SLAB, lamps: cl, ambient: 0.34 });
  }

  // street door at the bottom: it opens onto nothing but fog
  const g = floorY(FLOORS - 1);
  door(EXIT_X, g, Z1 - 0.1, true, 0xa06058);
  b.box(m.plain, EXIT_X - 0.35, g + 2.36, Z1 - 0.24, EXIT_X + 0.35, g + 2.56, Z1 - 0.2, { solid: false, unlit: true, tint: 0x58c070 });
  b.box(m.roof, EXIT_X - 3, g - SLAB, Z1, EXIT_X + 3, g, Z1 + 6);
  for (const s of [-1, 1]) world.add(EXIT_X + s * 1.5 - 0.2, g, Z1, EXIT_X + s * 1.5 + 0.2, g + 3, Z1 + 6);

  /* ================= light ================= */

  const shade: Shade = (p, n, out) => {
    let x = p.x + n.x * 0.06, z = p.z + n.z * 0.06;
    const y = p.y + n.y * 0.06;
    if (y < -0.2 && y > -FLOORS * FH - 0.1 && Math.abs(n.y) > 0.5) {
      // floors and ceilings run on under the outer walls: light their edges like the room
      x = Math.min(X1 - 0.25, Math.max(X0 + 0.25, x));
      z = Math.min(Z1 - 0.25, Math.max(Z0 + 0.25, z));
    }
    if (!indoors(x, y, z) || x < X0 + 0.1 || x > X1 - 0.1 || z < Z0 + 0.1 || z > Z1 - 0.1) {
      // flat overcast light, a little stronger from above and the west
      const k = 0.62 + 0.22 * n.y - 0.16 * n.x + 0.08 * n.z;
      out.setRGB(k, k * 0.96, k);
      if (n.y < 0.5) out.multiplyScalar(0.8 + 0.2 * Math.min(1, Math.max(0, p.y)));
      for (const l of outside) addLamp(l, p, n, out);
      return;
    }
    const room = rooms.find(({ r, h }) => x >= r.x0 - 0.02 && x <= r.x1 + 0.02 && z >= r.z0 - 0.02 && z <= r.z1 + 0.02 && y >= r.y - 0.05 && y <= r.y + h + 0.02);
    const a = room?.ambient ?? 0.2;
    out.setRGB(a, a * 0.94, a);
    for (const l of room?.lamps ?? []) addLamp(l, p, n, out);
  };

  const doors = new Doors(world, m.door, m.metal, shade);
  for (const d of pendingDoors) doors.add(...d);
  const group = b.build(shade);
  group.add(doors.group);
  return { group, doors };
}
