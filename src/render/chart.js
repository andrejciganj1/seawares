// The sea chart's paper and what is known of the world. The relief model it becomes on the captain's table is in render3d/table.js.
import { WORLD, TW, TAU } from '../config.js';
import { clamp } from '../util.js';
import { h2, fbm } from '../random.js';
import { state } from '../state.js';
import { hf } from '../world/terrain.js';
import { ports } from '../world/ports.js';
import { ground, water, mix, INK } from './style.js';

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
  // Double-ruled border with degree ticks
  c.strokeStyle = '#4a3219'; c.lineWidth = 3; c.strokeRect(3, 3, CM - 6, CM - 6);
  c.lineWidth = 1.4; c.strokeRect(15, 15, CM - 30, CM - 30);
  c.beginPath();
  for (let i = 1; i < 16; i++) { const t = 15 + i / 16 * (CM - 30); c.moveTo(t, 3); c.lineTo(t, 15); c.moveTo(t, CM - 15); c.lineTo(t, CM - 3); c.moveTo(3, t); c.lineTo(15, t); c.moveTo(CM - 15, t); c.lineTo(CM - 3, t); }
  c.stroke();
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

/** The chart as it stands: the paper with every explored coast inked in. Returns null when nothing has changed since last time. */
export function freshChart() {
  if (!state.chartDirty) return null;
  state.chartDirty = false;
  chartCompCtx.globalCompositeOperation = 'source-over';
  chartCompCtx.clearRect(0, 0, CM, CM);
  chartCompCtx.drawImage(chartLand, 0, 0);
  chartCompCtx.globalCompositeOperation = 'destination-in';
  chartCompCtx.drawImage(fogCanvas, 0, 0);
  chartCompCtx.globalCompositeOperation = 'destination-over';
  chartCompCtx.drawImage(parchment, 0, 0);
  chartCompCtx.globalCompositeOperation = 'source-over';
  return { picture: chartComposed, seen: fogCtx.getImageData(0, 0, CM, CM).data, size: CM };
}
