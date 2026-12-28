import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom({ search: '?seed=42' });
await import('../src/main.js');
const { state, ships, player } = await import('../src/state.js');
const { ports, lawfulPorts } = await import('../src/world/ports.js');
const M = await import('../src/sim/morale.js');
const { fire, damage } = await import('../src/sim/combat.js');
const { stepShip, resetShip } = await import('../src/sim/ships.js');
const { serialize, restore } = await import('../src/save.js');
const { openPanel, closePanel, renderPortPanel } = await import('../src/ui/port.js');

const host = lawfulPorts.find(i => M.musicianAt(i));
const settle = seconds => { for (let i = 0; i < seconds * 10; i++) M.updateMorale(0.1); };
beforeEach(() => {
  Object.assign(state, { gold: 1000, docked: -1, food: 50, water: 50, playerStorm: 0, morale: 50, musician: null, lastMusician: '', moraleWarned: false, ammo: 20, quests: [], paused: false });
  Object.assign(player, { dead: false, hp: 100, crew: 16, rl: 0, rr: 0 });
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
  settle(400);
  assert.ok(state.morale > plain + 25);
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
test('sinking a raider raises spirits, within bounds', () => {
  const raider = ships.find(s => s.kind === 'raider' && !s.dead);
  damage(raider, player, raider.hp + 1);
  assert.ok(state.morale > 50);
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
  assert.equal(state.morale, M.START_MORALE);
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
