import * as THREE from 'three';
import { fbm, rng, valueNoise } from '../../core/noise';
import plan from './plan.json';

/**
 * Surfaces of the horn station. Their light was baked in Blender (see
 * tools/horns) as three layers: grey sky, warm lamps, red beacons. The
 * shaders here work in linear light and add the weathering, reflections, fog
 * and the glow that lamps throw into the fog.
 */

/** Tiling noise: R fine grain, G long vertical runs, B scratches and flakes, A broad clouds. */
async function grime(): Promise<THREE.DataTexture> {
  const n = 512, d = new Uint8Array(n * n * 4), r = rng(4);
  let since = performance.now();
  for (let y = 0; y < n; y++) {
    // in slices, so the menu stays smooth meanwhile
    if (performance.now() - since > 6) {
      await new Promise((r) => setTimeout(r));
      since = performance.now();
    }
    for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n;
      const run = valueNoise(u * 96, v * 3, 5, 96 * 3) * 0.6 + valueNoise(u * 24, v * 2, 6, 24) * 0.4;
      const flake = fbm(u * 16, v * 16, 4, 9, 16);
      d.set([
        (fbm(u * 32, v * 32, 3, 2, 32) * 0.8 + r() * 0.2) * 255,
        run * 255, flake * 255, fbm(u * 5, v * 5, 4, 3, 5) * 255,
      ], (y * n + x) * 4);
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

/** Lamps that light up the fog: x, y, z, strength (negative = red, pulsing). */
const masts = plan.beacons.slice(0, 4) as number[][];
const FOG_LAMPS = [
  ...masts.map((b) => new THREE.Vector4(b[0], b[1], b[2], b[3] ? 1.1 : -0.5)),
  new THREE.Vector4(15, 8, -20, 0.55), new THREE.Vector4(15, 8, -55, 0.75),
];

export const shared = {
  uTime: { value: 0 },
  /** Brightness of the red beacons. */
  uRed: { value: 1 },
  uDetail: { value: null as THREE.Texture | null },
  uFogLamps: { value: FOG_LAMPS },
  /** The colour each lamp adds to the fog, dimmed by its distance from the camera. */
  uFogColors: { value: FOG_LAMPS.map(() => new THREE.Vector3()) },
  /** 1 hides everything in fog (while the model loads), 0 is the normal air. */
  uVeil: { value: 1 },
};

/** Per-frame part of the fog glow, so pixels don't have to repeat it. */
export function lightFog(camera: THREE.Vector3): void {
  FOG_LAMPS.forEach((l, i) => {
    const a = Math.exp(-Math.hypot(l.x - camera.x, l.y - camera.y, l.z - camera.z) * 0.006) * 0.045;
    if (l.w > 0) shared.uFogColors.value[i].set(1, 0.43, 0.13).multiplyScalar(a * l.w);
    else shared.uFogColors.value[i].set(1, 0.075, 0.045).multiplyScalar(a * -l.w * shared.uRed.value);
  });
}

export const COMMON = /* glsl */ `
  uniform float uTime, uRed, uVeil;
  uniform sampler2D uDetail;
  uniform vec4 uFogLamps[${FOG_LAMPS.length}];
  uniform vec3 uFogColors[${FOG_LAMPS.length}];
  const vec3 WARM = vec3(1.0, 0.43, 0.13);
  const vec3 RED = vec3(1.0, 0.075, 0.045);
  const vec3 SKYLIGHT = vec3(0.60, 0.80, 0.86);
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

  /** Overcast sky, linear: pale over the open sea, almost night behind the dish. */
  vec3 skyColor(vec3 d) {
    float s = smoothstep(-0.45, 0.98, dot(normalize(d.xz + 1e-5), vec2(-0.58, 0.815)));
    float y = clamp(d.y, 0.0, 1.0);
    vec3 low = mix(vec3(0.0085, 0.021, 0.0285), vec3(0.075, 0.165, 0.195), s);
    vec3 high = mix(vec3(0.013, 0.031, 0.040), vec3(0.40, 0.53, 0.50), s);
    return mix(low, high, smoothstep(0.0, 0.62, y));
  }

  /** Light a lamp scatters towards the eye along a ray of length t. */
  float scatter(vec3 ro, vec3 rd, float t, vec3 lamp) {
    vec3 q = ro - lamp;
    float b = dot(rd, q), s = inversesqrt(max(dot(q, q) - b * b, 0.05));
    // atan(p) - atan(q) in one go; the angle between them is always 0..pi
    float p = (t + b) * s, k = b * s;
    return s * atan(p - k, 1.0 + p * k);
  }
  vec3 lampGlow(vec3 rd, float t) {
    vec3 c = vec3(0.0);
    for (int i = 0; i < ${FOG_LAMPS.length}; i++) {
      c += uFogColors[i] * scatter(cameraPosition, rd, t, uFogLamps[i].xyz);
    }
    return c;
  }

  vec3 addFog(vec3 c, vec3 w) {
    vec3 v = w - cameraPosition;
    float t = length(v);
    vec3 rd = v / t;
    float a = 1.0 - exp(-pow(t * 0.0034, 1.3));
    a = 1.0 - (1.0 - a) * (1.0 - uVeil);
    vec3 f = skyColor(vec3(rd.x, rd.y * 0.75 + 0.02, rd.z));
    return mix(c, f, a) + lampGlow(rd, t) * (1.0 - uVeil);
  }

  /** Linear light to display values. */
  vec3 develop(vec3 c) {
    c *= 1.65;
    c = c * (1.0 + c * 0.11) / (1.0 + c * 0.75);
    c = pow(max(c, 0.0), vec3(1.0 / 2.2));
    // hide banding in the dark sky
    return c + (h21(gl_FragCoord.xy) - 0.5) / 160.0;
  }
`;

const VERT = /* glsl */ `
  varying vec3 vW, vN; varying vec2 vM;
  #if defined(MAPPED)
    attribute vec2 uv1; varying vec2 vL;
  #elif defined(PAINTED)
    varying vec3 vC;
  #endif
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz; vN = mat3(modelMatrix) * normal; vM = uv;
    #if defined(MAPPED)
      vL = uv1;
    #elif defined(PAINTED)
      vC = color.rgb;
    #endif
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const HEAD = /* glsl */ `
  ${COMMON}
  varying vec3 vW, vN; varying vec2 vM;
  #if defined(MAPPED)
    uniform sampler2D uLight; varying vec2 vL;
  #elif defined(PAINTED)
    varying vec3 vC;
  #else
    uniform vec3 uFlat;
  #endif
  /** Baked light: sky, warm, red. */
  vec3 baked() {
    #if defined(MAPPED)
      vec3 l = texture2D(uLight, vL).rgb;
      return l * l * vec3(${plan.range.map((v) => v.toFixed(2)).join(', ')});
    #elif defined(PAINTED)
      return vC * vC * vec3(${plan.range.map((v) => v.toFixed(2)).join(', ')});
    #else
      return uFlat;
    #endif
  }
  vec4 D(vec2 p) { return texture2D(uDetail, p); }
  /** Thin dark line every \`w\` metres, kept steady in the distance. */
  float seam(float x, float w, float half_) {
    float q = abs(fract(x / w + 0.5) - 0.5) * w, f = fwidth(x) + 1e-5;
    return (1.0 - smoothstep(half_, half_ + f * 1.2, q)) * clamp(half_ * 2.5 / f, 0.0, 1.0);
  }
  vec3 bump(vec3 n, float h, float k) {
    vec3 dx = dFdx(vW), dy = dFdy(vW), a = cross(dy, n), b = cross(n, dx);
    float det = dot(dx, a);
    return normalize(abs(det) * n - k * sign(det) * (dFdx(h) * a + dFdy(h) * b) + n * 1e-9);
  }
  const vec3 BRIGHT = vec3(-0.52, 0.42, 0.74);
  float snowRelief(vec2 p, float near) {
    return D(p * 0.021).b * 1.5 + D(vec2(p.x * 0.05 + p.y * 0.02, p.y * 0.16)).a * 0.3 + D(p * 0.11).b * 0.3 + (D(p * 0.43).b * 0.1 + D(p * 1.7).r * 0.02) * near;
  }
  vec2 snowSlope(vec2 p, float near) {
    const float e = 0.07;
    float o = snowRelief(p, near);
    return vec2(snowRelief(p + vec2(e, 0.0), near) - o, snowRelief(p + vec2(0.0, e), near) - o) / e * 0.8;
  }
  vec3 lightUp(vec3 albedo, vec3 l, vec3 n, vec3 nb) {
    float turn = clamp(1.0 + 1.1 * (dot(nb, BRIGHT) - dot(n, BRIGHT)), 0.25, 1.9);
    return albedo * (SKYLIGHT * l.x * 0.8 * turn + WARM * l.y * 1.15 + RED * l.z * uRed * 1.1);
  }
`;

/**
 * One body per material: sets albedo `a`, height `h` (for the bump, metres),
 * its strength `hk`, gloss `g` and optionally emission `e`.
 */
const BODY: Record<string, string> = {
  concrete: /* glsl */ `
    float j = max(seam(vM.x, 3.0, 0.018), seam(vM.y, 1.5, 0.014));
    float run = D(vM * vec2(0.11, 0.035)).g, run2 = D(vM * vec2(0.5, 0.05) + 0.3).g;
    float dirt = smoothstep(0.34, 0.75, run * 0.6 + d2.a * 0.55) * 0.75 + smoothstep(0.55, 0.85, run2) * 0.3;
    a = mix(vec3(0.235, 0.24, 0.225), vec3(0.15, 0.155, 0.15), d2.a) * (0.72 + d1.r * 0.5);
    a = mix(a, vec3(0.045, 0.043, 0.038), clamp(dirt, 0.0, 0.88));
    a = mix(a, vec3(0.13, 0.062, 0.028), smoothstep(0.62, 0.8, D(vM * vec2(0.23, 0.04) + 0.6).g) * 0.45 * smoothstep(0.4, 0.6, d3.a));
    a *= 1.0 - j * 0.55;
    h = d1.r * 0.012 + d1.b * 0.01 - j * 0.012; g = 0.12; hk = 1.0;`,
  roof: /* glsl */ `
    a = vec3(0.09, 0.093, 0.095) * (0.6 + d1.r * 0.8);
    float puddle = smoothstep(0.52, 0.62, d2.a);
    a *= 1.0 - puddle * 0.5; h = d1.r * 0.02 * (1.0 - puddle); g = 0.1 + puddle * 0.7; snowy = 1.35;`,
  hornin: /* glsl */ `
    // uv: x around, y along the horn; soot has run out from the throat
    float along = clamp((vM.y - 9.0) / 21.0, 0.0, 1.0);
    float r1 = D(vec2(vM.x * 0.045, vM.y * 0.011)).g, r2 = D(vec2(vM.x * 0.16, vM.y * 0.016) + 0.37).g, cl = D(vM * vec2(0.028, 0.02)).a;
    float blot = D(vM * vec2(0.011, 0.017) + 0.71).b;
    float soot = smoothstep(0.46, 0.86, r1 * 0.3 + r2 * 0.14 + cl * 0.4 + blot * 0.42 + (d1.r - 0.5) * 0.3 + (d1.b - 0.5) * 0.25 + (0.3 - along) * 0.5);
    soot = max(soot, smoothstep(13.0, 6.0, vM.y + (r2 - 0.5) * 6.0) * 0.97);
    float speck = (smoothstep(0.54, 0.8, d1.b) * 0.35 + smoothstep(0.52, 0.82, D(vM * 0.035 + 0.2).b) * 0.6) * (0.35 + 1.3 * D(vM * 1.3).r);
    float j = max(seam(vM.x, 100.531 / 32.0, 0.02), seam(vM.y, 5.0, 0.02));
    a = mix(vec3(0.8, 0.81, 0.76), vec3(0.58, 0.6, 0.58), d2.a) * (0.82 + d1.r * 0.28);
    a = mix(a, vec3(0.03, 0.032, 0.032), clamp(soot * 0.9 + speck * 0.35 * (1.0 - along * 0.5), 0.0, 0.95));
    a = mix(a, vec3(0.12, 0.06, 0.03), smoothstep(0.58, 0.8, r2) * 0.3 * along);
    a *= 1.0 - j * 0.45;
    h = d1.b * 0.012 - j * 0.01; g = 0.12; hk = 0.8; snowy = 0.62;`,
  hornout: /* glsl */ `
    vec2 cell = floor(vM / vec2(3.1416, 2.5));
    float pv = h21(cell), j = max(seam(vM.x, 3.1416, 0.025), seam(vM.y, 2.5, 0.025));
    float run = D(vec2(vM.y * 0.12, vM.x * 0.03)).g;
    a = mix(vec3(0.17, 0.165, 0.15), vec3(0.09, 0.088, 0.083), d2.a) * (0.65 + pv * 0.55) * (0.7 + d1.r * 0.5);
    a = mix(a, vec3(0.1, 0.042, 0.018), smoothstep(0.45, 0.75, run * 0.55 + d2.b * 0.5) * 0.65);
    a = mix(a, vec3(0.025), smoothstep(0.5, 0.75, D(vM * 0.05 + 0.4).b) * 0.6);
    a *= 1.0 - j * 0.6; h = d1.b * 0.008 - j * 0.014; g = 0.28;`,
  steel: /* glsl */ `
    a = mix(vec3(0.05, 0.054, 0.056), vec3(0.062, 0.043, 0.032), smoothstep(0.5, 0.68, d2.b)) * (0.6 + d1.r * 0.8);
    h = d1.b * 0.004; g = 0.3; snowy = 0.8;`,
  driver: `a = vec3(0.022, 0.023, 0.024) * (0.6 + d1.r * 0.8); g = 0.12; snowy = 0.0;`,
  rail: `a = vec3(0.1, 0.088, 0.07) * (0.6 + d1.r * 0.8); g = 0.3; snowy = 0.5;`,
  panel: /* glsl */ `
    float run = D(vM * vec2(0.3, 0.06)).g;
    a = mix(vec3(0.17, 0.2, 0.2), vec3(0.11, 0.05, 0.025), smoothstep(0.52, 0.75, run * 0.6 + d2.b * 0.42) * 0.7) * (0.65 + d1.r * 0.6);
    h = d1.b * 0.004; g = 0.3;`,
  dish: /* glsl */ `
    // uv: x in 96ths of a turn, y metres from the middle
    float n = vM.y > 62.0 ? 1.0 : vM.y > 30.0 ? 2.0 : 4.0;
    vec2 cell = floor(vec2(vM.x / n, vM.y / 4.0));
    float across = fract(vM.x / n) * n * vM.y * 0.06545;
    float edge = min(across, n * vM.y * 0.06545 - across), fw = fwidth(vM.y) + 1e-4;
    float j = max(seam(vM.y, 4.0, 0.07), (1.0 - smoothstep(0.07, 0.07 + fw * 1.4, edge)) * clamp(0.18 / fw, 0.0, 1.0));
    float big = D(vW.xy * 0.0021).a, run = D(vec2(vW.x * 0.012, vW.y * 0.0022)).g;
    a = vec3(0.155, 0.175, 0.175) * (0.8 + h21(cell) * 0.2) * (0.84 + h21(vec2(floor(vM.y / 12.0), 3.0)) * 0.3) * (0.5 + big * 0.9) * (0.7 + run * 0.6);
    a *= 1.0 - j * 0.7; g = 0.05; h = 0.0;`,
  grate: /* glsl */ `
    vec2 q = abs(fract(vM / vec2(0.09, 0.035)) - 0.5);
    float f = clamp(1.0 - fwidth(vM.y) / 0.02, 0.0, 1.0);
    a = vec3(0.085, 0.082, 0.078) * mix(0.75, 0.35 + 0.95 * step(0.33, max(q.x, q.y)), f); g = 0.25; snowy = 0.55;`,
  floor: /* glsl */ `
    float j = max(seam(vM.x, 0.6, 0.004), seam(vM.y, 0.6, 0.004));
    a = mix(vec3(0.075, 0.085, 0.078), vec3(0.045, 0.045, 0.042), d2.a) * (0.75 + d1.r * 0.4) * (0.9 + 0.2 * h21(floor(vM / 0.6)));
    a *= 1.0 - j * 0.5; h = d1.b * 0.001; g = 0.5; snowy = 0.0;`,
  iwall: /* glsl */ `
    float up = mod(vW.y - 0.02, vW.y > 20.0 ? 26.5 : 4.0);
    a = up < 1.25 && abs(vN.y) < 0.5 ? vec3(0.085, 0.13, 0.115) : vec3(0.34, 0.33, 0.28);
    a = mix(a, vec3(0.03), smoothstep(0.012, 0.004, abs(up - 1.25)) * step(abs(vN.y), 0.5));
    float run = D(vM * vec2(0.4, 0.1)).g;
    a *= (0.75 + d1.r * 0.35) * (1.0 - 0.45 * smoothstep(0.5, 0.8, run * 0.6 + d2.a * 0.45));
    a = mix(a, vec3(0.13, 0.12, 0.105), smoothstep(0.66, 0.7, d2.b) * 0.8);
    h = d1.r * 0.002; g = 0.2; snowy = 0.0;`,
  desk: `a = vec3(0.115, 0.125, 0.118) * (0.7 + d1.r * 0.5); a = mix(a, vec3(0.04), smoothstep(0.6, 0.72, d2.b) * 0.5); g = 0.3; snowy = 0.0;`,
  seat: `a = vec3(0.028, 0.025, 0.022) * (0.7 + d1.r * 0.7); g = 0.25; snowy = 0.0;`,
  panelboard: /* glsl */ `
    vec2 q = vM / vec2(0.075, 0.08), id = floor(q), f = fract(q) - 0.5;
    float k = h21(id), on = step(0.35, fract(k * 7.0 + floor(uTime * (0.4 + k)) * 0.37 * step(0.8, k)));
    float button = step(max(abs(f.x), abs(f.y)), 0.32) * step(0.25, k);
    a = mix(vec3(0.045, 0.05, 0.048), k > 0.6 ? vec3(0.32, 0.3, 0.25) : vec3(0.1), button) * (0.7 + d1.r * 0.5);
    e = button * on * step(0.84, k) * (k > 0.96 ? RED : k > 0.9 ? vec3(0.15, 0.9, 0.35) : WARM) * 0.7; g = 0.35; snowy = 0.0;`,
  rack: /* glsl */ `
    vec2 q = vM / vec2(0.95, 0.27), id = floor(q), f = fract(q);
    float k = h21(id + 3.0);
    a = vec3(0.035, 0.038, 0.038) * (0.6 + k * 0.9) * (1.0 - 0.7 * step(f.y, 0.06));
    vec2 led = vec2(f.x * 26.0, f.y * 5.0), li = floor(led), lf = fract(led) - 0.5;
    float lk = h21(li + id * 17.0);
    float lit = step(0.7, lk) * step(0.3, k) * step(1.0, li.y) * step(li.y, 2.0) * step(0.4, fract(lk * 13.0 + floor(uTime * (1.0 + lk * 6.0)) * 0.618));
    e = lit * smoothstep(0.3, 0.12, length(lf)) * (lk > 0.93 ? RED : lk > 0.82 ? vec3(0.2, 1.0, 0.45) : WARM) * 1.1;
    g = 0.35; snowy = 0.0;`,
  chart: /* glsl */ `
    float c = D(vM * 0.16).a * 9.0, w = fwidth(c) + 1e-4, line = smoothstep(w * 1.6, 0.0, abs(fract(c) - 0.5) - 0.02);
    vec2 gr = abs(fract(vM * 4.0) - 0.5);
    a = mix(vec3(0.5, 0.47, 0.38), vec3(0.12, 0.2, 0.26), line * 0.7);
    a = mix(a, vec3(0.42, 0.12, 0.08), smoothstep(0.485, 0.495, max(gr.x, gr.y)) * 0.35) * (0.8 + d1.r * 0.3); g = 0.05; snowy = 0.0;`,
  snow: /* glsl */ `
    float dist = distance(vW, cameraPosition), near = 1.0 - smoothstep(25.0, 90.0, dist);
    vec2 p = vW.xz;
    float crust = D(p * 0.21).b, fine = D(p * 0.9).r, wind = D(vec2(p.x * 0.05 + p.y * 0.02, p.y * 0.16)).a;
    a = vec3(0.74, 0.79, 0.82) * (0.84 + wind * 0.22) * (0.95 + ((fine - 0.5) * 0.2 + (D(p * 2.7).r - 0.5) * 0.22 * (1.0 - smoothstep(4.0, 22.0, dist))) * near);
    // steep faces show old blue ice, the waterline is wet and dark
    float steep = smoothstep(0.82, 0.55, normalize(vN).y + (crust - 0.5) * 0.25);
    a = mix(a, vec3(0.3, 0.42, 0.47), steep * 0.6);
    float wet = smoothstep(0.75, 0.02, vW.y + (crust - 0.5) * 0.7);
    a = mix(a, vec3(0.09, 0.14, 0.165), wet * 0.85);
    // rock breaking through near the station
    float rock = smoothstep(0.64, 0.7, D(p * 0.017 + 0.13).b + D(p * 0.12).r * 0.12 - 0.05) * smoothstep(4.4, 3.2, vW.y) * smoothstep(0.2, 1.0, vW.y);
    a = mix(a, vec3(0.045, 0.045, 0.043) * (0.6 + fine), rock * 0.9);
    slope = snowSlope(p, near);
    g = 0.08 + wet * 0.55; snowy = 0.0;
    e = SKYLIGHT * step(0.9975, h21(floor(p * 60.0))) * near * 0.1 * baked().x;`,
  ice: `a = mix(vec3(0.5, 0.58, 0.61), vec3(0.24, 0.32, 0.35), d1.b) * (0.7 + d1.r * 0.4); h = d1.b * 0.03; g = 0.45;`,
};

const LIT = (body: string) => /* glsl */ `
  ${HEAD}
  void main() {
    vec3 n = normalize(vN), v = normalize(vW - cameraPosition);
    #ifdef DOUBLE_SIDED
      if (!gl_FrontFacing) n = -n;
    #endif
    vec4 d1 = D(vM * 0.42), d2 = D(vM * 0.093 + 0.17), d3 = D(vM * 0.021 + 0.51);
    vec3 a = vec3(0.2), e = vec3(0.0);
    float h = 0.0, hk = 1.0, g = 0.15, snowy = 1.0;
    vec2 slope = vec2(0.0);
    { ${body} }
    vec3 l = baked();
    // snow settles on anything level that sees the sky
    float flat_ = smoothstep(0.72, 0.93, n.y) * smoothstep(0.1, 0.45, l.x) * snowy;
    vec4 s1 = D(vW.xz * 0.043), s2 = D(vW.xz * 0.37);
    float cover = smoothstep(0.38, 0.5, (s1.a * 0.75 + s2.b * 0.3) * flat_);
    a = mix(a, vec3(0.7, 0.75, 0.78) * (0.8 + s2.r * 0.3), cover);
    h = mix(h, 0.05 + s2.b * 0.04, cover);
    g = mix(g, 0.05, cover);
    e *= 1.0 - cover;
    vec3 nb = slope == vec2(0.0) ? bump(n, h, hk) : normalize(n - vec3(slope.x, 0.0, slope.y));
    vec3 c = lightUp(a, l, n, nb) + e;
    // sheen: the sky, dimmed by how much of it the baked light says is visible
    vec3 r = reflect(v, normalize(mix(n, nb, 0.6)));
    float f = 0.04 + 0.96 * pow(1.0 - clamp(-dot(v, nb), 0.0, 1.0), 5.0);
    float open = clamp(l.x * 0.9, 0.0, 1.0);
    c += f * g * (skyColor(vec3(r.x, abs(r.y), r.z)) * open * 1.6 + WARM * l.y * 0.22 + RED * l.z * uRed * 0.4);
    gl_FragColor = vec4(develop(addFog(c, vW)), 1.0);
  }
`;

/** Rooms behind the windows, traced per pixel so they have real depth. */
const WINDOW = (power: string) => /* glsl */ `
  ${HEAD}
  void main() {
    vec3 n = normalize(vN), v = normalize(vW - cameraPosition);
    bool alongZ = abs(n.x) > 0.5;
    float along = alongZ ? vW.z : vW.x;
    const float W = 6.4, H = 3.55, DEEP = 6.0;
    float room = floor(along / W), level = floor(vW.y / 4.0);
    float k = h21(vec2(room, level * 7.0 + (alongZ ? 0.0 : 31.0) + sign(n.x + n.z) * 3.0)), k2 = fract(k * 57.31);
    vec3 p = vec3(mod(along, W), vW.y - level * 4.0, 0.0);
    vec3 d = vec3(alongZ ? v.z : v.x, v.y, max(-dot(v, n), 1e-3));
    vec3 t3 = vec3(((d.x > 0.0 ? W : 0.0) - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), ((d.y > 0.0 ? H : 0.0) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y), DEEP / d.z);
    float t = min(t3.x, min(t3.y, t3.z));
    vec3 q = p + d * t;
    vec3 tint = mix(vec3(1.0, 0.36, 0.085), vec3(1.0, 0.52, 0.2), k2);
    // two lamp rows under the ceiling light each room
    vec3 lampAt = vec3(W * 0.5, H - 0.2, 2.2);
    float fall = 1.0 / (0.55 + 0.34 * dot(q - lampAt, q - lampAt));
    float c = 0.0;
    if (t == t3.y && d.y > 0.0) {
      float strip = smoothstep(0.16, 0.1, abs(q.z - 1.4)) + smoothstep(0.16, 0.1, abs(q.z - 3.6));
      c = 0.35 * fall + strip * step(abs(fract(q.x / 1.6) - 0.5), 0.4) * 3.6;
    } else if (t == t3.y) c = 0.12 * fall;
    else {
      float a = t == t3.z ? q.x : q.z;
      float shelf = step(0.12, fract(q.y * 1.7)) * (0.45 + 0.55 * h21(vec2(floor(a * 4.0), floor(q.y * 1.7) + k * 50.0)));
      c = fall * mix(0.75, shelf * 0.6, step(q.y, 2.1) * step(0.4, k2));
    }
    // desks and cabinets near the glass
    vec3 m = p + d * (1.1 / d.z);
    float col = floor(m.x / 0.8), hgt = 1.2 + 1.0 * step(0.72, h21(vec2(col, k * 91.0))) * h21(vec2(col, 3.0)) + 0.35 * step(0.6, h21(vec2(col, k * 33.0)));
    if (1.1 / d.z < t && m.y < hgt && m.x > 0.0 && m.x < W) c = 0.045 + 0.05 * step(hgt - 0.05, m.y);
    // some blinds are down
    if (k > 0.8) c = mix(c, 0.34 + 0.12 * step(0.5, fract(vW.y * 11.0)), 0.8);
    c *= 0.55 + 0.75 * fract(k * 13.7);
    vec4 dirt = D(vM * vec2(0.3, 0.12));
    vec3 col3 = tint * c * ${power} * (0.62 + 0.5 * dirt.a);
    vec3 r = reflect(v, normalize(n + (dirt.rgb - 0.5) * 0.02));
    float f = 0.05 + 0.95 * pow(1.0 - clamp(-dot(v, n), 0.0, 1.0), 5.0);
    col3 = col3 * (1.0 - f) + skyColor(vec3(r.x, abs(r.y), r.z)) * f * clamp(baked().x * 1.2 + 0.25, 0.0, 1.0);
    gl_FragColor = vec4(develop(addFog(col3, vW)), 1.0);
  }
`;

const EMIT = (color: string) => /* glsl */ `
  ${HEAD}
  void main() { gl_FragColor = vec4(develop(addFog(${color}, vW)), 1.0); }
`;

const SCREEN = /* glsl */ `
  ${HEAD}
  void main() {
    vec2 p = fract((vW.zy - vec2(0.0, 9.2)) / vec2(0.8, 0.58));
    p = vec2(vM.x, (vW.y - 9.2) / 0.58);
    float id = floor(vW.z / 1.44 + 0.5), x = fract(vW.z / 0.8 + 0.5);
    float k = h21(vec2(id, 5.0));
    vec3 tint = k > 0.45 ? vec3(0.18, 1.0, 0.5) : vec3(1.0, 0.55, 0.15);
    float c = 0.03;
    if (fract(k * 5.0) > 0.5) {
      // waterfall of the last minutes
      float line = floor(p.y * 60.0 - uTime * 2.0);
      c += pow(D(vec2(x * 0.5 + k, line * 0.013)).r, 3.0) * 0.9 + smoothstep(0.02, 0.0, abs(x - 0.42 - sin(line * 0.11) * 0.02)) * 0.8;
    } else {
      float w = 0.0;
      for (int i = 1; i < 5; i++) w += sin(x * float(i * i) * 9.0 + uTime * float(i) * 1.7 + k * 40.0) / float(i);
      c += smoothstep(0.022, 0.0, abs(p.y - 0.5 - w * 0.12)) * 1.1;
      vec2 g = abs(fract(vec2(x * 8.0, p.y * 6.0)) - 0.5);
      c += smoothstep(0.47, 0.5, max(g.x, g.y)) * 0.08;
    }
    c *= 0.8 + 0.2 * sin(p.y * 380.0);
    c *= 0.93 + 0.07 * sin(uTime * 41.0);
    gl_FragColor = vec4(develop(addFog(tint * c * 0.75, vW)), 1.0);
  }
`;

const GLASS = /* glsl */ `
  ${HEAD}
  void main() {
    vec3 n = normalize(vN), v = normalize(vW - cameraPosition);
    if (dot(n, v) > 0.0) n = -n;
    vec3 r = reflect(v, n);
    float f = 0.04 + 0.96 * pow(1.0 - clamp(-dot(v, n), 0.0, 1.0), 5.0);
    float frost = smoothstep(0.45, 0.8, D(vM * vec2(0.6, 0.35)).a + smoothstep(9.5, 9.0, vW.y) * 0.4) * 0.35;
    // from inside the pane mirrors the lit room, from outside the sky
    vec3 c = cameraPosition.x > vW.x ? skyColor(vec3(r.x, abs(r.y), r.z)) : WARM * 0.05;
    float a = clamp(f + frost * 0.5 + 0.03, 0.0, 0.9);
    c = mix(vec3(0.05, 0.065, 0.07), c, f / a);
    gl_FragColor = vec4(develop(addFog(c, vW)), a);
  }
`;

const SPECIAL: Record<string, string> = {
  winlit: WINDOW('2.3'), windark: WINDOW('0.03'), screen: SCREEN, glass: GLASS,
  lamp: EMIT('vec3(1.0, 0.72, 0.42) * 3.4'), amber: EMIT('vec3(1.0, 0.5, 0.2) * 5.0'), beacon: EMIT('RED * (0.25 + uRed * 4.5)'),
};

export interface LightSource {
  /** Light map (second UV set). Without one, `painted` or `flat` is used. */
  map?: THREE.Texture;
  painted?: boolean;
  /** Even light for moving parts: sky, warm, red. */
  flat?: THREE.Vector3;
}

export function stationMaterial(name: string, light: LightSource): THREE.ShaderMaterial {
  const defines: Record<string, string> = light.map ? { MAPPED: '' } : light.painted ? { PAINTED: '' } : {};
  if (name === 'glass') defines.DOUBLE_SIDED = '';
  return new THREE.ShaderMaterial({
    name, defines,
    uniforms: { ...shared, uLight: { value: light.map ?? null }, uFlat: { value: light.flat ?? new THREE.Vector3(0.6, 0, 0) } },
    vertexShader: VERT,
    fragmentShader: SPECIAL[name] ?? LIT(BODY[name] ?? ''),
    vertexColors: !!light.painted,
    transparent: name === 'glass',
    depthWrite: name !== 'glass',
    side: name === 'glass' ? THREE.DoubleSide : THREE.FrontSide,
  });
}
