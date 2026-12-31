import * as THREE from 'three';
import { rng } from '../../core/noise';
import { carGeometry, saucerGeometry } from './craft';
import { BEND, U, inkMaterial } from './ink';
import { LOW } from './layout';
import type { CityWorld } from './world';

/** Streams of cars and saucers on fixed lanes, which rise by themselves over whatever stands in the way. */

interface Lane { pts: THREE.Vector3[]; length: number }
interface Rider { lane: Lane; at: number; speed: number; side: number; lift: number; dodge: number }
type P3 = [number, number, number];

const loop = (x0: number, z0: number, x1: number, z1: number, y: number): P3[] => {
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, c = 0.16, w = (x1 - x0) * c, d = (z1 - z0) * c;
  return [[x0 + w, y, z0], [mx, y, z0], [x1 - w, y, z0], [x1, y, z0 + d], [x1, y, mz], [x1, y, z1 - d], [x1 - w, y, z1], [mx, y, z1], [x0 + w, y, z1], [x0, y, z1 - d], [x0, y, mz], [x0, y, z0 + d]];
};
/** Up one side of the causeway and down the other. */
const along = (x: number, y: number): P3[] => [[x, y, 900], [x, y, 300], [x, y, -600], [x, y, -1500], [x, y, -2300], [0, y + 12, -2450], [-x, y, -2300], [-x, y, -1500], [-x, y, -600], [-x, y, 300], [-x, y, 900], [0, y + 12, 980]];

const LANES: [P3[], number, number, 'car' | 'saucer'][] = [
  [along(15, 90), 54, 34, 'car'],
  [along(24, 104), 40, 48, 'car'],
  [[[-1500, 94, 14], [-600, 94, 14], [0, 96, 14], [600, 94, 14], [1500, 94, 14], [1600, 100, 0], [1500, 94, -14], [600, 94, -14], [0, 96, -14], [-600, 94, -14], [-1500, 94, -14], [-1600, 100, 0]], 48, 30, 'car'],
  [loop(LOW.x - 60, LOW.z - 430, LOW.x + 330, LOW.z + 210, 56), 26, 22, 'car'],
  [loop(LOW.x - 190, LOW.z - 180, LOW.x + 260, LOW.z - 66, 34), 16, 17, 'car'],
  [loop(-1300, -1900, 1200, 760, 230), 46, 52, 'car'],
  [loop(-520, -1150, 640, 300, 170), 34, 38, 'car'],
  [loop(-760, -900, 520, 620, 300), 9, 16, 'saucer'],
  [loop(LOW.x - 160, LOW.z - 520, LOW.x + 520, LOW.z + 40, 135), 7, 11, 'saucer'],
  [loop(-1500, -2100, 1400, 300, 430), 12, 24, 'saucer'],
];

export class Traffic {
  readonly objects: THREE.Object3D[] = [];
  private riders: { car: Rider[]; saucer: Rider[] } = { car: [], saucer: [] };
  private meshes: { car: THREE.InstancedMesh; saucer: THREE.InstancedMesh };
  private lamps: THREE.BufferAttribute;
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private r = new THREE.Matrix4();

  constructor(world: CityWorld) {
    const dice = rng(12);
    for (const [corners, count, speed, kind] of LANES) {
      const lane = this.lane(world, corners);
      for (let i = 0; i < count; i++) this.riders[kind].push({ lane, at: ((i + dice() * 0.8) / count) * lane.length, speed: speed * (0.96 + dice() * 0.08), side: (dice() - 0.5) * 5, lift: (dice() - 0.5) * 4, dodge: 0 });
    }
    const make = (g: THREE.BufferGeometry, n: number, scale: number) => {
      const m = new THREE.InstancedMesh(g.scale(scale, scale, scale), inkMaterial, n);
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.objects.push(m);
      return m;
    };
    this.meshes = { car: make(carGeometry(0.1), this.riders.car.length, 1.15), saucer: make(saucerGeometry(0.1), this.riders.saucer.length, 2.6) };

    // two lamps each, never smaller than a dot, so that traffic glitters in the distance
    const n = (this.riders.car.length + this.riders.saucer.length) * 2, tint = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) (i % 2 ? [1, 0.3, 0.16] : [1, 0.96, 0.82]).forEach((v, k) => (tint[i * 3 + k] = v));
    const g = new THREE.BufferGeometry();
    this.lamps = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.lamps);
    g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    const p = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec3 color; varying vec3 vC; ${BEND}
        void main() { vC = color; gl_Position = bent(position); gl_PointSize = clamp(1300.0 / gl_Position.w, 1.8, 26.0); }`,
      fragmentShader: /* glsl */ `varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * (smoothstep(0.55, 0.35, d) + 0.35 * max(0.0, 1.0 - d)), 1.0); }`,
    }));
    p.frustumCulled = false;
    this.objects.push(p);
    this.update(0, null);
  }

  private lane(world: CityWorld, corners: P3[]): Lane {
    const curve = new THREE.CatmullRomCurve3(corners.map((c) => new THREE.Vector3(...c)), true, 'catmullrom', 0.5);
    const length = curve.getLength(), n = Math.ceil(length / 12), pts = curve.getSpacedPoints(n).slice(0, n);
    let need = pts.map((p) => {
      let y = p.y;
      for (let a = 0; a < 9; a++) {
        const r = a ? 9 : 0, x = p.x + Math.sin(a * 0.785) * r, z = p.z + Math.cos(a * 0.785) * r;
        // raised only where the way at this height is really shut
        for (let k = 0; k < 60 && [-5, 0, 5].some((d) => world.blocked(x, y + d, z)); k++) y += 10;
      }
      return y;
    });
    const wide = need.map((_, i) => { let m = 0; for (let k = -6; k <= 6; k++) m = Math.max(m, need[(i + k + n) % n]); return m; });
    for (let pass = 0; pass < 3; pass++) need = wide.map((_, i) => { let t = 0; for (let k = -2; k <= 2; k++) t += (pass ? need : wide)[(i + k + n) % n]; return t / 5; });
    pts.forEach((p, i) => (p.y = need[i]));
    return { pts, length: n };
  }

  /** `avoid`: the craft you fly; the others make way. */
  update(dt: number, avoid: THREE.Vector3 | null): void {
    const { a, b, dir, m, r } = this;
    let k = 0;
    for (const kind of ['car', 'saucer'] as const) {
      const mesh = this.meshes[kind], long = kind === 'car' ? 3 : 9;
      this.riders[kind].forEach((c, i) => {
        const n = c.lane.length;
        c.at = (c.at % n + n) % n;
        const j = Math.floor(c.at), f = c.at - j, p = c.lane.pts, p0 = p[j], p1 = p[(j + 1) % n], p2 = p[(j + 2) % n];
        const step = p0.distanceTo(p1) || 1;
        c.at += (c.speed * dt) / step;
        a.lerpVectors(p0, p1, f);
        dir.subVectors(p1, p0).lerp(b.subVectors(p2, p1), f).normalize();
        const h = Math.hypot(dir.x, dir.z) || 1, rx = -dir.z / h, rz = dir.x / h;
        a.x += rx * c.side; a.z += rz * c.side; a.y += c.lift + c.dodge;
        const close = avoid && a.distanceToSquared(avoid) < 22 * 22;
        c.dodge += ((close ? (avoid!.y > a.y ? -9 : 9) : 0) - c.dodge) * (1 - Math.exp(-(close ? 3 : 0.8) * dt));
        const yaw = Math.atan2(-dir.x, -dir.z), was = Math.atan2(p0.x - p1.x, p0.z - p1.z), next = Math.atan2(p1.x - p2.x, p1.z - p2.z);
        const turn = Math.atan2(Math.sin(next - was), Math.cos(next - was));
        m.makeRotationY(yaw).multiply(r.makeRotationX(Math.asin(Math.max(-1, Math.min(1, dir.y))))).multiply(r.makeRotationZ(turn * 1.6)).setPosition(a);
        mesh.setMatrixAt(i, m);
        this.lamps.setXYZ(k++, a.x + dir.x * long, a.y + dir.y * long, a.z + dir.z * long);
        this.lamps.setXYZ(k++, a.x - dir.x * long, a.y - dir.y * long, a.z - dir.z * long);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.lamps.needsUpdate = true;
  }
}
