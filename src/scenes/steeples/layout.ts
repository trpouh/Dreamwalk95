/** A Thousand Steeples: the ridges you walk and the towers they lead to. Metres; the first view looks along -z. */

/** The streets, far below. */
export const STREET = -64;

/** A walkway along x or z. `y1` differs from `y0` where it climbs in steps. */
export interface Ridge { axis: 'x' | 'z'; at: number; from: number; to: number; y0: number; y1: number; w: number; /** What carries it. */ body: 'roof' | 'arches' }
const r = (axis: 'x' | 'z', at: number, from: number, to: number, y0: number, w: number, body: Ridge['body'], y1 = y0): Ridge => ({ axis, at, from, to, y0, y1, w, body });

export const RIDGES: readonly Ridge[] = [
  // the wall between the two spires, and the ridge that meets it
  r('x', 0, -3.6, 3.6, 0, 1.9, 'arches'),
  r('z', 0, 1, 49.2, 0, 2.1, 'roof'),
  // west, up a flight of steps
  r('x', 56, -30, -6.8, 0, 2.0, 'roof'),
  r('x', 56, -42, -30, 6, 2.0, 'arches', 0),
  r('x', 56, -60.2, -42, 6, 2.0, 'arches'),
  // from there towards the front, over what is left of a gallery
  r('z', -67, 31, 49.2, 6, 1.8, 'arches'),
  r('z', -67, 12.5, 29.3, 6, 1.8, 'arches'),
  r('z', -67, -4.5, 10.8, 6, 1.8, 'arches'),
  r('z', -67, -20.2, -6.2, 6, 1.8, 'arches'),
  // east, down a flying buttress
  r('x', 56, 6.8, 22, 0, 1.6, 'arches'),
  r('x', 56, 22, 32, 0, 1.6, 'arches', -5),
  r('x', 56, 32, 58.2, -5, 1.6, 'arches'),
  // back along the nave
  r('z', 0, 62.8, 120.2, 0, 2.8, 'roof'),
];

/** Bell towers: open below, a spire above. `open` lists the sides a ridge arrives at. Pitch is the bell's note (MIDI). */
export interface Tower { x: number; y: number; z: number; open: string; note: number; height: number }
export const TOWERS: readonly Tower[] = [
  { x: 0, y: 0, z: 56, open: 'nswe', note: 53, height: 40 },
  { x: -67, y: 6, z: 56, open: 'en', note: 56, height: 34 },
  { x: -67, y: 6, z: -27, open: 's', note: 60, height: 32 },
  { x: 65, y: -5, z: 56, open: 'w', note: 51, height: 38 },
  { x: 0, y: 0, z: 127, open: 'n', note: 48, height: 46 },
];
export const FLOOR = 7;

/** Pinnacles that stand on the way along the nave: walk around them. */
export const PINNACLES = [[-0.8, 76], [0.8, 88], [-0.8, 100], [0.8, 111]] as const;

export const START = { x: 0, y: 0, z: 1.2 };
