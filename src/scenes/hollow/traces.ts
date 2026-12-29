import * as THREE from 'three';
import { rng } from '../../core/noise';
import plan from './plan.json';
import { COMMON, shared } from './shading';
import { groundAt } from './world';

/** Marks the lost expedition left. They only show in lantern light. */

export interface Trace { x: number; y: number; z: number; text: string }

const s = plan.shrooms;
const toStart = Math.atan2(-s.near[0] + 3, -s.near[2] - 20);
const trunkR = s.near[5] * 1.16;
const [house] = [s.house];

export const TRACES: Trace[] = [
  { x: plan.camp[0] + 0.5, y: groundAt(plan.camp[0] + 0.5, plan.camp[1]) + 0.45, z: plan.camp[1], text: 'Day 3. The lights in the caps come on when we talk. We have started talking more.' },
  { x: plan.stakes[1][0], y: groundAt(plan.stakes[1][0], plan.stakes[1][1]) + 1.2, z: plan.stakes[1][1], text: 'It grew 4 m overnight, towards the lamp. Not towards us. Towards the lamp.' },
  { x: s.near[0] + Math.sin(toStart) * trunkR, y: groundAt(s.near[0], s.near[2]) + 1.5, z: s.near[2] + Math.cos(toStart) * trunkR, text: 'Ines sat in the dark for an hour. It came right up to Ines and stopped.' },
  { x: house[0], y: plan.deck.y + 0.95, z: house[2], text: 'A table laid for six. Someone built these houses for guests.' },
  { x: (plan.row[2][0] + plan.row[3][0]) / 2, y: groundAt(plan.row[2][0], plan.row[2][1]) + 0.8, z: plan.row[2][1], text: 'It isn\'t hunting. It wants to know who we are.' },
];
export const LAST = 'It remembers everyone who came.';

/** Hand-drawn signs: rings, tallies and arrows, a different one per cell. */
function signs(): THREE.CanvasTexture {
  const c = document.createElement('canvas'), n = 256;
  c.width = n * 5; c.height = n;
  const g = c.getContext('2d')!, r = rng(61);
  g.strokeStyle = g.fillStyle = '#fff';
  g.lineCap = 'round';
  const line = (...p: number[]) => {
    for (let pass = 0; pass < 2; pass++) {
      g.lineWidth = 5 - pass * 2;
      g.beginPath();
      for (let i = 0; i < p.length; i += 2) g.lineTo(p[i] + (r() - 0.5) * 5, p[i + 1] + (r() - 0.5) * 5);
      g.stroke();
    }
  };
  const ring = (x: number, y: number, q: number, gap = 0) => { const p: number[] = []; for (let a = gap; a < 6.4; a += 0.3) p.push(x + Math.cos(a) * q, y + Math.sin(a) * q); line(...p); };
  const cell = (k: number, fn: () => void) => { g.save(); g.translate(k * n, 0); fn(); g.restore(); };
  cell(0, () => { ring(128, 128, 78, 0.5); ring(128, 128, 30); for (let i = 0; i < 6; i++) { const a = i * 1.047; line(128 + Math.cos(a) * 44, 128 + Math.sin(a) * 44, 128 + Math.cos(a) * 64, 128 + Math.sin(a) * 64); } });
  cell(1, () => { for (let i = 0; i < 5; i++) line(60 + i * 10, 210 - i * 38, 196 - i * 10, 210 - i * 38); line(128, 220, 128, 34, 104, 62); line(128, 34, 152, 62); });
  cell(2, () => { for (let i = 0; i < 9; i++) { const x = 44 + (i % 5) * 26, y = i < 5 ? 60 : 146; line(x, y, x + 3, y + 62); } line(36, 116, 164, 68); ring(204, 176, 24); });
  cell(3, () => { ring(128, 128, 44); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; ring(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82, 13); } });
  cell(4, () => { for (let i = 0; i < 6; i++) { const x = 36 + i * 37; ring(x, 96, 14); line(x, 112, x, 150); line(x, 150, 128, 222); } });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Floating a hand's width off their surface, so they read from any side. */
export function buildMarks(): { mesh: THREE.InstancedMesh; done(i: number, on: boolean): void } {
  const g = new THREE.PlaneGeometry(1, 1), state = new THREE.InstancedBufferAttribute(new Float32Array(10), 2);
  TRACES.forEach((_, i) => state.setXY(i, i, 0));
  g.setAttribute('state', state);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...shared, uMap: { value: signs() } },
    vertexShader: /* glsl */ `
      attribute vec2 state; varying vec2 vU; varying vec3 vW; varying float vRead;
      void main() {
        vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 to = normalize(vec3(cameraPosition.x - c.x, 0.0, cameraPosition.z - c.z)), side = vec3(to.z, 0.0, -to.x);
        vec4 w = vec4(c.xyz + to * 0.22 + side * position.x * 0.62 + vec3(0.0, position.y * 0.62, 0.0), 1.0);
        vW = w.xyz; vRead = state.y; vU = vec2((uv.x + state.x) / 5.0, uv.y);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform sampler2D uMap; varying vec2 vU; varying vec3 vW; varying float vRead;
      void main() {
        float seen = uLamp.w * smoothstep(9.0, 3.5, distance(uLamp.xyz, vW));
        float a = texture2D(uMap, vU).a * seen * (0.75 + 0.25 * sin(uTime * 2.1 + vU.x * 60.0 + vU.y * 9.0));
        if (a < 0.004) discard;
        gl_FragColor = vec4(mix(vec3(1.0, 0.62, 0.22), vec3(0.35, 0.95, 0.75), vRead) * a * (1.0 - 0.45 * vRead), 1.0);
      }`,
  });
  const mesh = new THREE.InstancedMesh(g, mat, 5);
  TRACES.forEach((t, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(t.x, t.y, t.z)));
  mesh.frustumCulled = false;
  mesh.renderOrder = 14;
  return { mesh, done(i, on) { state.setY(i, on ? 1 : 0); state.needsUpdate = true; } };
}
