import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, weave } from '../src/audio/weave.ts';
const C = [57, 60, 64, 67], sure = () => 0.5;

test('the parts never play at once, and together leave no gap', () => { const w = weave(C, 0, 0, sure); assert.deepEqual(w.map((n) => n.step), Array.from({ length: STEPS - 4 }, (_, i) => i)); assert.ok(w.every((n) => n.step % 2 === n.part)); });
test('with everyone gone only the first part is left, with holes', () => { const w = weave(C, 0, 1, sure); assert.ok(w.length > 0 && w.every((n) => n.part === 0)); });
test('only chord notes', () => { for (let t = 0; t < 9; t++) assert.ok(weave(C, t, 0, sure).every((n) => C.includes(n.note - 12 * n.part))); });
test('the line changes from chord to chord', () => assert.notDeepEqual(weave(C, 0, 0, sure), weave(C, 1, 0, sure)));
