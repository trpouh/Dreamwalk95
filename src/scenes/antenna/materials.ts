import * as THREE from 'three';
import { clamp, fbm, smoothstep, valueNoise } from '../../core/noise';
import { paint, surface, type Shade } from '../shared/build';
import { SUN, sunlit } from './layout';

/** Haze at the horizon; everything far away melts into it. */
export const HAZE = new THREE.Color(0x5f8c98);
export const HAZE_DENSITY = 0.00165;

const N = 512;

/** Flaking orange paint; `seam` draws one weld line along two tile edges. */
function orange(seed: number, seam: number, streak: number): THREE.CanvasTexture {
  const t = paint(N, (x, y, r) => {
    const u = x / N * 8, v = y / N * 8;
    const n = fbm(u, v, 5, seed, 8);
    const run = valueNoise(u * 8, v * 0.75, seed + 3, 64) * valueNoise(u * 2, v * 1, seed + 4, 8);
    let k = 0.82 + n * 0.3 + (r() - 0.5) * 0.05 - run * streak;
    const e = Math.min(x, y, N - 1 - x, N - 1 - y);
    if (seam) k *= e < seam ? 0.42 : e < seam * 2.2 ? 1.12 : 1;
    // flakes down to dark primer, rare
    const chip = fbm(u * 4, v * 4, 3, seed + 9, 32);
    const bare = smoothstep(0.79, 0.81, chip);
    const c = [206 * k, 82 * k, 40 * k];
    return c.map((q, i) => q * (1 - bare * 0.7) + [58, 40, 36][i] * bare * 0.7);
  }, true, seed);
  t.anisotropy = 8;
  return t;
}

export function buildMaterials() {
  const plates = surface(orange(11, 2, 0.35), 6);
  const dish = surface(orange(23, 2, 0.12), 6);
  const salt = surface(paint(128, (x, y, r) => {
    const k = 0.86 + fbm(x / 16, y / 16, 4, 31, 8) * 0.2 + (r() - 0.5) * 0.07;
    return [214 * k, 222 * k, 220 * k];
  }, true, 3), 3);
  const concrete = surface(paint(256, (x, y, r) => {
    const n = fbm(x / 24, y / 24, 5, 41, 256 / 24 | 0);
    const k = (x % 128 < 2 || y % 128 < 2 ? 0.55 : 1) * (0.6 + n * 0.6 + (r() - 0.5) * 0.1);
    return [136 * k, 130 * k, 124 * k];
  }, true, 4), 4);
  /** Expanded-metal stair treads and platforms. */
  const grate = surface(paint(64, (x, y, r) => {
    const a = (x + y) % 16 < 3 || (x - y + 64) % 16 < 3;
    const k = (a ? 1 : 0.38) + (r() - 0.5) * 0.08;
    return [132 * k, 128 * k, 126 * k];
  }, true, 5), 0.6);
  const metal = surface(paint(128, (x, y, r) => {
    const k = 0.72 + fbm(x / 10, y / 16, 4, 51, 8) * 0.45 + (r() - 0.5) * 0.06;
    return [168 * k, 170 * k, 170 * k];
  }, true, 6), 1.5);
  const plain = surface(null, 1);
  const glass = new THREE.MeshBasicMaterial({ color: 0x24434f, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  return { plates, dish, salt, concrete, grate, metal, plain, glass };
}
export type Materials = ReturnType<typeof buildMaterials>;

/**
 * Daylight on the plain: hard sun, teal sky, and a lot of light thrown back
 * up by the salt, which is what makes the undersides of the dishes glow.
 * `flip` is the dish's orientation; positions and normals are in its frame.
 */
export function daylight(flip: number): Shade {
  const sx = SUN.x * flip, sz = SUN.z * flip;
  return (p, n, out) => {
    const side = n.x * sx + n.z * sz;
    const up = n.y * 0.5 + 0.5;
    const bounce = (1 - up) * clamp(0.62 + side * 0.42, 0.1, 1.1);
    out.setRGB(0.24 * up + 0.95 * bounce + 0.06, 0.33 * up + 0.84 * bounce + 0.06, 0.42 * up + 0.74 * bounce + 0.06);
    const d = side + n.y * SUN.y;
    if (d > 0 && sunlit(p.x + n.x * 0.5, p.y + n.y * 0.5, p.z + n.z * 0.5, flip)) {
      out.r += 0.86 * d; out.g += 0.82 * d; out.b += 0.72 * d;
    }
  };
}

/** Soft additive glow sprite. */
export function glow(color: THREE.ColorRepresentation, size: number): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.15, 'rgba(255,255,255,0.7)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.14)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(c), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false,
  }));
  s.scale.setScalar(size);
  return s;
}
