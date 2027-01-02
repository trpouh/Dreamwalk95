import * as THREE from 'three';
import { NOISE, SUNLIT, SunMap } from '../shared/sunmap';
import { HALL, DAIS, START } from './layout';

/**
 * The look: a gouache from a science-fiction paperback. Shadows are teal and
 * never black unless they are close, light is cream, and everything is laid on
 * in short level dabs. The clouds are a picture rendered in Blender in three
 * lights (tools/olympus/clouds.py), coloured here.
 */
const f = (v: number) => v.toFixed(3);
/** Low, from the left and a little from behind: it comes in under the roof. */
export const SUN = new THREE.Vector3(-0.80, 0.40, 0.45).normalize();
export const sunMap = new SunMap();

const clouds = { value: null as THREE.Texture | null };
export const cloudsReady = new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}models/olympus-clouds.webp`).then((t) => {
  t.wrapS = THREE.MirroredRepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  clouds.value = t;
});

export const U = {
  ...sunMap.uniforms,
  uTime: { value: 0 },
  tClouds: clouds,
  /** One per god: how far he or she has come out of the clouds. */
  uGod: { value: [0, 0, 0, 0, 0] },
  /** One per god: 1 once the statue has its own again. */
  uHome: { value: [0, 0, 0, 0, 0] },
  /** 0 at the start, 1 when nobody is missing. */
  uGlory: { value: 0 },
  /** Where lightning is about to strike: x, z, and how soon (0..1). */
  uMark: { value: new THREE.Vector3(0, 0, 0) },
  uFlash: { value: 0 },
};

export const PAINT = /* glsl */ `
  uniform float uTime, uGlory, uFlash, uGod[5], uHome[5]; uniform vec3 uMark; uniform sampler2D tClouds;
  ${NOISE} ${SUNLIT}
  const vec3 SUN = vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)}), MIST = vec3(0.235, 0.525, 0.625);
  /** The colours of a cloud. r: the sun on it, g: the open sky, b: light from behind and above, for the end. */
  vec3 cloud(vec3 l) {
    vec3 c = mix(vec3(0.075, 0.255, 0.345), vec3(0.235, 0.520, 0.620), smoothstep(0.12, 0.80, l.g));
    c = mix(c, vec3(0.50, 0.655, 0.610), smoothstep(0.06, 0.40, l.r) * 0.85); c = mix(c, vec3(0.945, 0.895, 0.690), smoothstep(0.30, 0.78, l.r));
    c = mix(c, c * vec3(1.22, 1.00, 0.84) + vec3(0.17, 0.09, 0.02), uGlory * 0.8);
    return c + vec3(1.0, 0.74, 0.36) * uGlory * smoothstep(0.10, 0.75, l.b) * 0.62;
  }
  vec3 sky(vec3 d) {
    float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.x, -d.z); vec2 q = vec2(az, el);
    // the edge of the brush
    vec2 b = q * vec2(150.0, 190.0); q += (vec2(noise(b), noise(b + 40.0)) - 0.5) * 0.0042 + (vec2(noise(b * 0.22), noise(b * 0.22 + 9.0)) - 0.5) * 0.007;
    vec3 c = mix(vec3(0.290, 0.600, 0.690), vec3(0.120, 0.395, 0.535), smoothstep(0.10, 1.10, el + 0.05 * noise(q * vec2(9.0, 30.0))));
    c = mix(c, mix(vec3(1.00, 0.83, 0.52), vec3(0.20, 0.52, 0.66), smoothstep(0.05, 0.85, el)), uGlory * 0.85);
    vec4 t = textureLod(tClouds, vec2(q.x / 3.14159265 + 0.5, (q.y * 1000.0 + 50.0) / 900.0), 0.0); t.rgb *= t.rgb;
    t.a *= step(q.y, 0.846); float dab = noise(q * vec2(260.0, 420.0)) - 0.5, curl = fbm(q * 62.0 + fbm(q * 31.0) * 2.0) - 0.5; t.r += (dab * 0.16 + curl * 0.42) * smoothstep(0.03, 0.3, t.r); t.g += dab * 0.14 + curl * 0.62;
    c = mix(c, cloud(t.rgb), smoothstep(0.35, 0.65, t.a));
    c = mix(mix(MIST, vec3(0.98, 0.80, 0.54), uGlory * 0.75), c, smoothstep(-0.02, 0.17 + 0.05 * noise(vec2(az * 9.0, 3.0)), el));
    return c * (1.0 + 0.055 * (noise(q * vec2(330.0, 560.0)) - 0.5)) + uFlash * vec3(0.30, 0.34, 0.36);
  }
  /** Distance and height turn everything into the air of the picture. */
  vec3 air(vec3 c, vec3 w) {
    vec3 e = w - cameraPosition; float d = length(e), low = exp(-max(0.5 * (w.y + min(cameraPosition.y, 30.0)), 0.0) / 13.0);
    float a = 1.0 - exp(-pow(d / 255.0, 1.4) * (0.45 + 2.3 * low)); vec3 m = mix(MIST, vec3(0.96, 0.78, 0.54), uGlory * 0.7);
    return mix(c, m, a) + uFlash * 0.10;
  }
  /** Light and shade for paint of colour c. open: how much sky it sees, 0..1. */
  vec3 lay(vec3 c, float key, float open) {
    vec3 dark = c * mix(vec3(0.085, 0.210, 0.245), vec3(0.400, 0.765, 0.810), open), lit = c * vec3(1.27, 1.21, 1.00);
    dark = mix(dark, c * vec3(1.16, 0.84, 0.56) * (0.35 + 0.75 * open), uGlory * 0.75); lit = mix(lit, c * vec3(1.45, 1.20, 0.82), uGlory);
    return mix(dark, lit, key);
  }
  /** Dabs of a flat brush: level strokes, smaller ones between them. px: metres per pixel, so that they end before they shimmer. */
  float dabs(vec2 p, float size, float px) {
    float a = noise(p * vec2(0.55, 2.6) / size) - 0.5, b = noise(p * vec2(1.7, 7.5) / size + 7.0) - 0.5, c = noise(p * vec2(5.0, 19.0) / size + 3.0) - 0.5;
    return a * 0.8 * smoothstep(0.55, 0.15, px / size) + b * 0.7 * smoothstep(0.16, 0.05, px / size) + c * 0.55 * smoothstep(0.065, 0.02, px / size);
  }
`;

const VERTEX = /* glsl */ `
  attribute vec4 aFace, aCol; varying vec4 vCol; varying vec3 vW, vN; varying vec2 vUv; flat varying vec2 vKind; uniform float uTime;
  void main() {
    mat4 m = modelMatrix; vKind = aFace.zw; vCol = aCol;
    #ifdef USE_INSTANCING
      m = m * instanceMatrix;
    #endif
    vec3 p = position; if (aFace.z > 2.5 && aFace.z < 3.5) { vec4 o = m * vec4(0.0, 0.0, 0.0, 1.0); p.xz += 0.035 * sin(uTime * 1.1 + o.x + position.yx * 2.0) * max(0.0, position.y); }
    vec4 w = m * vec4(p, 1.0); vW = w.xyz; vN = mat3(m) * normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/** Everything solid. `aFace.z` is the kind; tools/olympus/hall.py uses the same numbers. */
export const material = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide, vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
    varying vec4 vCol; varying vec3 vW, vN; varying vec2 vUv; flat varying vec2 vKind;
    ${PAINT}
    void main() {
      int k = int(vKind.x + 0.5), id = int(vKind.y + 0.5); vec3 n = normalize(vN), v = normalize(cameraPosition - vW); if (!gl_FrontFacing) n = -n;
      float d = distance(vW, cameraPosition), px = length(fwidth(vW)) * 0.7, nl = dot(n, SUN), ao = vCol.a, open = mix(0.15, 1.0, 0.5 + 0.5 * n.y) * ao;
      // a plane to paint on
      vec3 m = abs(n); vec2 p = m.y > 0.7 ? vW.xz : m.x > m.z ? vW.zy : vW.xy;
      float shade = sunlit(vW, n), key; vec3 c, add = vec3(0.0);
      if (k == 0 && id == 1) {
        // the underside of the roof: panels in panels, holes and slots
        vec2 q = mat2(0.92, 0.39, -0.39, 0.92) * vW.xz; float big = noise(q * 0.045);
        vec2 g = vec2(q.x / 7.5, q.y / 3.4); g.x += 0.5 * mod(floor(g.y), 2.0) + 0.4 * hash(vec2(floor(g.y), 3.0)); vec2 i = floor(g), e = (0.5 - abs(fract(g) - 0.5)) * vec2(7.5, 3.4);
        float h = hash(i), w = max(px, 0.05), line = smoothstep(0.10, 0.10 + w * 1.6, min(e.x, e.y)) ;
        vec2 s = q / vec2(1.5, 0.68); s.x += hash(vec2(floor(s.y), 9.0)); vec2 j = floor(s), r = abs(fract(s) - 0.5); float hole = step(0.55, hash(j + i * 7.0)) * smoothstep(0.34, 0.24, r.x) * smoothstep(0.30, 0.18, r.y) * smoothstep(0.9, 0.25, px);
        float tone = 0.72 + 0.42 * h * smoothstep(3.0, 0.6, px) + 0.5 * (big - 0.5) + 0.35 * dabs(q, 1.2, px);
        c = vec3(0.155, 0.265, 0.262) * tone; c *= mix(1.0, 0.45, hole); c *= mix(0.5, 1.0, mix(1.0, line, smoothstep(1.6, 0.3, px)));
        c += vec3(0.16, 0.17, 0.12) * smoothstep(0.62, 0.8, noise(q * vec2(0.9, 3.0))) * 0.35 * h * smoothstep(0.7, 0.2, px);
        c = mix(c, c * vec3(2.3, 1.8, 1.2) + vec3(0.06, 0.04, 0.0), uGlory * 0.6); gl_FragColor = vec4(air(c, vW), 1.0); return;
      }
      if (k == 0) {
        bool round1 = abs(vUv.x) > 0.001 && m.y < 0.5 && id == 0; vec2 q = m.y > 0.7 ? vW.xz : round1 ? vUv : p; if (round1) q.y = vW.y;
        // small courses; each stone has its own value
        vec2 s = vec2(q.x / 1.05, q.y / 0.40); if (m.y > 0.7) s = q / vec2(3.4, 2.1); s.x += hash(vec2(floor(s.y), 1.0)); vec2 i = floor(s), e = 0.5 - abs(fract(s) - 0.5); float near = smoothstep(0.34, 0.08, px);
        float val = (hash(i) - 0.5) * 0.55 * near + dabs(q, 1.0, px) * 0.95 + (noise(q * vec2(0.16, 0.05)) - 0.5) * 0.5; c = vec3(0.560, 0.560, 0.450) * (1.0 + val);
        c *= mix(1.0, smoothstep(0.0, 0.24, e.y), 0.58 * near) * mix(1.0, smoothstep(0.0, 0.07, e.x), 0.30 * near);
        // a fleck of light on the upper edge of some stones
        float fleck = step(0.62, hash(i + 31.0)) * smoothstep(0.20, 0.05, abs(fract(s.y) - 0.80)) * near; add = vec3(0.30, 0.27, 0.17) * fleck * (m.y > 0.7 ? 0.2 : 1.0);
        key = smoothstep(-0.05, 0.75, nl + val * 0.35) * shade;
        // up under the roof it is always evening
        float up = smoothstep(20.0, ${f(HALL.under)}, vW.y) * step(vW.y, ${f(HALL.under + 0.1)}); key *= 1.0 - 0.55 * up; open *= 1.0 - 0.72 * up; add *= (0.45 + key) * (1.0 - 0.6 * up); open = min(1.0, open * 1.35);
        if (!round1 && vW.y < 30.0) { float moss = smoothstep(0.52, 0.7, noise(vW.xz * 0.7) + 0.35 * n.y - 0.2); c = mix(c, vec3(0.30, 0.50, 0.28), moss * 0.6); }
        if (vW.y > ${f(HALL.top - 0.3)}) {
          // the roof, in full light, with grass in the joints
          c = mix(vec3(0.62, 0.60, 0.47) * (1.0 + val), vec3(0.31, 0.49, 0.29) * (1.0 + val * 1.3 + 0.5 * (noise(vW.xz * 0.5) - 0.5)), smoothstep(0.52, 0.74, 0.18 * (noise(vW.xz * 1.3) - 0.5) + noise(vW.xz * 0.11) + 0.2 * (1.0 - smoothstep(0.0, 0.2, min(e.x, e.y))))); key = smoothstep(-0.05, 0.5, nl) * shade;
          float r = distance(vW.xz, uMark.xy); add += vec3(1.0, 0.86, 0.45) * (uMark.z > 0.0 ? smoothstep(0.25, 0.0, abs(r - 2.6 * (1.15 - uMark.z * 0.75))) * 0.9 + smoothstep(2.6, 0.0, r) * uMark.z * uMark.z * 0.7 : 0.0);
        }
      } else if (k == 1) {
        vec2 u = mat2(0.82, 0.57, -0.57, 0.82) * p; float val = dabs(u, 0.8, px) * 1.2 + (noise(p * 0.7) - 0.5) * 0.5; c = vec3(0.520, 0.520, 0.440) * (1.0 + val * 0.9) * vCol.r;
        // close rocks are almost black, with light only along their edges
        float close = smoothstep(34.0, 12.0, d) * step(vW.y, 30.0); c *= mix(1.0, 0.50, close); open *= mix(1.0, 0.40, close);
        key = smoothstep(0.05, 0.6, nl + val * 0.3) * shade * mix(1.0, 0.72, close); add = vec3(0.10, 0.20, 0.21) * smoothstep(0.45, 0.95, n.y + val * 0.5) * (0.35 + 0.65 * ao) * close;
        c = mix(c, vec3(0.26, 0.45, 0.24), smoothstep(0.62, 0.86, n.y + 0.5 * (noise(vW.xz * 1.3) - 0.5)) * smoothstep(3.2, 0.4, vW.y) * 0.7);
      } else if (k == 2) {
        // the dais: pale slabs, cracked, worn darker where the steps are
        float r = length(vW.xz), a = atan(vW.x, vW.z), ring = floor(r / 2.9), cells = max(6.0, floor(ring * 6.0)); vec2 s = vec2(a / 6.2831853 * cells + hash(vec2(ring, 2.0)), r / 2.9), e = 0.5 - abs(fract(s) - 0.5); e *= vec2(6.2831853 * r / cells, 2.9);
        float top1 = step(0.8, n.y), val = dabs(m.y > 0.7 ? vW.xz : vec2(a * r, vW.y), 1.1, px) * 0.75; vec2 wob = vW.xz + (vec2(noise(vW.xz * 1.1), noise(vW.xz * 1.1 + 9.0)) - 0.5) * 1.6; float crack = smoothstep(0.016 + px * 0.5, 0.0, abs(noise(wob * 0.30) - 0.5) * 2.2) * step(0.5, noise(vW.xz * 0.16 + 4.0));
        c = vec3(0.730, 0.715, 0.590) * (1.0 + val + 0.22 * (hash(vec2(floor(s.x), ring)) - 0.5)); c *= mix(1.0, smoothstep(0.0, 0.05 + px, min(e.x, e.y)), 0.55 * top1 * smoothstep(0.4, 0.1, px)); c *= 1.0 - 0.6 * crack * top1;
        c = mix(c, vec3(0.45, 0.60, 0.40), (smoothstep(0.55, 0.0, abs(r - 7.57)) * 0.75 + smoothstep(7.2, 6.4, r) * 0.28 * noise(vW.xz * 2.0)) * top1); c = mix(c, vec3(0.34, 0.47, 0.30), smoothstep(0.6, 0.8, noise(vW.xz * 0.9) + 0.25 * (1.0 - ao)) * 0.55);
        key = smoothstep(0.0, 0.36, nl + val * 0.2) * shade;
      } else if (k == 3) {
        float val = noise(vW.xy * 7.0 + vW.z * 3.0); c = vec3(0.20, 0.27, 0.15) * (0.55 + 0.9 * val); key = smoothstep(0.1, 0.8, nl + (val - 0.5) * 0.8) * shade * 0.8; open *= 0.45;
      } else if (k == 7) { c = vec3(0.12, 0.10, 0.08); key = nl * shade; }
      else {
        int g = id - 1; float home = g >= 0 && g < 5 ? uHome[g] : 1.0, rim = pow(1.0 - max(dot(n, v), 0.0), 2.5); vec3 h = normalize(v + SUN);
        if (k == 4) {
          // old bronze until what was theirs is back, then marble with the sun in it
          float val = dabs(p * 6.0, 1.6, px * 6.0); vec3 stone = vec3(0.34, 0.36, 0.30) * (1.0 + val * 0.8), pale = vec3(0.92, 0.84, 0.63) * (1.0 + val * 0.25);
          c = mix(stone, pale * (1.0 - 0.20 * uGlory), home); key = smoothstep(-0.1, 0.7, nl + val * 0.1) * mix(shade, max(shade, 0.55), home); add = vec3(1.0, 0.72, 0.34) * home * (0.10 + 0.45 * rim) * (0.5 + 0.5 * ao);
        } else {
          bool gold = k == 5; c = vCol.rgb * (gold ? vec3(0.80, 0.68, 0.48) : vec3(0.85)); key = smoothstep(-0.2, 0.7, nl) * max(shade, 0.6); open = max(open, 0.55);
          add = (gold ? vec3(1.0, 0.82, 0.42) * vCol.r : vec3(0.16)) * (pow(max(dot(n, h), 0.0), 30.0) * 0.9 + rim * 0.35 + 0.12 + 0.10 * sin(uTime * 2.4 + vW.y * 2.0)); if (vCol.r < 0.05) add = vec3(0.0);
        }
      }
      gl_FragColor = vec4(air(lay(c, clamp(key, 0.0, 1.0), clamp(open, 0.0, 1.0)) + add * mix(1.0, 1.15, key), vW), 1.0);
    }`,
});

export const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };

/** The knoll and the island, as in layout's `ground`. */
export const GROUND_GLSL = /* glsl */ `
  float knoll(vec2 p) { float t = clamp(1.0 - length((p - vec2(${f(START.x - 3)}, ${f(START.z + 5)})) / 17.0), 0.0, 1.0); return 5.94 * t * t * (3.0 - 2.0 * t); }
  /** Meadow on old paving: you still see the slabs under it. */
  vec3 meadow(vec2 p, float px, out float val) {
    val = dabs(p, 1.5, px) * 0.75 + (noise(p * 0.07) - 0.5) * 0.35; vec2 s = p / vec2(9.0, 5.2); s.x += 0.6 * hash(vec2(floor(s.y), 5.0)) + 0.1 * noise(p * 0.3); vec2 e = (0.5 - abs(fract(s) - 0.5)) * vec2(9.0, 5.2);
    float seam = smoothstep(0.22 + px, 0.0, min(e.x, e.y) + 0.35 * (noise(p * 0.8) - 0.35)) * step(0.35, noise(p * 0.10 + 3.0));
    vec3 c = mix(vec3(0.215, 0.425, 0.295), vec3(0.330, 0.545, 0.365), smoothstep(0.35, 0.65, noise(p * vec2(0.045, 0.11)) + val * 0.35)); c = mix(c, vec3(0.50, 0.60, 0.45), smoothstep(0.60, 0.78, noise(p * vec2(0.09, 0.3) + 20.0) + val * 0.3) * 0.6);
    return c * (1.0 + val * 0.55) * (1.0 - 0.42 * seam);
  }
`;
const worldVertex = 'varying vec3 vW, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }';

export const landMaterial = new THREE.ShaderMaterial({
  uniforms: U, vertexShader: worldVertex,
  fragmentShader: /* glsl */ `varying vec3 vW, vN; ${PAINT} ${GROUND_GLSL}
    void main() {
      vec3 n = normalize(vN); float px = length(fwidth(vW.xz)) * 0.7, val; vec3 c = meadow(vW.xz, px, val); float shore = smoothstep(-0.05, -0.75, vW.y);
      c = mix(c, vec3(0.52, 0.56, 0.46) * (1.0 + val), smoothstep(0.0, 0.5, shore)); float r = length(vW.xz), ao = mix(0.55, 1.0, smoothstep(${f(DAIS.r + 4.2)}, ${f(DAIS.r + 7)}, r));
      float key = smoothstep(0.0, 0.4, dot(n, SUN) + val * 0.12) * sunlit(vW, n); gl_FragColor = vec4(air(lay(c, key, 0.62 * ao), vW), 1.0);
    }`,
});

export const seaMaterial = new THREE.ShaderMaterial({
  uniforms: U, vertexShader: worldVertex,
  fragmentShader: /* glsl */ `varying vec3 vW, vN; ${PAINT}
    void main() {
      vec3 e = vW - cameraPosition; float d = length(e), px = length(fwidth(vW.xz)) * 0.5; vec3 v = e / d; vec2 q = vW.xz + vec2(uTime * 0.5, uTime * 0.16); float val = dabs(q, 4.0, px), far = smoothstep(60.0, 420.0, d);
      vec3 up = sky(normalize(vec3(v.x, abs(v.y) + 0.06 + 0.12 * (val + 0.5), v.z))), c = mix(vec3(0.13, 0.36, 0.44), up, 0.45 + 0.35 * pow(1.0 - abs(v.y), 4.0)) * (1.0 + val * 0.35);
      float glint = smoothstep(0.66, 0.80, noise(q * vec2(0.10, 0.55)) + val * 0.25); c = mix(c, vec3(0.86, 0.87, 0.72), glint * 0.40 * (1.0 - far)); float shade = sunlit(vW, vec3(0.0, 1.0, 0.0)); c *= mix(0.72, 1.0, shade);
      // light round the island where the water is thin
      float s = length((vW.xz - vec2(0.0, 22.0)) / vec2(120.0, 98.0)) + 0.06 * (noise(vW.xz * 0.05) - 0.5); c = mix(c, vec3(0.80, 0.86, 0.72), smoothstep(0.05, 0.0, abs(s - 1.005 - 0.006 * sin(uTime * 0.7 + vW.x * 0.1))) * smoothstep(0.35, 0.6, noise(vW.xz * 0.35 + uTime * 0.12)) * 0.7);
      gl_FragColor = vec4(air(c, vW), 1.0);
    }`,
});

/** Short grass that travels with you, in the colours of the meadow below it. */
export function grassMaterial(size: number, tall: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uSize: { value: size }, uTall: { value: tall } }, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `uniform float uSize, uTall; varying vec3 vC, vW; varying float vL; ${PAINT} ${GROUND_GLSL}
      void main() {
        float i = float(gl_InstanceID); vec2 eye = cameraPosition.xz, at = vec2(hash(vec2(i, 1.0)), hash(vec2(i, 2.0))) * uSize; at = eye + mod(at - eye + uSize * 0.5, uSize) - uSize * 0.5;
        float d = distance(at, eye), seed = hash(vec2(i, 3.0)), r = length(at), grow = (1.0 - smoothstep(uSize * 0.30, uSize * 0.49, d)) * (0.35 + 0.9 * smoothstep(0.3, 0.7, noise(at * 0.25 + 5.0))) * (0.5 + 0.8 * seed);
        grow *= step(${f(DAIS.r + 4.6)}, r) * step(length((at - vec2(0.0, 22.0)) / vec2(120.0, 98.0)), 0.93) * step(cameraPosition.y, 40.0); vec3 p = position; float up = p.y; p.xz *= 1.0 + seed; p.y *= uTall * grow;
        p.xz += vec2(0.5, -0.2) * up * up * uTall * grow * (0.6 + 0.35 * sin(uTime * 1.5 + at.x * 0.4 + at.y * 0.3 + seed * 4.0)); vec3 w = vec3(at.x, knoll(at), at.y) + p; if (grow < 0.05) w.y = -90.0;
        float val; vC = meadow(at, 0.03, val) * (0.62 + 0.75 * up * (0.7 + 0.6 * seed)); vL = sunlit(vec3(at.x, w.y + 0.1, at.y), vec3(0.0, 1.0, 0.0)) * (0.55 + 0.45 * up); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec3 vC, vW; varying float vL; ${PAINT} void main() { gl_FragColor = vec4(air(lay(vC, vL, 0.6), vW), 1.0); }`,
  });
}

/** A god among the clouds: the same figure as the statue, made of the same stuff as the sky behind it. */
export function giantMaterial(id: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uId: { value: id } }, side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 aCol; varying vec3 vW, vN, vO; varying float vA; void main() { mat4 m = modelMatrix;\n#ifdef USE_INSTANCING\n m = m * instanceMatrix;\n#endif\n vec4 w = m * vec4(position, 1.0); vW = w.xyz; vN = mat3(m) * normal; vO = position; vA = aCol.a; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `varying vec3 vW, vN, vO; varying float vA; uniform int uId; ${PAINT}
      void main() {
        vec3 n = normalize(vN), v = normalize(vW - cameraPosition); if (!gl_FrontFacing) n = -n; vec2 q = vec2(vW.x + vW.z * 0.6, vW.y);
        float heap = fbm(q * 0.085 + 3.0), fine = fbm(q * vec2(0.45, 0.6) + 11.0); n = normalize(n + vec3(heap - 0.5, heap - 0.5, fine - 0.5) * 0.85);
        float ao = mix(0.62, 1.0, vA * vA), key = smoothstep(-0.05, 0.95, dot(n, normalize(SUN + vec3(0.0, 0.35, 0.25)))) * ao; vec3 c = cloud(vec3(key * (0.72 + 0.5 * fine), ao * (0.45 + 0.45 * n.y + 0.3 * fine), pow(1.0 - abs(dot(n, v)), 2.0) * 1.1 * ao));
        // they gather out of the cloud, and below the waist they still are one
        float g = uGod[uId], a = smoothstep(0.0, 0.35, g * 1.45 - heap * 0.75 - 0.25 * fine) * smoothstep(-2.0, 46.0, vW.y + 26.0 * (heap - 0.5)) * mix(0.84, 0.95, uGlory); if (a < 0.01) discard;
        gl_FragColor = vec4(mix(sky(v), c, a), 1.0);
      }`,
  });
}
