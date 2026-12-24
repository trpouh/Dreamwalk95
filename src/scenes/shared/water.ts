import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { drift } from './particles';
import { splash, stroke } from '../../audio/sfx';
import type { AudioEngine } from '../../audio/engine';
import type { Player } from '../../core/player';

/**
 * Swimmable water at y = 0: a rippling mirror from above, a glowing ceiling
 * from below, light caustics on everything near or under it, and the murk,
 * bubbles and splashes that go with diving in.
 */

export interface WaterOptions {
  size: number;
  /** Water body colour seen from above. */
  deep: THREE.ColorRepresentation;
  /** Multiplies the mirrored image. */
  mirror: THREE.ColorRepresentation;
  /** Light coming through the surface, seen from below. */
  glow: THREE.ColorRepresentation;
  caustic: THREE.ColorRepresentation;
  /** Underwater fog. */
  murk: THREE.ColorRepresentation;
  murkDensity: number;
  /** Things the mirror leaves out: too costly to draw twice, or unwanted in the reflection. */
  unmirrored?: THREE.Object3D[];
}

const time = { value: 0 };

/** Adds animated caustics (and a depth tint) to a material below y = 0. */
export function addCaustics(m: THREE.Material, color: THREE.ColorRepresentation): void {
  const uColor = { value: new THREE.Color(color) };
  m.customProgramCacheKey = () => 'caustics';
  m.onBeforeCompile = (s) => {
    s.uniforms.uWTime = time;
    s.uniforms.uCaustic = uColor;
    s.vertexShader = 'varying vec3 vWorld;\n' + s.vertexShader.replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
      vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    s.fragmentShader = /* glsl */ `
      varying vec3 vWorld;
      uniform float uWTime; uniform vec3 uCaustic;
      float caustic(vec2 uv) {
        vec2 p = mod(uv * 1.6, 6.28318) - 250.0, i = p;
        float c = 1.0, t = uWTime * 0.55;
        for (int n = 0; n < 4; n++) {
          float k = t * (1.0 - 3.5 / float(n + 1));
          i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x));
          c += 1.0 / length(vec2(p.x / (sin(i.x + k) / 0.005), p.y / (cos(i.y + k) / 0.005)));
        }
        c = 1.17 - pow(c / 4.0, 1.4);
        return clamp(pow(abs(c), 8.0), 0.0, 1.0);
      }
    ` + s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
      float wd = -vWorld.y;
      float wk = wd > 0.0 ? exp(-wd * 0.12) : 0.55 * exp(wd * 0.55);
      outgoingLight += uCaustic * caustic(vWorld.xz + vWorld.y * 0.45) * wk * (0.35 + outgoingLight);
      #include <opaque_fragment>`);
  };
}

const shader = {
  name: 'WaterSurface',
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    uTime: { value: 0 }, uDeep: { value: new THREE.Color() }, uMirror: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uFogD: { value: 0 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vProj; varying vec3 vW;
    void main() {
      vProj = textureMatrix * vec4(position, 1.0);
      vW = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uFogD;
    uniform vec3 uDeep, uMirror, uGlow, uFog;
    varying vec4 vProj; varying vec3 vW;
    vec2 wave(vec2 p, vec2 dir, float f, float s) { return dir * cos(dot(p, dir) * f + uTime * s); }
    void main() {
      vec2 p = vW.xz;
      p += 0.35 * vec2(sin(p.y * 0.9 + uTime * 0.5), cos(p.x * 0.8 - uTime * 0.4));
      vec2 g = wave(p, vec2(0.8, 0.6), 1.1, 1.0) + wave(p, vec2(-0.5, 0.86), 1.9, 1.3) * 0.7
             + wave(p, vec2(0.2, -0.98), 3.3, 1.9) * 0.45 + wave(p, vec2(-0.94, -0.34), 5.1, 2.4) * 0.3;
      vec3 toCam = cameraPosition - vW;
      float dist = length(toCam);
      vec3 V = toCam / dist;
      float calm = 1.0 / (1.0 + dist * 0.03);
      vec3 N = normalize(vec3(g.x * 0.12 * calm, 1.0, g.y * 0.12 * calm));
      vec3 c; float a;
      if (cameraPosition.y > vW.y) {
        float F = pow(1.0 - clamp(dot(V, N), 0.0, 1.0), 3.0);
        vec3 m = texture2D(tDiffuse, vProj.xy / vProj.w + g * 0.022 * calm).rgb * uMirror;
        c = mix(uDeep, m, 0.3 + 0.65 * F);
        c += m * m * smoothstep(0.9, 1.9, g.x + g.y) * 0.5;
        a = 0.74 + 0.26 * F;
      } else {
        float up = clamp(-V.y, 0.0, 1.0);
        float r = smoothstep(0.2, 2.0, abs(g.x + g.y));
        c = mix(uFog, uGlow, up * (0.45 + 0.55 * r));
        a = 0.93;
      }
      c = mix(uFog, c, exp(-uFogD * uFogD * dist * dist));
      gl_FragColor = vec4(c, a);
    }
  `,
};

export class Water {
  readonly group = new THREE.Group();
  private mesh: Reflector;
  private bubbles = drift({ count: 260, size: 14, velocity: [0, 0.35, 0], color: 0xd8f0ff, px: 9, opacity: 0.55 });
  private air: { color: THREE.Color; density: number };
  private murk: THREE.Color;
  private wasUnder = false;
  private wasSwimming = false;
  private strokeT = 0;

  /** Takes over `scene.fog` and `scene.background` while the camera is submerged. */
  constructor(private scene: THREE.Scene, private o: WaterOptions, private hideBelow: THREE.Object3D[]) {
    const fog = scene.fog as THREE.FogExp2;
    this.air = { color: fog.color.clone(), density: fog.density };
    this.murk = new THREE.Color(o.murk);
    this.mesh = new Reflector(new THREE.PlaneGeometry(o.size, o.size), { textureWidth: 768, textureHeight: 432, clipBias: 0.002, multisample: 0, shader });
    this.mesh.rotation.x = -Math.PI / 2;
    if (o.unmirrored) {
      const hide = o.unmirrored, mirror = this.mesh.onBeforeRender;
      this.mesh.onBeforeRender = (...args) => {
        const was = hide.map((h) => h.visible);
        hide.forEach((h) => { h.visible = false; });
        mirror.apply(this.mesh, args);
        hide.forEach((h, i) => { h.visible = was[i]; });
      };
    }
    const m = this.mesh.material as THREE.ShaderMaterial;
    m.transparent = true;
    m.side = THREE.DoubleSide;
    m.uniforms.uDeep.value.set(o.deep);
    m.uniforms.uMirror.value.set(o.mirror);
    m.uniforms.uGlow.value.set(o.glow);
    this.bubbles.points.renderOrder = 2;
    this.group.add(this.mesh, this.bubbles.points);
    this.apply(false);
  }

  private apply(under: boolean): void {
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(under ? this.murk : this.air.color);
    fog.density = under ? this.o.murkDensity : this.air.density;
    this.scene.background = fog.color;
    for (const h of this.hideBelow) h.visible = !under;
    this.bubbles.points.visible = under;
    const u = (this.mesh.material as THREE.ShaderMaterial).uniforms;
    u.uFog.value.copy(fog.color);
    u.uFogD.value = fog.density;
  }

  update(dt: number, t: number, camera: THREE.Camera, player: Player, audio: AudioEngine, active: boolean): void {
    time.value = t;
    (this.mesh.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    this.bubbles.update(camera, t);
    if (player.headUnder !== this.wasUnder) {
      this.wasUnder = player.headUnder;
      this.apply(this.wasUnder);
      if (active) splash(audio, this.wasUnder ? 0.5 : 0.35);
    }
    if (player.swimming !== this.wasSwimming) {
      this.wasSwimming = player.swimming;
      if (active) splash(audio, player.swimming ? Math.min(1, 0.35 + Math.abs(player.vel.y) * 0.09) : 0.3);
    }
    this.strokeT -= dt;
    if (active && player.swimming && this.strokeT <= 0 && player.vel.length() > 1.5) {
      this.strokeT = player.vel.length() > 4 ? 0.7 : 1.15;
      stroke(audio, player.headUnder);
    }
  }
}

/** A school of simple fish circling at its own depth. */
export function fishSchool(o: { x: number; y: number; z: number; radius: number; count: number; color: THREE.ColorRepresentation; speed?: number }): { mesh: THREE.InstancedMesh; update(time: number): void } {
  const body = new THREE.BufferGeometry();
  // a flat diamond with a tail, nose toward +z
  body.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.3, 0, 0.12, 0, 0, 0, -0.2, 0, 0, 0.3, 0, 0, -0.2, 0, -0.12, 0, 0, 0, -0.15, 0, 0.12, -0.34, 0, -0.12, -0.34,
  ], 3));
  const mesh = new THREE.InstancedMesh(body, new THREE.MeshBasicMaterial({ color: o.color, side: THREE.DoubleSide }), o.count);
  mesh.frustumCulled = false;
  const d = new THREE.Object3D();
  return {
    mesh,
    update(t) {
      for (let i = 0; i < o.count; i++) {
        const s = Math.sin(i * 12.99) * 0.5 + 0.5, q = Math.sin(i * 78.2) * 0.5 + 0.5;
        const a = t * (o.speed ?? 0.25) * (0.85 + q * 0.3) + (i / o.count) * 2.6;
        const r = o.radius * (0.75 + s * 0.4);
        d.position.set(o.x + Math.cos(a) * r, o.y + Math.sin(t * 0.6 + i) * 0.25 + (q - 0.5) * 1.4, o.z + Math.sin(a) * r);
        d.rotation.y = -a + Math.sin(t * 9 + i * 2) * 0.18;
        d.scale.setScalar(0.8 + s * 0.9);
        d.updateMatrix();
        mesh.setMatrixAt(i, d.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
