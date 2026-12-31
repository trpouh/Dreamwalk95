import * as THREE from 'three';
import { Player } from '../../core/player';
import { footstep, plateStep, slide } from '../../audio/sfx';
import { fmNote, noiseBurst } from '../../audio/synth';
import { depthFirst } from '../shared/real';
import { bakeTop, build, people } from './build';
import { BLOCKS, CABIN, DOOR, SEA, SEAT, START, TV, VENDING, WALL } from './layout';
import { U, buildSky, mesh, sea } from './look';
import { Board, printSheet } from './prints';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Night Ferry: an almost empty ship between two islands, some time after four.
 * There are five other passengers. Nobody ever sees one of them go; there is
 * only, at some point, a warm cup on a seat.
 */
const STILL = { jacket: 'STILL WARM', cup: 'STILL STEAMING', phone: 'THE CALL IS STILL CONNECTED', smoke: 'STILL LIT', can: 'UNOPENED' } as const;
/** Seconds until the first one goes, then between one and the next. */
const FIRST = 38, NEXT = 34;

export const ferry: SceneDef = {
  id: 'ferry',
  name: 'Night Ferry',
  mood: 'Four in the morning, between two islands. Nearly everyone is asleep.',
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 5000);
    U.tPrint.value ??= printSheet();
    const board = new Board();
    U.tLive.value = board.texture;
    const { world, still, furniture, panes, doors } = build(), souls = people();
    const first = [...still, ...furniture].map(depthFirst);
    const water = mesh(new THREE.RingGeometry(0.5, 4200, 96, 60).rotateX(-Math.PI / 2), sea);
    // finer rings near the ship
    const wp = water.geometry.getAttribute('position'); for (let i = 0; i < wp.count; i++) { const x = wp.getX(i), z = wp.getZ(i), r = Math.hypot(x, z), q = (r / 4200) ** 3; wp.setX(i, x * q); wp.setZ(i, z * q); }
    water.position.y = SEA;
    const outside = [water, buildSky()], room = new THREE.Group();
    room.add(...still, ...furniture, ...doors.map((d) => d.mesh), ...souls.flatMap((s) => [s.body, s.left]));
    panes.renderOrder = 4;
    scene.add(room, panes, ...first, ...outside);
    [...furniture, ...souls.map((s) => s.body)].forEach((o) => o.layers.enable(1));

    // the windows show the room: draw it once more, mirrored
    const mirrors = [-1, 1].map((side) => {
      const t = new THREE.WebGLRenderTarget(2, 2, { samples: 0 }), cam = new THREE.PerspectiveCamera();
      cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false;
      return { side, t, cam, flip: new THREE.Matrix4().makeTranslation(side * 2 * (CABIN.w + 0.07), 0, 0).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)) };
    });
    U.tMirrorL.value = mirrors[0].t.texture;
    U.tMirrorR.value = mirrors[1].t.texture;
    const size = new THREE.Vector2(), ahead = new THREE.Vector3();
    const reflect = () => {
      const r = ctx.renderer;
      r.getDrawingBufferSize(size);
      const h = Math.min(540, Math.round(size.y / 2)), w = Math.round(h * camera.aspect);
      camera.updateMatrixWorld();
      camera.getWorldDirection(ahead);
      const was = r.getRenderTarget();
      [...first, ...outside, panes].forEach((o) => { o.visible = false; });
      for (const m of mirrors) {
        if (ahead.x * m.side < -0.78) continue; // that wall is behind us
        m.t.setSize(w, h);
        m.cam.projectionMatrix.copy(camera.projectionMatrix);
        m.cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
        m.cam.matrixWorld.multiplyMatrices(m.flip, camera.matrixWorld);
        m.cam.matrixWorldInverse.copy(m.cam.matrixWorld).invert();
        U.uFlip.value = m.side;
        r.setRenderTarget(m.t);
        r.clear();
        r.render(scene, m.cam);
      }
      U.uFlip.value = 0;
      r.setRenderTarget(was);
      [...first, ...outside, panes].forEach((o) => { o.visible = true; });
    };
    panes.onBeforeRender = (r) => { const t = r.getRenderTarget(); if (t) U.uScreen.value.set(t.width, t.height); else r.getDrawingBufferSize(U.uScreen.value); };

    const player = new Player(camera, world, { walk: 2.1, sprint: 3.7, jump: 0, eye: 1.62 });
    let clock = 0, gone = 0, lastGone = 0, hidden = 0, alone = 0, seat: { x: number; z: number } | null = null, sink = 0, note = '', noteT = 0, told = 0, sold = 0, roll = 0, canV = 0;
    player.onStep = () => (inside() ? footstep(ctx.audio, true) : plateStep(ctx.audio));
    const inside = () => Math.abs(player.pos.x) < CABIN.w + WALL / 2 && player.pos.z < CABIN.z1;
    const can = souls.find((s) => s.soul.left === 'can')!;
    const live = () => { const c = ctx.audio.ctx; return c && c.state === 'running' ? c : null; };

    /** Looking at it, or near enough to notice: then nothing happens. */
    const noticed = (x: number, z: number) => {
      const dx = x - player.pos.x, dz = z - player.pos.z, d = Math.hypot(dx, dz);
      if (d < 3.2) return true;
      camera.getWorldDirection(ahead);
      const l = Math.hypot(ahead.x, ahead.z) || 1;
      // the windows are mirrors, so this is a wide look
      return (dx * ahead.x + dz * ahead.z) / (d * l) > 0.12;
    };
    const leave = () => {
      const s = souls[gone];
      s.body.visible = false;
      s.left.visible = true;
      gone++;
      lastGone = clock;
      hidden = 0;
      bakeTop(ctx.renderer, scene);
    };
    const freeSeat = () => {
      let best: { x: number; z: number } | null = null, bd = 0.95;
      for (const b of BLOCKS) for (let i = 0; i < b.n; i++) for (let r = 0; r < SEAT.rows; r++) {
        const x = b.x + (i + 0.5) * SEAT.pitch, z = SEAT.first + r * SEAT.row, d = Math.hypot(player.pos.x - x, player.pos.z - (z - 0.3));
        if (d < bd && !souls.some((s) => Math.hypot(s.soul.x - x, s.soul.z - z) < 0.3)) { bd = d; best = { x, z }; }
      }
      return best;
    };
    const nearDoor = () => doors.find((d) => Math.abs(player.pos.x - d.side * CABIN.w) < 1.3 && Math.abs(player.pos.z - DOOR.z) < 1.1);
    const machine = () => (inside() && player.pos.z > CABIN.z1 - 2 ? VENDING.find((v) => Math.abs(player.pos.x - v.x) < 0.6) : undefined);
    const relic = () => souls.find((s) => s.left.visible && Math.hypot(player.pos.x - s.left.position.x, player.pos.z - s.left.position.z) < 1.0);
    const someone = () => souls.find((s) => s.body.visible && s.soul.pose !== 'stand' && Math.hypot(player.pos.x - s.soul.x, player.pos.z - s.soul.z) < 1.0);
    const stand = () => { seat = null; };

    return {
      scene, camera, player,
      hint: 'WASD WALK  ·  SHIFT HURRY  ·  E USE, SIT DOWN',
      post: { grain: 0.5, fringe: 0, vignette: 0.42, tv: 0, bloom: 0.38 },
      music: 'ferry',
      debug: {
        world, souls, doors, get gone() { return gone; }, get clock() { return clock; }, get inside() { return inside(); }, get seat() { return seat; }, leave,
        skip(s: number) { clock += s; hidden += s; alone += gone === souls.length ? s : 0; },
        teleport(x: number, z: number, yaw: number, pitch = 0) { stand(); player.spawn(new THREE.Vector3(x, -50, z), new THREE.Vector3(x - Math.sin(yaw), 0, z - Math.cos(yaw)), pitch); },
      },
      enter() {
        clock = gone = lastGone = hidden = alone = sold = noteT = roll = canV = sink = 0;
        note = '';
        stand();
        souls.forEach((s) => { s.body.visible = true; s.left.visible = false; s.left.position.set(s.soul.x, 0, s.soul.z); s.left.rotation.z = 0; });
        doors.forEach((d) => { d.open = d.want = d.since = 0; d.solid.off = false; });
        U.uPanel.value.fill(1);
        U.uVend.value = 1;
        U.uChannel.value = 0;
        bakeTop(ctx.renderer, scene);
        player.spawn(new THREE.Vector3(START.x, -50, START.z), new THREE.Vector3(START.x - 3.2, 0, START.z - 14), -0.05);
      },
      prompt() {
        if (noteT > 0) return note;
        if (seat) return clock > 8 ? '' : '[W] STAND UP';
        const d = nearDoor();
        if (d) return d.want ? '' : inside() ? '[E] OUT ON DECK' : '[E] GO INSIDE';
        const m = machine();
        if (m) return U.uVend.value < 0.5 ? '' : '[E] SOMETHING HOT';
        const r = relic();
        if (r) return STILL[r.soul.left];
        const s = someone();
        if (s) return s.soul.pose === 'sleep' ? 'FAST ASLEEP' : '';
        return inside() && freeSeat() ? '[E] SIT DOWN' : '';
      },
      update(dt, t, active) {
        if (active) clock += dt;
        noteT = Math.max(0, noteT - dt);
        // the ship leans slowly; the engine is in everything
        const lean = 0.013 * Math.sin(t * 0.43) + 0.006 * Math.sin(t * 0.71 + 1), pitch = 0.006 * Math.sin(t * 0.31 + 2);
        U.uLean.value.set(lean, pitch);
        if (seat) { player.pos.set(seat.x, 0, seat.z); player.vel.set(0, 0, 0); }
        player.update(dt, active);
        if (seat) { player.pos.set(seat.x, 0, seat.z); player.vel.set(0, 0, 0); camera.position.set(seat.x, 1.62, seat.z); }
        sink += ((seat ? 1 : 0) - sink) * (1 - Math.exp(-5 * dt));
        const throb = 0.75 + 0.25 * Math.sin(t * 2.1), buzz = seat ? 1.6 : 1;
        camera.position.y += -0.47 * sink + 0.0011 * buzz * throb * Math.sin(t * 71);
        camera.position.x += 0.0007 * buzz * throb * Math.sin(t * 83 + 1);
        camera.rotation.z += lean * 0.32 + 0.0003 * Math.sin(t * 77);

        for (const d of doors) {
          d.since += dt;
          if (d.want && d.since > 4 && !(Math.abs(player.pos.x - d.side * CABIN.w) < 1.0 && Math.abs(player.pos.z - DOOR.z) < 1.0)) { d.want = 0; d.since = 0; slide(ctx.audio, 0.9); }
          d.open += Math.max(-dt / 0.9, Math.min(dt / 0.9, d.want - d.open));
          d.solid.off = d.open > 0.6;
          d.mesh.position.z = DOOR.z + (DOOR.half * 2 + 0.08) * d.open * d.open * (3 - 2 * d.open);
        }

        // one by one, and only behind your back
        if (active && gone < souls.length) {
          const s = souls[gone];
          hidden = noticed(s.soul.x, s.soul.z) ? 0 : hidden + dt;
          if (clock - lastGone > (gone ? NEXT : FIRST) && hidden > 1.2) leave();
        } else if (active) alone += dt;

        // an unopened can rolls with the ship
        if (can.left.visible) {
          const p = can.left.position;
          canV += (-lean * 7 - canV * 0.7) * dt;
          p.x += canV * dt;
          if (p.x < -3.6 || p.x > 1.2) { p.x = Math.max(-3.6, Math.min(1.2, p.x)); if (Math.abs(canV) > 0.05 && inside()) { const c = live(); if (c) fmNote(c, ctx.audio.sfxWet, c.currentTime, 1400, 0.03, { ratio: 2.76, index: 1, decay: 0.15 }); } canV *= -0.25; }
          roll += canV * dt;
          can.left.rotation.z = -roll / 0.033;
        }

        // the building services of a tired ship
        const P = U.uPanel.value, late = Math.min(1, alone / 60);
        P.forEach((_, i) => { P[i] = 1; });
        const stutter = (s: number) => (Math.sin(t * 37 + s) + Math.sin(t * 23.7 + s * 3) > 0.9 ? 0.25 : 1);
        if (Math.sin(t * 0.37) > 0.80) P[7] = stutter(2);
        if (gone >= 3) P[0] = 0.06 + 0.05 * (Math.sin(t * 19) > 0.7 ? 1 : 0);
        if (late > 0.25) P[9] = 0;
        if (late > 0.6) P[4] = Math.sin(t * 0.9) > 0.2 ? stutter(5) : 0;
        if (late >= 1) P[1] = P[6] = 0;
        U.uVend.value = late >= 1 ? 0 : late > 0.9 ? stutter(9) : 1;
        U.uChannel.value = gone < 2 ? 0 : gone < souls.length || alone < 45 ? 1 : 2;
        const g = 0.8 + 0.2 * Math.sin(Math.floor(t / 7) * 12.9);
        U.uTv.value.set(...(U.uChannel.value === 0 ? [0.42 * g, 0.38, 0.36 / g] : U.uChannel.value === 1 ? [0.10, 0.20, 0.32] : [0.36, 0.36, 0.38]) as [number, number, number]).multiplyScalar(U.uChannel.value === 2 ? 0.85 + 0.15 * Math.sin(t * 50) : 0.95 + 0.05 * Math.sin(t * 9));
        // the clock is slow to begin with, and then it stops
        board.show(Math.min(9, 4 + Math.floor(clock / 48)), late >= 1 ? 0 : 1 + souls.length - gone);
        U.uTime.value = t;
        U.uMirror.value = inside() ? 1 : 0;
        if (inside()) reflect();

        if (active && t - told > 0.25) {
          told = t;
          const x = player.pos.x, z = player.pos.z, ajar = Math.max(...doors.map((d) => d.open / (1 + 0.3 * Math.hypot(x - d.side * CABIN.w, z - DOOR.z))));
          ctx.audio.trigger('ferry', { out: inside() ? ajar * 0.7 : 1, tv: 1 / (1 + 0.10 * Math.hypot(x - TV.x, z - TV.z) ** 2), vend: U.uVend.value / (1 + 0.25 * Math.hypot(x + 2, z - CABIN.z1) ** 2), channel: U.uChannel.value, gone, late });
        }
      },
      onKey(code) {
        if (seat) { if (['KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) { player.pos.set(seat.x, 0, seat.z - 0.56); stand(); } return; }
        if (code !== 'KeyE') return;
        const d = nearDoor(), m = machine(), c = live();
        if (d) { if (!d.want) { d.want = 1; d.since = 0; slide(ctx.audio, 0.9); } }
        else if (m) {
          if (U.uVend.value < 0.5) return;
          note = ['IT TASTES OF THE CUP', 'SOLD OUT', 'SOLD OUT', 'IT GIVES YOU TWO'][Math.min(3, gone >= 5 ? 3 : sold)];
          noteT = 4; sold++;
          if (c) { fmNote(c, ctx.audio.sfxBus, c.currentTime, 1760, 0.05, { ratio: 1, index: 0.4, decay: 0.12 }); for (const q of gone >= 5 ? [0.7, 1.5] : [0.7]) { noiseBurst(c, ctx.audio.sfxBus, ctx.audio.white, c.currentTime + q, 0.22, 0.5, 'lowpass', 420, 90, 1); noiseBurst(c, ctx.audio.sfxWet, ctx.audio.white, c.currentTime + q + 0.05, 0.1, 0.12, 'bandpass', 1900, 900, 3); } }
        } else if (inside() && !relic() && !someone()) { const s = freeSeat(); if (s) { seat = s; if (c) noiseBurst(c, ctx.audio.sfxBus, ctx.audio.white, c.currentTime, 0.14, 0.12, 'lowpass', 600, 140, 1); } }
      },
    };
  },
};
