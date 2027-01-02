import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AHEAD, AT_DOOR, DOORSTEP, FOOT, HOLD, Instrument, SPAN, TOP, glint, hourAt, lead } from '../src/scenes/waiting/hours.ts';

test('the hour runs from afternoon at the foot to night on the roof, and back', () => {
  assert.equal(hourAt(FOOT - 10), 0); assert.equal(hourAt(FOOT), 0); assert.ok(Math.abs(hourAt(DOORSTEP) - AT_DOOR) < 1e-9); assert.equal(hourAt(TOP), 1); assert.equal(hourAt(TOP + 20), 1);
  for (let y = FOOT; y < TOP; y++) assert.ok(hourAt(y + 1) > hourAt(y));
});
test('a lens glints only near its own hour', () => { assert.equal(glint(0.3, 0.3), 1); assert.equal(glint(0.3 + SPAN, 0.3), 0); assert.equal(glint(0.1, 0.3), 0); assert.ok(glint(0.33, 0.3) > 0); });
test('the lenses go in together, once', () => { const t = new Instrument(3, 3); assert.equal(t.fit(), false); assert.equal(t.take(0), true); assert.equal(t.take(0), false); t.take(1); assert.equal(t.fit(), false); t.take(2); assert.equal(t.fit(), true); assert.equal(t.fit(), false); });
test('the dome opens only with the lenses in', () => { const t = new Instrument(0, 1); t.turn(5); assert.equal(t.open, 0); t.fit(); t.turn(100); assert.equal(t.open, 1); });
test('a star must be held; letting go loses it, caught ones stay', () => {
  const t = new Instrument(3, 3); assert.equal(t.hold(1, HOLD * 0.6), false); t.hold(-1, 0.3); assert.ok(t.held[1] < HOLD * 0.6); assert.equal(t.hold(1, HOLD), true); assert.equal(t.hold(1, 1), false); t.hold(-1, 100); assert.equal(t.caught, 1);
  t.hold(0, 9); t.hold(2, 9); assert.equal(t.done, true); t.reset(); assert.equal(t.caught, 0);
});
test('the other walker stays ahead and never comes back', () => {
  let at = 40; for (let you = 0, i = 0; i < 6000; i++) { you += 0.1; at = lead(at, you, 1 / 60, 600); if (you < 560) assert.ok(at - you > 15); } assert.equal(at, 600); assert.equal(lead(100, 0, 1, 600), 100); assert.ok(lead(50, 50 - AHEAD + 1, 1, 600) > 50);
});
