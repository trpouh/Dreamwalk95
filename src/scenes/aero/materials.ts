import * as THREE from 'three';
import { fbm } from '../../core/noise';
import { LAYOUT_GLSL, SUN } from './layout';

/**
 * The glossy look: glass, wet stone and white enamel all mirror the same
 * procedural sky, which is also what the sky dome draws.
 */

export const FOG = 0xc6ecff;
export const FOG_DENSITY = 0.0026;

/** Tiling cloud noise, shared by the sky, reflections, and the wind in the grass. */
function noiseTexture(): THREE.DataTexture {
  const n = 256, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = Math.max(0, Math.min(255, (fbm(x / 32, y / 32, 5, 9, 8) - 0.5) * 1.5 * 255 + 128));
      d.set([v, v, v, 255], (y * n + x) * 4);
    }
  }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter; // no mipmaps: they would show a seam where the sky wraps round
  t.needsUpdate = true;
  return t;
}

/** Uniforms shared by every material in this scene. */
export const shared = { uNoise: { value: null as THREE.Texture | null }, uTime: { value: 0 } };
export function prepareShared(): void { shared.uNoise.value ??= noiseTexture(); }

export const SKY_GLSL = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uTime;
  const vec3 SUN = vec3(${SUN.join(', ')});
  float n2(vec2 p) { return texture2D(uNoise, p).r; }
  vec3 skyGradient(float h) {
    vec3 c = mix(vec3(0.78, 0.93, 1.0), vec3(0.33, 0.68, 1.0), smoothstep(0.0, 0.26, h));
    return mix(c, vec3(0.13, 0.34, 0.93), smoothstep(0.16, 0.8, h));
  }
  float puffs(vec2 p) { return n2(p) + 0.34 * (n2(p * 4.0 + 0.37) - 0.5) + 0.12 * (n2(p * 11.0) - 0.5); }
  /** Cumulus low over the horizon: colour, and coverage in .a */
  vec4 cumulus(vec3 d) {
    float el = asin(clamp(d.y, -1.0, 1.0));
    vec2 p = vec2(atan(d.x, -d.z) / 6.28318 * 3.0 + uTime * 0.0006 + 0.06, el * 1.05 + 0.13);
    float n = puffs(p);
    float t = mix(0.53, 0.98, smoothstep(0.08, 0.5, el));
    float a = smoothstep(t, t + 0.09, n) * smoothstep(-0.02, 0.05, el);
    float lit = smoothstep(-0.10, 0.12, n - puffs(p + vec2(0.004, 0.028)));
    return vec4(mix(vec3(0.70, 0.82, 0.99), vec3(1.0), lit), a * 0.95);
  }
  /** What a glossy surface sees in direction d. */
  vec3 mirrorSky(vec3 d) {
    d.y = abs(d.y) + 0.02;
    vec3 c = skyGradient(d.y);
    vec4 q = cumulus(d);
    c = mix(c, q.rgb, q.a * 0.8);
    float s = max(dot(d, SUN), 0.0);
    return c + pow(s, 60.0) * 0.7 + pow(s, 8.0) * 0.18;
  }
`;

type Kind = 'glass' | 'gloss' | 'tile';

const BODY: Record<Kind, string> = {
  // curtain wall: panes that each catch the sky a little differently, pale mullions
  glass: /* glsl */ `
    vec2 g = vec2(vUv.x / 1.5, vW.y / 2.6);
    vec2 id = floor(g), f = fract(g), w = fwidth(g);
    float j = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    vec3 R = normalize(reflect(-V, N) + vec3(j, -j, j * 0.6) * 0.07);
    float F = 0.34 + 0.6 * pow(1.0 - abs(dot(V, N)), 2.0);
    vec3 sun = vColor * vColor;
    vec3 body = sun * mix(vec3(0.07, 0.30, 0.66), vec3(0.24, 0.60, 0.98), smoothstep(0.0, 80.0, vW.y));
    // higher floors mirror higher, deeper sky; the lowest ones the trees and haze
    R.y = abs(R.y) + 0.03 + vW.y * 0.0028;
    c = mix(body, mirrorSky(normalize(R)) * vec3(0.80, 0.93, 1.0) * (0.68 + 0.32 * sun), F) + j * 0.07;
    float sweep = n2(vec2(vUv.x * 0.012 + vW.y * 0.006, vW.y * 0.002 + 0.4));
    c += vec3(0.75, 0.92, 1.0) * smoothstep(0.54, 0.70, sweep) * 0.24;
    vec2 line = 1.0 - smoothstep(vec2(0.05, 0.08), vec2(0.05, 0.08) + w * 1.5, min(f, 1.0 - f));
    line *= 1.0 - smoothstep(0.25, 0.9, w);
    c = mix(c, vec3(0.66, 0.87, 1.0) * (0.4 + 0.6 * sun), max(line.x * 0.22, line.y * 0.42));
  `,
  // enamel and polished metal
  gloss: /* glsl */ `
    vec3 R = reflect(-V, N);
    float F = 0.12 + 0.6 * pow(1.0 - abs(dot(V, N)), 3.0);
    c = mix(vColor, mirrorSky(R), F);
    c += pow(max(dot(N, normalize(vec3(-0.35, 0.8, 0.5))), 0.0), 24.0) * 0.35;
  `,
  // promenade: big pale slabs, half wet
  tile: /* glsl */ `
    vec2 p = vW.xz - POOL;
    float r = length(p), a = atan(p.y, p.x);
    vec2 g = vec2(r / 3.9 + 0.49, a * 37.0 / 1.5);
    vec2 id = floor(g), f = fract(g), w = fwidth(g);
    float j = fract(sin(dot(id, vec2(41.3, 17.7))) * 9341.7);
    float wet = smoothstep(0.38, 0.68, n2(vW.xz * 0.021));
    c = vColor * mix(vec3(0.53, 0.77, 0.80), vec3(0.63, 0.84, 0.86), j) * (0.94 + 0.12 * n2(vW.xz * 0.13));
    vec3 R = reflect(-V, N);
    R.xz += (vec2(n2(vW.xz * 0.35), n2(vW.zx * 0.35 + 0.5)) - 0.5) * 0.05;
    float F = pow(1.0 - max(dot(V, N), 0.0), 3.0);
    c = mix(c, mirrorSky(R), (0.10 + 0.62 * F) * (0.45 + 0.55 * wet));
    // a long smear of sun on the wet stone
    float s = pow(max(dot(normalize(vec3(R.x, R.y * 0.35, R.z)), normalize(vec3(SUN.x, SUN.y * 0.35, SUN.z))), 0.0), 90.0);
    c += vec3(1.0, 0.97, 0.86) * s * (0.10 + 0.30 * wet);
    vec2 line = 1.0 - smoothstep(vec2(0.008, 0.01), vec2(0.008, 0.01) + w * 1.5, min(f, 1.0 - f));
    line *= 1.0 - smoothstep(0.15, 0.6, w);
    c = mix(c, vec3(0.30, 0.55, 0.62), max(line.x, line.y) * 0.5);
  `,
};

/** A sky-mirroring material for Builder parts. */
export function glossy(kind: Kind, side: THREE.Side = THREE.FrontSide): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    side, vertexColors: true,
    uniforms: { ...shared, uFog: { value: new THREE.Color(FOG) } },
    vertexShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vUv;
      varying vec3 vCol;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = mat3(modelMatrix) * normal; vUv = uv; vCol = color;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uFog;
      varying vec3 vW, vN; varying vec2 vUv;
      varying vec3 vCol;
      ${SKY_GLSL}
      ${LAYOUT_GLSL}
      void main() {
        vec3 toCam = cameraPosition - vW, c;
        vec3 vColor = vCol;
        float dist = length(toCam);
        vec3 V = toCam / dist, N = normalize(vN);
        if (!gl_FrontFacing) N = -N;
        ${BODY[kind]}
        c = mix(uFog, c, exp(-dist * dist * ${(FOG_DENSITY ** 2).toExponential(4)}));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  m.userData.metres = 1;
  return m;
}
