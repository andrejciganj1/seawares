import { TAU } from '../config.js';
import { clamp } from '../util.js';
import { h2, vnoise } from '../random.js';
import { state } from '../state.js';
import { sampleHf } from '../world/terrain.js';
import { ctx } from './canvas.js';
import { treeSprites, palmSpr, pineSpr, cragSpr, bushSpr, mineSpr } from './sprites.js';
import { drawSprite } from './models.js';
import { ground, water, mix, INK } from './style.js';

const SHORE = 0.18;

/** Generator: yields every few rows so the work can be spread over several frames. */
export function* paintIslandTerrain(is) {
  const step = 2; // 4x sharper than RES=8 (2 world px per texel)
  const R = is.r * 1.28, x0 = is.x - R, y0 = is.y - R;
  const sz = Math.ceil((R * 2) / step);
  const tc = document.createElement('canvas');
  tc.width = tc.height = sz;
  const g = tc.getContext('2d');
  const img = g.createImageData(sz, sz), px = img.data;
  for (let py = 0; py < sz; py++) {
    if (py % 8 === 7) yield;
    const wy = y0 + py * step;
    for (let px_ = 0; px_ < sz; px_++) {
      const wx = x0 + px_ * step, o = (py * sz + px_) * 4;
      // Averaging a small neighbourhood rounds off the steps of the coarse height map
      const hL = sampleHf(wx - 7, wy), hR = sampleHf(wx + 7, wy), hU = sampleHf(wx, wy - 7), hD = sampleHf(wx, wy + 7);
      const h = (hL + hR + hU + hD) / 4;
      if (h <= -0.26) continue;
      const grain = (h2(px_, py) - 0.5) * 7, wash = vnoise(wx / 70, wy / 70) - 0.5, dab = vnoise(wx / 17, wy / 15) - 0.5;
      let c, alpha = 255;
      if (h > SHORE) {
        c = ground(h + wash * 0.05 + dab * 0.022);
        const shade = clamp((hL - hR) * 2.6 + (hU - hD) * 1.4, -0.24, 0.24), k = 1 + shade;
        c = [c[0] * k + wash * 16 + dab * 9 + grain + shade * 16, c[1] * k + wash * 14 + dab * 9 + grain, c[2] * (1 + shade * 0.7) + wash * 6 + grain - shade * 14];
        const line = 1 - clamp((h - SHORE) / 0.009, 0, 1); // the inked shoreline
        c = mix(c, INK, line * 0.5);
      } else {
        // Shallows in washes that pool towards darker edges, with a broken line of surf
        const s = h + wash * 0.02, band = ((s + 0.26) * 11) % 1;
        c = mix(water(s), [255, 255, 255], band > 0.9 ? 0.12 : 0);
        const surf = clamp(1 - Math.abs(h - 0.158 - dab * 0.016) / 0.012, 0, 1) * clamp(0.35 + vnoise(wx / 13, wy / 13), 0, 1);
        c = mix(c, [252, 246, 228], surf * 0.85);
        alpha = Math.pow(clamp((h + 0.26) / 0.3, 0, 1), 1.15) * 255;
      }
      px[o] = clamp(c[0], 0, 255); px[o + 1] = clamp(c[1], 0, 255); px[o + 2] = clamp(c[2], 0, 255); px[o + 3] = alpha;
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
  is.reefs = is.details.filter(d => d.type === 'reef');
  g.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
  drawFoliage(g, is.details.filter(d => d.type !== 'reef' && d.felledAt === undefined));
  is.foliage = { canvas: fc, x: x0, y: y0, size: R * 2 };
}

const FOLIAGE = { palm: [palmSpr, 2.9], pine: [pineSpr, 2.6], crag: [cragSpr, 2.5], bush: [bushSpr, 2.8] };
export function drawFoliage(g, list) {
  for (const d of list) {
    const [spr, mul] = d.type === 'tree' ? [treeSprites[Math.floor(d.v * 3) % 3], 2.8] : FOLIAGE[d.type], s = d.s * mul;
    g.drawImage(spr, d.x - s / 2, d.y - s / 2, s, s);
  }
}

export function drawReef(d) {
  const { x, y, s } = d;
  const surf = 0.5 + 0.5 * Math.sin(state.time * 2.2 + x * 0.05);
  ctx.strokeStyle = `rgba(235, 250, 255, ${(0.22 + surf * 0.26).toFixed(2)})`;
  ctx.lineWidth = 1.7; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 3; i++) { // surf breaks around the rock in uneven curls
    const a = d.a + i * 2.1 + Math.sin(x + i) * 0.4, r = s * (0.95 + 0.14 * Math.sin(y + i * 2)) + surf * 2.5;
    ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.9); ctx.ellipse(x, y, r, r * 0.9, 0, a, a + 1.1 + 0.5 * Math.sin(x * 3 + i));
  }
  ctx.stroke();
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
    ctx.rotate(-lm.ang);
    drawSprite(ctx, 'windmill', 0, 0);
    ctx.translate(0, -7); ctx.rotate(state.time * 0.9);
    for (let k = 0; k < 4; k++) {
      ctx.rotate(TAU / 4);
      ctx.fillStyle = 'rgba(250,240,214,0.92)'; ctx.fillRect(0.6, 2, 3, 10);
      ctx.strokeStyle = 'rgba(54,34,20,0.85)'; ctx.lineWidth = 0.7; ctx.strokeRect(0.6, 2, 3, 10);
      ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 12.5); ctx.stroke();
    }
  } else if (lm.type === 'plantation') {
    // Lush sunlit terraced spice/tea rows + painted terracotta drying house
    ctx.rotate(lm.ang);
    ctx.fillStyle = '#5c9142'; ctx.strokeStyle = '#335e28'; ctx.lineWidth = 1;
    ctx.fillRect(-24, -15, 48, 30); ctx.strokeRect(-24, -15, 48, 30);
    ctx.strokeStyle = '#386b2c'; ctx.lineWidth = 2.2;
    for (let y = -11; y <= 11; y += 5) { ctx.beginPath(); ctx.moveTo(-21, y); ctx.lineTo(21, y); ctx.stroke(); }
    ctx.rotate(-lm.ang); drawSprite(ctx, 'shed', 0, 2);
  } else if (lm.type === 'lumber') {
    // Warm timber clearing + stacked logs + painted sawmill shed
    ctx.rotate(lm.ang);
    ctx.fillStyle = '#9e7c4c'; ctx.fillRect(-22, -14, 44, 28);
    ctx.fillStyle = '#734824'; ctx.strokeStyle = '#3d2410'; ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) { ctx.fillRect(-18, -10 + i * 4.5, 16, 3.5); ctx.strokeRect(-18, -10 + i * 4.5, 16, 3.5); }
    ctx.rotate(-lm.ang); drawSprite(ctx, 'shed', 10, 2);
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
