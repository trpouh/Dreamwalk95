import * as THREE from 'three';
import { rng } from '../../core/noise';

export interface DriftOptions {
  count: number;
  /** Size of the cube of particles that surrounds the camera, metres. */
  size: number;
  velocity: [number, number, number];
  color: THREE.ColorRepresentation;
  /** On-screen size factor. */
  px: number;
  opacity?: number;
  /** Box in which particles are hidden (e.g. indoors). */
  hide?: THREE.Box3;
}

/**
 * Endless drifting specks (snow, bubbles, dust): a fixed set of points that
 * wraps around the camera, so it is always surrounded by them.
 */
export function drift(o: DriftOptions): { points: THREE.Points; update(camera: THREE.Camera, time: number): void } {
  const r = rng(77);
  const pos = new Float32Array(o.count * 3).map(() => r() * o.size);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const hide = o.hide ?? new THREE.Box3(new THREE.Vector3(1, 1, 1), new THREE.Vector3(0, 0, 0));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: { value: 0 }, uSize: { value: o.size }, uPx: { value: o.px }, uRes: { value: 270 },
      uVel: { value: new THREE.Vector3(...o.velocity) }, uColor: { value: new THREE.Color(o.color) },
      uOpacity: { value: o.opacity ?? 1 }, uCam: { value: new THREE.Vector3() },
      uMin: { value: hide.min }, uMax: { value: hide.max },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uSize, uPx, uRes;
      uniform vec3 uVel, uCam, uMin, uMax;
      varying float vA;
      void main() {
        vec3 p = position + uVel * uTime * (0.7 + 0.6 * fract(position.x * 7.3));
        p.x += sin(uTime * 0.7 + position.y * 3.0) * 0.35;
        p.z += cos(uTime * 0.6 + position.x * 3.0) * 0.35;
        p = uCam + mod(p - uCam, uSize) - uSize * 0.5;
        bool inside = all(greaterThan(p, uMin)) && all(lessThan(p, uMax));
        vec4 mv = viewMatrix * vec4(p, 1.0);
        vA = inside ? 0.0 : 1.0 - smoothstep(uSize * 0.3, uSize * 0.5, -mv.z);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.0, uPx * uRes / 270.0 * (0.6 + fract(position.z * 5.1)) / max(0.6, -mv.z));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uOpacity; varying float vA;
      void main() {
        if (vA <= 0.01 || length(gl_PointCoord - 0.5) > 0.5) discard;
        gl_FragColor = vec4(uColor, vA * uOpacity);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer) => {
    const rt = renderer.getRenderTarget();
    mat.uniforms.uRes.value = rt ? rt.height : renderer.getDrawingBufferSize(size).y;
  };
  return {
    points,
    update(camera, time) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uCam.value.copy(camera.position);
    },
  };
}
