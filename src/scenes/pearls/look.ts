import * as THREE from 'three';
import { NOISE, SUNLIT, SunMap } from '../shared/sunmap';
import { BEDS, FIRE, START, THOLOS } from './layout';

/**
 * The look: a wood engraving, coloured by hand. Light and dark are nothing but the
 * width of black lines; the colour under them is a flat, pale wash. `ink` rules
 * the lines: they follow whatever coordinate they are given, and keep the same
 * distance on the paper however near or far the thing is, by splitting in two.
 */
const f = (v: number) => v.toFixed(4);
/** The light of the picture comes from the front left, whatever the moon is doing. */
export const KEY = new THREE.Vector3(-0.62, 0.62, 0.48).normalize();
/** Where the moon stands: a little left of the middle, a hand above the sea. */
export const MOON = new THREE.Vector3(-0.285, 0.262, -0.922).normalize();
export const sunMap = new SunMap();

/** Surfaces, as tools/pearls/kinds.py numbers them. */
const K = { rock: 0, marble: 1, bark: 2, leaf: 3, skin: 4, cloth: 5, veil: 6, hair: 7, wood: 8, coral: 9, weed: 10, fish: 11, shell: 12, pearl: 13, ember: 14, cloak: 15 } as const;

export const U = {
  ...sunMap.uniforms,
  uTime: { value: 0 },
  /** 0 clouds before the moon, 1 she sings. */
  uMoon: { value: 1 },
  /** How much of the sky has cleared for good. */
  uClear: { value: 0 },
  uUnder: { value: 0 },
  /** Distance between two lines, in pixels. */
  uPx: { value: 4 },
  uFire: { value: 1 },
  /** Seconds of breath left, as a share. */
  uBreath: { value: 1 },
  uOpen: { value: [0, 0, 0, 0, 0] },
  uBed: { value: BEDS.map(([x, z]) => new THREE.Vector3(x, 0, z)) },
};

export const PAINT = /* glsl */ `
  uniform float uTime, uMoon, uClear, uUnder, uPx, uFire, uBreath, uOpen[5]; uniform vec3 uBed[5];
  ${NOISE} ${SUNLIT}
  const vec3 KEY = vec3(${f(KEY.x)}, ${f(KEY.y)}, ${f(KEY.z)}), MOON = vec3(${f(MOON.x)}, ${f(MOON.y)}, ${f(MOON.z)});
  const vec3 INK = vec3(0.060, 0.066, 0.105), HAZE = vec3(0.335, 0.375, 0.450);
  const vec2 HOME = vec2(${f(START.x)}, ${f(START.z)});
  /** How much of this place is under a line: c runs across the lines, tone 0..1 is how dark it should be. */
  float ink(float c, float tone) {
    float w = clamp(fwidth(c), 1e-6, 1e4), l = -log2(w * uPx), i = floor(l), q = l - i, s = exp2(i), x = c * s, a = w * s * 0.7;
    float h = tone * 0.5, h2 = h * q * 0.5, h1 = h - h2;
    float one = 1.0 - smoothstep(h1 - a, h1 + a, abs(fract(x + 0.5) - 0.5)), two = (1.0 - smoothstep(h2 - a, h2 + a, abs(fract(x) - 0.5))) * min(1.0, h2 / a * 1.6);
    return max(one * min(1.0, h1 / a * 1.6), two);
  }
  /** Lines one way, and across them where it is darkest. */
  float cut(float light, float c, float c2) {
    float tone = clamp(1.0 - light, 0.03, 0.94);
    return max(ink(c, tone), ink(c2, clamp((tone - 0.60) * 1.5, 0.0, 0.5))) * 0.94;
  }
  float pulse(float a) { return 0.85 + 0.15 * sin(uTime * 1.7 + a); }
  /** Light that an open oyster throws on things near it. */
  float shine(vec3 p) { float g = 0.0; for (int i = 0; i < 5; i++) { vec3 d = p - uBed[i]; g += uOpen[i] * 1.1 * exp(-dot(d, d) * (i == 4 ? 0.018 : 0.10)); } return g; }
  /** And what of it is seen in the water between. */
  float halo(vec3 o, vec3 d, float far) {
    float g = 0.0;
    for (int i = 0; i < 5; i++) {
      vec3 b = uBed[i] + vec3(0.0, 0.3, 0.0) - o; float t = dot(b, d);
      if (t < 0.0 || t > far + 1.5) continue;
      vec3 q = b - d * t; float r = length(q), w = 0.35 + t * 0.045, big = i == 4 ? 1.7 : 1.0;
      // straight rays, as an engraver would have them
      float ray = 0.6 + 0.4 * sin(atan(q.y, dot(q, normalize(vec3(-d.z, 0.0, d.x)))) * 14.0 + uTime * 0.3);
      g += uOpen[i] * pulse(float(i)) * (exp(-r * r / (w * w * big)) + 0.5 * ray * exp(-r / (w * 1.5 * big))) * exp(-t * 0.022);
    }
    return g;
  }
  vec3 sky(vec3 d) {
    float el = asin(clamp(d.y, -1.0, 1.0)), h = max(el, 0.0), to = acos(clamp(dot(d, MOON), -1.0, 1.0));
    vec2 q = d.xz / (0.35 + h);
    // long flat banks of cloud, drawn out along the horizon
    float drift = uTime * 0.006, bank = fbm(vec2(d.x * 2.1 + drift + 4.0, el * 11.0 + d.x * 0.8 + 2.0)) * 0.62 + fbm(vec2(d.x * 5.3 + drift * 1.7, el * 27.0 - d.z * 1.5)) * 0.38;
    float lit = smoothstep(0.50, 0.70, bank), near = exp(-to * 2.6);
    float light = 0.33 + 0.10 * (bank - 0.5) + lit * (0.16 + 0.55 * near) * mix(0.30, 1.0, uMoon) + 0.12 * exp(-h * 9.0) + uClear * 0.10;
    light += near * 0.16 * uMoon - (1.0 - uMoon) * 0.11;
    vec3 wash = mix(vec3(0.60, 0.68, 0.82), vec3(0.72, 0.76, 0.82), smoothstep(0.5, 0.0, h));
    wash = mix(wash, vec3(0.99, 0.90, 0.74), clamp(lit * (0.25 + near) * 0.9 + exp(-h * 22.0) * 0.75, 0.0, 1.0));
    // the moon, with a cloud across her lower half, and a whole one in front of her when it is quiet
    float disc = smoothstep(0.0345, 0.0325, to), veil = smoothstep(0.40, 0.56, fbm(vec2(d.x * 26.0 + uTime * 0.01, el * 90.0)) + (MOON.y - d.y) * 9.0 * (1.0 - uClear * 0.8) - 0.02);
    float face = disc * mix(1.0 - 0.75 * veil, 0.0, (1.0 - uMoon) * 0.88);
    wash = mix(wash, vec3(1.0, 0.91, 0.62), face); light = mix(light, 0.97, face);
    light += (exp(-max(to - 0.033, 0.0) * 34.0) * 0.34 + exp(-to * 7.0) * 0.13) * uMoon;
    // the lines swell and sink as if the air had a grain
    float c = el * 62.0 + 1.5 * noise(q * vec2(0.9, 0.9) + 11.0) + 0.8 * noise(vec2(d.x * 7.0 + d.z * 3.0, el * 16.0)) + 0.35 * sin(d.x * 21.0 + el * 30.0);
    vec3 col = mix(wash, INK, ink(c, clamp(1.0 - light, 0.03, 0.92)) * 0.92);
    // stars, left white in the block
    vec2 g = vec2(atan(d.x, -d.z) * 46.0, el * 46.0), id = floor(g); float s = hash(id + 71.0);
    vec2 at = fract(g) - 0.5 - (vec2(hash(id + 3.0), hash(id + 9.0)) - 0.5) * 0.7;
    col = mix(col, vec3(1.0, 0.96, 0.84), step(0.86, s) * smoothstep(0.075 * s, 0.03, length(at)) * uClear * uMoon * smoothstep(0.08, 0.25, el) * (1.0 - lit));
    // behind you there is only the forest
    float wood = 0.10 + 0.10 * noise(vec2(atan(d.x, d.z) * 9.0, 3.0)) + 0.05 * noise(vec2(atan(d.x, d.z) * 41.0, 8.0)), land = smoothstep(-0.25, 0.1, d.z + max(d.x, 0.0) * 0.6);
    float tree = step(el, wood * land - 0.04 * (1.0 - land) - 0.02);
    return mix(col, mix(vec3(0.34, 0.47, 0.42), INK, ink(d.x * 40.0 + d.z * 31.0 + el * 50.0, 0.74) * 0.9), tree);
  }
  /** Looking through water. */
  vec3 deep(vec3 o, vec3 d, float far) {
    float el = asin(clamp(d.y, -1.0, 1.0)), down = clamp(-o.y / 26.0, 0.0, 1.0);
    vec3 wash = mix(vec3(0.20, 0.36, 0.44), vec3(0.42, 0.68, 0.66), smoothstep(-0.7, 0.9, el) * (1.0 - 0.55 * down));
    float a = atan(d.x - MOON.x * 0.4, -d.z), shaft = smoothstep(0.45, 0.80, noise(vec2(a * 7.0 + el * 2.2 * MOON.x + uTime * 0.05, 2.0)) * 0.6 + noise(vec2(a * 19.0 + el * 5.0 * MOON.x - uTime * 0.07, 7.0)) * 0.4);
    float light = 0.20 + 0.30 * smoothstep(-0.5, 1.2, el) + shaft * uMoon * 0.34 * smoothstep(-0.5, 0.6, el) * (1.0 - 0.7 * down) - 0.10 * (1.0 - uMoon) - 0.10 * down;
    float g = halo(o, d, far);
    wash = mix(wash, vec3(1.0, 0.95, 0.80), clamp(g * 1.2, 0.0, 1.0));
    return mix(wash, INK, ink(el * 46.0 + 1.1 * noise(vec2(a * 3.0, el * 5.0 + uTime * 0.1)), clamp(1.0 - light - g, 0.0, 0.93)) * 0.92);
  }
  /** Everything between the eye and a thing at w. */
  vec3 air(vec3 col, vec3 w) {
    vec3 e = w - cameraPosition; float d = length(e); e /= d;
    if (uUnder > 0.5) {
      // in the air under the dome one sees clearly
      float clear = length(cameraPosition.xz - vec2(${f(THOLOS.x)}, ${f(THOLOS.z)})) < 3.4 && cameraPosition.y > ${f(THOLOS.air)} && cameraPosition.y < -3.0 ? 0.25 : 1.0;
      return mix(col, deep(cameraPosition, e, d), 1.0 - exp(-pow(d * mix(0.060, 0.043, uMoon) * clear, 1.35)));
    }
    if (w.y < 0.0) col = mix(col, vec3(0.13, 0.21, 0.25), 1.0 - exp(w.y * 0.42));
    return mix(col, HAZE, (1.0 - exp(-d * 0.0062)) * 0.85);
  }
  /** Net of light on the sea floor. */
  float net(vec2 p) {
    vec2 q = p * 0.75 + vec2(noise(p * 0.9 + uTime * 0.22), noise(p * 0.9 - uTime * 0.19 + 9.0)) * 1.7; float a = abs(noise(q + uTime * 0.07) - 0.5), b = abs(noise(q * 1.7 - uTime * 0.09 + 4.0) - 0.5);
    return smoothstep(0.075, 0.0, min(a, b * 1.2));
  }
  float warm(vec3 p) { vec3 d = p - vec3(${f(FIRE.x)}, ${f(FIRE.y + 0.45)}, ${f(FIRE.z)}); return uFire * exp(-dot(d, d) * 0.13); }
`;

const DRESS = /* glsl */ `
  attribute vec4 aFace, aCol;
  uniform float uTime, uMoon;
  varying vec3 vW, vN, vP; varying vec2 vUv; varying vec4 vCol; flat varying int vKind;
`;

export const material = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    ${DRESS}
    void main() {
      mat4 m = modelMatrix; vKind = int(aFace.z + 0.5); vCol = aCol; vUv = uv; vP = position; float who = 0.0;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix; who = float(gl_InstanceID) * 1.7;
      #endif
      vec4 w = m * vec4(position, 1.0);
      vN = mat3(m) * normal;
      float t = uTime, gust = 0.65 + 0.35 * sin(t * 0.43) * sin(t * 0.71 + 1.0);
      if (vKind == ${K.veil}) {
        float a = uv.y * uv.y * 0.9 + uv.y * 0.1, p = t * 2.6 - uv.x * 7.0;
        w.x -= a * (0.16 * gust + 0.09 * sin(p + uv.y * 3.0)); w.z += a * (0.15 * sin(p * 1.3 + uv.y * 4.0) - 0.10 * gust); w.y += a * (0.10 * gust + 0.06 * sin(p * 0.9 + 1.0));
        vN += vec3(cos(p + uv.y * 3.0), 0.0, cos(p * 1.3 + uv.y * 4.0)) * 0.35 * uv.y * length(vN);
      } else if (vKind == ${K.leaf}) {
        float a = uv.y * uv.y;
        w.xyz += vec3(sin(t * 0.9 + w.x * 0.5 + who), 0.5 * sin(t * 1.7 + w.z + who), cos(t * 0.8 + w.z * 0.6 + who)) * 0.10 * a * gust;
      } else if (vKind == ${K.weed}) {
        float a = uv.y * uv.y * 0.55;
        w.xz += (vec2(sin(t * 0.8 + w.x * 0.35 + uv.y * 2.0), cos(t * 0.63 + w.z * 0.4 + uv.y * 2.4)) + (1.0 - uMoon) * vec2(-0.8, 0.4)) * a;
      }
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN, vP; varying vec2 vUv; varying vec4 vCol; flat varying int vKind;
    ${PAINT}
    void main() {
      vec3 n = normalize(vN), e = normalize(cameraPosition - vW);
      if (!gl_FrontFacing) n = -n;
      float open = vCol.a, face = max(dot(n, KEY), 0.0), dry = smoothstep(-0.3, 0.1, vW.y), s = sunlit(vW, n);
      float edge = pow(1.0 - abs(dot(n, e)), 3.0);
      float light = (0.17 + 0.13 * n.y + face * mix(0.30, 0.62 * s + 0.04, dry) * mix(0.62, 1.0, uMoon)) * mix(0.45, 1.0, open) + 0.05 * uClear;
      vec3 wash = clamp(vCol.rgb, 0.0, 1.1) * vec3(0.97, 0.99, 1.03);
      float c, c2;
      if (vKind == ${K.rock}) { float b = fbm(vW.xz * 1.1 + vW.y * 0.6); c = vW.y * 6.0 + vW.x * 2.2 + b * 4.5; c2 = (vW.x - vW.y * 1.2 + vW.z) * 5.0 + b * 3.0; light *= 0.72 + 0.56 * fbm(vW.xz * 3.1 + vW.y * 2.3); wash = mix(wash, vec3(0.50, 0.60, 0.42), smoothstep(0.5, 0.75, b) * 0.5 * smoothstep(-0.2, 0.6, n.y)); }
      else if (vKind == ${K.marble}) { c = abs(n.y) > 0.75 ? vW.z * 7.0 : vW.y * 7.0; c2 = (vW.x + vW.z * 0.9) * 7.0; light = light * 1.22 + 0.06; light *= 0.84 + 0.32 * fbm(vec2(vW.x + vW.z, vW.y * 0.35) * 1.9); }
      else if (vKind == ${K.bark}) { c = vW.y * 11.0 + noise(vW.xz * 9.0 + vW.y) * 1.2; c2 = (vW.x + vW.z) * 30.0; light *= 0.85; }
      else if (vKind == ${K.leaf}) { c = dot(vW, vec3(6.0, 8.0, 4.0)) + vUv.x * 2.0; c2 = dot(vW, vec3(-7.0, 4.0, 6.0)); light = light * 0.95 + 0.05 * gl_FragCoord.w; }
      else if (vKind == ${K.cloth}) { c = vUv.x * 90.0; c2 = vP.y * 30.0 + vUv.x * 9.0; light *= 1.15; }
      else if (vKind == ${K.veil}) { c = vUv.x * 70.0 + vUv.y * 9.0; c2 = vP.y * 26.0; light = 0.30 + 0.62 * abs(dot(n, KEY)) + 0.10 * uMoon; }
      else if (vKind == ${K.weed}) { c = vW.y * 9.0 + vW.x * 4.0; c2 = vW.x * 20.0; light = 0.36 + 0.2 * uMoon; }
      else if (vKind == ${K.fish}) { c = vP.z * 90.0 + vP.y * 40.0; c2 = vP.y * 90.0; light = 0.40 + 0.5 * smoothstep(0.03, -0.05, vP.y) + 0.25 * uMoon; }
      else if (vKind == ${K.shell}) { c = length(vP.xz) * 40.0; c2 = vP.x * 40.0; light = light * 1.2 + 0.05; }
      else if (vKind == ${K.wood}) { c = vW.y * 30.0 + vW.x * 3.0; c2 = (vW.x + vW.z) * 20.0; light = light * 1.1 + 0.10; }
      else { c = vP.y * 44.0 + vP.x * 13.0 + 1.5 * noise(vP.xy * 7.0 + vP.z * 5.0); c2 = (vP.x - vP.y * 0.4 + vP.z) * 40.0; if (vKind == ${K.skin}) light = light * 1.25 + 0.20; if (vKind == ${K.hair}) { c = vP.x * 70.0 + vP.y * 12.0; light *= 0.8; } }
      if (vW.y < 0.1) {
        float below = clamp(-vW.y / 24.0, 0.0, 1.0);
        light *= mix(1.0, 0.72, below); light += net(vW.xz + vW.y * 0.5) * 0.24 * uMoon * max(n.y, 0.0) * (1.0 - below) * smoothstep(0.0, -0.6, vW.y);
        wash = mix(wash, wash * vec3(0.62, 0.92, 0.94), smoothstep(0.0, -3.0, vW.y));
        float g = shine(vW); light += g * 0.8; wash = mix(wash, vec3(1.0, 0.95, 0.82), min(g * 0.6, 0.7));
      }
      float fire = warm(vW) * (0.35 + 0.65 * max(0.0, dot(n, normalize(vec3(${f(FIRE.x)}, ${f(FIRE.y + 0.5)}, ${f(FIRE.z)}) - vW))));
      light += fire * 0.50; wash = mix(wash, wash * vec3(1.25, 0.86, 0.60), min(fire * 1.3, 0.8));
      light -= edge * 0.34 * step(float(vKind), 20.0) * (vKind == ${K.leaf} ? 0.2 : 1.0);
      vec3 col = mix(wash, INK, cut(light, c, c2));
      if (vKind == ${K.pearl}) { vec3 h = normalize(KEY + e); col = mix(vec3(0.74, 0.76, 0.84), vec3(1.0, 0.97, 0.90), smoothstep(-0.4, 0.5, dot(n, normalize(KEY + vec3(0.0, 0.5, 0.0))))) + pow(max(dot(n, h), 0.0), 50.0); col = mix(col, vec3(1.0, 0.86, 0.82), edge * 0.5); }
      if (vKind == ${K.ember}) col = vCol.rgb * (0.95 + 0.25 * sin(uTime * 7.0 + vW.x * 9.0) * sin(uTime * 11.0));
      gl_FragColor = vec4(air(col, vW), 1.0);
    }`,
});

/** Sand, from the top of the beach to the bottom of the bay. */
export const landMaterial = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: 'varying vec3 vW, vN; void main() { vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN; ${PAINT}
    void main() {
      vec3 n = normalize(vN); float wet = smoothstep(0.16, 0.02, vW.y), sea = smoothstep(0.05, -0.5, vW.y);
      // seen from where you start, the lines of the sand lie level
      float c = length(vW.xz - HOME - vec2(0.0, 9.0)) * 7.0 + 1.6 * noise(vW.xz * vec2(0.7, 1.6)) + vW.y * 9.0, c2 = (vW.x * 0.8 + vW.z) * 6.0;
      float mark = smoothstep(0.60, 0.70, noise(vW.xz * vec2(1.5, 4.6) + 3.0) * 0.7 + noise(vW.xz * vec2(4.1, 11.0)) * 0.3), lump = fbm(vW.xz * 0.55);
      float s = sunlit(vW, n), light = 0.28 + 0.36 * max(dot(n, KEY), 0.0) * (0.25 + 0.75 * s) * mix(0.62, 1.0, uMoon) + 0.34 * (lump - 0.5) - mark * 0.30 - wet * 0.14 + uClear * 0.05;
      vec3 wash = mix(vec3(0.84, 0.71, 0.55), vec3(0.76, 0.66, 0.52), lump);
      float grass = smoothstep(0.1, 0.8, max((vW.x - 5.5) * 0.35, (vW.z - 15.0) * 0.5) + (lump - 0.5) * 2.0) * (1.0 - wet);
      wash = mix(wash, vec3(0.42, 0.54, 0.38), grass); light -= grass * 0.12 * (0.4 + noise(vW.xz * 9.0));
      if (sea > 0.0) {
        float below = clamp(-vW.y / 24.0, 0.0, 1.0), rip = sin(vW.x * 2.2 + vW.z * 5.1 + 3.0 * noise(vW.xz * 0.6));
        light = mix(light, 0.33 + 0.10 * rip * (1.0 - below) + 0.30 * (lump - 0.5) + net(vW.xz) * 0.34 * uMoon * (1.0 - below * 0.9) - 0.12 * below - 0.10 * (1.0 - uMoon), sea);
        wash = mix(wash, mix(vec3(0.62, 0.76, 0.66), vec3(0.42, 0.56, 0.62), below), sea);
        light -= 0.35 * smoothstep(0.85, 0.5, n.y);
        float g = shine(vW); light += g * 0.55; wash = mix(wash, vec3(1.0, 0.95, 0.82), min(g * 0.6, 0.7));
      }
      float fire = warm(vW); light += fire * 0.45; wash = mix(wash, wash * vec3(1.25, 0.84, 0.56), min(fire * 1.4, 0.8));
      gl_FragColor = vec4(air(mix(wash, INK, cut(light, c, c2)), vW), 1.0);
    }`,
});

/** The sea, from both sides. aDeep: height of the sand below. */
export const seaMaterial = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  vertexShader: 'attribute float aDeep; varying vec3 vW; varying float vDeep; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vDeep = aDeep; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: /* glsl */ `
    varying vec3 vW; varying float vDeep; ${PAINT}
    void main() {
      vec3 e = vW - cameraPosition; float d = length(e); e /= d;
      float rough = mix(1.5, 0.8, uMoon), t = uTime;
      vec2 p = vW.xz; float n = noise(p * vec2(0.35, 1.1) + vec2(t * 0.16, t * 0.42)) * 0.6 + noise(p * vec2(1.3, 3.7) - vec2(t * 0.25, -t * 0.7)) * 0.4;
      if (cameraPosition.y < vW.y) {
        // from below: a bright, broken ceiling
        float b = noise(p * 0.8 + t * 0.3) * 0.5 + noise(p * 2.3 - t * 0.4) * 0.5, to = max(dot(normalize(vec3(e.x, e.y * 1.3, e.z)), normalize(vec3(MOON.x, 0.9, MOON.z))), 0.0);
        float light = 0.24 + 0.34 * smoothstep(0.4, 0.75, b) * mix(0.35, 1.0, uMoon) + pow(to, 9.0) * 0.55 * uMoon;
        vec3 wash = mix(vec3(0.42, 0.66, 0.66), vec3(0.93, 0.95, 0.82), pow(to, 7.0) * uMoon);
        vec3 col = mix(wash, INK, ink(length(p - cameraPosition.xz) * 3.0 + b * 2.5 * rough, clamp(1.0 - light, 0.04, 0.9)) * 0.92);
        gl_FragColor = vec4(air(col, vW), 0.96);
        return;
      }
      float az = atan(e.x, -e.z) - atan(MOON.x, -MOON.z), path = exp(-az * az / 0.020) * smoothstep(0.50, 0.72, n + 0.18 * exp(-az * az / 0.004)) * uMoon * smoothstep(0.35, 0.0, -e.y) * (1.0 - uUnder);
      float light = 0.33 + 0.55 * (n - 0.5) * rough + path * 0.75 - 0.09 * (1.0 - uMoon) + 0.10 * smoothstep(30.0, 300.0, d) + uClear * 0.05;
      vec3 wash = mix(vec3(0.50, 0.68, 0.62), vec3(0.60, 0.72, 0.72), smoothstep(20.0, 140.0, d));
      wash = mix(wash, vec3(1.0, 0.93, 0.76), clamp(path, 0.0, 1.0) + 0.75 * smoothstep(260.0, 1200.0, d));
      // surf: two thin white lines that come and go
      float in_ = -vDeep, surf = smoothstep(0.10, 0.02, abs(in_ - 0.10 - 0.08 * sin(t * 0.55 + p.x * 0.25) - 0.05 * n)) + 0.6 * smoothstep(0.07, 0.01, abs(in_ - 0.42 - 0.12 * sin(t * 0.5 + 1.3 + p.x * 0.2)));
      light += surf; wash = mix(wash, vec3(0.97, 0.95, 0.88), min(surf, 1.0));
      // open oysters are seen from above as well
      float g = 0.0;
      for (int i = 0; i < 5; i++) { vec3 b = uBed[i] - cameraPosition; vec3 a = b - e * dot(b, e); vec2 o = p - uBed[i].xz; g += uOpen[i] * pulse(float(i)) * (0.75 * exp(-dot(o, o) * 0.12) + 0.8 * exp(-dot(a, a) * 0.5)) * (0.55 + 0.45 * sin(length(o) * 5.0 - t * 2.2)); }
      light += g; wash = mix(wash, vec3(1.0, 0.95, 0.80), clamp(g * 1.3, 0.0, 1.0));
      float fire = warm(vec3(vW.x, 0.8, vW.z)); light += fire * 0.5 * n; wash = mix(wash, vec3(1.0, 0.72, 0.42), min(fire * 1.5, 0.8) * n);
      float c = length(p - HOME) * 2.4 + 2.2 * n * rough, k = ink(c, clamp(1.0 - light, 0.03, 0.92)) * 0.92;
      float a = mix(0.99, 0.42, smoothstep(0.10, 0.80, -e.y)) * smoothstep(0.0, 0.10, in_);
      gl_FragColor = vec4(mix(mix(wash, INK, k), HAZE, (1.0 - exp(-d * 0.0030)) * 0.45), max(a, k * 0.55 * step(0.03, in_)) );
    }`,
});

export function skyMesh(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }',
    fragmentShader: `varying vec3 vD; ${PAINT} void main() { vec3 d = normalize(vD); gl_FragColor = vec4(uUnder > 0.5 ? deep(cameraPosition, d, 200.0) : sky(d), 1.0); }`,
  }));
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

/** The fire: three leaves of flame, cut in lines like everything else. */
export function flames(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(1.0, 1.25, 1, 1).translate(0, 0.56, 0);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; vec4 o = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 up = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0); o.xyz += vec3(1.0, 0.0, 0.0) * position.x + up * position.y; gl_Position = projectionMatrix * o; }',
    fragmentShader: /* glsl */ `varying vec2 vUv; ${PAINT}
      void main() {
        vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y); float t = uTime * 1.6;
        p.x += (noise(vec2(p.y * 2.4 - t, 3.0)) - 0.5) * p.y * 1.1;
        float tongue = 0.55 + 0.45 * noise(vec2(p.x * 4.0 + 5.0, t * 1.3)), w = 0.62 * sqrt(max(p.y, 0.0) + 0.04) * (1.0 - p.y / tongue * 0.98);
        float in_ = w - abs(p.x); if (in_ < 0.0) discard;
        vec3 c = mix(vec3(0.86, 0.26, 0.08), vec3(1.0, 0.74, 0.22), smoothstep(0.02, 0.26, in_)); c = mix(c, vec3(1.0, 0.95, 0.70), smoothstep(0.22, 0.44, in_));
        gl_FragColor = vec4(mix(c, vec3(0.34, 0.08, 0.05), ink(p.x * 9.0 + p.y * 3.0, 0.22 + 0.5 * smoothstep(0.12, 0.0, in_)) * 0.8), 1.0);
      }`,
  }));
}

/** As breath runs out, black lines close in from the edge of the picture. */
export function narrowing(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vP; ${PAINT}
      void main() {
        float low = 1.0 - smoothstep(0.0, 0.55, uBreath), r = length(vP * vec2(0.95, 1.0)), beat = 0.05 * low * sin(uTime * (4.0 + 5.0 * low));
        float tone = smoothstep(0.35, 1.0, (r + beat - mix(1.25, 0.22, low)) * 1.2 + 0.35);
        if (tone < 0.01) discard;
        gl_FragColor = vec4(INK, ink(atan(vP.y, vP.x) * 24.0, tone * 1.1) * 0.95);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 50;
  return m;
}
