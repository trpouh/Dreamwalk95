import * as THREE from 'three';
import { cloudTexture, wispTexture } from './textures';
import { rng } from '../../core/noise';

/** Cloud Keys palette: deep cobalt / ultramarine, cool cloud whites. */
export const CK = {
  zenith: new THREE.Color(0x050c4a),
  mid: new THREE.Color(0x1230b4),
  horizon: new THREE.Color(0x4a6ae0),
  below: new THREE.Color(0x2a46b8),
  fog: new THREE.Color(0x3a58d0),
  farTint: new THREE.Color(0xc8d0ff),
};

const domeVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Deep ultramarine overhead, saturated cobalt mid-sky, lighter cobalt haze at the horizon. */
const skyFrag = /* glsl */ `
  uniform vec3 uZenith, uMid, uHorizon, uBelow;
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    float y = vDir.y;
    vec3 c = y > 0.0
      ? mix(mix(uHorizon, uMid, smoothstep(0.0, 0.22, y)), uZenith, smoothstep(0.18, 0.85, y))
      : mix(uHorizon, uBelow, smoothstep(0.0, -0.35, y));
    // faint airbrush mottling
    c *= 0.975 + 0.05 * hash(floor(vDir.xz * 400.0 + vDir.y * 211.0));
    gl_FragColor = vec4(c, 1.0);
  }
`;

export function skyDome(radius: number): THREE.Mesh {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 32, 16),
    new THREE.ShaderMaterial({
      vertexShader: domeVert,
      fragmentShader: skyFrag,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: CK.zenith }, uMid: { value: CK.mid },
        uHorizon: { value: CK.horizon }, uBelow: { value: CK.below },
      },
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  return dome;
}

export interface CloudSky { group: THREE.Group; textures: THREE.Texture[]; update(camera: THREE.Camera, dt: number, time: number): void }

/** Where the keys are, so clouds can be placed around (not inside) them. */
export interface CloudLayout {
  keys: { x: number; y: number; z: number; s: number }[];
  center: THREE.Vector3;
  radius: number;
  minY: number;
  maxY: number;
}

/**
 * Sky dome + billboard clouds at every height:
 *  - a cloud sea well below the lowest keys (you look down into it),
 *  - small banks floating between the platform levels (never inside a key),
 *  - mid-distance banks and a far ring beyond the fog,
 *  - thin streaky wisps mixed in at all levels.
 * Size and opacity vary per sprite. Outer layers slowly orbit the route's
 * centre; the clouds between the levels only bob, so they never drift into
 * the keys.
 */
export function buildCloudSky(L: CloudLayout): CloudSky {
  const group = new THREE.Group();
  const dome = skyDome(1300);
  const puffs = Array.from({ length: 6 }, (_, i) => cloudTexture(101 + i * 37));
  const wisps = Array.from({ length: 3 }, (_, i) => wispTexture(501 + i * 13));
  const r = rng(4242);
  const rand = (a: number, b: number) => a + (b - a) * r();
  const layers: { g: THREE.Group; speed: number; sprites: THREE.Sprite[] }[] = [];

  /** Too close to any key (in 3D, allowing for the sprite's size)? */
  const blocked = (x: number, y: number, z: number, size: number) =>
    L.keys.some((k) => Math.hypot(k.x - x, (k.y - y) * 1.6, k.z - z) < 7 * k.s + size * 0.42);

  interface Spec {
    count: number; r: [number, number]; y: [number, number]; size: [number, number];
    opacity: [number, number]; speed: number; fog: boolean; wisp?: number; tint?: THREE.Color; check?: boolean;
  }
  const layer = (o: Spec) => {
    const g = new THREE.Group();
    g.position.set(L.center.x, 0, L.center.z);
    const sprites: THREE.Sprite[] = [];
    let tries = 0;
    while (sprites.length < o.count && tries++ < o.count * 30) {
      const a = r() * Math.PI * 2;
      const rad = o.r[0] + (o.r[1] - o.r[0]) * Math.sqrt(r());
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad, y = rand(o.y[0], o.y[1]);
      const isWisp = r() < (o.wisp ?? 0);
      const sc = rand(o.size[0], o.size[1]) * (isWisp ? 1.6 : 1);
      if (o.check && blocked(x + L.center.x, y, z + L.center.z, sc)) continue;
      const mat = new THREE.SpriteMaterial({
        map: isWisp ? wisps[Math.floor(r() * wisps.length)] : puffs[Math.floor(r() * puffs.length)],
        transparent: true,
        depthWrite: false,
        fog: o.fog,
        color: o.tint ?? 0xffffff,
        opacity: rand(o.opacity[0], o.opacity[1]),
      });
      const s = new THREE.Sprite(mat);
      // clouds draw before the glass hand (renderOrder 50/51) and never write depth,
      // so a hand that is nearer than a cloud is always drawn over it
      s.renderOrder = 1;
      s.position.set(x, y, z);
      s.scale.set(sc, sc * (isWisp ? 0.22 : rand(0.6, 0.8)), 1);
      s.userData.baseY = y;
      s.userData.phase = r() * 10;
      sprites.push(s);
      g.add(s);
    }
    layers.push({ g, speed: o.speed, sprites });
    group.add(g);
  };

  const R = L.radius;
  // far ring, beyond the fog
  layer({ count: 30, r: [650, 950], y: [-220, 240], size: [260, 540], opacity: [0.8, 1], speed: 0.002, fog: false, tint: CK.farTint, wisp: 0.25 });
  // mid-distance banks around the route
  layer({ count: 34, r: [R + 50, R + 380], y: [L.minY - 70, L.maxY + 110], size: [70, 220], opacity: [0.7, 1], speed: 0.004, fog: true, wisp: 0.25 });
  // between the platform levels: smaller, softer, kept clear of the keys
  layer({ count: 34, r: [6, R + 30], y: [L.minY - 12, L.maxY + 22], size: [10, 34], opacity: [0.35, 0.8], speed: 0, fog: true, wisp: 0.35, check: true });
  // cloud sea below the lowest keys
  layer({ count: 70, r: [0, R + 420], y: [L.minY - 70, L.minY - 26], size: [80, 260], opacity: [0.75, 1], speed: 0.003, fog: true, wisp: 0.1 });

  group.add(dome);
  return {
    group,
    textures: puffs,
    update(camera, dt, time) {
      dome.position.copy(camera.position);
      for (const l of layers) {
        l.g.rotation.y += l.speed * dt;
        for (const s of l.sprites) s.position.y = s.userData.baseY + Math.sin(time * 0.05 + s.userData.phase) * (l.speed ? 2 : 0.6);
      }
    },
  };
}
