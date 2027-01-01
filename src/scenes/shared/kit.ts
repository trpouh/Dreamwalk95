import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Models from Blender (tools/shared/sculpt.py) for a world with one shader. A
 * part can be placed at once; it is empty until the file is there. Blender names
 * the surfaces: "k5" is kind 5, "k12s3" kind 12 with seed 3. Both end up in
 * `aFace`.zw, the painted or baked colours in `aCol`.
 */
export class Kit {
  readonly ready: Promise<void>;
  private parts = new Map<string, THREE.BufferGeometry[]>();
  private waiting: (() => void)[] = [];

  constructor(file: string, private material: THREE.Material) {
    this.ready = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}models/${file}.glb`).then((gltf) => {
      for (const node of gltf.scene.children) {
        const list: THREE.BufferGeometry[] = [];
        node.traverse((o) => { if (o instanceof THREE.Mesh) list.push(dress(o.geometry, (o.material as THREE.Material).name)); });
        this.parts.set(node.name, list);
      }
      for (const fill of this.waiting) fill();
    });
  }

  private find(name: string): THREE.BufferGeometry[] {
    const p = this.parts.get(name);
    if (!p) throw new Error(`no model called ${name}`);
    return p;
  }

  /** A copy of one model. `seed` replaces the seed of all its surfaces. */
  part(name: string, seed?: number): THREE.Group {
    const group = new THREE.Group();
    this.waiting.push(() => { for (const g of this.find(name)) group.add(new THREE.Mesh(seed === undefined ? g : reseed(g, seed), this.material)); });
    return group;
  }

  /** Copies that stay where they are, with all their surfaces. */
  copies(name: string, places: readonly THREE.Matrix4[]): THREE.Group {
    const group = new THREE.Group();
    this.waiting.push(() => { for (const g of this.find(name)) { const m = new THREE.InstancedMesh(g, this.material, places.length); places.forEach((p, i) => m.setMatrixAt(i, p)); m.frustumCulled = false; group.add(m); } });
    return group;
  }

  /** Many copies of a model with one surface. */
  many(name: string, count: number, material = this.material, prepare?: (g: THREE.BufferGeometry) => void): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(new THREE.BufferGeometry(), material, count);
    m.frustumCulled = false;
    this.waiting.push(() => { m.geometry = this.find(name)[0]; prepare?.(m.geometry); });
    return m;
  }
}

function dress(g: THREE.BufferGeometry, name: string): THREE.BufferGeometry {
  const [, kind, seed] = /^k(\d+)(?:s(\d+))?$/.exec(name) ?? [];
  const n = g.getAttribute('position').count, face = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { face[i * 4] = face[i * 4 + 1] = 1; face[i * 4 + 2] = +kind; face[i * 4 + 3] = +(seed ?? 0); }
  g.setAttribute('aFace', new THREE.BufferAttribute(face, 4));
  const c = g.getAttribute('color');
  if (c) { g.setAttribute('aCol', c); g.deleteAttribute('color'); }
  return g;
}

function reseed(g: THREE.BufferGeometry, seed: number): THREE.BufferGeometry {
  const own = new THREE.BufferGeometry(), face = (g.getAttribute('aFace') as THREE.BufferAttribute).clone();
  own.setIndex(g.index);
  for (const [k, a] of Object.entries(g.attributes)) own.setAttribute(k, a);
  for (let i = 0; i < face.count; i++) face.setW(i, seed);
  return own.setAttribute('aFace', face);
}
