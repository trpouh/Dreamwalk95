/**
 * Screen transitions: a plain fade to black, and a VHS-style glitch
 * (procedural noise + colour-bar texture, skew and hue jumps via CSS).
 */
const fadeEl = () => document.getElementById('fade')!;
const vhsEl = () => document.getElementById('vhs')!;

/** Paints a 256×256 tile of static, tracking lines and a few colour bars. */
function vhsTexture(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const img = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    const band = Math.random() < 0.06 ? 1 : 0;
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const v = Math.random() * 255 * (band ? 1 : 0.75);
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const bars = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
  const y0 = 90 + Math.random() * 60;
  bars.forEach((col, i) => { g.fillStyle = col; g.globalAlpha = 0.55; g.fillRect((i * 256) / 7, y0, 256 / 7, 26); });
  return c.toDataURL();
}

let vhsReady = false;

/** VHS glitch for ~1 s; `mid` runs at the moment the screen is fully covered. */
export function vhsTransition(mid: () => void): void {
  const el = vhsEl();
  if (!vhsReady) { el.style.backgroundImage = `url(${vhsTexture()})`; vhsReady = true; }
  const f = fadeEl();
  el.classList.remove('run');
  void el.offsetWidth; // restart the animation
  el.classList.add('run');
  f.classList.add('on');
  window.setTimeout(() => { mid(); }, 420);
  window.setTimeout(() => f.classList.remove('on'), 520);
  window.setTimeout(() => el.classList.remove('run'), 1050);
}

/** Fade to black, run `mid`, fade back in. */
export function fadeThrough(mid: () => void, seconds = 0.5): void {
  const f = fadeEl();
  f.style.transitionDuration = `${seconds}s`;
  f.classList.add('on');
  window.setTimeout(() => {
    mid();
    window.setTimeout(() => f.classList.remove('on'), 120);
  }, seconds * 1000);
}
