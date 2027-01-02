import * as THREE from 'three';
import { Player } from '../../core/player';
import { input } from '../../core/input';
import { footstep, grassStep, splash, stroke } from '../../audio/sfx';
import { caption } from '../../ui/caption';
import { Field } from '../shared/field';
import { Kit } from '../shared/kit';
import { drift } from '../shared/particles';
import { Shoals, bedY, buildBay } from './build';
import { Breath, Catch, PEARLS } from './dive';
import { BEDS, FIRE, LEILA, SEAT, SHELL, START, ground } from './layout';
import { KEY, U, material, narrowing, sunMap } from './look';
import { WORDS, clock } from './song';
import { World } from './world';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * The Pearl Fishers, after an engraving of the end of the first act at La Scala,
 * 1886. She sings on her rock to keep the divers safe: while she does, the
 * clouds part, light falls into the bay and the oysters open. When she draws
 * breath it is dark below. Five pearls make a necklace, and the necklace an end.
 */
const SAID = [
  'The first one. The men by the fire stop talking.',
  'She sings a little louder. Or the wind has turned.',
  'Under the palms somebody has begun to listen.',
  'He knows this voice. He has known it for years.',
  'Five. They are strung before you have dried your hands.',
];
const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Space'];

export const pearls: SceneDef = {
  id: 'pearls',
  name: 'The Pearl Fishers',
  blurb: 'Hold your breath and dive for pearls by moonlight while an opera star sings for you, just be back up before she needs a breath herself.',
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.08, 1800);
    const kit = new Kit('pearls', material), bay = buildBay(kit), world = new World(), breath = new Breath(), haul = new Catch(), shoals = new Shoals();
    const casters = [bay.rock, bay.stones, bay.temple, bay.palms];
    const specks = drift({ count: 260, size: 14, velocity: [0.05, 0.10, 0.03], color: 0xd8ecdc, px: 3, opacity: 0.55 });
    const edge = narrowing();
    scene.add(...bay.rest, ...casters, specks.points, edge, camera);
    const player = new Player(camera, world, { eye: 1.65, walk: 4.2, sprint: 7.6, jump: 5.4, gravity: 16, smoothSteps: true });

    /* what you carry hangs in the corner of the picture */
    const bag = BEDS.map((_, i) => { const p = kit.part('pearl'); p.position.set(0.40 - i * 0.058, -0.30, -0.8); p.scale.setScalar(i === 4 ? 0.048 : 0.034); camera.add(p); return p; });
    const string = BEDS.map((_, i) => { const p = kit.part('pearl'), u = (i - 2) / 2; p.position.set(0.36 + u * 0.10, -0.30 + 0.07 * u * u, -0.8); p.scale.setScalar(i === 2 ? 0.055 : 0.04); camera.add(p); return p; });

    let active = false, weight = false, sunk = false, seated = false, done = false, line = -1, finale = 0, wasSwim = false, wasUnder = false, lastStroke = 0, moon = 1, arms = 0, stones = 0, time = 0;
    const drawing = new THREE.Vector2(), mouth = new THREE.Vector3();
    player.onStep = () => { if (player.pos.y < 0.1 && world.waterLevel() > player.pos.y) splash(ctx.audio, 0.12); else if (world.floor === 'sand') grassStep(ctx.audio); else footstep(ctx.audio, world.floor === 'stone'); };

    const now = () => (clock.live && ctx.audio.ctx ? ctx.audio.ctx.currentTime : time);
    const flat = (x: number, z: number) => Math.hypot(player.pos.x - x, player.pos.z - z);
    /** From the swimmer's hands to the oyster. */
    const reach = (i: number) => Math.hypot(flat(BEDS[i][0], BEDS[i][1]), player.pos.y + (player.swimming ? 1.0 : 0.5) - bedY(i)) < (i === 4 ? 3.2 : 2.1);
    const atShell = () => flat(SHELL.x, SHELL.z) < 2.3 && player.pos.y > -0.3;
    const atLeila = () => haul.necklace === 'carried' && flat(LEILA.x, LEILA.z) < 2.5 && player.pos.y > 0.8;
    const atSeat = () => haul.necklace === 'given' && !seated && !done && flat(SEAT.x, SEAT.z) < 2;
    const atStones = () => !weight && !player.swimming && world.onRaft(player.pos.x, player.pos.z);

    const sit = () => {
      seated = true; line = -1;
      ctx.audio.trigger('finale');
      finale = clock.live ? -1 : 0;
      if (!clock.live) clock.begin(time, 1);
      player.vel.set(0, 0, 0);
      player.pos.set(SEAT.x, ground(SEAT.x, SEAT.z), SEAT.z);
      player.yaw = Math.atan2(-(LEILA.x - SEAT.x), -(LEILA.z - SEAT.z)) + 0.1; player.pitch = 0.16;
    };
    const faint = () => {
      if (sunk) return;
      sunk = true;
      ctx.fade(() => {
        const n = haul.lose();
        weight = false; breath.reset();
        world.body.set(SEAT.x, 9, SEAT.z);
        player.spawn(new THREE.Vector3(SEAT.x, -48, SEAT.z), new THREE.Vector3(FIRE.x, 0, FIRE.z), -0.05);
        world.was.copy(player.pos);
        sunk = false;
        caption(n ? `Somebody pulled you out. ${n === 1 ? 'The pearl' : 'The pearls'} sank back to where you found ${n === 1 ? 'it' : 'them'}.` : 'Somebody pulled you out and put you by the fire.', 6);
      }, 0.9);
    };

    return {
      scene, camera, player,
      get goal() {
        if (done || seated) return '';
        const home = haul.count('home'), held = haul.count('carried');
        if (haul.necklace === 'given') return 'There is a place left by the fire';
        if (haul.necklace === 'carried') return 'Climb the rock and give it to her';
        if (haul.necklace === 'strung') return 'The necklace lies in the shell below her rock';
        if (held && home + held === PEARLS) return 'Bring them to the shell below her rock';
        if (held + home === 4 && haul.state[4] === 'bed') return `The last one lies too deep for one breath. Look for the raft, and take a diving stone down with you  ·  ${home} of 5${held ? `  ·  ${held} with you` : ''}`;
        return `While she sings the oysters open. Dive, and bring five pearls to the shell below her rock  ·  ${home} of 5${held ? `  ·  ${held} with you` : ''}`;
      },
      get hint() { return player.swimming ? `WASD SWIM  ·  SHIFT FASTER, COSTS BREATH  ·  C DOWN  ·  SPACE UP  ·  E ${weight ? 'LET GO OF THE STONE' : 'TAKE'}` : 'WASD WALK, SWIM  ·  SHIFT RUN  ·  SPACE JUMP  ·  E USE'; },
      post: { grain: 0, fringe: 0, vignette: 0.16, tv: 0, film: 0.25 },
      music: 'pearls',
      loading: kit.ready.then(() => {
        world.land = new Field(ctx.renderer, [bay.rock, bay.stones, bay.temple], 1, -1, 24, 14);
        sunMap.bake(ctx.renderer, [...casters, ...bay.green], KEY, new THREE.Vector3(1, 2, 0), 30, 4096);
        scene.add(...casters, ...bay.green);
      }),
      debug: {
        haul, breath, world, clock, U, bay, now, BEDS, get weight() { return weight; }, get seated() { return seated; }, get done() { return done; },
        teleport(x: number, y: number, z: number, yaw = player.yaw, pitch = 0) { world.body.set(x, y, z); player.pos.set(x, y, z); player.vel.set(0, 0, 0); player.yaw = yaw; player.pitch = pitch; player.swimming = y < -1; player.onGround = false; world.was.copy(player.pos); },
      },
      enter() {
        haul.reset(); breath.reset();
        weight = sunk = seated = done = wasSwim = wasUnder = false; finale = 0; line = -1; U.uClear.value = 0;
        ctx.audio.trigger('again');
        if (!clock.live) clock.begin(time);
        world.body.set(START.x, 9, START.z);
        player.spawn(new THREE.Vector3(START.x, -50, START.z), new THREE.Vector3(0.1, 0, 0), 0.10);
        world.was.copy(player.pos);
      },
      prompt() {
        if (sunk || seated) return '';
        const air = player.headUnder ? `BREATH  ${'●'.repeat(Math.ceil(breath.share * 8))}${'○'.repeat(8 - Math.ceil(breath.share * 8))}` : '', say = (s: string) => (air ? `${s}  ·  ${air}` : s);
        for (let i = 0; i < PEARLS; i++) if (haul.state[i] === 'bed' && reach(i)) return say(haul.canTake(i) ? '[E] TAKE THE PEARL' : 'SHUT UNTIL SHE SINGS');
        if (weight) return say('[E] LET GO OF THE STONE');
        if (air) return air;
        if (atLeila()) return '[E] GIVE HER THE NECKLACE';
        if (atShell() && haul.count('carried')) return `[E] LAY ${haul.count('carried') > 1 ? 'THEM' : 'IT'} IN THE SHELL`;
        if (atShell() && haul.necklace === 'strung') return '[E] TAKE THE NECKLACE';
        if (atSeat()) return '[E] SIT DOWN BY THE FIRE';
        if (atStones()) return '[E] TAKE A DIVING STONE';
        return '';
      },
      update(dt, t, on) {
        active = on; time = t;
        const m = clock.at(now()), sings = m.singing || haul.necklace === 'given';
        U.uTime.value = t;
        moon += ((sings ? 1 : 0) - moon) * (1 - Math.exp(-(sings ? 0.9 : 1.5) * dt));
        U.uMoon.value = moon;
        U.uClear.value += ((haul.necklace === 'given' ? 1 : haul.count('home') * 0.13) - U.uClear.value) * (1 - Math.exp(-0.4 * dt));
        ctx.renderer.getDrawingBufferSize(drawing);
        U.uPx.value = Math.max(2.6, Math.min(drawing.y, 1600) / 215);
        U.uFire.value = 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 5.3 + 1) + 0.08 * Math.sin(t * 23);

        /* ---------------- you ---------------- */
        world.was.copy(player.pos);
        world.body.copy(player.pos);
        if (seated) {
          player.update(0, false);
          if (on) { const [mx, my] = input.consumeMouse(); player.yaw -= mx * 0.0022; player.pitch = THREE.MathUtils.clamp(player.pitch - my * 0.0022, -1.2, 1.2); }
          camera.position.set(SEAT.x, player.pos.y + 1.0, SEAT.z); camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
          if (on && MOVE.some((k) => input.keys.has(k)) && line >= 0) { seated = false; done = done || finale > 1; }
        } else if (!sunk) {
          if (player.swimming && weight) player.vel.y = Math.min(player.vel.y, -6.4);
          if (player.headUnder && !sings) { player.vel.x += Math.sin(t * 0.7) * 1.5 * dt - 0.5 * dt; player.vel.z += Math.cos(t * 0.53) * 1.5 * dt; }
          player.update(dt, on);
        }
        if (player.swimming && !wasSwim) splash(ctx.audio, Math.min(1, 0.3 + Math.abs(player.vel.y) * 0.1));
        if (player.headUnder !== wasUnder && player.swimming) splash(ctx.audio, 0.3);
        wasSwim = player.swimming; wasUnder = player.headUnder;
        if (player.swimming && on && t - lastStroke > 0.95 && player.vel.length() > 1.4) { lastStroke = t; stroke(ctx.audio, player.headUnder); }
        if (weight && player.swimming && player.pos.y + 1 - ground(player.pos.x, player.pos.z) < 1.3) { weight = false; stones++; splash(ctx.audio, 0.2); }
        // under the dome there is a second surface, but water all around
        U.uUnder.value = camera.position.y < 0 && (player.headUnder || camera.position.y < -2) ? 1 : 0;
        const hurry = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
        if (on && !sunk && breath.tick(dt, player.headUnder, hurry && player.vel.length() > 3.8, weight)) faint();
        U.uBreath.value = player.headUnder ? breath.share : Math.max(breath.share, 0.5);
        edge.visible = player.headUnder && breath.share < 0.56;
        specks.points.visible = U.uUnder.value > 0.5;
        specks.update(camera, t);
        bay.pool.visible = U.uUnder.value > 0.5;

        /* ---------------- oysters and pearls ---------------- */
        haul.tick(dt, sings);
        bay.oysters.forEach((o, i) => {
          const there = haul.state[i] === 'bed', e = haul.open[i] * haul.open[i] * (3 - 2 * haul.open[i]);
          o.lid.rotation.x = -0.02 - e * 1.05;
          o.pearl.visible = there;
          U.uOpen.value[i] = there ? e : 0;
          U.uBed.value[i].set(BEDS[i][0], bedY(i) + 0.2 * o.size, BEDS[i][1]);
          bag[i].visible = haul.state[i] === 'carried' && !seated;
          bay.brought[i].visible = haul.state[i] === 'home' && (haul.necklace === 'none' || haul.necklace === 'strung');
          string[i].visible = haul.necklace === 'carried';
          bay.worn[i].visible = haul.necklace === 'given';
        });

        /* ---------------- everybody else ---------------- */
        const sway = moon * Math.sin(t * 0.55);
        bay.leila.rotation.set(0.02 * sway, -0.12 + 0.07 * Math.sin(t * 0.31), 0.03 * sway);
        bay.leila.scale.set(0.92, 0.92 * (1 + 0.006 * Math.sin(t * 2.1)), 0.92);
        arms += ((sings ? 0 : 1) - arms) * (1 - Math.exp(-1.1 * dt));
        bay.arms.rotation.x = arms * 1.25 + 0.05 * Math.sin(t * 0.8);
        bay.boats.forEach((b, i) => { b.position.y = 0.05 * Math.sin(t * 0.9 + i * 2); b.rotation.x = 0.05 * Math.sin(t * 0.7 + i) * (1.6 - moon * 0.6); b.rotation.z = 0.025 * Math.sin(t * 0.9 + i * 3); });
        bay.raft.rotation.x = 0.008 * Math.sin(t * 0.8);
        bay.weights.forEach((w, i) => { w.visible = i >= (stones % 3) + (weight ? 1 : 0) || i > 1; });
        shoals.update(bay.fish, t);

        /* ---------------- the song, at the end ---------------- */
        if (haul.necklace === 'given' && seated) {
          if (finale < 0) { if (m.bar < 2 && m.half === 0 && clock.quiet === 1) finale = 0; }
          if (finale >= 0) {
            const words = WORDS[m.half], k = words.reduce((a, w, i) => (m.bar >= w.bar ? i : a), -1), id = m.half * 4 + k;
            if (m.singing && id > line) { line = id; caption(`${words[k].french}   ${words[k].english}`, 7); if (id === 7) finale = 2; }
          }
          if (finale === 2 && !m.singing) { done = true; finale = 3; caption('THE PEARL FISHERS  ·  Georges Bizet, 1863', 9); }
        }
        mouth.set(LEILA.x, LEILA.y + 1.5, LEILA.z);
        ctx.audio.trigger('near', { d: mouth.distanceTo(camera.position) });
      },
      onKey(code) {
        if (!active || sunk || seated || code !== 'KeyE') return;
        for (let i = 0; i < PEARLS; i++) if (reach(i) && haul.take(i)) { ctx.audio.trigger('take'); weight = false; return; }
        if (weight) { weight = false; stones++; return; }
        if (atLeila()) { haul.give(); ctx.audio.trigger('given'); caption('LEÏLA  ·  I knew he was there. I heard him listening.', 7); return; }
        if (atShell()) {
          const got = haul.bring();
          if (got.length) { const n = haul.count('home'); ctx.audio.trigger('pearl', { n }); caption(SAID[n - 1], 6); return; }
          if (haul.lift()) { ctx.audio.trigger('take'); return; }
        }
        if (atSeat()) { sit(); return; }
        if (atStones()) { weight = true; footstep(ctx.audio, true); }
      },
    };
  },
};
