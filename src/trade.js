// The rules of dealing with a port. No DOM or sound here: each function changes the game state
// and returns how much was actually traded (0 or false when nothing happened).
import { FOOD_CAP, WATER_CAP, WATER_PRICE, RUM_CAP, RUM_PRICE, UPG, UPG_MAT, HULLS, PATRON } from './config.js';
import { state, upg, player } from './state.js';
import { recordTrade, recordDelivery, PLAYER_WEIGHT, hasWork, applyTown } from './world/growth.js';
import { promised, buyPrice, sellPrice, foodPrice, shotPrice, repairRate, upgCost, ballCap, cargoUsed, shipCost, sellsShips } from './economy.js';

const useStock = (p, g, amount) => { p.stock[g] = Math.max(0, p.stock[g] - amount); };

export function buyGoods(p, g, n) {
  let moved = 0;
  if (promised(g)) return 0; // relief has to come from somewhere else
  while (n-- > 0) {
    const c = buyPrice(p, g); // rises as the port sells out
    if (state.gold < c || p.stock[g] < 1 || cargoUsed() >= state.hold) break;
    state.gold -= c; p.stock[g] -= 1; player.cargo[g]++; moved++;
  }
  recordTrade(p, moved, PLAYER_WEIGHT);
  return moved;
}
export function sellGoods(p, g, n) {
  let moved = 0;
  while (n-- > 0 && player.cargo[g] >= 1) {
    state.gold += sellPrice(p, g); p.stock[g] += 1; player.cargo[g]--; moved++;
  }
  recordDelivery(p, g, moved, PLAYER_WEIGHT);
  return moved;
}
export function hireCrew(p, n) {
  let hired = 0;
  while (n-- > 0 && player.crew < player.maxCrew && p.crewAvail >= 1 && state.gold >= p.crewCost) {
    state.gold -= p.crewCost; p.crewAvail -= 1; player.crew++; hired++;
  }
  return hired;
}
export function buyFood(p, n) {
  const fp = foodPrice(p), can = Math.min(n, Math.ceil(FOOD_CAP - state.food), Math.floor(state.gold / fp));
  if (can <= 0) return 0;
  state.gold -= can * fp;
  state.foodAge *= state.food / (state.food + can); // fresh food mixes with what is left of the old
  state.food = Math.min(FOOD_CAP, state.food + can);
  useStock(p, 0, can * 0.15);
  useStock(p, 2, can * 0.08);
  return can;
}
/** Throw out food that has gone off and fill the barrels afresh. */
export function replaceFood(p) {
  if (state.gold < FOOD_CAP * foodPrice(p)) return 0;
  state.food = 0;
  return buyFood(p, FOOD_CAP);
}
export function buyWater(n) {
  const can = Math.min(n, Math.ceil(WATER_CAP - state.water), Math.floor(state.gold / WATER_PRICE));
  if (can <= 0) return 0;
  state.gold -= can * WATER_PRICE; state.water = Math.min(WATER_CAP, state.water + can);
  return can;
}
export function buyRum(n) {
  const can = Math.min(n, Math.ceil(RUM_CAP - state.rum), Math.floor(state.gold / RUM_PRICE));
  if (can <= 0) return 0;
  state.gold -= can * RUM_PRICE; state.rum = Math.min(RUM_CAP, state.rum + can);
  return can;
}
export function buyShot(p, n) {
  const sp = shotPrice(p), can = Math.min(n, ballCap() - state.ammo, Math.floor(state.gold / sp));
  if (can <= 0) return 0;
  state.gold -= can * sp; state.ammo += can;
  useStock(p, 4, can * 0.25);
  return can;
}
export function repairHull(p) {
  const rate = repairRate(p), pts = Math.min(player.maxHp - player.hp, state.gold / rate);
  if (pts <= 0) return 0;
  state.gold = Math.max(0, state.gold - Math.ceil(pts * rate));
  player.hp += pts;
  useStock(p, 1, pts * 0.15);
  return pts;
}
export function payBribe() {
  const cost = Math.ceil(state.notoriety * 3);
  if (state.notoriety <= 0 || state.gold < cost) return false;
  state.gold -= cost;
  state.notoriety = 0;
  return true;
}
export function buyUpgrade(p, k) {
  const cost = upgCost(p, k);
  if (!p.upgrades.includes(k) || upg[k] >= UPG[k].max || state.gold < cost) return false;
  state.gold -= cost; upg[k]++;
  useStock(p, UPG_MAT[k], 12);
  if (k === 'hull') player.hp += 40;
  fitOut();
  return true;
}
/** Work out what the player's ship can do from its hull and refits. */
export function fitOut() {
  const h = HULLS[state.ship];
  state.hold = h.hold + upg.hold * 20;
  Object.assign(player, { maxHp: h.hp + upg.hull * 40, cannons: h.cannons + upg.cannons * 2, speed: h.speed * (1 + upg.sails * 0.08), maxCrew: h.crew });
}
/** Swap ships at a yard, taking crew, cargo and refits along. */
export function buyShip(p, k) {
  const cost = shipCost(k);
  if (!sellsShips(p) || k === state.ship || state.gold < cost || cargoUsed() > HULLS[k].hold + upg.hold * 20) return false;
  state.gold -= cost; state.ship = k;
  fitOut();
  player.hp = player.maxHp;
  player.crew = Math.min(player.crew, player.maxCrew);
  state.ammo = Math.min(state.ammo, ballCap());
  return true;
}
/** Pay for a building in a port. */
export function fundWork(p, k) {
  if (p.pirate || hasWork(p, k) || state.gold < PATRON[k].cost || !p.plan.lots.some(l => l.fund === k)) return false;
  state.gold -= PATRON[k].cost;
  p.town.works.push(k);
  applyTown(p);
  return true;
}
/** Take what the player's trading house has earned since the last visit. */
export function collectPurse(p) {
  const got = Math.floor(p.town.purse);
  if (got <= 0) return 0;
  p.town.purse -= got; state.gold += got;
  return got;
}
