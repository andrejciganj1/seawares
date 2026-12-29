import { RELOAD, BALL_V, BALL_LIFE, G, HULLS } from '../config.js';
import { clamp, angDiff, dist } from '../util.js';
import { balls, parts, crates, state, player, shipLen } from '../state.js';
import { audio } from '../audio.js';
import { ports } from '../world/ports.js';
import { recordRaid, recordRaiderSunk } from '../world/growth.js';
import { smuggling } from '../economy.js';
import { crewFactor } from './ships.js';
import { gunFactor, loseSailors, cheer, tire, CHEER, TOIL } from './morale.js';
import { betray } from './governor.js';
import { shipSunk, loseCarried } from './quests.js';
import { toast } from '../ui/toast.js';

export function fire(s, side) {
  const key = side < 0 ? 'rl' : 'rr';
  if (s[key] > 0) return false;
  if (!s.cannons) {
    if (s === player && state.ammoWarnT <= 0) { toast('This boat has no guns.'); state.ammoWarnT = 3; }
    return false;
  }
  let n = Math.max(1, s.cannons >> 1);
  if (s === player) {
    if (state.ammo <= 0) {
      if (state.ammoWarnT <= 0) { toast('Out of cannonballs! Restock at a Shipyard.'); audio.warn(); state.ammoWarnT = 2; }
      return false;
    }
    n = Math.min(n, state.ammo);
    state.ammo -= n;
    tire(TOIL.volley);
    if (state.ammo > 0 && state.ammo <= 6 && state.ammoWarnT <= 0) { toast(`Low on cannonballs (${state.ammo} left)!`); state.ammoWarnT = 6; }
  }
  s[key] = RELOAD / (crewFactor(s) * gunFactor(s));
  const dir = s.a + side * Math.PI / 2;
  const c = Math.cos(s.a), sn = Math.sin(s.a);
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * Math.min(7, shipLen(s) * 2 / n), d = dir + (Math.random() - 0.5) * 0.14;
    const x = s.x + c * off + Math.cos(dir) * 9, y = s.y + sn * off + Math.sin(dir) * 9;
    balls.push({ x, y, vx: Math.cos(d) * BALL_V + c * s.v * 0.5, vy: Math.sin(d) * BALL_V + sn * s.v * 0.5, life: BALL_LIFE, owner: s });
    parts.push({ x, y, vx: Math.cos(d) * 30, vy: Math.sin(d) * 30, life: 0.6, max: 0.6, r: 5, col: '230,230,230' });
  }
  audio.cannon(s.x, s.y, n);
  return true;
}
export function tryFire(s, t) {
  if (dist(s, t) > 340) return;
  const b = Math.atan2(t.y - s.y, t.x - s.x);
  if (Math.abs(angDiff(s.a - Math.PI / 2, b)) < 0.3) fire(s, -1);
  if (Math.abs(angDiff(s.a + Math.PI / 2, b)) < 0.3) fire(s, 1);
}
export function hostile(a, b) {
  if (a === b || b.dead) return false;
  if (a.kind === 'raider') return b.kind !== 'raider' && !(b === player && HULLS[state.ship].open); // a small boat is not worth the trouble
  // Wardens leave a named captain to whoever took the bounty
  if (a.kind === 'warden') return (b.kind === 'raider' && !b.captain) || (b === player && (state.notoriety >= 40 || smuggling()));
  if (a.kind === 'trader') return a.enemy === b && a.enemyT > 0;
  return false;
}
export function damage(v, owner, amt) {
  if (v === player && state.docked >= 0) return;
  v.hp -= amt;
  if (v === player && owner) tire(TOIL.hit);
  if (v.kind === 'trader' && owner) { v.enemy = owner; v.enemyT = 20; }
  if (owner === player) {
    if (v.kind === 'trader') state.notoriety = Math.min(100, state.notoriety + 6);
    if (v.kind === 'warden') state.notoriety = Math.min(100, Math.max(40, state.notoriety + 10));
  }
  for (let i = 0; i < 4; i++) parts.push({ x: v.x, y: v.y, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90, life: 0.5, max: 0.5, r: 3, col: '150,100,60' });
  audio.hit(v.x, v.y, v === player);
  if (v.hp > 0 && v.crew > 1) {
    const pLoss = clamp((amt / v.maxHp) * 2.4, 0.12, 0.78);
    if (Math.random() < pLoss) {
      const lost = Math.min(v.crew - 1, amt > v.maxHp * 0.2 ? 2 : 1);
      if (v === player) {
        const m = loseSailors(lost);
        toast(`${lost > 1 ? `${lost} crewmen` : '1 crewman'} lost!${m ? ` Your ${m.role} ${m.name} is gone.` : ''}`);
      } else v.crew -= lost;
    }
  }
  if (v.hp <= 0) sink(v, owner);
}
const PATROL_R = 3200; // sinking a raider this close to a port counts as protecting it
function affectPorts(v, owner) {
  if (v.kind === 'trader' && (owner === player || owner?.kind === 'raider')) {
    if (v.state === 'docked') return recordRaid(ports[v.port]);
    if (v.dest >= 0) recordRaid(ports[v.dest]);      // the cargo never arrives
    if (v.port >= 0) recordRaid(ports[v.port], 0.5); // and the port that sent it is out of pocket
  } else if (v.kind === 'raider' && owner) {
    const near = ports.filter(p => !p.pirate).sort((a, b) => dist(a, v) - dist(b, v))[0];
    if (near && dist(near, v) < PATROL_R) recordRaiderSunk(near);
  }
}
function sink(v, owner) {
  affectPorts(v, owner);
  const lostPost = owner === player && v.kind === 'trader' && betray(v);
  v.dead = true;
  audio.sink(v.x, v.y, v === player);
  for (let i = 0; i < 18; i++) parts.push({ x: v.x, y: v.y, vx: (Math.random() - 0.5) * 140, vy: (Math.random() - 0.5) * 140, life: 1.2, max: 1.2, r: 6, col: i % 2 ? '255,170,60' : '80,70,60' });
  const drop = (good, qty) => { if (qty > 0) crates.push({ x: v.x + (Math.random() - 0.5) * 50, y: v.y + (Math.random() - 0.5) * 50, good, qty, life: 120 }); };
  if (v === player) { state.deathT = 3.5; const lost = loseCarried(); toast(`Your ship was sunk!${lost.length ? ` Lost with it: ${lost.join(', ')}.` : ''}`); return; }
  v.cargo.forEach((q, g) => drop(g, Math.floor(q * 0.6)));
  if (v.kind === 'raider') { drop(-1, 30 + Math.floor(Math.random() * 70)); drop(-2, 6 + Math.floor(Math.random() * 10)); drop(Math.floor(Math.random() * G), 4 + Math.floor(Math.random() * 10)); v.respawn = 30; }
  else if (v.kind === 'trader') v.respawn = 20;
  else { drop(-2, 10 + Math.floor(Math.random() * 12)); v.respawn = 45; }
  if (owner === player) {
    cheer(CHEER[v.kind]);
    if (v.kind === 'raider') { const b = 80 + Math.floor(Math.random() * 80); state.gold += b; state.notoriety = Math.max(0, state.notoriety - 15); toast(`Raider sunk! Bounty: ${b} gold`); }
    else { state.notoriety = Math.min(100, state.notoriety + 30); toast(v.kind === 'trader' ? lostPost ? `You sank a merchant trading with ${lostPost.name}. You are no longer its governor.` : 'You sank a merchant. The wardens will hear of it.' : 'You sank a warden ship!'); }
  }
  shipSunk(v, owner);
}
