import { WORLD } from '../config.js';
import { clamp } from '../util.js';
import { player, storms, state } from '../state.js';
import { audio } from '../audio.js';

export function stormAt(x, y) {
  let best = 0;
  for (const st of storms) {
    const d = Math.hypot(x - st.x, y - st.y);
    if (d < st.r) {
      const t = 1 - d / st.r;
      const v = t * t * (3 - 2 * t);
      if (v > best) best = v;
    }
  }
  return best;
}
function stormDarkAt(x, y) {
  let best = 0;
  for (const st of storms) {
    const d = Math.hypot(x - st.x, y - st.y);
    const outer = st.r * 2.25;
    if (d < outer) {
      let v;
      if (d >= st.r) {
        const t = 1 - (d - st.r) / (outer - st.r);
        v = t * t * (3 - 2 * t) * 0.42;
      } else {
        const t = 1 - d / st.r;
        v = 0.42 + t * t * (3 - 2 * t) * 0.58;
      }
      if (v > best) best = v;
    }
  }
  return best;
}
export function updateStorms(dt) {
  state.lightningA = Math.max(0, state.lightningA - dt * 2.8);
  for (const st of storms) {
    st.x += st.vx * dt; st.y += st.vy * dt;
    if (st.x < st.r * 0.5 || st.x > WORLD - st.r * 0.5) st.vx = -st.vx;
    if (st.y < st.r * 0.5 || st.y > WORLD - st.r * 0.5) st.vy = -st.vy;
    st.flash = Math.max(0, st.flash - dt * 3.2);
    st.nextFlash -= dt;
    if (st.nextFlash <= 0) {
      st.nextFlash = 3.5 + Math.random() * 7.5;
      st.flash = 1;
      const d = Math.hypot(player.x - st.x, player.y - st.y);
      if (d < st.r * 2.2) {
        const prox = clamp(1 - d / (st.r * 2.2), 0, 1);
        state.lightningA = Math.max(state.lightningA, 0.22 + prox * 0.6);
        audio.thunder(st.x, st.y);
      }
    }
  }
  state.playerStorm = stormAt(player.x, player.y);
  state.stormDark = stormDarkAt(player.x, player.y);
}
