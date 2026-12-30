// Islands and the towns on them. An island is built once when it comes near; its town is rebuilt whenever something in it changes,
// and whatever changed is shown rising, or catching fire, before it settles into the rest.
import * as THREE from '../../vendor/three/three.module.js';
import { h2, vnoise } from '../random.js';
import { mix, ground } from '../render/style.js';
import { sampleHf } from '../world/terrain.js';
import { hasWork } from '../world/growth.js';
import { Batch, shape, shapeGeometry, shaded, linear, PLANTS } from './geometry.js';

const SEA = 0.18, RELIEF = 150, STEP = 8, MURKY = -0.02; // below this height the sea hides its bed
export const heightAt = (x, y) => (sampleHf(x, y) - SEA) * RELIEF;
export const groundAt = (x, y) => Math.max(0, heightAt(x, y));
export const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
const place = b => { const m = shaded(new THREE.Mesh(b.geometry(), solid)); m.matrixAutoUpdate = false; return m; };

function terrain(is) {
  const R = is.r * 1.3, n = Math.ceil(R * 2 / STEP), x0 = is.x - R, y0 = is.y - R, row = n + 1;
  const pos = new Float32Array(row * row * 3), col = new Float32Array(row * row * 3), index = [];
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) {
    const x = x0 + i * STEP, y = y0 + j * STEP, h = sampleHf(x, y), wash = vnoise(x / 70, y / 70) - 0.5, dab = vnoise(x / 17, y / 15) - 0.5;
    pos[k * 3] = x; pos[k * 3 + 1] = Math.max(-40, (h - SEA) * RELIEF); pos[k * 3 + 2] = y;
    let c = h > SEA ? ground(h + wash * 0.05 + dab * 0.02) : mix([226, 204, 152], [66, 128, 132], Math.min(1, (SEA - h) * 5));
    if (h > 0.25) c = mix(c, [112, 152, 74], 0.3 * Math.max(0, 1 - Math.max(0, h - 0.6) * 4));
    col.set(linear(c.map(v => Math.max(0, Math.min(255, v + wash * 14 + dab * 8)))), k * 3);
    if (i < n && j < n && h > MURKY) index.push(k, k + row, k + 1, k + 1, k + row, k + row + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals();
  const m = new THREE.Mesh(g, solid); m.receiveShadow = true; m.matrixAutoUpdate = false;
  m.renderOrder = 1; // after the buildings, so that no time goes into ground they cover
  return m;
}
function plant(b, d) {
  const kinds = PLANTS[d.type] ?? PLANTS.tree, r = h2(Math.round(d.x), Math.round(d.y));
  b.add(kinds[Math.floor(r * kinds.length)], d.x, d.y, d.type === 'reef' ? -1 : heightAt(d.x, d.y) - 0.4, { a: r * 40, scale: d.s / (d.type === 'bush' ? 7 : 11) });
}
/** Mines, farms and the like, out in the country. */
function landmark(b, lm, governed) {
  const { x, y, ang: a = 0 } = lm, z = groundAt(x, y), c = Math.cos(a), s = Math.sin(a), at = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  const rows = (w, d, n, colour, h = 2) => { for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const [px, py] = at((k - 1.5) * w / 4, (i - (n - 1) / 2) * d / n); b.box(px, py, groundAt(px, py) - 1, w / 4 + 0.2, d / n * 0.7, h + 1, a, colour); } };
  if (lm.type === 'grain') { rows(56, 40, 8, [226, 188, 88], 3); b.add(shape('windmill'), x, y, z, { scale: 1.4 }); }
  else if (lm.type === 'plantation') { rows(50, 32, 6, [84, 140, 66], 3.4); b.add(shape('shed'), ...at(34, 0), groundAt(...at(34, 0)), { a }); }
  else if (lm.type === 'lumber') { b.add(shape('shed'), x, y, z, { a }); for (let i = 0; i < 5; i++) { const q = at(-16, i * 3 - 6); b.box(...q, groundAt(...q), 16, 2.2, 2.2, a, [128, 84, 48]); } }
  else if (lm.type === 'mine') { b.add(shape('shed'), ...at(18, 8), groundAt(...at(18, 8)), { a }); b.add(PLANTS.crag[0], x, y, z, { scale: 1.7 }); b.box(...at(10, 0), z - 1, 6, 6, 9, a, [58, 44, 36]); }
  else if (lm.type === 'salt') for (let i = 0; i < 4; i++) { const q = at((i % 2) * 22 - 11, (i >> 1) * 15 - 7); b.box(...q, groundAt(...q) - 0.5, 20, 13, 1.6, a, [150, 130, 100]); b.box(...q, groundAt(...q) + 0.6, 18, 11, 0.8, a, i % 3 ? [246, 243, 232] : [208, 232, 228]); }
  else if (lm.type === 'distillery') {
    b.add(shape('warehouse'), x, y, z, { a, scale: 0.9 });
    const q = at(20, -3); b.box(...q, groundAt(...q) - 1, 6, 6, 17, a, [158, 92, 70]); b.box(...q, groundAt(...q) + 15, 7, 7, 2, a, [110, 66, 54]);
    for (let i = 0; i < 6; i++) { const o = at(-6 + (i % 3) * 6, 15 + (i > 2) * 5); b.box(...o, groundAt(...o), 3.6, 3.6, 4.4, a + i, [140, 88, 50]); }
  }
  else if (lm.type === 'residence') { // on a terrace cut into the slope, with a hedge along the front
    let low = z; for (const [u, v] of [[-18, -13], [18, -13], [18, 11], [-18, 11]]) low = Math.min(low, groundAt(...at(u, v)));
    b.box(x, y, low - 1, 36, 26, z - low + 1.6, a, [176, 178, 128]);
    b.add(shape('residence', governed ? 1 : 0), x, y, z + 0.4, { a, scale: 1.25 });
    for (const u of [-14, -9.5, 9.5, 14]) b.box(...at(u, -11.6), z, 4.2, 2.2, 3.2, a, [84, 122, 62]);
  }
  else if (lm.type === 'smithy') { // an open forge under a roof, its coals glowing, with charcoal, firewood and bars of iron outside
    b.add(shape('shed'), x, y, z, { a, scale: 1.25 });
    const q = at(-17, 0); b.box(...q, groundAt(...q) - 1, 8, 8, 9, a, [122, 112, 106]); b.box(...at(-17, -1.5), groundAt(...q) + 8, 4.6, 4.6, 12, a, [104, 92, 88]); b.box(...at(-17, 0), groundAt(...q) + 2, 4.6, 9, 3, a, [255, 142, 48]);
    for (let i = 0; i < 4; i++) { const o = at(-9 + i * 3, 13); b.box(...o, groundAt(...o), 2.2, 9, 1.6, a, [92, 100, 116]); }
    for (let i = 0; i < 3; i++) { const o = at(8 + (i % 2) * 5, 14 + (i > 1) * 5); b.box(...o, groundAt(...o) - 0.5, 5, 5, 3 - i * 0.5, a + i, [46, 42, 44]); }
    for (let i = 0; i < 4; i++) { const o = at(25, i * 3 - 4.5); b.box(...o, groundAt(...o), 12, 2, 2, a, [140, 94, 54]); }
  }
  else if (lm.type === 'pearls') { b.add(shape('fisher', 0, 0), x, y, 0, { a }); for (let i = 0; i < 3; i++) b.box(x + Math.cos(i * 2.1) * 18, y + Math.sin(i * 2.1) * 18, -1, 2.4, 2.4, 3, i, [246, 236, 210]); }
}

const LIFT = 1.12, TALL = 1.15, FIELD = [[226, 184, 84], [150, 182, 86], [214, 176, 112]];
/** What stands on a plot: '' while empty, or 'type|variant|level|mood'. Burnt and abandoned buildings keep standing until the port has cleared them. */
export function plotLook(p, lot, i) {
  const { dev, peak, burnt } = p.town, v = lot.type === 'home' || lot.type === 'warehouse' ? lot.v : 0;
  const level = d => lot.type !== 'home' ? (p.pirate ? 1 : p.size - 1) : p.pirate ? 0 : d - lot.at > 42 ? 2 : d - lot.at > 14 ? 1 : 0;
  if (lot.fund) return hasWork(p, lot.fund) ? `${lot.type}|0|0|` : '';
  if (dev >= lot.at) return lot.type === 'home' && dev < lot.at + 2.5 && !p.pirate && lot.at > 1.5 ? 'frame|0|0|' : `${lot.type}|${v}|${level(dev)}|`;
  if (peak <= lot.at) return '';
  if (burnt.includes(i)) return lot.type === 'home' ? `ruin|${v % 2}|0|burnt` : `${lot.type}|${v}|${level(peak)}|burnt`;
  return `${lot.type}|${v}|${level(peak)}|shut`;
}
const RISE = 3.5, BLAZE = 40; // seconds a building takes to go up, and a fire to burn out

const GLANCE = 200, CELL = 150, BUDGET = 3; // ms between looks at what has changed; the side of a block of plots in px; ms a frame for filling in detail

/** A town is a handful of meshes: its ground, its waterfront, and its plots in square blocks. Only those in which something changed are made again. */
class Town {
  constructor(p, group) {
    this.p = p; this.group = group; this.looks = null; this.moving = []; this.blazes = []; this.sections = []; this.glanced = -1e9; this.detail = 0;
    const blocks = new Map();
    p.plan.lots.forEach((lot, i) => { const k = `${Math.floor(lot.x / CELL)}|${Math.floor(lot.y / CELL)}`; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(i); });
    const { roads } = p.plan, step = (v, n) => Math.round(v / n);
    this.section(() => `${roads.map(r => this.streets(r).join('.')).join()}/${step(p.town.dev, 8)}/${p.plan.fields.map(f => +(f.at <= p.town.dev) + +(f.at <= p.town.peak)).join('')}/${p.plan.doomed.filter(d => d.felledAt > Math.max(p.town.dev, p.town.peak)).length}/${this.detail}`, b => this.ground(b));
    this.section(() => `${step(p.town.dev, 4)}/${step(p.town.peak, 6)}/${Math.min(5, step(p.town.trade, 8))}/${this.detail}`, b => this.waterfront(b));
    for (const block of blocks.values()) this.section(() => `${block.map(i => this.moving.some(m => m.i === i) ? '~' : this.looks[i]).join()}/${this.detail}`, b => { for (const i of block) this.plot(b, i); }, true);
  }
  section(key, build, urgent = false) { this.sections.push({ key, build, urgent, made: '', mesh: null }); }
  reach(r, d) { let n = 0; while (n < r.pts.length && r.at[n] <= d) n++; return n; }
  /** How far a street is overgrown, trodden and paved. */
  streets(r) { const { dev, peak } = this.p.town; return [this.reach(r, Math.max(dev, peak - 4)), this.reach(r, dev), this.p.pirate ? 0 : this.reach(r, dev - 26)]; }
  /** `detail` is how much can be made out from where the viewer is, see shape(). With `all` nothing is put off until a later frame. */
  update(time, detail, all) {
    const now = performance.now(), turned = detail !== this.detail;
    if (this.looks && !turned && !this.moving.length && !this.behind && now - this.glanced < GLANCE) return;
    this.glanced = now; this.detail = detail;
    const { p } = this, looks = p.plan.lots.map((l, i) => plotLook(p, l, i));
    if (this.looks) looks.forEach((now, i) => {
      if (now === this.looks[i] || !now) return;
      const lot = p.plan.lots[i], [type, v, level, mood] = now.split('|');
      if (mood === 'burnt') { this.blazes.push({ lot, until: time + BLAZE }); return; }
      if (mood) return;
      this.moving = this.moving.filter(m => m.i !== i || !this.group.remove(m.mesh));
      const mesh = new THREE.Mesh(shapeGeometry(type, +v, +level, p.pirate), solid);
      mesh.position.set(lot.x, groundAt(lot.x, lot.y), lot.y); mesh.rotation.y = -lot.a; shaded(mesh);
      this.group.add(mesh); this.moving.push({ i, mesh, start: time });
    });
    const first = !this.looks; this.looks = looks;
    for (const m of this.moving) { const t = Math.min(1, Math.max(0, (time - m.start) / RISE)), up = 1 - (1 - t) ** 3; m.mesh.scale.set(LIFT, LIFT * TALL * Math.max(0.03, up), LIFT); m.done = t >= 1 || time < m.start; }
    if (this.moving.some(m => m.done)) this.moving = this.moving.filter(m => { if (m.done) this.group.remove(m.mesh); return !m.done; });
    this.blazes = this.blazes.filter(b => b.until > time && b.until < time + BLAZE + 5);
    this.behind = false;
    for (const s of this.sections) {
      const key = s.key();
      if (key === s.made) continue;
      // More detail, longer streets and fuller quays can wait a frame or two; a building going up cannot
      if (!all && !first && s.mesh && (!s.urgent || key.slice(0, -1) === s.made.slice(0, -1)) && performance.now() - now > BUDGET) { this.behind = true; continue; }
      const b = new Batch(s.mesh ? s.mesh.geometry.attributes.position.count + 600 : 6000); s.build(b); s.made = key;
      if (s.mesh) { this.group.remove(s.mesh); s.mesh.geometry.dispose(); }
      s.mesh = b.n ? place(b) : null; if (s.mesh) this.group.add(s.mesh);
    }
  }
  ground(b) {
    const { p, detail } = this, plain = !detail, { dev, peak } = p.town, plan = p.plan;
    const over = (lift, floor = 0.6) => (x, y) => Math.max(floor, heightAt(x, y)) + lift;
    // Streets: the overgrown ones first, then dirt, then paving in the older parts
    for (const r of plan.roads) {
      const [old, now, paved] = this.streets(r);
      if (old > Math.max(1, now)) b.path(r.pts.slice(Math.max(0, now - 1), old), r.w * 0.7, [156, 158, 100], over(0.7));
      if (now > 1) b.path(r.pts.slice(0, now), r.w + 1, p.pirate ? [168, 138, 94] : [214, 186, 138], over(1));
      if (paved > 1) b.path(r.pts.slice(0, paved), r.w + 0.4, [226, 214, 190], over(1.3));
      if (plain || p.pirate) continue;
      for (let i = 1; i < now; i++) { // cobbles, wheel ruts, lamps where it is paved, and carts by the wayside
        const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i], a = Math.atan2(y1 - y0, x1 - x0), at = (t, off) => [x0 + (x1 - x0) * t - Math.sin(a) * off, y0 + (y1 - y0) * t + Math.cos(a) * off], seed = Math.round(x1) * 3 + Math.round(y1);
        const slab = (t, off, w, d, c, lift) => { const [x, y] = at(t, off), k = Math.cos(a) / 2, s = Math.sin(a) / 2, q = (u, v) => { const X = x + u * w * k - v * d * s, Y = y + u * w * s + v * d * k; return [X, Y, over(lift)(X, Y)]; }; b.light.face([q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], [0, 0, 1], linear(c)); };
        if (detail > 1 && i < paved) { for (let k = 0; k < 9; k++) slab(h2(seed, k), (h2(seed, k + 20) - 0.5) * (r.w - 1), 0.9 + h2(seed, k + 40) * 0.8, 0.8, k % 3 ? [204, 190, 164] : [240, 230, 208], 1.4); for (const k of [-1, 1]) slab(0.5, k * (r.w / 2 + 0.1), 8.2, 0.5, [186, 174, 150], 1.42); }
        else if (detail > 1) for (const k of [-1, 1]) slab(0.5, k * r.w * 0.2, 8.4, 0.5, [186, 154, 106], 1.12);
        if (i < paved && i % 5 === 2) { const [x, y] = at(1, (r.w / 2 + 0.9) * (i % 2 ? 1 : -1)); b.add(shape('lamp'), x, y, groundAt(x, y) + 0.6); }
        if (i > 2 && h2(seed, 77) < 0.05) { const [x, y] = at(0.5, r.w * 0.26); b.add(shape('cart', Math.floor(h2(seed, 78) * 3)), x, y, groundAt(x, y) + 1.2, { a: a + h2(seed, 79) * 0.5 }); }
      }
    }
    for (const lm of p.landmarks) if (lm.type !== 'pearls') {
      const mx = (p.x + lm.x) / 2 + Math.sin(lm.ang) * 26, my = (p.y + lm.y) / 2 + Math.cos(lm.ang) * 26, pts = [];
      for (let i = 0; i <= 40; i++) { const t = i / 40, u = 1 - t, x = u * u * p.x + 2 * u * t * mx + t * t * lm.x, y = u * u * p.y + 2 * u * t * my + t * t * lm.y; if (sampleHf(x, y) > 0.19) pts.push([x, y]); }
      b.path(pts, 2.6 + dev * 0.02, [200, 174, 126], over(0.7));
    }
    for (const f of plan.fields) if (f.at <= Math.max(dev, peak)) for (let i = 0; i < 8; i++) for (let k = 0; k < 5; k++) {
      const u = (k - 2) * f.w / 5, v = (i - 3.5) * f.d / 8, x = f.x + u * Math.cos(f.a) - v * Math.sin(f.a), y = f.y + u * Math.sin(f.a) + v * Math.cos(f.a), live = f.at <= dev;
      b.box(x, y, groundAt(x, y) - 2, f.w / 5 + 0.2, f.d / 8 * 0.75, live ? 4.4 : 2.7, f.a, live ? FIELD[f.v] : [146, 146, 92]);
    }
    for (const d of plan.doomed) if (d.felledAt > Math.max(dev, peak)) plant(b, d);
  }
  plot(b, i) {
    const { p, detail } = this, plain = !detail, look = this.looks[i], lot = p.plan.lots[i];
    if (!look) return;
    const [type, v, level, mood] = look.split('|'), z = groundAt(lot.x, lot.y), c = Math.cos(lot.a), s = Math.sin(lot.a);
    let low = z; for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) low = Math.min(low, heightAt(lot.x + (u * lot.w * c - w * lot.d * s) / 2, lot.y + (u * lot.w * s + w * lot.d * c) / 2));
    if (type !== 'market' && type !== 'drydock') b.box(lot.x, lot.y, low - 1, lot.w * 0.94, lot.d * 0.9, z - low + 1.5, lot.a, mood === 'burnt' ? [96, 84, 74] : mood ? [150, 146, 122] : [198, 184, 156]); // footings level the slope
    if (!this.moving.some(m => m.i === i)) b.add(shape(type, +v, +level, p.pirate, mood, detail), lot.x, lot.y, z, { a: lot.a, scale: LIFT, tall: TALL });
    if (lot.type !== 'home') return;
    const r = h2(Math.round(lot.x), 41), back = q => [lot.x - s * q, lot.y + c * q], [bx, by] = back(8);
    if (mood === 'shut' ? r < 0.6 : !mood && level > 0 && r < 0.25) b.add(PLANTS.bush[mood ? 1 : 0], bx, by, groundAt(bx, by), { scale: 0.7 + r });
    else if (detail && type === 'home' && !mood && !p.pirate && r < 0.75) { const [x, y] = back(4.6); if (!this.crowded(back(7.5), i)) b.add(shape(r > 0.68 ? 'well' : 'garden', Math.floor(r * 90) % 4), ...(r > 0.68 ? [bx, by, groundAt(bx, by)] : [x, y, groundAt(bx, by) + 0.2]), { a: lot.a }); }
  }
  /** Is another building, or a street, in the way of a garden at this spot? */
  crowded([x, y], i) {
    return builtOn(this.p.plan.lots, x, y, i) || this.p.plan.roads.some(r => r.pts.some(q => Math.hypot(q[0] - x, q[1] - y) < r.w / 2 + 5));
  }
  waterfront(b) {
    const { p, detail } = this, plain = !detail, { dev, peak, trade } = p.town, plan = p.plan, plank = [186, 138, 86], post = [104, 70, 44];
    const deck = (x, y, a, len, w, rotten) => {
      for (let i = 0; i < len / 5; i++) {
        if (rotten && i > 2 && h2(i, Math.round(x)) < 0.35) continue;
        const q = i * 5 + 1, at = (u, v) => [x + Math.cos(a) * (q + u) - Math.sin(a) * v, y + Math.sin(a) * (q + u) + Math.cos(a) * v];
        if (plain) b.box(...at(0, 0), 3, 4.6, w, 1, a, plank); else for (let k = 0; k < 3; k++) b.box(...at(k * 1.6 - 1.6, (h2(i * 3 + k, 5) - 0.5) * 0.5), 3, 1.45, w, 1, a, mix(plank, k % 2 ? [220, 182, 126] : [132, 92, 58], h2(i * 3 + k, 9) * 0.35));
        if (i % 3 === 0) for (const k of [-1, 1]) { b.box(...at(0, k * w / 2), -12, 1.5, 1.5, 17, a, post); if (!plain && !rotten) b.light.add(shape('bollard'), ...at(2.4, k * (w / 2 - 1)), 4, { scale: 0.7 }); }
      }
      if (plain || rotten) return;
      const off = (u, v) => [x + Math.cos(a) * u - Math.sin(a) * v, y + Math.sin(a) * u + Math.cos(a) * v], side = h2(Math.round(x), 6) < 0.5 ? -1 : 1;
      b.add(shape('lamp'), ...off(len - 2, w / 2 - 0.8), 3.8, { scale: 0.9 }); b.add(shape('stack', Math.round(x) & 7), ...off(len * 0.55, -w / 2 + 2), 4, { a, scale: 0.75 });
      if (len > 26) b.add(shape('rowboat'), ...off(len * 0.6, side * (w / 2 + 3.4)), -0.2, { a: a + 0.08, scale: 1 });
    };
    const a = Math.atan2(p.dy - p.y, p.dx - p.x), len = Math.min(Math.hypot(p.dx - p.x, p.dy - p.y) * 0.65, 36 + dev * 0.32);
    deck(p.x, p.y, a, len, 8.5);
    if (!p.pirate && dev > 30) b.box(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len, 3, 7, 18 + dev * 0.18, 1, a, plank);
    if (p.pirate) { b.box(p.x, p.y, 0, 1.2, 1.2, 26, 0, [40, 30, 28]); b.box(p.x + 6.5, p.y, 18, 12, 0.5, 7, 0, [186, 44, 34]); return; }
    for (const q of plan.piers) if (q.at <= Math.max(dev, peak)) deck(q.x, q.y, q.a, q.len, 7, q.at > dev);
    const n = Math.round(2 + Math.max(dev, peak - 10) * 0.2), wall = [...plan.wall[-1].slice(1, n).reverse(), ...plan.wall[1].slice(0, n)];
    for (let i = 1; i < wall.length; i++) {
      const [x0, y0] = wall[i - 1], [x1, y1] = wall[i], t = Math.atan2(y1 - y0, x1 - x0), x = (x0 + x1) / 2, y = (y0 + y1) / 2, long = Math.hypot(x1 - x0, y1 - y0) + 1.5;
      b.box(x, y, -8, long, 8, 11.2, t, [214, 202, 174]);
      if (plain) continue;
      const k = Math.sign(Math.cos(a) * -Math.sin(t) + Math.sin(a) * Math.cos(t)) || 1, at = (u, v) => [x + Math.cos(t) * u - Math.sin(t) * v * k, y + Math.sin(t) * u + Math.cos(t) * v * k]; // v towards the sea
      b.box(...at(0, 3.6), 3.2, long, 1.4, 0.5, t, [234, 224, 200]); for (let j = 0; j < 6; j++) b.box(...at((j % 3 - 1) * 2.7 + (j > 2) * 1.2, 4.05), -0.5 + (j > 2) * 1.7, 2.4, 0.16, 1.5, t, mix([214, 202, 174], [150, 138, 116], h2(i * 6 + j, 12) * 0.6));
      if (i % 2) b.light.add(shape('bollard'), ...at(0, 2.2), 3.2);
    }
    // Goods waiting on the quay show how brisk trade is
    for (let i = 0; i < Math.min(5, Math.round(trade / 8)) * 11; i++) {
      const [wx, wy] = wall[Math.floor(h2(i, 3) * wall.length)], back = 5 + h2(i, 4) * 7, x = wx - Math.cos(a) * back, y = wy - Math.sin(a) * back;
      if (plain) b.box(x, y, groundAt(x, y) + 0.4, 2.8, 2.8, 2.4 + h2(i, 6) * 2, h2(i, 7) * 3, [[178, 128, 76], [206, 162, 100], [150, 96, 60], [196, 84, 60]][i % 4]);
      else b.add(shape('stack', i % 20), x, y, groundAt(x, y) + 0.4, { a: h2(i, 7) * 3 });
    }
  }
}
const builtOn = (lots, x, y, but) => lots.some((l, i) => i !== but && Math.hypot(l.x - x, l.y - y) < (l.w + l.d) / 4 + 3);

/** What a governor has added to an island, as a key: when it changes the island has to be built again. */
export const sites = port => port ? `${port.landmarks.length}|${port.town.workshop}|${!!port.town.rule}` : '';
export class Island {
  constructor(is, port) {
    this.is = is; this.group = new THREE.Group(); this.sites = sites(port);
    this.group.add(terrain(is));
    const b = new Batch(40000);
    for (const d of is.details) if (d.felledAt === undefined) plant(b, d);
    for (const lm of port?.landmarks ?? []) landmark(b, lm, !!port.town.rule);
    if (b.n) this.group.add(place(b));
    this.town = port ? new Town(port, this.group) : null;
  }
  dispose() { this.group.traverse(o => { if (o.geometry && !this.town?.moving.some(m => m.mesh === o)) o.geometry.dispose(); }); }
}
/** A point along a street and the way someone walking there faces, for the townsfolk: `u` steps from its start, and back again from the end. */
export function along(r, n, u) {
  const span = (n - 1) * 2, f0 = u % span, f = f0 > n - 1 ? span - f0 : f0, j = Math.min(n - 2, Math.floor(f)), t = f - j, [x0, y0] = r.pts[j], [x1, y1] = r.pts[j + 1];
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, Math.atan2(y1 - y0, x1 - x0) + (f0 > n - 1 ? Math.PI : 0)];
}
