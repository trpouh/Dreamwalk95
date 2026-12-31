import * as THREE from 'three';
import { fbm } from '../../core/noise';

/** One cross-section of a rounded body: centre, half width (sideways) and half depth. */
export interface Ring { at: readonly [number, number, number]; w: number; d: number }

/**
 * A closed, smooth skin through a row of ellipses, for animals, limbs and robes.
 * Carries the same attributes as `Ink`, so both can be merged; `uv.y` runs 0..1 along it.
 */
export function loft(rings: readonly Ring[], kind: number, segs = 14, seed = 0): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], face: number[] = [], index: number[] = [];
  const tan = new THREE.Vector3(), side = new THREE.Vector3(1, 0, 0), out = new THREE.Vector3(), v = new THREE.Vector3();
  const at = rings.map((r) => new THREE.Vector3(...r.at));
  const put = (i: number, w: number, d: number, push = 0) => {
    tan.copy(at[Math.min(i + 1, at.length - 1)]).sub(at[Math.max(i - 1, 0)]).normalize();
    side.set(1, 0, 0).addScaledVector(tan, -tan.x).normalize();
    out.crossVectors(tan, side);
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      v.copy(at[i]).addScaledVector(side, Math.sin(a) * w).addScaledVector(out, Math.cos(a) * d).addScaledVector(tan, push);
      pos.push(v.x, v.y, v.z);
      uv.push(j / segs, i / (rings.length - 1));
      face.push(1, 1, kind, seed);
    }
  };
  // round caps at both ends
  const last = rings.length - 1, A = rings[0], B = rings[last];
  put(0, 0, 0, -Math.min(A.w, A.d) * 0.5);
  put(0, A.w * 0.7, A.d * 0.7, -Math.min(A.w, A.d) * 0.32);
  rings.forEach((r, i) => put(i, r.w, r.d));
  put(last, B.w * 0.7, B.d * 0.7, Math.min(B.w, B.d) * 0.32);
  put(last, 0, 0, Math.min(B.w, B.d) * 0.5);
  const n = segs + 1;
  for (let i = 0; i < rings.length + 3; i++) for (let j = 0; j < segs; j++) {
    const a = i * n + j, b = a + n;
    index.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  // close the seam
  const N = g.getAttribute('normal');
  for (let i = 0; i < rings.length + 4; i++) {
    const a = i * n, b = a + segs;
    v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
    N.setXYZ(a, v.x, v.y, v.z);
    N.setXYZ(b, v.x, v.y, v.z);
  }
  // the winding depends on the direction of travel: make normals point away from the middle
  const mid = Math.floor(rings.length / 2) + 1, k = mid * n;
  v.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]).sub(at[mid - 2 < 0 ? 0 : Math.min(last, mid - 2)]);
  if (v.x * N.getX(k) + v.y * N.getY(k) + v.z * N.getZ(k) < 0) {
    for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    g.setIndex(index);
  }
  return g;
}

export const ring = (x: number, y: number, z: number, w: number, d = w): Ring => ({ at: [x, y, z], w, d });

/**
 * Cloth hung on a body: rings of ellipses, made finer, with folds that start at
 * the shoulders and grow towards the hem. `uv.y` is 1 on the crest of a fold and 0 in its valley.
 */
export function drape(rings: readonly Ring[], deep: number, count: number, seed: number, kind: number): THREE.BufferGeometry {
  const S = 120, T = (rings.length - 1) * 9, pos: number[] = [], uv: number[] = [], face: number[] = [], idx: number[] = [];
  const mixed = (f: (r: Ring) => number, t: number) => { const i = Math.min(rings.length - 2, Math.floor(t)), g = t - i, at = (j: number) => f(rings[Math.max(0, Math.min(rings.length - 1, j))]), a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); return b + 0.5 * g * (c - a + g * (2 * a - 5 * b + 4 * c - d + g * (3 * (b - c) + d - a))); };
  const y0 = rings[0].at[1], y1 = rings[rings.length - 1].at[1];
  for (let j = 0; j <= T; j++) for (let i = 0; i <= S; i++) {
    const t = (j / T) * (rings.length - 1), a = ((i % S) / S) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), y = mixed((r) => r.at[1], t), fall = Math.max(0, Math.min(1, 1 - (y - y0) / (y1 - y0)));
    // folds wander and merge on their way down
    const w = (fbm(s * 1.6 + seed, c * 1.6 + y * 1.1 + seed, 3, 7) - 0.5) * 5, f1 = 0.5 + 0.5 * Math.sin(a * count + w), f2 = 0.5 + 0.5 * Math.sin(a * (count * 2 + 1) - w * 1.7 + 2), crest = f1 ** 1.5 * 0.7 + f2 * 0.3;
    const push = 1 + deep * fall ** 0.75 * (crest - 0.45) * (0.6 + 0.8 * fbm(s * 2 + 30, c * 2 + 30 + seed, 2, 8));
    pos.push(mixed((r) => r.at[0], t) + s * mixed((r) => r.w, t) * push, y + (j === 0 ? 0.02 * Math.sin(a * 5 + seed) : 0), mixed((r) => r.at[2], t) + c * mixed((r) => r.d, t) * push);
    uv.push(i / S, 1 - (1 - crest) * Math.min(1, fall * 1.6)); face.push(1, 1, kind, 0);
    if (j < T && i < S) { const n = j * (S + 1) + i; idx.push(n, n + 1, n + S + 2, n, n + S + 2, n + S + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 4));
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.getAttribute('normal');
  for (let j = 0; j <= T; j++) { const p = j * (S + 1), q = p + S, x = N.getX(p) + N.getX(q), y = N.getY(p) + N.getY(q), z = N.getZ(p) + N.getZ(q), l = Math.hypot(x, y, z) || 1; N.setXYZ(p, x / l, y / l, z / l); N.setXYZ(q, x / l, y / l, z / l); }
  return g;
}
