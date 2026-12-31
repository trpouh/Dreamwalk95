import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft, ring } from '../shared/loft';
import { M, U, mesh } from './look';

/** The traveller in the white cloak. Faces -z; the origin is between the feet, or on the saddle when riding. */
export type Pose = 'ride' | 'walk' | 'glide' | 'play';

export class Rider {
  readonly group = new THREE.Group();
  yaw = 0;
  onStep: (() => void) | null = null;
  private top = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group; s: number }[] = [];
  private arms: THREE.Group[] = [];
  private wing: THREE.Mesh;
  private cloak: THREE.Mesh;
  private pipe: THREE.Mesh;
  private phase = 0;
  private stride = 0;
  private spread = 0;

  constructor() {
    // the cloak runs from the hem (uv.y 0) to the shoulders (1)
    const robe = [loft([ring(0, 0.40, 0.04, 0.40, 0.35), ring(0, 0.62, 0.03, 0.345, 0.30), ring(0, 0.88, 0.02, 0.29, 0.245), ring(0, 1.12, 0.01, 0.262, 0.205), ring(0, 1.32, 0, 0.245, 0.17), ring(0, 1.43, 0, 0.16, 0.125)], M.cloth, 30)];
    this.cloak = mesh(robe[0]);
    // head, dark hair, the hood lying on the back, a rolled pack across it
    const parts = [
      loft([ring(0, 1.42, 0, 0.062), ring(0, 1.55, -0.005, 0.058)], M.skin, 10),
      loft([ring(0, 1.53, -0.02, 0.07, 0.075), ring(0, 1.62, -0.012, 0.094, 0.105), ring(0, 1.73, 0, 0.088, 0.1)], M.skin, 14),
      loft([ring(0, 1.56, 0.055, 0.085, 0.05), ring(0, 1.66, 0.028, 0.108, 0.1), ring(0, 1.745, 0.012, 0.098, 0.112), ring(0, 1.785, 0.01, 0.06, 0.07)], M.mane, 14),
      loft([ring(0, 1.71, 0.09, 0.03), ring(0, 1.73, 0.15, 0.045), ring(0, 1.70, 0.2, 0.03)], M.mane, 8),
      loft([ring(-0.13, 1.45, 0.05, 0.05, 0.06), ring(0, 1.40, 0.15, 0.08, 0.09), ring(0.13, 1.45, 0.05, 0.05, 0.06)], M.trouser, 9),
      loft([ring(-0.09, 0.86, 0.27, 0.075), ring(0.0, 1.12, 0.265, 0.085), ring(0.09, 1.38, 0.25, 0.08)], M.leather, 12),
    ];
    for (let i = 0; i < 4; i++) parts.push(loft([ring(0.075 + (i % 2) * 0.05, 1.36, 0.23 + (i >> 1) * 0.045, 0.008), ring(0.12 + (i % 2) * 0.05, 1.56 + i * 0.015, 0.22 + (i >> 1) * 0.045, 0.006)], M.bark, 5));
    this.top.add(this.cloak, mesh(mergeGeometries(parts)!));
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.2, 1.36, 0);
      arm.add(mesh(mergeGeometries([loft([ring(0, 0, 0, 0.07), ring(0, -0.26, -0.02, 0.066), ring(0, -0.5, -0.05, 0.075)], M.wing, 10), loft([ring(0, -0.48, -0.05, 0.036), ring(0, -0.6, -0.065, 0.034)], M.skin, 8)])!));
      this.arms.push(arm);
      this.top.add(arm);
      const hip = new THREE.Group(), knee = new THREE.Group();
      hip.position.set(s * 0.1, 0.86, 0);
      knee.position.y = -0.4;
      hip.add(mesh(loft([ring(0, 0.03, 0, 0.09), ring(0, -0.4, 0, 0.062)], M.trouser, 10)), knee);
      knee.add(mesh(mergeGeometries([loft([ring(0, 0, 0, 0.06), ring(0, -0.36, 0.01, 0.058)], M.leather, 10), loft([ring(0, -0.4, 0.05, 0.05, 0.05), ring(0, -0.415, -0.14, 0.045, 0.04)], M.leather, 8)])!));
      this.legs.push({ hip, knee, s });
      this.group.add(hip);
    }
    this.pipe = mesh(loft([ring(0, 1.56, -0.1, 0.014), ring(0, 1.36, -0.42, 0.012)], M.bark, 7));
    this.top.add(this.pipe);
    // the cloak as a wing: a taut sail between both hands
    const g = new THREE.PlaneGeometry(1, 1, 24, 8), p = g.getAttribute('position') as THREE.BufferAttribute, uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i) * 2 - 1, v = uv.getY(i), a = Math.abs(u);
      const lobes = 0.12 * Math.abs(Math.sin(u * Math.PI * 1.5));
      p.setXYZ(i, u * 1.75, 0.42 * (1 - a ** 1.8) + (1 - v) * 0.1, 0.1 + a * 0.35 + (1 - v) * (1.25 * (1 - a ** 2.2) + 0.12 - lobes));
    }
    const f = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) f[i * 4 + 2] = M.wing;
    g.setAttribute('aFace', new THREE.BufferAttribute(f, 4));
    g.computeVertexNormals();
    this.wing = mesh(g);
    this.wing.position.y = 1.44;
    this.top.add(this.wing);
    this.group.add(this.top);
  }

  update(dt: number, time: number, pose: Pose, speed: number, ground: boolean, beat = 0): void {
    const k = 1 - Math.exp(-9 * dt), ease = (o: THREE.Object3D, x: number, y: number, z: number) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k; };
    this.spread += ((pose === 'glide' ? 1 : 0) - this.spread) * k;
    this.wing.visible = this.spread > 0.03;
    this.wing.scale.set(Math.max(0.05, this.spread), 1, Math.max(0.05, this.spread));
    this.cloak.scale.set(1 - this.spread * 0.25, 1, 1 - this.spread * 0.2);
    this.pipe.visible = pose === 'play';
    U.uSweep.value += (Math.min(1, pose === 'glide' ? 0.5 : speed / (pose === 'ride' ? 15 : 9)) - U.uSweep.value) * (1 - Math.exp(-4 * dt));
    this.stride += ((pose === 'walk' && ground ? Math.min(1, speed / 3) : 0) - this.stride) * k;
    const was = Math.floor(this.phase / Math.PI);
    if (ground) this.phase += dt * speed * (speed > 5 ? 1.75 : 2.3);
    if (pose === 'walk' && ground && speed > 0.4 && Math.floor(this.phase / Math.PI) !== was) this.onStep?.();
    const s = Math.sin(this.phase);
    for (const l of this.legs) {
      const q = l.s * s;
      if (pose === 'ride') { ease(l.hip, 0.95, 0, l.s * 0.62); ease(l.knee, -1.05, 0, -l.s * 0.45); }
      else if (pose === 'glide') { ease(l.hip, -0.35 + l.s * 0.12, 0, 0); ease(l.knee, -0.5, 0, 0); }
      else if (!ground) { ease(l.hip, 0.5 * l.s, 0, 0); ease(l.knee, -0.7, 0, 0); }
      else { l.hip.rotation.set(q * 0.75 * this.stride, 0, 0); l.knee.rotation.set(-Math.max(0, l.s * Math.cos(this.phase)) * 1.1 * this.stride, 0, 0); }
    }
    this.arms.forEach((a, i) => {
      const side = i ? 1 : -1;
      if (pose === 'ride') ease(a, 0.75 + Math.sin(beat) * 0.1, 0, -side * 0.16);
      else if (pose === 'glide') ease(a, 0.25, 0, side * 2.3);
      else if (pose === 'play') ease(a, 1.55, 0, -side * 0.38);
      else ease(a, -side * s * 0.6 * this.stride, 0, side * 0.12);
    });
    ease(this.top, pose === 'glide' ? -0.42 : pose === 'ride' ? -0.10 - Math.min(0.24, speed * 0.016) : -0.05 * this.stride - (speed > 5 ? 0.12 : 0), pose === 'walk' ? Math.sin(time * 0.3) * 0.05 : 0, 0);
    this.top.position.y = Math.abs(Math.cos(this.phase)) * 0.035 * this.stride;
  }
}
