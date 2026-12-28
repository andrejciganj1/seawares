import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { state, upg, ships, balls, player } = await import('../src/state.js');
const { ports, lawfulPorts, piratePorts } = await import('../src/world/ports.js');
const { foundTown, applyTown, growTown, recordRaid, outlook, hasWork } = await import('../src/world/growth.js');
const T = await import('../src/trade.js');
const E = await import('../src/economy.js');
const { HULLS, PATRON, GOODS, PURSE_CAP } = await import('../src/config.js');
const { updateBatteries } = await import('../src/sim/battery.js');
const { resetShip } = await import('../src/sim/ships.js');
const { plotLook } = await import('../src/render3d/land.js');
const standing = (p, lot) => plotLook(p, lot, p.plan.lots.indexOf(lot)).split('|')[0];
const { serialize, restore } = await import('../src/save.js');
const { openPanel, closePanel, renderPortPanel, refreshPanel } = await import('../src/ui/port.js');

const port = ports[lawfulPorts[0]];
beforeEach(() => {
  for (const i of lawfulPorts) { ports[i].town = foundTown(3, 0); applyTown(ports[i]); }
  for (const k in upg) upg[k] = 0;
  Object.assign(state, { gold: 50000, ship: 'sloop', docked: -1, ammo: 20, quests: [], notoriety: 0 });
  T.fitOut(); player.hp = 100; player.crew = 16; player.dead = false; player.cargo.fill(0);
});

test('a new ship brings its own strengths, and refits, crew and cargo move along', () => {
  T.buyUpgrade(port, port.upgrades[0]); upg.hold = 1; T.fitOut();
  player.cargo[0] = 40;
  const gold = state.gold;
  assert.ok(T.buyShip(port, 'brig'));
  assert.equal(gold - state.gold, HULLS.brig.cost - HULLS.sloop.cost / 2);
  assert.equal(state.hold, HULLS.brig.hold + 20);
  assert.deepEqual([player.crew, player.maxCrew, player.cargo[0], player.hp], [16, HULLS.brig.crew, 40, player.maxHp]);
  const next = state.gold;
  assert.ok(T.buyShip(port, 'frigate'));
  assert.equal(next - state.gold, HULLS.frigate.cost - HULLS.brig.cost / 2);
});
test('ships are not sold for too little gold, twice, with too much cargo aboard, or at small ports and coves', () => {
  state.gold = E.shipCost('brig') - 1; assert.equal(T.buyShip(port, 'brig'), false);
  state.gold = 50000; assert.ok(T.buyShip(port, 'merchantman')); assert.equal(T.buyShip(port, 'merchantman'), false);
  player.cargo[0] = 120; assert.equal(T.buyShip(port, 'frigate'), false);
  player.cargo[0] = 0;
  assert.equal(T.buyShip(ports[piratePorts[0]], 'frigate'), false);
  port.town = foundTown(1, 0); applyTown(port);
  assert.equal(T.buyShip(port, 'frigate'), false);
  assert.ok(T.fundWork(port, 'drydock') && T.buyShip(port, 'frigate'), 'a dry dock sells ships anywhere');
});
test('the ship is kept after being sunk, and saved with the voyage', () => {
  T.buyShip(port, 'frigate'); player.hp = 0; player.crew = 1;
  resetShip(player);
  assert.deepEqual([player.hp, player.crew, player.cannons], [280, 36, 12]);
  T.fundWork(port, 'theatre');
  const snap = serialize();
  state.ship = 'sloop'; port.town.works = [];
  assert.ok(restore(snap));
  assert.ok(state.ship === 'frigate' && hasWork(port, 'theatre'));
  assert.equal(restore({ ...snap, ship: 'toString' }), false);
  const bad = structuredClone(snap); bad.ports[lawfulPorts[0]].town.works = ['castle'];
  assert.equal(restore(bad), false);
});
test('voyages from before ships and buildings could be bought still load', () => {
  const old = serialize(); delete old.ship; old.ports.forEach(p => { delete p.town.works; delete p.town.purse; });
  assert.ok(restore(old));
  assert.equal(state.ship, 'sloop');
  assert.ok(ports.every(p => Array.isArray(p.town.works) && p.town.purse === 0));
});
test('nearly every port has room for all four buildings, and they stand only once paid for', () => {
  let missing = 0;
  for (const i of lawfulPorts) for (const k in PATRON) {
    const p = ports[i], lot = p.plan.lots.find(l => l.fund === k);
    if (!lot) { missing++; assert.equal(T.fundWork(p, k), false); continue; }
    p.town.dev = p.town.peak = 100; assert.equal(standing(p, lot), '');
    assert.ok(T.fundWork(p, k)); assert.equal(T.fundWork(p, k), false);
    p.town.dev = 0; assert.equal(standing(p, lot), k);
    state.gold = 50000;
  }
  assert.ok(missing <= 3, `${missing} plots missing`);
  assert.equal(T.fundWork(ports[piratePorts[0]], 'theatre'), false);
});
test('each building does what it says', () => {
  const p = port, before = outlook(p.town), rate = E.repairRate(p), pool = p.maxCrewPool, buy = E.buyPrice(p, 7), sell = E.sellPrice(p, 7);
  for (const k in PATRON) assert.ok(T.fundWork(p, k));
  assert.ok(outlook(p.town) > before);
  assert.equal(E.repairRate(p), rate / 2);
  assert.equal(p.maxCrewPool, pool * 2);
  assert.ok(E.buyPrice(p, 7) < buy && E.sellPrice(p, 7) > sell);
  recordRaid(p); assert.equal(p.town.raid, 0.5);
  for (let i = 0; i < 6000; i++) growTown(p, 1);
  assert.equal(p.town.purse, PURSE_CAP);
  const gold = state.gold;
  assert.equal(T.collectPurse(p), PURSE_CAP); assert.equal(state.gold, gold + PURSE_CAP); assert.equal(T.collectPurse(p), 0);
});
test('a trading house never lets you profit from buying and reselling on the spot', () => {
  T.fundWork(port, 'tradehouse'); state.hold = 1000;
  for (let g = 0; g < GOODS.length; g++) for (const n of [1, 10, 999]) for (let s = 1; s < 400; s += 7) {
    port.stock[g] = s; state.gold = 100000;
    T.sellGoods(port, g, T.buyGoods(port, g, n));
    assert.ok(state.gold <= 100000, `${GOODS[g].n} at ${s}`);
  }
});
test('a battery fires on raiders, never on merchants or the player', () => {
  T.fundWork(port, 'battery');
  const lot = port.plan.lots.find(l => l.fund === 'battery'), r = ships.find(s => s.kind === 'raider');
  ships.forEach(s => { if (s.kind === 'raider') s.dead = true; });
  balls.length = 0;
  for (let i = 0; i < 100; i++) updateBatteries(0.1);
  assert.equal(balls.length, 0);
  Object.assign(r, { dead: false, captain: null, x: port.dx, y: port.dy, v: 0, hp: 70, maxHp: 70 });
  Object.assign(player, { x: (lot.x + port.dx) / 2, y: (lot.y + port.dy) / 2 });
  updateBatteries(1);
  assert.ok(balls.length === 3 && balls.every(b => b.lob));
  const hp = player.hp;
  dom.step(64);
  assert.ok(r.hp < 70 || r.dead); assert.equal(player.hp, hp);
});
test('the invest and shipyard screens draw at every port', () => {
  for (const [i, p] of ports.entries()) {
    openPanel(i); state.portTab = 'shipyard'; state.yardSel = 'upgrades'; renderPortPanel();
    if (!p.pirate) { state.portTab = 'invest'; renderPortPanel(); assert.match(dom.elements.panel.innerHTML, /Invest in/); }
    refreshPanel(); closePanel();
  }
});
