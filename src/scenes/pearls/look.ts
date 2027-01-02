import * as THREE from 'three';
import { rng } from '../../core/noise';
import { SUNLIT, SunMap } from '../shared/sunmap';
import { BEDS, FIRE, THOLOS } from './layout';

/**
 * The look: an old painting of a stage, in oil, under yellowed varnish. Warm light
 * from the front left, cool sky in the shade, umber where neither reaches. Colours are
 * added up as light (squared), and `finish` turns the sum into pigment: blacks are
 * brown, whites are cream. The brush itself is the `oil` pass in core/retro.ts.
 */
const f = (v: number) => v.toFixed(4);
/** The light of the picture comes from the front left, whatever the moon is doing. */
export const KEY = new THREE.Vector3(-0.62, 0.62, 0.48).normalize();
/** Where the moon stands: a little left of the middle, a hand above the sea. */
export const MOON = new THREE.Vector3(-0.285, 0.262, -0.922).normalize();
export const sunMap = new SunMap();

/** Surfaces, as tools/pearls/kinds.py numbers them. */
const K = { rock: 0, marble: 1, bark: 2, leaf: 3, skin: 4, cloth: 5, veil: 6, hair: 7, wood: 8, coral: 9, weed: 10, fish: 11, shell: 12, pearl: 13, ember: 14, cloak: 15 } as const;

/** 256 x 256 random numbers; each texel also holds its three neighbours, so that smooth noise costs one look. */
function grains(): THREE.DataTexture {
  const n = 256, r = rng(8), v = Uint8Array.from({ length: n * n }, () => r() * 256), d = new Uint8Array(n * n * 4), at = (x: number, y: number) => v[(y % n) * n + (x % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d.set([at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)], (y * n + x) * 4);
  const t = new THREE.DataTexture(d, n, n); t.needsUpdate = true; return t;
}

export const U = {
  ...sunMap.uniforms,
  tGrain: { value: grains() },
  uTime: { value: 0 },
  /** 0 clouds before the moon, 1 she sings. */
  uMoon: { value: 1 },
  /** How much of the sky has cleared for good. */
  uClear: { value: 0 },
  uUnder: { value: 0 },
  uFire: { value: 1 },
  /** Seconds of breath left, as a share. */
  uBreath: { value: 1 },
  uOpen: { value: [0, 0, 0, 0, 0] },
  uBed: { value: BEDS.map(([x, z]) => new THREE.Vector3(x, 0, z)) },
};

export const PAINT = /* glsl */ `
  uniform float uTime, uMoon, uClear, uUnder, uFire, uBreath, uOpen[5]; uniform vec3 uBed[5];
  uniform sampler2D tGrain;
  float hash(vec2 p) { return texelFetch(tGrain, ivec2(floor(p + 0.5)) & 255, 0).r; }
  float noise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec4 c = texelFetch(tGrain, ivec2(i) & 255, 0); return mix(mix(c.r, c.g, f.x), mix(c.b, c.a, f.x), f.y); }
  float fbm(vec2 p) { return noise(p) * 0.52 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.14 + noise(p * 8.3 + 1.9) * 0.07; }
  ${SUNLIT}
  const vec3 KEY = vec3(${f(KEY.x)}, ${f(KEY.y)}, ${f(KEY.z)}), MOON = vec3(${f(MOON.x)}, ${f(MOON.y)}, ${f(MOON.z)});
  /** Light to pigment. */
  vec3 finish(vec3 l) {
    l = max(l, 0.0); l = l * (1.0 + l * 0.10) / (1.0 + l * 0.72); vec3 c = sqrt(l); float g = dot(c, vec3(0.3, 0.55, 0.15));
    c = mix(vec3(g), c, 0.86); c = mix(c, c * c * (3.0 - 2.0 * c), 0.52);
    return vec3(0.034, 0.029, 0.028) + max(c, 0.0) * vec3(1.0, 0.955, 0.870);
  }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); ivec2 a = ivec2(i.xy) + int(i.z) * ivec2(37, 17);
    vec4 c = mix(texelFetch(tGrain, a & 255, 0), texelFetch(tGrain, (a + ivec2(37, 17)) & 255, 0), f.z); return mix(mix(c.r, c.g, f.x), mix(c.b, c.a, f.x), f.y);
  }
  float fbm3(vec3 p) { return noise3(p) * 0.50 + noise3(p * 2.1 + 5.0) * 0.27 + noise3(p * 4.3 + 9.0) * 0.15 + noise3(p * 8.9 + 2.0) * 0.08; }
  /** A surface that is h metres higher here: leans the normal. */
  vec3 bump(vec3 n, vec3 w, float h) {
    vec3 x = dFdx(w), y = dFdy(w), a = cross(y, n), b = cross(n, x); float d = dot(x, a);
    vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(d) * n - g);
  }
  /** A shadow with a soft edge. */
  float shade(vec3 w, vec3 n) { return (sunlit(w, n) * 2.0 + sunlit(w + vec3(0.07, 0.02, 0.03), n) + sunlit(w - vec3(0.05, 0.03, 0.06), n) + sunlit(w + vec3(-0.03, 0.06, 0.07), n)) * 0.2; }
  const vec3 LAMP = vec3(1.82, 1.60, 1.24);
  /** What falls on a surface: the lamp of the stage, the sky, and brown light off the ground. */
  vec3 fall(vec3 n, float s, float open) { return LAMP * max(dot(n, KEY), 0.0) * s * mix(0.42, 1.0, uMoon) + mix(vec3(0.085, 0.064, 0.047), vec3(0.135, 0.172, 0.240), n.y * 0.5 + 0.5) * open * (1.15 + 0.35 * uClear); }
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
      float ray = 0.6 + 0.4 * sin(atan(q.y, dot(q, normalize(vec3(-d.z, 0.0, d.x)))) * 9.0 + uTime * 0.3);
      g += uOpen[i] * pulse(float(i)) * (exp(-r * r / (w * w * big)) + 0.5 * ray * exp(-r / (w * 1.5 * big))) * exp(-t * 0.022);
    }
    return g;
  }
  /** Banks of cloud, on a flat sheet high above and drawn out along the horizon. */
  float bank(vec2 q) { vec2 w = vec2(noise(q * 0.9 + 3.0), noise(q * 0.9 + 17.0)) - 0.5; return fbm(q * vec2(0.55, 1.5) + w * 1.3); }
  vec3 sky(vec3 d) {
    float h = max(d.y, 0.0), to = acos(clamp(dot(d, MOON), -1.0, 1.0)), near = exp(-to * 2.3);
    vec2 q = d.xz / (0.16 + h) + vec2(uTime * 0.006, 0.0), m = normalize(MOON.xz);
    float b = bank(q), behind = bank(q + m * 0.42), fine = fbm(q * vec2(2.6, 9.0) + b * 4.0);
    float thick = smoothstep(0.36, 0.60, b + (fine - 0.5) * 0.34), edge = smoothstep(-0.03, 0.17, b - behind + (fine - 0.5) * 0.26);
    // slate above, paler and then warm over the sea
    vec3 col = mix(vec3(0.060, 0.090, 0.155), vec3(0.160, 0.195, 0.260), exp(-h * 4.5)); col += vec3(0.30, 0.21, 0.12) * exp(-h * 26.0) * smoothstep(0.5, -0.6, d.z);
    col += vec3(0.17, 0.19, 0.20) * near * uMoon + vec3(0.05, 0.07, 0.11) * uClear;
    vec3 cloud = mix(vec3(0.036, 0.044, 0.066), vec3(0.105, 0.120, 0.155), fine) + vec3(0.78, 0.64, 0.45) * edge * (0.13 + 1.05 * near * mix(0.15, 1.0, uMoon)) * (0.55 + 0.9 * fine);
    col = mix(col, cloud, thick * (0.88 - 0.45 * uClear));
    // stars, where it has cleared
    vec2 g = vec2(atan(d.x, -d.z) * 46.0, h * 46.0), id = floor(g); float s = hash(id + 71.0); vec2 at = fract(g) - 0.5 - (vec2(hash(id + 3.0), hash(id + 9.0)) - 0.5) * 0.7;
    col += vec3(1.0, 0.92, 0.75) * step(0.86, s) * smoothstep(0.09 * s, 0.0, length(at)) * uClear * uMoon * smoothstep(0.08, 0.25, h) * (1.0 - thick);
    // the moon, with a cloud across her lower half, and a whole one in front of her when it is quiet
    float disc = smoothstep(0.0345, 0.0315, to), veil = smoothstep(0.30, 0.52, fbm(vec2(d.x * 20.0 + uTime * 0.01, d.y * 46.0)) + (MOON.y - d.y) * 9.0 * (1.0 - uClear * 0.8) - 0.02);
    float face = disc * mix(1.0 - 0.80 * veil, 0.0, (1.0 - uMoon) * 0.88);
    col = mix(col, vec3(2.9, 2.25, 1.15) * (0.80 + 0.35 * noise(vec2(d.x, d.y) * 70.0)), face);
    col += vec3(1.0, 0.80, 0.48) * (exp(-max(to - 0.033, 0.0) * 30.0) * 0.34 + exp(-to * 7.0) * 0.12) * uMoon;
    // behind you there is only the forest, soft against the sky
    float az = atan(d.x, d.z), leaf = noise(vec2(az * 90.0, d.y * 90.0)), wood = 0.07 + 0.11 * noise(vec2(az * 7.0, 3.0)) + 0.045 * noise(vec2(az * 26.0, 8.0)) + 0.030 * noise(vec2(az * 71.0, 5.0)) + 0.022 * leaf, land = smoothstep(-0.25, 0.1, d.z + max(d.x, 0.0) * 0.6);
    return mix(col, mix(vec3(0.020, 0.032, 0.030), vec3(0.060, 0.088, 0.075), leaf * smoothstep(-0.05, 0.14, d.y)), smoothstep(0.008, -0.004, d.y - (wood * land - 0.04 * (1.0 - land) - 0.02)));
  }
  /** Looking through water. */
  vec3 deep(vec3 o, vec3 d, float far) {
    float el = d.y, down = clamp(-o.y / 26.0, 0.0, 1.0);
    vec3 col = mix(vec3(0.010, 0.030, 0.046), vec3(0.060, 0.175, 0.185), smoothstep(-0.7, 0.35, el) * (1.0 - 0.62 * down)); col += vec3(0.10, 0.21, 0.18) * smoothstep(0.1, 1.0, el) * (1.0 - 0.6 * down) * mix(0.35, 1.0, uMoon);
    float a = atan(d.x - MOON.x * 0.4, -d.z), shaft = smoothstep(0.40, 0.85, noise(vec2(a * 7.0 + el * 2.2 * MOON.x + uTime * 0.05, 2.0)) * 0.6 + noise(vec2(a * 19.0 + el * 5.0 * MOON.x - uTime * 0.07, 7.0)) * 0.4);
    col += vec3(0.20, 0.27, 0.20) * shaft * uMoon * smoothstep(-0.45, 0.6, el) * (1.0 - 0.7 * down);
    col *= (0.86 + 0.28 * noise(vec2(a * 5.0, el * 9.0 + uTime * 0.05))) * mix(0.62, 1.0, uMoon);
    return col + vec3(0.95, 0.80, 0.50) * halo(o, d, far) * 0.75;
  }
  const vec3 HAZE = vec3(0.135, 0.160, 0.195);
  /** Everything between the eye and a thing at w. */
  vec3 air(vec3 col, vec3 w) {
    vec3 e = w - cameraPosition; float d = length(e); e /= d;
    if (uUnder > 0.5) {
      // in the air under the dome one sees clearly
      float clear = length(cameraPosition.xz - vec2(${f(THOLOS.x)}, ${f(THOLOS.z)})) < 3.4 && cameraPosition.y > ${f(THOLOS.air)} && cameraPosition.y < -3.0 ? 0.25 : 1.0;
      return mix(col, deep(cameraPosition, e, d), 1.0 - exp(-pow(d * mix(0.060, 0.043, uMoon) * clear, 1.35)));
    }
    if (w.y < 0.0) col = mix(col, vec3(0.014, 0.040, 0.046), 1.0 - exp(w.y * 0.55));
    return mix(col, HAZE, (1.0 - exp(-d * 0.0062)) * 0.85);
  }
  /** Net of light on the sea floor. */
  float net(vec2 p) {
    vec2 q = p * 0.75 + vec2(noise(p * 0.9 + uTime * 0.22), noise(p * 0.9 - uTime * 0.19 + 9.0)) * 1.7; float a = abs(noise(q + uTime * 0.07) - 0.5), b = abs(noise(q * 1.7 - uTime * 0.09 + 4.0) - 0.5);
    float k = min(a, b * 1.2); return smoothstep(0.22, 0.0, k) * 0.38 + smoothstep(0.060, 0.0, k) * 0.34;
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
      vec3 a = clamp(vCol.rgb, 0.0, 1.1); a *= a; float open = vCol.a, gloss = 0.0, dry = smoothstep(-0.3, 0.1, vW.y), thin = 0.0;
      // dabs of a neighbouring colour, as from a brush that was not quite clean
      float dab = noise3(vP * 5.0 + float(vKind) * 7.0), fine = noise3(vP * 23.0);
      if (vKind == ${K.rock}) {
        float b = fbm3(vW * 0.9), c = fbm3(vW * vec3(2.6, 3.8, 2.6) + 4.0), crack = smoothstep(0.050, 0.0, abs(noise3(vW * vec3(1.9, 1.1, 1.9) + c * 0.9) - 0.5)) * smoothstep(0.35, 0.65, b), grit = noise3(vW * 17.0) * 0.6 + noise3(vW * 41.0) * 0.4;
        n = bump(n, vW, c * 0.30 + b * 0.35 - crack * 0.05 + grit * 0.022); a = mix(vec3(0.10, 0.075, 0.047), vec3(0.42, 0.30, 0.18), smoothstep(0.28, 0.72, c + (grit - 0.5) * 0.34)); a = mix(a, vec3(0.115, 0.135, 0.060), smoothstep(0.42, 0.62, b) * smoothstep(-0.25, 0.7, n.y) * 0.85); a *= (1.0 - crack * 0.60) * (0.72 + 0.56 * grit); open *= 0.45 + 0.9 * c;
      } else if (vKind == ${K.marble}) {
        float c = fbm3(vW * vec3(1.6, 0.5, 1.6)), g = fbm3(vW * 5.0); n = bump(n, vW, g * 0.035); a *= mix(vec3(0.46, 0.38, 0.29), vec3(1.0, 0.95, 0.88), smoothstep(0.22, 0.66, c * 0.55 + g * 0.45)); gloss = 0.05;
      } else if (vKind == ${K.bark}) { float c = noise3(vW * vec3(34.0, 9.0, 34.0)); n = bump(n, vW, c * 0.018 + 0.012 * sin(vW.y * 42.0 + c * 3.0)); a *= vec3(0.62, 0.55, 0.48) * (0.45 + c); }
      else if (vKind == ${K.leaf}) { a = mix(a * vec3(0.34, 0.42, 0.40), a * vec3(0.82, 0.76, 0.50), dab * vUv.y) * (0.35 + 0.85 * fine); thin = 0.26; gloss = 0.10; }
      else if (vKind == ${K.cloth}) { float c = mix(0.5, noise(vec2(vUv.x * 46.0, vP.y * 5.0)), smoothstep(0.45, 0.12, fwidth(vUv.x * 46.0))); n = bump(n, vW, c * 0.012); a *= mix(vec3(0.80, 0.76, 0.72), vec3(1.02), c); thin = 0.05; open = mix(0.74, 1.0, open); }
      else if (vKind == ${K.cloak}) { float c = noise3(vP * vec3(15.0, 4.0, 15.0)); n = bump(n, vW, c * 0.030); a *= 0.55 + 0.75 * dab; }
      else if (vKind == ${K.veil}) { float c = noise(vec2(vUv.x * 60.0 + vUv.y * 5.0, vUv.y * 3.0)); n = bump(n, vW, c * 0.008); a *= mix(vec3(0.78, 0.78, 0.78), vec3(1.0), c); thin = 0.30; }
      else if (vKind == ${K.skin}) { a *= mix(vec3(0.92, 0.80, 0.74), vec3(1.06, 1.0, 0.95), dab); thin = 0.10; gloss = 0.07; }
      else if (vKind == ${K.hair}) { a *= 0.55 + 0.9 * noise(vec2(vP.x * 90.0, vP.y * 14.0 + vP.z * 60.0)); gloss = 0.10; }
      else if (vKind == ${K.wood}) { float c = noise3(vP * vec3(3.0, 60.0, 60.0)); n = bump(n, vW, c * 0.003); a *= 0.45 + 0.75 * c; }
      else if (vKind == ${K.coral}) { n = bump(n, vW, fine * 0.02); a *= 0.55 + 0.7 * dab; }
      else if (vKind == ${K.weed}) { a *= (0.35 + 0.9 * vUv.y) * (0.6 + 0.6 * dab); thin = 0.5; }
      else if (vKind == ${K.fish}) { a *= 0.7 + 0.9 * smoothstep(0.03, -0.05, vP.y); gloss = 0.5; }
      else if (vKind == ${K.shell}) { float c = noise(vec2(length(vP.xz) * 34.0, atan(vP.z, vP.x) * 3.0)); a *= 0.62 + 0.55 * c; gloss = 0.22; }
      bool who = (vKind >= ${K.skin} && vKind <= ${K.hair}) || vKind == ${K.cloak}; // people move, their baked shadow does not
      float s = vW.y > -0.4 ? shade(who ? vW + KEY * 0.10 : vW, n) : 1.0, rim = pow(1.0 - abs(dot(n, e)), 3.0);
      vec3 l = fall(n, mix(1.0, s, dry), open);
      // light that comes through leaves, sails of cloth and ears; and the moon along the edges
      l += LAMP * thin * (0.35 + 0.65 * max(dot(-n, KEY), 0.0)) * mix(0.35, 1.0, s) * open * mix(0.5, 1.0, uMoon);
      l += vec3(0.55, 0.62, 0.66) * (rim * 0.9 + 0.12) * max(dot(n, MOON) + 0.25, 0.0) * uMoon * open * dry;
      if (vW.y < 0.1) {
        float below = clamp(-vW.y / 24.0, 0.0, 1.0); vec3 sea = vec3(0.115, 0.250, 0.255) * (1.6 + 2.2 * max(n.y, 0.0) + thin) * (1.0 - 0.70 * below) * mix(0.55, 1.0, uMoon) * (0.4 + 0.6 * open);
        sea += vec3(0.62, 0.90, 0.70) * net(vW.xz + vW.y * 0.5) * uMoon * max(n.y, 0.0) * (1.0 - below) * 0.9 * smoothstep(0.0, -0.6, vW.y);
        l = mix(l, sea + l * 0.16, smoothstep(0.1, -0.5, vW.y)) + vec3(1.35, 1.08, 0.66) * shine(vW);
      }
      vec3 f = vec3(${f(FIRE.x)}, ${f(FIRE.y + 0.5)}, ${f(FIRE.z)}) - vW;
      l += vec3(1.9, 0.86, 0.34) * warm(vW) * (vKind == ${K.veil} ? 0.45 : 1.0) * (0.22 + 0.78 * max(0.0, dot(n, normalize(f))));
      vec3 h = normalize(KEY + e), col = a * l + LAMP * gloss * pow(max(dot(n, h), 0.0), 28.0) * mix(0.3, 1.0, s * dry) * open;
      if (vKind == ${K.pearl}) { col = mix(vec3(0.28, 0.29, 0.38), vec3(1.15, 1.02, 0.86), smoothstep(-0.5, 0.6, dot(n, normalize(KEY + vec3(0.0, 0.5, 0.0))))); col = mix(col, vec3(0.95, 0.62, 0.58), rim * 0.55) + 1.8 * pow(max(dot(n, h), 0.0), 60.0); }
      if (vKind == ${K.ember}) col = a * 2.2 * (0.9 + 0.35 * sin(uTime * 7.0 + vW.x * 9.0) * sin(uTime * 11.0));
      gl_FragColor = vec4(finish(air(col, vW)), 1.0);
    }`,
});

/** Sand, from the top of the beach to the bottom of the bay. */
export const landMaterial = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: 'varying vec3 vW, vN; void main() { vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN; ${PAINT}
    void main() {
      vec3 n = normalize(vN); float wet = smoothstep(0.16, 0.02, vW.y), sea = smoothstep(0.05, -0.5, vW.y), lump = fbm(vW.xz * 0.55), grain = noise(vW.xz * 11.0) * 0.6 + noise(vW.xz * 31.0) * 0.4;
      // tufts and footprints, laid in with a flat brush
      float mark = smoothstep(0.55, 0.72, noise(vW.xz * vec2(1.5, 4.6) + 3.0) * 0.62 + noise(vW.xz * vec2(4.1, 11.0)) * 0.38), rip = sin(vW.x * 2.2 + vW.z * 5.1 + 3.0 * noise(vW.xz * 0.6));
      n = bump(n, vW, mix(lump * 0.10 + noise(vW.xz * vec2(1.9, 3.4)) * 0.045 - mark * 0.030 + grain * 0.007, rip * 0.030 + lump * 0.12, sea));
      vec3 a = mix(vec3(0.235, 0.175, 0.125), vec3(0.42, 0.325, 0.235), lump * 0.7 + grain * 0.4); a = mix(a, vec3(0.095, 0.062, 0.036), mark * 0.72 * (1.0 - sea)); a *= 1.0 - wet * 0.45;
      float grass = smoothstep(0.1, 0.8, max((vW.x - 5.5) * 0.35, (vW.z - 15.0) * 0.5) + (lump - 0.5) * 2.0) * (1.0 - wet);
      a = mix(a, mix(vec3(0.045, 0.060, 0.026), vec3(0.14, 0.17, 0.07), noise(vW.xz * vec2(7.0, 5.0))), grass);
      vec3 l = fall(n, shade(vW, n), 1.0);
      if (sea > 0.0) {
        float below = clamp(-vW.y / 24.0, 0.0, 1.0);
        a = mix(a, mix(vec3(0.36, 0.36, 0.25), vec3(0.16, 0.19, 0.18), below) * (0.72 + 0.5 * lump), sea);
        vec3 w = vec3(0.135, 0.300, 0.300) * (0.9 + 3.0 * max(n.y - 0.35, 0.0)) * (1.0 - 0.72 * below) * mix(0.55, 1.0, uMoon) + vec3(0.75, 1.02, 0.76) * net(vW.xz) * uMoon * (1.0 - below * 0.9) * smoothstep(0.55, 0.95, n.y);
        l = mix(l, w, sea) + vec3(1.35, 1.08, 0.66) * shine(vW) * 0.8;
      }
      l += vec3(1.9, 0.86, 0.34) * warm(vW) * 0.62;
      gl_FragColor = vec4(finish(air(a * l, vW)), 1.0);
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
        vec3 col = mix(vec3(0.035, 0.115, 0.125), vec3(0.24, 0.42, 0.36), smoothstep(0.30, 0.80, b)) * mix(0.55, 1.0, uMoon) + vec3(1.15, 1.10, 0.72) * pow(to, 9.0) * (0.25 + 1.1 * smoothstep(0.45, 0.75, b)) * uMoon;
        gl_FragColor = vec4(finish(air(col, vW)), 0.96);
        return;
      }
      float az = atan(e.x, -e.z) - atan(MOON.x, -MOON.z), far = smoothstep(20.0, 160.0, d), crest = noise(p * vec2(2.6, 8.0) + vec2(-t * 0.3, t * 0.9));
      float path = exp(-az * az / 0.022) * smoothstep(0.44, 0.74, n * 0.72 + crest * 0.34 * (1.0 - far * 0.6) + 0.16 * exp(-az * az / 0.005) + far * 0.10) * uMoon * smoothstep(0.35, 0.0, -e.y) * (1.0 - uUnder);
      // troughs are bottle green, backs of waves take the colour of the sky
      float back = clamp(0.5 + (n - 0.5) * 1.9 * rough + (crest - 0.5) * 0.55 * (1.0 - far), 0.0, 1.0), skim = pow(1.0 - clamp(-e.y, 0.0, 1.0), 4.0);
      vec3 col = mix(vec3(0.016, 0.046, 0.050), mix(vec3(0.060, 0.125, 0.125), vec3(0.155, 0.205, 0.235), skim), back * (0.72 + 0.28 * skim)) * mix(0.66, 1.0, uMoon);
      col += vec3(1.25, 0.98, 0.58) * path * (0.55 + crest) + vec3(0.26, 0.19, 0.12) * smoothstep(240.0, 1200.0, d);
      // surf: two thin white lines that come and go
      float in_ = -vDeep, surf = smoothstep(0.10, 0.02, abs(in_ - 0.10 - 0.08 * sin(t * 0.55 + p.x * 0.25) - 0.05 * n)) + 0.6 * smoothstep(0.07, 0.01, abs(in_ - 0.42 - 0.12 * sin(t * 0.5 + 1.3 + p.x * 0.2)));
      surf *= 0.45 + 0.75 * noise(p * vec2(5.0, 9.0) + t * 0.2); col = mix(col, vec3(0.62, 0.60, 0.52) * mix(0.55, 1.0, uMoon), min(surf, 1.0) * 0.85);
      // open oysters are seen from above as well
      float g = 0.0;
      for (int i = 0; i < 5; i++) { vec3 b = uBed[i] - cameraPosition; vec3 a = b - e * dot(b, e); vec2 o = p - uBed[i].xz; g += uOpen[i] * pulse(float(i)) * (0.75 * exp(-dot(o, o) * 0.12) + 0.8 * exp(-dot(a, a) * 0.5)) * (0.75 + 0.25 * sin(length(o) * 3.0 + n * 7.0 - t * 1.6)); }
      col += vec3(0.95, 0.80, 0.48) * g * 0.8 + vec3(1.9, 0.66, 0.18) * warm(vec3(vW.x, 0.8, vW.z)) * n;
      float a = mix(0.99, 0.50, smoothstep(0.10, 0.80, -e.y)) * smoothstep(0.0, 0.10, in_);
      gl_FragColor = vec4(finish(mix(col, HAZE, (1.0 - exp(-d * 0.0030)) * 0.45)), max(a, min(surf, 1.0) * 0.7 * step(0.03, in_)));
    }`,
});

export function skyMesh(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    // at the very back and drawn last, so that what is hidden costs nothing
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = vec4(c.xy, c.w * 0.999999, c.w); }',
    fragmentShader: `varying vec3 vD; ${PAINT} void main() { vec3 d = normalize(vD); gl_FragColor = vec4(finish(uUnder > 0.5 ? deep(cameraPosition, d, 200.0) : sky(d)), 1.0); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 10;
  return m;
}

/** The fire: a few ragged tongues that tear off at the tips. */
export function flames(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(1.5, 1.25, 1, 1).translate(0, 0.56, 0), m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; vec4 o = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 up = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0); o.xyz += vec3(1.0, 0.0, 0.0) * position.x + up * position.y; gl_Position = projectionMatrix * o; }',
    fragmentShader: /* glsl */ `varying vec2 vUv; ${PAINT}
      void main() {
        vec2 p = vec2((vUv.x - 0.5) * 3.0, vUv.y); float t = uTime * 1.5;
        p.x += (noise(vec2(p.y * 2.6 - t, 3.0)) - 0.5) * p.y * 0.9 + (noise(vec2(p.y * 7.0 - t * 2.4, p.x * 2.0)) - 0.5) * p.y * 0.45;
        float tongue = noise(vec2(p.x * 5.5 + 5.0, t * 0.9)) * 0.62 + 0.38 * noise(vec2(p.x * 12.0, t * 1.7)), body = exp(-p.x * p.x * 3.2);
        float heat = body * (0.42 + 0.85 * tongue) - p.y * 1.02 - 0.05 + 0.22 * (noise(vec2(p.x * 7.0, p.y * 6.0 - t * 3.0)) - 0.5) * smoothstep(0.05, 0.5, p.y);
        vec3 c = mix(vec3(0.55, 0.075, 0.015), vec3(1.9, 0.55, 0.08), smoothstep(0.0, 0.22, heat)); c = mix(c, vec3(3.0, 1.95, 0.70), smoothstep(0.20, 0.62, heat));
        float glow = exp(-dot(p * vec2(1.0, 1.5) - vec2(0.0, 0.3), p * vec2(1.0, 1.5) - vec2(0.0, 0.3)) * 3.4) * smoothstep(0.0, 0.14, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y + 0.1, 1.0 - vUv.y)));
        float k = smoothstep(0.0, 0.07, heat); gl_FragColor = vec4(mix(vec3(0.95, 0.42, 0.13), finish(c), k), max(k, glow * 0.26));
      }`,
  }));
  m.renderOrder = 7;
  return m;
}

/** As breath runs out, the dark closes in from the edge of the picture. */
export function narrowing(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vP; ${PAINT}
      void main() {
        float low = 1.0 - smoothstep(0.0, 0.55, uBreath), r = length(vP * vec2(0.95, 1.0)), beat = 0.05 * low * sin(uTime * (4.0 + 5.0 * low));
        float tone = smoothstep(0.0, 1.0, (r + beat - mix(1.25, 0.22, low)) * 1.2 + 0.2 + 0.12 * (fbm(vP * 2.5 + uTime * 0.15) - 0.5));
        gl_FragColor = vec4(0.030, 0.028, 0.032, tone * 0.97);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 50;
  return m;
}
