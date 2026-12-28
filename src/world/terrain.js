import { WORLD, RES, TW } from '../config.js';
import { clamp } from '../util.js';
import { rnd, vnoise, fbm } from '../random.js';

export const islands = [];
for (let tries = 0; tries < 12000 && islands.length < 26; tries++) {
  const r = 270 + rnd() * 420;
  const m = r * 1.15 + 320;
  const x = m + rnd() * (WORLD - 2 * m), y = m + rnd() * (WORLD - 2 * m);
  if (islands.every(o => Math.hypot(o.x - x, o.y - y) > o.r + r + 1500)) islands.push({ x, y, r });
}

export const hf = new Float32Array(TW * TW).fill(-1);
export const land = new Uint8Array(TW * TW);
for (const is of islands) {
  const R = is.r * 1.25;
  const x0 = Math.max(0, Math.floor((is.x - R) / RES)), x1 = Math.min(TW - 1, Math.ceil((is.x + R) / RES));
  const y0 = Math.max(0, Math.floor((is.y - R) / RES)), y1 = Math.min(TW - 1, Math.ceil((is.y + R) / RES));
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const v = 1 - Math.hypot(tx * RES - is.x, ty * RES - is.y) / is.r;
    const i = ty * TW + tx;
    if (v > hf[i]) hf[i] = v;
  }
}
{
  // Finalize perturbed heightfield & land mask (high-res painterly terrain is baked lazily per island)
  for (let ty = 0; ty < TW; ty++) for (let tx = 0; tx < TW; tx++) {
    const i = ty * TW + tx;
    let h = hf[i];
    if (h > -0.28) {
      const wx = tx * RES, wy = ty * RES;
      const n1 = fbm(wx / 260, wy / 260) - 0.5;
      const ridge = 1 - Math.abs(vnoise(wx / 170 + 13, wy / 170 + 29) * 2 - 1);
      h += n1 * 0.54 + (h > 0.35 ? (ridge - 0.5) * 0.16 : 0);
      hf[i] = h;
    }
    if (h > 0.18) land[i] = 1;
  }
}

export function sampleHf(wx, wy) {
  const fx = clamp(wx / RES, 0, TW - 1.001), fy = clamp(wy / RES, 0, TW - 1.001);
  const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
  const i = y0 * TW + x0;
  const a = hf[i] + (hf[i + 1] - hf[i]) * tx;
  const b = hf[i + TW] + (hf[i + TW + 1] - hf[i + TW]) * tx;
  return a + (b - a) * ty;
}

export function isLand(x, y) {
  if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) return true;
  return land[((y / RES) | 0) * TW + ((x / RES) | 0)] === 1;
}
export function isShallow(x, y) {
  if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) return false;
  const h = hf[((y / RES) | 0) * TW + ((x / RES) | 0)];
  return h > -0.25 && h <= 0.18;
}
function streamPsi(u, v) {
  return vnoise(u + 17.3, v + 31.7) * 0.72 + vnoise(u * 2.1 + 7.1, v * 2.1 + 53.9) * 0.28;
}
export function currentAt(x, y) {
  if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) return { x: 0, y: 0 };
  const h = hf[((y / RES) | 0) * TW + ((x / RES) | 0)];
  const depth = clamp((0.16 - h) / 0.34, 0, 1);
  if (depth <= 0) return { x: 0, y: 0 };
  const s = 1 / 1400, e = 0.04, u = x * s, v = y * s;
  let vx = (streamPsi(u, v + e) - streamPsi(u, v - e)) / (2 * e);
  let vy = -(streamPsi(u + e, v) - streamPsi(u - e, v)) / (2 * e);
  const mag = Math.hypot(vx, vy);
  const str = Math.min(18, mag * 20) * depth;
  return mag > 1e-4 ? { x: (vx / mag) * str, y: (vy / mag) * str } : { x: 0, y: 0 };
}
