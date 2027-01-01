/**
 * A voice made of nothing but noise and a low buzz, pushed through the three
 * resonances of a mouth that move from sound to sound. Mostly breath: it is
 * half understood at best. No imports, so the words can be tested.
 */
/** One sound: resonances in Hz, seconds, buzz, breath, and hiss (pitch, level). */
interface Sound { f: readonly [number, number, number]; len: number; buzz: number; air: number; hiss?: readonly [number, number] }
const vowel = (a: number, b: number, c: number, len = 0.12): Sound => ({ f: [a, b, c], len, buzz: 1, air: 1 });
const hum = (a: number, b: number, c: number, len = 0.07): Sound => ({ f: [a, b, c], len, buzz: 0.7, air: 0.35 });
const hiss = (pitch: number, level: number, len: number, buzz = 0): Sound => ({ f: [350, 1500, 2500], len, buzz, air: 0.05, hiss: [pitch, level] });
export const SOUNDS: Record<string, Sound> = {
  a: vowel(730, 1090, 2440), e: vowel(530, 1840, 2480, 0.10), i: vowel(270, 2290, 3010), I: vowel(390, 1990, 2550, 0.08), o: vowel(570, 840, 2410, 0.13), u: vowel(300, 870, 2240), U: vowel(440, 1020, 2240, 0.08),
  A: vowel(660, 1720, 2410), V: vowel(640, 1190, 2390, 0.09), '@': vowel(500, 1500, 2500, 0.05), '3': vowel(490, 1350, 1690),
  n: hum(250, 1700, 2600), m: hum(250, 1100, 2200), l: hum(360, 1300, 2700), r: hum(310, 1060, 1380), w: hum(290, 610, 2150, 0.06), y: hum(260, 2070, 3020, 0.05),
  s: hiss(6200, 0.5, 0.11), z: hiss(5600, 0.3, 0.09, 0.4), f: hiss(7000, 0.22, 0.09), v: hiss(4200, 0.12, 0.06, 0.6), D: hiss(3600, 0.12, 0.05, 0.6), h: { f: [600, 1500, 2500], len: 0.07, buzz: 0, air: 1.1 },
  t: hiss(4600, 0.6, 0.035), k: hiss(2100, 0.6, 0.04), p: hiss(900, 0.5, 0.03), d: hiss(3900, 0.35, 0.03, 0.4), g: hiss(1900, 0.35, 0.03, 0.4), b: hiss(700, 0.35, 0.025, 0.4),
};
export const WORDS: Record<string, string> = {
  come: 'kVm', back: 'bAk', to: 'tu', your: 'yor', seat: 'sit', do: 'du', not: 'nat', look: 'lUk', at: 'At', him: 'hIm', we: 'wi', are: 'ar', all: 'ol', still: 'stIl', here: 'hI3', you: 'yu', were: 'w3', never: 'nev3', on: 'an', land: 'lAnd',
  count: 'kaUnt', them: 'Dem', one: 'wVn', by: 'baI', why: 'waI', did: 'dId', get: 'get', up: 'Vp', it: 'It', is: 'Iz', seven: 'sevn', past: 'pAst', four: 'for', was: 'waz', always: 'olweIz', this: 'DIs', late: 'leIt',
  in: 'In', the: 'D@', dark: 'dark', glass: 'glAs', they: 'DeI', can: 'kAn', see: 'si', now: 'naU', give: 'gIv', took: 'tUk', from: 'frVm', me: 'mi', sit: 'sIt', down: 'daUn', and: 'And', be: 'bi', he: 'hi', friend: 'frend',
};
/** Pairs of sentences that are spoken through each other. `glass`: only once the windows show them. */
export const LINES: readonly { a: string; b: string; glass?: boolean }[] = [
  { a: 'come back to your seat', b: 'do not look at him' }, { a: 'we are all still here', b: 'you were never on land' }, { a: 'count them one by one', b: 'why did you get up' }, { a: 'it is seven past four', b: 'it was always this late' }, { a: 'sit down and be still', b: 'he is not your friend' },
  { a: 'look in the dark glass', b: 'they can see you now', glass: true }, { a: 'give it back to him', b: 'you took it from me', glass: true },
];

/** Says one word. `buzz` 0 is a whisper. Returns when it is over. */
export function speak(ctx: BaseAudioContext, out: AudioNode, white: AudioBuffer, at: number, word: string, o: { pitch: number; buzz: number; level: number; slow: number }): number {
  const noise = ctx.createBufferSource(), saw = ctx.createOscillator(), air = ctx.createGain(), buzz = ctx.createGain(), mouth = ctx.createGain(), teeth = ctx.createBiquadFilter(), hissing = ctx.createGain(), all = ctx.createGain();
  noise.buffer = white; noise.loop = true; saw.type = 'sawtooth'; saw.frequency.setValueAtTime(o.pitch * 1.06, at);
  const ways = [0, 1, 2].map((i) => { const b = ctx.createBiquadFilter(), g = ctx.createGain(); b.type = 'bandpass'; b.Q.value = [6, 9, 11][i]; g.gain.value = [1, 0.75, 0.45][i]; air.connect(b); buzz.connect(b); b.connect(g).connect(mouth); return b; });
  air.gain.value = buzz.gain.value = hissing.gain.value = 0; teeth.type = 'bandpass'; teeth.Q.value = 1.3; all.gain.value = o.level;
  noise.connect(air); saw.connect(buzz); noise.connect(teeth).connect(hissing).connect(all); mouth.connect(all).connect(out);
  let t = at;
  const parts = [...WORDS[word]].map((c) => SOUNDS[c]);
  parts.forEach((s, i) => {
    const len = s.len * o.slow * (i === parts.length - 1 ? 1.35 : 1), stop = !!s.hiss && s.len < 0.045;
    if (stop) { air.gain.setTargetAtTime(0, t, 0.008); buzz.gain.setTargetAtTime(0, t, 0.008); hissing.gain.setTargetAtTime(0, t, 0.006); t += 0.03 * o.slow; }
    ways.forEach((b, k) => b.frequency.setTargetAtTime(s.f[k], t, i ? 0.022 : 0.001));
    air.gain.setTargetAtTime(s.air * 1.5, t, 0.015); buzz.gain.setTargetAtTime(s.buzz * o.buzz, t, 0.015);
    if (s.hiss) teeth.frequency.setValueAtTime(s.hiss[0], t);
    hissing.gain.setTargetAtTime(s.hiss ? s.hiss[1] : 0, t, 0.007);
    t += len;
  });
  saw.frequency.linearRampToValueAtTime(o.pitch * 0.88, t);
  for (const g of [air, buzz, hissing]) g.gain.setTargetAtTime(0, t, 0.035);
  noise.start(at, Math.random()); saw.start(at); noise.stop(t + 0.3); saw.stop(t + 0.3);
  noise.onended = () => { for (const n of [noise, saw, air, buzz, mouth, teeth, hissing, all, ...ways]) n.disconnect(); };
  return t;
}
