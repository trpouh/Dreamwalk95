import * as THREE from 'three';

/** What was modelled, seen straight from above: feet stand on exactly what is drawn. */
export class Field {
  private h: Float32Array;
  constructor(renderer: THREE.WebGLRenderer, things: THREE.Object3D[], private cx: number, private cz: number, private half: number, top: number, private n = 1024) {
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, top + 8);
    cam.up.set(0, 0, -1);
    cam.position.set(cx, top, cz);
    cam.lookAt(cx, 0, cz);
    cam.updateMatrixWorld();
    const scene = new THREE.Scene(), target = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    scene.overrideMaterial = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(vY); }',
      vertexShader: 'varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
    });
    scene.background = null;
    scene.add(...things);
    const before = renderer.getRenderTarget(), colour = renderer.getClearColor(new THREE.Color()).clone(), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, cam);
    const px = new Float32Array(n * n * 4);
    renderer.readRenderTargetPixels(target, 0, 0, n, n, px);
    renderer.setRenderTarget(before);
    renderer.setClearColor(colour, alpha);
    scene.remove(...things);
    target.dispose();
    scene.overrideMaterial.dispose();
    // all four channels hold the height, so 0 in the last one is an empty place
    this.h = new Float32Array(n * n).map((_, i) => (px[i * 4 + 3] === 0 ? -99 : px[i * 4]));
  }
  at(x: number, z: number): number {
    const k = this.n / (2 * this.half), u = (x - this.cx + this.half) * k - 0.5, v = (this.cz + this.half - z) * k - 0.5, i = Math.floor(u), j = Math.floor(v), { n, h } = this;
    if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return -99;
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1], f = u - i, g = v - j;
    if (Math.max(a, b, c, d) - Math.min(a, b, c, d) > 0.7) return f < 0.5 ? (g < 0.5 ? a : c) : g < 0.5 ? b : d;
    return (a + (b - a) * f) * (1 - g) + (c + (d - c) * f) * g;
  }
}
