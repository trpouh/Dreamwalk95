import * as THREE from 'three';
import { fbm, rng, valueNoise } from '../../core/noise';
import plan from './plan.json';

/**
 * Surfaces of Mushroom Hollow. Their light was baked in Blender (tools/hollow)
 * as three layers per vertex: grey-green sky, amber lamps, and the mycelium's
 * own glow. The shaders add moss, shingles, bark and wet sheen, the player's
 * lantern, the threads that grow through the moss, and the fog.
 */

/** Tiling noise: R fine grain, G long vertical runs, B lumps, A broad clouds. */
async function grime(): Promise<THREE.DataTexture> {
  const n = 512, d = new Uint8Array(n * n * 4), r = rng(14);
  let since = performance.now();
  for (let y = 0; y < n; y++) {
    if (performance.now() - since > 6) {
      await new Promise((r) => setTimeout(r));
      since = performance.now();
    }
    for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n;
      const run = valueNoise(u * 80, v * 5, 5, 80 * 5) * 0.6 + valueNoise(u * 28, v * 4, 6, 28) * 0.4;
      d.set([(fbm(u * 32, v * 32, 3, 2, 32) * 0.7 + r() * 0.3) * 255, run * 255, fbm(u * 16, v * 16, 4, 9, 16) * 255, fbm(u * 5, v * 5, 4, 3, 5) * 255], (y * n + x) * 4);
    }
  }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Must be done before anything here is drawn. */
export async function prepareShading(): Promise<void> {
  shared.uDetail.value ??= await grime();
}

const s = plan.shrooms;
/** Lit places that glow through the fog: x, y, z, strength. */
const GLOWS = [
  [s.house[0], plan.deck.y + 2.6, s.house[2] + 5, 0.5], [s.near[0], s.near[1] - 4, s.near[2] + 4, 0.16],
  [s.hall[0] - 1.5, plan.hall.y + 3.5, s.hall[2] + 8, 0.6], [s.arcade[0], s.arcade[1] - 4, s.arcade[2] + 5, 0.5],
  [s.hall[0], s.hall[1] - 7, s.hall[2] + 9, 0.35],
].map((g) => new THREE.Vector4(...(g as [number, number, number, number])));

export const shared = {
  uTime: { value: 0 },
  uDetail: { value: null as THREE.Texture | null },
  uGlows: { value: GLOWS },
  /** The player's lantern: position, and brightness in w. */
  uLamp: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** Where the threads are heading, and how near they are to it (metres). */
  uPrey: { value: new THREE.Vector4(0, 0, 0, 60) },
  /** How brightly the threads show. */
  uThreads: { value: 0 },
  /** The village's awakening: radius the wave of light has reached. */
  uWake: { value: 0 },
  /** 1 hides everything in fog (while the model loads), 0 is the normal air. */
  uVeil: { value: 1 },
};

export const COMMON = /* glsl */ `
  #ifndef FOGGY
    #define FOGGY 1.0
  #endif
  uniform float uTime, uVeil, uThreads, uWake;
  uniform sampler2D uDetail;
  uniform vec4 uGlows[${GLOWS.length}], uLamp, uPrey;
  const vec3 AMBER = vec3(1.0, 0.40, 0.095);
  const vec3 SKYLIGHT = vec3(0.60, 0.84, 0.77);
  const vec3 MYCEL = vec3(0.30, 1.0, 0.78);
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

  /** The fog's colour in a direction, linear: a pale well of light high ahead of the start, near night behind. */
  vec3 fogColor(vec3 d) {
    float up = smoothstep(-0.12, 0.62, d.y);
    float ahead = smoothstep(-0.55, 0.98, dot(normalize(d.xz + 1e-5), vec2(-0.09, -0.996)));
    vec3 low = mix(vec3(0.010, 0.019, 0.021), vec3(0.050, 0.083, 0.080), ahead);
    vec3 high = mix(vec3(0.030, 0.058, 0.057), vec3(0.45, 0.62, 0.58), ahead);
    return mix(low, high, up * mix(0.7, 1.0, ahead));
  }
  float scatter(vec3 ro, vec3 rd, float t, vec3 lamp) {
    vec3 q = ro - lamp;
    float b = dot(rd, q), s = inversesqrt(max(dot(q, q) - b * b, 0.3));
    float p = (t + b) * s, k = b * s;
    return s * atan(p - k, 1.0 + p * k);
  }
  vec3 addFog(vec3 c, vec3 w) {
    vec3 v = w - cameraPosition;
    float t = length(v);
    vec3 rd = v / t;
    // thicker in the hollows and the ravine
    float mid = (w.y + cameraPosition.y) * 0.5, dens = FOGGY * 0.0052 * (0.62 + 0.75 * exp(-max(mid + 3.0, 0.0) * 0.085));
    float a = 1.0 - exp(-pow(t * dens, 2.0));
    a = 1.0 - (1.0 - a) * (1.0 - uVeil);
    vec3 f = fogColor(rd);
    float drift = texture2D(uDetail, rd.xz / (abs(rd.y) + 0.45) * 0.12 + vec2(uTime * 0.0012, uTime * 0.0004)).a;
    f *= 0.86 + 0.28 * drift;
    vec3 g = vec3(0.0);
    for (int i = 0; i < ${GLOWS.length}; i++) g += AMBER * (scatter(cameraPosition, rd, t, uGlows[i].xyz) * uGlows[i].w * 0.055 * exp(-distance(uGlows[i].xyz, cameraPosition) * 0.008));
    if (uLamp.w > 0.0) g += AMBER * (scatter(cameraPosition, rd, t, uLamp.xyz) * uLamp.w * 0.0032);
    return mix(c, f, a) + g * (1.0 - uVeil);
  }
  /** Linear light to display values: a soft shoulder, slightly green shadows. */
  vec3 develop(vec3 c) {
    c *= 1.42;
    c = c * (1.0 + c * 0.11) / (1.0 + c * 0.75);
    c = pow(max(c, 0.0), vec3(1.0 / 2.2));
    return c + (h21(gl_FragCoord.xy) - 0.5) / 160.0;
  }
  vec3 lampLight(vec3 w, vec3 n) {
    if (uLamp.w <= 0.0) return vec3(0.0);
    vec3 l = uLamp.xyz - w;
    float d2 = dot(l, l), reach = clamp(1.0 - d2 / 150.0, 0.0, 1.0);
    return AMBER * uLamp.w * 2.6 * reach * reach / (1.0 + d2 * 0.55) * (0.3 + 0.7 * max(dot(n, l * inversesqrt(d2 + 1e-4)), 0.0));
  }
  /** 0..1 where the wave of light has passed. */
  float woken(vec3 w) { return smoothstep(uWake, uWake - 9.0, distance(w, vec3(${s.hall[0]}, ${plan.hall.y.toFixed(1)}, ${s.hall[2]}))); }
`;

/** For fragment shaders that already have COMMON. */
export const CUSHION = /* glsl */ `
  /** Small moss cushions that shoulder against each other: 0 in the gaps, 1 on top. */
  float cushion(vec2 p) {
    p += (texture2D(uDetail, p * 0.05).ba - 0.5) * 1.6;
    float best = 0.0;
    for (int s = 0; s < 2; s++) {
      vec2 q = p / (s == 0 ? 1.15 : 0.62) + float(s) * 17.3, c = floor(q);
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
        vec2 o = c + vec2(i, j);
        float a = h21(o + 3.1), b = h21(o + 41.7), r = 0.52 + 0.30 * h21(o + 90.3);
        vec2 d = q - o - 0.2 - 0.6 * vec2(a, b);
        best = max(best, sqrt(max(1.0 - dot(d, d) / (r * r), 0.0)) * (s == 0 ? 1.0 : 0.62));
      }
    }
    return best;
  }
`;

const VERT = /* glsl */ `
  varying vec3 vW, vN, vC; varying vec2 vM;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz; vN = mat3(modelMatrix) * normal; vM = uv; vC = color.rgb;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const HEAD = /* glsl */ `
  ${COMMON} ${CUSHION}
  varying vec3 vW, vN, vC; varying vec2 vM;
  vec4 D(vec2 p) { return texture2D(uDetail, p); }
  vec3 bump(vec3 n, float h, float k) {
    vec3 dx = dFdx(vW), dy = dFdy(vW), a = cross(dy, n), b = cross(n, dx);
    float det = dot(dx, a);
    vec3 q = k * sign(det) * (dFdx(h) * a + dFdy(h) * b) / max(abs(det), 1e-9);
    // steep slopes are eased, or fine noise turns to blocks
    return normalize(n - q / (1.0 + length(q) * 0.75));
  }
  const vec3 BRIGHT = vec3(-0.18, 0.88, -0.44);
  /** Distance to the nearest vein of a branching web, in web units. */
  float web(vec2 p) {
    p += (D(p * 0.043).ba - 0.5) * 2.2;
    float a = abs(D(p * 0.031).a - 0.5), b = abs(D(p * 0.071 + 0.4).b - 0.5) * 0.9;
    return min(a, b);
  }
`;

/** One body per material: albedo `a`, height `h`, its strength `hk`, gloss `g`, emission `e`, and `mossy` (how readily moss settles). */
const BODY: Record<string, string> = {
  moss: /* glsl */ `
    float dist = distance(vW, cameraPosition), near = 1.0 - smoothstep(14.0, 60.0, dist);
    vec4 f1 = D(vW.xz * 0.61), f2 = D(vW.xz * 2.3), big = D(vW.xz * 0.027);
    float tuft = f1.b * 0.6 + f2.r * 0.4;
    float up = smoothstep(0.45, 1.0, n.y);
    a = mix(vec3(0.020, 0.030, 0.010), vec3(0.056, 0.072, 0.014), up * (0.2 + tuft * 0.95));
    a = mix(a, vec3(0.135, 0.145, 0.020), smoothstep(0.50, 0.70, big.a + (tuft - 0.5) * 0.35) * up * up * 0.6);
    a = mix(a, vec3(0.030, 0.026, 0.017), smoothstep(0.56, 0.70, big.b * 0.75 + f1.a * 0.3) * 0.8);
    // the trodden path: dark needles and wet grit
    float path = 1e9;
    vec2 q = vW.xz;
    ${[[-1.5, 3], [-4, -4], [-7.6, -11], [-10.5, -20], [-13.4, -31], [-11.5, -42], [-9, -50]].slice(0, -1).map((p, i, l) => { const b = [[-4, -4], [-7.6, -11], [-10.5, -20], [-13.4, -31], [-11.5, -42], [-9, -50]][i]; void l; return `{ vec2 o = vec2(${p[0].toFixed(1)}, ${p[1].toFixed(1)}), k = vec2(${(b[0] - p[0]).toFixed(2)}, ${(b[1] - p[1]).toFixed(2)}); path = min(path, distance(q, o + k * clamp(dot(q - o, k) / dot(k, k), 0.0, 1.0))); }`; }).join('\n    ')}
    float far_ = smoothstep(75.0, 25.0, dist), cu = mix(0.62, cushion(vW.xz), far_);
    float trod = smoothstep(1.35, 0.55, path + (f1.b - 0.5) * 1.4);
    a = mix(a, vec3(0.036, 0.030, 0.022) * (0.5 + f2.r * 1.1), trod * 0.85);
    h = tuft * 0.05 * (0.3 + near) + f2.r * 0.008 * near + cu * 0.30 * (1.0 - trod); hk = 1.0; g = 0.05 + trod * 0.4; mossy = 0.0;
    // sunk between cushions it is nearly black
    a *= mix(0.10, 1.05, smoothstep(0.15, 1.05, l.x));
    a *= mix(mix(0.05, 0.86, smoothstep(0.10, 0.97, cu)), 0.8, trod);
    a = mix(a, a * vec3(1.75, 1.55, 0.9), smoothstep(0.72, 0.98, cu) * (1.0 - trod) * smoothstep(0.35, 0.65, big.b));
    // dew
    e += SKYLIGHT * step(0.9965, h21(floor(vW.xz * 45.0))) * near * 0.10 * l.x;
    // threads
    float toPrey = distance(vW.xz, uPrey.xy), front = uPrey.w + (f1.a - 0.5) * 5.0 + (f1.b - 0.5) * 2.0;
    float grown = smoothstep(front, front + 2.2, toPrey) * smoothstep(front + 34.0, front + 8.0, toPrey) * uThreads;
    float wk = woken(vW);
    float steps = wk * smoothstep(4.5, 0.4, toPrey) * 1.5;
    float lace = web(vW.xz * 1.6), fine = web(vW.xz * 4.7 + 7.0);
    float vein = smoothstep(0.020, 0.003, lace) + smoothstep(0.022, 0.004, fine) * 0.45;
    float pulse = 0.6 + 0.4 * sin(uTime * 2.6 - toPrey * 0.75);
    float tip = exp(-abs(toPrey - front - 1.2) * 0.8);
    e += MYCEL * vein * ((grown * (0.32 + 0.55 * pulse) + grown * tip * 1.2) * 0.75 + wk * 0.05 + steps * 0.5);
    e += MYCEL * grown * tip * 0.02;`,
  stone: /* glsl */ `
    float cr = smoothstep(0.018, 0.003, abs(D(vW.xz * 0.11 + vW.y * 0.09).a - 0.5));
    a = mix(vec3(0.115, 0.125, 0.112), vec3(0.055, 0.062, 0.058), d2.a) * (0.6 + d1.r * 0.75);
    a *= 1.0 - cr * 0.65; h = d1.b * 0.05 - cr * 0.05 + d1.r * 0.01; g = 0.42; mossy = 0.62;`,
  archstone: /* glsl */ `
    a = mix(vec3(0.33, 0.27, 0.19), vec3(0.17, 0.14, 0.105), d2.a) * (0.6 + d1.r * 0.7); h = d1.b * 0.04; g = 0.2; mossy = 0.35;`,
  inwall: /* glsl */ `
    // woven strands that run up the wall
    float st = D(vec2(vM.x * 0.11, vM.y * 0.018)).g, st2 = D(vec2(vM.x * 0.31, vM.y * 0.03) + 0.3).g;
    a = mix(vec3(0.27, 0.205, 0.135), vec3(0.10, 0.075, 0.055), st) * (0.65 + st2 * 0.6); float kn = D(vM * vec2(0.8, 0.45)).b, th = smoothstep(0.014, 0.002, abs(D(vec2(vM.x * 0.21 + vM.y * 0.03, vM.y * 0.05)).a - 0.5)); a *= (0.35 + kn) * 0.62; a = mix(a, vec3(0.36, 0.33, 0.25), th * 0.6); h = st * 0.14 + st2 * 0.07 + kn * 0.10 + th * 0.05; g = 0.18; mossy = 0.0;`,
  stem: /* glsl */ `
    float st = D(vec2(vM.x * 0.085, vM.y * 0.016)).g, st2 = D(vec2(vM.x * 0.30, vM.y * 0.05) + 0.4).g;
    float band = D(vec2(vM.x * 0.013, vM.y * 0.21)).b;
    a = mix(vec3(0.094, 0.088, 0.071), vec3(0.030, 0.031, 0.028), st * 0.75 + band * 0.4) * (0.55 + st2 * 0.8);
    float kn = D(vM * vec2(0.55, 0.32)).b; a *= 0.6 + 0.8 * kn; h = st * 0.16 + st2 * 0.06 + band * 0.08 + kn * 0.12; g = 0.25; mossy = 0.55;`,
  shingle: /* glsl */ `
    float r = length(vM), th = atan(vM.x, vM.y) / 6.28318;
    float rows = r / 0.66, row = floor(rows), fr = fract(rows);
    float n_ = max(8.0, floor(row * 0.66 * 6.28318 / 0.62));
    float col = th * n_ + 0.5 * mod(row, 2.0), id = floor(col), fc = fract(col);
    float k = h21(vec2(id, row)), k2 = h21(vec2(id + 9.0, row * 1.7));
    float edge = smoothstep(0.0, 0.10, fc) * smoothstep(1.0, 0.90, fc);
    float lip = smoothstep(1.0, 0.82, fr + (k - 0.5) * 0.2);
    float far_ = smoothstep(0.7, 0.18, fwidth(rows));
    a = mix(vec3(0.062, 0.056, 0.040), vec3(0.026, 0.029, 0.025), k) * (0.55 + d1.r * 0.7);
    a = mix(a, vec3(0.12, 0.075, 0.030), step(0.72, k2) * 0.7);
    a *= mix(0.72, edge * (0.35 + 0.65 * lip), far_);
    h = (fr * 0.10 + (k - 0.5) * 0.05) * far_ + d1.b * 0.02; hk = 1.0; g = 0.18;
    float R = uCap;
    // light escapes between the rows, most of all near the crown
    float crown = smoothstep(0.95, 0.38, r / R + (d2.a - 0.5) * 0.25);
    float slit = mix(0.40, smoothstep(0.62, 0.80, fr), far_) * step(0.34, k2) * step(0.0, n.y);
    e += AMBER * vec3(1.0, 1.12, 1.35) * slit * crown * (0.28 + 0.75 * k * k) * (0.9 + 0.1 * sin(uTime * 0.7 + k * 40.0));
    a += AMBER * crown * 0.05;
    mossy = 0.35 + 0.65 * smoothstep(0.55, 0.92, r / R);`,
  dome: /* glsl */ `
    float r = length(vM), th = atan(vM.x, vM.y);
    float ring = abs(fract(r / 1.7 + (d2.a - 0.5) * 0.5) - 0.5);
    vec4 b1 = D(vM * 0.16), b2 = D(vM * 0.055);
    a = mix(vec3(0.022, 0.028, 0.024), vec3(0.040, 0.050, 0.032), b2.b) * (0.5 + b1.b * 0.9);
    a *= 0.7 + 0.5 * smoothstep(0.05, 0.3, ring);
    h = b1.b * 0.32 + b2.b * 0.3 + smoothstep(0.0, 0.16, ring) * 0.12 + d1.r * 0.03; hk = 1.0; g = 0.22; mossy = 0.8;`,
  gill: /* glsl */ `
    float r = length(vM), th = atan(vM.x, vM.y) / 6.28318;
    float fin = abs(fract(th * 260.0) - 0.5) * 2.0;
    float soft = clamp(1.0 - fwidth(th * 260.0), 0.0, 1.0);
    a = vec3(0.22, 0.165, 0.105) * (0.55 + d1.r * 0.4) * mix(0.75, 0.4 + 0.8 * fin, soft); g = 0.08; mossy = 0.0;
    float wk = woken(vW);
    e += mix(MYCEL, vec3(0.9, 1.0, 0.75), 0.3) * wk * (0.055 + 0.03 * sin(uTime * 0.9 - r * 0.9)) * (0.4 + fin);`,
  deck: /* glsl */ `
    float b = vW.x * 0.94 + vW.z * 0.34, id = floor(b / 0.24), f = fract(b / 0.24);
    a = mix(vec3(0.085, 0.066, 0.045), vec3(0.045, 0.040, 0.033), h21(vec2(id, 2.0))) * (0.6 + D(vec2(b * 0.8, vW.z * 0.09)).r * 0.8);
    a *= 0.4 + 0.6 * smoothstep(0.02, 0.10, f) * smoothstep(0.98, 0.90, f); g = 0.3; mossy = 0.3;`,
  wood: `a = vec3(0.11, 0.072, 0.040) * (0.5 + D(vW.xz * vec2(0.9, 0.12)).g); g = 0.25; mossy = 0.3;`,
  root: `a = vec3(0.036, 0.034, 0.026) * (0.6 + d1.r * 0.8); g = 0.2; mossy = 0.3;`,
  bark: /* glsl */ `
    float st = D(vec2(vM.x * 0.16, vM.y * 0.025)).g, st2 = D(vec2(vM.x * 0.5, vM.y * 0.06) + 0.2).g, cut = D(vec2(vM.x * 0.09, vM.y * 0.16)).b;
    a = mix(vec3(0.105, 0.090, 0.072), vec3(0.017, 0.016, 0.014), smoothstep(0.35, 0.7, st * 0.8 + cut * 0.25)) * (0.5 + st2 * 0.9);
    h = -st * 0.20 - st2 * 0.06 - cut * 0.05; hk = 1.0; g = 0.2; mossy = 0.45;`,
  tin: `a = mix(vec3(0.20, 0.205, 0.19), vec3(0.075, 0.042, 0.022), smoothstep(0.45, 0.65, d2.b + d1.b * 0.2)) * (0.6 + d1.r * 0.6); g = 0.6; mossy = 0.2;`,
  stake: /* glsl */ `
    float band = step(0.5, fract(vW.y * 2.5));
    a = mix(vec3(0.42, 0.40, 0.33), vec3(0.30, 0.055, 0.03), band) * (0.4 + d1.r * 0.7); g = 0.2; mossy = 0.4;`,
  cloth: `a = mix(vec3(0.070, 0.074, 0.062), vec3(0.036, 0.040, 0.036), d2.b) * (0.6 + D(vM * 3.0).r * 0.7); h = d1.b * 0.012; g = 0.12; mossy = 0.45;`,
  strap: `a = vec3(0.030, 0.026, 0.021) * (0.6 + d1.r * 0.8); g = 0.3; mossy = 0.35;`,
  helmet: `a = mix(vec3(0.42, 0.44, 0.40), vec3(0.15, 0.16, 0.135), smoothstep(0.42, 0.66, D(vW.xy * 1.3 + vW.z).b)) * (0.65 + d1.r * 0.4); g = 0.75; mossy = 0.35;`,
  visor: `a = vec3(0.010, 0.013, 0.013); g = 1.6; mossy = 0.0; e += MYCEL * smoothstep(0.03, 0.0, web(vM * 5.0)) * (0.05 + 0.05 * sin(uTime * 0.8 + vW.x));`,
  thread: `a = vec3(0.42, 0.46, 0.39) * (0.6 + d1.r * 0.6); g = 0.1; mossy = 0.0; e += MYCEL * (0.02 + woken(vW) * 0.12);`,
  fungus: `a = vec3(0.46, 0.50, 0.41) * (0.55 + d1.r * 0.6); g = 0.3; mossy = 0.0; e += MYCEL * (0.012 + woken(vW) * 0.2) + a * 0.02;`,
  mycel: /* glsl */ `
    float lace = web(vW.xz * 2.2), fine = web(vW.xz * 6.0 + 3.0), r = length(vM);
    float v2 = smoothstep(0.03, 0.004, lace) + smoothstep(0.03, 0.005, fine) * 0.6;
    a = vec3(0.09, 0.10, 0.08) + v2 * 0.3; h = v2 * 0.03; g = 0.2; mossy = 0.0;
    e += MYCEL * v2 * (0.10 + 0.09 * sin(uTime * 1.3 - r * 2.4) + woken(vW) * 0.5);`,
};

const LIT = (body: string) => /* glsl */ `
  ${HEAD}
  uniform float uCap;
  void main() {
    vec3 n = normalize(vN), v = normalize(vW - cameraPosition);
    #ifdef DOUBLE_SIDED
      if (dot(n, v) > 0.0) n = -n;
    #endif
    vec3 l = vC * vC * vec3(${plan.range.map((q) => q.toFixed(2)).join(', ')});
    vec4 d1 = D(vec2(vW.x + vW.z * 0.7, vW.y + vW.z * 0.4) * 0.47), d2 = D(vec2(vW.x - vW.z * 0.6, vW.y * 0.8 + vW.z * 0.5) * 0.083);
    vec3 a = vec3(0.2), e = vec3(0.0);
    float h = 0.0, hk = 1.0, g = 0.15, mossy = 0.5;
    { ${body} }
    // moss settles on whatever faces up
    vec4 m1 = D(vW.xz * 0.19 + vW.y * 0.05), m2 = D(vW.xz * 1.3 + vW.y);
    float cover = smoothstep(0.44, 0.62, (smoothstep(-0.05, 0.9, n.y) * 0.85 + (m1.b - 0.5) * 0.9) * mossy * 1.35);
    a = mix(a, mix(vec3(0.020, 0.028, 0.014), vec3(0.066, 0.082, 0.030), m2.r * 0.6 + m1.a * 0.5), cover);
    h = mix(h, h * 0.4 + m2.b * 0.05 + m1.b * 0.14, cover);
    g = mix(g, 0.06, cover); e *= 1.0 - cover * 0.8;
    vec3 nb = bump(n, h, hk);
    float turn = clamp(1.0 + 1.25 * (dot(nb, BRIGHT) - dot(n, BRIGHT)), 0.12, 2.1);
    float wk = woken(vW);
    vec3 c = a * (SKYLIGHT * l.x * 0.92 * turn + AMBER * l.y * 2.6 * (0.6 + 0.4 * turn) + MYCEL * l.z * wk * 0.30 + lampLight(vW, nb)) + e;
    // rain-wet sheen: the fog's light, as far as the baked sky says it reaches here
    vec3 r = reflect(v, normalize(mix(n, nb, 0.7)));
    float f = 0.035 + 0.965 * pow(1.0 - clamp(-dot(v, nb), 0.0, 1.0), 5.0);
    c += f * g * (fogColor(vec3(r.x, abs(r.y), r.z)) * clamp(l.x * 0.9, 0.0, 1.0) * 1.7 + AMBER * l.y * 0.3);
    if (uLamp.w > 0.0) {
      vec3 hl = normalize(normalize(uLamp.xyz - vW) - v);
      c += AMBER * uLamp.w * g * pow(max(dot(nb, hl), 0.0), 40.0) * 1.2 / (1.0 + dot(uLamp.xyz - vW, uLamp.xyz - vW) * 0.5);
    }
    gl_FragColor = vec4(develop(addFog(c, vW)), 1.0);
  }
`;

const EMIT = (color: string) => /* glsl */ `
  ${HEAD}
  void main() { gl_FragColor = vec4(develop(addFog(${color}, vW)), 1.0); }
`;
const SPECIAL: Record<string, string> = {
  // leaded panes with something dim moving behind them
  window: EMIT(`mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.62, 0.26), smoothstep(0.0, 0.9, vM.y)) * (1.25 + 1.6 * h21(vec2(floor(vM.x / 3.0 + 0.5), 4.0))) * (0.55 + 0.45 * step(0.035, abs(fract(vM.x / 3.0 + 0.5) - 0.5) * 3.0)) * (0.93 + 0.07 * sin(uTime * 1.7 + floor(vM.x / 3.0 + 0.5) * 2.1))`),
  lantern: EMIT('vec3(1.0, 0.52, 0.17) * (4.0 + 0.4 * sin(uTime * 5.0 + vW.x))'),
  lamp: EMIT('vec3(1.0, 0.56, 0.20) * (3.6 + 0.35 * sin(uTime * 7.0 + vW.x) * sin(uTime * 3.1))'),
};

export function hollowMaterial(name: string, capRadius = 20): THREE.ShaderMaterial {
  const two = name === 'gill' || name === 'archstone';
  return new THREE.ShaderMaterial({
    name, defines: two ? { DOUBLE_SIDED: '' } : {},
    uniforms: { ...shared, uCap: { value: capRadius } },
    vertexShader: VERT, fragmentShader: SPECIAL[name] ?? LIT(BODY[name] ?? ''),
    vertexColors: true, side: two || name === 'window' || name === 'root' ? THREE.DoubleSide : THREE.FrontSide,
  });
}
