import * as THREE from 'three';
import { BoxWorld } from '../../core/boxWorld';
import { fbm, rng } from '../../core/noise';
import type { Kit } from '../shared/kit';
import { COURT, DOORS, FLOOR, PINNACLES, RIDGES, STREET, TOWERS } from './layout';
import { AIR, U } from './look';

/** The cathedral, the court and the city around them. The shapes are Blender models (tools/steeples); this file places them and says where you can stand. */

const UP = new THREE.Vector3(0, 1, 0);
const place = (x: number, y: number, z: number, turn = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(sx, sy, sz));

/** What carries you: the same boxes the models were drawn around. */
function footing(): BoxWorld {
  const world = new BoxWorld(() => STREET), F = FLOOR;
  for (const g of RIDGES) {
    const h = g.w / 2, steps = g.y0 === g.y1 ? 1 : Math.round(Math.abs(g.y1 - g.y0) / 0.28), len = (g.to - g.from) / steps;
    for (let i = 0; i < steps; i++) {
      const y = steps === 1 ? g.y0 : g.y0 + ((g.y1 - g.y0) * i) / (steps - 1), a = g.from + len * i, b = a + len;
      if (g.axis === 'x') world.add(a, y - 4, g.at - h, b, y, g.at + h); else world.add(g.at - h, y - 4, a, g.at + h, y, b);
    }
  }
  for (const { x, y, z, open } of TOWERS) {
    world.add(x - F, y - 6, z - F, x + F, y, z + F);
    const wall = (x0: number, z0: number, x1: number, z1: number) => world.add(x0, y - 0.1, z0, x1, y + 1.15, z1);
    for (const [side, s] of [['n', -1], ['s', 1]] as const) {
      const a = z + s * (F - 0.25);
      if (open.includes(side)) { wall(x - F, a - 0.25, x - 1.6, a + 0.25); wall(x + 1.6, a - 0.25, x + F, a + 0.25); } else wall(x - F, a - 0.25, x + F, a + 0.25);
    }
    for (const [side, s] of [['w', -1], ['e', 1]] as const) {
      const a = x + s * (F - 0.25);
      if (open.includes(side)) { wall(a - 0.25, z - F, a + 0.25, z - 1.6); wall(a - 0.25, z + 1.6, a + 0.25, z + F); } else wall(a - 0.25, z - F, a + 0.25, z + F);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) world.add(x + sx * 4.9 - 1.1, y, z + sz * 4.9 - 1.1, x + sx * 4.9 + 1.1, y + 11, z + sz * 4.9 + 1.1);
  }
  for (const s of [-1, 1]) world.add(s * 4.5 - 1.15, -20, -1.15, s * 4.5 + 1.15, 20, 1.15);
  for (const [x, z] of PINNACLES) world.add(x - 0.42, -1, z - 0.42, x + 0.42, 6, z + 0.42);
  return world;
}

function masonry(kit: Kit): THREE.Object3D[] {
  const rails: THREE.Matrix4[] = [], gates: THREE.Matrix4[] = [], bays: THREE.Matrix4[] = [], spans: THREE.Matrix4[] = [];
  for (const t of TOWERS) for (const [side, dx, dz, turn] of [['s', 0, 1, 0], ['e', 1, 0, Math.PI / 2], ['n', 0, -1, Math.PI], ['w', -1, 0, -Math.PI / 2]] as const)
    (t.open.includes(side) ? gates : rails).push(place(t.x + dx * (FLOOR - 0.25), t.y, t.z + dz * (FLOOR - 0.25), turn));
  for (const g of RIDGES) {
    const x = g.axis === 'x', at = (t: number, side: number) => (x ? [t, g.at + side] : [g.at - side, t]) as [number, number];
    if (g.body === 'roof') {
      // church walls under the eaves, both sides
      for (let t = g.from + 4; t <= g.to - 3; t += 8) for (const s of [-1, 1]) {
        const [px, pz] = at(t, s * 9.4);
        bays.push(place(px, Math.min(g.y0, g.y1) - 17, pz, (x ? 0 : -Math.PI / 2) + (s < 0 ? Math.PI : 0)));
      }
    } else {
      const n = Math.max(1, Math.round((g.to - g.from) / 9)), w = (g.to - g.from) / n;
      for (let i = 0; i < n; i++) {
        const [px, pz] = at(g.from + w * i, 0), y = g.y0 + ((g.y1 - g.y0) * i) / n, y1 = g.y0 + ((g.y1 - g.y0) * (i + 1)) / n;
        spans.push(place(px, Math.min(y, y1), pz, x ? 0 : -Math.PI / 2, w / 9, 1, Math.min(1, g.w / 1.9)));
      }
    }
  }
  return [
    kit.copies('spire', TOWERS.map((t) => place(t.x, t.y + 12, t.z, 0, 1, t.height / 40, 1))), kit.copies('belfry', TOWERS.map((t) => place(t.x, t.y, t.z))), kit.copies('base', TOWERS.map((t) => place(t.x, t.y, t.z))),
    kit.copies('rail', rails), kit.copies('gate', gates), kit.copies('bay', bays), kit.copies('span', spans),
    kit.copies('turret', [-1, 1].map((s) => place(s * 4.5, 0, 0))), kit.copies('pinnacle', PINNACLES.map(([x, z]) => place(x, 0, z))),
    kit.part('paths'), kit.part('snow'), kit.part('roofs'), kit.part('court'), kit.part('field'),
  ];
}

export interface Bell { group: THREE.Group; swing: number; speed: number; rung: boolean }
export function buildBells(scene: THREE.Scene, kit: Kit): Bell[] {
  return TOWERS.map((t) => {
    const group = new THREE.Group();
    group.add(kit.part('bell'));
    group.scale.setScalar(0.95 + (60 - t.note) * 0.035);
    group.position.set(t.x, t.y + 7.1, t.z);
    scene.add(group);
    return { group, swing: 0, speed: 0, rung: false };
  });
}

/** Gabled houses without number, and the steeples that stand among them. Near ones have windows and dormers. */
function city(kit: Kit): THREE.Object3D[] {
  const dice = rng(1905), out: THREE.Object3D[] = [], q = new THREE.Quaternion();
  const keep = (x: number, z: number, r: number) => TOWERS.some((t) => Math.abs(x - t.x) < 11 + r && Math.abs(z - t.z) < 11 + r) || (Math.hypot(Math.abs(x) - 4, z) < 6 + r)
    || (x > COURT.x0 - 18 - r && x < 0 && z > -15 - r && z < 62 + r)
    || RIDGES.some((g) => { const w = (g.body === 'roof' ? 14 : 3) + r, [a, b] = g.axis === 'x' ? [x, z] : [z, x]; return a > g.from - r && a < g.to + r && Math.abs(b - g.at) < w; });
  const homes: THREE.Matrix4[] = [], tall: THREE.Matrix4[] = [], kinds: THREE.Matrix4[][] = [[], [], [], []], spires: THREE.Matrix4[][] = [[], []];
  const small = new THREE.Matrix4().makeScale(1 / 11, 1 / 13, 1 / 18);
  for (let i = -46; i <= 46; i++) for (let j = -46; j <= 46; j++) {
    const x = i * 17 + (dice() - 0.5) * 9, z = j * 17 + 30 + (dice() - 0.5) * 9, a = dice(), b = dice(), c = dice(), d = dice(), far = Math.hypot(x, z - 30);
    if (far > 780 || keep(x, z, 7)) continue;
    // streets bend: neighbouring houses share a direction
    const turn = Math.floor(fbm(x / 130 + 20, z / 130 + 20, 2, 4) * 9) * 0.42 + (b > 0.7 ? Math.PI / 2 : 0) + (c - 0.5) * 0.12;
    q.setFromAxisAngle(UP, turn);
    const home = new THREE.Matrix4().compose(new THREE.Vector3(x, STREET, z), q, new THREE.Vector3(9 + a * 5, 9 + b * 9 + (d > 0.93 ? 9 : 0), 14 + c * 9));
    homes.push(home);
    if (far < 210) kinds[(i * 7 + j * 3 + 999) % 3].push(home.clone().multiply(small)); else kinds[3].push(home);
    if (d < 0.13) { const t = new THREE.Matrix4().compose(new THREE.Vector3(x + 6, STREET, z + 4), q, new THREE.Vector3(1, 1, 1).multiplyScalar(0.62 + a * a * 0.95)); tall.push(t); spires[far < 260 ? 0 : 1].push(t); }
  }
  kinds.forEach((list, i) => out.push(kit.copies(`house${i}`, list)));
  spires.forEach((list, i) => out.push(kit.copies(`steeple${i}`, list)));

  // windows and lanterns that answer the bells, a fifth of them each time
  const pos: number[] = [], turnOn: number[] = [];
  tall.forEach((t, i) => { const p = new THREE.Vector3(0, 24, 3.3).applyMatrix4(t); if (Math.hypot(p.x, p.z) < 420) { pos.push(p.x, p.y, p.z); turnOn.push(i % 5); } });
  for (let i = 0; i < homes.length; i += 3) { const p = new THREE.Vector3(0.3, 0.7, 0.53).applyMatrix4(homes[i]); if (Math.hypot(p.x, p.z) < 330) { pos.push(p.x, p.y, p.z); turnOn.push(dice() * 5); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aOn', new THREE.Float32BufferAttribute(turnOn, 1));
  const lights = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute float aOn; varying float vA; uniform float uLit, uFog, uTime;
      void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; float d = length(v.xyz);
        vA = clamp((uLit - aOn) * 2.0, 0.0, 1.0) * exp(-pow(d * uFog, 1.6) * 0.3) * (0.9 + 0.1 * sin(uTime * 3.0 + aOn * 50.0)); gl_PointSize = clamp(1500.0 / d, 3.0, 26.0); }`,
    fragmentShader: /* glsl */ `varying float vA; uniform float uDawn; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(mix(vec3(0.9), vec3(1.0, 0.78, 0.45), uDawn) * vA * (smoothstep(0.4, 0.15, d) + 0.3 * pow(max(0.0, 1.0 - d), 2.0)), 1.0); }`,
  }));
  lights.frustumCulled = false;
  out.push(lights);
  return out;
}

export function buildCathedral(kit: Kit): { world: BoxWorld; objects: THREE.Object3D[] } {
  return { world: footing(), objects: [...masonry(kit), ...city(kit)] };
}

/* ---------------- the man ---------------- */

export class Man {
  readonly group = new THREE.Group();
  /** Direction he faces. */
  yaw = 0;
  private legs: THREE.Object3D[] = [];
  private cloak: THREE.Object3D;
  private head: THREE.Object3D;
  private phase = 0;
  private stride = 0;
  /** Called whenever a foot comes down: -1 left, 1 right. */
  onStep: ((side: number) => void) | null = null;

  constructor(kit: Kit) {
    for (const s of [-1, 1]) { const l = kit.part('leg'); l.position.set(s * 0.1, 0.88, 0); this.legs.push(l); this.group.add(l); }
    this.cloak = kit.part('cloak');
    this.head = kit.part('head');
    this.group.add(this.cloak, this.head);
  }

  update(dt: number, time: number, pos: THREE.Vector3, vx: number, vz: number, ground: boolean): void {
    const v = Math.hypot(vx, vz), k = 1 - Math.exp(-9 * dt);
    if (v > 0.4) { const want = Math.atan2(-vx, -vz), gap = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); this.yaw += gap * k; }
    this.stride += ((ground ? Math.min(1, v / 3) : 0.7) - this.stride) * k;
    const was = Math.floor(this.phase / Math.PI);
    if (ground) this.phase += dt * v * (v > 4 ? 2.7 : 4);
    const now = Math.floor(this.phase / Math.PI);
    if (now !== was) this.onStep?.(now % 2 ? 1 : -1);
    const s = Math.sin(this.phase);
    this.legs[0].rotation.x = s * 0.5 * this.stride;
    this.legs[1].rotation.x = -s * 0.5 * this.stride;
    this.cloak.rotation.set(-0.06 * this.stride, s * 0.05 * this.stride, 0);
    // the cloak trails behind him as he goes
    U.uDrag.value.set(vx * -0.05, vz * -0.05);
    this.head.rotation.y = Math.sin(time * 0.23) * 0.35 * (1 - this.stride);
    this.group.position.set(pos.x, pos.y + 0.03 + Math.abs(Math.cos(this.phase)) * 0.035 * this.stride, pos.z);
    this.group.rotation.y = this.yaw;
  }
}

/* ---------------- the court ---------------- */

interface Soul { door: readonly [number, number]; /** Where they stand in the end. */ x: number; z: number; /** The bell that calls them out. */ bell: number; wait: number; walked: number; long: number; yaw: number; size: number }

/** People in cloaks who come out when a bell rings. One of them was there all along, walking to and fro. */
export class Crowd {
  readonly group = new THREE.Group();
  private souls: Soul[] = [];
  private mesh: THREE.InstancedMesh;
  private tracks: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private called = 0;
  private alone = { t: 0, x: -44, z: 32, yaw: 0, still: 0 };
  /** What they turn to: the bell that rang last. */
  private to = new THREE.Vector2(0, 56);

  constructor(kit: Kit) {
    const dice = rng(41);
    for (let i = 0; i < 60; i++) {
      const bell = i % 5, door = DOORS[(i * 5 + bell) % DOORS.length];
      // loose rings around the middle, nobody closer than a step or two
      let x = 0, z = 0;
      for (let k = 0; k < 40; k++) {
        const a = dice() * Math.PI * 2, r = 4 + 12 * Math.sqrt(dice());
        x = -31 + Math.sin(a) * r * 1.15; z = 24 + Math.cos(a) * r;
        if (Math.hypot(x + 24, z - 14) > 3 && this.souls.every((s) => Math.hypot(s.x - x, s.z - z) > 1.7)) break;
      }
      this.souls.push({ door, x, z, bell, wait: 2 + dice() * 14, walked: 0, long: Math.hypot(x - door[0], z - door[1]), yaw: 0, size: 0.92 + dice() * 0.16 });
    }
    this.mesh = kit.many('monk', 61);
    this.tracks = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `varying vec2 vP; varying vec3 vW; void main() { float l = length(instanceMatrix[2].xyz); vP = vec2(position.x, position.z * l); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vW; ${AIR} void main() { float row = floor(vP.y / 0.36), s = mod(row, 2.0) * 2.0 - 1.0; vec2 q = vec2(vP.x - s * 0.12 - 0.05 * sin(row * 2.3), (fract(vP.y / 0.36) - 0.5) * 0.36); float e = length(q / vec2(0.075, 0.15));
        float a = smoothstep(1.15, 0.75, e) * 0.55 + 0.16 * smoothstep(0.31, 0.1, abs(vP.x)); vec3 d = vW - cameraPosition; float l = length(d); gl_FragColor = vec4(mix(vec3(0.2), air(d / l), fogAt(l)), a); }`,
    }), 61);
    this.mesh.frustumCulled = this.tracks.frustumCulled = false;
    this.group.add(this.mesh, this.tracks);
  }

  reset(): void { this.called = 0; for (const s of this.souls) { s.walked = 0; s.wait = 2 + ((s.size * 977) % 14); } Object.assign(this.alone, { t: 0, still: 0 }); }
  /** A bell has rung. `nth` counts the bells that have been woken. */
  call(nth: number, x: number, z: number): void { this.called = nth; this.to.set(x, z); this.alone.still = 16; }

  update(dt: number, time: number): void {
    const y = COURT.y + 0.06;
    const put = (i: number, x: number, z: number, yaw: number, size: number, step: number) => this.mesh.setMatrixAt(i, this.m.makeRotationY(yaw).scale(new THREE.Vector3(size, size, size)).setPosition(x, y + step, z));
    this.souls.forEach((s, i) => {
      if (s.bell < this.called && s.walked < s.long) { if (s.wait > 0) s.wait -= dt; else s.walked = Math.min(s.long, s.walked + dt * 1.25); }
      const k = s.walked / s.long, x = s.door[0] + (s.x - s.door[0]) * k, z = s.door[1] + (s.z - s.door[1]) * k, going = k > 0 && k < 1;
      const want = going ? Math.atan2(s.door[0] - s.x, s.door[1] - s.z) : Math.atan2(x - this.to.x, z - this.to.y);
      s.yaw += Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw)) * (1 - Math.exp(-2 * dt));
      put(i, x, z, s.yaw, k > 0 ? s.size : 0, going ? Math.abs(Math.sin(time * 4.4 + i)) * 0.05 : 0);
      this.tracks.setMatrixAt(i, this.m.compose(new THREE.Vector3(s.door[0], y + 0.16, s.door[1]), new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(s.x - s.door[0], s.z - s.door[1])), new THREE.Vector3(1, 1, Math.max(0.001, s.walked))));
    });
    // the one who was already here
    const a = this.alone, ax = -46, az = 33, bx = -16, bz = 17, far = Math.hypot(bx - ax, bz - az);
    if (a.still > 0) a.still -= dt; else a.t += (dt * 0.95) / far;
    const f = a.t % 2, k = f < 1 ? f : 2 - f, want = a.still > 0 ? Math.atan2(a.x - this.to.x, a.z - this.to.y) : Math.atan2(ax - bx, az - bz) + (f < 1 ? 0 : Math.PI);
    a.x = ax + (bx - ax) * k; a.z = az + (bz - az) * k;
    a.yaw += Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)) * (1 - Math.exp(-2 * dt));
    put(60, a.x, a.z, a.yaw, 1.04, a.still > 0 ? 0 : Math.abs(Math.sin(time * 4)) * 0.05);
    this.tracks.setMatrixAt(60, this.m.compose(new THREE.Vector3(ax, y + 0.16, az), new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(bx - ax, bz - az)), new THREE.Vector3(1, 1, Math.max(0.001, a.t < 1 ? k * far : far))));
    this.mesh.instanceMatrix.needsUpdate = this.tracks.instanceMatrix.needsUpdate = true;
  }
  get out(): number { return this.souls.filter((s) => s.walked > 0).length; }
}

/** Crows around the towers. A bell sends them up; they come back. */
export class Crows {
  readonly mesh: THREE.InstancedMesh;
  private stir = 0;
  private uniforms = { ...U, uStir: { value: 0 }, uHome: { value: new THREE.Vector3() } };
  constructor() {
    const g = new THREE.BufferGeometry();
    // body, then two wings whose tips flap
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.3, 0.07, 0, 0.25, -0.07, 0, 0.25, 0.04, 0, -0.12, 0.62, 0, 0.1, 0.04, 0, 0.16, -0.04, 0, -0.12, -0.04, 0, 0.16, -0.62, 0, 0.1], 3));
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `varying vec3 vE; uniform float uStir; uniform vec3 uHome; uniform float uTime;
        void main() {
          float i = float(gl_InstanceID), h = fract(i * 0.618), k = fract(i * 0.381), sp = (0.16 + 0.1 * k) * (h > 0.5 ? 1.0 : -1.0);
          float a = uTime * sp + i * 2.4 + uStir * sp * 6.0, r = 11.0 + 26.0 * k + uStir * 26.0;
          vec3 c = uHome + vec3(sin(a) * r, 15.0 + 22.0 * h + sin(uTime * 0.4 + i) * 2.5 + uStir * 12.0, cos(a) * r);
          float w = -a + (sp > 0.0 ? -1.5708 : 1.5708) * -1.0;
          vec3 p = position * 1.25; p.y += abs(p.x) * sin(uTime * (7.0 + 4.0 * k) + i) * (0.35 + 0.5 * uStir);
          float cs = cos(w), sn = sin(w); p.xz = vec2(p.x * cs - p.z * sn, p.x * sn + p.z * cs);
          vE = c + p - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(c + p, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec3 vE; ${AIR} void main() { float d = length(vE); gl_FragColor = vec4(mix(vec3(0.02), air(vE / d), fogAt(d)), 1.0); }`,
    }), 46);
    this.mesh.frustumCulled = false;
  }
  startle(): void { this.stir = 1; }
  update(dt: number, home: THREE.Vector3): void {
    this.stir *= Math.exp(-0.16 * dt);
    this.uniforms.uStir.value += (this.stir - this.uniforms.uStir.value) * (1 - Math.exp(-1.6 * dt));
    this.uniforms.uHome.value.lerp(home, 1 - Math.exp(-0.25 * dt));
  }
}
