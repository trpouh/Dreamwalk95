import * as THREE from 'three';
import { U } from './look';

/** White birds. Each group sits on a place, or is on its way to another one, or circles. */
interface Bird { p: THREE.Vector3; v: THREE.Vector3; seat: THREE.Vector3; phase: number; wait: number; sits: number }
export class Flock {
  readonly birds: Bird[];
  constructor(n: number, first: number, private place: THREE.Vector3, private spread: THREE.Vector3, public circles = false, public ledge = 0) {
    this.birds = Array.from({ length: n }, (_, i) => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), seat: new THREE.Vector3(), phase: (first + i) * 2.399, wait: 0, sits: 0 }));
    this.home(place, true);
  }
  /** New place to be. `now`: they are already there. */
  home(place: THREE.Vector3, now = false): void {
    this.place = place;
    this.birds.forEach((b, i) => {
      const a = b.phase, n = this.birds.length;
      // most on the nearest ledge, a few on the one below
      const low = this.ledge && i % 5 > 1, u = (i + 0.5 + 0.45 * Math.sin(a * 9)) / n * 2 - 1;
      b.seat.set(place.x + this.spread.x * (low ? 1.5 : 1) * u, place.y - (low ? this.ledge : this.spread.y * u * u), place.z + this.spread.z * (low ? 1.6 : Math.cos(a)));
      b.wait = now ? 0 : 0.1 + 0.9 * Math.abs(Math.sin(a * 5));
      if (now) { b.p.copy(b.seat); b.v.set(0, 0, 0); b.sits = this.circles ? 0 : 1; }
    });
  }
  update(dt: number, t: number): void {
    for (const b of this.birds) {
      if (b.wait > 0) { b.wait -= dt; if (b.wait <= 0) { b.sits = 0; b.v.set(Math.sin(b.phase * 7) * 3, 5, 1 + Math.cos(b.phase)); } continue; }
      if (b.sits) continue;
      if (this.circles) { const w = t * 0.13 + b.phase * 0.35; AIM.set(this.place.x + this.spread.x * Math.cos(w) + 4 * Math.sin(b.phase * 3), this.place.y + this.spread.y * Math.sin(w * 1.7 + b.phase) , this.place.z + this.spread.z * Math.sin(w)); }
      else { AIM.copy(b.seat); const far = Math.hypot(AIM.x - b.p.x, AIM.z - b.p.z); AIM.y += Math.min(14, far * 0.35); if (far < 0.7 && Math.abs(b.p.y - b.seat.y) < 0.7) { b.p.copy(b.seat); b.v.set(0, 0, 0); b.sits = 1; continue; } }
      AIM.sub(b.p); const l = AIM.length(), speed = this.circles ? 7 : Math.min(11, 1.4 + l * 1.1); AIM.multiplyScalar(speed / (l + 1e-4));
      b.v.addScaledVector(AIM.sub(b.v), Math.min(1, dt * 1.7)); b.v.y += Math.sin(t * 2 + b.phase) * dt * 1.5; b.p.addScaledVector(b.v, dt);
    }
  }
}
const AIM = new THREE.Vector3();

export class Birds {
  readonly mesh: THREE.InstancedMesh;
  private flap: THREE.InstancedBufferAttribute;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3(1, 1, 1).multiplyScalar(0.72);
  constructor(readonly flocks: readonly Flock[]) {
    const n = flocks.reduce((a, k) => a + k.birds.length, 0), g = new THREE.BufferGeometry();
    // body, tail, two wings of two parts; x forward; the last number is how far out on the wing
    const v: number[] = [], w: number[] = [], tri = (...a: [number, number, number, number][]) => a.forEach(([x, y, z, o]) => { v.push(x, y, z); w.push(o); });
    tri([0.34, 0.02, 0, 0], [0, 0.07, 0, 0], [0, -0.06, 0, 0], [0, 0.07, 0, 0], [-0.34, 0, 0, 0], [0, -0.06, 0, 0], [-0.25, 0, 0, 0], [-0.44, 0.02, 0.08, 0], [-0.44, 0.02, -0.08, 0]);
    for (const s of [-1, 1]) tri([0.13, 0.03, 0, 0], [0.10, 0.03, s * 0.34, 0.5], [-0.12, 0.03, 0, 0], [0.10, 0.03, s * 0.34, 0.5], [-0.14, 0.03, s * 0.30, 0.45], [-0.12, 0.03, 0, 0], [0.10, 0.03, s * 0.34, 0.5], [-0.12, 0.03, s * 0.74, 1], [-0.14, 0.03, s * 0.30, 0.45]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(w, 1));
    this.flap = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('aFlap', this.flap);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: U,
      vertexShader: 'attribute float aOut; attribute vec2 aFlap; varying float vL; void main() { vec3 p = position; float s = sin(aFlap.x - aOut * 0.9); p.y += aOut * 0.48 * s * aFlap.y; p.y = mix(p.y * 2.3 + 0.13, p.y, aFlap.y); p.z *= mix(0.16, 1.0 - 0.25 * abs(s), aFlap.y); vL = 0.74 + 0.26 * s * aOut; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0); }',
      fragmentShader: 'varying float vL; uniform float uDay; void main() { gl_FragColor = vec4(vec3(0.90, 0.90, 0.85) * vL * (1.0 + 0.1 * uDay), 1.0); }',
    }), n);
    this.mesh.frustumCulled = false;
  }
  update(dt: number, t: number): void {
    let i = 0;
    for (const f of this.flocks) {
      f.update(dt, t);
      for (const b of f.birds) {
        const fly = b.sits || b.wait > 0 ? 0 : 1, yaw = fly ? Math.atan2(-b.v.z, b.v.x) : Math.sin(b.phase) > 0 ? 0.3 : Math.PI - 0.3;
        this.e.set(0, yaw, fly * Math.max(-0.5, Math.min(0.6, b.v.y * 0.08)));
        this.mesh.setMatrixAt(i, this.m.compose(b.p, this.q.setFromEuler(this.e), this.s));
        this.flap.setXY(i, t * (9 + Math.sin(b.phase)) + b.phase, fly * (Math.sin(t * 0.7 + b.phase * 2) > 0.75 ? 0.35 : 1));
        i++;
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.flap.needsUpdate = true;
  }
}
