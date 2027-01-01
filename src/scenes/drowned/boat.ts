import * as THREE from 'three';
import type { Kit } from '../shared/kit';

/** The boat and its ferryman (tools/drowned/boat.py). It points along +x; origin at the waterline amidships. */
const SOLE = 0.12;
/** Where he stands. */
const AT = -1.25;
const TALL = 1.2;
/** Shoulder to elbow, elbow to the middle of the fist. */
const UPPER = 0.30 * TALL, FORE = 0.36 * TALL;

const Y = new THREE.Vector3(0, 1, 0), BASIS = new THREE.Matrix4(), side = new THREE.Vector3(), up = new THREE.Vector3(), turn = new THREE.Vector3();
/** Lays a limb from `a` towards `b`; its z axis turns as near to `z` as it can. */
function lay(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, z: THREE.Vector3): void {
  up.subVectors(b, a).normalize();
  side.crossVectors(up, z).normalize();
  turn.crossVectors(side, up);
  o.position.copy(a);
  o.quaternion.setFromRotationMatrix(BASIS.makeBasis(side, up, turn));
}

export class Boat {
  readonly group = new THREE.Group();
  /** The missing glass, once it is aboard. */
  readonly cargo: THREE.Object3D;
  private man = new THREE.Group();
  private upper: THREE.Object3D;
  private pole: THREE.Object3D;
  private arms: { upper: THREE.Object3D; fore: THREE.Object3D }[];
  private grip = [new THREE.Vector3(), new THREE.Vector3()];
  private elbow = new THREE.Vector3();
  private shoulder = new THREE.Vector3();
  private foot = new THREE.Vector3();
  private way = new THREE.Vector3();
  private down = new THREE.Vector3();
  private reach = 0;

  constructor(kit: Kit) {
    this.cargo = kit.part('glass');
    this.cargo.position.set(-0.2, 0.64, 0);
    this.cargo.rotation.x = -0.15;
    this.upper = kit.part('up');
    this.upper.position.y = 0.95;
    this.man.add(kit.part('low'), this.upper);
    this.man.position.set(AT, SOLE, 0);
    this.man.scale.setScalar(TALL);
    this.arms = [0, 1].map(() => ({ upper: kit.part('upper'), fore: kit.part('fore') }));
    for (const a of this.arms) for (const o of [a.upper, a.fore]) { o.scale.setScalar(TALL); this.group.add(o); }
    this.pole = kit.part('pole');
    this.group.add(kit.part('boat'), this.cargo, this.man, this.pole);
  }

  /** `q` 0..1: one stroke (plant, push, swing forward). `work` 0..1: how hard he is at it. */
  update(dt: number, q: number, work: number, t: number): void {
    this.reach += (work - this.reach) * (1 - Math.exp(-4 * dt));
    const w = this.reach, push = q < 0.62 ? q / 0.62 : 0, back = q < 0.62 ? 0 : (q - 0.62) / 0.38, e = back * back * (3 - 2 * back);
    // the foot of the pole stays where it was planted while the boat goes on
    const fx = q < 0.62 ? 1.5 - 4.0 * push : -2.5 + 4.0 * e, fy = q < 0.62 ? -1.5 : -1.5 + 1.25 * Math.sin(back * Math.PI);
    this.foot.set(AT + 0.35 + 0.42 * (1 - w) + fx * w, fy * (0.55 + 0.45 * w), 0.78);
    const lean = w * (q < 0.62 ? 0.05 + 0.30 * Math.sin(push * Math.PI * 0.8) : 0.20 * (1 - e)) + 0.02 * Math.sin(t * 0.8);
    this.upper.rotation.z = -lean;
    const sx = AT + Math.sin(lean) * 0.42 * TALL, sy = SOLE + (0.95 + Math.cos(lean) * 0.415) * TALL;
    this.grip[0].set(sx + 0.36, sy - 0.30 - 0.22 * w * Math.sin(push * Math.PI), 0.30);
    this.way.subVectors(this.grip[0], this.foot).normalize();
    this.grip[1].copy(this.grip[0]).addScaledVector(this.way, 0.62);
    this.pole.position.copy(this.foot);
    this.pole.quaternion.setFromUnitVectors(Y, this.way);
    this.arms.forEach((arm, i) => {
      // two bones of fixed length; the elbow hangs down and a little outwards
      const grip = this.grip[i], from = this.shoulder.set(sx, sy, i ? -0.19 : 0.19), d = Math.min(from.distanceTo(grip), (UPPER + FORE) * 0.995);
      const a = (d * d + UPPER * UPPER - FORE * FORE) / (2 * d), h = Math.sqrt(Math.max(0, UPPER * UPPER - a * a));
      up.subVectors(grip, from).normalize();
      this.down.set(-0.2, -1, i ? -0.5 : 0.5).addScaledVector(up, -this.down.dot(up)).normalize();
      this.elbow.copy(from).addScaledVector(up, a).addScaledVector(this.down, h);
      lay(arm.upper, from, this.elbow, this.way);
      lay(arm.fore, this.elbow, grip, this.way);
    });
  }
}
