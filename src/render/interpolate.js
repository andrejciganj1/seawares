// The simulation runs in fixed steps while the screen refreshes at its own rate. To keep motion smooth,
// drawing happens a fraction of the way between the previous step and the current one.
import { state, ships, balls, parts, boats } from '../state.js';
import { angDiff } from '../util.js';

const MAX_JUMP = 20; // px in one step; anything further is a respawn, not movement
let prev = new Float64Array(0);

/** Call before each simulation step. */
export function rememberPositions() {
  if (prev.length !== ships.length * 3) prev = new Float64Array(ships.length * 3);
  ships.forEach((s, i) => { prev[i * 3] = s.x; prev[i * 3 + 1] = s.y; prev[i * 3 + 2] = s.a; });
}

/** Run `draw` with everything placed `alpha` (0..1) of the way through the last step, then put it all back. */
export function drawBetweenSteps(alpha, step, draw) {
  const back = (1 - alpha) * step;
  if (back <= 0 || prev.length !== ships.length * 3) return draw();
  const real = ships.map(s => [s.x, s.y, s.a]), time = state.time;
  const shift = (list, dt) => { for (const o of list) { o.x += o.vx * dt; o.y += o.vy * dt; } };
  const flying = [...balls, ...parts, ...boats].map(o => [o, o.x, o.y]);
  ships.forEach((s, i) => {
    const dx = s.x - prev[i * 3], dy = s.y - prev[i * 3 + 1];
    if (Math.hypot(dx, dy) > MAX_JUMP) return;
    s.x -= dx * (1 - alpha); s.y -= dy * (1 - alpha);
    s.a -= angDiff(prev[i * 3 + 2], s.a) * (1 - alpha);
  });
  shift(balls, -back); shift(parts, -back); shift(boats, -back);
  state.time -= back;
  try { draw(); } finally {
    ships.forEach((s, i) => { [s.x, s.y, s.a] = real[i]; });
    for (const [o, x, y] of flying) { o.x = x; o.y = y; }
    state.time = time;
  }
}
