import { HILL, CLEARING, BOUNDS_ELLIPSE } from './config';
import { inWallSector, wallCapHeight } from './terrain';

/**
 * Very small 2D (XZ-plane) collision world. The player is a vertical circle;
 * obstacles are circles (trunks, posts, graves) and thick line segments
 * (fences). The retaining wall and the world boundary are handled specially.
 */

export interface Circle { x: number; z: number; r: number; top: number }
export interface Segment { ax: number; az: number; bx: number; bz: number; r: number; top: number }

const circles: Circle[] = [];
const segments: Segment[] = [];

/** `top` is the obstacle's top height; the player can jump over lower ones. */
export function addCircle(x: number, z: number, r: number, top = Infinity): void {
  circles.push({ x, z, r, top });
}

export function addSegment(ax: number, az: number, bx: number, bz: number, r = 0.15, top = Infinity): void {
  segments.push({ ax, az, bx, bz, r, top });
}

/**
 * Pushes `p` (x/z mutated in place) out of every obstacle it overlaps.
 * `feetY` lets the player clear low obstacles and stand above the wall.
 */
export function resolveCollisions(p: { x: number; z: number }, radius: number, feetY: number): void {
  for (let iter = 0; iter < 2; iter++) {
    for (const c of circles) {
      if (feetY > c.top) continue;
      const dx = p.x - c.x, dz = p.z - c.z;
      const min = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = c.x + (dx / d) * min;
        p.z = c.z + (dz / d) * min;
      }
    }
    for (const s of segments) {
      if (feetY > s.top) continue;
      const ex = s.bx - s.ax, ez = s.bz - s.az;
      const len2 = ex * ex + ez * ez;
      let t = ((p.x - s.ax) * ex + (p.z - s.az) * ez) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = s.ax + ex * t, cz = s.az + ez * t;
      const dx = p.x - cx, dz = p.z - cz;
      const min = s.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = cx + (dx / d) * min;
        p.z = cz + (dz / d) * min;
      }
    }
  }

  // Retaining wall: solid from below. Someone standing on the plateau or the
  // cap is higher than the threshold and can walk (and fall) off the edge.
  if (inWallSector(p.x, p.z)) {
    const dx = p.x - HILL.cx, dz = p.z - HILL.cz;
    const d = Math.hypot(dx, dz);
    const outer = HILL.rTop + HILL.wallOut + 0.4 + radius;
    if (d < outer && d > HILL.rTop - HILL.wallIn - radius && feetY < wallCapHeight(p.x, p.z) - 0.9) {
      p.x = HILL.cx + (dx / d) * outer;
      p.z = HILL.cz + (dz / d) * outer;
    }
  }

  // World bounds: an elliptical invisible wall just inside the forest.
  const ex = (p.x - CLEARING.cx) / CLEARING.rx;
  const ez = (p.z - CLEARING.cz) / CLEARING.rz;
  const e = Math.hypot(ex, ez);
  if (e > BOUNDS_ELLIPSE) {
    p.x = CLEARING.cx + (ex / e) * BOUNDS_ELLIPSE * CLEARING.rx;
    p.z = CLEARING.cz + (ez / e) * BOUNDS_ELLIPSE * CLEARING.rz;
  }
}
