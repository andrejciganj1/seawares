import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { ports, lawfulPorts } = await import('../src/world/ports.js');
const { appeal, growTown, recordTrade, recordRaid, recordRaiderSunk, foundTown, stageFor, trend, outlook, recordDelivery, applyTown, boatsFor, missingLuxuries } = await import('../src/world/growth.js');
const { state, ships, player, boats } = await import('../src/state.js');
const { damage } = await import('../src/sim/combat.js');
const { launchBoats, updateBoats, hitBoat, afloat } = await import('../src/sim/fishing.js');
const { serialize, restore } = await import('../src/save.js');
const { plotLook } = await import('../src/render3d/land.js');
const looks = p => p.plan.lots.map((l, i) => plotLook(p, l, i)).filter(Boolean);
const { sampleHf } = await import('../src/world/terrain.js');
const { growthReport } = await import('../src/ui/port.js');
const { STAGES, LUXURIES, GOODS } = await import('../src/config.js');

const port = () => { const p = ports[lawfulPorts[1]]; p.town = foundTown(2, 0.3); return p; };
const run = (p, seconds, each = () => {}) => { for (let i = 0; i < seconds; i++) { each(i); growTown(p, 1); } };
const built = p => looks(p).filter(k => k.endsWith('|')).length;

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
  const ruins = () => looks(p).filter(k => k.endsWith('|burnt')).length;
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

const at = (p, dev) => { Object.assign(p.town, foundTown(2, 0), { dev, peak: dev, stage: stageFor(dev), comfort: 1 }); applyTown(p); return p; };
test('the richer a port, the more luxuries it asks for and uses up', () => {
  const p = port(), wanted = () => p.wants.filter(g => LUXURIES.includes(g));
  const makes = p.produces; p.produces = [0];
  const seen = [5, 25, 45, 70].map(dev => { at(p, dev); return { n: wanted().length, use: LUXURIES.reduce((t, g) => t + p.consRate[g], 0) }; });
  p.produces = makes;
  assert.equal(seen[0].n, 0);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i].n >= seen[i - 1].n && seen[i].use > seen[i - 1].use);
  assert.ok(seen[3].n >= 3);
});
test('a rich port short of luxuries is held back, a poor one does not mind', () => {
  const p = at(port(), 75);
  p.town.trade = 30;
  const luxuries = p.wants.filter(g => LUXURIES.includes(g)), full = outlook(p.town);
  luxuries.forEach(g => { p.stock[g] = 0; });
  growTown(p, 0.01);
  assert.ok(outlook(p.town) < full - 10);
  assert.deepEqual(missingLuxuries(p), luxuries);
  assert.match(growthReport(p), new RegExp(`short of .*${GOODS[luxuries[0]].n.toLowerCase()}`));
  luxuries.forEach(g => { p.stock[g] = 100; });
  growTown(p, 0.01);
  assert.ok(outlook(p.town) > full - 1 && missingLuxuries(p).length === 0);
  const poor = foundTown(1, 0);
  assert.equal(outlook({ ...poor, comfort: 0 }), outlook(poor));
});
test('a wanted luxury helps a port more than the same load of grain', () => {
  const p = at(port(), 75), g = p.wants.find(x => LUXURIES.includes(x));
  const gain = good => { const t = p.town.trade; recordDelivery(p, good, 30); return p.town.trade - t; };
  assert.ok(gain(g) > gain(0));
});
test('fishing boats stay on the water, bring their catch home, and grow in number with the port', () => {
  lawfulPorts.forEach(i => at(ports[i], 60));
  launchBoats();
  ships.forEach(s => { if (s.kind === 'raider') s.dead = true; });
  assert.ok(new Set(boats.map(b => b.port)).size >= lawfulPorts.length - 2, 'most ports have a fleet');
  assert.ok(boats.every(b => !b.port.pirate));
  const before = new Map(boats.map(b => [b.port, b.port.town.fish]));
  let aground = 0;
  for (let i = 0; i < 6000; i++) { updateBoats(1 / 30); if (i % 60 === 0) aground += boats.filter(b => afloat(b) && sampleHf(b.x, b.y) > 0.2).length; }
  assert.equal(aground, 0);
  for (const [p, fish] of before) assert.ok(p.town.fish > fish, p.name);
  assert.ok(boatsFor(90) > boatsFor(40) && boatsFor(40) > boatsFor(5) && boatsFor(0) >= 1);
});
test('fishing boats run for harbour from raiders, and a sunk one is replaced in time', () => {
  launchBoats();
  const b = boats.find(x => x.i === 0), r = ships.find(s => s.kind === 'raider');
  Object.assign(b, { state: 'fish', x: b.spot.x, y: b.spot.y, timer: 99 });
  Object.assign(r, { dead: false, x: b.x + 100, y: b.y });
  for (let i = 0; i < 20; i++) updateBoats(1 / 30);
  assert.equal(b.state, 'home');
  r.dead = true;
  const wanted = state.notoriety, raid = b.port.town.raid;
  assert.equal(hitBoat(b.x, b.y, player), b);
  assert.ok(state.notoriety > wanted && b.port.town.raid > raid && !afloat(b));
  for (let i = 0; i < 80; i++) updateBoats(1);
  assert.ok(b.sunk <= 0);
});
test('saves from before luxuries and fishing still load', () => {
  const old = serialize();
  old.ports.forEach(q => { delete q.town.comfort; delete q.town.fish; });
  assert.ok(restore(old));
  assert.ok(ports.every(q => Number.isFinite(q.town.fish) && Number.isFinite(q.town.comfort)));
});
test('buildings lost to raiders are remembered as burnt, those lost to poor trade are not', () => {
  const p = port();
  p.town.trade = 0;
  run(p, 600);
  assert.ok(p.town.dev < p.town.noted + 0.2 && p.town.peak > p.town.dev);
  assert.equal(p.town.burnt.length, 0);
  for (let i = 0; i < 4; i++) recordRaid(p, 1);
  assert.ok(p.town.burnt.length > 0);
  assert.ok(p.town.burnt.every(i => p.plan.lots[i].at > p.town.dev));
  run(p, 2400, i => { if (i % 5 === 0) recordTrade(p, 30, 2); });
  assert.equal(p.town.burnt.length, 0, 'rebuilt plots are forgotten');
});
test('busy ports pull ahead, quiet ones fall behind, and an untroubled port holds its size', () => {
  const t = foundTown(2, 0.3);
  assert.ok(Math.abs(outlook({ ...t, comfort: 1 }) - t.dev) < 0.01);
  const at = trade => outlook({ ...t, trade });
  assert.ok(at(22) > 70 && at(5.5) < 30);
});
test('merchants favour prosperous ports and avoid raided ones', () => {
  const t = foundTown(2, 0.3);
  assert.ok(appeal({ ...t, dev: 80 }) > appeal(t));
  assert.ok(appeal({ ...t, raid: 3 }) < appeal(t));
  assert.ok(appeal({ ...t, dev: 0 }) > 0, 'even a hamlet can be traded back to life');
});
test('burnt plots are saved, and older saves without them still load', () => {
  const p = port(); recordRaid(p, 3);
  const burnt = [...p.town.burnt], snap = serialize();
  p.town.burnt = [];
  assert.ok(restore(snap)); assert.deepEqual(p.town.burnt, burnt);
  const old = serialize(); old.ports.forEach(q => { delete q.town.burnt; delete q.town.noted; });
  assert.ok(restore(old)); assert.ok(ports.every(q => Array.isArray(q.town.burnt)));
});
