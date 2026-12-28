export const WORLD = 19200;         // world size in px
export const RES = 8;               // terrain resolution (px per terrain texel)
export const TW = WORLD / RES;      // terrain texels per side (2400x2400 — same memory/CPU!)
export const NAV = 120;             // nav grid cell size
export const NW = WORLD / NAV;      // nav cells per side (160x160)
export const TAU = Math.PI * 2;
export const RELOAD = 2.6, BALL_V = 430, BALL_LIFE = 0.85, BALL_DMG = 7;
export const HARBOUR_R = 320;
export const ZOOM = 1.45;
export const FISHER_SPEED = 24;
export const N_TRADERS = 100, N_RAIDERS = 24, N_WARDENS = 12;

export const GOODS = [
  { n: 'Grain', base: 10 }, { n: 'Timber', base: 14 }, { n: 'Salt', base: 18 },
  { n: 'Cloth', base: 30 }, { n: 'Iron', base: 38 }, { n: 'Tea', base: 45 },
  { n: 'Spice', base: 60 }, { n: 'Pearls', base: 120 },
];
export const G = GOODS.length;
export const PORT_NAMES = ['Saltmere', 'Coral Hollow', "Gull's Rest", 'Brinewick', 'Port Amberly', 'Tidewatch',
  'Marrow Bay', 'Kelp Landing', 'Stormhaven', 'Windlass', 'Pelican Quay', 'Lanternreach',
  'Driftwood Cove', 'Farwater', 'Oystergate', 'Mistral Point', 'Sandspur', 'Hightide', 'Anchorfall', 'Reefside'];

// Stages of a port's growth. `at` is the prosperity (0-100) it needs; `size` (1-3) drives prices, crew and shipyard.
export const STAGES = [
  { n: 'Outpost', at: 0, size: 1 }, { n: 'Village', at: 18, size: 1 }, { n: 'Town', at: 36, size: 2 },
  { n: 'Major Port', at: 62, size: 3 }, { n: 'Grand Harbour', at: 84, size: 3 },
];

// What a port asks for as it develops: everyone needs food, towns need materials, rich ports want luxuries.
// `stage` is the first stage (see STAGES) that asks for the good.
export const NEEDS = [{ g: 0, stage: 0 }, { g: 2, stage: 0 }, { g: 1, stage: 0 }, { g: 3, stage: 1 }, { g: 4, stage: 2 },
  { g: 5, stage: 2 }, { g: 6, stage: 3 }, { g: 7, stage: 3 }];
export const LUXURIES = [3, 5, 6, 7]; // Cloth, Tea, Spice, Pearls

export const UPG_MAT = { hull: 1, cannons: 4, hold: 1, sails: 3 }; // Timber, Iron, Timber, Cloth

export const KIND = {
  player: { hp: 100, cannons: 4, speed: 58, len: 14, crew: 16, hull: '#7a4a26', sail: '#fff7e0' },
  trader: { hp: 60, cannons: 2, speed: 48, len: 13, crew: 10, hull: '#8a5a33', sail: '#e6c98f' },
  raider: { hp: 70, cannons: 4, speed: 66, len: 14, crew: 14, hull: '#2a2222', sail: '#b3261e' },
  warden: { hp: 140, cannons: 8, speed: 70, len: 17, crew: 24, hull: '#34455e', sail: '#5aa0e6' },
};
export const CONTRABAND = 8; // hold space taken by one lot of smuggled goods
export const FOOD_CAP = 50, WATER_CAP = 50, FOOD_PRICE = 2, WATER_PRICE = 1, BALL_PRICE = 2;
export const UPG = {
  hull: { label: 'Reinforce hull (+40)', cost: 150, max: 2 },
  cannons: { label: 'Add cannons (+2)', cost: 200, max: 2 },
  hold: { label: 'Expand hold (+20)', cost: 120, max: 2 },
  sails: { label: 'Better sails (+8% speed)', cost: 180, max: 2 },
};
