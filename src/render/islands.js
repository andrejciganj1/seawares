import { TAU } from '../config.js';
import { clamp } from '../util.js';
import { h2, vnoise } from '../random.js';
import { state } from '../state.js';
import { sampleHf } from '../world/terrain.js';
import { ctx } from './canvas.js';
import { treeSprites, palmSpr, pineSpr, cragSpr, bushSpr, houseSprs, mineSpr } from './sprites.js';

/** Generator: yields every few rows so the work can be spread over several frames. */
export function* paintIslandTerrain(is) {
  const step = 2; // 4x sharper than RES=8 (2 world px per texel)
  const R = is.r * 1.28, x0 = is.x - R, y0 = is.y - R;
  const sz = Math.ceil((R * 2) / step);
  const tc = document.createElement('canvas');
  tc.width = tc.height = sz;
  const g = tc.getContext('2d');
  const img = g.createImageData(sz, sz), px = img.data;
  const lerp = (a, b, t) => a + (b - a) * t;
  for (let py = 0; py < sz; py++) {
    if (py % 8 === 7) yield;
    const wy = y0 + py * step;
    for (let px_ = 0; px_ < sz; px_++) {
      const wx = x0 + px_ * step;
      const o = (py * sz + px_) * 4;
      const hBase = sampleHf(wx, wy);
      if (hBase <= -0.26) continue;
      // High-frequency coastal & painterly brush detail
      const fine = (vnoise(wx / 24, wy / 24) - 0.5) * 0.026;
      const h = hBase + fine;
      if (h <= -0.26) continue;
      const brush = (vnoise(wx / 14 + wy / 36, wy / 16 - wx / 40) - 0.5) * 20
                  + (vnoise(wx / 44, wy / 44) - 0.5) * 14
                  + (h2(px_, py) - 0.5) * 8;
      let r, gr, b;
      if (h > 0.18) {
        const hL = sampleHf(wx - 4, wy), hR = sampleHf(wx + 4, wy);
        const hU = sampleHf(wx, wy - 4), hD = sampleHf(wx, wy + 4);
        const shade = clamp((hL - hR + hU - hD) * 5.2, -0.38, 0.38);
        const steep = Math.hypot(hR - hL, hD - hU);
        const hm = h + brush * 0.00075;
        if (h < 0.192) {
          const t = (h - 0.18) / 0.012;
          r = lerp(156, 226, t); gr = lerp(134, 198, t); b = lerp(96, 140, t);
        } else if (hm < 0.225) {
          const t = clamp((hm - 0.192) / 0.033, 0, 1);
          r = lerp(226, 238, t); gr = lerp(198, 212, t); b = lerp(140, 154, t);
        } else if (hm < 0.285) {
          const t = (hm - 0.225) / 0.06;
          r = lerp(234, 142, t); gr = lerp(208, 166, t); b = lerp(148, 86, t);
        } else if (hm < 0.54) {
          const t = (hm - 0.285) / 0.255;
          r = lerp(142, 58, t); gr = lerp(166, 110, t); b = lerp(86, 60, t);
        } else if (hm < 0.78) {
          const t = (hm - 0.54) / 0.24, t2 = t * t;
          r = lerp(58, 152, t2); gr = lerp(110, 134, t2); b = lerp(60, 108, t2);
        } else {
          const t = clamp((hm - 0.78) / 0.3, 0, 1);
          r = lerp(152, 204, t); gr = lerp(134, 184, t); b = lerp(108, 152, t);
        }
        if (h > 0.30 && steep > 0.05) {
          const st = clamp((steep - 0.05) * 16, 0, 0.78);
          r = lerp(r, 140, st); gr = lerp(gr, 122, st); b = lerp(b, 98, st);
        }
        const light = 1 + shade;
        r = r * light + (shade > 0 ? shade * 38 : shade * 14) + brush * 0.7;
        gr = gr * light + (shade > 0 ? shade * 22 : shade * 6) + brush * 0.62;
        b = b * light + (shade > 0 ? -shade * 8 : -shade * 22) + brush * 0.45;
        px[o] = clamp(r, 0, 255); px[o + 1] = clamp(gr, 0, 255); px[o + 2] = clamp(b, 0, 255); px[o + 3] = 255;
      } else if (h > 0.154) {
        const t = (h - 0.154) / 0.026;
        const foam = clamp(0.3 + 0.7 * vnoise(wx / 10, wy / 10), 0, 1);
        r = lerp(74, 244, t * foam); gr = lerp(162, 238, t * foam); b = lerp(166, 220, t * foam);
        px[o] = clamp(r, 0, 255); px[o + 1] = clamp(gr, 0, 255); px[o + 2] = clamp(b, 0, 255); px[o + 3] = 255;
      } else {
        const t = clamp((h + 0.26) / 0.414, 0, 1), t2 = t * t;
        r = lerp(24, 88, t2) + brush * 0.25;
        gr = lerp(84, 174, t) + brush * 0.25;
        b = lerp(116, 172, Math.sqrt(t)) + brush * 0.2;
        const alpha = Math.round(clamp(Math.pow((h + 0.26) / 0.32, 1.15), 0, 1) * 255);
        px[o] = clamp(r, 0, 255); px[o + 1] = clamp(gr, 0, 255); px[o + 2] = clamp(b, 0, 255); px[o + 3] = alpha;
      }
    }
  }
  g.putImageData(img, 0, 0);
  is.terrain = { canvas: tc, x: x0, y: y0, size: sz * step };
}

export function bakeIslandFoliage(is) {
  const sc = 1.35, pad = 32, R = is.r * 1.25 + pad;
  const sz = Math.ceil(R * 2 * sc);
  const fc = document.createElement('canvas');
  fc.width = fc.height = sz;
  const g = fc.getContext('2d');
  const x0 = is.x - R, y0 = is.y - R;
  is.reefs = [];
  for (const d of is.details) {
    if (d.type === 'reef') { is.reefs.push(d); continue; }
    const dx = (d.x - x0) * sc, dy = (d.y - y0) * sc;
    let spr, mul;
    if (d.type === 'tree') { spr = treeSprites[Math.floor(d.v * 3) % 3]; mul = 2.8; }
    else if (d.type === 'palm') { spr = palmSpr; mul = 2.9; }
    else if (d.type === 'pine') { spr = pineSpr; mul = 2.6; }
    else if (d.type === 'crag') { spr = cragSpr; mul = 2.5; }
    else { spr = bushSpr; mul = 2.8; }
    const s = d.s * mul * sc;
    g.drawImage(spr, dx - s * 0.5, dy - s * 0.5, s, s);
  }
  is.foliage = { canvas: fc, x: x0, y: y0, size: R * 2 };
}

export function drawReef(d) {
  const { x, y, s } = d;
  const surf = 0.5 + 0.5 * Math.sin(state.time * 2.2 + x * 0.05);
  ctx.strokeStyle = `rgba(235, 250, 255, ${(0.22 + surf * 0.26).toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, s + 2.5 + surf * 3.5, 0, TAU); ctx.stroke();
  ctx.drawImage(cragSpr, x - s * 1.1, y - s * 1.1, s * 2.2, s * 2.2);
}

export function drawLandmark(lm) {
  ctx.save();
  ctx.translate(lm.x, lm.y);
  if (lm.type === 'mine') {
    ctx.drawImage(mineSpr, -38, -38, 76, 76);
  } else if (lm.type === 'grain') {
    // Golden-hour wheat plots + painted stone windmill
    ctx.rotate(lm.ang);
    ctx.fillStyle = '#e0ba58'; ctx.strokeStyle = '#a3802e'; ctx.lineWidth = 1.1;
    ctx.fillRect(-26, -16, 24, 15); ctx.strokeRect(-26, -16, 24, 15);
    ctx.fillRect(2, -12, 24, 16); ctx.strokeRect(2, -12, 24, 16);
    ctx.fillRect(-16, 3, 28, 14); ctx.strokeRect(-16, 3, 28, 14);
    ctx.strokeStyle = 'rgba(176,132,38,0.55)'; ctx.lineWidth = 1;
    for (let y = -12; y <= 14; y += 4) { ctx.beginPath(); ctx.moveTo(-24, y); ctx.lineTo(24, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(14, 20, 28, 0.34)'; ctx.beginPath(); ctx.arc(3, 2, 6.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f2e4c6'; ctx.strokeStyle = '#634424'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, -1, 6, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b84b30'; ctx.beginPath(); ctx.arc(0, -1, 2.5, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(0, -1); ctx.rotate(state.time * 1.1);
    ctx.strokeStyle = '#634220'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.moveTo(0, -11); ctx.lineTo(0, 11); ctx.stroke();
    ctx.restore();
  } else if (lm.type === 'plantation') {
    // Lush sunlit terraced spice/tea rows + painted terracotta drying house
    ctx.rotate(lm.ang);
    ctx.fillStyle = '#5c9142'; ctx.strokeStyle = '#335e28'; ctx.lineWidth = 1;
    ctx.fillRect(-24, -15, 48, 30); ctx.strokeRect(-24, -15, 48, 30);
    ctx.strokeStyle = '#386b2c'; ctx.lineWidth = 2.2;
    for (let y = -11; y <= 11; y += 5) { ctx.beginPath(); ctx.moveTo(-21, y); ctx.lineTo(21, y); ctx.stroke(); }
    ctx.drawImage(houseSprs[0], -12, -12, 24, 24);
  } else if (lm.type === 'lumber') {
    // Warm timber clearing + stacked logs + painted sawmill shed
    ctx.rotate(lm.ang);
    ctx.fillStyle = '#9e7c4c'; ctx.fillRect(-22, -14, 44, 28);
    ctx.fillStyle = '#734824'; ctx.strokeStyle = '#3d2410'; ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) { ctx.fillRect(-18, -10 + i * 4.5, 16, 3.5); ctx.strokeRect(-18, -10 + i * 4.5, 16, 3.5); }
    ctx.drawImage(houseSprs[2], -2, -14, 26, 26);
  } else if (lm.type === 'salt') {
    // Warm-lit coastal salt evaporation pans
    ctx.rotate(lm.ang);
    const cols = ['#f5f2e6', '#d6eae4', '#f7f4e8', '#dfeee8'];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
      ctx.fillStyle = cols[r * 2 + c]; ctx.strokeStyle = '#998664'; ctx.lineWidth = 1.4;
      ctx.fillRect(-20 + c * 21, -13 + r * 14, 19, 12);
      ctx.strokeRect(-20 + c * 21, -13 + r * 14, 19, 12);
    }
  } else if (lm.type === 'pearls') {
    // Moored pearl-diver skiffs & floating marker buoys in turquoise shallows
    for (let i = 0; i < 3; i++) {
      const a = lm.ang + i * 2.1, bx = Math.cos(a) * 18, by = Math.sin(a) * 18;
      const bob = Math.sin(state.time * 2.5 + i * 2) * 1.2;
      ctx.fillStyle = '#f5ecd4'; ctx.strokeStyle = '#5a3d20'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(bx, by + bob, 3.2, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#85522c'; ctx.strokeStyle = '#2b190a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 4, lm.ang, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
