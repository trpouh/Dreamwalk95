import * as THREE from 'three';
import { input } from '../../core/input';
import type { Kit } from '../shared/kit';
import type { Land } from './land';

/** A horse: its body, its gaits, and how it is ridden or comes when called. Faces -z. */

const CANTER = 9, GALLOP = 16.5;

export class HorseBody {
  readonly group = new THREE.Group();
  /** Everything above the legs; the rider sits in here. */
  readonly body = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();
  private tail = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group; front: boolean; at: [number, number] }[] = [];
  phase = 0;
  onHoof: ((speed: number) => void) | null = null;
  private stride = 0;
  private graze = 0;

  /** Parts come from tools/amber/creatures.py. `coat`: 0 the horse you ride, 1 the foal. */
  constructor(kit: Kit, coat: number, tack: boolean) {
    const part = (name: string) => kit.part(name, coat);
    this.body.add(part('horse'));
    // neck and mane turn at the withers, the head at the poll
    this.neck.add(part('neck'), this.head);
    this.neck.position.set(0, 1.42, -0.62);
    this.head.add(part('head'));
    this.head.position.set(0, 0.86, -0.6);
    if (tack) { this.body.add(part('tack')); this.head.add(part('bridle')); }
    this.tail.add(part('tail'));
    this.tail.position.set(0, 1.5, 0.98);
    this.body.add(this.neck, this.tail);
    for (const front of [false, true]) {
      for (const s of [-1, 1]) {
        const hip = new THREE.Group(), knee = new THREE.Group(), end = front ? 'F' : 'B';
        hip.position.set(s * 0.16, 1.17, front ? -0.58 : 0.66);
        knee.position.set(0, -0.54, front ? 0 : 0.12);
        hip.add(part(`upper${end}`), knee);
        knee.add(part(`lower${end}`));
        this.body.add(hip);
        // when in the stride each foot lands: walking, then galloping
        this.legs.push({ hip, knee, front, at: front ? [s < 0 ? 0.25 : 0.75, s < 0 ? 0.5 : 0.62] : [s < 0 ? 0 : 0.5, s < 0 ? 0 : 0.12] });
      }
    }
    this.group.add(this.body);
  }

  /** `eat` lowers the head to the grass. */
  animate(dt: number, time: number, speed: number, air: boolean, eat: boolean): void {
    const k = 1 - Math.exp(-7 * dt), v = Math.abs(speed), run = THREE.MathUtils.smoothstep(v, 5, 11);
    this.stride += (Math.min(1, v / 2.5) - this.stride) * k;
    const was = this.phase;
    // stride length grows with speed
    if (!air) this.phase += dt * Math.sign(speed || 1) * v / (1.75 + v * 0.29);
    for (const l of this.legs) {
      const off = l.at[0] + (l.at[1] - l.at[0]) * run, p = (this.phase + off) * Math.PI * 2;
      if (!air && v > 0.5 && Math.floor(this.phase + off) !== Math.floor(was + off)) this.onHoof?.(v);
      const swing = air ? (l.front ? 0.7 : -0.6) : Math.sin(p) * (0.36 + run * 0.34) * this.stride + (l.front ? 0.06 : -0.04) * run;
      const fold = air ? (l.front ? 1.3 : 0.5) : Math.max(0, Math.cos(p)) * (0.65 + run * 0.75) * this.stride;
      l.hip.rotation.x += (swing - l.hip.rotation.x) * (air ? k : 1);
      l.knee.rotation.x += (-fold - l.knee.rotation.x) * (air ? k : 1);
    }
    const beat = this.phase * Math.PI * 2;
    this.body.position.y = (Math.abs(Math.sin(beat)) * 0.035 * (1 - run) + (0.5 + 0.5 * Math.sin(beat + 0.8)) * 0.13 * run) * this.stride;
    this.body.rotation.x = Math.sin(beat - 0.5) * 0.055 * run * this.stride;
    this.graze += ((eat ? 1 : 0) - this.graze) * (1 - Math.exp(-1.8 * dt));
    this.neck.rotation.x = -0.30 * run - 1.72 * this.graze + Math.sin(beat + 2) * (0.04 + run * 0.09) * this.stride + Math.sin(time * 0.6) * 0.03;
    this.head.rotation.x = 0.22 * run + 0.75 * this.graze + Math.sin(time * 0.9 + 1) * 0.04;
    this.head.rotation.y = Math.sin(time * 0.37) * 0.2 * (1 - this.stride);
    this.tail.rotation.set(0.12 + run * 0.95 + Math.sin(beat) * 0.12 * run, 0, Math.sin(time * 1.7) * 0.14 * (1 - run));
  }
}

/** The horse you ride. */
export class Horse {
  readonly look: HorseBody;
  readonly pos = new THREE.Vector3();
  yaw = 0;
  speed = 0;
  vy = 0;
  air = false;
  stamina = 1;
  tired = false;
  /** Set while it is on its way to whoever whistled. */
  private goal: THREE.Vector3 | null = null;
  private away = 0;
  private tilt = 0;
  private lean = 0;
  private next = new THREE.Vector2();

  constructor(kit: Kit, private land: Land) { this.look = new HorseBody(kit, 0, true); }

  place(x: number, z: number, yaw: number): void {
    this.pos.set(x, this.land.groundHeight(x, z, 0), z);
    this.yaw = yaw;
    this.speed = this.vy = this.lean = this.tilt = 0;
    this.stamina = 1;
    this.air = this.tired = false;
    this.goal = null;
  }

  /** Comes to `to`; from out of sight when it is far away. */
  call(to: THREE.Vector3, view: number): void {
    if (Math.hypot(to.x - this.pos.x, to.z - this.pos.z) > 90) {
      for (let i = 0; i < 16; i++) {
        const a = view + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35, x = to.x + Math.sin(a) * 55, z = to.z + Math.cos(a) * 55;
        if (this.land.groundHeight(x, z, 0) < 2 || Math.hypot(x - 66, z + 205) < 62) continue;
        this.place(x, z, Math.atan2(x - to.x, z - to.z));
        break;
      }
    }
    this.goal = to.clone();
    this.away = 0;
  }
  get coming(): boolean { return !!this.goal; }

  update(dt: number, time: number, ridden: boolean, active: boolean): void {
    let want = 0, turn = 0;
    if (ridden) {
      this.goal = null;
      const k = active ? input.keys : new Set<string>();
      const fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
      const side = (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) - (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0);
      const spur = fwd > 0 && (k.has('ShiftLeft') || k.has('ShiftRight')) && !this.tired;
      want = fwd > 0 ? (spur ? GALLOP : CANTER) : fwd < 0 ? (this.speed > 1.5 ? 0 : -1.8) : side ? 1.6 : 0;
      turn = side;
      if (spur && this.speed > CANTER * 0.8) this.stamina -= dt / 11; else this.stamina += dt / (this.tired ? 7 : 5);
      this.stamina = THREE.MathUtils.clamp(this.stamina, 0, 1);
      if (this.stamina <= 0) this.tired = true; else if (this.stamina >= 1) this.tired = false;
      if (active && k.has('Space') && !this.air && this.speed > 2) { this.vy = 6.6; this.air = true; }
    } else {
      this.stamina = Math.min(1, this.stamina + dt / 5);
      if (this.goal) {
        const dx = this.goal.x - this.pos.x, dz = this.goal.z - this.pos.z, d = Math.hypot(dx, dz);
        this.away += dt;
        if (d < 3.4 || this.away > 20) this.goal = null;
        else {
          const g = Math.atan2(-dx, -dz) - this.yaw, gap = Math.atan2(Math.sin(g), Math.cos(g));
          turn = THREE.MathUtils.clamp(gap * 2.5, -1, 1);
          want = Math.min(14, 1.5 + (d - 3) * 0.8) * (Math.abs(gap) > 1.2 ? 0.35 : 1);
        }
      }
    }
    // uphill is work
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), here = this.land.groundHeight(this.pos.x, this.pos.z, this.pos.y);
    const rise = this.land.groundHeight(this.pos.x - s * 1.2, this.pos.z - c * 1.2, this.pos.y) - this.land.groundHeight(this.pos.x + s * 1.2, this.pos.z + c * 1.2, this.pos.y);
    want *= THREE.MathUtils.clamp(1 - Math.max(0, (rise / 2.4) * Math.sign(want || 1) - 0.12) * 1.1, 0.25, 1);
    if (!this.air) {
      this.speed += (want - this.speed) * (1 - Math.exp(-(want > this.speed ? 1.5 : 2.4) * dt));
      if (Math.abs(this.speed) < 0.05 && !want) this.speed = 0;
    }
    const agile = 2.3 - 1.15 * THREE.MathUtils.smoothstep(Math.abs(this.speed), 4, 15);
    this.yaw += turn * agile * dt * Math.min(1, Math.abs(this.speed) / 1.2) * (this.speed < -0.2 ? -1 : 1);
    this.lean += (turn * Math.min(1, Math.abs(this.speed) / 12) * 0.13 - this.lean) * (1 - Math.exp(-5 * dt));

    const n = this.next.set(this.pos.x - Math.sin(this.yaw) * this.speed * dt, this.pos.z - Math.cos(this.yaw) * this.speed * dt), wantX = n.x, wantZ = n.y;
    this.land.resolve(n, 0.75, this.pos.y);
    // it does not like deep water
    if (this.land.groundHeight(n.x, n.y, this.pos.y) < -0.9 && this.land.groundHeight(n.x, n.y, this.pos.y) < here) this.speed *= Math.exp(-14 * dt);
    else { this.pos.x = n.x; this.pos.z = n.y; }
    if (Math.hypot(n.x - wantX, n.y - wantZ) > Math.abs(this.speed) * dt * 0.6) this.speed *= Math.exp(-8 * dt);

    const g = this.land.groundHeight(this.pos.x, this.pos.z, this.pos.y);
    if (this.air) {
      this.vy -= 16 * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= g) { this.pos.y = g; this.air = false; this.vy = 0; this.look.onHoof?.(14); }
    } else if (this.pos.y - g > 0.6) { this.air = true; this.vy = 0; } else this.pos.y = g;
    this.tilt += ((this.air ? this.vy * 0.03 : Math.atan2(rise, 2.4) * 0.85) - this.tilt) * (1 - Math.exp(-9 * dt));
    this.look.group.position.copy(this.pos);
    this.look.group.rotation.set(this.tilt, this.yaw, this.lean, 'YXZ');
    this.look.animate(dt, time, this.speed, this.air, !ridden && !this.goal && Math.sin(time * 0.21) > -0.3);
  }
}

/** The young one: grazes, looks up, and trots after you when you get too far ahead. */
export class Foal {
  readonly look: HorseBody;
  readonly pos = new THREE.Vector3();
  private yaw = 0;
  private speed = 0;
  private rest = 4;
  private follow = false;
  private next = new THREE.Vector2();
  constructor(kit: Kit, private land: Land) { this.look = new HorseBody(kit, 1, false); this.look.group.scale.setScalar(0.72); }
  place(x: number, z: number, yaw: number): void {
    this.pos.set(x, this.land.groundHeight(x, z, 0), z);
    this.yaw = yaw; this.speed = 0; this.rest = 4; this.follow = false;
  }
  update(dt: number, time: number, mother: Horse): void {
    const dx = mother.pos.x + Math.cos(mother.yaw) * 3 - this.pos.x, dz = mother.pos.z - Math.sin(mother.yaw) * 3 - this.pos.z, d = Math.hypot(dx, dz);
    if (d > 26 && this.rest <= 0) this.follow = true;
    if (d < 6) { if (this.follow) this.rest = 3; this.follow = false; }
    this.rest -= dt;
    const want = this.follow ? THREE.MathUtils.clamp((d - 3) * 0.9, 1.5, Math.max(12, Math.abs(mother.speed) * 1.15)) : 0;
    this.speed += (want - this.speed) * (1 - Math.exp(-2 * dt));
    if (this.follow) { const g = Math.atan2(-dx, -dz) - this.yaw; this.yaw += Math.atan2(Math.sin(g), Math.cos(g)) * (1 - Math.exp(-3 * dt)); }
    const n = this.next.set(this.pos.x - Math.sin(this.yaw) * this.speed * dt, this.pos.z - Math.cos(this.yaw) * this.speed * dt);
    this.land.resolve(n, 0.5, this.pos.y);
    if (this.land.groundHeight(n.x, n.y, 0) > -0.6) { this.pos.x = n.x; this.pos.z = n.y; }
    this.pos.y = this.land.groundHeight(this.pos.x, this.pos.z, 0);
    this.look.group.position.copy(this.pos);
    this.look.group.rotation.y = this.yaw;
    this.look.animate(dt, time + 9, this.speed, false, !this.follow && Math.sin(time * 0.3) > -0.55);
  }
}
