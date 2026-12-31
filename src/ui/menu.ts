import { h, win } from './dom';
import type { SceneDef } from '../scenes/types';

/**
 * Title screen: the game's name and a plain list of worlds. The world under
 * the cursor plays live behind it (see main.ts).
 */

export interface MenuHandlers {
  pick(def: SceneDef): void;
  /** A world was hovered or focused. */
  preview(def: SceneDef): void;
  settings(): void;
  credits(): void;
  blip(): void;
  /** Set when a game is in progress. */
  resume?: () => void;
}

export function mainMenu(defs: SceneDef[], selected: SceneDef, hd: MenuHandlers): HTMLDivElement {
  const worlds = defs.map((d) => {
    const show = () => {
      for (const b of worlds) b.classList.toggle('on', b === btn);
      hd.preview(d);
    };
    const btn: HTMLElement = h('button.world', { click: () => { hd.blip(); hd.pick(d); }, mouseenter: show, focus: show, title: d.mood }, d.name);
    btn.classList.toggle('on', d === selected);
    return btn;
  });
  const link = (label: string, fn: () => void) => h('button.link', { click: () => { hd.blip(); fn(); } }, label);
  return h<HTMLDivElement>('div.menu', {},
    h('h1', {}, 'Dreamwalk 95'),
    h('nav', { 'aria-label': 'Worlds' }, ...worlds),
    h('div.links', {}, ...(hd.resume ? [link('Resume', hd.resume)] : []), link('Settings', hd.settings), link('Credits', hd.credits)),
  );
}

export function pauseWindow(a: { resume(): void; change(): void; settings(): void; quit(): void; blip(): void }): HTMLDivElement {
  const b = (label: string, fn: () => void) => h('button.btn', { click: () => { a.blip(); fn(); } }, label);
  return win('Paused', [
    h('div.col', {}, b('Resume', a.resume), b('Change scene', a.change), b('Settings…', a.settings), b('Quit to menu', a.quit)),
    h('div.keys', {}, 'WASD move · Shift faster · Space jump / swim up · C dive · E use · F lantern · R call your craft or horse · S drop / W step in The Clearing · M mute · P PS1 mode'),
  ], 'small');
}

/** About / credits screen (attribution for the one imported asset, see CREDITS.md). */
export function creditsWindow(close: () => void, blip: () => void): HTMLDivElement {
  const a = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
  return win('About / Credits', [
    h('p', { style: 'margin:0 0 10px;font-size:13px' },
      'Dreamwalk 95: everything is made in code (textures, models, music, sound), except the glass hand.'),
    h('p', { style: 'margin:0 0 6px;font-size:13px' }, h('b', {}, 'Glass hand model')),
    h('p', { style: 'margin:0 0 10px;font-size:12px;line-height:1.5' },
      '"generic-hand" from ', a('https://github.com/immersive-web/webxr-input-profiles/tree/main/packages/assets/profiles/generic-hand', 'WebXR Input Profiles'),
      ', © 2019 Amazon, ', a('https://github.com/immersive-web/webxr-input-profiles/blob/main/packages/assets/LICENSE.md', 'MIT License'),
      '. Material replaced with a custom glass shader and re-posed at runtime.'),
    h('p', { style: 'margin:0;font-size:11px;color:#3c3466' }, 'Full license texts: CREDITS.md'),
    h('div.row', {}, h('button.btn', { click: () => { blip(); close(); } }, 'OK')),
  ], 'small');
}
