import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { state, ships, player } = await import('../src/state.js');
const { ports, lawfulPorts } = await import('../src/world/ports.js');
const { RUM, CASK } = await import('../src/config.js');
const M = await import('../src/sim/morale.js');
const { fire, damage } = await import('../src/sim/combat.js');
const { stepShip, resetShip } = await import('../src/sim/ships.js');
const { buyFood, replaceFood, fitOut } = await import('../src/trade.js');
const { serialize, restore } = await import('../src/save.js');
const { openPanel, closePanel, renderPortPanel } = await import('../src/ui/port.js');

const host = lawfulPorts.find(i => M.musicianAt(i));
const settle = seconds => { for (let i = 0; i < seconds * 10; i++) M.updateMorale(0.1); };
beforeEach(() => {
  Object.assign(state, { ship: 'sloop', gold: 1000, docked: -1, food: 50, water: 50, cask: 0, ration: true, playerStorm: 0, morale: 50, musician: null, lastMusician: '', moraleWarned: false, weary: 0, sick: 0, sickT: 0, owed: 0, payT: 0, foodAge: 0, ammo: 20, quests: [], paused: false });
  Object.assign(player, { dead: false, hp: 100, crew: 16, rl: 0, rr: 0 });
  fitOut();
  player.cargo.fill(0);
});

test('at steady morale the ship handles as built, and moods move speed and guns only for the player', () => {
  assert.equal(M.speedFactor(player), 1);
  assert.equal(M.gunFactor(player), 1);
  const reload = morale => { state.morale = morale; player.rl = 0; assert.ok(fire(player, -1)); return player.rl; };
  assert.ok(reload(90) < reload(50) && reload(50) < reload(10));
  const other = ships.find(s => s !== player);
  assert.equal(M.speedFactor(other), 1);
  assert.equal(M.gunFactor(other), 1);
});
test('a happy crew sails faster', () => {
  const run = morale => {
    state.morale = morale; resetShip(player); state.windA = player.a; player.sailNow = 1; player.v = 0;
    const from = { x: player.x, y: player.y, a: player.a };
    let v = 0; for (let i = 0; i < 300; i++) { Object.assign(player, from); stepShip(player, 1 / 60, 0, 1); v = player.v; }
    return v;
  };
  const steady = run(50);
  assert.ok(run(100) > steady * 1.08 && run(0) < steady * 0.92);
});
test('a musician lifts morale and keeps it up, hunger and thirst wear it down', () => {
  settle(400);
  const plain = state.morale;
  state.gold = M.MUSICIAN_COST;
  assert.ok(M.hireMusician(host));
  assert.equal(state.gold, 0);
  state.gold = 1000; state.foodAge = 0; settle(140);
  assert.ok(state.morale > plain + 20);
  state.water = 0; settle(400);
  assert.ok(state.morale < 40);
});
test('one musician at a time, who leaves the tavern when hired and takes a place in the crew', () => {
  player.crew = 10;
  const m = M.hireMusician(host);
  assert.equal(player.crew, 11);
  assert.equal(M.musicianAt(host), null);
  assert.equal(M.hireMusician(lawfulPorts.find(i => i !== host && M.musicianAt(i))), null);
  assert.equal(state.musician, m);
  state.musician = null; state.gold = 0;
  assert.equal(M.hireMusician(lawfulPorts.find(i => i !== host && M.musicianAt(i))), null);
});
test('losing sailors hurts, and the musician can be among them', () => {
  M.hireMusician(host);
  player.crew = 2; state.morale = 50;
  const real = Math.random; Math.random = () => 0;
  damage(player, null, 5);
  Math.random = real;
  assert.equal(player.crew, 1);
  assert.equal(state.musician, null);
  assert.ok(state.morale < 50);
});
test('defeating any ship raises spirits, within bounds', () => {
  for (const kind of ['raider', 'warden', 'trader']) {
    const foe = ships.find(s => s.kind === kind && !s.dead);
    state.morale = 50; damage(foe, player, foe.hp + 1);
    assert.equal(state.morale, 50 + M.CHEER[kind]);
  }
  M.cheer(500); assert.equal(state.morale, 100);
  M.cheer(-500); assert.equal(state.morale, 0);
});
test('morale and the musician are saved, older saves load without them, and broken ones are refused', () => {
  M.hireMusician(host); state.morale = 71;
  const snap = serialize(), name = state.musician.name;
  Object.assign(state, { morale: 5, musician: null });
  assert.equal(restore(snap), true);
  assert.equal(state.morale, 71);
  assert.equal(state.musician.name, name);
  const { crew, ...old } = snap;
  assert.equal(restore(old), true);
  assert.equal(state.morale, M.CREW_START.morale);
  assert.equal(state.musician, null);
  for (const bad of [{ ...crew, morale: null }, { ...crew, musician: { ...crew.musician, role: 'cook' } }, { ...crew, musician: { ...crew.musician, name: '<b>' } }]) assert.equal(restore({ ...snap, crew: bad }), false);
});
test('the tavern offers the musician and shows what morale does', () => {
  openPanel(host);
  state.portTab = 'tavern'; state.tavSel = 'crew'; renderPortPanel();
  const { name } = M.musicianAt(host), html = () => dom.elements.panel.innerHTML;
  assert.ok(html().includes(name) && html().includes('data-act="musician"'));
  M.hireMusician(host); renderPortPanel();
  assert.ok(html().includes(name) && !html().includes('data-act="musician"'));
  assert.equal(M.deckMusic(), null);
  closePanel();
  assert.equal(M.deckMusic(), state.musician.instrument);
});
test('one fight is no hardship, too much fighting wears the crew down, and rest helps', () => {
  for (let i = 0; i < 6; i++) { player.rl = 0; fire(player, -1); }
  assert.equal(M.restingMorale(), 50);
  const raider = ships.find(s => s.kind === 'raider');
  for (let i = 0; i < 30; i++) { player.hp = 100; player.crew = 16; damage(player, raider, 1); }
  assert.ok(M.restingMorale() < 35);
  state.docked = host; settle(120);
  assert.equal(M.restingMorale(), 50);
});
test('wages fall due at sea, what cannot be paid is owed, and owing lowers morale until it is settled', () => {
  settle(M.PAY_T + 1);
  assert.equal(state.gold, 1000 - 16 * M.WAGE);
  state.gold = 5; state.foodAge = 0; settle(M.PAY_T + 1);
  assert.equal(state.owed, 16 * M.WAGE);
  assert.equal(state.gold, 5);
  assert.equal(M.restingMorale() <= 35, true);
  state.docked = host; const owed = state.owed; settle(400);
  assert.equal(state.owed, owed); // no pay day in port
  M.payOwed(); assert.equal(state.gold, 0); assert.equal(state.owed, owed - 5);
  state.gold = 100; state.foodAge = 0; M.payOwed(); assert.equal(state.owed, 0);
  assert.equal(M.restingMorale(), 50);
});
test('food goes stale, stale food makes sailors sick, which is worse, and fresh food and port cure them', () => {
  settle(M.FRESH_T - 5); assert.equal(M.staleness(), 0);
  settle(90);
  assert.equal(state.sick > 0 || M.staleness() > 0.3, true);
  settle(240);
  const why = Object.fromEntries(M.influences());
  assert.ok(state.sick > 2);
  assert.ok(why.sickness < why['stale food'] && why['stale food'] < 0, JSON.stringify(why));
  settle(900); assert.ok(state.sick < player.crew * 0.61);
  assert.ok(M.fitHands(player) < player.crew);
  state.docked = host; state.gold = 1000;
  assert.ok(replaceFood(ports[host]) > 0);
  assert.equal(M.staleness(), 0);
  settle(90); assert.equal(state.sick, 0);
});
test('fresh food mixes with the old', () => {
  Object.assign(state, { food: 25, foodAge: 300, docked: host });
  buyFood(ports[host], 25);
  assert.ok(Math.abs(state.foodAge - 150) < 1e-9);
});
test('saves from before wages and sickness still load', () => {
  const snap = serialize(), { morale, musician, lastMusician } = snap.crew;
  state.owed = 99; state.sick = 3;
  assert.equal(restore({ ...snap, crew: { morale, musician, lastMusician } }), true);
  assert.equal(state.owed, 0); assert.equal(state.sick, 0);
  assert.equal(restore({ ...snap, crew: { ...snap.crew, owed: 'x' } }), false);
});
test('rum from the hold cheers the crew and stretches the water, unless it is kept for sale', () => {
  state.water = 40; player.cargo[RUM] = 2;
  assert.ok(M.restingMorale() > 50);
  M.quench(4);
  assert.equal(state.water, 37); assert.equal(player.cargo[RUM], 1); assert.equal(state.cask, CASK - 1);
  state.cask = 0; state.ration = false;
  assert.equal(M.restingMorale(), 50);
  M.quench(4);
  assert.equal(state.water, 33); assert.equal(player.cargo[RUM], 1);
});
test('with the water gone the crew lives on rum, even rum meant for sale, and only then goes thirsty', () => {
  state.water = 1; state.ration = false; player.cargo[RUM] = 2;
  M.quench(11);
  assert.equal(state.water, 0); assert.equal(player.cargo[RUM], 1);
  assert.ok(!M.influences().some(([why]) => why === 'thirst'));
  M.quench(30);
  assert.equal(M.drink(), 0); assert.equal(player.cargo[RUM], 0);
  assert.ok(M.influences().some(([why]) => why === 'thirst'));
});
