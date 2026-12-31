import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, rng } from '../../core/noise';
import type { PlayerWorld } from '../../core/player';
import { Ink } from '../helium/ink';
import { loft, ring } from '../shared/loft';
import { DOOR, GROUND, HALF, STONES, TOWER, doorAt, ground } from './layout';
import { COMMON, HEIGHT_GLSL, M, U, material, mesh } from './look';

/** The island: hills, grass, sea, the tower, the singing stones, trees. */

interface Post { x: number; z: number; r: number; top: number }

export class Land implements PlayerWorld {
  readonly posts: Post[] = [];
  groundHeight(x: number, z: number, feetY: number): number {
    const d = Math.hypot(x - TOWER.x, z - TOWER.z);
    if (feetY > TOWER.top - 6 && d < TOWER.rTop + 1.2) return d > TOWER.rTop - 1.6 ? TOWER.top + 0.7 : TOWER.top;
    return ground(x, z);
  }
  waterLevel(): number { return 0; }
  resolve(p: THREE.Vector2, radius: number, feetY: number): void {
    const push = (x: number, z: number, r: number) => {
      const dx = p.x - x, dz = p.y - z, d = Math.hypot(dx, dz) || 1e-3;
      if (d < r + radius) { p.x = x + (dx / d) * (r + radius); p.y = z + (dz / d) * (r + radius); }
    };
    if (feetY < TOWER.top - 6) push(TOWER.x, TOWER.z, TOWER.r + 0.8 - (TOWER.r - TOWER.rTop) * Math.max(0, (feetY - 20) / 300));
    for (const o of this.posts) if (feetY < o.top) push(o.x, o.z, o.r);
    const far = Math.hypot(p.x, p.y);
    if (far > 800) { p.x *= 800 / far; p.y *= 800 / far; }
  }
}

function hills(): THREE.Mesh {
  return mesh(GROUND.geometry(), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec3 vW, vN; void main() { vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; ${COMMON}
      void main() {
        vec3 n = normalize(vN); float d = distance(vW, cameraPosition);
        vec3 c = meadow(vW.xz, vW.y);
        // strokes of the brush: short uprights that hang down the slope
        vec2 q = vec2(vW.x * 1.3 + noise(vW.xz * 0.2) * 3.0, vW.z * 0.42 + vW.y);
        float dab = noise(q) * 0.6 + noise(q * vec2(3.1, 1.7) + 4.0) * 0.4, keep = 1.0 - smoothstep(120.0, 420.0, d);
        c *= 1.0 + (step(0.56, dab) * 0.16 - step(dab, 0.36) * 0.17) * keep;
        c = mix(c, c * 1.16 + 0.03, gust(vW.xz) * 0.65);
        float bare = smoothstep(0.86, 0.76, n.y + noise(vW.xz * 0.3) * 0.06);
        c = mix(c, mix(vec3(0.42, 0.38, 0.36), vec3(0.58, 0.53, 0.47), step(0.5, noise(vW.xy * vec2(0.4, 1.5)))), bare);
        c = mix(vec3(0.90, 0.83, 0.64), c, smoothstep(1.6, 3.4, vW.y + noise(vW.xz * 0.12) * 1.4));
        float light = smoothstep(0.10, 0.30, dot(n, uSun)) * shade(vW, n);
        gl_FragColor = vec4(air(cel(c, light), vW), 1.0);
      }`,
  }));
}

/**
 * Grass that travels with the camera: every tuft owns a spot in a square that
 * repeats, so the field never ends and always has the same number of blades.
 */
function grass(count: number, size: number, tall: number, wide: number, near: number): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], idx: number[] = [], dice = rng(8);
  for (let b = 0; b < 3; b++) {
    const a = dice() * 3.14 + b * 2.1, ox = (dice() - 0.5) * 0.5, oz = (dice() - 0.5) * 0.5, h = 0.65 + dice() * 0.35, k = pos.length / 3;
    // x: across, y: up the blade 0..1, z: packed blade data
    for (const [s, y] of [[-1, 0], [1, 0], [-0.7, 0.5], [0.7, 0.5], [0, 1]]) pos.push(ox + Math.cos(a) * s * wide * 0.5, y * h, oz + Math.sin(a) * s * wide * 0.5);
    idx.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.instanceCount = count;
  return mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...U, uSize: { value: size }, uTall: { value: tall }, uNear: { value: near } }, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uSize, uTall, uNear; varying vec3 vC, vW; varying float vL;
      ${COMMON} ${HEIGHT_GLSL}
      void main() {
        float i = float(gl_InstanceID);
        vec2 at = vec2(hash(vec2(i, 1.0)), hash(vec2(i, 2.0))) * uSize, eye = cameraPosition.xz;
        at = eye + mod(at - eye + uSize * 0.5, uSize) - uSize * 0.5;
        float d = distance(at, eye), seed = hash(vec2(i, 3.0)), h = land(at);
        vec2 t = at - vec2(${TOWER.x.toFixed(1)}, ${TOWER.z.toFixed(1)}); float r = length(t);
        bool roof = cameraPosition.y > ${(TOWER.top - 40).toFixed(1)} && r < ${(TOWER.rTop - 2).toFixed(1)};
        if (roof) h = ${TOWER.top.toFixed(1)};
        float thick = smoothstep(0.25, 0.6, fbm(at * 0.06 + 11.0));
        float grow = (1.0 - smoothstep(uSize * 0.36, uSize * 0.49, d)) * smoothstep(uNear, uNear * 1.5 + 0.01, d) * (0.45 + 0.75 * thick) * (0.6 + 0.6 * seed);
        if (!roof) grow *= smoothstep(2.6, 4.2, h) * smoothstep(${(TOWER.r + 0.5).toFixed(1)}, ${(TOWER.r + 2).toFixed(1)}, r);
        vec3 p = position; float up = p.y, k = up * up;
        p.xz *= 1.0 + seed * 0.8; p.y *= uTall * grow;
        float g = gust(at), sway = sin(uTime * 2.2 + at.x * 0.35 + at.y * 0.2 + seed * 3.0);
        p.xz += vec2(-0.55, -0.16) * k * uTall * grow * (0.35 + g * 1.0 + 0.16 * sway);
        vec3 w = vec3(at.x, h, at.y) + p;
        // hooves and boots part it
        for (int j = 0; j < 3; j++) { vec2 a = w.xz - uFeet[j].xz; float q = length(a) / (uFeet[j].w * 0.8); if (q < 1.0 && abs(h - uFeet[j].y) < 1.5) { w.xz += a / max(length(a), 0.05) * (1.0 - q) * 0.5 * up; w.y -= (1.0 - q) * 0.6 * up * uTall; } }
        if (grow < 0.02) w = vec3(0.0, -99.0, 0.0);
        vec3 base = meadow(at, h);
        vC = base * (0.80 + 0.36 * up + (seed - 0.5) * 0.18) + vec3(0.12, 0.10, 0.045) * k * (0.4 + g);
        vec3 n = vec3(0.0, 1.0, 0.0); vL = shade(vec3(at.x, h + 0.1, at.y), n); vW = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec3 vC, vW; varying float vL; ${COMMON} void main() { gl_FragColor = vec4(air(cel(vC, vL), vW), 1.0); }`,
  }));
}

function sea(): THREE.Mesh {
  return mesh(new THREE.CircleGeometry(9000, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vW; ${COMMON} ${HEIGHT_GLSL}
      void main() {
        float d = distance(vW, cameraPosition), depth = max(abs(vW.x), abs(vW.z)) < ${HALF.toFixed(1)} ? -land(vW.xz) : 16.0;
        vec3 c = mix(vec3(0.40, 0.68, 0.70), vec3(0.24, 0.45, 0.58), smoothstep(0.5, 12.0, depth));
        float w = noise(vW.xz * vec2(0.05, 0.16) + uTime * vec2(0.10, 0.22)) * 0.6 + noise(vW.xz * vec2(0.13, 0.4) - uTime * 0.2) * 0.4, near = 1.0 - smoothstep(200.0, 900.0, d);
        c = mix(c, vec3(0.62, 0.77, 0.80), smoothstep(0.66, 0.69, w) * near * 0.8);
        float foam = step(0.5, noise(vW.xz * 0.5 + uTime * 0.3) * 0.5 + sin(depth * 5.0 + uTime * 1.3) * 0.3 + 0.75 - depth * 0.75);
        c = mix(c, vec3(0.97), foam);
        gl_FragColor = vec4(air(cel(c, shade(vW, vec3(0.0, 1.0, 0.0))), vW), 1.0);
      }`,
  }));
}

function tower(land: Land): THREE.Object3D[] {
  const k = new Ink(), { x, z, r, rTop, top } = TOWER;
  // courses of stone, never quite round
  const S = 96, H = 44, R = (a: number, y: number) => {
    const t = Math.max(0, Math.min(1, y / top)), flare = 5 * Math.exp(-Math.max(0, y - 14) / 9);
    return r + (rTop - r) * t + flare + (fbm(Math.sin(a) * 3 + 9, Math.cos(a) * 3 + y * 0.05, 3, 4) - 0.5) * 3.2 * (1 - t * 0.6);
  };
  const g = new THREE.BufferGeometry(), pos: number[] = [], uv: number[] = [], face: number[] = [], idx: number[] = [];
  for (let j = 0; j <= H; j++) for (let i = 0; i <= S; i++) {
    const a = (i / S) * Math.PI * 2, y = j === H ? top + 0.2 : (j / H) ** 1.35 * top, q = R(a, y);
    pos.push(x + Math.sin(a) * q, y, z + Math.cos(a) * q); uv.push(i / S, j / H); face.push(1, 1, M.tower, 0);
    if (j < H && i < S) { const n = j * (S + 1) + i; idx.push(n, n + 1, n + S + 2, n, n + S + 2, n + S + 1); }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 4));
  g.setIndex(idx); g.computeVertexNormals();
  // the buttress on the sunny side, and stubs of others
  const at = (a: number, d: number): [number, number] => [x + Math.sin(a) * d, z + Math.cos(a) * d];
  const rib = (a: number, w: number, d: number, h: number) => {
    const [cx, cz] = at(a, r - 3), ux = Math.sin(a), uz = Math.cos(a), P = (o: number, s: number, y: number): [number, number, number] => [cx + ux * o + uz * s, y, cz + uz * o - ux * s];
    const o1 = d + 3, o2 = d * 0.55 + 3, w2 = w * 0.8;
    k.quad(P(o1, -w, 0), P(o1, w, 0), P(o2, w2, h), P(o2, -w2, h), M.tower, 0); k.quad(P(-4, -w, 0), P(o1, -w, 0), P(o2, -w2, h), P(-4, -w2, h), M.tower, 0);
    k.quad(P(o1, w, 0), P(-4, w, 0), P(-4, w2, h), P(o2, w2, h), M.tower, 0); k.quad(P(o2, -w2, h), P(o2, w2, h), P(-6, w2, h + 6), P(-6, -w2, h + 6), M.tower, 0);
  };
  rib(1.12, 5, 8, 62); rib(2.6, 6, 7, 46); rib(4.4, 5, 9, 80);
  // small white windows; one lights up for every stone
  const window = (a: number, y: number, w: number, h: number, seed: number) => {
    const d = R(a, y) + 0.1, [cx, cz] = at(a, d), ux = Math.sin(a), uz = Math.cos(a), P = (s: number, v: number, o: number): [number, number, number] => [cx + uz * s + ux * o, y + v, cz - ux * s + uz * o];
    const bar = (s0: number, s1: number, v0: number, v1: number) => { k.quad(P(s0, v0, 0.7), P(s1, v0, 0.7), P(s1, v1, 0.7), P(s0, v1, 0.7), M.frame, 0); k.quad(P(s0, v0, -1), P(s0, v0, 0.7), P(s0, v1, 0.7), P(s0, v1, -1), M.frame, 0); k.quad(P(s1, v0, 0.7), P(s1, v0, -1), P(s1, v1, -1), P(s1, v1, 0.7), M.frame, 0); k.quad(P(s0, v1, 0.7), P(s1, v1, 0.7), P(s1, v1, -1), P(s0, v1, -1), M.frame, 0); };
    bar(-w, -w * 0.62, 0, h); bar(w * 0.62, w, 0, h); bar(-w, w, h, h + w * 0.5); bar(-w * 1.25, w * 1.25, -w * 0.4, 0);
    k.quad(P(-w * 0.62, 0, 0.35), P(w * 0.62, 0, 0.35), P(w * 0.62, h, 0.35), P(-w * 0.62, h, 0.35), M.glow, seed);
  };
  const front = Math.atan2(DOOR.x, DOOR.z);
  [[-0.95, 108], [1.16, 72], [-0.35, 62], [0.42, 128], [0.05, 168]].forEach(([a, y], i) => window(front + a, y, 1.1, 5.2, 5 + i));
  for (let i = 0; i < 11; i++) window(front + 2 + i * 0.37, 50 + ((i * 53) % 120), 1.0, 4.6, 11);
  // the door
  const base = ground(doorAt(4).x, doorAt(4).z), d0 = R(front, base + 5), [dx, dz] = at(front, d0 + 0.6), ux = Math.sin(front), uz = Math.cos(front);
  const D = (s: number, v: number, o: number): [number, number, number] => [dx + uz * s + ux * o, base + v, dz - ux * s + uz * o];
  const arc = (rad: number) => Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [Math.cos(a) * -rad, 6.5 + Math.sin(a) * rad * 1.15] as const; });
  const slab = (rad: number, o: number, kind: number, seed: number, low = -2) => { const p = arc(rad); k.quad(D(-rad, low, o), D(rad, low, o), D(rad, 6.5, o), D(-rad, 6.5, o), kind, seed); for (let i = 0; i < 12; i++) k.quad(D(p[i][0], 6.5, o), D(p[i + 1][0], 6.5, o), D(p[i + 1][0], p[i + 1][1], o), D(p[i][0], p[i][1], o), kind, seed); };
  slab(3.4, 1.0, M.glow, 10);
  for (const [r0, r1, o] of [[3.4, 4.6, 2.0], [4.6, 5.8, 1.2]]) {
    const a = arc(r0), b = arc(r1);
    for (const s of [-1, 1]) k.quad(D(s * r0, -3, o), D(s * r1, -3, o), D(s * r1, 6.5, o), D(s * r0, 6.5, o), M.stone, 0), k.quad(D(s * r0, -3, o), D(s * r0, -3, -4), D(s * r0, 6.5, -4), D(s * r0, 6.5, o), M.stone, 0), k.quad(D(s * r1, -3, o), D(s * r1, -3, -4), D(s * r1, 6.5, -4), D(s * r1, 6.5, o), M.stone, 0);
    for (let i = 0; i < 12; i++) { const q = (p: readonly (readonly [number, number])[], j: number, f: number) => D(p[j][0], p[j][1], f); k.quad(q(a, i, o), q(a, i + 1, o), q(b, i + 1, o), q(b, i, o), M.stone, 0); k.quad(q(b, i, o), q(b, i + 1, o), q(b, i + 1, -4), q(b, i, -4), M.stone, 0); k.quad(q(a, i, o), q(a, i + 1, o), q(a, i + 1, -4), q(a, i, -4), M.stone, 0); }
  }
  // the roof: a field nobody has mown, inside a broken rim
  const dice = rng(12);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2, b = ((i + 1) / 72) * Math.PI * 2, P = (q: number, d: number, y: number): [number, number, number] => [x + Math.sin(q) * d, top + y, z + Math.cos(q) * d];
    const h = 0.7 + (dice() < 0.4 ? dice() * 0.35 : 0);
    k.quad(P(a, rTop - 1.6, -0.1), P(b, rTop - 1.6, -0.1), P(b, rTop - 1.6, h), P(a, rTop - 1.6, h), M.stone, 0);
    k.quad(P(a, rTop + 1.1, h), P(b, rTop + 1.1, h), P(b, rTop - 1.6, h), P(a, rTop - 1.6, h), M.stone, 0);
    k.quad(P(a, rTop + 1.3, -1.5), P(b, rTop + 1.3, -1.5), P(b, rTop + 1.1, h), P(a, rTop + 1.1, h), M.stone, 0);
  }
  const roof = mesh(new THREE.CircleGeometry(rTop - 1.2, 64).rotateX(-Math.PI / 2).translate(x, top, z), new THREE.ShaderMaterial({
    uniforms: U, vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vW; ${COMMON} void main() { vec3 n = vec3(0.0, 1.0, 0.0); gl_FragColor = vec4(air(cel(meadow(vW.xz, vW.y), shade(vW, n)), vW), 1.0); }`,
  }));
  // a round hut where the stairs come out: only its doorway matters
  land.posts.push({ x, z: z - 16, r: 3.4, top: top + 9 });
  k.turn(x, top, z - 16, [[3.4, 0, M.stone], [3.2, 4, M.stone], [3.7, 4.1, M.stone], [3.6, 4.6, M.stone], [0, 7.4, 0]], 0, 24);
  k.box(x - 1, top, z - 13.2, x + 1, top + 2.6, z - 12.5, M.glow, 10);
  return [mesh(g), mesh(k.geometry()), roof];
}

function stones(land: Land): { objects: THREE.Object3D[]; beams: THREE.Mesh[] } {
  const parts: THREE.BufferGeometry[] = [], beams: THREE.Mesh[] = [], dice = rng(31);
  const stand = (x: number, z: number, y: number, h: number, w: number, turn: number, lean: number, id: number) => {
    const s = loft([ring(0, -1, 0, w, w * 0.55), ring(0, h * 0.3, 0, w * 1.05, w * 0.6), ring(lean * 0.4, h * 0.7, 0, w * 0.86, w * 0.5), ring(lean, h, 0, w * 0.5, w * 0.34)], M.stone, 9);
    s.rotateY(turn).translate(x, y, z);
    parts.push(s);
    if (id < 0) return;
    // a spiral cut into both faces
    const k = new Ink();
    for (const f of [-1, 1]) for (let i = 0; i < 46; i++) {
      const p = (j: number, o: number): [number, number, number] => { const a = j * 0.42, r = 0.07 + j * 0.0125 + o; const u = f * Math.cos(a) * r; return [u + lean * 0.33, h * 0.62 + Math.sin(a) * r, f * (w * 0.525 * Math.sqrt(Math.max(0.05, 1 - (u / (w * 0.92)) ** 2)) + 0.03)]; };
      k.quad(p(i, 0), p(i, 0.05), p(i + 1, 0.05), p(i + 1, 0), M.glow, id);
    }
    parts.push(k.geometry().rotateY(turn).translate(x, y, z));
  };
  STONES.forEach((s, id) => {
    const y = ground(s.x, s.z), face = Math.atan2(-s.x, -s.z);
    stand(s.x, s.z, y, 4.6, 1.05, face, 0.25, id);
    land.posts.push({ x: s.x, z: s.z, r: 1.0, top: y + 5 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + id, r = 8 + dice() * 1.5, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r, h = 0.7 + dice() * 1.3;
      stand(x, z, ground(x, z), h, 0.45 + dice() * 0.2, dice() * 6, (dice() - 0.5) * 0.5, -1);
      land.posts.push({ x, z, r: 0.5, top: ground(x, z) + h });
    }
    const beam = mesh(new THREE.CylinderGeometry(1.1, 1.1, 170, 20, 1, true).translate(0, 85, 0), new THREE.ShaderMaterial({
      uniforms: { ...U, uId: { value: id } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying float vY; varying vec3 vN, vE; void main() { vY = position.y; vec4 w = modelMatrix * vec4(position, 1.0); float d = distance(w.xyz, cameraPosition); w.xz += normal.xz * d * 0.004; vN = normal; vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying float vY; varying vec3 vN, vE; uniform float uTime, uSung[5]; uniform int uId; void main() { float f = abs(dot(normalize(vN.xz), normalize(vE.xz))), d = length(vE); float a = f * f * (1.0 - vY / 170.0) * smoothstep(8.0, 40.0, d) * (0.20 + 0.03 * sin(uTime * 1.7 + vY * 0.1)) * (1.0 - uSung[uId]); gl_FragColor = vec4(vec3(1.0, 0.90, 0.62) * a, 1.0); }',
    }));
    beam.position.set(s.x, y, s.z);
    beams.push(beam);
  });
  // the last one, on the roof
  stand(TOWER.x, TOWER.z + 6, TOWER.top, 3.4, 0.9, 0, 0.2, -1);
  land.posts.push({ x: TOWER.x, z: TOWER.z + 6, r: 0.95, top: TOWER.top + 4 });
  // posts of a fence long gone, on the way to the tower
  const k = new Ink();
  for (let i = 0; i < 26; i++) { const x = -95 + i * 6.4 + (dice() - 0.5), z = -118 - i * 0.6 + Math.sin(i * 0.4) * 5, y = ground(x, z); if (dice() < 0.25) continue; k.box(x - 0.08, y - 0.5, z - 0.08, x + 0.08, y + 1.5 + dice() * 0.4, z + 0.08, M.bark, 0, { ix: 0.02, iz: 0.02 }); }
  parts.push(k.geometry());
  return { objects: [mesh(mergeGeometries(parts)!)], beams };
}

function growth(land: Land): THREE.Object3D[] {
  const dice = rng(77), blob = (list: number[][]) => mergeGeometries(list.map(([x, y, z, r, q]) => {
    const g = new THREE.IcosahedronGeometry(r, 3), p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), m = 0.84 + 0.34 * fbm((a / r) * 1.7 + 5 + x, (b / r) * 1.7 + 5 + (c / r) * 1.9, 3, 3); n.setXYZ(i, a / r, b / r, c / r); p.setXYZ(i, a * m + x, b * m * q + y, c * m + z); }
    const f = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { f[i * 4 + 2] = M.leaf; }
    g.setAttribute('aFace', new THREE.BufferAttribute(f, 4));
    return g;
  }))!;
  const bush = blob([[0, 0.3, 0, 0.75, 0.75], [0.6, 0.2, 0.2, 0.55, 0.7], [-0.55, 0.15, -0.1, 0.5, 0.7]]);
  const crown = blob([[-0.5, 4.6, 0, 1.7, 0.72], [-1.8, 4.3, 0.5, 1.2, 0.7], [0.7, 4.1, -0.5, 1.2, 0.7], [-0.9, 5.4, -0.3, 1.1, 0.7], [-2.6, 4.7, -0.4, 0.8, 0.7]]);
  const trunk = mergeGeometries([loft([ring(0, -0.6, 0, 0.34), ring(0.05, 1, 0, 0.21), ring(-0.1, 2.4, 0, 0.17), ring(-0.6, 4.3, 0, 0.11)], M.bark, 8), loft([ring(-0.05, 2.1, 0, 0.1), ring(0.6, 3.9, -0.4, 0.06)], M.bark, 6), loft([ring(-0.2, 2.7, 0, 0.1), ring(-1.6, 4.1, 0.4, 0.05)], M.bark, 6)])!;
  const bushes: THREE.Matrix4[] = [], trees: THREE.Matrix4[] = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const put = (list: THREE.Matrix4[], x: number, z: number, y: number, s: number, turn: number) => list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, turn), new THREE.Vector3(s, s, s)));
  const clear = (x: number, z: number, r: number) => STONES.every((s) => Math.hypot(x - s.x, z - s.z) > r + 10) && Math.hypot(x - doorAt(0).x, z - doorAt(0).z) > 16 + r && Math.hypot(x - TOWER.x, z - TOWER.z) > TOWER.r + 3;
  for (let i = 0; i < 5200; i++) {
    const x = (dice() - 0.5) * 1300, z = (dice() - 0.5) * 1300, y = ground(x, z), thick = fbm(x * 0.012 + 31, z * 0.022 + 31, 3, 9), s = dice(), t = dice() * 6.3;
    if (y < 4 || !clear(x, z, 1)) continue;
    if (thick > 0.6 && bushes.length < 1500 && Math.hypot(x, z) > 14) put(bushes, x, z, y, 0.4 + s * s * 1.2, t);
    // trees all lean the way the wind blows
    if (dice() < 0.03 && Math.hypot(x, z) > 60 && (Math.abs(x + 10) > 45 || z > 20 || z < -260)) { const k = 0.9 + s * 0.8; put(trees, x, z, y, k, (dice() - 0.5) * 0.7); land.posts.push({ x, z, r: 0.35 * k, top: y + 4 * k }); }
  }
  // brambles against the foot of the tower
  for (let i = 0; i < 260; i++) { const a = dice() * 6.283, d = TOWER.r + 4.5 + dice() * 9, x = TOWER.x + Math.sin(a) * d, z = TOWER.z + Math.cos(a) * d; if (Math.hypot(x - doorAt(5).x, z - doorAt(5).z) > 9) put(bushes, x, z, ground(x, z) - 0.1, 0.7 + dice() * 1.6, dice() * 6); }
  put(trees, TOWER.x + 17, TOWER.z - 6, TOWER.top, 1.7, 0.2);
  land.posts.push({ x: TOWER.x + 17, z: TOWER.z - 6, r: 0.6, top: TOWER.top + 7 });
  return ([[bush, bushes], [crown, trees], [trunk, trees]] as const).map(([g, list]) => { const m = new THREE.InstancedMesh(g, material, list.length); list.forEach((t, i) => m.setMatrixAt(i, t)); m.frustumCulled = false; return m; });
}

export function buildLand(): { land: Land; casters: THREE.Object3D[]; rest: THREE.Object3D[] } {
  const land = new Land(), s = stones(land);
  return {
    land,
    casters: [hills(), ...tower(land), ...s.objects, ...growth(land)],
    rest: [sea(), grass(64000, 84, 0.72, 0.075, 0), grass(34000, 330, 1.05, 0.34, 34), ...s.beams],
  };
}
