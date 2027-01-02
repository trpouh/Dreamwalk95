import * as THREE from 'three';
import { Player } from '../../core/player';
import { input } from '../../core/input';
import { settings } from '../../core/settings';
import { pipe } from '../../audio/instruments';
import { grassStep, hoof, unfurl, whistle } from '../../audio/sfx';
import { bell, mtof } from '../../audio/synth';
import { Kit } from '../shared/kit';
import { drift } from '../shared/particles';
import { Foal, Horse } from './horse';
import { buildLand } from './land';
import { DOOR, STONES, TOWER, doorAt, ground } from './layout';
import { SUN, U, material, mesh, paintSky, sunMap } from './look';
import { Rider, type Pose } from './rider';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Amber Hills: golden grass, a horse, and a tower that goes up into the
 * clouds and does not come out again. Five standing stones know a tune; play
 * it back to each of them and the tower lets you in. The way down is a leap.
 */
const LAST = [74, 76, 77, 81, 84, 81, 86];
const ROOF = { x: TOWER.x, z: TOWER.z + 6 };

export const amber: SceneDef = {
  id: 'amber',
  name: 'Amber Hills',
  blurb: 'Gallop through golden grass, charm some old stones with your pipe, then leap off a tower and let your cloak do the rest.',
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.3, 9500);
    const kit = new Kit('amber', material), { land, casters, rest } = buildLand(kit);
    const horse = new Horse(kit, land), foal = new Foal(kit, land), rider = new Rider(kit);
    const motes = drift({ count: 500, size: 34, velocity: [-1.6, 0.12, -0.5], color: 0xfff0c0, px: 3.5, opacity: 0.5 });
    scene.add(paintSky(ctx.renderer), ...casters, ...rest, horse.look.group, foal.look.group, rider.group, motes.points);

    // how much run is left, drawn beside the horse
    const breath = mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uV: { value: 1 }, uA: { value: 0 }, uTired: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy * 2.0; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); v.xy += position.xy * -v.z * 0.055; gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying vec2 vP; uniform float uV, uA, uTired; void main() { float r = length(vP), a = atan(vP.x, vP.y) / 6.2831853 + 0.5, w = fwidth(r);
        float band = smoothstep(0.52, 0.52 + w, r) * (1.0 - smoothstep(0.84, 0.84 + w, r)), back = smoothstep(0.44, 0.44 + w, r) * (1.0 - smoothstep(0.92, 0.92 + w, r));
        vec3 c = mix(vec3(0.98, 0.80, 0.30), vec3(0.85, 0.32, 0.22), uTired); float on = step(a, uV) * band;
        gl_FragColor = vec4(mix(vec3(0.16, 0.14, 0.18), c, on), uA * max(on, back * 0.6)); }`,
    }));
    const ring = (breath.material as THREE.ShaderMaterial).uniforms;
    breath.renderOrder = 20;
    scene.add(breath);

    const player = new Player(camera, land, { walk: 3.8, sprint: 7.4, jump: 6.4, eye: 1.6, smoothSteps: true });
    let riding = true, gliding = false, dist = 24, still = true, idle = 0, playing = 0, told = 0, clear = 0, done = false, busy = false, view = 0, tilt = 0;
    const sung = STONES.map(() => false), eye = new THREE.Vector3(), look = new THREE.Vector3();
    const count = () => sung.filter(Boolean).length;
    horse.look.onHoof = (v) => { if (audible) hoof(ctx.audio, v); };
    let audible = false;
    rider.onStep = () => { if (audible) grassStep(ctx.audio); };

    const at = () => (riding ? horse.pos : player.pos);
    const nearStone = () => STONES.findIndex((s) => Math.hypot(at().x - s.x, at().z - s.z) < 7.5 && at().y < 200);
    const door = doorAt(5), nearDoor = () => at().y < 200 && Math.hypot(at().x - door.x, at().z - door.z) < 9;
    const nearHut = () => player.pos.y > TOWER.top - 2 && Math.hypot(player.pos.x - TOWER.x, player.pos.z - (TOWER.z - 11.5)) < 2.8;
    const nearLast = () => player.pos.y > TOWER.top - 2 && Math.hypot(player.pos.x - ROOF.x, player.pos.z - ROOF.z) < 4.5;
    const nearHorse = () => !riding && player.onGround && Math.hypot(player.pos.x - horse.pos.x, player.pos.z - horse.pos.z) < 2.6 && Math.abs(player.pos.y - horse.pos.y) < 2;

    const spawn = (x: number, z: number, y: number, yaw: number) => {
      player.spawn(new THREE.Vector3(x, y - 50, z), new THREE.Vector3(x - Math.sin(yaw), 0, z - Math.cos(yaw)), -0.12);
      rider.yaw = yaw;
    };
    const dismount = () => {
      const p = new THREE.Vector2(horse.pos.x - Math.cos(horse.yaw) * 1.25, horse.pos.z + Math.sin(horse.yaw) * 1.25);
      land.resolve(p, 0.35, horse.pos.y);
      riding = false;
      spawn(p.x, p.y, 0, horse.yaw);
      player.yaw = view;
      player.pitch = tilt;
    };
    const mount = () => { riding = true; view = player.yaw; tilt = player.pitch; idle = 0; };

    /** He plays a phrase; the stone gives it back an octave down, in bells. */
    const tune = (notes: readonly number[], answer: boolean) => {
      const c = ctx.audio.ctx, step = 0.34;
      playing = notes.length * step + 0.5;
      ctx.audio.trigger('tune', { seconds: playing + 3 });
      if (!c || c.state !== 'running') return;
      notes.forEach((m, i) => {
        const t = c.currentTime + 0.25 + i * step, long = i === notes.length - 1 ? 0.9 : step;
        for (const [bus, v] of [[ctx.audio.sfxBus, 0.2], [ctx.audio.sfxWet, 0.16]] as const) pipe(c, bus, ctx.audio.white, t, long, m, v);
        if (!answer) return;
        for (const [bus, v] of [[ctx.audio.sfxBus, 0.5], [ctx.audio.sfxWet, 0.6]] as const) bell(c, bus, t + playing + 0.3, mtof(m - 12), v, 1.5);
      });
    };

    const useDoor = (up: boolean) => {
      busy = true;
      ctx.fade(() => {
        if (up) { riding = false; spawn(TOWER.x, TOWER.z - 6.5, TOWER.top + 50, Math.PI); }
        else spawn(doorAt(9).x, doorAt(9).z, 0, Math.atan2(-DOOR.x, -DOOR.z));
        busy = false;
        still = false;
        follow(0, true);
      }, 1);
    };

    /** Behind and above, out of the ground and out of the tower. */
    const follow = (dt: number, snap = false) => {
      const yaw = riding ? view : player.yaw, pitch = riding ? tilt : player.pitch, p = at();
      const want = still ? 23 : riding ? 7.6 + Math.abs(horse.speed) * 0.13 : gliding ? 9.5 : 5.6;
      dist = snap ? want : dist + (want - dist) * (1 - Math.exp(-(still ? 9 : 1.4) * dt));
      look.set(p.x, p.y + (riding ? 2.1 : 1.65) + dist * 0.03, p.z);
      const cp = Math.cos(pitch);
      let d = dist;
      for (let i = 0; i < 14; i++) {
        eye.set(look.x + Math.sin(yaw) * cp * d, look.y - Math.sin(pitch) * d, look.z + Math.cos(yaw) * cp * d);
        const inTower = eye.y < TOWER.top + 0.5 && Math.hypot(eye.x - TOWER.x, eye.z - TOWER.z) < TOWER.r + 5 - Math.max(0, eye.y / 45);
        if (!inTower && !land.posts.some((o) => o.r > 0.8 && eye.y < o.top && Math.hypot(eye.x - o.x, eye.z - o.z) < o.r + 0.35)) break;
        d *= 0.86;
      }
      eye.y = Math.max(eye.y, ground(eye.x, eye.z) + 0.55, 0.6);
      camera.position.copy(eye);
      // the opening picture: horse on the left, tower on the right
      const wide = Math.max(0, Math.min(1, (dist - 12) / 11));
      look.x += Math.cos(yaw) * 3.4 * wide; look.z -= Math.sin(yaw) * 3.4 * wide; look.y += 4.4 * wide;
      camera.lookAt(look);
      const f = Math.min(9, riding ? Math.max(0, Math.abs(horse.speed) - 9) * 1.1 : gliding ? 6 : 0) + 42;
      if (Math.abs(f - camera.fov) > 0.02) { camera.fov += (f - camera.fov) * (snap ? 1 : 1 - Math.exp(-2.5 * dt)); camera.updateProjectionMatrix(); }
    };

    return {
      scene, camera, player,
      get goal() {
        if (done) return player.pos.y > 100 ? 'Jump. Your cloak will carry you' : '';
        return count() < STONES.length ? `Play to the five standing stones  ·  ${count()} of ${STONES.length}` : 'The tower is open. Climb it, and play the whole tune';
      },
      hint: 'WASD RIDE  ·  SHIFT GALLOP  ·  SPACE JUMP  ·  E USE  ·  R WHISTLE',
      post: { grain: 0.25, fringe: 0, vignette: 0.3, tv: 0, bloom: 0.3 },
      music: 'amber',
      // shadows are drawn once, when everything stands
      loading: kit.ready.then(() => { sunMap.bake(ctx.renderer, casters, SUN, new THREE.Vector3(0, 60, 0), 700); scene.add(...casters); }),
      debug: {
        land, horse, foal, rider, STONES, TOWER, sung, door,
        get riding() { return riding; }, get gliding() { return gliding; }, get clear() { return clear; },
        teleport(x: number, z: number, yaw: number) { if (riding) horse.place(x, z, yaw); else spawn(x, z, 0, yaw); view = yaw; still = false; follow(0, true); },
      },
      enter() {
        riding = still = true;
        gliding = done = busy = false;
        clear = playing = idle = 0;
        sung.fill(false);
        U.uSung.value.fill(0);
        U.uOpen.value = 0;
        U.uCloud.value.z = 1;
        horse.place(0, 0, -0.12);
        foal.place(6.4, -3.2, -1.35);
        player.spawn(new THREE.Vector3(0, -50, 0), new THREE.Vector3(0, 0, -10), 0);
        view = 0;
        tilt = -0.02;
        horse.update(0, 0, true, false);
        follow(0, true);
      },
      prompt() {
        if (busy || playing > 0) return '';
        const s = nearStone();
        if (s >= 0 && !sung[s]) return '[E] PLAY THE PIPE';
        if (nearDoor()) return count() === STONES.length ? '[E] GO IN' : `THE DOOR LISTENS  ·  ${count()} OF ${STONES.length} STONES`;
        if (nearHut()) return '[E] GO DOWN';
        if (nearLast() && !done) return '[E] PLAY THE WHOLE TUNE';
        if (nearHorse()) return '[E] RIDE';
        if (gliding) return '';
        if (!riding && !player.onGround && !player.swimming && player.vel.y < -3) return 'HOLD SPACE TO GLIDE';
        return '';
      },
      update(dt, t, active) {
        audible = active;
        const keys = active ? input.keys : new Set<string>();
        if (active && still && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'KeyE'].some((k) => keys.has(k))) still = false;
        playing = Math.max(0, playing - dt);
        const free = active && !playing && !busy;

        horse.update(dt, t, riding, free);
        foal.update(dt, t, horse);
        if (riding) {
          if (active) {
            const [mx, my] = input.consumeMouse(), s = 0.0022 * settings.sensitivity;
            view -= mx * s;
            tilt = THREE.MathUtils.clamp(tilt - my * s * (settings.invertY ? -1 : 1), -1.2, 0.7);
            idle = Math.abs(mx) + Math.abs(my) > 1 ? 0 : idle + dt;
          }
          // left alone, the view swings round behind the horse again
          if (idle > 0.9 && Math.abs(horse.speed) > 2) { const g = horse.yaw - view, k = 1 - Math.exp(-1.7 * dt); view += Math.atan2(Math.sin(g), Math.cos(g)) * k; tilt += (-0.10 - tilt) * k * 0.6; }
          player.pos.copy(horse.pos);
          player.vel.set(0, 0, 0);
          player.headUnder = false;
        } else {
          const fast = player.vel.y;
          player.update(dt, free);
          const falling = !player.onGround && !player.swimming;
          const was = gliding;
          gliding = falling && free && keys.has('Space') && fast < -1.5 && player.pos.y - land.groundHeight(player.pos.x, player.pos.z, player.pos.y) > 1.2;
          if (gliding) {
            if (!was) unfurl(ctx.audio);
            // lift: the fall slows, the wind carries you where you look
            const k = 1 - Math.exp(-2.2 * dt), sin = Math.sin(player.yaw), cos = Math.cos(player.yaw), v = keys.has('KeyS') ? 5 : 15;
            player.vel.y = fast + (-3.8 - fast) * (1 - Math.exp(-5 * dt));
            player.vel.x += (-sin * v - player.vel.x) * k;
            player.vel.z += (-cos * v - player.vel.z) * k;
          } else if (falling) player.vel.y = Math.max(player.vel.y, -42);
        }

        // where the traveller is and what they do
        const flat = Math.hypot(player.vel.x, player.vel.z);
        const pose: Pose = playing > 0 ? (riding ? 'ride' : 'play') : riding ? 'ride' : gliding ? 'glide' : 'walk';
        rider.update(dt, t, pose, riding ? Math.abs(horse.speed) : flat, riding || player.onGround, horse.look.phase * 6.28);
        if (riding) {
          if (rider.group.parent !== horse.look.body) horse.look.body.add(rider.group);
          rider.group.position.set(0, 0.86, 0.04);
          rider.group.rotation.set(0, 0, 0);
        } else {
          if (rider.group.parent !== scene) scene.add(rider.group);
          if (flat > 0.4 && !playing) { const g = Math.atan2(-player.vel.x, -player.vel.z) - rider.yaw; rider.yaw += Math.atan2(Math.sin(g), Math.cos(g)) * (1 - Math.exp(-10 * dt)); }
          rider.group.position.copy(player.pos);
          rider.group.rotation.set(0, rider.yaw, 0);
        }
        follow(dt);

        U.uTime.value = t;
        const f = U.uFeet.value;
        f[0].set(horse.pos.x, horse.pos.y, horse.pos.z, 1.35);
        f[1].set(foal.pos.x, foal.pos.y, foal.pos.z, 1.0);
        f[2].set(player.pos.x, player.pos.y, player.pos.z, 0.6);
        const slow = 1 - Math.exp(-1.1 * dt);
        sung.forEach((on, i) => { U.uSung.value[i] += ((on ? 1 : 0) - U.uSung.value[i]) * slow; });
        U.uOpen.value += ((count() === STONES.length ? 1 : 0) - U.uOpen.value) * slow;
        clear += ((done ? 1 : 0) - clear) * (1 - Math.exp(-0.3 * dt));
        U.uCloud.value.z = 1 - clear;
        motes.update(camera, t);

        ring.uV.value = horse.stamina;
        ring.uTired.value = horse.tired ? 1 : 0;
        ring.uA.value += ((riding && horse.stamina < 0.995 ? 1 : 0) - ring.uA.value) * (1 - Math.exp(-6 * dt));
        breath.visible = ring.uA.value > 0.01;
        const right = riding ? view : 0;
        breath.position.set(horse.pos.x + Math.cos(right) * 1.7, horse.pos.y + 2.5, horse.pos.z - Math.sin(right) * 1.7);

        if (active && t - told > 0.5) {
          told = t;
          ctx.audio.trigger('ride', { speed: riding ? Math.abs(horse.speed) / 16.5 : gliding ? 0.55 : 0, high: Math.max(0, Math.min(1, (at().y - 90) / 150)) });
        }
      },
      onKey(code) {
        if (busy || playing > 0) return;
        if (code === 'KeyR' && !riding && player.pos.y < 200) { whistle(ctx.audio); horse.call(player.pos, player.yaw); }
        if (code !== 'KeyE') return;
        const s = nearStone();
        if (s >= 0 && !sung[s]) {
          if (riding) { horse.speed = 0; dismount(); }
          rider.yaw = Math.atan2(player.pos.x - STONES[s].x, player.pos.z - STONES[s].z);
          tune(STONES[s].notes, true);
          sung[s] = true;
          if (count() === STONES.length) ctx.audio.trigger('open');
        } else if (nearDoor() && count() === STONES.length) useDoor(true);
        else if (nearHut()) useDoor(false);
        else if (nearLast() && !done) { rider.yaw = Math.atan2(player.pos.x - ROOF.x, player.pos.z - ROOF.z); tune(LAST, true); done = true; }
        else if (nearHorse()) mount();
        else if (riding && Math.abs(horse.speed) < 3 && !horse.air) dismount();
      },
    };
  },
};
