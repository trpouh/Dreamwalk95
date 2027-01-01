import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, interleave, weave } from '../src/audio/weave.ts';
import { LINES, SOUNDS, WORDS } from '../src/audio/voice.ts';
const C = [53, 56, 59, 60], sure = () => 0.9999;

test('every step belongs to one hand, and together they leave no gap', () => assert.deepEqual(weave(C, 0, 0, false, sure).map((n) => n.step), Array.from({ length: STEPS - 3 }, (_, i) => i)));
test('with everyone gone the second piano is silent and the others have holes', () => { const w = weave(C, 0, 1, false, () => 0.3); assert.ok(w.length > 0 && w.length < STEPS - 3 && w.every((n) => n.part !== 1)); });
test('only chord notes', () => { for (let t = 0; t < 9; t++) assert.ok(weave(C, t, 0, false, sure).every((n) => C.some((c) => (n.note - c) % 12 === 0))); });
test('the line changes from chord to chord', () => assert.notDeepEqual(weave(C, 0, 0, false, sure), weave(C, 1, 0, false, sure)));
test('words and notes never share a step', () => { const s = new Set(interleave(LINES[0].a, LINES[0].b).map((w) => w.step)); assert.ok(weave(C, 0, 0, true, sure).every((n) => !s.has(n.step))); });
test('each sentence can still be read on its own, and fits', () => { for (const l of LINES) { const w = interleave(l.a, l.b); assert.equal(w.filter((q) => q.voice === 0).map((q) => q.word).join(' '), l.a); assert.equal(w.filter((q) => q.voice === 1).map((q) => q.word).join(' '), l.b); assert.ok(w.every((q, i) => q.step < STEPS && (!i || q.voice !== w[i - 1].voice))); } });
test('every word can be said', () => { for (const l of LINES) for (const w of `${l.a} ${l.b}`.split(' ')) { assert.ok(WORDS[w], w); for (const c of WORDS[w]) assert.ok(SOUNDS[c], `${w}: ${c}`); } });
