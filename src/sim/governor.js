// Governing a port. A port offers the post to a captain who has paid for two buildings in it, and a captain holds one post
// at a time. The office is kept on the port as `town.rule`: its treasury, taxes, standing order and patrol. No DOM or sound here.
import { GOODS, G, MAKERS, TAXES, OFFICE_WORKS, SALARY, PATROL_COST, ORDER_FEE, WORKSHOP_COST } from '../config.js';
import { state, ships } from '../state.js';
import { ports } from '../world/ports.js';
import { settleOffice } from '../world/industry.js';

const ORDER_STOCK = 60;  // the harbour master stops ordering once this much of the good is in port
const ORDER_SHARE = 0.6; // share of merchants leaving a producer of the good who take up the order
const PATROL_SHIPS = 2;

/** The port the player governs, if any. */
export const governed = () => ports.find(p => p.town.rule) ?? null;
/** Buildings still to be paid for before the port offers the post. */
export const worksWanted = p => Math.max(0, OFFICE_WORKS - p.town.works.length);
export function takeOffice(p) {
  if (p.pirate || governed() || worksWanted(p) > 0) return false;
  p.town.rule = { tax: 'fair', chest: 0, pay: 0, order: null, patrol: false };
  p.town.seat = true;
  settleOffice(p);
  return true;
}
/** Give up the post. The treasury stays with the port, and so does everything built. */
export function leaveOffice(p) { p.town.rule = null; settleOffice(p); }
/** Sinking a merchant on the way to or from one's own port costs a governor the post. Returns the port, or null. */
export function betray(trader) {
  const p = governed();
  if (!p || ports[trader.dest] !== p && ports[trader.port] !== p) return null;
  leaveOffice(p);
  return p;
}

/** Taxes gathered in a minute, before the governor's share. */
export const taxYield = p => p.town.dev * TAXES[p.town.rule.tax].rate;
/** What the treasury gains in a minute, leaving aside orders, which are paid by the cargo. */
export const chestYield = p => taxYield(p) * (1 - SALARY) - (p.town.rule.patrol ? PATROL_COST : 0);
export function runOffice(p, dt) {
  const r = p.town.rule;
  if (!r) return;
  r.pay += taxYield(p) * SALARY * dt / 60;
  r.chest = Math.max(0, r.chest + chestYield(p) * dt / 60);
}
export function collectPay(p) {
  const got = Math.floor(p.town.rule?.pay ?? 0);
  if (got > 0) { p.town.rule.pay -= got; state.gold += got; }
  return got;
}
/** Put some of the player's own gold in the treasury. */
export function endow(p, n) {
  const give = Math.min(n, Math.floor(state.gold));
  if (!p.town.rule || give <= 0) return 0;
  state.gold -= give; p.town.rule.chest += give;
  return give;
}

export function setTax(p, tax) { if (p.town.rule && Object.hasOwn(TAXES, tax)) p.town.rule.tax = tax; }
export function setOrder(p, g) { if (p.town.rule) p.town.rule.order = p.town.rule.order === g ? null : g; }
export function setPatrol(p, on) { if (p.town.rule) p.town.rule.patrol = on; }

/** What the treasury adds for one unit of a good it has ordered. */
export const orderFee = g => GOODS[g].base * ORDER_FEE;
/** The governor's standing order as a job for a merchant leaving port `p`, if they can fill it and will. */
export function orderFor(p) {
  const to = governed(), g = to?.town.rule.order ?? null;
  if (g === null || to === p || !p.produces.includes(g) || p.stock[g] < 20 || to.stock[g] >= ORDER_STOCK) return null;
  if (to.town.rule.chest < orderFee(g) * 30 || Math.random() >= ORDER_SHARE) return null;
  return { g, d: ports.indexOf(to) };
}
export function payOrder(p, g, units) {
  if (p.town.rule) p.town.rule.chest = Math.max(0, p.town.rule.chest - orderFee(g) * units);
}
/** The port a warden has been hired to watch over, if any. */
export function patrols(s) {
  const p = governed();
  return p?.town.rule.patrol && ships.filter(w => w.kind === 'warden').indexOf(s) < PATROL_SHIPS ? p : null;
}

/** Workshops the island could still have. There is room, and there are hands, for one. */
export const workshopsFor = p => p.town.workshop === null ? Object.keys(MAKERS).map(Number).filter(g => !p.produces.includes(g)) : [];
export function buildWorkshop(p, g) {
  const r = p.town.rule;
  if (!r || r.chest < WORKSHOP_COST || !workshopsFor(p).includes(g)) return false;
  r.chest -= WORKSHOP_COST;
  p.town.workshop = g;
  settleOffice(p);
  return true;
}

/** Can this saved list of ports be trusted? Voyages from before governors have none of it. */
export function validOffice(saved) {
  const rules = saved.map((p, i) => p.town?.rule && [p.town.rule, i]).filter(Boolean);
  return rules.length <= 1
    && rules.every(([r, i]) => !ports[i].pirate && Object.hasOwn(TAXES, r.tax) && Number.isFinite(r.chest) && Number.isFinite(r.pay)
      && (r.order === null || Number.isInteger(r.order) && r.order >= 0 && r.order < G) && typeof r.patrol === 'boolean')
    // An island cannot be given a workshop that it had from the start
    && saved.every((p, i) => p.town?.workshop == null || Object.hasOwn(MAKERS, p.town.workshop) && (ports[i].workshop === p.town.workshop || !ports[i].produces.includes(p.town.workshop)));
}
