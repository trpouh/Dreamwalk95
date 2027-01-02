import * as THREE from 'three';
import { clamp, fbm, rng, smoothstep } from '../../core/noise';
import type { PlayerWorld } from '../../core/player';
import { ENDS, RING, SLAB, START, foot, stream, wide } from './layout';

/** The shape of the valley, as a mesh, as a texture for what grows on it, and for the feet. */

/** Where the floor lies along the valley. */
const fall = (z: number) => 0.036 * Math.max(0, z - RING.z) * smoothstep(0, 20, z - RING.z) - 0.006 * Math.max(0, RING.z - z);
/** The stream's surface when it rains; the bed is half a metre deeper. */
export const level = (z: number): number => fall(z) - 0.14;

export function height(x: number, z: number): number {
  const s = x < 0 ? -1 : 1, a = Math.abs(x), d = a - foot(z, s), far = smoothstep(0, 14, d);
  let y = fall(z) + 0.0045 * a * a * Math.min(1, 22 / (a + 1e-3));
  // humps of moss, then the slopes: soft on the left, in steps of rock on the right
  y += (fbm(x * 0.16 + 40, z * 0.16 + 40, 3, 3) - 0.5) * 1.5 * smoothstep(1, 9, a) + (fbm(x * 0.6 + 9, z * 0.6 + 9, 3, 8) - 0.5) * 0.34;
  const e = Math.max(0, d + 3), up = (e * e) / (e + 5) * (s < 0 ? 0.80 : 0.92) + Math.max(0, d - (s < 0 ? 12 : 9)) * 1.9;
  y += up + (fbm(x * 0.05 + 70, z * 0.055 + 20, 4, 5) - 0.5) * (4 + 11 * far) * smoothstep(-2, 9, d);
  if (s > 0) { const q = y * 0.30 - z * 0.17 + fbm(x * 0.09, z * 0.09, 3, 15) * 2.2; y += far * (Math.abs((q % 1 + 1) % 1 - 0.5) - 0.25) * 4.4; }
  y += far * (fbm(x * 0.35, z * 0.35, 3, 21) - 0.5) * 2.4;
  // a low hill to look from
  y += 2.3 * Math.exp(-(((x - START.x) / 6.5) ** 2) - ((z - START.z - 1.2) / 6) ** 2);
  // level ground under the slab
  const under = Math.hypot(x - SLAB.x, z - SLAB.z); y += (fall(z) + 0.9 - y) * (1 - smoothstep(3.2, 6.5, under));
  // the bed of the stream
  const w = wide(z), b = Math.abs(x - stream(z)), ragged = (fbm(x * 0.8 + 5, z * 0.8 + 5, 3, 31) - 0.5) * 1.3;
  const bed = level(z) - 0.36 + (fbm(x * 0.9, z * 0.9, 3, 33) - 0.5) * 1.7;
  return y + (Math.min(y, bed) - y) * (1 - smoothstep(w * 0.55, w + 1.5, b + ragged));
}

/** Columns: every half metre on the floor, further apart up the walls. */
const CELL = 0.5, HALF = 24, Z0 = 24, Z1 = -184;
const columns = (() => { const c: number[] = []; for (let x = HALF, g = CELL; x < 78; g *= 1.045, x += g) c.push(x); return [...c.slice(1).map((x) => -x).reverse(), ...Array.from({ length: (HALF * 2) / CELL + 1 }, (_, i) => i * CELL - HALF), ...c.slice(1)]; })();
const ROWS = (Z0 - Z1) / CELL + 1, COLS = columns.length, FLAT = (HALF * 2) / CELL + 1, FIRST = columns.indexOf(-HALF);
const heights = new Float32Array(ROWS * COLS);
for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) heights[j * COLS + i] = height(columns[i], Z1 + j * CELL);

/** Height on exactly the triangles that are drawn (on the floor). */
export function ground(x: number, z: number): number {
  const u = clamp((x + HALF) / CELL, 0, FLAT - 1.001), v = clamp((z - Z1) / CELL, 0, ROWS - 1.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * COLS + FIRST + i;
  const a = heights[k], b = heights[k + 1], c = heights[k + COLS], d = heights[k + COLS + 1];
  return f + g <= 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);
}

/** The valley. `aOpen`: how much of the sky each point sees. */
export function valley(): THREE.BufferGeometry {
  const p = new Float32Array(ROWS * COLS * 3), open = new Float32Array(ROWS * COLS), index: number[] = [];
  const near = (x: number) => { let lo = 0, hi = COLS - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (columns[m] > x) hi = m; else lo = m; } return lo; };
  const ways = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const k = j * COLS + i, x = columns[i], y = heights[k], z = Z1 + j * CELL;
    p.set([x, y, z], k * 3);
    let o = 0;
    for (const [dx, dz] of ways) { let steep = 0; for (const r of [1, 2.5, 6]) { const q = clamp(Math.round((z + dz * r - Z1) / CELL), 0, ROWS - 1); steep = Math.max(steep, (heights[q * COLS + near(x + dx * r)] - y) / r); } o += 1 - steep / Math.sqrt(1 + steep * steep); }
    open[k] = o / 8;
    if (i < COLS - 1 && j < ROWS - 1) index.push(k, k + COLS, k + 1, k + 1, k + COLS, k + COLS + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aOpen', new THREE.BufferAttribute(open, 1)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

/** The floor's heights for shaders, with `land(vec2)`. */
export const tLand = (() => { const d = new Float32Array(ROWS * FLAT); for (let j = 0; j < ROWS; j++) d.set(heights.subarray(j * COLS + FIRST, j * COLS + FIRST + FLAT), j * FLAT); const t = new THREE.DataTexture(d, FLAT, ROWS, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return { value: t }; })();
export const LAND = /* glsl */ `
  uniform sampler2D tLand;
  /** The stream's surface, as level(). */
  float brook(float z) { float a = max(0.0, z + 72.0); return 0.036 * a * smoothstep(0.0, 20.0, a) - 0.006 * max(0.0, -72.0 - z) - 0.14; }
  float land(vec2 p) {
    vec2 q = clamp((p - vec2(${(-HALF).toFixed(1)}, ${Z1.toFixed(1)})) / ${CELL.toFixed(1)}, vec2(0.0), vec2(${(FLAT - 1.001).toFixed(3)}, ${(ROWS - 1.001).toFixed(3)})), f = fract(q); ivec2 i = ivec2(floor(q));
    float a = texelFetch(tLand, i, 0).r, b = texelFetch(tLand, i + ivec2(1, 0), 0).r, c = texelFetch(tLand, i + ivec2(0, 1), 0).r, d = texelFetch(tLand, i + ivec2(1, 1), 0).r;
    return f.x + f.y <= 1.0 ? a + (b - a) * f.x + (c - a) * f.y : d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y);
  }
`;

/** A strip that follows the stream. uv: metres across from the middle, metres along. */
export function water(): THREE.BufferGeometry {
  const p: number[] = [], uv: number[] = [], index: number[] = [], M = 10;
  for (let j = 0; j < ROWS; j++) { const z = Z1 + j * CELL, w = wide(z) + 2.4; for (let i = 0; i <= M; i++) { const a = (i / M * 2 - 1) * w, k = j * (M + 1) + i; p.push(stream(z) + a, level(z), z); uv.push(a, z); if (i < M && j < ROWS - 1) index.push(k, k + M + 1, k + 1, k + 1, k + M + 1, k + M + 2); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  return g;
}

export const sheltered = (x: number, z: number): boolean => ((x - SLAB.x) / SLAB.rx) ** 2 + ((z - SLAB.z) / SLAB.rz) ** 2 < 1;

export interface Post { x: number; z: number; r: number; top: number }
export class ValleyWorld implements PlayerWorld {
  /** The stream cannot be crossed. */
  flood = true;
  /** It has just pushed you back. */
  pushed = 0;
  readonly posts: Post[] = [];
  groundHeight(x: number, z: number): number { return ground(x, z); }
  resolve(p: THREE.Vector2, r: number, feetY: number): void {
    for (let n = 0; n < 2; n++) {
      p.y = clamp(p.y, ENDS.far, ENDS.near);
      for (const o of this.posts) { if (feetY > o.top) continue; const dx = p.x - o.x, dz = p.y - o.z, d = Math.hypot(dx, dz) || 1e-3; if (d < o.r + r) { p.x = o.x + (dx / d) * (o.r + r); p.y = o.z + (dz / d) * (o.r + r); } }
      p.x = clamp(p.x, -foot(p.y, -1) - 2.2, foot(p.y, 1) + 2.2);
      // the two legs of the ring: out by the shortest way
      const half = Math.sqrt(RING.r ** 2 - (RING.y - 1.2) ** 2) - r, side = Math.abs(p.x) - half, past = RING.R + 0.1 + r - Math.abs(p.x), deep = RING.half + r - Math.abs(p.y - RING.z);
      if (side > 0 && past > 0 && deep > 0) { if (side < deep && side < past) p.x = Math.sign(p.x) * half; else if (p.x > 0 && past < deep) p.x = RING.R + 0.1 + r; else p.y = RING.z + Math.sign(p.y - RING.z) * (RING.half + r); }
      const z = p.y;
      // boulders lie in the bed below the ring, so there you always keep to one bank
      const s = stream(z), w = wide(z) + 0.15;
      if ((this.flood || Math.abs(z - RING.z) < 5) && Math.abs(p.x - s) < w) { if (this.flood && Math.abs(z - RING.z) > 5) this.pushed = 1.2; p.x = s + (p.x < s ? -w : w); }
    }
  }
}

/** Scattered places on the floor and the lower slopes. */
export function scatter(seed: number, count: number, ok: (x: number, z: number, roll: () => number) => boolean, reach = 24): [number, number][] {
  const roll = rng(seed), out: [number, number][] = [];
  for (let i = 0; i < count * 30 && out.length < count; i++) { const x = (roll() * 2 - 1) * reach, z = 14 - roll() * 160; if (ok(x, z, roll)) out.push([x, z]); }
  return out;
}
