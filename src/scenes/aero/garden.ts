import * as THREE from 'three';
import { fbm, rng } from '../../core/noise';
import { LAYOUT_GLSL, DECK } from './layout';
import { SKY_GLSL, shared } from './materials';

/** Everything that grows: leaf-card bushes and trees, and grass that follows the camera. */

/* ---------------- foliage ---------------- */

/** Leaves on transparent ground: `broad` hedge leaves or fine feathery ones. `dense` fills a whole opaque tile instead. */
function sprig(broad: boolean, dense = false): THREE.CanvasTexture {
  const n = 256, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const r = rng(broad ? 5 : 6);
  const count = dense ? (broad ? 420 : 900) : broad ? 26 : 74;
  if (dense) { g.fillStyle = '#1d6a14'; g.fillRect(0, 0, n, n); }
  for (let i = 0; i < count; i++) {
    const k = i / count; // back to front: dark to light
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * n * (broad ? 0.3 : 0.29) * (1.1 - k * 0.4);
    const px = dense ? r() * n : n / 2 + Math.cos(a) * d, py = dense ? r() * n : n / 2 + Math.sin(a) * d;
    const len = n * (dense ? 0.6 : 1) * (broad ? 0.2 + r() * 0.06 : 0.17 + r() * 0.08), w = len * (broad ? 0.3 : 0.12);
    g.save();
    g.translate(px, py);
    g.rotate(a + (r() - 0.5) * 1.3);
    const v = 0.62 + k * 0.38;
    const fill = g.createLinearGradient(-len / 2, 0, len / 2, 0);
    fill.addColorStop(0, `rgb(${70 * v},${165 * v},${40 * v})`);
    fill.addColorStop(1, `rgb(${190 * v},${255 * v},${95 * v})`);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(-len / 2, 0);
    g.quadraticCurveTo(0, -w * 1.5, len / 2, 0);
    g.quadraticCurveTo(0, w * 1.5, -len / 2, 0);
    g.fill();
    if (broad) {
      // glossy upper half and a pale midrib
      g.fillStyle = `rgba(245,255,215,${0.32 * v})`;
      g.beginPath();
      g.moveTo(-len * 0.38, -w * 0.12);
      g.quadraticCurveTo(0, -w * 1.25, len * 0.42, -w * 0.05);
      g.quadraticCurveTo(0, -w * 0.45, -len * 0.38, -w * 0.12);
      g.fill();
      g.strokeStyle = `rgba(225,255,160,${0.6 * v})`;
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(-len / 2, 0); g.lineTo(len / 2, 0); g.stroke();
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export interface Blob {
  x: number; y: number; z: number;
  /** Radii. */
  rx: number; ry: number; rz: number;
  cards: number;
  /** Size of one sprig, metres. */
  size: number;
  /** 0 = blue-green, 1 = yellow-green. */
  warm?: number;
}

const LIGHT = new THREE.Vector3(-0.25, 0.85, 0.35).normalize();

/** Covers ellipsoids with leaf cards, shaded as if the whole blob were one round shape. */
export function foliage(blobs: Blob[], broad: boolean, seed: number): THREE.Group {
  const group = new THREE.Group();
  const total = blobs.reduce((s, b) => s + b.cards, 0);
  const mat = new THREE.MeshBasicMaterial({ map: sprig(broad), alphaTest: 0.42, side: THREE.DoubleSide });
  mat.alphaToCoverage = true;
  mat.customProgramCacheKey = () => 'aero-leaves';
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.uTime;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      vec3 at = instanceMatrix[3].xyz;
      transformed.xy += vec2(sin(uTime * 1.7 + at.x * 0.6 + at.y), cos(uTime * 1.3 + at.z * 0.7)) * 0.05;`);
  };
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, total);
  // the leafy inside that shows between the cards, darker toward the ground
  const inner = sprig(broad, true);
  inner.repeat.set(broad ? 5 : 4, broad ? 3 : 2);
  const ball = new THREE.SphereGeometry(1, 20, 14), shade = new Float32Array(ball.attributes.position.count * 3);
  for (let v = 0; v < shade.length / 3; v++) { const k = 0.62 + 0.24 * ball.attributes.position.getY(v); shade.set([k * 0.8, k, k * 0.8], v * 3); }
  ball.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const core = new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial({ map: inner, vertexColors: true }), blobs.length);
  const r = rng(seed), o = new THREE.Object3D(), dir = new THREE.Vector3(), face = new THREE.Vector3(), col = new THREE.Color();
  const front = new THREE.Vector3(0, 0, 1), roll = new THREE.Quaternion();
  let i = 0;
  blobs.forEach((b, bi) => {
    o.position.set(b.x, b.y, b.z);
    o.quaternion.identity();
    o.scale.set(b.rx * 0.8, b.ry * 0.8, b.rz * 0.8);
    o.updateMatrix();
    core.setMatrixAt(bi, o.matrix);
    for (let k = 0; k < b.cards; k++, i++) {
      const y = 1 - 1.85 * r(), a = r() * Math.PI * 2, q = Math.sqrt(Math.max(0, 1 - y * y));
      dir.set(Math.cos(a) * q, y, Math.sin(a) * q);
      // lumps, so the outline isn't a perfect egg
      const lump = fbm(dir.x * 2.2 + dir.y + b.x + 90, dir.z * 2.2 + dir.y * 1.7 + b.z + 190, 3, seed);
      const depth = r(), out = (0.72 + lump * 0.42) * (0.84 + depth * 0.2);
      o.position.set(b.x + dir.x * b.rx * out, b.y + dir.y * b.ry * out, b.z + dir.z * b.rz * out);
      face.set(r() - 0.5, r() - 0.3, r() - 0.5).multiplyScalar(1.1).add(dir).normalize();
      o.quaternion.setFromUnitVectors(front, face).multiply(roll.setFromAxisAngle(front, r() * Math.PI * 2));
      o.scale.setScalar(b.size * (0.75 + r() * 0.6));
      o.updateMatrix();
      cards.setMatrixAt(i, o.matrix);
      const light = (0.8 + 0.42 * Math.max(-0.7, dir.dot(LIGHT))) * (0.66 + depth * 0.42) * (0.74 + lump * 0.6);
      const warm = (b.warm ?? 0.5) * (0.5 + light * 0.6);
      col.setRGB(light * (0.55 + warm * 0.75 * Math.min(1, light)), light * 1.2, light * (0.95 - warm * 0.55));
      cards.setColorAt(i, col);
    }
  });
  group.add(core, cards);
  return group;
}

/** Soft round shadows on the lawn under each blob. */
export function shadows(blobs: Blob[], y: number): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [];
  for (const b of blobs) {
    const w = b.rx * 1.45, d = b.rz * 1.45;
    // pulled toward the viewer's side: the sun stands behind the city
    const z = b.z + b.rz * 0.3;
    for (const [u, v] of [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]]) { pos.push(b.x + u * w, y, z + v * d); uv.push(u, v); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vQ; void main() { vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vQ; void main() { gl_FragColor = vec4(0.01, 0.20, 0.12, 0.5 * (1.0 - smoothstep(0.35, 1.0, length(vQ)))); }',
  }));
  m.renderOrder = 1;
  return m;
}

/* ---------------- grass ---------------- */

/**
 * A square of real grass blades that travels with the camera: tufts wrap
 * round to the far side as you walk, and vanish wherever there is no lawn.
 */
export function grass(count = 30000, size = 44): { mesh: THREE.Mesh; update(camera: THREE.Camera): void } {
  const r = rng(12), pos: number[] = [], h: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI, x = (r() - 0.5) * 0.22, z = (r() - 0.5) * 0.22;
    const tall = 0.13 + r() * 0.14, w = 0.012 + r() * 0.007, lx = (r() - 0.5) * 0.16, lz = (r() - 0.5) * 0.16;
    const cx = Math.cos(a) * w, cz = Math.sin(a) * w;
    const v = [[x - cx, 0, z - cz, 0], [x + cx, 0, z + cz, 0], [x - cx * 0.7 + lx * 0.35, tall * 0.55, z - cz * 0.7 + lz * 0.35, 0.55], [x + cx * 0.7 + lx * 0.35, tall * 0.55, z + cz * 0.7 + lz * 0.35, 0.55], [x + lx, tall, z + lz, 1]];
    for (const k of [0, 1, 2, 2, 1, 3, 2, 3, 4]) { pos.push(v[k][0], v[k][1], v[k][2]); h.push(v[k][3]); }
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aH', new THREE.Float32BufferAttribute(h, 1));
  geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(count * 3).map((_, i) => (i % 3 === 2 ? r() : r() * size)), 3));
  const uCam = { value: new THREE.Vector2() };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared, uCam },
    vertexShader: /* glsl */ `
      attribute float aH; attribute vec3 aAt;
      uniform vec2 uCam;
      varying vec3 vC;
      ${SKY_GLSL}
      ${LAYOUT_GLSL}
      void main() {
        const float S = ${size.toFixed(1)};
        vec2 at = uCam + mod(aAt.xy - uCam, S) - S * 0.5;
        vec2 q = at - POOL;
        float r = length(q);
        float grow = step(pavedEdge(atan(q.y, q.x)) + 0.12, r) * step(r, 66.0);
        grow *= 1.0 - smoothstep(S * 0.34, S * 0.5, length(at - uCam));
        float patchy = n2(at * 0.045);
        float turn = aAt.z * 6.28318, s = sin(turn), c = cos(turn);
        vec3 p = position * grow * (0.65 + 0.6 * aAt.z + 0.5 * patchy);
        p.xz = mat2(c, s, -s, c) * p.xz;
        float gust = n2(at * 0.02 + vec2(uTime * 0.035, uTime * 0.02));
        p.xz += vec2(0.8, 0.5) * aH * aH * grow * ((gust - 0.45) * 0.3 + sin(uTime * 2.6 + at.x * 1.7 + at.y) * 0.014);
        vC = mix(vec3(0.10, 0.42, 0.06), vec3(0.58, 0.95, 0.20), aH * (0.6 + 0.4 * patchy)) * (0.86 + 0.26 * aAt.z);
        vC += vec3(0.16, 0.14, 0.05) * aH * smoothstep(0.5, 0.75, gust);
        gl_Position = projectionMatrix * viewMatrix * vec4(p.x + at.x, p.y + ${DECK.toFixed(2)}, p.z + at.y, 1.0);
      }`,
    fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }',
  }));
  mesh.frustumCulled = false;
  return { mesh, update(camera) { uCam.value.set(camera.position.x, camera.position.z); } };
}
