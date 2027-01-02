import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BoxWorld } from '../../core/boxWorld';
import { Player } from '../../core/player';
import { snapScene } from '../../core/retro';
import { fbm, rng, smoothstep, valueNoise } from '../../core/noise';
import { footstep } from '../../audio/sfx';
import { Builder, addLamp, beam, paint, surface, type Lamp, type RGB, type Shade } from '../shared/build';
import { streakSky } from '../shared/sky';
import { Water, addCaustics, fishSchool } from '../shared/water';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Afterlife Resort: a flooded avenue of two-storey arcades under a burning
 * violet sky. The canal (z 24 → -60) opens into a round lagoon with a palm
 * island. Water is at y = 0; walkways sit just above it, so any edge can be
 * climbed out on.
 */

const FOG = 0x6a3590;
/** Half width of the canal, and the arcade / outer wall behind its edge. */
const EDGE = 6.2, ARCADE = 7, WALL = 12.6;
const NEAR = 30, DOCK = 23, FAR = -60, END = -112;
const FLOOR = -5.5, LAGOON_FLOOR = -8, DECK = 0.38;
const LAGOON = 27;
const ISLAND = { x: 0, z: -86, r: 9 };
const BAY = 6;

const CYAN: RGB = [0.1, 0.95, 1.25], PINK: RGB = [1.35, 0.2, 1.1], WARM: RGB = [1.2, 0.6, 0.35];

/** Wall panel with a round-headed opening, in the XY plane, extruded along +z. */
function archPanel(width: number, height: number, r: number, spring: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(-r, 0);
  s.lineTo(-r, spring);
  s.absarc(0, spring, r, Math.PI, 0, true);
  s.lineTo(r, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(width / 2, height);
  s.lineTo(-width / 2, height);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 });
}

/** A filled round-headed niche, facing +z. */
function archFill(r: number, spring: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-r, 0);
  s.lineTo(-r, spring);
  s.absarc(0, spring, r, Math.PI, 0, true);
  s.lineTo(r, 0);
  s.closePath();
  return new THREE.ShapeGeometry(s, 10);
}

/** Curved trunk and drooping fronds. Returns the two geometries in world space. */
function palm(x: number, y: number, z: number, h: number, seed: number): { trunk: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  const r = rng(seed);
  const lean = r() * Math.PI * 2, bend = 0.8 + r() * 1.4;
  const at = (t: number) => new THREE.Vector3(x + Math.cos(lean) * bend * t * t, y + h * t, z + Math.sin(lean) * bend * t * t);
  const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.35, 0.7, 1].map(at)), 8, 0.2, 6);
  const top = at(1);
  const fronds: THREE.BufferGeometry[] = [];
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.4;
    const len = 2.8 + r() * 1.1, rise = 0.5 + r() * 0.9;
    const g = new THREE.PlaneGeometry(1.25, len, 2, 6);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) / len + 0.5, side = p.getX(k);
      // arch up, then droop; the two halves of the leaf fold down like a roof
      p.setXYZ(k, side, rise * Math.sin(t * 2.2) - t * t * 2.4 - Math.abs(side) * 0.5, t * len);
    }
    g.computeVertexNormals();
    fronds.push(g.rotateY(a).translate(top.x, top.y, top.z));
  }
  return { trunk, leaves: mergeGeometries(fronds) };
}

function materials() {
  const plaster = surface(paint(128, (x, y, r) => {
    const n = fbm(x / 16, y / 16, 4, 5, 8);
    const block = y % 32 < 1 || (x + (Math.floor(y / 32) % 2) * 32) % 64 < 1 ? 0.8 : 1;
    const stain = 1 - smoothstep(0.5, 0.85, valueNoise(x / 8, y / 42, 9, 16)) * 0.22;
    const k = (0.78 + n * 0.42 + (r() - 0.5) * 0.06) * block * stain;
    return [236 * k, 176 * k, 178 * k];
  }, false, 3), 4);
  const tile = surface(paint(64, (x, y, r) => {
    const g = x % 16 === 0 || y % 16 === 0;
    const id = valueNoise(Math.floor(x / 16) * 3.7, Math.floor(y / 16) * 5.1, 4);
    const k = g ? 0.55 : 0.8 + id * 0.35 + (r() - 0.5) * 0.05;
    return [130 * k, 190 * k, 225 * k];
  }, false, 5), 2);
  const checker = surface(paint(64, (x, y, r) => {
    const a = (Math.floor(x / 32) + Math.floor(y / 32)) % 2;
    const k = 0.9 + (r() - 0.5) * 0.08 + fbm(x / 8, y / 8, 3, 2, 8) * 0.15 - (x % 32 === 0 || y % 32 === 0 ? 0.25 : 0);
    return a ? [232 * k, 200 * k, 222 * k] : [112 * k, 84 * k, 160 * k];
  }, false, 6), 2);
  const blue = surface(paint(32, (x, y, r) => {
    const k = 0.75 + fbm(x / 4, y / 8, 3, 8, 4) * 0.5 + (r() - 0.5) * 0.08;
    return [44 * k, 74 * k, 235 * k];
  }, false, 7), 1.5);
  const bark = surface(paint(32, (x, y, r) => {
    const k = (y % 8 < 2 ? 0.6 : 1) * (0.8 + (r() - 0.5) * 0.3) * (1 - (x % 11 === 0 ? 0.2 : 0));
    return [140 * k, 98 * k, 92 * k];
  }, false, 8), 1);
  const leaf = surface(paint(64, (x, y, r) => {
    // a feathered leaf: slanted fingers either side of a midrib
    const c = Math.abs(x - 31.5), t = y / 64;
    const finger = (y + Math.floor(c * 0.8)) % 6 < 4;
    const width = 30 * Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) ** 0.6;
    const on = c < 1.5 || (finger && c < width);
    const k = 0.8 + (r() - 0.5) * 0.3 + (c < 1.5 ? 0.3 : 0);
    return [58 * k, 120 * k, 104 * k, on ? 255 : 0];
  }, false, 9), 1, { side: THREE.DoubleSide, alphaTest: 0.5 });
  const plain = surface(null, 1);
  const glow = surface(null, 1, { side: THREE.DoubleSide });
  for (const m of [plaster, tile, checker, blue, plain]) addCaustics(m, 0x88d8ff);
  return { plaster, tile, checker, blue, bark, leaf, plain, glow };
}

export const afterlife: SceneDef = {
  id: 'afterlife',
  name: 'Afterlife Resort',
  blurb: 'Dive right into a lavish pool while you listen to some 80s vaporwave tunes.',
  effects: { pixels: 0, tv: 2, sfx: 0.7 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(FOG, 0.0085);
    const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.08, 900);

    const world = new BoxWorld((_x, z) => (z > FAR ? FLOOR : LAGOON_FLOOR));
    world.waterLevel = () => 0;
    const m = materials();
    const b = new Builder(world, 1.6);
    const lamps: Lamp[] = [];
    const lamp = (x: number, y: number, z: number, color: RGB, range: number) => lamps.push({ x, y, z, color, range });

    /* ---- canal: floor, walkways, starting dock ---- */
    b.box(m.tile, -EDGE, FLOOR - 0.5, FAR, EDGE, FLOOR, DOCK, { solid: false });
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -WALL : EDGE, x1 = s < 0 ? -EDGE : WALL;
      b.box(m.tile, x0, FLOOR, FAR, x1, DECK - 0.12, DOCK, { solid: false });
      b.box(m.checker, x0, DECK - 0.12, FAR, x1, DECK, DOCK, { solid: false });
      world.add(x0, FLOOR - 1, FAR, x1, DECK, DOCK);
    }
    b.box(m.tile, -WALL, FLOOR, DOCK, WALL, DECK - 0.12, NEAR, { solid: false });
    b.box(m.checker, -WALL, DECK - 0.12, DOCK, WALL, DECK, NEAR, { solid: false });
    world.add(-WALL, FLOOR - 1, DOCK, WALL, DECK, NEAR);
    // steps from the dock down into the water
    for (let i = 0; i < 8; i++) b.box(m.checker, -2.6, FLOOR, DOCK - (i + 1) * 0.4, 2.6, DECK - (i + 1) * 0.3, DOCK - i * 0.4);

    /* ---- arcades ---- */
    const lower = archPanel(BAY, 7, 2.1, 3.3, 1);
    const upper = archPanel(BAY / 2, 5, 1.0, 2.3, 0.8);
    const niche = archFill(1.15, 2.1);
    let bay = 0;
    for (let z = DOCK - BAY / 2; z > FAR; z -= BAY, bay++) {
      for (const s of [-1, 1]) {
        // panels are modelled facing +z; turn them to run along z on either side
        const place = (g: THREE.BufferGeometry, x: number, y: number, zz: number) =>
          g.clone().rotateY(s * Math.PI / 2).translate(s * x, y, zz);
        b.add(m.plaster, place(lower, ARCADE, DECK, z), { tessellate: 1.6 });
        for (const dz of [-BAY / 4, BAY / 4]) b.add(m.plaster, place(upper, ARCADE, 7.98, z + dz), { tessellate: 1.8 });
        for (const e of [-1, 1]) {
          const a = z + e * 2.1, c = z + e * (BAY / 2);
          world.add(s < 0 ? -ARCADE - 1 : ARCADE, FLOOR, Math.min(a, c), s < 0 ? -ARCADE : ARCADE + 1, 7, Math.max(a, c));
        }
        // pier base and blue brackets on the beams
        b.box(m.plaster, s * (ARCADE + 0.5) - 0.65, DECK, z + BAY / 2 - 1.05, s * (ARCADE + 0.5) + 0.65, DECK + 0.5, z + BAY / 2 + 1.05, { solid: false });
        for (const y of [7.1, 12.7]) b.box(m.blue, s * 6.45 - 0.5, y - 0.55, z + BAY / 2 - 0.22, s * 6.45 + 0.5, y + 0.05, z + BAY / 2 + 0.22, { solid: false });

        // glowing niches in the back wall, alternating colours per side
        const col = (bay + (s > 0 ? 1 : 0)) % 3 === 0 ? PINK : s < 0 ? CYAN : PINK;
        const hex = col === CYAN ? 0x4af4ff : 0xff5be6;
        if ((bay + (s > 0 ? 1 : 0)) % 2 === 0) {
          b.add(m.glow, niche.clone().rotateY(-s * Math.PI / 2).translate(s * (WALL - 0.03), DECK + 0.5, z), { unlit: true, tint: hex });
          lamp(s * (WALL - 1.3), 2.2, z, col, 8.5);
          lamp(s * (ARCADE - 1), 1, z, col.map((v) => v * 0.5) as unknown as RGB, 6);
        }
        if (bay % 2 === 1) lamp(s * 10.5, 10.4, z, s < 0 ? PINK : WARM, 7.5);

        // sunken doorways and lights along the canal walls
        if (bay % 2 === 0) {
          b.add(m.glow, niche.clone().rotateY(-s * Math.PI / 2).translate(s * (EDGE - 0.02), FLOOR + 0.3, z), { unlit: true, tint: 0x12245e });
          b.add(m.glow, new THREE.IcosahedronGeometry(0.22, 1).translate(s * (EDGE - 0.6), FLOOR + 0.35, z + 2), { unlit: true, tint: 0xc8ffff });
          lamp(s * (EDGE - 0.9), FLOOR + 0.9, z + 2, CYAN, 7);
        }
        // sun loungers under the arches
        if (bay % 3 === 1) {
          const lx = s * 10.6;
          b.box(m.plain, lx - 0.95, DECK + 0.28, z - 0.38, lx + 0.55, DECK + 0.4, z + 0.38, { tint: 0xf4e4f4 });
          b.add(m.plain, beam(lx + s * 0.5, DECK + 0.34, z, lx + s * 1.15, DECK + 0.95, z, 0.76, 0.1), { tint: 0xf4e4f4 });
          for (const [ox, oz] of [[-0.8, -0.3], [-0.8, 0.3], [0.4, -0.3], [0.4, 0.3]]) b.box(m.plain, lx + ox - 0.04, DECK, z + oz - 0.04, lx + ox + 0.04, DECK + 0.3, z + oz + 0.04, { tint: 0x8890c8, solid: false });
        }
      }
    }
    for (const s of [-1, 1]) {
      const x = (a: number, c: number): [number, number] => (s < 0 ? [-c, -a] : [a, c]);
      const [w0, w1] = x(WALL, WALL + 1);
      b.box(m.plaster, w0, FLOOR, FAR, w1, 13, NEAR);
      const [g0, g1] = x(ARCADE, WALL);
      b.box(m.plaster, g0, 7.38, FAR, g1, 7.98, DOCK);
      const [c0, c1] = x(ARCADE - 0.2, ARCADE + 1);
      b.box(m.plaster, c0, 12.9, FAR, c1, 13.5, DOCK, { solid: false });
      // the long blue beams that run to the vanishing point
      for (const y of [7.1, 12.7]) {
        const [b0, b1] = x(6.1, 6.8);
        b.box(m.blue, b0, y, FAR, b1, y + 0.55, DOCK, { solid: false });
      }
    }

    // wall behind the dock, with a lit closed gate
    b.box(m.plaster, -WALL - 1, FLOOR, NEAR, WALL + 1, 13, NEAR + 1);
    b.add(m.glow, archFill(2.2, 3.4).rotateY(Math.PI).translate(0, DECK, NEAR - 0.04), { unlit: true, tint: 0xff9a6a });
    lamp(0, 3, NEAR - 1.5, WARM, 11);

    /* ---- lagoon ---- */
    b.box(m.tile, -LAGOON, LAGOON_FLOOR - 0.5, END, LAGOON, LAGOON_FLOOR, FAR, { solid: false });
    b.box(m.tile, -EDGE, LAGOON_FLOOR, FAR - 0.02, EDGE, FLOOR, FAR + 0.4);
    const rim = 2.4;
    for (const s of [-1, 1]) {
      const [x0, x1] = s < 0 ? [-LAGOON, -LAGOON + rim] : [LAGOON - rim, LAGOON];
      b.box(m.checker, x0, LAGOON_FLOOR, END, x1, DECK, FAR);
      const [w0, w1] = s < 0 ? [-LAGOON - 1, -LAGOON] : [LAGOON, LAGOON + 1];
      b.box(m.plaster, w0, LAGOON_FLOOR, END, w1, 8, FAR);
      const [f0, f1] = s < 0 ? [-LAGOON, -EDGE] : [EDGE, LAGOON];
      b.box(m.plaster, f0, LAGOON_FLOOR, FAR, f1, s < 0 ? -0.1 : -0.1, FAR + 0.5, { solid: false });
      // front wall either side of the avenue; the walkways run through to the lagoon rim
      const [p0, p1] = s < 0 ? [-LAGOON, -WALL] : [WALL, LAGOON];
      b.box(m.plaster, p0, LAGOON_FLOOR, FAR, p1, 13, FAR + 1);
      b.box(m.checker, f0, LAGOON_FLOOR, FAR - rim, f1, DECK, FAR);
      for (let z = FAR - 9; z > END + 4; z -= 9) {
        b.add(m.glow, niche.clone().scale(1.4, 1.4, 1).rotateY(-s * Math.PI / 2).translate(s * (LAGOON - 0.03), DECK + 0.5, z), { unlit: true, tint: s < 0 ? 0xff5be6 : 0x4af4ff });
        lamp(s * (LAGOON - 1.6), 2.5, z, s < 0 ? PINK : CYAN, 11);
      }
      b.box(m.blue, Math.min(s * (LAGOON - 0.7), s * LAGOON), 7.4, END, Math.max(s * (LAGOON - 0.7), s * LAGOON), 8, FAR, { solid: false });
    }
    b.box(m.checker, -LAGOON, LAGOON_FLOOR, END, LAGOON, DECK, END + rim);
    b.box(m.plaster, -LAGOON - 1, LAGOON_FLOOR, END - 1, LAGOON + 1, 8, END);

    // the gate at the end of the avenue's view
    const gate = archPanel(13, 15, 3.4, 7, 2.4);
    b.add(m.plaster, gate.translate(0, DECK, END + 0.1), { tessellate: 2 });
    for (const s of [-1, 1]) world.add(s < 0 ? -6.5 : 3.4, LAGOON_FLOOR, END, s < 0 ? -3.4 : 6.5, 15, END + 2.5);
    b.add(m.glow, archFill(3.4, 7).translate(0, DECK, END + 0.15), { unlit: true, tint: 0xffa07a });
    lamp(0, 5, END + 4.5, WARM, 22);

    // stepped round island
    for (let i = 0; i < 4; i++) {
      const r = ISLAND.r - i * 1.5, top = DECK + i * 0.42;
      b.add(i % 2 ? m.plaster : m.checker, new THREE.CylinderGeometry(r, r + (i ? 0 : 1.5), top - LAGOON_FLOOR, 20, 5).translate(ISLAND.x, (top + LAGOON_FLOOR) / 2, ISLAND.z), { tessellate: 2 });
      // rows of boxes approximate each disc
      for (let k = -5; k < 5; k++) {
        const z0 = (k / 5) * r, z1 = ((k + 1) / 5) * r, half = Math.sqrt(Math.max(0, r * r - ((z0 + z1) / 2) ** 2));
        world.add(ISLAND.x - half, LAGOON_FLOOR, ISLAND.z + z0, ISLAND.x + half, top, ISLAND.z + z1);
      }
    }
    const crown = DECK + 3 * 0.42;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2; // gaps face the avenue and the gate
      const x = ISLAND.x + Math.cos(a) * 3.2, z = ISLAND.z + Math.sin(a) * 3.2;
      b.add(m.plaster, new THREE.CylinderGeometry(0.26, 0.32, 4.4, 8, 4).translate(x, crown + 2.2, z));
      world.add(x - 0.28, crown, z - 0.28, x + 0.28, crown + 4.4, z + 0.28);
    }
    b.add(m.blue, new THREE.TorusGeometry(3.2, 0.3, 4, 24).rotateX(Math.PI / 2).translate(ISLAND.x, crown + 4.6, ISLAND.z));
    lamp(ISLAND.x, crown + 2, ISLAND.z, CYAN, 12);
    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.75), new THREE.MeshBasicMaterial({ color: 0xb8fbff }));
    scene.add(heart);

    /* ---- palms ---- */
    const palms: [number, number, number, number][] = [
      [-6.5, DECK, -82, 8], [6.7, DECK, -84, 9.5], [5.6, DECK, -91.5, 7.5], [-5.4, DECK, -92, 10], [2.2, DECK, -93.6, 11],
      [-11.6, DECK, -61.9, 9], [11.8, DECK, -61.9, 10.5], [-18, DECK, -61.2, 8], [19, DECK, -61.2, 9],
      [-25.6, DECK, -76, 10], [25.6, DECK, -82, 9], [-25.6, DECK, -97, 11], [25.7, DECK, -102, 10],
      [-10, DECK, -110.8, 13], [10.5, DECK, -110.8, 12], [-10.4, DECK, 27.6, 6], [10.4, DECK, 27.4, 6],
    ];
    palms.forEach(([x, y, z, h], i) => {
      const p = palm(x, y, z, h, 100 + i);
      b.add(m.bark, p.trunk);
      b.add(m.leaf, p.leaves, { keepUV: true });
      world.add(x - 0.2, y - 1, z - 0.2, x + 0.2, y + h, z + 0.2);
    });

    /* ---- light ---- */
    const shade: Shade = (p, n, out) => {
      const depth = Math.max(0, -p.y);
      const up = n.y * 0.5 + 0.5;
      // violet ambient, pink from the sky, orange from the end of the avenue
      out.setRGB(0.46 + 0.24 * up, 0.3 + 0.18 * up, 0.52 + 0.22 * up);
      const west = Math.max(0, -n.z * 0.7 + n.y * 0.35);
      out.r += 0.62 * west; out.g += 0.28 * west; out.b += 0.3 * west;
      // deeper in the arcades it gets dark between the lamps
      if (Math.abs(p.x) > ARCADE + 1 && p.z > FAR + 0.5 && p.y < 7.4) out.multiplyScalar(0.62);
      if (depth > 0) { const k = Math.exp(-depth * 0.13); out.r *= k * 0.55; out.g *= k * 1.05; out.b *= k * 1.25; }
      for (const l of lamps) addLamp(l, p, n, out);
    };
    scene.add(b.build(shade));

    /* ---- floating rings ---- */
    const rings = [[-2.8, 12, 0xff6ad0], [3.4, -8, 0x6af0ff], [-3.6, -34, 0xffc06a], [11, -74, 0xff6ad0]].map(([x, z, c], i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.22, 7, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(0.8) }));
      ring.rotation.x = Math.PI / 2;
      scene.add(ring);
      return { ring, x, z, i };
    });

    const fish = [
      fishSchool({ x: 0, y: -3, z: 0, radius: 3.6, count: 14, color: 0xffa050 }),
      fishSchool({ x: 0, y: -3.4, z: -40, radius: 4, count: 16, color: 0xff70c8, speed: -0.2 }),
      fishSchool({ x: 0, y: -4, z: -86, radius: 14, count: 34, color: 0x9af4ff, speed: 0.12 }),
    ];
    fish.forEach((f) => scene.add(f.mesh));

    const sky = streakSky({ zenith: 0x2a1260, horizon: FOG, cloud: 0xc8408c, hot: 0xffa468, scale: [1.5, 0.55], cover: 0.27, stars: 0.5 });
    scene.add(sky.mesh);
    const water = new Water(scene, {
      size: 190, deep: 0x1c1468, mirror: 0xd8c8ff, glow: 0xc89aff, caustic: 0x9adcff, murk: 0x1c2f86, murkDensity: 0.034,
    }, [sky.mesh]);
    water.group.position.z = -40;
    scene.add(water.group);
    snapScene(scene);

    const player = new Player(camera, world, { walk: 4, sprint: 6.6, smoothSteps: true });
    player.onStep = () => footstep(ctx.audio, true);

    return {
      scene, camera, player,
      hint: 'SWIM WITH WASD  ·  SPACE UP  ·  C DIVE',
      post: { grain: 0, fringe: 0, vignette: 0.35, tv: 0, bloom: 0.55 },
      music: 'afterlife',
      debug: { world },
      enter() { player.spawn(new THREE.Vector3(0, DECK, DOCK + 1.4), new THREE.Vector3(0, 0, -60), 0.06); },
      update(dt, t, active) {
        player.update(dt, active);
        sky.update(camera, t);
        water.update(dt, t, camera, player, ctx.audio, active);
        for (const f of fish) f.update(t);
        for (const { ring, x, z, i } of rings) {
          ring.position.set(x + Math.sin(t * 0.11 + i) * 1.1, 0.05 + Math.sin(t * 1.1 + i * 2) * 0.05, z + Math.cos(t * 0.09 + i * 3) * 2);
          ring.rotation.z = t * 0.1 + i;
        }
        heart.position.set(ISLAND.x, crown + 2.1 + Math.sin(t * 0.8) * 0.2, ISLAND.z);
        heart.rotation.y = t * 0.6;
      },
    };
  },
};
