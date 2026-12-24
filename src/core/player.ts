import * as THREE from 'three';
import { input } from './input';
import { settings } from './settings';

/**
 * First-person controller: WASD + mouse-look (pointer lock), sprint, jump,
 * gravity, ground following and horizontal collisions. Worlds that report a
 * water level also get swimming and diving. The world it walks
 * in is abstracted behind `PlayerWorld`, so every scene supplies its own
 * terrain / platform logic.
 */
export interface PlayerWorld {
  /** Height of the walkable surface under (x, z) for feet currently at `feetY`. */
  groundHeight(x: number, z: number, feetY: number): number;
  /** Pushes `p` (XZ in .x/.y) out of obstacles. */
  resolve(p: THREE.Vector2, radius: number, feetY: number, height?: number): void;
  /** Water surface height at (x, z). Leave out for dry worlds. */
  waterLevel?(x: number, z: number): number;
  /** Underside of whatever is above a body at `y` (keeps swimmers below decks). */
  ceiling?(x: number, z: number, y: number): number;
  /** Walking speed factor at a spot, e.g. below 1 on steep slopes. */
  pace?(x: number, z: number, feetY: number): number;
}

export interface PlayerOptions {
  eye?: number;
  walk?: number;
  sprint?: number;
  jump?: number;
  gravity?: number;
  /** Glide the camera over steps instead of snapping (for staircases). */
  smoothSteps?: boolean;
}

const RADIUS = 0.35;
/** Highest ledge the player can step up without jumping. */
const STEP = 0.75;
const BASE_SENS = 0.0022;
/** Swimming: the eye floats this far above the surface. */
const FLOAT_EYE = 0.25;
/** Swimming: the body hangs this far above `pos` (which stays at foot height). */
const SWIM_BODY = 1.0;

export class Player {
  readonly camera: THREE.PerspectiveCamera;
  /** Feet position. */
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  onGround = false;
  swimming = false;
  /** True while the camera is below the water surface. */
  headUnder = false;
  /** Called on every footfall. */
  onStep: (() => void) | null = null;
  private bob = 0;
  /** Camera height offset that decays to 0, hiding sudden height changes. */
  private lag = 0;
  private opt: Required<PlayerOptions>;
  private next = new THREE.Vector2();

  constructor(camera: THREE.PerspectiveCamera, private world: PlayerWorld, opts: PlayerOptions = {}) {
    this.camera = camera;
    this.opt = { eye: 1.65, walk: 4.2, sprint: 7.5, jump: 6.0, gravity: 18, smoothSteps: false, ...opts };
  }

  /** Places the player at `start` facing `lookAt`, at rest. */
  spawn(start: THREE.Vector3, lookAt: THREE.Vector3, pitch = 0.12): void {
    this.pos.set(start.x, this.world.groundHeight(start.x, start.z, start.y + 50), start.z);
    this.vel.set(0, 0, 0);
    this.yaw = Math.atan2(-(lookAt.x - start.x), -(lookAt.z - start.z));
    this.pitch = pitch;
    this.onGround = true;
    this.swimming = false;
    this.lag = 0;
    this.syncCamera();
  }

  private waterAt(): number {
    return this.world.waterLevel?.(this.pos.x, this.pos.z) ?? -Infinity;
  }

  update(dt: number, active: boolean): void {
    const k = active ? input.keys : new Set<string>();
    if (active) {
      const [mx, my] = input.consumeMouse();
      const s = BASE_SENS * settings.sensitivity;
      this.yaw -= mx * s;
      this.pitch -= my * s * (settings.invertY ? -1 : 1);
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.5, 1.5);
    }
    const { walk, sprint: sprintSpeed, jump, gravity } = this.opt;
    const fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const side = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    this.lag *= Math.exp(-11 * dt);

    const water = this.waterAt();
    const depth = water - this.pos.y;
    if (!this.swimming && depth > this.opt.eye - 0.2) {
      this.swimming = true;
      this.onGround = false;
    }
    if (this.swimming) {
      this.swim(dt, k, fwd, side, sprint, water);
      return;
    }
    // wading slows you down
    const speed = (sprint ? sprintSpeed : walk) * (1 - 0.5 * THREE.MathUtils.clamp(depth / 1.4, 0, 1))
      * (this.world.pace?.(this.pos.x, this.pos.z, this.pos.y) ?? 1);

    // desired horizontal velocity in world space
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let wx = -sin * fwd + cos * side;
    let wz = -cos * fwd - sin * side;
    const len = Math.hypot(wx, wz);
    if (len > 0) { wx = (wx / len) * speed; wz = (wz / len) * speed; }

    // snappy on ground, sluggish in air
    const accel = this.onGround ? 12 : 2.5;
    const t = 1 - Math.exp(-accel * dt);
    this.vel.x += (wx - this.vel.x) * t;
    this.vel.z += (wz - this.vel.z) * t;

    if (this.onGround && jump > 0 && k.has('Space')) {
      this.vel.y = jump;
      this.onGround = false;
    }
    this.vel.y -= gravity * dt;

    // horizontal move + collisions
    const next = this.next.set(this.pos.x + this.vel.x * dt, this.pos.z + this.vel.z * dt);
    this.world.resolve(next, RADIUS, this.pos.y);
    // refuse to walk up anything taller than a step
    const nextGround = this.world.groundHeight(next.x, next.y, this.pos.y);
    if (nextGround - this.pos.y <= STEP || !this.onGround) {
      this.pos.x = next.x;
      this.pos.z = next.y;
    }

    // vertical
    const wasOnGround = this.onGround;
    const oldY = this.pos.y;
    this.pos.y += this.vel.y * dt;
    const ground = this.world.groundHeight(this.pos.x, this.pos.z, this.pos.y - this.vel.y * dt);
    if (this.pos.y <= ground) {
      this.pos.y = ground;
      this.vel.y = 0;
      this.onGround = true;
    } else if (this.onGround && this.pos.y - ground < 0.35 && this.vel.y <= 0) {
      // stick to the ground when walking down slopes
      this.pos.y = ground;
      this.vel.y = 0;
    } else {
      this.onGround = false;
    }

    if (this.opt.smoothSteps && wasOnGround && this.onGround) this.lag -= this.pos.y - oldY;

    // subtle head bob while walking
    const moving = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && moving > 0.5) {
      const before = Math.floor(this.bob / (Math.PI * 2));
      this.bob += dt * moving * 2.1;
      if (Math.floor(this.bob / (Math.PI * 2)) !== before) this.onStep?.();
    }
    this.syncCamera(moving);
  }

  /** Swimming: move where you look, Space rises, C dives, idle floats up slowly. */
  private swim(dt: number, k: Set<string>, fwd: number, side: number, sprint: boolean, water: number): void {
    const { pos, vel } = this;
    const floatY = water - this.opt.eye + FLOAT_EYE;
    const atSurface = pos.y > floatY - 0.25;
    const up = (k.has('Space') ? 1 : 0) - (k.has('KeyC') ? 1 : 0);
    // at the surface, glancing slightly down shouldn't make you dive
    const flat = atSurface && this.pitch > -0.35;
    const cp = flat ? 1 : Math.cos(this.pitch), sp = flat ? 0 : Math.sin(this.pitch);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let wx = -sin * cp * fwd + cos * side;
    let wz = -cos * cp * fwd - sin * side;
    let wy = sp * fwd + up;
    const len = Math.hypot(wx, wy, wz);
    const speed = (sprint ? 5.4 : 3.4) / Math.max(1, len);
    wx *= speed; wy *= speed; wz *= speed;
    if (wy === 0) wy = 0.22; // buoyancy
    const t = 1 - Math.exp(-2.8 * dt);
    vel.x += (wx - vel.x) * t;
    vel.y += (wy - vel.y) * t;
    vel.z += (wz - vel.z) * t;

    // near the surface, collide as if hoisted up, so low ledges can be climbed
    const body = atSurface ? Math.max(water - 0.15, pos.y + SWIM_BODY) : pos.y + SWIM_BODY;
    const next = this.next.set(pos.x + vel.x * dt, pos.z + vel.z * dt);
    this.world.resolve(next, RADIUS, body, 0.85);
    const ground = this.world.groundHeight(next.x, next.y, body);
    if (ground - body <= STEP) {
      pos.x = next.x;
      pos.z = next.y;
      if (ground > water - this.opt.eye + 0.3) {
        // shallow enough to stand, or a ledge to climb out on
        this.lag -= ground - pos.y;
        pos.y = ground;
        vel.y = 0;
        this.swimming = false;
        this.onGround = true;
        this.syncCamera();
        return;
      }
    }

    pos.y += vel.y * dt;
    const roof = (this.world.ceiling?.(pos.x, pos.z, pos.y + SWIM_BODY) ?? Infinity) - this.opt.eye - 0.2;
    if (pos.y > roof) { pos.y = roof; vel.y = Math.min(0, vel.y); }
    if (pos.y > floatY) { pos.y = floatY; vel.y = Math.min(0, vel.y); }
    const floor = this.world.groundHeight(pos.x, pos.z, pos.y + SWIM_BODY) - SWIM_BODY;
    if (pos.y < floor) { pos.y = floor; vel.y = Math.max(0, vel.y); }
    this.bob += dt * 1.6;
    this.syncCamera();
  }

  private syncCamera(moving = 0): void {
    const bobY = this.swimming ? Math.sin(this.bob) * 0.05 : this.onGround ? Math.sin(this.bob) * 0.04 * Math.min(1, moving / this.opt.walk) : 0;
    this.camera.position.set(this.pos.x, this.pos.y + this.opt.eye + bobY + this.lag, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.headUnder = this.camera.position.y < this.waterAt();
  }
}
