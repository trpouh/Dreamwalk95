import * as THREE from 'three';
import { REAL, SKY_VERTEX, skyTriangle } from '../shared/real';
import { NOISE } from '../shared/sunmap';
import { CABIN, DECK, FAR, PANELS, TV, VENDING } from './layout';

/**
 * Four in the morning under fluorescent tubes. Every lamp is a rectangle that
 * both lights things and shows up, blurred, in whatever is shiny.
 */
export const M = { floor: 0, wall: 1, ceiling: 2, seat: 3, metal: 4, deck: 5, hull: 6, cloth: 7, skin: 8, rubber: 9, lamp: 10, print: 11, tv: 12, vend: 13, counter: 14, bulb: 15, live: 16, water: 17, ember: 18 } as const;

export const U = {
  uTime: { value: 0 },
  /** Brightness of each ceiling panel. */
  uPanel: { value: PANELS.map(() => 1) },
  /** Colour the television throws into the room. */
  uTv: { value: new THREE.Vector3(0.4, 0.5, 0.7) },
  /** 0 late film, 1 the chart of the crossing, 2 no signal, 3 off. */
  uChannel: { value: 0 },
  uVend: { value: 1 },
  /** How clearly the windows show the room. */
  uGlass: { value: 0 },
  /** 0..1: the far light comes closer, at last. */
  uNear: { value: 0 },
  /** The lamps along the deck. */
  uBulk: { value: 1 },
  /** The seats seen from above: what stands between the floor and the ceiling. */
  tTop: { value: null as THREE.Texture | null },
  tPrint: { value: null as THREE.Texture | null },
  tLive: { value: null as THREE.Texture | null },
  /** The room mirrored in the windows of either side. */
  tMirrorL: { value: null as THREE.Texture | null },
  tMirrorR: { value: null as THREE.Texture | null },
  uMirror: { value: 0 },
  uScreen: { value: new THREE.Vector2(1, 1) },
  /** While the mirrored room is drawn: which side's window plane it is mirrored in, -1 or 1. */
  uFlip: { value: 0 },
  /** How far the ship leans: roll and pitch. The sea tilts, the room does not. */
  uLean: { value: new THREE.Vector2() },
};
/** Area seen by the map from above: half width and z range. */
export const TOP = { w: 8, z0: -15, z1: 16 };

const f = (v: number) => v.toFixed(3);
const COMMON = /* glsl */ `
  uniform float uTime, uPanel[10], uChannel, uVend, uFlip, uBulk; uniform vec3 uTv; uniform vec2 uLean, uScreen; uniform sampler2D tTop, tPrint, tLive;
  ${NOISE}
  ${REAL}
  vec3 film(vec3 c) { c *= 0.95; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
  const vec3 TUBE = vec3(0.86, 1.0, 0.93);
  vec3 night(vec3 d) {
    float y = max(d.y, 0.0);
    vec3 c = mix(vec3(0.0030, 0.0040, 0.0056), vec3(0.0012, 0.0015, 0.0024), smoothstep(0.0, 0.5, y));
    return c * (0.7 + 0.6 * fbm(d.xz / (y + 0.25) * 1.2 + uTime * 0.004));
  }
  /** The one light: a point, a breath of haze round it. */
  uniform float uNear;
  /** A harbour: what the one light turns into once the ship may land. */
  vec3 harbour(vec3 d) {
    vec3 F = normalize(vec3(${f(FAR.x)}, ${f(FAR.y)}, ${f(FAR.z)})), T = normalize(vec3(-F.z, 0.0, F.x)), c = vec3(0.0);
    for (int i = 0; i < 14; i++) { float k = float(i) - 6.5, h = fract(k * 0.377 + 5.0); float a = distance(d, normalize(F + T * (k * 0.030 + 0.012 * sin(k * 9.0)) * uNear + vec3(0.0, (0.002 + 0.018 * h * h) * uNear, 0.0))); c += mix(vec3(1.0, 0.70, 0.36), vec3(0.75, 0.88, 1.0), step(0.72, h)) * (2.2 * smoothstep(0.0018, 0.0008, a) + 0.035 * exp(-a * 90.0)); }
    return c * smoothstep(0.05, 0.5, uNear);
  }
  vec3 lone(vec3 d) { float a = distance(d, normalize(vec3(${f(FAR.x)}, ${f(FAR.y)}, ${f(FAR.z)}))); return vec3(1.0, 0.74, 0.40) * (3.2 * smoothstep(0.0021, 0.0011, a / (1.0 + 3.0 * uNear)) + 0.05 * exp(-a * 70.0 / (1.0 + uNear)) + 0.012 * exp(-a * 14.0)) * (0.93 + 0.07 * sin(uTime * 0.7)); }
`;

const LIT = /* glsl */ `
  /** What a lamp in the shape of a rectangle adds: centre, half axes, the way it faces. */
  vec3 area(vec3 p, vec3 n, vec3 v, vec3 c, vec3 hx, vec3 hy, vec3 face, vec3 col, vec3 dif, vec3 f0, float rough) {
    vec3 l = c - p; float d2 = dot(l, l), d = sqrt(d2); l /= d;
    float size = 4.0 * length(hx) * length(hy), out1 = max(dot(-l, face), 0.0);
    vec3 o = dif * clamp((dot(n, l) + 0.12) / 1.12, 0.0, 1.0) * out1 * size / (d2 * 3.14 + size);
    // its reflection, softer on rough things and further away
    vec3 r = reflect(-v, n); float t = dot(c - p, face) / min(dot(r, face), -1e-3);
    if (dot(r, face) < 0.0 && t > 0.0) {
      vec3 h = p + r * t - c; float lx = length(hx), ly = length(hy), b = 0.012 + rough * rough * t * 0.9;
      float sx = abs(dot(h, hx / lx)) - lx, sy = abs(dot(h, hy / ly)) - ly;
      float m = smoothstep(b, -b, sx) * smoothstep(b, -b, sy) * min(1.0, lx * ly / ((lx + b * 0.5) * (ly + b * 0.5)));
      o += (f0 + (1.0 - f0) * pow(1.0 - max(dot(n, v), 0.0), 5.0)) * m * (1.0 - rough * 0.6);
    }
    return o * col;
  }
  /** How much of the ceiling a spot can see past the seats: a wide, soft look at the map from above. */
  float open(vec3 p, float spread) {
    float s = 0.0, turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int i = 0; i < 9; i++) {
      float a = turn + float(i) * 2.4, r = sqrt((float(i) + 0.5) / 9.0) * spread;
      vec2 q = p.xz + vec2(cos(a), sin(a)) * r, uv = vec2(q.x / ${f(TOP.w * 2)} + 0.5, (${f(TOP.z1)} - q.y) / ${f(TOP.z1 - TOP.z0)});
      s += step((1.0 - texture(tTop, uv).r) * 3.0 - 0.25, p.y + 0.05 + r * 0.25);
    }
    return s / 9.0;
  }
`;

export const material = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    invariant gl_Position;
    attribute vec4 aFace; varying vec3 vW, vN, vP; varying vec2 vUv; flat varying vec2 vKind; flat varying float vId;
    void main() {
      mat4 m = modelMatrix; vKind = aFace.zw; vId = 0.0;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix; vId = float(gl_InstanceID);
      #endif
      vec4 w = m * vec4(position, 1.0); vW = w.xyz; vN = mat3(m) * normal; vP = position; vUv = uv;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN, vP; varying vec2 vUv; flat varying vec2 vKind; flat varying float vId;
    ${COMMON} ${LIT}
    /** What nobody is watching. */
    vec3 tv(vec2 p) {
      vec3 c; float t = uTime;
      if (uChannel < 0.5) {
        // an old film: a coast road at dusk, seen from a car, cut every few seconds
        float shot = floor(t / 7.0), k = hash(vec2(shot, 2.0)); vec2 q = p; q.x += sin(t * 1.3) * 0.004;
        if (k < 0.45) { float hz = 0.52 + 0.05 * k; c = mix(vec3(0.75, 0.42, 0.25), vec3(0.16, 0.20, 0.34), smoothstep(hz, 1.0, q.y)); float z = 0.12 / max(0.01, hz - q.y); if (q.y < hz) { c = vec3(0.08, 0.085, 0.10); float x = (q.x - 0.5) * z * 8.0; c += vec3(0.5, 0.45, 0.3) * smoothstep(0.10, 0.04, abs(x)) * step(0.5, fract(z * 2.0 + t * 1.6)); c = mix(vec3(0.10, 0.10, 0.09), c, smoothstep(2.6, 2.4, abs(x))); } c = mix(c, vec3(0.05), step(q.y, hz + 0.05 * noise(vec2(q.x * 7.0 + t * 0.1, shot))) * step(hz, q.y)); }
        else if (k < 0.75) { float d = length((q - vec2(0.62 + 0.01 * sin(t * 0.6), 0.52)) * vec2(1.5, 1.0)), s = length((q - vec2(0.62, 0.02)) * vec2(0.9, 1.0)); c = mix(vec3(0.13, 0.17, 0.22), vec3(0.32, 0.30, 0.26), q.x); c = mix(c, mix(vec3(0.10, 0.07, 0.06), vec3(0.62, 0.44, 0.33), smoothstep(0.12, -0.1, q.x - 0.62)), smoothstep(0.215, 0.20, d)); c = mix(c, vec3(0.05, 0.05, 0.07), smoothstep(0.32, 0.30, s)); c = mix(c, vec3(0.06, 0.04, 0.03), smoothstep(0.225, 0.21, length((q - vec2(0.635, 0.60)) * vec2(1.4, 1.1))) * step(0.56, q.y + (q.x - 0.62) * 0.4)); }
        else { c = mix(vec3(0.10, 0.14, 0.20), vec3(0.42, 0.44, 0.46), smoothstep(0.35, 0.8, q.y)); c += 0.12 * smoothstep(0.6, 0.8, noise(vec2(q.x * 9.0, q.y * 60.0 - t))) * step(q.y, 0.42); c *= 1.0 - 0.7 * smoothstep(0.03, 0.025, abs(q.x - 0.4)) * step(q.y, 0.7) * step(0.3, q.y); }
        c *= step(0.11, p.y) * step(p.y, 0.89); // letterbox
        c += (hash(floor(p * vec2(320.0, 180.0)) + floor(t * 24.0)) - 0.5) * 0.06;
      } else if (uChannel < 1.5) {
        // the crossing: two islands, a dashed line, and the ship, half-way
        c = mix(vec3(0.03, 0.10, 0.20), vec3(0.04, 0.13, 0.25), noise(p * 6.0));
        vec2 g = abs(fract(p * vec2(8.0, 4.5)) - 0.5); c += 0.025 * step(0.485, max(g.x, g.y));
        float a = length((p - vec2(0.13, 0.66)) * vec2(1.6, 1.0)) + 0.13 * noise(p * 11.0), b = length((p - vec2(0.88, 0.32)) * vec2(1.6, 1.0)) + 0.13 * noise(p * 11.0 + 4.0);
        c = mix(c, vec3(0.36, 0.40, 0.25), smoothstep(0.215, 0.205, min(a, b)));
        vec2 s = vec2(0.24, 0.61), e = vec2(0.77, 0.37), ab = e - s; float u = clamp(dot(p - s, ab) / dot(ab, ab), 0.0, 1.0), d = length((p - s - ab * u) * vec2(1.78, 1.0));
        c = mix(c, vec3(0.80), smoothstep(0.006, 0.003, d) * step(0.45, fract(u * 24.0)));
        c = mix(c, vec3(1.0, 0.35, 0.15), smoothstep(0.022, 0.017, length((p - s - ab * 0.5) * vec2(1.78, 1.0))) * step(0.35, fract(t * 0.6)));
        c = mix(c, vec3(0.02, 0.05, 0.10), step(p.y, 0.13));
      } else c = vec3(hash(floor(p * vec2(240.0, 135.0)) + floor(t * 30.0) * 7.0)) * 0.42 * step(uChannel, 2.5);
      float line = 0.88 + 0.12 * sin(p.y * 800.0);
      return c * line * 1.5;
    }
    void main() {
      if (uFlip != 0.0 && vW.x * uFlip > 7.03) discard;
      vec3 n = normalize(vN), e = vW - cameraPosition; if (gl_FrontFacing == (uFlip != 0.0)) n = -n;
      float d = length(e), px = d * 0.0011; vec3 v = -e / d; int k = int(vKind.x + 0.5); float id = vKind.y;
      bool inside = abs(vW.x) < ${f(CABIN.w + 0.05)} && vW.z > ${f(CABIN.z0 - 0.05)} && vW.z < ${f(CABIN.z1 + 0.05)} && vW.y < 2.6;
      vec2 s = abs(n.y) > 0.7 ? vW.xz : abs(n.x) > abs(n.z) ? vW.zy : vW.xy;
      vec3 alb = vec3(0.5), glow = vec3(0.0), f0 = vec3(0.04), bump = vec3(0.0); float rough = 0.6, metal = 0.0, ao = 1.0;
      float dirt = fbm(s * vec2(0.9, 0.35)), fine = n3(vW * 40.0);
      if (k == 0) {
        // hard-wearing sheet floor: flecks, scuffs along the aisles, a mop has been through at midnight
        float fleck = hash(floor(vW.xz * 260.0 + 3.0 * vec2(n3(vW * 90.0), n3(vW * 90.0 + 7.0)))), keep = 1.0 - smoothstep(0.0015, 0.006, px);
        alb = mix(vec3(0.095, 0.125, 0.155), vec3(0.22, 0.25, 0.27), step(0.80, fleck) * 0.75 * keep + 0.15 * (1.0 - keep)); alb = mix(alb, vec3(0.05), step(fleck, 0.09) * 0.7 * keep);
        float walk = smoothstep(1.3, 0.2, abs(abs(vW.x) - 2.45)) + smoothstep(3.0, 5.0, vW.z);
        alb *= 0.88 + 0.22 * dirt; alb = mix(alb, alb * 0.72, smoothstep(0.55, 0.75, noise(vec2(vW.x * 3.0, vW.z * 11.0))) * 0.35 * walk);
        vec2 seam = abs(fract(vW.xz / vec2(1.98, 40.0)) - 0.5) * vec2(1.98, 40.0); alb *= 1.0 - 0.4 * smoothstep(0.985, 0.988, seam.x) ;
        rough = 0.20 + 0.20 * fbm(vW.xz * vec2(1.4, 3.5)) + 0.10 * walk; bump.xz = (vec2(n3(vW * 7.0), n3(vW * 7.0 + 9.0)) - 0.5) * 0.012;
      } else if (k == 1) {
        // laminate panels with an aluminium strip between them, and a rail of darker board below
        float seam = abs(fract((s.x + 0.35) / 1.05) - 0.5) * 1.05;
        alb = mix(vec3(0.52, 0.495, 0.42), vec3(0.58, 0.555, 0.48), dirt); if (vW.y < 0.86) alb = mix(vec3(0.17, 0.215, 0.25), vec3(0.20, 0.245, 0.28), dirt);
        alb *= 1.0 - 0.25 * smoothstep(0.35, 0.0, vW.y) * (0.5 + fine); rough = 0.38;
        if (seam > 0.512 || abs(vW.y - 0.88) < 0.018) { alb = vec3(0.42); metal = 0.5; rough = 0.6; }
        ao = 0.70 + 0.30 * smoothstep(0.0, 0.5, vW.y) * smoothstep(2.46, 2.2, vW.y);
      } else if (k == 2) {
        vec2 q = fract(vW.xz / 0.6), a = min(q, 1.0 - q) * 0.6; float hole = length(fract(vW.xz * 42.0) - 0.5);
        alb = vec3(0.60, 0.595, 0.555) * (0.92 + 0.12 * dirt); alb *= 1.0 - 0.30 * smoothstep(0.26, 0.16, hole) * (1.0 - smoothstep(0.0015, 0.004, px));
        if (min(a.x, a.y) < 0.012) alb = vec3(0.42); rough = 0.9; ao = 0.8;
        // a stain, somewhere aft
        alb = mix(alb, vec3(0.36, 0.28, 0.17), 0.6 * smoothstep(0.62, 0.55, length(vW.xz - vec2(4.6, 8.4)) + 0.3 * noise(vW.xz * 6.0)));
      } else if (k == 3) {
        // moulded plastic, polished by thirty years of coats
        float who = hash(vec2(vId, 3.0)); alb = mix(vec3(0.62, 0.17, 0.045), vec3(0.56, 0.145, 0.04), who); if (hash(vec2(vId, 8.0)) > 0.94) alb = vec3(0.07, 0.17, 0.30);
        alb *= 0.86 + 0.2 * n3(vP * 9.0 + who * 40.0); alb = mix(alb, vec3(0.45, 0.33, 0.27), 0.14 * smoothstep(0.62, 0.8, n3(vP * vec3(60.0, 14.0, 60.0) + who * 9.0)));
        rough = 0.27 + 0.18 * n3(vP * 14.0 + who * 20.0); bump = (vec3(n3(vW * 190.0), n3(vW * 190.0 + 5.0), n3(vW * 190.0 + 9.0)) - 0.5) * 0.09 * (1.0 - smoothstep(0.001, 0.003, px)); f0 = vec3(0.05);
      } else if (k == 4) { alb = vec3(0.56, 0.57, 0.58) * (0.85 + 0.2 * fine); metal = 0.9; rough = 0.34 + 0.2 * dirt; }
      else if (k == 5) {
        // painted steel with grit in it, wet
        float grit = n3(vec3(vW.xz * 130.0, 1.0)), pool = smoothstep(0.44, 0.60, fbm(vW.xz * vec2(0.7, 0.4) + 3.0)), rust = smoothstep(0.62, 0.72, fbm(vW.xz * 1.7 + 9.0));
        alb = mix(vec3(0.045, 0.10, 0.075), vec3(0.060, 0.050, 0.036), rust * 0.7) * (0.7 + 0.5 * grit); rough = mix(0.55, 0.06, pool); alb *= mix(1.0, 0.55, pool);
        bump.xz = (vec2(grit, n3(vec3(vW.xz * 130.0, 9.0))) - 0.5) * 0.5 * (1.0 - pool) * (1.0 - smoothstep(0.002, 0.012, px));
        if (pool > 0.3) { vec2 q = vW.xz * 9.0; bump.xz += 0.012 * pool * vec2(sin(q.x * 3.0 + uTime * 40.0) , cos(q.y * 3.0 + uTime * 43.0)); }
      } else if (k == 6) {
        // white paint, many coats, rust weeping from every bolt
        vec2 c = vec2(fract(s.x / 1.6) * 1.6, vW.y); float run = smoothstep(0.55, 0.8, noise(vec2(s.x * 9.0, vW.y * 0.7)) * 0.6 + noise(vec2(s.x * 2.3, vW.y * 0.3 + 4.0)) * 0.4);
        alb = vec3(0.60, 0.61, 0.60) * (0.86 + 0.18 * dirt); alb = mix(alb, vec3(0.30, 0.13, 0.05), run * 0.65); alb *= 1.0 - 0.3 * smoothstep(0.012, 0.004, c.x);
        bump = (vec3(f3(vW * 2.1), f3(vW * 2.1 + 4.0), f3(vW * 2.1 + 8.0)) - 0.5) * 0.09; rough = 0.30 + 0.35 * run;
      } else if (k == 7) {
        int w = int(id + 0.5); alb = w == 0 ? vec3(0.055, 0.075, 0.055) : w == 1 ? vec3(0.20, 0.075, 0.075) : w == 2 ? vec3(0.030, 0.032, 0.040) : w == 3 ? vec3(0.075, 0.095, 0.14) : w == 4 ? vec3(0.14, 0.14, 0.15) : w == 5 ? vec3(0.045, 0.055, 0.085) : vec3(0.30, 0.27, 0.23);
        alb *= 0.75 + 0.5 * n3(vP * 70.0); rough = 0.92; bump = (vec3(n3(vP * 28.0), n3(vP * 28.0 + 4.0), n3(vP * 28.0 + 8.0)) - 0.5) * 0.35;
      } else if (k == 8) { alb = vec3(0.42, 0.27, 0.20) * (0.9 + 0.2 * fine) * (id > 0.5 ? 0.22 : 1.0); rough = 0.55; }
      else if (k == 9) { alb = vec3(0.022); rough = 0.6; }
      else if (k == 10) { int i = int(id + 0.5); vec2 q = abs(vUv - 0.5); glow = TUBE * (0.35 + 1.9 * uPanel[i]) * (0.82 + 0.18 * smoothstep(0.10, 0.02, abs(q.y - 0.22))) * step(q.x, 0.492) * uPanel[i] + 0.05; alb = vec3(0.6); }
      else if (k == 11) { vec4 t = texture(tPrint, vUv); alb = t.rgb * t.rgb; rough = 0.35; if (id > 0.5) glow = t.rgb * t.rgb * id; }
      else if (k == 16) { vec4 t = texture(tLive, vUv); glow = t.rgb * t.rgb * 2.2; alb = vec3(0.02); rough = 0.25; }
      else if (k == 12) { glow = tv(vUv); alb = vec3(0.01); rough = 0.12; }
      else if (k == 13) { vec4 t = texture(tPrint, vUv); glow = t.rgb * t.rgb * 1.15 * uVend; alb = t.rgb * 0.2; rough = 0.10; }
      else if (k == 14) { alb = mix(vec3(0.30, 0.33, 0.35), vec3(0.36, 0.39, 0.41), step(0.5, fract(vW.y * 11.0))) ; metal = 0.6; rough = 0.45; if (abs(n.y) < 0.5) bump.y = cos(vW.y * 69.0) * 0.35; }
      else if (k == 15) glow = vec3(3.4, 2.5, 1.5) * (0.02 + 0.98 * uBulk);
      else if (k == 18) glow = vec3(2.6, 0.55, 0.10) * (0.55 + 0.45 * smoothstep(0.2, 0.9, sin(uTime * 0.8)));
      n = normalize(n + bump); f0 = mix(f0, alb, metal); vec3 dif = alb * (1.0 - metal), o = glow;
      vec3 R = reflect(-v, n); float fres = pow(1.0 - max(dot(n, v), 0.0), 5.0);
      if (k != 10 && k != 12 && k != 15 && k != 18) {
        if (inside) {
          float see = k == 2 ? 1.0 : open(vW, k == 0 ? 0.62 : 0.4), sum = 0.0;
          for (int i = 0; i < 10; i++) {
            vec3 c = vec3(i % 2 == 0 ? -3.2 : 3.2, ${f(CABIN.h - 0.012)}, -10.5 + 5.5 * float(i / 2)); sum += uPanel[i] * exp(-abs(vW.z - c.z) * 0.22);
            if (uPanel[i] > 0.01) o += area(vW, n, v, c, vec3(0.0, 0.0, 0.62), vec3(0.31, 0.0, 0.0), vec3(0.0, -1.0, 0.0), TUBE * uPanel[i] * 10.5, dif, f0, rough) * mix(0.30, 1.0, see) * ao;
          }
          // light that has already been round the room
          vec3 round1 = TUBE * vec3(1.0, 0.96, 0.90) * sum * 0.125 * mix(0.5, 1.0, see); if (n.y < -0.3) round1 *= 1.25; else if (n.y > 0.5) round1 *= 0.85;
          o += (dif * round1 + (f0 + (max(vec3(1.0 - rough), f0) - f0) * fres) * round1 * 0.55) * ao;
          o += area(vW, n, v, vec3(${f(TV.x)}, ${f(TV.y)}, ${f(TV.z + 0.05)}), vec3(${f(TV.w / 2)}, 0.0, 0.0), vec3(0.0, ${f(TV.h / 2)}, 0.0), vec3(0.0, 0.0, 1.0), uTv * 2.4, dif, f0, rough);
          o += area(vW, n, v, vec3(${f((VENDING[0].x + VENDING[1].x) / 2)}, 1.15, ${f(CABIN.z1 - 0.86)}), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.62, 0.0), vec3(0.0, 0.0, -1.0), vec3(0.75, 0.92, 1.15) * 1.6 * uVend, dif, f0, rough) * step(vW.z, ${f(CABIN.z1 - 0.8)});
          // the exit signs
          for (int i = 0; i < 2; i++) { vec3 l = vec3(i == 0 ? -6.7 : 6.7, 2.2, 9.2) - vW; o += dif * vec3(0.05, 0.62, 0.22) * max(0.0, dot(n, normalize(l))) * 0.10 / (dot(l, l) + 0.05); }
        } else {
          vec3 sky1 = night(vec3(R.x, abs(R.y), R.z)); o += dif * vec3(0.0030, 0.0036, 0.0048) + sky1 * (f0 + (1.0 - f0) * fres) * (1.0 - rough);
          for (int i = 0; i < 6; i++) {
            // bulkhead lamps: old sodium, caged
            vec3 c = vec3(i < 3 ? -7.32 : 7.32, 2.15, i % 3 == 0 ? -8.0 : i % 3 == 1 ? 3.0 : 13.0), l = c - vW; float r2 = dot(l, l); if (r2 > 260.0) continue;
            l /= sqrt(r2); float beam = smoothstep(-0.5, 0.25, dot(-l, normalize(vec3(i < 3 ? -1.0 : 1.0, -0.9, 0.0)))); float graze = abs(vW.x) < 7.2 ? 0.22 : 0.0; if (graze > 0.0) beam = 0.55 / (1.0 + r2 * 0.15);
            o += (dif * max(dot(n, l) + graze, 0.0) + ggx(n, v, l, f0, max(rough, 0.12)) * 0.5) * vec3(1.0, 0.62, 0.28) * 2.9 * uBulk * beam / (r2 + 0.12);
          }
          // the lamp over the after deck
          { vec3 l = vec3(0.0, 4.3, 15.5) - vW; float r2 = dot(l, l); l /= sqrt(r2); if (vW.z > 15.0) o += (dif * max(dot(n, l), 0.0) + ggx(n, v, l, f0, max(rough, 0.12)) * 0.5) * vec3(1.0, 0.66, 0.34) * 7.0 / (r2 + 0.3); }
          // what falls out of the windows
          if (vW.z < 14.0 && vW.z > -14.0) { float win = 0.35 + 0.65 * smoothstep(0.98, 0.70, abs(mod(vW.z + 1.05, 2.1) - 1.05)), far1 = abs(vW.x) - 7.1; float lit = (uPanel[0] + uPanel[4] + uPanel[8]) / 3.0; o += dif * TUBE * lit * win * 0.16 * smoothstep(0.1, 0.7, far1) / (1.0 + far1 * far1 * 0.5) * (0.4 + max(0.0, dot(n, normalize(vec3(-sign(vW.x), 0.35, 0.0))))); }
          if (n.y > 0.5) o += lone(R) * (0.04 + fres) * (1.0 - rough);
        }
      }
      gl_FragColor = vec4(film(o), 1.0);
    }`,
});

/** Window glass at night: the room again, and through it, if you look hard, the dark. */
export const glass = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: 'varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
  fragmentShader: /* glsl */ `varying vec3 vW; uniform sampler2D tMirrorL, tMirrorR; uniform vec2 uScreen; uniform float uMirror, uTime, uGlass; ${NOISE}
    void main() {
      vec3 v = normalize(cameraPosition - vW); float f = 0.11 + 0.26 * uGlass + 0.75 * pow(1.0 - abs(v.x), 4.0); vec2 uv = gl_FragCoord.xy / uScreen;
      float smear = fbm(vW.zy * vec2(3.0, 5.0)), drop = 0.0;
      // rain and salt on the outside
      vec2 g = vW.zy * vec2(26.0, 17.0); vec2 id = floor(g); float r = 0.10 + 0.25 * hash(id); drop = (1.0 - 0.6 * uGlass) * step(0.62, hash(id + 5.0)) * smoothstep(r, r * 0.6, length(fract(g) - 0.5));
      vec3 c = vec3(0.0);
      if (abs(cameraPosition.x) < 7.0 && uMirror > 0.5) c = (vW.x < 0.0 ? texture(tMirrorL, uv + drop * mix(0.01, 0.0015, uGlass)).rgb : texture(tMirrorR, uv + drop * mix(0.01, 0.0015, uGlass)).rgb) * f * 1.9;
      c += vec3(0.030, 0.034, 0.034) * smear + drop * 0.035; gl_FragColor = vec4(c, 0.10 + 0.5 * f * 0.3 + drop * 0.12);
    }`,
});

export const sea = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: 'varying vec3 vW; uniform vec2 uLean; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; vW.y += vW.x * uLean.x + vW.z * uLean.y; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
  fragmentShader: /* glsl */ `varying vec3 vW; ${COMMON}
    float swell(vec2 p) { float t = uTime; return noise(p * vec2(0.10, 0.16) + t * vec2(0.10, 0.16)) * 0.9 + noise(p * vec2(0.42, 0.55) + t * vec2(-0.3, 0.38)) * 0.26 + noise(p * 1.7 + t * vec2(0.8, 0.5)) * 0.075 + noise(p * 5.5 + t * 1.6) * 0.017; }
    void main() {
      vec3 e = vW - cameraPosition; float d = length(e); vec3 v = -e / d;
      vec2 p = vW.xz + vec2(0.0, -uTime * 8.2); // the ship runs, the water stays
      float s = max(0.03, d * 0.004), h = swell(p), fade = 1.0 / (1.0 + d * 0.012);
      vec3 n = normalize(vec3(h - swell(p + vec2(s, 0.0)), s / (0.35 + 0.65 * fade), h - swell(p + vec2(0.0, s))));
      vec3 R = reflect(-v, n); R.y = abs(R.y); float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
      vec3 o = vec3(0.0004, 0.0009, 0.0011) + night(R) * fr;
      // the road of light that leads to it
      vec3 far = normalize(vec3(${f(FAR.x)}, 0.012, ${f(FAR.z)})); vec3 H = normalize(far + v); float gl = pow(max(dot(n, H), 0.0), 900.0) + 0.12 * pow(max(dot(n, H), 0.0), 120.0);
      o += vec3(1.0, 0.70, 0.36) * gl * 0.55;
      // the wake, and foam torn off the hull
      float side = abs(vW.x) - ${f(DECK.w)}, aft = vW.z - ${f(DECK.aft)};
      float lace = fbm(p * vec2(1.6, 0.8)) * 0.6 + fbm(p * vec2(4.5, 2.6) + uTime * 0.2) * 0.4;
      float w = (1.0 - smoothstep(0.0, 2.2 + 0.05 * max(0.0, vW.z + 14.0), side)) * smoothstep(-22.0, -10.0, vW.z) * step(aft, 0.0);
      if (aft > 0.0) w = (1.0 - smoothstep(6.0, 12.0 + aft * 0.10, abs(vW.x))) * exp(-aft * 0.012);
      float foam = smoothstep(0.62 - 0.34 * w, 0.80 - 0.26 * w, lace) * w;
      // lit by our own lamps, and only as far as they reach
      vec2 q = vec2(max(0.0, side), max(0.0, max(aft, -14.0 - vW.z))); float near = 1.0 / (1.0 + dot(q, q) * 0.030);
      o += (vec3(0.115, 0.088, 0.058) * foam + vec3(0.004, 0.0042, 0.0038)) * near * (0.35 + 0.65 * n.y);
      o += vec3(1.0, 0.68, 0.36) * pow(max(R.y, 0.0), 6.0) * near * fr * 0.8;
      o = mix(o, night(vec3(-v.x, 0.01, -v.z)), 1.0 - exp(-d / 420.0));
      gl_FragColor = vec4(film(o) + (hash(gl_FragCoord.xy + fract(uTime) * 90.0) - 0.5) / 200.0, 1.0);
    }`,
});

export const mesh = (g: THREE.BufferGeometry, m: THREE.Material = material) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };
export function buildSky(): THREE.Mesh {
  const m = mesh(skyTriangle(), new THREE.ShaderMaterial({
    depthWrite: false, uniforms: U,
    vertexShader: SKY_VERTEX,
    fragmentShader: `varying vec3 vD; ${COMMON} void main() { vec3 d = vD; d.y -= d.x * uLean.x + d.z * uLean.y; d = normalize(d); gl_FragColor = vec4(film(night(d) + lone(d) + (uNear > 0.0 ? harbour(d) : vec3(0.0))) + (hash(gl_FragCoord.xy + fract(uTime) * 90.0) - 0.5) / 200.0, 1.0); }`,
  }));
  m.renderOrder = 1;
  return m;
}
