/**
 * User settings, persisted to localStorage (best-effort: storage can be
 * unavailable in private windows, so every access is wrapped).
 *
 * Effect settings belong to a scene: each scene has its own defaults and
 * remembers its own changes. `settings` always holds the values in force for
 * the scene on screen, so readers don't need to know the difference.
 */
export interface SceneEffects {
  sfx: number;         // sound effects volume, 0..1
  retro: boolean;      // all post effects on/off
  pixels: number;      // picture: 0 sharp (full resolution), 1 soft (720 lines), 2 chunky (270 lines)
  tv: number;          // "TV effect": 0 off, 1 low, 2 medium, 3 high
}
export interface Settings extends SceneEffects {
  master: number;      // 0..1
  music: number;       // 0..1
  sensitivity: number; // multiplier, 0.2..3
  invertY: boolean;
}

const KEY = 'retro-realms-settings';
const EFFECTS: SceneEffects = { sfx: 0.8, retro: true, pixels: 0, tv: 0 };
const GLOBALS = { master: 0.8, music: 0.8, sensitivity: 1, invertY: false };

interface Stored { globals: Partial<typeof GLOBALS>; scenes: Record<string, Partial<SceneEffects>> }

function load(): Stored {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    // before effects were per scene, everything was stored flat
    const old = raw.globals ?? raw;
    const globals = Object.fromEntries(Object.entries(old).filter(([k]) => k in GLOBALS));
    return { globals, scenes: raw.scenes ?? {} };
  } catch { /* ignore */ }
  return { globals: {}, scenes: {} };
}

const stored = load();
let scene = '';

export const settings: Settings = { ...EFFECTS, ...GLOBALS, ...stored.globals };

type Listener = (s: Settings) => void;
const listeners: Listener[] = [];
const emit = () => { for (const l of listeners) l(settings); };

export function onSettingsChange(fn: Listener): void {
  listeners.push(fn);
  fn(settings);
}

/** Switches to a scene's own effect settings: its defaults plus the user's changes. */
export function useSceneEffects(id: string, defaults: Partial<SceneEffects> = {}): void {
  scene = id;
  Object.assign(settings, EFFECTS, defaults, stored.scenes[id]);
  emit();
}

export function updateSettings(patch: Partial<Settings>): void {
  Object.assign(settings, patch);
  for (const [k, v] of Object.entries(patch)) {
    if (k in EFFECTS) (stored.scenes[scene] ??= {} as Partial<SceneEffects>)[k as 'sfx'] = v as number;
    else stored.globals[k as 'master'] = v as number;
  }
  try { localStorage.setItem(KEY, JSON.stringify(stored)); } catch { /* ignore */ }
  emit();
}
