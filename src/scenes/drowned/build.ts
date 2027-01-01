import * as THREE from 'three';
import { rng } from '../../core/noise';
import type { Kit } from '../shared/kit';
import { EYES, GLASS, LAMPS, LAMP_Y, RING, STUMPS } from './layout';
import { K, mesh } from './look';

/** Puts the models from Blender (tools/drowned) in their places. */

/** The ring, in its own space: middle at 0, front at z 0. It can turn. */
export function buildRing(kit: Kit): THREE.Group {
  const group = new THREE.Group(), mid = (RING.inner + RING.outer) / 2;
  group.add(kit.part('ring'));
  EYES.forEach((a, i) => { const e = kit.part('eye', i); e.position.set(mid * Math.cos(a), mid * Math.sin(a), 0.32); group.add(e); });
  group.position.set(0, RING.y, RING.z);
  return group;
}
/** Where eye i is when the ring has turned by `turn`. */
export const eyeAt = (i: number, turn: number, out: THREE.Vector3) => { const r = (RING.inner + RING.outer) / 2, a = EYES[i] + turn; return out.set(r * Math.cos(a), RING.y + r * Math.sin(a), RING.z + 0.4); };

/** Everything that stands still: towers, piers, posts, the far shore, reeds, and the dark inside the ring. */
export function buildWorld(kit: Kit): THREE.Object3D[] {
  const gate = mesh(new THREE.CircleGeometry(RING.inner - 0.8, 128)), n = gate.geometry.getAttribute('position').count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([1, 1, K.gate, 0], i * 4);
  gate.geometry.setAttribute('aFace', new THREE.BufferAttribute(a, 4)); gate.position.set(0, RING.y, RING.z - RING.deep + 0.5);
  return [...['tower0', 'tower1', 'tower2', 'tower3', 'stone', 'posts', 'banks'].map((p) => kit.part(p)), gate, ...reeds(kit)];
}
function reeds(kit: Kit): THREE.Object3D[] {
  const dice = rng(5), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), groups: [number, THREE.Matrix4[]][] = [[1, []], [0, []]];
  const put = (i: number, x: number, z: number, h: number, wide = 1) => { e.set(0, dice() < 0.5 ? 0 : Math.PI, (dice() - 0.5) * 0.35); groups[i][1].push(m.clone().compose(new THREE.Vector3(x, -0.15, z), q.setFromEuler(e).clone(), new THREE.Vector3(h * 0.9 * wide, h, 1))); };
  // close to the lens, rooted below the picture: one tall stand on the left of the first view, low tufts elsewhere
  const stand = (x: number, w: number, n: number, h: number) => { for (let i = 0; i < n; i++) put(0, x + (dice() + dice() - 1) * w, 35.5 + dice() * 4.5, h * (0.5 + 0.6 * dice()), 1.1); };
  stand(10.6, 1.9, 44, 2.9); stand(13.6, 1.2, 9, 1.7); stand(17.9, 0.5, 8, 1.55); stand(20.1, 0.9, 10, 1.3); stand(23.0, 0.9, 11, 1.35); stand(27.3, 0.8, 6, 1.15); stand(32.6, 0.8, 9, 1.9);
  for (let x = -112; x < 114; x += 3.4 + dice() * 4.5) if (x < 6 || x > 36) stand(x, 0.8 + dice() * 1.8, 7 + Math.floor(dice() * 26), 1.3 + dice() * dice() * 2.0);
  // thin and pale along the far shore
  for (let i = 0; i < 1100; i++) { const x = -118 + dice() * 236; if (Math.abs(x) < 26) continue; put(1, x, -29 - dice() * 8, 0.3 + dice() * 0.7); }
  for (const [x, z] of [...STUMPS.map((s) => [s[0], s[1]]), [GLASS.x, GLASS.z]]) for (let i = 0; i < 9; i++) put(1, x + (dice() - 0.5) * 2, z + (dice() - 0.5) * 1.2, 0.3 + dice() * 0.7);
  return groups.map(([front, l]) => { const m2 = kit.many(`blade${front}`, l.length); l.forEach((x, n) => m2.setMatrixAt(n, x)); return m2; });
}

export interface Lamp { group: THREE.Group; head: THREE.Group; lens: THREE.Object3D; vines: THREE.Object3D[] }
/** One lamp: a frame, a drum that turns, its glass, and whatever grew over it. */
export function buildLamp(kit: Kit, i: number): Lamp {
  const def = LAMPS[i], group = new THREE.Group(), head = new THREE.Group(), lens = kit.part('lens', i);
  head.add(kit.part('head'), lens);
  head.position.y = LAMP_Y;
  const vines = def.trouble === 'vines' ? [0, 1, 2, 3].map((v) => kit.part(`vine${v}`)) : [];
  group.add(kit.part(def.trouble === 'adrift' ? 'float' : 'frame'), head, ...vines);
  return { group, head, lens, vines };
}
