import * as THREE from 'three';
import { DECK_HALF, SUN } from './layout';

/**
 * The drawn look: flat light and shadow, thin ink lines and painted windows, all
 * worked out in one shader from what each face knows about itself (its size in
 * metres, a kind and a seed). `Ink` collects faces into one mesh.
 */
export const K = { tower: 0, block: 1, armour: 2, band: 3, deck: 4, glow: 5, recess: 6, green: 7, paint: 8, glass: 9 } as const;

type V = readonly [number, number, number];

export class Ink {
  private p: number[] = [];
  private n: number[] = [];
  private u: number[] = [];
  private f: number[] = [];
  private i: number[] = [];

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, w: number, h: number, kind: number, seed: number): void {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.f.push(w, h, kind, seed);
  }

  /** Corners anticlockwise from outside: a and b along the bottom, c and d along the top. */
  quad(a: V, b: V, c: V, d: V, kind: number, seed: number): void {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    // the diagonal stands in where the bottom edge has no length
    const q = Math.hypot(e[0], e[1], e[2]) > 1e-4 ? e : [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let nx = q[1] * g[2] - q[2] * g[1], ny = q[2] * g[0] - q[0] * g[2], nz = q[0] * g[1] - q[1] * g[0];
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const w = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2])), h = Math.hypot(g[0], g[1], g[2]);
    const k = this.p.length / 3;
    this.vertex(...a, nx, ny, nz, 0, 0, w, h, kind, seed);
    this.vertex(...b, nx, ny, nz, w, 0, w, h, kind, seed);
    this.vertex(...c, nx, ny, nz, w, h, w, h, kind, seed);
    this.vertex(...d, nx, ny, nz, 0, h, w, h, kind, seed);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }

  /** A box whose top may be smaller and shifted: inset on x and z, `under` adds a bottom. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, kind: number, seed = 0, o: { ix?: number; iz?: number; under?: boolean; top?: number } = {}): void {
    const ix = o.ix ?? 0, iz = o.iz ?? 0;
    const A: V = [x0, y0, z1], B: V = [x1, y0, z1], C: V = [x1, y0, z0], D: V = [x0, y0, z0];
    const a: V = [x0 + ix, y1, z1 - iz], b: V = [x1 - ix, y1, z1 - iz], c: V = [x1 - ix, y1, z0 + iz], d: V = [x0 + ix, y1, z0 + iz];
    this.quad(A, B, b, a, kind, seed);
    this.quad(B, C, c, b, kind, seed + 0.13);
    this.quad(C, D, d, c, kind, seed + 0.29);
    this.quad(D, A, a, d, kind, seed + 0.41);
    this.quad(a, b, c, d, o.top ?? kind, seed + 0.57);
    if (o.under) this.quad(D, C, B, A, K.recess, seed);
  }

  /** A turned shape around an upright axis. Profile from the bottom up: radius, height and the kind of the band above it. */
  turn(x: number, y: number, z: number, profile: readonly (readonly [number, number, number?])[], seed = 0, segs = 40): void {
    for (let j = 0; j + 1 < profile.length; j++) {
      const [r0, h0, kind = K.armour] = profile[j], [r1, h1] = profile[j + 1];
      const l = Math.hypot(r1 - r0, h1 - h0) || 1, out = (h1 - h0) / l, up = (r0 - r1) / l, R = Math.max(r0, r1);
      const k = this.p.length / 3;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), u = 500 + a * R;
        this.vertex(x + s * r0, y + h0, z + c * r0, s * out, up, c * out, u, 0, 1e5, l, kind, seed + j * 0.17);
        this.vertex(x + s * r1, y + h1, z + c * r1, s * out, up, c * out, u, l, 1e5, l, kind, seed + j * 0.17);
        if (i < segs) { const q = k + i * 2; this.i.push(q, q + 2, q + 3, q, q + 3, q + 1); }
      }
    }
  }

  /** A hull through cross-sections from back to front: z, bottom, top, half width below and above. */
  hull(sections: readonly (readonly [number, number, number, number, number])[], kind: number, seed = 0): void {
    const ring = ([z, y0, y1, w0, w1]: readonly number[]): V[] => [[-w0, y0, z], [w0, y0, z], [w1, y1, z], [-w1, y1, z]];
    for (let j = 0; j + 1 < sections.length; j++) {
      const a = ring(sections[j]), b = ring(sections[j + 1]);
      for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; this.quad(a[k], b[k], b[m], a[m], kind, seed + k * 0.1); }
    }
    const s = ring(sections[0]), e = ring(sections[sections.length - 1]);
    this.quad(s[0], s[1], s[2], s[3], kind, seed);
    this.quad(e[1], e[0], e[3], e[2], kind, seed);
  }

  /** A flat piece of deck, drawn by its position relative to the nearest plaza. */
  floor(points: readonly (readonly [number, number])[], y: number, plazaZ: number, radius: number): void {
    const k = this.p.length / 3;
    for (const [x, z] of points) this.vertex(x, y, z, 0, 1, 0, x, z - plazaZ, radius, 0, K.deck, 0);
    for (let j = 1; j + 1 < points.length; j++) this.i.push(k, k + j, k + j + 1);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('aFace', new THREE.Float32BufferAttribute(this.f, 4));
    g.setIndex(this.i);
    return g;
  }
  mesh(): THREE.Mesh {
    const m = new THREE.Mesh(this.geometry(), inkMaterial);
    m.frustumCulled = false; // the shader bends the world, so its bounds are not where they seem
    return m;
  }
}

/** Shared by everything in the city. */
export const U = {
  uTime: { value: 0 },
  /** 0 down in the grey-green city, 1 high above it, where it turns to cream. */
  uHigh: { value: 0 },
  /** Curvature of the planet: how far things sink per square metre of distance. */
  uBend: { value: 1 / 60000 },
  uSun: { value: new THREE.Vector3(SUN.x, SUN.y, SUN.z) },
  tShade: { value: null as THREE.Texture | null },
  uShade: { value: 1 },
  /** Craft that cast a shadow: position and radius. */
  uCraft: { value: [new THREE.Vector4(), new THREE.Vector4()] },
};

export const BEND = /* glsl */ `
  uniform float uBend;
  vec4 bent(vec3 w) {
    vec2 d = w.xz - cameraPosition.xz;
    return projectionMatrix * viewMatrix * vec4(w.x, w.y - dot(d, d) * uBend, w.z, 1.0);
  }
`;

export const PAINT = /* glsl */ `
  uniform float uHigh, uTime;
  float hash(vec2 p) {
    uvec2 q = uvec2(ivec2(floor(p + 0.5))) * uvec2(1597334673u, 3812015801u);
    uint n = (q.x ^ q.y) * 1597334673u;
    n ^= n >> 15; n *= 2246822519u; n ^= n >> 13;
    return float(n >> 8) / 16777216.0;
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 light() { return mix(vec3(0.63, 0.70, 0.64), vec3(0.87, 0.78, 0.59), uHigh); }
  vec3 inkColour() { return mix(vec3(0.035, 0.04, 0.05), vec3(0.45, 0.22, 0.15), uHigh * 0.85); }
  vec3 blue() { return mix(vec3(0.13, 0.16, 0.25), vec3(0.20, 0.20, 0.44), uHigh); }
  vec3 dark() { return mix(vec3(0.030, 0.034, 0.050), vec3(0.040, 0.034, 0.075), uHigh); }
  vec3 haze() { return mix(vec3(0.09, 0.11, 0.33), vec3(0.24, 0.24, 0.50), uHigh); }
  /** Distance swallows contrast: buildings sink into the blue above the horizon. */
  vec3 far(vec3 c, float d) { return mix(c, haze(), (1.0 - exp(-max(0.0, d - 250.0) / mix(1500.0, 3200.0, uHigh))) * 0.8); }
  /** A pen line at distance d from here, never thinner than a pixel; fw is the size of a pixel. */
  float pen(float d, float w, float fw) { return 1.0 - smoothstep(max(w, fw * 0.45), max(w, fw * 0.45) + fw, abs(d)); }
`;

export const inkMaterial = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: /* glsl */ `
    attribute vec4 aFace;
    varying vec3 vW, vN;
    varying vec2 vUv;
    flat varying vec4 vFace;
    ${BEND}
    void main() {
      mat4 m = modelMatrix;
      vFace = aFace;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix;
        vFace.w += float(gl_InstanceID) * 0.37;
      #endif
      vUv = uv;
      vec4 w = m * vec4(position, 1.0);
      vW = w.xyz;
      vN = mat3(m) * normal;
      gl_Position = bent(vW);
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN;
    varying vec2 vUv;
    flat varying vec4 vFace;
    uniform vec3 uSun;
    uniform sampler2D tShade;
    uniform float uShade, uBend;
    uniform vec4 uCraft[2];
    ${PAINT}

    float px4(vec2 p) { vec2 f = fwidth(p); return max(f.x, f.y); }
    /** One grid of windows: x how lit, y which colour. */
    vec2 panes(vec2 p, vec2 cell, vec2 fw, float seed, float fill) {
      vec2 id = floor(p / cell), f = (fract(p / cell) - 0.5) * cell, a = fw * 0.7;
      float s = seed * 91.0;
      float group = hash(vec2(floor(id.x / 6.0) + s * 7.0, id.y * 3.0 + s));
      float on = step(1.0 - fill, group * 0.55 + hash(id + vec2(s * 13.0, s * 5.0)) * 0.45);
      vec2 h = max(cell * vec2(0.27, 0.19), fw * 0.55);
      vec2 e = 1.0 - smoothstep(h - a * 0.5, h + a, abs(f));
      return vec2(on * e.x * e.y * (0.55 + 0.45 * hash(id * 1.7 + s)), group * 7.0);
    }
    /** Windows far away join into fewer, larger ones, as a painter would dab them. */
    vec2 windows(vec2 p, vec2 cell, float seed, float fill) {
      vec2 fw = fwidth(p) + 1e-4;
      float l = max(0.0, log2(max(fw.x, fw.y) * 4.2 / cell.x)), k = floor(l);
      vec2 a = panes(p, cell * exp2(k), fw, seed, fill), b = panes(p, cell * exp2(k + 1.0), fw, seed, fill);
      float t = smoothstep(0.35, 0.65, l - k);
      return vec2(mix(a.x, b.x, t), t < 0.5 ? a.y : b.y);
    }
    vec3 lamp(float h) { h = fract(h); return h < 0.8 ? vec3(1.0, 0.84, 0.58) : h < 0.93 ? vec3(1.0, 0.62, 0.32) : vec3(0.60, 0.80, 1.0); }

    /** Panels: a grid with some of its lines left out. */
    float panels(vec2 p, vec2 cell, float seed, float w) {
      vec2 fw = fwidth(p) + 1e-4;
      float row = floor(p.y / cell.y);
      p.x += hash(vec2(row, seed * 53.0)) * cell.x;
      vec2 id = floor(p / cell), f = fract(p / cell) * cell;
      float a = pen(min(f.x, cell.x - f.x), w, fw.x) * step(0.35, hash(vec2(floor(p.x / cell.x + 0.5), row + seed * 31.0)));
      float b = pen(min(f.y, cell.y - f.y), w, fw.y) * step(0.3, hash(vec2(id.x + seed * 17.0, floor(p.y / cell.y + 0.5))));
      vec2 fade = clamp(cell / (fw * 7.0) - 0.4, 0.0, 1.0);
      return max(a * fade.x, b * fade.y);
    }

    void main() {
      int kind = int(vFace.z + 0.5);
      float seed = vFace.w, dist = length(cameraPosition - vW);
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
      vec2 size = vFace.xy, uv = vUv, fw = fwidth(uv) + 1e-4;

      if (kind == 5) {
        float h = fract(seed);
        vec3 g = h < 0.25 ? vec3(0.45, 0.86, 1.0) : h < 0.5 ? vec3(1.0, 0.80, 0.50) : h < 0.75 ? vec3(1.0, 0.25, 0.16) : vec3(0.98, 1.0, 0.94);
        gl_FragColor = vec4(mix(g, haze(), clamp(dist / 9000.0, 0.0, 0.5)), 1.0);
        return;
      }

      // light or shadow, nothing in between
      float wob = (noise(vW.xz * 0.35 + vW.y * 0.4) - 0.5) * 0.10;
      float l = dot(n, uSun) + wob;
      float lit = smoothstep(0.10, 0.10 + fwidth(l) + 0.01, l);
      vec3 q = vW + n * 4.0;
      q.y = vW.y;
      if (n.y > 0.7) q = vW;
      float roof = texture2D(tShade, q.xz / uShade + 0.5).r;
      float over = vW.y - roof + 0.9 + wob * 6.0;
      lit *= clamp(over / (fwidth(over) + 0.02) + 0.5, 0.0, 1.0);
      for (int i = 0; i < 2; i++) {
        float t = (uCraft[i].y - vW.y) / uSun.y;
        if (t > 0.0 && t < 90.0) lit *= smoothstep(uCraft[i].w - 0.15, uCraft[i].w + 0.15, length(vW.xz + uSun.xz * t - uCraft[i].xz));
      }

      vec3 base = light(), ink = inkColour();
      if (kind == 7) base = mix(vec3(0.34, 0.55, 0.36), vec3(0.50, 0.60, 0.33), uHigh);
      if (kind == 6) base = blue() * 0.7;
      if (kind == 8) {
        float h = fract(seed * 1.618);
        base = h < 0.45 ? mix(base, vec3(0.92), 0.5) : h < 0.65 ? vec3(0.78, 0.30, 0.20) : h < 0.82 ? vec3(0.86, 0.64, 0.28) : vec3(0.32, 0.48, 0.66);
      }
      if (kind == 7 && n.y > 0.8) {
        // a lawn: broad dabs, and short strokes close by
        base *= 0.86 + 0.24 * step(0.5, noise(vW.xz * 0.22) * 0.7 + noise(vW.xz * 0.8) * 0.3);
        vec2 g = vW.xz * vec2(3.0, 1.1), gi = floor(g), gf = fract(g);
        base *= 1.0 - 0.3 * step(0.72, hash(gi)) * step(abs(gf.x - 0.3 - gf.y * 0.4), 0.12) * clamp(1.0 - dist / 30.0, 0.0, 1.0);
      }
      // a brush never covers evenly
      base *= 0.93 + 0.14 * noise(vW.xz * 0.05 + vW.y * vec2(0.03, 0.06));
      float up = smoothstep(0.35, 0.6, n.y);
      vec3 shade = mix(dark(), blue(), up * 0.75 + 0.12 * noise(vW.xy * 0.03 + vW.z * 0.04));
      if (kind == 8 || kind == 7) shade = mix(base * (kind == 8 ? vec3(0.50, 0.50, 0.62) : vec3(0.24, 0.27, 0.38)), shade, 0.2);
      vec3 c = mix(shade, base, lit);

      if (kind == 9) {
        // dark glass with one hard reflection
        float r = smoothstep(0.55, 0.58, fract(dot(uv, vec2(0.35, 0.5)) + 0.15));
        c = mix(vec3(0.04, 0.06, 0.10), vec3(0.42, 0.56, 0.66), r * (0.35 + 0.65 * lit) * 0.7);
      }

      float line = 0.0;
      if (kind == 4) {
        // the deck: lanes, rings around the plaza, bays and small signs
        vec2 p = uv + (vec2(noise(uv * 0.13), noise(uv.yx * 0.13 + 9.0)) - 0.5) * 0.35;
        float R = length(p), ring = size.x + 6.0, px = max(fw.x, fw.y);
        if (R < ring) {
          line = max(line, pen(abs(R - size.x + 6.0), 0.12, px));
          line = max(line, pen(abs(R - size.x + 13.0), 0.12, px));
          line = max(line, pen(abs(R - size.x + 34.0), 0.2, px));
          float a = atan(p.x, p.y) * 14.0;
          line = max(line, pen(abs(fract(a) - 0.5) * R / 14.0, 0.09, px) * step(size.x - 34.0, R) * step(R, size.x - 13.0) * step(0.45, hash(vec2(floor(a), 3.0))));
        } else {
          bool along = abs(p.x) < ${DECK_HALF.toFixed(1)} + 14.0 && abs(p.y) > abs(p.x);
          vec2 s = along ? p : p.yx;
          float x = abs(s.x), w = fw.x + fw.y;
          for (int i = 0; i < 4; i++) {
            float at = i == 0 ? 7.0 : i == 1 ? 8.2 : i == 2 ? 16.0 : 29.0;
            line = max(line, pen(x - at, 0.12, along ? fw.x : fw.y));
          }
          line = max(line, pen(x, 0.2, along ? fw.x : fw.y) * step(0.45, fract(s.y / 14.0)));
          // bays between the lanes and the edge
          float bay = floor(s.y / 26.0);
          if (x > 16.0 && x < 29.0) {
            float f = fract(s.y / 26.0) * 26.0;
            line = max(line, pen(min(f, 26.0 - f), 0.1, along ? fw.y : fw.x) * step(0.35, hash(vec2(bay, sign(s.x)))));
            vec2 m = vec2(x - 22.5, f - 13.0);
            float hh = hash(vec2(bay, sign(s.x) + 5.0));
            float box = max(abs(m.x) - 3.0, abs(m.y) - 5.0);
            if (hh > 0.72) c = mix(c, mix(blue(), dark(), 0.4), step(length(m * vec2(1.0, 0.75)), 3.0) * 0.85);
            else if (hh > 0.45) line = max(line, pen(box, 0.1, w * 0.5));
          }
          // hatched signs painted on the lanes
          if (x < 6.0) {
            float f = fract(s.y / 62.0) * 62.0, row = floor(f / 1.4);
            if (f < 7.0 && x < 2.4) line = max(line, step(0.5, hash(vec2(floor(s.x / 0.8), row + floor(s.y / 62.0) * 9.0))) * clamp(1.6 - w, 0.0, 1.0));
          }
        }
        line *= clamp(1.5 - px4(uv) * 0.8, 0.22, 1.0);
      } else if (kind != 9 && kind != 7) {
        vec2 e2 = min(uv, size - uv);
        line = max(pen(e2.x, 0.09, fw.x), pen(e2.y, 0.09, fw.y)) * clamp(min(size.x, size.y) / (max(fw.x, fw.y) * 6.0), 0.0, 1.0);
        float side = 1.0 - step(0.75, abs(n.y));
        vec2 win = vec2(0.0);
        if (kind == 0) {
          // ribs from top to bottom, a few joints across
          float gap = size.x > 1e4 ? 4.0 : max(size.x / max(1.0, floor(size.x / 4.5)), 1.0);
          float f = fract(uv.x / gap) * gap;
          line = max(line, pen(min(f, gap - f), 0.08, fw.x) * clamp(gap / (fw.x * 6.0) - 0.3, 0.0, 1.0) * step(0.3, hash(vec2(floor(uv.x / gap + 0.5), seed * 77.0))) * side);
          line = max(line, panels(uv, vec2(18.0, 31.0), seed, 0.09) * 0.8);
          win = windows(uv, vec2(2.3, 3.6), seed, 0.36) * side;
          // some shafts have no windows at all
          win *= step(0.35, hash(vec2(floor(uv.x / 9.0), seed * 41.0)));
        } else if (kind == 1) {
          line = max(line, panels(uv, vec2(11.0, 7.5), seed, 0.08));
          win = windows(uv, vec2(2.1, 3.4), seed, 0.50) * side;
        } else if (kind == 2) {
          line = max(line, panels(uv, vec2(9.0, 6.0), seed, 0.09));
          if (size.y > 6.0) win = windows(uv, vec2(2.4, 5.0), seed, 0.17) * side;
        } else if (kind == 3) {
          c = dark();
          win = windows(uv + vec2(0.0, 1.7), vec2(1.7, 3.4), seed, 0.86);
          line = 0.0;
        }
        win.x *= step(1.0, min(e2.x, 1e3)) * smoothstep(0.3, 0.9, e2.y);
        // in the light a window is only a dark slot
        if (kind != 3) c = mix(c, mix(ink, dark(), 0.6), clamp(win.x * 1.6, 0.0, 1.0) * lit * 0.8);
        c = mix(c, lamp(win.y), clamp(win.x * 1.5, 0.0, 1.0) * (kind == 3 ? 1.0 : 1.0 - lit));
      }
      // on dark faces the pen shows as a faint scratch of light
      c = mix(c, mix(blue() * 1.25, ink, lit), line * mix(0.42, 0.85, lit));
      // rounded shapes are drawn with an outline
      if (kind == 2 && size.x > 1e4) c = mix(c, ink * 0.5, (1.0 - smoothstep(0.05, 0.13, abs(dot(n, v)))) * 0.8);
      c = far(c, dist);
      // where the ground curves away it catches the sun
      float edge = dist * sqrt(uBend / max(cameraPosition.y, 1.0));
      c = mix(c, light(), smoothstep(0.58, 0.95, edge) * uHigh * 0.95 * smoothstep(90.0, 30.0, vW.y) * (0.6 + 0.4 * step(0.42, noise(vW.xz * vec2(0.02, 0.05)))));
      gl_FragColor = vec4(c, 1.0);
    }`,
});

/** Lettering and drawings on a plane that bends with the world. */
export function signMaterial(map: THREE.Texture, glow: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, tMap: { value: map }, uGlow: { value: glow } },
    transparent: true, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv; ${BEND} void main() { vUv = uv; gl_Position = bent((modelMatrix * vec4(position, 1.0)).xyz); }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D tMap; uniform float uGlow; uniform float uTime;
      void main() { vec4 c = texture2D(tMap, vUv); if (c.a < 0.03) discard; c.rgb *= mix(1.0, 0.92 + 0.08 * step(0.04, fract(uTime * 0.31)) , uGlow); gl_FragColor = c; }`,
  });
}

/** Clear domes: an edge, a highlight and hardly anything between. */
export const domeMaterial = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `varying vec3 vN, vW; ${BEND} void main() { vN = mat3(modelMatrix) * normal; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = bent(vW); }`,
  fragmentShader: /* glsl */ `varying vec3 vN, vW; uniform vec3 uSun; ${PAINT}
    void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
      float e = 1.0 - abs(dot(n, v)), s = smoothstep(0.90, 0.915, dot(n, normalize(uSun + vec3(0.0, 0.35, 0.45))));
      float a = max(max(smoothstep(0.80, 0.86, e) * 0.85, s * 0.7), 0.07 + 0.1 * e);
      gl_FragColor = vec4(mix(blue() * 1.5, light() * 1.1, max(s, smoothstep(0.80, 0.86, e))), a);
    }`,
});
