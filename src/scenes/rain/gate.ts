import * as THREE from 'three';
import { RING } from './layout';

/**
 * The gate. Both kinds of weather are the same valley, so what you see through
 * the ring is simply a second picture from the same eye in the other weather,
 * without anything on this side of it. Walking through swaps the two.
 */
/** Closer than this the near plane would cut the disc, so it steps back. */
const SHY = 0.16;

export class Gate {
  readonly disc: THREE.Mesh;
  /** Nothing to see through it once it is over. */
  open = true;
  private target = new THREE.WebGLRenderTarget(16, 16, { samples: 2 });
  private eye = new THREE.PerspectiveCamera();
  private busy = false;
  private size = new THREE.Vector2();
  private plane = new THREE.Plane();
  private clip = new THREE.Vector4();
  private q = new THREE.Vector4();
  private frustum = new THREE.Frustum();
  private ball = new THREE.Sphere(new THREE.Vector3(RING.x, RING.y, RING.z), RING.r + 0.5);

  /** `other` puts the scene into the other weather and back. */
  constructor(private scene: THREE.Scene, private other: (on: boolean) => void) {
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(RING.r + 0.55, 64), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { tOther: { value: this.target.texture } },
      vertexShader: 'varying vec4 vC; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vC = gl_Position; }',
      fragmentShader: 'varying vec4 vC; uniform sampler2D tOther; void main() { gl_FragColor = vec4(texture2D(tOther, vC.xy / vC.w * 0.5 + 0.5).rgb, 1.0); }',
    }));
    this.disc.position.set(RING.x, RING.y, RING.z);
    scene.onBeforeRender = (renderer, _s, camera) => this.draw(renderer, camera as THREE.PerspectiveCamera);
  }

  private draw(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void {
    if (this.busy) return;
    const dz = camera.position.z - RING.z, side = dz < 0 ? -1 : 1, near = Math.abs(dz);
    this.disc.position.z = RING.z - side * Math.max(0, SHY - near); this.disc.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.eye.projectionMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.disc.visible = this.open && this.frustum.intersectsSphere(this.ball);
    if (!this.disc.visible || !camera.isPerspectiveCamera) return;
    this.busy = true;
    renderer.getDrawingBufferSize(this.size);
    const k = Math.min(1, 1000 / this.size.y), w = Math.round(this.size.x * k), h = Math.round(this.size.y * k);
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    const { eye } = this;
    eye.matrixAutoUpdate = false; eye.matrixWorldAutoUpdate = false;
    eye.matrixWorld.copy(camera.matrixWorld); eye.matrixWorldInverse.copy(camera.matrixWorldInverse); eye.projectionMatrix.copy(camera.projectionMatrix); eye.near = camera.near; eye.far = camera.far;
    // the near plane is laid into the disc, so what stands on this side is cut away
    if (near > 0.3) {
      this.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, -side), this.disc.position).applyMatrix4(eye.matrixWorldInverse);
      const c = this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant), p = eye.projectionMatrix.elements;
      this.q.set((Math.sign(c.x) + p[8]) / p[0], (Math.sign(c.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
      c.multiplyScalar(2 / c.dot(this.q)); p[2] = c.x; p[6] = c.y; p[10] = c.z + 1; p[14] = c.w;
    }
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    const before = renderer.getRenderTarget(), auto = renderer.autoClear;
    // only the part of the picture that the disc covers
    const box = this.covers(camera), x0 = Math.floor(box.min.x * w), y0 = Math.floor(box.min.y * h);
    this.target.scissorTest = true; this.target.scissor.set(x0, y0, Math.max(1, Math.ceil(box.max.x * w) - x0), Math.max(1, Math.ceil(box.max.y * h) - y0));
    this.disc.visible = false; this.other(true);
    renderer.autoClear = true; renderer.setRenderTarget(this.target); renderer.render(this.scene, eye);
    renderer.setRenderTarget(before); renderer.autoClear = auto;
    this.other(false); this.disc.visible = true;
    this.busy = false;
  }

  private box = new THREE.Box2();
  private p = new THREE.Vector3();
  /** The disc's rectangle on the screen, 0..1. */
  private covers(camera: THREE.PerspectiveCamera): THREE.Box2 {
    const { box, p } = this; box.makeEmpty();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, r = (RING.r + 0.55) * 1.03;
      p.set(RING.x + Math.cos(a) * r, RING.y + Math.sin(a) * r, this.disc.position.z).applyMatrix4(camera.matrixWorldInverse);
      if (p.z > -camera.near) { box.min.set(0, 0); box.max.set(1, 1); return box; }
      p.applyMatrix4(camera.projectionMatrix); box.expandByPoint(new THREE.Vector2(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5));
    }
    box.min.clampScalar(0, 1); box.max.clampScalar(0, 1);
    return box;
  }
}
