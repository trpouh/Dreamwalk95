import * as THREE from 'three';
import { rng } from '../../core/noise';
import { Kit } from '../shared/kit';
import { BUSHES, COLUMNS, GIANT, GIANTS, HOLD, ISLAND, ISLET, RING, SEA, SEAT, SHRUBS, SLABS, STONES, STUMP, ground, statueAt } from './layout';
import { PAINT, U, giantMaterial, grassMaterial, landMaterial, material, mesh, seaMaterial } from './look';

export const THINGS = ['sandals', 'owl', 'lyre', 'trident', 'bolt'] as const;
const place = (x: number, y: number, z: number, turn = 0, size = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(size, size, size));

/** One of the five things. The owl has a head of its own, and wings she only opens to fly. */
export interface Thing { group: THREE.Group; head?: THREE.Group; wings?: THREE.Group[] }
export function thing(kit: Kit, i: number): Thing {
  const group = new THREE.Group();
  group.add(kit.part(THINGS[i]));
  if (i !== 1) return { group };
  const head = kit.part('owlHead'), wings = [1, -1].map((s) => { const w = kit.part('wing'), holder = new THREE.Group(); w.scale.x = s; holder.add(w); holder.position.set(s * 0.05, 0.2, 0); holder.visible = false; group.add(holder); return holder; });
  head.position.set(0, 0.262, 0.004);
  group.add(head);
  return { group, head, wings };
}

export function buildHall(kit: Kit) {
  const r = rng(5), all = new THREE.Group();
  const columns = kit.copies('column', COLUMNS.map(([x, z]) => place(x, 0, z, r() * 6.28))), roof = kit.part('roof');
  const dais = kit.part('dais'), rocks = kit.part('rocks'), ruins = kit.part('ruins'), stump = new THREE.Group();
  stump.add(kit.part('stump'));
  stump.position.set(STUMP.x, 0, STUMP.z);
  const bushes = kit.copies('bush', BUSHES.map(([x, z, s]) => place(x, ground(x, z) - 0.15, z, r() * 6.28, s)));
  const shrubs = kit.copies('shrub', SHRUBS.map(([x, z]) => place(x, ground(x, z), z, r() * 6.28, 0.8 + r() * 0.9)));
  const statues = Array.from({ length: 5 }, (_, i) => {
    const g = kit.part(`god${i}`), [x, z] = statueAt(i);
    g.position.set(x, 1.5 + 0.2 * RING.scale, z);
    g.scale.setScalar(RING.scale);
    g.rotation.y = Math.atan2(SEAT.x - x, SEAT.z - z);
    return g;
  });
  const stones = STONES.map(([x, z], i) => { const g = kit.part('stone'); g.position.set(x, 0.1, z); g.rotation.y = i * 1.7; return g; });
  const islet = kit.part('islet');
  islet.position.set(ISLET.x, ISLET.top, ISLET.z);
  const slabs = SLABS.map((_, i) => kit.part(`slab${i % 3}`));

  // the island and the sea
  const soil = new THREE.PlaneGeometry(320, 270, 200, 168).rotateX(-Math.PI / 2).translate(0, 0, ISLAND.z), p = soil.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)));
  soil.computeVertexNormals();
  const sea = mesh(new THREE.CircleGeometry(1500, 64).rotateX(-Math.PI / 2), seaMaterial);
  sea.position.y = SEA;
  const sky = mesh(new THREE.SphereGeometry(1600, 32, 20), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }',
    fragmentShader: `varying vec3 vD; ${PAINT} void main() { gl_FragColor = vec4(sky(normalize(vD)), 1.0); }`,
  }));
  sky.renderOrder = -1;
  const blades = (count: number, size: number, tall: number, wide: number) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-wide, 0, 0, wide, 0, 0, wide * 0.3, 1, 0, 0, 0, -wide, 0, 0, wide, 0, 1, wide * 0.3], 3));
    g.instanceCount = count;
    return mesh(g, grassMaterial(size, tall));
  };

  // the five as they are
  const giants = GIANTS.map(([x, z], i) => {
    const m = giantMaterial(i), g = new THREE.Group(), parts = [kit.many(`god${i}`, 1, m)];
    if (i > 0) { const t = kit.many(THINGS[i], 1, m); t.setMatrixAt(0, place(HOLD[i][0], HOLD[i][1], HOLD[i][2])); parts.push(t); }
    parts[0].setMatrixAt(0, new THREE.Matrix4());
    g.add(...parts);
    g.position.set(x, -GIANT.sunk, z);
    g.scale.setScalar(GIANT.scale);
    g.rotation.y = Math.atan2(-x, 10 - z) * 0.85;
    m.transparent = true;
    return g;
  });
  return { all, columns, roof, dais, rocks, ruins, stump, bushes, shrubs, statues, stones, islet, slabs, giants, rest: [sky, sea, mesh(soil, landMaterial), blades(48000, 46, 0.19, 0.016), blades(9000, 120, 0.24, 0.045)], material };
}
