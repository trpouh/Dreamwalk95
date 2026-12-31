import * as THREE from 'three';

/** Building blocks for worlds that should look photographed: 3D noise and light on rough and shiny surfaces. */
export const REAL = /* glsl */ `
  float h3(ivec3 p) { uvec3 q = uvec3(p) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = (q.x ^ q.y ^ q.z) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777216.0; }
  float n3(vec3 p) {
    ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(mix(h3(i), h3(i + ivec3(1,0,0)), f.x), mix(h3(i + ivec3(0,1,0)), h3(i + ivec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + ivec3(0,0,1)), h3(i + ivec3(1,0,1)), f.x), mix(h3(i + ivec3(0,1,1)), h3(i + ivec3(1,1,1)), f.x), f.y), f.z);
  }
  float f3(vec3 p) { return n3(p) * 0.52 + n3(p * 2.03 + 7.0) * 0.27 + n3(p * 4.1 + 3.0) * 0.14 + n3(p * 8.3 + 1.0) * 0.07; }
  vec3 ggx(vec3 n, vec3 v, vec3 l, vec3 f0, float rough) {
    vec3 h = normalize(v + l); float a = rough * rough, nh = max(dot(n, h), 0.0), nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.05), a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0, g = (rough + 1.0) * (rough + 1.0) / 8.0;
    vec3 f = f0 + (1.0 - f0) * pow(1.0 - max(dot(v, h), 0.0), 5.0);
    return f * (a2 / (d * d)) / (4.0 * (nl * (1.0 - g) + g) * (nv * (1.0 - g) + g)) * nl;
  }
`;

/**
 * Lays down depth before anything is shaded, so costly shaders run once per
 * pixel. Vertex positions must be computed as in the material itself.
 */
const depthOnly = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, colorWrite: false,
  // a hair further away: two programs do not round depth the same way on every card
  polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 8,
  vertexShader: /* glsl */ `
    invariant gl_Position;
    void main() {
      mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix;
      #endif
      vec4 w = m * vec4(position, 1.0);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
});
export function depthFirst(o: THREE.Object3D): THREE.Object3D {
  const m = o as THREE.Mesh, i = o as THREE.InstancedMesh;
  const twin = i.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, depthOnly, i.count) : new THREE.Mesh(m.geometry, depthOnly);
  if (i.isInstancedMesh) (twin as THREE.InstancedMesh).instanceMatrix = i.instanceMatrix;
  twin.frustumCulled = false;
  twin.renderOrder = -5;
  return twin;
}

/** One triangle over the whole screen, behind everything, that hands the fragment shader its view direction `vD`. No mesh, so no edges. */
export const skyTriangle = () => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
export const SKY_VERTEX = /* glsl */ `
  varying vec3 vD;
  void main() {
    vD = vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.0) * mat3(viewMatrix);
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }`;
