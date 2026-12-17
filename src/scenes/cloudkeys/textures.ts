import * as THREE from 'three';
import { rng, fbm } from '../../core/noise';

/**
 * Procedural "volumetric-looking" cumulus billboards.
 *
 *  1. Shape: a union of soft ellipsoidal lobes (a wide flat-bottomed base and
 *     a few domes on top) gives the overall cumulus silhouette.
 *  2. Detail: domain-warped fbm noise is added to the shape field, so the
 *     edges break up into cauliflower bumps and thin wisps.
 *  3. Light: for every pixel the density above it (toward the sun) is summed;
 *     dense cloud overhead means self-shadow. Lit tops are cool white,
 *     mid-tones lavender, undersides blue-grey — no pink.
 *  4. Alpha is a smooth ramp of density, so edges fade softly; a little
 *     per-pixel grain stops it from looking too digital.
 */
/** 0 at the texture borders, 1 once `margin` inside, smooth in between. */
function edge(t: number, margin: number): number {
  const v = Math.min(1, Math.max(0, Math.min(t, 1 - t) / margin));
  return v * v * (3 - 2 * v);
}

export function cloudTexture(seed: number, w = 256, h = 192): THREE.CanvasTexture {
  const r = rng(seed);
  const baseY = 0.66 + r() * 0.08;
  const lobes: [number, number, number, number][] = [[0.5, baseY - 0.06, 0.4, 0.12]];
  const domes = 2 + Math.floor(r() * 3);
  for (let i = 0; i < domes; i++) {
    const cx = 0.25 + 0.5 * (domes === 1 ? 0.5 : i / (domes - 1)) + (r() - 0.5) * 0.1;
    const ry = 0.16 + r() * 0.2 * (1 - Math.abs(cx - 0.5));
    lobes.push([cx, baseY - ry * 0.9, 0.11 + r() * 0.1, ry]);
  }
  const den = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const nx = x / w, ny = y / h;
      let m = 0;
      for (const [cx, cy, rx, ry] of lobes) {
        const dx = (nx - cx) / rx, dy = (ny - cy) / ry;
        m = Math.max(m, 1 - dx * dx - dy * dy);
      }
      // flat-ish base: fade quickly below the base line
      m *= Math.min(1, Math.max(0, (baseY + 0.04 - ny) / 0.1));
      // keep everything well inside the texture so no sprite shows a straight cut edge
      const win = edge(nx, 0.14) * edge(ny, 0.1);
      const warp = fbm(nx * 4, ny * 4, 3, seed + 3);
      const n = fbm(nx * 7 + warp * 1.8, ny * 7 + warp * 1.2, 5, seed + 7);
      den[y * w + x] = (m * 1.5 + (n - 0.5) * 1.2 - 0.1) * win - (1 - win) * 0.6;
    }

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const img = g.createImageData(w, h);
  const top = [250, 251, 255], mid = [208, 212, 244], under = [104, 118, 172];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = den[y * w + x];
      const i = (y * w + x) * 4;
      const a = Math.min(1, Math.max(0, (d - 0.02) / 0.5));
      if (a <= 0) { img.data[i + 3] = 0; continue; }
      // self-shadow: density integrated toward the light (straight up)
      let occ = 0;
      for (let k = 2; k <= 24; k += 2) {
        const yy = y - k;
        if (yy < 0) break;
        occ += Math.max(0, den[yy * w + x]);
      }
      let lit = Math.exp(-occ * 0.11);
      lit = lit * 0.8 + (1 - y / h) * 0.2;
      const col = lit > 0.5
        ? mid.map((v, j) => v + (top[j] - v) * ((lit - 0.5) / 0.5))
        : under.map((v, j) => v + (mid[j] - v) * (lit / 0.5));
      const grain = (r() - 0.5) * 6;
      img.data[i] = col[0] + grain;
      img.data[i + 1] = col[1] + grain;
      img.data[i + 2] = col[2] + grain;
      img.data[i + 3] = a * a * (3 - 2 * a) * 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/**
 * Thin, streaky cirrus-like wisps: strongly anisotropic, domain-warped fbm
 * (stretched ~6× horizontally) inside a soft elliptical window, so the
 * cloud reads as fibrous strands rather than a puff.
 */
export function wispTexture(seed: number, w = 256, h = 64): THREE.CanvasTexture {
  const r = rng(seed);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const img = g.createImageData(w, h);
  const tilt = (r() - 0.5) * 0.25;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const nx = x / w, ny = y / h + (nx - 0.5) * tilt;
      const warp = fbm(nx * 3, ny * 3, 3, seed + 1);
      const n = fbm(nx * 2.5 + warp * 0.6, ny * 16 + warp * 3, 5, seed + 2);
      const ex = (nx - 0.5) / 0.48, ey = (ny - 0.5) / 0.36;
      const win = Math.max(0, 1 - ex * ex - ey * ey);
      const d = (n - 0.42) * 2.4 * win;
      const a = Math.min(1, Math.max(0, d));
      const i = (y * w + x) * 4;
      // bright lavender-white top edge, cooler toward the bottom
      const k = 1 - ny * 0.35;
      img.data[i] = 205 + 45 * k;
      img.data[i + 1] = 210 + 42 * k;
      img.data[i + 2] = 245 + 10 * k;
      img.data[i + 3] = a * a * (3 - 2 * a) * 230;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
