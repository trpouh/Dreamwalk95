import * as THREE from 'three';
import { rng } from '../../core/noise';
import { beam, type Builder } from '../shared/build';
import { DECK, lawnHeight, polar } from './layout';

/** The skyline: glass towers, a lattice TV tower, a blade-roofed hall, a glass shell, wind turbines. */

export interface CityMaterials { glass: THREE.Material; gloss: THREE.Material }

type Plan = [number, number][];
const WHITE = 0xf2fbff, STEEL = 0xb4d4e8;

/* ---------------- floor plans ---------------- */

/** Rectangle with corners rounded by `r`, turned by `rot`. */
function block(x: number, z: number, w: number, d: number, rot = 0, r = 0): Plan {
  const pts: Plan = [];
  const n = r > 0 ? 6 : 0;
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
    for (let i = 0; i <= n; i++) {
      const a = (a0 + (n ? i / n : 0.5)) * Math.PI / 2;
      pts.push([sx * (w / 2 - r) + (n ? Math.cos(a) * r : 0), sz * (d / 2 - r) + (n ? Math.sin(a) * r : 0)]);
    }
  }
  return turn(pts, x, z, rot);
}
function oval(x: number, z: number, w: number, d: number, rot = 0, n = 40): Plan {
  return turn(Array.from({ length: n }, (_, i): [number, number] => [Math.cos((i / n) * Math.PI * 2) * w / 2, Math.sin((i / n) * Math.PI * 2) * d / 2]), x, z, rot);
}
function turn(p: Plan, x: number, z: number, rot: number): Plan {
  const c = Math.cos(rot), s = Math.sin(rot);
  return p.map(([a, b]) => [x + a * c - b * s, z + a * s + b * c]);
}

/** Extrudes a plan to a (possibly slanted) top. UVs run in metres around the walls. */
function prism(b: Builder, wall: THREE.Material, roof: THREE.Material, plan: Plan, y0: number, top: number | ((x: number, z: number) => number), tint = 0xffffff): void {
  const topAt = typeof top === 'number' ? () => top : top;
  const n = plan.length;
  const cx = plan.reduce((s, p) => s + p[0], 0) / n, cz = plan.reduce((s, p) => s + p[1], 0) / n;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], rp: number[] = [], rn: number[] = [];
  let run = 0;
  const cy = topAt(cx, cz);
  for (let i = 0; i < n; i++) {
    const [ax, az] = plan[i], [bx, bz] = plan[(i + 1) % n];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-5) continue;
    const nx = (bz - az) / len, nz = -(bx - ax) / len; // plans run counter-clockwise in x/z
    const ta = topAt(ax, az), tb = topAt(bx, bz);
    pos.push(ax, y0, az, ax, ta, az, bx, tb, bz, ax, y0, az, bx, tb, bz, bx, y0, bz);
    for (let k = 0; k < 6; k++) nor.push(nx, 0, nz);
    uv.push(run, y0, run, ta, run + len, tb, run, y0, run + len, tb, run + len, y0);
    rp.push(ax, ta, az, cx, cy, cz, bx, tb, bz);
    for (let k = 0; k < 3; k++) rn.push(0, 1, 0);
    run += len;
  }
  const make = (p: number[], m: number[], u: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(m, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    return g;
  };
  b.add(wall, make(pos, nor, uv), { keepUV: true, tint });
  b.add(roof, make(rp, rn, new Array((rp.length / 3) * 2).fill(0)), { keepUV: true, tint: STEEL });
}

/** A plan grown outward from its middle, for cornices and slabs. */
function grow(p: Plan, by: number): Plan {
  const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length;
  return p.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz) || 1; return [x + ((x - cx) / l) * by, z + ((z - cz) / l) * by]; });
}

/* ---------------- buildings ---------------- */

function skyscrapers(b: Builder, { glass, gloss }: CityMaterials): void {
  const band = (p: Plan, y: number, h = 0.8) => prism(b, gloss, gloss, grow(p, 0.35), y, y + h, WHITE);

  // the group across the water
  const a = block(79, -140, 19, 17, 0.12, 3);
  prism(b, glass, gloss, a, 0, 37); band(a, 37, 1);
  prism(b, glass, gloss, block(79, -140, 14, 12, 0.12, 2), 38, 42); band(block(79, -140, 14, 12, 0.12, 2), 42);

  prism(b, glass, gloss, block(100, -143, 12, 13, -0.2), 0, (x) => 70 - (x - 100) * 0.35);
  prism(b, glass, gloss, block(108, -136, 9, 9, -0.2), 0, 47, 0xd8ecff);
  b.add(gloss, new THREE.CylinderGeometry(0.1, 0.45, 20, 6).translate(97, 79, -143), { tint: WHITE });

  prism(b, glass, gloss, block(122, -146, 14, 14, 0.35), 0, (x) => 84 + (x - 122) * 0.75);
  prism(b, glass, gloss, block(118, -139, 9, 8, 0.35), 0, (x) => 60 + (x - 118) * 0.9, 0xcfe6ff);
  const c = block(142, -148, 13, 13, -0.1, 1.5);
  prism(b, glass, gloss, c, 0, 68); band(c, 68, 1.4);
  const d = block(160, -146, 14, 13, 0.2);
  prism(b, glass, gloss, d, 0, 82, 0xe4f3ff); band(d, 60, 1.6); band(d, 82, 1);

  const e = block(110, -124, 15, 14, 0.05);
  prism(b, glass, gloss, e, 0, 40, 0xb8d4f8); band(e, 40);
  const f = oval(132, -124, 25, 18, 0.1);
  prism(b, glass, gloss, f, 0, 46); band(f, 46, 1.2);
  prism(b, gloss, gloss, block(122.5, -117.5, 2.2, 3, 0.4), 0, 44, WHITE);

  // the curved block behind the TV tower
  const g = oval(-22, -98, 22, 24, 0.1);
  prism(b, glass, gloss, g, 0, 37); band(g, 37, 1.1);
  prism(b, gloss, gloss, block(-23, -98, 12, 12, 0.1, 2), 38, 40.5, STEEL);
  prism(b, glass, gloss, block(-41, -96, 16, 15, 0.05), 0, 34, 0xc4dcff); band(block(-41, -96, 16, 15, 0.05), 34);
  for (const x of [-35.5, -32.4]) prism(b, gloss, gloss, block(x, -88.5, 1.5, 4, 0), 0, 42, WHITE);
  prism(b, glass, gloss, block(-34, -92, 5, 8, 0), 0, 41);

  // hazy background towers all round the north
  const r = rng(41);
  for (let i = 0; i < 40; i++) {
    const ang = -Math.PI * (0.02 + 0.92 * (i / 40)) + (r() - 0.5) * 0.05;
    const rad = 175 + r() * 90, [x, z] = polar(rad, ang);
    const w = 10 + r() * 12, h = (18 + r() * 44) * (x < 60 && x > -10 ? 0.42 : 1);
    prism(b, glass, gloss, r() < 0.3 ? oval(x, z, w, w) : block(x, z, w, w * 0.9, r() * 1.5), 0, r() < 0.4 ? (px) => h + (px - x) * 0.5 : h);
  }
}

/** White lattice mast with a glazed lookout. */
function tvTower(b: Builder, { glass, gloss }: CityMaterials, x: number, z: number): void {
  const half = (y: number) => (y < 12 ? 2.1 + ((12 - y) / 12) ** 2 * 2.6 : 2.1 - (y - 12) * 0.018);
  const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number) => b.add(gloss, beam(x + ax, ay, z + az, x + bx, by, z + bz, w), { tint: WHITE });
  const lattice = (y0: number, y1: number, step: number, size: (y: number) => number, w: number) => {
    for (let y = y0; y < y1 - 0.01; y += step) {
      const p = size(y), q = size(y + step);
      for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        const [tx, tz] = [-sz, sx]; // the next corner round
        seg(sx * p, y, sz * p, sx * q, y + step, sz * q, w);
        seg(sx * p, y, sz * p, tx * q, y + step, tz * q, w * 0.5);
        seg(tx * p, y, tz * p, sx * q, y + step, sz * q, w * 0.5);
        seg(sx * q, y + step, sz * q, tx * q, y + step, tz * q, w * 0.6);
      }
    }
  };
  lattice(DECK, 33.5, 3, half, 0.5);
  const deck = (r: number) => oval(x, z, r * 2, r * 2, Math.PI / 8, 8);
  prism(b, gloss, gloss, deck(3.4), 32.4, 33.6, STEEL);
  prism(b, gloss, gloss, deck(4.6), 33.6, 34.4, WHITE);
  prism(b, glass, gloss, deck(4.3), 34.4, 37, 0xd8ecff);
  prism(b, gloss, gloss, deck(4.7), 37, 37.8, WHITE);
  lattice(37.8, 61.8, 3, (y) => 1.6 - (y - 37.8) * 0.034, 0.32);
  b.add(gloss, new THREE.CylinderGeometry(0.12, 0.5, 24, 8).translate(x, 73.5, z), { tint: WHITE });
  for (const y of [66, 71]) b.add(gloss, new THREE.CylinderGeometry(0.9, 0.9, 0.5, 12).translate(x, y, z), { tint: WHITE });
}

/** Glass hall under one long tilted blade of a roof that runs out over the plaza. */
function hall(b: Builder, { glass, gloss }: CityMaterials): void {
  const roofY = (x: number) => 13.5 - ((x + 40) / 50) * 8;
  const blade: Plan = [[10, -65.5], [4, -61], [-40, -59], [-40, -76], [2, -72]];
  // plans must run the same way round as block()
  const under = new THREE.Shape(blade.map(([x, z]) => new THREE.Vector2(x, z)));
  for (const [dy, up] of [[0.7, true], [0, false]] as const) {
    const g = new THREE.ShapeGeometry(under).toNonIndexed();
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getY(i); p.setXYZ(i, x, roofY(x) + dy, z); n.setXYZ(i, 0.15, up ? 1 : -1, 0); }
    b.add(gloss, g, { tint: up ? WHITE : 0xa9d4ee });
  }
  for (let i = 0; i < blade.length; i++) {
    const [ax, az] = blade[i], [bx, bz] = blade[(i + 1) % blade.length];
    b.add(gloss, beam(ax, roofY(ax) + 0.35, az, bx, roofY(bx) + 0.35, bz, 0.5, 0.75), { tint: WHITE });
  }
  prism(b, glass, gloss, block(-24, -68.5, 28, 9), DECK, (x) => roofY(x) - 0.1, 0xa8ccf4);
  b.world.add(-38, 0, -73, -10, 8, -64);
  for (let x = -37; x <= -11; x += 2.6) b.add(gloss, beam(x, DECK, -63.7, x, roofY(x), -63.7, 0.16), { tint: WHITE });
  // slim leaning columns under the open end
  for (const [x, z] of [[-6, -63.5], [-6, -71], [0, -63], [0, -70.5], [5, -64], [5, -69]]) {
    b.add(gloss, beam(x, DECK, z, x + 0.7, roofY(x) + 0.1, z, 0.3), { tint: WHITE });
    b.world.add(x - 0.2, 0, z - 0.2, x + 0.5, 6, z + 0.2);
  }
  for (const x of [-4, 2]) {
    b.box(gloss, x - 1.3, DECK, -67.6, x + 1.3, DECK + 0.45, -66.8, { tint: WHITE });
  }
}

/** The blue glass shell in the distance, with white ribs. */
function shell(b: Builder, { glass, gloss }: CityMaterials): void {
  const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
  const blue = 0x5aa4f2;
  b.add(gloss, at(new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2).scale(20, 14, 13), 22, 0.3, -110), { tint: blue });
  b.add(gloss, at(new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2).scale(5, 17, 15.5), 21, 0.3, -109), { tint: 0x8cc6fa });
  for (const [x, w] of [[12, 0.93], [31, 0.9]]) {
    b.add(gloss, at(new THREE.TorusGeometry(1, 0.03, 8, 40, Math.PI).scale(9 * w, 9 * w, 9).rotateY(x < 20 ? 0.25 : -0.25), x, 0.3, -98.5), { tint: WHITE });
    prism(b, glass, gloss, oval(x, -100, 15, 5), DECK, 5.5, 0xd8ecff);
  }
}

export function buildCity(b: Builder, m: CityMaterials): void {
  skyscrapers(b, m);
  tvTower(b, m, -31, -54);
  b.world.add(-36, 0, -59, -26, 9, -49);
  hall(b, m);
  shell(b, m);
}

/** White wind turbines on the southern hills. */
export function turbines(m: THREE.Material): { group: THREE.Group; update(t: number): void } {
  const group = new THREE.Group(), rotors: THREE.Object3D[] = [];
  const paint = (g: THREE.BufferGeometry) => {
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.95), 3));
    return g;
  };
  const mast = paint(new THREE.CylinderGeometry(0.5, 1.1, 40, 12).translate(0, 20, 0));
  const nose = paint(new THREE.SphereGeometry(1.2, 14, 10).scale(1, 1, 1.7));
  const blade = paint(new THREE.ConeGeometry(0.95, 19, 6).scale(1, 1, 0.22).translate(0, 10, 0));
  for (const [r, a] of [[170, 1.0], [205, 1.45], [160, 1.95], [215, 2.4], [190, 0.45]]) {
    const [x, z] = polar(r, a), t = new THREE.Group(), rotor = new THREE.Group();
    for (let i = 0; i < 3; i++) { const k = new THREE.Mesh(blade, m); k.rotation.z = (i / 3) * Math.PI * 2; rotor.add(k); }
    rotor.position.set(0, 40, 2);
    rotor.rotation.z = r;
    const hub = new THREE.Mesh(nose, m);
    hub.position.set(0, 40, 1);
    t.add(new THREE.Mesh(mast, m), hub, rotor);
    t.position.set(x, lawnHeight(r, a) - 1, z);
    t.rotation.y = Math.PI + (a - Math.PI / 2) * -0.6;
    rotors.push(rotor);
    group.add(t);
  }
  return { group, update(t) { rotors.forEach((r, i) => { r.rotation.z = i * 2 + t * (0.55 + (i % 3) * 0.08); }); } };
}
