import * as THREE from 'three';

/** GLSL value noise + fBm shared by the sky shaders. */
const NOISE = /* glsl */ `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
    return s;
  }
`;

export interface StreakSkyOptions {
  zenith: THREE.ColorRepresentation;
  horizon: THREE.ColorRepresentation;
  cloud: THREE.ColorRepresentation;
  /** Colour of the brightest cloud cores. */
  hot: THREE.ColorRepresentation;
  /** Cloud stretch along x and z: unequal values give streaks. */
  scale: [number, number];
  /** Cloud coverage, about 0.3 (thick) to 0.6 (thin). */
  cover: number;
  stars?: number;
}

/** Sky dome with clouds smeared toward a vanishing point. */
export function streakSky(o: StreakSkyOptions): { mesh: THREE.Mesh; update(camera: THREE.Camera, time: number): void } {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color(o.zenith) },
      uHorizon: { value: new THREE.Color(o.horizon) },
      uCloud: { value: new THREE.Color(o.cloud) },
      uHot: { value: new THREE.Color(o.hot) },
      uScale: { value: new THREE.Vector2(...o.scale) },
      uCover: { value: o.cover },
      uStars: { value: o.stars ?? 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uCover, uStars;
      uniform vec3 uZenith, uHorizon, uCloud, uHot;
      uniform vec2 uScale;
      varying vec3 vDir;
      ${NOISE}
      void main() {
        vec3 d = normalize(vDir);
        float y = max(d.y, 0.0);
        vec3 c = mix(uHorizon, uZenith, pow(y, 0.55));
        vec2 uv = d.xz / (y + 0.16) * uScale + vec2(uTime * 0.006, uTime * 0.012);
        float warp = fbm(uv * 0.6 + 7.0);
        float n = fbm(uv + warp * 1.6);
        float m = smoothstep(uCover, uCover + 0.28, n);
        c = mix(c, uCloud, m * 0.85);
        c = mix(c, uHot, smoothstep(uCover + 0.16, uCover + 0.4, n) * 0.9);
        vec2 sp = floor(d.xz / (y + 0.3) * 130.0);
        c += uStars * step(0.9965, h21(sp)) * (1.0 - m) * smoothstep(0.08, 0.4, y) * (0.6 + 0.4 * sin(uTime * 2.0 + h21(sp + 3.0) * 40.0));
        // melt into the fog colour at the horizon
        c = mix(uHorizon, c, smoothstep(0.0, 0.16, d.y));
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 20), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return {
    mesh,
    update(camera, time) {
      mesh.position.copy(camera.position);
      mat.uniforms.uTime.value = time;
    },
  };
}
