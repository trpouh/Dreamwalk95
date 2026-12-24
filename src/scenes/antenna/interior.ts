import * as THREE from 'three';
import type { BoxWorld } from '../../core/boxWorld';
import { rng } from '../../core/noise';
import { Builder, addLamp, bake, beam, type Lamp, type Shade } from '../shared/build';
import { onWall, shell, wallPatch, type Side } from './dish';
import type { Materials } from './materials';
import { DOOR, FLIGHTS, HUB_Y, IN, LANDINGS, MID_Y, RAILS, WALL } from './layout';

/** Inside of a pedestal: a tall hall, the drive machinery, and the stairs up to the bowl. */

const LAMPS: Lamp[] = [
  { x: -11.5, y: 3.2, z: 0, color: [0.75, 0.6, 0.42], range: 9 },
  { x: 0, y: 5.5, z: 9.5, color: [1.0, 0.62, 0.3], range: 11 },
  { x: 9.5, y: 3.4, z: -3, color: [0.95, 0.55, 0.26], range: 11 },
  { x: -6, y: 4, z: -9.5, color: [0.35, 0.55, 0.62], range: 11 },
  { x: 7.6, y: 10.8, z: -6.4, color: [1.0, 0.64, 0.32], range: 9 },
  { x: 0, y: 12.6, z: 0, color: [1.05, 0.66, 0.36], range: 10 },
  { x: -7.6, y: 15.2, z: -6.5, color: [0.9, 0.5, 0.26], range: 8 },
  // daylight falling through the hatch
  { x: -6.5, y: 18.5, z: 3, color: [1.1, 1.25, 1.3], range: 11 },
  // daylight through the narrow windows
  { x: -11, y: 7.6, z: -6, color: [0.6, 0.66, 0.66], range: 8 },
  { x: -3, y: 7.6, z: 11, color: [0.6, 0.66, 0.66], range: 8 },
  { x: 3, y: 7.6, z: 11, color: [0.6, 0.66, 0.66], range: 8 },
];
for (const l of LAMPS) { l.range *= 1.45; l.color = l.color.map((c) => c * 1.35) as unknown as Lamp['color']; }
const shade: Shade = (p, n, out) => {
  out.setRGB(0.27, 0.27, 0.31);
  for (const l of LAMPS) addLamp(l, p, n, out);
};

/** Flat gear lying in the xz plane, centred on the origin. */
function gear(radius: number, teeth: number, h: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), d = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    for (const [f, r] of [[0, radius - 0.22], [0.22, radius - 0.22], [0.32, radius], [0.68, radius], [0.78, radius - 0.22]] as const) {
      const a = (i + f) * d, x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0 && f === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    }
  }
  s.closePath();
  if (radius > 1.5) {
    for (let k = 0; k < 6; k++) {
      const hole = new THREE.Path();
      const a = (k / 6) * Math.PI * 2;
      hole.absarc(Math.cos(a) * radius * 0.6, Math.sin(a) * radius * 0.6, radius * 0.19, 0, Math.PI * 2, true);
      s.holes.push(hole);
    }
  }
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2);
}

export interface Interior {
  group: THREE.Group;
  /** The sliding door: 0 closed, 1 open. */
  setDoor(t: number): void;
  update(dt: number, time: number): void;
}

/** The heavy sliding door leaf (also used closed, on the dishes nobody is near). */
export function doorLeaf(m: Materials): THREE.Mesh {
  const g = new THREE.BoxGeometry(0.12, DOOR.h, DOOR.half * 2, 1, 3, 3).translate(0, DOOR.h / 2, 0);
  const pos = g.attributes.position, uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getZ(i) / 2.2 + 0.5, pos.getY(i) / 2.6);
  bake(g, (_p, n, out) => out.setScalar(0.72 - n.x * 0.12), new THREE.Color(0xe0cfc4));
  const mesh = new THREE.Mesh(g, m.plates);
  mesh.position.set(-13.75, 0, 0);
  return mesh;
}

export function buildInterior(m: Materials, world: BoxWorld): Interior {
  const b = new Builder(world, 1.2);
  const free = { solid: false };

  for (const g of shell(-WALL, true)) b.add(m.plates, g, { tint: 0xc8b0a8 });
  b.box(m.concrete, -13.3, -0.2, -13.3, 13.3, 0.02, 13.3, free);
  // ribs up the walls
  for (const s of [0, 1, 2, 3] as Side[]) {
    for (const u of [-7.6, 0, 7.6]) {
      if (s === 0 && u === 0) continue;
      b.add(m.plates, beam(...onWall(s, u, 0, -WALL - 0.15), ...onWall(s, u, 16.4, -WALL - 0.15), 0.35), { tint: 0xa08880, tessellate: 1.5 });
    }
    for (const y of [5.2, 10.4]) b.add(m.plates, beam(...onWall(s, -9.5, y, -WALL - 0.12), ...onWall(s, 9.5, y, -WALL - 0.12), 0.28), { tint: 0xa08880, tessellate: 1.5 });
  }

  /* stairs, landings, handrails */
  for (const f of FLIGHTS) {
    const n = Math.round((f.y1 - f.y0) / 0.19), run = (f.b - f.a) / n;
    for (let i = 0; i < n; i++) {
      const p = f.a + run * i, q = p + run, y = f.y0 + ((f.y1 - f.y0) * (i + 1)) / n;
      const [l, h] = [Math.min(p, q), Math.max(p, q)];
      if (f.axis === 'x') b.box(m.grate, l, y - 0.07, f.lo, h + 0.03, y, f.hi, free);
      else b.box(m.grate, f.lo, y - 0.07, l, f.hi, y, h + 0.03, free);
    }
    for (const s of [f.lo, f.hi]) {
      const g = f.axis === 'x' ? beam(f.a, f.y0 - 0.1, s, f.b, f.y1 - 0.1, s, 0.08, 0.34) : beam(s, f.y0 - 0.1, f.a, s, f.y1 - 0.1, f.b, 0.08, 0.34);
      b.add(m.metal, g, { tint: 0xd86a3c, tessellate: 1.5 });
    }
  }
  // the dead space under the first steps is a plated box
  b.add(m.plates, new THREE.BoxGeometry(3.6, 1.0, 1.7).translate(-1.4, 0.5, 6.5), { tint: 0x907870 });
  for (const [x0, z0, x1, z1, y] of LANDINGS) b.box(y === MID_Y && x1 - x0 > 5 ? m.concrete : m.grate, x0, y - 0.22, z0, x1, y, z1, free);
  for (const [x0, y0, z0, x1, y1, z1] of RAILS) {
    if (y0 === HUB_Y) continue; // these stand in the bowl, see below
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.4));
    for (const h of [0.55, 1.02]) b.add(m.metal, beam(x0, y0 + h, z0, x1, y1 + h, z1, 0.05), { tint: 0xf0a070, tessellate: 1.5 });
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
      b.add(m.metal, beam(x, y, z, x + 0.001, y + 1.02, z, 0.05), { tint: 0xf0a070 });
    }
  }
  // the machine room floor hangs on four columns
  for (const x of [-5, 5]) for (const z of [-5, 5]) b.box(m.metal, x - 0.18, 0, z - 0.18, x + 0.18, HUB_Y - 0.5, z + 0.18, { tint: 0xc87850 });

  /* hall */
  const r = rng(12);
  b.add(m.concrete, new THREE.CylinderGeometry(2.3, 2.6, 0.9, 32).translate(0, 0.45, 0));
  world.add(-2.1, 0, -2.1, 2.1, 1.7, 2.1);
  const cabinets = (x0: number, z0: number, n: number, alongX: boolean, y = 0) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + (alongX ? i * 1.05 : 0), z = z0 + (alongX ? 0 : i * 1.05), h = 2 + (i % 3 === 1 ? 0.15 : 0);
      b.box(m.metal, x, y, z, x + (alongX ? 1 : 0.7), y + h, z + (alongX ? 0.7 : 1), { tint: [0x7f9a98, 0x8da5a0, 0x748c90][i % 3] });
    }
  };
  cabinets(-4, -11.6, 7, true);
  cabinets(10.6, -8, 5, false);
  for (const [x, z, s] of [[-8.6, 8.6, 1.3], [-9.9, 9.8, 1], [9, 9, 1.4], [8, 10.4, 1], [-9.6, -8.4, 1.1]] as const) {
    b.box(m.concrete, x - s / 2, 0, z - s / 2, x + s / 2, s, z + s / 2, { tint: 0xb89a78 });
  }
  // cable drum
  for (const [x, w, rad] of [[-0.55, 0.12, 1], [0.55, 0.12, 1], [0, 1, 0.65]] as const) {
    b.add(m.concrete, new THREE.CylinderGeometry(rad, rad, w, 20).rotateZ(Math.PI / 2).translate(-9 + x, 1, 4.4), { tint: 0xa8845c });
  }
  world.add(-9.7, 0, 3.5, -8.3, 1.9, 5.3);
  // cables slung from the ceiling down to the cabinets
  for (let i = 0; i < 16; i++) {
    const from = new THREE.Vector3((r() - 0.5) * 7, HUB_Y - 0.6, (r() - 0.5) * 7);
    const to = i % 2 ? new THREE.Vector3(-3.5 + r() * 6.5, 2.05, -11.2) : new THREE.Vector3(10.9, 2.05, -7.5 + r() * 4.5);
    if (Math.abs(from.x) < 2.2 && Math.abs(from.z) < 2.2) from.x += 3.4;
    const mid = new THREE.Vector3(i % 2 ? to.x : 9.1, 9 + r() * 4, i % 2 ? -9 : to.z);
    b.add(m.plain, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, mid, to]), 24, 0.035 + r() * 0.04, 5), { tint: [0x2a2a30, 0x6a3a2c, 0x303c48][i % 3] });
  }

  /* machine room */
  for (const [x, z] of [[4.05, 0], [0, 4.05]] as const) {
    b.add(m.metal, new THREE.CylinderGeometry(0.62, 0.7, 1.9, 20).translate(x, MID_Y + 2.6, z), { tint: 0x7fa09c });
    b.box(m.metal, x - 0.75, MID_Y, z - 0.75, x + 0.75, MID_Y + 0.7, z + 0.75, { tint: 0x6c8884 });
  }
  world.add(-2.6, MID_Y, -2.6, 2.6, MID_Y + 1.9, 2.6);
  b.add(m.concrete, new THREE.CylinderGeometry(2.2, 2.4, 0.6, 32).translate(0, MID_Y + 0.3, 0));
  b.box(m.metal, -5.2, MID_Y, 3.2, -4.3, MID_Y + 1.1, 5.2, { tint: 0x8da5a0 });

  // lamp bodies
  for (const l of LAMPS.slice(1, 7)) {
    if (l.x === 0 && l.z === 0) continue;
    b.box(m.plain, l.x - 0.22, l.y + 0.1, l.z - 0.22, l.x + 0.22, l.y + 0.28, l.z + 0.22, { solid: false, unlit: true, tint: new THREE.Color(...l.color).multiplyScalar(0.85) });
  }
  // bright windows, seen from inside
  const windows = [[0, -6], [1, -3], [1, 3]] as const;
  for (const [s, u] of windows) b.add(m.plain, wallPatch(s, () => u - 0.45, () => u + 0.45, 6, 9.4, -WALL - 0.05, true), { unlit: true, tint: 0xd8f0f4 });

  const group = b.build(shade);

  // handrail round the hatch, in daylight
  const up = new Builder(world);
  for (const [x0, y0, z0, x1, , z1] of RAILS.filter((q) => q[1] === HUB_Y)) {
    for (const h of [0.55, 1.05]) up.add(m.metal, beam(x0, y0 + h, z0, x1, y0 + h, z1, 0.06), { tint: 0xf0a070 });
    for (let i = 0; i <= 4; i++) { const x = x0 + ((x1 - x0) * i) / 4, z = z0 + ((z1 - z0) * i) / 4; up.add(m.metal, beam(x, y0, z, x + 0.001, y0 + 1.05, z, 0.06), { tint: 0xf0a070 }); }
  }
  // edge of the hub plate inside the hatch
  up.box(m.plates, -7.5, HUB_Y - 0.5, -1.45, -7.38, HUB_Y + 0.01, IN, free);
  up.box(m.plates, -5.62, HUB_Y - 0.5, -1.45, -5.5, HUB_Y + 0.01, IN, free);
  up.box(m.plates, -7.5, HUB_Y - 0.5, -1.5, -5.5, HUB_Y + 0.01, -1.38, free);
  group.add(up.build((_p, n, out) => out.setScalar(0.75 + n.y * 0.2)));

  /* moving parts */
  const turning: [THREE.Object3D, number][] = [];
  const spin = (g: THREE.BufferGeometry, x: number, y: number, z: number, speed: number, tint: number, mat: THREE.Material = m.metal) => {
    bake(g, (p, n, out) => shade(p.set(p.x + x, p.y + y, p.z + z), n, out), new THREE.Color(tint));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
    turning.push([mesh, speed]);
  };
  spin(new THREE.CylinderGeometry(0.75, 0.75, HUB_Y - 1.4, 10, 12), 0, 0.9 + (HUB_Y - 1.4) / 2, 0, 0.14, 0xc8b8a8);
  spin(gear(3, 36, 0.35), 0, MID_Y + 1, 0, 0.14, 0xe07a48);
  spin(gear(2.2, 26, 0.25), 0, MID_Y + 3, 0, 0.14, 0xb0a8a0);
  spin(gear(1.25, 15, 0.45), 4.05, MID_Y + 0.95, 0, -0.336, 0xa8b0b0);
  spin(gear(1.25, 15, 0.45), 0, MID_Y + 0.95, 4.05, -0.336, 0xa8b0b0);
  spin(gear(2.2, 26, 0.3), 0, 2.2, 0, 0.14, 0xe07a48);

  // blinking lights on the cabinets
  const leds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), new THREE.MeshBasicMaterial(), 130);
  const mat = new THREE.Matrix4(), color = new THREE.Color();
  const kinds: number[] = [];
  for (let i = 0; i < leds.count; i++) {
    const col = Math.floor(r() * 7), row = Math.floor(r() * 7) * 0.12;
    if (i < 60) mat.setPosition(-3.8 + col * 1.05 + Math.floor(r() * 5) * 0.15, 1 + row, -10.89);
    else if (i < 110) mat.setPosition(10.59, 1 + row, -7.8 + (col % 5) * 1.05 + Math.floor(r() * 5) * 0.15);
    else mat.setPosition(-4.29, MID_Y + 0.4 + (row % 0.6), 3.4 + Math.floor(r() * 10) * 0.17);
    leds.setMatrixAt(i, mat);
    kinds.push(r());
  }
  const blink = (time: number) => kinds.forEach((k, i) => {
    const on = Math.sin(time * (1 + k * 5) + k * 90) > (k < 0.3 ? -0.6 : 0.2);
    leds.setColorAt(i, color.setHex(!on ? 0x1a2020 : k < 0.45 ? 0x58ffa0 : k < 0.8 ? 0xffb040 : 0xff4030));
    leds.instanceColor!.needsUpdate = true;
  });
  blink(0);
  group.add(leds);

  // shafts of light from the windows and the hatch
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { float a = sin(vUv.x * 3.1416) * pow(1.0 - vUv.y, 1.3) * 0.13; gl_FragColor = vec4(vec3(1.0, 0.92, 0.8) * a, 1.0); }',
  });
  const ray = (a: THREE.Vector3, b2: THREE.Vector3, w: THREE.Vector3, wide: number) => {
    for (const shift of [-0.25, 0, 0.25]) {
      const o = new THREE.Vector3(shift, 0, shift), p = [
        a.clone().add(o).sub(w), a.clone().add(o).add(w),
        b2.clone().add(o).addScaledVector(w, -wide), b2.clone().add(o).addScaledVector(w, wide),
      ];
      const g = new THREE.BufferGeometry().setFromPoints(p);
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
      g.setIndex([0, 1, 2, 1, 3, 2]);
      group.add(new THREE.Mesh(g, beamMat));
    }
  };
  for (const [s, u] of windows) {
    const from = new THREE.Vector3(...onWall(s, u, 7.8, -WALL - 0.1));
    const to = s === 0 ? new THREE.Vector3(-1, 0, u - 3) : new THREE.Vector3(u + 5, 0, 1);
    ray(from, to, new THREE.Vector3(0, 1.5, 0), 1.3);
    ray(from, to, s === 0 ? new THREE.Vector3(0, 0, 0.45) : new THREE.Vector3(0.45, 0, 0), 2);
  }
  ray(new THREE.Vector3(-6.5, HUB_Y + 0.2, 2), new THREE.Vector3(-5, 7, -2), new THREE.Vector3(0, 0, 3), 1.1);

  const leaf = doorLeaf(m);
  group.add(leaf);
  return {
    group,
    setDoor(t) { leaf.position.z = -t * (DOOR.half * 2 - 0.1); leaf.position.x = -13.75; leaf.visible = t < 0.97; },
    update(dt, time) {
      for (const [o, s] of turning) o.rotation.y += s * dt;
      blink(time);
    },
  };
}
