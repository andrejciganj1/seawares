// How ports develop. Trade raises a port's prosperity, raids on its merchants lower it, and everything else
// (economy, buildings, roads, chart symbol) is derived from `town.dev`, so there is one number to reason about.
import { GOODS, STAGES, NEEDS, LUXURIES, PURSE_CAP, RECIPES, RUM, TOOLS, TAXES } from '../config.js';
import { clamp } from '../util.js';

const TRADE_MEMORY = 300, RAID_MEMORY = 420; // seconds until activity is mostly forgotten
const TRADE_HALF = 11;       // recent cargoes at which an untroubled port settles halfway up the scale
const TRADE_CURVE = 1.6;     // above 1, busy ports pull ahead and quiet ones fall behind instead of all settling in the middle
const RAID_BITE = 0.16;      // how strongly each recent raid holds a port back
const GROW_TIME = 520;       // seconds to close most of the gap to where trade is taking the port
const RAID_SHOCK = 1.6;      // prosperity lost on the spot when a merchant is taken
const RUIN_TIME = 1.6 / 60;  // prosperity per second at which old ruins are cleared
const CARGO = 30;            // units in one full merchant hold
const FISH_MEMORY = 240;     // seconds until a landed catch is eaten
const CATCH = 0.06;          // trade brought by one landed catch
const LUXURY_BONUS = 2.2;    // a luxury the port is asking for does more for it than another load of grain
const TOOL_BONUS = 1.6;      // so do tools, which are put to work the same day
const PLENTY = 20;           // stock of a luxury at which nobody in the port goes without
const UNREST = 0.3;          // share of its potential a rich port loses when it has no luxuries at all
const BURNING = 0.4;         // recent raids above which a port that shrinks does so by fire
const MAX_WANTS = 4;
const WORK_PULL = 1.6;       // steady trade drawn in by each building the player has paid for
const PURSE_RATE = 0.35 / 60; // gold a trading house earns per second for each point of prosperity
const WELL_TOOLED = 40;      // stock of tools at which every builder has what they need
const BARE_HANDS = 0.55, FULL_KIT = 1.3; // how fast a port grows with no tools and with plenty, against the usual pace
const THEATRE_CHEER = 0.6;   // comfort a theatre provides when there are no luxuries to be had
/** Has the player paid for this building (see PATRON) here? */
export const hasWork = (p, k) => !!p.town.works?.includes(k);
const drawn = t => t.trade + (t.works?.length ?? 0) * WORK_PULL;
export const PLAYER_WEIGHT = 4; // the player is one ship among a hundred, so their dealings count for more

/** Starting state for a port: trade already matches its size, so nothing lurches when the voyage begins. */
export function foundTown(size, luck) {
  const dev = (size === 1 ? 10 : size === 2 ? 40 : 64) + luck * 13;
  return settleTrade({ dev, peak: dev, trade: 0, raid: 0, stage: stageFor(dev), comfort: 1, fish: boatsFor(dev) * 2.4, works: [], purse: 0, burnt: [], noted: dev, rule: null, seat: false, workshop: null });
}
/** Set trade to the level that would just keep the port at its present size. */
export function settleTrade(t) {
  t.trade = TRADE_HALF * (t.dev / (100 - t.dev)) ** (1 / TRADE_CURVE);
  return t;
}

export function stageFor(dev, current = -1) {
  let s = 0;
  while (s + 1 < STAGES.length && dev >= STAGES[s + 1].at) s++;
  // Needs to fall clearly below the line before a port is demoted, so it cannot flicker between two stages
  return s === current - 1 && dev > STAGES[current].at - 3 ? current : s;
}

/** How attractive a port is to merchants: prosperous ports draw them in, and word of raiding keeps them away. */
export const appeal = t => (0.2 + t.dev / 45) / (1 + t.raid * 0.2);
const busy = trade => trade ** TRADE_CURVE / (trade ** TRADE_CURVE + TRADE_HALF ** TRADE_CURVE);
/** Where the port is heading if trade and raiding stay as they are. */
export const outlook = t => 100 * busy(drawn(t)) / (1 + t.raid * RAID_BITE) * (1 - UNREST * refinement(t) * (1 - t.comfort)) * (t.rule ? TAXES[t.rule.tax].pull : 1);
/** How much the townspeople have come to expect luxuries, 0 to 1. */
const refinement = t => clamp((t.dev - 30) / 45, 0, 1);
/** Fishing boats a port can support. */
export const boatsFor = dev => 1 + Math.floor(dev / 17);
/** How well the boats are feeding the port, 0 to 1. Fish spares the grain stores and makes provisions cheaper. */
export const fishSupply = t => clamp(t.fish / 12, 0, 1);
/** Luxuries the port is asking for and running short of. */
export const missingLuxuries = p => p.wants.filter(g => LUXURIES.includes(g) && p.stock[g] < PLENTY * 0.5);
/** How well a port's builders are equipped, 0 to 1. A hamlet gets by without. */
export const tooling = p => p.produces.includes(TOOLS) || p.wants.includes(TOOLS) ? Math.min(1, p.stock[TOOLS] / WELL_TOOLED) : 0.6;
export function trend(t) {
  const gap = outlook(t) - t.dev;
  return gap > 4 ? 1 : gap < -4 ? -1 : 0;
}

export function recordTrade(p, units, weight = 1) {
  if (!p.pirate) p.town.trade += (units / CARGO) * weight;
}
/** Cargo brought in, which counts for more when it is a luxury the port is asking for, or tools for its builders. */
export function recordDelivery(p, g, units, weight = 1) {
  recordTrade(p, units, weight * (!p.wants.includes(g) ? 1 : g === TOOLS ? TOOL_BONUS : LUXURIES.includes(g) ? LUXURY_BONUS : 1));
}
export function recordCatch(p) {
  p.town.fish += 1;
  p.town.trade += CATCH;
}
/** Note which buildings a shrinking port loses to raiders; the rest are simply left empty. Rebuilt or cleared plots are forgotten. */
function noteLosses(p) {
  const t = p.town, was = t.noted;
  if (Math.abs(was - t.dev) < 0.2 || !p.plan) return;
  t.noted = t.dev;
  t.burnt = t.burnt.filter(i => p.plan.lots[i]?.at > t.dev && p.plan.lots[i].at < t.peak);
  if (t.raid > BURNING) p.plan.lots.forEach((l, i) => { if (!l.fund && l.at > t.dev && l.at <= was && !t.burnt.includes(i)) t.burnt.push(i); });
}
export function recordRaid(p, weight = 1) {
  if (p.pirate) return;
  if (hasWork(p, 'battery')) weight /= 2;
  p.town.raid += weight;
  p.town.dev = Math.max(0, p.town.dev - RAID_SHOCK * weight);
  noteLosses(p);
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
  t.fish *= Math.exp(-dt / FISH_MEMORY);
  const lux = p.wants.filter(g => LUXURIES.includes(g));
  t.comfort = lux.length ? lux.reduce((sum, g) => sum + Math.min(1, p.stock[g] / PLENTY), 0) / lux.length : 1;
  if (hasWork(p, 'theatre')) t.comfort = Math.max(t.comfort, THEATRE_CHEER);
  if (hasWork(p, 'tradehouse')) t.purse = Math.min(PURSE_CAP, t.purse + t.dev * PURSE_RATE * dt);
  const gap = outlook(t) - t.dev, pace = gap > 0 ? BARE_HANDS + (FULL_KIT - BARE_HANDS) * tooling(p) : 1; // tools speed building up, and do nothing for decline
  t.dev = clamp(t.dev + gap * pace * dt / GROW_TIME, 0, 100);
  t.peak = Math.max(t.dev, t.peak - RUIN_TIME * dt);
  noteLosses(p);
  const was = t.stage;
  t.stage = stageFor(t.dev, was);
  applyTown(p);
  return Math.sign(t.stage - was);
}

const AMPLE = 30; // a workshop never has to wait with the ingredients for this many units at hand
/** How well a port is supplied with what it takes to make `g`, 0 to 1. */
export function supply(p, g) { let k = 1; const needs = RECIPES[g]; if (needs) for (const i in needs) k = Math.min(k, p.stock[i] / (AMPLE * needs[i])); return k; }
/** The ingredient a port's workshop is waiting for most, or null while it has enough to work well. */
export const lacking = (p, g) => supply(p, g) > 0.6 ? null : +Object.keys(RECIPES[g]).sort((a, b) => p.stock[a] / RECIPES[g][a] - p.stock[b] / RECIPES[g][b])[0];
/** What the port makes and uses in `dt` seconds. */
export function runMarket(p, dt) {
  const change = p.prodRate.map((made, g) => made * supply(p, g) - p.consRate[g] + (p.natural[g] - p.stock[g]) * 0.0012);
  for (const g in RECIPES) for (const i in RECIPES[g]) change[i] -= p.prodRate[g] * supply(p, g) * RECIPES[g][i];
  change.forEach((c, g) => { p.stock[g] = clamp(p.stock[g] + c * dt, 0, p.maxStock); });
}

const MADE = { [RUM]: 0.32, [TOOLS]: 0.2 }; // what a workshop turns out; other goods come at 0.48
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
  // The newest and finest wishes come first
  const asked = NEEDS.filter(n => n.stage <= p.town.stage && !p.produces.includes(n.g)).map(n => n.g).reverse();
  p.wants = asked.filter(g => g !== TOOLS).slice(0, MAX_WANTS);
  if (asked.includes(TOOLS)) p.wants.push(TOOLS); // builders ask for tools whatever else is in fashion
  // Workshops cannot do without their ingredients
  for (const g of p.produces) for (const i in RECIPES[g]) if (!p.produces.includes(+i) && !p.wants.includes(+i)) p.wants.push(+i);
  const building = clamp((outlook(p.town) - p.town.dev) / 20, 0, 1), taste = refinement(p.town), fed = fishSupply(p.town);
  p.maxStock = Math.round(380 * mult);
  GOODS.forEach((_, g) => {
    const made = p.produces.includes(g);
    p.natural[g] = (made ? (RECIPES[g] ? 40 + 190 * supply(p, g) : 230) : p.wants.includes(g) ? 35 : 95) * mult;
    p.prodRate[g] = made ? (MADE[g] ?? 0.48) * mult : 0;
    p.consRate[g] = mult * (made ? 0.06
      : g === 0 ? 0.22 * (1 - 0.35 * fed)                  // Grain feeds the port, less so when the fishing is good
      : g === 2 ? 0.22                                     // Salt keeps its food
      : g === 1 || g === 4 ? (size >= 2 ? 0.20 : 0.08)     // Shipyard materials
      : g === 9 ? (p.wants.includes(g) ? 0.12 : 0.05)          // Rum for the taverns
      : g === TOOLS ? (p.wants.includes(g) ? 0.04 + 0.1 * building : 0.02) // Tools wear out fastest where there is building to do
      : 0.03 + (p.wants.includes(g) ? 0.03 + 0.07 * taste : 0)); // Luxuries: the richer the port, the more it uses
  });
  p.maxCrewPool = (size === 1 ? 4 : size === 2 ? 10 : 18) * (hasWork(p, 'theatre') ? 2 : 1);
  p.crewCost = size === 1 ? 22 : size === 2 ? 18 : 15;
  const offers = hasWork(p, 'drydock') ? p.upgradeOrder.length : clamp(p.founded.upgrades + size - p.founded.size, 0, p.upgradeOrder.length);
  if (p.upgrades?.length !== offers) p.upgrades = p.upgradeOrder.slice(0, offers);
}
