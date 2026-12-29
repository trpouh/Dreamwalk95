import * as THREE from 'three';
import { TOWERS } from './layout';

/**
 * The paint everything here is made of: colours of the hour, sunlight blocked
 * by the towers, and ink. Colours are display values, picked like pigments.
 */

const v3 = () => ({ value: new THREE.Vector3() });
export const shared = {
  uTime: { value: 0 },
  uSun: { value: new THREE.Vector3(-0.85, 0.5, -0.12).normalize() },
  uSunC: v3(), uAmb: v3(),
  uTop: v3(), uLow: v3(), uHaze: v3(),
  uLit: v3(), uShade: v3(), uDeep: v3(), uBall: v3(),
  uStars: { value: 0 },
  /** 0 by day, 1 when lamps matter. */
  uNight: { value: 0 },
  uGlow: { value: 0 },
  /** Seconds since your book was shelved; negative = not yet. */
  uRipple: { value: -1 },
  uWet: { value: 0 },
};

const f = (n: number) => n.toFixed(3);
const blocks = TOWERS.map((b) => `s = min(s, clear(p, inv, vec3(${f(b.x0)},${f(b.y0)},${f(b.z0)}), vec3(${f(b.x1)},${f(b.y1)},${f(b.z1)})));`).join('\n    ');
const mirror = TOWERS.map((b) => `near = min(near, enter(p, inv, vec3(${f(b.x0)},${f(b.y0)},${f(b.z0)}), vec3(${f(b.x1)},${f(b.y1)},${f(b.z1)})));`).join('\n    ');

export const COMMON = /* glsl */ `
  uniform float uTime, uStars, uNight, uGlow, uRipple, uWet;
  uniform vec3 uSun, uSunC, uAmb, uTop, uLow, uHaze, uLit, uShade, uDeep, uBall;
  float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; return fract(p * (p + p)); }
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p) {
    vec2 i = floor(p), t = fract(p); t = t * t * (3.0 - 2.0 * t);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), t.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), t.x), t.y);
  }
  float fbm3(vec2 p) { return vn(p) * 0.55 + vn(p * 2.1 + 7.0) * 0.3 + vn(p * 4.3 + 3.0) * 0.15; }

  /** 1 in the sun, 0 in the shadow of a tower; the edge widens with distance. */
  float clear(vec3 p, vec3 inv, vec3 a, vec3 b) {
    vec3 u = (a - p) * inv, v = (b - p) * inv, lo = min(u, v), hi = max(u, v);
    float n = max(max(lo.x, lo.y), lo.z), g = min(min(hi.x, hi.y), hi.z);
    float d = g - max(n, 0.0), w = min(fwidth(d), 0.5) + 0.004;
    return g < 0.0 ? 1.0 : 1.0 - smoothstep(-w * 0.7, w * 0.7, d);
  }
  float sunlit(vec3 p) {
    vec3 inv = 1.0 / uSun;
    float s = 1.0;
    ${blocks}
    return s;
  }
  float enter(vec3 p, vec3 inv, vec3 a, vec3 b) {
    vec3 u = (a - p) * inv, v = (b - p) * inv, lo = min(u, v), hi = max(u, v);
    float n = max(max(lo.x, lo.y), lo.z), g = min(min(hi.x, hi.y), hi.z);
    return (g > n && g > 0.0) ? max(n, 0.0) : 1e5;
  }
  /** Distance to the nearest tower along a ray. */
  float towers(vec3 p, vec3 rd) {
    vec3 inv = 1.0 / rd;
    float near = 1e5;
    ${mirror}
    return near;
  }
  vec3 skyAt(float y) { return mix(uHaze, mix(uLow, uTop, smoothstep(0.1, 0.75, y)), smoothstep(-0.02, 0.2, y)); }
  /** Light on a surface: s = sun, o = how open it is to the sky. */
  vec3 light(float s, float o) { return uAmb * o + uSunC * s; }
  /** Pen strokes: more and wider where it is darker. */
  float hatch(float x, float along, float dark) {
    float w = fwidth(x) + 1e-4;
    float l = abs(fract(x + 0.12 * vn(vec2(along * 1.7, floor(x)))) - 0.5) * 2.0;
    float broken = smoothstep(0.25, 0.6, vn(vec2(along * 2.3, floor(x) * 7.7)));
    return smoothstep(1.0 - dark - w * 2.0, 1.0 - dark + w * 2.0, l) * broken * clamp(1.2 - w * 2.2, 0.0, 1.0);
  }
`;

export function paint(vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}, o: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader: COMMON + fragmentShader, uniforms: { ...shared, ...uniforms }, ...o });
}

export const WORLD_VERT = /* glsl */ `
  varying vec3 vP, vN; varying vec2 vUv;
  void main() {
    vUv = uv; vN = normalize(mat3(modelMatrix) * normal);
    vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
