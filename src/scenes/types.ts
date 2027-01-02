import type * as THREE from 'three';
import type { Player } from '../core/player';
import type { PostFX } from '../core/retro';
import type { SceneEffects } from '../core/settings';
import type { AudioEngine } from '../audio/engine';

/** Services a scene can use while it runs. */
export interface SceneContext {
  audio: AudioEngine;
  /** For one-off GPU work at build time (e.g. environment maps). */
  renderer: THREE.WebGLRenderer;
  /** Fades the screen to black, runs `mid`, then fades back in. */
  fade(mid: () => void, seconds?: number): void;
}

/** A running scene instance. Built once, then re-entered as needed. */
export interface GameScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  player: Player;
  /** Post-processing look while this scene is on screen. */
  post: PostFX;
  /** The controls, always on screen while you play. May change as you go. */
  hint?: string;
  /** What there is to do, if anything: one quiet line in the corner. '' once it is done. */
  goal?: string;
  /** Id of the soundtrack preset in audio/presets (see audio/presets/index.ts). */
  music: string;
  /** Resets the player to the start position. Called each time the scene is entered. */
  enter(): void;
  /** Settles when a scene that fetches files has everything on screen. */
  loading?: Promise<unknown>;
  /** Per-frame update. `active` is false while paused / in menus. */
  update(dt: number, time: number, active: boolean): void;
  /** Internals exposed on window.__game.current for console debugging. */
  debug?: Record<string, unknown>;
  /** Short on-screen prompt for what the player is looking at ('' = none). */
  prompt?(): string;
  /** Optional key handler while playing (keydown `code`). */
  onKey?(code: string): void;
}

/** Registry entry: everything the menu needs plus a factory. */
export interface SceneDef {
  id: string;
  name: string;
  /** One inviting sentence, shown under the name in the menu. */
  blurb: string;
  /** This scene's default effect settings; the player can change them per scene. */
  effects?: Partial<SceneEffects>;
  create(ctx: SceneContext): GameScene;
}
