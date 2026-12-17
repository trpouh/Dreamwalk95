import * as THREE from 'three';
import type { Builder, Lamp, PartOptions } from '../shared/build';
import type { Room } from './layout';
import type { Materials } from './materials';

export type RoomKind = 'bedroom' | 'office' | 'living' | 'ward' | 'bath' | 'storage' | 'class' | 'boiler' | 'closet' | 'empty';

/**
 * Furnishes a room. Pieces are placed in (u, v): u is the distance from the
 * outer wall (away from the corridor), v from the wall at `vStart`, so one
 * layout works mirrored in every room. Keeping to v < 4.3 leaves doors clear.
 */
export function furnish(b: Builder, m: Materials, kind: RoomKind, r: Room, outerIsLow: boolean, vFromLow: boolean, lamps: Lamp[]): void {
  const X = (u: number) => (outerIsLow ? r.x0 + u : r.x1 - u);
  const Z = (v: number) => (vFromLow ? r.z0 + v : r.z1 - v);
  const box = (mat: THREE.Material, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, o: PartOptions = {}) =>
    b.box(mat, Math.min(X(u0), X(u1)), r.y + y0, Math.min(Z(v0), Z(v1)), Math.max(X(u0), X(u1)), r.y + y1, Math.max(Z(v0), Z(v1)), o);
  const block = (u0: number, u1: number, v0: number, v1: number, h: number) =>
    b.world.add(Math.min(X(u0), X(u1)), r.y, Math.min(Z(v0), Z(v1)), Math.max(X(u0), X(u1)), r.y + h, Math.max(Z(v0), Z(v1)));
  const soft = { solid: false };
  const legs = (mat: THREE.Material, u0: number, u1: number, v0: number, v1: number, h: number, w = 0.07) => {
    for (const u of [u0, u1 - w]) for (const v of [v0, v1 - w]) box(mat, u, u + w, v, v + w, 0, h, soft);
  };
  const table = (u0: number, u1: number, v0: number, v1: number, h = 0.76) => {
    box(m.wood, u0, u1, v0, v1, h - 0.06, h, soft);
    legs(m.wood, u0, u1, v0, v1, h - 0.06);
    block(u0, u1, v0, v1, h);
  };
  /** `face`: direction (in v) the sitter looks. */
  const chair = (u: number, v: number, face: 1 | -1, mat = m.wood) => {
    box(mat, u, u + 0.45, v, v + 0.45, 0.42, 0.47, soft);
    legs(mat, u, u + 0.45, v, v + 0.45, 0.42, 0.05);
    const back = face > 0 ? v : v + 0.4;
    box(mat, u, u + 0.45, back, back + 0.05, 0.47, 0.98, soft);
    block(u, u + 0.45, v, v + 0.45, 0.8);
  };
  const bed = (u: number, v: number, mat: THREE.Material, sheet: string) => {
    box(mat, u, u + 2.05, v, v + 0.98, 0.22, 0.34, soft);
    legs(mat, u, u + 2.05, v, v + 0.98, 0.25);
    box(m.cloth, u + 0.05, u + 2, v + 0.04, v + 0.94, 0.34, 0.54, { solid: false, tint: sheet });
    box(m.cloth, u + 0.1, u + 0.55, v + 0.2, v + 0.78, 0.54, 0.64, soft);
    box(mat, u - 0.03, u + 0.04, v, v + 0.98, 0.2, 1.05, soft);
    block(u, u + 2.05, v, v + 0.98, 0.8);
  };
  const cabinet = (u0: number, u1: number, v0: number, v1: number, h: number, mat = m.wood) => {
    box(mat, u0, u1, v0, v1, 0, h);
    box(m.plain, u0 + 0.04, u1 - 0.04, v1, v1 + 0.015, h * 0.48, h * 0.5, { solid: false, tint: 0x181210 });
  };
  const shelf = (u0: number, u1: number, v0: number, v1: number, seed: number) => {
    for (const y of [0.15, 0.75, 1.35, 1.95]) box(m.metal, u0, u1, v0, v1, y, y + 0.04, soft);
    legs(m.metal, u0, u1, v0, v1, 2, 0.05);
    for (let i = 0; i < 7; i++) {
      const u = u0 + 0.1 + ((i * 0.37 + seed * 0.21) % Math.max(0.1, u1 - u0 - 0.5)), y = [0.19, 0.79, 1.39][(i + seed) % 3];
      const h = 0.2 + ((i * 7 + seed) % 4) * 0.07;
      box(m.wood, u, u + 0.3, v0 + 0.08, v1 - 0.08, y, y + h, { solid: false, tint: i % 2 ? 0xd8c8a8 : 0x88909c });
    }
    block(u0, u1, v0, v1, 2);
  };
  const tv = (u: number, v: number, y: number) => {
    box(m.plain, u, u + 0.6, v, v + 0.5, y, y + 0.5, { solid: false, tint: 0x3a3634 });
    box(m.plain, u + 0.06, u + 0.46, v + 0.5, v + 0.515, y + 0.07, y + 0.43, { solid: false, unlit: true, tint: 0xa8c0d8 });
    lamps.push({ x: X(u + 0.3), y: r.y + y + 0.3, z: Z(v + 1), color: [0.4, 0.55, 0.75], range: 3.6 });
  };

  switch (kind) {
    case 'bedroom':
      bed(0.5, 0.3, m.wood, '#a8988c');
      cabinet(2.7, 3.2, 0.1, 0.6, 0.6);
      cabinet(4.4, 5.8, 0.1, 0.75, 2);
      table(7, 8.3, 0.15, 0.8);
      chair(7.4, 1, -1);
      box(m.cloth, 1, 4.2, 1.8, 3.8, 0.005, 0.02, { solid: false, tint: 0x8a4a44 });
      break;
    case 'office':
      table(1.2, 3, 1.5, 2.4);
      chair(1.9, 0.8, 1);
      box(m.plain, 1.9, 2.4, 1.6, 2, 0.76, 1.16, { solid: false, tint: 0x8a867a });
      box(m.cloth, 2.6, 2.85, 1.7, 2.05, 0.76, 0.8, soft);
      shelf(4.2, 5.8, 0.1, 0.55, 2);
      shelf(6, 7.6, 0.1, 0.55, 5);
      for (let i = 0; i < 3; i++) cabinet(0.1 + i * 0.52, 0.6 + i * 0.52, 0.1, 0.65, 1.3, m.metal);
      break;
    case 'living':
      box(m.cloth, 1.5, 3.6, 3.2, 4.1, 0.1, 0.45, { solid: false, tint: 0x7a6a58 });
      box(m.cloth, 1.5, 3.6, 3.9, 4.2, 0.1, 0.95, { solid: false, tint: 0x7a6a58 });
      block(1.5, 3.6, 3.2, 4.2, 0.95);
      cabinet(1.8, 3.3, 0.1, 0.65, 0.55);
      tv(2.25, 0.12, 0.55);
      table(2, 3.1, 1.7, 2.3, 0.45);
      cabinet(5.4, 6.6, 0.1, 0.6, 1.9);
      box(m.cloth, 1.2, 4.4, 1, 3.3, 0.005, 0.02, { solid: false, tint: 0x5a6a5c });
      break;
    case 'ward':
      for (let i = 0; i < 3; i++) {
        const u = 0.6 + i * 2.9;
        bed(u, 0.3, m.metal, '#c8d0c8');
        if (i < 2) box(m.cloth, u + 2.42, u + 2.46, 0.1, 2.3, 0.3, 2.1, { tint: 0x9ab0a4 });
        cabinet(u + 0.3, u + 0.7, 1.55, 1.95, 0.7, m.metal);
      }
      break;
    case 'bath':
      for (let i = 0; i < 4; i++) {
        const u = 0.6 + i * 1.3;
        box(m.cloth, u, u + 0.6, 0.1, 0.55, 0.68, 0.86, { tint: 0xd8e0dc });
        box(m.metal, u + 0.25, u + 0.35, 0.12, 0.4, 0, 0.7, soft);
        box(m.plain, u + 0.02, u + 0.58, 0.02, 0.04, 1.15, 1.8, { solid: false, tint: 0x8c98a4 });
      }
      box(m.cloth, 7, 8.9, 0.2, 1, 0, 0.55, { tint: 0xd0d8d4 });
      box(m.plain, 7.12, 8.78, 0.32, 0.88, 0.54, 0.56, { solid: false, tint: 0x1c2420 });
      break;
    case 'storage':
      shelf(0.3, 2.1, 0.1, 0.65, 1);
      shelf(2.4, 4.2, 0.1, 0.65, 4);
      for (const [u, v, s, y] of [[5.2, 0.3, 0.9, 0], [6.3, 0.4, 0.8, 0], [5.4, 0.4, 0.7, 0.9], [1.2, 2.6, 1, 0], [7.4, 1.3, 0.75, 0]]) box(m.wood, u, u + s, v, v + s, y, y + s);
      break;
    case 'closet':
      // has doors at both ends, around u = 3.8
      shelf(0.2, 2.2, 0.1, 0.65, 3);
      for (const [u, v, s, y] of [[5.9, 0.4, 0.9, 0], [6, 0.5, 0.7, 0.9], [6.4, 4.2, 0.8, 0]]) box(m.wood, u, u + s, v, v + s, y, y + s);
      break;
    case 'class':
      for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) {
        table(1.3 + i * 2.3, 2.4 + i * 2.3, 1.3 + k * 1.7, 1.8 + k * 1.7, 0.7);
        chair(1.6 + i * 2.3, 1.95 + k * 1.7, -1);
      }
      box(m.plain, 2, 6.2, 0.01, 0.05, 1, 2.2, { solid: false, tint: 0x26352c });
      box(m.wood, 1.9, 6.3, 0.01, 0.09, 0.94, 1, soft);
      break;
    case 'boiler':
      for (const u of [1.5, 4.1]) {
        b.add(m.rust, new THREE.CylinderGeometry(0.85, 0.85, 2.3, 10, 3).translate(X(u), r.y + 1.25, Z(1.2)));
        block(u - 0.8, u + 0.8, 0.4, 2, 2.3);
        box(m.plain, u - 0.25, u + 0.25, 1.98, 2.06, 0.5, 0.8, { solid: false, unlit: true, tint: 0xff6a20 });
        b.add(m.rust, new THREE.CylinderGeometry(0.12, 0.12, 0.8, 6).translate(X(u), r.y + 2.75, Z(1.2)));
        lamps.push({ x: X(u), y: r.y + 0.8, z: Z(2.7), color: [1.5, 0.5, 0.15], range: 5 });
      }
      box(m.rust, 0.2, 9, 0.5, 0.75, 2.5, 2.72, soft);
      box(m.rust, 0.2, 9, 1, 1.15, 2.65, 2.8, soft);
      cabinet(6.6, 7.6, 0.1, 0.6, 1.8, m.metal);
      break;
    case 'empty':
      // one chair, facing the wall
      chair(6.2, 2.4, -1);
      break;
  }
}
