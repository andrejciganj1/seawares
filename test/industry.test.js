import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

installDom({ search: '?seed=42' });
await import('../src/main.js');
const { ports } = await import('../src/world/ports.js');
const { runMarket, supply, lacking, applyTown } = await import('../src/world/growth.js');
const { growthReport } = await import('../src/ui/port.js');
const { serialize, restore } = await import('../src/save.js');
const { ships, player } = await import('../src/state.js');
const { RUM, MOLASSES, TIMBER, G, FIRST_GOODS } = await import('../src/config.js');

const distillers = ports.filter(p => p.produces.includes(RUM)), growers = ports.filter(p => p.produces.includes(MOLASSES));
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
