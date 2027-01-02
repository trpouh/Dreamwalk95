import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Breath, Catch, PEARLS } from '../src/scenes/pearls/dive.ts';
import { ANSWER, LOW, MELODY, SongClock, SUNG, VERSE } from '../src/scenes/pearls/song.ts';
import { BEDS, BOUNDS, LEILA, RAFT, SEAT, START, THOLOS, domeInside, domeTop, ground, inland } from '../src/scenes/pearls/layout.ts';

test('breath runs out once, and comes back at the surface', () => {
  const b = new Breath(); let out = 0, t = 0;
  for (; t < 40; t += 0.1) if (b.tick(0.1, true, false)) { out++; assert.ok(Math.abs(t - Breath.FULL) < 0.3); }
  assert.equal(out, 1); for (t = 0; t < 4; t += 0.1) b.tick(0.1, false, false); assert.equal(b.share, 1);
});
test('hurry costs breath, a stone saves it', () => { const [a, b, c] = [new Breath(), new Breath(), new Breath()]; a.tick(5, true, false); b.tick(5, true, true); c.tick(5, true, true, true); assert.ok(b.left < a.left && a.left < c.left); });
test('an oyster gives its pearl only while she sings', () => { const c = new Catch(); assert.equal(c.take(0), false); c.tick(3, true); assert.equal(c.take(0), true); assert.equal(c.take(0), false); c.tick(1, false); assert.equal(c.take(1), false); });
test('what you carry is lost with your breath, what you brought is not', () => {
  const c = new Catch(); c.tick(3, true); c.take(0); assert.deepEqual(c.bring(), [0]); c.take(1); c.take(2); assert.equal(c.lose(), 2);
  assert.deepEqual(c.state, ['home', 'bed', 'bed', 'bed', 'bed']); assert.deepEqual(c.bring(), []);
});
test('the necklace needs all five', () => { const c = new Catch(); c.tick(3, true); for (let i = 0; i < PEARLS; i++) { assert.equal(c.lift(), false); c.take(i); c.bring(); } assert.equal(c.give(), false); assert.equal(c.lift(), true); assert.equal(c.give(), true); assert.equal(c.give(), false); });
test('both halves of the song fill their bars', () => { for (const h of [0, 1]) { assert.equal(LOW[h].length, VERSE); assert.equal(ANSWER[h].length * 2, VERSE); let end = -1; for (const [at, len] of MELODY[h]) { assert.ok(at >= end - 0.01, `${h} ${at}`); end = at + len; } assert.ok(end <= VERSE * 6); } });
test('the clock: she sings, she breathes, and then the other half', () => {
  const c = new SongClock(); c.begin(100); const B = SongClock.BAR;
  assert.equal(c.at(100).singing, true); assert.equal(c.at(100 + (SUNG + 0.1) * B).singing, false); assert.equal(c.at(100 + (c.bars + 1) * B).half, 1); assert.equal(c.at(100 + (c.bars * 2 + 1) * B).half, 0); assert.equal(c.at(90).singing, false);
});
test('the beds get deeper, and each can be reached and left on one breath, the last only with a stone', () => {
  let last = 0;
  for (const [i, [x, z]] of BEDS.entries()) { const y = ground(x, z); assert.ok(y < last - 1, `${y}`); last = y; assert.ok(Math.hypot(x - BOUNDS.x, z - BOUNDS.z) < BOUNDS.r - 3); const up = -y / 3.4; assert.ok(i < 4 ? up * 2 + 2 < Breath.FULL : up * 2 > Breath.FULL * 0.97 && up + 4 < Breath.FULL, `bed ${i}: ${up}`); }
});
test('dry feet where people stand, water where the raft floats', () => { for (const p of [START, SEAT, LEILA]) assert.ok(inland(p.x, p.z) > 1 && ground(p.x, p.z) > 0.1); assert.ok(ground(RAFT.x, RAFT.z) < -10); });
test('there is air under the dome', () => { assert.ok(THOLOS.air > THOLOS.spring && domeInside(0)! > THOLOS.air + 1.9); assert.ok(domeTop(0)! > domeInside(0)!); assert.equal(domeTop(9), null); });
