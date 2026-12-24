import * as THREE from 'three';
import { rng } from '../../core/noise';
import plan from './plan.json';
import { COMMON, shared } from './shading';

/** The sky, falling snow, and the flare around each beacon. */

export function buildSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...shared },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }',
    fragmentShader: /* glsl */ `
      ${COMMON}
      varying vec3 vD;
      void main() {
        vec3 d = normalize(vD);
        vec3 c = skyColor(vec3(d.x, d.y * 0.75 + 0.02, d.z));
        // low cloud sliding past
        vec2 p = d.xz / (max(d.y, 0.0) + 0.35);
        float n = texture2D(uDetail, p * 0.11 + vec2(uTime * 0.0007, 0.0)).a * 0.65 + texture2D(uDetail, p * 0.27 + vec2(uTime * 0.0013, uTime * 0.0004)).a * 0.35;
        c *= mix(1.0, 0.72 + n * 0.56, smoothstep(0.03, 0.35, d.y));
        gl_FragColor = vec4(develop(c + lampGlow(d, 400.0) * (1.0 - uVeil)), 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 24), mat);
  m.renderOrder = 10; // last of the solid things, at the far plane: only fills what is left
  m.frustumCulled = false;
  return m;
}

/** Snow that wraps around the camera and stays out of the rooms and the horn's throat. */
export function buildSnow(count: number, size: number, px: number, opacity: number, seed: number): THREE.Points {
  const r = rng(seed);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3).map(() => r() * size), 3));
  const h = plan.horn;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...shared, uRes: { value: 720 }, uSize: { value: size }, uPx: { value: px }, uOpacity: { value: opacity } },
    vertexShader: /* glsl */ `
      ${COMMON.replace('uniform sampler2D uDetail;', '').replace(/vec3 develop[\s\S]*$/, '')}
      uniform float uRes, uSize, uPx;
      varying float vA; varying vec3 vC;
      bool box(vec3 p, vec3 lo, vec3 hi) { return all(greaterThan(p, lo)) && all(lessThan(p, hi)); }
      void main() {
        float k = fract(position.x * 7.31 + position.z * 3.7);
        vec3 p = position + vec3(-1.5, -1.15, -0.75) * uTime * (0.65 + 0.7 * k);
        p += vec3(sin(uTime * 0.9 + position.y * 3.0), 0.35 * sin(uTime * 1.3 + position.z), cos(uTime * 0.7 + position.x * 3.0)) * 0.45;
        p = cameraPosition + mod(p - cameraPosition, uSize) - uSize * 0.5;
        float t = clamp((p.z - ${h.zf.toFixed(1)}) / ${(h.z1 - h.zf).toFixed(1)}, 0.0, 1.0), hr = ${h.r0.toFixed(1)} + ${(h.r1 - h.r0).toFixed(1)} * pow(t, ${h.power.toFixed(1)});
        bool inHorn = p.z > -4.0 && p.z < 8.0 + 14.0 * k && length(p.xy - vec2(0.0, ${h.y.toFixed(1)})) < hr;
        bool inside = inHorn || box(p, vec3(-2.0, 7.9, -62.0), vec3(10.9, 11.8, -34.0)) || box(p, vec3(-1.4, 11.9, -19.0), vec3(1.4, 40.0, -3.8));
        vec4 m = viewMatrix * vec4(p, 1.0);
        float d = -m.z;
        vA = inside ? 0.0 : smoothstep(0.35, 1.2, d) * (1.0 - smoothstep(uSize * 0.3, uSize * 0.5, d));
        vec3 rd = normalize(p - cameraPosition);
        vC = skyColor(vec3(rd.x, abs(rd.y) * 0.5 + 0.35, rd.z)) * 1.5 + vec3(0.2, 0.25, 0.265);
        for (int i = 0; i < 4; i++) {
          vec3 q = uFogLamps[i].xyz - p;
          vC += (uFogLamps[i].w > 0.0 ? WARM : RED * uRed) * 9.0 / (6.0 + dot(q, q));
        }
        gl_Position = projectionMatrix * m;
        gl_PointSize = clamp(uPx * uRes / 720.0 * (0.5 + k) / max(d, 0.4), 1.0, uRes * 0.05);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity; varying float vA; varying vec3 vC;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0, a = (1.0 - smoothstep(0.25, 1.0, d)) * vA * uOpacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(pow(vC, vec3(1.0 / 2.2)), a);
      }`,
  });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  p.renderOrder = 5;
  const v = new THREE.Vector2();
  p.onBeforeRender = (r) => { mat.uniforms.uRes.value = r.getRenderTarget()?.height ?? r.getDrawingBufferSize(v).y; };
  return p;
}

/** Camera-facing flares, all beacons in one draw call. */
export function buildFlares(): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry);
  const b = plan.beacons as number[][];
  g.instanceCount = b.length;
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(b.flatMap((q) => [q[0], q[1], q[2], q[4]])), 4));
  g.setAttribute('amber', new THREE.InstancedBufferAttribute(new Float32Array(b.map((q) => q[3])), 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared },
    vertexShader: /* glsl */ `
      attribute vec4 at; attribute float amber; varying vec2 vQ; varying float vAmber, vFar;
      void main() {
        vQ = position.xy; vAmber = amber;
        vec4 m = viewMatrix * vec4(at.xyz, 1.0);
        float d = length(m.xyz);
        vFar = exp(-d * 0.0035);
        // stands in front of its own mast
        m.xyz *= max(0.0, 1.0 - 0.8 / d);
        m.xy += position.xy * at.w * (1.7 + d * 0.022);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uRed, uVeil; varying vec2 vQ; varying float vAmber, vFar;
      void main() {
        float d = length(vQ);
        float a = exp(-d * d * 60.0) * 1.3 + exp(-d * 6.5) * 0.55 + 0.05 * exp(-abs(vQ.x) * 28.0) * (1.0 - d);
        a *= smoothstep(1.0, 0.6, d) * vFar * (1.0 - uVeil);
        vec3 c = vAmber > 0.5 ? mix(vec3(1.0, 0.38, 0.12), vec3(1.0, 0.86, 0.66), exp(-d * d * 90.0)) : mix(vec3(1.0, 0.09, 0.05), vec3(1.0, 0.72, 0.6), exp(-d * d * 110.0)) * uRed;
        gl_FragColor = vec4(c * a, 1.0);
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 6;
  return m;
}
