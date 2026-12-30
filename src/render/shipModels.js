// Ships and boats, bow towards +x. They are drawn 1.2 times this size at sea.
import { TIMBER, DARK, mix } from './style.js';
import { part, face, fine, tiny, far, box, cyl, line, sheet, banner, barrel, crate, lighter, darker, chance, GLOW } from './parts.js';
import { figure, CREW, CAPTAIN } from './figures.js';

export const GOLD = [232, 190, 98]; // the player's colours
const DECK = [206, 166, 112], ROPE = [108, 82, 58], BRASS = [226, 180, 88], IRON = [58, 60, 66];

// `paint` is the band along the side, `guns` how many look out of each side, `crew` how many are on deck
export const SHIPS = {
  skiff: { hull: [158, 104, 60], paint: [214, 172, 92], sail: [250, 240, 214], masts: 1, size: 8.5, tall: 13, beam: 1.25, flag: GOLD, crew: 2, open: true },
  smack: { hull: [120, 84, 60], paint: [74, 122, 128], sail: [226, 176, 118], masts: 1, size: 12, tall: 18, beam: 1.15, flag: GOLD, guns: 1, crew: 3 },
  player: { hull: [140, 88, 48], paint: [222, 178, 92], sail: [250, 240, 214], masts: 2, flag: GOLD, guns: 2, crew: 5 },
  brig: { hull: [128, 72, 44], paint: [226, 186, 104], sail: [250, 240, 214], masts: 2, size: 18.5, flag: GOLD, guns: 4, crew: 6 },
  merchantman: { hull: [164, 108, 58], paint: [70, 112, 104], sail: [246, 228, 186], masts: 3, size: 21, beam: 1.2, flag: GOLD, guns: 2, crew: 6, cargo: true },
  frigate: { hull: [84, 50, 40], paint: [232, 196, 116], sail: [250, 240, 214], masts: 3, size: 23, flag: GOLD, guns: 6, crew: 8 },
  trader: { hull: [156, 104, 60], paint: [122, 148, 108], sail: [236, 212, 164], stripe: [226, 190, 128], masts: 2, flag: [214, 180, 114], guns: 1, crew: 4, cargo: true },
  raider: { hull: [66, 48, 42], paint: [140, 40, 34], sail: [186, 50, 40], masts: 2, flag: [40, 30, 28], guns: 3, crew: 7, skull: true },
  warden: { hull: [66, 86, 112], paint: [240, 232, 210], sail: [128, 176, 216], cross: [240, 246, 248], masts: 3, flag: [54, 122, 198], guns: 5, crew: 6 },
};

const width = t => t > 0 ? Math.pow(1 - Math.pow(t, 2.3), 0.8) : 1 - 0.28 * t * t;
const sheer = t => 1.4 * t * t;
const RIBS = [-1, -0.7, -0.35, 0, 0.3, 0.55, 0.76, 0.91, 1];
/** A planked hull, deck and rail. `open` leaves the deck off, `bare` the paint. Returns where the deck and the side are at `t` (-1 stern, 1 bow). */
export function hull(l, x, y, len, beam, z, col, { paint = null, open = false } = {}) {
  const LEVELS = [[-1, 0.28, 0], [0.4, 0.74, 0.1], [1.7, 0.98, 0.5], [2.5, 1.02, 0.85], [3.75, 0.95, 1]];
  const at = (t, i) => { const [h, w, s] = LEVELS[i]; return [x + t * len * (t > 0 ? 0.84 + 0.04 * i : 0.94 + 0.015 * i), w * width(t) * beam, z + h + sheer(t) * s]; };
  const p = part(l, x, y, z + 1.4), bands = [darker(col, 0.42), col, paint ?? lighter(col, 0.1), darker(col, 0.08)];
  const side = (q, k) => [q[0], y + q[1] * k, q[2]];
  for (const k of [-1, 1]) for (let r = 1; r < RIBS.length; r++) for (let i = 0; i < 4; i++)
    face(p, [side(at(RIBS[r - 1], i), k), side(at(RIBS[r], i), k), side(at(RIBS[r], i + 1), k), side(at(RIBS[r - 1], i + 1), k)], i === 1 && r % 2 ? lighter(bands[i], 0.05) : bands[i], { flat: open });
  for (let i = 0; i < 4; i++) face(p, [side(at(-1, i), -1), side(at(-1, i), 1), side(at(-1, i + 1), 1), side(at(-1, i + 1), -1)], i === 2 ? bands[2] : darker(bands[i], 0.12), { flat: open });
  const floor = open ? 1.2 : 2.9, deckAt = t => [x + t * len * 0.95, width(Math.min(t, 0.985)) * beam * (open ? 0.86 : 0.97), z + floor + (open ? 0.3 : 1) * sheer(t)];
  for (let r = 1; r < RIBS.length; r++) { // the deck, a strip of planks at a time
    const a = deckAt(RIBS[r - 1]), b = deckAt(RIBS[r]), strip = (list, n) => { const q = part(list, x, y, z - 2); for (let i = 0; i < n; i++) { const u = i / n * 2 - 1, v = (i + 1) / n * 2 - 1; face(q, [[a[0], y + a[1] * u, a[2]], [b[0], y + b[1] * u, b[2]], [b[0], y + b[1] * v, b[2]], [a[0], y + a[1] * v, a[2]]], n > 1 ? mix(DECK, i % 2 ? [150, 106, 66] : [232, 200, 150], 0.12 + chance(r * 13 + i) * 0.26) : DECK); } };
    fine(l, () => strip(l, 8)); far(l, () => strip(l, 1));
  }
  const rail = (t, k) => { const q = at(t, 4); return [q[0], y + q[1] * k, q[2] + 0.1]; };
  if (!open) for (const k of [-1, 1]) for (let r = 1; r < RIBS.length; r++) { const a = at(RIBS[r - 1], 4), b = at(RIBS[r], 4); sheet(l, [[a[0], y + a[1] * 0.96 * k, a[2]], [b[0], y + b[1] * 0.96 * k, b[2]], [b[0], y + b[1] * 0.96 * k, b[2] - 0.9], [a[0], y + a[1] * 0.96 * k, a[2] - 0.9]], lighter(col, 0.25)); }
  fine(l, () => {
    for (const k of [-1, 1]) for (let r = 1; r < RIBS.length; r++) line(l, rail(RIBS[r - 1], k), rail(RIBS[r], k), 0.26, lighter(col, 0.34));
    line(l, rail(-1, -1), rail(-1, 1), 0.26, lighter(col, 0.34));
    for (const k of [-1, 1]) for (let r = 1; r < RIBS.length; r++) { const a = side(at(RIBS[r - 1], 1), k), b = side(at(RIBS[r], 1), k); line(l, a, b, 0.14, darker(col, 0.3)); } // a seam at the waterline
  });
  return { deckAt, side: (t, i = 3) => at(t, i), rail };
}

/** A square sail hung from a yard, `drop` of its full length let out. */
function sail(l, x, z, half, tall, drop, s, seed) {
  const yard = z + (drop < 0.2 ? 0.6 : 0.2); line(l, [x + 0.5, -half * 1.12, yard], [x + 0.5, half * 1.12, yard], 0.32, darker(TIMBER, 0.12));
  if (drop < 0.2) { // rolled up and tied to the yard
    for (let i = 0; i < 4; i++) line(l, [x + 0.7, half * (i / 2 - 1), z - 0.35], [x + 0.7, half * ((i + 1) / 2 - 1), z - 0.35 - (i === 0 || i === 2 ? 0.15 : 0)], 0.68, i % 2 ? s.sail : darker(s.sail, 0.08));
    fine(l, () => { for (const k of [-0.75, -0.25, 0.25, 0.75]) box(l, x + 0.7, half * k, 1.35, 0.16, z - 1.05, z + 0.3, ROPE); });
    return;
  }
  const deep = tall * drop, at = (u, v) => [x + 0.7 + Math.sin(Math.PI * (0.12 + u * 0.76)) * Math.sin(Math.PI * (0.1 + v * 0.75)) * 3.4 * drop, half * (u * 2 - 1) * (1 + v * 0.12), z - v * deep + Math.sin(Math.PI * u) * v * deep * 0.09];
  const grid = (n, m) => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const cross = s.cross && (i === n >> 1 || n > 2 && j === 1), c = cross ? s.cross : s.stripe && i % 2 ? s.stripe : s.sail;
    sheet(l, [at(i / n, j / m), at((i + 1) / n, j / m), at((i + 1) / n, (j + 1) / m), at(i / n, (j + 1) / m)], (i + j + seed) % 2 && !cross ? darker(c, 0.05) : c);
  } };
  fine(l, () => grid(5, 3), 1, true);
  tiny(l, () => {
    for (const u of [0, 1]) line(l, at(u, 0), at(u, 1), 0.09, ROPE); line(l, at(0, 1), at(0.5, 1), 0.09, ROPE); line(l, at(0.5, 1), at(1, 1), 0.09, ROPE);
    for (let i = 1; i < 10; i++) { const a = at(i / 10, 0.3); sheet(l, [[a[0] + 0.14, a[1] - 0.06, a[2]], [a[0] + 0.14, a[1] + 0.06, a[2]], [a[0] + 0.14, a[1] + 0.06, a[2] - 0.7], [a[0] + 0.14, a[1] - 0.06, a[2] - 0.7]], darker(s.sail, 0.35)); } // reef points
  });
  far(l, () => grid(2, 2));
}
/** The black flag's emblem, `size` across, on the upright plane where `at(u, v)` lies. */
function skull(l, at, size) {
  const bone = [238, 230, 212], quad = (u, v, w, h, c) => sheet(l, [at((u - w) * size, (v - h) * size), at((u + w) * size, (v - h) * size), at((u + w) * size, (v + h) * size), at((u - w) * size, (v + h) * size)], c);
  for (const k of [-1, 1]) sheet(l, [at(-0.5 * size, (-0.42 * k - 0.07) * size), at(-0.5 * size, (-0.42 * k + 0.07) * size), at(0.5 * size, (0.42 * k + 0.07) * size), at(0.5 * size, (0.42 * k - 0.07) * size)], bone);
  quad(0, 0.12, 0.25, 0.22, bone); quad(0, -0.16, 0.15, 0.1, bone);
}

function openBoat(l, s, L, B, h) {
  const { deckAt } = h;
  for (const t of [-0.55, -0.05, 0.45]) { const [x, w, z] = deckAt(t); box(l, x, 0, 1.3, w * 2, z + 1.1, z + 1.4, lighter(s.hull, 0.3)); }
  fine(l, () => {
    for (const k of [-1, 1]) line(l, [-3.5, k * (B + 2.6), 2.2], [1.5, k * B * 0.5, 3.6], 0.17, lighter(TIMBER, 0.2)), box(l, -3.6, k * (B + 2.7), 1.8, 0.3, 1.9, 2.3, lighter(TIMBER, 0.2)); // oars
    crate(l, 4.4, 0.4, 1.7, 1.4); barrel(l, -1.9, -0.8, 1.7, 0.7); box(l, -L - 0.3, 0, 0.5, 0.4, 0.6, 4.2, darker(s.hull, 0.2));
    figure(l, -5.6, 0, 1.9, 0, 0.72, CAPTAIN); figure(l, 1.4, 0.6, 1.8, 0.4, 0.68, CREW[0]);
  });
}
function fittings(l, s, L, B, h) {
  const { deckAt, side } = h, big = L > 14, up = big ? 2.4 : 1.3, brow = -0.52;
  // The quarterdeck, with the captain's cabin and its windows underneath
  const p = part(l, -L * 0.75, 0, 4.4), stern = side(-1, 4), front = side(brow, 4), top = Math.max(stern[2], front[2]) + up;
  const S = [[stern[0] - 0.3, stern[1] * 0.93], [front[0], front[1] * 0.94]];
  face(p, [[S[0][0], -S[0][1], top], [S[1][0], -S[1][1], top], [S[1][0], S[1][1], top], [S[0][0], S[0][1], top]], DECK);
  for (const k of [-1, 1]) face(p, [[...[S[0][0], S[0][1] * k], stern[2]], [S[1][0], S[1][1] * k, front[2]], [S[1][0], S[1][1] * k, top], [S[0][0], S[0][1] * k, top]], s.hull);
  face(p, [[S[0][0], -S[0][1], stern[2]], [S[0][0], S[0][1], stern[2]], [S[0][0], S[0][1], top], [S[0][0], -S[0][1], top]], lighter(s.hull, 0.08));
  face(p, [[S[1][0], -S[1][1], 3], [S[1][0], S[1][1], 3], [S[1][0], S[1][1], top], [S[1][0], -S[1][1], top]], lighter(s.hull, 0.2));
  const panes = big ? 4 : 2;
  for (let i = 0; i < panes; i++) { const y = ((i + 0.5) / panes * 2 - 1) * S[0][1] * 0.82, w = S[0][1] * 0.6 / panes, X = S[0][0] - 0.1; for (const [g, c, q] of [[0.22, s.paint, 0], [0, GLOW, -0.06]]) face(p, [[X + q, y - w - g, top - up + 0.2 - g], [X + q, y + w + g, top - up + 0.2 - g], [X + q, y + w + g, top - 0.4 + g], [X + q, y - w - g, top - 0.4 + g]], c); }
  fine(l, () => {
    // Balustrade, lantern, wheel, stairs and a door
    for (const k of [-1, 1]) { line(l, [S[0][0], S[0][1] * k, top + 1.15], [S[1][0], S[1][1] * k, top + 1.15], 0.16, s.paint); for (let i = 0; i < 5; i++) { const f = i / 4; box(l, S[0][0] + (S[1][0] - S[0][0]) * f, (S[0][1] + (S[1][1] - S[0][1]) * f) * k, 0.24, 0.24, top, top + 1.1, lighter(s.hull, 0.3)); } }
    line(l, [S[0][0], -S[0][1], top + 1.15], [S[0][0], S[0][1], top + 1.15], 0.16, s.paint); for (let i = 1; i < 5; i++) box(l, S[0][0], S[0][1] * (i / 2.5 - 1), 0.24, 0.24, top, top + 1.1, lighter(s.hull, 0.3));
    line(l, [S[1][0], -S[1][1], top + 1.15], [S[1][0], -S[1][1] * 0.3, top + 1.15], 0.16, s.paint); line(l, [S[1][0], S[1][1] * 0.3, top + 1.15], [S[1][0], S[1][1], top + 1.15], 0.16, s.paint);
    for (const k of big ? [-0.6, 0.6] : [0]) { box(l, S[0][0] - 0.3, k * S[0][1], 0.2, 0.2, top, top + 2, BRASS); cyl(l, S[0][0] - 0.3, k * S[0][1], 0.4, 0.5, top + 1.9, top + 2.7, GLOW, 6); cyl(l, S[0][0] - 0.3, k * S[0][1], 0.55, 0, top + 2.7, top + 3.2, BRASS, 6); }
    const wx = S[1][0] - 1.6; box(l, wx, 0, 0.5, 0.5, top, top + 1.2, TIMBER); for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI; line(l, [wx - 0.35, Math.cos(a) * 0.95, top + 1.4 + Math.sin(a) * 0.95], [wx - 0.35, -Math.cos(a) * 0.95, top + 1.4 - Math.sin(a) * 0.95], 0.1, darker(TIMBER, 0.2)); }
    for (let i = 0; i < 4; i++) box(l, S[1][0] + 0.4 + i * 0.45, S[1][1] * 0.62, 0.5, 1.5, 3, top - 0.1 - i * (top - 3) / 4, lighter(TIMBER, 0.12));
    face(part(l, S[1][0] - 1, 0, 4), [[S[1][0] + 0.08, -0.7, 3], [S[1][0] + 0.08, 0.7, 3], [S[1][0] + 0.08, 0.7, top - 0.35], [S[1][0] + 0.08, -0.7, top - 0.35]], DARK);
    // Rudder, figurehead, anchors
    box(l, -L * 1.0 - 0.7, 0, 0.9, 0.35, -0.8, 3.6, darker(s.hull, 0.25)); const bow = side(1, 4); cyl(l, bow[0] + 0.7, 0, 0.35, 0.5, bow[2] - 1.6, bow[2] - 0.5, s.paint, 6); cyl(l, bow[0] + 0.95, 0, 0.36, 0.2, bow[2] - 0.5, bow[2] + 0.2, s.paint, 6);
    for (const k of [-1, 1]) { const q = side(0.8, 3); line(l, [q[0], k * (q[1] + 0.3), q[2] + 0.4], [q[0], k * (q[1] + 0.35), q[2] - 1.6], 0.14, IRON); line(l, [q[0] - 0.75, k * (q[1] + 0.35), q[2] - 1.1], [q[0] + 0.75, k * (q[1] + 0.35), q[2] - 1.1], 0.13, IRON); }
  });
  // Guns: a port with its lid up, and the muzzle showing
  const guns = s.guns ?? 0, spot = i => -0.42 + (guns === 1 ? 0.5 : i / (guns - 1)) * (0.98 - (guns < 4 ? 0.2 : 0)) + (guns < 4 ? 0.1 : 0);
  for (const k of [-1, 1]) for (let i = 0; i < guns; i++) {
    const t = spot(i), q = side(t, 3), y = k * (q[1] + 0.06), z = q[2] - 0.15;
    const g = part(l, q[0], 0, z); face(g, [[q[0] - 0.55, y, z - 0.45], [q[0] + 0.55, y, z - 0.45], [q[0] + 0.55, y, z + 0.5], [q[0] - 0.55, y, z + 0.5]], [34, 26, 26], { lift: 0.1 });
    fine(l, () => { sheet(l, [[q[0] - 0.6, y, z + 0.55], [q[0] + 0.6, y, z + 0.55], [q[0] + 0.6, y + k * 0.7, z + 0.95], [q[0] - 0.6, y + k * 0.7, z + 0.95]], s.paint); line(l, [q[0], y - k * 0.4, z], [q[0], y + k * 1.15, z + 0.12], 0.27, IRON); line(l, [q[0], y + k * 0.95, z + 0.11], [q[0], y + k * 1.2, z + 0.12], 0.34, IRON); });
  }
  fine(l, () => {
    const D = t => deckAt(t)[2];
    // Hatch, capstan, and what is stowed on deck
    const hx = -0.18 * L; box(l, hx, 0, 3, 2.6, D(-0.18), D(-0.18) + 0.45, TIMBER, { top: [70, 52, 42] }); for (let i = -1; i <= 1; i++) { box(l, hx + i * 0.95, 0, 0.2, 2.6, D(-0.18) + 0.4, D(-0.18) + 0.58, lighter(TIMBER, 0.3)); box(l, hx, i * 0.8, 3, 0.2, D(-0.18) + 0.4, D(-0.18) + 0.56, lighter(TIMBER, 0.3)); }
    if (L > 11) { cyl(l, 0.62 * L, 0, 0.6, 0.45, D(0.62), D(0.62) + 1, TIMBER, 7); cyl(l, 0.62 * L, 0, 0.7, 0.7, D(0.62) + 1, D(0.62) + 1.3, BRASS, 7); }
    for (let i = 0; i < (big ? 3 : 1); i++) barrel(l, -L * 0.4 + 0.6, B * (0.66 - i * 0.34), D(-0.4), 0.62);
    if (s.cargo) { crate(l, L * 0.16, -B * 0.5, D(0.16), 1.6); crate(l, L * 0.16 + 1.8, -B * 0.52, D(0.2), 1.4); crate(l, L * 0.16 + 0.3, -B * 0.5, D(0.16) + 1.45, 1.1); barrel(l, L * 0.2, B * 0.6, D(0.2), 0.75); barrel(l, L * 0.2 + 1.4, B * 0.6, D(0.2), 0.75); }
    else if (big) { const [bx, by, bz] = [L * 0.15, 0, D(0.15) + 0.5]; for (const k of [-1, 1]) sheet(l, [[bx - 2.4, by + k * 0.8, bz + 0.8], [bx + 1.2, by + k * 0.9, bz + 0.8], [bx + 2.6, by, bz + 0.9], [bx + 1.8, by, bz - 0.1], [bx - 2.2, by + k * 0.3, bz - 0.2]], [222, 200, 160]); for (const q of [-1.2, 0.6]) box(l, bx + q, 0, 0.5, 1.5, bz + 0.4, bz + 0.6, TIMBER); } // the ship's boat
    // Hands on deck, one of them at the wheel
    figure(l, S[1][0] - 2.7, 0, top, 0, 0.74, s.flag === GOLD ? CAPTAIN : { ...CREW[s.masts % 4], hat: 'tricorn', hatCol: [44, 38, 40] });
    const spots = [[0.44, -0.5, 1.2], [-0.05, 0.62, -1.4], [0.72, 0.3, 0.2], [-0.32, -0.6, 2.4], [0.3, 0.55, 3.4], [0.05, -0.66, -1.7], [0.52, 0.12, 2.6]];
    for (let i = 0; i < Math.min(spots.length, (s.crew ?? 3) - 1); i++) { const [t, k, a] = spots[i]; figure(l, t * L, k * deckAt(t)[1], D(t), a, 0.68, s.skull ? { ...CREW[(i + 2) % 4], hat: i % 2 ? 'scarf' : 'tricorn', hatCol: i % 2 ? [168, 40, 34] : [40, 34, 34], coat: i % 2 ? [92, 78, 70] : [120, 50, 44] } : CREW[i % 4]); }
  });
}

export function ship(l, kind, sailLevel) {
  const s = SHIPS[kind], L = s.size ?? (s.masts === 3 ? 20 : 16), B = L * 0.3 * (s.beam ?? 1), tallest = Math.max(0, L - 20);
  const h = hull(l, 0, 0, L, B, 0.4, s.hull, { paint: s.paint, open: s.open });
  if (s.open) openBoat(l, s, L, B, h); else fittings(l, s, L, B, h);
  const at = s.masts === 3 ? [-0.5, 0.02, 0.52] : s.masts === 1 ? [0.12] : [-0.34, 0.32], k = (s.tall ?? 22) / 22, drop = [0.12, 0.55, 1][sailLevel], tops = [], WOOD = lighter(TIMBER, 0.1);
  for (const [i, f] of at.entries()) {
    const x = f * L, top = 22 * k + tallest + (i === 1 ? 3 : 0), half = L * 0.34, foot = 1.4; tops.push([x, top]);
    cyl(l, x, 0, 0.55 * Math.max(0.7, k), 0.3, foot, top, WOOD, 6);
    sail(l, x, top - 3 * k, half * 0.8, 7 * k, drop, s, i); sail(l, x, top - 10.4 * k, half, 8 * k, drop, s, i + 1);
    if (s.skull && drop > 0.5 && i === s.masts - 1) fine(l, () => { for (const q of [4.35, 3.7]) skull(l, (u, v) => [x + q * drop, u, top - 14.4 * k + v + (1 - drop) * 3], 5.4 * drop); });
    banner(l, x, 0, top + 2.6, i === 0 ? 5.6 : 3.4, i === 0 ? 2.7 : 0.9, s.flag); box(l, x, 0, 0.3, 0.3, top, top + 2.7, WOOD);
    fine(l, () => {
      if (s.skull && i === 0) for (const e of [0.35, -0.35]) skull(l, (u, v) => [x + 2.4 + u, e, top + 0.95 + v], 1.7);
      box(l, x, 0, 0.8, 0.8, top + 2.7, top + 3, BRASS);
      if (s.masts > 1) { const nest = top - 9.4 * k; cyl(l, x - 0.2, 0, 0.9, 1.35, nest, nest + 1.1, darker(TIMBER, 0.05), 8); } // crow's nest
      // Shrouds from the ship's sides to the masthead, with ratlines to climb by
      const w = h.side(f - 0.04)[1] * 0.98, head = top - (s.masts > 1 ? 9 : 3) * k, low = 4.1;
      for (const e of [-1, 1]) {
        const rope = q => [[x + q * 1.5 - 1.1, e * w, low], [x - 0.2, e * 0.35, head]], p = (q, t) => rope(q)[0].map((v, j) => v + (rope(q)[1][j] - v) * t);
        for (const q of [-1, 0, 1]) line(l, ...rope(q), 0.09, ROPE);
        for (let r = 1; r < 6; r++) line(l, p(-1, r / 7), p(1, r / 7), 0.07, ROPE);
      }
      line(l, [x, 0, top], i < at.length - 1 ? [at[i + 1] * L, 0, 22 * k * 0.72] : [L * 1.42, 0, 7.2], 0.09, ROPE); // forestay
    });
  }
  // Bowsprit and the sails set on it
  const [fx, ft] = tops[tops.length - 1], tip = [L * (s.open ? 1.25 : 1.45), 0, s.open ? 6 : 7.4];
  line(l, [L * 0.8, 0, 4.6], tip, 0.36, WOOD);
  if (sailLevel) { const jib = (a, t, c) => { const p = [fx + 0.6 + a, 0, ft * t], q = [tip[0] - a * 0.9, 0, tip[2] + 0.2], r = [fx + 2 + a, L * 0.12, 6.4], m = [(p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2], g = [(m[0] + r[0]) / 2, L * 0.13, (m[2] + r[2]) / 2]; for (const [u, v] of [[p, m], [m, q], [q, r], [r, p]]) sheet(l, [u, v, g], c); }; jib(0, 0.86, s.sail); if (L > 14 && sailLevel > 1) jib(L * 0.12, 0.62, darker(s.sail, 0.06)); }
  if (s.masts === 3) { // the driver, set along the ship behind the last mast
    const [mx, mt] = tops[0], a = [mx - 0.5, 0, mt * 0.52], b = [mx - L * 0.44, 0.4, mt * 0.6], c = [mx - L * 0.5, 0.6, 8.6], d = [mx - 0.5, 0, 8.2];
    line(l, a, b, 0.22, WOOD); line(l, d, c, 0.24, WOOD); if (sailLevel) { const m = [mx - L * 0.24, 1.5, mt * 0.46]; for (const [u, v] of [[a, b], [b, c], [c, d], [d, a]]) sheet(l, [u, v, m], s.cross ? s.sail : darker(s.sail, 0.04)); }
  }
}

/** A two-man fishing boat, built at ship size and then shrunk. */
export function fisher(l, v, sailing) {
  const col = [[150, 96, 56], [96, 116, 120], [170, 84, 58]][v], cloth = [[240, 222, 182], [206, 112, 74], [232, 206, 150]][v], from = l.length;
  hull(l, 0, 0, 15, 5, 0.4, col, { paint: [[92, 142, 150], [236, 224, 196], [226, 184, 96]][v], open: true });
  cyl(l, 2, 0, 0.6, 0.35, 1.4, 20, TIMBER, 6); banner(l, 2, 0, 21.2, 3, 1.2, [196, 58, 42]);
  if (sailing) { // a lugsail on a slanting yard
    const at = (u, w) => { const a = [4, 0, 15], b = [-9, 1.6, 20], c = [2.6, 0.4, 5.2], d = [-12, 3, 6.4], m = (p, q, t) => p.map((n, i) => n + (q[i] - n) * t), q = m(m(a, b, u), m(c, d, u), w); q[1] += Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + w * 0.7)) * 2.4; return q; };
    line(l, [4.6, 0, 14.8], [-9.6, 1.7, 20.3], 0.35, darker(TIMBER, 0.1));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) sheet(l, [at(i / 4, j / 3), at((i + 1) / 4, j / 3), at((i + 1) / 4, (j + 1) / 3), at(i / 4, (j + 1) / 3)], i % 2 ? darker(cloth, 0.07) : cloth);
  } else { line(l, [5.4, 0, 5.6], [-9, 0, 6.6], 0.9, cloth); line(l, [2, 0, 19], [-9, 0, 6.6], 0.12, ROPE); }
  for (const x of [-9, -2.5, 6]) box(l, x, 0, 1.6, 8, 3, 3.4, lighter(col, 0.3));
  fine(l, () => {
    figure(l, -6.4, 0.8, 1.6, 0, 1.25, { ...CREW[(v + 1) % 4], hat: 'straw' }); figure(l, 4.2, -1.4, 1.6, -1.6, 1.2, CREW[v]);
    for (const [x, y] of [[-11, 1.4], [-11, -1.6]]) { cyl(l, x, y, 1, 1.3, 1.8, 3.4, [178, 130, 74], 7); cyl(l, x, y, 1.1, 0.4, 3.4, 3.9, [176, 196, 206], 6); } // baskets of fish
    for (let i = 0; i < 4; i++) box(l, 9 + (i % 2) * 1.4, (i >> 1) * 1.6 - 0.8, 1.5, 1.6, 2, 3 + chance(i) * 0.7, [186, 162, 112]); // a heap of net
    for (const k of [-1, 1]) line(l, [-8, k * 5.4, 4.2], [4, k * 3.6, 4.6], 0.22, lighter(TIMBER, 0.2));
  });
  for (const p of l.slice(from)) { p.c = p.c.map(q => q * 0.55); for (const f of p.f) f.pts = f.pts.map(q => q.map(n => n * 0.55)); }
}
