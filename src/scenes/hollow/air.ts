import * as THREE from 'three';
import { rng } from '../../core/noise';
import plan from './plan.json';
import { COMMON, shared } from './shading';

/** The fog itself, drifting motes, thin rain, and the flare around each lamp. */

export function buildSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, defines: { FOGGY: '1.5' }, uniforms: { ...shared },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }',
    fragmentShader: `${COMMON} varying vec3 vD; void main() { gl_FragColor = vec4(develop(addFog(vec3(0.0), cameraPosition + normalize(vD) * 900.0)), 1.0); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), mat);
  m.renderOrder = 10;
  m.frustumCulled = false;
  return m;
}

const h = plan.shrooms.hall;
/** Under a roof there is no rain. */
const DRY = `(distance(p.xz, vec2(${h[0]}, ${h[2]})) < 8.6 && p.y < 24.0 && p.y > 9.0)`;

export function buildMotes(count: number, size: number, px: number, opacity: number, rain: boolean): THREE.Points {
  const r = rng(rain ? 3 : 4), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3).map(() => r() * size), 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, uRes: { value: 720 }, uAmount: { value: 1 } },
    vertexShader: /* glsl */ `
      ${COMMON.replace('uniform sampler2D uDetail;', '').replace(/vec3 addFog[\s\S]*?\n  }\n/, '').replace(/vec3 develop[\s\S]*?\n  }\n/, '')}
      uniform float uRes; varying float vA; varying vec3 vC;
      void main() {
        float k = fract(position.x * 7.31 + position.z * 3.7);
        vec3 p = position + ${rain ? 'vec3(-0.4, -7.5, 0.1) * (0.8 + 0.4 * k)' : 'vec3(0.12, -0.11, 0.07) * (0.5 + k)'} * uTime;
        ${rain ? '' : 'p += vec3(sin(uTime * 0.4 + position.y * 3.0), 0.6 * sin(uTime * 0.31 + position.z), cos(uTime * 0.37 + position.x * 3.0)) * 0.6;'}
        p = cameraPosition + mod(p - cameraPosition, ${size.toFixed(1)}) - ${(size / 2).toFixed(1)};
        vec4 m = viewMatrix * vec4(p, 1.0);
        float d = -m.z;
        vA = smoothstep(0.4, 1.5, d) * (1.0 - smoothstep(${(size * 0.3).toFixed(1)}, ${(size * 0.5).toFixed(1)}, d)) * ${rain ? `(${DRY} ? 0.0 : 1.0)` : '1.0'};
        vC = fogColor(normalize(p - cameraPosition + vec3(0.0, 6.0, 0.0))) * ${rain ? '0.9' : '1.3'} + ${rain ? '0.05' : '0.22'};
        for (int i = 0; i < 4; i++) { vec3 q = uGlows[i].xyz - p; vC += AMBER * 5.0 / (8.0 + dot(q, q)); }
        if (uLamp.w > 0.0) { vec3 q = uLamp.xyz - p; vC += AMBER * uLamp.w * 0.8 / (0.6 + dot(q, q)); }
        vC += MYCEL * uWake * 0.002;
        gl_Position = projectionMatrix * m;
        gl_PointSize = clamp(${px.toFixed(1)} * uRes / 720.0 * (${rain ? '1.0' : '0.4 + k * k'}) / max(d, 0.4), 1.0, uRes * 0.06);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying vec3 vC;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float a = ${rain ? 'smoothstep(0.035, 0.0, abs(q.x + q.y * 0.05)) * smoothstep(0.5, 0.1, abs(q.y))' : '1.0 - smoothstep(0.25, 1.0, length(q) * 2.0)'};
        a *= vA * ${opacity.toFixed(2)};
        if (a < 0.008) discard;
        gl_FragColor = vec4(pow(vC, vec3(1.0 / 2.2)), a);
      }`,
  });
  const p = new THREE.Points(g, mat), v = new THREE.Vector2();
  p.frustumCulled = false;
  p.renderOrder = 12;
  p.onBeforeRender = (r) => { mat.uniforms.uRes.value = r.getRenderTarget()?.height ?? r.getDrawingBufferSize(v).y; };
  return p;
}

/** Camera-facing flares. `lamps`: x, y, z, size. */
export function buildFlares(lamps: number[][]): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry);
  g.instanceCount = lamps.length;
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flat()), 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared },
    vertexShader: /* glsl */ `
      attribute vec4 at; varying vec2 vQ; varying float vFar;
      void main() {
        vQ = position.xy;
        vec4 m = viewMatrix * vec4(at.xyz, 1.0);
        float d = length(m.xyz);
        vFar = exp(-d * 0.010);
        m.xyz *= max(0.0, 1.0 - 0.25 / d);
        m.xy += position.xy * at.w * (1.0 + d * 0.012);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uVeil, uTime; varying vec2 vQ; varying float vFar;
      void main() {
        float d = length(vQ);
        float a = (exp(-d * d * 70.0) * 1.1 + exp(-d * 6.0) * 0.5) * smoothstep(1.0, 0.6, d) * vFar * (1.0 - uVeil);
        gl_FragColor = vec4(mix(vec3(1.0, 0.36, 0.10), vec3(1.0, 0.82, 0.55), exp(-d * d * 90.0)) * a, 1.0);
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 13;
  return m;
}
