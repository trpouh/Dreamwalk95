import * as THREE from 'three';
import type { Mat } from './palette';

/** Bayer thresholds, 0..1. */
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bayer = (x: number, y: number) => B4[(x & 3) + (y & 3) * 4];

/** Fast integer noise, 0..1. */
export function hash(x: number, y: number, seed = 0): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed + 11, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A drawing: one byte per pixel, 0 for nothing, else 1 + material * 16 + tone. */
export class Pix {
  readonly d: Uint8Array<ArrayBuffer>;
  private tex: THREE.DataTexture | null = null;
  constructor(readonly w: number, readonly h: number) { this.d = new Uint8Array(w * h); }

  set(x: number, y: number, mat: Mat, tone: number): void {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.d[y * this.w + x] = 1 + mat * 16 + Math.max(0, Math.min(15, Math.round(tone)));
  }
  clear(x: number, y: number): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = 0;
  }
  get(x: number, y: number): number {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x];
  }
  rect(x: number, y: number, w: number, h: number, mat: Mat, tone: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, mat, tone);
  }
  line(x0: number, y0: number, x1: number, y1: number, mat: Mat, tone: number): void {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, mat, tone);
  }
  /** Copies `s` in with its top left corner at x, y. */
  blit(s: Pix, x: number, y: number, flip = false): void {
    x = Math.round(x); y = Math.round(y);
    for (let j = Math.max(0, -y); j < s.h && y + j < this.h; j++) {
      for (let i = Math.max(0, -x); i < s.w && x + i < this.w; i++) {
        const v = s.d[j * s.w + (flip ? s.w - 1 - i : i)];
        if (v) this.d[(y + j) * this.w + x + i] = v;
      }
    }
  }
  texture(): THREE.DataTexture {
    if (!this.tex) {
      this.tex = new THREE.DataTexture(this.d, this.w, this.h, THREE.RedFormat);
      this.tex.unpackAlignment = 1;
      this.tex.needsUpdate = true;
    }
    return this.tex;
  }
}

/** Draws from rows of text; `key` maps letters to tones, anything else is empty. */
export function art(mat: Mat, key: string, rows: string): Pix {
  const lines = rows.split('\n').filter((l) => l.length);
  const p = new Pix(Math.max(...lines.map((l) => l.length)), lines.length);
  lines.forEach((l, y) => [...l].forEach((c, x) => { const t = key.indexOf(c); if (t >= 0) p.set(x, y, mat, t); }));
  return p;
}
