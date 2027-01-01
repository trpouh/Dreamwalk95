import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Story, TIMES, type View } from '../src/scenes/ferry/story.ts';

// three passengers with things, the third one's turns up last, and one without
const make = () => new Story([true, true, true, false], 2);
const away: View = { noticed: () => false, seen: () => true, inside: true };
const run = (s: Story, seconds: number, v: View = away) => { const all = []; for (let t = 0; t < seconds; t += 0.5) all.push(...s.tick(0.5, v)); return all; };
const toGlass = (s: Story) => { run(s, 400); assert.equal(s.stage, 'glass'); };

test('nobody leaves during the calm', () => { const s = make(); assert.deepEqual(run(s, TIMES.calm - 1), []); assert.equal(s.present, 4); });
test('nobody leaves while noticed', () => { const s = make(); assert.deepEqual(run(s, 600, { ...away, noticed: () => true }), []); });
test('one at a time, with a gap', () => {
  const s = make(); run(s, TIMES.calm + 2); assert.equal(s.present, 3); assert.equal(s.stage, 'absence');
  run(s, TIMES.gap(1) - 4); assert.equal(s.present, 3); run(s, 6); assert.equal(s.present, 2);
});
test('people you never saw leave too, but later', () => {
  const s = make(), blind = { ...away, seen: () => false };
  run(s, TIMES.calm + TIMES.patience - 2, blind); assert.equal(s.present, 4);
  run(s, 4, blind); assert.equal(s.present, 3);
});
test('the lights wait until you are inside', () => {
  const s = make(), out = { ...away, inside: false };
  run(s, 600, out); assert.equal(s.stage, 'alone'); assert.equal(s.present, 0);
  assert.deepEqual(s.tick(0.5, away), [{ type: 'blackout' }]);
});
test('things can only be taken once the glass shows their owners, one at a time', () => {
  const s = make(); run(s, TIMES.calm + 2); assert.equal(s.lying(0), true); assert.equal(s.take(0), false);
  toGlass(s); assert.equal(s.take(0), true); assert.equal(s.take(1), false); assert.equal(s.lying(0), false);
});
test('a wrong owner changes nothing', () => {
  const s = make(); toGlass(s); s.take(0); assert.equal(s.give(1).ok, false); assert.equal(s.held, 0); assert.equal(s.placed, 0);
});
test('the last thing turns up after the others, and nobody returns in view', () => {
  const s = make(); toGlass(s);
  assert.equal(s.lying(2), false); assert.equal(s.take(2), false);
  s.take(0); assert.deepEqual(s.give(0).events, [{ type: 'steps' }]);
  run(s, 5, { ...away, noticed: () => true }); assert.equal(s.present, 0);
  run(s, 2); assert.equal(s.present, 1);
  s.take(1); assert.deepEqual(s.give(1).events, [{ type: 'figure' }]);
  assert.equal(s.lying(2), true);
});
test('five things bring steps, then a door, then the figure', () => {
  const s = new Story([true, true, true, true, true], 4); run(s, 500);
  const seen = [0, 1, 2, 3, 4].map((i) => { s.take(i); return s.give(i).events.map((e) => e.type).join(); });
  assert.deepEqual(seen, ['steps', 'door', '', 'figure', '']);
});
test('your seat ends it only when everything is returned', () => {
  const s = make(); assert.equal(s.sit(), 'free'); toGlass(s); assert.equal(s.sit(), 'early');
  for (const i of [0, 1, 2]) { s.take(i); s.give(i); }
  assert.equal(s.stage, 'home'); assert.equal(s.sit(), 'end');
  run(s, 3); assert.equal(s.present, 4);
  s.finish(); assert.equal(s.sit(), 'free'); assert.deepEqual(run(s, 600), []);
});
test('reset starts over', () => {
  const s = make(); toGlass(s); s.take(0); s.reset();
  assert.equal(s.stage, 'calm'); assert.equal(s.present, 4); assert.equal(s.held, null); assert.equal(s.clock, 0);
});
