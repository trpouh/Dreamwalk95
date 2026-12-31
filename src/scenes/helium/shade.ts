import * as THREE from 'three';
import { DECK_Y, PLAZAS, PLAZA_BOX, SUN, plazaEdge } from './layout';
import type { CityWorld } from './world';

/**
 * Shadows for the whole city in one picture: for every spot, the height below
 * which the sun does not reach. One sweep away from the sun fills it in, and
 * the shader only has to compare heights.
 */
const N = 2048, SIZE = 5400;

export function bakeShade(world: CityWorld): { texture: THREE.DataTexture; size: number } {
  const h = new Float32Array(N * N), cell = SIZE / N;
  const at = (v: number) => (v / SIZE + 0.5) * N - 0.5;
  for (const s of world.solids) {
    const i0 = Math.max(0, Math.ceil(at(s.x0))), i1 = Math.min(N - 1, Math.floor(at(s.x1)));
    const j0 = Math.max(0, Math.ceil(at(s.z0))), j1 = Math.min(N - 1, Math.floor(at(s.z1)));
    const cx = at(s.x0 + s.r), cz = at(s.z0 + s.r), r2 = (s.r / cell) ** 2;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (s.r && (i - cx) ** 2 + (j - cz) ** 2 > r2) continue;
      if (h[j * N + i] < s.y1) h[j * N + i] = s.y1;
    }
  }
  for (const p of PLAZAS) {
    for (let j = Math.ceil(at(p.z - PLAZA_BOX)); j <= at(p.z + PLAZA_BOX); j++) for (let i = Math.ceil(at(-PLAZA_BOX)); i <= at(PLAZA_BOX); i++) {
      const x = ((i + 0.5) / N - 0.5) * SIZE, z = ((j + 0.5) / N - 0.5) * SIZE;
      if (h[j * N + i] < DECK_Y && plazaEdge(x, z - p.z, p.r, p.cross) < 0) h[j * N + i] = DECK_Y;
    }
  }
  // the sun stands towards -x and a little -z: go column by column away from it
  const sh = new Float32Array(N * N), slope = -SUN.z / -SUN.x;
  const drop = (cell * Math.hypot(1, slope) * SUN.y) / Math.hypot(SUN.x, SUN.z);
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    const a = j * N + i - 1, b = a - N;
    sh[j * N + i] = Math.max(0, Math.max(h[a], sh[a]) * (1 - slope) + Math.max(h[b], sh[b]) * slope - drop);
  }
  const half = new Uint16Array(N * N);
  for (let k = 0; k < half.length; k++) half[k] = THREE.DataUtils.toHalfFloat(sh[k]);
  const texture = new THREE.DataTexture(half, N, N, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, size: SIZE };
}
