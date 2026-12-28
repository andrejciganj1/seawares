import { FOOD_CAP, WATER_CAP, RUM, CASK } from '../config.js';
import { $ } from '../util.js';
import { SEED } from '../session.js';
import { state, player } from '../state.js';
import { ports } from '../world/ports.js';
import { updateQuestHud } from './questBoard.js';
import { moraleWord, fitHands, staleness, influences, drink } from '../sim/morale.js';
import { smuggling, ballCap, cargoUsed } from '../economy.js';

const statsEl = $('stats'), hintEl = $('hint');
let lastStats = '';
$('seed').textContent = 'seed ' + SEED;

export function updateHud() {
  document.body.classList.toggle('overlay', state.showMap || state.spyglass); // clears the HUD off the chart and spyglass
  const wanted = state.notoriety >= 40;
  const shortHanded = fitHands(player) < player.maxCrew * 0.5;
  const rum = player.cargo[RUM] + state.cask / CASK;
  const gripes = influences().filter(([, n]) => n < 0).map(([why]) => why).join(', ');
  const sailTxt = state.anchorT > 0 ? (state.anchorTarget ? 'dropping anchor…' : 'weighing anchor…')
    : state.anchored ? 'ANCHORED' : `${['furled', 'half', 'full'][state.sailLevel]}</b> (${Math.round(Math.abs(player.v))} kn)`;
  const fCls = state.food < FOOD_CAP * 0.2 ? ' class="warn"' : '';
  const wCls = drink() < WATER_CAP * 0.2 ? ' class="warn"' : '';
  const aCls = state.ammo <= 6 ? ' class="warn"' : '';
  const stormTxt = state.playerStorm > 0.15 ? `<br>Weather: <span class="warn">${state.playerStorm > 0.65 ? 'HEAVY STORM' : 'SQUALL'}</span>` : '';
  const st = `Gold: <b>${state.gold}</b>${state.owed ? ` · <span class="warn">owes crew ${state.owed}</span>` : ''}<br>Hull: <b>${Math.max(0, Math.ceil(player.hp))} / ${player.maxHp}</b><br>Crew: <b>${player.crew} / ${player.maxCrew}</b>${shortHanded ? ' <span class="warn">LOW</span>' : ''}${state.sick ? ` · <span class="warn">${state.sick} sick</span>` : ''}<br>Morale: <b${Math.round(state.morale) < 40 ? ' class="warn"' : ''}>${moraleWord()}</b> (${Math.round(state.morale)})${state.musician ? ` · ${state.musician.role} ♪` : ''}${state.mutinyT > 0 ? ' <span class="warn">MUTINY BREWING</span>' : ''}${gripes ? `<br><span class="gripes">${gripes}</span>` : ''}<br>Food: <b${fCls}>${Math.floor(state.food)}</b>/${FOOD_CAP}${staleness() > 0 ? ' <span class="warn">stale</span>' : ''} · Water: <b${wCls}>${Math.floor(state.water)}</b>/${WATER_CAP}${rum > 0 ? `<br>Rum: <b>${rum.toFixed(1)}</b>${state.ration ? '' : ' (not for the crew)'}` : ''}<br>Hold: <b>${cargoUsed()} / ${state.hold}</b><br>Cannons: <b>${player.cannons}</b> · Shot: <b${aCls}>${state.ammo}</b>/${ballCap()}<br>Sails: <b>${(state.anchored || state.anchorT > 0) ? sailTxt + '</b>' : sailTxt}<br>Notoriety: <b>${Math.round(state.notoriety)}</b>${wanted ? ' <span class="warn">WANTED</span>' : smuggling() ? ' <span class="warn">SMUGGLING</span>' : ''}${stormTxt}`;
  if (st !== lastStats) { statsEl.innerHTML = st; lastStats = st; }
  const hint = state.nearPort >= 0 && state.docked < 0
    ? (!ports[state.nearPort].pirate && wanted ? `WANTED — ${ports[state.nearPort].name} refuses docking (find a Pirate Cove)` : `Press F to dock at ${ports[state.nearPort].name}`)
    : '';
  updateQuestHud();
  if (hintEl.textContent !== hint) { hintEl.textContent = hint; hintEl.style.display = hint ? 'block' : 'none'; }
}
