import * as THREE from 'three';
import { Player } from '../../core/player';
import { input } from '../../core/input';
import { settings } from '../../core/settings';
import { clamp, lerp, smoothstep } from '../../core/noise';
import { footstep, grassStep, slide } from '../../audio/sfx';
import { bell, mtof } from '../../audio/synth';
import { caption } from '../../ui/caption';
import { Kit } from '../shared/kit';
import { drift } from '../shared/particles';
import { Dog, Walker } from './figures';
import { HOLD, Instrument, glint, hourAt, lead } from './hours';
import { Hill, ground, plant, trail } from './land';
import { DESK, DOME, EYE, HOUSE, LENSES, ROOF, SKIRT, SMALL, START, TIER1, TIER2 } from './layout';
import { Shadows, U, eyepiece, grass, hillside, material, setHour, sky, spark } from './look';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * What Is Waiting: a path, a hill, an observatory, and somebody who is always a
 * little ahead. The hour is how high you stand: the sun sinks as you climb and
 * comes back when you turn round. Three lenses lie off the path, each shining
 * at its own hour. What the telescope shows in the end is the way you came.
 */

/** Three stars for the telescope: left or right of the start, and height, in radians. */
const STARS = [[0.34, 0.52], [-0.42, 0.86], [0.10, 1.10]] as const, SCOPE_Y = 131, NEAR = 0.034;
const WIDE = 9, CLOSE = 0.62;
/** Which way the slit looks at first, and when it is open: over the desk, where you see it. */
const SHUT = 4.6, OPEN = 2.52;
const polar = (a: number, r: number, y: number) => new THREE.Vector3(HOUSE.x + Math.sin(a) * r, y, HOUSE.z + Math.cos(a) * r);
const turned = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
type Mode = 'walk' | 'scope' | 'sink' | 'look';

export const waiting: SceneDef = {
  id: 'waiting',
  name: 'What Is Waiting',
  blurb: "Climb a hill where every step makes it later, catch the starlight and find out what's waiting at the top.",
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(EYE.fov, innerWidth / innerHeight, 0.2, 5000);
    const kit = new Kit('waiting', material), hill = new Hill(), { still, shell, shutters } = plant(kit, hill), land = hillside(), blades = grass();
    const you = new Walker(kit, 'you'), other = new Walker(kit, 'other'), dog = new Dog(kit), late = new Walker(kit, 'you');
    const pivot = new THREE.Group(), tube = new THREE.Group(), desk = kit.part('desk'), staff = kit.part('other-stick');
    tube.add(kit.part('tube')); pivot.add(tube); pivot.position.set(HOUSE.x, ROOF.y + 7, HOUSE.z); tube.rotation.order = 'YXZ';
    desk.position.copy(polar(DESK.a, DESK.r - 1.5, ROOF.y)); desk.rotation.y = DESK.a; staff.position.copy(polar(DESK.a + 0.27, DESK.r - 1.3, ROOF.y + 0.95)); staff.rotation.set(-0.2, DESK.a, 0.12);
    hill.posts.push({ x: desk.position.x, z: desk.position.z, r: 1.0, top: 200 });
    const lenses = LENSES.map(([x, z], i) => { const g = kit.part('lens'); g.position.set(x, ground(x, z) + 0.24, z); g.rotation.set(-0.5, 0.4 + i, 0.2); return g; }), fitted = [-1, 0, 1].map((i) => { const g = kit.part('lens'); g.position.set(i * 0.78, 1.62, -0.1); desk.add(g); return g; });
    const own = LENSES.map(([x, z]) => hourAt(ground(x, z))), sparks = LENSES.map(([x, z]) => { const s = spark(0xfff0c4, 0.42); s.mesh.position.set(x, ground(x, z) + 0.34, z); return s; });
    const beacon = spark(0xfff2cf, 0.58), stars = STARS.map(() => spark(0xfff4d8, 0.5)), lensView = eyepiece();
    const motes = drift({ count: 220, size: 30, velocity: [0.5, 0.10, -0.2], color: 0xfff0c0, px: 2.6, opacity: 0.35 });
    scene.add(sky(), land, ...still, shell, pivot, desk, staff, ...lenses, blades.mesh, you.group, other.group, dog.group, late.group, motes.points, beacon.mesh, ...sparks.map((s) => s.mesh), ...stars.map((s) => s.mesh), lensView.mesh);
    const shadows = new Shadows(ctx.renderer, scene, new Set<THREE.Object3D>([land, ...still, shell, pivot]));
    const player = new Player(camera, hill, { walk: 4.2, sprint: 7.6, jump: 4.6, eye: 1.6, smoothSteps: true }), tool = new Instrument(3, 3);

    let mode: Mode = 'walk', opening = true, blend = 0, since = 0, hour = 0, seen = false, audible = false, told = 0, busy = false, away = 0, dogAt = 0, done = false, sinking = 0, aim = { az: 0, el: 0, va: 0, ve: 0 }, from = { az: 0, el: 0 }, fov = WIDE, scopeOn = 0, hello = 0, turnDome = SHUT, rumble = 0;
    const eye = new THREE.Vector3(), look = new THREE.Vector3(), last = new THREE.Vector3(), dir = new THREE.Vector3();
    const inDome = () => player.pos.y > ROOF.y - 1 && Math.hypot(player.pos.x - HOUSE.x, player.pos.z - HOUSE.z) < DOME.r;
    const nearLens = () => LENSES.findIndex(([x, z], i) => !tool.found[i] && Math.hypot(player.pos.x - x, player.pos.z - z) < 2.3);
    const nearDesk = () => inDome() && Math.hypot(player.pos.x - desk.position.x, player.pos.z - desk.position.z) < 2.8;
    const starDir = (i: number, o = new THREE.Vector3()) => o.set(Math.sin(STARS[i][0]) * Math.cos(STARS[i][1]), Math.sin(STARS[i][1]), Math.cos(STARS[i][0]) * Math.cos(STARS[i][1]));
    /** From the eye of the telescope to the head of somebody at the start. */
    const down = (() => { const d = new THREE.Vector3(START.x, ground(START.x, START.z) + 1.25, START.z).sub(new THREE.Vector3(HOUSE.x, SCOPE_Y, HOUSE.z)); return { az: Math.atan2(d.x, d.z), el: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; })();
    const ring = (notes: readonly number[], v = 0.3, gap = 0.16) => { const c = ctx.audio.ctx; if (!c || c.state !== 'running') return; notes.forEach((m, i) => { for (const [bus, k] of [[ctx.audio.sfxBus, 1], [ctx.audio.sfxWet, 1.3]] as const) bell(c, bus, c.currentTime + 0.03 + i * gap, mtof(m), v * k, 1.6); }); };
    const tell = () => ctx.audio.trigger('waiting', { hour, stars: tool.caught, scope: mode === 'walk' ? 0 : 1, end: done || mode === 'look' ? 1 : 0 });
    you.onStep = () => { if (!audible) return; if (player.pos.y > SKIRT.y - 1 || trail.near(player.pos.x, player.pos.z).d < 1.6) footstep(ctx.audio, true); else grassStep(ctx.audio); };

    /** Is this point inside the walls of the building? */
    const solid = (x: number, y: number, z: number) => {
      const r = Math.hypot(x - HOUSE.x, z - HOUSE.z), q = polar(SMALL.a, SMALL.r, 0), s = Math.hypot(x - q.x, z - q.z);
      if (y < TIER1.y + 1) return y < SKIRT.y + 0.2 ? r < SKIRT.r1 + 0.4 : r < SKIRT.r0 + 0.5;
      if (s < SMALL.size + 0.5 && y < TIER1.y + SMALL.wall + Math.sqrt(Math.max(0, SMALL.size ** 2 - s * s)) * 1.12 + 0.5) return true;
      if (y < TIER2.y + 0.4) return r < TIER1.r0 + 0.4; if (y < ROOF.y + 0.4) return r < TIER2.r0 + 0.4;
      return y < ROOF.y + 38 && r < DOME.r + 1.2;
    };
    const follow = (dt: number, snap = false) => {
      const { yaw, pitch, pos } = player, cp = Math.cos(pitch), inside = inDome(), want = inside ? 5.4 : 4.9, side = 0.75;
      look.set(pos.x + Math.cos(yaw) * side, pos.y + 1.72, pos.z - Math.sin(yaw) * side);
      let d = want;
      for (let i = 0; i < 16; i++) {
        eye.set(look.x + Math.sin(yaw) * cp * d, look.y - Math.sin(pitch) * d, look.z + Math.cos(yaw) * cp * d);
        const r = Math.hypot(eye.x - HOUSE.x, eye.z - HOUSE.z);
        if (inside ? r < DOME.r - 1.6 && r > 3.4 && eye.y > ROOF.y + 0.3 : !solid(eye.x, eye.y, eye.z) && !hill.posts.some((o) => o.r > 0.8 && eye.y < o.top && Math.hypot(eye.x - o.x, eye.z - o.z) < o.r + 0.3)) break;
        d *= 0.84;
      }
      away = snap || d < away ? d : away + (d - away) * (1 - Math.exp(-3 * dt)); d = away;
      eye.set(look.x + Math.sin(yaw) * cp * d, look.y - Math.sin(pitch) * d, look.z + Math.cos(yaw) * cp * d);
      const floor = Math.max(ground(eye.x, eye.z) + 0.45, hill.groundHeight(eye.x, eye.z, pos.y + 0.5) + 0.3); if (eye.y < floor) eye.y = floor;
      camera.position.copy(eye); camera.rotation.set(pitch, yaw, 0, 'YXZ');
      // the first picture, until you move
      const k = smoothstep(0, 1, blend);
      if (k < 1) { camera.position.set(lerp(EYE.x, eye.x, k), lerp(EYE.y, eye.y, k), lerp(EYE.z, eye.z, k)); camera.rotation.set(EYE.pitch * (1 - k) + pitch * k, yaw, 0, 'YXZ'); }
      const f = lerp(EYE.fov, 50, k); if (Math.abs(f - camera.fov) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
    };
    const through = () => {
      camera.position.set(HOUSE.x, SCOPE_Y, HOUSE.z); camera.rotation.set(aim.el, Math.PI + aim.az, 0, 'YXZ');
      if (Math.abs(fov - camera.fov) > 1e-4) { camera.fov = fov; camera.updateProjectionMatrix(); }
    };
    const enterScope = () => { busy = true; ctx.fade(() => { busy = false; mode = 'scope'; aim = { az: 0, el: 0.40, va: 0, ve: 0 }; fov = WIDE; scopeOn = 1; tell(); }, 0.7); };
    const leaveScope = () => { busy = true; ctx.fade(() => { busy = false; mode = 'walk'; scopeOn = 0; caption(''); camera.fov = 50; camera.updateProjectionMatrix(); tell(); }, 0.9); };

    return {
      scene, camera, player,
      get hint() { return mode === 'scope' ? 'MOUSE OR WASD TURN THE TELESCOPE  ·  E STEP BACK' : mode === 'walk' ? 'WASD WALK  ·  SHIFT RUN  ·  MOUSE LOOK  ·  E USE' : ''; },
      get goal() {
        if (done || mode === 'look' || mode === 'sink') return '';
        if (mode === 'scope') return `Hold the pulsing stars in the middle  ·  ${tool.caught} of 3`;
        if (tool.ready) return tool.open < 1 ? 'The dome is turning' : 'Look through the telescope';
        return tool.count < 3 ? `Find three lenses on the hill. Each shines only at its own hour  ·  ${tool.count} of 3` : 'Carry the lenses up to the great dome';
      },
      post: { grain: 0, fringe: 0, vignette: 0.14, tv: 0, bloom: 0.12, film: 0.55, oil: 0.55 },
      music: 'waiting',
      loading: kit.ready,
      debug: {
        tool, hill, own, aim: () => aim, trail, ground, STARS, get mode() { return mode; }, get hour() { return hour; }, get done() { return done; }, get opening() { return opening; }, get inDome() { return inDome(); }, get ahead() { return dogAt; }, get down() { return down; },
        teleport(x: number, y: number, z: number, yaw = 0, pitch = 0) { opening = false; blend = 1; player.spawn(new THREE.Vector3(x, y - 50, z), new THREE.Vector3(x - Math.sin(yaw), 0, z - Math.cos(yaw)), pitch); hour = hourAt(player.pos.y); follow(0, true); },
      },
      enter() {
        tool.reset(); mode = 'walk'; opening = true; done = seen = busy = false; blend = since = hour = sinking = scopeOn = hello = 0; turnDome = SHUT; rumble = 0;
        player.spawn(new THREE.Vector3(START.x, 0, START.z), new THREE.Vector3(START.x, 0, START.z - 10), 0.06);
        you.yaw = other.yaw = late.yaw = 0; dogAt = trail.near(-4.2, -31, true).s; late.group.visible = false; staff.visible = false;
        setHour(0); shadows.update(0, true); follow(0, true); last.copy(player.pos);
      },
      prompt() {
        if (busy || mode !== 'walk') return '';
        if (nearLens() >= 0) return '[E] TAKE THE LENS';
        if (nearDesk()) return !tool.ready ? (tool.count < 3 ? `THREE EMPTY RINGS  ·  ${tool.count} OF 3 LENSES` : '[E] PUT THE LENSES IN') : tool.open < 1 ? '' : '[E] LOOK THROUGH';
        return '';
      },
      onKey(code) {
        if (code !== 'KeyE' || busy) return;
        if (mode === 'scope') { leaveScope(); return; }
        if (mode !== 'walk') return;
        const i = nearLens();
        if (i >= 0) { tool.take(i); ring([74, 78, 83 + i], 0.28); if (i >= 0 && tool.count === 1) caption('The light goes out of it in your hand. It is heavier than it looks.', 6); return; }
        if (!nearDesk()) return;
        if (tool.fit()) { ring([62, 69, 74, 78, 81], 0.24, 0.5); } else if (tool.ready && tool.open >= 1) enterScope();
      },
      update(dt, t, active) {
        audible = active && mode === 'walk'; since += active ? dt : 0;
        if (active && mode === 'walk') {
          if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'].some((k) => input.keys.has(k))) opening = false;
          if (since > 3.4 && !seen && player.pos.z > -40) { seen = true; hello = 3.6; caption('A light, up there. You raise a hand to it. You could not say why.', 7); }
        }
        if (!opening) blend = Math.min(1, blend + dt / 2.6);
        hello = Math.max(0, hello - dt);
        const free = active && mode === 'walk' && !busy;
        player.update(dt, free);
        if (opening) player.pitch = clamp(player.pitch, -0.2, 0.3);

        // how high, how late; through the telescope it is as late as where you look
        const want = mode === 'sink' || mode === 'look' ? clamp((aim.el - down.el) / 0.42, 0, 1) : hourAt(player.pos.y);
        hour = mode === 'sink' || mode === 'look' ? want : hour + (want - hour) * (1 - Math.exp(-1.6 * dt));
        setHour(hour); tool.turn(dt);

        // you
        const vx = (player.pos.x - last.x) / Math.max(dt, 1e-3), vz = (player.pos.z - last.z) / Math.max(dt, 1e-3), flat = Math.min(9, Math.hypot(vx, vz)), up = flat > 0.5 ? clamp((player.pos.y - last.y) / Math.max(dt, 1e-3) / flat, -0.6, 0.6) : 0;
        if (flat > 0.35 && flat < 9) you.face(vx, vz, 1 - Math.exp(-9 * dt));
        last.copy(player.pos); you.wave = smoothstep(0, 0.6, hello) * smoothstep(3.6, 2.9, hello);
        you.group.position.copy(player.pos); you.group.rotation.y = you.yaw; you.update(dt, t, flat, player.onGround, up); you.group.visible = mode === 'walk';

        // the other one, always a little ahead
        const s = trail.near(player.pos.x, player.pos.z, true).s, was = dogAt; if (!opening && active) dogAt = lead(dogAt, s, dt, trail.length);
        const pace = (dogAt - was) / Math.max(dt, 1e-3), gone = dogAt > trail.length - 2 || mode !== 'walk' || player.pos.y > SKIRT.y + 2, [ox, oz] = trail.point(dogAt), [nx, nz] = trail.point(dogAt + 1.2);
        other.group.visible = dog.group.visible = !gone; if (player.pos.y > SKIRT.y + 2 && !opening) { dogAt = trail.length; staff.visible = true; }
        other.group.position.set(ox, ground(ox, oz) + 0.02, oz); other.face(nx - ox, nz - oz, 1 - Math.exp(-5 * dt)); other.update(dt, t, pace, true, 0.2);
        const [gx, gz] = trail.point(dogAt + 0.5), side = 0.95, hx = Math.cos(other.yaw) * side, hz = -Math.sin(other.yaw) * side;
        dog.group.position.set(gx + hx, ground(gx + hx, gz + hz) + 0.02, gz + hz); dog.face(nx - ox, nz - oz, 1 - Math.exp(-5 * dt)); dog.update(dt, t, pace);

        // lenses, each at its hour
        sparks.forEach((q, i) => { const on = tool.found[i] ? 0 : glint(hour, own[i]); q.a.value = mode === 'walk' ? on * (0.72 + 0.28 * Math.sin(t * 2.3 + i * 2) * Math.sin(t * 5.1)) : 0; q.mesh.visible = q.a.value > 0.01; q.mesh.position.y = ground(LENSES[i][0], LENSES[i][1]) + 0.34 + clamp((Math.hypot(player.pos.x - LENSES[i][0], player.pos.z - LENSES[i][1]) - 5) * 0.085, 0, 7); lenses[i].visible = !tool.found[i]; fitted[i].visible = tool.ready; });
        const flash = player.pos.z > -60 ? smoothstep(2.6, 3.4, since) * smoothstep(7.5, 5.2, since) : 0;
        beacon.a.value = mode === 'walk' ? flash : 0; beacon.mesh.visible = beacon.a.value > 0.01; beacon.mesh.position.set(HOUSE.x - 9, 146, HOUSE.z + 24);

        // the dome turns to the sky over the start and opens; then it goes with the telescope
        const turning = smoothstep(0, 0.62, tool.open), opens = smoothstep(0.55, 1, tool.open);
        turnDome = mode === 'walk' ? lerp(SHUT, OPEN, turning) : aim.az; if (tool.ready && audible && rumble < 4 && tool.open > rumble * 0.25) { rumble++; slide(ctx.audio, 1.8); } shell.rotation.y = turnDome; shutters[0].position.x = -5.1 * opens; shutters[1].position.x = 5.1 * opens;
        shell.visible = pivot.visible = mode === 'walk'; tube.rotation.set(-lerp(0.12, 0.62, turning), turnDome, 0);

        if (mode === 'scope' && !busy && active) {
          const [mx, my] = input.consumeMouse(), k = 0.00042 * settings.sensitivity, key = (a: string, b: string) => (input.keys.has(a) || input.keys.has(b) ? 1 : 0);
          aim.va += -mx * k * 1.6 + (key('KeyA', 'ArrowLeft') - key('KeyD', 'ArrowRight')) * dt * 0.42; aim.ve += (-my * k * 1.6) * (settings.invertY ? -1 : 1) + (key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown')) * dt * 0.42;
          // heavy brass: it starts late and stops late
          const drag = Math.exp(-2.1 * dt); aim.va *= drag; aim.ve *= drag; aim.az = clamp(aim.az + aim.va * dt, -0.85, 0.85); aim.el = clamp(aim.el + aim.ve * dt, 0.10, 1.32);
          dir.set(Math.sin(aim.az) * Math.cos(aim.el), Math.sin(aim.el), Math.cos(aim.az) * Math.cos(aim.el));
          const at = STARS.findIndex((_, i) => tool.held[i] < HOLD && starDir(i).angleTo(dir) < NEAR);
          // a star near the middle slows the tube a little
          if (at >= 0) { aim.va *= Math.exp(-2.2 * dt); aim.ve *= Math.exp(-2.2 * dt); }
          if (tool.hold(at, dt)) { ring([[74, 81, 86], [78, 85, 90], [69, 76, 81, 93]][tool.caught - 1] ?? [74], 0.3, 0.22); tell(); if (tool.done) { mode = 'sink'; sinking = -2.6; from = { az: aim.az, el: aim.el }; caption(''); } }
        }
        if (mode === 'sink' && active) {
          // now it moves by itself, past the night and the dusk, down to the foot of the hill
          sinking += dt; const k = smoothstep(0, 17, sinking), z = smoothstep(9, 21, sinking);
          aim.az = lerp(from.az, down.az, smoothstep(0, 13, sinking)); aim.el = lerp(from.el, down.el, k); fov = WIDE * Math.pow(CLOSE / WIDE, z);
          if (sinking > 21) { mode = 'look'; sinking = 0; tell(); }
        } else if (mode === 'look' && active) {
          sinking += dt;
          if (sinking > 6.4 && !done) { done = true; caption('You remember raising your hand.', 9); tell(); }
          if (sinking > 16 && !busy) leaveScope();
        }
        late.group.visible = mode === 'sink' || mode === 'look';
        if (late.group.visible) {
          const q = mode === 'look' ? 1 : clamp((sinking - 13) / 8, 0, 1), z = lerp(9.5, START.z, q), x = lerp(-2.7, START.x, q);
          late.group.position.set(x, ground(x, z) + 0.02, z); late.yaw = 0; late.group.rotation.y = 0; late.wave = mode === 'look' ? smoothstep(2.2, 3.2, sinking) * smoothstep(12.5, 11, sinking) : 0; late.up = mode === 'look' ? smoothstep(1, 2.4, sinking) : 0; late.update(dt, t, q > 0 && q < 1 ? 1.25 : 0, true);
        }
        if (mode === 'walk') follow(dt); else through();
        scopeOn = mode === 'walk' ? 0 : 1; lensView.mesh.visible = mode !== 'walk'; lensView.u.uOn.value = scopeOn; lensView.u.uAspect.value = camera.aspect;
        let best = -1, gap = 9;
        stars.forEach((q, i) => { const live = mode === 'scope' || mode === 'sink', got = tool.held[i] >= HOLD, v = starDir(i), a = v.angleTo(dir); q.mesh.visible = live; q.mesh.position.copy(camera.position).addScaledVector(v, 60); q.a.value = (got ? 0.8 : 0.72 + 0.34 * Math.sin(t * 3.1 + i * 1.9)) * (mode === 'sink' ? smoothstep(6, 1, sinking) : 1); q.fill.value = got ? 1 : tool.held[i] / HOLD; if (!got && a < gap) { gap = a; best = i; } });
        const h = lensView.u.uHint.value; if (mode === 'scope' && best >= 0) { const x = -turned(aim.az, STARS[best][0]) * Math.cos(aim.el), y = STARS[best][1] - aim.el, l = Math.hypot(x, y) || 1; h.set(x / l, y / l, smoothstep(0.05, 0.11, gap) * (0.55 + 0.25 * Math.sin(t * 3))); } else h.z = 0;

        U.uTime.value = t; U.uNear.value = mode === 'walk' ? 1 : Math.max(0.02, camera.fov / 50); blades.eye.set(mode === 'walk' ? camera.position.x : START.x, 0, mode === 'walk' ? camera.position.z - 14 * Math.cos(player.yaw) : START.z); if (mode === 'walk') blades.eye.x -= 14 * Math.sin(player.yaw); blades.mesh.visible = mode !== 'walk' || player.pos.y < SKIRT.y + 2;
        const f = U.uFeet.value, main = late.group.visible ? late.group.position : player.pos; f[0].set(main.x, main.y, main.z, 1.78); f[1].set(ox, gone ? -999 : other.group.position.y, oz, 1.85); f[2].set(dog.group.position.x, gone ? -999 : dog.group.position.y, dog.group.position.z, 0.75);
        motes.points.visible = mode === 'walk' && hour < 0.6 && player.pos.y < SKIRT.y; motes.update(camera, t); shadows.update(dt);
        if (active && t - told > 0.5) { told = t; tell(); }
      },
    };
  },
};
