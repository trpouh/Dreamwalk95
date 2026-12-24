import * as THREE from 'three';
import { rng } from '../../core/noise';
import { DECK } from './layout';
import { shared } from './materials';

/** Things in the air: glossy soap bubbles you can pop, and butterflies. */

/* ---------------- bubbles ---------------- */

interface Bubble { p: THREE.Vector3; r: number; seed: number; rise: number; top: number; pop: number; grow: number }

/** Bubbles already hanging in the opening view: offset from the start, radius. */
const OPENING: readonly (readonly [number, number, number, number])[] = [
  [-4.6, 1.75, -5.6, 0.62], [5.1, 1.35, -5.6, 0.6], [-1.05, 0.62, -3.1, 0.42], [-5, 7.2, -11.5, 0.72], [6.6, 6.2, -12, 0.56], [2.2, 3.1, -15, 0.5],
];

export class Bubbles {
  readonly mesh: THREE.Mesh;
  /** Called when one bursts, with its radius. */
  onPop: ((radius: number) => void) | null = null;
  private list: Bubble[] = [];
  private at: THREE.InstancedBufferAttribute;
  private r = rng(8);

  constructor(private start: THREE.Vector3, count = 34) {
    for (let i = 0; i < count; i++) this.list.push({ p: new THREE.Vector3(), r: 0.3, seed: i * 1.7, rise: 0.2, top: 9, pop: 0, grow: 1 });
    this.reset();
    const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAt', this.at);
    geo.setAttribute('aPop', new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime },
      vertexShader: /* glsl */ `
        attribute vec4 aAt; attribute float aPop;
        uniform float uTime;
        varying vec2 vQ; varying float vPop, vSeed;
        void main() {
          vQ = position.xy; vPop = aPop; vSeed = aAt.w * 31.0;
          vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0);
          // a slow jelly wobble
          vec2 s = 1.0 + vec2(1.0, -1.0) * 0.025 * sin(uTime * 2.1 + vSeed);
          mv.xy += position.xy * aAt.w * s * (1.0 + aPop * 0.35);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying float vPop, vSeed;
        uniform float uTime;
        /** A soft-ended crescent hugging the rim. */
        float arc(float d, float ang, float mid, float reach, float radius, float thick) {
          float x = atan(sin(ang - mid), cos(ang - mid)) / reach;
          float w = thick * sqrt(max(0.0, 1.0 - x * x));
          return w > 0.0 ? 1.0 - smoothstep(w * 0.55, w + 0.012, abs(d - radius)) : 0.0;
        }
        void main() {
          float d = length(vQ), px = fwidth(d);
          if (d > 1.0) discard;
          float ang = atan(vQ.y, vQ.x);
          float rim = smoothstep(0.93, 0.975, d) * (1.0 - smoothstep(1.0 - px * 1.5, 1.0, d));
          float cap = arc(d, ang, 2.05, 1.05, 0.83, 0.115) * 0.92;
          float right = arc(d, ang, 0.32, 0.5, 0.85, 0.075) * 0.8;
          float low = arc(d, ang, -1.35, 0.85, 0.80, 0.13) * (0.25 + 0.5 * smoothstep(0.68, 0.95, d));
          float small = arc(d, ang, 3.75, 0.3, 0.80, 0.09) * 0.4;
          float white = max(max(cap, right), max(low, small));
          vec3 film = 0.5 + 0.5 * cos(6.28318 * (d * 1.4 + ang * 0.16 + uTime * 0.04 + vSeed + vec3(0.0, 0.33, 0.67)));
          float shell = pow(d, 5.0);
          vec3 c = mix(mix(vec3(0.75, 0.93, 1.0), film, 0.55), vec3(1.0), max(white, rim * 0.7));
          float a = max(white, max(rim * 0.85, shell * 0.30 + 0.035));
          a *= 1.0 - smoothstep(0.0, 1.0, vPop);
          if (vPop > 0.0) a *= smoothstep(vPop * 0.9, vPop * 0.9 + 0.1, d);
          gl_FragColor = vec4(c, a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  reset(): void {
    this.list.forEach((b, i) => {
      const o = OPENING[i];
      if (!o) { this.place(b, this.start, true); return; }
      b.p.set(this.start.x + o[0], DECK + o[1], this.start.z + o[2]);
      b.r = o[3]; b.rise = 0.05; b.top = 14; b.pop = 0; b.grow = 1;
    });
  }

  private place(b: Bubble, near: THREE.Vector3, anyHeight: boolean): void {
    const r = this.r, a = r() * Math.PI * 2, d = 7 + r() * 24;
    b.p.set(near.x + Math.cos(a) * d, DECK + 0.4 + (anyHeight ? r() * 8 : r() * 0.8), near.z + Math.sin(a) * d);
    b.r = 0.16 + r() ** 2 * 0.55;
    b.rise = 0.12 + r() * 0.25;
    b.top = 8 + r() * 9;
    b.pop = 0;
    b.grow = 0;
  }

  update(dt: number, t: number, camera: THREE.Camera, active: boolean): void {
    const c = camera.position, pop = this.mesh.geometry.attributes.aPop as THREE.InstancedBufferAttribute;
    this.list.forEach((b, i) => {
      if (b.pop > 0) {
        b.pop += dt * 6;
        if (b.pop >= 1) this.place(b, c, false);
      } else {
        b.grow = Math.min(1, b.grow + dt * 0.8);
        b.p.y += b.rise * dt;
        b.p.x += Math.sin(t * 0.5 + b.seed) * 0.14 * dt;
        b.p.z += Math.cos(t * 0.43 + b.seed * 2) * 0.14 * dt;
        const dx = b.p.x - c.x, dz = b.p.z - c.z, dy = Math.max(0, Math.abs(b.p.y - c.y + 0.6) - 0.7);
        if (active && Math.hypot(dx, dy, dz) < b.r + 0.4) { b.pop = 0.01; this.onPop?.(b.r); }
        else if (b.p.y > b.top || Math.hypot(dx, dz) > 38) { if (Math.hypot(dx, dz) > 38) this.place(b, c, true); else b.pop = 0.01; }
      }
      this.at.setXYZW(i, b.p.x, b.p.y, b.p.z, b.r * (1 - (1 - b.grow) ** 3));
      pop.setX(i, b.pop);
    });
    this.at.needsUpdate = pop.needsUpdate = true;
  }
}

/* ---------------- butterflies ---------------- */

/** One pair of right-hand wings, body along the left edge, head at the top. */
function wing(inner: string, outer: string): THREE.CanvasTexture {
  const n = 256, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const shapes = [
    // hind wing, then fore wing over it
    () => { g.moveTo(2, 128); g.bezierCurveTo(70, 118, 168, 138, 162, 182); g.bezierCurveTo(156, 232, 92, 256, 66, 238); g.bezierCurveTo(38, 220, 14, 170, 2, 138); },
    () => { g.moveTo(2, 120); g.bezierCurveTo(40, 52, 140, 4, 232, 10); g.bezierCurveTo(254, 14, 238, 52, 222, 84); g.bezierCurveTo(204, 134, 120, 152, 2, 132); },
  ];
  const veins = [[150, 178, 112, 226, 74, 234], [222, 22, 226, 74, 196, 114, 120, 138]];
  shapes.forEach((shape, i) => {
    g.save();
    g.beginPath(); shape(); g.closePath();
    const f = g.createRadialGradient(0, 128, 10, 0, 128, i ? 235 : 170);
    f.addColorStop(0, inner); f.addColorStop(0.72, outer); f.addColorStop(1, '#1a0d06');
    g.fillStyle = f;
    g.fill();
    g.clip();
    g.strokeStyle = 'rgba(25,10,4,0.75)';
    g.lineWidth = 2.5;
    for (let k = 0; k < veins[i].length; k += 2) { g.beginPath(); g.moveTo(2, 128); g.quadraticCurveTo(veins[i][k] * 0.5, 128 + (veins[i][k + 1] - 128) * 0.35, veins[i][k], veins[i][k + 1]); g.stroke(); }
    g.lineWidth = 17;
    g.strokeStyle = '#1c0e07';
    g.beginPath(); shape(); g.stroke();
    // pale dots along the dark margin
    g.fillStyle = 'rgba(255,245,215,0.95)';
    for (const [x, y] of i ? [[226, 26], [222, 48], [212, 74], [200, 96], [176, 118]] : [[156, 190], [140, 216], [114, 234], [86, 240]]) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); }
    g.restore();
  });
  return new THREE.CanvasTexture(c);
}

const PALETTES = [['#ffb347', '#ff5a0a'], ['#ffe45a', '#ffab08'], ['#4fd2ff', '#0a48f0']] as const;

/** Homes: position, colour, wingspan. The first three are in the opening view. */
export function butterflies(homes: readonly { x: number; y: number; z: number; color: number; span: number; roam?: number }[]): { group: THREE.Group; update(t: number): void } {
  const group = new THREE.Group();
  const mats = PALETTES.map(([a, b]) => new THREE.MeshBasicMaterial({ map: wing(a, b), alphaTest: 0.4, side: THREE.DoubleSide }));
  // wing plane: x outward from the body, head toward -z
  const right = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0).rotateX(-Math.PI / 2);
  const left = right.clone().scale(-1, 1, 1);
  const dark = new THREE.MeshBasicMaterial({ color: 0x1c100a });
  const body = new THREE.SphereGeometry(1, 8, 8).scale(0.045, 0.045, 0.32);
  const feeler = new THREE.CylinderGeometry(0.006, 0.006, 0.32, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.16);
  const flies = homes.map((h, i) => {
    const g = new THREE.Group(), tilt = new THREE.Group();
    const r = new THREE.Mesh(right, mats[h.color]), l = new THREE.Mesh(left, mats[h.color]);
    tilt.add(r, l, new THREE.Mesh(body, dark));
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(feeler, dark);
      f.position.z = -0.28;
      f.rotation.set(0.35, s * -0.4, 0);
      tilt.add(f);
    }
    tilt.scale.setScalar(h.span / 2);
    g.add(tilt);
    group.add(g);
    return { g, tilt, r, l, h, i };
  });
  const place = (h: (typeof homes)[number], i: number, t: number, out: THREE.Vector3) => {
    const q = h.roam ?? 2.2, s = i * 2.4;
    return out.set(
      h.x + Math.sin(t * 0.31 + s) * q + Math.sin(t * 0.83 + s) * q * 0.3,
      h.y + Math.sin(t * 0.62 + s * 2) * 0.35 * Math.min(1, q) + Math.sin(t * 3.1 + s) * 0.05,
      h.z + Math.cos(t * 0.27 + s) * q + Math.cos(t * 0.91 + s) * q * 0.3,
    );
  };
  const p = new THREE.Vector3(), next = new THREE.Vector3();
  return {
    group,
    update(t) {
      for (const f of flies) {
        place(f.h, f.i, t, p);
        place(f.h, f.i, t + 0.15, next);
        f.g.position.copy(p);
        f.g.rotation.y = Math.atan2(-(next.x - p.x), -(next.z - p.z));
        f.tilt.rotation.x = 0.75; // nose up, wings turned to the viewer
        // flap, flap, glide
        const beat = Math.sin(t * 0.9 + f.i * 1.9) > -0.35 ? 1 : 0.25;
        const a = 0.35 + Math.sin(t * 13 + f.i * 2.1) * 0.75 * beat;
        f.r.rotation.z = a;
        f.l.rotation.z = -a;
      }
    },
  };
}
