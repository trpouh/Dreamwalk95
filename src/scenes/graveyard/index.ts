import * as THREE from 'three';
import { COLORS, FOG_DENSITY, MOON_DIR, START, DEAD_TREE, HILL } from './config';
import { buildTerrain, buildRetainingWall, groundHeight } from './terrain';
import { buildPathMesh, buildRailFence } from './path';
import { buildDeadTree, buildCross, buildGraves, buildShrubs, buildIronFence } from './props';
import { buildForest } from './forest';
import { buildSky } from './sky';
import { buildMist, buildWisps, buildBlobShadow } from './atmosphere';
import { resolveCollisions } from './collision';
import { Player } from '../../core/player';
import { snapScene } from '../../core/retro';
import type { SceneDef, GameScene } from '../types';

/**
 * Moonlit Hill: the original graveyard scene, wrapped as a SceneDef.
 * Its modules register collisions in module-level lists, so the scene is
 * only ever built once and then re-entered.
 */
export const graveyard: SceneDef = {
  id: 'graveyard',
  name: 'Graveyard',
  blurb: 'Take a moonlit stroll among the graves while distant bells play, hopefully not for you.',
  effects: { pixels: 2, tv: 0, sfx: 0.8 },
  create(): GameScene {
    const scene = new THREE.Scene();
    scene.background = COLORS.fog;
    scene.fog = new THREE.FogExp2(COLORS.fog.getHex(), FOG_DENSITY);
    const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 600);

    /* ---- lighting: cool ambient + pale moonlight from the moon's direction ---- */
    scene.add(new THREE.AmbientLight(COLORS.ambient, 2.1));
    const moonLight = new THREE.DirectionalLight(COLORS.moonLight, 2.3);
    moonLight.position.copy(MOON_DIR).multiplyScalar(100);
    scene.add(moonLight, moonLight.target);
    // Weak bounce from the opposite side so the moon-facing-away wall isn't flat.
    const fill = new THREE.DirectionalLight(0x6a5aa8, 0.6);
    fill.position.set(-MOON_DIR.x, 0.6, -MOON_DIR.z).multiplyScalar(100);
    scene.add(fill, fill.target);

    /* ---- world ---- */
    const sky = buildSky();
    const deadTree = buildDeadTree();
    const mist = buildMist();
    const wisps = buildWisps();
    const shadow = buildBlobShadow();
    scene.add(
      sky.group, buildTerrain(), buildRetainingWall(), buildPathMesh(), buildRailFence(),
      buildIronFence(), buildForest(), buildGraves(), buildShrubs(), buildCross(),
      deadTree.group, mist.group, wisps.group, shadow,
    );
    snapScene(scene);

    const scratch = { x: 0, z: 0 };
    const player = new Player(camera, {
      groundHeight: (x, z) => groundHeight(x, z),
      resolve(p, r, feetY) {
        scratch.x = p.x; scratch.z = p.y;
        resolveCollisions(scratch, r, feetY);
        p.set(scratch.x, scratch.z);
      },
    });
    const lookAt = new THREE.Vector3(DEAD_TREE.x, HILL.hTop, DEAD_TREE.y);

    return {
      scene, camera, player,
      hint: 'WASD WALK  ·  SHIFT RUN  ·  FOLLOW THE PATH UP THE HILL',
      post: { grain: 0, fringe: 0, vignette: 0.45, tv: 0 },
      music: 'darkAmbient',
      enter() { player.spawn(START, lookAt); },
      update(dt, time, active) {
        player.update(dt, active);
        shadow.position.set(player.pos.x, groundHeight(player.pos.x, player.pos.z) + 0.03, player.pos.z);
        sky.update(camera, time);
        deadTree.update(time);
        mist.update(time);
        wisps.update(time);
      },
    };
  },
};
