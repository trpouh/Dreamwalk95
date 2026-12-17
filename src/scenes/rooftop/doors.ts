import * as THREE from 'three';
import type { BoxWorld, Solid } from '../../core/boxWorld';
import { bake, type Shade } from '../shared/build';
import { DOOR_H, DOOR_W } from './layout';

interface Door {
  pivot: THREE.Group;
  solid: Solid;
  /** Centre of the closed leaf. */
  x: number; y: number; z: number;
  alongX: boolean;
  open: boolean;
  angle: number;
  target: number;
}

/** Hinged doors: they swing away from whoever opens them. */
export class Doors {
  readonly group = new THREE.Group();
  readonly list: Door[] = [];

  constructor(private world: BoxWorld, private leaf: THREE.Material, private trim: THREE.Material, private shade: Shade) {}

  /** `alongX`: the wall this door sits in runs along x (otherwise along z). */
  add(x: number, y: number, z: number, alongX: boolean, tint: THREE.ColorRepresentation): void {
    const w = DOOR_W - 0.04, h = DOOR_H - 0.04;
    const pivot = new THREE.Group();
    const hinge = new THREE.Vector3(alongX ? x - w / 2 : x, y, alongX ? z : z - w / 2);
    pivot.position.copy(hinge);
    // built in world space, closed, so it can be lit like the walls around it
    const part = (m: THREE.Material, g: THREE.BufferGeometry, color: THREE.ColorRepresentation) => {
      if (!alongX) g.rotateY(-Math.PI / 2);
      g.translate(x, y, z);
      bake(g, this.shade, new THREE.Color(color));
      g.translate(-hinge.x, -hinge.y, -hinge.z);
      pivot.add(new THREE.Mesh(g, m));
    };
    part(this.leaf, new THREE.BoxGeometry(w, h, 0.07, 2, 4, 1).translate(0, h / 2 + 0.01, 0), tint);
    for (const s of [-1, 1]) part(this.trim, new THREE.BoxGeometry(0.07, 0.07, 0.1).translate(w / 2 - 0.12, 1.02, s * 0.07), 0xc8b878);
    const t = 0.08, hw = DOOR_W / 2;
    const solid = alongX ? this.world.add(x - hw, y, z - t, x + hw, y + DOOR_H, z + t) : this.world.add(x - t, y, z - hw, x + t, y + DOOR_H, z + hw);
    this.group.add(pivot);
    this.list.push({ pivot, solid, x, y, z, alongX, open: false, angle: 0, target: 0 });
  }

  /** The door in reach that the player is looking at. */
  facing(pos: THREE.Vector3, yaw: number): Door | null {
    let best: Door | null = null, bestD = 2.3;
    for (const d of this.list) {
      if (Math.abs(d.y - pos.y) > 1) continue;
      const dx = d.x - pos.x, dz = d.z - pos.z, dist = Math.hypot(dx, dz);
      if (dist >= bestD) continue;
      if (dist > 0.5 && (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / dist < 0.45) continue;
      best = d;
      bestD = dist;
    }
    return best;
  }

  /** Opens or closes `d`. Returns false if the player stands in the doorway. */
  toggle(d: Door, pos: THREE.Vector3): boolean {
    const across = d.alongX ? pos.z - d.z : pos.x - d.x;
    const along = d.alongX ? pos.x - d.x : pos.z - d.z;
    if (d.open && Math.abs(across) < 0.5 && Math.abs(along) < DOOR_W) return false;
    d.open = !d.open;
    const side = (across > 0 ? 1 : -1) * (d.alongX ? 1 : -1);
    d.target = d.open ? side * 1.75 : 0;
    d.solid.off = d.open;
    return true;
  }

  reset(): void {
    for (const d of this.list) {
      d.open = false;
      d.target = d.angle = 0;
      d.solid.off = false;
      d.pivot.rotation.y = 0;
    }
  }

  update(dt: number): void {
    for (const d of this.list) {
      if (d.angle === d.target) continue;
      d.angle += (d.target - d.angle) * (1 - Math.exp(-5 * dt));
      if (Math.abs(d.angle - d.target) < 0.002) d.angle = d.target;
      d.pivot.rotation.y = d.angle;
    }
  }
}
