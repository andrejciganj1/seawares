import { NAV, NW } from '../config.js';
import { isLand } from './terrain.js';

// nav grid: a cell is blocked if any land lies within 40px of it
const nav = new Uint8Array(NW * NW);
for (let cy = 0; cy < NW; cy++) for (let cx = 0; cx < NW; cx++) {
  let blocked = 0;
  for (let y = cy * NAV - 40; y <= cy * NAV + NAV + 40 && !blocked; y += 20)
    for (let x = cx * NAV - 40; x <= cx * NAV + NAV + 40; x += 20)
      if (isLand(x, y)) { blocked = 1; break; }
  nav[cy * NW + cx] = blocked;
}
const cellFree = (cx, cy) => cx >= 0 && cy >= 0 && cx < NW && cy < NW && !nav[cy * NW + cx];
export const pointFree = (x, y) => cellFree(Math.floor(x / NAV), Math.floor(y / NAV));

function nearestFree(cx, cy) {
  if (cellFree(cx, cy)) return [cx, cy];
  for (let r = 1; r < 14; r++)
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (cellFree(cx + dx, cy + dy)) return [cx + dx, cy + dy];
    }
  return null;
}
/** The nearest cell that a ship at (x, y) can sail to in a straight line without touching land, or failing that the nearest one. */
function wayOut(x, y) {
  const cx = Math.floor(x / NAV), cy = Math.floor(y / NAV), near = [];
  if (cellFree(cx, cy)) return [cx, cy];
  for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (cellFree(cx + dx, cy + dy)) near.push([cx + dx, cy + dy, Math.hypot((cx + dx + 0.5) * NAV - x, (cy + dy + 0.5) * NAV - y)]);
  const clear = ([u, v, d]) => {
    const c = ((u + 0.5) * NAV - x) / d, s = ((v + 0.5) * NAV - y) / d;
    for (let t = 20; t < d; t += 8) for (const w of [-14, 0, 14]) if (isLand(x + c * t - s * w, y + s * t + c * w)) return false;
    return true;
  };
  return near.sort((a, b) => a[2] - b[2]).find(clear) ?? nearestFree(cx, cy);
}
function los(a, b) {
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(d / 30));
  for (let i = 0; i <= n; i++) if (!pointFree(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
  return true;
}
// A* over the nav grid, returns smoothed list of world points (excluding the start)
export function findPath(x0, y0, x1, y1) {
  const s = wayOut(x0, y0);
  const t = nearestFree(Math.floor(x1 / NAV), Math.floor(y1 / NAV));
  if (!s || !t) return null;
  const si = s[1] * NW + s[0], ti = t[1] * NW + t[0];
  const g = new Float32Array(NW * NW).fill(1e9), from = new Int32Array(NW * NW).fill(-1), done = new Uint8Array(NW * NW);
  const hf_ = [], hi = [];   // binary heap (f values, cell indices)
  const push = (f, i) => {
    let n = hf_.length; hf_.push(f); hi.push(i);
    while (n > 0) { const p = (n - 1) >> 1; if (hf_[p] <= f) break; hf_[n] = hf_[p]; hi[n] = hi[p]; n = p; }
    hf_[n] = f; hi[n] = i;
  };
  const pop = () => {
    const top = hi[0], f = hf_.pop(), i = hi.pop(), len = hf_.length;
    if (len) {
      let n = 0;
      for (;;) {
        let c = n * 2 + 1; if (c >= len) break;
        if (c + 1 < len && hf_[c + 1] < hf_[c]) c++;
        if (hf_[c] >= f) break;
        hf_[n] = hf_[c]; hi[n] = hi[c]; n = c;
      }
      hf_[n] = f; hi[n] = i;
    }
    return top;
  };
  const heur = (cx, cy) => { const dx = Math.abs(cx - t[0]), dy = Math.abs(cy - t[1]); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); };
  g[si] = 0; push(heur(s[0], s[1]), si);
  while (hf_.length) {
    const i = pop();
    if (done[i]) continue;
    done[i] = 1;
    if (i === ti) break;
    const cx = i % NW, cy = (i / NW) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (!cellFree(nx, ny)) continue;
      if (dx && dy && (!cellFree(cx + dx, cy) || !cellFree(cx, cy + dy))) continue;
      const ni = ny * NW + nx, ng = g[i] + (dx && dy ? 1.4142 : 1);
      if (ng < g[ni]) { g[ni] = ng; from[ni] = i; push(ng + heur(nx, ny), ni); }
    }
  }
  if (ti !== si && from[ti] < 0) return null;
  const cells = [];
  for (let i = ti; i !== -1; i = from[i]) cells.push(i);
  cells.reverse();
  const pts = [{ x: x0, y: y0 }];
  for (const i of cells) pts.push({ x: (i % NW + 0.5) * NAV, y: (((i / NW) | 0) + 0.5) * NAV });
  pts.push({ x: x1, y: y1 });
  const out = [];
  let i = 0;
  const last = pts.length - 1;
  while (i < last) {
    let j = last;
    while (j > i + 1 && !los(pts[i], pts[j])) j--;
    out.push(pts[j]); i = j;
  }
  return out;
}
