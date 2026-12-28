import { h2 } from '../random.js';
import { state, player } from '../state.js';
import { isLand, currentAt } from '../world/terrain.js';
import { zoom, ctx, W, H } from './canvas.js';

// Painted top-down sprites & seamless ocean tile
export let oceanImg = null;
{
  const oi = new Image();
  oi.onload = () => { oceanImg = oi; };
  oi.src = 'assets/ocean.jpg';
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

export function drawWaves(vx0, vy0, vw, vh) {
  const step = 130;
  const wx0 = Math.floor(vx0 / step) * step - step;
  const wy0 = Math.floor(vy0 / step) * step - step;
  const wx1 = vx0 + vw + step, wy1 = vy0 + vh + step;
  const wc = Math.cos(state.windA), ws = Math.sin(state.windA);
  const px = -ws, py = wc;
  const driftX = (wc * state.time * 10) % step, driftY = (ws * state.time * 10) % step;
  const st = state.playerStorm;
  ctx.lineCap = 'round';
  ctx.strokeStyle = st > 0.2 ? `rgba(224,240,252,${(0.24 + st * 0.18).toFixed(2)})` : 'rgba(255,240,204,0.18)';
  ctx.lineWidth = st > 0.25 ? 1.7 : 1.2;
  ctx.beginPath();
  for (let gy = wy0; gy <= wy1; gy += step) {
    for (let gx = wx0; gx <= wx1; gx += step) {
      const ix = Math.round(gx / step), iy = Math.round(gy / step);
      const x = gx + (h2(ix, iy) - 0.5) * 80 + driftX;
      const y = gy + (h2(ix + 31, iy + 17) - 0.5) * 80 + driftY;
      if (x < vx0 - 24 || x > vx0 + vw + 24 || y < vy0 - 24 || y > vy0 + vh + 24) continue;
      if (isLand(x, y)) continue;
      if (Math.sin(state.time * (1.7 + st * 1.3) + ix * 1.3 + iy * 2.1) < 0.05 && st < 0.25) continue;
      const len = 10 + h2(ix * 7, iy * 5) * 10 + st * 7;
      ctx.moveTo(x - px * len, y - py * len);
      ctx.quadraticCurveTo(x - wc * (3 + st * 2), y - ws * (3 + st * 2), x + px * len, y + py * len);
    }
  }
  ctx.stroke();
}
