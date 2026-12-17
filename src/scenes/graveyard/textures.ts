import * as THREE from 'three';
import { fbm, rng, valueNoise, clamp } from '../../core/noise';

/**
 * Procedural, tiling, low-resolution textures drawn on <canvas> at startup.
 * All pixel textures use NearestFilter so texels stay chunky.
 */

type Painter = (img: ImageData, size: number) => void;

function makeCanvas(size: number, paint: Painter): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  paint(img, size);
  ctx.putImageData(img, 0, 0);
  return c;
}

function toTexture(canvas: HTMLCanvasElement, pixelated = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (pixelated) {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestMipmapNearestFilter;
  }
  t.generateMipmaps = true;
  return t;
}

function setPx(img: ImageData, size: number, x: number, y: number, r: number, g: number, b: number, a = 255) {
  const i = (y * size + x) * 4;
  img.data[i] = clamp(r, 0, 255);
  img.data[i + 1] = clamp(g, 0, 255);
  img.data[i + 2] = clamp(b, 0, 255);
  img.data[i + 3] = a;
}

/** Mottled, desaturated grass with darker clumps and a few light blades. */
export function grassTexture(): THREE.CanvasTexture {
  const r = rng(11);
  return toTexture(
    makeCanvas(64, (img, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const n = fbm(x / 8, y / 8, 3, 3, s / 8);
          const k = 0.55 + n * 0.6 + (r() - 0.5) * 0.25;
          setPx(img, s, x, y, 52 * k, 74 * k, 46 * k);
        }
      // short vertical blades
      for (let i = 0; i < 90; i++) {
        const x = Math.floor(r() * s), y = Math.floor(r() * s);
        const len = 1 + Math.floor(r() * 3);
        const k = 0.9 + r() * 0.5;
        for (let j = 0; j < len; j++) setPx(img, s, x, (y + j) % s, 78 * k, 104 * k, 62 * k);
      }
    }),
  );
}

/** Packed dirt with pebbles. */
export function dirtTexture(): THREE.CanvasTexture {
  const r = rng(21);
  return toTexture(
    makeCanvas(64, (img, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const n = fbm(x / 6, y / 6, 3, 9, s / 6);
          const k = 0.6 + n * 0.55 + (r() - 0.5) * 0.18;
          setPx(img, s, x, y, 92 * k, 74 * k, 58 * k);
        }
      for (let i = 0; i < 40; i++) {
        const x = Math.floor(r() * s), y = Math.floor(r() * s);
        const k = 0.9 + r() * 0.5;
        setPx(img, s, x, y, 120 * k, 112 * k, 104 * k);
        setPx(img, s, (x + 1) % s, y, 70 * k, 64 * k, 60 * k);
      }
    }),
  );
}

/**
 * Rough grey fieldstone: rows of irregular blocks with dark mortar.
 * Blocks wrap horizontally and row heights sum to the texture size so the
 * texture tiles in both directions.
 */
export function stoneTexture(size = 128, seed = 31): THREE.CanvasTexture {
  const r = rng(seed);
  return toTexture(
    makeCanvas(size, (img, s) => {
      // mortar background
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const k = 0.7 + (r() - 0.5) * 0.3;
          setPx(img, s, x, y, 30 * k, 28 * k, 34 * k);
        }
      const rows: number[] = [];
      let total = 0;
      while (total < s) {
        let h = 12 + Math.floor(r() * 10);
        if (s - total - h < 10) h = s - total;
        rows.push(h);
        total += h;
      }
      let y0 = 0;
      for (const h of rows) {
        let x0 = Math.floor(r() * s);
        const start = x0;
        while (x0 < start + s) {
          let w = 14 + Math.floor(r() * 20);
          if (start + s - x0 - w < 10) w = start + s - x0;
          const shade = 0.75 + r() * 0.45;
          const tint = (r() - 0.5) * 10;
          for (let yy = 1; yy < h - 1; yy++)
            for (let xx = 1; xx < w - 1; xx++) {
              // chamfer the corners so blocks read as rounded fieldstones
              const edge = Math.min(xx, yy, w - 1 - xx, h - 1 - yy);
              const corner = (xx < 3 || xx > w - 4) && (yy < 3 || yy > h - 4);
              if (corner && edge < 2) continue;
              const px = (x0 + xx) % s;
              const py = y0 + yy;
              const n = valueNoise(px / 3, py / 3, seed, s / 3);
              let k = shade * (0.78 + n * 0.35) + (r() - 0.5) * 0.12;
              if (edge === 1) k *= yy === 1 || xx === 1 ? 1.15 : 0.7; // light top-left, dark bottom-right
              setPx(img, s, px, py, (118 + tint) * k, 116 * k, (122 - tint) * k);
            }
          x0 += w;
        }
        y0 += h;
      }
    }),
  );
}

/** Vertical bark grooves. */
export function barkTexture(): THREE.CanvasTexture {
  const r = rng(41);
  return toTexture(
    makeCanvas(64, (img, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const groove = valueNoise(x / 3, y / 16, 5, s / 3);
          const n = fbm(x / 4, y / 4, 2, 6, s / 4);
          let k = 0.45 + n * 0.4 + (groove > 0.6 ? -0.25 : 0) + (r() - 0.5) * 0.1;
          k = Math.max(0.12, k);
          setPx(img, s, x, y, 88 * k, 76 * k, 70 * k);
        }
    }),
  );
}

/** Weathered horizontal planks with grain and dark gaps. */
export function plankTexture(): THREE.CanvasTexture {
  const r = rng(51);
  return toTexture(
    makeCanvas(64, (img, s) => {
      const plankH = 16;
      for (let y = 0; y < s; y++) {
        const p = Math.floor(y / plankH);
        const pShade = 0.8 + ((p * 37) % 7) / 20;
        for (let x = 0; x < s; x++) {
          const grain = valueNoise(x / 12, y * 1.3, 7 + p, s / 12);
          let k = pShade * (0.6 + grain * 0.4) + (r() - 0.5) * 0.08;
          if (y % plankH === 0) k = 0.25;
          setPx(img, s, x, y, 104 * k, 86 * k, 66 * k);
        }
      }
      // knots
      for (let i = 0; i < 4; i++) {
        const cx = Math.floor(r() * s), cy = Math.floor(r() * s);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -2; dx <= 2; dx++) setPx(img, s, (cx + dx + s) % s, (cy + dy + s) % s, 40, 30, 24);
      }
    }),
  );
}

/** Dark needle texture for the conifers (tinted by instance colour). */
export function needleTexture(): THREE.CanvasTexture {
  const r = rng(61);
  return toTexture(
    makeCanvas(32, (img, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const n = valueNoise(x / 2, y / 2, 3, s / 2);
          const stripe = (x + Math.floor(y / 2)) % 4 === 0 ? 0.75 : 1;
          const k = (0.55 + n * 0.55 + (r() - 0.5) * 0.2) * stripe;
          setPx(img, s, x, y, 200 * k, 230 * k, 205 * k);
        }
    }),
  );
}

/** Smooth tileable fBm used for clouds and mist (linear filtering). */
export function cloudNoiseTexture(): THREE.CanvasTexture {
  const t = toTexture(
    makeCanvas(128, (img, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const v = fbm(x / 16, y / 16, 5, 77, s / 16);
          const c = v * 255;
          setPx(img, s, x, y, c, c, c, 255);
        }
    }),
    false,
  );
  return t;
}

/** White texture whose alpha is soft noise: drifting mist sheets. */
export function mistTexture(): THREE.CanvasTexture {
  return toTexture(
    makeCanvas(64, (img, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const v = fbm(x / 10, y / 10, 4, 91, s / 10);
          setPx(img, s, x, y, 255, 255, 255, clamp((v - 0.3) * 2.2, 0, 1) * 255);
        }
    }),
    false,
  );
}

/** Radial falloff (white centre -> black edge), used as an alpha mask. */
export function radialTexture(size = 64, power = 1.5): THREE.CanvasTexture {
  const t = toTexture(
    makeCanvas(size, (img, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const dx = (x + 0.5) / s - 0.5, dy = (y + 0.5) / s - 0.5;
          const d = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
          const v = Math.pow(1 - d, power) * 255;
          setPx(img, s, x, y, v, v, v, v);
        }
    }),
    false,
  );
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/**
 * The moon: a chunky 32×32 disc with a hard, stair-stepped edge and the
 * maria posterised into a few flat shades, like a hand-pixelled skybox moon.
 */
export function moonTexture(): THREE.CanvasTexture {
  const shades = [0.8, 0.88, 0.95, 1.0];
  const t = toTexture(
    makeCanvas(32, (img, s) => {
      for (let y = 0; y < s; y++)
        for (let x = 0; x < s; x++) {
          const dx = (x + 0.5) / s - 0.5, dy = (y + 0.5) / s - 0.5;
          const d = Math.sqrt(dx * dx + dy * dy) * 2;
          if (d > 1) { setPx(img, s, x, y, 0, 0, 0, 0); continue; }
          const maria = fbm(x / 5.5 + 3, y / 5.5 + 1, 3, 13);
          let v = 1 - smooth(0.4, 0.66, maria) * 0.9; // 0 = dark mare, 1 = highland
          v -= Math.pow(d, 4) * 0.35; // limb darkening
          const k = shades[clamp(Math.floor(v * shades.length), 0, shades.length - 1)];
          setPx(img, s, x, y, 246 * k, 244 * k, 255 * k);
        }
    }),
  );
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function smooth(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
