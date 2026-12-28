// The harbour screen: the actual town, seen from the water off its quay.
import { clamp } from '../util.js';
import { state, ships, player } from '../state.js';
import { sampleHf } from '../world/terrain.js';
import { view3d, asSeen } from './view3d.js';

const FOV = 0.94, HORIZON = 0.47, FRAME_MS = 1000 / 20;
let lastDraw = -1e9;

function viewpoint(p) {
  const a = Math.atan2(p.dy - p.y, p.dx - p.x), c = Math.cos(a), s = Math.sin(a);
  let d = 235; // as far back as open water allows
  while (d > 120 && [0, 25, 50].some(k => sampleHf(p.x + c * (d + k), p.y + s * (d + k)) > 0.1)) d -= 10;
  return { a, d, view: { x: p.x + c * d, y: p.y + s * d, z: 34, a: a + Math.PI, fov: FOV, range: 1000, lit: true } };
}

/** Paint the port on a canvas and return where its market, inn and yard are: { market: [x, y], … } as fractions. */
export function drawHarbour(canvas, p, now = performance.now(), force = false) {
  if (!force && now - lastDraw < FRAME_MS) return null;
  lastDraw = now;
  const w = canvas.width, h = canvas.height, g = canvas.getContext('2d'), { a, d, view } = viewpoint(p);
  const berth = Math.min(d - 95, 58);
  const mine = asSeen({ x: p.x + Math.cos(a) * berth - Math.sin(a) * 34, y: p.y + Math.sin(a) * berth + Math.cos(a) * 34, a: a + Math.PI / 2 - 0.5, kind: 'player', sailNow: 0 });
  const others = ships.filter(s => s !== player && !s.dead && Math.hypot(s.x - view.x, s.y - view.y) > 130 && Math.hypot(s.x - mine.x, s.y - mine.y) > 40).map(asSeen);
  const cam = view3d.vista(g, view, w, h, h * HORIZON, [mine, ...others]);
  if (state.stormDark > 0.01) { g.fillStyle = `rgba(18, 26, 38, ${(state.stormDark * 0.5).toFixed(3)})`; g.fillRect(0, 0, w, h); }
  const spots = {};
  for (const type of ['market', 'inn', 'yard']) {
    const lot = p.plan.lots.find(l => l.type === type);
    if (!lot) { spots[type] = [0.5, 0.6]; continue; }
    const [x, y] = cam.project(lot.x, lot.y, Math.max(0, sampleHf(lot.x, lot.y) - 0.18) * 150);
    spots[type] = [clamp(x / w, 0.13, 0.87), clamp(y / h, 0.42, 0.72)];
  }
  // Keep the three signs from covering each other, in the order the buildings stand
  const row = Object.values(spots).sort((q, r) => q[0] - r[0]), GAP = 0.19;
  if (row[1][0] - row[0][0] < GAP || row[2][0] - row[1][0] < GAP) {
    row[1][0] = clamp(row[1][0], 0.13 + GAP, 0.87 - GAP);
    row[0][0] = Math.min(row[0][0], row[1][0] - GAP); row[2][0] = Math.max(row[2][0], row[1][0] + GAP);
  }
  return spots;
}
