import { BoxWorld } from '../../core/boxWorld';
import { BAY, BLOCK, CABIN, DECK, DECKS, DESK, INNER, OUTER, PIER, RAILS, ROOF, RUINS, middle, steps, walled, type Box } from './layout';

/** Where you can stand, all of it boxes. Railings are thin and a little higher than they look, so nobody hops over one. */
export class StationWorld extends BoxWorld {
  constructor() {
    super(() => 0);
    const put = (b: Box) => this.add(...b), wall = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => this.add(Math.min(x0, x1) - 0.04, y0, Math.min(z0, z1) - 0.04, Math.max(x0, x1) + 0.04, y1, Math.max(z0, z1) + 0.04);
    BLOCK.forEach(put); DECKS.forEach(put); RUINS.forEach(put); put(DESK);
    const s = steps(), I = INNER; s.outer.forEach(put); s.inner.forEach(put);
    for (const [x0, z0, x1, z1, y] of RAILS) wall(x0, z0, x1, z1, y, y + 1.7);
    s.outer.forEach((b) => { wall(b[0], OUTER.z1, b[3], OUTER.z1, b[4] - 0.3, b[4] + 1.7); });
    // the flights: nets at both sides and between
    for (const z of [I.z0, I.zm, I.z1]) wall(I.x0, z, I.x1, z, ROOF, DECK);
    wall(I.east, I.z0, I.east, I.z1, ROOF + 2.5, DECK + 1.7); for (const z of [I.z0, I.z1]) { wall(I.x1, z, I.east, z, ROOF + 2.5, DECK); wall(I.west, z, I.x0, z, 17.5, 20.2); } wall(I.west, I.z0, I.west, I.z1, 17.5, 20.2);
    // legs of the tower, where you could walk into them
    for (const [x, z] of [[0.5, -2.2], [23.5, -2.2], [0.5, -28.8], [23.5, -28.8]]) this.add(x - 0.8, ROOF, z - 0.8, x + 0.8, ROOF + 3, z + 0.8);
    for (const [x, z] of [[4.5, -24], [18.5, -24]]) this.add(x - 0.6, DECK, z - 0.6, x + 0.6, DECK + 3, z + 0.6);
    put([22.5, ROOF, -16, 25.5, ROOF + 2.3, -12.5]); put([23, ROOF, -9, 24.6, ROOF + 1.2, -6.5]); put([18, ROOF, -28, 21, ROOF + 0.9, -26.4]);
    // the cabin: floor, walls, a door, cabinets
    const C = CABIN, lid = C.top; put([C.x0, DECK - 0.4, C.z0, C.x1, DECK, C.z1]);
    put([C.x0 - 0.1, DECK, C.z0, C.x0 + 0.25, lid, C.z1]); put([C.x0, DECK, C.z1 - 0.25, C.x1, lid, C.z1 + 0.1]); put([C.x0, DECK, C.z0 - 0.1, C.door[0], lid, C.z0 + 0.25]); put([C.door[1], DECK, C.z0 - 0.1, C.x1, lid, C.z0 + 0.25]); put([C.door[0], DECK + 2.3, C.z0 - 0.1, C.door[1], lid, C.z0 + 0.25]); put([C.wall, DECK, C.z0, C.wall + 0.3, lid, C.z1]); put([C.x0, lid, C.z0, C.x1, lid + 0.3, C.z1]);
    put([-7.5, DECK, C.z1 - 1.1, 0.6, DECK + 2.1, C.z1]); put([4, DECK, C.z1 - 1.3, 7.6, DECK + 0.8, C.z1]); put([6.2, DECK, -14.6, 8.8, DECK + 1.9, -14]); put([-11.25, DECK, -10.65, -10.65, DECK + 0.95, -9.95]);
    // under the wall, bay by bay
    const P = PIER, foot = BAY.foot;
    for (let i = 1; i < BAY.n; i++) {
      const z = middle(i); put([P.x0, P.low, z - 15.5, P.x1, foot, z + 15.5]); for (const e of [-P.at, P.at]) put([P.x0 - 1.6, 0, z + e - P.half, P.x1, P.low, z + e + P.half]);
      if (walled(i)) { put([0.9, 0, z - 7.5, 1.5, P.low, z + 7.5]); put([1.1, 0, z + 10.5, 1.6, P.low, z + 15.5]); } else put([0.9, 0, z + 10.6, 1.4, 4.2, z + 15.5]);
    }
    put([-3, 0, -19.4, 0, 10, -17.2]);
    put([-60.5, 0, -62.2, -58.3, 0.83, -60.9]); put([-72.6, 0, -63, -71.4, 0.8, -61.8]); put([-72.5, 0, -63.5, -69.4, 2.2, -58.6]);
    // the end of the world: the plain goes on, but not for you
    const far = 330; put([-far - 2, -1, -far * 2, -far, 99, far]); put([far * 0.5, -1, -far * 2, far * 0.5 + 2, 99, far]); put([-far, -1, 190, far, 99, 192]); put([-far, -1, -far * 2 - 2, far, 99, -far * 2]);
  }
}
