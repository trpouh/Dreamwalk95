import * as THREE from 'three';
import { fbm, rng } from '../../core/noise';
import type { Kit } from '../shared/kit';
import { BOWLS, CAIRNS, ENDS, RING, SLAB, START, foot, stream, wide } from './layout';
import { ValleyWorld, ground, height, scatter, valley, water } from './land';
import { groundMaterial, mist, rainMesh, splashes, tufts, waterMaterial } from './look';

/** Puts the valley together: what stands, what grows, and what is only there in one kind of weather. */
export interface Parts { objects: THREE.Object3D[]; wet: THREE.Object3D[]; bowls: THREE.Group[]; fills: THREE.Mesh[]; grass: THREE.Object3D[]; world: ValleyWorld }

export function buildValley(kit: Kit): Parts {
  const world = new ValleyWorld(), objects: THREE.Object3D[] = [], roll = rng(5);
  const floor = new THREE.Mesh(valley(), groundMaterial); floor.frustumCulled = false;
  const place = (x: number, y: number, z: number, turn: number, s: number, tip = 0, high = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tip, turn, tip * 0.6, 'YXZ')), new THREE.Vector3(s, high, s));

  // the ring, its roots, the slab
  const ring = kit.part('ring'), roots = kit.part('roots'), slab = kit.part('slab');
  for (const o of [ring, roots]) o.position.set(RING.x, 0, RING.z);
  slab.position.set(SLAB.x, ground(SLAB.x, SLAB.z) - 0.1, SLAB.z);
  world.posts.push({ x: SLAB.x + 2.9, z: SLAB.z - 1.8, r: 0.9, top: 6 }, { x: SLAB.x + 2.7, z: SLAB.z + 1.9, r: 1, top: 6 }, { x: SLAB.x - 2.2, z: SLAB.z - 2.9, r: 0.65, top: 6 });
  CAIRNS.forEach((c, i) => { const o = kit.part(`cairn${i % 3}`); o.position.set(c.x, ground(c.x, c.z), c.z); o.rotation.y = i * 2; o.scale.setScalar(1.25); objects.push(o); world.posts.push({ ...c, r: 0.5, top: 9 }); });

  // rocks: a few set by hand as in the picture, then boulders in the bed under the ring, then many small ones
  const rocks: THREE.Matrix4[][] = [[], [], [], [], []];
  const rock = (k: number, x: number, z: number, s: number, turn = roll() * 6.3, sink = 0.25) => { rocks[k].push(place(x, ground(x, z) + (0.5 - sink) * s * 0.55, z, turn, s, (roll() - 0.5) * 0.3)); if (s > 0.55) world.posts.push({ x, z, r: s * [0.95, 0.72, 1.15, 0.55, 0.9][k], top: ground(x, z) + s * 0.55 }); };
  rock(0, 4.5, -6.2, 0.95, 0.4); rock(4, 7.3, -7.6, 0.9, 1.0); rock(3, 7.9, -8.8, 0.7, 0.2, 0); rock(2, 5.0, -15.5, 0.8, 0.5); rock(1, -6.9, -7.6, 0.55, 0.7); rock(1, -5.6, -13.5, 0.6, 2.0); rock(0, 8.6, -25, 1.1, 2.7); rock(2, 11.5, -15, 1.2, 1.2); rock(1, 9.5, -12, 0.8, 0.3); rock(4, 12.5, -20, 1.3, 2);
  rock(3, -7.4, -32, 0.9, 0.5); rock(2, -6, -37, 1, 0.1); rock(0, 7, -37, 1.2, 1.9); rock(4, -12.8, -43, 1.1, 1);
  for (let i = 0; i < 9; i++) { const z = RING.z - 4.4 + i * 1.1; rock(i % 2 ? 4 : 0, stream(z) + (roll() - 0.5) * 0.9, z, 0.5 + roll() * 0.22, roll() * 6, 0.1); }
  const clear = (x: number, z: number, r: number) => Math.hypot(x - START.x, z - START.z) > 2 + r && BOWLS.every((b) => Math.hypot(x - b.x, z - b.z) > 2.2 + r) && Math.hypot(x - SLAB.x + 2, z - SLAB.z) > 5 && CAIRNS.every((c) => Math.hypot(x - c.x, z - c.z) > 1 + r) && !(Math.abs(z - RING.z) < 9 && (Math.abs(x) < 8 || x > 12));
  // rows of broken slate across the floor, and blocks at the foot of the right slope
  for (const [x, z] of scatter(3, 210, (x, z, r) => clear(x, z, 0.9) && Math.abs(x) < foot(z, Math.sign(x)) + 6 && Math.abs(x - stream(z)) > wide(z) + 1.2 && fbm(x * 0.09 + 9, z * 0.16 + 9, 3, 41) + (x > 9 ? 0.07 : 0) > 0.53 + r() * 0.14)) { const s = 0.16 + roll() ** 2.6 * (Math.abs(x) > 11 ? 1.5 : 0.75); rock(Math.floor(roll() * 5), x, z, s); }
  // stones along the water
  for (const [x, z] of scatter(7, 260, (x, z, r) => { const e = Math.abs(x - stream(z)) - wide(z); return e > -0.9 && e < 1.1 + r() && clear(x, z, 0) && Math.abs(z - RING.z) > 6; }, 8)) rock(Math.floor(roll() * 5), x, z, 0.06 + 0.26 * roll() ** 2, roll() * 6, 0.1);
  // the ends of the walk: fallen rock
  for (let i = 0; i < 26; i++) { const far = i % 2, x = -15 + (i / 25) * 30; rocks[i % 5].push(place(x, height(x, far ? ENDS.far - 2 : ENDS.near + 2) + 0.3, (far ? ENDS.far - 2 : ENDS.near + 2.4) + (roll() - 0.5), roll() * 6, 1.3 + roll(), (roll() - 0.5) * 0.5)); }
  rocks.forEach((l, i) => objects.push(kit.copies(`rock${i}`, l)));

  // ferns: thick on the left slope, in cracks on the right one, a few on the floor
  const ferns: THREE.Matrix4[][] = [[], [], []];
  const sown = (seed: number, count: number, reach: number, ok: (x: number, z: number, r: () => number) => boolean, size: (x: number) => number) => { for (const [x, z] of scatter(seed, count, ok, reach)) { const s = size(x) * (0.65 + 0.7 * roll()); ferns[Math.floor(roll() * 3)].push(place(x, height(x, z) - 0.06 * s, z, roll() * 6.3, s, (roll() - 0.5) * 0.3)); } };
  const grown = (x: number, z: number, r: () => number) => fbm(x * 0.14 + 60, z * 0.14 + 60, 3, 12) > 0.36 + r() * 0.24;
  sown(11, 1500, 37, (x, z, r) => x < -foot(z, -1) + 2.5 && grown(x, z, r), (x) => 1.0 + Math.min(1.2, Math.max(0, -x - 18) * 0.07));
  sown(12, 620, 32, (x, z, r) => x > foot(z, 1) - 1 && Math.hypot(x - SLAB.x, z - SLAB.z) > 4.5 && grown(x, z, r), () => 0.95);
  sown(13, 130, 17, (x, z, r) => clear(x, z, 0) && Math.abs(x) > 7 && grown(x, z, r), () => 0.55);
  // and on the crown of the ring
  for (let i = 0; i < 150; i++) { const a = Math.PI / 2 + (roll() + roll() - 1) * 0.95, q = RING.R - 0.35; ferns[i % 3].push(place(RING.x + Math.cos(a) * q, RING.y + Math.sin(a) * q, RING.z + (roll() - 0.5) * 3.6, roll() * 6.3, 0.35 + roll() * 0.55)); }
  ferns.forEach((l, i) => objects.push(kit.copies(`fern${i}`, l)));

  const brook = new THREE.Mesh(water(), waterMaterial(-1)); brook.frustumCulled = false;
  const rain = rainMesh(9000), hits = splashes(620);
  const bowls = BOWLS.map((_, i) => kit.part('bowl', i));
  const fills = BOWLS.map((_, i) => new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), waterMaterial(i)));
  // the floor's shader is the dearest, so it comes after whatever hides it
  floor.renderOrder = 2;
  const grass = [tufts(46000, 17, 0.15, 0), tufts(30000, 46, 0.22, 7)];
  objects.push(mist(), floor, ring, roots, slab, brook, rain, hits, ...bowls, ...fills, ...grass);
  return { objects, wet: [brook, rain, hits], bowls, fills, grass, world };
}
