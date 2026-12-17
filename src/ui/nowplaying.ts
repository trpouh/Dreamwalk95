/** "Now playing" label: pops in when a piece starts, then dims. */
let dimTimer = 0;
export function showNowPlaying(title: string): void {
  const el = document.getElementById('nowplaying')!;
  el.textContent = `♪ Now playing: ${title}`;
  el.classList.remove('dim');
  el.classList.add('on');
  window.clearTimeout(dimTimer);
  dimTimer = window.setTimeout(() => { el.classList.remove('on'); el.classList.add('dim'); }, 8000);
}
