// When morale stays very low at sea the crew takes the ship, and the captain starts again in a small boat.
import { HULLS, GOODS } from '../config.js';
import { state, upg, ships, player } from '../state.js';
import { fitOut } from '../trade.js';
import { ballCap } from '../economy.js';
import { audio } from '../audio.js';
import { setPaused } from '../pause.js';
import { autosave } from '../save.js';
import { loseCarried } from './quests.js';
import { newCrew } from './morale.js';
import { toast } from '../ui/toast.js';

export const BREWING = 12, CALM = 20; // morale at which a mutiny starts to brew, and at which it is forgotten
export const PATIENCE = 45;           // seconds at sea from the first mutterings to the mutiny
const POCKET = 60, STORES = 30;       // gold, and food and water, that the mutineers leave their captain

export function updateMutiny(dt) {
  if (HULLS[state.ship].open || player.dead || state.morale > CALM) { state.mutinyT = 0; return; } // nobody fights over a small boat
  if (state.docked >= 0 || state.morale > BREWING) return;
  if (state.mutinyT === 0) { toast('The crew is talking of mutiny! Make for a port and win them back.'); audio.warn(); }
  state.mutinyT += dt;
  if (state.mutinyT >= PATIENCE) mutiny();
}
export function mutiny() {
  const ship = HULLS[state.ship].label.toLowerCase(), lost = loseCarried(), gold = Math.min(state.gold, POCKET);
  for (const k in upg) upg[k] = 0;
  Object.assign(state, { ship: 'skiff', gold, musician: null, notoriety: 0, sailLevel: 0, anchored: false, anchorT: 0, spyglass: false, showMap: false,
    food: Math.max(state.food, STORES), water: Math.max(state.water, STORES), starveT: 0 });
  player.cargo = GOODS.map(() => 0);
  fitOut();
  Object.assign(player, { hp: player.maxHp, crew: 1, v: 0, sailNow: 0 });
  state.ammo = Math.min(state.ammo, ballCap());
  newCrew();
  for (const s of ships) if (s.enemy === player) { s.enemy = null; s.enemyT = 0; } // the law wants the ship, not a captain in a small boat
  audio.sink(player.x, player.y, true);
  autosave(); // no going back
  setPaused(true, `Mutiny! Your crew has taken the ${ship} and everything aboard, and left you in a small boat with ${gold} gold.${lost.length ? ` Also gone: ${lost.join(', ')}.` : ''} What you built in the ports is still yours. Press P or click to sail on.`);
}
