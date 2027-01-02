import * as THREE from 'three';
import { BoxWorld } from '../../core/boxWorld';
import { Player } from '../../core/player';
import { snapScene } from '../../core/retro';
import { door as doorSound, footstep } from '../../audio/sfx';
import { bake, surface } from '../shared/build';
import { drift } from '../shared/particles';
import { buildBuilding } from './building';
import { FLOORS, HUT, Z1, floorY, indoors } from './layout';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Rooftop: a snowbound roof in mauve fog, in the style of late-90s survival
 * horror. Walk, take the stairs down, open doors; nothing else happens.
 */

const FOG = new THREE.Color(0x645a69), FOG_IN = new THREE.Color(0x17131a);
const DENSITY = 0.027, DENSITY_IN = 0.055;

/** The man at the parapet, with his back to you. */
function figure(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const skin = surface(null, 1);
  const part = (geo: THREE.BufferGeometry, px: number, py: number, pz: number, color: number) => {
    geo.translate(px, py, pz);
    bake(geo, (_p, n, out) => out.setScalar(0.62 + n.y * 0.2 - n.x * 0.18), new THREE.Color(color));
    g.add(new THREE.Mesh(geo, skin));
  };
  const limb = (r0: number, r1: number, h: number) => new THREE.CylinderGeometry(r0, r1, h, 12, 3);
  for (const s of [-1, 1]) {
    part(limb(0.1, 0.075, 0.86), s * 0.1, 0.47, 0, 0x3c4660);
    part(new THREE.BoxGeometry(0.11, 0.08, 0.27), s * 0.1, 0.04, -0.05, 0x221c1c);
    part(limb(0.06, 0.05, 0.6).rotateZ(s * 0.09), s * 0.26, 1.13, 0, 0x5c4238);
    part(new THREE.BoxGeometry(0.07, 0.13, 0.08), s * 0.29, 0.78, 0, 0x9a7a6a);
  }
  part(limb(0.21, 0.17, 0.6).scale(1, 1, 0.62), 0, 1.16, 0, 0x64463a);
  part(limb(0.055, 0.06, 0.12), 0, 1.5, 0, 0x8a6a5c);
  part(new THREE.SphereGeometry(0.115, 14, 10).scale(0.92, 1.2, 1), 0, 1.65, 0, 0x3a2a24);
  g.position.set(x, 0, z);
  return g;
}

export const rooftop: SceneDef = {
  id: 'rooftop',
  name: 'Rooftop',
  blurb: "Step out into the snow for some fresh air and dusty trip-hop, then find out what's waiting down the stairwell.",
  effects: { pixels: 1, tv: 0, sfx: 0.9 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(FOG.getHex(), DENSITY);
    scene.fog = fog;
    scene.background = fog.color;
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.06, 160);

    const world = new BoxWorld();
    const { group, doors } = buildBuilding(world);
    const man = figure(-4.3, -10.6);
    world.add(-4.55, 0, -10.8, -4.05, 1.8, -10.4);
    const snow = drift({
      count: 1100, size: 22, velocity: [0.35, -0.85, 0.2], color: 0xe6e0ea, px: 8, opacity: 0.9,
      hide: new THREE.Box3(new THREE.Vector3(0, -50, -6), new THREE.Vector3(6, HUT, 0)),
    });
    scene.add(group, man, snow.points);
    snapScene(scene);

    const player = new Player(camera, world, { walk: 2.9, sprint: 4.8, jump: 0, smoothSteps: true });
    player.onStep = () => footstep(ctx.audio, indoors(player.pos.x, player.pos.y + 0.5, player.pos.z));

    const start = new THREE.Vector3(-6.2, 0, 5.4), look = new THREE.Vector3(0.2, 0, -5);
    let inside = 0;
    let leaving = false;
    const enter = () => {
      player.spawn(start, look, 0.14);
      doors.reset();
      inside = 0;
      leaving = false;
    };

    return {
      scene, camera, player,
      hint: 'WASD WALK  ·  E OPEN DOORS',
      post: { grain: 0.35, fringe: 0, vignette: 0.3, tv: 0 },
      music: 'rooftop',
      debug: { world, doors },
      enter,
      prompt() {
        const d = doors.facing(player.pos, player.yaw);
        return d ? (d.open ? '[E] CLOSE' : '[E] OPEN') : '';
      },
      update(dt, t, active) {
        player.update(dt, active);
        doors.update(dt);
        const { x, y, z } = player.pos;
        // the fog closes in and darkens indoors
        const want = indoors(x, y + 0.5, z) && z < Z1 ? 1 : 0;
        inside += (want - inside) * (1 - Math.exp(-3 * dt));
        fog.color.lerpColors(FOG, FOG_IN, inside);
        fog.density = THREE.MathUtils.lerp(DENSITY, DENSITY_IN, inside);
        snow.points.visible = y > -1;
        snow.update(camera, t);
        man.rotation.z = Math.sin(t * 0.5) * 0.008;
        // the street door leads into the fog, and back to the roof
        if (!leaving && z > Z1 + 1.2 && y < floorY(FLOORS - 1) + 1) {
          leaving = true;
          ctx.fade(enter, 1.2);
        }
      },
      onKey(code) {
        if (code !== 'KeyE') return;
        const d = doors.facing(player.pos, player.yaw);
        if (d && doors.toggle(d, player.pos)) doorSound(ctx.audio, d.open);
      },
    };
  },
};
