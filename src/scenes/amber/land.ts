import * as THREE from 'three';
import { fbm, rng } from '../../core/noise';
import type { PlayerWorld } from '../../core/player';
import type { Kit } from '../shared/kit';
import { GROUND, HALF, STONES, TOWER, doorAt, ground } from './layout';
import { COMMON, HEIGHT_GLSL, U, mesh } from './look';

/** The island: hills, grass and sea, and the places of what was made in Blender (tools/amber/land.py): the tower, the singing stones, trees. */

interface Post { x: number; z: number; r: number; top: number }

export class Land implements PlayerWorld {
  readonly posts: Post[] = [];
  groundHeight(x: number, z: number, feetY: number): number {
    const d = Math.hypot(x - TOWER.x, z - TOWER.z);
    if (feetY > TOWER.top - 6 && d < TOWER.rTop + 1.2) return d > TOWER.rTop - 1.6 ? TOWER.top + 0.7 : TOWER.top;
    return ground(x, z);
  }
  waterLevel(): number { return 0; }
  resolve(p: THREE.Vector2, radius: number, feetY: number): void {
    const push = (x: number, z: number, r: number) => {
      const dx = p.x - x, dz = p.y - z, d = Math.hypot(dx, dz) || 1e-3;
      if (d < r + radius) { p.x = x + (dx / d) * (r + radius); p.y = z + (dz / d) * (r + radius); }
    };
    if (feetY < TOWER.top - 6) push(TOWER.x, TOWER.z, TOWER.r + 0.8 - (TOWER.r - TOWER.rTop) * Math.max(0, (feetY - 20) / 300));
    for (const o of this.posts) if (feetY < o.top) push(o.x, o.z, o.r);
    const far = Math.hypot(p.x, p.y);
    if (far > 800) { p.x *= 800 / far; p.y *= 800 / far; }
  }
}

function hills(): THREE.Mesh {
  return mesh(GROUND.geometry(), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec3 vW, vN; void main() { vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; ${COMMON}
      void main() {
        vec3 n = normalize(vN); float d = distance(vW, cameraPosition);
        vec3 c = meadow(vW.xz, vW.y);
        // strokes of the brush: short uprights that hang down the slope
        vec2 q = vec2(vW.x * 1.3 + noise(vW.xz * 0.2) * 3.0, vW.z * 0.42 + vW.y);
        float dab = noise(q) * 0.6 + noise(q * vec2(3.1, 1.7) + 4.0) * 0.4, keep = 1.0 - smoothstep(120.0, 420.0, d);
        c *= 1.0 + (step(0.56, dab) * 0.16 - step(dab, 0.36) * 0.17) * keep;
        c = mix(c, c * 1.16 + 0.03, gust(vW.xz) * 0.65);
        float bare = smoothstep(0.86, 0.76, n.y + noise(vW.xz * 0.3) * 0.06);
        c = mix(c, mix(vec3(0.42, 0.38, 0.36), vec3(0.58, 0.53, 0.47), step(0.5, noise(vW.xy * vec2(0.4, 1.5)))), bare);
        c = mix(vec3(0.90, 0.83, 0.64), c, smoothstep(1.6, 3.4, vW.y + noise(vW.xz * 0.12) * 1.4));
        float light = smoothstep(0.10, 0.30, dot(n, uSun)) * shade(vW, n);
        gl_FragColor = vec4(air(cel(c, light), vW), 1.0);
      }`,
  }));
}

/**
 * Grass that travels with the camera: every tuft owns a spot in a square that
 * repeats, so the field never ends and always has the same number of blades.
 */
function grass(count: number, size: number, tall: number, wide: number, near: number): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], idx: number[] = [], dice = rng(8);
  for (let b = 0; b < 3; b++) {
    const a = dice() * 3.14 + b * 2.1, ox = (dice() - 0.5) * 0.5, oz = (dice() - 0.5) * 0.5, h = 0.65 + dice() * 0.35, k = pos.length / 3;
    // x: across, y: up the blade 0..1, z: packed blade data
    for (const [s, y] of [[-1, 0], [1, 0], [-0.7, 0.5], [0.7, 0.5], [0, 1]]) pos.push(ox + Math.cos(a) * s * wide * 0.5, y * h, oz + Math.sin(a) * s * wide * 0.5);
    idx.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.instanceCount = count;
  return mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...U, uSize: { value: size }, uTall: { value: tall }, uNear: { value: near } }, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uSize, uTall, uNear; varying vec3 vC, vW; varying float vL;
      ${COMMON} ${HEIGHT_GLSL}
      void main() {
        float i = float(gl_InstanceID);
        vec2 at = vec2(hash(vec2(i, 1.0)), hash(vec2(i, 2.0))) * uSize, eye = cameraPosition.xz;
        at = eye + mod(at - eye + uSize * 0.5, uSize) - uSize * 0.5;
        float d = distance(at, eye), seed = hash(vec2(i, 3.0)), h = land(at);
        vec2 t = at - vec2(${TOWER.x.toFixed(1)}, ${TOWER.z.toFixed(1)}); float r = length(t);
        bool roof = cameraPosition.y > ${(TOWER.top - 40).toFixed(1)} && r < ${(TOWER.rTop - 2).toFixed(1)};
        if (roof) h = ${TOWER.top.toFixed(1)};
        float thick = smoothstep(0.25, 0.6, fbm(at * 0.06 + 11.0));
        float grow = (1.0 - smoothstep(uSize * 0.36, uSize * 0.49, d)) * smoothstep(uNear, uNear * 1.5 + 0.01, d) * (0.45 + 0.75 * thick) * (0.6 + 0.6 * seed);
        if (!roof) grow *= smoothstep(2.6, 4.2, h) * smoothstep(${(TOWER.r + 0.5).toFixed(1)}, ${(TOWER.r + 2).toFixed(1)}, r);
        vec3 p = position; float up = p.y, k = up * up;
        p.xz *= 1.0 + seed * 0.8; p.y *= uTall * grow;
        float g = gust(at), sway = sin(uTime * 2.2 + at.x * 0.35 + at.y * 0.2 + seed * 3.0);
        p.xz += vec2(-0.55, -0.16) * k * uTall * grow * (0.35 + g * 1.0 + 0.16 * sway);
        vec3 w = vec3(at.x, h, at.y) + p;
        // hooves and boots part it
        for (int j = 0; j < 3; j++) { vec2 a = w.xz - uFeet[j].xz; float q = length(a) / (uFeet[j].w * 0.8); if (q < 1.0 && abs(h - uFeet[j].y) < 1.5) { w.xz += a / max(length(a), 0.05) * (1.0 - q) * 0.5 * up; w.y -= (1.0 - q) * 0.6 * up * uTall; } }
        if (grow < 0.02) w = vec3(0.0, -99.0, 0.0);
        vec3 base = meadow(at, h);
        vC = base * (0.80 + 0.36 * up + (seed - 0.5) * 0.18) + vec3(0.12, 0.10, 0.045) * k * (0.4 + g);
        vec3 n = vec3(0.0, 1.0, 0.0); vL = shade(vec3(at.x, h + 0.1, at.y), n); vW = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec3 vC, vW; varying float vL; ${COMMON} void main() { gl_FragColor = vec4(air(cel(vC, vL), vW), 1.0); }`,
  }));
}

function sea(): THREE.Mesh {
  return mesh(new THREE.CircleGeometry(9000, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vW; ${COMMON} ${HEIGHT_GLSL}
      void main() {
        float d = distance(vW, cameraPosition), depth = max(abs(vW.x), abs(vW.z)) < ${HALF.toFixed(1)} ? -land(vW.xz) : 16.0;
        vec3 c = mix(vec3(0.40, 0.68, 0.70), vec3(0.24, 0.45, 0.58), smoothstep(0.5, 12.0, depth));
        float w = noise(vW.xz * vec2(0.05, 0.16) + uTime * vec2(0.10, 0.22)) * 0.6 + noise(vW.xz * vec2(0.13, 0.4) - uTime * 0.2) * 0.4, near = 1.0 - smoothstep(200.0, 900.0, d);
        c = mix(c, vec3(0.62, 0.77, 0.80), smoothstep(0.66, 0.69, w) * near * 0.8);
        float foam = step(0.5, noise(vW.xz * 0.5 + uTime * 0.3) * 0.5 + sin(depth * 5.0 + uTime * 1.3) * 0.3 + 0.75 - depth * 0.75);
        c = mix(c, vec3(0.97), foam);
        gl_FragColor = vec4(air(cel(c, shade(vW, vec3(0.0, 1.0, 0.0))), vW), 1.0);
      }`,
  }));
}

function tower(kit: Kit, land: Land): THREE.Object3D[] {
  const { x, z, rTop, top } = TOWER;
  // the roof: a field nobody has mown, inside a broken rim
  const roof = mesh(new THREE.CircleGeometry(rTop - 1.2, 64).rotateX(-Math.PI / 2).translate(x, top, z), new THREE.ShaderMaterial({
    uniforms: U, vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vW; ${COMMON} void main() { vec3 n = vec3(0.0, 1.0, 0.0); gl_FragColor = vec4(air(cel(meadow(vW.xz, vW.y), shade(vW, n)), vW), 1.0); }`,
  }));
  // a round hut where the stairs come out
  land.posts.push({ x, z: z - 16, r: 3.4, top: top + 9 });
  return [kit.part('tower'), roof];
}

function stones(kit: Kit, land: Land): { objects: THREE.Object3D[]; beams: THREE.Mesh[] } {
  const objects: THREE.Object3D[] = [], beams: THREE.Mesh[] = [], dice = rng(31), small: THREE.Matrix4[][] = [[], [], [], []], fence: THREE.Matrix4[][] = [[], [], []];
  const turned = (x: number, y: number, z: number, turn: number, w: number, h: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(w, h, w));
  const stand = (o: THREE.Object3D, x: number, y: number, z: number, turn: number) => { o.position.set(x, y, z); o.rotation.y = turn; objects.push(o); };
  STONES.forEach((s, id) => {
    const y = ground(s.x, s.z), face = Math.atan2(-s.x, -s.z);
    stand(kit.part('singer', id), s.x, y, s.z, face);
    land.posts.push({ x: s.x, z: s.z, r: 1.0, top: y + 5 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + id, r = 8 + dice() * 1.5, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r, h = 0.7 + dice() * 1.3;
      small[(i + id) % 4].push(turned(x, ground(x, z), z, dice() * 6, 0.9 + dice() * 0.4, h));
      land.posts.push({ x, z, r: 0.5, top: ground(x, z) + h });
    }
    const beam = mesh(new THREE.CylinderGeometry(1.1, 1.1, 170, 20, 1, true).translate(0, 85, 0), new THREE.ShaderMaterial({
      uniforms: { ...U, uId: { value: id } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying float vY; varying vec3 vN, vE; void main() { vY = position.y; vec4 w = modelMatrix * vec4(position, 1.0); float d = distance(w.xyz, cameraPosition); w.xz += normal.xz * d * 0.004; vN = normal; vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying float vY; varying vec3 vN, vE; uniform float uTime, uSung[5]; uniform int uId; void main() { float f = abs(dot(normalize(vN.xz), normalize(vE.xz))), d = length(vE); float a = f * f * (1.0 - vY / 170.0) * smoothstep(8.0, 40.0, d) * (0.20 + 0.03 * sin(uTime * 1.7 + vY * 0.1)) * (1.0 - uSung[uId]); gl_FragColor = vec4(vec3(1.0, 0.90, 0.62) * a, 1.0); }',
    }));
    beam.position.set(s.x, y, s.z);
    beams.push(beam);
  });
  // the last one, on the roof
  stand(kit.part('last'), TOWER.x, TOWER.top, TOWER.z + 6, 0);
  land.posts.push({ x: TOWER.x, z: TOWER.z + 6, r: 0.95, top: TOWER.top + 4 });
  // posts of a fence long gone, on the way to the tower
  for (let i = 0; i < 26; i++) { const x = -95 + i * 6.4 + (dice() - 0.5), z = -118 - i * 0.6 + Math.sin(i * 0.4) * 5; if (dice() < 0.25) continue; fence[i % 3].push(turned(x, ground(x, z), z, dice() * 6, 1, 0.9 + dice() * 0.25)); }
  small.forEach((l, i) => objects.push(copies(kit, `stone${i}`, l)));
  fence.forEach((l, i) => objects.push(copies(kit, `post${i}`, l)));
  return { objects, beams };
}
function copies(kit: Kit, name: string, at: readonly THREE.Matrix4[]): THREE.InstancedMesh {
  const m = kit.many(name, at.length);
  at.forEach((t, i) => m.setMatrixAt(i, t));
  return m;
}

function growth(kit: Kit, land: Land): THREE.Object3D[] {
  const dice = rng(77);
  const bushes: THREE.Matrix4[] = [], trees: THREE.Matrix4[] = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const put = (list: THREE.Matrix4[], x: number, z: number, y: number, s: number, turn: number) => list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, turn), new THREE.Vector3(s, s, s)));
  const clear = (x: number, z: number, r: number) => STONES.every((s) => Math.hypot(x - s.x, z - s.z) > r + 10) && Math.hypot(x - doorAt(0).x, z - doorAt(0).z) > 16 + r && Math.hypot(x - TOWER.x, z - TOWER.z) > TOWER.r + 3;
  for (let i = 0; i < 5200; i++) {
    const x = (dice() - 0.5) * 1300, z = (dice() - 0.5) * 1300, y = ground(x, z), thick = fbm(x * 0.012 + 31, z * 0.022 + 31, 3, 9), s = dice(), t = dice() * 6.3;
    if (y < 4 || !clear(x, z, 1)) continue;
    if (thick > 0.6 && bushes.length < 1500 && Math.hypot(x, z) > 14) put(bushes, x, z, y, 0.4 + s * s * 1.2, t);
    // trees all lean the way the wind blows
    if (dice() < 0.03 && Math.hypot(x, z) > 60 && (Math.abs(x + 10) > 45 || z > 20 || z < -260)) { const k = 0.9 + s * 0.8; put(trees, x, z, y, k, (dice() - 0.5) * 0.7); land.posts.push({ x, z, r: 0.35 * k, top: y + 4 * k }); }
  }
  // brambles against the foot of the tower
  for (let i = 0; i < 260; i++) { const a = dice() * 6.283, d = TOWER.r + 4.5 + dice() * 9, x = TOWER.x + Math.sin(a) * d, z = TOWER.z + Math.cos(a) * d; if (Math.hypot(x - doorAt(5).x, z - doorAt(5).z) > 9) put(bushes, x, z, ground(x, z) - 0.1, 0.7 + dice() * 1.6, dice() * 6); }
  put(trees, TOWER.x + 17, TOWER.z - 6, TOWER.top, 1.7, 0.2);
  land.posts.push({ x: TOWER.x + 17, z: TOWER.z - 6, r: 0.6, top: TOWER.top + 7 });
  return [copies(kit, 'bush', bushes), copies(kit, 'crown', trees), copies(kit, 'trunk', trees)];
}

export function buildLand(kit: Kit): { land: Land; casters: THREE.Object3D[]; rest: THREE.Object3D[] } {
  const land = new Land(), s = stones(kit, land);
  return {
    land,
    casters: [hills(), ...tower(kit, land), ...s.objects, ...growth(kit, land)],
    rest: [sea(), grass(64000, 84, 0.72, 0.075, 0), grass(34000, 330, 1.05, 0.34, 34), ...s.beams],
  };
}
