import * as THREE from 'three';

/** Black and white: dark stone, snow on whatever faces up, and fog that is the same grey as the sky behind it. */

/** Surfaces, as the models name them. */
export const M = { stone: 0, snow: 1, roof: 2, cloth: 3, bronze: 4, floor: 5, glass: 6, wood: 7 } as const;

export const U = {
  uTime: { value: 0 },
  uFog: { value: 0.0105 },
  /** 0 a photograph, 1 the moment there is a little colour in it. */
  uDawn: { value: 0 },
  /** How many bells have been answered. */
  uLit: { value: 0 },
  /** How the cloak trails while he walks. */
  uDrag: { value: new THREE.Vector2() },
};

export const AIR = /* glsl */ `
  uniform float uTime, uFog, uDawn, uLit;
  float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  // clear nearby, so that black stays black, then closing in
  float fogAt(float d) { return 1.0 - exp(-pow(d * uFog, 1.6)); }
  vec3 air(vec3 d) {
    float a = atan(d.x, d.z), n = noise(vec2(sin(a) * 3.0 + 9.0 + uTime * 0.012, cos(a) * 3.0 + d.y * 5.0 + 20.0));
    // brightest a little above the horizon, heavy and grey below it
    float v = mix(0.45, 0.74, smoothstep(-0.50, 0.20, d.y)) - 0.16 * smoothstep(0.3, 1.0, d.y);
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
    attribute vec4 aFace, aCol;
    uniform float uTime; uniform vec2 uDrag;
    varying vec3 vW, vN; varying vec2 vUv; varying vec4 vCol; flat varying vec2 vKind;
    void main() {
      mat4 m = modelMatrix; vKind = vec2(aFace.z, aFace.w * 0.37); vCol = aCol;
      float who = 0.0; vec2 drag = uDrag;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix; who = float(gl_InstanceID) * 0.37; vKind.y += who; drag = vec2(0.0);
      #endif
      vec4 w = m * vec4(position, 1.0);
      vN = mat3(m) * normal;
      if (aFace.z == 3.0 && aCol.r > 0.0) {
        // wind from the west: the hem goes first, and ripples run down the cloth
        float t = uTime * 1.7 + who * 9.0, g = 0.55 + 0.30 * sin(t * 0.55) + 0.2 * sin(t * 1.27 + 2.0);
        vec3 side = normalize(vN + 1e-4);
        w.xz += (vec2(0.34, 0.10) * g + drag) * aCol.r;
        w.xyz += side * sin(t * 3.0 - position.y * 5.0 + position.x * 7.0) * 0.035 * aCol.r * (0.6 + g);
        w.y += 0.05 * g * aCol.r;
      }
      vW = w.xyz; vUv = uv;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN; varying vec2 vUv; varying vec4 vCol; flat varying vec2 vKind;
    ${AIR}
    void main() {
      vec3 n = normalize(vN), e = vW - cameraPosition;
      if (!gl_FrontFacing) n = -n;
      float d = length(e), seed = fract(vKind.y) * 40.0, px = fwidth(vW.y) + 1e-3, open = vCol.a;
      int kind = int(vKind.x + 0.5);
      vec2 side = abs(n.x) > abs(n.z) ? vW.zy : vW.xy;
      float sky = (0.55 + 0.45 * n.y) * mix(0.35, 1.0, open);
      // stone: soot, streaked downwards, with joints up close; the west side catches a little more light
      float soot = noise(vec2(side.x * 2.6, side.y * 0.22)) * 0.6 + noise(side * vec2(9.0, 1.3)) * 0.4;
      float v = (0.045 + 0.17 * soot * soot) * (0.30 + 1.25 * sky) * (1.0 + 1.1 * max(0.0, dot(n, vec3(-0.8, 0.3, 0.5))));
      float near = clamp(1.0 - d / 45.0, 0.0, 1.0);
      vec2 b = vec2(side.x / 1.1 + 0.5 * mod(floor(side.y / 0.55), 2.0), side.y / 0.55), f = abs(fract(b) - 0.5);
      v *= 1.0 - 0.45 * near * max(step(0.47, f.x), step(0.44, f.y));
      float rough = noise(vW.xz * 1.3 + vW.y) * 0.55 + noise(vW.xz * 5.0 + vW.y * 2.0) * 0.3 + noise(vW.xz * 19.0) * 0.15;
      float snow = (0.76 + 0.18 * rough) * mix(0.62, 1.0, smoothstep(0.15, 0.8, open));
      // snow lies on whatever faces up and has sky above it
      if (kind == 0 || kind == 7) v = mix(v, snow * 0.95, smoothstep(0.60, 0.74, n.y + (rough - 0.5) * 0.5) * smoothstep(0.22, 0.5, open) * 0.92);
      if (kind == 7) v = max(v, 0.03 + 0.03 * noise(vec2(side.x * 30.0, side.y * 2.0)));
      if (kind == 1) {
        // trodden snow: bright, worn through to the stone at the edges
        float wear = smoothstep(0.16, 0.34, rough * (0.45 + 0.55 * smoothstep(0.0, 0.35, vCol.r)) + 0.06);
        float lump = noise(vW.xz * 0.5) * 0.5 + noise(vW.xz * 2.6) * 0.3 + noise(vW.xz * 11.0) * 0.2;
        v = mix(0.10, (0.72 + 0.26 * lump) * (0.55 + 0.45 * n.y) * mix(0.6, 1.0, smoothstep(0.2, 0.8, open)), wear);
      }
      if (kind == 2) {
        // roofs: snow has slid off in tongues; where it is thin the rows of tiles show through
        float row = vW.y / 0.42, along = abs(n.x) > abs(n.z) ? vW.z : vW.x, keep = clamp(1.1 - px / 0.42, 0.0, 1.0);
        float tongue = noise(vec2(along * 0.17 + seed, vW.y * 0.085)) * 0.72 + noise(vec2(along * 0.55, vW.y * 0.16) + seed) * 0.28 + 0.10 * (noise(vec2(along * 2.3, vW.y * 0.8)) - 0.5);
        float lie = smoothstep(0.43, 0.56, tongue) * smoothstep(0.25, 0.6, open), thin = smoothstep(0.33, 0.50, tongue) * smoothstep(0.2, 0.5, open);
        float tile = mix(0.5, smoothstep(0.30, 0.62, fract(row)), keep) * (0.55 + 0.45 * noise(vec2(along * 3.2, floor(row) * 5.1)));
        float bare = (0.045 + 0.05 * soot) * (0.5 + 0.5 * open) * (1.0 - 0.35 * keep * step(0.82, fract(row)));
        v = mix(bare, 0.62, thin * tile * 0.85);
        v = mix(v, snow * 0.98, lie * (0.90 - 0.22 * keep * step(0.86, fract(row)) * (1.0 - smoothstep(0.55, 0.75, tongue))));
      }
      if (kind == 5) {
        // worn slabs under the bells
        vec2 g = abs(fract(vW.xz / 1.25) - 0.5);
        v = (0.10 + 0.07 * rough) * (1.0 - 0.5 * near * step(0.485, max(g.x, g.y))) * open;
      }
      if (kind == 3) v = 0.010 + 0.045 * max(0.0, n.y) * open + 0.03 * max(0.0, dot(n, vec3(-0.8, 0.2, 0.5))) + 0.03 * pow(1.0 - abs(dot(n, normalize(e))), 3.0);
      if (kind == 4) { vec3 h = normalize(vec3(-0.5, 0.4, 0.6) - e / d); v = 0.045 + 0.10 * pow(max(0.0, dot(n, h)), 3.0) + 0.22 * pow(max(0.0, dot(n, h)), 40.0) + 0.06 * soot; v *= mix(0.4, 1.0, open); }
      vec3 c = vec3(v) * mix(vec3(1.0), vec3(1.10, 0.96, 0.84), uDawn * 0.6);
      // cool shadows once there is colour at all
      c = mix(c, c * vec3(0.84, 0.92, 1.12), uDawn * (1.0 - smoothstep(0.1, 0.6, v)));
      if (kind == 6) {
        // leaded glass: black, until the bells have woken whoever lives behind it
        vec2 g = abs(fract(vec2(side.x + side.y, side.x - side.y) * 2.2) - 0.5);
        float room = hash(floor(vW.xz / 4.0) + floor(vW.y / 5.0) * 7.1), lit = clamp((uLit - room * 7.0) * 1.5, 0.0, 1.0);
        c = vec3(0.014 + 0.02 * noise(side * 1.7)) + lit * mix(vec3(0.62), vec3(1.0, 0.66, 0.34), uDawn) * (0.55 + 0.45 * noise(side * 0.9)) * (1.0 - 0.6 * near * step(0.46, max(g.x, g.y)));
      }
      gl_FragColor = vec4(mix(c, air(e / d), fogAt(d)), 1.0);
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
