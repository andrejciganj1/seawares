import { HARBOUR_R } from '../config.js';
import { clamp, angDiff, dist } from '../util.js';
import { ships, player, shipLen } from '../state.js';
import { isLand } from '../world/terrain.js';
import { hazardAhead } from '../world/hazards.js';
import { findPath } from '../world/nav.js';
import { ports, piratePorts, inHarbour } from '../world/ports.js';
import { recordDelivery } from '../world/growth.js';
import { payOrder } from './governor.js';
import { tryFire, hostile } from './combat.js';
import { newRoam, stepShip, planTrip } from './ships.js';
import { nearby } from './nearby.js';

function steerWithAvoidance(s, wantAngle, sailMax) {
  let avoid = 0, urgent = 0, slow = 1;
  const vx = Math.cos(s.a) * s.v, vy = Math.sin(s.a) * s.v;
  const ls = shipLen(s);
  for (const j of nearby(s.no)) {
    const o = ships[j];
    if (o.dead) continue;
    const dx = o.x - s.x, dy = o.y - s.y;
    if (dx > 190 || dx < -190 || dy > 190 || dy < -190) continue;
    const d = Math.hypot(dx, dy);
    const safeR = (ls + shipLen(o)) * 1.5;
    if (d > safeR * 2.4) continue;
    const rvx = Math.cos(o.a) * o.v - vx, rvy = Math.sin(o.a) * o.v - vy;
    const rv2 = rvx * rvx + rvy * rvy;
    const tCpa = rv2 > 1 ? clamp(-(dx * rvx + dy * rvy) / rv2, 0, 2.4) : 0;
    const cpaD = Math.hypot(dx + rvx * tCpa, dy + rvy * tCpa);
    if (cpaD >= safeR && d >= safeR * 1.15) continue;
    const b = Math.atan2(dy, dx), rel = angDiff(s.a, b);
    if (Math.abs(rel) > 2.0 && d > safeR * 0.85) continue;
    const w = clamp(Math.max((safeR - cpaD) / safeR, (safeR * 1.15 - d) / (safeR * 1.15)), 0, 1);
    // Maritime rule: head-on vessels both alter course to starboard (+1); otherwise turn away
    const dir = Math.abs(rel) < 0.32 ? 1 : (rel > 0 ? -1 : 1);
    avoid += dir * w * 1.65;
    if (w > urgent) urgent = w;
    if (d < safeR * 0.9 && Math.abs(rel) < 0.55) slow = Math.min(slow, 0.35);
  }
  const ashore = (a, d) => isLand(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d), shut = (a, d) => ashore(a, d) || (!(s.strayT > 0) && hazardAhead(s.x, s.y, a, d));
  let targetA = wantAngle;
  if (urgent > 0.05) {
    const cand = s.a + clamp(avoid, -1.45, 1.45);
    const candClear = !shut(cand, 65);
    if (candClear) targetA = s.a + angDiff(s.a, wantAngle) * (1 - urgent) + clamp(avoid, -1.45, 1.45) * urgent;
    else {
      const alt = s.a - clamp(avoid, -1.45, 1.45);
      if (!shut(alt, 65)) targetA = alt;
      else slow = Math.min(slow, 0.25);
    }
  }
  // Around rocks and piers by the clear heading closest to where it was going
  if (!(s.strayT > 0) && hazardAhead(s.x, s.y, s.a, 75)) {
    const way = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, 3.1].find(o => !shut(wantAngle + o, 75));
    if (way !== undefined) targetA = wantAngle + way;
    slow = Math.min(slow, 0.5);
  } else if (!(s.strayT > 0) && ashore(s.a, 75)) { // gentle land avoidance ahead
    const leftClear = !ashore(s.a - 1.1, 75), rightClear = !ashore(s.a + 1.1, 75);
    targetA = s.a + (leftClear && !rightClear ? -1.35 : 1.35);
    slow = Math.min(slow, 0.5);
  }
  const df = angDiff(s.a, targetA);
  const sail = (Math.abs(df) > 1 ? 0.45 : sailMax) * slow;
  return { turn: clamp(df * 3, -1, 1), sail };
}
/** A ship that gets nowhere for a while is given a new course, and follows it past the shore, rocks and piers around it, so that none is lost there for good. */
function watchProgress(s, dt) {
  s.strayT = Math.max(0, (s.strayT ?? 0) - dt);
  if (!s.mark || Math.hypot(s.x - s.mark.x, s.y - s.mark.y) > 70) s.mark = { x: s.x, y: s.y, t: 0 };
  else if ((s.mark.t += dt) > 15) { s.mark = null; s.strayT = 15; const e = s.path?.at(-1); if (e) { s.path = findPath(s.x, s.y, e.x, e.y) || s.path; s.pi = 0; } }
}
function followPath(s, dt, sailMax) {
  watchProgress(s, dt);
  const p = s.path[s.pi], lastPt = s.pi === s.path.length - 1;
  if (Math.hypot(p.x - s.x, p.y - s.y) < (lastPt ? 40 : 70)) { s.pi++; if (s.pi >= s.path.length) return true; }
  const q = s.path[s.pi];
  const want = Math.atan2(q.y - s.y, q.x - s.x);
  const st = steerWithAvoidance(s, want, sailMax);
  stepShip(s, dt, st.turn, st.sail);
  if (Math.abs(s.v) < 8) {
    s.stuckT += dt;
    if (s.stuckT > 4) { s.stuckT = 0; const e = s.path[s.path.length - 1]; s.path = findPath(s.x, s.y, e.x, e.y) || s.path; s.pi = 0; }
  } else s.stuckT = 0;
  return false;
}
export function updateTrader(s, dt) {
  if (s.enemyT > 0) { s.enemyT -= dt; if (s.enemy && !s.enemy.dead) tryFire(s, s.enemy); }
  if (s.state === 'docked') {
    stepShip(s, dt, 0, 0);
    s.timer -= dt;
    if (s.timer <= 0) planTrip(s);
  } else if (followPath(s, dt, 1)) {
    const p = ports[s.dest];
    s.cargo.forEach((q, g) => { p.stock[g] += q; if (q) { recordDelivery(p, g, q); if (s.ordered) payOrder(p, g, q); } });
    s.ordered = false;
    s.cargo.fill(0);
    s.port = s.dest; s.state = 'docked'; s.timer = 3 + Math.random() * 5; s.hp = s.maxHp; s.crew = s.maxCrew;
  }
}
function findTarget(s) {
  const range = s.kind === 'warden' ? 650 : 550;
  const strayed = s.lair && dist(s, s.lair) > 2200; // a named captain gives up on merchants and heads back
  let best = null, bd = range;
  for (const t of ships) {
    if (!hostile(s, t) || (strayed && t !== player)) continue;
    const d = dist(s, t);
    if (d < bd && !inHarbour(t)) { bd = d; best = t; }
  }
  return best;
}
export function updateFighter(s, dt) {
  s.scanT -= dt;
  if (s.scanT <= 0) {
    s.scanT = 0.5;
    if (s.state !== 'chase') { const t = findTarget(s); if (t) { s.state = 'chase'; s.target = t; s.chaseT = 0; s.stuckT = 0; } }
  }
  if (s.state === 'chase') {
    const t = s.target, d = dist(s, t);
    s.chaseT += dt;
    if (!hostile(s, t) || d > 900 || s.chaseT > 45 || inHarbour(t)) { newRoam(s); s.scanT = 2; return; }
    const b = Math.atan2(t.y - s.y, t.x - s.x);
    let want = b;
    if (d < 230) {
      const l = b + Math.PI / 2, r = b - Math.PI / 2;
      const side = Math.abs(angDiff(s.a, l)) < Math.abs(angDiff(s.a, r)) ? 1 : -1;
      want = b + side * (d < 130 ? 2.0 : Math.PI / 2);
    }
    const st = steerWithAvoidance(s, want, 1);
    stepShip(s, dt, st.turn, st.sail);
    if (Math.abs(s.v) < 12) { s.stuckT += dt; if (s.stuckT > 3) { newRoam(s); s.scanT = 6; s.stuckT = 0; return; } } else s.stuckT = 0;
    tryFire(s, t);
  } else if (followPath(s, dt, 0.8)) {
    if (s.kind === 'warden' || (s.kind === 'raider' && piratePorts.some(i => Math.hypot(ports[i].dx - s.x, ports[i].dy - s.y) < HARBOUR_R))) {
      s.hp = s.maxHp; s.crew = s.maxCrew;
    }
    newRoam(s);
  }
}
