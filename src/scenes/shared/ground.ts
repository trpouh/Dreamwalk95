import * as THREE from 'three';
import { clamp } from '../../core/noise';

/** Hills on a square grid: the mesh, the shaders and the feet all read the same heights. */
export class Ground {
  readonly heights: Float32Array;
  readonly half: number;
  constructor(readonly n: number, readonly cell: number, raw: (x: number, z: number) => number) {
    this.half = ((n - 1) * cell) / 2;
    this.heights = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.heights[j * n + i] = raw(i * cell - this.half, j * cell - this.half);
  }
  /** Height on exactly the triangles that are drawn. */
  at(x: number, z: number): number {
    const { n, cell, half, heights: h } = this;
    const u = clamp((x + half) / cell, 0, n - 1.001), v = clamp((z + half) / cell, 0, n - 1.001);
    const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * n + i;
    const a = h[k], b = h[k + 1], c = h[k + n], d = h[k + n + 1];
    return f + g <= 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.PlaneGeometry(this.half * 2, this.half * 2, this.n - 1, this.n - 1).rotateX(-Math.PI / 2), p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, this.heights[i]);
    g.computeVertexNormals();
    return g;
  }
}
