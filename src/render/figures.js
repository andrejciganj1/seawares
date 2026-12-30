// People as seen from a distance: townsfolk in the streets and sailors on deck. (Those met face to face are in render3d/kit.js.)
// Each stands at the origin facing +x and is 3.4 tall. Limbs are marked with how far they swing when walking.
import { box, cyl, part, face, darker, lighter } from './parts.js';

const SKIN = [[232, 188, 148], [206, 154, 112], [150, 102, 70]], BOOT = [58, 44, 38];
/** What each kind of passer-by wears and carries. */
export const FOLK = [
  { coat: [172, 66, 48], legs: [84, 70, 60], hat: 'tricorn', hatCol: [52, 44, 44] },
  { coat: [58, 92, 132], legs: [214, 200, 170], hat: 'cap', hatCol: [92, 66, 46], load: 'sack', skin: 1 },
  { coat: [246, 232, 200], legs: [96, 116, 138], skirt: true, hat: 'bonnet', load: 'basket' },
  { coat: [112, 128, 72], legs: [92, 72, 54], hat: 'straw', load: 'crate', skin: 2 },
  { coat: [110, 72, 108], legs: [148, 78, 74], skirt: true, hat: 'none', skin: 1, hair: [66, 44, 34] },
  { coat: [150, 116, 76], legs: [70, 62, 60], hat: 'scarf', hatCol: [196, 62, 46], skin: 2 },
];
export const CREW = [
  { coat: [236, 226, 204], legs: [74, 92, 118], hat: 'scarf', hatCol: [190, 58, 44] }, { coat: [88, 116, 146], legs: [214, 202, 174], hat: 'cap', hatCol: [80, 62, 50], skin: 1 },
  { coat: [168, 74, 54], legs: [86, 74, 64], hat: 'none', skin: 2, hair: [44, 34, 32] }, { coat: [196, 170, 118], legs: [66, 62, 70], hat: 'scarf', hatCol: [62, 108, 124] },
];
export const CAPTAIN = { coat: [52, 62, 92], legs: [232, 222, 198], hat: 'tricorn', hatCol: [38, 34, 40], trim: [226, 184, 88] };

/** Adds a figure to a model at (x, y, z), turned by `a` and `s` times life size. */
export function figure(list, x, y, z, a, s, { coat, legs, skirt, hat, hatCol = [70, 52, 44], hair = [92, 62, 40], skin = 0, load, trim }) {
  const l = [], flesh = SKIN[skin];
  const limb = (swing, pivot, fn) => { const from = l.length; fn(); for (const p of l.slice(from)) { p.swing = swing; p.pivot = pivot; } };
  if (skirt) { cyl(l, 0, 0, 0.78, 0.36, 0.1, 1.75, legs, 8); box(l, 0.3, 0, 0.5, 0.7, 0.4, 1.7, lighter(legs, 0.55)); }
  else for (const k of [-1, 1]) limb(k, 1.5, () => { box(l, 0, k * 0.24, 0.38, 0.36, 0.5, 1.6, legs); box(l, 0.1, k * 0.24, 0.62, 0.38, 0, 0.55, BOOT); });
  cyl(l, 0, 0, 0.42, 0.56, 1.45, 2.5, coat, 7);
  if (!skirt) { cyl(l, 0, 0, 0.6, 0.44, 1.15, 1.6, darker(coat, 0.15), 7); box(l, 0, 0, 0.9, 0.92, 1.52, 1.66, trim ?? [70, 48, 36]); }
  box(l, 0.42, 0, 0.2, 0.3, 1.75, 2.45, trim ?? [244, 234, 208]);
  for (const k of [-1, 1]) {
    if (load === 'crate' || load === 'basket' && k === 1) { box(l, 0.42, k * 0.55, 0.95, 0.26, 1.75, 2.05, coat); box(l, 0.95, k * 0.5, 0.26, 0.26, 1.75, 2.02, flesh); }
    else limb(-k, 2.4, () => { box(l, 0, k * 0.64, 0.32, 0.27, 1.5, 2.46, coat); box(l, 0.04, k * 0.64, 0.26, 0.24, 1.24, 1.5, flesh); });
  }
  cyl(l, 0, 0, 0.3, 0.36, 2.55, 2.9, flesh, 7); cyl(l, 0, 0, 0.36, 0.27, 2.9, 3.2, flesh, 7); box(l, 0.38, 0, 0.14, 0.12, 2.78, 2.92, flesh);
  if (hat === 'bonnet') { cyl(l, -0.07, 0, 0.42, 0.4, 2.62, 3.05, [248, 240, 220], 7); cyl(l, -0.07, 0, 0.4, 0.2, 3.05, 3.4, [248, 240, 220], 7); }
  else { cyl(l, -0.08, 0, 0.37, 0.4, 2.7, 3.05, hair, 7); cyl(l, -0.03, 0, 0.39, 0.22, 3.04, 3.32, hair, 7); if (skirt) box(l, -0.38, 0, 0.3, 0.36, 2.35, 2.85, hair); }
  if (hat === 'tricorn') { const p = part(l, 0, 0, 3); for (const h of [3.02, 3.3]) face(p, [[0.78, 0, h], [-0.5, 0.68, h], [-0.5, -0.68, h]], h > 3.2 ? trim ?? lighter(hatCol, 0.12) : hatCol, { flat: true }); for (const [q, r] of [[[0.78, 0], [-0.5, 0.68]], [[-0.5, 0.68], [-0.5, -0.68]], [[-0.5, -0.68], [0.78, 0]]]) face(p, [[...q, 3.02], [...r, 3.02], [...r, 3.3], [...q, 3.3]], hatCol); cyl(l, 0, 0, 0.36, 0.28, 3.2, 3.52, hatCol, 7); }
  else if (hat === 'cap') cyl(l, 0.03, 0, 0.42, 0.34, 3, 3.38, hatCol, 7);
  else if (hat === 'scarf') { cyl(l, 0, 0, 0.41, 0.24, 2.98, 3.36, hatCol, 7); box(l, -0.42, 0.12, 0.12, 0.2, 2.55, 3.05, hatCol); }
  else if (hat === 'straw') { cyl(l, 0, 0, 0.82, 0.74, 3.02, 3.12, [222, 190, 112], 9); cyl(l, 0, 0, 0.4, 0.32, 3.12, 3.45, [214, 178, 100], 7); }
  if (load === 'sack') { cyl(l, -0.5, 0.2, 0.42, 0.52, 1.7, 2.5, [214, 190, 142], 7); cyl(l, -0.5, 0.2, 0.52, 0.2, 2.5, 3, [204, 178, 130], 7); }
  else if (load === 'crate') box(l, 1.05, 0, 0.9, 1.15, 1.7, 2.5, [196, 148, 90]);
  else if (load === 'basket') { cyl(l, 0.95, 0.55, 0.34, 0.5, 1.45, 1.9, [178, 130, 74], 7); cyl(l, 0.95, 0.55, 0.42, 0.2, 1.9, 2.15, [206, 84, 52], 6); }
  const c = Math.cos(a), n = Math.sin(a), spin = ([p, q, r]) => [x + (p * c - q * n) * s, y + (p * n + q * c) * s, z + r * s];
  for (const p of l) list.push({ grade: Math.max(1, list.grade ?? 0), far: false, cast: false, alive: true, swing: p.swing, pivot: p.pivot, c: spin(p.c), f: p.f.map(f => ({ ...f, pts: f.pts.map(spin), n: [f.n[0] * c - f.n[1] * n, f.n[0] * n + f.n[1] * c, f.n[2]], lift: f.lift * s })) });
}
