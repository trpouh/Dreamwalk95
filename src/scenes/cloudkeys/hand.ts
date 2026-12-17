import * as THREE from 'three';
import { type Key, topOf } from './keycaps';
import { loadHandRig, type HandRig } from './handRig';
import { CK } from './sky';

/**
 * Behaviour and framing of the giant glass hand (the model/rig itself is in
 * handRig.ts). The rig is only ever moved, rotated and scaled uniformly as
 * one unit — never stretched.
 *
 * Orientation (rebuilt from the camera every frame, so the framing holds
 * wherever the player looks): fingers point across the view from the right
 * and tilt 35° down, so the wrist sits above the knuckles; the back of the
 * hand turns up and toward the camera (the player never sees the palm);
 * the wrist end trails off toward the upper right.
 *
 * Placement: the press target is the index fingertip joint. Each frame the
 * rig's position is solved from the pose so that fingertip lands on its goal,
 * which makes contact with a key's top face exact.
 *
 * Size: during a press the hand's on-screen height is measured from rig
 * joints (wrist, knuckles, fingertips, thumb) and the uniform scale is
 * nudged until it covers ~40% of the screen height (35–45%).
 *
 * Targets: keys 10–15 m from the player and inside the central 60% of the
 * view, so the hand is large and the glowing key is in sight.
 */

export interface Hand {
  group: THREE.Group;
  readonly state: string;
  readonly ready: boolean;
  update(dt: number, time: number, camera: THREE.PerspectiveCamera): void;
  /** Debug (H): press the nearest suitable visible key right away. */
  pressNow(camera: THREE.PerspectiveCamera): boolean;
  /** Fraction of the screen height the hand currently covers (for checks). */
  coverage(camera: THREE.PerspectiveCamera): number;
  /** World position of the pressing fingertip (for checks), or null before the model loads. */
  fingertip(): THREE.Vector3 | null;
}

const COVER = 0.4;

export function buildHand(keys: Key[], onPress: (k: Key, down: boolean) => void, fogDensity: number): Hand {
  const group = new THREE.Group();
  let rig: HandRig | null = null;
  void loadHandRig(CK.fog, fogDensity).then((r) => { rig = r; group.add(r.root); r.root.visible = false; });

  const up = new THREE.Vector3(0, 1, 0);
  const camF = new THREE.Vector3(), fwdH = new THREE.Vector3(), right = new THREE.Vector3();
  const F = new THREE.Vector3(), N = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3();
  const toCam = new THREE.Vector3(), tmp = new THREE.Vector3(), tipW = new THREE.Vector3(), goal = new THREE.Vector3();
  const basis = new THREE.Matrix4(), q = new THREE.Quaternion(), ndc = new THREE.Vector3();
  const TILT = THREE.MathUtils.degToRad(35);

  const viewAxes = (camera: THREE.Camera) => {
    camera.getWorldDirection(camF);
    fwdH.set(camF.x, 0, camF.z);
    if (fwdH.lengthSq() < 1e-6) fwdH.set(0, 0, -1);
    fwdH.normalize();
    right.crossVectors(fwdH, up).normalize();
  };

  /** Back of the hand toward the camera and up, fingers across the view and 35° down. */
  const orient = (r: HandRig, camera: THREE.Camera, dt: number, snap = false) => {
    tmp.copy(fwdH).multiplyScalar(0.38).addScaledVector(right, -0.92).normalize();
    F.copy(tmp).multiplyScalar(Math.cos(TILT)).addScaledVector(up, -Math.sin(TILT)).normalize();
    toCam.copy(camera.position).sub(r.root.position).normalize();
    N.copy(toCam).addScaledVector(up, 1.0);
    N.addScaledVector(F, -N.dot(F)).normalize();
    Z.copy(F).negate();
    X.crossVectors(N, Z).normalize();
    basis.makeBasis(X, N, Z);
    q.setFromRotationMatrix(basis);
    if (snap) r.root.quaternion.copy(q);
    else r.root.quaternion.slerp(q, 1 - Math.exp(-4 * dt));
  };

  const tipWorld = (r: HandRig) => { r.root.updateMatrixWorld(true); return r.tip.getWorldPosition(tipW); };
  /** Moves the whole rig so the fingertip heads to `want` (exponential approach, at most `speed` m/s). */
  const steer = (r: HandRig, want: THREE.Vector3, dt: number, rate: number, speed: number) => {
    const t = tipWorld(r);
    tmp.copy(want).sub(t).multiplyScalar(1 - Math.exp(-rate * dt));
    if (tmp.length() > speed * dt) tmp.setLength(speed * dt);
    r.root.position.add(tmp);
    return t.distanceTo(want);
  };
  /** Solves the rig position so the fingertip is exactly at `want`. */
  const place = (r: HandRig, want: THREE.Vector3) => { r.root.position.add(tmp.copy(want).sub(tipWorld(r))); };

  const coverage = (r: HandRig, camera: THREE.PerspectiveCamera) => {
    r.root.updateMatrixWorld(true);
    let lo = Infinity, hi = -Infinity;
    for (const m of r.markers) {
      m.getWorldPosition(ndc).project(camera);
      lo = Math.min(lo, ndc.y); hi = Math.max(hi, ndc.y);
    }
    return (hi - lo) / 2;
  };

  /* ---------------- behaviour ---------------- */
  type State = 'idle' | 'approach' | 'lower' | 'hold' | 'lift';
  let state: State = 'idle';
  let timer = 5;
  let target: Key | null = null;
  let scale = 6;
  let press = 0;

  /** Keys 10–15 m away (looser when `relaxed`) inside the central 60% of the view. */
  const candidates = (camera: THREE.PerspectiveCamera, relaxed: boolean) => keys.filter((k) => {
    if (!k.reachable) return false;
    const d = Math.hypot(k.x - camera.position.x, k.z - camera.position.z);
    if (d < (relaxed ? 9 : 10) || d > (relaxed ? 20 : 15)) return false; // closer turns the hand into a blob
    ndc.set(k.x, topOf(k), k.z).project(camera);
    const lim = relaxed ? 0.75 : 0.6;
    // inside the central 60%, and not too far right: the hand itself extends up-right of its fingertip
    return ndc.z < 1 && ndc.x > -lim && ndc.x < (relaxed ? 0.35 : 0.2) && Math.abs(ndc.y) < lim;
  });
  const hover = (k: Key, out: THREE.Vector3, lift: number) =>
    out.set(k.x, topOf(k), k.z).addScaledVector(right, 0.5 * scale * lift).addScaledVector(up, 1.0 * scale * lift);

  const begin = (k: Key, camera: THREE.PerspectiveCamera) => {
    target = k;
    const D = camera.position.distanceTo(tmp.set(k.x, topOf(k), k.z));
    // first guess (palm-length units): visible height at that distance × 40%, over ~2 L of hand height
    scale = THREE.MathUtils.clamp((COVER * 2 * D * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / 2, 1, 12);
    state = 'approach';
  };

  return {
    group,
    get state() { return state; },
    get ready() { return !!rig; },
    coverage: (camera) => (rig ? coverage(rig, camera) : 0),
    fingertip: () => (rig ? tipWorld(rig).clone() : null),
    pressNow(camera) {
      if (!rig) return false;
      viewAxes(camera);
      const c = candidates(camera, false).length ? candidates(camera, false) : candidates(camera, true);
      if (!c.length) return false;
      const dist = (k: Key) => Math.hypot(k.x - camera.position.x, k.z - camera.position.z);
      const k = c.reduce((a, b) => (dist(b) < dist(a) ? b : a));
      if (target) target.held = false;
      begin(k, camera);
      rig.root.scale.setScalar(scale);
      rig.root.visible = true;
      orient(rig, camera, 0, true);
      place(rig, hover(k, goal, 1.6)); // start of the approach, up and to the right
      return true;
    },
    update(dt, time, camera) {
      const r = rig;
      if (!r) return;
      r.root.visible = true;
      viewAxes(camera);
      orient(r, camera, dt);
      press += ((state === 'lower' || state === 'hold' ? 1 : 0) - press) * (1 - Math.exp(-4 * dt));
      r.setPose(press, time, state === 'idle' ? 1 : 0.3);
      r.updateLights(camera);

      // while a press is on, keep the hand at ~40% of the screen height (uniform scale only)
      if (state === 'lower' || state === 'hold' || state === 'approach') {
        const c = coverage(r, camera);
        if (c > 0.01) scale = THREE.MathUtils.clamp(scale * Math.pow(COVER / c, Math.min(1, dt * 2)), 0.8, 14);
      } else if (state === 'idle') {
        scale += (5 - scale) * (1 - Math.exp(-0.5 * dt));
      }
      r.root.scale.setScalar(scale);

      const near = target ? Math.hypot(target.x - camera.position.x, target.z - camera.position.z) : 99;
      if (target && near < 5 && state !== 'lift' && state !== 'idle') {
        // the player walked right up to the key: back off rather than touch them
        target.held = false;
        state = 'lift'; timer = 1.5;
      }

      if (state === 'idle') {
        // drift slowly at a distance, up and to the right, still showing the back of the hand
        goal.copy(camera.position).addScaledVector(fwdH, 42).addScaledVector(right, 20)
          .addScaledVector(up, 9 + Math.sin(time * 0.25) * 2).addScaledVector(right, Math.sin(time * 0.13) * 4);
        steer(r, goal, dt, 0.5, 14);
        timer -= dt;
        if (timer <= 0) {
          const c = candidates(camera, false);
          timer = 2;
          if (c.length) begin(c[Math.floor(Math.random() * c.length)], camera);
        }
      } else if (state === 'approach' && target) {
        // glide in from the upper right, slowing down above the key
        if (steer(r, hover(target, goal, 0.45), dt, 1.1, 30) < 0.15 * scale) state = 'lower';
      } else if (state === 'lower' && target) {
        goal.set(target.x, topOf(target), target.z);
        steer(r, goal, dt, 3, 0.6 * scale);
        if (tipWorld(r).y <= topOf(target) + 0.03) {
          target.held = true;
          onPress(target, true);
          state = 'hold';
          timer = 0.7;
        }
      } else if (state === 'hold' && target) {
        place(r, goal.set(target.x, topOf(target), target.z)); // follows the key as it sinks: exact contact
        timer -= dt;
        if (timer <= 0) { target.held = false; onPress(target, false); state = 'lift'; timer = 1.6; }
      } else if (state === 'lift') {
        const t = tipWorld(r);
        goal.copy(t).addScaledVector(up, 1.0 * scale).addScaledVector(right, 0.7 * scale);
        steer(r, goal, dt, 1.5, 1.2 * scale);
        timer -= dt;
        if (timer <= 0) { state = 'idle'; timer = 6 + Math.random() * 6; target = null; }
      }
    },
  };
}
