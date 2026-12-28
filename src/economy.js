import { GOODS, UPG_MAT, UPG, CONTRABAND, HULLS, TRADE_IN } from './config.js';
import { fishSupply, hasWork } from './world/growth.js';
import { clamp } from './util.js';
import { state, upg, player } from './state.js';

export const foodPrice = p => p.pirate ? 1 : Math.max(1, Math.round(2 * (1 - 0.3 * fishSupply(p.town)) * clamp(Math.pow(100 / ((p.stock[0] + p.stock[2]) * 0.5 + 12), 0.45), 0.55, 2.5)));
export const shotPrice = p => p.pirate ? 1 : Math.max(1, Math.round(2 * clamp(Math.pow(100 / (p.stock[4] + 10), 0.45), 0.55, 2.5)));
export const repairRate = p => p.pirate ? 1.25 : (hasWork(p, 'drydock') ? 0.75 : 1.5) * clamp(Math.pow(100 / (p.stock[1] + 12), 0.35), 0.65, 1.85);
export const upgCost = (p, k) => Math.round(UPG[k].cost * (upg[k] + 1) * (p.pirate ? 0.95 : clamp(Math.pow(100 / (p.stock[UPG_MAT[k]] + 15), 0.28), 0.8, 1.4)));
export const price = (p, g) => GOODS[g].base * clamp(Math.pow(100 / (p.stock[g] + 5), 0.6), 0.3, 3.2);
// A trading house of one's own halves the market's cut. Any less and buying and reselling on the spot could turn a profit.
const cutAt = p => hasWork(p, 'tradehouse') ? 0.02 : 0.04;
export const buyPrice = (p, g) => Math.max(1, Math.ceil(price(p, g) * (1 + cutAt(p))));
export const sellPrice = (p, g) => p.pirate ? Math.max(1, Math.floor(GOODS[g].base * 0.78)) : Math.max(1, Math.floor(price(p, g) * (1 - cutAt(p))));
export const ballCap = () => 40 + upg.cannons * 10 + (HULLS[state.ship].cannons - HULLS.sloop.cannons) * 5;
/** What a ship costs after trading in the present one. */
export const shipCost = k => Math.max(0, HULLS[k].cost - Math.round(HULLS[state.ship].cost * TRADE_IN));
export const sellsShips = p => !p.pirate && (p.size >= 3 || hasWork(p, 'drydock'));
/** Fishing boats are sold in every lawful port, sloops from towns up, and larger ships at the big yards. */
export const sellsShip = (p, k) => !p.pirate && !HULLS[k].open && (k === 'smack' || k === 'sloop' && p.size >= 2 || sellsShips(p));
export const smuggling = () => state.quests.some(q => q.kind === 'smuggle');
export const cargoUsed = () => player.cargo.reduce((a, b) => a + b, 0) + state.quests.filter(q => q.kind === 'smuggle').length * CONTRABAND;
/** Goods a port is waiting for, which its own market will therefore not sell to the player. */
export const promised = g => state.quests.some(q => q.kind === 'relief' && q.from === state.docked && q.good === g);
