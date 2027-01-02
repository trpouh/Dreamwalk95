import * as THREE from 'three';
import { Player } from '../../core/player';
import { buildCloudSky, skyDome, CK } from './sky';
import { buildKeyField, topOf, type Key } from './keycaps';
import { buildHand } from './hand';
import type { SceneDef, GameScene, SceneContext } from '../types';

/**
 * Cloud Keys: giant glossy keycaps floating at many heights in an endless
 * airbrushed ultramarine sky. Landing on a key (or pressing E) sinks it,
 * turns it glowing green with a yellow hotspot and plays a note quantized to
 * the soundtrack's current chord. A giant glass hand comes down now and then
 * to press keys too.
 *
 * Look: rendered at full resolution (no pixelation) with soft bloom, then
 * the shared CRT/VHS pass (core/retro.ts) — an airbrush illustration seen
 * on an old TV rather than a PS1 game.
 */

const FOG = 0.0042;
const STEP = 0.75;

/** Environment map rendered from the sky itself, so glossy surfaces reflect it. */
function skyEnvironment(renderer: THREE.WebGLRenderer, cloudTextures: THREE.Texture[]): THREE.Texture {
  const env = new THREE.Scene();
  env.add(skyDome(500));
  // a ring of bright clouds around the horizon for the reflections to pick up
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTextures[i % cloudTextures.length], transparent: true, depthWrite: false }));
    s.position.set(Math.cos(a) * 300, -20 + (i % 3) * 30, Math.sin(a) * 300);
    s.scale.set(260, 190, 1);
    env.add(s);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0, 1, 1000);
  pmrem.dispose();
  return rt.texture;
}

export const cloudKeys: SceneDef = {
  id: 'cloudkeys',
  name: 'Cloud Keys',
  blurb: "Jump from key to key to compose your own melody, just make sure the almighty hand doesn't get in your way.",
  effects: { pixels: 0, tv: 2, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    scene.background = CK.fog;
    scene.fog = new THREE.FogExp2(CK.fog.getHex(), FOG);
    const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 2000);

    // strong key light from above-front, cool blue ambient, and a soft back light for rim highlights
    scene.add(new THREE.HemisphereLight(0x8aa2ff, 0x10154a, 0.9));
    scene.add(new THREE.AmbientLight(0x3050d0, 0.35));
    const sun = new THREE.DirectionalLight(0xfff8f0, 2.6);
    sun.position.set(25, 70, 60);
    scene.add(sun, sun.target);
    const back = new THREE.DirectionalLight(0xc8d4ff, 1.2);
    back.position.set(-30, 40, -80);
    scene.add(back, back.target);
    // two reusable green point lights: the player's last press and the hand's
    const pressLight = new THREE.PointLight(0x40ff6a, 0, 13, 1.2);
    const handLight = new THREE.PointLight(0x40ff6a, 0, 13, 1.2);
    scene.add(pressLight, handLight);

    const field = buildKeyField();
    const FALL_Y = field.minY - 22;
    const sky = buildCloudSky(field);
    scene.environment = skyEnvironment(ctx.renderer, sky.textures);
    scene.add(sky.group, field.group);

    const player = new Player(camera, {
      groundHeight: (x, z, feetY) => field.groundAt(x, z, feetY, STEP).y,
      resolve: (p, r, feetY) => field.resolve(p, r, feetY, STEP),
    }, { jump: 7.2, eye: 2.3 });

    const panOf = (k: Key) => {
      const dx = k.x - player.pos.x, dz = k.z - player.pos.z;
      const right = Math.cos(player.yaw) * dx - Math.sin(player.yaw) * dz;
      return THREE.MathUtils.clamp(right / (Math.hypot(dx, dz) + 1e-3), -1, 1) * 0.8;
    };
    const sound = (k: Key, far: boolean) => {
      ctx.audio.trigger('key', {
        index: k.index, pan: panOf(k), far: far ? 1 : 0,
        dist: Math.hypot(k.x - player.pos.x, topOf(k) - player.pos.y, k.z - player.pos.z),
      });
    };
    // each light follows "its" key and tracks that key's glow, so it lingers and fades with it
    let playerLit: Key | null = null;
    let handLit: Key | null = null;
    const pressByPlayer = (k: Key) => {
      field.press(k);
      sound(k, false);
      playerLit = k;
    };

    const hand = buildHand(field.keys.filter((k) => k !== field.start), (k, down) => {
      if (!down) return;
      field.press(k);
      sound(k, !k.reachable);
      handLit = k;
    }, FOG);
    scene.add(hand.group);

    let standing: Key | null = null;
    let falling = false;

    const respawn = () => {
      const s = field.start;
      // on top of the start key, looking slightly down over the nearby keys along the route
      const start = new THREE.Vector3(s.x, 3, s.z);
      const h = field.heading;
      player.spawn(start, new THREE.Vector3(s.x + Math.cos(h) * 100, 0, s.z + Math.sin(h) * 100), -0.13);
      standing = null;
    };

    return {
      scene, camera, player,
      hint: 'WASD WALK  ·  SPACE JUMP  ·  LAND ON A KEY OR PRESS E TO PLAY IT',
      // smooth, full-res image under the shared CRT/VHS pass (strength set in Settings)
      post: { grain: 0, fringe: 0, vignette: 0.35, tv: 0, bloom: 0.45 },
      music: 'cloudKeys',
      debug: { hand, field },
      enter() { respawn(); falling = false; },
      update(dt, time, active) {
        player.update(dt, active);

        // landing on a key's cap presses it (and holds it down while we stand there)
        const under = player.onGround ? field.groundAt(player.pos.x, player.pos.z, player.pos.y + 0.05, 0.1).key : null;
        if (under !== standing) {
          if (standing) standing.held = false;
          if (under) { under.held = true; pressByPlayer(under); }
          standing = under;
        }

        if (!falling && player.pos.y < FALL_Y) {
          falling = true;
          ctx.fade(() => { respawn(); falling = false; }, 0.6);
        }

        field.update(dt);
        for (const [light, k] of [[pressLight, playerLit], [handLight, handLit]] as const) {
          // the press flash and its fade light the neighbours; merely standing on a key doesn't
          const g = k ? (k.held ? Math.max(0, (k.glow - 0.55) / 0.45) : k.glow) : 0;
          light.intensity = k ? g * g * 14 * k.s : 0;
          if (k) light.position.set(k.x, topOf(k) + 1.2 * k.s, k.z);
          light.distance = 14 * (k?.s ?? 1);
        }
        hand.update(dt, time, camera);
        sky.update(camera, dt, time);
      },
      onKey(code) {
        // debug: make the hand press the nearest visible key right now
        if (code === 'KeyH') { hand.pressNow(camera); return; }
        if (code !== 'KeyE') return;
        if (standing) { pressByPlayer(standing); return; }
        // otherwise the key we're standing next to
        const k = field.nearestCap(player.pos);
        if (k) pressByPlayer(k);
      },
    };
  },
};
