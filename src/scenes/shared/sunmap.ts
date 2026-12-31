import * as THREE from 'three';

/**
 * Shadows for worlds whose sun never moves: everything that stands still is
 * rendered once from the sun's side into a depth texture. Shaders ask
 * `sunlit(position, normal)` for 0 (shadow) to 1 (sun).
 */
export class SunMap {
  readonly uniforms = {
    tSun: { value: null as THREE.Texture | null },
    uSunMat: { value: new THREE.Matrix4() },
    uSunBias: { value: 0.5 },
  };

  /** Call before the casters join their scene: they pass through a temporary one. */
  bake(renderer: THREE.WebGLRenderer, casters: THREE.Object3D[], sun: THREE.Vector3, centre: THREE.Vector3, radius: number, size = 3072): void {
    const cam = new THREE.OrthographicCamera(-radius, radius, radius, -radius, 1, radius * 4);
    cam.position.copy(centre).addScaledVector(sun, radius * 2);
    cam.lookAt(centre);
    cam.updateMatrixWorld();
    const depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    const target = new THREE.WebGLRenderTarget(size, size, { depthTexture, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const scene = new THREE.Scene();
    scene.overrideMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    scene.add(...casters);
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(before);
    scene.remove(...casters);
    scene.overrideMaterial.dispose();
    this.uniforms.tSun.value = depthTexture;
    this.uniforms.uSunMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    this.uniforms.uSunBias.value = (radius * 2) / size * 1.6;
  }
}

export const SUNLIT = /* glsl */ `
  uniform highp sampler2D tSun;
  uniform mat4 uSunMat;
  uniform float uSunBias;
  float sunlit(vec3 w, vec3 n) {
    vec3 p = (uSunMat * vec4(w + n * uSunBias, 1.0)).xyz;
    if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, vec3(1.0)))) return 1.0;
    vec2 s = vec2(textureSize(tSun, 0)), q = p.xy * s - 0.5, f = fract(q);
    ivec2 i = ivec2(floor(q));
    float z = p.z - 0.00025;
    vec4 l;
    l.x = step(z, texelFetch(tSun, i, 0).r); l.y = step(z, texelFetch(tSun, i + ivec2(1, 0), 0).r);
    l.z = step(z, texelFetch(tSun, i + ivec2(0, 1), 0).r); l.w = step(z, texelFetch(tSun, i + ivec2(1, 1), 0).r);
    return mix(mix(l.x, l.y, f.x), mix(l.z, l.w, f.x), f.y);
  }
`;

/** Value noise without sines, the same on every graphics card. */
export const NOISE = /* glsl */ `
  float hash(vec2 p) {
    uvec2 q = uvec2(ivec2(floor(p + 0.5))) * uvec2(1597334673u, 3812015801u);
    uint n = (q.x ^ q.y) * 1597334673u;
    n ^= n >> 15; n *= 2246822519u; n ^= n >> 13;
    return float(n >> 8) / 16777216.0;
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.52 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.14 + noise(p * 8.3 + 1.9) * 0.07; }
`;
