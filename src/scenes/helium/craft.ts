import * as THREE from 'three';
import { input } from '../../core/input';
import { settings } from '../../core/settings';
import { clamp } from '../../core/noise';
import { Ink, K } from './ink';
import { REALM } from './layout';
import { CityWorld } from './world';

/** Everything that flies: the shapes of a car and a saucer, and the two of them you can take. Noses point along -z. */

export function carGeometry(seed = 0): THREE.BufferGeometry {
  const k = new Ink();
  k.hull([[2.5, -0.35, 0.35, 0.85, 0.75], [1.9, -0.5, 0.5, 1.1, 0.95], [-0.6, -0.55, 0.42, 1.15, 0.98], [-2.7, -0.4, -0.05, 0.85, 0.75]], K.paint, seed);
  k.hull([[1.55, 0.44, 0.62, 0.85, 0.6], [0.7, 0.42, 1.0, 0.85, 0.55], [-0.3, 0.4, 0.98, 0.85, 0.55], [-1.35, 0.2, 0.32, 0.8, 0.68]], K.glass, 0);
  for (const s of [-1, 1]) {
    // pods along the sides, with the drive at the back and lamps in front
    k.box(s * 1.32 - 0.3, -0.5, -1.7, s * 1.32 + 0.3, 0.02, 2.3, K.armour, 0.3, { iz: 0.35, ix: 0.06, under: true });
    k.quad([s * 1.32 - 0.22, -0.42, 2.32], [s * 1.32 + 0.22, -0.42, 2.32], [s * 1.32 + 0.2, -0.12, 2.24], [s * 1.32 - 0.2, -0.12, 2.24], K.glow, 0.6);
    k.quad([s * 0.55 + 0.2, -0.32, -2.74], [s * 0.55 - 0.2, -0.32, -2.74], [s * 0.55 - 0.18, -0.14, -2.74], [s * 0.55 + 0.18, -0.14, -2.74], K.glow, 0.8);
    k.quad([s * 1.32 - 0.12, -0.53, -1.2], [s * 1.32 + 0.12, -0.53, -1.2], [s * 1.32 + 0.12, -0.53, 1.8], [s * 1.32 - 0.12, -0.53, 1.8], K.glow, 0.1);
    k.hull([[2.7, 0.35, 0.98, 0.05, 0.03], [1.9, 0.35, 0.5, 0.05, 0.03]].map((v) => v as [number, number, number, number, number]), K.paint, seed);
  }
  k.box(-1.0, 0.92, 2.25, 1.0, 1.02, 2.75, K.paint, seed, { under: true });
  return k.geometry();
}

export function saucerGeometry(seed = 0): THREE.BufferGeometry {
  const k = new Ink();
  k.turn(0, 0, 0, [[0, -0.95, K.glow], [0.9, -0.95, K.armour], [1.5, -0.75, K.armour], [3.6, -0.18, K.glow], [3.75, -0.02, K.paint], [3.6, 0.14, K.paint], [1.9, 0.62, K.paint], [1.55, 0.72, K.glass], [1.35, 1.15, K.glass], [0.8, 1.55, K.glass], [0, 1.7, 0]], seed, 36);
  // the first ring is the glowing drive underneath; three pads to stand on
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Math.PI / 3, x = Math.sin(a) * 2, z = Math.cos(a) * 2; k.box(x - 0.22, -1.2, z - 0.22, x + 0.22, -0.6, z + 0.22, K.armour, 0.2, { under: true }); }
  return k.geometry();
}

export interface CraftSpec {
  name: string; radius: number; reach: number;
  top: number; fast: number; accel: number; strafe: number;
  /** Share of the tank used per second at full thrust. */
  thirst: number;
  chase: number;
}
export const CAR: CraftSpec = { name: 'CAR', radius: 1.6, reach: 3, top: 46, fast: 105, accel: 1.5, strafe: 0.35, thirst: 0.0052, chase: 9.5 };
export const SAUCER: CraftSpec = { name: 'SAUCER', radius: 1.9, reach: 4.1, top: 30, fast: 58, accel: 2.4, strafe: 1, thirst: 0.0028, chase: 13.5 };

export class Craft {
  readonly group = new THREE.Group();
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  /** 0..1 of a tank. */
  fuel = 0.4;
  flying = false;
  /** 0..1, how hard the drive works. */
  thrust = 0;
  boosting = false;
  /** Set for one frame when it hits something. */
  bump = 0;
  /** Height above whatever is below. */
  clearance = 0;
  private body = new THREE.Group();
  private pitch = 0;
  private look = 0;
  private roll = 0;
  private nose = 0;
  private dist = 5;
  private solid = CityWorld.round(0, 0, 1, 0, 0);
  /** Coming down by itself after being called. */
  private landing: number | null = null;
  private want = new THREE.Vector3();
  private p2 = new THREE.Vector2();

  constructor(readonly spec: CraftSpec, geometry: THREE.BufferGeometry, material: THREE.Material, private world: CityWorld) {
    const m = new THREE.Mesh(geometry, material);
    m.frustumCulled = false;
    this.body.add(m);
    this.group.add(this.body);
    world.loose.push(this.solid);
  }

  get speed(): number { return this.vel.length(); }
  get empty(): boolean { return this.fuel <= 0; }

  place(x: number, y: number, z: number, yaw: number): void {
    this.pos.set(x, y + this.spec.radius, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.flying = false;
    this.landing = null;
    this.thrust = this.roll = this.nose = 0;
    this.park();
  }
  /** Floats down from above to stand at a height. */
  descend(x: number, y: number, z: number, yaw: number): void {
    this.place(x, y, z, yaw);
    this.landing = y + this.spec.radius;
    this.pos.y += 45;
    this.solid.off = true;
  }

  private park(): void {
    const r = this.spec.reach * 0.62;
    Object.assign(this.solid, CityWorld.round(this.pos.x, this.pos.z, r, this.pos.y - this.spec.radius, this.pos.y + 0.9), { off: false });
  }

  enter(yaw: number, pitch: number): void {
    this.flying = true;
    this.landing = null;
    this.solid.off = true;
    this.look = yaw;
    this.pitch = clamp(pitch, -0.5, 0.5);
    this.dist = 3;
  }

  /** Low and slow enough to step out? */
  get canLeave(): boolean { return this.clearance < 5 && this.speed < 9; }

  /** Sets the craft down and finds a free spot beside it. */
  leave(): THREE.Vector3 | null {
    const { spec, pos, world } = this, y = world.groundHeight(pos.x, pos.z, pos.y);
    for (let i = 0; i < 12; i++) {
      // the left door first
      const a = this.yaw - Math.PI / 2 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * (Math.PI / 6), r = spec.reach + 0.5;
      const x = pos.x + Math.sin(a) * r, z = pos.z + Math.cos(a) * r, g = world.groundHeight(x, z, y + 0.5);
      if (Math.abs(g - y) > 0.8) continue;
      this.p2.set(x, z);
      world.resolve(this.p2, 0.35, g);
      if (Math.hypot(this.p2.x - x, this.p2.y - z) > 0.05) continue;
      this.flying = false;
      this.vel.set(0, 0, 0);
      this.landing = null;
      pos.y = y + spec.radius;
      this.park();
      return new THREE.Vector3(x, g, z);
    }
    return null;
  }

  update(dt: number, time: number, active: boolean): void {
    this.bump = 0;
    const ease = (r: number) => 1 - Math.exp(-r * dt);
    if (this.flying && active) this.fly(dt);
    else {
      this.thrust -= this.thrust * ease(3);
      if (!this.flying) { this.roll -= this.roll * ease(4); this.nose -= this.nose * ease(4); }
      if (this.landing !== null) {
        this.pos.y += (this.landing - this.pos.y) * ease(1.5);
        if (this.pos.y - this.landing < 0.05) { this.pos.y = this.landing; this.landing = null; this.park(); }
      }
    }
    const idle = this.flying || this.landing !== null ? 1 : 0;
    this.group.position.copy(this.pos);
    this.group.position.y += Math.sin(time * 1.7) * 0.09 * idle - (idle ? 0 : 0.35);
    this.group.rotation.y = this.yaw;
    this.body.rotation.set(this.nose, 0, this.roll);
  }

  private fly(dt: number): void {
    const { spec, vel, pos, want, world } = this, key = input.keys;
    const on = (...k: string[]) => (k.some((q) => key.has(q)) ? 1 : 0);
    const [mx, my] = input.consumeMouse(), sens = 0.0022 * settings.sensitivity;
    this.look -= mx * sens;
    this.pitch = clamp(this.pitch - my * sens * (settings.invertY ? -1 : 1), -1.25, 1.1);
    const fwd = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') * 0.6, side = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), lift = on('Space') - on('KeyC');
    const dry = this.empty;
    this.boosting = !dry && !!on('ShiftLeft', 'ShiftRight') && fwd > 0;

    const top = dry ? 9 : this.boosting ? spec.fast : spec.top;
    const cp = Math.cos(this.pitch), s = Math.sin(this.look), c = Math.cos(this.look);
    want.set(-s * cp * fwd + c * side * spec.strafe, Math.sin(this.pitch) * fwd + lift * 0.45, -c * cp * fwd - s * side * spec.strafe).multiplyScalar(top);
    // without helium it limps along and sinks, but Space still lifts it slowly towards a pump
    if (dry) want.y = lift > 0 ? 3 : Math.min(want.y, 0) - 1.6;
    const work = fwd || side || lift ? 1 : 0;
    vel.lerp(want, 1 - Math.exp(-(work ? spec.accel : spec.accel * 0.75) * dt));
    this.thrust += ((dry ? 0.12 : work * (this.boosting ? 1 : 0.6)) - this.thrust) * (1 - Math.exp(-4 * dt));
    if (!dry) this.fuel = Math.max(0, this.fuel - spec.thirst * dt * (0.12 + work * (this.boosting ? 2.6 : 0.88)));

    // the edge of the world is a headwind, not a wall
    const ox = pos.x - REALM.x, oz = pos.z - REALM.z, out = Math.hypot(ox, oz), away = (vel.x * ox + vel.z * oz) / (out || 1);
    if (out > REALM.r - 260 && away > 0) {
      const k = away * clamp((out - REALM.r + 260) / 240, 0, 1);
      vel.x -= (ox / out) * k; vel.z -= (oz / out) * k;
    }
    if (vel.y > 0) vel.y *= 1 - clamp((pos.y - REALM.top + 90) / 90, 0, 1);

    // short steps, so that nothing thin is skipped at full speed
    const n = Math.max(1, Math.ceil((vel.length() * dt) / (spec.radius * 0.8)));
    for (let i = 0; i < n; i++) {
      pos.addScaledVector(vel, dt / n);
      this.bump = Math.max(this.bump, world.ball(pos, spec.radius, vel));
    }
    this.clearance = pos.y - spec.radius - world.groundHeight(pos.x, pos.z, pos.y - spec.radius + 0.2);

    const gap = Math.atan2(Math.sin(this.look - this.yaw), Math.cos(this.look - this.yaw)), k = 1 - Math.exp(-3.6 * dt);
    this.yaw += gap * k;
    const disc = spec === SAUCER;
    const ahead = -vel.x * Math.sin(this.yaw) - vel.z * Math.cos(this.yaw), across = vel.x * Math.cos(this.yaw) - vel.z * Math.sin(this.yaw);
    // a car banks into its turns and points where it goes; a saucer leans the way it moves
    const roll = disc ? -across * 0.011 : clamp(gap * 0.9 - across * 0.02, -0.75, 0.75);
    const nose = disc ? -ahead * 0.007 : clamp(Math.atan2(vel.y, Math.abs(ahead) + 14), -0.9, 0.9);
    this.roll += (roll - this.roll) * k;
    this.nose += (nose - this.nose) * k;
  }

  camera(camera: THREE.PerspectiveCamera, dt: number, time: number): void {
    this.dist += (this.spec.chase + this.speed * 0.045 - this.dist) * (1 - Math.exp(-3 * dt));
    const tilt = this.pitch - 0.10, s = Math.sin(this.look), c = Math.cos(this.look), cp = Math.cos(tilt);
    const x = this.pos.x, y = this.pos.y + 1.7, z = this.pos.z, dx = s * cp, dy = -Math.sin(tilt), dz = c * cp;
    let d = 1.5;
    while (d < this.dist && !this.world.blocked(x + dx * (d + 0.7), y + dy * (d + 0.7), z + dz * (d + 0.7))) d += 0.3;
    d = Math.min(d, this.dist);
    const shake = this.boosting ? 0.02 : 0;
    camera.position.set(x + dx * d + Math.sin(time * 41) * shake, Math.max(0.6, y + dy * d + Math.sin(time * 53) * shake), z + dz * d);
    camera.rotation.set(this.pitch, this.look, this.roll * 0.18, 'YXZ');
  }

  distance(p: THREE.Vector3): number {
    return Math.abs(p.y - (this.pos.y - this.spec.radius)) > 2.5 ? Infinity : Math.hypot(p.x - this.pos.x, p.z - this.pos.z) - this.spec.reach;
  }
}
