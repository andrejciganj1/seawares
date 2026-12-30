import { GOODS, G, STAGES, FOOD_CAP, WATER_CAP, WATER_PRICE, RUM, CASK, MAKERS, TOOLS, UPG, UPG_MAT, HULLS, PATRON } from '../config.js';
import { $, clamp } from '../util.js';
import { state, upg, player } from '../state.js';
import { ports, piratePorts } from '../world/ports.js';
import { trend, missingLuxuries, tooling, fishSupply, hasWork, lacking } from '../world/growth.js';
import { WORKS, LIGHTHOUSE_AT } from '../world/town.js';
import { drawHarbour } from '../render/harbour.js';
import { view3d } from '../render/view3d.js';
import { audio } from '../audio.js';
import { playTavern, stopTavern, tavernTune } from '../music/index.js';
import { takeQuest, abandonQuest, settleQuests, describe } from '../sim/quests.js';
import { governed, worksWanted, collectPay } from '../sim/governor.js';
import { officeDrawer, refreshOffice, officeAction } from './office.js';
import { moraleWord, speedFactor, gunFactor, musicianAt, hireMusician, MUSICIAN_COST, WAGE, PAY_T, fitHands, staleness, influences, restingMorale, payOwed, drink } from '../sim/morale.js';
import { boardDrawer, boardKey, refreshDeadlines } from './questBoard.js';
import { promised, foodPrice, shotPrice, repairRate, upgCost, buyPrice, sellPrice, ballCap, cargoUsed, shipCost, sellsShips, sellsShip } from '../economy.js';
import { revealChart } from '../render/chart.js';
import { autosave, saveGame } from '../save.js';
import { buyGoods, sellGoods, hireCrew, buyFood, replaceFood, buyWater, buyShot, repairHull, payBribe, buyUpgrade, buyShip, fundWork, collectPurse } from '../trade.js';
import { toast } from './toast.js';

const panel = $('panel');
let cells = {}, shownQuests = '', shownMusician = '';
const musicianKey = () => (state.musician ?? musicianAt(state.docked))?.id;

const tierName = p => `${STAGES[p.town.stage].n}${p.town.rule ? ' · You govern' : ''}`;
function harbourScene(p, signs = true) {
  const mLbl = p.pirate ? "Smuggler's Fence" : 'Market';
  const mSub = p.pirate ? 'Fence plunder & provisions' : 'Trade goods & provisions';
  const tLbl = p.pirate ? 'Cutthroat Tavern' : 'Harbour Tavern';
  const tSub = p.pirate ? 'Quests, buccaneers & fixer' : 'Quests, crew & rumours';
  const yLbl = p.pirate ? 'Careening Yard' : 'Shipyard';
  const ySub = p.pirate ? 'Repairs, cheap shot & refits' : 'Hull repairs, shot & upgrades';
  return `<div class="scene-wrap">
    <canvas class="scene-img" data-k="harbour" width="1180" height="664" role="img" aria-label="${p.name} seen from the water"></canvas>
    <div class="scene-vignette"></div>${signs ? `
    <button type="button" class="hotspot sign" data-tab="market" data-k="spot_market">
      <span class="hs-label">${mLbl}</span><span class="hs-sub">${mSub}</span>
    </button>
    <button type="button" class="hotspot sign" data-tab="tavern" data-k="spot_inn">
      <span class="hs-label">${tLbl}</span><span class="hs-sub">${tSub}</span>
    </button>
    <button type="button" class="hotspot sign" data-tab="shipyard" data-k="spot_yard">
      <span class="hs-label">${yLbl}</span><span class="hs-sub">${ySub}</span>
    </button>` : ''}
  </div>`;
}

function marketScene(p) {
  let chips = '';
  for (let i = 0; i < G; i++) {
    const cls = (state.marketSel === i ? ' active' : '') + (!p.pirate && p.produces.includes(i) ? ' prod' : !p.pirate && p.wants.includes(i) ? ' want' : '');
    const priceTxt = p.pirate ? `Sell ${sellPrice(p, i)}g` : `${buyPrice(p, i)}g / ${sellPrice(p, i)}g`;
    const badge = player.cargo[i] > 0 ? `<span class="sc">${player.cargo[i]}</span>` : '';
    chips += `<button type="button" class="stall-chip${cls}" data-msel="${i}">${badge}<span class="sn">${GOODS[i].n}</span><span class="sp">${priceTxt}</span></button>`;
  }
  chips += `<button type="button" class="stall-chip${state.marketSel === 'prov' ? ' active' : ''}" data-msel="prov"><span class="sn">Provisions</span><span class="sp">Food ${foodPrice(p)}g · H2O ${WATER_PRICE}g</span></button>`;
  return `<div class="scene-wrap">
    <canvas class="scene-img" data-k="room" data-room="market" width="1180" height="664" role="img" aria-label="Market Square"></canvas>
    <div class="scene-vignette"></div>
    <div class="stall-bar">${chips}</div>
  </div>`;
}

function tavernScene(p) {
  const looking = !state.musician && musicianAt(state.docked);
  return `<div class="scene-wrap">
    <canvas class="scene-img" data-k="room" data-room="tavern" width="1180" height="664" role="img" aria-label="Harbour Tavern"></canvas>
    <div class="scene-vignette"></div>
    <button type="button" class="hotspot${state.tavSel === 'quests' ? ' active' : ''}" data-tav="quests" style="left:34%;top:15%;width:17%;height:31%;padding:0 0 4px">
      <span class="hs-label">${p.pirate ? 'Dirty Work' : 'Quests'}</span>
    </button>
    <button type="button" class="hotspot${state.tavSel === 'bartender' ? ' active' : ''}" data-tav="bartender" style="left:2%;top:16%;width:27%;height:76%">
      <span class="hs-label">${p.pirate ? 'Shady Fixer' : 'Bartender'}</span>
      <span class="hs-sub">${p.pirate ? 'Clear your bounty' : 'Charts & cove rumours'}</span>
    </button>
    <button type="button" class="hotspot${state.tavSel === 'crew' ? ' active' : ''}" data-tav="crew" style="left:30%;top:48%;width:36%;height:44%">
      <span class="hs-label">${p.pirate ? 'Buccaneers' : 'Sailors'}</span>
      <span class="hs-sub">${looking ? `Hire crew, and a ${looking.role} ♪` : `Hire crew (${Math.floor(p.crewAvail)} available)`}</span>
    </button>
    <button type="button" class="hotspot${state.tavSel === 'band' ? ' active' : ''}" data-tav="band" style="left:68%;top:16%;width:30%;height:76%">
      <span class="hs-label">Tavern Band ♪</span>
      <span class="hs-sub">Click for another tune</span>
    </button>
  </div>`;
}

/** Why morale is heading where it is, in one line. */
function moraleReasons() {
  const list = influences(), to = Math.round(restingMorale());
  return `Heading for ${to}: 50 to begin with${list.map(([why, n]) => `, ${why} ${n > 0 ? '+' : '−'}${Math.abs(n)}`).join('')}. Victories and quests lift it for a while.`;
}
function musicianRow() {
  const mine = state.musician, m = mine ?? musicianAt(state.docked);
  const text = mine ? `<b>${m.name}</b>, your ${m.role}, plays the ${m.instrument} for the crew and keeps their spirits up.`
    : m ? `<b>${m.name}</b>, a ${m.role}, is looking for a ship. Music at sea keeps morale high.${player.crew < player.maxCrew ? '' : ' Your crew is full, so they would take a sailor\'s place.'}`
    : 'Nobody here plays an instrument just now. Try a larger port, or call again later.';
  return `<h3 class="quest-mine">Musician</h3>
    <div class="trade-row"><div class="sub" style="margin:0;flex:1">${text}</div>${m && !mine ? `<button data-act="musician" data-k="musician">Take aboard (${MUSICIAN_COST}g)</button>` : ''}</div>`;
}
const percent = (f, more, less) => { const n = Math.round((f - 1) * 100); return n ? `${Math.abs(n)}% ${n > 0 ? more : less}` : 'as usual'; };

function shipyardScene(p) {
  const hullPct = Math.round(clamp(player.hp / player.maxHp, 0, 1) * 100);
  return `<div class="scene-wrap">
    <canvas class="scene-img" data-k="room" data-room="shipyard" width="1180" height="664" role="img" aria-label="Shipyard and Drydock"></canvas>
    <div class="scene-vignette"></div>
    <button type="button" class="hotspot${state.yardSel === 'ammo' ? ' active' : ''}" data-yard="ammo" style="left:2%;top:16%;width:30%;height:76%">
      <span class="hs-label">Blacksmith · Shot</span>
      <span class="hs-sub">Cannonballs (${state.ammo}/${ballCap()})</span>
    </button>
    <button type="button" class="hotspot${state.yardSel === 'repair' ? ' active' : ''}" data-yard="repair" style="left:34%;top:14%;width:32%;height:78%">
      <span class="hs-label">Drydock · Repairs</span>
      <span class="hs-sub">Hull integrity: ${hullPct}%</span>
    </button>
    <button type="button" class="hotspot${state.yardSel === 'upgrades' ? ' active' : ''}" data-yard="upgrades" style="left:68%;top:16%;width:30%;height:76%">
      <span class="hs-label">Shipwright · Upgrades</span>
      <span class="hs-sub">${shipsAt(p).length ? 'Refits & new ships' : `${p.upgrades.length} available here`}</span>
    </button>
  </div>`;
}

/** Buildings there is room for in this port. */
const plots = p => Object.keys(PATRON).filter(k => p.plan.lots.some(l => l.fund === k));
const worksLine = p => p.town.works.length ? `<b>Built by you:</b> ${p.town.works.map(k => PATRON[k].label.toLowerCase()).join(', ')}. ` : '';
/** Ships this yard sells. The two smallest are only offered as a step up. */
const shipsAt = p => Object.keys(HULLS).filter(k => k !== state.ship && sellsShip(p, k) && HULLS[k].cost > Math.min(HULLS[state.ship].cost, HULLS.sloop.cost));
function shipCard(k) {
  const h = HULLS[k];
  return `<div class="card quest">
    <h4>${h.label}</h4>
    <div class="sub">${h.about}</div>
    <div class="sub">Hull ${h.hp + upg.hull * 40} · Cannons ${h.cannons + upg.cannons * 2} · Hold ${h.hold + upg.hold * 20} · Crew ${h.crew} · Speed ${Math.round(h.speed * (1 + upg.sails * 0.08))}</div>
    <div class="quest-foot"><b data-k="sc_${k}"></b><button data-act="ship" data-s="${k}" data-k="s_${k}">Buy</button></div>
  </div>`;
}
/** What it takes to become governor here, or the offer itself. */
function officeOffer(p) {
  const mine = governed(), left = worksWanted(p);
  if (mine === p) return '';
  if (left) return `<div class="sub" style="margin:9px 0 0">${left === 1 ? 'Pay for one more building' : 'Pay for two buildings'} here and the council will ${mine ? 'think of you as a future governor' : 'offer you the governor\'s post'}.</div>`;
  return `<div class="trade-row office-offer"><div class="sub" style="margin:0;flex:1">${mine ? `The council of ${p.name} would gladly have you as governor, but you already govern ${mine.name}. You can step down there.`
    : `<b>The council of ${p.name} asks you to be its governor.</b> You would set the taxes, run the treasury and decide what the port buys and builds, for a share of what it takes in.`}</div>
    ${mine ? '' : '<button data-act="takeOffice">Accept the post</button>'}</div>`;
}
const prosperityBlock = `<div class="growth">
    <div class="growth-bar"><div class="growth-fill" data-k="devBar"></div>${STAGES.slice(1).map(s => `<i style="left:${s.at}%" title="${s.n}"></i>`).join('')}</div>
    <div class="sub" data-k="devInfo"></div>
  </div>`;
const MILESTONES = [...WORKS.filter(w => w.label), { label: 'Lighthouse', at: LIGHTHOUSE_AT }].sort((a, b) => a.at - b.at);
/** Say in words how the port is doing and why. */
export function growthReport(p) {
  const t = p.town, next = MILESTONES.find(m => m.at > t.dev);
  const trade = t.trade < 6 ? 'Trade is quiet' : t.trade < 14 ? 'Trade is steady' : t.trade < 25 ? 'Trade is brisk' : 'Trade is booming';
  const raids = t.raid < 0.3 ? 'the sea lanes are safe' : t.raid < 1.3 ? 'raiders are taking some ships' : 'raiders are choking the sea lanes';
  const way = ['The port is shrinking.', 'The port is holding steady.', 'The port is growing.'][trend(t) + 1];
  const short = missingLuxuries(p).map(g => GOODS[g].n.toLowerCase()), list = short.length > 1 ? `${short.slice(0, -1).join(', ')} and ${short.at(-1)}` : short[0];
  const wishes = short.length ? ` ${t.dev > 45 ? 'Its wealthy citizens are' : 'The people are'} short of ${list}, which holds the port back.` : '';
  const kit = p.wants.includes(TOOLS) && trend(t) > 0 ? tooling(p) < 0.35 ? ' It would grow faster if its builders had more tools.' : tooling(p) > 0.8 ? ' Its builders have all the tools they need.' : '' : '';
  const fish = fishSupply(t) > 0.6 ? ' Good fishing keeps food cheap.' : '';
  const works = p.produces.filter(g => MAKERS[g]).map(g => { const i = lacking(p, g); return i === null ? ` The ${MAKERS[g]} is busy.` : ` The ${MAKERS[g]} is short of ${GOODS[i].n.toLowerCase()}.`; }).join('');
  return `${way} ${trade} and ${raids}.${wishes}${kit}${works}${fish}${next && trend(t) >= 0 ? ` Next to be built: ${next.label.toLowerCase()}.` : ''}`;
}
const ROOM_MS = 1000 / 31;
let roomDrawn = -1e9;
/** Called every frame while in port: keeps the harbour, or the room the player is in, alive. */
export function animatePort(force = false) {
  if (state.docked < 0) return;
  const now = performance.now();
  if (cells.room && (force || now - roomDrawn >= ROOM_MS)) { roomDrawn = now; view3d.room(cells.room, cells.room.dataset.room, ports[state.docked]); }
  if (!cells.harbour) return;
  const spots = drawHarbour(cells.harbour, ports[state.docked], undefined, force);
  if (spots && cells.spot_market) for (const k in spots) { const el = cells['spot_' + k]; el.style.left = `${spots[k][0] * 100 - 9}%`; el.style.top = `${spots[k][1] * 100 - 17}%`; }
}

export function renderPortPanel() {
  if (state.docked < 0) return;
  const p = ports[state.docked], names = a => a.map(g => GOODS[g].n).join(', ');
  let scene = '', drawer = '';

  if (state.portTab === 'overview') {
    scene = harbourScene(p);
    if (p.pirate) {
      drawer = `<h3>Welcome to ${p.name}</h3>
        <div class="sub"><b>Lawless Pirate Cove</b> · No questions asked, even if you're <b>WANTED</b>. Click a building above to visit the <b>Smuggler's Fence</b>, <b>Cutthroat Tavern</b>, or <b>Careening Yard</b>.</div>`;
    } else {
      const low = GOODS.map((g, i) => p.stock[i] < 25 ? g.n : '').filter(Boolean);
      const shortTxt = low.length ? `<div class="sub" style="color:#9c2b1c"><b>Local shortages:</b> ${low.join(', ')} (high prices here!)</div>` : '';
      drawer = `<h3>Harbour Waterfront</h3>
        <div class="sub"><b>${p.biome} ${STAGES[p.town.stage].n.toLowerCase()}</b> · Produces <span class="pill-prod">${names(p.produces)}</span> · Needs <span class="pill-want" data-k="wants"></span></div>
        ${shortTxt}
        ${prosperityBlock}
        <div class="trade-row">
          <div class="sub" style="margin:0">${worksLine(p)}Click a building above to enter the <b>Market</b>, <b>Tavern</b>, or <b>Shipyard</b>.</div>
          <div>${p.town.rule ? '<button data-tab="govern">Govern the port</button>' : ''}<button data-tab="invest">Invest in the port</button></div>
        </div>`;
    }
  } else if (state.portTab === 'invest') {
    scene = harbourScene(p, false);
    drawer = `<h3>Invest in ${p.name}</h3>
      <div class="sub">What you build flies your gold pennant, helps the port grow, and stands even if the port declines.</div>
      <div class="cards">${plots(p).map(k => `<div class="card quest">
        <h4>${PATRON[k].label}</h4>
        <div class="sub">${PATRON[k].about}</div>
        <div class="quest-foot">${hasWork(p, k) ? `<b>Built</b><span data-k="w_${k}"></span>` : `<b>${PATRON[k].cost} gold</b><button data-act="fund" data-w="${k}" data-k="w_${k}">Build</button>`}</div>
      </div>`).join('')}</div>${officeOffer(p)}`;
  } else if (state.portTab === 'govern' && p.town.rule) {
    scene = harbourScene(p, false);
    drawer = officeDrawer(p, plots(p).filter(k => !hasWork(p, k)));
  } else if (state.portTab === 'market') {
    scene = marketScene(p);
    if (state.marketSel === 'prov') {
      drawer = `<h3>Provisions Stand</h3>
        <div class="trade-row">
          <div><div class="sub" style="margin:0" data-k="provInfo"></div>
            <div class="sub" style="margin:2px 0 0">Rum from the market makes the water last longer and keeps the crew cheerful.</div></div>
          <div>
            <button data-act="prov" data-p="food" data-n="10" data-k="food10"></button>
            <button data-act="prov" data-p="water" data-n="10">+10 Water (${10 * WATER_PRICE}g)</button>
            <button data-act="freshFood" data-k="freshFood" hidden></button>
            <button data-act="prov" data-p="all" data-n="999" data-k="resupply"></button>
          </div>
        </div>`;
    } else {
      const g = GOODS[state.marketSel];
      const tag = p.pirate ? 'Fence buys stolen cargo' : p.produces.includes(state.marketSel) ? '<span class="pill-prod">Produced here (cheap)</span>' : p.wants.includes(state.marketSel) ? '<span class="pill-want">High demand here!</span>' : 'Standard market good';
      const buyBtns = p.pirate ? '' : `<button data-act="buy" data-g="${state.marketSel}" data-n="1">Buy 1</button><button data-act="buy" data-g="${state.marketSel}" data-n="10">Buy 10</button><button data-act="buy" data-g="${state.marketSel}" data-n="999">Buy Max</button> &nbsp;`;
      drawer = `<h3>${g.n} Stand · ${tag}</h3>
        <div class="trade-row">
          <div><div class="sub" style="margin:0" data-k="standInfo"></div>${state.marketSel === RUM ? `
            <div class="sub" style="margin:2px 0 0">${state.ration ? `Your crew drinks from the rum in your hold, about one every ${Math.round(CASK / (16 * 0.014 * 0.25) / 60)} minutes at sea. It cheers them and spares the water.` : 'The rum in your hold is cargo. The crew only touches it if the water runs out.'}
            <button data-act="ration">${state.ration ? 'Keep it for sale' : 'Let the crew drink'}</button></div>` : ''}</div>
          <div>
            ${buyBtns}<button data-act="sell" data-g="${state.marketSel}" data-n="1">Sell 1</button><button data-act="sell" data-g="${state.marketSel}" data-n="10">Sell 10</button><button data-act="sell" data-g="${state.marketSel}" data-n="999">Sell All</button>
          </div>
        </div>`;
    }
  } else if (state.portTab === 'tavern') {
    scene = tavernScene(p);
    if (state.tavSel === 'quests') drawer = boardDrawer(state.docked);
    else if (state.tavSel === 'bartender') {
      drawer = p.pirate ? `<h3>Shady Fixer</h3>
        <div class="trade-row">
          <div class="sub" style="margin:0" data-k="bribeInfo"></div>
          <div><button data-act="bribe" data-k="bribe"></button></div>
        </div>` : `<h3>The Bartender · Charts &amp; Rumours</h3>
        <div class="trade-row">
          <div class="sub" style="margin:0">Buy local sea charts for lawful waters, or slip the bartender coin for whispers of a hidden Pirate Cove.</div>
          <div>
            <button data-act="chart" data-k="chart"></button>
            <button data-act="rumour" data-k="rumour"></button>
          </div>
        </div>`;
    } else if (state.tavSel === 'band') {
      drawer = `<h3>The Tavern Band</h3>
        <div class="trade-row">
          <div class="sub" style="margin:0">Playing <b>${tavernTune(state.docked).title}</b> by the hearth. ${tavernTune(state.docked).about}</div>
          <div><button data-act="nextTune">Play another tune ♪</button></div>
        </div>`;
    } else {
      drawer = `<h3>${p.pirate ? 'Drinking Buccaneers' : 'Sailors at the Table'}</h3>
        <div class="trade-row">
          <div>
            <div class="sub" style="margin:0" data-k="crewInfo"></div>
            <div class="sub" style="margin:2px 0 0" data-k="crewStatus"></div>
            <div class="sub" style="margin:2px 0 0" data-k="moraleInfo"></div>
            <div class="sub" style="margin:2px 0 0" data-k="moraleWhy"></div>
            <div class="sub" style="margin:2px 0 0" data-k="wageInfo"></div>
          </div>
          <div>
            <button data-act="hire" data-n="1" data-k="hire1"></button>
            <button data-act="hire" data-n="5">Hire 5</button>
            <button data-act="hire" data-n="99">Fill crew</button>
            <button data-act="payOwed" data-k="payOwed" hidden></button>
          </div>
        </div>${musicianRow()}`;
    }
  } else if (state.portTab === 'shipyard') {
    scene = shipyardScene(p);
    if (state.yardSel === 'repair') {
      drawer = `<h3>Drydock · Hull Integrity (<span data-k="hullTxt"></span>)</h3>
        <div class="hull-bar"><div class="hull-fill" data-k="hullBar"></div></div>
        <div class="trade-row">
          <div class="sub" style="margin:0" data-k="repInfo"></div>
          <div><button data-act="repair" data-k="repair"></button></div>
        </div>`;
    } else if (state.yardSel === 'ammo') {
      drawer = `<h3>Blacksmith Forge · Munitions Locker</h3>
        <div class="trade-row">
          <div class="sub" style="margin:0" data-k="ammoInfo"></div>
          <div>
            <button data-act="ammo" data-n="10" data-k="ammo10"></button>
            <button data-act="ammo" data-n="999" data-k="ammoFill"></button>
          </div>
        </div>`;
    } else {
      let upgCards = '';
      for (const k of p.upgrades) {
        upgCards += `<div class="card">
          <h4>${UPG[k].label}</h4>
          <div class="sub" style="margin-bottom:2px">Uses ${GOODS[UPG_MAT[k]].n}</div>
          <div class="pips" data-k="pip_${k}"></div>
          <button data-act="upg" data-u="${k}" data-k="u_${k}"></button>
        </div>`;
      }
      drawer = `<h3>Shipwright's Workshop · Available Upgrades</h3>` + (p.upgrades.length
        ? `<div class="cards">${upgCards}</div>`
        : `<div class="sub">This small ${STAGES[p.town.stage].n.toLowerCase()} only handles repairs and cannonballs — visit a larger port for ship upgrades.</div>`);
      drawer += `<h3 class="quest-mine">Ships for sale</h3>` + (shipsAt(p).length
        ? `<div class="sub">You sail a <b>${HULLS[state.ship].label.toLowerCase()}</b>. Prices include what the yard gives you for it. Crew, cargo and refits come along.${sellsShips(p) ? '' : ' Major ports sell larger ones.'}</div>
          <div class="cards">${shipsAt(p).map(shipCard).join('')}</div>`
        : `<div class="sub">${p.pirate ? 'Nobody sells ships here.' : 'Nothing better than what you sail. Major ports, and ports where you have built a dry dock, sell larger ships.'}</div>`);
    }
  }

  if (state.portTab === 'overview' && finished.length) drawer = `<div class="quest-done"><b>Quest complete</b> · ${finished.join(' · ')}</div>${drawer}`;

  if (state.portTab === 'overview' && !p.pirate && !worksWanted(p) && !governed()) drawer = officeOffer(p) + drawer;
  if (state.portTab === 'overview' && income) drawer = `<div class="quest-done income">${income}</div>${drawer}`;

  const backBtn = state.portTab !== 'overview' ? `<button class="back-btn" data-tab="overview">← Harbour</button>` : '';
  // Re-rendering replaces the buttons, so remember which one had keyboard focus
  const hadFocus = panel.contains(document.activeElement);
  const focusSel = hadFocus && Object.entries(document.activeElement.dataset)
    .filter(([a]) => a !== 'k').map(([a, v]) => `[data-${a}="${v}"]`).join('');
  panel.innerHTML = `
    <div class="p-head">
      <div class="p-title">
        <h2>${p.name}</h2>
        <span class="tier" data-k="tier" style="${p.pirate ? 'background:rgba(180,40,30,0.35);border-color:#c94a3a;color:#ffd0c8' : ''}">${p.pirate ? 'Pirate Cove' : tierName(p)}</span>
      </div>
      <div class="p-bar">
        <span>Gold: <b data-k="gold"></b></span>
        <span>Hold: <b data-k="hold"></b></span>
        <span>Hull: <b data-k="hull"></b></span>
        <span>Crew: <b data-k="crew"></b></span>
        <span>Morale: <b data-k="morale"></b></span>
        <span>Shot: <b data-k="ammo"></b></span>
        <span>Food: <b data-k="food"></b></span>
        <span>Water: <b data-k="water"></b></span>
      </div>
      <div class="p-actions">
        ${backBtn}
        <button class="back-btn" data-act="save">Save</button>
        <button class="close" data-act="close">Set sail (F)</button>
      </div>
    </div>
    <div class="p-body">
      <div class="p-stage">${scene}</div>
      <div class="p-drawer">${drawer}</div>
    </div>`;
  cells = {}; shownQuests = boardKey(); shownMusician = musicianKey();
  panel.querySelectorAll('[data-k]').forEach(el => { cells[el.dataset.k] = el; });
  refreshPanel();
  animatePort(true);
  if (hadFocus) ((focusSel && panel.querySelector(focusSel)) || panel.querySelector('.scene-wrap .active') || panel.querySelector('.scene-wrap button') || panel.querySelector('.p-drawer button:enabled') || panel.querySelector('.back-btn')).focus();
}

let income = ''; // from the player's own trading house, likewise
let finished = []; // quests completed by docking here, shown at the top of the welcome
export function openPanel(pi) {
  state.docked = pi; state.lastPort = pi; player.v = 0; state.sailLevel = 0; state.spyglass = false; state.showMap = false;
  state.portTab = 'overview'; state.marketSel = 0; state.tavSel = 'quests'; state.yardSel = 'repair';
  ports[pi].visited = true; ports[pi].charted = true; state.chartDirty = true;
  audio.dock();
  panel.style.display = 'flex';
  const earned = ports[pi].pirate ? 0 : collectPurse(ports[pi]);
  income = earned ? `Your trading house has earned you <b>${earned} gold</b> since you last called.` : '';
  const pay = collectPay(ports[pi]);
  if (pay) income += `${income ? '<br>' : ''}Your pay as governor comes to <b>${pay} gold</b>. The treasury holds ${Math.floor(ports[pi].town.rule.chest)}.`;
  finished = settleQuests(pi).map(q => `${describe(q).title}: ${q.reward} gold`);
  renderPortPanel();
  autosave();
}

export function refreshPanel() {
  if (state.docked < 0) return;
  const p = ports[state.docked];
  if (cells.tier && !p.pirate) cells.tier.textContent = tierName(p);
  if (cells.wants) cells.wants.textContent = p.wants.map(g => GOODS[g].n).join(', ');
  if (cells.devBar) { cells.devBar.style.width = `${p.town.dev}%`; cells.devInfo.textContent = growthReport(p); }
  if (cells.gold) cells.gold.textContent = state.gold;
  if (cells.hold) cells.hold.textContent = `${cargoUsed()} / ${state.hold}`;
  if (cells.hull) cells.hull.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
  if (cells.crew) {
    cells.crew.textContent = `${player.crew} / ${player.maxCrew}${state.sick ? ` (${state.sick} sick)` : ''}`;
    cells.crew.className = fitHands(player) < player.maxCrew * 0.5 ? 'warn' : '';
  }
  if (cells.morale) {
    cells.morale.textContent = `${moraleWord()} (${Math.round(state.morale)})`;
    cells.morale.className = Math.round(state.morale) < 40 ? 'warn' : '';
  }
  if (cells.ammo) {
    cells.ammo.textContent = `${state.ammo} / ${ballCap()}`;
    cells.ammo.className = state.ammo <= 6 ? 'warn' : '';
  }
  if (cells.food) {
    cells.food.textContent = `${Math.floor(state.food)} / ${FOOD_CAP}`;
    cells.food.className = state.food < FOOD_CAP * 0.2 ? 'warn' : '';
  }
  if (cells.water) {
    cells.water.textContent = `${Math.floor(state.water)} / ${WATER_CAP}`;
    cells.water.className = drink() < WATER_CAP * 0.2 ? 'warn' : '';
  }
  if (state.portTab === 'market') {
    if (state.marketSel === 'prov') {
      const fp = foodPrice(p), fNeed = Math.ceil(FOOD_CAP - state.food), wNeed = Math.ceil(WATER_CAP - state.water);
      const allCost = fNeed * fp + wNeed * WATER_PRICE;
      cells.provInfo.textContent = p.pirate
        ? `Smuggled provisions: Food ${Math.floor(state.food)}/${FOOD_CAP} (${fp}g) · Water ${Math.floor(state.water)}/${WATER_CAP} (${WATER_PRICE}g)`
        : `Uses Grain & Salt: Food ${Math.floor(state.food)}/${FOOD_CAP} (${fp}g) · Water ${Math.floor(state.water)}/${WATER_CAP} (${WATER_PRICE}g)`;
      cells.freshFood.hidden = staleness() === 0;
      cells.freshFood.disabled = state.gold < FOOD_CAP * fp;
      cells.freshFood.textContent = `Throw out stale food, fill with fresh (${FOOD_CAP * fp}g)`;
      if (staleness() > 0) cells.provInfo.textContent += ' · Your food is going stale';
      cells.food10.textContent = `+10 Food (${10 * fp}g)`;
      cells.resupply.textContent = allCost > 0 ? `Fill food and water (${allCost}g)` : 'Provisions full';
    } else if (cells.standInfo) {
      const i = state.marketSel;
      cells.standInfo.textContent = p.pirate
        ? `Fence pays ${sellPrice(p, i)}g each · In your hold: ${player.cargo[i]}`
        : `Port stock: ${Math.floor(p.stock[i])} · Buy: ${buyPrice(p, i)}g · Sell: ${sellPrice(p, i)}g · In your hold: ${player.cargo[i]}`;
    }
  } else if (state.portTab === 'invest') {
    for (const k of plots(p)) {
      const el = cells['w_' + k];
      if (!el) continue;
      if (!hasWork(p, k)) el.disabled = state.gold < PATRON[k].cost;
      else if (k === 'tradehouse') el.textContent = `${Math.floor(p.town.purse)} gold set aside for you`;
    }
  } else if (state.portTab === 'govern') refreshOffice(p, cells);
  else if (state.portTab === 'tavern') {
    if (shownMusician !== musicianKey()) return renderPortPanel(); // one moved on or turned up
    if (state.tavSel === 'quests') {
      if (shownQuests !== boardKey()) return renderPortPanel(); // a deadline passed
      refreshDeadlines(cells);
    } else if (state.tavSel === 'crew' && cells.crewInfo) {
      const avail = Math.floor(p.crewAvail);
      cells.crewInfo.textContent = `${p.pirate ? 'Cutthroats' : 'Sailors'} looking for work: ${avail} · ${p.crewCost} gold each`;
      cells.crewStatus.textContent = fitHands(player) < player.maxCrew * 0.5
        ? 'Your ship is short-handed! Sails, anchor, and cannons are slowed.'
        : `Current crew: ${player.crew} / ${player.maxCrew} ${state.sick ? `(${state.sick} sick, resting ashore)` : '(full efficiency)'}`;
      cells.moraleInfo.textContent = `Morale: ${moraleWord().toLowerCase()} (${Math.round(state.morale)}). Sailing speed ${percent(speedFactor(player), 'faster', 'slower')}, guns reload ${percent(gunFactor(player), 'faster', 'slower')}.`;
      cells.moraleWhy.textContent = moraleReasons();
      cells.wageInfo.textContent = `Wages: ${player.crew * WAGE} gold every ${PAY_T / 60} minutes at sea.${state.owed ? ` You owe ${state.owed} gold.` : ''}`;
      cells.payOwed.hidden = !state.owed; cells.payOwed.disabled = state.gold < 1;
      cells.payOwed.textContent = `Pay what you owe (${Math.min(state.owed, state.gold)}g)`;
      if (cells.musician) cells.musician.disabled = state.gold < MUSICIAN_COST;
      cells.hire1.textContent = `Hire 1 (${p.crewCost}g)`;
    } else if (state.tavSel === 'bartender') {
      if (p.pirate && cells.bribe) {
        const bCost = Math.ceil(state.notoriety * 3);
        cells.bribeInfo.textContent = state.notoriety > 0 ? `Current notoriety: ${Math.round(state.notoriety)}. Pay off officials to clear your name.` : 'Your record is clean with the Wardens.';
        cells.bribe.textContent = state.notoriety > 0 ? `Clear bounty (${bCost} gold)` : 'No bounty';
      } else if (cells.chart) {
        cells.chart.textContent = p.chartBought ? 'Local sea chart: owned' : 'Buy local sea chart (60 gold)';
        const hidden = piratePorts.filter(i => !ports[i].charted);
        cells.rumour.textContent = hidden.length ? 'Pirate Cove rumour (40 gold)' : 'All coves charted';
      }
    }
  } else if (state.portTab === 'shipyard') {
    if (state.yardSel === 'repair' && cells.repair) {
      const dmg = Math.ceil(player.maxHp - player.hp), rRate = repairRate(p);
      cells.hullTxt.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
      cells.hullBar.style.width = `${clamp((player.hp / player.maxHp) * 100, 0, 100)}%`;
      cells.repInfo.textContent = p.pirate ? 'Careening beach patch-up (cheap timber)' : `Uses Timber (${Math.floor(p.stock[1])} in port)`;
      cells.repair.textContent = dmg > 0 ? `Repair hull (${Math.ceil(dmg * rRate)} gold)` : 'Hull is sound';
    } else if (state.yardSel === 'ammo' && cells.ammoInfo) {
      const cap = ballCap(), need = cap - state.ammo, sp = shotPrice(p);
      cells.ammoInfo.textContent = p.pirate ? `Smuggled iron shot · ${sp}g per ball` : `Uses Iron (${Math.floor(p.stock[4])} in port) · ${sp}g per ball`;
      cells.ammo10.textContent = `+10 Shot (${10 * sp}g)`;
      cells.ammoFill.textContent = need > 0 ? `Fill shot (${need * sp}g)` : 'Locker full';
    } else if (state.yardSel === 'upgrades') {
      for (const k in HULLS) if (cells['s_' + k]) {
        const cramped = cargoUsed() > HULLS[k].hold + upg.hold * 20;
        cells['sc_' + k].textContent = `${shipCost(k)} gold`;
        cells['s_' + k].disabled = cramped || state.gold < shipCost(k);
        cells['s_' + k].textContent = cramped ? 'Too small for your cargo' : 'Buy';
      }
      for (const k of p.upgrades) {
        if (cells['pip_' + k]) cells['pip_' + k].textContent = '●'.repeat(upg[k]) + '○'.repeat(UPG[k].max - upg[k]);
        if (cells['u_' + k]) { cells['u_' + k].disabled = !!HULLS[state.ship].open; cells['u_' + k].textContent = HULLS[state.ship].open ? 'Needs a bigger boat' : upg[k] >= UPG[k].max ? 'Maxed out' : `Upgrade (${upgCost(p, k)} gold)`; }
      }
    }
  }
}

export function closePanel() { state.docked = -1; panel.style.display = 'none'; stopTavern(); autosave(); }
panel.addEventListener('click', e => {
  if (state.docked < 0) return;
  const tabEl = e.target.closest('[data-tab]');
  if (tabEl) {
    state.portTab = tabEl.dataset.tab;
    if (state.portTab === 'tavern') playTavern(state.docked);
    else stopTavern();
    renderPortPanel();
    return;
  }
  const mEl = e.target.closest('[data-msel]');
  if (mEl) { state.marketSel = mEl.dataset.msel === 'prov' ? 'prov' : +mEl.dataset.msel; renderPortPanel(); return; }
  const tEl = e.target.closest('[data-tav]');
  if (tEl) {
    state.tavSel = tEl.dataset.tav;
    if (state.tavSel === 'band') playTavern(state.docked, true);
    renderPortPanel();
    return;
  }
  const yEl = e.target.closest('[data-yard]');
  if (yEl) { state.yardSel = yEl.dataset.yard; renderPortPanel(); return; }
  const b = e.target.closest('button');
  if (!b) return;
  const p = ports[state.docked], act = b.dataset.act;
  if (act === 'close') return closePanel();
  if (act === 'nextTune') { playTavern(state.docked, true); return renderPortPanel(); }
  const n = +b.dataset.n;
  if (act === 'save') { saveGame(); return; }
  if (officeAction(p, act, b.dataset)) { autosave(); renderPortPanel(); return; }
  if (act === 'buy' || act === 'sell') {
    const moved = (act === 'buy' ? buyGoods : sellGoods)(p, +b.dataset.g, n);
    if (moved > 0) { audio.coin(act === 'sell'); renderPortPanel(); return; }
    if (act === 'buy' && promised(+b.dataset.g)) toast(`${p.name} has no ${GOODS[+b.dataset.g].n.toLowerCase()} to spare. You promised to bring some.`);
  } else if (act === 'takeQuest') {
    const q = takeQuest(p, b.dataset.q);
    if (!q) toast('Nobody has heard from that captain lately. Try again later.');
    else { audio.chart(); toast(`Quest taken: ${describe(q).title}.`); settleQuests(state.docked); autosave(); }
    return renderPortPanel();
  } else if (act === 'dropQuest') {
    abandonQuest(b.dataset.q);
    return renderPortPanel();
  } else if (act === 'hire') {
    if (hireCrew(p, n) > 0) audio.coin(false);
  } else if (act === 'ration') {
    state.ration = !state.ration;
    renderPortPanel(); return;
  } else if (act === 'payOwed') {
    if (payOwed() > 0) { audio.coin(false); toast(state.owed ? `You still owe the crew ${state.owed} gold.` : 'The crew has been paid in full.'); }
  } else if (act === 'freshFood') {
    if (replaceFood(p) > 0) audio.coin(false);
  } else if (act === 'musician') {
    const m = hireMusician(state.docked);
    if (m) { audio.coin(false); toast(`${m.name} brings a ${m.instrument} aboard.`); autosave(); renderPortPanel(); return; }
  } else if (act === 'prov') {
    const kind = b.dataset.p;
    let bought = 0;
    if (kind !== 'water') bought += buyFood(p, n);
    if (kind !== 'food') bought += buyWater(n);
    if (bought > 0) audio.coin(false);
  } else if (act === 'ammo') {
    if (buyShot(p, n) > 0) audio.coin(false);
  } else if (act === 'repair') {
    if (repairHull(p) > 0) { audio.upgrade(false); renderPortPanel(); return; }
  } else if (act === 'chart') {
    if (!p.chartBought && state.gold >= 60) {
      state.gold -= 60;
      p.chartBought = true;
      revealChart(p.x, p.y, 3800, false);
      audio.chart();
      toast(`Purchased local sea chart for ${p.name}'s waters.`);
    }
  } else if (act === 'rumour') {
    const hidden = piratePorts.filter(i => !ports[i].charted);
    if (hidden.length && state.gold >= 40) {
      state.gold -= 40;
      const cp = ports[hidden[0]];
      revealChart(cp.x, cp.y, 1100, true);
      audio.chart();
      toast(`Marked hidden cove ${cp.name} on your sea chart!`);
    }
  } else if (act === 'bribe') {
    if (payBribe()) {
      audio.coin(false);
      toast('Bounty cleared! Lawful ports will welcome you again.');
    }
  } else if (act === 'fund') {
    if (fundWork(p, b.dataset.w)) {
      audio.upgrade(true); toast(`${PATRON[b.dataset.w].label} built in ${p.name}.`);
      autosave(); renderPortPanel(); return;
    }
  } else if (act === 'ship') {
    if (buyShip(p, b.dataset.s)) {
      audio.upgrade(true); toast(`The ${HULLS[state.ship].label.toLowerCase()} is yours. Fill its crew at the tavern.`);
      autosave(); renderPortPanel(); return;
    }
  } else if (act === 'upg') {
    if (buyUpgrade(p, b.dataset.u)) audio.upgrade(true);
  }
  refreshPanel();
});
