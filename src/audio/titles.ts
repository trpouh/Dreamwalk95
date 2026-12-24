import { pick } from './theory';

/** Random track-name generators for the "Now playing" label. */

/** ASCII -> full-width forms (the classic vaporwave "ＡＥＳＴＨＥＴＩＣ" look). */
export function fullwidth(s: string): string {
  return [...s].map((ch) => {
    const c = ch.charCodeAt(0);
    if (ch === ' ') return '　';
    return c >= 0x21 && c <= 0x7e ? String.fromCharCode(c + 0xfee0) : ch;
  }).join('');
}

const V_A = ['Cloud', 'Plaza', 'Memory', 'Lobby', 'Pastel', 'Crystal', 'Ocean', 'Window', 'Mall', 'Sunset',
  'Floppy', 'Dream', 'Chrome', 'Palm', 'Aqua', 'Lagoon', 'Silk', 'Neon', 'Satellite', 'Velvet', 'Marble',
  'Echo', 'Hologram', 'Keyboard', 'Sky', 'Glass', 'Atrium', 'Fountain'];
const V_B = ['Dreams', 'Lounge', 'Online', 'Paradise', 'Forever', 'Garden', 'Tower', 'Drive', 'Access',
  'Horizon', 'Reverie', 'Systems', 'Utopia', 'Romance', 'Visions', 'Hotline', 'Escalator', 'Screensaver'];
const V_JP = ['夢', '空', '雲', '海', '東京', '永遠', '記憶', '青い', '光', '未来', 'リゾート', 'エコー'];
const V_SUFFIX = ['.wav', '™', '(1994)', '(Slowed)', '∞', '+', '95', 'II', '(Demo Tape)', '(Plaza Mix)', '(Side A)', 'Ver. 2.1'];

export function vaporTitle(): string {
  const a = pick(V_A), b = pick(V_B);
  switch (Math.floor(Math.random() * 4)) {
    case 0: return `${fullwidth(`${a} ${b}`)} ${pick(V_JP)}`;
    case 1: return `${a} ${b} ${pick(V_SUFFIX)}`;
    case 2: return `${pick(V_JP)} ${fullwidth(a.toUpperCase())} ${pick(V_SUFFIX)}`;
    default: return `${a.toLowerCase()}_${b.toLowerCase()}${pick(['.wav', '.mid', '.aiff', '.exe'])}`;
  }
}

const D_A = ['Requiem', 'Litany', 'Vigil', 'Hymn', 'Lament', 'Nocturne', 'Elegy', 'Psalm', 'Dirge', 'Vespers'];
const D_B = ['Wet Stone', 'the Hollow Bell', 'the Last Lantern', 'the Crooked Gate', 'Sleeping Firs',
  'a Pale Moon', 'the Unnamed', 'Ravens', 'the Iron Fence', 'Old Roots', 'Moss and Marble'];
const D_SUFFIX = ['', '', '(Side B)', '— Movement II', '(Night Version)', '(Tower Recording)'];

export function darkTitle(): string {
  return `${pick(D_A)} ${pick(['for', 'of', 'beneath'])} ${pick(D_B)} ${pick(D_SUFFIX)}`.trim();
}

const R_A = ['Stairwell', 'Snowfall', 'Third Floor', 'Water Tower', 'Empty Ward', 'Room 302', 'Static', 'The Man on the Roof', 'Cold Radiator'];
const R_B = ['(Unlocked)', '(4 a.m.)', '(Nobody Home)', '', '', '(Memory Card 2)', '(Rooftop Tape)'];

export function roofTitle(): string {
  return `${pick(R_A)} ${pick(R_B)}`.trim();
}

const W_A = ['Sunken', 'Tidal', 'Coral', 'Midnight', 'Lantern', 'Drowned', 'Blue', 'Glass'];
const W_B = ['Sanctuary', 'Staircase', 'Choir', 'Current', 'Altar', 'Reef', 'Temple', 'Spiral'];

export function waterTitle(): string {
  return `${pick(W_A)} ${pick(W_B)} ${pick(['水域', '~ Stage 4', '~ Deep Zone', '(Save Point)', ''])}`.trim();
}

const A_A = ['Aqua', 'Glass', 'Blue Sky', 'Gloss', 'Bubble', 'Clearwater', 'Skyline', 'Morpho', 'Greenhouse', 'Sunbeam'];
const A_B = ['Drive', 'Break', 'Horizon', 'Media Center', 'Atrium', 'Transit', 'Photosynthesis', 'Interface', 'Weather'];

export function aeroTitle(): string {
  return `${pick(A_A)} ${pick(A_B)} ${pick(['(168 bpm)', '(Jungle Mix)', '(Atmospheric Mix)', '2006', 'v7.0', ''])}`.trim();
}

const L_A = ['Long Baseline', 'Hydrogen Line', 'Salt Flat', 'Azimuth', 'Carrier Wave', 'Quiet Sun', 'Dish 04', 'Far Field', 'Right Ascension', 'Night Shift'];
const L_B = ['1420 MHz', '(No Reply)', '(Signal Lost)', '(Tape 7)', 'Drift', '(Listening)', ''];

export function arrayTitle(): string {
  return `${pick(L_A)} ${pick(L_B)}`.trim();
}

const S_A = ['Winter Station', 'Signal Lamp', 'Black Ice', 'Horn No. 2', 'Night Watch', 'Shore Lead', 'Whiteout', 'Low Visibility', 'The Long Tone', 'Warm Window'];
const S_B = ['(78° N)', '(No Relief)', '(First Shift)', '(03:40)', '(Log Entry)', '(Generator Room)', ''];

export function stationTitle(): string {
  return `${pick(S_A)} ${pick(S_B)}`.trim();
}
