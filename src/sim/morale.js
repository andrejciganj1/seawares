// How the crew feels (0-100), and the musician who lifts their spirits. At STEADY the ship handles as built; happier crews
// trim the sails and work the guns faster, unhappy ones slower. Between events, morale drifts to where `restingMorale` puts it.
import { FOOD_CAP, WATER_CAP, RUM, CASK } from '../config.js';
import { clamp } from '../util.js';
import { h2 } from '../random.js';
import { state, player } from '../state.js';
import { ports } from '../world/ports.js';
import { hasWork } from '../world/growth.js';
import { toast } from '../ui/toast.js';

const STEADY = 50, LIFT = 30;           // what a musician adds
const SPEED = 0.12, GUNS = 0.25;        // the most that morale adds to, or takes from, speed and rate of fire
const DRIFT_T = 90;                     // seconds in which most of the way to the resting level is covered
const WASHED_ASHORE = 40;
export const MUSICIAN_COST = 120;
export const CHEER = { trader: 5, raider: 8, warden: 10, quest: 6 }; // a victory, by the ship sunk, or a quest finished
export const TOIL = { volley: 2.5, hit: 2 };
const WEARY_FROM = 25;                  // one short fight is no hardship
const REST_T = 240, SHORE_REST_T = 40;  // seconds in which most weariness passes, at sea and in port
export const WAGE = 2, PAY_T = 180;     // gold per sailor, and seconds at sea between pay days
export const FRESH_T = 150, ROTTEN_T = 360; // seconds at sea until food starts to go stale, and until it is foul
const SICKENING = 0.3, SICKEN_T = 30;   // how stale food must be to make sailors ill, and how soon foul food does
const HEAL_T = 45, SHORE_HEAL_T = 6;    // seconds for one sailor to recover
const RUM_CHEER = 12, RUM_SHARE = 0.25; // what rum aboard adds to morale, and how much of the drinking is rum while there is water
const FRESH_CREW = { cask: 0, weary: 0, sick: 0, sickT: 0, owed: 0, payT: 0, mutinyT: 0 };
/** What a save keeps about the crew, as it is at the start of a voyage. */
export const CREW_START = { morale: 60, musician: null, lastMusician: '', foodAge: 0, ration: true, ...FRESH_CREW };
const GRIEF = 4;                        // per sailor lost
const STAY_T = 600;                     // seconds before a tavern's musician moves on and another may turn up
const LOW = 38, RECOVERED = 46;

const PLAYS = [{ role: 'fiddler', instrument: 'fiddle' }, { role: 'piper', instrument: 'pipe' }, { role: 'drummer', instrument: 'drum' }];
const NAMES = ['Robin Hale', 'Wren Tully', 'Jory Pascoe', 'Sal Merrick', 'Kit Lowry', 'Perrin Voss', 'Nell Garrow', 'Ash Corbin', 'Davy Quill', 'Marlo Finch'];
const LEVELS = [[80, 'High'], [60, 'Good'], [40, 'Steady'], [20, 'Low'], [0, 'Wretched']];

export const moraleWord = () => LEVELS.find(([at]) => Math.round(state.morale) >= at)[1];
const mood = () => clamp((state.morale - STEADY) / STEADY, -1, 1);
/** What morale multiplies the speed and the rate of fire of ship `s` by. Only the player's crew has moods. */
export const speedFactor = s => s === player ? 1 + SPEED * mood() : 1;
export const gunFactor = s => s === player ? 1 + GUNS * mood() : 1;

/** How far the food in the barrels has gone off, 0 (fresh) to 1. */
export const staleness = () => state.food > 0 ? clamp((state.foodAge - FRESH_T) / (ROTTEN_T - FRESH_T), 0, 1) : 0;
/** Crew fit for work: the sick lie in their hammocks. */
export const fitHands = s => s === player ? s.crew - state.sick : s.crew;
export const wageBill = () => player.crew * WAGE;

const rumAboard = () => state.cask + player.cargo[RUM] * CASK;
/** All there is to drink. Thirsty sailors do not ask whether the rum was meant for sale. */
export const drink = () => state.water + rumAboard();
const merry = () => state.cask > 0 || state.ration && player.cargo[RUM] >= 1;
/** The crew drinks `n`: some of it rum, if they get a ration, and nothing but rum once the water is gone. */
export function quench(n) {
  const water = Math.min(state.water, merry() ? n * (1 - RUM_SHARE) : n);
  state.water -= water;
  let rum = Math.min(n - water, rumAboard());
  if (rum <= 0) return;
  while (rum > state.cask && player.cargo[RUM] >= 1) { player.cargo[RUM]--; state.cask += CASK; }
  state.cask = Math.max(0, state.cask - rum);
  if (rumAboard() < 1e-6) { state.cask = 0; toast('The last of the rum is gone.'); }
}

/** What is moving the crew's mood as things stand, as [reason, amount], beside the steady level they start from. */
export function influences() {
  const sea = state.docked < 0, list = [];
  const add = (why, n) => { n = Math.round(n); if (n) list.push([why, n]); };
  if (state.musician) add('music', LIFT);
  if (merry()) add('rum', RUM_CHEER);
  add('too much fighting', -Math.max(0, state.weary - WEARY_FROM) * 0.4);
  if (state.owed) add('unpaid wages', -Math.min(40, 15 * state.owed / wageBill()));
  add('sickness', -Math.min(30, 60 * state.sick / player.crew));
  add('stale food', -15 * staleness());
  if (sea && (state.food <= 0 || drink() <= 0)) add(state.food <= 0 ? 'hunger' : 'thirst', -45);
  else if (sea && (state.food < FOOD_CAP * 0.15 || drink() < WATER_CAP * 0.15)) add('short rations', -20);
  if (sea && state.playerStorm > 0.65) add('heavy storm', -15);
  return list;
}
/** Where morale is heading as things stand. */
export const restingMorale = () => clamp(influences().reduce((m, [, n]) => m + n, STEADY), 0, 100);

export function updateMorale(dt) {
  if (player.dead) return;
  const sea = state.docked < 0;
  state.weary *= Math.exp(-dt / (sea ? REST_T : SHORE_REST_T));
  if (sea) { state.foodAge += dt; payWages(dt); }
  spreadSickness(dt, sea);
  state.morale += (restingMorale() - state.morale) * (1 - Math.exp(-dt / DRIFT_T));
  if (state.morale > RECOVERED) state.moraleWarned = false;
  else if (state.morale < LOW && !state.moraleWarned) { state.moraleWarned = true; toast('Morale is low. The crew works the sails and guns more slowly.'); }
}
/** Pay day comes round while at sea. A captain who cannot pay owes the crew. */
function payWages(dt) {
  state.payT += dt;
  if (state.payT < PAY_T) return;
  state.payT -= PAY_T;
  const bill = wageBill();
  if (state.gold >= bill) { state.gold -= bill; toast(`Pay day: the crew's wages came to ${bill} gold.`); }
  else { state.owed += bill; toast(`Pay day, but you cannot pay. You owe the crew ${state.owed} gold.`); }
}
/** Settle what the crew is owed, as far as the gold goes. */
export function payOwed() {
  const paid = Math.min(state.owed, Math.floor(state.gold));
  state.gold -= paid; state.owed -= paid;
  return paid;
}
/** Bad food makes sailors ill, one after another. Fresh food cures them slowly, a stay in port quickly. */
function spreadSickness(dt, sea) {
  const bad = sea ? staleness() : 0;
  state.sick = Math.min(state.sick, player.crew - 1);
  if (bad > SICKENING) {
    state.sickT = Math.max(0, state.sickT) + bad * dt;
    if (state.sickT < SICKEN_T) return;
    state.sickT = 0;
    if (state.sick >= Math.floor(player.crew * 0.6)) return;
    state.sick++;
    toast(state.sick === 1 ? 'A sailor has fallen sick from the stale food. Buy fresh food in port.' : `${state.sick} sailors are sick from the stale food.`);
  } else if (state.sick) {
    state.sickT = Math.min(0, state.sickT) - dt;
    if (state.sickT > -(sea ? HEAL_T : SHORE_HEAL_T)) return;
    state.sickT = 0;
    if (--state.sick === 0) toast('Everyone in the crew is well again.');
  } else state.sickT = 0;
}
/** Every broadside fired and every hit taken wears the crew out. */
export function tire(n) { state.weary = Math.min(100, state.weary + n); }
/** Whoever comes aboard after a shipwreck starts with a clean slate. */
export function newCrew() { Object.assign(state, FRESH_CREW, { morale: WASHED_ASHORE, foodAge: 0 }); }
export function cheer(n) { state.morale = clamp(state.morale + n, 0, 100); }

/** Take `n` of the player's sailors away. Returns the musician if they were among them, otherwise null. */
export function loseSailors(n) {
  const among = state.musician && Math.random() < n / player.crew ? state.musician : null;
  player.crew -= n;
  state.sick = Math.min(state.sick, player.crew - 1);
  if (among) state.musician = null;
  cheer(-GRIEF * n);
  return among;
}

/** The musician looking for a ship in the tavern of port `pi`, or null. The same one stays for a while. */
export function musicianAt(pi) {
  const p = ports[pi], turn = Math.floor(state.time / STAY_T), id = `${pi}.${turn}`;
  const chance = hasWork(p, 'theatre') ? 1 : p.pirate ? 0.5 : [0, 0.45, 0.7, 0.9][p.size];
  if (id === state.lastMusician || h2(pi * 31 + 7, turn + 5003) >= chance) return null;
  const n = Math.floor(h2(pi * 17 + 3, turn + 7001) * NAMES.length * PLAYS.length);
  return { id, name: NAMES[n % NAMES.length], ...PLAYS[Math.floor(n / NAMES.length)] };
}
/** Sign on the musician at port `pi`. On a full ship they take the place of one of the sailors. */
export function hireMusician(pi) {
  const m = musicianAt(pi);
  if (!m || state.musician || state.gold < MUSICIAN_COST) return null;
  state.gold -= MUSICIAN_COST;
  state.musician = m; state.lastMusician = m.id;
  if (player.crew < player.maxCrew) player.crew++;
  return m;
}
const validMusician = m => m === null || [m.id, m.name].every(v => typeof v === 'string' && !/[<>&"]/.test(v)) && PLAYS.some(q => q.role === m.role && q.instrument === m.instrument);

export const validCrew = c => validMusician(c.musician ?? null) && Object.entries(CREW_START).every(([k, v]) => k === 'musician' || c[k] === undefined || (typeof v === 'number' ? Number.isFinite(c[k]) && c[k] >= 0 || k === 'sickT' && Number.isFinite(c[k]) : typeof c[k] === typeof v));

/** For music at sea: the instrument being played on deck ('fiddle', 'pipe' or 'drum'), or null when nobody plays. */
export const deckMusic = () => state.musician && !player.dead && state.docked < 0 && !state.paused ? state.musician.instrument : null;
