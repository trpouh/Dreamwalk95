import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../core/noise';
import { Ink } from '../helium/ink';
import { loft, ring as oval } from '../shared/loft';
import { EYES, GLASS, LAMPS, LAMP_Y, RING, STUMPS } from './layout';
import { K, mesh } from './look';

/** A flat disc facing along `z`, with uv 0..1 across it. */
function disc(r: number, kind: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r, 40), n = g.getAttribute('position').count, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([1, 1, kind, seed], i * 4);
  return g.setAttribute('aFace', new THREE.BufferAttribute(a, 4));
}

/** A band round the ring between two circles. uv in metres: round it, and across it from the first circle. */
function band(r0: number, z0: number, r1: number, z1: number, kind: number, seed: number, steps = 1): THREE.BufferGeometry {
  const N = 220, pos: number[] = [], uv: number[] = [], nor: number[] = [], face: number[] = [], idx: number[] = [], wide = Math.hypot(r1 - r0, z1 - z0), nr = (z1 - z0) / wide, nz = -(r1 - r0) / wide;
  for (let j = 0; j <= steps; j++) for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, t = j / steps, r = r0 + (r1 - r0) * t, c = Math.cos(a), s = Math.sin(a);
    pos.push(r * c, r * s, z0 + (z1 - z0) * t); uv.push(a * RING.inner, wide * t); nor.push(c * nr, s * nr, nz); face.push(1, 1, kind, seed);
    if (i < N && j < steps) { const k = j * (N + 1) + i; idx.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 4)); g.setIndex(idx);
  return g;
}
/** The ring, in its own space: middle at 0, front at z 0. It can turn. */
export function buildRing(): THREE.Group {
  const { inner, outer, deep } = RING, group = new THREE.Group(), mid = (inner + outer) / 2;
  group.add(mesh(mergeGeometries([
    band(outer, 0, inner, 0, K.bone, 1), // its front
    band(inner, 0, inner - 0.85, -1.8, K.rim, 0), // the edge that catches the light
    band(inner - 0.85, -1.8, inner - 0.85, -deep, K.tube, 0, 12),
    band(outer, -14, outer, 0, K.bone, 1),
  ])!));
  EYES.forEach((a, i) => {
    const e = mesh(disc(1.3, K.eye, i)), rim = mesh(new THREE.TorusGeometry(1.38, 0.17, 10, 40));
    const n = rim.geometry.getAttribute('position').count, q = new Float32Array(n * 4); for (let j = 0; j < n; j++) q.set([9, 9, K.metal, i], j * 4); rim.geometry.setAttribute('aFace', new THREE.BufferAttribute(q, 4));
    e.position.set(mid * Math.cos(a), mid * Math.sin(a), 0.25); rim.position.copy(e.position); group.add(e, rim);
  });
  group.position.set(0, RING.y, RING.z);
  return group;
}
/** Where eye i is when the ring has turned by `turn`. */
export const eyeAt = (i: number, turn: number, out: THREE.Vector3) => { const r = (RING.inner + RING.outer) / 2, a = EYES[i] + turn; return out.set(r * Math.cos(a), RING.y + r * Math.sin(a), RING.z + 0.4); };

/** Everything that stands still. */
export function buildWorld(): THREE.Object3D[] {
  const k = new Ink(), dice = rng(29), tubes: THREE.BufferGeometry[] = [];
  /** Storeys from the water up: bottom, top, how far it stands out, and whether a ledge runs along its top. */
  const tower = (x0: number, x1: number, z0: number, z1: number, storeys: readonly (readonly [number, number, number, boolean?])[], seed: number) => {
    storeys.forEach(([y0, y1, out, ledge], i) => {
      const a = x0 - out, b = x1 + out, c = z0 - out, d = z1 + out, h = y1 - y0;
      k.box(a, y0, c, b, y1, d, K.stone, seed + i * 0.31, { under: true });
      if (i) k.box(a + 1.5, y0 - 1.5, c + 1.5, b - 1.5, y0, d - 1.5, K.recess, 0);
      if (ledge) {
        k.box(a - 1.0, y0 - 0.42, c - 1.0, b + 1.0, y0, d + 1.0, K.stone, seed + i * 0.17, { under: true });
        // a rail of pipe on brackets
        for (const o of [0.35, 0.75]) tubes.push(loft([oval(a, y0 + o, d + 0.75, 0.05), oval((a + b) / 2, y0 + o, d + 0.75, 0.05), oval(b, y0 + o, d + 0.75, 0.05)], K.metal, 6));
        for (let x = a + 0.6; x < b; x += 1.1 + dice() * 1.8) tubes.push(loft([oval(x, y0, d + 0.75, 0.045), oval(x, y0 + 0.75 + dice() * 0.3, d + 0.75, 0.045)], K.metal, 5));
      }
      // a few large pieces that really stand out
      for (let j = 0, n = Math.round(((b - a) * h) / 55); j < n; j++) { const w = 0.8 + dice() * 2.6, e = 0.5 + dice() * Math.min(1.8, h * 0.25), x = a + 0.6 + dice() * (b - a - w - 1.2), q = y0 + 0.4 + dice() * Math.max(0.1, h - e - 1); k.box(x, q, d, x + w, q + e, d + 0.15 + dice() * 0.5, K.stone, dice(), { under: true }); }
    });
  };
  tower(47.2, 78, -63, -44, [[-3, 5.7, 0], [5.75, 7.8, -0.6], [8.7, 12.5, 0], [13.4, 19.3, 0.3, true], [20.3, 23.7, 0.3, true], [24.3, 30.5, 1.6], [31.5, 42, 3.2], [43, 52, 2.2], [53, 75, 4.5]], 0.1);
  tower(84, 116, -76, -50, [[-3, 6, 0], [7, 14, 0.6, true], [15, 19, -0.5], [20, 29, 1.2, true], [30, 41, 0.4], [42, 70, 2.8]], 0.53);
  tower(-80, -54, -84, -62, [[-3, 7, 0], [8, 18, 0.5, true], [19, 23, -0.6], [24, 37, 1.5, true], [38, 60, 3]], 0.72);
  tower(-124, -92, -74, -50, [[-3, 5, 0], [6, 9, -0.7], [10, 20, 0.6, true], [21, 27, 0], [28, 55, 2.4]], 0.34);
  // the sill of the gate, seen when the water sinks; steps on either side
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box(s < 0 ? -44 : 23 + i * 2, -6, -54.5 + i * 1.5, s < 0 ? -23 - i * 2 : 44, -1.1 + i * 0.25, -51.5 + i * 1.5, K.stone, 0.4 + i * 0.1);
  // piers of the lamps
  LAMPS.forEach((l, i) => { if (l.trouble !== 'adrift') { k.box(l.x - 1.9, -5, l.z - 1.9, l.x + 1.9, 2.6, l.z + 1.9, K.stone, i * 0.23, { ix: 0.25, iz: 0.25 }); k.box(l.x - 2.1, 2.6, l.z - 2.1, l.x + 2.1, 2.95, l.z + 2.1, K.stone, i * 0.4, { under: true }); } else for (const e of [-3.4, 3.4]) tubes.push(loft([oval(l.x + e, -4, l.z - 1, 0.3), oval(l.x + e, 2.9, l.z - 1, 0.26)], K.wood, 10)); });

  // broken posts
  for (const [x, z, r, h, lean] of STUMPS) tubes.push(stump(x, z, r, h, lean, dice));
  // and in front, near the lens: dark and large. x, z, radius, height, lean
  for (const [x, z, r, h, lean] of [[30.9, 34, 0.52, 3.3, -0.16], [21.1, 32, 0.15, 0.75, -0.55], [26.0, 32, 0.17, 1.15, 0.62], [21.9, 18, 0.15, 0.7, -0.6], [-9, 33, 0.3, 1.6, 0.4], [-28, 35, 0.5, 3.0, 0.2], [-43, 31, 0.2, 1.0, -0.6], [-64, 34, 0.45, 2.7, -0.18], [-83, 32, 0.25, 1.3, 0.5], [50, 33, 0.3, 1.5, 0.5], [70, 35, 0.55, 3.2, 0.14], [89, 32, 0.3, 1.5, -0.5]]) tubes.push(stump(x, z, r, h, lean, dice));
  // the far shore: long, low, and broken
  const banks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 46; i++) { const x = -125 + i * 5.6 + dice() * 4; if (Math.abs(x) < 25) continue; banks.push(bank(x, -33 - dice() * 8, 5 + dice() * 9, 0.14 + dice() * 0.34)); }

  const out = [mesh(k.geometry()), mesh(mergeGeometries(tubes)!), mesh(mergeGeometries(banks)!)];
  const gate = mesh(new THREE.CircleGeometry(RING.inner - 0.8, 128)), n = gate.geometry.getAttribute('position').count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([1, 1, K.gate, 0], i * 4);
  gate.geometry.setAttribute('aFace', new THREE.BufferAttribute(a, 4)); gate.position.set(0, RING.y, RING.z - RING.deep + 0.5);
  return [...out, gate, ...reeds()];
}
function bank(x: number, z: number, r: number, h: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(r, h + 1.6, r * 0.34).translate(x, -1.6, z), n = g.getAttribute('position').count, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([1, 1, K.mud, 0], i * 4);
  return g.setAttribute('aFace', new THREE.BufferAttribute(a, 4));
}
/** A post that broke: splinters at the top. */
function stump(x: number, z: number, r: number, h: number, lean: number, dice: () => number): THREE.BufferGeometry {
  const S = 22, T = 9, pos: number[] = [], uv: number[] = [], face: number[] = [], idx: number[] = [], split = Array.from({ length: S }, (_, i) => 0.55 + 0.45 * Math.abs(Math.sin(i * 1.3 + dice() * 1.2)) ** 2);
  for (let j = 0; j <= T; j++) for (let i = 0; i <= S; i++) {
    const t = j / T, a = (i / S) * Math.PI * 2, top = split[i % S], y = -3 + (h + 3) * t * (0.55 + 0.45 * (t > 0.6 ? 1 - (1 - top) * ((t - 0.6) / 0.4) : 1)) / (0.55 + 0.45), w = r * (1.15 - 0.5 * t) * (1 + 0.13 * Math.sin(a * 5 + x) + 0.07 * Math.sin(a * 13 + x * 3));
    pos.push(x + Math.cos(a) * w + lean * Math.max(0, y), y, z + Math.sin(a) * w); uv.push(i / S, t); face.push(1, 1, K.wood, x);
    if (j < T && i < S) { const k = j * (S + 1) + i; idx.push(k, k + S + 1, k + 1, k + 1, k + S + 1, k + S + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 4)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** A curved blade, one metre tall. */
function blade(front: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), N = 6, pos: number[] = [], uv: number[] = [], face: number[] = [], idx: number[] = [], nor: number[] = [];
  for (let j = 0; j <= N; j++) for (const s of [-1, 1]) { const t = j / N, w = 0.05 * (front ? (1 - t) ** 0.75 * (0.75 + 0.9 * t) : 1 - t ** 1.8) + 0.0008; pos.push(s * w + (front ? 0.13 : 0.22) * t * t, t, 0); uv.push((s + 1) / 2, t); nor.push(0, 0.5, 0.86); face.push(1, 1, K.leaf, front); if (j < N && s < 0) { const k = j * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 4)); g.setIndex(idx);
  return g;
}
function reeds(): THREE.Object3D[] {
  const dice = rng(5), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), groups: [number, THREE.Matrix4[]][] = [[1, []], [0, []]];
  const put = (i: number, x: number, z: number, h: number, wide = 1) => { e.set(0, dice() < 0.5 ? 0 : Math.PI, (dice() - 0.5) * 0.35); groups[i][1].push(m.clone().compose(new THREE.Vector3(x, -0.15, z), q.setFromEuler(e).clone(), new THREE.Vector3(h * 0.9 * wide, h, 1))); };
  // close to the lens, rooted below the picture: one tall stand on the left of the first view, low tufts elsewhere
  const stand = (x: number, w: number, n: number, h: number) => { for (let i = 0; i < n; i++) put(0, x + (dice() + dice() - 1) * w, 35.5 + dice() * 4.5, h * (0.5 + 0.6 * dice()), 1.1); };
  stand(10.6, 1.9, 44, 2.9); stand(13.6, 1.2, 9, 1.7); stand(17.9, 0.5, 8, 1.55); stand(20.1, 0.9, 10, 1.3); stand(23.0, 0.9, 11, 1.35); stand(27.3, 0.8, 6, 1.15); stand(32.6, 0.8, 9, 1.9);
  for (let x = -112; x < 114; x += 3.4 + dice() * 4.5) if (x < 6 || x > 36) stand(x, 0.8 + dice() * 1.8, 7 + Math.floor(dice() * 26), 1.3 + dice() * dice() * 2.0);
  // thin and pale along the far shore
  for (let i = 0; i < 1100; i++) { const x = -118 + dice() * 236; if (Math.abs(x) < 26) continue; put(1, x, -29 - dice() * 8, 0.3 + dice() * 0.7); }
  for (const [x, z] of [...STUMPS.map((s) => [s[0], s[1]]), [GLASS.x, GLASS.z]]) for (let i = 0; i < 9; i++) put(1, x + (dice() - 0.5) * 2, z + (dice() - 0.5) * 1.2, 0.3 + dice() * 0.7);
  return groups.map(([front, l]) => { const g = blade(front), i = new THREE.InstancedMesh(g, mesh(g).material as THREE.Material, l.length); l.forEach((x, n) => i.setMatrixAt(n, x)); i.frustumCulled = false; return i; });
}

export interface Lamp { group: THREE.Group; head: THREE.Group; lens: THREE.Object3D; vines: THREE.Object3D[] }
/** One lamp: a frame, a drum that turns, its glass, and whatever grew over it. */
export function buildLamp(i: number): Lamp {
  const def = LAMPS[i], group = new THREE.Group(), head = new THREE.Group(), k = new Ink(), base = def.trouble === 'adrift' ? 0.45 : 2.95, parts: THREE.BufferGeometry[] = [];
  if (def.trouble === 'adrift') { for (let j = 0; j < 7; j++) k.box(-2.4 + j * 0.7, 0.05, -1.7, -1.78 + j * 0.7, 0.42, 1.7, K.wood, j, { under: true }); }
  for (const z of [-1.0, 1.0]) for (const s of [-1, 1]) parts.push(loft([oval(s * 1.3, base, z, 0.12), oval(0, LAMP_Y, z, 0.10)], K.metal, 8, i));
  parts.push(loft([oval(0, LAMP_Y, -1.15, 0.16), oval(0, LAMP_Y, 1.15, 0.16)], K.metal, 10, i));
  group.add(mesh(k.geometry()), mesh(mergeGeometries(parts)!));
  head.add(mesh(loft([oval(0, -1.15, 0, 0.35), oval(0, -0.95, 0, 0.72), oval(0, -0.2, 0, 0.86), oval(0, 0.95, 0, 0.92), oval(0, 1.05, 0, 1.02), oval(0, 1.12, 0, 1.02)], K.metal, 24, i + 2).rotateZ(-Math.PI / 2)));
  const lens = mesh(new THREE.SphereGeometry(0.9, 24, 12).scale(0.28, 1, 1)), n = lens.geometry.getAttribute('position').count, a = new Float32Array(n * 4), uv = lens.geometry.getAttribute('uv') as THREE.BufferAttribute, p = lens.geometry.getAttribute('position');
  for (let j = 0; j < n; j++) { a.set([1, 1, K.lens, i], j * 4); uv.setXY(j, p.getZ(j) / 1.8 + 0.5, p.getY(j) / 1.8 + 0.5); }
  lens.geometry.setAttribute('aFace', new THREE.BufferAttribute(a, 4)); lens.position.x = 1.45; head.add(lens);
  head.position.y = LAMP_Y; group.add(head);
  const vines: THREE.Object3D[] = [];
  if (def.trouble === 'vines') {
    const dice = rng(61), g = blade(0);
    for (let v = 0; v < 4; v++) { const im = new THREE.InstancedMesh(g, mesh(g).material as THREE.Material, 60), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); for (let j = 0; j < 60; j++) { e.set(0, dice() * 6, Math.PI + (dice() - 0.5) * 1.1); im.setMatrixAt(j, m.compose(new THREE.Vector3((dice() - 0.5) * 2.6, LAMP_Y + 1.1 - dice() * 1.4 - v * 0.3, (dice() - 0.5) * 2 + 0.5), q.setFromEuler(e), new THREE.Vector3(3.4, 1.2 + dice() * 2.6, 1))); } im.frustumCulled = false; vines.push(im); group.add(im); }
  }
  return { group, head, lens, vines };
}
