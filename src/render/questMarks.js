// How quests are marked: the same red wax seal at sea, on the chart and through the spyglass.
import { TAU } from '../config.js';
import { angDiff } from '../util.js';
import { state, player } from '../state.js';
import { questTarget } from '../sim/quests.js';
import { ctx } from './canvas.js';

const PAPER = 'rgba(240, 224, 188, 0.92)';
export function drawSeal(c, x, y, r) {
  c.save(); c.translate(x, y);
  c.beginPath();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, rr = r * (1 + 0.07 * Math.sin(a * 5 + 1) + 0.05 * Math.sin(a * 3)); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.closePath(); c.fillStyle = '#a82a1e'; c.fill(); c.strokeStyle = '#4c140d'; c.lineWidth = Math.max(0.8, r * 0.13); c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.68, 0, TAU); c.strokeStyle = 'rgba(240, 150, 120, 0.75)'; c.lineWidth = r * 0.1; c.stroke();
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, rr = r * (i % 2 ? 0.2 : 0.5); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.closePath(); c.fillStyle = '#f2c9a0'; c.fill();
  c.restore();
}
function cross(x, y, r, width) {
  ctx.lineCap = 'round';
  for (const [w, col] of [[width + 2.5, PAPER], [width, '#a3241a']]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.9); ctx.quadraticCurveTo(x, y + r * 0.1, x + r, y + r); ctx.moveTo(x + r * 0.95, y - r); ctx.quadraticCurveTo(x, y, x - r * 0.9, y + r * 0.95); ctx.stroke();
  }
}
/** In the world, among the ships and towns. */
export function drawQuestsAtSea(visible, place) {
  for (const q of state.quests) {
    const t = questTarget(q);
    if (!t || !visible(t, 120)) continue;
    const bob = Math.sin(state.time * 2.2) * 2.5, [x, y] = place(t);
    if (q.kind === 'treasure') {
      ctx.globalAlpha = 0.8 + 0.2 * Math.sin(state.time * 2.2);
      cross(x, y, 15, 5);
      ctx.globalAlpha = 1;
    } else if (q.kind === 'hunt') {
      drawSeal(ctx, x, y - 50 + bob, 7);
      ctx.font = 'italic bold 11px Georgia'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = PAPER; ctx.fillStyle = '#8c1a12';
      ctx.strokeText(q.name, x, y - 28); ctx.fillText(q.name, x, y - 28);
    } else drawSeal(ctx, x, y - 26 + bob, 9);
  }
}
/** On the chart, whose top left corner is (x, y) and which shows a unit of the world as `sc` pixels. */
/** On the chart. `place` turns a spot in the world into one on screen. */
export function drawQuestsOnChart(place) {
  const at = new Map();
  for (const q of state.quests) {
    const t = questTarget(q);
    if (!t) continue;
    if (q.kind === 'treasure') { cross(...place(t.x, t.y), 7, 2.6); continue; }
    const o = t.port ?? t, n = at.get(o) ?? 0, side = Math.min(1, n);
    at.set(o, n + 1);
    const [px, py] = place(o.x, o.y);
    if (t.port) drawSeal(ctx, px + 38 + side * 17 * n, py + 2, 7.5);
    else {
      drawSeal(ctx, px, py, 6.5);
      ctx.font = 'italic bold 11px Georgia'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = PAPER; ctx.fillStyle = '#8c1a12';
      ctx.strokeText(q.name, px, py - 11); ctx.fillText(q.name, px, py - 11);
    }
  }
}
/** On the spyglass's compass tape: seals at the bearing of each quest that lies in view. */
export function drawQuestsOnTape(cx, y, R, fov) {
  for (const q of state.quests) {
    const t = questTarget(q);
    if (!t) continue;
    const da = angDiff(state.spyAngle, Math.atan2(t.y - player.y, t.x - player.x));
    if (Math.abs(da) < fov * 0.4) drawSeal(ctx, cx + da / (fov * 0.5) * R, y, 7);
  }
}
