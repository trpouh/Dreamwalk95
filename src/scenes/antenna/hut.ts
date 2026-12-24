import * as THREE from 'three';
import type { BoxWorld, Solid } from '../../core/boxWorld';
import { Builder, addLamp, beam, type Lamp } from '../shared/build';
import { HUT } from './layout';
import { daylight, glow, type Materials } from './materials';

/** The operator's hut beside the first dish: desk, radio, a rack of equipment. */

const { x0, x1, z0, z1, y: F, h: H } = HUT;
const T = 0.14;
/** Doorway in the south wall. */
const DX0 = -18.75, DX1 = -17.65, DH = 2.2;
export const RADIO = new THREE.Vector3(-21.6, F + 1.0, z0 + 0.55);
export const HUT_DOOR = { x: (DX0 + DX1) / 2, z: z1 };

export interface Hut {
  group: THREE.Group;
  setDoor(t: number): void;
  door: Solid;
  update(time: number): void;
}

export const inHut = (x: number, y: number, z: number) => x > x0 && x < x1 && z > z0 && z < z1 && y < F + H;

export function buildHut(m: Materials, world: BoxWorld): Hut {
  const b = new Builder(world, 0.7);
  const wall = { tint: 0xffe8dc };
  const top = F + H;
  b.box(m.concrete, x0 - 0.5, 0, z0 - 0.4, x1 + 0.4, F, z1 + 0.9, { tint: 0xf0f4f4 });
  // south wall: window, pier, door
  const W0 = -22.1, W1 = -20.7, S0 = F + 0.9, S1 = F + 2.45;
  b.box(m.plates, x0, F, z1 - T, W0, top, z1, wall);
  b.box(m.plates, W0, F, z1 - T, W1, S0, z1, wall);
  b.box(m.plates, W0, S1, z1 - T, W1, top, z1, wall);
  b.box(m.plates, W1, F, z1 - T, DX0, top, z1, wall);
  b.box(m.plates, DX0, F + DH, z1 - T, DX1, top, z1, wall);
  b.box(m.plates, DX1, F, z1 - T, x1, top, z1, wall);
  // west wall: wide window
  const V0 = z0 + 0.9, V1 = z1 - 0.7;
  b.box(m.plates, x0, F, z0, x0 + T, top, V0, wall);
  b.box(m.plates, x0, F, V0, x0 + T, S0, V1, wall);
  b.box(m.plates, x0, S1, V0, x0 + T, top, V1, wall);
  b.box(m.plates, x0, F, V1, x0 + T, top, z1 - T, wall);
  b.box(m.plates, x0, F, z0, x1, top, z0 + T, wall);
  b.box(m.plates, x1 - T, F, z0, x1, top, z1 - T, wall);
  world.add(W0, S0, z1 - T, W1, S1, z1);
  world.add(x0, S0, V0, x0 + T, S1, V1);
  // window frames
  for (const y of [S0, S1]) {
    b.box(m.metal, W0 - 0.05, y - 0.04, z1 - T - 0.03, W1 + 0.05, y + 0.04, z1 + 0.04, { solid: false, tint: 0x3a3230 });
    b.box(m.metal, x0 - 0.04, y - 0.04, V0 - 0.05, x0 + T + 0.03, y + 0.04, V1 + 0.05, { solid: false, tint: 0x3a3230 });
  }
  for (const x of [W0, W1]) b.box(m.metal, x - 0.04, S0, z1 - T - 0.03, x + 0.04, S1, z1 + 0.04, { solid: false, tint: 0x3a3230 });
  for (const z of [V0, (V0 + V1) / 2, V1]) b.box(m.metal, x0 - 0.04, S0, z - 0.04, x0 + T + 0.03, S1, z + 0.04, { solid: false, tint: 0x3a3230 });
  // roof with a rim of salt
  b.box(m.plates, x0 - 0.7, top, z0 - 0.3, x1 + 0.2, top + 0.14, z1 + 0.7, { solid: false });
  b.box(m.salt, x0 - 0.72, top + 0.14, z0 - 0.32, x1 + 0.22, top + 0.24, z1 + 0.72, { solid: false });
  // mast, stack, wall boxes
  b.add(m.metal, new THREE.CylinderGeometry(0.04, 0.05, 2.4, 8).translate(-20.6, top + 1.4, 17.5), { tint: 0x8a5a48 });
  b.add(m.metal, new THREE.CylinderGeometry(0.2, 0.2, 1.3, 14).translate(-19.9, top + 0.85, 17), { tint: 0x40454a });
  b.add(m.metal, new THREE.CylinderGeometry(0.11, 0.2, 0.5, 14).translate(-19.9, top + 1.75, 17), { tint: 0x40454a });
  b.box(m.metal, -19.6, F + 1.4, z1, -19.35, F + 1.75, z1 + 0.1, { solid: false, tint: 0x3a3432 });
  b.box(m.metal, -20.4, F, z1 + 0.15, -19.8, F + 0.4, z1 + 0.55, { solid: false, tint: 0x8a9294 });
  // inside: desk, radio, rack, chair, bunk
  b.box(m.concrete, x0 + T, F, z0 + T, x1 - T, F + 0.02, z1 - T, { solid: false, tint: 0xa09080 });
  b.box(m.concrete, -22.9, F + 0.72, z0 + T, -20.3, F + 0.78, z0 + 0.95, { tint: 0xd0a070 });
  for (const x of [-22.85, -20.4]) b.box(m.metal, x, F, z0 + 0.2, x + 0.06, F + 0.72, z0 + 0.9, { solid: false });
  b.box(m.metal, -22, F + 0.78, z0 + 0.25, -21.2, F + 1.18, z0 + 0.65, { solid: false, tint: 0x6a7a74 });
  b.box(m.plain, -21.95, F + 1.0, z0 + 0.65, -21.55, F + 1.12, z0 + 0.66, { solid: false, unlit: true, tint: 0xffc870 });
  for (const x of [-21.45, -21.3]) b.add(m.metal, new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12).rotateX(Math.PI / 2).translate(x, F + 1.05, z0 + 0.67), { tint: 0x202020 });
  b.box(m.plain, -20.9, F + 0.79, z0 + 0.35, -20.5, F + 0.8, z0 + 0.8, { solid: false, tint: 0xf0ead8 });
  b.box(m.metal, -19.9, F, z0 + T, -18.6, F + 2, z0 + 0.8, { tint: 0x74888c });
  b.box(m.metal, -21.9, F + 0.42, z0 + 1.3, -21.4, F + 0.48, z0 + 1.75, { solid: false, tint: 0x3a4a50 });
  b.box(m.metal, -21.9, F + 0.48, z0 + 1.72, -21.4, F + 1, z0 + 1.76, { solid: false, tint: 0x3a4a50 });
  b.add(m.metal, beam(-21.65, F, z0 + 1.52, -21.649, F + 0.42, z0 + 1.52, 0.06));

  const sun = daylight(1);
  const lamps: Lamp[] = [
    { x: -20.2, y: top - 0.4, z: 18, color: [0.95, 0.72, 0.46], range: 5 },
    { x: x0 + 0.4, y: F + 1.6, z: 18.2, color: [0.5, 0.56, 0.56], range: 4 },
  ];
  const e = 0.12;
  const group = b.build((p, n, out) => {
    const x = p.x + n.x * e, y = p.y + n.y * e, z = p.z + n.z * e;
    if (x > x0 + T / 2 && x < x1 - T / 2 && z > z0 + T / 2 && z < z1 - T / 2 && y > F - 0.02 && y < top) {
      out.setRGB(0.36, 0.34, 0.35);
      for (const l of lamps) addLamp(l, p, n, out);
    } else sun(p, n, out);
  });
  const pane = (w: number, h: number, x: number, z: number, ry: number) => {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(ry).translate(x, (S0 + S1) / 2, z), m.glass);
    group.add(g);
  };
  pane(W1 - W0, S1 - S0, (W0 + W1) / 2, z1 - T / 2, 0);
  pane(V1 - V0, S1 - S0, x0 + T / 2, (V0 + V1) / 2, Math.PI / 2);

  const d = new Builder(world);
  d.box(m.plates, DX0, F + 0.02, z1 - T - 0.02, DX1, F + DH, z1 - T + 0.05, { solid: false, tint: 0xf0c8b4 });
  d.box(m.plain, DX0 + 0.35, F + 1.2, z1 - T - 0.03, DX1 - 0.35, F + 1.8, z1 - T + 0.06, { solid: false, tint: 0x5a7078 });
  d.box(m.metal, DX0 + 0.08, F + 1, z1 - T - 0.08, DX0 + 0.14, F + 1.25, z1 - T + 0.11, { solid: false });
  const leaf = d.build(sun);
  group.add(leaf);

  const beacon = glow(0xff3020, 1.6);
  beacon.position.set(-20.6, top + 2.65, 17.5);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff5a48 }));
  bulb.position.copy(beacon.position);
  const lights = [0x58ffa0, 0xffb040, 0xff4030, 0x58ffa0, 0xffb040, 0x58ffa0].map((c, i) => {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: c }));
    l.position.set(-19.7 + (i % 3) * 0.22, F + 1.3 + Math.floor(i / 3) * 0.3, z0 + 0.81);
    group.add(l);
    return l;
  });
  group.add(beacon, bulb);

  return {
    group,
    door: world.add(DX0, F, z1 - T, DX1, F + DH, z1),
    setDoor(t) { leaf.position.x = -t * (DX1 - DX0 - 0.06); },
    update(time) {
      const on = Math.max(0, Math.sin(time * 2.2)) ** 3;
      beacon.material.opacity = 0.25 + on * 0.75;
      lights.forEach((l, i) => { l.visible = Math.sin(time * (1.3 + i * 0.7) + i * 2) > -0.2; });
    },
  };
}
