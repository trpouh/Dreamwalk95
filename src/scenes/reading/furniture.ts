import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { rng } from '../../core/noise';
import { BENCH, DESKS, TABLE } from './layout';
import { WORLD_VERT, paint } from './paint';

/** Carved desks, the leather bench, papers and cups, and the man who is already reading. */

type V = [number, number, number];
/** Surface kinds: 0 plain wood, 1 carved, 2 leather, 3 paper, 4 book cloth, 5 pale china. */
class Kit {
  p: number[] = []; n: number[] = []; c: number[] = []; u: number[] = []; i: number[] = [];
  hex(k: V[], col: V, kind: number): void {
    // corners: bottom 0-3 (counter-clockwise from above), top 4-7
    for (const q of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]]) {
      const at = this.p.length / 3, [a, b, , d] = q.map((j) => new THREE.Vector3(...k[j]));
      const e1 = b.clone().sub(a), e2 = d.clone().sub(a), n = e1.clone().cross(e2).normalize();
      const w = e1.length(), h = e2.length();
      q.forEach((j, m) => { this.p.push(...k[j]); this.n.push(n.x, n.y, n.z); this.c.push(...col, kind); this.u.push(m === 1 || m === 2 ? w : 0, m > 1 ? h : 0, w, h); });
      this.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: V, kind = 0): void {
    this.hex([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], col, kind);
  }
  /** A box lying turned about its middle. */
  lying(x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, col: V, kind: number): void {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (a: number, b: number, e: number): V => [x + a * c + b * s, y + e, z - a * s + b * c];
    const q: [number, number][] = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
    this.hex([...q.map(([a, b]) => at(a, b, 0)), ...q.map(([a, b]) => at(a, b, h))], col, kind);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.c, 4));
    g.setAttribute('size', new THREE.Float32BufferAttribute(this.u, 4));
    g.setIndex(this.i);
    return g;
  }
}

const WOOD: V = [0.36, 0.215, 0.175], DARK: V = [0.27, 0.16, 0.14], LEATHER: V = [0.40, 0.18, 0.13], PAPER: V = [0.86, 0.82, 0.72];
const COVERS: V[] = [[0.5, 0.26, 0.18], [0.3, 0.36, 0.4], [0.6, 0.48, 0.3], [0.36, 0.2, 0.18], [0.24, 0.3, 0.26]];

function pile(k: Kit, x: number, y: number, z: number, n: number, r: () => number): void {
  for (let i = 0; i < n; i++) {
    const w = 0.17 + r() * 0.07, d = 0.23 + r() * 0.08, h = 0.022 + r() * 0.03, yaw = (r() - 0.5) * 0.9 + 1.5, c = COVERS[Math.floor(r() * COVERS.length)];
    k.lying(x, y, z, w, 0.004, d, yaw, c, 4);
    k.lying(x, y + 0.004, z, w - 0.012, h, d - 0.012, yaw, PAPER, 3);
    k.lying(x, y + 0.004 + h, z, w, 0.005, d, yaw, c, 4);
    y += h + 0.009;
  }
}

export function furnitureMaterial(): THREE.ShaderMaterial {
  return paint(/* glsl */ `
    attribute vec4 tint, size; varying vec3 vP, vN; varying vec4 vT, vS;
    void main() { vT = tint; vS = size; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
    varying vec3 vP, vN; varying vec4 vT, vS;
    void main() {
      vec3 n = normalize(vN), c = vT.rgb; vec2 q = vS.xy; float k = vT.w;
      float e = min(min(q.x, vS.z - q.x), min(q.y, vS.w - q.y)), px = fwidth(q.x) + fwidth(q.y) + 1e-5;
      float side = max(dot(n, uSun), 0.0), s = side > 0.0 ? sunlit(vP + n * 0.02) * smoothstep(0.0, 0.4, side) : 0.0;
      float gloss = 0.0, ink = 0.0;
      if (k < 1.5) {
        float grain = vn(vec2(q.x * 7.0 + q.y * 1.0, q.y * 90.0)) * 0.5 + vn(vec2(q.x * 90.0, q.y * 7.0)) * 0.5;
        c *= 0.72 + 0.5 * grain;
        gloss = 0.14 * step(0.5, n.y);
        if (k > 0.5) {
          // carving: scrolls and leaves inside a moulded frame
          vec2 g = q / 0.17, i = floor(g), f = fract(g) - 0.5; f.x *= mod(i.x + i.y, 2.0) < 0.5 ? 1.0 : -1.0;
          float a = atan(f.y, f.x), r = length(f);
          float scroll = sin(a * 2.0 + r * 26.0), leaf = sin(a * 5.0 - r * 9.0);
          float relief = scroll * smoothstep(0.5, 0.35, r) + leaf * smoothstep(0.3, 0.5, r);
          float in0 = smoothstep(0.03, 0.035, e);
          c *= mix(1.0, 0.72 + 0.42 * relief, in0 * clamp(1.4 - px * 40.0, 0.25, 1.0));
          ink = in0 * smoothstep(-0.2, -0.75, relief) * 0.55 + smoothstep(px * 1.5, 0.0, abs(e - 0.032)) * 0.7;
        }
      } else if (k < 2.5) {
        float fold = vn(vec2(q.x * 5.0 + 3.0 * vn(q * 3.0), q.y * 34.0));
        c *= 0.62 + 0.75 * fold * fold + 0.22 * vn(q * 60.0);
        gloss = 0.10; ink = smoothstep(0.3, 0.12, fold) * 0.5;
      } else if (k < 3.5) {
        float leaves = n.y > 0.5 ? step(0.55, vn(vec2(q.x * 40.0, floor(q.y * 90.0)))) * step(0.012, e) * 0.35 : vn(vec2(vP.y * 900.0, 1.0)) * 0.5;
        ink = leaves;
      } else c *= 0.85 + 0.25 * vn(q * 120.0);
      vec3 warm = mix(uAmb, vec3(dot(uAmb, vec3(0.42))), 0.75);
      c *= warm * (0.72 + 0.42 * n.y + 0.16 * n.z) + uSunC * s * 1.2;
      c += uLow * gloss * (0.4 + 0.6 * uAmb) + uSunC * gloss * s * 0.4;
      c += vT.rgb * vec3(1.0, 0.6, 0.28) * uNight * 0.2 * (0.4 + max(n.y, 0.0));
      // worn, light-catching edges, drawn with one stroke
      c = mix(c, c * 2.1 + 0.04, smoothstep(0.004 + px, 0.004, e) * (k < 1.5 ? 0.55 : 0.2));
      c *= 1.0 - ink;
      gl_FragColor = vec4(c, 1.0);
    }`);
}

export interface Furniture { group: THREE.Group; loading: Promise<void>; update(t: number): void }

export function buildFurniture(): Furniture {
  const k = new Kit(), r = rng(12), group = new THREE.Group();
  DESKS.forEach((d, i) => {
    const t = 0.045, y = d.h, in_ = 0.05;
    k.box(d.x0, y - t, d.z0, d.x1, y, d.z1, WOOD);
    k.box(d.x0 + 0.02, y - t - 0.035, d.z0 + 0.02, d.x1 - 0.02, y - t, d.z1 - 0.02, DARK);
    if (i === 0) { // yours: legs and one shallow drawer
      k.box(d.x0 + in_, y - 0.17, d.z0 + in_, d.x1 - in_, y - t - 0.03, d.z1 - 0.12, DARK, 1);
      for (const x of [d.x0 + 0.05, d.x1 - 0.11]) for (const z of [d.z0 + 0.05, d.z1 - 0.11]) k.box(x, 0, z, x + 0.06, y - 0.08, z + 0.06, WOOD);
    } else {
      const lx = d.x1 - d.x0;
      k.box(d.x0 + in_, 0.1, d.z0 + in_, d.x1 - in_, y - 0.08, d.z1 - in_, WOOD, 1);
      for (const x of [d.x0 + 0.02, d.x1 - 0.11]) for (const z of [d.z0 + 0.02, d.z1 - 0.11]) k.box(x, 0, z, x + 0.09, y - 0.08, z + 0.09, DARK);
      k.box(d.x0 + 0.03, 0.09, d.z0 + 0.03, d.x1 - 0.03, 0.13, d.z1 - 0.03, DARK);
      for (let n = 0; n < lx * 3; n++) pile(k, d.x0 + 0.2 + r() * (lx - 0.4), y, d.z0 + 0.18 + r() * (d.z1 - d.z0 - 0.36), 1 + Math.floor(r() * (i === 1 ? 2 : 4)), r);
      for (let n = 0; n < lx * 5; n++) k.lying(d.x0 + 0.2 + r() * (lx - 0.4), y + 0.001 + n * 0.0006, d.z0 + 0.17 + r() * (d.z1 - d.z0 - 0.34), 0.2, 0.001, 0.28, r() * 3, PAPER, 3);
    }
  });
  // your chair, pushed back a little
  const cx = 0, cz = 0.12;
  k.box(cx - 0.23, 0.42, cz - 0.2, cx + 0.23, 0.48, cz + 0.24, LEATHER, 2);
  k.box(cx - 0.23, 0.48, cz + 0.2, cx + 0.23, 0.92, cz + 0.26, LEATHER, 2);
  for (const x of [cx - 0.23, cx + 0.18]) { k.box(x, 0, cz + 0.2, x + 0.05, 0.96, cz + 0.25, DARK); k.box(x, 0, cz - 0.2, x + 0.05, 0.42, cz - 0.15, DARK); }
  // ink pot, pen, cup and the pages you threw away
  k.box(0.44, 0.7, -0.66, 0.5, 0.74, -0.6, [0.1, 0.12, 0.18], 5);
  k.lying(0.34, 0.701, -0.5, 0.012, 0.01, 0.17, 0.5, [0.12, 0.1, 0.1], 4);
  k.box(-0.6, 0.7, -0.5, -0.53, 0.77, -0.43, [0.8, 0.82, 0.8], 5);
  for (let n = 0; n < 7; n++) k.lying(-0.42 + r() * 0.08, 0.701 + n * 0.0008, -0.66 + r() * 0.08, 0.19, 0.001, 0.26, r() * 0.7, PAPER, 3);

  // the bench: low timber frame, one long worn cushion, a back of three
  const b = BENCH, s = b.seat, n = 3, len = (b.z1 - b.z0) / n;
  k.box(b.x0, s - 0.17, b.z0, b.x0 + 0.05, s - 0.08, b.z1, DARK);
  k.box(b.x1 - 0.05, s - 0.17, b.z0, b.x1, s - 0.08, b.z1, DARK);
  for (const z of [b.z0 + 0.02, b.z1 - 0.11]) for (const x of [b.x0 + 0.01, b.x1 - 0.1]) k.box(x, 0, z, x + 0.09, s - 0.08, z + 0.09, DARK);
  k.box(b.x0, 0.06, b.z1 - 0.1, b.x1, 0.11, b.z1 - 0.04, DARK);
  k.box(b.x0 + 0.1, s - 0.11, b.z0 + 0.05, b.x1 - 0.05, s - 0.07, b.z1 - 0.05, DARK);
  for (let i = 0; i < n; i++) {
    const z0 = b.z0 + i * len + 0.004, z1 = z0 + len - 0.008;
    k.box(b.x0 - 0.02, s - 0.08, z0, b.x1, s, z1, LEATHER, 2);
    // the back leans away
    k.hex([[b.x1 - 0.1, s, z1], [b.x1 + 0.03, s, z1], [b.x1 + 0.03, s, z0], [b.x1 - 0.1, s, z0], [b.x1 + 0.1, s + 0.5, z1 - 0.01], [b.x1 + 0.19, s + 0.47, z1 - 0.01], [b.x1 + 0.19, s + 0.47, z0 + 0.01], [b.x1 + 0.1, s + 0.5, z0 + 0.01]], LEATHER, 2);
  }
  const t = TABLE;
  k.box(t.x0, t.h - 0.04, t.z0, t.x1, t.h, t.z1, WOOD);
  k.box(t.x0 + 0.03, t.h - 0.2, t.z0 + 0.03, t.x1 - 0.03, t.h - 0.04, t.z1 - 0.03, DARK, 1);
  for (const x of [t.x0 + 0.02, t.x1 - 0.12]) k.box(x, 0, t.z0 + 0.04, x + 0.1, t.h - 0.04, t.z1 - 0.04, DARK);
  k.box(t.x0 + 0.02, 0.0, t.z0 + 0.2, t.x1 - 0.02, 0.05, t.z1 - 0.2, DARK);
  pile(k, t.x0 + 0.75, t.h, t.z0 + 0.25, 3, r);
  for (let i = 0; i < 4; i++) k.lying(t.x0 + 0.25 + i * 0.03, t.h + 0.001 + i * 0.001, t.z0 + 0.27, 0.19, 0.001, 0.27, 0.4 + i * 0.25, PAPER, 3);
  const mat = furnitureMaterial();
  group.add(new THREE.Mesh(k.build(), mat));

  /* ---------------- the reader ---------------- */
  const man = new THREE.Group();
  man.position.set(3.33, s + 0.09, -5.18);
  man.scale.setScalar(1.12);
  group.add(man);
  // his book, held open in both hands; now and then he turns a page
  const small = new Kit();
  for (const sgn of [-1, 1]) {
    small.lying(0, 0, sgn * 0.055, 0.17, 0.004, 0.105, 0, [0.46, 0.36, 0.28], 4);
    small.lying(0, 0.004, sgn * 0.052, 0.16, 0.009, 0.1, 0, PAPER, 3);
  }
  const his = new THREE.Mesh(small.build(), mat), leaf = new Kit();
  leaf.lying(0, 0, 0.05, 0.158, 0.0008, 0.1, 0, PAPER, 3);
  const page = new THREE.Mesh(leaf.build(), mat);
  page.position.y = 0.0135;
  his.add(page);
  his.position.set(-0.445, 0.385, 0);
  his.rotation.set(0, 0, -0.75);
  man.add(his);

  const colours: Record<string, V> = { shirt: [0.52, 0.60, 0.66], trousers: [0.47, 0.54, 0.57], shoes: [0.24, 0.13, 0.1], skin: [0.50, 0.29, 0.2], hair: [0.13, 0.085, 0.075] };
  const loading = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}models/reading-reader.glb`).then((g) => {
    g.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const id = (o.material as THREE.Material).name, cloth = id === 'shirt' || id === 'trousers';
      o.material = paint(WORLD_VERT.replace('varying vec2 vUv;', 'varying vec2 vUv; varying vec3 vO;').replace('vUv = uv;', 'vUv = vec2(0.0); vO = position;'), /* glsl */ `
        varying vec3 vP, vN, vO; uniform vec3 uTint; uniform float uCloth;
        void main() {
          vec3 n = normalize(vN);
          vec2 q = vP.zy * 5.0 + vP.x * vec2(5.0, -2.0);
          float fold = vn(vec2(q.x * 0.8 + q.y * 0.6, q.y * 5.6 - q.x * 3.6) + 1.1 * vn(q));
          n = normalize(n + uCloth * vec3(fold - 0.5, vn(q * 3.1 + 5.0) - 0.5, 0.5 - fold) * 0.55);
          // the open plain in front of him is the brightest thing around
          float front = 0.5 + 0.5 * dot(n, normalize(vec3(-0.75, 0.45, -0.5)));
          float side = smoothstep(0.0, 0.5, dot(n, uSun)), s = side > 0.0 ? sunlit(vP + n * 0.02) * side : 0.0;
          vec3 v = normalize(cameraPosition - vP);
          float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
          vec3 c = uTint * (0.8 + 0.4 * vn(vP.xy * 160.0) * uCloth + 0.1);
          c *= light(s, 0.46 + 0.95 * front * front) * mix(vec3(1.75, 1.2, 0.92), vec3(1.0), uCloth);
          c += uTint * vec3(1.0, 0.6, 0.3) * uNight * 0.16;
          c *= 1.0 - uCloth * 0.4 * smoothstep(0.4, 0.15, fold);
          c += uLow * rim * 0.32 * smoothstep(-0.2, 0.6, n.y - n.z * 0.4) * (0.35 + 0.65 * uCloth);
          gl_FragColor = vec4(c, 1.0);
        }`, { uTint: { value: new THREE.Vector3(...colours[id]) }, uCloth: { value: cloth ? 1 : 0 } });
    });
    man.add(g.scene);
  });

  return {
    group, loading,
    update(t) {
      const turn = THREE.MathUtils.smoothstep(t % 23, 0, 1.3);
      page.rotation.x = -turn * Math.PI * 0.98;
      page.visible = t % 23 < 1.4;
      man.scale.y = 1.12 * (1 + 0.0025 * Math.sin(t * 1.35));
    },
  };
}
