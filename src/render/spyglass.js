import { TAU, ZOOM, KIND } from '../config.js';
import { angDiff } from '../util.js';
import { h2 } from '../random.js';
import { ships, state, player } from '../state.js';
import { ctx, W, H } from './canvas.js';
import { drawQuestsOnTape } from './questMarks.js';
import { view3d, asSeen } from './view3d.js';

export function spyRanges() {
  const screenW = Math.max(1200, W) / ZOOM;
  const visMul = 1 - state.playerStorm * 0.45;
  return { island: Math.max(1800, screenW * 1.4) * visMul, ship: Math.max(880, screenW * 0.7) * visMul };
}

export function drawSpyglass() {
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.43;
  const hy = cy + R * 0.06;
  const FOV = 0.86;
  const sr = spyRanges();
  const islandRange = sr.island;
  const shipRangeBase = sr.ship;

  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();

  const seen = ships.filter(s => s !== player && !s.dead && Math.hypot(s.x - player.x, s.y - player.y) < shipRangeBase * KIND[s.kind].len / 21).map(asSeen);
  ctx.save(); ctx.translate(cx - R, cy - R);
  view3d.vista(ctx, { x: player.x, y: player.y, z: 26, a: state.spyAngle, fov: FOV, range: islandRange }, R * 2, R * 2, hy - cy + R, seen);
  ctx.restore();
  if (state.stormDark > 0.01) { ctx.fillStyle = `rgba(18, 26, 38, ${(state.stormDark * 0.68).toFixed(3)})`; ctx.fillRect(cx - R, cy - R, R * 2, R * 2); }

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
  ctx.fillRect(cx - R, cy - R, R * 2, 66);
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
  drawQuestsOnTape(cx, tapeY - 20, R, FOV);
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
