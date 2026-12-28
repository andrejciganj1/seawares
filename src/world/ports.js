import { WORLD, RES, TW, TAU, HARBOUR_R, GOODS, G, PORT_NAMES } from '../config.js';
import { rnd } from '../random.js';
import { islands, hf, isLand } from './terrain.js';
import { pointFree, findPath } from './nav.js';

export const ports = [];
for (const is of islands) {
  if (ports.length >= PORT_NAMES.length) break;
  for (let k = 0; k < 16; k++) {
    const ang = rnd() * TAU, c = Math.cos(ang), s = Math.sin(ang);
    let d = 0;
    while (d < is.r * 1.6 && isLand(is.x + c * d, is.y + s * d)) d += 4;
    let dd = d;
    while (dd < d + 220 && !pointFree(is.x + c * dd, is.y + s * dd)) dd += 10;
    if (!pointFree(is.x + c * dd, is.y + s * dd)) continue;
    const r = rnd();
    const size = ports.length === 0 ? (r < 0.5 ? 2 : 3) : (r < 0.35 ? 1 : r < 0.78 ? 2 : 3);
    const nHouses = size === 1 ? 4 : size === 2 ? 9 : 16;
    const spread = size === 1 ? 52 : size === 2 ? 86 : 130;
    const houses = [];
    for (let h = 0; h < nHouses; h++) {
      houses.push({
        x: -c * (14 + rnd() * (26 + size * 14)) + (rnd() - 0.5) * spread,
        y: -s * (14 + rnd() * (26 + size * 14)) + (rnd() - 0.5) * spread,
        s: 7 + rnd() * (4 + size * 2),
      });
    }
    ports.push({ x: is.x + c * d, y: is.y + s * d, dx: is.x + c * dd, dy: is.y + s * dd, houses, size, ang, island: is });
    break;
  }
}
// keep only ports reachable from the first one
{
  const reachable = ports.filter((p, i) => i === 0 || findPath(ports[0].dx, ports[0].dy, p.dx, p.dy));
  ports.splice(0, ports.length, ...reachable);
}

function analyzeIsland(is) {
  let shallow = 0, low = 0, forest = 0, rock = 0;
  for (let y = is.y - is.r; y <= is.y + is.r; y += 24) {
    for (let x = is.x - is.r; x <= is.x + is.r; x += 24) {
      if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) continue;
      const h = hf[((y / RES) | 0) * TW + ((x / RES) | 0)];
      if (h > 0.78) rock++;
      else if (h > 0.48) forest++;
      else if (h > 0.22) low++;
      else if (h > -0.14) shallow++;
    }
  }
  if (rock >= 6 && rock * 5 >= forest) return { label: 'Rocky mining', primary: 4, alt: [1, 2] };
  if (forest >= low * 0.9 && forest >= 10) return { label: 'Forested timber', primary: 1, alt: [6, 0] };
  if (shallow > (low + forest) * 1.15) return { label: 'Coastal reef', primary: 2, alt: [7, 0] };
  return { label: 'Fertile lowland', primary: 0, alt: [5, 6] };
}

ports.forEach((p, i) => {
  p.name = PORT_NAMES[i];
  const bio = analyzeIsland(p.island);
  p.biome = bio.label;
  // Primary from island terrain; secondary from port tier / island specialty
  let sec;
  if (p.size >= 2 && rnd() < 0.42) sec = 3; // Towns & Major Ports weave Cloth
  else sec = bio.alt[rnd() < 0.6 ? 0 : 1];
  if (sec === bio.primary) sec = (bio.primary + 1) % G;
  p.produces = [bio.primary, sec];
});
// Ensure every good has at least 2 producers across the archipelago
for (let g = 0; g < G; g++) {
  let cnt = ports.filter(p => p.produces.includes(g)).length;
  for (let k = 0; k < ports.length && cnt < 2; k++) {
    const p = ports[(k * 3 + g) % ports.length];
    if (!p.produces.includes(g)) { p.produces[1] = g; cnt++; }
  }
}
ports.forEach(p => {
  // Logical demand: everyone needs Grain/Salt; Towns & Major Ports need shipyard mats + luxuries
  const wantPool = p.size === 1 ? [0, 2, 1, 3]
    : p.size === 2 ? [0, 2, 1, 4, 3, 5, 6]
    : [1, 4, 3, 0, 5, 6, 7];
  p.wants = wantPool.filter(g => !p.produces.includes(g)).slice(0, p.size === 1 ? 2 : 3);
  const mult = p.size === 1 ? 0.65 : p.size === 2 ? 1.0 : 1.7;
  p.maxStock = Math.round(380 * mult);
  p.natural = GOODS.map((_, g) => (p.produces.includes(g) ? 230 : p.wants.includes(g) ? 35 : 95) * mult);
  p.stock = p.natural.map(n => n * (0.8 + rnd() * 0.4));
  // Real production & consumption rates (units per second)
  p.prodRate = GOODS.map((_, g) => p.produces.includes(g) ? (0.48 * mult) : 0);
  p.consRate = GOODS.map((_, g) => {
    if (p.produces.includes(g)) return 0.06 * mult;
    if (g === 0 || g === 2) return 0.22 * mult;                          // Grain & Salt feed the port
    if (g === 1 || g === 4 || g === 3) return (p.size >= 2 ? 0.20 : 0.08) * mult; // Shipyard materials
    return (p.size === 3 ? 0.22 : p.size === 2 ? 0.12 : 0.03) * mult;   // Tea, Spice, Pearls
  });
  p.maxCrewPool = p.size === 1 ? 4 : p.size === 2 ? 10 : 18;
  p.crewAvail = p.maxCrewPool;
  p.crewCost = p.size === 1 ? 22 : p.size === 2 ? 18 : 15;
  // Random available upgrades per port (larger ports tend to offer more)
  const keys = ['hull', 'cannons', 'hold', 'sails'];
  for (let j = keys.length - 1; j > 0; j--) {
    const rj = Math.floor(rnd() * (j + 1));
    [keys[j], keys[rj]] = [keys[rj], keys[j]];
  }
  const nUpg = p.size === 1 ? (rnd() < 0.35 ? 0 : 1) : p.size === 2 ? (1 + Math.floor(rnd() * 3)) : (rnd() < 0.45 ? 3 : 4);
  p.upgrades = keys.slice(0, nUpg);
  p.charted = false;
  p.visited = false;
  p.chartBought = false;
  p.pirate = false;
  // Place visible resource landmarks on the island matching what this port produces
  p.landmarks = [];
  const is = p.island;
  const pickSpot = (minH, maxH, minPortDist = 90) => {
    let best = null, bestScore = -1e9;
    for (let t = 0; t < 45; t++) {
      const a = rnd() * TAU, rr = rnd() * is.r * (minH < 0.18 ? 1.15 : 0.78);
      const x = is.x + Math.cos(a) * rr, y = is.y + Math.sin(a) * rr;
      if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) continue;
      const h = hf[((y / RES) | 0) * TW + ((x / RES) | 0)];
      if (h < minH || h > maxH) continue;
      if (Math.hypot(x - p.x, y - p.y) < minPortDist) continue;
      if (p.landmarks.some(lm => Math.hypot(lm.x - x, lm.y - y) < 85)) continue;
      const sc = minH > 0.4 ? h : -Math.abs(h - (minH + maxH) * 0.5);
      if (sc > bestScore) { bestScore = sc; best = { x, y, h }; }
    }
    return best;
  };
  for (const g of p.produces) {
    let type = null, spot = null;
    if (g === 4) { type = 'mine'; spot = pickSpot(0.55, 2) || pickSpot(0.32, 2); }
    else if (g === 0) { type = 'grain'; spot = pickSpot(0.24, 0.55) || pickSpot(0.22, 0.7); }
    else if (g === 5 || g === 6) { type = 'plantation'; spot = pickSpot(0.26, 0.62) || pickSpot(0.22, 0.75); }
    else if (g === 1) { type = 'lumber'; spot = pickSpot(0.42, 0.82) || pickSpot(0.26, 0.85); }
    else if (g === 2) { type = 'salt'; spot = pickSpot(0.18, 0.28, 70) || pickSpot(0.18, 0.35, 70); }
    else if (g === 7) { type = 'pearls'; spot = pickSpot(-0.14, 0.12, 95); }
    if (type && spot) p.landmarks.push({ type, x: spot.x, y: spot.y, h: spot.h, ang: rnd() * TAU });
  }
});
// Designate up to 3 remote ports as hidden Pirate Coves
const COVE_NAMES = ['Skull Reef', 'Cutthroat Cove', 'Blackwater Den'];
{
  const cands = ports.map((p, i) => ({ i, d: i === 0 ? -1 : Math.hypot(p.x - ports[0].x, p.y - ports[0].y) }))
    .filter(c => c.i > 0).sort((a, b) => b.d - a.d);
  const nCoves = Math.min(COVE_NAMES.length, Math.max(1, Math.floor(ports.length / 5)));
  for (let k = 0; k < nCoves && k < cands.length; k++) {
    const p = ports[cands[k].i];
    p.pirate = true;
    p.name = COVE_NAMES[k];
    p.size = 2;
    p.biome = 'Lawless cove';
    p.landmarks = [];
    p.maxCrewPool = 14; p.crewAvail = 14; p.crewCost = 12;
    p.upgrades = ['cannons', 'sails', 'hull'];
  }
}
export const NP = ports.length;
export const lawfulPorts = ports.map((p, i) => p.pirate ? -1 : i).filter(i => i >= 0);
export const piratePorts = ports.map((p, i) => p.pirate ? i : -1).filter(i => i >= 0);

// Generate crisp world-space island details (palms, layered trees, pines, crags, offshore reefs, gulls)
{
  const clearOfFeatures = (wx, wy) => {
    for (const p of ports) {
      if (Math.hypot(p.x - wx, p.y - wy) < 76 + p.size * 14) return false;
      for (const lm of p.landmarks) if (Math.hypot(lm.x - wx, lm.y - wy) < 40) return false;
    }
    return true;
  };
  for (const is of islands) {
    is.details = [];
    const nProps = Math.floor(is.r * 0.85);
    for (let k = 0; k < nProps; k++) {
      const a = rnd() * TAU, rr = Math.sqrt(rnd()) * is.r * 1.18;
      const wx = is.x + Math.cos(a) * rr, wy = is.y + Math.sin(a) * rr;
      if (wx < 30 || wy < 30 || wx >= WORLD - 30 || wy >= WORLD - 30) continue;
      const h = hf[((wy / RES) | 0) * TW + ((wx / RES) | 0)];
      if (!clearOfFeatures(wx, wy)) continue;
      if (h > -0.06 && h <= 0.145 && rnd() < 0.22) {
        is.details.push({ type: 'reef', x: wx, y: wy, s: 5 + rnd() * 8, a: rnd() * TAU });
      } else if (h > 0.195 && h < 0.285) {
        if (rnd() < 0.55) is.details.push({ type: 'palm', x: wx, y: wy, s: 8 + rnd() * 5, a: Math.atan2(wy - is.y, wx - is.x) + (rnd() - 0.5) * 0.8 });
        else if (rnd() < 0.45) is.details.push({ type: 'bush', x: wx, y: wy, s: 4 + rnd() * 4, a: rnd() * TAU });
      } else if (h >= 0.285 && h < 0.58) {
        if (rnd() < 0.78) is.details.push({ type: 'tree', x: wx, y: wy, s: 7 + rnd() * 6, a: rnd() * TAU, v: rnd() });
        else is.details.push({ type: 'bush', x: wx, y: wy, s: 4 + rnd() * 4, a: rnd() * TAU });
      } else if (h >= 0.58 && h < 0.77) {
        is.details.push({ type: 'pine', x: wx, y: wy, s: 7 + rnd() * 5, a: rnd() * TAU });
      } else if (h >= 0.77) {
        is.details.push({ type: 'crag', x: wx, y: wy, s: 6 + rnd() * 8, a: rnd() * TAU });
      }
    }
    // Sort so reefs & bushes draw under tall trees/pines
    const ord = { reef: 0, bush: 1, crag: 2, palm: 3, tree: 4, pine: 5 };
    is.details.sort((a, b) => ord[a.type] - ord[b.type]);
    // 2-3 ambient circling gulls over each island
    is.gulls = [];
    for (let g = 0; g < 3; g++) {
      is.gulls.push({ r: is.r * (0.45 + rnd() * 0.55), a: rnd() * TAU, sp: (0.14 + rnd() * 0.12) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU });
    }
  }
}

const routeCache = new Map();
export function route(a, b) {
  const key = a * 100 + b;
  let r = routeCache.get(key);
  if (!r) {
    r = findPath(ports[a].dx, ports[a].dy, ports[b].dx, ports[b].dy) || [{ x: ports[b].dx, y: ports[b].dy }];
    routeCache.set(key, r);
  }
  return r;
}
export function inHarbour(o) {
  for (const p of ports) if (Math.hypot(p.dx - o.x, p.dy - o.y) < HARBOUR_R) return true;
  return false;
}
