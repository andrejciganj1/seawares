import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { ports, lawfulPorts } = await import('../src/world/ports.js');
const { growTown, recordTrade, recordRaid, recordRaiderSunk, foundTown, stageFor, trend } = await import('../src/world/growth.js');
const { state, ships, player } = await import('../src/state.js');
const { damage } = await import('../src/sim/combat.js');
const { serialize, restore } = await import('../src/save.js');
const { standing } = await import('../src/render/towns.js');
const { sampleHf } = await import('../src/world/terrain.js');
const { growthReport } = await import('../src/ui/port.js');
const { STAGES } = await import('../src/config.js');

const port = () => { const p = ports[lawfulPorts[1]]; p.town = foundTown(2, 0.3); return p; };
const run = (p, seconds, each = () => {}) => { for (let i = 0; i < seconds; i++) { each(i); growTown(p, 1); } };
const built = p => p.plan.lots.filter(l => standing(p, l) && standing(p, l).type !== 'ruin').length;

test('trade makes a port grow, and its town, stock and crew with it', () => {
  const p = port(), dev = p.town.dev, houses = built(p), stock = p.maxStock;
  run(p, 1200, i => { if (i % 10 === 0) recordTrade(p, 30, 2); });
  assert.ok(p.town.dev > dev + 20);
  assert.ok(built(p) > houses + 10 && p.maxStock > stock && p.size === 3);
});
test('the same trade with raiding on top leaves a smaller port', () => {
  const p = port(), trade = i => { if (i % 15 === 0) recordTrade(p, 30, 1); };
  run(p, 1200, trade);
  const peaceful = p.town.dev;
  Object.assign(p.town, foundTown(2, 0.3));
  run(p, 1200, i => { trade(i); if (i % 90 === 0) recordRaid(p); });
  assert.ok(p.town.dev < peaceful - 12, `${p.town.dev} vs ${peaceful}`);
});
test('a raid leaves ruins, which are cleared in time', () => {
  const p = port();
  recordRaid(p, 3);
  const ruins = () => p.plan.lots.filter(l => standing(p, l)?.type === 'ruin').length;
  assert.ok(ruins() > 0);
  run(p, 900, i => { if (i % 15 === 0) recordTrade(p, 30, 1); }); // a port left without trade would go on emptying
  assert.ok(p.town.peak >= p.town.dev && p.town.peak - p.town.dev < 1);
});
test('sinking raiders relieves a port', () => {
  const p = port();
  recordRaid(p, 2); recordRaiderSunk(p);
  assert.ok(p.town.raid < 2);
});
test('prosperity stays between 0 and 100 whatever happens', () => {
  const p = port();
  run(p, 4000, () => recordTrade(p, 30, 50));
  assert.ok(p.town.dev <= 100);
  run(p, 4000, () => recordRaid(p, 5));
  assert.ok(p.town.dev >= 0 && p.maxStock > 0 && p.prodRate.every(Number.isFinite));
});
test('a port on the line between two stages does not flicker', () => {
  assert.equal(stageFor(STAGES[2].at - 1, 2), 2);
  assert.equal(stageFor(STAGES[2].at - 1, 1), 1);
  assert.equal(stageFor(STAGES[2].at - 4, 2), 1);
});
test('taking a merchant hurts the ports it sailed between; a drifting wreck does not', () => {
  const [a, b] = lawfulPorts, s = ships.find(x => x.kind === 'trader' && !x.dead);
  for (const [owner, hurt] of [[null, false], [player, true]]) {
    Object.assign(s, { dead: false, hp: 1, port: a, dest: b, state: 'sailing' });
    ports[a].town.raid = ports[b].town.raid = 0;
    damage(s, owner, 5);
    assert.equal(ports[b].town.raid > 0, hurt);
    assert.equal(ports[a].town.raid > 0, hurt);
  }
});
test('growth is saved, and saves from before ports could grow still load', () => {
  const p = ports[lawfulPorts[0]];
  Object.assign(p.town, { dev: 90, peak: 90, stage: 4 });
  const snap = serialize();
  p.town.dev = 5;
  assert.ok(restore(snap));
  assert.equal(p.town.dev, 90); assert.equal(p.size, 3);
  const old = serialize(); old.ports.forEach(q => delete q.town);
  assert.ok(restore(old));
  assert.ok(ports.every(q => Number.isFinite(q.town.dev)));
  const bad = serialize(); bad.ports[0].town.dev = null;
  assert.equal(restore(bad), false);
});
test('towns are planned on dry land, and every street connects back to the quay', () => {
  for (const p of ports) {
    assert.ok(p.plan.lots.length > 25, `${p.name}: ${p.plan.lots.length}`);
    for (const l of p.plan.lots) if (l.type !== 'lighthouse') assert.ok(sampleHf(l.x, l.y) > 0.18, p.name);
    for (const r of p.plan.roads) {
      for (let i = 1; i < r.at.length; i++) assert.ok(r.at[i] >= r.at[i - 1]);
      if (r.parent) assert.ok(r.parent.at[r.pi] <= r.at[0]);
    }
    for (const type of ['market', 'inn', 'yard']) assert.ok(p.plan.lots.some(l => l.type === type), `${p.name} has no ${type}`);
  }
});
test('every port can be drawn from the sea, on the chart, through the spyglass and in harbour', () => {
  for (const p of ports) {
    Object.assign(player, { x: p.dx, y: p.dy, v: 0, dead: false, hp: 100 });
    p.charted = true; state.nearPort = -1;
    dom.step(1); dom.key('m'); dom.step(1); dom.key('m'); dom.key('n'); dom.step(1); dom.key('n'); dom.step(1);
    if (!p.pirate) assert.match(growthReport(p), /Trade is/);
  }
  assert.ok([-1, 0, 1].includes(trend(ports[0].town)));
});
