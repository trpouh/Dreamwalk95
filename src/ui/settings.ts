import { h, win } from './dom';
import { settings, updateSettings, type Settings } from '../core/settings';

/**
 * Settings window: what applies everywhere, then the effects of one scene.
 * `onClose` returns to whatever opened it.
 */
export function settingsWindow(sceneName: string, onClose: () => void, blip: () => void): HTMLDivElement {
  const slider = (label: string, key: keyof Settings, min: number, max: number, step: number, fmt: (v: number) => string) => {
    const val = h('span.v', {}, fmt(settings[key] as number));
    const input = h<HTMLInputElement>('input', { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-label': label });
    input.value = String(settings[key]);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      val.textContent = fmt(v);
      updateSettings({ [key]: v } as Partial<Settings>);
    });
    return [h('span', {}, label), input, val];
  };
  const check = (label: string, key: keyof Settings) => {
    const input = h<HTMLInputElement>('input', { type: 'checkbox' });
    input.checked = settings[key] as boolean;
    input.addEventListener('change', () => { updateSettings({ [key]: input.checked } as Partial<Settings>); blip(); });
    return h('label.chk', { class: 'chk' }, input, label);
  };
  const pct = (v: number) => `${Math.round(v * 100)}`;
  return win('Settings', [
    h('div.set', {},
      ...slider('Master volume', 'master', 0, 1, 0.01, pct),
      ...slider('Music volume', 'music', 0, 1, 0.01, pct),
      ...slider('Mouse sensitivity', 'sensitivity', 0.2, 3, 0.05, (v) => v.toFixed(2)),
      check('Invert mouse Y', 'invertY'),
    ),
    h('h2.setHead', {}, `Only in ${sceneName}`),
    h('div.set', {},
      ...slider('Sound effects', 'sfx', 0, 1, 0.01, pct),
      ...slider('Pixel size', 'pixels', 0, 2, 1, (v) => ['none', 'fine', 'big'][v] ?? ''),
      ...slider('TV effect', 'tv', 0, 3, 1, (v) => ['off', 'low', 'med', 'high'][v] ?? ''),
      check('Retro effects', 'retro'),
    ),
    h('div.row', {}, h('button.btn', { click: () => { blip(); onClose(); } }, 'OK')),
  ], 'small');
}
