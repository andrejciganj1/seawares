// Building blocks for the rooms a player steps into: timber, barrels, awnings and people, all packed into one mesh.
// Here x runs to the right, y up and z towards the viewer. A grown person is 3.4 tall.
import * as THREE from '../../vendor/three/three.module.js';
import { h2 } from '../random.js';
import { mix } from '../render/style.js';
import { Batch, linear, shape } from './geometry.js';

const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0).toNonIndexed(), BALL = new THREE.IcosahedronGeometry(1, 1);
const tubes = new Map();
const tube = (top, n) => { const k = `${top}|${n}`; if (!tubes.has(k)) tubes.set(k, new THREE.CylinderGeometry(top, 1, 1, n).translate(0, 0.5, 0).toNonIndexed()); return tubes.get(k); };
const e = new THREE.Euler(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
const matrix = (x, y, z, sx, sy, sz, rx, ry, rz) => new THREE.Matrix4().compose(P.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz));

export const WOOD = [150, 104, 64], OAK = [112, 74, 46], PALE = [206, 166, 112], IRON = [66, 70, 80], STONE = [196, 184, 162], BRASS = [214, 168, 78], LINEN = [240, 226, 194], SKIN = [[232, 188, 148], [206, 154, 112], [150, 102, 70], [240, 202, 168]];

export class Kit {
  constructor(size = 20000) { this.b = new Batch(size); this.m = new THREE.Matrix4(); this.k = 0; }
  /** Everything added inside `fn` is placed relative to this spot. */
  at(x, y, z, ry, fn, scale = 1) { const was = this.m; this.m = was.clone().multiply(matrix(x, y, z, scale, scale, scale, 0, ry, 0)); fn(this); this.m = was; return this; }
  put(geo, colour, m) {
    const g = geo.attributes.position.array, n = geo.attributes.normal.array, b = this.b, count = g.length / 3, M = this.m.clone().multiply(m);
    nm.getNormalMatrix(M); b.room(count);
    const c = linear(mix(colour, h2(this.k++, 7) < 0.5 ? [255, 240, 214] : [40, 28, 24], h2(this.k, 3) * 0.09)); // no two planks are quite the same
    for (let i = 0, o = b.n * 3; i < g.length; i += 3, o += 3) {
      v.set(g[i], g[i + 1], g[i + 2]).applyMatrix4(M); b.pos[o] = v.x; b.pos[o + 1] = v.y; b.pos[o + 2] = v.z;
      v.set(n[i], n[i + 1], n[i + 2]).applyMatrix3(nm).normalize(); b.nor[o] = v.x; b.nor[o + 1] = v.y; b.nor[o + 2] = v.z;
      b.col.set(c, o);
    }
    b.n += count;
  }
  /** A box standing on y, turned by rx, ry and rz about the middle of its foot. */
  box(x, y, z, w, h, d, c, ry = 0, rz = 0, rx = 0) { this.put(BOX, c, matrix(x, y, z, w, h, d, rx, ry, rz)); return this; }
  tube(x, y, z, r, h, c, { top = 1, n = 9, rx = 0, ry = 0, rz = 0, flat = 1 } = {}) { this.put(tube(top, n), c, matrix(x, y, z, r, h, r * flat, rx, ry, rz)); return this; }
  ball(x, y, z, rx, ry, rz, c) { this.put(BALL, c, matrix(x, y, z, rx, ry, rz, 0, 0, 0)); return this; }
  /** A straight beam between two points. */
  beam(p, r, w, c) {
    const d = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], len = Math.hypot(...d), m = new THREE.Matrix4().compose(P.set(...p), q.setFromUnitVectors(v.set(0, 1, 0), new THREE.Vector3(...d).normalize()), S.set(w, len, w));
    this.put(BOX, c, m); return this;
  }
  /** One of the game's own models: a house, or a ship. */
  model(args, x, y, z, ry, scale) {
    const s = shape(...args), m = matrix(x, y, z, scale, scale, scale, 0, ry, 0), b = this.b, M = this.m.clone().multiply(m);
    nm.getNormalMatrix(M); b.room(s.n);
    for (let i = 0, o = b.n * 3; i < s.n * 3; i += 3, o += 3) {
      v.set(s.pos[i], s.pos[i + 1], s.pos[i + 2]).applyMatrix4(M); b.pos[o] = v.x; b.pos[o + 1] = v.y; b.pos[o + 2] = v.z;
      v.set(s.nor[i], s.nor[i + 1], s.nor[i + 2]).applyMatrix3(nm).normalize(); b.nor[o] = v.x; b.nor[o + 1] = v.y; b.nor[o + 2] = v.z;
    }
    b.col.set(s.col.subarray(0, s.n * 3), b.n * 3); b.n += s.n; return this;
  }
  geometry() { return this.b.geometry(); }

  barrel(x, y, z, s = 1, c = WOOD) {
    return this.at(x, y, z, 0, k => { k.tube(0, 0, 0, 0.62, 0.9, c, { top: 1.2 }); k.tube(0, 0.9, 0, 0.744, 0.9, c, { top: 0.833 }); for (const h of [0.25, 1.4]) k.tube(0, h, 0, 0.72, 0.12, IRON); k.tube(0, 1.8, 0, 0.55, 0.04, PALE); }, s);
  }
  /** A barrel on its side, its head towards +z. */
  cask(x, y, z, r, c = WOOD) { this.tube(x, y, z - r * 1.3, r, r * 2.6, c, { rx: Math.PI / 2, n: 12 }); for (const d of [-0.9, 0.9]) this.tube(x, y, z + d * r, r * 1.05, r * 0.16, IRON, { rx: Math.PI / 2, n: 12 }); this.tube(x, y, z + r * 1.3, r * 0.8, 0.04, PALE, { rx: Math.PI / 2, n: 12 }); return this; }
  crate(x, y, z, s, ry = 0, c = PALE) { return this.at(x, y, z, ry, k => { k.box(0, 0, 0, 1, 0.92, 1, c); for (const a of [-0.47, 0.47]) for (const b of [-0.47, 0.47]) k.box(a, 0, b, 0.14, 1, 0.14, WOOD); for (const h of [0, 0.86]) k.box(0, h, 0, 1.06, 0.12, 1.06, WOOD); }, s); }
  sack(x, y, z, c, s = 1) { return this.at(x, y, z, h2(x * 9 | 0, z * 9 | 0) * 3, k => { k.tube(0, 0, 0, 0.62, 0.55, [204, 176, 126], { top: 1.12, n: 8 }); k.tube(0, 0.55, 0, 0.69, 0.5, [214, 188, 138], { top: 0.8, n: 8 }); k.ball(0, 1.02, 0, 0.5, 0.26, 0.5, c); }, s); }
  basket(x, y, z, c, s = 1) { return this.at(x, y, z, 0, k => { k.tube(0, 0, 0, 0.5, 0.62, [178, 132, 78], { top: 1.25, n: 10 }); k.ball(0, 0.6, 0, 0.55, 0.34, 0.55, c); }, s); }
  table(x, y, z, w, d, h = 1.7, c = WOOD) { this.box(x, y + h - 0.16, z, w, 0.18, d, c); for (const a of [-1, 1]) for (const b of [-1, 1]) this.box(x + a * (w / 2 - 0.22), y, z + b * (d / 2 - 0.22), 0.24, h - 0.16, 0.24, OAK); return this; }
  /** A market stall facing +z, with a striped awning. */
  stall(x, z, ry, [c1, c2], fn, w = 5.4) {
    return this.at(x, 0, z, ry, k => {
      for (const a of [-1, 1]) { k.box(a * w / 2, 0, -1.5, 0.22, 5.2, 0.22, OAK); k.box(a * w / 2, 0, 1.4, 0.22, 4.3, 0.22, OAK); }
      k.box(0, 0, 0.7, w, 1.55, 1.5, WOOD); for (let i = 0; i < 6; i++) k.box(-w / 2 + (i + 0.5) * w / 6, 0.06, 1.47, w / 6 - 0.06, 1.42, 0.06, i % 2 ? PALE : WOOD);
      k.box(0, 1.55, 0.7, w + 0.2, 0.14, 1.8, PALE);
      const n = 7, slope = Math.atan2(0.95, 3.6);
      for (let i = 0; i < n; i++) { const X = -w / 2 - 0.2 + (i + 0.5) * (w + 0.4) / n, c = i % 2 ? c2 : c1; k.box(X, 4.8, -0.05, (w + 0.4) / n, 0.1, 4, c, 0, 0, slope); k.box(X, 3.78, 1.93, (w + 0.4) / n, 0.55, 0.08, c); }
      fn?.(k);
    });
  }
  /**
   * Someone facing +z. `pose`: stand, sit, cheer (one arm up) or work (both arms forward). `hat`: tricorn, scarf, cap, bonnet or none.
   */
  person(x, y, z, ry, { coat = [90, 100, 120], legs = [70, 58, 50], hat = 'none', hatCol = [60, 46, 40], skin = 0, hair = [80, 56, 38], pose = 'stand', skirt = false, apron = false, beard = false } = {}, scale = 1) {
    const face = SKIN[skin % 4];
    return this.at(x, y, z, ry, k => {
      const sit = pose === 'sit' || pose === 'cheerSit', hip = sit ? 1.12 : 1.4;
      if (skirt) k.tube(0, 0.05, sit ? 0.25 : 0, sit ? 0.8 : 0.72, hip, legs, { top: 0.5 });
      else for (const s of [-1, 1]) {
        if (sit) { k.box(s * 0.22, hip - 0.24, 0.45, 0.32, 0.32, 1, legs); k.box(s * 0.22, 0.1, 0.86, 0.27, hip - 0.2, 0.3, legs); } else k.box(s * 0.21, 0.1, 0, 0.31, hip, 0.36, legs);
        k.box(s * 0.22, 0, sit ? 0.96 : 0.1, 0.33, 0.2, 0.58, [52, 38, 32]);
      }
      if (!skirt) k.tube(0, hip - 0.34, 0, 0.53, 0.45, coat, { top: 0.88, flat: 0.72 });
      k.tube(0, hip, 0, 0.42, 1.16, coat, { top: 1.12, flat: 0.68 }); k.ball(0, hip + 1.14, 0, 0.48, 0.17, 0.33, coat);
      k.box(0, hip + 0.02, 0, 0.88, 0.13, 0.62, [66, 46, 34]); if (apron) k.box(0, hip - 0.6, 0.3, 0.62, 1.5, 0.08, [236, 224, 198]); else k.box(0, hip + 0.55, 0.27, 0.22, 0.6, 0.08, LINEN);
      for (const s of [-1, 1]) {
        const shoulder = [s * 0.5, hip + 1.08, 0], up = s === 1 && /cheer/.test(pose), out = pose === 'work' || sit || up;
        const elbow = up ? [s * 0.78, hip + 1.55, 0.2] : out ? [s * 0.62, hip + 0.5, 0.32] : [s * 0.66, hip + 0.5, 0.02], hand = up ? [s * 0.72, hip + 2.12, 0.34] : out ? [s * 0.3, hip + 0.55, 0.92] : [s * 0.64, hip - 0.02, 0.16];
        k.beam(shoulder, elbow, 0.25, coat); k.beam(elbow, hand, 0.21, coat); k.ball(...hand, 0.14, 0.14, 0.14, face);
        if (up) k.mug(hand[0], hand[1] + 0.02, hand[2] + 0.1);
      }
      const h = hip + 1.6;
      k.tube(0, hip + 1.12, 0, 0.15, 0.3, face); k.ball(0, h, 0, 0.32, 0.37, 0.34, face); k.ball(0, h + 0.08, -0.07, 0.345, 0.37, 0.33, hair); k.box(0, h - 0.06, 0.32, 0.08, 0.13, 0.1, face);
      for (const s of [-1, 1]) k.box(s * 0.12, h + 0.04, 0.315, 0.055, 0.07, 0.03, [40, 30, 28]);
      if (beard) k.ball(0, h - 0.2, 0.14, 0.25, 0.25, 0.22, hair);
      if (hat === 'tricorn') { k.tube(0, h + 0.2, 0, 0.62, 0.17, hatCol, { n: 3, top: 1.12, ry: Math.PI }); k.ball(0, h + 0.27, 0, 0.32, 0.25, 0.32, hatCol); }
      else if (hat === 'scarf') { k.ball(0, h + 0.13, -0.01, 0.355, 0.32, 0.36, hatCol); k.box(0.1, h - 0.2, -0.36, 0.14, 0.36, 0.07, hatCol, 0, 0.25); }
      else if (hat === 'cap') { k.tube(0, h + 0.12, 0, 0.36, 0.24, hatCol, { top: 0.8 }); k.ball(0, h + 0.36, 0, 0.3, 0.12, 0.3, hatCol); }
      else if (hat === 'bonnet') k.ball(0, h + 0.1, -0.09, 0.39, 0.39, 0.35, LINEN);
    }, scale);
  }
  mug(x, y, z) { this.tube(x, y, z, 0.17, 0.36, [170, 126, 78]); this.ball(x, y + 0.36, z, 0.17, 0.08, 0.17, [250, 244, 226]); return this; }
  candle(x, y, z, h = 0.5) { return this.tube(x, y, z, 0.09, h, [244, 234, 204]); }
  bottle(x, y, z, c = [62, 98, 66]) { this.tube(x, y, z, 0.15, 0.5, c); this.tube(x, y + 0.5, z, 0.15, 0.14, c, { top: 0.4 }); this.tube(x, y + 0.6, z, 0.06, 0.26, c); return this; }
  /** Paving or planking: a slab broken into stones of slightly different shades. */
  paving(x0, z0, x1, z1, y, step, c, seed = 0, wide = 1) {
    this.box((x0 + x1) / 2, y - 0.5, (z0 + z1) / 2, x1 - x0, 0.46, z1 - z0, mix(c, [70, 58, 50], 0.45));
    for (let z = z0, r = 0; z < z1 - 0.01; z += step, r++) for (let x = x0 - (r % 2) * step * wide / 2; x < x1; x += step * wide) {
      const a = Math.max(x0, x) + 0.05, b = Math.min(x1, x + step * wide) - 0.05; if (b - a < 0.15) continue;
      this.box((a + b) / 2, y - 0.1, z + step / 2, b - a, 0.1, Math.min(step, z1 - z) - 0.1, mix(c, [150, 116, 84], h2(Math.round(x * 7) + seed, Math.round(z * 7)) * 0.42));
    }
    return this;
  }
}
export const people = [
  { coat: [58, 86, 122], legs: [72, 60, 54], hat: 'tricorn', hatCol: [44, 42, 50] }, { coat: [140, 62, 48], legs: [104, 78, 60], hat: 'bonnet', skirt: true, skin: 3, hair: [150, 100, 58] },
  { coat: [122, 88, 54], legs: [58, 52, 54], hat: 'cap', hatCol: [96, 72, 48], skin: 1, beard: true }, { coat: [92, 112, 74], legs: [70, 58, 46], hat: 'scarf', hatCol: [186, 62, 44], skin: 2 },
  { coat: [206, 178, 132], legs: [84, 104, 122], hat: 'bonnet', skirt: true, skin: 1 }, { coat: [104, 62, 84], legs: [52, 46, 50], hat: 'tricorn', hatCol: [70, 48, 36], skin: 0, hair: [180, 176, 168], beard: true },
  { coat: [226, 212, 180], legs: [90, 66, 48], hat: 'scarf', hatCol: [58, 104, 122], skin: 3, beard: true }, { coat: [66, 74, 62], legs: [100, 82, 64], hat: 'cap', hatCol: [150, 56, 42], skin: 1, hair: [40, 32, 30], beard: true },
];
