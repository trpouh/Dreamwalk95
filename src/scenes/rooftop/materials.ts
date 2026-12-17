import type * as THREE from 'three';
import { fbm, smoothstep, valueNoise } from '../../core/noise';
import { paint, surface } from '../shared/build';

/** Texels per design unit: the painters below think in a coarse grid, this is how finely it is drawn. */
const DETAIL = 4;

/**
 * Paints a texture at DETAIL times its design size and adds what only shows
 * at that resolution: fine grit, pitting and hairline cracks.
 */
function hd(size: number, fn: (x: number, y: number, r: () => number) => number[], seed: number, cracks = 0): THREE.CanvasTexture {
  const t = paint(size * DETAIL, (px, py, r) => {
    const x = px / DETAIL, y = py / DETAIL;
    const grit = fbm(x, y, 3, seed + 60, size);
    let k = 0.86 + grit * 0.28;
    if (grit < 0.24) k *= 0.8; // pits
    if (cracks) {
      // a crack follows the line where a noise field crosses its middle value
      const d = Math.abs(fbm(x / 16, y / 16, 4, seed + 80, size / 16) - 0.5);
      const here = valueNoise(x / 16, y / 16, seed + 90, size / 16) > 0.55;
      if (here && d < 0.006 * cracks) k *= 0.5;
      else if (here && d < 0.012 * cracks) k *= 1.1;
    }
    return fn(x, y, r).map((c) => c * k);
  }, true, seed);
  t.anisotropy = 8;
  return t;
}

/** Grimy survival-horror textures for the rooftop building. */
export function buildMaterials() {
  /** Dirt running down from the top of a surface, 0..1. */
  const drip = (x: number, y: number, s: number, seed: number) => smoothstep(0.45, 0.85, valueNoise(x / 4, y / 28, seed, s / 4));

  const roof = surface(hd(128, (x, y, r) => {
    const g = x % 64 < 1.6 || y % 64 < 1.6;
    const n = fbm(x / 16, y / 16, 5, 2, 8);
    const id = valueNoise(Math.floor(x / 64) * 5.3, Math.floor(y / 64) * 3.9, 3) * 0.2;
    const k = g ? 0.35 : 0.55 + n * 0.6 + id + (r() - 0.5) * 0.14;
    return [128 * k, 100 * k, 102 * k];
  }, 1, 1), 4);
  const concrete = surface(hd(128, (x, y, r) => {
    const n = fbm(x / 12, y / 12, 5, 4, 128 / 12 | 0);
    const row = Math.floor(y / 21.4), seam = y % 21.4 < 1 || (x + (row % 2) * 16) % 32 < 1 ? 0.82 : 1;
    const k = (0.4 + n * 0.85 + (r() - 0.5) * 0.14) * seam * (1 - drip(x, y, 128, 7) * 0.2);
    return [126 * k, 121 * k, 118 * k];
  }, 2, 1.3), 4);
  const rust = surface(hd(64, (x, y, r) => {
    const n = fbm(x / 6, y / 6, 4, 6, 8);
    const k = 0.5 + n * 0.75 + (r() - 0.5) * 0.2;
    return [106 * k, 76 * k, 74 * k];
  }, 3), 1.5);
  const tank = surface(hd(64, (x, y, r) => {
    const k = (x % 16 < 1 || y % 32 < 2 ? 0.7 : 1) * (0.7 + fbm(x / 8, y / 12, 4, 7, 8) * 0.5 + (r() - 0.5) * 0.08) * (1 - drip(x, y, 64, 8) * 0.25);
    return [138 * k, 104 * k, 106 * k];
  }, 4), 3);
  const paper = surface(hd(64, (x, y, r) => {
    const stripe = x % 16 < 8 ? 1 : 0.88, motif = Math.hypot((x % 16) - 4, (y % 16) - 8) < 2.2 ? 0.75 : 1;
    const k = stripe * motif * (0.75 + fbm(x / 12, y / 12, 4, 9, 5) * 0.5 + (r() - 0.5) * 0.06) * (1 - drip(x, y, 64, 11) * 0.35);
    return [150 * k, 142 * k, 104 * k];
  }, 5), 2);
  const ward = surface(hd(64, (x, y, r) => {
    const g = x % 16 < 0.7 || y % 16 < 0.7;
    const k = (g ? 0.6 : 0.95) * (0.75 + fbm(x / 10, y / 10, 4, 10, 6) * 0.45 + (r() - 0.5) * 0.05) * (1 - drip(x, y, 64, 12) * 0.4);
    return [142 * k, 164 * k, 150 * k];
  }, 6), 1.6);
  const boards = surface(hd(64, (x, y, r) => {
    const b = Math.floor(x / 10.7);
    const k = (x % 10.7 < 1 ? 0.45 : 1) * (0.7 + valueNoise(x / 2, y / 24 + b * 9, 3) * 0.4 + (r() - 0.5) * 0.1 + (b % 2) * 0.08);
    return [112 * k, 82 * k, 62 * k];
  }, 7), 1.6);
  const lino = surface(hd(64, (x, y, r) => {
    const a = (Math.floor(x / 32) + Math.floor(y / 32)) % 2;
    const k = (0.75 + fbm(x / 9, y / 9, 4, 13, 7) * 0.45 + (r() - 0.5) * 0.08) * (a ? 1 : 0.66);
    return [134 * k, 136 * k, 122 * k];
  }, 8), 1.6);
  const wood = surface(hd(64, (x, y, r) => {
    const k = 0.7 + valueNoise(x / 3, y / 22, 5) * 0.45 + (r() - 0.5) * 0.08;
    return [124 * k, 86 * k, 60 * k];
  }, 9), 1.2);
  const metal = surface(hd(64, (x, y, r) => {
    const k = 0.7 + fbm(x / 8, y / 8, 4, 14, 8) * 0.5 + (r() - 0.5) * 0.08 - drip(x, y, 64, 15) * 0.25;
    return [120 * k, 128 * k, 130 * k];
  }, 10), 1.2);
  const cloth = surface(hd(32, (x, y, r) => {
    const k = 0.8 + (Math.floor(x * 2) + Math.floor(y * 2)) % 2 * 0.06 + fbm(x / 6, y / 6, 3, 16) * 0.3 + (r() - 0.5) * 0.06;
    return [200 * k, 194 * k, 180 * k];
  }, 11), 0.8);
  /** A panelled door, one texture = one leaf. */
  const doorTex = hd(64, (x, y, r) => {
    const px = x % 32, py = y % 32;
    const edge = px < 5 || px > 27 || py < 4 || py > 28;
    const bevel = !edge && (px < 5.8 || py > 27.2) ? 0.6 : !edge && (px > 26.2 || py < 4.8) ? 1.25 : 1;
    const k = bevel * (edge ? 1 : 0.88) * (0.7 + valueNoise(x / 3, y / 14, 6) * 0.35 + (r() - 0.5) * 0.08) * (y < 10 ? 0.8 : 1);
    return [112 * k, 96 * k, 92 * k];
  }, 12);
  const door = surface(doorTex, 1);
  const plain = surface(null, 1);
  return { roof, concrete, rust, tank, paper, ward, boards, lino, wood, metal, cloth, door, plain };
}
export type Materials = ReturnType<typeof buildMaterials>;
