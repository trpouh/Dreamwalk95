import * as THREE from 'three';
import { DISHES, HUT, SUN, sunlit } from './layout';
import { HAZE, HAZE_DENSITY } from './materials';

/** The salt plain with its shadows, the sky, and what the truck leaves behind. */

/** Shadow of one dish on the ground, as seen from above, around its centre. */
const MASK = { size: 256, x0: -70, z0: -130, span: 200 };
function shadowMask(flip: number): THREE.DataTexture {
  const n = MASK.size, d = new Uint8Array(n * n * 4), hit = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = MASK.x0 + ((i + 0.5) / n) * MASK.span, z = MASK.z0 + ((j + 0.5) / n) * MASK.span;
      hit[j * n + i] = sunlit(x * flip, 0.05, z * flip, flip, 0.7) ? 0 : 1;
    }
  }
  // soften, and leave a clear border so clamped lookups read "no shadow"
  for (let j = 2; j < n - 2; j++) {
    for (let i = 2; i < n - 2; i++) {
      let sum = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) sum += hit[(j + b) * n + i + a];
      d[(j * n + i) * 4] = (sum / 9) * 255;
    }
  }
  const t = new THREE.DataTexture(d, n, n);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const HASH = /* glsl */ `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
`;

export function buildGround() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMask: { value: shadowMask(1) }, uMaskFlip: { value: shadowMask(-1) },
      uDish: { value: DISHES.map((d) => new THREE.Vector2(d.x, d.z)) },
      uSun: { value: SUN }, uHaze: { value: HAZE },
      uTruck: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMask, uMaskFlip;
      uniform vec2 uDish[${DISHES.length}];
      uniform vec3 uSun, uHaze, uTruck;
      varying vec3 vW;
      ${HASH}
      float mask(sampler2D t, vec2 d) {
        vec2 uv = (d - vec2(${MASK.x0.toFixed(1)}, ${MASK.z0.toFixed(1)})) / ${MASK.span.toFixed(1)};
        vec2 c = clamp(uv, 0.0, 1.0);
        return smoothstep(0.3, 0.7, textureLod(t, c, 0.0).r);
      }
      /** Does the ray from the ground towards the sun hit this box? */
      float box(vec3 o, vec3 d, vec3 lo, vec3 hi) {
        vec3 a = (lo - o) / d, b = (hi - o) / d;
        vec3 n = min(a, b), f = max(a, b);
        float t0 = max(max(n.x, n.y), n.z), t1 = min(min(f.x, f.y), f.z);
        return smoothstep(0.0, 0.25, t1 - max(t0, 0.0));
      }
      void main() {
        vec2 p = vW.xz;
        float dist = distance(vW, cameraPosition);
        float near = 1.0 - smoothstep(12.0, 70.0, dist);
        float n = fbm(p * 0.09), wide = fbm(p * vec2(0.012, 0.03) + 4.0);
        float k = 0.8 + n * 0.16 + wide * 0.14;
        k += (fbm(p * 1.7) - 0.47) * 0.2 * near + (vn(p * 14.0) - 0.5) * 0.08 * near;
        // old wheel ruts, circling the open side of the first dish and off along the row
        float lane = abs(length((p - vec2(-10.0, 0.0)) * vec2(1.0, 0.8)) - 30.0 - wide * 9.0);
        lane = min(lane, abs(p.x + 92.0 + wide * 9.0 + sin(p.y * 0.012) * 7.0));
        float rut = exp(-pow((lane - 1.0) / 0.35, 2.0)) + exp(-pow((lane - 2.7) / 0.5, 2.0)) * 0.6;
        k -= rut * 0.09 * (0.4 + n) * (1.0 - smoothstep(60.0, 220.0, dist));
        vec3 salt = vec3(0.85, 0.91, 0.915) * k;

        float shade = mask(uMask, p - uDish[0]), warm = exp(-dot(p - uDish[0], p - uDish[0]) / 1100.0);
        for (int i = 1; i < ${DISHES.length}; i++) {
          vec2 d = p - uDish[i];
          shade = max(shade, mask(uMaskFlip, d));
          warm = max(warm, exp(-dot(d, d) / 1100.0));
        }
        vec3 g = vec3(p.x, 0.0, p.y);
        if (dist < 160.0) {
          shade = max(shade, box(g, uSun, vec3(${HUT.x0.toFixed(1)} - 0.4, 0.0, ${HUT.z0.toFixed(1)}), vec3(${HUT.x1.toFixed(1)}, ${(HUT.y + HUT.h).toFixed(2)}, ${HUT.z1.toFixed(1)} + 0.4)));
          float s = sin(uTruck.z), c = cos(uTruck.z);
          vec2 q = p - uTruck.xy;
          vec3 o = vec3(q.x * c - q.y * s, 0.0, q.x * s + q.y * c);
          vec3 sd = vec3(uSun.x * c - uSun.z * s, uSun.y, uSun.x * s + uSun.z * c);
          shade = max(shade, box(o, sd, vec3(-1.1, 0.5, -2.7), vec3(1.1, 2.5, 2.7)));
          vec2 e = abs(o.xz) - vec2(1.0, 2.6);
          salt *= 1.0 - 0.45 * (1.0 - smoothstep(-0.3, 0.5, max(e.x, e.y)));
        }
        vec3 lit = salt * mix(vec3(1.03, 1.0, 0.95), vec3(1.08, 0.8, 0.68), warm * 0.6);
        vec3 dark = salt * mix(vec3(0.24, 0.38, 0.46), vec3(0.42, 0.33, 0.34), warm * 0.55);
        vec3 col = mix(lit, dark, shade);
        float fog = 1.0 - exp(-pow(dist * ${HAZE_DENSITY}, 2.0));
        gl_FragColor = vec4(mix(col, uHaze, fog), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000, 8, 8).rotateX(-Math.PI / 2), mat);
  mesh.frustumCulled = false;
  return {
    mesh,
    update(camera: THREE.Camera, truck: { x: number; z: number; yaw: number }) {
      mesh.position.set(camera.position.x, 0, camera.position.z);
      mat.uniforms.uTruck.value.set(truck.x, truck.z, truck.yaw);
    },
  };
}

export function buildSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uHaze: { value: HAZE }, uSun: { value: SUN } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 uHaze, uSun; varying vec3 vD;
      ${HASH}
      void main() {
        vec3 d = normalize(vD);
        float y = max(d.y, 0.0);
        vec3 c = mix(uHaze, vec3(0.135, 0.355, 0.44), smoothstep(0.0, 0.2, y));
        c = mix(c, vec3(0.075, 0.2, 0.295), smoothstep(0.12, 0.75, y));
        float s = max(dot(d, uSun), 0.0);
        c += vec3(0.5, 0.42, 0.3) * pow(s, 24.0) * 0.5 + vec3(1.0, 0.95, 0.85) * smoothstep(0.9992, 0.9996, s);
        c += (h21(gl_FragCoord.xy) - 0.5) * 0.012;
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

/** Wheel tracks: a ring buffer of flat quads, newest overwrites oldest. */
export class Tracks {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private next = 0;
  private last: (THREE.Vector3[] | null)[] = [null, null];

  constructor(private count = 1600) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(count * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(count * 8), idx: number[] = [];
    for (let i = 0; i < count; i++) {
      uv.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8);
      idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3);
    }
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
      vertexShader: 'varying vec2 vUv; varying float vD; void main() { vUv = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); vD = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 vUv; varying float vD;
        void main() {
          float e = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
          float tread = 0.75 + 0.25 * step(0.5, fract(vUv.y * 2.0 + abs(vUv.x - 0.5)));
          gl_FragColor = vec4(0.3, 0.36, 0.4, 0.34 * e * tread * (1.0 - smoothstep(60.0, 260.0, vD)));
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
  }

  /** Continues track `side` through the wheel at (x, z); `rx, rz` points right. */
  add(side: 0 | 1, x: number, z: number, rx: number, rz: number): void {
    const now = [new THREE.Vector3(x - rx * 0.17, 0.015, z - rz * 0.17), new THREE.Vector3(x + rx * 0.17, 0.015, z + rz * 0.17)];
    const old = this.last[side];
    if (old && old[0].distanceToSquared(now[0]) < 0.25) return;
    this.last[side] = now;
    if (!old || old[0].distanceToSquared(now[0]) > 25) return;
    [old[0], old[1], now[0], now[1]].forEach((p, i) => this.pos.setXYZ(this.next * 4 + i, p.x, p.y, p.z));
    this.pos.needsUpdate = true;
    this.next = (this.next + 1) % this.count;
  }

  clear(): void {
    (this.pos.array as Float32Array).fill(0);
    this.pos.needsUpdate = true;
    this.last = [null, null];
  }
}

/** Puffs of salt thrown up by the wheels. */
export class Dust {
  readonly points: THREE.Points;
  private readonly n = 220;
  private pos = new Float32Array(this.n * 3);
  private vel = new Float32Array(this.n * 3);
  private life = new Float32Array(this.n);
  private next = 0;
  private geo = new THREE.BufferGeometry();
  private size = new THREE.Vector2();

  constructor() {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('life', new THREE.BufferAttribute(this.life, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uRes: { value: 720 } },
      vertexShader: `attribute float life; uniform float uRes; varying float vL;
        void main() { vL = life; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m;
          gl_PointSize = life <= 0.0 ? 0.0 : uRes * (0.35 + (1.0 - life) * 1.9) / max(1.0, -m.z); }`,
      fragmentShader: `varying float vL;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.1, 1.0, d)) * vL * vL * 0.28;
          if (a < 0.004) discard; gl_FragColor = vec4(0.84, 0.86, 0.85, a); }`,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.onBeforeRender = (r) => {
      const rt = r.getRenderTarget();
      mat.uniforms.uRes.value = rt ? rt.height : r.getDrawingBufferSize(this.size).y;
    };
  }

  puff(x: number, z: number, vx: number, vz: number): void {
    const i = this.next, r = () => Math.random() - 0.5;
    this.next = (i + 1) % this.n;
    this.pos.set([x + r() * 0.5, 0.2, z + r() * 0.5], i * 3);
    this.vel.set([vx + r() * 1.6, 0.6 + Math.random() * 1.1, vz + r() * 1.6], i * 3);
    this.life[i] = 1;
  }

  update(dt: number): void {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] = Math.max(0, this.life[i] - dt * 0.55);
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.life.needsUpdate = true;
  }

  clear(): void { this.life.fill(0); }
}
