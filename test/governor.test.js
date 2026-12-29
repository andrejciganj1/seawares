import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { state, ships, player } = await import('../src/state.js');
const { ports, lawfulPorts, piratePorts } = await import('../src/world/ports.js');
const { foundTown, outlook, applyTown } = await import('../src/world/growth.js');
const { settleOffice } = await import('../src/world/industry.js');
const { fundWork } = await import('../src/trade.js');
const { PATRON, RUM, TOOLS, IRON, TAXES, WORKSHOP_COST } = await import('../src/config.js');
const V = await import('../src/sim/governor.js');
const { newRoam, planTrip } = await import('../src/sim/ships.js');
const { updateTrader } = await import('../src/sim/ai.js');
const { damage } = await import('../src/sim/combat.js');
const { serialize, restore } = await import('../src/save.js');
const { openPanel, closePanel, renderPortPanel } = await import('../src/ui/port.js');

const port = ports.find(p => !p.pirate && !p.produces.includes(RUM) && !p.produces.includes(TOOLS) && Object.keys(PATRON).every(k => p.plan.lots.some(l => l.fund === k)));
const natural = ports.map(p => [...p.produces]), marks = ports.map(p => p.landmarks.length);
beforeEach(() => {
  for (const i of lawfulPorts) { ports[i].town = foundTown(2, 0); settleOffice(ports[i]); }
  Object.assign(state, { gold: 50000, docked: -1, notoriety: 0 }); player.dead = false;
});
const elect = () => { fundWork(port, 'theatre'); fundWork(port, 'battery'); assert.ok(V.takeOffice(port)); return port.town.rule; };

test('the post is offered after two buildings, by lawful ports, one at a time', () => {
  assert.equal(V.takeOffice(port), false);
  fundWork(port, 'theatre'); assert.equal(V.worksWanted(port), 1); assert.equal(V.takeOffice(port), false);
  fundWork(port, 'battery'); assert.ok(V.takeOffice(port)); assert.equal(V.governed(), port);
  const other = ports.find(p => !p.pirate && p !== port); other.town.works = ['theatre', 'battery'];
  assert.equal(V.takeOffice(other), false);
  V.leaveOffice(port); assert.ok(V.takeOffice(other));
  const cove = ports[piratePorts[0]]; V.leaveOffice(other); cove.town.works = ['theatre', 'battery']; assert.equal(V.takeOffice(cove), false); cove.town.works = [];
});
test('taxes fill the treasury and pay the governor, and weigh on how large the port can grow', () => {
  const r = elect(), sizes = {}, takings = {};
  for (const t in TAXES) { V.setTax(port, t); sizes[t] = outlook(port.town); r.chest = r.pay = 0; for (let i = 0; i < 60; i++) V.runOffice(port, 1); takings[t] = r.chest; assert.ok(Math.abs(r.chest + r.pay - V.taxYield(port)) < 1e-6); }
  assert.ok(sizes.low > sizes.fair && sizes.fair > sizes.high && takings.low < takings.fair && takings.fair < takings.high);
  V.setTax(port, 'bribes'); assert.equal(r.tax, 'high');
  r.pay = 12.7; const gold = state.gold; assert.equal(V.collectPay(port), 12); assert.equal(state.gold, gold + 12);
  r.chest = 0; assert.equal(V.endow(port, 100), 100); assert.equal(r.chest, 100); assert.equal(state.gold, gold - 88);
});
test('the treasury pays for buildings, never beyond what it holds, and never without a governor', () => {
  assert.equal(fundWork(port, 'drydock', true), false);
  const r = elect(), gold = state.gold;
  r.chest = 1499; assert.equal(fundWork(port, 'drydock', true), false);
  r.chest = 1600; state.gold = 0; assert.ok(fundWork(port, 'drydock', true)); assert.equal(r.chest, 100); assert.equal(state.gold, 0);
  state.gold = gold;
});
test('merchants fill a standing order, for a fee, until there is enough', () => {
  const r = elect(), from = ports.find(p => p !== port && !p.pirate && p.produces.includes(IRON)), s = ships.find(q => q.kind === 'trader');
  V.setOrder(port, IRON); r.chest = 5000; port.stock[IRON] = 0; from.stock[IRON] = 200;
  const went = () => { let n = 0; for (let i = 0; i < 200; i++) { from.stock[IRON] = 200; s.port = ports.indexOf(from); s.cargo.fill(0); planTrip(s); if (s.ordered) { n++; assert.ok(ports[s.dest] === port && s.cargo[IRON] === 30); } } return n; };
  assert.ok(went() > 80);
  while (!s.ordered) { from.stock[IRON] = 200; s.port = ports.indexOf(from); s.cargo.fill(0); planTrip(s); }
  Object.assign(s, s.path.at(-1), { pi: s.path.length - 1, dead: false, state: 'sailing' });
  updateTrader(s, 1 / 60);
  assert.equal(port.stock[IRON], 30); assert.ok(Math.abs(5000 - r.chest - V.orderFee(IRON) * 30) < 1e-6); assert.equal(s.ordered, false);
  port.stock[IRON] = 100; assert.equal(went(), 0);
  port.stock[IRON] = 0; r.chest = 5; assert.equal(went(), 0);
  V.setOrder(port, IRON); assert.equal(r.order, null);
});
test('a patrol keeps two wardens near the port', () => {
  const near = () => ships.filter(s => s.kind === 'warden').filter(s => { newRoam(s); const e = s.path.at(-1); return Math.hypot(e.x - port.dx, e.y - port.dy) < 1900 && V.patrols(s); }).length;
  elect(); assert.equal(near(), 0);
  V.setPatrol(port, true); assert.equal(near(), 2);
});
test('a new workshop makes its goods on its own site, one to an island', () => {
  const r = elect(), i = ports.indexOf(port);
  r.chest = WORKSHOP_COST - 1; assert.equal(V.buildWorkshop(port, RUM), false);
  r.chest = WORKSHOP_COST * 2; assert.ok(V.buildWorkshop(port, RUM));
  assert.ok(port.produces.includes(RUM) && port.prodRate[RUM] > 0 && port.landmarks.some(l => l.type === 'distillery') && port.landmarks.some(l => l.type === 'residence'));
  assert.equal(V.buildWorkshop(port, TOOLS), false);
  port.town = foundTown(2, 0); settleOffice(port);
  assert.deepEqual(port.produces, natural[i]); assert.equal(port.landmarks.length, marks[i]);
});
test('sinking a merchant who trades with the port costs the post, any other does not', () => {
  elect(); const s = ships.find(q => q.kind === 'trader'), here = ports.indexOf(port), [a, b] = lawfulPorts.filter(i => i !== here);
  Object.assign(s, { dead: false, state: 'sailing', port: a, dest: b, hp: 1 }); damage(s, player, 5); assert.equal(V.governed(), port);
  Object.assign(s, { dead: false, state: 'sailing', port: a, dest: here, hp: 1 }); damage(s, ships.find(q => q.kind === 'raider'), 5); assert.equal(V.governed(), port);
  Object.assign(s, { dead: false, hp: 1 }); damage(s, player, 5); assert.equal(V.governed(), null);
  assert.equal(port.town.works.length, 2);
});
test('the office is saved, older voyages load without one, and nonsense is refused', () => {
  const old = serialize(); old.ports.forEach(p => { delete p.town.rule; delete p.town.seat; delete p.town.workshop; }); old.ships.forEach(s => delete s.ordered);
  const r = elect(); r.chest = 5000; V.setOrder(port, IRON); V.buildWorkshop(port, TOOLS);
  const snap = serialize(), i = ports.indexOf(port);
  assert.ok(restore(old)); assert.equal(V.governed(), null); assert.deepEqual(port.produces, natural[i]);
  assert.ok(restore(snap)); assert.deepEqual(serialize(), snap);
  assert.ok(V.governed() === port && port.produces.includes(TOOLS) && port.town.rule.order === IRON);
  for (const spoil of [t => { t.rule.tax = 'toString'; }, t => { t.rule.chest = null; }, t => { t.rule.order = 99; }, t => { t.workshop = 3; }]) {
    const bad = structuredClone(snap); spoil(bad.ports[i].town); assert.equal(restore(bad), false);
  }
  const two = structuredClone(snap); two.ports[lawfulPorts.find(k => k !== i)].town.rule = snap.ports[i].town.rule; assert.equal(restore(two), false);
});
test('nearly every port has a place for the house of its governor', () => {
  let homeless = 0;
  for (const i of lawfulPorts) { ports[i].town.seat = true; settleOffice(ports[i]); if (!ports[i].landmarks.some(l => l.type === 'residence')) homeless++; }
  assert.ok(homeless <= 1, `${homeless} without`);
});
test('the screens offer the post, run it and give it up', () => {
  const html = () => dom.elements.panel.innerHTML, click = data => { const b = { dataset: data, closest: q => q === 'button' ? b : null }; dom.elements.panel.listeners.click({ target: b }); };
  openPanel(ports.indexOf(port)); state.portTab = 'invest'; renderPortPanel(); assert.match(html(), /Pay for two buildings/);
  port.town.works = ['theatre', 'battery']; renderPortPanel(); assert.match(html(), /Accept the post/);
  click({ act: 'takeOffice' }); assert.match(html(), /Governor of/);
  click({ act: 'tax', t: 'high' }); click({ act: 'patrol', on: '1' }); click({ act: 'order', g: String(port.wants[0]) }); click({ act: 'endow', n: '1000' });
  assert.deepEqual({ ...port.town.rule, pay: 0 }, { tax: 'high', chest: 1000, pay: 0, order: port.wants[0], patrol: true });
  port.town.rule.chest = 9000; click({ act: 'workshop', g: String(RUM) }); click({ act: 'fundPublic', w: 'drydock' });
  assert.ok(port.town.workshop === RUM && port.town.works.includes('drydock'));
  click({ act: 'leaveOffice' }); assert.ok(V.governed()); click({ act: 'leaveOffice' }); assert.equal(V.governed(), null);
  closePanel(); applyTown(port);
});
