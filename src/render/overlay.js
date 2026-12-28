// Weather and instruments drawn over the sea, whether it is painted or in 3D.
import { TAU } from '../config.js';
import { h2 } from '../random.js';
import { state } from '../state.js';
import { ctx, W, H } from './canvas.js';
import { view3d } from './view3d.js';

/** Storm gloom, lightning and, in the 3D view, the rain around the ship. */
export function drawWeather() {
  if (state.stormDark > 0.01) {
    ctx.fillStyle = `rgba(6, 12, 22, ${(state.stormDark * 0.48).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (view3d.on && state.playerStorm > 0.05) {
    ctx.strokeStyle = `rgba(205, 232, 248, ${(0.2 + state.playerStorm * 0.3).toFixed(2)})`; ctx.lineWidth = 1.1; ctx.beginPath();
    for (let i = 0; i < 120 + state.playerStorm * 320; i++) { const x = (h2(i, 71) * W + Math.cos(state.windA) * state.time * 260) % W, y = (h2(i, 83) * H + state.time * (820 + h2(i, 5) * 300)) % H, X = x < 0 ? x + W : x; ctx.moveTo(X, y); ctx.lineTo(X + Math.cos(state.windA) * 4, y + 13); }
    ctx.stroke();
  }
  if (state.lightningA > 0.01) {
    ctx.fillStyle = `rgba(225, 240, 255, ${(state.lightningA * 0.48).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
}
/** The wind compass. `angle` is where the wind blows to on screen. */
export function drawWind(angle) {
  const cx = W - 60, cy = 60;
  ctx.fillStyle = 'rgba(20,30,40,0.72)'; ctx.beginPath(); ctx.arc(cx, cy, 40, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(244,234,210,0.4)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.fillStyle = '#f4ead2'; ctx.beginPath(); ctx.moveTo(28, 0); ctx.lineTo(8, -9); ctx.lineTo(8, -3); ctx.lineTo(-26, -3); ctx.lineTo(-26, 3); ctx.lineTo(8, 3); ctx.lineTo(8, 9); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#f4ead2'; ctx.font = '12px Georgia'; ctx.textAlign = 'center'; ctx.fillText('Wind', cx, cy + 56);
}
