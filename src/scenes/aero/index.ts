import * as THREE from 'three';
import { BoxWorld } from '../../core/boxWorld';
import { fbm, rng } from '../../core/noise';
import { Player } from '../../core/player';
import { snapScene } from '../../core/retro';
import { bubblePop, footstep } from '../../audio/sfx';
import { Builder, paint, surface, type Shade } from '../shared/build';
import { Water, addCaustics, fishSchool } from '../shared/water';
import { buildCity, turbines } from './city';
import { Bubbles, butterflies } from './floaters';
import { foliage, grass, shadows, type Blob } from './garden';
import { BOUNDS, DECK, POOL, POOL_FLOOR, RIM, STEPS, groundAt, lawnHeight, pavedEdge, polar } from './layout';
import { FOG, FOG_DENSITY, glossy, prepareShared, shared } from './materials';
import { lensFlare, summerSky } from './sky';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Aero Gardens: the future as a 2006 desktop wallpaper promised it. A round
 * blue lake in a park of impossible green, glass towers behind, bubbles and
 * butterflies in the air. Walk all the way round, or swim.
 */

const START = new THREE.Vector3(1, DECK, -1);

/** Flat or height-mapped ring sector around the lake, optionally with a riser on its inner edge. */
function ring(radii: (a: number) => number[], y: (r: number, a: number) => number, a0: number, a1: number, seg: number, riser = 0): THREE.BufferGeometry {
  const pos: number[] = [];
  const quad = (p: number[], q: number[], r: number[], s: number[]) => pos.push(...p, ...q, ...r, ...r, ...q, ...s);
  const at = (r: number, a: number, h = y(r, a)) => { const [x, z] = polar(r, a); return [x, h, z]; };
  for (let i = 0; i < seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg, b = a0 + ((a1 - a0) * (i + 1)) / seg;
    const ra = radii(a), rb = radii(b);
    for (let k = 0; k < ra.length - 1; k++) quad(at(ra[k], a), at(rb[k], b), at(ra[k + 1], a), at(rb[k + 1], b));
    if (riser) {
      const h = y(ra[0], a);
      quad(at(ra[0], a, h - riser), at(rb[0], b, h - riser), at(ra[0], a, h), at(rb[0], b, h));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export const aeroGardens: SceneDef = {
  id: 'aero',
  name: 'Aero Gardens',
  blurb: 'Swim, stroll and pop bubbles in a spotless future, with jungle beats to keep you moving.',
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    prepareShared();
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(FOG, FOG_DENSITY);
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 1200);

    const boxes = new BoxWorld(groundAt);
    const b = new Builder(boxes, 2);
    const glass = glossy('glass'), gloss = glossy('gloss', THREE.DoubleSide), tile = glossy('tile');

    const lawn = surface(paint(256, (x, y, r) => {
      const k = 0.72 + fbm(x / 8, y / 8, 4, 31, 32) * 0.42 + (r() - 0.5) * 0.2;
      return [98 * k, 206 * k, 38 * k];
    }, true, 31), 5);
    const basin = surface(paint(128, (x, y) => {
      const k = (x % 16 < 1 || y % 16 < 1 ? 1.18 : 1) * (0.94 + fbm(x / 16, y / 16, 3, 33, 8) * 0.12);
      return [66 * k, 158 * k, 236 * k];
    }, true, 33), 4);
    addCaustics(basin, 0xbdf4ff);

    /* ---- ground, lake basin, promenade ---- */
    const full = [0, Math.PI * 2] as const;
    b.add(tile, ring((a) => { const e = pavedEdge(a); return [RIM, (RIM + e) / 2, e]; }, () => DECK, ...full, 240));
    b.add(lawn, ring((a) => {
      const e = pavedEdge(a);
      return [e, (e + 68) / 2, 68, 80, 92, 104, 118, 134, 152, 175, 205, 250, 320, 480, 900];
    }, lawnHeight, ...full, 200));
    b.add(gloss, ring(() => [POOL.r, RIM], () => DECK + 0.1, ...full, 200, 0.85), { tint: 0xf4fcff });
    b.add(gloss, ring((a) => { const e = pavedEdge(a); return [e - 0.14, e + 0.1]; }, () => DECK + 0.03, ...full, 240), { tint: 0xe6f6fa });
    b.add(basin, ring(() => [POOL.r - 0.01, POOL.r], () => DECK - 0.2, ...full, 140, -POOL_FLOOR + 0.5));
    b.add(basin, ring(() => [0, 8, 16, 24, POOL.r], () => POOL_FLOOR, ...full, 96));
    for (let k = 0; k < STEPS.count; k++) {
      const r1 = POOL.r - k * STEPS.depth, y = DECK - (k + 1) * STEPS.rise;
      b.add(k < 3 ? gloss : basin, ring(() => [r1 - STEPS.depth, r1], () => y, STEPS.angle - STEPS.half, STEPS.angle + STEPS.half, 24, k < 3 ? STEPS.rise : 4), { tint: 0xf4fcff });
    }

    /* ---- row of stone blocks between lawn and promenade ---- */
    for (let i = 0; i < 13; i++) {
      const a = 2.52 + i * 0.066, r = pavedEdge(a) + 0.75, [x, z] = polar(r, a);
      const h = 0.95;
      const slab = (w: number, y0: number, y1: number, d: number) => b.add(gloss, new THREE.BoxGeometry(d, y1 - y0, w).rotateY(-a).translate(x, DECK + (y0 + y1) / 2, z), { tint: 0x86aab4 });
      slab(0.7, 0, h, 1.25);
      slab(0.92, h, h + 0.16, 1.5);
      boxes.add(x - 0.6, 0, z - 0.6, x + 0.6, DECK + h + 0.16, z + 0.6);
    }

    buildCity(b, { glass, gloss });

    const shade: Shade = (p, n, out) => {
      // one soft key light from behind the viewer, blue bounce from below
      const key = Math.max(0, n.x * -0.3 + n.y * 0.72 + n.z * 0.5);
      const up = n.y * 0.5 + 0.5;
      out.setRGB(0.5 + 0.12 * up + 0.42 * key, 0.62 + 0.1 * up + 0.34 * key, 0.8 + 0.08 * up + 0.2 * key);
      if (p.y < -0.05) { const k = Math.exp(p.y * 0.1); out.r *= k * 0.6; out.g *= k * 0.9; }
    };

    /* ---- planting ---- */
    const r = rng(17), bank: Blob[] = [], hedge: Blob[] = [], line: Blob[] = [], trunks = new Builder(boxes);
    const solid = (x: number, z: number, w: number, d = w) => boxes.add(x - w, 0, z - d, x + w, 4, z + d);
    // the tall thicket on the left, falling away toward the plaza
    for (const [x, z, w, h] of [[-15.5, -9, 5, 11.5], [-19.5, -15, 5, 11], [-15, -17, 4, 8.6], [-19, -23, 4.4, 8], [-17, -29, 3.8, 6.4], [-21, -34, 3.8, 6], [-12, -5.5, 3, 6]]) {
      bank.push({ x, y: DECK + h * 0.42, z, rx: w, ry: h * 0.58, rz: w, cards: Math.round(w * h * 40), size: 1.25, warm: 0.45 });
      solid(x, z, w * 0.68);
    }
    // clipped hedges with big leaves beside the starting point
    for (const [x, z, w, h] of [[-3.1, -4.2, 1.15, 1.25], [-4.7, -4.9, 1.4, 1.55], [-6.7, -5.4, 1.6, 1.8], [-3.9, -2.6, 1.1, 1.0], [-5.7, -3, 1.3, 1.3], [-8.4, -4, 1.5, 1.8]]) {
      hedge.push({ x, y: DECK + h * 0.4, z, rx: w, ry: h * 0.68, rz: w, cards: Math.round(w * h * 480), size: 0.4, warm: 0.75 });
      solid(x, z, w * 0.72);
    }
    // loose round bushes on the lawns
    for (const a of [0.35, 0.8, 1.2, 1.62, 2.02, -0.3, -0.72, -1.06, -1.42, -1.75]) {
      const [x, z] = polar(47 + r() * 5, a + (r() - 0.5) * 0.1), w = 1.2 + r() * 0.9;
      hedge.push({ x, y: DECK + w * 0.45, z, rx: w, ry: w * 0.85, rz: w, cards: Math.round(w * w * 420), size: 0.46, warm: 0.6 });
      solid(x, z, w * 0.7);
    }
    // tree line at the edge of the park, open toward the hall and its plaza
    for (let i = 0; i < 118; i++) {
      const a = (i / 118) * Math.PI * 2 - Math.PI, rad = 59 + r() * 8;
      const [x, z] = polar(rad, a + (r() - 0.5) * 0.04);
      if (x < 6 && z < -40 && z > -80) continue;
      if (Math.hypot(x - START.x, z - START.z) < 12) continue;
      if (r() < 0.24) {
        const h = 5 + r() * 2.5; // cypress
        line.push({ x, y: DECK + h * 0.45, z, rx: 0.95, ry: h * 0.6, rz: 0.95, cards: 210, size: 0.9, warm: 0.3 });
      } else {
        const w = 2.4 + r() * 1.7, h = 4.4 + r() * 3.4;
        line.push({ x, y: DECK + h * 0.72, z, rx: w, ry: h * 0.5, rz: w, cards: Math.round(w * h * 17), size: 1.4, warm: 0.3 + r() * 0.5 });
        trunks.add(gloss, new THREE.CylinderGeometry(0.16, 0.24, h * 0.5, 7).translate(x, DECK + h * 0.25, z), { tint: 0x6a5a40 });
      }
    }
    scene.add(foliage(bank, false, 51), foliage(hedge, true, 52), shadows([...bank, ...hedge, ...line], DECK + 0.02));
    const trees = foliage(line, false, 53), stems = trunks.build(shade);
    scene.add(trees, stems);
    scene.add(b.build(shade));
    const blades = grass();
    scene.add(blades.mesh);

    /* ---- moving things ---- */
    const mills = turbines(gloss);
    scene.add(mills.group);
    const flies = butterflies([
      { x: -1.25, y: 1.55, z: -5.2, color: 0, span: 0.62, roam: 0.3 },
      { x: -4.6, y: 4.1, z: -8.6, color: 1, span: 0.7, roam: 0.35 },
      { x: 3.6, y: 1.15, z: -5.8, color: 2, span: 0.55, roam: 0.3 },
      ...Array.from({ length: 15 }, (_, i) => {
        const [x, z] = polar(43 + r() * 10, r() * Math.PI * 2);
        return { x, y: 1.4 + r() * 1.6, z, color: i % 3, span: 0.34 + r() * 0.2 };
      }),
    ]);
    scene.add(flies.group);
    const bubbles = new Bubbles(START);
    bubbles.onPop = (radius) => {
      bubblePop(ctx.audio, radius);
      ctx.audio.trigger('bubble', { radius });
    };
    scene.add(bubbles.mesh);
    const fish = [
      fishSchool({ x: POOL.x - 14, y: -1.9, z: POOL.z + 6, radius: 7, count: 22, color: 0xff7a1e, speed: 0.13 }),
      fishSchool({ x: POOL.x + 8, y: -2.1, z: POOL.z - 8, radius: 9, count: 26, color: 0xfff4e0, speed: -0.15 }),
      fishSchool({ x: POOL.x + 6, y: -1.7, z: POOL.z + 15, radius: 6, count: 18, color: 0xffd23c, speed: 0.18 }),
    ];
    fish.forEach((f) => scene.add(f.mesh));

    const sky = summerSky(), flare = lensFlare();
    scene.add(sky, flare);
    const water = new Water(scene, {
      size: POOL.r * 2 + 1, deep: 0x1468ff, mirror: new THREE.Color(0.52, 0.80, 1.25), glow: 0xb4f0ff, caustic: 0xbdf4ff, murk: 0x1a7ee6, murkDensity: 0.03,
      // without the tree line the lake stays sky blue instead of leaf green
      unmirrored: [trees, stems, blades.mesh, flare],
    }, [sky, flare]);
    water.group.position.set(POOL.x, 0, POOL.z);
    scene.add(water.group);
    snapScene(scene);

    const inLake = (x: number, z: number) => Math.hypot(x - POOL.x, z - POOL.z) < POOL.r;
    boxes.waterLevel = (x, z) => (inLake(x, z) ? 0 : -Infinity);
    const player = new Player(camera, {
      groundHeight: (x, z, y) => boxes.groundHeight(x, z, y),
      ceiling: (x, z, y) => boxes.ceiling(x, z, y),
      waterLevel: (x, z) => boxes.waterLevel!(x, z),
      resolve(p, radius, y, h) {
        boxes.resolve(p, radius, y, h);
        const dx = p.x - POOL.x, dz = p.y - POOL.z, d = Math.hypot(dx, dz);
        if (d > BOUNDS) p.set(POOL.x + (dx / d) * BOUNDS, POOL.z + (dz / d) * BOUNDS);
      },
    }, { walk: 4, sprint: 7.5, smoothSteps: true });
    player.onStep = () => {
      const dx = player.pos.x - POOL.x, dz = player.pos.z - POOL.z;
      footstep(ctx.audio, Math.hypot(dx, dz) < pavedEdge(Math.atan2(dz, dx)));
    };

    return {
      scene, camera, player,
      hint: 'WASD WALK, SWIM  ·  SPACE JUMP, UP  ·  C DIVE  ·  POP THE BUBBLES',
      post: { grain: 0, fringe: 0, vignette: 0.1, tv: 0, bloom: 0.22 },
      music: 'aeroGardens',
      debug: { world: boxes, bubbles },
      enter() {
        player.spawn(START, new THREE.Vector3(START.x, 0, START.z - 10), 0.13);
        bubbles.reset();
      },
      update(dt, t, active) {
        shared.uTime.value = t;
        player.update(dt, active);
        sky.position.copy(camera.position);
        blades.update(camera);
        mills.update(t);
        flies.update(t);
        bubbles.update(dt, t, camera, active);
        for (const f of fish) f.update(t);
        water.update(dt, t, camera, player, ctx.audio, active);
      },
    };
  },
};
