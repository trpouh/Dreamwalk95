import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * The glass hand: an imported, rigged hand model (public/models/, see
 * CREDITS.md) with the glass material applied. Shared by the scene
 * (hand.ts) and the debug hand viewer (ui/handViewer.ts).
 *
 * Model: the WebXR Input Profiles "generic-hand" (right hand, MIT). Its 25
 * joints follow the WebXR hand joint names. In the file every joint is a flat
 * child of the armature, so on load the joints are re-parented into proper
 * chains (wrist → metacarpal → proximal → intermediate → distal → tip) with
 * Object3D.attach(), which keeps their world transforms and therefore the
 * bind pose. Posing is then just a local rotation per joint.
 *
 * Normalised frame (`root`): the wrist joint is the origin, fingers point
 * along -Z, the back of the hand is +Y and the palm -Y (WebXR joint
 * convention), and the model is scaled so the palm length L (wrist to
 * middle-finger knuckle) is 1. The rig is only moved, rotated and scaled
 * uniformly as one unit.
 *
 * To swap in a different rigged model, change MODEL_URL and the JOINTS map.
 */

export const L = 1;
const MODEL_URL = `${import.meta.env.BASE_URL}models/hand-right.glb`;

/** Joint names in the model, per finger: [metacarpal, proximal, intermediate, distal, tip]. */
const JOINTS = {
  wrist: 'wrist',
  thumb: ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
  index: ['index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip'],
  middle: ['middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip'],
  ring: ['ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip'],
  pinky: ['pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'],
};

/* ------------------------------------------------------------------ */
/* Glass material (skinning-aware)                                     */
/* ------------------------------------------------------------------ */

const vert = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  attribute float aThick;
  attribute float aFade;
  varying vec3 vN;
  varying vec3 vW;
  varying float vThick;
  varying float vFade;
  void main() {
    #include <skinbase_vertex>
    #include <begin_vertex>
    #include <beginnormal_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
    vec4 w = modelMatrix * vec4(transformed, 1.0);
    vW = w.xyz;
    vThick = aThick;
    vFade = aFade;
    vN = normalize(mat3(modelMatrix) * objectNormal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
  }
`;

/**
 * Glass/jelly: light blue body tint, denser where the glass is thick (palm)
 * and where we look straight through it; sky gradient reflection; strong
 * white Fresnel rim; sharp glints along knuckles and finger tops. Rim and
 * glints exceed 1.0 so bloom/halation make them glow. Alpha-blended, so the
 * sky and the cloud sprites behind show through.
 */
const frag = /* glsl */ `
  uniform vec3 uTint, uDeep, uRim, uSkyHi, uSkyLo, uFog, uL1, uL2;
  uniform float uFogDensity;
  varying vec3 vN;
  varying vec3 vW;
  varying float vThick;
  varying float vFade;
  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vW);
    if (dot(N, V) < 0.0) N = -N;
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 3.0);
    float dens = vThick * (0.35 + 0.65 * ndv);
    vec3 body = mix(uTint, uDeep, dens);
    vec3 Rf = reflect(-V, N);
    vec3 env = mix(uSkyLo, uSkyHi, clamp(Rf.y * 0.8 + 0.3, 0.0, 1.0));
    float s1 = pow(max(dot(N, normalize(uL1 + V)), 0.0), 420.0);
    float s1b = pow(max(dot(N, normalize(uL1 + V)), 0.0), 48.0) * 0.15;
    float s2 = pow(max(dot(N, normalize(uL2 + V)), 0.0), 80.0);
    float spec = s1 * 3.5 + s1b * 0.3 + s2 * 1.4;
    vec3 col = body * 1.1 + env * fres * 0.45 + uRim * fres * 2.6 + vec3(spec) * 1.6;
    // enough body to read against white clouds, still clearly see-through in the middle
    float a = clamp(0.3 + dens * 0.35 + fres * 0.8 + spec * 0.5, 0.0, 0.97);
    a *= 1.0 - smoothstep(0.0, 1.0, vFade);   // the cut wrist dissolves into the sky
    float d = length(cameraPosition - vW) * uFogDensity;
    float f = 1.0 - exp(-d * d);
    gl_FragColor = vec4(mix(col, uFog, f * 0.6), a);
  }
`;

function glassMaterial(fog: THREE.Color, fogDensity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    uniforms: {
      uTint: { value: new THREE.Color(0x5a92ff) },
      uDeep: { value: new THREE.Color(0x1232a8) },
      uRim: { value: new THREE.Color(0xffffff) },
      uSkyHi: { value: new THREE.Color(0x1a46ff) },
      uSkyLo: { value: new THREE.Color(0xeef0ff) },
      uFog: { value: fog },
      uL1: { value: new THREE.Vector3(0, 1, 0) },
      uL2: { value: new THREE.Vector3(0, 0.4, -1) },
      uFogDensity: { value: fogDensity },
    },
  });
}

/* ------------------------------------------------------------------ */
/* Rig                                                                 */
/* ------------------------------------------------------------------ */

export interface HandRig {
  root: THREE.Group;
  /** Pressing (index) fingertip joint: the point that touches the key. */
  tip: THREE.Object3D;
  /** Joints spanning the hand, for measuring its on-screen size. */
  markers: THREE.Object3D[];
  material: THREE.ShaderMaterial;
  /** press 0 = rest, 1 = pressing (index reaches further down); idle adds a gentle finger drift. */
  setPose(press: number, time: number, idle: number): void;
  /** Aim the glint lights from the viewer's position. */
  updateLights(camera: THREE.Camera): void;
}

const deg = THREE.MathUtils.degToRad;
/** Curls per finger (proximal, intermediate, distal) in degrees: rest and press. */
const CURLS: Record<'index' | 'middle' | 'ring' | 'pinky', { rest: number[]; press: number[] }> = {
  index: { rest: [24, 36, 15], press: [12, 18, 8] },   // the pressing finger reaches lowest
  middle: { rest: [30, 45, 20], press: [33, 48, 22] },
  ring: { rest: [32, 47, 21], press: [35, 50, 23] },
  pinky: { rest: [38, 52, 24], press: [41, 55, 26] }, // curls a bit more
};

let cached: Promise<THREE.Group> | null = null;
function loadModel(): Promise<THREE.Group> {
  cached ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(MODEL_URL).then((g) => g.scene);
  return cached;
}

/** Loads the model (once) and builds an independent rig instance with the glass material. */
export async function loadHandRig(fog: THREE.Color, fogDensity: number): Promise<HandRig> {
  const source = await loadModel();
  // SkeletonUtils-free clone: the source is only ever used through this function, so
  // each rig gets its own parse via a fresh clone of the scene graph + skeleton
  const { clone } = await import('three/examples/jsm/utils/SkeletonUtils.js');
  const model = clone(source) as THREE.Group;
  model.updateMatrixWorld(true);

  const byName = (n: string) => {
    const o = model.getObjectByName(n);
    if (!o) throw new Error(`hand model is missing joint "${n}"`);
    return o;
  };
  const wrist = byName(JOINTS.wrist);

  // re-parent the flat joints into chains (attach keeps world transforms = bind pose)
  const chain = (names: string[]) => {
    let parent = wrist;
    for (const n of names) { const j = byName(n); parent.attach(j); parent = j; }
  };
  chain(JOINTS.thumb);
  for (const f of ['index', 'middle', 'ring', 'pinky'] as const) chain(JOINTS[f]);
  model.updateMatrixWorld(true);

  // normalise: wrist joint frame -> origin/identity, palm length -> 1
  const wristPos = wrist.getWorldPosition(new THREE.Vector3());
  const knuckle = byName(JOINTS.middle[1]).getWorldPosition(new THREE.Vector3());
  const palmLen = wristPos.distanceTo(knuckle);
  const toWrist = wrist.matrixWorld.clone().invert();
  const norm = new THREE.Group();
  norm.add(model);
  model.applyMatrix4(toWrist);
  norm.scale.setScalar(L / palmLen);
  const root = new THREE.Group();
  root.add(norm);
  root.updateMatrixWorld(true);

  // glass material on the skinned mesh + a depth-only pre-pass sharing its skeleton
  const material = glassMaterial(fog, fogDensity);
  const depthOnly = material.clone();
  depthOnly.colorWrite = false;
  depthOnly.depthWrite = true;
  let skinned: THREE.SkinnedMesh | null = null;
  model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = o as THREE.SkinnedMesh; });
  if (!skinned) throw new Error('hand model has no skinned mesh');
  const mesh = skinned as THREE.SkinnedMesh;

  // per-vertex attributes from the skin: palm (wrist/metacarpal weights) is the thick, dense
  // part; and the cut end behind the wrist fades out
  const g = mesh.geometry;
  const n = g.attributes.position.count;
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const boneThick = mesh.skeleton.bones.map((b) =>
    b.name === 'wrist' || b.name.endsWith('metacarpal') ? 1 : b.name.includes('proximal') ? 0.5 : 0.32);
  const thick = new Float32Array(n), fade = new Float32Array(n);
  const p = new THREE.Vector3();
  const axis = knuckle.clone().sub(wristPos).normalize(); // wrist -> knuckles, model space
  mesh.updateMatrixWorld(true);
  for (let i = 0; i < n; i++) {
    let t = 0;
    for (let k = 0; k < 4; k++) t += boneThick[si.getComponent(i, k)] * sw.getComponent(i, k);
    thick[i] = t;
    // distance behind the wrist joint along the hand axis (in palm lengths)
    p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(mesh.bindMatrix);
    const behind = -p.sub(wristPos).dot(axis) / palmLen;
    fade[i] = THREE.MathUtils.clamp((behind + 0.05) / 0.3, 0, 1);
  }
  g.setAttribute('aThick', new THREE.BufferAttribute(thick, 1));
  g.setAttribute('aFade', new THREE.BufferAttribute(fade, 1));
  g.computeVertexNormals();

  mesh.material = material;
  mesh.renderOrder = 51;                 // after the clouds (renderOrder 1, no depth write)
  mesh.frustumCulled = false;
  const pre = new THREE.SkinnedMesh(g, depthOnly);
  pre.bind(mesh.skeleton, mesh.bindMatrix);
  pre.position.copy(mesh.position);
  pre.quaternion.copy(mesh.quaternion);
  pre.scale.copy(mesh.scale);
  pre.renderOrder = 50;
  pre.frustumCulled = false;
  mesh.parent!.add(pre);

  // pose state: rest quaternions of every posable joint
  type Joint = { o: THREE.Object3D; rest: THREE.Quaternion };
  const J = (name: string): Joint => { const o = byName(name); return { o, rest: o.quaternion.clone() }; };
  const fingers = (['index', 'middle', 'ring', 'pinky'] as const).map((f) => ({
    f, joints: [J(JOINTS[f][1]), J(JOINTS[f][2]), J(JOINTS[f][3])],
  }));
  const thumb = [J(JOINTS.thumb[0]), J(JOINTS.thumb[1]), J(JOINTS.thumb[2])];
  const tip = byName(JOINTS.index[4]);
  const markers = [wrist, tip, byName(JOINTS.middle[4]), byName(JOINTS.pinky[4]), byName(JOINTS.thumb[3]),
    byName(JOINTS.index[1]), byName(JOINTS.pinky[1])];

  const q = new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0), Yax = new THREE.Vector3(0, 1, 0);
  const toCam = new THREE.Vector3(), wp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  return {
    root, tip, markers, material,
    setPose(press, time, idle) {
      fingers.forEach(({ f, joints }, i) => joints.forEach((j, k) => {
        const c = CURLS[f];
        const wiggle = Math.sin(time * 0.9 + i * 1.3 + k * 0.6) * 0.06 * idle;
        const curl = deg(c.rest[k] + (c.press[k] - c.rest[k]) * press) + wiggle;
        // WebXR joints: -Z along the bone, +Y toward the back of the hand -> curl is about local X
        j.o.quaternion.copy(j.rest).multiply(q.setFromAxisAngle(X, -curl));
      }));
      // thumb tucked in under the palm
      thumb[0].o.quaternion.copy(thumb[0].rest).multiply(q.setFromAxisAngle(Yax, deg(-12))).multiply(q.setFromAxisAngle(X, deg(-18)));
      thumb[1].o.quaternion.copy(thumb[1].rest).multiply(q.setFromAxisAngle(X, deg(-30)));
      thumb[2].o.quaternion.copy(thumb[2].rest).multiply(q.setFromAxisAngle(X, deg(-25)));
    },
    updateLights(camera) {
      root.getWorldPosition(wp);
      toCam.copy(camera.position).sub(wp).normalize();
      material.uniforms.uL1.value.copy(up).multiplyScalar(1.4).add(toCam).normalize();
      material.uniforms.uL2.value.copy(toCam).negate().addScaledVector(up, 0.5).normalize();
    },
  };
}
