import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { state, ships, player } = await import('../src/state.js');
const { ports, lawfulPorts, piratePorts } = await import('../src/world/ports.js');
const Q = await import('../src/sim/quests.js');
const { damage, hostile } = await import('../src/sim/combat.js');
const { buyGoods } = await import('../src/trade.js');
const { cargoUsed, sellPrice } = await import('../src/economy.js');
const { serialize, restore } = await import('../src/save.js');
const { openPanel, closePanel, renderPortPanel } = await import('../src/ui/port.js');
const { isShallow, sampleHf } = await import('../src/world/terrain.js');
const { GOODS } = await import('../src/config.js');

const home = lawfulPorts[0], cove = piratePorts[0];
beforeEach(() => {
  while (state.quests.length) Q.abandonQuest(state.quests[0].id);
  ports.forEach(p => { p.offers = null; });
  Object.assign(state, { gold: 100, notoriety: 0, docked: -1, anchored: false, hold: 70 });
  Object.assign(player, { x: ports[home].dx, y: ports[home].dy, v: 0, dead: false, hp: 100 });
  player.cargo.fill(0);
});
/** Keep putting up fresh notices until there is one of this kind, then take it. */
function take(kind, pi = home) {
  for (let i = 0; i < 400; i++) {
    ports[pi].offers = null;
    const q = Q.offersAt(pi).find(o => o.kind === kind);
    if (q) { assert.equal(Q.takeQuest(ports[pi], q.id), q); return q; }
  }
  assert.fail(`no ${kind} offered`);
}

test('boards offer two or three different, well-formed quests, and keep them for a while', () => {
  for (const [pi, p] of ports.entries()) {
    const offers = Q.offersAt(pi);
    assert.ok(offers.length >= 2 && offers.length <= 3, p.name);
    assert.equal(new Set(offers.map(q => q.kind)).size, offers.length);
    for (const q of offers) {
      assert.ok(Q.validQuest(q) && q.reward > 50);
      assert.doesNotMatch(Object.values(Q.describe(q)).join(), /undefined|NaN/);
      assert.equal(['smuggle', 'plunder', 'prey'].includes(q.kind), p.pirate && q.kind !== 'treasure');
    }
    assert.equal(Q.offersAt(pi), offers);
  }
});
test('ports ask for what they lack, and hunt raiders when they are raided', () => {
  const p = ports[home], share = kind => { let n = 0; for (let i = 0; i < 300; i++) { p.offers = null; if (Q.offersAt(home)[0].kind === kind) n++; } return n; };
  const stock = p.stock.slice(), raid = p.town.raid;
  p.wants.forEach(g => { p.stock[g] = p.natural[g]; }); p.town.raid = 0;
  assert.equal(share('relief'), 0);
  const calm = share('hunt');
  p.town.raid = 3;
  assert.ok(share('hunt') > calm * 1.5);
  p.wants.forEach(g => { p.stock[g] = 1; });
  assert.ok(share('relief') > 60);
  p.stock.splice(0, 8, ...stock); p.town.raid = raid;
});
test('a letter pays on arrival, and is lost when late or when the ship sinks', () => {
  let q = take('letter');
  assert.ok(ports[q.to].charted);
  assert.deepEqual(Q.settleQuests(home), []);
  assert.deepEqual(Q.settleQuests(q.to), [q]);
  assert.equal(state.gold, 100 + q.reward);
  q = take('letter');
  state.time = q.until + 1; Q.updateQuests();
  assert.equal(state.quests.length, 0);
  take('letter'); take('treasure');
  damage(player, null, 999);
  assert.deepEqual(state.quests.map(x => x.kind), ['treasure']);
  assert.match(dom.elements.toast.textContent, /Lost with it: Letter/);
});
test('relief beats the market, helps the port, and cannot be bought where it is needed', () => {
  const p = ports[home];
  p.wants.forEach(g => { p.stock[g] = 5; });
  const q = take('relief');
  assert.ok(q.reward > sellPrice(p, q.good) * q.qty);
  state.docked = home; state.gold = 1e5;
  assert.equal(buyGoods(p, q.good, 5), 0);
  assert.ok(buyGoods(p, p.produces[0], 5) > 0);
  player.cargo[q.good] = q.qty - 1;
  assert.deepEqual(Q.settleQuests(home), []);
  player.cargo[q.good] = q.qty + 2;
  const stock = p.stock[q.good], trade = p.town.trade;
  assert.deepEqual(Q.settleQuests(home), [q]);
  assert.equal(player.cargo[q.good], 2);
  assert.ok(p.stock[q.good] === stock + q.qty && p.town.trade > trade);
});
test('a wanted captain waits near the port; only the player sinking them pays', () => {
  const find = q => ships.find(s => s.captain === q.name);
  let q = take('hunt'), s = find(q);
  assert.ok(Math.hypot(s.x - ports[home].dx, s.y - ports[home].dy) < 6000 && s.maxHp === 120);
  assert.equal(hostile(ships.find(x => x.kind === 'warden'), s), false);
  damage(s, player, 999);
  assert.ok(state.gold >= 100 + q.reward && !state.quests.length && !s.captain);
  q = take('hunt'); s = find(q); state.gold = 0;
  damage(s, ships.find(x => x.kind === 'trader'), 999);
  assert.ok(state.gold === 0 && !state.quests.length);
  q = take('hunt'); Q.abandonQuest(q.id);
  assert.equal(find(q), undefined);
});
test('treasure lies in reachable shallows and is raised by dropping anchor', () => {
  for (let i = 0; i < 12; i++) {
    const q = take('treasure');
    for (const [dx, dy] of [[0, 0], [50, 0], [-50, 0], [0, 50], [0, -50]]) assert.ok(isShallow(q.x + dx, q.y + dy) || sampleHf(q.x + dx, q.y + dy) > 0.18, 'not too deep to anchor');
    Object.assign(player, { x: q.x + 40, y: q.y }); Q.updateQuests();
    assert.equal(state.quests.length, 1);
    state.anchored = true; Q.updateQuests(); state.anchored = false;
    assert.equal(state.quests.length, 0);
  }
});
test('contraband takes up the hold and brings the wardens', () => {
  const warden = ships.find(s => s.kind === 'warden');
  assert.equal(hostile(warden, player), false);
  const q = take('smuggle', cove);
  assert.equal(cargoUsed(), 8);
  assert.equal(hostile(warden, player), true);
  Q.settleQuests(q.to);
  assert.ok(cargoUsed() === 0 && !hostile(warden, player));
  player.cargo[0] = 66;
  assert.match(Q.refusal({ kind: 'smuggle' }), /hold space/);
});
test('coves pay for stolen goods and for sunk merchants', () => {
  const g = take('plunder', cove);
  player.cargo[g.good] = g.qty;
  assert.deepEqual(Q.settleQuests(cove), [g]);
  const q = take('prey', cove);
  const merchants = ships.filter(s => s.kind === 'trader' && !s.dead);
  damage(merchants[0], ships.find(s => s.kind === 'raider'), 999);
  assert.equal(q.got, 0);
  for (let i = 1; i <= q.qty; i++) damage(merchants[i], player, 999);
  assert.equal(state.quests.length, 0);
});
test('three quests at most', () => {
  take('letter'); take('letter'); take('letter');
  assert.ok(Q.refusal({ kind: 'letter' }));
  const o = Q.offersAt(home)[0];
  assert.equal(Q.takeQuest(ports[home], o.id), null);
});
test('quests are saved, older saves load without them, and damaged ones are refused', () => {
  take('hunt'); take('letter'); Q.offersAt(home);
  const snap = serialize();
  while (state.quests.length) Q.abandonQuest(state.quests[0].id);
  assert.ok(restore(snap));
  assert.deepEqual(serialize(), snap);
  assert.ok(Q.questTarget(state.quests[0]), 'the captain is still at sea');
  const bad = structuredClone(snap); bad.quests[1].to = 999;
  assert.equal(restore(bad), false);
  const old = structuredClone(snap);
  delete old.quests; old.ports.forEach(p => { delete p.offers; delete p.offersAt; }); old.ships.forEach(s => { delete s.captain; delete s.lair; });
  assert.ok(restore(old));
  assert.deepEqual(state.quests, []);
  assert.ok(ships.every(s => !s.captain), 'no captain left over from the voyage before');
});
test('the board, the reminder, the chart and the spyglass show quests', () => {
  const q = take('letter'); take('hunt'); take('treasure');
  dom.step(1);
  assert.match(dom.elements.quests.innerHTML, /Letter to/);
  dom.key('m'); dom.step(1); dom.key('m'); dom.key('n'); dom.step(1); dom.key('n');
  openPanel(home); state.portTab = 'tavern'; renderPortPanel();
  assert.match(dom.elements.panel.innerHTML, /Your quests \(3 of 3\)/);
  closePanel(); openPanel(q.to);
  assert.match(dom.elements.panel.innerHTML, /Quest complete/);
  closePanel(); openPanel(home);
  assert.doesNotMatch(dom.elements.panel.innerHTML, /Quest complete/);
  for (const tab of ['bartender', 'crew', 'bard']) { Object.assign(state, { portTab: 'tavern', tavSel: tab }); renderPortPanel(); }
  closePanel();
});
test('every shipyard counter opens', () => {
  for (const pi of [home, cove]) {
    openPanel(pi);
    for (const y of ['repair', 'ammo', 'upgrades']) { Object.assign(state, { portTab: 'shipyard', yardSel: y }); renderPortPanel(); }
    closePanel();
  }
});
