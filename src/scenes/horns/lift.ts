import * as THREE from 'three';
import type { Solid } from '../../core/boxWorld';
import plan from './plan.json';
import type { StationWorld } from './world';

/** The lift between the roof and the throat of the big horn, with real doors and a moving floor. */

const { low, high, z0, z1 } = plan.lift;
const Z = (z0 + z1) / 2, DOOR_Z = -15.68, SPEED = 2.6;
const ease = (t: number) => t * t * (3 - 2 * t);

export class Lift {
  y = low;
  /** Door opening, 0..1. */
  doors = 0;
  moving = false;
  onDoors: () => void = () => {};
  private open = false;
  private goal = low;
  private cabin: Solid[];
  private gates: [Solid, Solid];
  private meshes: { cab?: THREE.Object3D; own: THREE.Object3D[]; low: THREE.Object3D[]; high: THREE.Object3D[] } = { own: [], low: [], high: [] };

  constructor(world: StationWorld) {
    const b = world.boxes;
    // floor, two sides, back, front
    this.cabin = [b.add(-1.3, 0, -18.4, 1.3, 0, -15.5), b.add(-1.6, 0, -18.4, -1.2, 0, -15.6), b.add(1.2, 0, -18.4, 1.6, 0, -15.6), b.add(-1.6, 0, -18.6, 1.6, 0, z0), b.add(-1.2, 0, -15.9, 1.2, 0, -15.6)];
    this.gates = [b.add(-1.2, low, -15.75, 1.2, low + 2.4, -15.6), b.add(-1.2, high, -15.75, 1.2, high + 2.4, -15.6)];
    this.place();
  }

  /** Hands over the modelled parts: the cabin, and one door leaf to copy. */
  attach(parent: THREE.Object3D, cab: THREE.Object3D, leaf: THREE.Object3D): void {
    const pair = (y: number, z: number) => [1, -1].map((s) => {
      const l = leaf.clone();
      l.position.set(0, y, z);
      l.rotation.y = s < 0 ? Math.PI : 0;
      parent.add(l);
      return l;
    });
    cab.position.set(0, low, Z);
    parent.add(cab);
    this.meshes = { cab, own: pair(low, DOOR_Z - 0.1), low: pair(low, DOOR_Z), high: pair(high, DOOR_Z) };
    this.place();
  }

  reset(): void {
    this.y = this.goal = low;
    this.doors = 0;
    this.open = this.moving = false;
    this.place();
  }

  inside(p: THREE.Vector3): boolean {
    return Math.abs(p.x) < 1.25 && p.z > z0 - 0.3 && p.z < z1 - 0.05 && Math.abs(p.y - this.y) < 1;
  }
  /** Standing at a landing door: its height, or null. */
  landing(p: THREE.Vector3): number | null {
    if (Math.abs(p.x) > 1.3 || p.z < z1 || p.z > -12.6) return null;
    return Math.abs(p.y - low) < 0.5 ? low : Math.abs(p.y - high) < 0.5 ? high : null;
  }

  /** Sends the cabin to the other end, or to `level`. */
  call(level = this.y > (low + high) / 2 ? low : high): void {
    if (this.moving) return;
    if (level === this.y) this.open = !this.open;
    else { this.goal = level; this.open = false; }
    this.onDoors();
  }

  update(dt: number): void {
    const was = this.doors;
    this.doors = THREE.MathUtils.clamp(this.doors + (this.open ? dt : -dt) / 1.3, 0, 1);
    if (this.goal !== this.y && was === 0 && !this.open) {
      this.moving = true;
      const left = Math.abs(this.goal - this.y), gone = high - low - left;
      const v = Math.min(SPEED, 0.25 + Math.min(left, gone) * 1.6) * dt;
      this.y = left <= v ? this.goal : this.y + Math.sign(this.goal - this.y) * v;
      if (this.y === this.goal) {
        this.moving = false;
        this.open = true;
        this.onDoors();
      }
    }
    this.place();
  }

  private place(): void {
    const { y } = this, passable = this.doors > 0.55;
    this.cabin.forEach((s, i) => { s.y0 = i ? y : y - 0.3; s.y1 = i ? y + 2.5 : y; });
    this.cabin[4].off = passable;
    this.gates[0].off = passable && y === low;
    this.gates[1].off = passable && y === high;
    const m = this.meshes;
    if (m.cab) m.cab.position.y = y;
    const slide = ease(this.doors) * 0.97;
    m.own.forEach((l, i) => l.position.set(i ? -slide : slide, y, DOOR_Z - 0.1));
    m.low.forEach((l, i) => { l.position.x = (i ? -1 : 1) * (y === low ? slide : 0); });
    m.high.forEach((l, i) => { l.position.x = (i ? -1 : 1) * (y === high ? slide : 0); });
  }
}
