import { WORLD, TW, TAU, GOODS } from '../config.js';
import { clamp } from '../util.js';
import { h2, fbm } from '../random.js';
import { state, player, storms, ships } from '../state.js';
import { hf } from '../world/terrain.js';
import { ports, route } from '../world/ports.js';
import { trend } from '../world/growth.js';
import { drawSprite } from './models.js';
import { ground, water, mix, INK } from './style.js';
import { ctx } from './canvas.js';
import { drawQuestsOnChart, drawSeal } from './questMarks.js';
import { spyRanges } from './spyglass.js';

const CM = 1080; // chart resolution
const parchment = document.createElement('canvas');
parchment.width = parchment.height = CM;
{
  const c = parchment.getContext('2d');
  const img = c.createImageData(CM, CM), px = img.data;
  for (let y = 0; y < CM; y++) for (let x = 0; x < CM; x++) {
    const nx = (x / CM - 0.5) * 2, ny = (y / CM - 0.5) * 2;
    const vig = Math.min(1, (nx * nx + ny * ny) * 0.42);
    const n = (fbm(x / 80, y / 80) - 0.5) * 24 + (h2(x, y) - 0.5) * 10;
    const o = (y * CM + x) * 4;
    px[o] = clamp(234 - vig * 34 + n, 0, 255);
    px[o + 1] = clamp(216 - vig * 38 + n * 0.9, 0, 255);
    px[o + 2] = clamp(178 - vig * 42 + n * 0.7, 0, 255);
    px[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  // Subtle rhumb lines radiating from two cartographic hubs
  c.strokeStyle = 'rgba(110, 82, 48, 0.14)';
  c.lineWidth = 0.8;
  for (const [rx, ry] of [[CM * 0.22, CM * 0.78], [CM * 0.76, CM * 0.28]]) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx + Math.cos(a) * CM * 1.4, ry + Math.sin(a) * CM * 1.4); c.stroke();
    }
  }
}

const chartLand = document.createElement('canvas');
chartLand.width = chartLand.height = CM;
{
  const c = chartLand.getContext('2d');
  const img = c.createImageData(CM, CM), px = img.data;
  const at = (x, y) => hf[clamp(Math.floor(y / CM * TW), 0, TW - 1) * TW + clamp(Math.floor(x / CM * TW), 0, TW - 1)];
  // The same ground and water colours as at sea, laid thinly so the paper shows through
  for (let y = 0; y < CM; y++) for (let x = 0; x < CM; x++) {
    const h = at(x, y), o = (y * CM + x) * 4, grain = (h2(x, y) - 0.5) * 8, wash = (fbm(x / 26, y / 26) - 0.5) * 26;
    const shore = h > 0.18 !== at(x - 1, y) > 0.18 || h > 0.18 !== at(x, y - 1) > 0.18;
    let c, a;
    if (shore) { c = INK; a = 225; }
    else if (h > 0.18) { const k = clamp((at(x - 1, y) - at(x + 1, y) + at(x, y - 1) - at(x, y + 1)) * 40, -26, 22); c = ground(h).map(v => v + k + wash * 0.5); a = 240; }
    else { const ring = h > -0.2 && Math.floor((0.18 - h) * 38) % 4 === 3; c = ring ? mix(water(h), INK, 0.3) : water(Math.max(h, -0.12)); c = c.map(v => v + wash); a = h > -0.2 ? 205 : 150; }
    px[o] = clamp(c[0] + grain, 0, 255); px[o + 1] = clamp(c[1] + grain, 0, 255); px[o + 2] = clamp(c[2] + grain, 0, 255); px[o + 3] = a;
  }
  c.putImageData(img, 0, 0);
}

const fogCanvas = document.createElement('canvas');
fogCanvas.width = fogCanvas.height = CM;
const fogCtx = fogCanvas.getContext('2d');
const chartComposed = document.createElement('canvas');
chartComposed.width = chartComposed.height = CM;
const chartCompCtx = chartComposed.getContext('2d');

// Every charted circle, so a save can redraw the explored area. Near-duplicates are skipped to keep it small.
export const reveals = [];
const REVEAL_GAP = 150;

function paintReveal(wx, wy, radius) {
  const cx = (wx / WORLD) * CM, cy = (wy / WORLD) * CM, cr = (radius / WORLD) * CM;
  const g = fogCtx.createRadialGradient(cx, cy, cr * 0.62, cx, cy, cr);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  fogCtx.fillStyle = g;
  fogCtx.beginPath(); fogCtx.arc(cx, cy, cr, 0, TAU); fogCtx.fill();
  state.chartDirty = true;
}
export function restoreReveals(list) {
  fogCtx.clearRect(0, 0, CM, CM);
  reveals.splice(0, reveals.length, ...list);
  for (const r of reveals) paintReveal(...r);
}
export function revealChart(wx, wy, radius, includePirate = true) {
  paintReveal(wx, wy, radius);
  if (!reveals.some(([x, y, r]) => r >= radius && Math.hypot(x - wx, y - wy) < REVEAL_GAP)) reveals.push([Math.round(wx), Math.round(wy), radius]);
  for (const p of ports) {
    if (p.pirate && !includePirate) continue;
    if (!p.charted && Math.hypot(p.x - wx, p.y - wy) < radius * 0.92) p.charted = true;
  }
}

function rebuildChart() {
  chartCompCtx.clearRect(0, 0, CM, CM);
  chartCompCtx.globalCompositeOperation = 'source-over';
  chartCompCtx.drawImage(chartLand, 0, 0);
  chartCompCtx.globalCompositeOperation = 'destination-in';
  chartCompCtx.drawImage(fogCanvas, 0, 0);
  chartCompCtx.globalCompositeOperation = 'source-over';
  state.chartDirty = false;
}

function drawCompassRose(cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const major = i % 2 === 0;
    const len = major ? r : r * 0.68;
    const w = major ? r * 0.19 : r * 0.12;
    ctx.save(); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(len, 0); ctx.lineTo(0, -w); ctx.lineTo(0, 0); ctx.closePath();
    ctx.fillStyle = '#3b2614'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(len, 0); ctx.lineTo(0, w); ctx.lineTo(0, 0); ctx.closePath();
    ctx.fillStyle = '#c4a46c'; ctx.fill();
    ctx.strokeStyle = '#3b2614'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(len, 0); ctx.lineTo(0, -w); ctx.lineTo(0, w); ctx.closePath(); ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, TAU); ctx.fillStyle = '#e8d7b0'; ctx.fill(); ctx.strokeStyle = '#3b2614'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#3b2614'; ctx.font = `bold ${Math.round(r * 0.34)}px Georgia`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -r - r * 0.24);
  ctx.fillText('S', 0, r + r * 0.26);
  ctx.fillText('E', r + r * 0.26, 0);
  ctx.fillText('W', -r - r * 0.28, 0);
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

// Fortune at a glance: an arrow for growth or decline, flames where raiders are at work
function drawTrend(x, y, way) {
  ctx.fillStyle = way > 0 ? '#3d7a34' : '#a8321f'; ctx.strokeStyle = 'rgba(240, 224, 188, 0.92)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y - 5 * way); ctx.lineTo(x + 4.5, y + 3 * way); ctx.lineTo(x - 4.5, y + 3 * way); ctx.closePath(); ctx.stroke(); ctx.fill();
}
function drawFlame(x, y, seed) {
  const lick = Math.sin(state.time * 8 + seed) * 1.2;
  for (const [k, col] of [[1, '#c2401f'], [0.55, '#f2b04a']]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x + lick * k, y - 12 * k);
    ctx.quadraticCurveTo(x + 6 * k, y - 4 * k, x + 3 * k, y); ctx.lineTo(x - 3 * k, y); ctx.quadraticCurveTo(x - 6 * k, y - 4 * k, x + lick * k, y - 12 * k); ctx.fill();
  }
}
// Buildings in a port's symbol, back to front: [type, x, y, prosperity it appears at]. The same models as in the town itself.
const SYMBOL = [['home', -13, -9, 66], ['home', 5, -10, 52], ['church', -4, -8, 44], ['home', 14, -7, 76], ['home', -19, -3, 82], ['home', -9, -3, 22], ['hall', 7, -3, 66],
  ['home', 18, -1, 88], ['home', 0, 1, 0], ['home', -15, 3, 34], ['home', 9, 4, 12], ['warehouse', -5, 6, 30], ['lighthouse', 19, 7, 54], ['fort', -25, 5, 84]];
function drawPortSymbol(p, px, py) {
  const { dev } = p.town;
  let top = py - 6;
  ctx.fillStyle = 'rgba(210, 182, 132, 0.85)'; ctx.strokeStyle = 'rgba(54,34,20,0.6)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.ellipse(px, py + 1, 8 + dev * 0.17, 5 + dev * 0.065, 0, 0, TAU); ctx.fill(); ctx.stroke();
  SYMBOL.forEach(([type, dx, dy, at], i) => {
    if (dev < at) return;
    const big = type !== 'home';
    drawSprite(ctx, type, px + dx * 1.2, py + dy * 1.2, type === 'fort' ? 0.4 : (i % 3 - 1) * 0.35, { v: i, level: dev - at > 40 ? 2 : 1, scale: type === 'fort' ? 0.5 : big ? 0.7 : 0.85 });
    top = Math.min(top, py + dy - (type === 'church' ? 15 : type === 'lighthouse' || type === 'hall' ? 14 : 8));
  });
  // Along the front, whatever the player has paid for
  (p.town.works ?? []).forEach((type, i) => drawSprite(ctx, type, px - 24 + i * 16, py + 13, 0, { scale: 0.62 }));
  if (p.visited) { ctx.strokeStyle = '#8c281c'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(px, top + 2); ctx.lineTo(px, top - 7); ctx.stroke(); ctx.fillStyle = '#b8402c'; ctx.fillRect(px, top - 7, 7, 4.5); top -= 8; }
  return top;
}
/** Dotted lanes between known ports, heavier where more merchants are sailing right now. */
function drawTradeLanes(x, y, sc) {
  const lanes = new Map();
  for (const s of ships) {
    if (s.kind !== 'trader' || s.dead || s.state !== 'sailing' || !ports[s.port]?.charted || !ports[s.dest]?.charted) continue;
    const key = Math.min(s.port, s.dest) * 100 + Math.max(s.port, s.dest), lane = lanes.get(key);
    if (lane) lane.n++; else lanes.set(key, { n: 1, a: s.port, b: s.dest });
  }
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.setLineDash([0.5, 5.5]); ctx.lineDashOffset = -state.time * 5;
  for (const { n, a, b } of lanes.values()) {
    ctx.strokeStyle = `rgba(122, 52, 30, ${Math.min(0.85, 0.4 + n * 0.12)})`; ctx.lineWidth = Math.min(3.6, 1.4 + n * 0.45);
    ctx.beginPath(); ctx.moveTo(x + ports[a].dx * sc, y + ports[a].dy * sc);
    for (const q of route(a, b)) ctx.lineTo(x + q.x * sc, y + q.y * sc);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPeriodMap(x, y, size) {
  if (state.chartDirty) rebuildChart();
  const sc = size / WORLD;

  ctx.save();
  // Drop shadow & aged parchment base
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 28;
  ctx.drawImage(parchment, x, y, size, size);
  ctx.shadowBlur = 0;

  // Revealed ink coastlines & sea wash
  ctx.drawImage(chartComposed, x, y, size, size);

  // Decorative double-ruled cartographic border with degree ticks
  const pad = 10;
  ctx.strokeStyle = '#4a3219'; ctx.lineWidth = 2.5;
  ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
  ctx.lineWidth = 1;
  ctx.strokeRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
  const ticks = 16;
  for (let i = 1; i < ticks; i++) {
    const t = i / ticks;
    const tx = x + pad + t * (size - pad * 2), ty = y + pad + t * (size - pad * 2);
    ctx.beginPath();
    ctx.moveTo(tx, y + 2); ctx.lineTo(tx, y + pad);
    ctx.moveTo(tx, y + size - pad); ctx.lineTo(tx, y + size - 2);
    ctx.moveTo(x + 2, ty); ctx.lineTo(x + pad, ty);
    ctx.moveTo(x + size - pad, ty); ctx.lineTo(x + size - 2, ty);
    ctx.stroke();
  }

  // On a wide screen the compass and key lie on the table beside the chart, where they cover nothing
  const beside = x > 250;
  if (beside) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 14; ctx.fillStyle = '#e8d7b0'; ctx.beginPath(); ctx.arc(x / 2, y + size - 100, 78, 0, TAU); ctx.fill(); ctx.restore(); ctx.strokeStyle = '#b98d46'; ctx.lineWidth = 5; ctx.stroke(); }
  drawCompassRose(beside ? x / 2 : x + 62, y + size - (beside ? 100 : 62), beside ? 48 : 30);

  drawTradeLanes(x, y, sc);

  // Discovered ports only
  ctx.textAlign = 'center';
  for (const p of ports) {
    if (!p.charted) continue;
    const px = x + p.x * sc, py = y + p.y * sc, tx = clamp(px, x + 72, x + size - 84); // names stay on the paper
    if (p.pirate) {
      // Bold crimson X for discovered Pirate Coves
      ctx.strokeStyle = '#9c1c14'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(px - 5, py - 5); ctx.lineTo(px + 5, py + 5); ctx.moveTo(px + 5, py - 5); ctx.lineTo(px - 5, py + 5); ctx.stroke();
      ctx.font = 'italic bold 12px Georgia';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(234, 216, 178, 0.9)'; ctx.fillStyle = '#8c1a12';
      ctx.strokeText(p.name, tx, py - 9); ctx.fillText(p.name, tx, py - 9);
      ctx.font = '10px Georgia';
      ctx.strokeText('Pirate Cove', tx, py + 15); ctx.fillText('Pirate Cove', tx, py + 15);
      continue;
    }
    const top = drawPortSymbol(p, px, py);
    ctx.font = `italic bold ${12 + p.size}px Georgia`;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(240, 224, 188, 0.92)'; ctx.fillStyle = '#2d1c0d';
    ctx.strokeText(p.name, tx, top - 4); ctx.fillText(p.name, tx, top - 4);
    const way = trend(p.town), side = tx + ctx.measureText(p.name).width / 2 + 8;
    if (way) drawTrend(side, top - 8, way);
    if (p.town.raid > 0.7) drawFlame(side + (way ? 11 : 0), top - 4, p.x);

    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(240, 224, 188, 0.92)';
    ctx.font = '10px Georgia';
    const prod = p.produces.map(g => GOODS[g].n).join(', ');
    ctx.strokeText(prod, tx, py + 22); ctx.fillStyle = '#2d5a27'; ctx.fillText(prod, tx, py + 22);
    if (p.visited) {
      const want = 'Wants: ' + p.wants.map(g => GOODS[g].n).join(', ');
      ctx.strokeText(want, tx, py + 33); ctx.fillStyle = '#8a2b1c'; ctx.fillText(want, tx, py + 33);
    }
  }

  drawQuestsOnChart(x, y, sc);

  // Player vessel marker + spyglass sighting range rings + storms
  const px = x + player.x * sc, py = y + player.y * sc;
  const sr = spyRanges();
  ctx.save();
  ctx.beginPath(); ctx.rect(x + pad, y + pad, size - pad * 2, size - pad * 2); ctx.clip();
  // Active storms on the chart
  for (const st of storms) {
    const sx = x + st.x * sc, sy = y + st.y * sc, sr_ = st.r * sc;
    const sg = ctx.createRadialGradient(sx, sy, sr_ * 0.1, sx, sy, sr_);
    sg.addColorStop(0, 'rgba(26, 40, 58, 0.34)');
    sg.addColorStop(1, 'rgba(26, 40, 58, 0.08)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sx, sy, sr_, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(32, 48, 68, 0.62)'; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(sx, sy, sr_, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    // Small ink storm swirl in the center
    ctx.strokeStyle = 'rgba(28, 42, 60, 0.78)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let a = 0; a < 9; a += 0.35) {
      const rr = a * 1.1;
      const rx = sx + Math.cos(a + state.time * 0.4) * rr, ry = sy + Math.sin(a + state.time * 0.4) * rr;
      if (a === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
    }
    ctx.stroke();
  }
  // Outer ring: island sighting range
  const rIsl = sr.island * sc, rShip = sr.ship * sc;
  ctx.strokeStyle = 'rgba(78, 52, 24, 0.55)'; ctx.lineWidth = 1.25; ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.arc(px, py, rIsl, 0, TAU); ctx.stroke();
  // Inner ring: ship sighting range (base)
  ctx.strokeStyle = 'rgba(30, 86, 128, 0.68)'; ctx.lineWidth = 1.25; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.arc(px, py, rShip, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  // Label the rings on their upper right, clear of the port name
  ctx.font = 'italic 10px Georgia'; ctx.textAlign = 'left'; ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(240, 224, 188, 0.9)';
  for (const [r, text, col] of [[rIsl, 'Spyglass: islands', '#4a3219'], [rShip, 'Spyglass: ships', '#1e5680']]) {
    ctx.fillStyle = col; ctx.strokeText(text, px + r * 0.74, py - r * 0.74); ctx.fillText(text, px + r * 0.74, py - r * 0.74);
  }
  ctx.restore();

  ctx.save();
  ctx.translate(px, py); ctx.rotate(player.a);
  ctx.fillStyle = '#24160a'; ctx.strokeStyle = '#f5e8c8'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 5); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();

  // Title cartouche with the key to the symbols
  const cw = 226, ch = 92, kx = beside ? x + size + (x - cw) / 2 : x + size - pad - 8 - cw, ky = y + size - (beside ? 146 : pad + 8 + ch);
  ctx.fillStyle = 'rgba(240, 224, 188, 0.94)'; ctx.strokeStyle = '#5a3d20'; ctx.lineWidth = 1.2;
  ctx.fillRect(kx, ky, cw, ch); ctx.strokeRect(kx, ky, cw, ch); ctx.lineWidth = 0.6; ctx.strokeRect(kx + 3, ky + 3, cw - 6, ch - 6);
  ctx.fillStyle = '#3b2614'; ctx.font = 'italic bold 15px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('Chart of the Archipelago', kx + cw / 2, ky + 21);
  ctx.font = '11px Georgia'; ctx.textAlign = 'left';
  drawTrend(kx + 17, ky + 36, 1); drawTrend(kx + 97, ky + 36, -1); drawFlame(kx + 175, ky + 41, 0);
  ctx.fillStyle = '#3b2614';
  ctx.fillText('growing', kx + 26, ky + 40); ctx.fillText('shrinking', kx + 106, ky + 40); ctx.fillText('raided', kx + 184, ky + 40);
  ctx.strokeStyle = 'rgb(122, 52, 30)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.setLineDash([0.5, 5.5]);
  ctx.beginPath(); ctx.moveTo(kx + 13, ky + 54); ctx.lineTo(kx + 48, ky + 54); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillText('merchants', kx + 56, ky + 58); drawSeal(ctx, kx + 137, ky + 54, 6); ctx.fillText('your quests', kx + 149, ky + 58);
  ctx.font = 'italic 11px Georgia'; ctx.textAlign = 'center'; ctx.fillText('Press M or Esc to fold chart', kx + cw / 2, ky + 78);
  ctx.restore();
}
