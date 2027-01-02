import * as THREE from 'three';
import { Player } from '../../core/player';
import { footstep, snowStep } from '../../audio/sfx';
import { bell, mtof, noiseBurst } from '../../audio/synth';
import { drift } from '../shared/particles';
import { depthFirst } from '../shared/real';
import { Robed, build } from './build';
import { DRUM, FLOOR, GROUND, LAMPS, SOURCE, START } from './layout';
import { SUN, U, buildSky, flame, sunMap } from './look';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Two Moons: a white palace at the edge of a frozen plain. In its golden hall
 * burns a fire; out on the plain stands a dark drum. Carry the one to the
 * other, lamp by lamp, before the wind takes it.
 */
const NOTES = [50, 57, 62, 65, 69, 74];
/** Seconds a flame lasts out of doors. */
const LIFE = 15;

export const moons: SceneDef = {
  id: 'moons',
  name: 'Two Moons',
  blurb: "Carry a tiny flame through a grand white palace, and don't let the wind blow your big moment.",
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.2, 2400);
    const { world, casters, rest, flames, great } = build();
    sunMap.bake(ctx.renderer, casters, SUN, new THREE.Vector3(60, 0, -130), 300, 4096);
    const me = new Robed(), carried = flame(0.42), others = Array.from({ length: 5 }, () => new Robed());
    const dust = drift({ count: 700, size: 30, velocity: [-1.5, -0.25, 0.6], color: 0xf4f0e2, px: 1.8, opacity: 0.45 });
    scene.add(buildSky(), ...casters.map(depthFirst), ...casters, ...rest, me.group, carried, ...others.map((o) => o.group), dust.points);
    // the great bowl throws a column of light once it burns
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 420, 24, 1, true).translate(0, 210, 0), new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying float vY; varying vec3 vN, vE; void main() { vY = position.y / 420.0; vec4 w = modelMatrix * vec4(position, 1.0); vN = normal; vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying float vY; varying vec3 vN, vE; uniform float uDone, uTime; void main() { float f = abs(dot(normalize(vN.xz), normalize(vE.xz))); gl_FragColor = vec4(vec3(1.0, 0.76, 0.36) * f * f * smoothstep(vY, vY + 0.1, uDone * 1.5) * (1.0 - vY) * (0.42 + 0.04 * sin(uTime * 3.0 - vY * 40.0)), 1.0); }',
    }));
    pillar.position.set(DRUM.x, DRUM.y + 2, DRUM.z);
    pillar.frustumCulled = false;
    scene.add(pillar);

    const player = new Player(camera, world, { walk: 3.6, sprint: 6.6, jump: 5.2, eye: 1.62, smoothSteps: true });
    let light = 0, done = false, end = 0, dist = 5, told = 0, lost = 0;
    const lit = LAMPS.map(() => false), eye = new THREE.Vector3(), look = new THREE.Vector3();
    const count = () => lit.filter(Boolean).length;
    const near = (x: number, z: number, r: number) => Math.hypot(player.pos.x - x, player.pos.z - z) < r;
    const atSource = () => near(SOURCE.x, SOURCE.z, 4) && player.pos.y > FLOOR - 1;
    const atLamp = () => LAMPS.findIndex((l) => near(l.x, l.z, 2.6));
    const atGreat = () => near(DRUM.x, DRUM.z, 6);
    const indoors = () => player.pos.x < -16 || near(DRUM.x, DRUM.z, DRUM.r);

    const chime = (note: number, v: number, delay = 0) => {
      const c = ctx.audio.ctx;
      if (!c || c.state !== 'running') return;
      bell(c, ctx.audio.sfxBus, c.currentTime + delay, mtof(note), v, 1.8);
      bell(c, ctx.audio.sfxWet, c.currentTime + delay, mtof(note), v, 2.4);
    };
    const whoosh = (v: number, up: boolean) => {
      const c = ctx.audio.ctx;
      if (c && c.state === 'running') noiseBurst(c, ctx.audio.sfxBus, ctx.audio.white, c.currentTime, 0.6, v, 'bandpass', up ? 240 : 900, up ? 1100 : 180, 0.8);
    };

    /** Pilgrims: up and down the terrace; when it is over, one to every lamp. */
    const HOME = [{ x: -5, z: -25, to: -44 }, { x: 1, z: -78, to: -170 }, { x: -6, z: -140, to: -92 }, { x: -2, z: -215, to: -130 }, { x: 3, z: -36, to: -8 }];
    const reset = () => others.forEach((o, i) => { o.pos.set(HOME[i].x, 0, HOME[i].z); o.yaw = i % 2 ? 0 : Math.PI; });
    const pilgrims = (dt: number, t: number) => others.forEach((o, i) => {
      let v = 0;
      const h = HOME[i], target = done ? { x: LAMPS[i].x + 1.6, z: LAMPS[i].z + 1.2 } : null;
      let gx: number, gz: number;
      if (target) {
        // through the gate first, then from lamp to lamp
        if (o.pos.x < 6.5) { gx = Math.abs(o.pos.z + 54) > 2.5 ? Math.min(3, o.pos.x + 1) : 12; gz = -54; }
        else { let n = 0; while (n < i && LAMPS[n].z > o.pos.z - 2) n++; gx = LAMPS[n].x + 1.6; gz = LAMPS[n].z + (n === i ? 1.2 : -2.6); }
      } else { const leg = Math.floor(t / 47 + i * 0.37) % 2; gx = h.x; gz = leg ? h.to : h.z; }
      const dx = gx - o.pos.x, dz = gz - o.pos.z, d = Math.hypot(dx, dz), clear = Math.hypot(player.pos.x - o.pos.x, player.pos.z - o.pos.z) > 1.1;
      if (d > 0.5 && clear) {
        v = done ? 2.6 : 1.15;
        const g = Math.atan2(-dx, -dz) - o.yaw;
        o.yaw += Math.atan2(Math.sin(g), Math.cos(g)) * (1 - Math.exp(-3 * dt));
        o.pos.x += (dx / d) * v * dt; o.pos.z += (dz / d) * v * dt;
      }
      o.pos.y = world.groundHeight(o.pos.x, o.pos.z, 0.3);
      o.update(dt, v);
    });

    const follow = (dt: number, snap = false) => {
      const cp = Math.cos(player.pitch), s = Math.sin(player.yaw), c = Math.cos(player.yaw);
      look.set(player.pos.x + c * 0.5, camera.position.y + 0.12, player.pos.z - s * 0.5);
      const hit = (x: number, y: number, z: number) => {
        if (y < GROUND.at(x, z) + 0.2 && x > 6.5) return true;
        if (world.boxes.solids.some((b) => x > b.x0 - 0.2 && x < b.x1 + 0.2 && y > b.y0 - 0.2 && y < b.y1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2)) return true;
        const r = Math.hypot(x - DRUM.x, z - DRUM.z);
        return r > DRUM.r - 3.4 && r < DRUM.r + 1.7 && y < DRUM.y + DRUM.h + 1.5 && !(near(DRUM.x, DRUM.z, DRUM.r + 5) && !near(DRUM.x, DRUM.z, DRUM.r - 6) && y < DRUM.y + 8.8);
      };
      let d = 0.6;
      while (d < 5.4 && !hit(look.x + s * cp * d, look.y - Math.sin(player.pitch) * d, look.z + c * cp * d)) d += 0.15;
      dist = snap || d < dist ? d : dist + (d - dist) * (1 - Math.exp(-3 * dt));
      eye.set(look.x + s * cp * dist, look.y - Math.sin(player.pitch) * dist, look.z + c * cp * dist);
      camera.position.copy(eye);
      me.group.visible = dist > 0.9;
    };
    const first = [new THREE.Vector3(0.33, 0.33, -1), new THREE.Vector3(0.03, 0.215, -1)], last = [new THREE.Vector3(0.16, 1.15, -0.62), new THREE.Vector3(0.16, 1.15, -0.62)], way = new THREE.Vector3();

    return {
      scene, camera, player,
      get goal() {
        if (done) return '';
        if (count() === LAMPS.length) return 'Bring the light to the dark drum';
        return light <= 0 && !count() ? 'Take a flame from the golden hall' : `Carry the flame from lamp to lamp  ·  ${count()} of ${LAMPS.length}`;
      },
      hint: 'WASD WALK  ·  SHIFT RUN  ·  SPACE JUMP  ·  E USE',
      post: { grain: 0.35, fringe: 0, vignette: 0.34, tv: 0, bloom: 0.32 },
      music: 'moons',
      debug: {
        world, lit, LAMPS, DRUM, SOURCE, get light() { return light; }, set light(v: number) { light = v; }, get end() { return end; }, others,
        teleport(x: number, z: number, yaw: number, y = 0) { player.spawn(new THREE.Vector3(x, y - 50, z), new THREE.Vector3(x - Math.sin(yaw), 0, z - Math.cos(yaw)), 0.08); me.yaw = yaw; follow(0, true); },
      },
      enter() {
        light = end = lost = 0;
        done = false;
        lit.fill(false);
        reset();
        player.spawn(new THREE.Vector3(START.x, -50, START.z), new THREE.Vector3(START.x + 14, 0, START.z - 100), 0.10);
        me.yaw = player.yaw;
        me.pos.copy(player.pos);
        me.update(0, 0);
        follow(0, true);
      },
      prompt() {
        if (atSource()) return light < 0.95 ? '[E] TAKE THE LIGHT' : '';
        const l = atLamp();
        if (l >= 0) return lit[l] ? (light <= 0 && !done ? '[E] TAKE THE LIGHT' : '') : light > 0 ? '[E] LIGHT THE LAMP' : 'THE LAMP IS COLD';
        if (atGreat() && !done) return light <= 0 ? 'THE BOWL IS COLD' : count() === LAMPS.length ? '[E] GIVE THE LIGHT AWAY' : `${LAMPS.length - count()} LAMP${LAMPS.length - count() > 1 ? 'S ARE' : ' IS'} STILL DARK`;
        return lost > 0 ? 'THE WIND TOOK IT' : '';
      },
      update(dt, t, active) {
        player.update(dt, active);
        const v = Math.hypot(player.vel.x, player.vel.z);
        me.pos.copy(player.pos);
        if (v > 0.4) { const g = Math.atan2(-player.vel.x, -player.vel.z) - me.yaw; me.yaw += Math.atan2(Math.sin(g), Math.cos(g)) * (1 - Math.exp(-9 * dt)); }
        if (me.update(dt, v, player.onGround) && active) { if (player.pos.x > 8 && !near(DRUM.x, DRUM.z, DRUM.r)) snowStep(ctx.audio); else footstep(ctx.audio, true); }
        follow(dt);
        pilgrims(dt, t);

        // the wind eats at it; running feeds the wind; a burning lamp gives it back
        lost = light > 0 ? 0 : Math.max(0, lost - dt);
        if (light > 0 && active) {
          const l = atLamp();
          if (l >= 0 && lit[l]) light = Math.min(1, light + dt * 0.8);
          else if (!indoors() && player.pos.x > 6) {
            light -= (dt / LIFE) * (v > 4.5 ? 1.35 : 1) * (0.75 + 0.5 * Math.sin(t * 0.9) ** 2);
            if (light <= 0) { light = 0; lost = 4; whoosh(0.3, false); }
          }
        }
        const hold = 0.52, fx = player.pos.x - Math.sin(me.yaw) * hold, fz = player.pos.z - Math.cos(me.yaw) * hold, flick = 0.9 + 0.1 * Math.sin(t * 13);
        carried.visible = light > 0;
        carried.position.set(fx, player.pos.y + 1.05, fz);
        carried.scale.setScalar(0.16 + 0.3 * Math.sqrt(light) * flick);
        const F = U.uFire.value, ease = 1 - Math.exp(-2.5 * dt);
        F[7].set(fx, player.pos.y + 1.3, fz, light > 0 ? 0.25 + 0.6 * light : 0);
        lit.forEach((on, i) => { F[i + 1].w += ((on ? 0.9 : 0) - F[i + 1].w) * ease; flames[i].visible = F[i + 1].w > 0.03; flames[i].scale.setScalar(Math.max(0.01, F[i + 1].w * 1.05)); });
        end = Math.min(1, end + (done ? dt / 16 : 0));
        const e = end * end * (3 - 2 * end);
        U.uDone.value = e;
        F[8].w = Math.min(1.3, end * 9);
        great.visible = end > 0.004;
        great.scale.setScalar(5.5 * Math.min(1, end * 8));
        first.forEach((a, i) => { way.copy(a).normalize().lerp(last[i].clone().normalize(), e).normalize(); U.uMoon.value[i].set(way.x, way.y, way.z, (i ? 0.036 : 0.05) * (1 + e * (i ? 1.0 : 1.75))); });
        others.forEach((o) => { o.group.visible = Math.hypot(o.pos.x - camera.position.x, o.pos.z - camera.position.z) > 1.1; }); // not in front of the lens
        [me, ...others].forEach((o, i) => U.uWho.value[i].set(o.pos.x, o.pos.y, o.pos.z, 1));
        U.uTime.value = t;
        dust.points.visible = !indoors();
        dust.update(camera, t);
        if (active && t - told > 0.8) { told = t; ctx.audio.trigger('light', { lamps: count(), inside: indoors() ? 1 : 0, end: done ? 1 : 0 }); }
      },
      onKey(code) {
        if (code !== 'KeyE') return;
        const l = atLamp();
        if (atSource() && light < 0.95) { light = 1; whoosh(0.25, true); chime(62, 0.5); }
        else if (l >= 0 && lit[l] && light <= 0 && !done) { light = 1; whoosh(0.2, true); }
        else if (l >= 0 && !lit[l] && light > 0) { lit[l] = true; light = 1; whoosh(0.35, true); chime(NOTES[l], 1); chime(NOTES[l] + 12, 0.4, 0.5); }
        else if (atGreat() && !done && light > 0 && count() === LAMPS.length) {
          done = true;
          light = 0;
          whoosh(0.8, true);
          NOTES.forEach((n, i) => chime(n + (i % 2 ? 12 : 0), 0.8, 0.6 + i * 0.7));
        }
      },
    };
  },
};
