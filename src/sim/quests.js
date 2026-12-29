// Quests taken from the notice board in a tavern. A quest is plain data, so it can be saved as it is; what it says and
// where it leads are worked out from that data. Offers follow the state of the port: what it lacks, who is raiding it.
//
//   letter   carry a letter to another port before time runs out
//   relief   bring a port goods it is short of
//   hunt     sink a named raider captain
//   treasure drop anchor at the X on an old map
//   smuggle  (coves) take contraband to a lawful port, with every warden after you
//   plunder  (coves) bring stolen goods
//   prey     (coves) sink merchants
import { GOODS, WORLD, CONTRABAND } from '../config.js';
import { clamp, dist } from '../util.js';
import { state, ships, player } from '../state.js';
import { ports, lawfulPorts, route } from '../world/ports.js';
import { islands, isShallow, sampleHf } from '../world/terrain.js';
import { pointFree, findPath } from '../world/nav.js';
import { recordTrade, recordDelivery, recordRaiderSunk, PLAYER_WEIGHT } from '../world/growth.js';
import { sellPrice, cargoUsed } from '../economy.js';
import { revealChart } from '../render/chart.js';
import { audio } from '../audio.js';
import { cheer, CHEER } from './morale.js';
import { toast } from '../ui/toast.js';
import { newRoam } from './ships.js';

export const MAX_QUESTS = 3;
const OFFER_TIME = 240;      // seconds a port's notices stay up
const DIG_R = 130;           // how close to the X the anchor has to drop
const LETTER_SPEED = 24;     // a letter allows for a ship this slow, which is most of a voyage against the wind
const CAPTAINS = ['Black Marrow', 'Red Isolde', 'One-Eyed Corrin', 'Mad Teague', 'Widow Crake', 'Silent Bram', 'Old Scratch', 'Ravenna Pike'];
const LETTERS = ['a sealed letter', 'a will and testament', "a captain's love letter", "a physician's remedy", 'a deed of sale'];
export const QUEST_KINDS = ['letter', 'relief', 'hunt', 'treasure', 'smuggle', 'plunder', 'prey'];

const pick = a => a[Math.floor(Math.random() * a.length)];
const tidy = gold => Math.round(gold / 5) * 5;
const lower = g => GOODS[g].n.toLowerCase();
function sailing(a, b) {
  let from = { x: ports[a].dx, y: ports[a].dy }, len = 0;
  for (const p of route(a, b)) { len += dist(from, p); from = p; }
  return len;
}

/** Water a ship can anchor in, with room to miss the spot by a little. */
function anchorage(x, y) {
  for (let i = 0; i < 8; i++) if (sampleHf(x + Math.cos(i * Math.PI / 4) * 80, y + Math.sin(i * Math.PI / 4) * 80) < -0.24) return false;
  return isShallow(x, y);
}

// ---- What a port has to offer ----
const make = {
  letter(from) {
    const near = lawfulPorts.filter(i => i !== from).map(i => ({ i, len: sailing(from, i) })).sort((a, b) => a.len - b.len).slice(0, 7);
    if (!near.length) return null;
    const { i, len } = pick(near);
    return { to: i, time: Math.round(60 + len / LETTER_SPEED), reward: tidy(60 + len * 0.03), v: Math.floor(Math.random() * LETTERS.length) };
  },
  relief(from) {
    const p = ports[from], short = p.wants.filter(g => p.stock[g] < p.natural[g]).sort((a, b) => p.stock[a] / p.natural[a] - p.stock[b] / p.natural[b]);
    if (!short.length) return null;
    const good = short[0], qty = clamp(Math.round(450 / GOODS[good].base), 4, 15);
    // Always better than selling the same cargo at the market
    return { good, qty, reward: tidy(sellPrice(p, good) * qty * 1.3 + 40) };
  },
  hunt(from) {
    const names = CAPTAINS.filter(n => !state.quests.some(q => q.name === n) && !ports.some(p => p.offers?.some(q => q.name === n)));
    return names.length ? { name: pick(names), reward: tidy(260 + Math.random() * 160) } : null;
  },
  treasure(from) {
    const p = ports[from], isles = islands.filter(is => { const d = dist(is, p); return d > 1500 && d < 7500; });
    for (let t = 0; t < 60 && isles.length; t++) {
      const is = pick(isles), a = Math.random() * Math.PI * 2;
      for (let r = is.r * 1.5; r > is.r * 0.4; r -= 12) {
        const x = Math.round(is.x + Math.cos(a) * r), y = Math.round(is.y + Math.sin(a) * r);
        if (x < 0 || y < 0 || x >= WORLD || y >= WORLD || !anchorage(x, y)) continue;
        // The first anchorage met from the open sea. A ship has to be able to get there, and it must not lie in a harbour.
        if (!pointFree(x, y) || ports.some(q => Math.hypot(q.dx - x, q.dy - y) < 400) || !findPath(p.dx, p.dy, x, y)) break;
        return { x, y, reward: tidy(170 + dist(p, { x, y }) * 0.025 + Math.random() * 130) };
      }
    }
    return null;
  },
  smuggle(from) {
    const to = pick(lawfulPorts);
    return { to, reward: tidy(170 + sailing(from, to) * 0.03) };
  },
  plunder() {
    const good = pick([3, 5, 6, 7, 9, 10]), qty = clamp(Math.round(450 / GOODS[good].base), 4, 15);
    return { good, qty, reward: tidy(GOODS[good].base * qty * 1.45 + 50) };
  },
  prey() {
    const qty = 1 + Math.floor(Math.random() * 3);
    return { qty, reward: tidy(40 + qty * 150) };
  },
};
function wishes(p) {
  if (p.pirate) return [['smuggle', 1], ['plunder', 1], ['prey', 0.8], ['treasure', 0.7]];
  const scarce = p.wants.some(g => p.stock[g] < p.natural[g] * 0.6);
  return [['letter', 1], ['relief', scarce ? 2.5 : 0.7], ['hunt', 0.5 + Math.min(2, p.town.raid * 1.5)], ['treasure', 0.5]];
}
/** The notices on a port's board, put up afresh every few minutes. */
export function offersAt(pi) {
  const p = ports[pi];
  if (p.offers && state.time - p.offersAt < OFFER_TIME) return p.offers;
  p.offers = [];
  p.offersAt = state.time;
  const kinds = wishes(p), wanted = p.pirate || p.size > 1 ? 3 : 2;
  while (kinds.length && p.offers.length < wanted) {
    let r = Math.random() * kinds.reduce((t, k) => t + k[1], 0), i = 0;
    while (i < kinds.length - 1 && (r -= kinds[i][1]) > 0) i++;
    const [kind] = kinds.splice(i, 1)[0], q = make[kind](pi);
    if (q) p.offers.push({ id: `${pi}-${Math.round(state.time)}-${kind}`, kind, from: pi, got: 0, ...q });
  }
  return p.offers;
}

// ---- What a quest says and where it leads ----
export function describe(q) {
  const from = ports[q.from].name, to = ports[q.to]?.name;
  switch (q.kind) {
    case 'letter': return { title: `Letter to ${to}`, text: `Carry ${LETTERS[q.v]} to ${to} before it is too late.`, todo: `Dock at ${to}` };
    case 'relief': return { title: `${GOODS[q.good].n} for ${from}`, text: `${from} is short of ${lower(q.good)}. Bring ${q.qty} from another port.`, todo: `Bring ${q.qty} ${lower(q.good)} to ${from} (${Math.min(q.qty, player.cargo[q.good])} aboard)` };
    case 'hunt': return { title: `Wanted: ${q.name}`, text: `${q.name} preys on ships near ${from}. Sink this raider. Expect more guns and a stronger hull than most.`, todo: `Sink ${q.name}` };
    case 'treasure': return { title: 'An old treasure map', text: `A sailor swears there is a chest where the X is. Furl your sails and drop anchor there.`, todo: 'Drop anchor at the X' };
    case 'smuggle': return { title: `Contraband for ${to}`, text: `Slip unmarked crates into ${to}. They take ${CONTRABAND} hold space, and wardens attack on sight while they are aboard.`, todo: `Dock at ${to}. Wardens are after you` };
    case 'plunder': return { title: `${GOODS[q.good].n}, no questions`, text: `Bring ${q.qty} ${lower(q.good)} to ${from}. Nobody here will ask where you got it.`, todo: `Bring ${q.qty} ${lower(q.good)} to ${from} (${Math.min(q.qty, player.cargo[q.good])} aboard)` };
    default: return { title: 'Merchants on the menu', text: `Sink ${q.qty} merchant${q.qty > 1 ? 's' : ''}, anywhere. The wardens and the ports will not thank you.`, todo: `Sink merchants (${q.got} of ${q.qty})` };
  }
}
const quarry = q => ships.find(s => s.captain === q.name && !s.dead);
/** Where to sail for a quest, or null when it can be done anywhere. */
export function questTarget(q) {
  if (q.kind === 'treasure') return { x: q.x, y: q.y };
  if (q.kind === 'hunt') { const s = quarry(q); return s ? { x: s.x, y: s.y } : null; }
  if (q.kind === 'prey') return null;
  const p = ports[q.to ?? q.from];
  return { x: p.dx, y: p.dy, port: p };
}
export const timeLeft = q => q.until ? Math.max(0, q.until - state.time) : null;
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---- Taking, finishing and losing quests ----
/** Why a quest cannot be taken right now, or an empty string. */
export function refusal(q) {
  if (state.quests.length >= MAX_QUESTS) return `You can take on ${MAX_QUESTS} quests at a time`;
  if (q.kind === 'smuggle' && cargoUsed() + CONTRABAND > state.hold) return `Needs ${CONTRABAND} free hold space`;
  return '';
}
function placeCaptain(q) {
  const p = ports[q.from], spare = ships.filter(s => s.kind === 'raider' && !s.captain && (s.dead || dist(s, player) > 1500));
  const s = spare.sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (!s) return false;
  let lair = null;
  for (let t = 0; t < 300 && !lair; t++) {
    const a = Math.random() * Math.PI * 2, d = 1500 + Math.random() * (1500 + t * 10), x = p.dx + Math.cos(a) * d, y = p.dy + Math.sin(a) * d;
    if (pointFree(x, y) && Math.hypot(x - player.x, y - player.y) > 1200 && findPath(p.dx, p.dy, x, y)) lair = { x: Math.round(x), y: Math.round(y) };
  }
  if (!lair) return false;
  Object.assign(s, { ...lair, dead: false, captain: q.name, lair, hp: 120, maxHp: 120, cannons: 6, v: 0, crew: s.maxCrew, enemy: null, enemyT: 0 });
  s.wake.length = 0;
  newRoam(s);
  return true;
}
export function takeQuest(p, id) {
  const i = p.offers?.findIndex(q => q.id === id) ?? -1;
  if (i < 0 || refusal(p.offers[i])) return null;
  const q = p.offers[i];
  if (q.kind === 'hunt' && !placeCaptain(q)) return null;
  p.offers.splice(i, 1);
  if (q.time) q.until = state.time + q.time;
  state.quests.push(q);
  // The destination is drawn on the chart, which also makes quests a way to discover new ports
  if (q.to !== undefined) revealChart(ports[q.to].x, ports[q.to].y, 900, false);
  if (q.kind === 'treasure') revealChart(q.x, q.y, 700, false);
  return q;
}
/** Take a quest off the list, along with anything it put into the world. */
function drop(q) {
  state.quests.splice(state.quests.indexOf(q), 1);
  if (q.kind === 'hunt') { const s = quarry(q); if (s) { s.captain = null; s.lair = null; } }
}
export function abandonQuest(id) {
  const q = state.quests.find(x => x.id === id);
  if (q) drop(q);
  return q ?? null;
}
function finish(q) {
  drop(q);
  state.gold += q.reward;
  cheer(CHEER.quest);
  audio.coin(true);
  toast(`Quest complete: ${describe(q).title}. You earned ${q.reward} gold.`);
}
/** Called on docking, and when a quest is taken: hand over whatever is due in this port. Returns the quests finished. */
export function settleQuests(pi) {
  const p = ports[pi], done = state.quests.filter(q => {
    if (q.kind === 'letter' || q.kind === 'smuggle') return q.to === pi;
    return (q.kind === 'relief' || q.kind === 'plunder') && q.from === pi && player.cargo[q.good] >= q.qty;
  }).filter(q => {
    if (q.good === undefined) return true;
    if (player.cargo[q.good] < q.qty) return false; // an earlier quest took the last of it
    player.cargo[q.good] -= q.qty;
    p.stock[q.good] += q.qty;
    recordDelivery(p, q.good, q.qty, PLAYER_WEIGHT * 1.5); // help when it is needed does a port more good than plain trade
    return true;
  });
  for (const q of done) {
    if (q.kind === 'letter') { recordTrade(p, 10, PLAYER_WEIGHT); recordTrade(ports[q.from], 10, PLAYER_WEIGHT); }
    finish(q);
  }
  return done;
}
/** A ship went down, by the player's hand or another's. Called before it is reset. */
export function shipSunk(s, owner) {
  if (s.captain) {
    const q = state.quests.find(x => x.kind === 'hunt' && x.name === s.captain);
    s.captain = null; s.lair = null;
    if (!q) return;
    if (owner === player) { recordRaiderSunk(ports[q.from]); finish(q); }
    else { drop(q); toast(`${q.name} went down without your help. That quest is over.`); }
  } else if (s.kind === 'trader' && owner === player) {
    for (const q of state.quests.filter(x => x.kind === 'prey')) if (++q.got >= q.qty) finish(q);
  }
}
/** What goes down with the player's ship. Returns the titles of the quests lost. */
export function loseCarried() {
  const lost = state.quests.filter(q => q.kind === 'letter' || q.kind === 'smuggle');
  lost.forEach(drop);
  return lost.map(q => describe(q).title);
}
export function updateQuests() {
  for (const q of state.quests.slice()) {
    if (q.until && state.time >= q.until) { drop(q); audio.warn(); toast(`Too late: ${describe(q).title}. That quest is lost.`); }
    else if (q.kind === 'treasure' && state.anchored && !player.dead && dist(player, q) < DIG_R) { audio.salvage(true); finish(q); }
  }
}

/** Is this something a save may contain? */
export function validQuest(q) {
  const port = i => Number.isInteger(i) && !!ports[i], num = Number.isFinite;
  if (!q || typeof q.id !== 'string' || !QUEST_KINDS.includes(q.kind) || !port(q.from) || !num(q.reward) || !num(q.got)) return false;
  if (q.kind === 'letter') return port(q.to) && num(q.time) && !!LETTERS[q.v];
  if (q.kind === 'smuggle') return port(q.to);
  if (q.kind === 'relief' || q.kind === 'plunder') return !!GOODS[q.good] && num(q.qty);
  if (q.kind === 'hunt') return typeof q.name === 'string';
  return q.kind === 'treasure' ? num(q.x) && num(q.y) : num(q.qty);
}
