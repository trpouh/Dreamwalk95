import * as THREE from 'three';
import { BoxWorld } from '../../core/boxWorld';
import { Player } from '../../core/player';
import { snapScene } from '../../core/retro';
import { fbm, rng, smoothstep, valueNoise } from '../../core/noise';
import { footstep } from '../../audio/sfx';
import { Builder, addLamp, paint, surface, type Lamp, type RGB, type Shade } from '../shared/build';
import { streakSky } from '../shared/sky';
import { Water, addCaustics, fishSchool } from '../shared/water';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Lost Water Sanctuary: a stepped temple standing in a midnight-blue lake,
 * among stone slabs and glowing orange coral. The temple can be entered by
 * its front door or through two underwater tunnels that surface in the pool
 * inside. Temple centre is the world origin, front is +z, water is y = 0.
 */

const FOG = 0x2a1c8c;
const BED = -8;
const BOUNDS = 72;
const ORANGE: RGB = [1.7, 0.72, 0.16], BLUE: RGB = [0.25, 0.5, 1.6];

/** Lake bed: rolling sand, flattened under the temple. */
function bed(x: number, z: number): number {
  const n = fbm(x / 22 + 50, z / 22 + 50, 4, 12);
  const far = smoothstep(16, 30, Math.hypot(x, z - 6));
  return BED + 0.4 + (n - 0.35) * 8 * far;
}

/** Branching coral: recursively forking tapered twigs, flattened into a fan. */
function coral(b: Builder, m: THREE.Material, x: number, y: number, z: number, size: number, seed: number): void {
  const r = rng(seed);
  const fan = r() * Math.PI;
  const cold = new THREE.Color(0x9a2c08), hot = new THREE.Color(0xffb02e);
  const up = new THREE.Vector3(0, 1, 0);
  const grow = (p: THREE.Vector3, dir: THREE.Vector3, len: number, w: number, level: number) => {
    const g = new THREE.CylinderGeometry(w * 0.55, w, len, 4, 1, true).translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir)).translate(p.x, p.y, p.z);
    b.add(m, g, { unlit: true, tint: cold.clone().lerp(hot, level / 4) });
    if (level >= 4) return;
    const tip = p.clone().addScaledVector(dir, len * 0.95);
    const n = level === 0 ? 4 : r() < 0.4 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n - 0.5) * (level === 0 ? 2.3 : 1.5) + (r() - 0.5) * 0.4;
      const d = new THREE.Vector3(Math.cos(fan) * Math.sin(a), Math.cos(a), Math.sin(fan) * Math.sin(a));
      d.addScaledVector(dir, 0.25).add(new THREE.Vector3((r() - 0.5) * 0.35, 0.1, (r() - 0.5) * 0.35)).normalize();
      grow(tip, d, len * (0.68 + r() * 0.2), w * 0.62, level + 1);
    }
  };
  grow(new THREE.Vector3(x, y, z), up, size * 0.27, size * 0.034, 0);
}

export const lostWater: SceneDef = {
  id: 'lostwater',
  name: 'Lost Water Sanctuary',
  blurb: 'Take a deep breath and dive into a sunken temple, to the kind of tune every good water level deserves.',
  effects: { pixels: 0, tv: 1, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(FOG, 0.0085);
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 900);

    const boxes = new BoxWorld(bed);
    boxes.waterLevel = () => 0;
    const lamps: Lamp[] = [];
    const lamp = (x: number, y: number, z: number, color: RGB, range: number) => lamps.push({ x, y, z, color, range });

    const stone = surface(paint(128, (x, y, r) => {
      const row = Math.floor(y / 32), bx = (x + (row % 2) * 32) % 64;
      const seam = y % 32 < 2 || bx < 2 ? 0.55 : 1;
      const id = valueNoise(Math.floor((x + (row % 2) * 32) / 64) * 4.3 + row * 7.7, row * 3.1, 6);
      const k = seam * (0.72 + id * 0.2 + fbm(x / 10, y / 10, 4, 3, 12.8) * 0.35 + (r() - 0.5) * 0.08);
      return [150 * k, 156 * k, 196 * k];
    }, false, 11), 4);
    const dark = surface(paint(64, (x, y, r) => {
      const k = (x % 16 < 2 ? 0.55 : 1) * (0.7 + fbm(x / 8, y / 16, 3, 4, 8) * 0.5 + (r() - 0.5) * 0.08);
      return [110 * k, 112 * k, 160 * k];
    }, false, 12), 2.4);
    const sand = surface(paint(64, (x, y, r) => {
      const k = 0.7 + fbm(x / 8, y / 8, 3, 5, 8) * 0.4 + Math.sin((y + Math.sin(x / 10.18) * 3) * 0.589) * 0.06 + (r() - 0.5) * 0.12;
      return [120 * k, 128 * k, 190 * k];
    }, false, 13), 5);
    const glow = surface(null, 1, { side: THREE.DoubleSide });
    for (const m of [stone, dark, sand]) addCaustics(m, 0x5aa8ff);
    const b = new Builder(boxes, 1.6);

    /* ---- tier 1: plinth with the inner pool shaft and the two tunnels ---- */
    const top1 = 1;
    b.box(stone, -16, BED, 5, 16, top1, 24);
    b.box(stone, -16, BED, -16, 16, top1, -5);
    for (const s of [-1, 1]) {
      const [x0, x1] = s < 0 ? [-16, -5] : [5, 16];
      b.box(stone, x0, BED, 1.7, x1, top1, 5);
      b.box(stone, x0, BED, -5, x1, top1, -1.7);
      b.box(stone, x0, -2, -1.7, x1, top1, 1.7);
      b.box(stone, x0, BED, -1.7, x1, -5.6, 1.7);
      // tunnel mouths: a carved frame and lights that show the way
      const fx = s * 16.3;
      for (const z of [-2.3, 1.7]) b.box(dark, fx - 0.5, BED, z, fx + 0.5, -1.2, z + 0.6);
      b.box(dark, fx - 0.6, -2, -2.5, fx + 0.6, -1.2, 2.5);
      for (const z of [-2, 2]) {
        b.add(glow, new THREE.OctahedronGeometry(0.3).translate(s * 17.1, -2.9, z), { unlit: true, tint: 0xffc24a });
        lamp(s * 17.4, -2.9, z, ORANGE, 9);
      }
      for (const x of [8, 13]) {
        b.add(glow, new THREE.OctahedronGeometry(0.14).translate(s * x, -2.2, 0), { unlit: true, tint: 0xffd88a });
        lamp(s * x, -2.5, 0, ORANGE, 5.5);
      }
    }
    b.box(dark, -5, BED - 1, -5, 5, -6.4, 5);
    // steps out of the pool on its back edge, low kerb around it
    for (let i = 0; i < 5; i++) b.box(dark, -1.6, -6.4, -5 + i * 0.45, 1.6, top1 - (i + 1) * 0.38, -5 + (i + 1) * 0.45);
    lamp(0, -5, 0, BLUE, 11);

    /* ---- tier 2: the chamber ---- */
    const y2 = top1, h2 = 8;
    b.box(dark, -12, y2, -12, -9.4, h2 - 0.8, 12);
    b.box(dark, 9.4, y2, -12, 12, h2 - 0.8, 12);
    b.box(dark, -9.4, y2, -12, 9.4, h2 - 0.8, -9.4);
    b.box(dark, -9.4, y2, 9.4, -1.7, h2 - 0.8, 12);
    b.box(dark, 1.7, y2, 9.4, 9.4, h2 - 0.8, 12);
    b.box(dark, -1.7, y2 + 3.6, 9.4, 1.7, h2 - 0.8, 12);
    b.box(stone, -12.5, h2 - 0.8, -12.5, 12.5, h2, 12.5);
    for (const [x, z] of [[-7, -7], [7, -7], [-7, 0], [7, 0], [-7, 7], [7, 7]]) {
      b.box(stone, x - 0.55, y2, z - 0.55, x + 0.55, h2 - 0.8, z + 0.55);
      b.box(glow, x - 0.6, y2 + 2.2, z - 0.12, x + 0.6, y2 + 3.1, z + 0.12, { unlit: true, tint: 0xffa83a, solid: false });
      lamp(x * 0.8, y2 + 2.6, z, ORANGE, 7.5);
    }
    // an altar at the back with a floating heart above the pool
    b.box(stone, -2.4, y2, -9.2, 2.4, y2 + 0.5, -7);
    b.box(dark, -0.7, y2 + 0.5, -8.7, 0.7, y2 + 1.6, -7.6);
    const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 0), new THREE.MeshBasicMaterial({ color: 0x9ad4ff }));
    scene.add(heart);
    lamp(0, 3.4, 0, BLUE, 13);

    /* ---- upper tiers (tapered, with lit slits) ---- */
    b.box(stone, -8.5, h2, -9, 8.5, 12.2, 5, { taper: 1 });
    b.box(stone, -8, 12.2, -8.5, 8, 12.8, 4.5);
    b.box(dark, -5.2, 12.8, -7, 5.2, 16.4, 2.5, { taper: 0.9 });
    b.box(stone, -5.4, 16.4, -7.2, 5.4, 17, 2.7);
    b.box(stone, -2.2, 17, -5.4, 2.2, 19, 0.6, { taper: 0.5 });
    for (let i = -3; i <= 3; i++) {
      b.box(glow, i * 2 - 0.16, h2 + 1, 4.3, i * 2 + 0.16, h2 + 3.2, 4.72, { unlit: true, tint: i % 2 ? 0xff9a3a : 0x5a6ad8, solid: false });
      if (i % 2) lamp(i * 2, h2 + 2, 6.4, ORANGE, 5.5);
    }
    for (const x of [-2.6, 0, 2.6]) b.box(glow, x - 0.2, 13.6, 1.7, x + 0.2, 15.4, 2.35, { unlit: true, tint: 0xffa040, solid: false });
    lamp(0, 14.6, 4.6, ORANGE, 8);

    /* ---- stairs: out of the lake, then up both sides of the door ---- */
    for (let i = 0; i < 12; i++) b.box(stone, -8, BED, 24 + i * 0.5, 8, top1 - (i + 1) * 0.28, 24 + (i + 1) * 0.5);
    for (const s of [-1, 1]) {
      const [x0, x1] = s < 0 ? [-7.5, -3.4] : [3.4, 7.5];
      const n = 20;
      for (let i = 0; i < n; i++) b.box(stone, x0, top1, 12 + (n - 1 - i) * 0.42, x1, top1 + ((i + 1) * (h2 - top1)) / n, 12 + (n - i) * 0.42);
      for (const x of [x0 - 0.6, x1]) b.box(dark, x, top1, 12, x + 0.6, top1 + 1, 20.8);
      b.box(dark, s * 8.1 - 0.7, top1, 22, s * 8.1 + 0.7, 3.4, 23.4, { taper: 0.25 });
      b.add(glow, new THREE.OctahedronGeometry(0.5).translate(s * 8.1, 4, 22.7), { unlit: true, tint: 0xffb648 });
      lamp(s * 8.1, 4, 22.7, ORANGE, 10);
    }
    lamp(0, 3.6, 14.2, ORANGE, 8);

    // diving slabs jutting out over the lake from the terrace
    for (const s of [-1, 1]) b.box(stone, Math.min(s * 12, s * 20), h2 - 0.5, -2, Math.max(s * 12, s * 20), h2, 2);

    /* ---- slabs standing in the lake ---- */
    const slabs: [number, number, number, number, number][] = [
      // x, z, half width, half depth, height
      [-21, 34, 6, 5, 3.6], [-31, 20, 5, 4.5, 2.2], [24, 30, 5.5, 4, 2.6], [33, 13, 4.5, 5.5, 4.4], [-29, -4, 5, 5, 5.4],
      [27, -17, 6, 4.5, 3.2], [-20, -30, 5.5, 5.5, 2.4], [8, -37, 7, 4, 4], [44, 32, 5, 5, 6], [-46, 36, 6, 6, 6.5], [-50, 4, 5, 7, 3.4], [50, -8, 6, 6, 5],
    ];
    for (const [x, z, w, d, h] of slabs) {
      b.box(dark, x - w * 0.36, BED - 1, z - d * 0.36, x + w * 0.36, h - 0.9, z + d * 0.36);
      b.box(stone, x - w, h - 1, z - d, x + w, h, z + d);
      b.box(stone, x - w * 0.72, h - 1.7, z - d * 0.72, x + w * 0.72, h - 1, z + d * 0.72);
      b.box(stone, x - w * 0.6, BED - 1, z - d * 0.6, x + w * 0.6, 0.35, z + d * 0.6);
    }
    // stepping slabs just above the water
    for (const [x, z, w] of [[-8, 37, 2.2], [4, 41, 1.8], [12, 35, 2], [-14, 43, 1.6], [17, 43, 2.4], [-36, 10, 2], [38, 1, 2.2]]) {
      b.box(stone, x - w, BED - 2, z - w, x + w, 0.3, z + w);
    }
    // starting jetty
    b.box(stone, -8.5, BED - 2, 50, 2.5, 0.35, 58);
    for (let i = 0; i < 7; i++) b.box(stone, -5, BED - 2, 50 - (i + 1) * 0.45, -1, 0.35 - (i + 1) * 0.28, 50 - i * 0.45);

    /* ---- coral ---- */
    const spots: [number, number, number][] = [
      [-13.5, 47.5, 4.2], [6.8, 47, 4.8], [-11, 33, 5], [13.5, 29, 4.6], [-19, 25, 5.5], [20, 21, 5], [19, 7, 4], [-19.5, 9, 4.4],
      [-19.5, -8, 5], [20.5, -8, 4.4], [1, 34, 3.4], [-26, 42, 6], [29, 40, 6], [38, 22, 5], [-38, 28, 5], [-8, -24, 5.5], [14, -25, 5],
      [-39, -14, 5], [40, -22, 6], [0, -50, 6], [-32, -40, 6], [31, -42, 5.5], [56, 14, 6], [-58, 20, 6], [10, 60, 5], [-24, 57, 5],
    ];
    spots.forEach(([x, z, s], i) => {
      // every other one grows on a rock that lifts it through the surface
      let y = bed(x, z);
      if (i % 2 === 0 || i < 8) {
        const t = -1.1 - (i % 3) * 0.5;
        b.add(stone, new THREE.CylinderGeometry(1.1, 2.6, t - y + 1, 6, 3).translate(x, (t + y - 1) / 2, z), { tessellate: 2 });
        boxes.add(x - 1.3, y - 1, z - 1.3, x + 1.3, t, z + 1.3);
        y = t - 0.1;
      }
      coral(b, glow, x, y, z, s, 300 + i);
      coral(b, glow, x + 0.8, y - 0.2, z + 0.5, s * 0.6, 700 + i);
      lamp(x, y + s * 0.45, z, ORANGE, 6 + s);
    });

    /* ---- lake bed ---- */
    const ground = new THREE.PlaneGeometry(170, 170, 90, 90).rotateX(-Math.PI / 2);
    const gp = ground.attributes.position;
    for (let i = 0; i < gp.count; i++) gp.setY(i, bed(gp.getX(i), gp.getZ(i)));
    ground.computeVertexNormals();
    b.add(sand, ground);

    const shade: Shade = (p, n, out) => {
      const up = n.y * 0.5 + 0.5;
      out.setRGB(0.2 + 0.2 * up, 0.22 + 0.22 * up, 0.5 + 0.34 * up);
      // pale moonlight from the front left
      const moon = Math.max(0, -n.x * 0.45 + n.y * 0.5 + n.z * 0.6);
      out.r += 0.3 * moon; out.g += 0.32 * moon; out.b += 0.5 * moon;
      const inside = Math.abs(p.x) < 9.5 && Math.abs(p.z) < 9.5 && p.y > 0.9 && p.y < h2 - 0.7;
      if (inside) out.multiplyScalar(0.4);
      if (p.y < 0) { const k = Math.exp(p.y * 0.1); out.r *= k * 0.6; out.g *= k * 1.05; out.b *= k * 1.2; }
      for (const l of lamps) addLamp(l, p, n, out);
    };
    scene.add(b.build(shade));

    const fish = [
      fishSchool({ x: 0, y: -4, z: 40, radius: 10, count: 36, color: 0xffa640, speed: 0.14 }),
      fishSchool({ x: 24, y: -3.4, z: 8, radius: 6, count: 22, color: 0x8ac8ff, speed: -0.22 }),
      fishSchool({ x: -24, y: -4, z: 12, radius: 7, count: 26, color: 0xffd070, speed: 0.2 }),
      fishSchool({ x: 0, y: -4, z: 0, radius: 2.8, count: 10, color: 0xbfe4ff, speed: 0.3 }),
    ];
    fish.forEach((f) => scene.add(f.mesh));

    const sky = streakSky({ zenith: 0x0c0648, horizon: FOG, cloud: 0x5a35e0, hot: 0xa488ff, scale: [0.35, 1.5], cover: 0.36, stars: 0.6 });
    scene.add(sky.mesh);
    const water = new Water(scene, {
      size: 900, deep: 0x0a0c50, mirror: 0xc0c8ff, glow: 0x6a8cff, caustic: 0x5aa8ff, murk: 0x0e1c6e, murkDensity: 0.036,
    }, [sky.mesh]);
    scene.add(water.group);
    snapScene(scene);

    const player = new Player(camera, {
      groundHeight: (x, z, y) => boxes.groundHeight(x, z, y),
      ceiling: (x, z, y) => boxes.ceiling(x, z, y),
      waterLevel: () => 0,
      resolve(p, r, y, h) {
        boxes.resolve(p, r, y, h);
        const d = p.length();
        if (d > BOUNDS) p.multiplyScalar(BOUNDS / d);
      },
    }, { walk: 4, sprint: 6.6, smoothSteps: true });
    player.onStep = () => footstep(ctx.audio, true);

    return {
      scene, camera, player,
      hint: 'SWIM WITH WASD  ·  SPACE UP  ·  C DIVE',
      post: { grain: 0, fringe: 0, vignette: 0.35, tv: 0, bloom: 0.5 },
      music: 'lostWater',
      debug: { world: boxes },
      enter() { player.spawn(new THREE.Vector3(-4, 0.35, 51.5), new THREE.Vector3(0, 0, 0), 0.06); },
      update(dt, t, active) {
        player.update(dt, active);
        sky.update(camera, t);
        water.update(dt, t, camera, player, ctx.audio, active);
        for (const f of fish) f.update(t);
        heart.position.set(0, 3.6 + Math.sin(t * 0.7) * 0.25, 0);
        heart.rotation.set(t * 0.3, t * 0.5, 0);
      },
    };
  },
};
