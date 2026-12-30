// Turns the game's inked models into 3D geometry, and packs many of them into one mesh so that a whole town is a single draw.
// Game space is (x, y) on the map with z up; three.js has y up, so a point (x, y, z) here becomes (x, z, y) there.
import * as THREE from '../../vendor/three/three.module.js';
import { model } from '../render/models.js';
import { figure } from '../render/figures.js';
import { mix } from '../render/style.js';

const tmp = new THREE.Color();
/** An sRGB colour, 0 to 255 per channel, as the linear values the renderer works in. */
export const linear = c => { tmp.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace); return [tmp.r, tmp.g, tmp.b]; };
const grey = c => { const g = c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2; return [g, g, g]; };
export const MOODS = {
  '': c => c,
  burnt: c => mix([54, 44, 42], c, 0.1),
  shut: c => mix(mix(c, grey(c), 0.7), [132, 128, 112], 0.45),
};

/** A growing list of triangles with normals and colours, written straight into typed arrays. */
export class Batch {
  constructor(n = 3000) { this.n = 0; this.alloc(n); this.trimmings = null; }
  /** Where to put things that throw no shadow. They come last in the finished mesh, so that the shadows can be drawn without them. */
  get light() { return this.trimmings ??= new Batch(1500); }
  alloc(n) {
    const old = this.pos ? [this.pos, this.nor, this.col] : null;
    this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.cap = n;
    if (old) [this.pos, this.nor, this.col].forEach((a, i) => a.set(old[i]));
  }
  room(n) { if (this.n + n > this.cap) this.alloc(Math.max(this.cap * 2, this.n + n)); }
  vertex(x, y, z, nx, ny, nz, c) {
    const i = this.n++ * 3;
    this.pos[i] = x; this.pos[i + 1] = z; this.pos[i + 2] = y;
    this.nor[i] = nx; this.nor[i + 1] = nz; this.nor[i + 2] = ny;
    this.col[i] = c[0]; this.col[i + 1] = c[1]; this.col[i + 2] = c[2];
  }
  /** A flat convex face. Its corners may run either way round; `n` says which side is out. */
  face(pts, n, c) {
    const [p, q, r] = pts, ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
    // Swapping y and z mirrors space, so faces are wound the other way from game space
    const flip = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] > 0;
    this.room((pts.length - 2) * 3);
    for (let i = 1; i < pts.length - 1; i++) for (const k of flip ? [0, i + 1, i] : [0, i, i + 1]) this.vertex(...pts[k], ...n, c);
  }
  /** Add a finished shape at a place on the map. */
  add(s, x, y, z, { a = 0, scale = 1, tall = 1 } = {}) {
    if (s.trimmings) this.light.add(s.trimmings, x, y, z, { a, scale, tall });
    this.room(s.n);
    const c = Math.cos(a), k = Math.sin(a), o = this.n * 3, { pos, nor, col } = this;
    for (let i = 0; i < s.n * 3; i += 3) {
      const px = s.pos[i], pz = s.pos[i + 2], nx = s.nor[i], nz = s.nor[i + 2];
      pos[o + i] = x + (px * c - pz * k) * scale; pos[o + i + 1] = z + s.pos[i + 1] * scale * tall; pos[o + i + 2] = y + (px * k + pz * c) * scale;
      nor[o + i] = nx * c - nz * k; nor[o + i + 1] = s.nor[i + 1]; nor[o + i + 2] = nx * k + nz * c;
    }
    col.set(s.col.subarray(0, s.n * 3), o);
    this.n += s.n;
  }
  /** A box standing on (x, y, z), turned by `a`. */
  box(x, y, z, w, d, h, a, colour) {
    const c = Math.cos(a), s = Math.sin(a), A = w / 2, B = d / 2, col = linear(colour);
    const at = (X, Y, Z) => [x + X * c - Y * s, y + X * s + Y * c, z + Z];
    this.face([at(-A, -B, h), at(A, -B, h), at(A, B, h), at(-A, B, h)], [0, 0, 1], col);
    for (const [X0, Y0, X1, Y1, nx, ny] of [[-A, -B, A, -B, 0, -1], [A, -B, A, B, 1, 0], [A, B, -A, B, 0, 1], [-A, B, -A, -B, -1, 0]])
      this.face([at(X0, Y0, 0), at(X1, Y1, 0), at(X1, Y1, h), at(X0, Y0, h)], [nx * c - ny * s, nx * s + ny * c, 0], col);
  }
  /** A path of the given width laid over the ground, with rounded joints. */
  path(pts, w, colour, height) {
    const col = linear(colour), up = [0, 0, 1], q = (x, y) => [x, y, height(x, y)];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], m = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / m * w / 2, ny = (x1 - x0) / m * w / 2;
      this.face([q(x0 - nx, y0 - ny), q(x0 + nx, y0 + ny), q(x1 + nx, y1 + ny), q(x1 - nx, y1 - ny)], up, col);
      this.face(Array.from({ length: 7 }, (_, k) => q(x1 + Math.cos(k / 7 * Math.PI * 2) * w / 2, y1 + Math.sin(k / 7 * Math.PI * 2) * w / 2)), up, col);
    }
  }
  /** Give back the room that was not needed. */
  trim() { const n = this.n * 3; this.pos = this.pos.slice(0, n); this.nor = this.nor.slice(0, n); this.col = this.col.slice(0, n); this.cap = this.n; this.trimmings?.trim(); }
  geometry() {
    // Normals and colours are packed into small integers, which takes a third off what the graphics card has to hold and read
    const lots = [this, this.trimmings].filter(Boolean), n = lots.reduce((s, b) => s + b.n, 0);
    const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint16Array(n * 4);
    let i = 0;
    for (const b of lots) {
      pos.set(b.pos.subarray(0, b.n * 3), i / 4 * 3);
      for (let k = 0; k < b.n * 3; k += 3, i += 4) for (let j = 0; j < 3; j++) { nor[i + j] = Math.round(b.nor[k + j] * 127); col[i + j] = Math.round(Math.min(1, b.col[k + j]) * 65535); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    const c = new THREE.InterleavedBuffer(col, 4); g.setAttribute('color', new THREE.InterleavedBufferAttribute(c, 3, 0, true)); g.userData.core = this.n;
    return g;
  }
}

const shapes = new Map();
/** One of the game's models as a shape. `mood` recolours it: burnt out, or shut up and left. `detail` is 0 for the plain body, 1 or 2, see render/parts.js. */
export function shape(type, v = 0, level = 0, cove = false, mood = '', detail = 2) {
  const key = `${type}|${v}|${level}|${cove}|${mood}|${detail}`;
  let b = shapes.get(key);
  if (b) return b;
  b = new Batch(900);
  for (const part of model(type, v, level, cove)) if (part.grade <= detail && !(detail && part.far) && !(mood && part.alive)) for (const f of part.f) {
    const into = part.cast ? b : b.light, col = linear(MOODS[mood](f.col)), pts = f.lift ? f.pts.map(q => [q[0] + f.n[0] * f.lift, q[1] + f.n[1] * f.lift, q[2] + f.n[2] * f.lift]) : f.pts;
    into.face(pts, f.n, col);
    if (f.flat) into.face(pts, f.n.map(k => -k), col); // sails and flags have two sides
  }
  b.trim(); shapes.set(key, b);
  return b;
}
const bare = (r, o, cam, view, g) => { if (g.userData.core !== undefined) g.setDrawRange(0, g.userData.core); }, dressed = (r, o, cam, view, g) => { if (g.userData.core !== undefined) g.setDrawRange(0, Infinity); };
/** Let a mesh throw and catch shadows. */
export function shaded(mesh) { mesh.castShadow = mesh.receiveShadow = true; mesh.onBeforeShadow = bare; mesh.onAfterShadow = dressed; return mesh; }
const meshes = new Map();
/** The same as a geometry of its own, for things that move. */
export function shapeGeometry(...args) {
  const b = shape(...args);
  if (!meshes.has(b)) meshes.set(b, b.geometry());
  return meshes.get(b);
}
/** Someone too far away to make out: legs, coat and head. */
export function speckGeometry(look) {
  const b = new Batch(120); b.box(0, 0, 0, 0.7, 1, 1.5, 0, look.legs); b.box(0, 0, 1.5, 0.8, 1.4, 1.1, 0, look.coat); b.box(0, 0, 2.6, 0.75, 0.75, 0.8, 0, look.hatCol ?? [110, 80, 56]);
  const g = b.geometry(); g.setAttribute('sway', new THREE.Float32BufferAttribute(new Float32Array(b.n), 1)); return g;
}
/** A walking figure. Its `sway` says how far each corner swings with every step. */
export function walkerGeometry(look) {
  const parts = [], b = new Batch(900), sway = []; figure(parts, 0, 0, 0, 0, 1, look);
  for (const p of parts) for (const f of p.f) { const from = b.n; b.face(f.pts, f.n, linear(f.col)); if (f.flat) b.face(f.pts, f.n.map(k => -k), linear(f.col)); for (let i = from; i < b.n; i++) sway.push(p.swing ? p.swing * Math.max(0, p.pivot - b.pos[i * 3 + 1]) * 0.55 : 0); }
  const g = b.geometry(); g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1)); return g;
}

// Trees and rocks, a few simple solids each
function solids(list) {
  const b = new Batch(400);
  for (const [geo, colour, sx, sy, sz, x, y, z] of list) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.scale(sx, sy, sz); g.translate(x, y, z); g.computeVertexNormals();
    const p = g.attributes.position.array, n = g.attributes.normal.array, col = linear(colour), count = p.length / 3;
    b.room(count); b.pos.set(p, b.n * 3); b.nor.set(n, b.n * 3);
    for (let i = 0; i < count; i++) b.col.set(col, (b.n + i) * 3);
    b.n += count;
  }
  return b;
}
const cone = new THREE.ConeGeometry(1, 1, 7), ball = new THREE.IcosahedronGeometry(1, 1), stem = new THREE.CylinderGeometry(0.6, 1, 1, 5), rock = new THREE.DodecahedronGeometry(1);
const leaf = new THREE.ConeGeometry(1, 1, 4);
export const PLANTS = {
  tree: [[98, 146, 68], [112, 154, 66], [86, 136, 74]].map(c => solids([[stem, [120, 84, 54], 1.3, 9, 1.3, 0, 4, 0], [ball, c, 7.6, 6.6, 7.6, 0, 12.5, 0], [ball, mix(c, [170, 190, 96], 0.3), 4.8, 4.6, 4.8, 3, 16.5, 1]])),
  pine: [[56, 104, 74], [66, 116, 76]].map(c => solids([[stem, [110, 76, 50], 1.2, 7, 1.2, 0, 3, 0], [cone, c, 7.4, 12, 7.4, 0, 11, 0], [cone, mix(c, [150, 180, 110], 0.2), 5.4, 11, 5.4, 0, 18, 0]])),
  palm: [solids([[stem, [166, 126, 82], 0.9, 16, 0.9, 0, 8, 0], ...Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2, g = leaf.clone(); g.scale(1.5, 9, 0.5); g.rotateZ(1.85); g.translate(-4.2, 0, 0); g.rotateY(a); return [g, i % 2 ? [102, 156, 70] : [84, 138, 66], 1, 1, 1, 0, 15.4, 0]; })])],
  bush: [[96, 142, 66], [116, 146, 62]].map(c => solids([[ball, c, 4.6, 3.8, 4.6, 0, 2.4, 0]])),
  crag: [solids([[rock, [186, 172, 150], 8, 8, 8, 0, 2.5, 0], [rock, [172, 158, 138], 5, 5, 5, 6, 1, 3]])],
  reef: [solids([[rock, [150, 142, 126], 6, 5, 6, 0, 0, 0], [rock, [136, 130, 118], 4, 3.4, 4, 5, 0, 3]])],
};
