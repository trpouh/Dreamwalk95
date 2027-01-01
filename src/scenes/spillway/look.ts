import { tWater } from './water';
import * as THREE from 'three';
import { SUNLIT, SunMap } from '../shared/sunmap';
import { rng } from '../../core/noise';
import { photo } from '../drowned/plates';
import { FALL, PORTAL, STATION } from './layout';

/**
 * The look: a photograph. Surfaces are photographed concrete and rusting paint
 * with their own relief and gloss, lit in linear light and exposed like film.
 * One cold light comes in from high above and throws real shadows, also through
 * the mist; lamps are warm, and at the end there is the morning.
 */
const f = (v: number) => v.toFixed(3);
/** Lamps that reach further than their own glass: x, y, z, strength. */
export const LIGHTS = 14;
/** Where the light from above comes from. */
export const SKY = new THREE.Vector3(0.46, 0.82, 0.34).normalize();
export const shade = new SunMap();
/** Random numbers in a texture: the graphics card blends between them, so smooth noise costs one look instead of four sums. */
const dice = (() => {
  const n = 256, roll = rng(11), t = new THREE.DataTexture(Uint8Array.from({ length: n * n }, () => roll() * 256), n, n, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
})();
const NOISE = /* glsl */ `
  uniform sampler2D tDice;
  float hash(vec2 p) { return texelFetch(tDice, ivec2(floor(p + 0.5)) & 255, 0).r; }
  float noise(vec2 p) { vec2 i = floor(p), f = p - i; return textureLod(tDice, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, 0.0).r; }
  float fbm(vec2 p) { return noise(p) * 0.52 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.14 + noise(p * 8.3 + 1.9) * 0.07; }
`;
export const U = {
  uTime: { value: 0 },
  /** 1 all the water, 0 none. */
  uFlow: { value: 1 },
  /** Above this height there is no more water: falls once the lever is pulled. */
  uCut: { value: 200 },
  /** 0..1: daylight through the portal. */
  uDay: { value: 0 },
  uGate: { value: [0, 0, 0, 0] },
  uPower: { value: 0 },
  /** 1 while you are inside the station. */
  uIn: { value: 0 },
  uL: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) },
  tPlates: photo('panels.webp'),
  tStone: photo('concrete.jpg', 'spillway'), tStoneR: photo('concrete-relief.jpg', 'spillway', [128, 128, 200]),
  tWorn: photo('worn.jpg', 'spillway'), tWornR: photo('worn-relief.jpg', 'spillway', [128, 128, 200]),
  tMetal: photo('metal.jpg', 'spillway'), tMetalR: photo('metal-relief.jpg', 'spillway', [128, 128, 200]),
  tBark: photo('bark.jpg'),
  tMorning: photo('morning.jpg', 'spillway'),
  tDice: { value: dice },
  tWater,
  ...shade.uniforms,
};

/** Water takes itself out of the picture's alpha: the contact shade (core/retro.ts) must not draw what lies behind it. */
const CLEAR = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;

export const AIR = /* glsl */ `
  uniform float uTime, uFlow, uCut, uDay, uGate[4], uPower, uIn; uniform vec4 uL[${LIGHTS}];
  const vec3 SKY = vec3(${f(SKY.x)}, ${f(SKY.y)}, ${f(SKY.z)}), KEY = vec3(1.55, 2.10, 2.35);
  ${NOISE} ${SUNLIT}
  vec3 lin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
  /** Light to film: soft shoulder, real blacks. */
  vec3 expose(vec3 c) { c = max(c, 0.0) * 1.25; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
  /** Different in every picture, so that the eye averages it like grain. */
  float dither(vec2 p) { p += 5.588238 * mod(floor(uTime * 60.0), 64.0); return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  float lit1(vec3 w) { vec3 p = (uSunMat * vec4(w, 1.0)).xyz; if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, vec3(1.0)))) return 1.0; return step(p.z - 0.0008, texelFetch(tSun, ivec2(p.xy * vec2(textureSize(tSun, 0))), 0).r); }
  /** What the mist itself gives off at a height, without direct light. */
  vec3 mist(vec3 p) {
    vec3 c = mix(vec3(0.020, 0.034, 0.041), vec3(0.085, 0.135, 0.148), smoothstep(-70.0, 25.0, p.y)); c = mix(c, vec3(0.250, 0.375, 0.380), smoothstep(5.0, 100.0, p.y));
    c += vec3(0.035, 0.050, 0.058) * uFlow * exp(-length(p.xz - vec2(8.0, -28.0)) * 0.035);
    return mix(c, vec3(0.42, 0.30, 0.18) * mix(0.50, 1.15, smoothstep(-50.0, 70.0, p.y)) * mix(0.6, 1.5, smoothstep(-40.0, 40.0, p.x)), uDay * 0.75);
  }
  float haze(vec3 p, float d) { float deep = smoothstep(0.0, -75.0, p.y), by = exp(-length(p.xz - vec2(6.0, -30.0)) * 0.03) * uFlow; return 1.0 - exp(-pow(d * (0.0072 + 0.011 * deep + 0.005 * by) * (1.0 - 0.25 * uDay), 1.35)); }
  /** Share of the way to w that lies in the light from above. */
  float shafts(vec3 w) { float s = 0.0, j = dither(gl_FragCoord.xy); for (int i = 0; i < 8; i++) s += lit1(mix(cameraPosition, w, (float(i) + j) * 0.125)); return s * 0.125; }
  vec3 through(vec3 c, vec3 w, float much) {
    vec3 e = w - cameraPosition; float d = length(e), h = haze(w, d) * much; if (h < 0.02) return c;
    float ahead = dot(e / d, SKY), s = shafts(w); return mix(c, mist(w) * 0.72 + KEY * (1.0 - 0.8 * uDay) * vec3(0.9, 1.0, 1.0) * s * (0.050 + 0.070 * pow(0.5 + 0.5 * ahead, 3.0)) * smoothstep(-70.0, 20.0, w.y), h);
  }
`;

export const material = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec4 aFace, aCol; varying vec3 vW, vN, vO, vM; varying vec2 vUv; varying vec4 vCol; flat varying vec2 vKind; invariant gl_Position;
    void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; vO = position; vM = normal; vUv = uv; vCol = aCol; vKind = aFace.zw; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN, vO, vM; varying vec2 vUv; varying vec4 vCol; flat varying vec2 vKind;
    uniform sampler2D tPlates, tStone, tStoneR, tWorn, tWornR, tMetal, tMetalR, tBark;
    ${AIR}
    /** Tilts n by a relief given along uv, without stored tangents. */
    vec3 tilt(vec3 n, vec3 px, vec3 py, vec2 ux, vec2 uy, vec2 t) { vec3 a = cross(py, n), b = cross(n, px), T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y; float m = max(dot(T, T), dot(B, B)); if (m < 1e-14) return n; float s = inversesqrt(m); return normalize(n + T * s * t.x + B * s * t.y); }
    vec3 gloss(vec3 n, vec3 v, vec3 l, vec3 f0, float r) {
      vec3 h = normalize(v + l); float a = r * r, nh = max(dot(n, h), 0.0), nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.05), a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0, g = (r + 1.0) * (r + 1.0) / 8.0;
      return (f0 + (1.0 - f0) * pow(1.0 - max(dot(v, h), 0.0), 5.0)) * (a2 / (d * d)) / (4.0 * (nl * (1.0 - g) + g) * (nv * (1.0 - g) + g)) * nl;
    }
    /** What a wet surface mirrors: bright above, the fall on one side, black below. */
    vec3 mirror(vec3 r, float rough) {
      vec3 c = mix(vec3(0.012, 0.018, 0.022), vec3(0.50, 0.68, 0.70), smoothstep(-0.25 - rough, 0.9, r.y)); vec2 to = normalize(vec2(${f(FALL.x - 12)}, ${f(FALL.z)}) - vW.xz);
      c += vec3(0.42, 0.50, 0.56) * uFlow * smoothstep(0.55 - 0.5 * rough, 0.95, dot(normalize(r.xz + 1e-4), to)) * smoothstep(-0.5, 0.2, r.y); vec3 g = normalize(vec3(${f(PORTAL.x)}, ${f(PORTAL.y)}, ${f(PORTAL.z)}) - vW);
      return mix(c, c * vec3(1.0, 0.75, 0.5), uDay * 0.7) + vec3(3.4, 2.2, 1.1) * uDay * smoothstep(0.90 - 0.3 * rough, 1.0, dot(r, g));
    }
    void main() {
      int k = int(vKind.x + 0.5), id = int(vKind.y + 0.5); vec3 n = normalize(vN), m0 = normalize(vM), e = vW - cameraPosition; if (!gl_FrontFacing) { n = -n; m0 = -m0; } float d = length(e); vec3 v = -e / d;
      vec2 home = vW.xz - vec2(${f(STATION.x)}, ${f(STATION.z)}); vec2 a8 = abs(home); float oct = max(max(a8.x, a8.y), (a8.x + a8.y) * 0.7071);
      // the station's windows are glass: you see the room behind them
      if (k == 2 && oct < 8.0 && (uIn > 0.5 || dot(home, e.xz) < 0.0)) discard;
      float room = smoothstep(0.05, -0.05, oct - mix(${f(STATION.a - 0.15)}, ${f(STATION.b - 0.1)}, step(${f(STATION.high - 0.35)}, vW.y))) * step(${f(STATION.low - 0.05)}, vW.y) * step(vW.y, ${f(STATION.high + 2.99)});
      float flat1 = step(0.75, abs(n.y)); vec2 p = flat1 > 0.5 && k == 0 ? vW.xz : vUv; vec3 px = dFdx(vW), py = dFdy(vW); vec2 ux = dFdx(p), uy = dFdy(p);
      float ao = vCol.a, open = mix(0.10, 1.0, ao * ao), wet = 0.0, rough = 0.8; vec3 c = vec3(0.02), glow = vec3(0.0);
      if (k == 0) {
        float big = fbm(p * 0.045 + 3.0), mid = noise(p * 0.21 + 30.0), age = smoothstep(0.40, 0.72, big + 0.25 * (mid - 0.5) + 0.12 * vCol.g);
        // two photographs of concrete, each at two sizes so that neither repeats
        vec2 q = p / 4.6, q2 = p.yx / 13.7 + 0.37, w = p / 3.4 + 0.2; vec3 s1 = lin(texture2D(tStone, q).rgb), s2 = lin(texture2D(tStone, q2).rgb), w1 = lin(texture2D(tWorn, w).rgb), r1 = texture2D(tStoneR, q).rgb, r2 = texture2D(tWornR, w).rgb;
        c = mix(s1, w1, age) * mix(0.55, 1.55, smoothstep(0.08, 0.30, s2.g)) * 1.15; vec2 t = mix(r1.xy, r2.xy, age) * 2.0 - 1.0; rough = mix(r1.z, r2.z, age);
        // formwork: shallow steps and open joints
        vec3 plate = texture2D(tPlates, p / 30.0).rgb; float near = smoothstep(90.0, 25.0, d); vec2 st = vec2(1.0 / 2048.0, 0.0); float z0 = plate.z;
        vec2 dz = vec2(texture2D(tPlates, p / 30.0 + st.xy).z - z0, texture2D(tPlates, p / 30.0 + st.yx).z - z0); t += -dz * 2.2 * (1.0 - flat1); float seam = smoothstep(0.03, 0.36, z0); c *= mix(mix(0.30, 1.0, seam), 1.0, flat1 * 0.9);
        n = tilt(n, px, py, ux, uy, clamp(t, -1.2, 1.2) * mix(0.5, 1.25, near));
        c *= mix(0.72, 1.12, clamp(vCol.r, 0.0, 1.2)) * mix(vec3(0.86, 0.97, 1.03), vec3(1.03, 1.0, 0.92), noise(p * vec2(0.08, 0.05) + 7.0));
        // what water has done: soot, lime, rust and algae, all running down
        vec2 run = vec2(p.x + 0.25 * noise(p * vec2(0.7, 0.35)), p.y); float side = 1.0 - flat1;
        float patchy = fbm(p * vec2(0.16, 0.07) + 21.0), a = noise(vec2(run.x * 0.55, run.y * 0.085)) * 0.42 + noise(vec2(run.x * 2.3 + 9.0, run.y * 0.17)) * 0.22 + noise(vec2(run.x * 9.0, run.y * 0.22)) * 0.10 + patchy * 0.30, b = noise(vec2(run.x * 0.8 + 60.0, run.y * 0.095)) * 0.40 + noise(vec2(run.x * 3.7 + 20.0, run.y * 0.19)) * 0.20 + noise(vec2(run.x * 12.0, run.y * 0.25)) * 0.10 + fbm(p * vec2(0.22, 0.10) + 50.0) * 0.32;
        float soot = smoothstep(0.50, 0.72, a) * side; c *= mix(vec3(1.0), vec3(0.24, 0.25, 0.25), soot * 0.72);
        float lime = smoothstep(0.64, 0.80, b) * side * (1.0 - soot); c = mix(c, vec3(0.44, 0.44, 0.40), lime * 0.28);
        float rust = smoothstep(0.62, 0.86, b * 0.72 + 0.34 * clamp(vCol.g, 0.0, 1.0) + 0.10 * mid) * side; c = mix(c, c * vec3(0.95, 0.50, 0.27) + vec3(0.030, 0.010, 0.003), rust * 0.62);
        float damp = exp(-length(vW.xz - vec2(4.0, -26.0)) * 0.022), moss = smoothstep(0.52, 0.72, fbm(p * 0.34 + 11.0) + 0.16 * flat1 + 0.10 * damp - 0.14 * ao) * (1.0 - room); c = mix(c, vec3(0.030, 0.045, 0.018) * (0.6 + 1.6 * r2.y), moss * 0.62);
        // films of water on the walls, puddles on the floors
        float pool = smoothstep(0.50, 0.60, fbm(p * 0.30 + 2.0) + 0.05 * (1.0 - r1.z)) * step(0.75, n.y) * (1.0 - room); wet = max(soot * 0.75 * smoothstep(0.35, 0.6, b), max(pool, 0.55 * flat1 * damp * 1.6)) * (1.0 - room); wet = clamp(wet, 0.0, 1.0) * mix(1.0, 0.6, uDay);
        c *= mix(1.0, 0.52, wet); rough = mix(clamp(rough, 0.45, 1.0), 0.16, wet);
        if (pool > 0.0) { float w1a = noise(vW.xz * 9.0 + uTime * 1.3) - noise(vW.xz * 9.0 - uTime * 1.1 + 5.0); n = normalize(mix(n, vec3(w1a * 0.03, 1.0, w1a * 0.02), pool)); rough = mix(rough, 0.07, pool); }
      } else if (k == 1) {
        vec3 own = vCol.rgb; bool wood = length(own - vec3(0.26, 0.15, 0.08)) < 0.03; float scale = 1.0 / 1.3; vec3 w = pow(abs(m0), vec3(5.0)); w /= w.x + w.y + w.z;
        if (wood) { c = (lin(texture2D(tBark, vO.xy * vec2(0.9, 0.16)).rgb) * w.z + lin(texture2D(tBark, vO.zx * vec2(0.9, 0.16)).rgb) * (w.x + w.y)) * vec3(0.75, 0.46, 0.27); rough = 0.55; }
        else {
          vec2 qx = vO.zy * scale, qy = vO.xz * scale, qz = vO.xy * scale; vec3 t = texture2D(tMetal, qx).rgb * w.x + texture2D(tMetal, qy).rgb * w.y + texture2D(tMetal, qz).rgb * w.z, r = texture2D(tMetalR, qx).rgb * w.x + texture2D(tMetalR, qy).rgb * w.y + texture2D(tMetalR, qz).rgb * w.z;
          // where the photographed paint has flaked there is rust; the rest takes this thing's own colour
          float flake = smoothstep(0.02, 0.22, t.r - t.b), worn = mix(0.75, 0.10, room); flake *= worn * smoothstep(0.30, 0.62, noise(vO.xy * 0.8 + vO.z * 0.9) + 0.25);
          c = mix(lin(own * 1.35) * (0.70 + 0.55 * t.b), lin(t) * 0.95, flake); rough = mix(mix(0.42, 0.62, room), 0.88, flake) * (0.8 + 0.3 * r.z);
          vec2 b = (r.xy * 2.0 - 1.0) * mix(0.8, 0.25, room); n = normalize(n + (w.x > 0.5 ? vec3(0.0, b.y, b.x) : w.y > 0.5 ? vec3(b.x, 0.0, b.y) : vec3(b.x, b.y, 0.0)) * smoothstep(40.0, 6.0, d));
          wet = 0.5 * (1.0 - room) * (1.0 - flake); rough = mix(rough, 0.24, wet);
        }
      } else if (k == 2 && oct < 8.0) { float s = noise(vec2(vUv.x * 2.3, vUv.y * 1.2) + vW.y); glow = mix(vec3(0.95, 0.36, 0.09), vec3(1.7, 0.80, 0.28), s) * (0.35 + 0.65 * smoothstep(0.35, 0.55, noise(vUv * vec2(3.1, 2.2) + 9.0))); }
      else if (k == 2) { float on = 0.55 + 0.6 * noise(floor(vW.zy * 1.3) + 3.0); glow = vec3(1.0, 0.50, 0.17) * on * (0.5 + 0.5 * smoothstep(0.0, 0.3, fract(vUv.y * 1.1))); }
      else if (k == 3) {
        vec3 orange = vec3(4.4, 2.1, 0.80), teal = vec3(0.55, 3.0, 2.1); c = vec3(0.05); int g = id >= 30 ? id - 30 : id - 10;
        if (id >= 30 || (id >= 10 && id < 14)) { float s = uGate[g]; glow = s >= 1.0 ? teal : orange * (s > 0.0 ? 0.35 + 0.65 * step(0.5, fract(uTime * 2.5)) : 1.0); if (g == 1 && uPower < 0.5) glow *= 0.01; }
        else if (id == 21) glow = mix(vec3(2.4, 0.10, 0.04) * (0.35 + 0.65 * step(0.5, fract(uTime * 0.7))), teal, uPower);
        else if (id == 7) glow = vec3(0.20, 0.75, 0.52) * (0.15 + 0.55 * step(0.35, noise(vec2(vW.z * 9.0, floor(uTime * 3.0)))));
        else glow = orange * (0.92 + 0.08 * sin(uTime * 7.0 + vW.x * 3.0) * sin(uTime * 2.9 + vW.z));
      } else { c = vec3(0.006); rough = 0.9; }

      vec3 f0 = vec3(0.04), N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0); float out1 = 1.0 - room, sun = out1 > 0.0 ? sunlit(vW + N * 0.06, N) * out1 * smoothstep(-95.0, -10.0, vW.y) : 0.0;
      vec3 key = KEY * (1.0 - 0.75 * uDay) * sun * mix(0.5, 1.0, ao), all = c * key * max(dot(n, SKY), 0.0) + gloss(n, v, SKY, f0, max(rough, 0.12)) * key;
      // light that has been round the shaft a few times
      vec3 sky = mix(vec3(0.055, 0.078, 0.088), vec3(0.50, 0.68, 0.72), 0.5 + 0.5 * n.y) * mix(0.30, 1.10, smoothstep(-65.0, 70.0, vW.y)); vec3 to = vec3(${f(FALL.x - 38)}, vW.y, ${f(FALL.z)}) - vW; float l2 = dot(to, to);
      sky += vec3(0.52, 0.62, 0.70) * uFlow * max(dot(n, to / sqrt(l2)) * 0.8 + 0.2, 0.0) * 0.75 / (1.0 + l2 * 0.0010); sky = mix(sky, sky * vec3(1.0, 0.80, 0.58), uDay * 0.6);
      vec3 g = vec3(${f(PORTAL.x - 2)}, ${f(PORTAL.y)}, ${f(PORTAL.z)}) - vW; float gl = length(g); g /= gl; float face = max(dot(-g, vec3(${f(-Math.cos(PORTAL.turn))}, 0.0, ${f(Math.sin(PORTAL.turn))})) * 0.5 + 0.5, 0.0); vec3 gold = vec3(5.2, 3.1, 1.45) * uDay * face / (1.0 + gl * 0.030 + gl * gl * 0.0006) * out1;
      all += c * sky * open * out1 + c * gold * (max(dot(n, g), 0.0) + 0.10) * mix(0.4, 1.0, ao) + gloss(n, v, g, f0, max(rough, 0.2)) * gold * 0.5;
      vec3 r = reflect(-v, n); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0) * (1.0 - rough * 0.8); all += mirror(r, rough) * fr * (1.0 - rough * 0.65) * open * out1 * mix(0.5, 1.2, smoothstep(-60.0, 60.0, vW.y));
      // indoors: lamplight that has bounced off wood and paint
      all += c * vec3(0.80, 0.56, 0.36) * (0.55 + 0.25 * n.y) * open * room + c * uDay * vec3(0.5, 0.33, 0.18) * room;
      for (int i = 0; i < ${LIGHTS}; i++) { vec3 q = uL[i].xyz - vW; float r2 = dot(q, q); if (r2 > 260.0 || uL[i].w <= 0.0) continue; bool indoors = i < 2; if (indoors != (room > 0.5)) continue; vec3 l = q / sqrt(r2), w = (indoors ? vec3(2.5, 1.45, 0.72) : vec3(2.8, 1.38, 0.52)) * uL[i].w * (indoors ? 1.9 : 0.8) / (0.35 + r2 * 0.55) * (1.0 - r2 / 260.0) * mix(0.35, 1.0, ao); all += c * w * (0.12 + 0.88 * max(dot(n, l), 0.0)) + gloss(n, v, l, f0, max(rough, 0.14)) * w; }
      gl_FragColor = vec4(expose(through(all + glow, vW, k == 3 ? 0.55 : 1.0)), 1.0);
    }`,
});

/** White water as photographs show it: lit from above, blue-grey in its own shadow, a little light through thin places. */
const FOAM = /* glsl */ `
  uniform sampler2D tWater;
  vec3 foam(float light, float open, float thin) { return vec3(0.022, 0.036, 0.044) + vec3(0.085, 0.118, 0.135) * open + vec3(0.50, 0.57, 0.59) * light + vec3(0.02, 0.05, 0.05) * thin; }
`;

/**
 * Water that falls. The sheet is some metres thick: each ray walks into it until
 * it meets the relief (water.ts), which is then lit and shades itself. It leaves the
 * lip as dark glass, gathers speed, and turns white as it tears.
 */
export function fallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide, forceSinglePass: false, transparent: true, depthWrite: false, ...CLEAR, // its far side first, then the near one
    vertexShader: `varying vec2 vP; varying vec3 vW; varying vec3 vN; void main() { vP = uv; vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vW, vN; ${AIR} ${FOAM}
      vec2 dX, dY; float gTorn;
      vec4 tex(vec2 p, float size, vec2 off) { return textureGrad(tWater, p / size + off, dX / size, dY / size); }
      /** p: metres across, metres along the fall at the speed it started with. How far the water stands out, 0..1. */
      float coarse(vec2 p) { vec4 a = tex(p, 31.0, vec2(0.0)), b = tex(vec2(p.x, p.y + uTime * 1.1), 13.0, vec2(0.37, 0.71)); return mix(a.a * 0.75 + b.a * 0.25, 0.12 + a.r * 0.62 + b.r * 0.34 + a.a * 0.16, gTorn); }
      float fine(vec2 p) { vec4 a = tex(vec2(p.x, p.y + uTime * 0.6), 8.5, vec2(0.13, 0.29)), b = tex(vec2(p.x, p.y - uTime * 0.5), 3.1, vec2(0.61, 0.17)); return mix((a.b + b.b) * 0.10, a.g * 0.22 + a.b * 0.10 + b.g * 0.11 + b.b * 0.07, gTorn) - 0.16 * gTorn; }
      void main() {
        vec3 e = vW - cameraPosition, axis = vec3(vW.x - ${f(FALL.x)}, 0.0, vW.z - ${f(FALL.z)}), n = normalize(vN); float d = length(e); vec3 dir = e / d;
        if (dot(n, normalize(axis) + vec3(0.0, 1.0, 0.0)) < 0.0) n = -n;
        vec3 T = normalize(vec3(axis.z, 0.0, -axis.x)), D = normalize(cross(n, T)); if (D.y > 0.0) D = -D; if (dot(dir, n) > 0.0) n = -n;
        float h = max(${f(FALL.top)} - vP.y, 0.0), t = uTime;
        // seconds since this water left the lip; drag holds it at 24 m/s
        float g = exp(h * 9.81 / 576.0), age = 2.446 * log(g + sqrt(max(g * g - 1.0, 0.0))), speed = max(24.0 * tanh(age * 0.40875), 4.0);
        gTorn = smoothstep(6.0, 58.0, h + 16.0 * (noise(vec2(vP.x * 0.16, 2.0)) - 0.5));
        const float K = 6.5; float fold = noise(vec2(vP.x * 0.11, 3.0)) * 0.6 + noise(vec2(vP.x * 0.31, 8.0)) * 0.4;
        vec2 p = vec2(vP.x + gTorn * 2.4 * (noise(vec2(vP.x * 0.13, (age - t) * 0.5)) - 0.5), (age - t) * K); dX = dFdx(vec2(vP.x, age * K)); dY = dFdy(vec2(vP.x, age * K));
        // into the sheet
        float thick = mix(0.7, 4.5, gTorn), sink = max(-dot(dir, n), 0.34); vec2 along = vec2(dot(dir, T), dot(dir, D) * K / speed) / sink * thick; float len = length(along); along *= min(1.0, 9.0 / max(len, 0.01));
        float z = 0.0, was = 0.0, H = 0.0, over = 1.0, last = 1.0;
        for (int i = 0; i < 9; i++) { z = (float(i) + 1.0) / 9.0; H = coarse(p + along * z); over = 1.0 - z - H; if (over < 0.0) break; was = z; last = over; }
        if (over < 0.0) { float far = z; for (int i = 0; i < 3; i++) { z = mix(was, far, clamp(last / max(last - over, 1e-4), 0.1, 0.9)); float o = 1.0 - z - coarse(p + along * z); if (o < 0.0) { far = z; over = o; } else { was = z; last = o; } } } vec2 q = p + along * z;
        H = coarse(q); float near = smoothstep(55.0, 12.0, d) * gTorn, det = fine(q) + near * (0.16 * tex(vec2(q.x, q.y - uTime * 0.9), 1.7, vec2(0.43, 0.83)).g + 0.10 * tex(q, 0.8, vec2(0.05, 0.37)).b - 0.10), full = H + det, s = mix(0.30, 0.22, gTorn) + 0.004 * d;
        // slopes of the relief, then light from above and a little from the open side
        float hx = coarse(q + vec2(s, 0.0)) + fine(q + vec2(s, 0.0)) - full, hy = coarse(q + vec2(0.0, s)) + fine(q + vec2(0.0, s)) - full; vec3 m = normalize(vec3(-hx * thick / s, -hy * thick * K / (s * speed), 1.0));
        vec3 L = normalize(vec3(0.42 * dot(SKY, T) + 0.18, -0.74, 0.62)); float lit = max(dot(m, L), 0.0), shut = 0.0;
        for (int i = 1; i <= 4; i++) { float k = float(i) * 0.8; vec2 o = q + vec2(L.x, L.y * K / speed) * k * 1.5; shut = max(shut, (coarse(o) + 0.5 * fine(o) * step(float(i), 2.0) - full - k * 0.10) / (0.10 + 0.05 * k)); }
        float shadow = 1.0 - clamp(shut, 0.0, 1.0) * mix(0.5, 0.95, gTorn), hollow = smoothstep(0.12, 0.62, full), thin = smoothstep(0.45, 0.15, full); lit = clamp(lit + near * 1.5 * (tex(vec2(q.x, q.y - uTime * 0.9), 1.7, vec2(0.43, 0.83)).g - tex(vec2(q.x - 0.03, q.y - uTime * 0.9 - 0.06), 1.7, vec2(0.43, 0.83)).g), 0.0, 1.0);
        float high = mix(0.50, 1.15, smoothstep(-70.0, 60.0, vP.y)) * mix(1.05, 0.62, smoothstep(6.0, 44.0, vW.x));
        vec3 white = foam(pow(lit, 2.0) * shadow * 1.45, mix(0.35, 1.0, hollow) * (0.55 + 0.45 * m.z) * mix(1.0, 0.35 + 2.2 * tex(vec2(q.x, q.y - uTime * 1.3), 2.3, vec2(0.71, 0.11)).g * tex(q, 1.1, vec2(0.3, 0.9)).b * 1.6, near), thin * 0.6);
        // still whole: dark and glassy, mirroring the opening in long glints
        float streak = smoothstep(0.36, 0.62, tex(vec2(p.x, p.y * 0.35), 9.0, vec2(0.2, 0.5)).b + 0.35 * fold);
        vec3 R = reflect(dir, normalize(n + T * m.x * 0.5 + D * m.y * 0.3)); float fr = 0.03 + 0.97 * pow(1.0 - clamp(abs(dot(dir, n)) + 0.1 * m.x, 0.0, 1.0), 4.0); vec3 glass = vec3(0.026, 0.062, 0.068) * (0.4 + 1.2 * fold) + vec3(0.50, 0.66, 0.70) * smoothstep(0.1, 1.0, R.y) * min(fr + 0.05, 0.5) * (0.35 + 1.3 * streak);
        float foamy = clamp(smoothstep(6.0, 44.0, h) * 0.9 + streak * smoothstep(1.0, 16.0, h) * 0.7, 0.0, 1.0);
        vec3 c = mix(glass, white, foamy) * high * (0.50 + 1.0 * fold); c = mix(c, c * vec3(1.5, 0.95, 0.55), uDay);
        // less water: first the hollows open, then the rest
        float need = mix(-0.25, 0.95, pow(1.0 - clamp(uFlow, 0.0, 1.0), 0.8)) + 0.18 * gTorn, a = smoothstep(need, need + 0.16, full + 0.25 * (fold - 0.5) + 0.10 * (1.0 - gTorn));
        a *= smoothstep(0.0, 1.0 + 4.0 * gTorn, vP.x - 4.0 * gTorn * (1.0 - full)); float edge = uCut + 9.0 * noise(vec2(vP.x * 0.35, 1.0)) + 16.0 * noise(vec2(vP.x * 0.09, 4.0)); a *= smoothstep(edge, edge - 9.0, vP.y) * mix(0.96, 0.985, gTorn); if (a < 0.01) discard;
        vec3 air = mist(vW) + vec3(0.06, 0.078, 0.085) * (1.0 - uDay); gl_FragColor = vec4(expose(mix(c, air, max(haze(vW, d) * 0.30, smoothstep(-25.0, -90.0, vP.y)))), a); }`,
  });
}

/** Torn-off water in front of the sheet: each piece falls on its own and grows longer as it gains speed. */
export const tornMaterial = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, ...CLEAR,
  vertexShader: /* glsl */ `attribute vec4 aAt; varying vec2 vQ; varying float vI, vA; varying vec3 vW; uniform float uTime, uFlow, uCut;
    void main() { float i = float(gl_InstanceID), T = 5.6, age = fract(uTime / T + aAt.w) * T, c = cosh(age * 0.40875), h = 58.7156 * log(c), v = 24.0 * tanh(age * 0.40875), out1 = aAt.y + 0.55 * age, w = 0.45 + 1.5 * fract(i * 0.377) + 0.16 * age; vI = i; vQ = position.xy;
      vec3 p = vec3(${f(FALL.x)} + cos(aAt.x) * (${f(FALL.r)} + out1), ${f(FALL.top)} - h - 2.0 * aAt.z, ${f(FALL.z)} + sin(aAt.x) * (${f(FALL.r)} + out1)); vec4 q = viewMatrix * vec4(p, 1.0); q.xy += position.xy * vec2(w, w + v * 0.24); vW = p;
      vA = smoothstep(0.5, 2.2, age) * smoothstep(T, T - 1.2, age) * smoothstep(0.35, 1.0, uFlow) * step(p.y, uCut) * smoothstep(3.0, 9.0, -q.z); gl_Position = projectionMatrix * q; }`,
  fragmentShader: /* glsl */ `varying vec2 vQ; varying float vI, vA; varying vec3 vW; ${AIR} ${FOAM}
    void main() { vec2 q = vQ * 2.0, o = vec2(hash(vec2(vI, 3.0)), hash(vec2(vI, 9.0))), p = vec2(vQ.x * 0.16, -vQ.y * 0.13) + o; float r = length(q); if (r > 1.0) discard; vec4 w = texture2D(tWater, p); float k = w.r * 0.5 + w.g * 0.5, up = texture2D(tWater, p - vec2(0.004, 0.014)).g - w.g, a = (1.0 - r * r) * smoothstep(0.34, 0.66, k + 0.45 * (1.0 - r) - 0.16 - 0.10 * vQ.y) * vA * 0.75; if (a < 0.01) discard;
      vec3 c = foam(clamp(0.42 - 1.6 * up, 0.0, 1.0), k, 0.3) * mix(0.60, 1.15, smoothstep(-60.0, 50.0, vW.y)); gl_FragColor = vec4(expose(mix(c, mist(vW) * 1.3, haze(vW, length(vW - cameraPosition)) * 0.7)), a); }`,
});

/** Water in the gaps of the pipe and out of the burst: uv.x round it, uv.y metres along. */
export function jetMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uOn: { value: 1 } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, ...CLEAR,
    vertexShader: `varying vec2 vP; varying vec3 vW, vN; void main() { vP = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vW, vN; uniform float uOn; ${AIR} ${FOAM}
      void main() { vec2 p = vec2(vP.x * 2.0, (vP.y - uTime * 15.0) / 60.0); vec4 a1 = texture2D(tWater, p), b1 = texture2D(tWater, p * vec2(3.0, 2.1) + vec2(0.3, uTime * 0.12)); float b = a1.r * 0.35 + a1.g * 0.20 + b1.g * 0.15 + b1.b * 0.45, up = texture2D(tWater, p - vec2(0.004, 0.012)).g - a1.g + 0.6 * (texture2D(tWater, p * vec2(3.0, 2.1) + vec2(0.296, uTime * 0.12 - 0.012)).g - b1.g);
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float rim = abs(dot(n, v)); vec3 c = foam(clamp(0.04 + 0.35 * max(n.y, 0.0) + 0.10 * rim - 2.2 * up, 0.0, 1.0) * (0.25 + 1.3 * b), smoothstep(0.25, 0.75, b), 0.4); float need = mix(1.0, 0.05, uOn), a = smoothstep(need, need + 0.30, b) * smoothstep(0.05, 0.50, rim + 0.8 * b - 0.25); if (a < 0.01) discard;
        float d = length(vW - cameraPosition); gl_FragColor = vec4(expose(mix(c, mist(vW), haze(vW, d))), a * 0.95); }`,
  });
}

/** Clouds of spray that stand at the foot of the fall and drift past the station. */
export const sprayMaterial = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, ...CLEAR,
  vertexShader: /* glsl */ `attribute vec4 aAt; varying vec2 vQ; varying float vI, vA; varying vec3 vW; uniform float uTime, uFlow;
    void main() { float i = float(gl_InstanceID), t = fract(uTime * 0.03 + i * 0.618); vec3 c = aAt.xyz + vec3(sin(i * 2.1 + uTime * 0.05) * 5.0 - 9.0 * t, 22.0 * t, cos(i * 1.7 + uTime * 0.04) * 5.0 + 7.0 * t); vI = i; vQ = position.xy; vA = sin(t * 3.1416) * smoothstep(0.0, 0.5, uFlow);
      vec4 v = viewMatrix * vec4(c, 1.0); v.xy += position.xy * aAt.w * (0.8 + 0.9 * t); vW = c; vA *= smoothstep(6.0, 26.0, -v.z); gl_Position = projectionMatrix * v; }`,
  fragmentShader: /* glsl */ `varying vec2 vQ; varying float vI, vA; varying vec3 vW; ${AIR}
    void main() { float r = length(vQ) * 2.0; if (r > 1.0) discard; vec2 q = vQ * 2.2 + vI * 3.7 + vec2(0.0, -uTime * 0.05); q += 0.5 * vec2(noise(q * 1.9), noise(q * 2.1 + 4.0)); float s = fbm(q), up = s - fbm(q + vec2(0.06, 0.16)); float a = (1.0 - r * r) * (1.0 - r * r) * smoothstep(0.25, 0.80, s + 0.2 * (1.0 - r)) * vA * 0.40;
      gl_FragColor = vec4(expose(mist(vW) + vec3(0.17, 0.215, 0.23) * (1.0 + 2.2 * up)), a); }`,
});

/** What lies behind the water: a photographed morning, too far away to come closer. */
export const morningMaterial = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: `varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
  fragmentShader: /* glsl */ `varying vec3 vW; uniform sampler2D tMorning;
    void main() { vec3 d = normalize(vW - cameraPosition); float a = atan(d.z, d.x) - 0.12, y = asin(clamp(d.y, -1.0, 1.0)); // the picture: 200 degrees across the sun, 39.6 to -57 degrees up
      vec2 q = vec2(0.5 + a / 3.4907, 1.0 - (0.8805 - y) / 1.6874); vec3 c = textureGrad(tMorning, clamp(q, 0.002, 0.998), vec2(0.0004, 0.0), vec2(0.0, 0.0006)).rgb; vec2 s = vec2(a + 0.0, y - 0.153); c += vec3(1.0, 0.72, 0.38) * (0.55 * exp(-dot(s, s) * 90.0) + 0.16 * exp(-length(s) * 3.5)); gl_FragColor = vec4(c, 1.0); }`,
});
