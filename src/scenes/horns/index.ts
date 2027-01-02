import * as THREE from 'three';
import { Player } from '../../core/player';
import { footstep, hornBlast, plateStep, slide, snowStep } from '../../audio/sfx';
import { Machines } from '../../audio/machines';
import { buildFlares, buildSky, buildSnow } from './air';
import { Lift } from './lift';
import { loadStation } from './model';
import { buildSea } from './sea';
import { lightFog, shared } from './shading';
import { StationWorld, snowHeight } from './world';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Winter Station: two colossal horns over a freezing shore, a lit station
 * below them and a dish the size of a hill behind. Climb to the roof, ride
 * the lift up into the big horn, or find the lever that sounds it.
 *
 * The station is modelled and lit in Blender: see tools/horns.
 */

const START = new THREE.Vector3(47, 0, 82), LOOK = new THREE.Vector3(4, 0, 18);
const LEVER = { x: 5.95, z: -47.1 };
/** Middle of the watch room's sliding door. */
const DOOR = { x: 10.62, z: -40 };
const BLAST = 7.5;
const ease = (t: number) => t * t * (3 - 2 * t);

export const horns: SceneDef = {
  id: 'horns',
  name: 'Winter Station',
  blurb: 'Ride the lift into a colossal horn above a freezing sea, then find the lever and wake up the whole coast.',
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.12, 1200);
    const world = new StationWorld();
    const lift = new Lift(world);
    const doorSolid = world.boxes.add(10.4, 8, -41.2, 10.9, 10.6, -38.8);

    let indoors = false;
    const sky = buildSky(), flares = buildFlares();
    const snow = [buildSnow(6500, 32, 26, 0.85, 5), buildSnow(170, 9, 46, 0.3, 8)];
    const sea = buildSea(snow, () => indoors);
    scene.background = new THREE.Color(0x3c5358);

    let lever: THREE.Object3D | null = null, glass: THREE.Object3D[] = [];
    let loaded = false, veil = 1;
    const load = async () => {
      const s = await loadStation();
      const all = new THREE.Group();
      all.add(sky, sea, flares, ...snow, s.still);
      lift.attach(all, s.lift, s.leaf);
      glass = [0, 1].map(() => {
        const g = s.glassleaf.clone();
        g.position.set(DOOR.x, 8, DOOR.z);
        all.add(g);
        return g;
      });
      lever = s.lever;
      lever.position.set(LEVER.x, 9.02, LEVER.z);
      all.add(lever);
      // nothing is shown until its shaders are ready: compiled while on screen, they would freeze the menu
      await ctx.renderer.compileAsync(all, camera, scene);
      for (const m of s.maps) {
        ctx.renderer.initTexture(m);
        await new Promise((r) => setTimeout(r, 30));
      }
      scene.add(all);
      loaded = true;
    };
    const loading = load().catch((e) => console.error('Winter Station failed to load', e));

    const player = new Player(camera, world, { walk: 4.0, sprint: 7.4, jump: 4.6, smoothSteps: true });
    const machines = new Machines(ctx.audio);
    let door = 0, blast = -1, answer = false, nextBlast = 0, now = 0, told = -9, where = -1, sounded = false;

    player.onStep = () => {
      const { x, y, z } = player.pos, w = world.indoors(x, y, z);
      if (w === 2) plateStep(ctx.audio);
      else if (w || y > snowHeight(x, z) + 0.05) footstep(ctx.audio, true);
      else snowStep(ctx.audio);
    };
    lift.onDoors = () => slide(ctx.audio, 1.2);

    const sound = () => {
      blast = 0;
      sounded = true;
      answer = false;
      nextBlast = now + 150 + Math.random() * 90;
      hornBlast(ctx.audio, 1, world.indoors(player.pos.x, player.pos.y, player.pos.z) === 1 ? 0.5 : 1);
    };

    type Target = 'ride' | 'call' | 'lever' | null;
    const target = (): Target => {
      const p = player.pos;
      if (!loaded || lift.moving) return null;
      if (lift.inside(p)) return 'ride';
      const at = lift.landing(p);
      if (at !== null) return at === lift.y && lift.doors > 0.5 ? null : 'call';
      const dx = LEVER.x - p.x, dz = LEVER.z - p.z, d = Math.hypot(dx, dz);
      if (Math.abs(p.y - 8) < 0.6 && d < 1.7 && (-Math.sin(player.yaw) * dx - Math.cos(player.yaw) * dz) / d > 0.4 && blast < 0) return 'lever';
      return null;
    };

    return {
      scene, camera, player, loading,
      get goal() { return sounded ? '' : 'Find the lever that sounds the horn'; },
      hint: 'WASD MOVE  ·  E USE  ·  THE LIFT GOES UP INTO THE HORN',
      post: { grain: 0.3, fringe: 0, vignette: 0.3, tv: 0, bloom: 0.55, edgeFringe: 1 },
      music: 'winterStation',
      debug: { world, lift, sound, shared, ready: () => loaded && veil < 0.01 },
      enter() {
        lift.reset();
        sounded = false;
        door = 0;
        blast = -1;
        nextBlast = now + 50;
        player.spawn(START, LOOK, 0.27);
      },
      prompt() {
        switch (target()) {
          case 'ride': return lift.y > 20 ? '[E] DOWN' : '[E] UP';
          case 'call': return '[E] LIFT';
          case 'lever': return '[E] SOUND THE HORN';
          default: return '';
        }
      },
      update(dt, t, active) {
        now = t;
        shared.uTime.value = t;
        if (loaded && veil > 0) veil = Math.max(0, veil - dt / 0.8);
        shared.uVeil.value = ease(veil);

        lift.update(dt);
        player.update(dt, active);
        const { x, y, z } = player.pos;

        // the watch room's door opens by itself
        const close = Math.hypot(x - DOOR.x, z - DOOR.z) < 2.6 && Math.abs(y - 8) < 1;
        if (active && close && door === 0) slide(ctx.audio, 0.5);
        door = THREE.MathUtils.clamp(door + (close ? dt : -dt) / 0.6, 0, 1);
        doorSolid.off = door > 0.5;
        glass.forEach((g, i) => { g.position.z = DOOR.z + (i ? 0 : -1.2) + (i ? 1 : -1) * ease(door) * 1.12; });

        // red beacons breathe slowly and burn while the horn sounds
        const beat = 0.5 + 0.5 * Math.sin(t * 1.25);
        let red = 0.45 + 0.75 * beat * beat;
        if (blast >= 0) {
          blast += dt;
          if (!answer && blast > BLAST + 2.5) {
            answer = true;
            if (active) hornBlast(ctx.audio, 0.84, 0.45);
          }
          const env = THREE.MathUtils.smoothstep(blast, 0, 0.8) * (1 - THREE.MathUtils.smoothstep(blast, BLAST - 1.5, BLAST));
          red = THREE.MathUtils.lerp(red, 1.7, env);
          // you feel it more the nearer you stand to the mouth
          const near = world.inHorn(x, y, z) ? 1 : 1 / (1 + Math.hypot(x, y - 34, z - 28) / 40);
          const k = env * near * 0.006;
          camera.rotation.x += Math.sin(t * 71) * k;
          camera.rotation.z += Math.sin(t * 57 + 1) * k;
          if (blast > BLAST + 10) blast = -1;
        } else if (active && t > nextBlast) sound();
        shared.uRed.value = red;
        lightFog(camera.position);
        if (lever) lever.rotation.x = blast >= 0 && blast < 2.4 ? 0.75 * Math.sin((Math.min(blast, 2.4) / 2.4) * Math.PI) ** 0.5 : 0;

        sky.position.copy(camera.position);
        // the music hears where you are; repeated for pieces that start later
        const w = world.indoors(x, y, z);
        indoors = w === 1;
        if (active && (w !== where || t - told > 2)) {
          where = w;
          told = t;
          ctx.audio.trigger('indoors', { on: w });
        }
        if (active) machines.set(null, lift.moving && lift.inside(player.pos) ? 0.75 : w === 2 ? 0.28 * (1 - z / 34) : w ? 0.16 : 0);
      },
      onKey(code) {
        if (code !== 'KeyE') return;
        switch (target()) {
          case 'ride': lift.call(); break;
          case 'call': lift.call(lift.landing(player.pos)!); break;
          case 'lever': sound(); break;
        }
      },
    };
  },
};
