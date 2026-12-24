import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { COMMON, shared } from './shading';

/** Black, choppy water that mirrors the station. */
export function buildSea(unmirrored: THREE.Object3D[], hidden: () => boolean): Reflector {
  const sea = new Reflector(new THREE.PlaneGeometry(1600, 1600), {
    textureWidth: 1024, textureHeight: 576, clipBias: 0.002, multisample: 0,
    shader: {
      name: 'ColdSea',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix; varying vec4 vP; varying vec3 vW;
        void main() { vP = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform sampler2D tDiffuse; varying vec4 vP; varying vec3 vW;
        float height(vec2 p) {
          float t = uTime;
          return texture2D(uDetail, p * 0.021 + vec2(t * 0.008, t * 0.005)).a * 1.5
            + texture2D(uDetail, p * vec2(0.05, 0.075) + vec2(-t * 0.011, t * 0.014)).a * 0.6
            + texture2D(uDetail, p * vec2(0.13, 0.19) + vec2(t * 0.03, t * 0.022)).a * 0.2;
        }
        void main() {
          vec3 v = vW - cameraPosition; float dist = length(v); v /= dist;
          float e = 0.12 + dist * 0.004, h0 = height(vW.xz);
          vec2 g = vec2(height(vW.xz + vec2(e, 0.0)) - h0, height(vW.xz + vec2(0.0, e)) - h0) / e;
          g *= 1.25 / (1.0 + dist * 0.012);
          vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
          float cosv = clamp(-dot(v, n), 0.0, 1.0);
          float f = 0.02 + 0.98 * pow(1.0 - cosv, 5.0);
          f = min(f, 0.72);
          vec2 uv = vP.xy / vP.w + vec2(g.x * 0.05, abs(g.y) * 0.09 + g.y * 0.03) / (1.0 + dist * 0.01);
          vec3 m = vec3(0.0);
          for (int i = 0; i < 4; i++) m += pow(texture2D(tDiffuse, clamp(uv + vec2(0.0, float(i) * 0.006 * (0.3 + abs(g.y))), 0.002, 0.998)).rgb, vec3(2.2));
          m *= 0.25;
          // steep little faces look up into brighter sky
          vec3 up = skyColor(normalize(vec3(v.x - g.x * 2.0, 0.3 + abs(g.y) * 1.5, v.z - g.y * 2.0)));
          m = mix(m, up, clamp(length(g) * 0.5, 0.0, 0.3));
          vec3 c = vec3(0.0016, 0.0042, 0.0056) + m * f * 0.95;
          gl_FragColor = vec4(develop(addFog(c, vW)), 1.0);
        }`,
    },
  });
  sea.rotation.x = -Math.PI / 2;
  const m = sea.material as THREE.ShaderMaterial;
  Object.assign(m.uniforms, shared);
  const mirror = sea.onBeforeRender;
  sea.renderOrder = 2;
  sea.onBeforeRender = (...args) => {
    if (hidden()) return; // the last image is good enough through a window
    const was = unmirrored.map((o) => o.visible);
    unmirrored.forEach((o) => { o.visible = false; });
    mirror.apply(sea, args);
    unmirrored.forEach((o, i) => { o.visible = was[i]; });
  };
  return sea;
}
