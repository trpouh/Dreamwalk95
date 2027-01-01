import * as THREE from 'three';

/** Everything printed or lit from behind, on one sheet: [x, y, w, h] in pixels of a 2048 square. */
export const SHEET = {
  drinks: [0, 0, 700, 1360], snacks: [720, 0, 700, 1360], exit: [1440, 0, 600, 200], safety: [1440, 220, 600, 800], times: [1440, 1040, 600, 800],
  muster: [0, 1380, 420, 420], smoke: [440, 1380, 300, 300], cafe: [760, 1380, 660, 220], name: [0, 1820, 1400, 200], phone: [760, 1620, 120, 200], ring: [900, 1620, 200, 180],
  rows: [1430, 1860, 616, 56],
} as const;
export type Print = keyof typeof SHEET;

export function printSheet(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const g = c.getContext('2d')!;
  const at = (k: Print, draw: (w: number, h: number) => void) => { const [x, y, w, h] = SHEET[k]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(w, h); g.restore(); };
  const fill = (s: string | CanvasGradient, x: number, y: number, w: number, h: number) => { g.fillStyle = s; g.fillRect(x, y, w, h); };
  const text = (s: string, x: number, y: number, px: number, color: string, weight = 700, align: CanvasTextAlign = 'left') => { g.font = `${weight} ${px}px "Helvetica Neue", Arial, sans-serif`; g.textAlign = align; g.fillStyle = color; g.fillText(s, x, y); };
  let n = 7;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;

  const cabinet = (w: number, h: number, name: string, tint: string, goods: (x: number, y: number, k: number) => void, rows: number, cols: number) => {
    fill('#14181d', 0, 0, w, h);
    const head = g.createLinearGradient(0, 0, w, 0); head.addColorStop(0, tint); head.addColorStop(1, '#e8eef2');
    fill(head, 20, 20, w - 40, 170);
    text(name, 50, 140, 104, '#fff', 800);
    const back = g.createLinearGradient(0, 210, 0, 1040); back.addColorStop(0, '#dfeaf0'); back.addColorStop(1, '#8fa3ad');
    fill(back, 20, 210, 500, 850);
    const rh = 850 / rows, cw = 500 / cols;
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) { if (rnd() < 0.13) { fill('#59656d', 26 + q * cw, 216 + r * rh, cw - 12, rh - 34); continue; } goods(20 + q * cw + cw / 2, 210 + (r + 1) * rh - 26, r * 3 + Math.floor(q / 2)); }
      fill('#3a4248', 20, 210 + (r + 1) * rh - 26, 500, 26);
      for (let q = 0; q < cols; q++) { fill('#f2f4e8', 28 + q * cw, 210 + (r + 1) * rh - 22, cw - 18, 18); text(`${2 + ((r + q) % 3)}.50`, 20 + q * cw + cw / 2, 210 + (r + 1) * rh - 8, 15, '#222', 600, 'center'); }
    }
    // the side with the buttons
    fill('#262c32', 535, 210, 145, 850);
    fill('#06140b', 552, 240, 112, 56); text('READY', 608, 278, 26, '#62ff9a', 700, 'center');
    for (let i = 0; i < 12; i++) { fill('#aeb7bd', 556 + (i % 3) * 38, 330 + Math.floor(i / 3) * 44, 28, 32); text('123456789C0E'[i], 570 + (i % 3) * 38, 354 + Math.floor(i / 3) * 44, 20, '#111', 700, 'center'); }
    fill('#0a0c0e', 600, 550, 12, 70); fill('#5d666d', 560, 660, 96, 60);
    fill('#07090b', 60, 1110, 420, 170); fill('#2b3238', 60, 1110, 420, 16);
  };
  at('drinks', (w, h) => cabinet(w, h, 'COLD+HOT', '#b3261e', (x, y, k) => {
    const col = ['#c22a22', '#2456a8', '#e2a11c', '#2d8a4a', '#e9e9e4', '#6b3a86', '#d8602a', '#1e8f9c'][k % 8];
    const body = g.createLinearGradient(x - 26, 0, x + 26, 0); body.addColorStop(0, '#0006'); body.addColorStop(0.35, '#fff8'); body.addColorStop(1, '#0008');
    fill(col, x - 26, y - 104, 52, 104); fill('#f4f4f4cc', x - 26, y - 70, 52, 20); fill(body, x - 26, y - 104, 52, 104); fill('#aab2b7', x - 22, y - 112, 44, 9);
  }, 6, 7));
  at('snacks', (w, h) => cabinet(w, h, 'SNACKS', '#1f5f8c', (x, y, k) => {
    const col = ['#d9a21b', '#a32c2c', '#2b6f4a', '#d2d7da', '#7a4320', '#355aa0'][k % 6];
    g.fillStyle = col; g.beginPath(); g.moveTo(x - 40, y); g.lineTo(x - 36, y - 118); g.lineTo(x + 36, y - 118); g.lineTo(x + 40, y); g.fill();
    fill('#ffffff3a', x - 24, y - 112, 14, 108); fill('#fff', x - 28, y - 82, 56, 26); fill('#0003', x - 38, y - 14, 76, 14);
  }, 5, 5));
  at('exit', (w, h) => {
    fill('#0b7a3c', 0, 0, w, h); text('EXIT', 330, 138, 104, '#eafff0', 800);
    g.strokeStyle = '#eafff0'; g.lineWidth = 18; g.lineCap = 'round'; g.beginPath(); g.arc(150, 46, 12, 0, 7); g.moveTo(140, 80); g.lineTo(120, 125); g.lineTo(150, 165); g.moveTo(120, 125); g.lineTo(80, 155); g.moveTo(140, 82); g.lineTo(185, 105); g.moveTo(138, 82); g.lineTo(95, 98); g.stroke();
    text('→', 220, 135, 100, '#eafff0');
  });
  at('safety', (w, h) => {
    fill('#e8e6da', 0, 0, w, h); fill('#c4511c', 0, 0, w, 120); text('SAFETY ON BOARD', 36, 80, 52, '#fff', 800);
    for (let i = 0; i < 4; i++) {
      const y = 165 + i * 152; fill('#cfd6d6', 36, y, 170, 124); g.strokeStyle = '#25343c'; g.lineWidth = 8; g.beginPath(); g.arc(121, y + 30, 14, 0, 7); g.moveTo(121, y + 46); g.lineTo(121, y + 82); g.lineTo(100, y + 112); g.moveTo(121, y + 82); g.lineTo(142, y + 112); g.moveTo(121, y + 56); g.lineTo(90 + i * 4, y + 40 + i * 12); g.moveTo(121, y + 56); g.lineTo(154, y + 74 - i * 14); g.stroke();
      if (i > 0) { g.fillStyle = '#d8641f'; g.fillRect(106, y + 48, 30, 34); }
      text(['Put on warm clothes', 'Take a life jacket', 'Go to your station', 'Wait for the others'][i], 232, y + 55, 34, '#22313a'); fill('#9aa5a8', 232, y + 76, 300 - i * 30, 8); fill('#9aa5a8', 232, y + 94, 240, 8);
    }
  });
  at('times', (w, h) => {
    fill('#dfe4e2', 0, 0, w, h); fill('#17395c', 0, 0, w, 130); text('SUND LINE', 36, 88, 66, '#fff', 800);
    text('Holm', 60, 200, 38, '#17395c'); text('Vesterø', 330, 200, 38, '#17395c');
    ['06:15 07:00', '09:30 10:15', '13:00 13:45', '16:30 17:15', '20:00 20:45', '03:40 04:25'].forEach((r, i) => { const [a, b] = r.split(' '); if (i % 2) fill('#cdd5d4', 36, 222 + i * 78, 528, 78); text(a, 60, 276 + i * 78, 44, '#1b252b', 500); text(b, 330, 276 + i * 78, 44, '#1b252b', 500); });
    text('Crossing time 45 minutes', 60, 750, 32, '#44525a', 500);
  });
  at('muster', (w, h) => { fill('#0b7a3c', 0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 12; g.strokeRect(18, 18, w - 36, h - 36); text('B', w / 2, 270, 240, '#fff', 800, 'center'); text('ASSEMBLY STATION', w / 2, 350, 36, '#fff', 700, 'center'); });
  at('smoke', (w, h) => { fill('#e9e9e4', 0, 0, w, h); fill('#222', 70, 138, 130, 22); fill('#d8641f', 206, 138, 20, 22); g.strokeStyle = '#c0281e'; g.lineWidth = 24; g.beginPath(); g.arc(150, 150, 110, 0, 7); g.moveTo(74, 74); g.lineTo(226, 226); g.stroke(); });
  at('cafe', (w, h) => { fill('#243b45', 0, 0, w, h); text('CAFETERIA', 40, 110, 88, '#efe6cf', 800); text('opens 06:00', 44, 180, 46, '#cfc6b0', 500); });
  at('name', (w, h) => { fill('#c9ccca', 0, 0, w, h); text('M/S HALCYON', w / 2, 150, 150, '#1a2a3a', 800, 'center'); });
  at('phone', (w, h) => { fill('#0a1622', 0, 0, w, h); fill('#2f9e5b', 40, 130, 40, 40); text('41:07', w / 2, 90, 34, '#dfe9ef', 500, 'center'); });
  at('rows', (w, h) => { fill('#e9e9e4', 0, 0, w, h); for (let i = 0; i < 11; i++) text(String(i + 1), 28 + i * 56, 45, 44, '#1b252b', 800, 'center'); });
  at('ring', (w, h) => fill('#c84a1a', 0, 0, w, h));
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** The little display by the cafeteria. It counts. */
export class Board {
  readonly texture: THREE.CanvasTexture;
  private c = document.createElement('canvas');
  private last = '';
  constructor() { this.c.width = 512; this.c.height = 160; this.texture = new THREE.CanvasTexture(this.c); }
  show(minute: number, people: number): void {
    const key = `${minute} ${people}`;
    if (key === this.last) return;
    this.last = key;
    const g = this.c.getContext('2d')!;
    g.fillStyle = '#080502'; g.fillRect(0, 0, 512, 160);
    g.font = '700 44px "Courier New", monospace'; g.fillStyle = '#ffa52e';
    g.fillText(`04:${String(minute).padStart(2, '0')}  VESTERØ`, 18, 50); g.fillText(minute < 25 ? `ARRIVAL  ${String(25 - minute).padStart(2, ' ')} MIN` : 'LANDING', 18, 98); g.fillText(`ON BOARD    ${String(people).padStart(3, '0')}`, 18, 146);
    // rows of little lamps
    g.fillStyle = '#080502'; for (let y = 0; y < 160; y += 4) g.fillRect(0, y, 512, 1); for (let x = 0; x < 512; x += 4) g.fillRect(x, 0, 1, 160);
    this.texture.needsUpdate = true;
  }
}
