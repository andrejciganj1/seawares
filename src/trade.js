// The rules of dealing with a port. No DOM or sound here: each function changes the game state
// and returns how much was actually traded (0 or false when nothing happened).
import { FOOD_CAP, WATER_CAP, WATER_PRICE, UPG, UPG_MAT, KIND } from './config.js';
import { state, upg, player } from './state.js';
import { recordTrade, recordDelivery, PLAYER_WEIGHT } from './world/growth.js';
import { promised, buyPrice, sellPrice, foodPrice, shotPrice, repairRate, upgCost, ballCap, cargoUsed } from './economy.js';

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
  state.gold -= can * fp; state.food = Math.min(FOOD_CAP, state.food + can);
  useStock(p, 0, can * 0.15);
  useStock(p, 2, can * 0.08);
  return can;
}
export function buyWater(n) {
  const can = Math.min(n, Math.ceil(WATER_CAP - state.water), Math.floor(state.gold / WATER_PRICE));
  if (can <= 0) return 0;
  state.gold -= can * WATER_PRICE; state.water = Math.min(WATER_CAP, state.water + can);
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
  if (k === 'hull') { player.maxHp += 40; player.hp += 40; }
  if (k === 'cannons') player.cannons += 2;
  if (k === 'hold') state.hold += 20;
  if (k === 'sails') player.speed = KIND.player.speed * (1 + upg.sails * 0.08);
  return true;
}
