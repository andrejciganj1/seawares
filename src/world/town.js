// Plans each port's town once, up front: every street and building plot it could ever have, each with the
// prosperity (`at`, 0-100) at which it appears. Drawing then only has to compare `at` with `town.dev`.
import { TAU } from '../config.js';
import { clamp } from '../util.js';
import { SEED } from '../session.js';
import { sampleHf } from './terrain.js';

export const STEP = 8;                       // spacing of points along a street, px
const SHORE = 0.185, LOW = 0.2, HIGH = 0.86; // heights: waterline, lowest and highest buildable ground

// Landmark buildings, in the order they are placed. Those with a label are milestones of growth. `road`/`from`: where along which street to look for room.
export const WORKS = [
  { type: 'market', at: 0, w: 26, d: 20, road: 'shoreA', from: 3 },
  { type: 'inn', at: 0, w: 17, d: 12, road: 'main', from: 4 },
  { type: 'yard', at: 0, w: 26, d: 18, road: 'shoreB', from: 3 },
  { type: 'church', label: 'Church', at: 44, w: 21, d: 11, road: 'main', from: 9 },
  { type: 'hall', label: 'Town hall', at: 66, w: 20, d: 14, road: 'main', from: 8 },
  { type: 'warehouse', label: 'Warehouse', at: 14, w: 22, d: 12, road: 'shoreA', from: 6 },
  { type: 'warehouse', label: 'Second warehouse', at: 38, w: 22, d: 12, road: 'shoreB', from: 6 },
  { type: 'warehouse', label: 'Third warehouse', at: 58, w: 24, d: 12, road: 'shoreA', from: 9 },
  { type: 'warehouse', label: 'Fourth warehouse', at: 76, w: 24, d: 12, road: 'shoreB', from: 9 },
  { type: 'fort', label: 'Fort', at: 84, w: 34, d: 34, road: 'shoreB', from: 12 },
];
// Plots kept free for the buildings a player can pay for (see PATRON). They never appear by themselves.
const PATRON_PLOTS = [
  { type: 'tradehouse', w: 20, d: 14, road: 'shoreA', from: 5 },
  { type: 'drydock', w: 30, d: 17, road: 'shoreB', from: 4 },
  { type: 'battery', w: 26, d: 15, road: 'shoreA', from: 7 },
  { type: 'theatre', w: 23, d: 23, road: 'main', from: 12 },
].map(w => ({ ...w, at: 101, fund: w.type }));
const PIERS = [{ s: 7, at: 32 }, { s: -7, at: 50 }, { s: 13, at: 70 }, { s: -13, at: 88 }];
export const LIGHTHOUSE_AT = 54;

function mulberry(a) {
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const slope = (x, y, e = 14) => {
  const gx = sampleHf(x + e, y) - sampleHf(x - e, y), gy = sampleHf(x, y + e) - sampleHf(x, y - e), m = Math.hypot(gx, gy) || 1;
  return [gx / m, gy / m];
};
const buildable = (x, y) => { const h = sampleHf(x, y); return h > LOW && h < HIGH; };

// Do two rotated rectangles overlap? (separating axis test)
const corners = (r, m = 0) => {
  const c = Math.cos(r.a), s = Math.sin(r.a), w = r.w / 2 + m, d = r.d / 2 + m;
  return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => [r.x + x * c - y * s, r.y + x * s + y * c]);
};
function overlap(r1, r2, gap) {
  if (Math.hypot(r1.x - r2.x, r1.y - r2.y) > (r1.w + r1.d + r2.w + r2.d) / 2 + gap) return false;
  const A = corners(r1, gap), B = corners(r2);
  for (const a of [r1.a, r1.a + Math.PI / 2, r2.a, r2.a + Math.PI / 2]) {
    const c = Math.cos(a), s = Math.sin(a), pa = A.map(([x, y]) => x * c + y * s), pb = B.map(([x, y]) => x * c + y * s);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
  }
  return true;
}
const near = (r, x, y, m) => {
  const c = Math.cos(r.a), s = Math.sin(r.a), dx = x - r.x, dy = y - r.y;
  return Math.abs(dx * c + dy * s) < r.w / 2 + m && Math.abs(dy * c - dx * s) < r.d / 2 + m;
};

export function layoutTown(p) {
  const rnd = mulberry(SEED ^ Math.imul(Math.round(p.x), 7919) ^ Math.round(p.y));
  const sea = [Math.cos(p.ang), Math.sin(p.ang)], side = [-sea[1], sea[0]];
  const roads = [], lots = [], fields = [];
  const free = (x, y) => p.landmarks.every(l => Math.hypot(l.x - x, l.y - y) > 44);

  // Walk along the slope at a constant height, so streets and the sea wall follow the coast
  function contour(x, y, dir, height, n, stop) {
    const pts = [[x, y]];
    let [dx, dy] = dir;
    for (let i = 1; i < n; i++) {
      const [gx, gy] = slope(x, y), sgn = Math.sign(-gy * dx + gx * dy) || 1, pull = clamp((height - sampleHf(x, y)) * 9, -0.6, 0.6);
      dx = dx * 0.6 - gy * sgn * 0.4 + gx * pull; dy = dy * 0.6 + gx * sgn * 0.4 + gy * pull;
      const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
      x += dx * STEP; y += dy * STEP;
      if (stop?.(x, y, i, pts)) break;
      pts.push([x, y]);
    }
    return pts;
  }
  const blocked = (x, y, i, pts) => {
    if (!buildable(x, y) || !free(x, y)) return true;
    if (i < 4) return false;
    for (const r of roads) for (const q of r.pts) if (Math.hypot(q[0] - x, q[1] - y) < 26) { pts.push(q); return true; } // join up
    return false;
  };
  function street(name, pts, w, parent = null, pi = 0) {
    if (pts.length < 4) return null;
    const r = { name, pts, w, parent, pi, dist: parent ? parent.dist + pi * STEP : 0, at: [] };
    roads.push(r);
    return r;
  }

  // Main street runs inland from the quay
  const mainPts = [];
  let hx = -sea[0], hy = -sea[1];
  for (let i = 0, x = p.x - sea[0] * 4, y = p.y - sea[1] * 4; i < 34; i++) {
    if (i > 2 && (!free(x, y) || (i < 14 ? sampleHf(x, y) < 0.16 : !buildable(x, y)))) break; // may cross a low beach first
    mainPts.push([x, y]);
    const turn = (rnd() - 0.5) * 0.2, c = Math.cos(turn), s = Math.sin(turn);
    [hx, hy] = [hx * c - hy * s, hx * s + hy * c];
    x += hx * STEP; y += hy * STEP;
  }
  const main = street('main', mainPts, 7) ?? street('main', [0, 1, 2, 3].map(i => [p.x - sea[0] * i * 6, p.y - sea[1] * i * 6]), 7);
  const firm = Math.max(3, main.pts.findIndex(([x, y], i) => i >= 3 && sampleHf(x, y) > 0.225)); // where the beach ends
  for (const [k0, n] of [[0, 27], [7, 23], [13, 21], [19, 17], [25, 12]]) {
    const i = firm + k0;
    if (i >= main.pts.length) break;
    for (const k of [1, -1]) {
      const [x, y] = main.pts[i], len = Math.round(n * (k0 === 0 ? 1 : 0.7 + rnd() * 0.45));
      street(k0 === 0 ? (k > 0 ? 'shoreA' : 'shoreB') : 'cross', contour(x, y, [side[0] * k, side[1] * k], k0 === 0 ? 0.245 : sampleHf(x, y), len, blocked), k0 === 0 ? 6 : 5, main, i);
    }
  }
  // Back lanes climb from the shore road and tie the cross streets together
  for (const name of ['shoreA', 'shoreB']) {
    const r = roads.find(q => q.name === name);
    for (const i of [11, 20]) {
      if (!r || i >= r.pts.length - 1) continue;
      const pts = [r.pts[i]];
      let [x, y] = r.pts[i];
      for (let k = 1; k < 15; k++) {
        const [gx, gy] = slope(x, y, 30), dx = gx - sea[0], dy = gy - sea[1], m = Math.hypot(dx, dy) || 1;
        x += dx / m * STEP; y += dy / m * STEP;
        if (!buildable(x, y) || !free(x, y)) break;
        pts.push([x, y]);
      }
      street('lane', pts, 4, r, i);
    }
  }

  const fits = (lot, gap = 1.5) => corners(lot).every(([x, y]) => buildable(x, y)) && free(lot.x, lot.y)
    && lots.every(o => !overlap(lot, o, gap))
    && roads.every(r => r.pts.every(([x, y]) => !near(lot, x, y, r.w / 2 + 0.5)));
  function plot(r, i, k, w, d) { // buildings turn their front to the street
    const [x, y] = r.pts[i], [x0, y0] = r.pts[Math.max(0, i - 1)], [x1, y1] = r.pts[Math.min(r.pts.length - 1, i + 1)];
    const a = Math.atan2(y1 - y0, x1 - x0), off = (r.w / 2 + d / 2 + 2) * k;
    return { x: x - Math.sin(a) * off, y: y + Math.cos(a) * off, a: k > 0 ? a : a + Math.PI, w, d, road: r, i, far: r.dist + i * STEP };
  }
  for (const work of p.pirate ? WORKS.filter(w => w.at === 0) : [...WORKS.slice(0, 3), ...PATRON_PLOTS, ...WORKS.slice(3)]) {
    const r = roads.find(q => q.name === work.road);
    if (!r) continue;
    // Prefer the intended spot, then further along that street, then any other street
    search: for (const q of [r, ...roads.filter(o => o !== r)]) for (let i = q === r ? work.from : 3; i < q.pts.length; i++) for (const k of rnd() < 0.5 ? [1, -1] : [-1, 1]) {
      const lot = plot(q, i, k, work.w, work.d);
      if (!fits(lot, 2)) continue;
      lots.push({ ...lot, type: work.type, at: work.at, fund: work.fund, v: Math.floor(rnd() * 12) });
      break search;
    }
  }
  const homes = [];
  for (const r of roads) for (const k of [1, -1]) for (let i = r.name === 'main' ? 3 : 1; i < r.pts.length; i++) {
    const v = Math.floor(rnd() * 12), lot = plot(r, i, k, 11.5 + v % 3 * 1.3, 9.5);
    if (rnd() < 0.07 || !fits(lot)) continue; // the odd gap keeps streets from looking stamped
    Object.assign(lot, { type: 'home', v, smoke: rnd() < 0.3 });
    lots.push(lot); homes.push(lot);
  }
  homes.sort((a, b) => a.far - b.far).forEach(l => { l.far += rnd() * 70; });
  homes.sort((a, b) => a.far - b.far).forEach((l, i) => { l.at = p.pirate ? i * 3 : 97 * Math.pow(i / homes.length, 0.72); });

  // A street reaches as far as its furthest finished plot, and always connects back to the quay
  const need = roads.map(r => r.pts.map(() => 101));
  for (const l of lots) { const n = need[roads.indexOf(l.road)]; n[l.i] = Math.min(n[l.i], l.at - 1.5); }
  for (let ri = roads.length - 1; ri >= 0; ri--) {
    const r = roads[ri], n = need[ri];
    for (let i = n.length - 2; i >= 0; i--) n[i] = Math.min(n[i], n[i + 1]);
    r.at = n;
    if (r.parent) { const pn = need[roads.indexOf(r.parent)]; pn[r.pi] = Math.min(pn[r.pi], n[0]); }
  }

  // Fields around the edge of town
  for (let t = 0; t < 160 && fields.length < (p.pirate ? 0 : 7); t++) {
    const a = rnd() * TAU, d = 95 + rnd() * 190, f = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, a: rnd() * Math.PI, w: 34 + rnd() * 16, d: 24 + rnd() * 10, v: Math.floor(rnd() * 3) };
    if (corners(f, 4).every(([x, y]) => { const h = sampleHf(x, y); return h > 0.24 && h < 0.7; }) && fits(f, 3) && fields.every(o => !overlap(f, o, 5))) fields.push({ ...f, at: 12 + fields.length * 11 });
  }

  // Sea wall along the waterline, with extra piers and a lighthouse on it
  const wall = {};
  for (const k of [1, -1]) wall[k] = contour(p.x, p.y, [side[0] * k, side[1] * k], SHORE, 26);
  const piers = [];
  for (const { s, at } of p.pirate ? [] : PIERS) {
    const q = wall[Math.sign(s)][Math.abs(s)];
    if (!q) continue;
    const [gx, gy] = slope(...q, 24), len = 36 + rnd() * 12;
    if ([0.4, 0.7, 1].every(f => sampleHf(q[0] - gx * len * f, q[1] - gy * len * f) < 0.16)) piers.push({ x: q[0], y: q[1], a: Math.atan2(-gy, -gx), len, at });
  }
  if (!p.pirate) {
    const q = wall[-1][4] ?? [p.x, p.y], [gx, gy] = slope(...q);
    lots.push({ type: 'lighthouse', at: LIGHTHOUSE_AT, x: q[0] + gx * 5, y: q[1] + gy * 5, a: 0, w: 10, d: 10, v: 0 });
  }
  lots.sort((a, b) => a.y - b.y); // painter's order

  // Trees standing where the town will spread are felled as it gets there
  for (const d of p.island.details) {
    if (d.type === 'reef') continue;
    let at = Infinity;
    for (const l of lots) if ((l.fund ? 0 : l.at) < at && near(l, d.x, d.y, 7)) at = l.fund ? 0 : l.at; // reserved plots are cleared from the start
    for (const f of fields) if (f.at < at && near(f, d.x, d.y, 7)) at = f.at;
    for (const r of roads) r.pts.forEach(([x, y], i) => { if (r.at[i] < at && Math.hypot(x - d.x, y - d.y) < 13) at = r.at[i]; });
    if (at <= 100) d.felledAt = at;
  }
  const doomed = p.island.details.filter(d => d.felledAt !== undefined);
  return { roads, lots, fields, wall, piers, doomed };
}
