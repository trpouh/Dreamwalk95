import * as THREE from 'three';
import { Player } from '../../core/player';
import { input } from '../../core/input';
import { clamp, smoothstep } from '../../core/noise';
import { footstep } from '../../audio/sfx';
import { caption } from '../../ui/caption';
import { buildFlares, buildMotes, buildSky } from './air';
import { Hunt, NEEDED } from './hunt';
import { loadHollow } from './model';
import { buildFirs, buildTufts } from './plants';
import plan from './plan.json';
import { shared } from './shading';
import { breathe, creep, lanternClick, mossStep, part, reveal, seized } from './sounds';
import { buildCurtain, buildFeelers, buildKeepsakes, buildWalkers } from './threads';
import { LAST, TRACES, buildMarks } from './traces';
import { buildLantern, buildVisor } from './visor';
import { HollowWorld } from './world';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Mushroom Hollow: a village of giant mushrooms in a wet, foggy forest. Your
 * lantern shows what a lost expedition left behind, and draws the mycelium
 * towards you. The rules are in hunt.ts; the place is modelled and lit in
 * Blender, see tools/hollow.
 */

const START = new THREE.Vector3(0, 0, 0), LOOK = new THREE.Vector3(0, 0, -10);
const [HX, , HZ] = plan.shrooms.hall;

/** Draws everything once into a few pixels, a piece per frame: the first draw sends a piece to the graphics card. */
async function warmUp(renderer: THREE.WebGLRenderer, g: THREE.Group, camera: THREE.Camera): Promise<void> {
  const parts: (THREE.Mesh | THREE.Points)[] = [];
  g.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) parts.push(o); });
  const tiny = new THREE.WebGLRenderTarget(4, 4), stage = new THREE.Scene();
  stage.matrixWorldAutoUpdate = false;
  g.updateMatrixWorld(true);
  for (const o of parts) {
    const { parent, frustumCulled } = o, at = parent!.children.indexOf(o), old = renderer.getRenderTarget();
    // lent to an empty scene for one draw, then put back in its place
    stage.children = [o];
    o.frustumCulled = false;
    renderer.setRenderTarget(tiny);
    renderer.render(stage, camera);
    renderer.setRenderTarget(old);
    o.frustumCulled = frustumCulled;
    stage.children = [];
    parent!.children[at] = o;
    await new Promise((r) => setTimeout(r, 12));
  }
  tiny.dispose();
}

export const hollow: SceneDef = {
  id: 'hollow',
  name: 'Mushroom Hollow',
  blurb: 'Wander through a village of giant mushrooms by lantern light, but switch it off when something starts wandering after you.',
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.08, 1200);
    const world = new HollowWorld(), hunt = new Hunt();
    scene.background = new THREE.Color(0x2c3d3c);

    const sky = buildSky(), feelers = buildFeelers(), curtain = buildCurtain(), keepsakes = buildKeepsakes(), walkers = buildWalkers();
    const marks = buildMarks(), visor = buildVisor(), lantern = buildLantern();
    // what belongs to the player is hidden while the world plays behind the menu
    const worn = new THREE.Group();
    worn.add(visor.mesh, lantern.group);
    worn.visible = false;
    let tufts: ReturnType<typeof buildTufts> | null = null, loaded = false, veil = 1;
    const load = async () => {
      const { all, ground } = await loadHollow();
      tufts = buildTufts(ground);
      tufts.update(START.x, START.z);
      const lamps = [
        ...plan.lanterns.map((l) => [...l, 0.95]),
...plan.hanging.map((l) => [...l, 1.5]),
        // sparks around the caps
        ...Array.from({ length: 60 }, (_, i) => { const m = Object.values(plan.shrooms)[[2, 3, 5, 5, 4, 0][i % 6]], a = i * 2.4, q = m[3] * (0.35 + 0.6 * ((i * 0.618) % 1)); return [m[0] + Math.sin(a) * q, m[1] - m[3] * 0.3 - ((i * 0.37) % 1) * 14, m[2] + Math.abs(Math.cos(a)) * q, 0.16]; }),
      ];
      const g = new THREE.Group();
      g.add(all, tufts.mesh, buildFirs(), sky, buildMotes(420, 26, 34, 0.75, false), buildMotes(1500, 20, 90, 0.16, true), buildFlares(lamps),
        feelers.mesh, curtain.mesh, keepsakes.mesh, walkers.mesh, marks.mesh, worn);
      // compiled before it is shown, or the menu would freeze
      worn.visible = true;
      await ctx.renderer.compileAsync(g, camera, scene);
      await warmUp(ctx.renderer, g, camera);
      worn.visible = false;
      scene.add(g);
      loaded = true;
    };
    const loading = load().catch((e) => console.error('Mushroom Hollow failed to load', e));

    const player = new Player(camera, world, { walk: 3.4, sprint: 6.4, jump: 4.6, smoothSteps: true });
    let lit = false, lamp = 0, bob = 0, caught = -1, drawn = 0, ending = -1, told = -9, was = '', sent = -1, creepAt = 0, breathAt = 0, inhale = true, breath = 0;

    const where = () => world.place(player.pos.x, player.pos.y, player.pos.z);
    const middle = () => Math.hypot(player.pos.x - HX, player.pos.z - HZ) < 2.4 && Math.abs(player.pos.y - plan.hall.y) < 1.5;
    player.onStep = () => (where() === 'moss' ? mossStep : (a: typeof ctx.audio) => footstep(a, true))(ctx.audio);

    const setLamp = (on: boolean) => {
      if (lit === on) return;
      lit = on;
      lanternClick(ctx.audio, on);
    };
    /** The trace in reach, if lantern light falls on it. */
    const target = (): number => {
      if (!lit || caught >= 0 || ending >= 0) return -1;
      return TRACES.findIndex((t, i) => {
        if (hunt.read.has(i) && !hunt.over) return false;
        const dx = t.x - camera.position.x, dy = t.y - camera.position.y, dz = t.z - camera.position.z, d = Math.hypot(dx, dy, dz);
        if (d > 3.1) return false;
        const cp = Math.cos(player.pitch);
        return (-Math.sin(player.yaw) * cp * dx + Math.sin(player.pitch) * dy - Math.cos(player.yaw) * cp * dz) / d > 0.72;
      });
    };
    const respawn = () => {
      player.spawn(START, LOOK, 0.236);
      tufts?.update(START.x, START.z);
    };

    return {
      scene, camera, player, loading,
      get goal() { return hunt.over || ending >= 0 ? '' : hunt.open ? 'The hall is open' : `Find out what happened to them  ·  ${hunt.read.size} of ${NEEDED}`; },
      hint: 'WASD WALK  ·  F LANTERN  ·  E READ  ·  BE STILL IN THE DARK',
      post: { grain: 0.35, fringe: 0, vignette: 0.42, tv: 0, bloom: 0.55, edgeFringe: 1 },
      music: 'hollow',
      debug: { world, hunt, shared, player, TRACES, keepsakes, get lit() { return lit; }, get ending() { return ending; }, get drawn() { return drawn; } },
      enter() {
        hunt.reset();
        keepsakes.clear();
        TRACES.forEach((_, i) => marks.done(i, false));
        world.curtain = true;
        lit = false;
        lamp = drawn = breath = 0;
        caught = ending = sent = -1;
        shared.uWake.value = shared.uThreads.value = 0;
        walkers.show.value = 0;
        caption('');
        ctx.audio.trigger('asleep');
        respawn();
      },
      prompt() {
        if (!loaded || caught >= 0) return '';
        if (target() >= 0) return '[E] READ';
        if (!hunt.over && ending < 0 && middle()) return lit ? '[F] PUT OUT THE LANTERN' : 'STAND STILL';
        return '';
      },
      update(dt, t, active) {
        shared.uTime.value = t;
        if (loaded && veil > 0) veil = Math.max(0, veil - dt / 1.2);
        shared.uVeil.value = veil * veil * (3 - 2 * veil);
        worn.visible = active || caught >= 0 || (worn.visible && input.locked);

        const held = caught >= 0 || (ending >= 0 && ending < 6);
        player.update(dt, active && !held);
        const { x, z } = player.pos, speed = held ? 0 : Math.hypot(player.vel.x, player.vel.z), place = where();
        bob += dt * Math.min(speed, 7) * 1.05;

        lamp += ((lit ? 1 : 0) - lamp) * (1 - Math.exp(-dt * (lit ? 5 : 11)));
        const hand = lantern.update(dt, camera, bob, lamp);
        shared.uLamp.value.set(hand.x, hand.y + 0.05, hand.z, lamp < 0.01 ? 0 : lamp * (1 + 0.05 * Math.sin(t * 11) * Math.sin(t * 7.3)));

        if (active && loaded && !held && hunt.step(dt, { lantern: lit, speed, ground: place })) {
          caught = 0;
          lit = false;
          seized(ctx.audio);
        }
        if (caught >= 0 && (active || caught > 0)) {
          const before = caught;
          if (active) caught += dt;
          visor.caught.value = caught < 2.6 ? smoothstep(0, 2.4, caught) : 1 - smoothstep(3.4, 5, caught);
          if (before < 2.6 && caught >= 2.6) {
            keepsakes.add(x, z);
            respawn();
          }
          if (caught > 5) { caught = -1; visor.caught.value = 0; }
        } else visor.caught.value = 0;

        // how the attention shows: a ring of threads that closes in
        const a = hunt.attention, front = 1.0 + 27 * (1 - a) ** 1.25;
        shared.uPrey.value.set(x, z, 0, front);
        const want = hunt.over ? 0 : smoothstep(0.02, 0.22, a) * (place === 'hall' ? 0 : 1);
        shared.uThreads.value += (want - shared.uThreads.value) * (1 - Math.exp(-dt * 2));
        feelers.update(x, z, front);

        // the hall opens once enough is known
        const open = hunt.open || hunt.over;
        if (open && active && drawn === 0) part(ctx.audio);
        drawn = clamp(drawn + (open && active ? dt / 4 : 0), 0, 1);
        curtain.set(drawn * drawn * (3 - 2 * drawn));
        world.curtain = drawn < 0.7;

        // the ending
        if (active && ending < 0 && !hunt.over && middle() && !lit && speed < 0.3) {
          ending = 0;
          ctx.audio.trigger('woken');
        }
        if (ending >= 0) {
          if (active) ending += dt;
          shared.uWake.value = ending < 2 ? 0 : (ending - 2) ** 1.7 * 2.6;
          walkers.show.value = smoothstep(1, 6, ending) * (1 - smoothstep(17, 23, ending));
          if (ending > 7 && !hunt.over) { hunt.over = true; caption(LAST, 8); }
          if (ending > 40) { ending = -1; shared.uWake.value = 1200; }
        } else if (hunt.over) shared.uWake.value = 1200;

        // breath in the helmet, quicker when it is close
        if (active && t > breathAt) {
          const hard = Math.max(a, clamp((speed - 4) / 3, 0, 1) * 0.7);
          breathe(ctx.audio, !inhale, 0.35 + hard * 1.5);
          breathAt = t + (inhale ? 1.3 : 2.3) * (1 - hard * 0.45);
          inhale = !inhale;
        }
        breath += ((inhale ? 0.95 : 0.1) * (0.5 + a * 0.5) - breath) * (1 - Math.exp(-dt * 1.6));
        visor.breath.value = breath;
        if (active && a > 0.15 && !hunt.over && place !== 'hall' && t > creepAt) {
          creep(ctx.audio, a);
          creepAt = t + 2.6 - a * 2.1;
        }

        keepsakes.update(dt);
        sky.position.copy(camera.position);
        tufts?.update(x, z);
        // the music hears it; repeated for pieces that start later
        const spot = place === 'hall' ? 'hall' : place === 'house' && Math.hypot(x - plan.shrooms.house[0], z - plan.shrooms.house[2]) < plan.deck.room + 0.5 ? 'room' : 'out';
        if (active && (Math.abs(a - sent) > 0.04 || spot !== was || t - told > 2)) {
          sent = a; was = spot; told = t;
          ctx.audio.trigger('attention', { v: hunt.over ? 0 : a });
          ctx.audio.trigger('indoors', { v: spot === 'hall' ? 2 : spot === 'room' ? 1 : 0 });
          if (hunt.over) ctx.audio.trigger('woken');
        }
      },
      onKey(code) {
        if (!loaded || caught >= 0) return;
        if (code === 'KeyF' && !(ending >= 0 && ending < 6)) setLamp(!lit);
        if (code !== 'KeyE') return;
        const i = target();
        if (i < 0) return;
        hunt.read.add(i);
        marks.done(i, true);
        reveal(ctx.audio);
        caption(TRACES[i].text, 8);
      },
    };
  },
};
