import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { serialize, restore, saveGame, autosave } = await import('../src/save.js');
const { state, ships, balls, player } = await import('../src/state.js');
const { reveals } = await import('../src/render/chart.js');
const { MANUAL_KEY, LAST_KEY, autoKey } = await import('../src/session.js');

test('a snapshot survives further play and restores exactly', () => {
  dom.key('w'); dom.key('w'); dom.step(600);
  // Put a fight in progress so ship-to-ship references are covered
  const raider = ships.find(s => s.kind === 'raider'), trader = ships.find(s => s.kind === 'trader');
  Object.assign(raider, { state: 'chase', target: trader }); Object.assign(trader, { enemy: raider, enemyT: 10 });
  state.gold = 777;
  const snap = JSON.parse(JSON.stringify(serialize()));
  dom.step(600);
  state.gold = 1;
  assert.notDeepEqual(serialize(), snap);
  assert.equal(restore(snap), true);
  assert.deepEqual(serialize(), snap);
  assert.equal(raider.target, trader);
  assert.equal(trader.enemy, raider);
  assert.equal(ships[0], player);
  assert.equal(balls.length, 0);
  dom.step(600); // still playable
  assert.ok(ships.every(s => Number.isFinite(s.x) && Number.isFinite(s.hp)));
});
test('saves that do not fit are rejected without touching the game', () => {
  const good = serialize(), before = JSON.stringify(good);
  for (const bad of [null, {}, { ...good, v: 99 }, { ...good, seed: 7 }, { ...good, ships: good.ships.slice(1) },
    { ...good, state: {} }, { ...good, ports: good.ports.map(p => ({ ...p, stock: [null] })) }]) {
    assert.equal(restore(bad), false);
  }
  assert.equal(JSON.stringify(serialize()), before);
});
test('manual and automatic saves use separate slots and stay small', () => {
  saveGame();
  state.gold = 5;
  autosave();
  assert.equal(JSON.parse(localStorage.getItem(MANUAL_KEY)).state.gold, 777);
  assert.equal(JSON.parse(localStorage.getItem(autoKey(42))).state.gold, 5);
  assert.equal(localStorage.getItem(LAST_KEY), '42');
  assert.ok(localStorage.getItem(MANUAL_KEY).length < 500_000);
});
test('charting the same water again does not grow the save', () => {
  const n = reveals.length;
  restore(serialize());
  dom.step(5);
  assert.ok(reveals.length <= n + 1);
});
test('full storage is reported, not thrown', () => {
  const real = localStorage.setItem;
  localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  saveGame(); autosave();
  localStorage.setItem = real;
  assert.match(dom.elements.toast.textContent, /Could not save/);
});
test('New voyage needs two clicks, drops this autosave, and exit does not bring it back', () => {
  const click = dom.elements.new.listeners.click;
  click();
  assert.equal(location.href, '');
  click();
  assert.match(location.href, /^\?seed=\d+$/);
  dom.emit('pagehide');
  assert.equal(localStorage.getItem(autoKey(42)), null);
  assert.ok(localStorage.getItem(MANUAL_KEY));
});
