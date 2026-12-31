import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BoxWorld } from '../../core/boxWorld';
import { fbm, rng } from '../../core/noise';
import { Ink } from '../helium/ink';
import { FLOOR, PINNACLES, RIDGES, STREET, TOWERS } from './layout';
import { AIR, M, U, material } from './look';

/** The cathedral and the city around it. Faces are collected with `Ink`, as in Helium City, but shaded by look.ts. */

const mesh = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m; };

/** A spire: storeys that shrink, a cornice on each, and crockets up its eight edges. */
function spire(k: Ink, x: number, y: number, z: number, r: number, h: number, storeys: number, crockets: number): void {
  const p: [number, number, number][] = [];
  for (let i = 0; i < storeys; i++) {
    const t = i / storeys, u = (i + 1) / storeys, a = r * (1 - t) ** 0.85, b = r * (1 - u * 0.985) ** 0.85;
    p.push([a, h * t, M.stone], [a * 0.8 + b * 0.2, h * (t + (u - t) * 0.8), M.stone], [a * 0.8 + b * 0.2 + r * 0.09, h * (t + (u - t) * 0.86), M.stone], [a * 0.8 + b * 0.2 + r * 0.09, h * (t + (u - t) * 0.93), M.stone]);
  }
  p.push([0.02, h, 0]);
  k.turn(x, y, z, p, 0.3, 8);
  // a finial, and leaves of stone on every edge
  k.box(x - r * 0.07, y + h * 0.95, z - r * 0.07, x + r * 0.07, y + h * 1.06, z + r * 0.07, M.stone);
  k.box(x - r * 0.2, y + h * 1.0, z - r * 0.06, x + r * 0.2, y + h * 1.025, z + r * 0.06, M.stone);
  for (let i = 0; i < crockets; i++) {
    const t = (i + 0.5) / crockets, q = r * (1 - t) ** 0.85 * 1.05, s = r * 0.085 * (1.15 - t * 0.6);
    for (let e = 0; e < 8; e++) {
      const a = (e / 8) * Math.PI * 2, cx = x + Math.sin(a) * q, cz = z + Math.cos(a) * q, cy = y + h * t;
      k.box(cx - s, cy, cz - s, cx + s, cy + s * 1.7, cz + s, M.stone, 0, { ix: -s * 0.35, iz: -s * 0.35 });
    }
  }
}

/** A pointed arch as dark tracery on a wall facing z (or x when turned). */
function arch(k: Ink, x: number, y: number, z: number, w: number, h: number, turned: boolean, thick: number): void {
  const N = 6, at = (u: number, v: number, t: number): [number, number, number] => (turned ? [x + t, y + v, z + u] : [x + u, y + v, z + t]);
  // two arcs that meet in a point, as a band
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
    const a = (i / N) * 1.05, b = ((i + 1) / N) * 1.05, R = w;
    const p = (g: number, r: number) => [s * (w / 2 - R + Math.cos(g) * r), h - w * 0.87 + Math.sin(g) * r] as const;
    const [u0, v0] = p(a, R), [u1, v1] = p(b, R), [u2, v2] = p(b, R + 0.35), [u3, v3] = p(a, R + 0.35);
    for (const t of [-thick, thick]) k.quad(at(u0, v0, t), at(u1, v1, t), at(u2, v2, t), at(u3, v3, t), M.stone, 0);
    k.quad(at(u0, v0, -thick), at(u1, v1, -thick), at(u1, v1, thick), at(u0, v0, thick), M.stone, 0);
  }
}

function ridges(k: Ink, world: BoxWorld): void {
  const dice = rng(3);
  for (const g of RIDGES) {
    const alongX = g.axis === 'x', h = g.w / 2;
    const put = (a0: number, a1: number, b0: number, b1: number, y0: number, y1: number, kind: number, o = {}) =>
      alongX ? k.box(a0, y0, g.at + b0, a1, y1, g.at + b1, kind, dice(), o) : k.box(g.at + b0, y0, a0, g.at + b1, y1, a1, kind, dice(), o);
    const steps = g.y0 === g.y1 ? 1 : Math.round(Math.abs(g.y1 - g.y0) / 0.28), len = (g.to - g.from) / steps;
    for (let i = 0; i < steps; i++) {
      const y = steps === 1 ? g.y0 : g.y0 + ((g.y1 - g.y0) * i) / (steps - 1), a = g.from + len * i, b = a + len;
      put(a, b, -h, h, y - 0.9, y - 0.08, M.stone, { under: true });
      if (alongX) world.add(a, y - 4, g.at - h, b, y, g.at + h); else world.add(g.at - h, y - 4, a, g.at + h, y, b);
      // the snow on it: a strip with an uneven edge
      const n = Math.max(1, Math.round((b - a) / 0.7));
      for (let j = 0; j < n; j++) {
        const u = a + ((b - a) * j) / n, v = a + ((b - a) * (j + 1)) / n;
        const e = (t: number, s: number) => s * (h - 0.05 - 0.22 * fbm(t * 1.4 + s * 50 + g.at, 3, 2, 9)), top = y + 0.015;
        const P = (t: number, s: number, up: number): [number, number, number] => (alongX ? [t, up, g.at + s] : [g.at + s, up, t]);
        k.quad(P(u, e(u, 1), top), P(v, e(v, 1), top), P(v, e(v, -1), top), P(u, e(u, -1), top), M.snow, 0);
        for (const s of [-1, 1]) k.quad(P(u, e(u, s) * 1.04, top - 0.13), P(v, e(v, s) * 1.04, top - 0.13), P(v, e(v, s), top), P(u, e(u, s), top), M.snow, 0);
      }
    }
    const lo = Math.min(g.y0, g.y1), a = g.from, b = g.to;
    if (g.body === 'roof') {
      // a steep roof falls away on both sides, down to walls with buttresses
      const Hw = 10, eaves = lo - 17, P = (t: number, s: number, y: number): [number, number, number] => (alongX ? [t, y, g.at + s] : [g.at + s, y, t]);
      for (const s of [-1, 1]) {
        k.quad(P(a, s * Hw, eaves), P(b, s * Hw, eaves), P(b, s * h * 0.96, lo - 0.7), P(a, s * h * 0.96, lo - 0.7), M.roof, 0.3);
        k.quad(P(a, s * (Hw - 0.6), STREET), P(b, s * (Hw - 0.6), STREET), P(b, s * (Hw - 0.6), eaves), P(a, s * (Hw - 0.6), eaves), M.stone, 0);
        for (let t = a + 4; t < b - 2; t += 8) {
          put(t - 0.7, t + 0.7, s > 0 ? Hw - 0.6 : -Hw - 2.2, s > 0 ? Hw + 2.2 : -Hw + 0.6, STREET, eaves + 1, M.stone);
          const [px, , pz] = P(t, s * (Hw + 1.2), 0);
          spire(k, px, eaves + 1, pz, 0.9, 7.5, 3, 6);
        }
      }
      for (const t of [a, b]) k.quad(P(t, -Hw, eaves), P(t, Hw, eaves), P(t, h, lo - 0.7), P(t, -h, lo - 0.7), M.stone, 0);
    } else {
      // a wall on slender piers with pointed arches between them
      const n = Math.max(1, Math.round((b - a) / 9)), w = (b - a) / n;
      for (let i = 0; i <= n; i++) {
        const t = a + w * i, y = g.y0 + ((g.y1 - g.y0) * i) / n;
        put(t - 0.65, t + 0.65, -h * 0.8, h * 0.8, STREET, y - 0.5, M.stone, {});
        if (i < n) {
          const m = t + w / 2, base = Math.min(y, g.y0 + ((g.y1 - g.y0) * (i + 1)) / n);
          put(t, t + w, -h * 0.62, h * 0.62, base - 2.2, base - 0.5, M.stone, { under: true });
          if (alongX) arch(k, m, base - 2.2 - w, g.at, w - 1.3, w, false, h * 0.55); else arch(k, g.at, base - 2.2 - w, m, w - 1.3, w, true, h * 0.55);
        }
      }
    }
  }
}

export interface Bell { group: THREE.Group; swing: number; speed: number; rung: boolean }

function towers(k: Ink, world: BoxWorld): void {
  for (const t of TOWERS) {
    const { x, y, z } = t, F = FLOOR;
    k.box(x - F, y - 2.4, z - F, x + F, y - 0.05, z + F, M.stone, 0, { under: true });
    k.box(x - F + 0.8, STREET, z - F + 0.8, x + F - 0.8, y - 2.4, z + F - 0.8, M.stone);
    for (const s of [-1, 1]) for (const u of [-1, -0.33, 0.33, 1]) {
      const e = u * (F - 1.4);
      k.box(x + e - 0.5, STREET, z + s * (F - 0.6) - 0.6, x + e + 0.5, y - 3.2, z + s * (F - 0.6) + 0.6, M.stone);
      k.box(x + s * (F - 0.6) - 0.6, STREET, z + e - 0.5, x + s * (F - 0.6) + 0.6, y - 3.2, z + e + 0.5, M.stone);
    }
    world.add(x - F, y - 6, z - F, x + F, y, z + F);
    // snow has blown in from every side
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2, b = ((i + 1) / 72) * Math.PI * 2;
      const at = (g: number, inner: boolean): [number, number, number] => { const m = (inner ? 3 + 1.6 * fbm(Math.sin(g) * 2 + x, Math.cos(g) * 2 + 7, 2, 3) : F - 0.1) / (inner ? 1 : Math.max(Math.abs(Math.sin(g)), Math.abs(Math.cos(g)))); return [x + Math.sin(g) * m, y + 0.015, z + Math.cos(g) * m]; };
      k.quad(at(a, false), at(b, false), at(b, true), at(a, true), M.snow, 0);
    }
    k.quad([x - 5, y, z + 5], [x + 5, y, z + 5], [x + 5, y, z - 5], [x - 5, y, z - 5], M.floor, 0);
    // parapets, open where a ridge arrives
    const wall = (x0: number, z0: number, x1: number, z1: number) => { k.box(x0, y - 0.1, z0, x1, y + 1.15, z1, M.stone); world.add(x0, y - 0.1, z0, x1, y + 1.15, z1); };
    for (const [side, s] of [['n', -1], ['s', 1]] as const) {
      const a = z + s * (F - 0.25);
      if (t.open.includes(side)) { wall(x - F, a - 0.25, x - 1.6, a + 0.25); wall(x + 1.6, a - 0.25, x + F, a + 0.25); } else wall(x - F, a - 0.25, x + F, a + 0.25);
    }
    for (const [side, s] of [['w', -1], ['e', 1]] as const) {
      const a = x + s * (F - 0.25);
      if (t.open.includes(side)) { wall(a - 0.25, z - F, a + 0.25, z - 1.6); wall(a - 0.25, z + 1.6, a + 0.25, z + F); } else wall(a - 0.25, z - F, a + 0.25, z + F);
    }
    // four legs, arches between them, a gable over each, and the spire
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = x + sx * 4.9, pz = z + sz * 4.9;
      k.box(px - 1.1, y, pz - 1.1, px + 1.1, y + 11, pz + 1.1, M.stone);
      world.add(px - 1.1, y, pz - 1.1, px + 1.1, y + 11, pz + 1.1);
      for (const [ox, oz] of [[sx * 1.15, 0], [0, sz * 1.15]]) k.box(px + ox - 0.35, y, pz + oz - 0.35, px + ox + 0.35, y + 9.5, pz + oz + 0.35, M.stone);
      spire(k, px + sx * 0.4, y + 11, pz + sz * 0.4, 1.25, 11, 4, 7);
    }
    for (const s of [-1, 1]) {
      arch(k, x, y, z + s * 4.9, 7.6, 9.4, false, 0.7);
      arch(k, x + s * 4.9, y, z, 7.6, 9.4, true, 0.7);
      for (const f of [-0.75, 0.75]) {
        k.quad([x - 4.4, y + 9, z + s * 4.9 + f], [x + 4.4, y + 9, z + s * 4.9 + f], [x + 0.1, y + 16, z + s * 4.9 + f], [x - 0.1, y + 16, z + s * 4.9 + f], M.stone, 0);
        k.quad([x + s * 4.9 + f, y + 9, z - 4.4], [x + s * 4.9 + f, y + 9, z + 4.4], [x + s * 4.9 + f, y + 16, z + 0.1], [x + s * 4.9 + f, y + 16, z - 0.1], M.stone, 0);
      }
    }
    k.box(x - 5.2, y + 9.6, z - 5.2, x + 5.2, y + 12, z + 5.2, M.stone, 0, { under: true });
    spire(k, x, y + 12, z, 4.9, t.height, 7, 20);
    k.box(x - 4.4, y + 7.0, z - 0.2, x + 4.4, y + 7.4, z + 0.2, M.stone, 0, { under: true });
  }
  // the two spires of the photograph, either side of the wall
  for (const s of [-1, 1]) {
    const x = s * 4.5;
    k.turn(x, STREET, 0, [[1.12, 0, M.stone], [1.12, -STREET + 1.7, M.stone], [1.36, -STREET + 2.0, M.stone], [1.36, -STREET + 3.7, M.stone], [1.3, -STREET + 3.8, 0]], 0, 8);
    for (let e = 0; e < 8; e++) {
      const a = (e / 8) * Math.PI * 2 + 0.39, px = x + Math.sin(a) * 1.24, pz = Math.cos(a) * 1.24;
      k.box(px - 0.09, STREET, pz - 0.09, px + 0.09, 3.8, pz + 0.09, M.stone);
      spire(k, px, 3.6, pz, 0.2, 1.9, 3, 5);
    }
    k.turn(x, 3.75, 0, [[1.34, 0, M.snow], [1.02, 0.07, 0]], 0, 8);
    spire(k, x, 3.75, 0, 1.06, 9, 6, 14);
    world.add(x - 1.15, -20, -1.15, x + 1.15, 20, 1.15);
  }
  for (const [x, z] of PINNACLES) { k.box(x - 0.42, -1, z - 0.42, x + 0.42, 1.5, z + 0.42, M.stone); spire(k, x, 1.5, z, 0.5, 4.2, 3, 6); world.add(x - 0.42, -1, z - 0.42, x + 0.42, 6, z + 0.42); }
}

export function buildBells(scene: THREE.Scene): Bell[] {
  return TOWERS.map((t) => {
    const k = new Ink(), r = 0.95 + (60 - t.note) * 0.035;
    k.turn(0, 0, 0, [[r * 1.02, -2.9, M.bronze], [r * 0.98, -2.72, M.bronze], [r * 0.8, -2.3, M.bronze], [r * 0.62, -1.6, M.bronze], [r * 0.55, -1.05, M.bronze], [r * 0.3, -0.75, M.bronze], [0, -0.7, 0]], 0, 28);
    k.turn(0, 0, 0, [[0.05, -0.8, M.bronze], [0.05, -2.8, M.bronze], [0.2, -2.95, M.bronze], [0.14, -3.2, M.bronze], [0, -3.25, 0]], 0, 8);
    k.box(-0.9, -0.75, -0.17, 0.9, -0.1, 0.17, M.stone, 0, { under: true });
    const group = new THREE.Group();
    group.add(mesh(k.geometry()));
    group.position.set(t.x, t.y + 7.1, t.z);
    scene.add(group);
    return { group, swing: 0, speed: 0, rung: false };
  });
}

/** Gabled houses without number, and the steeples that stand among them. */
function city(): THREE.Object3D[] {
  const dice = rng(1905), out: THREE.Object3D[] = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const keep = (x: number, z: number, r: number) => TOWERS.some((t) => Math.abs(x - t.x) < 11 + r && Math.abs(z - t.z) < 11 + r) || (Math.hypot(Math.abs(x) - 4, z) < 6 + r)
    || RIDGES.some((g) => { const w = (g.body === 'roof' ? 14 : 3) + r, [a, b] = g.axis === 'x' ? [x, z] : [z, x]; return a > g.from - r && a < g.to + r && Math.abs(b - g.at) < w; });
  const house = new Ink();
  // a unit house: 1 wide, 1 long, walls 1 high, the ridge at 2.1; a chimney
  house.quad([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5], M.stone, 0); house.quad([0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, -0.5], [0.5, 1, -0.5], M.stone, 0);
  house.quad([0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5], M.stone, 0); house.quad([-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5], [-0.5, 1, -0.5], M.stone, 0);
  for (const s of [-1, 1]) {
    house.quad([s * 0.56, 0.9, s * 0.52], [s * 0.56, 0.9, -s * 0.52], [0, 2.1, -s * 0.52], [0, 2.1, s * 0.52], M.roof, 0.1);
    house.quad([-s * 0.5, 1, s * 0.5], [s * 0.5, 1, s * 0.5], [0, 2.1, s * 0.5], [0, 2.1, s * 0.5], M.stone, 0);
    house.box(s * 0.2 - 0.04, 1.5, s * 0.3 - 0.03, s * 0.2 + 0.04, 1.86, s * 0.3 + 0.03, M.stone);
  }
  const homes: THREE.Matrix4[] = [], tall: THREE.Matrix4[] = [];
  for (let i = -46; i <= 46; i++) for (let j = -46; j <= 46; j++) {
    const x = i * 17 + (dice() - 0.5) * 9, z = j * 17 + 30 + (dice() - 0.5) * 9, a = dice(), b = dice(), c = dice(), d = dice();
    if (Math.hypot(x, z - 30) > 780 || keep(x, z, 7)) continue;
    // streets bend: neighbouring houses share a direction
    const turn = Math.floor(fbm(x / 130 + 20, z / 130 + 20, 2, 4) * 9) * 0.42 + (b > 0.7 ? Math.PI / 2 : 0) + (c - 0.5) * 0.12;
    q.setFromAxisAngle(up, turn);
    homes.push(new THREE.Matrix4().compose(new THREE.Vector3(x, STREET, z), q, new THREE.Vector3(9 + a * 5, 9 + b * 9 + (d > 0.93 ? 9 : 0), 14 + c * 9)));
    if (d < 0.13) tall.push(new THREE.Matrix4().compose(new THREE.Vector3(x + 6, STREET, z + 4), q, new THREE.Vector3(1, 1, 1).multiplyScalar(0.62 + a * a * 0.95)));
  }
  const inst = (g: THREE.BufferGeometry, list: THREE.Matrix4[]) => { const o = new THREE.InstancedMesh(g, material, list.length); list.forEach((v, i) => o.setMatrixAt(i, v)); o.frustumCulled = false; out.push(o); };
  inst(house.geometry(), homes);
  const st = new Ink();
  st.box(-3, 0, -3, 3, 27, 3, M.stone); st.box(-3.4, 26, -3.4, 3.4, 27.6, 3.4, M.stone);
  spire(st, 0, 27.5, 0, 2.9, 34, 5, 11);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) spire(st, sx * 2.9, 27.5, sz * 2.9, 0.7, 7, 2, 3);
  inst(st.geometry(), tall);

  const street = new Ink();
  street.quad([-1200, STREET, 1200], [1200, STREET, 1200], [1200, STREET, -1200], [-1200, STREET, -1200], M.stone, 0);
  out.push(mesh(street.geometry()));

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
        vA = clamp((uLit - aOn) * 2.0, 0.0, 1.0) * exp(-pow(d * uFog, 1.25) * 0.3) * (0.9 + 0.1 * sin(uTime * 3.0 + aOn * 50.0)); gl_PointSize = clamp(1500.0 / d, 3.0, 26.0); }`,
    fragmentShader: /* glsl */ `varying float vA; uniform float uDawn; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(mix(vec3(0.9), vec3(1.0, 0.78, 0.45), uDawn) * vA * (smoothstep(0.4, 0.15, d) + 0.3 * pow(max(0.0, 1.0 - d), 2.0)), 1.0); }`,
  }));
  lights.frustumCulled = false;
  out.push(lights);
  return out;
}

export function buildCathedral(): { world: BoxWorld; objects: THREE.Object3D[] } {
  const k = new Ink(), world = new BoxWorld(() => STREET);
  ridges(k, world);
  towers(k, world);
  return { world, objects: [mesh(k.geometry()), ...city()] };
}

/* ---------------- the man ---------------- */

export class Man {
  readonly group = new THREE.Group();
  /** Direction he faces. */
  yaw = 0;
  private legs: THREE.Mesh[] = [];
  private coat: THREE.Object3D;
  private head: THREE.Object3D;
  private phase = 0;
  private stride = 0;
  /** Called whenever a foot comes down: -1 left, 1 right. */
  onStep: ((side: number) => void) | null = null;

  constructor() {
    const leg = new Ink();
    leg.box(-0.095, -0.82, -0.1, 0.095, 0.05, 0.1, M.coat); leg.box(-0.09, -0.9, -0.24, 0.09, -0.8, 0.11, M.coat, 0, { under: true });
    const lg = leg.geometry();
    for (const s of [-1, 1]) { const l = mesh(lg); l.position.set(s * 0.115, 0.9, 0); this.legs.push(l); this.group.add(l); }
    // a long coat with the collar up, hands in its pockets
    const oval = (p: readonly (readonly [number, number, number?])[], flat: number, segs = 20) => { const k = new Ink(); k.turn(0, 0, 0, p, 0, segs); return k.geometry().scale(1, 1, flat); };
    const parts = [oval([[0.335, 0.42, M.coat], [0.29, 0.8, M.coat], [0.235, 1.08, M.coat], [0.265, 1.32, M.coat], [0.255, 1.44, M.coat], [0.13, 1.54, M.coat], [0.12, 1.64, M.coat], [0.1, 1.64, 0]], 0.74)];
    for (const s of [-1, 1]) {
      const k = new Ink();
      k.turn(0, 0, 0, [[0.075, -0.62, M.coat], [0.088, -0.3, M.coat], [0.1, 0, M.coat], [0.03, 0.08, 0]], 0, 10);
      parts.push(k.geometry().rotateX(-0.12).rotateZ(s * 0.13).translate(s * 0.265, 1.4, 0));
    }
    this.coat = mesh(mergeGeometries(parts));
    const hat = new Ink();
    hat.turn(0, 0, 0, [[0.05, 1.56, M.coat], [0.09, 1.62, M.coat], [0.1, 1.72, M.coat], [0.095, 1.8, M.coat], [0.185, 1.785, M.coat], [0.19, 1.8, M.coat], [0.115, 1.815, M.coat], [0.105, 1.92, M.coat], [0.07, 1.945, M.coat], [0, 1.93, 0]], 0, 20);
    this.head = mesh(hat.geometry());
    this.group.add(this.coat, this.head);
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
    this.legs[0].rotation.x = s * 0.55 * this.stride;
    this.legs[1].rotation.x = -s * 0.55 * this.stride;
    // the wind never leaves the coat alone
    const wind = Math.sin(time * 1.9) * 0.5 + Math.sin(time * 3.1 + 1) * 0.3;
    this.coat.rotation.set(-0.05 * this.stride, s * 0.05 * this.stride, wind * 0.008);
    this.head.rotation.y = Math.sin(time * 0.23) * 0.35 * (1 - this.stride);
    this.group.position.set(pos.x, pos.y + Math.abs(Math.cos(this.phase)) * 0.035 * this.stride, pos.z);
    this.group.rotation.y = this.yaw;
  }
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
      fragmentShader: /* glsl */ `varying vec3 vE; ${AIR} void main() { float d = length(vE); gl_FragColor = vec4(mix(vec3(0.02), air(vE / d), 1.0 - exp(-pow(d * uFog, 1.25))), 1.0); }`,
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
