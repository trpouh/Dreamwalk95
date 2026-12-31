import * as THREE from 'three';
import { BEND, PAINT, U } from './ink';

/** Black sky with painted stars and a half-lit moon, and the planet's surface out to where it curves away. */

export const MOON = new THREE.Vector3(-0.03, 0.36, -1).normalize();

export function buildSky(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { ...U, uMoon: { value: MOON } },
    vertexShader: /* glsl */ `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vD;
      uniform vec3 uMoon;
      uniform float uBend;
      ${PAINT}
      /** Round dabs of slightly different size, one per cell at most. */
      vec3 stars(vec2 p, float cells, float seed, float px, float share) {
        vec2 g = p * cells, id = floor(g), f = fract(g);
        float h = hash(id + seed);
        if (h > share) return vec3(0.0);
        vec2 at = vec2(hash(id + seed + 31.0), hash(id + seed + 77.0)) * 0.6 + 0.2;
        float r = (0.0016 + 0.0016 * hash(id + seed + 5.0)) * cells, d = length(f - at);
        float a = 1.0 - smoothstep(r - px * cells * 0.6, r + px * cells * 0.8, d);
        float tw = 0.85 + 0.15 * sin(uTime * (0.6 + h * 9.0) + h * 80.0);
        return mix(vec3(0.62, 0.84, 0.86), vec3(0.96, 0.95, 0.88), hash(id + seed + 9.0)) * a * tw * (0.55 + 0.45 * hash(id + seed + 3.0));
      }
      void main() {
        vec3 d = normalize(vD), a = abs(d);
        vec2 p = a.y > a.x && a.y > a.z ? d.xz / a.y : a.x > a.z ? d.zy / a.x + 3.0 : d.xy / a.z + 7.0;
        float px = length(fwidth(d)) * 0.8;
        vec3 c = vec3(0.022, 0.020, 0.024);
        c += stars(p + 20.0, 15.0, 11.0, px, 0.62) + stars(p + 20.0, 27.0, 57.0, px, 0.35) * 0.8;

        // the horizon lies lower the higher you are
        float slope = d.y / max(length(d.xz), 1e-3) + 2.0 * sqrt(max(cameraPosition.y, 1.0) * uBend);
        float glow = exp(-max(slope, 0.0) * mix(6.0, 34.0, uHigh)) * mix(1.0, 1.1, uHigh);
        c = mix(c, mix(vec3(0.10, 0.12, 0.40), vec3(0.30, 0.32, 0.62), uHigh), clamp(glow, 0.0, 1.0));

        // up high, a thin line of sunlit air along the edge of the planet
        float rim = smoothstep(0.026, 0.014, slope) * uHigh;
        c = mix(c, light() * 1.04, rim);

        // the moon: lit from the left like everything else
        vec3 e = normalize(cross(vec3(0, 1, 0), -uMoon)), n = cross(-uMoon, e);
        vec2 m = vec2(dot(d, e), dot(d, n)) / 0.088;
        float r = length(m);
        if (dot(d, uMoon) > 0.0 && r < 1.05) {
          float z = sqrt(max(0.0, 1.0 - r * r)), edge = 1.0 - smoothstep(1.0 - px / 0.05, 1.0, r);
          float rough = noise(m * 7.0 + 30.0) * 0.5 + noise(m * 17.0 + 60.0) * 0.32 + noise(m * 41.0 + 90.0) * 0.18;
          float l = dot(vec3(m, z), normalize(vec3(-0.9, 0.16, 0.12)));
          float day = smoothstep(-0.03, 0.30, l + (rough - 0.5) * 0.5);
          vec3 s = mix(vec3(0.36, 0.24, 0.15), vec3(0.88, 0.76, 0.54), smoothstep(0.15, 0.75, l * 0.7 + rough * 0.5));
          c = mix(c, mix(vec3(0.022, 0.018, 0.020), s, day), edge);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

export function buildGround(): THREE.Mesh {
  // rings that grow with distance, so the curve stays smooth where it matters
  const RINGS = 70, SEGS = 128, pos: number[] = [0, 0, 0], idx: number[] = [];
  for (let i = 1; i <= RINGS; i++) {
    const r = 12 * (Math.pow(1.1, i) - 1);
    for (let k = 0; k < SEGS; k++) pos.push(Math.sin((k / SEGS) * Math.PI * 2) * r, 0, Math.cos((k / SEGS) * Math.PI * 2) * r);
  }
  const at = (i: number, k: number) => (i === 0 ? 0 : 1 + (i - 1) * SEGS + (k % SEGS));
  for (let i = 0; i < RINGS; i++) for (let k = 0; k < SEGS; k++) {
    if (i) idx.push(at(i, k), at(i + 1, k), at(i, k + 1));
    idx.push(at(i, k + 1), at(i + 1, k), at(i + 1, k + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec3 vW; ${BEND} void main() { vW = vec3(position.x + cameraPosition.x, 0.0, position.z + cameraPosition.z); gl_Position = bent(vW); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW;
      uniform float uBend, uShade;
      uniform sampler2D tShade;
      ${PAINT}
      void main() {
        vec2 p = vW.xz;
        float d = length(cameraPosition - vW), out_ = length(p);
        vec2 fw = fwidth(p) + 1e-4;
        // streets between the blocks
        float lit = step(texture2D(tShade, p / uShade + 0.5).r, 0.5);
        vec3 c = mix(dark(), light() * 0.72, lit);
        vec2 f = fract(p / 58.0 + 0.5) * 58.0, id = floor(p / 58.0 + 0.5);
        vec2 e = abs(f - 29.0);
        float w = max(fw.x, fw.y), keep = clamp(6.0 / w - 0.4, 0.0, 1.0);
        float line = max(pen(e.x - 26.0, 0.12, fw.x), pen(e.y - 26.0, 0.12, fw.y)) * keep;
        c = mix(c, mix(blue(), inkColour(), lit), line * 0.6);
        // beyond the last towers the city is only dabs of paint
        float far_ = smoothstep(2300.0, 2700.0, out_);
        if (far_ > 0.0) {
          vec2 q = vec2(p.x / 150.0, p.y / 150.0) + 200.0, s = vec2(p.x / 34.0, p.y / 46.0) + 900.0;
          float big = noise(q) * 0.6 + noise(q * 2.7) * 0.4, small = noise(s), tiny = hash(floor(s * 1.7));
          vec3 b = mix(dark(), blue(), smoothstep(0.35, 0.5, big));
          b = mix(b, light(), smoothstep(0.55, 0.62, small * 0.65 + big * 0.42) * 0.9);
          b = mix(b, vec3(1.0, 0.75, 0.42), step(0.965, tiny) * 0.8);
          c = mix(c, b, far_);
        }
        c = far(c, d);
        // the last strip before space catches the sun
        float edge = d * sqrt(uBend / max(cameraPosition.y, 1.0));
        float rim = smoothstep(0.62, 0.95, edge) * uHigh;
        c = mix(c, mix(blue() * 1.3, light(), smoothstep(0.3, 0.62, noise(vec2(p.x / 700.0 + 50.0, d / 160.0)) + rim * 0.45)), rim);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  m.frustumCulled = false;
  return m;
}
