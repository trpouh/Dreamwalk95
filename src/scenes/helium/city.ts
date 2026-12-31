import * as THREE from 'three';
import { fbm, rng } from '../../core/noise';
import { Ink, K, domeMaterial, signMaterial } from './ink';
import { CROSS_X, DECK_HALF, DECK_Y, DECK_Z, LOW, PLAZAS, PLAZA_BOX, STATIONS, plazaEdge } from './layout';
import { CityWorld } from './world';

/** Builds the city: the causeway and landmarks by hand, the thousands of blocks between them by dice. */

type Profile = readonly (readonly [number, number, number?])[];
/** The door in the dome of the garden, and the garden itself. */
export const GARDEN = { x: LOW.x + 16, z: LOW.z - 250, y: 104, r: 33 };

class Site {
  readonly ink = new Ink();
  readonly world = new CityWorld();
  /** Ground that is taken: x, z, half sizes. */
  readonly taken: [number, number, number, number][] = [];

  keep(x: number, z: number, hx: number, hz = hx): void { this.taken.push([x, z, hx, hz]); }
  free(x: number, z: number, h: number): boolean {
    return !this.taken.some(([a, b, u, v]) => Math.abs(x - a) < u + h && Math.abs(z - b) < v + h);
  }
  /** A solid box, centred on x and z, optionally narrowing towards the top. */
  block(x: number, z: number, w: number, d: number, y0: number, y1: number, kind: number, seed: number, o: { ix?: number; iz?: number; under?: boolean; top?: number } = {}): void {
    this.ink.box(x - w / 2, y0, z - d / 2, x + w / 2, y1, z + d / 2, kind, seed, o);
    const ix = o.ix ?? 0, iz = o.iz ?? 0, n = ix || iz ? Math.max(2, Math.ceil(Math.max(ix, iz) / 4)) : 1;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      this.world.box(x - w / 2 + ix * t, i ? y0 + (y1 - y0) * t : y0, z - d / 2 + iz * t, x + w / 2 - ix * t, y0 + ((y1 - y0) * (i + 1)) / n, z + d / 2 - iz * t);
    }
  }
  /** A solid turned shape. */
  turn(x: number, y: number, z: number, profile: Profile, seed = 0, segs = 40): void {
    this.ink.turn(x, y, z, profile, seed, segs);
    for (let j = 0; j + 1 < profile.length; j++) {
      const [r0, h0] = profile[j], [r1, h1] = profile[j + 1];
      if (h1 - h0 < 0.05) continue;
      const n = Math.max(1, Math.ceil(Math.min(h1 - h0, Math.abs(r1 - r0)) / 2.5));
      for (let i = 0; i < n; i++) {
        const r = r0 + ((r1 - r0) * (i + 0.5)) / n;
        if (r > 0.3) this.world.cylinder(x, z, r, y + h0 + ((h1 - h0) * i) / n, y + h0 + ((h1 - h0) * (i + 1)) / n);
      }
    }
  }
  mast(x: number, z: number, y: number, h: number, seed: number): void {
    this.block(x, z, 1.6, 1.6, y, y + h * 0.55, K.tower, seed);
    this.block(x, z, 0.6, 0.6, y + h * 0.55, y + h, K.tower, seed);
    this.ink.box(x - 0.5, y + h, z - 0.5, x + 0.5, y + h + 1, z + 0.5, K.glow, 0.6);
  }
}

/* ---------------- the causeway ---------------- */

function causeway(s: Site): void {
  const { ink, world } = s, H = DECK_HALF, B = PLAZA_BOX;
  /** A straight stretch between two points on an axis. */
  const strip = (axis: 'x' | 'z', a: number, b: number, plazaZ: number, radius: number) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const pts: [number, number][] = axis === 'z' ? [[-H, hi], [H, hi], [H, lo], [-H, lo]] : [[lo, H], [hi, H], [hi, -H], [lo, -H]];
    ink.floor(pts, DECK_Y, plazaZ, radius);
    for (const k of [-1, 1]) {
      const e = k * (H - 0.7);
      if (axis === 'z') {
        ink.box(e - 0.7, DECK_Y - 9, lo, e + 0.7, DECK_Y + 1.1, hi, K.armour, 0.2);
        world.box(e - 0.7, DECK_Y - 9, lo, e + 0.7, DECK_Y + 1.1, hi);
      } else {
        ink.box(lo, DECK_Y - 9, e - 0.7, hi, DECK_Y + 1.1, e + 0.7, K.armour, 0.2);
        world.box(lo, DECK_Y - 9, e - 0.7, hi, DECK_Y + 1.1, e + 0.7);
      }
    }
    if (axis === 'z') { world.box(-H, DECK_Y - 9, lo, H, DECK_Y, hi); ink.quad([-H, DECK_Y - 9, lo], [H, DECK_Y - 9, lo], [H, DECK_Y - 9, hi], [-H, DECK_Y - 9, hi], K.recess, 0); }
    else { world.box(lo, DECK_Y - 9, -H, hi, DECK_Y, H); ink.quad([lo, DECK_Y - 9, -H], [hi, DECK_Y - 9, -H], [hi, DECK_Y - 9, H], [lo, DECK_Y - 9, H], K.recess, 0); }
    // it stands on broad piers
    for (let t = lo + 55; t < hi - 20; t += 110) {
      if (axis === 'z') s.block(0, t, 40, 16, 0, DECK_Y - 9, K.block, t * 0.013);
      else s.block(t, 0, 16, 40, 0, DECK_Y - 9, K.block, t * 0.013);
    }
  };
  let z = DECK_Z[0];
  PLAZAS.forEach((p, n) => {
    strip('z', z, p.z + B, p.z, p.r);
    z = p.z - B;
    if (p.cross) { strip('x', B, CROSS_X, p.z, p.r); strip('x', -CROSS_X, -B, p.z, p.r); }
    // the flared part, as rays from the middle to the edge
    const rim: [number, number][] = [], open: boolean[] = [];
    const angles: number[] = [];
    for (let i = 0; i < 288; i++) angles.push((i / 288) * Math.PI * 2);
    for (const [a, b] of [[H, B], [-H, B], [H, -B], [-H, -B], ...(p.cross ? [[B, H], [B, -H], [-B, H], [-B, -H]] : [])]) angles.push((Math.atan2(a, b) + Math.PI * 2) % (Math.PI * 2));
    angles.sort((a, b) => a - b);
    for (const a of angles) {
      const u = Math.sin(a), v = Math.cos(a), max = B / Math.max(Math.abs(u), Math.abs(v));
      let r = p.r * 0.8;
      while (r < max && plazaEdge(u * r, v * r, p.r, p.cross) < 0) r += 0.5;
      open.push(r >= max);
      r = Math.min(r, max);
      rim.push([u * r, p.z + v * r]);
    }
    rim.forEach(([x0, z0], i) => {
      const k = (i + 1) % rim.length, [x1, z1] = rim[k];
      if (Math.hypot(x1 - x0, z1 - z0) < 0.01) return;
      ink.floor([[0, p.z], [x0, z0], [x1, z1]], DECK_Y, p.z, p.r);
      ink.quad([0, DECK_Y - 9, p.z], [0, DECK_Y - 9, p.z], [x1, DECK_Y - 9, z1], [x0, DECK_Y - 9, z0], K.recess, 0);
      if (open[i] && open[k]) return;
      const w = 0.985, a = [x0 * w, p.z + (z0 - p.z) * w] as const, b = [x1 * w, p.z + (z1 - p.z) * w] as const;
      ink.quad([x0, DECK_Y - 9, z0], [x1, DECK_Y - 9, z1], [x1, DECK_Y + 1.1, z1], [x0, DECK_Y + 1.1, z0], K.armour, 0.2);
      ink.quad([b[0], DECK_Y, b[1]], [a[0], DECK_Y, a[1]], [a[0], DECK_Y + 1.1, a[1]], [b[0], DECK_Y + 1.1, b[1]], K.armour, 0.2);
      ink.quad([x0, DECK_Y + 1.1, z0], [x1, DECK_Y + 1.1, z1], [b[0], DECK_Y + 1.1, b[1]], [a[0], DECK_Y + 1.1, a[1]], K.armour, 0.2);
    });
    s.keep(0, p.z, B, B);
    // the round hall in the middle, low and stepped
    const k = p.r / 96;
    s.turn(0, DECK_Y, p.z, [[60 * k, 0, K.armour], [58 * k, 2, K.armour], [50 * k, 2.2, K.recess], [48 * k, 5, K.armour], [46 * k, 5, K.armour], [44 * k, 9, K.band], [44 * k, 13, K.armour], [48 * k, 14.5, K.armour], [44 * k, 17, K.armour], [34 * k, 18, K.band], [34 * k, 21.5, K.armour], [36 * k, 22.5, K.armour], [33 * k, 25, K.armour], [14 * k, 25.2, K.armour], [12 * k, 26, K.armour], [0, 26, 0]], n * 0.3, 72);
    s.turn(0, 0, p.z, [[42, 0, K.block], [42, DECK_Y - 9, 0]], 0.4 + n * 0.1, 36);
  });
  strip('z', z, DECK_Z[1], PLAZAS[2].z, PLAZAS[2].r);
  s.keep(0, (DECK_Z[0] + DECK_Z[1]) / 2, H + 6, (DECK_Z[0] - DECK_Z[1]) / 2 + 10);
  s.keep(0, 0, CROSS_X + 10, H + 6);
  // ramps of light along both ends
  s.block(0, DECK_Z[1] - 40, 130, 80, 0, DECK_Y + 24, K.armour, 0.7, { ix: 26, iz: 14 });
  s.block(0, DECK_Z[0] + 30, 110, 60, 0, DECK_Y + 16, K.armour, 0.3, { ix: 18, iz: 10 });
}

/* ---------------- landmarks ---------------- */

/** A slab whose lit side curves over into the roof. */
function slab(s: Site, x: number, z: number, w: number, d: number, h: number, seed: number): void {
  const N = 9, r = w * 0.55, pts: [number, number][] = [];
  for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI / 2; pts.push([x - w / 2 + r - Math.cos(a) * r, h - r * 1.7 + Math.sin(a) * r * 1.7]); }
  const z0 = z - d / 2, z1 = z + d / 2, x1 = x + w / 2;
  s.ink.box(x - w / 2, 0, z0, x1, h - r * 1.7, z1, K.tower, seed);
  for (let i = 0; i < N; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    s.ink.quad([ax, ay, z0], [ax, ay, z1], [bx, by, z1], [bx, by, z0], K.tower, seed + 0.41);
    s.ink.quad([ax, ay, z1], [x1, ay, z1], [x1, by, z1], [bx, by, z1], K.recess, seed);
    s.ink.quad([x1, ay, z0], [ax, ay, z0], [bx, by, z0], [x1, by, z0], K.recess, seed);
    s.world.box(ax, ay, z0, x1, by, z1);
  }
  s.ink.quad([x1, h - r * 1.7, z1], [x1, h - r * 1.7, z0], [x1, h, z0], [x1, h, z1], K.tower, seed);
  s.ink.quad([pts[N][0], h, z1], [x1, h, z1], [x1, h, z0], [pts[N][0], h, z0], K.armour, seed);
  s.world.box(x - w / 2, 0, z0, x1, h - r * 1.7, z1);
  s.mast(x + w * 0.2, z, h, 34, seed);
}

/** A mountain of a building: terraces, each a little smaller. */
function mountain(s: Site, x: number, z: number, w: number, d: number, h: number, steps: number, seed: number): void {
  for (let i = 0; i < steps; i++) {
    const t = i / steps, k = 1 - t * 0.5;
    s.block(x, z, w * k, d * k, h * t, h * (i + 1) / steps, i % 2 ? K.armour : K.block, seed + i * 0.1, { ix: w * 0.03, iz: d * 0.03 });
  }
  s.keep(x, z, w / 2 + 4, d / 2 + 4);
}

/** A needle: a few shafts of different height leaning on each other. */
function needle(s: Site, x: number, z: number, w: number, h: number, seed: number): void {
  s.block(x, z, w * 1.9, w * 1.9, 0, h * 0.13, K.block, seed, { ix: w * 0.2, iz: w * 0.2 });
  s.block(x, z, w, w, h * 0.13, h, K.tower, seed + 0.1);
  s.block(x - w * 0.62, z + w * 0.1, w * 0.45, w * 0.7, 0, h * 0.72, K.tower, seed + 0.2);
  s.block(x + w * 0.6, z - w * 0.1, w * 0.4, w * 0.6, 0, h * 0.55, K.tower, seed + 0.3);
  s.block(x, z, w * 0.55, w * 0.55, h, h * 1.09, K.tower, seed + 0.4);
  s.mast(x, z, h * 1.09, h * 0.16, seed);
  s.keep(x, z, w + 4);
}

function high(s: Site): void {
  // the frame of the first picture
  mountain(s, -330, 95, 150, 110, 62, 4, 0.31);
  s.block(-330, 95, 56, 50, 60, 300, K.tower, 0.12);
  s.block(-364, 95, 14, 40, 60, 205, K.tower, 0.42);
  s.block(-330, 95, 62, 54, 300, 328, K.armour, 0.22, { ix: 9, iz: 6 });
  s.mast(-322, 95, 328, 60, 0.5);
  mountain(s, 330, 110, 190, 120, 84, 5, 0.67);
  slab(s, 330, 110, 66, 62, 390, 0.83);
  // two needles held together by a slanting bridge
  needle(s, -310, -610, 26, 360, 0.21);
  needle(s, -215, -640, 22, 285, 0.71);
  s.ink.hull([[-629, 150, 158, 4, 4], [-625, 150, 158, 4, 4]], K.armour, 0);
  s.block(-262, -626, 74, 9, 148, 157, K.block, 0.6, { under: true });
  mountain(s, -240, -480, 170, 130, 96, 5, 0.17);
  // the one that leaves the picture at the top
  mountain(s, 330, -520, 240, 190, 150, 6, 0.53);
  for (const [dx, w, h] of [[-26, 20, 860], [0, 16, 930], [25, 22, 800]]) s.block(330 + dx, -520, w, 30, 148, h, K.tower, 0.2 + w * 0.01);
  s.mast(330, -520, 930, 50, 0.1);
  needle(s, 180, -640, 24, 350, 0.37);
  needle(s, 226, -790, 16, 210, 0.57);
  needle(s, 520, -760, 22, 300, 0.87);
  needle(s, -470, -1050, 20, 230, 0.47);
  needle(s, 130, -1250, 18, 260, 0.27);
  needle(s, -160, -1400, 22, 330, 0.97);
  needle(s, 260, -2050, 30, 420, 0.63);
  mountain(s, -330, -1650, 210, 180, 130, 6, 0.77);
  mountain(s, 700, -1350, 260, 200, 170, 7, 0.07);
  mountain(s, -1050, -350, 230, 190, 120, 5, 0.93);
  slab(s, 1050, -900, 70, 60, 420, 0.13);
  s.keep(1050, -900, 44);
  slab(s, -900, -1500, 60, 60, 360, 0.43);
  s.keep(-900, -1500, 40);
  mountain(s, 210, 520, 150, 170, 74, 4, 0.03);
  needle(s, 560, 520, 24, 310, 0.33);
}

/** The neighbourhood of the second picture. Returns the glass over the garden. */
function low(s: Site): THREE.Object3D[] {
  const { x: X, y: Y, z: Z } = LOW;
  s.keep(X, Z - 40, 190, 230);
  // the hangar deck and the footbridge that leads to it
  s.block(X, Z, 76, 52, 0, Y - 4, K.block, 0.44, { ix: 6, iz: 6 });
  s.block(X, Z, 80, 56, Y - 4, Y, K.armour, 0.24, { under: true, top: K.armour });
  s.block(X, Z + 71, 9, 86, Y - 3, Y, K.armour, 0.14, { under: true });
  for (const k of [-1, 1]) {
    s.block(X + k * 4.3, Z + 71, 0.4, 86, Y, Y + 1.1, K.armour, 0.34);
    s.block(X + k * 39.7, Z, 0.6, 56, Y, Y + 0.95, K.armour, 0.34);
    s.block(X + k * 22.3, Z + 27.7, 35.4, 0.6, Y, Y + 0.95, K.armour, 0.34);
    for (let i = 0; i < 6; i++) s.ink.box(X + k * 4.0 - 0.1, Y + 0.25, Z + 34 + i * 14, X + k * 4.0 + 0.1, Y + 0.45, Z + 36 + i * 14, K.glow, 0.3);
    for (let i = 0; i < 5; i++) s.ink.box(X + k * 38.6 - 0.35, Y, Z - 25 + i * 12.5, X + k * 38.6 + 0.35, Y + 0.12, Z - 24 + i * 12.5, K.glow, 0.1);
  }
  // the building behind you
  s.block(X, Z + 142, 120, 56, 0, 96, K.block, 0.54, { iz: 4 });
  s.block(X, Z + 112.5, 13, 5, Y - 3, Y + 8, K.armour, 0.64);
  s.ink.quad([X - 3, Y, Z + 109.9], [X + 3, Y, Z + 109.9], [X + 3, Y + 4.4, Z + 109.9], [X - 3, Y + 4.4, Z + 109.9], K.recess, 0);
  s.ink.quad([X + 2, Y, Z + 109.85], [X - 2, Y, Z + 109.85], [X - 2, Y + 3.6, Z + 109.85], [X + 2, Y + 3.6, Z + 109.85], K.glow, 0.35);

  // the enclosed bridge across the view
  s.block(X - 6, Z - 92, 250, 13, 15, 24, K.armour, 0.74, { under: true, iz: 2 });
  s.ink.box(X - 128, 18, Z - 85.4, X + 116, 20.5, Z - 84.9, K.band, 0.2);
  for (const k of [-100, -35, 40, 95]) s.block(X + k, Z - 92, 9, 10, 0, 15, K.block, k * 0.01);
  // armoured domes on the right
  const dome = (x: number, z: number, k: number, seed: number) => s.turn(x, 0, z, [[30 * k, 0, K.block], [30 * k, 9 * k, K.armour], [38 * k, 13 * k, K.armour], [39 * k, 17 * k, K.armour], [31 * k, 20 * k, K.band], [30 * k, 23.5 * k, K.armour], [33 * k, 24.5 * k, K.armour], [29 * k, 31 * k, K.armour], [22 * k, 37 * k, K.armour], [12 * k, 41 * k, K.armour], [9 * k, 41.2 * k, K.recess], [9 * k, 43 * k, K.armour], [6 * k, 44.5 * k, K.armour], [0, 44.5 * k, 0]], seed, 56);
  dome(X + 128, Z - 110, 1, 0.15);
  dome(X + 176, Z - 205, 1.35, 0.55);
  // saucers on stems
  const saucer = (x: number, z: number, r: number, h: number, seed: number, garden = false) => {
    const w = r * 0.32;
    s.turn(x, 0, z, [[w * 1.7, 0, K.block], [w * 1.5, h * 0.16, K.armour], [w, h * 0.2, K.tower], [w, h * 0.68, K.armour], [w * 1.5, h * 0.75, K.armour], [r * 0.8, h * 0.86, K.armour], [r * 0.96, h * 0.9, K.band], [r * 0.98, h * 0.9 + 3.6, K.armour], [r * 1.06, h * 0.9 + 5, K.armour], [r, h - 0.4, K.armour], [garden ? GARDEN.r + 2 : r * 0.55, h, garden ? K.armour : K.armour], ...(garden ? [[0, h, 0] as const] : [[r * 0.5, h + 0.2, K.band] as const, [r * 0.5, h + 3.6, K.armour] as const, [r * 0.3, h + 6, K.armour] as const, [0, h + 6, 0] as const])], seed, 64);
    if (!garden) s.mast(x, z, h + 6, r * 0.6, seed);
  };
  saucer(X - 118, Z - 128, 62, 128, 0.25);
  saucer(X - 96, Z - 232, 44, 88, 0.45);
  saucer(X - 40, Z - 330, 24, 76, 0.85);
  saucer(GARDEN.x, GARDEN.z, 42, GARDEN.y, 0.65, true);
  s.block(X - 40, Z - 285, 74, 8, 66, 71, K.band, 0.3, { under: true });
  // a ball on a column, a small pod, slabs behind
  s.turn(X - 52, 0, Z - 200, [[8, 0, K.tower], [8, 44, K.armour], [11, 48, K.armour], [15, 53, K.armour], [16.5, 59, K.recess], [16.5, 60.5, K.armour], [15, 67, K.armour], [11, 72, K.armour], [5, 75, K.armour], [0, 75.6, 0]], 0.35, 40);
  s.turn(X + 34, 0, Z - 142, [[3, 0, K.tower], [3, 20, K.armour], [12, 33, K.armour], [15, 34, K.band], [15, 37.5, K.armour], [15.5, 38.5, K.armour], [8, 42, K.armour], [0, 42.4, 0]], 0.95, 36);
  needle(s, X + 74, Z - 330, 22, 250, 0.61);
  s.block(X + 150, Z - 330, 40, 40, 0, 400, K.tower, 0.19);
  s.block(X + 118, Z - 322, 26, 36, 0, 330, K.tower, 0.59);
  s.keep(X + 140, Z - 330, 44);
  s.block(X - 92, Z - 40, 62, 48, 0, 58, K.block, 0.29, { ix: 7 });
  s.block(X - 92, Z + 40, 56, 60, 0, 36, K.block, 0.79, { ix: 5, iz: 3 });
  s.block(X + 98, Z + 44, 66, 70, 0, 44, K.block, 0.09, { ix: 9, iz: 4 });

  // the garden under glass: a wall you can only pass at the door
  const G = GARDEN, glass = new THREE.Mesh(new THREE.SphereGeometry(G.r, 64, 24, 0.14, Math.PI * 2 - 0.28, 0, Math.PI / 2), domeMaterial);
  // the gap of the sphere faces +z, towards the hangar
  glass.rotation.y = Math.PI / 2;
  glass.position.set(G.x, G.y, G.z);
  glass.renderOrder = 5;
  glass.frustumCulled = false;
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    if (Math.min(a, Math.PI * 2 - a) < 0.13) continue;
    s.world.cylinder(G.x + Math.sin(a) * G.r, G.z + Math.cos(a) * G.r, 1.2, G.y, G.y + 5);
  }
  s.turn(G.x, G.y, G.z, [[G.r - 3, 0, K.armour], [G.r - 3, 0.35, K.green], [6, 0.7, K.armour], [6, 1.1, K.recess], [5, 1.1, K.recess], [5, 0.8, K.recess], [0, 0.8, 0]], 0.2, 56);
  const dice = rng(41);
  for (let i = 0; i < 26; i++) {
    const a = dice() * Math.PI * 2, r = 10 + dice() * 17, h = 3 + dice() * 5, k = 1 + dice() * 1.1;
    if (Math.min(a, Math.PI * 2 - a) < 0.3) continue;
    const x = G.x + Math.sin(a) * r, z = G.z + Math.cos(a) * r;
    s.ink.turn(x, G.y + 0.4, z, [[0.22, 0, K.recess], [0.14, h * 0.5, 0]], 0, 6);
    s.world.cylinder(x, z, 0.35, G.y, G.y + h * 0.5);
    s.ink.turn(x, G.y + 0.4 + h * 0.4, z, [[0.3, 0, K.green], [k, h * 0.2, K.green], [k * 0.9, h * 0.35, K.green], [k * 0.3, h * 0.6, K.green], [0, h * 0.62, 0]], dice(), 9);
  }
  // a path from the door, and water in the basin
  s.ink.box(G.x - 1.6, G.y, G.z + 5.6, G.x + 1.6, G.y + 0.74, G.z + G.r - 1.5, K.armour, 0.5);
  s.world.box(G.x - 1.6, G.y, G.z + 5.6, G.x + 1.6, G.y + 0.74, G.z + G.r - 1.5);
  s.ink.turn(G.x, G.y + 0.98, G.z, [[5, 0, K.glass], [0, 0.01, 0]], 0, 40);
  for (const k of [-1, 1]) s.block(G.x + k * 9, G.z + 4, 0.8, 3, G.y + 0.4, G.y + 1.05, K.armour, 0.2);
  return [glass];
}

/** Low blocks in the corners beside the plazas, below the deck. */
function corners(s: Site): void {
  const dice = rng(23);
  for (const p of PLAZAS) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    const x = i * 44 + (dice() - 0.5) * 10, z = j * 44 + (dice() - 0.5) * 10, w = 22 + dice() * 14, d = 22 + dice() * 14, h = 14 + dice() * 32, seed = dice();
    if (plazaEdge(x, z, p.r, p.cross) < 28) continue;
    s.block(x, p.z + z, w, d, 0, h, seed > 0.7 ? K.armour : K.block, seed);
    for (let q = 0; q < 3; q++) s.block(x + (dice() - 0.5) * w * 0.5, p.z + z + (dice() - 0.5) * d * 0.5, 4 + dice() * 8, 4 + dice() * 8, h, h + 1 + dice() * 5, K.armour, seed + q * 0.2);
  }
}

/** Everything else. */
function filling(s: Site): void {
  const dice = rng(95), P = 58;
  for (const t of STATIONS) s.keep(t.x, t.z, 24);
  for (let i = -46; i <= 46; i++) for (let j = -46; j <= 46; j++) {
    const x = i * P + (dice() - 0.5) * 8, z = j * P + (dice() - 0.5) * 8, out = Math.hypot(x, z);
    const a = dice(), b = dice(), c = dice(), seed = dice();
    if (out > 2640) continue;
    const dense = fbm(x / 420 + 40, z / 420 + 40, 3, 5), near = Math.hypot(x - LOW.x, z - LOW.z) < 520 || out < 1000;
    const w = 26 + a * 24, d = 26 + b * 24;
    if (!s.free(x, z, Math.max(w, d) / 2)) {
      // squeeze something small in where a big one doesn't fit
      if (s.free(x, z, 9) && c < 0.75) s.block(x, z, 16, 16, 0, 8 + a * 24, K.block, seed);
      continue;
    }
    const h = 9 + dense * 34 + c * c * 34;
    if (out > 1500 && a > 0.78) continue;
    if (c > 0.968) { needle(s, x, z, 11 + a * 10, 130 + b * 190, seed); continue; }
    if (c > 0.94) {
      const k = 0.5 + a * 0.5, H = 50 + b * 60;
      s.turn(x, 0, z, [[9 * k, 0, K.tower], [8 * k, H * 0.8, K.armour], [26 * k, H * 0.9, K.band], [27 * k, H * 0.9 + 3.5, K.armour], [28 * k, H, K.armour], [13 * k, H + 3, K.armour], [0, H + 3.4, 0]], seed, 28);
      continue;
    }
    s.block(x, z, w, d, 0, h, a > 0.72 ? K.armour : K.block, seed, a > 0.5 ? { ix: w * 0.1 * b, iz: d * 0.1 * a } : {});
    // clutter on the roofs, which is most of what you see from above
    const n = near ? 4 : 2;
    for (let q = 0; q < n; q++) {
      const u = 4 + dice() * w * 0.38, v = 4 + dice() * d * 0.38, e = 1.2 + dice() * dice() * 14;
      const ox = (dice() - 0.5) * (w * 0.75 - u), oz = (dice() - 0.5) * (d * 0.75 - v);
      s.block(x + ox, z + oz, u, v, h, h + e, e > 6 ? K.block : K.armour, seed + q * 0.21);
    }
    if (near && b > 0.86) s.mast(x + w * 0.25, z - d * 0.2, h, 12 + a * 26, seed);
    if (dice() > 0.7) s.ink.box(x - w * 0.4, h, z + d * 0.38, x - w * 0.4 + 0.7, h + 0.7, z + d * 0.38 + 0.7, K.glow, dice());
    // galleries from one block to the next
    if (near && c > 0.4 && c < 0.5) s.block(x + P / 2, z, P, 5, h * 0.45, h * 0.45 + 4, K.band, seed, { under: true });
  }
}

/* ---------------- signs ---------------- */

const canvasTexture = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
};

/** Letters of a script nobody can read. */
function glyphs(): THREE.Texture {
  return canvasTexture(128, 1024, (g) => {
    const dice = rng(7);
    g.strokeStyle = '#0c0e12';
    g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const y = 30 + i * 108;
      for (let k = 0; k < 4; k++) {
        g.lineWidth = 7 + dice() * 5;
        g.beginPath();
        const x0 = 24 + dice() * 80, y0 = y + dice() * 70, flat = dice() < 0.55;
        g.moveTo(x0, y0);
        g.lineTo(flat ? 24 + dice() * 80 : x0 + (dice() - 0.5) * 12, flat ? y0 + (dice() - 0.5) * 10 : y + dice() * 76);
        g.stroke();
      }
    }
  });
}

/** The pump towers: a pad, a halo to fly into, and a sign you can see from afar. */
function stations(s: Site): THREE.Object3D[] {
  const text = canvasTexture(128, 768, (g) => {
    g.fillStyle = '#0a0f1c';
    g.fillRect(0, 0, 128, 768);
    g.strokeStyle = g.fillStyle = '#8fe4ff';
    g.lineWidth = 6;
    g.strokeRect(9, 9, 110, 750);
    g.font = 'bold 104px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    [...'HELIUM'].forEach((c, i) => g.fillText(c, 64, 82 + i * 121));
  });
  const mat = signMaterial(text, 1), out: THREE.Object3D[] = [];
  STATIONS.forEach((t, i) => {
    s.turn(t.x, 0, t.z, [[10, 0, K.block], [8, 8, K.tower], [4.5, 14, K.tower], [4.5, t.y - 7, K.armour], [11, t.y - 2.5, K.band], [12, t.y - 0.6, K.armour], [12, t.y, K.armour], [7, t.y, K.glow], [6.6, t.y + 0.02, K.armour], [0, t.y + 0.02, 0]], i * 0.13 + 0.05, 40);
    // the halo and the three arms that hold it
    s.ink.turn(t.x, t.y + 9, t.z, [[15.4, -0.6, K.glow], [16.6, -0.6, K.armour], [16.6, 0.9, K.armour], [15.4, 0.9, K.glow], [15.4, -0.6, 0]], 0.1 - 3 * 0.17 + 1, 48);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5, x = t.x + Math.sin(a) * 16, z = t.z + Math.cos(a) * 16;
      s.block(x, z, 1.1, 1.1, t.y - 2, t.y + 9, K.armour, 0.3);
      s.ink.box(Math.min(x, t.x + Math.sin(a) * 9) - 0.4, t.y - 2.6, Math.min(z, t.z + Math.cos(a) * 9) - 0.4, Math.max(x, t.x + Math.sin(a) * 9) + 0.4, t.y - 1.8, Math.max(z, t.z + Math.cos(a) * 9) + 0.4, K.armour, 0.3, { under: true });
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 32.4), mat);
    sign.position.set(t.x, t.y + 32, t.z - 16.2);
    s.block(t.x, t.z - 17.2, 1, 1, t.y - 3, t.y + 49, K.armour, 0.3);
    s.ink.box(t.x - 1, t.y - 3, t.z - 17.6, t.x + 1, t.y - 2, t.z - 8, K.armour, 0.3, { under: true });
    sign.frustumCulled = false;
    out.push(sign);
  });
  return out;
}

export function buildCity(): { world: CityWorld; objects: THREE.Object3D[] } {
  const s = new Site(), objects: THREE.Object3D[] = [];
  causeway(s);
  high(s);
  objects.push(...low(s), ...stations(s));
  corners(s);
  filling(s);
  const marks = signMaterial(glyphs(), 0);
  for (const [x, y, z, w, h] of [[LOW.x + 118 - 13.1, 200, LOW.z - 322, 13, 104], [330 - 33.1, 200, 110, 14, 112]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), marks);
    m.position.set(x, y, z);
    m.rotation.y = -Math.PI / 2;
    m.frustumCulled = false;
    objects.push(m);
  }
  objects.push(s.ink.mesh());
  return { world: s.world, objects };
}
