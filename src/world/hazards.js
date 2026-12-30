// What a ship can run into besides land: the rocks around the islands, and the piers of the ports. Both are described here
// once, for the ships that hit them and for the view that draws them.
import { h2 } from '../random.js';
import { islands } from './terrain.js';
import { ports } from './ports.js';

/** How a rock is turned and how large it is drawn. */
export const lieOf = d => ({ a: h2(Math.round(d.x), Math.round(d.y)) * 40, scale: d.s / 11 });
/** The two stones of a rock, as circles. */
export function stones(d) {
  const { a, scale } = lieOf(d), c = Math.cos(a) * scale, s = Math.sin(a) * scale;
  return [{ x: d.x, y: d.y, r: 5.4 * scale }, { x: d.x + 5 * c - 3 * s, y: d.y + 5 * s + 3 * c, r: 3.6 * scale }];
}

// Most of the sea is empty, so rocks are looked up by square, and a square is worked out the first time a ship asks about it
const SQUARE = 64, WIDE = 12, square = (x, y) => Math.floor(x / SQUARE) * 1000 + Math.floor(y / SQUARE);
const known = new WeakMap(); // by an island's list of details, which is replaced, never changed, when something is built there
function rocksNear(is, x, y) {
  let m = known.get(is.details);
  if (!m) {
    known.set(is.details, m = new Map());
    for (const d of is.details) if (d.type === 'reef') for (const q of stones(d)) {
      const R = q.r + WIDE, keys = new Set([-R, 0, R].flatMap(u => [-R, 0, R].map(v => square(q.x + u, q.y + v))));
      for (const k of keys) if (m.has(k)) m.get(k).push(q); else m.set(k, [q]);
    }
  }
  return m.get(square(x, y));
}
const places = new Map();
/** The islands and ports whose rocks and piers could lie in the square around (x, y), or null. */
function placesNear(x, y) {
  const k = square(x, y);
  let known = places.get(k);
  if (known === undefined) {
    const is = islands.filter(o => Math.hypot(o.x - x, o.y - y) < o.r * 1.2 + 200), by = ports.filter(p => Math.hypot(p.x - x, p.y - y) < 450);
    places.set(k, known = is.length || by.length ? { is, by } : null);
  }
  return known;
}

const built = new WeakMap();
/** The piers of a port as it stands now: from (x, y) towards `a`, `len` long and `w` wide. */
export function piers(p) {
  const { dev, peak } = p.town, had = built.get(p);
  if (had?.dev === dev && had.peak === peak) return had.list;
  const a = Math.atan2(p.dy - p.y, p.dx - p.x), len = Math.min(Math.hypot(p.dx - p.x, p.dy - p.y) * 0.65, 36 + dev * 0.32);
  const list = [{ x: p.x, y: p.y, a, len, w: 8.5, rotten: false }];
  if (!p.pirate && dev > 30) list.push({ x: p.x + Math.cos(a) * (len - 3.5), y: p.y + Math.sin(a) * (len - 3.5), a, len: 7, w: 18 + dev * 0.18, head: true });
  for (const q of p.plan.piers) if (q.at <= Math.max(dev, peak)) list.push({ x: q.x, y: q.y, a: q.a, len: q.len, w: 7, rotten: q.at > dev });
  for (const q of list) { q.c = Math.cos(q.a); q.s = Math.sin(q.a); }
  list.far = Math.max(...list.map(q => Math.hypot(q.x - p.x, q.y - p.y) + q.len + q.w)); // none of them reaches further than this from the port
  built.set(p, { dev, peak, list });
  return list;
}

/** How far a circle at (x, y), no wider than WIDE, reaches into a rock or a pier, and which: { deep, what }, or null in clear water. */
function touching(x, y, r) {
  const near = placesNear(x, y);
  if (!near) return null;
  let deep = 0, what = null;
  for (const is of near.is) {
    const rocks = rocksNear(is, x, y);
    if (rocks) for (const q of rocks) {
      const dx = q.x - x, dy = q.y - y, R = q.r + r;
      if (dx * dx + dy * dy < R * R) { const d = R - Math.hypot(dx, dy); if (d > deep) { deep = d; what = 'rocks'; } }
    }
  }
  for (const p of near.by) {
    const list = piers(p), far = list.far + r * 2;
    if (Math.abs(x - p.x) > far || Math.abs(y - p.y) > far) continue;
    for (const q of list) {
      const { c, s } = q, u = (x - q.x) * c + (y - q.y) * s, v = Math.abs((y - q.y) * c - (x - q.x) * s), d = Math.min(q.len + r - u, q.w / 2 + r - v);
      if (u > -r && d > deep) { deep = d; what = 'pier'; }
    }
  }
  return what && { deep, what };
}
export const hazardAt = (x, y) => touching(x, y, 0)?.what ?? null;
/** Is there room for a ship to lie at (x, y)? */
export const roomAt = (x, y) => [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]].every(([u, v]) => !touching(x + u, y + v, 10));

/** What a hull at (x, y) heading `a` rests on, tried from bow to stern. Ships are drawn about 2.5 times `len` long. */
export function hullOn(x, y, a, len) {
  let worst = null;
  for (const f of [1, 0.6, 0.2, -0.2, -0.6, -1]) { const t = touching(x + Math.cos(a) * len * f, y + Math.sin(a) * len * f, len * 0.28); if (t && t.deep > (worst?.deep ?? 0)) worst = t; }
  return worst;
}
/** Is there a rock or a pier within `far` ahead on this heading? */
export function hazardAhead(x, y, a, far, wide = 9) {
  for (let d = wide; d <= far; d += wide * 1.6) if (touching(x + Math.cos(a) * d, y + Math.sin(a) * d, wide)) return true;
  return false;
}
