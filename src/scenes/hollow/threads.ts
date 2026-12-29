import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../../core/noise';
import plan from './plan.json';
import { COMMON, hollowMaterial, shared } from './shading';
import { groundAt } from './world';

/** Everything the mycelium does that stands up from the ground. */

const RIBS = 9;
/** Ribbons that always face the camera, `t` along them in uv.y. */
function ribbon(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(), p: number[] = [], idx: number[] = [];
  for (let i = 0; i <= RIBS; i++) {
    p.push(-1, i / RIBS, 0, 1, i / RIBS, 0);
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  return g;
}

/** Feelers that rear up along the front of the growing web and lean towards you. */
export function buildFeelers(): { mesh: THREE.Mesh; update(x: number, z: number, front: number): void } {
  const n = 130, r = rng(9), g = ribbon(), seat = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  g.instanceCount = n;
  g.setAttribute('seat', seat);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...shared },
    vertexShader: /* glsl */ `
      ${COMMON.replace(/vec3 develop[\s\S]*?\n  }\n/, '')}
      attribute vec4 seat; varying float vT, vK, vS;
      void main() {
        float t = position.y, k = fract(seat.w * 7.13), H = (0.35 + 0.95 * k * k) * uThreads;
        vec2 lean = normalize(uPrey.xy - seat.xz + 1e-4);
        float sway = sin(uTime * (0.8 + k) + seat.w * 40.0 + t * 3.0);
        vec3 c = seat.xyz + vec3(lean.x, 0.0, lean.y) * t * t * H * (0.9 + 0.3 * sway) + vec3(-lean.y, 0.0, lean.x) * sway * 0.14 * t * H;
        c.y += H * (t - 0.42 * t * t);
        vec3 side = normalize(cross(vec3(lean.x, 0.8, lean.y), c - cameraPosition));
        c += side * position.x * mix(0.013, 0.003, t);
        vT = t; vK = k; vS = position.x;
        gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uThreads; varying float vT, vK, vS;
      void main() {
        float a = (0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * 3.0 - vT * 5.0 + vK * 30.0), 3.0)) * uThreads;
        a += smoothstep(0.86, 1.0, vT) * uThreads;
        gl_FragColor = vec4(vec3(0.42, 1.0, 0.82) * a * 0.62, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 11;
  const spot = Array.from({ length: n }, () => ({ a: r() * 6.283, d: r(), x: NaN, z: NaN }));
  return {
    mesh,
    update(x, z, front) {
      mesh.visible = shared.uThreads.value > 0.01;
      if (!mesh.visible) return;
      let moved = false;
      spot.forEach((s, i) => {
        // a feeler keeps its place until the front has left it behind
        const d = Math.hypot(s.x - x, s.z - z);
        if (d > front - 0.6 && d < front + 6.5) return;
        moved = true;
        s.a = Math.random() * 6.283;
        const q = front + 0.4 + s.d * s.d * 5;
        s.x = x + Math.sin(s.a) * q;
        s.z = z + Math.cos(s.a) * q;
        const bare = plan.stones.some((k) => Math.hypot(s.x - k[0], s.z - k[1]) < k[2]);
        seat.setXYZW(i, s.x, bare ? -99 : groundAt(s.x, s.z) - 0.05, s.z, Math.random());
      });
      if (moved) seat.needsUpdate = true;
    },
  };
}

/** The curtain of threads that closes the three arches. `open` 0..1 draws it aside. */
export function buildCurtain(): { mesh: THREE.Group; set(open: number): void } {
  const [x, , z, , , R] = plan.shrooms.hall, open = { value: 0 }, group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { ...shared, uOpen: open },
    vertexShader: 'varying vec3 vW; varying vec2 vU; void main() { vU = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform float uOpen; varying vec3 vW; varying vec2 vU;
      void main() {
        float t = clamp(vU.x, -1.0, 1.0), H = 0.52 + 0.48 * pow(max(0.0, 1.0 - pow(abs(t), 1.7)), 0.8);
        if (vU.y > H + 0.02) discard;
        // drawn aside like cloth
        float gone = uOpen * 1.15 * (1.0 - 0.25 * vU.y);
        if (abs(t) < gone) discard;
        float q = sign(t) * (abs(t) - gone) / max(1.0 - gone, 0.02);
        float s1 = texture2D(uDetail, vec2(q * 0.42 + 0.1, vU.y * 0.035 + uTime * 0.0012)).g, s2 = texture2D(uDetail, vec2(q * 1.3, vU.y * 0.05)).g;
        float th = smoothstep(0.42, 0.66, s1 * 0.62 + s2 * 0.45);
        float glow = 0.35 + 0.65 * smoothstep(1.0, 0.0, vU.y);
        vec3 c = AMBER * vec3(1.0, 1.2, 1.7) * glow * mix(0.30, 0.035, th) + vec3(0.02, 0.017, 0.012) * th + lampLight(vW, vec3(0.0, 0.3, 1.0)) * 0.09;
        c += MYCEL * smoothstep(0.03, 0.0, abs(s1 - 0.52)) * 0.05 * (0.5 + 0.5 * sin(uTime * 1.2 - vU.y * 9.0));
        gl_FragColor = vec4(develop(addFog(c, vW)), mix(0.55, 0.97, th));
      }`,
  });
  for (const [a, w, h] of plan.arches) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.02, 1, 1).translate(0, 0.5, 0), mat), d = (R + plan.hall.r) / 2;
    m.position.set(x + Math.sin(a) * d, plan.hall.y, z + Math.cos(a) * d);
    m.rotation.y = a;
    m.scale.set(w, h, 1);
    m.renderOrder = 9;
    group.add(m);
  }
  return { mesh: group, set(v) { open.value = v; group.visible = v < 0.995; } };
}

/** A mushroom the height of a person with a lamp inside, for each place you were caught. */
export function buildKeepsakes(): { mesh: THREE.Group; add(x: number, z: number): void; clear(): void; update(dt: number): void; at: number[][] } {
  const group = new THREE.Group(), at: number[][] = [], grown: number[] = [];
  const profile = (p: number[][], seg: number) => new THREE.LatheGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(q[0], q[1], 0))).getPoints(18).map((q) => new THREE.Vector2(Math.max(0.001, q.x), q.y)), seg);
  const light = (g: THREE.BufferGeometry, sky: number, warm: number) => {
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([Math.sqrt(sky / plan.range[0]), Math.sqrt(warm / plan.range[1]), 0.3], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const uv = g.attributes.uv as THREE.BufferAttribute, p = g.attributes.position;
    for (let i = 0; i < n; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    return g;
  };
  const cap = light(profile([[0.6, 1.36], [0.72, 1.36], [0.7, 1.46], [0.5, 1.68], [0.22, 1.86], [0, 1.92]], 28), 0.8, 0.02);
  const under = light(profile([[0.1, 1.44], [0.3, 1.44], [0.62, 1.37]], 28), 0.05, 1.6);
  const stem = light(profile([[0.24, -0.3], [0.17, 0.1], [0.11, 0.7], [0.13, 1.45]], 14), 0.4, 0.25);
  const lamp = light(mergeGeometries([new THREE.SphereGeometry(0.075, 12, 8).translate(0, 1.33, 0)])!, 0, 0);
  const mats = ['shingle', 'gill', 'stem', 'lamp'].map((m) => { const k = hollowMaterial(m, 0.72); k.side = THREE.DoubleSide; return k; });
  const set = new THREE.Group();
  [cap, under, stem, lamp].forEach((g, i) => set.add(new THREE.Mesh(g, mats[i])));
  for (let i = 0; i < 8; i++) { const c = set.clone(); c.visible = false; group.add(c); grown.push(0); }
  let next = 0;
  return {
    mesh: group, at,
    add(x, z) {
      const c = group.children[next];
      c.position.set(x, groundAt(x, z), z);
      c.rotation.y = Math.random() * 6;
      c.visible = true;
      grown[next] = 0;
      at[next] = [x, z, 0.3];
      next = (next + 1) % 8;
    },
    clear() { group.children.forEach((c) => (c.visible = false)); at.length = 0; next = 0; },
    update(dt) { group.children.forEach((c, i) => { if (c.visible) { grown[i] = Math.min(1, grown[i] + dt / 5); const k = 1 - (1 - grown[i]) ** 3; c.scale.set(k, k, k); } }); },
  };
}

/** Six people drawn in threads around the hall, for as long as `uShow` lasts. */
export function buildWalkers(): { mesh: THREE.Mesh; show: { value: number } } {
  const r = rng(31), show = { value: 0 }, pos: number[] = [], info: number[] = [];
  const [hx, , hz] = plan.shrooms.hall;
  // rough capsule people; lines wind around them
  const parts: [number, number, number, number, number, number, number][] = [
    [0, 0.85, 0, 0, 1.42, 0, 0.19], [0, 1.66, 0, 0, 1.67, 0, 0.17], [-0.11, 0.05, 0.03, -0.1, 0.88, 0, 0.085], [0.12, 0.05, -0.06, 0.1, 0.88, 0, 0.085],
    [-0.24, 1.38, 0, -0.32, 0.8, 0.12, 0.055], [0.24, 1.38, 0, 0.3, 0.8, 0.02, 0.055],
  ];
  for (let k = 0; k < 6; k++) {
    const a = plan.arches[1][0] + Math.PI + (k - 2.5) * 0.52, cx = hx + Math.sin(a) * 5.2, cz = hz + Math.cos(a) * 5.2, tall = 0.92 + r() * 0.16, face = a + Math.PI;
    for (const [x0, y0, z0, x1, y1, z1, rad] of parts) {
      for (let s = 0; s < 5; s++) {
        const turns = (r() < 0.5 ? -1 : 1) * (1.5 + r() * 3), p0 = r() * 6.28, n = 46;
        let last: number[] | null = null;
        for (let i = 0; i <= n; i++) {
          const t = i / n, w = p0 + turns * t * 6.28, e = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 6)), q = rad * (0.75 + 0.25 * e) * (0.95 + r() * 0.12);
          const cap = rad > 0.16 && y1 - y0 < 0.1 ? Math.sin(t * Math.PI) : 1;
          const lx = x0 + (x1 - x0) * t + Math.cos(w) * q * cap, lz = z0 + (z1 - z0) * t + Math.sin(w) * q * cap;
          const ly = cap === 1 ? y0 + (y1 - y0) * t : y0 + Math.cos(t * Math.PI) * rad * 1.1;
          const v = [cx + (lx * Math.cos(face) + lz * Math.sin(face)) * tall, plan.hall.y + ly * tall, cz + (-lx * Math.sin(face) + lz * Math.cos(face)) * tall];
          if (last) { pos.push(...last, ...v); info.push(k, r(), k, r()); }
          last = v;
        }
      }
    }
    // roots that tie each of them to the floor's middle
    for (let s = 0; s < 7; s++) {
      let last: number[] | null = null;
      const o = (r() - 0.5) * 0.6;
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, b = a + o * (1 - t) * 1.4 + Math.sin(t * 9 + s) * 0.05, d = 0.6 + 4.6 * t;
        const v = [hx + Math.sin(b) * d, plan.hall.y + 0.03 + 0.05 * Math.sin(t * 7 + s), hz + Math.cos(b) * d];
        if (last) { pos.push(...last, ...v); info.push(k, r(), k, r()); }
        last = v;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('info', new THREE.Float32BufferAttribute(info, 2));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, uShow: show },
    vertexShader: /* glsl */ `
      uniform float uTime, uShow; attribute vec2 info; varying float vA;
      void main() {
        float k = clamp(uShow * 2.2 - info.x * 0.2, 0.0, 1.0), top = k * 2.1;
        float y = position.y - ${plan.hall.y.toFixed(2)};
        vA = smoothstep(top, top - 0.5, y) * k * (0.55 + 0.45 * sin(uTime * 2.0 + info.y * 6.0 - y * 3.0));
        vec3 p = position + vec3(sin(uTime * 0.9 + y * 4.0 + info.x), 0.0, cos(uTime * 0.8 + y * 3.0 + info.x)) * 0.012;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: 'varying float vA; void main() { if (vA < 0.01) discard; gl_FragColor = vec4(vec3(0.55, 1.0, 0.85) * vA * 0.8, 1.0); }',
  });
  const mesh = new THREE.LineSegments(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 15;
  return { mesh: mesh as unknown as THREE.Mesh, show };
}
