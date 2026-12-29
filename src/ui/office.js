// The governor's screen: the treasury, taxes, standing order, patrol and public works of the port the player governs.
import { GOODS, MAKERS, TAXES, PATRON, SALARY, PATROL_COST, WORKSHOP_COST, RECIPES, TIMBER } from '../config.js';
import { state } from '../state.js';
import { fundWork } from '../trade.js';
import { takeOffice, leaveOffice, setTax, setOrder, setPatrol, endow, buildWorkshop, workshopsFor, orderFee, taxYield, chestYield } from '../sim/governor.js';
import { audio } from '../audio.js';
import { toast } from './toast.js';

const low = g => GOODS[g].n.toLowerCase();
const choice = (on, attrs, text) => `<button aria-pressed="${on}" ${attrs}>${text}</button>`;
const TAX_WORDS = {
  low: 'Merchants like it here, so the port can grow a little larger.',
  fair: 'Nobody complains, and nobody cheers.',
  high: 'The treasury fills quickly, but trade goes elsewhere and the port shrinks or grows less.',
};
const card = (title, text, foot) => `<div class="card quest"><h4>${title}</h4><div class="sub">${text}</div>${foot}</div>`;
let leaving = 0; // stepping down needs a second click within a few seconds

/** The screen for port `p`. `plots` lists the buildings there is still room for. */
export function officeDrawer(p, plots) {
  const r = p.town.rule, goods = [...new Set(r.order === null ? p.wants : [...p.wants, r.order])];
  const works = [...plots.map(k => [PATRON[k].label, PATRON[k].about, PATRON[k].cost, `data-act="fundPublic" data-w="${k}"`]),
    ...workshopsFor(p).map(g => [MAKERS[g][0].toUpperCase() + MAKERS[g].slice(1), `Makes ${low(g)} from ${Object.keys(RECIPES[g]).map(Number).sort((a, b) => RECIPES[g][b] - RECIPES[g][a]).map(i => i === TIMBER ? 'some timber' : low(i)).join(' and ')}. The island has people for one new workshop.`, WORKSHOP_COST, `data-act="workshop" data-g="${g}"`])];
  return `<h3>Governor of ${p.name}</h3>
    <div class="trade-row">
      <div class="sub" style="margin:0;flex:1" data-k="chest"></div>
      <div><button data-act="endow" data-n="100" data-k="endow100">Give 100 gold</button><button data-act="endow" data-n="1000" data-k="endow1000">Give 1,000</button></div>
    </div>
    <div class="growth"><div class="growth-bar"><div class="growth-fill" data-k="devBar"></div></div><div class="sub" data-k="devInfo"></div></div>
    <div class="cards">
      ${card('Taxes', TAX_WORDS[r.tax], `<div class="choices">${Object.entries(TAXES).map(([k, t]) => choice(r.tax === k, `data-act="tax" data-t="${k}"`, t.label)).join('')}</div>`)}
      ${card('Standing order', r.order === null ? 'Choose something for the treasury to buy in. Merchants will bring it until there is enough in port.' : `Merchants are paid about ${Math.round(orderFee(r.order) * 30)} gold extra for a full cargo of ${low(r.order)}, while the port has less than it needs. In port: <span data-k="ordered"></span>.`,
        `<div class="choices">${goods.map(g => choice(r.order === g, `data-act="order" data-g="${g}"`, GOODS[g].n)).join('')}</div>`)}
      ${card('Warden patrol', `Two warden ships keep to these waters and hunt raiders, for ${PATROL_COST} gold a minute from the treasury.`,
        `<div class="choices">${choice(r.patrol, 'data-act="patrol" data-on="1"', 'Hire them')}${choice(!r.patrol, 'data-act="patrol" data-on=""', 'No patrol')}</div>`)}
    </div>
    <h3 class="quest-mine">Public works, paid from the treasury</h3>
    ${works.length ? `<div class="cards">${works.map(([name, text, cost, attrs], i) => card(name, text, `<div class="quest-foot"><b>${cost} gold</b><button ${attrs} data-cost="${cost}" data-k="public${i}">Build</button></div>`)).join('')}</div>`
      : '<div class="sub">Everything there is room for has been built.</div>'}
    <div class="trade-row" style="margin-top:10px"><div class="sub" style="margin:0;flex:1">You keep the post until you step down, or sink a merchant who trades here.</div>
      <button data-act="leaveOffice">${leaving > Date.now() ? 'Really step down? The treasury stays here' : 'Step down'}</button></div>`;
}
export function refreshOffice(p, cells) {
  const r = p.town.rule;
  if (!r || !cells.chest) return;
  const gain = Math.round(chestYield(p));
  cells.chest.innerHTML = `<b>Treasury: ${Math.floor(r.chest)} gold</b>, ${gain < 0 ? `losing ${-gain}` : `gaining ${gain}`} a minute before orders. Taxes bring in ${Math.round(taxYield(p))} a minute, of which ${Math.round(taxYield(p) * SALARY)} is your pay, waiting each time you call.`;
  cells.endow100.disabled = state.gold < 100; cells.endow1000.disabled = state.gold < 1000;
  if (cells.ordered) cells.ordered.textContent = Math.floor(p.stock[r.order]);
  for (let i = 0; cells['public' + i]; i++) cells['public' + i].disabled = r.chest < +cells['public' + i].dataset.cost;
}
/** Carry out a click on this screen. Returns true when it changed something. */
export function officeAction(p, act, d) {
  const built = name => { audio.upgrade(true); toast(`${name} built in ${p.name}.`); return true; };
  if (act === 'takeOffice') {
    if (!takeOffice(p)) return false;
    state.portTab = 'govern'; audio.upgrade(true); toast(`You are now governor of ${p.name}.${p.landmarks.some(l => l.type === 'residence') ? ' A house stands ready for you near the harbour.' : ''}`);
  } else if (act === 'tax') setTax(p, d.t);
  else if (act === 'order') setOrder(p, +d.g);
  else if (act === 'patrol') setPatrol(p, !!d.on);
  else if (act === 'endow') { if (!endow(p, +d.n)) return false; audio.coin(false); }
  else if (act === 'fundPublic') return fundWork(p, d.w, true) && built(PATRON[d.w].label);
  else if (act === 'workshop') return buildWorkshop(p, +d.g) && built(`${MAKERS[d.g][0].toUpperCase()}${MAKERS[d.g].slice(1)}`);
  else if (act === 'leaveOffice') {
    if (leaving < Date.now()) { leaving = Date.now() + 4000; return true; }
    leaving = 0; leaveOffice(p); state.portTab = 'overview'; toast(`You have stepped down as governor of ${p.name}.`);
  } else return false;
  return true;
}
