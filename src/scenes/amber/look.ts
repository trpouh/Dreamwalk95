import * as THREE from 'three';
import { NOISE, SUNLIT, SunMap } from '../shared/sunmap';
import { CELL, CLOUD, GROUND, HALF, N, TOWER } from './layout';

/** Cel shading over painted colour: two tones of light, bands of gold in the grass, and a sky made of brush strokes. */

export const M = { tower: 0, frame: 1, stone: 2, leaf: 3, bark: 4, horse: 5, mane: 6, cloth: 7, skin: 8, leather: 9, trouser: 10, hoof: 11, glow: 12, wing: 13 } as const;

export const SUN = new THREE.Vector3(0.78, 0.5, -0.22).normalize();
export const sunMap = new SunMap();

const heights = new THREE.DataTexture(GROUND.heights, N, N, THREE.RedFormat, THREE.FloatType);
heights.needsUpdate = true;

export const U = {
  ...sunMap.uniforms,
  uTime: { value: 0 },
  uSun: { value: SUN },
  tSky: { value: null as THREE.Texture | null },
  tHeight: { value: heights },
  /** Bottom and top of the cloud layer, and how thick it is (0 once the last tune is played). */
  uCloud: { value: new THREE.Vector3(CLOUD.lo, CLOUD.hi, 1) },
  /** Whoever walks here: position and radius. Grass bends away; also a soft shadow. */
  uFeet: { value: [new THREE.Vector4(0, 0, 0, 1), new THREE.Vector4(0, 0, 0, 1), new THREE.Vector4(0, 0, 0, 1)] },
  /** One per stone: 0 silent, 1 singing. */
  uSung: { value: [0, 0, 0, 0, 0] },
  /** 1 once the tower is open. */
  uOpen: { value: 0 },
  /** The cloak: how far the wind of the ride throws it back. */
  uSweep: { value: 0 },
};

export const SKYUV = /* glsl */ `
  uniform sampler2D tSky;
  vec3 skyAt(vec3 d) { return textureLod(tSky, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5), 0.0).rgb; }
`;

export const COMMON = /* glsl */ `
  uniform float uTime; uniform vec3 uSun, uCloud; uniform vec4 uFeet[3];
  ${NOISE}
  ${SUNLIT}
  ${SKYUV}
  const vec3 HAZE = vec3(0.79, 0.81, 0.85);
  /** Painted meadow: long strokes of gold, ochre and olive that follow the hills. */
  vec3 meadow(vec2 p, float h) {
    float w = fbm(p * 0.012) * 34.0;
    float band = noise(vec2(p.x * 0.010 + 3.0, (p.y + h * 1.6 + w) * 0.055));
    float fine = noise(vec2(p.x * 0.05, (p.y + h + w) * 0.32));
    float t = band * 0.72 + fine * 0.28;
    vec3 c = mix(vec3(0.60, 0.42, 0.12), vec3(0.76, 0.56, 0.17), smoothstep(0.26, 0.40, t));
    c = mix(c, vec3(0.90, 0.72, 0.29), smoothstep(0.50, 0.60, t));
    float green = smoothstep(0.56, 0.66, fbm(p * vec2(0.009, 0.016) + 31.0) + (fine - 0.5) * 0.12);
    return mix(c, mix(vec3(0.38, 0.38, 0.15), vec3(0.58, 0.55, 0.21), smoothstep(0.38, 0.6, t)), green * 0.85 * smoothstep(8.0, 55.0, length(p - vec2(4.0, -8.0))));
  }
  float gust(vec2 p) { return smoothstep(0.52, 0.80, noise(vec2(p.x * 0.022 + uTime * 0.42, p.y * 0.040 + uTime * 0.10)) * 0.75 + noise(p * 0.11 + uTime * vec2(0.9, 0.2)) * 0.25); }
  /** Shadows of drifting clouds and of whoever stands here. */
  float shade(vec3 w, vec3 n) {
    float s = sunlit(w, n) * mix(1.0, max(smoothstep(0.30, 0.42, fbm(w.xz * 0.0045 + vec2(uTime * 0.006, 0.0))), smoothstep(150.0, 60.0, length(w.xz))), 0.7);
    for (int i = 0; i < 3; i++) { vec3 d = w - uFeet[i].xyz; d.xz += uSun.xz * 0.5; s *= 1.0 - 0.8 * (1.0 - smoothstep(0.55, 1.0, length(d.xz) / uFeet[i].w)) * (1.0 - smoothstep(0.4, 1.4, abs(d.y))); }
    return s;
  }
  vec3 cel(vec3 c, float light) { return c * mix(vec3(0.53, 0.55, 0.70), vec3(1.06, 1.03, 0.97), light); }
  /** Air: distance pales things, and the cloud layer swallows whatever is on the other side of it. */
  vec3 air(vec3 c, vec3 w) {
    vec3 e = w - cameraPosition; float d = length(e); vec3 r = e / d;
    vec3 back = mix(HAZE, skyAt(vec3(r.x, max(r.y, 0.02), r.z)), 0.7);
    c = mix(c, back, 1.0 - exp(-pow(d / 1500.0, 1.4)));
    float s = abs(clamp(w.y, uCloud.x, uCloud.y) - clamp(cameraPosition.y, uCloud.x, uCloud.y)) / max(abs(e.y), 1e-3) * d;
    if (s > 0.01 && uCloud.z > 0.001) {
      vec2 q = mix(cameraPosition.xz, w.xz, clamp(((uCloud.x + uCloud.y) * 0.5 - cameraPosition.y) / (abs(e.y) < 1e-3 ? 1e-3 : e.y), 0.0, 1.0));
      float lumps = fbm(q * 0.008 + uTime * 0.004), a = 1.0 - exp(-s * 0.075 * uCloud.z * (0.25 + 1.6 * lumps));
      vec3 deck = mix(vec3(0.70, 0.74, 0.83), vec3(1.0, 0.98, 0.95), smoothstep(0.30, 0.62, fbm(q * 0.011 + 5.0) + (lumps - fbm(q * 0.008 + uSun.xz * 0.35 + uTime * 0.004)) * 1.4));
      c = mix(c, mix(skyAt(r), deck, smoothstep(0.05, -0.1, r.y)), a);
    }
    return c;
  }
`;

/** Everything solid: the tower, stones, trees, horses and people. `aFace.z` is the kind; tools/amber uses the same numbers. */
export const material = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec4 aFace, aCol;
    uniform float uTime, uSweep;
    varying vec4 vCol; varying vec3 vW, vN, vP; varying vec2 vUv; flat varying vec2 vKind;
    void main() {
      mat4 m = modelMatrix; vKind = aFace.zw; vCol = aCol;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix; vKind.y += float(gl_InstanceID) * 0.37;
      #endif
      vec3 p = position; vP = p;
      if (aFace.z > 6.5 && aFace.z < 7.5) {
        // the cloak: heavier at the shoulders, loose at the hem
        float loose = pow(1.0 - uv.y, 1.4);
        p.z += loose * (uSweep * 0.42 + (0.03 + uSweep * 0.07) * sin(uTime * (3.0 + uSweep * 6.0) + p.x * 5.0 + uv.y * 7.0));
        p.y += loose * uSweep * (0.13 + 0.05 * sin(uTime * 8.0 + p.x * 4.0));
        p.x += loose * 0.025 * sin(uTime * 2.3 + p.z * 6.0);
      }
      if (aFace.z > 12.5 && aFace.z < 13.5) p.y += 0.05 * sin(uTime * 9.0 + p.x * 3.0 + p.z * 5.0) * abs(p.x);
      if (aFace.z > 2.5 && aFace.z < 3.5) { vec4 o = m * vec4(0.0, 0.0, 0.0, 1.0); p.xz += 0.05 * sin(uTime * 1.3 + o.x + position.yx * 2.0) * max(0.0, position.y); }
      vec4 w = m * vec4(p, 1.0);
      vW = w.xyz; vN = mat3(m) * normal; vUv = uv;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    varying vec4 vCol; varying vec3 vW, vN, vP; varying vec2 vUv; flat varying vec2 vKind;
    uniform float uSung[5], uOpen;
    ${COMMON}
    void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
      if (!gl_FrontFacing) n = -n;
      int k = int(vKind.x + 0.5); float seed = fract(vKind.y) * 60.0, nl = dot(n, uSun);
      float light = smoothstep(0.02, 0.12, nl) * shade(vW, n), rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
      vec3 c = vec3(1.0, 0.0, 1.0), add = vec3(0.0);
      if (k == 0) {
        // the tower: near black, in flat patches of paint, with lighter stones breaking through towards the sun
        float a = atan(vW.x - ${TOWER.x.toFixed(1)}, vW.z - ${TOWER.z.toFixed(1)}) * 50.0;
        vec2 q = vec2(a, vW.y);
        float pat = floor(noise(q * vec2(0.13, 0.09)) * 4.0 + noise(q * vec2(0.5, 0.3)) * 2.0) / 6.0;
        c = mix(vec3(0.215, 0.195, 0.215), vec3(0.285, 0.262, 0.285), pat);
        float row = vW.y / 2.6 + noise(q * 0.12) * 0.8; vec2 b = vec2(a / (3.2 + 3.0 * hash(vec2(floor(row), 1.0))) + hash(vec2(floor(row), 2.0)) + noise(q * 0.3) * 0.25, row), id = floor(b), f = abs(fract(b) - 0.5);
        float worn = smoothstep(0.60, 0.74, fbm(q * vec2(0.045, 0.028) + 4.0) + 0.15 * smoothstep(-0.1, 0.8, nl));
        float stones = step(0.42, hash(id + 5.0)) * (1.0 - smoothstep(0.32, 0.47, max(f.x, f.y) + (noise(q * 1.7) - 0.5) * 0.12));
        c = mix(c, mix(vec3(0.28, 0.265, 0.30), vec3(0.45, 0.44, 0.50), hash(id) * hash(id + 3.0)), worn * stones * 0.8);
        c *= 1.0 - 0.18 * worn * (1.0 - stones);
        // moss and dust creep up from the field
        float foot = vW.y - 17.0 + (vW.x - ${TOWER.x.toFixed(1)}) * 0.1;
        c = mix(c, vec3(0.40, 0.37, 0.24), 0.75 * smoothstep(9.0, 0.0, foot + 7.0 * noise(q * 0.4)));
        light *= 0.8; rim *= 1.6;
      } else if (k == 1) c = vec3(0.86, 0.85, 0.82) * (0.92 + 0.1 * noise(vW.xy * 3.0));
      else if (k == 2) {
        c = mix(vec3(0.50, 0.49, 0.51), vec3(0.60, 0.59, 0.58), smoothstep(0.42, 0.58, noise(vW.xy * 1.7 + vW.z) * 0.45 + noise(vW.zy * 6.0) * 0.3 + noise((vW.xy + vW.z) * 17.0) * 0.25));
        c = mix(c, vec3(0.52, 0.52, 0.27), smoothstep(0.45, 0.8, n.y + noise(vW.xz * 2.0) * 0.4 - 0.2));
      } else if (k == 3) {
        c = mix(vec3(0.33, 0.35, 0.13), vec3(0.60, 0.55, 0.20), smoothstep(0.35, 0.65, noise(vP.xy * 5.0 + seed) * 0.5 + 0.35 * n.y + 0.2));
        c = mix(c, vec3(0.82, 0.60, 0.18), step(0.55, hash(vec2(floor(seed), 3.0))) * 0.75);
        light = smoothstep(-0.05, 0.1, nl + (noise(vW.xz * 3.0 + vW.y * 2.0) - 0.5) * 0.7) * shade(vW, n);
      } else if (k == 4) c = vec3(0.34, 0.25, 0.19);
      else if (k == 5) { c = vKind.y < 0.5 ? vec3(0.33, 0.205, 0.155) : vec3(0.27, 0.215, 0.21); c *= 0.94 + 0.12 * step(0.5, noise(vP.yz * 6.0)); add = vec3(0.20, 0.14, 0.11) * smoothstep(0.80, 0.86, dot(reflect(-v, n), uSun)) * light; }
      else if (k == 6) c = vec3(0.105, 0.085, 0.09);
      else if (k == 7 || k == 13) { c = vec3(0.93, 0.91, 0.87); float fold = sin(vUv.x * 44.0 + noise(vec2(vUv.x * 6.0, vUv.y * 2.0)) * 5.0); light *= k == 7 ? smoothstep(-0.95, -0.55, fold + nl) : 1.0; c = mix(c, vec3(0.72, 0.52, 0.17), k == 7 ? step(vUv.y, 0.20) * step(0.14, vUv.y) : step(0.90, abs(vUv.x * 2.0 - 1.0))); }
      else if (k == 8) c = vec3(0.76, 0.54, 0.41);
      else if (k == 9) c = mix(vec3(0.42, 0.26, 0.15), vec3(0.55, 0.38, 0.20), step(0.5, fract(vUv.y * 6.0)));
      else if (k == 10) c = vec3(0.21, 0.24, 0.29);
      else if (k == 11) c = vec3(0.16, 0.14, 0.14);
      // tint and soft shadow come from Blender; the shadow as one more flat tone
      c *= vCol.rgb * mix(0.66, 1.0, smoothstep(0.10, 0.40, vCol.a));
      vec3 o = cel(c, light) + add + rim * light * c * 0.55;
      if (k == 12) {
        // lines that wake up: carvings (seed 0..4) and windows (5..9), the door (10)
        int id = int(vKind.y + 0.5); float on = id < 5 ? uSung[id] : id < 10 ? uSung[id - 5] : uOpen;
        vec3 off = id < 5 ? vec3(0.27, 0.28, 0.31) : vec3(0.10, 0.09, 0.11);
        vec3 lit = vec3(1.25, 0.92, 0.42);
        // behind the door: steps that climb into the light
        if (id == 10) { float up = clamp(vUv.y / 7.0, 0.0, 1.0); lit = mix(vec3(0.66, 0.36, 0.14), vec3(1.08, 0.80, 0.40), up) * (0.84 + 0.16 * smoothstep(0.35, 0.45, fract(vW.y * 1.7))); }
        o = mix(off, lit * (0.93 + 0.07 * sin(uTime * 2.0 + vW.y)), on);
      }
      gl_FragColor = vec4(air(o, vW), 1.0);
    }`,
});

export const mesh = (g: THREE.BufferGeometry, m: THREE.Material = material) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };

/** The sky is painted once into a panorama and then only looked up. */
export function paintSky(renderer: THREE.WebGLRenderer): THREE.Mesh {
  const target = new THREE.WebGLRenderTarget(4096, 2048, { depthBuffer: false, generateMipmaps: false });
  target.texture.wrapS = THREE.RepeatWrapping;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uSun: U.uSun }, depthTest: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform vec3 uSun;
      vec3 h3(ivec3 p) { uvec3 q = uvec3(p) * uvec3(1597334673u, 3812015801u, 2798796415u); q = (q.x ^ q.y ^ q.z) * uvec3(1597334673u, 3812015801u, 2798796415u); return vec3(q >> 8) / 16777216.0; }
      float n3(vec3 p) { ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        #define H(a, b, c) h3(i + ivec3(a, b, c)).x
        return mix(mix(mix(H(0,0,0), H(1,0,0), f.x), mix(H(0,1,0), H(1,1,0), f.x), f.y), mix(mix(H(0,0,1), H(1,0,1), f.x), mix(H(0,1,1), H(1,1,1), f.x), f.y), f.z); }
      /** Round heads: 1 in the middle of a puff. */
      float puff(vec3 p) { ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float d = 9.0;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(x, y, z), r = g + h3(i + ivec3(x, y, z)) - f; d = min(d, dot(r, r)); }
        return 1.0 - min(1.0, d); }
      /** How thick the cloud stands here: broad banks with heads on heads on heads. */
      float cloud(vec3 p) {
        float big = n3(p * 0.9 + 3.0) * 0.62 + n3(p * 2.1 + 1.0) * 0.38;
        vec3 q = p + (n3(p * 9.0) - 0.5) * 0.05;
        float a = puff(q * 2.3), b = puff(q * 5.1 + 9.0), c = puff(q * 11.0 + 4.0), e = puff(q * 23.0);
        return big * 1.25 + a * 0.30 + b * 0.17 * (0.5 + a) + c * 0.085 * (0.5 + b) + e * 0.036 - 0.80;
      }
      void main() {
        float az = (vUv.x - 0.5) * 6.2831853, el = (vUv.y - 0.5) * 3.14159265;
        vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
        // the edge of the brush
        d = normalize(d + (vec3(n3(d * 46.0), n3(d * 46.0 + 40.0), n3(d * 46.0 + 80.0)) - 0.5) * 0.012);
        float y = max(d.y, 0.0);
        vec3 c = mix(vec3(0.74, 0.82, 0.89), vec3(0.36, 0.58, 0.80), smoothstep(0.02, 0.55, y));
        // flatter towards the horizon, where banks stand behind banks
        vec3 st = vec3(1.0, 1.45 + 0.9 * smoothstep(0.35, 0.0, y), 1.0) * 1.9, p = d * st;
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), d) + 1e-5), up = cross(d, side);
        float h = cloud(p), e = 0.016, hx = cloud((d + side * e) * st), hy = cloud((d + up * e) * st), w = 0.07, bx = cloud((d + side * w) * st), by = cloud((d + up * w) * st);
        float cover = h - 0.13 + 0.20 * smoothstep(0.55, 0.04, y) - 0.05 * smoothstep(0.4, 0.9, y);
        vec2 slope = vec2(h - hx, h - hy) / e * 0.13 + vec2(h - bx, h - by) / w * 0.16;
        vec3 n = normalize(-d * 0.55 + side * slope.x + up * slope.y);
        float lit = dot(n, normalize(uSun + vec3(0.0, 0.75, 0.0)));
        float t = clamp(0.46 + lit * 0.50 - smoothstep(0.10, 0.62, cover) * 0.20 + (n3(d * 7.0) - 0.5) * 0.18, 0.0, 1.0);
        float s5 = t * 6.0, tone = mix(t, (floor(s5) + smoothstep(0.25, 0.75, fract(s5))) / 6.0, 0.6);
        vec3 k = mix(vec3(0.58, 0.62, 0.71), vec3(0.78, 0.78, 0.82), smoothstep(0.05, 0.42, tone));
        k = mix(k, vec3(0.995, 0.98, 0.95), smoothstep(0.40, 0.74, tone));
        c = mix(c, k, smoothstep(0.0, 0.05, cover));
        c = mix(vec3(0.79, 0.81, 0.85), c, smoothstep(-0.01, 0.16, d.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  const scene = new THREE.Scene(), before = renderer.getRenderTarget();
  quad.frustumCulled = false;
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(before);
  quad.geometry.dispose();
  quad.material.dispose();
  U.tSky.value = target.texture;

  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }',
    fragmentShader: `varying vec3 vD; ${SKYUV} void main() { gl_FragColor = vec4(skyAt(normalize(vD)), 1.0); }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}

export const HEIGHT_GLSL = /* glsl */ `
  uniform sampler2D tHeight;
  float land(vec2 p) {
    vec2 q = clamp((p + ${HALF.toFixed(1)}) / ${CELL.toFixed(1)}, 0.0, ${(N - 1.001).toFixed(3)}), f = fract(q); ivec2 i = ivec2(floor(q));
    float a = texelFetch(tHeight, i, 0).r, b = texelFetch(tHeight, i + ivec2(1, 0), 0).r, c = texelFetch(tHeight, i + ivec2(0, 1), 0).r, d = texelFetch(tHeight, i + ivec2(1, 1), 0).r;
    return f.x + f.y <= 1.0 ? a + (b - a) * f.x + (c - a) * f.y : d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y);
  }
`;
