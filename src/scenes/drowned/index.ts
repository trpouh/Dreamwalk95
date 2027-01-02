import * as THREE from 'three';
import { Player } from '../../core/player';
import { input } from '../../core/input';
import { clamp, smoothstep } from '../../core/noise';
import { slide, stroke, unfurl } from '../../audio/sfx';
import { bell, fmNote, mtof, noiseBurst } from '../../audio/synth';
import { Birds, Flock } from './birds';
import { Boat } from './boat';
import { buildLamp, buildRing, buildWorld, eyeAt } from './build';
import { GLASS, LAMPS, LAMP_Y, RAFT, REACH, RING, ROOST, START, STUMPS } from './layout';
import { TRAIL, U, beamMaterial, buildSky, material, mesh, water } from './look';
import { Works } from './works';
import { Kit } from '../shared/kit';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * The Drowned Ring: a tiny boat on green water before something enormous. Seen
 * from the side through a long lens. Wake the ring's four eyes with four old
 * lamps, and it turns. The rules are in works.ts.
 */
const DIST = 72, LOOK = 6.3 * (Math.PI / 180);
const STROKE = 1.9;

export const drowned: SceneDef = {
  id: 'drowned',
  name: 'The Drowned Ring',
  blurb: 'Pole your little boat through a green swamp, follow the white birds and wake something very, very big.',
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, innerWidth / innerHeight, 1, 1200);
    // nobody walks here; the game only asks it whether its head is under water
    const player = new Player(camera, { groundHeight: () => 0, resolve: () => {} });
    const trail = new Uint8Array(TRAIL.w * TRAIL.h), age = new Float32Array(TRAIL.w * TRAIL.h);
    const trailMap = new THREE.DataTexture(trail, TRAIL.w, TRAIL.h, THREE.RedFormat);
    trailMap.minFilter = trailMap.magFilter = THREE.LinearFilter;
    U.tTrail.value = trailMap;

    const kit = new Kit('drowned', material), ring = buildRing(kit), lamps = LAMPS.map((_, i) => buildLamp(kit, i)), boat = new Boat(kit);
    const sea = mesh(new THREE.PlaneGeometry(1100, 520).rotateX(-Math.PI / 2).translate(0, 0, 60), water);
    const glass = kit.part('glass');
    const beams = LAMPS.map((_, i) => { const m = mesh(new THREE.PlaneGeometry(1, 1, 24, 1).translate(0.5, 0.5, 0), beamMaterial(i)); m.renderOrder = 5; return m; });
    const rope = kit.part('line');
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const guides = new Flock(13, 0, V(LAMPS[1].x, LAMP_Y + 1, -13), V(1.15, 0, 0.5), false, 5.35), sleepers = new Flock(15, 40, V(0, 0, 0), V(1.9, 0.35, 0.3));
    const birds = new Birds(kit, [guides, sleepers, new Flock(17, 70, V(0, 21, -22), V(5, 3.4, 9), true), new Flock(9, 110, V(21.5, 25, -26), V(2, 2.6, 6), true)]);
    scene.add(buildSky(), ring, ...buildWorld(kit), ...lamps.map((l) => l.group), sea, boat.group, glass, rope, birds.mesh, ...beams);

    const works = new Works(LAMPS.map((l) => l.trouble), ROOST);
    const pos = V(0, 0, 0), vel = V(0, 0, 0), raft = V(0, 0, 0), eye = V(0, 0, 0), tmp = V(0, 0, 0), cam = { x: START.view, z: 0, zoom: 1 };
    const theta = [0, 0, 0, 0], glow = [0, 0, 0, 0], wake = [0, 0, 0, 0];
    let yaw = 0, want = 0, q = 0, effort = 0, face = 1, holding = -1, target = 1, turn = 0, spin = 0, end = -1, day = 0, level = 0, told = 0, time = 0, knocked = 0, leaving = false;
    const live = () => { const c = ctx.audio.ctx; return c && c.state === 'running' ? c : null; };
    const thud = (v: number, f = 300) => { const c = live(); if (c) { noiseBurst(c, ctx.audio.sfxBus, ctx.audio.white, c.currentTime, 0.16, 0.4 * v, 'lowpass', f, 70, 1.4); noiseBurst(c, ctx.audio.sfxWet, ctx.audio.white, c.currentTime, 0.2, 0.3 * v, 'lowpass', f * 1.4, 90, 1.2); } };
    const clank = () => { const c = live(); if (c) fmNote(c, ctx.audio.sfxWet, c.currentTime, 190 + Math.random() * 60, 0.12, { ratio: 2.76, index: 2, decay: 0.9 }); };

    /** The lamps' places. The fourth moves with its raft. */
    const lampAt = (i: number) => (i === 3 ? raft : LAMPS[i]);
    const anglesFrom = (i: number) => { const l = lampAt(i); return U.uEye.value.map((_, k) => { eyeAt(k, turn, eye); return Math.atan2(eye.y - LAMP_Y - level, eye.x - l.x); }); };
    const near = (i: number) => Math.abs(pos.x - lampAt(i).x) < 5.5 && pos.z < (i === 3 && works.lamps[3].trouble === 'adrift' ? 9 : -1.5) && (i !== 3 || works.lamps[3].trouble !== 'adrift' || Math.abs(pos.z - raft.z) < 9);
    const byPost = () => Math.abs(pos.x - LAMPS[3].x) < 9 && pos.z < 0;
    const byGlass = () => glass.visible && Math.hypot(pos.x - GLASS.x, pos.z - GLASS.z) < 5;
    /** What still needs you, and where the birds sit there. */
    const needs = (i: number) => { const l = works.lamps[i]; return l.eye < 0; };
    const perch = (i: number) => (i === 0 && works.lamps[0].trouble === 'glass' && !works.carrying ? V(GLASS.x, 0.95, GLASS.z - 0.6) : V(lampAt(i).x, LAMP_Y + 1.0, lampAt(i).z));
    let perched = '';
    const guide = (now = false) => {
      // what you have just found broken is what they show you next
      for (let i = 0; i < 4; i++) if (!now && holding < 0 && near(i) && needs(i)) target = i;
      if (!needs(target)) { const open = LAMPS.map((_, i) => i).filter(needs); if (open.length) target = open.reduce((a, b) => (Math.abs(lampAt(a).x - pos.x) < Math.abs(lampAt(b).x - pos.x) ? a : b)); }
      const p = needs(target) ? perch(target) : V(0, RING.y + RING.outer + 0.8, RING.z), key = `${Math.round(p.x)} ${Math.round(p.y)}`;
      if (key === perched && !now) return;
      if (!now && perched) unfurl(ctx.audio);
      perched = key;
      guides.ledge = p.y > 20 ? 0 : p.y < 3 ? 0.9 : LAMP_Y + 1.0 - (target === 3 ? 0.45 : 2.95);
      guides.home(p, now);
    };

    /** Puts beam i where its lamp points. */
    const aim = (i: number) => {
      const l = lampAt(i), a = U.uA.value[i], b = U.uB.value[i], t = theta[i], locked = works.lamps[i].eye, angles = anglesFrom(i), k = locked >= 0 ? locked : works.under(t, angles);
      a.set(l.x + Math.cos(t) * 1.2, LAMP_Y + level * +(i === 3) + Math.sin(t) * 1.2, l.z);
      if (k >= 0) { eyeAt(k, turn, b); b.z -= 0.4; return k; }
      // as deep into the picture as the eyes it is nearest to
      let sum = 0, reach = 0;
      angles.forEach((q1, e) => { eyeAt(e, turn, eye); const w = 1 / ((q1 - t) ** 2 + 0.004); sum += w; reach += w * Math.hypot(eye.x - l.x, eye.y - LAMP_Y); });
      reach /= sum;
      b.set(l.x + Math.cos(t) * 130, LAMP_Y + Math.sin(t) * 130, l.z + (RING.z + 1 - l.z) * (130 / reach));
      return -1;
    };

    const stamp = (x: number, z: number, r: number) => {
      const sx = TRAIL.w / (TRAIL.x * 2), sz = TRAIL.h / (TRAIL.z * 2), cx = (x + TRAIL.x) * sx, cz = (z + TRAIL.z) * sz, rx = r * sx, rz = r * sz;
      for (let j = Math.max(0, Math.floor(cz - rz)); j <= Math.min(TRAIL.h - 1, cz + rz); j++) for (let i = Math.max(0, Math.floor(cx - rx)); i <= Math.min(TRAIL.w - 1, cx + rx); i++) {
        const d = Math.hypot((i - cx) / rx, (j - cz) / rz); if (d < 1) age[j * TRAIL.w + i] = Math.max(age[j * TRAIL.w + i], 1 - d * d);
      }
    };
    const follow = (dt: number) => {
      let x = pos.x + (START.view - START.x) * face, zoom = 1, z = 0;
      if (holding >= 0) { x = lampAt(holding).x * 0.44; zoom = 2.55 + 0.004 * Math.abs(lampAt(holding).x); }
      else if (end >= 0 && end < 17) { x = pos.x * 0.35; zoom = 2.6 + Math.abs(pos.x) * 0.008; }
      else if (pos.z < -11) { z = pos.z + 11; x = pos.x * 0.6; zoom = 1 - 0.18 * smoothstep(-15, -60, pos.z); }
      const s = 1 - Math.exp(-(holding >= 0 || (end >= 0 && end < 22) ? 0.75 : 1.1) * dt);
      cam.x += (x - cam.x) * s; cam.zoom += (zoom - cam.zoom) * s; cam.z += (z - cam.z) * s;
      camera.position.set(cam.x, 2.15 + 1.6 * Math.max(0, cam.zoom - 1), DIST * cam.zoom + cam.z);
      camera.rotation.set(LOOK + 0.002 * (cam.zoom - 1), 0, 0);
      // keep the width of the picture on narrow screens
      const fov = clamp(20 * Math.sqrt(1.6 / camera.aspect), 20, 34);
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    };

    const place = (x: number, z: number) => { pos.set(x, 0, z); vel.set(0, 0, 0); };
    const wakeEye = () => {
      const c = live(), notes = [38, 45, 50, 57], n = works.awake;
      if (c) { bell(c, ctx.audio.sfxWet, c.currentTime, mtof(notes[n - 1]), 0.9, 3); bell(c, ctx.audio.sfxBus, c.currentTime, mtof(notes[n - 1] + 12), 0.18, 2.5); }
      holding = -1;
      if (works.done) { end = 0; slide(ctx.audio, 3.5); }
    };

    return {
      scene, camera, player,
      get goal() { return day ? '' : works.done ? 'The ring is open. Go in' : `Wake the ring's four eyes  ·  ${works.awake} of 4`; },
      get hint() { return holding >= 0 ? 'A D TURN THE LAMP  ·  E LET GO' : 'A D POLE  ·  W S FAR SIDE, NEAR SIDE  ·  SHIFT HARDER  ·  E USE'; },
      post: { grain: 0, film: 0.45, fringe: 0, vignette: 0.12, tv: 0, bloom: 0.10, oil: 0.8 },
      music: 'drowned',
      loading: kit.ready,
      debug: { works, pos, vel, raft, theta, cam, place, anglesFrom, get holding() { return holding; }, get end() { return end; }, get day() { return day; }, get turn() { return turn; } },
      enter() {
        works.reset();
        place(START.x, -1.5);
        raft.set(RAFT.x, 0, RAFT.z);
        LAMPS.forEach((l, i) => { theta[i] = l.from; glow[i] = wake[i] = 0; });
        yaw = want = q = effort = turn = spin = day = level = knocked = time = told = 0;
        face = 1; holding = end = -1; target = 1; leaving = false; perched = '';
        age.fill(0);
        glass.visible = true;
        glass.position.set(GLASS.x, 0, GLASS.z);
        Object.assign(cam, { x: START.view, z: 0, zoom: 1 });
        sleepers.home(eyeAt(ROOST, 0, V(0, 0, 0)).add(V(0, 1.55, 0.2)), true);
        guide(true);
      },
      prompt() {
        if (leaving || (end >= 0 && end < 15)) return '';
        if (holding >= 0) return '';
        if (works.done) return day || pos.z < -14 ? '' : Math.abs(pos.x) < REACH.gate - 2 ? '[W] INTO THE RING' : '';
        if (byGlass()) return '[E] LIFT IT ABOARD';
        if (works.towing) return byPost() ? '[E] MAKE IT FAST' : '';
        for (let i = 0; i < 4; i++) {
          if (!near(i)) continue;
          const l = works.lamps[i];
          if (l.eye >= 0) continue;
          if (l.trouble === 'vines') return '[E] PULL';
          if (l.trouble === 'glass') return works.carrying ? '[E] SET THE GLASS' : 'ITS GLASS IS GONE';
          if (l.trouble === 'adrift') return '[E] TAKE IT IN TOW';
          return '[E] TURN THE LAMP';
        }
        return '';
      },
      update(dt, _t, active) {
        time += dt;
        const t = time, k = active && !leaving ? input.keys : new Set<string>(), has = (...c: string[]) => +c.some((x) => k.has(x));
        const dx = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft'), dz = has('KeyS', 'ArrowDown') - has('KeyW', 'ArrowUp');

        /* ---- the boat ---- */
        const pole = holding < 0 && (dx || dz) ? 1 : 0, hard = has('ShiftLeft', 'ShiftRight');
        if (pole) { if (dx) face = dx; want = Math.atan2(-dz * 0.8, dx || (pos.z < -11 || dz < 0 && Math.abs(pos.x) < REACH.gate && works.done ? 0.05 : face * 0.9)); }
        // he finishes the stroke he began
        if (pole || q > 0) {
          const before = q;
          q += dt / (STROKE * (hard ? 0.72 : 1));
          if (before < 0.02 && q >= 0.02 && active) stroke(ctx.audio, false);
          if (q >= 1) q = pole ? q - 1 : 0;
          if (pole && q < 0.62) { const l = Math.hypot(dx, dz * 0.75), a = (hard ? 6.2 : 4.3) * Math.sin((q / 0.62) * Math.PI) * (works.towing ? 0.62 : 1); vel.x += (dx / l) * a * dt; vel.z += ((dz * 0.75) / l) * a * dt * (works.done && Math.abs(pos.x) < REACH.gate ? 1.15 : 0.8); }
        }
        effort += ((pole || q > 0 ? 1 : 0) - effort) * (1 - Math.exp(-3 * dt));
        const turnBy = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw));
        yaw += clamp(turnBy, -0.95 * dt, 0.95 * dt);
        vel.multiplyScalar(Math.exp(-0.34 * dt));
        pos.addScaledVector(vel, dt);
        const gate = works.done && end > 12 && Math.abs(pos.x) < REACH.gate, far = day ? (Math.abs(pos.x) < REACH.gate ? -66 : REACH.far) : gate ? -200 : pos.z < -11 ? -200 : REACH.far;
        if (Math.abs(pos.x) > REACH.x) { pos.x = Math.sign(pos.x) * REACH.x; vel.x *= -0.2; }
        if (pos.z > REACH.near) { pos.z = REACH.near; vel.z = 0; }
        if (pos.z < far) { pos.z = far; vel.z = 0; }
        if (pos.z < -11 && Math.abs(pos.x) > REACH.gate - 1) { pos.x = Math.sign(pos.x) * (REACH.gate - 1); vel.x = 0; }
        // posts in the dark
        const hit = (x: number, z: number, r: number) => {
          for (const along of [-3.2, -1.1, 1.1, 3.2]) {
            const ox = pos.x + Math.cos(yaw) * along - x, oz = pos.z - Math.sin(yaw) * along - z, d = Math.hypot(ox, oz);
            if (d >= r || d < 1e-4) continue;
            const nx = ox / d, nz = oz / d, v = vel.x * nx + vel.z * nz;
            pos.x += nx * (r - d); pos.z += nz * (r - d);
            if (v < 0) { vel.x -= 1.25 * v * nx; vel.z -= 1.25 * v * nz; if (v < -0.5 && time - knocked > 0.6 && active) { knocked = time; thud(Math.min(1, -v * 0.4)); } }
          }
        };
        for (const s of STUMPS) hit(s[0], s[1], s[2] + 0.75);
        if (!works.towing && works.lamps[3].trouble === 'adrift') hit(raft.x, raft.z, 2.7);

        /* ---- the raft ---- */
        if (works.towing) { const ox = raft.x - pos.x, oz = raft.z - pos.z, d = Math.hypot(ox, oz); if (d > 8) { raft.x = pos.x + (ox / d) * 8; raft.z = pos.z + (oz / d) * 8; } }
        else if (works.lamps[3].trouble === 'none') { const s = 1 - Math.exp(-1.3 * dt); raft.x += (LAMPS[3].x - raft.x) * s; raft.z += (LAMPS[3].z - raft.z) * s; }

        /* ---- the lamps ---- */
        if (holding >= 0) {
          const l = LAMPS[holding], left = l.to > l.from ? 1 : -1, lo = Math.min(l.from, l.to), hi = Math.max(l.from, l.to), angles = anglesFrom(holding), on = works.under(theta[holding], angles);
          // heavy, and it drags a little where an eye is
          theta[holding] = clamp(theta[holding] + (-dx - dz * left) * (on >= 0 ? 0.10 : 0.30) * dt, lo, hi);
          if (active) { const r = works.rest(holding, works.under(theta[holding], angles), dt); if (r === 'birds') { sleepers.home(V(56, 23.9, -44)); unfurl(ctx.audio); unfurl(ctx.audio); } else if (r === 'woke') { theta[holding] = angles[on] ?? theta[holding]; wakeEye(); } }
        }
        LAMPS.forEach((l, i) => {
          const s = works.lamps[i], g = lamps[i], on = holding === i || s.eye >= 0 ? 1 : theta[i] !== l.from ? 0.35 : 0;
          glow[i] += (on * (end > 3 ? Math.max(0, 1 - (end - 3) / 4) : 1) - glow[i]) * (1 - Math.exp(-2.5 * dt));
          U.uI.value[i] = glow[i] * (0.97 + 0.03 * Math.sin(t * 31 + i));
          const at = aim(i);
          if (s.eye >= 0 && end < 0) theta[i] = anglesFrom(i)[s.eye];
          const p = lampAt(i);
          g.group.position.set(p.x, i === 3 ? level + 0.05 * Math.sin(t * 0.9) : 0, p.z);
          if (i === 3) g.group.rotation.z = s.trouble === 'adrift' ? 0.07 + 0.03 * Math.sin(t * 0.7) : g.group.rotation.z * Math.exp(-dt);
          g.head.rotation.z = theta[i];
          g.lens.visible = s.trouble !== 'glass';
          g.vines.forEach((v, j) => { const gone = j >= s.vines; v.position.y += gone ? -3.2 * dt : -v.position.y; v.visible = v.position.y > -9; });
          const e = at >= 0 && holding === i ? works.waking * 0.5 : 0, w = s.eye >= 0 ? s.eye : at;
          if (w >= 0) { const goal = works.eyes[w] ? 1 : works.birds && w === ROOST ? 0 : e; wake[w] += (goal - wake[w]) * (1 - Math.exp(-3 * dt)); }
          beams[i].visible = glow[i] > 0.01;
        });
        U.uEye.value.forEach((v, i) => { if (!works.eyes[i] && holding < 0) wake[i] *= Math.exp(-2 * dt); eyeAt(i, turn, eye); v.set(eye.x, eye.y, eye.z + 1.5, wake[i] * (0.92 + 0.08 * Math.sin(t * 1.1 + i))); });

        /* ---- the end ---- */
        if (end >= 0) {
          if (active || day) end += dt;
          spin += ((end > 3 ? 0.045 : 0) - spin) * (1 - Math.exp(-0.35 * dt));
          turn += spin * dt;
          level = -1.5 * smoothstep(4, 16, end);
        }
        ring.rotation.z = turn;
        U.uOpen.value = smoothstep(6, 17, end);
        U.uDay.value = day;
        U.uLevel.value = level;
        if (!leaving && !day && pos.z < REACH.through) {
          leaving = true;
          ctx.fade(() => {
            if (!leaving) return;
            leaving = false;
            day = 1;
            place(START.x, -1.5);
            yaw = want = 0; face = 1;
            age.fill(0);
            Object.assign(cam, { x: START.view, z: 0, zoom: 1 });
          }, 1.6);
        }

        /* ---- what you see ---- */
        sea.position.y = level;
        glass.position.y = level + 0.33 + 0.04 * Math.sin(t);
        boat.cargo.visible = works.carrying;
        boat.group.position.set(pos.x, level + 0.05 * Math.sin(t * 0.8), pos.z);
        boat.group.rotation.set(0.018 * Math.sin(t * 0.9) + 0.03 * effort * Math.sin(q * Math.PI * 2), yaw, 0.012 * Math.sin(t * 0.63), 'YXZ');
        boat.update(dt, q, effort, t);
        U.uBoat.value.copy(boat.group.position);
        rope.visible = works.towing;
        if (works.towing) { const a = tmp.set(pos.x - Math.cos(yaw) * 4.2, level + 1.0, pos.z + Math.sin(yaw) * 4.2), b = eye.set(raft.x, level + 0.5, raft.z), l = a.distanceTo(b); rope.position.copy(a); rope.scale.set(1, l, 1); rope.quaternion.setFromUnitVectors(UP, b.sub(a).divideScalar(l)); }
        for (const along of [-3.6, -2, 0, 2, 3.6]) stamp(pos.x + Math.cos(yaw) * along, pos.z - Math.sin(yaw) * along, 0.75 + 0.12 * Math.hypot(vel.x, vel.z));
        if (works.lamps[3].trouble === 'adrift') stamp(raft.x, raft.z, 2.1);
        const heal = dt / 26;
        for (let i = 0; i < age.length; i++) if (age[i] > 0) { age[i] = Math.max(0, age[i] - heal); trail[i] = age[i] * 255; }
        trailMap.needsUpdate = true;
        guide();
        birds.update(dt, t);
        follow(dt);
        U.uTime.value = t;

        if (active && t - told > 0.3) {
          told = t;
          ctx.audio.trigger('ring', { eyes: works.awake, near: holding >= 0 ? works.waking : 0, turn: smoothstep(3, 9, end), open: U.uOpen.value, day });
        }
      },
      onKey(code) {
        if (code !== 'KeyE' || leaving || works.done) return;
        if (holding >= 0) { holding = -1; clank(); return; }
        if (byGlass()) { if (works.lift()) { glass.visible = false; clank(); } return; }
        if (works.towing) { if (byPost()) { works.moor(3); thud(0.8); clank(); } else { works.untie(); thud(0.3); } return; }
        for (let i = 0; i < 4; i++) {
          if (!near(i) || works.lamps[i].eye >= 0) continue;
          const l = works.lamps[i];
          if (l.trouble === 'vines') { works.pull(i); thud(0.5, 900); unfurl(ctx.audio); }
          else if (l.trouble === 'glass') { if (works.setGlass(i)) clank(); }
          else if (l.trouble === 'adrift') { works.tie(i); thud(0.4); }
          else { holding = i; clank(); thud(0.6); }
          return;
        }
      },
    };
  },
};
const UP = new THREE.Vector3(0, 1, 0);
