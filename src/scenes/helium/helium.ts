import * as THREE from 'three';
import { rng } from '../../core/noise';
import { BEND, U } from './ink';
import { CLOUDS, STATIONS } from './layout';

/** Where helium comes from: the halos of the pump towers, and thin clouds of it out in space. Also the gauge. */

const PUFFS = 90, REACH = 95;

export class Clouds {
  readonly points: THREE.Points;
  /** How much is left in each, 0..1; it gathers again with time. */
  readonly left = CLOUDS.map(() => 1);
  private amount: THREE.BufferAttribute;

  constructor() {
    const dice = rng(4), pos: number[] = [], seed: number[] = [];
    for (const c of CLOUDS) {
      const turn = dice() * 6;
      for (let i = 0; i < PUFFS; i++) {
        // a loose spiral, thicker in the middle
        const r = Math.pow(dice(), 0.7) * REACH, a = turn + r * 0.025 + Math.floor(dice() * 2) * Math.PI + (dice() - 0.5) * 1.1;
        pos.push(c.x + Math.sin(a) * r, c.y + (dice() - 0.5) * 26 * (1.2 - r / REACH), c.z + Math.cos(a) * r * 0.8);
        seed.push(dice());
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    this.amount = new THREE.BufferAttribute(new Float32Array(CLOUDS.length * PUFFS).fill(1), 1);
    g.setAttribute('aLeft', this.amount);
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSeed, aLeft; varying float vA, vS; uniform float uTime; ${BEND}
        void main() {
          vec3 p = position + vec3(sin(uTime * 0.13 + aSeed * 40.0), sin(uTime * 0.17 + aSeed * 70.0), cos(uTime * 0.11 + aSeed * 20.0)) * 5.0;
          gl_Position = bent(p);
          float grain = step(0.55, aSeed);
          gl_PointSize = clamp(mix(34000.0, 2600.0, grain) * (0.5 + aSeed * 0.5) / max(gl_Position.w, 1.0), 2.0, 420.0);
          vS = aSeed;
          // no blobs right in front of the camera
          vA = aLeft * mix(0.075, 0.8, grain) * smoothstep(6.0, 45.0, gl_Position.w);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA, vS;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0, a = vS > 0.55 ? smoothstep(1.0, 0.1, d) * smoothstep(1.0, 0.5, d) : pow(max(0.0, 1.0 - d), 1.5);
          gl_FragColor = vec4(mix(vec3(0.42, 0.36, 1.0), vec3(0.45, 0.92, 1.0), fract(vS * 7.0)) * a * vA, 1.0);
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  reset(): void { this.left.fill(1); }

  /** Which cloud is this in? -1 for none. */
  at(p: THREE.Vector3): number {
    return CLOUDS.findIndex((c) => Math.hypot(p.x - c.x, p.z - c.z) < REACH && Math.abs(p.y - c.y) < 34);
  }

  update(dt: number): void {
    this.left.forEach((v, i) => {
      this.left[i] = Math.min(1, v + dt / 90);
      for (let k = 0; k < PUFFS; k++) this.amount.setX(i * PUFFS + k, this.left[i]);
    });
    this.amount.needsUpdate = true;
  }
}

/** The pump whose halo this is inside of, or -1. */
export function pumpAt(p: THREE.Vector3): number {
  return STATIONS.findIndex((s) => Math.hypot(p.x - s.x, p.z - s.z) < 15 && p.y > s.y - 1 && p.y < s.y + 16);
}
export function nearestPump(p: THREE.Vector3): { x: number; y: number; z: number; distance: number } {
  let best = { x: 0, y: 0, z: 0, distance: Infinity };
  for (const s of STATIONS) { const distance = Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z); if (distance < best.distance) best = { x: s.x, y: s.y + 4, z: s.z, distance }; }
  return best;
}

/** The dashboard: tank, height and speed, and the way to the next pump when it matters. */
export class Gauge {
  readonly mesh: THREE.Mesh;
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private aspect = { value: 1 };
  private last = '';

  constructor() {
    this.canvas.width = 1024;
    this.canvas.height = 160;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { tMap: { value: this.texture }, uAspect: this.aspect },
      vertexShader: `varying vec2 vUv; uniform float uAspect; void main() { vUv = uv; float w = min(0.62, 0.92 * uAspect) / uAspect; gl_Position = vec4(position.x * w, -0.87 + position.y * w * uAspect * 0.15625, 0.0, 1.0); }`,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tMap; void main() { gl_FragColor = texture2D(tMap, vUv); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 100;
    this.mesh.visible = false;
  }

  draw(o: { fuel: number; speed: number; height: number; filling: boolean; bearing: number; distance: number; time: number; aspect: number }): void {
    this.aspect.value = o.aspect;
    const low = o.fuel < 0.3, blink = o.fuel < 0.12 && !o.filling && o.time % 0.8 < 0.35;
    const turn = Math.round(o.bearing * 12) / 12, bars = Math.ceil(o.fuel * 40 - 0.001);
    const state = [bars, Math.round(o.speed), Math.round(o.height), o.filling, blink, low ? turn : 0, low ? Math.round(o.distance / 5) : 0].join();
    if (state === this.last) return;
    this.last = state;
    const g = this.canvas.getContext('2d')!, cool = '#a9ecff', warn = '#ff7a4a';
    g.clearRect(0, 0, 1024, 160);
    g.fillStyle = 'rgba(6,8,16,0.62)';
    g.beginPath(); g.moveTo(34, 20); g.lineTo(990, 20); g.lineTo(1014, 140); g.lineTo(10, 140); g.closePath(); g.fill();
    g.font = 'bold 32px "Courier New", monospace';
    g.textBaseline = 'middle';
    g.fillStyle = low && !o.filling ? warn : cool;
    g.textAlign = 'left';
    g.fillText(o.filling ? 'FILLING' : bars ? 'HELIUM' : 'RESERVE', 50, 58);
    for (let i = 0; i < 40; i++) {
      g.globalAlpha = i < bars && !blink ? 1 : 0.18;
      g.fillRect(200 + i * 19, 40, 13, 36);
    }
    g.globalAlpha = 1;
    g.fillText(`${Math.round(o.speed * 3.6)} KM/H`, 50, 110);
    g.fillText(`ALT ${Math.round(o.height)} M`, 290, 110);
    if (low && !o.filling) {
      g.textAlign = 'right';
      g.fillText(`PUMP ${Math.round(o.distance / 5) * 5} M`, 890, 110);
      g.save();
      g.translate(938, 109);
      g.rotate(-turn);
      g.beginPath(); g.moveTo(0, -21); g.lineTo(15, 17); g.lineTo(0, 8); g.lineTo(-15, 17); g.closePath(); g.fill();
      g.restore();
    }
    this.texture.needsUpdate = true;
  }
}
