import * as THREE from 'three';
import { rng } from '../../core/noise';
import { Kit } from '../shared/kit';
import { ARCH, BEDS, BOATS, FIRE, FISHERS, LEILA, NADIR, RAFT, SHELL, THOLOS, WRECK, cape, ground, inland, shoreX } from './layout';
import { flames, landMaterial, seaMaterial, skyMesh } from './look';

/** Figures are modelled 1.9 high. */
export const TALL = 0.92;
/** How large each oyster is. The last one is a giant. */
const SIZE = [0.75, 0.8, 0.85, 0.72, 3.0], TURN = [0.4, 1.9, 2.6, 0.5, 0.9];
const place = (x: number, y: number, z: number, turn = 0, size = 1, tip = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tip, turn, 0, 'YXZ')), new THREE.Vector3(size, size, size));
const at = (g: THREE.Object3D, x: number, y: number, z: number, turn = 0, size = 1) => { g.position.set(x, y, z); g.rotation.y = turn; g.scale.setScalar(size); return g; };
export const bedY = (i: number): number => (i === 3 ? THOLOS.floor + THOLOS.step + 0.95 : ground(BEDS[i][0], BEDS[i][1]));

export interface Oyster { group: THREE.Group; lid: THREE.Group; pearl: THREE.Group; size: number }

export function buildBay(kit: Kit) {
  const r = rng(31), rest: THREE.Object3D[] = [];
  const rock = kit.part('rock'), stones = kit.part('stones'), temple = kit.part('temple'), palms = kit.part('palms');

  /* ---------------- plants: the forest on the right and behind, and by the temple ---------------- */
  const spots: Record<string, THREE.Matrix4[]> = { agave: [], broad: [], fern: [] };
  const plant = (x: number, z: number, big = 1) => { const k = ['agave', 'broad', 'fern', 'fern'][Math.floor(r() * 4)]; spots[k].push(place(x, ground(x, z) - 0.05, z, r() * 6.3, big * (k === 'broad' ? 1.0 : 1.25) * (0.75 + r() * 0.7))); };
  for (let i = 0; i < 900 && spots.fern.length < 150; i++) {
    const x = 4 + r() * 18, z = -12 + r() * 32, edge = x - (z > -1 ? 7.0 - 0.10 * (z + 1) : shoreX(z) + 1);
    if (edge < 0 || (z < -9 && x > 4.6) || (z > -9 && r() > 0.25 + edge * 0.25)) continue;
    plant(x, z, 1 + Math.min(1.1, edge * 0.16));
  }
  for (let i = 0; i < 90; i++) { const x = -26 + r() * 46, z = 16.5 + r() * 7; plant(x, z, 1.6); }
  for (const [x, z, s] of [[4.1, -1.4, 0.9], [4.6, 0.2, 1.0], [5.2, 2.2, 1.0], [5.6, 4.0, 1.1], [6.1, 6.2, 1.1], [3.6, -3.0, 0.8], [2.9, -2.3, 0.7], [5.0, -6.5, 1.2], [3.9, -8.6, 1.1], [4.6, -11.0, 0.9], [-7.2, 2.6, 0.6], [-9.6, 2.2, 0.7], [-12.3, 9.8, 1.0]]) plant(x, z, s);
  const green = Object.entries(spots).map(([k, m]) => kit.copies(k, m));

  /* ---------------- people ---------------- */
  const leila = at(new THREE.Group(), LEILA.x, LEILA.y, LEILA.z, -0.12, TALL);
  leila.add(kit.part('leila'), kit.part('veil'));
  const turn = Math.atan2(LEILA.x - NADIR.x, LEILA.z - NADIR.z), nadir = at(new THREE.Group(), NADIR.x, ground(NADIR.x, NADIR.z), NADIR.z, turn, TALL), arms = new THREE.Group();
  arms.add(kit.part('nadirArms'));
  arms.position.y = 1.46;
  nadir.add(kit.part('nadir'), arms);
  const fishers = FISHERS.map(([x, z, t, k]) => at(kit.part(`fisher${k}`), x, ground(x, z), z, t));
  const fire = at(kit.part('fire'), FIRE.x, FIRE.y, FIRE.z), flame = flames();
  flame.position.set(FIRE.x, FIRE.y + 0.05, FIRE.z);

  /* ---------------- below the water ---------------- */
  const tholos = at(kit.part('tholos'), THOLOS.x, 0, THOLOS.z), arch = at(kit.part('arch'), ARCH.x, 0, ARCH.z), wreck = at(kit.part('wreck'), WRECK.x, ground(WRECK.x, WRECK.z) + 0.25, WRECK.z, WRECK.turn);
  wreck.rotation.x = 0.32;
  const oysters: Oyster[] = BEDS.map(([x, z], i) => {
    const group = new THREE.Group(), lid = new THREE.Group(), pearl = kit.part('pearl'), size = SIZE[i];
    lid.add(kit.part('upper'));
    group.add(kit.part('lower'), lid, pearl);
    at(group, x, bedY(i) + 0.16 * size, z, TURN[i], size);
    // the hinge lies at the back
    group.children.forEach((c) => { c.position.z = -0.45; });
    pearl.position.set(0, -0.02, 0.06);
    pearl.scale.setScalar(i === 4 ? 0.16 : 0.2);
    return { group, lid, pearl, size };
  });
  const growth: THREE.Matrix4[][] = [[], [], []], weeds: THREE.Matrix4[] = [];
  const free = (x: number, z: number) => inland(x, z) < -7 && cape(x, z) < -4 && Math.hypot(x - THOLOS.x, z - THOLOS.z) > 6.4 && BEDS.every(([a, b]) => Math.hypot(x - a, z - b) > 1.7);
  for (let i = 0; i < 2600; i++) {
    // in gardens, with bare sand between
    const x = -84 + r() * 96, z = -76 + r() * 74, k = Math.sin(x * 0.21 + 1) + Math.sin(z * 0.26) + Math.sin((x + z) * 0.13);
    if (!free(x, z) || k < 0.5) continue;
    if (r() < 0.62) { if (weeds.length < 420) weeds.push(place(x, ground(x, z) - 0.05, z, r() * 6.3, 1.1 + r() * 1.9)); } else { const g = growth[Math.floor(r() * 3)]; if (g.length < 70) g.push(place(x, ground(x, z) - 0.05, z, r() * 6.3, 0.8 + r() * 1.5)); }
  }
  // a path of coral leads from the beach to the first bed and on
  for (let i = 0; i < BEDS.length; i++) for (let k = 0; k < 7; k++) { const a = r() * 6.3, d = 1.9 + r() * 1.8, x = BEDS[i][0] + Math.cos(a) * d, z = BEDS[i][1] + Math.sin(a) * d; if (i !== 3) growth[k % 3].push(place(x, ground(x, z) - 0.05, z, a, (i === 4 ? 1.5 : 0.7) + r() * 0.8)); }
  const reef = [...growth.map((m, k) => kit.copies(`coral${k}`, m)), kit.copies('weed', weeds)];

  /* ---------------- on the water ---------------- */
  const boats = BOATS.map(([x, z, t]) => at(kit.part('boat'), x, 0, z, t)), raft = at(kit.part('raft'), RAFT.x, 0, RAFT.z);
  const weights = [[-0.9, 0.7], [-0.3, 1.0], [0.4, 0.8]].map(([x, z], i) => at(kit.part('weight'), RAFT.x + x, RAFT.y, RAFT.z + z, i));

  /* ---------------- the shell the pearls come to ---------------- */
  const shell = at(new THREE.Group(), SHELL.x, ground(SHELL.x, SHELL.z) + 0.19, SHELL.z, 0.1, 1.05), bowl = kit.part('dish');
  shell.add(bowl);
  const brought = BEDS.map((_, i) => { const p = kit.part('pearl'), a = (i / 5) * Math.PI * 2; p.position.set(Math.cos(a) * 0.16, i === 4 ? -0.07 : -0.085, Math.sin(a) * 0.13); p.scale.setScalar(i === 4 ? 0.15 : 0.10); shell.add(p); return p; });
  const worn = BEDS.map((_, i) => { const p = kit.part('pearl'), u = (i - 2) / 2, s = i === 2 ? 0.055 : 0.038; p.position.set(u * 0.095, 1.44 + 0.055 * u * u, 0.108 - 0.04 * u * u); p.scale.setScalar(s); leila.add(p); return p; });

  /* ---------------- sand and sea ---------------- */
  const grid = (w: number, d: number, nx: number, nz: number, cx: number, cz: number) => new THREE.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2).translate(cx, 0, cz);
  const soil = grid(150, 124, 300, 248, -40, -34), p = soil.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)));
  soil.computeVertexNormals();
  const deep = (g: THREE.BufferGeometry) => { const q = g.getAttribute('position'); return g.setAttribute('aDeep', new THREE.Float32BufferAttribute(Array.from({ length: q.count }, (_, i) => (q.getX(i) < -114 || q.getZ(i) < -95 ? -14 : ground(q.getX(i), q.getZ(i)))), 1)); };
  const sheet = (g: THREE.BufferGeometry, order: number) => { const m = new THREE.Mesh(deep(g), seaMaterial); m.frustumCulled = false; m.renderOrder = order; return m; };
  const sea = [sheet(grid(150, 124, 150, 124, -40, -34), 5), sheet(grid(1400, 1000, 1, 1, -815, -380), 5), sheet(grid(1500, 900, 1, 1, 635, -546), 5)];
  const pool = sheet(new THREE.CircleGeometry(THOLOS.inner - 0.02, 48).rotateX(-Math.PI / 2), 6);
  pool.geometry.setAttribute('aDeep', new THREE.Float32BufferAttribute(new Array(pool.geometry.getAttribute('position').count).fill(-6), 1));
  pool.position.set(THOLOS.x, THOLOS.air, THOLOS.z);

  const fish = kit.many('fish', 110);
  rest.push(skyMesh(), new THREE.Mesh(soil, landMaterial), ...sea, pool, kit.part('cape'), ...green, leila, nadir, ...fishers, fire, flame, tholos, arch, wreck, ...oysters.map((o) => o.group), ...reef, ...boats, raft, ...weights, shell, fish);
  return { rock, stones, temple, palms, rest, leila, nadir, arms, fishers, flame, oysters, boats, raft, weights, brought, worn, fish, pool, green };
}

/** Shoals: each goes round its own place, and every fish a little beside the others. */
export class Shoals {
  private own = Array.from({ length: 110 }, (_, i) => { const r = rng(900 + i); return { s: i % 6, a: r() * 1.1, y: (r() - 0.5) * 1.3, d: (r() - 0.5) * 2.2, k: 0.8 + r() * 0.9 }; });
  private homes = [[-12, -18, -1.9, 5], [-17, -30, -4.5, 6], [-31, -35, -6.8, 5], [-34, -54, -9.4, 7.5], [-52, -38, -12, 8], [-22, -44, -4.5, 7]] as const;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private v = new THREE.Vector3();
  update(mesh: THREE.InstancedMesh, t: number): void {
    this.own.forEach((o, i) => {
      const [x, z, y, r] = this.homes[o.s], a = t * (0.9 / r) * (o.s % 2 ? -1 : 1) * 1.3 + o.a + o.s, way = o.s % 2 ? -1 : 1, d = r + o.d + Math.sin(t * 0.3 + o.s) * 0.8;
      this.p.set(x + Math.sin(a) * d, y + o.y + Math.sin(t * 0.5 + i) * 0.15, z + Math.cos(a) * d);
      this.q.setFromEuler(this.e.set(0, a + (way * Math.PI) / 2 + Math.sin(t * 9 + i * 2) * 0.16, 0));
      mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.v.setScalar(o.k)));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}
