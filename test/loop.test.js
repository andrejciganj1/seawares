import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { state, ships } = await import('../src/state.js');
const { serialize } = await import('../src/save.js');
const { rememberPositions, drawBetweenSteps } = await import('../src/render/interpolate.js');

dom.step(60); // let the fake clock catch up with load time

test('game time follows real time at any frame rate', () => {
  for (const fps of [10, 30, 60, 144]) {
    const t = state.time;
    dom.step(fps * 2, 1000 / fps);
    assert.ok(Math.abs(state.time - t - 2) < 0.02, `${fps} fps gave ${state.time - t}s`);
  }
});
test('a long stall is not fast-forwarded', () => {
  const t = state.time;
  dom.step(1, 60000);
  assert.ok(state.time - t < 0.3);
});
test('pausing freezes the world and ignores sailing orders; resuming continues', () => {
  dom.key('p');
  const before = JSON.stringify(serialize());
  dom.key('w'); dom.step(120);
  assert.equal(JSON.stringify(serialize()), before);
  dom.key('p'); dom.step(10);
  assert.notEqual(JSON.stringify(serialize()), before);
});
test('drawing between steps never alters the simulation, and respawns are not smeared', () => {
  rememberPositions();
  const s = ships[1], other = ships[2];
  s.x += 1; other.x += 5000;
  const before = JSON.stringify(serialize()), x = s.x, ox = other.x;
  let seen;
  assert.throws(() => drawBetweenSteps(0.25, 1 / 60, () => { seen = [s.x, other.x]; throw new Error('draw failed'); }));
  assert.ok(Math.abs(seen[0] - (x - 0.75)) < 1e-6);
  assert.equal(seen[1], ox);
  assert.equal(JSON.stringify(serialize()), before);
});
