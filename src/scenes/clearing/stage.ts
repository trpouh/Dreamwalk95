import * as THREE from 'three';
import { BEAMS, CANOPY, SLOPE } from './level';
import type { Light } from './light';
import { paletteTexture } from './palette';
import type { Pix } from './pix';
import { ANCHORS, paint, parallax, type Layer, type Point } from './scenery';

/**
 * Draws the world at its real size, about 320 x 180 pixels, and shows that
 * picture enlarged by a whole number, so every pixel stays a clean square.
 */

/** Whole-number zoom that keeps about 170 lines of picture. */
const zoomFor = (h: number) => Math.max(1, Math.round(h / 176));

const VERT = /* glsl */ `
  uniform vec4 uRect;
  uniform vec2 uView;
  void main() {
    vec2 p = uRect.xy + uv * uRect.zw;
    gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
  }
`;
const LIGHTING = /* glsl */ `
  uniform vec2 uView, uCam;
  uniform vec3 uBeams[${BEAMS.length}];
  uniform float uTime;
  float bayer(ivec2 p) {
    int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    return (float(m[(p.x & 3) + (p.y & 3) * 4]) + 0.5) / 16.0;
  }
  float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
  /** 0 shade, 1 the green top of a sunbeam, 2 gold. */
  int sun(ivec2 px) {
    vec2 w = vec2(px) + uCam;
    float open = ${CANOPY.toFixed(1)} - w.y;
    if (open > -24.0 && bayer(px) < (open + 24.0) / 24.0) return 2;
    float s = w.x - ${SLOPE.toFixed(2)} * (w.y - 10.0);
    // edges step two pixels at a time, like a ruler line drawn by hand
    int best = 0;
    for (int i = 0; i < ${BEAMS.length}; i++) {
      vec3 b = uBeams[i];
      if (abs(s - b.x) < b.y) {
        float g = float(px.y) - b.z + (hash(floor(vec2(px) / vec2(3.0, 2.0))) - 0.5) * 9.0 + (s - b.x) * 0.5;
        best = max(best, g > 0.0 ? 2 : 1);
      }
    }
    return best;
  }
`;
const FRAG = /* glsl */ `
  uniform sampler2D uPix, uPal;
  uniform vec4 uRect;
  uniform float uFlip, uLit, uFront, uBack, uGone;
  uniform vec2 uHole;
  ${LIGHTING}
  void main() {
    ivec2 px = ivec2(int(gl_FragCoord.x), int(uView.y - gl_FragCoord.y));
    ivec2 q = px - ivec2(uRect.xy);
    if (uFlip > 0.5) q.x = int(uRect.z) - 1 - q.x;
    int v = int(texelFetch(uPix, q, 0).r * 255.0 + 0.5);
    if (v == 0 || uGone > bayer(px)) discard;
    int mat = (v - 1) >> 4, tone = (v - 1) & 15;
    if (uFront > 0.0) {
      // seen from behind: thins out, most of all around the figure
      float d = length((vec2(px) - uHole) * vec2(1.0, 1.15));
      float keep = 1.0 - uFront * (0.62 + 0.38 * (1.0 - smoothstep(70.0, 128.0, d)));
      if (bayer(px) >= keep) discard;
      if (bayer(px + 1) < uFront) { mat = 4; tone = min(tone, 5); }
    }
    // rows behind the one you're in fade towards the colours of the distance
    if (uBack > 0.0 && mat < 2) mat = min(2, mat + (uBack > bayer(px) ? 1 : 0) + (uBack - 1.0 > bayer(px) ? 1 : 0));
    if (uBack > bayer(px) && mat == 7) tone = max(0, tone - 2);
    int s = uLit >= 0.0 ? (uLit > bayer(px) ? 2 : 0) : sun(px);
    // a breeze runs over whatever is in the sun
    if (s == 2 && (mat <= 1 || mat == 5) && tone > 6 && tone < 13) {
      vec2 w = floor(vec2(q) / vec2(3.0, 2.0));
      float wave = sin(w.x * 0.21 + w.y * 0.13 - uTime * 1.5) * sin(w.x * 0.047 - uTime * 0.37);
      if (wave > 0.55 && hash(w + floor(uTime * 3.0)) > 0.45) tone += 1;
    }
    gl_FragColor = vec4(texelFetch(uPal, ivec2(tone, mat * 3 + s), 0).rgb, 1.0);
  }
`;
/** Sky above the trees, with ridges and a low sun, dithered between its colours. */
const SKY = /* glsl */ `
  uniform sampler2D uPal;
  ${LIGHTING}
  float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(vec2(i, 3.0)), hash(vec2(i + 1.0, 3.0)), f); }
  float ridge(float x) { return n1(x) * 0.6 + n1(x * 2.7 + 9.0) * 0.27 + n1(x * 7.3 + 4.0) * 0.13; }
  void main() {
    ivec2 px = ivec2(int(gl_FragCoord.x), int(uView.y - gl_FragCoord.y));
    vec2 p = vec2(px);
    float base = uView.y * 0.5 + (${(CANOPY - 60).toFixed(1)} - uCam.y - uView.y * 0.5) * 0.16 + 26.0;
    float h = base - p.y;
    float t = 11.8 - clamp(h / 13.0, -1.0, 7.0);
    vec2 sun = vec2(uView.x * 0.27 - uCam.x * 0.02, base - 26.0);
    float d = length(p - sun);
    t += 2.2 * exp(-d * d / 1500.0);
    // long flat clouds
    float c = ridge(p.x / 74.0 + floor(p.y / 3.0) * 0.13 + uTime * 0.012 + 40.0) - 0.62 + 0.12 * sin(p.y * 0.21);
    if (c > 0.0 && h > 14.0) t += 2.0;
    int tone = int(clamp(floor(t + bayer(px)), 5.0, 13.0));
    if (d < 9.5) tone = 14; else if (d < 12.0 && bayer(px) < 0.55) tone = 15;
    for (int i = 0; i < 4; i++) {
      float k = float(i);
      float x = (p.x + uCam.x * (0.03 + k * 0.035)) / (62.0 - k * 9.0) + k * 17.3;
      float top = base + 2.0 + k * 9.0 - ridge(x) * (30.0 - k * 4.0);
      // the last ridge is wooded
      if (i == 3) top -= abs(fract(p.x / 5.0 + 0.3 * hash(vec2(floor(p.x / 5.0), 1.0))) - 0.5) * -7.0 + 4.0;
      if (p.y > top) tone = i;
    }
    gl_FragColor = vec4(texelFetch(uPal, ivec2(tone, 33), 0).rgb, 1.0);
  }
`;
const SHOW_FRAG = /* glsl */ `
  uniform sampler2D uSmall;
  uniform float uZoom;
  uniform vec2 uFull, uView;
  void main() {
    // centre the picture; what doesn't fit is cut off evenly
    vec2 p = (gl_FragCoord.xy - uFull * 0.5) / uZoom + uView * 0.5;
    gl_FragColor = vec4(texelFetch(uSmall, ivec2(floor(p)), 0).rgb, 1.0);
  }
`;

/** Something small that moves. x, y is where its anchor stands in its row. */
export class Sprite {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  x = 0; y = 0;
  flip = false;
  anchor: Point = ANCHORS[0];
  constructor(private stage: Stage, public pix: Pix, public z: number, order: number, public ax = pix.w / 2, public ay = pix.h) {
    this.mesh = stage.quad(pix, order);
  }
  set visible(v: boolean) { this.mesh.visible = v; }
  /** Sunlit or not; below 0 lets the sunbeams decide. */
  set lit(v: number) { this.mesh.material.uniforms.uLit.value = v; }
  /** 0..1, dissolves it. */
  set gone(v: number) { this.mesh.material.uniforms.uGone.value = v; }
  set back(v: number) { this.mesh.material.uniforms.uBack.value = v; }
  set front(v: number) { this.mesh.material.uniforms.uFront.value = v; }
  place(): void {
    const u = this.mesh.material.uniforms, [sx, sy] = this.stage.toScreen(this.x, this.y, this.z, this.anchor);
    u.uPix.value = this.pix.texture();
    u.uFlip.value = this.flip ? 1 : 0;
    u.uRect.value.set(Math.round(sx - (this.flip ? this.pix.w - this.ax : this.ax)), Math.round(sy - this.ay), this.pix.w, this.pix.h);
  }
}

export class Stage {
  /** What the game renders: one quad showing the small picture. */
  readonly scene = new THREE.Scene();
  readonly layers: { def: Layer; mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> }[] = [];
  readonly sprites: Sprite[] = [];
  /** Camera centre, and the row in focus (may lie between rows). */
  cam = { x: 160, y: 90 };
  focus = 0;
  hole = { x: 160, y: 90 };
  view = new THREE.Vector2(320, 180);
  private small = new THREE.WebGLRenderTarget(320, 180, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  private world = new THREE.Scene();
  private eye = new THREE.Camera();
  private plane = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
  private shared: Record<string, THREE.IUniform>;

  constructor(light: Light) {
    // uv.y must grow downwards, like rows of pixels
    this.shared = {
      uView: { value: this.view }, uCam: { value: new THREE.Vector2() }, uTime: { value: 0 },
      uBeams: { value: light.beams }, uPal: { value: paletteTexture() }, uHole: { value: new THREE.Vector2() },
    };
    const sky = new THREE.Mesh(this.plane, new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: SKY, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...this.shared, uRect: { value: new THREE.Vector4(0, 0, 9999, 9999) } },
    }));
    sky.frustumCulled = false;
    sky.renderOrder = -100;
    this.world.add(sky);
    paint().forEach((def, i) => this.layers.push({ def, mesh: this.quad(def.pix, this.order(def.z) + i * 0.01) }));

    const show = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SHOW_FRAG, depthTest: false, depthWrite: false,
      uniforms: { uSmall: { value: this.small.texture }, uZoom: { value: 4 }, uFull: { value: new THREE.Vector2() }, uView: { value: this.view } },
    }));
    show.frustumCulled = false; // it ignores the camera, so the menu can turn that as it likes
    show.onBeforeRender = (renderer) => {
      const target = renderer.getRenderTarget(), full = show.material.uniforms.uFull.value as THREE.Vector2;
      if (target) full.set(target.width, target.height); else renderer.getDrawingBufferSize(full);
      this.draw(renderer, full, show.material.uniforms.uZoom);
      renderer.setRenderTarget(target);
    };
    this.scene.add(show);
  }

  order(z: number): number { return Math.round(-z * 10); }

  quad(pix: Pix, order: number): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
    const m = new THREE.Mesh(this.plane, new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...this.shared, uPix: { value: pix.texture() }, uRect: { value: new THREE.Vector4() }, uFlip: { value: 0 }, uLit: { value: -1 }, uFront: { value: 0 }, uBack: { value: 0 }, uGone: { value: 0 } },
    }));
    m.frustumCulled = false;
    m.renderOrder = order;
    this.world.add(m);
    return m;
  }

  /** `over` is drawn above other things in the same row when higher. */
  sprite(pix: Pix, z: number, over: number, ax?: number, ay?: number): Sprite {
    const s = new Sprite(this, pix, z, this.order(z) + 0.2 + over * 0.01, ax, ay);
    this.sprites.push(s);
    return s;
  }

  /** Depths are never scaled, only shifted against each other; at `anchor` they line up. */
  toScreen(x: number, y: number, z: number, anchor: Point): [number, number] {
    const k = 1 - parallax(z, this.focus), { cam, view } = this;
    return [x - cam.x + k * (cam.x - anchor.x) + view.x / 2, y - cam.y + k * (cam.y - anchor.y) + view.y / 2];
  }

  update(t: number): void { this.shared.uTime.value = t; }

  private draw(renderer: THREE.WebGLRenderer, full: THREE.Vector2, zoom: THREE.IUniform): void {
    const z = zoom.value = zoomFor(full.y);
    this.view.set(Math.ceil(full.x / z / 2) * 2, Math.ceil(full.y / z / 2) * 2);
    if (this.small.width !== this.view.x || this.small.height !== this.view.y) this.small.setSize(this.view.x, this.view.y);
    // whole pixels only, or neighbours would crawl against each other
    const cx = Math.round(this.cam.x), cy = Math.round(this.cam.y), keep = { ...this.cam };
    this.cam.x = cx; this.cam.y = cy;
    this.shared.uCam.value.set(cx - this.view.x / 2, cy - this.view.y / 2);
    this.shared.uHole.value.set(this.hole.x - cx + this.view.x / 2, this.hole.y - cy + this.view.y / 2);
    for (const { def, mesh } of this.layers) {
      const u = mesh.material.uniforms, [sx, sy] = this.toScreen(def.x, def.y, def.z, def.anchor);
      u.uRect.value.set(Math.round(sx), Math.round(sy), def.pix.w, def.pix.h);
      u.uBack.value = def.recede ? Math.max(0, def.z - this.focus) : 0;
      u.uFront.value = def.screen ? Math.min(1, Math.max(0, this.focus - Math.max(0, def.z))) : 0;
    }
    for (const s of this.sprites) if (s.mesh.visible) s.place();
    renderer.setRenderTarget(this.small);
    renderer.render(this.world, this.eye);
    this.cam.x = keep.x; this.cam.y = keep.y;
  }
}
