import * as THREE from 'three';
import { rng } from '../../core/noise';
import { GAP, TOWERS, type Spot } from './layout';
import { canvasTexture, paint } from './paint';

/** The towers: blue-black frames, brown books by the thousand, tiny red lights. */

const COLS = 4, COL_PX = 768, TALL_PX = 4096;
const BAY = 1.2, PX = COL_PX / BAY;
const REPEAT = TALL_PX / PX;

type Pen = CanvasRenderingContext2D;
const rgb = (r: number, g: number, b: number, k = 1) => `rgb(${(r * k) | 0},${(g * k) | 0},${(b * k) | 0})`;

function drawBooks(g: Pen, x0: number, y0: number, w: number, h: number, r: () => number): void {
  // rows are bound in series: same leather, same height, now and then an odd one
  let x = x0, left = 0, hue = [0, 0, 0], wide = 12, tall = 1, band = 0.2;
  while (x < x0 + w - 3) {
    if (left-- <= 0) {
      left = 5 + r() * 26;
      const k = 0.72 + r() * 0.5, red = r();
      hue = red < 0.1 ? [132 * k, 74 * k, 52 * k] : red < 0.3 ? [104 * k, 84 * k, 66 * k] : [164 * k, 114 * k, 72 * k];
      wide = 9 + r() * 13;
      tall = 0.8 + r() * 0.17;
      band = 0.12 + r() * 0.2;
      if (r() < 0.05) { x += 14 + r() * 30; continue; }
    }
    const bw = Math.min(wide * (0.85 + r() * 0.3), x0 + w - x), bh = h * tall * (0.97 + r() * 0.03), top = y0 + h - bh, k = 0.78 + r() * 0.36;
    const s = g.createLinearGradient(x, 0, x + bw, 0);
    s.addColorStop(0, rgb(hue[0], hue[1], hue[2], k * 0.7));
    s.addColorStop(0.3, rgb(hue[0], hue[1], hue[2], k * 1.2));
    s.addColorStop(0.75, rgb(hue[0], hue[1], hue[2], k * 0.85));
    s.addColorStop(1, rgb(hue[0], hue[1], hue[2], k * 0.35));
    g.fillStyle = s;
    g.fillRect(x, top, bw - 1.4, bh);
    g.fillStyle = `rgba(28,18,16,${0.35 + r() * 0.3})`;
    for (const q of [band, band + 0.07, 1 - band]) g.fillRect(x, top + bh * q, bw - 1.4, 2);
    if (r() < 0.5) { g.fillStyle = 'rgba(236,196,120,0.5)'; g.fillRect(x + bw * 0.25, top + bh * (band + 0.12), bw * 0.42, 2 + r() * 9); }
    // wear
    g.fillStyle = 'rgba(20,14,14,0.35)';
    for (let i = 0; i < 3; i++) g.fillRect(x + r() * bw, top + r() * bh, 1, 6 + r() * 28);
    x += bw;
  }
}

function drawLights(g: Pen, x0: number, y0: number, w: number, h: number, r: () => number): void {
  for (let i = 0; i < 46; i++) {
    g.fillStyle = rgb(40 + r() * 36, 44 + r() * 30, 54 + r() * 34);
    g.fillRect(x0 + r() * w, y0 + r() * h, 6 + r() * 60, 1.6);
  }
  for (let i = 0; i < 16; i++) { g.fillStyle = rgb(54, 36, 28, 0.6 + r() * 0.8); const bw = 8 + r() * 34; g.fillRect(x0 + r() * (w - bw), y0 + h * (0.35 + r() * 0.3), bw, h * 0.5); }
  for (const line of [0.36, 0.66]) {
    for (let x = x0 + 8; x < x0 + w - 12; x += 16 + r() * 34) {
      if (r() < 0.35) continue;
      const y = y0 + h * line + (r() - 0.5) * 8;
      g.fillStyle = 'rgba(190,40,20,0.35)';
      g.fillRect(x - 5, y - 4, 24, 17);
      g.fillStyle = r() < 0.8 ? 'rgb(255,54,24)' : 'rgb(255,120,40)';
      g.fillRect(x, y, 9 + r() * 7, 8);
    }
  }
}

function shelfTexture(): THREE.CanvasTexture {
  const r = rng(77);
  return canvasTexture(COLS * COL_PX, TALL_PX, (g) => {
    g.fillStyle = '#0d0f14';
    g.fillRect(0, 0, COLS * COL_PX, TALL_PX);
    for (let c = 0; c < COLS; c++) {
      const x = c * COL_PX;
      let y = 0;
      while (y < TALL_PX - 40) {
        let h = 112 + r() * 62;
        if (TALL_PX - y - h < 112) h = TALL_PX - y;
        const inner = h - 9, kind = r();
        if (kind < 0.68) drawBooks(g, x, y, COL_PX, inner, r);
        else if (kind < 0.88) drawLights(g, x, y, COL_PX, inner, r);
        else { drawLights(g, x, y, COL_PX, inner, r); drawBooks(g, x + r() * 300, y, 180 + r() * 260, inner, r); }
        // shade under the board above, then the board itself
        const s = g.createLinearGradient(0, y, 0, y + 30);
        s.addColorStop(0, 'rgba(6,8,12,0.75)');
        s.addColorStop(1, 'rgba(6,8,12,0)');
        g.fillStyle = s;
        g.fillRect(x, y, COL_PX, 30);
        g.fillStyle = '#1d3040';
        g.fillRect(x, y + inner, COL_PX, 9);
        g.fillStyle = '#5b93b8';
        g.fillRect(x, y + inner + 1, COL_PX, 3);
        y += h;
      }
    }
  });
}

class Mesh3 {
  p: number[] = []; n: number[] = []; uv: number[] = []; k: number[] = []; i: number[] = [];
  /** Quad from corner o along a, then b. kind: x = 0 books, 1 frame, 2 underside; y = width across a. */
  quad(o: number[], a: number[], b: number[], uv: [number, number, number, number], kind: number, width = 1): void {
    const at = this.p.length / 3;
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n);
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      this.p.push(o[0] + a[0] * s + b[0] * t, o[1] + a[1] * s + b[1] * t, o[2] + a[2] * s + b[2] * t);
      this.n.push(n[0] / l, n[1] / l, n[2] / l);
      this.uv.push(uv[0] + (uv[2] - uv[0]) * s, uv[1] + (uv[3] - uv[1]) * t);
      this.k.push(kind, width);
    }
    this.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('kind', new THREE.Float32BufferAttribute(this.k, 2));
    g.setIndex(this.i);
    return g;
  }
}

const IN = 0.07, POST = 0.1, CORNER = 0.17;

export function buildShelves(): THREE.Mesh {
  const m = new Mesh3(), r = rng(5);
  for (const b of TOWERS) {
    const H = b.y1 - b.y0, w = b.x1 - b.x0, d = b.z1 - b.z0;
    // each side: corner at its left end seen from outside, direction along it, outward normal
    const sides: [number, number, number, number, number, number][] = [
      [b.x0, b.z1, 1, 0, w, 0], [b.x1, b.z1, 0, -1, d, 1], [b.x1, b.z0, -1, 0, w, 2], [b.x0, b.z0, 0, 1, d, 3],
    ];
    for (const [ox, oz, ax, az, len] of sides) {
      const nx = -az, nz = ax;
      const at = (s: number, y: number, inset: number) => [ox + ax * s - nx * inset, y, oz + az * s - nz * inset];
      const frame = (s: number, y: number, fw: number, fh: number) => {
        m.quad(at(s, y, 0), [ax * fw, 0, az * fw], [0, fh, 0], fw < fh ? [0, y, fw, y + fh] : [0, s, fh, s + fw], 1, Math.min(fw, fh));
      };
      const lip = (s: number, y: number, fh: number, right: boolean) => { // inner side of a post
        const a = right ? at(s, y, 0) : at(s, y, IN);
        const k = right ? -IN : IN;
        m.quad(a, [nx * k, 0, nz * k], [0, fh, 0], [0, y, IN, y + fh], 1, IN);
      };
      const cw = len < 0.8 ? 0.06 : CORNER, base = b.y0 ? 0.22 : 0.14;
      frame(0, b.y0, cw, H);
      frame(len - cw, b.y0, cw, H);
      const inner = len - cw * 2, n = Math.max(1, Math.round((inner + POST) / (BAY + POST))), bay = (inner - POST * (n - 1)) / n;
      const y0 = b.y0 + base, y1 = b.y1 - 0.3, hh = y1 - y0;
      for (let i = 0; i < n; i++) {
        const s = cw + i * (bay + POST), col = Math.floor(r() * COLS), v = r() * REPEAT, u0 = col / COLS + 0.002;
        // close to the ground every bay starts on a whole shelf
        m.quad(at(s, y0, IN), [ax * bay, 0, az * bay], [0, hh, 0], [u0, b.y0 ? v / REPEAT : 0, u0 + (Math.min(bay / BAY, 1) - 0.01) / COLS, (b.y0 ? v / REPEAT : 0) + hh / REPEAT], 0);
        lip(s, y0, hh, false);
        lip(s + bay, y0, hh, true);
        if (i) frame(s - POST, y0, POST, hh);
        frame(s, b.y0, bay, base);
        frame(s, y1, bay, 0.3);
        m.quad(at(s, y0, 0), [ax * bay, 0, az * bay], [-nx * IN, 0, -nz * IN], [0, 0, bay, IN], 1, IN);
      }
    }
    m.quad([b.x0, b.y1, b.z1], [w, 0, 0], [0, 0, -d], [0, 0, w, d], 2);
    if (b.y0) m.quad([b.x0, b.y0, b.z0], [w, 0, 0], [0, 0, d], [0, 0, w, d], 2);
  }
  const mat = paint(/* glsl */ `
    attribute vec2 kind; varying vec3 vP, vN; varying vec2 vUv, vK;
    void main() { vUv = uv; vK = kind; vN = normal; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
  /* glsl */ `
    uniform sampler2D uBooks; varying vec3 vP, vN; varying vec2 vUv, vK;
    void main() {
      vec3 n = normalize(vN);
      float side = max(dot(n, uSun), 0.0);
      float s = side > 0.0 ? sunlit(vP + n * 0.09) * smoothstep(0.0, 0.25, side) : 0.0;
      float open = 0.62 + 0.3 * smoothstep(0.0, 5.0, vP.y) - 0.18 * step(0.5, n.z) ;
      vec3 c;
      float along = abs(n.x) > 0.5 ? vP.z : vP.x;
      if (vK.x < 0.5) {
        vec3 b = texture2D(uBooks, vUv).rgb;
        float lamp = smoothstep(0.24, 0.5, b.r - max(b.g * 1.45, b.b));
        // the frame's own shadow, falling in from the side the sun is on
        vec3 amb = mix(uAmb, vec3(dot(uAmb, vec3(0.4))), 0.72);
        c = b * (amb * open * 1.05 + uSunC * s * 1.55 + vec3(1.0, 0.62, 0.3) * uNight * 0.16 * (0.6 + 0.8 * vn(vec2(along, vP.y) * 0.5)));
        float id = h21(floor(vec2(along * 14.0, vP.y * 9.0)));
        float blink = 0.65 + 0.35 * step(0.25, fract(uTime * (0.1 + id * 0.25) + id * 9.0));
        c = mix(c, vec3(1.0, 0.27, 0.12) * blink, lamp * 0.95);
        c += vec3(0.5, 0.1, 0.03) * lamp * uNight * 0.6;
        // your book has been shelved: light climbs from it through the whole library
        if (uRipple >= 0.0) {
          float d = distance(vP, vec3(${GAP.x.toFixed(2)}, ${GAP.y.toFixed(2)}, ${GAP.z.toFixed(2)})) * (0.94 + 0.12 * h21(floor(vec2(along * 3.0, vP.y * 3.0))));
          float w = uRipple * 5.2 - d;
          float wave = smoothstep(0.0, 0.5, w) * exp(-max(w, 0.0) * 0.32);
          c += (b * vec3(1.9, 1.35, 0.7) + vec3(0.10, 0.055, 0.012)) * wave;
          c += vec3(1.0, 0.78, 0.4) * lamp * wave;
          float spark = step(0.988, h21(floor(vec2(along * 26.0, vP.y * 7.0))));
          c += vec3(1.0, 0.7, 0.3) * spark * (wave + 0.22 * smoothstep(0.0, 3.0, w) * (0.5 + 0.5 * sin(uTime * 0.7 + id * 40.0)));
        }
      } else if (vK.x < 1.5) {
        float e = min(vUv.x, vK.y - vUv.x), px = fwidth(vUv.x) + 1e-5;
        float worn = 0.6 + 0.6 * fbm3(vec2(vUv.x * 60.0, vUv.y * 5.0));
        c = vec3(0.17, 0.2, 0.25) * worn;
        float edge = (1.0 - smoothstep(0.006, 0.006 + px * 1.5, e));
        float inner = smoothstep(px * 1.5, 0.0, abs(e - 0.026) - 0.002);
        c = mix(c, vec3(0.36, 0.56, 0.72) * (0.6 + 0.5 * worn), edge * 0.8);
        c = mix(c, vec3(0.05, 0.06, 0.08), inner * 0.8);
        c *= 1.0 - 0.5 * hatch(vUv.y * 9.0, vUv.x * 30.0, 0.16);
        c *= light(s * 1.2, open * 1.25);
      } else {
        vec2 g = vUv * vec2(1.6, 2.4), q = fract(g), px = fwidth(g);
        vec2 l = smoothstep(px * 2.0, vec2(0.0), min(q, 1.0 - q) - 0.02);
        float k = h21(floor(g * 4.0)) * 0.5 + 0.6;
        c = vec3(0.13, 0.17, 0.21) * k * (1.0 - 0.6 * max(l.x, l.y));
        vec2 s2 = fract(g * 8.0); 
        c += vec3(0.6, 0.12, 0.05) * step(0.96, h21(floor(g * 8.0))) * step(abs(s2.x - 0.5), 0.2) * step(abs(s2.y - 0.5), 0.14);
        c *= n.y > 0.0 ? light(s, 1.0) : uAmb * 1.1;
      }
      // the foot of a tower is darkest
      c *= 0.72 + 0.28 * smoothstep(0.0, 0.9, vP.y);
      gl_FragColor = vec4(c, 1.0);
    }`, { uBooks: { value: shelfTexture() } });
  const mesh = new THREE.Mesh(m.build(), mat);
  mesh.name = 'shelves';
  return mesh;
}

/** One loose book standing in a shelf: spine forward, `out` metres proud. */
export function placeInShelf(o: THREE.Object3D, s: Spot, out: number): void {
  o.position.set(s.x + s.nx * (out - 0.11), s.y, s.z + s.nz * (out - 0.11));
  o.rotation.set(0, Math.atan2(s.nx, s.nz), 0);
}
