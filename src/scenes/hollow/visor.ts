import * as THREE from 'three';
import { shared } from './shading';

/** What you wear and carry: the rim of the helmet, breath on the glass, threads closing over it, and the lantern. */

export function buildVisor(): { mesh: THREE.Mesh; breath: { value: number }; caught: { value: number } } {
  const breath = { value: 0 }, caught = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { ...shared, uBreath: breath, uCaught: caught, uAspect: { value: 1.78 } },
    vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uBreath, uCaught, uAspect; uniform vec4 uLamp; uniform sampler2D uDetail; varying vec2 vQ;
      void main() {
        vec2 q = vQ * vec2(mix(1.0, uAspect / 1.78, 0.6), 1.0);
        float rim = length(q * vec2(0.80, 0.86));
        float shade = smoothstep(1.02, 1.16, rim) * 0.93;
        float line = smoothstep(0.012, 0.0, abs(rim - 1.045)) * 0.16;
        vec4 d = texture2D(uDetail, vQ * vec2(0.5, 0.3) + 0.2), f = texture2D(uDetail, vQ * vec2(1.8, 1.0));
        // breath gathers low on the glass and shrinks back
        float low = length(vQ * vec2(0.75, 1.0) + vec2(0.0, 1.32));
        float mist = smoothstep(0.62 + uBreath * 0.20, 0.10, low + (d.a - 0.5) * 0.25) * (0.05 + uBreath * 0.17) * (0.75 + f.r * 0.5);
        vec3 c = mix(vec3(0.62, 0.72, 0.69), vec3(0.95, 0.6, 0.3), clamp(uLamp.w * 0.35, 0.0, 1.0));
        vec3 col = c * mist + vec3(0.5, 0.62, 0.6) * line * (1.0 - shade * 0.4);
        float a = max(max(mist, shade), line);
        col = col / max(a, 1e-3) * (1.0 - shade) + vec3(0.012, 0.016, 0.016) * shade + vec3(0.4, 0.5, 0.48) * line;
        // threads grow in from the edge
        if (uCaught > 0.0) {
          vec2 w = vQ * vec2(1.1, 0.62) + (d.ba - 0.5) * 0.5;
          float web = min(abs(texture2D(uDetail, w * 0.31).a - 0.5), abs(texture2D(uDetail, w * 0.52 + 0.3).b - 0.5) * 0.8);
          float reach = smoothstep(1.55 - uCaught * 1.75, 1.85 - uCaught * 1.75, length(vQ) + (d.b - 0.5) * 0.7);
          float th = smoothstep(0.012 + 0.035 * uCaught, 0.002, web) * reach;
          col = mix(col, vec3(0.45, 0.95, 0.78) * (0.55 + 0.35 * sin(uTime * 9.0 + web * 90.0)), th);
          a = max(a, th);
          float dark = reach * smoothstep(0.35, 1.0, uCaught);
          col = mix(col, vec3(0.01, 0.02, 0.018), dark * (1.0 - th)); a = max(a, dark);
        }
        gl_FragColor = vec4(col, a);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 100;
  mesh.onBeforeRender = (_r, _s, cam) => { mat.uniforms.uAspect.value = (cam as THREE.PerspectiveCamera).aspect; };
  return { mesh, breath, caught };
}

/** The lantern in your left hand, drawn over the world. */
export function buildLantern(): { group: THREE.Group; update(dt: number, camera: THREE.Camera, bob: number, on: number): THREE.Vector3 } {
  const group = new THREE.Group(), glow = { value: 0 };
  const mat = (color: string) => new THREE.ShaderMaterial({
    uniforms: { uGlow: glow, uTime: shared.uTime }, vertexShader: 'varying vec3 vN, vP; void main() { vN = normalMatrix * normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uGlow, uTime; varying vec3 vN, vP; void main() { vec3 n = normalize(vN); ${color} gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), 1.0); }`,
  });
  const metal = mat('float rim = pow(1.0 - abs(n.z), 2.0); vec3 c = vec3(0.012, 0.014, 0.013) + vec3(0.05, 0.075, 0.07) * (rim * 0.5 + max(n.y, 0.0) * 0.4) + vec3(1.0, 0.42, 0.11) * uGlow * 0.045 * (1.0 - smoothstep(0.02, 0.14, abs(vP.y)) * 0.6);');
  const glass = mat('float core = exp(-dot(vP.xz, vP.xz) * 260.0 - vP.y * vP.y * 110.0); vec3 c = vec3(0.018, 0.024, 0.022) + pow(1.0 - abs(n.z), 3.0) * 0.06 + mix(vec3(1.0, 0.36, 0.07), vec3(1.0, 0.78, 0.42), core * (0.4 + 0.6 * n.z)) * uGlow * (0.22 + 1.5 * core) * (0.96 + 0.04 * sin(uTime * 13.0));');
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.renderOrder = 60; o.frustumCulled = false; group.add(o); };
  add(new THREE.SphereGeometry(0.052, 20, 14).scale(1, 1.25, 1), glass);
  for (const y of [-0.078, 0.078]) add(new THREE.CylinderGeometry(y > 0 ? 0.034 : 0.058, 0.058, 0.026, 20), metal, 0, y);
  add(new THREE.CylinderGeometry(0.012, 0.03, 0.03, 12), metal, 0, 0.104);
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.6; add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.15, 6), metal, Math.sin(a) * 0.062, 0, Math.cos(a) * 0.062); }
  add(new THREE.TorusGeometry(0.055, 0.0035, 6, 20, Math.PI), metal, 0, 0.092);
  // a gloved fist around the handle
  for (let i = 0; i < 4; i++) add(new THREE.CapsuleGeometry(0.0125, 0.026, 4, 8), metal, -0.027 + i * 0.018, 0.148, 0.004);
  add(new THREE.SphereGeometry(0.027, 14, 10).scale(1.3, 0.62, 1), metal, 0, 0.16, 0.022);
  // the forearm goes down to the left, out of the picture
  const arm = new THREE.Vector3(-0.80, -0.52, 0.16).normalize();
  add(new THREE.CylinderGeometry(0.036, 0.021, 0.46, 14).translate(0, 0.23, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), arm)), metal, -0.012, 0.16, 0.022);
  add(new THREE.CylinderGeometry(0.029, 0.027, 0.03, 14).translate(0, 0.055, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), arm)), metal, -0.012, 0.16, 0.022);
  group.scale.setScalar(0.82);

  const swing = { x: 0, v: 0 }, last = new THREE.Vector3(), at = new THREE.Vector3(), e = new THREE.Euler();
  return {
    group,
    update(dt, camera, bob, on) {
      glow.value = on;
      const turned = THREE.MathUtils.clamp((camera.rotation.y - last.y) / Math.max(dt, 1e-3), -4, 4);
      last.y = camera.rotation.y;
      swing.v += (-swing.x * 42 - swing.v * 3.6 + turned * 1.6) * dt;
      swing.x += swing.v * dt;
      const aspect = (camera as THREE.PerspectiveCamera).aspect;
      at.set(-0.30 * Math.min(1.25, aspect / 1.7), -0.225 + Math.sin(bob * 2) * 0.005 - (1 - on) * 0.24, -0.56).applyQuaternion(camera.quaternion);
      group.position.copy(camera.position).add(at);
      group.quaternion.setFromEuler(e.set(0, camera.rotation.y, THREE.MathUtils.clamp(swing.x, -0.5, 0.5) + Math.sin(bob) * 0.05, 'YXZ'));
      return group.position;
    },
  };
}
