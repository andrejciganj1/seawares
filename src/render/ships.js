import { TAU, KIND, HULLS } from '../config.js';
import { clamp, angDiff } from '../util.js';
import { state, player, shipLen } from '../state.js';
import { ctx } from './canvas.js';
import { lanternSpr } from './sprites.js';
import { drawSprite } from './models.js';
import { netAt } from '../sim/fishing.js';

const shipImgs = {};
for (const k of ['player', 'trader', 'raider', 'warden']) {
  const im = new Image();
  im.src = `assets/ship_${k}.png`;
  shipImgs[k] = im;
}

export function drawShip(s) {
  const k = KIND[s.kind], L = shipLen(s), mine = s === player ? HULLS[state.ship] : null, beam = mine?.beam ?? 1, Wd = L * 0.42 * beam;
  if (s.wake.length >= 4) {
    for (let i = 2; i < s.wake.length; i += 2) {
      const f = i / s.wake.length;
      ctx.strokeStyle = `rgba(235,248,255,${(0.3 * f).toFixed(3)})`;
      ctx.lineWidth = 1.0 + 3.0 * (1 - f);
      ctx.beginPath(); ctx.moveTo(s.wake[i - 2], s.wake[i - 1]); ctx.lineTo(s.wake[i], s.wake[i + 1]); ctx.stroke();
    }
  }
  ctx.save();
  ctx.translate(s.x, s.y); ctx.rotate(s.a);

  // Subtle bow V-wake foam when underway
  const spdF = clamp(Math.abs(s.v) / 55, 0, 1);
  if (spdF > 0.12) {
    ctx.strokeStyle = `rgba(235,248,255,${(0.28 * spdF).toFixed(2)})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(L * 0.92, 0); ctx.lineTo(-L * 0.65, -Wd * (1.2 + spdF * 0.7));
    ctx.moveTo(L * 0.92, 0); ctx.lineTo(-L * 0.65, Wd * (1.2 + spdF * 0.7));
    ctx.stroke();
  }

  if (s === player && state.anchored) {
    const r = 6 + ((state.time * 8) % 10);
    ctx.strokeStyle = `rgba(210,238,255,${(0.32 * (1 - (r - 6) / 10)).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(L + 10, 0, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(40, 36, 30, 0.85)'; ctx.lineWidth = 1.8; ctx.setLineDash([2, 2]);
    ctx.beginPath(); ctx.moveTo(L - 2, 0); ctx.lineTo(L + 10, 0); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#2d2824';
    ctx.beginPath(); ctx.arc(L + 10, 0, 2.4, 0, TAU); ctx.fill();
  }

  // Water drop shadow
  ctx.fillStyle = 'rgba(4, 14, 24, 0.34)';
  ctx.beginPath();
  ctx.ellipse(2, 4, L * 1.15, Wd * 0.92, 0, 0, TAU);
  ctx.fill();

  const simg = shipImgs[s.kind];
  if (simg && simg.complete && simg.naturalWidth > 0) {
    const sw = L * 2.85, sh = sw * (simg.naturalHeight / simg.naturalWidth) * beam;
    ctx.drawImage(simg, -sw * 0.46, -sh * 0.5, sw, sh);
    if (mine?.masts === 3) { // a third sail over the quarterdeck, cut from the mainsail
      const iw = simg.naturalWidth, a = 0.345, b = 0.49;
      ctx.drawImage(simg, iw * a, 0, iw * (b - a), simg.naturalHeight, -sw * 0.46 + sw * 0.1, -sh * 0.4, sw * (b - a), sh * 0.8);
    }
  } else {
    // Fallback painterly hull & sails while sprite loads
    ctx.fillStyle = k.hull; ctx.strokeStyle = 'rgba(32,20,10,0.34)'; ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(L, 0); ctx.quadraticCurveTo(L * 0.2, -Wd, -L, -Wd * 0.72);
    ctx.lineTo(-L, Wd * 0.72); ctx.quadraticCurveTo(L * 0.2, Wd, L, 0);
    ctx.fill(); ctx.stroke();
    const belly = 2.2 + 7.5 * s.sailNow;
    for (const mx of [L * 0.3, -L * 0.38]) {
      ctx.fillStyle = k.sail;
      ctx.beginPath(); ctx.moveTo(mx, -Wd * 1.2); ctx.quadraticCurveTo(mx + belly, 0, mx, Wd * 1.2); ctx.closePath(); ctx.fill();
    }
  }

  // Fluttering wind pennant on mainmast
  const pAng = angDiff(s.a, state.windA);
  ctx.save(); ctx.translate(L * 0.28, 0); ctx.rotate(pAng);
  ctx.fillStyle = s.kind === 'raider' ? '#c92a22' : s.kind === 'warden' ? '#367bc7' : s === player ? '#e8c374' : '#d6b472';
  const wave = Math.sin(state.time * 9 + s.x) * 1.1;
  ctx.beginPath(); ctx.moveTo(0, -1.2); ctx.lineTo(7, wave); ctx.lineTo(0, 1.2); ctx.closePath(); ctx.fill();
  ctx.restore();

  // Warm stern lantern glow in dark storm weather
  if (state.stormDark > 0.22) {
    ctx.globalAlpha = state.stormDark * 0.9;
    ctx.drawImage(lanternSpr, -L * 0.85 - 11, -11, 22, 22);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  if (s.hp < s.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(s.x - 14, s.y - 24, 28, 4);
    ctx.fillStyle = s.hp / s.maxHp > 0.4 ? '#6fd66f' : '#ff5a4a'; ctx.fillRect(s.x - 14, s.y - 24, 28 * Math.max(0, s.hp / s.maxHp), 4);
  }
}

export function drawFisher(b) {
  const moving = b.state === 'out' || b.state === 'home', bob = Math.sin(state.time * 2 + b.i * 2 + b.berth.x) * 0.5;
  if (moving) {
    ctx.strokeStyle = 'rgba(235,248,255,0.3)'; ctx.lineWidth = 1; ctx.beginPath();
    for (const k of [-1, 1]) { ctx.moveTo(b.x + Math.cos(b.a) * 6, b.y + Math.sin(b.a) * 6); ctx.lineTo(b.x + Math.cos(b.a + 2.75 * k) * 15, b.y + Math.sin(b.a + 2.75 * k) * 15); }
    ctx.stroke();
  } else if (b.state === 'fish') { // a ring of cork floats
    const n = netAt(b);
    ctx.fillStyle = '#f2dcae'; ctx.beginPath();
    for (let i = 0; i < 9; i++) { const a = n.turn + i / 9 * TAU, x = n.x + Math.cos(a) * n.r, y = n.y + Math.sin(a) * n.r; ctx.moveTo(x + 0.9, y); ctx.arc(x, y, 0.9, 0, TAU); }
    ctx.fill();
  }
  drawSprite(ctx, 'fisher', b.x, b.y + bob, b.a, { v: b.v, level: moving ? 1 : 0 });
}
