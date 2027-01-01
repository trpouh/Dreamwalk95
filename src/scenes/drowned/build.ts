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

/** The ring, in its own space: middle at 0, front at z 0. It can turn. */
export function buildRing(): THREE.Group {
  const k = new Ink(), dice = rng(11), { inner, outer, deep } = RING, N = 96;
  const at = (r: number, a: number, z: number) => [r * Math.cos(a), r * Math.sin(a), z] as const;
  for (let i = 0; i < N; i++) {
    const gap = i % 4 === 0 ? 0.004 : 0.0005, a = (i / N) * Math.PI * 2 + gap, b = ((i + 1) / N) * Math.PI * 2 - gap, s = Math.floor(i / 4) * 0.13, out = outer + (Math.floor(i / 4) % 3 === 0 ? 0.5 : 0), step = 0.9;
    // front, with a step in it; the edge that catches the light; then the long way in
    k.quad(at(out, b, 0), at(out, a, 0), at(inner + 1.5, a, 0), at(inner + 1.5, b, 0), K.ring, s);
    k.quad(at(inner + 1.5, b, 0), at(inner + 1.5, a, 0), at(inner + 1.5, a, -step), at(inner + 1.5, b, -step), K.ring, s + 0.2);
    k.quad(at(inner + 1.5, b, -step), at(inner + 1.5, a, -step), at(inner, a, -step), at(inner, b, -step), K.ring, s + 0.3);
    k.quad(at(out, a, 0), at(out, b, 0), at(out, b, -deep), at(out, a, -deep), K.ring, s + 0.5);
    for (let j = 0, z = -step; z > -deep; j++) {
      const z1 = Math.max(-deep, z - (j % 2 ? 1.1 : 5.2)), r = inner + (j % 2 ? 0.55 : 0);
      k.quad(at(r, a, z), at(r, b, z), at(r, b, z1), at(r, a, z1), K.ring, s + j * 0.17);
      k.quad(at(inner, a, z1), at(inner, b, z1), at(inner + 0.55, b, z1), at(inner + 0.55, a, z1), K.ring, s);
      z = z1;
    }
    if (dice() < 0.34) { const r0 = inner + 2 + dice() * 1.2, r1 = r0 + 0.8 + dice() * 0.9, h = 0.25 + dice() * 0.6; k.quad(at(r1, b, h), at(r1, a, h), at(r0, a, h), at(r0, b, h), K.ring, s + 0.7); k.quad(at(r0, b, h), at(r0, a, h), at(r0, a, 0), at(r0, b, 0), K.ring, s); k.quad(at(r1, a, h), at(r1, b, h), at(r1, b, 0), at(r1, a, 0), K.ring, s); k.quad(at(r1, a, h), at(r1, a, 0), at(r0, a, 0), at(r0, a, h), K.ring, s); k.quad(at(r1, b, 0), at(r1, b, h), at(r0, b, h), at(r0, b, 0), K.ring, s); }
  }
  const group = new THREE.Group(), mid = (inner + outer) / 2 + 0.7;
  group.add(mesh(k.geometry()));
  EYES.forEach((a, i) => {
    const e = mesh(disc(1.75, K.eye, i)), rim = mesh(new THREE.TorusGeometry(1.85, 0.3, 10, 36));
    const n = rim.geometry.getAttribute('position').count, q = new Float32Array(n * 4); for (let j = 0; j < n; j++) q.set([9, 9, K.metal, i], j * 4); rim.geometry.setAttribute('aFace', new THREE.BufferAttribute(q, 4));
    e.position.set(mid * Math.cos(a), mid * Math.sin(a), 1.0); rim.position.copy(e.position); group.add(e, rim);
  });
  group.position.set(0, RING.y, RING.z);
  return group;
}
/** Where eye i is when the ring has turned by `turn`. */
export const eyeAt = (i: number, turn: number, out: THREE.Vector3) => { const r = (RING.inner + RING.outer) / 2 + 0.7, a = EYES[i] + turn; return out.set(r * Math.cos(a), RING.y + r * Math.sin(a), RING.z + 1.2); };

/** Everything that stands still. */
export function buildWorld(): THREE.Object3D[] {
  const k = new Ink(), dice = rng(29), tubes: THREE.BufferGeometry[] = [];
  const tower = (x0: number, x1: number, z0: number, z1: number, tiers: readonly (readonly [number, number])[], seed: number) => {
    let y = -4;
    tiers.forEach(([h, out], i) => {
      const a = x0 - out, b = x1 + out, c = z0 - out, d = z1 + out;
      k.box(a, y, c, b, y + h, d, K.stone, seed + i * 0.31, { under: true });
      // a ledge over a dark gap, and pipes along it
      k.box(a - 0.9, y + h, c - 0.9, b + 0.9, y + h + 0.35, d + 0.9, K.stone, seed + i * 0.17, { under: true }); k.box(a + 0.9, y + h + 0.35, c + 0.9, b - 0.9, y + h + 1.15, d - 0.9, K.stone, seed + 0.9);
      for (const o of [0.25, 0.55]) tubes.push(loft([oval(a, y + h + 0.5, d + 0.9 - o, 0.09), oval((a + b) / 2, y + h + 0.45, d + 0.9 - o, 0.09), oval(b, y + h + 0.5, d + 0.9 - o, 0.09)], K.metal, 8));
      // machinery standing out from the walls
      for (let j = 0, n = Math.round((b - a) * h / 26); j < n; j++) { const w = 0.6 + dice() * 2.6, e = 0.4 + dice() * Math.min(2.4, h * 0.3), x = a + 0.4 + dice() * (b - a - w - 0.8), q = y + 0.4 + dice() * Math.max(0.1, h - e - 0.9), o = 0.2 + dice() * 0.7; k.box(x, q, d, x + w, q + e, d + o, K.stone, dice(), { under: true }); }
      for (let j = 0, n = Math.round((d - c) * h / 34); j < n; j++) { const w = 0.6 + dice() * 2.2, e = 0.4 + dice() * Math.min(2.2, h * 0.3), z = c + 0.4 + dice() * (d - c - w - 0.8), q = y + 0.4 + dice() * Math.max(0.1, h - e - 0.9), o = 0.2 + dice() * 0.6; k.box(a - o, q, z, a, q + e, z + w, K.stone, dice(), { under: true }); }
      y += h + 1.15;
    });
  };
  tower(44, 74, -66, -44, [[10, 0], [3.4, -0.7], [5.6, 0.2], [8.4, 0.7], [6.2, 1.0], [11, 2.6], [5, 0.5], [14, 3.4], [9, 1], [16, 4]], 0.1);
  tower(80, 112, -76, -50, [[7, 0], [9, 0.8], [4, -0.6], [12, 1.8], [7, 0.4], [18, 2.4]], 0.5);
  tower(-76, -50, -96, -74, [[9, 0], [12, 1.2], [5, -1], [13, 1.6]], 0.7);
  tower(-118, -88, -78, -52, [[8, 0], [6, -1], [13, 1.4], [6, 0], [15, 2.5]], 0.3);
  // a fallen arm between the ring and the tower
  for (let i = 0; i < 9; i++) k.box(36 + i * 1.1, 46 + i * 3.1, -74, 41 + i * 1.1, 49.4 + i * 3.1, -62, K.stone, i * 0.21, { under: true });
  // the sill of the gate, seen when the water sinks; steps on either side
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box(s < 0 ? -44 : 15 + i * 2, -6, -53 + i * 1.5, s < 0 ? -15 - i * 2 : 44, -0.9 + i * 0.35, -50 + i * 1.5, K.stone, 0.4 + i * 0.1);
  // piers of the lamps
  LAMPS.forEach((l, i) => { if (l.trouble !== 'adrift') { k.box(l.x - 1.9, -5, l.z - 1.9, l.x + 1.9, 2.6, l.z + 1.9, K.stone, i * 0.23, { ix: 0.25, iz: 0.25 }); k.box(l.x - 2.1, 2.6, l.z - 2.1, l.x + 2.1, 2.95, l.z + 2.1, K.stone, i * 0.4, { under: true }); } else for (const e of [-3.4, 3.4]) tubes.push(loft([oval(l.x + e, -4, l.z - 1, 0.3), oval(l.x + e, 2.9, l.z - 1, 0.26)], K.wood, 10)); });

  // broken posts
  for (const [x, z, r, h, lean] of STUMPS) tubes.push(stump(x, z, r, h, lean, dice));
  for (const [x, z, h, lean] of [[24, 15, 4.6, -0.22], [-9, 13.5, 1.7, 0.5], [-58, 15, 3.9, 0.2], [66, 14.5, 3.4, 0.3], [-90, 14, 4.8, -0.15], [1, 12.5, 1.1, -0.6]]) tubes.push(stump(x, z, h * 0.16, h, lean, dice));
  // banks of mud at the far side and round the front
  const banks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 34; i++) { const back = i < 22, x = back ? -108 + i * 10 + dice() * 5 : -105 + (i - 22) * 19 + dice() * 9; if (back && Math.abs(x) < 22) continue; banks.push(bank(x, back ? -20 - dice() * 9 : 15 + dice() * 4, 5 + dice() * 7, back ? 0.5 + dice() * 0.7 : 0.25)); }

  const out = [mesh(k.geometry()), mesh(mergeGeometries(tubes)!), mesh(mergeGeometries(banks)!)];
  const gate = mesh(new THREE.CircleGeometry(RING.inner - 0.02, 96)), n = gate.geometry.getAttribute('position').count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([1, 1, K.gate, 0], i * 4);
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
    const t = j / T, a = (i / S) * Math.PI * 2, top = split[i % S], y = -3 + (h + 3) * t * (0.55 + 0.45 * (t > 0.6 ? 1 - (1 - top) * ((t - 0.6) / 0.4) : 1)) / (0.55 + 0.45), w = r * (1.15 - 0.45 * t) * (1 + 0.12 * Math.sin(a * 5 + x));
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
  for (let j = 0; j <= N; j++) for (const s of [-1, 1]) { const t = j / N, w = 0.05 * (1 - t ** 1.8) + 0.001; pos.push(s * w + 0.22 * t * t, t, 0); uv.push((s + 1) / 2, t); nor.push(0, 0.5, 0.86); face.push(1, 1, K.leaf, front); if (j < N && s < 0) { const k = j * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 4)); g.setIndex(idx);
  return g;
}
function reeds(): THREE.Object3D[] {
  const dice = rng(5), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), groups: [number, THREE.Matrix4[]][] = [[1, []], [0, []]];
  const put = (i: number, x: number, z: number, h: number, wide = 1) => { e.set(0, dice() < 0.5 ? 0 : Math.PI, (dice() - 0.5) * 0.35); groups[i][1].push(m.clone().compose(new THREE.Vector3(x, -0.15, z), q.setFromEuler(e).clone(), new THREE.Vector3(h * 0.9 * wide, h, 1))); };
  // dark clumps in front, tall at the left of the first picture
  for (const [x, n, h] of [[-16, 70, 5.0], [-10, 26, 2.6], [3, 22, 1.5], [13, 22, 1.5], [30, 30, 2.4], [-34, 40, 2.8], [-44, 24, 2.6], [-64, 30, 3.0], [-76, 46, 3.0], [48, 40, 3.2], [73, 22, 2.4], [94, 50, 4], [-97, 50, 4.2]]) for (let i = 0; i < n; i++) put(0, x + (dice() + dice() - 1) * 6.5, 12.5 + dice() * 4, h * (0.45 + 0.65 * dice()));
  // and round the edges of the water
  for (let i = 0; i < 900; i++) { const x = -110 + dice() * 220; if (Math.abs(x) < 19) continue; put(1, x, -16 - dice() * 13, 0.7 + dice() * 1.7); }
  for (const [x, z] of [...STUMPS.map((s) => [s[0], s[1]]), [GLASS.x, GLASS.z]]) for (let i = 0; i < 12; i++) put(1, x + (dice() - 0.5) * 3, z + (dice() - 0.5) * 1.2, 0.5 + dice() * 1.1);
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
