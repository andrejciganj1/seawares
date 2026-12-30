import { WORLD, TAU, N_TRADERS, N_RAIDERS, N_WARDENS, G, KIND, RECIPES } from '../config.js';
import { clamp, angDiff } from '../util.js';
import { rnd } from '../random.js';
import { ships, state, player, setPlayer, storms, shipLen } from '../state.js';
import { isLand, currentAt } from '../world/terrain.js';
import { hullOn, roomAt } from '../world/hazards.js';
import { pointFree, findPath } from '../world/nav.js';
import { ports, lawfulPorts, piratePorts, route, inHarbour } from '../world/ports.js';
import { supply, appeal, recordTrade, settleTrade } from '../world/growth.js';
import { fitOut } from '../trade.js';
import { price } from '../economy.js';
import { revealChart } from '../render/chart.js';
import { damage } from './combat.js';
import { launchBoats } from './fishing.js';
import { patrols, orderFor } from './governor.js';
import { speedFactor, fitHands } from './morale.js';
import { stormAt } from './storms.js';
import { shipsMoved } from './nearby.js';
import { toast } from '../ui/toast.js';

const HARD = { rocks: 0.24, pier: 0.16 }; // damage for each unit of speed; a beach does 0.16

export function crewFactor(s) {
  const half = s.maxCrew * 0.5;
  return fitHands(s) >= half ? 1 : 0.42 + 0.58 * (fitHands(s) / half);
}

function findClearBerth(cx, cy, self, minSep = 56) {
  const ok = (x, y) => {
    if (isLand(x, y) || isLand(x + 22, y) || isLand(x - 22, y) || isLand(x, y + 22) || isLand(x, y - 22) || !roomAt(x, y)) return false;
    for (const o of ships) {
      if (o === self || o.dead) continue;
      if (Math.hypot(o.x - x, o.y - y) < minSep) return false;
    }
    return true;
  };
  if (ok(cx, cy)) return { x: cx, y: cy };
  for (let r = 45; r <= 240; r += 32) {
    const start = Math.random() * TAU;
    for (let k = 0; k < 12; k++) {
      const a = start + (k / 12) * TAU, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (ok(x, y)) return { x, y };
    }
  }
  return { x: cx, y: cy };
}
function mkShip(kind, initial = false) {
  const s = { no: ships.length, kind, port: -1, dest: -1, x: 0, y: 0, a: 0, v: 0, sailNow: 0, cargo: new Array(G).fill(0), wake: [], wakeT: 0, off: { x: (Math.random() - 0.5) * 120, y: (Math.random() - 0.5) * 120 } };
  resetShip(s, initial);
  ships.push(s);
  return s;
}
export function resetShip(s, initial = false) {
  shipsMoved();
  const k = KIND[s.kind];
  Object.assign(s, { hp: k.hp, maxHp: k.hp, cannons: k.cannons, speed: k.speed, crew: k.crew, maxCrew: k.crew, rl: 0, rr: 0, v: 0, dead: false, respawn: 0, bumpT: 0, backT: 0, strayT: 0, mark: null,
    path: null, pi: 0, state: 'roam', timer: 0, target: null, enemy: null, enemyT: 0, scanT: Math.random() * 0.5, stuckT: 0, chaseT: 0, captain: null, lair: null, ordered: false });
  s.cargo.fill(0); s.wake.length = 0; s.a = Math.random() * TAU;
  if (s.kind === 'player') {
    if (player) { fitOut(); s.hp = s.maxHp; s.crew = s.maxCrew; } // at the very start the ship is as KIND says
    const p = ports[state.lastPort], b = findClearBerth(p.dx, p.dy, s, 60);
    s.x = b.x; s.y = b.y; s.a = Math.atan2(p.dy - p.y, p.dx - p.x);
  } else if (s.kind === 'trader') {
    s.port = lawfulPorts[Math.floor(Math.random() * lawfulPorts.length)];
    if (initial && Math.random() < 0.78) {
      // Start most traders already sailing along their trade routes
      planTrip(s);
      if (s.path && s.path.length >= 2) {
        const idx = Math.floor(Math.random() * (s.path.length - 1));
        const p0 = idx === 0 ? { x: ports[s.port].dx, y: ports[s.port].dy } : s.path[idx - 1];
        const p1 = s.path[idx], t = 0.2 + Math.random() * 0.65;
        const bx = p0.x + (p1.x - p0.x) * t, by = p0.y + (p1.y - p0.y) * t;
        const b = findClearBerth(bx, by, s, 64);
        s.x = b.x; s.y = b.y; s.pi = idx; s.a = Math.atan2(p1.y - p0.y, p1.x - p0.x); s.v = s.speed * 0.7; s.sailNow = 1;
        return;
      }
    }
    const p = ports[s.port], b = findClearBerth(p.dx + s.off.x, p.dy + s.off.y, s, 60);
    s.x = b.x; s.y = b.y; s.state = 'docked'; s.timer = 1 + Math.random() * 10;
  } else if (s.kind === 'warden') {
    const lp = lawfulPorts.length > 1 && initial ? lawfulPorts.slice(1) : lawfulPorts;
    const pi = lp[Math.floor(Math.random() * lp.length)];
    const p = ports[pi], b = findClearBerth(p.dx + s.off.x, p.dy + s.off.y, s, 64);
    s.x = b.x; s.y = b.y;
    newRoam(s);
  } else {
    if (Math.random() < 0.4) { s.cannons = 6; s.hp = s.maxHp = 90; }
    if (!initial && piratePorts.length) {
      const cp = ports[piratePorts[Math.floor(Math.random() * piratePorts.length)]];
      const b = findClearBerth(cp.dx, cp.dy, s, 64);
      s.x = b.x; s.y = b.y;
    } else {
      for (let i = 0; i < 200; i++) {
        const x = Math.random() * WORLD, y = Math.random() * WORLD;
        if (pointFree(x, y) && !inHarbour({ x, y }) && (!player || Math.hypot(x - player.x, y - player.y) > 1500)) { s.x = x; s.y = y; break; }
      }
    }
    newRoam(s);
  }
}
export function newRoam(s) {
  let tx, ty;
  if (s.lair) { // a named captain keeps to the same waters, so they can be found
    tx = s.lair.x; ty = s.lair.y;
    for (let i = 0; i < 50; i++) { const x = s.lair.x + (Math.random() - 0.5) * 1800, y = s.lair.y + (Math.random() - 0.5) * 1800; if (pointFree(x, y)) { tx = x; ty = y; break; } }
  } else if (s.kind === 'warden' && patrols(s)) { // two of them keep to the waters of a port whose governor pays for it
    const p = patrols(s); tx = p.dx; ty = p.dy;
    for (let i = 0; i < 50; i++) { const a = Math.random() * TAU, d = 400 + Math.random() * 1300, x = p.dx + Math.cos(a) * d, y = p.dy + Math.sin(a) * d; if (pointFree(x, y)) { tx = x; ty = y; break; } }
  } else if (s.kind === 'warden') {
    const p = ports[lawfulPorts[Math.floor(Math.random() * lawfulPorts.length)]]; tx = p.dx; ty = p.dy;
  } else if (s.kind === 'raider' && piratePorts.length && (s.hp < s.maxHp * 0.65 || Math.random() < 0.3)) {
    const p = ports[piratePorts[Math.floor(Math.random() * piratePorts.length)]]; tx = p.dx; ty = p.dy;
  } else {
    tx = s.x; ty = s.y;
    for (let i = 0; i < 50; i++) { const x = Math.random() * WORLD, y = Math.random() * WORLD; if (pointFree(x, y)) { tx = x; ty = y; break; } }
  }
  s.path = findPath(s.x, s.y, tx, ty) || [{ x: s.x, y: s.y }];
  s.pi = 0; s.state = 'roam'; s.target = null;
}
export function newWorld() {
  launchBoats();
  state.windA = rnd() * TAU;
  setPlayer(mkShip('player', true));
  ports[0].visited = true;
  revealChart(player.x, player.y, 1300);
  for (let i = 0; i < N_TRADERS; i++) mkShip('trader', true);
  for (let i = 0; i < N_RAIDERS; i++) mkShip('raider', true);
  for (let i = 0; i < N_WARDENS; i++) mkShip('warden', true);
  for (const p of ports) settleTrade(p.town); // the whole fleet setting out at once is not a boom
  for (let i = 0; i < 7; i++) {
    const r = 1150 + rnd() * 520;
    let x = r + rnd() * (WORLD - 2 * r), y = r + rnd() * (WORLD - 2 * r);
    if (i === 0 && player) {
      const a = rnd() * TAU, d = 2400 + rnd() * 1100;
      x = clamp(player.x + Math.cos(a) * d, r, WORLD - r);
      y = clamp(player.y + Math.sin(a) * d, r, WORLD - r);
    }
    const va = rnd() * TAU, vs = 14 + rnd() * 12;
    storms.push({ x, y, r, vx: Math.cos(va) * vs, vy: Math.sin(va) * vs, phase: rnd() * TAU, nextFlash: 2 + rnd() * 6, flash: 0 });
  }
}

export function stepShip(s, dt, turn, sail) {
  const isAnchored = s === player && (state.anchored || (state.anchorT > 0 && state.anchorTarget));
  const targetSail = isAnchored ? 0 : sail;
  const sailRate = 1.6 * crewFactor(s);
  s.sailNow += clamp(targetSail - s.sailNow, -sailRate * dt, sailRate * dt);
  const stInt = stormAt(s.x, s.y);
  const cosW = Math.cos(angDiff(s.a, state.windA));
  const wf = (0.38 + 0.62 * (0.5 + 0.5 * cosW)) * (1 + stInt * (0.65 * cosW + 0.18));
  if (isAnchored) s.v += clamp(-s.v, -95 * dt, 95 * dt);
  else if (s.backT > 0) { s.backT -= dt; s.v += clamp(-16 - s.v, -50 * dt, 35 * dt); } // backing off what it ran into
  else s.v += clamp(s.speed * speedFactor(s) * wf * s.sailNow - s.v, -50 * dt, 35 * dt);
  const chop = stInt > 0 && !isAnchored ? Math.sin(state.time * 2.4 + s.x * 0.015) * stInt * 0.36 : 0;
  s.a += (turn * 1.5 * (isAnchored ? 0 : (0.35 + 0.65 * Math.min(1, Math.abs(s.v) / 50))) + chop) * dt;
  const c = Math.cos(s.a), sn = Math.sin(s.a);
  const nx = s.x + c * s.v * dt, ny = s.y + sn * s.v * dt;
  if (isLand(nx, ny) || isLand(nx + c * 11, ny + sn * 11)) {
    const spd = Math.abs(s.v);
    s.v = -spd * 0.4;
    if (spd > 8 && s.bumpT <= 0) { s.bumpT = 0.55; damage(s, null, Math.max(2, Math.round(spd * 0.16))); }
  } else {
    // Rocks and piers stop a hull that sails further into them; one that already touches can always back out
    const on = s.strayT > 0 ? null : hullOn(nx, ny, s.a, shipLen(s));
    if (on && on.deep > (hullOn(s.x, s.y, s.a, shipLen(s))?.deep ?? 0)) {
      const spd = Math.abs(s.v);
      s.v *= -0.4; if (s !== player) s.backT = 2.2;
      if (spd > 8 && s.bumpT <= 0) {
        s.bumpT = 0.55;
        if (s === player) toast(on.what === 'rocks' ? 'You struck the rocks!' : 'You ran into the pier!');
        damage(s, null, Math.max(2, Math.round(spd * HARD[on.what])));
      }
    } else { s.x = nx; s.y = ny; }
  }
  if (!((s === player && (state.docked >= 0 || state.anchored)) || s.state === 'docked')) {
    const cur = currentAt(s.x, s.y);
    const wx = Math.cos(state.windA) * stInt * 24, wy = Math.sin(state.windA) * stInt * 24;
    const cx = s.x + (cur.x + wx) * dt, cy = s.y + (cur.y + wy) * dt;
    const on = s.strayT > 0 ? null : hullOn(cx, cy, s.a, shipLen(s));
    if (!isLand(cx, cy) && !isLand(cx + c * 10, cy + sn * 10) && !(on && on.deep > (hullOn(s.x, s.y, s.a, shipLen(s))?.deep ?? 0))) { s.x = cx; s.y = cy; }
  }
  s.rl = Math.max(0, s.rl - dt); s.rr = Math.max(0, s.rr - dt);
  s.bumpT = Math.max(0, s.bumpT - dt);
  s.wakeT -= dt;
  if (s.wakeT <= 0 && Math.abs(s.v) > 15) { s.wakeT = 0.12; s.wake.push(s.x - c * 10, s.y - sn * 10); if (s.wake.length > 26) s.wake.splice(0, 2); }
  else if (Math.abs(s.v) <= 15 && s.wake.length && s.wakeT <= 0) { s.wakeT = 0.12; s.wake.splice(0, 2); }
}
const CONTRACT = 0.5; // share of merchants leaving a producer of ingredients who work for a workshop that needs them
/** A workshop short of something port `p` makes, and what: they are supplied by contract, as cheap goods would lose out to luxuries. */
function contract(p) {
  if (Math.random() >= CONTRACT) return null;
  let found = null, need = 0.1;
  for (const g in RECIPES) for (const i in RECIPES[g]) if (p.produces.includes(+i) && p.stock[i] > 20) for (const d of lawfulPorts) {
    const dp = ports[d], want = dp.produces.includes(+g) && dp !== p ? (1 - Math.min(1, dp.stock[i] / 60)) * (0.6 + Math.random() * 0.4) : 0;
    if (want > need) { need = want; found = { d, g: +i }; }
  }
  return found;
}
export function planTrip(s) {
  const p = ports[s.port], order = orderFor(p), job = order ?? contract(p);
  s.ordered = !!order;
  let best = -1, bestG = -1, bestD = -1;
  if (job) { best = 1; bestG = job.g; bestD = job.d; }
  else for (let k = 0; k < 6; k++) {
    const d = lawfulPorts[Math.floor(Math.random() * lawfulPorts.length)];
    if (d === s.port) continue;
    const dp = ports[d], len = Math.hypot(dp.dx - p.dx, dp.dy - p.dy);
    for (let g = 0; g < G; g++) {
      const score = (price(dp, g) - price(p, g)) * Math.min(30, p.stock[g] * 0.3) / (len + 800) * appeal(dp.town);
      if (score > best) { best = score; bestG = g; bestD = d; }
    }
  }
  if (bestD < 0) {
    const others = lawfulPorts.filter(i => i !== s.port);
    bestD = others.length ? others[Math.floor(Math.random() * others.length)] : s.port;
  }
  else if (best > 0) {
    const q = Math.floor(Math.min(30, p.stock[bestG] * 0.3));
    p.stock[bestG] -= q; s.cargo[bestG] = q; recordTrade(p, q);
  }
  s.dest = bestD;
  s.path = route(s.port, bestD).slice();
  const e = s.path[s.path.length - 1];
  s.path[s.path.length - 1] = findClearBerth(e.x + s.off.x, e.y + s.off.y, s, 56);
  s.pi = 0; s.state = 'sailing';
}
