import * as THREE from 'three';
import { input } from '../../core/input';
import { rng } from '../../core/noise';
import { Player } from '../../core/player';
import { settings } from '../../core/settings';
import { footstep } from '../../audio/sfx';
import { OpenBook, closedBook } from './book';
import { buildFurniture } from './furniture';
import { buildFloor, buildMountains, buildRocks } from './ground';
import { BENCH_EYE, CHAIR_EYE, GAP, ReadingWorld, SPOTS, inLibrary } from './layout';
import { paint, shared } from './paint';
import { POEMS, Weather } from './poems';
import { buildShelves, placeInShelf } from './shelves';
import { buildSky } from './sky';
import { bookClose, bookOpen, pageTurn, ripple, shelfSlide, sit } from './sounds';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * The Reading Room: towers of books on an endless tiled plain, and the
 * afternoon after your life's work is done. Close the book, find its place on
 * the shelf, and the library lights up. After that there is only reading:
 * every line of a poem changes the sky, and the sky stays that way.
 */

const VIEW = new THREE.Vector3(0, 0, -10);
const PITCH = 0.2236;
const MINE = 0x6e2a1e;
const ease = (t: number) => t * t * (3 - 2 * t);

function buildRain(amount: { value: number }): THREE.LineSegments {
  const n = 2600, r = rng(9), p: number[] = [], e: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = [r(), r(), r()], v = r();
    p.push(...a, ...a);
    e.push(0, v, 1, v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('end', new THREE.Float32BufferAttribute(e, 2));
  const m = new THREE.LineSegments(g, paint(/* glsl */ `
    attribute vec2 end; uniform float uTime, uRain; varying float vA;
    void main() {
      vec3 size = vec3(44.0, 16.0, 44.0), q = position * size;
      q.y -= uTime * (11.0 + end.y * 4.0); q.x += uTime * 0.7;
      vec3 w = mod(q - cameraPosition + size * 0.5, size) + cameraPosition - size * 0.5;
      // it never rains among the shelves
      float dry = step(abs(w.x), 13.4) * step(-8.4, w.z) * step(w.z, 16.4);
      vA = (1.0 - dry) * step(end.y, uRain) * smoothstep(22.0, 9.0, distance(w.xz, cameraPosition.xz)) * step(0.0, w.y);
      w += end.x * vec3(-0.02, 0.34, 0.0);
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`, /* glsl */ `varying float vA; void main() { gl_FragColor = vec4(mix(uShade, uLit, 0.55), vA * 0.34); }`, { uRain: amount }, { transparent: true, depthWrite: false }));
  m.frustumCulled = false;
  m.renderOrder = 10;
  return m;
}

export const readingRoom: SceneDef = {
  id: 'reading',
  name: 'The Reading Room',
  blurb: "Put your life's work on the shelf, sink into a chair with some poems and watch the sky read along.",
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 2400);
    const world = new ReadingWorld();
    const player = new Player(camera, world, { walk: 3.1, sprint: 6.4, jump: 4.4, smoothSteps: true });
    const weather = new Weather(shared);
    const sky = buildSky(), furniture = buildFurniture();
    const far = new THREE.Group(), rain = { value: 0 };
    far.add(sky.group);
    scene.add(far, buildFloor(), buildRocks(), buildShelves(), furniture.group, buildRain(rain));
    const open = new OpenBook();
    scene.add(open.group);

    /* ---------------- books ---------------- */
    const books = POEMS.map((p, i) => {
      const b = closedBook(p.cover, p.title);
      placeInShelf(b, SPOTS[i], 0.045);
      scene.add(b);
      return b;
    });
    const mine = closedBook(MINE, 'My Life’s Work');
    scene.add(mine);
    // the manuscript as you left it: open on the desk, one page still up
    const leaves = new THREE.Group(), halves: THREE.Mesh[] = [];
    const sheet = paint(/* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */ `
      varying vec2 vUv;
      void main() {
        vec3 c = vec3(0.93, 0.88, 0.77) * (0.94 + 0.08 * vn(vUv * 300.0));
        float row = vUv.y * 24.0, l = floor(row);
        float on = step(3.0, l) * step(l, 21.0) * step(0.1, vUv.x) * step(vUv.x, 0.9 - 0.3 * step(0.7, h11(l + 3.0)));
        float word = step(0.24, vn(vec2(vUv.x * 34.0, l * 5.0)));
        float pen = smoothstep(0.34, 0.1, abs(fract(row) - 0.5 + 0.22 * sin(vUv.x * 160.0 + l) * vn(vec2(vUv.x * 90.0, l))));
        c = mix(c, vec3(0.12, 0.13, 0.24), on * word * pen * 0.85);
        c *= 0.8 + 0.2 * smoothstep(0.0, 0.12, min(vUv.x, 1.0 - vUv.x));
        gl_FragColor = vec4(c * min(uAmb * 0.75 + uSunC * 0.2 + 0.22 + vec3(0.3, 0.2, 0.1) * uNight, vec3(1.0)), 1.0);
      }`, {}, { side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.24).rotateX(-Math.PI / 2).translate(s * 0.086, 0, 0), sheet);
      m.position.y = s > 0 ? 0.024 : 0.022;
      halves.push(m);
      leaves.add(m);
    }
    const under = closedBook(MINE, ' ');
    under.rotation.set(0, 0, 0);
    leaves.position.set(0, 0.705, -0.56);
    scene.add(leaves);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.02, 0.246), sheet);
    pages.position.y = 0.01;
    leaves.add(pages);

    /* ---------------- where things stand ---------------- */
    type Phase = 'desk' | 'closing' | 'carry' | 'shelving' | 'free';
    let phase: Phase = 'desk', clock = 0;
    let seat: 'chair' | 'bench' | null = 'chair';
    let held = -1, moving = -1, move = 0; // a book on its way between hand and shelf
    let told = -9, wasPlaying = false;
    const glide = new THREE.Vector3(), eye = new THREE.Vector3(), tmp = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
    let gliding = 0;
    /** Where you look. The camera itself is tipped less: see lens(). */
    const view = new THREE.Quaternion();
    /**
     * A view camera's rising front: looking a little up or down slides the
     * picture instead of tipping it, so the towers stay upright as if drawn.
     */
    const lens = () => {
      const p = camera.rotation.x, slide = p * Math.exp(-((p / 0.62) ** 4));
      view.setFromEuler(camera.rotation);
      camera.rotation.x = p - slide;
      camera.updateProjectionMatrix();
      const m = camera.projectionMatrix;
      m.elements[9] = m.elements[5] * Math.tan(slide);
      camera.projectionMatrixInverse.copy(m).invert();
    };

    const tell = (event: string, data?: Record<string, number>) => ctx.audio.trigger(event, data);
    open.onLine = ([, change], n) => {
      if (change) weather.apply(change);
      tell('line', { n, change: change ? 1 : 0 });
    };
    open.onTurn = () => pageTurn(ctx.audio);
    player.onStep = () => footstep(ctx.audio, true);

    const eyeOf = (s: 'chair' | 'bench') => (s === 'chair' ? CHAIR_EYE : BENCH_EYE);
    /** The camera moves from where it was to where it should be, instead of jumping. */
    const smoothly = (fn: () => void) => {
      const from = camera.position.clone();
      fn();
      place();
      glide.copy(from).sub(camera.position);
      gliding = 1;
    };
    const place = () => {
      if (seat) {
        const e = eyeOf(seat);
        camera.position.set(e.x, e.y, e.z);
        camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
      }
    };
    const stand = () => smoothly(() => {
      const s = seat;
      if (!s) return;
      seat = null;
      const yaw = player.yaw, pitch = player.pitch;
      const at = s === 'chair' ? new THREE.Vector3(1.15, 0, -0.3) : new THREE.Vector3(2.2, 0, BENCH_EYE.z);
      player.spawn(at, new THREE.Vector3(at.x - Math.sin(yaw), 0, at.z - Math.cos(yaw)), pitch);
    });
    const sitDown = (s: 'chair' | 'bench') => {
      sit(ctx.audio);
      smoothly(() => {
        seat = s;
        const e = eyeOf(s);
        player.pos.set(e.x, 0, e.z);
        player.vel.set(0, 0, 0);
        // turn towards the plain, the short way round
        const want = s === 'chair' ? 0 : 0.36;
        turnTo = player.yaw + Math.atan2(Math.sin(want - player.yaw), Math.cos(want - player.yaw));
      });
    };
    let turnTo: number | null = null;

    const startReading = () => {
      open.start(POEMS[held], held);
      bookOpen(ctx.audio);
      tell('reading', { on: 1 });
    };
    const stopReading = () => {
      open.close();
      bookClose(ctx.audio);
      tell('reading', { on: 0 });
    };

    const facing = (x: number, z: number, reach: number, cone = 0.62) => {
      const dx = x - player.pos.x, dz = z - player.pos.z, d = Math.hypot(dx, dz);
      return d < reach && (-Math.sin(player.yaw) * dx - Math.cos(player.yaw) * dz) / (d || 1) > cone;
    };
    type Target = { kind: 'finish' | 'shelve' | 'bench' | 'chair' | 'read' | 'close' } | { kind: 'take'; i: number } | { kind: 'return'; i: number } | null;
    const target = (): Target => {
      if (phase === 'desk') return { kind: 'finish' };
      if (phase === 'closing' || phase === 'shelving' || moving >= 0) return null;
      if (open.open) return { kind: 'close' };
      if (seat) return held >= 0 ? { kind: 'read' } : null;
      if (phase === 'carry') return facing(GAP.x, GAP.z, 2.1) ? { kind: 'shelve' } : null;
      let best = -1, near = 1.9;
      SPOTS.forEach((s, i) => {
        const d = Math.hypot(s.x - player.pos.x, s.z - player.pos.z);
        if (d < near && facing(s.x, s.z, 1.9, 0.7)) { near = d; best = i; }
      });
      if (best >= 0) return { kind: best === held ? 'return' : 'take', i: best };
      if (facing(3.2, BENCH_EYE.z, 1.9, 0.3)) return { kind: 'bench' };
      if (facing(0, 0.1, 1.7, 0.3)) return { kind: 'chair' };
      return null;
    };

    const hand = (o: THREE.Object3D, k: number) => { // low on the right, as if under the arm
      o.position.set(0.17, -0.33 - (1 - k) * 0.3, -0.42).applyQuaternion(view).add(camera.position);
      o.quaternion.copy(view).multiply(tmpQ.setFromEuler(new THREE.Euler(-0.35, 0.5, -0.12)));
    };
    const home = (o: THREE.Object3D, i: number) => placeInShelf(o, SPOTS[i], 0.045);

    /* ---------------- loading ---------------- */
    let ready = false;
    const load = async () => {
      const [maps, mountains] = await Promise.all([sky.loading, buildMountains(), furniture.loading]);
      for (const m of maps) {
        ctx.renderer.initTexture(m);
        await new Promise((f) => setTimeout(f));
      }
      mountains.renderOrder = -30;
      far.add(mountains);
      await ctx.renderer.compileAsync(scene, camera);
      ready = true;
    };
    const loading = load().catch((e) => console.error('The Reading Room failed to load', e));

    const onPointer = (e: MouseEvent) => {
      if (!input.locked || !open.open || !wasPlaying) return;
      if (e.button === 2) open.back(); else open.next();
    };
    window.addEventListener('mousedown', onPointer);

    const act = () => {
      const t = target();
      switch (t?.kind) {
        case 'finish':
          phase = 'closing';
          clock = 0;
          bookClose(ctx.audio, 0.75);
          break;
        case 'shelve':
          phase = 'shelving';
          clock = 0;
          shelfSlide(ctx.audio, true);
          break;
        case 'take':
          if (held >= 0) home(books[held], held);
          held = moving = t.i;
          move = 0;
          shelfSlide(ctx.audio, false);
          break;
        case 'return':
          home(books[held], held);
          held = -1;
          shelfSlide(ctx.audio, true);
          break;
        case 'bench': case 'chair':
          sitDown(t.kind);
          if (held >= 0) startReading();
          break;
        case 'read': startReading(); break;
        case 'close': stopReading(); break;
      }
    };

    return {
      scene, camera, player, loading,
      get goal() { return phase === 'desk' ? 'Finish your life\'s work' : phase === 'free' ? '' : 'Find its place on the shelf'; },
      hint: 'WASD WALK  ·  E BOOKS, SIT  ·  SPACE NEXT LINE  ·  A BACK',
      post: { grain: 0.16, fringe: 0, vignette: 0.16, tv: 0, bloom: 0.16 },
      music: 'readingRoom',
      debug: { world, weather, shared, open, act, target, state: () => ({ phase, seat, held, ready, spread: open.finished }), books },
      enter() {
        phase = 'desk';
        clock = 0;
        seat = 'chair';
        held = moving = -1;
        gliding = 0;
        turnTo = null;
        open.close();
        weather.reset();
        shared.uRipple.value = -1;
        books.forEach(home);
        player.spawn(new THREE.Vector3(CHAIR_EYE.x, 0, CHAIR_EYE.z), VIEW, PITCH);
        place();
      },
      prompt() {
        const t = target();
        switch (t?.kind) {
          case 'finish': return '[E] CLOSE THE BOOK';
          case 'shelve': return '[E] PUT IT ON THE SHELF';
          case 'take': return `[E] ${POEMS[t.i].title.toUpperCase()}`;
          case 'return': return '[E] PUT BACK';
          case 'bench': case 'chair': return held >= 0 ? '[E] SIT AND READ' : '[E] SIT';
          case 'read': return '[E] READ  ·  [W] STAND UP';
          case 'close': return open.finished ? '[E] CLOSE' : '[SPACE] NEXT LINE  ·  [E] CLOSE';
          default:
            if (phase === 'carry') return 'FIND ITS PLACE ON THE SHELF';
            return seat && phase === 'free' && moving < 0 ? '[W] STAND UP' : '';
        }
      },
      update(dt, t, active) {
        wasPlaying = active;
        shared.uTime.value = t;
        weather.update(dt);
        sky.turn.value += dt * weather.now.spin * 0.0022;
        sky.drift.value += dt * (0.05 + weather.now.rain * 0.1);
        sky.grow.value = weather.now.grow;
        sky.lift.value = weather.now.lift;
        sky.birds.value = weather.now.birds;
        rain.value = weather.now.rain;
        if (shared.uRipple.value >= 0) shared.uRipple.value += dt;
        furniture.update(t);

        if (seat) {
          if (active) {
            const [mx, my] = input.consumeMouse(), s = 0.0022 * settings.sensitivity;
            player.yaw -= mx * s;
            player.pitch = THREE.MathUtils.clamp(player.pitch - my * s * (settings.invertY ? -1 : 1), -1.4, 1.4);
            if (mx || my) turnTo = null;
            const k = input.keys;
            if (phase === 'free' && !open.open && gliding < 0.4 && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown'].some((q) => k.has(q))) stand();
          }
          if (turnTo !== null) {
            const k = 1 - Math.exp(-dt * 3.2);
            player.yaw += (turnTo - player.yaw) * k;
            player.pitch += (PITCH * 0.75 - player.pitch) * k;
            if (Math.abs(turnTo - player.yaw) < 0.004) turnTo = null;
          }
          place();
        } else player.update(dt, active);
        if (gliding > 0) {
          gliding = Math.max(0, gliding - dt / 0.8);
          camera.position.addScaledVector(glide, ease(gliding));
        }

        if (phase === 'closing') {
          clock += dt;
          // look down at it while it shuts, then up again
          const down = ease(THREE.MathUtils.clamp(clock / 0.7, 0, 1)) * (1 - ease(THREE.MathUtils.clamp((clock - 1.5) / 0.7, 0, 1)));
          camera.rotation.x += (-0.85 - camera.rotation.x) * down;
        }
        lens();

        /* ---------------- your own book ---------------- */
        leaves.visible = phase === 'desk' || (phase === 'closing' && clock < 1);
        mine.visible = !leaves.visible;
        halves[0].rotation.z = 0;
        if (phase === 'closing') {
          halves[0].rotation.z = -ease(THREE.MathUtils.clamp((clock - 0.45) / 0.5, 0, 1)) * 3.1;
          const rise = ease(THREE.MathUtils.clamp((clock - 1.3) / 0.9, 0, 1));
          hand(mine, 1);
          tmp.copy(mine.position);
          const q = mine.quaternion.clone();
          mine.position.set(0.12, 0.728, -0.56).lerp(tmp, rise);
          mine.quaternion.setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)).slerp(q, rise);
          if (clock > 2.3) {
            phase = 'carry';
            stand();
          }
        } else if (phase === 'carry') hand(mine, 1);
        else if (phase === 'shelving') {
          clock += dt;
          const k = ease(Math.min(1, clock / 0.75)), push = ease(THREE.MathUtils.clamp((clock - 0.5) / 0.6, 0, 1));
          hand(mine, 1);
          const p0 = mine.position.clone(), q0 = mine.quaternion.clone();
          placeInShelf(mine, GAP, 0.25 - push * 0.215);
          mine.position.lerp(p0, 1 - k);
          mine.quaternion.slerp(q0, 1 - k);
          if (clock > 1.15) {
            phase = 'free';
            shared.uRipple.value = 0;
            ripple(ctx.audio);
            tell('done');
          }
        } else if (phase === 'free') placeInShelf(mine, GAP, 0.035);
        mine.userData.glint.value = phase === 'free' ? 0.35 : 0;

        /* ---------------- the poems ---------------- */
        if (moving >= 0 && (move += dt / 0.8) >= 1) moving = -1;
        books.forEach((b, i) => {
          b.userData.glint.value = phase === 'free' && i !== held ? 0.5 * Math.min(1, Math.max(0, shared.uRipple.value - 2) * 0.5) : 0;
          b.visible = i !== held || !open.group.visible;
          if (i !== held) return;
          const s = SPOTS[i], k = moving === i ? move : 1, out = ease(Math.min(1, k / 0.45)), go = ease(THREE.MathUtils.clamp((k - 0.4) / 0.6, 0, 1));
          hand(b, 1);
          const p1 = b.position.clone(), q1 = b.quaternion.clone();
          placeInShelf(b, s, 0.045 + out * 0.2);
          b.position.lerp(p1, go);
          b.quaternion.slerp(q1, go);
        });
        open.update(dt, camera, view, t);

        eye.copy(camera.position);
        far.position.set(eye.x, 0, eye.z);
        // the sky's flats were painted for the eye's own height
        sky.group.position.y = eye.y;
        if (active && t - told > 1) {
          told = t;
          tell('outside', { rain: weather.now.rain * (inLibrary(player.pos.x, player.pos.z) ? 0.7 : 1), night: shared.uNight.value });
        }
      },
      onKey(code) {
        if (open.open) {
          if (['Space', 'ArrowRight', 'ArrowDown', 'Enter', 'KeyD'].includes(code)) return open.next();
          if (['ArrowLeft', 'KeyA'].includes(code)) return open.back();
        }
        if (code === 'KeyE') act();
      },
    };
  },
};
