import * as THREE from 'three';
import { Player } from '../../core/player';
import { snowStep } from '../../audio/sfx';
import { bell as bellVoice, mtof } from '../../audio/synth';
import { drift } from '../shared/particles';
import { Kit } from '../shared/kit';
import { Crowd, Crows, Man, buildBells, buildCathedral } from './build';
import { START, TOWERS } from './layout';
import { U, buildSky, material } from './look';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * A Thousand Steeples: an old photograph you can walk around in. A man in a
 * hat on the snowy ridge of a cathedral, and five bells nobody has rung for a
 * long time. Seen from behind him.
 */
const FOG = 0.0105, CLEAR = 0.0042;
const PRINTS = 220;

export const steeples: SceneDef = {
  id: 'steeples',
  name: 'A Thousand Steeples',
  blurb: 'Step into an old photograph and ring its five bells to see who comes out of the fog.',
  effects: { pixels: 0, tv: 0, sfx: 0.9 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.15, 1800);
    const kit = new Kit('steeples', material), { world, objects } = buildCathedral(kit);
    const bells = buildBells(scene, kit), man = new Man(kit), crows = new Crows(), crowd = new Crowd(kit);
    const snow = drift({ count: 900, size: 26, velocity: [0.7, -0.8, 0.25], color: 0xf2f2f2, px: 7, opacity: 0.6 });

    // his footprints
    const printMat = new THREE.MeshBasicMaterial({ color: 0x303030, transparent: true, opacity: 0.6, depthWrite: false });
    const prints = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 10).scale(0.75, 1.6, 1).rotateX(-Math.PI / 2), printMat, PRINTS);
    prints.frustumCulled = false;
    prints.renderOrder = 1;
    const nowhere = new THREE.Matrix4().makeScale(0, 0, 0), mark = new THREE.Matrix4();
    scene.add(buildSky(), ...objects, man.group, crows.mesh, crowd.group, snow.points, prints);

    const player = new Player(camera, world, { walk: 3.1, sprint: 5.6, jump: 6, eye: 1.7, smoothSteps: true });
    let foot = 0, dist = 9, rung = 0, dawn = 0, falling = false, told = 0, safeFor = 0;
    const safe = new THREE.Vector3(), older = new THREE.Vector3(), home = new THREE.Vector3(), target = new THREE.Vector3();
    man.onStep = (side) => {
      snowStep(ctx.audio);
      const { x, y, z } = player.pos, s = side * 0.12;
      foot++;
      mark.makeRotationY(man.yaw).setPosition(x + Math.cos(man.yaw) * s, y + 0.085, z - Math.sin(man.yaw) * s);
      prints.setMatrixAt(foot % PRINTS, mark);
      prints.instanceMatrix.needsUpdate = true;
    };

    const nearBell = () => TOWERS.findIndex((t) => Math.hypot(player.pos.x - t.x, player.pos.z - t.z) < 3.8 && Math.abs(player.pos.y - t.y) < 2);

    const toll = (note: number, level: number, delay: number, far: boolean) => {
      const c = ctx.audio.ctx;
      if (!c || c.state !== 'running') return;
      const t = c.currentTime + delay;
      if (!far) bellVoice(c, ctx.audio.sfxBus, t, mtof(note), level, 2.6);
      bellVoice(c, ctx.audio.sfxWet, t, mtof(note), level * (far ? 1 : 0.8), 3);
    };
    const ring = (i: number) => {
      const b = bells[i];
      if (Math.abs(b.swing) > 0.3) return;
      b.speed = 2.7;
      crows.startle();
      const note = TOWERS[i].note;
      for (let k = 0; k < 4; k++) toll(note, 1.5 * 0.72 ** k, 0.35 + k * 1.55, false);
      if (!b.rung) {
        b.rung = true;
        rung++;
        crowd.call(rung, TOWERS[i].x, TOWERS[i].z);
        // somewhere out there another tower answers
        for (let k = 0; k < 3; k++) toll(note + 7, 0.3, 4.2 + k * 1.9, true);
        if (rung === bells.length) TOWERS.forEach((t, n) => { for (let k = 0; k < 4; k++) toll(t.note + (k % 2 ? 12 : 0), 0.34, 7 + n * 0.55 + k * 2.75, true); });
      }
    };

    /** Orbits behind him; comes closer when stone is in the way. */
    const inside = (x: number, y: number, z: number) => world.solids.some((s) => x > s.x0 - 0.25 && x < s.x1 + 0.25 && y > s.y0 - 0.25 && y < s.y1 + 0.25 && z > s.z0 - 0.25 && z < s.z1 + 0.25);
    const follow = (dt: number, snap = false) => {
      const cp = Math.cos(player.pitch), s = Math.sin(player.yaw), c = Math.cos(player.yaw);
      target.set(player.pos.x, player.camera.position.y + 0.35, player.pos.z);
      const dx = s * cp, dy = -Math.sin(player.pitch), dz = c * cp;
      let d = 0.8;
      while (d < 9.2 && !inside(target.x + dx * d, target.y + dy * d, target.z + dz * d)) d += 0.2;
      dist = snap || d < dist ? d : dist + (d - dist) * (1 - Math.exp(-2.5 * dt));
      camera.position.set(target.x + dx * dist, target.y + dy * dist, target.z + dz * dist);
      man.group.visible = dist > 1.3;
    };

    return {
      scene, camera, player,
      get goal() { return rung < bells.length ? `Ring the five bells  ·  ${rung} of ${bells.length}` : ''; },
      hint: 'WASD WALK  ·  MOUSE LOOK  ·  SPACE JUMP  ·  E RING',
      post: { grain: 0, film: 1, fringe: 0, vignette: 0.55, tv: 0, bloom: 0.3, photo: 1 },
      music: 'steeples',
      loading: kit.ready,
      debug: { world, bells, TOWERS, ring, man, crowd, get rung() { return rung; }, get dawn() { return dawn; } },
      enter() {
        rung = dawn = 0;
        falling = false;
        crowd.reset();
        for (const b of bells) { b.rung = false; b.swing = b.speed = 0; }
        for (let i = 0; i < PRINTS; i++) prints.setMatrixAt(i, nowhere);
        prints.instanceMatrix.needsUpdate = true;
        U.uFog.value = FOG;
        U.uDawn.value = U.uLit.value = 0;
        player.spawn(new THREE.Vector3(START.x, START.y - 50, START.z), new THREE.Vector3(0, 0, -20), -0.2);
        // he looks out to the left, as in the photograph
        man.yaw = 1.05;
        safe.copy(player.pos);
        older.copy(player.pos);
        man.update(0, 0, player.pos, 0, 0, true);
        follow(0, true);
      },
      prompt() {
        const i = nearBell();
        return i >= 0 && Math.abs(bells[i].swing) < 0.3 ? '[E] RING THE BELL' : '';
      },
      update(dt, t, active) {
        player.update(dt, active);
        man.update(dt, t, player.pos, player.vel.x, player.vel.z, player.onGround);
        follow(dt);
        crowd.update(dt, t);

        // a slip: back to where he last stood firmly
        if (player.onGround && player.pos.y > -20) {
          safeFor += dt;
          if (safeFor > 0.7) { safeFor = 0; safe.copy(older); older.copy(player.pos); }
        }
        if (!falling && player.pos.y < safe.y - 9) {
          falling = true;
          ctx.fade(() => {
            const yaw = player.yaw, pitch = player.pitch;
            player.spawn(new THREE.Vector3(safe.x, safe.y - 49.8, safe.z), new THREE.Vector3(safe.x - Math.sin(yaw), 0, safe.z - Math.cos(yaw)), pitch);
            older.copy(player.pos);
            follow(0, true);
            falling = false;
          }, 0.5);
        }

        let close = TOWERS[0], best = Infinity;
        bells.forEach((b, i) => {
          b.speed += (-7.5 * Math.sin(b.swing) - 0.13 * b.speed) * dt;
          b.swing += b.speed * dt;
          if (Math.abs(b.swing) < 0.01 && Math.abs(b.speed) < 0.02) b.swing = b.speed = 0;
          b.group.rotation.x = b.swing;
          const d = Math.hypot(TOWERS[i].x - player.pos.x, TOWERS[i].z - player.pos.z);
          if (d < best) { best = d; close = TOWERS[i]; }
        });
        crows.update(dt, home.set(close.x, close.y, close.z));

        // every bell draws the fog back a little
        const part = rung / bells.length, k = 1 - Math.exp(-0.35 * dt);
        U.uFog.value += (FOG * (CLEAR / FOG) ** part - U.uFog.value) * k;
        U.uLit.value += (rung - U.uLit.value) * k;
        dawn += ((rung === bells.length ? 1 : 0) - dawn) * (1 - Math.exp(-0.12 * dt));
        U.uDawn.value = dawn;
        U.uTime.value = t;
        snow.update(camera, t);
        if (active && t - told > 1) { told = t; ctx.audio.trigger('bells', { n: rung }); }
      },
      onKey(code) {
        const i = nearBell();
        if (code === 'KeyE' && i >= 0) ring(i);
      },
    };
  },
};
