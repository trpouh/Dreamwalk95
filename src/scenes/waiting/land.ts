import * as THREE from 'three';
import { clamp, fbm, lerp, rng, smoothstep } from '../../core/noise';
import type { PlayerWorld } from '../../core/player';
import { Ground } from '../shared/ground';
import type { Kit } from '../shared/kit';
import { DOME, DOOR, FIRS, GATE, HOUSE, PATH, PIER, ROCKS, ROOF, SKIRT, SMALL, SPUR, STAIRS, TIER1, TIER2, VAULT } from './layout';

/** The hill, the path over it, and where you can stand on the observatory. */

type P3 = readonly [number, number, number];
/** A path as a line you can ask things. */
export class Trail {
  readonly length: number;
  private at0: number[] = [0];
  /** Which pieces of the line pass near a square of 8 m. */
  private squares = new Map<number, number[]>();
  constructor(readonly pts: readonly P3[]) { for (let i = 1; i < pts.length; i++) this.at0.push(this.at0[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this.length = this.at0[pts.length - 1];
    for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i]; for (let u = Math.floor((Math.min(ax, bx) - 9) / 8); u <= (Math.max(ax, bx) + 9) / 8; u++) for (let v = Math.floor((Math.min(az, bz) - 9) / 8); v <= (Math.max(az, bz) + 9) / 8; v++) { const k = u * 4096 + v, l = this.squares.get(k); if (l) l.push(i); else this.squares.set(k, [i]); } }
  }
  /** Nearest point: how far along, how far away, and the half width there. `all`: also from far off; otherwise 99 when it is more than some 9 m. */
  near(x: number, z: number, all = false): { s: number; d: number; w: number } {
    let d = 99, s = 0, w = 0; const list = all ? this.pts.keys() : this.squares.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) ?? []; if (all) d = Infinity;
    for (const i of list) {
      if (!i) continue;
      const [ax, az, aw] = this.pts[i - 1], [bx, bz, bw] = this.pts[i], ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1), q = Math.hypot(x - ax - ex * t, z - az - ez * t);
      if (q < d) { d = q; w = aw + (bw - aw) * t; s = this.at0[i - 1] + (this.at0[i] - this.at0[i - 1]) * t; }
    }
    return { s, d, w };
  }
  point(s: number): [number, number] {
    let i = 1; while (i < this.pts.length - 1 && this.at0[i] < s) i++;
    const t = clamp((s - this.at0[i - 1]) / (this.at0[i] - this.at0[i - 1]), 0, 1), a = this.pts[i - 1], b = this.pts[i];
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  }
}
/** Corners cut round, twice. */
function soften(p: readonly P3[]): P3[] {
  let q = [...p];
  for (let n = 0; n < 2; n++) { const o: P3[] = [q[0]]; for (let i = 0; i < q.length - 1; i++) for (const t of [0.25, 0.75]) o.push([0, 1, 2].map((k) => lerp(q[i][k], q[i + 1][k], t)) as unknown as P3); o.push(q[q.length - 1]); q = o; }
  return q;
}
export const trail = new Trail(soften(PATH)), spur = new Trail(soften(SPUR));

/** Height of the slope that faces the start, by distance down from the door. Flat below, steep at the top, as painters like hills. */
const SLOPE: readonly (readonly [number, number])[] = [[0, 58], [20, 46], [41, 33.5], [68, 21], [86, 15], [113, 8], [143, 2.5], [168, -1], [193, -2.9], [218, -3.9], [243, -4.5], [295, -4], [400, -4]];
const CREST: readonly P3[] = [[60, -380, 50], [85, -372, 55], [117, -372, 53], [159, -366, 33], [191, -362, 14], [226, -356, -12]];
const along = (t: readonly (readonly [number, number])[], r: number): number => { let i = 1; while (i < t.length - 1 && t[i][0] < r) i++; return lerp(t[i - 1][1], t[i][1], clamp((r - t[i - 1][0]) / (t[i][0] - t[i - 1][0]), 0, 1)); };
function bare(x: number, z: number): number {
  const dz = z + 326, axis = lerp(-25, 5, smoothstep(0, 150, dz)), dx = x - axis;
  let h = along(SLOPE, Math.hypot(dz > 0 ? dz : dz * 0.3, dx * (dx < 0 ? 0.6 : 0.56)));
  h -= 30 * smoothstep(95, 240, -dx) + 15 * smoothstep(40, 190, dx) * smoothstep(-20, 90, dz);
  // the rocky ridge at the right
  let best = -99;
  for (let i = 1; i < CREST.length; i++) { const [ax, az, ah] = CREST[i - 1], [bx, bz, bh] = CREST[i], ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1); best = Math.max(best, lerp(ah, bh, t) - Math.hypot(x - ax - ex * t, z - az - ez * t) * 0.78); }
  best += (fbm(x * 0.07 + 40, z * 0.07 + 40, 4, 5) - 0.5) * 13;
  const k = clamp(0.5 + (best - h) / 16, 0, 1); h = lerp(h, best, k) + k * (1 - k) * 4;
  // where he stands at first: a rise with a bank on its left, and a higher hill behind
  h += 4 * smoothstep(-27, -2, z) * smoothstep(70, 30, Math.abs(x)) + 2.3 * smoothstep(-4.3, -14, x) * smoothstep(-22, -3, z) * smoothstep(-90, -40, x) + 13 * smoothstep(13, 27, z) - 45 * smoothstep(27, 40, z);
  return h + (fbm(x * 0.022 + 9, z * 0.022 + 9, 3, 2) - 0.5) * 5 * smoothstep(-20, -70, z) * smoothstep(4, 40, dz);
}
function raw(x: number, z: number): number {
  const p = trail.near(x, z), b = bare(x, z), rough = (fbm(x * 0.16 + 70, z * 0.16 + 70, 3, 8) - 0.5) * 0.9;
  const near = smoothstep(p.w + 7, p.w, p.d); let h = b + rough * (1 - near); if (near > 0) { const [px, pz] = trail.point(p.s); h = lerp(h, bare(px, pz), near * 0.85); }
  // it meets the building under its edge
  const r = Math.hypot(x - HOUSE.x, z - HOUSE.z), a = Math.atan2(x - HOUSE.x, z - HOUSE.z);
  if (r < SKIRT.r1 + 14) h = Math.min(h, SKIRT.y - 0.5);
  const door = smoothstep(0.14, 0.09, Math.abs(a - GATE.a)) * smoothstep(SKIRT.r1 + 12, SKIRT.r1 + 4, r);
  return lerp(h, SKIRT.y - 0.55, door);
}
/** The grid lies round this point; the shaders use the same numbers. */
export const MID = { x: 0, z: -215 } as const, CELLS = 301, CELL = 1.7;
let made: Ground | null = null;
/** Worked out when somebody first comes here. */
export const grid = (): Ground => (made ??= new Ground(CELLS, CELL, (x, z) => raw(x + MID.x, z + MID.z)));
export const ground = (x: number, z: number): number => grid().at(x - MID.x, z - MID.z);

/** Distance to the edge of the path in metres (below 0: on it), for the shaders. */
export const PATHMAP = { x0: -110, z0: -430, w: 220, d: 460 } as const;
export function pathMap(): THREE.DataTexture {
  const W = 512, H = 1024, out = new Uint16Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = PATHMAP.x0 + ((i + 0.5) / W) * PATHMAP.w, z = PATHMAP.z0 + ((j + 0.5) / H) * PATHMAP.d, a = trail.near(x, z), b = z < -195 && z > -280 ? spur.near(x, z) : { d: 99, w: 0 };
    out[j * W + i] = THREE.DataUtils.toHalfFloat(Math.min(a.d - a.w, b.d - b.w, 60));
  }
  const t = new THREE.DataTexture(out, W, H, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

interface Post { x: number; z: number; r: number; top: number }
const LEVELS = [SKIRT, TIER1, TIER2, ROOF];
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Hill implements PlayerWorld {
  readonly posts: Post[] = [];

  /** Angle and distance from the axis of the building. */
  polar(x: number, z: number): [number, number] { return [Math.atan2(x - HOUSE.x, z - HOUSE.z), Math.hypot(x - HOUSE.x, z - HOUSE.z)]; }
  /** Height of stair i under angle a, or null beside it. */
  private step(i: number, a: number): number | null {
    const s = STAIRS[i], t = (a - s.a0) / (s.a1 - s.a0), l = s.land / (s.a1 - s.a0);
    return t < 0 || t > 1 + l + 0.002 ? null : lerp(s.y0, s.y1, Math.min(1, t));
  }

  groundHeight(x: number, z: number, feetY: number): number {
    let y = ground(x, z); const [a, r] = this.polar(x, z);
    if (r > SKIRT.r1 + 0.5) return y;
    const reach = feetY + 0.8;
    for (let i = 0; i < 4; i++) { const l = LEVELS[i]; if (r >= (i === 3 ? 0 : l.r0 - 0.6) && r <= l.r1 + 0.4 && l.y <= reach) y = Math.max(y, l.y); }
    STAIRS.forEach((s, i) => { if (r >= s.r0 - 0.5 && r <= s.r1 + 0.1) { const h = this.step(i, a); if (h !== null && h <= reach) y = Math.max(y, h); } });
    return y;
  }

  pace(x: number, z: number, feetY: number): number { return feetY > SKIRT.y - 1 ? 1 : clamp(1.12 - Math.abs(ground(x, z + 0.6) - ground(x, z - 0.6)) * 0.28, 0.72, 1); }

  resolve(p: THREE.Vector2, radius: number, feetY: number): void {
    for (const o of this.posts) {
      if (feetY > o.top) continue;
      const dx = p.x - o.x, dz = p.y - o.z, d = Math.hypot(dx, dz) || 1e-3;
      if (d < o.r + radius) { p.x = o.x + (dx / d) * (o.r + radius); p.y = o.z + (dz / d) * (o.r + radius); }
    }
    const [a0, r0] = this.polar(p.x, p.y);
    if (r0 > SKIRT.r1 + 4 || (feetY < SKIRT.y - 1 && r0 >= SKIRT.r1)) { this.limits(p); return; }
    let a = a0, r = r0;
    if (feetY < SKIRT.y - 1) r = Math.max(r, SKIRT.r1 + radius + 0.1);
    else [a, r] = this.onHouse(a0, r0, feetY, radius);
    if (a !== a0 || r !== r0) { p.x = HOUSE.x + Math.sin(a) * r; p.y = HOUSE.z + Math.cos(a) * r; }
  }

  private onHouse(a: number, r: number, feet: number, m: number): [number, number] {
    // on a stair: between its wall and its rail, free at both ends
    for (let i = 0; i < 3; i++) {
      const s = STAIRS[i], h = this.step(i, a), dir = Math.sign(s.a1 - s.a0);
      if (h === null || Math.abs(h - feet) > 0.9 || feet < s.y0 + 0.5 || r > s.r1 + 0.3 || r < s.r0 - (feet > s.y1 - 0.3 ? 0.15 : 1)) continue;
      const end = s.a1 + s.land - dir * 0.012, top = (a - s.a1) * dir > 0.006;
      if ((a - end) * dir > 0) a = end;
      return [a, clamp(r, top ? 0 : s.r0 + m, s.r1 - m - 0.1)];
    }
    let i = 3; while (i > 0 && LEVELS[i].y > feet + 0.45) i--;
    const l = LEVELS[i];
    if (i === 3 && r < DOME.r + 0.9) {
      // the door of the dome, and the room behind it
      const way = Math.abs(turn(a - DOOR.a)) < DOOR.w - 0.016;
      if (r > DOME.r - 1.5) { if (!way) r = r > DOME.r - 0.4 ? DOME.r + 0.9 : DOME.r - 1.5; } else r = Math.max(PIER.r, r);
      return [a, r];
    }
    const next = STAIRS[i], below = STAIRS[i - 1];
    let inner = i === 3 ? 0 : l.r0 + m, outer = l.r1 - m - 0.5;
    if (next) { const h = this.step(i, a); if (h !== null && h > feet + 0.55) inner = next.r1 + m; else if (h !== null) inner = l.r0 + m; }
    // the gap where the stairs arrive, and the gate to the hill
    if (below && Math.abs(turn(a - below.a1 - below.land / 2)) < Math.abs(below.land) / 2 - 0.006) outer = below.r1 - m;
    if (i === 0 && Math.abs(turn(a - GATE.a)) < GATE.w - 0.005) outer = 999;
    return [a, clamp(r, inner, outer)];
  }

  /** The hill ends in mist; nobody walks into it. */
  private limits(p: THREE.Vector2): void {
    const x = clamp(p.x, -150, 150), z = clamp(p.y, -425, 15);
    const k = Math.hypot(x / 150, (z + 200) / 232); p.set(x, z);
    if (k > 1) { p.x = x / k; p.y = (z + 200) / k - 200; }
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const place = (x: number, y: number, z: number, turn: number, w: number, h = w) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(w, h, w));

/** Everything from Blender that stands still. Returns what throws shadows. */
export function plant(kit: Kit, hill: Hill): { still: THREE.Object3D[]; shell: THREE.Group; shutters: THREE.Group[] } {
  const dice = rng(21), rocks: THREE.Matrix4[][] = [[], [], [], [], []], firs: THREE.Matrix4[][] = [[], [], []], crags: THREE.Matrix4[][] = [[], [], []];
  const stone = (x: number, z: number, s: number, k: number, solid = true) => { rocks[k].push(place(x, ground(x, z) - s * 0.10, z, dice() * 6.3, s, s * (0.8 + dice() * 0.4))); if (solid && trail.near(x, z).d > s * 0.85 + 1.2 && spur.near(x, z).d > s * 0.85 + 0.8) hill.posts.push({ x, z, r: s * 0.85, top: ground(x, z) + s * 0.5 }); };
  for (const [x, z, s, k] of ROCKS) stone(x, z, s, k);
  const clear = (x: number, z: number) => trail.near(x, z).d > 4 && spur.near(x, z).d > 3 && Math.hypot(x - HOUSE.x, z - HOUSE.z) > SKIRT.r1 + 2;
  // stones lie in strings, as if they had slid
  for (let i = 0; i < 150; i++) {
    const x = (dice() - 0.5) * 260, z = -30 - dice() * 300, n = 1 + Math.floor(dice() * 4); let s = 0.35 + dice() ** 2 * 1.5;
    for (let j = 0; j < n; j++) { const qx = x + j * (1 + s) * (0.7 + dice()), qz = z + (dice() - 0.5) * 3; if (clear(qx, qz)) stone(qx, qz, s, Math.floor(dice() * 5), s > 0.7); s *= 0.6 + dice() * 0.3; }
  }
  for (const [x, z, s] of [[-8.9, 0.5, 0.5], [-8.2, 1.3, 0.35], [-6.4, -11.5, 0.45]] as const) stone(x, z, s, 1, false);
  // the broken ridge at the right, and a little of it at the left shoulder
  for (let i = 0; i < 46; i++) { const t = dice(), x = 62 + t * 150, z = -374 + t * 12 + (dice() - 0.25) * 62 * (1 - t * 0.4), s = 0.55 + dice() * 0.75; if (Math.hypot(x - HOUSE.x, z - HOUSE.z) > SKIRT.r1 + 7) crags[i % 3].push(place(x, ground(x, z), z, (dice() - 0.5) * 1.1, s)); }
  for (const [x, z, s] of [[-76, -322, 0.4], [-84, -318, 0.34], [-92, -322, 0.4], [-69, -318, 0.3]] as const) crags[1].push(place(x, ground(x, z), z, dice(), s));
  const tree = (x: number, z: number, h: number, i: number) => { firs[i % 3].push(place(x, ground(x, z) - 0.1, z, dice() * 6.3, h, h * (0.9 + dice() * 0.25))); if (h > 1.5) hill.posts.push({ x, z, r: 0.25, top: ground(x, z) + h }); };
  FIRS.forEach(([x, z, h], i) => tree(x, z, h, i));
  for (let i = 0, n = 0; i < 14000 && n < 720; i++) {
    const x = -140 + dice() * 370, z = -425 + dice() * 150, r = Math.hypot(x - HOUSE.x, z - HOUSE.z), a = Math.atan2(x - HOUSE.x, z - HOUSE.z), y = ground(x, z);
    if (y < 2 || r < SKIRT.r1 + 1.5 || !clear(x, z)) continue;
    const foot = smoothstep(16, 2, r - SKIRT.r1) * smoothstep(-0.42, -0.34, a) * 1.5, ridge = x > 62 ? 0.7 * smoothstep(-330, -350, z) + 0.12 : 0, shoulder = x < -50 ? smoothstep(-300, -318, z) * 0.7 : 0;
    if (dice() < Math.max(foot, ridge, shoulder)) { tree(x, z, 3 + dice() ** 1.5 * 6, n); n++; }
  }
  const still: THREE.Object3D[] = ['house', 'round', 'room', 'mount'].map((n) => kit.part(n)), at = (o: THREE.Object3D, y = 0) => o.position.set(HOUSE.x, y, HOUSE.z);
  still.slice(0, 3).forEach((o) => at(o)); at(still[3], ROOF.y);
  const shell = kit.part('shell'), shutters = [kit.part('shutterL'), kit.part('shutterR')]; at(shell); shell.add(...shutters);
  rocks.forEach((l, i) => still.push(kit.copies(`rock${i}`, l))); crags.forEach((l, i) => still.push(kit.copies(`crag${i}`, l))); firs.forEach((l, i) => still.push(kit.copies(`fir${i}`, l)));
  hill.posts.push({ x: HOUSE.x + Math.sin(SMALL.a) * SMALL.r, z: HOUSE.z + Math.cos(SMALL.a) * SMALL.r, r: -1, top: 0 }, { x: HOUSE.x + Math.sin(VAULT.a) * VAULT.r, z: HOUSE.z + Math.cos(VAULT.a) * VAULT.r, r: -1, top: 0 });
  return { still, shell, shutters };
}
