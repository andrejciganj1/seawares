// The world from eye level. The spyglass looks out from the player's deck and the harbour screen looks back at the
// quay, but both paint the same land, trees, buildings and ships, so what you spy from afar is what you sail into.
import { WORLD, TAU } from '../config.js';
import { clamp, angDiff } from '../util.js';
import { h2 } from '../random.js';
import { state, storms, boats } from '../state.js';
import { sampleHf, islands } from '../world/terrain.js';
import { ports } from '../world/ports.js';
import { afloat } from '../sim/fishing.js';
import { model, drawModel, drawFromAfar } from './models.js';
import { standing } from './towns.js';
import { view3d } from './view3d.js';
import { STEP } from '../world/town.js';
import { ground, lit, mix, rgb, HAZE, INK, TIMBER, STONE } from './style.js';

const SEA_LEVEL = 0.18, RELIEF = 150;      // land height in px for a full step of the height map
const ROWS = 54, COLS = 110;
const groundZ = h => Math.max(0, h - SEA_LEVEL) * RELIEF;

// Side-on trees in ink and wash, in a few steps of haze
const treeCache = new Map();
function treeSprite(type, v, hz) {
  const key = `${type}${v}${hz}`;
  let c = treeCache.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 72;
  const g = c.getContext('2d'), tone = col => rgb(mix(col, HAZE, hz / 5));
  g.lineJoin = g.lineCap = 'round'; g.strokeStyle = tone(INK);
  const blob = (x, y, r, col, line) => { g.fillStyle = tone(col); g.beginPath(); g.arc(x, y, r, 0, TAU); if (line) g.stroke(); g.fill(); };
  if (type === 'palm') {
    g.lineWidth = 5; g.beginPath(); g.moveTo(32, 70); g.quadraticCurveTo(32, 44, 40, 24); g.stroke();
    g.strokeStyle = tone([164, 122, 76]); g.lineWidth = 3; g.stroke();
    for (const [w, col] of [[5.5, INK], [3.4, [92, 138, 66]]]) for (let i = 0; i < 7; i++) {
      const a = Math.PI + i / 6 * Math.PI, ex = 40 + Math.cos(a) * 24, ey = 24 + Math.sin(a) * 12 + 9;
      g.strokeStyle = tone(col); g.lineWidth = w; g.beginPath(); g.moveTo(40, 24); g.quadraticCurveTo(40 + Math.cos(a) * 14, 14 + Math.sin(a) * 9, ex, ey); g.stroke();
    }
  } else if (type === 'pine') {
    g.lineWidth = 2;
    for (let i = 0; i < 4; i++) { const y = 66 - i * 13, w = 19 - i * 4; g.fillStyle = tone(i % 2 ? [74, 112, 72] : [62, 98, 66]); g.beginPath(); g.moveTo(36 - w, y); g.lineTo(36, y - 24); g.lineTo(36 + w, y); g.closePath(); g.fill(); g.stroke(); }
  } else if (type === 'crag') {
    g.lineWidth = 2; g.fillStyle = tone([176, 160, 136]); g.beginPath(); g.moveTo(10, 70); g.lineTo(20, 46); g.lineTo(34, 36); g.lineTo(50, 48); g.lineTo(62, 70); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = tone([216, 202, 172]); g.beginPath(); g.moveTo(12, 69); g.lineTo(21, 47); g.lineTo(33, 38); g.lineTo(28, 69); g.fill();
  } else {
    const s = type === 'bush' ? 0.6 : 1, by = 70 - 28 * s;
    g.lineWidth = 6; g.beginPath(); g.moveTo(36, 70); g.lineTo(36, 48); if (s === 1) g.stroke();
    g.lineWidth = 3;
    const puffs = [[-13, 4, 12], [12, 5, 12], [-6, -8, 13], [7, -9, 12], [0, 3, 14]];
    for (const [x, y, r] of puffs) blob(36 + x * s, by + y * s, r * s, [84, 124, 66], true);
    for (const [x, y, r] of puffs) blob(36 + x * s, by + y * s, r * s, [[84, 124, 66], [98, 134, 64], [74, 116, 70]][v]);
    for (const [x, y, r] of [[-10, -4, 7], [-3, -14, 6], [6, -10, 5]]) blob(36 + x * s, by + y * s, r * s, [158, 174, 88]);
  }
  treeCache.set(key, c);
  return c;
}

function sky(g, w, hy, cam) {
  const s = g.createLinearGradient(0, 0, 0, hy);
  s.addColorStop(0, '#8fb4bf'); s.addColorStop(0.45, '#cdd0bd'); s.addColorStop(0.78, '#f0d6a6'); s.addColorStop(1, '#f3dcb8');
  g.fillStyle = s; g.fillRect(0, 0, w, hy + 1);
  // Loose watercolour clouds, fixed to the compass so that panning moves past them
  for (let i = 0; i < 22; i++) {
    const da = angDiff(cam.a, i / 22 * TAU + h2(i, 91) * 0.3 + state.time * 0.0015), x = w / 2 + cam.f * da, big = w * (0.05 + h2(i, 19) * 0.09);
    if (Math.abs(da) > 1.4 || x < -big * 3 || x > w + big * 3) continue;
    const y = hy * (0.14 + h2(i, 37) * 0.6);
    for (const [col, oy] of [['rgba(176,150,140,0.16)', big * 0.14], ['rgba(255,247,230,0.3)', 0]]) {
      g.fillStyle = col; g.beginPath();
      for (let k = 0; k < 6; k++) { const px = x + (k - 2.5) * big * 0.55, r = big * (0.3 + h2(i * 7 + k, 53) * 0.35); g.moveTo(px + r * 1.5, y + oy); g.ellipse(px, y + oy, r * 1.5, r * 0.6, 0, 0, TAU); }
      g.fill();
    }
  }
}
function sea(g, w, h, hy, cam) {
  const s = g.createLinearGradient(0, hy, 0, h);
  s.addColorStop(0, '#a9c0b6'); s.addColorStop(0.1, '#6fa7a8'); s.addColorStop(0.4, '#3b8391'); s.addColorStop(1, '#1f5a72');
  g.fillStyle = s; g.fillRect(0, hy, w, h - hy);
  g.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const f = Math.pow((i + 0.5) / 90, 1.7), y = hy + 2 + f * (h - hy), len = 5 + f * w * 0.07, span = w + len * 2;
    const x = (((h2(i, 7) * span - cam.a * cam.f + state.time * (3 + f * 12)) % span) + span) % span - len;
    g.strokeStyle = i % 3 ? `rgba(240,240,218,${0.12 + f * 0.14})` : `rgba(24,58,76,${0.12 + f * 0.16})`; g.lineWidth = 0.7 + f * 1.8;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len * 0.5, y - 1 - f * 5, x + len, y); g.stroke();
  }
}

/**
 * Paint what is visible from `view` = { x, y, z, a, fov, range } into a w × h area with the horizon at hy.
 * `ships` are { x, y, a, kind, sails, bob }. Returns the camera so callers can place labels in the scene.
 */
export function drawVista(g, view, w, h, hy, ships = []) {
  if (view3d.on) return view3d.vista(g, view, w, h, hy, ships);
  const f = w / 2 / Math.tan(view.fov / 2), ca = Math.cos(view.a), sa = Math.sin(view.a);
  const cam = { a: view.a, f, eye: [view.x, view.y, view.z],
    project(x, y, z) {
      const dx = x - view.x, dy = y - view.y, d = Math.max(4, dx * ca + dy * sa);
      return [w / 2 + (dy * ca - dx * sa) / d * f, hy + (view.z - z) / d * f, d];
    } };
  const hazeAt = d => clamp(Math.pow(d / view.range, 0.9) * 0.78, 0, 0.8);
  sky(g, w, hy, cam);
  for (const st of storms) { // rain and thunderheads on the horizon
    const [sx] = cam.project(st.x, st.y, 0), d = Math.hypot(st.x - view.x, st.y - view.y), sw = st.r / Math.max(d, 200) * f;
    if (d > 4800 || d < st.r * 0.3 || (st.x - view.x) * ca + (st.y - view.y) * sa < 60 || sx < -sw * 1.6 || sx > w + sw * 1.6) continue;
    const k = clamp(1 - d / 4800, 0.15, 0.9), rain = g.createLinearGradient(0, hy * 0.35, 0, hy);
    rain.addColorStop(0, `rgba(62,70,84,${k * 0.75})`); rain.addColorStop(1, `rgba(92,102,112,${k * 0.35})`);
    g.fillStyle = rain; g.fillRect(sx - sw * 0.85, hy * 0.4, sw * 1.7, hy * 0.6);
    g.fillStyle = `rgba(58,62,76,${k * 0.85})`; g.beginPath();
    for (const [ox, oy, r] of [[0, 0, 1], [-0.5, 0.12, 0.62], [0.5, 0.1, 0.62]]) { g.moveTo(sx + ox * sw + r * sw, hy * (0.4 + oy)); g.ellipse(sx + ox * sw, hy * (0.4 + oy), r * sw, hy * 0.17 * r + 4, 0, 0, TAU); }
    g.fill();
    if (st.flash > 0.1) { g.fillStyle = `rgba(255,250,226,${st.flash * k * 0.6})`; g.beginPath(); g.ellipse(sx, hy * 0.6, sw * 0.5, hy * 0.25, 0, 0, TAU); g.fill(); }
  }
  sea(g, w, h, hy, cam);

  // Gather everything standing in view, farthest first
  const things = [], margin = 1.12 * Math.tan(view.fov / 2);
  const see = (x, y, extra = 30, reach = 1) => {
    const dx = x - view.x, dy = y - view.y, d = dx * ca + dy * sa;
    return d > 14 && d < view.range * reach && Math.abs(dy * ca - dx * sa) < d * margin + extra ? d : 0;
  };
  const add = (x, y, draw, extra, reach) => { const d = see(x, y, extra, reach); if (d) things.push([d, draw]); };
  for (const is of islands) {
    if (Math.hypot(is.x - view.x, is.y - view.y) > view.range + is.r * 1.3) continue;
    const town = ports.find(p => p.island === is)?.town, cleared = town ? Math.max(town.dev, town.peak) : 0;
    for (const t of is.details) if (t.type !== 'reef' && !(t.felledAt <= cleared)) add(t.x, t.y, d => {
      const s = t.s * 2.5 * f / d;
      if (s < 2.5 || d < 70) return; // too small to see, or brushing past the lens
      const [x, y] = cam.project(t.x, t.y, groundZ(sampleHf(t.x, t.y)));
      g.drawImage(treeSprite(t.type, Math.floor((t.v ?? 0) * 3) % 3, Math.round(hazeAt(d) * 5)), x - s / 2, y - s * 0.96, s, s);
    }, 20, 0.85);
  }
  const place = (m, x, y, a, z, d) => {
    if (d < 110) return drawModel(g, m, { x, y, z, a }, cam, { haze: hazeAt(d), hazeCol: HAZE, ink: clamp(f / d * 0.4, 0.4, 1.8) });
    const [sx, sy] = cam.project(x, y, z);
    drawFromAfar(g, m, sx, sy, a - Math.atan2(y - view.y, x - view.x), f / d, hazeAt(d));
  };
  for (const p of ports) {
    if (Math.hypot(p.x - view.x, p.y - view.y) > view.range + 300) continue;
    const { dev } = p.town;
    for (const lot of p.plan.lots) {
      const s = standing(p, lot);
      if (!s) continue;
      const v = s.type === 'home' || s.type === 'warehouse' ? lot.v : 0, z = groundZ(sampleHf(lot.x, lot.y));
      add(lot.x, lot.y, d => {
        place(model(s.type, v, s.level, p.pirate), lot.x, lot.y, lot.a, z, d);
        const ruined = s.type === 'ruin' && p.town.raid > 0.4;
        if (!(ruined || lot.smoke && s.level > 0)) return;
        const [x, y] = cam.project(lot.x, lot.y, z + (ruined ? 3 : 13)), k = f / d;
        for (let i = 0; i < 4; i++) {
          const t = (state.time * 0.13 + i / 4 + lot.v / 12) % 1;
          g.fillStyle = ruined ? `rgba(74,62,58,${0.4 * (1 - t)})` : `rgba(248,240,222,${0.42 * (1 - t)})`;
          g.beginPath(); g.arc(x + Math.sin(t * 5 + lot.v) * 2 * k + t * 9 * k, y - t * 19 * k, (1.2 + t * 3.4) * k, 0, TAU); g.fill();
        }
      });
    }
    // Streets lie on the ground, so each stretch is laid just after the ground beneath it
    if (Math.hypot(p.x - view.x, p.y - view.y) < 900) for (const r of p.plan.roads) for (let i = 1; i < r.pts.length && r.at[i] <= dev; i++) {
      const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i], d0 = see(x0, y0), d1 = see(x1, y1);
      if (!d0 || !d1) continue;
      const nx = -(y1 - y0) / STEP * r.w / 2, ny = (x1 - x0) / STEP * r.w / 2, z0 = groundZ(sampleHf(x0, y0)) + 0.4, z1 = groundZ(sampleHf(x1, y1)) + 0.4;
      things.push([Math.min(d0, d1), () => {
        g.beginPath();
        [[x0 + nx, y0 + ny, z0], [x1 + nx, y1 + ny, z1], [x1 - nx, y1 - ny, z1], [x0 - nx, y0 - ny, z0]].forEach((q, k) => { const [X, Y] = cam.project(...q); g[k ? 'lineTo' : 'moveTo'](X, Y); });
        g.closePath(); g.strokeStyle = g.fillStyle = rgb(mix(r.at[i] + 26 < dev ? [220, 208, 184] : [206, 176, 126], HAZE, hazeAt(d0))); g.lineWidth = 0.8; g.fill(); g.stroke();
      }]);
    }
    // Quays and piers
    const deck = (x, y, a, len, wd) => {
      for (let i = Math.floor(len / 12); i >= 0; i--) {
        const px = x + Math.cos(a) * (i * 12 + 4), py = y + Math.sin(a) * (i * 12 + 4), nx = -Math.sin(a) * wd / 2, ny = Math.cos(a) * wd / 2, ux = Math.cos(a) * 6.3, uy = Math.sin(a) * 6.3;
        add(px, py, d => {
          const q = (sx, sy, z) => cam.project(px + ux * sx + nx * sy, py + uy * sx + ny * sy, z);
          const quad = (pts, col) => { g.beginPath(); pts.forEach(([X, Y], k) => g[k ? 'lineTo' : 'moveTo'](X, Y)); g.closePath(); g.fillStyle = rgb(mix(col, HAZE, hazeAt(d))); g.fill(); g.strokeStyle = rgb(mix(INK, HAZE, hazeAt(d)), 0.55); g.lineWidth = clamp(f / d * 0.35, 0.4, 1.4); g.stroke(); };
          for (const k of [-1, 1]) quad([q(0.7, k, -1), q(0.9, k, -1), q(0.9, k, 4), q(0.7, k, 4)], [92, 62, 38]);
          quad([q(1, -1, 2.6), q(1, 1, 2.6), q(1, 1, 4), q(1, -1, 4)], [120, 82, 50]);
          quad([q(-1, -1, 4), q(1, -1, 4), q(1, 1, 4), q(-1, 1, 4)], [198, 152, 100]);
        });
      }
    };
    const da = Math.atan2(p.dy - p.y, p.dx - p.x);
    deck(p.x, p.y, da, Math.min(Math.hypot(p.dx - p.x, p.dy - p.y) * 0.65, 36 + dev * 0.32), 8);
    for (const q of p.plan.piers) if (q.at <= dev) deck(q.x, q.y, q.a, q.len, 6);
    if (!p.pirate) for (const k of [-1, 1]) for (let i = 1; i < Math.min(p.plan.wall[k].length, Math.round(2 + dev * 0.2)); i++) {
      const [x0, y0] = p.plan.wall[k][i - 1], [x1, y1] = p.plan.wall[k][i];
      add(x1, y1, d => {
        const a0 = cam.project(x0, y0, -1), a1 = cam.project(x1, y1, -1), b1 = cam.project(x1, y1, 5), b0 = cam.project(x0, y0, 5);
        g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.lineTo(b1[0], b1[1]); g.lineTo(b0[0], b0[1]); g.closePath();
        g.fillStyle = rgb(mix(STONE, HAZE, hazeAt(d))); g.fill(); g.strokeStyle = rgb(mix(INK, HAZE, hazeAt(d)), 0.4); g.lineWidth = clamp(f / d * 0.3, 0.3, 1.2); g.stroke();
      });
    }
    for (const lm of p.landmarks) {
      const z = groundZ(sampleHf(lm.x, lm.y));
      if (lm.type === 'grain') add(lm.x, lm.y, d => {
        place(model('windmill'), lm.x, lm.y, 0, z, d);
        const [x, y] = cam.project(lm.x, lm.y, z + 12), k = f / d;
        g.strokeStyle = rgb(mix(INK, HAZE, hazeAt(d))); g.lineWidth = Math.max(0.7, k); g.beginPath();
        for (let i = 0; i < 4; i++) { const a = state.time * 0.9 + i * TAU / 4; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 11 * k, y + Math.sin(a) * 11 * k); }
        g.stroke();
      });
      else if (lm.type === 'pearls') add(lm.x, lm.y, d => { // divers' skiff and buoys
        const [x, y] = cam.project(lm.x, lm.y, 0), k = f / d;
        g.fillStyle = rgb(mix(TIMBER, HAZE, hazeAt(d))); g.fillRect(x - 6 * k, y - 2.4 * k, 12 * k, 2.6 * k);
        g.fillStyle = rgb(mix([246, 236, 210], HAZE, hazeAt(d))); g.beginPath(); g.arc(x - 12 * k, y, 1.5 * k, 0, TAU); g.arc(x + 12 * k, y, 1.5 * k, 0, TAU); g.fill();
      });
      else if (lm.type !== 'salt') add(lm.x, lm.y, d => place(model('shed'), lm.x, lm.y, lm.ang, z, d));
    }
  }
  for (const s of ships) add(s.x, s.y, d => {
    const [x, y] = cam.project(s.x, s.y, 0), k = f / d;
    g.fillStyle = 'rgba(20,54,70,0.3)'; g.beginPath(); g.ellipse(x, y + 1.4 * k, 15 * k, 1.8 * k, 0, 0, TAU); g.fill();
    place(model(s.kind, 0, s.sails), s.x, s.y, s.a, s.bob ?? 0, d);
  }, 40, 1.05);
  for (const b of boats) if (afloat(b) && Math.hypot(b.x - view.x, b.y - view.y) > 40) add(b.x, b.y, d => place(model('fisher', b.v, b.state === 'out' || b.state === 'home' ? 1 : 0), b.x, b.y, b.a, Math.sin(state.time * 1.8 + b.i) * 0.4, d), 20, 0.7);
  things.sort((a, b) => b[0] - a[0]);

  // Land in rows from the far edge of sight to the near shore, dropping in whatever stands between the rows
  const near = 24, dist = r => near + Math.pow(r / ROWS, 1.8) * (view.range - near), tanF = Math.tan(view.fov / 2);
  let next = 0, prevH = null;
  for (let r = ROWS; r >= 0; r--) {
    const d = dist(r), row = new Float32Array(COLS + 1), hz = hazeAt(d);
    for (let c = 0; c <= COLS; c++) {
      const t = (c / COLS * 2 - 1) * tanF * d, x = view.x + ca * d - sa * t, y = view.y + sa * d + ca * t;
      row[c] = x < 0 || y < 0 || x >= WORLD || y >= WORLD ? -1 : sampleHf(x, y);
    }
    if (prevH) {
      const far = dist(r + 1), coast = [], patches = new Map(); // patches of one row, grouped by colour to save on fills
      for (let c = 0; c < COLS; c++) {
        const a = prevH[c], b = prevH[c + 1], e = row[c], q = row[c + 1];
        if (Math.max(a, b, e, q) <= SEA_LEVEL) continue;
        const x0 = c / COLS * w, x1 = (c + 1) / COLS * w, dz = (a + b - e - q) * 0.5 * RELIEF / (far - d), dx = (b + q - a - e) * 0.5 * RELIEF / (d * tanF * 2 / COLS);
        // Surface normal back in world axes, so slopes catch the same sun as the rooftops
        const nx = -(dz * ca - dx * sa), ny = -(dz * sa + dx * ca), m = Math.hypot(nx, ny, 1);
        const col = rgb(mix(lit(ground((a + b + e + q) / 4), [nx / m, ny / m, 1 / m]), HAZE, hz).map(v => Math.round(v / 4) * 4)), patch = [];
        // Trim the patch where it dips below the sea, which gives a smooth coastline
        const ring = [[x0 - 0.6, a, far], [x1 + 0.6, b, far], [x1 + 0.6, q, d], [x0 - 0.6, e, d]], shore = [];
        const put = (X, H, D) => [X, hy + (view.z - groundZ(H)) / D * f + (D === d ? 0.8 : -0.6)];
        for (let i = 0; i < 4; i++) {
          const [X, H, D] = ring[i], [X2, H2, D2] = ring[(i + 1) % 4];
          if (H > SEA_LEVEL) patch.push(put(X, H, D));
          if (H > SEA_LEVEL !== H2 > SEA_LEVEL) {
            const t = (SEA_LEVEL - H) / (H2 - H), D3 = 1 / (1 / D + (1 / D2 - 1 / D) * t), pt = [X + (X2 - X) * t, hy + view.z / D3 * f];
            patch.push(pt); shore.push(pt);
          }
        }
        if (patches.has(col)) patches.get(col).push(patch); else patches.set(col, [patch]);
        if (shore.length === 2) coast.push(shore);
      }
      for (const [col, list] of patches) {
        g.fillStyle = col; g.beginPath();
        for (const patch of list) { patch.forEach(([X, Y], i) => { if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.closePath(); }
        g.fill();
      }
      if (coast.length) { // surf, then the inked waterline
        for (const [col, lw, oy] of [[`rgba(250,244,224,${0.75 * (1 - hz)})`, clamp(f / d * 1.2, 0.6, 5), clamp(f / d * 0.8, 0.4, 3)], [rgb(mix(INK, HAZE, hz), 0.5), clamp(f / d * 0.35, 0.5, 1.4), 0]]) {
          g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
          for (const [p0, p1] of coast) { g.moveTo(p0[0], p0[1] + oy); g.lineTo(p1[0], p1[1] + oy); }
          g.stroke();
        }
      }
    }
    while (next < things.length && things[next][0] > d) { const [q, draw] = things[next++]; draw(q); }
    prevH = row;
  }
  while (next < things.length) { const [q, draw] = things[next++]; draw(q); }
  return cam;
}

/** Ships as the vista wants them. */
export const asSeen = s => ({ ref: s, x: s.x, y: s.y, a: s.a, kind: s.kind === 'player' && state.ship !== 'sloop' ? state.ship : s.kind, sails: s.sailNow > 0.7 ? 2 : s.sailNow > 0.25 ? 1 : 0, bob: Math.sin(state.time * 1.6 + s.x) * 0.5 });
