import * as THREE from 'three';
import { rng } from '../../core/noise';
import { photo } from '../drowned/plates';
import { SKY_VERTEX, skyTriangle } from '../shared/real';
import { BOWLS, RING, SLAB } from './layout';
import { LAND, tLand } from './land';

/**
 * The look: a dark photograph of wet stone and moss. Nearly all the light is mist:
 * `glow()` says how bright the air is at any place, and the same function is the
 * sky, the fog, and what water and wet rock mirror. `uRain` is the weather (1 rain,
 * 0 quiet), set anew for each of the two pictures of a frame (gate.ts).
 */
const f = (v: number) => v.toFixed(3);
/** Random numbers in a texture: smooth noise for one look (as in The Spillway). */
const dice = (() => {
  const n = 256, roll = rng(23), t = new THREE.DataTexture(Uint8Array.from({ length: n * n }, () => roll() * 256), n, n, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { value: t };
})();

export const U = {
  uTime: { value: 0 },
  uRain: { value: 1 },
  /** Metres the rain has fallen, and how fast it falls: 1 as always, 0 hanging, below 0 upwards. */
  uFall: { value: 0 }, uSpeed: { value: 1 },
  /** 0..1: the mist opens. */
  uEnd: { value: 0 },
  /** One per bowl: how far its note has run round the ring. */
  uVoice: { value: [0, 0, 0] },
  uBowl: { value: BOWLS.map((b) => new THREE.Vector4(b.x, 0, b.z, 0)) },
  tRock: photo('rock.jpg', 'rain', [40, 38, 34]), tRockR: photo('rock-relief.jpg', 'rain', [128, 128, 200]),
  tMoss: photo('moss.jpg', 'rain', [70, 64, 30]), tMossR: photo('moss-relief.jpg', 'rain', [128, 128, 220]),
  tField: photo('field.jpg', 'rain', [90, 80, 30]),
  tDice: dice, tLand,
};

export const AIR = /* glsl */ `
  uniform float uTime, uRain, uEnd, uSpeed, uFall, uVoice[3]; uniform vec4 uBowl[3]; uniform sampler2D tDice;
  float hash(vec2 p) { return texelFetch(tDice, ivec2(floor(p + 0.5)) & 255, 0).r; }
  float noise(vec2 p) { vec2 i = floor(p), f = p - i; return textureLod(tDice, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, 0.0).r; }
  float fbm(vec2 p) { return noise(p) * 0.52 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.14 + noise(p * 8.3 + 1.9) * 0.07; }
  vec3 lin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
  vec3 expose(vec3 c) { c = max(c, 0.0) * 1.15; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
  /** How bright the mist is at p: bright high up in the gap, dark along the walls. */
  vec3 glow(vec3 p) {
    float h = clamp(p.y / 62.0, 0.0, 1.3), x = p.x + 2.0 + 5.0 * (noise(vec2(p.y * 0.05, p.z * 0.02)) - 0.5), w = mix(11.0, 25.0, h), g = exp(-x * x / (w * w));
    // sheets of rain and slow banks of fog
    float veil = 0.86 + 0.28 * noise(vec2(p.x * 0.045 + uTime * 0.008, p.y * 0.035 + 4.0)) + 0.05 * (noise(vec2(p.x * 0.7, p.y * 0.02 + uTime * 0.35 * uSpeed)) - 0.5) * uRain;
    vec3 wet = mix(vec3(0.0075, 0.0120, 0.0095) + vec3(0.022, 0.030, 0.025) * smoothstep(0.0, 0.5, h), mix(vec3(0.085, 0.128, 0.106), vec3(0.58, 0.72, 0.60), smoothstep(0.05, 0.95, h)), g * mix(0.75, 1.0, h)) * veil;
    vec3 dry = mix(vec3(0.085, 0.100, 0.092), vec3(0.60, 0.64, 0.59), smoothstep(-0.06, 0.62, h)) * mix(0.55, 1.0, exp(-x * x / (w * w * 3.4))) * (0.92 + 0.16 * noise(p.xy * 0.03));
    vec3 c = mix(dry, wet, uRain);
    // at the end: blue above, gold where the sun must be
    vec3 open = mix(vec3(0.62, 0.56, 0.42), vec3(0.34, 0.52, 0.72), smoothstep(0.15, 1.1, h)) + vec3(1.5, 1.05, 0.55) * exp(-dot(vec2(p.x - 6.0, p.y - 52.0), vec2(p.x - 6.0, p.y - 52.0)) / 900.0);
    return mix(c, open * (0.35 + 0.65 * g) * (0.9 + 0.2 * veil), uEnd);
  }
  vec3 through(vec3 c, vec3 w) {
    c = mix(c, vec3(dot(c, vec3(0.33))), 0.30 * (1.0 - uRain)); vec3 e = w - cameraPosition; float d = length(e), low = exp(-max(w.y - 1.0, 0.0) * 0.14);
    float h = 1.0 - exp(-pow(d / mix(mix(112.0, 122.0, uRain), 210.0, uEnd), mix(1.5, 2.1, uRain)) - low * d * mix(0.0016, 0.0005, uRain));
    return mix(c, glow(cameraPosition + e * min(1.0, 125.0 / d)), h);
  }
  /** Light that falls on n at w: from above, and a little from the gap. Brighter in some places than in others, as if the clouds were thinner there. */
  vec3 fallen(vec3 w, vec3 n, float open) {
    vec2 a = (w.xz - vec2(-10.5, -25.0)) / vec2(9.5, 15.0), b = (w.xz - vec2(3.0, -46.0)) / vec2(13.0, 22.0), c = (w.xz - vec2(10.5, -19.0)) / vec2(8.0, 12.0);
    float pool = 0.10 + 1.45 * exp(-dot(a, a)) + 0.34 * exp(-dot(b, b)) + 0.20 * exp(-dot(c, c)) + 0.22 * smoothstep(-74.0, -84.0, w.z) + 0.30 * exp(-dot(w.xz - vec2(13.5, -46.0), w.xz - vec2(13.5, -46.0)) / 42.0); pool *= 0.78 + 0.44 * noise(w.xz * 0.13 + uTime * 0.01);
    pool = mix(mix(1.05, pool, uRain), 0.95, uEnd); pool *= mix(1.0, 0.40, smoothstep(2.0, 26.0, w.y) * uRain);
    float up = 0.5 + 0.5 * n.y, key = max(dot(n, vec3(0.05, 0.90, -0.43)), 0.0);
    vec3 l = (vec3(0.50, 0.60, 0.52) * up * up * open + vec3(0.95, 1.02, 0.84) * key * mix(0.4, 1.0, open)) * pool;
    l = mix(vec3(0.70, 0.72, 0.68) * pool * (up * open + 0.35 * key), l, uRain);
    return l + uEnd * vec3(2.1, 1.45, 0.72) * max(dot(n, normalize(vec3(0.30, 0.62, -0.72))), 0.0) * (0.3 + 0.7 * open);
  }
  /** What something wet mirrors. */
  vec3 mirror(vec3 w, vec3 r) { return r.y > -0.05 ? glow(w + r * 70.0) * smoothstep(-0.05, 0.12, r.y) : vec3(0.004, 0.006, 0.004); }
  /** Rings of drops on water, as a slope. */
  vec2 drops(vec2 p, float size) {
    vec2 s = vec2(0.0);
    for (int k = 0; k < 2; k++) { vec2 q = p / size + float(k) * 13.7, i = floor(q), f = q - i; float r = hash(i + float(k) * 91.0), t = fract(uFall * 0.11 + r * 7.0), n = hash(i.yx + 17.0 + floor(uFall * 0.11 + r * 7.0) * 3.0); vec2 c = f - 0.3 - 0.4 * vec2(n, fract(n * 7.7)); float d = length(c), w = (d - t * 0.42) * 26.0; s += c / max(d, 0.02) * sin(w) * exp(-w * w * 0.10) * (1.0 - t) * smoothstep(0.5, 0.3, d); }
    return s;
  }
  vec3 mossy(float l, float wide1) { return mix(vec3(0.0060, 0.0095, 0.0016), mix(vec3(0.060, 0.088, 0.013), vec3(0.120, 0.132, 0.022), wide1), l); }
`;

const PHOTOS = /* glsl */ `uniform sampler2D tRock, tRockR, tMoss, tMossR, tField;`;

/** The valley floor and its walls: moss, mud, and slate where it is steep. */
export const groundMaterial = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: 'attribute float aOpen; varying vec3 vW, vN; varying float vO; invariant gl_Position; void main() { vW = position; vN = normal; vO = aOpen; vec4 w = modelMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: /* glsl */ `varying vec3 vW, vN; varying float vO; ${AIR} ${PHOTOS} ${LAND}
    void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float d = distance(vW, cameraPosition), near = smoothstep(45.0, 8.0, d);
      vec2 p = vW.xz; float steep = smoothstep(0.80, 0.50, n.y + (fbm(p * 0.5) - 0.5) * 0.45), big = fbm(p * 0.11 + 3.0), side = step(0.0, vW.x);
      // moss: how light it is comes from two sizes of one photograph, its colour from us
      vec3 m1 = texture2D(tMoss, p / 2.3).rgb, m2 = texture2D(tMoss, p.yx / 7.9 + 0.3).rgb, fl = texture2D(tField, p / 17.0).rgb; vec2 t1 = texture2D(tMossR, p / 2.3).xy * 2.0 - 1.0, t2 = texture2D(tMossR, p.yx / 7.9 + 0.3).yx * 2.0 - 1.0;
      float l = clamp(dot(m1, vec3(0.3, 0.9, -0.1)) * 1.1 * mix(1.0, 1.35, m2.g) + (fl.g - 0.35) * 0.6 - 0.10, 0.0, 1.0); vec3 c = mossy(smoothstep(0.08, 0.80, l), smoothstep(0.30, 0.75, big + 0.2 * (m2.r - 0.3)));
      // bare earth in hollows and beside the water
      float above = vW.y - brook(vW.z), bank = abs(vW.x) < 20.0 ? smoothstep(0.70, 0.10, above + 1.1 * (fbm(p * 0.7 + 8.0) - 0.5)) * smoothstep(9.0, 5.0, abs(vW.x + 1.5)) : 0.0, mud = clamp(bank + smoothstep(0.60, 0.74, fbm(p * 0.23 + 31.0) - 0.03 + 0.12 * (m2.r - m2.g)), 0.0, 1.0) * (1.0 - steep);
      vec3 earth = (dot(lin(m1), vec3(0.4)) + 0.015) * vec3(0.20, 0.165, 0.095); c = mix(c, earth, mud * 0.88);
      float rough = 0.85, wet = uRain * (0.10 + 0.45 * mud);
      n = normalize(n + vec3(t1.x + 0.6 * t2.x, 0.0, -t1.y - 0.6 * t2.y) * (0.55 + 0.5 * near) * (1.0 - 0.6 * steep));
      if (steep > 0.01) {
        vec2 q = vec2(p.y + p.x * 0.35, vW.y + p.y * 0.28 * side) / 5.5; vec3 r1 = texture2D(tRock, q).rgb, r2 = texture2D(tRock, q * 0.31 + 0.4).rgb, z = texture2D(tRockR, q).rgb; vec2 zz = z.xy * 2.0 - 1.0 + (texture2D(tRockR, q * 0.31 + 0.4).xy * 2.0 - 1.0);
        vec3 rc = mix(vec3(dot(lin(r1), vec3(0.33))), lin(r1), 0.45) * (0.35 + 1.4 * r2.g) * 0.55, rn = normalize(normalize(vN) + vec3(0.0, zz.y * 0.9, zz.x * 0.9));
        float grown = smoothstep(0.46, 0.62, fbm(vec2(p.y * 0.35, vW.y * 0.5)) + 0.45 * (rn.y - 0.35) + 0.16 * (1.0 - side)); rc = mix(rc, mossy(0.55 * r1.g + 0.25, big) * vec3(0.52, 0.78, 0.9), grown); rn = normalize(mix(rn, n, grown * 0.5));
        c = mix(c, rc, steep); n = normalize(mix(n, rn, steep)); wet = mix(wet, uRain * (0.95 - 0.8 * grown), steep); rough = mix(rough, 0.35, steep * uRain);
      }
      vec3 lit = fallen(vW, n, vO * vO), o = c * lit * 1.5;
      vec3 r = reflect(-v, n); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0); o += mirror(vW, r) * fr * wet * mix(1.5, 1.0, steep) * vO * (1.0 - rough * 0.6);
      // water running down the walls in threads
      if (steep > 0.02 && uRain > 0.0) {
        float across = vW.y - 0.62 * vW.z + 1.6 * (noise(p * 0.11) - 0.5), lane = smoothstep(0.42, 0.62, noise(vec2(across * 0.33, vW.z * 0.035 + 5.0))), fine = smoothstep(40.0, 15.0, d), a = mix(noise(vec2(across * 3.6, vW.z * 0.07)), noise(vec2(across * 19.0, vW.z * 0.3)), fine) * 0.55 + noise(vec2(across * 9.0, vW.z * 0.16)) * 0.45;
        float th = smoothstep(0.66, 0.78, a) * lane * (0.25 + 0.75 * noise(vec2(vW.z * 1.1 + uFall * 0.35, across * 6.0))); o += th * smoothstep(0.02, 0.4, steep) * uRain * mix(0.10, 1.0, side) * vec3(0.175, 0.215, 0.215) * (0.35 + vO) * smoothstep(-95.0, -25.0, vW.z) * smoothstep(5.0, 24.0, d) * (1.0 - uEnd * 0.6);
      }
      gl_FragColor = vec4(expose(through(o, vW)), 1.0);
    }`,
});

/** Everything from Blender. Kinds: 0 rock, 1 the ring, 2 roots, 3 ferns, 4 bowls (seed: which). */
export const material = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `attribute vec4 aFace, aCol; uniform float uTime, uRain, uSpeed; varying vec3 vW, vN, vP; varying vec2 vUv; varying vec4 vCol; flat varying vec2 vKind; invariant gl_Position;
    void main() {
      mat4 m = modelMatrix; vKind = aFace.zw; vCol = aCol;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix; vKind.y += float(gl_InstanceID) * 0.37;
      #endif
      vec4 w = m * vec4(position, 1.0);
      // drops knock the leaves about
      if (aFace.z > 2.5 && aFace.z < 3.5) { float a = uTime * (1.4 + fract(vKind.y * 3.3)) + w.x * 3.0; w.y += position.y * uRain * clamp(uSpeed, 0.0, 1.0) * (0.03 * sin(a) + 0.05 * pow(max(sin(a * 2.3 + w.z * 9.0), 0.0), 8.0)); }
      vW = w.xyz; vP = position; vN = mat3(m) * normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `varying vec3 vW, vN, vP; varying vec2 vUv; varying vec4 vCol; flat varying vec2 vKind; ${AIR} ${PHOTOS}
    void main() {
      int k = int(vKind.x + 0.5); vec3 n = normalize(vN), v = normalize(cameraPosition - vW); if (!gl_FrontFacing && k != 3) n = -n;
      vec3 c, add = vec3(0.0); float gleam = 0.0; float ao = vCol.a, wet = uRain, rough = 0.3;
      if (k == 3) {
        // the leaves of a frond, cut out of a strip
        float s = abs(vUv.x * 2.0 - 1.0), y = vUv.y * 17.0 - s * 1.5, e = abs(fract(y) - 0.5); if (s > 0.07 && (e > 0.46 * (1.0 - s * 0.62) || s > 0.55 + 0.45 * hash(vec2(floor(y), floor(vKind.y * 9.0 + vCol.r * 50.0))))) discard;
        c = mix(vec3(0.020, 0.042, 0.007), vec3(0.060, 0.105, 0.016), vCol.g) * vCol.r * (0.75 + 0.6 * fract(vKind.y * 7.1)) * (1.0 - 0.35 * smoothstep(0.1, 0.5, e)); ao *= 0.35 + 0.65 * vCol.g; wet *= 0.10; n = normalize(n + vec3(0.0, 0.0, (fract(y) - 0.5) * 0.5));
      } else if (k == 2) { c = vec3(0.018, 0.017, 0.010); ao = 0.6; wet *= 0.4; }
      else {
        vec2 q; vec3 T, B; vec3 rel = vW - vec3(${f(RING.x)}, ${f(RING.y)}, ${f(RING.z)}); float ring = length(rel.xy), ang = atan(rel.x, -rel.y);
        if (k == 1) { vec3 o = vec3(rel.xy / ring, 0.0); T = vec3(-o.y, o.x, 0.0); bool face = abs(n.z) > 0.6; q = vec2(ang * 12.0, face ? ring : vW.z); B = face ? o : vec3(0.0, 0.0, 1.0); }
        else { vec3 a = abs(n); if (a.y > a.x && a.y > a.z) { q = vP.xz; T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, 1.0); } else if (a.x > a.z) { q = vP.zy; T = vec3(0.0, 0.0, 1.0); B = vec3(0.0, 1.0, 0.0); } else { q = vP.xy; T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); } q += fract(vKind.y) * 5.0; }
        float line1 = 0.0; float size = k == 1 ? 3.6 : k == 4 ? 0.9 : 1.9; vec3 r1 = texture2D(tRock, q / size).rgb, z = texture2D(tRockR, q / size).rgb; vec2 t = z.xy * 2.0 - 1.0;
        if (k == 1) { vec3 r2 = texture2D(tRock, q / 1.1 + 0.3).rgb; t += (texture2D(tRockR, q / 1.1 + 0.3).xy * 2.0 - 1.0) * 0.6; r1 *= 0.6 + 0.9 * r2.g; float bed = noise(vec2(q.y * 5.0, ang * 2.5)) * 0.6 + noise(vec2(q.y * 21.0, ang * 7.0)) * 0.4; line1 = smoothstep(0.60, 0.74, bed) * smoothstep(0.35, 0.7, noise(vec2(ang * 9.0, q.y * 2.0))); r1 *= smoothstep(0.18, 0.60, bed) * 1.35; }
        n = normalize(n + (T * t.x + B * t.y) * (k == 4 ? 0.35 : 0.8)); c = mix(vec3(dot(lin(r1), vec3(0.33))), lin(r1), 0.45) * (k == 4 ? vec3(0.95, 0.98, 1.0) : k == 1 ? vec3(0.24, 0.31, 0.31) : vec3(0.42, 0.50, 0.54)) + 0.003; rough = mix(0.22, 0.55, z.z);
        gleam = line1 * smoothstep(0.25, 0.55, r1.g) * 1.5;
        // moss on what looks up
        float g = smoothstep(k == 1 ? 0.30 : 0.52, k == 1 ? 0.65 : 0.85, vCol.r + 0.35 * (texture2D(tMoss, q / 1.4).g - 0.35) + 0.25 * (noise(vW.xz * 2.0) - 0.5)); vec3 mo = texture2D(tMoss, vW.xz / 1.3 + vW.y * 0.3).rgb;
        if (k != 4) { c = mix(c, mossy(smoothstep(0.05, 0.75, mo.g * 1.4), 0.3) * 0.75, g); wet *= 1.0 - 0.85 * g; n = normalize(mix(n, normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0) + (texture2D(tMossR, vW.xz / 1.3 + vW.y * 0.3).xyx * 2.0 - 1.0) * 0.5, g * 0.7)); }
        else { c = mix(c, vec3(0.030, 0.034, 0.034), 0.55) * 1.5; float id = vKind.y; int b = int(floor(id + 0.5)); float band = smoothstep(0.025, 0.012, abs(vP.y - 0.36)); add = vec3(0.55, 0.95, 0.75) * band * uBowl[b].w * 1.6; }
        if (k == 1 && abs(vN.z) > 0.45) {
          // three rings of cut signs; a note runs up both sides at once
          for (int i = 0; i < 3; i++) {
            float q0 = ring - (10.75 + float(i) * 1.15), cell = ang * (10.75 + float(i) * 1.15) / 0.62, id = floor(cell), x = fract(cell) - 0.5, h1 = hash(vec2(id + 40.0, float(i) * 7.0 + step(0.0, rel.z) * 3.0)); if (abs(q0) > 0.34) continue;
            float line = min(abs(x + 0.28 - 0.56 * step(0.5, h1)), min(abs(q0 - 0.16 + 0.3 * fract(h1 * 5.0)) + step(0.36, abs(x)), abs(q0 * 0.8 + x * (h1 > 0.3 ? 1.0 : -1.0)) + step(0.62, fract(h1 * 11.0)))) ; float cut = smoothstep(0.05, 0.022, line) * smoothstep(0.34, 0.26, abs(q0)) * step(0.12, fract(h1 * 23.0)) * (1.0 - 0.8 * g);
            float on = smoothstep(0.0, 0.25, uVoice[i] * 3.5 - abs(ang)); c *= 1.0 - 0.65 * cut; add += vec3(0.42, 0.92, 0.66) * on * (cut * (0.75 + 0.2 * sin(uTime * 0.7 + id)) + 0.035 * smoothstep(0.34, 0.0, abs(q0)));
          }
        }
      }
      float open = ao * ao; if (k == 0 || k == 4) { vec2 u = (vW.xz - vec2(${f(SLAB.x)}, ${f(SLAB.z)})) / vec2(${f(SLAB.rx)}, ${f(SLAB.rz)}); float in1 = smoothstep(1.15, 0.6, dot(u, u)) * step(vW.y, 4.0); open *= 1.0 - 0.55 * in1; wet *= 1.0 - 0.8 * in1; }
      vec3 o = c * fallen(vW, n, open) * (k == 1 ? 2.6 + 3.4 * uRain * smoothstep(14.0, 20.0, vW.y) : 1.5) + gleam * uRain * vec3(0.075, 0.098, 0.095) * open; vec3 r = reflect(-v, n); float fr = 0.045 + 0.955 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
      if (k == 3) o += c * 0.6 * fallen(vW, -n, 0.4) * smoothstep(0.0, 1.0, dot(-v, vec3(0.0, 0.0, -1.0)));
      o += mirror(vW, r) * fr * wet * (1.5 - rough) * (0.3 + 0.7 * open) * (k == 1 ? 0.8 : 2.0);
      gl_FragColor = vec4(expose(through(o, vW) + add), 1.0);
    }`,
});

/** The stream, and the water in a bowl (`uBowlful`): mist in a mirror, broken by drops. */
export function waterMaterial(bowl: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uRung: { value: 99 } }, defines: bowl < 0 ? {} : { BOWL: 1 },
    vertexShader: 'varying vec3 vW; varying vec2 vQ; void main() { vQ = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `varying vec3 vW; varying vec2 vQ; uniform float uRung; ${AIR} ${LAND} ${PHOTOS}
      void main() {
        vec3 e = vW - cameraPosition; float d = length(e); vec3 v = -e / d; vec2 s; float deep = 0.3, foam = 0.0;
        #ifdef BOWL
          float q = length(vQ - 0.5) * 2.0; s = drops(vW.xz, 0.16) * 0.22 * uRain + normalize(vQ - 0.5 + 1e-4) * 0.35 * sin(q * 26.0 - uRung * 38.0) * exp(-uRung * 0.55) * step(0.01, uRung);
        #else
          deep = vW.y - land(vW.xz) + (fbm(vW.xz * 2.6) - 0.5) * 0.42; if (deep < 0.0) discard;
          float run = vQ.y - uFall * 0.085 * 1.6; vec2 p = vec2(vQ.x, run); float fast = smoothstep(0.02, 0.3, deep);
          s = vec2(noise(p * vec2(3.2, 1.3)) - noise(p * vec2(3.2, 1.3) + vec2(0.4, 0.0)), noise(p * vec2(3.2, 1.3)) - noise(p * vec2(3.2, 1.3) + vec2(0.0, 0.3))) * 0.24 * fast + vec2(noise(p * vec2(9.0, 4.0) + 7.0) - 0.5, noise(p * vec2(9.0, 4.0) + 31.0) - 0.5) * 0.05 * fast;
          s += (drops(vW.xz, 0.55) * 0.10 + drops(vW.xz + 3.3, 0.24) * 0.10 * smoothstep(20.0, 6.0, d)) * smoothstep(34.0, 10.0, d); s *= mix(1.0, 0.35, smoothstep(10.0, 50.0, d));
          foam = smoothstep(0.66, 0.90, noise(p * vec2(9.0, 2.6) + 3.0) * 0.6 + noise(p * vec2(23.0, 7.0)) * 0.4 + 0.10 * smoothstep(0.10, 0.02, deep)) * smoothstep(0.0, 0.05, deep);
        #endif
        vec3 n = normalize(vec3(s.x, 1.0, s.y)), r = reflect(-v, n); r.y = abs(r.y); float fr = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 m = glow(vW + vec3(r.x, r.y * 2.6 + 0.16, r.z) * 75.0);
        #ifndef BOWL
          // the ring, upside down
          float t = (${f(RING.z)} - vW.z) / r.z; if (t > 0.0) { vec3 h = vW + r * t; float q = length(h.xy - vec2(${f(RING.x)}, ${f(RING.y)})); m = mix(m, vec3(0.010, 0.014, 0.013), smoothstep(${f(RING.r - 0.3)}, ${f(RING.r + 0.3)}, q) * smoothstep(${f(RING.R + 0.3)}, ${f(RING.R - 0.3)}, q)); }
        #endif
        vec3 bed = lin(texture2D(tMoss, vW.xz / 2.3).rgb) * vec3(0.20, 0.17, 0.10) * fallen(vW, vec3(0.0, 1.0, 0.0), 1.0) * exp(-deep * 3.0);
        vec3 o = mix(bed, m * mix(1.15, 0.86, uRain), clamp(fr * 1.2 + 0.05, 0.0, 1.0)) + foam * 0.07 * fallen(vW, vec3(0.0, 1.0, 0.0), 1.0) * uRain;
        gl_FragColor = vec4(expose(through(o, vW)), 1.0);
      }`,
  });
}

/** Short moss and grass that travels with you: each tuft owns a spot in a square that repeats. */
export function tufts(count: number, size: number, tall: number, near: number): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], idx: number[] = [], roll = rng(8);
  for (let b = 0; b < 5; b++) {
    const a = roll() * 3.14 + b * 1.9, ox = (roll() - 0.5) * 0.24, oz = (roll() - 0.5) * 0.24, h = 0.5 + roll() * 0.5, k = pos.length / 3, lean = (roll() - 0.5) * 0.12;
    for (const [s, y] of [[-1, 0], [1, 0], [-0.7, 0.55], [0.7, 0.55], [0, 1]]) pos.push(ox + Math.cos(a) * s * 0.011 + lean * y * y, y * h, oz + Math.sin(a) * s * 0.011 + lean * y);
    idx.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = count;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...U, uSize: { value: size }, uTall: { value: tall }, uNear: { value: near } }, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `uniform float uSize, uTall, uNear; uniform sampler2D tMoss; varying vec3 vC, vW; ${AIR} ${LAND}
      void main() {
        float i = float(gl_InstanceID); vec2 at = vec2(hash(vec2(i, floor(i / 256.0))) + hash(vec2(i + 9.0, floor(i / 256.0) + 77.0)) / 256.0, hash(vec2(floor(i / 256.0) + 31.0, i)) + hash(vec2(i + 50.0, floor(i / 256.0) + 130.0)) / 256.0) * uSize, eye = cameraPosition.xz;
        at = eye + mod(at - eye + uSize * 0.5, uSize) - uSize * 0.5; float d = distance(at, eye), seed = hash(vec2(i * 3.0, floor(i / 85.0) + 5.0)), h = land(at);
        vec2 g = vec2(land(at + vec2(0.5, 0.0)) - h, land(at + vec2(0.0, 0.5)) - h) * 2.0; float bump = fbm(at * 0.9 + 5.0), mud = smoothstep(0.55, 0.68, fbm(at * 0.23 + 31.0)), dry = h - brook(at.y);
        float grow = smoothstep(uSize * 0.5, uSize * 0.33, d) * smoothstep(uNear * 0.8, uNear * 1.2 + 0.01, d) * smoothstep(0.30, 0.60, bump) * (0.45 + 0.9 * seed) * (1.0 - 0.85 * mud) * smoothstep(0.10, 0.6, dry + 0.3 * (bump - 0.5)) * smoothstep(1.3, 0.7, length(g)) * step(abs(at.x), 23.0);
        vec3 p = position; float up = p.y, wide1 = 1.0 + d * 0.10; p.xz *= wide1 * (0.7 + 0.8 * seed); float turn = seed * 40.0; p.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xz; p.y *= uTall * grow * (1.0 + 0.3 * sin(at.x * 7.0));
        float knock = pow(max(sin(uFall * 0.55 + seed * 40.0), 0.0), 10.0) * uRain; p.xz += up * up * uTall * grow * (vec2(0.5, 0.3) * (seed - 0.5) * 2.0 + 0.35 * knock); p.y -= knock * 0.25 * p.y;
        vec3 w = vec3(at.x, h - 0.01, at.y) + p; w.y += dot(p.xz, g) * 0.9; if (grow < 0.05) w = vec3(0.0, -99.0, 0.0);
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y) + vec3(p.x, 0.0, p.z) * 1.2); float big = fbm(at * 0.11 + 3.0);
        vC = mossy(0.12 + 0.62 * up * (0.7 + 0.6 * seed), smoothstep(0.30, 0.75, big)) * fallen(vec3(at.x, h, at.y), n, 0.25 + 0.75 * up) * 1.5; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec3 vC, vW; ${AIR} void main() { gl_FragColor = vec4(expose(through(vC, vW)), 1.0); }`,
  }));
  m.frustumCulled = false;
  return m;
}

const quads = (count: number) => { const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.setIndex(q.index); g.setAttribute('position', q.getAttribute('position')); g.instanceCount = count; return g; };

/** The rain: long streaks around you, which shrink to drops when they hang still. */
export function rainMesh(count: number): THREE.Mesh {
  const m = new THREE.Mesh(quads(count), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vP; varying float vA; ${AIR} ${LAND}
      void main() {
        float i = float(gl_InstanceID), j = floor(i / 256.0); vec4 r = vec4(hash(vec2(i, j)), hash(vec2(i, j + 60.0)), hash(vec2(i, j + 120.0)), hash(vec2(i, j + 180.0))); vec3 box = vec3(30.0, 19.0, 30.0);
        vec3 p = r.xyz * box; p.y -= uFall * (0.85 + 0.3 * r.w); p.x += uFall * 0.02; p = cameraPosition + mod(p - cameraPosition, box) - box * vec3(0.5, 0.42, 0.5);
        float s = abs(uSpeed), tail = mix(0.035, (0.14 + 0.75 * r.w * r.w + 1.3 * step(0.97, r.w)), smoothstep(0.0, 1.0, s)), thick = mix(0.021, 0.0055, smoothstep(0.0, 0.5, s));
        vec3 e = p - cameraPosition; float d = length(e.xz); vec3 side = normalize(vec3(e.z, 0.0, -e.x)); vec3 w = p + side * position.x * max(thick, d * 0.0015) + vec3(-0.02 - 0.05 * (r.x - 0.5), 1.0, 0.0) * position.y * tail;
        vec2 u = (p.xz - vec2(${f(SLAB.x)}, ${f(SLAB.z)})) / vec2(${f(SLAB.rx)}, ${f(SLAB.rz)}); bool dry = dot(u, u) < 1.0 && p.y < ${f(SLAB.y + 1)};
        vA = smoothstep(0.7, 2.2, d) * smoothstep(15.0, 9.0, d) * (0.35 + 0.65 * r.w) * mix(2.6, 1.0, smoothstep(0.0, 0.6, s)); if (dry || p.y < land(p.xz)) vA = 0.0; vP = position.xy * 2.0; vW0 = p; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`.replace('varying float vA;', 'varying float vA; varying vec3 vW0;'),
    fragmentShader: /* glsl */ `varying vec2 vP; varying float vA; varying vec3 vW0; ${AIR}
      void main() { float a = vA * (1.0 - vP.x * vP.x) * (1.0 - vP.y * vP.y); if (a < 0.01) discard; vec3 e = normalize(vW0 - cameraPosition); vec3 c = glow(cameraPosition + vec3(e.x, abs(e.y) + 0.35, e.z) * 70.0) * 0.9 + vec3(0.055, 0.066, 0.055); gl_FragColor = vec4(expose(c), a * mix(0.55, 0.7, uEnd)); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 8;
  return m;
}
/** Where drops hit the ground near you: small crowns that flash up. */
export function splashes(count: number): THREE.Mesh {
  const m = new THREE.Mesh(quads(count), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `varying vec2 vP; varying float vA; varying vec3 vL; ${AIR} ${LAND}
      void main() {
        float i = float(gl_InstanceID), j = floor(i / 256.0), c = uFall * 0.16 + hash(vec2(i, j)) * 9.0, t = fract(c), turn = floor(c); vec2 at = vec2(hash(vec2(i + turn * 7.0, j + 40.0)), hash(vec2(i + 99.0, j + turn * 3.0))) * 2.0 - 1.0; at = cameraPosition.xz + at * abs(at) * 13.0;
        vec2 u = (at - vec2(${f(SLAB.x)}, ${f(SLAB.z)})) / vec2(${f(SLAB.rx)}, ${f(SLAB.rz)}); float y = max(land(at), brook(at.y)), s = 0.045 + 0.05 * hash(vec2(j, i)); vec4 v = viewMatrix * vec4(at.x, y + s * 0.4, at.y, 1.0); v.xy += position.xy * s * (0.4 + t * 1.3) * vec2(1.5, 1.0);
        vP = position.xy * 2.0; vA = dot(u, u) < 1.0 ? 0.0 : (1.0 - t) * step(0.3, abs(uSpeed)); vL = fallen(vec3(at.x, y, at.y), vec3(0.0, 1.0, 0.0), 1.0); gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: 'varying vec2 vP; varying float vA; varying vec3 vL; ' + AIR + ' void main() { float r = length(vP * vec2(1.0, 1.0) + vec2(0.0, 0.5)), a = vA * smoothstep(0.35, 0.8, r) * smoothstep(1.0, 0.85, r) * step(-0.5, vP.y) * (0.5 + 0.5 * noise(vec2(atan(vP.x, vP.y + 0.5) * 6.0, vA))); if (a < 0.02) discard; gl_FragColor = vec4(expose(vL * 0.35 + 0.03), a * 0.5); }',
  }));
  m.frustumCulled = false; m.renderOrder = 7;
  return m;
}

/** Nothing but mist behind everything. */
export function mist(): THREE.Mesh {
  const m = new THREE.Mesh(skyTriangle(), new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, vertexShader: SKY_VERTEX, fragmentShader: `varying vec3 vD; ${AIR} void main() { gl_FragColor = vec4(expose(glow(cameraPosition + normalize(vD) * 125.0)), 1.0); }` }));
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}
