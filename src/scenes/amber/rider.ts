import * as THREE from 'three';
import type { Kit } from '../shared/kit';
import { U } from './look';

/** The traveller in the white cloak (tools/amber/creatures.py). Faces -z; the origin is between the feet, or on the saddle when riding. */
export type Pose = 'ride' | 'walk' | 'glide' | 'play';

export class Rider {
  readonly group = new THREE.Group();
  yaw = 0;
  onStep: (() => void) | null = null;
  private top = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group; s: number }[] = [];
  private arms: THREE.Group[] = [];
  private wing: THREE.Object3D;
  private cloak: THREE.Object3D;
  private pipe: THREE.Object3D;
  private phase = 0;
  private stride = 0;
  private spread = 0;

  constructor(kit: Kit) {
    // the cloak runs from the hem (uv.y 0) to the shoulders (1)
    this.cloak = kit.part('cloak');
    this.top.add(this.cloak, kit.part('top'));
    for (const s of [-1, 1]) {
      const arm = kit.part(s < 0 ? 'armL' : 'armR');
      arm.position.set(s * 0.2, 1.36, 0);
      this.arms.push(arm);
      this.top.add(arm);
      const hip = new THREE.Group(), knee = new THREE.Group();
      hip.position.set(s * 0.1, 0.86, 0);
      knee.position.y = -0.4;
      hip.add(kit.part('thigh'), knee);
      knee.add(kit.part('shin'));
      this.legs.push({ hip, knee, s });
      this.group.add(hip);
    }
    this.pipe = kit.part('flute');
    // the cloak as a wing: a taut sail between both hands
    this.wing = kit.part('sail');
    this.wing.position.y = 1.44;
    this.top.add(this.pipe, this.wing);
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
