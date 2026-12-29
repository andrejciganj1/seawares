import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

installDom({ search: '?seed=42' });
await import('../src/main.js');
const { ports } = await import('../src/world/ports.js');
const { runMarket, supply, lacking, applyTown, growTown, foundTown, tooling, recordDelivery } = await import('../src/world/growth.js');
const { growthReport } = await import('../src/ui/port.js');
const { serialize, restore } = await import('../src/save.js');
const { ships, player } = await import('../src/state.js');
const { RUM, MOLASSES, TIMBER, IRON, TOOLS, G, FIRST_GOODS } = await import('../src/config.js');

const distillers = ports.filter(p => p.produces.includes(RUM)), growers = ports.filter(p => p.produces.includes(MOLASSES)), smiths = ports.filter(p => p.produces.includes(TOOLS));
const run = (p, seconds) => { for (let i = 0; i < seconds; i++) { applyTown(p); runMarket(p, 1); } };

test('cane islands and distilleries are different lawful ports, and each has its works on dry land', () => {
  assert.ok(distillers.length >= 2 && growers.length >= 2);
  assert.ok(distillers.every(p => !growers.includes(p) && !p.pirate && p.wants.includes(MOLASSES)));
  for (const [list, type] of [[distillers, 'distillery'], [growers, 'plantation']]) assert.ok(list.some(p => p.landmarks.some(l => l.type === type)));
});
test('a distillery turns molasses and timber into rum, and stands idle without them', () => {
  const p = distillers[0], stock = (m, t) => { p.stock[MOLASSES] = m; p.stock[TIMBER] = t; p.stock[RUM] = 20; };
  stock(200, 200); assert.equal(supply(p, RUM), 1); run(p, 120);
  const rum = p.stock[RUM];
  assert.ok(rum > 40 && p.stock[MOLASSES] < 175);
  assert.match(growthReport(p), /distillery is busy/);
  stock(0, 200); assert.equal(supply(p, RUM), 0); assert.equal(lacking(p, RUM), MOLASSES);
  assert.match(growthReport(p), /short of molasses/);
  run(p, 120); assert.ok(p.stock[RUM] < rum - 15);
  stock(200, 0); assert.equal(lacking(p, RUM), TIMBER);
});
test('saves from before molasses and rum still load', () => {
  const old = serialize();
  old.ports.forEach(p => { p.stock.length = FIRST_GOODS; }); old.ships.forEach(s => { s.cargo.length = FIRST_GOODS; });
  assert.equal(restore(old), true);
  assert.ok(ports.every(p => p.stock.length === G && p.stock.every(Number.isFinite)));
  assert.ok(ships.every(s => s.cargo.length === G) && player.cargo[RUM] === 0);
});
test('smithies stand in lawful ports of their own and forge tools from iron and timber', () => {
  assert.ok(smiths.length >= 2 && smiths.some(p => p.landmarks.some(l => l.type === 'smithy')));
  assert.ok(smiths.every(p => !p.pirate && !growers.includes(p) && !distillers.includes(p)));
  const p = smiths[0], stock = (i, t) => { p.stock[IRON] = i; p.stock[TIMBER] = t; p.stock[TOOLS] = 10; };
  stock(200, 200); assert.equal(supply(p, TOOLS), 1); run(p, 120);
  assert.ok(p.stock[TOOLS] > 20 && p.stock[IRON] < 190);
  assert.match(growthReport(p), /smithy is busy/);
  if (!p.produces.includes(IRON)) { stock(0, 200); assert.equal(lacking(p, TOOLS), IRON); assert.match(growthReport(p), /smithy is short of iron/); }
  stock(200, 0); assert.equal(supply(p, TOOLS), 0); assert.equal(lacking(p, TOOLS), TIMBER);
});
const buyer = dev => {
  const p = ports.find(q => !q.pirate && !q.produces.includes(TOOLS));
  Object.assign(p.town, foundTown(2, 0), { dev, peak: dev, stage: dev < 18 ? 0 : 2 }); applyTown(p);
  return p;
};
test('tools speed a growing port up, and make no difference to one in decline', () => {
  const change = (trade, tools) => { const p = buyer(40), dev = p.town.dev; p.town.trade = trade; p.stock[TOOLS] = tools; growTown(p, 1); return p.town.dev - dev; };
  assert.ok(change(40, 60) > change(40, 0) * 2 && change(40, 0) > 0);
  assert.ok(change(0, 0) < 0 && Math.abs(change(0, 60) - change(0, 0)) < 1e-9);
});
test('villages and larger ports ask for tools, use more while growing, and gain from a delivery', () => {
  assert.ok(!buyer(5).wants.includes(TOOLS));
  const p = buyer(40), use = trade => { p.town.trade = trade; applyTown(p); return p.consRate[TOOLS]; };
  assert.ok(p.wants.includes(TOOLS) && use(40) > use(0) * 2);
  const gain = g => { const t = p.town.trade; recordDelivery(p, g, 30); return p.town.trade - t; };
  assert.ok(gain(TOOLS) > gain(MOLASSES));
  p.town.trade = 40; p.stock[TOOLS] = 0; assert.match(growthReport(p), /grow faster if its builders had more tools/);
  p.stock[TOOLS] = 100; assert.equal(tooling(p), 1); assert.match(growthReport(p), /all the tools they need/);
});
test('saves from before tools still load', () => {
  const old = serialize();
  old.ports.forEach(p => { p.stock.length = TOOLS; }); old.ships.forEach(s => { s.cargo.length = TOOLS; });
  assert.equal(restore(old), true);
  assert.ok(ports.every(p => p.stock[TOOLS] > 0) && player.cargo[TOOLS] === 0);
});
