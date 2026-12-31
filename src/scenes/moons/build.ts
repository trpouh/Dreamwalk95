import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BoxWorld } from '../../core/boxWorld';
import { fbm, rng } from '../../core/noise';
import type { PlayerWorld } from '../../core/player';
import { Ink } from '../helium/ink';
import { drape, loft, ring } from '../shared/loft';
import { ARCHES, DRUM, DRUM_DOOR, FLOOR, FRONT, GATE, GROUND, HALL, LAMPS, ROCKS, SOURCE, TERRACE } from './layout';
import { M, U, flame, mesh } from './look';

/** The palace, the plain and the drum. */

export class MoonWorld implements PlayerWorld {
  readonly boxes = new BoxWorld((x, z) => GROUND.at(x, z));
  readonly posts: { x: number; z: number; r: number }[] = [];
  private inDrum = (x: number, z: number) => Math.hypot(x - DRUM.x, z - DRUM.z);
  groundHeight(x: number, z: number, y: number): number { return this.inDrum(x, z) < DRUM.r - 3 ? DRUM.y : this.boxes.groundHeight(x, z, y); }
  resolve(p: THREE.Vector2, radius: number, y: number, height?: number): void {
    this.boxes.resolve(p, radius, y, height);
    for (const o of this.posts) {
      const dx = p.x - o.x, dz = p.y - o.z, d = Math.hypot(dx, dz) || 1e-3;
      if (d < o.r + radius) { p.x = o.x + (dx / d) * (o.r + radius); p.y = o.z + (dz / d) * (o.r + radius); }
    }
    // the wall of the drum, open at its door
    const dx = p.x - DRUM.x, dz = p.y - DRUM.z, d = Math.hypot(dx, dz) || 1e-3, turn = Math.atan2(dx, dz) - DRUM_DOOR.a, a = Math.atan2(Math.sin(turn), Math.cos(turn));
    const inner = DRUM.r - 3 - radius, outer = DRUM.r + 1.2 + radius;
    if (d > inner && d < outer) {
      const gap = DRUM_DOOR.half - radius / DRUM.r;
      if (Math.abs(a) > gap) {
        if (Math.abs(a) < gap + 0.05) { const g = DRUM_DOOR.a + Math.sign(a) * gap; p.x = DRUM.x + Math.sin(g) * d; p.y = DRUM.z + Math.cos(g) * d; }
        else { const r = d < DRUM.r - 0.9 ? inner : outer; p.x = DRUM.x + (dx / d) * r; p.y = DRUM.z + (dz / d) * r; }
      }
    }
    // the edge of the picture
    const ex = p.x - 60, ez = p.y + 130, r = Math.hypot(ex, ez);
    if (r > 345) { p.x = 60 + (ex / r) * 345; p.y = -130 + (ez / r) * 345; }
  }
}

type P3 = [number, number, number];

function palace(k: Ink, world: BoxWorld): void {
  const wall = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, kind: number = M.wall, o = {}) => { k.box(x0, y0, z0, x1, y1, z1, kind, 0, o); };
  const solid = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, kind: number = M.trim, o = {}) => { wall(x0, y0, z0, x1, y1, z1, kind, o); world.add(x0, y0, z0, x1, y1, z1); };
  const { x0, x1, z0, z1 } = TERRACE;
  // the terrace, its kerb and the low wall towards the plain
  k.box(x0, -4, z0, x1, 0, z1, M.trim, 0, { top: M.slab });
  world.add(x0, -4, z0, x1, 0, z1);
  for (const [a, b] of [[z0, GATE.z0], [GATE.z1, z1]]) {
    solid(x1 - 0.2, -4, a, x1 + 1.5, 0.62, b);
    k.box(x1 - 0.35, 0.62, a, x1 + 1.65, 0.80, b, M.trim, 0, { under: true });
    k.box(x1 - 0.05, 0.80, a, x1 + 1.35, 0.95, b, M.trim);
    world.add(x1 - 0.35, 0.5, a, x1 + 1.65, 0.95, b);
    k.box(x1 - 0.5, -0.1, a, x1 - 0.2, 0.14, b, M.trim);
  }
  for (const z of [GATE.z0 - 0.6, GATE.z1 + 0.6]) { solid(x1 - 0.6, -4, z - 0.9, x1 + 1.9, 2.6, z + 0.9, M.wall); k.box(x1 - 0.8, 2.6, z - 1.1, x1 + 2.1, 2.95, z + 1.1, M.trim, 0, { under: true }); k.turn(x1 + 0.65, 2.95, z, [[0.6, 0, M.trim], [0.75, 0.5, M.trim], [0.45, 1.1, M.trim], [0, 1.5, 0]], 0, 16); }
  solid(x1, -4, GATE.z0, x1 + 1.6, -0.55, GATE.z1, M.slab);

  // podium in front of the arches, stairs at its far end
  const px = -8.5, pz0 = -22, pz1 = 16;
  k.box(FRONT - 5, -1, pz0, px, FLOOR, pz1, M.trim, 0, { top: M.slab });
  world.add(FRONT - 5, -1, pz0, px, FLOOR, pz1);
  k.box(FRONT, 0, pz0 - 0.15, px + 0.15, 0.5, pz1 + 0.15, M.trim);
  k.box(FRONT, 1.9, pz0 - 0.12, px + 0.12, 2.15, pz1 + 0.12, M.trim);
  // a balustrade that leaves the stairs free
  solid(px - 0.6, FLOOR, pz0, px, FLOOR + 0.95, pz1); solid(FRONT, FLOOR, pz1 - 0.6, px, FLOOR + 0.95, pz1);
  k.box(px - 0.75, FLOOR + 0.95, pz0 - 0.1, px + 0.15, FLOOR + 1.15, pz1 + 0.1, M.trim, 0, { under: true });
  solid(FRONT, -1, pz0 - 8, -13, FLOOR, pz0, M.trim, { top: M.slab });
  for (let i = 0; i < 8; i++) solid(-13 + i * 0.78, -1, pz0 - 7.4, -13 + (i + 1) * 0.78, FLOOR - (i + 1) * 0.375 + 0.375 * 0.0, pz0 - 0.6, M.trim, { top: M.slab });
  solid(-13, -1, pz0 - 8, -8.4, 1.5, pz0 - 7.4); solid(FRONT, FLOOR, pz0 - 8, -13, FLOOR + 0.95, pz0 - 7.4);

  // the front, with holes for the arches: strips of wall from the arch line up
  const H = 66, za = -30, zb = 34, curve = (a: { z: number; a: number; top: number }, z: number, shrink = 0) => { const u = Math.min(1, Math.abs(z - a.z) / (a.a - shrink)), spring = a.top - a.a * 1.75; return spring + (a.a * 1.75 - shrink) * Math.sqrt(Math.max(0, 1 - u * u)); };
  const edge = (z: number) => { for (const a of ARCHES) if (Math.abs(z - a.z) < a.a - 1e-6) return curve(a, z); return -1; };
  const cuts = [za, zb]; for (const a of ARCHES) for (let i = 0; i <= 20; i++) cuts.push(a.z - a.a * Math.cos((i / 20) * Math.PI));
  cuts.sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], b = cuts[i + 1], m = (a + b) / 2; if (b - a < 1e-5) continue;
    const open = edge(m) >= 0, arch = ARCHES.find((q) => Math.abs(m - q.z) < q.a), lo = (z: number) => (open ? curve(arch!, z) : -1);
    k.quad([FRONT, lo(b), b], [FRONT, lo(a), a], [FRONT, H, a], [FRONT, H, b], M.wall, 0);
    k.quad([FRONT - 5, lo(a), a], [FRONT - 5, lo(b), b], [FRONT - 5, HALL.top, b], [FRONT - 5, HALL.top, a], M.gold, 0);
  }
  // steps in the depth of each arch, every one a little smaller and more golden
  for (const a of ARCHES) for (let s = 0; s < 4; s++) {
    const X = FRONT - s * 1.25, X2 = X - 1.25, i0 = s * 0.42, N = 24, spring = a.top - a.a * 1.75;
    const at = (t: number, sh: number): [number, number] => { const g = Math.PI * t; return [a.z - Math.cos(g) * (a.a - sh), spring + Math.sin(g) * (a.a * 1.75 - sh)]; };
    for (let i = 0; i < N; i++) {
      const [u0, v0] = at(i / N, i0), [u1, v1] = at((i + 1) / N, i0);
      k.quad([X, v0, u0], [X, v1, u1], [X2, v1, u1], [X2, v0, u0], M.gold, 0);
      if (s) k.quad([X, v1, u1], [X, v0, u0], [X, at(i / N, i0 - 0.42)[1], at(i / N, i0 - 0.42)[0]], [X, at((i + 1) / N, i0 - 0.42)[1], at((i + 1) / N, i0 - 0.42)[0]], M.gold, 0);
      else k.quad([X + 0.35, v1, u1], [X + 0.35, v0, u0], [X + 0.35, v0 + 0.55, u0 - Math.cos(Math.PI * (i / N)) * 0.7], [X + 0.35, v1 + 0.55, u1 - Math.cos(Math.PI * ((i + 1) / N)) * 0.7], M.trim, 0);
    }
    for (const q of [-1, 1]) {
      const z = a.z + q * (a.a - i0);
      k.quad([X, FLOOR - 1, z], [X2, FLOOR - 1, z], [X2, spring, z], [X, spring, z], M.gold, 0);
      if (s) k.quad([X, FLOOR - 1, z], [X, FLOOR - 1, z + q * 0.42], [X, spring, z + q * 0.42], [X, spring, z], M.gold, 0);
    }
  }
  const jamb = (a: number, b: number) => world.add(FRONT - 5, FLOOR - 1, a, FRONT, 40, b);
  const g = ARCHES[0].a - 1.4; jamb(za, ARCHES[1].z - g); jamb(ARCHES[1].z + g, ARCHES[0].z - g); jamb(ARCHES[0].z + g, zb);
  world.add(FRONT - 5, -1, zb - 0.5, FRONT, 40, zb); world.add(FRONT - 5, -1, za, FRONT, 40, pz0 - 7.9);
  for (const z of [za, zb]) k.quad([FRONT - 44, -1, z], [FRONT, -1, z], [FRONT, H, z], [FRONT - 44, H, z], M.wall, 0);
  // buttress strips and cornices on the front
  for (const z of [-28.6, -5.5, 11.4, 30]) { wall(FRONT, 0, z - 0.9, FRONT + 0.9, H - 3, z + 0.9, M.wall); if (z > 20) world.add(FRONT, 0, z - 0.9, FRONT + 0.9, 20, z + 0.9); }
  for (const y of [25.5, 38, 52, H - 1]) k.box(FRONT - 1, y, za - 0.3, FRONT + 1.3, y + 1, zb + 0.3, M.trim, 0, { under: true });
  // the hall
  const h = HALL;
  k.box(h.x0, FLOOR - 1, h.z0, h.x1, FLOOR, h.z1, M.gold); world.add(h.x0, -1, h.z0, h.x1, FLOOR, h.z1);
  k.quad([h.x0, FLOOR, h.z1], [h.x0, FLOOR, h.z0], [h.x0, h.top, h.z0], [h.x0, h.top, h.z1], M.gold, 0);
  k.quad([h.x0, FLOOR, h.z0], [h.x1, FLOOR, h.z0], [h.x1, h.top, h.z0], [h.x0, h.top, h.z0], M.gold, 0);
  k.quad([h.x1, FLOOR, h.z1], [h.x0, FLOOR, h.z1], [h.x0, h.top, h.z1], [h.x1, h.top, h.z1], M.gold, 0);
  k.quad([h.x0, h.top, h.z0], [h.x1, h.top, h.z0], [h.x1, h.top, h.z1], [h.x0, h.top, h.z1], M.gold, 0);
  world.add(h.x0 - 1, 0, h.z0, h.x0, 40, h.z1); world.add(h.x0, 0, h.z0 - 1, h.x1, 40, h.z0); world.add(h.x0, 0, h.z1, h.x1, 40, h.z1 + 1);
  for (const x of [-29, -38, -47]) for (const z of [-20, 12]) {
    k.turn(x, FLOOR, z, [[2, 0, M.gold], [2, 0.8, M.gold], [1.4, 1.3, M.gold], [1.25, 24, M.gold], [2.1, 27, M.gold], [2.6, 28.5, M.gold], [2.6, 41, 0]], 0, 20);
    world.add(x - 1.4, FLOOR, z - 1.4, x + 1.4, 40, z + 1.4);
  }
  // the slab beyond it: three tall panels a side
  const T = { x0: -48, x1: -10.5, z0: -98, z1: -56, h: 150 };
  solid(T.x0, 0, T.z0, T.x1, T.h, T.z1, M.wall);
  for (let i = 0; i <= 4; i++) { const x = T.x0 + ((T.x1 - T.x0) * i) / 4; wall(x - 0.7, 0, T.z1, x + 0.7, T.h, T.z1 + 0.9, M.wall); const z = T.z0 + ((T.z1 - T.z0) * i) / 4; wall(T.x1, 0, z - 0.7, T.x1 + 0.9, T.h, z + 0.7, M.wall); }
  for (const y of [0, 24, 46, 74, 100, 128]) { k.box(T.x0 - 0.5, y, T.z0 - 0.5, T.x1 + 1.3, y + (y ? 0.9 : 2.4), T.z1 + 1.3, M.trim, 0, { under: true }); }
  world.add(T.x0, 0, T.z0, T.x1 + 1.3, 3, T.z1 + 1.3);
  const dice = rng(5);
  for (let i = 0; i < 12; i++) { const y = 60 + i * 7.4; k.box(T.x1 + 0.9, y, T.z0 + 1 + dice() * 5, T.x1 + 2 + dice() * 2.4, y + 0.35, T.z0 + 6 + dice() * 4, M.trim, 0, { under: true }); }
  solid(-24, 0, -56, -10.5, 5.2, -49, M.wall); k.box(-24.4, 5.2, -56, -10, 5.7, -48.6, M.trim, 0, { under: true });
  // the long wall, losing its height as it goes
  solid(-34, 0, -292, -14, 30, T.z0, M.wall); k.box(-35, 30, -293, -13.2, 31, T.z0, M.trim, 0, { under: true });
  for (let z = -104, i = 0; z > -290; z -= 9.2, i++) {
    solid(-14, 0, z - 1.2, -11.6, 34, z + 1.2, M.wall); k.box(-14.2, 34, z - 1.4, -11.4, 34.6, z + 1.4, M.trim, 0, { under: true });
    k.turn(-12.8, 34.6, z, [[1.0, 0, M.trim], [1.15, 1.2, M.trim], [0.5, 2.2, M.trim], [0.4, 5 + (i % 3) * 2, M.trim], [0, 9 + (i % 3) * 2, 0]], 0, 10);
    if (i % 4 === 2) k.box(-11.7, 3, z - 5.6, -11.5, 13, z - 3.6, M.gold);
  }
  solid(-24, 0, -300, -6, 46, -288, M.wall); k.box(-25, 46, -301, -5, 47.4, -287, M.trim, 0, { under: true });
  // the pylons you came in through: their shadow lies across the foreground
  for (const x of [8.4, -14]) { solid(x - 1.6, -2, 28, x + 1.6, 26, 33, M.wall); k.box(x - 2, 26, 27.6, x + 2, 27, 33.4, M.trim, 0, { under: true }); }
  solid(-16, 0, 50, 6, 24, 54, M.wall); k.box(-16, 24, 49, 7, 25.4, 55, M.trim, 0, { under: true });
}

function drum(k: Ink): void {
  const { x, z, r, h, y } = DRUM, S = 120, at = (i: number, q: number, v: number): P3 => { const a = DRUM_DOOR.a + (i / S) * Math.PI * 2; return [x + Math.sin(a) * q, y + v, z + Math.cos(a) * q]; };
  const gap = Math.ceil((DRUM_DOOR.half / (Math.PI * 2)) * S);
  for (let i = 0; i < S; i++) {
    const open = i < gap || i >= S - gap, lo = open ? 9 : -5, j = i + 1;
    k.quad(at(i, r + 1.2, lo), at(j, r + 1.2, lo), at(j, r, h), at(i, r, h), M.drum, 0);
    k.quad(at(j, r - 3, lo), at(i, r - 3, lo), at(i, r - 3, h), at(j, r - 3, h), M.drum, 0);
    if (open) k.quad(at(i, r - 3, 9), at(j, r - 3, 9), at(j, r + 1.2, 9), at(i, r + 1.2, 9), M.drum, 0);
    // the rim, with its walk
    k.quad(at(i, r + 1.6, h), at(j, r + 1.6, h), at(j, r + 1.6, h + 1.4), at(i, r + 1.6, h + 1.4), M.trim, 0);
    k.quad(at(i, r + 1.6, h + 1.4), at(j, r + 1.6, h + 1.4), at(j, r - 3.4, h + 1.4), at(i, r - 3.4, h + 1.4), M.trim, 0);
    k.quad(at(j, r - 3.4, h), at(i, r - 3.4, h), at(i, r - 3.4, h + 1.4), at(j, r - 3.4, h + 1.4), M.trim, 0);
    k.quad(at(i, r - 0.1, h), at(j, r - 0.1, h), at(j, r + 1.6, h), at(i, r + 1.6, h), M.trim, 0);
    // rings and letters cut into floor and wall
    for (const q of [6, 11, 11.5, 17, 23, 23.5, 29.5]) k.quad(at(i, q + 0.14, 0.03), at(j, q + 0.14, 0.03), at(j, q, 0.03), at(i, q, 0.03), M.line, 0);
    if (i % 5 === 0) for (const [a, b] of [[6, 11], [11.5, 17], [17, 23], [23.5, 29.5]]) if ((i / 5) % (a < 10 ? 2 : 1) === 0) { const e = 0.09, A = at(i, a, 0.03), B = at(i, b, 0.03), t = DRUM_DOOR.a + (i / S) * Math.PI * 2, c = Math.cos(t) * e, s = -Math.sin(t) * e; k.quad([A[0] + c, A[1], A[2] + s], [B[0] + c, B[1], B[2] + s], [B[0] - c, B[1], B[2] - s], [A[0] - c, A[1], A[2] - s], M.line, 0); }
    if (!open) for (let q = 0; q < 6; q++) if (((i * 7 + q * 13) % 11) < 5) k.quad(at(i + 0.7, r - 3.06, 6 + q * 3.2), at(i + 0.35, r - 3.06, 6 + q * 3.2), at(i + 0.35, r - 3.06, 7.2 + q * 3.2 + ((i * 3 + q) % 3) * 0.5), at(i + 0.7, r - 3.06, 7.2 + q * 3.2 + ((i * 3 + q) % 3) * 0.5), M.line, 0);
  }
  for (const s of [-gap, gap]) k.quad(at(s, r - 3, -1), at(s, r + 1.2, -1), at(s, r + 1.1, 9), at(s, r - 3, 9), M.trim, 0);
  k.turn(x, y, z, [[31, 0.0, M.slab], [0, 0.012, 0]], 0, 60);
  k.turn(x, y, z, [[4.6, 0, M.trim], [4.6, 0.3, M.trim], [3.6, 0.31, M.trim], [3.6, 0.6, M.trim], [1.0, 0.62, M.metal], [0.8, 1.2, M.metal], [2.5, 2.1, M.metal], [2.6, 2.3, M.metal], [2.3, 2.25, M.metal], [0, 1.7, 0]], 0, 36);
}

export interface Built { world: MoonWorld; casters: THREE.Object3D[]; rest: THREE.Object3D[]; flames: THREE.Mesh[]; great: THREE.Mesh }

export function build(): Built {
  const world = new MoonWorld(), k = new Ink();
  palace(k, world.boxes);
  drum(k);
  world.posts.push({ x: DRUM.x, z: DRUM.z, r: 3.6 });
  // the bowl in the hall
  k.turn(SOURCE.x, FLOOR, SOURCE.z, [[2.4, 0, M.trim], [2.4, 0.3, M.trim], [1.7, 0.31, M.trim], [0.5, 0.34, M.metal], [0.4, 0.9, M.metal], [1.3, 1.5, M.metal], [1.35, 1.65, M.metal], [1.1, 1.6, M.metal], [0, 1.3, 0]], 0, 28);
  world.posts.push({ x: SOURCE.x, z: SOURCE.z, r: 1.6 });
  const flames: THREE.Mesh[] = [];
  LAMPS.forEach((l, i) => {
    const y = GROUND.at(l.x, l.z);
    k.turn(l.x, y, l.z, [[0.75, -0.6, M.trim], [0.75, 0.25, M.trim], [0.45, 0.4, M.trim], [0.26, 0.5, M.trim], [0.2, 1.6, M.trim], [0.3, 1.7, M.metal], [0.62, 2.05, M.metal], [0.66, 2.15, M.metal], [0.5, 2.1, M.metal], [0, 1.95, 0]], 0, 16);
    world.posts.push({ x: l.x, z: l.z, r: 0.55 });
    const f = flame(0.95);
    f.position.set(l.x, y + 2.0, l.z);
    flames.push(f);
    U.uFire.value[i + 1].set(l.x, y + 2.5, l.z, 0);
  });
  const source = flame(2.2), great = flame(5.5);
  source.position.set(SOURCE.x, FLOOR + 1.4, SOURCE.z);
  great.position.set(DRUM.x, DRUM.y + 1.8, DRUM.z);

  // beehive rocks: three shapes, turned and stretched
  const shapes = [1, 2, 3].map((seed) => {
    const g = new THREE.SphereGeometry(1, 150, 100), p = g.getAttribute('position') as THREE.BufferAttribute;
    // gullies run down from the top, split and get deeper; the head is blunt
    const crest = (u: number, v: number, o: number) => 1 - Math.abs(fbm(u, v, o, seed) * 2 - 1);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), up = Math.max(0, y), sx = Math.sin(a), cx = Math.cos(a);
      const big = 0.80 + 0.42 * fbm(sx * 1.4 + 5 * seed, cx * 1.4 + up * 1.1 + 5, 3, seed);
      const wind = (fbm(sx * 2 + 9, up * 3 + cx * 2, 3, seed + 5) - 0.5) * 1.6;
      const gully = crest(sx * 3.1 + 20 + wind, cx * 3.1 + up * 0.5 + 20, 3) * 0.20 + crest(sx * 8 + 40 + wind, cx * 8 + up * 1.3 + 40, 3) * 0.075;
      const ledge = 0.035 * Math.sin(up * 26 + fbm(sx * 2 + 3, cx * 2 + 3, 2, seed) * 14);
      const r = big * (1 - 0.40 * up ** 1.6) * (1.12 - gully * (1.25 - up) + ledge);
      p.setXYZ(i, x * r + up * 0.13 * Math.sin(seed * 2), y < 0 ? y * 0.3 : y * (0.84 + 0.30 * fbm(x * 2.4 + 7, z * 2.4 + 7, 4, seed)), z * r);
    }
    g.computeVertexNormals();
    const f = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { f[i * 4 + 2] = M.rock; f[i * 4 + 3] = seed * 0.21; }
    g.setAttribute('aFace', new THREE.BufferAttribute(f, 4));
    return g;
  });
  const rocks = shapes.map((g, s) => {
    const list = ROCKS.filter((_, i) => i % 3 === s), m = new THREE.InstancedMesh(g, mesh(g).material, list.length), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    list.forEach(([x, z, r, h], i) => { m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, GROUND.at(x, z) - 0.6, z), q.setFromAxisAngle(up, i * 1.9 + s), new THREE.Vector3(r, h, r))); world.posts.push({ x, z, r: r * 0.97 }); });
    m.frustumCulled = false;
    return m;
  });
  const dice = rng(19), pebble = new THREE.IcosahedronGeometry(1, 3), pp = pebble.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), r = 0.62 + 0.75 * fbm(x * 1.3 + 9, y * 1.3 + z * 1.1 + 9, 3, 3); pp.setXYZ(i, x * r, y * r * 0.72, z * r); }
  pebble.computeVertexNormals();
  const pf = new Float32Array(pp.count * 4); for (let i = 0; i < pp.count; i++) pf[i * 4 + 2] = M.rock;
  pebble.setAttribute('aFace', new THREE.BufferAttribute(pf, 4));
  const spots: THREE.Matrix4[] = [], turn = new THREE.Quaternion(), axis = new THREE.Vector3();
  for (let i = 0; i < 9000 && spots.length < 900; i++) {
    const x = 9 + dice() * 260, z = 60 - dice() * 400, size = 0.05 + dice() ** 7 * 1.3;
    // they lie in fields, not everywhere
    if (fbm(x * 0.03, z * 0.05, 3, 8) < 0.56 || Math.hypot(x - DRUM.x, z - DRUM.z) < DRUM.r + 3 || LAMPS.some((l) => Math.hypot(x - l.x, z - l.z) < 2.5)) continue;
    spots.push(new THREE.Matrix4().compose(new THREE.Vector3(x, GROUND.at(x, z) + size * 0.12, z), turn.setFromAxisAngle(axis.set(dice() - 0.5, 1, dice() - 0.5).normalize(), dice() * 6.3), new THREE.Vector3(size, size, size)));
    if (size > 0.45) world.posts.push({ x, z, r: size * 0.8 });
  }
  const stones = new THREE.InstancedMesh(pebble, mesh(pebble).material, spots.length);
  spots.forEach((q, i) => stones.setMatrixAt(i, q));
  stones.frustumCulled = false;
  const land = GROUND.geometry(), n = land.getAttribute('position').count, f = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) f[i * 4 + 2] = M.snow;
  land.setAttribute('aFace', new THREE.BufferAttribute(f, 4));
  return { world, casters: [mesh(k.geometry()), mesh(land), ...rocks, stones], rest: [source, great, ...flames], flames, great };
}

const robe = (() => {
  let made: { body: THREE.BufferGeometry; arms: THREE.BufferGeometry } | null = null;
  return () => made ??= {
    body: mergeGeometries([
      // the robe, and a mantle over it that falls from the shoulders down the back
      drape([ring(0, 0.03, 0.03, 0.30, 0.27), ring(0, 0.35, 0.02, 0.25, 0.22), ring(0, 0.8, 0.01, 0.205, 0.165), ring(0, 1.08, 0, 0.19, 0.145), ring(0, 1.32, 0, 0.20, 0.13)], 0.30, 9, 1, M.robe),
      drape([ring(0, 0.16, 0.115, 0.285, 0.215), ring(0, 0.55, 0.085, 0.265, 0.19), ring(0, 0.95, 0.045, 0.25, 0.165), ring(0, 1.22, 0.02, 0.243, 0.142), ring(0, 1.36, 0.012, 0.215, 0.118), ring(0, 1.435, 0.012, 0.125, 0.098), ring(0, 1.48, 0.015, 0.088, 0.088)], 0.30, 7, 4, M.robe),
      // the hood: loose cloth around a head, open at the front
      drape([ring(0, 1.33, 0.012, 0.15, 0.085), ring(0, 1.36, 0.025, 0.19, 0.135), ring(0, 1.44, 0.035, 0.142, 0.13), ring(0, 1.54, 0.035, 0.120, 0.132), ring(0, 1.65, 0.028, 0.118, 0.138), ring(0, 1.745, 0.034, 0.094, 0.116), ring(0, 1.79, 0.045, 0.045, 0.06), ring(0, 1.80, 0.05, 0.004, 0.005)], 0.22, 5, 9, M.robe),
      loft([ring(0, 1.51, -0.05, 0.05, 0.055), ring(0, 1.60, -0.045, 0.066, 0.072), ring(0, 1.70, -0.035, 0.062, 0.07)], M.face, 14),
      ...[-1, 1].map((s) => loft([ring(s * 0.09, 0.04, 0.03, 0.042, 0.05), ring(s * 0.095, 0.03, -0.2, 0.038, 0.03)], M.face, 10)),
    ])!,
    arms: mergeGeometries([-1, 1].flatMap((s) => [
      // wide sleeves meet in front
      drape([ring(s * 0.055, 0.98, -0.27, 0.07, 0.10), ring(s * 0.13, 1.02, -0.20, 0.07, 0.085), ring(s * 0.215, 1.09, -0.06, 0.066, 0.07), ring(s * 0.215, 1.22, 0.0, 0.066, 0.07), ring(s * 0.165, 1.33, 0.01, 0.06, 0.065)], 0.35, 4, 12 + s, M.robe),
      loft([ring(s * 0.06, 1.03, -0.26, 0.026, 0.03), ring(s * 0.025, 1.045, -0.36, 0.034, 0.02), ring(s * 0.012, 1.05, -0.42, 0.02, 0.012)], M.face, 9),
    ]))!,
  };
})();

/** Somebody in a long robe, hood up. Faces -z. */
export class Robed {
  readonly group = new THREE.Group();
  readonly pos = new THREE.Vector3();
  yaw = 0;
  phase = 0;
  private body: THREE.Mesh;
  private arms: THREE.Mesh;
  private stride = 0;
  constructor() {
    this.body = mesh(robe().body);
    this.arms = mesh(robe().arms);
    this.group.add(this.body, this.arms);
  }
  update(dt: number, speed: number, ground = true): boolean {
    const k = 1 - Math.exp(-8 * dt), was = Math.floor(this.phase / Math.PI);
    this.stride += (Math.min(1, speed / 2.5) - this.stride) * k;
    if (ground) this.phase += dt * speed * 2.6;
    const s = Math.sin(this.phase);
    this.body.rotation.set(-0.05 * this.stride, s * 0.07 * this.stride, s * 0.022 * this.stride);
    this.arms.rotation.y = -s * 0.03 * this.stride;
    this.group.position.set(this.pos.x, this.pos.y + Math.abs(Math.cos(this.phase)) * 0.03 * this.stride, this.pos.z);
    this.group.rotation.y = this.yaw;
    return ground && speed > 0.4 && Math.floor(this.phase / Math.PI) !== was;
  }
}
