// Every building and ship as a small inked 3D model. The sea map, chart, spyglass and harbour all draw these,
// each through its own camera, so a town looks like the same place wherever it is seen from.
// Model space: x along the street, y towards the back, z up, in world px. A model is a list of convex parts.
import { TAU } from '../config.js';
import { WALLS, ROOFS, THATCH, SLATE, STONE, TIMBER, DARK, COVE_WALLS, COVE_ROOFS, FLAG, INK, lit, rgb, mix } from './style.js';

const GOLD = [232, 190, 98]; // the player's colours
const WINDOW = [84, 70, 66], GLOW = [250, 206, 118];

function face(part, pts, col, { ink = true, flat = false } = {}) {
  const [a, b, c] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const m = Math.hypot(...n) || 1, [cx, cy, cz] = part.c;
  if (n[0] * (a[0] - cx) + n[1] * (a[1] - cy) + n[2] * (a[2] - cz) < 0) n = n.map(q => -q);
  part.f.push({ pts, n: n.map(q => q / m), col, ink, flat });
}
const part = (list, x, y, z) => { const p = { c: [x, y, z], f: [] }; list.push(p); return p; };

function box(list, x, y, w, d, z0, z1, col, { top = col, wins = 0, door = false, beams = false } = {}) {
  const p = part(list, x, y, (z0 + z1) / 2), a = x - w / 2, b = x + w / 2, c = y - d / 2, e = y + d / 2;
  face(p, [[a, c, z1], [b, c, z1], [b, e, z1], [a, e, z1]], top);
  for (const [p0, p1] of [[[a, c], [b, c]], [[b, c], [b, e]], [[b, e], [a, e]], [[a, e], [a, c]]]) {
    face(p, [[...p0, z0], [...p1, z0], [...p1, z1], [...p0, z1]], col);
    const at = (t, z) => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, z];
    const quad = (t0, t1, lo, hi, cl) => face(p, [at(t0, lo), at(t1, lo), at(t1, hi), at(t0, hi)], cl, { ink: false });
    if (beams) for (const t of [0, 0.31, 0.62, 0.93]) quad(t, t + 0.07, z0 + (z1 - z0) * 0.45, z1, TIMBER);
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), n = Math.max(1, Math.round(len / 5));
    for (let r = 0; r < wins; r++) for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, hw = 0.8 / len, z = z0 + (z1 - z0) * (r + 0.45) / wins, isDoor = door && r === 0 && i === 0;
      if (isDoor) quad(t - 1.1 / len, t + 1.1 / len, z0, z0 + 3.2, DARK);
      else quad(t - hw, t + hw, z, z + 1.7, (i + r) % 3 ? WINDOW : GLOW);
    }
  }
  return p;
}
function gable(list, x, y, w, d, z, rh, col, wall) {
  const p = part(list, x, y, z + rh * 0.3), a = x - w / 2 - 0.9, b = x + w / 2 + 0.9, c = y - d / 2 - 1, e = y + d / 2 + 1, t = z + rh, lo = z - 0.5;
  face(p, [[a, c, lo], [b, c, lo], [b, y, t], [a, y, t]], col);
  face(p, [[a, e, lo], [b, e, lo], [b, y, t], [a, y, t]], col);
  face(p, [[a, c, lo], [a, e, lo], [a, y, t]], wall);
  face(p, [[b, c, lo], [b, e, lo], [b, y, t]], wall);
}
function hip(list, x, y, w, d, z, rh, col, over = 0.9) {
  const p = part(list, x, y, z + rh * 0.3), a = x - w / 2 - over, b = x + w / 2 + over, c = y - d / 2 - over, e = y + d / 2 + over;
  const k = Math.max(0, (w - d) / 2), l = [x - k, y, z + rh], r = [x + k, y, z + rh];
  if (k > 0) { face(p, [[a, c, z], [b, c, z], r, l], col); face(p, [[a, e, z], [b, e, z], r, l], col); }
  else { face(p, [[a, c, z], [b, c, z], r], col); face(p, [[a, e, z], [b, e, z], r], col); }
  face(p, [[a, c, z], [a, e, z], l], col); face(p, [[b, c, z], [b, e, z], r], col);
}
function cyl(list, x, y, r0, r1, z0, z1, col, n = 10) {
  const p = part(list, x, y, (z0 + z1) / 2), ring = (r, z) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * r, y + Math.sin(i / n * TAU) * r, z]);
  const a = ring(r0, z0), b = ring(Math.max(r1, 0.01), z1);
  if (r1 > 0.1) face(p, b, col);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(p, r1 > 0.1 ? [a[i], a[j], b[j], b[i]] : [a[i], a[j], [x, y, z1]], col, { ink: false }); }
}
function sheet(list, pts, col) { // cloth and flags: visible from both sides
  const c = pts.reduce((s, q) => [s[0] + q[0] / pts.length, s[1] + q[1] / pts.length, s[2] + q[2] / pts.length], [0, 0, 0]);
  face(part(list, ...c), pts, col, { flat: true });
}
const pole = (list, x, y, z0, z1, r = 0.4, col = TIMBER) => box(list, x, y, r * 2, r * 2, z0, z1, col);
function flag(list, x, y, z, col = FLAG) { pole(list, x, y, 0, z, 0.35); sheet(list, [[x, y, z], [x + 6, y + 0.6, z - 1], [x + 6, y + 0.6, z - 3.6], [x, y, z - 4]], col); }

const BUILD = {
  // Homes age from thatched hut to house to timbered townhouse
  home(l, v, level, cove) {
    const w = 11.5 + v % 3 * 1.3 - 2, d = 7.6, wall = cove ? COVE_WALLS[v % 2] : WALLS[v % 4], roof = cove ? COVE_ROOFS[v % 2] : level === 0 ? (v % 3 ? THATCH : ROOFS[2]) : ROOFS[(v * 7) % 4];
    const h = cove ? 4.2 : [3.8, 5.2, 9.2][level];
    box(l, 0, 0, w, d, 0, h, wall, { wins: level === 2 ? 2 : 1, door: true, beams: level === 2 && v % 2 === 0 });
    gable(l, 0, 0, w, d, h, [3.6, 4, 4.6][level], roof, wall);
    if (level > 0 && !cove) box(l, w * 0.28, -1.4, 1.7, 1.7, h, h + 5.4, STONE, { top: DARK });
  },
  inn(l, v, level, cove) {
    const wall = cove ? COVE_WALLS[0] : WALLS[2], roof = cove ? COVE_ROOFS[1] : ROOFS[1], h = 6 + level * 2.4;
    box(l, 0, 0, 14.5, 9.5, 0, h, wall, { wins: level ? 2 : 1, door: true, beams: true });
    gable(l, 0, 0, 14.5, 9.5, h, 5.4, roof, wall);
    for (const x of level ? [-3.6, 3.6] : [0]) { box(l, x, 3.2, 3, 3, h, h + 3, wall, { wins: 1 }); hip(l, x, 3.2, 3, 3, h + 3, 1.8, roof, 0.5); }
    box(l, 5.4, -2, 2, 2, h, h + 7.4, STONE, { top: DARK });
    sheet(l, [[-8, 5.2, 6], [-8, 7.6, 6], [-8, 7.6, 3.6], [-8, 5.2, 3.6]], ROOFS[2]);
  },
  market(l, v, level, cove) {
    const n = [2, 4, 6][level], cloth = cove ? [[120, 92, 70], [104, 52, 44]] : [[204, 74, 56], [92, 132, 160], [236, 220, 184], [214, 158, 72]];
    for (let i = 0; i < n; i++) {
      const x = (i % 3 - (Math.min(n, 3) - 1) / 2) * 8.4, y = i < 3 ? -5 : 5, a = x - 3, b = x + 3;
      box(l, x, y, 5.4, 2.6, 0, 1.8, TIMBER, { top: [220, 176, 96] });
      for (const [px, py] of [[a, y - 2], [b, y - 2], [a, y + 2], [b, y + 2]]) pole(l, px, py, 0, 4.6, 0.25);
      for (let s = 0; s < 4; s++) {
        const x0 = a + s * 1.5, x1 = x0 + 1.5;
        sheet(l, [[x0, y - 2.6, 5.4], [x1, y - 2.6, 5.4], [x1, y + 2.8, 4.2], [x0, y + 2.8, 4.2]], s % 2 ? [246, 236, 212] : cloth[i % cloth.length]);
      }
    }
    if (level === 2) { cyl(l, 0, 0, 2.2, 2.2, 0, 1.2, STONE); cyl(l, 0, 0, 0.6, 0.6, 1.2, 3.4, STONE, 6); }
  },
  yard(l, v, level, cove) {
    const roof = cove ? COVE_ROOFS[0] : level ? ROOFS[0] : THATCH;
    for (const x of [-11, -2]) for (const y of [-7, 3]) pole(l, x, y, 0, 6.5, 0.6);
    box(l, -6.5, -6.4, 9, 1, 0, 6, TIMBER);
    gable(l, -6.5, -2, 9.6, 10.5, 6.5, 4, roof, TIMBER);
    hull(l, 6.5, 0, 6.4, 2.6, 1.4, [166, 116, 70]); // a hull on the slip
    for (const x of [3, 6.5, 10]) for (const k of [-1, 1]) pole(l, x, k * 3.8, 0, 4.4, 0.25);
    if (level) { pole(l, 0.5, -6, 0, 15, 0.6); sheet(l, [[0.5, -6, 15], [9, -2, 13.6], [9, -2, 12.8], [0.5, -6, 13.6]], TIMBER); }
  },
  warehouse(l, v) {
    box(l, 0, 0, 20, 9.5, 0, 6.4, v % 2 ? [186, 140, 96] : WALLS[3], { wins: 1, door: true });
    gable(l, 0, 0, 20, 9.5, 6.4, 5, v % 3 ? ROOFS[3] : SLATE, WALLS[3]);
  },
  church(l) {
    box(l, 2, 0, 14, 8, 0, 8, WALLS[2], { wins: 1 }); gable(l, 2, 0, 14, 8, 8, 6, SLATE, WALLS[2]);
    box(l, -7.4, 0, 5.4, 5.4, 0, 16, WALLS[2], { wins: 3, door: true }); hip(l, -7.4, 0, 5.4, 5.4, 16, 10, SLATE, 0.5);
  },
  hall(l) {
    box(l, 0, 0, 18, 11.5, 0, 10.5, [240, 218, 178], { wins: 2, door: true }); hip(l, 0, 0, 18, 11.5, 10.5, 5, ROOFS[1]);
    cyl(l, 0, 0, 2.6, 2.6, 13, 19, WALLS[2], 8); cyl(l, 0, 0, 3.2, 0, 19, 23, [96, 140, 124], 8);
    flag(l, 8, 5, 20, [58, 98, 140]);
  },
  fort(l) {
    for (const [x, y, w, d] of [[0, -13, 26, 3], [0, 13, 26, 3], [-13, 0, 3, 26], [13, 0, 3, 26]]) box(l, x, y, w, d, 0, 7, STONE);
    for (const x of [-13, 13]) for (const y of [-13, 13]) { cyl(l, x, y, 4.2, 3.8, 0, 10, STONE); }
    box(l, 0, 0, 10, 9, 0, 13, STONE, { wins: 2, door: true, top: [186, 172, 148] }); flag(l, 0, 0, 23);
  },
  lighthouse(l) {
    cyl(l, 0, 0, 4.4, 4, 0, 3, STONE); cyl(l, 0, 0, 3.2, 2.7, 3, 11, WALLS[2]); cyl(l, 0, 0, 2.7, 2.4, 11, 16, ROOFS[1]); cyl(l, 0, 0, 2.4, 2.1, 16, 23, WALLS[2]);
    cyl(l, 0, 0, 1.7, 1.7, 23, 26, [255, 226, 140], 8); cyl(l, 0, 0, 2.5, 0, 26, 29.5, ROOFS[1], 8);
  },
  // The four buildings a player can pay for all fly the player's gold pennant
  tradehouse(l) {
    box(l, -1, 0, 15, 10, 0, 4.4, STONE, { wins: 1, door: true }); box(l, -1, 0, 15.8, 10.8, 4.4, 13, WALLS[2], { wins: 2, beams: true });
    gable(l, -1, 0, 15.8, 10.8, 13, 6.4, ROOFS[1], WALLS[2]);
    box(l, 8.4, 0, 3.4, 5, 0, 11, TIMBER); box(l, 9.6, 0, 7, 0.8, 11, 12, TIMBER); pole(l, 12.4, 0, 6, 11, 0.15, DARK); box(l, 12.4, 0, 2.4, 2.4, 3.8, 6, [186, 140, 96]);
    flag(l, -8, 4, 25, GOLD);
  },
  drydock(l) {
    for (const k of [-1, 1]) box(l, 0, k * 7.2, 28, 2, 0, 3.4, STONE);
    box(l, -13, 0, 2, 13, 0, 3.4, STONE); box(l, 1, 0, 26, 12.4, 0, 0.4, [104, 128, 128]);
    hull(l, 1.5, 0, 10.5, 3.8, 1.4, [150, 96, 56]); pole(l, 3, 0, 5, 15, 0.4);
    for (const x of [-5, 1.5, 8]) for (const k of [-1, 1]) pole(l, x, k * 5, 0, 5.6, 0.3);
    pole(l, -11, -7, 3, 20, 0.8); sheet(l, [[-11, -7, 20], [3, -3, 18], [3, -3, 16.8], [-11, -7, 18]], TIMBER); pole(l, 2.6, -3, 9, 17, 0.12, DARK);
    flag(l, -13, 7, 18, GOLD);
  },
  battery(l) {
    box(l, 0, 0, 24, 12, 0, 6, STONE); box(l, -6.5, 2.6, 7, 5, 6, 10, STONE, { door: true, wins: 1 }); hip(l, -6.5, 2.6, 7, 5, 10, 3, SLATE);
    for (let i = 0; i < 5; i++) for (const k of [-1, 1]) box(l, -10.4 + i * 5.2, k * 5.4, 2.6, 1.2, 6, 8, STONE);
    for (const x of [-7.8, -2.6, 2.6, 7.8]) for (const k of x < 0 ? [-1] : [-1, 1]) box(l, x, k * 5.2, 1.3, 5, 6.4, 7.7, [58, 60, 66]);
    flag(l, 10, 0, 19, GOLD);
  },
  theatre(l) {
    cyl(l, 0, 0, 10.4, 10.4, 0, 1.2, STONE, 14); cyl(l, 0, 0, 8.4, 8.4, 1.2, 10, WALLS[2], 14);
    for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * TAU; pole(l, Math.cos(a) * 9.5, Math.sin(a) * 9.5, 1.2, 9.4, 0.6, WALLS[0]); }
    cyl(l, 0, 0, 10.4, 10.4, 9.4, 10.8, STONE, 14); cyl(l, 0, 0, 9, 4.6, 10.8, 15, [96, 140, 124], 14); cyl(l, 0, 0, 4.6, 0, 15, 17, [96, 140, 124], 14);
    pole(l, 0, 0, 16, 24, 0.35); sheet(l, [[0, 0, 24], [6, 0.6, 23], [6, 0.6, 20.4], [0, 0, 20]], GOLD);
  },
  windmill(l) { cyl(l, 0, 0, 4, 2.6, 0, 12, WALLS[2], 9); cyl(l, 0, 0, 3.2, 0, 12, 16, ROOFS[0], 9); },
  shed(l) { box(l, 0, 0, 12, 8, 0, 4.6, TIMBER, { door: true, wins: 1 }); gable(l, 0, 0, 12, 8, 4.6, 3.8, ROOFS[3], TIMBER); },
  fisher(l, v, sail) { // built at ship size, then shrunk to a two-man boat
    hull(l, 0, 0, 15, 5, 0.4, [[150, 96, 56], [96, 116, 120], [170, 84, 58]][v]);
    pole(l, 2, 0, 3, 20, 0.5);
    if (sail) sheet(l, [[2, 0, 20], [2, 0, 5], [-12, 3, 6.5], [-9, 2.6, 13]], [[240, 222, 182], [206, 112, 74], [232, 206, 150]][v]);
    else box(l, -6, 0, 4, 5, 3, 5.4, [206, 188, 150]);
    for (const p of l) { p.c = p.c.map(k => k * 0.55); for (const f of p.f) f.pts = f.pts.map(q => q.map(k => k * 0.55)); }
  },
  frame(l) { // a home going up: posts, beams and a pile of timber
    for (const x of [-5, 0, 5]) for (const y of [-3.6, 3.6]) pole(l, x, y, 0, 5.4, 0.4, [214, 176, 116]);
    for (const y of [-3.6, 3.6]) box(l, 0, y, 10.8, 0.8, 5, 5.8, [214, 176, 116]);
    box(l, 0, 0, 10.4, 7.2, 0, 1, STONE); box(l, 3, 5.6, 5, 1.4, 0, 1.2, TIMBER);
  },
  ruin(l, v) { // what a raid leaves behind
    const c = [92, 78, 68];
    box(l, 0, -3.4, 10, 1.1, 0, 3.4, c); box(l, -4.6, 0, 1.1, 7, 0, v % 2 ? 4.6 : 2, c); box(l, 4.6, 1, 1.1, 5, 0, 1.6, c);
    box(l, 0.5, 0.6, 6.5, 1.2, 0, 1, DARK); box(l, -1, 1.8, 1.4, 4, 0, 1.4, DARK);
  },
};

function hull(l, x, y, len, beam, z, col) {
  const p = part(l, x, y, z + 1.5), top = [[len, 0], [len * 0.55, beam * 0.8], [-len * 0.2, beam], [-len, beam * 0.72], [-len, -beam * 0.72], [-len * 0.2, -beam], [len * 0.55, -beam * 0.8]];
  const zt = q => z + 3 + (Math.abs(q[0]) / len) ** 2 * 1.4, up = top.map(q => [x + q[0], y + q[1], zt(q)]), lo = top.map(q => [x + q[0] * 0.8, y + q[1] * 0.6, z - 1]);
  face(p, up, [198, 154, 100]);
  up.forEach((q, i) => { const j = (i + 1) % up.length; face(p, [lo[i], lo[j], up[j], q], col); });
}
const SHIPS = {
  player: { hull: [140, 88, 48], sail: [250, 240, 214], masts: 2, flag: GOLD },
  brig: { hull: [128, 72, 44], sail: [250, 240, 214], masts: 2, size: 18.5, flag: GOLD },
  merchantman: { hull: [164, 108, 58], sail: [246, 228, 186], masts: 3, size: 21, beam: 1.2, flag: GOLD },
  frigate: { hull: [84, 50, 40], sail: [250, 240, 214], masts: 3, size: 23, flag: GOLD },
  trader: { hull: [156, 104, 60], sail: [236, 212, 164], masts: 2, flag: [214, 180, 114] },
  raider: { hull: [66, 48, 42], sail: [186, 50, 40], masts: 2, flag: [40, 30, 28] },
  warden: { hull: [66, 86, 112], sail: [128, 176, 216], masts: 3, flag: [54, 122, 198] },
};
function ship(l, kind, sailLevel) {
  const s = SHIPS[kind], L = s.size ?? (s.masts === 3 ? 20 : 16), up = Math.max(0, L - 20);
  hull(l, 0, 0, L, L * 0.3 * (s.beam ?? 1), 0.4, s.hull);
  box(l, -L * 0.78, 0, L * 0.36, L * 0.36, 3.4, 6, s.hull, { wins: 1 });
  const at = s.masts === 3 ? [-0.5, 0.02, 0.52] : [-0.34, 0.32];
  for (const [i, f] of at.entries()) {
    const x = f * L, h = 22 + up + (i === 1 ? 3 : 0);
    pole(l, x, 0, 3, h, 0.4);
    const drop = [0.12, 0.55, 1][sailLevel], half = L * 0.34;
    for (const [z, hh, k] of [[h - 3, 7, 0.8], [h - 10.4, 8, 1]]) {
      const b = z - hh * drop, belly = 2.6 * drop;
      sheet(l, [[x + 0.6, -half * k, z], [x + 0.6 + belly * 0.5, 0, z], [x + 0.6, half * k, z], [x + 0.6 + belly * 0.6, half * k * 1.06, (z + b) / 2], [x + 0.8, half * k * 1.05, b], [x + 0.8 + belly, 0, b], [x + 0.8, -half * k * 1.05, b], [x + 0.6 + belly * 0.6, -half * k * 1.06, (z + b) / 2]], s.sail);
    }
    if (i === 0) sheet(l, [[x, 0, h + 2.4], [x - 5, 0.5, h + 1.2], [x, 0, h]], s.flag);
  }
}

const cache = new Map(), keys = new Map();
export function model(type, v = 0, level = 0, cove = false) {
  const key = `${type}|${v}|${level}|${cove}`;
  let m = cache.get(key);
  if (!m) {
    m = [];
    if (SHIPS[type]) ship(m, type, level); else BUILD[type](m, v, level, cove);
    cache.set(key, m); keys.set(m, key);
  }
  return m;
}

/**
 * Draw a model standing at `at` = {x, y, z, a}. `cam.project(x, y, z)` gives screen [x, y]; `cam.eye` is either
 * a position (perspective) or, with `cam.parallel`, a direction towards the viewer. `haze` fades it into the air.
 */
export function drawModel(g, m, at, cam, { haze = 0, hazeCol = [226, 218, 196], ink = 1 } = {}) {
  const c = Math.cos(at.a), s = Math.sin(at.a), z0 = at.z ?? 0, e = cam.eye;
  const depth = p => {
    const x = at.x + p.c[0] * c - p.c[1] * s, y = at.y + p.c[0] * s + p.c[1] * c, z = z0 + p.c[2];
    return cam.parallel ? x * e[0] + y * e[1] + z * e[2] : -((x - e[0]) ** 2 + (y - e[1]) ** 2 + (z - e[2]) ** 2);
  };
  const order = m.map(p => [depth(p), p]).sort((a, b) => a[0] - b[0]);
  g.lineJoin = 'round'; g.lineWidth = ink;
  for (const [, p] of order) for (const f of p.f) {
    let n = [f.n[0] * c - f.n[1] * s, f.n[0] * s + f.n[1] * c, f.n[2]];
    const w = f.pts.map(([x, y, z]) => [at.x + x * c - y * s, at.y + x * s + y * c, z0 + z]), q = w[0];
    const facing = cam.parallel ? n[0] * e[0] + n[1] * e[1] + n[2] * e[2] : n[0] * (e[0] - q[0]) + n[1] * (e[1] - q[1]) + n[2] * (e[2] - q[2]);
    if (facing <= 0) { if (!f.flat) continue; n = n.map(k => -k); }
    g.beginPath();
    for (let i = 0; i < w.length; i++) { const [sx, sy] = cam.project(...w[i]); if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); }
    g.closePath();
    g.fillStyle = rgb(mix(lit(f.col, n), hazeCol, haze)); g.fill();
    if (ink > 0 && f.ink) { g.strokeStyle = rgb(mix(INK, hazeCol, haze), 0.72); g.stroke(); }
  }
}

// --- Bird's-eye sprites, for the sea map and the chart ---
const RES = 3, ANGLES = 32;
const bird = { parallel: true, eye: [0, 0.7, 1], project: (x, y, z) => [x, y - z * 0.72] };
const sprites = new Map();
/** A model pre-drawn from above. Returns { canvas, half, rise }, sized in world px. */
export function sprite(type, v, level, cove, a) {
  const ai = ((Math.round(a / TAU * ANGLES) % ANGLES) + ANGLES) % ANGLES, key = `${type}|${v}|${level}|${cove}|${ai}`;
  let s = sprites.get(key);
  if (s) return s;
  const m = model(type, v, level, cove), at = { x: 0, y: 0, a: ai / ANGLES * TAU };
  let half = 4, top = 4;
  for (const p of m) for (const f of p.f) for (const q of f.pts) { half = Math.max(half, Math.hypot(q[0], q[1]) + 3); top = Math.max(top, q[2]); }
  half += top * 0.45;
  const rise = top * 0.72;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(half * 2 * RES); canvas.height = Math.ceil((half * 2 + rise) * RES);
  const g = canvas.getContext('2d');
  g.setTransform(RES, 0, 0, RES, half * RES, (half + rise) * RES);
  // Cast shadow: each face pushed along the sunlight on to the ground
  const c = Math.cos(at.a), sn = Math.sin(at.a);
  g.fillStyle = '#000';
  for (const p of m) for (const f of p.f) {
    g.beginPath();
    f.pts.forEach(([x, y, z], i) => g[i ? 'lineTo' : 'moveTo'](x * c - y * sn + z * 0.5, x * sn + y * c + z * 0.24));
    g.closePath(); g.fill();
  }
  g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(38, 36, 52, 0.34)'; g.fillRect(-half, -half - rise, half * 2, half * 2 + rise);
  g.globalCompositeOperation = 'source-over';
  drawModel(g, m, at, bird, { ink: 0.45 });
  sprites.set(key, s = { canvas, half, rise });
  return s;
}
export function drawSprite(g, type, x, y, a = 0, { v = 0, level = 0, cove = false, scale = 1 } = {}) {
  const s = sprite(type, v, level, cove, a);
  g.drawImage(s.canvas, x - s.half * scale, y - (s.half + s.rise) * scale, s.half * 2 * scale, (s.half * 2 + s.rise) * scale);
}

// --- Eye-level sprites, for the spyglass and harbour ---
const SIDE_ANGLES = 48, HAZES = 8, GROW = 1.2, MAX_SIDE = 900, sides = new Map();
/** Draw a model as seen from a distance: `a` is its angle relative to the line of sight, `k` its size in screen px per world px. */
export function drawFromAfar(g, m, x, y, a, k, haze) {
  const ai = ((Math.round(a / TAU * SIDE_ANGLES) % SIDE_ANGLES) + SIDE_ANGLES) % SIDE_ANGLES, ki = Math.ceil(Math.log(k) / Math.log(GROW)), hi = Math.round(haze * HAZES);
  const key = `${keys.get(m)}|${ai}|${ki}|${hi}`, res = GROW ** ki;
  let s = sides.get(key);
  if (!s) {
    let half = 4, top = 4;
    for (const p of m) for (const f of p.f) for (const q of f.pts) { half = Math.max(half, Math.hypot(q[0], q[1]) + 1.5); top = Math.max(top, q[2] + 1.5); }
    const low = 4 + half * 0.14, canvas = document.createElement('canvas');
    canvas.width = Math.ceil(half * 2 * res); canvas.height = Math.ceil((top + low) * res);
    const c = canvas.getContext('2d');
    c.setTransform(res, 0, 0, res, half * res, top * res);
    // Looking along +x from slightly above: across is y, up is z
    drawModel(c, m, { x: 0, y: 0, a: ai / SIDE_ANGLES * TAU }, { parallel: true, eye: [-1, 0, 0.12], project: (px, py, pz) => [py, -pz - px * 0.12] }, { haze: hi / HAZES, ink: res < 0.45 ? 0 : Math.min(0.4, 1.5 / res) });
    s = { canvas, half, top, low };
    if (sides.size >= MAX_SIDE) sides.clear();
    sides.set(key, s);
  }
  g.drawImage(s.canvas, x - s.half * k, y - s.top * k, s.half * 2 * k, (s.top + s.low) * k);
}
