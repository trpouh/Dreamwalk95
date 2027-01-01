/**
 * Four hands woven into one line: every step belongs to exactly one of them, so
 * each sounds only in the gaps of the others. Each goes round the chord in a
 * circle of its own length, so the line never settles. Speech is woven the same
 * way: two sentences, word by word, one in the gaps of the other.
 * No imports, tested by tests/weave.test.ts.
 */
export type Hand = 0 | 1 | 2 | 3;
export interface Woven { step: number; part: Hand; note: number; vel: number }
export interface Spoken { step: number; voice: 0 | 1; word: string }
export const STEPS = 32;
/** The last steps of every chord are silent, to breathe. */
const REST = 3;
/** Whose step it is: low piano, second piano, music box, plucked string. */
const TURNS: readonly Hand[] = [0, 1, 2, 1, 0, 3, 1, 2];
const CIRCLE = [[0, 2, 1], [3, 1, 2, 3, 0], [2, 3, 1, 3, 0, 1, 2], [0, 0, 1, 0]] as const, OCTAVE = [0, 12, 24, -12] as const;
/** How much of each hand goes when the passengers go. The second piano is theirs. */
const LOSS = [0.25, 1, 0.55, 0.1] as const;

/** `gone` 0..1 takes notes away and leaves their gaps open; while somebody speaks, only the odd steps are played. */
export function weave(chord: readonly number[], turn: number, gone: number, speech = false, dice: () => number = Math.random): Woven[] {
  const out: Woven[] = [], count = [0, 0, 0, 0];
  for (let step = 0; step < STEPS - REST; step++) {
    const part = TURNS[step % TURNS.length], circle = CIRCLE[part], k = count[part]++ + turn * 5;
    if ((speech && step % 2 === 0) || dice() < gone * LOSS[part]) continue;
    out.push({ step, part, note: chord[circle[k % circle.length] % chord.length] + OCTAVE[part], vel: 0.5 + 0.5 * Math.sin((Math.PI * (step + 1)) / (STEPS - REST + 1)) });
  }
  return out;
}

/** Two sentences at once: words on even steps, turn about. */
export const interleave = (a: string, b: string): Spoken[] => {
  const x = a.split(' '), y = b.split(' '), out: Spoken[] = [];
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if (x[i]) out.push({ step: 2 + 4 * i, voice: 0, word: x[i] }); if (y[i]) out.push({ step: 4 + 4 * i, voice: 1, word: y[i] }); }
  return out;
};
