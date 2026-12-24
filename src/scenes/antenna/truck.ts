import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { input } from '../../core/input';
import { settings } from '../../core/settings';
import { clamp } from '../../core/noise';
import { beam } from '../shared/build';
import { DISHES, SUN, TRUCK_START, halfWidth, nearestDish, sunlit } from './layout';
import { glow } from './materials';
import { PLAIN, type AntennaWorld } from './world';
import type { Dust, Tracks } from './ground';

/** The white service truck: model, driving physics and chase camera. Its nose points along -z. */

const WHEELBASE = 3.1, FRONT = -1.65, REAR = FRONT + WHEELBASE, TRACK = 0.93, WHEEL_R = 0.5;
const HALF_W = 1.1, HALF_L = 2.7;
const TOP = 23, TOP_FAST = 36, TOP_BACK = 8;

function model() {
  const parts: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, color: number) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    const c = new THREE.Color(color), a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  };
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number) =>
    add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), color);
  const WHITE = 0xe9e6de, DARK = 0x26292c, GLASS = 0x18303a, RED = 0xb8452c;

  box(-0.8, 0.5, -2.5, 0.8, 0.78, 2.6, DARK);
  // cab: side profile, extruded across
  const s = new THREE.Shape([[2.7, 0.62], [2.7, 1.45], [2.42, 2.42], [1.12, 2.42], [1.12, 0.62]].map(([z, y]) => new THREE.Vector2(z, y)));
  add(new THREE.ExtrudeGeometry(s, { depth: 2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }).rotateY(Math.PI / 2).translate(-1, 0, 0), WHITE);
  // windscreen lies on the leaning front
  const ws = new THREE.BoxGeometry(1.78, 0.74, 0.03).rotateX(-0.281).translate(0, 1.93, -2.622);
  add(ws, GLASS);
  for (const x of [-1, 1]) {
    box(x * 1.055 - 0.02, 1.45, -2.28, x * 1.055 + 0.02, 2.15, -1.45, GLASS);
    box(x * 1.05 - 0.02, 0.95, -1.44, x * 1.05 + 0.02, 1.35, -1.38, DARK);
    box(x * 1.2 - 0.05, 1.55, -2.72, x * 1.2 + 0.05, 1.95, -2.62, DARK);
    // side panel of the box, sunset-coloured like a faded poster
    box(x * 1.06 - 0.02, 1.12, -0.55, x * 1.06 + 0.02, 2.12, 2.4, DARK);
    box(x * 1.075 - 0.02, 1.2, -0.47, x * 1.075 + 0.02, 1.62, 2.32, 0x7c3a30);
    box(x * 1.075 - 0.02, 1.62, -0.47, x * 1.075 + 0.02, 2.04, 2.32, 0x4a4a50);
    for (const z of [FRONT, REAR]) box(x * 1.0 - 0.14, 1.02, z - 0.68, x * 1.0 + 0.14, 1.1, z + 0.68, DARK);
    box(x * 0.72 - 0.16, 0.78, -2.8, x * 0.72 + 0.16, 0.98, -2.72, 0xfff2cc);
    box(x * 0.85 - 0.1, 0.85, 2.7, x * 0.85 + 0.1, 1.05, 2.74, 0xd02818);
  }
  box(-0.95, 0.5, -2.86, 0.95, 0.72, -2.6, DARK);
  box(-0.55, 1.0, -2.77, 0.55, 1.35, -2.7, DARK);
  box(-1.04, 0.8, -0.85, 1.04, 2.3, 2.68, WHITE);
  box(-1.07, 0.8, -0.86, 1.07, 0.95, 2.7, RED);
  // rear doors
  box(-0.86, 1.05, 2.68, 0.86, 2.15, 2.71, 0xd4d0c6);
  box(-0.015, 1.05, 2.7, 0.015, 2.15, 2.725, DARK);
  for (const x of [-0.12, 0.12]) box(x - 0.02, 1.45, 2.7, x + 0.02, 1.8, 2.76, DARK);
  box(-1, 0.55, 2.62, 1, 0.68, 2.82, DARK);
  // roof rack
  for (const x of [-0.85, 0.85]) {
    add(beam(x, 2.52, -0.7, x, 2.52, 2.5, 0.05), RED);
    for (const z of [-0.7, 0.9, 2.5]) add(beam(x, 2.3, z, x + 0.001, 2.52, z, 0.05), RED);
  }
  for (const z of [-0.7, 0.36, 1.43, 2.5]) add(beam(-0.85, 2.52, z, 0.85, 2.52, z, 0.05), RED);
  box(-0.5, 2.42, -1.75, 0.5, 2.52, -1.5, DARK);
  add(new THREE.CylinderGeometry(0.09, 0.11, 0.18, 12).translate(-0.3, 2.6, -1.62), 0xff5a30);
  add(new THREE.CylinderGeometry(0.09, 0.11, 0.18, 12).translate(0.3, 2.6, -1.62), 0xff5a30);
  const body = mergeGeometries(parts);

  parts.length = 0;
  add(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.34, 22).rotateZ(Math.PI / 2), 0x1e1f21);
  add(new THREE.CylinderGeometry(0.29, 0.29, 0.36, 14).rotateZ(Math.PI / 2), 0xc04a2c);
  for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.38, 0.07, 0.4).rotateX((i / 5) * Math.PI), 0x8e3420);
  const wheel = mergeGeometries(parts);
  return { body, wheel };
}

export class Truck {
  readonly group = new THREE.Group();
  readonly pos = new THREE.Vector2();
  yaw = 0;
  /** Forward speed, m/s. */
  speed = 0;
  /** 0..1, how hard the engine works. */
  throttle = 0;
  /** Sideways sliding speed. */
  slip = 0;
  driving = false;

  private vel = new THREE.Vector2();
  private body = new THREE.Group();
  private wheels: { steer: THREE.Group; spin: THREE.Mesh }[] = [];
  private steer = 0;
  private lean = 0;
  private dive = 0;
  private dust = 0;
  private sun = new THREE.DirectionalLight(0xfff0dc, 2.7);
  private sky = new THREE.HemisphereLight(0x9cc4d4, 0xd8b8a4, 1.9);
  private beacon = glow(0xff5020, 0.9);
  /** Chase camera: angle around the truck, relative to its heading. */
  private look = 0;
  private tilt = 0.2;
  private idle = 9;
  private camYaw = 0;
  private camDist = 9;
  private a = new THREE.Vector2();
  private b = new THREE.Vector2();
  private target = new THREE.Vector3();

  constructor(private world: AntennaWorld, private tracks: Tracks, private dusts: Dust) {
    const { body, wheel } = model();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.body.add(new THREE.Mesh(body, mat));
    this.beacon.position.set(0, 2.72, -1.62);
    this.body.add(this.beacon);
    this.group.add(this.body);
    for (const z of [FRONT, REAR]) {
      for (const x of [-TRACK, TRACK]) {
        const steer = new THREE.Group(), spin = new THREE.Mesh(wheel, mat);
        steer.position.set(x, WHEEL_R, z);
        steer.add(spin);
        this.group.add(steer);
        this.wheels.push({ steer, spin });
      }
    }
    this.sun.position.copy(SUN).multiplyScalar(100);
  }

  /** Lights for the truck only; everything else in the scene is baked. */
  get lights(): THREE.Object3D[] { return [this.sun, this.sky]; }

  reset(): void {
    this.pos.set(TRUCK_START.x, TRUCK_START.z);
    this.yaw = TRUCK_START.yaw;
    this.vel.set(0, 0);
    this.speed = this.slip = this.steer = this.lean = this.dive = this.throttle = 0;
    this.driving = false;
    this.park();
    this.place();
  }

  private park(): void {
    this.world.truck = { x: this.pos.x, z: this.pos.y, yaw: this.yaw, hw: HALF_W, hl: HALF_L };
  }

  enter(viewYaw: number): void {
    this.driving = true;
    this.world.truck = null;
    // start from where the player was looking, then swing in behind
    this.camYaw = viewYaw;
    this.look = 0;
    this.tilt = 0.2;
    this.idle = 9;
    this.camDist = 4;
  }

  /** A free spot next to the truck to step out to, or null if there is none. */
  exit(): THREE.Vector3 | null {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    // offsets to the right and to the back: left door first
    for (const [u, v] of [[-1.75, -1.6], [1.75, -1.6], [0, 3.4], [0, -3.4]]) {
      const x = this.pos.x + u * c + v * s, z = this.pos.y - u * s + v * c;
      this.a.set(x, z);
      this.world.resolve(this.a, 0.35, 0);
      if (this.a.distanceTo(this.b.set(x, z)) > 0.05) continue;
      this.driving = false;
      this.vel.set(0, 0);
      this.speed = this.slip = this.throttle = 0;
      this.park();
      return new THREE.Vector3(x, -50, z);
    }
    return null;
  }

  update(dt: number, time: number, active: boolean): void {
    if (this.driving && active) this.drive(dt);
    else this.throttle *= Math.exp(-6 * dt);
    const calm = 1 - Math.exp(-6 * dt);
    if (!this.driving) { this.lean -= this.lean * calm; this.dive -= this.dive * calm; }
    this.beacon.material.opacity = 0.15 + 0.85 * Math.max(0, Math.sin(time * 5)) ** 4;
    this.place(time);
    // the whole truck darkens in the shadow of a dish
    const d = DISHES[nearestDish(this.pos.x, this.pos.y)];
    const lit = sunlit((this.pos.x - d.x) * d.flip, 1.5, (this.pos.y - d.z) * d.flip, d.flip);
    const k = 1 - Math.exp(-7 * dt);
    this.sun.intensity += ((lit ? 2.7 : 0) - this.sun.intensity) * k;
    this.sky.intensity += ((lit ? 1.9 : 1.15) - this.sky.intensity) * k;
  }

  private drive(dt: number): void {
    const key = input.keys;
    const on = (...k: string[]) => k.some((q) => key.has(q));
    const gas = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0);
    const turn = (on('KeyA', 'ArrowLeft') ? 1 : 0) - (on('KeyD', 'ArrowRight') ? 1 : 0);
    const fast = on('ShiftLeft', 'ShiftRight'), hand = on('Space');

    let s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    let f = -this.vel.x * s - this.vel.y * c; // forward
    const before = f;
    const top = fast ? TOP_FAST : TOP;
    if (gas > 0) f += (f < 0 ? 14 : (fast ? 9 : 7) * clamp(1.15 - f / top, 0, 1)) * dt;
    else if (gas < 0) f -= (f > 0.3 ? 15 : 5 * clamp(1.1 + f / TOP_BACK, 0, 1)) * dt;
    const drag = hand ? 6 : gas ? 0.4 : 2.2;
    f -= Math.sign(f) * Math.min(Math.abs(f), (drag + Math.abs(f) * 0.02) * dt);

    // the front wheels turn less at speed
    const lock = 0.6 / (1 + (f / 13) ** 2);
    this.steer += (turn * lock - this.steer) * (1 - Math.exp(-7 * dt));
    const rate = clamp((f * Math.tan(this.steer)) / WHEELBASE * (hand ? 1.5 : 1), -1.7, 1.7);
    // turning the body leaves some of the motion going sideways: salt is slippery
    let side = this.vel.x * c - this.vel.y * s;
    this.vel.set(-s * f + c * side, -c * f - s * side);
    this.yaw += rate * dt;
    s = Math.sin(this.yaw); c = Math.cos(this.yaw);
    f = -this.vel.x * s - this.vel.y * c;
    side = (this.vel.x * c - this.vel.y * s) * Math.exp(-(hand ? 0.9 : 3.6) * dt);

    // the salt gets too soft to drive on at the edge of the plain
    const ox = this.pos.x - PLAIN.x, oz = this.pos.y - PLAIN.z, out = Math.hypot(ox, oz);
    this.vel.set(-s * f + c * side, -c * f - s * side);
    const away = (this.vel.x * ox + this.vel.y * oz) / (out || 1);
    if (out > PLAIN.r - 120 && away > 0) {
      const k = away * clamp((out - PLAIN.r + 120) / 100, 0, 1);
      this.vel.x -= (ox / out) * k;
      this.vel.y -= (oz / out) * k;
    }
    this.pos.addScaledVector(this.vel, dt);
    this.collide();

    this.speed = -this.vel.x * s - this.vel.y * c;
    this.slip = this.vel.x * c - this.vel.y * s;
    this.throttle += ((gas && !hand ? 1 : 0) - this.throttle) * (1 - Math.exp(-5 * dt));
    const k = 1 - Math.exp(-5 * dt);
    this.lean += (clamp(this.speed * rate * 0.006, -0.09, 0.09) - this.lean) * k;
    this.dive += (clamp(((f - before) / dt) * 0.0035, -0.05, 0.05) - this.dive) * k;

    // what the wheels leave behind
    const v = Math.abs(this.speed);
    for (const i of [0, 1] as const) {
      const u = i ? TRACK : -TRACK;
      const x = this.pos.x + u * c + REAR * s, z = this.pos.y - u * s + REAR * c;
      this.tracks.add(i, x, z, c, -s);
      this.dust += dt * (v * 0.7 + Math.abs(this.slip) * 5);
      while (this.dust > 1) { this.dust--; this.dusts.puff(x, z, this.vel.x * 0.25, this.vel.y * 0.25); }
    }
  }

  /** Two circles, front and back, are kept out of the buildings. */
  private collide(): void {
    for (const v of [-1.55, 1.55]) {
      const x = this.pos.x + v * Math.sin(this.yaw), z = this.pos.y + v * Math.cos(this.yaw);
      this.a.set(x, z);
      if (!this.world.resolveTruck(this.a, 1.25)) continue;
      const nx = this.a.x - x, nz = this.a.y - z, l = Math.hypot(nx, nz) || 1;
      this.pos.x += nx;
      this.pos.y += nz;
      const into = (this.vel.x * nx + this.vel.y * nz) / l;
      if (into < 0) {
        this.vel.x -= (nx / l) * into * 1.25;
        this.vel.y -= (nz / l) * into * 1.25;
      }
    }
  }

  private place(time = 0): void {
    this.group.position.set(this.pos.x, 0, this.pos.y);
    this.group.rotation.y = this.yaw;
    const v = Math.abs(this.speed);
    const bump = Math.sin(time * 17) * Math.min(v, 20) * 0.0011 + (this.driving ? Math.sin(time * 60) * 0.0025 : 0);
    this.body.position.y = bump;
    this.body.rotation.set(this.dive + bump * 0.3, 0, -this.lean);
  }

  /** Turns the wheels and moves the camera. Call once per frame while driving. */
  camera(camera: THREE.PerspectiveCamera, dt: number, active: boolean): void {
    if (active) {
      const [mx, my] = input.consumeMouse();
      const k = 0.0022 * settings.sensitivity;
      this.look -= mx * k;
      this.tilt = clamp(this.tilt + my * k * (settings.invertY ? -1 : 1), -0.12, 1.1);
      this.idle = mx || my ? 0 : this.idle + dt;
      // drift back behind the truck once the mouse rests
      if (this.idle > 1.2 && Math.abs(this.speed) > 3) {
        const r = 1 - Math.exp(-1.6 * dt);
        this.look -= Math.atan2(Math.sin(this.look), Math.cos(this.look)) * r;
        this.tilt += (0.2 - this.tilt) * r;
      }
    }
    const gap = this.yaw - this.camYaw;
    this.camYaw += Math.atan2(Math.sin(gap), Math.cos(gap)) * (1 - Math.exp(-4.5 * dt));
    this.camDist += (8.2 + Math.abs(this.speed) * 0.06 - this.camDist) * (1 - Math.exp(-3 * dt));

    const yaw = this.camYaw + this.look, cp = Math.cos(this.tilt);
    const t = this.target.set(this.pos.x, 2.1, this.pos.y);
    const dx = Math.sin(yaw) * cp, dy = Math.sin(this.tilt), dz = Math.cos(yaw) * cp;
    let dist = 1.5;
    while (dist < this.camDist && !this.blocked(t.x + dx * (dist + 0.6), t.y + dy * dist, t.z + dz * (dist + 0.6))) dist += 0.25;
    dist = Math.min(dist, this.camDist);
    camera.position.set(t.x + dx * dist, Math.max(0.5, t.y + dy * dist), t.z + dz * dist);
    camera.rotation.set(-this.tilt * 0.85 + 0.07, yaw, 0, 'YXZ');
  }

  /** Rolls and steers the wheels. */
  roll(dt: number): void {
    this.wheels.forEach((w, i) => {
      if (i < 2) w.steer.rotation.y = this.steer;
      w.spin.rotation.x -= (this.speed / WHEEL_R) * dt;
    });
  }

  private blocked(x: number, y: number, z: number): boolean {
    const d = DISHES[nearestDish(x, z)];
    if (y < 16 && Math.max(Math.abs(x - d.x), Math.abs(z - d.z)) < halfWidth(y) + 0.3) return true;
    return this.world.plain.solids.some((s) => x > s.x0 - 0.2 && x < s.x1 + 0.2 && z > s.z0 - 0.2 && z < s.z1 + 0.2 && y > s.y0 && y < s.y1 + 0.3);
  }

  /** Distance from a point to the truck's sides, for getting in. */
  distance(x: number, z: number): number {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = x - this.pos.x, dz = z - this.pos.y;
    const u = Math.max(0, Math.abs(dx * c - dz * s) - HALF_W), v = Math.max(0, Math.abs(dx * s + dz * c) - HALF_L);
    return Math.hypot(u, v);
  }
}
