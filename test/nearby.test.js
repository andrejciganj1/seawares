import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

installDom({ search: '?seed=42' });
await import('../src/main.js');
const { update } = await import('../src/sim/update.js');
const { nearby, tendNearby } = await import('../src/sim/nearby.js');
const { resetShip } = await import('../src/sim/ships.js');
const { ships } = await import('../src/state.js');

const complete = () => ships.every((s, i) => { const list = new Set(nearby(i)); return ships.every((o, j) => j === i || Math.abs(o.x - s.x) > 190 || Math.abs(o.y - s.y) > 190 || list.has(j)); });

test('no ship within 190 px is ever left out', () => {
  for (let i = 0; i < 1200; i++) { update(1 / 60); if (i % 7 === 0) assert.ok(complete(), `step ${i}`); }
});
test('nor after ships were put somewhere else', () => {
  ships[5].x = ships[9].x + 20; ships[5].y = ships[9].y; tendNearby();
  assert.ok(nearby(9).includes(5));
  resetShip(ships[7]); assert.ok(complete());
});
test('lists are in the order of the fleet', () => {
  for (let i = 0; i < ships.length; i++) { const l = nearby(i); assert.deepEqual(l, [...l].sort((a, b) => a - b)); }
});
