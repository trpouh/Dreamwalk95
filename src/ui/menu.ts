import { h, win } from './dom';
import type { SceneDef } from '../scenes/types';

/**
 * Title screen: a small list of worlds, and beside it the name of the
 * selected one and a line about it. That world plays live behind it (see main.ts).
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
  const name = h('h2', {}), blurb = h('p', {});
  let at = Math.max(0, defs.indexOf(selected));
  const mark = (i: number) => {
    at = i;
    worlds.forEach((b, k) => b.classList.toggle('on', k === i));
    name.textContent = defs[i].name;
    blurb.textContent = defs[i].blurb;
  };
  const worlds: HTMLElement[] = defs.map((d, i) => {
    const show = () => { mark(i); hd.preview(d); };
    return h('button.world', { click: () => { hd.blip(); hd.pick(d); }, mouseenter: show, focus: show }, d.name);
  });
  mark(at);
  // the window hands the focus to this one (see showUI in main.ts)
  worlds[at].dataset.focus = '';
  const keys = (e: Event) => {
    const code = (e as KeyboardEvent).code, last = worlds.length - 1;
    const to = code === 'ArrowDown' ? Math.min(last, at + 1) : code === 'ArrowUp' ? Math.max(0, at - 1) : code === 'Home' ? 0 : code === 'End' ? last : -1;
    if (to < 0) return;
    e.preventDefault();
    worlds[to].focus({ preventScroll: true });
    worlds[to].scrollIntoView({ block: 'nearest' });
  };
  const link = (label: string, fn: () => void) => h('button.link', { click: () => { hd.blip(); fn(); } }, label);
  const list = h('nav', { 'aria-label': 'Worlds', keydown: keys }, ...worlds);
  requestAnimationFrame(() => worlds[at].scrollIntoView({ block: 'center' }));
  return h<HTMLDivElement>('div.menu', {},
    h('h1', {}, 'Dreamwalk 95'),
    list,
    h('div.about', { 'aria-live': 'polite' }, name, blurb),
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
      'Dreamwalk 95: everything is made in code (textures, models, music, sound), except the glass hand, some photographed surfaces and one photographed morning.'),
    h('p', { style: 'margin:0 0 6px;font-size:13px' }, h('b', {}, 'Glass hand model')),
    h('p', { style: 'margin:0 0 10px;font-size:12px;line-height:1.5' },
      '"generic-hand" from ', a('https://github.com/immersive-web/webxr-input-profiles/tree/main/packages/assets/profiles/generic-hand', 'WebXR Input Profiles'),
      ', © 2019 Amazon, ', a('https://github.com/immersive-web/webxr-input-profiles/blob/main/packages/assets/LICENSE.md', 'MIT License'),
      '. Material replaced with a custom glass shader and re-posed at runtime.'),
    h('p', { style: 'margin:0 0 10px;font-size:12px;line-height:1.5' }, 'Concrete, plaster, bark, rusting paint, rock, moss and the morning in The Drowned Ring, The Spillway, The Rain Gate and The Woodpecker: ', a('https://polyhaven.com', 'Poly Haven'), ', CC0.'),
    h('p', { style: 'margin:0;font-size:11px;color:#3c3466' }, 'Full license texts: CREDITS.md'),
    h('div.row', {}, h('button.btn', { click: () => { blip(); close(); } }, 'OK')),
  ], 'small');
}
