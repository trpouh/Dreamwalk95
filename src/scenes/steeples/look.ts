import * as THREE from 'three';

/** Black and white: dark stone, snow on whatever faces up, and fog that is the same grey as the sky behind it. */

export const M = { stone: 0, snow: 1, roof: 2, coat: 3, bronze: 4, floor: 5 } as const;

export const U = {
  uTime: { value: 0 },
  uFog: { value: 0.0125 },
  /** 0 a photograph, 1 the moment there is a little colour in it. */
  uDawn: { value: 0 },
  /** How many bells have been answered. */
  uLit: { value: 0 },
};

export const AIR = /* glsl */ `
  uniform float uTime, uFog, uDawn, uLit;
  float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 air(vec3 d) {
    float a = atan(d.x, d.z), n = noise(vec2(sin(a) * 3.0 + 9.0 + uTime * 0.012, cos(a) * 3.0 + d.y * 5.0 + 20.0));
    // brightest a little above the horizon, heavy and grey below it
    float v = mix(0.37, 0.70, smoothstep(-0.45, 0.22, d.y)) - 0.16 * smoothstep(0.3, 1.0, d.y);
    v *= 0.92 + 0.16 * n;
    vec3 sun = normalize(vec3(-0.25, 0.10, -1.0));
    float s = max(dot(d, sun), 0.0);
    vec3 warm = mix(vec3(1.0, 0.93, 0.84), vec3(1.0, 0.77, 0.54), pow(s, 4.0));
    vec3 c = mix(vec3(v), v * warm * (1.04 + 0.42 * pow(s, 8.0)), uDawn * (0.35 + 0.65 * s));
    // the old projector's lamp is never quite steady
    return c * (1.0 + 0.012 * sin(uTime * 11.0) * sin(uTime * 3.7));
  }
`;

export const material = new THREE.ShaderMaterial({
  uniforms: U,
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec4 aFace;
    varying vec3 vW, vN; varying vec2 vUv; flat varying vec2 vKind;
    void main() {
      mat4 m = modelMatrix; vKind = aFace.zw;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix; vKind.y += float(gl_InstanceID) * 0.37;
      #endif
      vec4 w = m * vec4(position, 1.0);
      vW = w.xyz; vN = mat3(m) * normal; vUv = uv;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN; varying vec2 vUv; flat varying vec2 vKind;
    ${AIR}
    void main() {
      vec3 n = normalize(vN), e = vW - cameraPosition;
      if (!gl_FrontFacing) n = -n;
      float d = length(e), seed = fract(vKind.y) * 40.0, px = fwidth(vW.y) + 1e-3;
      int kind = int(vKind.x + 0.5);
      vec2 side = abs(n.x) > abs(n.z) ? vW.zy : vW.xy;
      float sky = 0.55 + 0.45 * n.y;
      // stone: soot, streaked downwards, with joints up close
      float soot = noise(vec2(side.x * 2.6, side.y * 0.22)) * 0.6 + noise(side * vec2(9.0, 1.3)) * 0.4;
      float v = (0.018 + 0.075 * soot * soot) * (0.5 + sky);
      float near = clamp(1.0 - d / 45.0, 0.0, 1.0);
      vec2 b = vec2(side.x / 1.1 + 0.5 * mod(floor(side.y / 0.55), 2.0), side.y / 0.55), f = abs(fract(b) - 0.5);
      v *= 1.0 - 0.45 * near * max(step(0.47, f.x), step(0.44, f.y));
      float rough = noise(vW.xz * 1.3 + vW.y) * 0.55 + noise(vW.xz * 5.0 + vW.y * 2.0) * 0.3 + noise(vW.xz * 19.0) * 0.15;
      float snow = 0.62 + 0.22 * rough;
      if (kind == 0) v = mix(v, snow * 0.8, smoothstep(0.62, 0.72, n.y + (rough - 0.5) * 0.5) * 0.85);
      if (kind == 1) {
        // trodden snow: bright, scuffed to the stone near the edges
        float edge = min(min(vUv.x, 0.0) + 1.0, 1.0);
        v = mix(0.12, snow, smoothstep(0.17, 0.33, rough) * edge);
        v *= 0.86 + 0.2 * noise(vW.xz * 0.5);
      }
      if (kind == 2) {
        // roofs: rows of tiles, each holding its own line of snow
        float row = vW.y / 0.62, along = (abs(n.x) > abs(n.z) ? vW.z : vW.x);
        float keep = clamp(0.9 - px / 0.62, 0.0, 1.0);
        float line = smoothstep(0.35, 0.75, fract(row)) * keep + 0.42 * (1.0 - keep);
        float patchy = noise(vW.xz * 0.16 + seed) * 0.62 + noise(vec2(along * 0.9, floor(row) * 0.7) + seed) * 0.38;
        v = mix(0.055 + 0.05 * soot, 0.60, line * smoothstep(0.36, 0.66, patchy));
      }
      if (kind == 5) {
        // worn slabs under the bells
        vec2 g = abs(fract(vW.xz / 1.25) - 0.5);
        v = (0.10 + 0.07 * rough) * (1.0 - 0.5 * near * step(0.485, max(g.x, g.y)));
      }
      if (kind == 3) v = 0.012 + 0.03 * max(0.0, n.y) + 0.035 * pow(1.0 - abs(dot(n, normalize(e))), 3.0);
      if (kind == 4) v = 0.05 + 0.10 * pow(max(0.0, dot(n, normalize(vec3(-0.5, 0.4, 0.6)))), 2.0) + 0.05 * soot;
      vec3 c = vec3(v) * mix(vec3(1.0), vec3(1.10, 0.96, 0.84), uDawn * 0.6);
      // cool shadows once there is colour at all
      c = mix(c, c * vec3(0.84, 0.92, 1.12), uDawn * (1.0 - smoothstep(0.1, 0.6, v)));
      float fog = 1.0 - exp(-pow(d * uFog, 1.25));
      gl_FragColor = vec4(mix(c, air(e / d), fog), 1.0);
    }`,
});

export function buildSky(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: U,
    vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }`,
    fragmentShader: `varying vec3 vD; ${AIR} void main() { gl_FragColor = vec4(air(normalize(vD)), 1.0); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}
