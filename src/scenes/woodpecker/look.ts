import * as THREE from 'three';
import { NOISE } from '../shared/sunmap';
import { photo } from '../drowned/plates';
import { BAY, FLOOD } from './layout';

/**
 * The look: a matte painting in blue-grey fog. Nothing is lit by a sun; things
 * are dark shapes in front of pale air, and the further away the paler. Only the
 * floodlights are warm. All colours are display values.
 */
const f = (v: number) => v.toFixed(3);
export const U = {
  uTime: { value: 0 },
  /** Each pair of floodlights, 0..1. */
  uFlood: { value: Array.from({ length: FLOOD.n }, () => 1) },
  /** How much of the wall's small lamps are awake, in bays from the near end; and how far the dark has come. */
  uAwake: { value: 0 }, uDark: { value: 0 },
  /** The lamp over the desk, the lamp of the receiver: colour. */
  uCabin: { value: 1 }, uTell: { value: new THREE.Vector3(0.1, 0.1, 0.1) },
  uKnock: { value: 0 },
  tRough: photo('worn.jpg', 'spillway'), tCast: photo('concrete.jpg', 'spillway'), tMetal: photo('metal.jpg', 'spillway'),
};
export const AIR = /* glsl */ `
  uniform float uTime, uFlood[${FLOOD.n}], uKnock, uCabin;
  ${NOISE}
  /** What the fog looks like in a direction: a pale place low in the north-west, dark everywhere else. */
  vec3 sky(vec3 d) {
    vec3 g = normalize(vec3(-0.10, 0.34, -0.93)); float a = acos(clamp(dot(d, g), -1.0, 1.0)), low = smoothstep(0.34, -0.02, d.y);
    vec3 c = mix(vec3(0.195, 0.232, 0.262), vec3(0.440, 0.512, 0.535), exp(-a * a * 4.0)); c = mix(c, vec3(0.270, 0.305, 0.325), exp(-a * a * 0.5) * 0.45);
    float az = atan(d.x, -d.z); c *= 0.94 + 0.12 * fbm(vec2(az * 3.0 + 9.0, d.y * 4.0 + uTime * 0.004)) + 0.03 * noise(vec2(az * 90.0, d.y * 3.0));
    return mix(c, c * vec3(0.90, 0.88, 0.88), low * 0.6);
  }
  float haze(vec3 w, float d) { float h = max(0.0, 0.5 * (w.y + cameraPosition.y)); return 1.0 - (1.0 - smoothstep(330.0, 900.0, d)) * exp(-pow(d * (0.0026 + 0.0026 * exp(-h / 26.0)), 1.55)); }
  vec3 air(vec3 c, vec3 w) { vec3 e = w - cameraPosition; float d = length(e); return mix(c, sky(e / d), haze(w, d)); }
  /** Light of the nearest floodlights. */
  vec3 floods(vec3 w, vec3 n) {
    float q = (${f(FLOOD.z)} - w.z) / ${f(FLOOD.step)}; int i0 = int(floor(q)); vec3 s = vec3(0.0);
    for (int i = i0; i <= i0 + 1; i++) { if (i < 0 || i >= ${FLOOD.n}) continue; vec3 l = vec3(${f(FLOOD.x - 1)}, ${f(FLOOD.y)}, ${f(FLOOD.z)} - float(i) * ${f(FLOOD.step)}) - w; float r2 = dot(l, l); s += uFlood[i] * (0.25 + 0.75 * max(dot(n, l / sqrt(r2)), 0.0)) / (1.0 + r2 * 0.0065); }
    return s * vec3(1.0, 0.80, 0.66);
  }
`;

const VERT = /* glsl */ `
  attribute vec4 aFace, aCol; uniform vec3 uTile; varying vec3 vW, vN, vO; varying vec2 vUv; varying vec4 vCol; flat varying vec2 vKind;
  ${NOISE}
  void main() {
    vec3 p = position; vec4 w = modelMatrix * vec4(p, 1.0); int k = int(aFace.z + 0.5);
    if (k == 1 || k == 9) {
      // steel: some sticks are gone, and the thin ones end before they would flicker
      float d = distance(w.xyz, cameraPosition), t = modelMatrix[3].y + modelMatrix[3].z, keep = 1.0;
      if (uTile.x > 0.5) { keep = step(uv.x < 0.09 ? 0.07 : -1.0, hash(vec2(aCol.r * 251.0, t))); keep *= k == 9 ? 1.0 - smoothstep(45.0, 70.0, d) : 1.0 - smoothstep(170.0, 215.0, d + 20.0 * step(uv.x, 0.06)); }
      p -= normal * uv.x * (1.0 - keep); w = modelMatrix * vec4(p, 1.0);
    }
    vW = w.xyz; vO = position; vN = mat3(modelMatrix) * normal; vUv = uv; vCol = aCol; vKind = aFace.zw; gl_Position = projectionMatrix * viewMatrix * w;
    if (uTile.y > 0.5) gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * 0.05; // in hand: before everything
  }`;
const FRAG = /* glsl */ `
  varying vec3 vW, vN, vO; varying vec2 vUv; varying vec4 vCol; flat varying vec2 vKind; uniform sampler2D tRough, tCast, tMetal; uniform vec3 uTile, uTell, uReels; uniform float uNeedle;
  ${AIR}
  void main() {
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; int k = int(vKind.x + 0.5), id = int(vKind.y + 0.5); float ao = vCol.a; bool held = uTile.y > 0.5;
    // dull light from everywhere, a little more from above and from the pale side
    vec3 sky0 = vec3(0.80, 0.90, 0.96) * (0.56 + 0.30 * n.y + 0.22 * max(dot(n, normalize(vec3(-0.5, 0.2, -0.3))), 0.0) + 0.16 * max(dot(n, vec3(-0.45, 0.1, 0.88)), 0.0)); vec3 c = vec3(0.10), glow = vec3(0.0);
    bool room = vW.y > 25.9 && vW.y < 31.5 && vW.x > -14.05 && vW.x < 9.0 && vW.z > -15.05 && vW.z < -4.95;
    if (k == 0 || k == 8) {
      vec2 p = k == 8 ? vW.xz + vW.y : vUv; vec3 a = texture2D(tCast, p / 5.1).rgb, b = texture2D(tRough, p / 3.7 + 0.3).rgb, big = texture2D(tRough, p.yx / 17.0).rgb; float age = smoothstep(0.35, 0.65, fbm(p * 0.13 + 4.0));
      c = mix(a, b, age) * (0.55 + 0.9 * big.g) * vec3(0.52, 0.53, 0.55) * vCol.r;
      float side = 1.0 - step(0.7, n.y), run = noise(vec2(p.x * 1.1, p.y * 0.10)) * 0.55 + noise(vec2(p.x * 5.0 + 9.0, p.y * 0.16)) * 0.3 + noise(vec2(p.x * 15.0, p.y * 0.3)) * 0.15;
      c *= mix(1.0, 0.45, smoothstep(0.48, 0.70, run) * side * 0.85); c = mix(c, c * vec3(1.02, 0.72, 0.58), smoothstep(0.52, 0.78, noise(vec2(p.x * 1.9 + 40.0, p.y * 0.14)) * 0.7 + vCol.g * 0.3) * side * 0.6);
      if (k == 8) c = mix(vec3(0.120, 0.112, 0.105), vec3(0.17, 0.155, 0.14), fbm(vW.xz * 1.3)) * (0.7 + 0.5 * n.y);
    } else if (k == 1 || k == 9) c = mix(vec3(0.058, 0.063, 0.072), vec3(0.105, 0.085, 0.078), smoothstep(0.45, 0.8, noise(vW.xy * vec2(0.5, 0.25) + vW.z * 0.4)));
    else if (k == 2) { vec3 t = texture2D(tMetal, (abs(n.x) > 0.6 ? vO.zy : abs(n.y) > 0.6 ? vO.xz : vO.xy) / (held ? 0.5 : 2.3)).rgb; float worn = held ? 0.0 : smoothstep(0.05, 0.25, t.r - t.b); float run = noise(vec2((vO.x + vO.z) * 2.3, vO.y * 0.25)); c = vCol.rgb * (held ? 1.0 : 0.62 + 0.75 * t.b) * 1.05; c = mix(c, vec3(0.19, 0.115, 0.08), worn * (held ? 0.0 : 0.38)); if (!held) c *= mix(1.0, 0.55, smoothstep(0.5, 0.8, run)); }
    else if (k == 4) { vec2 q = vO.xz * 9.0; float near = 1.0 - smoothstep(4.0, 22.0, distance(vW, cameraPosition)); c = vec3(0.17, 0.175, 0.18) * vCol.r * 1.25; c *= 1.0 - 0.55 * near * (1.0 - step(0.22, fract(q.x)) * step(0.12, fract(q.y * 0.3))) * step(0.6, abs(n.y)); c = mix(c, vec3(0.13, 0.085, 0.065), smoothstep(0.5, 0.75, fbm(vW.xz * 0.9)) * 0.7); }
    else if (k == 6) { c = vCol.rgb; float wear = fbm((abs(n.x) > 0.6 ? vO.zy : abs(n.y) > 0.6 ? vO.xz : vO.xy) * (held ? 60.0 : 6.0)); c *= 0.82 + 0.36 * wear; }
    else if (k == 7) {
      // the dial: an arc with ticks, green at its right end where it is clear
      vec2 p = (vO.xy - vec2(-0.024, -0.006)) / 0.048; float r = length(p), a = atan(p.x, p.y), w = fwidth(r) + 0.004;
      c = vec3(0.74, 0.68, 0.50) * (0.86 + 0.1 * noise(vO.xy * 300.0)); float in1 = step(abs(a), 0.96), line = smoothstep(w * 1.4, 0.0, abs(r - 0.84)) * in1, tick = smoothstep(0.10, 0.03, abs(fract(a * 4.0) - 0.5)) * step(0.84, r) * step(r, 0.97) * in1; tick = step(0.44, abs(fract(a * 4.17 + 0.5) - 0.5)) * step(0.82, r) * step(r, 0.97) * in1;
      c = mix(c, vec3(0.10), max(line, tick)); c = mix(c, vec3(0.16, 0.42, 0.24), step(0.43, a) * step(a, 0.96) * step(0.87, r) * step(r, 0.96)); glow = c * 0.06;
    } else if (k == 3) { glow = id == 0 ? vec3(1.0, 0.93, 0.84) : id == 2 ? vec3(1.3, 1.05, 0.72) * uCabin : id == 4 ? uTell : id == 5 ? vec3(0.42, 0.07, 0.04) : vec3(1.0, 0.7, 0.3) * uReels.x; c = vec3(0.0); if (id == 0) { int i = int(clamp(floor((${f(FLOOD.z)} - vW.z) / ${f(FLOOD.step)} + 0.5), 0.0, ${f(FLOOD.n - 1)})); glow = mix(vec3(0.10), glow, uFlood[i]); } }
    else if (k == 5) c = vec3(0.025);
    vec3 o = c * sky0 * mix(0.55, 1.12, ao) + c * floods(vW, n) * 1.5 * mix(0.4, 1.0, ao);
    // the cabin's one lamp
    vec3 l = vec3(-10.9, 29.3, -10.0) - vW; if (room) o = o * 0.62 + c * vec3(1.0, 0.76, 0.48) * uCabin * (0.18 + 0.82 * max(dot(n, normalize(l)), 0.0)) * 3.4 / (1.0 + dot(l, l) * 0.16) * mix(0.5, 1.0, ao);
    if (held) { o = c * (0.62 + 0.25 * n.y + 0.10 * n.x) * vec3(0.86, 0.95, 1.0) * mix(0.45, 1.15, ao) + c * uTell * 0.5 * smoothstep(0.09, 0.0, distance(vO.xy, vec2(0.062, 0.032))) * 3.0 + pow(max(dot(reflect(vec3(0.0, 0.0, -1.0), normalize((viewMatrix * vec4(n, 0.0)).xyz)), normalize(vec3(-0.3, 0.8, 0.5))), 0.0), 16.0) * 0.06 + glow; gl_FragColor = vec4(o, 1.0); return; }
    o += glow; gl_FragColor = vec4(air(o, vW), 1.0);
  }`;

/** One program for everything solid. `uTile`: x 1 for the repeated steel, y 1 for what you hold. */
const solid = (tile: number, held: number) => new THREE.ShaderMaterial({ uniforms: { ...U, uTile: { value: new THREE.Vector3(tile, held, 0) }, uReels }, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: FRAG });
export const uReels = { value: new THREE.Vector3() };
export const material = solid(0, 0), repeated = solid(1, 0), inHand = solid(0, 1);

/** The plain: big cast slabs that have sunk, cracked and grown over. */
export const plain = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: 'varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
  fragmentShader: /* glsl */ `varying vec3 vW; uniform sampler2D tRough, tCast; ${AIR}
    void main() {
      vec2 p = mat2(0.971, 0.239, -0.239, 0.971) * vW.xz; float d = distance(vW, cameraPosition), row = floor(p.y / 4.2); vec2 q = vec2(p.x / 6.3 + 0.5 * mod(row, 2.0), p.y / 4.2) + (noise(p * 0.45) - 0.5) * 0.035; vec2 id = floor(q), e = abs(fract(q) - 0.5) * vec2(6.3, 4.2), m = vec2(3.15, 2.1) - e;
      float gap = min(m.x, m.y), one = hash(id + 40.0), fine = 1.0 - smoothstep(25.0, 90.0, d);
      vec3 a = texture2D(tRough, p / 5.3 + one).rgb, b = texture2D(tCast, p / 3.1).rgb; vec3 c = mix(a, b, 0.4) * (0.5 + 0.9 * texture2D(tRough, p.yx / 23.0).g) * vec3(0.40, 0.385, 0.375) * (0.72 + 0.45 * one);
      // cracks that run on from slab to slab
      float w = abs(fbm(p * 0.22 + 3.0) - 0.5), v = abs(fbm(p * 0.35 + 30.0) - 0.47); float crack = max(smoothstep(0.014, 0.003, w), smoothstep(0.010, 0.002, v) * step(0.5, one)); c *= 1.0 - 0.72 * crack * fine; c *= mix(0.30, 1.0, smoothstep(0.02, 0.16 + 0.15 * noise(p * 1.7), gap) * 0.9 + 0.1 * (1.0 - fine));
      float weeds = smoothstep(0.56, 0.72, fbm(p * 0.085 + 12.0) + 0.14 * smoothstep(0.5, 0.0, gap)); c = mix(c, vec3(0.088, 0.080, 0.070) * (0.6 + 0.8 * noise(p * 6.0)), weeds * 0.8);
      float wet = smoothstep(0.58, 0.68, fbm(p * 0.06 + 70.0)) * (1.0 - weeds); c *= 1.0 - 0.35 * wet; vec3 r = reflect((vW - cameraPosition) / d, vec3(0.0, 1.0, 0.0)); float fr = pow(1.0 - r.y, 5.0);
      // it is darker under the wall
      float under = smoothstep(-5.0, 2.0, vW.x) * smoothstep(30.0, 24.0, vW.x) * step(vW.z, 0.5);
      vec3 o = c * vec3(0.80, 0.84, 0.87) * 1.3 * (1.0 - 0.55 * under) + c * floods(vW, vec3(0.0, 1.0, 0.0)) * 2.0 * (1.0 - 0.6 * under) + sky(r) * (0.05 + 0.30 * wet) * fr * (1.0 - 0.7 * under);
      gl_FragColor = vec4(air(o, vW), 1.0);
    }`,
});

/** Flat pictures of the steel, for where the sticks would be thinner than a pixel. Red: what carries, green: wires. */
export const card = (map: THREE.Texture, mass: number) => new THREE.ShaderMaterial({
  uniforms: { ...U, tMap: { value: map }, uMass: { value: mass } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: 'varying vec3 vW; varying vec2 vUv; void main() { vUv = uv; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
  fragmentShader: /* glsl */ `varying vec3 vW; varying vec2 vUv; uniform sampler2D tMap; uniform float uMass; ${AIR}
    void main() {
      float d = distance(vW, cameraPosition); vec4 t = texture2D(tMap, vUv); float far = smoothstep(150.0, 200.0, d), torn = smoothstep(0.76, 0.84, noise(vec2(vW.z + vW.x * 1.7, vW.y) * 0.17 + 5.0));
      float a = 1.0 - (1.0 - t.r * far) * (1.0 - t.g * smoothstep(30.0, 65.0, d)) * (1.0 - t.b * 0.9 * smoothstep(4.0, 16.0, d)); a *= 1.0 - 0.75 * torn; a = 1.0 - (1.0 - a) * (1.0 - uMass * smoothstep(12.0, 60.0, d) * smoothstep(-6.0, -50.0, vW.z) * (0.50 + 0.65 * noise(vec2(vW.z * 0.11, vW.y * 0.04) + 20.0)));  if (a < 0.01) discard;
      vec3 c = vec3(0.050, 0.055, 0.064) + vec3(0.085) * floods(vW, vec3(-1.0, 0.0, 0.0));
      gl_FragColor = vec4(air(c, vW), min(a * 1.15, 1.0));
    }`,
});

/** Lamps as they look through fog: a hard core, a soft ball, and a faint very large one. position: where; aLamp: size in metres, which one, kind. */
export const shine = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `attribute vec3 aAt, aLamp; uniform float uTime, uFlood[${FLOOD.n}], uAwake, uDark; varying vec2 vP; varying float vA, vK; varying vec3 vW;
    void main() {
      vP = position.xy * 2.0; vK = aLamp.z; vec4 v = viewMatrix * vec4(aAt, 1.0); float d = length(v.xyz), size = aLamp.x;
      if (aLamp.z < 0.5) vA = uFlood[int(aLamp.y + 0.5)];
      else { float bay = (-aAt.z) / ${f(BAY.len)}; vA = smoothstep(bay, bay + 1.0, uAwake) * step(uDark, bay) * (0.75 + 0.25 * sin(uTime * (0.6 + aLamp.y) + aLamp.y * 40.0)); size *= 1.0 + d * 0.011; }
      // glass never shrinks to nothing: it is light
      vA *= exp(-pow(d * 0.00135, 1.3)); v.xyz *= 1.0 - min(2.5 / d, 0.2); v.xy += position.xy * size; vW = aAt; if (vA < 0.004) v = vec4(0.0, 0.0, 9.0, 1.0); gl_Position = projectionMatrix * v;
    }`,
  fragmentShader: /* glsl */ `varying vec2 vP; varying float vA, vK; varying vec3 vW;
    void main() { float r = length(vP); if (r > 1.0) discard; float e = 1.0 - r; vec3 c; if (vK < 0.25) c = vec3(0.50, 0.385, 0.325) * pow(e, 2.6) * 0.62; else if (vK < 0.5) c = vec3(1.0, 0.90, 0.80) * (smoothstep(0.34, 0.16, r) * 1.2 + pow(e, 3.0) * 0.55); else c = vec3(1.0, 0.72, 0.46) * (smoothstep(0.30, 0.10, r) + pow(e, 3.0) * 0.4) * 0.9;
      gl_FragColor = vec4(c * vA, 1.0); }`,
});
/** Lamps beyond the plain. aLamp.x: when it comes on. */
export const uNear = { value: 0 };
export const distant = new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, uNear }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'attribute vec3 aAt, aLamp; uniform float uTime, uNear; varying vec2 vP; varying float vA; void main() { vP = position.xy * 2.0; float t = uNear - aLamp.x; vA = smoothstep(0.0, 2.5, t) * (0.85 + 0.15 * sin(uTime * (0.5 + aLamp.y) + aLamp.y * 30.0)) * aLamp.z; vec4 v = viewMatrix * vec4(aAt, 1.0); v.xy += position.xy * 120.0 * aLamp.z; gl_Position = projectionMatrix * v; }',
  fragmentShader: 'varying vec2 vP; varying float vA; void main() { float r = length(vP); if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.80, 0.58) * (smoothstep(0.13, 0.05, r) * 1.1 + pow(1.0 - r, 3.0) * 0.55) * vA, 1.0); }',
});
/** The camera's lens is shifted (index.ts), and the sky has to know. */
const SKY = 'varying vec3 vD; void main() { vD = vec3(position.x / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0) * mat3(viewMatrix); gl_Position = vec4(position.xy, 1.0, 1.0); }';
export const fogDome = new THREE.ShaderMaterial({ uniforms: U, depthWrite: false, depthTest: false, vertexShader: SKY, fragmentShader: `varying vec3 vD; ${AIR} void main() { vec3 d = normalize(vD); gl_FragColor = vec4(sky(vec3(d.x, max(d.y, -0.02), d.z)), 1.0); }` });
