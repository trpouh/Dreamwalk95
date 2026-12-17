import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { BoxWorld, type Solid } from '../../core/boxWorld';
import { rng } from '../../core/noise';

/**
 * Level building kit: boxes and free geometry are collected per material,
 * textured in world space, lit once per vertex ("baked", like a 90s console
 * game) and merged into one mesh per material. Any number of coloured lamps
 * therefore costs nothing at runtime.
 */

/* ---------------- textures & materials ---------------- */

export type RGB = readonly [number, number, number];

/** Paints a tiling texture pixel by pixel (colours 0..255, optional alpha). */
export function paint(size: number, fn: (x: number, y: number, r: () => number) => readonly number[], smooth = false, seed = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const r = rng(seed);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const p = fn(x, y, r);
      img.data.set([p[0], p[1], p[2], p[3] ?? 255], (y * size + x) * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (!smooth) t.magFilter = THREE.NearestFilter;
  return t;
}

/** Vertex-lit material; `metres` is the world size of one texture tile. */
export function surface(map: THREE.Texture | null, metres = 2, o: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ map, vertexColors: true, ...o });
  m.userData.metres = metres;
  return m;
}

/* ---------------- lighting ---------------- */

export interface Lamp { x: number; y: number; z: number; color: RGB; range: number }
export type Shade = (p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color) => void;

/** Adds one lamp's light at a point with normal `n` (soft wrap lighting). */
export function addLamp(l: Lamp, p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color): void {
  const dx = l.x - p.x, dy = l.y - p.y, dz = l.z - p.z;
  const d = Math.hypot(dx, dy, dz);
  if (d >= l.range) return;
  const facing = Math.max(0, ((dx * n.x + dy * n.y + dz * n.z) / (d + 1e-4)) * 0.65 + 0.35);
  const k = (1 - d / l.range) ** 2 * facing;
  out.r += l.color[0] * k;
  out.g += l.color[1] * k;
  out.b += l.color[2] * k;
}

/** Writes lit vertex colours into a geometry. */
export function bake(g: THREE.BufferGeometry, shade: Shade, tint?: THREE.Color, unlit = false): void {
  const pos = g.attributes.position, nor = g.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    if (unlit) c.setRGB(1, 1, 1);
    else {
      c.setRGB(0, 0, 0);
      shade(p.fromBufferAttribute(pos, i), n.fromBufferAttribute(nor, i), c);
    }
    if (tint) c.multiply(tint);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

/** World-space UVs, projected along each vertex normal's main axis. */
export function worldUV(g: THREE.BufferGeometry, metres: number): void {
  const pos = g.attributes.position, nor = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const top = ay > ax && ay > az;
    uv[i * 2] = (top ? x : ax > az ? z : x) / metres;
    uv[i * 2 + 1] = (top ? z : y) / metres;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/* ---------------- builder ---------------- */

export interface PartOptions {
  /** Register a collision box (boxes only, default true). */
  solid?: boolean;
  /** Pull the top edges inwards by this many metres (sloped walls). */
  taper?: number;
  tint?: THREE.ColorRepresentation;
  /** Ignore the lighting: shows texture × tint at full brightness. */
  unlit?: boolean;
  /** Keep the geometry's own UVs instead of world-space ones. */
  keepUV?: boolean;
  /** Split triangles longer than this, so lamps shade them smoothly. */
  tessellate?: number;
}

interface Part { g: THREE.BufferGeometry; o: PartOptions }

export class Builder {
  private parts = new Map<THREE.Material, Part[]>();

  /** `cell` is the spacing of light samples on boxes, in metres. */
  constructor(readonly world: BoxWorld, private cell = 1.5) {}

  box(m: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: PartOptions = {}): Solid | null {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const seg = (l: number) => Math.min(80, Math.max(1, Math.ceil(l / this.cell)));
    const g = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
    if (o.taper) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = (p.getY(i) / h + 0.5) * o.taper;
        p.setX(i, p.getX(i) * (1 - (2 * k) / w));
        p.setZ(i, p.getZ(i) * (1 - (2 * k) / d));
      }
      g.computeVertexNormals();
    }
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.add(m, g, o);
    return o.solid === false ? null : this.world.add(x0, y0, z0, x1, y1, z1);
  }

  /** Adds free geometry, already placed in world space. No collision. */
  add(m: THREE.Material, geo: THREE.BufferGeometry, o: PartOptions = {}): void {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (o.tessellate) g = new TessellateModifier(o.tessellate, 6).modify(g);
    if (!o.keepUV) worldUV(g, (m.userData.metres as number) ?? 2);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    const list = this.parts.get(m);
    if (list) list.push({ g, o });
    else this.parts.set(m, [{ g, o }]);
  }

  build(shade: Shade): THREE.Group {
    const group = new THREE.Group();
    for (const [m, parts] of this.parts) {
      for (const { g, o } of parts) bake(g, shade, o.tint === undefined ? undefined : new THREE.Color(o.tint), o.unlit);
      group.add(new THREE.Mesh(mergeGeometries(parts.map((p) => p.g)), m));
    }
    this.parts.clear();
    return group;
  }
}

/** A beam of square section between two points. */
export function beam(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, h = w): THREE.BufferGeometry {
  const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
  const g = new THREE.BoxGeometry(w, h, a.distanceTo(b));
  g.applyMatrix4(new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0)));
  return g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
}
