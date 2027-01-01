import * as THREE from 'three';
import { NOISE } from '../shared/sunmap';
import { SKY_VERTEX, skyTriangle } from '../shared/real';
import { RING } from './layout';
import { SPAN, photo, plates } from './plates';

/**
 * The look of a matte painting: photographed concrete and bark on simple shapes,
 * one hard, pale light from the left, and everything it misses falls into
 * a warm near-black. One function, `light()`, knows every lamp there is.
 */
/** Kind 6 is what `Ink` puts under boxes: stone in shade. */
export const K = { stone: 0, ring: 1, paint: 2, wood: 3, leaf: 4, eye: 5, lens: 14, hull: 7, cloth: 8, bone: 9, gate: 10, recess: 6, metal: 11, mud: 12, rim: 15, tube: 16 } as const;
/** `seed` of a painted thing: its colour. */
export const C = { shirt: 0, sarong: 1, skin: 2, scarf: 3, crate: 4, red: 5, pole: 6, tarp: 7, neck: 8 } as const;

export const U = {
  uTime: { value: 0 },
  /** Beams: from, to, strength. */
  uA: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
  uB: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
  uI: { value: [0, 0, 0, 0] },
  /** Eyes of the ring: where, how awake. */
  uEye: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
  uBoat: { value: new THREE.Vector3() },
  /** 0..1: the dark inside the ring opens. */
  uOpen: { value: 0 },
  /** 0..1: daylight. */
  uDay: { value: 0 },
  uLevel: { value: 0 },
  tPlates: { value: null as THREE.Texture | null },
  tPlaster: photo('plaster'),
  tConcrete: photo('concrete'),
  tBark: photo('bark'),
  tTrail: { value: null as THREE.Texture | null },
};
export const TRAIL = { x: 110, z: 40, w: 880, h: 160 };
/** Drawn when the world is built, not when the page loads. */
export const prepare = () => { U.tPlates.value ??= plates(); };
const f = (v: number) => v.toFixed(3);

export const COMMON = /* glsl */ `
  uniform float uTime, uI[4], uOpen, uDay, uLevel; uniform vec3 uA[4], uB[4], uBoat; uniform vec4 uEye[4];
  ${NOISE}
  const vec3 NIGHT = vec3(0.088, 0.086, 0.080);
  /** What lies behind everything: smoke, lighter to the upper left, warm to the right. */
  vec3 air(vec2 q) {
    float s = fbm(q * 1.3 + uTime * 0.004) - 0.5;
    vec3 c = mix(vec3(0.078, 0.078, 0.075), vec3(0.108, 0.107, 0.100), smoothstep(-0.6, 0.9, q.y));
    c += vec3(0.27, 0.255, 0.232) * pow(clamp(0.5 - q.x * 0.5, 0.0, 1.0), 2.4) * smoothstep(-0.5, 1.1, q.y);
    c += vec3(0.082, 0.078, 0.044) * smoothstep(0.1, 0.75, q.x); c *= 1.0 + 0.34 * s;
    vec3 day = mix(vec3(0.70, 0.74, 0.58), vec3(0.44, 0.52, 0.48), smoothstep(-0.7, 0.9, q.y)) * (1.0 + 0.2 * s);
    return mix(c, day, uDay);
  }
  /** The light from the left is widest before the ring, and a weaker one goes with the boat. */
  float gap(float x) { return max(exp(-pow(abs(x - 20.0) / 34.0, 4.0)), 0.80 * exp(-pow(abs(x - uBoat.x) / 26.0, 4.0))); }
  const vec3 SUN = vec3(-0.90, 0.40, 0.16);
  vec3 light(vec3 p, vec3 n) {
    float key = max(dot(n, SUN), 0.0), high = smoothstep(25.0, 20.5, p.y), g = p.z > -30.0 ? gap(p.x) : 1.0;
    vec3 l = vec3(0.93, 0.96, 0.94) * key * high * g;
    l += vec3(0.67, 0.65, 0.61) * (0.76 + 0.24 * n.y) * mix(1.12, 1.0, smoothstep(34.0, 19.0, p.y)) * mix(0.72, 1.0, g);
    l = mix(l, vec3(1.0, 0.99, 0.86) * (0.62 + 0.80 * key), uDay);
    for (int i = 0; i < 4; i++) {
      if (uI[i] > 0.001) {
        vec3 a = uA[i], ab = uB[i] - a, d = p - a; float u = clamp(dot(d, ab) / dot(ab, ab), 0.0, 1.0); vec3 q = a + ab * u - p; float r2 = dot(q, q), face = 0.35 + 0.65 * max(dot(n, normalize(q + 1e-4)), 0.0);
        l += vec3(1.0, 0.93, 0.70) * uI[i] * face * (1.5 / (1.0 + r2 * 0.10) + 0.30 / (1.0 + r2 * 0.006));
        vec3 e = a - p; l += vec3(1.0, 0.86, 0.58) * uI[i] * 0.9 / (1.0 + dot(e, e) * 0.012);
      }
      vec3 g = uEye[i].xyz - p; l += vec3(0.72, 1.0, 0.62) * uEye[i].w * 1.7 / (1.0 + dot(g, g) * 0.028);
    }
    vec3 b = uBoat + vec3(0.0, 2.0, 2.0) - p; l += vec3(0.16, 0.16, 0.13) / (1.0 + dot(b, b) * 0.05);
    vec3 o = vec3(0.0, 20.0, ${f(RING.z - 70)}) - p; float od = length(o);
    l += vec3(1.0, 0.97, 0.72) * uOpen * (0.25 + 0.75 * max(dot(n, o / od), 0.0)) * 1.5 * exp(-od * 0.013) * smoothstep(50.0, 30.0, length(p.xy - vec2(0.0, 24.0)));
    return l;
  }
  /** Far things sink into the smoke. */
  vec3 smoke(vec3 c, vec3 p) { float d = clamp((-p.z - 30.0) / 170.0, 0.0, 1.0); return mix(c, mix(NIGHT * 1.15, vec3(0.58, 0.63, 0.52), uDay), d * 0.8); }
  float line(float d, float w, float px) { return 1.0 - smoothstep(w, w + px, d); }
`;

export const material = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec4 aFace; varying vec3 vW, vN, vP; varying vec2 vUv; varying vec4 vC; flat varying vec4 vF; flat varying float vId; uniform float uTime;
    void main() {
      vF = aFace; vUv = uv; vP = position; vId = 0.0; mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix; vId = float(gl_InstanceID);
      #endif
      vec4 w = m * vec4(position, 1.0);
      // leaves give in the wind, more at the tip
      if (abs(aFace.z - 4.0) < 0.5) w.x += uv.y * uv.y * 0.16 * sin(uTime * 0.9 + w.x * 0.5 + w.z) * (1.0 + 0.5 * sin(uTime * 2.3 + w.x));
      vW = w.xyz; vN = mat3(m) * normal; gl_Position = vC = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN, vP; varying vec2 vUv; varying vec4 vC; flat varying vec4 vF; flat varying float vId; uniform sampler2D tPlates, tPlaster, tConcrete, tBark;
    ${COMMON}
    /** Photographed wall: pale plaster that flaked off dirty concrete, run down with water. Mean about 0.6. */
    vec3 wall(vec2 p, float pale) {
      vec3 a = texture2D(tPlaster, p / 6.3).rgb, b = texture2D(tConcrete, p / 4.7).rgb; float big = texture2D(tConcrete, p / 23.0 + 0.3).g, run = texture2D(tBark, vec2(p.x / 7.0, p.y / 46.0)).g;
      vec3 c = mix(b * vec3(1.02, 0.97, 0.84), a * vec3(1.05, 1.0, 0.86), clamp(pale + (big - 0.5) * 2.2, 0.0, 1.0));
      c = mix(vec3(dot(c, vec3(0.33, 0.5, 0.17))) * vec3(1.06, 1.01, 0.86), c, 0.30);
      return c * (0.62 + 0.75 * big) * mix(0.72, 1.12, smoothstep(0.12, 0.42, run));
    }
    /** Moss that hangs from the upper edge and runs down. top: metres below it. */
    float moss(vec2 p, float top, float s) {
      float run = noise(vec2(p.x * 0.9 + s * 50.0, 3.0)) * 0.55 + noise(vec2(p.x * 3.7, 9.0)) * 0.30 + noise(vec2(p.x * 11.0, 5.0)) * 0.15, rough = texture2D(tBark, p / 2.3).g;
      return smoothstep(0.02, 0.35, run * run * 4.2 - 0.42 - top * 0.42 - rough * 0.5);
    }
    void main() {
      int k = int(vF.z + 0.5); float s = vF.w, ids = vId * 0.37; vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      vec3 c = vec3(0.5), glow = vec3(0.0); vec2 p = vUv;
      if (k == 10) {
        // the dark inside, and what is on the other side of it
        vec2 q = (vW.xy - vec2(0.0, ${f(RING.y)})) / ${f(RING.inner)}; float r = length(q), edge = uOpen * 1.12 + 0.03 * sin(atan(q.y, q.x) * 9.0) * uOpen - r;
        vec3 dark = air(vC.xy / vC.w); float h = vW.y * 0.72;
        vec3 sky = mix(vec3(0.95, 0.94, 0.74), vec3(0.52, 0.61, 0.55), smoothstep(2.0, 46.0, h + 7.0 * fbm(vW.xy * 0.07 + uTime * 0.012)));
        for (int i = 0; i < 3; i++) { float z = float(i), w = 9.0 - z * 2.3, id = floor(vW.x / w + z * 3.7), t = hash(vec2(id, z + 2.0)), x = abs(fract(vW.x / w + z * 3.7) - 0.5) * w; float tall = (7.0 + 19.0 * t * t) * (1.0 - z * 0.24) * (1.0 - 0.5 * smoothstep(0.0, 9.0, abs(vW.x) * 0.0 + 4.0 * t)); sky = mix(sky, mix(vec3(0.62, 0.70, 0.52), vec3(0.34, 0.45, 0.38), z * 0.5), smoothstep(0.16, -0.16, x - (0.5 + 1.1 * hash(vec2(id, 9.0))) * (1.0 - 0.30 * step(tall * 0.42, h) - 0.28 * step(tall * 0.66, h) - 0.30 * step(tall * 0.84, h))) * smoothstep(0.2, -0.2, h - tall) * (0.62 - 0.13 * z) * smoothstep(-1.0, tall * 0.75, h + 1.5 * noise(vW.xy * 0.2)) * (0.8 + 0.4 * noise(vW.xy * vec2(1.5, 0.3))));  }
        c = mix(dark, sky * 1.08, smoothstep(0.0, 0.05, edge)); c += vec3(1.0, 0.95, 0.65) * exp(-abs(edge) * 26.0) * smoothstep(0.0, 0.05, uOpen) * step(uOpen, 0.995) * 0.8;
        gl_FragColor = vec4(c, 1.0); return;
      }
      if (k <= 1 || k == 6) {
        // stone. Faces to the left are in the light, faces to the front are not
        vec2 q = p + vec2(s * 37.0, s * 91.0); vec3 t = texture2D(tPlates, q / ${f(SPAN)}).rgb; float flat1 = step(0.7, abs(n.y)), lit = smoothstep(0.35, 0.8, -n.x), top = vF.y - p.y, size = smoothstep(0.5, 2.5, min(vF.x, vF.y));
        if (flat1 > 0.5) q = vW.xz; t = mix(vec3(0.72, 0.72, 0.5), t, size * (1.0 - flat1));
        c = wall(q, 0.25 + 0.35 * lit); c = mix(c, c * mix(mix(0.34, 0.62, lit), 1.0, smoothstep(0.05, 0.42, t.z)), 0.9); c = mix(c, vec3(0.90, 0.88, 0.76), smoothstep(0.72, 0.95, t.z) * 0.75);
        float m = moss(q, top, s) * (1.0 - flat1) * size + flat1 * smoothstep(0.35, 0.6, noise(vW.xz * 0.8)) * 0.6; c = mix(c, mix(vec3(0.19, 0.22, 0.08), vec3(0.42, 0.48, 0.19), texture2D(tBark, q / 1.9).g * 1.6), m);
        c *= mix(t.y * 1.36, t.x * 1.36, lit);
        // what stands out above keeps the light off
        c *= mix(1.0, smoothstep(0.0, 1.5, top) * 0.82 + 0.18, size * (1.0 - flat1)); if (k == 6 || n.y < -0.7) c *= 0.16;
        c = mix(c, c * vec3(0.55, 0.62, 0.34), 0.8 * smoothstep(1.3, 0.1, vW.y - uLevel + 0.7 * noise(vec2(vW.x * 1.7, 2.0))));
      } else if (k == 7 + 8 || k == 16 || (k == 9 && s > 0.5)) {
        // the ring: uv.x metres round it, uv.y metres across
        float a = p.x, along = texture2D(tBark, vec2(p.y / 16.0, a / 70.0)).g;
        if (k == 9) {
          // its front: bare grey concrete in long blocks
          c = wall(vec2(p.y, a), 0.05) * vec3(0.88, 0.88, 0.87); float u = fract(a / 11.3 + 0.37) * 11.3, seam = min(abs(u), abs(u - 0.55 - 3.0 * step(0.5, hash(vec2(floor(a / 11.3 + 0.37), 4.0))))); c *= 1.0 - 0.72 * (1.0 - smoothstep(0.03, 0.10 + fwidth(a), seam));
          c *= 0.80 + 0.35 * smoothstep(0.0, 0.5, p.y) ; float m = moss(vec2(a * 0.6, p.y), p.y * 1.6, 0.3) * 0.45; c = mix(c, vec3(0.24, 0.28, 0.12), m);
        } else if (k == 15) {
          // the inner edge, where the light lands in broken pieces
          vec3 t = texture2D(tPlates, vec2(p.y * 1.7, a) / ${f(SPAN)}).rgb; float piece = smoothstep(0.50, 0.60, texture2D(tPlaster, vec2(p.y / 3.0, a / 17.0)).g * 0.62 + 0.30 * noise(vec2(a * 0.55, floor(p.y * 2.4))) + 0.35 * (t.x - 0.66)) * mix(0.15, 1.0, smoothstep(0.25, 0.45, noise(vec2(a * 0.16, 7.0)))) * smoothstep(0.10, 0.3, p.y) * smoothstep(1.9, 1.6, p.y);
          c = mix(vec3(0.15, 0.15, 0.10), mix(vec3(0.86, 0.90, 0.70), vec3(0.90, 0.80, 0.60), noise(vec2(a * 0.13, 1.0))), piece * (0.45 + 0.55 * t.y)); c = mix(c, vec3(0.33, 0.38, 0.17), 0.45 * smoothstep(0.62, 0.8, noise(vec2(a * 0.5, p.y * 1.3))));
        } else {
          // the long way in: brown dark, with sheets of wall that still catch a little
          vec3 t = texture2D(tPlates, vec2(a * 0.62, p.y * 0.40) / ${f(SPAN)}).rgb; float sheet = smoothstep(0.50, 0.64, hash(floor(vec2(a / 5.5 + 0.35 * hash(vec2(floor(p.y / 7.0), 1.0)), p.y / 7.0))) * 0.55 + along * 0.55 + 0.18 * noise(vec2(a * 1.5, p.y * 0.5))) * exp(-p.y * 0.022);
          c = vec3(0.155, 0.122, 0.096) * (0.45 + 1.5 * along) + vec3(0.17, 0.165, 0.135) * sheet * (0.3 + t.y) * 1.9;
          // it goes back to the dark it came from
          vec3 l = light(vW, n) * mix(0.25, 1.0, smoothstep(0.7, -0.3, n.x)); float away = smoothstep(2.0, 112.0, p.y) * (1.0 - uOpen) * (1.0 - uDay); gl_FragColor = vec4(mix(smoke(c * l * 1.25 + 0.012, vW), air(vC.xy / vC.w), away), 1.0); return;
        }
      } else if (k == 2) {
        int i = int(s + 0.5);
        if (i == 0) c = mix(vec3(0.34, 0.07, 0.07), vec3(0.72, 0.64, 0.50), step(0.5, fract(vP.y * 11.0 + vP.x * 1.5)));
        else if (i == 1) { c = vec3(0.92, 0.66, 0.10); vec2 q = vec2(vUv.x * 14.0, vP.y * 9.0); c = mix(c, vec3(0.55, 0.16, 0.06), step(length(fract(q) - 0.5), 0.24)); c *= 0.75 + 0.35 * vUv.y; }
        else if (i == 2) c = vec3(0.30, 0.17, 0.10); else if (i == 3) c = mix(vec3(0.62, 0.48, 0.20), vec3(0.28, 0.12, 0.07), step(0.55, fract(vP.y * 16.0 + vP.x * 6.0)));
        else if (i == 4) c = vec3(0.36, 0.25, 0.14) * (0.7 + 0.5 * step(0.12, fract(vP.y * 7.0))); else if (i == 5) c = vec3(0.62, 0.14, 0.07); else if (i == 6) c = vec3(0.80, 0.50, 0.24) * (0.8 + 0.3 * noise(vP.yy * 9.0)); else if (i == 7) c = mix(vec3(0.07, 0.42, 0.50), vec3(0.16, 0.62, 0.70), texture2D(tPlaster, vP.xz * 0.5).g) * (1.0 - 0.3 * noise(vP.xz * vec2(1.5, 9.0))); else c = vec3(0.50, 0.38, 0.30) * (0.7 + 0.6 * noise(vP.yx * 12.0));
      } else if (k == 3) { vec3 t = texture2D(tBark, vec2(vUv.x * 0.7 + s, vP.y * 0.17)).rgb; c = vec3(dot(t, vec3(0.4))) * vec3(0.92, 0.86, 0.80) * smoothstep(0.02, 0.34, t.g) * 1.15; c = vW.z > 25.0 ? c * vec3(0.36, 0.37, 0.36) : mix(c, c * vec3(0.6, 0.75, 0.4), smoothstep(0.7, 0.0, vW.y - uLevel)); }
      else if (k == 4) { float h = hash(vec2(vId, 3.0)), rib = 0.75 + 0.35 * smoothstep(0.1, 0.5, abs(vUv.x - 0.45)); c = s > 0.5 ? mix(vec3(0.11, 0.115, 0.095), vec3(0.23, 0.245, 0.185), vUv.y * 0.6 + 0.5 * h) * rib : mix(vec3(0.10, 0.13, 0.05), vec3(0.28, 0.36, 0.13), vUv.y * 0.6 + 0.5 * h) * rib; if (s > 0.5) n = normalize(vec3(-0.25 + 0.5 * (0.5 - vUv.x), 0.2, 0.9)); }
      else if (k == 5) {
        // an eye: glass rings, a lid of moss while it sleeps
        int i = int(s + 0.5); float w = uEye[i].w; vec2 q = vUv * 2.0 - 1.0; float r = length(q), rings = 0.5 + 0.5 * cos(r * 26.0);
        c = mix(vec3(0.30, 0.30, 0.25), vec3(0.50, 0.50, 0.42), rings) * (1.1 - r * 0.4); c = mix(c, vec3(0.16, 0.22, 0.07), step(0.3, noise(q * 3.0 + s * 7.0)) * 0.6 * (1.0 - w));
        glow = mix(vec3(0.62, 1.0, 0.52), vec3(1.0, 1.0, 0.86), smoothstep(0.7, 0.0, r)) * w * (0.75 + 0.35 * rings) * 1.25;
      } else if (k == 14) { float r = length(vUv * 2.0 - 1.0); c = vec3(0.30, 0.36, 0.34); int i = int(s + 0.5); float on = s > 3.5 ? 0.0 : uI[i]; glow = vec3(1.0, 0.96, 0.80) * on * (1.5 - r) + (s > 3.5 ? vec3(0.55, 0.72, 0.62) * (0.55 + 1.3 * smoothstep(0.85, 1.0, sin(uTime * 1.3))) : vec3(0.0)); }
      else if (k == 7) {
        // the boat: bright inside, dark below, a red line along the edge
        float v = abs(vUv.y * 2.0 - 1.0), worn = noise(vP.xy * vec2(3.0, 14.0)) * 0.5 + noise(vP.xz * 7.0) * 0.5; bool in1 = vF.w > 0.5;
        float end = smoothstep(0.62, 0.9, abs(vUv.x * 2.0 - 1.0)); c = in1 ? mix(vec3(0.10, 0.13, 0.09), vec3(0.20, 0.22, 0.14), worn) : mix(vec3(0.045, 0.085, 0.045), vec3(0.15, 0.20, 0.10), worn); c = mix(c, mix(vec3(0.05, 0.20, 0.30), vec3(0.12, 0.36, 0.46), worn), end * (in1 ? 1.0 : 0.6));
        if (v > 0.95) c = vec3(0.40, 0.46, 0.34); c *= 0.75 + 0.4 * worn;
      } else if (k == 9) c = vec3(0.98, 0.96, 0.90) * (0.8 + 0.3 * noise(vP.xy * 14.0));
      else if (k == 11) { c = mix(vec3(0.20, 0.17, 0.13), vec3(0.42, 0.24, 0.12), smoothstep(0.4, 0.75, fbm(vP.xy * 1.9 + s))) * (0.75 + 0.5 * noise(vP.yz * 8.0)); }
      else if (k == 12) { float a = texture2D(tBark, vW.xz * vec2(0.13, 0.5)).g; c = mix(vec3(0.07, 0.065, 0.045), vec3(0.30, 0.34, 0.17), smoothstep(0.25, 0.6, a)) * 0.9; }
      vec3 l = light(vW, n); if (k == 2 || k == 7 || k == 9) l += vec3(0.10, 0.11, 0.07) * max(-n.y, 0.0) + 0.04; // the water throws some back
      gl_FragColor = vec4(smoke(c * l, vW) + glow, 1.0);
    }`,
});

/** Duckweed, seen almost edge-on: smooth and pale where the light lies on it, with the track of the boat in it. */
export const water = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: 'varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
  fragmentShader: /* glsl */ `varying vec3 vW; uniform sampler2D tTrail, tConcrete; ${COMMON}
    float streaks(vec2 p, float sx, float sz) { return noise(p * vec2(sx, sz)) * 0.62 + noise(p * vec2(sx, sz) * 2.3 + 5.0) * 0.38; }
    void main() {
      vec2 p = vW.xz; float z = p.y, a = streaks(p + vec2(p.y * 0.8, 0.0), 0.035, 0.11), b = streaks(p + 40.0, 0.075, 0.22), dirt = texture2D(tConcrete, p / vec2(15.0, 21.0)).g, px = fwidth(z);
      float open = texture2D(tTrail, vec2(p.x / ${f(TRAIL.x * 2)} + 0.5, z / ${f(TRAIL.z * 2)} + 0.5)).r * smoothstep(39.0, 34.0, abs(z));
      // three depths: lit across the middle, greener in front, then shade
      float edge = z + 9.0 * (a - 0.5) + 0.10 * (p.x - uBoat.x) * 0.5;
      vec3 mid = vec3(0.45, 0.52, 0.34), c = mix(mid, vec3(0.235, 0.265, 0.185), smoothstep(23.0, 38.0, z + 8.0 * (b - 0.5)));
      float band = smoothstep(21.0, 13.0, edge) * smoothstep(-27.0, -17.0, z + 7.0 * (a - 0.5)), g = mix(0.62, 1.0, gap(p.x));
      vec3 lit = mix(vec3(0.62, 0.73, 0.45), vec3(0.78, 0.86, 0.57), smoothstep(0.36, 0.66, b)); lit = mix(lit, vec3(0.93, 0.97, 0.66), smoothstep(0.54, 0.68, a * 0.6 + b * 0.4) * 0.9); lit = mix(lit, vec3(0.45, 0.60, 0.33), smoothstep(0.50, 0.30, a) * 0.7);
      c = mix(c, lit * g, band * (1.0 - 0.15 * uDay));
      // the far side: a dark line of weed, then nothing
      float far = smoothstep(-16.0, -27.0, z + 9.0 * (b - 0.5)); c = mix(c, vec3(0.20, 0.235, 0.16) * (0.5 + b), far); c = mix(c, mix(NIGHT * 0.85, vec3(0.42, 0.48, 0.36), uDay), smoothstep(-30.0, -52.0, z) * (1.0 - 0.6 * uOpen));
      c *= 0.84 + 0.34 * dirt;
      // dark gaps in the weed: few and long, more of them in front; pads with a little red and blue
      float gaps = smoothstep(0.64, 0.80, streaks(p + 9.0, 0.22, 0.85)) * mix(0.22, 0.62, smoothstep(12.0, 27.0, z)) * smoothstep(1.6, 0.5, px); c = mix(c, vec3(0.085, 0.10, 0.065), gaps);
      float pad = smoothstep(0.60, 0.66, noise(p * vec2(0.55, 2.3) + 3.0)) * smoothstep(0.45, 0.62, noise(p * vec2(0.07, 0.25) + 31.0)) * smoothstep(17.0, 24.0, z), tint = hash(floor(p * vec2(1.3, 4.0)));
      c = mix(c, vec3(0.10, 0.115, 0.085), pad * 0.75); c = mix(c, tint > 0.5 ? vec3(0.50, 0.30, 0.29) : vec3(0.20, 0.27, 0.33), pad * step(0.72, fract(tint * 7.0)) * 0.7);
      // where the boat went, and the shade it throws away from the light
      c = mix(c, c * vec3(0.50, 0.56, 0.48), smoothstep(0.15, 0.8, open)); vec2 d = p - uBoat.xz; float shade = smoothstep(5.0, 3.6, abs(d.x)) * smoothstep(1.5, 0.35, abs(d.y - 0.2)) + 0.75 * smoothstep(3.0, 4.5, d.x) * smoothstep(13.0, 6.0, d.x) * smoothstep(0.9, 0.1, abs(d.y + 0.2)); c *= 1.0 - 0.72 * min(shade, 1.0) * (1.0 - 0.4 * uDay);
      // lamps, eyes and the gate
      vec3 l = light(vec3(p.x, 0.0, z), vec3(0.0, 1.0, 0.0)) - vec3(1.02, 1.01, 0.87) * 0.40 * (z > -30.0 ? gap(p.x) : 1.0) - 0.5; c += c * max(l, 0.0) * 0.5 * (1.0 - uDay);
      float rip = 0.5 + 0.5 * noise(vec2(p.x * 0.5, z * 1.2 - uTime * 0.5));
      for (int i = 0; i < 4; i++) { c += vec3(0.50, 0.85, 0.42) * uEye[i].w * 0.28 * rip * exp(-pow(abs(p.x - uEye[i].x) / 3.6, 2.0)) * smoothstep(8.0, -50.0, z); c += vec3(1.0, 0.88, 0.6) * uI[i] * 0.26 * rip * exp(-pow(abs(p.x - uA[i].x) / 2.2, 2.0)) * smoothstep(9.0, -10.0, z); }
      c = mix(c, vec3(0.93, 0.93, 0.68) * (0.55 + 0.45 * rip), uOpen * exp(-pow(abs(p.x) / 24.0, 6.0)) * smoothstep(10.0, -45.0, z) * 0.85);
      gl_FragColor = vec4(mix(c, vec3(0.58, 0.63, 0.52), uDay * smoothstep(-40.0, -160.0, z) * 0.7), 1.0);
    }`,
});

/** A beam: a flat strip from lamp to target that always faces you, full of dust. */
export function beamMaterial(i: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uWhich: { value: i } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `uniform vec3 uA[4], uB[4]; uniform int uWhich; varying vec2 vUv; varying vec3 vW;
      void main() { vec3 a = uA[uWhich], b = uB[uWhich], w = mix(a, b, uv.x), d = normalize(b - a), s = normalize(cross(d, cameraPosition - w)); w += s * (uv.y - 0.5) * 2.0 * mix(0.75, 2.5, uv.x); vUv = uv; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: /* glsl */ `uniform int uWhich; varying vec2 vUv; varying vec3 vW; ${COMMON}
      void main() { float y = abs(vUv.y - 0.5) * 2.0, core = exp(-y * y * 5.0), dust = 0.65 + 0.5 * fbm(vW.xy * 0.35 + vec2(-uTime * 0.12, uTime * 0.05)); gl_FragColor = vec4(vec3(1.0, 0.93, 0.68) * core * dust * (1.0 - y * y) * uI[uWhich] * mix(0.50, 0.20, vUv.x) * (1.0 - 0.6 * uDay), 1.0); }`,
  });
}

export const mesh = (g: THREE.BufferGeometry, m: THREE.Material = material) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };
export function buildSky(): THREE.Mesh {
  const m = mesh(skyTriangle(), new THREE.ShaderMaterial({
    depthWrite: false, uniforms: U, vertexShader: SKY_VERTEX.replace('varying vec3 vD;', 'varying vec3 vD; varying vec2 vS;').replace('vec4(position.xy, 1.0, 1.0);', 'vec4(position.xy, 1.0, 1.0); vS = position.xy;'),
    fragmentShader: `varying vec2 vS; ${COMMON} void main() { gl_FragColor = vec4(air(vS), 1.0); }`,
  }));
  m.renderOrder = 1;
  return m;
}
