// How ports develop. Trade raises a port's prosperity, raids on its merchants lower it, and everything else
// (economy, buildings, roads, chart symbol) is derived from `town.dev`, so there is one number to reason about.
import { GOODS, STAGES } from '../config.js';
import { clamp } from '../util.js';

const TRADE_MEMORY = 300, RAID_MEMORY = 420; // seconds until activity is mostly forgotten
const TRADE_HALF = 11;       // recent cargoes at which an untroubled port settles halfway up the scale
const RAID_BITE = 0.16;      // how strongly each recent raid holds a port back
const GROW_TIME = 520;       // seconds to close most of the gap to where trade is taking the port
const RAID_SHOCK = 1.6;      // prosperity lost on the spot when a merchant is taken
const RUIN_TIME = 1.6 / 60;  // prosperity per second at which old ruins are cleared
const CARGO = 30;            // units in one full merchant hold
export const PLAYER_WEIGHT = 4; // the player is one ship among a hundred, so their dealings count for more

/** Starting state for a port: trade already matches its size, so nothing lurches when the voyage begins. */
export function foundTown(size, luck) {
  const dev = (size === 1 ? 10 : size === 2 ? 40 : 64) + luck * 13;
  return settleTrade({ dev, peak: dev, trade: 0, raid: 0, stage: stageFor(dev) });
}
/** Set trade to the level that would just keep the port at its present size. */
export function settleTrade(t) {
  t.trade = TRADE_HALF * t.dev / (100 - t.dev);
  return t;
}

export function stageFor(dev, current = -1) {
  let s = 0;
  while (s + 1 < STAGES.length && dev >= STAGES[s + 1].at) s++;
  // Needs to fall clearly below the line before a port is demoted, so it cannot flicker between two stages
  return s === current - 1 && dev > STAGES[current].at - 3 ? current : s;
}

/** Where the port is heading if trade and raiding stay as they are. */
export const outlook = t => 100 * t.trade / (t.trade + TRADE_HALF) / (1 + t.raid * RAID_BITE);
export function trend(t) {
  const gap = outlook(t) - t.dev;
  return gap > 4 ? 1 : gap < -4 ? -1 : 0;
}

export function recordTrade(p, units, weight = 1) {
  if (!p.pirate) p.town.trade += (units / CARGO) * weight;
}
export function recordRaid(p, weight = 1) {
  if (p.pirate) return;
  p.town.raid += weight;
  p.town.dev = Math.max(0, p.town.dev - RAID_SHOCK * weight);
}
/** Driving raiders off calms the waters around a port. */
export function recordRaiderSunk(p) {
  if (!p.pirate) p.town.raid *= 0.6;
}

/** Advance one port. Returns 1 or -1 when it moves up or down a stage, otherwise 0. */
export function growTown(p, dt) {
  if (p.pirate) return 0;
  const t = p.town;
  t.trade *= Math.exp(-dt / TRADE_MEMORY);
  t.raid *= Math.exp(-dt / RAID_MEMORY);
  t.dev = clamp(t.dev + (outlook(t) - t.dev) * dt / GROW_TIME, 0, 100);
  t.peak = Math.max(t.dev, t.peak - RUIN_TIME * dt);
  const was = t.stage;
  t.stage = stageFor(t.dev, was);
  applyTown(p);
  return Math.sign(t.stage - was);
}

const MULT = [[0, 0.5], [17, 0.65], [46, 1], [70, 1.7], [100, 2.4]];
function economyScale(dev) {
  let i = 1;
  while (i < MULT.length - 1 && dev > MULT[i][0]) i++;
  const [x0, y0] = MULT[i - 1], [x1, y1] = MULT[i];
  return y0 + (y1 - y0) * (dev - x0) / (x1 - x0);
}
/** Derive what the port makes, needs and offers from its prosperity. */
export function applyTown(p) {
  const mult = economyScale(p.town.dev), size = p.size = STAGES[p.town.stage].size;
  p.maxStock = Math.round(380 * mult);
  GOODS.forEach((_, g) => {
    const made = p.produces.includes(g);
    p.natural[g] = (made ? 230 : p.wants.includes(g) ? 35 : 95) * mult;
    p.prodRate[g] = made ? 0.48 * mult : 0;
    p.consRate[g] = mult * (made ? 0.06
      : g === 0 || g === 2 ? 0.22                          // Grain & Salt feed the port
      : g === 1 || g === 4 || g === 3 ? (size >= 2 ? 0.20 : 0.08) // Shipyard materials
      : size === 3 ? 0.22 : size === 2 ? 0.12 : 0.03);     // Tea, Spice, Pearls
  });
  p.maxCrewPool = size === 1 ? 4 : size === 2 ? 10 : 18;
  p.crewCost = size === 1 ? 22 : size === 2 ? 18 : 15;
  const offers = clamp(p.founded.upgrades + size - p.founded.size, 0, p.upgradeOrder.length);
  if (p.upgrades?.length !== offers) p.upgrades = p.upgradeOrder.slice(0, offers);
}
