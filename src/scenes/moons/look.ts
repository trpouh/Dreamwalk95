import * as THREE from 'three';
import { REAL, SKY_VERTEX, skyTriangle } from '../shared/real';
import { NOISE, SUNLIT, SunMap } from '../shared/sunmap';
import { DRUM, FLOOR, LAMPS, SOURCE } from './layout';

/**
 * Photographic: light is computed in linear space (one low sun, a dim sky, fires),
 * surfaces have height, roughness and metal, and a film curve comes last.
 */

export const M = { wall: 0, trim: 1, slab: 2, gold: 3, rock: 4, drum: 5, robe: 6, face: 7, metal: 8, snow: 9, line: 10 } as const;
export const SUN = new THREE.Vector3(0.80, 0.52, -0.33).normalize();
export const sunMap = new SunMap();

export const U = {
  ...sunMap.uniforms,
  uTime: { value: 0 },
  uSun: { value: SUN },
  /** Flames: the bowl in the hall, six lamps, the one that is carried, the great bowl. xyz and strength. */
  uFire: { value: [new THREE.Vector4(SOURCE.x, FLOOR + 1.9, SOURCE.z, 1), ...LAMPS.map((l) => new THREE.Vector4(l.x, 0, l.z, 0)), new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(DRUM.x, DRUM.y + 3.4, DRUM.z, 0)] },
  /** Two moons: direction and apparent radius. */
  uMoon: { value: [new THREE.Vector4(0, 1, 0, 0.05), new THREE.Vector4(0, 1, 0, 0.036)] },
  /** 0 the long evening, 1 the moons have met. */
  uDone: { value: 0 },
  /** People, for their long shadows. */
  uWho: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, 0)) },
};

const COMMON = /* glsl */ `
  uniform float uTime, uDone; uniform vec3 uSun; uniform vec4 uFire[9], uMoon[2], uWho[6];
  ${NOISE}
  ${SUNLIT}
  ${REAL}
  /** What film does with bright light. */
  vec3 film(vec3 c) { c *= 0.66; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }

  /** Height of a cratered surface; three sizes of impact. */
  float craters(vec3 p) {
    float h = f3(p * 3.0) * 0.30 + n3(p * 22.0) * 0.02;
    for (int o = 0; o < 3; o++) {
      float s = o == 0 ? 4.0 : o == 1 ? 9.0 : 19.0; vec3 q = p * s; ivec3 b = ivec3(floor(q));
      for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) for (int z = 0; z < 2; z++) {
        ivec3 c = b + ivec3(x, y, z); float r = 0.10 + 0.30 * pow(h3(c + 50), 2.0); if (h3(c + 90) > (o == 0 ? 0.22 : o == 1 ? 0.30 : 0.42)) continue;
        float d = distance(q, vec3(c) + (vec3(h3(c), h3(c + 11), h3(c + 23)) - 0.5) * 0.5) / r;
        h += (smoothstep(0.2, 0.95, d) - 1.0 + 0.55 * exp(-pow((d - 1.0) * 4.5, 2.0))) * step(d, 2.0) * (o == 2 ? 0.22 : 0.45) / s;
      }
    }
    return h;
  }
  vec3 moon(vec3 c, vec3 d, vec4 m, float seed) {
    vec3 a = normalize(m.xyz), u = normalize(cross(vec3(0.0, 1.0, 0.13), a)), v = cross(a, u);
    float z = dot(d, a); if (z < 0.5) return c;
    vec2 p = vec2(-dot(d, u), dot(d, v)) / (z * m.w); float r = length(p), w = fwidth(r);
    if (r > 1.0 + w) return c;
    vec3 n = vec3(p, sqrt(max(0.0, 1.0 - r * r))), q = n + seed;
    float e = max(0.006, w * 0.7), h = craters(q);
    vec3 b = normalize(n - 0.55 * (vec3(craters(q + vec3(e, 0, 0)), craters(q + vec3(0, e, 0)), craters(q + vec3(0, 0, e))) - h) / e * 0.35);
    vec3 l = normalize(mix(vec3(0.66, 0.34, 0.66), vec3(0.1, 0.2, 1.0), uDone));
    float mare = smoothstep(0.42, 0.60, f3(q * 1.5 + 4.0) + 0.10 * (n3(q * 7.0) - 0.5));
    vec3 alb = mix(vec3(0.80, 0.74, 0.64), vec3(0.33, 0.28, 0.215), mare * 0.9) * (0.72 + 0.34 * f3(q * 5.0) + 0.24 * n3(q * 24.0));
    // no softening at the edge of day: there is no air there
    float day = clamp(dot(b, l), 0.0, 1.0) * smoothstep(-0.02, 0.10, dot(n, l));
    return mix(c, c * 0.75 + alb * (pow(day, 0.7) * 1.9 + 0.006), 1.0 - smoothstep(1.0 - w, 1.0 + w, r));
  }
  vec3 sky(vec3 d, bool all) {
    float y = max(d.y, 0.0), s = max(dot(d, uSun), 0.0);
    // thin air: blue only where one looks through a lot of it
    float thick = exp(-y * 6.2), low = exp(-y * 22.0);
    vec3 c = vec3(0.0011, 0.0016, 0.0036) + vec3(0.014, 0.075, 0.165) * exp(-y * 5.0) + vec3(0.060, 0.115, 0.135) * low;
    c += vec3(0.10, 0.065, 0.032) * (pow(s, 5.0) * thick * 0.6 + pow(s, 60.0) * 0.5);
    if (!all) return c + uDone * vec3(0.26, 0.13, 0.035) * exp(-y * 7.0);
    // ice high up, drawn out by the wind
    vec2 q = d.xz / (d.y + 0.16); q = vec2(q.x * 0.55 + q.y * 0.2, q.y * 1.5 - q.x * 0.35);
    float ice = fbm(q * 0.9 + fbm(q * 1.7) * 1.3 + uTime * 0.0015); ice = smoothstep(0.50, 0.86, ice) * (0.4 + 0.6 * fbm(q * vec2(2.0, 9.0)));
    c += (vec3(0.013, 0.032, 0.052) + vec3(0.09, 0.07, 0.05) * pow(s, 5.0)) * ice * smoothstep(0.03, 0.20, y) * smoothstep(0.85, 0.35, y);
    float veil = fbm(vec2(atan(d.x, -d.z) * 5.0 + uTime * 0.02, y * 0.7)), fold = fbm(vec2(atan(d.x, -d.z) * 26.0 + veil * 9.0, y * 0.8 - uTime * 0.03));
    c += uDone * (vec3(0.26, 0.13, 0.035) * exp(-y * 7.0) + vec3(0.02, 0.17, 0.10) * pow(veil, 3.0) * fold * 2.0 * smoothstep(0.12, 0.4, y) * smoothstep(1.0, 0.5, y));
    vec3 a = abs(d); vec2 f = a.y > max(a.x, a.z) ? d.xz / a.y : a.x > a.z ? vec2(d.z / a.x + 3.0, d.y / a.x) : vec2(d.x / a.z + 7.0, d.y / a.z);
    float band = exp(-pow(dot(d, normalize(vec3(0.55, 0.42, 0.72))) * 3.6, 2.0)), dust = f3(d * 5.0 + 3.0);
    c += band * (0.35 + 0.9 * smoothstep(0.35, 0.65, f3(d * 9.0))) * smoothstep(0.62, 0.42, dust) * vec3(0.012, 0.0125, 0.016) * smoothstep(0.05, 0.4, y);
    float dot1 = length(fwidth(d)) * 0.8;
    for (int i = 0; i < 3; i++) {
      float s = i == 0 ? 22.0 : i == 1 ? 70.0 : 170.0; vec2 g = f * s, id = floor(g), o = vec2(hash(id + 3.0), hash(id + 17.0)) * 0.7 + 0.15;
      float h = hash(id + 31.0), wide = s * dot1, away = length(g - id - o), r = away / wide, on = step(away, 0.145) * step(h, (i == 0 ? 0.30 : i == 1 ? 0.35 : 0.18 + 0.5 * band));
      // few are bright, most are barely there
      float mag = (i == 0 ? 1.3 : i == 1 ? 0.28 : 0.10) * pow(hash(id + 47.0), 3.0) + 0.02, tw = 1.0 - 0.35 * exp(-y * 4.0) * (0.5 + 0.5 * sin(uTime * (3.0 + h * 9.0) + h * 90.0));
      c += on * mag * tw * exp(-r * r * (i == 0 ? 0.9 : 1.5)) * mix(vec3(0.70, 0.82, 1.0), vec3(1.0, 0.84, 0.66), hash(id + 9.0)) * smoothstep(0.03, 0.30, y);
    }
    for (int i = 0; i < 2; i++) { float r = distance(d, normalize(uMoon[i].xyz)) / uMoon[i].w; c += vec3(0.030, 0.031, 0.032) * exp(-max(r - 1.0, 0.0) * 2.2) * (0.5 + uDone * 2.0); }
    c = moon(c, d, uMoon[1], 4.0);
    return moon(c, d, uMoon[0], 11.0);
  }
`;

const SURFACE = /* glsl */ `
  float st(float a, float x) { return smoothstep(a - 0.022, a + 0.022, x); }
  /** Carving in metres of depth: bays with a pointed niche in each, a frieze between storeys. */
  float relief(vec2 p) {
    vec2 q = vec2(mod(p.x, 3.6) - 1.8, mod(p.y, 9.6)); float h;
    if (q.y > 7.7) {
      vec2 s = vec2(mod(p.x, 0.6) - 0.3, q.y - 8.2); float r = s.y > 0.0 ? length(s) : abs(s.x);
      h = 0.06 * st(0.23, r) + 0.03 * (1.0 - st(0.12, r));
      h = mix(h, 0.11, (1.0 - st(0.09, abs(q.y - 7.82))) + (1.0 - st(0.09, abs(q.y - 9.48))));
      if (q.y > 8.72 && q.y < 9.38) { vec2 g = vec2(mod(p.x, 0.3) - 0.15, q.y - 9.05); h = 0.03 + 0.045 * smoothstep(0.17, 0.03, length(g * vec2(1.0, 0.6))); }
    } else {
      float a = abs(q.x), r = q.y > 5.0 ? length(vec2(a + 0.5, (q.y - 5.0) * 0.86)) - 0.5 : a;
      h = -0.10 + 0.10 * st(0.92, r) + 0.05 * st(1.02, r) - 0.06 * st(1.12, r) + 0.09 * st(1.24, r) - 0.05 * st(1.40, r) + 0.09 * st(1.62, a);
      // tracery in the niche: two lancets and a ring
      if (r < 0.92) {
        float l = abs(a - 0.45), top = q.y > 3.7 ? length(vec2(l + 0.25, (q.y - 3.7) * 0.8)) - 0.25 : l, w = abs(length(vec2(a, q.y - 5.15)) - 0.42);
        h += 0.055 * max(st(0.36, top) * step(q.y, 4.75), 1.0 - st(0.06, w));
        h += 0.02 * (1.0 - st(0.05, abs(q.y - 2.4))) ;
      }
    }
    return h;
  }
  /** Courses of cut stone: how deep the joint is here; id of the block in .yz. */
  vec3 courses(vec2 s, float tall, float wide) {
    float row = floor(s.y / tall), x = s.x / (wide * (0.8 + 0.5 * hash(vec2(row, 3.0)))) + hash(vec2(row, 5.0)); vec2 f = vec2(fract(x), fract(s.y / tall));
    vec2 d = min(f, 1.0 - f) * vec2(wide, tall); return vec3(smoothstep(0.022, 0.004, min(d.x, d.y)), floor(x), row);
  }
  float grain(vec3 p, float px) { return n3(p * 5.0) * 0.5 * (1.0 - smoothstep(0.05, 0.16, px)) + n3(p * 17.0) * 0.28 * (1.0 - smoothstep(0.015, 0.05, px)) + n3(p * 53.0) * 0.22 * (1.0 - smoothstep(0.005, 0.016, px)); }
  float ridge(vec3 p) { float a = 1.0 - abs(n3(p) * 2.0 - 1.0), b = 1.0 - abs(n3(p * 2.1 + 5.0) * 2.0 - 1.0), c = 1.0 - abs(n3(p * 4.3 + 9.0) * 2.0 - 1.0); return a * a * 0.55 + b * b * 0.30 + c * c * 0.15; }

  /** The height of every surface, in metres. n is the flat normal, px the size of a pixel here. */
  float height(int k, vec3 p, vec3 n, float px) {
    vec2 s = abs(n.y) > 0.7 ? p.xz : abs(n.x) > abs(n.z) ? p.zy : p.xy;
    float keep = 1.0 - smoothstep(0.03, 0.16, px);
    if (k == 0) return (abs(n.y) > 0.7 ? 0.0 : relief(s) * keep) - courses(s, 1.2, 2.3).x * 0.012 * keep + grain(p, px) * 0.018;
    if (k == 3) return (abs(n.y) > 0.7 ? -courses(s, 1.8, 1.8).x * 0.01 : relief(s) * 0.8) * keep + grain(p, px) * 0.007;
    if (k == 1) return -courses(s, abs(n.y) > 0.7 ? 1.1 : 0.72, 1.9).x * 0.014 * keep + grain(p, px) * 0.020 - smoothstep(0.62, 0.78, n3(p * 2.6)) * 0.018 * keep;
    if (k == 2) { vec3 c = courses(s, 1.55, 2.4); return -c.x * 0.016 * keep + (hash(c.yz) - 0.5) * 0.02 * dot(fract(s * 0.4), vec2(0.6)) + grain(p, px) * 0.014 - smoothstep(0.60, 0.75, n3(p * 3.1)) * 0.009 * keep; }
    if (k == 4) return ridge(vec3(p.x, p.y * 0.42, p.z) * 0.42) * 0.85 * (1.0 - smoothstep(0.5, 2.0, px)) + ridge(vec3(p.x, p.y * 1.8, p.z) * 1.4) * 0.17 * (1.0 - smoothstep(0.12, 0.5, px)) + grain(p * 0.7, px) * 0.05;
    if (k == 9) {
      // wind has carved the crust: long, sharp-lipped waves across its path
      if (px > 0.7) return 0.0; vec2 w = p.xz + (noise(p.xz * 0.15) - 0.5) * 5.0; float a = noise(vec2(w.x * 0.16 + w.y * 0.05, w.y * 0.85 - w.x * 0.22)), b = noise(vec2(w.x * 0.7, w.y * 3.4 - w.x * 0.9));
      return (pow(a, 1.5) * 0.42 + pow(b, 2.0) * 0.06 * (1.0 - smoothstep(0.03, 0.14, px))) * (1.0 - smoothstep(0.12, 0.7, px)) + grain(p * 1.6, px) * 0.012;
    }
    if (k == 5) {
      float a = atan(p.x - ${DRUM.x.toFixed(1)}, p.z - ${DRUM.z.toFixed(1)}) * 36.0; vec2 q = vec2(a, p.y), c = abs(fract(q / vec2(2.4, 5.0)) - 0.5) * vec2(2.4, 5.0);
      return (0.22 * smoothstep(0.80, 0.92, c.x) - 0.03 * smoothstep(2.46, 2.49, c.y)) * (1.0 - smoothstep(0.1, 0.5, px)) + grain(p, px) * 0.02 + 0.03 * smoothstep(0.07, 0.03, length(vec2(c.x - 1.05, abs(fract(p.y / 0.6) - 0.5) * 0.6))) * keep;
    }
    if (k == 6) { float near = 1.0 - smoothstep(0.0004, 0.0011, px); return (n3(p * 9.0) * 0.012 + n3(p * 26.0) * 0.003) + near * 0.0006 * (sin(p.x * 1500.0 + p.z * 900.0) + sin(p.y * 1700.0)); }
    return grain(p * 2.0, px) * 0.008;
  }

  /** Soft-edged sun: a spiral of taps, turned differently at every pixel. */
  float sunsoft(vec3 w, vec3 n) {
    vec3 p = (uSunMat * vec4(w + n * uSunBias * 1.3, 1.0)).xyz;
    if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, vec3(1.0)))) return 1.0;
    vec2 s = 1.0 / vec2(textureSize(tSun, 0)); float t = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), gap = 0.0, hits = 0.0;
    for (int i = 0; i < 6; i++) { float a = t + float(i) * 2.4, r = sqrt((float(i) + 0.5) / 6.0) * 7.0, z = texture(tSun, p.xy + vec2(cos(a), sin(a)) * r * s).r; if (z < p.z - 0.0004) { gap += p.z - z; hits += 1.0; } }
    if (hits < 0.5) return 1.0;
    // the further away what blocks it, the softer the edge
    float wide = clamp(gap / hits * 90.0, 0.9, 7.0), l = 0.0;
    for (int i = 0; i < 14; i++) { float a = t + float(i) * 2.4, r = sqrt((float(i) + 0.5) / 14.0) * wide; l += step(p.z - 0.00035, texture(tSun, p.xy + vec2(cos(a), sin(a)) * r * s).r); }
    return l / 14.0;
  }
`;

export const material = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec4 aFace; uniform float uTime;
    invariant gl_Position;
    varying vec3 vW, vN, vP; varying vec2 vUv; flat varying vec2 vKind;
    void main() {
      mat4 m = modelMatrix; vKind = aFace.zw;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix; vKind.y += float(gl_InstanceID) * 0.37;
      #endif
      vec3 p = position; vP = p; vUv = uv;
      if (aFace.z > 5.5 && aFace.z < 6.5) { float loose = pow(clamp(1.0 - p.y / 1.3, 0.0, 1.0), 1.7); p.x += loose * 0.022 * sin(uTime * 1.5 + p.y * 2.5 + p.z * 5.0); p.z += loose * (0.035 + 0.028 * sin(uTime * 1.8 + p.x * 6.0 + p.y * 2.0)); }
      vec4 w = m * vec4(p, 1.0); vW = w.xyz; vN = mat3(m) * normal;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN, vP; varying vec2 vUv; flat varying vec2 vKind;
    ${COMMON} ${SURFACE}
    void main() {
      vec3 n = normalize(vN), e = vW - cameraPosition; if (!gl_FrontFacing) n = -n;
      float d = length(e); vec3 v = -e / d; int k = int(vKind.x + 0.5);
      float px = d * 0.0011 / max(0.25, abs(dot(n, v)));
      // cloth is measured on the body, everything else in the world
      vec3 at = k == 6 || k == 7 ? vP : vW;
      vec3 t = normalize(abs(n.y) > 0.9 ? cross(n, vec3(0.0, 0.0, 1.0)) : cross(vec3(0.0, 1.0, 0.0), n)), b = cross(n, t);
      float step1 = k == 9 ? max(0.02, px * 0.7) : k == 6 ? max(0.002, px * 0.7) : max(0.006, px * 0.7), h = height(k, at, n, px), hx = height(k, at + t * step1, n, px), hy = height(k, at + b * step1, n, px);
      vec2 slope = clamp(vec2(hx - h, hy - h) / step1, -2.2, 2.2);
      vec3 N = normalize(n - t * slope.x - b * slope.y);
      vec2 s = abs(n.x) > abs(n.z) ? vW.zy : vW.xy;

      vec3 alb = vec3(0.5), f0 = vec3(0.04); float rough = 0.85, metal = 0.0, ao = 1.0, inside = 0.0, wrap = 0.0;
      if (k == 0 || k == 1 || k == 2) {
        vec3 c = k == 2 ? courses(vW.xz, 1.55, 2.4) : courses(abs(n.y) > 0.7 ? vW.xz : s, k == 0 ? 1.2 : 0.72, k == 0 ? 2.3 : 1.9);
        float tone = hash(c.yz + 2.0), blot = f3(vW * 0.55), vein = f3(vW * vec3(2.6, 5.0, 2.6));
        alb = mix(vec3(0.31, 0.29, 0.26), vec3(0.50, 0.475, 0.43), blot * 0.55 + tone * 0.25 + vein * 0.2) * (0.88 + 0.24 * n3(vW * 23.0));
        // rain and centuries: dark runs down the walls, dirt in every joint and hollow
        float run = smoothstep(0.42, 0.74, noise(vec2(s.x * 1.7, s.y * 0.05)) * 0.6 + noise(vec2(s.x * 6.0, s.y * 0.16)) * 0.4);
        if (abs(n.y) < 0.6) alb *= mix(vec3(1.0), vec3(0.52, 0.49, 0.45), run * 0.75);
        alb *= 1.0 - 0.5 * c.x * (1.0 - smoothstep(0.03, 0.2, px));
        if (k == 0 && abs(n.y) < 0.7) {
          float r = relief(s), deep = smoothstep(0.02, -0.09, r); ao = 1.0 - 0.55 * deep; alb *= 1.0 - 0.25 * deep;
          // what is left of the gilding
          float gilt = smoothstep(0.50, 0.72, f3(vW * vec3(0.4, 0.13, 0.4) + 9.0) + 0.16 * deep) * smoothstep(0.50, 0.74, n3(vW * 11.0) * 0.45 + n3(vW * 31.0) * 0.35 + 0.22 * deep) * 0.8;
          alb = mix(alb, vec3(0.72, 0.46, 0.17), gilt); metal = gilt * 0.85; rough = mix(0.86, 0.46, gilt);
        }
        if (k == 2) {
          rough = 0.62 + 0.25 * vein;
          // snow blown in from the plain and swept into the joints
          float drift = smoothstep(0.52, 0.66, fbm(vW.xz * vec2(0.42, 0.13)) * 0.8 + 0.2 * n3(vW * 6.0) + 0.16 * smoothstep(2.0, 6.0, vW.x) + 0.10 * c.x);
          alb = mix(alb, vec3(0.80, 0.82, 0.84), drift * 0.85); rough = mix(rough, 0.9, drift);
        } else if (n.y > 0.7) alb = mix(alb, vec3(0.80, 0.82, 0.84), smoothstep(0.45, 0.6, fbm(vW.xz * 1.3)) * 0.7);
        // where walls meet the ground little light gets in
        if (abs(n.y) < 0.6) ao *= 0.62 + 0.38 * smoothstep(0.0, 1.6, vW.y - (vW.x < -8.6 && vW.z < 17.0 && vW.z > -30.0 && vW.y > 2.9 ? 3.0 : 0.0));
        else if (k == 2 && vW.x > -9.0 && vW.x < 6.0 && vW.y < 0.2) ao *= (1.0 - 0.45 * exp(-(5.8 - vW.x) * 1.6)) * (vW.z < 16.2 && vW.z > -22.2 ? 1.0 - 0.5 * exp(-(vW.x + 8.4) * 0.8) : 1.0);
      } else if (k == 3) {
        float r = abs(n.y) > 0.7 ? 0.0 : relief(s), worn = smoothstep(0.50, 0.66, f3(vW * 1.3) * 0.7 + n3(vW * 12.0) * 0.3);
        alb = mix(vec3(0.84, 0.55, 0.20), vec3(0.34, 0.22, 0.12), worn * 0.75); metal = 0.9 - 0.8 * worn; rough = 0.34 + 0.35 * worn + 0.12 * n3(vW * 31.0);
        ao = 1.0 - 0.6 * smoothstep(0.02, -0.08, r); inside = 1.0;
        if (n.y > 0.7) { alb = mix(vec3(0.34, 0.26, 0.18), vec3(0.46, 0.36, 0.25), hash(courses(vW.xz, 1.8, 1.8).yz)); metal = 0.0; rough = 0.30 + 0.25 * n3(vW * 4.0); }
      } else if (k == 4 || k == 9) {
        vec3 rock = k == 9 && n.y > 0.93 ? vec3(0.24, 0.215, 0.19) * (0.7 + 0.6 * n3(vW * 6.0)) : mix(vec3(0.16, 0.145, 0.13), vec3(0.37, 0.335, 0.285), f3(vec3(vW.x * 0.3, vW.y * 1.1 + n3(vW * 0.3) * 3.0, vW.z * 0.3))) * (0.7 + 0.6 * n3(vW * 6.0));
        vec3 snow = vec3(0.66, 0.69, 0.72) * (0.90 + 0.16 * fbm(vW.xz * vec2(0.5, 1.6)));
        float lie = N.y * 0.72 + n.y * 0.28 + (f3(vW * 0.5) - 0.5) * 0.35, on = k == 4 ? smoothstep(0.66, 0.80, lie) : smoothstep(0.60, 0.74, n.y + (f3(vW * 0.4) - 0.5) * 0.2);
        // stones and grit show through where the wind is strongest
        if (k == 9) on *= 1.0 - 0.8 * smoothstep(0.58, 0.72, fbm(vec2(vW.x * 0.035, vW.z * 0.10) + 6.0)) * smoothstep(0.46, 0.66, fbm(mat2(0.8, 0.6, -0.6, 0.8) * vW.xz * vec2(0.9, 2.1)));
        alb = mix(rock, snow, on); rough = mix(0.92, 0.72, on); wrap = 0.18 * on;
        if (k == 4) ao = 0.45 + 0.55 * smoothstep(0.25, 0.60, ridge(vec3(vW.x, vW.y * 0.42, vW.z) * 0.42));
        N = normalize(mix(N, n, k == 4 ? on * 0.35 : 0.0));
      } else if (k == 5) {
        // black iron plates, rust where water runs
        float rust = smoothstep(0.42, 0.66, f3(vec3(vW.x * 0.8, vW.y * 0.09, vW.z * 0.8)) * 0.7 + n3(vW * 3.0) * 0.3);
        alb = mix(vec3(0.075, 0.072, 0.072), vec3(0.25, 0.125, 0.065), rust) * (0.75 + 0.5 * n3(vW * 9.0)); metal = 0.55 * (1.0 - rust); rough = 0.52 + 0.38 * rust;
        ao = 0.6 + 0.4 * smoothstep(0.0, 6.0, vW.y);
      } else if (k == 6) {
        alb = vec3(0.66, 0.565, 0.42) * (0.86 + 0.22 * n3(vP * 30.0)); alb *= mix(vec3(0.62, 0.58, 0.54), vec3(1.0), smoothstep(0.0, 0.28, vP.y + 0.10 * n3(vP * 12.0)));
        rough = 0.95; wrap = 0.22; ao = vUv.x > 1.5 ? 1.0 : 0.55 + 0.45 * vUv.y;
      } else if (k == 7) { alb = vec3(0.33, 0.215, 0.155); rough = 0.6; wrap = 0.15; }
      else if (k == 8) { alb = mix(vec3(0.44, 0.27, 0.13), vec3(0.13, 0.20, 0.16), smoothstep(0.5, 0.7, f3(vW * 3.0)) * 0.7); metal = 0.85; rough = 0.42 + 0.2 * n3(vW * 14.0); }
      f0 = mix(f0, alb, metal); vec3 dif = alb * (1.0 - metal);

      // the sun
      float sh = dot(n, uSun) > -0.15 ? sunsoft(vW, n) : 0.0;
      for (int i = 0; i < 6; i++) if (n.y > 0.4) {
        vec3 q = vW - uWho[i].xyz; vec2 dir = -normalize(uSun.xz); float len = 1.8 * length(uSun.xz) / uSun.y, a = clamp(dot(q.xz, dir) / len, 0.0, 1.0), r = length(q.xz - dir * a * len), w = mix(0.33, 0.13, a), soft = 0.03 + 0.09 * a;
        sh *= 1.0 - uWho[i].w * (1.0 - smoothstep(w - soft, w + soft, r)) * (1.0 - smoothstep(0.3, 0.8, abs(q.y)));
        ao *= 1.0 - 0.45 * uWho[i].w * exp(-dot(q, q) * 4.0);
      }
      vec3 SUNC = vec3(2.55, 2.22, 1.78);
      float nl = clamp((dot(N, uSun) + wrap) / (1.0 + wrap), 0.0, 1.0);
      vec3 o = (dif * nl + ggx(N, v, uSun, f0, rough)) * SUNC * sh;
      // the sky from above, light thrown back by snow and stone from below
      vec3 up = mix(vec3(0.085, 0.080, 0.075), vec3(0.080, 0.130, 0.205), N.y * 0.5 + 0.5) * 1.75;
      up += vec3(0.105, 0.088, 0.066) * clamp(0.55 - 0.65 * N.y, 0.0, 1.0) * (0.35 + 0.65 * clamp(N.x + 0.4, 0.0, 1.0));
      if (inside > 0.5) up = vec3(0.62, 0.34, 0.11) * mix(1.0, 0.16, smoothstep(2.0, 34.0, vW.y)) * (0.75 + 0.25 * N.x);
      else if (vW.x < -21.5 && vW.x > -59.0 && vW.z > -31.0 && vW.z < 23.0) up = vec3(0.50, 0.29, 0.11);
      vec3 R = reflect(-v, N), fr = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - max(dot(N, v), 0.0), 5.0);
      vec3 mirror = inside > 0.5 ? up * (0.6 + 0.9 * smoothstep(0.2, -0.6, R.y)) : mix(up, sky(normalize(vec3(R.x, abs(R.y), R.z)), false) * 1.5, 1.0 - rough);
      o += (dif * up + mirror * fr) * ao;
      // fires fall off with the square of the distance
      for (int i = 0; i < 9; i++) if (uFire[i].w > 0.01) {
        vec3 q = uFire[i].xyz - vW; float r2 = dot(q, q), big = i == 8 ? 90.0 : i == 0 ? 34.0 : 5.0;
        if (r2 > big * 90.0) continue;
        vec3 l = q / sqrt(r2); float flick = 0.90 + 0.10 * noise(vec2(uTime * 7.0, float(i) * 9.0)), fall = big / (r2 + 0.5) * pow(max(0.0, 1.0 - r2 / (big * 90.0)), 2.0);
        o += (dif * clamp((dot(N, l) + 0.15 + wrap) / 1.2, 0.0, 1.0) + ggx(N, v, l, f0, max(rough, 0.3)) * 0.8) * vec3(1.0, 0.44, 0.125) * uFire[i].w * flick * min(fall, 3.0) * ao * 0.75;
      }
      if (k == 9 && sh > 0.2) {
        // single crystals catch the sun
        vec2 c = floor(vW.xz * 42.0); float g = hash(c), a = hash(c + 7.0) * 6.28; vec3 m = normalize(N + vec3(cos(a), 0.0, sin(a)) * 0.55 * hash(c + 3.0));
        o += SUNC * step(0.90, g) * smoothstep(0.985, 1.0, dot(m, normalize(v + uSun))) * (1.0 - smoothstep(6.0, 22.0, d)) * 1.2;
      }
      if (k == 10) {
        float r = distance(vW.xz, vec2(${DRUM.x.toFixed(1)}, ${DRUM.z.toFixed(1)})) + max(0.0, vW.y - 1.0) * 1.3, on = smoothstep(0.0, 0.12, uDone * 1.35 - r / 72.0);
        o = mix(vec3(0.004), vec3(2.3, 0.86, 0.20) * (0.75 + 0.5 * n3(vW * 3.0 + vec3(0.0, uTime * 0.4, 0.0))), on);
      }
      // thin air, a little of it low over the plain
      vec3 far = sky(normalize(vec3(e.x, max(e.y, 0.015 * d), e.z)), false);
      o = mix(o, far * 1.15, inside > 0.5 ? 0.0 : 1.0 - exp(-pow(d / 1500.0, 1.2)));
      gl_FragColor = vec4(film(o), 1.0);
    }`,
});

export const mesh = (g: THREE.BufferGeometry, m: THREE.Material = material) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };

export function buildSky(): THREE.Mesh {
  const m = new THREE.Mesh(skyTriangle(), new THREE.ShaderMaterial({
    depthWrite: false, uniforms: U,
    vertexShader: SKY_VERTEX,
    fragmentShader: `varying vec3 vD; ${COMMON} void main() { vec3 c = film(sky(normalize(vD), true)); gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 1; // behind everything, and only where nothing else is
  return m;
}

/** Fire on a card that always faces you. One unit tall before scaling, rising from its origin. */
export function flame(size: number): THREE.Mesh {
  const m = mesh(new THREE.PlaneGeometry(1.1, 1.5).translate(0, 0.6, 0), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `varying vec2 vP; varying float vS; void main() { vP = position.xy; vec4 c = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[0].xyz); vS = c.x + c.z;
      vec3 r = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); gl_Position = projectionMatrix * viewMatrix * vec4(c.xyz + r * position.x * s + vec3(0.0, position.y * s, 0.0), 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vP; varying float vS; uniform float uTime; ${NOISE}
      void main() {
        float y = vP.y, t = uTime * 1.9 + vS * 3.0;
        float x = vP.x + (fbm(vec2(vP.x * 2.0 + vS, y * 1.9 - t)) - 0.5) * 0.55 * smoothstep(0.0, 0.8, y) + (noise(vec2(t * 0.6, 2.0)) - 0.5) * 0.16 * y;
        float tongues = fbm(vec2(x * 5.5 + vS, y * 2.6 - t * 1.5)), w = 0.25 * pow(max(0.0, 1.0 - y * 0.92), 0.65) * smoothstep(-0.10, 0.12, y) + 1e-3;
        float a = 1.0 - abs(x) / w - max(0.0, y - 0.15) * (1.15 - tongues * 1.7); a = clamp(a, 0.0, 1.0);
        float heat = smoothstep(0.0, 0.75, a) * (1.1 - y * 0.55);
        vec3 c = mix(vec3(0.85, 0.16, 0.02), vec3(1.0, 0.55, 0.11), smoothstep(0.05, 0.40, heat)); c = mix(c, vec3(1.0, 0.92, 0.66), smoothstep(0.42, 0.85, heat));
        float body = smoothstep(0.0, 0.16, a), halo = exp(-dot(vec2(vP.x, y - 0.3), vec2(vP.x, y - 0.3)) * 9.0) * 0.16 * smoothstep(0.55, 0.3, abs(vP.x));
        gl_FragColor = vec4(c * body * 0.96 + vec3(1.0, 0.42, 0.10) * halo, body * 0.62);
      }`,
  }));
  m.scale.setScalar(size);
  m.renderOrder = 3;
  return m;
}
