import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { state, player, ships } = await import('../src/state.js');
const { ports } = await import('../src/world/ports.js');
const { islands, isLand } = await import('../src/world/terrain.js');
const { update } = await import('../src/sim/update.js');
const { stones, piers, hazardAt, hullOn, lieOf } = await import('../src/world/hazards.js');
const { Batch, PLANTS } = await import('../src/render3d/geometry.js');
const { fitOut } = await import('../src/trade.js');
const { stepShip } = await import('../src/sim/ships.js');
dom.step(1);
state.ship = 'sloop'; fitOut();

const reefs = islands.flatMap(is => is.details.filter(d => d.type === 'reef'));
const wet = (x, y, r) => [0, 1, 2, 3, 4, 5, 6, 7].every(i => !isLand(x + Math.cos(i * 0.785) * r, y + Math.sin(i * 0.785) * r));
/** Sail at (x, y) from `far` away on heading `a` until something gives. */
function ram(x, y, a, far = 45) {
  Object.assign(player, { x: x - Math.cos(a) * far, y: y - Math.sin(a) * far, a, v: 50, sailNow: 1, hp: 100, bumpT: 0, dead: false });
  Object.assign(state, { docked: -1, anchored: false, anchorT: 0, playerStorm: 0 });
  for (let i = 0; i < 120 && player.hp === 100; i++) stepShip(player, 1 / 60, 0, 1);
  return 100 - player.hp;
}

test('nobody starts on a rock', () => {
  for (const s of ships) assert.ok(!(hullOn(s.x, s.y, s.a, 14)?.deep > 6), s.kind);
});
test('rocks are as large to a ship as they look', () => {
  assert.ok(reefs.length > 50);
  for (const d of reefs.slice(0, 40)) {
    const b = new Batch(600); b.add(PLANTS.reef[0], 0, 0, -1, lieOf(d));
    const at = stones({ ...d }).map(q => ({ ...q, x: q.x - d.x, y: q.y - d.y }));
    for (let i = 0; i < b.n * 3; i += 3) if (Math.abs(b.pos[i + 1]) < 1.5) assert.ok(at.some(q => Math.hypot(q.x - b.pos[i], q.y - b.pos[i + 2]) < q.r + 1), 'a drawn stone reaches outside its circle');
  }
});
test('striking a rock damages the ship and does not let it through', () => {
  const d = reefs.find(q => wet(q.x, q.y, 70) && !reefs.some(o => o !== q && Math.hypot(o.x - q.x, o.y - q.y) < 90));
  assert.ok(ram(d.x, d.y, 0.7) >= 5);
  assert.ok(Math.hypot(player.x - d.x, player.y - d.y) > 5);
  const near = Math.hypot(player.x - d.x, player.y - d.y);
  player.a += Math.PI; player.v = 20;
  for (let i = 0; i < 60; i++) stepShip(player, 1 / 60, 0, 1);
  assert.ok(Math.hypot(player.x - d.x, player.y - d.y) > near + 5, 'and it can sail away again');
});
test('running into a pier damages the ship, and longer piers reach further', () => {
  const p = ports[0], [main] = piers(p), x = main.x + Math.cos(main.a) * (main.len - 4), y = main.y + Math.sin(main.a) * (main.len - 4);
  assert.equal(hazardAt(x, y), 'pier');
  assert.ok(ram(x, y, main.a + Math.PI, 60) >= 4);
  const was = p.town.dev; p.town.dev = 5; const short = piers(p)[0].len; p.town.dev = 95;
  assert.ok(piers(p)[0].len >= short && piers(p).length > 1); p.town.dev = was;
});
test('every harbour is clear of rocks and piers, and merchants still reach port', () => {
  for (const p of ports) assert.equal(hazardAt(p.dx, p.dy), null, p.name);
  state.docked = 0; state.sailLevel = 0;
  const traders = ships.filter(s => s.kind === 'trader'), called = new Set();
  for (let i = 0; i < 60 * 150; i++) { const before = traders.map(s => s.state); update(1 / 60); traders.forEach((s, k) => { if (before[k] === 'sailing' && s.state === 'docked') called.add(s); }); }
  assert.ok(called.size > traders.length / 3, `${called.size} of ${traders.length}`);
});
