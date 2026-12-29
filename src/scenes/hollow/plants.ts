import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../../core/noise';
import plan from './plan.json';
import { COMMON, CUSHION, shared } from './shading';

/** Firs with drawn boughs, and the fuzz of moss and fern around the player. */

/** Two boughs side by side: stem at the left edge, twigs and drooping needles. R = shade, G = tip light. */
function boughTexture(): THREE.CanvasTexture {
  const w = 1024, h = 1024, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!, r = rng(77);
  g.lineCap = 'round';
  const needles = (x0: number, y0: number, x1: number, y1: number, len: number, light: number) => {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), n = Math.ceil(l / 2.1), ang = Math.atan2(dy, dx);
    for (let i = 0; i < n; i++) {
      const t = i / n, x = x0 + dx * t, y = y0 + dy * t;
      for (const s of [-1, 1]) {
        const a = ang + s * (0.75 + r() * 0.5), q = len * (0.6 + r() * 0.6) * (1 - t * 0.45);
        const v = Math.floor(70 + 120 * light * (0.4 + t * 0.6) + r() * 50);
        g.strokeStyle = `rgb(${v},${Math.floor(t * 255)},0)`;
        g.lineWidth = 1.5 + r();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q + q * 0.35); g.stroke();
      }
    }
  };
  for (let k = 0; k < 2; k++) {
    const oy = k * 512 + 200, L = 990;
    const at = (t: number) => [8 + L * t, oy + Math.sin(t * 2.4) * 18 + t * t * 46] as const;
    // twigs, longest near the middle, hanging down more than up
    for (let i = 0; i < 46; i++) {
      const t = 0.05 + 0.93 * (i / 46) + (r() - 0.5) * 0.02, [x, y] = at(t);
      const s = i % 2 ? 1 : -1, q = (0.25 + Math.sin(Math.min(1, t * 1.25) * Math.PI) * 0.75) * (s > 0 ? 205 : 135) * (0.65 + r() * 0.5);
      const a = s > 0 ? 0.85 + r() * 0.45 : -0.55 - r() * 0.35;
      const ex = x + Math.cos(a) * q * 0.85, ey = y + Math.sin(a) * q;
      g.strokeStyle = 'rgb(46,0,0)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
      needles(x, y, ex, ey, 19, s > 0 ? 0.55 : 1);
      for (let j = 1; j < 4; j++) {
        const u = j / 4, bx = x + (ex - x) * u, by = y + (ey - y) * u, b = a + (j % 2 ? 0.7 : -0.6), z = q * 0.36 * (1 - u * 0.4);
        needles(bx, by, bx + Math.cos(b) * z, by + Math.sin(b) * z, 15, s > 0 ? 0.5 : 0.9);
      }
    }
    g.strokeStyle = 'rgb(40,0,0)'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(...at(0));
    for (let t = 0; t <= 1; t += 0.05) g.lineTo(...at(t));
    g.stroke();
    needles(...at(0.75), ...at(1), 22, 1);
  }
  return finish(c);
}

/** Four tufts: two of moss, a fern, dry stems with seed heads. */
function tuftTexture(): THREE.CanvasTexture {
  const n = 512, c = document.createElement('canvas');
  c.width = n * 2; c.height = n / 2;
  const g = c.getContext('2d')!, r = rng(5);
  g.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    const x0 = k * 256 + 128, y0 = 256;
    if (k < 2) {
      for (let i = 0; i < 170; i++) {
        const x = x0 + (r() + r() - 1) * 108, H = (70 + r() * 95) * (1 - Math.abs(x - x0) / 150), lean = (x - x0) * 0.35 + (r() - 0.5) * 30;
        for (let t = 0; t < 1; t += 0.09) {
          const px = x + lean * t * t, py = y0 - H * t, q = 9 * (1 - t * 0.5), v = 60 + 150 * t + r() * 40;
          g.strokeStyle = `rgb(${v | 0},${(t * 255) | 0},0)`; g.lineWidth = 2.2;
          for (const s of [-1, 1]) { g.beginPath(); g.moveTo(px, py); g.lineTo(px + s * q, py - q * 0.8); g.stroke(); }
        }
      }
    } else if (k === 2) {
      for (let f = 0; f < 6; f++) {
        const a = -1.57 + (f - 2.5) * 0.4, L = 150 + r() * 65;
        for (let t = 0.08; t < 1; t += 0.03) {
          const b = a + (f - 2.5) * 0.28 * t, px = x0 + Math.cos(b) * L * t, py = y0 + Math.sin(b) * L * t, q = 30 * Math.sin(Math.min(1, t * 1.1 + 0.1) * 3.0) + 3;
          g.strokeStyle = `rgb(${(80 + 110 * t) | 0},${(t * 220) | 0},0)`; g.lineWidth = 2.6;
          for (const s of [-1, 1]) { g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(b + s * 1.15) * q, py + Math.sin(b + s * 1.15) * q); g.stroke(); }
        }
      }
    } else {
      for (let i = 0; i < 15; i++) {
        const x = x0 + (r() - 0.5) * 90, H = 90 + r() * 140, l = (r() - 0.5) * 60;
        g.strokeStyle = 'rgb(120,120,0)'; g.lineWidth = 1.8;
        g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + l * 0.2, y0 - H * 0.6, x + l, y0 - H); g.stroke();
        g.fillStyle = 'rgb(230,255,120)';
        g.beginPath(); g.arc(x + l, y0 - H, 2.5 + r() * 3, 0, 7); g.fill();
      }
    }
  }
  return finish(c);
}

function finish(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Keeps thin needles from vanishing as they shrink. */
const ALPHA = /* glsl */ `
  float cut(float al, vec2 uv, vec2 size) {
    vec2 dx = dFdx(uv * size), dy = dFdy(uv * size);
    al *= 1.0 + max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))) * 0.36;
    return (al - 0.45) / max(fwidth(al), 0.0001) + 0.5;
  }
`;

/** One fir of height 1: a trunk and boughs in loose whorls. */
function firGeometry(seed: number, whorls: number, per: number): THREE.BufferGeometry {
  const r = rng(seed), pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  const quad = (o: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3, L: number, W: number, droop: number, row: number) => {
    const b = pos.length / 3, seg = 4, up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, c = o.clone().addScaledVector(dir, L * t).addScaledVector(up, -droop * t * t * L + 0.12 * L * t);
      for (const s of [0, 1]) {
        const p = c.clone().addScaledVector(side, (s ? -0.60 : 0.40) * W);
        pos.push(p.x, p.y, p.z);
        uv.push(t, 1 - (row + s) * 0.5);
        const n = new THREE.Vector3(p.x, 0, p.z).normalize().multiplyScalar(0.75).addScaledVector(up, 0.65).normalize();
        nor.push(n.x, n.y, n.z);
      }
      if (i) idx.push(b + i * 2 - 2, b + i * 2 - 1, b + i * 2, b + i * 2, b + i * 2 - 1, b + i * 2 + 1);
    }
  };
  for (let k = 0; k < whorls; k++) {
    const t = k / (whorls - 1), y = 0.13 + 0.85 * t ** 0.92;
    const reach = (0.165 * (1 - t) ** 0.72 + 0.012) * (0.6 + r() * 0.75);
    const n = Math.max(3, Math.round(per * (1 - t * 0.45)));
    const a0 = r() * 7;
    for (let i = 0; i < n; i++) {
      if (t < 0.25 && r() < 0.3) continue;
      const a = a0 + (i / n) * 6.283 + (r() - 0.5) * 0.7, L = reach * (0.65 + r() * 0.6);
      const dir = new THREE.Vector3(Math.cos(a), -0.05 - 0.22 * (1 - t) + r() * 0.12, Math.sin(a)).normalize();
      const flat = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), tilt = (r() - 0.5) * 1.5 + (i % 2 ? 0.7 : -0.7);
      const side = flat.multiplyScalar(Math.cos(tilt)).add(new THREE.Vector3(0, Math.abs(Math.sin(tilt)) + 0.25, 0)).normalize();
      quad(new THREE.Vector3(0, y + (r() - 0.5) * 0.02, 0), dir, side, L, L * 0.62, 0.32 * (1 - t) + 0.05, r() < 0.5 ? 0 : 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const trunk = new THREE.CylinderGeometry(0.002, 0.0165, 1, 9, 6, true).translate(0, 0.5, 0);
  // the trunk is told apart by uv.x > 2
  const tu = trunk.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < tu.count; i++) tu.setX(i, tu.getX(i) + 3);
  return mergeGeometries([g, trunk])!;
}

export function buildFirs(): THREE.Group {
  const map = boughTexture(), group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, alphaToCoverage: true, defines: { FOGGY: '1.6' }, uniforms: { ...shared, uMap: { value: map } },
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec3 vW, vN; varying vec2 vU; varying float vIn;
      void main() {
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float ph = instanceMatrix[3].x * 0.7 + position.y * 9.0;
        if (uv.x < 2.0) w.xyz += vec3(sin(uTime * 0.7 + ph), 0.5 * sin(uTime * 1.1 + ph * 1.7), cos(uTime * 0.6 + ph)) * uv.x * 0.09;
        vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vU = uv;
        vIn = clamp(length(position.xz) / (0.17 * pow(1.02 - position.y, 0.72) + 0.012), 0.0, 1.0);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON} ${ALPHA}
      uniform sampler2D uMap; varying vec3 vW, vN; varying vec2 vU; varying float vIn;
      void main() {
        vec3 n = normalize(vN), a; float al = 1.0, tip = 0.0;
        if (vU.x > 2.0) {
          float st = texture2D(uDetail, vec2(vU.x * 0.7, vW.y * 0.03)).g;
          a = mix(vec3(0.060, 0.052, 0.042), vec3(0.012), st);
        } else {
          vec4 m = texture2D(uMap, vU);
          al = cut(m.a, vU, vec2(1024.0));
          if (al < 0.05) discard;
          tip = m.g;
          a = mix(vec3(0.010, 0.017, 0.012), vec3(0.052, 0.078, 0.046), m.r * m.r) * (0.35 + 0.9 * vIn * vIn);
        }
        float open = 0.35 + 0.65 * smoothstep(0.0, 30.0, vW.y);
        vec3 v = normalize(vW - cameraPosition);
        // light from the fog behind leaks through the tips
        float back = pow(max(dot(v, normalize(vec3(-0.12, 0.35, -0.93))), 0.0), 3.0);
        vec3 c = a * (SKYLIGHT * open * (0.55 + 0.6 * max(n.y, 0.0) + 0.5 * max(dot(n, vec3(-0.18, 0.5, -0.8)), 0.0) + back * tip * 1.3) + lampLight(vW, n) + MYCEL * woken(vW) * 0.10);
        gl_FragColor = vec4(develop(addFog(c, vW)), clamp(al, 0.0, 1.0));
      }`,
  });
  const trees = plan.trees as number[][], m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  for (const near of [true, false]) for (let v = 0; v < 3; v++) {
    const list = trees.filter((t) => t[5] === v && (Math.hypot(t[0], t[2]) < 75) === near);
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(firGeometry(40 + v, near ? 58 : 34, near ? 9 : 7), mat, list.length);
    list.forEach((t, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(t[0], t[1], t[2]), q.setFromAxisAngle(Y, t[4]), new THREE.Vector3(t[3], t[3], t[3]))));
    mesh.computeBoundingSphere();
    mesh.renderOrder = 2;
    group.add(mesh);
  }
  return group;
}

/** Moss fuzz, ferns and dry stems on a grid that follows the player. */
export function buildTufts(ground: THREE.Mesh): { mesh: THREE.InstancedMesh; update(x: number, z: number): void } {
  const SIDE = 116, CELL = 0.27, count = SIDE * SIDE;
  const a = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0), g = mergeGeometries([a, a.clone().rotateY(Math.PI / 2)])!;
  const info = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  g.setAttribute('info', info);
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { ...shared, uMap: { value: tuftTexture() } },
    vertexShader: /* glsl */ `
      uniform float uTime; attribute vec4 info; varying vec3 vW; varying vec2 vU; varying vec4 vI; varying float vH;
      void main() {
        vec4 w = instanceMatrix * vec4(position, 1.0);
        w.xz += vec2(sin(uTime * 1.3 + w.x * 2.0), cos(uTime * 1.1 + w.z * 2.0)) * 0.02 * position.y * step(1.5, info.x);
        vW = w.xyz; vH = position.y; vI = info; vU = vec2((uv.x + info.x) * 0.25, uv.y);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON} ${CUSHION} ${ALPHA}
      uniform sampler2D uMap; varying vec3 vW; varying vec2 vU; varying vec4 vI; varying float vH;
      void main() {
        vec4 m = texture2D(uMap, vU);
        float al = cut(m.a, vU, vec2(1024.0, 256.0));
        if (al < 0.05) discard;
        vec4 big = texture2D(uDetail, vW.xz * 0.027);
        vec3 a = mix(vI.x < 1.5 ? vec3(0.034, 0.044, 0.012) : vec3(0.018, 0.028, 0.011), vI.x < 1.5 ? vec3(0.088, 0.104, 0.017) : vI.x < 2.5 ? vec3(0.135, 0.185, 0.065) : vec3(0.22, 0.21, 0.13), m.r * (0.55 + 0.45 * vH));
        a = mix(a, a * vec3(1.5, 1.25, 1.0), smoothstep(0.52, 0.72, big.a) * step(vI.x, 1.5));
        vec3 l = vec3(vI.y * smoothstep(0.05, 0.95, vI.y), vI.z, 0.0);
        // those down in the gaps are in the dark too
        if (vI.x < 1.5) a *= mix(0.06, 0.85, smoothstep(0.1, 0.9, cushion(vW.xz)));
        vec3 c = a * (SKYLIGHT * l.x * (0.45 + 0.75 * vH) + AMBER * l.y * 2.6 + lampLight(vW, vec3(0.0, 1.0, 0.0)) * (0.5 + 0.5 * vH) + MYCEL * woken(vW) * 0.12);
        gl_FragColor = vec4(develop(addFog(c, vW)), clamp(al, 0.0, 1.0));
      }`,
  });
  const mesh = new THREE.InstancedMesh(g, mat, count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;

  // exact heights and light come from the ground mesh itself, resampled once
  const { x: X0, z: Z0, w: W, h: H } = plan.ground, RES = 4;
  const gw = W * RES, gh = H * RES, top = new Float32Array(gw * gh).fill(-99), sky = new Float32Array(gw * gh), warm = new Float32Array(gw * gh);
  const p = ground.geometry.attributes.position, col = ground.geometry.attributes.color, v3 = new THREE.Vector3();
  ground.updateWorldMatrix(true, false);
  for (let i = 0; i < p.count; i++) {
    v3.fromBufferAttribute(p, i).applyMatrix4(ground.matrixWorld);
    const a = Math.round((v3.x - X0) * RES), b = Math.round((v3.z - Z0) * RES);
    if (a < 0 || b < 0 || a >= gw || b >= gh) continue;
    const k = b * gw + a;
    top[k] = v3.y; sky[k] = col.getX(i) ** 2 * plan.range[0]; warm[k] = col.getY(i) ** 2 * plan.range[1];
  }
  const find = (x: number, z: number): number => {
    const a = Math.round((x - X0) * RES), b = Math.round((z - Z0) * RES);
    for (let r = 0; r < 3; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const u = a + i, w = b + j;
      if (u >= 0 && w >= 0 && u < gw && w < gh && top[w * gw + u] > -90) return w * gw + u;
    }
    return -1;
  };

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), sc = new THREE.Vector3();
  const hash = (a: number, b: number, k: number) => { const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const bare = (x: number, z: number) => plan.stones.some((s) => Math.hypot(x - s[0], z - s[1]) < s[2] + 0.1)
    || Object.values(plan.shrooms).some((s, i) => Math.hypot(x - s[0], z - s[2]) < (i === 2 ? 9 : s[5]) + 0.4);
  let cx = NaN, cz = NaN;
  const put = (i: number, a: number, b: number) => {
    const x = (a + hash(a, b, 1)) * CELL, z = (b + hash(a, b, 2)) * CELL, k = find(x, z), kind = hash(a, b, 3);
    const type = kind > 0.988 ? 2 : kind > 0.975 ? 3 : kind > 0.5 ? 1 : 0;
    const dark = k < 0 ? 1 : sky[k] < 0.35 ? 0.6 : 1;
    const size = k < 0 || bare(x, z) ? 0 : (type < 2 ? 0.06 + 0.06 * hash(a, b, 4) : type === 2 ? 0.2 + 0.25 * hash(a, b, 4) : 0.22 + 0.2 * hash(a, b, 4)) * dark;
    at.set(x, k < 0 ? -99 : top[k] - 0.05, z);
    sc.set(size * (type < 2 ? 1.7 : 1.2), size, size * (type < 2 ? 1.7 : 1.2));
    mesh.setMatrixAt(i, m.compose(at, q.setFromAxisAngle(Y, hash(a, b, 5) * 6.28), sc));
    info.setXYZW(i, type, k < 0 ? 0 : sky[k], k < 0 ? 0 : warm[k], 0);
  };
  return {
    mesh,
    update(x, z) {
      const nx = Math.round(x / CELL / 4) * 4, nz = Math.round(z / CELL / 4) * 4;
      if (nx === cx && nz === cz) return;
      const all = Number.isNaN(cx) || Math.abs(nx - cx) >= SIDE || Math.abs(nz - cz) >= SIDE;
      const lo = -SIDE / 2, wrap = (v: number) => ((v % SIDE) + SIDE) % SIDE;
      for (let b = nz + lo; b < nz - lo; b++) for (let a = nx + lo; a < nx - lo; a++) {
        // cells keep their slot, so only those that came into range are placed
        if (!all && a >= cx + lo && a < cx - lo && b >= cz + lo && b < cz - lo) continue;
        put(wrap(b) * SIDE + wrap(a), a, b);
      }
      cx = nx; cz = nz;
      mesh.instanceMatrix.needsUpdate = info.needsUpdate = true;
    },
  };
}
