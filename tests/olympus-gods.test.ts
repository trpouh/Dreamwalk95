import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APOLLO, ATHENA, Gods, HERMES, Owl, POSEIDON, Storm, ZEUS } from '../src/scenes/olympus/gods.ts';

test('the sandals carry you at once, and still do after you gave them back', () => { const g = new Gods(); assert.equal(g.winged, false); assert.equal(g.take(HERMES), true); assert.equal(g.winged, true); g.give(HERMES); assert.equal(g.winged, true); });
test('a thing has to be carried before it can be given', () => { const g = new Gods(); assert.equal(g.give(APOLLO), false); g.take(APOLLO); assert.equal(g.take(APOLLO), false); assert.equal(g.give(APOLLO), true); assert.equal(g.give(APOLLO), false); });
test('the thunderbolt waits for the other four', () => {
  const g = new Gods(); assert.equal(g.take(ZEUS), false);
  for (const i of [HERMES, ATHENA, APOLLO, POSEIDON]) g.take(i);
  assert.equal(g.risen, false); for (const i of [HERMES, ATHENA, APOLLO, POSEIDON]) g.give(i);
  assert.equal(g.risen, true); assert.equal(g.sit(), false); assert.equal(g.take(ZEUS), true); assert.equal(g.give(ZEUS), true); assert.equal(g.sit(), true); assert.equal(g.sit(), false);
});
test('reset starts over', () => { const g = new Gods(); g.take(HERMES); g.reset(); assert.equal(g.winged, false); assert.equal(g.home, 0); });

const run = (o: Owl, s: number, near: boolean, moving: (o: Owl) => boolean) => { let flew = 0; for (let t = 0; t < s; t += 0.05) if (o.tick(0.05, near, moving(o))) flew++; return flew; };
test('the owl stays for those who stand still while she looks', () => assert.equal(run(new Owl(3), 60, true, (o) => !o.looking), 0));
test('the owl leaves those who keep walking', () => { const o = new Owl(3); assert.ok(run(o, 20, true, () => true) >= 3); });
test('from far away she does not mind', () => assert.equal(run(new Owl(3), 60, false, () => true), 0));
test('there is a moment to stop in', () => { const o = new Owl(3); let t = 0; while (!o.looking) { o.tick(0.05, true, true); t += 0.05; } assert.equal(o.tick(Owl.GRACE - 0.1, true, true), false); assert.ok(t > 2); });

test('lightning strikes where you were, not where you are', () => {
  const s = new Storm(); let hits = 0, struck = 0;
  for (let t = 0, x = 0; t < 30; t += 0.05) { x += 6 * 0.05; const h = s.tick(0.05, true, x, 0); if (h) { struck++; if (Math.hypot(h[0] - x, h[1]) < Storm.REACH) hits++; } }
  assert.ok(struck > 10); assert.equal(hits, 0);
});
test('whoever stands still is hit', () => { const s = new Storm(); let hits = 0; for (let t = 0; t < 10; t += 0.05) { const h = s.tick(0.05, true, 0, 0); if (h && Math.hypot(...h) < Storm.REACH) hits++; } assert.ok(hits > 2); });
test('no storm below the roof', () => { const s = new Storm(); for (let t = 0; t < 10; t += 0.05) assert.equal(s.tick(0.05, false, 0, 0), null); assert.equal(s.charge, 0); });
