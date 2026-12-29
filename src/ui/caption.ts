import { h } from './dom';

/** A line or two of text a world wants you to read, low on the screen. */

let box: HTMLElement | null = null, timer = 0;

export function caption(text: string, seconds = 0): void {
  if (!box) {
    box = h('div', { 'aria-live': 'polite' });
    box.id = 'caption';
    document.body.append(box);
  }
  window.clearTimeout(timer);
  if (text) box.textContent = text;
  box.classList.toggle('on', !!text);
  if (text && seconds) timer = window.setTimeout(() => caption(''), seconds * 1000);
}
