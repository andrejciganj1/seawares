// Which ships are close to which. With a hundred ships at sea, asking every one of them about every other in each step was the
// largest cost of the simulation, so the answer is remembered until something has moved far enough to change it.
import { ships } from '../state.js';

const DRIFT = 30;             // px a ship may move before the lists are made again
const REACH = 190 + DRIFT * 3; // lists hold everything within 190 px, and what could get there in the meantime
let near = [], xs = new Float64Array(0), ys = xs, stale = true;

/** Call when a ship is put somewhere else, rather than sailing there. */
export function shipsMoved() { stale = true; }

/** Call before each step: makes the lists again if a ship has strayed from where it was when they were made. */
export function tendNearby() {
  if (stale || near.length !== ships.length) return;
  for (let i = 0; i < ships.length; i++) if (Math.abs(ships[i].x - xs[i]) > DRIFT || Math.abs(ships[i].y - ys[i]) > DRIFT) { stale = true; return; }
}
function survey() {
  const n = ships.length;
  if (xs.length !== n) { xs = new Float64Array(n); ys = new Float64Array(n); }
  near = ships.map((s, i) => { xs[i] = s.x; ys[i] = s.y; return []; });
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.abs(xs[i] - xs[j]) <= REACH && Math.abs(ys[i] - ys[j]) <= REACH) { near[i].push(j); near[j].push(i); }
  for (const list of near) list.sort((a, b) => a - b); // the order ships are looked at in is part of how they behave
  stale = false;
}
/** The places in `ships` of all that may be within 190 px of the one at place `i`, in order. */
export function nearby(i) { if (stale || near.length !== ships.length) survey(); return near[i]; }
