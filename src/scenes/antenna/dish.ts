import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { BoxWorld } from '../../core/boxWorld';
import { fbm, rng } from '../../core/noise';
import { Builder, beam } from '../shared/build';
import { daylight, type Materials } from './materials';
import {
  DOOR, FOCUS_Y, HATCH, HUB_R, HUB_Y, IN, LEGS, OUT, PEDESTAL_H, R, RIM, WALL, bowl, halfWidth,
} from './layout';

/** Everything of a dish that can be seen from outside, plus the inside of the bowl. */

const SEG = 128, RINGS = 34;

export type Side = 0 | 1 | 2 | 3; // west (door), south, east, north
/** Point on a leaning wall: `u` metres along it, `off` metres out from the outer face. */
export function onWall(side: Side, u: number, y: number, off = 0): [number, number, number] {
  const d = halfWidth(y) + off;
  return side === 0 ? [-d, y, u] : side === 1 ? [u, y, d] : side === 2 ? [d, y, -u] : [-u, y, -d];
}

/** Grid patch on a wall; `ua`/`ub` give its edges at each height. */
export function wallPatch(side: Side, ua: (y: number) => number, ub: (y: number) => number, y0: number, y1: number, off = 0, inward = false): THREE.BufferGeometry {
  const ny = Math.max(1, Math.ceil((y1 - y0) / 1.5)), nu = Math.max(1, Math.ceil((ub(y0) - ua(y0)) / 1.5));
  const at = (i: number, j: number) => {
    const y = y0 + ((y1 - y0) * j) / ny;
    return onWall(side, ua(y) + ((ub(y) - ua(y)) * i) / nu, y, off);
  };
  const pos: number[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nu; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      if (inward) pos.push(...a, ...c, ...b, ...a, ...d, ...c);
      else pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** The four walls of the pedestal, with the doorway cut out of the west one. */
export function shell(off: number, inward: boolean): THREE.BufferGeometry[] {
  const w = (y: number) => halfWidth(y) + off;
  const l = (y: number) => -w(y);
  const parts = ([1, 2, 3] as Side[]).map((s) => wallPatch(s, l, w, 0, PEDESTAL_H, off, inward));
  parts.push(
    wallPatch(0, l, () => -DOOR.half, 0, DOOR.h, off, inward),
    wallPatch(0, () => DOOR.half, w, 0, DOOR.h, off, inward),
    wallPatch(0, l, w, DOOR.h, PEDESTAL_H, off, inward),
  );
  return parts;
}

/** Curved part of the bowl between two radii; `drop` shifts it down (the underside). */
function bowlSurface(under: boolean): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const radii = Array.from({ length: RINGS + 1 }, (_, i) => HUB_R + ((R - HUB_R) * i) / RINGS);
  radii.push(RIM);
  const e = 0.05, n = new THREE.Vector3();
  for (const r of radii) {
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const x = c * r, z = s * r;
      // the walkway beyond R is flat; sample the slope just inside each ring
      const q = r > R ? r : r - 0.1;
      const dr = r > R ? 0 : (bowl(c * (q + e), s * (q + e)) - bowl(c * (q - e), s * (q - e))) / (2 * e);
      const drop = under ? (r > R ? 0.5 : 0.5 + ((r - HUB_R) / (R - HUB_R)) * 0.7) : 0;
      pos.push(x, bowl(x, z) - drop, z);
      n.set(-dr * c, 1, -dr * s).normalize().multiplyScalar(under ? -1 : 1);
      nor.push(n.x, n.y, n.z);
      uv.push((i / SEG) * 32, (r - HUB_R) / 7);
    }
  }
  const W = SEG + 1;
  for (let j = 0; j < radii.length - 1; j++) {
    for (let i = 0; i < SEG; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      if (under) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // three's front faces are counter-clockwise: make the winding agree with the normals
  const p = (k: number) => new THREE.Vector3().fromArray(pos, k * 3);
  const [i0, i1, i2] = idx;
  const face = p(i1).sub(p(i0)).cross(p(i2).sub(p(i0)));
  if (face.dot(new THREE.Vector3().fromArray(nor, i0 * 3)) < 0) for (let k = 0; k < idx.length; k += 3) [idx[k], idx[k + 1]] = [idx[k + 1], idx[k]];
  g.setIndex(idx);
  return g;
}

/** Flat middle of the bowl, with the hatch cut out. */
function hub(under: boolean): THREE.BufferGeometry {
  const s = under ? 1 : -1;
  const shape = new THREE.Shape(Array.from({ length: SEG }, (_, i) => {
    const a = (i / SEG) * Math.PI * 2;
    return new THREE.Vector2(Math.cos(a) * HUB_R, Math.sin(a) * HUB_R * s);
  }));
  const pts = [[-OUT, HATCH.z0], [-IN, HATCH.z0], [-IN, HATCH.z1], [-OUT, HATCH.z1]].map(([x, z]) => new THREE.Vector2(x, z * s));
  shape.holes.push(new THREE.Path(pts));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(under ? Math.PI / 2 : -Math.PI / 2);
  return g.translate(0, under ? HUB_Y - 0.5 : HUB_Y, 0);
}

/** A run of straight beams around the rim. */
function rimRing(b: Builder, m: THREE.Material, r: number, lift: number, w: number, tint: number, step = 2): void {
  for (let i = 0; i < SEG; i += step) {
    const p = (k: number) => {
      const a = (k / SEG) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
      return [x, bowl(x, z) + lift, z] as const;
    };
    b.add(m, beam(...p(i), ...p(i + step), w), { tint });
  }
}

/** A caged ladder leaning against a wall, at `u` metres along it. */
function ladder(b: Builder, m: Materials, side: Side, u: number, top: number): void {
  const W = 0.55, off = 0.75;
  for (const s of [-1, 1]) {
    b.add(m.metal, beam(...onWall(side, u + s * W, 0, off), ...onWall(side, u + s * W, top, off), 0.09), { tint: 0xd8794e });
    b.add(m.metal, beam(...onWall(side, u + s * W, 2.4, off + 0.8), ...onWall(side, u + s * W, top, off + 0.8), 0.05), { tint: 0xc06a48 });
  }
  for (let y = 0.35; y < top; y += 0.36) {
    b.add(m.metal, beam(...onWall(side, u - W, y, off), ...onWall(side, u + W, y, off), 0.05), { tint: 0xb8a294 });
  }
  for (let y = 2.4; y < top; y += 1.1) {
    b.add(m.metal, beam(...onWall(side, u - W, y, off), ...onWall(side, u - W, y, off + 0.8), 0.05), { tint: 0xc06a48 });
    b.add(m.metal, beam(...onWall(side, u + W, y, off), ...onWall(side, u + W, y, off + 0.8), 0.05), { tint: 0xc06a48 });
    b.add(m.metal, beam(...onWall(side, u - W, y, off + 0.8), ...onWall(side, u + W, y, off + 0.8), 0.05), { tint: 0xc06a48 });
  }
  for (let y = 1.5; y < top; y += 4) {
    for (const s of [-1, 1]) b.add(m.metal, beam(...onWall(side, u + s * W, y, -0.1), ...onWall(side, u + s * W, y, off), 0.09), { tint: 0xc06a48 });
  }
}

/** Ploughed-up heaps of salt along the foot of the pedestal. */
function heaps(b: Builder, m: Materials): void {
  const r = rng(5);
  for (let i = 0; i < 46; i++) {
    const side = Math.floor(r() * 4) as Side, u = (r() * 2 - 1) * 15;
    if (side === 0 && Math.abs(u) < 5) continue;
    const s = 0.7 + r() * 1.5, seed = i * 7;
    const g = new THREE.IcosahedronGeometry(1, 3);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
      const q = 0.62 + fbm(x * 2 + 9, z * 2 + y * 2 + 9, 4, seed) * 0.8;
      p.setXYZ(k, x * q * s * 1.5, y * q * s * 0.42, z * q * s * 1.2);
    }
    const [x, , z] = onWall(side, u, 0, 0.6 + r() * 1.6);
    g.rotateY(r() * 6).translate(x, -0.08, z);
    // nothing may reach through the wall into the hall
    for (let k = 0; k < p.count; k++) {
      const w = halfWidth(Math.max(0, p.getY(k))) - 0.2;
      if (side === 0) p.setX(k, Math.min(p.getX(k), -w));
      else if (side === 1) p.setZ(k, Math.max(p.getZ(k), w));
      else if (side === 2) p.setX(k, Math.max(p.getX(k), w));
      else p.setZ(k, Math.min(p.getZ(k), -w));
    }
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    const smooth = mergeVertices(g, 0.001);
    smooth.computeVertexNormals();
    b.add(m.salt, smooth);
  }
}

/** Builds the exterior for one orientation. */
export function buildDish(m: Materials, flip: number): THREE.Group {
  const b = new Builder(new BoxWorld());
  for (const g of shell(0, false)) b.add(m.plates, g);
  // door frame through the thickness of the wall
  const x0 = -14.35, x1 = -halfWidth(DOOR.h) + WALL + 0.05;
  const frame = { solid: false, tint: 0xe8b8a0 };
  b.box(m.plates, x0, 0, -DOOR.half - 0.3, x1, DOOR.h + 0.3, -DOOR.half, frame);
  b.box(m.plates, x0, 0, DOOR.half, x1, DOOR.h + 0.3, DOOR.half + 0.3, frame);
  b.box(m.plates, x0, DOOR.h, -DOOR.half - 0.3, x1, DOOR.h + 0.3, DOOR.half + 0.3, frame);
  b.box(m.concrete, x0 - 0.5, 0, -DOOR.half - 0.3, x1, 0.03, DOOR.half + 0.3, { solid: false });
  b.box(m.plain, x0 - 0.06, DOOR.h + 0.45, -0.35, x0 + 0.5, DOOR.h + 0.6, 0.35, { solid: false, tint: 0xffe2b0, unlit: true });

  // weld seams and corner straps
  for (const s of [0, 1, 2, 3] as Side[]) {
    for (const y of [5.4, 10.8]) {
      const w = halfWidth(y);
      b.add(m.plates, beam(...onWall(s, -w, y, 0.02), ...onWall(s, w, y, 0.02), 0.12), { tint: 0x8a6a60 });
    }
    b.add(m.plates, beam(...onWall(s, -halfWidth(0), 0, 0.02), ...onWall(s, -halfWidth(PEDESTAL_H), PEDESTAL_H, 0.02), 0.3), { tint: 0xf0d0c0 });
  }
  ladder(b, m, 0, 11.2, 15.8);
  ladder(b, m, 1, -8.6, 15.8);
  // small service balcony, junction boxes and conduits
  const bal = onWall(0, 6.5, 4.6);
  b.box(m.grate, bal[0] - 1.1, 4.5, 5.2, bal[0] + 0.4, 4.6, 7.8, { solid: false });
  for (const z of [5.2, 6.5, 7.8]) b.add(m.metal, beam(bal[0] - 1.1, 4.6, z, bal[0] - 1.1, 5.6, z, 0.06), { tint: 0xc06a48 });
  for (const y of [5.1, 5.6]) b.add(m.metal, beam(bal[0] - 1.1, y, 5.2, bal[0] - 1.1, y, 7.8, 0.06), { tint: 0xc06a48 });
  for (const [s, u, y, w, h] of [[0, 4.2, 1.2, 0.8, 1.1], [0, -4, 1.5, 1.2, 0.8], [1, 3, 1.4, 1, 1.4], [1, 6, 5, 1.6, 0.9]] as const) {
    const [x, , z] = onWall(s, u, y);
    b.box(m.plates, x - (s ? w / 2 : 0.25), y, z - (s ? 0.25 : w / 2), x + (s ? w / 2 : 0.4), y + h, z + (s ? 0.25 : w / 2), { solid: false, tint: 0xd0a898 });
    b.add(m.metal, beam(...onWall(s, u, y + h, 0.12), ...onWall(s, u, PEDESTAL_H, 0.12), 0.1), { tint: 0xa8583c });
  }
  // narrow windows that light the inside
  for (const [s, u] of [[0, -6], [1, -3], [1, 3]] as const) {
    b.add(m.plain, wallPatch(s, () => u - 0.45, () => u + 0.45, 6, 9.4, 0.04), { tint: 0x1c2c34 });
  }
  heaps(b, m);

  // collar between pedestal and dish
  b.add(m.plates, new THREE.LatheGeometry([[9.3, 15.1], [13.6, 15.1], [13.8, 15.4], [13.8, 17]].map(([x, y]) => new THREE.Vector2(x, y)), 64));

  // the dish
  b.add(m.dish, bowlSurface(true), { keepUV: true });
  b.add(m.dish, bowlSurface(false), { keepUV: true, tint: 0xfff0e6 });
  b.add(m.dish, hub(true), { tessellate: 2 });
  b.add(m.dish, hub(false), { tessellate: 2, tint: 0xfff0e6 });
  // outer lip
  const lip: number[] = [];
  for (let i = 0; i < SEG; i++) {
    const p = (k: number, d: number) => { const a = (k / SEG) * Math.PI * 2, x = Math.cos(a) * RIM, z = Math.sin(a) * RIM; return [x, bowl(x, z) + d, z]; };
    lip.push(...p(i, -0.5), ...p(i, 0.12), ...p(i + 1, 0.12), ...p(i, -0.5), ...p(i + 1, 0.12), ...p(i + 1, -0.5));
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lip, 3));
  lg.computeVertexNormals();
  b.add(m.dish, lg);
  // handrail
  for (const y of [0.55, 1.05]) rimRing(b, m.metal, RIM - 0.06, y, 0.06, 0xe8a080);
  for (let i = 0; i < SEG; i += 2) {
    const a = (i / SEG) * Math.PI * 2, x = Math.cos(a) * (RIM - 0.06), z = Math.sin(a) * (RIM - 0.06), y = bowl(x, z);
    b.add(m.metal, beam(x, y, z, x + 0.001, y + 1.05, z, 0.06), { tint: 0xe8a080 });
  }

  // receiver on four legs over a horn in the middle
  for (const [x, z] of LEGS) {
    const y = bowl(x, z), k = 1.6 / Math.hypot(x, z);
    const side = [-z * k * 0.4, x * k * 0.4];
    for (const s of [-1, 1]) b.add(m.metal, beam(x + side[0] * s, y - 0.3, z + side[1] * s, x * k, FOCUS_Y, z * k, 0.28), { tint: 0xe0c0b0, tessellate: 4 });
    for (let t = 0.12; t < 0.95; t += 0.1) {
      const q = (s: number, tt: number) => [x + side[0] * s + (x * k - x - side[0] * s) * tt, y + (FOCUS_Y - y) * tt, z + side[1] * s + (z * k - z - side[1] * s) * tt] as const;
      b.add(m.metal, beam(...q(-1, t), ...q(1, t + 0.05), 0.12), { tint: 0xc8a090 });
    }
    b.add(m.concrete, new THREE.CylinderGeometry(0.6, 0.9, 1.1, 12).translate(x, y + 0.2, z));
  }
  const cyl = (r0: number, r1: number, h: number, y: number, mat: THREE.Material, tint: number) =>
    b.add(mat, new THREE.CylinderGeometry(r0, r1, h, 32, 4).translate(0, y + h / 2, 0), { tint });
  cyl(2.4, 2.4, 1.6, FOCUS_Y - 0.6, m.metal, 0xffffff);
  cyl(1.6, 2.4, 0.9, FOCUS_Y + 1, m.plates, 0xffffff);
  cyl(1.9, 0.7, 1.6, FOCUS_Y - 2.2, m.metal, 0x8a8a90);
  cyl(0.06, 0.06, 4, FOCUS_Y + 1.9, m.metal, 0xffffff);
  cyl(1.9, 2, 0.35, HUB_Y, m.concrete, 0xffffff);
  cyl(1.7, 0.7, 2.6, HUB_Y + 0.35, m.metal, 0xf0e8e0);
  cyl(1.75, 1.75, 0.12, HUB_Y + 2.95, m.plates, 0xffffff);
  return b.build(daylight(flip));
}

/** Big stencilled number for the door side. */
export function numberSign(n: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(238,226,212,0.85)';
  g.font = 'bold 128px "Arial Narrow", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n).padStart(2, '0'), 128, 70);
  const geo = wallPatch(0, () => -2.6, () => 2.6, 5.9, 8.7, 0.05);
  const pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
  // seen from outside, +z is to the right
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getZ(i) + 2.6) / 5.2; uv[i * 2 + 1] = (pos.getY(i) - 5.9) / 2.8; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
}
