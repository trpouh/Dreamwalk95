import * as THREE from 'three';

/** The eight poems, and what each line does to the world outside. */

export type Hour = 'day' | 'gold' | 'dusk' | 'night' | 'dawn' | 'storm' | 'mist';

/** What a line changes; everything it leaves out stays as it was. */
export interface Change {
  hour?: Hour;
  /** Height of the clouds, 1 = as painted. */
  grow?: number;
  /** How fast the spheres turn, and how far they have risen. */
  spin?: number; lift?: number;
  /** Lights in the spheres' windows. */
  glow?: number;
  birds?: number; rain?: number;
}
export type Line = readonly [text: string, change?: Change];
export interface Poem { title: string; cover: number; stanzas: readonly (readonly Line[])[] }

export const POEMS: readonly Poem[] = [
  { title: 'The Last Page', cover: 0x7a3524, stanzas: [
    [['The last word dries. The pen lies down.'], ['The lamp has nothing left to find.'], ['Outside, an afternoon has grown', { grow: 1.14 }], ['enormous, and it doesn’t mind.', { grow: 1.22 }]],
    [['It waited while I counted years'], ['and never tapped the window glass.'], ['Now every cloud that I ignored', { birds: 0.5, grow: 1.28 }], ['leans in a little as I pass.']],
    [['So this is rest: an open door,', { hour: 'gold' }], ['a floor of light, a chair, the sun,'], ['and time, which I was always for,', { birds: 0.9 }], ['and which, for once, is for no one.']],
  ] },
  { title: 'Tall Weather', cover: 0xb9a26c, stanzas: [
    [['Somebody stacks the white by hand,', { hour: 'day', grow: 1.12 }], ['a room upon a room of air,', { grow: 1.24 }], ['with balconies no one has planned'], ['and nobody on any stair.', { grow: 1.34 }]],
    [['All day they build. By five o’clock', { hour: 'gold' }], ['the towers lean, the stairs let go,', { grow: 0.8 }], ['and what was marble, what was rock,', { grow: 0.55 }], ['is only somewhere it might snow.', { hour: 'mist' }]],
    [['No one is sad. They start again.', { hour: 'day', grow: 0.8 }], ['They never wanted it to last.', { grow: 1 }], ['They only want the light, and then', { hour: 'gold' }], ['to hold it, and to hold it fast.', { grow: 1.15 }]],
  ] },
  { title: 'Machines for Turning', cover: 0x2c5876, stanzas: [
    [['They do not hum. They do not shine.', { hour: 'day', glow: 0 }], ['They were here before the floor.'], ['You only see them shift a line', { spin: 1 }], ['if you are looking for no more']],
    [['than something slow to look upon.', { lift: 26 }], ['One turns. The others, one by one,', { spin: 2.4 }], ['remember how, and then go on', { spin: 4, lift: 48 }], ['the way a thought does, once begun.']],
    [['I asked what they were keeping. None', { hour: 'gold' }], ['would tell. But every window lit,', { hour: 'dusk', glow: 1.2 }], ['and all that dark was full of sun', { glow: 1.7 }], ['put by, for those who come to sit.', { spin: 0.8 }]],
  ] },
  { title: 'Evening, Slowly', cover: 0x8c4a20, stanzas: [
    [['First, gold gets into everything:', { hour: 'gold', rain: 0 }], ['the shelves, the cups, the unread post.'], ['Then shadows, which were following,'], ['walk on ahead to meet the coast.', { hour: 'dusk' }]],
    [['The red goes out like someone kind'], ['who shuts the door without a sound.', { birds: 0 }], ['And then the small lights that you find', { hour: 'night' }], ['were always there, and all around.']],
    [['Don’t get up yet. Let it be late.'], ['The night has pulled its chair to yours.'], ['There’s nothing now that will not wait', { glow: 0.8 }], ['behind the day’s enormous doors.']],
  ] },
  { title: 'Rain on the Plain', cover: 0x4d6068, stanzas: [
    [['A grey thought crosses from the west', { hour: 'storm', grow: 1.2 }], ['and lets go, lightly, of its weight.', { rain: 0.45, birds: 0 }], ['The tiles lie down. The rocks, at rest,'], ['grow dark, and shine, and hesitate.', { rain: 0.8 }]],
    [['It never rains among the shelves.', { rain: 1 }], ['It stops politely at the line.'], ['We who are dry sit by ourselves'], ['and listen to it being fine.']],
    [['Then one long seam of yellow tears', { hour: 'gold', rain: 0.35 }], ['the whole thing open, east to west,', { rain: 0.12 }], ['and every tile, all wet, now wears', { rain: 0 }], ['a piece of sky, and wears it best.', { birds: 0.6, grow: 1 }]],
  ] },
  { title: 'Small Hours', cover: 0x272c4a, stanzas: [
    [['At three the books breathe out. You hear', { hour: 'night', rain: 0, birds: 0 }], ['the glue, the thread, the settling spine.'], ['Each holds one voice that would appear', { glow: 0.7 }], ['if you would only read one line.']],
    [['So read one line. Up there, the wide', { spin: 1 }], ['dark spheres have left a lamp or two', { glow: 1.5 }], ['for anyone who’s still outside'], ['the sleep the rest are passing through.']],
    [['You’re not the last awake. You’re one'], ['of many windows, far apart,', { glow: 2 }], ['each small, each lit, each almost done,'], ['each reading the same book by heart.']],
  ] },
  { title: 'First Things', cover: 0xb06a58, stanzas: [
    [['Before the colours, there is grey,', { hour: 'mist', rain: 0, glow: 0 }], ['and in the grey, a single bird', { birds: 0.04 }], ['who tries the first word of the day,'], ['and likes it, and repeats the word.', { birds: 0.4 }]],
    [['Then rose, then peach, then something new', { hour: 'dawn' }], ['that no one’s thought to name before.'], ['It climbs the shelves. It colours you.', { grow: 1.1 }], ['It lays itself along the floor.']],
    [['And everything you meant to start', { hour: 'day' }], ['stands washed and waiting, side by side.', { birds: 1 }], ['No hurry. Choose the smallest part.'], ['The morning, like the door, is wide.', { grow: 1 }]],
  ] },
  { title: 'To the Horizon', cover: 0x5c6e3c, stanzas: [
    [['Dear line: I’ve walked to you for years.', { hour: 'day', rain: 0, grow: 0.8 }], ['You’re always just as far, just there.'], ['I used to hurry, close to tears,'], ['to catch you standing anywhere.']],
    [['Today a mist came in, and you', { hour: 'mist' }], ['were gone. I missed you, and I sat,', { grow: 0.6 }], ['and found the near things near, and blue:'], ['a cup, a book, a chair, a hat.']],
    [['So when you’re back (I see you are)', { hour: 'day', grow: 1 }], ['I’ll wave, and stay here, if I may.', { birds: 0.7 }], ['It’s good that something should be far.'], ['It’s good to sit beside the way.', { hour: 'gold' }]],
  ] },
];

/* ---------------- the hours ---------------- */

interface Palette {
  /** Direction the light comes from: 0 = west, quarter turn = north, half = east; and its height. */
  az: number; el: number;
  sun: number[]; amb: number[]; top: number[]; low: number[]; haze: number[];
  lit: number[]; shade: number[]; deep: number[]; ball: number[];
  stars: number; night: number; glow: number;
}
const HOURS: Record<Hour, Palette> = {
  day: { az: 0.14, el: 0.53, sun: [0.76, 0.46, 0.27], amb: [0.29, 0.52, 0.63], top: [0.2, 0.48, 0.66], low: [0.3, 0.6, 0.74], haze: [0.5, 0.74, 0.82], lit: [0.99, 0.94, 0.82], shade: [0.46, 0.65, 0.71], deep: [0.15, 0.38, 0.53], ball: [0.19, 0.435, 0.57], stars: 0, night: 0, glow: 0 },
  gold: { az: 0.32, el: 0.24, sun: [0.98, 0.5, 0.18], amb: [0.36, 0.42, 0.52], top: [0.2, 0.41, 0.6], low: [0.66, 0.65, 0.6], haze: [0.96, 0.78, 0.53], lit: [1, 0.8, 0.5], shade: [0.55, 0.54, 0.63], deep: [0.25, 0.34, 0.5], ball: [0.21, 0.38, 0.53], stars: 0, night: 0.12, glow: 0 },
  dusk: { az: 0.6, el: 0.07, sun: [0.66, 0.22, 0.16], amb: [0.27, 0.28, 0.45], top: [0.1, 0.16, 0.34], low: [0.5, 0.35, 0.49], haze: [0.94, 0.52, 0.37], lit: [0.98, 0.54, 0.41], shade: [0.4, 0.31, 0.49], deep: [0.15, 0.17, 0.35], ball: [0.15, 0.21, 0.4], stars: 0.25, night: 0.55, glow: 0.3 },
  night: { az: 2.5, el: 0.62, sun: [0.12, 0.19, 0.3], amb: [0.09, 0.15, 0.27], top: [0.025, 0.05, 0.13], low: [0.06, 0.12, 0.245], haze: [0.13, 0.21, 0.34], lit: [0.47, 0.6, 0.77], shade: [0.12, 0.2, 0.34], deep: [0.035, 0.075, 0.165], ball: [0.065, 0.125, 0.25], stars: 1, night: 1, glow: 0.35 },
  dawn: { az: 2.8, el: 0.16, sun: [0.76, 0.42, 0.32], amb: [0.42, 0.5, 0.66], top: [0.36, 0.55, 0.75], low: [0.78, 0.73, 0.78], haze: [1, 0.82, 0.7], lit: [1, 0.86, 0.75], shade: [0.6, 0.61, 0.76], deep: [0.36, 0.44, 0.63], ball: [0.36, 0.49, 0.66], stars: 0.05, night: 0.1, glow: 0 },
  storm: { az: 0.14, el: 0.7, sun: [0.07, 0.07, 0.06], amb: [0.33, 0.43, 0.49], top: [0.17, 0.25, 0.32], low: [0.32, 0.41, 0.47], haze: [0.5, 0.58, 0.6], lit: [0.68, 0.72, 0.72], shade: [0.36, 0.44, 0.5], deep: [0.13, 0.19, 0.26], ball: [0.19, 0.29, 0.37], stars: 0, night: 0.35, glow: 0.12 },
  mist: { az: 0.3, el: 0.45, sun: [0.26, 0.22, 0.18], amb: [0.55, 0.66, 0.7], top: [0.6, 0.72, 0.78], low: [0.78, 0.84, 0.85], haze: [0.93, 0.94, 0.91], lit: [0.98, 0.97, 0.93], shade: [0.77, 0.83, 0.86], deep: [0.62, 0.71, 0.76], ball: [0.57, 0.69, 0.76], stars: 0, night: 0.05, glow: 0 },
};

type Shared = typeof import('./paint').shared;
const VECS = [['uSunC', 'sun'], ['uAmb', 'amb'], ['uTop', 'top'], ['uLow', 'low'], ['uHaze', 'haze'], ['uLit', 'lit'], ['uShade', 'shade'], ['uDeep', 'deep'], ['uBall', 'ball']] as const;
const CALM: Required<Change> = { hour: 'day', grow: 1, spin: 0.12, lift: 0, glow: 0, birds: 0, rain: 0 };

/** The weather outside: glides towards whatever the last line asked for, and stays there. */
export class Weather {
  want: Required<Change> = { ...CALM };
  now: Required<Change> = { ...CALM };
  private az = HOURS.day.az;
  private el = HOURS.day.el;
  private tmp = new THREE.Vector3();

  constructor(private u: Shared) { this.reset(); }

  reset(): void {
    this.want = { ...CALM };
    this.now = { ...CALM };
    this.step(1);
    this.u.uWet.value = 0;
  }
  apply(c: Change): void { Object.assign(this.want, c); }
  update(dt: number): void { this.step(1 - Math.exp(-dt * 0.62)); }

  private step(k: number): void {
    const { u, now, want } = this, h = HOURS[want.hour];
    for (const [to, from] of VECS) u[to].value.lerp(this.tmp.fromArray(h[from]), k);
    this.az += (h.az - this.az) * k;
    this.el += (h.el - this.el) * k;
    u.uSun.value.set(-Math.cos(this.az) * Math.cos(this.el), Math.sin(this.el), -Math.sin(this.az) * Math.cos(this.el));
    u.uStars.value += (h.stars - u.uStars.value) * k;
    u.uNight.value += (h.night - u.uNight.value) * k;
    u.uGlow.value += (h.glow + want.glow - u.uGlow.value) * k;
    for (const q of ['grow', 'spin', 'lift', 'birds', 'rain'] as const) now[q] += (want[q] - now[q]) * k;
    // the plain dries more slowly than the rain stops
    u.uWet.value += (want.rain - u.uWet.value) * k * (want.rain > u.uWet.value ? 1 : 0.12);
  }
}
