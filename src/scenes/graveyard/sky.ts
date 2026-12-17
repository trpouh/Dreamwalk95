import * as THREE from 'three';
import { COLORS, MOON_DIR } from './config';
import { cloudNoiseTexture, moonTexture, radialTexture } from './textures';

/**
 * Sky = three layers that follow the camera:
 *  1. an opaque gradient dome (posterised, like a painted backdrop),
 *  2. the moon disc plus an additive halo,
 *  3. a transparent cloud dome with wind-streaked clouds lit lavender
 *     near the moon, drifting slowly.
 * None of them use fog; the horizon colour equals the fog colour so distant
 * geometry melts into the sky.
 */

const SKY_R = 450;

const domeVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFrag = /* glsl */ `
  uniform vec3 uZenith, uMid, uHorizon, uGlow, uMoonDir;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, -1.0, 1.0);
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.25, h));
    col = mix(col, uZenith, smoothstep(0.25, 0.8, h));
    float m = max(dot(d, uMoonDir), 0.0);
    col += uGlow * (pow(m, 10.0) * 0.35 + pow(m, 60.0) * 0.35);
    // posterise into visible bands for a hand-painted, low-colour look
    col = floor(col * 64.0 + 0.5) / 64.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const cloudFrag = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform vec3 uDark, uLit, uMoonDir;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    if (d.y < 0.0) discard;
    // project onto a flat cloud plane, stretched along the wind direction
    vec2 p = d.xz / (d.y + 0.12);
    vec2 uv = vec2(p.x * 0.09, p.y * 0.32);
    float n = texture2D(uNoise, uv + vec2(uTime * 0.0045, uTime * 0.0008)).r * 0.65
            + texture2D(uNoise, uv * 2.3 + vec2(uTime * 0.008, uTime * 0.0015)).r * 0.35;
    float dens = smoothstep(0.47, 0.72, n);
    dens *= smoothstep(0.0, 0.12, d.y);   // thin out at the horizon
    float m = max(dot(d, uMoonDir), 0.0);
    float lit = pow(m, 6.0) * 0.9 + pow(m, 40.0) * 0.6;
    // edges of the clouds catch more light than their dense cores
    vec3 col = mix(uDark, uLit, clamp(lit * (1.2 - dens * 0.6), 0.0, 1.0));
    gl_FragColor = vec4(col, dens * 0.85);
  }
`;

export interface Sky { group: THREE.Group; update(camera: THREE.Camera, time: number): void }

export function buildSky(): Sky {
  const group = new THREE.Group();
  group.name = 'sky';

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(SKY_R, 32, 16),
    new THREE.ShaderMaterial({
      vertexShader: domeVert,
      fragmentShader: skyFrag,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: COLORS.skyZenith },
        uMid: { value: COLORS.skyMid },
        uHorizon: { value: COLORS.skyHorizon },
        uGlow: { value: COLORS.moonGlow },
        uMoonDir: { value: MOON_DIR },
      },
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;

  // moon halo and disc are sprites placed along MOON_DIR
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialTexture(64, 2.2),
      color: COLORS.moonGlow,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  halo.scale.setScalar(360);
  halo.position.copy(MOON_DIR).multiplyScalar(SKY_R * 0.92);
  halo.renderOrder = 1;

  const moon = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: moonTexture(), transparent: true, depthWrite: false, fog: false }),
  );
  moon.scale.setScalar(105);
  moon.position.copy(MOON_DIR).multiplyScalar(SKY_R * 0.9);
  moon.renderOrder = 2;

  const noise = cloudNoiseTexture();
  const cloudMat = new THREE.ShaderMaterial({
    vertexShader: domeVert,
    fragmentShader: cloudFrag,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uNoise: { value: noise },
      uTime: { value: 0 },
      uDark: { value: COLORS.cloudDark },
      uLit: { value: COLORS.cloudLit },
      uMoonDir: { value: MOON_DIR },
    },
  });
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(SKY_R * 0.8, 32, 12), cloudMat);
  clouds.renderOrder = 3;
  clouds.frustumCulled = false;

  group.add(dome, halo, moon, clouds);

  return {
    group,
    update(camera, time) {
      // keep the sky centred on the viewer so it appears infinitely far away
      group.position.copy(camera.position);
      cloudMat.uniforms.uTime.value = time;
    },
  };
}
