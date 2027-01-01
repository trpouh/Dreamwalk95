import type * as THREE from 'three';
import { BoxWorld } from '../../core/boxWorld';
import type { PlayerWorld } from '../../core/player';
import { BRIDGE, BURST_AT, DEG, GATE_AT, PORTAL, STAIRS, STATION, WALK, at } from './layout';

/** Where you can stand: a curved walkway, boxes for everything straight, and thin walls for the eight sides of the station. */
interface Side { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number }
const R = 0.35, WIDE = 1.35;

export class ShaftWorld implements PlayerWorld {
  /** Water across the walkway. */
  flooded = true;
  /** Water across the bridge behind the station. */
  raining = true;
  private boxes = new BoxWorld(() => -1000);
  private sides: Side[] = [];

  constructor() {
    const { z, y, half, x0, x1, x2, x3 } = BRIDGE, S = STATION, b = this.boxes;
    b.add(-46.6, -9, z - 1.5, -43, 0, z + 1.5);
    for (let i = 0; i < 6; i++) b.add(-43 + i * 0.75, -9, z - 1.3, -43 + (i + 1) * 0.75, -0.5 * (i + 1), z + 1.3);
    b.add(x0 - 0.1, y - 0.6, z - half, x1 + 0.6, y, z + half);
    b.add(x2 - 0.6, y - 0.6, z - half, x3, y, z + half);
    b.add(x3 - 0.2, y - 1.5, PORTAL.z - 8, x3 + 13, y, PORTAL.z + 8);
    const rail = (ax: number, az: number, bx: number, bz: number, lo: number, hi: number) => this.sides.push({ x0: ax, z0: az, x1: bx, z1: bz, y0: lo, y1: hi });
    for (const s of [-1, 1]) {
      if (s > 0) rail(-44.1, z + 1.4, -43, z + 1.4, -1, 1); rail(-43, z + s * 1.35, x0, z + s * 1.35, y - 1, 1); rail(x0, z + s * 1.35, x0, z + s * half, y - 1, 0);
      rail(x0, z + s * half, x1 + 0.3, z + s * half, y - 1, 0); rail(x2 - 0.3, z + s * half, x3, z + s * half, y - 1, 0);
      rail(x3, z + s * half, x3, PORTAL.z + s * 7.8, y - 1, 0); rail(x3, PORTAL.z + s * 7.8, x3 + 13, PORTAL.z + s * 7.8, y - 1, 0);
    }
    // as far as the sill of the round gate
    const sx = Math.sin(PORTAL.turn) * 12, sz = Math.cos(PORTAL.turn) * 12;
    rail(PORTAL.x - sx, PORTAL.z - sz, PORTAL.x + sx, PORTAL.z + sz, y - 1, 2);
    // the station: two floors, doors to the west and the east below
    const t = Math.tan(Math.PI / 8);
    for (const [a, lo, hi] of [[S.a - 0.15, S.low, S.high - 0.4], [S.b - 0.1, S.high, S.high + 3]] as const) for (let k = 0; k < 8; k++) {
      const s = Math.sin((k * Math.PI) / 4), c = Math.cos((k * Math.PI) / 4), P = (u: number) => [S.x + s * a + c * u, S.z + c * a - s * u] as const, w = a * t;
      const wall = (u: number, v: number) => { const [ax, az] = P(u), [bx, bz] = P(v); rail(ax, az, bx, bz, lo, hi); };
      if (lo === S.low && (k === 2 || k === 6)) { wall(-w, -0.75); wall(0.75, w); } else wall(-w, w);
    }
    b.add(S.x - S.a, S.low - 1, S.z - S.a, S.x + S.a, S.low, S.z + S.a);
    const end = STAIRS.x0 + STAIRS.steps * STAIRS.run;
    b.add(S.x - S.b, S.high - 0.3, STAIRS.z1, S.x + S.b, S.high, S.z + S.b);
    b.add(end, S.high - 0.3, STAIRS.z0 - 0.2, S.x + S.b, S.high, STAIRS.z1);
    for (let i = 0; i < STAIRS.steps; i++) { const x = STAIRS.x0 + i * STAIRS.run, top = S.low + ((S.high - S.low) * (i + 1)) / STAIRS.steps; b.add(x, top - 0.45, STAIRS.z0 - 0.2, x + STAIRS.run + 0.02, top, STAIRS.z1); }
    rail(STAIRS.x0 - 0.1, STAIRS.z1 + 0.04, end - 0.1, STAIRS.z1 + 0.04, S.high, S.high + 1);
    rail(STAIRS.x0 + 1.6, STAIRS.z1, end, STAIRS.z1, S.low, S.high - 0.9);
    // furniture
    b.add(-3.0, S.high, S.z - 2.3, -1, S.high + 0.95, S.z + 2.3); b.add(-8.7, S.high, -20.8, -6.3, S.high + 0.8, -19);
    b.add(S.x + 1.2, S.low, S.z + 4, S.x + 3.6, S.low + 0.8, S.z + 5.1); b.add(S.x + 4.1, S.low, S.z + 2.5, S.x + 4.9, S.low + 1.8, S.z + 3.3); b.add(S.x - 1.1, S.low, S.z + 5.1, S.x + 0.9, S.low + 1.9, S.z + 5.8);
    b.add(S.x + 3.4, S.low, S.z - 4.6, S.x + 4.3, S.low + 0.9, S.z - 3.6); b.add(S.x - 5, S.low, S.z + 2.6, S.x - 4.2, S.low + 0.8, S.z + 3.5);
  }

  /** On the curved walkway? Its angle in degrees and distance from the axis. */
  private polar(x: number, z: number): [number, number] { return [Math.atan2(-z, -x) / DEG, Math.hypot(x, z)]; }

  groundHeight(x: number, z: number, feetY: number): number {
    const y = this.boxes.groundHeight(x, z, feetY), [a, r] = this.polar(x, z);
    return r > WALK.r0 - 0.3 && r < WALK.r1 + 1 && a > WALK.from - 1 && a < WALK.to + 1 && feetY > -0.75 ? Math.max(y, 0) : y;
  }

  resolve(p: THREE.Vector2, r: number, feetY: number, height = 1.75): void {
    for (let n = 0; n < 2; n++) {
      this.boxes.resolve(p, r, feetY, height);
      for (const s of this.sides) {
        if (feetY > s.y1 || feetY + height < s.y0) continue;
        const ex = s.x1 - s.x0, ez = s.z1 - s.z0, t = Math.max(0, Math.min(1, ((p.x - s.x0) * ex + (p.y - s.z0) * ez) / (ex * ex + ez * ez))), dx = p.x - s.x0 - ex * t, dz = p.y - s.z0 - ez * t, d = Math.hypot(dx, dz);
        if (d < r && d > 1e-6) { p.x += (dx / d) * (r - d); p.y += (dz / d) * (r - d); }
      }
      const [a, q] = this.polar(p.x, p.y);
      if (feetY > -0.4 && q > WALK.r0 - 0.6) {
        const gap = Math.abs(p.y - BRIDGE.z) < WIDE && p.x < 0;
        const to = this.flooded ? BURST_AT - 3.2 : WALK.to - 0.9, aa = Math.max(WALK.from + 0.9, Math.min(to, a)), qq = Math.min(WALK.r1 - 0.95, gap ? q : Math.max(WALK.r0 + R, q));
        if (aa !== a || qq !== q) { p.x = -qq * Math.cos(aa * DEG); p.y = -qq * Math.sin(aa * DEG); }
        for (const g of GATE_AT) { const [x, z] = at(g, 53.9), dx = p.x - x, dz = p.y - z, d = Math.hypot(dx, dz); if (d < 1.05 && d > 1e-6) { p.x += (dx / d) * (1.05 - d); p.y += (dz / d) * (1.05 - d); } }
      }
      if (this.raining && feetY < 0 && p.x > 1.6) p.x = 1.6;
    }
  }
}
