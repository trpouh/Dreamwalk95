import * as THREE from 'three';
import { input } from '../../core/input';
import { Player } from '../../core/player';
import { door, footstep, plateStep, slide } from '../../audio/sfx';
import { caption } from '../../ui/caption';
import { Kit } from '../shared/kit';
import { depthFirst } from '../shared/real';
import { drift } from '../shared/particles';
import { buildShaft } from './build';
import { bakeWater } from './water';
import { Gates, type Trouble } from './gates';
import { BRIDGE, BURST_AT, GATE_AT, LEVER, LOG, PORTAL, SPARE, START, STATION, SWITCH_AT, at } from './layout';
import { SKY, U, material, shade } from './look';
import { ShaftWorld } from './world';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * The Spillway: you keep a waterfall. It can be turned off. Four gates on the
 * great pipe, each with something the matter, then the lever in the station.
 */
const TROUBLES: readonly Trouble[] = ['none', 'power', 'wheel', 'flood'];
const WHY = { power: 'NO POWER. THERE IS A SWITCH ALONG THE WALL', wheel: 'THE WHEEL IS GONE. ONE HANGS IN THE STATION', flood: 'TOO MUCH WATER' } as const;
const SAID = ['One. It sounds lower now.', 'Two. You can hear yourself walk.', 'Three. The burst pipe has gone quiet.', 'Four. Only the lever is left.'];
const KEYS = 'WASD WALK  ·  MOUSE LOOK  ·  SHIFT RUN  ·  E USE';
/** Windows must not hide what is behind them. */
const isGlass = (o: THREE.Object3D) => (o as THREE.Mesh).geometry.getAttribute('aFace').getZ(0) === 2;
type Thing = 'gate0' | 'gate1' | 'gate2' | 'gate3' | 'switch' | 'spare' | 'log' | 'lever' | 'morning';

export const spillway: SceneDef = {
  id: 'spillway',
  name: 'The Spillway',
  blurb: "Look after an ancient, thundering waterfall, then do the one thing you probably shouldn't: turn it off.",
  effects: { pixels: 0, tv: 0, sfx: 0.9 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.08, 700);
    const kit = new Kit('spillway', material), parts = buildShaft(kit), world = new ShaftWorld(), gates = new Gates(TROUBLES);
    const drops = drift({ count: 700, size: 30, velocity: [-0.8, -2.2, 0.5], color: 0xc8dce6, px: 5, opacity: 0.35 });
    scene.background = new THREE.Color(0.5, 0.63, 0.63);
    scene.add(...parts.objects, drops.points);
    // shadows of everything that stands still, as soon as it is there
    const lit = kit.ready.then(() => { bakeWater(ctx.renderer); shade.bake(ctx.renderer, parts.still, SKY, new THREE.Vector3(0, 35, 0), 125, 4096); scene.add(...parts.still, ...parts.still.flatMap((g) => g.children.filter((m) => !isGlass(m)).map(depthFirst))); });

    const player = new Player(camera, world, { walk: 4.0, sprint: 7.4, jump: 4.6, eye: 1.68, smoothSteps: true });
    player.onStep = () => (player.pos.y < -1 ? plateStep(ctx.audio) : footstep(ctx.audio, true));

    const where = (g: number, r: number, y: number) => { const [x, z] = at(g, r); return new THREE.Vector3(x, y, z); };
    const things: [Thing, THREE.Vector3, number][] = [
      ...GATE_AT.map((g, i) => [`gate${i}` as Thing, where(g, 53.2, 1.2), 2.6] as [Thing, THREE.Vector3, number]),
      ['switch', where(SWITCH_AT, 54, 1.6), 2.7], ['spare', new THREE.Vector3(...SPARE), 2.5], ['log', new THREE.Vector3(LOG[0], LOG[1] + 0.8, LOG[2] + 0.3), 2.3], ['lever', new THREE.Vector3(LEVER[0] + 0.3, LEVER[1] + 1.3, LEVER[2]), 2.4],
      ['morning', new THREE.Vector3(PORTAL.x + 1.5, -0.5, PORTAL.z - 1), 6.5],
    ];
    const view = new THREE.Vector3(), to = new THREE.Vector3(), eye = new THREE.Vector3();
    let end = -1, told = 0, told0 = 0, power = 0, seen = false, hinted = false, groan = 0, shake = 0;

    const aim = (): Thing | null => {
      camera.getWorldDirection(view); eye.copy(camera.position);
      let best: Thing | null = null, score = 0.72;
      for (const [id, p, reach] of things) {
        if (id === 'spare' && gates.wheel !== 'hung') continue;
        if (id === 'morning' && end < 0) continue;
        to.copy(p).sub(eye); const d = to.length();
        if (d > reach) continue;
        const dot = to.dot(view) / d;
        if (dot > score) { score = dot; best = id; }
      }
      return best;
    };
    const gateOf = (t: Thing | null) => (t?.startsWith('gate') ? +t[4] : -1);

    return {
      scene, camera, player,
      hint: KEYS,
      get goal() { return end >= 0 ? (player.pos.x > BRIDGE.x3 + 1 && player.pos.y < -2 ? '' : 'See what the water was hiding') : gates.armed ? 'Pull the lever in the station' : `Shut the four gates on the great pipe  ·  ${gates.closed} of 4`; },
      post: { grain: 0, film: 0.5, fringe: 0, vignette: 0.34, tv: 0, bloom: 0.4, edgeFringe: 0.7, contact: 1 },
      music: 'spillway',
      loading: lit,
      debug: { gates, world, parts, at, get end() { return end; }, place(x: number, y: number, z: number, lx: number, lz: number, pitch = 0) { player.pos.set(x, y, z); player.vel.set(0, 0, 0); player.yaw = Math.atan2(x - lx, z - lz); player.pitch = pitch; } },
      enter() {
        gates.reset(); end = -1; power = told = shake = groan = 0; seen = hinted = false; told0 = -1;
        world.flooded = world.raining = true;
        U.uCut.value = 200; U.uFlow.value = 1; U.uDay.value = 0;
        for (const j of [...parts.jets, parts.burst]) { (j.material as THREE.ShaderMaterial).uniforms.uOn.value = 1; j.visible = true; }
        for (const f of parts.falls) f.visible = true;
        parts.lever.rotation.z = 0.5;
        const s = where(START.angle, START.r, 0);
        player.spawn(new THREE.Vector3(s.x, -49.9, s.z), new THREE.Vector3(-11, 0, -30), 0.11);
        caption('');
      },
      prompt() {
        const t = aim(), g = gateOf(t);
        if (g >= 0) {
          if (gates.isClosed(g)) return '';
          const why = gates.trouble(g);
          if (why === 'wheel' && gates.wheel === 'carried') return '[E] PUT THE WHEEL ON';
          if (why !== 'none') return WHY[why];
          const n = Math.ceil(gates.turned[g] * 8);
          return `HOLD [E] TURN${n ? `  ${'■'.repeat(n)}${'□'.repeat(8 - n)}` : ''}`;
        }
        if (t === 'switch') return gates.power ? '' : '[E] SWITCH ON';
        if (t === 'spare') return '[E] TAKE THE WHEEL';
        if (t === 'log') return '[E] READ';
        if (t === 'lever') return gates.pulled ? '' : gates.armed ? '[E] TURN OFF THE WATERFALL' : `LOCKED. ${4 - gates.closed} OF 4 GATES STILL OPEN`;
        if (t === 'morning') return '[E] CLOSE YOUR EYES';
        const [x, z] = [player.pos.x, player.pos.z];
        if (gates.flooded && player.pos.y > -1 && Math.atan2(-z, -x) * (180 / Math.PI) > BURST_AT - 5) return 'TOO MUCH WATER. SHUT THE OTHER GATES FIRST';
        if (world.raining && x > 0.9 && player.pos.y < -1) return 'THE BRIDGE GOES ON BEHIND THE WATER';
        return '';
      },
      onKey(code) {
        if (code !== 'KeyE') return;
        const t = aim(), g = gateOf(t);
        if (g >= 0 && gates.setWheel(g)) door(ctx.audio, false);
        else if (t === 'switch' && gates.switchOn()) { door(ctx.audio, false); caption('Somewhere above you a motor remembers its work.', 5); }
        else if (t === 'spare' && gates.take()) { plateStep(ctx.audio); caption('It fits the third gate. The paint is worn where hands have been.', 5); }
        else if (t === 'log') { seen = true; caption('Day 14,602. Fall steady, all four gates open. Nobody has asked me to stop it. Nobody has said that I may not.', 9); }
        else if (t === 'lever' && gates.pull()) { end = 0; slide(ctx.audio, 2.5); caption(''); }
        else if (t === 'morning') ctx.fade(() => this.enter(), 2.5);
      },
      update(dt, t, active) {
        player.update(dt, active);
        const hands = active && input.keys.has('KeyE') ? gateOf(aim()) : -1, turning = hands >= 0 && !gates.isClosed(hands) && gates.trouble(hands) === 'none';
        if (gates.work(turning ? hands : -1, dt)) { caption(SAID[gates.closed - 1], 6); slide(ctx.audio, 1.8); shake = 1; world.flooded = gates.flooded; }
        groan -= dt;
        if (turning && groan <= 0) { groan = 0.62; plateStep(ctx.audio); }
        if (told0 < 0) { told0 = t; }
        if (!hinted && active && t - told0 > 2.5) { hinted = true; if (!seen) caption('The keeper has gone. The water has not.', 6); }

        // the gates come down as you turn, and the water in the gap dies
        gates.turned.forEach((v, i) => {
          const e = v * v * (3 - 2 * v);
          parts.blades[i].position.y += (14 + 12.6 * (1 - e) - parts.blades[i].position.y) * (1 - Math.exp(-5 * dt));
          parts.wheels[i].rotation.z = -v * 15;
          parts.wheels[i].visible = TROUBLES[i] !== 'wheel' || gates.wheel === 'set';
          const on = (parts.jets[i].material as THREE.ShaderMaterial).uniforms.uOn;
          on.value += ((v >= 1 ? 0 : 1 - 0.35 * e) - on.value) * (1 - Math.exp(-1.2 * dt));
          parts.jets[i].visible = on.value > 0.02;
          U.uGate.value[i] = v;
        });
        const b = (parts.burst.material as THREE.ShaderMaterial).uniforms.uOn;
        b.value += ((gates.flooded ? 1 : 0) - b.value) * (1 - Math.exp(-0.9 * dt)); parts.burst.visible = b.value > 0.02;
        power += ((gates.power ? 1 : 0) - power) * (1 - Math.exp(-9 * dt));
        U.uPower.value = gates.power ? 1 : 0; parts.handle.rotation.x = power * 2.0; parts.handle.rotation.order = 'YXZ';
        parts.lever.rotation.z += ((gates.pulled ? -0.75 : 0.5) - parts.lever.rotation.z) * (1 - Math.exp(-3 * dt));
        // the spare wheel hangs on its hook, or goes with you
        parts.spare.visible = gates.wheel !== 'set';
        if (gates.wheel === 'carried') { parts.spare.position.set(0.42, -0.44, -0.85).applyQuaternion(camera.quaternion).add(camera.position); parts.spare.quaternion.copy(camera.quaternion); parts.spare.scale.setScalar(0.72); }
        else { parts.spare.position.set(SPARE[0], SPARE[1], SPARE[2] - 0.2); parts.spare.rotation.set(0, Math.PI, 0); parts.spare.scale.setScalar(1); }

        // off: what is left falls away from above, and then the morning comes in
        if (end >= 0) {
          const was = end; end += dt;
          U.uCut.value = 110 - Math.max(0, end - 1.2) ** 2 * 2.6;
          if (was < 8 && end >= 8) world.raining = false;
          if (was < 12.5 && end >= 12.5) caption('So this is what quiet sounds like.', 6);
          if (was < 20 && end >= 20 && player.pos.x < 20) caption('The bridge goes on.', 5);
          if (end > 15) for (const f of parts.falls) f.visible = false;
          const near = player.pos.x > BRIDGE.x3 + 1 && player.pos.y < -2;
          if (near && !told) { told = 1; caption('It was morning the whole time.', 8); }
          U.uDay.value = THREE.MathUtils.smoothstep(end, 5, 17);
        }
        const flow = end < 0 ? gates.flow : Math.max(0, gates.turned.length * 0.06 * (1 - Math.max(0, end - 2) / 7));
        U.uFlow.value += (flow - U.uFlow.value) * (1 - Math.exp(-0.8 * dt));
        const dx = Math.abs(player.pos.x - STATION.x), dz = Math.abs(player.pos.z - STATION.z), oct = Math.max(dx, dz, (dx + dz) * 0.7071), y = player.pos.y;
        U.uIn.value = oct < (y > -1 ? STATION.b : STATION.a) - 0.1 && y < 4 && y > -4 && player.pos.x > BRIDGE.x1 ? 1 : 0;
        // everything trembles a little when a gate shuts
        shake *= Math.exp(-1.6 * dt);
        camera.position.y += Math.sin(t * 47) * 0.012 * shake; camera.position.x += Math.sin(t * 39) * 0.010 * shake;
        U.uTime.value = t; drops.points.visible = U.uFlow.value > 0.03; drops.update(camera, t);
        if (active && t - told0 > 0) { told0 = Math.min(told0, t); ctx.audio.trigger('spill', { flow: U.uFlow.value, near: THREE.MathUtils.clamp(1 - Math.abs(player.pos.x - 4) / 60, 0, 1), inside: U.uIn.value, day: U.uDay.value, closed: gates.closed }); }
      },
    };
  },
};
