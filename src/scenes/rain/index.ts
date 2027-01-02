import * as THREE from 'three';
import { Player } from '../../core/player';
import { footstep, grassStep, plateStep, slide, splash } from '../../audio/sfx';
import { caption } from '../../ui/caption';
import { Kit } from '../shared/kit';
import { drift } from '../shared/particles';
import { Bowls } from './bowls';
import { buildValley } from './build';
import { Gate } from './gate';
import { BOWLS, RING, START, stream, wide } from './layout';
import { ground, sheltered } from './land';
import { U, material } from './look';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * The Rain Gate: a valley where it has always rained, and a stone ring through
 * which you can see that it has not. Three bowls fill on one side of it and can
 * only be heard on the other.
 */
const DO = { turn: '[E] TURN THE BOWL OVER', take: '[E] LIFT THE BOWL', put: '[E] SET IT DOWN', strike: '[E] STRIKE THE BOWL', none: '' } as const;
const WHY = { filling: '', dry: '', loud: 'FULL. IN THIS RAIN NOBODY WOULD HEAR IT', fixed: 'IT WILL NOT MOVE. NOTHING DOES, HERE', empty: 'NOT FULL. NO RAIN FALLS HERE', rung: '', none: '' } as const;
const SAID = ['One note. The ring keeps it.', 'Two. They lean on each other.', 'Three. Now even the stone is listening.'];
/** How high water stands in a bowl, and how wide it is there. */
const surface = (v: number) => { const y = 0.13 + 0.30 * Math.sqrt(v); return [y, 0.19 + (0.525 - 0.19) * Math.sqrt(Math.max(0, (y - 0.125) / 0.31))] as const; };

export const rain: SceneDef = {
  id: 'rain',
  name: 'The Rain Gate',
  blurb: "Walk through a stone ring to switch off the rain, and play three singing bowls once it's quiet enough to hear them.",
  effects: { pixels: 0, tv: 0, sfx: 0.9 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.06, 420);
    const kit = new Kit('rain', material), parts = buildValley(kit), { world } = parts, rules = new Bowls(BOWLS);
    const dust = drift({ count: 900, size: 26, velocity: [0, 0, 0], color: 0xe8ece4, px: 1.8, opacity: 0.5 });
    /** One kind of weather: 1 rain, 0 quiet. */
    const weather = (rain: boolean) => { U.uRain.value = rain ? 1 : 0; for (const o of parts.wet) o.visible = rain; dust.points.visible = !rain || U.uEnd.value > 0.3; };
    const gate = new Gate(scene, (on) => {
      weather(on !== rules.raining);
      // grass grows round the eye: none of it is beyond the ring until you are close
      const far = Math.abs(camera.position.z - RING.z); parts.grass[0].visible = !on || far < 9; parts.grass[1].visible = !on || far < 24;
    });
    scene.add(...parts.objects, dust.points, gate.disc);

    const player = new Player(camera, world, { walk: 3.4, sprint: 6.2, jump: 4.4, eye: 1.68, smoothSteps: true });
    player.onStep = () => { grassStep(ctx.audio); if (rules.raining && !rules.done) splash(ctx.audio, 0.10 + Math.random() * 0.08); };
    const view = new THREE.Vector3(), ahead = new THREE.Vector3();
    let end = -1, was = 0, clock = 0, told = 0, crossed = 0;
    const rang = [-1, -1, -1], tip = [0, 0, 0];

    const aim = (): number => {
      if (rules.held >= 0) return rules.held;
      camera.getWorldDirection(view); let best = -1, score = 0.66;
      rules.all.forEach((b, i) => { ahead.set(b.x, ground(b.x, b.z) + 0.35, b.z).sub(camera.position); const d = ahead.length(), dot = ahead.dot(view) / d; if (d < 2.9 && dot > score) { score = dot; best = i; } });
      return best;
    };
    /** Where a carried bowl would stand: a step ahead, never in the water. */
    const spot = (far = 1.25): [number, number] => {
      const p = new THREE.Vector2(player.pos.x - Math.sin(player.yaw) * far, player.pos.z - Math.cos(player.yaw) * far);
      world.resolve(p, 0.6, player.pos.y);
      const s = stream(p.y), w = wide(p.y) + 1.1;
      if (Math.abs(p.x - s) < w) p.x = s + (player.pos.x < s ? -w : w);
      return [p.x, p.y];
    };

    return {
      scene, camera, player,
      hint: 'WASD WALK  ·  MOUSE LOOK  ·  SHIFT RUN  ·  E USE',
      get goal() { return rules.done ? '' : rules.rung === 3 ? 'Go through the ring once more' : `Let three stone bowls be heard  ·  ${rules.rung} of 3`; },
      post: { grain: 0, film: 0.55, fringe: 0, vignette: 0.62, tv: 0, bloom: 0.35, edgeFringe: 0.6 },
      music: 'rain',
      loading: kit.ready,
      debug: { rules, world, gate, parts, U, ground, get end() { return end; }, place(x: number, z: number, lx: number, lz: number, pitch = 0) { player.pos.set(x, ground(x, z), z); player.vel.set(0, 0, 0); player.yaw = Math.atan2(x - lx, z - lz); player.pitch = pitch; was = 0; } },
      enter() {
        rules.reset(); end = -1; told = clock = crossed = was = 0; rang.fill(-1); tip.fill(0); tip[0] = tip[1] = 1;
        U.uVoice.value.fill(0); U.uEnd.value = 0; U.uSpeed.value = 1; gate.open = true; world.flood = true;
        for (const b of U.uBowl.value) b.w = 0;
        weather(true);
        player.spawn(new THREE.Vector3(START.x, 0, START.z), new THREE.Vector3(-0.2, 0, RING.z), -0.085);
        caption('');
      },
      prompt() {
        const i = aim();
        if (i >= 0) {
          const use = rules.use(i), why = rules.why(i), b = rules.all[i];
          if (use === 'put') { const [x, z] = spot(); return sheltered(x, z) ? '[E] SET IT DOWN  ·  NO RAIN REACHES THIS PLACE' : DO.put; }
          if (use === 'take') return `${DO.take}  ·  NO RAIN REACHES THIS PLACE`;
          if (use !== 'none') return DO[use];
          if (why === 'filling') { const n = Math.floor(b.fill * 8); return `THE RAIN FILLS IT  ${'■'.repeat(n)}${'□'.repeat(8 - n)}`; }
          return WHY[why];
        }
        return world.pushed > 0 ? 'THE STREAM IS TOO STRONG TO CROSS' : '';
      },
      onKey(code) {
        if (code !== 'KeyE') return;
        const i = aim();
        if (i < 0) return;
        if (rules.turn(i)) { slide(ctx.audio, 0.7); splash(ctx.audio, 0.2); }
        else if (rules.take(i)) footstep(ctx.audio, true);
        else if (rules.held === i) { const [x, z] = spot(); rules.put(x, z, sheltered(x, z)); plateStep(ctx.audio); }
        else if (rules.strike(i)) { rang[i] = 0; ctx.audio.trigger('bowl', { which: i }); caption(SAID[rules.rung - 1], 7); }
      },
      update(dt, t, active) {
        player.update(dt, active);
        if (active) clock += dt;
        world.pushed = Math.max(0, world.pushed - dt);
        if (told === 0 && clock > 2.5) { told = 1; caption('It has rained here for as long as there has been a here.', 7); }

        // through the gate?
        const p = camera.position, side = p.z < RING.z ? -1 : 1;
        if (was && side !== was && Math.hypot(p.x - RING.x, p.y - RING.y) < RING.r && active && !rules.done) {
          const [x, z] = [player.pos.x, RING.z + was * 3.4], had = rules.held >= 0;
          const last = rules.cross(x, z);
          crossed++;
          ctx.audio.trigger('through', { rain: rules.raining ? 1 : 0 });
          if (last) { end = 0; gate.open = false; ctx.audio.trigger('last'); caption(''); }
          else if (had) caption('The bowl stayed behind, in the rain.', 6);
          else if (crossed === 1) caption('Nothing falls here. Nothing moves.', 7);
          else if (crossed === 2 && !rules.rung) caption('Through the ring the weather turns. Beside it, it does not.', 8);
          world.flood = rules.raining && !rules.done;
        }
        was = side;

        const full = active ? rules.tick(dt) : -1;
        if (full >= 0) { caption(full === 0 && !rules.rung ? 'The bowl runs over. Somewhere it would make a sound.' : 'The bowl runs over.', 6); }

        // the last crossing: the rain stops in the air, thinks, and goes back up
        let speed = 1;
        if (end >= 0) {
          const before = end; end += dt;
          speed = end < 1.6 ? 1 - THREE.MathUtils.smoothstep(end, 0, 1.6) : end < 9 ? 0 : -0.42 * THREE.MathUtils.smoothstep(end, 9, 17);
          U.uEnd.value = THREE.MathUtils.smoothstep(end, 12, 34);
          const at = (s: number, text: string, l: number) => { if (before < s && end >= s) caption(text, l); };
          at(3.2, 'Listen.', 4); at(11, 'It is going home.', 6); at(30, 'A quiet world. It only wanted to be heard.', 10);
        }
        U.uSpeed.value = speed; U.uFall.value += dt * 11.5 * speed;
        weather(rules.raining);
        if (end > 26) parts.wet[1].visible = end < 46;

        // bowls: lying, standing, in your hands
        rules.all.forEach((b, i) => {
          const o = parts.bowls[i], w = parts.fills[i], y = ground(b.x, b.z);
          tip[i] += ((b.up ? 0 : 1) - tip[i]) * (1 - Math.exp(-5 * dt));
          if (b.held) { o.position.set(0.05, -0.62, -0.95).applyQuaternion(camera.quaternion).add(p); o.rotation.set(0, player.yaw, 0); o.scale.setScalar(0.72); }
          else { o.position.set(b.x, y + 0.02 + tip[i] * 0.42 + Math.sin(tip[i] * Math.PI) * 0.3, b.z); o.rotation.set(tip[i] * 2.86, i * 1.3, tip[i] * 0.15); o.scale.setScalar(1.15); }
          const [h, r] = surface(b.fill); w.visible = b.fill > 0.02 && !b.held; w.position.set(b.x, y + 0.02 + h * 1.15, b.z); w.scale.setScalar(r * 1.15);
          if (rang[i] >= 0) rang[i] += dt;
          (w.material as THREE.ShaderMaterial).uniforms.uRung.value = rang[i] < 0 ? 99 : rang[i];
          const v = U.uBowl.value[i]; v.set(b.x, y, b.z, v.w + ((b.rung ? 1 : 0) - v.w) * (1 - Math.exp(-1.5 * dt)));
          U.uVoice.value[i] += ((b.rung ? 1 : 0) - U.uVoice.value[i]) * (1 - Math.exp(-0.45 * dt));
        });
        U.uTime.value = t;
        dust.update(camera, t * (rules.done ? 1 : 0.06));
        if (active) ctx.audio.trigger('rain', { rain: rules.raining ? 1 : 0, speed, end: U.uEnd.value, rung: rules.rung, stream: THREE.MathUtils.clamp(1 - (Math.abs(p.x - stream(p.z)) - 1.5) / 9, 0, 1), cover: sheltered(p.x, p.z) ? 1 : 0, ring: THREE.MathUtils.clamp(1 - Math.abs(p.z - RING.z) / 22, 0, 1) });
      },
    };
  },
};
