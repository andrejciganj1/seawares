import { state, ships, storms, crates, balls, parts, upg, player } from './state.js';
import { STAGES, HULLS, PATRON, FIRST_GOODS, G } from './config.js';
import { ports } from './world/ports.js';
import { settleOffice } from './world/industry.js';
import { SEED, SAVE_VERSION, MANUAL_KEY, LAST_KEY, BOOT_KEY, autoKey, readSave } from './session.js';
import { reveals, restoreReveals } from './render/chart.js';
import { validQuest } from './sim/quests.js';
import { validOffice } from './sim/governor.js';
import { validCrew, CREW_START } from './sim/morale.js';
import { toast } from './ui/toast.js';
import { $ } from './util.js';

// Everything else in `state` is UI or per-frame data that rebuilds itself.
const STATE_KEYS = ['windA', 'time', 'gold', 'hold', 'notoriety', 'docked', 'lastPort', 'deathT', 'sailLevel',
  'anchored', 'anchorT', 'anchorTarget', 'food', 'water', 'ammo', 'starveT', 'squallT'];
// The rest of each port is regenerated from the seed.
const PORT_KEYS = ['town', 'stock', 'crewAvail', 'charted', 'visited', 'chartBought', 'offers', 'offersAt'];
const TOWN_KEYS = ['dev', 'peak', 'trade', 'raid', 'stage'];
const AUTOSAVE_MS = 30000;

const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
const round = (_, v) => typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v;

/** Snapshot the voyage as plain JSON-safe data. Cannonballs and particles in flight are dropped. */
export function serialize() {
  const idx = new Map(ships.map((s, i) => [s, i]));
  const ref = s => idx.get(s) ?? -1; // ships point at each other, so store indices
  return JSON.parse(JSON.stringify({
    v: SAVE_VERSION, seed: SEED,
    state: pick(state, STATE_KEYS), upg,
    ports: ports.map(p => pick(p, PORT_KEYS)),
    ships: ships.map(s => ({ ...s, no: undefined, wake: undefined, target: ref(s.target), enemy: ref(s.enemy) })),
    storms, crates, reveals, quests: state.quests, ship: state.ship,
    crew: pick(state, Object.keys(CREW_START)),
  }, round));
}

function isValid(d) {
  try {
    return d.v === SAVE_VERSION && d.seed === SEED
      && STATE_KEYS.every(k => typeof d.state[k] === typeof state[k])
      && d.ports.length === ports.length && d.state.docked < ports.length
      && d.ports.every(p => !p.town || TOWN_KEYS.every(k => Number.isFinite(p.town[k])) && !!STAGES[p.town.stage])
      && d.ports.every(p => p.stock.length >= FIRST_GOODS && p.stock.length <= G && p.stock.every(Number.isFinite))
      && d.ships.length === ships.length
      && d.ships.every((s, i) => s.kind === ships[i].kind && [s.x, s.y, s.a, s.v, s.hp].every(Number.isFinite))
      && (d.ship === undefined || Object.hasOwn(HULLS, d.ship))
      && d.ports.every(p => !p.town?.burnt || Array.isArray(p.town.burnt) && p.town.burnt.every(Number.isInteger) && Number.isFinite(p.town.noted))
      && d.ports.every(p => !p.town?.works || p.town.works.every(k => Object.hasOwn(PATRON, k)) && Number.isFinite(p.town.purse)) // nor did older towns have these
      && validOffice(d.ports)
      && (!d.crew || validCrew(d.crew))
      && d.storms.length === storms.length && Array.isArray(d.crates) && Array.isArray(d.reveals)
      && [d.quests, ...d.ports.map(p => p.offers)].every(list => !list || list.every(validQuest)) // older saves have none
      && Object.keys(upg).every(k => Number.isFinite(d.upg[k]));
  } catch { return false; }
}

/** Apply a snapshot over a freshly generated world. Returns false, changing nothing, if it does not fit. */
export function restore(d) {
  if (!isValid(d)) return false;
  d = structuredClone(d);
  Object.assign(state, pick(d.state, STATE_KEYS));
  state.quests = d.quests ?? [];
  state.ship = d.ship ?? 'sloop';
  Object.assign(state, CREW_START, d.crew && pick({ ...CREW_START, ...d.crew }, Object.keys(CREW_START)), { moraleWarned: false }); // older saves lack some or all of it
  for (const k in upg) upg[k] = d.upg[k];
  // Older saves lack the goods added since
  d.ports.forEach((p, i) => { p.stock = ports[i].natural.map((n, g) => p.stock[g] ?? n); });
  d.ships.forEach(s => { s.cargo = Array.from({ length: G }, (_, g) => s.cargo?.[g] ?? 0); });
  d.ports.forEach((p, i) => {
    p.town = { ...ports[i].town, burnt: [], rule: null, seat: false, workshop: null, noted: p.town?.dev ?? ports[i].town.dev, ...p.town }; // older saves lack some or all of it
    Object.assign(ports[i], pick({ offers: null, offersAt: 0, ...p }, PORT_KEYS));
    if (!ports[i].pirate) settleOffice(ports[i]);
  });
  d.ships.forEach((s, i) => Object.assign(ships[i], { captain: null, lair: null, ordered: false }, s, { wake: [], target: ships[s.target] ?? null, enemy: ships[s.enemy] ?? null }));
  d.storms.forEach((s, i) => Object.assign(storms[i], s));
  crates.splice(0, crates.length, ...d.crates);
  balls.length = parts.length = 0;
  restoreReveals(d.reveals);
  return true;
}

let leaving = false; // set once we navigate away on purpose, so the exit autosave cannot undo it

function write(key) {
  try {
    localStorage.setItem(key, JSON.stringify(serialize()));
    return true;
  } catch { return false; } // storage full or blocked
}
export function autosave() {
  if (leaving) return;
  if (write(autoKey(SEED))) try { localStorage.setItem(LAST_KEY, SEED); } catch {}
}
export function saveGame() {
  if (player.dead) return toast('Too late to save: your ship is lost.');
  toast(write(MANUAL_KEY) ? 'Voyage saved.' : 'Could not save: browser storage is full or blocked.');
}
function loadGame() {
  const d = readSave(MANUAL_KEY);
  if (!d) return toast('No saved voyage to load.');
  try { sessionStorage.setItem(BOOT_KEY, 'manual'); } catch { return toast('Could not load: browser storage is blocked.'); }
  leaving = true;
  location.assign(`?seed=${d.seed}`);
}
function newVoyage() {
  leaving = true;
  try { localStorage.removeItem(autoKey(SEED)); } catch {}
  location.assign(`?seed=${1 + Math.floor(Math.random() * 1e9)}`);
}

// Actions that discard progress need a second click within three seconds
function confirmClick(btn, question, action) {
  const label = btn.textContent;
  let timer = 0;
  btn.addEventListener('click', () => {
    btn.blur(); // keep Space for the cannons
    if (timer) { clearTimeout(timer); timer = 0; btn.textContent = label; action(); return; }
    btn.textContent = question;
    timer = setTimeout(() => { timer = 0; btn.textContent = label; }, 3000);
  });
}

export function initSaves() {
  $('save').addEventListener('click', () => { $('save').blur(); saveGame(); });
  confirmClick($('load'), 'Load last save?', loadGame);
  confirmClick($('new'), 'Abandon voyage?', newVoyage);
  setInterval(() => { if (document.visibilityState === 'visible') autosave(); }, AUTOSAVE_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') autosave(); });
  addEventListener('pagehide', autosave);
}
