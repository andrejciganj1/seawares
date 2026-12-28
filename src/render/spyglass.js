import { WORLD, RES, TW, TAU, ZOOM, KIND } from '../config.js';
import { clamp, angDiff } from '../util.js';
import { h2 } from '../random.js';
import { ships, state, player, storms } from '../state.js';
import { hf } from '../world/terrain.js';
import { ports } from '../world/ports.js';
import { ctx, W, H } from './canvas.js';

export function spyRanges() {
  const screenW = Math.max(1200, W) / ZOOM;
  const visMul = 1 - state.playerStorm * 0.45;
  return { island: Math.max(1800, screenW * 1.4) * visMul, ship: Math.max(880, screenW * 0.7) * visMul };
}

const SPY_COL = {
  trader: { hull: [122, 82, 46], sail: [242, 224, 184] },
  raider: { hull: [48, 36, 36], sail: [188, 44, 36] },
  warden: { hull: [52, 70, 96], sail: [108, 172, 234] },
};
const mixRGB = (r1, g1, b1, r2, g2, b2, t) =>
  `rgb(${(r1 + (r2 - r1) * t) | 0},${(g1 + (g2 - g1) * t) | 0},${(b1 + (b2 - b1) * t) | 0})`;

export function drawSpyglass() {
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.43;
  const hy = cy + R * 0.06;
  const FOV = 0.86;
  const sr = spyRanges();
  const islandRange = sr.island;
  const shipRangeBase = sr.ship;

  // Darken outside the glass
  ctx.fillStyle = 'rgba(5, 9, 14, 0.88)';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();

  // Sky gradient (darkens when approaching and inside a storm)
  const sky = ctx.createLinearGradient(0, cy - R, 0, hy);
  sky.addColorStop(0, mixRGB(90, 142, 184, 14, 20, 30, state.stormDark * 0.92));
  sky.addColorStop(0.62, mixRGB(158, 195, 220, 26, 36, 48, state.stormDark * 0.92));
  sky.addColorStop(1, mixRGB(220, 229, 226, 44, 56, 68, state.stormDark * 0.92));
  ctx.fillStyle = sky;
  ctx.fillRect(cx - R, cy - R, R * 2, hy - (cy - R));

  // Distant storm clouds & rain curtains visible on the horizon
  for (const st of storms) {
    const d = Math.hypot(st.x - player.x, st.y - player.y);
    if (d > 4800 || d < st.r * 0.3) continue;
    const b = Math.atan2(st.y - player.y, st.x - player.x);
    const da = angDiff(state.spyAngle, b);
    const angR = Math.atan2(st.r, d);
    if (Math.abs(da) > FOV * 0.55 + angR) continue;
    const sx = cx + (da / (FOV * 0.5)) * R;
    const sw = Math.max(40, (angR / (FOV * 0.5)) * R);
    const prox = clamp(1 - d / 4800, 0.15, 0.92);
    // Rain curtain down to horizon
    const rg = ctx.createLinearGradient(0, hy - R * 0.42, 0, hy);
    rg.addColorStop(0, `rgba(28, 38, 50, ${(prox * 0.65).toFixed(2)})`);
    rg.addColorStop(1, `rgba(42, 56, 70, ${(prox * 0.35).toFixed(2)})`);
    ctx.fillStyle = rg;
    ctx.fillRect(sx - sw * 0.85, hy - R * 0.36, sw * 1.7, R * 0.36);
    // Brooding thunderhead cloud bank
    ctx.fillStyle = `rgba(26, 34, 46, ${(prox * 0.82).toFixed(2)})`;
    ctx.beginPath(); ctx.ellipse(sx, hy - R * 0.34, sw, R * 0.16, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(sx - sw * 0.45, hy - R * 0.28, sw * 0.6, R * 0.12, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(sx + sw * 0.45, hy - R * 0.29, sw * 0.6, R * 0.13, 0, 0, TAU); ctx.fill();
    if (st.flash > 0.1) {
      ctx.fillStyle = `rgba(220, 238, 255, ${(st.flash * prox * 0.6).toFixed(2)})`;
      ctx.beginPath(); ctx.ellipse(sx, hy - R * 0.22, sw * 0.5, R * 0.2, 0, 0, TAU); ctx.fill();
    }
  }

  // Soft clouds anchored in world azimuth so panning moves past them
  ctx.fillStyle = 'rgba(255, 252, 245, 0.42)';
  for (let i = 0; i < 14; i++) {
    const ca = (i / 14) * TAU + h2(i, 91) * 0.35 + state.time * 0.002;
    const da = angDiff(state.spyAngle, ca);
    if (Math.abs(da) > FOV * 0.65) continue;
    const sx = cx + (da / (FOV * 0.5)) * R;
    const sy = cy - R * (0.18 + h2(i, 37) * 0.48);
    const cw = 45 + h2(i, 19) * 75, ch = 12 + h2(i, 53) * 14;
    ctx.beginPath(); ctx.ellipse(sx, sy, cw, ch, 0, 0, TAU); ctx.fill();
  }

  // Sea gradient (darkens with storm proximity)
  const sea = ctx.createLinearGradient(0, hy, 0, cy + R);
  sea.addColorStop(0, mixRGB(78, 127, 158, 22, 34, 48, state.stormDark * 0.88));
  sea.addColorStop(0.18, mixRGB(35, 92, 132, 14, 26, 40, state.stormDark * 0.88));
  sea.addColorStop(1, mixRGB(16, 52, 82, 7, 15, 24, state.stormDark * 0.88));
  ctx.fillStyle = sea;
  ctx.fillRect(cx - R, hy, R * 2, cy + R - hy);

  // Subtle horizon wave glints
  ctx.strokeStyle = 'rgba(220, 242, 255, 0.18)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 28; i++) {
    const f = (i + 0.5) / 28;
    const wy = hy + Math.pow(f, 1.8) * (R * 0.88);
    const drift = ((i * 197 - state.spyAngle * 520 + state.time * (12 + f * 22)) % (R * 2) + R * 2) % (R * 2);
    const wx = cx - R + drift;
    const wl = 14 + f * 48;
    ctx.beginPath(); ctx.moveTo(wx - wl / 2, wy); ctx.lineTo(wx + wl / 2, wy); ctx.stroke();
  }

  // Raycast actual islands from heightfield hf (back-to-front per column)
  const COLS = 160;
  const colW = (R * 2) / COLS + 1;
  const landDist = new Float32Array(COLS).fill(islandRange + 1);
  const STEPS = 78;
  for (let c = 0; c < COLS; c++) {
    const u = c / (COLS - 1) - 0.5;
    const ang = state.spyAngle + u * FOV;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const sx = cx - R + (c / COLS) * (R * 2);
    for (let s = STEPS; s >= 1; s--) {
      const t = s / STEPS;
      const d = 90 + t * t * (islandRange - 90);
      const wx = player.x + ca * d, wy = player.y + sa * d;
      if (wx < 0 || wy < 0 || wx >= WORLD || wy >= WORLD) continue;
      const idx = ((wy / RES) | 0) * TW + ((wx / RES) | 0);
      const h = hf[idx];
      if (h > 0.18) {
        if (d < landDist[c]) landDist[c] = d;
        const baseY = hy + R * 0.62 * (170 / (d + 170));
        const elev = (h - 0.18) * 155 * (900 / (d + 520));
        const topY = baseY - Math.max(2, elev);
        let r, g, b;
        if (h < 0.25) { r = 224; g = 202; b = 148; }
        else if (h < 0.52) { r = 92; g = 148; b = 78; }
        else if (h < 0.78) { r = 62; g = 112; b = 66; }
        else { r = 118; g = 116; b = 108; }
        const haze = clamp(Math.pow(d / islandRange, 0.85) * 0.82, 0.04, 0.84);
        ctx.fillStyle = mixRGB(r, g, b, 198, 214, 222, haze);
        ctx.fillRect(sx, topY, colW, baseY - topY + 1);
      }
    }
  }

  // Visible island resource landmarks (mines, windmills/grain, plantations, lumber, salt pans, pearl boats)
  for (const p of ports) {
    for (const lm of p.landmarks) {
      const d = Math.hypot(lm.x - player.x, lm.y - player.y);
      if (d > islandRange * 0.85 || d < 70) continue;
      const b = Math.atan2(lm.y - player.y, lm.x - player.x);
      const da = angDiff(state.spyAngle, b);
      if (Math.abs(da) > FOV * 0.5) continue;
      const col = clamp(Math.floor(((da / FOV) + 0.5) * COLS), 0, COLS - 1);
      if (d > landDist[col] + 240) continue;
      const sx = cx + (da / (FOV * 0.5)) * R;
      const baseY = hy + R * 0.62 * (170 / (d + 170));
      const elev = Math.max(0, lm.h - 0.18) * 145 * (900 / (d + 520));
      const ly = baseY - elev;
      const sc = clamp(560 / (d + 200), 0.28, 1.8);
      const haze = clamp((d / islandRange) * 0.72, 0.04, 0.74);
      const hz = (r, g, b_) => mixRGB(r, g, b_, 198, 214, 222, haze);
      if (lm.type === 'mine') {
        // Dark mine adit + tall wooden headframe tower
        ctx.fillStyle = hz(44, 40, 38);
        ctx.beginPath(); ctx.arc(sx, ly, 6 * sc, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = hz(108, 72, 36); ctx.lineWidth = Math.max(1.2, 2 * sc);
        ctx.beginPath();
        ctx.moveTo(sx - 6 * sc, ly); ctx.lineTo(sx, ly - 15 * sc); ctx.lineTo(sx + 6 * sc, ly);
        ctx.moveTo(sx - 4 * sc, ly - 8 * sc); ctx.lineTo(sx + 4 * sc, ly - 8 * sc);
        ctx.stroke();
      } else if (lm.type === 'grain') {
        // Golden wheat patch + spinning windmill on the hillside
        ctx.fillStyle = hz(224, 186, 76);
        ctx.fillRect(sx - 18 * sc, ly - 2 * sc, 36 * sc, 4 * sc);
        ctx.fillStyle = hz(240, 226, 196);
        ctx.beginPath(); ctx.moveTo(sx - 4 * sc, ly); ctx.lineTo(sx - 2.5 * sc, ly - 13 * sc); ctx.lineTo(sx + 2.5 * sc, ly - 13 * sc); ctx.lineTo(sx + 4 * sc, ly); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.translate(sx, ly - 11 * sc); ctx.rotate(state.time * 1.1);
        ctx.strokeStyle = hz(96, 64, 32); ctx.lineWidth = Math.max(1, 1.6 * sc);
        ctx.beginPath(); ctx.moveTo(-9 * sc, 0); ctx.lineTo(9 * sc, 0); ctx.moveTo(0, -9 * sc); ctx.lineTo(0, 9 * sc); ctx.stroke();
        ctx.restore();
      } else if (lm.type === 'plantation') {
        // Ordered terraced green/amber rows + terracotta drying house
        ctx.fillStyle = hz(68, 134, 58);
        ctx.fillRect(sx - 16 * sc, ly - 4 * sc, 32 * sc, 5 * sc);
        ctx.fillStyle = hz(168, 118, 48);
        ctx.fillRect(sx - 14 * sc, ly - 2 * sc, 28 * sc, 2 * sc);
        ctx.fillStyle = hz(236, 222, 192);
        ctx.fillRect(sx - 5 * sc, ly - 9 * sc, 10 * sc, 5 * sc);
        ctx.fillStyle = hz(184, 72, 46);
        ctx.fillRect(sx - 6 * sc, ly - 11.5 * sc, 12 * sc, 3 * sc);
      } else if (lm.type === 'lumber') {
        // Tall pine silhouettes + timber sawmill shed
        ctx.fillStyle = hz(38, 86, 48);
        for (const ox of [-10, -4, 9]) {
          ctx.beginPath(); ctx.moveTo(sx + ox * sc, ly - 14 * sc); ctx.lineTo(sx + (ox - 4) * sc, ly); ctx.lineTo(sx + (ox + 4) * sc, ly); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = hz(156, 108, 60);
        ctx.fillRect(sx - 1 * sc, ly - 7 * sc, 9 * sc, 7 * sc);
        ctx.fillStyle = hz(126, 62, 34);
        ctx.fillRect(sx - 2 * sc, ly - 9.5 * sc, 11 * sc, 3 * sc);
      } else if (lm.type === 'salt') {
        // Bright white/aqua coastal salt pans
        ctx.fillStyle = hz(240, 248, 246);
        ctx.fillRect(sx - 14 * sc, baseY - 3 * sc, 28 * sc, 3.5 * sc);
        ctx.fillStyle = hz(192, 228, 226);
        ctx.fillRect(sx - 10 * sc, baseY - 5 * sc, 20 * sc, 2.2 * sc);
      } else if (lm.type === 'pearls') {
        // Small moored diver skiff & marker buoys offshore
        ctx.fillStyle = hz(122, 76, 38);
        ctx.fillRect(sx - 5 * sc, baseY - 2 * sc, 10 * sc, 2.5 * sc);
        ctx.fillStyle = hz(248, 240, 218);
        ctx.beginPath(); ctx.arc(sx - 10 * sc, baseY, 1.6 * sc, 0, TAU); ctx.arc(sx + 10 * sc, baseY, 1.6 * sc, 0, TAU); ctx.fill();
      }
    }
  }

  // Visible port settlements on islands (clearly shows where on the island the port sits)
  for (const p of ports) {
    const d = Math.hypot(p.x - player.x, p.y - player.y);
    if (d > islandRange * 0.92 || d < 75) continue;
    const b = Math.atan2(p.y - player.y, p.x - player.x);
    const da = angDiff(state.spyAngle, b);
    if (Math.abs(da) > FOV * 0.5) continue;
    const col = clamp(Math.floor(((da / FOV) + 0.5) * COLS), 0, COLS - 1);
    if (d > landDist[col] + 220) continue;
    const sx = cx + (da / (FOV * 0.5)) * R;
    const baseY = hy + R * 0.62 * (170 / (d + 170));
    const sc = clamp(560 / (d + 200), 0.26, 1.75);
    const haze = clamp((d / islandRange) * 0.72, 0.04, 0.74);
    const hz = (r, g, b_) => mixRGB(r, g, b_, 198, 214, 222, haze);
    // Wooden pier at waterline
    ctx.fillStyle = hz(106, 72, 40);
    ctx.fillRect(sx - 16 * sc, baseY - 1.5 * sc, 32 * sc, 3 * sc);
    // Clustered stucco town houses scaled by port size (or dark timber pirate shacks & Jolly Roger)
    if (p.pirate) {
      for (let i = 0; i < 3; i++) {
        const ox = (i - 1) * 9 * sc, bw = 8 * sc, bh = 5.5 * sc;
        ctx.fillStyle = hz(96, 68, 44); ctx.fillRect(sx + ox - bw / 2, baseY - bh - 1 * sc, bw, bh);
        ctx.fillStyle = hz(52, 42, 38); ctx.fillRect(sx + ox - bw * 0.58, baseY - bh - 3.5 * sc, bw * 1.16, 2.8 * sc);
      }
      // Tall pirate flagpole with black-and-crimson banner
      const fx = sx + 16 * sc;
      ctx.strokeStyle = hz(60, 42, 26); ctx.lineWidth = Math.max(1.2, 1.6 * sc);
      ctx.beginPath(); ctx.moveTo(fx, baseY); ctx.lineTo(fx, baseY - 17 * sc); ctx.stroke();
      ctx.fillStyle = hz(30, 24, 24); ctx.fillRect(fx, baseY - 17 * sc, 9 * sc, 5 * sc);
      ctx.fillStyle = hz(196, 42, 34); ctx.fillRect(fx, baseY - 17 * sc, 9 * sc, 1.4 * sc);
    } else {
      const nB = p.size === 1 ? 2 : p.size === 2 ? 4 : 6;
      for (let i = 0; i < nB; i++) {
        const ox = (i - (nB - 1) / 2) * 8.5 * sc;
        const bw = (7 + (i % 2) * 2.5) * sc, bh = (5.5 + (i % 3) * 1.8) * sc;
        ctx.fillStyle = hz(240, 226, 196);
        ctx.fillRect(sx + ox - bw / 2, baseY - bh - 1 * sc, bw, bh);
        ctx.fillStyle = hz(184, 72, 46);
        ctx.beginPath();
        ctx.moveTo(sx + ox - bw * 0.62, baseY - bh - 1 * sc);
        ctx.lineTo(sx + ox, baseY - bh - 4.5 * sc);
        ctx.lineTo(sx + ox + bw * 0.62, baseY - bh - 1 * sc);
        ctx.closePath(); ctx.fill();
      }
      // Harbour flagpole / watchtower lighthouse + warm beacon
      const twX = sx + (nB * 4.5 + 3) * sc;
      if (p.size >= 2) {
        const th = (p.size === 3 ? 21 : 15) * sc;
        ctx.fillStyle = hz(244, 238, 222);
        ctx.fillRect(twX - 2.2 * sc, baseY - th, 4.4 * sc, th);
        ctx.fillStyle = hz(184, 62, 42);
        ctx.fillRect(twX - 2.6 * sc, baseY - th - 3 * sc, 5.2 * sc, 3 * sc);
        ctx.fillStyle = `rgba(255, 228, 128, ${(0.85 * (1 - haze * 0.7)).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(twX, baseY - th + 1 * sc, 3.2 * sc, 0, TAU); ctx.fill();
      } else {
        ctx.strokeStyle = hz(92, 62, 34); ctx.lineWidth = Math.max(1, 1.4 * sc);
        ctx.beginPath(); ctx.moveTo(twX, baseY); ctx.lineTo(twX, baseY - 12 * sc); ctx.stroke();
        ctx.fillStyle = hz(214, 76, 52);
        ctx.fillRect(twX, baseY - 12 * sc, 5.5 * sc, 3 * sc);
      }
    }
    // Subtle rising chimney smoke wisp so ports stand out cleanly
    ctx.fillStyle = `rgba(245, 245, 245, ${(0.36 * (1 - haze)).toFixed(2)})`;
    const drift = Math.sin(state.time * 1.4 + p.x) * 2.5 * sc;
    ctx.beginPath();
    ctx.arc(sx + drift, baseY - 14 * sc, 2.5 * sc, 0, TAU);
    ctx.arc(sx + drift * 1.6 + 2 * sc, baseY - 19 * sc, 3.4 * sc, 0, TAU);
    ctx.fill();
  }

  // Ships on the horizon (size & distance dependent, occluded by islands)
  const visibleShips = [];
  for (const s of ships) {
    if (s === player || s.dead) continue;
    const k = KIND[s.kind];
    const maxD = shipRangeBase * (k.len / 21);
    const d = Math.hypot(s.x - player.x, s.y - player.y);
    if (d > maxD || d < 40) continue;
    const b = Math.atan2(s.y - player.y, s.x - player.x);
    const da = angDiff(state.spyAngle, b);
    if (Math.abs(da) > FOV * 0.54) continue;
    const col = clamp(Math.floor(((da / FOV) + 0.5) * COLS), 0, COLS - 1);
    if (d > landDist[col] + 35) continue;
    visibleShips.push({ s, d, maxD, da, b, k });
  }
  visibleShips.sort((a, b) => b.d - a.d);

  for (const it of visibleShips) {
    const { s, d, maxD, da, b, k } = it;
    const sx = cx + (da / (FOV * 0.5)) * R;
    const sy = hy + R * 0.62 * (170 / (d + 170));
    const sc = (k.len / 21) * clamp(620 / (d + 190), 0.14, 2.3);
    const aspect = 0.42 + 0.58 * Math.abs(Math.sin(angDiff(b, s.a)));
    const haze = clamp(Math.pow(d / maxD, 0.9) * 0.82, 0.05, 0.84);
    const col = SPY_COL[s.kind] || SPY_COL.trader;
    const hullCol = mixRGB(col.hull[0], col.hull[1], col.hull[2], 165, 188, 202, haze);
    const sailCol = mixRGB(col.sail[0], col.sail[1], col.sail[2], 195, 212, 222, haze);

    const hw = 18 * sc * aspect, hh = 5.5 * sc;
    // Hull silhouette
    ctx.fillStyle = hullCol;
    ctx.beginPath();
    ctx.moveTo(sx - hw, sy - hh);
    ctx.lineTo(sx + hw, sy - hh);
    ctx.lineTo(sx + hw * 0.72, sy + 1);
    ctx.lineTo(sx - hw * 0.72, sy + 1);
    ctx.closePath();
    ctx.fill();

    // Masts & sails (wardens have 3 masts, others 2)
    const masts = s.kind === 'warden' ? [-0.52, 0, 0.5] : [-0.34, 0.34];
    const sailFull = 0.35 + 0.65 * Math.max(0.15, s.sailNow);
    ctx.strokeStyle = hullCol;
    ctx.lineWidth = Math.max(1, 1.5 * sc);
    for (let mi = 0; mi < masts.length; mi++) {
      const mx = sx + masts[mi] * hw * 1.1;
      const mh = (mi === 1 && masts.length === 3 ? 25 : 21) * sc;
      ctx.beginPath(); ctx.moveTo(mx, sy - hh); ctx.lineTo(mx, sy - hh - mh); ctx.stroke();
      const sw = (7.5 * sc * aspect) * sailFull;
      const sh = mh * 0.66 * sailFull;
      ctx.fillStyle = sailCol;
      ctx.beginPath();
      ctx.moveTo(mx - sw * 0.5, sy - hh - mh * 0.88);
      ctx.quadraticCurveTo(mx + sw * 0.9, sy - hh - mh * 0.55, mx - sw * 0.4, sy - hh - mh * 0.88 + sh);
      ctx.lineTo(mx - sw * 0.9, sy - hh - mh * 0.88 + sh * 0.92);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Horizon atmospheric sheen & subtle optical reticle
  if (state.playerStorm > 0.08) {
    ctx.strokeStyle = `rgba(195, 222, 240, ${(state.playerStorm * 0.48).toFixed(2)})`;
    ctx.lineWidth = 0.85;
    const drops = Math.floor(85 + state.playerStorm * 185);
    ctx.beginPath();
    for (let i = 0; i < drops; i++) {
      const rx = cx - R + ((h2(i, 11) * R * 2 + state.time * 310) % (R * 2));
      const ry = cy - R + ((h2(i, 29) * R * 2 + state.time * 760) % (R * 2));
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 3.5, ry + 8);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(20, 28, 34, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - R * 0.85, hy); ctx.lineTo(cx - R * 0.22, hy);
  ctx.moveTo(cx + R * 0.22, hy); ctx.lineTo(cx + R * 0.85, hy);
  ctx.stroke();

  // Compass bearing tape along the top of the spyglass lens
  const tapeY = cy - R + 34;
  ctx.fillStyle = 'rgba(15, 22, 30, 0.52)';
  ctx.fillRect(cx - R, cy - R, R * 2, 52);
  const CARD = [[0, 'E'], [Math.PI / 4, 'SE'], [Math.PI / 2, 'S'], [3 * Math.PI / 4, 'SW'], [Math.PI, 'W'], [-3 * Math.PI / 4, 'NW'], [-Math.PI / 2, 'N'], [-Math.PI / 4, 'NE']];
  ctx.textAlign = 'center';
  for (const [a, lbl] of CARD) {
    const da = angDiff(state.spyAngle, a);
    if (Math.abs(da) > FOV * 0.55) continue;
    const tx = cx + (da / (FOV * 0.5)) * R;
    ctx.fillStyle = lbl.length === 1 ? '#ffd76a' : '#e6dcc2';
    ctx.font = lbl.length === 1 ? 'bold 14px Georgia' : '11px Georgia';
    ctx.fillText(lbl, tx, tapeY);
    ctx.strokeStyle = 'rgba(244,234,210,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tx, tapeY + 5); ctx.lineTo(tx, tapeY + 13); ctx.stroke();
  }
  // Ship bow heading indicator on the tape (or edge arrow if outside FOV)
  const bowDa = angDiff(state.spyAngle, player.a);
  ctx.fillStyle = '#7be3ff'; ctx.font = 'bold 11px Georgia';
  if (Math.abs(bowDa) <= FOV * 0.46) {
    const bx = cx + (bowDa / (FOV * 0.5)) * R;
    ctx.textAlign = 'center';
    ctx.fillText('▲ BOW', bx, tapeY + 25);
  } else {
    const side = bowDa < 0 ? -1 : 1;
    ctx.textAlign = side < 0 ? 'left' : 'right';
    ctx.fillText(side < 0 ? '◀ BOW' : 'BOW ▶', cx + side * (R * 0.62), tapeY + 25);
  }
  ctx.textAlign = 'center';
  // Center sighting notch
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.moveTo(cx, tapeY + 14); ctx.lineTo(cx - 5, tapeY + 21); ctx.lineTo(cx + 5, tapeY + 21); ctx.closePath(); ctx.fill();

  // Bearing & relative-to-ship readout at bottom inside lens
  const deg = Math.round((((state.spyAngle + Math.PI / 2) % TAU + TAU) % TAU) * 180 / Math.PI) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const card = dirs[Math.round(deg / 45) % 8];
  const relDeg = Math.round(angDiff(player.a, state.spyAngle) * 180 / Math.PI);
  const relAbs = Math.abs(relDeg);
  const relTxt = relAbs <= 10 ? 'Dead Ahead' : relAbs >= 170 ? 'Astern' : `${relDeg > 0 ? 'Starboard' : 'Port'} ${relAbs}°`;
  ctx.fillStyle = 'rgba(15, 22, 30, 0.62)';
  ctx.fillRect(cx - 125, cy + R - 46, 250, 26);
  ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 13px Georgia';
  ctx.fillText(`${card} (${String(deg).padStart(3, '0')}°)  ·  ${relTxt}`, cx, cy + R - 28);

  // Subtle glass reflection & inner shadow
  const vig = ctx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.restore();

  // Brass spyglass bezel
  ctx.strokeStyle = '#3a2712'; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.arc(cx, cy, R + 5, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#b98d46'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#ebd08a'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, R + 1, 0, TAU); ctx.stroke();

  // Top-down brass orientation dial (shows ship heading + spyglass sight cone)
  const dr = 58;
  const dx = Math.min(W - dr - 24, cx + R + dr + 34);
  const dy = Math.min(H - dr - 24, cy + R - dr + 6);
  ctx.save();
  ctx.translate(dx, dy);
  ctx.fillStyle = 'rgba(16, 24, 34, 0.88)';
  ctx.beginPath(); ctx.arc(0, 0, dr, 0, TAU); ctx.fill();
  // Spyglass sight cone
  ctx.fillStyle = 'rgba(255, 215, 106, 0.28)';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, dr - 4, state.spyAngle - FOV / 2, state.spyAngle + FOV / 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.85)'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(Math.cos(state.spyAngle - FOV / 2) * (dr - 4), Math.sin(state.spyAngle - FOV / 2) * (dr - 4));
  ctx.moveTo(0, 0); ctx.lineTo(Math.cos(state.spyAngle + FOV / 2) * (dr - 4), Math.sin(state.spyAngle + FOV / 2) * (dr - 4));
  ctx.stroke();
  // Center sightline
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(state.spyAngle) * (dr - 6), Math.sin(state.spyAngle) * (dr - 6)); ctx.stroke();
  ctx.setLineDash([]);
  // Ship silhouette in the center rotated to player.a
  ctx.save(); ctx.rotate(player.a);
  ctx.fillStyle = '#d9b98b'; ctx.strokeStyle = '#1c1208'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(15, 0); ctx.quadraticCurveTo(3, -6.5, -13, -4.5); ctx.lineTo(-13, 4.5); ctx.quadraticCurveTo(3, 6.5, 15, 0); ctx.fill(); ctx.stroke();
  // Bright bow pointer
  ctx.fillStyle = '#7be3ff';
  ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(15, -3.5); ctx.lineTo(15, 3.5); ctx.closePath(); ctx.fill();
  ctx.restore();
  // Brass rim + N/E/S/W labels
  ctx.strokeStyle = '#b98d46'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, dr, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#f4ead2'; ctx.font = 'bold 11px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd76a'; ctx.fillText('N', 0, -dr + 10);
  ctx.fillStyle = '#e6dcc2'; ctx.fillText('S', 0, dr - 10); ctx.fillText('E', dr - 10, 0); ctx.fillText('W', -dr + 10, 0);
  ctx.textBaseline = 'alphabetic';
  ctx.restore();

  // Caption below lens
  ctx.fillStyle = '#f4ead2'; ctx.font = '14px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('Spyglass  ·  A / D pan horizon  ·  N lower glass', cx, cy + R + 32);
}
