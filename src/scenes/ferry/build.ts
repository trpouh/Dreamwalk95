import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BoxWorld, type Solid } from '../../core/boxWorld';
import { Ink } from '../helium/ink';
import { drape, loft, ring } from '../shared/loft';
import { BLOCKS, CABIN, DECK, DOOR, FIGURE, PANELS, SEA, SEAT, SOULS, TV, VENDING, WALL, WINDOWS, type Pose, type Soul } from './layout';
import { M, TOP, U, glass, mesh } from './look';
import { SHEET, type Print } from './prints';

type V = readonly [number, number, number];

/** A flat picture. Corners anticlockwise from bottom left; a part of the print sheet, or the whole 0..1 square. */
function card(a: V, b: V, c: V, d: V, kind: number, seed = 0, print?: Print): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), [x, y, w, h] = print ? SHEET[print].map((v) => v / 2048) : [0, 0, 1, 1];
  const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize();
  const v0 = 1 - y - h, v1 = 1 - y;
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([x, v0, x + w, v0, x + w, v1, x, v1], 2));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(() => [1, 1, kind, seed]), 4));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
/** Upright picture facing along z (`dir` 1 or -1) or along x. */
const faceZ = (x: number, y: number, z: number, w: number, h: number, dir: number, kind: number, seed = 0, print?: Print) => card([x - dir * w / 2, y - h / 2, z], [x + dir * w / 2, y - h / 2, z], [x + dir * w / 2, y + h / 2, z], [x - dir * w / 2, y + h / 2, z], kind, seed, print);
const faceX = (x: number, y: number, z: number, w: number, h: number, dir: number, kind: number, seed = 0, print?: Print) => card([x, y - h / 2, z + dir * w / 2], [x, y - h / 2, z - dir * w / 2], [x, y + h / 2, z - dir * w / 2], [x, y + h / 2, z + dir * w / 2], kind, seed, print);

/** A round bar between two points. */
function bar(a: V, b: V, r: number, kind: number = M.metal, segs = 8): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length(), g = new THREE.CylinderGeometry(r, r, l, segs, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  const n = g.getAttribute('position').count, f = new Float32Array(n * 4); for (let i = 0; i < n; i++) f[i * 4 + 2] = kind;
  g.setAttribute('aFace', new THREE.BufferAttribute(f, 4));
  return g;
}

/** One moulded shell on a steel beam. The sitter faces -z; origin on the floor under the middle of the seat. */
function chair(): THREE.BufferGeometry {
  // the profile from the front lip over the pan and up the back: z, y
  const line: [number, number][] = [[-0.235, 0.405], [-0.23, 0.432], [-0.19, 0.445], [-0.08, 0.432], [0.05, 0.42], [0.14, 0.432], [0.195, 0.49], [0.222, 0.58], [0.243, 0.70], [0.262, 0.80], [0.272, 0.835], [0.285, 0.84]];
  const curve = new THREE.CatmullRomCurve3(line.map(([z, y]) => new THREE.Vector3(0, y, z))), T = 30, S = 16, pos: number[] = [], idx: number[] = [];
  for (let side = 0; side < 2; side++) for (let j = 0; j <= T; j++) for (let i = 0; i <= S; i++) {
    const p = curve.getPoint(j / T), s = (i / S) * 2 - 1, end = Math.min(1, Math.min(j, T - j) / 3.2), w = 0.232 * (0.86 + 0.14 * Math.sqrt(1 - (1 - end) ** 2));
    // dished across, edges rolled
    const dish = 0.030 * s * s + (Math.abs(s) > 0.9 ? -0.02 * ((Math.abs(s) - 0.9) / 0.1) : 0), back = Math.min(1, Math.max(0, (j / T - 0.45) * 4));
    pos.push(s * w, p.y + dish * (1 - back) - side * 0.006, p.z - dish * back + side * 0.006 * back);
    if (j < T && i < S) { const k = side * (T + 1) * (S + 1) + j * (S + 1) + i, q = k + S + 1; if (side) idx.push(k, q, k + 1, k + 1, q, q + 1); else idx.push(k, k + 1, q, k + 1, q + 1, q); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  const f = new Float32Array((pos.length / 3) * 4); for (let i = 0; i < f.length; i += 4) { f[i] = f[i + 1] = 1; f[i + 2] = M.seat; }
  g.setAttribute('aFace', new THREE.BufferAttribute(f, 4)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export interface Door { mesh: THREE.Object3D; solid: Solid; side: number; open: number; want: number; since: number }
export interface Ship { world: BoxWorld; still: THREE.Object3D[]; furniture: THREE.Object3D[]; panes: THREE.Mesh; doors: Door[] }

export function build(): Ship {
  const k = new Ink(), low = new Ink(), out = new Ink(), world = new BoxWorld(() => 0), pics: THREE.BufferGeometry[] = [], tubes: THREE.BufferGeometry[] = [], lowTubes: THREE.BufferGeometry[] = [];
  const { w, z0, z1, h } = CABIN, W = w + WALL, y0 = 0.98, y1 = 1.92, half = 0.8;

  // the room
  k.quad([-w, 0, z1], [w, 0, z1], [w, 0, z0], [-w, 0, z0], M.floor, 0);
  k.quad([-w, h, z0], [w, h, z0], [w, h, z1], [-w, h, z1], M.ceiling, 0);
  k.quad([-w, 0, z0], [w, 0, z0], [w, h, z0], [-w, h, z0], M.wall, 0);
  k.quad([w, 0, z1], [-w, 0, z1], [-w, h, z1], [w, h, z1], M.wall, 0);
  world.add(-W, 0, z0 - 1, W, 3, z0); world.add(-W, 0, z1, W, 3, z1 + WALL);
  const holes = [...WINDOWS.map((z) => ({ a: z - half, b: z + half, lo: y0, hi: y1 })), { a: DOOR.z - DOOR.half, b: DOOR.z + DOOR.half, lo: 0, hi: DOOR.h }].sort((a, b) => a.a - b.a);
  const panes = new Ink();
  for (const s of [-1, 1]) {
    const piece = (a: number, b: number, lo: number, hi: number) => {
      if (b - a < 1e-3 || hi - lo < 1e-3) return;
      const [p, q] = s < 0 ? [b, a] : [a, b];
      k.quad([s * w, lo, p], [s * w, lo, q], [s * w, hi, q], [s * w, hi, p], M.wall, 0);
      out.quad([s * W, lo, q], [s * W, lo, p], [s * W, hi, p], [s * W, hi, q], M.hull, 0);
    };
    let at = z0;
    for (const o of holes) {
      piece(at, o.a, 0, h + 0.2); piece(o.a, o.b, 0, o.lo); piece(o.a, o.b, o.hi, h + 0.2); at = o.b;
      const x0 = s < 0 ? -W - 0.012 : w - 0.012, x1 = s < 0 ? -w + 0.012 : W + 0.012, e = 0.035;
      // the frame
      k.box(x0, o.lo - e, o.a - e, x1, o.hi + e, o.a, M.metal); k.box(x0, o.lo - e, o.b, x1, o.hi + e, o.b + e, M.metal); k.box(x0, o.hi, o.a, x1, o.hi + e, o.b, M.metal, 0, { under: true }); k.box(x0, o.lo - e, o.a, x1, o.lo, o.b, M.metal);
      if (o.lo > 0) { const x = s * (w + 0.07); panes.quad([x, o.lo, o.b], [x, o.lo, o.a], [x, o.hi, o.a], [x, o.hi, o.b], 0, 0); }
      else k.box(x0, 0, o.a, x1, 0.025, o.b, M.metal);
    }
    piece(at, z1, 0, h + 0.2);
    const X0 = s < 0 ? -W : w, X1 = s < 0 ? -w : W, a = DOOR.z - DOOR.half, b = DOOR.z + DOOR.half;
    world.add(X0, 0, z0 - 1, X1, 3, a); world.add(X0, 0, b, X1, 3, z1 + WALL);
    // heater along the wall, exit sign, notices beside the door
    low.box(s < 0 ? -w : w - 0.13, 0.10, z0 + 0.3, s < 0 ? -w + 0.13 : w, 0.34, 7.6, M.metal);
    pics.push(faceX(s * (w - 0.02), 2.24, DOOR.z, 0.54, 0.18, -s, M.print, 1.5, 'exit'), faceX(s * (w - 0.012), 1.55, 8.0, 0.34, 0.34, -s, M.print, 0, 'muster'));
    pics.push(s < 0 ? faceX(-w + 0.012, 1.5, 14.2, 0.6, 0.8, 1, M.print, 0, 'times') : faceX(w - 0.012, 1.5, 14.2, 0.6, 0.8, -1, M.print, 0, 'safety'));
    pics.push(faceX(s * (W + 0.012), 1.6, 7.7, 0.3, 0.3, s, M.print, 0, 'smoke'));
  }
  PANELS.forEach((p, i) => pics.push(card([p.x - 0.31, h - 0.012, p.z - 0.62], [p.x - 0.31 , h - 0.012, p.z + 0.62], [p.x + 0.31, h - 0.012, p.z + 0.62], [p.x + 0.31, h - 0.012, p.z - 0.62], M.lamp, i)));
  for (const p of PANELS) for (const s of [-1, 1]) { k.box(p.x + s * 0.325 - 0.015, h - 0.03, p.z - 0.64, p.x + s * 0.325 + 0.015, h, p.z + 0.64, M.metal, 0, { under: true }); k.box(p.x - 0.32, h - 0.03, p.z + s * 0.635 - 0.015, p.x + 0.32, h, p.z + s * 0.635 + 0.015, M.metal, 0, { under: true }); }

  // seats: shells on beams, two feet to a beam
  const spots: THREE.Matrix4[] = [];
  for (const b of BLOCKS) for (let r = 0; r < SEAT.rows; r++) {
    const z = SEAT.first + r * SEAT.row, x1 = b.x + b.n * SEAT.pitch;
    for (let i = 0; i < b.n; i++) spots.push(new THREE.Matrix4().makeTranslation(b.x + (i + 0.5) * SEAT.pitch, 0, z));
    low.box(b.x + 0.05, 0.33, z - 0.03, x1 - 0.05, 0.385, z + 0.03, M.metal, 0, { under: true });
    for (const x of [b.x + 0.55, x1 - 0.55]) { low.box(x - 0.025, 0.03, z - 0.03, x + 0.025, 0.34, z + 0.03, M.metal); low.box(x - 0.035, 0, z - 0.22, x + 0.035, 0.035, z + 0.22, M.metal); }
    world.add(Math.abs(b.x) > 6 ? -w : b.x, 0, z - 0.17, x1 > 6 ? w : x1, 1.0, z + 0.28);
  }
  // the number of the row, on a little plate at the aisle
  for (const b of BLOCKS) for (const e of b.x < -6 ? [1] : b.x > 3 ? [-1] : [-1, 1]) for (let r = 0; r < SEAT.rows; r++) {
    const x = (e > 0 ? b.x + b.n * SEAT.pitch : b.x) + e * 0.012, p = faceX(x, 0.66, SEAT.first + r * SEAT.row + 0.24, 0.13, 0.13, e, M.print, 0, 'rows'), uv = p.getAttribute('uv') as THREE.BufferAttribute, [sx, , sw] = SHEET.rows;
    for (let i = 0; i < 4; i++) uv.setX(i, (sx + (r + (i === 1 || i === 2 ? 1 : 0)) * (sw / 11)) / 2048);
    pics.push(p); low.box(x - e * 0.012 - 0.006, 0.59, SEAT.first + r * SEAT.row + 0.17, x - e * 0.012 + 0.006, 0.73, SEAT.first + r * SEAT.row + 0.31, M.metal);
  }
  const g = chair(), seats = new THREE.InstancedMesh(g, mesh(g).material, spots.length);
  spots.forEach((m, i) => seats.setMatrixAt(i, m));
  seats.frustumCulled = false;

  // television on its bracket
  k.box(TV.x - TV.w / 2 - 0.05, TV.y - TV.h / 2 - 0.05, TV.z - 0.12, TV.x + TV.w / 2 + 0.05, TV.y + TV.h / 2 + 0.05, TV.z, M.rubber, 0, { under: true });
  k.box(TV.x - 0.06, TV.y - 0.1, z0, TV.x + 0.06, TV.y + 0.1, TV.z - 0.1, M.metal, 0, { under: true });
  pics.push(faceZ(TV.x, TV.y, TV.z + 0.004, TV.w, TV.h, 1, M.tv));
  pics.push(faceZ(-3.6, 1.55, z0 + 0.012, 0.6, 0.8, 1, M.print, 0, 'safety'), faceZ(3.4, 1.55, z0 + 0.012, 0.6, 0.8, 1, M.print, 0, 'times'));

  // vending machines
  VENDING.forEach((v, i) => {
    low.box(v.x - v.w / 2, 0.06, z1 - 0.84, v.x + v.w / 2, 1.92, z1 - 0.02, M.rubber); low.box(v.x - v.w / 2 + 0.05, 0, z1 - 0.78, v.x + v.w / 2 - 0.05, 0.06, z1 - 0.05, M.rubber);
    pics.push(faceZ(v.x, 0.99, z1 - 0.846, v.w - 0.03, 1.80, -1, M.vend, 0, i ? 'drinks' : 'snacks'));
    world.add(v.x - v.w / 2 - 0.1, 0, z1 - 0.84, v.x + v.w / 2 + 0.1, 2, z1);
  });
  // cafeteria: a counter with its shutter down
  low.box(1.4, 0, 12.9, 5.8, 1.02, 13.0, M.wall); low.box(1.3, 1.02, 12.82, 5.9, 1.07, 13.25, M.metal, 0, { under: true });
  k.quad([5.8, 1.07, 13.2], [1.4, 1.07, 13.2], [1.4, 2.12, 13.2], [5.8, 2.12, 13.2], M.counter, 0);
  k.box(1.3, 2.12, 12.95, 5.9, h, 13.3, M.wall, 0, { under: true });
  for (const x of [1.3, 5.8]) k.box(x, 0, 13.0, x + 0.1, 2.12, z1, M.wall);
  world.add(1.3, 0, 12.85, 5.9, 3, z1);
  pics.push(faceZ(2.5, 2.285, 12.94, 0.84, 0.28, -1, M.print, 0, 'cafe'), faceZ(4.7, 2.285, 12.94, 0.92, 0.288, -1, M.live));
  // a bin, a pillar at either side of the aft lobby
  low.turn(-4.0, 0, 14.6, [[0.2, 0, M.metal], [0.23, 0.72, M.metal], [0.21, 0.74, M.rubber], [0.12, 0.76, 0]], 0, 20); world.add(-4.2, 0, 14.4, -3.8, 1, 14.8);
  for (const x of [-2.45, 2.45]) { k.turn(x, 0, 4.1, [[0.09, 0, M.metal], [0.09, h, 0]], 0, 18); world.add(x - 0.09, 0, 4.01, x + 0.09, 3, 4.19); }
  k.quad([-w, 0, z0 + 0.012], [w, 0, z0 + 0.012], [w, 0.1, z0 + 0.012], [-w, 0.1, z0 + 0.012], M.rubber, 0);
  for (const s of [-1, 1]) k.box(s * w - 0.012, 0, z0, s * w + 0.012, 0.1, DOOR.z - DOOR.half - 0.04, M.rubber);

  // outside: deck, the deck above, hull
  const D = DECK.w, zf = DECK.z0, za = DECK.aft, ro = 2.62;
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-D, -W] : [W, D];
    out.quad([a, 0, z1 + WALL], [b, 0, z1 + WALL], [b, 0, zf], [a, 0, zf], M.deck, 0);
    out.quad([a, ro, zf], [b, ro, zf], [b, ro, z1 + 0.8], [a, ro, z1 + 0.8], M.hull, 0);
    // pipes and beams overhead
    for (let z = zf + 1; z < z1; z += 2.1) out.box(a, ro - 0.14, z - 0.04, b, ro, z + 0.04, M.hull, 0, { under: true });
    tubes.push(bar([s * 7.5, ro - 0.2, zf], [s * 7.5, ro - 0.2, z1 + 0.6], 0.035, M.hull), bar([s * 7.62, ro - 0.2, zf], [s * 7.62, ro - 0.2, z1 + 0.6], 0.02, M.hull));
    out.quad(s < 0 ? [a, 0, zf] : [b, 0, zf], s < 0 ? [b, 0, zf] : [a, 0, zf], s < 0 ? [b, ro, zf] : [a, ro, zf], s < 0 ? [a, ro, zf] : [b, ro, zf], M.hull, 0);
    out.quad([a, 0, zf], [b, 0, zf], [b, ro, zf], [a, ro, zf], M.hull, 0);
    world.add(a, 0, zf - 1, b, 3, zf);
    // the ship's side
    out.quad([s * D, SEA - 1, s < 0 ? -26 : za], [s * D, SEA - 1, s < 0 ? za : -26], [s * D, 0, s < 0 ? za : -26], [s * D, 0, s < 0 ? -26 : za], M.hull, 0);
    out.box(s * D - 0.06, 0, zf, s * D + 0.06, 0.12, za, M.hull);
    world.add(s * D - 0.06, 0, zf, s * D + 0.5, 2, za);
    for (const z of [-8, 3, 13]) { const x = s * 7.24; out.box(Math.min(s * W, x), 2.04, z - 0.09, Math.max(s * W, x), 2.26, z + 0.09, M.rubber, 0, { under: true }); tubes.push(loft([ring(x, 2.15, z, 0.07, 0.07), ring(s * 7.34, 2.12, z, 0.06, 0.06)], M.bulb, 12)); for (const e of [-0.05, 0.05]) tubes.push(bar([x, 2.24, z + e], [s * 7.38, 2.12, z + e], 0.005), bar([s * 7.38, 2.12, z + e], [x, 2.04, z + e], 0.005)); }
    // stanchions and rails; boxes of life jackets
    for (let z = zf; z <= za + 0.01; z += (za - zf) / 26) tubes.push(bar([s * D, 0.1, z], [s * D, 1.12, z], 0.022, M.hull));
    for (const y of [0.36, 0.60, 0.84]) tubes.push(bar([s * D, y, zf], [s * D, y, za], 0.011, M.hull));
    tubes.push(bar([s * D, 1.13, zf], [s * D, 1.13, za], 0.032, M.metal, 10));
    out.box(s < 0 ? -W - 0.55 : W, 0, -3.2, s < 0 ? -W : W + 0.55, 0.7, -0.6, M.hull); world.add(s < 0 ? -W - 0.55 : W, 0, -3.2, s < 0 ? -W : W + 0.55, 0.9, -0.6);
    // life ring
    const lr = new THREE.TorusGeometry(0.29, 0.062, 10, 32).rotateY(Math.PI / 2).translate(s * (D - 0.09), 0.76, 6.4), cn = lr.getAttribute('position').count, f = new Float32Array(cn * 4), uv = lr.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < cn; i++) { f[i * 4 + 2] = M.print; const [x, y, ww, hh] = Math.floor(uv.getX(i) * 8) % 2 ? SHEET.ring : SHEET.name; uv.setXY(i, (x + (ww > 1000 ? 30 : ww / 2)) / 2048, 1 - (y + (ww > 1000 ? 30 : hh / 2)) / 2048); }
    lr.setAttribute('aFace', new THREE.BufferAttribute(f, 4)); pics.push(lr);
  }
  out.quad([-D, 0, za], [D, 0, za], [D, 0, z1 + WALL], [-D, 0, z1 + WALL], M.deck, 0);
  out.quad([-D, SEA - 1, za], [D, SEA - 1, za], [D, 0, za], [-D, 0, za], M.hull, 0); out.box(-D, 0, za - 0.06, D, 0.12, za + 0.06, M.hull); world.add(-D, 0, za - 0.06, D, 2, za + 0.5);
  for (let i = 0; i <= 13; i++) tubes.push(bar([-D + (i * 2 * D) / 13, 0.1, za], [-D + (i * 2 * D) / 13, 1.12, za], 0.022, M.hull));
  for (const y of [0.36, 0.60, 0.84]) tubes.push(bar([-D, y, za], [D, y, za], 0.011, M.hull)); tubes.push(bar([-D, 1.13, za], [D, 1.13, za], 0.032, M.metal, 10));
  // the wall behind the after deck, the storeys over it, the funnel
  out.quad([-W, 0, z1 + WALL], [W, 0, z1 + WALL], [W, ro, z1 + WALL], [-W, ro, z1 + WALL], M.hull, 0);
  out.box(-D, ro, -20, D, ro + 0.18, z1 + 0.8, M.hull, 0, { under: true }); out.box(-6.5, ro + 0.18, -20, 6.5, 5.6, 13, M.hull); out.turn(0, 5.6, 7, [[1.7, 0, M.hull], [1.5, 3.4, M.rubber], [1.45, 4.3, M.rubber], [0, 4.3, 0]], 0, 28);
  pics.push(faceZ(0, 1.95, z1 + WALL + 0.012, 3.4, 0.48, 1, M.print, 0, 'name'));
  tubes.push(bar([0, ro, 15.4], [0, 4.3, 15.4], 0.05, M.hull), loft([ring(0, 4.36, 15.42, 0.12, 0.12), ring(0, 4.22, 15.5, 0.10, 0.10)], M.bulb, 12));
  for (let x = -D; x <= D; x += D / 6) tubes.push(bar([x, ro + 0.18, z1 + 0.7], [x, ro + 1.2, z1 + 0.7], 0.018, M.hull)); tubes.push(bar([-D, ro + 1.2, z1 + 0.7], [D, ro + 1.2, z1 + 0.7], 0.026, M.hull), bar([-D, ro + 0.7, z1 + 0.7], [D, ro + 0.7, z1 + 0.7], 0.012, M.hull));
  // things on the after deck: slatted benches, mooring bollards, a winch, vents
  for (const x of [-4.2, 4.2]) { for (let i = 0; i < 4; i++) out.box(x - 1.1, 0.43, 17.0 + i * 0.12, x + 1.1, 0.465, 17.09 + i * 0.12, M.hull, 0, { under: true }); for (const e of [-0.9, 0.9]) out.box(x + e - 0.03, 0, 17.02, x + e + 0.03, 0.43, 17.43, M.metal); world.add(x - 1.1, 0, 17.0, x + 1.1, 0.9, 17.46); }
  for (const x of [-7.4, 7.4]) for (const e of [0, 0.62]) { out.turn(x, 0, 22.4 + e, [[0.17, 0, M.rubber], [0.13, 0.08, M.rubber], [0.13, 0.42, M.rubber], [0.18, 0.46, M.rubber], [0.16, 0.54, M.rubber], [0, 0.56, 0]], 0, 18); world.add(x - 0.16, 0, 22.24 + e, x + 0.16, 0.9, 22.56 + e); }
  tubes.push(bar([-0.9, 0.5, 22], [0.9, 0.5, 22], 0.34, M.metal, 24)); for (const x of [-1.0, 0.94]) out.box(x, 0, 21.5, x + 0.08, 1.0, 22.5, M.hull); world.add(-1.05, 0, 21.5, 1.05, 1.1, 22.5);
  for (const x of [-2.6, 2.6]) { tubes.push(loft([ring(x, 0, 16.4, 0.16, 0.16), ring(x, 0.9, 16.4, 0.16, 0.16), ring(x, 1.18, 16.5, 0.19, 0.19), ring(x, 1.24, 16.78, 0.26, 0.26)], M.hull, 18)); world.add(x - 0.18, 0, 16.2, x + 0.18, 1.3, 16.8); }

  const doors: Door[] = [-1, 1].map((side) => {
    const l = new Ink(), x = side * (w - 0.045), d = DOOR.half + 0.05;
    l.box(x - 0.025, 0.03, -d, x + 0.025, DOOR.h + 0.03, d, M.metal); l.box(x - 0.06, 1.0, -d + 0.1, x + 0.06, 1.24, -d + 0.13, M.rubber);
    const m = mesh(l.geometry());
    m.position.z = DOOR.z;
    return { mesh: m, side, solid: world.add(x - 0.1, 0, DOOR.z - DOOR.half, x + 0.1, 3, DOOR.z + DOOR.half), open: 0, want: 0, since: 0 };
  });
  const furniture = [mesh(low.geometry()), ...(lowTubes.length ? [mesh(mergeGeometries(lowTubes)!)] : []), seats];
  return { world, doors, furniture, still: [mesh(k.geometry()), mesh(out.geometry()), mesh(mergeGeometries(tubes)!), mesh(mergeGeometries(pics)!)], panes: mesh(panes.geometry(), glass) };
}

/** A passenger: body, head, and the point the head turns on. Faces -z, origin between the feet (or under the seat). */
function body(pose: Pose, coat: number): { body: THREE.BufferGeometry; head: THREE.BufferGeometry; neck: V } {
  const C = M.cloth, skull: THREE.BufferGeometry[] = [], sit = pose === 'sit' || pose === 'sleep', parts: THREE.BufferGeometry[] = [];
  const hip = sit ? 0.50 : 0.92, lean = pose === 'rail' ? -0.30 : sit ? 0.03 : 0, tilt = pose === 'sleep' ? 0.10 : 0, nod = pose === 'sleep' ? -0.05 : pose === 'sit' ? -0.055 : -0.02;
  const up = (t: number): V => [tilt * t * t * 0.6, hip + t * (pose === 'rail' ? 0.44 : 0.50), (sit ? 0.06 : 0) + lean * t + (sit ? 0.07 * t : 0)];
  const R = (t: number, a: number, b: number, dz = 0) => { const [x, y, z] = up(t); return ring(x, y, z + dz, a, b); };
  // coat, with the collar up
  parts.push(drape([R(sit ? -0.06 : -0.34, sit ? 0.20 : 0.205, sit ? 0.17 : 0.155), R(0.12, 0.192, 0.150), R(0.45, 0.198, 0.142), R(0.78, 0.218, 0.138), R(0.95, 0.196, 0.118), R(1.05, 0.122, 0.102), R(1.13, 0.092, 0.096), R(1.20, 0.086, 0.094)], 0.13, 5, coat + 2, C).applyMatrix4(new THREE.Matrix4()));
  const cloth = parts[0].getAttribute('aFace') as THREE.BufferAttribute; for (let i = 0; i < cloth.count; i++) cloth.setW(i, coat);
  const [hx, hy0, hz] = up(1.0), hy = hy0 - 0.055, H = (dx: number, dy: number, dz: number, a: number, b: number) => ring(hx + dx + tilt * dy * 2.2, hy + dy, hz + dz + nod * dy * 4, a, b);
  // head, then a wool hat pulled low
  skull.push(loft([H(0, 0.05, -0.005, 0.052, 0.055), H(0, 0.13, -0.012, 0.055, 0.066), H(0, 0.17, -0.018, 0.067, 0.084), H(0, 0.23, -0.012, 0.076, 0.096), H(0, 0.29, -0.004, 0.077, 0.098)], M.skin, 20));
  skull.push(loft([H(0, 0.205, -0.106, 0.010, 0.010), H(0, 0.235, -0.108, 0.008, 0.012), H(0, 0.265, -0.098, 0.006, 0.008)], M.skin, 8));
  // closed eyes, or nearly, and a mouth
  for (const s of [-1, 1]) skull.push(loft([H(s * 0.018, 0.246, -0.0935, 0.004, 0.003), H(s * 0.030, 0.243, -0.0915, 0.004, 0.004), H(s * 0.043, 0.245, -0.083, 0.004, 0.003)], M.skin, 8, 1));
  skull.push(loft([H(-0.021, 0.180, -0.094, 0.003, 0.003), H(0, 0.182, -0.100, 0.003, 0.003), H(0.021, 0.180, -0.094, 0.003, 0.003)], M.skin, 8, 1));
  skull.push(drape([H(0, 0.255, 0.004, 0.086, 0.106), H(0, 0.285, 0.004, 0.090, 0.110), H(0, 0.33, 0.006, 0.084, 0.100), H(0, 0.365, 0.01, 0.055, 0.066), H(0, 0.378, 0.012, 0.008, 0.01)], 0.05, 18, 3, C));
  const hat = skull[skull.length - 1].getAttribute('aFace') as THREE.BufferAttribute; for (let i = 0; i < hat.count; i++) hat.setW(i, (coat + 2) % 5);
  for (const s of [-1, 1]) {
    const x = s * 0.095, foot = (fy: number, fz: number) => parts.push(loft([ring(x, fy + 0.045, fz + 0.09, 0.040, 0.042), ring(x, fy + 0.05, fz, 0.047, 0.046), ring(x, fy + 0.036, fz - 0.14, 0.043, 0.030)], M.rubber, 12));
    if (sit) { parts.push(loft([ring(x, hip - 0.0, 0.05, 0.088, 0.088), ring(x * 1.15, hip + 0.02, -0.18, 0.080, 0.078), ring(x * 1.25, hip + 0.01, -0.36, 0.064, 0.064), ring(x * 1.25, hip - 0.08, -0.40, 0.058, 0.060), ring(x * 1.2, 0.24, -0.38, 0.052, 0.056), ring(x * 1.15, 0.07, -0.37, 0.056, 0.062)], C, 16, 5)); foot(0, -0.40); }
    else { parts.push(loft([ring(x, hip + 0.02, 0, 0.088, 0.092), ring(x, hip - 0.22, 0, 0.074, 0.078), ring(x, 0.48, -0.012, 0.058, 0.062), ring(x, 0.25, 0.008, 0.052, 0.056), ring(x, 0.06, 0.012, 0.058, 0.064)], C, 16, 5)); foot(0, -0.02); }
    const [sx, sy, sz] = up(0.90), a: V = [sx + s * 0.185, sy, sz];
    const elbow: V = sit ? [s * 0.255, hip + 0.20, 0.06] : pose === 'rail' ? [s * 0.24, 1.17, -0.30] : [s * 0.235, hip + 0.16, 0.03];
    const hand: V = sit ? (pose === 'sleep' ? [s * 0.05, hip + 0.13, -0.17] : [s * 0.05, hip + 0.17, -0.24]) : pose === 'rail' ? [s * 0.03, 1.21, -0.46] : s > 0 ? [0.10, hip + 0.27, -0.26] : [-0.20, hip - 0.08, -0.05];
    const mix = (p: V, q: V, t: number): V => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    parts.push(loft([ring(...a, 0.066, 0.068), ring(...mix(a, elbow, 0.5), 0.060, 0.062), ring(...elbow, 0.055, 0.057), ring(...mix(elbow, hand, 0.5), 0.050, 0.052), ring(...mix(elbow, hand, 0.86), 0.044, 0.046)], C, 14, coat));
    parts.push(loft([ring(...mix(elbow, hand, 0.84), 0.028, 0.030), ring(...hand, 0.036, 0.026), ring(...mix(elbow, hand, 1.22), 0.018, 0.014)], M.skin, 10));
  }
  const join = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map((p) => { for (const n of Object.keys(p.attributes)) if (!['position', 'normal', 'uv', 'aFace'].includes(n)) p.deleteAttribute(n); return p; }))!;
  const neck = up(1.05);
  return { body: join(parts), head: join(skull).translate(-neck[0], -neck[1], -neck[2]), neck };
}
export interface Person { body: THREE.Mesh; head: THREE.Mesh }
export function person(s: Pick<Soul, 'x' | 'z' | 'yaw' | 'pose' | 'coat'>): Person {
  const g = body(s.pose, s.coat), m = mesh(g.body), head = mesh(g.head);
  head.position.set(...g.neck);
  m.add(head);
  m.position.set(s.x, 0, s.z);
  m.rotation.y = s.yaw;
  return { body: m, head };
}

/** What each of them leaves behind. */
export function leftover(s: Soul): THREE.Mesh {
  let g: THREE.BufferGeometry;
  if (s.left === 'jacket') g = mergeGeometries([drape([ring(0.02, 0.43, 0.02, 0.21, 0.17), ring(0, 0.50, 0.05, 0.17, 0.13), ring(-0.02, 0.62, 0.17, 0.17, 0.06), ring(-0.01, 0.78, 0.235, 0.19, 0.045), ring(0, 0.86, 0.27, 0.15, 0.035), ring(0, 0.87, 0.29, 0.02, 0.01)], 0.5, 5, 3, M.cloth), loft([ring(0.17, 0.76, 0.2, 0.05, 0.04), ring(0.23, 0.55, 0.02, 0.05, 0.035), ring(0.24, 0.36, -0.12, 0.045, 0.03), ring(0.235, 0.22, -0.13, 0.04, 0.03)], M.cloth, 12, 0)])!;
  else if (s.left === 'cup') { const k = new Ink(); k.turn(0.14, 0.445, 0, [[0.028, 0, M.ceiling], [0.040, 0.105, M.ceiling], [0.037, 0.106, M.rubber], [0, 0.095, 0]], 0, 20); g = k.geometry(); }
  else if (s.left === 'phone') { const k = new Ink(); k.box(-0.038, 0.440, -0.13, 0.038, 0.449, 0.03, M.rubber); g = mergeGeometries([k.geometry(), card([-0.034, 0.4505, 0.025], [0.034, 0.4505, 0.025], [0.034, 0.4505, -0.125], [-0.034, 0.4505, -0.125], M.print, 4, 'phone')])!; }
  else if (s.left === 'can') g = loft([ring(0, 0.033, -0.06, 0.028, 0.028), ring(0, 0.033, -0.053, 0.033, 0.033), ring(0, 0.033, 0.053, 0.033, 0.033), ring(0, 0.033, 0.06, 0.028, 0.028)], M.metal, 20);
  else g = mergeGeometries([loft([ring(0.02, 1.169, -0.36, 0.0042, 0.0042), ring(0.02, 1.171, -0.425, 0.0042, 0.0042)], M.ceiling, 8), loft([ring(0.02, 1.169, -0.352, 0.0040, 0.0040), ring(0.02, 1.169, -0.361, 0.0046, 0.0046)], M.ember, 8)])!;
  g.computeBoundingBox();
  const m = mesh(g);
  m.position.set(s.x, 0, s.z);
  m.rotation.y = s.left === 'can' ? 0 : s.yaw;
  m.visible = false;
  return m;
}
/** `now` is where they are at first, `glass` where the windows keep them (and where they come back to). */
export const people = () => SOULS.map((s) => ({ soul: s, now: person(s), glass: person({ ...s.glass, yaw: 0, pose: s.pose === 'sleep' ? 'sleep' : 'sit', coat: s.coat }), left: s.left ? leftover(s) : null }));
export const figure = () => person(FIGURE);

/** Draws the heights of furniture and people from above. Everything on layer 1 counts. */
export function bakeTop(renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
  top ??= (() => {
    const t = new THREE.WebGLRenderTarget(1024, 1984, { depthTexture: new THREE.DepthTexture(1024, 1984, THREE.UnsignedIntType) });
    t.depthTexture!.minFilter = t.depthTexture!.magFilter = THREE.NearestFilter;
    const cam = new THREE.OrthographicCamera(-TOP.w, TOP.w, (TOP.z1 - TOP.z0) / 2, -(TOP.z1 - TOP.z0) / 2, 0, 3);
    cam.position.set(0, 2.75, (TOP.z0 + TOP.z1) / 2);
    cam.up.set(0, 0, -1);
    cam.lookAt(0, 0, cam.position.z);
    cam.layers.set(1);
    U.tTop.value = t.depthTexture;
    return { t, cam, m: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }) };
  })();
  const was = renderer.getRenderTarget(), old = scene.overrideMaterial, tex = U.tTop.value;
  U.tTop.value = null;
  scene.overrideMaterial = top.m;
  renderer.setRenderTarget(top.t);
  renderer.clear();
  renderer.render(scene, top.cam);
  renderer.setRenderTarget(was);
  scene.overrideMaterial = old;
  U.tTop.value = tex;
}
let top: { t: THREE.WebGLRenderTarget; cam: THREE.OrthographicCamera; m: THREE.Material } | null = null;
