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
  { n: 'Molasses', base: 16 }, { n: 'Rum', base: 42 }, { n: 'Tools', base: 85 },
];
export const G = GOODS.length;
export const FIRST_GOODS = 8; // the goods the world was first generated with; later ones are settled in world/industry.js
export const TIMBER = 1, IRON = 4, MOLASSES = 8, RUM = 9, TOOLS = 10;
// Goods made from others: what one unit takes. Rum is distilled from molasses, and wood heats the still and makes the barrels.
// Tools are forged from bars of iron, with charcoal for the fire and wood for the handles.
export const RECIPES = { [RUM]: { [MOLASSES]: 1, [TIMBER]: 0.15 }, [TOOLS]: { [IRON]: 1, [TIMBER]: 0.25 } };
export const MAKERS = { [RUM]: 'distillery', [TOOLS]: 'smithy' };
export const CASK = 10; // drinks in one unit of rum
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
export const NEEDS = [{ g: 0, stage: 0 }, { g: 2, stage: 0 }, { g: 1, stage: 0 }, { g: 3, stage: 1 }, { g: 9, stage: 1 }, { g: 10, stage: 1 }, { g: 4, stage: 2 },
  { g: 5, stage: 2 }, { g: 6, stage: 3 }, { g: 7, stage: 3 }];
export const LUXURIES = [3, 5, 6, 7]; // Cloth, Tea, Spice, Pearls

export const UPG_MAT = { hull: 1, cannons: 4, hold: 1, sails: 3 }; // Timber, Iron, Timber, Cloth

export const KIND = {
  player: { hp: 40, cannons: 0, speed: 48, len: 8, crew: 2, hull: '#7a4a26', sail: '#fff7e0' },
  trader: { hp: 60, cannons: 2, speed: 48, len: 13, crew: 10, hull: '#8a5a33', sail: '#e6c98f' },
  raider: { hp: 70, cannons: 4, speed: 66, len: 14, crew: 14, hull: '#2a2222', sail: '#b3261e' },
  warden: { hp: 140, cannons: 8, speed: 70, len: 17, crew: 24, hull: '#34455e', sail: '#5aa0e6' },
};
// Ships the player can own. Refits from the shipwright (UPG) come on top and move along to the next ship.
// `beam` widens the hull as seen from above, `masts` adds a third sail.
// `open` boats have no deck: no guns, no refits, and nothing worth a raider's trouble.
export const HULLS = {
  skiff: { label: 'Small boat', cost: 0, hp: 40, cannons: 0, hold: 8, crew: 2, speed: 48, len: 8, beam: 1.2, masts: 1, open: true, about: 'The boat you set out with.' },
  smack: { label: 'Fishing boat', cost: 300, hp: 65, cannons: 2, hold: 16, crew: 5, speed: 52, len: 11, beam: 1.15, masts: 1, about: 'It smells, but it has a deck, two small guns and twice the room.' },
  sloop: { label: 'Sloop', cost: 1000, hp: 100, cannons: 4, hold: 30, crew: 16, speed: 58, len: 14, beam: 1, masts: 2, about: 'A proper ship, quick and handy, with room for guns.' },
  brig: { label: 'Brig', cost: 2500, hp: 170, cannons: 6, hold: 60, crew: 22, speed: 63, len: 16.5, beam: 1, masts: 2, about: 'Faster, stronger and roomier all round.' },
  merchantman: { label: 'Merchantman', cost: 5500, hp: 210, cannons: 4, hold: 130, crew: 24, speed: 54, len: 18.5, beam: 1.18, masts: 3, about: 'A great belly for cargo, but slow and lightly armed.' },
  frigate: { label: 'Frigate', cost: 9000, hp: 280, cannons: 12, hold: 70, crew: 36, speed: 70, len: 20, beam: 0.94, masts: 3, about: 'Fast and heavily armed, a match for any warden.' },
};
export const TRADE_IN = 0.5; // share of its price a yard gives for the old ship

// Buildings the player can pay for in a lawful port. Each stands for good, whatever becomes of the port.
export const PATRON = {
  tradehouse: { label: 'Trading house', cost: 1200, about: 'Better prices for you here, and a share of the port\'s trade each time you call. The richer the port, the more it earns.' },
  drydock: { label: 'Dry dock', cost: 1500, about: 'Repairs at half price. Every refit and every kind of ship is for sale here.' },
  battery: { label: 'Harbour battery', cost: 2000, about: 'Its guns fire on raiders that come near, and raids on its merchants do half the harm.' },
  theatre: { label: 'Theatre', cost: 2800, about: 'Keeps the people content when luxuries run short, and draws twice as many sailors looking for work.' },
};
// What a governor can decide, see sim/governor.js. `rate` is gold a minute for each point of the port's prosperity,
// `pull` what the tax does to how large the port can grow.
export const TAXES = {
  low: { label: 'Low', rate: 0.8, pull: 1.06 },
  fair: { label: 'Fair', rate: 1.4, pull: 1 },
  high: { label: 'High', rate: 2.2, pull: 0.88 },
};
export const OFFICE_WORKS = 2;    // buildings the player must have paid for before a port offers them the post
export const SALARY = 0.15;       // share of the taxes that goes to the governor
export const PATROL_COST = 12;    // gold a minute for two wardens to keep to the port's waters
export const ORDER_FEE = 0.08;    // what the treasury adds for merchants who fill its order, as a share of the usual price
export const WORKSHOP_COST = 2000;
export const PURSE_CAP = 500; // most a trading house keeps aside for the player
export const CONTRABAND = 8; // hold space taken by one lot of smuggled goods
export const FOOD_CAP = 50, WATER_CAP = 50, FOOD_PRICE = 2, WATER_PRICE = 1, BALL_PRICE = 2;
export const UPG = {
  hull: { label: 'Reinforce hull (+40)', cost: 150, max: 2 },
  cannons: { label: 'Add cannons (+2)', cost: 200, max: 2 },
  hold: { label: 'Expand hold (+20)', cost: 120, max: 2 },
  sails: { label: 'Better sails (+8% speed)', cost: 180, max: 2 },
};
