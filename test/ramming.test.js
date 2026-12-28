import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { state, player, ships } = await import('../src/state.js');
const { fitOut } = await import('../src/trade.js');
const { pointFree } = await import('../src/world/nav.js');
state.ship = 'sloop'; fitOut();
dom.step(60);

// Put two ships nose to side on open water, one of them moving, and run a few steps
function collide(kind, mover) {
  const other = ships.find(s => s.kind === kind && !s.dead);
  let x = 600, y = 600;
  while (![-200, 0, 200].every(d => pointFree(x + d, y)) || ships.some(s => s !== other && s !== player && Math.hypot(s.x - x, s.y - y) < 700)) {
    x += 130; if (x > 18000) { x = 600; y += 130; }
  }
  Object.assign(player, { x, y, a: 0, v: mover === 'player' ? 55 : 0, sailNow: 0, bumpT: 0, hp: 100 });
  Object.assign(other, { x: x + 15, y, a: Math.PI, v: mover === 'player' ? 0 : 55, bumpT: 0, hp: 60, enemy: null, enemyT: 0,
    state: 'sailing', path: [{ x: x - 400, y }], pi: 0 });
  Object.assign(state, { notoriety: 0, gold: 0, sailLevel: 0 });
  dom.step(2);
  assert.ok(other.hp < 60 && player.hp < 100, 'they collided');
  return other;
}
test('being rammed by a trader is not a crime', () => {
  const trader = collide('trader', 'trader');
  assert.equal(state.notoriety, 0);
  assert.equal(trader.enemy, null);
});
test('ramming a trader is a crime, and it fights back', () => {
  const trader = collide('trader', 'player');
  assert.ok(state.notoriety > 5);
  assert.equal(trader.enemy, player);
});
