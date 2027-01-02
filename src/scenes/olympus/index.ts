import * as THREE from 'three';
import { Player } from '../../core/player';
import { input } from '../../core/input';
import { footstep, grassStep, hoot, splash, thunder, wingBeat } from '../../audio/sfx';
import { caption } from '../../ui/caption';
import { Kit } from '../shared/kit';
import { drift } from '../shared/particles';
import { THINGS, buildHall, thing } from './build';
import { APOLLO, ATHENA, Gods, HERMES, Owl, POSEIDON, Storm, ZEUS } from './gods';
import { BOLT, FLIGHT, GODS, HALL, HOLD, ISLET, PERCHES, SEAT, SLABS, START, STONES, STUMP, ground, statueAt } from './layout';
import { SUN, U, cloudsReady, material, mesh, sunMap } from './look';
import { Field } from '../shared/field';
import { World } from './world';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Empty Olympus: a hall for twelve, and nobody in it. You weigh little here.
 * Five of the gods have left something behind; whoever gets theirs back turns
 * from stone to gold and rises among the clouds, and brings a voice along.
 */
const SAID = [
  'HERMES  ·  Keep them on. I have never been good at standing still.',
  'ATHENA  ·  She does not come to everyone. She watched you wait.',
  'APOLLO  ·  Listen. This song is older than any other you could still sing.',
  'POSEIDON  ·  I felt you on the water. You step lightly.',
  'ZEUS  ·  Up there they always run. Sit down, there is a place left.',
];
/** What is carved on the tombstone of Seikilos. */
const SONG = ['While you live, shine.', 'Have no grief at all.', 'Life is only for a little while,', 'and time asks for what it is owed.'];
const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Space'];

export const olympus: SceneDef = {
  id: 'olympus',
  name: 'Empty Olympus',
  blurb: 'Leap weightlessly through the home of the gods, return their lost belongings and let them join your heavenly choir.',
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58.6, innerWidth / innerHeight, 0.12, 2200);
    const kit = new Kit('olympus', material), hall = buildHall(kit), world = new World(), gods = new Gods(), owl = new Owl(PERCHES.length), storm = new Storm();
    const casters = [hall.columns, hall.roof, hall.dais, hall.rocks, hall.ruins, hall.stump, hall.bushes, hall.shrubs, ...hall.statues];
    const motes = drift({ count: 420, size: 30, velocity: [0.25, 0.10, -0.12], color: 0xfff0c4, px: 3, opacity: 0.45 });
    scene.add(...hall.rest, ...casters, hall.islet, ...hall.stones, ...hall.slabs, ...hall.giants, motes.points, camera);
    const player = new Player(camera, world, { eye: 1.65, walk: 5.6, sprint: 11, jump: 6.5, gravity: 5.5, smoothSteps: true });

    /* ---------------- their things: lost, carried in front of you, or given back ---------------- */
    const things = GODS.map((_, i) => { const t = thing(kit, i); scene.add(t.group); return t; });
    const given = GODS.map((_, i) => { const t = thing(kit, i); t.group.position.set(HOLD[i][0], HOLD[i][1], HOLD[i][2]); hall.statues[i].add(t.group); return t.group; });
    given[APOLLO].rotation.y = -0.3;
    const spot = GODS.map(() => new THREE.Vector3()), tmp = new THREE.Vector3(), flat = (v: THREE.Vector3) => Math.hypot(v.x - player.pos.x, v.z - player.pos.z);
    const bag = new THREE.Group();
    camera.add(bag);
    const SMALL = [0.42, 0.42, 0.32, 0.14, 0.22];

    const bolts = mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xfff6d2, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
    bolts.visible = false;
    scene.add(bolts);
    /** A jagged line from the sky, as two crossed ribbons. */
    const strike = (x: number, y: number, z: number) => {
      const v: number[] = [];
      let px = x, pz = z;
      for (let k = 0; k < 16; k++) {
        const nx = x + (Math.random() - 0.5) * (k + 1) * 1.1, nz = z + (Math.random() - 0.5) * (k + 1) * 1.1, a = y + k * 6, b = a + 6, w = 0.07 + k * 0.012;
        for (const [dx, dz] of [[w, 0], [0, w]]) v.push(px - dx, a, pz - dz, px + dx, a, pz + dz, nx + dx, b, nz + dz, px - dx, a, pz - dz, nx + dx, b, nz + dz, nx - dx, b, nz - dz);
        px = nx; pz = nz;
      }
      bolts.geometry.dispose();
      bolts.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      bolts.visible = true;
    };

    let hop = 0, hopT = 1, beats = 0, seated = false, sung = -1, songT = 0, risen = 0, flown = 1, headYaw = 0, looked = false, active = false, told = 0, wasAir = false;
    const hopFrom = new THREE.Vector3(), owlFrom = new THREE.Vector3(), safe = new THREE.Vector3(), tossFrom = new THREE.Vector3();
    let toss = -1;
    player.onStep = () => { if (world.floor === 'grass') grassStep(ctx.audio); else if (world.floor === 'sea') splash(ctx.audio, 0.12); else footstep(ctx.audio, true); };

    const standing = (x: number, z: number) => Math.max(ground(x, z), world.low?.at(x, z) ?? -99);
    const perchAt = (i: number, out: THREE.Vector3) => { const [x, , z] = PERCHES[i]; return out.set(x, standing(x, z), z); };
    const near = (i: number) => gods.state[i] === 'lost' && (i !== ZEUS || gods.risen) && (i !== HERMES || (hop === FLIGHT.length - 1 && hopT >= 1)) && (i !== ATHENA || flown >= 1)
      && flat(spot[i]) < (i === ATHENA ? 3 : 2.4) && Math.abs(spot[i].y - player.pos.y) < 4;
    const atStatue = (i: number) => { const [x, z] = statueAt(i); return gods.state[i] === 'carried' && Math.hypot(player.pos.x - x, player.pos.z - z) < 3.2 && player.pos.y < 5; };
    const atSeat = () => gods.home === 5 && !seated && Math.hypot(player.pos.x - SEAT.x, player.pos.z - SEAT.z) < 2.2 && player.pos.y < 5;

    /** Looking up slides the picture like a view camera's rising front: columns stay upright, as they are painted. */
    const lens = () => {
      const p = camera.rotation.x, slide = p * Math.exp(-((p / 0.62) ** 4));
      camera.rotation.x = p - slide;
      camera.updateProjectionMatrix();
      const m = camera.projectionMatrix;
      m.elements[9] = m.elements[5] * Math.tan(slide);
      camera.projectionMatrixInverse.copy(m).invert();
    };

    const give = (i: number) => {
      gods.give(i);
      ctx.audio.trigger('god', { i });
      caption(SAID[i], 7);
      if (gods.risen && gods.state[ZEUS] === 'lost') setTimeout(() => { if (gods.risen && gods.state[ZEUS] === 'lost') { ctx.audio.trigger('rise'); risen = Math.max(risen, 0.001); } }, 2500);
    };
    const sit = () => {
      if (!gods.sit()) return;
      seated = true; sung = -1; songT = 0;
      player.yaw = 0; player.pitch = 0.16;
      player.pos.set(SEAT.x, 1.5, SEAT.z); player.vel.set(0, 0, 0);
    };

    return {
      scene, camera, player,
      get goal() {
        if (gods.seated) return '';
        if (gods.home === 5) return 'One place is still free';
        if (gods.risen) return gods.state[ZEUS] === 'carried' ? 'Bring the thunderbolt down to its owner' : 'The stones are rising. Something burns on the roof';
        return `Five gods have left something behind. Bring it back to them  ·  ${gods.home} of 5`;
      },
      get hint() { return `WASD MOVE  ·  SHIFT RUN  ·  SPACE JUMP${gods.winged ? ', AND AGAIN IN THE AIR' : ''}  ·  E TAKE / GIVE`; },
      post: { grain: 0, fringe: 0, vignette: 0.22, tv: 0, bloom: 0.2, film: 0.35, oil: 0.45 },
      music: 'olympus',
      loading: Promise.all([kit.ready, cloudsReady]).then(() => {
        world.low = new Field(ctx.renderer, [hall.dais, hall.rocks, hall.ruins, hall.stump], 0, 22, 125, 60);
        world.roof = new Field(ctx.renderer, [hall.roof], 0, 30, 125, 110);
        sunMap.bake(ctx.renderer, casters, SUN, new THREE.Vector3(0, 36, 26), 158, 4096);
        scene.add(...casters);
        for (const [i, [x, z]] of FLIGHT.entries()) if (!i) spot[HERMES].set(x, standing(x, z), z);
      }),
      debug: {
        gods, owl, storm, world, spot, STONES, THINGS, U, hall, get toss() { return toss; }, get hop() { return hop; }, get risen() { return risen; }, set risen(v: number) { risen = v; },
        teleport(x: number, z: number, y = 50, yaw = player.yaw, pitch = 0.1) { player.spawn(new THREE.Vector3(x, y - 50, z), new THREE.Vector3(x - Math.sin(yaw), 0, z - Math.cos(yaw)), pitch); },
      },
      enter() {
        gods.reset(); owl.reset(); storm.reset();
        hop = 0; hopT = flown = 1; risen = 0; seated = false; toss = -1; looked = false;
        U.uGod.value.fill(0); U.uHome.value.fill(0); U.uGlory.value = 0;
        world.sunk.fill(0); world.up.fill(0); world.calm = false;
        player.spawn(new THREE.Vector3(START.x, -50, START.z), new THREE.Vector3(START.x + 0.4, 0, 0), 0.29);
        safe.copy(player.pos); world.was.copy(player.pos);
        lens();
      },
      prompt() {
        if (seated || toss >= 0) return '';
        for (let i = 0; i < 5; i++) {
          if (near(i)) return `[E] TAKE THE ${GODS[i].thing}`;
          if (atStatue(i)) return `[E] GIVE ${GODS[i].name} THE ${GODS[i].thing}`;
        }
        if (atSeat()) return '[E] SIT DOWN';
        if (gods.state[ATHENA] === 'lost' && flown >= 1 && flat(spot[ATHENA]) < 15) return owl.looking ? 'SHE LOOKS AT YOU. STAND STILL' : looked ? 'SHE LOOKS AWAY' : '';
        return '';
      },
      update(dt, t, on) {
        active = on;
        U.uTime.value = t;
        const slow = 1 - Math.exp(-0.55 * dt);

        /* ---------------- you ---------------- */
        world.was.copy(player.pos);
        world.calm = gods.state[POSEIDON] === 'carried' || gods.state[POSEIDON] === 'home';
        if (seated) {
          songT += dt;
          const line = Math.floor((songT - 2.5) / 5.2);
          if (line !== sung && line >= 0 && line < SONG.length) { sung = line; caption(SONG[line], 4.9); }
          const y = player.pos.y;
          player.update(dt, false);
          if (on) { const [mx, my] = input.consumeMouse(); player.yaw -= mx * 0.0022; player.pitch = THREE.MathUtils.clamp(player.pitch - my * 0.0022, -1.2, 1.2); }
          player.pos.y = y; camera.position.set(SEAT.x, 1.5 + 1.35, SEAT.z); camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
          if (on && songT > 1.2 && MOVE.some((k) => input.keys.has(k))) { seated = false; player.pos.set(SEAT.x, 2.03, SEAT.z + 0.1); }
        } else if (toss >= 0) {
          // the sea hands you back
          toss = Math.min(1, toss + dt / 2.1);
          player.update(0, on);
          player.pos.lerpVectors(tossFrom, safe, toss);
          player.pos.y += Math.sin(toss * Math.PI) * 11;
          camera.position.set(player.pos.x, player.pos.y + 1.65, player.pos.z);
          if (toss >= 1) { toss = -1; player.pos.copy(safe); player.vel.set(0, 0, 0); }
        } else {
          const ground0 = player.onGround;
          player.update(dt, on);
          // wings lift the first step off the ground, too
          if (ground0 && !player.onGround && player.vel.y > 3) { beats = gods.winged ? 1 : 0; if (gods.winged) { player.vel.y += 4; wingBeat(ctx.audio); } }
          if (player.onGround) beats = gods.winged ? 1 : 0;
          player.vel.y = Math.max(player.vel.y, -15);
          const lid = world.above(player.pos.x, player.pos.z, world.was.y + 1.7) - 1.85;
          if (player.vel.y > 0 && player.pos.y > lid) { player.pos.y = Math.max(world.was.y, lid); player.vel.y = 0; }
          if (player.onGround && wasAir && on) footstep(ctx.audio, world.floor !== 'grass');
          if (player.onGround && (world.floor === 'grass' || world.floor === 'stone') && player.pos.y > -0.5 && player.pos.y < 30 && player.pos.z > -76) safe.copy(player.pos);
          if (player.pos.y < -1.7) { toss = 0; tossFrom.copy(player.pos); splash(ctx.audio, 1); }
        }
        wasAir = !player.onGround;
        const walking = Math.hypot(player.vel.x, player.vel.z) > 0.7 || !player.onGround;

        /* ---------------- stones in the sea, slabs in the air ---------------- */
        world.groundHeight(player.pos.x, player.pos.z, player.pos.y);
        const sinking = player.onGround && world.floor === 'sinking' ? world.on : -1;
        STONES.forEach((_, i) => {
          world.sunk[i] = i === sinking ? Math.min(3, world.sunk[i] + dt * 0.55) : Math.max(0, world.sunk[i] - dt * 0.7);
          hall.stones[i].position.y = 0.1 - world.sunk[i] + Math.sin(t * 0.9 + i * 2) * 0.03;
        });
        if (risen > 0) risen = Math.min(SLABS.length + 4, risen + dt * 1.2);
        hall.slabs.forEach((s, i) => {
          const was = world.slab(i, tmp).y;
          world.up[i] = Math.max(0, Math.min(1, (risen - i) / 4));
          world.slab(i, s.position);
          s.rotation.y = world.slabTurn(i);
          // whoever stands on one goes up with it
          if (player.onGround && world.floor === 'slab' && world.on === i) player.pos.y += s.position.y - was;
          s.position.y += world.up[i] * Math.sin(t * 0.7 + i) * 0.04;
        });

        /* ---------------- Hermes' sandals ---------------- */
        if (gods.state[HERMES] === 'lost') {
          const last = hop === FLIGHT.length - 1, p = spot[HERMES];
          if (hopT >= 1 && !last && flat(p) < 6.5) { hop++; hopT = 0; hopFrom.copy(p); wingBeat(ctx.audio); }
          const [x, z] = FLIGHT[hop], y = Math.max(1.5, standing(x, z)) * (Math.hypot(x, z) < 1 ? 1 : 0) + (Math.hypot(x, z) < 1 ? 0 : standing(x, z));
          hopT = Math.min(1, hopT + dt / 1.9);
          const e = hopT * hopT * (3 - 2 * hopT);
          if (hop) { p.set(hopFrom.x + (x - hopFrom.x) * e, hopFrom.y + (y - hopFrom.y) * e + Math.sin(hopT * Math.PI) * 7, hopFrom.z + (z - hopFrom.z) * e); } else p.set(x, y, z);
          const g = things[HERMES].group;
          g.position.copy(p); g.position.y += 0.75 + Math.sin(t * 2.3) * 0.12;
          g.rotation.y = hopT < 1 ? Math.atan2(x - hopFrom.x, z - hopFrom.z) : t * 0.5;
          g.scale.setScalar(2.4);
        }

        /* ---------------- Athena's owl ---------------- */
        if (gods.state[ATHENA] === 'lost') {
          const o = things[ATHENA], p = spot[ATHENA], before = owl.looking, close = flat(p) < 15;
          perchAt(owl.perch, tmp);
          if (flown >= 1) {
            p.copy(tmp);
            if (owl.tick(dt, close && on, walking && flat(p) > 0)) { flown = 0; owlFrom.copy(p); hoot(ctx.audio, 1); wingBeat(ctx.audio); }
            else if (close && owl.looking && !before) { hoot(ctx.audio, 0.5); looked = true; }
          } else {
            flown = Math.min(1, flown + dt / 2.6);
            const e = flown * flown * (3 - 2 * flown);
            p.lerpVectors(owlFrom, tmp, e); p.y += Math.sin(flown * Math.PI) * 6;
          }
          const fly = flown < 1, toYou = Math.atan2(player.pos.x - p.x, player.pos.z - p.z), body = fly ? Math.atan2(tmp.x - owlFrom.x, tmp.z - owlFrom.z) : PERCHES[owl.perch][0] < 0 ? 1 : -1;
          o.group.position.copy(p); o.group.rotation.set(fly ? 0.9 : 0, body, 0); o.group.scale.setScalar(2.3);
          const want = fly ? 0 : (owl.looking ? toYou : toYou + Math.PI) - body, gap = Math.atan2(Math.sin(want - headYaw), Math.cos(want - headYaw));
          headYaw += gap * (1 - Math.exp(-9 * dt));
          o.head!.rotation.y = headYaw;
          o.wings!.forEach((w, k) => { w.visible = fly; w.scale.setScalar(2.1); w.rotation.z = (k ? -1 : 1) * (0.2 + Math.sin(t * 15) * 0.85); });
        }

        /* ---------------- lyre, trident, thunderbolt ---------------- */
        spot[APOLLO].set(STUMP.x, standing(STUMP.x, STUMP.z), STUMP.z);
        spot[POSEIDON].set(ISLET.x, ISLET.top, ISLET.z);
        spot[ZEUS].set(BOLT.x, HALL.top, BOLT.z);
        for (const [i, size, lift] of [[APOLLO, 2.6, 0.25], [POSEIDON, 1.5, -0.25], [ZEUS, 2.3, 1.5]]) if (gods.state[i] === 'lost') {
          const g = things[i].group;
          g.position.copy(spot[i]); g.position.y += lift + (i === POSEIDON ? 0 : Math.sin(t * 1.3 + i) * 0.14);
          g.rotation.set(0, i === POSEIDON ? 0.4 : t * (i === ZEUS ? 1.6 : 0.5), i === POSEIDON ? 0.10 : 0);
          g.scale.setScalar(size);
        }

        /* ---------------- storm ---------------- */
        const over = on && player.pos.y > HALL.top - 1 && gods.state[ZEUS] === 'lost' && gods.risen, hit = storm.tick(dt, over, player.pos.x + player.vel.x * 0.35, player.pos.z + player.vel.z * 0.35);
        if (storm.at) U.uMark.value.set(storm.at[0], storm.at[1], Math.max(0.02, storm.charge)); else U.uMark.value.z = 0;
        if (hit) {
          strike(hit[0], HALL.top, hit[1]);
          U.uFlash.value = 1;
          thunder(ctx.audio, 1);
          const dx = player.pos.x - hit[0], dz = player.pos.z - hit[1], d = Math.hypot(dx, dz);
          if (d < Storm.REACH && player.pos.y < HALL.top + 2.2) { player.onGround = false; player.vel.set((dx / (d || 1)) * 9, 9, (dz / (d || 1)) * 9 + 4); }
        }
        U.uFlash.value *= Math.exp(-7 * dt);
        bolts.visible = U.uFlash.value > 0.12;
        (bolts.material as THREE.MeshBasicMaterial).opacity = Math.min(1, U.uFlash.value * 1.6);

        /* ---------------- what you carry, and who is back ---------------- */
        let slot = 0;
        GODS.forEach((_, i) => {
          const s = gods.state[i], o = things[i], g = o.group;
          given[i].visible = s === 'home';
          if (s === 'lost') { if (g.parent !== scene) { scene.add(g); } g.visible = true; }
          else if (s === 'carried') {
            if (g.parent !== bag) bag.add(g);
            g.visible = !seated;
            o.wings?.forEach((w) => { w.visible = false; });
            if (o.head) o.head.rotation.y = Math.sin(t * 0.6) * 0.9;
            g.scale.setScalar(SMALL[i]);
            g.position.set(0.70, -0.38 + slot * 0.165 + Math.sin(t * 1.5 + i) * 0.008 - (i === POSEIDON ? 0.10 : 0) + (i === ZEUS ? 0.09 : 0), -0.95);
            g.rotation.set(0.1, i === ATHENA ? 0.3 : t * 0.6, 0);
            slot++;
          } else g.visible = false;
          U.uHome.value[i] += ((s === 'home' ? 1 : 0) - U.uHome.value[i]) * (1 - Math.exp(-1.6 * dt));
          U.uGod.value[i] += ((s === 'home' ? 1 : 0) - U.uGod.value[i]) * slow;
          hall.giants[i].visible = U.uGod.value[i] > 0.02;
        });
        U.uGlory.value += ((gods.home / 5) ** 1.6 - U.uGlory.value) * slow;
        motes.update(camera, t);
        if (on && t - told > 1) { told = t; ctx.audio.trigger('high', { y: player.pos.y }); }
        lens();
        // the bag hangs in front of the lens, not of the eye
        bag.position.y = Math.tan(player.pitch * Math.exp(-((player.pitch / 0.62) ** 4))) * 0.95;
      },
      onKey(code) {
        if (!active || toss >= 0 || seated) return;
        if (code === 'Space' && !player.onGround && beats > 0) { beats--; player.vel.y = 8; wingBeat(ctx.audio); }
        if (code !== 'KeyE') return;
        for (let i = 0; i < 5; i++) {
          if (near(i)) { gods.take(i); ctx.audio.trigger('take'); return; }
          if (atStatue(i)) { give(i); return; }
        }
        if (atSeat()) sit();
      },
    };
  },
};
