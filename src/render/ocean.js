import { h2 } from '../random.js';
import { state, player } from '../state.js';
import { isLand, currentAt } from '../world/terrain.js';
import { zoom, ctx, W, H } from './canvas.js';
import { DEEP, mix } from './style.js';

// The open sea is one seamless painting: a wash laid twice each way, under a broad swell that hides the repeat. It is laid down
// once at the start, because blending layers over the whole screen in every frame is slow. Crests are drawn one by one.
const TILE = 512;
/** Smooth noise that wraps around after `n` cells, so that a tile painted with it has no seams. */
function wrapNoise(u, v, n, salt) {
  const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), at = (i, j) => h2(((i % n) + n) % n + salt, ((j % n) + n) % n + salt * 3);
  const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
function paintTile(colour) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TILE;
  const g = canvas.getContext('2d'), img = g.createImageData(TILE, TILE), px = img.data;
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) px.set(colour(x / TILE, y / TILE, x, y), (y * TILE + x) * 4);
  g.putImageData(img, 0, 0);
  return canvas;
}
const SUNLIT = [62, 142, 152], SHADE = [24, 82, 110];
const wash = paintTile((u, v, x, y) => {
  // Bend the noise with more noise: pigment that has run, instead of round blots
  const bu = u + (wrapNoise(u, v, 4, 11) - 0.5) * 0.16, bv = v + (wrapNoise(u, v, 4, 23) - 0.5) * 0.16;
  const n = wrapNoise(bu, bv, 5, 37) * 0.6 + wrapNoise(bu, bv, 13, 41) * 0.27 + wrapNoise(u, v, 34, 53) * 0.13;
  // Light playing on the water: thin bright veins, stronger in some patches than in others
  const vein = Math.pow(1 - Math.abs(wrapNoise(bu, bv, 26, 83) * 2 - 1), 5) * 0.6 + Math.pow(1 - Math.abs(wrapNoise(bu, bv, 41, 89) * 2 - 1), 6) * 0.4;
  const grain = (h2(x, y) - 0.5) * 6 + (vein * 30 - 5) * (0.35 + wrapNoise(u, v, 7, 97) * 0.9);
  const c = n > 0.5 ? mix(DEEP, SUNLIT, (n - 0.5) * 1.5) : mix(DEEP, SHADE, (0.5 - n) * 1.7);
  return [c[0] + grain, c[1] + grain, c[2] + grain, 255];
});
const swell = paintTile((u, v) => {
  const n = wrapNoise(u + (wrapNoise(u, v, 3, 71) - 0.5) * 0.2, v, 4, 61) * 0.7 + wrapNoise(u, v, 9, 67) * 0.3 - 0.5;
  return n > 0 ? [128, 196, 190, n * 150] : [12, 54, 84, -n * 190];
});
const SEA = 2100, DRIFT = 5; // size in the world, and how fast the wind carries it
const sea = document.createElement('canvas');
sea.width = sea.height = TILE * 2;
{
  const g = sea.getContext('2d');
  for (const x of [0, TILE]) for (const y of [0, TILE]) g.drawImage(wash, x, y);
  g.drawImage(swell, 0, 0, TILE * 2, TILE * 2);
}
let paint = null;
export function drawSea(vx0, vy0, vw, vh) {
  const k = SEA / TILE / 2, wrap = d => (d * state.time * DRIFT) % SEA, ox = wrap(Math.cos(state.windA)), oy = wrap(Math.sin(state.windA));
  paint ??= ctx.createPattern(sea, 'repeat'); // a pattern leaves no seams between tiles
  ctx.save();
  ctx.translate(ox, oy); ctx.scale(k, k);
  ctx.fillStyle = paint; ctx.fillRect((vx0 - ox) / k, (vy0 - oy) / k, vw / k, vh / k);
  ctx.restore();
}

// sea current visual streaks
export const streaks = Array.from({ length: 95 }, () => ({ x: 0, y: 0, life: 0, max: 1, pts: [] }));
function respawnStreak(st) {
  const hw = (W / zoom) * 0.65, hh = (H / zoom) * 0.65;
  st.x = player.x + (Math.random() * 2 - 1) * hw;
  st.y = player.y + (Math.random() * 2 - 1) * hh;
  st.max = 2.2 + Math.random() * 2.2;
  st.life = st.max;
  st.pts = [st.x, st.y];
}
export function updateStreaks(dt) {
  const hw = (W / zoom) * 0.72, hh = (H / zoom) * 0.72;
  for (const st of streaks) {
    st.life -= dt;
    if (st.life <= 0 || Math.abs(st.x - player.x) > hw || Math.abs(st.y - player.y) > hh || isLand(st.x, st.y)) {
      respawnStreak(st);
      continue;
    }
    const cur = currentAt(st.x, st.y);
    const spd = Math.hypot(cur.x, cur.y);
    if (spd < 1.5) { st.life = 0; continue; }
    st.x += cur.x * 2.4 * dt;
    st.y += cur.y * 2.4 * dt;
    st.pts.push(st.x, st.y);
    if (st.pts.length > 14) st.pts.splice(0, 2);
  }
}

// Crests come and go across the wind. Each is a brushed crescent, thick in the middle, with its shadow behind it; the
// larger ones have two or three humps. The same light-over-dark strokes mark the water in the harbour and the spyglass.
const GAP = 46, SHADES = 4;
export function drawWaves(vx0, vy0, vw, vh) {
  const st = state.playerStorm, wc = Math.cos(state.windA), ws = Math.sin(state.windA), t = state.time * (0.22 + st * 0.2);
  const light = Array.from({ length: SHADES }, () => []), foam = [];
  for (let iy = Math.floor(vy0 / GAP) - 1; iy <= (vy0 + vh) / GAP + 1; iy++) for (let ix = Math.floor(vx0 / GAP) - 1; ix <= (vx0 + vw) / GAP + 1; ix++) {
    const age = t + h2(ix, iy) * 7, life = age % 1, turn = Math.floor(age) % 997; // every crest rises somewhere new
    const r = h2(ix * 3 + turn, iy * 5 - turn);
    if (r > 0.62 + st * 0.25) continue;
    const x = (ix + h2(ix + turn, iy)) * GAP + wc * life * 14, y = (iy + h2(ix, iy + turn)) * GAP + ws * life * 14;
    if (isLand(x, y)) continue;
    const big = r < 0.17 + st * 0.3, rise = Math.sin(life * Math.PI), a = (h2(iy, ix + turn) - 0.5) * 0.5;
    const humps = big ? 2 + (r * 1000 & 1) : 1, len = (big ? 6.5 : 4 + r * 5) * (0.75 + 0.25 * rise) * (1 + st * 0.5);
    const crest = { x, y, c: Math.cos(state.windA + a), s: Math.sin(state.windA + a), humps, len, thick: (big ? 1.9 : 1.1) * (0.4 + 0.6 * rise) * (1 + st * 0.5) };
    light[Math.min(SHADES - 1, Math.floor(rise * SHADES))].push(crest);
    if (big && r < 0.035 + st * 0.25 && rise > 0.45) foam.push(crest);
  }
  const brush = (list, off, grow, style) => {
    if (!list.length) return;
    ctx.fillStyle = style; ctx.beginPath();
    for (const { x, y, c, s, humps, len, thick } of list) for (let i = 0; i < humps; i++) {
      // Along the crest is (-s, c); (c, s) points downwind. Humps shrink towards one end.
      const l = len * (1 - i * 0.18), mid = (i - (humps - 1) / 2) * len * 1.8, px = x + c * (off + i * 1.4) - s * mid, py = y + s * (off + i * 1.4) + c * mid;
      const bow = l * 0.75, w = thick * grow, ax = px + s * l - c * bow * 0.5, ay = py - c * l - s * bow * 0.5, bx = px - s * l - c * bow * 0.5, by = py + c * l - s * bow * 0.5;
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(px + c * (bow * 0.5 + w), py + s * (bow * 0.5 + w), bx, by);
      ctx.quadraticCurveTo(px + c * (bow * 0.5 - w), py + s * (bow * 0.5 - w), ax, ay);
    }
    ctx.fill();
  };
  light.forEach((list, i) => {
    const k = (i + 1) / SHADES;
    brush(list, -2.2, 1.7, `rgba(12, 58, 88, ${(0.34 * k).toFixed(2)})`);
    brush(list, 0, 1, `rgba(196, 232, 224, ${((0.5 + st * 0.2) * k).toFixed(2)})`);
  });
  brush(foam, 0.6, 1.5, `rgba(250, 246, 232, ${(0.6 + st * 0.2).toFixed(2)})`);
}
