import { WORLD, TAU, BALL_DMG, GOODS, HULLS, STAGES, NEEDS, FOOD_CAP, WATER_CAP } from '../config.js';
import { clamp } from '../util.js';
import { state, ships, balls, parts, crates, player, keys, shipLen } from '../state.js';
import { isLand, currentAt } from '../world/terrain.js';
import { ports, NP } from '../world/ports.js';
import { growTown, hasWork, runMarket } from '../world/growth.js';
import { audio } from '../audio.js';
import { ballCap, cargoUsed } from '../economy.js';
import { playerFire } from '../input.js';
import { revealChart } from '../render/chart.js';
import { updateTrader, updateFighter } from './ai.js';
import { updateBoats, hitBoat } from './fishing.js';
import { updateBatteries } from './battery.js';
import { runOffice } from './governor.js';
import { updateQuests } from './quests.js';
import { damage } from './combat.js';
import { updateMutiny } from './mutiny.js';
import { updateMorale, loseSailors, newCrew, drink, quench } from './morale.js';
import { resetShip, stepShip } from './ships.js';
import { updateStorms } from './storms.js';
import { nearby, tendNearby } from './nearby.js';
import { refreshPanel } from '../ui/port.js';
import { toast } from '../ui/toast.js';

let panelT = 0, gullT = 2.5;
function nearShore() {
  for (const r of [110, 210, 320]) {
    let sx = 0, hits = 0;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, x = player.x + Math.cos(a) * r, y = player.y + Math.sin(a) * r;
      if (x >= 0 && y >= 0 && x < WORLD && y < WORLD && isLand(x, y)) { sx += Math.cos(a); hits++; }
    }
    if (hits > 0) return { pan: clamp((sx / hits) * 0.85, -0.85, 0.85), closeness: 1 - (r - 110) / 340 };
  }
  return null;
}
/** What a port has started asking for on reaching its present stage. */
function newWishes(p) {
  const fresh = NEEDS.filter(n => n.stage === p.town.stage && p.wants.includes(n.g)).map(n => GOODS[n.g].n.toLowerCase());
  return fresh.length ? ` Its people now want ${fresh.join(' and ')}.` : '';
}
export function update(dt) {
  state.time += dt;
  state.windA += (Math.sin(state.time * 0.07) * 0.03 + Math.sin(state.time * 0.013 + 2) * 0.02) * dt;
  for (const p of ports) {
    runMarket(p, dt);
    const moved = growTown(p, dt);
    runOffice(p, dt);
    if (moved && p.visited) toast(`${p.name} has ${moved > 0 ? 'grown into' : 'declined to'} ${STAGES[p.town.stage].n === 'Outpost' ? 'an' : 'a'} ${STAGES[p.town.stage].n}.${moved > 0 ? newWishes(p) : ''}`);
    const fed = clamp((p.stock[0] + p.stock[2]) / 120, 0.25, 1.4);
    p.crewAvail = Math.min(p.maxCrewPool, p.crewAvail + 0.03 * p.size * (hasWork(p, 'theatre') ? 2 : 1) * fed * dt);
  }
  state.notoriety = Math.max(0, state.notoriety - 0.6 * dt);
  state.harbourWarnT -= dt;
  state.lowProvWarnT -= dt;
  state.ammoWarnT -= dt;
  state.squallWarnT -= dt;
  updateStorms(dt);
  updateMorale(dt);
  updateMutiny(dt);

  // player
  if (player.dead) {
    state.spyglass = false; state.anchored = false; state.anchorT = 0;
    state.deathT -= dt;
    if (state.deathT <= 0) { state.gold = Math.floor(state.gold * 0.7); state.notoriety = 0; state.sailLevel = 0; state.food = FOOD_CAP; state.water = WATER_CAP; state.ammo = 20; state.starveT = 0; newCrew(); resetShip(player); toast(`Washed ashore at ${ports[state.lastPort].name}. You lost your cargo and some gold.`); }
  } else if (state.docked >= 0) {
    stepShip(player, dt, 0, 0);
    panelT -= dt; if (panelT <= 0) { panelT = 0.5; refreshPanel(); }
  } else {
    if (state.anchorT > 0) {
      state.anchorT -= dt;
      if (state.anchorT <= 0) {
        state.anchorT = 0;
        state.anchored = state.anchorTarget;
        toast(state.anchored ? 'Anchor dropped.' : 'Anchor weighed.');
      }
    }
    if (state.spyglass) {
      const pan = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
      state.spyAngle = (state.spyAngle + pan * 1.15 * dt + TAU) % TAU;
      stepShip(player, dt, 0, state.sailLevel / 2);
    } else {
      const turn = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
      stepShip(player, dt, turn, state.sailLevel / 2);
      if (keys.q || keys[' ']) playerFire(-1);
      if (keys.e || keys[' ']) playerFire(1);
    }
    // Full-sail hull strain deep inside a storm core
    if (state.playerStorm > 0.65 && player.sailNow > 0.78 && !state.anchored) {
      if (state.squallWarnT <= 0) { state.squallWarnT = 10; toast('Heavy squall! Reef sails to half or furled!'); }
      state.squallT += dt;
      if (state.squallT >= 2.8) { state.squallT = 0; damage(player, null, 2); }
    } else state.squallT = 0;
    // Crew consumes food & water while at sea
    const mouths = player.crew * Math.min(3, HULLS.sloop.crew / HULLS[state.ship].crew); // bigger ships carry bigger barrels, and a few sailors eat little
    state.food = Math.max(0, state.food - mouths * 0.010 * dt);
    quench(mouths * 0.014 * dt);
    if ((state.food < FOOD_CAP * 0.15 || drink() < WATER_CAP * 0.15) && state.lowProvWarnT <= 0) {
      state.lowProvWarnT = 25;
      toast(drink() < state.food ? 'Fresh water is running low!' : 'Food rations are running low!');
    }
    if (state.food <= 0 || drink() <= 0) {
      state.starveT += dt;
      if (state.starveT >= 12) {
        state.starveT = 0;
        if (player.crew > 1) {
          const m = loseSailors(1), who = m ? `Your ${m.role} ${m.name}` : 'A crewman';
          toast(drink() <= 0 ? `${who} succumbed to thirst! Reach a port!` : `${who} starved! Reach a port!`);
        }
      }
    } else state.starveT = 0;
  }
  if (!player.dead && Math.hypot(player.x - state.lastRevealX, player.y - state.lastRevealY) > 90) {
    state.lastRevealX = player.x; state.lastRevealY = player.y;
    revealChart(player.x, player.y, 760);
  }
  state.nearPort = -1;
  if (!player.dead) for (let i = 0; i < NP; i++) if (Math.hypot(ports[i].dx - player.x, ports[i].dy - player.y) < 170) state.nearPort = i;

  // AI ships
  tendNearby();
  for (const s of ships) {
    if (s === player) continue;
    if (s.dead) { s.respawn -= dt; if (s.respawn <= 0) resetShip(s); continue; }
    if (s.kind === 'trader') updateTrader(s, dt); else updateFighter(s, dt);
  }

  updateBoats(dt);
  updateBatteries(dt);
  updateQuests();

  // ship-to-ship collisions
  for (let i = 0; i < ships.length; i++) {
    const a = ships[i];
    if (a.dead || a.state === 'docked' || (a === player && state.docked >= 0)) continue;
    const la = shipLen(a);
    for (const j of nearby(i)) {
      if (j < i) continue; // that pair has had its turn
      const b = ships[j];
      if (b.dead || b.state === 'docked' || (b === player && state.docked >= 0)) continue;
      const lb = shipLen(b), minD = (la + lb) * 0.62;
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d, push = (minD - d) * 0.52;
      if (!isLand(a.x - nx * push, a.y - ny * push)) { a.x -= nx * push; a.y -= ny * push; }
      if (!isLand(b.x + nx * push, b.y + ny * push)) { b.x += nx * push; b.y += ny * push; }
      const rvx = Math.cos(a.a) * a.v - Math.cos(b.a) * b.v, rvy = Math.sin(a.a) * a.v - Math.sin(b.a) * b.v;
      const impact = Math.max(Math.abs(rvx * nx + rvy * ny), Math.max(Math.abs(a.v), Math.abs(b.v)) * 0.5);
      // Whoever was sailing into the other is to blame. Raiders are fair game either way, so sinking one always counts.
      const aDrive = (Math.cos(a.a) * nx + Math.sin(a.a) * ny) * a.v, bDrive = -(Math.cos(b.a) * nx + Math.sin(b.a) * ny) * b.v;
      const byB = bDrive >= aDrive || a.kind === 'raider' ? b : null, byA = aDrive >= bDrive || b.kind === 'raider' ? a : null;
      a.v *= 0.55; b.v *= 0.55;
      if (impact > 6) {
        if (a.bumpT <= 0) { a.bumpT = 0.55; damage(a, byB, Math.max(2, Math.round(impact * 0.14 * (lb / la)))); }
        if (!b.dead && b.bumpT <= 0) { b.bumpT = 0.55; damage(b, byA, Math.max(2, Math.round(impact * 0.14 * (la / lb)))); }
      }
    }
  }

  // cannonballs
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let gone = b.life <= 0 || (!b.lob && isLand(b.x, b.y));
    if (!gone) for (const s of ships) {
      if (s === b.owner || s.dead || (b.lob && s.kind !== 'raider')) continue;
      const dx = s.x - b.x, dy = s.y - b.y;
      if (dx * dx + dy * dy < 240) { damage(s, b.owner, BALL_DMG); gone = true; break; }
    }
    if (!gone && !b.lob) {
      const boat = hitBoat(b.x, b.y, b.owner);
      if (boat) {
        gone = true;
        audio.hit(boat.x, boat.y, false);
        for (let k = 0; k < 8; k++) parts.push({ x: boat.x, y: boat.y, vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, life: 0.8, max: 0.8, r: 3, col: '150,100,60' });
      }
    }
    if (gone) {
      if (b.life <= 0) {
        parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.4, max: 0.4, r: 6, col: '200,230,255' });
        audio.splash(b.x, b.y);
      }
      balls.splice(i, 1);
    }
  }
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.life <= 0) parts.splice(i, 1); }

  // floating crates
  for (let i = crates.length - 1; i >= 0; i--) {
    const c = crates[i];
    c.life -= dt;
    const cur = currentAt(c.x, c.y);
    const cx = c.x + cur.x * dt * 0.85, cy = c.y + cur.y * dt * 0.85;
    if (!isLand(cx, cy)) { c.x = cx; c.y = cy; }
    if (!player.dead && Math.hypot(c.x - player.x, c.y - player.y) < 30) {
      if (c.good === -1) { state.gold += c.qty; toast(`Salvaged ${c.qty} gold`); audio.salvage(true); c.qty = 0; }
      else if (c.good === -2) {
        const take = Math.min(c.qty, ballCap() - state.ammo);
        if (take > 0) { state.ammo += take; c.qty -= take; toast(`Salvaged ${take} cannonballs`); audio.salvage(false); }
      } else {
        const take = Math.min(c.qty, state.hold - cargoUsed());
        if (take > 0) { player.cargo[c.good] += take; c.qty -= take; toast(`Salvaged ${take} ${GOODS[c.good].n}`); audio.salvage(false); }
      }
    }
    if (c.life <= 0 || c.qty <= 0) crates.splice(i, 1);
  }

  audio.updateAmbient(player.v, state.docked >= 0, state.playerStorm);
  gullT -= dt;
  if (gullT <= 0) {
    const sh = !player.dead && state.playerStorm < 0.35 ? nearShore() : null;
    if (sh) { audio.gull(sh.pan, sh.closeness); gullT = 4.5 + Math.random() * 6.5; }
    else gullT = 1.5;
  }
}
