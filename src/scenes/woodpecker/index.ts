import * as THREE from 'three';
import { input } from '../../core/input';
import { Player } from '../../core/player';
import { footstep, plateStep } from '../../audio/sfx';
import { caption } from '../../ui/caption';
import { Kit } from '../shared/kit';
import { drift } from '../shared/particles';
import { buildStation } from './build';
import { BAY, CABIN, DECK, DESK, FLOOD, SPOTS, START, sheltered } from './layout';
import { U, inHand, material, repeated, uNear, uReels } from './look';
import { CLEAR, Receiver, WARNING } from './receiver';
import { Wire } from './sounds';
import { StationWorld } from './world';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * The Woodpecker: a radar wall a kilometre long that still knocks ten times a
 * second, though nobody is left to listen. Four recordings hang in its wires.
 * You find them by ear, with your own body as the antenna, and then the wall may
 * say something else for once.
 */
const KEYS = 'WASD WALK  ·  TURN TO LISTEN  ·  SHIFT RUN  ·  HOLD E RECORD';
const SAID = ['Somebody at a harmonium, very low.', 'A voice, or something that wanted to be one.', 'Small bells, counting.', 'A tune for going to sleep, without its words.'], LEFT = ['', 'Three more are out there.', 'Two more.', 'One more.', 'That was the last of them. The cabin has a transmitter.'];
/** The ending, in seconds: the tune, the dark, the first lamp far away, the rest. */
const SEND = 20, DARK = 11, STILL = 5, ANSWER = SEND + DARK + STILL;

export const woodpecker: SceneDef = {
  id: 'woodpecker',
  name: 'The Woodpecker',
  blurb: 'Turn yourself into an antenna and hunt for lost voices, but run for cover when the wall starts knocking.',
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.04, 6000);
    const kit = new Kit('woodpecker', material), steel = new Kit('woodpecker', repeated), hand = new Kit('woodpecker', inHand), parts = buildStation(steel, kit, hand, ctx.renderer), world = new StationWorld(), wire = new Wire(ctx.audio), radio = new Receiver(SPOTS);
    const dust = drift({ count: 1100, size: 46, velocity: [0.5, -0.28, 0.35], color: 0xaebcc4, px: 6.5, opacity: 0.42 }), near = drift({ count: 90, size: 11, velocity: [0.35, -0.2, 0.2], color: 0xb8c6cc, px: 4.5, opacity: 0.22 });
    scene.add(...parts.objects, parts.set, dust.points, near.points);

    const player = new Player(camera, world, { walk: 4.2, sprint: 8.2, jump: 4.4, eye: 1.68, smoothSteps: true });
    const onSteel = () => player.pos.y > 11.1 && !(player.pos.y > DECK - 0.1 && player.pos.x < CABIN.wall && player.pos.z > CABIN.z0);
    let audible = false, end = -1, sweep = 0, shown = 0.06, shake = 0, lag = 0, bobbing = 0, told = 0, safe = new THREE.Vector3(), falling = false, warned = 0, far = 0, awake = 0, first = 0, lastYaw = 0, wasOn = -1;
    player.onStep = () => { bobbing = 1; if (!audible) return; if (onSteel()) plateStep(ctx.audio); else footstep(ctx.audio, true); };
    const sent = () => end >= 0, atDesk = () => player.pos.y > DECK - 0.5 && player.pos.x < DESK[3] + 2.9 && Math.abs(player.pos.z + 10) < 2.4 && Math.sin(player.yaw) > 0.3;
    const shelter = () => sheltered(player.pos.x, player.pos.y, player.pos.z);
    /** Lamps near the near end first. */
    const stage = () => (end < 0 ? 0 : end < SEND ? 1 : end < ANSWER ? 2 : 3);

    return {
      scene, camera, player,
      hint: KEYS,
      get goal() { return sent() ? (end > ANSWER + 9 ? '' : end > SEND ? 'Wait' : '') : radio.ready ? 'Play them at the desk in the hanging cabin' : `Four recordings still hang in the wire. Find them by ear  ·  ${radio.count} of 4`; },
      post: { grain: 0, film: 0.35, fringe: 0, vignette: 0.34, tv: 0, bloom: 0.6, edgeFringe: 0.6 },
      music: 'woodpecker',
      loading: Promise.all([kit.ready, steel.ready, hand.ready]),
      debug: {
        radio, world, parts, SPOTS, get end() { return end; }, set end(v: number) { end = v; },
        place(x: number, y: number, z: number, dx: number, dz: number, pitch = 0) { player.pos.set(x, y, z); player.vel.set(0, 0, 0); player.yaw = Math.atan2(-dx, -dz); player.pitch = pitch; safe.copy(player.pos); },
      },
      enter() {
        radio.reset(); end = -1; sweep = shake = told = warned = far = awake = first = 0; shown = 0.06; falling = false; wasOn = -1;
        U.uFlood.value.fill(1); U.uAwake.value = U.uDark.value = U.uKnock.value = uNear.value = 0; uReels.value.set(0, 0, 0);
        player.spawn(new THREE.Vector3(START.x, -49, START.z), new THREE.Vector3(START.x + Math.sin(START.turn) * 50, 0, START.z - Math.cos(START.turn) * 50), START.pitch);
        safe.copy(player.pos); lastYaw = player.yaw; caption('');
      },
      prompt() {
        if (sent() || falling) return '';
        if (radio.phase === 'knocking') return shelter() ? '' : radio.count < 1 ? 'NOTHING ELSE CAN BE HEARD NOW' : '';
        if (radio.phase === 'warning' && !shelter() && radio.tape > 0) return 'THE WALL IS ABOUT TO KNOCK. IT WILL WIPE THE TAPE';
        if (atDesk()) return radio.ready ? '[E] PLAY ALL FOUR' : `THE DESK HAS ROOM FOR FOUR  ·  ${radio.count} OF 4`;
        const bar = () => { const n = Math.floor(radio.tape * 10); return `${'■'.repeat(n)}${'□'.repeat(10 - n)}`; };
        if (radio.clear >= CLEAR) return radio.tape > 0 ? `HOLD [E] RECORD  ${bar()}` : 'HOLD [E] RECORD';
        if (radio.above && radio.clear > 0.1) return radio.above > 0 ? 'IT COMES FROM SOMEWHERE ABOVE YOU' : 'IT COMES FROM SOMEWHERE BELOW YOU';
        if (radio.best >= 0) { const s = SPOTS[radio.best]; if (Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < 5) return 'VERY CLOSE. TURN UNTIL IT IS CLEAR'; }
        return '';
      },
      onKey(code) {
        if (code !== 'KeyE' || sent()) return;
        if (atDesk() && radio.ready && radio.phase !== 'knocking') { end = 0; radio.silenced = true; radio.clock = 0; wire.click(true); caption('Four reels, one after the other. They were always the same tune.', 7); }
      },
      update(dt, t, active) {
        audible = active;
        player.update(dt, active);
        const p = player.pos;
        // nobody is meant to fall, but if it happens you wake where you last stood
        if (player.onGround) { if (safe.y - p.y > 5 && !falling) { falling = true; ctx.fade(() => { p.copy(safe); player.vel.set(0, 0, 0); falling = false; }, 0.5); } else if (!falling) safe.copy(p); }

        const events = active && !sent() ? radio.tick(dt, p.x, p.y, p.z, player.yaw, input.keys.has('KeyE') && !atDesk(), shelter()) : [];
        for (const e of events) {
          if (e === 'warning') { wire.warn(WARNING); if (!warned++) caption('The lamps are going down. Something is about to speak. Concrete keeps it out.', 6); }
          else if (e === 'wiped') caption('The knocking has wiped the tape.', 4);
          else if (e === 'over' && warned === 1) { warned++; caption('Ten times a second, for nobody. It will be back.', 5); }
          else if (e === 'recorded') { caption(`${SAID[radio.last]} ${LEFT[radio.count]}`, 7); wire.click(true); wire.relay(); }
        }
        if (radio.on >= 0 && wasOn < 0) wire.click(false);
        wasOn = radio.on;
        if (active && !first && t > 0) { first = t; caption('Turn slowly. You are the antenna.', 6); }

        // lamps: down with the warning, a flutter while it knocks
        const phase = radio.phase, low = phase === 'quiet' ? 1 : phase === 'warning' ? 1 - 0.72 * Math.min(1, (radio.clock - 38) / 4) : 0.16 + 0.10 * Math.sin(t * 62.8);
        const knock = phase === 'knocking' ? 1 : 0; U.uKnock.value += (knock - U.uKnock.value) * (1 - Math.exp(-6 * dt));
        awake += ((radio.count * BAY.n) / 4 - awake) * (1 - Math.exp(-0.7 * dt));
        U.uAwake.value = awake * (phase === 'quiet' ? 1 : low);

        // the ending
        if (sent()) {
          const was = end; end += active ? dt : 0;
          const gone = Math.max(0, ((end - SEND) / DARK) * (BAY.n + 2)); U.uDark.value = gone;
          if (end < SEND + DARK && Math.floor(gone / 4) !== Math.floor(Math.max(0, ((was - SEND) / DARK) * (BAY.n + 2)) / 4)) wire.relay(1 - gone / (BAY.n + 8));
          if (end > ANSWER) uNear.value = end - ANSWER;
          if (was < ANSWER - 4 && end >= ANSWER - 4) caption('Nothing knocks.', 3);
          if (was < ANSWER + 3 && end >= ANSWER + 3) caption('Far out, past the edge of everything, somebody switches on a lamp.', 7);
          if (was < ANSWER + 16 && end >= ANSWER + 16) caption('They had been listening the whole time.', 9);
        }
        // at the last, a little of the light comes back
        const back = Math.max(0, Math.min(1, (end - ANSWER - 18) / 14)) * 0.55;
        U.uFlood.value.forEach((v, i) => { const bay = (i * FLOOD.step + 15) / BAY.len, on = sent() ? Math.max(bay < U.uDark.value ? 0 : end < SEND ? 0.75 + 0.25 * Math.sin(t * 1.4 - i * 0.7) : 1, back) : low * (0.97 + 0.03 * Math.sin(t * 9 + i * 7)); U.uFlood.value[i] = v + (on - v) * (1 - Math.exp(-(phase === 'knocking' ? 40 : 7) * dt)); });
        U.uCabin.value = sent() && end > SEND ? Math.max(0.10, 1 - (end - SEND) * 1.5, back * 1.5) : 0.35 + 0.65 * low;
        uReels.value.x = Math.min(1, radio.count / 4) * (sent() && end < SEND ? 1 : radio.ready ? 0.5 + 0.5 * Math.sin(t * 3) : 0.1);
        parts.reels.forEach((r, i) => { r.visible = i < radio.count; if (sent() && end < SEND + 1) r.rotation.x -= dt * 2.4; });

        // thin sticks near, pictures of them far away
        for (const b of parts.bays) { const d = Math.max(0, Math.abs(b.z - camera.position.z) - 15.5); for (const o of b.near) o.visible = d < 215; for (const o of b.far) o.visible = d < 950; }

        // the receiver: needle, lamp, and how it follows your hand
        const drowned = phase === 'knocking' && !sent(), clear = sent() ? (end < SEND ? 1 : 0) : radio.clear;
        const want = drowned ? 0.72 + 0.28 * Math.sign(Math.sin(t * 62.8)) : clear ** 0.62 * 0.93 + (0.02 + 0.05 * (1 - clear)) * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1) + 0.03;
        shown += (want - shown) * (1 - Math.exp(-(drowned ? 30 : 9) * dt)); parts.needle.rotation.z = 0.92 - 1.84 * Math.max(0, Math.min(1, shown));
        const good = clear >= CLEAR && !drowned, tape = radio.tape > 0 && good && input.keys.has('KeyE');
        if (phase !== 'quiet') U.uTell.value.set(0.9 * (phase === 'warning' ? 0.5 + 0.5 * Math.sign(Math.sin(t * 9)) : 1), 0.08, 0.04); else if (tape) U.uTell.value.set(0.95, 0.55, 0.12); else if (good) U.uTell.value.set(0.25, 0.95, 0.45); else U.uTell.value.set(0.05 + 0.12 * clear, 0.07 + 0.35 * clear, 0.06 + 0.15 * clear);
        const turned = Math.atan2(Math.sin(player.yaw - lastYaw), Math.cos(player.yaw - lastYaw)); lastYaw = player.yaw; lag += (Math.max(-0.2, Math.min(0.2, turned / Math.max(dt, 1e-3) * 0.05)) - lag) * (1 - Math.exp(-8 * dt)); bobbing *= Math.exp(-3 * dt);
        sweep += ((clear > 0.25 && !sent() ? 1 : 0) - sweep) * (1 - Math.exp(-3 * dt));
        const narrow = Math.min(1, camera.aspect / 1.6), jolt = drowned ? (shelter() ? 0.25 : 1) : 0; shake += (jolt - shake) * (1 - Math.exp(-8 * dt));
        camera.position.x += Math.sin(t * 62.8) * 0.006 * shake; camera.position.y += Math.sin(t * 55 + 1) * 0.008 * shake; camera.rotation.z = Math.sin(t * 62.8 + 2) * 0.0022 * shake;
        // looking up, the lens shifts before the head tilts: the wall stays upright, as in a painting
        const rise = 0.42 * Math.tanh(player.pitch / 0.42); camera.rotation.x -= rise; camera.updateProjectionMatrix(); camera.projectionMatrix.elements[9] = Math.tan(rise) / Math.tan((camera.fov * Math.PI) / 360); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        camera.updateMatrixWorld();
        parts.set.position.set(0.385 * narrow - 0.02 * sweep, -0.285 + 0.7 * Math.tan(rise) + 0.02 * sweep - 0.012 * Math.abs(Math.sin(t * 2)) * bobbing, -0.7).applyMatrix4(camera.matrixWorld); parts.set.quaternion.copy(camera.quaternion).multiply(tilt.setFromEuler(lean.set(-0.16, -0.26 + lag, -0.05 + lag * 0.6)));
        parts.set.visible = !sent();

        U.uTime.value = t; dust.update(camera, t); near.update(camera, t);
        if (active) {
          const clearNow = good || clear > 0.05; wire.set({ best: radio.best, clear: clearNow ? clear : clear * 0.5, side: radio.side, loud: 1, drowned, all: sent() ? (end < SEND ? 1 : 0.0001) : 0, indoors: shelter() });
          if (drowned) wire.knocks(radio.clock - 43);
          if (t - told > 0.25) { told = t; far = Math.abs(p.x - FLOOD.x); ctx.audio.trigger('wire', { got: radio.count, phase: phase === 'quiet' ? 0 : phase === 'warning' ? 1 : 2, near: Math.max(0, 1 - far / 50), end: stage() }); }
        }
      },
    };
  },
};
const tilt = new THREE.Quaternion(), lean = new THREE.Euler();
