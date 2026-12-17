import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HILL, GATE_X, FENCE_Z } from './config';
import { terrainHeight } from './terrain';
import { addSegment, addCircle } from './collision';
import { dirtTexture, plankTexture } from './textures';
import { rng } from '../../core/noise';

/**
 * The dirt path: from the start, through the cemetery gate, around the open
 * (east) side of the hill and up onto the plateau.
 */
const CONTROL: [number, number][] = [
  [GATE_X, 30],
  [GATE_X, FENCE_Z + 4],
  [GATE_X + 1, FENCE_Z - 6],
  [38, -4],
  [54, -20],
  [57, -44],
  [43, -62],
  [28, -58],
  [27, -48],
];

const curve = new THREE.CatmullRomCurve3(
  CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  false,
  'centripetal',
);

/** Evenly spaced samples (~1 m apart) along the path, in XZ. */
export const PATH_POINTS: THREE.Vector3[] = curve.getSpacedPoints(Math.round(curve.getLength()));

/** Distance in the XZ-plane from (x, z) to the nearest path sample. */
export function distToPath(x: number, z: number): number {
  let best = Infinity;
  for (const p of PATH_POINTS) {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

const PATH_WIDTH = 2.6;

/** A ribbon of dirt draped over the terrain just above the grass. */
export function buildPathMesh(): THREE.Mesh {
  const across = 4; // vertices across, so the ribbon follows terrain curvature
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pts = PATH_POINTS;
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
    const tx = next.x - prev.x, tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    const nx = -tz / tl, nz = tx / tl;
    if (i > 0) dist += pts[i].distanceTo(pts[i - 1]);
    // slight width wobble for a hand-worn look
    const w = PATH_WIDTH * (0.85 + 0.3 * Math.sin(i * 0.37) * Math.sin(i * 0.11));
    for (let j = 0; j < across; j++) {
      const s = j / (across - 1) - 0.5;
      const x = pts[i].x + nx * s * w, z = pts[i].z + nz * s * w;
      positions.push(x, terrainHeight(x, z) + 0.07, z);
      uvs.push(j / (across - 1), dist / PATH_WIDTH);
    }
    if (i > 0) {
      for (let j = 0; j < across - 1; j++) {
        const a = (i - 1) * across + j, b = a + 1, c = i * across + j, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({
    map: dirtTexture(),
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'path';
  return mesh;
}

/**
 * Broken, leaning split-rail fence on the downhill side of the path.
 * Everything is merged into one mesh to keep draw calls low.
 */
export function buildRailFence(): THREE.Mesh {
  const r = rng(404);
  const geos: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const spacing = 3.2;

  // posts start just past the gate and stop at the plateau edge
  const posts: { x: number; y: number; z: number; topY: number }[] = [];
  let acc = 0;
  for (let i = 1; i < PATH_POINTS.length; i++) {
    acc += PATH_POINTS[i].distanceTo(PATH_POINTS[i - 1]);
    if (acc < spacing) continue;
    acc = 0;
    const p = PATH_POINTS[i];
    if (p.z > FENCE_Z - 6) continue; // not before the gate
    if (Math.hypot(p.x - HILL.cx, p.z - HILL.cz) < HILL.rTop + 1) break; // stop at the top
    const prev = PATH_POINTS[i - 1];
    const tx = p.x - prev.x, tz = p.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    let nx = -tz / tl, nz = tx / tl;
    // pick the side facing away from the hill (downhill)
    const away = (p.x + nx - HILL.cx) ** 2 + (p.z + nz - HILL.cz) ** 2 > (p.x - HILL.cx) ** 2 + (p.z - HILL.cz) ** 2;
    if (!away) { nx = -nx; nz = -nz; }
    const x = p.x + nx * (PATH_WIDTH / 2 + 0.6), z = p.z + nz * (PATH_WIDTH / 2 + 0.6);
    const y = terrainHeight(x, z);
    posts.push({ x, y, z, topY: y + 1.15 });
  }

  for (let i = 0; i < posts.length; i++) {
    const p = posts[i];
    const missing = r() < 0.12;
    if (!missing) {
      const g = new THREE.BoxGeometry(0.16, 1.4, 0.16);
      e.set((r() - 0.5) * 0.35, r() * Math.PI, (r() - 0.5) * 0.35); // leaning
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(p.x, p.y + 0.55, p.z), q, new THREE.Vector3(1, 1, 1));
      g.applyMatrix4(m);
      geos.push(g);
      addCircle(p.x, p.z, 0.15, p.y + 1.3);
    }
    if (i === posts.length - 1) break;
    const n = posts[i + 1];
    const len = Math.hypot(n.x - p.x, n.z - p.z);
    const yaw = Math.atan2(n.x - p.x, n.z - p.z);
    const roll = r();
    let solid = false;
    for (const h of [0.45, 0.95]) {
      const fate = r();
      if (roll < 0.15 || fate < 0.15) continue; // section missing
      const g = new THREE.BoxGeometry(0.08, 0.12, len + 0.2);
      if (fate < 0.35 || missing) {
        // broken rail: one end dropped to the ground
        const mid = new THREE.Vector3((p.x + n.x) / 2, (p.y + n.y) / 2 + h * 0.4, (p.z + n.z) / 2);
        const drop = Math.atan2(h * 0.9, len);
        e.set(drop * (r() < 0.5 ? 1 : -1), yaw, 0, 'YXZ');
        q.setFromEuler(e);
        m.compose(mid, q, new THREE.Vector3(1, 1, 1));
      } else {
        const mid = new THREE.Vector3((p.x + n.x) / 2, (p.y + n.y) / 2 + h, (p.z + n.z) / 2);
        const pitch = -Math.atan2(n.y - p.y, len);
        e.set(pitch, yaw, (r() - 0.5) * 0.1, 'YXZ');
        q.setFromEuler(e);
        m.compose(mid, q, new THREE.Vector3(1, 1, 1));
        solid = true;
      }
      g.applyMatrix4(m);
      geos.push(g);
    }
    if (solid) addSegment(p.x, p.z, n.x, n.z, 0.12, Math.max(p.y, n.y) + 1.0);
  }

  const geo = mergeGeometries(geos)!;
  const tex = plankTexture();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, color: 0xb0a090 }));
  mesh.name = 'rail-fence';
  return mesh;
}
