import * as THREE from 'three';
import type { Kit } from '../shared/kit';

/** Two people and a dog (tools/waiting/walkers.py), moved joint by joint. All face -z, the origin is between the feet. */

const ease = (o: THREE.Object3D, x: number, y: number, z: number, k: number) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k; };
const towards = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

export class Walker {
  readonly group = new THREE.Group();
  yaw = 0;
  /** 0..1: a hand goes up. */
  wave = 0;
  /** Leans back to look at something high. */
  up = 0;
  onStep: (() => void) | null = null;
  private top = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group; s: number }[] = [];
  private arms: { shoulder: THREE.Group; elbow: THREE.Group; s: number }[] = [];
  private stick: THREE.Group;
  private phase = 0;
  private stride = 0;

  constructor(kit: Kit, private who: 'you' | 'other') {
    const part = (n: string) => kit.part(`${who}-${n}`);
    this.top.add(part('top'));
    for (const s of [-1, 1]) {
      const hip = new THREE.Group(), knee = new THREE.Group(), shoulder = new THREE.Group(), elbow = new THREE.Group(), side = s < 0 ? 'L' : 'R';
      hip.position.set(s * 0.1, 0.9, 0); knee.position.y = -0.43; hip.add(part('thigh'), knee); knee.add(part('shin')); this.legs.push({ hip, knee, s }); this.group.add(hip);
      shoulder.position.set(s * 0.215, 1.42, 0); elbow.position.y = -0.29; shoulder.add(part(`arm${side}`), elbow); elbow.add(part(`fore${side}`)); this.arms.push({ shoulder, elbow, s }); this.top.add(shoulder);
      shoulder.rotation.order = elbow.rotation.order = 'ZXY';
    }
    this.stick = part('stick');
    this.group.add(this.top, this.stick); this.group.scale.set(1.1, 1, 1.1);
  }

  update(dt: number, time: number, speed: number, ground: boolean, slope = 0): void {
    const k = 1 - Math.exp(-9 * dt), fast = Math.min(1, Math.max(0, (speed - 3.5) / 3));
    this.stride += ((ground ? Math.min(1, speed / 2.6) : 0) - this.stride) * k;
    const was = Math.floor(this.phase / Math.PI);
    if (ground) this.phase += dt * speed * (2.25 - fast * 0.55);
    if (ground && speed > 0.4 && Math.floor(this.phase / Math.PI) !== was) this.onStep?.();
    const s = Math.sin(this.phase), c = Math.cos(this.phase), q = this.stride;
    for (const l of this.legs) { l.hip.rotation.x = l.s * s * (0.52 + fast * 0.25) * q + slope * 0.35 * Math.max(0, l.s * s) * q; l.knee.rotation.x = -Math.max(0, l.s * c) * (0.85 + fast * 0.5) * q - 0.05; }
    const breath = Math.sin(time * 1.5) * 0.012;
    for (const a of this.arms) {
      const right = a.s > 0;
      if (right && this.wave > 0.02) { ease(a.shoulder, 0.35, 0, 1.75 * this.wave, k * 0.5); ease(a.elbow, 0.25, 0, (0.95 + 0.16 * Math.sin(time * 2.1)) * this.wave, k); continue; }
      // the right hand keeps the stick, the left one swings
      const swing = -a.s * s * q * (right ? 0.34 : 0.5);
      ease(a.shoulder, right ? 0.42 + swing : swing + breath, 0, a.s * (right ? 0.20 : 0.11), k); ease(a.elbow, right ? (this.who === 'other' ? 0.95 : 0.50) : 0.16 + 0.35 * fast * q + Math.max(0, swing) * 0.5, 0, 0, k);
    }
    // the stick goes from the hand to the ground a little ahead
    const arm = this.arms[1], up = arm.shoulder.rotation.x, low = up + arm.elbow.rotation.x, reach = this.who === 'other' ? 0.3 : 0;
    this.stick.visible = this.wave < 0.5;
    this.stick.position.set(0.215 + Math.sin(0.2) * 0.58, 1.42 - Math.cos(up) * 0.29 - Math.cos(low) * 0.31 + Math.abs(c) * 0.02 * q + reach * 0.1, -Math.sin(up) * 0.29 - Math.sin(low) * 0.31 - 0.045);
    this.stick.rotation.set(-0.10 - s * 0.36 * q, 0, 0.05);
    this.top.rotation.x += (-0.045 + 0.20 * this.up - 0.05 * q - fast * 0.12 * q - slope * 0.16 * q - this.top.rotation.x) * k; this.top.rotation.y = s * 0.05 * q; this.top.position.y = Math.abs(c) * 0.03 * q - 0.015 + breath * 0.3;
  }
  face(x: number, z: number, k: number): void { this.yaw = towards(this.yaw, Math.atan2(-x, -z), k); this.group.rotation.y = this.yaw; }
}

export class Dog {
  readonly group = new THREE.Group();
  yaw = 0;
  private head = new THREE.Group();
  private tail: THREE.Group;
  private legs: THREE.Group[] = [];
  private phase = 0;
  private stride = 0;
  constructor(kit: Kit) {
    const body = kit.part('dog-body'); this.tail = kit.part('dog-tail');
    this.head.add(kit.part('dog-head')); this.head.position.set(0, 0.74, -0.45); this.tail.position.set(0, 0.55, 0.36);
    this.group.add(body, this.head, this.tail);
    for (const z of [-0.25, 0.27]) for (const s of [-1, 1]) { const l = kit.part(z < 0 ? 'dog-front' : 'dog-back'); l.position.set(s * 0.06, 0.45, z); this.legs.push(l); this.group.add(l); }
  }
  update(dt: number, t: number, speed: number): void {
    const k = 1 - Math.exp(-8 * dt); this.stride += (Math.min(1, speed / 2) - this.stride) * k; this.phase += dt * Math.max(speed, 0) * 3.4;
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.phase + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 * this.stride; });
    // left waiting, it looks back
    const back = (1 - this.stride) * (Math.sin(t * 0.43) > 0.1 ? 1 : 0);
    this.head.rotation.y += (back * 1.25 - this.head.rotation.y) * k * 0.3; this.head.rotation.x = -0.12 - 0.05 * Math.sin(this.phase * 2) * this.stride;
    this.tail.rotation.y = Math.sin(t * (5 + back * 4)) * (0.22 + 0.25 * back);
  }
  face(x: number, z: number, k: number): void { this.yaw = towards(this.yaw, Math.atan2(-x, -z), k); this.group.rotation.y = this.yaw; }
}
