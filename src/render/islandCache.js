// Island pictures are large (up to about 26 MB each), so only those near the view are kept.
// Upcoming islands are painted a few milliseconds per frame before they come into sight.
import { islands } from '../world/terrain.js';
import { paintIslandTerrain, bakeIslandFoliage } from './islands.js';

const PREPARE = 900, RELEASE = 1500; // px from the edge of the view; the gap avoids repainting back and forth
const BUDGET_MS = 3;
const jobs = new Map();

function* paint(is) {
  yield* paintIslandTerrain(is);
  yield;
  bakeIslandFoliage(is);
}
const isReady = is => is.terrain && is.foliage;

/** Make sure an island can be drawn right now, finishing any painting still under way. */
export function readyIsland(is) {
  if (isReady(is)) return;
  const job = jobs.get(is) ?? paint(is);
  while (!job.next().done);
  jobs.delete(is);
}
function release(is) {
  jobs.delete(is);
  for (const k of ['terrain', 'foliage']) {
    if (is[k]) is[k].canvas.width = is[k].canvas.height = 0; // frees the pixels now rather than at the next GC
    is[k] = null;
  }
}
/** Call once per frame with the visible rectangle in world px. */
export function tendIslands(x0, y0, w, h) {
  let next = null, nearest = PREPARE;
  for (const is of islands) {
    const R = is.r * 1.28;
    const gap = Math.max(x0 - is.x - R, is.x - R - x0 - w, y0 - is.y - R, is.y - R - y0 - h);
    if (gap > RELEASE) { if (is.terrain || is.foliage || jobs.has(is)) release(is); }
    else if (gap < nearest && !isReady(is)) { nearest = gap; next = is; }
  }
  if (!next) return;
  if (!jobs.has(next)) jobs.set(next, paint(next));
  const job = jobs.get(next), until = performance.now() + BUDGET_MS;
  do { if (job.next().done) { jobs.delete(next); return; } } while (performance.now() < until);
}
