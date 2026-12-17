import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HILL, DEAD_TREE, CROSS_POS, FENCE_Z, FENCE_X0, FENCE_X1, GATE_X, GATE_HALF } from './config';
import { terrainHeight } from './terrain';
import { addCircle, addSegment } from './collision';
import { barkTexture, stoneTexture } from './textures';
import { rng } from '../../core/noise';
import { distToPath } from './path';

/* ------------------------------------------------------------------------ */
/* Dead tree                                                                */
/* ------------------------------------------------------------------------ */

/** A branch group whose rest rotation is kept so it can sway around it. */
interface Swayer { obj: THREE.Object3D; rest: THREE.Euler; phase: number; amount: number }

export interface DeadTree { group: THREE.Group; update(t: number): void }

/**
 * Gnarled leafless tree built from tapered, low-poly cylinders. Each branch
 * is a Group placed at the tip of its parent, so swaying a parent carries
 * all of its children with it.
 */
export function buildDeadTree(): DeadTree {
  const r = rng(1313);
  const mat = new THREE.MeshLambertMaterial({ map: barkTexture(), color: 0x8a8090 });
  const swayers: Swayer[] = [];
  const root = new THREE.Group();

  const segment = (len: number, r0: number, r1: number) => {
    const g = new THREE.CylinderGeometry(r1, r0, len, 5, 1, true);
    g.translate(0, len / 2, 0);
    // stretch UVs so bark tiles along the length
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * 0.6);
    return new THREE.Mesh(g, mat);
  };

  /**
   * Grows a crooked limb as a chain of segments (each slightly bent), then
   * forks at the end. `depth` counts down to the twigs.
   */
  const grow = (parent: THREE.Object3D, len: number, radius: number, depth: number) => {
    const pieces = depth >= 3 ? 3 : 2;
    let node: THREE.Object3D = parent;
    let rad = radius;
    for (let p = 0; p < pieces; p++) {
      const holder = new THREE.Group();
      if (p > 0) {
        holder.position.y = len / pieces;
        holder.rotation.set((r() - 0.5) * 0.7, r() * Math.PI * 2, (r() - 0.5) * 0.7);
      }
      const next = Math.max(0.06, rad * 0.78);
      holder.add(segment(len / pieces, rad, next));
      node.add(holder);
      node = holder;
      rad = next;
    }
    if (depth === 0) return;
    const forks = depth >= 4 ? 3 : 2 + (r() < 0.25 ? 1 : 0);
    for (let f = 0; f < forks; f++) {
      const limb = new THREE.Group();
      limb.position.y = len / pieces;
      const spread = 0.55 + r() * 0.6;
      limb.rotation.set(spread * (r() < 0.5 ? 1 : -1), (f / forks) * Math.PI * 2 + r() * 1.2, (r() - 0.5) * 0.6, 'YXZ');
      node.add(limb);
      swayers.push({ obj: limb, rest: limb.rotation.clone(), phase: r() * 10, amount: 0.012 * (5 - depth) });
      grow(limb, len * (0.62 + r() * 0.15), rad * 0.9, depth - 1);
    }
  };

  grow(root, 7.5, 0.7, 4);
  // flared roots
  for (let i = 0; i < 5; i++) {
    const root2 = segment(2.2, 0.35, 0.05);
    root2.rotation.set(1.25, (i / 5) * Math.PI * 2 + r(), 0, 'YXZ');
    root2.position.y = 0.4;
    root.add(root2);
  }
  const y = terrainHeight(DEAD_TREE.x, DEAD_TREE.y);
  root.position.set(DEAD_TREE.x, y - 0.3, DEAD_TREE.y);
  root.rotation.z = 0.08; // a slight lean
  addCircle(DEAD_TREE.x, DEAD_TREE.y, 0.85);

  return {
    group: root,
    update(t: number) {
      // wind gusts: slow swell with faster jitter, stronger on thin twigs
      const gust = 0.6 + 0.4 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1);
      for (const s of swayers) {
        s.obj.rotation.x = s.rest.x + Math.sin(t * 1.3 + s.phase) * s.amount * gust;
        s.obj.rotation.z = s.rest.z + Math.sin(t * 1.7 + s.phase * 1.3) * s.amount * gust;
      }
    },
  };
}

/* ------------------------------------------------------------------------ */
/* Stone props: cross, graves                                               */
/* ------------------------------------------------------------------------ */

function placed(g: THREE.BufferGeometry, x: number, y: number, z: number, yaw = 0, tiltX = 0, tiltZ = 0) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ')),
    new THREE.Vector3(1, 1, 1),
  );
  return g.applyMatrix4(m);
}

/** Stone cross on a stepped pedestal. */
export function buildCross(): THREE.Mesh {
  const { x, y: z } = CROSS_POS;
  const y = terrainHeight(x, z);
  const yaw = 0.35;
  const parts = [
    new THREE.BoxGeometry(1.8, 0.5, 1.8).translate(0, 0.15, 0),
    new THREE.BoxGeometry(1.2, 0.6, 1.2).translate(0, 0.7, 0),
    new THREE.BoxGeometry(0.36, 4.4, 0.36).translate(0, 3.2, 0),
    new THREE.BoxGeometry(1.8, 0.34, 0.34).translate(0, 4.3, 0),
  ].map((g) => placed(g, x, y, z, yaw));
  const tex = stoneTexture(64, 33);
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ map: tex, color: 0xa8a4b4 }));
  mesh.name = 'cross';
  addCircle(x, z, 1.1);
  return mesh;
}

/** Gravestones: rounded headstones, slabs and small crosses, some tilted. */
export function buildGraves(): THREE.Mesh {
  const r = rng(777);
  const geos: THREE.BufferGeometry[] = [];

  const headstone = (x: number, z: number, yaw: number, s: number) => {
    const y = terrainHeight(x, z);
    const tilt = (r() - 0.5) * 0.35;
    const roll = (r() - 0.5) * 0.25;
    const kind = r();
    let h = 1;
    if (kind < 0.55) {
      h = 0.8 * s + 0.2;
      geos.push(placed(new THREE.BoxGeometry(0.7 * s, h, 0.18).translate(0, h / 2 - 0.15, 0), x, y, z, yaw, tilt, roll));
      geos.push(placed(new THREE.CylinderGeometry(0.35 * s, 0.35 * s, 0.18, 8, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, h - 0.15, 0), x, y, z, yaw, tilt, roll));
    } else if (kind < 0.8) {
      h = 1.1 * s;
      geos.push(placed(new THREE.BoxGeometry(0.16, h, 0.16).translate(0, h / 2 - 0.1, 0), x, y, z, yaw, tilt, roll));
      geos.push(placed(new THREE.BoxGeometry(0.6 * s, 0.14, 0.14).translate(0, h * 0.72, 0), x, y, z, yaw, tilt, roll));
    } else {
      // flat slab with a low headstone
      geos.push(placed(new THREE.BoxGeometry(0.9, 0.25, 1.9).translate(0, 0.05, -0.9), x, y, z, yaw, 0, 0));
      h = 0.6;
      geos.push(placed(new THREE.BoxGeometry(0.8, h, 0.2).translate(0, h / 2, 0), x, y, z, yaw, tilt * 0.5, 0));
    }
    addCircle(x, z, 0.45, y + h);
  };

  // cemetery rows between the fence and the hill
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 9; col++) {
      if (r() < 0.25) continue;
      const x = -18 + col * 3.6 + (r() - 0.5) * 1.2 + row * 1.5;
      const z = FENCE_Z - 6 - row * 4.2 + (r() - 0.5) * 1.0;
      if (distToPath(x, z) < 2.5) continue;
      headstone(x, z, (r() - 0.5) * 0.3, 0.8 + r() * 0.5);
    }
  }
  // a few lonely markers on the plateau
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2;
    const d = 6 + r() * 9;
    const x = HILL.cx + Math.cos(a) * d, z = HILL.cz + Math.sin(a) * d;
    if (Math.hypot(x - DEAD_TREE.x, z - DEAD_TREE.y) < 3 || Math.hypot(x - CROSS_POS.x, z - CROSS_POS.y) < 2.5) continue;
    if (distToPath(x, z) < 2) continue;
    headstone(x, z, r() * Math.PI * 2, 0.7 + r() * 0.4);
  }

  const geo = mergeGeometries(geos)!;
  const tex = stoneTexture(64, 37);
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, color: 0x9a96a6 }));
  mesh.name = 'graves';
  return mesh;
}

/* ------------------------------------------------------------------------ */
/* Shrubs                                                                   */
/* ------------------------------------------------------------------------ */

/** Low, faceted shrubs (squashed icosahedra) on the plateau and the slopes. */
export function buildShrubs(): THREE.Mesh {
  const r = rng(99);
  const geos: THREE.BufferGeometry[] = [];
  const add = (x: number, z: number, s: number) => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const k = 0.8 + r() * 0.4;
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
    }
    g.scale(s, s * 0.6, s * 0.9);
    g.rotateY(r() * 6);
    g.translate(x, terrainHeight(x, z) + s * 0.25, z);
    geos.push(g);
  };
  for (let i = 0; i < 14; i++) {
    const a = r() * Math.PI * 2, d = 4 + r() * 13;
    const x = HILL.cx + Math.cos(a) * d, z = HILL.cz + Math.sin(a) * d;
    if (distToPath(x, z) < 2 || Math.hypot(x - DEAD_TREE.x, z - DEAD_TREE.y) < 2) continue;
    add(x, z, 0.5 + r() * 0.6);
  }
  for (let i = 0; i < 70; i++) {
    const x = -40 + r() * 120, z = -90 + r() * 115;
    const dHill = Math.hypot(x - HILL.cx, z - HILL.cz);
    if (dHill < HILL.rTop + 4 || distToPath(x, z) < 2.5 || Math.abs(z - FENCE_Z) < 2) continue;
    add(x, z, 0.4 + r() * 0.8);
  }
  const geo = mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)))!;
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x2a3826, flatShading: true }));
  mesh.name = 'shrubs';
  return mesh;
}

/* ------------------------------------------------------------------------ */
/* Wrought-iron fence and arched gate                                       */
/* ------------------------------------------------------------------------ */

/**
 * Spear-topped iron railing along FENCE_Z with stone gate pillars and an
 * arched iron overthrow. One gate leaf hangs open, the other is ajar.
 */
export function buildIronFence(): THREE.Group {
  const group = new THREE.Group();
  const iron: THREE.BufferGeometry[] = [];
  const stone: THREE.BufferGeometry[] = [];
  const r = rng(555);
  const H = 2.1;

  const bar = (x: number, y: number, z: number, h: number) => {
    iron.push(new THREE.BoxGeometry(0.05, h, 0.05).translate(x, y + h / 2, z));
    iron.push(new THREE.ConeGeometry(0.07, 0.22, 4).translate(x, y + h + 0.1, z));
  };

  /** A straight railing panel between two x-coordinates. */
  const panel = (x0: number, x1: number) => {
    const step = 0.24;
    const n = Math.floor((x1 - x0) / step);
    for (let i = 0; i <= n; i++) {
      const x = x0 + i * step;
      const y = terrainHeight(x, FENCE_Z) - 0.1;
      if (r() < 0.03) continue; // the odd missing bar
      bar(x, y, FENCE_Z, H - (i % 2 ? 0.15 : 0));
    }
    // two horizontal rails, following the ground in short pieces
    for (let x = x0; x < x1; x += 2) {
      const xe = Math.min(x1, x + 2);
      const ya = terrainHeight(x, FENCE_Z), yb = terrainHeight(xe, FENCE_Z);
      for (const h of [0.25, H - 0.35]) {
        const len = Math.hypot(xe - x, yb - ya);
        const g = new THREE.BoxGeometry(len, 0.06, 0.06);
        g.rotateZ(Math.atan2(yb - ya, xe - x));
        g.translate((x + xe) / 2, (ya + yb) / 2 + h - 0.1, FENCE_Z);
        iron.push(g);
      }
      addSegment(x, FENCE_Z, xe, FENCE_Z, 0.1);
    }
    // stone posts every ~10 m
    for (let x = x0; x <= x1; x += 10) {
      const y = terrainHeight(x, FENCE_Z);
      stone.push(new THREE.BoxGeometry(0.45, H + 0.2, 0.45).translate(x, y + (H + 0.2) / 2 - 0.2, FENCE_Z));
      stone.push(new THREE.BoxGeometry(0.6, 0.15, 0.6).translate(x, y + H, FENCE_Z));
    }
  };

  panel(FENCE_X0, GATE_X - GATE_HALF - 0.4);
  panel(GATE_X + GATE_HALF + 0.4, FENCE_X1);

  // gate pillars
  const gy = terrainHeight(GATE_X, FENCE_Z);
  const PH = 2.9;
  for (const s of [-1, 1]) {
    const px = GATE_X + s * (GATE_HALF + 0.3);
    stone.push(new THREE.BoxGeometry(0.7, PH, 0.7).translate(px, gy + PH / 2 - 0.2, FENCE_Z));
    stone.push(new THREE.BoxGeometry(0.9, 0.2, 0.9).translate(px, gy + PH - 0.1, FENCE_Z));
    stone.push(new THREE.SphereGeometry(0.28, 6, 4).translate(px, gy + PH + 0.2, FENCE_Z));
    addCircle(px, FENCE_Z, 0.5);
  }

  // arched overthrow: two concentric half-rings joined by short bars
  const arch = (radius: number) => {
    const g = new THREE.TorusGeometry(radius, 0.05, 4, 16, Math.PI);
    g.translate(GATE_X, gy + PH - 0.3, FENCE_Z);
    iron.push(g);
  };
  arch(GATE_HALF);
  arch(GATE_HALF - 0.35);
  for (let i = 1; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    const g = new THREE.BoxGeometry(0.04, 0.4, 0.04);
    g.rotateZ(a - Math.PI / 2);
    g.translate(GATE_X + Math.cos(a) * (GATE_HALF - 0.17), gy + PH - 0.3 + Math.sin(a) * (GATE_HALF - 0.17), FENCE_Z);
    iron.push(g);
  }
  // little cross on the apex of the arch
  iron.push(new THREE.BoxGeometry(0.06, 0.6, 0.06).translate(GATE_X, gy + PH - 0.3 + GATE_HALF + 0.3, FENCE_Z));
  iron.push(new THREE.BoxGeometry(0.34, 0.06, 0.06).translate(GATE_X, gy + PH - 0.3 + GATE_HALF + 0.4, FENCE_Z));

  // gate leaves, hinged at the pillars and swung inward (toward -Z)
  for (const [side, openAngle] of [[-1, 1.25], [1, 0.45]] as const) {
    const leaf: THREE.BufferGeometry[] = [];
    const w = GATE_HALF - 0.05;
    for (let i = 0; i <= 8; i++) {
      const x = (i / 8) * w;
      const h = 1.6 + Math.sin((i / 8) * Math.PI * 0.5) * 0.25;
      leaf.push(new THREE.BoxGeometry(0.05, h, 0.05).translate(x, h / 2, 0));
      leaf.push(new THREE.ConeGeometry(0.07, 0.2, 4).translate(x, h + 0.1, 0));
    }
    for (const h of [0.2, 0.9, 1.5]) leaf.push(new THREE.BoxGeometry(w, 0.06, 0.06).translate(w / 2, h, 0));
    const g = mergeGeometries(leaf)!;
    // mirror the right leaf so it hinges on its own pillar
    if (side === 1) g.scale(-1, 1, 1);
    const yaw = side === -1 ? openAngle : -openAngle;
    g.rotateY(yaw);
    const hx = GATE_X + side * (GATE_HALF - 0.05);
    g.translate(hx, gy, FENCE_Z);
    iron.push(g);
    // collide along the leaf
    const ex = hx + (side === -1 ? 1 : -1) * Math.cos(yaw) * w;
    const ez = FENCE_Z - (side === -1 ? 1 : -1) * Math.sin(yaw) * w;
    addSegment(hx, FENCE_Z, ex, ez, 0.08);
  }

  // DoubleSide because the mirrored gate leaf has flipped winding
  const ironMat = new THREE.MeshLambertMaterial({ color: 0x2a2732, side: THREE.DoubleSide });
  const ironMesh = new THREE.Mesh(mergeGeometries(iron.map((g) => (g.index ? g.toNonIndexed() : g)))!, ironMat);
  ironMesh.name = 'iron-fence';
  const stoneMesh = new THREE.Mesh(
    mergeGeometries(stone.map((g) => (g.index ? g.toNonIndexed() : g)))!,
    new THREE.MeshLambertMaterial({ map: stoneTexture(64, 39), color: 0x9a96a6 }),
  );
  stoneMesh.name = 'gate-pillars';
  group.add(ironMesh, stoneMesh);
  return group;
}

