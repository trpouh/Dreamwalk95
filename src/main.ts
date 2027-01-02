import './core/init'; // must be first: disables colour management before any THREE.Color exists
import './ui/styles.css';
import * as THREE from 'three';
import { RetroRenderer } from './core/retro';
import { installInput, input, requestLock } from './core/input';
import { settings, onSettingsChange, useSceneEffects } from './core/settings';
import { AudioEngine } from './audio/engine';
import { SCENES } from './scenes';
import type { GameScene, SceneDef, SceneContext } from './scenes/types';
import { mainMenu, pauseWindow, creditsWindow } from './ui/menu';
import { settingsWindow } from './ui/settings';
import { showNowPlaying } from './ui/nowplaying';
import { vhsTransition, fadeThrough } from './ui/transition';
import { HandViewer } from './ui/handViewer';

/**
 * Entry point: renderer, game state machine (menu / play / pause), the
 * scene registry, audio and UI wiring, and the frame loop.
 */

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui')!;
const hud = document.getElementById('hud')!;
const hintEl = document.getElementById('hint')!;
const goalEl = document.getElementById('goal')!;
const promptEl = document.getElementById('prompt')!;

let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch {
  ui.innerHTML = '<div class="win small"><div class="titlebar">Error</div><div class="body">This page needs WebGL.</div></div>';
  throw new Error('WebGL unavailable');
}
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

const retro = new RetroRenderer(renderer);
const audio = new AudioEngine();
audio.onNowPlaying = showNowPlaying;
installInput(canvas);

/* ---------------- scenes ---------------- */

const ctx: SceneContext = { audio, renderer, fade: fadeThrough };
const built = new Map<string, GameScene>();

/** Scenes are built on first use; the menu builds the rest while idle. */
function getScene(def: SceneDef): GameScene {
  let s = built.get(def.id);
  if (!s) {
    s = def.create(ctx);
    s.camera.aspect = window.innerWidth / window.innerHeight;
    s.camera.updateProjectionMatrix();
    built.set(def.id, s);
    if (s.loading) {
      const mine = waiting = s;
      void s.loading.finally(() => { if (waiting === mine) waiting = null; });
    }
  }
  return s;
}
let waiting: GameScene | null = null;
function buildAhead(): void {
  const next = SCENES.find((d) => !built.has(d.id));
  if (!next) return;
  // the world on screen comes first
  if (waiting) { window.setTimeout(buildAhead, 100); return; }
  // never stall a running game: wait until the player is back in a menu
  if (state === 'menu') {
    const s = getScene(next);
    void renderer.compileAsync(s.scene, s.camera);
  }
  window.setTimeout(buildAhead, 400);
}

/* ---------------- state machine ---------------- */

type State = 'menu' | 'play' | 'pause' | 'viewer';
let state: State = 'menu';
let current: GameScene | null = null;
/** World shown behind the menu. */
let preview: SceneDef = SCENES[0];
let previewTimer = 0;
let viewer: HandViewer | null = null;

/** Debug hand viewer (J or ?debug=hand): the glass hand alone, with orbit controls. */
function openViewer(): void {
  state = 'viewer';
  if (document.pointerLockElement) document.exitPointerLock();
  viewer = new HandViewer(canvas, closeViewer);
  showUI(viewer.panel);
  hint('');
}
function closeViewer(): void {
  viewer?.dispose();
  viewer = null;
  openMenu();
}

function showUI(node: Node | null): void {
  ui.replaceChildren(...(node ? [node] : []));
  ui.classList.toggle('hidden', !node);
  // move focus into the window for keyboard users
  const el = node as HTMLElement | null;
  (el?.querySelector<HTMLElement>('[data-focus]') ?? el?.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
}

function hint(text: string): void {
  if (hintEl.textContent !== text) hintEl.textContent = text;
}

function showGoal(text: string): void {
  if (goalEl.textContent === text) return;
  goalEl.textContent = text;
  goalEl.classList.remove('new');
  void goalEl.offsetWidth; // starts the animation again
  goalEl.classList.toggle('new', !!text);
}

const blip = () => audio.blip();

function showPreview(def: SceneDef): void {
  preview = def;
  const s = getScene(def);
  if (s !== current) s.enter();
  useSceneEffects(def.id, def.effects);
  retro.setPost(s.post);
}

function openMenu(): void {
  state = 'menu';
  audio.events = false;
  const playing = current && SCENES.find((d) => built.get(d.id) === current);
  showPreview(playing || preview);
  showUI(mainMenu(SCENES, preview, {
    pick, blip,
    preview: (def) => {
      // small delay, so sweeping across the list doesn't load every world
      window.clearTimeout(previewTimer);
      if (def !== preview) previewTimer = window.setTimeout(() => { if (state === 'menu') showPreview(def); }, 120);
    },
    settings: () => openSettings(openMenu),
    credits: () => showUI(creditsWindow(openMenu, blip)),
    resume: playing ? () => {
      window.clearTimeout(previewTimer);
      showPreview(playing);
      state = 'pause';
      requestLock(canvas);
    } : undefined,
  }));
  hint('');
}

function openSettings(back: () => void): void {
  showUI(settingsWindow(preview.name, back, blip));
}

function openPause(): void {
  state = 'pause';
  hint('');
  showUI(pauseWindow({
    blip,
    resume: () => requestLock(canvas),
    change: openMenu,
    settings: () => openSettings(openPause),
    quit,
  }));
}

function quit(): void {
  vhsTransition(() => { current = null; setAddress(null); audio.play('menu'); openMenu(); });
}

/** The world named in the address (#aero), if any. */
function addressed(): SceneDef | undefined {
  return SCENES.find((d) => d.id === location.hash.slice(1).toLowerCase());
}

/** Keeps the address and tab title on the current world, so it can be bookmarked. */
function setAddress(def: SceneDef | null): void {
  history.replaceState(null, '', def ? `#${def.id}` : location.pathname + location.search);
  document.body.dataset.world = def?.id ?? ''; // for styles that depend on the world
  document.title = def ? `${def.name} · Dreamwalk 95` : 'Dreamwalk 95';
}

function pick(def: SceneDef): void {
  audio.start();
  requestLock(canvas); // must happen inside the click (user gesture)
  enterWorld(def);
}

/** Also used without a click (bookmarks): then the first click locks the mouse and starts the sound. */
function enterWorld(def: SceneDef): void {
  vhsTransition(() => {
    setAddress(def);
    const s = getScene(def);
    window.clearTimeout(previewTimer);
    preview = def;
    audio.events = true;
    current = s;
    s.enter();
    useSceneEffects(def.id, def.effects);
    retro.setPost(s.post);
    audio.play(s.music);
    showUI(null);
    state = 'play';
  });
}

document.addEventListener('pointerlockchange', () => {
  if (input.locked) {
    if (state === 'pause' || state === 'play') {
      state = 'play';
      audio.events = true;
      showUI(null);
    }
  } else if (state === 'play') {
    openPause();
  }
});
// address edited, or a bookmark opened in this tab
window.addEventListener('hashchange', () => {
  const def = addressed();
  if (viewer) closeViewer();
  if (def) enterWorld(def);
  else if (current) quit();
});
canvas.addEventListener('click', () => {
  if (state === 'play' && !input.locked) requestLock(canvas);
});
// Browsers only allow audio after a gesture, may refuse the first one, and can
// pause it later (sleep, device change): every click or key (re)starts it.
for (const type of ['pointerdown', 'click', 'keydown']) {
  window.addEventListener(type, () => { if (!audio.running) audio.start(); });
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyJ' && !e.repeat) { if (viewer) closeViewer(); else openViewer(); return; }
  if (e.code === 'KeyM') audio.toggleMute();
  if (state !== 'play') return;
  if (e.code === 'KeyP') retro.ps1 = !retro.ps1;
  else if (!e.repeat) current?.onKey?.(e.code);
});

onSettingsChange((s) => {
  audio.setVolumes(s);
  retro.retro = s.retro;
  retro.tvLevel = s.tv;
  retro.pixels = s.pixels;
});

const resize = () => retro.setSize(window.innerWidth, window.innerHeight, [...built.values()].map((s) => s.camera));
window.addEventListener('resize', resize);
resize();

audio.play('menu'); // queued until the first user gesture starts the AudioContext
if (new URLSearchParams(location.search).get('debug') === 'hand') openViewer();
else {
  const def = addressed();
  if (def) {
    preview = def; // so the first world isn't built just to be skipped
    enterWorld(def);
  } else openMenu();
}
window.setTimeout(buildAhead, 600);

/* ---------------- frame loop ---------------- */

let last = performance.now();
let time = 0;
function frame(now: number) {
  // clamp dt so a background tab doesn't teleport the player through walls
  const dt = Math.min((now - last) / 1000, 1 / 20);
  last = now;
  time += dt;

  if (viewer) {
    viewer.render(renderer, time);
  } else if (state === 'menu' || !current) {
    const s = getScene(preview);
    s.update(dt, time, false);
    // look around slowly
    s.camera.rotation.y += Math.sin(time * 0.12) * 0.07;
    s.camera.updateMatrixWorld();
    retro.render(s.scene, s.camera, time);
  } else {
    current.update(dt, time, state === 'play' && input.locked);
    retro.render(current.scene, current.camera, time);
  }
  const playing = state === 'play' && current;
  audio.setMuffled(!!playing && playing.player.headUnder);
  promptEl.textContent = playing ? playing.prompt?.() ?? '' : '';
  showGoal(playing ? playing.goal ?? '' : '');
  // the controls stay on screen; some worlds change them as you go
  if (playing) hint(input.locked ? playing.hint ?? '' : 'CLICK TO PLAY');
  hud.textContent = state === 'play'
    ? `[P] PS1 ${retro.ps1 ? 'ON' : 'OFF'}   [M] SOUND ${audio.isMuted || !audio.running ? 'OFF' : 'ON'}${settings.retro ? '' : '   RETRO OFF'}`
    : '';
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Debug handle for poking at things from the console.
(window as unknown as { __game: unknown }).__game = { built, retro, audio, openPause, openMenu, openSettings, openViewer, get viewer() { return viewer; }, get current() { return current; }, get state() { return state; } };
