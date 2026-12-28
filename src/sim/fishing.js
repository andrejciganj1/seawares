// Small fishing boats working the shallows around each port. They need no path finding: every fishing ground is
// chosen so that it can be reached from the quay in a straight line.
import { TAU, FISHER_SPEED } from '../config.js';
import { angDiff, clamp } from '../util.js';
import { boats, ships, player, state } from '../state.js';
import { ports } from '../world/ports.js';
import { sampleHf } from '../world/terrain.js';
import { boatsFor, recordCatch, recordRaid } from '../world/growth.js';
import { toast } from '../ui/toast.js';

const FLEE_R = 380, GROUNDS = 14, BERTHS = 6, REBUILD = 70;
const wet = (x, y) => sampleHf(x, y) < 0.15;
function clearWater(a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8);
  for (let i = 0; i <= n; i++) if (!wet(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
  return true;
}
/** Where a port's boats tie up and where they fish. */
function survey(p) {
  const a = Math.atan2(p.dy - p.y, p.dx - p.x), berths = [], grounds = [];
  for (let i = 0; i < BERTHS; i++) {
    const out = 52 + (i % 3) * 15, side = (i % 2 ? 1 : -1) * (24 + (i >> 1) * 6);
    const b = { x: p.x + Math.cos(a) * out - Math.sin(a) * side, y: p.y + Math.sin(a) * out + Math.cos(a) * side };
    berths.push(wet(b.x, b.y) ? b : { x: p.dx, y: p.dy });
  }
  for (let t = 0; t < 400 && grounds.length < GROUNDS; t++) {
    const b = a + (Math.random() - 0.5) * 2.8, d = 190 + Math.random() * 420, g = { x: p.x + Math.cos(b) * d, y: p.y + Math.sin(b) * d };
    if (wet(g.x, g.y) && berths.every(q => clearWater(q, g))) grounds.push(g);
  }
  return { berths, grounds };
}

export function launchBoats() {
  boats.length = 0;
  for (const p of ports) {
    if (p.pirate) continue;
    const { berths, grounds } = survey(p);
    if (!grounds.length) continue;
    berths.forEach((berth, i) => {
      const spot = grounds[Math.floor(Math.random() * grounds.length)], f = Math.random(), a = Math.atan2(spot.y - berth.y, spot.x - berth.x);
      // Begin at any point of a trip so the harbour is busy from the first moment
      boats.push({ port: p, i, v: Math.floor(Math.random() * 3), berth, grounds, spot, a, vx: 0, vy: 0, ...(f < 0.4 ? { state: 'fish', ...spot } : { state: f < 0.7 ? 'out' : 'home', x: berth.x + (spot.x - berth.x) * f, y: berth.y + (spot.y - berth.y) * f }),
        timer: Math.random() * 40, sunk: 0, laden: f > 0.7 });
    });
  }
}
const idle = b => b.i >= boatsFor(b.port.town.dev); // this port is too small to keep the boat busy
export const afloat = b => b.sunk <= 0 && !(b.state === 'moored' && idle(b));

function sail(b, to, dt) {
  let want = Math.atan2(to.y - b.y, to.x - b.x), speed = FISHER_SPEED * (b.scared ? 1.35 : 1);
  for (const s of ships) { // give way to anything bigger
    const dx = s.x - b.x, dy = s.y - b.y;
    if (s.dead || Math.abs(dx) > 60 || Math.abs(dy) > 60) continue;
    const off = angDiff(Math.atan2(dy, dx), want);
    if (Math.abs(off) < 1.3 && Math.hypot(dx, dy) < 60) want += (off >= 0 ? 1 : -1) * 0.9;
  }
  b.a += clamp(angDiff(b.a, want), -1.6 * dt, 1.6 * dt);
  const slow = Math.max(0.25, Math.cos(angDiff(b.a, want)));
  b.vx = Math.cos(b.a) * speed * slow; b.vy = Math.sin(b.a) * speed * slow;
  if (wet(b.x + b.vx * dt, b.y + b.vy * dt)) { b.x += b.vx * dt; b.y += b.vy * dt; }
  else { // nudged ashore: turn straight for the target, which is always across open water
    b.a = Math.atan2(to.y - b.y, to.x - b.x); b.vx = b.vy = 0; b.x += Math.cos(b.a) * speed * dt; b.y += Math.sin(b.a) * speed * dt;
  }
  return Math.hypot(to.x - b.x, to.y - b.y) < 9;
}

let watch = 0;
export function updateBoats(dt) {
  watch -= dt;
  const look = watch <= 0;
  if (look) watch = 0.5;
  const raiders = look ? ships.filter(s => s.kind === 'raider' && !s.dead) : null;
  for (const b of boats) {
    if (b.sunk > 0) {
      b.sunk -= dt;
      if (b.sunk <= 0) Object.assign(b, { state: 'moored', timer: 5, x: b.berth.x, y: b.berth.y, laden: false });
      continue;
    }
    if (look) b.scared = raiders.some(s => Math.hypot(s.x - b.x, s.y - b.y) < FLEE_R);
    if (b.scared && (b.state === 'out' || b.state === 'fish')) b.state = 'home'; // run for the harbour, nets or no nets
    if (b.state === 'moored') {
      b.vx = b.vy = 0;
      b.timer -= dt;
      if (b.timer > 0 || b.scared || idle(b)) continue;
      b.spot = b.grounds[Math.floor(Math.random() * b.grounds.length)]; b.state = 'out';
    } else if (b.state === 'out') {
      if (sail(b, b.spot, dt)) { b.state = 'fish'; b.timer = 22 + Math.random() * 26; }
    } else if (b.state === 'fish') {
      b.vx = Math.cos(b.a) * 2.2; b.vy = Math.sin(b.a) * 2.2; b.a += 0.09 * dt; // a slow circle around the net
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.timer -= dt;
      if (b.timer <= 0) { b.state = 'home'; b.laden = true; }
    } else if (sail(b, b.berth, dt)) {
      if (b.laden) recordCatch(b.port);
      b.laden = false; b.state = 'moored'; b.timer = 6 + Math.random() * 14;
    }
  }
}
/** A cannonball at (x, y): sinks a fishing boat there, if any. */
export function hitBoat(x, y, owner) {
  const b = boats.find(q => afloat(q) && Math.abs(q.x - x) < 9 && Math.abs(q.y - y) < 9);
  if (!b) return null;
  b.sunk = REBUILD;
  if (owner === player) { state.notoriety = Math.min(100, state.notoriety + 12); toast(`You sank a fishing boat from ${b.port.name}.`); }
  if (owner === player || owner?.kind === 'raider') recordRaid(b.port, 0.25);
  return b;
}
export const netAt = b => ({ x: b.x - Math.sin(b.a) * -13, y: b.y - Math.cos(b.a) * 13, r: 8 + Math.sin(b.a * 3) * 1.5, turn: b.a % TAU });
