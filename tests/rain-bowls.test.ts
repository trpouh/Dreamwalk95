import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bowls, FILL } from '../src/scenes/rain/bowls.ts';
import { BOWLS, ENDS, RING, SLAB, foot, stream, wide } from '../src/scenes/rain/layout.ts';
const make = () => new Bowls(BOWLS);
const rain = (b: Bowls, s: number) => { let full = -1; for (let t = 0; t < s; t += 0.05) full = Math.max(full, b.tick(0.05)); return full; };

test('a bowl has to stand up before rain fills it', () => { const b = make(); rain(b, FILL * 2); assert.equal(b.all[0].fill, 0); assert.equal(b.turn(0), true); assert.equal(rain(b, FILL + 1), 0); assert.equal(b.turn(0), false); });
test('a full bowl rings only in the quiet, and once', () => { const b = make(); b.turn(0); rain(b, FILL + 1); assert.equal(b.why(0), 'loud'); assert.equal(b.strike(0), false); b.cross(0, 0); assert.equal(b.strike(0), true); assert.equal(b.strike(0), false); assert.equal(b.rung, 1); });
test('nothing moves and nothing fills in the quiet', () => { const b = make(); b.cross(0, 0); assert.equal(b.turn(1), false); assert.equal(b.take(2), false); assert.equal(b.why(1), 'fixed'); rain(b, 60); assert.deepEqual(b.all.map((a) => a.fill), [0, 0, 0]); });
test('the sheltered bowl stays dry until it is carried out', () => {
  const b = make(); rain(b, FILL * 2); assert.equal(b.all[2].fill, 0); assert.equal(b.take(2), true); rain(b, FILL * 2); assert.equal(b.all[2].fill, 0);
  assert.equal(b.put(SLAB.x, SLAB.z, true), true); assert.equal(b.use(2), 'take'); b.take(2); b.put(8, -40, false); assert.equal(rain(b, FILL + 1), 2); assert.deepEqual([b.all[2].x, b.all[2].z], [8, -40]);
});
test('what you carry stays behind at the gate, in the rain', () => { const b = make(); b.take(2); b.cross(4, -70); assert.equal(b.held, -1); assert.equal(b.all[2].x, 4); assert.equal(b.raining, false); });
test('a half full bowl keeps its water', () => { const b = make(); b.turn(0); rain(b, FILL / 2); const f = b.all[0].fill; b.cross(0, 0); rain(b, 9); assert.equal(b.why(0), 'empty'); b.cross(0, 0); assert.equal(b.all[0].fill, f); });
test('three notes and one more crossing end it', () => {
  const b = make(); b.turn(0); b.turn(1); b.take(2); b.put(8, -40, false); rain(b, FILL + 1); assert.equal(b.cross(0, 0), false); b.strike(0); b.strike(1); assert.equal(b.cross(0, 0), false); assert.equal(b.done, false); b.cross(0, 0); b.strike(2);
  assert.equal(b.cross(0, 0), true); assert.equal(b.done, true); assert.equal(b.cross(0, 0), false); b.reset(); assert.equal(b.rung, 0); assert.equal(b.raining, true);
});
test('there is a way through the ring on both banks, and the bowls are where they should be', () => {
  const half = Math.sqrt(RING.r ** 2 - RING.y ** 2);
  for (let z = RING.z - RING.half; z <= RING.z + RING.half; z += 0.5) for (const s of [-1, 1]) assert.ok(half - Math.abs(stream(z) + s * wide(z)) > 2.5);
  assert.ok(BOWLS[0].x > stream(BOWLS[0].z) + wide(BOWLS[0].z) + 1); assert.ok(BOWLS[1].x < stream(BOWLS[1].z) - wide(BOWLS[1].z) - 1);
  for (const b of BOWLS) assert.ok(Math.abs(b.x) < foot(b.z, Math.sign(b.x)) + 2 && b.z > ENDS.far && b.z < ENDS.near);
});

test('there is a way round the ring on the right, so that the near side can be reached in the quiet', () => {
  for (let z = RING.z - 5; z <= RING.z + 5; z += 1) assert.ok(foot(z, 1) + 2.2 - (RING.R + 0.6) > 3, `too narrow at ${z}`);
});
