// Building blocks for the rooms a player steps into: timber, barrels, awnings and people, all packed into one mesh.
// Here x runs to the right, y up and z towards the viewer. A grown person is 3.4 tall.
import * as THREE from '../../vendor/three/three.module.js';
import { h2 } from '../random.js';
import { mix } from '../render/style.js';
import { Batch, linear, shape } from './geometry.js';

const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0).toNonIndexed(), BALL = new THREE.IcosahedronGeometry(1, 1);
const tubes = new Map();
const tube = (top, n) => { const k = `${top}|${n}`; if (!tubes.has(k)) tubes.set(k, new THREE.CylinderGeometry(top, 1, 1, n).translate(0, 0.5, 0).toNonIndexed()); return tubes.get(k); };
const TURN = Math.PI * 2, e = new THREE.Euler(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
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
  /** A round limb from one point to another, `r` thick at the start and `r2` at the end. */
  rod(p, w, r, r2, c, n = 8) { const d = [w[0] - p[0], w[1] - p[1], w[2] - p[2]]; this.put(tube(Math.round(r2 / r * 100) / 100, n), c, new THREE.Matrix4().compose(P.set(...p), q.setFromUnitVectors(v.set(0, 1, 0), new THREE.Vector3(...d).normalize()), S.set(r, Math.hypot(...d), r))); return this; }
  ball(x, y, z, rx, ry, rz, c) { this.put(BALL, c, matrix(x, y, z, rx, ry, rz, 0, 0, 0)); return this; }
  /** A straight beam between two points. */
  beam(p, r, w, c) {
    const d = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], len = Math.hypot(...d), m = new THREE.Matrix4().compose(P.set(...p), q.setFromUnitVectors(v.set(0, 1, 0), new THREE.Vector3(...d).normalize()), S.set(w, len, w));
    this.put(BOX, c, m); return this;
  }
  /** One of the game's own models: a house, or a ship. */
  model(args, x, y, z, ry, scale) {
    this.solid(shape(...args), matrix(x, y, z, scale, scale, scale, 0, ry, 0)); return this;
  }
  solid(s, m) {
    if (s.trimmings) this.solid(s.trimmings, m);
    const b = this.b, M = this.m.clone().multiply(m);
    nm.getNormalMatrix(M); b.room(s.n);
    for (let i = 0, o = b.n * 3; i < s.n * 3; i += 3, o += 3) {
      v.set(s.pos[i], s.pos[i + 1], s.pos[i + 2]).applyMatrix4(M); b.pos[o] = v.x; b.pos[o + 1] = v.y; b.pos[o + 2] = v.z;
      v.set(s.nor[i], s.nor[i + 1], s.nor[i + 2]).applyMatrix3(nm).normalize(); b.nor[o] = v.x; b.nor[o + 1] = v.y; b.nor[o + 2] = v.z;
    }
    b.col.set(s.col.subarray(0, s.n * 3), b.n * 3); b.n += s.n;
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
   * Someone facing +z; their right side is -x. `pose`: stand, sit, cheer (one arm up) or work (both arms forward). `hat`: tricorn, scarf, cap, bonnet or none.
   * `arms` places an arm as [elbow, hand], by side (-1 or 1); null leaves it out, for an arm that moves. `spread` sets the knees apart.
   */
  person(x, y, z, ry, { coat = [90, 100, 120], legs = [70, 58, 50], hat = 'none', hatCol = [60, 46, 40], skin = 0, hair = [80, 56, 38], pose = 'stand', skirt = false, apron = false, beard = false, spread = 0.22, arms = {} } = {}, scale = 1) {
    const face = SKIN[skin % 4], dark = mix(coat, [30, 22, 26], 0.35), pale = mix(coat, [255, 244, 222], 0.3), BOOT = [58, 42, 34], who = coat[0] + legs[1] + skin; // `who` settles small differences
    return this.at(x, y, z, ry, k => {
      const sit = pose === 'sit' || pose === 'cheerSit', hip = sit ? 1.12 : 1.4, gentle = hat === 'tricorn' || who % 3 === 0;
      if (skirt) { // a full skirt with a hem, and shoes under it
        k.tube(0, 0.08, sit ? 0.25 : 0, sit ? 0.84 : 0.78, hip * 0.55, legs, { top: 0.8, n: 12 }); k.tube(0, 0.08 + hip * 0.55, sit ? 0.12 : 0, sit ? 0.67 : 0.625, hip * 0.5, legs, { top: 0.68, n: 12 }); k.tube(0, 0.06, sit ? 0.25 : 0, sit ? 0.86 : 0.8, 0.13, mix(legs, [255, 240, 214], 0.4), { n: 12 });
        for (const s of [-1, 1]) k.ball(s * 0.22, 0.09, sit ? 1.05 : 0.68, 0.14, 0.1, 0.22, BOOT);
      } else for (const s of [-1, 1]) {
        const hem = s * spread, foot = sit ? 0.92 : 0.04, knee = sit ? [hem, hip - 0.1, 0.88] : [hem, 0.82, 0.05], sock = gentle ? [236, 226, 204] : BOOT;
        k.rod([s * 0.21, hip - (sit ? 0.06 : 0), 0], knee, 0.22, 0.17, legs); k.ball(...knee, 0.18, 0.17, 0.18, legs); k.rod(knee, [hem, 0.16, foot], 0.15, 0.12, sock); if (!gentle) k.tube(hem, 0.5, sit ? 0.9 : 0.05, 0.2, 0.16, mix(BOOT, [160, 120, 84], 0.4), { n: 8 }); // boot tops
        k.box(hem, 0, foot + 0.1, 0.27, 0.07, 0.6, [36, 26, 24]); k.ball(hem, 0.14, foot + 0.2, 0.15, 0.13, 0.27, BOOT); k.ball(hem, 0.18, foot - 0.02, 0.15, 0.17, 0.16, BOOT); if (gentle) k.box(hem, 0.2, foot + 0.3, 0.16, 0.05, 0.12, BRASS);
        if (!sit) k.box(s * 0.27, hip - 0.72, -0.22, 0.42, 0.85, 0.12, dark, s * 0.25, 0, 0.12); // coat tails
      }
      if (!skirt) k.tube(0, hip - 0.34, 0, 0.54, 0.45, coat, { top: 0.86, flat: 0.74, n: 12 });
      k.tube(0, hip, 0, 0.42, 0.6, coat, { top: 1.1, flat: 0.72, n: 12 }); k.tube(0, hip + 0.6, 0, 0.462, 0.56, coat, { top: 1.04, flat: 0.68, n: 12 }); k.ball(0, hip + 1.13, 0, 0.5, 0.18, 0.34, coat);
      k.tube(0, hip + 0.02, 0, 0.46, 0.13, [66, 46, 34], { flat: 0.76, n: 12 }); k.box(0, hip + 0.01, 0.33, 0.17, 0.15, 0.06, BRASS);
      if (apron) { k.box(0, hip - 0.62, 0.36, 0.66, 0.7, 0.06, [236, 224, 198], 0, 0, -0.06); k.box(0, hip + 0.1, 0.33, 0.52, 0.82, 0.06, [236, 224, 198]); for (const s of [-1, 1]) k.beam([s * 0.22, hip + 0.9, 0.34], [s * 0.2, hip + 1.24, 0.1], 0.07, [226, 210, 180]); k.box(0.02, hip - 0.35, 0.4, 0.3, 0.22, 0.03, [218, 202, 172]); }
      else {
        k.box(0, hip + 0.16, 0.29, 0.26, 0.98, 0.08, skirt ? mix(coat, LINEN, 0.6) : LINEN); // shirt front
        for (const s of [-1, 1]) { k.box(s * 0.19, hip + 0.42, 0.31, 0.13, 0.74, 0.07, pale, 0, s * -0.13); if (gentle && !skirt) for (let i = 0; i < 4; i++) k.ball(s * 0.27, hip + 0.18 + i * 0.22, 0.33, 0.035, 0.035, 0.03, BRASS); }
        if (skirt) for (let i = 0; i < 3; i++) k.beam([-0.11, hip + 0.3 + i * 0.2, 0.345], [0.11, hip + 0.44 + i * 0.2, 0.345], 0.03, dark); else { k.ball(0, hip + 1.16, 0.24, 0.17, 0.11, 0.1, hat === 'scarf' ? hatCol : LINEN); k.box(0.03, hip + 0.86, 0.35, 0.13, 0.28, 0.04, hat === 'scarf' ? hatCol : LINEN, 0, 0.12); } // neckcloth
      }
      for (const s of [-1, 1]) {
        if (arms[s] === null) continue;
        const up = s === 1 && /cheer/.test(pose), out = pose === 'work' || sit || up;
        const elbow = arms[s]?.[0] ?? (up ? [s * 0.78, hip + 1.55, 0.2] : out ? [s * 0.62, hip + 0.5, 0.32] : [s * 0.66, hip + 0.5, 0.02]);
        const hand = arms[s]?.[1] ?? (up ? [s * 0.72, hip + 2.12, 0.34] : out ? [s * 0.3, hip + 0.55, 0.92] : [s * 0.64, hip - 0.02, 0.16]);
        k.upperArm([s * 0.46, hip + 1.06, 0], elbow, coat); k.forearm(elbow, hand, coat, face, apron || hat === 'scarf', s);
        if (up) k.mug(hand[0], hand[1] + 0.02, hand[2] + 0.1);
      }
      const h = hip + 1.6, brow = mix(hair, [30, 22, 20], 0.4), flush = mix(face, [206, 92, 76], 0.35);
      k.rod([0, hip + 1.08, 0], [0, h - 0.2, 0.02], 0.17, 0.15, face);
      k.ball(0, h, 0, 0.32, 0.37, 0.34, face); k.ball(0, h - 0.16, 0.09, 0.24, 0.2, 0.24, face); // skull and jaw
      k.ball(0, h - 0.03, 0.35, 0.055, 0.075, 0.07, mix(face, flush, 0.4)); k.beam([0, h + 0.08, 0.31], [0, h - 0.02, 0.37], 0.06, face);
      for (const s of [-1, 1]) {
        k.ball(s * 0.32, h - 0.01, 0.0, 0.05, 0.09, 0.07, face); k.ball(s * 0.19, h - 0.09, 0.245, 0.08, 0.065, 0.06, flush);
        k.ball(s * 0.125, h + 0.06, 0.3, 0.06, 0.05, 0.035, [250, 246, 238]); k.ball(s * 0.12, h + 0.058, 0.327, 0.032, 0.037, 0.02, [40, 30, 28]); k.box(s * 0.13, h + 0.13, 0.305, 0.13, 0.03, 0.04, brow, s * 0.25, s * 0.08);
      }
      k.box(0, h - 0.19, 0.31, 0.15, 0.03, 0.03, [150, 72, 62]);
      k.ball(0, h + 0.1, -0.08, 0.35, 0.36, 0.33, hair); if (hat === 'none') { k.ball(0.09, h + 0.27, 0.16, 0.22, 0.12, 0.18, hair); for (const s of [-1, 1]) k.box(s * 0.305, h - 0.1, 0.09, 0.05, 0.24, 0.1, hair); }
      if (skirt && hat !== 'bonnet') k.ball(0, h + 0.05, -0.4, 0.17, 0.19, 0.16, hair); // a bun
      if (hat === 'tricorn' && !skirt) { k.rod([0, h - 0.08, -0.36], [0, h - 0.62, -0.42], 0.09, 0.05, hair, 6); k.box(0, h - 0.2, -0.4, 0.2, 0.08, 0.06, [40, 34, 38]); } // a queue tied with ribbon
      if (beard) { k.ball(0, h - 0.24, 0.13, 0.25, 0.2, 0.2, hair); k.ball(0, h - 0.38, 0.17, 0.15, 0.15, 0.13, hair); for (const s of [-1, 1]) k.rod([0, h - 0.12, 0.35], [s * 0.15, h - 0.17, 0.29], 0.04, 0.02, hair, 5); }
      if (hat === 'tricorn') {
        const brim = [0, 1, 2].map(i => [Math.sin(i * TURN / 3) * 0.68, Math.cos(i * TURN / 3) * 0.68]); k.tube(0, h + 0.16, 0, 0.62, 0.05, hatCol, { n: 3, ry: 0 });
        brim.forEach(([a, b], i) => { const [c, d] = brim[(i + 1) % 3], turn = Math.atan2(-(d - b), c - a), X = (a + c) / 2, Z = (b + d) / 2, long = Math.hypot(c - a, d - b); k.box(X * 0.9, h + 0.16, Z * 0.9, long * 0.94, 0.22, 0.06, hatCol, turn); k.box(X * 0.9, h + 0.37, Z * 0.9, long * 0.95, 0.045, 0.08, gentle ? BRASS : dark, turn); }); // a turned-up brim edged with braid
        k.ball(0, h + 0.27, -0.02, 0.35, 0.33, 0.35, hatCol);
      }
      else if (hat === 'scarf') { k.ball(0, h + 0.13, -0.01, 0.355, 0.32, 0.36, hatCol); k.box(0.1, h - 0.24, -0.38, 0.13, 0.36, 0.06, hatCol, 0, 0.25); k.box(-0.08, h - 0.2, -0.38, 0.12, 0.3, 0.06, hatCol, 0, -0.3); k.ball(0, h + 0.1, -0.36, 0.09, 0.08, 0.07, hatCol); k.tube(0, h + 0.13, 0, 0.358, 0.07, mix(hatCol, [255, 240, 214], 0.35), { n: 12 }); }
      else if (hat === 'cap') { k.tube(0, h + 0.12, 0, 0.36, 0.24, hatCol, { top: 0.8 }); k.ball(0, h + 0.36, 0, 0.3, 0.12, 0.3, hatCol); k.box(0, h + 0.15, 0.36, 0.42, 0.05, 0.22, hatCol, 0, 0, 0.15); }
      else if (hat === 'bonnet') { k.ball(0, h + 0.1, -0.1, 0.39, 0.39, 0.36, LINEN); for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI; k.ball(Math.cos(a) * 0.35, h + 0.04 + Math.sin(a) * 0.36, 0.13, 0.075, 0.075, 0.06, [252, 246, 230]); } }
    }, scale);
  }
  upperArm(shoulder, elbow, coat) { this.ball(...shoulder, 0.19, 0.2, 0.2, coat); this.rod(shoulder, elbow, 0.165, 0.14, coat); this.ball(...elbow, 0.14, 0.14, 0.14, coat); }
  /** From the elbow to the fingers, in a sleeve that is rolled up or turned back at the cuff. */
  forearm(elbow, hand, coat, face, rolled, s) {
    const along = f => elbow.map((q, i) => q + (hand[i] - q) * f), wrist = along(rolled ? 0.3 : 0.8);
    this.rod(elbow, wrist, 0.14, 0.125, coat); if (rolled) this.rod(wrist, hand, 0.1, 0.085, face);
    this.rod(along(rolled ? 0.18 : 0.66), wrist, 0.17, 0.18, mix(coat, ...(rolled ? [[255, 244, 222], 0.3] : [[30, 22, 26], 0.35])));
    this.ball(...hand, 0.125, 0.12, 0.125, face); this.rod(hand, along(1.12), 0.1, 0.075, face, 6); this.ball(hand[0] - s * 0.1, hand[1] + 0.05, hand[2] + 0.04, 0.05, 0.05, 0.09, face);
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
