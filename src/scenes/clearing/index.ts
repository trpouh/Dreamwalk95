import * as THREE from 'three';
import { Player } from '../../core/player';
import { clamp, lerp, rng } from '../../core/noise';
import { BOUGH_TOP, LOOKOUT_TOP, bough, lookout } from './fir';
import { BEAMS, CANOPY, FINDS, GATES, OPENING, PERCH, SLOPE, START_X, groundY, type FindId, type Row } from './level';
import { Light } from './light';
import { Mat } from './palette';
import { Pix } from './pix';
import { ANCHORS } from './scenery';
import * as sound from './sounds';
import * as art from './sprites';
import { Stage, type Sprite } from './stage';
import { Walker } from './walker';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * The Clearing: someone asleep on a sunny slope, drawn in large pixels. Get
 * up, and it is a small climbing game: up through three rows of firs to a
 * lookout above the wood. Boughs in the sun carry you, boughs in the shade give
 * way slowly, and a fall ends in soft grass.
 */

/** The walker stands this far below the middle of the view. */
const FEET = 41;

export const clearing: SceneDef = {
  id: 'clearing',
  name: 'The Clearing',
  blurb: "Climb from treetop to treetop to a lazy guitar, then lie down in the sun like you've earned it.",
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const light = new Light();
    const stage = new Stage(light);
    const walker = new Walker(light);
    const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 10);
    // nobody walks here in first person; the game only asks it whether its head is under water
    const player = new Player(camera, { groundHeight: () => 0, resolve: () => {} });
    const dice = rng(5);

    /* ---------------- things that move ---------------- */

    const boughs = walker.boughs.map((b, i) => {
      const { row, w, side, wood } = b.def;
      const pix = wood ? lookout() : bough(w, side, row === 2 ? Mat.Teal : Mat.Near, i + 3);
      const s = stage.sprite(pix, row, wood ? 30 : 10, undefined, wood ? LOOKOUT_TOP : BOUGH_TOP);
      if (!wood) s.ax = pix.w / 2 - side * -0.5;
      s.anchor = ANCHORS[row];
      return { b, s };
    });
    const kid = stage.sprite(art.kidFrames.idle[0], 0, 60);
    const at = (pix: Pix, row: Row, x: number, y: number, over = 40, lit = -1): Sprite => {
      const s = stage.sprite(pix, row, over);
      s.anchor = ANCHORS[row];
      s.x = x; s.y = y; s.lit = lit;
      return s;
    };
    const find = (id: FindId) => FINDS.find((f) => f.id === id)!;
    const spot = (id: FindId, pix: Pix, dx = 0, dy = 0, lit = -1) => { const f = find(id); return at(pix, f.row, f.x + dx, f.y + dy, 40, lit); };
    const cloth = at(art.blanket, 0, -56, groundY(0, -56) + 4, 38, 1);
    const radio = spot('radio', art.radio, 6, 1, 1);
    const fox = spot('fox', art.fox.asleep[0], 24, 5, 1);
    const kite = spot('kite', art.kite, 6, -3);
    const nest = spot('nest', art.nest, 6, 1);
    const singer = spot('nest', art.songbird[0], 6, -5);
    const owl = spot('owl', art.hollow.empty, -10, -5);
    const things = [cloth, radio, fox, kite, nest, singer, owl];
    const markers = GATES.map((g) => { const s = at(art.marker, g.row, g.x, g.y - 22, 70, 1); s.visible = false; return s; });

    // two white birds over the dark wood, and more when you get up there
    const birds = Array.from({ length: 7 }, (_, i) => {
      const s = stage.sprite(art.bird[0], i < 2 ? 4 : -1.5, 0);
      s.anchor = OPENING; s.lit = 2;
      return s;
    });
    // pollen: single pixels adrift in the light
    const dot = new Pix(1, 1);
    dot.set(0, 0, Mat.Grass, 14);
    const motes = Array.from({ length: 46 }, () => ({ s: stage.sprite(dot, -0.1, 90), x: dice() * 360, y: dice() * 200, p: dice() * 9, v: 2 + dice() * 5 }));
    // needles shaken loose
    const needle = [new Pix(1, 1), new Pix(2, 1)];
    needle[0].set(0, 0, Mat.Near, 13);
    needle[1].rect(0, 0, 2, 1, Mat.Near, 10);
    const bits = Array.from({ length: 36 }, (_, i) => ({ s: stage.sprite(needle[i & 1], 0, 62), x: 0, y: 0, vx: 0, vy: 0, life: 0 }));
    let nextBit = 0;
    const shed = (n: number, spread: number) => {
      for (let i = 0; i < n; i++) {
        const b = bits[nextBit = (nextBit + 1) % bits.length];
        Object.assign(b, { x: walker.x + (Math.random() - 0.5) * spread, y: walker.y - Math.random() * 3, vx: (Math.random() - 0.5) * 46, vy: -18 - Math.random() * 40, life: 0.7 + Math.random() * 0.8 });
        b.s.z = walker.row;
        b.s.anchor = ANCHORS[walker.row];
        b.s.mesh.renderOrder = stage.order(walker.row) + 0.2 + 0.62;
      }
    };

    /* ---------------- state ---------------- */

    let awake = false, time = 0, look = 0, lift = 0, told = -9, wasSunny = false, nextChirp = 6, playing = false;
    let foxUp = 0, owlIn = 0, song = 0, kiteGone = -1;
    const found = new Set<FindId>();

    walker.on = (e, strength = 1) => {
      if (!playing) return;
      const a = ctx.audio;
      switch (e) {
        case 'step': sound.step(a, !!walker.bough); break;
        case 'jump': sound.jump(a); if (walker.row || walker.y < 120) shed(3, 12); break;
        case 'land': sound.step(a, !!walker.bough); if (walker.bough) { sound.rustle(a, 0.5 * strength); shed(4, 18); } break;
        case 'soft': sound.softLanding(a); shed(16, 26); break;
        case 'grab': sound.rustle(a, 0.6); shed(3, 10); break;
        case 'gate': sound.rustle(a, 1.2); shed(8, 20); break;
        case 'creak': sound.creak(a); break;
        case 'letgo': sound.creak(a, true); sound.rustle(a, 0.9); shed(8, 26); break;
        case 'rustle': sound.rustle(a, 0.7); shed(4, 16); break;
      }
    };

    const nearFind = () => {
      if (!walker.grounded || walker.rest) return null;
      return FINDS.find((f) => f.row === walker.row && Math.abs(f.x - walker.x) < f.reach && Math.abs(f.y - walker.y) < 12 && !(f.id === 'kite' && kiteGone >= 0)) ?? null;
    };
    const canLie = () => walker.grounded && !walker.rest && !walker.hopping;

    /** Where the camera wants to be. */
    const aim = () => ({ x: walker.x + look, y: walker.y - FEET - lift });
    const snap = () => { const a = aim(); stage.cam.x = a.x; stage.cam.y = a.y; stage.focus = walker.row; };

    const drawBirds = (t: number) => {
      birds.forEach((s, i) => {
        const k = i * 1.7;
        if (i < 2) {
          // they start where the picture has them, then circle slowly
          const w = t * 0.16;
          const home = i ? { x: 226, y: 57 } : { x: 237, y: 47 };
          s.x = home.x + 34 * (Math.cos(w + k * 0.15) - Math.cos(k * 0.15));
          s.y = home.y + 13 * Math.sin(w * 1.6);
          s.pix = art.bird[t < 0.4 ? (i ? 2 : 0) : Math.floor(t * 5 + i * 1.4) % 4];
        } else {
          const w = t * (0.1 + i * 0.012) + k;
          s.x = stage.cam.x + 90 * Math.cos(w) + (i - 4) * 9;
          s.y = Math.min(CANOPY - 46, stage.cam.y - 6) + 26 * Math.sin(w * 1.3 + k);
          s.anchor = stage.cam;
          s.pix = art.bird[Math.floor(t * 6 + i * 2.3) % 4];
          s.visible = stage.cam.y < CANOPY + 40;
        }
      });
    };

    const draw = (dt: number, t: number) => {
      // the walker, between rows while stepping through
      const hop = walker.hopping;
      const depth = hop ? lerp(hop.from, hop.to, hop.t) : walker.row;
      const frames = art.kidFrames[walker.pose];
      kid.pix = frames[walker.frame % frames.length];
      kid.flip = walker.face < 0;
      const flat = walker.pose === 'lie' || walker.pose === 'rest';
      kid.ax = flat ? 9 : 5;
      kid.ay = kid.pix.h - (flat ? (walker.bough ? 0 : 3) : 0);
      kid.x = Math.round(walker.x); kid.y = Math.round(walker.y);
      kid.z = depth;
      kid.anchor = ANCHORS[(hop ? hop.to : walker.row) as Row];
      kid.mesh.renderOrder = stage.order(depth) + 0.2 + 0.6;
      const sunny = walker.y < CANOPY || (walker.row === 0 && !walker.bough && walker.y > groundY(0, walker.x) - 12) || (walker.bough ? walker.bough.sunny : light.at(walker.x, walker.y - 8));
      kid.lit = sunny ? 1 : 0;

      for (const { b, s } of boughs) {
        const nod = b.shake > 0 ? Math.sin(b.shake * 22) * b.shake * 1.6 : 0;
        s.x = b.def.x; s.y = Math.round(b.y + nod * (b.def.wood ? 0 : 1));
        if (!b.def.wood) s.lit = b.lit;
        // near rows thin out when you walk behind them
        s.front = clamp(stage.focus - b.def.row, 0, 1);
        s.back = Math.max(0, b.def.row - stage.focus);
        // other rows' boughs would only mislead, except where a way leads to them
        s.gone = GATES.some((g) => g.y === b.def.y && g.x === b.def.x) && b.def.row - stage.focus < 1.1 ? 0 : clamp((b.def.row - stage.focus) * 1.2, 0, 1);
      }
      markers.forEach((s, i) => {
        const g = GATES[i];
        s.visible = g.row === walker.row && !hop && Math.abs(g.x - walker.x) < 120 && Math.abs(g.y - walker.y) < 90;
        s.y = Math.round(g.y - 20 + Math.sin(t * 3) * 1.5);
      });
      for (const s of things) s.gone = clamp(Math.abs(stage.focus - s.z) * 1.4 - (s.z > stage.focus ? 0.7 : 0), 0, 1);

      fox.pix = foxUp > 0 ? art.fox.awake[0] : art.fox.asleep[Math.floor(t * 0.8) % 2];
      owl.lit = owlIn > 0 ? 1 : -1;
      owl.pix = owlIn > 0 && !(t % 3 < 0.12) ? art.hollow.owl : art.hollow.empty;
      singer.pix = art.songbird[song > 0 && Math.floor(t * 9) % 2 ? 1 : 0];
      // nest and bird ride on their branch
      const perch = walker.boughs.find((b) => b.def.y === find('nest').y)!.y;
      nest.y = perch + 1;
      singer.y = perch - 3 + (song > 0 && Math.floor(t * 9) % 2 ? -1 : 0);
      if (kiteGone >= 0) {
        kiteGone += dt;
        kite.x += dt * (16 + kiteGone * 14);
        kite.y -= dt * (20 + 12 * Math.sin(kiteGone * 2.2) + kiteGone * 5);
        kite.visible = kiteGone < 9;
      }
      for (const m of motes) {
        m.x += dt * m.v; m.y += dt * (Math.sin(t * 0.6 + m.p) * 3 - 1);
        const w = stage.view.x + 20, h = stage.view.y + 20;
        // they live on the screen, but drift with the camera
        const sx = ((m.x - stage.cam.x) % w + w) % w - w / 2, sy = ((m.y - stage.cam.y) % h + h) % h - h / 2;
        m.s.anchor = stage.cam;
        m.s.z = stage.focus - 0.01;
        m.s.x = stage.cam.x + sx; m.s.y = stage.cam.y + sy;
        m.s.visible = m.s.y < groundY(0, m.s.x) + 14 && light.at(m.s.x, m.s.y) && Math.sin(t * 0.9 + m.p * 3) > -0.2;
      }
      for (const b of bits) {
        b.life -= dt;
        b.s.visible = b.life > 0;
        if (b.life <= 0) continue;
        b.vy = Math.min(26, b.vy + 120 * dt);
        b.vx *= Math.exp(-2.5 * dt);
        b.x += (b.vx + Math.sin(t * 6 + b.y) * 8) * dt; b.y += b.vy * dt;
        b.s.x = b.x; b.s.y = b.y;
      }
      drawBirds(t);
      stage.hole.x = walker.x; stage.hole.y = walker.y - 8;
      stage.update(t);
    };

    const enter = () => {
      walker.reset(START_X);
      light.reset();
      for (const b of walker.boughs) { b.sunny = !!b.def.wood || light.at(b.def.x, b.def.y); b.lit = b.sunny ? 1 : 0; }
      awake = false; time = 0; told = -9; foxUp = owlIn = song = 0; kiteGone = -1; nextChirp = 6; playing = false;
      found.clear();
      const k = find('kite');
      kite.x = k.x + 6; kite.y = k.y - 3; kite.visible = true;
      look = OPENING.x - START_X;
      lift = walker.y - FEET - OPENING.y;
      snap();
      draw(0, 0);
    };
    enter();

    return {
      scene: stage.scene, camera, player,
      get goal() { return found.has('perch') ? '' : 'Climb until you can see out over the wood'; },
      hint: 'A D MOVE  ·  SPACE JUMP  ·  S DROP DOWN  ·  W STEP BETWEEN ROWS  ·  E LIE DOWN',
      post: { grain: 0, fringe: 0, vignette: 0.06, tv: 0 },
      music: 'clearing',
      debug: { walker, stage, light, found, level: { GATES, FINDS, PERCH, BEAMS, SLOPE } },
      enter,
      prompt() {
        if (walker.rest === 1) return walker.bough && walker.resting > 6 && walker.resting < 12 ? 'YOU CAN SEE EVERYTHING FROM HERE' : '';
        const g = walker.gate();
        if (g) return g.text;
        const f = nearFind();
        return f ? f.text : '';
      },
      update(dt, _t, active) {
        time += dt;
        playing = active;
        walker.update(dt, active);
        if (!walker.rest) awake = true;
        light.update(dt, stage.cam.x, awake);

        foxUp -= dt; owlIn -= dt; song -= dt;
        if (walker.rest === 2 && walker.row === 0 && Math.abs(walker.x - find('fox').x) < 24) foxUp = 1;

        // the camera leads a little, and looks up when you lie on the lookout
        const perched = walker.bough?.def.wood && walker.rest === 1;
        const wantLook = awake ? walker.face * (walker.rest ? 0 : 20) : OPENING.x - START_X;
        look += (wantLook - look) * (1 - Math.exp(-1.6 * dt));
        const wantLift = !awake ? walker.y - FEET - OPENING.y : perched ? 26 : 0;
        lift += (wantLift - lift) * (1 - Math.exp(-(perched ? 0.5 : 2) * dt));
        const a = aim();
        const quick = Math.abs(walker.vy) > 180 ? 11 : 6;
        stage.cam.x += (a.x - stage.cam.x) * (1 - Math.exp(-7 * dt));
        stage.cam.y += (a.y - stage.cam.y) * (1 - Math.exp(-quick * dt));
        stage.cam.x = clamp(stage.cam.x, 0, 640);
        const hop = walker.hopping;
        const s = hop ? hop.t * hop.t * (3 - 2 * hop.t) : 1;
        stage.focus = hop ? lerp(hop.from, hop.to, s) : walker.row;
        draw(dt, time);

        if (!active) return;
        const sunny = walker.bough ? walker.bough.sunny : walker.row === 0 || light.at(walker.x, walker.y - 8);
        if (sunny !== wasSunny || time - told > 1) {
          wasSunny = sunny;
          told = time;
          const height = clamp((groundY(0, walker.x) - walker.y) / (groundY(0, PERCH.x) - PERCH.y), 0, 1);
          ctx.audio.trigger('climb', { height, sun: sunny ? 1 : 0, still: walker.rest > 0 ? 1 : 0 });
        }
        if ((nextChirp -= dt) < 0) { sound.chirp(ctx.audio, 0.018 + Math.random() * 0.02); nextChirp = 4 + Math.random() * 9; }
      },
      onKey(code) {
        if (code !== 'KeyE') return;
        if (walker.rest > 0) { if (walker.resting > 0.5) { walker.rest = walker.rest === 1 ? -1 : 0; walker.resting = 0; sound.rustle(ctx.audio, 0.5); } return; }
        const f = nearFind();
        if (!f) { if (canLie()) { walker.lie(walker.bough ? 2 : 1); sound.rustle(ctx.audio, 0.6); } return; }
        if (!found.has(f.id)) { found.add(f.id); ctx.audio.trigger('find'); }
        switch (f.id) {
          case 'radio': sound.dial(ctx.audio); walker.face = 1; walker.x = f.x - 6; walker.y = groundY(0, walker.x) + 2; walker.lie(2); break;
          case 'fox': walker.face = 1; walker.x = Math.min(walker.x, f.x - 2); walker.lie(2); foxUp = 1; break;
          case 'kite': kiteGone = 0; sound.flap(ctx.audio); sound.rustle(ctx.audio, 1); break;
          case 'nest': song = 2.4; for (let i = 0; i < 3; i++) window.setTimeout(() => sound.chirp(ctx.audio, 0.08, 5), i * 750); break;
          case 'owl': sound.knock(ctx.audio); owlIn = 7; sound.owlCall(ctx.audio); break;
          case 'perch': walker.lie(1); sound.rustle(ctx.audio, 0.4); break;
        }
      },
    };
  },
};
