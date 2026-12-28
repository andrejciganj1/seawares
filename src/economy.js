import { GOODS, UPG_MAT, UPG, CONTRABAND } from './config.js';
import { fishSupply } from './world/growth.js';
import { clamp } from './util.js';
import { state, upg, player } from './state.js';

export const foodPrice = p => p.pirate ? 1 : Math.max(1, Math.round(2 * (1 - 0.3 * fishSupply(p.town)) * clamp(Math.pow(100 / ((p.stock[0] + p.stock[2]) * 0.5 + 12), 0.45), 0.55, 2.5)));
export const shotPrice = p => p.pirate ? 1 : Math.max(1, Math.round(2 * clamp(Math.pow(100 / (p.stock[4] + 10), 0.45), 0.55, 2.5)));
export const repairRate = p => p.pirate ? 1.25 : 1.5 * clamp(Math.pow(100 / (p.stock[1] + 12), 0.35), 0.65, 1.85);
export const upgCost = (p, k) => Math.round(UPG[k].cost * (upg[k] + 1) * (p.pirate ? 0.95 : clamp(Math.pow(100 / (p.stock[UPG_MAT[k]] + 15), 0.28), 0.8, 1.4)));
export const price = (p, g) => GOODS[g].base * clamp(Math.pow(100 / (p.stock[g] + 5), 0.6), 0.3, 3.2);
export const buyPrice = (p, g) => Math.max(1, Math.ceil(price(p, g) * 1.04));
export const sellPrice = (p, g) => p.pirate ? Math.max(1, Math.floor(GOODS[g].base * 0.78)) : Math.max(1, Math.floor(price(p, g) * 0.96));
export const ballCap = () => 40 + upg.cannons * 10;
export const smuggling = () => state.quests.some(q => q.kind === 'smuggle');
export const cargoUsed = () => player.cargo.reduce((a, b) => a + b, 0) + state.quests.filter(q => q.kind === 'smuggle').length * CONTRABAND;
/** Goods a port is waiting for, which its own market will therefore not sell to the player. */
export const promised = g => state.quests.some(q => q.kind === 'relief' && q.from === state.docked && q.good === g);
