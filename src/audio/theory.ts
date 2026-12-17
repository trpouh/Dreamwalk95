/**
 * Tiny bit of music theory: chord qualities as semitone sets, voicing with
 * simple voice-leading, and quantizing arbitrary pitches to chord tones.
 */

export const QUALITIES = {
  maj7: [0, 4, 7, 11],
  maj9: [0, 4, 7, 11, 14],
  add9: [0, 4, 7, 14],
  sus2: [0, 2, 7, 14],
  min7: [0, 3, 7, 10],
  min9: [0, 3, 7, 10, 14],
  min11: [0, 3, 7, 10, 17],
  dom9: [0, 4, 7, 10, 14],
  min: [0, 3, 7, 12],
  minAdd9: [0, 3, 7, 14],
  dim: [0, 3, 6, 12],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
} as const;
export type Quality = keyof typeof QUALITIES;

/** A chord relative to the piece's key: `root` in semitones above the tonic. */
export interface Chord { root: number; q: Quality }

/** Small, harmless substitutions used for random variation. */
const SUBS: Partial<Record<Quality, Quality[]>> = {
  maj7: ['maj9', 'add9'],
  maj9: ['maj7', 'add9'],
  add9: ['maj7', 'sus2'],
  min7: ['min9', 'min11'],
  min9: ['min7', 'min11'],
  sus2: ['add9'],
};
export function vary(c: Chord, chance: number): Chord {
  const s = SUBS[c.q];
  if (!s || Math.random() > chance) return c;
  return { root: c.root, q: s[Math.floor(Math.random() * s.length)] };
}

/** All chord tones (MIDI) of `rootMidi`+`q` inside [lo, hi], ascending. */
export function chordTones(rootMidi: number, q: Quality, lo: number, hi: number): number[] {
  const pcs = new Set(QUALITIES[q].map((i) => (rootMidi + i) % 12));
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) if (pcs.has(((m % 12) + 12) % 12)) out.push(m);
  return out;
}

/**
 * Voices a chord as 4 notes near `center`, choosing the inversion that moves
 * the least from `prev` (or sits closest to `center` when there is no prev).
 */
export function voice(rootMidi: number, q: Quality, center: number, prev?: number[]): number[] {
  const ints = [...QUALITIES[q]].slice(0, 5);
  // drop the 5th on 5-note chords: it adds little colour and costs a voice
  const use = ints.length > 4 ? ints.filter((i) => i !== 7) : ints;
  let best: number[] = [];
  let bestCost = Infinity;
  for (let inv = 0; inv < use.length; inv++) {
    for (let oct = -2; oct <= 2; oct++) {
      const notes = use.map((i, k) => rootMidi + i + (k < inv ? 12 : 0) + oct * 12).sort((a, b) => a - b);
      const mid = (notes[0] + notes[notes.length - 1]) / 2;
      let cost = Math.abs(mid - center) * 0.6;
      if (prev) cost += notes.reduce((s, n, i) => s + Math.abs(n - (prev[i] ?? n)), 0) * 0.5;
      if (cost < bestCost) { bestCost = cost; best = notes; }
    }
  }
  return best;
}

/** Nearest member of `tones` to `m`. */
export function quantize(m: number, tones: number[]): number {
  let best = tones[0];
  for (const t of tones) if (Math.abs(t - m) < Math.abs(best - m)) best = t;
  return best;
}

export const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
