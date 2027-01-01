import * as THREE from 'three';
import { rng } from '../../core/noise';
import type { Kit } from '../shared/kit';
import { BRIDGE, BURST_AT, FALL, GATE_AT, LEVER, PIPE, PORTAL, SHAFT, SPARE, STATION, SWITCH_AT, at, facing } from './layout';
import { U, fallMaterial, jetMaterial, morningMaterial, sprayMaterial, tornMaterial } from './look';

const put = <T extends THREE.Object3D>(o: T, deg: number, r: number, y: number): T => { const [x, z] = at(deg, r); o.position.set(x, y, z); o.rotation.y = facing(deg); return o; };

export interface Parts {
  objects: THREE.Object3D[];
  /** What never moves, and so throws the shadows. */
  still: THREE.Group[];
  /** The round gates, their wheels, the water in the gaps. */
  blades: THREE.Group[]; wheels: THREE.Group[]; jets: THREE.Mesh[];
  spare: THREE.Group; handle: THREE.Group; lever: THREE.Group; burst: THREE.Mesh; falls: THREE.Mesh[];
}

export function buildShaft(kit: Kit): Parts {
  const still = ['wall', 'pipe', 'walk', 'low', 'station', 'inside', 'bridges', 'portal'].map((n) => kit.part(n)), objects: THREE.Object3D[] = [...still];
  const blades = GATE_AT.map((g) => put(kit.part('blade'), g, PIPE.r, PIPE.y));
  const stands = GATE_AT.map((g, i) => put(kit.part('stand', 30 + i), g, 53.6, 0));
  const wheels = GATE_AT.map((g) => put(kit.part('wheel'), g, 53.2, 1.2));
  const jets = GATE_AT.map((g) => put(new THREE.Mesh(new THREE.CylinderGeometry(PIPE.radius - 0.75, PIPE.radius - 0.75, PIPE.gap + 1.5, 28, 1, true).rotateZ(-Math.PI / 2), jetMaterial()), g, PIPE.r, PIPE.y));
  for (const j of jets) { const uv = j.geometry.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 7); }
  const box = put(kit.part('switch'), SWITCH_AT, 54.2, 0), handle = put(kit.part('handle'), SWITCH_AT, 54.15, 1.45);
  const spare = kit.part('wheel'), lever = kit.part('lever');
  spare.position.set(...SPARE); spare.position.z -= 0.2; spare.rotation.y = Math.PI;
  lever.position.set(LEVER[0] + 0.3, LEVER[1] + 0.97, LEVER[2]);

  // the burst: out of the pipe, over the walkway and down
  const line = new THREE.CatmullRomCurve3([[PIPE.r - 4, 11], [51.5, 7], [49, 1], [47, -12], [45.5, -34], [44.5, -70]].map(([r, y]) => { const [x, z] = at(BURST_AT, r); return new THREE.Vector3(x, y, z); }));
  const tube = new THREE.TubeGeometry(line, 50, 1, 20), pos = tube.getAttribute('position'), uv = tube.getAttribute('uv'), c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { const t = uv.getX(i); line.getPointAt(t, c); const k = 0.9 + 3.4 * t ** 0.6; pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * k, c.y + (pos.getY(i) - c.y) * k, c.z + (pos.getZ(i) - c.z) * k); uv.setXY(i, uv.getY(i), t * 82); }
  tube.computeVertexNormals();
  const burst = new THREE.Mesh(tube, jetMaterial());

  // the fall: shells of water, one in front of the other
  const falls = [0, 1].map((n) => new THREE.Mesh(curtain(FALL.r - n * 2.4), fallMaterial(n + 1, [0.12, -0.05][n])));
  falls.forEach((m, n) => { m.frustumCulled = false; m.renderOrder = 4 - n; });

  const dice = rng(6), n = 56, spots = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const a = Math.PI * (0.62 + 0.86 * dice()), r = FALL.r + 1 + 9 * dice(); spots.set([FALL.x + Math.cos(a) * r, i % 4 ? -68 + 42 * dice() : -32 + 24 * dice(), FALL.z + Math.sin(a) * r, 16 + 24 * dice()], i * 4); }
  // a few very large ones drift across the shaft in front of everything below
  for (let i = 42; i < n; i++) { const a = Math.PI * (0.7 + 0.7 * dice()), r = FALL.r + 10 + 26 * dice(); spots.set([FALL.x + Math.cos(a) * r, -62 + 44 * dice(), FALL.z + Math.sin(a) * r, 38 + 26 * dice()], i * 4); }
  const puff = new THREE.InstancedBufferGeometry(); puff.instanceCount = n;
  const quad = new THREE.PlaneGeometry(1, 1); puff.setIndex(quad.index); puff.setAttribute('position', quad.getAttribute('position')); puff.setAttribute('aAt', new THREE.InstancedBufferAttribute(spots, 4));
  const spray = new THREE.Mesh(puff, sprayMaterial); spray.frustumCulled = false; spray.renderOrder = 6;

  const M = 1100, bits = new Float32Array(M * 4);
  for (let i = 0; i < M; i++) bits.set([Math.PI * (0.42 + 1.05 * dice()), -0.5 + 1.8 * dice() ** 2, dice(), dice()], i * 4);
  const rain = new THREE.InstancedBufferGeometry(); rain.instanceCount = M; rain.setIndex(quad.index); rain.setAttribute('position', quad.getAttribute('position')); rain.setAttribute('aAt', new THREE.InstancedBufferAttribute(bits, 4));
  const torn = new THREE.Mesh(rain, tornMaterial); torn.frustumCulled = false; torn.renderOrder = 5;

  const morning = new THREE.Mesh(new THREE.CircleGeometry(PORTAL.r + 1, 48).rotateY(-Math.PI / 2), morningMaterial);
  morning.rotation.y = PORTAL.turn;
  morning.position.set(PORTAL.x + 2.5 * Math.cos(PORTAL.turn), PORTAL.y, PORTAL.z - 2.5 * Math.sin(PORTAL.turn));
  objects.push(...blades, ...stands, ...wheels, ...jets, box, handle, spare, lever, burst, ...falls, torn, spray, morning);

  // lamps: 0 and 1 are inside the station
  const S = STATION, L = U.uL.value, lamp = (i: number, x: number, y: number, z: number, v: number) => L[i].set(x, y, z, v);
  lamp(0, S.x, S.high + 2.2, S.z + 0.5, 1.7); lamp(1, S.x - 1, S.low + 2.9, S.z + 1.5, 1.7);
  lamp(2, BRIDGE.x0 - 0.4, 3.9, BRIDGE.z, 2.6);
  [-30, -14, 14, 29, 56, 62, 76, 90, 101].forEach((deg, i) => { const [x, z] = at(deg, 54.6); lamp(3 + i, x, 3.6, z, 2.4); });
  lamp(12, S.x - S.a - 0.8, S.low + 2.4, S.z, 1.4); lamp(13, S.x + S.a + 0.8, S.low + 2.4, S.z, 1.4);
  return { objects, still, blades, wheels, jets, spare, handle, lever, burst, falls };
}

/** A sheet of water on an upright cylinder, rounded over at the top. uv: metres round it from its left edge, height. */
function curtain(r: number): THREE.BufferGeometry {
  // from where it meets the far wall, round the front, to the near one
  const a0 = Math.PI * 1.47, a1 = Math.PI * 0.42, M = 150, N = 54, p: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= M; i++) {
    const a = a0 + ((a1 - a0) * i) / M, t = j / N, bend = Math.max(0, 1 - t / 0.16), y = t < 0.16 ? FALL.top - 11 * (1 - Math.cos((1 - bend) * Math.PI / 2)) : FALL.top - 11 - (FALL.top - 11 - SHAFT.bottom) * ((t - 0.16) / 0.84);
    const q = r - 11 * (1 - Math.cos(bend * Math.PI / 2)) - 4 * bend + 2.5 * t;
    p.push(FALL.x + Math.cos(a) * q, y, FALL.z + Math.sin(a) * q); uv.push(Math.abs(a - a0) * r, y);
    if (i < M && j < N) { const k = j * (M + 1) + i; index.push(k, k + M + 1, k + 1, k + 1, k + M + 1, k + M + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
