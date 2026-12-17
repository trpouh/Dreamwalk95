/**
 * User settings, persisted to localStorage (best-effort: storage can be
 * unavailable in private windows, so every access is wrapped).
 */
export interface Settings {
  master: number;      // 0..1
  music: number;       // 0..1
  sfx: number;         // 0..1
  sensitivity: number; // multiplier, 0.2..3
  retro: boolean;      // pixelation + post effects
  tv: number;          // "TV effect" 0 off, 1 low, 2 medium, 3 high
  invertY: boolean;
}

const KEY = 'retro-realms-settings';
const DEFAULTS: Settings = { master: 0.8, music: 0.8, sfx: 0.8, sensitivity: 1, retro: true, tv: 2, invertY: false };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { ...DEFAULTS };
}

export const settings: Settings = load();

type Listener = (s: Settings) => void;
const listeners: Listener[] = [];

export function onSettingsChange(fn: Listener): void {
  listeners.push(fn);
  fn(settings);
}

export function updateSettings(patch: Partial<Settings>): void {
  Object.assign(settings, patch);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ }
  for (const l of listeners) l(settings);
}
