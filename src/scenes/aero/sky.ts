import * as THREE from 'three';
import { SUN } from './layout';
import { SKY_GLSL, shared } from './materials';

/** Deep blue summer sky: cirrus, small cumulus, and a sun that throws shafts of light. */
export function summerSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...shared },
    vertexShader: /* glsl */ `
      varying vec3 vD;
      void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vD;
      ${SKY_GLSL}
      void main() {
        vec3 d = normalize(vD);
        vec3 c = skyGradient(max(d.y, 0.0));
        // cirrus: long brushed streaks on a high plane
        vec2 q = d.xz / (max(d.y, 0.0) + 0.22);
        q = mat2(0.94, 0.34, -0.34, 0.94) * q;
        q.y += (n2(q * 0.09) - 0.5) * 0.7;
        float wisps = n2(q * vec2(0.055, 0.21) + vec2(uTime * 0.0012, 0.2)) * 0.65 + n2(q * vec2(0.14, 0.62) + 0.3) * 0.35;
        c = mix(c, vec3(0.95, 0.99, 1.0), smoothstep(0.48, 0.78, wisps) * 0.72 * smoothstep(0.04, 0.3, d.y));
        vec4 k = cumulus(d);
        c = mix(c, k.rgb, k.a);
        // the sun, and shafts fanning out from it
        float s = max(dot(d, SUN), 0.0);
        vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), SUN)), B = cross(SUN, T);
        float ang = atan(dot(d, T), -dot(d, B)) / 6.28318;
        float shaft = n2(vec2(ang * 2.0, 0.31 + uTime * 0.0022)) * 0.6 + n2(vec2(ang * 6.0, 0.77 - uTime * 0.0031)) * 0.4;
        shaft = smoothstep(0.40, 0.80, shaft);
        c += vec3(1.0, 0.99, 0.95) * shaft * pow(s, 9.0) * 0.4 * (0.35 + 0.65 * smoothstep(0.25, -0.4, dot(d, B)));
        c += vec3(1.0, 0.99, 0.94) * (pow(s, 900.0) * 1.2 + pow(s, 130.0) * 0.42 + pow(s, 18.0) * 0.17);
        gl_FragColor = vec4(min(c, 1.0), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 32), mat);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

/** Ghosts strung between the sun and the middle of the picture: [position, size, r, g, b, hexagon?]. */
const GHOSTS = [
  [0.45, 0.05, 0.7, 1.0, 0.8, 0], [0.72, 0.09, 0.5, 0.85, 1.0, 1], [1.15, 0.035, 1.0, 0.9, 0.6, 0],
  [1.4, 0.13, 0.55, 1.0, 0.75, 1], [1.75, 0.06, 0.6, 0.8, 1.0, 0], [2.15, 0.2, 0.6, 0.95, 1.0, 1],
];

/** A camera lens flare, drawn straight in screen space. Fades as the sun leaves the frame. */
export function lensFlare(): THREE.Mesh {
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(2, 2);
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('aGhost', new THREE.InstancedBufferAttribute(new Float32Array(GHOSTS.flatMap((g) => [g[0], g[1], g[5]])), 3));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(GHOSTS.flatMap((g) => g.slice(2, 5))), 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aGhost, aTint;
      varying vec2 vQ; varying vec4 vC;
      void main() {
        vec4 s = projectionMatrix * vec4(mat3(viewMatrix) * vec3(${SUN.join(', ')}), 1.0);
        vec2 sun = s.xy / max(s.w, 1e-3);
        float on = s.w > 0.0 ? 1.0 - smoothstep(0.85, 1.35, max(abs(sun.x), abs(sun.y))) : 0.0;
        vQ = position.xy;
        vC = vec4(aTint * on * 0.13, aGhost.z);
        float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
        gl_Position = vec4(sun * (1.0 - aGhost.x) + position.xy * aGhost.y * vec2(1.0 / aspect, 1.0) * 1.6, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying vec4 vC;
      void main() {
        vec2 q = abs(vQ);
        float d = mix(length(q), max(q.x * 0.866 + q.y * 0.5, q.y) * 1.08, vC.a);
        float a = (1.0 - smoothstep(0.88, 0.97, d)) * (0.45 + 0.55 * d * d);
        gl_FragColor = vec4(vC.rgb * a, 1.0);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 100;
  return m;
}
