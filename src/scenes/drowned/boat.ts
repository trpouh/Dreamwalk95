import * as THREE from 'three';
import { drape, loft, ring } from '../shared/loft';
import { Ink } from '../helium/ink';
import { C, K, mesh } from './look';

/** The boat and its ferryman. It points along +x; origin at the waterline amidships. */
const L = 4.7;
const tip = (u: number) => Math.abs(u) ** 3.4;
const SOLE = 0.12;
/** Where he stands. */
const AT = -1.35;

function hull(inside: boolean): THREE.BufferGeometry {
  const U = 56, V = 14, pos: number[] = [], uv: number[] = [], face: number[] = [], idx: number[] = [], t = inside ? 0.05 : 0;
  for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
    const u = (i / U) * 2 - 1, a = (j / V) * Math.PI, rise = tip(u) * (u > 0 ? 1.35 : 1.15), w = Math.max(0.02, 0.66 * (1 - Math.abs(u) ** 2.3) - t), top = 0.40 + rise, keel = -0.24 + rise * 0.86 + t * 1.6;
    pos.push(u * L * (1 - t * 0.2), top - (top - keel) * Math.sin(a) ** 0.75, Math.cos(a) * w); uv.push(i / U, j / V); face.push(1, 1, K.hull, +inside);
    if (i < U && j < V) { const k = i * (V + 1) + j; idx.push(k, k + 1, k + V + 1, k + 1, k + V + 2, k + V + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 4)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** A limb of length 1 along y, stretched between two joints. */
const limb = (r0: number, r1: number, kind: number, seed: number) => mesh(loft([ring(0, 0, 0, r0), ring(0, 0.5, 0, (r0 + r1) / 2), ring(0, 1, 0, r1)], kind, 10, seed));
const d = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const span = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => { d.subVectors(b, a); const l = d.length(); m.position.copy(a); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(Y, d.divideScalar(l)); };

export class Boat {
  readonly group = new THREE.Group();
  /** The missing glass, once it is aboard. */
  readonly cargo: THREE.Mesh;
  private man = new THREE.Group();
  private upper = new THREE.Group();
  private pole: THREE.Mesh;
  private arms: THREE.Mesh[] = [];
  private grip = [new THREE.Vector3(), new THREE.Vector3()];
  private elbow = new THREE.Vector3();
  private shoulder = new THREE.Vector3();
  private foot = new THREE.Vector3();
  private way = new THREE.Vector3();
  private reach = 0;

  constructor() {
    const goods = new Ink();
    goods.box(0.5, SOLE, -0.34, 1.05, 0.52, 0.30, K.paint, C.crate); goods.box(1.15, SOLE, -0.28, 1.6, 0.44, 0.26, K.paint, C.crate);
    for (const x of [-2.9, 2.5]) goods.box(x - 0.14, 0.40, -0.5, x + 0.14, 0.45, 0.5, K.paint, C.red);
    // the tall prow with a bird's skull on it
    const neck = loft([ring(4.55, 1.45, 0, 0.13, 0.12), ring(4.74, 1.85, 0, 0.10, 0.09), ring(4.80, 2.25, 0, 0.075, 0.07), ring(4.86, 2.55, 0, 0.06, 0.06)], K.hull, 10, 0);
    const skull = loft([ring(5.10, 2.62, 0, 0.05, 0.06), ring(4.98, 2.68, 0, 0.14, 0.15), ring(4.82, 2.72, 0, 0.17, 0.18), ring(4.66, 2.68, 0, 0.11, 0.11), ring(4.46, 2.61, 0, 0.05, 0.05), ring(4.18, 2.54, 0, 0.015, 0.018)], K.bone, 12);
    this.group.add(mesh(hull(false)), mesh(hull(true)), mesh(goods.geometry()), mesh(neck), mesh(skull));
    this.cargo = mesh(loft([ring(2.05, 0.62, -0.05, 0.5, 0.5), ring(2.05, 0.62, 0.05, 0.5, 0.5)], K.lens, 24, 4));
    this.group.add(this.cargo);

    // legs, a yellow sarong, a striped shirt, a cloth round the head
    for (const s of [-1, 1]) this.man.add(mesh(loft([ring(s * 0.06 + 0.02, 0.0, s * 0.11, 0.055, 0.05), ring(s * 0.05, 0.25, s * 0.11, 0.06, 0.06), ring(s * 0.03, 0.6, s * 0.09, 0.085, 0.085)], K.paint, 10, C.skin)));
    const sarong = drape([ring(0, 0.34, 0, 0.21, 0.24), ring(0, 0.6, 0, 0.19, 0.20), ring(0, 0.92, 0, 0.155, 0.165), ring(0, 0.98, 0, 0.15, 0.16)], 0.35, 6, 4, K.paint), a = sarong.getAttribute('aFace') as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) a.setW(i, C.sarong);
    this.man.add(mesh(sarong));
    this.upper.position.y = 0.95;
    this.upper.add(mesh(loft([ring(0, 0, 0, 0.145, 0.16), ring(0, 0.2, 0, 0.14, 0.17), ring(0, 0.42, 0, 0.135, 0.20), ring(0, 0.52, 0, 0.08, 0.11)], K.paint, 16, C.shirt)),
      mesh(loft([ring(0.02, 0.5, 0, 0.055), ring(0.03, 0.6, 0, 0.06), ring(0.05, 0.68, 0, 0.095, 0.085), ring(0.045, 0.78, 0, 0.095, 0.085)], K.paint, 14, C.skin)),
      mesh(loft([ring(0.035, 0.735, 0, 0.115, 0.105), ring(0.03, 0.80, 0, 0.125, 0.115), ring(0.02, 0.87, 0, 0.09, 0.085), ring(-0.02, 0.90, 0, 0.03)], K.paint, 14, C.scarf)));
    this.man.add(this.upper);
    this.man.position.set(AT, SOLE, 0);
    this.group.add(this.man);
    for (let i = 0; i < 2; i++) { const m = [limb(0.055, 0.045, K.paint, C.shirt), limb(0.042, 0.032, K.paint, C.skin)]; this.arms.push(...m); this.group.add(...m); }
    this.pole = mesh(loft([ring(0, 0, 0, 0.032), ring(0, 2.6, 0, 0.036), ring(0, 5.2, 0, 0.028)], K.paint, 8, C.pole));
    this.group.add(this.pole);
  }

  /** `q` 0..1: one stroke (plant, push, swing forward). `work` 0..1: how hard he is at it. */
  update(dt: number, q: number, work: number, t: number): void {
    this.reach += (work - this.reach) * (1 - Math.exp(-4 * dt));
    const w = this.reach, push = q < 0.62 ? q / 0.62 : 0, back = q < 0.62 ? 0 : (q - 0.62) / 0.38, e = back * back * (3 - 2 * back);
    // the foot of the pole stays where it was planted while the boat goes on
    const fx = q < 0.62 ? 1.5 - 4.0 * push : -2.5 + 4.0 * e, fy = q < 0.62 ? -1.5 : -1.5 + 1.25 * Math.sin(back * Math.PI);
    this.foot.set(AT + 0.35 + fx * w, fy * (0.55 + 0.45 * w), 0.78);
    const lean = w * (q < 0.62 ? 0.05 + 0.30 * Math.sin(push * Math.PI * 0.8) : 0.20 * (1 - e)) + 0.02 * Math.sin(t * 0.8);
    this.upper.rotation.z = -lean;
    const sx = AT + Math.sin(lean) * 0.45, sy = SOLE + 0.95 + Math.cos(lean) * 0.42;
    this.grip[0].set(sx + 0.34, sy - 0.12 - 0.22 * w * Math.sin(push * Math.PI), 0.30);
    this.way.subVectors(this.grip[0], this.foot).normalize();
    this.grip[1].copy(this.grip[0]).addScaledVector(this.way, 0.46);
    this.pole.position.copy(this.foot);
    this.pole.quaternion.setFromUnitVectors(Y, this.way);
    for (let i = 0; i < 2; i++) {
      this.shoulder.set(sx, sy, i ? -0.18 : 0.18);
      this.elbow.addVectors(this.shoulder, this.grip[i]).multiplyScalar(0.5); this.elbow.y -= 0.14; this.elbow.z += i ? -0.05 : 0.10;
      span(this.arms[i * 2], this.shoulder, this.elbow); span(this.arms[i * 2 + 1], this.elbow, this.grip[i]);
    }
  }
}
