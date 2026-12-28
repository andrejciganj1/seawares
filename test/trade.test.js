import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

installDom();
const { state, upg, setPlayer } = await import('../src/state.js');
const { G } = await import('../src/config.js');
const T = await import('../src/trade.js');
const { buyPrice, sellPrice } = await import('../src/economy.js');

let port, player;
beforeEach(() => {
  port = { wants: [], town: { trade: 0, fish: 0 }, stock: Array(G).fill(100), pirate: false, crewAvail: 3, crewCost: 10, upgrades: ['hull', 'hold'] };
  player = { cargo: Array(G).fill(0), crew: 10, maxCrew: 16, hp: 50, maxHp: 100, cannons: 4, speed: 58 };
  setPlayer(player);
  Object.assign(state, { ship: 'sloop', gold: 1000, hold: 30, food: 10, water: 10, ammo: 20, notoriety: 0 });
  for (const k in upg) upg[k] = 0;
});

test('buying stops at the hold limit and moves stock and gold', () => {
  assert.equal(T.buyGoods(port, 0, 999), 30);
  assert.equal(port.stock[0], 70);
  assert.ok(state.gold < 1000);
});
test('buying never overspends', () => {
  state.gold = 25;
  T.buyGoods(port, 0, 999);
  assert.ok(state.gold >= 0 && state.gold < buyPrice(port, 0));
});
test('scarcity raises prices', () => {
  const before = buyPrice(port, 0);
  port.stock[0] = 10;
  assert.ok(buyPrice(port, 0) > before);
});
test('buying and selling back at the same port never makes a profit', () => {
  for (const stock of [1, 5, 15, 40, 100, 300]) for (let g = 0; g < G; g++) {
    port.stock[g] = stock; state.gold = 100000;
    T.sellGoods(port, g, T.buyGoods(port, g, 30));
    assert.ok(state.gold <= 100000, `good ${g} at stock ${stock}`);
  }
});
test('you cannot sell what you do not have', () => {
  assert.equal(T.sellGoods(port, 0, 5), 0);
  assert.equal(state.gold, 1000);
});
test('pirate coves pay a flat price', () => {
  const lawful = sellPrice(port, 7);
  port.pirate = true;
  assert.ok(sellPrice(port, 7) < lawful);
});
test('hiring is limited by who is available', () => {
  assert.equal(T.hireCrew(port, 99), 3);
  assert.equal(state.gold, 970);
});
test('provisions, shot and repairs stop at their caps', () => {
  T.buyFood(port, 999); T.buyWater(999); T.buyShot(port, 999); T.repairHull(port);
  assert.deepEqual([state.food, state.water, state.ammo, player.hp], [50, 50, 40, 100]);
  assert.equal(T.buyFood(port, 10) + T.buyWater(10) + T.buyShot(port, 10) + T.repairHull(port), 0);
});
test('repairs are partial when gold is short', () => {
  state.gold = 5;
  assert.ok(T.repairHull(port) > 0);
  assert.equal(state.gold, 0);
  assert.ok(player.hp < 100);
});
test('upgrades apply once per purchase, up to the maximum, only where offered', () => {
  state.gold = 100000;
  assert.ok(T.buyUpgrade(port, 'hold') && T.buyUpgrade(port, 'hold'));
  assert.equal(T.buyUpgrade(port, 'hold'), false);
  assert.equal(state.hold, 70);
  assert.equal(T.buyUpgrade(port, 'sails'), false);
});
test('a bribe needs both a bounty and the gold', () => {
  assert.equal(T.payBribe(), false);
  state.notoriety = 50; state.gold = 149;
  assert.equal(T.payBribe(), false);
  state.gold = 150;
  assert.equal(T.payBribe(), true);
  assert.deepEqual([state.gold, state.notoriety], [0, 0]);
});
