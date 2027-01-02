import * as THREE from 'three';
import { rng } from '../../core/noise';
import { Kit } from '../shared/kit';
import { skyTriangle } from '../shared/real';
import { BAY, DECK, DESK, FLOOD, RUIN, middle, walled } from './layout';
import { bay, type Stick } from './lattice';
import { card, distant, fogDome, plain, shine } from './look';

export interface Parts { objects: THREE.Object3D[]; reels: THREE.Group[]; set: THREE.Group; needle: THREE.Group; bays: { z: number; near: THREE.Object3D[]; far: THREE.Object3D[] }[] }

/** One side of the steel drawn flat: u along `across`, v up. */
function picture(lists: { steel: Stick[]; wire: Stick[]; screen: Stick[] }, across: 0 | 2, from: number, wide: number, pick: (s: Stick) => boolean, anisotropy: number): THREE.Texture {
  const W = 1024, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (const [list, colour] of [[lists.steel, '#f00'], [lists.wire, '#0d0'], [lists.screen, '#00b']] as const) {
    g.strokeStyle = colour;
    for (const s of list) {
      if (!pick(s)) continue;
      g.lineWidth = Math.max(1.3, (s[6] * 2.3 * W) / wide); g.beginPath();
      g.moveTo(((s[across] - from) / wide) * W, H - (s[1] / BAY.tile) * H); g.lineTo(((s[across + 3] - from) / wide) * W, H - (s[4] / BAY.tile) * H); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = anisotropy;
  return t;
}

export function buildStation(steel: Kit, kit: Kit, hand: Kit, renderer: THREE.WebGLRenderer): Parts {
  const objects: THREE.Object3D[] = ['block', 'root', 'cabin', 'ruin', 'desk'].map((n) => kit.part(n)), bays: Parts['bays'] = [], top = BAY.foot + BAY.tile * BAY.rows, dice = rng(19);
  const lists = bay(), sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy()), mid = (s: Stick, a: 0 | 2) => (s[a] + s[a + 3]) / 2;
  const sheets = [[-0.6, (x: number) => x < 2.5], [12.5, (x: number) => x > 7 && x < 18], [23, (x: number) => x > 22.5]].map(([x, at]) => ({ x: x as number, map: picture(lists, 2, -15.5, 31, (s) => (at as (x: number) => boolean)(mid(s, 0)) && (Math.abs(s[2] - s[5]) + Math.abs(s[1] - s[4]) > 0.3), sharp) }));
  const cross = picture(lists, 0, -3, 27, (s) => Math.abs(Math.abs(mid(s, 2)) - 5) < 0.6 && s[6] !== 0.032 && s[6] !== 0.028, sharp);
  const long = sheets.map((s) => card(s.map, 0.42)), across = card(cross, 0);
  const flat = (w: number, rows: number, material: THREE.Material, turn: number, x: number, z: number) => {
    const h = BAY.tile * rows, g = new THREE.PlaneGeometry(w, h), uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * rows);
    const m = new THREE.Mesh(g, material); m.rotation.y = turn; m.position.set(x, top - h / 2, z); m.renderOrder = 2; return m;
  };
  for (let i = 0; i < BAY.n; i++) {
    const z = middle(i), rows = i ? BAY.rows : BAY.rows - 1, near: THREE.Object3D[] = [], far: THREE.Object3D[] = [];
    for (let k = 0; k < rows; k++) { const t = steel.part('tile'); t.position.set(0, top - BAY.tile * (k + 1), z); near.push(t); }
    // rotated so that u runs towards +z
    sheets.forEach((s, k) => far.push(flat(31, rows, long[k], -Math.PI / 2, s.x, z)));
    for (const e of [-5, 5]) far.push(flat(27, rows, across, 0, 10.5, z + e));
    const crown = kit.part('crown'); crown.position.set(0, top, z); objects.push(crown);
    if (i) { const p = kit.part(walled(i) ? 'walled' : 'open'); p.position.z = z; objects.push(p); }
    objects.push(...near, ...far); bays.push({ z, near, far });
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2), plain), sky = new THREE.Mesh(skyTriangle(), fogDome);
  sky.frustumCulled = false; sky.renderOrder = -10; objects.push(ground, sky);

  // floodlights, and the small lamps that only wake later
  const at: number[] = [], lamp: number[] = [], add = (x: number, y: number, z: number, size: number, id: number, kind: number) => { at.push(x, y, z); lamp.push(size, id, kind); };
  for (let i = 0; i < FLOOD.n; i++) {
    const z = FLOOD.z - i * FLOOD.step, f = kit.part('flood'); f.position.set(FLOOD.x, FLOOD.y, z); objects.push(f);
    add(FLOOD.x, FLOOD.y, z + 1, 34, i, 0); for (const s of [-1, 1]) add(FLOOD.x + s, FLOOD.y, z + 0.1, 3.6, i, 0.4);
  }
  for (let i = 0; i < BAY.n; i++) for (let l = 0; l < 15; l++) { const y = BAY.foot + (l + 1) * BAY.level; if (i === 0 && y < 45) continue; add(1.6, y, middle(i) + (l % 2 ? 5 : -5), 0.9, dice(), 1); if (l % 3 === 1) add(1.6, y, middle(i) + (l % 2 ? -5 : 5), 0.7, dice(), 1); }
  const quads = (a: number[], b: number[], m: THREE.Material) => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.instanceCount = a.length / 3; g.setIndex(q.index); g.setAttribute('position', q.getAttribute('position')); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(a), 3)); g.setAttribute('aLamp', new THREE.InstancedBufferAttribute(new Float32Array(b), 3)); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; return o; };
  objects.push(quads(at, lamp, shine));
  // and the ones across the plain: the first is in front of the desk
  const away: number[] = [-1900, 26, -40], when: number[] = [0, 0.3, 1];
  for (let i = 0; i < 26; i++) { const a = -Math.PI / 2 + (dice() - 0.5) * 2.3, r = 1900; away.push(Math.sin(a) * r, 14 + dice() * 26, -Math.cos(a) * r); when.push(6 + 11 * dice() ** 0.7, dice(), 0.3 + 0.45 * dice()); }
  objects.push(quads(away, when, distant));

  // stones and stumps on the slabs, thicker near the ruin and under the wall
  const clear = (x: number, z: number) => !(x > RUIN.x0 - 1 && x < RUIN.x1 + 1 && z > RUIN.z0 - 1 && z < RUIN.z1 + 4) && !(x > -6 && x < 28 && z < 4) && Math.hypot(x + 40, z - 39) > 9;
  for (let i = 0; i < 150; i++) {
    const near = dice(), x = near < 0.4 ? -10 - dice() * 14 : near < 0.7 ? -95 + dice() * 60 : -150 + dice() * 140, z = near < 0.4 ? 6 - dice() * 220 : near < 0.7 ? -80 + dice() * 60 : 60 - dice() * 260; if (!clear(x, z)) continue;
    const stump = dice() < 0.24, o = kit.part(`${stump ? 'stump' : 'rubble'}${i % 3}`), s = stump ? 0.8 + dice() * 0.9 : 0.25 + dice() ** 3 * 1.7; o.position.set(x, 0, z); o.rotation.y = dice() * 6.3; o.scale.setScalar(s); objects.push(o);
  }
  // the few dark ones in the opening picture
  for (const [x, z, s, n] of [[-46, -18, 1.6, 'stump0'], [-52, -40, 1.5, 'stump1'], [-50.5, -42, 1.2, 'stump2'], [-16, 2, 1.1, 'rubble1'], [-12, 4, 0.8, 'rubble0'], [-7, 2.5, 1.5, 'rubble2']] as const) { const o = kit.part(n); o.position.set(x, 0, z); o.rotation.y = x; o.scale.setScalar(s); objects.push(o); }

  const reels = [0, 1, 2, 3].map((i) => { const r = kit.part('reel'); r.rotation.order = 'ZXY'; r.rotation.z = 0.22; r.position.set(DESK[0] + 0.6, DECK + 1.17, -9.12 - i * 0.585); objects.push(r); return r; });
  const set = new THREE.Group(), needle = hand.part('needle'); needle.position.set(-0.024, -0.006, 0.0378); set.add(hand.part('radio'), hand.part('hand'), needle);
  set.traverse((o) => { o.frustumCulled = false; });
  return { objects, reels, set, needle, bays };
}
