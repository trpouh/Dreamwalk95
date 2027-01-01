/**
 * Everything on board woven into one line. Even steps belong to the four
 * instruments, odd steps to the ship's own sounds, and every step to exactly one
 * of them, so each sounds only in the gaps of the others. Instruments go round
 * the chord in circles of different lengths, and the sounds move on by one place
 * per chord, so the line never settles.
 * No imports, tested by tests/weave.test.ts.
 */
export type Tone = 'low' | 'second' | 'box' | 'pluck';
export type Noise = 'steel' | 'cough' | 'knock' | 'click' | 'heart' | 'scrape' | 'breath' | 'string';
export type Part = Tone | Noise;
/** `note` is 0 for sounds without a pitch. */
export interface Woven { step: number; part: Part; note: number; vel: number }
export const STEPS = 32;
/** The last steps of every chord are silent, to breathe. */
export const REST = 4;
const TONES: readonly Tone[] = ['low', 'second', 'box', 'second', 'low', 'pluck', 'second', 'box'];
const NOISES: readonly Noise[] = ['steel', 'heart', 'knock', 'cough', 'string', 'click', 'heart', 'scrape', 'knock', 'breath'];
const CIRCLE: Record<Tone, readonly number[]> = { low: [0, 2, 1], second: [3, 1, 2, 3, 0], box: [2, 3, 1, 3, 0, 1, 2], pluck: [0, 0, 1, 0] };
const OCTAVE: Record<Tone, number> = { low: 0, second: 12, box: 24, pluck: -12 };
/** How much of each goes when the passengers go: the second piano and the coughs are theirs. */
const LOSS: Partial<Record<Part, number>> = { low: 0.2, second: 1, box: 0.5, pluck: 0.1, cough: 1, click: 0.4 };
/** From how empty a ship on a sound joins in. */
const FROM: Partial<Record<Part, number>> = { breath: 0.2, scrape: 0.3, string: 0.4, heart: 0.6 };

/** `gone` 0..1: how many have left. `calm`: the instruments alone, when the ship may land. */
export function weave(chord: readonly number[], turn: number, gone: number, calm = false, dice: () => number = Math.random): Woven[] {
  const out: Woven[] = [], count: Record<Tone, number> = { low: 0, second: 0, box: 0, pluck: 0 };
  for (let step = 0; step < STEPS - REST; step++) {
    const half = step >> 1, vel = 0.5 + 0.5 * Math.sin((Math.PI * (step + 1)) / (STEPS - REST + 1));
    if (step % 2) {
      const part = NOISES[(half + turn) % NOISES.length];
      if (!calm && gone >= (FROM[part] ?? 0) && dice() >= gone * (LOSS[part] ?? 0)) out.push({ step, part, note: part === 'string' ? chord[3] + 24 + (half % 2) : 0, vel });
      continue;
    }
    const part = TONES[half % TONES.length], circle = CIRCLE[part], k = count[part]++ + turn * 5;
    if (dice() >= gone * (LOSS[part] ?? 0)) out.push({ step, part, note: chord[circle[k % circle.length] % chord.length] + OCTAVE[part], vel });
  }
  return out;
}
