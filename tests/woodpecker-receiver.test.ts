import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLEAR, KNOCKING, QUIET, Receiver, TAPE, WARNING } from '../src/scenes/woodpecker/receiver.ts';
import { BLOCK, DECKS, SPOTS, sheltered } from '../src/scenes/woodpecker/layout.ts';
const facing = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const run = (r: Receiver, seconds: number, at: readonly [number, number, number, number], hold: boolean, shelter = false) => { const all: string[] = []; for (let t = 0; t < seconds; t += 0.05) all.push(...r.tick(0.05, ...at, hold, shelter)); return all; };
const on = (i: number) => { const s = SPOTS[i]; return [s.x, s.y, s.z, facing(s.dx, s.dz)] as const; };

test('every place is clear when you stand in it the right way round, and only then', () => SPOTS.forEach((s, i) => {
  const r = new Receiver(SPOTS);
  assert.ok(r.strength(i, ...on(i)).clear > 0.95); assert.ok(r.strength(i, s.x, s.y, s.z, facing(-s.dx, -s.dz)).clear < 0.2); assert.ok(r.strength(i, s.x + 30, s.y, s.z, facing(-1, 0)).clear < CLEAR);
}));
test('far away it is strongest towards the place, and lies on the right side', () => { const r = new Receiver([{ x: 0, y: 0, z: -40, dx: 1, dz: 0 }]); const ahead = r.strength(0, 0, 0, 0, 0), left = r.strength(0, 0, 0, 0, 0.8); assert.ok(ahead.clear > left.clear); assert.ok(left.side > 0.5); });
test('a recording takes its time and is kept', () => { const r = new Receiver(SPOTS); assert.deepEqual(run(r, TAPE - 1, on(0), true), []); assert.ok(r.tape > 0.8); assert.deepEqual(run(r, 1.2, on(0), true), ['recorded']); assert.equal(r.count, 1); run(r, 3, on(0), true); assert.equal(r.count, 1); });
test('letting go keeps the tape where it is', () => { const r = new Receiver(SPOTS); run(r, 3, on(0), true); const t = r.tape; run(r, 5, on(0), false); assert.equal(r.tape, t); });
test('the knocking wipes an unfinished tape, but not under concrete', () => {
  for (const shelter of [false, true]) { const r = new Receiver(SPOTS); run(r, 4, on(0), true); const all = run(r, QUIET + WARNING, on(0), false, shelter); assert.equal(all.includes('wiped'), !shelter); assert.equal(r.tape > 0, shelter); assert.equal(r.phase, 'knocking'); run(r, 2, on(0), true, shelter); assert.ok(r.count === 0); assert.ok(run(r, KNOCKING, on(0), false, shelter).includes('over')); assert.equal(r.phase, 'quiet'); }
});
test('once silenced it never knocks again', () => { const r = new Receiver(SPOTS); r.silenced = true; assert.deepEqual(run(r, 120, on(0), false), []); });
test('two of the places lie under concrete', () => assert.deepEqual(SPOTS.map((s) => sheltered(s.x, s.y, s.z)), [true, true, false, false]));
test('the places stand on something', () => { const top = [...BLOCK, ...DECKS].map((b) => b[4]); for (const s of SPOTS) assert.ok(s.y === 0 || top.includes(s.y)); });
