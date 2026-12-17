import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLEARING, HILL, FENCE_Z, BOUNDS_ELLIPSE } from './config';
import { terrainHeight, TERRAIN_SIZE } from './terrain';
import { addCircle } from './collision';
import { distToPath } from './path';
import { needleTexture, barkTexture } from './textures';
import { rng, smoothstep } from '../../core/noise';

/**
 * Dense conifer forest around the clearing. Each fir is three stacked
 * low-poly cones plus a trunk, drawn with two InstancedMeshes so thousands
 * of trees cost only two draw calls.
 */
export function buildForest(): THREE.Group {
  const r = rng(2024);

  // canopy: three cones, each a bit narrower and higher than the one below
  const tiers = [
    { r: 1.9, h: 3.2, y: 1.6 },
    { r: 1.45, h: 2.8, y: 3.3 },
    { r: 0.95, h: 2.4, y: 4.9 },
  ].map((t) => new THREE.ConeGeometry(t.r, t.h, 7, 1, true).translate(0, t.y + t.h / 2, 0));
  const canopyGeo = mergeGeometries(tiers)!;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 2.0, 5, 1, true).translate(0, 1.0, 0);

  // jittered grid placement
  const spots: { x: number; z: number; s: number; yaw: number }[] = [];
  const half = TERRAIN_SIZE / 2 - 6;
  const cell = 4.2;
  for (let gx = -half; gx < half; gx += cell) {
    for (let gz = -half; gz < half; gz += cell) {
      const x = CLEARING.cx + gx + (r() - 0.5) * cell * 0.9;
      const z = CLEARING.cz + gz + (r() - 0.5) * cell * 0.9;
      const e = Math.hypot((x - CLEARING.cx) / CLEARING.rx, (z - CLEARING.cz) / CLEARING.rz);
      // density ramps up from the clearing's edge into the forest
      const density = smoothstep(0.78, 1.12, e);
      if (r() > density) continue;
      if (Math.hypot(x - HILL.cx, z - HILL.cz) < HILL.rTop + 6) continue;
      if (Math.abs(z - FENCE_Z) < 2.5 && e < 1.3) continue;
      if (e < 1.5 && distToPath(x, z) < 4) continue;
      const s = 0.8 + r() * 0.7 + smoothstep(1.0, 1.8, e) * 0.5;
      spots.push({ x, z, s, yaw: r() * Math.PI * 2 });
    }
  }

  const needles = needleTexture();
  needles.repeat.set(3, 2);
  const canopy = new THREE.InstancedMesh(
    canopyGeo,
    new THREE.MeshLambertMaterial({ map: needles, side: THREE.DoubleSide }),
    spots.length,
  );
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ map: barkTexture(), color: 0x6a5a50 }), spots.length);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  spots.forEach((p, i) => {
    const y = terrainHeight(p.x, p.z) - 0.2;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
    const sv = new THREE.Vector3(p.s * (0.9 + r() * 0.2), p.s * (0.9 + r() * 0.35), p.s * (0.9 + r() * 0.2));
    m.compose(new THREE.Vector3(p.x, y, p.z), q, sv);
    canopy.setMatrixAt(i, m);
    trunks.setMatrixAt(i, m);
    // desaturated blue-greens, varying per tree
    c.setRGB(0.16 + r() * 0.06, 0.24 + r() * 0.08, 0.2 + r() * 0.06);
    canopy.setColorAt(i, c);
    const e = Math.hypot((p.x - CLEARING.cx) / CLEARING.rx, (p.z - CLEARING.cz) / CLEARING.rz);
    if (e < BOUNDS_ELLIPSE + 0.1) addCircle(p.x, p.z, 0.3 * p.s);
  });
  canopy.instanceMatrix.needsUpdate = true;
  trunks.instanceMatrix.needsUpdate = true;
  canopy.computeBoundingSphere();
  trunks.computeBoundingSphere();

  const g = new THREE.Group();
  g.name = 'forest';
  g.add(canopy, trunks);
  return g;
}
