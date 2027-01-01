import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLD, VINES, Works } from '../src/scenes/drowned/works.ts';
const make = () => new Works(['vines', 'glass', 'none', 'adrift'], 2);
const wake = (w: Works, i: number, k: number) => { for (let n = 0; n < 200; n++) if (w.rest(i, k, 0.1) === 'woke') return true; return false; };

test('only the sound lamp can be turned at first', () => assert.deepEqual([0, 1, 2, 3].map((i) => make().ready(i)), [false, false, true, false]));
test('vines come off pull by pull', () => { const w = make(); for (let i = 1; i < VINES; i++) w.pull(0); assert.equal(w.ready(0), false); w.pull(0); assert.equal(w.ready(0), true); });
test('the glass is carried to the lamp that lacks it', () => {
  const w = make(); assert.equal(w.setGlass(1), false); assert.equal(w.lift(), true); assert.equal(w.lift(), false);
  assert.equal(w.setGlass(0), false); assert.equal(w.setGlass(1), true); assert.equal(w.ready(1), true); assert.equal(w.lift(), false);
});
test('the raft is towed, may be let go, and is moored', () => {
  const w = make(); assert.equal(w.moor(3), false); w.tie(3); w.untie(); assert.equal(w.moor(3), false); w.tie(3); assert.equal(w.moor(3), true); assert.equal(w.ready(3), true);
});
test('a beam has to rest on an eye', () => {
  const w = make(); assert.equal(w.rest(2, 0, HOLD * 0.9), null); w.rest(2, -1, 0.1); assert.equal(w.rest(2, 0, HOLD * 0.9), null); assert.equal(w.rest(2, 0, HOLD * 0.2), 'woke'); assert.equal(w.ready(2), false);
});
test('the sleeping birds fly first, and it takes longer', () => { const w = make(); assert.equal(w.rest(2, 2, 0.1), 'birds'); assert.equal(w.rest(2, 2, HOLD), null); assert.equal(wake(w, 2, 2), true); });
test('an eye that is awake is no longer a target', () => { const w = make(); assert.equal(w.under(0.51, [0.5, 1]), 0); wake(w, 2, 0); assert.equal(w.under(0.51, [0.5, 1]), -1); });
test('four eyes finish it, and reset starts over', () => { const w = make(); [0, 1, 2, 3].forEach((i) => assert.equal(wake(w, i, i), true)); assert.equal(w.done, true); w.reset(); assert.equal(w.awake, 0); assert.equal(w.birds, true); });
