import * as THREE from 'three';
import { Player } from '../../core/player';
import { snapScene } from '../../core/retro';
import { Machines } from '../../audio/machines';
import { carDoor, footstep, plateStep, slide } from '../../audio/sfx';
import { buildDish, numberSign } from './dish';
import { Dust, Tracks, buildGround, buildSky } from './ground';
import { HUT_DOOR, RADIO, buildHut, inHut } from './hut';
import { buildInterior, doorLeaf } from './interior';
import { DISHES, FOCUS_Y, HUB_Y, START, nearestDish } from './layout';
import { HAZE, HAZE_DENSITY, buildMaterials, glow } from './materials';
import { Truck } from './truck';
import { AntennaWorld } from './world';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Salt Array: colossal rust-orange radio dishes on a white salt plain. Drive
 * the service truck from one to the next, climb up through the machinery
 * inside, and come out in the bowl.
 */

/** A door that glides open: 0 closed, 1 open. */
interface Sliding { open: boolean; t: number }
const glide = (d: Sliding, dt: number, seconds: number) => {
  d.t = Math.max(0, Math.min(1, d.t + (d.open ? dt : -dt) / seconds));
};

export const antenna: SceneDef = {
  id: 'antenna',
  name: 'Salt Array',
  blurb: 'Drive your truck across an endless salt plain and climb into giant radio dishes while slow synths hum along.',
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(HAZE.getHex(), HAZE_DENSITY);
    scene.background = HAZE;
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.12, 2600);

    const m = buildMaterials();
    const world = new AntennaWorld();
    const sky = buildSky(), ground = buildGround(), tracks = new Tracks(), dust = new Dust();
    const hut = buildHut(m, world.plain);
    // one interior is enough: it is moved to whichever dish is nearest
    const interior = buildInterior(m, world.inner);
    const truck = new Truck(world, tracks, dust);
    scene.add(sky, ground.mesh, tracks.mesh, dust.points, hut.group, interior.group, truck.group, ...truck.lights);

    const models = { [1]: buildDish(m, 1), [-1]: buildDish(m, -1) };
    const beacons: THREE.Sprite[] = [];
    const leaves = DISHES.map((d, i) => {
      const g = models[d.flip].clone();
      g.position.set(d.x, 0, d.z);
      g.rotation.y = d.flip < 0 ? Math.PI : 0;
      const beacon = glow(0xff3424, 7);
      beacon.position.set(0, FOCUS_Y + 6, 0);
      beacons.push(beacon);
      const leaf = doorLeaf(m);
      g.add(numberSign(i + 1), beacon, leaf);
      scene.add(g);
      return leaf;
    });
    snapScene(scene);

    const player = new Player(camera, world, { walk: 4.2, sprint: 7.6, jump: 5 });
    const machines = new Machines(ctx.audio);
    const gate: Sliding = { open: false, t: 0 }, hutDoor: Sliding = { open: false, t: 0 };
    let near = -1, inside = false, told = 0;

    player.onStep = () => {
      const { x, y, z } = player.pos;
      if (world.inBowl(x, y, z)) plateStep(ctx.audio);
      else footstep(ctx.audio, world.indoors(x, y, z) || inHut(x, y, z));
    };

    const goTo = (i: number) => {
      if (i === near) return;
      near = i;
      const d = DISHES[i];
      interior.group.position.set(d.x, 0, d.z);
      interior.group.rotation.y = d.flip < 0 ? Math.PI : 0;
      leaves.forEach((l, k) => (l.visible = k !== i));
      gate.open = false;
      gate.t = 0;
    };

    /** Is the player close to (x, z) and looking at it? */
    const facing = (x: number, z: number, reach: number) => {
      const dx = x - player.pos.x, dz = z - player.pos.z, d = Math.hypot(dx, dz);
      return d < reach && (d < 0.45 || (-Math.sin(player.yaw) * dx - Math.cos(player.yaw) * dz) / d > 0.4);
    };
    type Target = 'leave' | 'truck' | 'gate' | 'hut' | 'radio' | null;
    const target = (): Target => {
      if (truck.driving) return Math.abs(truck.speed) < 4 ? 'leave' : null;
      if (player.pos.y > 2) return null;
      const d = DISHES[near];
      if (facing(RADIO.x, RADIO.z, 1.9) && inHut(player.pos.x, player.pos.y, player.pos.z)) return 'radio';
      if (facing(HUT_DOOR.x, HUT_DOOR.z, 2.3)) return 'hut';
      if (facing(d.x - 13.6 * d.flip, d.z, 3)) return 'gate';
      const gap = truck.distance(player.pos.x, player.pos.z);
      if (gap < 1.1 || (gap < 2 && facing(truck.pos.x, truck.pos.y, 5))) return 'truck';
      return null;
    };
    /** Nobody gets shut into a doorway. */
    const inDoorway = (x: number, z: number, along: 'x' | 'z') => {
      const dx = Math.abs(player.pos.x - x), dz = Math.abs(player.pos.z - z);
      return along === 'z' ? dz < 1.5 && dx < 1.6 : dx < 1 && dz < 0.7;
    };

    return {
      scene, camera, player,
      hint: 'WASD MOVE  ·  E DRIVE, OPEN DOORS  ·  SPACE JUMP / HANDBRAKE',
      post: { grain: 0.12, fringe: 0, vignette: 0.34, tv: 0, bloom: 0.25 },
      music: 'longBaseline',
      debug: { world, truck, gate, hutDoor, goTo },
      enter() {
        truck.reset();
        tracks.clear();
        dust.clear();
        near = -1;
        goTo(0);
        hutDoor.open = false;
        hutDoor.t = 0;
        world.doorOpen = false;
        player.spawn(START, new THREE.Vector3(-27, 0, 0), 0.33);
      },
      prompt() {
        switch (target()) {
          case 'leave': return '[E] GET OUT';
          case 'truck': return '[E] DRIVE';
          case 'gate': return gate.open ? '[E] CLOSE' : '[E] OPEN';
          case 'hut': return hutDoor.open ? '[E] CLOSE' : '[E] OPEN';
          case 'radio': return '[E] LISTEN';
          default: return '';
        }
      },
      update(dt, t, active) {
        truck.update(dt, t, active);
        if (active) truck.roll(dt);
        if (truck.driving) {
          player.pos.set(truck.pos.x, 0, truck.pos.y);
          truck.camera(camera, dt, active);
        } else player.update(dt, active);
        const { x, y, z } = player.pos;

        goTo(nearestDish(x, z));
        glide(gate, dt, 1.3);
        glide(hutDoor, dt, 0.7);
        world.doorOpen = gate.t > 0.6;
        hut.door.off = hutDoor.t > 0.6;
        interior.setDoor(gate.t);
        hut.setDoor(hutDoor.t);
        interior.update(dt, t);
        hut.update(t);
        dust.update(dt);
        beacons.forEach((b, i) => (b.material.opacity = Math.max(0.08, Math.sin(t * 1.6 - i * 0.55)) ** 2));
        sky.position.copy(camera.position);
        ground.update(camera, { x: truck.pos.x, z: truck.pos.y, yaw: truck.yaw });

        // the music hears it when you go indoors; repeated for pieces that start later
        const now = !truck.driving && (world.indoors(x, y, z) || (inHut(x, y, z) && !hutDoor.open));
        if (active && (now !== inside || t - told > 2)) {
          inside = now;
          told = t;
          ctx.audio.trigger('indoors', { on: now ? 1 : 0 });
        }
        const d = DISHES[near], r = Math.hypot(x - d.x, z - d.z);
        const hum = world.inBowl(x, y, z) ? Math.max(0, 1 - r / 34) ** 1.5
          : world.indoors(x, y, z) ? 0.25 + 0.35 * Math.max(0, 1 - Math.abs(y - HUB_Y / 2) / 7) : 0;
        if (active) machines.set(truck.driving ? truck : null, hum);
      },
      onKey(code) {
        if (code !== 'KeyE') return;
        switch (target()) {
          case 'leave': {
            const spot = truck.exit();
            if (!spot) return;
            carDoor(ctx.audio);
            player.spawn(spot, new THREE.Vector3(spot.x - Math.sin(truck.yaw), 0, spot.z - Math.cos(truck.yaw)), 0.05);
            break;
          }
          case 'truck':
            carDoor(ctx.audio);
            truck.enter(player.yaw);
            break;
          case 'gate':
            if (gate.open && inDoorway(DISHES[near].x - 13.3 * DISHES[near].flip, DISHES[near].z, 'z')) return;
            gate.open = !gate.open;
            slide(ctx.audio, 1.3);
            break;
          case 'hut':
            if (hutDoor.open && inDoorway(HUT_DOOR.x, HUT_DOOR.z, 'x')) return;
            hutDoor.open = !hutDoor.open;
            slide(ctx.audio, 0.6);
            break;
          case 'radio':
            ctx.audio.blip();
            ctx.audio.trigger('tune');
            break;
        }
      },
    };
  },
};
