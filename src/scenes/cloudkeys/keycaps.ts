import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../../core/noise';

/**
 * Giant keycaps floating at many heights: small islands joined by
 * stepping-stone paths that climb and descend, plus distant scenery keys.
 *
 * Each key = a light cream base plate (noticeably wider than the cap) plus
 * a sloped, trapezoidal cap with a slightly concave top. The cap is built
 * from separate strips (sides, a narrow bevel, the dished top) whose normals
 * are computed independently, so the edges stay crisp and catch sharp
 * highlights while the rounded corners stay smooth.
 *
 * All caps share one InstancedMesh (and all plates another): two draw calls
 * for hundreds of keys. Per-key state lives in instanced attributes:
 *   - instanceColor: the cap colour;
 *   - aKey: 0..1 "pressed" glow, which recolours the cap bright green, adds
 *     emissive light and a yellow hotspot in the middle of the top face
 *     (via the geometry's aGlow weight, 1 at the dish centre).
 * Sinking is done by moving the instance matrix.
 */

export const PLATE_HALF = 2.3;  // base plate half-width
export const PLATE_H = 0.28;    // base plate thickness
export const CAP_BOTTOM = 1.6;  // cap half-width at the bottom
export const CAP_TOP = 1.12;    // cap half-width at the top
export const CAP_H = 1.0;       // cap height above the plate
const DISH = 0.08;

export interface Key {
  i: number;
  x: number;
  /** Bottom of the base plate. */
  y: number;
  z: number;
  /** Uniform scale (scenery keys far away are bigger). */
  s: number;
  sink: number;
  glow: number;
  /** Seconds the key stays fully lit after a press before fading. */
  lit: number;
  held: boolean;
  reachable: boolean;
  /** Stable chord-tone slot for this key's note. */
  index: number;
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

function squircle(a: number, half: number, n = 7): [number, number] {
  const c = Math.cos(a), s = Math.sin(a);
  return [half * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), half * Math.sign(s) * Math.pow(Math.abs(s), 2 / n)];
}

/** A strip of rounded-square rings: [half-width, y, glow weight, superellipse n]. */
function strip(rings: [number, number, number][], n = 7, N = 48): THREE.BufferGeometry {
  const pos: number[] = [], glow: number[] = [], idx: number[] = [];
  for (const [half, y, gw] of rings)
    for (let i = 0; i < N; i++) {
      const [x, z] = squircle((i / N) * Math.PI * 2, Math.max(half, 1e-3), n);
      pos.push(x, y, z);
      glow.push(gw);
    }
  for (let r = 0; r < rings.length - 1; r++)
    for (let i = 0; i < N; i++) {
      const a = r * N + i, b = r * N + ((i + 1) % N), c = (r + 1) * N + i, d = (r + 1) * N + ((i + 1) % N);
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function capGeometry(): THREE.BufferGeometry {
  const H = CAP_H, B = CAP_BOTTOM, T = CAP_TOP;
  const sides = strip([[B, 0, 0.15], [T + 0.06, H - 0.07, 0.45]]);
  const bevel = strip([[T + 0.06, H - 0.07, 0.5], [T + 0.01, H - 0.01, 0.55], [T - 0.04, H, 0.6]]);
  const top = strip([
    [T - 0.04, H, 0.62],
    [T * 0.85, H - DISH * 0.35, 0.72],
    [T * 0.6, H - DISH * 0.75, 0.84],
    [T * 0.3, H - DISH * 0.95, 0.94],
    [0, H - DISH, 1],
  ], 4);
  return mergeGeometries([sides, bevel, top])!;
}

export function plateGeometry(): THREE.BufferGeometry {
  const s = PLATE_HALF * 2;
  const g = new THREE.BoxGeometry(s, PLATE_H, s).translate(0, PLATE_H / 2, 0);
  g.deleteAttribute('uv');
  return g;
}

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

/** Glossy clearcoat cap material with the injected "pressed" glow. */
function capMaterial(): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.9,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float aGlow;\nattribute float aKey;\nvarying float vGlowW;\nvarying float vKey;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n  vGlowW = aGlow;\n  vKey = aKey;');
    shader.fragmentShader = 'varying float vGlowW;\nvarying float vKey;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 1.0, 0.22), clamp(vKey, 0.0, 1.0));`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        {
          float hot = pow(vGlowW, 5.0);
          totalEmissiveRadiance += vKey * (vec3(0.1, 0.95, 0.2) * (0.55 + 0.7 * vGlowW)
                                         + vec3(1.0, 0.9, 0.2) * hot * 3.0);
        }`);
  };
  mat.customProgramCacheKey = () => 'cloudkeys-cap';
  return mat;
}

/* ------------------------------------------------------------------ */
/* Field                                                               */
/* ------------------------------------------------------------------ */

const COLORS: [number, number][] = [
  // [colour, weight] — mostly near-black, some dark green/red, a few bright red
  [0x09090c, 0.55],
  [0x0a2a16, 0.2],
  [0x360a0e, 0.18],
  [0xd40d1a, 0.07],
];

export interface KeyField {
  group: THREE.Group;
  keys: Key[];
  start: Key;
  /** Direction (radians, atan2(z, x)) the route leaves the spawn island. */
  heading: number;
  /** Lowest key base, for the cloud sea and the fall-out height. */
  minY: number;
  maxY: number;
  /** Centre and radius of the reachable route (for cloud placement). */
  center: THREE.Vector3;
  radius: number;
  /** Highest surface (cap or plate) under (x,z) reachable from `feetY`; -Infinity if none. */
  groundAt(x: number, z: number, feetY: number, step: number): { y: number; key: Key | null };
  resolve(p: THREE.Vector2, radius: number, feetY: number, step: number): void;
  press(k: Key): void;
  /** Nearest reachable key within reach of a player at `pos`. */
  nearestCap(pos: THREE.Vector3): Key | null;
  update(dt: number): void;
}

export const topOf = (k: Key) => k.y + (PLATE_H + CAP_H - DISH * 0.5) * k.s + k.sink;

/**
 * Layout. The player (jump 7.2 m/s, gravity 18) clears ~1.4 m of height and
 * ~4 m of gap at a sprint, so between consecutive route keys:
 *   - centre distance 4.9–5.6 m (base plates 4.6 m wide: gaps of 0.3–1.0 m,
 *     caps 2.2 m wide at the top: 2.7–3.4 m cap-to-cap),
 *   - the next key is at most 0.75 m higher, up to 1.6 m lower.
 * Islands are 3–5 keys at nearly equal height (plates walkable without
 * jumping); paths of 3–5 stepping stones join them, each path trending up,
 * down or level, so the route climbs and drops through ~10 m of height. Every key is placed relative to one already reachable, so
 * the whole route is connected by construction.
 */
export function buildKeyField(): KeyField {
  const r = rng(1995);
  const rand = (a: number, b: number) => a + (b - a) * r();
  const keys: Key[] = [];

  const free = (x: number, y: number, z: number, s: number) => keys.every((k) => {
    const sep = 4.75 * Math.max(s, k.s);
    return Math.max(Math.abs(k.x - x), Math.abs(k.z - z)) >= sep || Math.abs(k.y - y) > 4.5 * Math.max(s, k.s);
  });
  const add = (x: number, y: number, z: number, reachable = true, s = 1): Key | null => {
    if (!free(x, y, z, s)) return null;
    const k: Key = { i: keys.length, x, y, z, s, sink: 0, glow: 0, lit: 0, held: false, reachable, index: Math.floor(r() * 8) };
    keys.push(k);
    return k;
  };

  /* spawn island: spawn key + a few keys in front, stepping down (so the view looks down over them) */
  const heading0 = -Math.PI / 2; // leave toward -Z
  const start = add(0, 0, 0)!;
  add(0.6, -2.6, -6.6);
  add(6.0, -1.6, -3.6);
  add(-5.8, -1.8, -4.4);

  /** Places a key ~5.2 m from `from` along `ang` (± jitter), with a height change in [dyLo, dyHi]. */
  const stepFrom = (from: Key, ang: number, dyLo: number, dyHi: number): Key | null => {
    for (let t = 0; t < 12; t++) {
      const a = ang + rand(-0.35, 0.35) + (t > 5 ? rand(-1, 1) : 0);
      const d = rand(4.9, 5.6);
      const k = add(from.x + Math.cos(a) * d, from.y + rand(dyLo, dyHi), from.z + Math.sin(a) * d);
      if (k) return k;
    }
    return null;
  };

  let tip: Key = keys[1];
  let heading = heading0;
  // per-path height trend: climbs (max +0.75 per step), drops (down is easy) and level stretches
  const trends: [number, number][] = [[-1.6, -0.9], [0.5, 0.75], [0.5, 0.75], [-0.3, 0.3], [0.45, 0.75], [-1.8, -1.0], [0.5, 0.75]];
  for (let seg = 0; seg < trends.length; seg++) {
    // stepping-stone path
    const [lo, hi] = trends[seg];
    const steps = 3 + Math.floor(r() * 3);
    for (let i = 0; i < steps; i++) {
      const k = stepFrom(tip, heading, lo, hi);
      if (!k) break;
      tip = k;
    }
    // island: 3–5 keys around the path end, nearly level
    const island: Key[] = [tip];
    const want = 3 + Math.floor(r() * 3);
    for (let tries = 0; island.length < want && tries < 30; tries++) {
      const from = island[Math.floor(r() * island.length)];
      const k = stepFrom(from, heading + rand(-1.6, 1.6), -0.3, 0.3);
      if (k) island.push(k);
    }
    // leave the island from its member furthest along the heading, turning a bit
    tip = island.reduce((a, k) => (k.x * Math.cos(heading) + k.z * Math.sin(heading) > a.x * Math.cos(heading) + a.z * Math.sin(heading) ? k : a));
    heading += rand(-0.9, 0.9);
  }
  const route = keys.slice();

  /* distant scenery keys: small in the distance, at all heights */
  for (let i = 0; i < 20; i++) {
    const a = rand(0, Math.PI * 2), d = rand(80, 230);
    add(Math.cos(a) * d, rand(-45, 40), Math.sin(a) * d - 40, false, rand(1.2, 2.6));
  }

  const minY = Math.min(...route.map((k) => k.y));
  const maxY = Math.max(...route.map((k) => k.y));
  const center = route.reduce((c, k) => c.add(new THREE.Vector3(k.x, k.y, k.z)), new THREE.Vector3()).multiplyScalar(1 / route.length);
  const radius = Math.max(...route.map((k) => Math.hypot(k.x - center.x, k.z - center.z))) + 8;

  /* instanced meshes */
  const n = keys.length;
  const capGeo = capGeometry();
  const aKey = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  aKey.setUsage(THREE.DynamicDrawUsage);
  capGeo.setAttribute('aKey', aKey);
  const caps = new THREE.InstancedMesh(capGeo, capMaterial(), n);
  const plates = new THREE.InstancedMesh(plateGeometry(), new THREE.MeshPhysicalMaterial({
    color: 0xc2b89e, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 0.6,
  }), n);
  caps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  const setCap = (k: Key) => {
    m.makeScale(k.s, k.s, k.s).setPosition(k.x, k.y + PLATE_H * k.s + k.sink, k.z);
    caps.setMatrixAt(k.i, m);
  };
  for (const k of keys) {
    m.makeScale(k.s, k.s, k.s).setPosition(k.x, k.y, k.z);
    plates.setMatrixAt(k.i, m);
    setCap(k);
    let x = r(), c = COLORS[0][0];
    for (const [cc, w] of COLORS) { if ((x -= w) <= 0) { c = cc; break; } }
    caps.setColorAt(k.i, col.setHex(k === start ? 0x09090c : c));
  }
  caps.computeBoundingSphere();
  plates.computeBoundingSphere();
  const group = new THREE.Group();
  group.add(plates, caps);
  const active = new Set<Key>();

  return {
    group, keys, start, heading: heading0, minY, maxY, center, radius,
    groundAt(x, z, feetY, step) {
      let best = -Infinity;
      let key: Key | null = null;
      for (const k of route) {
        const dx = Math.abs(x - k.x), dz = Math.abs(z - k.z);
        if (dx > PLATE_HALF || dz > PLATE_HALF) continue;
        const t = topOf(k);
        if (dx < CAP_TOP + 0.2 && dz < CAP_TOP + 0.2 && t <= feetY + step) {
          if (t > best) { best = t; key = k; }
        } else {
          const pt = k.y + PLATE_H;
          if (pt <= feetY + step && pt > best) { best = pt; key = null; }
        }
      }
      return { y: best, key };
    },
    resolve(p, radius, feetY, step) {
      const half = (CAP_BOTTOM + CAP_TOP) / 2;
      for (const n of route) {
        if (Math.abs(p.x - n.x) > 4 || Math.abs(p.y - n.z) > 4) continue;
        if (topOf(n) - feetY <= step || feetY + 1.8 < n.y) continue;
        // cap sides (only when we're beside the cap, i.e. at plate level)
        if (feetY < n.y + PLATE_H - 0.3) continue;
        const dx = p.x - n.x, dz = p.y - n.z;
        const qx = Math.max(-half, Math.min(half, dx)), qz = Math.max(-half, Math.min(half, dz));
        const ex = dx - qx, ez = dz - qz;
        const d = Math.hypot(ex, ez);
        if (d >= radius) continue;
        if (d > 1e-6) {
          p.x = n.x + qx + (ex / d) * radius;
          p.y = n.z + qz + (ez / d) * radius;
        } else if (half - Math.abs(dx) < half - Math.abs(dz)) p.x = n.x + Math.sign(dx || 1) * (half + radius);
        else p.y = n.z + Math.sign(dz || 1) * (half + radius);
      }
    },
    press(k) {
      k.glow = 1;
      k.lit = 2.5;
      k.sink = Math.min(k.sink, -0.06);
      active.add(k);
    },
    nearestCap(pos) {
      let best: Key | null = null, bd = 4.5;
      for (const k of route) {
        const d = Math.hypot(k.x - pos.x, k.z - pos.z);
        if (d < bd && Math.abs(topOf(k) - pos.y) < 2.5) { best = k; bd = d; }
      }
      return best;
    },
    update(dt) {
      if (!active.size) return;
      for (const k of active) {
        const down = k.held || k.lit > 0;
        const target = down ? -0.24 * k.s : 0;
        k.sink += (target - k.sink) * (1 - Math.exp(-(target < k.sink ? 22 : 5) * dt));
        // fully lit for a few seconds after the press, then a ~2 s fade
        if (k.lit > 0) { k.lit -= dt; k.glow = 1; }
        else k.glow = Math.max(k.held ? 0.55 : 0, k.glow - dt * 0.45);
        aKey.setX(k.i, k.glow);
        setCap(k);
        if (!k.held && k.lit <= 0 && k.glow <= 0 && Math.abs(k.sink) < 1e-3) { k.sink = 0; setCap(k); active.delete(k); }
      }
      aKey.needsUpdate = true;
      caps.instanceMatrix.needsUpdate = true;
    },
  };
}
