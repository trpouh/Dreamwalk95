import { rng } from '../../core/noise';
import { Mat } from './palette';
import { Pix, bayer, hash } from './pix';

/** Firs and branches, drawn bough by bough the way one would with a pen: light from the upper left. */

export interface FirStyle {
  mat: Mat;
  /** 1 = closed crown, lower lets the background through. */
  fill: number;
  /** Tone of the sunny side and of the far side. */
  light: number;
  dark: number;
  /** Bare trunk below the crown, in pixels. */
  trunk?: number;
  /** The foot of the crown thins out into the dark. */
  fade?: boolean;
  /** Sunlit pixels along the edges, for silhouettes. */
  rim?: number;
}

/**
 * One plume of needles from (x, y) outwards. `dir` -1 is left. Strokes run
 * down and out, the top edge catches light, the underside stays dark.
 */
function plume(p: Pix, x: number, y: number, dir: number, len: number, droop: number, thick: number, tone: number, mat: Mat, seed: number): void {
  for (let i = 0; i <= len; i++) {
    const q = i / len;
    const cy = y + droop * Math.pow(q, 0.8);
    const th = Math.max(1, thick * Math.sin(Math.PI * Math.min(1, 0.16 + q * 0.78)) * (1 - q * 0.12));
    const ragged = hash(i, seed, 3) < 0.35 ? 1 : 0;
    for (let j = 0; j < th + ragged; j++) {
      const v = j / Math.max(1, th);
      const stroke = ((i + j * 2 + (seed & 3)) % 5) < 2 ? -1.6 : 0.6;
      const t = tone + (v < 0.34 ? 2 : v > 0.62 ? -3.6 : 0) + stroke + (q > 0.55 ? 1 : 0);
      p.set(x + dir * i, cy + j - th * 0.3, mat, t);
    }
  }
}

export function fir(w: number, h: number, seed: number, o: FirStyle): Pix {
  const trunk = o.trunk ?? 0;
  const p = new Pix(w + 6, h + trunk);
  const r = rng(seed * 7919 + 13);
  const cx = Math.floor(p.w / 2), hw = w / 2;
  const taper = o.mat === Mat.Black ? 1.02 : 0.84;
  const reach = (y: number) => Math.max(0, hw * Math.pow(Math.max(0, y - h * 0.05) / (h * 0.95), taper));
  if (trunk) {
    const tw = Math.max(1, Math.round(w * (o.mat === Mat.Black ? 0.035 : 0.05)));
    for (let y = h - 8; y < h + trunk; y++) for (let x = -tw; x <= tw; x++) p.set(cx + x, y, o.mat === Mat.Black ? Mat.Black : Mat.Bark, o.mat === Mat.Black ? 5 : x === -tw ? 5 : 2 + (hash(x, y >> 2, seed) < 0.4 ? 1 : 0));
  }
  const gap = Math.max(4.5, Math.min(10, h / 10));
  const tiers: number[] = [];
  for (let y = h * 0.07; y < h - gap * 0.6; y += gap * (0.75 + r() * 0.45) * (0.6 + 0.5 * (y / h))) tiers.push(y);
  // the shaded inside of the crown
  if (o.fill > 0.6) {
    for (let y = Math.floor(h * 0.08); y < h - 2; y++) {
      const a = reach(y) * 0.8;
      for (let x = -Math.ceil(a); x <= a; x++) {
        if (Math.abs(x) > a - hash(x, y, seed) * 3) continue;
        const s = ((x < 0 ? -x : x) + y * 2) % 6 < 2 ? 1 : 0;
        p.set(cx + x, y, o.mat, (x < -a * 0.25 ? o.dark : o.dark - 2.6) + s);
      }
    }
  }
  for (let k = tiers.length - 1; k >= 0; k--) {
    const y = tiers[k], a = reach(y + gap);
    const thick = Math.min(8, 2 + a * 0.3);
    for (const dir of [1, -1]) {
      if (r() > o.fill * 0.6 + 0.42) continue;
      const len = Math.max(1.5, a * (0.86 + r() * 0.42));
      const tone = dir < 0 ? o.light + (r() - 0.5) * 2.4 : o.dark + (r() - 0.5) * 2;
      plume(p, cx, y + r() * 2, dir, len, len * (0.26 + r() * 0.16), thick, tone, o.mat, Math.floor(r() * 9999));
      // a shorter bough towards us hides the joint
      if (a > 7 && r() < o.fill) plume(p, cx + dir * a * 0.1, y + gap * 0.45, dir, len * 0.55, len * 0.32, thick * 0.9, (dir < 0 ? o.light : o.dark + 1) - 1 + (r() - 0.5) * 2, o.mat, Math.floor(r() * 9999));
    }
  }
  // leader
  const tip = Math.min(7, Math.floor(h * 0.08));
  for (let y = 0; y < tip + 2; y++) {
    p.set(cx, y, o.mat, o.light + 1);
    if (y > tip * 0.6) p.set(cx + 1, y, o.mat, o.dark);
  }
  if (o.fade) {
    for (let y = Math.floor(h * 0.66); y < h; y++) for (let x = 0; x < p.w; x++) {
      const q = (y / h - 0.66) / 0.34;
      if (bayer(x, y) < q * 1.15 - 0.1 + (hash(x >> 2, y >> 1, seed) - 0.5) * 0.3) p.clear(x, y);
    }
  }
  if (o.rim) rim(p, cx, h, seed, o.rim);
  return p;
}

/** Turns a crown black and lights the tips on the sunny side. */
function rim(p: Pix, cx: number, h: number, seed: number, amount: number): void {
  const edge: [number, number][] = [];
  for (let y = 0; y < h; y++) {
    let a = 0, b = p.w - 1;
    while (a < p.w && !p.get(a, y)) a++;
    while (b > 0 && !p.get(b, y)) b--;
    edge.push([a, b]);
    for (let x = a; x <= b; x++) p.set(x, y, Mat.Black, hash(x >> 1, y, seed) < 0.12 ? 3 : 5);
  }
  // sunny plumes: short strokes rising to the right, brightest in the middle
  for (let y = 1; y < h - 3; y += 4 + Math.floor(hash(y, seed) * 4)) {
    const fade = 1 - y / h;
    const len = Math.round((3.2 + hash(y, 4, seed) * 4) * (0.62 + 0.5 * fade) * amount * Math.min(1, 0.35 + (y / h) * 4));
    let a = 99;
    for (let k = 0; k < 4; k++) if (edge[y + k]) a = Math.min(a, edge[y + k][0]);
    if (a >= cx + 2) a = cx;
    for (let i = 0; i < len; i++) {
      const th = i === 0 || i === len - 1 ? 1 : fade > 0.5 && y > h * 0.1 ? 3 : 2;
      for (let j = 0; j < th; j++) p.set(a + i - 1, y + 2 - i * 0.42 + j, Mat.Black, j === 0 ? 15 : j === 1 ? 14 : 13);
    }
  }
  for (let y = Math.floor(h * 0.12); y < h; y++) {
    if (hash(y, 9, seed) < 0.36 * amount) {
      const b = edge[y][1], k = Math.floor(hash(y, 2, seed) * 5) - 1;
      p.set(b - k, y, Mat.Black, 14);
      if (hash(y, 3, seed) < 0.4) p.set(b - k + 1, y, Mat.Black, 13);
    }
  }
  // the trunk only gets a dotted line
  for (let y = h - 2; y < p.h; y += 2) { let a = 0; while (a < p.w && !p.get(a, y)) a++; p.set(a, y, Mat.Black, 13); }
}

/** A branch strong enough to stand on. The walking surface is the pixel row `top`. */
export const BOUGH_TOP = 4;
export function bough(len: number, side: number, mat: Mat, seed: number): Pix {
  const p = new Pix(len + 12, 22);
  const r = rng(seed * 31 + 5);
  const root = side > 0 ? 5 : p.w - 6;
  const n = len + 2;
  // sprays of needles hanging under it, longest a little way out from the trunk
  for (let i = n - 5; i >= 2; i -= 4 + Math.floor(r() * 3)) {
    const q = i / n, l = 5 + 9 * Math.sin(Math.PI * Math.min(1, 0.3 + q * 0.66)) * (0.75 + r() * 0.4);
    plume(p, root + side * i, BOUGH_TOP + 2, side, l, l * 0.62, 3.4, 7.4 - q * 1.2 + r() * 1.5, mat, Math.floor(r() * 9999));
  }
  // the wood, thinning outwards
  for (let i = -4; i < n * 0.72; i++) {
    const th = i < n * 0.22 ? 3 : i < n * 0.5 ? 2 : 1;
    for (let j = 0; j < th; j++) p.set(root + side * i, BOUGH_TOP + 1 + j, Mat.Bark, j === 0 ? 5 : 2);
  }
  // tufts on top: level enough to walk on, but never a ruler line
  for (let i = 0; i < n; i++) {
    const q = i / n, x = root + side * i, end = Math.min(1, (n - i) / 5);
    const th = Math.max(1, Math.round((1.4 + 2 * Math.sin(Math.PI * Math.min(1, 0.1 + q * 0.8)) + (hash(i >> 1, seed, 2) - 0.5) * 1.6) * end));
    const bare = q < 0.5 && hash(Math.floor(i / 3), seed, 7) < 0.3;
    if (!bare) for (let j = 0; j < th; j++) p.set(x, BOUGH_TOP + j, mat, (j === 0 ? 15 : j === 1 ? 12 : 7.5) - ((i + j * 2) % 5 < 2 ? 1.6 : 0));
    else p.set(x, BOUGH_TOP, Mat.Bark, 6);
    if (hash(i, seed) < 0.34 && !bare) { p.set(x, BOUGH_TOP - 1, mat, 14); if (hash(i, seed, 5) < 0.3) p.set(x + side, BOUGH_TOP - 2, mat, 12); }
  }
  // the tip lifts a little
  p.set(root + side * n, BOUGH_TOP - 1, mat, 14);
  p.set(root + side * (n + 1), BOUGH_TOP - 1, mat, 12);
  p.set(root + side * (n + 2), BOUGH_TOP - 2, mat, 14);
  return p;
}

/** The lookout on top of the great fir. The floor is `LOOKOUT_TOP` pixels down. */
export const LOOKOUT_TOP = 16;
export function lookout(): Pix {
  const w = 66, p = new Pix(w, 120), g = LOOKOUT_TOP, c = 33;
  // the crown it is built into
  for (let y = 119; y > g + 5; y -= 6) {
    const a = 9 + (y - g) * 0.2;
    for (const d of [1, -1]) plume(p, c, y, d, a * (0.8 + hash(y, d + 2) * 0.4), a * 0.42, 6, d < 0 ? 10 : 5, Mat.Teal, y * 3 + d);
  }
  for (let y = g + 3; y < g + 34; y++) for (let x = -2; x <= 2; x++) if (y < g + 10 || hash(x >> 1, y >> 2) < 0.6) p.set(c + x, y, Mat.Bark, x === -2 ? 6 : x === -1 ? 4 : 2);
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) p.line(c + s * 25, g + 4 + k, c + s * 3, g + 21 + k, Mat.Bark, [5, 3, 1][k]);
  for (let x = 1; x < w - 1; x++) {
    const seam = x % 8 === 0;
    for (let j = 0; j < 4; j++) p.set(x, g + j, Mat.Bark, [7, 6, 3, 1][j] - (seam ? 3 : hash(x >> 3, j) < 0.3 ? 1 : 0));
  }
  // rail at the back, open in the middle
  for (const x of [2, 17, 48, 62]) for (let y = 3; y < g; y++) { p.set(x, y, Mat.Bark, 6); p.set(x + 1, y, Mat.Bark, 2); }
  for (let x = 1; x < w - 1; x++) if (x < 20 || x > 46) { p.set(x, 3, Mat.Bark, 7); p.set(x, 4, Mat.Bark, 3); p.set(x, 9 + Math.round(Math.sin(x * 0.4)), Mat.Bark, 5); }
  return p;
}
