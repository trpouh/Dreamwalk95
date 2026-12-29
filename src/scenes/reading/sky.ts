import * as THREE from 'three';
import { rng } from '../../core/noise';
import { canvasTexture, paint, shared } from './paint';

/**
 * Everything too far away to reach. It is painted on flats that travel with
 * the eye, placed in the picture's own units: 1205 to the metre at 1 m, x from
 * the middle, y up from the horizon. Drawn back to front, without depth.
 *
 * The clouds were modelled and lit in Blender (tools/reading): R sun from the
 * left, G open sky, B low sun from the right, A outline.
 */

const F = 1205, D = 700;
const BASE = `${import.meta.env.BASE_URL}models/`;

interface Sheet { map: 'massif' | 'hump' | 'tower' | 'puffs'; x0: number; x1: number; y0: number; y1: number; order: number; az?: number; scale?: number; grow: number }
const SHEETS: Sheet[] = [
  { map: 'tower', x0: 621, x1: 1321, y0: -40, y1: 740, order: 3, grow: 0.8 },
  { map: 'massif', x0: -679, x1: 761, y0: -40, y1: 920, order: 4, grow: 1 },
  { map: 'hump', x0: -679, x1: -59, y0: -40, y1: 460, order: 7, grow: 0.5 },
  { map: 'puffs', x0: 60, x1: 1160, y0: -40, y1: 282, order: 8, grow: 0.35 },
  { map: 'puffs', x0: -1330, x1: -560, y0: -36, y1: 236, order: 8, grow: 0.35 },
  // the rest of the horizon
  { map: 'hump', x0: -310, x1: 310, y0: -40, y1: 460, order: 3, az: -1.25, grow: 0.7 },
  { map: 'puffs', x0: -650, x1: 650, y0: -40, y1: 340, order: 8, az: -1.45, grow: 0.4 },
  { map: 'massif', x0: -720, x1: 720, y0: -40, y1: 760, order: 4, az: -2.35, grow: 1 },
  { map: 'puffs', x0: -650, x1: 650, y0: -40, y1: 300, order: 8, az: -2.55, grow: 0.4 },
  { map: 'tower', x0: -350, x1: 350, y0: -40, y1: 700, order: 4, az: 3.0, grow: 0.8 },
  { map: 'puffs', x0: -650, x1: 650, y0: -40, y1: 330, order: 8, az: 2.75, grow: 0.4 },
  { map: 'massif', x0: -650, x1: 650, y0: -40, y1: 640, order: 4, az: 2.0, grow: 1 },
  { map: 'puffs', x0: -650, x1: 650, y0: -40, y1: 320, order: 8, az: 1.65, grow: 0.4 },
  { map: 'hump', x0: -310, x1: 310, y0: -40, y1: 420, order: 7, az: 1.2, grow: 0.6 },
];

interface Ball { x: number; y: number; r: number; order: number; halo?: boolean }
const BALLS: Ball[] = [
  { x: 401, y: 742, r: 430, order: 1 },
  { x: 613, y: 228, r: 205, order: 5 },
  { x: 38, y: 142, r: 71, order: 6, halo: true },
  { x: -632, y: 182, r: 82, order: 5 },
];

/** R ink lines, G windows, B tone of each panel. */
function panels(): THREE.CanvasTexture {
  const n = 2048, r = rng(19);
  return canvasTexture(n, n, (g) => {
    g.fillStyle = 'rgb(0,0,128)';
    g.fillRect(0, 0, n, n);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 900; i++) {
      const w = 30 + r() * 240, h = 16 + r() * 90, x = r() * n, y = r() * n;
      g.fillStyle = `rgba(0,0,${(70 + r() * 120) | 0},0.45)`;
      for (const dx of [0, -n]) for (const dy of [0, -n]) g.fillRect(x + dx, y + dy, w, h);
    }
    g.globalCompositeOperation = 'lighter';
    const line = (x: number, y: number, w: number, h: number, k: number) => {
      g.fillStyle = `rgb(${k | 0},0,0)`;
      for (const dx of [0, -n]) for (const dy of [0, -n]) g.fillRect(x + dx, y + dy, w, h);
    };
    for (let y = 0; y < n; y += n / 8) line(0, y, n, 5, 200);
    for (let i = 0; i < 15000; i++) {
      const x = r() * n, y = r() * n, long = 10 + r() * r() * 96, k = 90 + r() * 165, t = 1.4 + r() * 1.4;
      if (r() < 0.58) line(x, y, long, t, k); else line(x, y, t, long * 0.6, k);
      if (r() < 0.14) for (let j = 1; j < 4; j++) line(x, y + j * 7, long, 1.6, k * 0.8);
    }
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgb(0,${(120 + r() * 135) | 0},0)`;
      g.fillRect(r() * n, r() * n, 3 + r() * 9, 3 + r() * 3);
    }
  });
}

export interface Sky { group: THREE.Group; loading: Promise<THREE.Texture[]>; grow: { value: number }; drift: { value: number }; turn: { value: number }; lift: { value: number }; birds: { value: number } }

export function buildSky(): Sky {
  const group = new THREE.Group();
  const add = (o: THREE.Mesh | THREE.Points, order: number) => { o.renderOrder = -50 + order; o.frustumCulled = false; group.add(o); };
  const off = { depthWrite: false, transparent: true } as const;
  // pushed back to the very end of the depth range, so that anything real covers it
  const FAR = 'gl_Position.z = gl_Position.w * 0.999995;';

  add(new THREE.Mesh(new THREE.SphereGeometry(D * 1.4, 48, 32), paint(/* glsl */ `
    varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ${FAR} }`, /* glsl */ `
    varying vec3 vD;
    void main() {
      vec3 d = normalize(vD);
      vec3 c = skyAt(d.y);
      // dry brush, barely there
      float b = fbm3(vec2(atan(d.x, d.z) * 14.0, d.y * 60.0)) + 0.5 * vn(d.xy * 420.0);
      c *= 0.965 + 0.05 * b;
      float s = max(dot(d, uSun), 0.0);
      c += uSunC * (0.10 * pow(s, 6.0) + 0.35 * pow(s, 90.0)) * smoothstep(-0.05, 0.1, d.y);
      if (uStars > 0.01) {
        vec3 q = d * 90.0, i = floor(q);
        float h = h21(i.xy + i.z * 17.3);
        vec3 o = vec3(h, fract(h * 57.0), fract(h * 91.0)) * 0.6 + 0.2;
        float star = smoothstep(0.13, 0.02, length(fract(q) - o)) * step(0.86, h);
        c += uStars * star * vec3(0.95, 0.95, 0.85) * (0.6 + 0.4 * sin(uTime * (0.6 + h) + h * 90.0)) * smoothstep(0.02, 0.3, d.y);
      }
      gl_FragColor = vec4(c, 1.0);
    }`, {}, { ...off, side: THREE.BackSide })), 0);

  /* ---------------- spheres ---------------- */
  const turn = { value: 0 }, lift = { value: 0 }, map = { value: panels() };
  for (const b of BALLS) {
    const R = (b.r / F) * D;
    if (b.halo) {
      add(new THREE.Mesh(new THREE.CircleGeometry(R * 1.34, 64), paint(/* glsl */ `
        uniform float uLift; varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(0.0, uLift, 0.0), 1.0); ${FAR} }`, /* glsl */ `
        varying vec2 vUv; void main() { float r = length(vUv);
          float a = smoothstep(1.0, 0.8, r) * 0.4 + smoothstep(0.02, 0.0, abs(r - 0.87)) * 0.35;
          gl_FragColor = vec4(mix(uShade, uLit, 0.45), a * smoothstep(1.0, 0.95, r)); }`, { uLift: lift }, off)), b.order);
      group.children.at(-1)!.position.set((b.x / F) * D, (b.y / F) * D, -D);
    }
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), paint(/* glsl */ `
      uniform float uLift; varying vec3 vN, vE; varying vec2 vUv;
      void main() { vUv = uv; vN = normal; vec3 p = position + vec3(0.0, uLift, 0.0); vec4 w = modelMatrix * vec4(p, 1.0); vE = normalize(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w; ${FAR} }`, /* glsl */ `
      uniform sampler2D uMap; uniform float uTurn, uSize; varying vec3 vN, vE; varying vec2 vUv;
      void main() {
        vec3 n = normalize(vN);
        vec2 uv = vec2((vUv.x + uTurn) * 3.0, vUv.y * 1.5) * uSize;
        vec4 t = texture2D(uMap, uv);
        vec4 fine = texture2D(uMap, uv * 2.0 + 0.37);
        float rim = 1.0 - max(dot(n, vE), 0.0);
        float sun = max(dot(n, uSun), 0.0);
        // tall bands of darker plates
        float band = smoothstep(0.35, 0.6, vn(vec2((vUv.x + uTurn) * 40.0, floor(vUv.y * 16.0)))) * 0.5 + smoothstep(0.4, 0.62, vn(vec2(floor(vUv.y * 16.0) * 3.1, 4.0))) * 0.5;
        float tone = 0.80 + 0.22 * n.y + 0.42 * sun - 0.17 * band * (1.0 - rim) + (t.b - 0.5) * 0.34;
        vec3 c = uBall * tone;
        c = mix(c, uLow, 0.12 + 0.42 * pow(rim, 3.0) + 0.18 * smoothstep(0.1, -0.9, n.y));
        c = mix(c, c * vec3(0.34, 0.42, 0.5), clamp(t.r * 0.8 + fine.r * 0.4, 0.0, 1.0) * (0.85 - 0.45 * pow(rim, 2.0)));
        c += vec3(1.0, 0.72, 0.36) * t.g * uGlow * (0.7 + 0.3 * sin(uTime * 0.5 + t.g * 60.0));
        c += vec3(0.5, 0.35, 0.15) * fine.g * uGlow * 0.6;
        gl_FragColor = vec4(c, 1.0);
      }`, { uMap: map, uTurn: turn, uSize: { value: b.r > 300 ? 1 : b.r > 150 ? 0.6667 : 0.3334 }, uLift: lift }, off), );
    mesh.position.set((b.x / F) * D, (b.y / F) * D, -D);
    mesh.rotation.z = 0.05;
    add(mesh, b.order);
  }

  /* ---------------- clouds ---------------- */
  const grow = { value: 1 }, drift = { value: 0 };
  const clouds: Record<string, THREE.IUniform> = {};
  const loading = Promise.all((['massif', 'hump', 'tower', 'puffs'] as const).map(async (name) => {
    clouds[name] = { value: null };
    const image = await new THREE.ImageBitmapLoader().setOptions({ colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' }).loadAsync(`${BASE}reading-${name}.webp`);
    const t = new THREE.Texture(image);
    t.flipY = false;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return (clouds[name].value = t);
  }));
  SHEETS.forEach((s, i) => {
    const w = ((s.x1 - s.x0) / F) * D, h = ((s.y1 - s.y0) / F) * D, az = s.az ?? 0;
    const g = new THREE.PlaneGeometry(w, h, 1, 1).translate((((s.x0 + s.x1) / 2) / F) * D, h / 2 + (s.y0 / F) * D, -D);
    const mesh = new THREE.Mesh(g, paint(/* glsl */ `
      uniform float uGrow, uK; varying vec2 vUv; varying vec3 vP;
      void main() { vUv = uv; vec3 p = position; p.y *= 1.0 + (uGrow - 1.0) * uK; vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); ${FAR} }`, /* glsl */ `
      uniform sampler2D uMap; uniform float uAz, uSeed, uDrift, uAspect, uGrow; varying vec2 vUv; varying vec3 vP;
      void main() {
        // the heap turns over slowly, more at the top than at the bottom
        vec2 q = vUv * vec2(uAspect, 1.0) * 7.0 + uSeed;
        vec2 e = vec2(vn(q + vec2(uDrift, 0.0)) - vn(q + vec2(0.0, 40.0)), vn(q + vec2(9.0, -uDrift)) - vn(q + 23.0)) * 0.011 * smoothstep(0.0, 0.6, vUv.y);
        vec4 t = texture2D(uMap, vUv + e * vec2(1.0 / uAspect, 1.0));
        if (t.a < 0.01) discard;
        // where the sun is, seen from this flat: left/right, and in front/behind
        vec2 left = vec2(-cos(uAz), -sin(uAz)), away = vec2(sin(uAz), -cos(uAz)), s = uSun.xz / max(length(uSun.xz), 1e-3);
        float l = dot(s, left), back = max(dot(s, away), 0.0);
        float lit = mix(t.b, t.r, smoothstep(-0.55, 0.45, l)) * (1.0 - 0.35 * back);
        lit = smoothstep(0.3, 0.84, lit) * mix(0.62, 1.0, smoothstep(0.0, 0.5, vUv.y));
        float open = smoothstep(0.5, 1.02, t.g);
        float low = smoothstep(0.55, 0.0, vP.y / ${(D * 0.55).toFixed(1)});
        float brush = fbm3(vUv * vec2(uAspect, 1.0) * vec2(70.0, 90.0) + e * 200.0) - 0.5;
        vec3 c = mix(uDeep, uShade, clamp(open * 0.95 + brush * 0.4 - 0.3 * low, 0.0, 1.0));
        c = mix(c, uLit, clamp(lit * (1.0 + brush * 0.5), 0.0, 1.0));
        c = mix(c, uLit, back * smoothstep(0.98, 0.4, t.a) * 0.6);
        c = mix(c, uHaze, 0.42 * smoothstep(0.16, -0.02, vP.y / ${D.toFixed(1)}));
        // grain of the board shows through the lights
        c *= 0.97 + 0.06 * vn(gl_FragCoord.xy * 0.7);
        gl_FragColor = vec4(c, t.a);
      }`, { uMap: clouds[s.map], uAz: { value: az }, uSeed: { value: i * 13.7 }, uDrift: drift, uAspect: { value: w / h }, uGrow: grow, uK: { value: s.grow } }, off));
    mesh.rotation.y = -az;
    add(mesh, s.order);
  });

  /* ---------------- birds ---------------- */
  const birds = { value: 0 }, r = rng(3), n = 46, pos: number[] = [], bird: number[] = [];
  for (let i = 0; i < n; i++) {
    const s: [number, number, number, number] = [r() * 2 - 1, r() * 2 - 1, r(), r()];
    for (const [x, y] of [[-1, 0.35], [0, 0], [0, -0.22], [1, 0.35], [0, -0.22], [0, 0]]) { pos.push(x, y, 0); bird.push(...s); }
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bg.setAttribute('bird', new THREE.Float32BufferAttribute(bird, 4));
  add(new THREE.Mesh(bg, paint(/* glsl */ `
    attribute vec4 bird; uniform float uTime, uBirds;
    void main() {
      float t = uTime * 0.02 + bird.z * 0.05;
      vec3 c = vec3(sin(t * 6.283) * 330.0 + bird.x * 60.0, 210.0 + bird.y * 34.0 + 14.0 * sin(uTime * 0.35 + bird.w * 6.0), -620.0);
      c.x += 9.0 * sin(uTime * 0.5 + bird.w * 20.0);
      float flap = sin(uTime * (7.0 + bird.w * 3.0) + bird.z * 30.0);
      vec3 p = position; p.y += abs(p.x) * flap * 0.6; 
      gl_Position = projectionMatrix * modelViewMatrix * vec4(c + p * (2.6 + bird.z * 1.4) * step(bird.w, uBirds), 1.0); ${FAR}
    }`, /* glsl */ `void main() { gl_FragColor = vec4(mix(uDeep * 0.35, uLit, 0.12), 1.0); }`, { uBirds: birds }, { ...off, side: THREE.DoubleSide })), 9);

  void shared;
  return { group, loading, grow, drift, turn, lift, birds };
}
