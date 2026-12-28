import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { state, player, ships } = await import('../src/state.js');
const { islands } = await import('../src/world/terrain.js');
const { serialize } = await import('../src/save.js');
const { paintIslandTerrain } = await import('../src/render/islands.js');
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
test('only nearby island pictures are kept in memory', () => {
  for (const is of islands) {
    Object.assign(player, { x: is.x, y: is.y - is.r * 1.6, v: 0 });
    dom.step(1);
    assert.ok(is.terrain && is.foliage);
    assert.ok(islands.filter(i => i.terrain || i.foliage).length <= 6);
  }
});
test('an approaching island is painted before it is visible', () => {
  const is = islands[0], r = is.r * 1.28, halfW = innerWidth / 2 / 1.45;
  Object.assign(player, { x: is.x + (is.x < 9600 ? 1 : -1) * (r + halfW + 800), y: is.y, v: 0 });
  is.terrain = is.foliage = null;
  dom.step(1);
  assert.ok(!is.terrain, 'spread over several frames');
  dom.step(120);
  assert.ok(is.terrain && is.foliage);
});
test('painting an island takes many small slices', () => {
  let n = 0;
  for (const _ of paintIslandTerrain(islands[0])) n++;
  assert.ok(n > 30);
});
