import * as THREE from 'three';
import { Player } from '../../core/player';
import { smoothstep } from '../../core/noise';
import { Hover } from '../../audio/hover';
import { carDoor, footstep, plateStep, slide } from '../../audio/sfx';
import { GARDEN, buildCity } from './city';
import { CAR, Craft, SAUCER, carGeometry, saucerGeometry } from './craft';
import { Clouds, Gauge, nearestPump, pumpAt } from './helium';
import { U, inkMaterial } from './ink';
import { CLOUDS, LOW, STATIONS } from './layout';
import { bakeShade } from './shade';
import { buildGround, buildSky } from './sky';
import { Traffic } from './traffic';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Helium City: a city that covers a small planet, drawn in ink. Start on foot
 * among the saucer towers, take a car or a saucer, and climb until the grey
 * city turns to cream and the ground curves away under the moon.
 */
const START = new THREE.Vector3(LOW.x, LOW.y, LOW.z + 82);

export const helium: SceneDef = {
  id: 'helium',
  name: 'Helium City',
  blurb: "Hop into a flying saucer and cruise around a tiny planet to dreamy synth brass, just don't run out of helium.",
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.25, 9800);
    const { world, objects } = buildCity();
    const shade = bakeShade(world);
    U.tShade.value = shade.texture;
    U.uShade.value = shade.size;
    const traffic = new Traffic(world), clouds = new Clouds(), gauge = new Gauge(), hover = new Hover(ctx.audio);
    const car = new Craft(CAR, carGeometry(0.42), inkMaterial, world), saucer = new Craft(SAUCER, saucerGeometry(0.05), inkMaterial, world);
    const crafts = [car, saucer];
    scene.add(buildSky(), buildGround(), ...objects, ...traffic.objects, car.group, saucer.group, clouds.points, gauge.mesh);

    const player = new Player(camera, world, { walk: 4.6, sprint: 8.5, jump: 6 });
    let flown: Craft | null = null, last: Craft = car, filling = false, wasFull = false, told = 0, seenGarden = false;
    player.onStep = () => (player.pos.y > 1 && player.pos.y < LOW.y + 1 ? plateStep : (e: typeof ctx.audio) => footstep(e, true))(ctx.audio);

    const boardable = () => {
      const best = car.distance(player.pos) < saucer.distance(player.pos) ? car : saucer;
      return best.distance(player.pos) < 1.7 ? best : null;
    };

    /** Brings the craft you used last to an open spot close by. */
    const call = () => {
      if (flown || boardable()) return;
      const { x, y, z } = player.pos;
      for (const r of [8, 12, 17, 24]) for (let i = 0; i < 12; i++) {
        const a = player.yaw + Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6);
        const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, g = world.groundHeight(px, pz, y);
        const flat = Math.abs(g - y) < 1.2 && world.open(px, pz, g) && [0, 1, 2, 3].every((k) => {
          const qx = px + Math.sin(k * 1.571) * 3.2, qz = pz + Math.cos(k * 1.571) * 3.2;
          return Math.abs(world.groundHeight(qx, qz, y) - g) < 0.4 && world.open(qx, qz, g);
        });
        const other = crafts.find((c) => c !== last)!;
        if (!flat || Math.hypot(other.pos.x - px, other.pos.z - pz) < 8) continue;
        last.fuel = Math.max(last.fuel, 0.15); // whoever sends it is kind
        last.descend(px, g, pz, player.yaw);
        slide(ctx.audio, 1.6);
        return;
      }
      ctx.audio.blip();
    };

    return {
      scene, camera, player,
      hint: 'E FLY  ·  SPACE UP  ·  C DOWN  ·  R CALL CRAFT',
      post: { grain: 0.4, fringe: 0, vignette: 0.42, tv: 0, bloom: 0.55, edgeFringe: 1 },
      music: 'heliumCity',
      debug: { world, car, saucer, clouds, traffic, STATIONS, CLOUDS, get flown() { return flown; }, get filling() { return filling; } },
      enter() {
        flown = null;
        last = car;
        filling = wasFull = seenGarden = false;
        car.fuel = 0.38;
        saucer.fuel = 0.6;
        car.place(LOW.x + 13, LOW.y, LOW.z - 2, -0.35);
        saucer.place(LOW.x - 19, LOW.y, LOW.z - 6, 0);
        clouds.reset();
        gauge.mesh.visible = false;
        player.spawn(START.clone().setY(START.y - 50), new THREE.Vector3(LOW.x + 6, 0, LOW.z - 100), 0.11);
      },
      prompt() {
        if (flown) return filling ? '' : flown.canLeave ? '[E] GET OUT' : '';
        const c = boardable();
        return c ? `[E] FLY THE ${c.spec.name}` : '';
      },
      update(dt, t, active) {
        for (const c of crafts) c.update(dt, t, active);
        if (flown) {
          player.pos.copy(flown.pos);
          player.headUnder = false;
          flown.camera(camera, dt, t);
          if (flown.bump > 6) slide(ctx.audio, 0.15);
        } else player.update(dt, active);

        // helium: from a pump, or straight out of a cloud
        clouds.update(dt);
        filling = false;
        if (flown && active) {
          const pump = pumpAt(flown.pos), cloud = clouds.at(flown.pos);
          let rate = 0;
          if (pump >= 0 && flown.speed < 16) rate = 0.15;
          else if (cloud >= 0 && clouds.left[cloud] > 0.05) {
            rate = 0.11 * clouds.left[cloud];
            if (flown.fuel < 1) clouds.left[cloud] = Math.max(0, clouds.left[cloud] - dt * 0.12);
          }
          if (rate && flown.fuel < 1) { filling = flown.fuel < 0.995; flown.fuel = Math.min(1, flown.fuel + rate * dt); }
          const full = flown.fuel >= 1;
          if (full && !wasFull) ctx.audio.trigger('full');
          // wait for some of it to be used before cheering again
          wasFull = full || (wasFull && flown.fuel > 0.9);
        }

        const { position: eye } = camera;
        const high = smoothstep(70, 330, eye.y);
        U.uTime.value = t;
        U.uHigh.value = high;
        // the climb also makes the planet small
        U.uBend.value = 1 / (2 * (30000 + (6500 - 30000) * high));
        crafts.forEach((c, i) => U.uCraft.value[i].set(c.pos.x, c.pos.y - (c.flying ? 0 : c.spec.radius * 0.8), c.pos.z, c.spec.reach * 0.75));
        traffic.update(dt, flown ? flown.pos : null);

        gauge.mesh.visible = !!flown;
        if (flown) {
          const p = nearestPump(flown.pos), dx = p.x - flown.pos.x, dz = p.z - flown.pos.z;
          const bearing = Math.atan2(-dx, -dz) - camera.rotation.y;
          gauge.draw({ fuel: flown.fuel, speed: flown.speed, height: Math.max(0, flown.pos.y - flown.spec.radius), filling, bearing: Math.atan2(Math.sin(bearing), Math.cos(bearing)), distance: p.distance, time: t, aspect: camera.aspect });
        }
        if (active) {
          hover.set(flown ? { speed: flown.speed, thrust: flown.thrust, saucer: flown === saucer } : null, filling ? flown!.fuel : null);
          if (t - told > 1) { told = t; ctx.audio.trigger('height', { v: smoothstep(40, 500, eye.y) }); }
          if (!flown && !seenGarden && Math.abs(player.pos.y - GARDEN.y) < 3 && Math.hypot(player.pos.x - GARDEN.x, player.pos.z - GARDEN.z) < GARDEN.r - 2) {
            seenGarden = true;
            ctx.audio.trigger('garden');
          }
        }
      },
      onKey(code) {
        if (code === 'KeyR') call();
        if (code !== 'KeyE') return;
        if (flown) {
          if (!flown.canLeave) return;
          const spot = flown.leave();
          if (!spot) return;
          const yaw = camera.rotation.y;
          flown = null;
          carDoor(ctx.audio);
          player.spawn(spot.clone().setY(spot.y - 50), new THREE.Vector3(spot.x - Math.sin(yaw), 0, spot.z - Math.cos(yaw)), 0.05);
        } else {
          const c = boardable();
          if (!c) return;
          flown = last = c;
          wasFull = c.fuel > 0.9;
          carDoor(ctx.audio);
          c.enter(player.yaw, player.pitch);
        }
      },
    };
  },
};
