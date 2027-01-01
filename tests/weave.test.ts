import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REST, STEPS, weave } from '../src/audio/weave.ts';
const C = [53, 56, 59, 60], sure = () => 0.9999, TONES = ['low', 'second', 'box', 'pluck'];

test('no step ever has two sounds', () => { for (let t = 0; t < 20; t++) for (const g of [0, 0.5, 1]) { const s = weave(C, t, g).map((n) => n.step); assert.equal(new Set(s).size, s.length); } });
test('instruments and ship sounds take turns', () => { for (let t = 0; t < 20; t++) assert.ok(weave(C, t, 0.9, false, sure).every((n) => TONES.includes(n.part) === (n.step % 2 === 0))); });
test('once the heart beats, every step is taken up to the rest', () => assert.deepEqual(weave(C, 0, 0.6, false, sure).map((n) => n.step), Array.from({ length: STEPS - REST }, (_, i) => i)));
test('the frightening sounds wait until people are missing', () => assert.ok(weave(C, 0, 0, false, sure).every((n) => !['heart', 'scrape', 'breath', 'string'].includes(n.part))));
test('with everyone gone nobody coughs and the second piano is silent', () => assert.ok(weave(C, 0, 1, false, () => 0.3).every((n) => n.part !== 'second' && n.part !== 'cough')));
test('only chord notes from the instruments', () => { for (let t = 0; t < 9; t++) assert.ok(weave(C, t, 0, false, sure).filter((n) => n.step % 2 === 0).every((n) => C.some((c) => (n.note - c) % 12 === 0))); });
test('the line changes from chord to chord', () => assert.notDeepEqual(weave(C, 0, 0, false, sure), weave(C, 1, 0, false, sure)));
test('at the landing only the instruments are left', () => assert.ok(weave(C, 0, 0.5, true, sure).every((n) => TONES.includes(n.part))));
