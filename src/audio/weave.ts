/**
 * Two parts woven into one line: the first only ever plays on even steps, the
 * second only on odd ones, so each sounds in the gaps of the other. Each goes
 * round the chord in a circle of its own length, so the line keeps changing.
 * No imports, tested by tests/weave.test.ts.
 */
export interface Woven { step: number; part: 0 | 1; note: number; vel: number }
export const STEPS = 24;
/** The last steps of every chord are silent, to breathe. */
const REST = 4;
const CIRCLE = [[0, 2, 1], [3, 1, 2, 3, 0]] as const;

/** `gone` 0..1 takes the second part away note by note; its gaps stay open. */
export function weave(chord: readonly number[], turn: number, gone: number, dice: () => number = Math.random): Woven[] {
  const out: Woven[] = [];
  for (let step = 0; step < STEPS - REST; step++) {
    const part = (step % 2) as 0 | 1, k = (step - part) / 2 + turn * ((STEPS - REST) / 2), circle = CIRCLE[part];
    if (dice() < (part ? gone : gone * 0.35)) continue;
    // swells towards the middle of the chord and ebbs again
    out.push({ step, part, note: chord[circle[k % circle.length] % chord.length] + (part ? 12 : 0), vel: 0.45 + 0.55 * Math.sin((Math.PI * (step + 1)) / (STEPS - REST + 1)) });
  }
  return out;
}
