import * as THREE from 'three';
import { rng } from '../../core/noise';

/**
 * Walls covered in machinery, drawn once as a height map and lit like a model:
 * red = hard light raking in from the upper left, with the shadows it casts;
 * green = soft light, dark in every slot and corner; blue = paint (pale above
 * the middle, dark below). `SPAN` metres wide and high, and it repeats.
 */
export const SPAN = 30;
const N = 2048, M = N / SPAN;

export function plates(): THREE.DataTexture {
  const h = new Float32Array(N * N), paint = new Float32Array(N * N).fill(0.5), dice = rng(77), W = N - 1;
  const rect = (x: number, y: number, w: number, d: number, up: number, tint?: number, set = false) => {
    const x0 = Math.round(x * M), y0 = Math.round(y * M), x1 = Math.max(x0 + 1, Math.round((x + w) * M)), y1 = Math.max(y0 + 1, Math.round((y + d) * M));
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = (j & W) * N + (i & W); h[k] = set ? up : h[k] + up; if (tint !== undefined) paint[k] = tint; }
  };
  const any = (a: number, b: number) => a + (b - a) * dice();
  // large sheets that hardly stand out, and the seams between them
  for (let i = 0; i < 46; i++) rect(any(0, SPAN), any(0, SPAN), any(2, 9), any(1.2, 5), any(-0.05, 0.07), any(0.42, 0.62));
  for (let i = 0; i < 26; i++) { const x = any(0, SPAN), y = any(0, SPAN); if (i % 2) rect(x, y, any(5, 16), 0.05, -0.09); else rect(x, y, 0.05, any(3, 8), -0.09); }
  // machinery comes in crowds and leaves calm wall between them
  for (let c = 0; c < 62; c++) {
    const cx = any(0, SPAN), cy = any(0, SPAN), r = any(1, 3.4), n = Math.round(r * 15);
    for (let i = 0; i < n; i++) {
      const x = cx + (dice() + dice() - 1) * r * 1.5, y = cy + (dice() + dice() - 1) * r * 0.8, s = dice(), w = 0.10 + s * s * 1.3, d = 0.07 + dice() ** 2 * 0.6;
      const pale = dice(), up = any(0.05, 0.30);
      rect(x, y, w, d, up, pale > 0.80 ? any(0.8, 1) : pale < 0.22 ? any(0.10, 0.25) : any(0.35, 0.65));
      if (w > 0.6 && d > 0.25) { rect(x + 0.08, y + 0.07, w - 0.16, d - 0.14, -0.09); for (let q = x + 0.16; q < x + w - 0.2; q += 0.15) rect(q, y + 0.1, 0.05, d - 0.2, -0.08, 0.2); }
    }
  }
  // tall slots in rows
  for (let c = 0; c < 30; c++) {
    const x = any(0, SPAN), y = any(0, SPAN), n = 3 + Math.floor(dice() * 7), w = any(0.13, 0.26), d = any(0.7, 2.2), gap = w * any(1.35, 1.8);
    rect(x - 0.12, y - 0.1, n * gap + 0.2, d + 0.22, 0.06);
    for (let i = 0; i < n; i++) rect(x + i * gap, y, w, d, -0.75, 0.05, true);
    for (let i = 0; i < 3; i++) rect(x, y + dice() * d, n * gap, 0.05, 0.5);
  }
  // pipes: along, then down
  for (let c = 0; c < 52; c++) {
    let x = any(0, SPAN); let y = any(0, SPAN); const t = any(0.04, 0.09);
    for (let i = 0; i < 4; i++) { const l = any(0.5, 4.5); rect(x, y, l, t, 0.16); rect(x + l * 0.5, y - 0.03, 0.08, t + 0.06, 0.05); x += l; const down = any(0.15, 1.4); rect(x - t, y - down, t, down, 0.16); y -= down; }
  }
  // holes where something was torn out
  for (let c = 0; c < 13; c++) { const x = any(0, SPAN), y = any(0, SPAN); for (let i = 0; i < 16; i++) rect(x + dice() * 1.0, y + dice() * 0.7, any(0.1, 0.55), any(0.08, 0.3), -0.3, 0.12, true); }

  // soft light: how far a point lies below what is round it
  const blur = (src: Float32Array, r: number) => {
    const a = new Float32Array(N * N), b = new Float32Array(N * N), k = 1 / (2 * r + 1);
    for (let j = 0; j < N; j++) { let s = 0; for (let i = -r; i <= r; i++) s += src[j * N + (i & W)]; for (let i = 0; i < N; i++) { a[j * N + i] = s * k; s += src[j * N + ((i + r + 1) & W)] - src[j * N + ((i - r) & W)]; } }
    for (let i = 0; i < N; i++) { let s = 0; for (let j = -r; j <= r; j++) s += a[(j & W) * N + i]; for (let j = 0; j < N; j++) { b[j * N + i] = s * k; s += a[((j + r + 1) & W) * N + i] - a[((j - r) & W) * N + i]; } }
    return b;
  };
  const near = blur(h, 5), wide = blur(h, 22), out = new Uint8Array(N * N * 4), STEP = 1.35 / M;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, z = h[k];
    // towards the light: left and up
    let dark = 0;
    for (let s = 1; s < 16 && !dark; s++) if (h[((j + s) & W) * N + ((i - s) & W)] - s * STEP * 0.8 > z + 0.012) dark = 1;
    const slope = (h[j * N + ((i + 1) & W)] - h[j * N + ((i - 1) & W)]) + (h[((j - 1) & W) * N + i] - h[((j + 1) & W) * N + i]);
    const hard = dark ? 0.34 : Math.min(1, Math.max(0.4, 0.70 + slope * 2.2)), soft = Math.min(1, Math.max(0.04, 0.74 - Math.max(0, near[k] - z) * 3.4 - Math.max(0, wide[k] - z) * 1.1 + Math.max(0, z - wide[k]) * 0.5 + slope * 0.5));
    out[k * 4] = hard * 255; out[k * 4 + 1] = soft * 255; out[k * 4 + 2] = paint[k] * 255; out[k * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(out, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** One of the photographed surfaces, as a uniform. A plain grey stands in until it has loaded. */
export function photo(name: string): { value: THREE.Texture } {
  const grey = new THREE.DataTexture(new Uint8Array([130, 125, 112, 255]), 1, 1), slot = { value: grey as THREE.Texture };
  grey.needsUpdate = true;
  new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/drowned-${name}.jpg`, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 8;
    slot.value = t;
  });
  return slot;
}
