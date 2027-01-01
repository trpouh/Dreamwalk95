import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gates, TURN } from '../src/scenes/spillway/gates.ts';
const make = () => new Gates(['none', 'power', 'wheel', 'flood']);
const shut = (g: Gates, i: number) => { for (let n = 0; n < TURN * 10 + 2; n++) if (g.work(i, 0.1)) return true; return false; };

test('only the first gate turns at first', () => assert.deepEqual([0, 1, 2, 3].map((i) => make().trouble(i)), ['none', 'power', 'wheel', 'flood']));
test('a gate with trouble does not move', () => { const g = make(); assert.equal(shut(g, 1), false); assert.equal(g.turned[1], 0); assert.equal(g.flow, 1); });
test('letting go early lets it creep back', () => { const g = make(); g.work(0, 2); const t = g.turned[0]; g.work(-1, 1); assert.ok(g.turned[0] < t && g.turned[0] > 0); g.work(-1, 60); assert.equal(g.turned[0], 0); });
test('a closed gate stays closed', () => { const g = make(); assert.equal(shut(g, 0), true); g.work(-1, 100); assert.equal(g.isClosed(0), true); assert.equal(g.work(0, 1), false); });
test('the switch brings power once', () => { const g = make(); assert.equal(g.switchOn(), true); assert.equal(g.switchOn(), false); assert.equal(shut(g, 1), true); });
test('the wheel is carried to the gate that lacks it', () => { const g = make(); assert.equal(g.setWheel(2), false); assert.equal(g.take(), true); assert.equal(g.take(), false); assert.equal(g.setWheel(0), false); assert.equal(g.setWheel(2), true); assert.equal(shut(g, 2), true); });
test('the flood ends when three are shut, and the lever needs all four', () => {
  const g = make(); g.switchOn(); g.take(); g.setWheel(2); shut(g, 0); shut(g, 1); assert.equal(g.flooded, true); assert.equal(g.pull(), false); shut(g, 2); assert.equal(g.flooded, false);
  assert.equal(g.pull(), false); assert.equal(shut(g, 3), true); assert.ok(g.flow > 0.1 && g.flow < 0.3); assert.equal(g.pull(), true); assert.equal(g.pull(), false); assert.equal(g.flow, 0);
});
test('reset starts over', () => { const g = make(); shut(g, 0); g.switchOn(); g.take(); g.reset(); assert.equal(g.closed, 0); assert.equal(g.power, false); assert.equal(g.wheel, 'hung'); });
