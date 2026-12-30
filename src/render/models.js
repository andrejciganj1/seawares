// Every building and ship as a small 3D model. The sea, chart, spyglass and harbour all draw these, each through its
// own camera, so a town looks like the same place wherever it is seen from.
// Model space: x along the street, y towards the back, z up, in world px. A model is a list of convex parts.
import { TAU } from '../config.js';
import { WALLS, ROOFS, THATCH, SLATE, STONE, TIMBER, DARK, COVE_WALLS, COVE_ROOFS } from './style.js';
import { part, face, fine, tiny, box, gable, hip, cyl, sheet, line, pole, flag, banner, barrel, crate, lighter, darker, chance, WINDOW, GLOW, TRIM } from './parts.js';
import { hull, ship, fisher, SHIPS, GOLD } from './shipModels.js';
import { figure, FOLK, CREW } from './figures.js';

const SHUTTERS = [[74, 112, 104], [92, 122, 148], [156, 74, 56], [104, 122, 74], [196, 158, 92]], BLOOMS = [[214, 72, 66], [240, 196, 88], [226, 142, 168]];
const WARES = [[214, 92, 52], [236, 190, 82], [120, 158, 74], [168, 58, 64], [232, 222, 196], [148, 96, 138]];
function chimney(l, x, y, w, z0, z1) {
  box(l, x, y, w, w, z0, z1, STONE, { top: DARK });
  tiny(l, () => { box(l, x, y, w + 0.5, w + 0.5, z1 - 0.7, z1 - 0.25, darker(STONE, 0.12)); for (const k of [-0.24, 0.24]) cyl(l, x + k * w, y, 0.26, 0.22, z1, z1 + 0.8, ROOFS[0], 6); });
}
/** A striped shop awning on a front wall at y, with a table of wares under it. */
function awning(l, x, y, w, z, col) {
  for (let i = 0; i < 6; i++) { const a = x - w / 2 + i * w / 6, b = a + w / 6, c = i % 2 ? [246, 238, 216] : col; sheet(l, [[a, y - 0.1, z], [b, y - 0.1, z], [b, y - 2.2, z - 1], [a, y - 2.2, z - 1]], c); sheet(l, [[a, y - 2.2, z - 1], [b, y - 2.2, z - 1], [b, y - 2.2, z - 1.5], [a, y - 2.2, z - 1.5]], c); }
  box(l, x, y - 1, w * 0.7, 1.1, 0, 1.3, TIMBER); for (let i = 0; i < 4; i++) cyl(l, x - w * 0.27 + i * w * 0.18, y - 1, 0.4, 0.15, 1.3, 1.8, WARES[i], 5);
}

const BUILD = {
  // Homes age from thatched hut to house to timbered townhouse. `v` decides colours, and which has an annex, a balcony or a porch.
  home(l, v, level, cove) {
    const w = 11.5 + v % 3 * 1.3 - 2, d = 7.6, wall = cove ? COVE_WALLS[v % 2] : WALLS[v % 4], thatch = !cove && level === 0 && v % 3 > 0, roof = cove ? COVE_ROOFS[v % 2] : thatch ? THATCH : level === 0 ? ROOFS[2] : ROOFS[(v * 7) % 4];
    const h = cove ? 4.2 : [3.8, 5.2, 9.2][level], rh = [3.6, 4, 4.6][level], framed = level === 2 && v % 2 === 0, shutters = cove ? null : SHUTTERS[v % 5], doorCol = cove ? DARK : darker(SHUTTERS[(v + 2) % 5], 0.25);
    box(l, 0, 0, w, d, 0, h, wall, { wins: level === 2 ? 2 : 1, door: true, beams: framed, shutters: level ? shutters : null, flowers: level && !cove ? BLOOMS[v % 3] : null, base: STONE, quoins: level === 2 && !framed ? STONE : null, doorCol });
    gable(l, 0, 0, w, d, h, rh, roof, wall, { rows: level === 2 ? 5 : 4, attic: level > 0, thatch });
    if (level > 0 && !cove) chimney(l, w * 0.28, -1.4, 1.7, h, h + 5.4);
    fine(l, () => {
      if (cove) { for (let i = 0; i < 3; i++) sheet(l, [[-3 + i * 2.6, -d / 2 - 0.12, 0.6 + i * 0.7], [-0.8 + i * 2.6, -d / 2 - 0.12, 0.9 + i * 0.7], [-0.8 + i * 2.6, -d / 2 - 0.12, 1.4 + i * 0.7], [-3 + i * 2.6, -d / 2 - 0.12, 1.1 + i * 0.7]], lighter(TIMBER, 0.1)); barrel(l, w / 2 + 1.1, -2, 0, 1); return; }
      const kind = v % 4;
      if (level === 2 && kind === 1) { // a balcony on brackets
        const z = h * 0.5, y = -d / 2; box(l, 1, y - 0.8, 5.4, 1.6, z - 0.3, z, TIMBER); for (let i = 0; i < 7; i++) box(l, -1.5 + i * 0.84, y - 1.5, 0.16, 0.16, z, z + 1.3, lighter(TIMBER, 0.25)); box(l, 1, y - 1.5, 5.4, 0.26, z + 1.2, z + 1.42, TIMBER); for (const x of [-1.2, 3.2]) line(l, [x, y, z - 1.7], [x, y - 1.4, z - 0.3], 0.18, TIMBER);
      } else if (level === 2 && kind !== 2) { // dormers in the front of the roof
        for (const x of w > 11 ? [-3, 1] : [-1.6]) { box(l, x, -d / 2 + 1.7, 2.2, 2.6, h + 0.2, h + 2.6, wall, { wins: 1 }); gable(l, x, -d / 2 + 1.7, 2.2, 2.6, h + 2.6, 1.3, roof, wall, { rows: 2 }); }
      }
      if (level === 1 && kind === 2) { for (const x of [-4.2, -0.8]) pole(l, x, -d / 2 - 1.6, 0, 3.4, 0.2, lighter(TIMBER, 0.15)); sheet(l, [[-4.8, -d / 2 - 2, 3.4], [-0.2, -d / 2 - 2, 3.4], [-0.2, -d / 2, 4.4], [-4.8, -d / 2, 4.4]], darker(roof, 0.1)); } // a porch
      if (level === 2 && kind === 0) awning(l, 1.8, -d / 2, 5, 3.9, SHUTTERS[(v + 1) % 5]);
      tiny(l, () => {
      if (kind === 3) { box(l, 1.4, -d / 2 - 0.7, 2.6, 0.8, 0.8, 1.05, lighter(TIMBER, 0.15)); for (const x of [0.4, 2.4]) box(l, x, -d / 2 - 0.7, 0.25, 0.6, 0, 0.8, TIMBER); } // a bench
      if (kind === 0 || kind === 1) barrel(l, w / 2 - 0.9, -d / 2 - 1, 0, 0.95);
      if (level < 2 && kind !== 2) for (let i = 0; i < 9; i++) cyl(l, w / 2 + 0.6, -1.6 + (i % 5) * 0.62 + (i > 4) * 0.3, 0.3, 0.3, (i > 4) * 0.55, (i > 4) * 0.55 + 0.56, i % 2 ? [166, 120, 74] : [140, 98, 58], 5); // firewood
      if (level === 0) { box(l, -w / 2 - 1.1, 0.6, 1.8, 3.6, 0, 0.45, [120, 92, 62]); for (let i = 0; i < 6; i++) box(l, -w / 2 - 1.5 + (i % 2) * 0.8, -0.7 + (i >> 1) * 1.2, 0.6, 0.6, 0.4, 1.1, i % 3 ? [98, 142, 62] : [142, 168, 74]); } // a vegetable bed
      });
    });
  },
  inn(l, v, level, cove) {
    const wall = cove ? COVE_WALLS[0] : WALLS[2], roof = cove ? COVE_ROOFS[1] : ROOFS[1], h = 6 + level * 2.4;
    box(l, 0, 0, 14.5, 9.5, 0, h, wall, { wins: level ? 2 : 1, door: true, beams: true, base: STONE, shutters: cove ? null : SHUTTERS[1], flowers: cove ? null : BLOOMS[0], doorCol: [104, 48, 40] });
    gable(l, 0, 0, 14.5, 9.5, h, 5.4, roof, wall, { rows: 5, attic: true });
    for (const x of level ? [-3.6, 3.6] : [0]) { box(l, x, 3.2, 3, 3, h, h + 3, wall, { wins: 1 }); hip(l, x, 3.2, 3, 3, h + 3, 1.8, roof, 0.5); }
    chimney(l, 5.4, -2, 2, h, h + 7.4);
    sheet(l, [[-8, 5.2, 6], [-8, 7.6, 6], [-8, 7.6, 3.6], [-8, 5.2, 3.6]], ROOFS[2]);
    fine(l, () => {
      line(l, [-7.2, 4.6, 6.5], [-8.2, 8, 6.5], 0.16, DARK); for (const s of [-0.12, 0.12]) sheet(l, [[-8 + s, 5.8, 4.2], [-8 + s, 6.8, 4.2], [-8 + s, 6.8, 5.4], [-8 + s, 5.8, 5.4]], GOLD); // a mug on the sign
      for (const x of [-3, 3.2]) { box(l, x, -7.2, 3.4, 1.4, 1.5, 1.75, lighter(TIMBER, 0.2)); for (const k of [-1.3, 1.3]) box(l, x + k, -7.2, 0.3, 1, 0, 1.5, TIMBER); for (const k of [-1.3, 1.3]) box(l, x, -7.2 + k, 3.2, 0.5, 0.75, 0.95, TIMBER); for (const k of [-0.9, 0.5]) cyl(l, x + k, -7.1, 0.18, 0.18, 1.75, 2.15, GOLD, 6); }
      figure(l, -3.4, -8.6, 0, Math.PI / 2, 0.95, CREW[0]); figure(l, 5.6, -7.2, 0, Math.PI, 0.95, FOLK[1]);
      barrel(l, 6.4, 5.6, 0, 1.1); barrel(l, 4.5, 5.8, 0, 1.1); barrel(l, 5.4, 5.7, 1.95, 1);
      for (const x of [-5.4, 0.2]) { line(l, [x, -4.8, 4.3], [x, -5.5, 4.3], 0.1, DARK); cyl(l, x, -5.5, 0.28, 0.36, 3.4, 4.1, GLOW, 6); }
    });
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
    fine(l, () => {
      for (let i = 0; i < n; i++) {
        const x = (i % 3 - (Math.min(n, 3) - 1) / 2) * 8.4, y = i < 3 ? -5 : 5;
        for (let s = 0; s < 6; s++) { const x0 = x - 3 + s, c = s % 2 ? [246, 236, 212] : cloth[i % cloth.length]; sheet(l, [[x0, y - 2.6, 5.4], [x0 + 1, y - 2.6, 5.4], [x0 + 0.5, y - 2.6, 4.7]], c); sheet(l, [[x0, y + 2.8, 4.2], [x0 + 1, y + 2.8, 4.2], [x0 + 0.5, y + 2.8, 3.5]], c); }
        for (let k = 0; k < 5; k++) { const px = x - 2.1 + k * 1.05, c = WARES[(i * 2 + k) % WARES.length]; box(l, px, y, 0.9, 1.9, 1.8, 2.05, [170, 122, 74]); for (let q = 0; q < 3; q++) cyl(l, px + (q - 1) * 0.24, y - 0.5 + q * 0.5, 0.34, 0.12, 2, 2.5, c, 5); }
        figure(l, x + 0.6, y + (y > 0 ? 2.1 : -2.1), 0, y > 0 ? -Math.PI / 2 : Math.PI / 2, 0.95, { ...FOLK[(i * 2 + 1) % 6], load: null });
        if (i % 2) figure(l, x - 1.2, y + (y > 0 ? -2.6 : 2.6), 0, y > 0 ? Math.PI / 2 : -Math.PI / 2, 0.95, { ...FOLK[(i + 2) % 6], load: 'basket' });
        crate(l, x + 3.4, y + 0.6, 0, 1.2); cyl(l, x - 3.4, y + 0.8, 0.5, 0.66, 0, 0.95, [178, 132, 78], 7); cyl(l, x - 3.4, y + 0.8, 0.6, 0.2, 0.95, 1.35, WARES[i % WARES.length], 6);
      }
    });
    if (level === 2) { fine(l, () => { cyl(l, 0, 0, 1.9, 1.9, 1.2, 1.26, [120, 184, 190]); cyl(l, 0, 0, 1.2, 1.2, 2.3, 2.5, STONE, 8); cyl(l, 0, 0, 0.5, 0.1, 3.4, 4.2, [120, 184, 190], 6); }); cyl(l, 0, 0, 2.2, 2.2, 0, 1.2, STONE); cyl(l, 0, 0, 0.6, 0.6, 1.2, 3.4, STONE, 6); }
  },
  yard(l, v, level, cove) {
    const roof = cove ? COVE_ROOFS[0] : level ? ROOFS[0] : THATCH;
    for (const x of [-11, -2]) for (const y of [-7, 3]) pole(l, x, y, 0, 6.5, 0.6);
    box(l, -6.5, -6.4, 9, 1, 0, 6, TIMBER);
    gable(l, -6.5, -2, 9.6, 10.5, 6.5, 4, roof, TIMBER);
    hull(l, 6.5, 0, 6.4, 2.6, 1.4, [166, 116, 70]); // a hull on the slip
    for (const x of [3, 6.5, 10]) for (const k of [-1, 1]) pole(l, x, k * 3.8, 0, 4.4, 0.25);
    fine(l, () => {
      for (let i = 0; i < 5; i++) box(l, -9 + (i % 3) * 0.7, 6.4 + (i > 2) * 0.1, 0.6, 5, (i > 2) * 0.5, (i > 2) * 0.5 + 0.5, lighter([190, 144, 92], chance(i) * 0.3)); // planks
      box(l, -5.6, 5, 3.6, 1.4, 1.5, 1.75, lighter(TIMBER, 0.2)); for (const k of [-1.4, 1.4]) box(l, -5.6 + k, 5, 0.3, 1.1, 0, 1.5, TIMBER); figure(l, -5.4, 3.6, 0, Math.PI / 2, 0.95, CREW[2]); figure(l, 6.8, -4.6, 0, Math.PI / 2, 0.95, CREW[3]);
      for (const k of [-1, 1]) for (const z of [2.2, 4.2]) line(l, [2, k * 3.8, z], [11, k * 3.8, z], 0.16, lighter(TIMBER, 0.2)); barrel(l, -1.6, 6.4, 0, 1); cyl(l, -2.6, 0, 0.9, 0.9, 0, 0.5, [216, 194, 150], 8); cyl(l, -2.6, 0, 0.7, 0.7, 0.5, 0.9, [206, 182, 136], 8);
    });
    if (level) { pole(l, 0.5, -6, 0, 15, 0.6); sheet(l, [[0.5, -6, 15], [9, -2, 13.6], [9, -2, 12.8], [0.5, -6, 13.6]], TIMBER); }
  },
  warehouse(l, v) {
    const wall = v % 2 ? [186, 140, 96] : WALLS[3], front = -4.75;
    box(l, 0, 0, 20, 9.5, 0, 6.4, wall, { wins: 1, door: true, base: STONE, quoins: v % 2 ? null : STONE });
    gable(l, 0, 0, 20, 9.5, 6.4, 5, v % 3 ? ROOFS[3] : SLATE, WALLS[3], { rows: 5, attic: true });
    fine(l, () => {
      if (v % 2) for (let i = 0; i < 14; i++) for (const y of [front - 0.04, 4.79]) sheet(l, [[-9.6 + i * 1.45, y, 0.9], [-9.5 + i * 1.45, y, 0.9], [-9.5 + i * 1.45, y, 6], [-9.6 + i * 1.45, y, 6]], darker(wall, 0.3));
      const p = part(l, 2.4, 0, 3), door = (x0, x1, z1, c, k) => face(p, [[x0, front, 0], [x1, front, 0], [x1, front, z1], [x0, front, z1]], c, { lift: k }); // tall doors for wagons
      door(-0.3, 5.1, 5, darker(TIMBER, 0.2), 0.2); door(0.1, 2.35, 4.6, [122, 84, 54], 0.26); door(2.45, 4.7, 4.6, [122, 84, 54], 0.26);
      for (const x of [0.1, 2.45]) face(p, [[x, front, 0.2], [x + 0.35, front, 0.2], [x + 2.25, front, 4.5], [x + 1.9, front, 4.5]], TIMBER, { lift: 0.32 });
      box(l, 2.4, front - 1.2, 0.5, 3, 8.4, 8.9, TIMBER); line(l, [2.4, front - 2.4, 8.4], [2.4, front - 2.4, 6.2], 0.09, DARK); crate(l, 2.4, front - 2.4, 4.7, 1.5); // a hoist
      for (const [x, y, z, k] of [[7.4, front - 1.2, 0, 1.7], [9.2, front - 1.1, 0, 1.5], [7.9, front - 1.2, 1.55, 1.3]]) crate(l, x, y, z, k); barrel(l, -8.4, front - 1.2, 0, 1.1); barrel(l, -6.5, front - 1.1, 0, 1.1); figure(l, 5.4, front - 2.2, 0, 2.6, 0.95, FOLK[3]);
    });
  },
  church(l) {
    box(l, 2, 0, 14, 8, 0, 8, WALLS[2], { base: STONE, quoins: STONE }); gable(l, 2, 0, 14, 8, 8, 6, SLATE, WALLS[2], { rows: 6, attic: true });
    box(l, -7.4, 0, 5.4, 5.4, 0, 16, WALLS[2], { wins: 3, door: true, base: STONE, quoins: STONE, doorCol: [110, 60, 42] }); hip(l, -7.4, 0, 5.4, 5.4, 16, 10, SLATE, 0.5);
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) { // tall pointed windows between buttresses
      const x = -2.6 + i * 3.2, p = part(l, 2, 0, 4), y = k * 4; for (const [g, c, lift] of [[0.3, TRIM, 0.06], [0, i % 2 ? [92, 116, 148] : [206, 150, 84], 0.14]]) face(p, [[x - 0.7 - g, y, 2.2 - g], [x + 0.7 + g, y, 2.2 - g], [x + 0.7 + g, y, 5], [x, y, 6.2 + g], [x - 0.7 - g, y, 5]], c, { lift });
      fine(l, () => { box(l, x + 1.6, k * 4.5, 0.8, 1, 0, 5.4, STONE); });
    }
    fine(l, () => {
      line(l, [-7.4, 0, 25.6], [-7.4, 0, 29], 0.2, GOLD); line(l, [-7.4, -1, 27.8], [-7.4, 1, 27.8], 0.2, GOLD); box(l, -7.4, 0, 6.2, 6.2, 15.6, 16.1, STONE); box(l, -7.4, 0, 6, 6, 10.4, 10.8, STONE);
      for (const [x, y] of [[8, -6.2], [10.5, -6.4], [8.4, 6.2], [5.4, 6.3]]) { box(l, x, y, 1.1, 0.4, 0, 1.3, [186, 184, 172]); cyl(l, x, y, 0.55, 0.3, 1.3, 1.7, [186, 184, 172], 6); } // a few graves
    });
  },
  hall(l) {
    box(l, 0, 0, 18, 11.5, 0, 10.5, [240, 218, 178], { wins: 2, door: true, base: STONE, quoins: STONE, shutters: SHUTTERS[0], flowers: BLOOMS[0], doorCol: [70, 88, 74] }); hip(l, 0, 0, 18, 11.5, 10.5, 5, ROOFS[1], 0.9, 5);
    cyl(l, 0, 0, 2.6, 2.6, 13, 19, WALLS[2], 8); cyl(l, 0, 0, 3.2, 0, 19, 23, [96, 140, 124], 8);
    fine(l, () => {
      box(l, 0, 0, 18.7, 12.2, 9.9, 10.5, TRIM); box(l, 0, 0, 18.4, 11.9, 5.1, 5.5, STONE);
      for (const x of [-2.4, 2.4]) cyl(l, x, -7.4, 0.42, 0.36, 0, 5.4, TRIM, 8); box(l, 0, -6.8, 6.6, 2.4, 5.4, 6, TRIM); gable(l, 0, -6.8, 5.6, 1.4, 6.4, 1.5, ROOFS[1], TRIM, { rows: 2 }); box(l, 0, -7.4, 7.2, 3.4, 0, 0.5, STONE);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 8, x = Math.cos(a) * 2.5, y = Math.sin(a) * 2.5, p = part(l, 0, 0, 16.6), t = [-Math.sin(a), Math.cos(a)], disc = (r, c, k) => face(p, Array.from({ length: 10 }, (_, j) => { const b = j / 10 * TAU; return [x * k + t[0] * Math.cos(b) * r, y * k + t[1] * Math.cos(b) * r, 16.8 + Math.sin(b) * r]; }), c); disc(1.15, DARK, 1); disc(0.95, TRIM, 1.03); for (const [q, r] of [[0.2, 0.75], [0.45, 0.25]]) line(l, [x * 1.07, y * 1.07, 16.8], [x * 1.07 + t[0] * q, y * 1.07 + t[1] * q, 16.8 + r], 0.09, DARK); } // clocks
      cyl(l, 0, 0, 3, 3, 18.7, 19.1, TRIM, 8); cyl(l, 0, 0, 0.3, 0.1, 22.8, 24.8, GOLD, 5); figure(l, 3.8, -8.8, 0, 2, 0.95, FOLK[0]); figure(l, 5, -8.2, 0, 3.6, 0.95, FOLK[4]);
    });
    flag(l, 8, 5, 20, [58, 98, 140]);
  },
  fort(l) {
    for (const [x, y, w, d] of [[0, -13, 26, 3], [0, 13, 26, 3], [-13, 0, 3, 26], [13, 0, 3, 26]]) box(l, x, y, w, d, 0, 7, STONE, { base: darker(STONE, 0.2) });
    for (const x of [-13, 13]) for (const y of [-13, 13]) { cyl(l, x, y, 4.2, 3.8, 0, 10, STONE); }
    box(l, 0, 0, 10, 9, 0, 13, STONE, { wins: 2, door: true, top: [186, 172, 148], quoins: lighter(STONE, 0.3), base: darker(STONE, 0.2) }); flag(l, 0, 0, 23);
    fine(l, () => {
      for (const k of [-1, 1]) for (let i = -4; i <= 4; i++) { box(l, i * 2.2, k * 14.1, 1.2, 0.8, 7, 8.3, STONE); box(l, k * 14.1, i * 2.2, 0.8, 1.2, 7, 8.3, STONE); }
      for (const x of [-13, 13]) for (const y of [-13, 13]) for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; box(l, x + Math.cos(a) * 3.3, y + Math.sin(a) * 3.3, 1.2, 1.2, 10, 11.3, STONE); }
      for (const k of [-1, 1]) { for (let i = -1; i <= 1; i++) { box(l, i * 5, k * 13, 1.3, 1.8, 7, 7.7, TIMBER); line(l, [i * 5, k * 11.8, 8], [i * 5, k * 15.4, 8.3], 0.45, [58, 60, 66]); } for (let i = -2; i <= 2; i++) { box(l, i * 2.1, k * 4.3, 1.2, 0.5, 13, 14.2, STONE); box(l, k * 4.8, i * 1.8, 0.5, 1.1, 13, 14.2, STONE); } }
      const p = part(l, 0, -10, 3); face(p, [[-2.2, -14.5, 0], [2.2, -14.5, 0], [2.2, -14.5, 4], [0, -14.5, 5.4], [-2.2, -14.5, 4]], DARK, { lift: 0.12 }); for (let i = -2; i <= 2; i++) line(l, [i * 0.9, -14.75, 0], [i * 0.9, -14.75, 4.4], 0.12, [110, 104, 100]);
      for (const [x, a] of [[-3.4, -1.6], [3.4, -1.6]]) figure(l, x, -15.8, 0, a, 0.95, { coat: [176, 52, 44], legs: [232, 224, 204], hat: 'tricorn', hatCol: [36, 34, 38] });
    });
  },
  lighthouse(l) {
    cyl(l, 0, 0, 4.4, 4, 0, 3, STONE); cyl(l, 0, 0, 3.2, 2.7, 3, 11, WALLS[2]); cyl(l, 0, 0, 2.7, 2.4, 11, 16, ROOFS[1]); cyl(l, 0, 0, 2.4, 2.1, 16, 23, WALLS[2]);
    cyl(l, 0, 0, 1.7, 1.7, 23, 26, [255, 226, 140], 8); cyl(l, 0, 0, 2.5, 0, 26, 29.5, ROOFS[1], 8);
    fine(l, () => {
      cyl(l, 0, 0, 2.9, 2.9, 22.6, 23.1, STONE, 12); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = (i + 1) / 12 * TAU, q = (t, z) => [Math.cos(t) * 2.8, Math.sin(t) * 2.8, z]; line(l, q(a, 23), q(a, 24.2), 0.08, DARK); line(l, q(a, 24.2), q(b, 24.2), 0.08, DARK); if (i % 2) line(l, [Math.cos(a) * 1.72, Math.sin(a) * 1.72, 23], [Math.cos(a) * 1.72, Math.sin(a) * 1.72, 26], 0.1, DARK); }
      for (const [z, r, a] of [[7, 3, 0.3], [13, 2.62, 1.9], [19, 2.32, 3.4], [6, 3.05, 4.4]]) { const x = Math.cos(a) * r, y = Math.sin(a) * r; box(l, x, y, 0.9, 0.9, z, z + 1.5, WINDOW, { top: TRIM }); box(l, x, y, 1.2, 1.2, z - 0.25, z, TRIM); }
      box(l, 0, -3.9, 1.7, 1, 0, 3.4, darker(TIMBER, 0.2)); cyl(l, 0, 0, 0.3, 0.1, 29.3, 30.6, GOLD, 5);
    });
  },
  // The four buildings a player can pay for all fly the player's gold pennant
  tradehouse(l) {
    box(l, -1, 0, 15, 10, 0, 4.4, STONE, { wins: 1, door: true, base: darker(STONE, 0.15), doorCol: [104, 58, 44] }); box(l, -1, 0, 15.8, 10.8, 4.4, 13, WALLS[2], { wins: 2, beams: true, shutters: SHUTTERS[3], flowers: BLOOMS[1] });
    gable(l, -1, 0, 15.8, 10.8, 13, 6.4, ROOFS[1], WALLS[2], { rows: 6, attic: true });
    fine(l, () => { crate(l, 10.4, -4.4, 0, 1.8); crate(l, 12.4, -4.2, 0, 1.5); crate(l, 11, -4.4, 1.65, 1.3); barrel(l, 8.4, -5, 0, 1.1); awning(l, -4.4, -5, 5, 4.1, SHUTTERS[3]); figure(l, 9.6, -6.8, 0, 1.8, 0.95, FOLK[3]); chimney(l, -5.4, 2, 1.8, 14, 21); });
    box(l, 8.4, 0, 3.4, 5, 0, 11, TIMBER); box(l, 9.6, 0, 7, 0.8, 11, 12, TIMBER); pole(l, 12.4, 0, 6, 11, 0.15, DARK); box(l, 12.4, 0, 2.4, 2.4, 3.8, 6, [186, 140, 96]);
    flag(l, -8, 4, 25, GOLD);
  },
  drydock(l) {
    for (const k of [-1, 1]) box(l, 0, k * 7.2, 28, 2, 0, 3.4, STONE);
    box(l, -13, 0, 2, 13, 0, 3.4, STONE); box(l, 1, 0, 26, 12.4, 0, 0.4, [104, 128, 128]);
    fine(l, () => { for (let i = 0; i < 12; i++) for (const k of [-1, 1]) box(l, -12.6 + i * 2.3, k * 7.2, 2.1, 1.9, 3.4, 3.62, lighter(STONE, chance(i + k) * 0.3)); for (const k of [-1, 1]) for (const z of [2.4, 4.8]) line(l, [-7, k * 5, z], [10, k * 5, z], 0.18, lighter(TIMBER, 0.2)); for (const x of [-6, 0, 6, 11]) box(l, x, 0, 0.8, 5, 0.4, 1.4, TIMBER); figure(l, 5, -5.2, 5, 1.6, 0.85, CREW[1]); figure(l, -4, 7, 3.6, -1.6, 0.95, CREW[2]); barrel(l, 10, 7.2, 3.6, 0.9); });
    hull(l, 1.5, 0, 10.5, 3.8, 1.4, [150, 96, 56]); pole(l, 3, 0, 5, 15, 0.4);
    for (const x of [-5, 1.5, 8]) for (const k of [-1, 1]) pole(l, x, k * 5, 0, 5.6, 0.3);
    pole(l, -11, -7, 3, 20, 0.8); sheet(l, [[-11, -7, 20], [3, -3, 18], [3, -3, 16.8], [-11, -7, 18]], TIMBER); pole(l, 2.6, -3, 9, 17, 0.12, DARK);
    flag(l, -13, 7, 18, GOLD);
  },
  battery(l) {
    box(l, 0, 0, 24, 12, 0, 6, STONE, { base: darker(STONE, 0.2), quoins: lighter(STONE, 0.3) }); box(l, -6.5, 2.6, 7, 5, 6, 10, STONE, { door: true, wins: 1 }); hip(l, -6.5, 2.6, 7, 5, 10, 3, SLATE);
    for (let i = 0; i < 5; i++) for (const k of [-1, 1]) box(l, -10.4 + i * 5.2, k * 5.4, 2.6, 1.2, 6, 8, STONE);
    for (const x of [-7.8, -2.6, 2.6, 7.8]) for (const k of x < 0 ? [-1] : [-1, 1]) box(l, x, k * 5.2, 1.3, 5, 6.4, 7.7, [58, 60, 66]);
    fine(l, () => { for (const x of [-7.8, -2.6, 2.6, 7.8]) for (const k of x < 0 ? [-1] : [-1, 1]) { box(l, x, k * 3.6, 2, 1.6, 6, 6.5, TIMBER); cyl(l, x, k * 7.6, 0.8, 0.8, 6.7, 7.4, [48, 50, 56], 6); for (let i = 0; i < 3; i++) cyl(l, x + 1.5, k * 2.6 + i * 0.55, 0.28, 0.2, 6, 6.45, [44, 46, 52], 5); } figure(l, 4.8, 0, 6, -1.6, 0.95, CREW[0]); figure(l, -0.6, -1.4, 6, -1.4, 0.95, { coat: [176, 52, 44], legs: [232, 224, 204], hat: 'tricorn', hatCol: [36, 34, 38] }); });
    flag(l, 10, 0, 19, GOLD);
  },
  theatre(l) {
    cyl(l, 0, 0, 10.4, 10.4, 0, 1.2, STONE, 14); cyl(l, 0, 0, 8.4, 8.4, 1.2, 10, WALLS[2], 14);
    for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * TAU; pole(l, Math.cos(a) * 9.5, Math.sin(a) * 9.5, 1.2, 9.4, 0.6, WALLS[0]); }
    cyl(l, 0, 0, 10.4, 10.4, 9.4, 10.8, STONE, 14); cyl(l, 0, 0, 9, 4.6, 10.8, 15, [96, 140, 124], 14); cyl(l, 0, 0, 4.6, 0, 15, 17, [96, 140, 124], 14);
    fine(l, () => {
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, x = Math.cos(a) * 8.25, y = Math.sin(a) * 8.25, c = [-Math.sin(a), Math.cos(a)], p = part(l, 0, 0, 5), q = (w, z, k) => [x * k + c[0] * w, y * k + c[1] * w, z]; if (i % 3 === 1) { face(p, [q(-1.1, 1.2, 1.01), q(1.1, 1.2, 1.01), q(1.1, 4.6, 1.01), q(0, 5.6, 1.01), q(-1.1, 4.6, 1.01)], [120, 54, 48]); } else face(p, [q(-0.7, 6, 1.01), q(0.7, 6, 1.01), q(0.7, 8, 1.01), q(-0.7, 8, 1.01)], GLOW); }
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, b = (i + 1) / 14 * TAU; line(l, [Math.cos(a) * 9, Math.sin(a) * 9, 10.9], [Math.cos(a) * 4.6, Math.sin(a) * 4.6, 15.1], 0.16, [124, 168, 148]); sheet(l, [[Math.cos(a) * 9.6, Math.sin(a) * 9.6, 9.3], [Math.cos(b) * 9.6, Math.sin(b) * 9.6, 9.3], [Math.cos((a + b) / 2) * 9.6, Math.sin((a + b) / 2) * 9.6, 7.9]], i % 2 ? [178, 58, 48] : GOLD); }
      figure(l, 2.4, -11.4, 0, 1.4, 0.95, FOLK[0]); figure(l, 4, -11, 0, 1.8, 0.95, FOLK[2]); figure(l, -3.2, -11.6, 0, 1.2, 0.95, FOLK[4]);
    });
    pole(l, 0, 0, 16, 24, 0.35); banner(l, 0, 0, 24, 6, 3.6, GOLD);
  },
  residence(l, v) { // the governor's house: white walls, a porch on columns, and the gold flag while the player holds the post
    box(l, 0, 0, 25, 14, 0, 1.6, STONE); box(l, 0, 1, 22, 11, 1.6, 12, [248, 240, 220], { wins: 2, door: true, shutters: SHUTTERS[0], flowers: BLOOMS[0], quoins: STONE, doorCol: [58, 84, 78] }); hip(l, 0, 1, 22, 11, 12, 5.4, ROOFS[1], 1.4, 5);
    for (const k of [-1, 1]) box(l, k * 6.6, 1, 1.8, 1.8, 13, 20, STONE, { top: DARK });
    for (const x of [-5.4, -1.8, 1.8, 5.4]) pole(l, x, -6.2, 1.6, 9.6, 0.5, [250, 246, 234]);
    box(l, 0, -5.4, 13, 3.4, 9.6, 10.8, [250, 246, 234]); gable(l, 0, -5.4, 12, 3.4, 10.8, 2.6, ROOFS[1], [250, 246, 234]);
    fine(l, () => { box(l, 0, -6.4, 14, 0.24, 11.9, 12.1, TRIM); for (let i = 0; i < 12; i++) box(l, -5.9 + i * 1.07, -7, 0.22, 0.22, 10.8, 12, TRIM); for (let i = 0; i < 3; i++) box(l, 0, -7.6 - i * 0.7, 6, 0.8, 0, 1.4 - i * 0.45, STONE); figure(l, 2, -8.2, 0.6, -1.4, 0.95, { coat: [58, 84, 130], legs: [236, 228, 206], hat: 'tricorn', hatCol: [40, 36, 42], trim: GOLD }); });
    if (v) { pole(l, 0, 1, 16, 31, 0.4); banner(l, 0, 1, 31, 9, 5.6, GOLD); }
  },
  windmill(l) {
    cyl(l, 0, 0, 4, 2.6, 0, 12, WALLS[2], 9); cyl(l, 0, 0, 3.2, 0, 12, 16, ROOFS[0], 9);
    line(l, [0, -2, 12], [0, -4.4, 12.4], 0.45, TIMBER);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.5, c = Math.cos(a), n = Math.sin(a), q = (r, w) => [c * r - n * w, -4.3, 12.4 + n * r + c * w]; line(l, q(0, 0), q(9.5, 0), 0.24, TIMBER); sheet(l, [q(2, 0), q(9.4, 0), q(9.4, 2.4), q(2, 1.8)], [244, 232, 204]); fine(l, () => { for (let r = 2; r < 9.6; r += 1.5) line(l, q(r, 0), q(r, 2.2), 0.09, TIMBER); }); }
    fine(l, () => { box(l, 0, -3.8, 2, 1, 0, 3.4, darker(TIMBER, 0.15)); cyl(l, 0, 0, 3.7, 3.7, 0, 0.9, STONE, 9); for (const [x, z] of [[2.8, 6], [-2.8, 6.4]]) box(l, x, -0.8, 0.9, 1.2, z, z + 1.5, WINDOW); for (const y of [-1, 0.6]) cyl(l, 5, y, 0.7, 0.4, 0, 1.6, [214, 186, 132], 7); });
  },
  shed(l) { box(l, 0, 0, 12, 8, 0, 4.6, TIMBER, { door: true, wins: 1 }); gable(l, 0, 0, 12, 8, 4.6, 3.8, ROOFS[3], TIMBER); fine(l, () => { for (const y of [-4.04, 4.04]) for (let i = 0; i < 9; i++) sheet(l, [[-5.7 + i * 1.4, y, 0.2], [-5.6 + i * 1.4, y, 0.2], [-5.6 + i * 1.4, y, 4.3], [-5.7 + i * 1.4, y, 4.3]], darker(TIMBER, 0.3)); barrel(l, 7, -2, 0, 1); }); },
  fisher,
  // Things that stand about in the streets and gardens
  lamp(l) { pole(l, 0, 0, 0, 5, 0.16, DARK); box(l, 0, 0, 0.7, 0.7, 0, 0.5, STONE); cyl(l, 0, 0, 0.28, 0.42, 5, 5.8, GLOW, 6); cyl(l, 0, 0, 0.55, 0, 5.8, 6.4, DARK, 6); },
  cart(l, v) {
    box(l, 0, 0, 4.4, 2.4, 1.1, 1.4, lighter(TIMBER, 0.12)); for (const k of [-1.15, 1.15]) box(l, 0, k, 4.4, 0.16, 1.4, 2.1, TIMBER);
    for (const k of [-1.45, 1.45]) { const p = part(l, -0.3, k, 1.1), disc = (r, c, y) => face(p, Array.from({ length: 9 }, (_, i) => [-0.3 + Math.cos(i / 9 * TAU) * r, k + y, 1.1 + Math.sin(i / 9 * TAU) * r]), c, { flat: true }); disc(1.1, DARK, 0); for (const e of [-0.08, 0.08]) { disc(0.85, lighter(TIMBER, 0.25), e); disc(0.25, DARK, e * 1.6); } }
    for (const k of [-0.8, 0.8]) line(l, [2.2, k, 1.2], [4.8, k, 0.3], 0.13, TIMBER);
    if (v % 3 === 0) for (const [x, y] of [[-1.3, 0], [0.4, 0]]) barrel(l, x, y, 1.4, 0.95); else if (v % 3 === 1) for (let i = 0; i < 5; i++) cyl(l, -1.5 + (i % 3) * 1.4, i > 2 ? 0.4 : -0.3, 0.7, 0.45, 1.4 + (i > 2) * 0.7, 2.5 + (i > 2) * 0.7, [216, 192, 140], 7); else { crate(l, -1, 0, 1.4, 1.7); crate(l, 0.9, 0.1, 1.4, 1.4); }
  },
  garden(l, v) { // behind a house: a fence, and washing on the line or a few rows of greens
    for (let i = 0; i <= 8; i++) box(l, -5 + i * 1.25, 4.4, 0.26, 0.2, 0, 1.5 + (i % 2) * 0.12, [226, 206, 168]); for (const z of [0.5, 1.1]) box(l, 0, 4.4, 10.2, 0.12, z, z + 0.2, [214, 192, 152]);
    if (v % 2) { for (const x of [-3.6, 3.2]) pole(l, x, 2, 0, 3.6, 0.13); line(l, [-3.6, 2, 3.5], [3.2, 2, 3.5], 0.05, DARK); for (let i = 0; i < 5; i++) sheet(l, [[-3 + i * 1.25, 2, 3.5], [-2.1 + i * 1.25, 2, 3.5], [-2.1 + i * 1.25, 2.15, 1.9 + chance(i + v) * 0.6], [-3 + i * 1.25, 2.15, 1.9 + chance(i + v) * 0.6]], [[246, 240, 226], [96, 132, 162], [246, 240, 226], [204, 92, 72], [236, 206, 140]][(i + v) % 5]); }
    else for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) box(l, -4.2 + i * 1.6, 0.8 + r * 1.2, 1, 0.7, 0, 0.7 + chance(r * 7 + i) * 0.5, r % 2 ? [128, 158, 72] : [92, 136, 64]);
  },
  well(l) { cyl(l, 0, 0, 1.5, 1.5, 0, 1.4, STONE, 9); cyl(l, 0, 0, 1.1, 1.1, 1.4, 1.46, [60, 88, 98], 9); for (const k of [-1.3, 1.3]) pole(l, k, 0, 1.2, 4, 0.16); gable(l, 0, 0, 3, 2, 4, 1.2, ROOFS[3], TIMBER, { rows: 2 }); line(l, [-1.3, 0, 3.3], [1.3, 0, 3.3], 0.16, TIMBER); line(l, [0, 0, 3.3], [0, 0, 1.9], 0.05, DARK); },
  rowboat(l) { hull(l, 0, 0, 5.4, 2, -0.3, [150, 104, 64], { open: true, paint: [226, 206, 160] }); for (const x of [-2.6, 0.6]) box(l, x, 0, 0.9, 3.4, 1.7, 1.95, lighter(TIMBER, 0.3)); for (const k of [-0.5, 0.5]) line(l, [-3.6, k, 2.2], [3.4, k * 1.3, 2.3], 0.13, lighter(TIMBER, 0.3)); },
  stack(l, v) { if (v % 4 === 3) { barrel(l, 0, 0, 0, 1.5); barrel(l, 2.6, 0.5, 0, 1.4); } else if (v % 4 === 2) for (let i = 0; i < 4; i++) cyl(l, (i % 2) * 1.8 - 0.8, (i >> 1) * 1.6 - 0.8, 1, 0.6, 0, 1.9, [214, 188, 136], 7); else { crate(l, 0, 0, 0, 2.8, v % 4 ? [178, 128, 76] : [206, 162, 100]); if (v % 5 < 2) crate(l, 0.2, 0.1, 2.5, 2, [150, 96, 60]); } },
  bollard(l) { cyl(l, 0, 0, 0.6, 0.5, 0, 1.6, DARK, 7); cyl(l, 0, 0, 0.75, 0.75, 1.6, 2, DARK, 7); cyl(l, 0, 0, 0.85, 0.85, 0.5, 0.95, [206, 182, 136], 7); },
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

export function model(type, v = 0, level = 0, cove = false) {
  const m = [];
  if (SHIPS[type]) ship(m, type, level); else BUILD[type](m, v, level, cove);
  return m;
}
