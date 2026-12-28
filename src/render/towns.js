// Ports as they look from above. What stands where was planned in world/town.js; `town.dev` decides how much of it is built.
import { TAU, HARBOUR_R } from '../config.js';
import { clamp } from '../util.js';
import { h2 } from '../random.js';
import { state } from '../state.js';
import { hasWork } from '../world/growth.js';
import { ctx } from './canvas.js';
import { drawSprite } from './models.js';
import { drawFoliage } from './islands.js';
import { lanternSpr, beamSpr } from './sprites.js';

const BUILD_SPAN = 2.5; // prosperity over which a new building goes from bare frame to finished

/** What to show on a plot now: a model name and level, or null while the plot is still empty. */
export function standing(p, lot) {
  const { dev, peak } = p.town;
  if (lot.fund) return hasWork(p, lot.fund) ? { type: lot.type, level: 0 } : null;
  if (dev < lot.at) return peak > lot.at && lot.type === 'home' ? { type: 'ruin', level: 0 } : null;
  if (lot.type !== 'home') return { type: lot.type, level: p.pirate ? 1 : p.size - 1 };
  if (dev < lot.at + BUILD_SPAN && !p.pirate && lot.at > 1.5) return { type: 'frame', level: 0 };
  const age = dev - lot.at;
  return { type: 'home', level: p.pirate ? 0 : age > 42 ? 2 : age > 14 ? 1 : 0 };
}

const cut = (r, dev) => { let n = 0; while (n < r.pts.length && r.at[n] <= dev) n++; return n; };
function trace(pts, n) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  ctx.lineTo(pts[n - 1][0], pts[n - 1][1]);
}
const CROPS = [['#d9b45c', '#b98f3c'], ['#9db45a', '#6f8f42'], ['#c8a878', '#9c7a4c']];

/** Fields and streets, drawn beneath the trees. */
export function drawTownGround(p) {
  const { dev, peak } = p.town, plan = p.plan;
  for (const f of plan.fields) {
    if (f.at > dev) continue;
    const [fill, row] = CROPS[f.v];
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a);
    ctx.fillStyle = fill; ctx.strokeStyle = 'rgba(54,34,20,0.5)'; ctx.lineWidth = 0.8;
    ctx.fillRect(-f.w / 2, -f.d / 2, f.w, f.d);
    ctx.strokeStyle = row; ctx.lineWidth = 1.3; ctx.beginPath();
    for (let y = -f.d / 2 + 3; y < f.d / 2; y += 4) { ctx.moveTo(-f.w / 2 + 2, y); ctx.lineTo(f.w / 2 - 2, y); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(54,34,20,0.5)'; ctx.lineWidth = 0.8; ctx.strokeRect(-f.w / 2, -f.d / 2, f.w, f.d);
    ctx.restore();
  }
  ctx.lineCap = ctx.lineJoin = 'round';
  // Three passes over the whole network so that junctions blend: edge, dirt, then paving in the older streets
  const roads = plan.roads.map(r => [r, cut(r, Math.max(dev, peak - 6))]).filter(([, n]) => n > 1);
  for (const [extra, col] of [[1.8, 'rgba(74,52,32,0.5)'], [0, p.pirate ? '#a88a5e' : '#d2b684']]) {
    ctx.strokeStyle = col;
    for (const [r, n] of roads) { ctx.lineWidth = r.w + extra; trace(r.pts, n); ctx.stroke(); }
  }
  if (!p.pirate) for (const [r] of roads) {
    const n = cut(r, dev - 26);
    if (n < 2) continue;
    ctx.strokeStyle = '#d9cfb8'; ctx.lineWidth = r.w - 0.8; trace(r.pts, n); ctx.stroke();
    ctx.strokeStyle = 'rgba(96,80,60,0.3)'; ctx.lineWidth = r.w - 2; ctx.setLineDash([0.7, 2.6]); ctx.lineCap = 'butt'; ctx.stroke();
    ctx.setLineDash([]); ctx.lineCap = 'round';
  }
}

function pier(x, y, a, len, w, head) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  const deck = (dx, dy, dw, dh) => {
    ctx.fillStyle = '#b98a56'; ctx.fillRect(dx, dy, dw, dh);
    ctx.strokeStyle = 'rgba(54,34,20,0.38)'; ctx.lineWidth = 0.7; ctx.beginPath();
    if (dw > dh) for (let i = dx + 3; i < dx + dw; i += 3.4) { ctx.moveTo(i, dy); ctx.lineTo(i, dy + dh); }
    else for (let i = dy + 3; i < dy + dh; i += 3.4) { ctx.moveTo(dx, i); ctx.lineTo(dx + dw, i); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(54,34,20,0.72)'; ctx.lineWidth = 0.8; ctx.strokeRect(dx, dy, dw, dh);
  };
  ctx.fillStyle = 'rgba(12,34,46,0.34)'; ctx.fillRect(2, -w / 2 + 3, len, w); if (head) ctx.fillRect(len - 6, -head + 3, 8, head * 2);
  deck(-3, -w / 2, len + 3, w);
  if (head) deck(len - 7, -head, 7, head * 2);
  ctx.fillStyle = '#4a2f1a'; ctx.beginPath();
  for (let i = 6; i < len; i += 12) for (const k of [-1, 1]) { ctx.moveTo(i + 1.2, k * w / 2); ctx.arc(i, k * w / 2, 1.2, 0, TAU); }
  ctx.fill();
  ctx.restore();
}
function rowboat(x, y, a, seed) {
  const bob = Math.sin(state.time * 2.2 + seed) * 0.8;
  ctx.save(); ctx.translate(x, y + bob); ctx.rotate(a);
  ctx.fillStyle = 'rgba(12,34,46,0.3)'; ctx.beginPath(); ctx.ellipse(1, 2, 7, 3, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#b07a46'; ctx.strokeStyle = 'rgba(54,34,20,0.8)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(7, 0); ctx.quadraticCurveTo(2, -3.4, -6, -2.4); ctx.lineTo(-6, 2.4); ctx.quadraticCurveTo(2, 3.4, 7, 0); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#dcb67e'; ctx.beginPath(); ctx.ellipse(-0.4, 0, 4.4, 1.6, 0, 0, TAU); ctx.fill();
  ctx.restore();
}
const smokePuff = (x, y, t, dark, size) => {
  ctx.fillStyle = dark ? `rgba(60,50,46,${(0.42 * (1 - t)).toFixed(3)})` : `rgba(250,244,230,${(0.4 * (1 - t)).toFixed(3)})`;
  ctx.beginPath(); ctx.arc(x + Math.cos(state.windA) * t * 16, y - t * 15 + Math.sin(state.windA) * t * 8, size * (0.5 + t), 0, TAU); ctx.fill();
};

// All of a town's buildings in one picture, repainted only when something is built, improved or burnt down.
// Only the few towns seen most recently are kept.
const PIC_RES = 2.2, MAX_PICS = 3, pics = new Map();
function townPicture(p) {
  const now = p.plan.lots.map(l => [l, standing(p, l)]).filter(([, s]) => s), key = now.map(([l, s]) => p.plan.lots.indexOf(l) + s.type[0] + s.level).join();
  let pic = pics.get(p);
  pics.delete(p);
  if (pic?.key !== key) {
    const xs = p.plan.lots.map(l => l.x), ys = p.plan.lots.map(l => l.y), x = Math.min(...xs) - 34, y = Math.min(...ys) - 48;
    const w = Math.max(...xs) + 40 - x, h = Math.max(...ys) + 34 - y, canvas = pic?.canvas ?? document.createElement('canvas');
    canvas.width = Math.ceil(w * PIC_RES); canvas.height = Math.ceil(h * PIC_RES); // also wipes the old picture
    const g = canvas.getContext('2d');
    g.setTransform(PIC_RES, 0, 0, PIC_RES, -x * PIC_RES, -y * PIC_RES);
    for (const [lot, s] of now) drawSprite(g, s.type, lot.x, lot.y, lot.a, { v: s.type === 'home' || s.type === 'warehouse' ? lot.v : s.type === 'ruin' ? lot.v % 2 : 0, level: s.level, cove: p.pirate });
    pic = { canvas, key, x, y, w, h };
  }
  pics.set(p, pic);
  if (pics.size > MAX_PICS) { const [old, { canvas }] = pics.entries().next().value; canvas.width = canvas.height = 0; pics.delete(old); }
  return pic;
}

/** Waterfront, buildings and the life between them, drawn above the trees. */
export function drawTown(p, i) {
  const { dev, peak, raid } = p.town, plan = p.plan;
  ctx.strokeStyle = p.pirate ? 'rgba(220,70,50,0.24)' : 'rgba(255,248,226,0.18)'; ctx.lineWidth = 2; ctx.setLineDash([10, 12]);
  ctx.beginPath(); ctx.arc(p.dx, p.dy, HARBOUR_R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);

  // Sea wall spreads along the shore as the port prospers
  if (!p.pirate) {
    const n = Math.round(2 + dev * 0.2);
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    const line = [...plan.wall[-1].slice(1, n).reverse(), ...plan.wall[1].slice(0, n)];
    for (const [w, c, o] of [[8.5, 'rgba(12,34,46,0.3)', 2], [8, 'rgba(54,34,20,0.75)', 0], [6.6, '#d8c8a6', 0]]) {
      ctx.save(); ctx.translate(o, o); ctx.strokeStyle = c; ctx.lineWidth = w; trace(line, line.length); ctx.stroke(); ctx.restore();
    }
    ctx.strokeStyle = 'rgba(96,76,50,0.4)'; ctx.lineWidth = 6.4; ctx.setLineDash([0.8, 4.4]); trace(line, line.length); ctx.stroke(); ctx.setLineDash([]);
  }
  const dockA = Math.atan2(p.dy - p.y, p.dx - p.x), raw = Math.hypot(p.dx - p.x, p.dy - p.y) || 1;
  const len = Math.min(raw * 0.65, 36 + dev * 0.32), big = !p.pirate && dev > 30 ? 9 + dev * 0.09 : 0;
  pier(p.x, p.y, dockA, len, 6.5 + dev * 0.025, big);
  rowboat(p.x + Math.cos(dockA) * len * 0.5 - Math.sin(dockA) * 11, p.y + Math.sin(dockA) * len * 0.5 + Math.cos(dockA) * 11, dockA, p.x);
  for (const q of plan.piers) if (q.at <= dev) {
    pier(q.x, q.y, q.a, q.len, 6, 0);
    for (const k of [-1, 1]) rowboat(q.x + Math.cos(q.a) * q.len * 0.62 - Math.sin(q.a) * 9.5 * k, q.y + Math.sin(q.a) * q.len * 0.62 + Math.cos(q.a) * 9.5 * k, q.a, q.x + k);
  }

  drawFoliage(ctx, plan.doomed.filter(d => d.felledAt > Math.max(dev, peak)));
  const pic = townPicture(p);
  ctx.drawImage(pic.canvas, pic.x, pic.y, pic.w, pic.h);

  // Townsfolk walk the streets; the busier the port, the more of them
  const folk = Math.round(dev * 0.5);
  for (let k = 0; k < folk; k++) {
    const r = plan.roads[Math.floor(h2(k, i * 7 + 3) * plan.roads.length)], n = cut(r, dev);
    if (n < 3) continue;
    const span = (n - 1) * 2, u = (h2(k, 91) * span + state.time * (0.35 + h2(k, 17) * 0.4)) % span, f = u > n - 1 ? span - u : u;
    const j = Math.min(n - 2, Math.floor(f)), t = f - j, [x0, y0] = r.pts[j], [x1, y1] = r.pts[j + 1];
    const x = x0 + (x1 - x0) * t + (h2(k, 5) - 0.5) * r.w * 0.6, y = y0 + (y1 - y0) * t;
    ctx.fillStyle = 'rgba(40,30,30,0.35)'; ctx.fillRect(x - 0.3, y - 0.2, 2, 0.9);
    ctx.fillStyle = ['#7c3b2c', '#34557a', '#efe2c0', '#5c6b3c', '#4a3324'][k % 5]; ctx.fillRect(x - 0.7, y - 2.4, 1.5, 2.6);
    ctx.fillStyle = '#e6bd94'; ctx.fillRect(x - 0.5, y - 3.4, 1.1, 1.1);
  }
  for (const lot of plan.lots) {
    const ruined = lot.at > dev && lot.at < peak;
    if (lot.type !== 'home' || !(ruined ? raid > 0.4 : lot.smoke && lot.at + 14 < dev)) continue;
    for (let k = 0; k < 3; k++) smokePuff(lot.x + (ruined ? 0 : 3), lot.y - (ruined ? 3 : 9), (state.time * 0.22 + k / 3 + h2(Math.round(lot.x), 3)) % 1, ruined, ruined ? 5 : 2.6);
  }
  const light = !p.pirate && plan.lots.find(l => l.type === 'lighthouse' && l.at <= dev);
  if (light) { ctx.save(); ctx.translate(light.x, light.y - 17); ctx.rotate(state.time * 0.7 + i); ctx.drawImage(beamSpr, 0, -24, 96, 48); ctx.restore(); }
  if (p.pirate) {
    ctx.globalAlpha = 0.6 + Math.sin(state.time * 9 + p.x) * 0.24; ctx.drawImage(lanternSpr, p.x - 18, p.y - 18, 36, 36); ctx.globalAlpha = 1;
    ctx.fillStyle = '#241c1c'; ctx.fillRect(p.x - 1, p.y - 22, 2, 22); ctx.fillStyle = '#b3261e'; ctx.fillRect(p.x + 1, p.y - 22, 12, 7);
  }
}
export function drawTownName(p, i) {
  // Written out over the water, clear of the rooftops
  const a = Math.atan2(p.dy - p.y, p.dx - p.x), x = p.x + Math.cos(a) * 165, y = p.y + Math.sin(a) * 165 + 5;
  ctx.font = `italic bold ${16 + clamp(p.town.dev, 0, 100) * 0.05}px Georgia`; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(40,24,12,0.8)';
  ctx.fillStyle = i === state.nearPort ? '#ffdc86' : p.pirate ? '#ff9e88' : '#fff4d8';
  ctx.strokeText(p.name, x, y); ctx.fillText(p.name, x, y);
}
