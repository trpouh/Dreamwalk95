import * as THREE from 'three';
import { fbm, rng } from '../../core/noise';
import { ROCKS, rockShape } from './layout';
import { WORLD_VERT, paint } from './paint';

/** The tiled plain, the rocks that break through it and the mountains around it. */

export function buildFloor(): THREE.Mesh {
  const g = new THREE.CircleGeometry(900, 96).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, paint(WORLD_VERT, /* glsl */ `
    varying vec3 vP;
    float line(float x, float w) { float p = fwidth(x); float d = abs(fract(x + 0.5) - 0.5); return (1.0 - smoothstep(w, w + p * 1.3, d)) * min(1.0, 0.35 + w * 1.6 / p); }
    void main() {
      vec2 p = vP.xz;
      vec3 v = vP - cameraPosition; float dist = length(v); v /= dist;
      float s = sunlit(vP + vec3(0.0, 0.01, 0.0));
      // slabs: long rows of uneven depth, wide columns
      float zz = p.y * 0.82 + 0.33 * sin(p.y * 1.9) + 0.2 * sin(p.y * 4.7 + 1.0), xx = p.x / 2.35 + 0.18 * sin(floor(zz) * 0.0) ;
      vec2 id = vec2(floor(xx + 0.5), floor(zz + 0.5));
      float wear = fbm3(p * vec2(0.9, 2.6)), fine = vn(p * vec2(30.0, 60.0));
      vec3 tile = vec3(0.85, 0.845, 0.835) * (0.94 + 0.07 * h21(id)) * (0.93 + 0.11 * wear);
      // stains, scratches and stipple
      tile *= 1.0 - 0.16 * smoothstep(0.62, 0.9, vn(p * vec2(6.0, 17.0))) * smoothstep(0.4, 0.7, vn(p * 0.7));
      tile *= 1.0 - 0.1 * step(0.8, fine) * smoothstep(20.0, 4.0, dist);
      // far off, the rows run together into streaks
      float streak = vn(vec2(p.x * 0.02 + 3.0, p.y * 0.35)) * 0.6 + vn(vec2(p.x * 0.05, p.y * 0.11 + 9.0)) * 0.4;
      float far = smoothstep(18.0, 75.0, dist);
      vec3 c = tile * light(s, 1.0);
      c = mix(c, mix(uAmb * 0.92, uLit * 0.92, smoothstep(0.38, 0.66, streak)), far * 0.62);
      // polish: the sky and the towers lie faintly in the floor
      vec3 r = reflect(v, vec3(0.0, 1.0, 0.0));
      float fres = 0.10 + 0.5 * pow(1.0 - max(r.y, 0.0), 4.0);
      vec3 jr = normalize(r + vec3(vn(p * 210.0) - 0.5, 0.0, vn(p * 210.0 + 9.0) - 0.5) * 0.03);
      float t = towers(vP, jr);
      vec3 sky = skyAt(max(jr.y, 0.0));
      vec3 mir = mix(sky, uAmb * vec3(0.30, 0.24, 0.22), step(t, 9000.0) * exp(-t * 0.02));
      float shine = fres * mix(1.0, 0.35, s) * (1.0 + 1.3 * uWet) * (1.0 - far * 0.7);
      c = mix(c, mir, clamp(shine, 0.0, 0.75));
      // ink
      vec3 ink = mix(vec3(0.30, 0.22, 0.2), vec3(0.09, 0.14, 0.19), 1.0 - s) * (0.4 + 0.6 * dot(uAmb + uSunC * s, vec3(0.45)));
      float rows = line(zz, 0.0055) * (0.75 + 0.25 * vn(p * 9.0)), cols = line(xx, 0.0018);
      c = mix(c, ink, rows * mix(0.88, 0.42, smoothstep(12.0, 60.0, dist)) * smoothstep(420.0, 80.0, dist));
      c = mix(c, ink, cols * 0.85 * smoothstep(70.0, 14.0, dist));
      // rain rings
      if (uWet > 0.01) {
        vec2 q = p * 2.2, i = floor(q); float h = h21(i), a = fract(uTime * 0.9 + h * 7.0);
        float ring = smoothstep(0.05, 0.0, abs(length(fract(q) - 0.3 - 0.4 * vec2(h, fract(h * 31.0))) - a * 0.28)) * (1.0 - a);
        float outside = 1.0 - step(abs(p.x), 13.0) * step(-8.0, p.y) * step(p.y, 16.0);
        c += ring * uWet * outside * 0.22 * smoothstep(26.0, 5.0, dist);
      }
      c = mix(c, uHaze, smoothstep(90.0, 700.0, dist) * 0.75);
      gl_FragColor = vec4(c, 1.0);
    }`));
  m.name = 'floor';
  return m;
}

const ROCK_FRAG = /* glsl */ `
  varying vec3 vP, vN; varying vec2 vUv;
  uniform float uFar;
  void main() {
    vec3 n = normalize(vN);
    float k = mix(1.0, 0.085, uFar);
    vec2 q = vP.xz * k; float y = vP.y * k;
    // crags: strokes running down the slope, broken by ledges
    float across = dot(q, normalize(vec2(-n.z, n.x) + 1e-4));
    float crag = fbm3(vec2(across * 3.4, y * 1.5)) , ledge = vn(vec2(across * 1.1, y * 7.0 + 2.0 * vn(q)));
    vec3 b = normalize(n + vec3(vn(q * 5.0) - 0.5, vn(q * 5.0 + 11.0) - 0.5, vn(q * 5.0 + 23.0) - 0.5) * 0.55 + vec3(vn(q * 13.0) - 0.5, 0.0, vn(q * 13.0 + 7.0) - 0.5) * 0.35);
    float d = dot(b, uSun);
    float s = smoothstep(0.12, 0.62, d);
    vec3 stone = mix(vec3(0.40, 0.31, 0.24), vec3(0.72, 0.57, 0.42), smoothstep(0.3, 0.75, crag * 0.6 + ledge * 0.4));
    vec3 c = stone * light(s * 0.95, 0.72 + 0.3 * n.y);
    float ink = smoothstep(0.55, 0.33, crag) * 0.6 + smoothstep(0.3, 0.12, ledge) * 0.5 + (1.0 - s) * 0.25;
    c = mix(c, vec3(0.10, 0.12, 0.17) * (0.35 + dot(uAmb, vec3(0.6))), clamp(ink, 0.0, 0.86));
    c += uLit * 0.10 * s * step(0.66, ledge);
    float dist = distance(vP, cameraPosition);
    vec3 air = mix(uDeep, uLow, 0.35);
    c = mix(c, air, uFar * (0.2 + 0.62 * smoothstep(260.0, 560.0, dist)));
    c = mix(c, uHaze, uFar * 0.55 * smoothstep(16.0, 0.0, vP.y) * smoothstep(200.0, 420.0, dist));
    gl_FragColor = vec4(c, 1.0);
  }`;

export function buildRocks(): THREE.Mesh {
  const p: number[] = [], ix: number[] = [];
  for (const q of ROCKS) {
    const nx = Math.min(110, Math.ceil(q.rx * 9)), nz = Math.max(16, Math.min(70, Math.ceil(q.rz * 9))), at = p.length / 3;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = q.x + (i / nx * 2 - 1) * q.rx, z = q.z + (j / nz * 2 - 1) * q.rz;
      p.push(x, rockShape(q, x, z), z);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = at + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      if (Math.max(p[a * 3 + 1], p[b * 3 + 1], p[c * 3 + 1], p[d * 3 + 1]) <= 0) continue;
      ix.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return new THREE.Mesh(g, paint(WORLD_VERT, ROCK_FRAG, { uFar: { value: 0 } }));
}

/** A ring of mountains that travels with the eye: [angle, distance, height, width] for the ones in the picture. */
const PEAKS = [[-0.253, 300, 37, 34], [-0.03, 330, 23, 24], [0.276, 290, 45, 27], [0.225, 250, 15, 26], [-0.42, 480, 48, 60], [0.49, 420, 36, 50], [-0.1, 520, 40, 40], [0.12, 540, 36, 46], [-0.72, 430, 42, 60], [0.6, 520, 40, 60]];

export async function buildMountains(): Promise<THREE.Mesh> {
  const A = 1500, R = 64, p = new Float32Array((A + 1) * (R + 1) * 3), ix: number[] = [], r = rng(41);
  const more = Array.from({ length: 34 }, () => { const a = 0.85 + r() * 4.6; return [a, 270 + r() * 270, 14 + r() * 34, 22 + r() * 40]; });
  const peaks = [...PEAKS, ...more].map(([a, d, h, w]) => ({ x: Math.sin(a) * d, z: -Math.cos(a) * d, h, w }));
  let since = performance.now();
  for (let i = 0; i <= A; i++) {
    if (performance.now() - since > 7) { await new Promise((f) => setTimeout(f)); since = performance.now(); }
    const a = (i % A) / A * Math.PI * 2;
    const near = peaks.filter((q) => Math.abs(Math.atan2(Math.sin(a - Math.atan2(q.x, -q.z)), Math.cos(a - Math.atan2(q.x, -q.z)))) < 0.5);
    for (let j = 0; j <= R; j++) {
      const d = 215 + 400 * Math.pow(j / R, 1.15), x = Math.sin(a) * d, z = -Math.cos(a) * d;
      const n = fbm(x * 0.03 + 50, z * 0.03 + 50, 6, 4), ridge = 1 - Math.abs(n * 2 - 1) * 1.9, small = fbm(x * 0.13, z * 0.13, 4, 9) - 0.5;
      let h = (4 + 15 * Math.min(1, j / R * 1.3)) * Math.max(0, ridge * ridge - 0.14) * 1.2;
      for (const q of near) {
        const e = Math.hypot(x - q.x, z - q.z) / q.w;
        if (e < 1.7) h = Math.max(h, q.h * (Math.pow(Math.max(0, 1 - e / 1.7), 1.45) * (0.62 + 0.62 * ridge) * 1.12));
      }
      h += small * (1.5 + h * 0.3);
      p.set([x, j === 0 || j === R ? -4 : h - 1.2, z], (i * (R + 1) + j) * 3);
    }
  }
  for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) {
    const a = i * (R + 1) + j, b = a + R + 1;
    ix.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  // the seam
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let j = 0; j <= R; j++) n.copyAt(A * (R + 1) + j, n, j);
  const m = new THREE.Mesh(g, paint(WORLD_VERT, ROCK_FRAG, { uFar: { value: 1 } }, { side: THREE.DoubleSide }));
  m.frustumCulled = false;
  return m;
}
