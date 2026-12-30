// The solids every model is put together from. A model is a list of convex parts, each a list of flat faces.
// Model space: x along the street or towards the bow, y towards the back or to starboard, z up, in world px.
// Every part has a grade: 0 is the plain body of the thing, always drawn, 1 what can be made out from the masthead, and 2 what only
// shows close up. Only the body throws a shadow, unless a part is marked `cast`.
import { TAU } from '../config.js';
import { TIMBER, DARK, FLAG, mix } from './style.js';

export const WINDOW = [84, 78, 84], GLOW = [250, 206, 118], TRIM = [250, 242, 222];
/** A fixed "random" number for the n-th detail of something, so that a model always looks the same. */
export const chance = n => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };
export const lighter = (c, t) => mix(c, [255, 246, 226], t), darker = (c, t) => mix(c, [44, 30, 28], t);
const varied = (c, n, by = 0.16) => { const r = chance(n) - 0.5; return r > 0 ? lighter(c, r * by * 2) : darker(c, -r * by * 2); };

export const part = (list, x, y, z) => { const p = { c: [x, y, z], f: [], grade: list.grade ?? 0, far: !!list.far, cast: !list.grade || !!list.cast }; list.push(p); return p; };
export function fine(list, fn, grade = 1, cast = false) { const was = list.grade, did = list.cast; list.grade = Math.max(was ?? 0, grade); list.cast = cast; fn(); list.grade = was; list.cast = did; }
export const tiny = (list, fn) => fine(list, fn, 2);
/** The plainer stand-in for something of grade 1, used only from far away. */
export function far(list, fn) { list.far = true; fn(); list.far = false; }
/** `lift` moves a face out a little, for paint, windows and doors that lie on a wall. `flat` faces are seen from both sides. */
export function face(p, pts, col, { lift = 0, flat = false } = {}) {
  const [a, b, c] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const m = Math.hypot(...n) || 1, [cx, cy, cz] = p.c;
  if (n[0] * (a[0] - cx) + n[1] * (a[1] - cy) + n[2] * (a[2] - cz) < 0) n = n.map(q => -q);
  p.f.push({ pts, n: n.map(q => q / m), col, lift, flat });
}

const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Rows of tiles, shingles or planks on the slope from edge ab up to edge dc, each row lapping over the one below. */
export function courses(list, inside, a, b, c, d, rows, across, col, by = 0.2) {
  const p = part(list, ...inside), seed = a[0] * 3 + a[1] * 7 + c[2];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const m = Math.hypot(...n) || 1;
  if (n[0] * (a[0] - inside[0]) + n[1] * (a[1] - inside[1]) + n[2] * (a[2] - inside[2]) < 0) n = n.map(q => -q);
  const out = (q, k) => q.map((v, i) => v + n[i] / m * k), at = (s, t, k) => out(between(between(a, b, s), between(d, c, s), t), k);
  for (let r = 0; r < rows; r++) {
    const t0 = r / rows, t1 = Math.min(1, (r + 1) / rows + 0.02);
    for (let i = 0; i < across; i++) face(p, [at(i / across, t0, 0.42), at((i + 1) / across, t0, 0.42), at((i + 1) / across, t1, 0.1), at(i / across, t1, 0.1)], varied(col, seed + r * 31 + i * 7, by));
    face(p, [at(0, t0, 0), at(1, t0, 0), at(1, t0, 0.42), at(0, t0, 0.42)], darker(col, 0.3));
  }
}

/** One window: glass, and close up a frame, bars, a sill, and shutters or flowers. `at(t, z)` walks along the wall, `out` faces away from it. */
function windowAt(list, p, at, t, len, z, tall, glass, out, { shutters, flowers }) {
  const w = 0.8 / len, quad = (q, t0, t1, lo, hi, col, lift) => face(q, [at(t0, lo), at(t1, lo), at(t1, hi), at(t0, hi)], col, { lift });
  quad(p, t - w, t + w, z, z + tall, glass, 0.12);
  fine(list, () => {
    const q = part(list, ...p.c);
    quad(q, t - w * 1.35, t + w * 1.35, z - 0.25, z + tall + 0.3, TRIM, 0.06);
    if (shutters) for (const s of [-1, 1]) quad(q, t + s * w * 1.35, t + s * w * 2.3, z - 0.2, z + tall + 0.2, shutters, 0.2);
  });
  tiny(list, () => {
    const q = part(list, ...p.c);
    quad(q, t - 0.09 / len, t + 0.09 / len, z, z + tall, TRIM, 0.17); quad(q, t - w, t + w, z + tall * 0.52, z + tall * 0.52 + 0.17, TRIM, 0.17);
    if (shutters) for (const s of [-1, 1]) { quad(q, t + s * w * 1.5, t + s * w * 2.15, z + tall * 0.5, z + tall * 0.5 + 0.15, darker(shutters, 0.35), 0.26); }
    const [x, y] = at(t, 0), wide = 2.3, deep = flowers ? 0.8 : 0.5, sill = (z0, z1, dp, col, ww = wide) => box(list, x + out[0] * dp / 2, y + out[1] * dp / 2, out[0] ? dp : ww, out[0] ? ww : dp, z0, z1, col);
    sill(z - 0.45, z - 0.2, deep, TRIM);
    if (flowers) { sill(z - 0.2, z + 0.25, 0.6, [104, 138, 66], 2); for (const k of [-0.6, 0.1, 0.7]) box(list, x + out[0] * 0.5 + out[1] * k, y + out[1] * 0.5 + out[0] * k, 0.42, 0.42, z + 0.1, z + 0.5, flowers); }
  });
}

/** Walls, with `wins` storeys of windows. `beams` gives them a timber frame, `base` a stone foot, `quoins` dressed stone corners. */
export function box(list, x, y, w, d, z0, z1, col, { top = col, wins = 0, door = false, beams = false, shutters = null, flowers = null, base = null, quoins = null, doorCol = DARK } = {}) {
  const p = part(list, x, y, (z0 + z1) / 2), a = x - w / 2, b = x + w / 2, c = y - d / 2, e = y + d / 2, tall = z1 - z0;
  face(p, [[a, c, z1], [b, c, z1], [b, e, z1], [a, e, z1]], top);
  const sides = [[[a, c], [b, c], [0, -1]], [[b, c], [b, e], [1, 0]], [[b, e], [a, e], [0, 1]], [[a, e], [a, c], [-1, 0]]];
  sides.forEach(([p0, p1, out], side) => {
    face(p, [[...p0, z0], [...p1, z0], [...p1, z1], [...p0, z1]], col);
    const at = (t, z) => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, z], len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const quad = (q, t0, t1, lo, hi, cl, lift = 0.12) => face(q, [at(t0, lo), at(t1, lo), at(t1, hi), at(t0, hi)], cl, { lift });
    if (beams) {
      const lo = z0 + tall * 0.45, f = 0.5 / len;
      for (const t of [0, 0.31, 0.62, 0.93]) quad(p, t, t + 0.07, lo, z1, TIMBER, 0.05);
      fine(list, () => { const q = part(list, ...p.c); quad(q, 0, 1, lo - 0.3, lo + 0.3, TIMBER, 0.08); quad(q, 0, 1, z1 - 0.7, z1, TIMBER, 0.08); for (const [t0, t1] of [[0.07, 0.29], [0.93, 0.71]]) face(q, [at(t0 - f, lo), at(t0 + f, lo), at(t1 + f, z1 - 0.4), at(t1 - f, z1 - 0.4)], TIMBER, { lift: 0.04 }); });
    }
    if (base) tiny(list, () => { const q = part(list, ...p.c); for (let i = 0, n = Math.max(2, Math.round(len / 2.4)); i < n; i++) quad(q, i / n, (i + 1) / n, z0, z0 + 0.75 + chance(i + side * 9) * 0.3, varied(base, i + side * 5), 0.09); });
    if (quoins) tiny(list, () => { const q = part(list, ...p.c); for (let i = 0, n = Math.floor(tall / 1.1); i < n; i++) for (const t of [0, 1]) { const wide = (i % 2 ? 1.3 : 0.8) / len; quad(q, t ? 1 - wide : 0, t ? 1 : wide, z0 + i * 1.1 + 0.06, z0 + i * 1.1 + 1.04, varied(quoins, i + side * 3), 0.07); } });
    const n = Math.max(1, Math.round(len / 5));
    for (let r = 0; r < wins; r++) for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, z = z0 + tall * (r + 0.45) / wins, high = Math.min(1.7, tall / wins * 0.42);
      if (!(door && r === 0 && i === 0)) { windowAt(list, p, at, t, len, z, high, (i + r) % 3 ? WINDOW : GLOW, out, { shutters: len / n > 3.6 ? shutters : null, flowers: r === wins - 1 && side === 0 && (wins > 1 || i % 2) ? flowers : null }); continue; }
      quad(p, t - 1.1 / len, t + 1.1 / len, z0, z0 + 3.2, doorCol);
      tiny(list, () => { // frame, planks, a knob and a step
        const q = part(list, ...p.c), [dx, dy] = at(t, 0);
        quad(q, t - 1.5 / len, t + 1.5 / len, z0, z0 + 3.65, darker(TIMBER, 0.15), 0.06); for (const k of [-0.36, 0.36]) quad(q, t + (k - 0.05) / len, t + (k + 0.05) / len, z0, z0 + 3.2, darker(doorCol, 0.4), 0.16); quad(q, t + 0.68 / len, t + 0.88 / len, z0 + 1.4, z0 + 1.6, [226, 180, 88], 0.2);
        box(list, dx + out[0] * 0.55, dy + out[1] * 0.55, out[0] ? 1.1 : 3, out[0] ? 3 : 1.1, z0, z0 + 0.35, [198, 186, 162]);
      });
    }
  });
  return p;
}
export function gable(list, x, y, w, d, z, rh, col, wall, { rows = 4, attic = false, thatch = false } = {}) {
  const inside = [x, y, z + rh * 0.3], p = part(list, ...inside), a = x - w / 2 - 0.9, b = x + w / 2 + 0.9, c = y - d / 2 - 1, e = y + d / 2 + 1, t = z + rh, lo = z - 0.5;
  face(p, [[a, c, lo], [b, c, lo], [b, y, t], [a, y, t]], col);
  face(p, [[a, e, lo], [b, e, lo], [b, y, t], [a, y, t]], col);
  face(p, [[a + 0.6, c, lo], [a + 0.6, e, lo], [a + 0.6, y, t]], wall);
  face(p, [[b - 0.6, c, lo], [b - 0.6, e, lo], [b - 0.6, y, t]], wall);
  fine(list, () => {
    const across = Math.max(3, Math.round(w / 2.6));
    for (const k of [c, e]) courses(list, inside, [a, k, lo], [b, k, lo], [b, y, t], [a, y, t], thatch ? 3 : rows, across, col, thatch ? 0.12 : 0.24);
    const edge = thatch ? darker(col, 0.25) : darker(TIMBER, 0.1);
    for (const X of [a + 0.15, b - 0.15]) for (const k of [c, e]) line(list, [X, k, lo + 0.1], [X, y, t + 0.1], 0.3, edge);
    box(list, x, y, b - a, thatch ? 1.3 : 0.8, t - 0.05, t + (thatch ? 0.75 : 0.5), thatch ? darker(col, 0.12) : lighter(col, 0.12));
    if (attic) tiny(list, () => { for (const [X, s] of [[a + 0.6, -1], [b - 0.6, 1]]) { const q = part(list, X - s, y, z); for (const [h, col2, k] of [[0.95, TRIM, 0.05], [0.65, WINDOW, 0.1]]) face(q, [[X + s * k, y - h, z + rh * 0.36 - h], [X + s * k, y + h, z + rh * 0.36 - h], [X + s * k, y + h, z + rh * 0.36 + h], [X + s * k, y - h, z + rh * 0.36 + h]], col2); } });
  });
}
export function hip(list, x, y, w, d, z, rh, col, over = 0.9, rows = 4) {
  const inside = [x, y, z + rh * 0.3], p = part(list, ...inside), a = x - w / 2 - over, b = x + w / 2 + over, c = y - d / 2 - over, e = y + d / 2 + over;
  const k = Math.max(0, (w - d) / 2), l = [x - k, y, z + rh], r = [x + k, y, z + rh];
  for (const Y of [c, e]) face(p, k > 0 ? [[a, Y, z], [b, Y, z], r, l] : [[a, Y, z], [b, Y, z], r], col);
  face(p, [[a, c, z], [a, e, z], l], col); face(p, [[b, c, z], [b, e, z], r], col);
  face(p, [[a, c, z], [b, c, z], [b, e, z], [a, e, z]], darker(col, 0.5));
  if (w > 6) fine(list, () => {
    for (const Y of [c, e]) courses(list, inside, [a, Y, z], [b, Y, z], r, l, rows, Math.round(w / 2.6), col, 0.24);
    for (const [X, q] of [[a, l], [b, r]]) courses(list, inside, [X, c, z], [X, e, z], q, q, rows, Math.round(d / 2.6), col, 0.24);
    for (const [X, q] of [[a, l], [b, r]]) for (const Y of [c, e]) line(list, [X, Y, z + 0.3], [q[0], q[1], q[2] + 0.3], 0.34, lighter(col, 0.12));
    if (k > 0) line(list, [l[0], y, z + rh + 0.3], [r[0], y, z + rh + 0.3], 0.4, lighter(col, 0.12));
  });
}
export function cyl(list, x, y, r0, r1, z0, z1, col, n = 10) {
  const p = part(list, x, y, (z0 + z1) / 2), ring = (r, z) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * r, y + Math.sin(i / n * TAU) * r, z]);
  const a = ring(r0, z0), b = ring(Math.max(r1, 0.01), z1);
  if (r1 > 0.1) face(p, b, col);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(p, r1 > 0.1 ? [a[i], a[j], b[j], b[i]] : [a[i], a[j], [x, y, z1]], col); }
}
/** Cloth and flags, visible from both sides. */
export function sheet(list, pts, col) {
  const c = pts.reduce((s, q) => [s[0] + q[0] / pts.length, s[1] + q[1] / pts.length, s[2] + q[2] / pts.length], [0, 0, 0]);
  face(part(list, ...c), pts, col, { flat: true });
}
/** A rope or thin spar: three-sided, so that a rigged ship stays cheap to draw. */
export function line(list, a, b, r, col) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], m = Math.hypot(...d) || 1, up = Math.abs(d[2]) / m > 0.9 ? [1, 0, 0] : [0, 0, 1];
  let u = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]; const k = Math.hypot(...u); u = u.map(q => q / k);
  const v = [(d[1] * u[2] - d[2] * u[1]) / m, (d[2] * u[0] - d[0] * u[2]) / m, (d[0] * u[1] - d[1] * u[0]) / m], p = part(list, ...between(a, b, 0.5));
  const ring = q => [0, 1, 2].map(i => { const c = Math.cos(i / 3 * TAU) * r, s = Math.sin(i / 3 * TAU) * r; return q.map((z, j) => z + u[j] * c + v[j] * s); }), A = ring(a), B = ring(b);
  for (let i = 0; i < 3; i++) face(p, [A[i], A[(i + 1) % 3], B[(i + 1) % 3], B[i]], col);
}
export const pole = (list, x, y, z0, z1, r = 0.4, col = TIMBER) => box(list, x, y, r * 2, r * 2, z0, z1, col);
/** A flag rippling away from its pole. */
export function banner(list, x, y, z, long, tall, col) {
  const at = (t, k) => [x + t * long, y + Math.sin(t * 5) * long * 0.09, z - t * long * 0.16 - k * tall * (1 - t * 0.2)];
  for (let i = 0; i < 4; i++) sheet(list, [at(i / 4, 0), at((i + 1) / 4, 0), at((i + 1) / 4, 1), at(i / 4, 1)], i % 2 ? darker(col, 0.13) : col);
}
export function flag(list, x, y, z, col = FLAG) { pole(list, x, y, 0, z, 0.35); fine(list, () => box(list, x, y, 1, 1, z, z + 0.8, [232, 190, 98])); banner(list, x, y, z, 6, 3.6, col); }
export function barrel(list, x, y, z, s = 1, col = [150, 100, 58]) { cyl(list, x, y, 0.7 * s, 0.86 * s, z, z + 0.9 * s, col, 7); cyl(list, x, y, 0.86 * s, 0.7 * s, z + 0.9 * s, z + 1.8 * s, col, 7); cyl(list, x, y, 0.88 * s, 0.88 * s, z + 0.75 * s, z + 1.02 * s, [70, 66, 68], 7); }
export function crate(list, x, y, z, s, col = [196, 152, 96]) { box(list, x, y, s, s, z, z + s * 0.9, col); box(list, x, y, s * 1.08, s * 1.08, z + s * 0.35, z + s * 0.55, darker(col, 0.25)); }
