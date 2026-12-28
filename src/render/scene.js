import { TAU, HARBOUR_R } from '../config.js';
import { h2 } from '../random.js';
import { ships, balls, parts, crates, state, player, storms } from '../state.js';
import { islands, isLand } from '../world/terrain.js';
import { ports, NP } from '../world/ports.js';
import { zoom, ctx, W, H } from './canvas.js';
import { drawPeriodMap } from './chart.js';
import { readyIsland, tendIslands } from './islandCache.js';
import { drawReef, drawLandmark } from './islands.js';
import { oceanImg, streaks, drawWaves } from './ocean.js';
import { drawShip } from './ships.js';
import { cloudSpr, stormSpr, puffSpr, flashSpr, lanternSpr, beamSpr, houseSprs, pirateHouseSprs } from './sprites.js';
import { drawSpyglass } from './spyglass.js';

export function render() {
  const vx0 = player.x - W / 2 / zoom, vy0 = player.y - H / 2 / zoom, vw = W / zoom, vh = H / zoom;
  tendIslands(vx0, vy0, vw, vh);
  if (!oceanImg) { ctx.fillStyle = '#163f5b'; ctx.fillRect(0, 0, W, H); }
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-player.x, -player.y);

  // Seamless painted watercolor-and-oil ocean tile via direct GPU drawImage quads
  if (oceanImg) {
    const ts = 512;
    const ox = ((Math.cos(state.windA) * state.time * 4) % ts + ts) % ts;
    const oy = ((Math.sin(state.windA) * state.time * 4) % ts + ts) % ts;
    const xStart = Math.floor((vx0 - ox) / ts) * ts + ox;
    const yStart = Math.floor((vy0 - oy) / ts) * ts + oy;
    for (let ty = yStart; ty < vy0 + vh; ty += ts) {
      for (let tx = xStart; tx < vx0 + vw; tx += ts) {
        ctx.drawImage(oceanImg, tx, ty, ts, ts);
      }
    }
  }

  const vis = (o, m) => o.x > vx0 - m && o.x < vx0 + vw + m && o.y > vy0 - m && o.y < vy0 + vh + m;

  // terrain (4x sharper lazily-baked per-island painterly terrain — see islandCache.js)
  for (const is of islands) {
    const R = is.r * 1.28;
    if (!vis(is, R + 16)) continue;
    readyIsland(is);
    ctx.drawImage(is.terrain.canvas, is.terrain.x, is.terrain.y, is.terrain.size, is.terrain.size);
  }

  // animated ocean waves & storm whitecaps
  drawWaves(vx0, vy0, vw, vh);

  // sea current streaks
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (const st of streaks) {
    if (st.pts.length < 4 || isLand(st.x, st.y)) continue;
    const a = Math.sin((st.life / st.max) * Math.PI) * 0.22;
    ctx.strokeStyle = `rgba(205,238,255,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(st.pts[0], st.pts[1]);
    for (let i = 2; i < st.pts.length; i += 2) ctx.lineTo(st.pts[i], st.pts[i + 1]);
    ctx.stroke();
  }

  // island trails, high-res world-space trees/palms/reefs/crags, and resource landmarks
  for (const p of ports) {
    if (!vis(p.island, p.island.r + 160)) continue;
    // Soft organic dusty footpaths connecting port to its inland landmarks
    for (const lm of p.landmarks) {
      if (lm.type === 'pearls') continue;
      const mx = (p.x + lm.x) * 0.5 + Math.sin(lm.ang) * 26;
      const my = (p.y + lm.y) * 0.5 + Math.cos(lm.ang) * 26;
      ctx.strokeStyle = 'rgba(132, 106, 72, 0.32)'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(mx, my, lm.x, lm.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(216, 192, 146, 0.56)'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(mx, my, lm.x, lm.y); ctx.stroke();
    }
  }
  for (const is of islands) {
    if (!vis(is, is.r * 1.3 + 40)) continue;
    readyIsland(is);
    ctx.drawImage(is.foliage.canvas, is.foliage.x, is.foliage.y, is.foliage.size, is.foliage.size);
    for (const d of is.reefs) if (vis(d, 30)) drawReef(d);
  }
  for (const p of ports) {
    if (!vis(p.island, p.island.r + 120)) continue;
    for (const lm of p.landmarks) if (vis(lm, 60)) drawLandmark(lm);
  }

  // ports
  ctx.textAlign = 'center';
  for (let i = 0; i < NP; i++) {
    const p = ports[i];
    if (!vis({ x: p.dx, y: p.dy }, 400)) continue;
    ctx.strokeStyle = p.pirate ? 'rgba(220,70,50,0.24)' : 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2; ctx.setLineDash([10, 12]);
    ctx.beginPath(); ctx.arc(p.dx, p.dy, HARBOUR_R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    // Finely-proportioned painted cobblestone quay + square-planked timber jetty & T-berth
    const rawLen = Math.hypot(p.dx - p.x, p.dy - p.y) || 1;
    const ux = (p.dx - p.x) / rawLen, uy = (p.dy - p.y) / rawLen;
    const pAng = Math.atan2(uy, ux);
    const jLen = Math.min(rawLen * 0.65, 34 + p.size * 10);
    const jW = p.pirate ? 6.5 : 7 + p.size * 1.1;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(pAng);
    if (!p.pirate) {
      // Warm cobblestone harbour apron hugging the shoreline
      const qW = 14 + p.size * 5;
      ctx.fillStyle = 'rgba(14, 22, 32, 0.28)';
      ctx.beginPath(); ctx.roundRect(-7, -qW + 2, 15, qW * 2, 3); ctx.fill();
      ctx.fillStyle = '#d4c3a1';
      ctx.beginPath(); ctx.roundRect(-9, -qW, 15, qW * 2, 3); ctx.fill();
      // Subtle stone-block paving joints
      ctx.strokeStyle = 'rgba(110, 92, 66, 0.35)'; ctx.lineWidth = 0.8;
      ctx.strokeRect(-8.5, -qW + 0.5, 14, qW * 2 - 1);
      ctx.beginPath();
      for (let y = -qW + 6; y < qW - 3; y += 6) { ctx.moveTo(-8, y); ctx.lineTo(5, y); }
      ctx.moveTo(-2, -qW + 1); ctx.lineTo(-2, qW - 1);
      ctx.stroke();
      // Tiny cargo crates & barrel on quay
      ctx.fillStyle = '#9c6b3b'; ctx.fillRect(-5, -qW + 4, 4.5, 4.5);
      ctx.fillStyle = '#b58048'; ctx.fillRect(-4, -qW + 9.5, 3.8, 3.8);
      ctx.fillStyle = '#734824'; ctx.beginPath(); ctx.arc(-2, qW - 6, 2.3, 0, TAU); ctx.fill();
    }
    // Soft water drop shadow under timber jetty
    ctx.fillStyle = 'rgba(10, 22, 34, 0.32)';
    ctx.fillRect(4, -jW / 2 + 2.5, jLen + 1, jW);
    if (!p.pirate && p.size >= 2) {
      const tHalf = 10 + p.size * 4;
      ctx.fillRect(jLen - 7, -tHalf + 2.5, 8.5, tHalf * 2);
    }
    // Timber deck planks (crisp square ends)
    ctx.fillStyle = p.pirate ? '#694728' : '#966b3e';
    ctx.fillRect(3, -jW / 2, jLen, jW);
    ctx.fillStyle = p.pirate ? '#7c5634' : '#ab7d4c';
    ctx.fillRect(3, -jW / 2, jLen, jW * 0.45);
    // Plank cross-seams
    ctx.strokeStyle = 'rgba(42, 24, 10, 0.42)'; ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let x = 7; x < jLen; x += 4.2) { ctx.moveTo(x, -jW / 2); ctx.lineTo(x, jW / 2); }
    ctx.stroke();
    // Side stringer rails & mooring bollards
    ctx.strokeStyle = 'rgba(54, 32, 14, 0.55)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(3, -jW / 2); ctx.lineTo(3 + jLen, -jW / 2);
    ctx.moveTo(3, jW / 2); ctx.lineTo(3 + jLen, jW / 2);
    ctx.stroke();
    // T-head berth at end for Town / Major Ports
    if (!p.pirate && p.size >= 2) {
      const tHalf = 10 + p.size * 4;
      ctx.fillStyle = '#966b3e'; ctx.fillRect(jLen - 8, -tHalf, 8, tHalf * 2);
      ctx.fillStyle = '#ab7d4c'; ctx.fillRect(jLen - 8, -tHalf, 4, tHalf * 2);
      ctx.strokeStyle = 'rgba(42, 24, 10, 0.42)'; ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let y = -tHalf + 4; y < tHalf; y += 4.2) { ctx.moveTo(jLen - 8, y); ctx.lineTo(jLen, y); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(54, 32, 14, 0.55)'; ctx.strokeRect(jLen - 8, -tHalf, 8, tHalf * 2);
      // Corner pilings / bollards on T-head
      ctx.fillStyle = '#3d2410';
      for (const py_ of [-tHalf + 1.5, tHalf - 1.5]) {
        ctx.beginPath(); ctx.arc(jLen - 1.5, py_, 1.5, 0, TAU); ctx.arc(jLen - 6.5, py_, 1.3, 0, TAU); ctx.fill();
      }
    }
    // Mooring pilings along main jetty
    ctx.fillStyle = '#3d2410';
    for (let x = 10; x < jLen - 6; x += 13) {
      ctx.beginPath(); ctx.arc(x, -jW / 2, 1.3, 0, TAU); ctx.arc(x, jW / 2, 1.3, 0, TAU); ctx.fill();
    }
    // Painted moored rowboat bobbing gently beside the jetty
    const bob = Math.sin(state.time * 2.4 + p.x) * 1.1;
    ctx.save();
    ctx.translate(jLen * 0.56, jW / 2 + 6.5 + bob);
    ctx.fillStyle = 'rgba(10, 22, 34, 0.28)';
    ctx.beginPath(); ctx.ellipse(1.5, 2, 7.5, 3.2, 0, 0, TAU); ctx.fill();
    // Hull with pointed bow & transom stern
    ctx.fillStyle = '#a36e3e'; ctx.strokeStyle = '#3b220e'; ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(7.5, 0); ctx.quadraticCurveTo(2, -3.4, -6.5, -2.5);
    ctx.lineTo(-6.5, 2.5); ctx.quadraticCurveTo(2, 3.4, 7.5, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Interior deck & wooden thwarts
    ctx.fillStyle = '#c49460';
    ctx.beginPath(); ctx.ellipse(0, 0, 4.6, 1.8, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#5c3818'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-1.5, -2.2); ctx.lineTo(-1.5, 2.2); ctx.moveTo(2, -1.9); ctx.lineTo(2, 1.9); ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Pre-painted terracotta / timber colonial houses with golden-hour shadows
    const hSet = p.pirate ? pirateHouseSprs : houseSprs;
    for (let hi = 0; hi < p.houses.length; hi++) {
      const h = p.houses[hi];
      const spr = hSet[hi % hSet.length];
      const sz = h.s * 1.72;
      ctx.drawImage(spr, p.x + h.x - sz * 0.48, p.y + h.y - sz * 0.48, sz, sz);
    }
    if (p.pirate) {
      const fl = 0.72 + Math.sin(state.time * 9 + p.x) * 0.28;
      ctx.globalAlpha = fl * 0.85;
      ctx.drawImage(lanternSpr, p.x - 18, p.y - 18, 36, 36);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#241c1c'; ctx.fillRect(p.x - 1, p.y - 22, 2, 22);
      ctx.fillStyle = '#b3261e'; ctx.fillRect(p.x + 1, p.y - 22, 12, 7);
    } else if (p.size >= 3) {
      // Major port stone lighthouse perched beside the quay (not blocking the pier)
      const lx = p.x - uy * 22 - ux * 4, ly = p.y + ux * 22 - uy * 4;
      const ba = state.time * 0.7 + i;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(ba);
      ctx.drawImage(beamSpr, 0, -24, 96, 48);
      ctx.restore();
      ctx.fillStyle = 'rgba(14, 20, 30, 0.36)'; ctx.beginPath(); ctx.ellipse(lx + 4, ly + 4.5, 8.5, 7, 0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#efe2c6'; ctx.strokeStyle = '#5a442a'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(lx, ly, 7.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b8422c'; ctx.beginPath(); ctx.arc(lx - 0.5, ly - 0.5, 3.8, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff2b0'; ctx.beginPath(); ctx.arc(lx - 0.8, ly - 0.8, 1.8, 0, TAU); ctx.fill();
    }
    ctx.font = `bold ${15 + p.size * 1.5}px Georgia`; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.fillStyle = i === state.nearPort ? '#ffd76a' : p.pirate ? '#ff8e7a' : '#fff';
    ctx.strokeText(p.name, p.x, p.y - 46 - p.size * 4); ctx.fillText(p.name, p.x, p.y - 46 - p.size * 4);
  }

  // Animated circling seagulls high above visible islands (quiet during heavy storms)
  if (state.playerStorm < 0.35) {
    ctx.strokeStyle = 'rgba(252, 250, 244, 0.82)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    for (const is of islands) {
      if (!vis(is, is.r + 80)) continue;
      for (const g of is.gulls) {
        const ga = g.a + state.time * g.sp;
        const gx = is.x + Math.cos(ga) * g.r, gy = is.y + Math.sin(ga) * g.r;
        if (!vis({ x: gx, y: gy }, 20)) continue;
        const flap = Math.sin(state.time * 7 + g.ph) * 2.4;
        ctx.save(); ctx.translate(gx, gy); ctx.rotate(ga + (g.sp > 0 ? Math.PI / 2 : -Math.PI / 2));
        ctx.beginPath(); ctx.moveTo(-4, -flap); ctx.quadraticCurveTo(0, -3, 0, 0); ctx.quadraticCurveTo(0, 3, -4, flap); ctx.stroke();
        ctx.restore();
      }
    }
  }

  // crates
  for (const c of crates) {
    if (!vis(c, 30)) continue;
    const bob = Math.sin(state.time * 3 + c.x) * 1.5;
    ctx.fillStyle = c.good === -1 ? '#ffd76a' : c.good === -2 ? '#4d555e' : '#a8743a'; ctx.strokeStyle = '#3a2a16'; ctx.lineWidth = 1.5;
    ctx.fillRect(c.x - 6, c.y - 6 + bob, 12, 12); ctx.strokeRect(c.x - 6, c.y - 6 + bob, 12, 12);
  }

  for (const s of ships) if (!s.dead && vis(s, 80)) drawShip(s);

  ctx.fillStyle = '#16181c';
  for (const b of balls) { ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, TAU); ctx.fill(); }
  for (const p of parts) {
    const t = p.life / p.max;
    ctx.fillStyle = `rgba(${p.col},${t * 0.8})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.6 - t), 0, TAU); ctx.fill();
  }

  // Drifting sunlit cloud shadows (sparse, pre-rendered sprite — zero gradient cost)
  {
    const cStep = 820, wx0 = Math.floor(vx0 / cStep) * cStep - cStep, wy0 = Math.floor(vy0 / cStep) * cStep - cStep;
    const dx = (Math.cos(state.windA) * state.time * 16) % cStep, dy = (Math.sin(state.windA) * state.time * 16) % cStep;
    for (let gy = wy0; gy <= vy0 + vh + cStep; gy += cStep) {
      for (let gx = wx0; gx <= vx0 + vw + cStep; gx += cStep) {
        const ix = Math.round(gx / cStep), iy = Math.round(gy / cStep);
        if (h2(ix + 11, iy + 23) < 0.62) continue;
        const cx_ = gx + dx + (h2(ix, iy) - 0.5) * 260;
        const cy_ = gy + dy + (h2(ix + 7, iy + 13) - 0.5) * 260;
        const cr = 140 + h2(ix * 3, iy * 5) * 140;
        ctx.drawImage(cloudSpr, cx_ - cr * 1.2, cy_ - cr * 0.8, cr * 2.4, cr * 1.6);
      }
    }
  }

  // storm cloud shadows over the sea (pre-rendered sprites — zero gradient cost)
  for (const st of storms) {
    if (!vis(st, st.r + 120)) continue;
    ctx.drawImage(stormSpr, st.x - st.r, st.y - st.r, st.r * 2, st.r * 2);
    for (let k = 0; k < 5; k++) {
      const a = st.phase + k * 1.256 + state.time * 0.09;
      const cr = st.r * (0.24 + (k % 2) * 0.25);
      const px_ = st.x + Math.cos(a) * cr, py_ = st.y + Math.sin(a) * cr, pr = st.r * 0.42;
      ctx.drawImage(puffSpr, px_ - pr, py_ - pr, pr * 2, pr * 2);
    }
    if (st.flash > 0.15) {
      const fr = st.r * 0.55;
      ctx.globalAlpha = st.flash;
      ctx.drawImage(flashSpr, st.x - fr, st.y - fr, fr * 2, fr * 2);
      ctx.globalAlpha = 1;
    }
    // Dense, fine rain localized strictly inside this storm's area
    const rx0 = Math.max(vx0 - 20, st.x - st.r), rx1 = Math.min(vx0 + vw + 20, st.x + st.r);
    const ry0 = Math.max(vy0 - 20, st.y - st.r), ry1 = Math.min(vy0 + vh + 20, st.y + st.r);
    const rw = rx1 - rx0, rh = ry1 - ry0;
    if (rw > 0 && rh > 0) {
      const dx = Math.cos(state.windA) * 6, dy = Math.sin(state.windA) * 6 + 5;
      const r2 = (st.r * 0.96) * (st.r * 0.96);
      const count = Math.min(480, Math.floor((rw * rh) / 2200));
      ctx.strokeStyle = 'rgba(205, 232, 248, 0.42)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const x = rx0 + (((h2(i, 71) * rw + state.time * dx * 36) % rw) + rw) % rw;
        const y = ry0 + (((h2(i, 83) * rh + state.time * dy * 36) % rh) + rh) % rh;
        const ox = x - st.x, oy = y - st.y;
        if (ox * ox + oy * oy <= r2) { ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); }
      }
      ctx.stroke();
    }
  }
  ctx.restore();

  // screen-space storm gloom (approaching & inside) & lightning flash
  if (state.stormDark > 0.01 && !state.spyglass && !state.showMap) {
    ctx.fillStyle = `rgba(6, 12, 22, ${(state.stormDark * 0.62).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (state.lightningA > 0.01 && !state.showMap) {
    ctx.fillStyle = `rgba(225, 240, 255, ${(state.lightningA * 0.48).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }

  // wind compass
  const cx = W - 60, cy = 60;
  ctx.fillStyle = 'rgba(20,30,40,0.72)'; ctx.beginPath(); ctx.arc(cx, cy, 40, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(244,234,210,0.4)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(state.windA);
  ctx.fillStyle = '#f4ead2'; ctx.beginPath(); ctx.moveTo(28, 0); ctx.lineTo(8, -9); ctx.lineTo(8, -3); ctx.lineTo(-26, -3); ctx.lineTo(-26, 3); ctx.lineTo(8, 3); ctx.lineTo(8, 9); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#f4ead2'; ctx.font = '12px Georgia'; ctx.textAlign = 'center'; ctx.fillText('Wind', cx, cy + 56);

  // overlays: stylized period chart (M) or 2D horizon spyglass (N)
  if (state.showMap) {
    ctx.fillStyle = 'rgba(12, 16, 20, 0.78)'; ctx.fillRect(0, 0, W, H);
    const size = Math.min(W, H) - 56;
    drawPeriodMap((W - size) / 2, (H - size) / 2, size);
  } else if (state.spyglass) {
    drawSpyglass();
  }

}
