import * as THREE from 'three';
import { HILL } from './config';
import { terrainHeight } from './terrain';
import { PATH_POINTS } from './path';
import { mistTexture, radialTexture } from './textures';
import { rng } from '../../core/noise';

/* ------------------------------------------------------------------------ */
/* Ground mist                                                              */
/* ------------------------------------------------------------------------ */

export interface Mist { group: THREE.Group; update(t: number): void }

/**
 * Thin ground mist: soft horizontal sheets hovering just above the ground in
 * the valley and along the path. The noise map scrolls while a radial alpha
 * mask keeps each sheet's edges invisible.
 */
export function buildMist(): Mist {
  const r = rng(808);
  const group = new THREE.Group();
  group.name = 'mist';
  const noise = mistTexture();
  const mask = radialTexture(64, 1.2);
  const mat = new THREE.MeshBasicMaterial({
    map: noise,
    alphaMap: mask,
    color: 0x8a80b8,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  const add = (x: number, z: number, size: number, lift: number) => {
    const sheet = new THREE.Mesh(geo, mat);
    sheet.scale.set(size, 1, size * (0.7 + r() * 0.6));
    sheet.rotation.y = r() * Math.PI;
    sheet.position.set(x, terrainHeight(x, z) + lift, z);
    sheet.renderOrder = 5;
    group.add(sheet);
  };

  // valley floor: a loose grid of sheets wherever the ground is low
  for (let x = -55; x <= 95; x += 11) {
    for (let z = -85; z <= 40; z += 11) {
      const jx = x + (r() - 0.5) * 6, jz = z + (r() - 0.5) * 6;
      if (Math.hypot(jx - HILL.cx, jz - HILL.cz) < HILL.rTop + 3) continue;
      if (terrainHeight(jx, jz) > 3.5) continue;
      add(jx, jz, 16 + r() * 8, 0.35 + r() * 0.5);
    }
  }
  // along the path, a second, lower layer
  for (let i = 0; i < PATH_POINTS.length; i += 7) {
    const p = PATH_POINTS[i];
    add(p.x + (r() - 0.5) * 3, p.z + (r() - 0.5) * 3, 8 + r() * 5, 0.25 + r() * 0.3);
  }

  return {
    group,
    update(t) {
      noise.offset.set(t * 0.012, t * 0.004);
    },
  };
}

/* ------------------------------------------------------------------------ */
/* Fireflies / will-o'-wisps                                                */
/* ------------------------------------------------------------------------ */

interface Wisp { sprite: THREE.Sprite; home: THREE.Vector3; phase: number; speed: number; mat: THREE.SpriteMaterial }

export interface Wisps { group: THREE.Group; update(t: number): void }

/** A handful of faint glowing motes drifting lazily near the path. */
export function buildWisps(): Wisps {
  const r = rng(1999);
  const group = new THREE.Group();
  group.name = 'wisps';
  const tex = radialTexture(16, 2.5);
  const wisps: Wisp[] = [];
  for (let i = 0; i < 26; i++) {
    const p = PATH_POINTS[Math.floor(r() * PATH_POINTS.length)];
    const x = p.x + (r() - 0.5) * 10, z = p.z + (r() - 0.5) * 10;
    const home = new THREE.Vector3(x, terrainHeight(x, z) + 0.6 + r() * 1.6, z);
    // mostly firefly yellow-green, a few pale blue wisps
    const color = r() < 0.75 ? new THREE.Color(0.85, 1.0, 0.55) : new THREE.Color(0.6, 0.75, 1.0);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.setScalar(0.22 + r() * 0.15);
    sprite.renderOrder = 6;
    group.add(sprite);
    wisps.push({ sprite, home, phase: r() * 100, speed: 0.3 + r() * 0.4, mat });
  }
  return {
    group,
    update(t) {
      for (const w of wisps) {
        const k = t * w.speed + w.phase;
        w.sprite.position.set(
          w.home.x + Math.sin(k * 0.7) * 1.6 + Math.sin(k * 1.9) * 0.3,
          w.home.y + Math.sin(k * 1.1) * 0.4,
          w.home.z + Math.cos(k * 0.5) * 1.6,
        );
        // slow pulsing glow that sometimes fades out entirely
        w.mat.opacity = Math.max(0, Math.sin(k * 1.3) * 0.6 + 0.35) * 0.9;
      }
    },
  };
}

/* ------------------------------------------------------------------------ */
/* Player blob shadow                                                       */
/* ------------------------------------------------------------------------ */

/** Cheap dark disc that sits on the ground under the player. */
export function buildBlobShadow(): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    alphaMap: radialTexture(32, 1.0),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), mat);
  m.renderOrder = 4;
  return m;
}
