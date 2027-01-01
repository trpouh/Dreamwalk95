import * as THREE from 'three';

/** How many metres of wall the panels cover before they repeat. */
export const SPAN = 30;

/** A surface, as a uniform: three photographed ones, and the panels modelled and lit in Blender (tools/drowned/panels.py). A plain grey stands in until it has loaded. */
export function photo(file: string, world = 'drowned', until: readonly number[] = [130, 125, 112]): { value: THREE.Texture } {
  const grey = new THREE.DataTexture(new Uint8Array([...until, 255]), 1, 1), slot = { value: grey as THREE.Texture };
  grey.needsUpdate = true;
  new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/${world}-${file}`, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 8;
    slot.value = t;
  });
  return slot;
}
