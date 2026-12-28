import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { state, upg, ships, player } = await import('../src/state.js');
const { ports, lawfulPorts, piratePorts } = await import('../src/world/ports.js');
const { foundTown, applyTown } = await import('../src/world/growth.js');
const { HULLS } = await import('../src/config.js');
const T = await import('../src/trade.js');
const M = await import('../src/sim/mutiny.js');
const { updateMorale, influences } = await import('../src/sim/morale.js');
const { fire, hostile } = await import('../src/sim/combat.js');
const { setPaused } = await import('../src/pause.js');
const { serialize, restore } = await import('../src/save.js');
const { openPanel, closePanel, renderPortPanel } = await import('../src/ui/port.js');

const start = { ship: state.ship, gold: state.gold, hold: state.hold, hp: player.hp, maxHp: player.maxHp, crew: player.crew, cannons: player.cannons };
const sulk = seconds => { for (let i = 0; i < seconds * 10; i++) M.updateMutiny(0.1); };
beforeEach(() => {
  setPaused(false);
  for (const k in upg) upg[k] = 0;
  Object.assign(state, { ship: 'sloop', gold: 1000, docked: -1, food: 50, water: 50, morale: 5, mutinyT: 0, musician: null, owed: 0, weary: 0, sick: 0, foodAge: 0, notoriety: 0, quests: [], ammo: 20, ammoWarnT: 0 });
  T.fitOut();
  Object.assign(player, { dead: false, hp: 100, crew: 16, rl: 0, rr: 0 });
  player.cargo.fill(0);
});

test('a voyage starts in a small boat without guns', () => {
  assert.deepEqual(start, { ship: 'skiff', gold: 100, hold: HULLS.skiff.hold, hp: 40, maxHp: 40, crew: 2, cannons: 0 });
});
test('a small boat cannot fire or be refitted, and raiders leave it alone', () => {
  const raider = ships.find(s => s.kind === 'raider'), port = ports.find(p => !p.pirate && p.upgrades.length);
  assert.ok(hostile(raider, player) && fire(player, 1));
  Object.assign(state, { ship: 'skiff', gold: 50000 }); T.fitOut(); player.rr = player.rl = 0;
  assert.equal(hostile(raider, player), false);
  assert.equal(fire(player, 1), false);
  assert.equal(state.ammo < 20, true); assert.equal(T.buyUpgrade(port, port.upgrades[0]), false);
});
test('fishing boats are sold everywhere lawful, sloops from towns up, and small boats nowhere', () => {
  const p = ports[lawfulPorts[0]], sells = size => { p.town = foundTown(size, 0); applyTown(p); p.town.works = []; Object.assign(state, { ship: 'skiff', gold: 50000 }); T.fitOut(); return ['smack', 'sloop', 'brig'].filter(k => { const ok = T.buyShip(p, k); state.ship = 'skiff'; T.fitOut(); return ok; }); };
  assert.deepEqual([sells(1), sells(2), sells(3)], [['smack'], ['smack', 'sloop'], ['smack', 'sloop', 'brig']]);
  assert.equal(T.buyShip(ports[piratePorts[0]], 'smack'), false);
  state.ship = 'smack'; assert.equal(T.buyShip(p, 'skiff'), false);
});
test('every kind of neglect together can bring a crew to mutiny', () => {
  Object.assign(state, { morale: 50, owed: 500, weary: 100, foodAge: 1000, sick: 6 });
  for (let i = 0; i < 4000 && state.morale > M.BREWING; i++) { state.owed = 500; state.weary = 100; updateMorale(0.1); }
  assert.ok(state.morale <= M.BREWING, `${state.morale} ${JSON.stringify(influences())}`);
});
test('the crew mutters first, and can still be won back', () => {
  sulk(M.PATIENCE - 5);
  assert.ok(state.ship === 'sloop' && state.mutinyT > 0);
  state.morale = M.CALM + 1; sulk(1);
  assert.equal(state.mutinyT, 0);
  state.morale = 5; sulk(M.PATIENCE - 5);
  assert.equal(state.ship, 'sloop');
});
test('there is no mutiny in port', () => {
  state.docked = lawfulPorts[0]; sulk(M.PATIENCE * 3);
  assert.equal(state.ship, 'sloop');
});
test('mutineers take the ship and all aboard, and leave a small boat, a little gold and stores', () => {
  const p = ports[lawfulPorts[0]], { x, y } = player;
  p.town = foundTown(3, 0); applyTown(p); state.gold = 50000; T.fundWork(p, 'theatre');
  Object.assign(state, { gold: 5000, food: 2, water: 3, notoriety: 80, owed: 90, musician: { role: 'fiddler', name: 'A' } });
  upg.hull = 1; T.fitOut(); player.cargo[0] = 12;
  sulk(M.PATIENCE + 1);
  assert.deepEqual([state.ship, state.gold, state.hold, state.notoriety, state.owed, state.musician, state.mutinyT], ['skiff', 60, 8, 0, 0, null, 0]);
  assert.deepEqual([player.hp, player.maxHp, player.crew, player.cannons, player.x, player.y], [40, 40, 1, 0, x, y]);
  assert.ok(player.cargo.every(n => n === 0) && upg.hull === 0 && state.food === 30 && state.water === 30 && state.morale > M.CALM);
  assert.ok(p.town.works.includes('theatre'), 'buildings ashore stay');
  assert.ok(state.paused && /^Mutiny!.*60 gold/.test(dom.elements.paused.textContent));
  state.morale = 0; sulk(M.PATIENCE * 3);
  assert.equal(player.crew, 1, 'nobody fights over a small boat');
});
test('mutineers do not leave more gold than there was', () => {
  state.gold = 12; M.mutiny();
  assert.equal(state.gold, 12);
});
test('a brewing mutiny is saved, and older saves keep their sloop', () => {
  sulk(20);
  const snap = serialize(); state.mutinyT = 0;
  assert.ok(restore(snap) && state.mutinyT > 19);
  const old = structuredClone(snap); delete old.ship; delete old.crew.mutinyT;
  assert.ok(restore(old));
  assert.deepEqual([state.ship, state.mutinyT, player.cannons], ['sloop', 0, 4]);
  assert.equal(restore({ ...snap, crew: { ...snap.crew, mutinyT: 'soon' } }), false);
});
test('the yard shows what it can sell to a captain in a small boat', () => {
  const i = lawfulPorts[0], p = ports[i]; p.town = foundTown(1, 0); applyTown(p);
  Object.assign(state, { ship: 'skiff', portTab: 'shipyard', yardSel: 'upgrades' }); T.fitOut();
  openPanel(i); state.portTab = 'shipyard'; state.yardSel = 'upgrades'; renderPortPanel();
  const html = dom.elements.panel.innerHTML; closePanel();
  assert.ok(html.includes('data-s="smack"') && !html.includes('data-s="sloop"') && !html.includes('data-s="skiff"'));
});
