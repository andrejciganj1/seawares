// How the crew feels (0-100), and the musician who lifts their spirits. At STEADY the ship handles as built; happier crews
// trim the sails and work the guns faster, unhappy ones slower. Between events, morale drifts to where `restingMorale` puts it.
import { FOOD_CAP, WATER_CAP } from '../config.js';
import { clamp } from '../util.js';
import { h2 } from '../random.js';
import { state, player } from '../state.js';
import { ports } from '../world/ports.js';
import { hasWork } from '../world/growth.js';
import { toast } from '../ui/toast.js';

const STEADY = 50, LIFT = 30;           // what a musician adds
const SPEED = 0.12, GUNS = 0.25;        // the most that morale adds to, or takes from, speed and rate of fire
const DRIFT_T = 90;                     // seconds in which most of the way to the resting level is covered
export const START_MORALE = 60, WASHED_ASHORE = 40, MUSICIAN_COST = 120;
export const CHEER = { raider: 8, quest: 6 };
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

/** Where morale is heading as things stand. */
export function restingMorale() {
  let m = STEADY + (state.musician ? LIFT : 0);
  if (state.docked >= 0) return m;
  if (state.food <= 0 || state.water <= 0) m -= 45;
  else if (state.food < FOOD_CAP * 0.15 || state.water < WATER_CAP * 0.15) m -= 20;
  if (state.playerStorm > 0.65) m -= 15;
  return m;
}
export function updateMorale(dt) {
  if (player.dead) return;
  state.morale += (restingMorale() - state.morale) * (1 - Math.exp(-dt / DRIFT_T));
  if (state.morale > RECOVERED) state.moraleWarned = false;
  else if (state.morale < LOW && !state.moraleWarned) { state.moraleWarned = true; toast('Morale is low. The crew works the sails and guns more slowly.'); }
}
export function cheer(n) { state.morale = clamp(state.morale + n, 0, 100); }

/** Take `n` of the player's sailors away. Returns the musician if they were among them, otherwise null. */
export function loseSailors(n) {
  const among = state.musician && Math.random() < n / player.crew ? state.musician : null;
  player.crew -= n;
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
export const validMusician = m => m === null || [m.id, m.name].every(v => typeof v === 'string' && !/[<>&"]/.test(v)) && PLAYS.some(q => q.role === m.role && q.instrument === m.instrument);

/** For music at sea: the instrument being played on deck ('fiddle', 'pipe' or 'drum'), or null when nobody plays. */
export const deckMusic = () => state.musician && !player.dead && state.docked < 0 && !state.paused ? state.musician.instrument : null;
