import { FOOD_CAP, WATER_CAP, HULLS, KIND } from './config.js';

export const state = {
  chartDirty: true,
  lastRevealX: -1e9,
  lastRevealY: -1e9,
  paused: false,
  windA: 0,
  time: 0,
  gold: 100,
  hold: 8,
  ship: 'skiff', // which of HULLS the player sails
  notoriety: 0,
  docked: -1,
  lastPort: 0,
  deathT: 0,
  sailLevel: 0,
  showMap: false,
  spyglass: false,
  spyAngle: 0,
  anchored: false,
  anchorT: 0,
  anchorTarget: false,
  food: FOOD_CAP,
  water: WATER_CAP,
  cask: 0, // drinks left in the open cask of rum; full ones are in the hold
  ration: true, // may the crew drink the rum in the hold?
  ammo: 20,
  starveT: 0,
  lowProvWarnT: 0,
  ammoWarnT: 0,
  playerStorm: 0,
  stormDark: 0,
  lightningA: 0,
  squallT: 0,
  squallWarnT: 0,
  harbourWarnT: 0,
  toastT: 0,
  nearPort: -1,
  portTab: 'overview',
  marketSel: 0,
  tavSel: 'quests',
  yardSel: 'repair',
  morale: 60, // how the crew feels, 0-100, see sim/morale.js
  moraleWarned: false,
  weary: 0, // from fighting, 0-100
  sick: 0, // sailors too ill to work
  sickT: 0, // towards the next one falling ill (above 0) or recovering (below)
  owed: 0, // wages the crew has not been paid
  mutinyT: 0, // seconds a mutiny has been brewing
  payT: 0, // seconds at sea since the last pay day
  foodAge: 0, // seconds at sea, on average, of the food in the barrels
  musician: null, // the member of the crew who plays, if any
  lastMusician: '', // the last one hired, who is no longer in the tavern
  quests: [], // taken on and not yet finished, see sim/quests.js
};
export const ships = [], balls = [], parts = [], crates = [];
export const boats = []; // fishing boats: not saved, they simply put out again
export const upg = { hull: 0, cannons: 0, hold: 0, sails: 0 };

export let player = null;
export function setPlayer(s) { player = s; }

/** Length of a ship in world px. */
export const shipLen = s => s === player ? HULLS[state.ship].len : KIND[s.kind].len;

export const storms = [];

export const keys = {};
