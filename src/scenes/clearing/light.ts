import * as THREE from 'three';
import { smoothstep } from '../../core/noise';
import { BEAMS, CANOPY, SLOPE } from './level';

/** The sunbeams. They start where the opening picture has them, then drift. */
export class Light {
  /** Per beam: middle, half width, screen row where it turns gold. For the shader. */
  readonly beams = BEAMS.map((b) => new THREE.Vector3(b.at, b.half, b.gold));
  private drift = 0;
  private clock = 0;

  reset(): void { this.drift = this.clock = 0; this.update(0, 160, false); }

  /** `awake` sets them moving; beams outside the opening picture appear as the view leaves it. */
  update(dt: number, camX: number, awake: boolean): void {
    this.drift = Math.min(1, this.drift + (awake ? dt / 12 : 0));
    this.clock += dt * this.drift;
    const away = smoothstep(176, 262, camX), left = smoothstep(150, 90, camX);
    BEAMS.forEach((b, i) => {
      const o = this.beams[i];
      o.x = b.at + b.swing * (Math.sin(this.clock * 0.21 + b.phase) - Math.sin(b.phase)) * (b.first ? 1 : 0.9);
      o.y = b.first ? b.half : b.half * (b.at < 0 ? left : away);
    });
  }

  /** Is there sun at this spot? */
  at(x: number, y: number): boolean {
    if (y < CANOPY) return true;
    const s = x - SLOPE * (y - 10);
    return this.beams.some((b) => Math.abs(s - b.x) < b.y);
  }
}
