import * as THREE from 'three';

/**
 * Falling water as a relief, drawn once by the graphics card into a texture that
 * repeats on all sides. y runs the way the water falls.
 * r: clots with a hard round front and a long tail; g: the cauliflower surface of
 * white water; b: threads and drops; a: broad folds.
 */
export const tWater = { value: null as THREE.Texture | null };

export function bakeWater(renderer: THREE.WebGLRenderer): void {
  if (tWater.value) return;
  const target = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 });
  const material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 vP; void main() { vP = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vP;
      vec2 h2(vec2 p) { uvec2 q = uvec2(ivec2(p) + 4096); q = q * 1664525u + 1013904223u; q.x += q.y * 1664525u; q.y += q.x * 1664525u; q ^= q >> 16u; q.x += q.y * 1664525u; q.y += q.x * 1664525u; q ^= q >> 16u; return vec2(q & 65535u) / 65535.0; }
      vec2 at(vec2 c, vec2 per, float s) { return h2(mod(c, per) + s * 131.0); }
      float pn(vec2 p, vec2 per, float s) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(at(i, per, s).x, at(i + vec2(1, 0), per, s).x, f.x), mix(at(i + vec2(0, 1), per, s).x, at(i + vec2(1, 1), per, s).x, f.x), f.y); }
      float pf(vec2 p, vec2 per, float s) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * pn(p, per, s + float(i)); p *= 2.0; per *= 2.0; a *= 0.5; } return v / 0.97; }
      float bubbles(vec2 p, vec2 per, float s) { vec2 c = floor(p); float m = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 q = c + vec2(i, j), d = q + at(q, per, s) - p; m = min(m, dot(d, d)); } return sqrt(max(1.0 - m, 0.0)); }
      float billow(vec2 p, vec2 per, float s) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * bubbles(p, per, s + float(i)); p *= 2.0; per *= 2.0; a *= 0.52; } return v; }
      /** Arrowheads: round in front, drawn out behind. */
      float clots(vec2 p, vec2 per, float s) { vec2 c = floor(p); float m = 0.0; for (int j = -1; j <= 2; j++) for (int i = -1; i <= 1; i++) { vec2 q = c + vec2(i, j), r = at(q, per, s), o = at(q, per, s + 5.0); float t = q.y + r.y - p.y, len = 0.9 + 0.9 * o.x, x = q.x + r.x - p.x; if (t < 0.0 || t > len) continue; float k = t / len, w = (0.20 + 0.34 * o.y) * sqrt(min(k * 7.0, 1.0)) * (1.0 - 0.55 * k); m = max(m, sqrt(max(1.0 - x * x / (w * w), 0.0)) * min(k * 9.0 + 0.25, 1.0) * pow(1.0 - k, 0.8) * (0.55 + 0.45 * o.x)); } return m; }
      void main() {
        vec2 wob = vec2(pf(vP * vec2(8.0, 5.0), vec2(8.0, 5.0), 1.0), pf(vP * vec2(8.0, 5.0), vec2(8.0, 5.0), 9.0)) - 0.5, wee = vec2(pf(vP * 32.0, vec2(32.0), 21.0), pf(vP * 32.0, vec2(32.0), 29.0)) - 0.5, p = vP + wob * vec2(0.11, 0.09) + wee * 0.022;
        float big = clots(p * vec2(7.0, 4.0), vec2(7.0, 4.0), 40.0), mid = clots(p * vec2(17.0, 9.0), vec2(17.0, 9.0), 50.0), small = clots(p * vec2(41.0, 19.0), vec2(41.0, 19.0), 60.0);
        float foam = billow(p * vec2(12.0, 8.0), vec2(12.0, 8.0), 70.0);
        float threads = pf(p * vec2(48.0, 6.0), vec2(48.0, 6.0), 90.0) * 0.6 + clots(p * vec2(90.0, 34.0), vec2(90.0, 34.0), 100.0) * 0.5;
        gl_FragColor = vec4(big * 0.58 + mid * 0.30 + small * 0.16, clamp(foam * 1.05 - 0.05, 0.0, 1.0), threads, pf(vP * vec2(5.0, 2.0) + wob * vec2(0.5, 0.2), vec2(5.0, 2.0), 110.0));
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), scene = new THREE.Scene(), before = renderer.getRenderTarget();
  quad.frustumCulled = false; scene.add(quad);
  renderer.setRenderTarget(target); renderer.render(scene, new THREE.Camera()); renderer.setRenderTarget(before);
  material.dispose(); quad.geometry.dispose();
  tWater.value = target.texture;
}
