import { rng, smoothstep, valueNoise } from '../../core/noise';
import { fir, type FirStyle } from './fir';
import { OPENING, TREES, crest, groundY, type Row } from './level';
import { Mat } from './palette';
import { Pix, bayer, hash } from './pix';

/** Paints the standing parts of the picture, one large drawing per depth. */

/** How strongly things shift with depth. */
const DEPTH = 0.18;
/** Size of a shift: 1 in the row you're in, less behind it, more in front. */
export const parallax = (z: number, focus: number) => 1 / Math.max(0.3, 1 + DEPTH * (z - focus));

export interface Point { x: number; y: number }
/** Camera position at which a row lines up with the others: where its way through is. */
export const ANCHORS: Record<Row, Point> = { 0: { x: 458, y: -58 }, 1: { x: 458, y: -58 }, 2: { x: 488, y: -280 } };
/** Ground is lined up where you would stand on it. */
const LOW: Point = { x: 470, y: 132 };

export interface Layer { name: string; z: number; pix: Pix; /** World position of the top left corner. */ x: number; y: number; anchor: Point; /** Fades out when you go behind it. */ screen?: boolean; /** Looks further away than it is until you're in its row. */ recede?: boolean }

const NEAR: FirStyle = { mat: Mat.Near, fill: 1, light: 10.5, dark: 4.6 };
const TEAL: FirStyle = { mat: Mat.Teal, fill: 1, light: 10.5, dark: 5.4, fade: true };
const MID: FirStyle = { mat: Mat.Mid, fill: 0.72, light: 10, dark: 6, fade: true };
const DEEP: FirStyle = { mat: Mat.Deep, fill: 0.42, light: 9, dark: 7, fade: true };
const BLACK: FirStyle = { mat: Mat.Black, fill: 1, light: 4.5, dark: 1.8 };

interface Spot { x: number; top: number; base: number; w: number; o: FirStyle; seed: number }

/** A tree given by where it appears in the opening view. */
function seen(l: Layer, x: number, top: number, base: number, half: number, o: FirStyle, seed: number): Spot {
  const k = 1 - parallax(l.z, 0), dx = k * (OPENING.x - l.anchor.x) - 1, dy = k * (OPENING.y - l.anchor.y) - 10;
  return { x: x - dx, top: top - dy, base: base - dy, w: half * 2, o, seed };
}

function plant(p: Pix, ox: number, oy: number, spots: Spot[]): void {
  spots.sort((a, b) => a.base - b.base);
  for (const s of spots) {
    const t = fir(Math.round(s.w), Math.max(8, Math.round(s.base - s.top)), s.seed, s.o);
    p.blit(t, s.x - t.w / 2 - ox, s.top - oy);
  }
}

/* ---------------- grass ---------------- */

const litWidth = (x: number) => 13 + 24 * smoothstep(60, 235, x) - 13 * smoothstep(34, 50, x) * (1 - smoothstep(58, 74, x)) + (valueNoise(x / 23, 8.1, 4) - 0.5) * 7;

function meadow(p: Pix, ox: number, oy: number): void {
  for (let i = 0; i < p.w; i++) {
    const x = i + ox, top = crest(x), lit = litWidth(x);
    const blade = hash(x, 1) < 0.3 ? 2 : hash(x, 2) < 0.4 ? 1 : 0;
    for (let y = Math.floor(top) - blade; y - oy < p.h; y++) {
      const v = y - top, j = y - oy;
      // strokes of grass lie along the slope, 4 to 9 pixels long
      const lane = Math.floor(y - x * 0.24 + hash(x >> 3, 5) * 1.5);
      const n = valueNoise(x / 6.5 + hash(lane, 6) * 40, lane * 0.8, 21), broad = valueNoise(x / 34, (y - x * 0.27) / 7, 22);
      const edge = lit + (hash((x + lane * 5) >> 2, lane, 8) - 0.5) * 7;
      if (v < edge) {
        let t = 7.7 + 0.9 * (1 - smoothstep(180, 270, x)) + (n - 0.5) * 6 + (broad - 0.5) * 7 + 2.6 * smoothstep(0.05, 0.4, 1 - Math.abs(v / lit - 0.36) * 1.6);
        if (v < 2.5) t += 1.6;
        if (v > lit * 0.72) t -= 3 * smoothstep(0.7, 1.05, v / lit);
        p.set(i, j, Mat.Grass, Math.max(5, Math.min(13, t)));
      } else {
        const d = v - edge;
        let t = 3.7 - d * 0.07 + (n - 0.5) * 1.9 + (broad - 0.5) * 2.4;
        if (d < 5) t += 1.6;
        p.set(i, j, Mat.Grass, Math.max(1, Math.min(6, t)));
        // low mist, drawn in dots
        const m = valueNoise(x / 40, (y - x * 0.27) / 9, 31) * (1 - smoothstep(5, 13, d)) + 0.75 * valueNoise(x / 46, (y - x * 0.2) / 7, 32) * smoothstep(20, 30, d);
        if (m > 0.42 && bayer(x, y) < (m - 0.36) * 1.9) p.set(i, j, Mat.Mist, d < 14 ? 4 : bayer(x + 1, y) < 0.5 ? 2 : 1);
      }
      // flowers
      const f = hash(x, y, 77);
      if (f < (v < lit ? 0.0062 : 0.0025) && v > 2) p.set(i, j, Mat.Grass, v < lit ? (f < 0.0009 ? 15 : 14) : 8 + (f > 0.004 ? 3 : 0));
    }
    // blossom and haze where the meadow meets the wood
    const c = Math.floor(top) - oy;
    const haze = valueNoise(x / 26, 1.7, 41);
    if (haze > 0.5) for (let k = 1; k < (haze - 0.42) * 26; k++) if (bayer(x, c - k) < 0.5) p.set(i, c - k - 1, Mat.Mist, k < 3 ? 1 : 0);
    if (hash(x, 14) < 0.05) p.set(i, c - 1, Mat.Grass, hash(x, 15) < 0.3 ? 15 : 14);
  }
}

/** Mossy ground between the trees of a row. */
function floor(p: Pix, ox: number, oy: number, row: 1 | 2): void {
  for (let i = 0; i < p.w; i++) {
    const x = i + ox, top = groundY(row, x);
    const tuft = hash(x >> 1, 3, row) < 0.3 ? 2 + Math.floor(hash(x, 4) * 3) : hash(x, 6) < 0.5 ? 1 : 0;
    for (let y = Math.floor(top) - tuft; y - oy < p.h; y++) {
      const v = y - top;
      const n = valueNoise(x / 7, (y - x * 0.2) / 2, 51 + row), wide = valueNoise(x / 30, (y - x * 0.2) / 11, 61 + row);
      const t = (v < 1 ? 11 : 9.5 - v * 0.16) + (n - 0.5) * 6 + (wide - 0.5) * 5;
      p.set(i, y - oy, Mat.Floor, Math.max(1, t));
      if (v > 1 && v < 30 && hash(x, y, 90 + row) < 0.004) p.set(i, y - oy, Mat.Grass, 13);
    }
  }
}

/* ---------------- depths ---------------- */

function climbable(row: Row): Spot[] {
  const o = [{ ...NEAR, light: 10, dark: 5 }, { ...NEAR, light: 9.5, dark: 5 }, { ...TEAL, light: 9.5, dark: 5, fade: false }][row];
  return TREES.filter((t) => t.row === row).map((t, i) => ({ x: t.x, top: t.top, base: groundY(row, t.x) - 14, w: t.w, o: { ...o, trunk: 16 }, seed: 40 + row * 10 + i }));
}

export function paint(): Layer[] {
  const r = rng(77);
  const layers: Layer[] = [];
  const layer = (name: string, z: number, x0: number, y0: number, x1: number, y1: number, anchor: Point = OPENING, screen = false) => {
    const l: Layer = { name, z, pix: new Pix(x1 - x0, y1 - y0), x: x0, y: y0, anchor, screen };
    layers.push(l);
    return l;
  };
  const add = (l: Layer, spots: Spot[], recede = false) => { l.recede = recede; plant(l.pix, l.x, l.y, spots); };

  // the wooded slope far behind: near-black, a few trees picked out of it
  const deep = layer('deep', 6, -300, -270, 880, 300);
  for (let i = 0; i < deep.pix.w; i++) {
    const edge = -205 + valueNoise(i / 60, 2, 5) * 26;
    for (let j = Math.floor(edge - deep.y); j < deep.pix.h; j++) deep.pix.set(i, j, Mat.Deep, 1);
  }
  {
    const s: Spot[] = [];
    // a dense, uneven skyline
    for (let x = -300; x < 880; x += 9) {
      const h = 26 + r() * 34, px = x + r() * 8;
      s.push({ x: px, top: -196 - h * 0.62 + r() * 12, base: -176 + h * 0.4, w: h * (0.44 + r() * 0.12), o: { ...DEEP, fill: 1, fade: false, light: 10 }, seed: Math.floor(r() * 1e6) });
    }
    for (let y = -165; y < 300; y += 25) {
      for (let x = -300; x < 880; x += 44) {
        if (y > -120 && r() < 0.26) continue;
        const h = 44 + r() * 40, px = x + r() * 40, base = y + r() * 22;
        s.push({ x: px, top: base - h, base, w: h * (0.46 + r() * 0.14), o: { ...DEEP, fill: y < -120 ? 0.9 : 0.3 + r() * 0.35 }, seed: Math.floor(r() * 1e6) });
      }
    }
    add(deep, s);
  }

  const mid = layer('mid', 3.2, -280, -330, 760, 330);
  {
    const s = ([[190, 23, 100, 15], [213, 6, 78, 17], [135, 6, 72, 17], [106, -4, 48, 17], [84, 5, 44, 9], [232, 42, 118, 16], [255, 30, 112, 18], [274, 46, 122, 17], [164, 30, 96, 14], [300, 40, 112, 13], [4, 30, 80, 12]] as const)
      .map(([x, t, b, w], i) => seen(mid, x, t, b, w, MID, 300 + i));
    for (let y = -225; y < 330; y += 34) {
      for (let x = -280; x < 760; x += 50) {
        const h = 62 + r() * 46, px = x + r() * 44, base = y + r() * 26;
        // leave the opening view to the trees placed by hand
        if (px > -20 && px < 335 && base > -10 && base - h < 190) continue;
        if (r() < 0.36) continue;
        s.push({ x: px, top: base - h, base, w: h * (0.4 + r() * 0.12), o: { ...MID, fill: 0.55 + r() * 0.35 }, seed: Math.floor(r() * 1e6) });
      }
    }
    add(mid, s);
  }

  const row2 = layer('row2', 2, -160, -20, 980, 330, LOW);
  {
    const s = ([[201, 54, 124, 19], [222, 78, 128, 15], [234, 85, 130, 12], [251, 72, 134, 16], [263, 98, 136, 10], [288, 79, 138, 11], [306, 75, 122, 13], [168, 60, 114, 14], [178, 90, 120, 9], [128, 58, 108, 12], [60, 60, 100, 13]] as const)
      .map(([x, t, b, w], i) => seen(row2, x, t, b, w, TEAL, 200 + i));
    for (let x = -190; x < 980; x += 24) {
      const px = x + r() * 16;
      if (px > 60 && px < 432) continue;
      const h = 60 + r() * 80;
      s.push({ x: px, top: groundY(2, px) - 6 - h, base: groundY(2, px) - 2, w: h * (0.3 + r() * 0.12), o: { ...TEAL, light: 9 }, seed: Math.floor(r() * 1e6) });
    }
    add(row2, s);
    floor(row2.pix, row2.x, row2.y, 2);
    // the tall ones you can climb stand in front of the others
    add(layer('tall2', 2, 380, -640, 740, 240, ANCHORS[2]), climbable(2), true);
  }

  const row1 = layer('row1', 1, -200, -40, 940, 330, LOW, true);
  {
    const s = ([[28, 10, 80, 11], [43, 20, 68, 10], [12, 27, 82, 11], [74, 38, 100, 16], [95, 18, 100, 22], [117, 35, 106, 16], [141, 26, 108, 18], [120, 78, 108, 12], [154, 64, 112, 12], [170, 58, 114, 13], [187, 77, 118, 12], [148, 97, 114, 9]] as const)
      .map(([x, t, b, w], i) => seen(row1, x, t, b, w, { ...NEAR, light: 11, dark: 4.4 }, 100 + i));
    for (let x = -210; x < 900; x += 30) {
      const px = x + r() * 18;
      if (px > 20 && px < 385) continue;
      const h = 34 + r() * 62;
      s.push({ x: px, top: groundY(1, px) - h, base: groundY(1, px) - 1, w: h * (0.36 + r() * 0.14), o: NEAR, seed: Math.floor(r() * 1e6) });
    }
    add(row1, s);
    floor(row1.pix, row1.x, row1.y, 1);
    add(layer('tall1', 1, 350, -300, 680, 240, ANCHORS[1], true), climbable(1), true);
  }

  const row0 = layer('tall0', 0, 340, -100, 640, 260, ANCHORS[0], true);
  add(row0, climbable(0));
  const grass = layer('meadow', 0, -280, 20, 920, 380, LOW);
  meadow(grass.pix, grass.x, grass.y);

  // two black firs against the light, and the wall of them at either end
  const edge = layer('edge', -0.4, -300, -120, 960, 330, OPENING, true);
  {
    const s = [seen(edge, 57, 13, 97, 23, { ...BLACK, rim: 1, trunk: 20 }, 1), seen(edge, 20, 21, 76, 15, { ...BLACK, rim: 0.9, trunk: 24 }, 2)];
    for (const [x, h, w] of [[-112, 150, 60], [-150, 190, 74], [-190, 170, 70], [-232, 200, 80], [738, 150, 58], [776, 196, 76], [818, 170, 70], [860, 210, 82]]) {
      const g = groundY(0, x) + 10;
      s.push({ x, top: g - h, base: g, w, o: { ...BLACK, rim: x < 0 ? 0 : 1, trunk: 10 }, seed: x + 500 });
    }
    add(edge, s);
  }

  const front = layer('front', -1.2, -260, -20, 960, 420, OPENING, true);
  {
    const s = ([[-4, 74, 190, 30], [29, 95, 190, 38], [8, 116, 192, 30], [82, 107, 190, 34], [121, 127, 196, 30], [153, 138, 200, 26], [184, 152, 204, 24], [219, 123, 200, 34], [246, 133, 205, 30], [272, 104, 205, 40], [304, 82, 210, 50]] as const)
      .map(([x, t, b, w], i) => seen(front, x, t, b, w, BLACK, 400 + i));
    const k = parallax(-1.2, 0);
    for (let x = -250; x < 960; x += 36) {
      if (x > -30 && x < 322) continue;
      // tops stay below the path when the camera follows it
      const px = x + r() * 18, cy = groundY(0, OPENING.x + (px - OPENING.x) / k) - 41;
      const y = OPENING.y + (cy - OPENING.y) * k + 58 + r() * 22;
      s.push({ x: px, top: y, base: y + 95, w: 30 + r() * 18, o: BLACK, seed: Math.floor(r() * 1e6) });
    }
    add(front, s);
  }
  return layers;
}
