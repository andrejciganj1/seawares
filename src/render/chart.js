import { WORLD, TW, TAU, GOODS } from '../config.js';
import { clamp } from '../util.js';
import { h2, fbm } from '../random.js';
import { state, player, storms } from '../state.js';
import { islands, hf, land } from '../world/terrain.js';
import { ports } from '../world/ports.js';
import { ctx } from './canvas.js';
import { spyRanges } from './spyglass.js';

const CM = 720; // chart resolution
const parchment = document.createElement('canvas');
parchment.width = parchment.height = CM;
{
  const c = parchment.getContext('2d');
  const img = c.createImageData(CM, CM), px = img.data;
  for (let y = 0; y < CM; y++) for (let x = 0; x < CM; x++) {
    const nx = (x / CM - 0.5) * 2, ny = (y / CM - 0.5) * 2;
    const vig = Math.min(1, (nx * nx + ny * ny) * 0.42);
    const n = (fbm(x / 55, y / 55) - 0.5) * 24 + (h2(x, y) - 0.5) * 10;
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
  const isLandCM = (x, y) => {
    const tx = clamp(Math.floor(x / CM * TW), 0, TW - 1), ty = clamp(Math.floor(y / CM * TW), 0, TW - 1);
    return land[ty * TW + tx] === 1;
  };
  for (let y = 0; y < CM; y++) for (let x = 0; x < CM; x++) {
    const tx = clamp(Math.floor(x / CM * TW), 0, TW - 1), ty = clamp(Math.floor(y / CM * TW), 0, TW - 1);
    const i = ty * TW + tx, h = hf[i], o = (y * CM + x) * 4;
    if (land[i]) {
      // Ink coastline if bordering water
      const edge = (x > 0 && !isLandCM(x - 1, y)) || (x < CM - 1 && !isLandCM(x + 1, y)) ||
                   (y > 0 && !isLandCM(x, y - 1)) || (y < CM - 1 && !isLandCM(x, y + 1));
      if (edge) { px[o] = 62; px[o + 1] = 42; px[o + 2] = 24; px[o + 3] = 235; }
      else {
        const shade = h > 0.65 ? -18 : h > 0.4 ? -8 : 0;
        const g = (h2(x, y) - 0.5) * 8;
        px[o] = clamp(206 + shade + g, 0, 255);
        px[o + 1] = clamp(182 + shade + g, 0, 255);
        px[o + 2] = clamp(134 + shade + g, 0, 255);
        px[o + 3] = 230;
      }
    } else if (h > -0.14) {
      // Engraved coastal water ripples
      const ring = Math.floor((0.18 - h) * 42);
      if (ring % 3 === 0) { px[o] = 88; px[o + 1] = 68; px[o + 2] = 46; px[o + 3] = 90; }
      else { px[o] = 115; px[o + 1] = 152; px[o + 2] = 164; px[o + 3] = 68; }
    } else {
      // Soft sea wash for discovered open ocean
      px[o] = 104; px[o + 1] = 144; px[o + 2] = 160; px[o + 3] = 52;
    }
  }
  c.putImageData(img, 0, 0);
  // Hand-drawn ink hill chevrons on island peaks
  c.strokeStyle = 'rgba(72, 48, 26, 0.55)';
  c.lineWidth = 1.2;
  for (const is of islands) {
    const ix = (is.x / WORLD) * CM, iy = (is.y / WORLD) * CM, r = (is.r / WORLD) * CM;
    const count = Math.max(2, Math.floor(r / 7));
    for (let k = 0; k < count; k++) {
      const ang = h2(k * 13, Math.floor(is.x)) * TAU;
      const distR = h2(k * 29, Math.floor(is.y)) * r * 0.45;
      const mx = ix + Math.cos(ang) * distR, my = iy + Math.sin(ang) * distR;
      const tx = clamp(Math.floor(mx / CM * TW), 0, TW - 1), ty = clamp(Math.floor(my / CM * TW), 0, TW - 1);
      if (hf[ty * TW + tx] > 0.42) {
        c.beginPath(); c.moveTo(mx - 4, my + 2); c.lineTo(mx, my - 3); c.lineTo(mx + 4, my + 2); c.stroke();
      }
    }
  }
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

const DOT = { player: '#ffffff', trader: '#e6c98f', raider: '#ff4a3a', warden: '#5aa0e6' };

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

  // Title cartouche
  ctx.fillStyle = 'rgba(234, 216, 178, 0.88)';
  ctx.strokeStyle = '#5a3d20'; ctx.lineWidth = 1.2;
  const cw = 210, ch = 30;
  ctx.fillRect(x + (size - cw) / 2, y + pad + 8, cw, ch);
  ctx.strokeRect(x + (size - cw) / 2, y + pad + 8, cw, ch);
  ctx.fillStyle = '#3b2614'; ctx.font = 'italic bold 15px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('Chart of the Archipelago', x + size / 2, y + pad + 28);

  // Compass rose in bottom-left corner
  drawCompassRose(x + 62, y + size - 62, 30);

  // Discovered ports only
  ctx.textAlign = 'center';
  for (const p of ports) {
    if (!p.charted) continue;
    const px = x + p.dx * sc, py = y + p.dy * sc;
    if (p.pirate) {
      // Bold crimson X for discovered Pirate Coves
      ctx.strokeStyle = '#9c1c14'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(px - 5, py - 5); ctx.lineTo(px + 5, py + 5); ctx.moveTo(px + 5, py - 5); ctx.lineTo(px - 5, py + 5); ctx.stroke();
      ctx.font = 'italic bold 12px Georgia';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(234, 216, 178, 0.9)'; ctx.fillStyle = '#8c1a12';
      ctx.strokeText(p.name, px, py - 9); ctx.fillText(p.name, px, py - 9);
      ctx.font = '10px Georgia';
      ctx.strokeText('Pirate Cove', px, py + 15); ctx.fillText('Pirate Cove', px, py + 15);
      continue;
    }
    // Sepia harbour ring + dot (scaled by port size)
    ctx.fillStyle = p.visited ? '#8c281c' : '#4a3219';
    ctx.beginPath(); ctx.arc(px, py, 2.8 + p.size * 1.1, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f2e3c2'; ctx.lineWidth = 1.2; ctx.stroke();

    ctx.font = `italic bold ${11 + p.size}px Georgia`;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(234, 216, 178, 0.9)'; ctx.fillStyle = '#2d1c0d';
    ctx.strokeText(p.name, px, py - 9); ctx.fillText(p.name, px, py - 9);

    ctx.font = '10px Georgia';
    const prod = p.produces.map(g => GOODS[g].n).join(', ');
    ctx.strokeText(prod, px, py + 15); ctx.fillStyle = '#2d5a27'; ctx.fillText(prod, px, py + 15);
    if (p.visited) {
      const want = 'Wants: ' + p.wants.map(g => GOODS[g].n).join(', ');
      ctx.strokeText(want, px, py + 26); ctx.fillStyle = '#8a2b1c'; ctx.fillText(want, px, py + 26);
    }
  }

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
  // Subtle labels on the rings (place top or bottom depending on space)
  const dirY = py - rIsl > y + pad + 44 ? -1 : 1;
  ctx.font = 'italic 10px Georgia'; ctx.textAlign = 'center';
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(234, 216, 178, 0.9)';
  const lyIsl = py + dirY * rIsl + (dirY < 0 ? -4 : 11);
  ctx.fillStyle = '#4a3219';
  ctx.strokeText('Spyglass: islands', px, lyIsl); ctx.fillText('Spyglass: islands', px, lyIsl);
  const lyShip = py + dirY * rShip + (dirY < 0 ? -4 : 11);
  ctx.fillStyle = '#1e5680';
  ctx.strokeText('Spyglass: ships', px, lyShip); ctx.fillText('Spyglass: ships', px, lyShip);
  ctx.restore();

  ctx.save();
  ctx.translate(px, py); ctx.rotate(player.a);
  ctx.fillStyle = '#24160a'; ctx.strokeStyle = '#f5e8c8'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 5); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();

  // Footer legend
  ctx.fillStyle = 'rgba(59, 38, 20, 0.8)'; ctx.font = 'italic 11px Georgia'; ctx.textAlign = 'right';
  ctx.fillText('Press M or Esc to fold chart', x + size - pad - 10, y + size - pad - 10);
  ctx.restore();
}
