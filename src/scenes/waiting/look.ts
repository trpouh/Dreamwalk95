import * as THREE from 'three';
import { clamp, lerp, rng, smoothstep, valueNoise } from '../../core/noise';
import { SKY_VERTEX, skyTriangle } from '../shared/real';
import { NOISE, SUNLIT } from '../shared/sunmap';
import { HOUSE, ROOF, DOME } from './layout';
import { CELL, CELLS, MID, grid, PATHMAP, pathMap } from './land';
import { DOORSTEP, FOOT, AT_DOOR, SUNSET } from './hours';

/**
 * Gouache on board, as on the covers of old science-fiction paperbacks: every
 * surface has a colour for the light and one for the shade, and the border
 * between them is a dry brush. One value, the hour, moves the sun, mixes the
 * colours and lights the windows.
 */

const c3 = (r: number, g: number, b: number) => new THREE.Vector3(r, g, b);
export const U = {
  uTime: { value: 0 }, uHour: { value: 0 },
  uSun: { value: c3(0, 1, 0) }, uWarm: { value: c3(1, 1, 1) }, uCool: { value: c3(1, 1, 1) },
  uTop: { value: c3(0, 0, 0) }, uLow: { value: c3(0, 0, 0) }, uGlow: { value: c3(0, 0, 0) }, uNight: { value: 0 },
  /** The shadow of the country behind you climbs the hill after you. */
  uDusk: { value: -20 },
  /** Through the telescope the brush has to be as fine as from close by. */
  uNear: { value: 1 },
  uFeet: { value: [new THREE.Vector4(0, -99, 0, 1), new THREE.Vector4(0, -99, 0, 1), new THREE.Vector4(0, -99, 0, 1)] },
  uAxis: { value: c3(HOUSE.x, ROOF.y + DOME.wall, HOUSE.z) },
  tPath: { value: null as THREE.Texture | null }, tSun: { value: null as THREE.Texture | null }, uSunMat: { value: new THREE.Matrix4() }, uSunBias: { value: 0.2 },
};

/** Hour, sky above, sky low down, glow where the sun goes, light, shade. */
const DAY: readonly (readonly [number, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3])[] = [
  [0, c3(0.350, 0.585, 0.625), c3(0.405, 0.615, 0.650), c3(0.02, 0.02, 0.01), c3(1, 1, 1), c3(1, 1, 1)],
  [0.22, c3(0.330, 0.540, 0.590), c3(0.490, 0.630, 0.620), c3(0.26, 0.14, 0.02), c3(1.06, 0.94, 0.80), c3(0.96, 0.95, 1.0)],
  [0.38, c3(0.245, 0.400, 0.490), c3(0.560, 0.530, 0.490), c3(0.40, 0.14, -0.05), c3(1.10, 0.76, 0.52), c3(0.80, 0.80, 0.94)],
  [0.5, c3(0.155, 0.270, 0.375), c3(0.430, 0.385, 0.430), c3(0.46, 0.13, -0.10), c3(1.05, 0.58, 0.40), c3(0.62, 0.64, 0.82)],
  [0.62, c3(0.080, 0.155, 0.250), c3(0.215, 0.265, 0.370), c3(0.26, 0.07, -0.02), c3(0.56, 0.64, 0.76), c3(0.48, 0.55, 0.74)],
  [0.78, c3(0.038, 0.085, 0.155), c3(0.095, 0.170, 0.250), c3(0.05, 0.02, 0.00), c3(0.58, 0.72, 0.82), c3(0.38, 0.48, 0.66)],
  [1, c3(0.022, 0.052, 0.105), c3(0.085, 0.160, 0.235), c3(0, 0, 0), c3(0.58, 0.74, 0.84), c3(0.34, 0.44, 0.60)],
];
/** Where you stand for an hour: the other way round from hourAt. */
const heightOf = (h: number) => (h < AT_DOOR ? lerp(FOOT, DOORSTEP, h / AT_DOOR) : DOORSTEP + (h - AT_DOOR) * 200);

export function setHour(h: number): void {
  let i = 1; while (i < DAY.length - 1 && DAY[i][0] < h) i++;
  const a = DAY[i - 1], b = DAY[i], t = smoothstep(a[0], b[0], h) * 0.5 + clamp((h - a[0]) / (b[0] - a[0]), 0, 1) * 0.5;
  [U.uTop, U.uLow, U.uGlow, U.uWarm, U.uCool].forEach((u, k) => u.value.lerpVectors(a[k + 1] as THREE.Vector3, b[k + 1] as THREE.Vector3, t));
  const gain = lerp(1.09, 1, smoothstep(0.1, 0.5, h)); for (const u of [U.uTop, U.uLow, U.uWarm, U.uCool]) u.value.multiplyScalar(gain);
  U.uHour.value = h; U.uNight.value = smoothstep(SUNSET - 0.06, 0.85, h);
  // the sun goes down at the left; later a moon stands at the right
  const day = clamp(h / 0.55, 0, 1), el = lerp(0.60, 0.035, day), az = lerp(-1.33, -1.44, day);
  if (h < 0.57) U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); else U.uSun.value.set(0.52, 0.62, 0.59).normalize();
  U.uWarm.value.multiplyScalar(smoothstep(0.57, 0.53, h) + smoothstep(0.57, 0.72, h));
  U.uDusk.value = h < 0.44 ? heightOf(h) - lerp(22, 9, h / 0.44) : lerp(heightOf(0.44) - 9, 190, smoothstep(0.44, 0.60, h));
  if (h > 0.57) U.uDusk.value = -99;
}

/** Shadows that move: the same picture from the sun's side, drawn again when the sun has gone a little further. */
const SIZE = 4096, R = 300, CENTRE = c3(10, 30, -225);
export class Shadows {
  private cam = new THREE.OrthographicCamera(-R, R, R, -R, 1, R * 4);
  private target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthTexture: new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
  private last = c3(0, 0, 0);
  private rest = 0;
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private casters: Set<THREE.Object3D>) { U.tSun.value = this.target.depthTexture; U.uSunBias.value = (R * 2) / SIZE * 1.5; }
  update(dt: number, force = false): void {
    this.rest -= dt;
    if (!force && (this.rest > 0 || this.last.angleTo(U.uSun.value) < 0.006)) return;
    this.rest = 0.12; this.last.copy(U.uSun.value);
    const { cam, renderer, scene } = this, hidden: THREE.Object3D[] = [];
    cam.position.copy(CENTRE).addScaledVector(U.uSun.value, R * 2); cam.lookAt(CENTRE); cam.updateMatrixWorld();
    for (const o of scene.children) if (o.visible && !this.casters.has(o)) { o.visible = false; hidden.push(o); }
    const before = renderer.getRenderTarget(); scene.overrideMaterial = this.plain;
    renderer.setRenderTarget(this.target); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(before);
    scene.overrideMaterial = null; for (const o of hidden) o.visible = true;
    U.uSunMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  }
}

/** What both the sky and everything that fades into it need. */
const AIR = /* glsl */ `
  uniform vec3 uTop, uLow, uGlow, uCool, uWarm, uSun;
  uniform float uHour, uNight, uTime;
  ${NOISE}
  /** Dry strokes: long along x, thin along y, at a size that suits the distance. */
  float strokes(vec2 p, float d) {
    float l = log2(max(d, 1.0) * 0.11), i = floor(l), s = exp2(-i), a = noise(p * s * vec2(0.9, 5.0) + i * 7.3), b = noise(p * s * 0.5 * vec2(0.9, 5.0) + (i + 1.0) * 7.3);
    return mix(a, b, l - i);
  }
  vec3 air(vec3 d) {
    float e = d.y / max(length(d.xz), 1e-4), west = max(0.0, dot(normalize(d.xz + 1e-5), normalize(vec2(-0.93, 0.30))));
    vec3 c = mix(uLow, uTop, smoothstep(-0.02, 0.62, e));
    return c + uGlow * exp(-max(e, 0.0) * 4.2) * (0.16 + 0.84 * west * west * west) * smoothstep(-0.5, 0.05, e);
  }
  /** Mist in the valleys round the hill. */
  vec3 mist(vec3 d) { vec3 a = air(vec3(d.x, 0.02, d.z)); return mix(a, mix(vec3(0.52, 0.645, 0.64) * uCool, a, 0.35 + 0.45 * smoothstep(0.2, 0.5, uHour)), 0.8); }
`;

const SKY = /* glsl */ `
  varying vec3 vD;
  ${AIR}
  uniform sampler2D tRidge;
  float ridge(float a, float n) { return texture2D(tRidge, vec2(a / 6.2831853 + 0.5, (n + 0.5) / 7.0)).r; }
  void main() {
    vec3 d = normalize(vD); float h = length(d.xz), e = d.y / max(h, 1e-4), a = atan(d.x, -d.z);
    vec3 c = air(d);
    // wide soft patches and a broad brush, hardly there
    vec2 q = vec2(a * 9.0, d.y * 9.0);
    c *= 1.0 + (fbm(q * 0.7) - 0.5) * 0.05 + (noise(q * vec2(2.0, 22.0)) - 0.5) * 0.022;
    // stars: dots of white paint
    vec3 fw = fwidth(d); float dw = max(fw.x, max(fw.y, fw.z)) * 1.3;
    if (uNight > 0.01 && e > 0.0) {
      vec3 ad = abs(d); vec2 f = ad.y > max(ad.x, ad.z) ? d.xz / ad.y : ad.x > ad.z ? vec2(d.z / ad.x, d.y / ad.x) + 5.0 : vec2(d.x / ad.z, d.y / ad.z) + 11.0;
      float band = fbm(d.xz / (d.y + 0.35) * 2.2 + 5.0), milk = exp(-pow(dot(d, vec3(0.62, 0.45, 0.64)) * 3.2, 2.0));
      c += vec3(0.10, 0.14, 0.16) * milk * smoothstep(0.30, 0.75, band) * uNight;
      for (int k = 0; k < 3; k++) {
        float s = k == 0 ? 34.0 : k == 1 ? 80.0 : 150.0; vec2 g = f * s, i = floor(g), o = vec2(hash(i + 31.0), hash(i + 77.0)) * 0.7 + 0.15; float r = hash(i + float(k) * 101.0), m = k == 0 ? 0.16 : 0.10 + milk * 0.16;
        if (r < m) { float w = s * dw, R = (0.030 + 0.05 * r / m) * (k == 0 ? 1.0 : 1.5); float v = smoothstep(R + w, R - w * 0.2, length(g - i - o)) * (k == 0 ? 1.0 : k == 1 ? 0.65 : 0.4) * (0.86 + 0.14 * sin(uTime * 1.7 + r * 900.0)); c = mix(c, mix(vec3(0.98, 0.92, 0.78), vec3(0.74, 0.90, 0.98), hash(i + 5.0)), v * smoothstep(0.2 + r * 2.0, 0.55 + r * 2.0, uNight) * smoothstep(0.02, 0.16, e)); }
      }
    }
    // ridge behind ridge, each a little darker and bluer
    vec3 far = air(vec3(d.x, 0.10 * h, d.z));
    float up = cameraPosition.y;
    if (e < 0.30) for (int k = 0; k < 7; k++) {
      float n = float(k), D = 9000.0 * pow(0.66, n), f = 2.6 + n * 0.5, r = ridge(a, n);
      float y = mix(0.190, 0.034, pow(n / 6.0, 1.1)) * (1.0 + (r - 0.60) * (0.26 + 0.20 * n)) + (2.5 - up) / D, m = smoothstep(-0.0008, 0.0012, y - e);
      if (m > 0.0) {
        float t = n / 6.0, under = (y - e) * (9.0 - n * 0.5);
        vec3 col = mix(far * vec3(0.95, 0.97, 1.0), vec3(0.255, 0.415, 0.515) * uCool, 0.08 + 0.84 * t);
        // light from the left on the spurs, and the brush that drew them
        float w = y - e, side = ridge(a + 0.006, n) - ridge(a - 0.006, n), b = mix(noise(vec2(a * 70.0 - w * 190.0, w * 60.0 + n * 9.0)), noise(vec2(a * 70.0 + w * 190.0, w * 60.0 + n * 9.0)), smoothstep(-0.05, 0.05, side)) * 0.55 + fbm(vec2(a * 34.0, w * 90.0 + n * 5.0)) * 0.45;
        float lit = smoothstep(-0.12, 0.16, side * 2.2 / f * 2.6 + (b - 0.5) * 0.55);
        col += (vec3(0.060, 0.072, 0.052) * uWarm * lit - vec3(0.030, 0.030, 0.020) * (1.0 - lit)) * (0.20 + 0.9 * t) * (1.0 - 0.75 * uNight);
        col = mix(col, mix(far, mist(d), 0.6), smoothstep(0.02, 0.42, under + (b - 0.5) * 0.08) * (0.90 - 0.18 * t));
        c = mix(c, col, m);
      }
    }
    vec3 low = mist(d) * (1.0 + (fbm(vec2(a * 14.0, e * 20.0)) - 0.5) * 0.10);
    low += vec3(0.11, 0.10, 0.08) * uCool * smoothstep(0.52, 0.72, fbm(vec2(a * 7.0 + e * 14.0, e * 26.0 - a * 3.0))) * smoothstep(-0.16, -0.05, e);
    c = mix(c, low, smoothstep(0.015, -0.07, e + up * 0.0006 + (fbm(vec2(a * 9.0, 3.0)) - 0.5) * 0.10));
    gl_FragColor = vec4(c, 1.0);
  }`;

const HEAD = /* glsl */ `
  attribute vec4 aFace;
  attribute vec4 aCol;
  varying vec3 vW, vN, vL, vC;
  varying vec2 vUv;
  varying float vAO;
  flat varying vec2 vKind;
`;
const VERT = /* glsl */ `
  ${HEAD}
  void main() {
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = m * instanceMatrix;
    #endif
    vec4 w = m * vec4(position, 1.0);
    vW = w.xyz; vN = normalize(mat3(m) * normal); vL = normal; vUv = uv; vC = aCol.rgb; vAO = aCol.a; vKind = aFace.zw;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/** Light on things, and the colours of the meadow: shared by the hill, the grass and the rest. */
const PAINT = /* glsl */ `
  ${AIR}
  ${SUNLIT}
  uniform float uDusk, uNear;
  uniform vec4 uFeet[3];
  uniform sampler2D tPath;
  float pathAt(vec2 p) { return texture2D(tPath, (p - vec2(${PATHMAP.x0.toFixed(1)}, ${PATHMAP.z0.toFixed(1)})) / vec2(${PATHMAP.w.toFixed(1)}, ${PATHMAP.d.toFixed(1)})).r; }
  /** 1 in the light: the sun's map, the long shadow from behind you, and the three who walk. */
  float lightAt(vec3 w, vec3 n, float dry) {
    float l = sunlit(w, n);
    // at first the near ground lies in the shade of a hill we never see
    float edge = -29.0 - 27.0 * smoothstep(7.0, 22.0, w.x) - 3.0 * sin(w.x * 0.19 + 0.6) - 6.0 * smoothstep(-4.0, -30.0, w.x);
    l *= mix(smoothstep(-2.0, 2.0, edge - w.z + (dry - 0.5) * 5.0), 1.0, smoothstep(0.57, 0.66, uHour));
    l *= smoothstep(-4.0, 4.0, w.y - uDusk + (dry - 0.5) * 7.0);
    for (int i = 0; i < 3; i++) {
      vec3 f = uFeet[i].xyz - w; if (dot(f.xz, f.xz) > 900.0) continue;
      float t = dot(f.xz, uSun.xz) / max(dot(uSun.xz, uSun.xz), 1e-4), y = w.y + uSun.y * t - uFeet[i].y, hi = uFeet[i].w, a = length(f.xz - uSun.xz * t), r = mix(mix(0.15, 0.28, smoothstep(0.40, 0.52, y / hi)), 0.12, smoothstep(0.76, 0.86, y / hi));
      if (t > 0.05) l *= 1.0 - smoothstep(r + 0.06, r - 0.04, a) * step(y, hi) * step(-0.1, y);
    }
    return l;
  }
  /** Meadow: light and shade, by place. */
  void meadow(vec3 w, float d, out vec3 L, out vec3 S) {
    vec2 p = vec2(w.x * 0.75, w.z * 0.9 + w.y * 2.3 * smoothstep(-16.0, -60.0, w.z));
    float big = fbm(w.xz * 0.021 + 3.0), mid = fbm(w.xz * vec2(0.055, 0.10) + 11.0), st = strokes(p, d), s2 = strokes(p * vec2(1.3, 0.8) + 40.0, d * 0.45);
    float low = smoothstep(18.0, -4.0, w.y);
    L = mix(vec3(0.435, 0.505, 0.315), vec3(0.560, 0.565, 0.330), smoothstep(0.35, 0.68, big));
    L = mix(L, vec3(0.655, 0.555, 0.310), low * smoothstep(0.25, 0.75, mid + (st - 0.5) * 0.25) * 0.75);
    L = mix(L, vec3(0.675, 0.460, 0.255), low * smoothstep(0.52, 0.82, mid + (st - 0.5) * 0.35) * 0.45);
    L = mix(L, vec3(0.270, 0.385, 0.320), smoothstep(12.0, 85.0, w.x + (st - 0.5) * 22.0 + (w.z + 250.0) * -0.10) * 0.92 * smoothstep(-40.0, -130.0, w.z) + smoothstep(40.0, 60.0, w.y) * 0.25);
    L *= 0.80 + 0.24 * smoothstep(0.25, 0.75, st); float s3 = strokes(p * vec2(1.7, 1.3) + 90.0, d * 0.16);
    L = mix(L, vec3(0.270, 0.320, 0.190), smoothstep(0.60, 0.72, s2 + (mid - 0.5) * 0.35) * 0.75);
    L = mix(L, vec3(0.745, 0.690, 0.430), smoothstep(0.70, 0.84, st + (big - 0.5) * 0.2) * 0.45);
    S = mix(vec3(0.225, 0.265, 0.215), vec3(0.215, 0.300, 0.315), smoothstep(30.0, 190.0, -w.z));
    L = mix(L, L * vec3(0.66, 0.72, 0.62), smoothstep(0.60, 0.74, s3) * 0.6); L = mix(L, vec3(0.740, 0.700, 0.450), smoothstep(0.38, 0.24, s3) * 0.28); S *= 0.80 + 0.42 * smoothstep(0.25, 0.80, st); S *= 0.88 + 0.24 * s3; S = mix(S, vec3(0.325, 0.385, 0.285), smoothstep(0.66, 0.82, s2) * 0.45);
    // under your feet it is nearly black, with dry stalks in it
    float near = smoothstep(-26.0, -6.0, w.z + (mid - 0.5) * 8.0) * (1.0 - smoothstep(0.5, 0.7, uHour));
    vec3 dark = mix(vec3(0.105, 0.082, 0.080), vec3(0.185, 0.165, 0.125), smoothstep(0.35, 0.8, st)); dark = mix(dark, vec3(0.28, 0.25, 0.17), smoothstep(0.72, 0.86, s2) * 0.4); dark = mix(dark, vec3(0.42, 0.37, 0.25), smoothstep(0.84, 0.92, noise(w.xz * 17.0)) * smoothstep(0.4, 0.6, noise(w.xz * 1.3 + 8.0)) * 0.6 / (1.0 + d * 0.05));
    S = mix(S, dark, near * 0.92);
  }
  vec3 depthOf(vec3 c, vec3 w) {
    vec3 v = w - cameraPosition; float d = length(v), out_ = length(pow(abs(w.xz - vec2(0.0, -213.0)) / vec2(236.0, w.z > -213.0 ? 290.0 : 240.0), vec2(2.0))); out_ = sqrt(out_);
    c = mix(c, air(vec3(v.x, 0.12 * length(v.xz), v.z)) * vec3(0.95, 1.0, 1.02), 1.0 - exp(-d / 2600.0));
    // the foot of the hill stands in mist, and the hill ends before its mesh does
    float wisps = fbm(vec2(w.x * 0.030 + uTime * 0.02, w.z * 0.022 + w.y * 0.06)), m = smoothstep(-6.0, -26.0, w.y + (wisps - 0.5) * 22.0) * 0.9;
    return mix(c, mist(v), max(m, smoothstep(0.80, 0.985, out_ + (wisps - 0.5) * 0.16)));
  }
  vec3 inks(vec3 L, vec3 S, float l) { return mix(S * uCool, L * uWarm, l); }
`;

const FRAG = /* glsl */ `
  varying vec3 vW, vN, vL, vC;
  varying vec2 vUv;
  varying float vAO;
  flat varying vec2 vKind;
  uniform vec3 uAxis;
  ${PAINT}
  float line(float x, float w) { float f = abs(fract(x) - 0.5) * 2.0, a = fwidth(x) * 2.0; return smoothstep(1.0 - w - a, 1.0 - w + a * 0.2, f) * clamp(w * 2.4 / max(a, 1e-4), 0.0, 1.0); }
  void main() {
    int k = int(vKind.x + 0.5);
    vec3 v = vW - cameraPosition, n = normalize(vN); if (!gl_FrontFacing) n = -n;
    float d = length(v) * uNear, ao = clamp(vAO, 0.0, 1.0), nl = dot(n, uSun), emit = 0.0; vec3 L, S, glow = vec3(0.0);
    vec2 p = abs(n.y) > 0.75 ? vW.xz : vec2(atan(vW.x - uAxis.x, vW.z - uAxis.z) * 60.0, vW.y);
    float dry = strokes(p * 1.2, d), big = fbm(p * 0.10), l;
    if (k == 0 || k == 1) {
      float high = smoothstep(48.0, 120.0, vW.y), thin = clamp(d / 130.0, 0.16, 1.0);
      L = mix(vec3(0.800, 0.795, 0.690), vec3(0.690, 0.760, 0.690), big); S = mix(vec3(0.215, 0.430, 0.460), vec3(0.325, 0.610, 0.605), high * 0.55 + big * 0.55);
      if (k == 0) {
        // long thin lines, broken here and there
        float y = vUv.y, gap = noise(vec2(vUv.x * 0.11, floor(y / 0.66) * 3.1)), ln = line(y / 0.66, 0.16 * max(thin, 0.3)) * smoothstep(0.25, 0.5, gap), up = line(vUv.x / 7.0 + floor(y / 2.6) * 0.37, 0.018 * max(thin, 0.3));
        L *= 1.0 - 0.34 * ln - 0.22 * up; S *= 1.0 - 0.30 * ln - 0.2 * up;
        L = mix(L, vec3(0.90, 0.87, 0.76), line(y / 0.66 + 0.25, 0.10) * 0.5 * gap); S = mix(S, vec3(0.44, 0.69, 0.69), line(y / 0.66 + 0.25, 0.12) * 0.35 * smoothstep(0.4, 0.8, gap));
      } else {
        // plates of a dome, their seams drawn with a pen that runs dry
        vec3 q = normalize(vL); float la = asin(clamp(q.y, -1.0, 1.0)) * 9.0, lo = atan(q.x, q.z) * (q.y > 0.78 ? 3.2 : 6.4), dash = noise(vec2(lo * 2.3, la * 3.0));
        float ln = max(line(la, 0.045 * thin), line(lo + floor(la) * 0.5, 0.030 * thin / max(0.3, cos(la / 9.0)))) * (vC.r < 0.5 ? 0.6 : smoothstep(0.35, 0.55, dash)), plate = hash(floor(vec2(lo + floor(la) * 0.5, la)) + 40.0);
        L *= 0.96 + 0.07 * plate; S *= 0.93 + 0.12 * plate; L *= 1.0 - 0.38 * ln; S *= 1.0 - 0.34 * ln; L = mix(L, vec3(0.90, 0.84, 0.70), smoothstep(0.3, 0.9, q.y) * 0.5);
      }
      L *= vC; S *= mix(vec3(1.0), vC, 0.8);
      // rust and weather run down from the edges
      float run = smoothstep(0.66, 0.9, noise(vec2(p.x * 1.1, p.y * 0.07))) * 0.05; L *= 1.0 - run; S *= 1.0 - run;
      l = smoothstep(-0.16, 0.80, nl + (dry - 0.5) * 0.22 + (big - 0.5) * 0.1) * lightAt(vW, n, 0.5);
    } else if (k == 2) {
      // windows: dark by day, somebody's lamps at night
      vec2 g = vec2(vUv.x / 1.7, vUv.y / 1.5), i = floor(g), f = fract(g); float r = hash(i + vKind.y * 31.0), frame = max(line(g.x, 0.10), line(g.y, 0.10));
      L = S = mix(vec3(0.120, 0.150, 0.165), vec3(0.215, 0.240, 0.225), smoothstep(0.4, 0.9, noise(g * vec2(0.7, 2.0)))); L = S = mix(L, vec3(0.34, 0.30, 0.24), step(0.86, r) * 0.6);
      float on = step(r, 0.50 * smoothstep(0.30, 0.72, uHour) + 0.02) * step(0.02, uHour);
      glow = mix(vec3(0.98, 0.72, 0.36), vec3(0.95, 0.86, 0.60), hash(i + 9.0)) * (0.72 + 0.28 * noise(g * 3.0)) * (1.0 - frame * 0.8); emit = on * 0.92 * smoothstep(0.25, 0.5, uHour); l = 0.3;
    } else if (k == 3) {
      float fine = noise(vUv * 14.0 + vW.y * 20.0);
      L = vC * 1.42 + vec3(0.030, 0.022, 0.0); S = vC * vec3(0.66, 0.70, 0.76) + vec3(0.006, 0.012, 0.016);
      float e = d * 0.02; vec2 b = vec2(dot(vW, vec3(5.0, 0.0, 5.0)), vW.y * 11.0);
      float h = noise(b / (1.0 + e * 4.0)); S *= 0.86 + 0.30 * h; L *= 0.90 + 0.20 * h;
      l = smoothstep(0.02, 0.42, nl + (h - 0.5) * 0.35) * lightAt(vW, n, 0.5);
      // the sky finds the upper edges even in the shade
      S += vec3(0.060, 0.085, 0.085) * smoothstep(0.35, 0.9, n.y + (h - 0.5) * 0.4);
      // in the near shade he is nearly black, with the light of the sky on his left
      float near = smoothstep(-34.0, -22.0, vW.z) * (1.0 - smoothstep(0.5, 0.7, uHour)); S *= mix(vec3(1.0), vec3(0.62, 0.52, 0.46), near); S += vec3(0.150, 0.135, 0.100) * near * smoothstep(0.35, 0.95, -n.x * 0.8 + n.y * 0.5 + (h - 0.5) * 0.9);
    } else if (k == 4) {
      vec3 f = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(f, v) > 0.0) f = -f; n = normalize(mix(n, f, 0.55)); nl = dot(n, uSun);
      vec2 b = vec2(dot(vW.xz, vec2(0.8, 0.6)) + vW.y * 0.5, vW.y * 1.1 - vW.x * 0.35); float h = strokes(b * 3.4, d * 0.34), crack = strokes(b.yx * 3.4 + 9.0, d * 0.34);
      L = mix(vec3(0.520, 0.600, 0.570), vec3(0.690, 0.680, 0.570), big) * (0.74 + 0.46 * h); S = mix(vec3(0.185, 0.265, 0.305), vec3(0.290, 0.400, 0.420), smoothstep(0.3, 0.8, h)) * (0.9 + 0.3 * max(n.y, 0.0));
      float ink = smoothstep(0.68, 0.80, crack) * 0.6; L *= (1.0 - ink) * vC; S *= (1.0 - ink * 0.7) * vC;
      L = mix(L, vec3(0.42, 0.47, 0.29), smoothstep(0.62, 0.9, n.y) * smoothstep(0.5, 0.65, big) * 0.6);
      l = smoothstep(0.05, 0.40, nl + (h - 0.5) * 0.55) * lightAt(vW, n, 0.5);
    } else if (k == 5) {
      float across = vUv.y * 2.0 - 1.0, px = max(fwidth(vUv.x), 0.004), teeth = abs(fract(vUv.x * 7.0 + abs(across) * 1.4) - 0.5) * 2.0;
      if (abs(across) > mix(0.35 + 0.75 * teeth, 0.95, clamp(px * 5.0 - 0.4, 0.0, 1.0))) discard;
      float h = noise(vW.xz * 9.0 + vW.y * 5.0); S = mix(vec3(0.060, 0.090, 0.100), vec3(0.105, 0.155, 0.150), h) * (0.6 + 0.6 * vC.r); L = mix(vec3(0.120, 0.170, 0.130), vec3(0.300, 0.330, 0.190), h * vC.r);
      l = smoothstep(0.1, 0.7, nl + (h - 0.5) * 0.5) * lightAt(vW, n, 0.5); S = mix(S, vec3(0.055, 0.060, 0.062), smoothstep(-60.0, -20.0, vW.z) * (1.0 - uNight));
    } else if (k == 6) {
      float f = pow(1.0 - abs(dot(normalize(v), n)), 2.0); L = vec3(0.80, 0.90, 0.84); S = mix(vec3(0.34, 0.60, 0.62), vec3(0.85, 0.92, 0.84), f + 0.25 * smoothstep(0.55, 0.6, noise(vUv * 5.0))); l = 0.35; glow = vec3(0.95, 0.90, 0.72); emit = 0.25;
    } else if (k == 7) { L = vec3(0.80, 0.74, 0.60); S = L * 0.7; l = 0.4; glow = vec3(1.0, 0.84, 0.52); emit = smoothstep(0.30, 0.55, uHour); }
    else {
      vec2 g = vec2(vUv.x / 3.0, vUv.y / 2.4); float seam = max(line(g.x + floor(g.y) * 0.5, 0.03), line(g.y, 0.035)), h = strokes(vW.xz * 1.6, d * 0.6);
      L = mix(vec3(0.700, 0.690, 0.590), vec3(0.800, 0.765, 0.640), h); S = mix(vec3(0.255, 0.420, 0.445), vec3(0.345, 0.520, 0.530), h); L *= vC * (1.0 - 0.3 * seam); S *= vC * (1.0 - 0.3 * seam); L *= 0.94 + 0.1 * big;
      l = smoothstep(0.0, 0.45, nl + (h - 0.5) * 0.3) * lightAt(vW, n, 0.5);
    }
    S *= mix(0.42, 1.0, ao); L *= mix(0.72, 1.0, ao);
    // the rocks at the right belong to the shade side of the picture
    if (k == 4) L *= mix(vec3(1.0), vec3(0.56, 0.64, 0.68), smoothstep(45.0, 80.0, vW.x) * smoothstep(-280.0, -330.0, vW.z));
    vec3 c = inks(L, S, l);
    // lamps in the walls of the great room, and the round of light they throw
    vec3 in_ = vW - vec3(uAxis.x, ${ROOF.y.toFixed(1)}, uAxis.z); float r = length(in_.xz);
    if (r < 29.4 && in_.y > -0.2 && in_.y < 38.0) { float lamps = 0.0; for (int i = 0; i < 3; i++) { float a = i == 0 ? -0.2 : i == 1 ? 1.9 : 4.0; vec3 q = vec3(sin(a) * 27.0, 3.8, cos(a) * 27.0) - in_; lamps += max(0.15, dot(n, normalize(q))) / (1.0 + dot(q, q) * 0.007); } vec3 top = vec3(0.0, 15.0, 0.0) - in_; lamps += 1.5 * smoothstep(0.35, 0.95, top.y / length(top)) * max(0.3, dot(n, normalize(top))) / (1.0 + dot(top, top) * 0.006) * step(in_.y, 15.0); c += (L * 0.6 + S * 0.4) * vec3(0.95, 0.68, 0.40) * lamps * 1.25 * mix(0.5, 1.0, ao) * (0.8 + 0.4 * dry); }
    c = mix(c, glow, emit);
    gl_FragColor = vec4(depthOf(c, vW), 1.0);
  }`;

const HILL_FRAG = /* glsl */ `
  varying vec3 vW, vN;
  ${PAINT}
  /** Flat stones fitted together: distance to the nearest joint, and which stone. */
  vec3 slabs(vec2 p) {
    vec2 i = floor(p), f = fract(p), id = i; float a = 9.0, b = 9.0;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), o = g + 0.5 + (vec2(hash(i + g), hash(i + g + 57.0)) - 0.5) * 0.72 - f; float q = max(abs(o.x) * 0.95, abs(o.y)) * 0.65 + length(o) * 0.35; if (q < a) { b = a; a = q; id = i + g; } else if (q < b) b = q; }
    return vec3(b - a, id);
  }
  void main() {
    vec3 v = vW - cameraPosition, n = normalize(vN), L, S; float d = length(v) * uNear;
    meadow(vW, d, L, S);
    float dry = strokes(vec2(vW.x, vW.z + vW.y * 2.0), d * 0.6), p = pathAt(vW.xz) + (noise(vW.xz * 2.2) - 0.5) * 0.55 + (noise(vW.xz * 0.6) - 0.5) * 0.5, px = length(fwidth(vW.xz));
    // steep places show the rock
    float bare = smoothstep(48.0, 66.0, vW.x + vW.z * 0.05 + 18.0) * smoothstep(0.80, 0.66, n.y + (fbm(vW.xz * 0.3) - 0.5) * 0.25); vec2 rb = vec2(vW.x + vW.y * 0.6, vW.y * 1.2 - vW.x * 0.4); float rs = strokes(rb, d * 0.7);
    L = mix(L, mix(vec3(0.43, 0.49, 0.45), vec3(0.63, 0.65, 0.55), rs), bare); S = mix(S, mix(vec3(0.165, 0.235, 0.270), vec3(0.270, 0.365, 0.385), rs), bare);
    float on = smoothstep(0.10 + px, -0.10 - px, p);
    if (on > 0.0) {
      vec3 s = slabs(vec2(vW.x * 0.80 + noise(vW.xz * 1.3) * 0.35, vW.z * 1.45 + noise(vW.xz * 1.1 + 7.0) * 0.45)); float tone = hash(s.yz + 3.0), fine = strokes(vW.xz * vec2(1.0, 1.4), d * 0.35), joint = smoothstep(0.050 + px * 0.25, 0.012, s.x + (fine - 0.5) * 0.05) / (1.0 + px * 1.5);
      float crack = smoothstep(0.03 + px * 0.1, 0.0, abs(noise(vW.xz * vec2(0.9, 1.7) + tone * 9.0) - 0.5)) * step(0.6, tone) / (1.0 + px * 6.0);
      vec3 pl = mix(vec3(0.800, 0.700, 0.545), vec3(0.960, 0.870, 0.740), tone * 0.6 + fine * 0.5), ps = mix(vec3(0.265, 0.345, 0.360), vec3(0.400, 0.490, 0.495), tone * 0.55 + fine * 0.55);
      float ink = max(joint, crack * 0.8); pl = mix(pl, vec3(0.43, 0.35, 0.25), ink * 0.8); ps = mix(ps, vec3(0.105, 0.120, 0.125), ink * 0.9);
      L = mix(L, pl, on); S = mix(S, ps, on);
    } else { float rim = smoothstep(0.9, 0.0, p); L = mix(L, vec3(0.50, 0.42, 0.24), rim * 0.5); S *= 1.0 - 0.25 * rim; }
    float nl = dot(n, uSun), l = smoothstep(-0.04, 0.34, nl + (dry - 0.5) * 0.26) * lightAt(vW, n, dry);
    gl_FragColor = vec4(depthOf(inks(L, S, l), vW), 1.0);
  }`;

const GRASS_VERT = /* glsl */ `
  attribute vec4 aAt;
  uniform vec3 uEye;
  uniform highp sampler2D tLand;
  varying vec3 vW, vRoot; varying float vT, vR;
  ${PAINT}
  float land(vec2 p) { vec2 q = (p - vec2(${MID.x.toFixed(1)}, ${MID.z.toFixed(1)})) / ${CELL.toFixed(3)} + ${((CELLS - 1) / 2).toFixed(1)}, f = fract(q); ivec2 i = ivec2(floor(q)); float a = texelFetch(tLand, i, 0).r, b = texelFetch(tLand, i + ivec2(1, 0), 0).r, c = texelFetch(tLand, i + ivec2(0, 1), 0).r, e = texelFetch(tLand, i + ivec2(1, 1), 0).r; return f.x + f.y <= 1.0 ? a + (b - a) * f.x + (c - a) * f.y : e + (c - e) * (1.0 - f.x) + (b - e) * (1.0 - f.y); }
  void main() {
    const float S = 64.0; vec2 p = aAt.xy * S; p = uEye.xz + mod(p - uEye.xz, S) - S * 0.5;
    float far = length(p - uEye.xz), path = pathAt(p) + (noise(p * 2.2) - 0.5) * 0.5, thick = fbm(p * 0.13 + 5.0), size = smoothstep(0.02, 0.55, path) * smoothstep(S * 0.49, S * 0.12, far) * (0.35 + 1.1 * smoothstep(0.35, 0.7, thick)) * (0.6 + 0.8 * aAt.w);
    if (length(p - uAxis2) < 82.5 || p.y < -400.0) size = 0.0;
    float a = aAt.z * 6.2831853, t = uv.y; vec3 root = vec3(p.x, land(p), p.y);
    vec3 q = vec3(position.x * cos(a) - position.z * sin(a), position.y, position.x * sin(a) + position.z * cos(a)) * size;
    q.xz += vec2(0.16, 0.05) * t * t * size * (sin(uTime * 1.3 + p.x * 0.35 + p.y * 0.2) + 0.5 * sin(uTime * 2.9 + aAt.z * 40.0));
    for (int i = 0; i < 3; i++) { vec2 g = root.xz - uFeet[i].xz; float r = length(g); q.y *= mix(1.0, smoothstep(0.1, 0.55, r), step(abs(root.y - uFeet[i].y), 0.6)); }
    vRoot = root; vT = t; vR = aAt.w; vW = root + q;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;
const GRASS_FRAG = /* glsl */ `
  varying vec3 vW, vRoot; varying float vT, vR;
  ${PAINT}
  void main() {
    vec3 L, S; meadow(vRoot, length(vRoot - cameraPosition) * uNear, L, S);
    float l = lightAt(vRoot + vec3(0.0, 0.25, 0.0), vec3(0.0, 1.0, 0.0), 0.5), pale = step(0.86, vR);
    L = mix(L * mix(0.62, 1.12, vT), vec3(0.80, 0.72, 0.44), pale * vT * 0.7); S = mix(S * mix(0.70, 1.15, vT), vec3(0.40, 0.37, 0.26), pale * vT * 0.85 + 0.08 * vT);
    gl_FragColor = vec4(depthOf(inks(L, S, l), vW), 1.0);
  }`;

export const material = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });

/** Seven ridges all the way round, as heights 0..1 in the rows of a picture. */
function ridges(): THREE.DataTexture {
  const W = 4096, out = new Uint16Array(W * 7);
  for (let k = 0; k < 7; k++) for (let i = 0; i < W; i++) {
    let v = 0, w = 0.5, c = 1;
    for (let o = 0; o < 6; o++) { const n = (16 + k * 3) * 2 ** o, q = 1 - Math.abs(valueNoise((i / W) * n, 0, 100 + k * 9 + o, n) * 2 - 1); v += q * w * c; c = 0.35 + 0.65 * q; w *= 0.47; }
    out[k * W + i] = THREE.DataUtils.toHalfFloat(v);
  }
  const t = new THREE.DataTexture(out, W, 7, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function sky(): THREE.Mesh {
  const m = new THREE.Mesh(skyTriangle(), new THREE.ShaderMaterial({ uniforms: { ...U, tRidge: { value: ridges() } }, vertexShader: SKY_VERTEX, fragmentShader: SKY, depthWrite: false }));
  m.frustumCulled = false; m.renderOrder = 5; return m;
}

export function hillside(): THREE.Mesh {
  U.tPath.value ??= pathMap();
  const g = grid().geometry(); g.translate(MID.x, 0, MID.z);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vW, vN; void main() { vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: HILL_FRAG }));
}

/** Blades round the eye, endless: they step from place to place as you walk. */
export function grass(): { mesh: THREE.Mesh; eye: THREE.Vector3 } {
  const r = rng(5), N = 42000, P: number[] = [], T: number[] = [], eye = c3(0, 0, 0);
  for (let i = 0; i < 5; i++) { const a = r() * 6.28, lean = 0.05 + r() * 0.16, h = 0.16 + r() * 0.22, x = (r() - 0.5) * 0.3, z = (r() - 0.5) * 0.3, w = 0.011, cx = Math.cos(a), sz = Math.sin(a); P.push(x - sz * w, -0.03, z + cx * w, x + sz * w, -0.03, z - cx * w, x + cx * lean, h, z + sz * lean); T.push(0, 0, 1, 0, 0.5, 1); }
  const g = new THREE.InstancedBufferGeometry(); g.instanceCount = N;
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N * 4 }, () => r()), 4));
  const land = new THREE.DataTexture(grid().heights, CELLS, CELLS, THREE.RedFormat, THREE.FloatType); land.needsUpdate = true;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uEye: { value: eye }, tLand: { value: land } }, vertexShader: GRASS_VERT.replace('uAxis2', `vec2(${HOUSE.x.toFixed(1)}, ${HOUSE.z.toFixed(1)})`), fragmentShader: GRASS_FRAG, side: THREE.DoubleSide }));
  m.frustumCulled = false; return { mesh: m, eye };
}

/** A star-shaped spark that always faces you: lenses in the grass, the light on the dome, the stars of the telescope. */
export function spark(color: number, size: number, rays = 1): { mesh: THREE.Mesh; a: { value: number }; fill: { value: number } } {
  const a = { value: 0 }, fill = { value: 0 };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uA: a, uFill: fill, uC: { value: new THREE.Color(color) }, uS: { value: size }, uRays: { value: rays } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vP; uniform float uS, uA; void main() { vP = position.xy; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float d = -v.z; v.xyz *= 1.0 - min(0.5, 0.6 / d); v.xy += position.xy * uS * (0.6 + 0.4 * uA) * (0.6 + d * 0.075) / projectionMatrix[1][1] * 2.7; gl_Position = projectionMatrix * v; }',
    fragmentShader: `varying vec2 vP; uniform float uA, uFill, uRays; uniform vec3 uC; void main() { float r = length(vP), w = fwidth(r), core = exp(-r * r * 60.0) * 1.6, ray = (exp(-abs(vP.x) * 46.0) + exp(-abs(vP.y) * 46.0)) * pow(max(0.0, 1.0 - r), 2.5) * uRays, halo = exp(-r * 5.5) * 0.32 * (1.0 - r);
      float ang = atan(vP.x, vP.y) / 6.2831853 + 0.5, ring = smoothstep(0.022 + w, 0.022, abs(r - 0.62)) * (step(ang, uFill) * 0.9) * step(0.001, uFill);
      gl_FragColor = vec4(uC * (core + ray + halo + ring) * uA * smoothstep(1.0, 0.9, r), 1.0); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 8; return { mesh: m, a, fill };
}

/** The round picture in the telescope, with the brass edge of the tube; a soft light on the rim points at the next star. */
export function eyepiece(): { mesh: THREE.Mesh; u: { uOn: { value: number }; uAspect: { value: number }; uHint: { value: THREE.Vector3 } } } {
  const u = { uOn: { value: 0 }, uAspect: { value: 1.7 }, uHint: { value: c3(0, 0, 0) } };
  const m = new THREE.Mesh(skyTriangle(), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uOn, uAspect; uniform vec3 uHint; ${NOISE} void main() { vec2 p = vP * vec2(uAspect, 1.0); float r = length(p), w = fwidth(r), R = mix(2.4, 0.90, uOn);
      float dark = smoothstep(R - 0.06, R, r), brass = smoothstep(R, R + w, r) * smoothstep(R + 0.030, R + 0.030 - w, r), thread = 0.6 + 0.4 * sin(r * 900.0), lit = 0.5 + 0.5 * dot(normalize(p + 1e-5), vec2(-0.6, 0.8));
      float hint = uHint.z * pow(max(0.0, dot(normalize(p + 1e-5), uHint.xy)), 60.0) * smoothstep(R - 0.10, R, r) * smoothstep(R + 0.05, R, r);
      float cross_ = (smoothstep(0.0022 + w, 0.0022, abs(p.x)) + smoothstep(0.0022 + w, 0.0022, abs(p.y))) * smoothstep(0.085, 0.09, r) * smoothstep(0.14, 0.135, r);
      vec3 c = vec3(0.012, 0.016, 0.022) * (1.0 + noise(p * 90.0)); c = mix(c, vec3(0.62, 0.45, 0.20) * (0.25 + 0.9 * lit) * thread, brass); c += vec3(1.0, 0.82, 0.46) * hint; c = mix(c, vec3(0.75, 0.72, 0.55), cross_ * step(r, R - 0.1));
      gl_FragColor = vec4(c, max(max(dark, brass), max(hint, cross_ * 0.35)) * smoothstep(0.0, 0.1, uOn)); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 30; m.visible = false; return { mesh: m, u };
}
