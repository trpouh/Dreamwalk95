import * as THREE from 'three';
import { NOISE } from '../shared/sunmap';
import { photo } from '../drowned/plates';
import { FALL, PORTAL, STATION } from './layout';

/**
 * The look: blue-grey concrete with rust run down it, teal mist that swallows
 * everything far away, and a few orange lights. All light is cool and comes
 * from above; warm light comes from lamps, and at the end from the portal.
 */
const f = (v: number) => v.toFixed(3);
/** Lamps that reach further than their own glass: x, y, z, strength. */
export const LIGHTS = 14;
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
  /** 1 while you are inside the station: its windows are clear then. */
  uIn: { value: 0 },
  uL: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) },
  tPlates: photo('panels.webp'),
  tConcrete: photo('concrete.jpg'),
  tBark: photo('bark.jpg'),
};

export const AIR = /* glsl */ `
  uniform float uTime, uFlow, uCut, uDay, uGate[4], uPower, uIn; uniform vec4 uL[${LIGHTS}];
  ${NOISE}
  /** Mist: dark blue below, pale teal where the light comes in above; gold from the portal at the end. */
  vec3 mist(vec3 p) {
    vec3 c = mix(vec3(0.150, 0.215, 0.250), vec3(0.395, 0.520, 0.540), smoothstep(-60.0, 30.0, p.y));
    c = mix(c, vec3(0.62, 0.77, 0.75), smoothstep(14.0, 95.0, p.y));
    c *= 0.92 + 0.16 * smoothstep(-45.0, 40.0, p.x);
    vec3 warm = mix(vec3(0.62, 0.50, 0.40), vec3(0.98, 0.84, 0.62), smoothstep(-20.0, 55.0, p.x));
    return mix(c, warm * mix(0.75, 1.05, smoothstep(-50.0, 60.0, p.y)), uDay * 0.72);
  }
  float haze(vec3 p, float d) {
    float deep = smoothstep(-8.0, -75.0, p.y), by = exp(-length(p.xz - vec2(6.0, -30.0)) * 0.03) * uFlow;
    return 1.0 - exp(-pow(d * (0.0098 + 0.010 * deep + 0.004 * by) * mix(1.0, 1.05, uDay), 1.45));
  }
`;

export const material = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec4 aFace, aCol; varying vec3 vW, vN; varying vec2 vUv; varying vec4 vCol; flat varying vec2 vKind;
    void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; vUv = uv; vCol = aCol; vKind = aFace.zw; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN; varying vec2 vUv; varying vec4 vCol; flat varying vec2 vKind; uniform sampler2D tPlates, tConcrete, tBark;
    ${AIR}
    void main() {
      int k = int(vKind.x + 0.5), id = int(vKind.y + 0.5); vec3 n = normalize(vN), e = vW - cameraPosition; if (!gl_FrontFacing) n = -n; float d = length(e);
      vec2 home = vW.xz - vec2(${f(STATION.x)}, ${f(STATION.z)}); vec2 a8 = abs(home); float oct = max(max(a8.x, a8.y), (a8.x + a8.y) * 0.7071);
      if (k == 2 && uIn > 0.5 && oct < 8.0) discard;
      float ao = vCol.a, open = mix(0.34, 1.0, ao * ao * (1.7 - 0.7 * ao)); vec3 c, glow = vec3(0.0);
      // indoors the cool light from above is gone
      float room = smoothstep(0.05, -0.05, oct - mix(${f(STATION.a - 0.15)}, ${f(STATION.b - 0.1)}, step(${f(STATION.high - 0.35)}, vW.y))) * step(${f(STATION.low - 0.05)}, vW.y) * step(vW.y, ${f(STATION.high + 2.99)});
      if (k == 0) {
        vec2 p = vUv; float flat1 = step(0.75, abs(n.y)); if (flat1 > 0.5) p = vW.xz;
        vec3 t = texture2D(tPlates, p / 30.0).rgb; float big = texture2D(tConcrete, p / 27.0 + 0.3).g, grain = texture2D(tConcrete, p / 5.1).g, run = texture2D(tBark, vec2(p.x / 6.0, p.y / 52.0), 2.6).g;
        float plate = mix(mix(0.40, 1.0, smoothstep(0.05, 0.46, t.z)), 1.0, flat1 * 0.8), v = (0.42 + 0.72 * big) * (0.72 + 0.55 * grain) * mix(0.55, 1.15, smoothstep(0.10, 0.45, run)) * plate * vCol.r;
        // cold blue here, greener there, and now and then a pale yellow patch
        float hue = noise(p * vec2(0.09, 0.05) + 7.0); vec3 tint = mix(vec3(0.43, 0.55, 0.66), vec3(0.50, 0.62, 0.61), smoothstep(0.3, 0.7, hue)); tint = mix(tint, vec3(0.70, 0.72, 0.56), smoothstep(0.66, 0.90, hue + 0.25 * (run - 0.3)) * 0.75);
        c = tint * v * mix(mix(t.y, t.x, 0.45) * 1.38, 1.0, flat1 * 0.7);
        // rust that has run down for a hundred years
        float streak = noise(vec2(p.x * 1.1, p.y * 0.035)) * 0.6 + noise(vec2(p.x * 4.3, p.y * 0.07)) * 0.4, rust = smoothstep(0.50, 0.74, streak + 0.22 * vCol.g + 0.20 * (run - 0.3)) * (0.25 + 0.75 * clamp(vCol.g * 1.6, 0.0, 1.0));
        c = mix(c, vec3(0.44, 0.27, 0.17) * (0.55 + 0.75 * big) * vCol.r, rust * 0.80); c = mix(c, c * 0.28, smoothstep(0.60, 0.80, noise(vec2(p.x * 0.8 + 40.0, p.y * 0.03))) * 0.7 * (1.0 - flat1));
        c *= 1.95;
      } else if (k == 1) { c = vCol.rgb * 1.5 * (0.85 + 0.35 * noise(vW.xy * 3.0 + vW.z * 2.0)); c = mix(c, vec3(0.30, 0.17, 0.10), 0.30 * smoothstep(0.62, 0.8, noise(vW.zy * 5.0 + vW.x)) * (1.0 - room)); }
      else if (k == 2) {
        // a window from outside: a warm room, things on shelves, somebody's lamp
        vec2 q = vUv * 1.0; vec2 i = floor(vec2(q.x * 7.0, q.y * 2.6)); float y = fract(q.y * 2.6), shelf = smoothstep(0.90, 0.93, y), thing = step(0.52, hash(i)) * smoothstep(0.03, 0.0, y - 0.18 - 0.5 * hash(i + 9.0)) * smoothstep(0.5, 0.42, abs(fract(q.x * 7.0) - 0.5)) * step(0.45, noise(q * 0.8 + 4.0));
        float near = smoothstep(8.5, 7.0, oct); glow = mix(vec3(0.95, 0.44, 0.17), vec3(1.0, 0.64, 0.32), noise(q * 0.9)) * (1.0 - 0.50 * thing * near - 0.22 * shelf * near) * (0.72 + 0.55 * noise(q * vec2(0.7, 0.5) + 20.0)) * mix(0.55, 0.95, near) * (0.95 + 0.05 * sin(uTime * 2.3 + vW.x)); c = vec3(0.02);
      } else if (k == 3) {
        vec3 orange = vec3(1.0, 0.50, 0.18), teal = vec3(0.42, 1.0, 0.88); c = vec3(0.05); int g = id >= 30 ? id - 30 : id - 10;
        if (id >= 30 || (id >= 10 && id < 14)) { float s = uGate[g]; glow = s >= 1.0 ? teal : orange * (s > 0.0 ? 0.55 + 0.45 * step(0.5, fract(uTime * 2.5)) : 1.0); if (g == 1 && uPower < 0.5) glow *= 0.04; }
        else if (id == 21) glow = mix(vec3(0.9, 0.16, 0.08) * (0.6 + 0.4 * step(0.5, fract(uTime * 0.7))), teal, uPower);
        else if (id == 7) glow = vec3(0.45, 0.85, 0.75) * (0.35 + 0.45 * step(0.35, noise(vec2(vW.z * 9.0, floor(uTime * 3.0))))) ;
        else glow = orange * (0.92 + 0.08 * sin(uTime * 7.0 + vW.x * 3.0) * sin(uTime * 2.9 + vW.z));
      } else c = vec3(0.022, 0.026, 0.030);
      // light from high above, a little from the falling water, and the gold at the end
      vec3 sky = mix(vec3(0.60, 0.74, 0.80), vec3(0.80, 0.92, 0.90), smoothstep(-10.0, 90.0, vW.y)) * (0.42 + 0.46 * n.y + 0.14 * n.x) * mix(0.50, 1.25, smoothstep(-50.0, 60.0, vW.y));
      float key = max(dot(n, normalize(vec3(0.55, 0.78, 0.25))), 0.0); sky += vec3(0.82, 0.96, 0.97) * key * key * 1.05 * smoothstep(0.35, 0.95, ao);
      vec3 w = vec3(${f(FALL.x - 38)}, vW.y, ${f(FALL.z)}) - vW; sky += vec3(0.50, 0.58, 0.70) * uFlow * max(dot(n, normalize(w)), 0.0) * 0.55 / (1.0 + dot(w, w) * 0.0012);
      vec3 g = vec3(${f(PORTAL.x)}, ${f(PORTAL.y)}, ${f(PORTAL.z)}) - vW; float gl = length(g); sky = mix(sky, sky * vec3(1.0, 0.86, 0.72), uDay * 0.6) + vec3(1.0, 0.80, 0.58) * uDay * (max(dot(n, g / gl), 0.0) * 0.95 + 0.20) / (1.0 + gl * 0.004);
      sky = max(sky, 0.0) * open; sky = mix(sky, vec3(0.52, 0.42, 0.33) * (0.8 + 0.3 * n.y) * open + uDay * vec3(0.14, 0.10, 0.06), room);
      vec3 warm = vec3(0.0);
      for (int i = 0; i < ${LIGHTS}; i++) { vec3 q = uL[i].xyz - vW; float r2 = dot(q, q); if (r2 > 260.0 || uL[i].w <= 0.0) continue; bool indoors = i < 2; if (indoors != (room > 0.5)) continue; warm += vec3(1.0, 0.52, 0.22) * uL[i].w * (0.25 + 0.75 * max(dot(n, q / sqrt(r2)), 0.0)) / (1.0 + r2 * 0.30) * (1.0 - r2 / 260.0); }
      c = c * (sky + warm * mix(0.45, 1.0, ao) * (room > 0.5 ? 1.7 : 1.0)); c = pow(c * 1.25, vec3(0.90)); c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(1.06, 1.0, 0.90), uDay * 0.35) + glow;
      gl_FragColor = vec4(mix(c, mist(vW), haze(vW, d) * (k >= 2 && k < 4 ? 0.62 : 1.0)), 1.0);
    }`,
});

/** Water that falls: long folds like cloth at the top, torn into clouds further down. */
export function fallMaterial(seed: number, cover: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uSeed: { value: seed }, uCover: { value: cover } }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vP; varying vec3 vW; varying vec3 vN; void main() { vP = uv; vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vW, vN; uniform float uSeed, uCover; ${AIR}
      void main() {
        float s = uSeed * 37.0, u = vP.x + s, v = vP.y, t = uTime, torn = smoothstep(46.0, -46.0, v + 16.0 * (noise(vec2(u * 0.11, 2.0)) - 0.5)), px = fwidth(u);
        // folds that stay, strands that race, clouds that tumble
        float w = u + 0.5 * noise(vec2(u * 0.3, (v + t * 9.0) * 0.03)), fold = noise(vec2(w * 0.23, 1.0 + (v + t * 3.0) * 0.006)) * 0.6 + noise(vec2(w * 0.62, 5.0 + (v + t * 6.0) * 0.008)) * 0.4;
        float fine = noise(vec2(w * 2.1, (v + t * 21.0) * 0.045)) * 0.6 + noise(vec2(w * 5.5, (v + t * 25.0) * 0.07)) * 0.4 * clamp(0.5 / px, 0.0, 1.0);
        vec2 q = vec2(u * 0.16, (v + t * 11.0) * 0.060); q += 0.6 * vec2(noise(q * 1.7 + 3.0), noise(q * 1.9 + 11.0)); float cloud = fbm(q * 1.3);
        float body = mix(fold * 0.62 + fine * 0.38, cloud * 0.72 + fold * 0.16 + fine * 0.16, torn);
        float light = smoothstep(0.24, 0.74, body);
        vec3 shade = mix(vec3(0.335, 0.405, 0.520), vec3(0.250, 0.350, 0.400), torn), bright = mix(vec3(0.900, 0.925, 1.0), vec3(0.800, 0.885, 0.890), torn);
        vec3 c = mix(shade, bright, light); c = mix(c, vec3(0.78, 0.83, 0.70), smoothstep(0.55, 0.78, noise(vec2(u * 0.10 + 9.0, v * 0.018))) * 0.45 * light);
        // deep to the right it is darker; the lip catches the light
        c *= mix(1.06, 0.55, smoothstep(4.0, 44.0, vW.x)) * mix(0.80, 1.14, smoothstep(-50.0, 70.0, v));
        c = mix(c, c * vec3(1.12, 0.95, 0.78) + vec3(0.10, 0.06, 0.02), uDay);
        float need = mix(0.02, 0.62, 1.0 - clamp(uFlow * 1.0, 0.0, 1.0)) + uCover, a = smoothstep(need, need + 0.24, mix(body, fold * 0.6 + body * 0.4, 0.5));
        float side = smoothstep(0.0, 2.2, vP.x - 2.0 * noise(vec2(7.0 + s, (v + t * 12.0) * 0.06))); a *= side;
        float edge = uCut + 9.0 * noise(vec2(u * 0.35, 1.0)) + 16.0 * noise(vec2(u * 0.09, 4.0)); a *= smoothstep(edge, edge - 9.0, v);
        a *= mix(1.0, 0.75, torn); if (a < 0.01) discard;
        float d = length(vW - cameraPosition), h = haze(vW, d) * 0.72; vec3 m = mist(vW); m = mix(m, vec3(0.50, 0.60, 0.68), 0.5 * (1.0 - uDay));
        gl_FragColor = vec4(mix(c, m, max(h, smoothstep(-28.0, -85.0, v))), a); }`,
  });
}

/** Water in the gaps of the pipe and out of the burst: uv.x round it, uv.y metres along. */
export function jetMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uOn: { value: 1 } }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vP; varying vec3 vW, vN; void main() { vP = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vW, vN; uniform float uOn; ${AIR}
      void main() { float b = noise(vec2(vP.x * 26.0, (vP.y - uTime * 13.0) * 0.30)) * 0.6 + noise(vec2(vP.x * 60.0, (vP.y - uTime * 17.0) * 0.5)) * 0.4;
        vec3 n = normalize(vN); vec3 c = mix(vec3(0.27, 0.36, 0.45), vec3(0.86, 0.93, 0.98), smoothstep(0.25, 0.8, b)) * (0.72 + 0.35 * abs(n.y)); float need = mix(1.0, -0.15, uOn), a = smoothstep(need, need + 0.3, b); if (a < 0.01) discard;
        float d = length(vW - cameraPosition); gl_FragColor = vec4(mix(c, mist(vW), haze(vW, d)), a * 0.95); }`,
  });
}

/** Clouds of spray that stand at the foot of the fall and drift past the station. */
export const sprayMaterial = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false,
  vertexShader: /* glsl */ `attribute vec4 aAt; varying vec2 vQ; varying float vI, vA; varying vec3 vW; uniform float uTime, uFlow;
    void main() { float i = float(gl_InstanceID), t = fract(uTime * 0.02 + i * 0.618); vec3 c = aAt.xyz + vec3(sin(i * 2.1 + uTime * 0.05) * 5.0 - 7.0 * t, 20.0 * t, cos(i * 1.7 + uTime * 0.04) * 5.0 + 6.0 * t); vI = i; vQ = position.xy; vA = sin(t * 3.1416) * smoothstep(0.0, 0.5, uFlow);
      vec4 v = viewMatrix * vec4(c, 1.0); v.xy += position.xy * aAt.w * (0.7 + 0.6 * t); vW = c; vA *= smoothstep(6.0, 22.0, -v.z); gl_Position = projectionMatrix * v; }`,
  fragmentShader: /* glsl */ `varying vec2 vQ; varying float vI, vA; varying vec3 vW; ${AIR}
    void main() { float r = length(vQ) * 2.0; if (r > 1.0) discard; float s = fbm(vQ * 2.6 + vI * 3.7 + uTime * 0.03); float a = (1.0 - r * r) * smoothstep(0.30, 0.75, s + 0.25 * (1.0 - r)) * vA * 0.42; gl_FragColor = vec4(mix(mist(vW), vec3(0.62, 0.74, 0.80), 0.55), a); }`,
});

/** What lies behind the water: a country in the morning, seen from high up. */
export const morningMaterial = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: `varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
  fragmentShader: /* glsl */ `varying vec3 vW; ${AIR}
    void main() { vec3 d = normalize(vW - cameraPosition); d.xz = vec2(d.x * 0.814 - d.z * 0.581, d.x * 0.581 + d.z * 0.814); d /= max(d.x, 0.05); float x = d.z, y = d.y;
      vec3 c = mix(vec3(1.0, 0.86, 0.62), vec3(0.62, 0.76, 0.80), smoothstep(0.0, 0.75, y)); float cl = fbm(vec2(x * 2.2 + uTime * 0.004, y * 7.0)); c = mix(c, vec3(1.0, 0.93, 0.80), smoothstep(0.48, 0.72, cl) * 0.7 * smoothstep(0.02, 0.2, y));
      float sun = length(vec2(x + 0.10, y - 0.13)); c += vec3(1.0, 0.80, 0.45) * (0.9 * smoothstep(0.050, 0.040, sun) + 0.40 * exp(-sun * 5.0));
      for (int i = 0; i < 5; i++) { float k = float(i), h = 0.050 - k * 0.055 + (0.085 - 0.010 * k) * (fbm(vec2(x * (1.6 + k * 0.5) + k * 7.0, k)) - 0.45); vec3 hill = mix(vec3(0.80, 0.74, 0.60), vec3(0.24, 0.34, 0.20), k / 4.0) * (0.85 + 0.35 * fbm(vec2(x * 16.0, y * 60.0) * (1.0 + k * 0.2))); c = mix(c, hill, smoothstep(0.003, -0.003, y - h)); }
      float river = abs(x - 0.05 - 0.22 * sin(y * 16.0) * (0.3 - y)); c = mix(c, vec3(1.0, 0.90, 0.68), smoothstep(0.012 - y * 0.09, 0.004 - y * 0.05, river) * step(y, -0.02) * 0.9);
      gl_FragColor = vec4(c, 1.0); }`,
});
