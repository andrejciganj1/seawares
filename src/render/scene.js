import { TAU } from '../config.js';
import { h2 } from '../random.js';
import { ships, boats, balls, parts, crates, state, player, storms } from '../state.js';
import { islands, isLand } from '../world/terrain.js';
import { ports, NP } from '../world/ports.js';
import { zoom, ctx, W, H } from './canvas.js';
import { drawPeriodMap } from './chart.js';
import { readyIsland, tendIslands } from './islandCache.js';
import { drawReef, drawLandmark } from './islands.js';
import { oceanImg, streaks, drawWaves } from './ocean.js';
import { afloat } from '../sim/fishing.js';
import { drawShip, drawFisher } from './ships.js';
import { cloudSpr, stormSpr, puffSpr, flashSpr } from './sprites.js';
import { drawTownGround, drawTown, drawTownName } from './towns.js';
import { drawQuestsAtSea } from './questMarks.js';
import { drawSpyglass } from './spyglass.js';

let table = null;
function drawChartTable() {
  if (table?.width !== Math.ceil(W) || table?.height !== Math.ceil(H)) {
    table = document.createElement('canvas'); table.width = Math.ceil(W); table.height = Math.ceil(H);
    const g = table.getContext('2d');
    for (let y = 0, i = 0; y < H; y += 74, i++) { // oak planks of the captain's table
      const k = h2(i, 5) * 12;
      g.fillStyle = `rgb(${62 + k},${42 + k * 0.8},${27 + k * 0.6})`; g.fillRect(0, y, W, 74);
      for (let j = 0; j < 16; j++) { g.strokeStyle = `rgba(26,16,9,${0.1 + h2(i, j) * 0.14})`; g.beginPath(); const yy = y + 4 + h2(j, i + 40) * 66; g.moveTo(0, yy); g.bezierCurveTo(W * 0.3, yy + 5, W * 0.6, yy - 6, W, yy + 2); g.stroke(); }
      g.fillStyle = 'rgba(14,8,4,0.65)'; g.fillRect(0, y, W, 2);
    }
  }
  ctx.drawImage(table, 0, 0, W, H);
  const size = Math.min(W, H) - 40;
  drawPeriodMap((W - size) / 2, (H - size) / 2, size);
}

export function render() {
  const vx0 = player.x - W / 2 / zoom, vy0 = player.y - H / 2 / zoom, vw = W / zoom, vh = H / zoom;
  tendIslands(vx0, vy0, vw, vh);
  if (state.showMap) return drawChartTable(); // the chart and spyglass fill the view, so there is no need to paint the sea behind them
  if (state.spyglass) { ctx.fillStyle = '#12242e'; ctx.fillRect(0, 0, W, H); drawSpyglass(); return; }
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

  // country tracks to mines and farms, then each town's fields and streets
  for (const p of ports) {
    if (!vis(p.island, p.island.r + 160)) continue;
    for (const lm of p.landmarks) {
      if (lm.type === 'pearls') continue;
      const mx = (p.x + lm.x) * 0.5 + Math.sin(lm.ang) * 26, my = (p.y + lm.y) * 0.5 + Math.cos(lm.ang) * 26, w = 2.4 + p.town.dev * 0.025;
      ctx.lineCap = 'round';
      for (const [lw, col] of [[w + 1.8, 'rgba(74, 52, 32, 0.42)'], [w, '#cbb07e']]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(mx, my, lm.x, lm.y); ctx.stroke();
      }
    }
    drawTownGround(p);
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
  for (let i = 0; i < NP; i++) if (vis(ports[i], 420)) drawTown(ports[i], i);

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

  for (const b of boats) if (vis(b, 40) && afloat(b)) drawFisher(b);
  for (const s of ships) if (!s.dead && vis(s, 80)) drawShip(s);
  for (let i = 0; i < NP; i++) if (vis(ports[i], 420)) drawTownName(ports[i], i);
  drawQuestsAtSea(vis);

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
  if (state.stormDark > 0.01) {
    ctx.fillStyle = `rgba(6, 12, 22, ${(state.stormDark * 0.62).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (state.lightningA > 0.01) {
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
}
