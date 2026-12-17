import * as THREE from 'three';
import { HILL, CLEARING } from './config';
import { fbm, smoothstep, lerp } from '../../core/noise';
import { grassTexture, stoneTexture } from './textures';

/**
 * Terrain = gentle rolling base + a flat-topped hill. On the walled side the
 * hill drops almost vertically at rTop (hidden inside the stone wall); on the
 * open side it slopes gently, which is where the path climbs.
 */

const DEG = Math.PI / 180;
const WALL_A0 = HILL.wallFrom * DEG;
const WALL_LEN = (HILL.wallTo - HILL.wallFrom) * DEG;
const WALL_FADE = 15 * DEG;

/** Wraps an angle into [0, 2π). */
const wrapAngle = (a: number) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

/** Angle relative to the start of the walled sector, in [0, 2π). */
export function wallAngle(x: number, z: number): number {
  return wrapAngle(Math.atan2(z - HILL.cz, x - HILL.cx) - WALL_A0);
}

/** True when (x, z) lies in the angular sector covered by the wall. */
export function inWallSector(x: number, z: number): boolean {
  return wallAngle(x, z) <= WALL_LEN;
}

/** 0 on the open side, 1 behind the wall, faded over WALL_FADE at the ends. */
function wallFactor(x: number, z: number): number {
  const a = wallAngle(x, z);
  if (a > WALL_LEN) return 0;
  return smoothstep(0, WALL_FADE, Math.min(a, WALL_LEN - a));
}

/** Small-scale bumps + larger rolling hills that grow toward the forest. */
function baseHeight(x: number, z: number): number {
  const ex = (x - CLEARING.cx) / CLEARING.rx;
  const ez = (z - CLEARING.cz) / CLEARING.rz;
  const e = Math.sqrt(ex * ex + ez * ez);
  const rolling = (fbm(x * 0.012 + 50, z * 0.012 + 50, 4, 2) - 0.5) * 22;
  const rim = smoothstep(0.9, 2.2, e) * 14; // the valley is a shallow bowl
  const small = (fbm(x * 0.08, z * 0.08, 2, 5) - 0.5) * 0.7;
  return rolling * smoothstep(0.7, 1.4, e) + rim + small;
}

/** Hill profile (without the base). */
function hillHeight(x: number, z: number): number {
  const d = Math.hypot(x - HILL.cx, z - HILL.cz);
  const { rTop, hTop } = HILL;
  if (d <= rTop) return hTop;
  const gentle = hTop * (1 - smoothstep(rTop, rTop + 34, d));
  const lower = (dd: number) => 4.5 * (1 - smoothstep(rTop + 2, rTop + 26, dd));
  const walled = d < rTop + 2 ? lerp(hTop, lower(rTop + 2), (d - rTop) / 2) : lower(d);
  return lerp(gentle, walled, wallFactor(x, z));
}

/** Raw terrain height at (x, z). */
export function terrainHeight(x: number, z: number): number {
  return hillHeight(x, z) + baseHeight(x, z);
}

/** Height of the top of the retaining wall (its walkable cap). */
export function wallCapHeight(x: number, z: number): number {
  return HILL.hTop + baseHeight(x, z) + HILL.capLift;
}

/** True if (x, z) lies on the wall's footprint. */
export function onWall(x: number, z: number, pad = 0): boolean {
  if (!inWallSector(x, z)) return false;
  const d = Math.hypot(x - HILL.cx, z - HILL.cz);
  return d >= HILL.rTop - HILL.wallIn - pad && d <= HILL.rTop + HILL.wallOut + pad;
}

/** Height the player stands on: terrain, or the wall cap when on top of it. */
export function groundHeight(x: number, z: number): number {
  const t = terrainHeight(x, z);
  return onWall(x, z) ? Math.max(t, wallCapHeight(x, z)) : t;
}

export const TERRAIN_SIZE = 330;

/** Builds the terrain mesh: a dense grid with grass texture and vertex tint. */
export function buildTerrain(): THREE.Mesh {
  const segs = 264; // 1.25 m cells
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);
  geo.translate(CLEARING.cx, 0, CLEARING.cz);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, terrainHeight(x, z));
    // patchy tint: some areas browner / darker
    const n = fbm(x * 0.05, z * 0.05, 3, 23);
    const m = fbm(x * 0.2, z * 0.2, 2, 29);
    const k = 0.75 + m * 0.35;
    colors[i * 3] = k * (0.95 + n * 0.25);
    colors[i * 3 + 1] = k * (1.05 - n * 0.15);
    colors[i * 3 + 2] = k * (1.0 + (1 - n) * 0.1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const tex = grassTexture();
  tex.repeat.set(TERRAIN_SIZE / 5, TERRAIN_SIZE / 5);
  const mat = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terrain';
  return mesh;
}

/**
 * Builds the curved fieldstone retaining wall: an outer face, a walkable cap,
 * a small inner lip and end caps. The outer radius wobbles a little so the
 * wall doesn't look machine-made.
 */
export function buildRetainingWall(): THREE.Mesh {
  const { cx, cz, rTop, wallOut, wallIn } = HILL;
  const steps = 72;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, ua: number[], ub: number[], uc: number[], ud: number[]) => {
    const base = positions.length / 3;
    for (const v of [a, b, c, d]) positions.push(v.x, v.y, v.z);
    uvs.push(...ua, ...ub, ...uc, ...ud);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  const ring = (i: number, r: number, y: number) => {
    const ang = WALL_A0 + (WALL_LEN * i) / steps;
    return new THREE.Vector3(cx + Math.cos(ang) * r, y, cz + Math.sin(ang) * r);
  };
  const outerR = (i: number) => rTop + wallOut + (fbm(i * 0.35, 3.3, 2, 8) - 0.5) * 0.8;
  const arcLen = (i: number) => ((WALL_LEN * i) / steps) * (rTop + wallOut);
  const S = 1 / 5; // texture scale: one tile per 5 m

  for (let i = 0; i < steps; i++) {
    const r0 = outerR(i), r1 = outerR(i + 1);
    const p0 = ring(i, r0, 0), p1 = ring(i + 1, r1, 0);
    const top0 = wallCapHeight(p0.x, p0.z) + (fbm(i * 0.9, 1, 1, 4) - 0.5) * 0.25;
    const top1 = wallCapHeight(p1.x, p1.z) + (fbm((i + 1) * 0.9, 1, 1, 4) - 0.5) * 0.25;
    const bot0 = terrainHeight(p0.x, p0.z) - 1.5;
    const bot1 = terrainHeight(p1.x, p1.z) - 1.5;
    const u0 = arcLen(i) * S, u1 = arcLen(i + 1) * S;

    // outer face (winding chosen so the normal faces away from the hill)
    quad(
      ring(i, r0, bot0), ring(i + 1, r1, bot1), ring(i + 1, r1, top1), ring(i, r0, top0),
      [u0, bot0 * S], [u1, bot1 * S], [u1, top1 * S], [u0, top0 * S],
    );
    // walkable cap
    const ri = rTop - wallIn;
    quad(
      ring(i, r0, top0), ring(i + 1, r1, top1), ring(i + 1, ri, top1), ring(i, ri, top0),
      [u0, 0], [u1, 0], [u1, (r1 - ri) * S], [u0, (r0 - ri) * S],
    );
    // inner lip down to the plateau
    const in0 = top0 - HILL.capLift - 0.6, in1 = top1 - HILL.capLift - 0.6;
    quad(
      ring(i, ri, in0), ring(i, ri, top0), ring(i + 1, ri, top1), ring(i + 1, ri, in1),
      [u0, in0 * S], [u0, top0 * S], [u1, top1 * S], [u1, in1 * S],
    );
  }
  // end caps
  for (const i of [0, steps]) {
    const ro = outerR(i), ri = rTop - wallIn;
    const po = ring(i, ro, 0);
    const top = wallCapHeight(po.x, po.z);
    const bot = Math.min(terrainHeight(po.x, po.z), HILL.hTop) - 1.5;
    const a = ring(i, ri, bot), b = ring(i, ro, bot), c = ring(i, ro, top), d = ring(i, ri, top);
    const w = (ro - ri) * S;
    if (i === 0) quad(a, b, c, d, [0, bot * S], [w, bot * S], [w, top * S], [0, top * S]);
    else quad(b, a, d, c, [w, bot * S], [0, bot * S], [0, top * S], [w, top * S]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshLambertMaterial({ map: stoneTexture(), side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'retaining-wall';
  return mesh;
}
