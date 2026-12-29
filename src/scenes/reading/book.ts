import * as THREE from 'three';
import { rng } from '../../core/noise';
import { canvasTexture, paint } from './paint';
import type { Line, Poem } from './poems';

/** Books you can hold: closed ones, and the open one with its pages, seen from your own hands. */

const PW = 0.25, PH = 0.178, TW = 1536, TH = 1094;
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';

/** A closed book, spine towards +z, standing upright on its foot. */
export function closedBook(cover: number, title: string, glint = 0): THREE.Group {
  const g = new THREE.Group(), w = 0.045, h = 0.25, d = 0.175, col = new THREE.Color(cover);
  const face = canvasTexture(128, 700, (c) => {
    c.fillStyle = `#${col.getHexString()}`;
    c.fillRect(0, 0, 128, 700);
    c.fillStyle = 'rgba(240,205,130,0.92)';
    for (const y of [40, 52, 640, 652]) c.fillRect(8, y, 112, 4);
    c.translate(64, 346);
    c.rotate(Math.PI / 2);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let size = 62;
    do c.font = `600 ${size -= 2}px ${SERIF}`; while (c.measureText(title).width > 540);
    c.fillText(title, 0, 2);
  });
  const mat = paint(/* glsl */ `
    varying vec3 vP, vN, vO; varying vec2 vUv;
    void main() { vUv = uv; vO = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
    uniform sampler2D uSpine; uniform vec3 uCover; uniform float uGlint, uPart; varying vec3 vP, vN, vO; varying vec2 vUv;
    void main() {
      vec3 n = normalize(vN), c = uPart > 0.5 ? vec3(0.88, 0.83, 0.72) * (0.8 + 0.25 * vn(vec2(vO.x * 1400.0, 1.0))) : uCover;
      if (uPart < 0.25) c = texture2D(uSpine, vUv).rgb;
      c *= 0.86 + 0.22 * vn(vO.xy * 300.0 + vO.z * 200.0);
      float s = sunlit(vP + n * 0.02) * max(dot(n, uSun), 0.0);
      vec3 l = light(s * 1.2, 0.95) + vec3(1.0, 0.62, 0.3) * (0.10 + 0.25 * uNight);
      float pulse = 0.6 + 0.4 * sin(uTime * 1.6 + vP.x * 3.0 + vP.z);
      c = c * l + c * vec3(1.5, 1.05, 0.55) * uGlint * pulse * 0.75;
      gl_FragColor = vec4(c, 1.0);
    }`, { uSpine: { value: face }, uCover: { value: new THREE.Vector3(col.r, col.g, col.b) }, uGlint: { value: glint }, uPart: { value: 0.3 } });
  const spine = mat.clone(), paper = mat.clone();
  for (const [m, part] of [[mat, 0.3], [spine, 0], [paper, 1]] as const) Object.assign(m.uniforms, { ...mat.uniforms, uPart: { value: part } });
  const add = (gw: number, gh: number, gd: number, x: number, y: number, z: number, m: THREE.Material | THREE.Material[]) => {
    const q = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd), m);
    q.position.set(x, y, z);
    g.add(q);
  };
  add(0.004, h, d, -w / 2, h / 2, 0, mat);
  add(0.004, h, d, w / 2, h / 2, 0, mat);
  add(w + 0.004, h, 0.005, 0, h / 2, d / 2, [mat, mat, mat, mat, spine, mat]);
  add(w - 0.004, h - 0.012, d - 0.012, 0, h / 2, 0, paper);
  g.userData.glint = mat.uniforms.uGlint;
  return g;
}

/* ---------------- pages ---------------- */

interface Page { map: THREE.CanvasTexture; lines: number; top: number; step: number }

function ornament(c: CanvasRenderingContext2D, seed: number, x: number, y: number, s: number): void {
  // a small engraving: spheres behind hatched clouds over ruled water
  const r = rng(seed * 97 + 5);
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.beginPath();
  c.ellipse(0, 0, 200, 150, 0, 0, 7);
  c.clip();
  c.lineWidth = 1.6;
  const ball = (bx: number, by: number, br: number) => {
    c.fillStyle = '#000';
    c.fillRect(-300, -300, 0, 0);
    for (let q = -br; q < br; q += 5) { const h = Math.sqrt(br * br - q * q); c.beginPath(); c.moveTo(bx - h * (0.2 + r() * 0.8), by + q); c.lineTo(bx + h, by + q); c.stroke(); }
    c.beginPath(); c.arc(bx, by, br, 0, 7); c.stroke();
  };
  for (let q = -150; q < 40; q += 9) { c.globalAlpha = 0.45; c.beginPath(); c.moveTo(-200, q); c.lineTo(200, q); c.stroke(); }
  c.globalAlpha = 1;
  const bx = -70 + r() * 140, br = 46 + r() * 34;
  c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(bx, -40, br, 0, 7); c.fill(); c.restore();
  ball(bx, -40, br);
  const puff = (px: number, py: number, pr: number) => {
    c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(px, py, pr, 0, 7); c.fill(); c.restore();
    c.beginPath(); c.arc(px, py, pr, 2.7, 6.6); c.stroke();
    for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(px, py, pr * (0.9 - i * 0.12), -0.5 - r() * 0.3, 0.7 + r() * 0.5); c.stroke(); }
  };
  for (let i = 0; i < 15; i++) puff(-190 + i * 27 + r() * 14, 34 - Math.abs(Math.sin(i * 0.9 + seed)) * 46 + r() * 10, 22 + r() * 18);
  c.save(); c.globalCompositeOperation = 'destination-out'; c.fillRect(-210, 52, 420, 110); c.restore();
  for (let q = 54; q < 150; q += 4 + (q - 54) * 0.08) { c.beginPath(); c.moveTo(-200, q); c.lineTo(200, q); c.stroke(); }
  for (let i = -5; i < 6; i++) { c.beginPath(); c.moveTo(i * 16, 54); c.lineTo(i * 74, 150); c.stroke(); }
  c.restore();
  c.beginPath(); c.ellipse(x, y, 204 * s, 154 * s, 0, 0, 7); c.lineWidth = 3; c.stroke();
}

/** R: printed from the start. G: the poem's lines, inked in as they are read. */
function drawPage(poem: Poem, index: number, page: number, size: number): Page {
  const stanza = page >= 1 && page <= poem.stanzas.length ? poem.stanzas[page - 1] : null;
  const step = 0.135, top = 0.5 - ((stanza?.length ?? 0) * step) / 2;
  const map = canvasTexture(TW, TH, (c) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.strokeStyle = c.fillStyle = '#f00';
    if (page === 0) {
      ornament(c, index + 1, TW / 2, TH * 0.4, 1.7);
      let s = 128;
      do c.font = `${s -= 4}px ${SERIF}`; while (c.measureText(poem.title).width > TW * 0.84);
      c.fillText(poem.title, TW / 2, TH * 0.8);
    } else if (stanza) {
      c.fillStyle = '#0f0';
      c.textAlign = 'left';
      c.font = `${size}px ${SERIF}`;
      const x = (TW - Math.max(...stanza.map((l) => c.measureText(l[0]).width))) / 2;
      stanza.forEach((l, i) => c.fillText(l[0], x, TH * (top + (i + 0.5) * step)));
      c.fillStyle = '#f00';
      c.textAlign = 'center';
      c.font = `italic 44px ${SERIF}`;
      c.fillText(`${page}`, TW / 2, TH * 0.925);
    } else {
      c.lineWidth = 4;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(TW / 2 + (i - 1) * 90, TH / 2, 20 + (i === 1 ? 14 : 0), 0, 7); c.stroke(); }
    }
  });
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  // the canvas is black where empty, not see-through
  return { map, lines: stanza?.length ?? 0, top, step };
}

const EMPTY = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
EMPTY.needsUpdate = true;

const PAGE_FRAG = /* glsl */ `
  uniform sampler2D uFront, uBack; uniform vec3 uFrontL, uBackL; uniform float uSide, uTurnT;
  varying vec2 vUv; varying vec3 vN;
  void main() {
    bool front = gl_FrontFacing;
    vec2 uv = front ? vUv : vec2(1.0 - vUv.x, vUv.y);
    vec4 t = front ? texture2D(uFront, uv) : texture2D(uBack, uv);
    vec3 L = front ? uFrontL : uBackL; // lines shown, top, step
    float line = floor((1.0 - uv.y - L.y) / L.z);
    float shown = clamp(L.x - line, 0.0, 1.0);
    float ink = max(t.r, t.g * smoothstep(0.0, 0.14, shown * 1.15 - uv.x));
    // right page: spine on the left; back of a turning page and the left page: on the right
    float gutter = uSide > 0.0 ? vUv.x : 1.0 - vUv.x;
    float fibre = vn(uv * vec2(260.0, 190.0)) * 0.5 + vn(uv * vec2(900.0, 700.0)) * 0.5;
    vec3 paper = vec3(0.955, 0.905, 0.79) * (0.95 + 0.07 * fibre);
    paper *= mix(0.52, 1.0, smoothstep(0.0, 0.17, gutter)) * (1.0 - 0.10 * smoothstep(0.8, 1.0, gutter));
    vec2 e = min(uv, 1.0 - uv);
    paper = mix(paper * vec3(0.84, 0.74, 0.58), paper, smoothstep(0.0, 0.05, min(e.x, e.y) + 0.02 * vn(uv * 24.0)));
    // always light enough to read, but it takes the colour of the hour
    vec3 l = uAmb * 0.5 + uSunC * 0.34 + vec3(0.30, 0.27, 0.23) + vec3(0.36, 0.25, 0.13) * uNight;
    float bend = 0.84 + 0.16 * abs(normalize(vN).z) - 0.18 * sin(uTurnT * 3.1416) * (front ? 0.3 : 1.0);
    vec3 c = paper * min(l, vec3(1.02)) * bend;
    c = mix(c, vec3(0.13, 0.085, 0.07) * (0.4 + 0.6 * l), ink * 0.93);
    gl_FragColor = vec4(c, 1.0);
  }`;
const PAGE_VERT = /* glsl */ `
  uniform float uSide, uTurnT; varying vec2 vUv; varying vec3 vN;
  const float W = ${PW.toFixed(4)};
  vec3 at(float s, float y) {
    // a leaf hinged at the spine, lying in a shallow curve; turning, it bends behind its edge
    float a = uTurnT * 3.14159, q = s / W;
    float bend = a - sin(a) * 0.75 * q;
    float x = cos(bend) * s, z = sin(bend) * s;
    z += 0.030 * sin(q * 2.7) * (1.0 - 0.55 * q) * (1.0 - sin(a) * 0.7);
    return vec3(x, y, z);
  }
  void main() {
    vUv = uv;
    float s = uSide > 0.0 ? position.x : -position.x;
    vec3 p = at(s, position.y), d = at(s + 0.002, position.y) - p;
    if (uSide < 0.0) { p.x = -p.x; d.x = -d.x; d = -d; }
    vN = normalize(cross(d, vec3(0.0, 1.0, 0.0)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;

export class OpenBook {
  readonly group = new THREE.Group();
  open = false;
  /** Lines shown on the spread, left page first. */
  private shown: [number, number] = [0, 0];
  private target: [number, number] = [0, 0];
  private spread = 0;
  private pages: Page[] = [];
  private poem: Poem | null = null;
  private turning = 0; // +1 forwards, -1 back
  private t = 0;
  private lift = 0;
  private left: THREE.ShaderMaterial;
  private right: THREE.ShaderMaterial;
  private leaf: THREE.ShaderMaterial;
  private sheet: THREE.Mesh;
  private cover = new THREE.Vector3();
  onLine: (line: Line, n: number) => void = () => {};
  onTurn: () => void = () => {};

  constructor() {
    const mk = (side: number) => paint(PAGE_VERT, PAGE_FRAG, {
      uFront: { value: EMPTY }, uBack: { value: EMPTY }, uFrontL: { value: new THREE.Vector3(9, 0, 1) }, uBackL: { value: new THREE.Vector3(9, 0, 1) }, uSide: { value: side }, uTurnT: { value: 0 },
    }, { side: THREE.DoubleSide, transparent: true });
    this.left = mk(-1);
    this.right = mk(1);
    this.leaf = mk(1);
    const plane = (side: number) => new THREE.PlaneGeometry(PW, PH, 28, 1).translate((side * PW) / 2, 0, 0);
    const l = new THREE.Mesh(plane(-1), this.left), r = new THREE.Mesh(plane(1), this.right);
    this.sheet = new THREE.Mesh(plane(1), this.leaf);
    this.sheet.position.z = 0.0012;
    // boards, and the block of pages still to come
    const solid = (cover: number) => paint(/* glsl */ `varying vec3 vO; void main() { vO = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */ `
      uniform vec3 uCover; uniform float uBoard; varying vec3 vO;
      void main() {
        vec3 c = uBoard > 0.5 ? uCover * (0.8 + 0.3 * vn(vO.xy * 420.0)) : vec3(0.84, 0.77, 0.62) * (0.7 + 0.35 * vn(vec2(vO.z * 1900.0, 2.0)));
        gl_FragColor = vec4(c * min(uAmb * 0.8 + uSunC * 0.4 + 0.2 + vec3(0.25, 0.16, 0.08) * uNight, vec3(1.0)), 1.0);
      }`, { uCover: { value: this.cover }, uBoard: { value: cover } }, { transparent: true });
    const board = solid(1), block = solid(0);
    const parts: THREE.Mesh[] = [];
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(PW + 0.007, PH + 0.013, 0.003), board);
      b.position.set((s * PW) / 2 + s * 0.002, 0, -0.016);
      const k = new THREE.Mesh(new THREE.BoxGeometry(PW - 0.004, PH - 0.001, 0.013), block);
      k.position.set((s * PW) / 2, 0, -0.0085);
      parts.push(b, k);
    }
    parts.push(l, r, this.sheet);
    // held in the hands: always in front of the world
    parts.forEach((m, i) => { m.renderOrder = 200 + i; m.frustumCulled = false; this.group.add(m); });
    parts[0].onBeforeRender = (renderer) => renderer.clearDepth();
    this.group.visible = false;
  }

  private side(i: 0 | 1): Page | undefined { return this.pages[this.spread * 2 + i]; }
  get spreads(): number { return Math.ceil(this.pages.length / 2); }
  get finished(): boolean {
    return this.spread === this.spreads - 1 && !this.turning && ([0, 1] as const).every((i) => this.target[i] >= (this.side(i)?.lines ?? 0));
  }

  start(poem: Poem, index: number): void {
    this.dispose();
    this.poem = poem;
    const g = document.createElement('canvas').getContext('2d')!;
    let size = 96;
    const all = poem.stanzas.flat().map((l) => l[0]);
    do g.font = `${size -= 2}px ${SERIF}`; while (Math.max(...all.map((l) => g.measureText(l).width)) > TW * 0.86);
    const n = 1 + poem.stanzas.length;
    for (let p = 0; p < n + (n % 2); p++) this.pages.push(drawPage(poem, index, p, size));
    const c = new THREE.Color(poem.cover);
    this.cover.set(c.r, c.g, c.b);
    this.spread = 0;
    this.shown = [0, 0];
    this.target = [0, 0];
    this.turning = 0;
    this.open = true;
    this.dress();
  }

  private set(m: THREE.ShaderMaterial, face: 'uFront' | 'uBack', p: Page | undefined, shown: number): void {
    m.uniforms[face].value = p?.map ?? EMPTY;
    m.uniforms[`${face}L`].value.set(shown, p?.top ?? 0, p?.step ?? 1);
  }
  private dress(): void {
    const at = (s: number, i: number) => this.pages[s * 2 + i];
    if (!this.turning) {
      this.set(this.left, 'uFront', at(this.spread, 0), this.shown[0]);
      this.set(this.right, 'uFront', at(this.spread, 1), this.shown[1]);
    } else {
      // the leaf carries the right page of the earlier spread and the left one of the later
      const a = this.turning > 0 ? this.spread : this.spread - 1, b = a + 1, back = this.turning < 0;
      this.set(this.left, 'uFront', at(a, 0), 9);
      this.set(this.leaf, 'uFront', at(a, 1), 9);
      this.set(this.leaf, 'uBack', at(b, 0), back ? this.shown[0] : 0);
      this.set(this.right, 'uFront', at(b, 1), back ? this.shown[1] : 0);
    }
    this.sheet.visible = this.turning !== 0;
  }

  /** Next line, or the next page when this one has been read. */
  next(): void {
    if (!this.open || this.turning || !this.poem) return;
    for (const i of [0, 1] as const) {
      const p = this.side(i);
      if (p && this.target[i] < p.lines) {
        const stanza = this.spread * 2 + i - 1, n = this.target[i]++;
        this.onLine(this.poem.stanzas[stanza][n], stanza * 4 + n);
        return;
      }
    }
    if (this.spread < this.spreads - 1) {
      this.turning = 1;
      this.t = 0;
      this.onTurn();
    }
  }
  back(): void {
    if (!this.open || this.turning || !this.spread) return;
    this.turning = -1;
    this.t = 0;
    this.onTurn();
  }
  close(): void { this.open = false; }

  update(dt: number, camera: THREE.PerspectiveCamera, view: THREE.Quaternion, time: number): void {
    this.lift = THREE.MathUtils.clamp(this.lift + (this.open ? dt / 0.75 : -dt / 0.5), 0, 1);
    this.group.visible = this.lift > 0;
    if (!this.lift) { if (this.pages.length) this.dispose(); return; }
    if (this.turning) {
      this.t += dt / 0.85;
      if (this.t >= 1) {
        this.spread += this.turning;
        const back = this.turning < 0;
        this.turning = 0;
        this.shown = back ? [9, 9] : [0, 0];
        this.target = back ? [9, 9] : [0, 0];
        if (!back) this.next();
      }
    }
    for (const i of [0, 1] as const) this.shown[i] = Math.min(this.target[i], this.shown[i] + dt / 0.9);
    this.dress();
    const q = THREE.MathUtils.smoothstep(this.t, 0, 1);
    this.leaf.uniforms.uTurnT.value = this.turning > 0 ? q : this.turning < 0 ? 1 - q : 0;

    // lower part of the view, tilted like something lying in the lap
    const e = 1 - (1 - this.lift) ** 3, wide = Math.min(1, camera.aspect / 1.5);
    this.group.position.set(0, -0.112 - (1 - e) * 0.3 + Math.sin(time * 0.9) * 0.0008, -0.345 / wide);
    this.group.rotation.set(-0.3 - (1 - e) * 0.9, 0, 0);
    this.group.position.applyQuaternion(view).add(camera.position);
    this.group.quaternion.premultiply(view);
  }

  private dispose(): void {
    for (const p of this.pages) p.map.dispose();
    this.pages = [];
    this.poem = null;
    for (const m of [this.left, this.right, this.leaf]) m.uniforms.uFront.value = m.uniforms.uBack.value = EMPTY;
  }
}
