/**
 * Nadir's romance from "Les pêcheurs de perles" (Georges Bizet, 1863), "Je crois
 * entendre encore", and the clock everything in this world goes by: while she
 * sings the clouds part and the oysters open. The music writes the clock, the
 * world reads it. No imports, so it can be tested on its own.
 */
/** [start, length, midi], in eighths from the first bar of the half. */
export type Note = readonly [at: number, length: number, midi: number];
export const MELODY: readonly (readonly Note[])[] = [
  [[-1, 1, 76], [0, 8, 76], [8, 1, 74], [9, 2, 72], [11, 1, 74], [12, 8, 76], [20, 1, 77], [21, 2, 79], [23, 1, 81], [24, 8, 77], [32, 1, 76], [33, 2, 74], [35, 1, 77], [36, 8, 76], [47, 1, 76], [48, 8, 74], [56, 1, 72], [57, 2, 69], [59, 1, 72], [60, 8, 74], [68, 1, 72], [69, 2, 69], [71, 1, 72], [72, 8, 71], [80, 1, 69], [81, 2, 67], [83, 1, 66], [84, 9, 64]],
  [[-1, 1, 76], [0, 8, 76], [8, 1, 74], [9, 2, 72], [11, 1, 74], [12, 8, 76], [20, 1, 77], [21, 2, 79], [23, 1, 81], [24, 8, 77], [32, 1, 76], [33, 2, 74], [35, 1, 76], [36, 7, 74], [44, 1, 74], [45, 2, 76], [47, 1, 77], [48, 8, 79], [56, 1, 77], [57, 2, 76], [59, 1, 74], [60, 3, 72], [63, 2, 74], [65, 1, 76], [66, 2, 79], [68, 1, 77], [69, 2, 83], [71, 1, 81], [72, 8, 72], [80, 1, 71], [81, 2, 69], [83, 1, 68], [84, 8, 69]],
];
/** Bizet's rocking bass, bar by bar: "eighth:midi". */
export const LOW: readonly (readonly string[])[] = [
  ['0:33 0:45 2:52 3:57 5:59', '0:60 3:52', '0:33 0:45 2:52 3:57 5:59', '0:60 3:52', '0:38 0:50 2:45 3:50 5:52', '0:53 3:45', '0:33 0:45 2:52 3:57 5:59', '0:60 3:52', '0:40 2:47 3:52 5:54', '0:56 3:63', '0:40 2:47 3:52 5:54', '0:56 3:63', '0:35 2:47 3:52 5:54', '0:55 2:57 3:59', '0:40 2:52 3:59 5:60', '0:62 3:52'],
  ['0:33 0:45 2:52 3:57 5:59', '0:60 3:52', '0:33 0:45 2:52 3:57 5:59', '0:60 3:52', '0:38 0:50 2:45 3:50 5:52', '0:53 3:45', '0:31 0:43 2:50 3:55 5:57', '0:59 3:50', '0:40 0:52 2:47 3:52 5:53', '0:55 3:47', '0:33 0:45 2:52 3:59 5:57', '0:38 0:50 2:57 3:64 5:62', '0:40 0:52 2:52 3:57 5:59', '0:60 2:62 3:64', '0:33 0:45 2:52 3:57 5:59', '0:60 3:52'],
];
/** Between the verses: the cor anglais over an E that will not resolve. */
export const QUIET_LOW = ['0:40 2:52 3:59 5:60', '0:62 3:57 3:60', '0:40 2:52 3:59 5:60', '0:62 3:57 3:60', '0:40 2:52 3:59'] as const;
export const QUIET_TUNE: readonly Note[] = [[0, 8, 64], [8, 1, 65], [9, 2, 67], [11, 1, 65], [12, 8, 64], [20, 1, 65], [21, 2, 67], [23, 1, 65], [24, 5, 64]];
/** The flute's answer on every long note: the first of three steps up, one for two bars, 0 for none. */
export const ANSWER = [[72, 72, 74, 72, 71, 71, 71, 68], [72, 72, 74, 71, 76, 0, 69, 72]] as const;

export interface Line { bar: number; french: string; english: string }
/** The words (Cormon and Carré), and what they mean. */
export const WORDS: readonly (readonly Line[])[] = [
  [{ bar: 0, french: 'Je crois entendre encore,', english: 'I think I hear again,' }, { bar: 4, french: 'caché sous les palmiers,', english: 'hidden beneath the palms,' }, { bar: 8, french: 'sa voix tendre et sonore', english: 'her voice, tender and clear,' }, { bar: 12, french: 'comme un chant de ramiers.', english: 'like the song of doves.' }],
  [{ bar: 0, french: 'Ô nuit enchanteresse,', english: 'O night of enchantment,' }, { bar: 4, french: 'divin ravissement,', english: 'divine delight,' }, { bar: 8, french: 'ô souvenir charmant,', english: 'o lovely memory,' }, { bar: 11.5, french: 'folle ivresse, doux rêve !', english: 'wild joy, sweet dream!' }],
];

export const VERSE = 16;
/** Bars of the verse in which she really sings; the last is an echo. */
export const SUNG = 14.6;
export interface Moment { cycle: number; half: number; bar: number; singing: boolean; left: number }

export class SongClock {
  /** Seconds in a bar: six eighths, a little slower than a heartbeat. */
  static readonly BAR = 2.08;
  /** True while the music plays and its own clock counts. */
  live = false;
  origin = 0;
  /** Bars without a voice after each verse. */
  quiet = 5;
  /** `now` becomes the first beat of the first verse. */
  begin(now: number, quiet = 5): void { this.origin = now; this.quiet = quiet; }
  get bars(): number { return VERSE + this.quiet; }
  at(now: number): Moment {
    const all = (now - this.origin) / SongClock.BAR, cycle = Math.floor(all / this.bars), bar = all - cycle * this.bars;
    return { cycle, half: ((cycle % 2) + 2) % 2, bar, singing: bar < SUNG, left: (bar < SUNG ? SUNG - bar : this.bars - bar) * SongClock.BAR };
  }
}
export const clock = new SongClock();
