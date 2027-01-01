import * as THREE from 'three';
import { INTERNAL_HEIGHT } from './init';

/**
 * Retro post-processing:
 *  - the scene is rendered into a tiny render target (~480×270, width follows
 *    the window aspect) and blown up to the canvas with nearest filtering;
 *  - optional "PS1 mode": vertices snap to a coarse screen grid (injected
 *    into every material's vertex shader) and the upscale pass quantises
 *    colours to 15-bit with a 4×4 ordered dither;
 *  - per-scene effects in the upscale pass: film grain, chromatic fringe
 *    (full misregistration or a 1px edge-only fringe), vignette, soft bloom
 *    and a light 90s-TV layer (animated noise + scanlines);
 *  - three picture sizes ("Pixel size" setting): the tiny pixelated target,
 *    an antialiased 720-line one that looks like an emulated console, and
 *    full resolution;
 *  - a combined CRT/VHS pass whose strength is the "TV effect" setting.
 *  - the whole retro treatment can be switched off in Settings, which renders
 *    at native resolution with no effects.
 */

/** Post effect strengths a scene asks for (all 0..1, 0 = off). */
export interface PostFX {
  grain: number;
  /** Misregistration-style colour fringe that grows toward the edges. */
  fringe: number;
  vignette: number;
  /** Light 90s-TV layer: animated noise + scanlines. */
  tv: number;
  /** Soft blur + glow of bright areas (0 = off). */
  bloom?: number;
  /** Barely-there chromatic fringe at the screen edges only, in pixels. */
  edgeFringe?: number;
  /** Fine, soft film grain, strongest in the shadows (0 = off). */
  film?: number;
  /** Short strokes of oil paint along the shapes (0 = off). */
  oil?: number;
  /** Soft shade where surfaces meet, found from the depth of the picture (0 = off). */
  contact?: number;
  /** An old print: hard blacks and whites, uneven development, scratches and dust (0 = off). */
  photo?: number;
}

/** "TV effect" setting levels (off / low / medium / high) -> shader intensity. */
export const TV_LEVELS = [0, 0.45, 0.8, 1.2];
export const DEFAULT_POST: PostFX = { grain: 0, fringe: 0, vignette: 0.45, tv: 0 };

/** Shared uniforms injected into every scene material. */
const snapUniforms = {
  uSnap: { value: 0 },
  uSnapRes: { value: new THREE.Vector2(240, 135) },
};

/**
 * Patches a material so its projected vertices can be snapped to a grid.
 * Materials whose shader has no `project_vertex` chunk (sprites, custom
 * shaders) are left untouched. Chains any existing onBeforeCompile.
 */
export function enableVertexSnap(material: THREE.Material): void {
  if ((material as { __snap?: boolean }).__snap) return;
  (material as { __snap?: boolean }).__snap = true;
  const prev = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    if (!shader.vertexShader.includes('#include <project_vertex>')) return;
    shader.uniforms.uSnap = snapUniforms.uSnap;
    shader.uniforms.uSnapRes = snapUniforms.uSnapRes;
    shader.vertexShader = 'uniform float uSnap;\nuniform vec2 uSnapRes;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      /* glsl */ `#include <project_vertex>
      if (uSnap > 0.5) {
        vec4 sp = gl_Position;
        vec2 grid = uSnapRes * 0.5;
        sp.xy = floor(sp.xy / sp.w * grid + 0.5) / grid * sp.w;
        gl_Position = sp;
      }`,
    );
  };
}

/** Applies vertex snapping to every mesh material in a scene graph. */
export function snapScene(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) {
      if (!(mat instanceof THREE.ShaderMaterial)) enableVertexSnap(mat);
    }
  });
}

const blitVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const blitFrag = /* glsl */ `
  uniform sampler2D tScene;
  uniform highp sampler2D tDepth;
  uniform vec4 uLens;
  uniform float uContact;
  uniform vec2 uRes;
  uniform vec2 uScreen;
  uniform float uDither;
  uniform float uGrain, uFringe, uVignette, uTV, uTime, uBloom, uEdgeFringe, uCRT, uFilm, uOil, uPhoto;
  varying vec2 vUv;

  float bayer4(vec2 p) {
    int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
    int i = x + y * 4;
    // 4x4 Bayer matrix, row-major
    int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    return float(m[i]) / 16.0;
  }
  float hash(vec2 p) {
    p = fract(p * vec2(443.897, 441.423));
    p += dot(p, p.yx + 19.19);
    return fract((p.x + p.y) * p.x);
  }

  float grainAt(ivec2 p, uint t) { uvec2 q = uvec2(p) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y ^ (t * 2654435769u)) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; n *= 3266489917u; n ^= n >> 16; return float(n >> 8) / 16777216.0; }
  /** Grains about a pixel and a half wide, close to a bell curve. */
  float film() {
    vec2 p = gl_FragCoord.xy / max(1.0, uScreen.y / 900.0); ivec2 i = ivec2(floor(p)); vec2 f = fract(p); uint t = uint(floor(uTime * 12.0)); float s = 0.0;
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { ivec2 q = i + ivec2(x, y); s += (grainAt(q, uOil > 0.0 ? t + 9000u : 1u) + grainAt(q, t + 2u) - 1.0) * (x == 0 ? 1.0 - f.x * 0.5 : 0.5 + f.x * 0.5) * (y == 0 ? 1.0 - f.y * 0.5 : 0.5 + f.y * 0.5); }
    return s * 0.5;
  }

  float grey(vec3 c) { return dot(c, vec3(0.30, 0.55, 0.15)); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); ivec2 q = ivec2(i) + 4096; return mix(mix(grainAt(q, 7u), grainAt(q + ivec2(1, 0), 7u), f.x), mix(grainAt(q + ivec2(0, 1), 7u), grainAt(q + ivec2(1, 1), 7u), f.x), f.y); }
  /** A little oil paint: short strokes along the shapes, with edges that catch the light. Everything comes from the picture itself: a pattern fixed to the screen would show as soon as the view moves. Sized for a picture 900 lines high. */
  vec3 oiled(vec2 uv) {
    vec2 px = uScreen.y / 900.0 / uScreen; float g[8];
    for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; g[i] = sqrt(grey(texture2D(tScene, uv + vec2(cos(a), sin(a)) * 3.0 * px).rgb)); }
    vec2 d = vec2(g[0] - g[4] + 0.7 * (g[1] - g[5] + g[7] - g[3]), g[2] - g[6] + 0.7 * (g[1] - g[5] + g[3] - g[7]));
    // along the edges; sideways where there are none
    vec2 two = vec2(d.y * d.y - d.x * d.x, -2.0 * d.x * d.y) + vec2(0.004, 0.0); float a = 0.5 * atan(two.y, two.x);
    vec2 al = vec2(cos(a), sin(a)), ac = vec2(-al.y, al.x); vec3 best = vec3(0.0); float sum = 0.0;
    for (int k = 0; k < 4; k++) {
      vec2 s = vec2(k % 2 == 0 ? -1.0 : 1.0, k < 2 ? -1.0 : 1.0); vec3 m = vec3(0.0), v = vec3(0.0);
      for (int y = 0; y < 3; y++) for (int x = 0; x < 4; x++) { vec3 c = texture2D(tScene, uv + (al * s.x * float(x) * 1.9 + ac * s.y * float(y) * 1.0) * px).rgb; m += c; v += c * c; }
      m /= 12.0; v = v / 12.0 - m * m; float q = 1.0 / (1e-5 + pow(v.r + v.g + v.b, 2.0)); best += m * q; sum += q;
    }
    // thick paint: a stroke is a little lighter on the side towards the lamp
    best /= sum; vec3 c = best * (1.0 + clamp(dot(d, vec2(0.5, -0.8)) * 0.16, -0.07, 0.09));
    return mix(texture2D(tScene, uv).rgb, c, uOil);
  }

  /** Where a point of the picture lies, in metres from the eye. uLens: half the width and height at one metre, near, far. */
  vec3 place(vec2 uv) { uv = (floor(uv * uRes) + 0.5) / uRes; float d = texture2D(tDepth, uv).r, z = uLens.z * uLens.w / (uLens.w - d * (uLens.w - uLens.z)); return vec3((uv * 2.0 - 1.0) * uLens.xy * z, -z); }
  float contact(vec2 uv) {
    vec3 p = place(uv); float z = -p.z; if (z > 60.0) return 1.0;
    vec2 t = 1.0 / uRes; vec3 r = place(uv + vec2(t.x, 0.0)) - p, l = p - place(uv - vec2(t.x, 0.0)), u = place(uv + vec2(0.0, t.y)) - p, b = p - place(uv - vec2(0.0, t.y)), n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
    float turn = grainAt(ivec2(gl_FragCoord.xy), uint(uTime * 60.0)) * 6.2832, s = 0.0, reach = min(1.5, 0.35 + z * 0.06);
    for (int i = 0; i < 14; i++) { float k = (float(i) + 0.5) / 14.0, a = turn + float(i) * 2.39996; vec3 v = place(uv + vec2(cos(a), sin(a)) * k * reach / (z * 2.0 * uLens.xy)) - p; float q = dot(v, v); s += max(dot(v, n) - 0.012 * z * 0.25 - 0.01, 0.0) / (q + 0.03) * smoothstep(reach * reach * 2.0, 0.0, q); }
    return mix(pow(max(0.0, 1.0 - s * 0.11 * reach), 1.4), 1.0, smoothstep(22.0, 60.0, z));
  }

  /** Two golden-angle rings of taps: slight softness + a glow around bright areas. */
  vec3 bloom(vec3 c, vec2 uv, float amount) {
    vec3 near = vec3(0.0), far = vec3(0.0);
    vec2 asp = vec2(uRes.y / uRes.x, 1.0);
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 2.39996;
      float r = sqrt((float(i) + 0.5) / 12.0);
      vec2 d = vec2(cos(a), sin(a)) * r * asp;
      near += texture2D(tScene, uv + d * 0.0035).rgb;
      far += texture2D(tScene, uv + d * 0.014).rgb;
    }
    near /= 12.0; far /= 12.0;
    c = uOil > 0.0 ? c : mix(c, near, 0.35 * amount);
    return c + (max(near - 0.72, 0.0) * 0.8 + max(far - 0.62, 0.0) * 0.9) * amount;
  }

  /* ---------------- classic path (graveyard: pixel look, PS1 dither) ---------------- */
  vec3 classic() {
    vec2 q = vUv - 0.5;
    vec2 uv = vUv;
    // 90s TV: the odd scanline wobbles sideways by a texel
    if (uTV > 0.0) {
      float line = floor(vUv.y * uRes.y);
      float wob = step(0.985, hash(vec2(line, floor(uTime * 24.0))));
      uv.x += wob * uTV / uRes.x * 1.5;
    }
    vec3 c;
    if (uFringe > 0.0) {
      // chromatic fringe grows toward the edges, like misregistered print
      vec2 off = q * dot(q, q) * 4.0 * uFringe / uRes * 6.0 + vec2(uFringe / uRes.x, 0.0);
      c.r = texture2D(tScene, uv + off).r;
      c.g = texture2D(tScene, uv).g;
      c.b = texture2D(tScene, uv - off).b;
    } else if (uEdgeFringe > 0.0) {
      // ~1px fringe that only appears toward the edges of the frame
      float e = smoothstep(0.3, 0.7, length(q));
      vec2 off = normalize(q + 1e-5) * e * uEdgeFringe / uRes;
      c.r = texture2D(tScene, uv + off).r;
      c.g = texture2D(tScene, uv).g;
      c.b = texture2D(tScene, uv - off).b;
    } else {
      c = uOil > 0.0 ? oiled(uv) : texture2D(tScene, uv).rgb;
    }
    if (uContact > 0.0) c *= mix(1.0, contact(uv), uContact * texture2D(tScene, uv).a * (1.0 - smoothstep(0.70, 0.92, grey(c))));
    if (uBloom > 0.0) c = bloom(c, uv, uBloom);
    if (uDither > 0.5) {
      vec2 px = floor(vUv * uRes);
      c += (bayer4(px) - 0.5) / 31.0;
      c = floor(c * 31.0 + 0.5) / 31.0;   // 5 bits per channel
    }
    if (uGrain > 0.0) {
      // static paper grain (fixed per internal pixel) + a little that moves
      vec2 px = floor(vUv * uRes);
      float paper = hash(px) - 0.5;
      float live = hash(px + floor(uTime * 12.0) * 13.7) - 0.5;
      c += (paper * 0.7 + live * 0.5) * 0.09 * uGrain;
    }
    if (uPhoto > 0.0) {
      vec2 p = vUv * vec2(uScreen.x / uScreen.y, 1.0); float frame = floor(uTime * 7.0);
      // pushed: the middle greys part into black and white
      vec3 s = clamp((c - 0.06) * 1.16, 0.0, 1.0); c = mix(c, mix(s, s * s * (3.0 - 2.0 * s), 0.5) * 0.90 + 0.065, uPhoto);
      // developed by hand: bands and clouds of slightly more or less
      c *= 1.0 + uPhoto * (0.07 * (soft(p * vec2(9.0, 1.5)) - 0.5) + 0.06 * (soft(p * 3.0 + 7.0) - 0.5));
      float grit = grainAt(ivec2(gl_FragCoord.xy * 900.0 / uScreen.y / 1.6), uint(uTime * 12.0) + 77u) - 0.5; c += grit * 0.10 * uPhoto * (1.0 - 0.5 * c.g);
      for (int i = 0; i < 4; i++) {
        // two scratches that stay a while, two that flicker by
        float t = i < 2 ? floor(uTime / 11.0) + 3.0 : frame, h = hash(vec2(float(i) * 7.3, t)), x = h * uScreen.x / uScreen.y, y0 = hash(vec2(t, float(i) + 2.0)), l = 0.03 + 0.2 * hash(vec2(float(i) + 4.0, t));
        float line = smoothstep(0.0011, 0.0003, abs(p.x - x - 0.004 * soft(vec2(p.y * 9.0, h * 50.0)) - (p.y - y0) * 0.06 * (h - 0.5))) * step(y0, p.y) * step(p.y, y0 + l);
        c += line * (i < 2 ? 0.28 : 0.22 * step(0.7, hash(vec2(frame, float(i))))) * uPhoto * (0.4 + 0.6 * soft(p * 60.0));
        vec2 q = p - vec2(hash(vec2(frame, float(i) + 11.0)) * uScreen.x / uScreen.y, hash(vec2(float(i) + 17.0, frame)));
        c += smoothstep(0.0022, 0.0008, length(q * vec2(1.0, 0.6 + h))) * 0.35 * uPhoto * step(0.75, hash(vec2(float(i), frame + 3.0)));
      }
    }
    if (uFilm > 0.0) c += film() * uFilm * 0.085 * (1.0 - 0.45 * smoothstep(0.15, 0.7, c.g));
    if (uTV > 0.0) {
      // light analog-TV layer: fine screen-res noise, faint scanlines and a
      // slow rolling brightness band
      vec2 sp = gl_FragCoord.xy;
      float n = hash(sp * 0.37 + fract(uTime * 7.31) * 91.0) - 0.5;
      float chroma = hash(sp.yx * 0.53 + fract(uTime * 5.7) * 37.0) - 0.5;
      c += vec3(n + chroma * 0.4, n, n - chroma * 0.4) * 0.07 * uTV;
      float scan = 0.5 + 0.5 * sin(vUv.y * uRes.y * 3.14159 * 2.0);
      c *= 1.0 - scan * 0.08 * uTV;
      float roll = smoothstep(0.0, 0.08, abs(fract(vUv.y * 0.6 + uTime * 0.05) - 0.5));
      c *= 1.0 - (1.0 - roll) * 0.05 * uTV;
    }
    // vignette, like a CRT in a dark room or the edge of a magazine scan
    c *= 1.0 - dot(q, q) * uVignette * 2.0 * (1.0 + dot(q, q));
    return c;
  }

  /* ---------------- CRT / VHS path (one combined pass) ---------------- */

  vec3 rgb2yiq(vec3 c) {
    return vec3(dot(c, vec3(0.299, 0.587, 0.114)), dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312)));
  }
  vec3 yiq2rgb(vec3 y) {
    return vec3(y.x + 0.956 * y.y + 0.621 * y.z, y.x - 0.272 * y.y - 0.647 * y.z, y.x - 1.106 * y.y + 1.703 * y.z);
  }

  vec3 crt() {
    float I = uCRT;            // 0.45 low / 0.8 medium / 1.2 high
    float t = uTime;
    vec2 px = 1.0 / uScreen;

    // screen shape: slight barrel bulge; outside the tube is black
    vec2 q = vUv - 0.5;
    q *= 1.0 + dot(q, q) * 0.16 * I;
    vec2 uv = q + 0.5;
    float rad = 0.035 + 0.03 * I;                                   // rounded corners
    vec2 cd = max(abs(q) - (0.5 - rad), 0.0);
    float mask = 1.0 - smoothstep(rad - 0.006, rad, length(cd));

    // VHS: a faint jitter band rolling slowly up the screen
    float line = floor(uv.y * uScreen.y * 0.5);
    float bandY = fract(t * 0.022);
    float band = smoothstep(0.04, 0.0, abs(uv.y - bandY));
    float frame = floor(t * 30.0);
    uv.x += (hash(vec2(line, frame)) - 0.5) * 4.0 * px.x * band * I;
    // occasional single-line wobble
    uv.x += step(0.997, hash(vec2(line * 0.37, floor(t * 12.0)))) * (hash(vec2(line, frame)) - 0.5) * 8.0 * px.x * I;
    // head-switching noise strip along the bottom edge
    float strip = 1.0 - step(0.012 + 0.006 * I, uv.y);
    uv.x += strip * (hash(vec2(line, frame)) - 0.5) * 18.0 * px.x * I;

    // composite-video colour bleed: full-detail luma (slightly softened),
    // chroma (I/Q) smeared to the right by averaging samples to its left
    float Y = rgb2yiq(texture2D(tScene, uv).rgb).x * 0.5
      + 0.25 * rgb2yiq(texture2D(tScene, uv + vec2(px.x, 0.0)).rgb).x
      + 0.25 * rgb2yiq(texture2D(tScene, uv - vec2(px.x, 0.0)).rgb).x;
    vec2 iq = vec2(0.0);
    float ws = 0.0;
    for (int i = 0; i < 7; i++) {
      float w = 1.0 - float(i) / 7.0;
      iq += rgb2yiq(texture2D(tScene, uv - vec2(float(i) * (0.8 + 1.2 * I) * px.x, 0.0)).rgb).yz * w;
      ws += w;
    }
    vec3 c = yiq2rgb(vec3(Y, iq / ws));

    // softness + halation around bright areas (the scene's own bloom, plus the TV's)
    c = bloom(c, uv, max(uBloom, 0.0) + 0.25 * I);

    // the brightest highlights lose a little saturation, like a blooming tube
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(c, vec3(l), smoothstep(0.65, 1.1, l) * 0.35 * I);

    // scanlines, ~15–25% at medium, sized to the screen height (~1 line per 3 px)
    float lines = clamp(uScreen.y / 3.0, 180.0, 400.0);
    float sl = 0.5 + 0.5 * cos(uv.y * lines * 6.28318);
    float slVar = 0.85 + 0.3 * hash(vec2(floor(uv.y * lines), 7.0));
    c *= 1.0 - sl * (0.2 - l * 0.06) * I * slVar;

    // grain: coarse animated luma noise + fainter colour noise in the shadows
    vec2 gp = floor(gl_FragCoord.xy / 1.7);
    float fr = fract(t * 23.17) * 97.0;
    c += (hash(gp + fr) - 0.5) * 0.13 * I;
    vec3 cn = vec3(hash(gp * 1.31 + fr), hash(gp * 1.73 + fr * 1.1), hash(gp * 2.11 + fr * 1.3)) - 0.5;
    c += cn * 0.07 * I * (1.0 - smoothstep(0.0, 0.45, l));
    // extra hash inside the rolling band and the bottom strip
    c += (hash(gp + fr * 1.7) - 0.5) * 0.22 * band * I;
    c = mix(c, vec3(hash(gp + fr * 2.3)) * 0.8, strip * 0.75 * min(I, 1.0));

    // gentle, slow brightness flicker (1–2%)
    c *= 1.0 - 0.016 * I * (0.5 + 0.5 * sin(t * 7.0 + sin(t * 1.3) * 3.0));

    // stronger vignette toward darker, rounded corners
    c *= 1.0 - dot(q, q) * (uVignette * 2.0 + 1.1 * I) * (1.0 + dot(q, q) * 1.5);
    return max(c, 0.0) * mask;
  }

  void main() {
    gl_FragColor = vec4(uCRT > 0.0 ? crt() : classic(), 1.0);
  }
`;

export class RetroRenderer {
  readonly target: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private blit: THREE.ShaderMaterial;
  private _ps1 = false;
  private _retro = true;
  private _tvLevel = 0;
  private _pixels = 0;
  private post: PostFX = { ...DEFAULT_POST };
  private w = 1;
  private h = 1;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.target = new THREE.WebGLRenderTarget(480, INTERNAL_HEIGHT, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
    });
    this.blit = new THREE.ShaderMaterial({
      vertexShader: blitVert,
      fragmentShader: blitFrag,
      uniforms: {
        tScene: { value: this.target.texture },
        uRes: { value: new THREE.Vector2(480, INTERNAL_HEIGHT) },
        uDither: { value: 0 },
        uGrain: { value: 0 },
        uFringe: { value: 0 },
        uVignette: { value: 0.45 },
        uTV: { value: 0 },
        uTime: { value: 0 },
        uBloom: { value: 0 },
        uEdgeFringe: { value: 0 },
        uCRT: { value: 0 },
        uFilm: { value: 0 },
        uOil: { value: 0 },
        uContact: { value: 0 },
        tDepth: { value: null },
        uLens: { value: new THREE.Vector4(1, 1, 0.1, 100) },
        uPhoto: { value: 0 },
        uScreen: { value: new THREE.Vector2(1, 1) },
      },
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blit);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
  }

  get ps1(): boolean { return this._ps1; }
  set ps1(on: boolean) {
    this._ps1 = on;
    this.applyUniforms();
  }

  /** "TV effect" level 0..3 (Settings). */
  set tvLevel(level: number) {
    if (level === this._tvLevel) return;
    this._tvLevel = level;
    this.resizeTarget();
    this.applyUniforms();
  }

  /** "Pixel size" 0 none, 1 fine, 2 big (Settings). */
  set pixels(size: number) {
    if (size === this._pixels) return;
    this._pixels = size;
    this.resizeTarget();
    this.applyUniforms();
  }

  /** Pixelation + post effects on/off (Settings). */
  get retro(): boolean { return this._retro; }
  set retro(on: boolean) {
    if (on === this._retro) return;
    this._retro = on;
    this.resizeTarget();
    this.applyUniforms();
  }

  setPost(fx: PostFX): void {
    this.post = { ...fx };
    // the depth is only kept for worlds that ask for it
    if (!!fx.contact !== !!this.target.depthTexture) {
      this.target.depthTexture?.dispose();
      this.target.depthTexture = fx.contact ? new THREE.DepthTexture(this.target.width, this.target.height, THREE.UnsignedIntType) : null;
      this.blit.uniforms.tDepth.value = this.target.depthTexture;
      this.target.dispose();
      this.resizeTarget();
    }
    this.applyUniforms();
  }

  private get pixelated(): boolean { return this._retro && this._pixels === 2; }

  private applyUniforms(): void {
    const u = this.blit.uniforms;
    const r = this._retro;
    snapUniforms.uSnap.value = this._ps1 && r ? 1 : 0;
    u.uDither.value = this._ps1 && r ? 1 : 0;
    u.uGrain.value = r ? this.post.grain : 0;
    u.uFringe.value = r ? this.post.fringe : 0;
    u.uTV.value = r ? this.post.tv : 0;
    u.uVignette.value = r ? this.post.vignette : this.post.vignette * 0.5;
    u.uBloom.value = r ? this.post.bloom ?? 0 : 0;
    u.uEdgeFringe.value = r ? this.post.edgeFringe ?? 0 : 0;
    u.uFilm.value = r ? this.post.film ?? 0 : 0;
    u.uContact.value = r && !this.pixelated ? this.post.contact ?? 0 : 0;
    u.uOil.value = r ? this.post.oil ?? 0 : 0;
    u.uPhoto.value = r ? this.post.photo ?? 0 : 0;
    u.uCRT.value = r ? TV_LEVELS[this._tvLevel] ?? 0 : 0;
  }

  /** Resizes the canvas to the window and the internal target to match. */
  setSize(w: number, h: number, cameras: THREE.PerspectiveCamera[]): void {
    this.w = w;
    this.h = h;
    this.resizeTarget();
    for (const camera of cameras) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  private resizeTarget(): void {
    // use the display's real pixels, except for big pixels and the TV pass,
    // whose scanlines and grain are sized for CSS pixels
    const tv = this._retro && this._tvLevel > 0;
    const scale = this.pixelated || tv ? 1 : Math.max(1, Math.min(window.devicePixelRatio || 1, 1600 / this.h));
    const cw = Math.round(this.w * scale), ch = Math.round(this.h * scale);
    this.renderer.setSize(cw, ch, false);
    this.blit.uniforms.uScreen.value.set(cw, ch);
    const fine = this._retro && this._pixels === 1;
    const ih = this.pixelated ? INTERNAL_HEIGHT : Math.min(ch, fine ? 720 : this.post.contact ? 1200 : 1440);
    const samples = this.pixelated ? 0 : this.post.contact ? 2 : 4; // jagged edges belong to the big-pixel look only; costly worlds make do with less
    if (this.target.samples !== samples) {
      this.target.samples = samples;
      this.target.dispose();
    }
    const iw = Math.max(1, Math.round((ih * this.w) / this.h));
    this.target.setSize(iw, ih);
    const filter = this.pixelated ? THREE.NearestFilter : THREE.LinearFilter;
    this.target.texture.minFilter = this.target.texture.magFilter = filter;
    this.target.texture.needsUpdate = true;
    this.blit.uniforms.uRes.value.set(iw, ih);
    // snap to a bit coarser than the internal resolution so the wobble is visible
    snapUniforms.uSnapRes.value.set(iw * 0.6, ih * 0.6);
  }

  render(scene: THREE.Scene, camera: THREE.Camera, time = 0): void {
    this.blit.uniforms.uTime.value = time;
    if (camera instanceof THREE.PerspectiveCamera) { const y = Math.tan((camera.fov * Math.PI) / 360); this.blit.uniforms.uLens.value.set(y * camera.aspect, y, camera.near, camera.far); }
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCam);
  }
}
