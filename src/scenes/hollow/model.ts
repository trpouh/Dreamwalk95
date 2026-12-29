import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import plan from './plan.json';
import { hollowMaterial, prepareShading } from './shading';

/** Loads the hollow (built by tools/hollow) and dresses it in the game's own materials. */
export async function loadHollow(): Promise<{ all: THREE.Group; ground: THREE.Mesh }> {
  const [gltf] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}models/hollow.glb`), prepareShading()]);
  const made = new Map<string, THREE.ShaderMaterial>();
  let ground: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const id = (o.material as THREE.Material).name;
    if (!made.has(id)) made.set(id, hollowMaterial(id, plan.shrooms.near[3]));
    o.material = made.get(id)!;
    if (id === 'moss') { ground = o; o.renderOrder = 1; }
  });
  if (!ground) throw new Error('hollow.glb has no ground');
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { o.matrixAutoUpdate = false; });
  return { all: gltf.scene, ground };
}
