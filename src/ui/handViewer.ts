import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadHandRig, type HandRig } from '../scenes/cloudkeys/handRig';
import { h, win } from './dom';

/**
 * Debug hand viewer (key J or ?debug=hand): only the glass hand on a neutral
 * grey background, orbit controls, a rest → press pose slider and preset
 * camera views (top / side / 3/4 back), for checking the hand in isolation.
 */
export class HandViewer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
  readonly panel: HTMLDivElement;
  private controls: OrbitControls;
  private rig: HandRig | null = null;
  private press = 0;

  constructor(canvas: HTMLCanvasElement, close: () => void) {
    this.scene.background = new THREE.Color(0x808080);
    // a faint floor grid for scale (1 square = 0.25 L)
    const grid = new THREE.GridHelper(4, 16, 0x6a6a6a, 0x747474);
    grid.position.y = -0.9;
    this.scene.add(grid);
    void loadHandRig(new THREE.Color(0x808080), 0).then((rig) => {
      this.rig = rig;
      // centre the hand (wrist at origin, fingers toward -Z)
      rig.root.position.set(0, 0, 0.6);
      this.scene.add(rig.root);
    });
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, -0.1, -0.3);
    this.view('back');

    const slider = h<HTMLInputElement>('input', { type: 'range', min: '0', max: '1', step: '0.01', 'aria-label': 'Pose' });
    slider.value = '0';
    slider.addEventListener('input', () => (this.press = Number(slider.value)));
    const btn = (label: string, fn: () => void) => h('button.btn', { click: fn }, label);
    this.panel = win('Hand viewer', [
      h('div.set', {}, h('span', {}, 'Pose: rest → press'), slider, h('span.v', {}, '')),
      h('div.row', {},
        btn('Top', () => this.view('top')), btn('Side', () => this.view('side')),
        btn('3/4 back', () => this.view('back')), btn('Close (J)', close)),
      h('div.keys', {}, 'Drag to orbit · wheel to zoom · right-drag to pan'),
    ], 'small');
    this.panel.style.cssText = 'position:fixed;top:12px;left:12px;width:360px';
  }

  /** Preset camera views. */
  view(which: 'top' | 'side' | 'back'): void {
    const t = this.controls.target;
    const off = which === 'top' ? [0, 3.2, 0.01] : which === 'side' ? [-3.2, 0.25, 0] : [1.6, 1.9, 2.2];
    this.camera.position.set(t.x + off[0], t.y + off[1], t.z + off[2]);
    this.camera.lookAt(t);
    this.controls.update();
  }

  get ready(): boolean { return !!this.rig; }

  /** Sets the pose directly (used by tests). */
  setPress(v: number): void { this.press = v; }

  render(renderer: THREE.WebGLRenderer, time: number): void {
    const c = renderer.domElement;
    this.camera.aspect = c.width / c.height;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.rig?.setPose(this.press, time, 0);
    this.rig?.updateLights(this.camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.controls.dispose();
  }
}
