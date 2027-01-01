import * as THREE from 'three';
import { NOISE } from '../shared/sunmap';
import { SKY_VERTEX, skyTriangle } from '../shared/real';
import { RING } from './layout';

/**
 * The painted look: everything starts in a brown near-black and exists only as
 * far as light reaches it. One function, `light()`, knows every lamp there is.
 */
/** Kind 6 is left out: `Ink` gives it to undersides, which are stone here. */
export const K = { stone: 0, ring: 1, paint: 2, wood: 3, leaf: 4, eye: 5, lens: 14, hull: 7, cloth: 8, bone: 9, gate: 10, metal: 11, mud: 12 } as const;
/** `seed` of a painted thing: its colour. */
export const C = { shirt: 0, sarong: 1, skin: 2, scarf: 3, crate: 4, red: 5, pole: 6 } as const;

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
  tTrail: { value: null as THREE.Texture | null },
};
export const TRAIL = { x: 110, z: 40, w: 880, h: 160 };
const f = (v: number) => v.toFixed(3);

export const COMMON = /* glsl */ `
  uniform float uTime, uI[4], uOpen, uDay, uLevel; uniform vec3 uA[4], uB[4], uBoat; uniform vec4 uEye[4];
  ${NOISE}
  const vec3 NIGHT = vec3(0.088, 0.081, 0.073);
  /** What lies behind everything: smoke, a little lighter to the left. */
  vec3 air(vec2 q) {
    float s = fbm(q * 2.2 + uTime * 0.004);
    vec3 c = NIGHT * (0.72 + 0.55 * s) + vec3(0.040, 0.037, 0.034) * smoothstep(0.1, -0.9, q.x) * smoothstep(-0.2, 0.8, q.y);
    vec3 day = mix(vec3(0.62, 0.68, 0.50), vec3(0.36, 0.44, 0.40), smoothstep(-0.4, 0.9, q.y)) * (0.86 + 0.28 * s);
    return mix(c, day, uDay);
  }
  /** The gap in the dark: one stays before the ring, a weaker one goes with the boat. */
  float gap(float x) { return max(exp(-pow(abs(x - 6.0) / 33.0, 4.0)), 0.72 * exp(-pow(abs(x - uBoat.x) / 19.0, 4.0))); }
  vec3 light(vec3 p, vec3 n) {
    // from the upper left, through a gap nobody has found
    float key = max(dot(n, normalize(vec3(-0.78, 0.42, 0.46))), 0.0), up = smoothstep(44.0, 9.0, p.y);
    float shaft = gap(p.x), wall = smoothstep(26.0, 40.0, p.x) * smoothstep(110.0, 60.0, p.x);
    float deep = smoothstep(-20.0, -34.0, p.z);
    vec3 l = vec3(0.98, 0.97, 0.80) * key * (shaft * (1.0 - deep) + wall * deep * 1.75 + 0.85 * deep * (1.0 - wall)) * mix(0.10, 1.0, up);
    l += vec3(0.095, 0.090, 0.074) + vec3(0.10, 0.10, 0.075) * shaft * (0.4 + 0.6 * max(n.z, 0.0));
    l = mix(l, vec3(1.0, 0.98, 0.82) * (0.34 + 0.95 * key), uDay);
    for (int i = 0; i < 4; i++) {
      if (uI[i] > 0.001) {
        vec3 a = uA[i], ab = uB[i] - a, d = p - a; float u = clamp(dot(d, ab) / dot(ab, ab), 0.0, 1.0); vec3 q = a + ab * u - p; float r2 = dot(q, q), face = 0.35 + 0.65 * max(dot(n, normalize(q + 1e-4)), 0.0);
        l += vec3(1.0, 0.93, 0.70) * uI[i] * face * (1.5 / (1.0 + r2 * 0.10) + 0.30 / (1.0 + r2 * 0.006));
        vec3 e = a - p; l += vec3(1.0, 0.86, 0.58) * uI[i] * 0.9 / (1.0 + dot(e, e) * 0.012);
      }
      vec3 g = uEye[i].xyz - p; l += vec3(0.72, 1.0, 0.62) * uEye[i].w * 1.7 / (1.0 + dot(g, g) * 0.028);
    }
    vec3 b = uBoat + vec3(0.0, 2.0, 2.0) - p; l += vec3(0.42, 0.42, 0.34) / (1.0 + dot(b, b) * 0.035);
    vec3 o = vec3(0.0, 15.0, ${f(RING.z - RING.deep - 6)}) - p; float od = length(o);
    l += vec3(1.0, 0.97, 0.72) * uOpen * (0.25 + 0.75 * max(dot(n, o / od), 0.0)) * 1.5 * exp(-od * 0.013) * smoothstep(44.0, 24.0, length(p.xy - vec2(0.0, 18.0)));
    return l;
  }
  /** Far things sink into the smoke. */
  vec3 smoke(vec3 c, vec3 p) { float d = clamp((-p.z - 20.0) / 190.0, 0.0, 1.0); return mix(c, mix(NIGHT, vec3(0.52, 0.58, 0.46), uDay), d * 0.75); }
  float line(float d, float w, float px) { return 1.0 - smoothstep(w, w + px, d); }
`;

export const material = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec4 aFace; varying vec3 vW, vN, vP; varying vec2 vUv; flat varying vec4 vF; flat varying float vId; uniform float uTime;
    void main() {
      vF = aFace; vUv = uv; vP = position; vId = 0.0; mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix; vId = float(gl_InstanceID);
      #endif
      vec4 w = m * vec4(position, 1.0);
      // leaves give in the wind, more at the tip
      if (abs(aFace.z - 4.0) < 0.5) w.x += uv.y * uv.y * 0.16 * sin(uTime * 0.9 + w.x * 0.5 + w.z) * (1.0 + 0.5 * sin(uTime * 2.3 + w.x));
      vW = w.xyz; vN = mat3(m) * normal; gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN, vP; varying vec2 vUv; flat varying vec4 vF; flat varying float vId;
    ${COMMON}
    /** Old machinery: plates in plates, slots, stains. x brightness, y how deep, z moss. */
    vec3 plates(vec2 p, vec2 size, float seed) {
      vec2 fw = fwidth(p) + 1e-4; float px = max(fw.x, fw.y), v = 1.0, deep = 0.0;
      vec2 off = vec2(seed * 37.0, seed * 91.0);
      for (int k = 0; k < 3; k++) {
        vec2 cell = k == 0 ? vec2(7.0, 4.4) : k == 1 ? vec2(2.6, 1.7) : vec2(0.9, 0.55);
        float fade = clamp(cell.y / (px * 3.0) - 0.5, 0.0, 1.0); if (fade <= 0.0) break;
        vec2 q = p / cell + off; q.x += 0.5 * hash(vec2(floor(q.y), seed * 13.0 + float(k))); vec2 id = floor(q), g = (fract(q) - 0.5) * cell; float h = hash(id + float(k) * 17.0), h2 = hash(id + 41.0);
        // only some cells carry a plate of their own
        vec2 half1 = cell * vec2(0.22 + 0.26 * h2, 0.20 + 0.27 * hash(id + 77.0)); float box = max(abs(g.x) - half1.x, abs(g.y) - half1.y);
        float on = step(k == 0 ? 0.35 : k == 1 ? 0.60 : 0.74, h) * fade;
        v *= 1.0 + on * step(box, 0.0) * (h2 - 0.55) * 0.55;
        v *= 1.0 - on * (k == 2 ? 0.25 : 0.5) * line(abs(box), 0.03, px); v *= 1.0 + on * 0.35 * line(abs(box + 0.10), 0.03, px) * step(0.0, g.y);
        // rows of dark slots
        if (k == 1 && h > 0.86) { float s = step(abs(fract(p.x / 0.42) - 0.5), 0.27) * step(box, -0.1); deep = max(deep, s * fade); }
        if (k == 0 && h2 > 0.84) deep = max(deep, step(box, -0.3) * 0.75 * fade);
      }
      float stain = smoothstep(0.50, 0.85, noise(vec2(p.x * 1.3 + off.x, p.y * 0.10)) * 0.7 + noise(vec2(p.x * 4.0, p.y * 0.35 + off.y)) * 0.3);
      v *= 1.0 - 0.45 * stain; v *= 0.72 + 0.56 * fbm(p * 0.45 + off);
      // moss hangs from every ledge
      float top = size.y - p.y, run = noise(vec2(p.x * 1.1 + off.y, 3.0)) * 0.6 + noise(vec2(p.x * 4.3, 9.0)) * 0.4;
      float moss = smoothstep(0.0, 0.16, run * run * 4.0 - top * 0.62) * 0.8 + smoothstep(0.64, 0.80, fbm(p * 0.5 + off.yx)) * 0.35;
      return vec3(v, deep, min(moss, 1.0) * (0.45 + 0.55 * noise(p * vec2(6.0, 2.0))));
    }
    void main() {
      int k = int(vF.z + 0.5); float s = vF.w, ids = vId * 0.37; vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      vec3 c = vec3(0.5), glow = vec3(0.0); vec2 p = vUv;
      if (k == 10) {
        // the dark inside, and what is on the other side of it
        vec2 q = (vW.xy - vec2(0.0, ${f(RING.y)})) / ${f(RING.inner)}; float r = length(q), edge = uOpen * 1.12 + 0.03 * sin(atan(q.y, q.x) * 9.0) * uOpen - r;
        vec3 dark = NIGHT * (0.5 + 0.5 * fbm(vW.xy * 0.06 + uTime * 0.01)); float h = vW.y;
        vec3 sky = mix(vec3(0.98, 0.95, 0.66), vec3(0.48, 0.64, 0.56), smoothstep(2.0, 50.0, h + 7.0 * fbm(vW.xy * 0.07 + uTime * 0.012)));
        for (int i = 0; i < 3; i++) { float z = float(i), w = 9.0 - z * 2.3, id = floor(vW.x / w + z * 3.7), t = hash(vec2(id, z + 2.0)), x = abs(fract(vW.x / w + z * 3.7) - 0.5) * w; float tall = (7.0 + 19.0 * t * t) * (1.0 - z * 0.24) * (1.0 - 0.5 * smoothstep(0.0, 9.0, abs(vW.x) * 0.0 + 4.0 * t)); sky = mix(sky, mix(vec3(0.62, 0.70, 0.52), vec3(0.34, 0.45, 0.38), z * 0.5), step(x, (0.7 + 1.2 * hash(vec2(id, 9.0))) * (1.0 - 0.72 * step(tall * 0.68, h))) * step(h, tall) * 0.72); }
        c = mix(dark, sky * 1.08, smoothstep(0.0, 0.05, edge)); c += vec3(1.0, 0.95, 0.65) * exp(-abs(edge) * 26.0) * smoothstep(0.0, 0.05, uOpen) * step(uOpen, 0.995) * 0.8;
        gl_FragColor = vec4(c, 1.0); return;
      }
      if (k <= 1 || k == 6) {
        vec3 t = plates(p, vF.xy, s + ids); bool flat1 = abs(n.y) > 0.7;
        c = mix(vec3(0.66, 0.62, 0.50), vec3(0.52, 0.53, 0.47), noise(p * 0.2 + s * 9.0)) * t.x; if (k == 1) c = mix(c, vec3(0.50, 0.49, 0.45) * t.x, 0.6);
        c = mix(c, vec3(0.055, 0.050, 0.042), t.y * 0.85); vec3 green = mix(vec3(0.20, 0.26, 0.09), vec3(0.38, 0.46, 0.18), noise(p * 2.3)); c = mix(c, green, flat1 ? 0.75 * noise(p * 0.8) : t.z);
        c = mix(c, vec3(0.13, 0.15, 0.08), 0.75 * smoothstep(1.6, 0.0, vW.y - uLevel)); // the tide line
      } else if (k == 2) {
        int i = int(s + 0.5);
        if (i == 0) c = mix(vec3(0.34, 0.07, 0.07), vec3(0.72, 0.64, 0.50), step(0.5, fract(vP.y * 11.0 + vP.x * 1.5)));
        else if (i == 1) { c = vec3(0.92, 0.66, 0.10); vec2 q = vec2(vUv.x * 14.0, vP.y * 9.0); c = mix(c, vec3(0.55, 0.16, 0.06), step(length(fract(q) - 0.5), 0.24)); c *= 0.75 + 0.35 * vUv.y; }
        else if (i == 2) c = vec3(0.30, 0.17, 0.10); else if (i == 3) c = mix(vec3(0.62, 0.48, 0.20), vec3(0.28, 0.12, 0.07), step(0.55, fract(vP.y * 16.0 + vP.x * 6.0)));
        else if (i == 4) c = vec3(0.36, 0.25, 0.14) * (0.7 + 0.5 * step(0.12, fract(vP.y * 7.0))); else if (i == 5) c = vec3(0.62, 0.14, 0.07); else c = vec3(0.62, 0.40, 0.18) * (0.8 + 0.3 * noise(vP.yy * 9.0));
      } else if (k == 3) { float g = noise(vec2(vUv.x * 34.0 + s * 9.0, vP.y * 1.1)) * 0.6 + noise(vec2(vUv.x * 90.0, vP.y * 2.5)) * 0.4; c = mix(vec3(0.07, 0.060, 0.052), vec3(0.34, 0.30, 0.25), smoothstep(0.25, 0.8, g)); c = mix(c, vec3(0.20, 0.27, 0.08), smoothstep(1.0, 0.0, vW.y - uLevel) * 0.6); }
      else if (k == 4) { c = mix(vec3(0.07, 0.10, 0.045), vec3(0.20, 0.29, 0.09), vUv.y * 0.7 + 0.5 * hash(vec2(vId, 3.0))) * (s > 0.5 ? 0.55 : 1.15); if (s > 0.5) n = vec3(0.0, 0.3, 0.95); }
      else if (k == 5) {
        // an eye: glass rings, a lid of moss while it sleeps
        int i = int(s + 0.5); float w = uEye[i].w; vec2 q = vUv * 2.0 - 1.0; float r = length(q), rings = 0.5 + 0.5 * cos(r * 26.0);
        c = mix(vec3(0.09, 0.10, 0.085), vec3(0.24, 0.27, 0.21), rings) * (1.1 - r * 0.5); c = mix(c, vec3(0.16, 0.22, 0.07), step(0.3, noise(q * 3.0 + s * 7.0)) * 0.6 * (1.0 - w));
        glow = mix(vec3(0.62, 1.0, 0.52), vec3(1.0, 1.0, 0.86), smoothstep(0.7, 0.0, r)) * w * (0.75 + 0.35 * rings) * 1.25;
      } else if (k == 14) { float r = length(vUv * 2.0 - 1.0); c = vec3(0.30, 0.36, 0.34); int i = int(s + 0.5); float on = s > 3.5 ? 0.0 : uI[i]; glow = vec3(1.0, 0.96, 0.80) * on * (1.5 - r) + (s > 3.5 ? vec3(0.55, 0.72, 0.62) * (0.55 + 1.3 * smoothstep(0.85, 1.0, sin(uTime * 1.3))) : vec3(0.0)); }
      else if (k == 7) {
        // the boat: bright inside, dark below, a red line along the edge
        float v = abs(vUv.y * 2.0 - 1.0), worn = noise(vP.xy * vec2(3.0, 14.0)) * 0.5 + noise(vP.xz * 7.0) * 0.5; bool in1 = vF.w > 0.5;
        c = in1 ? mix(vec3(0.05, 0.38, 0.44), vec3(0.16, 0.58, 0.62), worn) : mix(vec3(0.05, 0.11, 0.075), vec3(0.10, 0.20, 0.12), worn); if (!in1 && v > 0.62) c = mix(vec3(0.04, 0.30, 0.40), vec3(0.09, 0.44, 0.54), worn);
        if (v > 0.96) c = vec3(0.58, 0.16, 0.08); if (!in1 && abs(v - 0.60) < 0.025) c = vec3(0.70, 0.60, 0.34); c *= 0.75 + 0.4 * worn;
      } else if (k == 9) c = vec3(0.86, 0.83, 0.74) * (0.8 + 0.3 * noise(vP.xy * 14.0));
      else if (k == 11) { c = mix(vec3(0.20, 0.17, 0.13), vec3(0.42, 0.24, 0.12), smoothstep(0.4, 0.75, fbm(vP.xy * 1.9 + s))) * (0.75 + 0.5 * noise(vP.yz * 8.0)); }
      else if (k == 12) c = mix(vec3(0.10, 0.085, 0.055), vec3(0.19, 0.25, 0.08), smoothstep(0.35, 0.7, fbm(vW.xz * 0.7)));
      vec3 l = light(vW, n); if (k == 2 || k == 7 || k == 9) l += 0.07; // the boat is never quite lost
      // a loaded brush: light arrives in dabs
      float dab = 0.86 + 0.28 * noise(vW.xy * 1.7 + vW.z); c = c * l * dab;
      gl_FragColor = vec4(smoke(c, vW) + glow, 1.0);
    }`,
});

/** Duckweed, seen almost edge-on, with the track of the boat in it. */
export const water = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: 'varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
  fragmentShader: /* glsl */ `varying vec3 vW; uniform sampler2D tTrail; ${COMMON}
    void main() {
      vec2 p = vW.xz; float px = fwidth(p.y) + 1e-4, far = smoothstep(0.6, 3.0, px);
      float a = fbm(p * vec2(0.055, 0.42)), b = fbm(p * vec2(0.20, 1.5) + 9.0), e = noise(p * vec2(1.3, 6.5)), fine = noise(p * vec2(4.0, 17.0) + uTime * 0.05);
      float open = texture2D(tTrail, vec2(p.x / ${f(TRAIL.x * 2)} + 0.5, p.y / ${f(TRAIL.z * 2)} + 0.5)).r * smoothstep(39.0, 34.0, abs(p.y));
      float weed = smoothstep(0.34, 0.50, a * 0.55 + b * 0.35 + mix(e, 0.5, far) * 0.18); weed *= 1.0 - smoothstep(0.2, 0.75, open + 0.25 * (b - 0.5));
      weed = mix(weed, 0.18, smoothstep(-18.0, -50.0, p.y) * step(abs(p.x), 30.0) * uOpen);
      vec3 green = mix(vec3(0.27, 0.35, 0.22), vec3(0.50, 0.59, 0.37), smoothstep(0.35, 0.68, b * 0.6 + mix(e, 0.5, far) * 0.4)); green = mix(green, vec3(0.72, 0.76, 0.55), smoothstep(0.54, 0.70, a) * 0.8);
      vec3 deep = vec3(0.045, 0.052, 0.036);
      // light falls on a band of the water and leaves the front in shade
      vec3 l = light(vec3(p.x, 0.0, p.y), vec3(0.0, 1.0, 0.0)); float band = smoothstep(-15.0, -8.5, p.y + 3.0 * (a - 0.5)) * smoothstep(5.0, 1.5, p.y + 5.0 * (a - 0.5) + 1.6 * (e - 0.5));
      float shaft = gap(p.x); l += vec3(1.10, 1.06, 0.66) * shaft * (band * 1.55 + 0.12) * (1.0 - uDay); l += uDay * vec3(0.25, 0.25, 0.18) * band;
      vec3 c = mix(deep, green, weed) * l * (0.85 + 0.3 * fine); c = 1.0 - exp(-c * 1.15); // bright places go pale, not neon
      // red and blue specks in the shade, as in an old print
      float sp = step(0.955, hash(floor(p * vec2(3.0, 9.0)))) * (1.0 - far) * smoothstep(1.0, 6.0, p.y); c += sp * (hash(floor(p * vec2(3.0, 9.0)) + 5.0) > 0.5 ? vec3(0.34, 0.12, 0.13) : vec3(0.10, 0.18, 0.26)) * (0.16 + l * 0.5);
      // what shines lies on the open water as well
      float gaps = 1.0 - weed * 0.75, rip = 0.5 + 0.5 * noise(vec2(p.x * 0.5, p.y * 2.2 - uTime * 0.5));
      for (int i = 0; i < 4; i++) { c += vec3(0.60, 0.95, 0.52) * uEye[i].w * 0.34 * gaps * rip * exp(-pow(abs(p.x - uEye[i].x) / 3.4, 2.0)) * smoothstep(8.0, -50.0, p.y); c += vec3(1.0, 0.88, 0.6) * uI[i] * 0.30 * gaps * rip * exp(-pow(abs(p.x - uA[i].x) / 2.2, 2.0)) * smoothstep(9.0, -10.0, p.y); }
      c += vec3(1.0, 0.95, 0.66) * uOpen * (0.25 + 0.75 * gaps) * rip * 0.75 * exp(-pow(abs(p.x) / (17.0 - 0.1 * p.y), 4.0)) * smoothstep(16.0, -48.0, p.y);
      gl_FragColor = vec4(smoke(c, vec3(p.x, 0.0, p.y * 0.8)), 1.0);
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
