/** Seven things on board that say why the ship never lands. x, z and how near you have to be. */
export interface Clue { x: number; z: number; reach: number; text: string }
export const CLUES: readonly Clue[] = [
  { x: 3.4, z: -13.8, reach: 1.7, text: 'Holm 03:40, Vesterø 04:25. Somebody has crossed out the 04:25, again and again. It is your handwriting.' },
  { x: 0, z: -13.7, reach: 1.7, text: 'It is this cabin, filmed from above. Ten people are sitting in it. One of them is you.' },
  { x: 3.5, z: 13.0, reach: 1.7, text: 'A note under the shutter: Count them. If one is missing, we do not land.' },
  { x: -9.3, z: 6.4, reach: 1.6, text: 'M/S HALCYON, HOLM. Under it, scratched in later: lost with ten on board.' },
  { x: 7.45, z: -1.9, reach: 1.9, text: 'Ten life jackets. Nine are dry.' },
  { x: 4.2, z: 17.2, reach: 1.8, text: 'Strokes cut into the bench, in fives. You stop counting at four hundred crossings.' },
  { x: 0, z: 24.9, reach: 2.2, text: 'The wake runs out behind you, bends, and comes back in front. You are going in a circle.' },
];
export const ALL_FOUND = 'You have done all of this before. It lands when everybody is in their seat. You never were.';
/** The ship\'s clock: it leaves 04:07 and never gets to 04:25. Seconds for one minute. */
export const CLOCK = { from: 7, last: 24, minute: 11 } as const;
