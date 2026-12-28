import test from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../src/state.js';
import { tendDrift } from '../src/render3d/drift.js';

test('the sea drifts gently, however long the voyage and however the wind turns', () => {
  state.time = 5000; state.windA = 1; tendDrift();
  for (let i = 0; i < 6000; i++) {
    const { x, y, blend, to } = tendDrift();
    state.time += 1 / 60; state.windA += 0.05 / 60;
    const now = tendDrift(), moved = Math.hypot(now.x - x, now.y - y) * 60;
    assert.ok(moved < 4.1, `${moved} units a second`);
    if (now.to !== to) assert.equal(blend, 1, 'crests only turn once the last turn has finished');
  }
  assert.ok(Math.abs(tendDrift().to - state.windA) < 0.7);
});
test('loading a voyage does not send the sea flying', () => {
  const { x, y } = tendDrift();
  state.time = 90;
  const now = tendDrift();
  assert.deepEqual([now.x, now.y], [x, y]);
});
