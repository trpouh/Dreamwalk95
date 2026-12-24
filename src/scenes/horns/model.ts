import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { prepareShading, shared, stationMaterial, type LightSource } from './shading';

/** Loads the station (built by tools/horns) and dresses it in the game's own materials. */

const BASE = `${import.meta.env.BASE_URL}models/`;

export interface Station {
  /** Everything that stands still. */
  still: THREE.Group;
  lift: THREE.Object3D;
  leaf: THREE.Object3D;
  glassleaf: THREE.Object3D;
  lever: THREE.Object3D;
  /** Large textures, to upload one at a time. */
  maps: THREE.Texture[];
}

async function lightMap(file: string): Promise<THREE.Texture> {
  // decoded off the main thread, unlike TextureLoader's images
  const image = await new THREE.ImageBitmapLoader().setOptions({ colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).loadAsync(BASE + file);
  const t = new THREE.Texture(image);
  t.flipY = false;
  t.needsUpdate = true;
  // smaller mip levels would blend pieces that only happen to be neighbours on the map
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

export async function loadStation(): Promise<Station> {
  const [gltf, light, snow] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${BASE}horns.glb`), lightMap('horns-light.webp'), lightMap('horns-snow.webp'), prepareShading(),
  ]);
  const sources: Record<string, LightSource> = {
    lm: { map: light }, terrain: { map: snow }, vc: { painted: true },
    ice: { flat: new THREE.Vector3(0.75, 0, 0) },
    lift: { flat: new THREE.Vector3(0, 0.55, 0) }, leaf: { flat: new THREE.Vector3(0.02, 0.24, 0) },
    glassleaf: { flat: new THREE.Vector3(0.12, 0.6, 0) }, lever: { flat: new THREE.Vector3(0, 0.9, 0) },
  };
  const nodes: Record<string, THREE.Object3D> = {};
  for (const [name, source] of Object.entries(sources)) {
    const node = gltf.scene.getObjectByName(name);
    if (!node) throw new Error(`horns.glb has no "${name}"`);
    const made = new Map<string, THREE.ShaderMaterial>();
    node.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const id = (o.material as THREE.Material).name;
      if (!made.has(id)) made.set(id, stationMaterial(id, source));
      o.material = made.get(id)!;
      if (id === 'glass') o.renderOrder = 3;
    });
    nodes[name] = node;
  }
  nodes.terrain.traverse((o) => { o.renderOrder = 1; }); // often behind the buildings
  const still = new THREE.Group();
  still.add(nodes.lm, nodes.terrain, nodes.vc, nodes.ice);
  still.updateMatrixWorld(true);
  still.traverse((o) => { o.matrixAutoUpdate = false; });
  return { still, lift: nodes.lift, leaf: nodes.leaf, glassleaf: nodes.glassleaf, lever: nodes.lever, maps: [light, snow, shared.uDetail.value!] };
}
